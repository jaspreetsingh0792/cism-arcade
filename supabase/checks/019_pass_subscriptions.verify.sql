-- Isolated local database only, after 019. Run with ON_ERROR_STOP. Rolls everything back.
begin;
insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000000019', 'pay@verify.invalid');
set local role service_role;
do $$
declare
  u uuid := '00000000-0000-4000-8000-000000000019';
  a uuid; b uuid; c uuid; d uuid;
  m timestamptz := now() + interval '1 month';
  r jsonb;
begin
  assert public.sync_pass_subscription('stripe', 'cs_x', 'sub_x', 'active', 'p', m, false) ->> 'result' = 'unknown';
  a := public.start_pass_subscription(u, 'cism', 'stripe', 'price');
  update public.pass_subscriptions set checkout_ref = 'cs_a' where id = a;
  -- A second checkout opened before the first is paid.
  b := public.start_pass_subscription(u, 'cism', 'stripe', 'price');
  update public.pass_subscriptions set checkout_ref = 'cs_b' where id = b;

  r := public.sync_pass_subscription('stripe', 'cs_a', 'sub_a', 'active', 'price', m, false, 'pi_1', 900, 'EUR');
  assert r ->> 'result' = 'started' and r ->> 'exam' = 'cism';
  assert (select expires_at from public.entitlements where user_id = u and exam = 'cism') = m;
  assert public.sync_pass_subscription('stripe', null, 'sub_a', 'active', 'price', m, false, 'pi_1', 900, 'EUR') ->> 'result' = 'updated';
  assert (select count(*) from public.pass_payments) = 1, 'payment stored once';
  assert public.sync_pass_subscription('stripe', 'cs_b', 'sub_b', 'active', 'price', m, false, 'pi_b', 900, 'EUR') ->> 'result' = 'review', 'paid twice';
  begin
    perform public.start_pass_subscription(u, 'cism', 'stripe', 'price');
    raise exception 'second subscription';
  exception when raise_exception then if sqlerrm <> 'already_subscribed' then raise; end if; end;

  -- Renewal, then refund of an older payment keeps access; losing the latest one ends it for good.
  update public.pass_payments set paid_at = now() - interval '1 month' where payment_ref = 'pi_1';
  perform public.sync_pass_subscription('stripe', null, 'sub_a', 'active', 'price', m + interval '1 month', false, 'pi_2', 900, 'EUR');
  assert public.reverse_pass_payment('stripe', 'pi_1', 'refund') is null;
  assert (select expires_at from public.entitlements where user_id = u and exam = 'cism') = m + interval '1 month';
  assert public.reverse_pass_payment('stripe', 'pi_2', 'dispute') = 'sub_a';
  assert (select expires_at from public.entitlements where user_id = u and exam = 'cism') <= now();
  assert public.sync_pass_subscription('stripe', null, 'sub_a', 'active', 'price', m, false) ->> 'result' = 'ended', 'not reopened';
  assert (select expires_at from public.entitlements where user_id = u and exam = 'cism') <= now();
  begin
    perform public.reverse_pass_payment('stripe', 'pi_none', 'refund');
    raise exception 'unknown payment accepted';
  exception when raise_exception then if sqlerrm <> 'not_ready' then raise; end if; end;

  -- A swapped price gives nothing.
  c := public.start_pass_subscription(u, 'cisa', 'paddle', 'pri_pro');
  update public.pass_subscriptions set checkout_ref = 'txn_c' where id = c;
  assert public.sync_pass_subscription('paddle', 'txn_c', 'sub_c', 'active', 'pri_cheap', m, false, 'txn_c', 100, 'USD') ->> 'result' = 'review';
  assert not exists (select 1 from public.entitlements where user_id = u and exam = 'cisa');

  -- Subscribe again after ending; withdraw; a longer pass given by hand survives.
  insert into public.entitlements (user_id, exam, expires_at) values (u, 'cc', now() + interval '1 year');
  d := public.start_pass_subscription(u, 'cc', 'paddle', 'pri_e');
  update public.pass_subscriptions set checkout_ref = 'txn_d' where id = d;
  perform public.sync_pass_subscription('paddle', 'txn_d', 'sub_d', 'active', 'pri_e', m, false, 'txn_d', 500, 'USD');
  perform public.withdraw_pass(d);
  assert (select status = 'ended' and withdrawn_at is not null from public.pass_subscriptions where id = d);
  assert (select expires_at from public.entitlements where user_id = u and exam = 'cc') = now() + interval '1 year';

  a := public.start_pass_subscription(u, 'cism', 'stripe', 'price');
  update public.pass_subscriptions set checkout_ref = 'cs_e' where id = a;
  perform public.sync_pass_subscription('stripe', 'cs_e', 'sub_e', 'active', 'price', m, true, 'pi_e', 900, 'EUR');
end $$;
reset role;
do $$ begin
  begin
    delete from auth.users where id = '00000000-0000-4000-8000-000000000019';
    raise exception 'account deleted while charging';
  exception when raise_exception then if sqlerrm not like 'active_subscription%' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000019', true);
set local role authenticated;
do $$ begin
  assert (select count(*) = 1 and bool_and(exam = 'cism' and will_end and can_withdraw) from public.my_pass_subscriptions());
end $$;
reset role;
update public.pass_subscriptions set started_at = now() - interval '15 days 1 minute' where subscription_ref = 'sub_e';
do $$ begin assert (select not can_withdraw from public.my_pass_subscriptions()); end $$;
select public.withdraw_pass(id) from public.pass_subscriptions where subscription_ref = 'sub_e';
delete from auth.users where id = '00000000-0000-4000-8000-000000000019';
do $$
declare r text; f text;
begin
  assert (select count(*) = 5 and bool_and(user_id is null) from public.pass_subscriptions), 'sales records kept without the person';
  foreach r in array array['anon', 'authenticated'] loop
    foreach f in array array['pass_subscriptions', 'pass_payments'] loop
      assert not has_table_privilege(r, 'public.' || f, 'select,insert,update,delete'), r || f;
    end loop;
    foreach f in array array['set_pass_access(uuid,text,timestamptz,text)', 'start_pass_subscription(uuid,text,text,text)', 'reverse_pass_payment(text,text,text)',
      'withdraw_pass(uuid)', 'sync_pass_subscription(text,text,text,text,text,timestamptz,boolean,text,bigint,text)'] loop
      assert not has_function_privilege(r, 'public.' || f, 'execute'), r || f;
    end loop;
  end loop;
  assert not has_function_privilege('anon', 'public.my_pass_subscriptions()', 'execute');
end $$;
rollback;
