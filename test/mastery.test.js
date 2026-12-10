import assert from 'node:assert/strict';
import test from 'node:test';
import { createMemoryStorage } from '../js/store.js';
import { isMissingRelation } from '../js/sync.js';
import { isPremium, PREMIUM_DEV_KEY } from '../js/premium.js';
import {
  focusQuestions,
  labelFor,
  MIN_ANSWERS,
  summarizeProgress,
  weightedAccuracy
} from '../js/mastery.js';

const domains = [
  { id: 1, name: 'Information Security Governance', short: 'Governance', weight: 0.18, color: '#A78BFA', deep: '#6D28D9' },
  { id: 2, name: 'Information Security Risk Management', short: 'Risk', weight: 0.20, color: '#FBBF24', deep: '#B45309' },
  { id: 3, name: 'Information Security Program', short: 'Program', weight: 0.33, color: '#2DD4BF', deep: '#0F766E' },
  { id: 4, name: 'Incident Management', short: 'Incident', weight: 0.29, color: '#FB7185', deep: '#E11D48' }
];

function row(partial) {
  return {
    id: partial.id,
    questionId: partial.questionId || partial.id,
    bank: 'public',
    correct: false,
    at: partial.at,
    domain: partial.domain ?? 1,
    topic: partial.topic || 'Topic',
    skipped: false,
    exam: partial.exam || 'cism',
    ...partial
  };
}

function times(n, make) {
  return Array.from({ length: n }, (_, i) => make(i));
}

test('recent answers outweigh older ones', () => {
  const rising = [
    ...times(5, (i) => row({ id: `w${i}`, correct: false, at: `2026-12-0${i + 1}T00:00:00` })),
    ...times(5, (i) => row({ id: `c${i}`, correct: true, at: `2026-12-1${i}T00:00:00` }))
  ];
  const weighted = weightedAccuracy(rising, 0.5);
  assert.ok(weighted > 0.9, `expected recent corrects to dominate, got ${weighted}`);
  assert.equal(labelFor(0.5, rising.length), 'focus');
  assert.equal(labelFor(weighted, rising.length), 'strong');

  const falling = rising.map((item) => ({ ...item, correct: !item.correct }));
  assert.ok(weightedAccuracy(falling, 0.5) < 0.1);
});

test('labels wait for the minimum and then split strong, on track, and focus', () => {
  assert.equal(labelFor(1, MIN_ANSWERS - 1), null);
  assert.equal(labelFor(null, MIN_ANSWERS), null);
  assert.equal(labelFor(0.8, MIN_ANSWERS), 'strong');
  assert.equal(labelFor(0.79, MIN_ANSWERS), 'on-track');
  assert.equal(labelFor(0.65, MIN_ANSWERS), 'on-track');
  assert.equal(labelFor(0.64, MIN_ANSWERS), 'focus');
});

test('skipped answers are ignored and another exam is ignored', () => {
  const attempts = [
    ...times(5, (i) => row({ id: `s${i}`, correct: false, skipped: true, at: `2026-12-0${i + 1}T00:00:00` })),
    ...times(5, (i) => row({ id: `c${i}`, correct: true, at: `2026-12-0${i + 1}T01:00:00` })),
    ...times(6, (i) => row({ id: `x${i}`, exam: 'cissp', domain: 2, correct: false, at: `2026-12-0${i + 1}T02:00:00` }))
  ];
  const progress = summarizeProgress({ attempts, domains, exam: 'cism', now: new Date(2026, 11, 10, 12) });
  assert.equal(progress.n, 5);
  assert.equal(progress.accuracy, 1);
  assert.equal(progress.domains[0].label, 'strong');
  assert.equal(progress.domains[1].n, 0);
  assert.equal(progress.domains[1].label, null);
});

test('mastery names strong, on track, and focus, and leaves a thin domain unlabeled', () => {
  const attempts = [
    ...times(2, (i) => row({ id: `c${i}`, domain: 1, topic: 'Charter', correct: false, at: `2026-12-0${i + 1}T08:00:00` })),
    ...times(6, (i) => row({ id: `g${i}`, domain: 1, topic: 'Charter', correct: true, at: `2026-12-0${i + 3}T08:00:00` })),
    ...times(6, (i) => row({ id: `r${i}`, domain: 2, topic: 'Risk assessment', correct: false, at: `2026-12-0${i + 1}T09:00:00` })),
    ...times(2, (i) => row({ id: `i${i}`, domain: 3, topic: 'Program', correct: false, at: `2026-12-0${i + 1}T10:00:00` })),
    ...times(4, (i) => row({ id: `p${i}`, domain: 3, topic: 'Program', correct: true, at: `2026-12-0${i + 3}T10:00:00` })),
    ...times(3, (i) => row({ id: `n${i}`, domain: 4, topic: 'Response', correct: false, at: `2026-12-0${i + 1}T11:00:00` }))
  ];
  const progress = summarizeProgress({ attempts, domains, exam: 'cism', now: new Date(2026, 11, 10, 12) });
  assert.equal(progress.domains[0].label, 'strong');
  assert.equal(progress.domains[1].label, 'focus');
  assert.equal(progress.domains[2].label, 'on-track');
  assert.equal(progress.domains[3].label, null);
  assert.equal(progress.domains[3].n, 3);
  assert.equal(progress.weakest.short, 'Risk');
  assert.equal(progress.readiness.domainsUsed, 3);
  assert.equal(progress.readiness.domainsTotal, 4);
  assert.equal(typeof progress.readiness.score, 'number');
  assert.ok(progress.readiness.score > 0 && progress.readiness.score < 100);
  assert.match(progress.readiness.caveat, /not a prediction/i);
  assert.match(progress.readiness.caveat, /left out/);
  assert.equal(progress.missedTopics[0].topic, 'Risk assessment');
  assert.ok(progress.missedTopics[0].misses > progress.missedTopics[1].misses);
  assert.equal(progress.trend.filter((point) => point.accuracy != null).length >= 3, true);
});

test('readiness stays blank until one domain has enough answers', () => {
  const progress = summarizeProgress({
    attempts: times(4, (i) => row({ id: `a${i}`, correct: true, at: `2026-12-0${i + 1}T00:00:00` })),
    domains,
    now: new Date(2026, 11, 10, 12)
  });
  assert.equal(progress.readiness.score, null);
  assert.equal(progress.domains[0].label, null);
  assert.match(progress.readiness.caveat, /not a prediction/i);
  assert.equal(progress.weakest.short, 'Governance');
});

test('focus drill takes misses in the weakest domains, then other misses', () => {
  const attempts = [
    ...times(5, (i) => row({ id: `w${i}`, questionId: `w${i}`, domain: 1, correct: false, topic: 'Policy', at: `2026-12-0${i + 1}T00:00:00` })),
    row({ id: 'old-miss', questionId: 'other-miss', domain: 2, correct: false, topic: 'Treatment', at: '2026-12-01T00:00:00' }),
    ...times(5, (i) => row({ id: `s${i}`, questionId: `s${i}`, domain: 2, correct: true, topic: 'Treatment', at: `2026-12-0${i + 2}T00:00:00` }))
  ];
  const questions = [
    { id: 'w0', bank: 'public', domain: 1 },
    { id: 'kept', bank: 'public', domain: 1 },
    { id: 'other-miss', bank: 'public', domain: 2 },
    { id: 'filler', bank: 'public', domain: 1 }
  ];
  const progress = summarizeProgress({ attempts, questions, domains: domains.slice(0, 2), now: new Date(2026, 11, 10, 12) });
  assert.equal(progress.domains[0].label, 'focus');
  assert.equal(progress.domains[1].label, 'strong');
  assert.deepEqual(focusQuestions(questions, attempts, progress).map((q) => q.id), ['w0', 'other-miss', 'kept', 'filler']);
});

test('isPremium is false unless the dev flag names the exam', () => {
  const storage = createMemoryStorage();
  assert.equal(isPremium('cism', storage), false);
  storage.setItem(PREMIUM_DEV_KEY, 'cissp');
  assert.equal(isPremium('cism', storage), false);
  assert.equal(isPremium('CISSP', storage), true);
  storage.setItem(PREMIUM_DEV_KEY, 'cism, cissp');
  assert.equal(isPremium('cism', storage), true);
  assert.equal(isPremium('ccsp', storage), false);
  storage.setItem(PREMIUM_DEV_KEY, '1');
  assert.equal(isPremium('ccsp', storage), true);
  storage.removeItem(PREMIUM_DEV_KEY);
  assert.equal(isPremium('cism', storage), false);
});

test('a missing attempts table is recognised so the app can stay on local data', () => {
  assert.equal(isMissingRelation({ code: 'PGRST205', message: 'Could not find the table public.attempts in the schema cache' }), true);
  assert.equal(isMissingRelation({ code: '42P01', message: 'relation "attempts" does not exist' }), true);
  assert.equal(isMissingRelation({ message: 'permission denied' }), false);
});
