// Local SEO audit of the public site, built in memory from scripts/build-pages.mjs plus the
// hand-written root pages. Nothing is fetched: this checks what we would publish, not what
// Google has indexed.
//   node scripts/audit-seo.mjs            write .seo-audit/report.json and .seo-audit/summary.md
//   node scripts/audit-seo.mjs --json     print the summary as JSON
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build-pages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SITE = 'https://securitycertprep.com';
// Hand-written pages that are served as they are.
const DISK_PAGES = ['index.html', 'privacy.html', 'home/index.html', 'factory/index.html'];

const decode = (s) => String(s).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const meta = (html, name) => decode((html.match(new RegExp(`<meta name="${name}" content="([^"]*)"`, 'i')) || [])[1] ?? '') || null;

export function fileToUrl(file) {
  if (file === 'index.html') return '/';
  return `/${file.replace(/index\.html$/, '')}`;
}
export function urlToFile(url) {
  const rel = url.replace(SITE, '').replace(/^\//, '').split(/[?#]/)[0];
  return !rel || rel.endsWith('/') ? `${rel}index.html` : rel;
}

/** Visible text of <main> (or <body>), without scripts, styles and tags. */
export function mainText(html) {
  const main = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? '';
  return decode(main
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function pageType(file, html) {
  if (/http-equiv="refresh"/.test(html)) return 'redirect';
  if (file === 'index.html') return 'home';
  if (file === 'privacy.html' || file === 'about/index.html') return 'trust';
  if (file.startsWith('factory/')) return 'internal';
  if (file.startsWith('compare/')) return 'compare';
  if (/^daily\/day-\d+\.html$/.test(file)) return 'daily-day';
  if (file === 'daily/index.html') return 'daily-hub';
  if (/^daily\/[a-z0-9]+\/index\.html$/.test(file)) return 'daily-exam';
  if (file.startsWith('daily/')) return 'daily-utility';
  if (/^[a-z0-9]+\/index\.html$/.test(file)) return 'hub';
  if (/^[a-z0-9]+\/domain-\d\/index\.html$/.test(file)) return 'domain';
  if (/^[a-z0-9]+\/guides\//.test(file)) return 'guide';
  if (/^[a-z0-9]+\/[a-z0-9-]+\.html$/.test(file)) return 'topic';
  return 'other';
}

function links(html, fromUrl) {
  const out = [];
  for (const m of html.matchAll(/<a\s[^>]*href="([^"]+)"/gi)) {
    const href = decode(m[1]);
    if (/^(mailto:|tel:|javascript:)/.test(href) || href.startsWith('#')) continue;
    let url;
    try { url = new URL(href, `${SITE}${fromUrl}`); } catch { continue; }
    if (url.origin !== SITE) continue;
    out.push({ href, path: url.pathname, hashRoute: url.hash.startsWith('#/'), query: url.search });
  }
  return out;
}

function headings(html) {
  const main = html.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? html;
  return [...main.replace(/<script[\s\S]*?<\/script>/gi, '').matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi)]
    .map((m) => ({ level: Number(m[1]), text: decode(m[2].replace(/<[^>]+>/g, '')).trim() }));
}

function jsonLd(html) {
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const types = [];
  const errors = [];
  const objects = [];
  for (const block of blocks) {
    try {
      const data = JSON.parse(block);
      const nodes = data['@graph'] || [data];
      for (const node of nodes) { types.push(node['@type']); objects.push(node); }
    } catch (error) { errors.push(error.message); }
  }
  return { types, errors, objects };
}

function shingles(text) {
  const words = text.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  const set = new Set();
  for (let i = 0; i + 5 <= words.length; i++) set.add(words.slice(i, i + 5).join(' '));
  return set;
}
function overlap(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  const [small, big] = a.size < b.size ? [a, b] : [b, a];
  for (const s of small) if (big.has(s)) inter++;
  return inter / (a.size + b.size - inter);
}

/** Audits a Map of site file → HTML (plus the sitemap and robots.txt in the same map). */
export function auditFiles(files) {
  const sitemap = files.get('sitemap.xml') || '';
  const sitemapEntries = [...sitemap.matchAll(/<url><loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?<\/url>/g)].map((m) => ({ loc: m[1], lastmod: m[2] || null }));
  const inSitemap = new Map(sitemapEntries.map((e) => [e.loc, e.lastmod]));
  const htmlFiles = [...files.keys()].filter((f) => f.endsWith('.html'));
  const exists = (p) => {
    const file = urlToFile(p);
    return files.has(file) || fs.existsSync(path.join(ROOT, file));
  };
  const pages = htmlFiles.map((file) => {
    const html = files.get(file);
    const url = fileToUrl(file);
    const robots = meta(html, 'robots');
    const canonical = (html.match(/<link rel="canonical" href="([^"]+)"/) || [])[1] || null;
    const type = pageType(file, html);
    const out = links(html, url);
    const hs = headings(html);
    const ld = jsonLd(html);
    const text = mainText(html);
    const skips = [];
    for (let i = 1; i < hs.length; i++) if (hs[i].level > hs[i - 1].level + 1) skips.push(`h${hs[i - 1].level}→h${hs[i].level}`);
    return {
      file, url, type,
      exam: (file.match(/^(?:daily\/)?([a-z0-9]+)\//) || [])[1] || null,
      robots,
      indexable: !/noindex/i.test(robots || '') && type !== 'redirect',
      canonical,
      canonicalSelf: canonical === `${SITE}${url}`,
      title: decode((html.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '') || null,
      description: meta(html, 'description'),
      h1: hs.filter((h) => h.level === 1).map((h) => h.text),
      headingSkips: skips,
      words: text ? text.split(' ').length : 0,
      questions: (html.match(/<article class="q"/g) || []).length,
      outgoing: [...new Set(out.filter((l) => !l.hashRoute).map((l) => l.path))],
      broken: [...new Set(out.filter((l) => !exists(l.path)).map((l) => l.href))],
      jsonLdTypes: ld.types,
      jsonLdErrors: ld.errors,
      jsonLd: ld.objects,
      imgNoAlt: (html.match(/<img(?![^>]*\balt=)[^>]*>/gi) || []).length,
      sitemap: inSitemap.has(`${SITE}${url}`),
      lastmod: inSitemap.get(`${SITE}${url}`) || null,
      staticContent: text.split(' ').length >= 80,
      shingles: shingles(text)
    };
  });
  const byUrl = new Map(pages.map((p) => [p.url, p]));
  for (const p of pages) p.incoming = 0;
  for (const p of pages) for (const target of p.outgoing) { const t = byUrl.get(target); if (t && t !== p) t.incoming++; }

  const dup = (key) => {
    const seen = new Map();
    for (const p of pages.filter((x) => x.indexable && x[key])) seen.set(p[key], [...(seen.get(p[key]) || []), p.url]);
    return [...seen].filter(([, urls]) => urls.length > 1).map(([value, urls]) => ({ value, urls }));
  };
  // Near-duplicate main content between indexable pages of the same exam and type.
  const similar = [];
  const groups = new Map();
  for (const p of pages.filter((x) => x.indexable)) {
    const key = `${p.exam}|${p.type}`;
    groups.set(key, [...(groups.get(key) || []), p]);
  }
  for (const list of groups.values()) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const score = overlap(list[i].shingles, list[j].shingles);
      if (score >= 0.5) similar.push({ a: list[i].url, b: list[j].url, score: Math.round(score * 100) / 100 });
    }
  }
  const indexable = pages.filter((p) => p.indexable);
  const sitemapIssues = sitemapEntries.flatMap(({ loc }) => {
    const issues = [];
    if (!loc.startsWith(`${SITE}/`)) issues.push('not absolute https on the site origin');
    if (/[#?]/.test(loc)) issues.push('has a query or fragment');
    const page = byUrl.get(loc.slice(SITE.length));
    if (!page) issues.push(exists(loc.slice(SITE.length)) ? null : 'no destination');
    else {
      if (!page.indexable) issues.push(`not indexable (${page.type}${page.robots ? `, ${page.robots}` : ''})`);
      if (!page.canonicalSelf) issues.push(`canonical is ${page.canonical}`);
    }
    return issues.filter(Boolean).map((issue) => ({ loc, issue }));
  });
  const robotsTxt = files.get('robots.txt') || '';
  const summary = {
    pages: pages.length,
    byType: Object.fromEntries([...pages.reduce((m, p) => m.set(p.type, (m.get(p.type) || 0) + 1), new Map())].sort()),
    sitemapUrls: sitemapEntries.length,
    sitemapUnique: new Set(sitemapEntries.map((e) => e.loc)).size,
    sitemapIssues,
    indexable: indexable.length,
    indexableNotInSitemap: indexable.filter((p) => !p.sitemap && p.type !== 'internal').length,
    noindex: pages.filter((p) => /noindex/i.test(p.robots || '')).map((p) => p.url),
    redirects: pages.filter((p) => p.type === 'redirect').length,
    // The internal factory monitor (noindex) builds its links in JavaScript strings; it is not a public page.
    brokenLinks: pages.filter((p) => p.type !== 'internal').flatMap((p) => p.broken.map((href) => ({ from: p.url, href }))),
    missingCanonical: pages.filter((p) => !p.canonical && p.type !== 'internal').map((p) => p.url),
    nonSelfCanonicalIndexable: indexable.filter((p) => !p.canonicalSelf).map((p) => ({ url: p.url, canonical: p.canonical })),
    missingTitle: pages.filter((p) => !p.title).map((p) => p.url),
    missingDescription: indexable.filter((p) => !p.description).map((p) => p.url),
    duplicateTitles: dup('title'),
    duplicateDescriptions: dup('description'),
    h1Problems: indexable.filter((p) => p.h1.length !== 1).map((p) => ({ url: p.url, h1: p.h1.length })),
    headingSkips: indexable.filter((p) => p.headingSkips.length).map((p) => ({ url: p.url, skips: p.headingSkips })),
    orphans: indexable.filter((p) => p.incoming === 0 && p.url !== '/').map((p) => p.url),
    jsonLdErrors: pages.filter((p) => p.jsonLdErrors.length).map((p) => ({ url: p.url, errors: p.jsonLdErrors })),
    imgNoAlt: pages.filter((p) => p.imgNoAlt).map((p) => p.url),
    thinStatic: indexable.filter((p) => !p.staticContent).map((p) => ({ url: p.url, words: p.words })),
    similar,
    robotsSitemap: /^Sitemap: https:\/\/securitycertprep\.com\/sitemap\.xml$/m.test(robotsTxt)
  };
  return { summary, pages: pages.map(({ shingles: _s, jsonLd: _j, ...rest }) => rest), byUrl };
}

/** Adds the hand-written pages on disk to the build output. */
export function siteFiles(files = build()) {
  const all = new Map(files);
  for (const rel of DISK_PAGES) if (!all.has(rel) && fs.existsSync(path.join(ROOT, rel))) all.set(rel, fs.readFileSync(path.join(ROOT, rel), 'utf8'));
  return all;
}

function markdown(summary) {
  const n = (v) => (Array.isArray(v) ? v.length : v);
  const rows = [
    ['HTML pages built', summary.pages],
    ['Sitemap URLs (unique)', `${summary.sitemapUrls} (${summary.sitemapUnique})`],
    ['Sitemap URLs with issues', n(summary.sitemapIssues)],
    ['Indexable pages', summary.indexable],
    ['Indexable, not in sitemap', summary.indexableNotInSitemap],
    ['noindex pages', n(summary.noindex)],
    ['Redirect pages', summary.redirects],
    ['Broken internal links', n(summary.brokenLinks)],
    ['Missing canonical', n(summary.missingCanonical)],
    ['Indexable with non-self canonical', n(summary.nonSelfCanonicalIndexable)],
    ['Duplicate titles (indexable)', n(summary.duplicateTitles)],
    ['Duplicate descriptions (indexable)', n(summary.duplicateDescriptions)],
    ['Indexable pages without exactly one H1', n(summary.h1Problems)],
    ['Indexable pages with heading skips', n(summary.headingSkips)],
    ['Orphaned indexable pages', n(summary.orphans)],
    ['JSON-LD parse errors', n(summary.jsonLdErrors)],
    ['Images without alt', n(summary.imgNoAlt)],
    ['Indexable pages under 80 words of static text', n(summary.thinStatic)],
    ['Near-duplicate page pairs (≥50% 5-word shingles)', n(summary.similar)],
    ['robots.txt names the sitemap', summary.robotsSitemap]
  ];
  return `# SEO audit\n\nPages by type: ${Object.entries(summary.byType).map(([k, v]) => `${k} ${v}`).join(', ')}\n\n| Check | Result |\n|---|---|\n${rows.map(([k, v]) => `| ${k} | ${v} |`).join('\n')}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { summary, pages } = auditFiles(siteFiles());
  if (process.argv.includes('--json')) { console.log(JSON.stringify(summary, null, 2)); process.exit(0); }
  const dir = path.join(ROOT, '.seo-audit');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify({ summary, pages }, null, 1));
  fs.writeFileSync(path.join(dir, 'summary.md'), markdown(summary));
  console.log(markdown(summary));
  console.log('Details: .seo-audit/report.json');
}
