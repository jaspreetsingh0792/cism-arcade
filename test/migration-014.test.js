// Contract tests for supabase/migrations/014_cohorts.sql. They read the SQL text: they catch missing RLS,
// grants or the ownership check, but they do not prove how the database behaves.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { examById } from '../js/domains.js';
import { createCohorts, rememberJoin, takeJoin, joinCodeFromHash, viewJoin, viewTrainer, cohortsPanel, CONSENT_LINE, freshCohortState } from '../js/cohorts.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const sql = read('supabase/migrations/014_cohorts.sql');
const code = sql.replace(/--.*$/gm, '');
const fn = (name) => {
  const start = code.indexOf(`function public.${name}(`);
  assert.ok(start > 0, name);
  return code.slice(start, code.indexOf('$$;', code.indexOf('as $$', start)));
};

test('both tables have RLS enabled and forced, and no anon access', () => {
  for (const table of ['cohorts', 'cohort_members']) {
    assert.match(code, new RegExp(`alter table public\\.${table} enable row level security;`));
    assert.match(code, new RegExp(`alter table public\\.${table} force row level security;`));
    assert.match(code, new RegExp(`revoke all on table public\\.${table} from anon, public;`));
  }
  assert.doesNotMatch(code, /grant [^;]* to anon/);
  assert.match(code, /primary key \(cohort_id, user_id\)/);
});

test('trainers manage only their own cohorts; students read only their own membership', () => {
  assert.match(code, /create policy cohorts_select_own on public\.cohorts\s+for select to authenticated using \(auth\.uid\(\) = owner_id\)/);
  assert.match(code, /create policy cohorts_insert_own[\s\S]*with check \(auth\.uid\(\) = owner_id\)/);
  assert.match(code, /create policy cohorts_update_own[\s\S]*using \(auth\.uid\(\) = owner_id\) with check \(auth\.uid\(\) = owner_id\)/);
  assert.match(code, /create policy cohort_members_select_own on public\.cohort_members\s+for select to authenticated using \(auth\.uid\(\) = user_id\)/);
  assert.doesNotMatch(code, /create policy \w+ on public\.cohort_members\s+for (insert|update|delete|all)/);
  assert.doesNotMatch(code, /grant (insert|update|delete)[^;]* on table public\.cohort_members/);
  assert.match(code, /grant insert \(owner_id, name, exam\) on table public\.cohorts/);
  assert.match(code, /grant update \(name, archived_at\) on table public\.cohorts/);
});

test('attempts policies and grants are not touched', () => {
  assert.doesNotMatch(code, /(create|drop) policy[^;]*on public\.attempts|grant [^;]*on table public\.attempts|alter table public\.attempts/);
});

test('cohort_domain_stats checks ownership, filters to consenting current members, exam and window, returns counts only', () => {
  const body = fn('cohort_domain_stats');
  assert.match(body, /c\.id = p_cohort_id and c\.owner_id = auth\.uid\(\)/);
  assert.match(body, /if cohort_exam is null then raise exception 'not your cohort'/);
  assert.ok(body.indexOf('not your cohort') < body.indexOf('public.attempts'), 'ownership is checked before attempts are read');
  assert.match(body, /m\.consented_at is not null and m\.left_at is null/);
  assert.match(body, /a\.exam = cohort_exam/);
  assert.match(body, /a\.answered_at >= pg_catalog\.now\(\) - pg_catalog\.make_interval\(days => days\)/);
  assert.match(code, /returns table \(member_no integer, display_name text, domain integer, attempts bigint, correct bigint\)/);
  assert.doesNotMatch(body, /question_id|choice|email|a\.topic|a\.user_id,\s*a\.domain,\s*a\.id/);
});

test('every function is security definer with an empty search_path; execute only for signed-in users', () => {
  const names = ['cohort_preview(text)', 'join_cohort(text, text, boolean)', 'leave_cohort(uuid)', 'my_cohorts()', 'cohort_domain_stats(uuid, integer)'];
  assert.equal((code.match(/security definer\s+set search_path = ''/g) || []).length, names.length);
  assert.doesNotMatch(code, /set search_path = public/);
  for (const name of names) {
    const escaped = name.replace(/[()]/g, '\\$&');
    assert.match(code, new RegExp(`revoke all on function public\\.${escaped} from public, anon;`), name);
    assert.match(code, new RegExp(`grant execute on function public\\.${escaped} to authenticated;`), name);
  }
});

test('joining needs sign-in, consent, a short display name and an active code; leaving sets left_at', () => {
  const join = fn('join_cohort');
  assert.match(join, /if auth\.uid\(\) is null then raise exception 'sign in first'/);
  assert.match(join, /p_consent is distinct from true then raise exception 'consent required'/);
  assert.match(join, /char_length\(clean\) > 40/);
  assert.match(join, /c\.archived_at is null/);
  assert.match(join, /values \(target, auth\.uid\(\), clean, pg_catalog\.now\(\)\)/);
  assert.match(fn('leave_cohort'), /set left_at = pg_catalog\.now\(\)\s+where cohort_id = p_cohort_id and user_id = auth\.uid\(\)/);
});

test('join codes are random, unique and not the id', () => {
  assert.match(code, /join_code text not null unique default substr\(replace\(gen_random_uuid\(\)::text, '-', ''\), 1, 12\)/);
  assert.match(code, /exam text not null check \(exam ~ '\^\[a-z0-9\]\{2,12\}\$'\)/);
});

test('the rollback drops everything 014 adds', () => {
  const rollback = read('supabase/checks/014_cohorts_rollback.sql');
  for (const name of ['cohort_domain_stats', 'my_cohorts', 'leave_cohort', 'join_cohort', 'cohort_preview']) assert.match(rollback, new RegExp(`drop function if exists public\\.${name}`));
  assert.match(rollback, /drop table if exists public\.cohort_members;/);
  assert.match(rollback, /drop table if exists public\.cohorts;/);
});

// ---- the pages ----

const model = (extra = {}) => ({ authEnabled: true, user: { id: 'u1', email: 'a@b.c' }, cohort: freshCohortState(), joinCode: 'abc123abc123', joinLink: '', ...extra });

test('join codes from the address are plain letters and digits only', () => {
  assert.equal(joinCodeFromHash('#/join?code=ABC123def456'), 'abc123def456');
  assert.equal(joinCodeFromHash('#/join?code=<script>'), '');
  assert.equal(joinCodeFromHash('#/join'), '');
});

test('the join page shows the consent line, asks guests to sign in, and escapes the cohort name', () => {
  const ready = model();
  ready.cohort.join = { code: 'abc123abc123', status: 'ready', preview: { name: '<img src=x onerror=1>', exam: 'cism' }, error: '', name: 'Ana' };
  const html = viewJoin(ready);
  assert.ok(html.includes(CONSENT_LINE));
  assert.match(html, /<input type="checkbox" name="consent" required/);
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(viewJoin(model({ user: null })), /Sign in first/);
  ready.cohort.join.status = 'done';
  assert.match(viewJoin(ready), /href="\?exam=cism#\/practice"/);
});

test('the tracker page is for signed-in users and the Account list offers Leave', () => {
  assert.match(viewTrainer(model({ user: null })), /Sign in first/);
  const account = model();
  account.cohort.mine = { status: 'ready', rows: [{ cohort_id: 'c1', name: 'March batch', exam: 'cism', joined_at: 'x' }], error: '' };
  assert.match(cohortsPanel(account), /data-act="cohort-leave" data-id="c1"/);
});

test('the heatmap shows numbers beside colour, "—" for thin data, and the focus banner', () => {
  const m = model();
  const cism = examById('cism');
  m.cohort.trainer = { ...m.cohort.trainer, status: 'ready', list: [{ id: 'c1', name: 'Batch', exam: 'cism', join_code: 'abc123abc123' }], selected: 'c1', statsStatus: 'ready', threshold: 65,
    stats: [{ member_no: 1, display_name: 'Ana', domain: 2, attempts: 20, correct: 8 }, { member_no: 2, display_name: 'Ben', domain: 2, attempts: 3, correct: 3 }] };
  m.joinLink = 'https://example.test/#/join?code=abc123abc123';
  const html = viewTrainer(m);
  assert.match(html, /1 of 2 students need attention on Information Security Risk Management/);
  assert.match(html, /heat-red[^>]*>40%/);
  assert.match(html, /heat-none[^>]*>—/);
  assert.match(html, /Cohort average/);
  assert.equal(cism.domains[1].name, 'Information Security Risk Management');
  m.cohort.trainer.stats = [{ member_no: 1, display_name: 'Ana', domain: 2, attempts: 20, correct: 18 }];
  assert.match(viewTrainer(m), /No domain needs extra focus/);
  m.cohort.trainer.stats[0].attempts = 19;
  assert.doesNotMatch(viewTrainer(m), /No domain needs extra focus/);
  assert.match(viewTrainer(m), /at least 20 questions in one domain/);
});

test('before and after: hidden without migration 015, offers a snapshot, then compares with answers since', () => {
  const m = model();
  const base = { status: 'ready', list: [{ id: 'c1', name: 'Batch', exam: 'cism', join_code: 'abc123abc123' }], selected: 'c1', statsStatus: 'ready', threshold: 65,
    stats: [{ member_no: 1, display_name: 'Ana', domain: 2, attempts: 20, correct: 8 }] };
  m.joinLink = 'https://example.test/#/join?code=abc123abc123';
  m.cohort.trainer = { ...m.cohort.trainer, ...base, snapStatus: 'off' };
  assert.doesNotMatch(viewTrainer(m), /Before and after/);
  m.cohort.trainer = { ...m.cohort.trainer, ...base, snapStatus: 'ready', snapshot: null };
  assert.match(viewTrainer(m), /data-act="cohort-snapshot"[^>]*>Save a snapshot/);
  const snapshot = { id: 's1', taken_at: '2026-12-13T10:00:00Z', threshold: 65, min_attempts: 20,
    domains: [{ domain: 1, counted: 1, avg: null, below: null }, { domain: 2, counted: 3, avg: 40, below: 3 }] };
  const since = [{ domain: 2, counted: 3, avg: 70, below: 0, since: '2026-12-13T10:00:00Z' }];
  m.cohort.trainer = { ...m.cohort.trainer, snapshot, since };
  assert.match(viewTrainer(m), /Participation changed in/);
  assert.match(viewTrainer(m), /Even equal counts/);
  since[0].avg = 30;
  assert.match(viewTrainer(m), /Review group drops/);
  assert.match(viewTrainer(m), /risk owner/);
  since[0].avg = 70;
  const html = viewTrainer(m);
  assert.match(html, /Snapshot 13 Dec/);
  assert.match(html, /40% <span class="fineprint">\(3 of 3 below\)<\/span><\/td><td>70% <span class="fineprint">\(0 of 3 below\)<\/span><\/td>\s*<td>\+30 pts/);
  assert.match(html, /— <span class="fineprint">\(1 with enough answers\)/, 'one student: no figure');
  m.cohort.trainer = { ...m.cohort.trainer, since: null, sinceError: true };
  assert.match(viewTrainer(m), /data-act="cohort-since-retry"/);
  m.cohort.trainer = { ...m.cohort.trainer, since, sinceError: false };
  assert.match(html, /Save a new snapshot/);
});

test('a guest invite resumes once at consent and rejects invalid stored routes', () => {
  const values = new Map();
  const storage = { getItem: k => values.get(k), setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) };
  assert.match(viewJoin(model({ user: null })), /data-act="cohort-signin"/);
  rememberJoin(storage, '#/join?code=ABC123def456');
  assert.equal(takeJoin(storage), '#/join?code=abc123def456');
  assert.equal(takeJoin(storage), '');
  rememberJoin(storage, '#/join?code=bad%26redirect');
  assert.equal(takeJoin(storage), '');
});

test('retrying a failed comparison cannot invalidate a new snapshot save', async () => {
  const state = model();
  const t = state.cohort.trainer;
  const cohort = { id: 'c1', name: 'Batch', exam: 'cism', join_code: 'abc123abc123' };
  const saved = { id: 'new', taken_at: '2026-12-20T10:00:00Z', threshold: 70, min_attempts: 20,
    domains: [{ domain: 2, counted: 3, avg: 60, below: 2 }] };
  Object.assign(t, { status: 'ready', list: [cohort], selected: cohort.id, threshold: 70,
    statsStatus: 'ready', stats: [{ member_no: 1, display_name: 'Ana', domain: 2, attempts: 20, correct: 12 }],
    snapStatus: 'ready', snapshot: { ...saved, id: 'old' }, sinceError: true });
  const calls = [];
  const rpc = async (name, args) => {
    calls.push([name, args]);
    return { data: name === 'save_cohort_snapshot' ? saved : [{ domain: 2, counted: 3, avg: 75, below: 1 }] };
  };
  const controller = createCohorts({ state, client: () => ({ rpc }), render() {} });
  assert.match(viewTrainer(state), /cohort-since-retry/);
  controller.act('cohort-snapshot');
  const saving = viewTrainer(state);
  controller.act('cohort-since-retry');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(t.snapStatus, 'ready');
  assert.doesNotMatch(saving, /cohort-since-retry/);
  assert.deepEqual(calls, [
    ['save_cohort_snapshot', { p_cohort_id: 'c1', p_threshold: 70 }],
    ['cohort_snapshot_since', { p_snapshot_id: 'new' }]
  ]);
  assert.match(viewTrainer(state), /\+15 pts/);
});

test('selected domain shows insufficient data at 19 attempts and an all-clear at 20', () => {
  const m = model();
  const t = m.cohort.trainer;
  Object.assign(t, { status: 'ready', list: [{ id: 'c1', name: 'Batch', exam: 'cism', join_code: 'abc123abc123' }], selected: 'c1', statsStatus: 'ready', threshold: 65, panel: 2,
    stats: [{ member_no: 1, display_name: 'Ana', domain: 2, attempts: 19, correct: 18 }] });
  const thin = viewTrainer(m);
  assert.match(thin, /data-domain="2" aria-pressed="true">[^<]*<br\/>Not enough data<\/button>/);
  assert.match(thin, /<aside[^>]*>[\s\S]*?<p>Not enough data to assess this domain\.<\/p>/);
  assert.doesNotMatch(thin, /Nobody is below 65% here/);
  t.stats[0].attempts = 20;
  const ready = viewTrainer(m);
  assert.match(ready, /data-domain="2" aria-pressed="true">[^<]*<br\/>0 need help<\/button>/);
  assert.match(ready, /<aside[^>]*>[\s\S]*?<p>Nobody is below 65% here\.<\/p>/);
  assert.doesNotMatch(ready, /Not enough data to assess this domain/);
});

test('weekly panel separates participation from paired performance and offers domain practice', () => {
  const m = model();
  const t = m.cohort.trainer;
  const row = (n, attempts, correct) => ({ member_no: n, display_name: n === 4 ? '<Sam>' : 'S'+n, domain: 2, attempts, correct });
  Object.assign(t, { status: 'ready', list: [{ id: 'c1', name: 'Batch', exam: 'cism', join_code: 'abc123abc123' }],
    selected: 'c1', statsStatus: 'ready', snapStatus: 'off',
    stats: [1,2,3].map(n => row(n,40,26)).concat(row(4,20,5),row(5,20,20)),
    week: { total:5, active:4, paused:null, domains:[{domain:2,before:4,after:4,paired:3,from:80,to:50}] } });
  const html = viewTrainer(m);
  assert.match(html,/4 of 5<\/strong> answered/);
  assert.doesNotMatch(html,/no answers in the last 7 days/);
  assert.doesNotMatch(html.split('class="panel weekly-progress"')[1].split('</div>')[0],/&lt;Sam|Check in/);
  assert.match(html,/&lt;Sam&gt;/);
  assert.doesNotMatch(html,/<Sam>/);
  assert.match(html,/1 newly qualified · 1 no longer qualified/);
  assert.match(html,/80% → 50%/);
  assert.match(html,/-30 pts/);
  assert.match(html,/risk owner/);
  assert.match(html,/exam=cism&amp;domain=2#\/practice/);
  t.week.domains[0].to = 79.9;
  assert.doesNotMatch(viewTrainer(m),/Where to reteach/);
  t.week.domains[0].paired = 2;
  assert.doesNotMatch(viewTrainer(m),/Where to reteach|80% → 50%/);
  t.week.total = 6;
  assert.match(viewTrainer(m),/Weekly participation unavailable/);
  t.week = null;
  assert.match(viewTrainer(m),/Weekly participation unavailable/);
  assert.match(viewTrainer(m),/cohort-heat/);
});

test('weekly consent falls back only when the new join RPC is missing', async () => {
  for (const code of ['PGRST202','42501',null]) {
    const state = model();
    state.cohort.join = {status:'ready',code:state.joinCode};
    const calls = [];
    const rpc = async (name) => {
      calls.push(name);
      return name === 'join_cohort_weekly' && code ? {error:{code}} : {data:'joined'};
    };
    const controller = createCohorts({ state, client: () => ({rpc}), render() {} });
    await controller.submit('cohort-join',new URLSearchParams({name:'Sam',consent:'on'}));
    assert.equal(calls[0],'join_cohort_weekly');
    assert.equal(calls.includes('join_cohort'),code === 'PGRST202');
    assert.equal(state.cohort.join.status,code === '42501' ? 'ready' : 'done');
  }
});

test('copy confirmation belongs only to the cohort whose link was copied', () => {
  const m = model();
  const t = m.cohort.trainer;
  Object.assign(t, { status: 'ready', selected: 'c1', copied: 'c1', list: [
    { id: 'c1', name: 'Practice', exam: 'cissp', join_code: 'abc123abc123' },
    { id: 'c2', name: 'January', exam: 'cissp', join_code: 'def456def456' }
  ] });
  assert.match(viewTrainer(m), /data-act="cohort-copy">Copied<\/button>/);
  t.selected = 'c2';
  assert.match(viewTrainer(m), /data-act="cohort-copy">Copy link<\/button>/);
});

test('successful tracker refresh clears a previous results error', async () => {
  const state = model();
  const t = state.cohort.trainer;
  Object.assign(t, { status: 'ready', selected: 'c1', list: [{ id: 'c1', name: 'Batch', exam: 'cism', join_code: 'abc123abc123' }] });
  let failed = true;
  const rpc = async name => name === 'cohort_domain_stats' && failed ? { error: { message: 'temporary failure' } } : { data: [] };
  const query = { select() { return this; }, eq() { return this; }, order() { return this; }, async limit() { return { data: [] }; } };
  const controller = createCohorts({ state, client: () => ({ rpc, from: () => query }), render() {} });
  controller.act('cohort-refresh');
  await new Promise(resolve => setImmediate(resolve));
  assert.match(viewTrainer(state), /Something went wrong/);
  failed = false;
  controller.act('cohort-refresh');
  await new Promise(resolve => setImmediate(resolve));
  assert.match(viewTrainer(state), /No students have joined yet/);
  assert.doesNotMatch(viewTrainer(state), /Something went wrong/);
});

test('a late invitation preview cannot replace the current cohort consent form', async () => {
  const state = model();
  let finishFirst;
  const rpc = (name, args) => args.p_code === 'abc123abc123'
    ? new Promise(resolve => { finishFirst = resolve; })
    : Promise.resolve({ data: [{ name: 'January', exam: 'cissp' }] });
  const controller = createCohorts({ state, client: () => ({ rpc }), render() {} });
  const first = controller.ensureJoin(state.joinCode);
  state.joinCode = 'def456def456';
  await controller.ensureJoin(state.joinCode);
  finishFirst({ data: [{ name: 'Practice', exam: 'cism' }] });
  await first;
  assert.equal(state.cohort.join.code, state.joinCode);
  assert.match(viewJoin(state), /Join January/);
  assert.doesNotMatch(viewJoin(state), /Join Practice/);
});

test('a late join response cannot mark a different invitation as joined', async () => {
  const state = model();
  state.cohort.join = { status: 'ready', code: state.joinCode, preview: { name: 'Practice', exam: 'cism' }, name: 'Sam', error: '' };
  let finishJoin;
  const rpc = name => name === 'join_cohort_weekly'
    ? new Promise(resolve => { finishJoin = resolve; })
    : Promise.resolve({ data: [name === 'my_cohorts' ? { name: 'Practice', exam: 'cism' } : { name: 'January', exam: 'cissp' }] });
  const controller = createCohorts({ state, client: () => ({ rpc }), render() {} });
  const first = controller.submit('cohort-join', new URLSearchParams({ name: 'Sam', consent: 'on' }));
  state.joinCode = 'def456def456';
  await controller.ensureJoin(state.joinCode);
  finishJoin({ data: 'joined' });
  await first;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(state.cohort.join.status, 'ready');
  assert.match(viewJoin(state), /Join January/);
  assert.match(viewJoin(state), /data-act="cohort-join"/);
  assert.doesNotMatch(viewJoin(state), /You joined/);
  assert.deepEqual(state.cohort.mine.rows.map((c) => c.name), ['Practice'], 'the joined group is listed without a refresh');
});

test('a failed cohort list load does not claim the trainer has no cohorts', async () => {
  const state = model();
  const query = { select() { return this; }, is() { return this; }, async order() { return { error: { message: 'temporary failure' } }; } };
  const controller = createCohorts({ state, client: () => ({ from: () => query }), render() {} });
  await controller.loadTrainer();
  const html = viewTrainer(state);
  assert.match(html, /Something went wrong/);
  assert.doesNotMatch(html, /No cohort yet/);
  state.cohort.trainer.status = 'ready';
  state.cohort.trainer.error = '';
  assert.match(viewTrainer(state), /No cohort yet/);
});

test('reopening an invitation ignores a stale preview for the same code', async () => {
  const state = model();
  const original = state.joinCode;
  let finishFirst;
  let calls = 0;
  const rpc = () => ++calls === 1
    ? new Promise(resolve => { finishFirst = resolve; })
    : Promise.resolve({ data: [{ name: calls === 2 ? 'January' : 'Current batch', exam: 'cissp' }] });
  const controller = createCohorts({ state, client: () => ({ rpc }), render() {} });
  const first = controller.ensureJoin(original);
  state.joinCode = 'def456def456';
  await controller.ensureJoin(state.joinCode);
  state.joinCode = original;
  await controller.ensureJoin(original);
  assert.match(viewJoin(state), /Join Current batch/);
  finishFirst({ error: { message: 'temporary failure' } });
  await first;
  assert.match(viewJoin(state), /Join Current batch/);
  assert.match(viewJoin(state), /data-act="cohort-join"/);
  assert.doesNotMatch(viewJoin(state), /Something went wrong/);
});
