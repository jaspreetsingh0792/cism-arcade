-- Daily CISM question by email, with double opt-in.
-- Run after 004, in the Supabase SQL editor. Before running, store your Brevo API key once:
--   select vault.create_secret('<your Brevo API key>', 'brevo_api_key');
--
-- Browsers can only call subscribe(), confirm_subscription() and unsubscribe().
-- subscribe() sends the confirmation email through Brevo with pg_net.
-- The daily email is sent by .github/workflows/daily-email.yml (service_role key).

create extension if not exists pg_net with schema extensions;

create table if not exists public.subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  status text not null default 'pending' check (status in ('pending', 'active', 'unsubscribed')),
  token uuid not null default gen_random_uuid(),
  source text,
  created_at timestamptz not null default now(),
  confirm_sent_at timestamptz,
  confirmed_at timestamptz,
  unsubscribed_at timestamptz,
  last_sent_day integer not null default 0
);
create unique index if not exists subscribers_email_idx on public.subscribers (lower(email));
create unique index if not exists subscribers_token_idx on public.subscribers (token);
alter table public.subscribers enable row level security;
revoke all on public.subscribers from anon, authenticated;
grant select, update on public.subscribers to service_role;

create table if not exists public.subscribe_hits (
  ip text not null,
  bucket timestamptz not null,
  n integer not null default 0,
  primary key (ip, bucket)
);
alter table public.subscribe_hits enable row level security;
revoke all on public.subscribe_hits from anon, authenticated;

create or replace function public.send_confirmation(p_email text, p_token uuid)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  key text := (select decrypted_secret from vault.decrypted_secrets where name = 'brevo_api_key' limit 1);
  link text := 'https://securitycertprep.com/daily/confirm.html?t=' || p_token::text;
  html text;
begin
  if key is null then
    raise exception 'brevo_api_key is missing from the vault';
  end if;
  html := '<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#14191e">'
    || '<p style="font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#2457d6">SecurityCertPrep</p>'
    || '<h1 style="font-size:22px;margin:8px 0 12px">Confirm your daily CISM question</h1>'
    || '<p style="font-size:16px;line-height:1.5">Tap the button to get one manager-level CISM question every morning, with a link to that day''s 20. You can unsubscribe from any email.</p>'
    || '<p style="margin:24px 0"><a href="' || link || '" style="background:#2457d6;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px;display:inline-block">Confirm my subscription</a></p>'
    || '<p style="font-size:13px;color:#5a646d;line-height:1.5">If you didn''t sign up, ignore this email and you won''t hear from us again.<br>Unofficial practice. Not affiliated with or endorsed by ISACA. CISM® is an ISACA trademark.</p></div>';
  perform net.http_post(
    url := 'https://api.brevo.com/v3/smtp/email',
    headers := jsonb_build_object('api-key', key, 'content-type', 'application/json', 'accept', 'application/json'),
    body := jsonb_build_object(
      'sender', jsonb_build_object('name', 'SecurityCertPrep', 'email', 'daily@securitycertprep.com'),
      'to', jsonb_build_array(jsonb_build_object('email', p_email)),
      'subject', 'Confirm your daily CISM question',
      'htmlContent', html,
      'tags', jsonb_build_array('confirm')
    )
  );
end;
$$;
revoke all on function public.send_confirmation(text, uuid) from public, anon, authenticated;

-- Returns 'pending' (check your inbox; also for an address that is already active) or 'invalid'.
-- 5 sign-ups per IP per hour; one confirmation email per address per 10 minutes.
create or replace function public.subscribe(p_email text, p_source text default null)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  headers jsonb := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  addr text := coalesce(nullif(split_part(headers ->> 'cf-connecting-ip', ',', 1), ''), nullif(split_part(headers ->> 'x-forwarded-for', ',', 1), ''), 'unknown');
  hour timestamptz := date_trunc('hour', now());
  hits integer;
  clean text := lower(trim(coalesce(p_email, '')));
  sub public.subscribers;
begin
  if length(clean) > 254 or clean !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' then
    return 'invalid';
  end if;
  insert into subscribe_hits (ip, bucket, n) values (addr, hour, 1)
    on conflict (ip, bucket) do update set n = subscribe_hits.n + 1 returning n into hits;
  if hits > 5 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  delete from subscribe_hits where bucket < now() - interval '1 day' and random() < 0.05;

  select * into sub from subscribers where lower(email) = clean;
  if found and sub.status = 'active' then
    return 'pending';  -- same answer as a new address, so the form can't be used to look up subscribers
  end if;
  if not found then
    insert into subscribers (email, source) values (clean, left(p_source, 40)) returning * into sub;
  elsif sub.status = 'unsubscribed' then
    update subscribers set status = 'pending', token = gen_random_uuid(), unsubscribed_at = null, source = left(p_source, 40)
      where id = sub.id returning * into sub;
  end if;
  if sub.confirm_sent_at is null or sub.confirm_sent_at < now() - interval '10 minutes' then
    perform send_confirmation(sub.email, sub.token);
    update subscribers set confirm_sent_at = now() where id = sub.id;
  end if;
  return 'pending';
end;
$$;

-- Returns 'active', 'unsubscribed' (the link was for an address that left) or 'unknown'.
create or replace function public.confirm_subscription(p_token uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  result text;
begin
  update subscribers set status = 'active', confirmed_at = coalesce(confirmed_at, now())
    where token = p_token and status <> 'unsubscribed'
    returning status into result;
  if result is null then
    select status into result from subscribers where token = p_token;
  end if;
  return coalesce(result, 'unknown');
end;
$$;

-- Returns 'unsubscribed' or 'unknown'. The row stays (status only) so the address is never mailed again.
create or replace function public.unsubscribe(p_token uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  result text;
begin
  update subscribers set status = 'unsubscribed', unsubscribed_at = coalesce(unsubscribed_at, now())
    where token = p_token
    returning status into result;
  return coalesce(result, 'unknown');
end;
$$;

revoke all on function public.subscribe(text, text) from public;
revoke all on function public.confirm_subscription(uuid) from public;
revoke all on function public.unsubscribe(uuid) from public;
grant execute on function public.subscribe(text, text) to anon, authenticated;
grant execute on function public.confirm_subscription(uuid) to anon, authenticated;
grant execute on function public.unsubscribe(uuid) to anon, authenticated;
