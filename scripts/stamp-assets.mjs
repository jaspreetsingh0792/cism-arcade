#!/usr/bin/env node
// Deploy-time cache busting. Cloudflare and browsers keep .css/.js for hours,
// so after a deploy visitors could get a mix of old and new files.
// This adds ?v=<version> to every local .css/.js reference in the built HTML
// and to every relative import between our ES modules, so each deploy uses
// fresh URLs. Run in CI after build-pages.mjs; the repo sources stay unstamped.
//
//   node scripts/stamp-assets.mjs [version]   (default: GITHUB_SHA, short)
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SKIP = new Set(['.git', 'node_modules', '.qgen', 'test', 'scripts', 'supabase', 'ops', 'agents', 'marketing', 'reports']);

/** Add ?v= to local .css/.js href/src attributes (not absolute URLs, not already versioned). */
export function stampHtml(html, version) {
  return html.replace(/\b(href|src)="(?![a-z]+:|\/\/)([^"?#]+\.(?:css|js))"/gi, `$1="$2?v=${version}"`);
}

/** Add ?v= to relative module specifiers: from './x.js', import './x.js', import('./x.js'). */
export function stampJs(code, version) {
  return code.replace(/(\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.{1,2}\/[^'"?]+\.js)\2/g, `$1$2$3?v=${version}$2`);
}

/** The weekly release (banks repo, factory/weekly.py) looks for this commit on the home page. */
export function stampRelease(html, commit) {
  return html.replace('</head>', `  <meta name="release" content="${commit.slice(0, 10)}" />\n</head>`);
}

// A scheduled release can change the private player or the lesson list without changing GITHUB_SHA.
export function assetVersion(commit, stage, index = new URL('../js/lesson-index.js', import.meta.url)) {
  if (!stage) return commit.slice(0, 10);
  const hash = createHash('sha256').update(commit).update(fs.readFileSync(index));
  for (const file of ['scenes.js', 'scene-worlds.js', 'scenes.css']) {
    hash.update(file).update(fs.readFileSync(path.join(stage, 'scenes', file)));
  }
  return hash.digest('hex').slice(0, 10);
}

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') && entry.name !== '.') continue;
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(html|js)$/.test(entry.name)) out.push(full);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const version = process.argv[2] ? process.argv[2].slice(0, 10)
    : assetVersion(process.env.GITHUB_SHA || String(Date.now()), process.env.SCENES_ROOT);
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  let changed = 0;
  for (const file of walk(root)) {
    const before = fs.readFileSync(file, 'utf8');
    let after = file.endsWith('.html') ? stampHtml(before, version) : stampJs(before, version);
    if (process.env.GITHUB_SHA && file === path.join(root, 'index.html')) after = stampRelease(after, process.env.GITHUB_SHA);
    if (after !== before) { fs.writeFileSync(file, after); changed++; }
  }
  console.log(`stamped ${changed} files with v=${version}`);
}
