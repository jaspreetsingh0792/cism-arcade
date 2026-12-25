/**
 * Exam pass payments for Paddle or Stripe. Plain JavaScript, so Node can test what Deno runs.
 * Payments are OFF until PAYMENT_PROVIDER and PASS_EXAMS are set as Edge Function secrets.
 * Setup: docs/PAYMENT-READINESS.md. Database side: supabase/migrations/019_payments.sql.
 *
 *   PAYMENT_PROVIDER   'paddle' or 'stripe'; anything else means off
 *   PASS_EXAMS         exams on sale, e.g. 'cism' or 'cism,cissp'
 *   PASS_PRICE_IDS     JSON: {"pro":{"USD":"…","INR":"…","EUR":"…"},"entry":{…}}
 *   PADDLE_API_KEY, PADDLE_WEBHOOK_SECRET, PADDLE_SANDBOX ('true' while testing)
 *   STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET
 */
const SITE = 'https://securitycertprep.com';
const CURRENCIES = ['USD', 'INR', 'EUR'];
const TOLERANCE_SECONDS = 300;

/** Mirrors js/domains.js; test/payments.test.js fails if they drift. */
export const TIERS = {
  cism: 'pro', cisa: 'pro', cissp: 'pro', crisc: 'pro', cgeit: 'pro', cdpse: 'pro', ccoa: 'pro',
  aaism: 'pro', aaia: 'pro', cc: 'entry', sscp: 'entry', ccsp: 'pro', csslp: 'pro', cgrc: 'pro',
  issap: 'pro', issep: 'pro', issmp: 'pro', secplus: 'entry', cysa: 'pro', pentest: 'pro', securityx: 'pro'
};

const CORS = {
  'access-control-allow-origin': SITE,
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
  vary: 'Origin'
};
const reply = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

async function database(env, fetcher, path, init) {
  const res = await fetcher(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'content-type': 'application/json' }
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`database ${res.status}: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

async function providerJson(res, name) {
  const body = await res.json();
  if (!res.ok) throw new Error(`${name} ${res.status}: ${body?.error?.code || 'request failed'}`);
  return body;
}

async function stripeCheckout(env, fetcher, { order, exam, email, price }) {
  const session = await providerJson(await fetcher('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      'content-type': 'application/x-www-form-urlencoded',
      'idempotency-key': order
    },
    body: new URLSearchParams({
      mode: 'payment',
      'line_items[0][price]': price,
      'line_items[0][quantity]': '1',
      client_reference_id: order,
      ...(email ? { customer_email: email } : {}),
      success_url: `${SITE}/?exam=${exam}&checkout=done#/pass`,
      cancel_url: `${SITE}/?exam=${exam}#/pass`
    })
  }), 'stripe');
  return { ref: session.id, result: { provider: 'stripe', url: session.url } };
}

async function paddleCheckout(env, fetcher, { order, price, currency }) {
  const host = env.PADDLE_SANDBOX === 'true' ? 'https://sandbox-api.paddle.com' : 'https://api.paddle.com';
  const { data } = await providerJson(await fetcher(`${host}/transactions`, {
    method: 'POST',
    headers: { authorization: `Bearer ${env.PADDLE_API_KEY}`, 'content-type': 'application/json', 'paddle-version': '1' },
    body: JSON.stringify({ items: [{ price_id: price, quantity: 1 }], currency_code: currency, custom_data: { order } })
  }), 'paddle');
  // Paddle.js opens this transaction on our own page (js/checkout.js).
  return { ref: data.id, result: { provider: 'paddle', transactionId: data.id } };
}

/** POST { exam, currency, consent: true } from a signed-in browser. The price always comes from our settings. */
export async function handleCheckout(request, env, fetcher = fetch) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method !== 'POST') return reply(405, { error: 'method' }, CORS);
  const provider = env.PAYMENT_PROVIDER;
  const onSale = String(env.PASS_EXAMS || '').split(',').map((id) => id.trim()).filter(Boolean);
  if (!['paddle', 'stripe'].includes(provider) || !onSale.length) return reply(503, { error: 'payments_off' }, CORS);

  let input;
  try { input = await request.json(); } catch { input = null; }
  const { exam, currency, consent } = input || {};
  if (!Object.hasOwn(TIERS, exam) || !onSale.includes(exam) || !CURRENCIES.includes(currency) || consent !== true) {
    return reply(400, { error: 'invalid_request' }, CORS);
  }
  try {
    const who = await fetcher(`${env.SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: request.headers.get('authorization') || '' }
    });
    const user = who.ok ? await who.json() : null;
    if (!user?.id) return reply(401, { error: 'sign_in' }, CORS);

    const price = JSON.parse(env.PASS_PRICE_IDS || '{}')[TIERS[exam]]?.[currency];
    if (!price) throw new Error(`no ${currency} price id for ${exam}`);
    const order = await database(env, fetcher, 'rpc/start_pass_order', {
      method: 'POST',
      body: JSON.stringify({ p_user: user.id, p_exam: exam, p_provider: provider, p_price_id: price, p_currency: currency })
    });
    const open = provider === 'stripe' ? stripeCheckout : paddleCheckout;
    const { ref, result } = await open(env, fetcher, { order, exam, email: user.email, price, currency });
    if (!ref) throw new Error(`${provider} returned no checkout id`);
    // Saved before the buyer can pay: the webhook finds the order by this reference.
    await database(env, fetcher, `pass_orders?id=eq.${order}`, { method: 'PATCH', body: JSON.stringify({ checkout_ref: ref }) });
    return reply(200, result, CORS);
  } catch (error) {
    if (/rate_limited/.test(error.message)) return reply(429, { error: 'rate_limited' }, CORS);
    console.error('checkout failed:', error.message);
    return reply(502, { error: 'checkout_failed' }, CORS);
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

/** Turns a Stripe event into our terms, or null when it changes nothing. Partial refunds keep the pass. */
export function stripeEvent(event) {
  const o = event?.data?.object || {};
  const base = { id: event.id, type: event.type };
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      if (o.mode !== 'payment' || o.payment_status !== 'paid') return null;
      return { ...base, action: 'paid', ref: o.id, paymentRef: o.payment_intent, currency: o.currency?.toUpperCase(), amount: o.amount_total };
    case 'charge.refunded':
      return o.refunded === true ? { ...base, action: 'refunded', ref: o.payment_intent } : null;
    case 'charge.dispute.funds_withdrawn':
      return { ...base, action: 'disputed', ref: o.payment_intent };
    case 'charge.dispute.funds_reinstated':
      return { ...base, action: 'restored', ref: o.payment_intent };
    default:
      return null;
  }
}

/** The same for Paddle. The buyer can edit an open checkout, so the paid price goes along to be compared with the order. */
export function paddleEvent(event) {
  const d = event?.data || {};
  const base = { id: event.event_id, type: event.event_type };
  if (event.event_type === 'transaction.completed') {
    const items = d.items || [];
    const priceId = items.length === 1 && items[0].quantity === 1 ? items[0].price?.id : null;
    return { ...base, action: 'paid', ref: d.id, paymentRef: d.id, priceId: priceId || 'unexpected-items', currency: d.currency_code, amount: Number(d.details?.totals?.total) || null };
  }
  if (!['adjustment.created', 'adjustment.updated'].includes(event.event_type) || d.status !== 'approved') return null;
  const full = d.type === 'full' || (d.items?.length > 0 && d.items.every((item) => item.type === 'full'));
  if (d.action === 'refund' && full) return { ...base, action: 'refunded', ref: d.transaction_id };
  if (d.action === 'chargeback') return { ...base, action: 'disputed', ref: d.transaction_id };
  if (d.action === 'chargeback_reverse') return { ...base, action: 'restored', ref: d.transaction_id };
  return null;
}

/**
 * The provider is read from its signature header, not PAYMENT_PROVIDER: refunds for old sales
 * keep working after a switch. Anything but a 200 makes the provider send the event again.
 */
export async function handleWebhook(request, env, fetcher = fetch) {
  if (request.method !== 'POST') return reply(405, { error: 'method' });
  const provider = request.headers.has('stripe-signature') ? 'stripe' : 'paddle';
  const secret = provider === 'stripe' ? env.STRIPE_WEBHOOK_SECRET : env.PADDLE_WEBHOOK_SECRET;
  const body = await request.text();
  if (!await validSignature(provider, request.headers.get(`${provider}-signature`), body, secret)) {
    return reply(401, { error: 'signature' });
  }
  try {
    const event = JSON.parse(body);
    const change = provider === 'stripe' ? stripeEvent(event) : paddleEvent(event);
    if (!change) return reply(200, { result: 'ignored' });
    const result = await database(env, fetcher, 'rpc/apply_payment_event', {
      method: 'POST',
      body: JSON.stringify({
        p_provider: provider, p_event_id: change.id, p_type: change.type, p_action: change.action, p_ref: change.ref,
        p_payment_ref: change.paymentRef ?? null, p_price_id: change.priceId ?? null, p_currency: change.currency ?? null, p_amount: change.amount ?? null
      })
    });
    if (result === 'review') console.error(`payment needs a person: ${provider} ${change.ref}`);
    return reply(200, { result });
  } catch (error) {
    console.error('webhook failed:', error.message);
    return reply(503, { error: 'try_again' });
  }
}
