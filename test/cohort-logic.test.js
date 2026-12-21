import assert from 'node:assert/strict';
import test from 'node:test';
import { weeklyProgress, cellLevel, cohortTracker, compareSnapshot, MIN_ATTEMPTS, MIN_GROUP } from '../js/cohort-logic.js';
import { examById } from '../js/domains.js';

const domains = examById('cism').domains;
const row = (no, name, domain, attempts, correct) => ({ member_no: no, display_name: name, domain, attempts, correct });

test('a domain where most students are below the threshold becomes the focus', () => {
  const rows = [
    row(1, 'Ana', 1, 20, 18), row(1, 'Ana', 2, 20, 10),
    row(2, 'Ben', 1, 20, 8), row(2, 'Ben', 2, 20, 12),
    row(3, 'Cy', 1, 20, 16), row(3, 'Cy', 2, 20, 6)
  ];
  const t = cohortTracker(rows, domains);
  assert.equal(t.total, 3);
  assert.equal(t.focus.domain, 2);
  assert.equal(t.focus.below, 3);
  assert.equal(t.focus.total, 3);
  assert.equal(t.focus.avg, Math.round((50 + 60 + 30) / 3));
  assert.deepEqual(t.focus.weakest.map((w) => [w.name, w.pct]), [['Cy', 30], ['Ana', 50], ['Ben', 60]], 'weakest first');
});

test('a tie for the focus domain goes to the lower domain index', () => {
  const rows = [row(1, 'Ana', 1, 20, 4), row(1, 'Ana', 3, 20, 4), row(2, 'Ben', 1, 20, 4), row(2, 'Ben', 3, 20, 4)];
  assert.equal(cohortTracker(rows, domains).focus.domain, 1);
  const later = [row(1, 'Ana', 3, 20, 4), row(2, 'Ben', 3, 20, 4), row(1, 'Ana', 1, 20, 4)];
  assert.equal(cohortTracker(later, domains).focus.domain, 3, 'a higher count beats a lower index');
});

test('nobody below the threshold means no focus domain', () => {
  const rows = [row(1, 'Ana', 1, 20, 18), row(2, 'Ben', 1, 20, 16)];
  const t = cohortTracker(rows, domains);
  assert.equal(t.focus, null);
  assert.equal(t.domains[0].below, 0);
  assert.equal(t.domains[0].avg, 85);
});

test('fewer than 20 attempts is "not enough data": no percentage, not counted, not averaged', () => {
  assert.equal(MIN_ATTEMPTS, 20, 'five answers are too few to judge a student');
  const rows = [row(1, 'Ana', 1, 19, 0), row(2, 'Ben', 1, 20, 20), row(3, 'Cy', null, 0, 0)];
  const t = cohortTracker(rows, domains);
  assert.equal(t.total, 3, 'a member with no attempts is still a student');
  const ana = t.students[0].cells[0];
  assert.deepEqual([ana.pct, ana.level, ana.attempts], [null, 'none', 19]);
  assert.equal(t.domains[0].counted, 1);
  assert.equal(t.domains[0].below, 0);
  assert.equal(t.domains[0].avg, 100);
  assert.equal(t.focus, null);
  assert.equal(t.students[2].cells.every((c) => c.pct == null), true);
  assert.equal(cohortTracker(rows, domains, { minAttempts: 19 }).focus.domain, 1, 'the minimum is a parameter');
});

test('changing the threshold changes who is below and the colours', () => {
  const rows = [row(1, 'Ana', 1, 100, 62), row(2, 'Ben', 1, 100, 68), row(3, 'Cy', 1, 100, 90)];
  const at = (threshold) => cohortTracker(rows, domains, { threshold });
  assert.equal(at(60).domains[0].below, 0);
  assert.equal(at(65).domains[0].below, 1);
  assert.equal(at(70).domains[0].below, 2);
  assert.deepEqual(at(65).students.map((s) => s.cells[0].level), ['red', 'amber', 'green']);
  assert.deepEqual(at(70).students.map((s) => s.cells[0].level), ['red', 'red', 'green']);
  assert.equal(at(60).focus, null);
  assert.equal(at(65).threshold, 65);
});

test('colour bands: below is red, within 10 points above is amber, otherwise green', () => {
  assert.equal(cellLevel(64, 65), 'red');
  assert.equal(cellLevel(65, 65), 'amber');
  assert.equal(cellLevel(74, 65), 'amber');
  assert.equal(cellLevel(75, 65), 'green');
  assert.equal(cellLevel(null, 65), 'none');
});

test('students with the same display name stay separate; empty input is safe', () => {
  const rows = [row(1, 'Sam', 1, 20, 2), row(2, 'Sam', 1, 20, 18)];
  const t = cohortTracker(rows, domains);
  assert.equal(t.total, 2);
  assert.equal(t.domains[0].below, 1);
  assert.equal(cohortTracker([], domains).total, 0);
  assert.equal(cohortTracker(null, domains).focus, null);
});

test('the output has one cell per exam domain, in the exam order', () => {
  const t = cohortTracker([row(1, 'Ana', 4, 20, 20)], domains);
  assert.deepEqual(t.students[0].cells.map((c) => c.domain), domains.map((d) => d.id));
  assert.equal(t.domains.length, domains.length);
});

test('comparing a snapshot with answers since: change in average, hidden below 3 students', () => {
  const snapshot = { threshold: 65, min_attempts: 20, domains: [
    { domain: 1, counted: 3, avg: 55, below: 2 }, { domain: 2, counted: 1, avg: 40, below: 1 }] };
  const after = cohortTracker([
    row(1, 'Ana', 1, 20, 16), row(2, 'Ben', 1, 20, 14), row(3, 'Cy', 1, 20, 12),
    row(1, 'Ana', 2, 20, 10), row(2, 'Ben', 2, 20, 18)], domains);
  const [d1, d2, d3] = compareSnapshot(snapshot, after, domains);
  assert.deepEqual(d1, { domain: 1, before: { counted: 3, avg: 55, below: 2 }, after: { counted: 3, avg: 70, below: 1 }, change: 15 });
  assert.deepEqual(d2.before, { counted: 1, avg: null, below: null }, 'one student: their score would show');
  assert.deepEqual(d2.after, { counted: 2, avg: null, below: null });
  assert.equal(d2.change, null);
  assert.deepEqual(d3, { domain: 3, before: { counted: 0, avg: null, below: null }, after: { counted: 0, avg: null, below: null }, change: null });
  assert.equal(MIN_GROUP, 3);
});

test('snapshot values are coerced to numbers, so nothing else reaches the page', () => {
  const [d1] = compareSnapshot({ domains: [{ domain: '1', counted: '4', avg: '<b>x</b>', below: '2' }] }, null, domains);
  assert.deepEqual(d1.before, { counted: 4, avg: null, below: 2 });
  assert.equal(compareSnapshot(null, null, domains).length, domains.length);
  assert.equal(compareSnapshot({ domains: 'nope' }, null, domains)[0].before.counted, 0);
});

test('weekly trends detect turnover even when the qualifying count is unchanged', () => {
  const prior = [10, 12, 14, 8, 0];
  const recent = [12, 14, 16, 0, 20];
  const rows = prior.map((n,i) => row(i+1, 'Sam', 1, (n ? 20 : 0)+(recent[i] ? 20 : 0), n+recent[i]));
  const week = recent.map((n,i) => row(i+1, 'Sam', n ? 1 : null, n ? 20 : 0, n));
  const result = weeklyProgress(rows, week, domains);
  assert.equal(result.active, 4);
  assert.equal(result.paused.length, 1);
  assert.deepEqual(result.domains[0], { domain: 1, before: 4, after: 4, joined: 1, lost: 1, paired: 3, from: 60, to: 70, change: 10 });
  assert.equal(result.domains[1].change, null);
  week[0].attempts = 19;
  assert.equal(weeklyProgress(rows, week, domains).domains[0].from, null);
  assert.equal(weeklyProgress(rows, week, domains).domains[0].to, null);
});

test('missing or inconsistent windows cannot create inactivity or progress claims', () => {
  const rows = [row(1, 'S', 1, 21, 14)];
  for (const bad of [null, [], [row(1,'Other',1,21,14)], [row(1,'S',1,22,14)], [row(1,'S',1,20,10)]]) {
    assert.equal(weeklyProgress(rows,bad,domains),null);
  }
  const none = [row(1,'S',null,0,0)];
  assert.deepEqual(weeklyProgress(none,none,domains).paused, []);
});

test('selective attrition cannot inflate the paired change', () => {
  const rows = [], week = [];
  for (let i=1;i<=16;i++) {
    rows.push(row(i,'S'+i,1,i<=10 ? 40 : 20,i<=10 ? 24 : 5));
    week.push(row(i,'S'+i,i<=10 ? 1 : null,i<=10 ? 20 : 0,i<=10 ? 12 : 0));
  }
  const d = weeklyProgress(rows,week,domains).domains[0];
  assert.equal(d.lost,6);
  assert.equal(d.change,0);
});
