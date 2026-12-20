import assert from 'node:assert/strict';
import test from 'node:test';
import { cellLevel, cohortTracker, compareSnapshot, daysSince, MIN_ATTEMPTS, snapshotData } from '../js/cohort-logic.js';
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

test('a snapshot keeps group figures only, with the rules they were worked out with', () => {
  const rows = [row(1, 'Ana', 1, 20, 10), row(2, 'Ben', 1, 20, 18)];
  const snap = snapshotData(cohortTracker(rows, domains, { threshold: 70 }));
  assert.deepEqual(Object.keys(snap).sort(), ['domains', 'minAttempts', 'threshold', 'total']);
  assert.equal(snap.threshold, 70);
  assert.equal(snap.minAttempts, MIN_ATTEMPTS);
  assert.deepEqual(snap.domains[0], { domain: 1, counted: 2, avg: 70, below: 1 });
  assert.doesNotMatch(JSON.stringify(snap), /Ana|Ben|member_no|key|name/, 'no student names or numbers');
});

test('comparing a snapshot with answers since: change in average, null when a side lacks data', () => {
  const before = snapshotData(cohortTracker([row(1, 'Ana', 1, 20, 10), row(2, 'Ben', 1, 20, 12)], domains));
  const after = cohortTracker([row(1, 'Ana', 1, 20, 16), row(2, 'Ben', 1, 20, 14), row(1, 'Ana', 2, 20, 10)], domains);
  const [d1, d2] = compareSnapshot(before, after, domains);
  assert.deepEqual(d1, { domain: 1, before: { counted: 2, avg: 55, below: 2 }, after: { counted: 2, avg: 75, below: 0 }, change: 20 });
  assert.equal(d2.change, null, 'domain 2 had no data in the snapshot');
  assert.equal(compareSnapshot(null, null, domains).length, domains.length);
});

test('days since a snapshot: rounded up, at least one', () => {
  const now = Date.parse('2026-12-20T12:00:00Z');
  assert.equal(daysSince('2026-12-20T11:00:00Z', now), 1);
  assert.equal(daysSince('2026-12-13T12:00:00Z', now), 7);
  assert.equal(daysSince('2026-12-13T11:00:00Z', now), 8);
  assert.equal(daysSince('not a date', now), 1);
});
