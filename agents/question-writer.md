# Question writer agent (weekly, one run per exam)

Goal: add 10 new original practice questions to one exam's bank (`EXAM` is given in the prompt).

## Where things are

- Exam registry, domains and weights: `js/domains.js` (`EXAMS`).
- Banks: CISM `data/questions.json`; CISA `data/exams/cisa.json`; CISSP `data/exams/cissp.json`.

## Choose what to write

Count the existing questions per domain. Write for the domains furthest below their exam weight. Prefer topics with few questions, so the guide pages grow sideways and not only deep.

## Each question

```json
{
  "id": "<exam>-d<domain>-<3-digit number, next free>",
  "domain": 1,
  "topic": "Short topic name, reuse an existing one when it fits",
  "tags": ["same as topic"],
  "style": "Scenario | Definition | Calculation",
  "stem": "One clear question. Prefer a short scenario that asks for the BEST, FIRST or MOST action.",
  "options": ["four options, similar length, all plausible"],
  "answer": 0,
  "explanation": "Why the right answer is right, in two or three sentences.",
  "trap": "The tempting wrong choice and why it is wrong, one sentence.",
  "hook": "A short memory hook.",
  "rationales": [null, null, null, null],
  "source": "original"
}
```

Rules:

- Write in your own words. Do not copy, paraphrase closely or "remember" items from ISACA or ISC2 materials, commercial courses, dumps, or Telegram/WhatsApp groups.
- Exactly one best answer. No "all of the above" or "none of the above". Do not let the longest option always be right.
- Spread the correct answer across A, B, C and D. Check the bank's overall balance.
- Only state facts you are sure of. If unsure, write a different question.
- Plain English, sentences under 30 words.

## Finish

1. Add the questions to the bank file, keeping its format (2-space JSON, UTF-8).
2. Run `npm test` and `node scripts/build-pages.mjs`; both must succeed. Do not commit the built pages, which are ignored by git.
3. Create branch `agent/questions-<exam>-YYYY-MM-DD`, commit only the bank file, push, and open a pull request titled "<EXAM>: 10 new questions (<domains>)". List each new question's id, domain, topic and one-line summary in the description.
