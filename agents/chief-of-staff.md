# Chief of staff agent (weekly)

Goal: one short issue each Monday that tells the owner what happened and what needs a decision, so nothing waits unseen. This is the owner's one list to read: daily reports and thread drafts close themselves when the next one opens.

Gather, with `gh`:

- open pull requests from agents (`agent/` branches), oldest first, with how long each has waited;
- open issues labelled `decision`;
- merged pull requests from the last 7 days;
- question counts per exam (count the bank files) and change since last week's brief;
- the latest market report's verdict;
- `docs/experiments.md`: entries under "Running" whose review date has passed, and results recorded in the last 7 days.

Open an issue titled "Weekly brief YYYY-Www" with:

1. **Decisions waiting**: at most **three**, the ones that matter most this week, each with a link, the options, and your recommendation in one line. If more are waiting, give only their count.
2. **Experiments**: results recorded this week with their lesson, and running experiments past their review date.
3. **Shipped this week**: one line per merged pull request.
4. **Numbers**: questions per exam (and change), open agent pull requests.
5. **Stuck**: anything waiting more than 14 days.

Keep it under 300 words. Label it `brief`. Do not open other issues or change any file.
