-- Feedback from the site's Feedback page. Run after 007, in the Supabase SQL editor.
-- Anyone can send feedback (guests too); nobody can read it from the browser.
-- Read it in the Supabase dashboard: Table Editor → feedback.

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('idea', 'problem', 'question', 'other')),
  message text not null,
  email text,
  exam text,
  page text,
  user_id uuid
);
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;
grant select, update, delete on public.feedback to service_role;

create table if not exists public.feedback_hits (
  ip text not null,
  bucket timestamptz not null,
  n integer not null default 0,
  primary key (ip, bucket)
);
alter table public.feedback_hits enable row level security;
revoke all on public.feedback_hits from anon, authenticated;

-- Returns 'sent' or 'invalid'; raises rate_limited after 5 messages an hour from one address.
create or replace function public.send_feedback(p_kind text, p_message text, p_email text default null, p_exam text default null, p_page text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  headers jsonb := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  addr text := coalesce(nullif(split_part(headers ->> 'cf-connecting-ip', ',', 1), ''), nullif(split_part(headers ->> 'x-forwarded-for', ',', 1), ''), 'unknown');
  hour timestamptz := date_trunc('hour', now());
  hits integer;
  body text := trim(coalesce(p_message, ''));
  reply text := nullif(lower(trim(coalesce(p_email, ''))), '');
begin
  if p_kind not in ('idea', 'problem', 'question', 'other') or length(body) < 3 or length(body) > 4000 then
    return 'invalid';
  end if;
  if reply is not null and (length(reply) > 254 or reply !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$') then
    return 'invalid';
  end if;
  insert into feedback_hits (ip, bucket, n) values (addr, hour, 1)
    on conflict (ip, bucket) do update set n = feedback_hits.n + 1 returning n into hits;
  if hits > 5 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  delete from feedback_hits where bucket < now() - interval '1 day' and random() < 0.05;
  insert into feedback (kind, message, email, exam, page, user_id)
    values (p_kind, body, reply, left(p_exam, 20), left(p_page, 200), auth.uid());
  return 'sent';
end;
$$;

revoke all on function public.send_feedback(text, text, text, text, text) from public;
grant execute on function public.send_feedback(text, text, text, text, text) to anon, authenticated;
