// Exam pass payments (Paddle or Stripe). The SQL behaviour is checked by supabase/checks/019_payments.verify.sql.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CONFIG } from '../js/config.js';
import { onSale, openCheckout } from '../js/checkout.js';
import { EXAMS } from '../js/domains.js';
import { passTier } from '../js/premium.js';
import { handleCheckout, handleWebhook, paddleEvent, stripeEvent, TIERS, validSignature } from '../supabase/functions/_shared/payments.js';

const PRICES = JSON.stringify({ pro: { USD: 'pro_usd', INR: 'pro_inr', EUR: 'pro_eur' }, entry: { USD: 'entry_usd', INR: 'entry_inr', EUR: 'entry_eur' } });
const ENV = {
  SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'service', PASS_EXAMS: 'cism, cc', PASS_PRICE_IDS: PRICES,
  PADDLE_API_KEY: 'pk', PADDLE_WEBHOOK_SECRET: 'ps', STRIPE_SECRET_KEY: 'sk', STRIPE_WEBHOOK_SECRET: 'ss'
};
const buy = (body, method = 'POST') => new Request('https://f.test/checkout', {
  method, headers: { authorization: 'Bearer user' }, body: method === 'POST' ? JSON.stringify(body) : undefined
});

/** Stand-in for Supabase and both providers; records every call. */
function world({ user = { id: 'u1', email: 'a@b.c' }, result = 'granted', dbStatus = 200 } = {}) {
  const calls = [];
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
  const fetcher = async (url, init = {}) => {
    calls.push({ url, init, body: init.body ? String(init.body) : '' });
    if (url.endsWith('/auth/v1/user')) return user ? json(user) : json({}, 401);
    if (url.endsWith('/rpc/start_pass_order')) return dbStatus === 200 ? json('order-1') : json({ message: 'rate_limited' }, dbStatus);
    if (url.endsWith('/rpc/apply_payment_event')) return dbStatus === 200 ? json(result) : json({ message: 'order_not_ready' }, dbStatus);
    if (url.includes('/pass_orders?id=eq.order-1')) return new Response(null, { status: 204 });
    if (url === 'https://api.stripe.com/v1/checkout/sessions') return json({ id: 'cs_1', url: 'https://checkout.stripe.com/c/pay/cs_1' });
    if (/^https:\/\/(sandbox-)?api\.paddle\.com\/transactions$/.test(url)) return json({ data: { id: 'txn_1' } });
    throw new Error(`unexpected call ${url}`);
  };
  return { calls, fetcher };
}

test('payments are off on the site, and the server refuses without settings', async () => {
  assert.deepEqual(CONFIG.passExams, []);
  for (const exam of EXAMS) assert.equal(onSale(CONFIG, exam.id), false);
  const w = world();
  for (const env of [{}, { ...ENV }, { ...ENV, PAYMENT_PROVIDER: 'stripe', PASS_EXAMS: '' }, { ...ENV, PAYMENT_PROVIDER: 'other' }]) {
    const res = await handleCheckout(buy({ exam: 'cism', currency: 'EUR', consent: true }), env, w.fetcher);
    assert.equal(res.status, 503);
  }
  assert.equal(w.calls.length, 0);
});

test('server tiers match the site', () => {
  assert.deepEqual(TIERS, Object.fromEntries(EXAMS.map((e) => [e.id, passTier(e)])));
});

test('checkout uses our price for the exam and saves the provider reference', async () => {
  const stripe = world();
  let res = await handleCheckout(buy({ exam: 'cism', currency: 'EUR', consent: true, price: 'hacked' }), { ...ENV, PAYMENT_PROVIDER: 'stripe' }, stripe.fetcher);
  assert.deepEqual(await res.json(), { provider: 'stripe', url: 'https://checkout.stripe.com/c/pay/cs_1' });
  const sent = new URLSearchParams(stripe.calls.find((c) => c.url.includes('stripe')).body);
  assert.equal(sent.get('line_items[0][price]'), 'pro_eur');
  assert.equal(sent.get('mode'), 'payment');
  assert.deepEqual(JSON.parse(stripe.calls.at(-1).body), { checkout_ref: 'cs_1' });

  const paddle = world();
  res = await handleCheckout(buy({ exam: 'cc', currency: 'INR', consent: true }), { ...ENV, PAYMENT_PROVIDER: 'paddle', PADDLE_SANDBOX: 'true' }, paddle.fetcher);
  assert.deepEqual(await res.json(), { provider: 'paddle', transactionId: 'txn_1' });
  const call = paddle.calls.find((c) => c.url.includes('paddle'));
  assert.match(call.url, /^https:\/\/sandbox-api/);
  assert.deepEqual(JSON.parse(call.body).items, [{ price_id: 'entry_inr', quantity: 1 }]);
  assert.deepEqual(JSON.parse(paddle.calls.at(-1).body), { checkout_ref: 'txn_1' });
});

test('checkout refuses bad input, guests, missing prices and too many tries', async () => {
  const env = { ...ENV, PAYMENT_PROVIDER: 'stripe' };
  const good = { exam: 'cism', currency: 'EUR', consent: true };
  for (const bad of [{ ...good, exam: 'cissp' }, { ...good, exam: 'constructor' }, { ...good, currency: 'GBP' }, { ...good, consent: 'yes' }, null]) {
    assert.equal((await handleCheckout(buy(bad), env, world().fetcher)).status, 400);
  }
  assert.equal((await handleCheckout(buy(good), env, world({ user: null }).fetcher)).status, 401);
  assert.equal((await handleCheckout(buy(good), env, world({ dbStatus: 400 }).fetcher)).status, 429);
  const error = console.error;
  console.error = () => {};
  try {
    const w = world();
    assert.equal((await handleCheckout(buy(good), { ...env, PASS_PRICE_IDS: '{}' }, w.fetcher)).status, 502);
    assert.ok(!w.calls.some((c) => c.url.includes('stripe')));
  } finally { console.error = error; }
  assert.equal((await handleCheckout(buy(null, 'OPTIONS'), {}, world().fetcher)).status, 204);
});

const sign = (provider, body, secret, at = Math.floor(Date.now() / 1000)) => provider === 'stripe'
  ? `t=${at},v1=${createHmac('sha256', secret).update(`${at}.${body}`).digest('hex')},v0=junk`
  : `ts=${at};h1=${createHmac('sha256', secret).update(`${at}:${body}`).digest('hex')}`;

test('signatures: valid, rotated, tampered, old and missing', async () => {
  for (const p of ['stripe', 'paddle']) {
    const now = Math.floor(Date.now() / 1000);
    assert.equal(await validSignature(p, sign(p, 'x', 's'), 'x', 's'), true);
    const [sep, key] = p === 'stripe' ? [',', 'v1'] : [';', 'h1'];
    assert.equal(await validSignature(p, sign(p, 'x', 's').replace(sep, `${sep}${key}=${'0'.repeat(64)}${sep}`), 'x', 's'), true, 'rotation');
    assert.equal(await validSignature(p, sign(p, 'x', 's'), 'y', 's'), false);
    assert.equal(await validSignature(p, sign(p, 'x', 'other'), 'x', 's'), false);
    assert.equal(await validSignature(p, sign(p, 'x', 's', now - 400), 'x', 's'), false);
    assert.equal(await validSignature(p, sign(p, 'x', ''), 'x', ''), false, 'no secret set');
    assert.equal(await validSignature(p, null, 'x', 's'), false);
  }
});

test('webhook: unsigned is refused, signed is applied, early events are retried', async () => {
  const post = (p, body, header = sign(p, body, p === 'stripe' ? 'ss' : 'ps')) =>
    new Request('https://f.test/w', { method: 'POST', body, headers: header ? { [`${p}-signature`]: header } : {} });
  const paid = JSON.stringify({ event_id: 'evt_1', event_type: 'transaction.completed', data: { id: 'txn_1', currency_code: 'USD', items: [{ quantity: 1, price: { id: 'pro_usd' } }], details: { totals: { total: '2900' } } } });
  const none = world();
  assert.equal((await handleWebhook(post('paddle', paid, null), ENV, none.fetcher)).status, 401);
  assert.equal((await handleWebhook(post('paddle', paid, 'ts=1;h1=00'), ENV, none.fetcher)).status, 401);
  assert.equal(none.calls.length, 0);
  // Works whatever PAYMENT_PROVIDER says, so refunds survive a switch.
  const w = world();
  assert.deepEqual(await (await handleWebhook(post('paddle', paid), { ...ENV, PAYMENT_PROVIDER: 'stripe' }, w.fetcher)).json(), { result: 'granted' });
  assert.deepEqual(JSON.parse(w.calls[0].body), {
    p_provider: 'paddle', p_event_id: 'evt_1', p_type: 'transaction.completed', p_action: 'paid', p_ref: 'txn_1',
    p_payment_ref: 'txn_1', p_price_id: 'pro_usd', p_currency: 'USD', p_amount: 2900
  });
  const error = console.error;
  console.error = () => {};
  try {
    assert.equal((await handleWebhook(post('paddle', paid), ENV, world({ dbStatus: 400 }).fetcher)).status, 503);
  } finally { console.error = error; }
  assert.deepEqual(await (await handleWebhook(post('stripe', '{"type":"customer.created"}'), ENV, world().fetcher)).json(), { result: 'ignored' });
});

test('events: only full refunds and real disputes remove a pass', () => {
  const s = (type, object) => stripeEvent({ id: 'e', type, data: { object } });
  assert.equal(s('checkout.session.completed', { mode: 'payment', payment_status: 'unpaid' }), null);
  assert.equal(s('checkout.session.async_payment_succeeded', { id: 'cs', mode: 'payment', payment_status: 'paid', payment_intent: 'pi', currency: 'eur', amount_total: 2700 }).currency, 'EUR');
  assert.equal(s('charge.refunded', { refunded: false, payment_intent: 'pi' }), null);
  assert.equal(s('charge.refunded', { refunded: true, payment_intent: 'pi' }).action, 'refunded');
  assert.equal(s('charge.dispute.funds_withdrawn', { payment_intent: 'pi' }).action, 'disputed');
  assert.equal(s('charge.dispute.funds_reinstated', { payment_intent: 'pi' }).action, 'restored');
  const p = (data) => paddleEvent({ event_id: 'e', event_type: 'adjustment.updated', data: { transaction_id: 'txn', ...data } });
  assert.equal(p({ action: 'refund', status: 'pending_approval', type: 'full' }), null);
  assert.equal(p({ action: 'refund', status: 'approved', type: 'partial', items: [{ type: 'partial' }] }), null);
  assert.equal(p({ action: 'refund', status: 'approved', type: 'partial', items: [{ type: 'full' }] }).action, 'refunded');
  assert.equal(p({ action: 'chargeback_warning', status: 'approved' }), null);
  assert.equal(p({ action: 'chargeback', status: 'approved' }).action, 'disputed');
  assert.equal(p({ action: 'chargeback_reverse', status: 'approved' }).action, 'restored');
  const swapped = paddleEvent({ event_id: 'e', event_type: 'transaction.completed', data: { id: 'txn', items: [{ quantity: 2, price: { id: 'pro_usd' } }] } });
  assert.equal(swapped.priceId, 'unexpected-items');
});

test('the browser opens only a Stripe page or a Paddle transaction', async () => {
  const run = async (data, error = null) => {
    const seen = [];
    globalThis.location ??= { origin: 'https://securitycertprep.com' };
    const status = await openCheckout({
      supabase: { functions: { invoke: async () => ({ data, error }) } }, config: {}, exam: 'cism', currency: 'EUR',
      go: (url) => seen.push(url), paddleJs: async () => ({ Checkout: { open: (o) => seen.push(o.transactionId) } })
    });
    return [status, seen];
  };
  assert.deepEqual(await run({ provider: 'stripe', url: 'https://checkout.stripe.com/x' }), ['', ['https://checkout.stripe.com/x']]);
  assert.deepEqual(await run({ provider: 'stripe', url: 'https://evil.test/x' }), ['error', []]);
  assert.deepEqual(await run({ provider: 'paddle', transactionId: 'txn_1' }), ['', ['txn_1']]);
  assert.deepEqual(await run(null, { context: { status: 429 } }), ['limited', []]);
  assert.deepEqual(await run(null, new Error('offline')), ['error', []]);
});

test('the pass page sells only when the exam is on sale', async () => {
  const { viewPass } = await import('../js/views.js');
  const base = { access: { status: 'none' }, user: { id: 'u' }, currency: 'EUR' };
  assert.doesNotMatch(viewPass(base), /buy-pass|Go to checkout/);
  const open = viewPass({ ...base, onSale: true });
  assert.match(open, /Go to checkout/);
  assert.match(open, /name="consent" value="yes" required/);
  assert.doesNotMatch(open, /Coming soon|waitlist|not open yet|Planned/i);
  assert.match(viewPass({ access: { status: 'guest' }, currency: 'EUR', onSale: true, authEnabled: true }), /Sign in to buy/);
  assert.match(viewPass({ ...base, onSale: true, checkout: 'slow' }), /Don’t pay again/);
});

test('019: tables are private, exam list matches, functions are server-only', () => {
  const sql = readFileSync(new URL('../supabase/migrations/019_payments.sql', import.meta.url), 'utf8');
  const ids = [...sql.match(/exam = any \(array\[([^\]]*)\]/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]).sort();
  assert.deepEqual(ids, EXAMS.map((e) => e.id).sort());
  assert.equal((sql.match(/enable row level security/g) || []).length, 2);
  assert.match(sql, /revoke all on public\.pass_orders, public\.payment_events from anon, authenticated;/);
  assert.equal((sql.match(/from public, anon, authenticated;/g) || []).length, 2);
});
