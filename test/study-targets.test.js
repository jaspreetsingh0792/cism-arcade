import test from 'node:test';
import assert from 'node:assert/strict';
import { coverageGoal } from '../js/queue.js';
import { summarize } from '../js/analytics.js';
import { confidencePanel, examDatePanel } from '../js/views.js';

const questions = Array.from({length: 6}, (_, i) => ({bank:'a',id:String(i),domain:1}));
const today = '2027-01-03';
const examDate = '2027-01-05';
const answer = (id, opts={}) => ({bank:'a',questionId:String(id),domain:1,correct:false,at:today+'T10:00:00', ...opts});
test('coverage credits first answers only and includes unanswered mock skips', () => {
  const rows = [answer(0),answer(0),answer(1,{skipped:true}),answer(2,{bank:'b'}),answer(3),answer(3,{at:'2027-01-02T10:00:00'})];
  const goal = coverageGoal(questions,rows,today,examDate);
  assert.deepEqual([goal.done,goal.target,goal.remaining,goal.items.length],[1,3,4,2]);
  assert.ok(goal.items.every(q => !['0','3'].includes(q.id)));
  const last = coverageGoal(questions,rows,today,'2027-01-04');
  assert.ok(last.items.some(q => q.id === '1'));
  assert.match(examDatePanel({today,examDate,goal}),/Practise 2 unanswered/);
  const met = coverageGoal(questions,rows.concat(answer(1),answer(2)),today,examDate);
  assert.equal(met.items.length,0);
  assert.match(examDatePanel({today,examDate,goal:met}),/Daily goal reached/);
});
test('goal recalculates next day, caps sessions and stops on exam day', () => {
  const bank = Array.from({length:30},(_,i)=>({...questions[0],id:String(i)}));
  const goal = coverageGoal(bank,[answer(1)],'2027-01-04',examDate);
  assert.deepEqual([goal.done,goal.target,goal.items.length],[0,29,10]);
  assert.equal(coverageGoal(bank,[],examDate,examDate),null);
});
test('confidence uses rated first answers, excluding retries, skips and unrated attempts', () => {
  const attempts = [answer(0,{confidence:'sure'}),answer(0,{correct:true,confidence:'sure',at:today+'T11:00:00'}),
    answer(1,{confidence:'guess',correct:true}),answer(2,{confidence:'unsure',skipped:true}),answer(3)];
  const {ratings} = summarize({attempts,questions});
  assert.deepEqual(ratings.map(r=>[r.value,r.correct,r.n]),[['sure',0,1],['guess',1,1]]);
  assert.match(confidencePanel(ratings),/missed 1 question /);
  assert.equal(confidencePanel([]),'');
});
