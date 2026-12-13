#!/usr/bin/env node
// Collects last week's traffic for the growth agent and writes it to one JSON
// file, so the agent sees numbers but never the keys.
//
// Sources (each optional; missing ones are reported as "not connected"):
//   UMAMI_API_KEY        Umami Cloud API key (Settings → API keys), EU region
//   GSC_SERVICE_ACCOUNT  JSON key of a Google service account that has been
//                        added as a (restricted) user on the Search Console property
//
//   node scripts/growth-data.mjs out.json
import crypto from 'node:crypto';
import fs from 'node:fs';

const UMAMI = 'https://api.umami.is/v1/eu';
const WEBSITE = '6ac5912b-a916-4871-b7c6-631ad2aeedac';
const GSC_SITE = 'sc-domain:securitycertprep.com';
const DAY = 86400000;

const now = Date.now();
const end = now - (now % DAY);
const start = end - 7 * DAY;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

async function umami() {
  const key = process.env.UMAMI_API_KEY;
  if (!key) return { connected: false };
  const get = async (route, params = {}) => {
    const qs = new URLSearchParams({ startAt: String(start), endAt: String(end), ...params });
    const res = await fetch(`${UMAMI}/websites/${WEBSITE}/${route}?${qs}`, { headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' } });
    if (!res.ok) return { error: `HTTP ${res.status}` };
    return res.json();
  };
  const out = { connected: true, stats: await get('stats') };
  for (const type of ['path', 'entry', 'exit', 'referrer', 'country', 'event']) out[type] = await get('metrics', { type, limit: '25' });
  return out;
}

function b64url(data) {
  return Buffer.from(data).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function googleToken(account) {
  const iat = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({ iss: account.client_email, scope: 'https://www.googleapis.com/auth/webmasters.readonly', aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 }));
  const signature = crypto.createSign('RSA-SHA256').update(`${header}.${claims}`).sign(account.private_key);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${header}.${claims}.${b64url(signature)}` })
  });
  if (!res.ok) throw new Error(`Google token: HTTP ${res.status}`);
  return (await res.json()).access_token;
}

async function searchConsole() {
  if (!process.env.GSC_SERVICE_ACCOUNT) return { connected: false };
  const token = await googleToken(JSON.parse(process.env.GSC_SERVICE_ACCOUNT));
  const base = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(GSC_SITE)}`;
  const auth = { Authorization: `Bearer ${token}` };
  // Search data lags about 3 days; use the 28 days ending 3 days ago.
  const range = { startDate: iso(end - 31 * DAY), endDate: iso(end - 3 * DAY) };
  const query = async (dimensions, rowLimit = 50) => {
    const res = await fetch(`${base}/searchAnalytics/query`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ ...range, dimensions, rowLimit }) });
    return res.ok ? (await res.json()).rows || [] : { error: `HTTP ${res.status}` };
  };
  const sitemaps = await fetch(`${base}/sitemaps`, { headers: auth }).then((r) => (r.ok ? r.json() : { error: `HTTP ${r.status}` }));
  return { connected: true, range, totals: await query([], 1), queries: await query(['query']), pages: await query(['page']), countries: await query(['country'], 15), sitemaps };
}

const safe = (fn) => fn().catch((err) => ({ connected: true, error: err.message }));
const data = { week: { start: iso(start), end: iso(end) }, umami: await safe(umami), searchConsole: await safe(searchConsole) };
fs.writeFileSync(process.argv[2] || 'growth-data.json', JSON.stringify(data, null, 2));
console.log(`growth data: umami ${data.umami.connected ? (data.umami.error || 'ok') : 'not connected'}, search console ${data.searchConsole.connected ? (data.searchConsole.error || 'ok') : 'not connected'}`);
