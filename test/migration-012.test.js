// Contract tests for supabase/migrations/012_exam_pass_hardening.sql. These read the SQL text: they keep
// the exam ids in step with js/domains.js and catch missing grants or settings, but they do NOT prove how
// the database behaves. Runtime checks live in supabase/checks/012_exam_pass_hardening.verify.sql and must
// be run on an isolated local database (see docs/PROGRESS.md).
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { EXAMS } from '../js/domains.js';

const read = (path) => readFileSync(new URL(`../supabase/${path}`, import.meta.url), 'utf8');
const sql = read('migrations/012_exam_pass_hardening.sql');
const preflight = read('checks/012_exam_pass_hardening_preflight.sql');
const rollback = read('checks/012_exam_pass_hardening_rollback.sql');
const verify = read('checks/012_exam_pass_hardening.verify.sql');
const registry = EXAMS.map((e) => e.id).sort();

/** Every `array[ ... ]::text[]` list in a SQL text, as sorted id lists. */
function idLists(text) {
  return [...text.matchAll(/array\[([^\]]*)\]::text\[\]/g)].map(([, body]) =>
    [...body.matchAll(/'([^']+)'/g)].map(([, id]) => id).sort());
}

test('012 is the next migration number and 011 is unchanged in place', () => {
  const files = readdirSync(new URL('../supabase/migrations/', import.meta.url)).filter((f) => f.endsWith('.sql')).sort();
  const at = files.indexOf('012_exam_pass_hardening.sql');
  assert.ok(at > 0, '012 exists');
  assert.equal(files[at - 1], '011_exam_pass.sql');
  assert.equal(files[at + 1], '013_waitlist_metrics.sql');
  assert.match(read('migrations/011_exam_pass.sql'), /check \(exam ~ '\^\[a-z0-9\]\{2,12\}\$'\)/, '011 kept as applied');
});

test('the allowed exam ids match the JavaScript registry; only entitlements allow "all"', () => {
  const lists = idLists(sql);
  assert.equal(lists.length, 3, 'entitlements constraint, waitlist constraint, join_pass_waitlist');
  assert.deepEqual(lists[0], [...registry, 'all'].sort(), 'entitlements');
  assert.deepEqual(lists[1], registry, 'pass_waitlist (no all)');
  assert.deepEqual(lists[2], registry, 'join_pass_waitlist (no all)');
  assert.equal(registry.length, 21);
  const pre = idLists(preflight);
  assert.deepEqual(pre[0], lists[0]);
  assert.deepEqual(pre[1], lists[1]);
});

test('constraints are added NOT VALID then validated, inside one transaction, without deleting rows', () => {
  assert.match(sql, /^begin;/m);
  assert.match(sql, /^commit;/m);
  for (const [table, name] of [['entitlements', 'entitlements_exam_supported'], ['pass_waitlist', 'pass_waitlist_exam_supported']]) {
    assert.match(sql, new RegExp(`alter table public\\.${table} add constraint ${name} check \\(exam = any`));
    assert.match(sql, new RegExp(`alter table public\\.${table} validate constraint ${name};`));
  }
  const code = sql.replace(/--.*$/gm, '');
  assert.doesNotMatch(code, /delete from public\.(entitlements|pass_waitlist)\b|update public\.(entitlements|pass_waitlist)\b|\btruncate\b|drop table/i, 'existing rows untouched');
  assert.doesNotMatch(code, /alter table public\.(entitlements|pass_waitlist) (drop|add) (constraint \w+ )?primary key/i, 'existing keys kept');
});

test('repeated waitlist requests are throttled per account (30 an hour), with a private counter', () => {
  assert.match(sql, /create table if not exists public\.pass_waitlist_hits \(\s+user_id uuid not null references auth\.users \(id\) on delete cascade,[\s\S]*primary key \(user_id, bucket\)/);
  assert.match(sql, /alter table public\.pass_waitlist_hits enable row level security;/);
  assert.match(sql, /revoke all on public\.pass_waitlist_hits from anon, authenticated;/);
  assert.match(sql, /on conflict \(user_id, bucket\) do update set n = public\.pass_waitlist_hits\.n \+ 1 returning n into hits;\s+if hits > 30 then raise exception 'rate_limited'/);
  const fn = sql.slice(sql.indexOf('function public.join_pass_waitlist'));
  assert.ok(fn.indexOf("'sign in first'") < fn.indexOf('pass_waitlist_hits'), 'guests are rejected before counting');
  assert.match(rollback, /drop table if exists public\.pass_waitlist_hits;/);
  assert.match(verify, /31st call in an hour was allowed/);
});

test('both functions: same signatures, security definer, empty search_path, qualified names', () => {
  assert.match(sql, /create or replace function public\.my_entitlements\(\)\s+returns table \(exam text, expires_at timestamptz\)/);
  assert.match(sql, /create or replace function public\.join_pass_waitlist\(p_exam text\)\s+returns text/);
  assert.equal((sql.match(/security definer\s+set search_path = ''/g) || []).length, 2);
  assert.doesNotMatch(sql, /set search_path = public/);
  assert.match(sql, /from public\.entitlements e\s+where e\.user_id = auth\.uid\(\) and e\.expires_at > pg_catalog\.now\(\)/);
  assert.match(sql, /insert into public\.pass_waitlist \(user_id, exam\) values \(auth\.uid\(\), p_exam\) on conflict do nothing/);
  assert.match(sql, /if auth\.uid\(\) is null then raise exception 'sign in first'/);
  assert.match(sql, /if p_exam is null or not \(p_exam = any/);
  assert.match(sql, /return case when added = 1 then 'joined' else 'already' end/);
});

test('grants: no direct table access for browsers; functions only for signed-in users', () => {
  assert.match(sql, /revoke all on public\.entitlements from anon, authenticated;/);
  assert.match(sql, /revoke all on public\.pass_waitlist from anon, authenticated;/);
  assert.match(sql, /revoke all on function public\.my_entitlements\(\) from public, anon;\s+grant execute on function public\.my_entitlements\(\) to authenticated;/);
  assert.match(sql, /revoke all on function public\.join_pass_waitlist\(text\) from public, anon;\s+grant execute on function public\.join_pass_waitlist\(text\) to authenticated;/);
  assert.doesNotMatch(sql, /grant [^;]* to anon/);
  assert.doesNotMatch(sql, /grant [^;]* on public\.(entitlements|pass_waitlist) to authenticated/);
});

test('preflight is read-only; rollback restores 011; the verify script refuses to be mistaken for a migration', () => {
  assert.doesNotMatch(preflight.replace(/^--.*$/gm, ''), /\b(insert|update|delete|alter|drop|create|grant|revoke|truncate)\b/i);
  assert.match(rollback, /drop constraint if exists entitlements_exam_supported/);
  assert.match(rollback, /drop constraint if exists pass_waitlist_exam_supported/);
  assert.match(rollback, /set search_path = public/);
  assert.match(verify, /^-- ISOLATED TEST DATABASE ONLY\. NEVER RUN AGAINST PRODUCTION\./);
  assert.match(verify, /\nrollback;\s*$/);
});
