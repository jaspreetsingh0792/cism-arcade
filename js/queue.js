import { DOMAINS, domainQuotas, SEC_PER_QUESTION } from './domains.js';
import { seededShuffle, shuffle } from './format.js';
import { latestAttemptMap } from './analytics.js';

export const MOCK_PRESETS = [
  { id: 'quick', label: 'Quick mock', questions: 25, blurb: '25 questions, 40 minutes. Same 1.6 min/question pace as the real exam.' },
  { id: 'full', label: 'Full mock', questions: 150, blurb: 'Up to 150 questions and 4 hours. Shorter if your banks do not have 150 items yet.' }
];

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

export function studyPlan(questions, store, seed, now = Date.now()) {
  const latest = latestAttemptMap(store.attempts);
  const groups = [[], [], [], [], []];
  for (const q of seededShuffle(questions, seed)) {
    const key = `${q.bank}:${q.id}`;
    const a = latest.get(key);
    if (!a) groups[4].push(q);
    else if (!a.correct) groups[a.confidence === 'sure' ? 0 : 1].push(q);
    else if (a.confidence === 'guess' && !(store.srs[key]?.due > now)) groups[2].push(q);
    else if (store.srs[key]?.due <= now) groups[3].push(q);
  }
  const fresh = groups.pop();
  const review = groups.flat();
  // Reserve room for new material when both pools have enough questions.
  const n = Math.min(review.length, Math.max(5, 10 - fresh.length));
  return { questions: review.slice(0, n).concat(fresh.slice(0, 10 - n)), review: n };
}
