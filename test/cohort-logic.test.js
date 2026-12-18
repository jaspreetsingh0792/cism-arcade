import assert from 'node:assert/strict';
import test from 'node:test';
import { cellLevel, cohortTracker } from '../js/cohort-logic.js';
import { examById } from '../js/domains.js';

const domains = examById('cism').domains;
const row = (no, name, domain, attempts, correct) => ({ member_no: no, display_name: name, domain, attempts, correct });

test('a domain where most students are below the threshold becomes the focus', () => {
  const rows = [
    row(1, 'Ana', 1, 10, 9), row(1, 'Ana', 2, 10, 5),
    row(2, 'Ben', 1, 10, 4), row(2, 'Ben', 2, 10, 6),
    row(3, 'Cy', 1, 10, 8), row(3, 'Cy', 2, 10, 3)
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
  const rows = [row(1, 'Ana', 1, 10, 2), row(1, 'Ana', 3, 10, 2), row(2, 'Ben', 1, 10, 2), row(2, 'Ben', 3, 10, 2)];
  assert.equal(cohortTracker(rows, domains).focus.domain, 1);
  const later = [row(1, 'Ana', 3, 10, 2), row(2, 'Ben', 3, 10, 2), row(1, 'Ana', 1, 10, 2)];
  assert.equal(cohortTracker(later, domains).focus.domain, 3, 'a higher count beats a lower index');
});

test('nobody below the threshold means no focus domain', () => {
  const rows = [row(1, 'Ana', 1, 10, 9), row(2, 'Ben', 1, 10, 8)];
  const t = cohortTracker(rows, domains);
  assert.equal(t.focus, null);
  assert.equal(t.domains[0].below, 0);
  assert.equal(t.domains[0].avg, 85);
});

test('fewer than 5 attempts is "not enough data": no percentage, not counted, not averaged', () => {
  const rows = [row(1, 'Ana', 1, 4, 0), row(2, 'Ben', 1, 5, 5), row(3, 'Cy', null, 0, 0)];
  const t = cohortTracker(rows, domains);
  assert.equal(t.total, 3, 'a member with no attempts is still a student');
  const ana = t.students[0].cells[0];
  assert.deepEqual([ana.pct, ana.level, ana.attempts], [null, 'none', 4]);
  assert.equal(t.domains[0].counted, 1);
  assert.equal(t.domains[0].below, 0);
  assert.equal(t.domains[0].avg, 100);
  assert.equal(t.focus, null);
  assert.equal(t.students[2].cells.every((c) => c.pct == null), true);
  assert.equal(cohortTracker(rows, domains, { minAttempts: 4 }).focus.domain, 1, 'the minimum is a parameter');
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
  const rows = [row(1, 'Sam', 1, 10, 1), row(2, 'Sam', 1, 10, 9)];
  const t = cohortTracker(rows, domains);
  assert.equal(t.total, 2);
  assert.equal(t.domains[0].below, 1);
  assert.equal(cohortTracker([], domains).total, 0);
  assert.equal(cohortTracker(null, domains).focus, null);
});

test('the output has one cell per exam domain, in the exam order', () => {
  const t = cohortTracker([row(1, 'Ana', 4, 10, 10)], domains);
  assert.deepEqual(t.students[0].cells.map((c) => c.domain), domains.map((d) => d.id));
  assert.equal(t.domains.length, domains.length);
});
