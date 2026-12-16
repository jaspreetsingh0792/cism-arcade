// Sitemap lastmod: content-based dates, the downloaded manifest and its failure modes.
// Network and files are mocked; the clock is fixed. Nothing is fetched or published.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { contentHash, fetchManifest, lastmodManifest, parseManifest } from '../scripts/lastmod.mjs';
import { run } from '../scripts/fetch-lastmod.mjs';
import { build } from '../scripts/build-pages.mjs';

const TODAY = '2026-12-20';
const page = (title, text, extra = '') => `<!DOCTYPE html><html><head><title>${title}</title><meta name="description" content="About ${title}" /><link rel="canonical" href="https://securitycertprep.com/x/" />${extra}</head><body><main><h1>${title}</h1><p>${text}</p></main></body></html>`;
const pages = { '/a/': page('A', 'Alpha text'), '/b/': page('B', 'Beta text') };
const entries = Object.keys(pages).map((url) => ({ url, source: url }));
const html = (map) => (entry) => map[entry.url];
const manifestFor = (map, date) => Object.fromEntries(Object.entries(map).map(([url, h]) => [url, { hash: contentHash(h), date }]));
const response = (status, body) => ({ status, ok: status >= 200 && status < 300, text: async () => body });
const noWait = async () => {};

test('1. first deployment without a manifest seeds dates from git (fallback), not today', () => {
  const m = lastmodManifest(entries, html(pages), { status: 'absent', today: TODAY, fallback: () => '2026-12-10' });
  assert.deepEqual(Object.values(m).map((r) => r.date), ['2026-12-10', '2026-12-10']);
});

test('2–3. a valid previous manifest keeps the date of an unchanged page', () => {
  const previous = manifestFor(pages, '2026-12-01');
  const m = lastmodManifest(entries, html(pages), { status: 'ok', previous, today: TODAY });
  assert.equal(m['/a/'].date, '2026-12-01');
  assert.equal(m['/b/'].date, '2026-12-01');
});

test('4–5. changed main text or changed SEO metadata gets today', () => {
  const previous = manifestFor(pages, '2026-12-01');
  const text = lastmodManifest(entries, html({ ...pages, '/a/': page('A', 'Alpha text, revised') }), { status: 'ok', previous, today: TODAY });
  assert.equal(text['/a/'].date, TODAY);
  assert.equal(text['/b/'].date, '2026-12-01');
  const meta = lastmodManifest(entries, html({ ...pages, '/a/': pages['/a/'].replace('About A', 'All about A') }), { status: 'ok', previous, today: TODAY });
  assert.equal(meta['/a/'].date, TODAY);
});

test('6–7. a new page gets today; a removed page leaves the manifest', () => {
  const previous = { ...manifestFor({ '/a/': pages['/a/'] }, '2026-12-01'), '/gone/': { hash: 'a'.repeat(16), date: '2026-11-01' } };
  const m = lastmodManifest(entries, html(pages), { status: 'ok', previous, today: TODAY });
  assert.equal(m['/b/'].date, TODAY);
  assert.equal(m['/gone/'], undefined);
  assert.deepEqual(Object.keys(m), ['/a/', '/b/']);
});

test('8–11. empty, invalid JSON, HTML instead of JSON and entries without hashes are rejected', () => {
  assert.equal(parseManifest('', TODAY).status, 'unknown');
  assert.equal(parseManifest('   ', TODAY).status, 'unknown');
  assert.equal(parseManifest('{}', TODAY).status, 'unknown');
  assert.equal(parseManifest('{"/a/":{"hash":"0123456789abcdef","date":"2026-1', TODAY).status, 'unknown', 'truncated download');
  assert.match(parseManifest('<!DOCTYPE html><html>404 Not Found</html>', TODAY).reason, /HTML/);
  assert.equal(parseManifest('[1,2]', TODAY).status, 'unknown');
  assert.equal(parseManifest('{"/a/":{"date":"2026-12-01"},"/b/":{"hash":"xyz","date":"2026-12-01"}}', TODAY).status, 'unknown');
  const mixed = parseManifest('{"/a/":{"date":"2026-12-01"},"/b/":{"hash":"0123456789abcdef","date":"2026-12-01"}}', TODAY);
  assert.deepEqual(Object.keys(mixed.entries), ['/b/'], 'the entry without a hash is dropped');
});

test('12–13. invalid and future dates become unknown, never copied into the sitemap', () => {
  const hash = contentHash(pages['/a/']);
  const parsed = parseManifest(JSON.stringify({
    '/a/': { hash, date: '2026-02-30' },
    '/b/': { hash: contentHash(pages['/b/']), date: '2027-01-01' },
    '/c/': { hash, date: '2026-12-01</lastmod><loc>https://evil.test/' },
    '/../etc/': { hash, date: '2026-12-01' },
    'https://x/': { hash, date: '2026-12-01' }
  }), TODAY);
  assert.equal(parsed.status, 'ok');
  assert.equal(parsed.entries['/a/'].date, null);
  assert.equal(parsed.entries['/b/'].date, null);
  assert.equal(parsed.entries['/c/'].date, null);
  assert.equal(parsed.entries['https://x/'], undefined);
  const m = lastmodManifest(entries, html(pages), { status: 'ok', previous: parsed.entries, today: TODAY });
  assert.equal(m['/a/'].date, null, 'unchanged page with an unknown date stays unknown');
});

test('14–16. partial download, network failure and timeout are "unknown", never a first deploy', async () => {
  const partial = await fetchManifest('https://x.test/m.json', { today: TODAY, wait: noWait, fetchImpl: async () => response(200, '{"/a/":{"hash":"0123') });
  assert.equal(partial.status, 'unknown');
  let calls = 0;
  const down = await fetchManifest('https://x.test/m.json', { today: TODAY, wait: noWait, fetchImpl: async () => { calls++; throw new TypeError('fetch failed'); } });
  assert.deepEqual([down.status, calls], ['unknown', 3], 'bounded retries');
  const slow = await fetchManifest('https://x.test/m.json', { today: TODAY, wait: noWait, retries: 1, timeoutMs: 20,
    // A hanging request: the held timer stands in for the open socket a real request keeps alive
    // (AbortSignal.timeout's own timer does not keep Node running), so the timeout is what ends it.
    fetchImpl: (url, { signal }) => new Promise((resolve, reject) => {
      const held = setTimeout(() => reject(new Error('the timeout never fired')), 5000);
      signal.addEventListener('abort', () => { clearTimeout(held); reject(signal.reason); });
    }) });
  assert.equal(slow.status, 'unknown');
  assert.match(slow.reason, /timed out/);
  const flaky = [response(503, ''), response(200, JSON.stringify(manifestFor(pages, '2026-12-01')))];
  assert.equal((await fetchManifest('https://x.test/m.json', { today: TODAY, wait: noWait, fetchImpl: async () => flaky.shift() })).status, 'ok', 'a retry recovers');
  assert.equal((await fetchManifest('https://x.test/m.json', { today: TODAY, wait: noWait, fetchImpl: async () => response(404, 'Not found') })).status, 'absent');
  assert.equal((await fetchManifest('https://x.test/m.json', { today: TODAY, wait: noWait, fetchImpl: async () => response(403, '') })).status, 'unknown');
});

test('the fetch step validates before replacing the local file and always records its outcome', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lastmod-'));
  const manifest = path.join(dir, 'page-lastmod.json');
  const statusFile = path.join(dir, 'status');
  const good = JSON.stringify(manifestFor(pages, '2026-12-01'));
  const opts = { today: TODAY, wait: noWait, manifest, statusFile, log: () => {} };
  assert.equal(await run({ ...opts, fetchImpl: async () => response(200, good) }), 'ok');
  assert.equal(fs.readFileSync(manifest, 'utf8'), good);
  assert.equal(await run({ ...opts, fetchImpl: async () => response(200, '<html>error</html>') }), 'unknown');
  assert.equal(fs.existsSync(manifest), false, 'a stale local copy is not reused');
  assert.equal(fs.readFileSync(statusFile, 'utf8').trim(), 'unknown');
  assert.equal(fs.existsSync(`${manifest}.download`), false);
  fs.rmSync(dir, { recursive: true });
});

test('17–19. cosmetic, cache-busting and analytics-attribute changes keep the date', () => {
  const previous = manifestFor(pages, '2026-12-01');
  const variants = [
    pages['/a/'].replace('<h1>', '<h1 class="big">').replace('<p>', '<p style="color:red">'),
    pages['/a/'].replace('</head>', '<link rel="stylesheet" href="../css/pages.css?v=abc123" /><script src="../js/x.js?v=abc123"></script></head>'),
    pages['/a/'].replace('<p>Alpha text</p>', '<p><a href="#" data-umami-event="seo-practice-click" data-umami-event-cta="hero">Alpha text</a></p>')
  ];
  for (const variant of variants) {
    const m = lastmodManifest(entries, html({ ...pages, '/a/': variant }), { status: 'ok', previous, today: TODAY });
    assert.equal(m['/a/'].date, '2026-12-01');
  }
});

test('20. repeated builds are identical, the sitemap and manifest agree, and unknown status omits lastmod', () => {
  const first = build({ previous: null, status: 'absent', today: TODAY });
  const previous = parseManifest(first.get('page-lastmod.json'), TODAY).entries;
  const second = build({ previous, status: 'ok', today: '2026-12-21' });
  const third = build({ previous, status: 'ok', today: '2026-12-21' });
  assert.equal(second.get('sitemap.xml'), first.get('sitemap.xml'));
  assert.equal(third.get('page-lastmod.json'), second.get('page-lastmod.json'));
  const sitemap = second.get('sitemap.xml');
  const locs = [...sitemap.matchAll(/<loc>https:\/\/securitycertprep\.com([^<]*)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(locs, Object.keys(JSON.parse(second.get('page-lastmod.json'))));
  assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">\n(  <url><loc>[^<&]+<\/loc>(<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>)?<\/url>\n)+<\/urlset>\n$/);
  assert.doesNotMatch(second.get('page-lastmod.json'), /"(stem|options|explanation)"|data\/(exams|questions)/);
  const unknown = build({ status: 'unknown', today: TODAY }).get('sitemap.xml');
  assert.doesNotMatch(unknown, /<lastmod>/);
  assert.equal([...unknown.matchAll(/<loc>/g)].length, locs.length);
});
