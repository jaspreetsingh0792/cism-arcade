// Sitemap lastmod that follows real content changes, shared by build-pages.mjs and fetch-lastmod.mjs.
//
// Each deploy publishes page-lastmod.json ({ "/url": { "hash": "<16 hex>", "date": "YYYY-MM-DD" | null } }).
// The next deploy downloads it first (node scripts/fetch-lastmod.mjs) and records how that went:
//   ok       a valid manifest: unchanged pages keep their date, changed or new pages get today
//   absent   the site has none yet (HTTP 404): dates are seeded from git, as before this manifest existed
//   unknown  network failure, timeout or a corrupt file: dates cannot be known, so <lastmod> is left out
//            rather than guessed; it comes back for each page the next time that page changes
import crypto from 'node:crypto';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HASH = /^[0-9a-f]{16}$/;
const URL_KEY = /^\/[a-z0-9\-./]*$/;

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

/**
 * What a reader or search engine would call the page's content: title, description, canonical, robots
 * and the visible text of <main> (or <body>). Markup, attributes (analytics, classes), scripts, styles
 * and ?v= asset stamps do not count, so they never refresh a date on their own.
 */
export function contentKey(html) {
  const pick = (re) => decode((html.match(re) || [])[1] || '').trim();
  const body = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? html;
  const text = decode(body
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  return [
    pick(/<title>([\s\S]*?)<\/title>/i),
    pick(/<meta name="description" content="([^"]*)"/i),
    pick(/<link rel="canonical" href="([^"]*)"/i),
    pick(/<meta name="robots" content="([^"]*)"/i),
    text
  ].join('\n');
}

export const contentHash = (html) => crypto.createHash('sha1').update(contentKey(html)).digest('hex').slice(0, 16);

function validDate(value, today) {
  if (typeof value !== 'string' || !DATE.test(value) || value > today) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/**
 * Checks a downloaded manifest. Returns { status: 'ok', entries } or { status: 'unknown', reason }.
 * Entries with a bad key or hash are dropped; a bad or future date becomes null (date unknown).
 */
export function parseManifest(text, today) {
  if (typeof text !== 'string' || !text.trim()) return { status: 'unknown', reason: 'empty file' };
  if (/^\s*</.test(text)) return { status: 'unknown', reason: 'got HTML, not JSON' };
  let data;
  try { data = JSON.parse(text); } catch { return { status: 'unknown', reason: 'invalid or truncated JSON' }; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { status: 'unknown', reason: 'not an object' };
  const entries = {};
  let kept = 0;
  for (const [url, row] of Object.entries(data)) {
    if (!URL_KEY.test(url) || !row || typeof row !== 'object' || !HASH.test(row.hash)) continue;
    entries[url] = { hash: row.hash, date: validDate(row.date, today) ? row.date : null };
    kept++;
  }
  if (!kept) return { status: 'unknown', reason: 'no usable entries' };
  return { status: 'ok', entries };
}

/**
 * New manifest for this build's sitemap entries. `pageHtml(entry)` returns the page; `fallback(entry)` is the
 * git-based date used only when the site has no manifest yet ('absent').
 */
export function lastmodManifest(entries, pageHtml, { status = 'absent', previous = null, today, fallback }) {
  const manifest = {};
  for (const entry of entries) {
    const hash = contentHash(pageHtml(entry));
    const before = previous?.[entry.url];
    let date;
    if (status === 'ok') date = !before ? today : before.hash === hash ? before.date : today;
    else if (status === 'absent') date = fallback(entry);
    else date = null;
    manifest[entry.url] = { hash, date: validDate(date, today) ? date : null };
  }
  return manifest;
}

/**
 * Downloads the published manifest with a timeout and bounded retries. Returns { status, text?, reason }.
 * Only a 404 or 410 means "none published yet"; any other failure is 'unknown', never a first deploy.
 */
export async function fetchManifest(url, { fetchImpl = fetch, timeoutMs = 10000, retries = 3, today, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let reason = '';
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs), cache: 'no-store' });
      if (res.status === 404 || res.status === 410) return { status: 'absent', reason: `HTTP ${res.status}` };
      if (!res.ok) { reason = `HTTP ${res.status}`; if (res.status < 500) break; }
      else {
        const text = await res.text();
        const parsed = parseManifest(text, today);
        return parsed.status === 'ok' ? { status: 'ok', text } : parsed;
      }
    } catch (error) {
      reason = error?.name === 'TimeoutError' ? `timed out after ${timeoutMs} ms` : `network error: ${error?.message || error}`;
    }
    if (attempt < retries) await wait(1000 * 2 ** (attempt - 1));
  }
  return { status: 'unknown', reason };
}
