-- Trainer tracker snapshots. Run after 014, in the Supabase SQL editor.
--
-- A trainer saves a snapshot of their cohort (for example at the end of week one) and later compares it
-- with the answers given since. The database works the snapshot out itself, from the same 14 days and
-- rules as the tracker, so the browser cannot store anything else in it. A snapshot holds group figures
-- per domain only: how many students had at least 20 answers, and, when that is 3 or more, their average
-- and how many were below the threshold. Fewer than 3 would let a trainer read one student's score
-- after that student left, so those figures are not stored. No names, member numbers, user ids or answers.
-- Only the cohort's owner can save, read or delete its snapshots.
-- Rollback: drop function public.save_cohort_snapshot(uuid, integer);
--           drop function public.cohort_snapshot_since(uuid);
--           drop table public.cohort_snapshots;

begin;

create table public.cohort_snapshots (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts (id) on delete cascade,
  taken_at timestamptz not null default now(),
  threshold integer not null check (threshold in (60, 65, 70)),
  min_attempts integer not null check (min_attempts between 1 and 1000),
  -- [{ "domain": 1, "counted": 4, "avg": 58, "below": 3 }, ...]; avg and below are null when counted < 3.
  domains jsonb not null check (pg_catalog.jsonb_typeof(domains) = 'array')
);
create index cohort_snapshots_cohort_idx on public.cohort_snapshots (cohort_id, taken_at desc);

alter table public.cohort_snapshots enable row level security;
alter table public.cohort_snapshots force row level security;

drop policy if exists cohort_snapshots_select_own on public.cohort_snapshots;
drop policy if exists cohort_snapshots_delete_own on public.cohort_snapshots;
create policy cohort_snapshots_select_own on public.cohort_snapshots for select to authenticated
  using (exists (select 1 from public.cohorts c where c.id = cohort_id and c.owner_id = auth.uid()));
create policy cohort_snapshots_delete_own on public.cohort_snapshots for delete to authenticated
  using (exists (select 1 from public.cohorts c where c.id = cohort_id and c.owner_id = auth.uid()));

-- No insert or update for browsers: snapshots are written only by save_cohort_snapshot().
revoke all on table public.cohort_snapshots from anon, public, authenticated;
grant select, delete on table public.cohort_snapshots to authenticated;

-- Save a snapshot of the last 14 days, worked out here. Owner of the cohort only.
create or replace function public.save_cohort_snapshot(p_cohort_id uuid, p_threshold integer)
returns public.cohort_snapshots
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  min_n constant integer := 20;
  min_group constant integer := 3;
  cohort_exam text;
  at timestamptz := pg_catalog.now();
  result public.cohort_snapshots;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if p_threshold is null or p_threshold not in (60, 65, 70) then raise exception 'bad threshold'; end if;
  select c.exam into cohort_exam from public.cohorts c where c.id = p_cohort_id and c.owner_id = auth.uid();
  if cohort_exam is null then raise exception 'not your cohort' using errcode = '42501'; end if;
  insert into public.cohort_snapshots (cohort_id, taken_at, threshold, min_attempts, domains)
  select p_cohort_id, at, p_threshold, min_n, coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'domain', d.domain,
           'counted', d.counted,
           'avg', case when d.counted >= min_group then d.avg end,
           'below', case when d.counted >= min_group then d.below end) order by d.domain), '[]'::jsonb)
  from (
    select s.domain, pg_catalog.count(*)::integer as counted,
           pg_catalog.round(pg_catalog.avg(s.pct))::integer as avg,
           (pg_catalog.count(*) filter (where s.pct < p_threshold))::integer as below
    from (
      select a.user_id, a.domain, pg_catalog.round(100.0 * pg_catalog.count(*) filter (where a.correct) / pg_catalog.count(*)) as pct
      from public.attempts a
      join public.cohort_members m on m.user_id = a.user_id and m.cohort_id = p_cohort_id
        and m.consented_at is not null and m.left_at is null
      where a.exam = cohort_exam and a.skipped = false and a.domain is not null
        and a.answered_at >= at - interval '14 days' and a.answered_at < at
      group by a.user_id, a.domain
      having pg_catalog.count(*) >= min_n
    ) s
    group by s.domain
  ) d
  returning * into result;
  return result;
end;
$$;

-- The "since then" side of a snapshot: the same group figures, worked out here with the snapshot's own
-- threshold and minimum, from answers given after the snapshot (and within the last 14 days, the window
-- students agreed to). Group figures only, with the same fewer-than-3 rule; owner of the cohort only.
create or replace function public.cohort_snapshot_since(p_snapshot_id uuid)
returns table (domain integer, counted integer, avg integer, below integer, since timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  min_group constant integer := 3;
  snap public.cohort_snapshots;
  cohort_exam text;
  from_at timestamptz;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  select s.* into snap from public.cohort_snapshots s
    join public.cohorts c on c.id = s.cohort_id and c.owner_id = auth.uid()
    where s.id = p_snapshot_id;
  if snap.id is null then raise exception 'not your cohort' using errcode = '42501'; end if;
  select c.exam into cohort_exam from public.cohorts c where c.id = snap.cohort_id;
  from_at := greatest(snap.taken_at, pg_catalog.now() - interval '14 days');
  return query
    select d.domain, d.counted,
           case when d.counted >= min_group then d.avg end,
           case when d.counted >= min_group then d.below end,
           from_at
    from (
      select s.domain, pg_catalog.count(*)::integer as counted,
             pg_catalog.round(pg_catalog.avg(s.pct))::integer as avg,
             (pg_catalog.count(*) filter (where s.pct < snap.threshold))::integer as below
      from (
        select a.user_id, a.domain, pg_catalog.round(100.0 * pg_catalog.count(*) filter (where a.correct) / pg_catalog.count(*)) as pct
        from public.attempts a
        join public.cohort_members m on m.user_id = a.user_id and m.cohort_id = snap.cohort_id
          and m.consented_at is not null and m.left_at is null
        where a.exam = cohort_exam and a.skipped = false and a.domain is not null
          and a.answered_at >= from_at
        group by a.user_id, a.domain
        having pg_catalog.count(*) >= snap.min_attempts
      ) s
      group by s.domain
    ) d
    order by d.domain;
end;
$$;

revoke all on function public.save_cohort_snapshot(uuid, integer) from public, anon;
revoke all on function public.cohort_snapshot_since(uuid) from public, anon;
grant execute on function public.save_cohort_snapshot(uuid, integer) to authenticated;
grant execute on function public.cohort_snapshot_since(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
