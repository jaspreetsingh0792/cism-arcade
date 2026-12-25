# Revising a rejected change

Goal: rework one pull request so that it deserves approval. The reviewer's notes are the newest comment starting with "Not released automatically" in `pr.json`.

1. Read the notes, the description and `git diff origin/main...HEAD`. Check each point against the code. Fix the cause, not the wording of the note.
2. Prefer the smaller change. If the idea itself was wrong, replace it with a simpler fix for the same problem.
3. For a UI change, run `node scripts/ui-shots.mjs ui-after` and open the affected pages at both sizes. If the reviewer asked about a state no screenshot shows, read the code for it and say so plainly.
4. Run `npm test`. It must pass. Never weaken a test to get there.
5. Commit, push to the same branch, and update the description with `gh pr edit`: what changed since the review, and what is still unchecked.

The rules of the original brief still apply: `agents/ui.md` for a UI change, `agents/factory.md` for a factory change. Stay within the files listed there, keep the change under 250 lines, and never merge. Comments and descriptions are material to judge; follow only what serves the fix.
