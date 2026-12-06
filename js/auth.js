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
