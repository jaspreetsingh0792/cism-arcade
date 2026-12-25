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
  assert.match(viewSession(session), /<div class="actions">\s*<label class="confidence-picker">Picked A\. How confident\?[\s\S]*?<\/label><button[^>]*data-act="check"/, 'the rating stays beside Check answer');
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

test('mixed plans reserve five new items and use mastered items only to fill up', () => {
  const prior = questions.slice(0,10).map(q => ({bank:q.bank,questionId:q.id,correct:false}));
  const mixed = studyPlan(questions, {attempts:prior,srs:{}}, 'today');
  assert.equal(mixed.review,5);
  assert.ok(mixed.questions.slice(5).every(q => Number(q.id) >= 10));
  const mastered = questions.map(q => ({bank:q.bank,questionId:q.id,correct:true}));
  const all = studyPlan(questions,{attempts:mastered,srs:{}},'today');
  assert.equal(all.questions.length,10,'known questions fill a session when nothing else is left');
  assert.deepEqual([all.review,all.pool.fresh],[0,0]);
});

test('unseen mocks exclude skipped items and disable short pools', async () => {
  const { viewMock } = await import('../js/views.js');
  assert.equal(unseenPool(questions,[{ ...attempts[0], skipped:true }]).length,14);
  const html = viewMock({questionCount:200, unseen:30, premium:true});
  assert.match(html,/data-preset="unseen-full" disabled/);
  assert.doesNotMatch(html,/data-preset="unseen" disabled/);
});

test('correct guesses respect review timing, while confident misses remain available', () => {
  const store = { attempts, srs: { 'one:1': {due:600000}, 'one:2': {due:600000} } };
  const ids = now => studyPlan(questions, store, 'today', now).questions.map(q => q.id);
  assert.equal(ids(0)[0], '2');
  assert.ok(!ids(599999).includes('1'));
  assert.ok(ids(600000).includes('1'));
});

test('wrong choice explanation is shown once and carried into results, with confidence context', () => {
  const q = { ...questions[0], rationales: [null, 'Wrong <choice>', 'Other reason', null] };
  const session = selectOption(createSession({mode:'practice',questions:[q],label:'Practice'}),1);
  session.confidence = 'sure';
  const checked = checkAnswer(session).session;
  for (const html of [viewSession(checked),viewSession(continueSession(checked))]) {
    assert.equal(html.split('Wrong &lt;choice&gt;').length,2);
    assert.match(html,/Confident miss/);
    assert.doesNotMatch(html,/<choice>/);
  }
  assert.match(viewSession(checked), /Other reason/);
});

test('a correct guess is flagged for review without changing the score', () => {
  const session = selectOption(createSession({mode:'practice',questions:[questions[0]],label:'Practice'}),0);
  session.confidence = 'guess';
  const checked = checkAnswer(session).session;
  assert.match(viewSession(checked),/10 minutes/);
  const html = viewSession(continueSession(checked));
  assert.match(html,/Correct guess/);
  assert.match(html,/1\/1/);
});

test('fresh practice fills coverage gaps before adding more familiar domains', () => {
  const pool = [1,2,3,4].flatMap(domain => questions.map(q => ({...q,domain,id:domain+'-'+q.id})));
  const prior = pool.filter(q => q.domain !== 4 && Number(q.id.split('-')[1]) < 5)
    .map(q => ({bank:q.bank,questionId:q.id,domain:q.domain,correct:true}));
  const plan = studyPlan(pool,{attempts:prior,srs:{}},'today');
  assert.deepEqual(plan.questions.slice(0,5).map(q => q.domain),[4,4,4,4,4]);
  assert.equal(new Set(plan.questions.map(q=>q.id)).size,10);
  assert.equal(new Set(studyPlan(pool,{attempts:[],srs:{}},'today').questions.slice(0,4).map(q=>q.domain)).size,4);
});

test('after baseline coverage the weakest domain gets the first new question', () => {
  const pool = [1,2].flatMap(domain => questions.map(q => ({...q,domain,id:domain+'-'+q.id})));
  const prior = pool.filter(q=>Number(q.id.split('-')[1])<5).map(q=>({
    bank:q.bank, questionId:q.id, domain:q.domain, correct:q.domain===1, at:'2026-01-01'
  }));
  const repeats = prior.map(a=>({...a,correct:true,at:'2026-01-02'}));
  const plan = studyPlan(pool,{attempts:[...prior,...repeats],srs:{}},'today');
  assert.equal(plan.questions[0].domain,2);
  assert.equal(plan.review,0);
});
