// Screenshots of the main pages at phone and desktop width, for the weekly UI check (agents/ui.md).
// Usage: node scripts/ui-shots.mjs <folder>. Needs the banks in data/, playwright-core and Google Chrome.
// Builds the site in a temporary copy, so the checkout stays clean, serves it on this machine, and prints
// page errors, sideways overflow and text that spills out of its box.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'ui-site-'));
const out = path.resolve(process.argv[2] || 'ui-shots');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

const start = async (page) => {
  await page.locator('[data-act="study-plan"]:visible, [data-act="start"]:visible').first().click();
  await page.waitForSelector('[data-act="pick"]');
};
const PAGES = [
  ['home', '/'],
  ['exam-guide', '/cism/'],
  ['topic-guide', '/cism/business-impact-analysis.html'],
  ['daily', '/daily/cism/'],
  ['practice', '/?exam=cism#/practice'],
  ['question', '/?exam=cism#/practice', start],
  ['question-picked', '/?exam=cism#/practice', async (page) => {
    await start(page);
    await page.locator('[data-act="pick"]').first().click();
  }],
  ['answer', '/?exam=cism#/practice', async (page) => {
    await start(page);
    await page.locator('[data-act="pick"]').first().click();
    await page.locator('[data-act="check"]').click();
    await page.waitForSelector('.verdict');
  }],
  ['dashboard', '/?exam=cism#/dashboard'],
  ['pass', '/?exam=cism#/pass'],
  ['feedback', '/?exam=cism#/feedback']
];
const SIZES = [['phone', { width: 390, height: 844 }], ['desktop', { width: 1440, height: 900 }]];

fs.cpSync(REPO, ROOT, { recursive: true, filter: (from) => !['node_modules', '.git'].includes(path.basename(from)) });
/** Runs in the page: text that ends to the right of a box around it, unless that box scrolls. */
function spills() {
  const found = [];
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const node = texts.currentNode;
    if (!node.data.trim() || !node.parentElement.checkVisibility()) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const { right, width } = range.getBoundingClientRect();
    if (width < 2) continue;
    for (let box = node.parentElement; box && box !== document.body; box = box.parentElement) {
      const style = getComputedStyle(box);
      if (/auto|scroll/.test(style.overflowX) || style.position === 'absolute' || style.position === 'fixed') break;
      const edge = box.getBoundingClientRect();
      if (style.display !== 'inline' && edge.width > 2 && right > edge.right + 2) {
        found.push(`"${node.data.trim().slice(0, 30)}" by ${Math.round(right - edge.right)}px in <${box.tagName.toLowerCase()} class="${box.className}">`);
        break;
      }
    }
  }
  return found.slice(0, 6);
}

execFileSync('node', ['scripts/build-pages.mjs'], { cwd: ROOT, stdio: 'ignore' });
fs.mkdirSync(out, { recursive: true });

const server = http.createServer((req, res) => {
  let file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (file.endsWith(path.sep)) file += 'index.html';
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ channel: 'chrome' });
let failed = 0;
await Promise.all(SIZES.map(async ([size, viewport]) => {
  for (const [name, url, act] of PAGES) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    try {
      await page.goto(base + url);
      await page.waitForTimeout(1500);
      if (act) await act(page);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      const spilled = await page.evaluate(spills);
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.screenshot({ path: path.join(out, `${name}-${size}.png`), fullPage: true, clip: { x: 0, y: 0, width: viewport.width, height: Math.min(height, 2400) } });
      console.log(`${name} ${size}: ${over > 0 ? `${over}px sideways overflow` : 'fits'}${spilled.length ? `; text spills out: ${spilled.join(', ')}` : ''}${errors.length ? `; page errors: ${errors.join(' | ')}` : ''}`);
    } catch (error) {
      failed += 1;
      console.log(`${name} ${size}: no screenshot (${error.message.split('\n')[0]})`);
    }
    await context.close();
  }
}));
await browser.close();
server.close();
fs.rmSync(ROOT, { recursive: true, force: true });
if (failed) process.exitCode = 1;
