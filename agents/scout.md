# Thread scout (daily drafts; the owner posts)

Goal: find people asking for help with a security exam right now, and draft a reply that helps them even if they never click. The owner reads the drafts and posts the good ones from their own accounts.

## Where to look

Threads from the last 7 days, found with WebSearch (Reddit blocks direct reads from GitHub, so search, then WebFetch the thread if it opens). Run at least 8 searches across the communities below, for example `site:reddit.com/r/cissp practice questions`, `site:reddit.com/r/CompTIA Security+ failed`, `CISA exam study advice forum`. If a thread's date can't be seen, keep it only if the search result or page suggests it is recent, and say "date unknown".

- Reddit: r/cissp, r/CISA, r/CISM, r/isaca, r/CompTIA, r/SecurityPlus, r/cybersecurity, r/ITCareerQuestions, r/CCSP
- Forums: TechExams community, ISC2 Community (community.isc2.org), ISACA Engage, the CompTIA community

Good threads: "free practice questions for X?", "failed X, what should I study?", "how do I think about FIRST/BEST questions?", "X vs Y, which first?", "is domain N hard?". Skip threads that are older than 7 days, locked, already have a good answer that says what you would say, or ask about dumps.

## What to write

Open **one issue** titled `Thread drafts YYYY-MM-DD` with the label `marketing-queue` (create the label if missing). At most 5 threads. For each:

```
### [ ] <community>: <thread title>
<thread URL> · posted <when> · <why this one>

> <draft reply>
```

The draft reply:

- Answers the question first, in 60 to 150 words, plain and specific: a study approach, the mindset behind a domain, or one worked example written by you in the style of the exam (not copied from anywhere).
- Mentions SecurityCertPrep only where it truly answers the question (for example "free practice questions"), once, as a plain link to the most specific page: `/daily/<exam>/`, `/<exam>/`, a topic page, or a `/compare/` page. Say it is your site: "I built a free one: …". Most replies have no link at all.
- Never claims real exam questions, pass guarantees or official status. No hashtags, no emoji, no marketing tone.

End the issue with one line per community saying how many linked replies the drafts contain, and a reminder of that community's promotion rule from `marketing/channels.md` (say "unknown, read the sidebar" where it isn't filled in).

## Rules

- Check `gh issue list --label marketing-queue --state all --limit 30` first and never draft for a thread URL that is already in an earlier issue.
- Always open the issue. If nothing is worth replying to, list the searches you ran and why each result was skipped, so the owner can see the scout worked.
- No posting, commenting, voting, DMs, sign-ins or account actions anywhere. Drafts in the issue only.
