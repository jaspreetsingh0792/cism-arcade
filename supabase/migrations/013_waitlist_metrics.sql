begin;
create table public.waitlist_daily (
  day date primary key,
  clicks bigint not null default 0
);
alter table public.waitlist_daily enable row level security;
revoke all on public.waitlist_daily from public, anon, authenticated;
insert into public.waitlist_daily(day) values ((now() at time zone 'UTC')::date);

-- No caller-supplied count, date, identity or exam. Clicks are unverified analytics.
create function public.count_waitlist_click() returns void
language sql security definer set search_path = '' as $$
  insert into public.waitlist_daily(day, clicks) values ((now() at time zone 'UTC')::date, 1)
  on conflict (day) do update set clicks = public.waitlist_daily.clicks + 1;
$$;
revoke all on function public.count_waitlist_click() from public;
grant execute on function public.count_waitlist_click() to anon, authenticated;

-- Only the digest of the private factory's random 256-bit reporting token is stored.
create function public.waitlist_summary(report_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  stop_day date := (now() at time zone 'UTC')::date;
  start_day date := stop_day - 7;
begin
  if encode(sha256(convert_to(report_token,'UTF8')), 'hex') is distinct from 'edf591ead7068bfbb1f3e159b7f6b382c657ddb8891ab6c82e9030a137ddf68e' then
    raise insufficient_privilege;
  end if;
  return jsonb_build_object(
    'start', start_day, 'end', stop_day - 1,
    'tracking_since', (select min(day) from public.waitlist_daily),
    'clicks', (select coalesce(sum(clicks),0) from public.waitlist_daily where day >= start_day and day < stop_day),
    'registrations', count(*) filter (where recent),
    'accounts', count(distinct user_id) filter (where recent),
    'total_accounts', count(distinct user_id), 'total_registrations', count(*)
  ) from (select user_id, (created_at at time zone 'UTC')::date between start_day and stop_day - 1 as recent
          from public.pass_waitlist) w;
end;
$$;
revoke all on function public.waitlist_summary(text) from public, authenticated, anon;
grant execute on function public.waitlist_summary(text) to anon;
notify pgrst, 'reload schema';
commit;
