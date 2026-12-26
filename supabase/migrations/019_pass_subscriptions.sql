-- Monthly exam pass subscriptions, for Paddle or Stripe. Run after 018, in the Supabase SQL editor.
-- Safe to apply while payments are off: nothing here gives anyone a pass until the Edge Functions call it.
-- The Edge Functions read the subscription from the provider on every event and store that state, so late or
-- out-of-order events cannot leave wrong access. No card data, names, emails or raw payloads are stored.
-- Sales records survive account deletion without the user id.
begin;

create table if not exists public.pass_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  exam text not null check (exam = any (array[
    'cism', 'cisa', 'cissp', 'crisc', 'cgeit', 'cdpse', 'ccoa', 'aaism', 'aaia', 'cc', 'sscp',
    'ccsp', 'csslp', 'cgrc', 'issap', 'issep', 'issmp', 'secplus', 'cysa', 'pentest', 'securityx'
  ]::text[])),
  provider text not null check (provider in ('paddle', 'stripe')),
  price_id text not null,
  -- 'review': paid, but not for what was ordered, or a second subscription. Gives no access; a person decides.
  status text not null default 'pending' check (status in ('pending', 'active', 'ended', 'review')),
  checkout_ref text,                     -- Stripe session id or Paddle transaction id
  subscription_ref text,
  consent_at timestamptz not null default now(),  -- agreed to the terms and to start right away
  created_at timestamptz not null default now(),
  started_at timestamptz,
  access_until timestamptz,
  will_end boolean not null default false,        -- cancelled: no further renewal
  withdrawn_at timestamptz,
  unique (provider, checkout_ref),
  unique (provider, subscription_ref)
);
create unique index if not exists pass_subscriptions_one_active on public.pass_subscriptions (user_id, exam) where status = 'active';
create index if not exists pass_subscriptions_user on public.pass_subscriptions (user_id, created_at);

create table if not exists public.pass_payments (
  provider text not null,
  payment_ref text not null,             -- Stripe payment intent id or Paddle transaction id
  subscription_id uuid not null references public.pass_subscriptions (id),
  amount bigint not null,                -- minor units
  currency text not null,
  paid_at timestamptz not null default now(),
  reversed_at timestamptz,
  reversed_by text check (reversed_by in ('refund', 'dispute')),
  primary key (provider, payment_ref)
);
create index if not exists pass_payments_subscription on public.pass_payments (subscription_id);

alter table public.pass_subscriptions enable row level security;
alter table public.pass_payments enable row level security;
revoke all on public.pass_subscriptions, public.pass_payments from anon, authenticated;
grant select, insert, update on public.pass_subscriptions, public.pass_payments to service_role;

-- An account cannot be deleted while a subscription would keep charging its owner. Cancel and end it first.
create or replace function public.keep_active_pass_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'active' and old.user_id is not null and new.user_id is null then
    raise exception 'active_subscription: end the subscription at the payment provider first';
  end if;
  return new;
end;
$$;
drop trigger if exists keep_active_pass_owner on public.pass_subscriptions;
create trigger keep_active_pass_owner before update on public.pass_subscriptions
  for each row execute function public.keep_active_pass_owner();

-- Access from a subscription. A longer pass given by hand (source 'manual') is left alone.
create or replace function public.set_pass_access(p_user uuid, p_exam text, p_until timestamptz, p_provider text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.entitlements as e (user_id, exam, expires_at, source) values (p_user, p_exam, p_until, p_provider)
  on conflict (user_id, exam) do update set expires_at = excluded.expires_at, source = excluded.source
    where e.source <> 'manual' or e.expires_at < excluded.expires_at;
$$;

-- Opens a pending subscription. At most 20 tries per account per hour, and one live subscription per exam.
create or replace function public.start_pass_subscription(p_user uuid, p_exam text, p_provider text, p_price_id text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text, 0));
  if exists (select 1 from public.pass_subscriptions where user_id = p_user and exam = p_exam and status = 'active') then
    raise exception 'already_subscribed';
  end if;
  if (select pg_catalog.count(*) from public.pass_subscriptions
      where user_id = p_user and created_at > pg_catalog.now() - interval '1 hour') >= 20 then
    raise exception 'rate_limited';
  end if;
  insert into public.pass_subscriptions (user_id, exam, provider, price_id)
    values (p_user, p_exam, p_provider, p_price_id) returning id into new_id;
  return new_id;
end;
$$;

-- Stores the provider's current state of a subscription, and its latest payment. Safe to repeat.
-- p_state is 'active' or 'ended'. Returns { result, user_id, exam, access_until }, where result is
-- 'unknown', 'started', 'updated', 'ended' or 'review'.
create or replace function public.sync_pass_subscription(
  p_provider text, p_checkout_ref text, p_subscription_ref text, p_state text, p_price_id text,
  p_until timestamptz, p_will_end boolean,
  p_payment_ref text default null, p_amount bigint default null, p_currency text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.pass_subscriptions;
  outcome text;
begin
  select * into s from public.pass_subscriptions
    where provider = p_provider and (subscription_ref = p_subscription_ref or (subscription_ref is null and checkout_ref = p_checkout_ref))
    for update;
  if s.id is null then return pg_catalog.jsonb_build_object('result', 'unknown'); end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(coalesce(s.user_id, s.id)::text, 0));

  if p_payment_ref is not null then
    insert into public.pass_payments (provider, payment_ref, subscription_id, amount, currency)
      values (p_provider, p_payment_ref, s.id, p_amount, p_currency) on conflict do nothing;
  end if;

  if s.status in ('ended', 'review') then
    outcome := s.status;                 -- never reopened by a late event
  elsif p_state = 'ended' then
    outcome := 'ended';
    if s.status = 'active' then
      perform public.set_pass_access(s.user_id, s.exam, pg_catalog.now(), p_provider);
    end if;
    update public.pass_subscriptions set status = 'ended', subscription_ref = p_subscription_ref, will_end = true,
      access_until = least(access_until, pg_catalog.now()) where id = s.id;
  elsif s.user_id is null or p_price_id is distinct from s.price_id
     or exists (select 1 from public.pass_subscriptions o
                where o.user_id = s.user_id and o.exam = s.exam and o.status = 'active' and o.id <> s.id) then
    outcome := 'review';
    if s.status = 'active' then
      perform public.set_pass_access(s.user_id, s.exam, pg_catalog.now(), p_provider);
    end if;
    update public.pass_subscriptions set status = 'review', subscription_ref = p_subscription_ref where id = s.id;
  else
    outcome := case when s.status = 'pending' then 'started' else 'updated' end;
    update public.pass_subscriptions set status = 'active', subscription_ref = p_subscription_ref,
      started_at = coalesce(started_at, pg_catalog.now()), access_until = p_until, will_end = p_will_end where id = s.id;
    perform public.set_pass_access(s.user_id, s.exam, p_until, p_provider);
  end if;
  return pg_catalog.jsonb_build_object('result', outcome, 'user_id', s.user_id, 'exam', s.exam, 'access_until', p_until);
end;
$$;

-- A payment was fully refunded or disputed. Losing the latest payment ends the pass; an older one is only recorded.
-- Returns the subscription to cancel at the provider, or null. Raises 'not_ready' for a payment not stored yet.
create or replace function public.reverse_pass_payment(p_provider text, p_payment_ref text, p_reason text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.pass_payments;
  s public.pass_subscriptions;
begin
  select * into p from public.pass_payments where provider = p_provider and payment_ref = p_payment_ref;
  if p.payment_ref is null then raise exception 'not_ready'; end if;
  select * into s from public.pass_subscriptions where id = p.subscription_id for update;
  update public.pass_payments set reversed_at = coalesce(reversed_at, pg_catalog.now()), reversed_by = coalesce(reversed_by, p_reason)
    where provider = p_provider and payment_ref = p_payment_ref;
  if exists (select 1 from public.pass_payments n where n.subscription_id = s.id and n.paid_at > p.paid_at) then return null; end if;
  if s.status = 'active' then
    perform public.set_pass_access(s.user_id, s.exam, pg_catalog.now(), p_provider);
  end if;
  update public.pass_subscriptions set status = 'ended', will_end = true, access_until = least(access_until, pg_catalog.now()) where id = s.id;
  return s.subscription_ref;
end;
$$;

-- The buyer withdrew within 14 days; the refund has been requested and the subscription cancelled at the provider.
create or replace function public.withdraw_pass(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.pass_subscriptions;
begin
  select * into s from public.pass_subscriptions where id = p_id for update;
  if s.status = 'active' then
    perform public.set_pass_access(s.user_id, s.exam, pg_catalog.now(), s.provider);
  end if;
  update public.pass_subscriptions set status = 'ended', will_end = true, withdrawn_at = coalesce(withdrawn_at, pg_catalog.now()),
    access_until = least(access_until, pg_catalog.now()) where id = p_id;
end;
$$;

-- The signed-in user's own live subscriptions, for the exam pass page.
-- 15 days: the 14 days start the day after buying, and end at the end of the last day.
create or replace function public.my_pass_subscriptions()
returns table (exam text, access_until timestamptz, will_end boolean, can_withdraw boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select s.exam, s.access_until, s.will_end, s.started_at > pg_catalog.now() - interval '15 days'
  from public.pass_subscriptions s where s.user_id = auth.uid() and s.status = 'active';
$$;

revoke all on function public.keep_active_pass_owner() from public, anon, authenticated;
revoke all on function public.set_pass_access(uuid, text, timestamptz, text) from public, anon, authenticated;
revoke all on function public.start_pass_subscription(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.sync_pass_subscription(text, text, text, text, text, timestamptz, boolean, text, bigint, text) from public, anon, authenticated;
revoke all on function public.reverse_pass_payment(text, text, text) from public, anon, authenticated;
revoke all on function public.withdraw_pass(uuid) from public, anon, authenticated;
revoke all on function public.my_pass_subscriptions() from public, anon;
grant execute on function public.start_pass_subscription(uuid, text, text, text) to service_role;
grant execute on function public.sync_pass_subscription(text, text, text, text, text, timestamptz, boolean, text, bigint, text) to service_role;
grant execute on function public.reverse_pass_payment(text, text, text) to service_role;
grant execute on function public.withdraw_pass(uuid) to service_role;
grant execute on function public.my_pass_subscriptions() to authenticated;
commit;
