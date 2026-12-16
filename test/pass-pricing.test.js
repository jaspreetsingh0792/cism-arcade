// Phase 3.1 / 3.2: currency suggestion, manual choice, the six planned prices and honest wording.
import assert from 'node:assert/strict';
import test from 'node:test';
import { EXAMS, examById } from '../js/domains.js';
import { chosenCurrency, CURRENCY_KEY, PASS_MONTHS, PASS_PRICES, passCurrency, passPrice, passTier, saveCurrency } from '../js/premium.js';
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

test('the six planned prices, with an unambiguous US$', () => {
  assert.deepEqual(PASS_PRICES, { USD: { pro: 29, entry: 19 }, INR: { pro: 799, entry: 499 }, EUR: { pro: 27, entry: 18 } });
  assert.equal(PASS_MONTHS, 6);
  const pro = examById('cism');
  const entry = examById('secplus');
  assert.equal(passPrice(pro, 'USD'), 'US$29');
  assert.equal(passPrice(entry, 'USD'), 'US$19');
  assert.equal(passPrice(pro, 'INR'), '₹799');
  assert.equal(passPrice(entry, 'INR'), '₹499');
  assert.equal(passPrice(pro, 'EUR'), '€27');
  assert.equal(passPrice(entry, 'EUR'), '€18');
  assert.equal(passPrice(pro, 'America/Chicago'), 'US$29', 'time zone still accepted');
});

test('all 21 exams have the right tier: CC, SSCP and Security+ are entry', () => {
  assert.equal(EXAMS.length, 21);
  const entry = EXAMS.filter((e) => passTier(e) === 'entry').map((e) => e.id).sort();
  assert.deepEqual(entry, ['cc', 'secplus', 'sscp']);
  for (const exam of EXAMS) assert.ok(['pro', 'entry'].includes(passTier(exam)), exam.id);
});

test('the pass page says planned, one-time, six months, one exam, no renewal, payments not open, waitlist free', async () => {
  const { viewPass } = await import('../js/views.js');
  const base = { waitlist: { status: '' }, access: { status: 'none' }, user: { id: 'u' } };
  const eur = viewPass({ ...base, currency: 'EUR' });
  assert.match(eur, /€27<\/b> for six months/);
  assert.match(eur, /Planned one-time price, including VAT\. No automatic renewal\./);
  assert.match(eur, /Payments are not open yet\. Joining the waitlist is free\./);
  assert.match(eur, /one exam/i);
  const usd = viewPass({ ...base, currency: 'USD' });
  assert.match(usd, /US\$29<\/b> for six months/);
  assert.doesNotMatch(usd, /including VAT/);
  assert.match(viewPass({ ...base, currency: 'INR' }), /₹799<\/b>/);
  // Accessible manual selector with the current choice selected.
  assert.match(usd, /<label[^>]*for="pass-currency"[^>]*>[^<]*Currency/);
  assert.match(usd, /<select id="pass-currency"[^>]*>.*<option value="USD" selected>/s);
  for (const word of [/guarantee/i, /was €/i, /discount/i, /offer ends/i]) assert.doesNotMatch(eur, word);
});
