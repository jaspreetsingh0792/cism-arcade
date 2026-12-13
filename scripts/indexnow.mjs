#!/usr/bin/env node
// Deploy-time: tell IndexNow search engines (Bing, Yandex, Seznam, Naver…)
// which pages changed since the last deploy. Run after build-pages.mjs and
// BEFORE stamp-assets.mjs, so the per-deploy ?v= stamps don't count as changes.
//
// prepare (before upload): hash every page in sitemap.xml, compare with
//   page-hashes.json on the live site, write the changed URLs to
//   $RUNNER_TEMP/indexnow-urls.json and the new page-hashes.json into the site.
// submit (after deploy, once the key file is live): send those URLs.
// The key file (<key>.txt in the site root) is a public token the protocol
// requires; it is not a secret.
//
//   node scripts/indexnow.mjs prepare [--dry-run]
//   node scripts/indexnow.mjs submit
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://securitycertprep.com';
const HOST = 'securitycertprep.com';
const DRY = process.argv.includes('--dry-run');
const MODE = process.argv[2];
const LIST = path.join(process.env.RUNNER_TEMP || ROOT, 'indexnow-urls.json');

export function urlToFile(url) {
  const rel = url.replace(SITE, '').replace(/^\//, '');
  return !rel || rel.endsWith('/') ? `${rel}index.html` : rel;
}

export function changedUrls(oldHashes, newHashes) {
  return Object.keys(newHashes).filter((url) => oldHashes[url] !== newHashes[url]);
}

function keyFile() {
  const name = fs.readdirSync(ROOT).find((n) => /^[0-9a-f]{32}\.txt$/.test(n));
  if (!name) throw new Error('IndexNow key file (<32 hex>.txt) missing from the site root');
  return name;
}

async function prepare() {
  keyFile();
  const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const hashes = {};
  for (const url of urls) {
    const file = path.join(ROOT, urlToFile(url));
    if (fs.existsSync(file)) hashes[url] = crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 16);
  }
  let previous = {};
  try {
    const res = await fetch(`${SITE}/page-hashes.json`, { cache: 'no-store' });
    if (res.ok) previous = await res.json();
  } catch {}
  const changed = changedUrls(previous, hashes);
  console.log(`${urls.length} sitemap URLs, ${changed.length} new or changed`);
  if (DRY) { console.log(changed.slice(0, 20).join('\n')); return; }
  fs.writeFileSync(path.join(ROOT, 'page-hashes.json'), JSON.stringify(hashes));
  fs.writeFileSync(LIST, JSON.stringify(changed));
}

async function submit() {
  const name = keyFile();
  const changed = fs.existsSync(LIST) ? JSON.parse(fs.readFileSync(LIST, 'utf8')) : [];
  if (!changed.length) { console.log('IndexNow: nothing changed'); return; }
  for (let i = 0; i < changed.length; i += 10000) {
    const body = JSON.stringify({ host: HOST, key: name.slice(0, -4), keyLocation: `${SITE}/${name}`, urlList: changed.slice(i, i + 10000) });
    // 403 right after a deploy usually means Pages isn't serving the key file yet: wait and retry.
    for (let attempt = 1; attempt <= 4; attempt++) {
      const res = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body });
      console.log(`IndexNow: HTTP ${res.status} for ${Math.min(10000, changed.length - i)} URLs (attempt ${attempt})`);
      if (res.status !== 403 || attempt === 4) break;
      await new Promise((resolve) => setTimeout(resolve, 60000));
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  (MODE === 'submit' ? submit() : prepare()).catch((err) => { console.log(`IndexNow skipped: ${err.message}`); });
}
