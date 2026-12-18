-- LOCAL ONLY – never run in production
-- psql -v cohort_id=<empty local CISSP cohort UUID> -f supabase/checks/014_cohorts_seed.local.sql
\set ON_ERROR_STOP on
begin;
select set_config('test.cohort', :'cohort_id', true);
do $$
declare
  target uuid := current_setting('test.cohort')::uuid;
  student uuid;
  names text[] := array['Ari','Bea','Cam','Devi','Eli','Fay','Gus','Hana','Ivo','Jin'];
begin
  if not exists(select from public.cohorts where id=target and exam='cissp' and archived_at is null)
     or exists(select from public.cohort_members where cohort_id=target)
    then raise exception 'Choose an empty local CISSP cohort'; end if;
  for i in 1..10 loop
    student := gen_random_uuid();
    insert into auth.users(id) values(student);
    insert into public.cohort_members(cohort_id,user_id,display_name,consented_at)
      values(target,student,names[i],now());
    insert into public.attempts(id,user_id,question_id,bank,correct,answered_at,mode,domain,exam)
      select gen_random_uuid(),student,concat('local-',d,'-',n),'local',
        n <= case when d=5 then 6+i else 11+(i+3*d)%9 end,
        now()-n*interval '12 hours','practice',d,'cissp'
      from generate_series(1,8) d, generate_series(1,20) n
      where d=5 or (i+d)%7<>0 or n<=3;
  end loop;
end $$;
commit;
