// Technical SEO regressions, checked on the generated pages (scripts/audit-seo.mjs), not on source strings.
import assert from 'node:assert/strict';
import test from 'node:test';
import { auditFiles, siteFiles, SITE, mainText } from '../scripts/audit-seo.mjs';
import { build } from '../scripts/build-pages.mjs';
import { RANKING_URLS } from '../scripts/seo-content/cism.mjs';
import { SITEMAP_BATCHES, SITEMAP_BATCH_URLS } from '../scripts/seo-content/sitemap-batches.mjs';

const files = siteFiles(build({ previous: null, today: '2026-12-16' }));
const { summary, pages, byUrl } = auditFiles(files);
const sitemapLocs = [...files.get('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const PRIORITY = ['/', '/cism/', '/cism/domain-1/', '/cism/domain-2/', '/cism/domain-3/', '/cism/domain-4/', '/cisa/', '/cissp/', '/secplus/', '/about/',
  '/cism/guides/think-like-a-cism-manager.html', '/cism/guides/first-best-most-questions.html', '/cism/guides/30-day-study-plan.html', '/cism/guides/cism-exam-outline-2026.html',
  '/compare/cism-vs-cisa-vs-cissp.html', ...RANKING_URLS];

test('every sitemap URL is unique, absolute https on the site, indexable and self-canonical', () => {
  assert.equal(new Set(sitemapLocs).size, sitemapLocs.length);
  assert.deepEqual(summary.sitemapIssues, []);
  for (const loc of sitemapLocs) {
    assert.match(loc, /^https:\/\/securitycertprep\.com\/[^?#\s]*$/, loc);
    const page = byUrl.get(loc.slice(SITE.length));
    assert.ok(page, `${loc} has a built page`);
    assert.ok(page.indexable, `${loc} is indexable`);
    assert.equal(page.canonical, loc, `${loc} canonical`);
  }
});

test('no app, account, private or utility route is in the sitemap', () => {
  for (const loc of sitemapLocs) {
    assert.doesNotMatch(new URL(loc).pathname, /^\/(app|account|session|factory|home|pass|feedback)(\/|$)|^\/daily\/(confirm|unsubscribe|answer|today)\.html$/, loc);
    assert.doesNotMatch(loc, /#/, loc);
  }
});

test('the homepage count claim holds against the published counts', () => {
  const counts = JSON.parse(files.get('data/index/counts.json'));
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const claim = Number(files.get('index.html').match(/content="([\d,]+)\+ free/)[1].replace(/,/g, ''));
  assert.ok(total >= claim, `${total} questions published, homepage claims ${claim}+`);
});

test('robots.txt allows crawling and names the sitemap', () => {
  assert.equal(files.get('robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  assert.ok(summary.robotsSitemap);
});

test('no broken internal links anywhere public, including links from nested directories', () => {
  assert.deepEqual(summary.brokenLinks, []);
  // Nested pages resolve ../ correctly: a domain page reaches the root, a topic and a guide.
  const domain = byUrl.get('/cism/domain-2/');
  for (const target of ['/', '/cism/', '/cism/domain-1/', '/cism/guides/30-day-study-plan.html', '/about/']) {
    assert.ok(domain.outgoing.includes(target), `${target} from domain-2`);
  }
  assert.ok(domain.outgoing.some((u) => /^\/cism\/[a-z0-9-]+\.html$/.test(u) && byUrl.get(u)?.type === 'topic'), 'domain page links to topics');
  const topic = byUrl.get('/cism/strategy.html');
  assert.ok(topic.outgoing.includes(`/cism/domain-${files.get('cism/strategy.html').match(/href="domain-(\d)\/"/)[1]}/`), 'topic links up to its domain');
});

test('priority pages: one H1, unique meaningful title and description, real static content', () => {
  const titles = new Set();
  const descriptions = new Set();
  for (const url of PRIORITY) {
    const page = byUrl.get(url);
    assert.ok(page, url);
    assert.equal(page.h1.length, 1, `${url} H1`);
    // Titles of pages that already rank are left as they are (their URL and title earned the impressions).
    if (!RANKING_URLS.includes(url)) assert.ok(page.title.length >= 25 && page.title.length <= 80, `${url} title length ${page.title.length}`);
    assert.ok(page.description && page.description.length >= 70, `${url} description`);
    if (!RANKING_URLS.includes(url)) assert.ok(page.description.length <= 170, `${url} description length ${page.description.length}`);
    assert.ok(!titles.has(page.title), `${url} title unique`);
    assert.ok(!descriptions.has(page.description), `${url} description unique`);
    titles.add(page.title);
    descriptions.add(page.description);
    assert.ok(page.indexable, `${url} indexable`);
    if (url !== '/') assert.ok(page.words >= 300, `${url} has ${page.words} words without JavaScript`);
  }
  assert.deepEqual(summary.duplicateTitles, []);
  assert.deepEqual(summary.duplicateDescriptions, []);
  assert.deepEqual(summary.h1Problems, []);
});

test('exam hubs no longer carry the stray "and their share of the exam</h2>" fragment', () => {
  for (const id of ['cisa', 'cissp', 'secplus', 'crisc', 'ccsp']) {
    const html = files.get(`${id}/index.html`);
    assert.doesNotMatch(html, /\s+and their share of the exam<\/h2>\s+(?:<p class="compare-link">|<h2>)/, id);
    assert.equal((html.match(/<h2[ >]/g) || []).length, (html.match(/<\/h2>/g) || []).length, `${id} balanced h2`);
  }
});

test('pages that already rank keep their URL, stay indexable and are listed in the sitemap', () => {
  for (const url of RANKING_URLS) {
    const page = byUrl.get(url);
    assert.ok(page, `${url} still built`);
    assert.equal(page.type, 'topic');
    assert.ok(page.indexable, url);
    assert.ok(sitemapLocs.includes(`${SITE}${url}`), `${url} in sitemap`);
  }
});

test('sitemap batches list real, indexable topic pages, each once, and the sitemap includes them', () => {
  assert.equal(new Set(SITEMAP_BATCH_URLS).size, SITEMAP_BATCH_URLS.length, 'no URL in two batches');
  for (const batch of SITEMAP_BATCHES) {
    assert.ok(batch.urls.length >= 25 && batch.urls.length <= 50, `batch ${batch.batch} has 25–50 pages`);
    assert.match(batch.added, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(batch.rule.length > 40, 'the selection rule is written down');
  }
  for (const url of SITEMAP_BATCH_URLS) {
    assert.ok(!RANKING_URLS.includes(url), `${url} is not already a ranking URL`);
    const page = byUrl.get(url);
    assert.ok(page, `${url} still built`);
    assert.equal(page.type, 'topic', url);
    assert.ok(page.indexable && page.canonicalSelf, `${url} indexable and self-canonical`);
    assert.ok(sitemapLocs.includes(`${SITE}${url}`), `${url} in sitemap`);
  }
});

test('no orphaned indexable page and every priority page is within three clicks of the homepage', () => {
  assert.deepEqual(summary.orphans, []);
  const depth = new Map([['/', 0]]);
  const queue = ['/'];
  while (queue.length) {
    const url = queue.shift();
    for (const next of byUrl.get(url)?.outgoing || []) {
      if (!depth.has(next) && byUrl.has(next)) { depth.set(next, depth.get(url) + 1); queue.push(next); }
    }
  }
  for (const url of PRIORITY) assert.ok(depth.get(url) <= 3, `${url} depth ${depth.get(url)}`);
});

test('JSON-LD parses, uses site URLs and its breadcrumb matches the visible breadcrumb', () => {
  assert.deepEqual(summary.jsonLdErrors, []);
  for (const [file, html] of files) {
    if (!file.endsWith('.html')) continue;
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    const crumbsLd = blocks.find((b) => b['@type'] === 'BreadcrumbList');
    if (!crumbsLd) continue;
    const visible = [...(html.match(/<nav class="crumbs"[\s\S]*?<\/nav>/) || [''])[0].matchAll(/<li[^>]*>(?:<a href="[^"]*">)?([^<]+)/g)].map((m) => m[1].replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"'));
    assert.deepEqual(crumbsLd.itemListElement.map((i) => i.name), visible, `${file} breadcrumb`);
    for (const item of crumbsLd.itemListElement) {
      assert.ok(item.item.startsWith(`${SITE}/`), `${file} ${item.item}`);
      if (/http-equiv="refresh"/.test(html)) continue;
      assert.ok(byUrl.has(item.item.slice(SITE.length)) || item.item === `${SITE}/`, `${file} breadcrumb target ${item.item} exists`);
    }
    const names = crumbsLd.itemListElement.map((i) => i.item);
    assert.equal(new Set(names).size, names.length, `${file} breadcrumb has no loop`);
  }
  for (const html of files.values()) {
    if (typeof html !== 'string') continue;
    assert.doesNotMatch(html, /"@type":"(AggregateRating|Review|Offer|Product|Course|FAQPage)"/, 'no ratings, reviews, offers, course or FAQ markup');
  }
});

test('static pages carry Open Graph and Twitter card metadata', () => {
  for (const url of ['/cism/', '/cism/domain-1/', '/cism/guides/30-day-study-plan.html', '/cisa/', '/about/']) {
    const html = files.get(url === '/' ? 'index.html' : `${url.slice(1)}${url.endsWith('/') ? 'index.html' : ''}`);
    assert.match(html, /<meta property="og:title" content="[^"]+" \/>/, url);
    assert.match(html, /<meta property="og:site_name" content="SecurityCertPrep" \/>/, url);
    assert.match(html, /<meta name="twitter:card" content="summary_large_image" \/>/, url);
  }
  assert.match(files.get('cism/guides/30-day-study-plan.html'), /<meta property="og:type" content="article" \/>/);
});

test('every indexable topic and guide page has useful text without JavaScript', () => {
  for (const page of pages.filter((p) => p.indexable && ['topic', 'guide', 'domain', 'hub', 'compare'].includes(p.type))) {
    assert.ok(page.words >= 150, `${page.url} ${page.words} words`);
  }
  assert.ok(mainText(files.get('cism/index.html')).includes('Show the answer'));
});
