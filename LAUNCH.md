# Launch checklist for securitycertprep.com

About 45 minutes in total. Steps 1–5 put the site live; the rest can follow the same day.

## 1. Buy the domain (5 min)

Buy `securitycertprep.com` at Cloudflare Registrar (dash.cloudflare.com → Domain Registration → Register Domains). Cloudflare sells at cost and keeps DNS in the same place.

## 2. Point it at GitHub Pages (5 min)

Cloudflare → securitycertprep.com → DNS → Records. Set every record to **DNS only** (grey cloud) so GitHub can issue the HTTPS certificate.

| Type | Name | Content |
| --- | --- | --- |
| A | @ | 185.199.108.153 |
| A | @ | 185.199.109.153 |
| A | @ | 185.199.110.153 |
| A | @ | 185.199.111.153 |
| AAAA | @ | 2606:50c0:8000::153 |
| AAAA | @ | 2606:50c0:8001::153 |
| AAAA | @ | 2606:50c0:8002::153 |
| AAAA | @ | 2606:50c0:8003::153 |
| CNAME | www | jaspreetsingh0792.github.io |

Also verify the domain with GitHub so nobody else can claim it for their Pages site: GitHub → your Settings → Pages → Add a domain, then add the TXT record it shows.

## 3. Merge the launch branch (5 min)

Branch `launch/securitycertprep` holds the redesign, multi-exam support, SecurityCertPrep branding, guide pages, privacy page, agents and this checklist. Push it, open a pull request into `main`, read it, and merge.

```bash
git push -u origin launch/securitycertprep
gh pr create --base main --head launch/securitycertprep --fill
```

## 4. Switch Pages to the deploy workflow and set the domain (2 min)

The guide pages and sitemap are built at deploy time, so Pages must deploy from GitHub Actions:

```bash
gh api -X PUT repos/jaspreetsingh0792/cism-arcade/pages -f build_type=workflow -f cname=securitycertprep.com
gh workflow run deploy.yml
```

When the certificate is ready (usually within an hour), turn on HTTPS:

```bash
gh api -X PUT repos/jaspreetsingh0792/cism-arcade/pages -F https_enforced=true
```

## 5. Check it (5 min)

- https://securitycertprep.com opens the app; the exam menu switches CISM, CISA, CISSP.
- https://securitycertprep.com/cissp/ and a topic page open, with answers behind "Show the answer".
- https://securitycertprep.com/sitemap.xml lists the pages.
- The old address https://jaspreetsingh0792.github.io/cism-arcade/ forwards to securitycertprep.com.

## 6. Email address (5 min)

Cloudflare → securitycertprep.com → Email → Email Routing: forward `hello@securitycertprep.com` to your own inbox. The privacy page and footer use this address.

## 7. Search engines (10 min)

- Google Search Console → Add property → Domain `securitycertprep.com` → add the TXT record in Cloudflare → Sitemaps → submit `https://securitycertprep.com/sitemap.xml`.
- Bing Webmaster Tools → import from Search Console.

## 8. Turn on the agents (10 min)

1. On your machine: `claude setup-token`, then save the token: `gh secret set CLAUDE_CODE_OAUTH_TOKEN`.
2. Settings → Actions → General → Workflow permissions → tick **Allow GitHub Actions to create and approve pull requests**.
3. Run each once and read what it opens:
   ```bash
   gh workflow run "Agent: market trend"
   gh workflow run "Agent: question writer" -f exam=cissp
   gh workflow run "Agent: community drafts"
   gh workflow run "Agent: weekly brief"
   ```

## 9. Analytics (30 min, any day this week)

Follow [ops/coolify/README.md](ops/coolify/README.md) to run Umami at `stats.securitycertprep.com`, then put its script URL and website ID in `js/config.js`.

## 10. Start sharing

Use [marketing/launch-posts.md](marketing/launch-posts.md) and [marketing/telegram.md](marketing/telegram.md). Read each community's rules first and log every post in [marketing/channels.md](marketing/channels.md).

## Later

- Accounts: create the Supabase project in an **EU region** (the privacy page says so), run `supabase/migrations/001_init.sql` then `002_exam.sql`, and put the project URL and anon key in `js/config.js`. Never the service_role key.
- Ads: apply for AdSense once the guide pages have steady traffic. Ads in the EEA and UK need Google's consent message (AdSense → Privacy & messaging) before they show, and the privacy page must be updated first.
