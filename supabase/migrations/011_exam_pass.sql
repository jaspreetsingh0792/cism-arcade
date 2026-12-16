-- Exam pass (paid tier) entitlements and its waitlist. Run after 010, in the Supabase SQL editor.
-- Payments are not connected yet: nothing writes entitlements except the owner (service_role),
-- and later the payment provider's webhook. Browsers can only read their own active passes.

create table if not exists public.entitlements (
  user_id uuid not null references auth.users (id) on delete cascade,
  exam text not null check (exam ~ '^[a-z0-9]{2,12}$'),  -- an exam id, or 'all'
  expires_at timestamptz not null,
  source text not null default 'manual',                 -- 'manual' now; the payment webhook later
  created_at timestamptz not null default now(),
  primary key (user_id, exam)
);
alter table public.entitlements enable row level security;
revoke all on public.entitlements from anon, authenticated;
grant select, insert, update, delete on public.entitlements to service_role;

-- The signed-in user's passes that have not expired.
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
revoke all on function public.my_entitlements() from public, anon;
grant execute on function public.my_entitlements() to authenticated;

-- Signed-in people who asked to hear when the exam pass opens. Clicks by guests are counted in Umami only.
create table if not exists public.pass_waitlist (
  user_id uuid not null references auth.users (id) on delete cascade,
  exam text not null check (exam ~ '^[a-z0-9]{2,12}$'),
  created_at timestamptz not null default now(),
  primary key (user_id, exam)
);
alter table public.pass_waitlist enable row level security;
revoke all on public.pass_waitlist from anon, authenticated;
grant select, delete on public.pass_waitlist to service_role;

-- Returns 'joined', or 'already' when this account is already on the list for that exam.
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
revoke all on function public.join_pass_waitlist(text) from public, anon;
grant execute on function public.join_pass_waitlist(text) to authenticated;
