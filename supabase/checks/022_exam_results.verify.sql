-- Run after 022 on a test database. Changes nothing: everything is rolled back.
begin;
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'a1@verify.test'), ('00000000-0000-4000-8000-0000000000b2', 'b2@verify.test');
set local role service_role;
insert into public.exam_results (user_id, exam, exam_date, passed, consented_at, estimate, answers, model) values
  ('00000000-0000-4000-8000-0000000000a1', 'cism', '2026-12-01', true, now(), 0.7, 90, 't'),
  ('00000000-0000-4000-8000-0000000000b2', 'cism', '2026-12-01', false, now(), null, 3, 't');
select 1 from public.attempts, public.entitlements limit 1;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true),
       set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a1', true);
do $$
declare n integer;
begin
  if (select count(*) from (select exam, exam_date, passed from public.exam_results) r) <> 1 then raise exception 'must see own rows only'; end if;
  begin perform estimate from public.exam_results; raise exception 'estimate is readable';
  exception when insufficient_privilege then null; end;
  begin insert into public.exam_results (user_id, exam, exam_date, passed, consented_at, model) values ('00000000-0000-4000-8000-0000000000a1', 'cisa', '2026-12-01', true, now(), 't'); raise exception 'browser could insert';
  exception when insufficient_privilege then null; end;
  begin update public.exam_results set passed = false; raise exception 'browser could update';
  exception when insufficient_privilege then null; end;
  delete from public.exam_results where user_id = '00000000-0000-4000-8000-0000000000b2';
  get diagnostics n = row_count; if n <> 0 then raise exception 'deleted someone else''s row'; end if;
  delete from public.exam_results where user_id = '00000000-0000-4000-8000-0000000000a1' and exam = 'cism';
  get diagnostics n = row_count; if n <> 1 then raise exception 'could not delete own row'; end if;
end $$;
set local role anon;
do $$ begin
  perform exam from public.exam_results; raise exception 'a guest could read';
exception when insufficient_privilege then null;
end $$;
select '022 ok' as result;
rollback;
