// /about/: the AI-assisted drafting disclosure and what is (and is not) claimed about review.
import assert from 'node:assert/strict';
import test from 'node:test';
import { mainText } from '../scripts/audit-seo.mjs';
import { build, provenance } from '../scripts/build-pages.mjs';

const files = build({ previous: null, today: '2026-12-16' });
const about = files.get('about/index.html');
const text = mainText(about);

test('provenance counts only known values; missing or odd sources are unknown, not AI', () => {
  assert.deepEqual(provenance([{ source: 'original' }, { source: 'generated' }, {}, { source: null }, { source: 'imported' }, null]),
    { total: 6, original: 1, generated: 1, unknown: 4 });
});

test('the about page discloses AI-assisted drafting in plain words, without percentages or per-exam counts', () => {
  assert.match(text, /SecurityCertPrep uses AI-assisted drafting alongside original author-written questions and automated quality checks\. Questions are designed around published certification exam outlines\. We welcome reports of inaccuracies and regularly update our practice material\./);
  assert.doesNotMatch(text, /\d[\d,]* questions?,? (generated|drafted|added directly|written)/i);
  assert.doesNotMatch(text, /\d+(\.\d+)?%/);
  const total = Number(text.match(/It offers ([\d,]+) practice questions across 21 certifications/)[1].replace(/,/g, ''));
  assert.equal(total, Object.values(JSON.parse(files.get('data/index/counts.json'))).reduce((a, b) => a + b, 0), 'site-wide count, labelled as site-wide');
});

test('no unsupported review, approval, credential or outcome claims', () => {
  const claims = text.replace(/not every question has been reviewed by a certified subject-matter expert/, '');
  assert.doesNotMatch(claims, /reviewed (and merged )?by (the site’s owner|a certified|experts?)|every question (is|has been) reviewed|agents cannot merge|AI review of new and edited questions/i);
  assert.match(text, /not every question has been reviewed by a certified subject-matter expert/);
  assert.doesNotMatch(text, /CISSP-certified|CISM-certified author|years of experience|pass rate|\bguarantee/i);
  assert.doesNotMatch(text, /never copied from/i, 'no absolute sourcing guarantee');
  assert.match(text, /not affiliated with or endorsed by any of them/);
  assert.match(text, /Report this question/);
  assert.match(about, /href="mailto:hello@securitycertprep\.com"/);
  assert.match(about, /href="\.\.\/#\/feedback"/);
});

test('the methodology page is linked from every public page footer and the homepage', () => {
  for (const file of ['cism/index.html', 'cism/strategy.html', 'cisa/index.html', 'cism/guides/30-day-study-plan.html']) {
    assert.match(files.get(file), /<a href="\.\.\/(\.\.\/)?about\/">About and methodology<\/a>/, file);
  }
});
