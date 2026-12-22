-- Apply before deploying the private library. No policies on either table.
begin;

create table if not exists public.scenes (
  exam text not null,
  id text not null,
  body jsonb not null,
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (exam, id)
);
alter table public.scenes drop constraint if exists scenes_free_cism;
alter table public.scenes add constraint scenes_free_cism
  check (exam = 'cism' or body->'free' is distinct from 'true'::jsonb);
create unique index if not exists scenes_one_free on public.scenes (exam)
  where body->'free' = 'true'::jsonb;
alter table public.scenes enable row level security;
revoke all on public.scenes from public, anon, authenticated;
grant select, insert, update, delete on public.scenes to service_role;

create table if not exists public.scene_hits (
  ip text not null,
  bucket timestamptz not null,
  n integer not null default 0,
  primary key (ip, bucket)
);
-- Without this, the clean-up below scans the whole table.
create index if not exists scene_hits_bucket on public.scene_hits (bucket);
alter table public.scene_hits enable row level security;
revoke all on public.scene_hits from public, anon, authenticated;

create or replace function public.list_scenes(p_exam text)
returns table (id text, title text, domain integer, topic text, free boolean)
language plpgsql security definer
set search_path = ''
as $$
declare
  headers jsonb := coalesce(nullif(pg_catalog.current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  addr text := coalesce(
    nullif(pg_catalog.split_part(headers ->> 'cf-connecting-ip', ',', 1), ''),
    nullif(pg_catalog.split_part(headers ->> 'x-forwarded-for', ',', 1), ''),
    'unknown');
  per_minute integer;
  per_day bigint;
  has_pass boolean;
begin
  insert into public.scene_hits (ip, bucket, n)
    values (addr, pg_catalog.date_trunc('minute', pg_catalog.now()), 1)
    on conflict (ip, bucket) do update set n = public.scene_hits.n + 1
    returning n into per_minute;
  select pg_catalog.sum(n) into per_day from public.scene_hits
    where ip = addr and bucket > pg_catalog.now() - interval '1 day';
  if per_minute > 60 or per_day > 1500 then
    raise exception 'rate_limited';
  end if;
  delete from public.scene_hits where bucket < pg_catalog.now() - interval '2 days' and pg_catalog.random() < 0.01;

  has_pass := auth.uid() is not null and exists (
    select 1 from public.entitlements e where e.user_id = auth.uid()
      and e.exam in (p_exam, 'all') and e.expires_at > pg_catalog.now()
  );
  return query
    select s.id, s.body->>'title', (s.body->>'domain')::integer, s.body->>'topic',
      coalesce(s.body->'free' = 'true'::jsonb, false)
    from public.scenes s
    where s.exam = p_exam and (has_pass or s.body->'free' = 'true'::jsonb)
    order by s.id;
end;
$$;

create or replace function public.get_scene(p_exam text, p_id text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  headers jsonb := coalesce(nullif(pg_catalog.current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  addr text := coalesce(
    nullif(pg_catalog.split_part(headers ->> 'cf-connecting-ip', ',', 1), ''),
    nullif(pg_catalog.split_part(headers ->> 'x-forwarded-for', ',', 1), ''),
    'unknown');
  per_minute integer;
  per_day bigint;
  has_pass boolean;
  result jsonb;
begin
  insert into public.scene_hits (ip, bucket, n)
    values (addr, pg_catalog.date_trunc('minute', pg_catalog.now()), 1)
    on conflict (ip, bucket) do update set n = public.scene_hits.n + 1
    returning n into per_minute;
  select pg_catalog.sum(n) into per_day from public.scene_hits
    where ip = addr and bucket > pg_catalog.now() - interval '1 day';
  if per_minute > 60 or per_day > 1500 then
    raise exception 'rate_limited';
  end if;
  delete from public.scene_hits where bucket < pg_catalog.now() - interval '2 days' and pg_catalog.random() < 0.01;

  has_pass := auth.uid() is not null and exists (
    select 1 from public.entitlements e where e.user_id = auth.uid()
      and e.exam in (p_exam, 'all') and e.expires_at > pg_catalog.now()
  );
  select s.body into result
    from public.scenes s
    where s.exam = p_exam and s.id = p_id
      and (has_pass or s.body->'free' = 'true'::jsonb);
  if result is null and not has_pass then
    raise exception 'pass_required';
  end if;
  return result;
end;
$$;

revoke all on function public.list_scenes(text) from public, anon, authenticated;
revoke all on function public.get_scene(text, text) from public, anon, authenticated;
grant execute on function public.list_scenes(text) to anon, authenticated;
grant execute on function public.get_scene(text, text) to anon, authenticated;
commit;
