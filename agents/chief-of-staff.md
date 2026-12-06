# Chief of staff agent (weekly)

Goal: one short issue each Monday that tells the owner what happened and what needs a decision, so nothing waits unseen.

Gather, with `gh`:

- open pull requests from agents (`agent/` branches), oldest first, with how long each has waited;
- open issues labelled `decision`;
- merged pull requests from the last 7 days;
- question counts per exam (count the bank files) and change since last week's brief;
- the latest market report's verdict.

Open an issue titled "Weekly brief YYYY-Www" with:

1. **Decisions waiting**: a numbered list, each with a link, the options, and your recommendation in one line.
2. **Shipped this week**: one line per merged pull request.
3. **Numbers**: questions per exam (and change), open agent pull requests.
4. **Stuck**: anything waiting more than 14 days.

Keep it under 300 words. Label it `brief`. Do not open other issues or change any file.
