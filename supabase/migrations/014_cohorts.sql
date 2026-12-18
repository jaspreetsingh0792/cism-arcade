-- Trainer cohorts (MVP). Run after 013, in the Supabase SQL editor.
--
-- Privacy model:
--   * A trainer owns cohorts. A student joins with a random code and an explicit consent tick.
--   * Nobody reads cohort_members except the student's own row. Trainers never query attempts.
--   * The only way a trainer sees progress is cohort_domain_stats(): per member and domain, counts only
--     (attempts, correct) for consenting, current members, for the cohort's exam, within the last p_days.
--     No question ids, answers, emails or user ids leave it. Policies on attempts are not touched.
--   * Joining and leaving go through security definer functions, so the tables have no insert/update
--     policy for students. The functions run as the table owner, which bypasses RLS in Supabase.
-- Rollback: supabase/checks/014_cohorts_rollback.sql

begin;

create table public.cohorts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  exam text not null check (exam ~ '^[a-z0-9]{2,12}$'),
  -- 12 hex characters from a random UUID: 48 bits, not derivable from the id.
  join_code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  created_at timestamptz not null default now(),
  archived_at timestamptz
);
create index cohorts_owner_idx on public.cohorts (owner_id, created_at desc);

create table public.cohort_members (
  cohort_id uuid not null references public.cohorts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  consented_at timestamptz,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (cohort_id, user_id)
);
create index cohort_members_user_idx on public.cohort_members (user_id);

alter table public.cohorts enable row level security;
alter table public.cohort_members enable row level security;
alter table public.cohorts force row level security;
alter table public.cohort_members force row level security;

drop policy if exists cohorts_select_own on public.cohorts;
drop policy if exists cohorts_insert_own on public.cohorts;
drop policy if exists cohorts_update_own on public.cohorts;
create policy cohorts_select_own on public.cohorts
  for select to authenticated using (auth.uid() = owner_id);
create policy cohorts_insert_own on public.cohorts
  for insert to authenticated with check (auth.uid() = owner_id);
create policy cohorts_update_own on public.cohorts
  for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

-- A student reads only their own membership row. No insert, update or delete policy: see the functions below.
drop policy if exists cohort_members_select_own on public.cohort_members;
create policy cohort_members_select_own on public.cohort_members
  for select to authenticated using (auth.uid() = user_id);

revoke all on table public.cohorts from anon, public;
revoke all on table public.cohort_members from anon, public;
-- Clear default table privileges before granting specific columns.
revoke all on table public.cohorts, public.cohort_members from authenticated;
-- Column grants: a trainer sets name and exam on create, and can rename or archive, but cannot change
-- the owner, the code or the dates.
grant select on table public.cohorts to authenticated;
grant insert (owner_id, name, exam) on table public.cohorts to authenticated;
grant update (name, archived_at) on table public.cohorts to authenticated;
grant select on table public.cohort_members to authenticated;

-- What a student sees before joining: the cohort name and exam for an active code. Signed-in only.
create or replace function public.cohort_preview(p_code text)
returns table (name text, exam text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  return query
    select c.name, c.exam from public.cohorts c
    where c.join_code = pg_catalog.lower(pg_catalog.btrim(p_code)) and c.archived_at is null;
end;
$$;

-- Join with consent. Consent is required and recorded; leaving and rejoining asks for it again.
create or replace function public.join_cohort(p_code text, p_display_name text, p_consent boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  target uuid;
  clean text := pg_catalog.btrim(coalesce(p_display_name, ''));
  changed integer;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if p_consent is distinct from true then raise exception 'consent required'; end if;
  if pg_catalog.char_length(clean) < 1 or pg_catalog.char_length(clean) > 40 then raise exception 'name must be 1 to 40 characters'; end if;
  select c.id into target from public.cohorts c
    where c.join_code = pg_catalog.lower(pg_catalog.btrim(p_code)) and c.archived_at is null;
  if target is null then raise exception 'unknown code'; end if;
  insert into public.cohort_members (cohort_id, user_id, display_name, consented_at)
    values (target, auth.uid(), clean, pg_catalog.now())
    on conflict (cohort_id, user_id) do update
      set display_name = excluded.display_name, consented_at = excluded.consented_at,
          joined_at = excluded.joined_at, left_at = null
      where public.cohort_members.left_at is not null;
  get diagnostics changed = row_count;
  return case when changed = 1 then 'joined' else 'already' end;
end;
$$;

create or replace function public.leave_cohort(p_cohort_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  update public.cohort_members set left_at = pg_catalog.now()
    where cohort_id = p_cohort_id and user_id = auth.uid() and left_at is null;
end;
$$;

-- The caller's own current cohorts, for the Account page.
create or replace function public.my_cohorts()
returns table (cohort_id uuid, name text, exam text, joined_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.name, c.exam, m.joined_at
  from public.cohort_members m join public.cohorts c on c.id = m.cohort_id
  where m.user_id = auth.uid() and m.left_at is null and m.consented_at is not null;
$$;

-- The only door from attempts to a trainer. Owner of the cohort only. Counts only: no question ids,
-- answers, emails or user ids. member_no is a per-cohort number so two students with the same display
-- name stay apart. A member with no attempts comes back once with domain null. Skipped questions are not
-- answers and are not counted.
create or replace function public.cohort_domain_stats(p_cohort_id uuid, p_days integer default 14)
returns table (member_no integer, display_name text, domain integer, attempts bigint, correct bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  days integer := least(greatest(coalesce(p_days, 14), 1), 365);
  cohort_exam text;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  select c.exam into cohort_exam from public.cohorts c where c.id = p_cohort_id and c.owner_id = auth.uid();
  if cohort_exam is null then raise exception 'not your cohort' using errcode = '42501'; end if;
  return query
    with members as (
      select m.user_id, m.display_name,
             pg_catalog.dense_rank() over (order by m.joined_at, m.user_id)::integer as no
      from public.cohort_members m
      where m.cohort_id = p_cohort_id and m.consented_at is not null and m.left_at is null
    ), counts as (
      select a.user_id, a.domain, pg_catalog.count(*) as n, pg_catalog.count(*) filter (where a.correct) as ok
      from public.attempts a
      where a.exam = cohort_exam and a.skipped = false and a.domain is not null
        and a.answered_at >= pg_catalog.now() - pg_catalog.make_interval(days => days)
        and a.user_id in (select user_id from members)
      group by a.user_id, a.domain
    )
    select mb.no, mb.display_name, c.domain, coalesce(c.n, 0), coalesce(c.ok, 0)
    from members mb left join counts c on c.user_id = mb.user_id
    order by mb.no, c.domain;
end;
$$;

revoke all on function public.cohort_preview(text) from public, anon;
revoke all on function public.join_cohort(text, text, boolean) from public, anon;
revoke all on function public.leave_cohort(uuid) from public, anon;
revoke all on function public.my_cohorts() from public, anon;
revoke all on function public.cohort_domain_stats(uuid, integer) from public, anon;
grant execute on function public.cohort_preview(text) to authenticated;
grant execute on function public.join_cohort(text, text, boolean) to authenticated;
grant execute on function public.leave_cohort(uuid) to authenticated;
grant execute on function public.my_cohorts() to authenticated;
grant execute on function public.cohort_domain_stats(uuid, integer) to authenticated;

notify pgrst, 'reload schema';
commit;
