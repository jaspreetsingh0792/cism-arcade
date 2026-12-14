// Daily question by email: sign-up forms (form[data-sub]) and the confirm / unsubscribe pages.
// Talks only to the Supabase functions from supabase/migrations/005_daily_email.sql.
import { CONFIG } from './config.js';

async function rpc(name, args) {
  const res = await fetch(`${CONFIG.supabaseUrl}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: CONFIG.supabaseAnonKey, authorization: `Bearer ${CONFIG.supabaseAnonKey}`, 'content-type': 'application/json' },
    body: JSON.stringify(args)
  });
  const text = await res.text();
  if (!res.ok) throw new Error(/rate_limited/.test(text) ? 'rate_limited' : `HTTP ${res.status}`);
  return JSON.parse(text);
}

function say(el, text, tone) {
  if (!el) return;
  el.textContent = text;
  el.dataset.tone = tone;
}

document.addEventListener('submit', async (event) => {
  const form = event.target.closest('form[data-sub]');
  if (!form) return;
  event.preventDefault();
  const msg = form.querySelector('.d-sub-msg');
  const email = form.email.value.trim();
  if (form.website.value) return say(msg, 'Check your inbox to confirm.', 'ok'); // bot filled the hidden field
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return say(msg, 'That email address doesn’t look right.', 'bad');
  const button = form.querySelector('button');
  button.disabled = true;
  say(msg, 'Sending…', '');
  try {
    const result = await rpc('subscribe', { p_email: email, p_source: `daily-${form.dataset.sub}` });
    if (result === 'invalid') say(msg, 'That email address doesn’t look right.', 'bad');
    else {
      say(msg, `Check ${email} for a confirmation link. Already subscribed? Then you’re all set.`, 'ok');
      form.email.value = '';
      window.umami?.track?.('daily-subscribe', { source: form.dataset.sub });
    }
  } catch (error) {
    say(msg, error.message === 'rate_limited' ? 'Too many sign-ups from here. Try again in an hour.' : 'That didn’t go through. Try again in a moment.', 'bad');
  } finally {
    button.disabled = false;
  }
});

document.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-mail]');
  if (!button) return;
  const msg = document.querySelector('.d-sub-msg');
  const token = new URLSearchParams(location.search).get('t') || '';
  if (!/^[0-9a-f-]{36}$/i.test(token)) return say(msg, 'This link is incomplete. Open it again from the email.', 'bad');
  button.disabled = true;
  try {
    if (button.dataset.mail === 'confirm') {
      const result = await rpc('confirm_subscription', { p_token: token });
      if (result === 'active') { say(msg, 'You’re in. Your first question arrives tomorrow at 07:00 Amsterdam time.', 'ok'); button.hidden = true; window.umami?.track?.('daily-confirm'); }
      else if (result === 'unsubscribed') say(msg, 'This address unsubscribed. Sign up again on any daily quiz page.', 'bad');
      else say(msg, 'We couldn’t find this sign-up. Sign up again on any daily quiz page.', 'bad');
    } else {
      const result = await rpc('unsubscribe', { p_token: token });
      if (result === 'unsubscribed') { say(msg, 'Done. You won’t get the daily question any more.', 'ok'); button.hidden = true; }
      else say(msg, 'We couldn’t find this subscription. It may already be removed.', 'bad');
    }
  } catch {
    say(msg, 'That didn’t go through. Try again in a moment.', 'bad');
  } finally {
    button.disabled = false;
  }
});
