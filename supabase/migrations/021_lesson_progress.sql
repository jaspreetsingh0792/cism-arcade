-- Each learner's place in the lessons, so it is the same on every device. No lesson text here.
begin;

create table if not exists public.lesson_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  exam text not null check (exam ~ '^[a-z0-9]{2,20}$'),
  lesson text not null check (lesson ~ '^[a-z0-9-]{1,80}$'),
  step smallint not null default 0 check (step between 0 and 99),
  done boolean not null default false,
  known smallint check (known between 0 and 99),
  total smallint check (total between 0 and 99),
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (user_id, exam, lesson)
);
alter table public.lesson_progress enable row level security;
alter table public.lesson_progress force row level security;

drop policy if exists lesson_progress_own on public.lesson_progress;
create policy lesson_progress_own on public.lesson_progress
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

revoke all on public.lesson_progress from public, anon, authenticated;
grant select, insert, update, delete on public.lesson_progress to authenticated;

-- The newest place wins, whichever device sends it first, and a finished lesson stays finished.
-- Runs as the caller: row-level security refuses rows for anyone else.
create or replace function public.save_lesson_progress(p_user uuid, p_rows jsonb)
returns void
language sql security invoker
set search_path = ''
as $$
  insert into public.lesson_progress as t (user_id, exam, lesson, step, done, known, total, updated_at)
  select p_user, r.exam, r.lesson, r.step, r.done, r.known, r.total,
    least(pg_catalog.to_timestamp(r.at / 1000.0), pg_catalog.now())
  from pg_catalog.jsonb_to_recordset(p_rows) as r(exam text, lesson text, step smallint, done boolean, known smallint, total smallint, at bigint)
  on conflict (user_id, exam, lesson) do update set
    step = case when excluded.updated_at >= t.updated_at then excluded.step else t.step end,
    done = t.done or excluded.done,
    known = case when excluded.known is not null and (t.known is null or excluded.updated_at >= t.updated_at) then excluded.known else t.known end,
    total = case when excluded.known is not null and (t.known is null or excluded.updated_at >= t.updated_at) then excluded.total else t.total end,
    updated_at = greatest(t.updated_at, excluded.updated_at);
$$;

revoke all on function public.save_lesson_progress(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_lesson_progress(uuid, jsonb) to authenticated;
commit;
