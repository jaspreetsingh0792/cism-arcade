# Factory v2

The public site and private banks remain separate. Use adjacent checkouts named cism-arcade and cism-arcade-banks and Python 3.10+ on macOS, Node 22 and Claude Code. The private repo is authoritative. The ignored site data copy must already match it.

## Run locally from the site root

- `node scripts/factory/check.mjs` prints the 34-topic queue using current bank counts, plus the SEO checks. This step uses no model.
- `python3 -B scripts/factory/pilot.py --generate` creates missing private drafts and runs a dry run. This explicitly calls Claude Code on the public plan only. Set no model keys in the project. Tool use is disabled. Up to three requests run concurrently, each limited to 240 seconds and a CLI budget of $0.80. Maximum 28 initial tasks, 27 format retries and three alternative batches. CLI budgets are per call, not a billing guarantee.
- `python3 -B scripts/factory/pilot.py` reuses cached results without model requests. Add `--apply` to write the local review branches factory-v2 and factory-v2-topics only after gates pass. No commit, push, merge, production data access or deployment step exists. Do not apply a different cohort by editing counts. Review the intended membership, IDs, bias checks and fingerprints first.
- The private operator folder is `~/Library/Application Support/SecurityCertPrep/factory-v2`. Open dashboard.html or inspect history.jsonl. Gate logs 0–3 are bank validation, site tests, pilot membership/sample integrity and private dashboard regression. Keep this folder outside both repositories. Use a STOP file there to prevent new requests and block apply. Already running calls may finish. An exclusive file lock prevents concurrent pilots.
- Retry after fixing a failed gate. Cache names include a prompt digest. A malformed key gets one fresh replacement request using only the public label. No private text goes back for correction. The three length-bias replacements are specific to this pilot. Do not reuse the December fingerprints as permanent CI requirements.
- Run `cd scripts/factory && python3 -B -m unittest test_pilot` for offline worker checks. Branch writes are atomic per file, not across both repositories. In case of interruption compare the two data copies against Git and reconcile before retrying.

## Existing workflows

The scheduled weekly brief now gets a read-only topic audit and summary artifact, with status for the chief of staff to compare to growth proposals. Set FACTORY_V2_PAUSED=true as a repository variable to skip that new job. Existing growth, issue factory, weekly bank revision and AI review workflows keep their own permissions and triggers. Site checks rerun the public coverage audit. The weekly workflow never launches the local editor. Existing workflows are not controlled by the local STOP file.

## Release boundary

First review and ship the public generator exclusion for fv2- IDs. Verify it is live before any private changes can reach the production build. Older generators select the first three questions and could publish a new question from a formerly two-item topic. Then independently review the private answer keys, check the private PR gates and approve separately. Bank-first release is unsafe. Never include private artifacts in a public commit. Keep the existing 454 URLs unchanged through the observation period. No Batch 2 here.
