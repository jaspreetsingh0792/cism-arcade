import test from 'node:test';
import assert from 'node:assert/strict';
import { answerMilestones } from '../js/visits.js';
import { build } from '../scripts/build-pages.mjs';

const first = {at:'2027-01-01T23:59:00'};
const next = {at:'2027-01-02T00:01:00'};
const skip = {...first,skipped:true};

test('only actual answers count toward activation milestones', () => {
  assert.deepEqual(answerMilestones([],skip),[]);
  assert.deepEqual(answerMilestones([skip],next),['first-answer']);
  assert.deepEqual(answerMilestones([first,first,first,skip],first),[]);
  assert.deepEqual(answerMilestones([first,first,first,first,skip],next),['five-answers','second-study-day']);
});

test('second study day is emitted once even with out-of-order saved history', () => {
  assert.deepEqual(answerMilestones([first],first),[]);
  assert.deepEqual(answerMilestones([first],next),['second-study-day']);
  assert.deepEqual(answerMilestones([next,first],next),[]);
  assert.deepEqual(answerMilestones([first],{...next,skipped:true}),[]);
});

test('private email pages omit analytics and suppress outgoing referrers', () => {
  const pages = build();
  for (const name of ['confirm','unsubscribe','answer']) {
    const html = pages.get('daily/'+name+'.html');
    assert.doesNotMatch(html,/umami|data-website-id/i);
    assert.match(html,/name="referrer" content="no-referrer"/);
    assert.match(html,/type="module"/);
  }
  assert.match(pages.get('cism/index.html'),/data-website-id/);
});
