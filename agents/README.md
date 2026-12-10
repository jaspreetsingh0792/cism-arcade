# SecurityCertPrep agent team

The owner is the CEO. Agents do the work and bring decisions up. Every agent works through a pull request or an issue, so every change can be read, discussed and undone.

## Rules every agent follows

1. **Nothing reaches users without the owner.** Agents never merge, publish, post in communities, email users, spend money or change prices. They open a pull request or an issue labelled `decision`.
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
| Chief of staff | [chief-of-staff.md](chief-of-staff.md) | Mondays, 07:00 UTC | A "Weekly brief" issue listing what needs a decision |
| Factory | [factory.md](factory.md) | When the owner opens an issue, adds the `factory` label, or runs the workflow with an issue number | A pull request that does the requested work. The owner merges. |

Planned, not scheduled yet: design, email, analytics, revenue, legal check, support. Their roles are in the plan doc; each gets a brief when its work starts.

## Turning them on

1. Run `claude setup-token` on your own machine and save the token as the repository secret `CLAUDE_CODE_OAUTH_TOKEN` (Settings → Secrets and variables → Actions).
2. Settings → Actions → General → Workflow permissions: allow GitHub Actions to create and approve pull requests.
3. Run each workflow once by hand (Actions → the workflow → Run workflow) and read what it opens.

Scheduled workflows only run from the default branch, and GitHub pauses them after 60 days without activity in a public repo.
