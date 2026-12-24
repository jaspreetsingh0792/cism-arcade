// Analytics on the static SEO pages and the learning-journey events, with a fake Umami. Nothing is sent.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build, track } from '../scripts/build-pages.mjs';
import { startAnalytics, trackEvent, trackView, viewUrl } from '../js/visits.js';

const files = build({ previous: null, today: '2026-12-16' });
const htmlFiles = [...files].filter(([name]) => name.endsWith('.html'));

test('static click events carry only fixed, slug-shaped properties', () => {
  assert.equal(track('seo-practice-click', { exam: 'cism', page: 'hub', cta: 'hero' }),
    'data-umami-event="seo-practice-click" data-umami-event-exam="cism" data-umami-event-page="hub" data-umami-event-cta="hero"');
  const dirty = track('seo-practice-click', { exam: 'cism', email: 'a@example.test', cta: 'Hero <b>', Page: 'x', domain: 'd1' });
  // email is a valid key name but its value is not a slug; "Hero <b>" and the capitalised key are dropped too.
  assert.equal(dirty, 'data-umami-event="seo-practice-click" data-umami-event-exam="cism" data-umami-event-domain="d1"');
});

test('every CISM call to action into the practice app is tracked once, never on nested elements', () => {
  for (const [name, html] of htmlFiles.filter(([n]) => n.startsWith('cism/'))) {
    for (const m of html.matchAll(/<a\b[^>]*href="[^"]*\?exam=cism(?:&amp;domain=[1-4])?#\/(practice|mock)"[^>]*>/g)) {
      const tag = m[0];
      assert.equal((tag.match(/data-umami-event="/g) || []).length, 1, `${name}: ${tag}`);
    }
    assert.doesNotMatch(html, /<a\b[^>]*>(?:(?!<\/a>)[\s\S])*<a\b/, `${name}: no link inside a link`);
    assert.doesNotMatch(html, /<(div|li|section|span)\b[^>]*data-umami-event=/, `${name}: only links carry click events`);
  }
});

test('no UTM or private parameters in canonicals or internal links', () => {
  for (const [name, html] of htmlFiles) {
    assert.doesNotMatch(html, /utm_|[?&](code|token|access_token|email)=/i, name);
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/);
    if (canonical) assert.doesNotMatch(canonical[1], /\?/, name);
  }
});

test('static pages load Umami once, limited to the production domain', () => {
  for (const [name, html] of htmlFiles) {
    const tags = html.match(/<script defer src="https:\/\/cloud\.umami\.is\/script\.js"[^>]*>/g) || [];
    if (/name="referrer" content="no-referrer"/.test(html) || /http-equiv="refresh"/.test(html)) { assert.ok(tags.length <= 1, name); continue; }
    assert.equal(tags.length, 1, `${name} has one tracker`);
    assert.match(tags[0], /data-domains="securitycertprep\.com"/, `${name}: local and test runs are not counted`);
  }
});

// A fake page for js/visits.js, as in pass-analytics.test.js.
const sent = [];
let script = null;
globalThis.window = {};
globalThis.document = { createElement: () => (script = { dataset: {} }), head: { appendChild() {} }, documentElement: { dataset: {} } };
startAnalytics({ umamiSrc: 'https://example.invalid/script.js', umamiWebsiteId: 'test' });

test('first visit before any exam is chosen is a view of /app/none/home, not CISM', () => {
  assert.equal(viewUrl('none', 'home'), '/app/none/home');
  window.umami = { track: (a, b) => sent.push(typeof a === 'function' ? { url: a({}).url } : { name: a, data: b }) };
  script.onload();
  trackView('none', 'home');
  trackView('cism', 'practice');
  trackView('cism', 'practice');
  assert.deepEqual(sent.map((e) => e.url), ['/app/none/home', '/app/cism/practice']);
});

test('session-start keeps only the exam and a slug kind', () => {
  sent.length = 0;
  trackEvent('session-start', { exam: 'cism', kind: 'quick' });
  trackEvent('session-start', { exam: 'cism', kind: 'Quick mock for a@example.test', stem: 'Which control…' });
  assert.deepEqual(sent, [
    { name: 'session-start', data: { exam: 'cism', kind: 'quick' } },
    { name: 'session-start', data: { exam: 'cism' } }
  ]);
});

test('session-start carries a domain only when it is a whole-number domain id', () => {
  sent.length = 0;
  trackEvent('session-start', { exam: 'cism', kind: 'practice', domain: 2 });
  trackEvent('session-start', { exam: 'cism', kind: 'practice', domain: '2' });
  trackEvent('session-start', { exam: 'cism', kind: 'practice', domain: 0 });
  trackEvent('session-start', { exam: 'cism', kind: 'practice', domain: 12 });
  trackEvent('session-start', { exam: 'cism', kind: 'practice', domain: 2.5 });
  assert.deepEqual(sent.map((e) => e.data), [
    { exam: 'cism', kind: 'practice', domain: 2 },
    { exam: 'cism', kind: 'practice' },
    { exam: 'cism', kind: 'practice' },
    { exam: 'cism', kind: 'practice' },
    { exam: 'cism', kind: 'practice' }
  ]);
});
