// Topic pages send visitors to free practice for that topic: ?exam=<id>&topic=<slug>#/practice.
// These tests follow every generated link through the functions the app uses: entryTopic() (js/app.js
// pickExam), topicSlug() (matching the index) and entryBanner() (the Practice page offer).
import assert from 'node:assert/strict';
import test from 'node:test';
import { EXAMS, entryTopic, examById, setExam, topicSlug } from '../js/domains.js';
import { build } from '../scripts/build-pages.mjs';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { entryBanner } = await import('../js/views.js');

const files = build({ previous: null, today: '2026-12-17' });
const indexes = new Map(EXAMS.map((e) => [e.id, JSON.parse(files.get(`data/index/${e.id}.json`) || '{"questions":[]}').questions]));

test('every topic page button opens practice for exactly that topic\'s questions', () => {
  let pages = 0;
  for (const [path, html] of files) {
    const m = path.match(/^([a-z0-9]+)\/([a-z0-9-]+)\.html$/);
    if (!m || !examById(m[1]) || !html.includes("data-umami-event-page=\"topic\"")) continue;
    const links = [...html.matchAll(/<a class="btn" href="([^"]+)" data-umami-event="seo-practice-click" data-umami-event-exam="[a-z0-9]+" data-umami-event-page="topic"/g)].map((x) => x[1]);
    if (!links.length) continue;
    pages++;
    const lede = Number(html.match(/<p class="lede">(\d+) original/)[1]);
    for (const href of links) {
      const url = new URL(href.replace(/&amp;/g, '&'), `https://securitycertprep.com/${m[1]}/`);
      assert.equal(url.pathname, '/', path);
      assert.equal(url.hash, '#/practice', path);
      assert.equal(url.searchParams.get('exam'), m[1], path);
      const slugs = entryTopic(url.searchParams.get('topic'))?.split(',');
      assert.equal(slugs?.[0], m[2], `${path} links to its own topic first`);
      const questions = indexes.get(m[1]).filter((q) => q.topic && slugs.includes(topicSlug(q.topic)));
      assert.equal(questions.length, lede, `${path}: the app finds the ${lede} questions the page promises`);
    }
  }
  assert.ok(pages > 300, `checked ${pages} topic pages`);
});

test('the Practice page offers the topic, and its button carries the slug the app matches', () => {
  setExam('pentest');
  const banner = entryBanner(null, { topic: { slug: 'cvss-scoring', name: 'CVSS scoring', count: 7 } });
  assert.match(banner, /<strong>CVSS scoring<\/strong>/);
  assert.match(banner, /7 free questions on this topic only/);
  assert.match(banner, /data-act="start" data-mode="practice" data-entry-topic="cvss-scoring">Start CVSS scoring practice/);
  assert.match(banner, /data-act="clear-entry">All topics/);
  const confirm = entryBanner(null, { topic: { slug: 'cvss-scoring', name: 'CVSS scoring', count: 7 }, confirming: true, resume: { label: 'Mock', decision: 'resume' } });
  assert.match(confirm, /data-entry-topic="cvss-scoring" data-replace="1">Start new practice/);
  assert.equal(entryBanner(null), '', 'no panel without a domain or topic');
  assert.match(entryBanner(null, { topic: { slug: 'a', name: '<b>', count: 1 } }), /&lt;b&gt;/, 'topic names are escaped');
});

test('invalid topic values are ignored', () => {
  for (const value of [null, '', 'A', '-x', 'x-', 'a--b', 'a b', '<script>', 'a/b', '../x', 'x'.repeat(401), 3]) {
    assert.equal(entryTopic(value), null, String(value));
  }
  assert.equal(entryTopic('cvss-scoring'), 'cvss-scoring');
  assert.equal(entryTopic('cvss-scoring,cvss-vectors'), 'cvss-scoring,cvss-vectors', 'a page with merged topics');
  assert.equal(entryTopic('a,,b'), null);
  assert.equal(entryTopic(Array(11).fill('a').join(',')), null, 'at most 10 topics');
});

test('topicSlug matches the slugs the site has always used', () => {
  assert.equal(topicSlug('MITRE ATT&CK'), 'mitre-attack');
  assert.equal(topicSlug('Risk & compliance'), 'risk-and-compliance');
  assert.equal(topicSlug('  CVSS  scoring! '), 'cvss-scoring');
});
