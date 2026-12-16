/**
 * Exam pass (paid tier) for one exam: readiness and full analytics, full-length mocks
 * and unseen mocks. Practice, explanations, the daily quiz and quick mocks stay free.
 *
 * Entitlements come from my_entitlements() (supabase/migrations/011_exam_pass.sql):
 * rows only the owner or, later, the payment webhook can write. Payments are not open yet,
 * so for now nobody has a pass unless the owner adds one by hand.
 *
 * This runs in the browser of an open-source app, so it is a soft gate, not an
 * access-control boundary.
 *
 * Dev-only override on localhost (not a purchase), documented in docs/PROGRESS.md:
 *   localStorage.setItem('cism.premium.dev', '1')           // every exam
 *   localStorage.setItem('cism.premium.dev', 'cism,cissp')  // those exams
 */
export const PREMIUM_DEV_KEY = 'cism.premium.dev';

/** Six calendar months from purchase, one exam, one-time, no renewal. */
export const PASS_MONTHS = 6;

/**
 * Planned exam pass prices, shown while payments are off (competitor analysis, 2026-12-16).
 * "entry" exams are marked passTier: 'entry' in js/domains.js; every other exam is "pro".
 * The EUR prices are meant to include VAT.
 */
export const PASS_PRICES = {
  USD: { pro: 29, entry: 19 },
  INR: { pro: 799, entry: 499 },
  EUR: { pro: 27, entry: 18 }
};
export const CURRENCIES = ['USD', 'INR', 'EUR'];
const SYMBOL = { USD: 'US$', INR: '₹', EUR: '€' };
/** Where an explicit choice on the pass page is remembered (a display preference only). */
export const CURRENCY_KEY = 'cism.pass.currency';

/** Euro-area time zones (as of 2026, including Bulgaria and Croatia) and euro-using territories. */
const EURO_ZONES = new Set([
  'Europe/Amsterdam', 'Europe/Andorra', 'Europe/Athens', 'Europe/Berlin', 'Europe/Bratislava',
  'Europe/Brussels', 'Europe/Dublin', 'Europe/Helsinki', 'Europe/Lisbon', 'Europe/Ljubljana',
  'Europe/Luxembourg', 'Europe/Madrid', 'Europe/Malta', 'Europe/Mariehamn', 'Europe/Monaco',
  'Europe/Nicosia', 'Europe/Paris', 'Europe/Podgorica', 'Europe/Riga', 'Europe/Rome',
  'Europe/San_Marino', 'Europe/Sofia', 'Europe/Tallinn', 'Europe/Vatican', 'Europe/Vienna',
  'Europe/Vilnius', 'Europe/Zagreb', 'Asia/Nicosia', 'Asia/Famagusta',
  'Atlantic/Azores', 'Atlantic/Madeira', 'Atlantic/Canary', 'Africa/Ceuta',
  'Indian/Reunion', 'Indian/Mayotte', 'America/Martinique', 'America/Guadeloupe',
  'America/Cayenne', 'America/St_Barthelemy', 'America/Marigot', 'America/Miquelon'
]);

/**
 * Suggested currency from the browser's time zone: India → INR, the euro area → EUR,
 * everywhere else (including the UK, Switzerland, Canada, Australia, the Gulf and unknown zones) → USD.
 * A time zone says nothing reliable about residence or tax status; it only picks a default.
 */
export function passCurrency(timeZone = '') {
  const zone = String(timeZone || '');
  if (zone === 'Asia/Kolkata' || zone === 'Asia/Calcutta') return 'INR';
  if (EURO_ZONES.has(zone)) return 'EUR';
  return 'USD';
}

function readStorage(storage, key) {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** The currency to show: a valid stored choice wins over the time-zone suggestion. */
export function chosenCurrency(timeZone = '', storage = globalThis.localStorage) {
  const saved = String(readStorage(storage, CURRENCY_KEY) || '').toUpperCase();
  return CURRENCIES.includes(saved) ? saved : passCurrency(timeZone);
}

/** Remembers an explicit choice; returns false when the value is unknown or storage is blocked. */
export function saveCurrency(value, storage = globalThis.localStorage) {
  const code = String(value || '').toUpperCase();
  if (!CURRENCIES.includes(code)) return false;
  try {
    storage.setItem(CURRENCY_KEY, code);
    return true;
  } catch {
    return false;
  }
}

export function passTier(exam) {
  return exam?.passTier === 'entry' ? 'entry' : 'pro';
}

/** "US$29", "₹799" or "€27". The second argument is a currency code or, as before, a time zone. */
export function passPrice(exam, currencyOrZone = '') {
  const code = CURRENCIES.includes(currencyOrZone) ? currencyOrZone : passCurrency(currencyOrZone);
  return `${SYMBOL[code]}${PASS_PRICES[code][passTier(exam)]}`;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

function validRow(row) {
  return Boolean(row) && typeof row.exam === 'string' && !Number.isNaN(new Date(row.expires_at).getTime());
}

/** Keeps only well-formed entitlement rows. */
export function cleanEntitlements(rows) {
  return Array.isArray(rows) ? rows.filter(validRow).map((row) => ({ exam: row.exam, expires_at: String(row.expires_at) })) : [];
}

/** The latest-expiring active pass for this exam (or 'all'), or null. Expires exactly at expires_at. */
export function passFor(exam, entitlements = [], now = new Date()) {
  const id = String(exam || '').trim().toLowerCase();
  return cleanEntitlements(entitlements)
    .filter((row) => (row.exam === id || row.exam === 'all') && new Date(row.expires_at) > now)
    .sort((a, b) => new Date(b.expires_at) - new Date(a.expires_at))[0] || null;
}

/** The localhost-only development override. Never on a real host. */
export function devOverride(exam, storage = globalThis.localStorage, host = globalThis.location?.hostname) {
  if (host && !LOCAL_HOSTS.has(host)) return false;
  const value = String(readStorage(storage, PREMIUM_DEV_KEY) || '').trim().toLowerCase();
  if (!value) return false;
  if (value === '1' || value === 'true' || value === 'all') return true;
  const id = String(exam || '').trim().toLowerCase();
  return Boolean(id) && value.split(/[\s,]+/).filter(Boolean).includes(id);
}

/**
 * One answer to "can this person use the exam pass for this exam?".
 * `entitlements` is the app's entitlement state { status: 'guest'|'loading'|'ready'|'error', rows },
 * or, as before, a plain array of rows (treated as loaded).
 * Returns { status, premium, pass }, where status is
 *   'guest'   not signed in
 *   'loading' a signed-in check is still running (no access yet, but not "free" either)
 *   'error'   the check failed (no access; offer a retry)
 *   'none'    checked: no pass for this exam
 *   'active'  checked: an unexpired pass (pass = that row)
 *   'dev'     localhost override, no real pass and no expiry
 */
export function passStatus(exam, entitlements, { storage = globalThis.localStorage, now = new Date(), host = globalThis.location?.hostname } = {}) {
  const state = Array.isArray(entitlements) ? { status: 'ready', rows: entitlements } : (entitlements || { status: 'guest', rows: [] });
  const pass = state.status === 'ready' ? passFor(exam, state.rows, now) : null;
  if (pass) return { status: 'active', premium: true, pass };
  if (devOverride(exam, storage, host)) return { status: 'dev', premium: true, pass: null };
  return { status: state.status === 'ready' ? 'none' : (state.status || 'guest'), premium: false, pass: null };
}

export function isPremium(exam, storage = globalThis.localStorage, entitlements = [], now = new Date()) {
  return passStatus(exam, entitlements, { storage, now }).premium;
}

/** Session kinds that need the pass to start or to resume after an interruption. */
export const PAID_KINDS = new Set(['full', 'unseen', 'unseen-full', 'focus', 'legacy-paid']);

/**
 * What kind of session this is. New sessions carry meta.kind; older saved ones are inferred
 * conservatively: any mock that is not a 25-question "Quick mock", and the old "Focus areas" drill, count as paid.
 */
export function sessionKind(session) {
  if (session?.meta?.kind) return session.meta.kind;
  if (session?.mode === 'mock') {
    return session.label === 'Quick mock' && session.questions.length <= 25 ? 'quick' : 'legacy-paid';
  }
  if (session?.mode === 'drill' && session.label === 'Focus areas') return 'focus';
  return 'legacy-free';
}

/**
 * Whether a saved (interrupted) session may be resumed. One policy for the Resume button,
 * #/session, start-up and reload. An uninterrupted session in memory is never re-checked,
 * so a pass that expires during a mock still lets that mock finish.
 *   'resume' open it
 *   'wait'   paid, and the pass check is still running: keep it and ask again later
 *   'locked' paid, and there is no active pass: keep it so it can resume once there is
 *   'drop'   malformed, another exam, another account, or an old session holding private questions
 * @param ctx { exam, userId, access: passStatus() result, publicBank }
 */
export function restoreDecision(session, { exam, userId = null, access, publicBank } = {}) {
  if (!session || !Array.isArray(session.questions) || !session.questions.length) return 'drop';
  const meta = session.meta;
  if (meta) {
    if (meta.exam !== exam) return 'drop';
    if (meta.owner && meta.owner !== userId) return 'drop';
  } else if (publicBank && session.questions.some((q) => q?.bank !== publicBank)) {
    // An old session with no owner may hold another account's imported questions.
    return 'drop';
  }
  if (!PAID_KINDS.has(sessionKind(session))) return 'resume';
  if (access?.premium) return 'resume';
  if (access?.status === 'loading') return 'wait';
  return 'locked';
}

/**
 * Paid actions are checked where they run, not only by hiding buttons.
 * Returns '' when allowed, 'wait' while the pass check runs, or 'pass' to send the user to #/pass.
 */
export function paidActionGate(access) {
  if (access?.premium) return '';
  return access?.status === 'loading' ? 'wait' : 'pass';
}
