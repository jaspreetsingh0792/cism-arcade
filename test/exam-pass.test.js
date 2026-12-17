import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isPremium, passCurrency, passFor, passPrice, PREMIUM_DEV_KEY } from '../js/premium.js';
import { examById } from '../js/domains.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const now = new Date('2026-12-16T12:00:00Z');

test('an unexpired entitlement for the exam or "all" unlocks the pass', () => {
  const rows = [{ exam: 'cissp', expires_at: '2027-06-16T00:00:00Z' }, { exam: 'cism', expires_at: '2026-12-01T00:00:00Z' }];
  assert.equal(isPremium('cissp', memory(), rows, now), true);
  assert.equal(isPremium('cism', memory(), rows, now), false, 'expired');
  assert.equal(isPremium('cisa', memory(), [{ exam: 'all', expires_at: '2027-01-01T00:00:00Z' }], now), true);
  assert.equal(passFor('cissp', rows, now).expires_at, '2027-06-16T00:00:00Z');
});

test('the dev override works on localhost only', () => {
  const storage = memory();
  storage.setItem(PREMIUM_DEV_KEY, '1');
  const original = globalThis.location;
  try {
    globalThis.location = { hostname: 'securitycertprep.com' };
    assert.equal(isPremium('cism', storage), false);
    globalThis.location = { hostname: 'localhost' };
    assert.equal(isPremium('cism', storage), true);
  } finally {
    globalThis.location = original;
  }
});

test('free visitors keep the quick mock; full and unseen mocks link to the pass page', async () => {
  const { viewMock, viewPass } = await import('../js/views.js');
  const free = viewMock({ questionCount: 1000, unseen: 900 });
  assert.match(free, /data-act="start-mock" data-preset="quick"/);
  assert.doesNotMatch(free, /data-preset="full"|data-preset="unseen/);
  assert.equal((free.match(/href="#\/pass" data-track="paywall-click"/g) || []).length, 3);
  const paid = viewMock({ questionCount: 1000, unseen: 900, premium: true });
  assert.match(paid, /data-preset="full"/);
  assert.doesNotMatch(paid, /paywall-click/);

  const page = viewPass({ waitlist: { status: '' }, currency: 'EUR' });
  assert.match(page, /data-act="join-waitlist">Sign in to join the waitlist</);
  assert.match(viewPass({ access: { status: 'none' } }), /data-act="join-waitlist">Join the waitlist</);
  assert.match(page, /€27<\/b> for six months/);
  assert.match(viewPass({ waitlist: { status: '' }, currency: 'INR' }), /₹799<\/b> for six months/);
  assert.match(page, /Payments are not open yet/);
  assert.match(viewPass({ waitlist: { status: 'joined', exam: 'cism' }, userEmail: 'a@b.c', user: { id: 'u' } }), /You’re on the waitlist for the CISM exam pass\. We’ll email a@b\.c/);
  assert.match(viewPass({ waitlist: { status: 'guest', exam: 'cism' } }), /href="#\/account">sign in<\/a> and join the waitlist/);
  assert.match(viewPass({ pass: { expires_at: '2027-06-16T00:00:00Z' } }), /active until <time datetime="2027-06-16T00:00:00\.000Z">/);
});

test('migration 011: browsers read only their own passes and cannot write entitlements', () => {
  const sql = readFileSync(new URL('../supabase/migrations/011_exam_pass.sql', import.meta.url), 'utf8');
  assert.match(sql, /revoke all on public\.entitlements from anon, authenticated;/);
  assert.match(sql, /where e\.user_id = auth\.uid\(\) and e\.expires_at > now\(\)/);
  assert.match(sql, /revoke all on function public\.my_entitlements\(\) from public, anon;/);
  assert.match(sql, /revoke all on public\.pass_waitlist from anon, authenticated;/);
  assert.match(sql, /if auth\.uid\(\) is null then raise exception/);
  assert.match(sql, /revoke all on function public\.join_pass_waitlist\(text\) from public, anon;/);
});

test('prices: two tiers in USD, INR and EUR by time zone', () => {
  assert.equal(passCurrency('Asia/Kolkata'), 'INR');
  assert.equal(passCurrency('Asia/Calcutta'), 'INR');
  assert.equal(passCurrency('America/New_York'), 'USD');
  assert.equal(passCurrency('America/Sao_Paulo'), 'USD');
  assert.equal(passCurrency('Europe/Amsterdam'), 'EUR');
  assert.equal(passCurrency(''), 'USD', 'unknown time zone: USD (product decision 2026-12-16)');
  assert.equal(passPrice(examById('cissp'), 'America/Chicago'), 'US$29');
  assert.equal(passPrice(examById('secplus'), 'America/Chicago'), 'US$19');
  assert.equal(passPrice(examById('cism'), 'Asia/Kolkata'), '₹799');
  assert.equal(passPrice(examById('cc'), 'Asia/Kolkata'), '₹499');
  assert.equal(passPrice(examById('sscp'), 'Europe/Berlin'), '€18');
  assert.equal(passPrice(examById('cisa'), 'Europe/Berlin'), '€27');
});

test('the Stats panel links to the exam pass even before any answers', async () => {
  const { progressSection } = await import('../js/progress-panel.js');
  const empty = progressSection({ progress: { n: 0 } });
  assert.match(empty, /No CISM answers yet/);
  assert.match(empty, /href="#\/pass" data-track="pass-discovery" data-source="stats-empty" data-exam="cism">See the exam pass</);
  assert.doesNotMatch(progressSection({ progress: { n: 0 }, premium: true }), /#\/pass/);
});

test('the main menu links to the exam pass and marks it current on #/pass', async () => {
  const { shell } = await import('../js/views.js');
  const html = shell({ route: 'pass', body: '' });
  assert.match(html, /<a href="#\/pass" aria-current="page" aria-label="Exam pass"[^>]*><svg[^>]*>.*?<\/svg><span class="nav-long">Exam pass<\/span><span class="nav-short" aria-hidden="true">Pass<\/span><\/a>/s);
  assert.match(shell({ route: 'dashboard', body: '' }), /<a href="#\/pass" aria-label="Exam pass"[^>]*><svg/);
  assert.doesNotMatch(shell({ route: 'dashboard', body: '' }), /href="#\/pass" aria-current/);
});
