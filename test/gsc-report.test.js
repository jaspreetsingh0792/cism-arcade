import assert from 'node:assert/strict';
import test from 'node:test';
import { analyse, parseCsv } from '../scripts/gsc-report.mjs';

const pages = parseCsv('﻿Top pages,Clicks,Impressions,CTR,Position\n'
  + 'https://securitycertprep.com/cism/strategy.html,0,40,0%,8.0\n'
  + 'https://securitycertprep.com/cism/,1,30,3.3%,56.1\n'
  + '"https://securitycertprep.com/a,b.html",0,1,0%,3\n');
const queries = parseCsv('Top queries,Clicks,Impressions,CTR,Position\n'
  + 'cism strategy questions,0,25,0%,7.2\n'
  + 'cism practice questions,1,60,1.6%,15.4\n'
  + 'cism mock,0,12,0%,33\n'
  + 'cism dumps,0,11,0%,62\n'
  + 'one-off,0,2,0%,5\n');

test('parses the standard export, including quoted cells, a BOM and percentage CTR', () => {
  assert.equal(pages.length, 3);
  assert.equal(pages[2].key, 'https://securitycertprep.com/a,b.html');
  assert.equal(pages[0].impressions, 40);
  assert.equal(queries[1].position, 15.4);
});

test('bands queries by position and ignores rows under the impression threshold', () => {
  const r = analyse({ pages, queries, minImpressions: 10 });
  assert.deepEqual(r.queries4to10.map((q) => q.key), ['cism strategy questions']);
  assert.deepEqual(r.queries11to20.map((q) => q.key), ['cism practice questions']);
  assert.deepEqual(r.queries21to40.map((q) => q.key), ['cism mock']);
  assert.deepEqual(r.missingLanding.map((q) => q.key), ['cism dumps']);
  assert.ok(!JSON.stringify(r).includes('one-off'), 'two impressions are not overinterpreted');
  assert.deepEqual(r.lowCtrPages.map((p) => p.key), ['https://securitycertprep.com/cism/strategy.html']);
  assert.deepEqual(r.noClickPages.map((p) => p.key), ['https://securitycertprep.com/cism/strategy.html']);
});

test('compares periods and finds pages competing for one query', () => {
  const previousPages = parseCsv('Top pages,Clicks,Impressions,CTR,Position\nhttps://securitycertprep.com/cism/,0,12,0%,70\nhttps://securitycertprep.com/gone.html,0,20,0%,30\n');
  const pairs = parseCsv('query,page,clicks,impressions,position\ncism risk,https://securitycertprep.com/cism/domain-2/,0,8,12\ncism risk,https://securitycertprep.com/cism/risk.html,0,6,18\ncism x,https://securitycertprep.com/cism/,0,9,5\n');
  const r = analyse({ pages, queries, previousPages, pairs, minImpressions: 10 });
  assert.deepEqual(r.risingPages.map((p) => [p.key, p.before, p.after]), [['https://securitycertprep.com/cism/strategy.html', 0, 40], ['https://securitycertprep.com/cism/', 12, 30]]);
  assert.deepEqual(r.fallingPages.map((p) => p.key), ['https://securitycertprep.com/gone.html']);
  assert.equal(r.competing.length, 1);
  assert.equal(r.competing[0].query, 'cism risk');
});
