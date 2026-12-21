-- Disposable Postgres only. Pipe supabase-standin.sql, migration 017, then this file.
-- Stand in for 013's reporting gate, auth timestamps, practice and subscriptions.
begin;
create function public.waitlist_summary(report_token text) returns jsonb language plpgsql as $$
begin
  if report_token is distinct from 'test' then raise insufficient_privilege; end if;
  return '{}'::jsonb;
end;
$$;
alter table auth.users add column created_at timestamptz;
create table public.attempts(user_id uuid, answered_at timestamptz, skipped boolean);
create table public.subscribers(email text, status text, exams text[]);
insert into auth.users values ('00000000-0000-0000-0000-000000000001','QA@example.invalid',now()-interval '3 days');
insert into public.subscribers values ('qa@example.invalid','active','{cism}'),('off@example.invalid','unsubscribed','{cism}');
insert into public.attempts select id, now()-n*interval '1 day', n=3 from auth.users,generate_series(1,3) n;
set local role anon;
do $$ begin
  begin perform public.count_daily_offer('view'); raise exception 'anonymous increment';
  exception when insufficient_privilege then null; end;
  begin perform public.daily_offer_report('wrong'); raise exception 'wrong token';
  exception when insufficient_privilege then null; end;
end $$;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$ declare e text; begin
  begin perform * from public.daily_offer_counts; raise exception 'direct read';
  exception when insufficient_privilege then null; end;
  begin update public.daily_offer_counts set hits=42; raise exception 'direct update';
  exception when insufficient_privilege then null; end;
  begin perform public.daily_offer_report('test'); raise exception 'browser report';
  exception when insufficient_privilege then null; end;
  begin perform public.count_daily_offer('unknown'); raise exception 'arbitrary event';
  exception when invalid_parameter_value then null; end;
  foreach e in array array['view','view','enroll','dismiss','error','return'] loop
    perform public.count_daily_offer(e);
  end loop;
end $$;
set local role anon;
do $$ declare r jsonb := public.daily_offer_report('test'); begin
  if r->'events'->(r->>'today') is distinct from '{"view":2,"dismiss":1,"enroll":1,"error":1,"return":1}'::jsonb
    or not (r @> '{"repeat":1,"learners":1,"answers":2,"signups":1,"enrolled":1,"subscribers":1}'::jsonb)
    or r::text like '%example.invalid%' then raise exception 'unexpected summary %',r; end if;
end $$;
rollback;
\echo 017 verify OK
