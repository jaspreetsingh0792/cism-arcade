-- Undo 019. Refuses once any subscription exists: those are sales records.
begin;
do $$ begin
  if exists (select 1 from public.pass_subscriptions) then raise exception 'pass_subscriptions has rows: export and decide by hand'; end if;
end $$;
drop function public.my_pass_subscriptions();
drop function public.withdraw_pass(uuid);
drop function public.reverse_pass_payment(text, text, text);
drop function public.sync_pass_subscription(text, text, text, text, text, timestamptz, boolean, text, bigint, text);
drop function public.start_pass_subscription(uuid, text, text, text);
drop function public.set_pass_access(uuid, text, timestamptz, text);
drop table public.pass_payments;
drop table public.pass_subscriptions;
drop function public.keep_active_pass_owner();
commit;
