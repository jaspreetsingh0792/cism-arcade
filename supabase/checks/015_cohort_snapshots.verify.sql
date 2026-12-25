-- ISOLATED TEST DATABASE ONLY. A minimal attempts table stands in for the real one; pipe after
-- supabase-standin.sql, 014 and 015 (see supabase-standin.sql for the container command).
\set ON_ERROR_STOP on
begin;
create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(), user_id uuid, question_id text, bank text, correct boolean,
  answered_at timestamptz, mode text, domain integer, exam text, skipped boolean not null default false);
insert into auth.users(id) select ('20000000-0000-4000-8000-00000000000'||i)::uuid from generate_series(1,6) i;

set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000001"}';
insert into public.cohorts(owner_id,name,exam) values (auth.uid(),'Mine','cism');
select set_config('test.cohort', id::text, true), set_config('test.code', join_code, true) from public.cohorts where name='Mine';

-- Students 2-4 join; each answers 20 domain-1 questions: 10, 12 and 18 correct (50, 60, 90%).
-- Student 5 joins with 20 domain-2 answers (alone in that domain). Student 6 never joins.
do $$ declare i integer; begin
  for i in 2..5 loop
    perform set_config('request.jwt.claims', format('{"sub":"20000000-0000-4000-8000-00000000000%s"}', i), true);
    perform public.join_cohort(current_setting('test.code'), 'S'||i, true);
  end loop;
end $$;
reset role;
insert into public.attempts(user_id,question_id,bank,correct,answered_at,mode,domain,exam)
select ('20000000-0000-4000-8000-00000000000'||u)::uuid, 'q'||n, 'b',
  n <= case u when 2 then 10 when 3 then 12 when 4 then 18 else 20 end,
  now() - interval '2 days', 'practice', case when u = 5 then 2 else 1 end, 'cism'
from generate_series(2,6) u, generate_series(1,20) n;
-- Too old for the 14-day window, other exam, skipped: none of these may count.
insert into public.attempts(user_id,question_id,bank,correct,answered_at,mode,domain,exam,skipped)
select '20000000-0000-4000-8000-000000000002'::uuid, 'x'||n, 'b', true, now() - interval '20 days', 'practice', 1, 'cism', false from generate_series(1,20) n
union all select '20000000-0000-4000-8000-000000000002', 'y'||n, 'b', true, now() - interval '1 day', 'practice', 1, 'cisa', false from generate_series(1,20) n
union all select '20000000-0000-4000-8000-000000000002', 'z'||n, 'b', true, now() - interval '1 day', 'practice', 1, 'cism', true from generate_series(1,20) n;

set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000001"}';
do $$ declare s public.cohort_snapshots; d1 jsonb; d2 jsonb; begin
  s := public.save_cohort_snapshot(current_setting('test.cohort')::uuid, 65);
  select e into d1 from jsonb_array_elements(s.domains) e where (e->>'domain')::int = 1;
  select e into d2 from jsonb_array_elements(s.domains) e where (e->>'domain')::int = 2;
  if d1 is distinct from '{"domain":1,"counted":3,"avg":67,"below":2}'::jsonb then raise exception 'domain 1 wrong: %', d1; end if;
  if d2 is distinct from '{"domain":2,"counted":1,"avg":null,"below":null}'::jsonb then raise exception 'lone student not hidden: %', d2; end if;
  if s.threshold <> 65 or s.min_attempts <> 20 then raise exception 'rules not stored'; end if;
  if s.domains::text ~ 'S[0-9]|2000' then raise exception 'snapshot holds identifiers'; end if;
  begin perform public.save_cohort_snapshot(current_setting('test.cohort')::uuid, 50); raise exception 'bad threshold accepted';
  exception when raise_exception then if sqlerrm <> 'bad threshold' then raise; end if; end;
  perform set_config('test.taken', s.taken_at::text, true), set_config('test.snap', s.id::text, true);
end $$;
-- Answers after the snapshot count "since"; the snapshot's own answers do not. Students 2-4 each answer
-- 20 more domain-1 questions after it (all correct), student 5 20 more domain-2 (alone: hidden).
reset role;
insert into public.attempts(user_id,question_id,bank,correct,answered_at,mode,domain,exam)
select ('20000000-0000-4000-8000-00000000000'||u)::uuid, 'late'||n, 'b', true,
  current_setting('test.taken')::timestamptz + interval '1 second', 'practice', case when u = 5 then 2 else 1 end, 'cism'
from generate_series(2,5) u, generate_series(1,20) n;
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000001"}';
do $$ declare r record; n integer := 0; begin
  for r in select * from public.cohort_snapshot_since(current_setting('test.snap')::uuid) loop
    n := n + 1;
    if r.domain = 1 and (r.counted, r.avg, r.below) is distinct from (3, 100, 0) then raise exception 'since domain 1 wrong: %', r; end if;
    if r.domain = 2 and (r.counted, r.avg, r.below) is distinct from (1, null::integer, null::integer) then raise exception 'since lone student not hidden: %', r; end if;
  end loop;
  if n <> 2 then raise exception 'since returned % domains', n; end if;
end $$;

-- Another trainer: cannot save, read, query since, or delete.
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000006"}';
do $$ begin
  if (select count(*) from public.cohort_snapshots) <> 0 then raise exception 'other trainer reads snapshot'; end if;
  begin perform public.save_cohort_snapshot(current_setting('test.cohort')::uuid, 65); raise exception 'other trainer saved';
  exception when insufficient_privilege then null; end;
  begin perform * from public.cohort_snapshot_since(current_setting('test.snap')::uuid); raise exception 'other trainer read since';
  exception when insufficient_privilege then null; end;
  begin insert into public.cohort_snapshots(cohort_id,threshold,min_attempts,domains) values (current_setting('test.cohort')::uuid,65,20,'[]'); raise exception 'direct insert allowed';
  exception when insufficient_privilege then null; end;
  delete from public.cohort_snapshots;
end $$;

-- Owner: snapshot still there; no direct insert or update.
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000001"}';
do $$ begin
  if (select count(*) from public.cohort_snapshots) <> 1 then raise exception 'snapshot lost'; end if;
  if has_table_privilege('authenticated','public.cohort_snapshots','INSERT') or has_table_privilege('authenticated','public.cohort_snapshots','UPDATE')
    then raise exception 'browsers can write snapshots'; end if;
end $$;
reset role;
do $$ begin
  if has_table_privilege('anon','public.cohort_snapshots','SELECT') or has_function_privilege('anon','public.save_cohort_snapshot(uuid,integer)','EXECUTE')
    then raise exception 'anon has access'; end if;
end $$;
rollback;
\echo 015 verify OK
