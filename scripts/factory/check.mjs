// The same read-only gates run locally, on site checks and in the weekly brief.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import plan from './topics.json' with { type: 'json' };
import { EXAMS } from '../../js/domains.js';
import { build, slug } from '../build-pages.mjs';
import { auditFiles, siteFiles } from '../audit-seo.mjs';

export const digest = lines => createHash('sha256').update([...lines].sort().join('\n')).digest('hex');
export function queue(items, counts) {
  const seen = new Set();
  return items.map(({url, group, before}) => {
    assert(!seen.has(url) && /^\/[a-z0-9]+\/[a-z0-9-]+\.html$/.test(url), 'Invalid or duplicate task');
    seen.add(url);
    const count = counts.get(url);
    assert(count > 0 && ['C','D'].includes(group), 'Unknown topic: '+url);
    const action = group === 'C' ? 'review overlap' : count >= 8 ? 'review coverage' :
      count === before ? 'draft' : 'reconcile';
    return {url, group, before, count, action};
  });
}

export function inspect(complete = false) {
  const counts = new Map();
  let total = 0;
  for (const exam of EXAMS) {
    const {questions} = JSON.parse(fs.readFileSync(new URL('../../'+exam.data, import.meta.url)));
    for (const q of questions) {
      const url = '/' + exam.id + '/' + slug(q.topic) + '.html';
      counts.set(url, (counts.get(url) || 0) + 1);
      total++;
    }
  }
  const jobs = queue(plan, counts);
  const files = siteFiles(build());
  const urls = [...files.get('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
  const samples = [...files].flatMap(([k,v])=>[...v.matchAll(/<article class="q" id="([^"]+)/g)].map(m=>k+' '+m[1]));
  assert(!samples.some(s=>s.includes(' fv2-')), 'Private sample in HTML');
  const {summary} = auditFiles(files);
  for (const k of ['brokenLinks','missingCanonical','jsonLdErrors']) assert.equal(summary[k].length,0,k);
  if (complete) {
    assert(jobs.every(j=>j.action.startsWith('review')), 'Incomplete pilot');
    // These two fingerprints apply to the December pilot only, never to future batches.
    // Daily quiz pages are added every morning, so they are left out, as in the private factory's pin.
    assert.equal(digest(urls.filter(u=>!/\/daily\/day-\d+\.html$/.test(u))),'d85fdd306c0c619f361c03093028b5177b12e3034bc66536b5badc990ed34704','Sitemap membership changed');
    assert.equal(digest(samples),'abcd399161d52c75f71547068011a2f384e1d120981e7ea2ac568d2e271e83a8','Public samples changed');
  }
  return {total, sitemap:urls.length, samples:samples.length, jobs};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = inspect(process.argv.includes('--complete'));
  const line = 'Factory v2 | '+result.total+' questions | '+result.sitemap+' sitemap URLs | '+result.jobs.filter(j=>j.action==='draft').length+' awaiting drafts | owner review required';
  const report = [line,'','Topic | Before | Now | Next','---|---:|---:|---',
    ...result.jobs.map(j=>[j.url,j.before,j.count,j.action].join(' | '))].join('\n')+'\n';
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,report);
}
