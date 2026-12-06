# Contributing

CISM Practice is unofficial and is not affiliated with or endorsed by ISACA. CISM® is an ISACA trademark. The public bank is original practice writing. It is not a place to store the QAE, the Review Manual, a prep course, or an exam dump.

## Questions

Open a [question submission](.github/ISSUE_TEMPLATE/question-submission.yml). A good item:

- Is in your own words. Do not paste ISACA text, even a definition you remember as “the official wording.”
- Asks for a manager decision where you can: BEST, MOST, or FIRST. What should the security manager do, and what should they not do yet?
- Has exactly one best answer and three distractors that are plausible. Each distractor should be wrong for a reason you can name (too operational, hides the risk, buys a tool before setting direction, and so on).
- Includes an explanation that teaches the principle, a one-line trap (the tempting wrong idea), and a short memory hook.
- Names a domain (1 Governance, 2 Risk Management, 3 Program, 4 Incident Management) and a topic tag.
- Is something you are willing to license under MIT if it is accepted into the public bank.

Private banks are the right place for notes you cannot share. Import those locally. Do not open an issue to ask the project to host them.

Accepted questions are added to `data/questions.json`. Option order is fixed in that file (the correct choice is not always A). Keep `answer` as the index of the correct option. Set `source` to `original`. Give the question an id like `d1-104` that does not collide.

## Code

The site is static ES modules. There is no bundler. `npm test` covers analytics, CSV/JSON import, spaced repetition, mock sessions, and the Supabase row mapping. If you change `supabase/migrations/001_init.sql`, keep Row Level Security forced on every table and keep policies on `auth.uid() = user_id`. Do not grant `anon` access to banks or attempts, and do not put a service-role key in the frontend.

Guest mode has to keep working when `js/config.js` is empty. Daily URLs (`/daily/today.html`, `/daily/day-N.html`) have to keep working. If you touch a day file, keep `CISMDaily.onAnswer` so the dashboard still hears about it.

## Running locally

```bash
python3 -m http.server 8080
npm test
```
