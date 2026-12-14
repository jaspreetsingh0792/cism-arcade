# SecurityCertPrep

Free, open-source practice for 21 security certifications from ISACA, ISC2 and CompTIA, live at [securitycertprep.com](https://securitycertprep.com). Every answer explains the trap behind the wrong options. Instant explanations, a stats dashboard, timed mocks, and optional accounts. The app has no build step and runs as a static site before any backend keys are set.

**Unofficial.** Not affiliated with or endorsed by ISACA, ISC2 or CompTIA. Certification names are trademarks of their owners. The built-in questions are original practice items, not exam, QAE, Review Manual or Official Practice Test content. Readiness figures are study estimates, not a prediction of any exam score.

Launching or running the site: [LAUNCH.md](LAUNCH.md) · agent team: [agents/](agents/README.md) · self-hosted services: [ops/coolify](ops/coolify/README.md) · outreach: [marketing/](marketing/channels.md)

![Practice, with the explanation, trap, and memory hook](docs/screenshots/practice.png)

![Dashboard: readiness, domains, timing, and mock pace](docs/screenshots/dashboard.png)

## What you can do

- **Practice** with instant feedback: explanation, the trap, and a memory hook. Change your mind before you check; that change is recorded.
- **Mock exam** at the real pace: 150 questions / 240 minutes is 1.6 minutes each. A quick mock is 25 questions and 40 minutes. A full mock uses up to 150 and scales the clock when the bank is shorter.
- **Topic drills**, **review missed**, **spaced repetition**, and a **daily set** of five.
- **Dashboard**: accuracy overall, by domain, and by topic; median and average time; time on correct answers versus misses; slowest topics; stronger and weaker areas; a 14-day streak and questions-per-day; mock history with pace against 1.6 min/question; repeated misses and the wrong choices you keep picking.
- **Guest mode.** With no account, everything is stored in this browser (`localStorage`). The site is usable the moment it is published.
- **Optional accounts** (magic link, GitHub, or Google) so progress follows you. On sign-in you can copy guest data into the account.
- **Bring your own bank.** CSV or JSON. Private to you. Never published by this app.
- **Export** attempts, mocks, spaced-repetition state, and private banks.

The outline used for weights and mock mixes is the one effective **3 November 2026**:

| Domain | Weight |
|---|---|
| 1 Information Security Governance | 18% |
| 2 Information Security Risk Management | 20% |
| 3 Information Security Program | 33% |
| 4 Incident Management | 29% |

The built-in public bank is **103 original Domain 1 questions**. Domains 2–4 are empty until you import a bank you have the rights to use. A full mock still runs; it says when it is shorter than 150.

## Use it

Open `index.html`, or the GitHub Pages site. For a local server:

```bash
python3 -m http.server 8080
```

Then visit `http://127.0.0.1:8080/`. A module script will not load from a `file://` URL.

The question banks (`data/questions.json`, `data/exams/*.json`) are in the private repo `cism-arcade-banks`, so the full banks can't be cloned from here. To run the site or the tests locally, copy them in:

```bash
gh repo clone jaspreetsingh0792/cism-arcade-banks .banks && cp .banks/data/questions.json data/ && cp .banks/data/exams/*.json data/exams/ && rm -rf .banks
```

On the live site the app gets one question at a time from Supabase (`get_question`); the deploy copies the banks there.

Published daily quizzes stay at the old addresses:

- [`daily/today.html`](daily/today.html) redirects to the latest `daily/day-N.html`
- [`daily/day-1.html`](daily/day-1.html) is the Day 1 set

Answering there records an attempt in the same store as the dashboard.

## Exams

21 exams are built in:

- ISACA: CISM, CISA, CRISC, CGEIT, CDPSE, CCOA, AAISM, AAIA
- ISC2: CISSP, CC, SSCP, CCSP, CSSLP, CGRC, ISSAP, ISSEP, ISSMP
- CompTIA: Security+ (SY0-801), CySA+ (CS0-004), PenTest+ (PT0-003), SecurityX (CAS-005)

First-time visitors pick one from the certification chooser; after that, use the menu at the top or link directly with `?exam=<id>` (for example `?exam=secplus`). The app remembers the last one used. Each exam keeps its own stats, mocks and private banks. Attempts saved before exams existed count as CISM.

Hand-written questions are marked `"source": "original"`. Most of the bank is written by `scripts/qgen/qgen.mjs`: it plans subtopics from each official outline, writes questions in batches with the local Claude CLI, has an independent second pass check every answer key (keep, fix or drop), then assembles the bank with near-duplicates removed and answer positions balanced. Those are marked `"source": "generated"`. The target is 1,000 per exam; `node scripts/qgen/qgen.mjs status` shows progress, and `data/exams/counts.json` feeds the chooser.

The guide pages (`/cism/`, `/cisa/`, `/cissp/` and one page per topic), `sitemap.xml` and `robots.txt` are built from the banks by `node scripts/build-pages.mjs`. The deploy workflow runs it, so the built files are not committed.

Pull requests that touch a bank go through the gates in [docs/quality-pipeline.md](docs/quality-pipeline.md). Deterministic checks run in GitHub Actions, and an AI review comments on the changed questions. The owner merges.

To add an exam, add an entry to `EXAMS` in [`js/domains.js`](js/domains.js) (outline, weights that sum to 1, question count and minutes, the owner's trademark line and score scale) and a bank file under `data/exams/`. `npm test` checks every entry.

## Accounts (optional)

Guest mode is the default and needs nothing from you. Accounts use [Supabase](https://supabase.com) because the free tier includes Auth, Postgres, and Row Level Security, and the site stays a static frontend. The anon key is public in the browser. Privacy is the database policies, not a hidden key. Do not put the `service_role` key in this repo.

1. Create a Supabase project.
2. **Authentication → URL configuration.** Set the Site URL to the Pages origin (or `http://127.0.0.1:8080` while you try it). Add redirect URLs for every place people sign in, including the trailing slash the app uses:
   - `https://<you>.github.io/<repo>/`
   - `http://127.0.0.1:8080/`
   - `http://localhost:8080/`
3. **Authentication → Providers.** Email (magic link) works once the URL allow-list includes your site. Turn on GitHub and/or Google only if you want those buttons; if a provider is off, the button shows Supabase’s error and guest mode is unchanged. The free email sender is rate-limited.
4. Open **SQL Editor** and run [`supabase/migrations/001_init.sql`](supabase/migrations/001_init.sql), then [`supabase/migrations/002_exam.sql`](supabase/migrations/002_exam.sql), which tags rows with their exam. That creates `attempts`, `sessions`, `banks`, and `srs_states`, enables and forces Row Level Security, and grants `authenticated` access only to the signed-in user’s own rows. `anon` gets nothing. There is no policy that lets one person read another person’s bank.
5. In **Project Settings → API**, copy the project URL and the **anon public** key into [`js/config.js`](js/config.js):

```js
export const CONFIG = {
  supabaseUrl: 'https://xxxxxxxx.supabase.co',
  supabaseAnonKey: 'your-anon-key'
};
```

6. Commit and push (or refresh your local server). Sign-in appears on **Account**. After sign-in, a banner offers to copy guest progress into the account. You can remove the browser-only copy as part of that.

Leave both strings empty to stay in guest mode. A configured project that cannot be reached still leaves practice working; the account page says the auth library did not load.

## Bring your own questions

Only import questions you have the right to use. Imported banks stay in this browser, or in your account if you are signed in. This app does not publish or share them. Do not import ISACA QAE items, Review Manual text, course banks, or exam dumps.

Templates: [`data/sample-bank.csv`](data/sample-bank.csv) and [`data/sample-bank.json`](data/sample-bank.json). The sample is original template text covering domains 2–4 so you can see a private bank on the dashboard. It is not exam content.

### CSV

Header row, then one question per row. Quotes follow normal CSV rules, so stems can contain commas.

| Column | Required | Notes |
|---|---|---|
| `stem` | yes | The question. `question` is accepted as an alias. |
| `option_a` … `option_d` | yes | Four distinct choices, in A–D order. |
| `answer` | yes | `A`–`D`, `1`–`4`, or the exact text of the correct option. |
| `explanation` | no | Shown after the answer. |
| `rationale_a` … `rationale_d` | no | Why that option is right or wrong. |
| `domain` | no | `1`–`4`, or a name containing governance, risk, program, or incident. |
| `topic` | no | Short label. Also used as a tag. |
| `tags` | no | Extra tags, split on `\|` or `;`. |
| `trap` | no | The tempting wrong idea. |
| `hook` | no | One-line memory hook. |
| `source` | no | Defaults to `imported`. |
| `id` | no | Your id. Generated if omitted. Must be unique in the file. |

### JSON

Either an array of questions, or `{ "name": "My bank", "questions": [ ... ] }`. `options` may be an array of four strings or `{ "A", "B", "C", "D" }`. `answer` may be `"A"`–`"D"`, the exact option text, or a number `0`–`3` (zero-based). Letters work in both formats; the numeric rules differ so a spreadsheet `1` still means A.

```json
{
  "name": "My bank",
  "questions": [
    {
      "id": "risk-1",
      "domain": 2,
      "topic": "Risk acceptance",
      "tags": ["Risk acceptance"],
      "stem": "…",
      "options": ["…", "…", "…", "…"],
      "answer": "B",
      "explanation": "…",
      "rationales": ["…", null, "…", "…"],
      "trap": "…",
      "hook": "…",
      "source": "my-notes"
    }
  ]
}
```

Files over 2 MB or 2,000 questions are rejected. A bad row rejects the file so questions are not silently dropped. **Banks → Download my data** exports your attempts, mocks, spaced-repetition state, and private banks. **Restore a data export** merges that file back (by id).

## Readiness estimate

Each domain shows a study readiness number from 0 to 100 once you have at least five attempts there. It blends recent accuracy (last 30 attempts, weighted 75%) with coverage (how many of that domain’s questions you have seen, 25%). Confidence is low under 12 attempts or under 25% coverage, medium until 30 attempts and 50% coverage, then higher.

The overall number weights those domain estimates by the outline (18 / 20 / 33 / 29) and renormalizes over the domains that have an estimate. Domains you have not practiced are left out, and the screen says so.

ISACA reports the real exam on a **200–800** scale. This app does not estimate that score.

## Daily pages

A publisher can keep shipping `daily/day-N.html` and pointing `daily/today.html` at it. `today.html` is a refresh plus `location.replace('day-N.html')`. Each day file is self-contained: a `DAY` constant, a `QUESTIONS` array (`id`, `t`, `k`, `q`, `choices`, `answer`, `x`, `b`, `m`), and the `cismDaily_v1` local streak.

Day 1 also loads `js/daily-bridge.js` and calls `CISMDaily.onAnswer` when an answer is committed, so the attempt lands in the practice store (question id `d1-017` for legacy id 17, plus choice, correctness, and time). Copy that script tag and call if a new day file is generated from this one. A day file without the hook still works as a quiz; it just does not feed the dashboard.

## Self-host and GitHub Pages

There is no build. GitHub Pages → **Deploy from a branch** → `main` → `/ (root)`.

Any static host works the same way. Serve the repository root. Do not rewrite `/daily/day-N.html` or `/daily/today.html`.

`npm test` runs the logic tests (analytics, import, spaced repetition, sessions, the sync row mapping, and a check that the SQL migration locks every table to `auth.uid()`). It does not need Supabase. A browser walkthrough lives in `scripts/e2e.mjs` and needs Chrome plus `puppeteer-core`; it is not part of `npm test`.

## Contributing

Questions and fixes are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md). Question ideas go through the [question submission](.github/ISSUE_TEMPLATE/question-submission.yml) template. The public bank does not accept material copied from ISACA publications.

## License

[MIT](LICENSE).
