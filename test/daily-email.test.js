import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { amsterdamHour, emailFor, latestDay } from '../scripts/daily-email.mjs';
import { build } from '../scripts/build-pages.mjs';

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

test('the daily email shows question 1 with an answer link per option and a personal unsubscribe link', () => {
  const latest = latestDay();
  const mail = emailFor(latest, '11111111-2222-3333-4444-555555555555');
  for (const letter of ['A', 'B', 'C', 'D']) assert.match(mail.html, new RegExp(`day-${latest.day}\\.html\\?[^"]*pick=${letter}`));
  assert.ok(mail.html.includes(latest.cards[0].q.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')));
  assert.match(mail.html, /unsubscribe\.html\?t=11111111-2222-3333-4444-555555555555/);
  assert.match(mail.text, /Unsubscribe: https:\/\/securitycertprep\.com\/daily\/unsubscribe\.html\?t=/);
  assert.match(mail.html, /Not affiliated with or endorsed by ISACA/);
  assert.ok(mail.subject.length <= 90);
});

test('the email waits for 07:00 Amsterdam time in summer and winter', () => {
  assert.equal(amsterdamHour(new Date('2026-01-15T06:00:00Z')), 7);
  assert.equal(amsterdamHour(new Date('2026-07-15T05:00:00Z')), 7);
  assert.equal(amsterdamHour(new Date('2026-01-15T05:00:00Z')), 6);
  const workflow = read('.github/workflows/daily-email.yml');
  assert.match(workflow, /cron: "0 5 \* \* \*"/);
  assert.match(workflow, /cron: "0 6 \* \* \*"/);
  assert.match(workflow, /BREVO_API_KEY: \$\{\{ secrets\.BREVO_API_KEY \}\}/);
});

test('daily pages offer the sign-up; confirm and unsubscribe pages are built but not indexed', () => {
  const files = build();
  assert.match(files.get('daily/day-1.html'), /<form class="d-sub" data-sub="hero"/);
  assert.match(files.get('daily/day-1.html'), /js\/daily-subscribe\.js/);
  for (const name of ['confirm', 'unsubscribe']) {
    const html = files.get(`daily/${name}.html`);
    assert.match(html, /noindex, nofollow/);
    assert.match(html, new RegExp(`data-mail="${name}"`));
    assert.doesNotMatch(files.get('sitemap.xml'), new RegExp(`daily/${name}\\.html`));
  }
});

test('subscribers are private: browsers only get the three functions', () => {
  const sql = read('supabase/migrations/005_daily_email.sql');
  assert.match(sql, /alter table public\.subscribers enable row level security/);
  assert.match(sql, /revoke all on public\.subscribers from anon, authenticated/);
  assert.doesNotMatch(sql, /create policy/i);
  assert.match(sql, /revoke all on function public\.send_confirmation\(text, uuid\) from public, anon, authenticated/);
  assert.match(sql, /grant select, update on public\.subscribers to service_role/);
  assert.doesNotMatch(sql, /return 'active';/, 'subscribe never reveals whether an address is on the list');
});

test('the account page shows the daily email switch, off unless the user turns it on', async () => {
  const { viewAccount } = await import('../js/views.js');
  const base = { authEnabled: true, user: { email: 'a@example.com' }, accountMessage: '' };
  assert.doesNotMatch(viewAccount({ ...base, dailyEmail: null }), /data-act="daily-email"/, 'hidden when the switch could not load');
  const off = viewAccount({ ...base, dailyEmail: 'off' });
  assert.match(off, /data-act="daily-email" data-on="1"[^>]*>Turn on daily email</);
  assert.match(off, /Off\./);
  const on = viewAccount({ ...base, dailyEmail: 'on' });
  assert.match(on, /data-act="daily-email" data-on="0"[^>]*>Turn off daily email</);
  assert.match(on, /unsubscribe link/);
  assert.doesNotMatch(viewAccount({ ...base, user: null, dailyEmail: 'off' }), /daily-email/, 'not shown when signed out');
});

test('only signed-in users can use the daily email switch, and only for their own verified address', () => {
  const sql = read('supabase/migrations/006_account_daily_email.sql');
  assert.match(sql, /revoke all on function public\.set_my_daily_email\(boolean\) from public, anon/);
  assert.match(sql, /grant execute on function public\.set_my_daily_email\(boolean\) to authenticated/);
  assert.match(sql, /where id = auth\.uid\(\) and email is not null and email_confirmed_at is not null/);
  assert.doesNotMatch(sql, /p_email/, 'the switch never takes an address from the browser');
});
