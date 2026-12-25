import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const base = process.env.BASE || 'http://127.0.0.1:8765';
const bank = JSON.parse(fs.readFileSync(new URL('../data/questions.json', import.meta.url), 'utf8'));
const sample = JSON.parse(fs.readFileSync(new URL('../data/sample-bank.json', import.meta.url), 'utf8'));
const byStem = new Map();
for (const question of bank.questions) byStem.set(question.stem, question);
for (const question of sample.questions) {
  const answer = question.answer === 'B' ? 1 : question.answer === 'A' ? 0 : question.answer === 'C' ? 2 : question.answer;
  byStem.set(question.stem, { ...question, answer });
}

const browser = await puppeteer.launch({
  executablePath: '/usr/local/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage']
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});

async function shot(name, fullPage = false) {
  const path = `docs/screenshots/${name}.png`;
  await page.screenshot({ path, fullPage });
  return path;
}

async function answer({ correct, change }) {
  await page.waitForSelector('.stem');
  const stem = await page.$eval('.stem', (el) => el.textContent);
  const question = byStem.get(stem);
  if (!question) throw new Error(`No bank row for stem: ${stem.slice(0, 90)}`);
  const choice = correct ? question.answer : (question.answer + 1) % 4;
  if (change) await page.click(`.opt[data-i="${(choice + 2) % 4}"]`);
  await page.click(`.opt[data-i="${choice}"]`);
  return question;
}

await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await page.goto(base + '/', { waitUntil: 'networkidle0' });
await page.waitForSelector('h1');
const home = await page.$eval('h1', (el) => el.textContent);
if (!home.includes('Sit the question')) throw new Error('Home heading missing: ' + home);
const fine = await page.$eval('.fineprint', (el) => el.textContent);
if (!/not affiliated with or endorsed by ISACA/i.test(fine)) throw new Error('Disclaimer missing');
if (!/200–800/.test(fine)) throw new Error('Score-scale disclaimer missing');
await shot('home');

await page.click('[data-act="start"][data-mode="practice"]');
await page.waitForSelector('.stem');
await answer({ correct: false });
await page.click('[data-act="check"]');
await page.waitForSelector('.feedback');
const feedback = await page.$eval('.feedback', (el) => el.innerText);
if (!/Trap/i.test(feedback) || !/Memory hook/i.test(feedback)) throw new Error('Feedback missing trap or hook');
await page.evaluate(() => {
  const trap = document.querySelector('.trap') || document.querySelector('.feedback');
  const bottom = trap.getBoundingClientRect().bottom;
  const limit = window.innerHeight - 88;
  if (bottom > limit) window.scrollBy(0, bottom - limit + 16);
});
await shot('practice');

for (let i = 0; i < 7; i++) {
  await page.click('[data-act="next"]');
  await page.waitForSelector('.stem');
  await answer({ correct: i % 2 === 0, change: i === 2 });
  await page.click('[data-act="check"]');
  await page.waitForSelector('.feedback');
}

await page.click('nav a[href="#/practice"]');
await page.waitForSelector('a[href="#/mock"]');
await page.click('a[href="#/mock"]');
await page.waitForSelector('[data-act="start-mock"]');
await page.click('[data-act="start-mock"][data-preset="quick"]');
await page.waitForSelector('.clock');
for (let i = 0; i < 25; i++) {
  await answer({ correct: i % 3 !== 0 });
  const label = await page.$eval('[data-act="mock-next"]', (el) => el.textContent);
  await page.click('[data-act="mock-next"]');
  if (label.includes('Submit')) break;
  await page.waitForSelector('.stem');
}
await page.waitForSelector('.score');

await page.click('a[href="#/banks"]');
await page.waitForSelector('#bank-file');
const rights = await page.$eval('.rights', (el) => el.innerText);
if (!/right to use/i.test(rights)) throw new Error('Import rights notice missing');
const file = await page.$('#bank-file');
await file.uploadFile(new URL('../data/sample-bank.json', import.meta.url).pathname);
await page.waitForFunction(() => document.body.innerText.includes('Sample private bank'));

await page.click('[data-act="practice-bank"]');
for (let i = 0; i < 3; i++) {
  await page.waitForSelector('.stem');
  await answer({ correct: true });
  await page.click('[data-act="check"]');
  await page.waitForSelector('.feedback');
  if (i < 2) await page.click('[data-act="next"]');
}

await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
await page.click('a[href="#/dashboard"]');
await page.waitForSelector('.estimate');
const dash = await page.$eval('main', (el) => el.innerText);
if (!/Study readiness/i.test(dash)) throw new Error('Readiness label missing');
if (!/200–800/.test(dash)) throw new Error('Dashboard scale disclaimer missing');
if (!/Mock exam history/.test(dash)) throw new Error('Mock history missing');
if (!/quick mock/i.test(dash)) {
  const store = await page.evaluate(() => localStorage.getItem('cism.practice.v1'));
  throw new Error('Finished mock missing\n' + dash.slice(-500) + '\nSTORE ' + (store || '').slice(0, 200));
}
await shot('dashboard', true);
await page.setViewport({ width: 1100, height: 900, deviceScaleFactor: 1 });
await shot('dashboard-desktop', true);
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });

await page.click('nav.tabbar a[href="#/account"]');
await page.waitForFunction(() => /browser/i.test(document.querySelector('h1')?.textContent || ''));
const account = await page.$eval('h1', (el) => el.textContent);
if (!/this browser/i.test(account)) throw new Error('Guest account copy missing: ' + account);

const before = await page.evaluate(() => JSON.parse(localStorage.getItem('cism.practice.v1')).attempts.length);
await page.goto(base + '/daily/day-1.html', { waitUntil: 'networkidle0' });
await page.waitForSelector('[data-act="start"]:not([disabled])');
await page.click('[data-act="start"]');
await page.waitForSelector('[data-act="pick"]');
await page.click('[data-act="pick"]');
await page.click('[data-act="next"]');
await page.goto(base + '/#/dashboard', { waitUntil: 'networkidle0' });
await page.waitForSelector('.estimate');
const after = await page.evaluate(() => {
  const store = JSON.parse(localStorage.getItem('cism.practice.v1'));
  return {
    n: store.attempts.length,
    daily: store.attempts.filter((attempt) => attempt.mode === 'daily').length,
    changed: store.attempts.filter((attempt) => attempt.changed).length,
    modes: [...new Set(store.attempts.map((attempt) => attempt.mode))],
    banks: store.banks.length,
    mocks: store.sessions.length
  };
});
if (after.daily < 1) throw new Error('Daily attempt was not recorded');
if (after.n <= before) throw new Error('Dashboard did not keep the daily attempt');
if (!after.modes.includes('practice') || !after.modes.includes('mock')) throw new Error('Modes missing: ' + after.modes.join(','));
if (after.changed < 1) throw new Error('Changed answer was not recorded');
if (after.banks !== 1 || after.mocks !== 1) throw new Error(JSON.stringify(after));

await page.goto(base + '/daily/today.html', { waitUntil: 'networkidle0' });
const landed = page.url();
if (!landed.endsWith('/daily/day-1.html')) throw new Error('today.html did not open day-1: ' + landed);

if (errors.length) throw new Error('Console errors:\n' + errors.join('\n'));
console.log(JSON.stringify(after, null, 2));
await browser.close();
