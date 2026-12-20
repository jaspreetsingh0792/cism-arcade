-- Trainer tracker snapshots. Run after 014, in the Supabase SQL editor.
--
-- A trainer saves a snapshot of their cohort (for example at the end of week one) and later compares it
-- with the answers given since. A snapshot holds group figures per domain only: how many students had
-- enough answers, their average and how many were below the threshold. No names, member numbers, user ids
-- or answers. Only the cohort's owner can save, read or delete its snapshots.
-- Rollback: drop table public.cohort_snapshots;

begin;

create table public.cohort_snapshots (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts (id) on delete cascade,
  taken_at timestamptz not null default now(),
  data jsonb not null check (
    pg_catalog.jsonb_typeof(data) = 'object'
    and pg_catalog.jsonb_typeof(data -> 'domains') = 'array'
    and pg_catalog.octet_length(data::text) <= 4000
  )
);
create index cohort_snapshots_cohort_idx on public.cohort_snapshots (cohort_id, taken_at desc);

alter table public.cohort_snapshots enable row level security;
alter table public.cohort_snapshots force row level security;

drop policy if exists cohort_snapshots_select_own on public.cohort_snapshots;
drop policy if exists cohort_snapshots_insert_own on public.cohort_snapshots;
drop policy if exists cohort_snapshots_delete_own on public.cohort_snapshots;
create policy cohort_snapshots_select_own on public.cohort_snapshots for select to authenticated
  using (exists (select 1 from public.cohorts c where c.id = cohort_id and c.owner_id = auth.uid()));
create policy cohort_snapshots_insert_own on public.cohort_snapshots for insert to authenticated
  with check (exists (select 1 from public.cohorts c where c.id = cohort_id and c.owner_id = auth.uid()));
create policy cohort_snapshots_delete_own on public.cohort_snapshots for delete to authenticated
  using (exists (select 1 from public.cohorts c where c.id = cohort_id and c.owner_id = auth.uid()));

revoke all on table public.cohort_snapshots from anon, public, authenticated;
grant select, delete on table public.cohort_snapshots to authenticated;
grant insert (cohort_id, data) on table public.cohort_snapshots to authenticated;

notify pgrst, 'reload schema';
commit;
