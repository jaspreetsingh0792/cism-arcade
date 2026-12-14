import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  alignVerdicts,
  applyVerdicts,
  claudeCodeArgs,
  diffQuestions,
  labelDecision,
  loadReviewConfig,
  needsEscalation,
  parseReviewPayload,
  readBankAtRef,
  renderComment,
  selectForReview
} from '../scripts/ai-review-questions.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('config comes from the file and environment variables override each tier', () => {
  const file = JSON.parse(readFileSync(path.join(root, 'quality/ai-review.json'), 'utf8'));
  const defaults = loadReviewConfig(root, {});
  assert.equal(defaults.firstPass.model, file.firstPass.model);
  assert.equal(defaults.escalation.model, file.escalation.model);
  assert.notEqual(defaults.firstPass.model, defaults.escalation.model);
  const overridden = loadReviewConfig(root, {
    AI_REVIEW_MODEL_FIRST: 'cheap-test',
    AI_REVIEW_MODEL_ESCALATION: 'strong-test',
    AI_REVIEW_MAX_QUESTIONS: '4',
    AI_REVIEW_EFFORT_FIRST: 'low',
    AI_REVIEW_MODEL_FIRST_BLANK: ''
  });
  assert.equal(overridden.firstPass.model, 'cheap-test');
  assert.equal(overridden.escalation.model, 'strong-test');
  assert.equal(overridden.maxQuestionsPerRun, 4);
  assert.equal(loadReviewConfig(root, { AI_REVIEW_MODEL_FIRST: '  ' }).firstPass.model, file.firstPass.model);
});

test('model names are not hard-coded in the reviewer or the workflow', () => {
  const script = readFileSync(path.join(root, 'scripts/ai-review-questions.mjs'), 'utf8');
  // The workflow lives in the private banks repo (issue #7); there this test checks it too.
  const file = path.join(root, '.github/workflows/ai-review-questions.yml');
  const workflow = existsSync(file) ? readFileSync(file, 'utf8') : '';
  assert.doesNotMatch(script, /claude-(haiku|sonnet|opus|fable)/);
  assert.doesNotMatch(script, /ANTHROPIC_API_KEY/);
  assert.doesNotMatch(script, /api\.anthropic\.com/);
  if (!workflow) return;
  assert.doesNotMatch(workflow, /claude-(haiku|sonnet|opus|fable)/);
  assert.doesNotMatch(workflow, /ANTHROPIC_API_KEY/);
  assert.match(workflow, /CLAUDE_CODE_OAUTH_TOKEN/);
  assert.match(workflow, /anthropics\/claude-code-action@v1/);
  assert.match(workflow, /cancel-in-progress:\s*true/);
  assert.match(workflow, /AI_REVIEW_MODEL_FIRST/);
});

test('Claude Code is limited to read and write, and a confident pass stays on the cheap model', () => {
  const config = loadReviewConfig(root, {});
  const args = claudeCodeArgs(config.firstPass);
  assert.equal(args[args.indexOf('--model') + 1], config.firstPass.model);
  assert.equal(args[args.indexOf('--effort') + 1], config.firstPass.effort);
  assert.ok(args.includes('--restricted'));
  assert.ok(args.includes('Read,Write'));
  assert.equal(args.includes('--dangerously-skip-permissions'), false);
  const results = applyVerdicts({
    firstRows: alignVerdicts([{ id: 'q1', file: 'data/questions.json' }], [
      { id: 'q1', verdict: 'pass', confidence: 0.95, reasons: ['One clear best answer.'] }
    ]),
    escalationRows: [],
    config
  });
  assert.equal(results[0].judgedBy, config.firstPass.model);
  assert.equal(results[0].escalated, false);
  assert.equal(results[0].verdict, 'pass');
});

test('fail, borderline, and low confidence keep the stronger verdict', () => {
  const config = loadReviewConfig(root, {});
  const first = alignVerdicts(
    ['keep', 'doubt', 'unsure', 'edge'].map((id) => ({ id, file: 'data/questions.json' })),
    [
      { id: 'keep', verdict: 'pass', confidence: 0.92, reasons: ['Sound.'] },
      { id: 'doubt', verdict: 'fail', confidence: 0.8, reasons: ['Two options are defensible.'] },
      { id: 'unsure', verdict: 'pass', confidence: 0.4, reasons: ['Not sure about the current outline.'] },
      { id: 'edge', verdict: 'borderline', confidence: 0.55, reasons: ['The trap names the wrong option.'] }
    ]
  );
  const flagged = first.filter((row) => needsEscalation(row, config.confidenceEscalateBelow));
  assert.deepEqual(flagged.map((row) => row.id).sort(), ['doubt', 'edge', 'unsure']);
  const escalation = alignVerdicts(flagged, [
    { id: 'doubt', verdict: 'fail', confidence: 0.9, reasons: ['Still ambiguous.'] },
    { id: 'unsure', verdict: 'pass', confidence: 0.9, reasons: ['The key holds.'] },
    { id: 'edge', verdict: 'pass', confidence: 0.9, reasons: ['The key holds.'] }
  ]);
  const results = applyVerdicts({ firstRows: first, escalationRows: escalation, config });
  const byId = new Map(results.map((row) => [row.id, row]));
  assert.equal(byId.get('keep').judgedBy, config.firstPass.model);
  assert.equal(byId.get('keep').escalated, false);
  assert.equal(byId.get('doubt').judgedBy, config.escalation.model);
  assert.equal(byId.get('doubt').verdict, 'fail');
  assert.equal(byId.get('doubt').firstPass.verdict, 'fail');
  assert.equal(byId.get('unsure').verdict, 'pass');
  assert.equal(byId.get('unsure').judgedBy, config.escalation.model);
  assert.equal(byId.get('edge').verdict, 'pass');
  const missing = alignVerdicts([{ id: 'doubt', file: 'data/questions.json' }], []);
  const failed = applyVerdicts({ firstRows: first, escalationRows: missing, config });
  assert.equal(failed.find((row) => row.id === 'doubt').verdict, 'fail');
});

test('parsing, truncation, and the comment name the model that judged each question', () => {
  assert.equal(needsEscalation({ verdict: 'pass', confidence: 0.9 }, 0.75), false);
  assert.equal(needsEscalation({ verdict: 'pass', confidence: 0.74 }, 0.75), true);
  assert.equal(needsEscalation({ verdict: 'fail', confidence: 0.99 }, 0.75), true);
  assert.equal(needsEscalation({ verdict: 'borderline', confidence: 0.99 }, 0.75), true);
  const parsed = parseReviewPayload('```json\n{"results":[{"id":"q","verdict":"pass","confidence":0.8,"reasons":["ok"]}]}\n```');
  assert.equal(parsed[0].id, 'q');
  assert.throws(() => parseReviewPayload('no json here'), /did not contain JSON/);
  const { selected, omitted } = selectForReview([1, 2, 3], 2);
  assert.deepEqual(selected, [1, 2]);
  assert.deepEqual(omitted, [3]);
  assert.equal(labelDecision([{ verdict: 'pass' }], []), 'pass');
  assert.equal(labelDecision([{ verdict: 'fail' }], []), 'fail');
  assert.equal(labelDecision([{ verdict: 'borderline' }], []), 'fail');
  assert.equal(labelDecision([{ verdict: 'pass' }], [{ id: 'left-out' }]), 'truncated');
  const config = loadReviewConfig(root, {});
  const comment = renderComment({
    results: [
      { id: 'q1', verdict: 'pass', judgedBy: config.firstPass.model, escalated: false, firstPass: { verdict: 'pass', confidence: 0.95 }, reasons: ['Clear.'] },
      { id: 'q2', verdict: 'fail', judgedBy: config.escalation.model, escalated: true, firstPass: { verdict: 'fail', confidence: 0.4 }, reasons: ['Ambiguous key.'] }
    ],
    omitted: [{ id: 'q3' }],
    removed: [],
    config,
    decision: 'fail'
  });
  assert.match(comment, new RegExp(config.firstPass.model));
  assert.match(comment, new RegExp(config.escalation.model));
  assert.match(comment, /q2 \| fail \| .* \| fail 0\.40/);
  assert.match(comment, /Truncated/);
  assert.match(comment, /does not merge/);
});

// Banks are tracked only in the private banks repo (issue #7); the AI review runs there.
const bankTracked = spawnSync('git', ['ls-files', '--error-unmatch', 'data/exams/cc.json'], { cwd: root }).status === 0;

test('a published bank larger than 1MB can be read from git', { skip: !bankTracked && 'banks are tracked in cism-arcade-banks' }, () => {
  const bank = readBankAtRef('HEAD', 'data/exams/cc.json');
  assert.ok(bank);
  assert.ok(bank.questions.length > 500);
});

test('diff detects added, edited, and removed questions', () => {
  const before = [{ id: 'a', stem: 'one' }, { id: 'b', stem: 'two' }];
  const after = [{ id: 'b', stem: 'two changed' }, { id: 'c', stem: 'three' }];
  const diff = diffQuestions(before, after);
  assert.deepEqual(diff.added.map((question) => question.id), ['c']);
  assert.deepEqual(diff.changed.map((question) => question.id), ['b']);
  assert.deepEqual(diff.removed.map((question) => question.id), ['a']);
  assert.deepEqual(diffQuestions([{ id: 'a', stem: 'one' }], [{ id: 'a', stem: 'one' }]).changed, []);
});

test('the CLI skips cleanly when the API key is missing', () => {
  // HEAD, not origin/main: pull request checkouts are shallow and do not have that remote ref.
  const result = spawnSync(process.execPath, ['scripts/ai-review-questions.mjs', '--base', 'HEAD'], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_CODE_OAUTH_TOKEN: '', ANTHROPIC_API_KEY: '', PR_NUMBER: '', GH_TOKEN: '', GITHUB_TOKEN: '' }
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /CLAUDE_CODE_OAUTH_TOKEN is not set/);
  assert.match(result.stdout, /No question files changed/);
  assert.match(result.stdout, /does not merge/);
});
