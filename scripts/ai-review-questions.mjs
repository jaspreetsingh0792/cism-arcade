#!/usr/bin/env node
// Two-step review of questions a pull request adds or edits.
// A cheap model sees every changed question. Only fail, borderline, and
// low-confidence items are sent to a stronger model, and that verdict wins.
// Claude Code writes JSON verdict files. This script turns those files into
// the pull request comment and labels. It does not call the pay-per-use API.
// Model names come from quality/ai-review.json unless an environment variable overrides them.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { EXAMS } from '../js/domains.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MARKER = '<!-- securitycertprep-ai-review -->';
const RUBRIC_PATH = 'docs/question-quality-rules.md';
const WORK = path.join(ROOT, '.ai-review');
const EFFORTS = new Set(['low', 'medium', 'high', 'xhigh', 'max']);

export function isQuestionFile(file) {
  const name = String(file || '').replaceAll('\\', '/');
  if (name === 'data/questions.json') return true;
  return name.startsWith('data/exams/') && name.endsWith('.json') && name !== 'data/exams/counts.json';
}

export function diffQuestions(before, after) {
  const previous = new Map((before || []).map((question) => [question.id, question]));
  const added = [];
  const changed = [];
  const seen = new Set();
  for (const question of after || []) {
    seen.add(question.id);
    const old = previous.get(question.id);
    if (!old) added.push(question);
    else if (JSON.stringify(old) !== JSON.stringify(question)) changed.push(question);
  }
  const removed = (before || []).filter((question) => !seen.has(question.id));
  return { added, changed, removed };
}

export function selectForReview(items, max) {
  const cap = Math.max(0, Number(max) || 0);
  return { selected: items.slice(0, cap), omitted: items.slice(cap) };
}

export function needsEscalation(row, threshold) {
  if (String(row?.verdict || '').toLowerCase() !== 'pass') return true;
  const confidence = Number(row.confidence);
  return !Number.isFinite(confidence) || confidence < threshold;
}

export function labelDecision(results, omitted) {
  if (results.some((row) => row.verdict !== 'pass')) return 'fail';
  if (omitted.length > 0) return 'truncated';
  return 'pass';
}

function blank(value) {
  return value == null || String(value).trim() === '';
}

function pick(env, name, fallback) {
  return blank(env[name]) ? fallback : String(env[name]).trim();
}

function pickNumber(env, name, fallback) {
  if (blank(env[name])) return fallback;
  const value = Number(env[name]);
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${name} must be a positive number`);
  return value;
}

function cleanEffort(value, label) {
  if (!value) return '';
  if (!EFFORTS.has(value)) throw new Error(`${label} effort must be one of ${[...EFFORTS].join(', ')}`);
  return value;
}

export function loadReviewConfig(root, env = process.env) {
  const file = path.join(root, 'quality', 'ai-review.json');
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const tier of ['firstPass', 'escalation']) {
    if (!raw[tier] || blank(raw[tier].model)) throw new Error(`quality/ai-review.json is missing ${tier}.model`);
  }
  return {
    provider: raw.provider || 'claude-code',
    secretEnv: raw.secretEnv || 'CLAUDE_CODE_OAUTH_TOKEN',
    maxQuestionsPerRun: pickNumber(env, 'AI_REVIEW_MAX_QUESTIONS', raw.maxQuestionsPerRun),
    confidenceEscalateBelow: pickNumber(env, 'AI_REVIEW_CONFIDENCE_BELOW', raw.confidenceEscalateBelow),
    firstPass: {
      model: pick(env, 'AI_REVIEW_MODEL_FIRST', raw.firstPass.model),
      effort: cleanEffort(pick(env, 'AI_REVIEW_EFFORT_FIRST', raw.firstPass.effort || ''), 'first pass')
    },
    escalation: {
      model: pick(env, 'AI_REVIEW_MODEL_ESCALATION', raw.escalation.model),
      effort: cleanEffort(pick(env, 'AI_REVIEW_EFFORT_ESCALATION', raw.escalation.effort || ''), 'escalation')
    }
  };
}

/** Flags for one Claude Code run. Read and Write only, no shell, no web, no repo edits. */
export function claudeCodeArgs(tier) {
  const args = [
    '--model', tier.model,
    '--permission-mode', 'dontAsk',
    '--tools', 'Read,Write',
    '--allowedTools', 'Read,Write',
    '--disallowedTools', 'Bash,Edit,WebFetch,WebSearch',
    '--max-turns', '8',
    '--restricted'
  ];
  if (tier.effort) args.push('--effort', tier.effort);
  return args;
}

export function examContext(exam) {
  return {
    id: exam.id,
    name: exam.name,
    title: exam.title,
    org: exam.org,
    outlineNote: exam.outlineNote,
    avoid: exam.avoid,
    domains: exam.domains.map((domain) => ({ id: domain.id, name: domain.name, weight: domain.weight }))
  };
}

export function questionPayload(question) {
  return {
    id: question.id,
    domain: question.domain,
    topic: question.topic,
    style: question.style,
    stem: question.stem,
    options: question.options,
    answer: question.answer,
    explanation: question.explanation,
    trap: question.trap,
    hook: question.hook,
    rationales: question.rationales,
    source: question.source
  };
}

export function reviewInstructions(rubric, { pass, outputFile }) {
  const role = pass === 'escalation'
    ? 'A faster model already judged these questions and was not confident. You are the deciding reviewer. Your verdict replaces that first pass.'
    : 'You are the first-pass reviewer. Judge every question.';
  return `${rubric.trim()}

${role}
Read the questions from the request file named in the workflow prompt. Write ${outputFile} and no other file.
Do not edit a question bank, do not commit, and do not comment on the pull request.

The file must be JSON with this shape and nothing else:
{"results":[{"id":"the question id","verdict":"pass","confidence":0.9,"reasons":["one short sentence"]}]}

Use verdict "pass" only when every rule above holds.
Use verdict "fail" when a rule is broken.
Use verdict "borderline" when another option is defensible, the item is outdated for the named exam version, or you are not sure the keyed answer is the single best one.
confidence is a number from 0 to 1. Put it below 0.75 when you are guessing.
Give one to three short reasons. Name the rule. Do not paste long copyrighted text.
Include one result for every question id in the request.`;
}

export function parseReviewPayload(text) {
  const fenced = String(text).match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced ? fenced[1] : String(text);
  const start = raw.search(/[[{]/);
  const end = Math.max(raw.lastIndexOf(']'), raw.lastIndexOf('}'));
  if (start < 0 || end < start) throw new Error('model reply did not contain JSON');
  let data;
  try {
    data = JSON.parse(raw.slice(start, end + 1));
  } catch (error) {
    throw new Error(`model reply was not valid JSON: ${error.message}`);
  }
  const rows = Array.isArray(data) ? data : data.results;
  if (!Array.isArray(rows)) throw new Error('model reply has no results array');
  return rows.map((row) => ({
    id: String(row?.id ?? ''),
    verdict: String(row?.verdict ?? '').toLowerCase(),
    confidence: Number(row?.confidence),
    reasons: Array.isArray(row?.reasons) ? row.reasons.map((reason) => String(reason)) : []
  }));
}

export function alignVerdicts(expected, rows) {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return expected.map((item) => {
    const row = byId.get(item.id);
    if (!row) {
      return {
        id: item.id,
        file: item.file,
        verdict: 'borderline',
        confidence: 0,
        reasons: ['The model did not return a verdict for this question.'],
        missing: true
      };
    }
    return { ...row, id: item.id, file: item.file };
  });
}

/** Combine the two verdict files. The escalation model's row replaces the first pass. */
export function applyVerdicts({ firstRows, escalationRows, config }) {
  const finals = new Map(firstRows.map((row) => [row.id, {
    ...row,
    judgedBy: config.firstPass.model,
    escalated: false,
    firstPass: {
      model: config.firstPass.model,
      verdict: row.verdict,
      confidence: row.confidence,
      reasons: row.reasons
    }
  }]));
  for (const row of escalationRows || []) {
    const previous = finals.get(row.id);
    if (!previous) continue;
    finals.set(row.id, {
      id: row.id,
      file: previous.file,
      verdict: row.missing ? 'fail' : row.verdict,
      confidence: row.confidence,
      reasons: row.missing
        ? ['The escalation model did not return a verdict for this question.']
        : row.reasons,
      judgedBy: config.escalation.model,
      escalated: true,
      firstPass: previous.firstPass
    });
  }
  return [...finals.values()];
}

function cell(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
}

export function renderComment({ results, omitted, removed, config, decision }) {
  const lines = [MARKER, '## AI question review', ''];
  lines.push(`First pass: \`${config.firstPass.model}\` (effort \`${config.firstPass.effort || 'default'}\`).`);
  const escalated = results.filter((row) => row.escalated).length;
  lines.push(`Escalation: \`${config.escalation.model}\` (effort \`${config.escalation.effort || 'default'}\`), used for ${escalated} of ${results.length} reviewed questions. When escalation runs, its verdict is the one that counts.`);
  lines.push('');
  lines.push('| ID | Final | Judged by | First pass | Reasons |');
  lines.push('| --- | --- | --- | --- | --- |');
  for (const row of results) {
    const first = row.firstPass
      ? `${row.firstPass.verdict} ${Number.isFinite(row.firstPass.confidence) ? row.firstPass.confidence.toFixed(2) : 'n/a'}`
      : '';
    const reasons = (row.reasons || []).slice(0, 3).join(' ');
    lines.push(`| ${cell(row.id)} | ${cell(row.verdict)} | ${cell(row.judgedBy)} | ${cell(first)} | ${cell(reasons)} |`);
  }
  if (removed.length) {
    lines.push('');
    lines.push(`Removed and not scored: ${removed.map((item) => item.id).join(', ')}.`);
  }
  if (omitted.length) {
    lines.push('');
    lines.push(`**Truncated.** ${omitted.length} changed questions were not reviewed. This run reviews at most ${config.maxQuestionsPerRun}. Raise \`AI_REVIEW_MAX_QUESTIONS\` (or repository variable \`AI_REVIEW_MAX_QUESTIONS\`) or split the pull request.`);
    lines.push(omitted.map((item) => item.id).join(', '));
  }
  lines.push('');
  if (decision === 'pass') lines.push('Label: `ai-review-passed`.');
  else if (decision === 'fail') lines.push('Label: `ai-review-failed`.');
  else lines.push('Label: neither `ai-review-passed` nor `ai-review-failed`, because the run was truncated and every reviewed question passed.');
  lines.push('');
  lines.push('This review does not merge the pull request. The owner reads it and merges.');
  return lines.join('\n');
}

function git(args) {
  const result = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error((result.stderr || result.stdout || `git ${args.join(' ')} failed`).slice(0, 500));
  }
  return result.stdout;
}

/** Exam banks are larger than spawnSync's 1MB default, which would otherwise look like a missing file and mark every question new. */
export function readBankAtRef(ref, file) {
  const result = spawnSync('git', ['show', `${ref}:${file}`], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024
  });
  if (result.error) throw result.error;
  if (result.status !== 0) return null;
  return JSON.parse(result.stdout);
}

function bankAtRef(ref, file) {
  return readBankAtRef(ref, file);
}

function bankAtHead(file) {
  const absolute = path.join(ROOT, file);
  if (!fs.existsSync(absolute)) return { questions: [] };
  return JSON.parse(fs.readFileSync(absolute, 'utf8'));
}

export function collectChanges(base) {
  const names = git(['diff', '--name-only', '--diff-filter=ACMRD', base, '--', 'data/questions.json', 'data/exams'])
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const changed = [];
  const removed = [];
  const skippedFiles = [];
  for (const file of names) {
    if (!isQuestionFile(file)) continue;
    const exam = EXAMS.find((item) => item.data === file);
    if (!exam) {
      skippedFiles.push(file);
      continue;
    }
    const before = bankAtRef(base, file);
    const after = bankAtHead(file);
    const diff = diffQuestions(before?.questions || [], after.questions || []);
    for (const question of [...diff.added, ...diff.changed]) {
      changed.push({ file, id: question.id, exam, question });
    }
    for (const question of diff.removed) removed.push({ file, id: question.id });
  }
  changed.sort((a, b) => a.file.localeCompare(b.file) || String(a.id).localeCompare(String(b.id)));
  return { changed, removed, skippedFiles };
}

function note(text) {
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n\n`);
  }
}

function gh(args, input) {
  const result = spawnSync('gh', args, { cwd: ROOT, encoding: 'utf8', input, env: process.env });
  if (result.status !== 0) throw new Error((result.stderr || result.stdout || `gh ${args[0]} failed`).slice(0, 800));
  return result.stdout;
}

function postComment(body) {
  const pr = process.env.PR_NUMBER;
  const repo = process.env.PR_REPO;
  if (!pr || !repo || !process.env.GH_TOKEN) {
    console.log(body);
    return;
  }
  const found = gh([
    'api', '--paginate', `repos/${repo}/issues/${pr}/comments`,
    '--jq', `.[] | select(.body | contains("${MARKER}")) | .id`
  ]).trim().split('\n').filter(Boolean)[0];
  const payload = JSON.stringify({ body });
  if (found) gh(['api', '--method', 'PATCH', '--input', '-', `repos/${repo}/issues/comments/${found}`], payload);
  else gh(['api', '--method', 'POST', '--input', '-', `repos/${repo}/issues/${pr}/comments`], payload);
}

function ensureLabel(name, color, description) {
  spawnSync('gh', ['label', 'create', name, '--color', color, '--description', description], {
    cwd: ROOT, encoding: 'utf8', env: process.env
  });
}

function setReviewLabel(decision) {
  const pr = process.env.PR_NUMBER;
  if (!pr || !process.env.GH_TOKEN) return;
  ensureLabel('ai-review-passed', '1F883D', 'AI review passed every changed question');
  ensureLabel('ai-review-failed', 'B60205', 'AI review found a failed or borderline question');
  const have = gh(['pr', 'view', String(pr), '--json', 'labels', '--jq', '.labels[].name'])
    .split('\n').map((line) => line.trim()).filter(Boolean);
  const drop = (name) => {
    if (have.includes(name)) gh(['pr', 'edit', String(pr), '--remove-label', name]);
  };
  const add = (name) => {
    if (!have.includes(name)) gh(['pr', 'edit', String(pr), '--add-label', name]);
  };
  if (decision === 'pass') {
    drop('ai-review-failed');
    add('ai-review-passed');
  } else if (decision === 'fail') {
    drop('ai-review-passed');
    add('ai-review-failed');
  } else {
    drop('ai-review-passed');
    drop('ai-review-failed');
  }
}

function groupsFrom(items) {
  const groups = [];
  for (const item of items) {
    let group = groups.find((candidate) => candidate.exam.id === item.exam.id);
    if (!group) {
      group = { exam: item.exam, questions: [] };
      groups.push(group);
    }
    group.questions.push(item);
  }
  return groups;
}

function setOutput(name, value) {
  if (!process.env.GITHUB_OUTPUT) return;
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${String(value).replace(/\n/g, '')}\n`);
}

function writeJson(name, value) {
  fs.mkdirSync(WORK, { recursive: true });
  fs.writeFileSync(path.join(WORK, name), `${JSON.stringify(value, null, 2)}\n`);
}

function readVerdictFile(name) {
  const file = path.join(WORK, name);
  if (!fs.existsSync(file)) throw new Error(`Claude did not write ${name}`);
  return parseReviewPayload(fs.readFileSync(file, 'utf8'));
}

function requestBody(items, pass, priorById) {
  return {
    pass,
    exams: groupsFrom(items).map((group) => ({
      exam: examContext(group.exam),
      questions: group.questions.map((item) => ({
        ...questionPayload(item.question),
        file: item.file,
        ...(priorById ? { prior: priorById.get(item.id) } : {})
      }))
    }))
  };
}

function skipNotice(config, changed) {
  return [
    `AI review skipped: repository secret ${config.secretEnv} is not set.`,
    'This review uses the Claude subscription via the Claude Code action. Each run counts against that subscription\'s usage limits.',
    'Add the token from `claude setup-token` as the repository secret CLAUDE_CODE_OAUTH_TOKEN.',
    changed.length
      ? `${changed.length} changed questions were not sent to a model.`
      : 'No question files changed on this pull request.',
    'No labels were changed. This workflow does not merge.'
  ].join('\n');
}

function baseRef() {
  const flag = process.argv.indexOf('--base');
  return flag >= 0 ? process.argv[flag + 1] : (process.env.PR_BASE || 'origin/main');
}

function actionWillSkip(base) {
  // claude-code-action refuses to run when this workflow differs from the
  // default branch, and says to merge first. Failing the job here would
  // block the only pull request that can put the fix on that branch.
  const diff = git(['diff', '--name-only', base, 'HEAD', '--', '.github/workflows/ai-review-questions.yml']);
  return diff.trim().length > 0;
}

function prepare(config) {
  const token = process.env[config.secretEnv] || '';
  const base = baseRef();
  if (actionWillSkip(base)) {
    note('AI review skipped: this pull request changes .github/workflows/ai-review-questions.yml, so the Claude action will not run until that change is on the default branch.');
    setOutput('review', 'false');
    return;
  }
  const { changed, removed, skippedFiles } = collectChanges(base);
  const { selected, omitted } = selectForReview(changed, config.maxQuestionsPerRun);
  const dry = process.argv.includes('--dry-run');
  if (dry) {
    note(`Dry run. First pass ${config.firstPass.model} (${config.firstPass.effort || 'default'} effort), escalation ${config.escalation.model} (${config.escalation.effort || 'default'} effort).`);
    note(`${changed.length} changed questions, ${selected.length} would be reviewed, ${omitted.length} over the cap of ${config.maxQuestionsPerRun}, ${removed.length} removed.`);
    if (selected.length) note(selected.map((item) => `${item.file} ${item.id}`).join('\n'));
    note(token.trim() ? 'Subscription token is set. Claude Code was not started.' : `Secret ${config.secretEnv} is not set. Claude Code was not started.`);
    setOutput('review', 'false');
    return;
  }
  if (!token.trim()) {
    note(skipNotice(config, changed));
    if (changed.length) {
      postComment([
        MARKER,
        '## AI question review',
        '',
        `Skipped: repository secret \`${config.secretEnv}\` is not set, so ${changed.length} changed questions were not reviewed.`,
        'Add the Claude Code token (`claude setup-token`) as `CLAUDE_CODE_OAUTH_TOKEN`. Runs use the subscription, not a pay-per-use API key.',
        '',
        'No label was applied. This workflow does not merge.'
      ].join('\n'));
    }
    setOutput('review', 'false');
    return;
  }
  if (changed.length === 0) {
    note('No question files changed. AI review skipped.');
    setOutput('review', 'false');
    return;
  }
  const rubric = fs.readFileSync(path.join(ROOT, RUBRIC_PATH), 'utf8');
  writeJson('plan.json', {
    config: {
      firstPass: config.firstPass,
      escalation: config.escalation,
      confidenceEscalateBelow: config.confidenceEscalateBelow,
      maxQuestionsPerRun: config.maxQuestionsPerRun
    },
    selected: selected.map(({ id, file }) => ({ id, file })),
    omitted: omitted.map(({ id, file }) => ({ id, file })),
    removed: removed.map(({ id, file }) => ({ id, file })),
    skippedFiles
  });
  writeJson('first-request.json', requestBody(selected, 'first'));
  fs.writeFileSync(path.join(WORK, 'first-prompt.md'), reviewInstructions(rubric, { pass: 'first', outputFile: '.ai-review/first-pass.json' }));
  setOutput('review', 'true');
  setOutput('first_args', claudeCodeArgs(config.firstPass).join(' '));
  note(`Prepared ${selected.length} questions for ${config.firstPass.model}. ${omitted.length} over the cap.`);
}

function planEscalation(config) {
  const plan = JSON.parse(fs.readFileSync(path.join(WORK, 'plan.json'), 'utf8'));
  const first = alignVerdicts(plan.selected, readVerdictFile('first-pass.json'));
  writeJson('first-aligned.json', first);
  const flagged = first.filter((row) => needsEscalation(row, config.confidenceEscalateBelow));
  if (flagged.length === 0) {
    setOutput('escalate', 'false');
    note('First pass was confident on every question. No escalation.');
    return;
  }
  const wanted = new Set(flagged.map((row) => row.id));
  const request = JSON.parse(fs.readFileSync(path.join(WORK, 'first-request.json'), 'utf8'));
  const items = [];
  for (const group of request.exams) {
    const exam = EXAMS.find((candidate) => candidate.id === group.exam.id);
    for (const question of group.questions) {
      if (!wanted.has(question.id)) continue;
      const prior = first.find((row) => row.id === question.id);
      items.push({
        id: question.id,
        file: question.file,
        exam,
        question,
        prior: { verdict: prior.verdict, confidence: prior.confidence, reasons: prior.reasons }
      });
    }
  }
  const priorById = new Map(items.map((item) => [item.id, item.prior]));
  writeJson('escalation-request.json', requestBody(items, 'escalation', priorById));
  const rubric = fs.readFileSync(path.join(ROOT, RUBRIC_PATH), 'utf8');
  fs.writeFileSync(path.join(WORK, 'escalation-prompt.md'), reviewInstructions(rubric, { pass: 'escalation', outputFile: '.ai-review/escalation-pass.json' }));
  setOutput('escalate', 'true');
  setOutput('escalation_args', claudeCodeArgs(config.escalation).join(' '));
  note(`Escalating ${flagged.length} questions to ${config.escalation.model}.`);
}

function finalize() {
  const plan = JSON.parse(fs.readFileSync(path.join(WORK, 'plan.json'), 'utf8'));
  const config = plan.config;
  const first = JSON.parse(fs.readFileSync(path.join(WORK, 'first-aligned.json'), 'utf8'));
  let escalation = [];
  const escalationFile = path.join(WORK, 'escalation-pass.json');
  if (fs.existsSync(path.join(WORK, 'escalation-request.json'))) {
    escalation = alignVerdicts(
      JSON.parse(fs.readFileSync(path.join(WORK, 'escalation-request.json'), 'utf8')).exams.flatMap((group) => group.questions),
      readVerdictFile('escalation-pass.json')
    );
  } else if (fs.existsSync(escalationFile)) {
    throw new Error('escalation verdict file exists without a request');
  }
  const results = applyVerdicts({ firstRows: first, escalationRows: escalation, config });
  const decision = labelDecision(results, plan.omitted);
  const comment = renderComment({ results, omitted: plan.omitted, removed: plan.removed, config, decision });
  if (plan.skippedFiles?.length) note(`Skipped files that are not a registered exam: ${plan.skippedFiles.join(', ')}`);
  postComment(comment);
  setReviewLabel(decision);
  const failed = results.filter((row) => row.verdict !== 'pass').length;
  note(`AI review ${decision}: ${results.length} reviewed, ${failed} not passed, ${results.filter((row) => row.escalated).length} escalated, ${plan.omitted.length} truncated.`);
}

function main() {
  const config = loadReviewConfig(ROOT);
  const command = process.argv.slice(2).find((arg) => !arg.startsWith('--') && process.argv[process.argv.indexOf(arg) - 1] !== '--base');
  if (command === 'plan-escalation') planEscalation(config);
  else if (command === 'finalize') finalize();
  else prepare(config);
}

const isMain = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;
if (isMain) {
  try {
    main();
  } catch (error) {
    console.error(error.message || error);
    process.exit(1);
  }
}
