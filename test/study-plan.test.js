import test from 'node:test';
import assert from 'node:assert/strict';
import { studyPlan, unseenPool } from '../js/queue.js';
import { createSession, selectOption, checkAnswer, continueSession } from '../js/session.js';
import { viewSession } from '../js/views.js';
import { mergeStores, scheduleAttempt } from '../js/store.js';

const questions = Array.from({length: 15}, (_, i) => ({
  id: String(i), bank: 'one', domain: 1, topic: 'Strategy', stem: 'Pick', options: ['A','B','C','D'], answer: 0
}));
const attempts = ['unsure','guess','sure','sure'].map((confidence,i) => ({
  id: String(i), questionId: String(i), bank: 'one', at: '2026-12-01', confidence, correct: i % 2 === 1
}));

test('plan prioritises confident mistakes, includes guesses and due cards and stays deterministic', () => {
  const store = { attempts, srs: { 'one:3': {due: 1} } };
  const plan = studyPlan(questions, store, 'today', 2);
  assert.equal(plan.questions.length, 10);
  assert.deepEqual(plan.questions.slice(0,4).map(q => q.id), ['2','0','1','3']);
  assert.deepEqual(plan, studyPlan(questions, store, 'today', 2));
  assert.equal(plan.review, 4);
  assert.equal(new Set(plan.questions).size, 10);
  assert.equal(unseenPool(questions, attempts).length, 11);
  assert.equal(unseenPool(questions, attempts.map(a => ({...a,bank:'other'}))).length, 15);
});

test('confidence is optional and resets when changing the answer or moving on', () => {
  const session = selectOption(createSession({ mode: 'practice', questions, label: 'Practice' }), 0);
  assert.match(viewSession(session), /How confident/);
  assert.doesNotMatch(viewSession({...session,mode:'mock'}), /How confident/);
  assert.doesNotMatch(viewSession({...session,mode:'srs'}), /How confident/);
  session.confidence = 'guess';
  const checked = checkAnswer(session);
  assert.equal(checked.attempt.confidence,'guess');
  assert.equal(selectOption(session,1).confidence,null);
  assert.equal(continueSession(checked.session).confidence,null);
  const updated = scheduleAttempt({srs:{}},checked.attempt,null,0);
  assert.equal(updated.srs['one:0'].due,600000);
  const store = mergeStores({attempts:[{id:'one'}]}, {attempts:[{id:'one',confidence:'guess'}]});
  assert.equal(store.attempts[0].confidence,'guess');
});

test('mixed plans reserve five new items and exclude mastered items until due', () => {
  const prior = questions.slice(0,10).map(q => ({bank:q.bank,questionId:q.id,correct:false}));
  const mixed = studyPlan(questions, {attempts:prior,srs:{}}, 'today');
  assert.equal(mixed.review,5);
  assert.ok(mixed.questions.slice(5).every(q => Number(q.id) >= 10));
  const mastered = questions.map(q => ({bank:q.bank,questionId:q.id,correct:true}));
  assert.deepEqual(studyPlan(questions,{attempts:mastered,srs:{}},'today').questions,[]);
});

test('unseen mocks exclude skipped items and disable short pools', async () => {
  const { viewMock } = await import('../js/views.js');
  assert.equal(unseenPool(questions,[{ ...attempts[0], skipped:true }]).length,14);
  const html = viewMock({questionCount:200, unseen:30});
  assert.match(html,/data-preset="unseen-full" disabled/);
  assert.doesNotMatch(html,/data-preset="unseen" disabled/);
});
