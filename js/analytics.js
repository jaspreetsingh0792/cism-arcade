import { DOMAINS, SEC_PER_QUESTION } from './domains.js';
import { addDays, dayKey } from './format.js';

export function median(values) {
  const nums = values.filter((v) => typeof v === 'number' && !Number.isNaN(v)).slice().sort((a, b) => a - b);
  if (!nums.length) return null;
  const mid = Math.floor(nums.length / 2);
  if (nums.length % 2) return nums[mid];
  return (nums[mid - 1] + nums[mid]) / 2;
}

export function average(values) {
  const nums = values.filter((v) => typeof v === 'number' && !Number.isNaN(v));
  if (!nums.length) return null;
  return nums.reduce((sum, n) => sum + n, 0) / nums.length;
}

function ratio(correct, n) {
  if (!n) return null;
  return correct / n;
}

function timed(attempts) {
  return attempts.filter((a) => !a.skipped && typeof a.timeMs === 'number' && !Number.isNaN(a.timeMs));
}

function questionKey(attempt) {
  return `${attempt.bank}:${attempt.questionId}`;
}

export function latestAttemptMap(attempts) {
  const map = new Map();
  const ordered = attempts.slice().sort((a, b) => String(a.at).localeCompare(String(b.at)));
  for (const attempt of ordered) map.set(questionKey(attempt), attempt);
  return map;
}

function groupStats(list) {
  const n = list.length;
  const correct = list.filter((a) => a.correct).length;
  const times = timed(list).map((a) => a.timeMs);
  return {
    n,
    correct,
    accuracy: ratio(correct, n),
    medianMs: median(times),
    avgMs: average(times)
  };
}

function confidenceFor(n, coverage) {
  if (n < 5) return 'none';
  if (n < 12 || (coverage != null && coverage < 0.25)) return 'low';
  if (n < 30 || (coverage != null && coverage < 0.5)) return 'medium';
  return 'high';
}

export const MIN_ANSWERS = 5;

export function firstAnswers(rows) {
  const first = new Map();
  for (const row of rows) {
    if (row.skipped || !row.questionId || typeof row.correct !== 'boolean') continue;
    const key = questionKey(row);
    if (!first.has(key) || String(row.at) < String(first.get(key).at)) first.set(key, row);
  }
  return [...first.values()];
}

export function readinessFor(domainAttempts, available, weight) {
  const stats = groupStats(domainAttempts);
  const unique = firstAnswers(domainAttempts);
  const recent = unique.slice().sort((a, b) => String(a.at).localeCompare(String(b.at))).slice(-30);
  const recentStats = groupStats(recent);
  const seen = unique.length;
  const coverage = available > 0 ? Math.min(1, seen / available) : null;
  let estimate = null;
  if (seen >= MIN_ANSWERS && recentStats.accuracy != null) {
    const blended = coverage == null
      ? recentStats.accuracy
      : 0.75 * recentStats.accuracy + 0.25 * coverage;
    estimate = Math.round(blended * 100);
  }
  return {
    n: stats.n,
    correct: stats.correct,
    accuracy: stats.accuracy,
    medianMs: stats.medianMs,
    avgMs: stats.avgMs,
    seen,
    available,
    coverage,
    estimate,
    confidence: confidenceFor(seen, coverage),
    weight
  };
}

function streaks(daySet, today) {
  const walk = (start) => {
    let cursor = start;
    let count = 0;
    while (daySet.has(cursor)) {
      count += 1;
      cursor = addDays(cursor, -1);
    }
    return count;
  };
  const current = daySet.has(today) ? walk(today) : walk(addDays(today, -1));
  const days = [...daySet].sort();
  let longest = 0;
  let run = 0;
  let prev = null;
  for (const day of days) {
    run = prev && addDays(prev, 1) === day ? run + 1 : 1;
    prev = day;
    if (run > longest) longest = run;
  }
  return { current, longest, activeDays: daySet.size };
}

function rankTopics(topics) {
  const eligible = topics.filter((t) => t.n >= 3 && t.accuracy != null);
  const weak = eligible
    .filter((t) => t.accuracy < 0.8)
    .sort((a, b) => a.accuracy - b.accuracy || b.n - a.n)
    .slice(0, 5);
  const weakNames = new Set(weak.map((t) => t.topic));
  const strong = eligible
    .filter((t) => t.accuracy >= 0.7 && !weakNames.has(t.topic))
    .sort((a, b) => b.accuracy - a.accuracy || b.n - a.n)
    .slice(0, 5);
  return { strong, weak };
}

/**
 * @param {object} input
 * @param {Array} input.attempts
 * @param {Array} input.sessions
 * @param {Array} input.questions catalog used for coverage (public + private)
 * @param {Date} [input.now]
 */
export function summarize({ attempts = [], sessions = [], questions = [], now = new Date() } = {}) {
  const today = dayKey(now);
  const overall = groupStats(attempts);
  const first = firstAnswers(attempts);
  const ratings = [['sure','Very confident'],['unsure','Somewhat sure'],['guess','Guessing']]
    .map(([value,label]) => ({ value, label, ...groupStats(first.filter(a => a.confidence === value)) }))
    .filter(row => row.n);
  const availableByDomain = new Map(DOMAINS.map((d) => [d.id, 0]));
  for (const question of questions) {
    if (availableByDomain.has(question.domain)) {
      availableByDomain.set(question.domain, availableByDomain.get(question.domain) + 1);
    }
  }

  const byDomain = DOMAINS.map((domain) => {
    const rows = attempts.filter((a) => a.domain === domain.id);
    const readiness = readinessFor(rows, availableByDomain.get(domain.id) || 0, domain.weight);
    return { ...domain, ...readiness };
  });

  const topicMap = new Map();
  for (const attempt of attempts) {
    const topic = attempt.topic || (attempt.tags && attempt.tags[0]) || 'Untagged';
    if (!topicMap.has(topic)) topicMap.set(topic, []);
    topicMap.get(topic).push(attempt);
  }
  const byTopic = [...topicMap.entries()]
    .map(([topic, rows]) => ({
      topic,
      domain: rows.find((r) => r.domain)?.domain ?? null,
      ...groupStats(rows)
    }))
    .sort((a, b) => (a.accuracy ?? 2) - (b.accuracy ?? 2) || b.n - a.n);

  const times = timed(attempts);
  const timing = {
    medianMs: median(times.map((a) => a.timeMs)),
    avgMs: average(times.map((a) => a.timeMs)),
    medianCorrectMs: median(times.filter((a) => a.correct).map((a) => a.timeMs)),
    medianWrongMs: median(times.filter((a) => !a.correct).map((a) => a.timeMs)),
    avgCorrectMs: average(times.filter((a) => a.correct).map((a) => a.timeMs)),
    avgWrongMs: average(times.filter((a) => !a.correct).map((a) => a.timeMs)),
    timed: times.length
  };

  const slowestTopics = byTopic
    .filter((t) => t.n >= 3 && t.medianMs != null)
    .sort((a, b) => b.medianMs - a.medianMs)
    .slice(0, 5);

  const dayMap = new Map();
  for (const attempt of attempts) {
    if (!attempt.at) continue;
    const key = dayKey(attempt.at);
    if (!dayMap.has(key)) dayMap.set(key, []);
    dayMap.get(key).push(attempt);
  }
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const key = addDays(today, -i);
    const rows = dayMap.get(key) || [];
    const stats = groupStats(rows);
    days.push({ date: key, ...stats });
  }

  const changed = attempts.filter((a) => a.changed && !a.skipped);
  const changedCorrect = changed.filter((a) => a.correct).length;

  const missCounts = new Map();
  for (const attempt of attempts) {
    if (attempt.correct || attempt.skipped) continue;
    const key = questionKey(attempt);
    if (!missCounts.has(key)) missCounts.set(key, { key, count: 0, choiceText: attempt.choiceText, topic: attempt.topic, domain: attempt.domain, questionId: attempt.questionId, bank: attempt.bank });
    const row = missCounts.get(key);
    row.count += 1;
    row.choiceText = attempt.choiceText;
  }
  const catalog = new Map(questions.map((q) => [`${q.bank}:${q.id}`, q]));
  const repeatedMisses = [...missCounts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .map((row) => {
      const question = catalog.get(row.key);
      return {
        ...row,
        stem: question?.stem || null,
        trap: question?.trap || null,
        answerText: question?.options ? question.options[question.answer] : null
      };
    });

  const distractorCounts = new Map();
  for (const attempt of attempts) {
    if (attempt.correct || attempt.skipped || !attempt.choiceText) continue;
    const text = attempt.choiceText.trim();
    distractorCounts.set(text, (distractorCounts.get(text) || 0) + 1);
  }
  const distractors = [...distractorCounts.entries()]
    .map(([text, count]) => ({ text, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const mocks = sessions
    .filter((s) => s.mode === 'mock' && s.finishedAt)
    .slice()
    .sort((a, b) => String(b.finishedAt).localeCompare(String(a.finishedAt)))
    .map((s) => {
      const paceSec = s.questionCount ? (s.timeMs || 0) / 1000 / s.questionCount : null;
      return {
        ...s,
        accuracy: ratio(s.correct, s.questionCount),
        paceSec,
        targetSec: SEC_PER_QUESTION,
        withinPace: paceSec != null && paceSec <= SEC_PER_QUESTION + 0.05
      };
    });

  const practiced = byDomain.filter((d) => d.estimate != null);
  const weightSum = practiced.reduce((sum, d) => sum + d.weight, 0);
  const overallEstimate = weightSum && practiced.length === byDomain.length
    ? Math.round(practiced.reduce((sum, d) => sum + d.estimate * d.weight, 0) / weightSum)
    : null;

  return {
    overall,
    ratings,
    byDomain,
    byTopic,
    timing,
    slowestTopics,
    areas: rankTopics(byTopic),
    days,
    streak: streaks(new Set(dayMap.keys()), today),
    mistakes: {
      changed: changed.length,
      changedCorrect,
      changedAccuracy: ratio(changedCorrect, changed.length),
      repeatedMisses,
      distractors
    },
    mocks,
    readiness: {
      overall: overallEstimate,
      domainsPracticed: practiced.length,
      label: 'Study readiness (estimate)'
    },
    todayCount: (dayMap.get(today) || []).length
  };
}
