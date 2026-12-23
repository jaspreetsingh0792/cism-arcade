// The practice page: one main button that says what it starts, and topics grouped by domain.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sessionText, viewPractice } from '../js/views.js';
import { studyPlan } from '../js/queue.js';
import { attempts, model, questions } from './helpers/pass-fixture.js';

const topics = [
  { topic: 'Small', domain: 1, n: 4 }, { topic: 'Large', domain: 1, n: 28 }, { topic: 'Loose', domain: undefined, n: 2 }
];
const page = (extra = {}) => viewPractice({
  ...model(), route: 'practice', sessionDomains: [], sessionTotal: 48, topics,
  plan: { questions: Array(10).fill({}), review: 5, pool: { review: 12, fresh: 30 } }, ...extra
});
const primaries = (html) => html.match(/class="btn[^"]*\bprimary\b[^"]*"/g) || [];

test('the start button says how many questions it starts, with the mix and the time', () => {
  const html = page();
  assert.match(html, /data-act="study-plan">Start 10 questions</);
  assert.match(html, /About 16 minutes: 5 to review, 5 new\./);
});

test('the slider runs to the number of questions available, and the box takes any number up to it', () => {
  const html = page({ sessionTotal: 1078 });
  assert.match(html, /id="session-count"[^>]*min="1" max="1078" value="10"/);
  assert.match(html, /id="session-size"[^>]*min="5" max="1080" step="5" value="10" data-total="1078"/);
  assert.match(html, /1078 available/);
  assert.match(page({ sessionTotal: 7 }), /id="session-size"[^>]*min="1" max="7" step="1"/);
});

test('domains are ticked one by one; none ticked means all, and an empty domain cannot be picked', () => {
  const on = (html) => [...html.matchAll(/name="session-domain" id="session-domain-(\w+)"[^>]* checked/g)].map((m) => m[1]);
  assert.deepEqual(on(page()), ['all']);
  assert.deepEqual(on(page({ sessionDomains: [1, 3] })), ['1', '3']);
  assert.match(page(), /id="session-domain-2"[^>]*disabled/);
});

test('the session line always adds up', () => {
  assert.equal(sessionText(10, 0, 100).about, 'About 16 minutes: all new.');
  assert.equal(sessionText(20, 3, 5).about, 'About 32 minutes: 3 to review, 5 new, 12 you got right before.');
  assert.equal(sessionText(1078, 0, 1078).about, 'About 29 hours: all new.');
  assert.equal(sessionText(1, 4, 4).start, 'Start 1 question');
});

test('one main button at a time: a resume or entry banner takes it over', () => {
  const count = (html) => primaries(html.replace(/<section class="exam-date"[\s\S]*?<\/section>/, '')).length;
  assert.equal(count(page()), 1);
  assert.equal(count(page({ resume: { decision: 'resume', label: 'Practice' } })), 1);
  assert.equal(count(page({ entryDomain: { id: 1, name: 'Governance', count: 5 } })), 1);
});

test('an empty bank offers no session', () => {
  const empty = page({ questionCount: 0, topics: [], plan: { questions: [], review: 0 } });
  assert.doesNotMatch(empty, /session-card/);
});

test('topics sit inside closed domains and each button shows its real number', () => {
  const html = page();
  assert.equal((html.match(/<details class="domain-row"/g) || []).length, 5, 'four domains and one group for untagged topics');
  assert.doesNotMatch(html, /<details class="domain-row"[^>]* open/);
  assert.match(html, /aria-label="Practise 4: Small">Practise 4</);
  assert.doesNotMatch(html, /All 4</);
  assert.match(html, /aria-label="All 28 questions: Large">All 28</);
  assert.match(html, /Other topics[\s\S]*Loose/);
});

test('the study plan fills the chosen size, half review when both pools are large', () => {
  const store = { attempts: attempts(), srs: {} };
  for (const size of [10, 25]) {
    const plan = studyPlan(questions(), store, 'today', 0, size);
    assert.equal(new Set(plan.questions).size, Math.min(size, plan.questions.length));
    assert.ok(plan.questions.length <= size);
  }
  const wrong = questions().slice(0, 24).map((q, i) => ({ id: String(i), questionId: q.id, bank: q.bank, domain: q.domain, correct: false, confidence: 'sure', at: '2026-12-01' }));
  const plan = studyPlan(questions(), { attempts: wrong, srs: {} }, 'today', 0, 25);
  assert.equal(plan.questions.length, 25);
  assert.equal(plan.review, 13);
});
