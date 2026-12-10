#!/usr/bin/env node
// Two-step review of questions a pull request adds or edits.
// A cheap model sees every changed question. Only fail, borderline, and
// low-confidence items are sent to a stronger model, and that verdict wins.
// Model names come from quality/ai-review.json unless an environment variable overrides them.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { EXAMS } from '../js/domains.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MARKER = '<!-- securitycertprep-ai-review -->';
const RUBRIC_PATH = 'docs/question-quality-rules.md';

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

export function loadReviewConfig(root, env = process.env) {
  const file = path.join(root, 'quality', 'ai-review.json');
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const tier of ['firstPass', 'escalation']) {
    if (!raw[tier] || blank(raw[tier].model)) throw new Error(`quality/ai-review.json is missing ${tier}.model`);
  }
  return {
    provider: raw.provider,
    apiUrl: raw.apiUrl,
    anthropicVersion: raw.anthropicVersion || '2023-06-01',
    apiKeyEnv: raw.apiKeyEnv || 'ANTHROPIC_API_KEY',
    maxQuestionsPerRun: pickNumber(env, 'AI_REVIEW_MAX_QUESTIONS', raw.maxQuestionsPerRun),
    batchSize: pickNumber(env, 'AI_REVIEW_BATCH_SIZE', raw.batchSize),
    confidenceEscalateBelow: pickNumber(env, 'AI_REVIEW_CONFIDENCE_BELOW', raw.confidenceEscalateBelow),
    firstPass: {
      model: pick(env, 'AI_REVIEW_MODEL_FIRST', raw.firstPass.model),
      maxTokens: pickNumber(env, 'AI_REVIEW_MAX_TOKENS_FIRST', raw.firstPass.maxTokens),
      effort: pick(env, 'AI_REVIEW_EFFORT_FIRST', raw.firstPass.effort || '')
    },
    escalation: {
      model: pick(env, 'AI_REVIEW_MODEL_ESCALATION', raw.escalation.model),
      maxTokens: pickNumber(env, 'AI_REVIEW_MAX_TOKENS_ESCALATION', raw.escalation.maxTokens),
      effort: pick(env, 'AI_REVIEW_EFFORT_ESCALATION', raw.escalation.effort || '')
    }
  };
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

export function systemPrompt(rubric) {
  return `${rubric.trim()}

You are reviewing practice questions for SecurityCertPrep. Judge only the questions in the user message. Do not rewrite them, and do not tell anyone to merge the pull request.

Return JSON only, with no markdown fence:
{"results":[{"id":"the question id","verdict":"pass","confidence":0.9,"reasons":["one short sentence"]}]}

Use verdict "pass" only when every rule above holds.
Use verdict "fail" when a rule is broken.
Use verdict "borderline" when another option is defensible, the item is outdated for the named exam version, or you are not sure the keyed answer is the single best one.
confidence is a number from 0 to 1. Put it below 0.75 when you are guessing.
Give one to three short reasons. Name the rule. Do not paste long copyrighted text.`;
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

export function textFromResponse(body) {
  if (body?.stop_reason === 'max_tokens') {
    throw new Error('the model hit max_tokens before it finished the review JSON');
  }
  const content = body?.content;
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) throw new Error('model response had no content');
  const text = content
    .filter((block) => block && block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join('\n');
  if (!text.trim()) throw new Error('model response had no text block');
  return text;
}

function chunk(items, size) {
  const groups = [];
  for (let i = 0; i < items.length; i += size) groups.push(items.slice(i, i + size));
  return groups;
}

function align(batch, rows) {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return batch.map((item) => {
    const row = byId.get(item.question.id);
    if (!row) {
      return {
        id: item.question.id,
        file: item.file,
        verdict: 'borderline',
        confidence: 0,
        reasons: ['The model did not return a verdict for this question.'],
        missing: true
      };
    }
    return { ...row, id: item.question.id, file: item.file };
  });
}

async function callModel({ config, tierName, rubric, exam, pass, questions, prior, fetchImpl, apiKey }) {
  const tier = config[tierName];
  const user = {
    pass,
    exam: examContext(exam),
    questions: questions.map((item) => questionPayload(item.question))
  };
  if (prior) user.prior = prior;
  const payload = {
    model: tier.model,
    max_tokens: tier.maxTokens,
    system: systemPrompt(rubric),
    messages: [{ role: 'user', content: JSON.stringify(user) }]
  };
  if (tier.effort) payload.output_config = { effort: tier.effort };
  const response = await fetchImpl(config.apiUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': config.anthropicVersion
    },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Anthropic API ${response.status} for ${tier.model}: ${detail.slice(0, 300)}`);
  }
  return parseReviewPayload(textFromResponse(await response.json()));
}

export async function reviewQuestions({ groups, config, rubric, fetchImpl, apiKey }) {
  const first = [];
  for (const group of groups) {
    for (const batch of chunk(group.questions, config.batchSize)) {
      const rows = await callModel({
        config, tierName: 'firstPass', rubric, exam: group.exam, pass: 'first', questions: batch, fetchImpl, apiKey
      });
      first.push(...align(batch, rows));
    }
  }
  const finals = new Map(first.map((row) => [row.id, {
    ...row,
    judgedBy: config.firstPass.model,
    escalated: false,
    firstPass: { model: config.firstPass.model, verdict: row.verdict, confidence: row.confidence, reasons: row.reasons }
  }]));
  const flagged = first.filter((row) => needsEscalation(row, config.confidenceEscalateBelow));
  const byExam = new Map();
  for (const row of flagged) {
    const item = groups.flatMap((group) => group.questions).find((candidate) => candidate.question.id === row.id);
    if (!item) continue;
    const key = item.exam.id;
    if (!byExam.has(key)) byExam.set(key, { exam: item.exam, questions: [] });
    byExam.get(key).questions.push(item);
  }
  for (const group of byExam.values()) {
    for (const batch of chunk(group.questions, config.batchSize)) {
      const prior = batch.map((item) => {
        const previous = finals.get(item.question.id);
        return {
          id: item.question.id,
          verdict: previous.verdict,
          confidence: previous.confidence,
          reasons: previous.reasons
        };
      });
      const rows = await callModel({
        config,
        tierName: 'escalation',
        rubric,
        exam: group.exam,
        pass: 'escalation',
        questions: batch,
        prior,
        fetchImpl,
        apiKey
      });
      for (const row of align(batch, rows)) {
        const previous = finals.get(row.id);
        finals.set(row.id, {
          id: row.id,
          file: row.file,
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
    }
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

function bankAtRef(ref, file) {
  const result = spawnSync('git', ['show', `${ref}:${file}`], { cwd: ROOT, encoding: 'utf8' });
  if (result.status !== 0) return null;
  return JSON.parse(result.stdout);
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

async function main() {
  const baseFlag = process.argv.indexOf('--base');
  const base = baseFlag >= 0 ? process.argv[baseFlag + 1] : (process.env.PR_BASE || 'origin/main');
  const dry = process.argv.includes('--dry-run');
  const config = loadReviewConfig(ROOT);
  const { changed, removed, skippedFiles } = collectChanges(base);
  const { selected, omitted } = selectForReview(changed, config.maxQuestionsPerRun);
  const key = process.env[config.apiKeyEnv] || '';

  if (dry) {
    note(`Dry run. First pass ${config.firstPass.model} (${config.firstPass.effort || 'default'} effort), escalation ${config.escalation.model} (${config.escalation.effort || 'default'} effort).`);
    note(`${changed.length} changed questions, ${selected.length} would be reviewed, ${omitted.length} over the cap of ${config.maxQuestionsPerRun}, ${removed.length} removed.`);
    if (selected.length) note(selected.map((item) => `${item.file} ${item.id}`).join('\n'));
    note(key.trim() ? 'API key is set. No request was sent.' : `API key ${config.apiKeyEnv} is not set. No request was sent.`);
    return;
  }

  if (!key.trim()) {
    note([
      `AI review skipped: repository secret ${config.apiKeyEnv} is not set.`,
      'Add an Anthropic Messages API key under Settings → Secrets and variables → Actions.',
      'This is not CLAUDE_CODE_OAUTH_TOKEN. That secret is only for the Claude Code agent workflows.',
      changed.length
        ? `${changed.length} changed questions were not sent to a model.`
        : 'No question files changed on this pull request.',
      'No labels were changed. This workflow does not merge.'
    ].join('\n'));
    if (changed.length) {
      postComment([
        MARKER,
        '## AI question review',
        '',
        `Skipped: repository secret \`${config.apiKeyEnv}\` is not set, so ${changed.length} changed questions were not reviewed.`,
        'Add an Anthropic Messages API key under Settings → Secrets and variables → Actions. This is separate from `CLAUDE_CODE_OAUTH_TOKEN`.',
        '',
        'No label was applied. This workflow does not merge.'
      ].join('\n'));
    }
    return;
  }

  if (changed.length === 0) {
    note('No question files changed. AI review skipped.');
    return;
  }

  const rubric = fs.readFileSync(path.join(ROOT, RUBRIC_PATH), 'utf8');
  const results = await reviewQuestions({
    groups: groupsFrom(selected),
    config,
    rubric,
    fetchImpl: globalThis.fetch,
    apiKey: key.trim()
  });
  const decision = labelDecision(results, omitted);
  const comment = renderComment({ results, omitted, removed, config, decision });
  if (skippedFiles.length) {
    note(`Skipped files that are not a registered exam: ${skippedFiles.join(', ')}`);
  }
  postComment(comment);
  setReviewLabel(decision);
  const failed = results.filter((row) => row.verdict !== 'pass').length;
  note(`AI review ${decision}: ${results.length} reviewed, ${failed} not passed, ${results.filter((row) => row.escalated).length} escalated, ${omitted.length} truncated.`);
}

const isMain = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;
if (isMain) {
  main().catch((error) => {
    console.error(error.message || error);
    process.exit(1);
  });
}
