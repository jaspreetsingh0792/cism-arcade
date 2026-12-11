#!/usr/bin/env node
// Fail the build on new question problems. Legacy findings listed in
// quality/question-baseline.json are reported and do not fail the run.
// No model is called.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BASELINE_PATH,
  applyBaseline,
  baselineDocument,
  checkRepository,
  formatReport,
  loadBaseline
} from './question-checks.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function arg(name) {
  return process.argv.includes(name);
}

const update = arg('--update-baseline');
const noBaseline = arg('--no-baseline');
const asJson = arg('--json');

const { findings, questions, exams } = checkRepository(ROOT);
let baseline = noBaseline ? { entries: [] } : loadBaseline(ROOT);

if (update) {
  baseline = baselineDocument(findings, baseline);
  const file = path.join(ROOT, BASELINE_PATH);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(baseline, null, 2)}\n`);
  console.log(`Wrote ${baseline.entries.length} baseline entries to ${BASELINE_PATH}.`);
}

const { fresh, unused } = applyBaseline(findings, baseline);

const report = formatReport({
  questions,
  exams,
  findings,
  fresh,
  unused: noBaseline ? [] : unused,
  baselined: !noBaseline || update
});

if (asJson) {
  console.log(JSON.stringify({ questions, exams, newFindings: fresh, legacy: findings.length - fresh.length, unused: unused.length }, null, 2));
} else {
  console.log(report);
}

if (process.env.GITHUB_STEP_SUMMARY && !asJson) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Question checks\n\n\`\`\`\n${report}\n\`\`\`\n`);
}

if (!update && fresh.length > 0) process.exit(1);
