import assert from 'node:assert/strict';
import test from 'node:test';
import { createSession } from '../js/session.js';

const question = (id) => ({ id, domain: 1, topic: 'Topic', stem: 'Stem?', options: ['a', 'b', 'c', 'd'], answer: 1, explanation: 'Because.' });
const marks = (html) => [...html.matchAll(/<i( class="([^"]*)")?><\/i>/g)].map((m) => m[2] || '');

test('the session rail has one mark per question and shows what happened so far', async () => {
  const { sessionRail } = await import('../js/views.js');
  const session = createSession({ mode: 'practice', label: 'Practice session', questions: [1, 2, 3, 4].map(question) });
  session.log = [{ correct: true }, { correct: false }, { correct: false, skipped: true }];
  session.index = 3;
  const html = sessionRail(session);
  assert.deepEqual(marks(html), ['ok', 'no', 'skip', 'now']);
  assert.match(html, /^<div class="rail" aria-hidden="true">/, 'decorative: the count is already in words beside it');
});

test('a mock exam rail never shows right or wrong before the end', async () => {
  const { sessionRail } = await import('../js/views.js');
  const session = createSession({ mode: 'mock', label: 'Mock exam', questions: [1, 2, 3].map(question) });
  session.log = [{ correct: true }, { correct: false }];
  session.index = 2;
  assert.deepEqual(marks(sessionRail(session)), ['done', 'done', 'now']);
});

test('a long session gets one bar instead of a mark per question', async () => {
  const { sessionRail, RAIL_MARKS } = await import('../js/views.js');
  const session = createSession({ mode: 'mock', label: 'Mock exam', questions: Array.from({ length: RAIL_MARKS + 110 }, (_, i) => question(i)) });
  session.index = 15;
  assert.match(sessionRail(session), /class="rail rail-bar" aria-hidden="true"><i style="width:10%"><\/i>/);
});

test('the entry motion is marked on the first draw of a step only', async () => {
  const { viewSession } = await import('../js/views.js');
  const session = createSession({ mode: 'practice', label: 'Practice session', questions: [question('a'), question('b')] });
  assert.match(viewSession(session, Date.now()), /class="session enter"/);
  assert.match(viewSession({ ...session, selected: 0, selections: [0] }, Date.now()), /class="session"/, 'picking an option redraws without replaying it');
  assert.match(viewSession({ ...session, index: 1 }, Date.now()), /class="session enter"/);
});
