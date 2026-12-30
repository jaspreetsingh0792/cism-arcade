import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CONFIG } from '../js/config.js';
import { createStudy, freshStudy, studySections } from '../js/study-areas.js';
import { deleteAllRemote } from '../js/sync.js';
import { progressSection } from '../js/progress-panel.js';
import { summarizeProgress } from '../js/mastery.js';
import { DOMAINS } from '../js/domains.js';
import { NOW, attempts, questions } from './helpers/pass-fixture.js';

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const user = { id: 'u1' };
const AREAS = { answers: 60, missing: [{ id: 4, need: 2 }], studyNext: [3, 1, 4, 2], weakTopics: [{ topic: 'Risk <b>', domain: 1 }],
  areas: [{ id: 1, label: 'weak' }, { id: 2, label: 'strong' }, { id: 3, label: 'borderline' }, { id: 4, label: 'not enough answers' }] };
const ready = (extra = {}) => ({ ...freshStudy(), status: 'ready', areas: AREAS, results: [], ...extra });
const tick = () => new Promise((r) => setTimeout(r, 0));

test('off by default: nothing is drawn', () => {
  assert.equal(CONFIG.studyAreas, false);
  assert.equal(studySections({ studyOn: false, user, study: ready() }, true), '');
});

test('study next: most useful first, strong domains left out, text escaped', () => {
  const html = studySections({ studyOn: true, user, study: ready() }, true);
  const list = html.match(/<ol[\s\S]*?<\/ol>/)[0];
  assert.deepEqual([...list.matchAll(/tag-[\w-]+">([^<]+)/g)].map((m) => m[1]), ['Borderline', 'Weak', 'Need 2 more']);
  assert.match(html, /Risk &lt;b&gt;/);
  assert.match(html, /not a prediction/);
});

test('without the pass only the result form shows; guests are asked to sign in', () => {
  const locked = studySections({ studyOn: true, user, study: ready({ areas: null }) }, false);
  assert.doesNotMatch(locked, /study-next/);
  assert.match(locked, /name="consent" required {2}\/>/, 'consent is never ticked in advance');
  const guest = studySections({ studyOn: true, user: null, study: freshStudy() }, true);
  assert.doesNotMatch(guest, /<form|study-next/);
  assert.match(guest, /Sign in to add your result/);
});

test('the progress panel uses the same labels, and only when the feature is on', () => {
  const progress = summarizeProgress({ attempts: attempts(), questions: questions(), domains: DOMAINS, now: NOW, exam: 'cism' });
  const on = progressSection({ progress, premium: true, studyOn: true, study: ready() });
  assert.match(on, /labelled Strong, Borderline or Weak/);
  assert.match(on, /tag-focus">Weak</);
  assert.match(progressSection({ progress, premium: true }), /labelled Strong, On track, or Focus area/);
});

function harness({ open = true, invoke, rows = [], deleteError = null } = {}) {
  const state = { user, syncing: false, store: { attempts: [{ exam: 'cism' }] }, study: freshStudy() };
  const calls = [];
  const query = (kind) => ({ eq(...a) { calls.push([kind, ...a]); return this; }, order: async () => ({ data: rows, error: null }), then: (ok) => ok({ error: deleteError }) });
  const client = { functions: { invoke: async (name, { body }) => { calls.push([name, body]); return invoke ? invoke(body) : { data: AREAS }; } }, from: () => ({ select: () => query('select'), delete: () => query('delete') }) };
  const study = createStudy({ state, client: () => client, render: () => {}, open: () => open, track: () => {} });
  return { state, study, calls, bodies: () => calls.filter((c) => c[0] === 'study-areas').map((c) => c[1]) };
}
const fields = (o) => ({ get: (k) => o[k] ?? null });

test('loads once, again after new answers, and asks for areas only with a pass', async () => {
  const h = harness();
  h.study.ensure(); h.study.ensure(); await tick();
  assert.equal(h.bodies().length, 1);
  assert.equal(h.state.study.areas, AREAS);
  h.state.store.attempts.push({ exam: 'cism' }); h.study.ensure(); await tick();
  assert.equal(h.bodies().length, 2);
  const free = harness({ open: false }); free.study.ensure(); await tick();
  assert.equal(free.bodies().length, 0);
  assert.equal(free.state.study.status, 'ready');
});

test('an answer that arrives after an account switch is dropped', async () => {
  let release;
  const h = harness({ invoke: () => new Promise((r) => { release = r; }) });
  h.study.ensure(); await tick();
  h.state.study = freshStudy();
  release({ data: AREAS }); await tick();
  assert.deepEqual(h.state.study, freshStudy());
});

test('a result is sent with consent, shown, and can be removed', async () => {
  const h = harness({ open: false, invoke: () => ({ data: { result: 'saved' } }) });
  h.study.ensure(); await tick();
  await h.study.submit(fields({ date: '2026-12-01', passed: 'no', consent: 'on' }));
  assert.deepEqual(h.bodies()[0], { action: 'result', exam: 'cism', date: '2026-12-01', passed: false, consent: true });
  assert.match(studySections({ studyOn: true, user, study: h.state.study }, false), /Thank you[\s\S]*Did not pass, 1 December 2026/);
  await h.study.remove('2026-12-01');
  assert.deepEqual(h.state.study.results, []);
  assert.ok(h.calls.some((c) => c[0] === 'delete' && c[1] === 'exam_date' && c[2] === '2026-12-01'));
});

test('results that did not load are not shown as none', () => {
  const html = studySections({ studyOn: true, user, study: ready({ results: null }) }, false);
  assert.match(html, /couldn’t load your saved results/);
  assert.doesNotMatch(html, /<form/);
});

test('a result can not be removed while a save is on its way', async () => {
  let release;
  const h = harness({ open: false, rows: [{ exam_date: '2026-12-01', passed: true }], invoke: () => new Promise((r) => { release = r; }) });
  h.study.ensure(); await tick();
  const saving = h.study.submit(fields({ date: '2026-12-01', passed: 'no', consent: 'on' })); await tick();
  await h.study.remove('2026-12-01');
  assert.ok(!h.calls.some((c) => c[0] === 'delete'));
  assert.match(studySections({ studyOn: true, user, study: h.state.study }, false), /data-act="result-remove"[^>]*disabled/);
  release({ data: { result: 'saved' } }); await saving;
});

test('deleting cloud data always takes shared results along', async () => {
  const run = async (error) => {
    const seen = [];
    await deleteAllRemote({ from: (table) => ({ delete: () => ({ eq: async () => { seen.push(table); return { error: table === 'exam_results' ? error : null }; } }) }) }, 'u1');
    return seen;
  };
  assert.ok((await run(null)).includes('exam_results'));
  assert.equal((await run({ code: 'PGRST205', message: 'schema cache' })).length, 6, 'fine before migration 022');
  await assert.rejects(run({ code: '500', message: 'down' }));
});

test('a failed save keeps what was typed', async () => {
  const h = harness({ open: false, invoke: () => ({ error: { context: { status: 429 } } }) });
  h.study.ensure(); await tick();
  await h.study.submit(fields({ date: '2026-12-01', passed: 'yes', consent: 'on' }));
  const html = studySections({ studyOn: true, user, study: h.state.study }, false);
  assert.match(html, /saved ten results/);
  assert.match(html, /value="2026-12-01"/);
  assert.match(html, /value="yes" required checked/);
});

test('migration 022 hides the estimate and lets browsers only read and delete their own rows', () => {
  const sql = read('supabase/migrations/022_exam_results.sql');
  assert.match(sql, /force row level security/);
  assert.match(sql, /revoke all on public\.exam_results from public, anon, authenticated/);
  assert.match(sql, /grant select \(user_id, exam, exam_date, passed, consented_at\), delete on public\.exam_results to authenticated/);
  assert.doesNotMatch(sql, /for (insert|update|all) to authenticated/);
  assert.match(read('privacy.html'), /id="exam-results"/);
});

// The private banks repo runs these tests with the model beside them; only that repo has factory/weekly.py.
const inBanksRepo = fs.existsSync(new URL('../factory/weekly.py', import.meta.url));
test('the private model stays out of this public repository', { skip: inBanksRepo }, () => {
  assert.ok(!fs.existsSync(new URL('../supabase/functions/study-areas', import.meta.url)));
  assert.ok(!fs.existsSync(new URL('../pass-model', import.meta.url)));
});
