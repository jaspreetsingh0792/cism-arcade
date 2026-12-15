import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { amsterdamHour, dayNumber, emailFor, loadBanks, questionFor } from '../scripts/daily-email.mjs';
import { EXAMS } from '../js/domains.js';
import { dailyOrder, dailyPick } from '../js/daily-pick.js';
import { build } from '../scripts/build-pages.mjs';

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

const fakeBank = (exam, n = 30) => ({ questions: Array.from({ length: n }, (_, i) => ({ id: `${exam}-${String(i).padStart(3, '0')}`, topic: 'Topic', stem: `Question ${i} for ${exam}?`, options: ['One', 'Two', 'Three', 'Four'], answer: i % 4 })) });
const examOf = (id) => EXAMS.find((e) => e.id === id);

test('the daily email has one question per chosen exam, with an answer link per option and a personal unsubscribe link', () => {
  const items = ['cism', 'cisa'].map((id) => ({ exam: examOf(id), q: questionFor(fakeBank(id), 5) }));
  const mail = emailFor(items, '11111111-2222-3333-4444-555555555555', 5);
  for (const { exam, q } of items) {
    assert.ok(mail.html.includes(q.stem));
    for (const letter of ['A', 'B', 'C', 'D']) assert.match(mail.html, new RegExp(`answer\\.html\\?exam=${exam.id}&amp;id=${q.id}&amp;pick=${letter}|answer\\.html\\?exam=${exam.id}&id=${q.id}&pick=${letter}`));
  }
  assert.match(mail.subject, /^CISM \+ CISA daily: /);
  assert.match(mail.html, /\?exam=cism#\/account/, "account link keeps the exam");
  assert.match(mail.html, /unsubscribe\.html\?t=11111111-2222-3333-4444-555555555555/);
  assert.match(mail.text, /Unsubscribe: https:\/\/securitycertprep\.com\/daily\/unsubscribe\.html\?t=/);
  assert.match(mail.html, /Not affiliated with or endorsed by ISACA, ISC2 or CompTIA/);
  assert.doesNotMatch(mail.html, /Jaspreet/);
  assert.match(mail.html, /daily\/cisa\/\?utm_source=email/, "links to that exam's daily quiz");
  const one = emailFor([items[1]], 't', 5);
  assert.match(one.subject, /^CISA daily: /);
  assert.match(one.html, /CISA daily&nbsp;&middot;&nbsp;Day 5/);
});

test('each exam gets the same question for everyone on a day, and no repeat until the bank is used up', () => {
  const bank = fakeBank('cisa', 30);
  assert.equal(questionFor(bank, 3).id, questionFor(bank, 3).id);
  const order = dailyOrder(bank.questions);
  const seen = new Set([1, 2, 3].flatMap((day) => dailyPick(order, day)));
  assert.equal(seen.size, 30, '10 a day, no repeat until the bank is used up');
  for (const day of [1, 2, 9]) assert.equal(questionFor(bank, day).id, dailyPick(order, day)[0], "the email's question is question 1 of that day's quiz");
  assert.equal(dayNumber(new Date('2026-12-16T08:00:00Z')), 1);
  assert.equal(dayNumber(new Date('2026-12-16T23:30:00Z')), 2, 'counts days in Amsterdam time');
  assert.deepEqual([...loadBanks(['nope']).keys()], []);
});

test('the email waits for 07:00 Amsterdam time in summer and winter', () => {
  assert.equal(amsterdamHour(new Date('2026-01-15T06:00:00Z')), 7);
  assert.equal(amsterdamHour(new Date('2026-07-15T05:00:00Z')), 7);
  assert.equal(amsterdamHour(new Date('2026-01-15T05:00:00Z')), 6);
  const workflow = read('.github/workflows/daily-email.yml');
  assert.match(workflow, /cron: "0 5 \* \* \*"/);
  assert.match(workflow, /cron: "0 6 \* \* \*"/);
  assert.match(workflow, /BREVO_API_KEY: \$\{\{ secrets\.BREVO_API_KEY \}\}/);
  assert.match(workflow, /uses: \.\/\.github\/actions\/banks/);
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

test('the account page shows a daily email switch for the selected exam, off unless the user turns it on', async () => {
  const { viewAccount } = await import('../js/views.js');
  const base = { authEnabled: true, user: { email: 'a@example.com' }, accountMessage: '', exam: examOf('cisa') };
  assert.doesNotMatch(viewAccount({ ...base, dailyEmail: null }), /data-act="daily-email"/, 'hidden when the switch could not load');
  const off = viewAccount({ ...base, dailyEmail: [] });
  assert.match(off, /Daily CISA question by email/);
  assert.match(off, /data-act="daily-email" data-on="1"[^>]*>Turn on daily CISA email</);
  const on = viewAccount({ ...base, dailyEmail: ['cism', 'cisa'] });
  assert.match(on, /data-act="daily-email" data-on="0"[^>]*>Turn off daily CISA email</);
  assert.match(on, /You also get CISM\./);
  assert.doesNotMatch(viewAccount({ ...base, user: null, dailyEmail: [] }), /daily-email/, 'not shown when signed out');
});

test('the answer page shows the verdict, the trap and the hook for the pick from the email', async () => {
  const { answerView } = await import('../js/daily-answer.js');
  const q = { stem: 'Which risk?', topic: 'Audit risk', options: ['A1', 'B1', 'C1', 'D1'], answer: 2, explanation: 'Because.', trap: 'Trap text', hook: 'Hook text' };
  const wrong = answerView(examOf('cisa'), q, 'B', 'https://securitycertprep.com/daily/answer.html?exam=cisa&id=x&pick=B');
  assert.match(wrong, /The best answer is C/);
  assert.match(wrong, /Trap text/);
  assert.match(wrong, /Practise more CISA/);
  assert.match(wrong, /href="\.\.\/\?exam=cisa#\/account">Daily email settings/, "settings opens on the same exam");
  assert.match(answerView(examOf('cisa'), q, 'C', 'https://x/daily/answer.html?exam=cisa&id=x'), /✓<\/span> Right\./);
  const open = answerView(examOf('cisa'), q, '', 'https://x/daily/answer.html?exam=cisa&id=x');
  assert.match(open, /href="\/daily\/answer\.html\?exam=cisa&amp;id=x&amp;pick=A"/);
  assert.doesNotMatch(open, /Trap text/, 'no spoilers before a pick');
});

test('only signed-in users can use the daily email switch, and only for their own verified address', () => {
  const sql = read('supabase/migrations/007_daily_email_exams.sql');
  assert.match(sql, /revoke all on function public\.set_my_daily_email\(text, boolean\) from public, anon/);
  assert.match(sql, /grant execute on function public\.set_my_daily_email\(text, boolean\) to authenticated/);
  assert.match(sql, /where id = auth\.uid\(\) and email is not null and email_confirmed_at is not null/);
  assert.match(sql, /if not exists \(select 1 from questions where exam = p_exam\)/);
  assert.doesNotMatch(sql, /p_email/, 'the switch never takes an address from the browser');
});

test('the confirmation email points to the day’s 10 questions (010)', () => {
  const sql = read('supabase/migrations/010_confirm_email_10.sql');
  assert.match(sql, /create or replace function public\.send_confirmation\(p_email text, p_token uuid\)/);
  assert.match(sql, /with a link to that day''s 10 questions\./);
  assert.doesNotMatch(sql.split('\n').filter((l) => !l.startsWith('--')).join('\n'), /set of 20/);
  assert.match(sql, /revoke all on function public\.send_confirmation\(text, uuid\) from public, anon, authenticated;/);
});

test('all daily schedules cover every domain daily and use the entire bank', () => {
  for (const exam of EXAMS) {
    const bank = JSON.parse(read(exam.data));
    const domains = new Map(bank.questions.map(q => [q.id, q.domain]));
    const order = dailyOrder(bank.questions);
    assert.equal(new Set(order).size, domains.size, exam.id);
    for (let day = 0; day <= order.length / 10 + 1; day++) {
      const ids = dailyPick(order, day);
      assert.equal(new Set(ids).size, 10, exam.id);
      assert.equal(new Set(ids.map(id => domains.get(id))).size, exam.domains.length, exam.id);
    }
    assert.equal(questionFor(bank, 10).id, dailyPick(order, 10)[0]);
  }
});
