# Self-hosted services on Coolify

The site itself runs on GitHub Pages for free and does not need this server. Coolify runs the extra services SecurityCertPrep owns: visit analytics now, error tracking and others later.

## What runs where

| Tool | Needed | Where | Why |
| --- | --- | --- | --- |
| GitHub Pages | Now | GitHub | Hosts securitycertprep.com for free |
| Supabase | When accounts open | supabase.com, EU region | Sign-in and saved progress (already built in the app) |
| Umami | Now | Coolify, `stats.securitycertprep.com` | Cookieless visit counts and the funnel events the app sends |
| GlitchTip | Later | Coolify, `errors.securitycertprep.com` | Error reports; needs a browser SDK added to the app first |
| Documenso | When the first reviewer or sponsor signs | Coolify, `sign.securitycertprep.com` | Contracts for paid question reviewers and sponsors |
| Penpot | Optional | Coolify or penpot.app | Design files for marketing images |
| PocketBase, Better Auth | Not needed | — | Supabase already covers the database and sign-in |

## 1. Server

Any VPS with at least 2 vCPU, 2 GB RAM and 30 GB disk, running Ubuntu 24.04 LTS. A small Hetzner or similar cloud server costs roughly €5 a month (check current prices).

## 2. Install Coolify

```bash
ssh root@<server-ip>
curl -fsSL https://cdn.coollabs.io/coolify/install.sh | bash
```

Open `http://<server-ip>:8000`, create the admin account straight away, then set the instance domain to `coolify.securitycertprep.com` under Settings.

## 3. DNS (in Cloudflare, where securitycertprep.com lives)

| Type | Name | Value | Proxy |
| --- | --- | --- | --- |
| A | coolify | <server-ip> | DNS only |
| A | stats | <server-ip> | DNS only |
| A | errors | <server-ip> | DNS only (later) |

## 4. Umami

1. Coolify → Projects → New → Resource → Services → **Umami**.
2. Domain: `https://stats.securitycertprep.com`. Deploy.
3. Sign in with the default login shown in Coolify's docs and **change the password at once**.
4. Settings → Websites → Add website: name SecurityCertPrep, domain `securitycertprep.com`. Copy the website ID.
5. In `js/config.js` set:
   ```js
   umamiSrc: 'https://stats.securitycertprep.com/script.js',
   umamiWebsiteId: '<the website ID>',
   umamiDomains: 'securitycertprep.com'
   ```
   Commit and merge. The guide pages pick up the same values when they are rebuilt on deploy.
6. Funnel events the app sends: `first-answer`, `five-answers`, `sign-in-requested`, `mock-finished`. Screen views arrive as `/app/<exam>/<screen>`.

## 5. Backups

Coolify → the Umami service → its Postgres database → Backups: daily, keep 14. Add an S3-compatible destination (for example Cloudflare R2) so backups do not live only on the same server.

## 6. Security

- Turn on Coolify's two-factor sign-in.
- Allow SSH by key only, and close port 8000 once the Coolify domain works.
- Update Coolify from its dashboard monthly.
