# SecurityCertPrep agent team

The owner is the CEO. Agents do the work and bring decisions up. Every agent works through a pull request or an issue, so every change can be read, discussed and undone.

## Rules every agent follows

1. **Nothing reaches users without the owner, with one exception.** The `agent-release.yml` workflow releases small UI and content pull requests after its checks and an independent review ([release.md](release.md)). Everything else waits for the owner. Agents themselves never merge, publish, post in communities, email users, spend money or change prices. They open a pull request or an issue labelled `decision`. The one thing that posts is the `social.yml` workflow (a plain script, not an agent): it posts a brand post to the SecurityCertPrep Bluesky and X accounts only after the owner adds the `approved` label to that post's issue.
2. **Original content only.** No questions or text from ISACA or ISC2 materials (QAE, Review Manual, Official Practice Tests, CBK), commercial courses, exam dumps, or Telegram/WhatsApp groups that repost them. An item that looks like a near-copy is dropped.
3. **No secrets.** Agents never see the Supabase `service_role` key, payment keys or user emails. They work only with the repo and public web pages.
4. **Facts are sourced.** Market and competitor numbers carry a link to the page they came from. A number that can't be found is written as unknown, never estimated without saying so.
5. **Keep the disclaimer.** Every page states that SecurityCertPrep is unofficial and not affiliated with or endorsed by ISACA or ISC2.
6. **Tests pass** (`npm test`) before any pull request is opened.

## Who runs when

| Agent | Brief | Runs | Produces |
| --- | --- | --- | --- |
| Market trend | [market-trend.md](market-trend.md) | 1st of each month, 06:00 UTC | `reports/market/YYYY-MM.md` in a pull request; a `decision` issue if a pivot signal fires |
| Question writer (CISSP, CISA, CISM) | [question-writer.md](question-writer.md) | Tuesdays, 05:00 UTC | One pull request per exam with 10 new questions |
| Question reviewer | [reviewer.md](reviewer.md) | Same run, after the writer | A review table in the pull request description |
| Community | [community.md](community.md) | Mondays, 06:00 UTC | `marketing/drafts/YYYY-Www.md` in a pull request; the owner posts by hand |
| Thread scout | [scout.md](scout.md) | Daily, 05:30 UTC | A `Thread drafts YYYY-MM-DD` issue (label `marketing-queue`) with up to 5 reply drafts; the owner posts by hand. Older draft issues close when a new one opens |
| Social posts (script, not an agent) | `scripts/social-post.mjs` | Daily, 06:45 UTC | A `social-post` issue with today's question post; posted to Bluesky and X when the owner adds `approved` |
| Chief of staff | [chief-of-staff.md](chief-of-staff.md) | Mondays, 07:00 UTC | A "Weekly brief" issue: at most three decisions, plus experiment results and overdue reviews from [`docs/experiments.md`](../docs/experiments.md) |
| UI check | [ui.md](ui.md) | Wednesdays, 05:00 UTC | A pull request that fixes one visible problem on phone or desktop; skipped while an earlier one is open. |
| Release | [release.md](release.md) | Every 3 hours | Merges and deploys one small agent pull request that passed its checks and an independent review. A rejected one goes back to an agent ([revise.md](revise.md)) and is closed after three rejections. One outside the allowed scope is labelled `needs-owner` |
| Factory | [factory.md](factory.md) | When the owner opens an issue, adds the `factory` label, or runs the workflow with an issue number | A pull request that does the requested work. The owner merges. |

Planned, not scheduled yet: email, analytics, revenue, legal check, support. Their roles are in the plan doc; each gets a brief when its work starts.

## Turning them on

1. Run `claude setup-token` on your own machine and save the token as the repository secret `CLAUDE_CODE_OAUTH_TOKEN` (Settings → Secrets and variables → Actions).
2. Settings → Actions → General → Workflow permissions: allow GitHub Actions to create and approve pull requests.
3. Run each workflow once by hand (Actions → the workflow → Run workflow) and read what it opens.

Scheduled workflows only run from the default branch, and GitHub pauses them after 60 days without activity in a public repo.
