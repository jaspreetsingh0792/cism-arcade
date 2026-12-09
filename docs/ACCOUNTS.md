# Turn on accounts (about 20 minutes)

The sign-in page offers Google, email and password, and email links (Microsoft and GitHub were dropped by choice). It shows them greyed out until `js/config.js` points at a Supabase project. Everything below is done in your own accounts.

## 1. Supabase project (5 min)

1. https://supabase.com → New project. Region: **Central EU (Frankfurt)** or another EU region (the privacy page promises the EU). Free plan is fine.
2. SQL Editor → run `supabase/migrations/001_init.sql`, then `002_exam.sql`.
3. Authentication → URL Configuration:
   - Site URL: `https://securitycertprep.com/`
   - Redirect URLs: `https://securitycertprep.com/`, `http://127.0.0.1:8080/`
4. Authentication → Providers → Email: keep it on, with "Confirm email" on. Minimum password length 8.
5. Project Settings → API: copy the **Project URL** and the **anon public** key into `js/config.js` (`supabaseUrl`, `supabaseAnonKey`). Never the service_role key.

Each provider below needs Supabase's callback URL, shown on its provider page: `https://<project-ref>.supabase.co/auth/v1/callback`.

## 2. Google (5 min)

1. https://console.cloud.google.com → new project "SecurityCertPrep".
2. APIs & Services → OAuth consent screen: External, app name SecurityCertPrep, support email, authorised domain `securitycertprep.com`, privacy policy `https://securitycertprep.com/privacy.html`. Scopes: email, profile, openid.
3. Credentials → Create OAuth client ID → Web application. Authorised redirect URI: the Supabase callback URL.
4. Paste the client ID and secret into Supabase → Authentication → Providers → Google → enable.
5. Publish the consent screen (Testing mode only lets test users sign in).

## 3. Email that arrives (3 min)

Supabase's built-in mailer is rate-limited to a few emails an hour. Before real traffic, set Authentication → SMTP to a sender such as Resend or Postmark with `no-reply@securitycertprep.com`, and add the SPF and DKIM records they give you in Cloudflare DNS.

## 4. Ship

Commit `js/config.js`, push to `main`. The Account page then shows working buttons. Test each one once.
