-- ISOLATED TEST DATABASE ONLY. NEVER RUN AGAINST PRODUCTION.
-- Behaviour checks for 011 + 012 on a throwaway local Supabase (`npx supabase start`, then
-- run 001…012 and this file with psql against the local database URL it prints).
-- Everything runs in one transaction that is rolled back at the end, but it still inserts test users
-- into auth.users while it runs, which is why it must never touch a real project.
-- Any failed check raises an exception and stops the script. Success prints 'exam pass checks passed'.

begin;

-- Two test accounts.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'a@verify.invalid'),
  ('00000000-0000-4000-8000-00000000000b', 'b@verify.invalid');

-- Owner-side inserts (what service_role or a webhook would do).
insert into public.entitlements (user_id, exam, expires_at) values
  ('00000000-0000-4000-8000-00000000000a', 'cism', now() + interval '6 months'),
  ('00000000-0000-4000-8000-00000000000a', 'cissp', now() - interval '1 day'),
  ('00000000-0000-4000-8000-00000000000b', 'all', now() + interval '6 months');

-- Constraint checks: unsupported ids, 'all' only for entitlements, null.
do $$
begin
  begin
    insert into public.entitlements (user_id, exam, expires_at) values ('00000000-0000-4000-8000-00000000000a', 'cismx', now());
    raise exception 'FAIL: unsupported entitlement exam accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.pass_waitlist (user_id, exam) values ('00000000-0000-4000-8000-00000000000a', 'all');
    raise exception 'FAIL: waitlist accepted all';
  exception when check_violation then null;
  end;
  begin
    insert into public.pass_waitlist (user_id, exam) values ('00000000-0000-4000-8000-00000000000a', null);
    raise exception 'FAIL: waitlist accepted null';
  exception when not_null_violation then null;
  end;
end $$;

-- Anonymous callers: no table access, no function access.
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
begin
  begin perform 1 from public.entitlements; raise exception 'FAIL: anon read entitlements';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.pass_waitlist; raise exception 'FAIL: anon read pass_waitlist';
  exception when insufficient_privilege then null; end;
  begin perform public.my_entitlements(); raise exception 'FAIL: anon ran my_entitlements';
  exception when insufficient_privilege then null; end;
  begin perform public.join_pass_waitlist('cism'); raise exception 'FAIL: anon ran join_pass_waitlist';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Signed in as A.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
do $$
declare
  n integer;
  result text;
begin
  -- No direct table access, read or write.
  begin perform 1 from public.entitlements; raise exception 'FAIL: authenticated read entitlements';
  exception when insufficient_privilege then null; end;
  begin insert into public.entitlements (user_id, exam, expires_at) values (auth.uid(), 'cism', now() + interval '1 year');
    raise exception 'FAIL: authenticated wrote entitlements';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.pass_waitlist; raise exception 'FAIL: authenticated read pass_waitlist';
  exception when insufficient_privilege then null; end;

  -- Own active passes only: A's cism (cissp has expired; B's 'all' is not A's).
  select count(*) into n from public.my_entitlements();
  if n <> 1 then raise exception 'FAIL: expected 1 active pass for A, got %', n; end if;
  select count(*) into n from public.my_entitlements() where exam = 'cism';
  if n <> 1 then raise exception 'FAIL: A should see cism'; end if;

  -- Waitlist: joined, then already; bad input rejected.
  result := public.join_pass_waitlist('cism');
  if result <> 'joined' then raise exception 'FAIL: first join returned %', result; end if;
  result := public.join_pass_waitlist('cism');
  if result <> 'already' then raise exception 'FAIL: second join returned %', result; end if;
  begin perform public.join_pass_waitlist('all'); raise exception 'FAIL: join accepted all';
  exception when raise_exception then null; end;
  begin perform public.join_pass_waitlist(null); raise exception 'FAIL: join accepted null';
  exception when raise_exception then null; end;
  begin perform public.join_pass_waitlist('CISM'); raise exception 'FAIL: join accepted CISM';
  exception when raise_exception then null; end;
  begin perform public.join_pass_waitlist('cism; drop table x'); raise exception 'FAIL: join accepted junk';
  exception when raise_exception then null; end;
  -- Throttle: 30 calls an hour per account (invalid calls roll back their count, so only 2 so far).
  for i in 1..28 loop perform public.join_pass_waitlist('cissp'); end loop;
  begin perform public.join_pass_waitlist('cissp'); raise exception 'FAIL: 31st call in an hour was allowed';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'rate_limited' then raise; end if;
  end;
  -- No direct access to the counter.
  begin perform 1 from public.pass_waitlist_hits; raise exception 'FAIL: authenticated read pass_waitlist_hits';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Signed in as B: B's 'all' pass is visible; A's waitlist row does not make B "already" listed.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
do $$
declare
  n integer;
begin
  select count(*) into n from public.my_entitlements() where exam = 'all';
  if n <> 1 then raise exception 'FAIL: B should see its all pass'; end if;
  select count(*) into n from public.my_entitlements() where exam = 'cism';
  if n <> 0 then raise exception 'FAIL: B sees A''s pass'; end if;
  if public.join_pass_waitlist('cism') <> 'joined' then raise exception 'FAIL: B join leaked A''s row'; end if;
end $$;
reset role;

-- Function settings: empty search_path, security definer, and who may execute.
do $$
declare
  bad integer;
begin
  select count(*) into bad from pg_proc p join pg_namespace s on s.oid = p.pronamespace
  where s.nspname = 'public' and p.proname in ('my_entitlements', 'join_pass_waitlist')
    and (not p.prosecdef or not ('search_path=""' = any (p.proconfig)));
  if bad <> 0 then raise exception 'FAIL: % function(s) without security definer + empty search_path', bad; end if;
  if has_function_privilege('anon', 'public.my_entitlements()', 'execute') then raise exception 'FAIL: anon can execute my_entitlements'; end if;
  if has_function_privilege('anon', 'public.join_pass_waitlist(text)', 'execute') then raise exception 'FAIL: anon can execute join_pass_waitlist'; end if;
  if not has_function_privilege('authenticated', 'public.join_pass_waitlist(text)', 'execute') then raise exception 'FAIL: authenticated cannot join'; end if;
end $$;

-- Account deletion still cascades.
delete from auth.users where id = '00000000-0000-4000-8000-00000000000a';
do $$
begin
  if exists (select 1 from public.entitlements where user_id = '00000000-0000-4000-8000-00000000000a')
     or exists (select 1 from public.pass_waitlist where user_id = '00000000-0000-4000-8000-00000000000a') then
    raise exception 'FAIL: rows survived account deletion';
  end if;
end $$;

select 'exam pass checks passed' as result;
rollback;
