-- Isolated local database only, after 020. Run with ON_ERROR_STOP.
begin;
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000201', 'paid@verify.invalid'),
  ('00000000-0000-4000-8000-000000000202', 'free@verify.invalid'),
  ('00000000-0000-4000-8000-000000000203', 'expired@verify.invalid'),
  ('00000000-0000-4000-8000-000000000204', 'other@verify.invalid');
insert into public.entitlements (user_id, exam, expires_at, source) values
  ('00000000-0000-4000-8000-000000000201', 'cism', now() + interval '1 day', 'verify'),
  ('00000000-0000-4000-8000-000000000203', 'cism', now() - interval '1 minute', 'verify'),
  ('00000000-0000-4000-8000-000000000204', 'cissp', now() + interval '1 day', 'verify');
set local role service_role;
insert into public.lessons (exam, id, body) values ('cism', 'fixture', '{"title":"T"}');
reset role;
set local role anon;
do $$ begin
  begin perform 1 from public.lessons; raise exception 'anon reads the table';
  exception when insufficient_privilege then null; end;
  begin perform public.get_lesson('cism', 'fixture'); raise exception 'anon calls the function';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role authenticated;
do $$ declare who text; begin
  begin perform 1 from public.lessons; raise exception 'member reads the table';
  exception when insufficient_privilege then null; end;
  foreach who in array array['202', '203', '204'] loop
    perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000' || who, true);
    begin perform public.get_lesson('cism', 'fixture'); raise exception 'no pass, but got the lesson: %', who;
    exception when raise_exception then if sqlerrm <> 'pass_required' then raise; end if; end;
  end loop;
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000201', true);
  if public.get_lesson('cism', 'fixture') ->> 'title' is distinct from 'T' then raise exception 'pass holder gets nothing'; end if;
  if public.get_lesson('cism', 'missing') is not null then raise exception 'missing lesson'; end if;
  begin perform public.get_lesson('cissp', 'fixture'); raise exception 'pass for another exam';
  exception when raise_exception then if sqlerrm <> 'pass_required' then raise; end if; end;
end $$;
rollback;
