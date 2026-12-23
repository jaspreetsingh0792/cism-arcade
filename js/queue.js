import { DOMAINS, domainQuotas, SEC_PER_QUESTION } from './domains.js';
import { dayKey, examCountdown, seededShuffle, shuffle } from './format.js';
import { firstAnswers, latestAttemptMap, MIN_ANSWERS } from './analytics.js';

/** Mock presets on the Mock page: quick is free; the rest need the exam pass. A mock is never shortened. */
export const QUICK_MOCK = 25;
const PRESET = {
  quick: { label: 'Quick mock', paid: false, unseen: false, full: false },
  full: { label: 'Full mock', paid: true, unseen: false, full: true },
  unseen: { label: 'Unseen quick mock', paid: true, unseen: true, full: false },
  'unseen-full': { label: 'Unseen full mock', paid: true, unseen: true, full: true }
};

/**
 * Whether a preset can start with the selected pool. `pool` is the number of questions in the
 * selected banks, `unseen` the number never attempted, `examQuestions` the real exam's length.
 * @returns {{preset, label, paid, need, have, ok} | null}
 */
export function mockAvailability(preset, { pool = 0, unseen = 0, examQuestions }) {
  const spec = PRESET[preset];
  if (!spec) return null;
  const need = spec.full ? examQuestions : QUICK_MOCK;
  const have = spec.unseen ? unseen : pool;
  return { preset, label: spec.label, paid: spec.paid, need, have, ok: have >= need && need > 0 };
}

export function mockAllottedMs(count) {
  return Math.round(count * SEC_PER_QUESTION * 1000);
}

function domainPools(questions, rng) {
  const pools = new Map(DOMAINS.map((d) => [d.id, []]));
  for (const question of questions) {
    if (!pools.has(question.domain)) pools.set(question.domain, []);
    pools.get(question.domain).push(question);
  }
  for (const [id, pile] of pools) pools.set(id, shuffle(pile, rng));
  return pools;
}

export function pickMock(questions, total, rng = Math.random) {
  const pools = domainPools(questions, rng);
  const quotas = domainQuotas(total);
  const picked = [];
  for (const quota of quotas) {
    const pile = pools.get(quota.id) || [];
    picked.push(...pile.splice(0, quota.n));
  }
  if (picked.length < total) {
    const rest = [];
    for (const pile of pools.values()) rest.push(...pile);
    picked.push(...shuffle(rest, rng).slice(0, total - picked.length));
  }
  return shuffle(picked, rng).slice(0, Math.min(total, questions.length));
}

export function srsQueue(questions, store, now = Date.now(), newLimit = 10, rng = Math.random) {
  const due = [];
  const fresh = [];
  for (const question of questions) {
    const card = store.srs[`${question.bank}:${question.id}`];
    if (!card) fresh.push(question);
    else if (card.due <= now) due.push({ question, due: card.due });
  }
  due.sort((a, b) => a.due - b.due);
  return due.map((row) => row.question).concat(shuffle(fresh, rng).slice(0, newLimit));
}

export function mistakeNotebook(questions, attempts) {
  const counts = new Map();
  for (const a of attempts) {
    if (a.correct || a.skipped) continue;
    const key = `${a.bank}:${a.questionId}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const latest = latestAttemptMap(attempts);
  return questions
    .map((question) => ({ question, attempt: latest.get(`${question.bank}:${question.id}`) }))
    .filter((row) => row.attempt && !row.attempt.correct)
    .map(({ question, attempt }) => ({
      question, attempt, count: counts.get(`${question.bank}:${question.id}`) || 0
    }))
    .sort((a, b) => b.count - a.count || String(b.attempt.at).localeCompare(String(a.attempt.at)));
}

export function missedQueue(questions, attempts) {
  return mistakeNotebook(questions, attempts).map(row => row.question);
}

export function buildQueue({ mode, questions, topic, domain, store, limit, now = Date.now(), seed, rng = Math.random }) {
  let pool = questions.slice();
  if (domain) pool = pool.filter((q) => q.domain === Number(domain));
  if (topic) pool = pool.filter((q) => q.topic === topic || (q.tags || []).includes(topic));
  if (mode === 'review') return missedQueue(pool, store.attempts);
  if (mode === 'srs') return srsQueue(pool, store, now, limit ?? 20, rng);
  if (mode === 'daily') return seededShuffle(pool, seed || 'daily').slice(0, 5);
  if (mode === 'drill') return shuffle(pool, rng).slice(0, limit ?? 10);
  if (mode === 'mock') return pickMock(pool, limit ?? 25, rng);
  return shuffle(pool, rng);
}

export function countDue(questions, store, now = Date.now()) {
  return srsQueue(questions, store, now, 0).length;
}

export function countMissed(questions, attempts) {
  return missedQueue(questions, attempts).length;
}

export function unseenPool(questions, attempts) {
  const seen = new Set(attempts.map(a => `${a.bank}:${a.questionId}`));
  return questions.filter(q => !seen.has(`${q.bank}:${q.id}`));
}

// Within each domain the daily shuffle determines the order. The first
// five distinct answers unlock a domain estimate, so fill those gaps first.
function newMaterial(fresh, attempts, limit) {
  const pools = new Map();
  for (const q of fresh) {
    if (!pools.has(q.domain)) pools.set(q.domain, { items: [], seen: 0, correct: 0, picked: 0 });
    pools.get(q.domain).items.push(q);
  }
  for (const a of firstAnswers(attempts)) {
    const pool = pools.get(a.domain);
    if (!pool) continue;
    pool.seen++;
    if (a.correct) pool.correct++;
  }
  const gap = p => Math.max(0, MIN_ANSWERS - p.seen - p.picked);
  // A weak domain gets up to twice the share of a strong one.
  const priority = p => (2 - p.correct / Math.max(1, p.seen)) / (1 + p.picked);
  const items = [];
  let focus = '';
  while (items.length < limit) {
    const [next] = [...pools.values()].filter(p => p.items.length)
      .sort((a,b) => gap(b) - gap(a) || priority(b) - priority(a));
    if (!next) break;
    const q = next.items.pop();
    if (!items.length) {
      const domain = DOMAINS.find(d => d.id === q.domain);
      if (domain) focus = gap(next) ? `Build coverage in ${domain.short}` : `Start new material in ${domain.short}`;
    }
    items.push(q);
    next.picked++;
  }
  return { items, focus };
}

/** How many of a session's questions are review; the page uses it too while the slider moves. */
export function reviewShare(size, review, fresh) {
  return Math.min(size, review, Math.max(Math.ceil(size / 2), size - fresh));
}

export function studyPlan(questions, store, seed, now = Date.now(), size = 10) {
  const latest = latestAttemptMap(store.attempts);
  const groups = [[], [], [], [], []];
  const known = [];
  for (const q of seededShuffle(questions, seed)) {
    const key = `${q.bank}:${q.id}`;
    const a = latest.get(key);
    if (!a) groups[4].push(q);
    else if (!a.correct) groups[a.confidence === 'sure' ? 0 : 1].push(q);
    else if (a.confidence === 'guess' && !(store.srs[key]?.due > now)) groups[2].push(q);
    else if (store.srs[key]?.due <= now) groups[3].push(q);
    else known.push(q);
  }
  const fresh = groups.pop();
  const review = groups.flat();
  // Reserve room for new material when both pools have enough questions.
  const n = reviewShare(size, review.length, fresh.length);
  const { items, focus } = newMaterial(fresh, store.attempts, size - n);
  // Questions already known fill what is left, so a session can be as long as the bank.
  return {
    questions: review.slice(0, n).concat(items, known.slice(0, size - n - items.length)),
    review: n,
    focus,
    pool: { review: review.length, fresh: fresh.length }
  };
}

// Count the first actual answer in the selected banks. Skipping a mock item
// excludes it from unseen mocks, but leaves it available for coverage practice.
export function coverageGoal(questions, attempts, today, date) {
  const first = firstAnswers(attempts);
  const answered = new Map(first.map(a => [`${a.bank}:${a.questionId}`, dayKey(a.at)]));
  let done = 0;
  const remaining = questions.filter(q => {
    const when = answered.get(`${q.bank}:${q.id}`);
    if (when === today) done++;
    return !when;
  });
  const countdown = examCountdown(today, date, remaining.length + done);
  if (!countdown || countdown.days <= 0) return null;
  const target = countdown.perDay;
  const limit = Math.min(10, Math.max(0, target - done));
  const { items } = newMaterial(seededShuffle(remaining, today), first, limit);
  return { done, target, remaining: remaining.length, items };
}
