// Sends the newest CISM daily set by email to confirmed subscribers (supabase/migrations/005_daily_email.sql).
// Runs from .github/workflows/daily-email.yml at 07:00 Amsterdam time.
//   node scripts/daily-email.mjs             send, if it is 07:00 or later in Amsterdam
//   node scripts/daily-email.mjs --force     send now, whatever the time
//   node scripts/daily-email.mjs --preview out.html   write the email to a file, send nothing
// Needs SUPABASE_SERVICE_ROLE_KEY and BREVO_API_KEY (GitHub secrets). Each subscriber gets a day once.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../js/config.js';
import { dailyCards } from './build-pages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://securitycertprep.com';
const SENDER = { name: 'SecurityCertPrep', email: 'hello@securitycertprep.com' };
const DAILY_CAP = 280; // Brevo's free plan sends 300 emails a day; leave room for confirmations.
const LETTERS = ['A', 'B', 'C', 'D'];

const esc = (text) => String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function latestDay(dir = path.join(ROOT, 'daily')) {
  const days = fs.readdirSync(dir).map((name) => name.match(/^day-(\d+)\.html$/)).filter(Boolean).map((m) => Number(m[1]));
  const day = Math.max(...days);
  const cards = dailyCards(fs.readFileSync(path.join(dir, `day-${day}.html`), 'utf8'));
  return { day, cards };
}

export function amsterdamHour(now = new Date()) {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', hour: '2-digit', hour12: false }).format(now));
}

export function emailFor({ day, cards }, token) {
  const q = cards[0];
  const link = (extra = '') => `${SITE}/daily/day-${day}.html?utm_source=email&utm_medium=daily&utm_campaign=day-${day}${extra}`;
  const unsubscribe = `${SITE}/daily/unsubscribe.html?t=${token}`;
  const topics = [...new Set(cards.map((c) => c.t))].join(', ');
  const options = q.choices.map((text, i) => `
        <tr><td style="padding:0 0 10px">
          <a href="${link(`&pick=${LETTERS[i]}`)}" style="display:block;padding:14px 16px;border:1px solid #d5dbe0;border-radius:12px;color:#14191e;text-decoration:none;font-size:16px;line-height:1.45;background:#ffffff">
            <strong style="display:inline-block;width:26px;color:#2457d6">${LETTERS[i]}</strong>${esc(text)}
          </a>
        </td></tr>`).join('');
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>CISM daily, day ${day}</title></head>
<body style="margin:0;padding:0;background:#f3f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#14191e">
  <div style="display:none;max-height:0;overflow:hidden">${esc(q.q)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f5f7"><tr><td align="center" style="padding:24px 12px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
      <tr><td style="padding:0 4px 12px;font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#2457d6">CISM daily · Day ${day}</td></tr>
      <tr><td style="background:#ffffff;border:1px solid #e3e7ea;border-top:4px solid #2457d6;border-radius:16px;padding:24px">
        <p style="margin:0 0 6px;font-size:13px;color:#5a646d">${esc(q.t)}${q.k ? ` · ${esc(q.k)}` : ''}</p>
        <h1 style="margin:0 0 18px;font-size:20px;line-height:1.4">${esc(q.q)}</h1>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${options}
        </table>
        <p style="margin:6px 0 0;font-size:14px;color:#5a646d">Tap an answer to see if you’re right, the trap and a memory hook.</p>
      </td></tr>
      <tr><td style="padding:20px 4px 0;font-size:15px;line-height:1.5">
        Then ${cards.length - 1} more on ${esc(topics)}.<br />
        <a href="${link()}" style="display:inline-block;margin-top:12px;background:#2457d6;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">Start all ${cards.length}</a>
      </td></tr>
      <tr><td style="padding:28px 4px 0;font-size:12px;line-height:1.6;color:#5a646d">
        You get this because you subscribed to the daily CISM question on securitycertprep.com.
        <a href="${unsubscribe}" style="color:#5a646d">Unsubscribe</a>.<br />
        Unofficial practice. Not affiliated with or endorsed by ISACA. CISM® is an ISACA trademark. All questions are original writing, not exam items.
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
  const text = `CISM daily, day ${day}\n\n${q.q}\n\n${q.choices.map((c, i) => `${LETTERS[i]}. ${c}\n${link(`&pick=${LETTERS[i]}`)}`).join('\n\n')}\n\nAll ${cards.length}: ${link()}\n\nUnsubscribe: ${unsubscribe}`;
  return { subject: `CISM day ${day}: ${q.q.length > 70 ? `${q.q.slice(0, 67)}…` : q.q}`, html, text, unsubscribe };
}

async function supabase(pathAndQuery, init = {}) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const res = await fetch(`${CONFIG.supabaseUrl}/rest/v1/${pathAndQuery}`, {
    ...init,
    headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json', ...init.headers }
  });
  if (!res.ok) throw new Error(`Supabase ${init.method || 'GET'} ${pathAndQuery.split('?')[0]}: HTTP ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

async function send(to, mail) {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: SENDER,
      to: [{ email: to }],
      subject: mail.subject,
      htmlContent: mail.html,
      textContent: mail.text,
      headers: { 'List-Unsubscribe': `<${mail.unsubscribe}>` },
      tags: ['daily']
    })
  });
  if (!res.ok) throw new Error(`Brevo HTTP ${res.status} ${await res.text()}`);
}

async function main(argv) {
  const latest = latestDay();
  const previewAt = argv.indexOf('--preview');
  if (previewAt >= 0) {
    const out = argv[previewAt + 1] || 'daily-email-preview.html';
    fs.writeFileSync(out, emailFor(latest, '00000000-0000-0000-0000-000000000000').html);
    console.log(`Preview of day ${latest.day} written to ${out}`);
    return;
  }
  if (!argv.includes('--force') && amsterdamHour() < 7) {
    console.log(`It is ${amsterdamHour()}:00 in Amsterdam; the daily email goes at 07:00. Nothing sent.`);
    return;
  }
  for (const name of ['SUPABASE_SERVICE_ROLE_KEY', 'BREVO_API_KEY']) if (!process.env[name]) throw new Error(`${name} is not set.`);
  const due = await supabase(`subscribers?status=eq.active&last_sent_day=lt.${latest.day}&select=id,email,token&order=confirmed_at.asc&limit=${DAILY_CAP}`);
  console.log(`Day ${latest.day}: ${due.length} subscriber(s) due.`);
  let sent = 0;
  let failed = 0;
  for (const row of due) {
    try {
      await send(row.email, emailFor(latest, row.token));
      await supabase(`subscribers?id=eq.${row.id}`, { method: 'PATCH', headers: { prefer: 'return=minimal' }, body: JSON.stringify({ last_sent_day: latest.day }) });
      sent += 1;
    } catch (error) {
      failed += 1;
      console.error(`Failed for subscriber ${row.id}: ${error.message}`);
    }
  }
  console.log(`Sent ${sent}, failed ${failed}.${due.length === DAILY_CAP ? ` Reached the cap of ${DAILY_CAP}; the rest get it on the next run. Time to upgrade the Brevo plan.` : ''}`);
  if (failed && !sent) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
