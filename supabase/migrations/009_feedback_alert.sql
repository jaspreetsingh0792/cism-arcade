-- Email alert for new feedback. Run after 008, in the Supabase SQL editor.
-- Each message sent from the Feedback page is emailed to hello@securitycertprep.com
-- through Brevo (same Vault key as 005). Reply-To is the sender's address when they gave one.
-- If the email fails, the feedback is still saved.

create or replace function public.notify_feedback(f public.feedback)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  key text := (select decrypted_secret from vault.decrypted_secrets where name = 'brevo_api_key' limit 1);
  label text := case f.kind when 'idea' then 'Idea' when 'problem' then 'Problem' when 'question' then 'Question looks wrong' else 'Other' end;
  body jsonb;
begin
  if key is null then
    return;
  end if;
  body := jsonb_build_object(
    'sender', jsonb_build_object('name', 'SecurityCertPrep feedback', 'email', 'hello@securitycertprep.com'),
    'to', jsonb_build_array(jsonb_build_object('email', 'hello@securitycertprep.com')),
    'subject', 'New feedback: ' || label || coalesce(' (' || upper(f.exam) || ')', '') || ' – ' || left(regexp_replace(f.message, '\s+', ' ', 'g'), 60),
    'textContent',
      f.message || E'\n\n---\n'
      || 'Type: ' || label || E'\n'
      || 'Exam: ' || coalesce(f.exam, '-') || E'\n'
      || 'Page: ' || coalesce(f.page, '-') || E'\n'
      || 'Reply to: ' || coalesce(f.email, 'no email given') || E'\n'
      || 'Signed in: ' || case when f.user_id is null then 'no' else 'yes' end || E'\n'
      || 'Sent: ' || to_char(f.created_at at time zone 'Europe/Amsterdam', 'YYYY-MM-DD HH24:MI') || ' Amsterdam' || E'\n'
      || 'All feedback: Supabase → Table Editor → feedback'
  );
  if f.email is not null then
    body := body || jsonb_build_object('replyTo', jsonb_build_object('email', f.email));
  end if;
  perform net.http_post(
    url := 'https://api.brevo.com/v3/smtp/email',
    headers := jsonb_build_object('api-key', key, 'content-type', 'application/json', 'accept', 'application/json'),
    body := body
  );
exception when others then
  return;
end;
$$;

revoke all on function public.notify_feedback(public.feedback) from public, anon, authenticated;

-- Same as 008, plus the alert after the insert.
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
  saved feedback;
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
    values (p_kind, body, reply, left(p_exam, 20), left(p_page, 200), auth.uid())
    returning * into saved;
  perform notify_feedback(saved);
  return 'sent';
end;
$$;

revoke all on function public.send_feedback(text, text, text, text, text) from public;
grant execute on function public.send_feedback(text, text, text, text, text) to anon, authenticated;
