#!/usr/bin/env node
// Collects last week's traffic for the growth agent and writes it to one JSON
// file, so the agent sees numbers but never the keys.
//
// GSC_ACCESS_TOKEN is a short-lived, read-only Google access token issued to this job.
import fs from 'node:fs';

const GSC_SITE = 'sc-domain:securitycertprep.com';
const DAY = 86400000;

const now = Date.now();
const end = now - (now % DAY);
const start = end - 7 * DAY;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

async function searchConsoleData() {
  const token = process.env.GSC_ACCESS_TOKEN;
  if (!token) return { connected: false };
  const base = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(GSC_SITE)}`;
  const auth = { Authorization: `Bearer ${token}` };
  // Search data lags about 3 days; use the 28 days ending 3 days ago.
  const range = { startDate: iso(end - 30 * DAY), endDate: iso(end - 3 * DAY) };
  const query = async (dimensions, rowLimit = 50) => {
    const res = await fetch(`${base}/searchAnalytics/query`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ ...range, dimensions, rowLimit }) });
    return res.ok ? (await res.json()).rows || [] : { error: `HTTP ${res.status}` };
  };
  const totals = await query([], 1);
  if (totals.error) return { connected: false, error: totals.error };
  const sitemaps = await fetch(`${base}/sitemaps`, { headers: auth }).then((r) => (r.ok ? r.json() : { error: `HTTP ${r.status}` }));
  return { connected: true, range, totals, queries: await query(['query']), pages: await query(['page']), countries: await query(['country'], 15), sitemaps };
}

// Only print counts and status. Provider errors can contain private request details.
const searchConsole = await searchConsoleData().catch(() => ({ connected: false, error: 'API request failed' }));
const data = { week: { start: iso(start), end: iso(end) }, umami: { connected: false }, searchConsole };
fs.writeFileSync(process.argv[2] || 'growth-data.json', JSON.stringify(data, null, 2), { mode: 0o600 });
if (!searchConsole.connected) {
  console.error('Search Console: ' + (searchConsole.error || 'missing Google authorization'));
  process.exitCode = 1;
} else {
  for (const key of ['totals', 'queries', 'pages', 'countries', 'sitemaps']) {
    const result = searchConsole[key];
    if (result.error) {
      console.error(key + ': ' + result.error);
      if (key !== 'sitemaps') process.exitCode = 1;
    } else {
      console.log(key + ' rows: ' + (key === 'sitemaps' ? result.sitemap?.length || 0 : result.length));
    }
  }
}
