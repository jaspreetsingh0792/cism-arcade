# SEO growth: how to audit, validate and monitor

All SEO pages are generated. Edit sources, never the built HTML.

| Source | Builds |
| --- | --- |
| `scripts/build-pages.mjs` | every exam hub, topic page, daily page, compare page, `/about/`, `sitemap.xml`, `robots.txt`, `llms.txt`, `page-lastmod.json` |
| `scripts/seo-content/cism.mjs` | CISM landing copy, the 10 landing samples, 4 domain pages, 4 guides, notes on ranking topic pages, `RANKING_URLS` |
| `index.html`, `privacy.html` | hand-written; the homepage's crawlable guide list is in `<footer class="guide-foot">` |
| `js/domains.js` | exam names, formats, domain names and weights |

Generated outputs are gitignored except `compare/*.html` and `daily/*.html`, which the deploy regenerates anyway. After a local build, run `git checkout -- compare daily` and delete `daily/answer.html` unless you mean to commit them.

## Run the checks

```bash
npm test                          # includes test/seo-site, cism-landing, seo-analytics, gsc-report
node scripts/audit-seo.mjs        # writes .seo-audit/summary.md and report.json (gitignored)
node scripts/build-pages.mjs      # writes the pages locally
```

The audit builds the site in memory, so it does not depend on what is on disk. It reports sitemap problems, indexability, canonicals, duplicate titles and descriptions, H1 problems, heading skips, orphans, broken links, JSON-LD errors, missing alt text, pages under 80 words of static text and near-duplicate pages (5-word shingles, 50% overlap or more, within one exam and page type). `report.json` has a row per page with word count, incoming and outgoing links and lastmod.

Local results say what we publish. They do not say what Google has indexed: only Search Console URL Inspection can tell you that.

## Sitemap rules

- In: home, privacy, about, the 21 exam hubs, CISM domain pages and guides, compare pages, free tools (`/tools/cvss-calculator.html`, added 17 December 2026, 489 → 490), the trainers page (`/trainers/`, added 18 December 2026), daily hubs and day pages, and topic pages with 20 or more questions.
- Also in: every URL in `RANKING_URLS` (`scripts/seo-content/cism.mjs`), whatever its size. Add a URL there when Search Console shows it at position 20 or better with real impressions.
- Also in: the Search Console batches in `scripts/seo-content/sitemap-batches.mjs`. Each batch is 25–50 smaller topic pages, chosen by a written rule from Search Console data, with the date it was added.
  - **Batch 1, 16 December 2026:** 45 pages with 3 or more impressions in the last 3 months, or 2 impressions at an average position of 10 or better. Only distinct topics, not pages that overlap a deeper sibling or show every question of a 2–3 question topic. This took the sitemap from 409 to 454 URLs.
  - **Batch 2, 17 December 2026:** Owner requested an early release. Added 25 distinct topics by impressions, breaking ties by average position and URL. The two batches are too close together to isolate their effects. Review coverage for both together.
  - Before adding the next batch, wait 3–4 weeks and check Indexing → Pages for the batch URLs. If many are "Crawled, currently not indexed", improve those pages before adding more.
- Also in: every topic page with a study guide, whatever its size. Adding a guide to a page with fewer than 20 questions therefore adds it to the sitemap; update the `SITEMAP` fingerprint in the private `factory/weekly.py` and the pilot fingerprint in `scripts/factory/check.mjs` (`--complete`) at the same time.
- **Topic study guides, 17 December 2026:** 24 topic pages that Google had crawled but not indexed now carry their own study guide (`scripts/seo-content/topic-guides.mjs`): explanation, reference table, worked example and answer tips. URLs and questions are unchanged. Nine of them, with fewer than 20 questions, joined the sitemap the same day (480 → 489). Baseline: 0 of these 24 indexed. Compare on 31 December with the Indexing check in the private banks repo. **Fact check, 17 December 2026:** every CVSS v3.1 example score recomputed with the specification formula (7.5, 7.8, 9.8 and 6.1 all match); TLP 2.0 label definitions checked against first.org/tlp; hashcat modes, Windows and Sysmon event IDs, STRIDE, PASTA, Purdue levels, ISA/IEC 62443 terms, FIPS 203/204/205 (August 2024), STIX/TAXII and the SLE/ALE example checked against the standards. One change: the quantum page no longer implies AES-128 is broken. Not reviewed by an outside subject-matter expert.
- Out: redirects, `noindex` pages, `/factory/`, `/home/`, daily confirm, unsubscribe, answer and today pages, and app routes (`#/…`). Other smaller topic pages stay indexable and linked from their hub, but are not listed.
- `lastmod` follows content (`scripts/lastmod.mjs`). Before building, the deploy runs `node scripts/fetch-lastmod.mjs`, which downloads the live `page-lastmod.json` with a 10-second timeout and up to 3 tries, validates it, and only then replaces the local copy.
  - A page keeps its date while its *content* is unchanged: title, description, canonical, robots and the visible text of `<main>`. Changes to markup, classes, analytics attributes or `?v=` stamps do not count. A page gets the build date when its content changes, and a new page gets the build date.
  - HTTP 404 (nothing published yet) seeds dates from git. Any other failure, such as a timeout, network error, HTML error page or invalid JSON, leaves `<lastmod>` out of that build with a warning in the deploy log, rather than guessing. Invalid or future dates in the file are treated as unknown.
- `/app/<exam>/<route>` paths in Umami are virtual page views from the app. They are not URLs and must never go into the sitemap or internal links.

## Priority pages and their search intent

| URL | Intent |
| --- | --- |
| `/cism/` | CISM practice questions, free CISM practice test, CISM questions with explanations |
| `/cism/domain-1/` … `/cism/domain-4/` | CISM domain N practice and revision |
| `/cism/guides/think-like-a-cism-manager.html` | CISM manager mindset |
| `/cism/guides/first-best-most-questions.html` | CISM FIRST, BEST, MOST questions |
| `/cism/guides/30-day-study-plan.html` | CISM study plan |
| `/cism/guides/cism-exam-outline-2026.html` | CISM exam outline changes 2026 |
| `/compare/cism-vs-cisa-vs-cissp.html` | CISM vs CISA vs CISSP |
| `/cisa/`, `/cissp/`, `/secplus/` | `<exam>` practice questions |
| `RANKING_URLS` topic pages | their existing topic: keep the URL and the intent |

CISM "scenario-based practice questions" has no page of its own on purpose: the ten samples on `/cism/` serve that intent. A separate page would compete with `/cism/`.

## Search Console routine (owner, about 20 minutes a week)

1. **Performance → Pages, last 7 days vs the previous 7.** Export both as CSV, plus the Queries tab, then run:
   ```bash
   node scripts/gsc-report.mjs --pages Pages.csv --queries Queries.csv --previous-pages Pages-previous.csv --min-impressions 10
   ```
   Positions 4–10: improve the title, description and opening answer. Positions 11–20: improve content and internal links. Below 40: check whether we have a page for that query at all. While the site is small, keep `--min-impressions` at 10 or more and don't act on one or two impressions.
2. **Cannibalisation.** In Performance, filter a query and open the Pages tab. If two of our URLs share impressions for the same intent, strengthen one, link the other to it, or merge them. Don't create a new page. Pass a query–page CSV with `--pairs` to list these automatically.
3. **Indexing → Pages.** "Discovered, currently not indexed" means Google knows the URL but has not fetched it yet. That is a crawl-priority problem, so improve internal links and sitemap focus. "Crawled, currently not indexed" means Google fetched the page and chose not to index it. That is usually a quality or duplication judgement, so improve the page or consolidate it. Check the examples Search Console lists before acting. Many are small topic pages that are intentionally not in the sitemap.
4. **Google-selected canonical.** In URL Inspection, compare "User-declared canonical" with "Google-selected canonical". A mismatch on an indexable page means Google sees it as a duplicate of the page it chose.
5. **Sitemaps.** Check that the sitemap status is Success. The "discovered URLs" count should match `grep -c '<loc>' sitemap.xml` from the deployed build.

## Umami: is organic search turning into practice?

- Static pages count their own path, such as `/cism/` or `/cism/domain-2/`. The app counts virtual paths `/app/<exam>/<route>`. A first-time visitor who has not picked an exam is counted as `/app/none/home`. Earlier, that visit was counted as `/app/cism/home`.
  - **Attribution change date: 16 December 2026.** It took effect with the deploy of PR #63 (merge commit `25e4bdc`), at about 18:48 UTC.
  - CISM app numbers before that date include every first-time homepage visit, for all exams. Compare CISM before and after only from that date.
- Domain pages send `seo-domain-practice-click` (`exam`, `page=domain`, `domain=d1…d4`, `cta`). They open free practice with that domain selected (`?exam=cism&domain=N`), but the session does not start until the visitor presses Start.
- Topic pages (both practice buttons, `seo-practice-click` with `page=topic`) open free practice offering only that topic (`?exam=<id>&topic=<slug>`, plus the slugs of one-question topics merged into the page, comma-separated). The app matches slugs with `topicSlug()` in `js/domains.js`, which the build also uses, and again waits for Start. `test/topic-entry.test.js` checks every topic page finds exactly the questions it promises.
- `session-start` is sent once for each new session, after its questions are chosen:
  - not when a saved session is resumed
  - not when the set is empty
  - not on re-render
  - it carries `domain` only for domain practice.
- The funnel: static page view (Referrer = Google) → `seo-practice-click`, `seo-mock-click`, `seo-domain-click`, `seo-domain-practice-click`, `seo-daily-click` or `study-guide-practice-click` (properties `exam`, `page`, `cta`, `domain`) → `session-start` (`exam`, `kind`, `domain`) → `first-answer` → `five-answers` → `mock-finished` → `second-study-day` → `paywall-click` → `pass-waitlist`.
- Compare the same weekday ranges. One Reddit thread can triple a day's traffic, so read organic search on its own: filter Referrer to google, bing and duckduckgo.

## Campaign links (UTM)

Use UTMs only on links posted outside the site, never on internal links or canonicals. Lower case, hyphens.

| Where | Example |
| --- | --- |
| Reddit | `?utm_source=reddit&utm_medium=organic_social&utm_campaign=cism_practice&utm_content=domain_1_guide` |
| LinkedIn | `?utm_source=linkedin&utm_medium=organic_social&utm_campaign=cism_practice&utm_content=first_best_most_post` |
| Email (daily) | `?utm_source=daily_email&utm_medium=email&utm_campaign=daily_question&utm_content=cism` |
| Study group | `?utm_source=study_group&utm_medium=community&utm_campaign=cism_study_plan&utm_content=<group-slug>` |
| Newsletter | `?utm_source=<newsletter-slug>&utm_medium=newsletter&utm_campaign=cism_practice&utm_content=<issue-date>` |

The app strips `?exam=` itself. UTMs on static pages do not change the canonical tag, so they cannot create duplicate pages.

## Needs the owner

- Subject-matter review of the hand-written explanations in `scripts/seo-content/cism.mjs`: "why not the others", principles, domain notes and guides. Then set `REVIEWED`.
- Decide where the `Security Architecture` CISM questions belong. The 2026 outline puts information security architecture in Domain 3 (3A1) and enterprise architecture in Domain 1 (1B2). The bank files them under Domain 1.
- Confirm the methodology wording on `/about/`, especially how questions marked `original` were written. Add a named reviewer only if one really reviews the questions.
