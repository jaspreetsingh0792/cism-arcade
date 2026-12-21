-- Fixed 14-day named results only. Reject shorter windows too, including old clients'
-- 7-day requests, so they cannot reconstruct individual weekly results.
-- To disable weekly reporting, drop function public.cohort_weekly(uuid).
-- Keep the named results restriction in place.
begin;
create or replace function public.cohort_domain_stats(p_cohort_id uuid, p_days integer default 14)
returns table (member_no integer, display_name text, domain integer, attempts bigint, correct bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  cohort_exam text;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if p_days is distinct from 14 then raise exception 'only the 14-day window is available'; end if;
  select c.exam into cohort_exam from public.cohorts c where c.id = p_cohort_id and c.owner_id = auth.uid();
  if cohort_exam is null then raise exception 'not your cohort' using errcode = '42501'; end if;
  return query
    with members as (
      select m.user_id, m.display_name,
             pg_catalog.dense_rank() over (order by m.joined_at, m.user_id)::integer as no
      from public.cohort_members m
      where m.cohort_id = p_cohort_id and m.consented_at is not null and m.left_at is null
    ), counts as (
      select a.user_id, a.domain, pg_catalog.count(*) as n, pg_catalog.count(*) filter (where a.correct) as ok
      from public.attempts a
      where a.exam = cohort_exam and a.skipped = false and a.domain is not null
        and a.answered_at >= pg_catalog.now() - interval '14 days' and a.answered_at < pg_catalog.now()
        and a.user_id in (select user_id from members)
      group by a.user_id, a.domain
    )
    select mb.no, mb.display_name, c.domain, coalesce(c.n, 0), coalesce(c.ok, 0)
    from members mb left join counts c on c.user_id = mb.user_id
    order by mb.no, c.domain;
end;
$$;

-- Existing members can reaffirm via the original link. A legacy rejoin advances
-- consented_at without renewing weekly consent.
alter table public.cohort_members add column weekly_consented_at timestamptz;
create function public.join_cohort_weekly(p_code text, p_display_name text, p_consent boolean)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  status text;
begin
  status := public.join_cohort(p_code, p_display_name, p_consent);
  update public.cohort_members m set weekly_consented_at = now()
    from public.cohorts c where m.cohort_id = c.id and m.user_id = auth.uid()
      and c.join_code = lower(btrim(p_code)) and m.left_at is null;
  return status;
end;
$$;
revoke all on function public.join_cohort_weekly(text,text,boolean) from public, anon, service_role;
grant execute on function public.join_cohort_weekly(text,text,boolean) to authenticated;

-- Compute both periods from the same statement snapshot. Never return weekly member rows.
create or replace function public.cohort_weekly(p_cohort_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  cohort_exam text;
  result jsonb;
begin
  select exam into cohort_exam from public.cohorts
    where id = p_cohort_id and owner_id = auth.uid();
  if cohort_exam is null then raise exception 'not your cohort' using errcode = '42501'; end if;

  with members as (
    select user_id from public.cohort_members
    where cohort_id = p_cohort_id and weekly_consented_at >= consented_at and left_at is null
  ), answers as (
    select a.user_id, a.domain, a.correct, a.answered_at >= now() - interval '7 days' as recent
    from public.attempts a join members using (user_id)
    where a.exam = cohort_exam and not a.skipped and a.domain is not null
      and a.answered_at >= now() - interval '14 days' and a.answered_at < now()
  ), scores as (
    select user_id, domain,
      count(*) filter (where not recent) >= 20 as prior_ok,
      count(*) filter (where recent) >= 20 as recent_ok,
      avg(case when correct then 100 else 0 end) filter (where not recent) as prior_pct,
      avg(case when correct then 100 else 0 end) filter (where recent) as recent_pct
    from answers group by user_id, domain
  ), groups_by_domain as (
    select domain, count(*) filter (where prior_ok) as before,
      count(*) filter (where recent_ok) as after,
      count(*) filter (where prior_ok and recent_ok) as paired,
      avg(prior_pct) filter (where prior_ok and recent_ok) as prior_avg,
      avg(recent_pct) filter (where prior_ok and recent_ok) as recent_avg
    from scores group by domain
  ), activity as (
    select user_id, bool_or(recent) as active from answers group by user_id
  )
  select jsonb_build_object(
    'total', (select count(*) from members),
    'active', (select case when count(*) >= 3 then count(*) end from activity where active),
    'paused', (select case when count(*) >= 3 then count(*) end from activity where not active),
    'domains', coalesce((select jsonb_agg(jsonb_build_object(
      'domain', domain, 'before', before, 'after', after, 'paired', paired,
      'from', round(prior_avg, 1),
      'to', round(recent_avg, 1)
    ) order by domain) from groups_by_domain where paired >= 3), '[]'::jsonb)
  ) into result where (select count(*) from members) >= 3;
  return result;
end;
$$;
revoke all on function public.cohort_weekly(uuid) from public, anon, service_role;
grant execute on function public.cohort_weekly(uuid) to authenticated;
commit;
