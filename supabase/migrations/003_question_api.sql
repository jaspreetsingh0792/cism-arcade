-- Question banks served one question at a time (issue #7).
-- Run after 002_exam.sql, in the Supabase SQL editor.
--
-- The banks live in a private repo. Each deploy copies them into public.questions
-- with the service_role key (a GitHub secret). Browsers cannot read the table:
-- RLS is on and there is no policy. They can only call get_question(), one id
-- at a time, and each IP address is rate-limited.

create table if not exists public.questions (
  exam text not null,
  id text not null,
  body jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (exam, id)
);
alter table public.questions enable row level security;
revoke all on public.questions from anon, authenticated;

-- Per-IP counters for get_question. Old rows are deleted as new ones arrive.
create table if not exists public.question_hits (
  ip text not null,
  bucket timestamptz not null,
  n integer not null default 0,
  primary key (ip, bucket)
);
alter table public.question_hits enable row level security;
revoke all on public.question_hits from anon, authenticated;

-- Limits: 60 questions a minute and 1,500 a day per IP. A full mock is 150
-- questions over hours, so real study never gets near them. Copying the
-- ~20,000-question bank would take about two weeks per address.
create or replace function public.get_question(p_exam text, p_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  headers jsonb := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  addr text := coalesce(
    nullif(split_part(headers ->> 'cf-connecting-ip', ',', 1), ''),
    nullif(split_part(headers ->> 'x-forwarded-for', ',', 1), ''),
    'unknown');
  minute timestamptz := date_trunc('minute', now());
  per_minute integer;
  per_day integer;
  result jsonb;
begin
  insert into question_hits (ip, bucket, n) values (addr, minute, 1)
    on conflict (ip, bucket) do update set n = question_hits.n + 1
    returning n into per_minute;
  select coalesce(sum(n), 0) into per_day from question_hits
    where ip = addr and bucket > now() - interval '1 day';
  if per_minute > 60 or per_day > 1500 then
    raise exception 'rate_limited' using errcode = 'P0001', hint = 'Too many questions from this address. Try again later.';
  end if;
  delete from question_hits where bucket < now() - interval '2 days' and random() < 0.01;
  select body into result from questions where exam = p_exam and id = p_id;
  return result;
end;
$$;

revoke all on function public.get_question(text, text) from public;
grant execute on function public.get_question(text, text) to anon, authenticated;
