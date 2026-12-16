// Reads Google Search Console CSV exports you downloaded yourself (Performance → Export → CSV) and
// prints where to look next. Offline: no Google API, no credentials, nothing is sent.
//   node scripts/gsc-report.mjs --pages Pages.csv [--queries Queries.csv]
//        [--previous-pages Pages-last-period.csv] [--pairs query-page.csv] [--min-impressions 10]
// --pairs is optional: a CSV with query, page, clicks, impressions, position columns (for example
// from the Search Console API or Looker Studio). The standard export has no query–page pairs, so
// competing pages can only be found when you provide one.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.some((v) => v.trim()));
  const keys = head.map((h) => h.replace(/^﻿/, '').trim().toLowerCase());
  const pick = (r, ...names) => {
    const i = keys.findIndex((k) => names.some((n) => k === n || k.startsWith(n)));
    return i < 0 ? '' : r[i];
  };
  const num = (v) => Number(String(v).replace(/[%,\s]/g, '')) || 0;
  return body.map((r) => ({
    key: pick(r, 'top queries', 'top pages', 'query', 'page'),
    query: pick(r, 'query', 'top queries'),
    page: pick(r, 'page', 'top pages'),
    clicks: num(pick(r, 'clicks')),
    impressions: num(pick(r, 'impressions')),
    position: num(pick(r, 'position'))
  }));
}

/** The analysis, as plain data. Rows below minImpressions are ignored: one or two impressions say little. */
export function analyse({ pages = [], queries = [], previousPages = null, pairs = [], minImpressions = 10 }) {
  const enough = (r) => r.impressions >= minImpressions;
  const band = (lo, hi) => queries.filter((q) => enough(q) && q.position >= lo && q.position <= hi).sort((a, b) => b.impressions - a.impressions);
  const ctr = (r) => (r.impressions ? r.clicks / r.impressions : 0);
  const result = {
    minImpressions,
    queriesTop3: band(1, 3.99),
    queries4to10: band(4, 10.99),
    queries11to20: band(11, 20.99),
    queries21to40: band(21, 40.99),
    lowCtrPages: pages.filter((p) => enough(p) && p.position <= 10 && ctr(p) < 0.01).sort((a, b) => b.impressions - a.impressions),
    noClickPages: pages.filter((p) => enough(p) && p.clicks === 0).sort((a, b) => b.impressions - a.impressions),
    risingPages: [],
    fallingPages: [],
    competing: [],
    missingLanding: queries.filter((q) => enough(q) && q.position > 40).sort((a, b) => b.impressions - a.impressions)
  };
  if (previousPages) {
    const before = new Map(previousPages.map((p) => [p.key, p.impressions]));
    for (const p of pages) {
      const old = before.get(p.key) || 0;
      if (Math.max(old, p.impressions) < minImpressions) continue;
      const change = { key: p.key, before: old, after: p.impressions, delta: p.impressions - old };
      if (change.delta > 0) result.risingPages.push(change);
      if (change.delta < 0) result.fallingPages.push(change);
    }
    for (const [key, old] of before) {
      if (old >= minImpressions && !pages.some((p) => p.key === key)) result.fallingPages.push({ key, before: old, after: 0, delta: -old });
    }
    result.risingPages.sort((a, b) => b.delta - a.delta);
    result.fallingPages.sort((a, b) => a.delta - b.delta);
  }
  const byQuery = new Map();
  for (const r of pairs.filter((x) => x.query && x.page && x.impressions >= Math.max(2, Math.ceil(minImpressions / 5)))) {
    byQuery.set(r.query, [...(byQuery.get(r.query) || []), r]);
  }
  for (const [query, rows] of byQuery) if (rows.length > 1) result.competing.push({ query, pages: rows.sort((a, b) => b.impressions - a.impressions).map((r) => `${r.page} (${r.impressions} imp., pos ${r.position})`) });
  return result;
}

function report(r) {
  const list = (rows, fmt, limit = 15) => (rows.length ? rows.slice(0, limit).map((x) => `- ${fmt(x)}`).join('\n') : '- none at this threshold');
  const q = (x) => `${x.key} — ${x.impressions} impressions, ${x.clicks} clicks, position ${x.position}`;
  return `# Search Console report (minimum ${r.minImpressions} impressions)

## Queries at positions 4–10: improve title, description and the opening answer
${list(r.queries4to10, q)}

## Queries at positions 11–20: strengthen content and internal links
${list(r.queries11to20, q)}

## Queries at positions 21–40: check the page really answers the query
${list(r.queries21to40, q)}

## Queries below position 40: may need a better landing page
${list(r.missingLanding, q)}

## Pages on page one with CTR under 1%
${list(r.lowCtrPages, q)}

## Pages with impressions but no clicks
${list(r.noClickPages, q)}

## Pages gaining impressions
${list(r.risingPages, (x) => `${x.key}: ${x.before} → ${x.after}`)}

## Pages losing impressions
${list(r.fallingPages, (x) => `${x.key}: ${x.before} → ${x.after}`)}

## Queries where several of our pages compete (needs --pairs)
${list(r.competing, (x) => `${x.query}: ${x.pages.join('; ')}`)}
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
  const read = (file) => (file ? parseCsv(fs.readFileSync(file, 'utf8')) : null);
  if (!arg('--pages') && !arg('--queries')) {
    console.error('Usage: node scripts/gsc-report.mjs --pages Pages.csv [--queries Queries.csv] [--previous-pages old.csv] [--pairs pairs.csv] [--min-impressions 10]');
    process.exit(1);
  }
  console.log(report(analyse({
    pages: read(arg('--pages')) || [],
    queries: read(arg('--queries')) || [],
    previousPages: read(arg('--previous-pages')),
    pairs: read(arg('--pairs')) || [],
    minImpressions: Number(arg('--min-impressions')) || 10
  })));
}
