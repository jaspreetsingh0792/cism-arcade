// Phase 1.1: free and paid analytics are each shown once, and free users never get paid numbers.
import assert from 'node:assert/strict';
import test from 'node:test';
import { viewDashboard, viewPractice, viewChooseExam, viewPass } from '../js/views.js';
import { progressSection } from '../js/progress-panel.js';
import { lockedPreview, model } from './helpers/pass-fixture.js';

const free = model();
const paid = model({ premium: true });

test('fixture is big enough for every paid metric', () => {
  assert.equal(typeof free.stats.readiness.overall, 'number');
  assert.equal(typeof free.progress.readiness.score, 'number');
  assert.ok(free.progress.domains.every((d) => d.label), 'every domain labelled');
  assert.ok(free.progress.missedTopics.length > 0, 'has most-missed topics');
  assert.ok(free.progress.trend.filter((r) => r.accuracy != null).length >= 3, 'trend has points');
  assert.ok(free.progress.focusCount > 0, 'focus drill has questions');
});

test('free Practice hides readiness and domain estimates but keeps basic stats', () => {
  const html = viewPractice({ ...free, route: 'practice' });
  assert.doesNotMatch(html, /Study readiness/);
  assert.doesNotMatch(html, /<dt>Estimate<\/dt>/);
  assert.doesNotMatch(html, />Readiness</);
  for (const label of ['Accuracy', 'Answered', 'Streak', 'Time per question', 'Last mock', 'Coverage']) {
    assert.match(html, new RegExp(`kpi-label">${label}<`), label);
  }
  assert.match(html, /<dt>Accuracy<\/dt>/);
  assert.match(html, /href="#\/pass"/, 'pass discovery link');
});

test('paid Practice shows the readiness score and domain estimates', () => {
  const html = viewPractice({ ...paid, route: 'practice' });
  assert.match(html, /kpi-label">Study readiness</);
  assert.match(html, new RegExp(`kpi-value">${paid.stats.readiness.overall}<`));
  assert.match(html, /<dt>Estimate<\/dt>/);
  assert.doesNotMatch(html, /href="#\/pass"/);
});

test('free Stats shows no paid metric outside the static preview, and keeps basic stats', () => {
  const full = viewDashboard(free);
  const html = full.replace(lockedPreview(full), '');
  assert.doesNotMatch(html, /Study readiness/);
  assert.doesNotMatch(html, /class="estimate/);
  assert.doesNotMatch(html, /Accuracy by day|Accuracy trend/);
  assert.doesNotMatch(html, /missed-topics|missed of|Worst first|Weakest 12|<h2>Weaker<\/h2>|<h2>Stronger<\/h2>/);
  // Basic topic accuracy stays free, A–Z, every topic (no ranked subset).
  assert.match(html, /<h2>Accuracy by topic<\/h2><span class="meta">A–Z<\/span>/);
  const topics = free.stats.byTopic.map((t) => t.topic);
  const shown = [...html.matchAll(/class="bar-label"[^>]*>([^<]+)</g)].map((m) => m[1]).filter((t) => topics.includes(t));
  assert.deepEqual(shown, topics.slice().sort((a, b) => a.localeCompare(b)), 'all topics, alphabetical');
  assert.doesNotMatch(html, /data-act="focus-practice"/);
  assert.doesNotMatch(html, /tag-(strong|on-track|focus)/);
  // Basic stats stay free.
  for (const text of ['Time per question', 'Questions per day', 'Mock exam history', 'Weakest domain', 'Overall score', 'Domain accuracy']) {
    assert.match(html, new RegExp(text), text);
  }
  for (const d of free.stats.byDomain) assert.match(html, new RegExp(`${d.short}`));
});

test('paid Stats shows readiness once, estimates, trend, most-missed topics and the focus drill', () => {
  const html = viewDashboard(paid);
  assert.equal((html.match(/Study readiness/g) || []).length, 1, 'one readiness score');
  assert.doesNotMatch(html, /readiness-score/, 'My progress does not repeat a second readiness number');
  assert.match(html, /class="estimate"/);
  assert.match(html, /Accuracy trend/);
  assert.match(html, /class="missed-topics"/);
  assert.match(html, /Weakest 12, worst first/);
  assert.match(html, /tag-focus/);
  assert.match(html, /data-act="focus-practice"/);
  assert.doesNotMatch(html, /progress-locked/);
});

test('the locked preview is static: the same markup for any history, inert and hidden', () => {
  const html = viewDashboard(free);
  const preview = lockedPreview(html);
  assert.ok(preview, 'preview rendered');
  assert.match(preview, /inert/);
  assert.match(preview, /aria-hidden="true"/);
  assert.doesNotMatch(preview, /<a |<button|tabindex|<input|<select/);
  for (const topic of free.progress.missedTopics) assert.ok(!preview.includes(topic.topic), `no real topic ${topic.topic}`);
  const other = model({ extra: { progress: { ...free.progress, accuracy: 0.11, readiness: { ...free.progress.readiness, score: 99 } } } });
  assert.equal(lockedPreview(progressSection(other)), lockedPreview(progressSection(free)), 'preview does not depend on the data');
  // The link to the pass sits outside the hidden preview.
  const panel = progressSection(free);
  assert.match(panel.replace(preview, ''), /<a class="btn primary" href="#\/pass"[^>]*>Unlock full analytics with the CISM exam pass<\/a>/);
});

test('empty progress still links to the pass; delete stays available to everyone', () => {
  const empty = progressSection({ ...free, progress: { n: 0 } });
  assert.match(empty, /href="#\/pass"/);
  assert.match(progressSection(free), /data-act="delete-progress"/);
  assert.match(progressSection(paid), /data-act="delete-progress"/);
  assert.match(progressSection({ ...paid, progress: { n: 0 } }), /data-act="delete-progress"|No CISM answers yet/);
});

test('while a signed-in pass check is running nothing says the user is free', () => {
  const loading = model({ status: 'loading', user: { id: 'u1' } });
  const html = viewDashboard(loading);
  assert.doesNotMatch(html, /Unlock full analytics/);
  assert.match(html, /Checking your exam pass/);
  const page = viewPass({ ...loading, route: 'pass' });
  assert.doesNotMatch(page, /data-act="join-waitlist"/);
  assert.match(page, /Checking your exam pass/);
});

test('landing claims separate free from paid', () => {
  const html = viewChooseExam('cism', false, null);
  assert.doesNotMatch(html, /readiness dashboard included/i);
  assert.match(html, /Readiness by domain[^<]*<\/h3><p>[^<]*exam pass/i);
  assert.doesNotMatch(html, /Your readiness estimate tells you when/);
});
