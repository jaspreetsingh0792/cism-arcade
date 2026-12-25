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

test('each session question has a report link that opens a form in place', async () => {
  const { viewSession } = await import('../js/views.js');
  const question = { id: 'cism-x-1', domain: 'governance', stem: 'Which is first?', options: ['A1', 'B1', 'C1', 'D1'], answer: 1, explanation: 'Because.' };
  const session = { mode: 'practice', label: 'Practice', phase: 'ask', index: 0, questions: [question], selected: null, selections: [] };
  const closed = viewSession(session, Date.now());
  assert.match(closed, /data-act="report-open">Report this question</);
  assert.doesNotMatch(closed, /data-act="report"/);
  const open = viewSession(session, Date.now(), { id: 'cism-x-1', detail: 'Should be <C>' });
  assert.match(open, /<form class="report-form stack" data-act="report">/);
  assert.match(open, /<select name="reason" required ><option value="">Choose a reason<\/option>/, 'no reason is preselected');
  assert.doesNotMatch(open, /<option value="\w+" selected>/);
  assert.match(open, /type="email" name="email"[^>]*value=""/, 'guests can leave an email for a reply');
  const typed = viewSession(session, Date.now(), { id: 'cism-x-1', reason: 'typo', email: 'a@example.com' });
  assert.match(typed, /value="typo" selected/);
  assert.match(typed, /name="email"[^>]*value="a@example\.com"/, 'keeps the email across redraws');
  assert.match(viewSession(session, Date.now(), { id: 'cism-x-1', sent: true, replyTo: 'a@example.com' }), /We’ll reply to a@example\.com\./);
  assert.match(open, /Should be &lt;C&gt;<\/textarea>/, 'keeps the typed detail across redraws');
  assert.match(open, /data-act="report-cancel"/);
  assert.match(viewSession(session, Date.now(), { id: 'cism-x-1', sent: true }), /Thanks\. We’ll check this question\./);
  assert.match(viewSession(session, Date.now(), { id: 'another-question' }), /data-act="report-open"/, 'a report for another question does not carry over');
});

test('the feedback page knows which question a report link is about', async () => {
  const { viewFeedback } = await import('../js/views.js');
  const html = viewFeedback({ exam: cisa, feedback: {}, reportRef: 'cisa-d1-001' });
  assert.match(html, /About question cisa-d1-001 \(CISA\)/);
  assert.match(html, /value="question" selected/);
});

test('daily and answer pages link to a report for their question', async () => {
  const { answerView } = await import('../js/daily-answer.js');
  const q = { id: 'cisa-d1-001', stem: 'Which risk?', topic: 'Audit risk', options: ['A1', 'B1', 'C1', 'D1'], answer: 2, explanation: 'Because.' };
  assert.match(answerView(cisa, q, 'C', 'https://x/daily/answer.html?exam=cisa&id=cisa-d1-001'), /href="\.\.\/\?exam=cisa#\/feedback\?report=cisa-d1-001">Report this question/);
  assert.match(read('js/daily-quiz.js'), /#\/feedback\?report=\$\{encodeURIComponent\(LIVE \? q\.bankId : `daily-day-\$\{DAY\}-q\$\{state\.ix \+ 1\}`\)\}/);
});

test('brand posts fit X and Bluesky, carry a link facet, and only post after owner approval', async () => {
  const { postText, fits, textFromIssue, blueskyFacets, oauthHeader, publish, MARKER } = await import('../scripts/social-post.mjs');
  const exam = EXAMS.find((e) => e.id === 'cissp');
  const long = { stem: 'Which of the following '.repeat(30) + 'is BEST?', options: ['One', 'Two', 'Three', 'Four'], answer: 1 };
  const short = { stem: 'Which control is detective?', options: ['Firewall', 'Log review', 'Fence', 'Policy'], answer: 1 };
  for (const q of [long, short]) {
    const text = postText(exam, q);
    assert.ok(fits(text), text);
    assert.match(text, /https:\/\/securitycertprep\.com\/daily\/cissp\/$/);
  }
  assert.match(postText(exam, short), /B\) Log review/, 'options when they fit');
  assert.equal(textFromIssue(`Hello é https://x.y/z\n\n${MARKER}\n\nnotes`), 'Hello é https://x.y/z');
  const [facet] = blueskyFacets('é https://x.y/z');
  assert.deepEqual(facet.index, { byteStart: 3, byteEnd: 16 });
  assert.match(oauthHeader('POST', 'https://api.x.com/2/tweets', { X_API_KEY: 'k', X_API_SECRET: 's', X_ACCESS_TOKEN: 't', X_ACCESS_SECRET: 'a' }, 'n', '1'), /^OAuth oauth_consumer_key="k", oauth_nonce="n", oauth_signature="[^"]+", oauth_signature_method="HMAC-SHA1"/);
  assert.equal(await publish('hi https://securitycertprep.com', {}), '- Bluesky: skipped (secrets not set)\n- X: skipped (secrets not set)\n- Mastodon: skipped (secrets not set)\n- Telegram: skipped (secrets not set)');
  const wf = read('.github/workflows/social.yml');
  assert.match(wf, /github\.event\.label\.name == 'approved'/);
  assert.match(wf, /github\.event\.sender\.login == github\.repository_owner/);
  assert.match(wf, /ISSUE_BODY: \$\{\{ github\.event\.issue\.body \}\}/, 'issue text reaches the shell as an env var, not inline');
  assert.doesNotMatch(wf.replace(/ISSUE_BODY: .*/, ''), /\$\{\{ github\.event\.issue\.body/);
  assert.match(wf, /AUTOPOST: \$\{\{ vars\.SOCIAL_AUTOPOST \}\}/, 'posting without approval only when the owner sets the variable');
  const scout = read('.github/workflows/agent-scout.yml');
  assert.doesNotMatch(scout, /gh issue comment|gh pr merge|git push/);
});
