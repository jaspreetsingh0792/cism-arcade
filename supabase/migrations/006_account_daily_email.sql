-- Daily email switch on the Account page. Run after 005, in the Supabase SQL editor.
-- Off unless the signed-in user turns it on. Uses the account's own, already verified, email,
-- so no confirmation email is needed. Every daily email still has an unsubscribe link.

-- Returns 'on' or 'off' for the signed-in user.
create or replace function public.my_daily_email()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case when exists (
    select 1 from subscribers
    where lower(email) = lower((select email from auth.users where id = auth.uid()))
      and status = 'active'
  ) then 'on' else 'off' end;
$$;

-- Turns the daily email on or off for the signed-in user. Returns 'on' or 'off'.
create or replace function public.set_my_daily_email(p_on boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  account_email text;
begin
  select lower(email) into account_email from auth.users
    where id = auth.uid() and email is not null and email_confirmed_at is not null;
  if account_email is null then
    raise exception 'not_signed_in' using errcode = 'P0001';
  end if;
  if p_on then
    insert into subscribers (email, status, source, confirmed_at)
      values (account_email, 'active', 'account', now())
      on conflict ((lower(email))) do update
        set status = 'active', source = 'account', confirmed_at = now(), unsubscribed_at = null;
  else
    update subscribers set status = 'unsubscribed', unsubscribed_at = now()
      where lower(email) = account_email and status <> 'unsubscribed';
  end if;
  return case when p_on then 'on' else 'off' end;
end;
$$;

revoke all on function public.my_daily_email() from public, anon;
revoke all on function public.set_my_daily_email(boolean) from public, anon;
grant execute on function public.my_daily_email() to authenticated;
grant execute on function public.set_my_daily_email(boolean) to authenticated;
