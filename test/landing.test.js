import assert from 'node:assert/strict';
import test from 'node:test';
import { viewChooseExam } from '../js/views.js';

test('the landing shows a question straight after the hero and links today’s quiz', () => {
  const returning = viewChooseExam('cissp', false, null);
  assert.ok(returning.indexOf('id="try"') < returning.indexOf('class="stat-band'), 'sample question comes before the stats');
  assert.match(returning, /href="daily\/cissp\/" data-track="home-daily" data-exam="cissp"/);
  assert.match(returning, /<a class="btn small primary" href="#\/practice">Practise more CISSP questions<\/a>/);

  const first = viewChooseExam('cism', true, null);
  assert.match(first, /data-act="scroll" data-to="try">Try a question now</);
  assert.match(first, /href="daily\/" data-track="home-daily"/);
  assert.match(first, /data-to="certs">Choose your exam and keep going</);
});

test('a finished mock offers to share the score and the daily question', async () => {
  const { viewSession } = await import('../js/views.js');
  const question = { id: 'cism-x-1', domain: 'governance', stem: 'Which is first?', options: ['A1', 'B1', 'C1', 'D1'], answer: 1, explanation: 'Because.' };
  const base = { label: 'Quick mock', phase: 'summary', index: 0, questions: [question], log: [{ correct: true }], startedAt: 0, finishedAt: 60000, allottedMs: 96000 };
  const mock = viewSession({ ...base, mode: 'mock' }, 60000);
  assert.match(mock, /data-act="share-score" data-score="100" data-total="1"/);
  assert.match(mock, /href="daily\/cism\/" data-track="mock-daily"/);
  assert.doesNotMatch(viewSession({ ...base, mode: 'practice' }, 60000), /share-score/);
});

test('the try-it question comes from the chosen exam once its sample loads', () => {
  const sample = { q: 'What is the ALE?', options: ['$2,000,000', '$20,000', '$200,000', '$10,000'], answer: 1, trap: 'Multiplying by 10.' };
  const cissp = viewChooseExam('cissp', false, null, sample);
  assert.match(cissp, /<h2>A CISSP question, the way the exam asks it<\/h2>/);
  assert.match(cissp, /data-answer="1" data-right="Correct\." data-wrong="Not quite\. The best answer is B\."/);
  assert.match(cissp, /What is the ALE\?/);
  const fresh = viewChooseExam('cissp', true, null, sample);
  assert.match(fresh, /A manager-level question/, 'first-time visitors without an exam keep the built-in sample');
  assert.match(viewChooseExam('cism', false, null), /data-right="Correct\. Assess first, then choose controls\."/);
});
