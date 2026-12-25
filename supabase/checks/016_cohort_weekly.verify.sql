-- ISOLATED TEST DATABASE ONLY. A minimal attempts table stands in for the real one; pipe after
-- supabase-standin.sql, 014, 015 and 016 (see supabase-standin.sql for the container command).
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

do $$ declare i integer; begin
  for i in 2..5 loop
    perform set_config('request.jwt.claims', format('{"sub":"20000000-0000-4000-8000-00000000000%s"}', i), true);
    perform public.join_cohort(current_setting('test.code'), 'S'||i, true);
  end loop;
end $$;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000001"}';
do $$ declare c uuid := current_setting('test.cohort'); d integer; begin
  if public.cohort_weekly(c) is not null then raise exception 'legacy consent'; end if;
  foreach d in array array[1,7,15,365,null] loop
    begin
      perform public.cohort_domain_stats(c,d);
      raise exception 'window allowed';
    exception when raise_exception then
      if sqlerrm <> 'only the 14-day window is available' then raise; end if;
    end;
  end loop;
  perform public.cohort_domain_stats(c,14);
  for i in 2..5 loop
    perform set_config('request.jwt.claims', format('{"sub":"20000000-0000-4000-8000-00000000000%s"}', i), true);
    perform public.join_cohort_weekly(current_setting('test.code'), 'S'||i, true);
    begin
      perform public.cohort_weekly(c);
      raise exception 'student could see weekly results';
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
reset role;
-- Student 5 has 19 prior and 21 recent answers. A new answer cannot promote 19 to 20.
-- Domain 2 has only two pairs. Exactly seven days ago belongs to the recent window.
insert into public.attempts(user_id, correct, answered_at, domain, exam)
select ('20000000-0000-4000-8000-00000000000'||u)::uuid,
  n <= (case when w=14 then 10 else 15 end), now()-w*interval '1 day', d, 'cism'
from generate_series(2,5) u, generate_series(1,2) d, unnest(array[7,14]) w,
  lateral generate_series(1,case when u=5 then (case when w=14 then 19 else 21 end) else 20 end) n
where d=1 or u<=3;
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000001"}';
do $$ declare result jsonb; begin
  result := public.cohort_weekly(current_setting('test.cohort')::uuid);
  if result is distinct from '{"total":4,"active":4,"paused":null,"domains":[{"domain":1,"before":3,"after":4,"paired":3,"from":50,"to":75}]}'::jsonb
    then raise exception 'weekly mismatch %',result; end if;
end $$;
rollback;
\echo 016 verify OK
