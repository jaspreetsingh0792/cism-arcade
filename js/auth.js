// Optional Supabase client. Guest mode never imports this module's network client
// unless js/config.js has both a URL and an anon key.

export function configured(config) {
  const url = String(config?.supabaseUrl || '').trim();
  const key = String(config?.supabaseAnonKey || '').trim();
  if (!url || !key) return null;
  if (!/^https?:\/\//i.test(url)) return null;
  return { url, key };
}

export function redirectTo() {
  if (typeof location === 'undefined') return '';
  const url = new URL(location.href);
  url.hash = '';
  url.search = '';
  if (url.pathname.endsWith('/index.html')) {
    url.pathname = url.pathname.slice(0, -'index.html'.length);
  }
  return url.toString();
}

const AUTH_PARAMS = ['code', 'token_hash', 'type', 'error', 'error_code', 'error_description'];

/**
 * What an emailed confirmation, sign-in or reset link put in the address, or null.
 * `clean` is the same address without those parameters.
 */
export function authReturn(href) {
  const url = new URL(href);
  const query = url.searchParams;
  const hash = url.hash.startsWith('#error') ? new URLSearchParams(url.hash.slice(1)) : null;
  const back = {
    code: query.get('code') || '',
    tokenHash: query.get('token_hash') || '',
    type: query.get('type') || 'email',
    errorCode: query.get('error_code') || hash?.get('error_code') || '',
    error: query.get('error_description') || hash?.get('error_description') || ''
  };
  if (!back.code && !back.tokenHash && !back.error) return null;
  for (const key of AUTH_PARAMS) query.delete(key);
  if (hash) url.hash = '';
  return { ...back, clean: url.toString() };
}

/** Shown on the account page when an emailed link came back without signing the visitor in. */
export function authReturnMessage(back, failure = '') {
  const text = `${back.errorCode} ${failure || back.error}`.toLowerCase();
  const reason = /expired|invalid|already/.test(text)
    ? 'That link has expired or was already used.'
    : 'That link opened in a different browser or app from the one you signed up in, so it could not sign you in here.';
  return `${reason} If you were confirming a new account, sign in below with your email and password. Otherwise ask for a new link below.`;
}

export async function connect(config) {
  const cfg = configured(config);
  if (!cfg) return { enabled: false, supabase: null };
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2.47.10');
  const supabase = createClient(cfg.url, cfg.key, {
    auth: {
      flowType: 'pkce',
      detectSessionInUrl: true,
      persistSession: true,
      autoRefreshToken: true
    }
  });
  return { enabled: true, supabase };
}

/**
 * Where a guest goes after signing in from the exam pass page: null, or { join }.
 * `join` is true only when the guest asked to join by email and ticked the consent box before the link was sent;
 * otherwise this is a return destination only and joining needs a separate signed-in click.
 */
export function takeWaitlistReturn(storage, exam, now = Date.now()) {
  try {
    const value = storage.getItem('pass.return');
    storage.removeItem('pass.return');
    const pending = JSON.parse(value);
    return pending?.exam === exam && pending.until > now ? { join: pending.join === true } : null;
  } catch {
    return null;
  }
}

// The automatic code exchange can emit SIGNED_IN without the password recovery event.
// Only trust the flow type returned by the browser's successful PKCE exchange.
export async function exchangeReturn(auth, code) {
  const { data, error } = await auth.exchangeCodeForSession(code);
  return {
    failure: error?.message || '',
    recovery: Boolean(!error && data?.session && data.redirectType === 'PASSWORD_RECOVERY')
  };
}
