/**
 * Paid analytics for one exam.
 *
 * TODO(entitlements): look up a Supabase `entitlements` row keyed by the
 * signed-in user, this exam id, and an expiry. Planned payments are Lemon
 * Squeezy or Paddle; a webhook writes that row. Return true only when the
 * row exists and has not expired. Until that table exists, this returns false.
 *
 * Dev-only override (not a purchase), documented in docs/PROGRESS.md:
 *   localStorage.setItem('cism.premium.dev', '1')           // every exam
 *   localStorage.setItem('cism.premium.dev', 'cism,cissp')  // those exams
 *   localStorage.removeItem('cism.premium.dev')
 * Reload after changing it.
 *
 * This check runs in the browser of an open-source app. It is a soft gate,
 * not an access-control boundary. A server-side analytics_summary() that
 * returns the paid breakdown only for an entitled user is a later phase.
 *
 * @param {string} exam exam id, for example "cism"
 * @param {Storage} [storage] defaults to localStorage; tests pass their own
 */
export const PREMIUM_DEV_KEY = 'cism.premium.dev';

export function isPremium(exam, storage = globalThis.localStorage) {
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
