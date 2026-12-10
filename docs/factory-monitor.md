# Factory monitor

`/factory/` is a private board for the question software factory. It is one static page, `factory/index.html`, served by the existing GitHub Pages deploy. There is no build step and no backend. The practice site does not link to it. The page sends `noindex`, and `scripts/build-pages.mjs` never adds `/factory/` to `sitemap.xml` (the sitemap is an explicit list of guide URLs; `test/factory-monitor.test.js` fails if that list ever includes the board).

The board reads the public repository [jaspreetsingh0792/cism-arcade](https://github.com/jaspreetsingh0792/cism-arcade) through the GitHub REST API. The repository is public, so the page works without a token. It is meaningful once the quality gates from pull request #4 are on the repository: the workflows **Question checks** and **AI question review**, the labels `ai-review-passed` and `ai-review-failed`, and the files described in [quality-pipeline.md](quality-pipeline.md). Merge that change first. This page only watches; it does not merge, label, or edit a question.

## What a card is

Each card is a pull request: a question batch, or any other change. The board shows the 30 most recently updated pull requests. Workflow evidence comes from the latest 50 Actions runs.

## How a request becomes a card

The owner opens an issue (the Factory request template, or any issue whose title does not start with `Question:`). An issue opened by `cursor[bot]` for the owner counts too. The Agent: factory workflow reads it, does the work, and opens a pull request on `agent/factory-<number>`. That pull request is the card. The workflow does not merge.

An issue that is already open starts when the owner adds the `factory` label from GitHub, or runs Actions → Agent: factory and types the issue number. A label applied by the Actions token itself does not start the workflow. Question submissions are not factory jobs.

## Stage mapping

The card sits in one column. Merged and closed are decided first. For an open pull request, a failure beats a job that is still running, and an earlier gate beats a later one when both are unfinished (Question checks and AI review start together).

| Column | When the card is here |
| --- | --- |
| Opened | The pull request is open and this commit has no Question checks run, no Tests run, and no AI question review run yet. |
| Automatic checks | Question checks or Tests is queued or running, and neither has failed. |
| AI review | Those checks are done and not failing, and AI question review is running or has not started. The subtitle is the cheap pass, then escalation. |
| Needs you | Question checks failed, Tests failed, a run was cancelled, the AI review job failed, or the pull request is labeled `ai-review-failed`. Also when the automatic work finished without a failure and a person still has to merge. The workflows never merge. |
| Merged and deployed | `merged_at` is set. The Pages chip is the **Deploy site** workflow run whose head SHA is the pull request's merge commit. GitHub also fills `merge_commit_sha` on open pull requests with a test merge; that SHA is not treated as deployed. |
| Closed / rejected | The pull request is closed and was not merged. |

A failure on an older commit does not hold the card back once the current head has passed. The drawer lists those earlier runs separately.

Chips on the card:

| Chip | Source |
| --- | --- |
| Question checks | Latest **Question checks** run on the head SHA. Pass, fail, or a pulsing "running". "not run" when that workflow has no run for the commit. |
| Tests | Same, for the **Tests** workflow, shown when a run exists. `npm test` includes the question checker, so a test failure also sends the card to Needs you. |
| First pass | Model name from the AI review comment (`First pass: \`claude-haiku-5-5\``), otherwise from `quality/ai-review.json`, otherwise the default `claude-haiku-5-5`. While the job runs the chip pulses. A finished job with no comment is "no comment" (a pull request that does not change a question bank ends this way). A comment that says `Skipped:` is "skipped". |
| Escalation | Model name the same way, default `claude-sonnet-5-5`. The comment's "used for N of M" line is the detail. Until that comment exists the chip says the escalation comes after the first pass. |
| Pages | Only after merge. Pass means the Deploy site run for the merge commit succeeded. |

The drawer opens from the card. It repeats the chip summary, links to the pull request, lists the workflow runs for this commit (name, status, conclusion, link), and lists earlier runs on the same pull request. For a failed run it requests the job steps. Failed step names are the public detail. The question-check report itself is in the Actions log, and GitHub returns 403 for that log without a token. If a read token is saved in the browser, the drawer also keeps log lines that start with `FAIL` or `##[error]`.

The AI review comment is the issue comment whose body contains `<!-- securitycertprep-ai-review -->` (or the heading `AI question review`). The newest such comment wins. The drawer turns the verdict table into HTML and keeps the original text behind a disclosure. A missing comment is an empty state, not an error: the review does not comment when no question file changed.

## How the factory improves itself

The panel under the board uses the same snapshot.

| Panel | Data |
| --- | --- |
| Pass rate | The last 12 pull requests, oldest on the left. The left bar is Question checks (success or failure). The right bar is the AI review label: `ai-review-passed` or `ai-review-failed`. Runs that never happened, and AI jobs that finished without a label, stay out of the percentage. Inline SVG, no chart library. |
| Legacy baseline size | Commits API for `quality/question-baseline.json`, then the contents API for each of those commits (at most eight). The point is `entries.length`. The caption also counts distinct questions named by `id` or `peerId`. |
| Escalation share | Among parsed review comments that scored at least one question, how many questions the comment says were escalated, and how many of those reviews escalated at least one. Skipped reviews are not in the denominator. |
| Rules timeline | Commits that touch `docs/question-quality-rules.md`, `quality/ai-review.json`, `scripts/check-questions.mjs`, or anything under `.github/workflows`. Baseline-only commits are not repeated here. |

History is read from the default branch. If a path has no commits there yet, the page tries the head SHA of each open pull request (up to three), so the quality-gates branch is visible before it merges. Results sit in `sessionStorage` for ten minutes.

## Polling and the rate limit

Unauthenticated calls to `api.github.com` share a budget of 60 requests an hour for the whole network. The page polls about every 30 seconds. Each poll revalidates with `If-None-Match`. A 304 does not count against the budget and does not replace the snapshot. Responses that are not 304 do count. The page also keeps its own count and, past 36 counted responses in an hour, waits. With 8 or fewer requests left on the `X-RateLimit-Remaining` header, or on a 403/429 whose message says rate limit, it waits until `X-RateLimit-Reset` (or `Retry-After`). The status line shows Live, Paused, or Stale, the time of the last successful poll, and the requests left. A hidden tab does not poll.

These are the hot requests, all conditional:

- `GET /repos/jaspreetsingh0792/cism-arcade/pulls?state=all&per_page=30`
- `GET /repos/jaspreetsingh0792/cism-arcade/actions/runs?per_page=50`
- `GET /repos/jaspreetsingh0792/cism-arcade/issues/comments?per_page=40&sort=updated`

The first view also loads, once, and only while requests remain:

- `GET /repos/.../contents/quality/ai-review.json` (default branch, then an open pull request head)
- `GET /repos/.../pulls/{n}/files` for open pull requests, then up to three merged ones
- the commits and contents calls for the history panel
- `GET /repos/.../actions/runs/{id}/jobs` when a drawer is opened on a failed run

A fine-grained personal access token with public-repository read access can be pasted into **Faster polling**. It is stored only in this browser, at `localStorage["securitycertprep.factory.githubToken"]`, and is sent only as `Authorization: Bearer` to `api.github.com`. The field is cleared after a successful check against `GET /rate_limit`. Polling then drops to about 10 seconds, with a higher local cap. Remove token deletes the key. Do not commit a token. A token that can write is more than this page needs.

Question counts are derived from the pull request files API. A changed `data/questions.json` or `data/exams/*.json` (not `counts.json`) contributes. Added and removed lines that look like `"id":` are counted. An edit that does not touch the id line is "question file edited". If GitHub omits the patch because the diff is too large, the card says the diff is too large to count instead of showing a partial number. Until the files request returns, the card says the count is pending.

## Limits

- The live snapshot is the latest 30 pull requests and 50 workflow runs. An older deploy can fall out of that window; the Pages chip then says there is no deploy run.
- Escalation is not visible until the review comment is posted. During the job, only the first-pass chip pulses.
- Anonymous clients cannot download Actions logs. The drawer shows failed step names either way.
- Label events from the default token do not start other workflows. This page does not need them to; it reads labels and runs on its own poll.
- The page hard-codes the repository in `<meta name="factory-repo">`.
- History for files that exist only on an open branch disappears from the "try open heads" path once that pull request merges, and reappears from the default branch.
