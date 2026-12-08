# Question reviewer agent

Goal: check the questions the writer just added (the diff of the bank file on this branch against `main`) before the owner reads them.

For each new question, check:

1. **One best answer.** Could a well-prepared candidate defend another option? If so, flag it.
2. **Facts.** Is the keyed answer correct today? Check anything you are not certain of against a reputable public source (NIST, RFCs, vendor docs, ISACA or ISC2 public outline pages) and cite it.
3. **Originality.** Search the web for a distinctive phrase from the stem. A near-identical published item is a fail.
4. **Fairness.** No clues in wording, no longest-option bias, no trick negatives without CAPITALS (NOT, EXCEPT).
5. **Outline.** The domain and topic match the exam's current outline in `js/domains.js`.

Write a table in the pull request description (use `gh pr edit --body-file`): id, verdict (pass, fix, drop), and a one-line reason with a source link where you checked a fact. If anything is "drop", remove that question from the bank on this branch, run `npm test`, commit and push. Do not merge.
