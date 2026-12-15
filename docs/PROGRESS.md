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

## Free and paid

`isPremium(exam)` in `js/premium.js` takes an exam id (`cism`, `cissp`, …). It returns **false**. Free visitors see their overall score and their single weakest domain. The labels, readiness estimate, trend, most-missed topics, and focus drill are blurred, with **Unlock full analytics** linking to a coming-soon note. That note asks people to email hello@securitycertprep.com. The page does not take payment and does not pretend a purchase succeeded.

The check is a soft gate. This site is open source and the check runs in the browser, so it is not an access-control boundary. A server-side `analytics_summary()` that returns the paid breakdown only for an entitled user is a later phase. It is intentionally not in the database yet.

### Try the full view locally

In the browser console, then reload Stats:

```js
localStorage.setItem('cism.premium.dev', '1')          // every exam
localStorage.setItem('cism.premium.dev', 'cism,cissp') // only those exams
localStorage.removeItem('cism.premium.dev')           // back to the teaser
```

This flag is not a purchase.

### Later: entitlements

`isPremium` should read a Supabase `entitlements` row keyed by user, exam, and expiry. Planned payments are Lemon Squeezy or Paddle, with a webhook writing that row. Do not return true until the row exists and has not expired.

## Schema you already have

No new table. Apply the existing migrations if the project does not have them yet (SQL editor, in order, or `supabase db push` from a linked CLI):

1. `supabase/migrations/001_init.sql` creates `attempts` (and sessions, banks, spaced repetition), forces row-level security, and grants `authenticated` select, insert, update, and delete.
2. `supabase/migrations/002_exam.sql` adds `exam` (existing rows become `cism`) and an index on `(user_id, exam, answered_at desc)`.

Policies on `attempts` are `attempts_select_own`, `attempts_insert_own`, `attempts_update_own`, and `attempts_delete_own`. Each one requires `auth.uid() = user_id`. `anon` is revoked. There is no policy that lets one person read another person’s rows. Update exists because sync upserts an attempt id. Delete is what **Delete my progress data** uses: it removes only that user’s rows for the exam currently selected.

`001` also indexes `(user_id, answered_at desc)`. A domain index and `analytics_summary()` can wait until the paid breakdown is computed in Postgres.

## Delete

**Delete my progress data** (Account, and My progress) deletes answer rows for the selected exam from this browser and, when signed in, from `attempts`. Other exams, private banks, mock summaries, and spaced repetition stay. The privacy page describes the same control.
