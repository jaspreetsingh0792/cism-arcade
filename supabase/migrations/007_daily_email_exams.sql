-- Daily email for any exam, not only CISM. Run after 006, in the Supabase SQL editor.
-- Each subscriber has a list of exams; the daily email has one question for each.
-- Sign-ups from the CISM daily pages get {cism}. The Account page switch adds or removes
-- the exam the user has picked. Sending is tracked by date, so each person gets one email a day.

alter table public.subscribers add column if not exists exams text[] not null default '{cism}';
alter table public.subscribers add column if not exists last_sent_on date;

-- The account switch now works per exam, so the 006 versions are replaced.
drop function if exists public.my_daily_email();
drop function if exists public.set_my_daily_email(boolean);

-- The exams the signed-in user gets by email; empty when the daily email is off.
create or replace function public.my_daily_email()
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select exams from subscribers
    where lower(email) = lower((select email from auth.users where id = auth.uid()))
      and status = 'active'
  ), '{}');
$$;

-- Adds (p_on) or removes one exam for the signed-in user's own verified email.
-- Returns the exams they now get. Removing the last exam turns the email off.
create or replace function public.set_my_daily_email(p_exam text, p_on boolean)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  account_email text;
  sub subscribers%rowtype;
  next_exams text[];
begin
  select lower(email) into account_email from auth.users
    where id = auth.uid() and email is not null and email_confirmed_at is not null;
  if account_email is null then
    raise exception 'not_signed_in' using errcode = 'P0001';
  end if;
  if not exists (select 1 from questions where exam = p_exam) then
    raise exception 'unknown_exam' using errcode = 'P0001';
  end if;
  select * into sub from subscribers where lower(email) = account_email;
  if not found then
    if not p_on then
      return '{}';
    end if;
    insert into subscribers (email, status, source, confirmed_at, exams)
      values (account_email, 'active', 'account', now(), array[p_exam]);
    return array[p_exam];
  end if;
  if sub.status = 'active' then
    next_exams := array_remove(sub.exams, p_exam);
  else
    next_exams := '{}';
  end if;
  if p_on then
    next_exams := next_exams || p_exam;
  end if;
  if cardinality(next_exams) = 0 then
    update subscribers set status = 'unsubscribed', unsubscribed_at = now() where id = sub.id;
  else
    update subscribers
      set exams = next_exams, status = 'active', source = coalesce(source, 'account'),
          confirmed_at = coalesce(confirmed_at, now()), unsubscribed_at = null
      where id = sub.id;
  end if;
  return next_exams;
end;
$$;

revoke all on function public.my_daily_email() from public, anon;
revoke all on function public.set_my_daily_email(text, boolean) from public, anon;
grant execute on function public.my_daily_email() to authenticated;
grant execute on function public.set_my_daily_email(text, boolean) to authenticated;
