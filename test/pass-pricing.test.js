// Phase 3.1 / 3.2: currency suggestion, manual choice, tiers, and no price while undecided.
import assert from 'node:assert/strict';
import test from 'node:test';
import { EXAMS } from '../js/domains.js';
import { chosenCurrency, CURRENCY_KEY, passCurrency, passTier, saveCurrency } from '../js/premium.js';
import { createMemoryStorage } from '../js/store.js';

test('time zone suggestions: India INR, euro area EUR, everything else USD', () => {
  const expect = {
    'Asia/Kolkata': 'INR', 'Asia/Calcutta': 'INR',
    'America/New_York': 'USD', 'America/Los_Angeles': 'USD', 'America/Toronto': 'USD', 'America/Sao_Paulo': 'USD',
    'Pacific/Honolulu': 'USD',
    'Europe/Amsterdam': 'EUR', 'Europe/Paris': 'EUR', 'Europe/Berlin': 'EUR',
    'Europe/London': 'USD', 'Europe/Zurich': 'USD',
    'Australia/Sydney': 'USD', 'Pacific/Auckland': 'USD', 'Asia/Singapore': 'USD',
    'Asia/Dubai': 'USD', 'Asia/Riyadh': 'USD', 'Asia/Tokyo': 'USD',
    UTC: 'USD', '': 'USD', 'Not/AZone': 'USD'
  };
  for (const [zone, code] of Object.entries(expect)) assert.equal(passCurrency(zone), code, zone || '(missing)');
  assert.equal(passCurrency(undefined), 'USD');
  assert.equal(passCurrency(null), 'USD');
});

test('an explicit choice wins, is validated, and survives blocked storage', () => {
  const storage = createMemoryStorage();
  assert.equal(chosenCurrency('Europe/Paris', storage), 'EUR');
  assert.equal(saveCurrency('inr', storage), true);
  assert.equal(chosenCurrency('Europe/Paris', storage), 'INR', 'manual beats automatic');
  assert.equal(saveCurrency('GBP', storage), false);
  storage.setItem(CURRENCY_KEY, 'GBP');
  assert.equal(chosenCurrency('Europe/Paris', storage), 'EUR', 'invalid stored value ignored');
  const blocked = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.equal(chosenCurrency('Asia/Kolkata', blocked), 'INR');
  assert.equal(saveCurrency('USD', blocked), false);
  assert.equal(chosenCurrency('Asia/Tokyo', undefined), 'USD');
});

test('all 21 exams have the right tier: CC, SSCP and Security+ are entry', () => {
  assert.equal(EXAMS.length, 21);
  const entry = EXAMS.filter((e) => passTier(e) === 'entry').map((e) => e.id).sort();
  assert.deepEqual(entry, ['cc', 'secplus', 'sscp']);
  for (const exam of EXAMS) assert.ok(['pro', 'entry'].includes(passTier(exam)), exam.id);
});

test('no price, currency or pass length appears while prices are undecided', async () => {
  const { viewPass } = await import('../js/views.js');
  for (const currency of ['USD', 'INR', 'EUR']) {
    for (const access of [{ status: 'none' }, { status: 'guest' }]) {
      const page = viewPass({ waitlist: { status: '' }, access, currency, authEnabled: true });
      assert.doesNotMatch(page, /[€₹$]\s?\d|six months|calendar month|one-time|renewal|pass-currency/i);
      assert.match(page, /Payments are not open yet\. Joining the waitlist is free\./);
      assert.match(page, /For one exam \(/);
    }
  }
});
