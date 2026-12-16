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
 *
 * @param {string} exam exam id, for example "cism"
 * @param {Storage} [storage] defaults to localStorage; tests pass their own
 * @param {{exam: string, expires_at: string}[]} [entitlements] the signed-in user's passes
 * @param {Date} [now]
 */
export const PREMIUM_DEV_KEY = 'cism.premium.dev';

export const PASS_MONTHS = 6;

/**
 * Planned exam pass prices, shown while payments are off (competitor analysis, 2026-12-16).
 * "entry" exams are marked passTier: 'entry' in js/domains.js; every other exam is "pro".
 * EUR prices include VAT.
 */
export const PASS_PRICES = {
  USD: { pro: '$29', entry: '$19' },
  INR: { pro: '₹799', entry: '₹499' },
  EUR: { pro: '€27', entry: '€18' }
};

/** Currency from the browser's time zone: India → INR, the Americas → USD, everywhere else → EUR. */
export function passCurrency(timeZone = '') {
  const zone = String(timeZone || '');
  if (zone === 'Asia/Kolkata' || zone === 'Asia/Calcutta') return 'INR';
  if (zone.startsWith('America/')) return 'USD';
  return 'EUR';
}

export function passPrice(exam, timeZone = '') {
  return PASS_PRICES[passCurrency(timeZone)][exam?.passTier === 'entry' ? 'entry' : 'pro'];
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export function passFor(exam, entitlements = [], now = new Date()) {
  const id = String(exam || '').trim().toLowerCase();
  return (entitlements || [])
    .filter((row) => (row.exam === id || row.exam === 'all') && new Date(row.expires_at) > now)
    .sort((a, b) => new Date(b.expires_at) - new Date(a.expires_at))[0] || null;
}

export function isPremium(exam, storage = globalThis.localStorage, entitlements = [], now = new Date()) {
  if (passFor(exam, entitlements, now)) return true;
  const host = globalThis.location?.hostname;
  if (host && !LOCAL_HOSTS.has(host)) return false;
  let raw = '';
  try {
    raw = storage?.getItem(PREMIUM_DEV_KEY) || '';
  } catch {
    return false;
  }
  const value = String(raw).trim().toLowerCase();
  if (!value) return false;
  if (value === '1' || value === 'true' || value === 'all') return true;
  const id = String(exam || '').trim().toLowerCase();
  if (!id) return false;
  return value.split(/[\s,]+/).filter(Boolean).includes(id);
}
