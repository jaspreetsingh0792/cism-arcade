-- CISM Practice: accounts, attempts, mock sessions, private question banks, spaced repetition.
-- Run this once in the Supabase SQL editor (or via the Supabase CLI) after creating a project.
-- The anon key in the browser is public. These policies are what keep each person's rows private.
-- There is no policy that lets one signed-in user read another user's banks or attempts.

create extension if not exists pgcrypto;

create table if not exists public.attempts (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  question_id text not null,
  bank text not null,
  choice integer check (choice is null or choice between 0 and 3),
  choice_text text,
  correct boolean not null,
  time_ms integer,
  answered_at timestamptz not null,
  mode text not null,
  domain integer,
  topic text,
  tags text[] not null default '{}',
  changed boolean not null default false,
  skipped boolean not null default false,
  session_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists attempts_user_answered_idx
  on public.attempts (user_id, answered_at desc);

create table if not exists public.sessions (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  mode text not null,
  label text,
  started_at timestamptz not null,
  finished_at timestamptz,
  question_count integer not null,
  correct integer not null,
  time_ms integer,
  allotted_ms integer,
  bank text,
  created_at timestamptz not null default now()
);

create index if not exists sessions_user_idx
  on public.sessions (user_id, finished_at desc);

-- Private question banks. questions is a JSON array using the import schema.
-- Never grant a policy that selects banks for a role other than the owner.
create table if not exists public.banks (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  questions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists banks_user_idx on public.banks (user_id);

create table if not exists public.srs_states (
  user_id uuid not null references auth.users (id) on delete cascade,
  card_key text not null,
  ease real not null default 2.5,
  interval_days real not null default 0,
  due_at timestamptz not null default now(),
  reps integer not null default 0,
  lapses integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, card_key)
);

alter table public.attempts enable row level security;
alter table public.sessions enable row level security;
alter table public.banks enable row level security;
alter table public.srs_states enable row level security;

alter table public.attempts force row level security;
alter table public.sessions force row level security;
alter table public.banks force row level security;
alter table public.srs_states force row level security;

-- Owner-only policies. Drop first so this script can be re-run in a fresh editor session
-- after a partial apply. (PostgreSQL has no CREATE POLICY IF NOT EXISTS.)

drop policy if exists attempts_select_own on public.attempts;
drop policy if exists attempts_insert_own on public.attempts;
drop policy if exists attempts_update_own on public.attempts;
drop policy if exists attempts_delete_own on public.attempts;
create policy attempts_select_own on public.attempts
  for select to authenticated using (auth.uid() = user_id);
create policy attempts_insert_own on public.attempts
  for insert to authenticated with check (auth.uid() = user_id);
create policy attempts_update_own on public.attempts
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy attempts_delete_own on public.attempts
  for delete to authenticated using (auth.uid() = user_id);

drop policy if exists sessions_select_own on public.sessions;
drop policy if exists sessions_insert_own on public.sessions;
drop policy if exists sessions_update_own on public.sessions;
drop policy if exists sessions_delete_own on public.sessions;
create policy sessions_select_own on public.sessions
  for select to authenticated using (auth.uid() = user_id);
create policy sessions_insert_own on public.sessions
  for insert to authenticated with check (auth.uid() = user_id);
create policy sessions_update_own on public.sessions
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy sessions_delete_own on public.sessions
  for delete to authenticated using (auth.uid() = user_id);

drop policy if exists banks_select_own on public.banks;
drop policy if exists banks_insert_own on public.banks;
drop policy if exists banks_update_own on public.banks;
drop policy if exists banks_delete_own on public.banks;
create policy banks_select_own on public.banks
  for select to authenticated using (auth.uid() = user_id);
create policy banks_insert_own on public.banks
  for insert to authenticated with check (auth.uid() = user_id);
create policy banks_update_own on public.banks
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy banks_delete_own on public.banks
  for delete to authenticated using (auth.uid() = user_id);

drop policy if exists srs_select_own on public.srs_states;
drop policy if exists srs_insert_own on public.srs_states;
drop policy if exists srs_update_own on public.srs_states;
drop policy if exists srs_delete_own on public.srs_states;
create policy srs_select_own on public.srs_states
  for select to authenticated using (auth.uid() = user_id);
create policy srs_insert_own on public.srs_states
  for insert to authenticated with check (auth.uid() = user_id);
create policy srs_update_own on public.srs_states
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy srs_delete_own on public.srs_states
  for delete to authenticated using (auth.uid() = user_id);

-- The Data API uses the anon and authenticated roles. Guest visitors use anon and
-- get no grants here. Signed-in users use authenticated, and RLS still filters rows.
revoke all on table public.attempts from anon, public;
revoke all on table public.sessions from anon, public;
revoke all on table public.banks from anon, public;
revoke all on table public.srs_states from anon, public;

grant select, insert, update, delete on table public.attempts to authenticated;
grant select, insert, update, delete on table public.sessions to authenticated;
grant select, insert, update, delete on table public.banks to authenticated;
grant select, insert, update, delete on table public.srs_states to authenticated;
