-- Real exam results that learners choose to share, used to check the private study model.
-- Written only by the study-areas Edge Function (private repository) with the service role.
begin;

create table if not exists public.exam_results (
  user_id uuid not null references auth.users (id) on delete cascade,
  exam text not null check (exam ~ '^[a-z0-9]{2,20}$'),
  exam_date date not null,
  passed boolean not null,
  consented_at timestamptz not null,
  -- The model's own estimate from answers before the exam day; null when there were too few.
  estimate real check (estimate between 0 and 1),
  answers integer not null default 0 check (answers >= 0),
  model text not null,
  primary key (user_id, exam, exam_date)
);
alter table public.exam_results enable row level security;
alter table public.exam_results force row level security;

drop policy if exists exam_results_select_own on public.exam_results;
create policy exam_results_select_own on public.exam_results for select to authenticated using (auth.uid() = user_id);
drop policy if exists exam_results_delete_own on public.exam_results;
create policy exam_results_delete_own on public.exam_results for delete to authenticated using (auth.uid() = user_id);

revoke all on public.exam_results from public, anon, authenticated;
-- The estimate is unproven, so the app can't read it; people can ask for it by email (privacy page).
grant select (user_id, exam, exam_date, passed, consented_at), delete on public.exam_results to authenticated;
grant select, insert, update, delete on public.exam_results to service_role;
-- What the function reads.
grant select on public.attempts, public.entitlements to service_role;
commit;
