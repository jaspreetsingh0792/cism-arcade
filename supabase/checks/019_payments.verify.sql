-- Isolated local database only, after 019. Run with ON_ERROR_STOP. Rolls everything back.
begin;
insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000000019', 'pay@verify.invalid');
set local role service_role;
do $$
declare
  u uuid := '00000000-0000-4000-8000-000000000019';
  a uuid; b uuid; c uuid;
  t timestamptz;
  function_result text;
begin
  a := public.start_pass_order(u, 'cism', 'stripe', 'price_a', 'EUR');
  update public.pass_orders set checkout_ref = 'cs_a' where id = a;

  begin
    perform public.apply_payment_event('stripe', 'e0', 'x', 'refunded', 'pi_a');
    raise exception 'early refund accepted';
  exception when raise_exception then if sqlerrm <> 'order_not_ready' then raise; end if; end;
  assert not exists (select 1 from public.payment_events where event_id = 'e0'), 'early event must stay retryable';

  assert public.apply_payment_event('stripe', 'e1', 'x', 'paid', 'cs_a', 'pi_a', null, 'EUR', 2700) = 'granted';
  assert public.apply_payment_event('stripe', 'e1', 'x', 'paid', 'cs_a', 'pi_a', null, 'EUR', 2700) = 'duplicate';
  assert public.apply_payment_event('stripe', 'e2', 'x', 'paid', 'cs_a', 'pi_a', null, 'EUR', 2700) = 'ignored';
  select expires_at into t from public.entitlements where user_id = u and exam = 'cism';
  assert t = now() + interval '6 months', 'six months';

  -- A second purchase extends; refunding the first keeps the second's six months.
  b := public.start_pass_order(u, 'cism', 'paddle', 'pri_b', 'USD');
  update public.pass_orders set checkout_ref = 'txn_b' where id = b;
  assert public.apply_payment_event('paddle', 'e1', 'x', 'paid', 'txn_b', 'txn_b', 'pri_b', 'USD', 2900) = 'granted';
  assert (select expires_at from public.entitlements where user_id = u and exam = 'cism') = t + interval '6 months';
  assert public.apply_payment_event('stripe', 'e3', 'x', 'disputed', 'pi_a') = 'revoked';
  assert (select expires_at from public.entitlements where user_id = u and exam = 'cism') between now() + interval '180 days' and now() + interval '185 days';
  assert public.apply_payment_event('stripe', 'e4', 'x', 'restored', 'pi_a') = 'restored';
  assert (select expires_at from public.entitlements where user_id = u and exam = 'cism') = t + interval '6 months';
  assert public.apply_payment_event('stripe', 'e5', 'x', 'refunded', 'pi_a') = 'revoked';
  assert public.apply_payment_event('stripe', 'e6', 'x', 'disputed', 'pi_a') = 'ignored', 'no double removal';
  assert public.apply_payment_event('paddle', 'e7', 'x', 'refunded', 'txn_b') = 'revoked';
  assert (select expires_at from public.entitlements where user_id = u and exam = 'cism') <= now(), 'no access left';

  -- A swapped price never unlocks anything.
  c := public.start_pass_order(u, 'cisa', 'paddle', 'pri_pro', 'USD');
  update public.pass_orders set checkout_ref = 'txn_c' where id = c;
  assert public.apply_payment_event('paddle', 'e8', 'x', 'paid', 'txn_c', 'txn_c', 'pri_cheap', 'USD', 1900) = 'review';
  assert not exists (select 1 from public.entitlements where user_id = u and exam = 'cisa');

  for i in 1..17 loop perform public.start_pass_order(u, 'cism', 'stripe', 'price_a', 'EUR'); end loop;
  begin
    perform public.start_pass_order(u, 'cism', 'stripe', 'price_a', 'EUR');
    raise exception 'limit missing';
  exception when raise_exception then if sqlerrm <> 'rate_limited' then raise; end if; end;
end $$;
reset role;
-- Deleting the account keeps the sales record without the person.
delete from auth.users where id = '00000000-0000-4000-8000-000000000019';
do $$ begin
  assert (select count(*) from public.pass_orders where checkout_ref in ('cs_a', 'txn_b', 'txn_c') and user_id is null) = 3;
end $$;
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    assert not has_table_privilege(r, 'public.pass_orders', 'select,insert,update,delete'), r;
    assert not has_table_privilege(r, 'public.payment_events', 'select,insert,update,delete'), r;
    assert not has_function_privilege(r, 'public.start_pass_order(uuid,text,text,text,text)', 'execute'), r;
    assert not has_function_privilege(r, 'public.apply_payment_event(text,text,text,text,text,text,text,text,bigint)', 'execute'), r;
  end loop;
end $$;
rollback;
