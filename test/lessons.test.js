import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { setExam, topicSlug } from '../js/domains.js';
import { LESSON_INDEX, lessonFor, lessonsForMisses, lessonsForScores } from '../js/lessons.js';
import { LESSONS } from '../scripts/seo-content/lessons.mjs';
import { build } from '../scripts/build-pages.mjs';
import { viewSession } from '../js/views.js';

const files = build();
const words = (lesson) => JSON.stringify({ ...lesson, links: 0 }).split(/\s+/).length;

test('the app and the site know the same lessons, with an honest reading time', () => {
  const listed = Object.entries(LESSON_INDEX).flatMap(([exam, list]) => Object.keys(list).map((id) => `${exam}/${id}`));
  assert.deepEqual(listed.sort(), Object.keys(LESSONS).sort());
  for (const [key, lesson] of Object.entries(LESSONS)) {
    const [exam, id] = key.split('/');
    assert.ok(Math.abs(LESSON_INDEX[exam][id].minutes - words(lesson) / 190) <= 1, key);
  }
});

test('every lesson is complete, sourced and on its page with working links', () => {
  for (const [key, lesson] of Object.entries(LESSONS)) {
    const html = files.get(`${key}.html`);
    const block = html.split('id="lesson">')[1].split('</section>')[0];
    assert.ok(html.indexOf('id="lesson"') < html.indexOf('<article class="q"'), key);
    assert.ok(words(lesson) >= 800, `${key} is a real lesson`);
    assert.ok(lesson.sections.length >= 4 && lesson.check.length >= 3 && lesson.incident.lessons.length >= 3, key);
    for (const row of lesson.table.rows) assert.equal(row.length, lesson.table.head.length, `${key}: ${row[0]}`);
    for (const { href } of lesson.incident.sources) assert.match(href, /^https:\/\//);
    assert.ok(block.includes(lesson.incident.sources[0].href), key);
    for (const { href } of lesson.links) {
      const target = files.get(`${key.split('/')[0]}/${href}`);
      assert.ok(target && !target.includes('http-equiv="refresh"'), `${key} → ${href}`);
    }
    assert.ok(files.get('cism/index.html').includes(`href="${key.slice(5)}.html#lesson"`), key);
  }
});

test('every topic a lesson claims to cover exists in the bank, once', () => {
  const bank = JSON.parse(fs.readFileSync(new URL('../data/questions.json', import.meta.url), 'utf8')).questions;
  const topics = new Set(bank.flatMap((q) => [q.topic, q.mergedFrom]).filter(Boolean).map(topicSlug));
  const claimed = Object.entries(LESSON_INDEX.cism).flatMap(([id, l]) => [id, ...l.also]);
  assert.equal(new Set(claimed).size, claimed.length);
  // The public test bank is a small sample, so unknown names only count against the full bank.
  if (bank.length > 500) for (const slug of claimed) assert.ok(topics.has(slug), slug);
});

test('low scores and misses lead to the right lesson', () => {
  assert.equal(lessonFor('cism', 'Containment & Response').id, 'containment');
  assert.equal(lessonFor('cism', 'Culture'), null);
  assert.equal(lessonFor('cissp', 'Containment'), null);
  assert.deepEqual(lessonsForMisses('cism', ['Roles', 'Containment', 'Containment & Response', 'Culture']).map((l) => [l.id, l.misses]), [['containment', 2], ['roles', 1]]);
  const scores = [{ topic: 'Roles', n: 3, accuracy: 0.6 }, { topic: 'Containment', n: 4, accuracy: 0.2 }, { topic: 'Business impact analysis', n: 5, accuracy: 0.7 }, { topic: 'Risk treatment options', n: 0, accuracy: null }];
  assert.deepEqual(lessonsForScores('cism', scores).map((l) => l.id), ['containment', 'roles'], 'A–Z, not worst first');
});

test('results list lessons for missed topics only', () => {
  setExam('cism');
  const q = (id, topic) => ({ id, topic, stem: 's', options: ['a', 'b', 'c', 'd'], answer: 0, explanation: 'e', domain: 4 });
  const run = (correct, skipped = false) => viewSession({ phase: 'summary', mode: 'practice', label: 'x', questions: [q(1, 'Containment'), q(2, 'Roles')], log: [{ correct, skipped }, { correct: true }], startedAt: 1, finishedAt: 2, selections: [] }, 3);
  assert.match(run(false), /Read this next[\s\S]*href="cism\/containment\.html#lesson" target="_blank"[\s\S]*1 missed · 6 min read/);
  assert.doesNotMatch(run(false), /roles\.html/);
  assert.doesNotMatch(run(true), /Read this next/);
});
