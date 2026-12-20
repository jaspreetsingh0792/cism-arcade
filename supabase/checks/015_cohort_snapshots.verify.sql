-- ISOLATED TEST DATABASE ONLY. Pipe after supabase-standin.sql, 014 and 015 (see supabase-standin.sql).
\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('20000000-0000-4000-8000-000000000001'), ('20000000-0000-4000-8000-000000000002');
set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000001"}';
insert into public.cohorts(owner_id,name,exam) values (auth.uid(),'Mine','cism');
insert into public.cohort_snapshots(cohort_id,data)
  select id, '{"threshold":65,"minAttempts":20,"total":0,"domains":[]}' from public.cohorts where name='Mine';
do $$ begin
  if (select count(*) from public.cohort_snapshots) <> 1 then raise exception 'owner cannot read own snapshot'; end if;
  perform set_config('test.cohort', (select id::text from public.cohorts where name='Mine'), true);
end $$;
-- Another trainer: no read, no insert, no delete on someone else's cohort.
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000002"}';
do $$ begin
  if (select count(*) from public.cohort_snapshots) <> 0 then raise exception 'other trainer reads snapshot'; end if;
  begin
    insert into public.cohort_snapshots(cohort_id,data) values (current_setting('test.cohort')::uuid, '{"domains":[]}');
    raise exception 'other trainer inserted snapshot';
  exception when insufficient_privilege then null; end;
  delete from public.cohort_snapshots;
end $$;
-- Owner: cannot set taken_at or id, cannot update, bad shapes refused, snapshot still there.
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000001"}';
do $$ begin
  if (select count(*) from public.cohort_snapshots) <> 1 then raise exception 'other trainer deleted snapshot'; end if;
  if has_column_privilege('authenticated','public.cohort_snapshots','taken_at','INSERT')
     or has_table_privilege('authenticated','public.cohort_snapshots','UPDATE') then raise exception 'too many privileges'; end if;
  begin
    insert into public.cohort_snapshots(cohort_id,data) values (current_setting('test.cohort')::uuid, '[]');
    raise exception 'non-object snapshot accepted';
  exception when check_violation then null; end;
end $$;
reset role;
do $$ begin
  if has_table_privilege('anon','public.cohort_snapshots','SELECT') then raise exception 'anon can read'; end if;
end $$;
rollback;
\echo 015 verify OK
