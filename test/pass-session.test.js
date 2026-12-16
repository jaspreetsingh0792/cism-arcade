// Phase 1.4 (saved-session restore policy) and 3.3 (mock lengths, checked where the action runs).
import assert from 'node:assert/strict';
import test from 'node:test';
import { EXAMS } from '../js/domains.js';
import { paidActionGate, passStatus, restoreDecision, sessionKind } from '../js/premium.js';
import { mockAvailability, QUICK_MOCK } from '../js/queue.js';
import { createSession } from '../js/session.js';

const FUTURE = '2027-06-16T00:00:00Z';
const host = 'securitycertprep.com';
const q = (n, bank = 'public') => Array.from({ length: n }, (_, i) => ({ id: `q${i}`, bank, domain: 1 }));
const saved = (kind, { owner = 'user-a', exam = 'cism', mode = 'mock', n = 25, label } = {}) => ({
  ...createSession({ mode, questions: q(n), label: label || kind, now: 0 }),
  meta: { exam, kind, paid: ['full', 'unseen', 'unseen-full', 'focus'].includes(kind), owner }
});
const access = {
  paid: passStatus('cism', { status: 'ready', rows: [{ exam: 'cism', expires_at: FUTURE }] }, { host }),
  free: passStatus('cism', { status: 'ready', rows: [] }, { host }),
  expired: passStatus('cism', { status: 'ready', rows: [{ exam: 'cism', expires_at: '2026-01-01T00:00:00Z' }] }, { host }),
  loading: passStatus('cism', { status: 'loading', rows: [] }, { host }),
  error: passStatus('cism', { status: 'error', rows: [] }, { host }),
  guest: passStatus('cism', { status: 'guest', rows: [] }, { host })
};
const ctx = (a, userId = 'user-a') => ({ exam: 'cism', userId, access: a, publicBank: 'public' });

test('free sessions resume for free users and guests', () => {
  assert.equal(restoreDecision(saved('quick'), ctx(access.free)), 'resume');
  assert.equal(restoreDecision(saved('practice', { mode: 'practice', n: 10 }), ctx(access.free)), 'resume');
  assert.equal(restoreDecision(saved('quick', { owner: null }), ctx(access.guest, null)), 'resume');
  assert.equal(restoreDecision(saved('quick', { owner: null }), ctx(access.free, 'user-a')), 'resume', 'guest session continues after sign-in');
});

test('paid sessions resume only with an active pass for the same account', () => {
  for (const kind of ['full', 'unseen', 'unseen-full', 'focus']) {
    const session = saved(kind, { n: kind.includes('full') ? 150 : 25, mode: kind === 'focus' ? 'drill' : 'mock' });
    assert.equal(restoreDecision(session, ctx(access.paid)), 'resume', kind);
    assert.equal(restoreDecision(session, ctx(access.expired)), 'locked', `${kind} expired`);
    assert.equal(restoreDecision(session, ctx(access.error)), 'locked', `${kind} check failed`);
    assert.equal(restoreDecision(session, ctx(access.loading)), 'wait', `${kind} kept while the check runs`);
    assert.equal(restoreDecision(session, ctx(access.paid, 'user-b')), 'drop', `${kind} other account`);
    assert.equal(restoreDecision(session, ctx(access.guest, null)), 'drop', `${kind} as guest`);
  }
});

test('another account’s free session is never shown (it may hold their private questions)', () => {
  assert.equal(restoreDecision(saved('quick'), ctx(access.free, 'user-b')), 'drop');
  assert.equal(restoreDecision(saved('quick'), ctx(access.guest, null)), 'drop');
});

test('exam mismatch and malformed data are dropped', () => {
  assert.equal(restoreDecision(saved('quick', { exam: 'cissp' }), ctx(access.paid)), 'drop');
  for (const bad of [null, {}, { questions: 'x' }, { questions: [] }]) assert.equal(restoreDecision(bad, ctx(access.paid)), 'drop');
});

test('legacy sessions (no meta): free ones resume, paid-looking ones need the pass, private ones are dropped', () => {
  const legacy = (mode, label, n, bank = 'public') => ({ ...createSession({ mode, questions: q(n, bank), label, now: 0 }) });
  assert.equal(sessionKind(legacy('mock', 'Quick mock', 25)), 'quick');
  assert.equal(restoreDecision(legacy('mock', 'Quick mock', 25), ctx(access.guest, null)), 'resume');
  assert.equal(restoreDecision(legacy('practice', 'Practice', 10), ctx(access.free)), 'resume');
  assert.equal(sessionKind(legacy('mock', 'Full mock', 150)), 'legacy-paid');
  assert.equal(sessionKind(legacy('mock', 'Unseen mock', 25)), 'legacy-paid', 'labels never make a session free on their own');
  assert.equal(sessionKind(legacy('mock', 'Quick mock', 150)), 'legacy-paid', 'a 150-question "Quick mock" is not trusted');
  assert.equal(restoreDecision(legacy('mock', 'Full mock', 150), ctx(access.free)), 'locked');
  assert.equal(restoreDecision(legacy('mock', 'Full mock', 150), ctx(access.paid)), 'resume');
  assert.equal(restoreDecision(legacy('drill', 'Focus areas', 10), ctx(access.free)), 'locked');
  assert.equal(restoreDecision(legacy('practice', 'My bank', 10, 'bank-123'), ctx(access.free)), 'drop');
});

test('a pass that expires during an uninterrupted mock does not end it; a new paid mock needs the pass', () => {
  // The policy is only consulted for saved (interrupted) sessions; starting is checked by paidActionGate.
  assert.equal(paidActionGate(access.paid), '');
  assert.equal(paidActionGate(access.expired), 'pass');
  assert.equal(paidActionGate(access.free), 'pass');
  assert.equal(paidActionGate(access.guest), 'pass');
  assert.equal(paidActionGate(access.loading), 'wait');
  // An interrupted paid mock after expiry needs a pass again.
  assert.equal(restoreDecision(saved('full', { n: 150 }), ctx(access.expired)), 'locked');
});

test('the focus drill and paid mocks are refused for free users by the same gate app.js uses', () => {
  for (const a of [access.free, access.guest, access.error, access.expired]) assert.notEqual(paidActionGate(a), '');
  assert.equal(paidActionGate(passStatus('cism', { status: 'ready', rows: [] }, { host: 'localhost', storage: { getItem: () => '1' } })), '', 'dev override on localhost');
});

// 3.3 mock lengths

test('a full mock needs exactly the exam length; quick needs 25', () => {
  const full = (pool) => mockAvailability('full', { pool, unseen: 0, examQuestions: 150 });
  assert.equal(full(150).ok, true, 'exactly enough');
  assert.equal(full(149).ok, false, 'one fewer');
  assert.equal(full(149).need, 150);
  assert.equal(full(149).have, 149);
  assert.equal(full(1000).ok, true, 'more than enough');
  assert.equal(full(0).ok, false, 'empty');
  assert.equal(mockAvailability('quick', { pool: QUICK_MOCK, examQuestions: 150 }).ok, true);
  assert.equal(mockAvailability('quick', { pool: QUICK_MOCK - 1, examQuestions: 150 }).ok, false);
  assert.equal(mockAvailability('quick', { pool: 0, examQuestions: 150 }).ok, false);
});

test('unseen mocks count only unseen questions', () => {
  assert.equal(mockAvailability('unseen', { pool: 1000, unseen: 24, examQuestions: 150 }).ok, false);
  assert.equal(mockAvailability('unseen', { pool: 1000, unseen: 25, examQuestions: 150 }).ok, true);
  assert.equal(mockAvailability('unseen-full', { pool: 1000, unseen: 149, examQuestions: 150 }).ok, false);
  assert.equal(mockAvailability('unseen-full', { pool: 1000, unseen: 150, examQuestions: 150 }).ok, true);
  assert.equal(mockAvailability('nope', { pool: 1, examQuestions: 1 }), null);
});

test('paid and free presets are marked; labels never call a short set "full"', () => {
  assert.equal(mockAvailability('quick', { pool: 1, examQuestions: 150 }).paid, false);
  for (const p of ['full', 'unseen', 'unseen-full']) assert.equal(mockAvailability(p, { pool: 1, examQuestions: 150 }).paid, true);
});

test('every exam’s full length comes from the registry', () => {
  for (const exam of EXAMS) {
    assert.ok(Number.isInteger(exam.questions) && exam.questions > 0, exam.id);
    assert.equal(mockAvailability('full', { pool: exam.questions, examQuestions: exam.questions }).ok, true, exam.id);
    assert.equal(mockAvailability('full', { pool: exam.questions - 1, examQuestions: exam.questions }).ok, false, exam.id);
  }
});

test('the Mock page disables a preset the pool cannot fill and explains why (private banks on and off)', async () => {
  const { viewMock } = await import('../js/views.js');
  const base = { premium: true, access: { status: 'active', premium: true }, includePrivate: true };
  const short = viewMock({ ...base, questionCount: 149, unseen: 149 });
  assert.match(short, /data-preset="full" disabled/);
  assert.match(short, /needs 150 questions[^<]*149/);
  assert.doesNotMatch(short, /Full mock <span class="btn-meta">149 questions/, 'never a 149-question "Full mock"');
  const enough = viewMock({ ...base, questionCount: 150, unseen: 150 });
  assert.match(enough, /data-preset="full"(?! disabled)/);
  const excluded = viewMock({ ...base, includePrivate: false, questionCount: 20, unseen: 20 });
  assert.match(excluded, /data-preset="quick" disabled/);
  assert.match(excluded, /needs 25 questions/);
  const free = viewMock({ questionCount: 1000, unseen: 900, access: { status: 'none' } });
  assert.match(free, /data-act="start-mock" data-preset="quick"(?! disabled)/);
});

test('the resume banner follows the policy: resume, wait, locked, drop', async () => {
  const { resumeBanner } = await import('../js/views.js');
  assert.match(resumeBanner({ label: 'Quick mock', decision: 'resume' }), /data-act="resume"/);
  assert.match(resumeBanner({ label: 'Full mock', decision: 'wait' }), /Checking your exam pass/);
  assert.doesNotMatch(resumeBanner({ label: 'Full mock', decision: 'wait' }), /data-act="resume"/);
  assert.match(resumeBanner({ label: 'Full mock', decision: 'locked' }), /needs an active CISM exam pass[\s\S]*href="#\/pass"[\s\S]*data-act="discard"/);
  assert.equal(resumeBanner({ label: 'Full mock', decision: 'drop' }), '');
  assert.equal(resumeBanner(null), '');
});
