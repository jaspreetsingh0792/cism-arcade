// Results of a free quick mock invite the visitor to the exam pass waitlist; paid mocks and practice do not.
import assert from 'node:assert/strict';
import test from 'node:test';
import { setExam } from '../js/domains.js';
import { createSession } from '../js/session.js';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { viewSession } = await import('../js/views.js');

const question = { id: 'q1', domain: 1, topic: 'Risk', stem: 'Stem', options: ['A', 'B', 'C', 'D'], answer: 0, explanation: 'Because.' };
function finished(mode, paid) {
  const session = createSession({ mode, questions: [question], label: mode, allottedMs: mode === 'mock' ? 60000 : null, now: 0 });
  return { ...session, phase: 'summary', finishedAt: 30000, log: [{ correct: true }], meta: { exam: 'cissp', kind: mode, paid, owner: null } };
}

test('a finished free quick mock links to the exam pass with the mock-summary source', () => {
  setExam('cissp');
  const html = viewSession(finished('mock', false), 0);
  assert.match(html, /Ready for the full 150-question CISSP mock\?/);
  assert.match(html, /<a class="btn" href="#\/pass" data-track="pass-discovery" data-source="mock-summary" data-exam="cissp">See the exam pass<\/a>/);
  assert.match(html, /isn’t on sale yet/);
});

test('no invitation after a paid mock or after practice', () => {
  setExam('cissp');
  assert.doesNotMatch(viewSession(finished('mock', true), 0), /mock-summary/);
  assert.doesNotMatch(viewSession(finished('practice', false), 0), /mock-summary/);
});
