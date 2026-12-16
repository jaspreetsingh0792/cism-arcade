-- Exam pass hardening. Applied to production on 16 Dec 2026. Run after 011, in the Supabase SQL editor,
-- only after supabase/checks/012_exam_pass_hardening_preflight.sql returns no rows.
--
-- What it changes (no rows are deleted or rewritten):
--   * entitlements.exam must be a supported exam id or 'all'.
--   * pass_waitlist.exam must be a supported exam id ('all' is not an exam you can wait for).
--   * my_entitlements() and join_pass_waitlist(text) keep their names, arguments and results, but run with
--     an empty search_path and fully qualified names, and join_pass_waitlist only accepts supported ids.
--   * Grants are restated: browsers still cannot read or write either table directly.
--
-- The exam ids below mirror EXAMS in js/domains.js; test/migration-012.test.js fails if they drift.
-- Adding an exam later needs a new migration that replaces both constraints and the function.
--
--   * join_pass_waitlist allows 30 calls per account per hour (counted in pass_waitlist_hits, one row
--     per account and hour, the same pattern as feedback_hits in 008), then raises 'rate_limited'.
--     The primary key already caps registrations at 21 per account; this caps repeated requests.
--     Only calls that commit are counted: a call that raises (invalid exam, signed out) rolls back its
--     increment, so invalid requests are not limited here. They write nothing; broader request
--     throttling, if ever needed, belongs at the API gateway rather than in this function.
--
-- Rollback: supabase/checks/012_exam_pass_hardening_rollback.sql

begin;

-- Constraints are added NOT VALID, then validated: if any existing row is unsupported, VALIDATE fails,
-- the transaction rolls back, and nothing changes. Run the preflight first.
alter table public.entitlements drop constraint if exists entitlements_exam_supported;
alter table public.entitlements add constraint entitlements_exam_supported check (exam = any (array[
  'cism', 'cisa', 'cissp', 'crisc', 'cgeit', 'cdpse', 'ccoa', 'aaism', 'aaia', 'cc', 'sscp',
  'ccsp', 'csslp', 'cgrc', 'issap', 'issep', 'issmp', 'secplus', 'cysa', 'pentest', 'securityx',
  'all'
]::text[])) not valid;
alter table public.entitlements validate constraint entitlements_exam_supported;

alter table public.pass_waitlist drop constraint if exists pass_waitlist_exam_supported;
alter table public.pass_waitlist add constraint pass_waitlist_exam_supported check (exam = any (array[
  'cism', 'cisa', 'cissp', 'crisc', 'cgeit', 'cdpse', 'ccoa', 'aaism', 'aaia', 'cc', 'sscp',
  'ccsp', 'csslp', 'cgrc', 'issap', 'issep', 'issmp', 'secplus', 'cysa', 'pentest', 'securityx'
]::text[])) not valid;
alter table public.pass_waitlist validate constraint pass_waitlist_exam_supported;

-- Per-account request counter for join_pass_waitlist. Browsers cannot read or write it.
create table if not exists public.pass_waitlist_hits (
  user_id uuid not null references auth.users (id) on delete cascade,
  bucket timestamptz not null,
  n integer not null default 0,
  primary key (user_id, bucket)
);
alter table public.pass_waitlist_hits enable row level security;
revoke all on public.pass_waitlist_hits from anon, authenticated;

-- Same result as 011: the signed-in user's own passes that have not expired (expires_at is exclusive).
create or replace function public.my_entitlements()
returns table (exam text, expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select e.exam, e.expires_at
  from public.entitlements e
  where e.user_id = auth.uid() and e.expires_at > pg_catalog.now();
$$;

-- Same contract as 011: 'joined', or 'already' when this account is already on the list for that exam.
-- It only ever looks at the caller's own row, so it cannot be used to find out who else is listed.
create or replace function public.join_pass_waitlist(p_exam text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  added integer;
  hits integer;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  insert into public.pass_waitlist_hits (user_id, bucket, n) values (auth.uid(), pg_catalog.date_trunc('hour', pg_catalog.now()), 1)
    on conflict (user_id, bucket) do update set n = public.pass_waitlist_hits.n + 1 returning n into hits;
  if hits > 30 then raise exception 'rate_limited' using errcode = 'P0001'; end if;
  delete from public.pass_waitlist_hits where bucket < pg_catalog.now() - interval '1 day' and pg_catalog.random() < 0.05;
  if p_exam is null or not (p_exam = any (array[
    'cism', 'cisa', 'cissp', 'crisc', 'cgeit', 'cdpse', 'ccoa', 'aaism', 'aaia', 'cc', 'sscp',
    'ccsp', 'csslp', 'cgrc', 'issap', 'issep', 'issmp', 'secplus', 'cysa', 'pentest', 'securityx'
  ]::text[])) then
    raise exception 'invalid exam';
  end if;
  insert into public.pass_waitlist (user_id, exam) values (auth.uid(), p_exam) on conflict do nothing;
  get diagnostics added = row_count;
  return case when added = 1 then 'joined' else 'already' end;
end;
$$;

-- Browsers reach these tables only through the two functions above.
revoke all on public.entitlements from anon, authenticated;
revoke all on public.pass_waitlist from anon, authenticated;
revoke all on function public.my_entitlements() from public, anon;
grant execute on function public.my_entitlements() to authenticated;
revoke all on function public.join_pass_waitlist(text) from public, anon;
grant execute on function public.join_pass_waitlist(text) to authenticated;

commit;
