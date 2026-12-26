/**
 * Monthly exam pass subscriptions with Paddle or Stripe. Plain JavaScript, so Node can test what Deno runs.
 * Payments are OFF until PAYMENT_PROVIDER and PASS_EXAMS are set as Edge Function secrets.
 * Setup: docs/PAYMENT-READINESS.md. Database side: supabase/migrations/019_pass_subscriptions.sql.
 *
 *   PAYMENT_PROVIDER   'paddle' or 'stripe'; anything else means off
 *   PASS_EXAMS         exams on sale, e.g. 'cism' or 'cism,cissp'
 *   PASS_PRICE_IDS     JSON, monthly prices: {"pro":{"USD":"…","INR":"…","EUR":"…"},"entry":{…}}
 *   BREVO_API_KEY      for the confirmation emails the law requires
 *   PADDLE_API_KEY, PADDLE_WEBHOOK_SECRET, PADDLE_SANDBOX ('true' while testing)
 *   STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET
 */
const SITE = 'https://securitycertprep.com';
const INBOX = 'hello@securitycertprep.com';
const CURRENCIES = ['USD', 'INR', 'EUR'];
const TOLERANCE_SECONDS = 300;
const STRIPE_VERSION = '2026-12-16.endive';
const DAY = 86400000;
/** Access runs this long past a period end, so a renewal has time to arrive. */
const RENEWAL_SLACK = DAY;
/** After a failed renewal the provider retries; access lasts this long into the unpaid month. */
const PAST_DUE_GRACE = 3 * DAY;
/** The 14 days start the day after buying. my_pass_subscriptions() in 019 uses the same number. */
const WITHDRAW_WINDOW = 15 * DAY;

/** [tier, name] per exam. Mirrors js/domains.js; test/payments.test.js fails if they drift. */
export const PASSES = {
  cism: ['pro', 'CISM'], cisa: ['pro', 'CISA'], cissp: ['pro', 'CISSP'], crisc: ['pro', 'CRISC'], cgeit: ['pro', 'CGEIT'],
  cdpse: ['pro', 'CDPSE'], ccoa: ['pro', 'CCOA'], aaism: ['pro', 'AAISM'], aaia: ['pro', 'AAIA'], cc: ['entry', 'CC'],
  sscp: ['entry', 'SSCP'], ccsp: ['pro', 'CCSP'], csslp: ['pro', 'CSSLP'], cgrc: ['pro', 'CGRC'], issap: ['pro', 'ISSAP'],
  issep: ['pro', 'ISSEP'], issmp: ['pro', 'ISSMP'], secplus: ['entry', 'Security+'], cysa: ['pro', 'CySA+'],
  pentest: ['pro', 'PenTest+'], securityx: ['pro', 'SecurityX']
};

const CORS = {
  'access-control-allow-origin': SITE,
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
  vary: 'Origin'
};
const reply = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

const keyHeaders = (env) => ({ apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` });

async function database(env, fetcher, path, init = {}) {
  const res = await fetcher(`${env.SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { ...keyHeaders(env), 'content-type': 'application/json' } });
  const text = await res.text();
  if (!res.ok) throw new Error(`database ${res.status}: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}
const call = (env, fetcher, name, args) => database(env, fetcher, `rpc/${name}`, { method: 'POST', body: JSON.stringify(args) });

async function signedInUser(request, env, fetcher) {
  const res = await fetcher(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: request.headers.get('authorization') || '' }
  });
  const user = res.ok ? await res.json() : null;
  return user?.id ? user : null;
}

/* Each provider offers: open, subscription, payment lookup, cancelAtEnd, cancelNow and refund.
   A subscription is { ref, state: 'active' | 'ended' | 'pending', priceId, until: Date, willEnd, payment? }. */

function stripe(env, fetcher) {
  const api = async (method, path, form, idempotencyKey) => {
    const res = await fetcher(`https://api.stripe.com/v1/${path}`, {
      method,
      headers: {
        authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
        'stripe-version': STRIPE_VERSION,
        ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}),
        ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {})
      },
      ...(form ? { body: new URLSearchParams(form) } : {})
    });
    const body = await res.json();
    if (!res.ok) throw Object.assign(new Error(`stripe ${res.status}: ${body?.error?.code || 'request failed'}`), { code: body?.error?.code });
    return body;
  };
  const subscription = async (ref) => {
    const s = await api('GET', `subscriptions/${ref}?expand[]=latest_invoice.payments`);
    const items = s.items?.data || [];
    const item = items[0] || {};
    const willEnd = s.cancel_at_period_end === true || Boolean(s.cancel_at);
    const invoice = s.latest_invoice;
    const paid = invoice?.status === 'paid' && invoice.amount_paid > 0
      ? invoice.payments?.data?.find((p) => p.status === 'paid')?.payment?.payment_intent : null;
    return {
      ref: s.id,
      ...lifetime({
        status: s.status === 'incomplete' ? 'pending' : s.status,
        starts: item.current_period_start * 1000, ends: item.current_period_end * 1000, willEnd
      }),
      priceId: items.length === 1 && item.quantity === 1 ? item.price?.id : 'unexpected-items',
      willEnd,
      payment: paid ? { ref: paid, amount: invoice.amount_paid, currency: invoice.currency.toUpperCase() } : null
    };
  };
  return {
    async open({ order, exam, email, price }) {
      const session = await api('POST', 'checkout/sessions', {
        mode: 'subscription',
        'line_items[0][price]': price,
        'line_items[0][quantity]': '1',
        client_reference_id: order,
        ...(email ? { customer_email: email } : {}),
        success_url: `${SITE}/?exam=${exam}&checkout=done#/pass`,
        cancel_url: `${SITE}/?exam=${exam}#/pass`
      }, order);
      return { ref: session.id, result: { provider: 'stripe', url: session.url } };
    },
    subscription,
    cancelAtEnd: (ref) => api('POST', `subscriptions/${ref}`, { cancel_at_period_end: 'true' }),
    cancelNow: (ref) => api('DELETE', `subscriptions/${ref}`),
    async refund(payment) {
      try {
        await api('POST', 'refunds', { payment_intent: payment, reason: 'requested_by_customer' }, `refund-${payment}`);
      } catch (error) {
        if (error.code !== 'charge_already_refunded') throw error;
      }
    }
  };
}

function paddle(env, fetcher) {
  const host = env.PADDLE_SANDBOX === 'true' ? 'https://sandbox-api.paddle.com' : 'https://api.paddle.com';
  const api = async (method, path, json) => {
    const res = await fetcher(`${host}/${path}`, {
      method,
      headers: { authorization: `Bearer ${env.PADDLE_API_KEY}`, 'paddle-version': '1', ...(json ? { 'content-type': 'application/json' } : {}) },
      ...(json ? { body: JSON.stringify(json) } : {})
    });
    const body = await res.json();
    if (!res.ok) throw new Error(`paddle ${res.status}: ${body?.error?.code || 'request failed'}`);
    return body.data;
  };
  return {
    async open({ order, price, currency }) {
      const data = await api('POST', 'transactions', { items: [{ price_id: price, quantity: 1 }], currency_code: currency, custom_data: { order } });
      // Paddle.js opens this transaction on our own page (js/checkout.js).
      return { ref: data.id, result: { provider: 'paddle', transactionId: data.id } };
    },
    async subscription(ref) {
      const s = await api('GET', `subscriptions/${ref}`);
      const willEnd = s.scheduled_change?.action === 'cancel';
      const items = s.items || [];
      return {
        ref: s.id,
        ...lifetime({
          status: s.status,
          starts: Date.parse(s.current_billing_period?.starts_at), ends: Date.parse(s.current_billing_period?.ends_at), willEnd
        }),
        priceId: items.length === 1 && items[0].quantity === 1 ? items[0].price?.id : 'unexpected-items',
        willEnd,
        payment: null
      };
    },
    async payment(ref) {
      const t = await api('GET', `transactions/${ref}`);
      const amount = Number(t.details?.totals?.total);
      return {
        subscription: t.subscription_id,
        payment: t.status === 'completed' && amount > 0 ? { ref: t.id, amount, currency: t.currency_code } : null
      };
    },
    cancelAtEnd: (ref) => api('POST', `subscriptions/${ref}/cancel`, { effective_from: 'next_billing_period' }),
    cancelNow: (ref) => api('POST', `subscriptions/${ref}/cancel`, { effective_from: 'immediately' }),
    async refund(payment) {
      const earlier = await api('GET', `adjustments?transaction_id=${payment}&action=refund`);
      if (earlier.some((a) => a.status !== 'rejected')) return;
      await api('POST', 'adjustments', { action: 'refund', type: 'full', transaction_id: payment, reason: 'Withdrawal within 14 days' });
    }
  };
}

/** How long a subscription gives access, from the provider's status and current period. */
function lifetime({ status, starts, ends, willEnd }) {
  if (status === 'active' && ends) return { state: 'active', until: new Date(ends + (willEnd ? 0 : RENEWAL_SLACK)) };
  if (status === 'past_due' && starts) return { state: 'active', unpaid: true, until: new Date(starts + PAST_DUE_GRACE) };
  if (status === 'pending') return { state: 'pending', until: null };
  return { state: 'ended', until: new Date() };
}

const providers = { stripe, paddle };

/** Reads the subscription from the provider and stores it. Returns the database's answer. */
async function sync(env, fetcher, name, ref, { checkoutRef = null, payment = null } = {}) {
  const s = await providers[name](env, fetcher).subscription(ref);
  if (s.state === 'pending') return { result: 'pending' };
  const paid = payment || s.payment;
  return call(env, fetcher, 'sync_pass_subscription', {
    p_provider: name, p_checkout_ref: checkoutRef, p_subscription_ref: s.ref, p_state: s.state, p_price_id: s.priceId,
    p_until: s.until.toISOString(), p_will_end: s.willEnd,
    p_payment_ref: paid?.ref ?? null, p_amount: paid?.amount ?? null, p_currency: paid?.currency ?? null
  });
}

/** Cancels right away; fine if the provider has already ended it. */
async function endNow(env, fetcher, name, ref) {
  const provider = providers[name](env, fetcher);
  if ((await provider.subscription(ref)).state !== 'ended') await provider.cancelNow(ref);
}

/** A failed email is logged, never undoes a payment or a cancellation. Returns whether it was sent. */
async function email(env, fetcher, to, subject, lines) {
  try {
    const text = `${lines.join('\n\n')}\n\nQuestions? Reply to this email.\n\nSecurityCertPrep\n${SITE}`;
    const res = await fetcher('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { name: 'SecurityCertPrep', email: INBOX }, to: [{ email: to }], subject, textContent: text, tags: ['pass'] })
    });
    if (!res.ok) throw new Error(`Brevo HTTP ${res.status}`);
    return true;
  } catch (error) {
    console.error('pass email failed:', error.message);
    return false;
  }
}
const day = (date) => new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Amsterdam' });
const moment = (date) => `${new Date(date).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Amsterdam' })} (Amsterdam time)`;

/** POST { exam, currency, consent: true } from a signed-in browser. The price always comes from our settings. */
export async function handleCheckout(request, env, fetcher = fetch) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method !== 'POST') return reply(405, { error: 'method' }, CORS);
  const name = env.PAYMENT_PROVIDER;
  const onSale = String(env.PASS_EXAMS || '').split(',').map((id) => id.trim()).filter(Boolean);
  if (!Object.hasOwn(providers, name || '') || !onSale.length || !env.BREVO_API_KEY) return reply(503, { error: 'payments_off' }, CORS);

  const { exam, currency, consent } = await request.json().catch(() => null) || {};
  if (!Object.hasOwn(PASSES, exam) || !onSale.includes(exam) || !CURRENCIES.includes(currency) || consent !== true) {
    return reply(400, { error: 'invalid_request' }, CORS);
  }
  try {
    const user = await signedInUser(request, env, fetcher);
    if (!user) return reply(401, { error: 'sign_in' }, CORS);
    const price = JSON.parse(env.PASS_PRICE_IDS || '{}')[PASSES[exam][0]]?.[currency];
    if (!price) throw new Error(`no ${currency} price id for ${exam}`);
    const order = await call(env, fetcher, 'start_pass_subscription', { p_user: user.id, p_exam: exam, p_provider: name, p_price_id: price });
    const { ref, result } = await providers[name](env, fetcher).open({ order, exam, email: user.email, price, currency });
    if (!ref) throw new Error(`${name} returned no checkout id`);
    // Saved before the buyer can pay: the webhook finds the order by this reference.
    await database(env, fetcher, `pass_subscriptions?id=eq.${order}`, { method: 'PATCH', body: JSON.stringify({ checkout_ref: ref }) });
    return reply(200, result, CORS);
  } catch (error) {
    if (/rate_limited/.test(error.message)) return reply(429, { error: 'rate_limited' }, CORS);
    if (/already_subscribed/.test(error.message)) return reply(409, { error: 'already_subscribed' }, CORS);
    console.error('checkout failed:', error.message);
    return reply(502, { error: 'checkout_failed' }, CORS);
  }
}

/** POST { exam, action: 'cancel' | 'withdraw' } from the signed-in owner. Works after sales are switched off. Safe to repeat. */
export async function handleManage(request, env, fetcher = fetch) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method !== 'POST') return reply(405, { error: 'method' }, CORS);
  const { exam, action } = await request.json().catch(() => null) || {};
  if (!Object.hasOwn(PASSES, exam) || !['cancel', 'withdraw'].includes(action)) return reply(400, { error: 'invalid_request' }, CORS);
  const received = new Date();
  try {
    const user = await signedInUser(request, env, fetcher);
    if (!user) return reply(401, { error: 'sign_in' }, CORS);
    const [row] = await database(env, fetcher,
      `pass_subscriptions?user_id=eq.${user.id}&exam=eq.${exam}&status=eq.active&select=id,provider,subscription_ref,started_at`);
    if (!row) return reply(404, { error: 'no_subscription' }, CORS);
    const provider = providers[row.provider](env, fetcher);
    const title = `${PASSES[exam][1]} exam pass`;

    if (action === 'cancel') {
      // With a failed renewal open, waiting for the period end would let the provider charge again.
      if ((await provider.subscription(row.subscription_ref)).unpaid) await provider.cancelNow(row.subscription_ref);
      else await provider.cancelAtEnd(row.subscription_ref);
      const { access_until: until } = await sync(env, fetcher, row.provider, row.subscription_ref);
      const emailed = await email(env, fetcher, user.email, `Your ${title} won’t renew`, [
        `We received your cancellation on ${moment(received)}.`,
        `Your ${title} won’t renew and you won’t be charged again. You keep access until ${day(until)}.`
      ]);
      return reply(200, { result: 'cancelled', until, emailed }, CORS);
    }

    if (received - new Date(row.started_at) >= WITHDRAW_WINDOW) return reply(409, { error: 'too_late' }, CORS);
    const payments = await database(env, fetcher, `pass_payments?subscription_id=eq.${row.id}&reversed_at=is.null&select=payment_ref`);
    for (const payment of payments) await provider.refund(payment.payment_ref);
    await endNow(env, fetcher, row.provider, row.subscription_ref);
    await call(env, fetcher, 'withdraw_pass', { p_id: row.id });
    const emailed = await email(env, fetcher, user.email, `Your ${title} is cancelled and will be refunded`, [
      `We received your withdrawal on ${moment(received)}.`,
      `Your ${title} has stopped and won’t renew. The full amount goes back to the payment method you used, within 14 days.`,
      'Your free account and your answers stay as they are.'
    ]);
    return reply(200, { result: 'withdrawn', emailed }, CORS);
  } catch (error) {
    console.error(`${action} failed:`, error.message);
    return reply(502, { error: 'manage_failed' }, CORS);
  }
}

async function hmacHex(secret, text) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(text)));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function sameText(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Stripe: "t=…,v1=…" over "t.body". Paddle: "ts=…;h1=…" over "ts:body". Several signatures appear during secret rotation. */
export async function validSignature(provider, header, body, secret, now = Date.now()) {
  if (!header || !secret) return false;
  const [separator, timeKey, signKey, joiner] = provider === 'stripe' ? [',', 't', 'v1', '.'] : [';', 'ts', 'h1', ':'];
  const parts = header.split(separator).map((part) => part.trim().split('='));
  const time = parts.find(([key]) => key === timeKey)?.[1];
  if (!/^\d+$/.test(time || '') || Math.abs(now / 1000 - Number(time)) > TOLERANCE_SECONDS) return false;
  const expected = await hmacHex(secret, `${time}${joiner}${body}`);
  return parts.some(([key, value]) => key === signKey && sameText(value || '', expected));
}

/** What an event is about: a subscription to read again, a Paddle transaction, a lost payment, or null for nothing. */
export function stripeTarget(event) {
  const o = event?.data?.object || {};
  switch (event?.type) {
    case 'checkout.session.completed':
      return o.mode === 'subscription' && o.subscription ? { subscription: o.subscription, checkoutRef: o.id } : null;
    case 'invoice.paid': {
      const ref = o.parent?.subscription_details?.subscription;
      return ref ? { subscription: ref } : null;
    }
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      return { subscription: o.id };
    case 'charge.refunded': // partial refunds keep the pass
      return o.refunded === true && o.payment_intent ? { lost: o.payment_intent, reason: 'refund' } : null;
    case 'charge.dispute.funds_withdrawn':
      return o.payment_intent ? { lost: o.payment_intent, reason: 'dispute' } : null;
    default:
      return null;
  }
}

export function paddleTarget(event) {
  const d = event?.data || {};
  switch (event?.event_type) {
    case 'transaction.completed':
      return { transaction: d.id };
    case 'subscription.created':
      return d.transaction_id ? { transaction: d.transaction_id } : null;
    case 'subscription.updated':
    case 'subscription.canceled':
      return { subscription: d.id };
    case 'adjustment.created':
    case 'adjustment.updated': {
      if (d.status !== 'approved') return null;
      const full = d.type === 'full' || (d.items?.length > 0 && d.items.every((item) => item.type === 'full'));
      if (d.action === 'refund' && full) return { lost: d.transaction_id, reason: 'refund' };
      return d.action === 'chargeback' ? { lost: d.transaction_id, reason: 'dispute' } : null;
    }
    default:
      return null;
  }
}

async function welcome(env, fetcher, { user_id: userId, exam, access_until: until }) {
  const res = await fetcher(`${env.SUPABASE_URL}/auth/v1/admin/users/${userId}`, { headers: keyHeaders(env) });
  const to = res.ok ? (await res.json()).email : null;
  if (!to) return;
  const title = `${PASSES[exam][1]} exam pass`;
  await email(env, fetcher, to, `Your ${title} is active`, [
    `Thanks for subscribing. Your ${title} is active now.`,
    `It renews automatically every month until you cancel. This month runs until about ${day(until)}. Your receipt from the payment provider shows the price.`,
    'Changed your mind? You can get a full refund within 14 days, for any reason.',
    `Cancel or ask for the refund here: ${SITE}/?exam=${exam}#/pass`,
    `Terms of sale: ${SITE}/terms.html\nRefund policy and withdrawal form: ${SITE}/refunds.html`
  ]);
}

/**
 * The provider is read from its signature header, not PAYMENT_PROVIDER: renewals and refunds for earlier
 * sales keep working after a switch. Anything but a 200 makes the provider send the event again.
 */
export async function handleWebhook(request, env, fetcher = fetch) {
  if (request.method !== 'POST') return reply(405, { error: 'method' });
  const name = request.headers.has('stripe-signature') ? 'stripe' : 'paddle';
  const secret = name === 'stripe' ? env.STRIPE_WEBHOOK_SECRET : env.PADDLE_WEBHOOK_SECRET;
  const body = await request.text();
  if (!await validSignature(name, request.headers.get(`${name}-signature`), body, secret)) return reply(401, { error: 'signature' });
  try {
    const event = JSON.parse(body);
    const target = name === 'stripe' ? stripeTarget(event) : paddleTarget(event);
    if (!target) return reply(200, { result: 'ignored' });

    if (target.lost) {
      const ref = await call(env, fetcher, 'reverse_pass_payment', { p_provider: name, p_payment_ref: target.lost, p_reason: target.reason });
      if (ref) await endNow(env, fetcher, name, ref);
      return reply(200, { result: 'reversed' });
    }

    let { subscription, checkoutRef } = target;
    let payment = null;
    if (target.transaction) {
      const found = await paddle(env, fetcher).payment(target.transaction);
      if (!found.payment) return reply(200, { result: 'ignored' }); // transaction.completed follows
      if (!found.subscription) throw new Error('transaction has no subscription yet');
      ({ subscription, payment } = found);
      checkoutRef = target.transaction;
    }
    const synced = await sync(env, fetcher, name, subscription, { checkoutRef, payment });
    if (synced.result === 'started') await welcome(env, fetcher, synced);
    if (synced.result === 'review') {
      await email(env, fetcher, INBOX, 'A pass payment needs a person', [`${name} subscription ${subscription} was paid but gives no access. See docs/PAYMENT-READINESS.md.`]);
    }
    return reply(200, { result: synced.result });
  } catch (error) {
    console.error('webhook failed:', error.message);
    return reply(503, { error: 'try_again' });
  }
}
