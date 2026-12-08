// Collects numbers for the monthly market check and writes reports/market/data/YYYY-MM.json.
// Only public, keyless sources. A source that fails is recorded as failed, never invented.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = { 'User-Agent': 'SecurityCertPrepMarketCheck/1.0 (https://securitycertprep.com)' };
const month = new Date().toISOString().slice(0, 7);

// CISM and CISA articles redirect to ISACA on English Wikipedia, so only CISSP is clean.
// Computer_security is the baseline: Wikipedia traffic as a whole has been falling.
const ARTICLES = ['Certified_Information_Systems_Security_Professional', 'ISACA', 'ISC2', 'Computer_security'];

async function wiki(article) {
  const now = new Date();
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)); // last full month
  const start = new Date(Date.UTC(now.getUTCFullYear() - 2, now.getUTCMonth(), 1));
  const fmt = (d) => d.toISOString().slice(0, 10).replace(/-/g, '') + '00';
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${article}/monthly/${fmt(start)}/${fmt(end)}`;
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return data.items.map((item) => ({ month: item.timestamp.slice(0, 6), views: item.views }));
}

const out = { collectedAt: new Date().toISOString(), wikipediaMonthlyViews: {}, failed: [] };
for (const article of ARTICLES) {
  try { out.wikipediaMonthlyViews[article] = await wiki(article); }
  catch (error) { out.failed.push({ source: `wikipedia:${article}`, error: String(error.message || error) }); }
}
const file = path.join(ROOT, 'reports/market/data', `${month}.json`);
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
console.log(`wrote ${path.relative(ROOT, file)} (${out.failed.length} failed sources)`);
