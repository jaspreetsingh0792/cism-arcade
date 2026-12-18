-- LOCAL ONLY. Run with psql -X -v ON_ERROR_STOP=1 after a local reset.
\set ON_ERROR_STOP on
begin;
insert into auth.users(id) select ('10000000-0000-4000-8000-00000000000'||i)::uuid from generate_series(1,3) i;
set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000001"}';
insert into public.cohorts(owner_id,name,exam) values(auth.uid(),'Pilot','cissp');
do $$
declare c public.cohorts;
begin
  select * into c from public.cohorts where name='Pilot';
  if not found or c.join_code !~ '^[0-9a-f]{12}$' or c.join_code = left(replace(c.id::text,'-',''),12)
    then raise exception 'Owner read or independent join code failed'; end if;
  if has_column_privilege('public.cohorts','exam','UPDATE') or has_column_privilege('public.cohorts','join_code','INSERT')
    then raise exception 'Owner can change consent scope or choose code'; end if;
  perform set_config('test.cohort',c.id::text,true), set_config('test.invite',c.join_code,true);
end $$;

set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000002"}';
do $$
declare invite text := current_setting('test.invite');
begin
  if not exists(select from public.cohort_preview(invite) where name='Pilot' and exam='cissp')
    then raise exception 'Student preview failed'; end if;
  begin
    perform public.join_cohort(invite,'Sam',false);
    raise exception 'Joined without consent';
  exception when raise_exception then
    if sqlerrm <> 'consent required' then raise; end if;
  end;
  if public.join_cohort(invite,'Sam',true) is distinct from 'joined' then raise exception 'Consenting join failed'; end if;
end $$;
insert into public.attempts(id,user_id,question_id,bank,correct,answered_at,mode,domain,exam)
select gen_random_uuid(),auth.uid(),'local-'||i,'local',i<=3,
  now() - case when i=6 then interval '15 days' else interval '1 day' end,
  'practice',5,case when i=7 then 'cism' else 'cissp' end from generate_series(1,7) i;

set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000001"}';
do $$
declare result jsonb;
begin
  if exists(select from public.attempts) then raise exception 'Trainer saw student attempts'; end if;
  select jsonb_agg(s) into result from public.cohort_domain_stats(current_setting('test.cohort')::uuid,14) s;
  if result is distinct from '[{"member_no":1,"display_name":"Sam","domain":5,"attempts":5,"correct":3}]'::jsonb
    then raise exception 'Unexpected stats fields, counts, exam or date filter'; end if;
end $$;

set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000003"}';
do $$
begin
  begin
    perform public.cohort_domain_stats(current_setting('test.cohort')::uuid,14);
    raise exception 'Stranger received stats';
  exception when insufficient_privilege then
    if sqlerrm <> 'not your cohort' then raise; end if;
  end;
  if exists(select from public.cohorts) then raise exception 'Stranger saw cohort'; end if;
  if exists(select from public.cohort_members) then raise exception 'Stranger saw membership'; end if;
  if exists(select from public.attempts) then raise exception 'Stranger saw attempts'; end if;
end $$;

set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000002"}';
select public.leave_cohort(current_setting('test.cohort')::uuid);
set local request.jwt.claims = '{"sub":"10000000-0000-4000-8000-000000000001"}';
do $$
begin
  if exists(select from public.cohort_domain_stats(current_setting('test.cohort')::uuid,14))
    then raise exception 'Former member still visible'; end if;
end $$;
rollback;
