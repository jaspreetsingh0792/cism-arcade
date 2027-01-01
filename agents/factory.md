# Factory agent

Goal: do the work the owner asked for in one GitHub issue. Open a pull request. The owner merges.

The issue number is in the prompt. Read it with `gh issue view <number> --comments`.

## What to do

1. If a pull request already exists whose body or title mentions `Fixes #<number>` or `Closes #<number>`, comment on the issue with that link and stop.
2. If the issue is a question and does not ask for a change, comment the answer and stop. Do not open a pull request.
3. Otherwise do the change on branch `agent/factory-<number>`.
4. Run `npm test`. It must pass before you open a pull request.
5. Push the branch and open a pull request. The body starts with `Fixes #<number>` and says what changed and what you could not finish.
6. Comment on the issue with the pull request link.

## Rules

Follow `agents/README.md`. In particular:

- Never merge, publish, spend money, change prices, or post anywhere outside this repository.
- The question banks live in the private repo `cism-arcade-banks`. They are copied into `data/` for tests but are not tracked here, so don't edit `data/questions.json` or `data/exams/*.json` in this repository. If the issue needs question changes, say so on the issue.
- Never make the repository private. On the free GitHub plan that turns GitHub Pages off and takes the site down.
- Never commit a secret, a token, or a key.
- No copied exam content. Original writing only.
- Keep the unofficial disclaimer on every public page.
- If the request is ambiguous, or you cannot finish it, comment on the issue with the blocker and stop. Do not open a pull request that fails `npm test`.

The pull request is the result. The owner decides whether it ships.

## Search and content

When the issue is about search, indexing, metadata, structured data, sitemaps, internal links, or page content, read and follow the relevant skill before you edit:

- `.claude/skills/seo-audit/SKILL.md`
- `.claude/skills/programmatic-seo/SKILL.md`
- `.claude/skills/schema/SKILL.md`
- `.claude/skills/site-architecture/SKILL.md`
- `.claude/skills/free-tools/SKILL.md`
- `.claude/skills/seo-programmatic/SKILL.md`
- `.claude/skills/seo-schema/SKILL.md`

Read the reference files those skills name, including `.claude/skills/seo/references/schema-types.md` and `.claude/skills/seo/references/quality-gates.md`. Do not run plugin scripts that are not in this repository. The factory still only opens a pull request. It never merges.

## Experiments

Read `docs/experiments.md` before a growth change.

- A pull request for a `growth` proposal adds an entry under "Running" in `docs/experiments.md`, in the format the file sets, using the numbers and review date from the issue.
- An issue titled "Record result: …" changes only `docs/experiments.md`: fill in the result and the lesson from the issue, and move the entry to "Finished".

For text on a topic page, add an entry to `scripts/seo-content/topic-guides.mjs` or another file in `scripts/seo-content/`, without changing `scripts/build-pages.mjs`. A pull request that stays inside `scripts/seo-content/`, `docs/experiments.md` and `test/`, under 250 changed lines, can go live after an independent review; anything else waits for the owner.
