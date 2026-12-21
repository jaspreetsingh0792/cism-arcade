-- Apply after 013. Disable by revoking execute on count_daily_offer(text)
-- from authenticated. Keep the table for history. No enrollment or mailing changes.
begin;
create table public.daily_offer_counts (
  day date not null,
  event text not null check (event in ('view','dismiss','enroll','error','return')),
  hits bigint not null check (hits >= 0),
  primary key (day, event)
);
alter table public.daily_offer_counts enable row level security;
alter table public.daily_offer_counts force row level security;
revoke all on public.daily_offer_counts from public, anon, authenticated, service_role;
-- Mark the initial partial day even before the first interaction.
insert into public.daily_offer_counts values ((now() at time zone 'Europe/Amsterdam')::date,'view',0);

-- Browser events are indicative. No caller-supplied date, count, user, exam or answer.
create function public.count_daily_offer(p_event text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise insufficient_privilege; end if;
  if p_event is null or p_event not in ('view','dismiss','enroll','error','return') then
    raise invalid_parameter_value;
  end if;
  insert into public.daily_offer_counts as c (day, event, hits)
  values ((now() at time zone 'Europe/Amsterdam')::date,p_event,1)
  on conflict (day,event) do update set hits = c.hits + 1;
end;
$$;
revoke all on function public.count_daily_offer(text) from public, anon, service_role;
grant execute on function public.count_daily_offer(text) to authenticated;

-- Private factory only. Reuse 013's reporting-token check, which raises on mismatch.
create function public.daily_offer_report(report_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/Amsterdam')::date;
  result jsonb;
begin
  if report_token is null or report_token = '' then raise insufficient_privilege; end if;
  perform public.waitlist_summary(report_token);
  with practice as (
    select user_id, (answered_at at time zone 'Europe/Amsterdam')::date as day
    from public.attempts
    where not skipped and answered_at >= ((today-7)::timestamp at time zone 'Europe/Amsterdam')
      and answered_at < now()
  ), learners as (
    select user_id, count(distinct day) as days from practice where day < today group by user_id
  ), subscribed as (
    select lower(email) as address from public.subscribers where status='active' and cardinality(exams)>0
  ), events as (
    select day, jsonb_object_agg(event, hits) as counts from public.daily_offer_counts
    where day between today-7 and today group by day
  )
  select jsonb_build_object(
    'today', today, 'since', (select min(day) from public.daily_offer_counts),
    'events', (select coalesce(jsonb_object_agg(day, counts),'{}'::jsonb) from events),
    'learners', (select count(*) from learners),
    'repeat', (select count(*) from learners where days >= 2),
    'answers', (select count(*) from practice where day < today),
    'today_learners', (select count(distinct user_id) from practice where day = today),
    'today_answers', (select count(*) from practice where day = today),
    'signups', (select count(*) from auth.users where created_at >= ((today-7)::timestamp at time zone 'Europe/Amsterdam')
      and created_at < (today::timestamp at time zone 'Europe/Amsterdam')),
    'subscribers', (select count(*) from subscribed),
    'enrolled', (select count(*) from learners l join auth.users u on u.id=l.user_id
      where lower(u.email) in (select address from subscribed))
  ) into result;
  return result;
end;
$$;
revoke all on function public.daily_offer_report(text) from public, authenticated, service_role;
grant execute on function public.daily_offer_report(text) to anon;
notify pgrst, 'reload schema';
commit;
