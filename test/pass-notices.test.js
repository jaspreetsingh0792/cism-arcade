// Phase 3.4: privacy disclosure for the waitlist, and the right non-affiliation and trademark notice for
// every exam on the pass page, whether the pass is active or not.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EXAMS, setExam } from '../js/domains.js';
import { viewPass } from '../js/views.js';

const privacy = readFileSync(new URL('../privacy.html', import.meta.url), 'utf8');

test('privacy page explains the exam pass waitlist', () => {
  const section = privacy.slice(privacy.indexOf('<h2 id="waitlist">Exam pass waitlist</h2>'), privacy.indexOf('<h2>Visit counts</h2>'));
  assert.ok(section.length > 100, 'section exists');
  assert.match(section, /account identifier/);
  assert.match(section, /the exam you chose/);
  assert.match(section, /when you joined/);
  assert.match(section, /email address of your existing account/);
  assert.match(section, /not signed in and choose <strong>Sign in to join<\/strong> instead, that button does not register you/);
  assert.match(section, /join with your email address instead: you tick that you want an email when the pass launches/);
  assert.match(section, /Nothing is registered until you open the link/);
  assert.match(section, /mailto:hello@securitycertprep\.com/);
  assert.match(section, /Deleting your account deletes your registrations/);
  assert.match(section, /do not use it for other marketing/);
  assert.doesNotMatch(section, /automatically delete/i, 'no invented automated deletion');
  assert.match(section, /within 30 days after sending its launch notification, or 12 months after you joined/);
  assert.doesNotMatch(section, /until you ask us to remove it/, 'no indefinite retention');
  // Existing disclosures still present.
  assert.match(privacy, /Umami Cloud, hosted in the European Union/);
  assert.match(privacy, /omit names, email addresses, account identifiers, answers and exam dates/);
  assert.match(privacy, /Delete my progress data/);
});

test('every exam has an organisation and a trademark line naming that exam', () => {
  assert.equal(EXAMS.length, 21);
  for (const exam of EXAMS) {
    assert.ok(['ISACA', 'ISC2', 'CompTIA'].includes(exam.org), exam.id);
    assert.ok(exam.mark.includes(exam.name.replace(/\+$/, '')), `${exam.id} mark names the exam`);
    assert.ok(exam.mark.includes(exam.org === 'ISC2' ? 'ISC2' : exam.org), `${exam.id} mark names ${exam.org}`);
  }
});

test('the pass page shows the exam’s own notice when inactive, active and in dev mode', () => {
  try {
    for (const exam of EXAMS) {
      setExam(exam.id);
      const pages = {
        inactive: viewPass({ access: { status: 'none' }, waitlist: { status: '' }, currency: 'USD' }),
        guest: viewPass({ access: { status: 'guest' }, waitlist: { status: '' }, currency: 'USD' }),
        active: viewPass({ access: { status: 'active', premium: true, pass: { exam: exam.id, expires_at: '2027-06-16T00:00:00Z' } } }),
        dev: viewPass({ access: { status: 'dev', premium: true, pass: null } })
      };
      for (const [kind, html] of Object.entries(pages)) {
        assert.ok(html.includes(`Not affiliated with or endorsed by ${exam.org}.`), `${exam.id} ${kind} affiliation`);
        assert.ok(html.includes(exam.mark.replace(/&/g, '&amp;')), `${exam.id} ${kind} trademark`);
      }
      assert.doesNotMatch(pages.dev, /active until|<time/, 'dev override shows no purchase or expiry');
      assert.match(pages.active, /✓ Active/, 'status is in text, not colour alone');
    }
  } finally {
    setExam('cism');
  }
});
