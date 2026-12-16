// The CISM flagship landing page, its domain pages and guides, checked on the generated HTML.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { EXAMS } from '../js/domains.js';
import { auditFiles, mainText, siteFiles } from '../scripts/audit-seo.mjs';
import { build } from '../scripts/build-pages.mjs';
import * as CISM from '../scripts/seo-content/cism.mjs';

const files = siteFiles(build({ previous: null, today: '2026-12-16' }));
const { byUrl } = auditFiles(files);
const exam = EXAMS.find((e) => e.id === 'cism');
const bank = JSON.parse(fs.readFileSync(new URL('../data/questions.json', import.meta.url), 'utf8')).questions;
const landing = files.get('cism/index.html');
const nf = (n) => n.toLocaleString('en-US');
const ids = (html) => [...html.matchAll(/<article class="q" id="([^"]+)"/g)].map((m) => m[1]);

// Question ids that were public before this change: the samples on indexable CISM topic pages.
const topicSampleIds = new Set();
for (const [file, html] of files) {
  if (!/^cism\/[a-z0-9-]+\.html$/.test(file) || /http-equiv="refresh"|noindex/.test(html)) continue;
  for (const id of ids(html)) topicSampleIds.add(id);
}

test('title, description and canonical; the count comes from the bank', () => {
  assert.match(landing, /<title>Free CISM Practice Questions with Explanations \| SecurityCertPrep<\/title>/);
  assert.match(landing, /<link rel="canonical" href="https:\/\/securitycertprep\.com\/cism\/" \/>/);
  const description = landing.match(/<meta name="description" content="([^"]+)"/)[1];
  assert.ok(description.includes(`${nf(bank.length)} free practice questions`), description);
  assert.match(description, /No registration required/);
  assert.match(landing, new RegExp(`Practise with ${nf(bank.length)} original questions`));
  assert.equal(JSON.parse(files.get('data/index/counts.json')).cism, bank.length);
  assert.doesNotMatch(mainText(landing), /\b(2025|2027)\b/);
});

test('all four domains appear with the verified weights, which total 100%', () => {
  assert.deepEqual(exam.domains.map((d) => Math.round(d.weight * 100)), CISM.EXAM_FACTS.weights);
  assert.equal(CISM.EXAM_FACTS.weights.reduce((a, b) => a + b, 0), 100);
  assert.deepEqual(exam.domains.map((d) => d.name), ['Information Security Governance', 'Information Security Risk Management', 'Information Security Program', 'Incident Management']);
  for (const d of exam.domains) {
    assert.match(landing, new RegExp(`<span class="w">${Math.round(d.weight * 100)}%</span><h3><a href="domain-${d.id}/"[^>]*>Domain ${d.id}: ${d.name}</a></h3>`), d.name);
  }
  assert.equal(exam.questions, CISM.EXAM_FACTS.questions);
  assert.equal(exam.minutes, CISM.EXAM_FACTS.minutes);
});

test('ten samples with answer, explanation, alternatives, principle and domain are in the static HTML', () => {
  const html = landing.split('id="samples"')[1].split('id="exam"')[0];
  const found = ids(html);
  assert.equal(found.length, 10);
  assert.deepEqual(found, CISM.LANDING_SAMPLES.map((s) => s.id));
  const domains = new Set(found.map((id) => bank.find((q) => q.id === id).domain));
  assert.deepEqual([...domains].sort(), [1, 2, 3, 4]);
  for (const article of html.split('<article class="q"').slice(1)) {
    assert.match(article, /<ol type="A">(<li>[^<]+<\/li>){4}<\/ol>/);
    assert.match(article, /<details>\s*<summary>Show the answer<\/summary>/, 'progressive disclosure that works without JS');
    assert.match(article, /<p class="right">[A-D]\. /);
    assert.match(article, /<strong>Why not the others:<\/strong>/);
    assert.match(article, /<strong>Principle tested:<\/strong>/);
    assert.match(article, /Domain [1-4]: /);
  }
});

test('no question text that was not already public: every sample on the new pages is a topic-page sample', () => {
  const newPages = ['cism/index.html', ...[1, 2, 3, 4].map((n) => `cism/domain-${n}/index.html`), ...CISM.GUIDES.map((g) => `cism/guides/${g.slug}.html`)];
  let shown = 0;
  for (const file of newPages) {
    for (const id of ids(files.get(file))) {
      assert.ok(topicSampleIds.has(id), `${file} shows ${id}, which is not a public topic sample`);
      shown++;
    }
    // No stems from the private bank beyond the shown samples.
    const text = files.get(file);
    const leaked = bank.filter((q) => !ids(text).includes(q.id) && q.stem.length > 60 && text.includes(q.stem.slice(0, 60).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/'/g, '&#39;').replace(/"/g, '&quot;')));
    assert.deepEqual(leaked.map((q) => q.id), [], file);
  }
  assert.ok(shown >= 18);
  assert.doesNotMatch(landing, /"questions":\[|data\/questions\.json|data\/exams\//);
});

test('free versus paid is described accurately and no official affiliation is claimed', () => {
  const text = mainText(landing);
  assert.match(text, /Full-length 150-question mocks, unseen-question mocks and readiness analytics are planned for an optional paid exam pass, which is not on sale yet/);
  assert.match(text, /free quick mock is 25 questions/);
  assert.doesNotMatch(text, /free (full-length|150-question)/i);
  const claims = text.replace(/not affiliated with or endorsed by ISACA/gi, '').replace(/Are these official ISACA questions\?/g, '');
  assert.doesNotMatch(claims, /\b(guarantee|pass rate|pass first time|official ISACA questions|endorsed by ISACA|approved by ISACA)\b/i);
  assert.match(text, /not affiliated with or endorsed by ISACA/);
  assert.match(landing, /Not affiliated with or endorsed by ISACA\. CISM® is an ISACA trademark\./);
  assert.match(text, /cannot forecast your result/);
});

test('calls to action open the right app routes and the CISM daily quiz', () => {
  assert.match(landing, /<a class="btn" href="\.\.\/\?exam=cism#\/practice" data-umami-event="seo-practice-click"[^>]*>Start practising free<\/a>/);
  assert.match(landing, /<a class="btn quiet" href="\.\.\/\?exam=cism#\/mock" data-umami-event="seo-mock-click"[^>]*>Take a free 25-question mock<\/a>/);
  assert.match(landing, /<a class="btn quiet" href="\.\.\/daily\/cism\/"[^>]*>Try today’s 10 questions<\/a>/);
  assert.ok(files.has('daily/cism/index.html'));
});

test('FAQ answers are visible on the page, without FAQ markup', () => {
  const faq = landing.split('id="faq"')[1].split('<h2>Sources</h2>')[0];
  for (const q of ['Are the CISM practice questions free?', 'Do I need an account?', 'How many questions are available?', 'How long is the CISM exam?', 'What are the CISM domains?', 'Are these official ISACA questions?', 'How should I review incorrect answers?', 'Can I take a timed practice test?', 'Is my progress saved?', 'Does the practice score predict an exam pass?']) {
    assert.ok(faq.includes(`<h3>${q}</h3>`), q);
  }
  assert.match(faq, /150 multiple-choice questions in four hours \(240 minutes\), scored on a 200 to 800 scale with 450 needed to pass/);
  assert.doesNotMatch(landing, /FAQPage/);
});

test('the review date is a fixed, sourced value, not the build date', () => {
  const late = build({ previous: null, today: '2099-05-05' }).get('cism/index.html');
  assert.match(late, /<time datetime="2026-12-16">16 December 2026<\/time>/);
  assert.doesNotMatch(late, /2099/);
  for (const s of CISM.SOURCES) assert.ok(landing.includes(s.href), s.href);
});

test('domain pages: reachable from /cism/, distinct content, correct links and breadcrumbs', () => {
  const texts = [];
  for (const d of exam.domains) {
    const url = `/cism/domain-${d.id}/`;
    const html = files.get(`cism/domain-${d.id}/index.html`);
    assert.ok(byUrl.get('/cism/').outgoing.includes(url), `${url} linked from /cism/`);
    assert.match(html, new RegExp(`<h1>CISM Domain ${d.id}: ${d.name}</h1>`));
    assert.match(html, new RegExp(`It is ${Math.round(d.weight * 100)}% of the exam`));
    assert.match(html, /<nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="\.\.\/\.\.\/">SecurityCertPrep<\/a><\/li><li><a href="\.\.\/">CISM<\/a><\/li><li aria-current="page">/);
    assert.match(html, new RegExp(`href="\\.\\./\\.\\./\\?exam=cism&amp;domain=${d.id}#/practice"`), 'practice opens this domain');
    assert.doesNotMatch(html, /\?exam=(?!cism)/, 'no cross-exam practice links');
    assert.ok(ids(html).length >= 2, 'worked scenarios');
    for (const id of ids(html)) assert.equal(bank.find((q) => q.id === id).domain, d.id, `${id} belongs to domain ${d.id}`);
    texts.push(new Set(mainText(html).toLowerCase().split(/\W+/).filter((w) => w.length > 3)));
  }
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const inter = [...texts[i]].filter((w) => texts[j].has(w)).length;
    const jac = inter / (texts[i].size + texts[j].size - inter);
    assert.ok(jac < 0.5, `domain ${i + 1} vs ${j + 1} vocabulary overlap ${jac.toFixed(2)}`);
  }
});

test('guides: unique purpose, linked from /cism/, sourced, organisation byline only', () => {
  const intents = new Set();
  for (const g of CISM.GUIDES) {
    const file = `cism/guides/${g.slug}.html`;
    const html = files.get(file);
    assert.ok(!intents.has(g.intent)); intents.add(g.intent);
    assert.ok(byUrl.get(`/cism/guides/${g.slug}.html`).incoming >= 2, `${g.slug} has incoming links`);
    const article = JSON.parse([...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((b) => b.includes('"Article"')));
    assert.equal(article.author['@type'], 'Organization');
    assert.equal(article.dateModified, CISM.REVIEWED);
    assert.equal(article.headline, g.title);
    assert.doesNotMatch(html, /"@type":"Person"|testimonial|CISSP-certified author|reviewed by [A-Z][a-z]+ [A-Z]/);
  }
  const plan = mainText(files.get('cism/guides/30-day-study-plan.html'));
  assert.match(plan, /This plan is illustrative/);
  assert.match(plan, /quick mock/);
  const outline = mainText(files.get('cism/guides/cism-exam-outline-2026.html'));
  assert.match(outline, /What ISACA states/);
  assert.match(outline, /This part is opinion/);
});

test('existing CISM topic URLs are unchanged and link back to their domain page', () => {
  for (const url of ['/cism/strategy.html', '/cism/network.html', '/cism/third-party-and-vendor-risk-assessment-and-due-diligence.html', '/cism/security-awareness-and-training-program-design-and-measurement.html']) {
    const html = files.get(url.slice(1));
    assert.match(html, new RegExp(`<link rel="canonical" href="https://securitycertprep\\.com${url.replace(/\./g, '\\.')}" />`));
    assert.match(html, /<p class="topic-note">/);
    assert.match(html, /Part of <a href="domain-[1-4]\/">CISM Domain [1-4]: /);
    assert.equal(ids(html).length, 3, 'still three samples');
  }
});

test('the page CSS keeps narrow screens usable', () => {
  const css = fs.readFileSync(new URL('../css/pages.css', import.meta.url), 'utf8');
  assert.match(css, /@media \(max-width: 640px\) \{[\s\S]*\.actions \.btn \{ flex: 1 1 100%/);
  assert.match(css, /overflow-wrap: anywhere/);
});

test('outline guide: enterprise architecture in Domain 1, information security architecture in Domain 3, no internal tracker text', () => {
  const guide = mainText(files.get('cism/guides/cism-exam-outline-2026.html'));
  assert.match(guide, /Enterprise architecture is part of Domain 1, under information security strategy \(1B\)/);
  assert.match(guide, /Information security architecture is part of Domain 3, under program development \(3A\)/);
  assert.doesNotMatch(guide, /we are reviewing that mapping|currently filed under Domain 1/);
  assert.match(mainText(files.get('cism/domain-1/index.html')), /1B Information security strategy Strategy development, enterprise architecture/);
  assert.match(mainText(files.get('cism/domain-3/index.html')), /3A Program development Information security architecture/);
  for (const d of exam.domains) {
    const html = files.get(`cism/domain-${d.id}/index.html`);
    const crumb = html.match(/<li aria-current="page">([^<]+)<\/li>/)[1];
    assert.equal(crumb, `Domain ${d.id}: ${d.name}`, 'breadcrumb matches the heading');
  }
});

test('every worked explanation refers only to real, wrong options of its own question', () => {
  const all = [
    ...CISM.LANDING_SAMPLES.map((s) => ({ id: s.id, text: s.others })),
    ...Object.values(CISM.DOMAIN_PAGES).flatMap((d) => d.scenarios.map((s) => ({ id: s.id, text: s.note })))
  ];
  assert.equal(new Set(all.map((s) => s.id)).size, all.length, 'no sample is reused across these pages');
  for (const { id, text } of all) {
    const q = bank.find((x) => x.id === id);
    assert.ok(q, id);
    assert.equal(q.options.length, 4, id);
    assert.ok(Number.isInteger(q.answer) && q.options[q.answer], `${id} has a correct option`);
    assert.ok(q.explanation.length > 10, `${id} has an explanation`);
    const letters = [...text.matchAll(/\(([A-D])\)/g)].map((m) => m[1]);
    assert.ok(letters.length >= 2, `${id} discusses the alternatives`);
    for (const letter of letters) assert.notEqual('ABCD'.indexOf(letter), q.answer, `${id}: (${letter}) is the correct answer, not an alternative`);
  }
});

test('exam facts are the same on every CISM page', () => {
  const pages = ['cism/index.html', ...CISM.GUIDES.map((g) => `cism/guides/${g.slug}.html`), ...[1, 2, 3, 4].map((n) => `cism/domain-${n}/index.html`)];
  for (const file of pages) {
    const text = mainText(files.get(file));
    for (const m of text.matchAll(/(\d+) (?:multiple-choice )?questions in/g)) assert.equal(Number(m[1]), 150, `${file}: ${m[0]}`);
    assert.doesNotMatch(text, /\b(17|30)%/, `${file}: no pre-2026 weights`);
    for (const m of text.matchAll(/(\d+) needed to pass|scored on a ([\d ]+to [\d]+)/g)) assert.ok(m[0].includes('450') || m[0].includes('200 to 800'), `${file}: ${m[0]}`);
  }
  for (const s of CISM.SOURCES) assert.match(s.href, /^https:\/\/(www|support)\.isaca\.org\//, s.href);
});
