# Question quality pipeline

This is the gate every question pull request passes through. A later daily job will open pull requests with new batches. That job is not part of this change. Nothing here merges a pull request, edits a question, or changes the site, the custom domain, or the Pages deploy.

Published questions live in `data/questions.json` (CISM) and `data/exams/<exam>.json` (every other exam). Each file is `{ name, disclaimer, questions: [...] }`. A question has `id`, `domain`, `topic`, `tags`, `style`, `stem`, four `options`, an `answer` index, `explanation`, `trap`, `hook`, `rationales`, and `source` (`original` or `generated`). The exam list and outlines are `EXAMS` in `js/domains.js`. `data/exams/counts.json` is a count cache, and `data/sample-bank.json` is an import template. Neither is a published bank.

## Deterministic checks

Workflow: `.github/workflows/question-checks.yml` (Question checks). It runs on every pull request and can be run by hand. Locally:

```bash
node scripts/check-questions.mjs
npm run check:questions
```

It reads the bank files and `js/domains.js`. It writes nothing except the GitHub step summary. It does not call a model. `npm test` runs the same check, so the existing test job and the Pages deploy's test step fail on a new problem too. The deploy workflow file is unchanged.

The check fails the pull request when a question has any of these:

| Check | What it means |
| --- | --- |
| `invalid-json`, `invalid-bank`, `encoding` | The file is not UTF-8 JSON, has a BOM, or a string contains a replacement character, a control character, or mojibake |
| `missing-field`, `empty-string`, `invalid-type` | A required field is absent, blank, or the wrong type |
| `invalid-id`, `duplicate-id` | The id is not lowercase letters, digits, and hyphens, or it is reused |
| `invalid-domain`, `invalid-source` | The domain is not in that exam's outline, or `source` is not `original` or `generated` |
| `option-count`, `invalid-answer`, `duplicate-option`, `boilerplate-option` | Not four options, the answer index is not one of them, two options match after case and whitespace normalization, or an option is "all/none of the above" |
| `short-stem`, `short-explanation`, `short-trap`, `short-hook` | Stem under 20 characters, explanation under 40, trap or hook under 8 |
| `explanation-copies-answer` | The explanation is the correct option with no added reason |
| `placeholder` | `TODO`, `TBD`, `FIXME`, `lorem ipsum`, or `placeholder` left in the text |
| `bad-tags`, `bad-rationales` | Tags or the four rationale slots are the wrong shape |
| `exact-duplicate` | The same stem, ignoring case and punctuation, appears twice in the repo |
| `near-duplicate` | Within an exam or across exams: 6+ shared content words and Jaccard at least 0.66, or 8+ shared words with containment at least 0.9, or the same four options and a similar stem |
| `unregistered-bank` | A JSON file in `data/exams/` is not `counts.json` and not an exam in `js/domains.js` |

Template words such as "which", "best", and "following" do not count toward similarity, so two different "BEST describes…" items are not duplicates. Internal punctuation stays in options, so compressed IPv6 addresses are not treated as copies of each other. Each failure line is `file`, question id, check name, and a reason.

### Legacy baseline

Existing questions are not edited by this change. Findings already present are listed in `quality/question-baseline.json`. A finding is ignored only when its check, file, id, and peer all match an entry. A new question, or a new problem on an old question, still fails the run. Do not add a baseline entry by hand to hide a new question. After an intentional decision to keep an old failure, refresh the file with:

```bash
node scripts/check-questions.mjs --update-baseline
```

Entries that no longer match are reported and do not fail the run, so a fix to an old question does not break the build.

On the banks at the time this gate was added (7,087 questions, 21 exams), 132 distinct questions account for 96 baselined findings. Three of them fail two checks (`ccoa-d2-g0064` and `cgrc-d1-g0044` are an exact copy and a near-duplicate; `d1-090` copies its answer and duplicates a CISA stem), so the question column sums to 135:

| Check | Questions | Findings |
| --- | --- | --- |
| `exact-duplicate` | 33 | 18 |
| `near-duplicate` | 89 | 65 |
| `explanation-copies-answer` | 3 (`d1-001`, `d1-043`, `d1-090`) | 3 |
| `short-explanation` | 10 (`cism-sim-051`, `055`, `060`, `065`, `074`, `076`, `077`, `087`, `089`, `095`, each under 40 characters) | 10 |

No published question currently fails schema, answer-key, empty-string, encoding, duplicate-option, boilerplate, or duplicate-id checks. Those checks are still on, and a new failure is not baselined.

The baseline above was taken on the 7,087-question banks. Main then grew every exam to about 1,000 questions while that pull request was still open, and the merge kept the new banks with the old baseline. The check failed on identical stems and close paraphrases the snapshot had never listed. Those copies were deleted (one question kept per cluster, the CISM bank preferred). Nine pairs remain on purpose. Each is a different problem that only trips the containment rule, and each entry has a `reason`: different figures, a different decision, or a different step. A `reason` is kept when the baseline is refreshed. The thresholds are unchanged, so a new pair still fails. Three questions used the word "placeholder" for a real masking, parameter, or test-data choice; the wording was changed so the placeholder check still catches unfinished text.

## AI review

Workflow: `.github/workflows/ai-review-questions.yml` (AI question review). It runs on pull requests. It reads the changed question files (the diff from the pull request base to the head), `docs/question-quality-rules.md`, and `quality/ai-review.json`. Claude Code writes a JSON verdict file. `scripts/ai-review-questions.mjs` reads that file and writes the pull request comment (updated in place on later pushes) and the label. The workflow does not push, approve, or merge. `contents` is read-only.

Only added or edited questions are sent. Removed questions are named in the comment and are not scored. Questions are sorted by file and id.

### Models

The review uses the same Claude Code subscription as the other agents, through `anthropics/claude-code-action` and the `claude_code_oauth_token` input. It does not call the pay-per-use Messages API. Defaults are in `quality/ai-review.json`, not in the script or the workflow. Each pass is one Claude Code run. The script turns the JSON file into the comment, so the comment stays in the same shape even when the model wording changes.

| Step | Default model | Effort | When |
| --- | --- | --- | --- |
| First pass | `claude-haiku-5-5` | `low` | Every changed question, up to the cap |
| Escalation | `claude-sonnet-5-5` | `high` | Only questions the first pass marks `fail` or `borderline`, or passes with confidence below 0.75 |

The escalation verdict replaces the first pass. The comment names the model that judged each question and keeps the first-pass verdict beside it. Haiku is the cheap, fast tier. Sonnet is the stronger second opinion. Opus and Fable are not used. Each run counts against the owner's Claude subscription usage limits, not an API bill.

Claude Code is started with `--permission-mode dontAsk`, `--tools Read,Write`, and `--restricted`. It may read the rubric and the request file and write `.ai-review/first-pass.json` or `.ai-review/escalation-pass.json`. It cannot run a shell, edit a question bank, fetch the web, or push. Those verdict files are gitignored.

To change a tier, edit `quality/ai-review.json` or set a repository Actions variable (Settings → Secrets and variables → Actions → Variables). An empty variable is ignored. The same names work as environment variables locally:

| Variable | Overrides |
| --- | --- |
| `AI_REVIEW_MODEL_FIRST` | `firstPass.model` |
| `AI_REVIEW_MODEL_ESCALATION` | `escalation.model` |
| `AI_REVIEW_EFFORT_FIRST`, `AI_REVIEW_EFFORT_ESCALATION` | `effort` for that tier (`low`, `medium`, `high`, `xhigh`, `max`) |
| `AI_REVIEW_MAX_QUESTIONS` | `maxQuestionsPerRun` (default 25) |
| `AI_REVIEW_CONFIDENCE_BELOW` | `confidenceEscalateBelow` |

The workflow passes the resolved model and effort into the action as `claude_args` (`--model` and `--effort`). One concurrency group per pull request cancels an older run when a new push starts, so two reviews do not spend subscription usage at the same time.

### Secret

The secret is `CLAUDE_CODE_OAUTH_TOKEN`, the same token the weekly agents use. Create it with `claude setup-token` on the owner's machine and save it under Settings → Secrets and variables → Actions. The workflow does not read `ANTHROPIC_API_KEY`.

If `CLAUDE_CODE_OAUTH_TOKEN` is missing or empty, the job prints a skip notice and exits successfully. It does not change labels. On a pull request that does change questions, it also posts a short comment saying the review was skipped. Fork pull requests do not receive Actions secrets, so they take this same skip path. The job also skips, and still exits successfully, when the pull request edits `.github/workflows/ai-review-questions.yml`. The Claude action will not run until that workflow file matches the default branch, which is this repository's way of keeping a changed workflow from reviewing itself. The workflow grants `id-token: write` so the action can mint its GitHub token.

### Switching to an API key later

To bill the Messages API instead of the subscription, stop passing `claude_code_oauth_token` and call `https://api.anthropic.com/v1/messages` with a repository secret `ANTHROPIC_API_KEY` (`x-api-key` and `anthropic-version: 2023-06-01`). Keep the same JSON result shape (`results[].id`, `verdict`, `confidence`, `reasons`) and the same `applyVerdicts` step so the comment and labels do not change. Send `model` and `output_config.effort` from `quality/ai-review.json`, and set `max_tokens` high enough for the verdict JSON. That path is not wired up now.

### Cap, labels, and merge

At most 25 changed questions are reviewed per run. The rest are listed as truncated. `ai-review-passed` is added only when every changed question was reviewed and every final verdict is `pass`. `ai-review-failed` is added when any final verdict is `fail` or `borderline` (a borderline item is not a pass). A truncated run whose reviewed questions all passed gets neither label, and the comment says so. A content failure does not fail the GitHub job; the label and the comment are the result. A missing verdict file or invalid JSON fails the job so it is visible, and still does not merge.

## Where a person comes back in

The owner reviews the deterministic output and the AI comment, edits or accepts the questions, and merges. Agents and these workflows do not merge. A failed AI label is advice, not a block, unless branch protection is later pointed at it.

## Daily batch, later

The weekly writer in `.github/workflows/agent-questions.yml` already opens a pull request per exam. A daily batch job should do the same: commit questions on a branch and open a pull request. Opening that pull request runs Question checks and AI question review. The batch job must not merge its own pull request. Keep each pull request at or under `maxQuestionsPerRun` (25), or raise the cap, so the review covers the whole batch. The deterministic checker still covers every question in the pull request even when the AI review is truncated.

## Label events do not wake other workflows

Labels added with the default `GITHUB_TOKEN` do not trigger other workflows. `ai-review-passed` and `ai-review-failed` will not start a follow-up workflow. A later job that needs to run after review has to be called from this workflow or from a schedule, not from the label. GitHub only delivers that label event when a personal access token or a GitHub App sets the label.

## Trying it

```bash
npm test
node scripts/check-questions.mjs
node scripts/ai-review-questions.mjs --dry-run --base origin/main
```

`--dry-run` prints which questions would be sent and which models would be used, and it does not start Claude Code. With `CLAUDE_CODE_OAUTH_TOKEN` unset, the script exits 0 and prints the skip notice. On a pull request that does not change a bank, the Actions log shows that same notice and does not start a model run. To see a live review, set the subscription secret and open a pull request that edits a question file.
