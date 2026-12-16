// Domain pages send visitors to free practice for that domain: ?exam=cism&domain=<n>#/practice.
// These tests follow a generated link through the same functions the app uses: entryDomain() (js/app.js
// pickExam), entryBanner() (Practice page) and buildQueue() (what the Start button runs).
import assert from 'node:assert/strict';
import test from 'node:test';
import { EXAMS, entryDomain, examById, setExam } from '../js/domains.js';
import { buildQueue } from '../js/queue.js';
import { PAID_KINDS, restoreDecision } from '../js/premium.js';
import { build } from '../scripts/build-pages.mjs';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { entryBanner } = await import('../js/views.js');

const files = build({ previous: null, today: '2026-12-16' });
const cism = examById('cism');
const index = JSON.parse(files.get('data/index/cism.json')).questions.map((q) => ({ ...q, bank: 'public' }));

/** What the app does with a link: read ?exam= and ?domain= the way pickExam() does. */
function follow(href, base = 'https://securitycertprep.com/cism/domain-1/') {
  const url = new URL(href.replace(/&amp;/g, '&'), base);
  const params = url.searchParams;
  const exam = examById(params.get('exam'));
  return { url, exam, domain: exam ? entryDomain(exam, params.get('domain')) : null, route: url.hash };
}

for (const d of cism.domains) {
  test(`Domain ${d.id} page buttons open Domain ${d.id} practice, and Start queues only Domain ${d.id}`, () => {
    const html = files.get(`cism/domain-${d.id}/index.html`);
    const links = [...html.matchAll(/<a class="btn" href="([^"]+)" data-umami-event="seo-domain-practice-click"([^>]*)>([^<]+)<\/a>/g)];
    assert.equal(links.length, 2, 'hero and after-topics buttons');
    for (const [, href, attrs, text] of links) {
      assert.match(text, new RegExp(`Domain ${d.id}`), 'the text promises this domain');
      assert.match(attrs, new RegExp(`data-umami-event-exam="cism" data-umami-event-page="domain" data-umami-event-domain="d${d.id}"`));
      const entry = follow(href, `https://securitycertprep.com/cism/domain-${d.id}/`);
      assert.equal(entry.url.pathname, '/');
      assert.equal(entry.route, '#/practice');
      assert.equal(entry.exam.id, 'cism');
      assert.equal(entry.domain, d.id);
      // The Practice page offers that domain; its button is the existing start action.
      setExam('cism');
      const count = index.filter((q) => q.domain === d.id).length;
      const banner = entryBanner({ ...d, count });
      assert.match(banner, new RegExp(`<strong>Domain ${d.id}: ${d.name}</strong>`));
      assert.match(banner, new RegExp(`data-act="start" data-mode="practice" data-domain="${d.id}"`));
      assert.match(banner, new RegExp(`${count} free questions`));
      const queue = buildQueue({ mode: 'practice', questions: index, domain: banner.match(/data-domain="(\d)"/)[1], store: { attempts: [], srs: {} }, seed: '2026-12-16', now: 0 });
      assert.equal(queue.length, count);
      assert.ok(queue.every((q) => q.domain === d.id), 'only this domain');
    }
  });
}

test('invalid, unsupported and missing domain values fall back to normal practice', () => {
  for (const value of [null, '', '0', '5', '9', '01', '1a', '-1', ' 2', '2.0', '<script>', '1;2', 'domain-1']) {
    assert.equal(entryDomain(cism, value), null, String(value));
  }
  assert.equal(entryDomain(null, '1'), null);
  assert.equal(entryDomain(cism, 3), null, 'only the URL string form is read');
  assert.equal(follow('../../?exam=cism#/practice').domain, null, 'missing');
  assert.equal(entryBanner(null), '', 'no panel without a domain');
});

test('a domain never applies to another exam or without an explicit exam', () => {
  assert.equal(follow('/?domain=2#/practice').domain, null, 'no ?exam=: ignored');
  assert.equal(follow('/?exam=nope&domain=2#/practice').domain, null);
  const cisa = examById('cisa');
  assert.equal(cisa.domains.length, 5);
  assert.equal(follow('/?exam=cisa&domain=5#/practice').domain, 5, 'CISA has a domain 5');
  assert.equal(follow('/?exam=cism&domain=5#/practice').domain, null, 'CISM does not');
  for (const exam of EXAMS) assert.equal(entryDomain(exam, String(exam.domains.length + 1)), null, exam.id);
});

test('domain practice is free for guests, signed-in free users and pass holders alike', () => {
  const session = { mode: 'practice', questions: index.filter((q) => q.domain === 3).slice(0, 5), meta: { exam: 'cism', kind: 'practice', paid: false, owner: null } };
  assert.ok(!PAID_KINDS.has('practice'));
  for (const access of [{ status: 'guest' }, { status: 'none' }, { status: 'active', premium: true }, { status: 'loading' }]) {
    assert.equal(restoreDecision(session, { exam: 'cism', access, publicBank: 'public' }), 'resume', access.status);
  }
  const signedIn = { ...session, meta: { ...session.meta, owner: 'user-a' } };
  assert.equal(restoreDecision(signedIn, { exam: 'cism', userId: 'user-a', access: { status: 'none' }, publicBank: 'public' }), 'resume');
});

test('generic practice is unchanged: no domain means every domain', () => {
  const queue = buildQueue({ mode: 'practice', questions: index, domain: '', store: { attempts: [], srs: {} }, seed: '2026-12-16', now: 0 });
  assert.equal(new Set(queue.map((q) => q.domain)).size, 4);
});

// Starting from the banner while an unfinished session is saved: ask first (review finding, 2026-12-16).
const d2 = { id: 2, name: 'Information Security Risk Management', count: 200 };
const buttons = (html) => [...html.matchAll(/<button\b([^>]*)>([^<]*)<\/button>/g)].map((m) => ({ attrs: m[1], label: m[2] }));

test('without a saved session the banner starts directly, with no confirmation step', () => {
  const b = buttons(entryBanner(d2));
  assert.deepEqual(b.map((x) => x.label), ['Start Domain 2 practice', 'All domains']);
  assert.doesNotMatch(b[0].attrs, /data-replace/);
});

test('with a resumable saved session the banner offers Resume, Start new practice and Cancel', () => {
  const html = entryBanner(d2, { confirming: true, resume: { label: 'Quick mock', decision: 'resume' } });
  assert.match(html, /You have an unfinished Quick mock\.<\/strong><br>Starting Domain 2 practice will replace your saved session\./);
  const b = buttons(html);
  assert.deepEqual(b.map((x) => x.label), ['Resume existing session', 'Start new practice', 'Cancel']);
  assert.match(b[0].attrs, /data-act="resume"/);
  assert.match(b[1].attrs, /data-act="start" data-mode="practice" data-domain="2" data-replace="1"/);
  assert.match(b[2].attrs, /data-act="cancel-replace"/);
});

test('a saved session that cannot resume (locked or waiting) is not offered as Resume, but is still protected', () => {
  for (const decision of ['locked', 'wait']) {
    const b = buttons(entryBanner(d2, { confirming: true, resume: { label: 'Full mock', decision } }));
    assert.deepEqual(b.map((x) => x.label), ['Start new practice', 'Cancel'], decision);
  }
  assert.match(entryBanner(d2, { confirming: true, resume: { label: '<b>x</b>', decision: 'resume' } }), /unfinished &lt;b&gt;x&lt;\/b&gt;/, 'label is escaped');
});

// The three choices run in the click handler of js/app.js, which needs a browser; pin each branch.
const app = (await import('node:fs')).readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const branch = (name) => { const s = app.indexOf(`act === '${name}'`); return app.slice(s, app.indexOf('} else if (act ===', s + 1)); };

test('Start asks first when a saved session exists, and only "Start new practice" replaces it', () => {
  const start = branch('start');
  const guard = start.indexOf("if (entryStart && unfinishedSession() && button.dataset.replace !== '1')");
  assert.ok(guard > 0, 'guard exists');
  const ask = start.slice(guard, start.indexOf('}', guard));
  assert.match(ask, /state\.confirmReplace = true;\s*render\(\);\s*return;/);
  assert.ok(guard < start.indexOf('clearEntryDomain()') && guard < start.indexOf('begin('), 'nothing is started or cleared before asking');
});

test('Cancel only closes the question: the saved session and the domain choice stay', () => {
  const cancel = branch('cancel-replace');
  assert.match(cancel, /state\.confirmReplace = false;\s*render\(\);/);
  assert.doesNotMatch(cancel, /state\.session|savedSession|discard|saveLive|clearEntryDomain|begin\(|openSession|trackEvent/);
});

test('Resume existing session goes through the normal resume path and closes the question', () => {
  assert.match(branch('resume'), /state\.confirmReplace = false;\s*resumeUnfinished\(\);/);
  const fn = app.slice(app.indexOf('function resumeUnfinished()'), app.indexOf('function saveLive()'));
  assert.match(fn, /if \(state\.session && !state\.session\.finishedAt\) \{[\s\S]*location\.hash = '#\/session';[\s\S]*if \(tryResume\(\)\) openSession\(state\.session\);/,
    'an open session is returned to; a saved one goes through tryResume');
  assert.match(app, /replace: state\.confirmReplace \? unfinishedSession\(\) : null,/, 'the question disappears once nothing is unfinished');
});

test('unfinished work means an open, unfinished session or a saved one the account may keep', () => {
  const fn = app.slice(app.indexOf('function unfinishedSession()'), app.indexOf('function saveLive()'));
  assert.match(fn, /if \(state\.session && !state\.session\.finishedAt\) return \{ label: state\.session\.label, decision: 'resume' \};/);
  assert.match(fn, /return decision === 'drop' \? null : \{ label: state\.savedSession\.label, decision \};/);
  assert.match(branch('start'), /if \(entryStart && unfinishedSession\(\) && button\.dataset\.replace !== '1'\) \{/);
});
