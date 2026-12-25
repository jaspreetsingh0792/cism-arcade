-- Undo 019. Refuses once any order exists: those are sales records.
begin;
do $$ begin
  if exists (select 1 from public.pass_orders) then raise exception 'pass_orders has rows: export and decide by hand'; end if;
end $$;
drop function public.apply_payment_event(text, text, text, text, text, text, text, text, bigint);
drop function public.start_pass_order(uuid, text, text, text, text);
drop table public.payment_events;
drop table public.pass_orders;
commit;
