// Monthly exam pass (Paddle or Stripe). The SQL behaviour is checked by supabase/checks/019_pass_subscriptions.verify.sql.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { CONFIG } from '../js/config.js';
import { managePass, monthlyPrice, openCheckout } from '../js/checkout.js';
import { EXAMS } from '../js/domains.js';
import { CURRENCIES, passTier } from '../js/premium.js';
import { handleCheckout, handleManage, handleWebhook, paddleTarget, PASSES, stripeTarget, validSignature } from '../supabase/functions/_shared/payments.js';

const PRICES = JSON.stringify({ pro: { USD: 'pro_usd', INR: 'pro_inr', EUR: 'pro_eur' }, entry: { USD: 'entry_usd', INR: 'entry_inr', EUR: 'entry_eur' } });
const ENV = {
  SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'service', PASS_EXAMS: 'cism, cc', PASS_PRICE_IDS: PRICES, BREVO_API_KEY: 'bk',
  PADDLE_API_KEY: 'pk', PADDLE_WEBHOOK_SECRET: 'ps', STRIPE_SECRET_KEY: 'sk', STRIPE_WEBHOOK_SECRET: 'ss'
};
const DAY = 86400000;
const seconds = (ms) => Math.floor(ms / 1000);
const START = Date.now() - 2 * DAY;
const END = START + 30 * DAY;
const send = (body, method = 'POST') => new Request('https://f.test/', {
  method, headers: { authorization: 'Bearer user' }, body: method === 'POST' ? JSON.stringify(body) : undefined
});
const quietly = async (run) => {
  const error = console.error;
  console.error = () => {};
  try { return await run(); } finally { console.error = error; }
};

/** Stand-in for Supabase, both providers and Brevo; records every call. Options override single answers. */
function world(options = {}) {
  const o = {
    user: { id: 'u1', email: 'a@b.c' }, sync: 'updated', rpcError: '', emailStatus: 200, lost: 'sub_1', adjustments: [], provider: 'stripe', startedAt: START,
    stripeSub: {}, paddleSub: {}, transaction: {}, refundError: null, ...options
  };
  const calls = [];
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
  const fetcher = async (url, init = {}) => {
    const method = init.method || 'GET';
    calls.push({ url, method, body: init.body ? String(init.body) : '', headers: init.headers });
    const path = url.replace('https://db.test', 'db').replace(/https:\/\/(sandbox-)?api\.paddle\.com/, 'paddle').replace('https://api.stripe.com/v1', 'stripe');
    if (path === 'db/auth/v1/user') return o.user ? json(o.user) : json({}, 401);
    if (path === 'db/auth/v1/admin/users/u1') return json({ id: 'u1', email: 'a@b.c' });
    if (path.startsWith('db/rest/v1/rpc/') && o.rpcError) return json({ message: o.rpcError }, 400);
    if (path.endsWith('rpc/start_pass_subscription')) return json('order-1');
    if (path.endsWith('rpc/sync_pass_subscription')) return json({ result: o.sync, user_id: 'u1', exam: 'cism', access_until: new Date(END).toISOString() });
    if (path.endsWith('rpc/reverse_pass_payment')) return json(o.lost);
    if (path.endsWith('rpc/withdraw_pass')) return new Response(null, { status: 204 });
    if (path === 'db/rest/v1/pass_subscriptions?id=eq.order-1') return new Response(null, { status: 204 });
    if (path.startsWith('db/rest/v1/pass_subscriptions?user_id=eq.u1&exam=eq.cism&status=eq.active')) {
      return json(o.startedAt ? [{ id: 's1', provider: o.provider, subscription_ref: 'sub_1', started_at: new Date(o.startedAt).toISOString() }] : []);
    }
    if (path.startsWith('db/rest/v1/pass_payments')) return json([{ payment_ref: 'pay_1' }]);
    if (path === 'https://api.brevo.com/v3/smtp/email') return json({}, o.emailStatus);
    if (path === 'stripe/checkout/sessions') return json({ id: 'cs_1', url: 'https://checkout.stripe.com/c/pay/cs_1' });
    if (path.startsWith('stripe/subscriptions/sub_1') && method === 'GET') {
      return json({
        id: 'sub_1', status: 'active', cancel_at_period_end: false, cancel_at: null,
        items: { data: [{ quantity: 1, price: { id: 'pro_eur' }, current_period_start: seconds(START), current_period_end: seconds(END) }] },
        latest_invoice: { status: 'paid', amount_paid: 900, currency: 'eur', payments: { data: [{ status: 'paid', payment: { type: 'payment_intent', payment_intent: 'pi_1' } }] } },
        ...o.stripeSub
      });
    }
    if (path.startsWith('stripe/subscriptions/sub_1')) return json({ id: 'sub_1' });
    if (path === 'stripe/refunds') return o.refundError ? json({ error: { code: o.refundError } }, 400) : json({ id: 're_1' });
    if (path === 'paddle/transactions') return json({ data: { id: 'txn_1' } });
    if (path === 'paddle/transactions/txn_1') return json({ data: { id: 'txn_1', status: 'completed', subscription_id: 'sub_1', currency_code: 'USD', details: { totals: { total: '900' } }, ...o.transaction } });
    if (path === 'paddle/subscriptions/sub_1') {
      return json({ data: { id: 'sub_1', status: 'active', scheduled_change: null, items: [{ quantity: 1, price: { id: 'pro_usd' } }], current_billing_period: { starts_at: new Date(START).toISOString(), ends_at: new Date(END).toISOString() }, ...o.paddleSub } });
    }
    if (path === 'paddle/subscriptions/sub_1/cancel') return json({ data: {} });
    if (path.startsWith('paddle/adjustments?')) return json({ data: o.adjustments });
    if (path === 'paddle/adjustments') return json({ data: { id: 'adj_1' } }, 201);
    throw new Error(`unexpected call ${method} ${url}`);
  };
  const find = (part, method) => calls.filter((c) => c.url.includes(part) && (!method || c.method === method));
  return { calls, fetcher, find, body: (part, method) => JSON.parse(find(part, method)[0].body) };
}

test('payments are off on the site, and the server refuses without settings', async () => {
  for (const exam of EXAMS) for (const currency of CURRENCIES) assert.equal(monthlyPrice(CONFIG, exam, currency), '');
  const w = world();
  for (const env of [{}, ENV, { ...ENV, PAYMENT_PROVIDER: 'stripe', PASS_EXAMS: '' }, { ...ENV, PAYMENT_PROVIDER: 'constructor' }, { ...ENV, PAYMENT_PROVIDER: 'stripe', BREVO_API_KEY: '' }]) {
    assert.equal((await handleCheckout(send({ exam: 'cism', currency: 'EUR', consent: true }), env, w.fetcher)).status, 503);
  }
  assert.equal(w.calls.length, 0);
});

test('an exam goes on sale only with prices, cancelling, terms and a refund policy in place', () => {
  if (!CONFIG.passExams.length) return;
  assert.equal(CONFIG.passBilling, true);
  for (const page of ['terms.html', 'refunds.html']) assert.ok(existsSync(new URL(`../${page}`, import.meta.url)), page);
  for (const exam of EXAMS.filter((e) => CONFIG.passExams.includes(e.id))) {
    for (const currency of CURRENCIES) assert.ok(monthlyPrice(CONFIG, exam, currency), `${exam.id} ${currency}`);
  }
});

test('server tiers and names match the site', () => {
  assert.deepEqual(PASSES, Object.fromEntries(EXAMS.map((e) => [e.id, [passTier(e), e.name]])));
});

test('checkout opens a subscription at our price and saves the provider reference', async () => {
  const stripe = world();
  let res = await handleCheckout(send({ exam: 'cism', currency: 'EUR', consent: true, price: 'hacked' }), { ...ENV, PAYMENT_PROVIDER: 'stripe' }, stripe.fetcher);
  assert.deepEqual(await res.json(), { provider: 'stripe', url: 'https://checkout.stripe.com/c/pay/cs_1' });
  const sent = new URLSearchParams(stripe.find('checkout/sessions')[0].body);
  assert.equal(sent.get('line_items[0][price]'), 'pro_eur');
  assert.equal(sent.get('mode'), 'subscription');
  assert.deepEqual(stripe.body('id=eq.order-1'), { checkout_ref: 'cs_1' });

  const paddle = world();
  res = await handleCheckout(send({ exam: 'cc', currency: 'INR', consent: true }), { ...ENV, PAYMENT_PROVIDER: 'paddle', PADDLE_SANDBOX: 'true' }, paddle.fetcher);
  assert.deepEqual(await res.json(), { provider: 'paddle', transactionId: 'txn_1' });
  assert.match(paddle.find('paddle')[0].url, /^https:\/\/sandbox-api/);
  assert.deepEqual(paddle.body('paddle.com/transactions').items, [{ price_id: 'entry_inr', quantity: 1 }]);
  assert.deepEqual(paddle.body('id=eq.order-1'), { checkout_ref: 'txn_1' });
});

test('checkout refuses bad input, guests, missing prices, a second subscription and too many tries', async () => {
  const env = { ...ENV, PAYMENT_PROVIDER: 'stripe' };
  const good = { exam: 'cism', currency: 'EUR', consent: true };
  const status = async (body, options, e = env) => (await handleCheckout(send(body), e, world(options).fetcher)).status;
  for (const bad of [{ ...good, exam: 'cissp' }, { ...good, exam: 'constructor' }, { ...good, currency: 'GBP' }, { ...good, consent: 'yes' }, null]) assert.equal(await status(bad), 400);
  assert.equal(await status(good, { user: null }), 401);
  assert.equal(await status(good, { rpcError: 'rate_limited' }), 429);
  assert.equal(await status(good, { rpcError: 'already_subscribed' }), 409);
  assert.equal(await quietly(() => status(good, {}, { ...env, PASS_PRICE_IDS: '{}' })), 502);
  assert.equal((await handleCheckout(send(null, 'OPTIONS'), {}, world().fetcher)).status, 204);
});

test('cancel: stops the renewal, keeps the paid month and confirms by email', async () => {
  for (const [provider, part, wanted] of [['stripe', 'subscriptions/sub_1', 'cancel_at_period_end=true'], ['paddle', 'sub_1/cancel', '{"effective_from":"next_billing_period"}']]) {
    const w = world({ provider });
    // Works with sales switched off.
    const res = await handleManage(send({ exam: 'cism', action: 'cancel' }), ENV, w.fetcher);
    assert.deepEqual(await res.json(), { result: 'cancelled', until: new Date(END).toISOString(), emailed: true });
    assert.equal(w.find(part, 'POST')[0].body, wanted);
    assert.equal(w.find('refunds').length + w.find('adjustments').length, 0);
    assert.match(w.body('brevo').textContent, /won’t be charged again\. You keep access until/);
    assert.deepEqual(w.body('brevo').to, [{ email: 'a@b.c' }]);
  }
  const unpaid = world({ stripeSub: { status: 'past_due' } });
  await handleManage(send({ exam: 'cism', action: 'cancel' }), ENV, unpaid.fetcher);
  assert.equal(unpaid.find('subscriptions/sub_1', 'DELETE').length, 1, 'no further charge attempts after a failed renewal');
});

test('withdraw: refunds, stops now and confirms; refused after 14 days; safe to repeat', async () => {
  const ask = (w) => handleManage(send({ exam: 'cism', action: 'withdraw' }), ENV, w.fetcher);
  const stripe = world();
  assert.deepEqual(await (await ask(stripe)).json(), { result: 'withdrawn', emailed: true });
  assert.equal(new URLSearchParams(stripe.find('refunds')[0].body).get('payment_intent'), 'pay_1');
  assert.equal(stripe.find('subscriptions/sub_1', 'DELETE').length, 1);
  assert.deepEqual(stripe.body('withdraw_pass'), { p_id: 's1' });

  const paddle = world({ provider: 'paddle' });
  assert.equal((await ask(paddle)).status, 200);
  assert.deepEqual(paddle.body('adjustments', 'POST'), { action: 'refund', type: 'full', transaction_id: 'pay_1', reason: 'Withdrawal within 14 days' });
  assert.deepEqual(paddle.body('sub_1/cancel'), { effective_from: 'immediately' });

  const again = world({ refundError: 'charge_already_refunded', stripeSub: { status: 'canceled' } });
  assert.equal((await ask(again)).status, 200);
  assert.equal(again.find('subscriptions/sub_1', 'DELETE').length, 0);
  const pending = world({ provider: 'paddle', adjustments: [{ status: 'pending_approval' }] });
  assert.equal((await ask(pending)).status, 200);
  assert.equal(pending.find('adjustments', 'POST').length, 0, 'one refund request only');

  const lastDay = world({ startedAt: Date.now() - 14.9 * DAY });
  assert.equal((await ask(lastDay)).status, 200);
  const late = world({ startedAt: Date.now() - 15 * DAY });
  assert.equal((await ask(late)).status, 409);
  assert.equal(late.find('refunds').length, 0);
  const failed = world({ refundError: 'api_error' });
  assert.equal((await quietly(() => ask(failed))).status, 502);
  assert.equal(failed.find('withdraw_pass').length, 0, 'access stays when the refund fails');
});

test('manage: only the signed-in owner of a live subscription, and an email failure never blocks it', async () => {
  const status = async (body, options) => (await handleManage(send(body), ENV, world(options).fetcher)).status;
  assert.equal(await status({ exam: 'cism', action: 'cancel' }, { user: null }), 401);
  assert.equal(await status({ exam: 'cism', action: 'cancel' }, { startedAt: null }), 404);
  assert.equal(await status({ exam: 'cism', action: 'refund-all' }), 400);
  assert.equal(await status(null), 400);
  const res = await quietly(() => handleManage(send({ exam: 'cism', action: 'cancel' }), ENV, world({ emailStatus: 500 }).fetcher));
  assert.equal((await res.json()).emailed, false);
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

const post = (p, event, header) => {
  const body = JSON.stringify(event);
  const value = header === undefined ? sign(p, body, p === 'stripe' ? 'ss' : 'ps') : header;
  return new Request('https://f.test/w', { method: 'POST', body, headers: value ? { [`${p}-signature`]: value } : {} });
};
const hook = async (p, event, options, env = ENV) => {
  const w = world(options);
  const res = await handleWebhook(post(p, event), env, w.fetcher);
  return { w, status: res.status, ...(await res.json()) };
};
const stripeEvent = (type, object) => ({ id: 'evt', type, data: { object } });
const paddleEvent = (type, data) => ({ event_id: 'evt', event_type: type, data });

test('webhook: unsigned events are refused before anything is read', async () => {
  const w = world();
  for (const header of [null, 'ts=1;h1=00']) {
    assert.equal((await handleWebhook(post('paddle', paddleEvent('transaction.completed', { id: 'txn_1' }), header), ENV, w.fetcher)).status, 401);
  }
  assert.equal(w.calls.length, 0);
});

test('webhook: a first payment stores the real state and sends the confirmation once', async () => {
  const s = await hook('stripe', stripeEvent('checkout.session.completed', { id: 'cs_1', mode: 'subscription', subscription: 'sub_1' }), { sync: 'started' });
  assert.equal(s.result, 'started');
  assert.deepEqual(s.w.body('sync_pass_subscription'), {
    p_provider: 'stripe', p_checkout_ref: 'cs_1', p_subscription_ref: 'sub_1', p_state: 'active', p_price_id: 'pro_eur',
    p_until: new Date(seconds(END) * 1000 + DAY).toISOString(), p_will_end: false, p_payment_ref: 'pi_1', p_amount: 900, p_currency: 'EUR'
  });
  assert.match(s.w.body('brevo').textContent, /renews automatically every month[\s\S]*full refund within 14 days[\s\S]*#\/pass[\s\S]*refunds\.html/);
  // Works whatever PAYMENT_PROVIDER says, so renewals survive a switch.
  const p = await hook('paddle', paddleEvent('transaction.completed', { id: 'txn_1' }), {}, { ...ENV, PAYMENT_PROVIDER: 'stripe' });
  const stored = p.w.body('sync_pass_subscription');
  assert.deepEqual([stored.p_checkout_ref, stored.p_subscription_ref, stored.p_price_id, stored.p_payment_ref, stored.p_amount, stored.p_currency], ['txn_1', 'sub_1', 'pro_usd', 'txn_1', 900, 'USD']);
  assert.equal(p.w.find('brevo').length, 0, 'renewals send no welcome');
});

test('webhook: cancelled, unpaid, ended and tampered subscriptions', async () => {
  const state = async (p, options) => {
    const event = p === 'stripe' ? stripeEvent('customer.subscription.updated', { id: 'sub_1' }) : paddleEvent('subscription.updated', { id: 'sub_1' });
    return (await hook(p, event, options)).w.body('sync_pass_subscription');
  };
  let s = await state('stripe', { stripeSub: { cancel_at_period_end: true } });
  assert.deepEqual([s.p_will_end, s.p_until], [true, new Date(seconds(END) * 1000).toISOString()], 'no slack once cancelled');
  s = await state('stripe', { stripeSub: { status: 'past_due' } });
  assert.deepEqual([s.p_state, s.p_until], ['active', new Date(seconds(START) * 1000 + 3 * DAY).toISOString()], 'three days, not a free month');
  for (const status of ['canceled', 'unpaid', 'incomplete_expired', 'paused']) assert.equal((await state('stripe', { stripeSub: { status } })).p_state, 'ended', status);
  s = await state('paddle', { paddleSub: { scheduled_change: { action: 'cancel' } } });
  assert.equal(s.p_will_end, true);
  assert.equal((await state('paddle', { paddleSub: { status: 'canceled', current_billing_period: null } })).p_state, 'ended');
  s = await state('paddle', { paddleSub: { items: [{ quantity: 2, price: { id: 'pro_usd' } }] } });
  assert.equal(s.p_price_id, 'unexpected-items');
  const incomplete = await hook('stripe', stripeEvent('customer.subscription.updated', { id: 'sub_1' }), { stripeSub: { status: 'incomplete' } });
  assert.equal(incomplete.w.find('rpc').length, 0, 'nothing stored before the first payment');
  const review = await hook('stripe', stripeEvent('customer.subscription.updated', { id: 'sub_1' }), { sync: 'review' });
  assert.deepEqual(review.w.body('brevo').to, [{ email: 'hello@securitycertprep.com' }]);
});

test('webhook: a lost payment ends the subscription at the provider; early events are retried', async () => {
  const lost = await hook('stripe', stripeEvent('charge.refunded', { refunded: true, payment_intent: 'pi_1' }));
  assert.deepEqual(lost.w.body('reverse_pass_payment'), { p_provider: 'stripe', p_payment_ref: 'pi_1', p_reason: 'refund' });
  assert.equal(lost.w.find('subscriptions/sub_1', 'DELETE').length, 1);
  const older = await hook('stripe', stripeEvent('charge.refunded', { refunded: true, payment_intent: 'pi_0' }), { lost: null });
  assert.equal(older.w.find('stripe.com').length, 0, 'an older payment leaves it running');
  await quietly(async () => {
    assert.equal((await hook('stripe', stripeEvent('charge.refunded', { refunded: true, payment_intent: 'pi_9' }), { rpcError: 'not_ready' })).status, 503);
    assert.equal((await hook('paddle', paddleEvent('transaction.completed', { id: 'txn_1' }), { transaction: { subscription_id: null } })).status, 503);
  });
});

test('events that change nothing are ignored', () => {
  const s = (type, object) => stripeTarget(stripeEvent(type, object));
  assert.equal(s('charge.refunded', { refunded: false, payment_intent: 'pi' }), null);
  assert.equal(s('checkout.session.completed', { mode: 'payment', id: 'cs' }), null);
  assert.equal(s('customer.created', {}), null);
  assert.deepEqual(s('invoice.paid', { parent: { subscription_details: { subscription: 'sub' } } }), { subscription: 'sub' });
  assert.deepEqual(s('charge.dispute.funds_withdrawn', { payment_intent: 'pi' }), { lost: 'pi', reason: 'dispute' });
  const p = (data) => paddleTarget(paddleEvent('adjustment.updated', { transaction_id: 'txn', ...data }));
  assert.equal(p({ action: 'refund', status: 'pending_approval', type: 'full' }), null);
  assert.equal(p({ action: 'refund', status: 'approved', type: 'partial', items: [{ type: 'partial' }] }), null);
  assert.equal(p({ action: 'chargeback_warning', status: 'approved' }), null);
  assert.deepEqual(p({ action: 'refund', status: 'approved', type: 'full' }), { lost: 'txn', reason: 'refund' });
  assert.deepEqual(p({ action: 'chargeback', status: 'approved' }), { lost: 'txn', reason: 'dispute' });
});

test('the browser opens only a Stripe page or a Paddle transaction', async () => {
  globalThis.location ??= { origin: 'https://securitycertprep.com' };
  const run = async (data, error = null) => {
    const seen = [];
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
  assert.deepEqual(await run(null, { context: { status: 409 } }), ['already', []]);
  assert.deepEqual(await run(null, new Error('offline')), ['error', []]);
  const manage = (reply) => managePass({ supabase: { functions: { invoke: async () => reply } }, exam: 'cism', action: 'cancel' });
  assert.equal(await manage({ data: { result: 'cancelled' } }), 'cancelled');
  assert.equal(await manage({ error: new Error('x') }), 'failed');
});

test('the pass page: price, renewal and refund before buying; both ways to cancel after', async () => {
  const { viewPass } = await import('../js/views.js');
  const base = { access: { status: 'none' }, user: { id: 'u' }, currency: 'EUR' };
  assert.doesNotMatch(viewPass(base), /buy-pass|Subscribe/);
  const open = viewPass({ ...base, passPrice: '€5' });
  assert.match(open, /<b>€5<\/b> per month, including any VAT/);
  assert.match(open, /Renews every month until you cancel/);
  assert.match(open, /Subscribe and pay €5 per month/);
  assert.match(open, /name="consent" value="yes" required/);
  assert.match(open, /terms\.html/);
  assert.doesNotMatch(open, /Coming soon|waitlist|not open yet|Planned|lose my/i);
  assert.match(viewPass({ access: { status: 'guest' }, currency: 'EUR', passPrice: '€5', authEnabled: true }), /Sign in to buy/);
  assert.match(viewPass({ ...base, passPrice: '€5', checkout: 'slow' }), /Don’t pay again/);

  const active = { ...base, access: { status: 'active', pass: { exam: 'cism', expires_at: '2027-02-01T00:00:00Z' } } };
  const mine = viewPass({ ...active, subscription: { will_end: false, can_withdraw: true } });
  assert.match(mine, /data-how="cancel">Cancel renewal/);
  assert.match(mine, /data-how="withdraw">Cancel and refund/);
  assert.doesNotMatch(mine, /active until/);
  const later = viewPass({ ...active, subscription: { will_end: true, can_withdraw: false } });
  assert.match(later, /active until[\s\S]*won’t renew/);
  assert.doesNotMatch(later, /data-act="end-pass"/);
  assert.doesNotMatch(viewPass(active), /Your subscription/, 'a pass given by hand has nothing to cancel');
  assert.match(viewPass({ ...active, billingError: true }), /to cancel/);
});

test('019: tables are private, exam list matches, functions are server-only', () => {
  const sql = readFileSync(new URL('../supabase/migrations/019_pass_subscriptions.sql', import.meta.url), 'utf8');
  const ids = [...sql.match(/exam = any \(array\[([^\]]*)\]/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]).sort();
  assert.deepEqual(ids, EXAMS.map((e) => e.id).sort());
  assert.equal((sql.match(/enable row level security/g) || []).length, 2);
  assert.match(sql, /revoke all on public\.pass_subscriptions, public\.pass_payments from anon, authenticated;/);
  assert.equal((sql.match(/^grant execute .* to authenticated;$/gm) || []).length, 1, 'browsers reach only their own list');
});
