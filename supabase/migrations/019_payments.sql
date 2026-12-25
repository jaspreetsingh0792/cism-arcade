-- Exam pass orders and payment events, for Paddle or Stripe. Run after 018, in the Supabase SQL editor.
-- Safe to apply while payments are off: nothing here gives anyone a pass until a verified webhook calls it.
-- Only the Edge Functions (service_role) can reach these tables and functions. No card data, names, emails or
-- raw provider payloads are stored. Orders survive account deletion without the user id (sales records).
begin;

create table if not exists public.pass_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  exam text not null check (exam = any (array[
    'cism', 'cisa', 'cissp', 'crisc', 'cgeit', 'cdpse', 'ccoa', 'aaism', 'aaia', 'cc', 'sscp',
    'ccsp', 'csslp', 'cgrc', 'issap', 'issep', 'issmp', 'secplus', 'cysa', 'pentest', 'securityx'
  ]::text[])),
  provider text not null check (provider in ('paddle', 'stripe')),
  price_id text not null,
  currency text not null,
  amount bigint,                         -- total paid in minor units, from the webhook
  status text not null default 'pending' check (status in ('pending', 'paid', 'refunded', 'disputed', 'review')),
  checkout_ref text,                     -- Stripe session id or Paddle transaction id
  payment_ref text,                      -- Stripe payment intent id or Paddle transaction id
  consent_at timestamptz not null default now(),  -- buyer asked for immediate access
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  access_from timestamptz,
  access_until timestamptz,
  revoked interval,                      -- access taken back by a refund or dispute
  unique (provider, checkout_ref),
  unique (provider, payment_ref)
);
create index if not exists pass_orders_user on public.pass_orders (user_id, created_at);

create table if not exists public.payment_events (
  provider text not null,
  event_id text not null,
  type text not null,
  result text not null,
  order_id uuid references public.pass_orders (id),
  received_at timestamptz not null default now(),
  primary key (provider, event_id)
);

alter table public.pass_orders enable row level security;
alter table public.payment_events enable row level security;
revoke all on public.pass_orders, public.payment_events from anon, authenticated;
grant select, insert, update on public.pass_orders, public.payment_events to service_role;

-- Opens a pending order. At most 20 per account per hour.
create or replace function public.start_pass_order(p_user uuid, p_exam text, p_provider text, p_price_id text, p_currency text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text, 0));
  if (select pg_catalog.count(*) from public.pass_orders
      where user_id = p_user and created_at > pg_catalog.now() - interval '1 hour') >= 20 then
    raise exception 'rate_limited';
  end if;
  insert into public.pass_orders (user_id, exam, provider, price_id, currency)
    values (p_user, p_exam, p_provider, p_price_id, p_currency) returning id into new_id;
  return new_id;
end;
$$;

-- Applies one verified provider event exactly once. p_action: 'paid', 'refunded', 'disputed' or 'restored'.
-- Raises 'order_not_ready' when the event is early or unknown, which rolls everything back so the provider retries.
create or replace function public.apply_payment_event(
  p_provider text, p_event_id text, p_type text, p_action text, p_ref text,
  p_payment_ref text default null, p_price_id text default null, p_currency text default null, p_amount bigint default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.pass_orders;
  outcome text := 'ignored';
  prior timestamptz;
  starts timestamptz;
  ends timestamptz;
  taken interval;
begin
  -- A second delivery of the same event waits here for the first, then stops.
  insert into public.payment_events (provider, event_id, type, result)
    values (p_provider, p_event_id, p_type, 'processing') on conflict do nothing;
  if not found then return 'duplicate'; end if;

  if p_action = 'paid' then
    select * into o from public.pass_orders where provider = p_provider and checkout_ref = p_ref for update;
  else
    select * into o from public.pass_orders where provider = p_provider and payment_ref = p_ref for update;
  end if;
  if o.id is null or (p_action <> 'paid' and o.status = 'pending') then
    raise exception 'order_not_ready';
  end if;
  -- One change at a time for this person's passes.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(coalesce(o.user_id, o.id)::text, 0));

  if p_action = 'paid' and o.status = 'pending' then
    -- A changed price (the buyer can edit an open Paddle checkout) or a deleted account needs a person.
    if o.user_id is null or (p_price_id is not null and p_price_id <> o.price_id) then
      update public.pass_orders set status = 'review', payment_ref = p_payment_ref, currency = coalesce(p_currency, currency),
        amount = p_amount, paid_at = pg_catalog.now() where id = o.id;
      outcome := 'review';
    else
      select e.expires_at into prior from public.entitlements e where e.user_id = o.user_id and e.exam = o.exam for update;
      starts := greatest(coalesce(prior, pg_catalog.now()), pg_catalog.now());
      ends := starts + interval '6 months';
      insert into public.entitlements (user_id, exam, expires_at, source) values (o.user_id, o.exam, ends, p_provider)
        on conflict (user_id, exam) do update set expires_at = excluded.expires_at, source = excluded.source;
      update public.pass_orders set status = 'paid', payment_ref = p_payment_ref, currency = coalesce(p_currency, currency),
        amount = p_amount, paid_at = pg_catalog.now(), access_from = starts, access_until = ends where id = o.id;
      outcome := 'granted';
    end if;
  elsif p_action in ('refunded', 'disputed') and o.status = 'paid' then
    -- Take back only the unused part, so other purchases and access given by hand stay intact.
    taken := greatest(o.access_until - greatest(o.access_from, pg_catalog.now()), interval '0');
    update public.entitlements set expires_at = expires_at - taken where user_id = o.user_id and exam = o.exam;
    update public.pass_orders set status = p_action, revoked = taken where id = o.id;
    outcome := 'revoked';
  elsif p_action = 'refunded' and o.status in ('disputed', 'review') then
    update public.pass_orders set status = 'refunded' where id = o.id;
    outcome := 'refunded';
  elsif p_action = 'restored' and o.status = 'disputed' then
    update public.entitlements set expires_at = greatest(expires_at, pg_catalog.now()) + o.revoked
      where user_id = o.user_id and exam = o.exam returning expires_at into ends;
    update public.pass_orders set status = 'paid', access_from = ends - o.revoked, access_until = ends, revoked = null where id = o.id;
    outcome := 'restored';
  end if;

  update public.payment_events set result = outcome, order_id = o.id where provider = p_provider and event_id = p_event_id;
  return outcome;
end;
$$;

revoke all on function public.start_pass_order(uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function public.apply_payment_event(text, text, text, text, text, text, text, text, bigint) from public, anon, authenticated;
grant execute on function public.start_pass_order(uuid, text, text, text, text) to service_role;
grant execute on function public.apply_payment_event(text, text, text, text, text, text, text, text, bigint) to service_role;
commit;
