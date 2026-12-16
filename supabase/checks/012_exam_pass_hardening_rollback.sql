-- Rollback for 012_exam_pass_hardening.sql: drops the two constraints and the request counter, and
-- restores the 011 function bodies. Waitlist and entitlement rows are not touched. Grants are the same in 011 and 012.

begin;

alter table public.entitlements drop constraint if exists entitlements_exam_supported;
alter table public.pass_waitlist drop constraint if exists pass_waitlist_exam_supported;

create or replace function public.my_entitlements()
returns table (exam text, expires_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select e.exam, e.expires_at from public.entitlements e
  where e.user_id = auth.uid() and e.expires_at > now();
$$;

create or replace function public.join_pass_waitlist(p_exam text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  added integer;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if p_exam is null or p_exam !~ '^[a-z0-9]{2,12}$' then raise exception 'invalid exam'; end if;
  insert into public.pass_waitlist (user_id, exam) values (auth.uid(), p_exam) on conflict do nothing;
  get diagnostics added = row_count;
  return case when added = 1 then 'joined' else 'already' end;
end;
$$;

revoke all on function public.my_entitlements() from public, anon;
grant execute on function public.my_entitlements() to authenticated;
revoke all on function public.join_pass_waitlist(text) from public, anon;
grant execute on function public.join_pass_waitlist(text) to authenticated;

-- After the 011 function no longer uses it.
drop table if exists public.pass_waitlist_hits;

commit;
