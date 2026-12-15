import test from 'node:test';
import assert from 'node:assert/strict';
import { mistakeNotebook, missedQueue } from '../js/queue.js';
import { viewReview } from '../js/views.js';

const a = { id: 'a', bank: 'one', topic: '<tag>', domain: 1 };
const b = { ...a, bank: 'two' };
const miss = { bank: 'one', questionId: 'a', correct: false, at: '2026-01-01', choiceText: '<script>' };
const rows = [{ ...miss, at: '2026-01-02' }, miss, { ...miss, bank: 'two' }];

test('the notebook tracks repeated misses independently by bank and clears corrected items', () => {
  const notebook = mistakeNotebook([a,b], rows);
  assert.deepEqual(notebook.map(r => r.count), [2,1]);
  assert.deepEqual(missedQueue([a,b], [...rows, { ...miss, at: '2026-01-03', correct: true }]), [b]);
  assert.equal(mistakeNotebook([], rows).length, 0);
});

test('the notebook escapes imported text and allows single question retries', () => {
  const html = viewReview({ notebook: mistakeNotebook([a], rows), missed: 1 });
  assert.match(html, /&lt;tag&gt;/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /data-act="retry-mistake"/);
  assert.match(viewReview({ notebook: [], missed: 0 }), /No mistakes/);
});
