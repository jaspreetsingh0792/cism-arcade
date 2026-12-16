#!/usr/bin/env node
// Deploy step, before build-pages.mjs: download the live page-lastmod.json so unchanged pages keep
// their sitemap date. Writes page-lastmod.json only after it validates (via a temporary file), and
// always writes the outcome (ok / absent / unknown) to the status file build-pages.mjs reads.
// Never fails the deploy: an unknown outcome leaves <lastmod> out and prints a warning.
//   node scripts/fetch-lastmod.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchManifest } from './lastmod.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const MANIFEST = path.join(ROOT, 'page-lastmod.json');
export const STATUS_FILE = process.env.LASTMOD_STATUS_FILE || path.join(process.env.RUNNER_TEMP || path.join(ROOT, '.seo-audit'), 'lastmod-status');

export async function run({ url = 'https://securitycertprep.com/page-lastmod.json', today = new Date().toISOString().slice(0, 10), fetchImpl, wait, manifest = MANIFEST, statusFile = STATUS_FILE, log = console.log } = {}) {
  const result = await fetchManifest(url, { today, fetchImpl, wait });
  fs.mkdirSync(path.dirname(statusFile), { recursive: true });
  if (result.status === 'ok') {
    const temp = `${manifest}.download`;
    fs.writeFileSync(temp, result.text);
    fs.renameSync(temp, manifest);
    log('page-lastmod.json: downloaded and valid');
  } else {
    // Never build on a stale local copy when the published one could not be read.
    fs.rmSync(manifest, { force: true });
    const message = result.status === 'absent'
      ? `page-lastmod.json: none published yet (${result.reason}); seeding dates from git`
      : `::warning::page-lastmod.json could not be used (${result.reason}); this build leaves <lastmod> out`;
    log(message);
  }
  fs.writeFileSync(statusFile, `${result.status}\n`);
  return result.status;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await run();
