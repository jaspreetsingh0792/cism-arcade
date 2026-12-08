# Market trend agent (monthly)

Goal: tell the owner, once a month, whether demand for CISM, CISA and CISSP practice is growing or shrinking, what competitors changed, and whether any signal says SecurityCertPrep should change course.

## Inputs

- `reports/market/data/YYYY-MM.json`, written by `node scripts/market-signals.mjs` just before you run. It holds 24 months of English Wikipedia page views for CISSP, ISACA, ISC2 and the Computer_security baseline. Wikipedia traffic is falling overall, so judge CISSP by its share of the baseline, not by its raw count.
- Earlier reports in `reports/market/` (compare with last month's).
- The web (WebSearch, WebFetch), for:
  - exam news from isaca.org and isc2.org: outline changes, price changes, new or retired exams, candidate numbers;
  - US search volumes for "cissp practice test", "cism practice test" and "cisa practice questions" where a public page shows them (for example seodata.dev keyword pages);
  - competitors: free and paid practice sites and apps (for example FlashGenius, Destination Certification, Pocket Prep, Boson, Udemy practice tests, examcert.app, practicetestgeeks). Note new entrants, price changes, and what they give away free;
  - community size: member counts of the exam subreddits as shown on the subreddit page or a cited source.

## Output

Write `reports/market/YYYY-MM.md`:

1. **Verdict** in one sentence: grow, hold, or pivot, and why.
2. **Demand table**: signal, this month, last month, change, source link.
3. **Competitors**: one table row per competitor that changed, with link.
4. **Exam changes** with dates and links.
5. **Pivot signals** (below): fired or not, one line each.
6. **Recommendation** for the coming month, at most three bullets.

Every number has a source link or is marked "not found".

## Pivot signals

Open an issue labelled `decision` titled "Market: <signal>" if any of these fire:

- CISSP's share of the Computer_security baseline falls for three months running.
- An exam body announces a new outline, price change or retirement for CISM, CISA or CISSP.
- A competitor starts giving away for free what SecurityCertPrep plans to sell (full mocks, full banks).
- A new certification shows strong growth in the same audience (for example an AI security credential from ISACA or ISC2) and SecurityCertPrep does not cover it.

## Finish

Create a branch `agent/market-YYYY-MM`, commit the report and the data file, push, and open a pull request titled "Market report YYYY-MM". Do not merge it.
