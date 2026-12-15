import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EXAMS } from '../js/domains.js';

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const cisa = EXAMS.find((e) => e.id === 'cisa');

test('the feedback page has a form guests can use, and fills in a signed-in email', async () => {
  const { viewFeedback } = await import('../js/views.js');
  const guest = viewFeedback({ exam: cisa, feedback: {} });
  assert.match(guest, /<form[^>]*data-act="feedback"/);
  assert.match(guest, /name="kind"/);
  assert.match(guest, /<textarea name="message"[^>]*required/);
  assert.match(guest, /name="email"[^>]*value=""/);
  assert.match(guest, /exam you had open \(CISA\)\. Nothing else/);
  const signedIn = viewFeedback({ exam: cisa, feedback: {}, user: { email: 'a@example.com' } });
  assert.match(signedIn, /value="a@example\.com"/);
  assert.match(signedIn, /and your account/);
});

test('the feedback page keeps the draft on an error and thanks the sender after', async () => {
  const { viewFeedback } = await import('../js/views.js');
  const failed = viewFeedback({ exam: cisa, feedback: { kind: 'problem', message: 'Q12 <b>', error: 'Could not send' } });
  assert.match(failed, /Could not send/);
  assert.match(failed, /Q12 &lt;b&gt;<\/textarea>/);
  assert.match(failed, /value="problem" selected/);
  const sent = viewFeedback({ exam: cisa, feedback: { sent: true, replyTo: 'a@example.com' } });
  assert.match(sent, /Thanks, we got it/);
  assert.match(sent, /write to a@example\.com/);
  assert.doesNotMatch(sent, /<form/);
});

test('feedback is write-only from the browser and rate limited', () => {
  const sql = read('supabase/migrations/008_feedback.sql');
  assert.match(sql, /revoke all on public\.feedback from anon, authenticated/);
  assert.match(sql, /grant execute on function public\.send_feedback\(text, text, text, text, text\) to anon, authenticated/);
  assert.match(sql, /if hits > 5 then/);
  assert.match(sql, /security definer/);
});

test('Feedback is in the menu and the footers', () => {
  assert.match(read('js/views.js'), /\['feedback', 'Feedback'\]/);
  assert.match(read('index.html'), /href="#\/feedback">Feedback</);
  assert.match(read('scripts/build-pages.mjs'), /href="\$\{up\}#\/feedback">Feedback</);
  assert.match(read('privacy.html'), /<h2>Feedback<\/h2>/);
});

test('new feedback is emailed to hello@ and the alert stays private', () => {
  const sql = read('supabase/migrations/009_feedback_alert.sql');
  assert.match(sql, /perform notify_feedback\(saved\)/);
  assert.match(sql, /'to', jsonb_build_array\(jsonb_build_object\('email', 'hello@securitycertprep\.com'\)\)/);
  assert.match(sql, /revoke all on function public\.notify_feedback\(public\.feedback\) from public, anon, authenticated/);
  assert.match(sql, /exception when others then/, 'a failed email must not lose the feedback');
  assert.match(sql, /if hits > 5 then/, 'the rate limit from 008 is kept');
  assert.match(read('privacy.html'), /emailed to our own inbox through Brevo/);
});
