import test from 'node:test';
import assert from 'node:assert/strict';
import { cardLines } from '../js/score-card.js';

test('score card text for a mock and a daily quiz', () => {
  assert.deepEqual(cardLines({ exam: 'CISSP', kind: 'mock', right: 78, total: 100, path: '/cissp/' }), {
    label: 'CISSP practice mock', big: '78%', sub: 'on 100 questions', grid: null,
    footer: 'Free practice questions · securitycertprep.com/cissp/'
  });
  const daily = cardLines({ exam: 'CISM', kind: 'daily', right: 7, total: 10, grid: [true, false], path: '/daily/cism/' });
  assert.equal(daily.big, '7/10');
  assert.equal(daily.sub, '70% on today’s questions');
  assert.equal(daily.label, 'CISM daily quiz');
});
