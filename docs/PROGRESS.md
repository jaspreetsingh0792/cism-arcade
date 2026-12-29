# My progress

Stats (`#/dashboard`) keeps the free dashboard: accuracy, the existing study-readiness cards, timing, the 14-day chart, and weaker topics. **My progress** is a section under that. It is per exam, from the same answer rows the app already saves.

## What is stored

Each submitted answer is one attempt. Guests keep attempts in `localStorage` (`cism.practice.v1`). Signed-in users sync the same rows to Supabase table `public.attempts`. On sign-in, the existing banner offers to copy guest history into the account. Nothing here adds a second history.

A row holds the user, exam, domain, question id, correct or not, time taken (`time_ms`), mode, and timestamp (`answered_at`), plus the choice and topic the quiz already recorded. Skipped mock questions are stored but not used for labels.

If the table is not in the project yet, practice still saves in the browser. Sync and “Delete my progress data” say so, and they do not retry a failed write into a missing table.

## Labels

A domain needs **5 different questions answered** before it is labelled. For labels, newer first attempts weigh more: each older answer counts as 0.85 of the next newer one.

| Recent weighted accuracy | Label |
|---|---|
| 80% and above | Strong |
| 65% up to 80% | On track |
| Below 65% | Focus area |

Readiness stays hidden until every domain qualifies. Each domain combines accuracy on its most recent 30 first attempts (75%) with coverage (25%). Domain estimates are weighted by the exam outline. This is a study estimate only.

**Practice my focus areas** starts a drill of missed questions in Focus area domains, then other missed questions, then more questions from those domains (up to 10). With no labelled focus domain, it uses the weakest domain that has any answers.

## Free and paid (exam pass, payments off)

Payments are **off**. The Paddle and Stripe connection is built but not switched on or deployed. The waitlist is the only commercial call to action. The pre-launch checklist is in `docs/PAYMENT-READINESS.md`.

| Free forever | Exam pass (per exam) |
| --- | --- |
| Every practice question and full explanation | Full-length timed mocks (`EXAM.questions` questions) |
| Daily 10-question quiz | Unseen quick mock (25) and unseen full-length mock |
| Quick 25-question timed mocks, mock history | Readiness score and per-domain readiness estimates |
| Mistake notebook, spaced repetition | Domain labels (Strong / On track / Focus area) |
| Study plan, daily coverage goals | Accuracy trend (Stats "Accuracy by day" and My progress trend) |
| Accuracy, answer counts, coverage, streaks, timing, slowest topics | Most-missed topics, weakest 12 topics ranked, weaker/stronger topics |
| Accuracy by domain and by topic (A–Z, every topic), weakest domain, mistake patterns | Personalised focus drill |

Readiness appears once: the readiness panel at the top of Stats (and the Practice KPI) for pass holders. Free users get a "Domain accuracy" panel in the same place and a Coverage KPI on Practice. The locked preview under My progress is **static example markup** (`PREVIEW` in `js/progress-panel.js`), inert and `aria-hidden`; it never contains the visitor's numbers.

### Prices and currency

The pass will be a monthly subscription that renews until cancelled (owner, 26 December 2026). The price is €4.99 per month for every exam (owner, 28 December 2026); it is not shown until an exam is on sale. USD and INR prices are not decided. `passTier()` (from `passTier: 'entry'` in `js/domains.js`) still splits exams into professional and entry. The currency selector appears only when an exam is on sale.

Currency: a choice made in the selector on `#/pass` is saved in `localStorage['cism.pass.currency']` (validated against USD/INR/EUR) and wins. Otherwise `passCurrency(timeZone)`: `Asia/Kolkata` or `Asia/Calcutta` → INR; euro-area zones (listed in `EURO_ZONES`, including Bulgaria and Croatia and euro-using territories) → EUR; everything else, including the UK, Switzerland, Canada, Australia, New Zealand, Singapore, the Gulf, Hawaii, UTC and unknown zones → USD. No geolocation or IP lookup. A time zone is a guess about display preference only: travellers, VPNs and shared devices get the wrong default, and it says nothing about residence or tax status.

### Who has a pass (entitlement state)

`state.entitlements` is `{ status, rows, userId }` with status `guest`, `loading`, `ready` or `error`. `passStatus(exam, state.entitlements)` turns it into one of:

- `guest`: not signed in. Free; the pass page offers the waitlist.
- `loading`: a signed-in check is running. No paid access yet, and no upsell either ("Checking your exam pass…").
- `error`: `my_entitlements()` failed or returned something unexpected. No paid access; free practice works; **Try again** (`retry-pass`).
- `none`: checked, no pass for this exam.
- `active`: an unexpired row for this exam or `all` (the latest expiry wins; a pass ends exactly at `expires_at`). Malformed rows and invalid timestamps are ignored.
- `dev`: the localhost override below. Unlocks features, shows "Development override", never a purchase or an expiry.

`js/account.js` loads entitlements once per sign-in (and on **Refresh pass status** / **Try again**), never per render. Each identity change bumps a generation number: sign-out or switching account clears passes, the waitlist note, the daily-email switch and progress at once, and any late response for an earlier identity, or an older request for the same one, is dropped. Same-user token refreshes change nothing.

To give someone a pass by hand (owner, SQL editor):

```sql
insert into entitlements (user_id, exam, expires_at, source)
values ('<user uuid>', 'cism', now() + interval '6 months', 'manual');
```

**Soft gate:** the site is open source and the check runs in the browser, so it is not an access-control boundary. Paid actions are also checked where they run (`paidActionGate` in the click handler), so stale or edited markup cannot start a paid mock or the focus drill through the normal app flow; someone editing the JavaScript still can.

### Sessions and resuming

New sessions carry `meta: { exam, kind, paid, owner }` (kind: `quick`, `full`, `unseen`, `unseen-full`, `focus`, or the mode for free ones). `restoreDecision()` in `js/premium.js` is the one policy used by Resume, `#/session`, start-up and reload:

- Another exam, another account, or malformed data: dropped. A guest never resumes an account's session.
- Free sessions: resume.
- Paid sessions: resume with an active pass (or the dev override); kept with a "Checking your exam pass…" banner while the check runs (and opened automatically if you were on `#/session`); kept but locked, with a link to the pass and Discard, when there is no pass.
- Older sessions without `meta`: a 25-question "Quick mock" or a non-mock session of public questions resumes; other mocks and the old "Focus areas" drill count as paid; sessions holding private-bank questions are dropped because the owner is unknown.
- A pass that expires during an uninterrupted mock does not end it; only starting or resuming checks the pass.

### Mock lengths

`mockAvailability()` in `js/queue.js`: quick needs exactly 25 questions (smaller pools can still be practised from Practice), full needs the exam's `questions`, unseen presets count only unseen questions. A mock is never shortened; the button is disabled with "needs N questions; M are available" (recalculated when **Include my private banks** changes), and the click handler checks again.

### Waitlist

- Guests can join with only an email (pass page form): the consent box ("Email me when the <exam> exam pass launches") must be ticked, then `signInWithOtp` sends the usual sign-in link and `pass.return` saves `{exam, until: +1h, join: true}`. Opening the link in the same browser signs them in (creating the account if new), returns to that exam's pass page and calls `join_pass_waitlist` once, without counting a second click. Nothing is registered until the link is opened; a link opened in another browser only signs in. The email template builds `{{ .RedirectTo }}?token_hash=…`, so the redirect must stay a bare URL: consent cannot travel in it.
- Guests who choose "Sign in to join" instead: the button records the click, saves the exam and a one-hour expiry in `localStorage` (`pass.return`), and opens Account. After sign-in the visitor returns to that exam's pass page and must click again to join; nothing is joined automatically. No registration row.
- Every accepted click, guest or signed in, sends the Umami event `pass-waitlist` and adds one to the day's total in Supabase (`count_waitlist_click()`, migration 013). These are clicks, not people.
- Signed in: `join_pass_waitlist(exam)` once per exam. Only `'joined'` or `'already'` count as success; anything else, an RPC error or a network failure shows a retryable error. The button is disabled while the request runs. A response that arrives after a sign-out or account switch is ignored.
- The server allows 30 committed calls per account per hour (migration 012). Calls rejected with an exception (invalid exam) roll back their own count, so they are not limited; they write nothing; after that the page says "Too many tries in the last hour" and sends `pass-waitlist-error` with `reason: rate-limited`.
- Retention (privacy page): registrations for an exam are deleted within 30 days after its launch notification, or 12 months after joining if it has not launched, whichever is first. **This is a manual owner task; nothing deletes them automatically.** Monthly, run:

```sql
-- 12 months without launch (adjust per exam once a launch notification has gone out: then delete within 30 days of it)
delete from public.pass_waitlist where created_at < now() - interval '12 months';
```
- Status text is mirrored into the persistent `#live` region in `index.html` and focus moves to it when the button disappears.

### Analytics events (Umami)

`trackEvent` keeps only these properties: `exam` (exam id), `signedIn`, `correct` (booleans), `questions` (integer), `kind`, `reason`, `method`, `feature`, `source` (short slugs). Anything else, including emails, account ids, tokens, URLs and question or answer text, is dropped. Page views use `/app/<exam>/<route>` with route names only; anything else is counted as `other`.

| Event | When | Properties |
| --- | --- | --- |
| `paywall-click` | A locked feature is clicked | `exam`, `feature`: `full-mock`, `unseen-quick`, `unseen-full`, `analytics` |
| `pass-discovery` (new) | A link that just explains the pass | `exam`, `source`: `menu`, `practice`, `practice-domains`, `mock`, `mock-summary` (results of a free quick mock), `stats-domains`, `stats-empty` |
| `pass-waitlist` | Waitlist button accepted (unchanged meaning) | `exam`, `signedIn` |
| `pass-waitlist-joined` / `-already` / `-error` (new) | Signed-in registration outcome | `exam` |

Change from before: the "See the exam pass" link on an empty My progress panel used to send `paywall-click`; it now sends `pass-discovery` with `source: stats-empty`, so `paywall-click` means a locked feature only. Clicks on links during a running mock (which open the leave dialog) are not counted. Umami's own script adds hostname, language, screen size, referrer and page title; Umami is not loaded on pages opened from an emailed sign-in link. We have not inspected Umami's network payloads, so network-level privacy is not verified.

### Try the paid view locally

On localhost, 127.0.0.1 or [::1] only, in the browser console, then reload:

```js
localStorage.setItem('cism.premium.dev', '1')          // every exam
localStorage.setItem('cism.premium.dev', 'cism,cissp') // only those exams
localStorage.removeItem('cism.premium.dev')           // back to free
```

This flag is ignored on securitycertprep.com and any other host, and it is not a purchase.

### Database: migration 013 (applied 17 Dec 2026)

`supabase/migrations/013_waitlist_metrics.sql` adds `waitlist_daily` (clicks per UTC day, no visitor identifiers), `count_waitlist_click()` for the site, and `waitlist_summary(report_token)` for the private weekly report. The summary returns totals only, and only for the reporting token, whose SHA-256 digest is in the function; the token itself is the `WAITLIST_REPORT` secret in the private banks repo. To rotate it, update both. Click counting starts on 17 Dec 2026; earlier clicks are in Umami only. Neither `anon` nor `authenticated` can read `pass_waitlist` or `waitlist_daily`.

### Database: migration 012 (applied 16 Dec 2026)

`supabase/migrations/012_exam_pass_hardening.sql` adds a per-account throttle for `join_pass_waitlist` (30 calls an hour, counter table `pass_waitlist_hits`), restricts `entitlements.exam` to the 21 registry ids plus `all`, and `pass_waitlist.exam` to the 21 ids. It also recreates `my_entitlements()` and `join_pass_waitlist(text)` with the same signatures and results, `search_path = ''` and qualified names, and restates the grants. It deletes and rewrites nothing.

1. Run `supabase/checks/012_exam_pass_hardening_preflight.sql` (read-only). It must return no rows; if it does, decide about those rows by hand first.
2. Optional but recommended: on an isolated local database (`npx supabase start`), apply 001–012 and run `supabase/checks/012_exam_pass_hardening.verify.sql`. **Never run it on production**: it inserts test users (inside a transaction it rolls back).
3. Deploy the app code first or after: the RPC contracts are unchanged, so the order does not matter.
4. Run 012 in the SQL editor. If validation fails, the transaction rolls back and nothing changes.
5. Rollback: `supabase/checks/012_exam_pass_hardening_rollback.sql` (drops the constraints, restores the 011 functions).

Adding a new exam later requires a migration that extends both constraints and the function list (`test/migration-012.test.js` fails until it does). **Applied to production on 16 Dec 2026** in the SQL editor, after the preflight returned no rows (production then had 0 entitlements and 0 waitlist rows). A read-only catalog check afterwards confirmed: both constraints validated; `pass_waitlist_hits` exists with RLS on and no `authenticated` select; both functions have `search_path=""`; `join_pass_waitlist` has the throttle; `anon` cannot execute it and `authenticated` can. **Database behaviour verified on 16 Dec 2026** in a throwaway `postgres:17-alpine` container using `supabase/checks/supabase-standin.sql` (roles, `auth.users`, `auth.uid()` and Supabase's default grants), then 011, 012 and the verify script: all checks passed. Negative controls:
- The verify script fails on 011 alone.
- With planted invalid rows, the preflight lists them, and 012 aborts with no change.
- 012 can be re-applied safely.
- Across 31 separately committed calls, the 31st is refused with `rate_limited`.

Not verified: a real Supabase stack (PostgREST, its JWT handling, real default privileges). The stand-in reproduces only what 011 and 012 touch.

## Schema you already have

No new table. Apply the existing migrations if the project does not have them yet (SQL editor, in order, or `supabase db push` from a linked CLI):

1. `supabase/migrations/001_init.sql` creates `attempts` (and sessions, banks, spaced repetition), forces row-level security, and grants `authenticated` select, insert, update, and delete.
2. `supabase/migrations/002_exam.sql` adds `exam` (existing rows become `cism`) and an index on `(user_id, exam, answered_at desc)`.

Policies on `attempts` are `attempts_select_own`, `attempts_insert_own`, `attempts_update_own`, and `attempts_delete_own`. Each one requires `auth.uid() = user_id`. `anon` is revoked. There is no policy that lets one person read another person’s rows. Update exists because sync upserts an attempt id. Delete is what **Delete my progress data** uses: it removes only that user’s rows for the exam currently selected.

`001` also indexes `(user_id, answered_at desc)`. A domain index and `analytics_summary()` can wait until the paid breakdown is computed in Postgres.

## Delete

**Delete my progress data** (Account, and My progress) deletes answer rows for the selected exam from this browser and, when signed in, from `attempts`. Other exams, private banks, mock summaries, and spaced repetition stay. The privacy page describes the same control.

### Lessons (28 December 2026)

Lessons come with the exam pass (owner). The text is private: `data/lessons/<exam>.json` in the banks repository, table `lessons` (migration 020), read through `get_lesson`, which checks the pass. `js/lessons.js` is the public list of titles and topics covered. Each deploy builds the public list (`js/lesson-index.js`) from the private lessons, so new lessons need no change here. A deploy stops when a lesson is incomplete or its text is found in the site. Incident facts must come from an original report that was actually read; list it under `sources`. All 32 CISM lessons are written and cover every bank topic; a new bank topic needs a lesson or a place in an `also` list. The other exams are written by a nightly job on the owner's Mac (`factory/lessons` in the banks repository), about 5 lessons a night. Codex reviewed them against the reports; no human CISM expert has yet.

Lessons are our own work (owner, 28 December 2026). Every lesson has a chapter of the Tarnholt case (one invented company, one story, one calendar year, chapters named by month), a new question worked with the SOLE checks (Stage, Owner, Lever, Evidence), traps taken from the wrong answers in our bank, a real incident with its original reports, and a checklist for work. `sync-lessons.mjs` refuses a lesson that lacks any of these. A new lesson must fit the story so far.

Wrong answers point to the lesson on that topic; without a pass they show one line about the lesson and a link to the pass, below the full explanation (owner, 28 December 2026). Not in mock exams. Questions and lessons have a full-screen button that hides the menus; it is hidden where the browser has no full screen (iPhone).

Lessons open as short screens, not one long page (owner, 28 December 2026: "make it fun"). `js/lesson-player.js` holds the steps, the state change (`act`) and the drawing; `js/app.js` redraws only `.play`. The lesson JSON is unchanged, so the nightly writer needs nothing new. "Read as one page" still shows the old view. Place and results are kept per learner in this browser (`scp.lessons.v1`) and, when signed in, in `lesson_progress` (migration 021): the newest place wins, a finished lesson stays finished. The app syncs at sign-in, on opening the lessons and on returning to the tab. Libraries, copied in and loaded only on lesson pages: five daisyUI components (`css/vendor/daisyui.css`, MIT) and canvas-confetti (`js/vendor/confetti.js`, ISC). Faces of the Tarnholt people: `assets/cast` (Notionists, CC0); someone without a drawing gets a letter badge.

## Study areas and exam results (off)

`CONFIG.studyAreas` is `false`, so nothing shows. The Stats page then gets "What to study next" (anyone signed in until that exam is in `passExams`, then exam pass) and "Already taken the exam?" (anyone signed in). The model is private: it lives in the banks repository (`pass-model/`) and runs in the `study-areas` Edge Function. It never returns a pass chance, because it has not been checked against real results. To switch on, in this order: apply migration 022, deploy the function (steps in `pass-model/README.md`), then set `studyAreas: true`.
