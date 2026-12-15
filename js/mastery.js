import { firstAnswers, latestAttemptMap, MIN_ANSWERS, readinessFor } from './analytics.js';
import { examOf } from './domains.js';
import { addDays, dayKey } from './format.js';

/** Answers in a domain before a Strong / On track / Focus area label is fair. */
export { MIN_ANSWERS };
/** Each older answer weighs this fraction of the next newer one. */
export const RECENCY_DECAY = 0.85;
export const STRONG_AT = 0.8;
export const ON_TRACK_AT = 0.65;
export const FOCUS_LIMIT = 10;

export const LABEL_TEXT = {
  strong: 'Strong',
  'on-track': 'On track',
  focus: 'Focus area'
};

function counted(attempts) {
  return (attempts || []).filter((row) => row && !row.skipped && typeof row.correct === 'boolean' && row.at);
}

/**
 * Accuracy in chronological order, weighted toward the newest answer.
 * The newest weight is 1; the one before it is `decay`, then `decay` squared.
 */
export function weightedAccuracy(attempts, decay = RECENCY_DECAY) {
  const rows = counted(attempts).slice().sort((a, b) => String(a.at).localeCompare(String(b.at)));
  if (!rows.length) return null;
  let weight = 0;
  let correct = 0;
  rows.forEach((row, index) => {
    const w = decay ** (rows.length - 1 - index);
    weight += w;
    if (row.correct) correct += w;
  });
  return weight ? correct / weight : null;
}

/** @returns {'strong'|'on-track'|'focus'|null} null means not enough answers to label */
export function labelFor(accuracy, n, min = MIN_ANSWERS) {
  if (n < min || accuracy == null || Number.isNaN(accuracy)) return null;
  if (accuracy >= STRONG_AT) return 'strong';
  if (accuracy >= ON_TRACK_AT) return 'on-track';
  return 'focus';
}

function groupBy(attempts, keyFn) {
  const map = new Map();
  for (const row of attempts) {
    const key = keyFn(row);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  }
  return map;
}

function readinessCaveat(used, total) {
  const base = 'Study estimate from first attempts on this exam, using recent first attempts and coverage. It is not a prediction of the real exam score.';
  if (used < total) return `${base} ${used} of ${total} domains ready. Answer ${MIN_ANSWERS} different questions in every domain to unlock the estimate.`;
  return `${base} All ${total} domains have enough answers to include.`;
}

export function accuracyTrend(attempts, now = new Date(), days = 14) {
  const rows = counted(attempts);
  const today = dayKey(now);
  const series = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    const upTo = rows.filter((row) => dayKey(row.at) <= date);
    const onDay = rows.filter((row) => dayKey(row.at) === date).length;
    series.push({
      date,
      n: onDay,
      accuracy: upTo.length ? weightedAccuracy(upTo) : null
    });
  }
  return series;
}

/**
 * Per-exam mastery from attempt rows the app already stores.
 * Pass `exam` to ignore other exams. Skipped rows are not counted.
 */
export function summarizeProgress({ attempts = [], questions = [], domains = [], now = new Date(), exam = '' } = {}) {
  const scoped = exam ? attempts.filter((row) => examOf(row) === exam) : attempts;
  const rows = counted(scoped);
  const correct = rows.filter((row) => row.correct).length;
  const byDomain = groupBy(rows, (row) => Number(row.domain));
  const domainStats = domains.map((domain) => {
    const list = firstAnswers(byDomain.get(domain.id) || []);
    const accuracy = weightedAccuracy(list);
    const label = labelFor(accuracy, list.length);
    return {
      estimate: readinessFor(list, questions.filter(q => q.domain === domain.id).length, domain.weight).estimate,
      id: domain.id,
      name: domain.name,
      short: domain.short,
      weight: domain.weight,
      color: domain.color,
      deep: domain.deep,
      n: list.length,
      correct: list.filter((row) => row.correct).length,
      accuracy,
      label
    };
  });
  const labeled = domainStats.filter((domain) => domain.label && domain.accuracy != null);
  const weightSum = labeled.reduce((sum, domain) => sum + (domain.weight || 0), 0);
  const readinessScore = weightSum && labeled.length === domains.length
    ? Math.round(labeled.reduce((sum, domain) => sum + domain.estimate * domain.weight, 0) / weightSum)
    : null;
  const practiced = domainStats.filter((domain) => domain.n > 0 && domain.accuracy != null);
  const weakest = practiced.slice().sort((a, b) => a.accuracy - b.accuracy || b.n - a.n || a.id - b.id)[0] || null;

  const topicGroups = groupBy(rows, (row) => row.topic || (row.tags && row.tags[0]) || 'Untagged');
  const missedTopics = [...topicGroups.entries()]
    .map(([topic, list]) => {
      const misses = list.filter((row) => !row.correct).length;
      return {
        topic,
        domain: list.find((row) => row.domain)?.domain ?? null,
        n: list.length,
        misses,
        accuracy: weightedAccuracy(list)
      };
    })
    .filter((topic) => topic.misses >= 2)
    .sort((a, b) => b.misses - a.misses || (a.accuracy ?? 1) - (b.accuracy ?? 1) || a.topic.localeCompare(b.topic))
    .slice(0, 5);

  const progress = {
    n: rows.length,
    correct,
    accuracy: rows.length ? correct / rows.length : null,
    domains: domainStats,
    weakest,
    readiness: {
      score: readinessScore,
      domainsUsed: labeled.length,
      domainsTotal: domains.length,
      caveat: readinessCaveat(labeled.length, domains.length)
    },
    trend: accuracyTrend(rows, now),
    missedTopics
  };
  progress.focusCount = focusQuestions(questions, scoped, progress).length;
  return progress;
}

/**
 * Quiz pool: missed questions in focus domains, then other misses, then
 * further questions from those domains. Unlabeled exams fall back to the
 * single weakest domain so the drill still has somewhere to start.
 */
export function focusQuestions(questions, attempts, progress, limit = FOCUS_LIMIT) {
  const focusIds = (progress?.domains || [])
    .filter((domain) => domain.label === 'focus')
    .slice()
    .sort((a, b) => a.accuracy - b.accuracy || b.n - a.n)
    .map((domain) => domain.id);
  const weakIds = focusIds.length ? focusIds : (progress?.weakest ? [progress.weakest.id] : []);
  const latest = latestAttemptMap(counted(attempts));
  const missedWeak = [];
  const otherMissed = [];
  const filler = [];
  for (const question of questions || []) {
    const attempt = latest.get(`${question.bank}:${question.id}`);
    const missed = Boolean(attempt && !attempt.correct);
    const inWeak = weakIds.includes(Number(question.domain));
    if (inWeak && missed) missedWeak.push(question);
    else if (missed) otherMissed.push(question);
    else if (inWeak) filler.push(question);
  }
  missedWeak.sort((a, b) => weakIds.indexOf(Number(a.domain)) - weakIds.indexOf(Number(b.domain)));
  return [...missedWeak, ...otherMissed, ...filler].slice(0, limit);
}
