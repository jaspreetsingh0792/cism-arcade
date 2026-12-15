-- The confirmation email pointed to "that day's full set of 20"; the daily quiz is now 10 a day
-- (/daily/<exam>/). Same function as 005 with that one line changed.
create or replace function public.send_confirmation(p_email text, p_token uuid)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  key text := (select decrypted_secret from vault.decrypted_secrets where name = 'brevo_api_key' limit 1);
  link text := 'https://securitycertprep.com/daily/confirm.html?t=' || p_token::text;
  html text;
begin
  if key is null then
    raise exception 'brevo_api_key is missing from the vault';
  end if;
  -- Same look as scripts/daily-email.mjs layout(): logo, white card with a blue hero, small footer.
  html := '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light only"><title>Confirm your daily CISM question</title></head>'
    || '<body style="margin:0;padding:0;background:#eef1f4;-webkit-text-size-adjust:100%">'
    || '<div style="display:none;max-height:0;overflow:hidden;opacity:0">One tap and the first question arrives tomorrow at 07:00.</div>'
    || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eef1f4"><tr><td align="center" style="padding:32px 16px">'
    || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">'
    || '<tr><td align="center" style="padding:0 0 20px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>'
    || '<td style="padding-right:10px"><img src="https://securitycertprep.com/assets/logo-120.png" width="36" height="36" alt="" style="display:block;border:0;border-radius:9px"></td>'
    || '<td style="font-family:-apple-system,BlinkMacSystemFont,''Segoe UI'',Roboto,Helvetica,Arial,sans-serif;font-size:19px;font-weight:800;letter-spacing:-0.01em;color:#14191e">SecurityCertPrep</td>'
    || '</tr></table></td></tr>'
    || '<tr><td style="background:#ffffff;border-radius:20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">'
    || '<tr><td style="padding:12px 12px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#1a3fa8;background-image:linear-gradient(135deg,#14191e 0%,#1d3a8f 55%,#2457d6 100%);border-radius:14px">'
    || '<tr><td align="center" style="padding:36px 28px 34px;font-family:-apple-system,BlinkMacSystemFont,''Segoe UI'',Roboto,Helvetica,Arial,sans-serif">'
    || '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="background:rgba(95,212,151,0.16);border:1px solid rgba(95,212,151,0.5);border-radius:999px;padding:6px 14px;font-size:13px;font-weight:700;color:#7fe0ad;letter-spacing:0.02em">One step left</td></tr></table>'
    || '<h1 style="margin:18px 0 0;font-size:24px;line-height:1.3;font-weight:800;letter-spacing:-0.01em;color:#ffffff">Confirm your daily CISM question</h1>'
    || '<p style="margin:10px 0 0;font-size:15px;line-height:1.5;color:#c7d6ff">One manager-level question every morning at 07:00.</p>'
    || '</td></tr></table></td></tr>'
    || '<tr><td style="padding:30px 36px 34px;font-family:-apple-system,BlinkMacSystemFont,''Segoe UI'',Roboto,Helvetica,Arial,sans-serif;color:#333c44">'
    || '<p style="margin:0 0 24px;font-size:16px;line-height:1.6">Tap the button to start. Each morning you get one question you can answer right in the email, with a link to that day''s 10 questions. You can unsubscribe from any email.</p>'
    || '<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td align="center" style="background:#2457d6;border-radius:12px">'
    || '<a href="' || link || '" style="display:inline-block;padding:15px 34px;font-family:-apple-system,BlinkMacSystemFont,''Segoe UI'',Roboto,Helvetica,Arial,sans-serif;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px">Confirm my subscription &rarr;</a>'
    || '</td></tr></table>'
    || '<p style="margin:22px 0 0;font-size:13px;line-height:1.5;color:#5a646d;text-align:center">If you didn''t sign up, ignore this email and you won''t hear from us again.</p>'
    || '</td></tr></table></td></tr>'
    || '<tr><td align="center" style="padding:24px 24px 0;font-family:-apple-system,BlinkMacSystemFont,''Segoe UI'',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;color:#7a848c">'
    || 'Unofficial practice. Not affiliated with or endorsed by ISACA. CISM® is an ISACA trademark.'
    || '</td></tr></table></td></tr></table></body></html>';
  perform net.http_post(
    url := 'https://api.brevo.com/v3/smtp/email',
    headers := jsonb_build_object('api-key', key, 'content-type', 'application/json', 'accept', 'application/json'),
    body := jsonb_build_object(
      'sender', jsonb_build_object('name', 'SecurityCertPrep', 'email', 'hello@securitycertprep.com'),
      'to', jsonb_build_array(jsonb_build_object('email', p_email)),
      'subject', 'Confirm your daily CISM question',
      'htmlContent', html,
      'tags', jsonb_build_array('confirm')
    )
  );
end;
$$;
revoke all on function public.send_confirmation(text, uuid) from public, anon, authenticated;

