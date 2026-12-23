// Phase 4.1: analytics payloads and the pass events, with a fake Umami. Nothing is sent anywhere.
import assert from 'node:assert/strict';
import test from 'node:test';
import { eventData, startAnalytics, trackEvent, trackView, viewUrl } from '../js/visits.js';
import { shell, viewMock, viewPractice } from '../js/views.js';
import { progressSection } from '../js/progress-panel.js';
import { model } from './helpers/pass-fixture.js';

// A fake page: startAnalytics adds a script element we control; window.umami appears when we say so.
const sent = [];
let script = null;
globalThis.window = {};
globalThis.document = {
  createElement: () => (script = { dataset: {} }),
  head: { appendChild() {} },
  documentElement: { dataset: {} }
};
startAnalytics({ umamiSrc: 'https://example.invalid/script.js', umamiWebsiteId: 'test' });

test('analytics loading late: events wait in a queue and are sent once when the script loads', () => {
  trackEvent('paywall-click', { exam: 'cism', feature: 'full-mock' });
  assert.equal(sent.length, 0);
  window.umami = { track: (name, data) => sent.push({ name, data }) };
  script.onload();
  assert.deepEqual(sent, [{ name: 'paywall-click', data: { exam: 'cism', feature: 'full-mock' } }]);
  script.onload();
  assert.equal(sent.length, 1, 'not sent twice');
});

test('payload allowlist: no email, account id, auth data, URLs or free text', () => {
  const dirty = {
    exam: 'cism', signedIn: true, feature: 'analytics', source: 'menu',
    email: 'a@example.test', userId: '6f1c…', user_id: 'x', access_token: 'eyJ', url: 'https://x/?code=abc',
    stem: 'Which control…', answer: 'B', choiceText: 'Encrypt everything', note: 'hello'
  };
  assert.deepEqual(eventData(dirty), { exam: 'cism', signedIn: true, feature: 'analytics', source: 'menu' });
  assert.equal(eventData({ exam: 'CISM <b>' }), undefined, 'exam ids only');
  assert.equal(eventData({ feature: 'a@b.c' }), undefined, 'slugs only');
  assert.equal(eventData({ signedIn: 'yes' }), undefined, 'booleans only');
  assert.equal(eventData(undefined), undefined);
  sent.length = 0;
  trackEvent('pass-waitlist', dirty);
  assert.deepEqual(sent[0].data, { exam: 'cism', signedIn: true, feature: 'analytics', source: 'menu' });
  trackEvent('Bad Event <x>', { exam: 'cism' });
  assert.equal(sent.length, 1, 'odd event names are dropped');
});

test('page views use app route names only; auth fragments never become a URL', () => {
  assert.equal(viewUrl('cism', 'pass'), '/app/cism/pass');
  assert.equal(viewUrl('cism', 'access_token=eyJ&refresh_token=x'), '/app/cism/other');
  assert.equal(viewUrl('cism', 'account?code=123'), '/app/cism/other');
  assert.equal(viewUrl('<x>', 'pass'), '/app/unknown/pass');
  sent.length = 0;
  trackView('cism', 'dashboard');
  trackView('cism', 'dashboard');
  trackView('cism', 'dashboard');
  assert.equal(sent.length, 1, 'repeated renders send one view');
});

test('analytics unavailable or throwing never breaks the caller', () => {
  window.umami = { track() { throw new Error('blocked'); } };
  assert.doesNotThrow(() => trackEvent('pass-waitlist', { exam: 'cism', signedIn: false }));
  assert.doesNotThrow(() => trackView('cism', 'mock'));
  window.umami = { track: (name, data) => sent.push({ name, data }) };
});

/** Every tracked link in some HTML: its event and data attributes, as the click handler reads them. */
function tracked(html) {
  return [...html.matchAll(/<a [^>]*data-track="([^"]+)"[^>]*>/g)].map(([tag, name]) => {
    const attr = (k) => tag.match(new RegExp(`data-${k}="([^"]*)"`))?.[1];
    return { name, data: eventData({ exam: attr('exam'), feature: attr('feature'), source: attr('source') }) };
  });
}

test('locked mocks, locked analytics and discovery links each carry one event with a controlled feature or source', () => {
  const mocks = tracked(viewMock({ questionCount: 1000, unseen: 900, access: { status: 'none' } }));
  assert.deepEqual(mocks.filter((e) => e.name === 'paywall-click').map((e) => e.data.feature), ['full-mock', 'unseen-quick', 'unseen-full']);
  assert.deepEqual(mocks.filter((e) => e.name === 'pass-discovery').map((e) => e.data.source), ['mock']);
  const panel = tracked(progressSection(model()));
  assert.deepEqual(panel, [{ name: 'paywall-click', data: { exam: 'cism', feature: 'analytics' } }]);
  const practice = tracked(viewPractice({ ...model(), route: 'practice' }));
  assert.ok(practice.some((e) => e.name === 'pass-discovery' && e.data.source === 'practice'));
  const menu = tracked(shell({ route: 'home', body: '' }));
  assert.deepEqual(menu, [{ name: 'pass-discovery', data: { exam: 'cism', source: 'menu' } }]);
  for (const e of [...mocks, ...panel, ...practice, ...menu]) assert.equal(e.data.exam, 'cism');
});

test('nested icon and label clicks resolve to the one link (one event per click)', () => {
  // The click handler uses closest('a[href]'), so an <svg> or <span> inside a link maps to that link only.
  const html = shell({ route: 'home', body: '' });
  const link = html.match(/<a href="#\/pass"[^>]*>.*?<\/a>/s)[0];
  assert.equal((link.match(/<a /g) || []).length, 1, 'no nested links');
  assert.equal((link.match(/data-track=/g) || []).length, 1);
});

test('paid users see no paywall events', () => {
  const paid = model({ premium: true });
  assert.deepEqual(tracked(viewMock({ ...paid, questionCount: 1000, unseen: 900 })).filter((e) => e.name === 'paywall-click'), []);
  assert.deepEqual(tracked(progressSection(paid)), []);
});
