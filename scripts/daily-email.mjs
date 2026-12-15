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

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

// The shared look of SecurityCertPrep emails: logo, white card with a blue hero, small footer.
// supabase/migrations/005_daily_email.sql builds the confirmation email with the same markup.
export function layout({ title, preheader, badge, heading, sub = '', body, footer }) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="color-scheme" content="light only" /><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#eef1f4;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eef1f4"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">
  <tr><td align="center" style="padding:0 0 20px">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
      <td style="padding-right:10px"><img src="${SITE}/assets/logo-120.png" width="36" height="36" alt="" style="display:block;border:0;border-radius:9px" /></td>
      <td style="font-family:${FONT};font-size:19px;font-weight:800;letter-spacing:-0.01em;color:#14191e">SecurityCertPrep</td>
    </tr></table>
  </td></tr>
  <tr><td style="background:#ffffff;border-radius:20px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr><td style="padding:12px 12px 0">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#1a3fa8;background-image:linear-gradient(135deg,#14191e 0%,#1d3a8f 55%,#2457d6 100%);border-radius:14px">
          <tr><td align="center" style="padding:36px 28px 34px;font-family:${FONT}">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
              <td style="background:rgba(95,212,151,0.16);border:1px solid rgba(95,212,151,0.5);border-radius:999px;padding:6px 14px;font-size:13px;font-weight:700;color:#7fe0ad;letter-spacing:0.02em">${badge}</td>
            </tr></table>
            <h1 style="margin:18px 0 0;font-size:24px;line-height:1.3;font-weight:800;letter-spacing:-0.01em;color:#ffffff">${heading}</h1>${sub ? `
            <p style="margin:10px 0 0;font-size:15px;line-height:1.5;color:#c7d6ff">${sub}</p>` : ''}
          </td></tr>
        </table>
      </td></tr>
      <tr><td style="padding:30px 36px 34px;font-family:${FONT};color:#333c44">${body}
      </td></tr>
    </table>
  </td></tr>
  <tr><td align="center" style="padding:24px 24px 0;font-family:${FONT};font-size:12px;line-height:1.6;color:#7a848c">${footer}</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

export function button(href, label) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr>
          <td align="center" style="background:#2457d6;border-radius:12px"><a href="${href}" style="display:inline-block;padding:15px 34px;font-family:${FONT};font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px">${label}</a></td>
        </tr></table>`;
}

export function emailFor({ day, cards }, token) {
  const q = cards[0];
  const link = (extra = '') => `${SITE}/daily/day-${day}.html?utm_source=email&utm_medium=daily&utm_campaign=day-${day}${extra}`;
  const unsubscribe = `${SITE}/daily/unsubscribe.html?t=${token}`;
  const topics = [...new Set(cards.map((c) => c.t))].join(', ');
  const options = q.choices.map((text, i) => `
          <tr><td style="padding:0 0 10px">
            <a href="${link(`&pick=${LETTERS[i]}`)}" style="display:block;border:1px solid #d5dbe0;border-radius:12px;background:#ffffff;text-decoration:none">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
                <td width="44" valign="top" style="padding:13px 0 13px 14px"><div style="width:30px;height:30px;border-radius:999px;background:#e8eefc;color:#2457d6;font-family:${FONT};font-size:14px;font-weight:800;line-height:30px;text-align:center">${LETTERS[i]}</div></td>
                <td valign="middle" style="padding:13px 16px 13px 4px;font-family:${FONT};font-size:15px;line-height:1.45;color:#14191e">${esc(text)}</td>
              </tr></table>
            </a>
          </td></tr>`).join('');
  const html = layout({
    title: `CISM daily, day ${day}`,
    preheader: q.q,
    badge: `CISM daily&nbsp;&middot;&nbsp;Day ${day}`,
    heading: esc(q.q),
    sub: `${esc(q.t)}${q.k ? ` &middot; ${esc(q.k)}` : ''}`,
    body: `
        <p style="margin:0 0 14px;font-size:13px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#2457d6">Tap your answer</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${options}
        </table>
        <p style="margin:6px 0 0;font-size:14px;line-height:1.5;color:#5a646d">You’ll see if you’re right, the trap in the wrong options and a memory hook.</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 24px;border-top:1px solid #e3e7eb"><tr><td style="font-size:0;line-height:0">&nbsp;</td></tr></table>
        <p style="margin:0 0 18px;font-size:16px;line-height:1.55;text-align:center">Then <strong style="color:#14191e">${cards.length - 1} more</strong> on ${esc(topics)}.</p>
        ${button(link(), `Start all ${cards.length} &rarr;`)}`,
    footer: `You get this because you subscribed to the daily CISM question on <a href="${SITE}" style="color:#5a646d">securitycertprep.com</a>. <a href="${unsubscribe}" style="color:#5a646d">Unsubscribe</a>.<br />
    Unofficial practice. Not affiliated with or endorsed by ISACA. CISM® is an ISACA trademark. All questions are original writing, not exam items.`
  });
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
