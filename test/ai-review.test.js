import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { EXAMS } from '../js/domains.js';
import {
  diffQuestions,
  labelDecision,
  loadReviewConfig,
  needsEscalation,
  parseReviewPayload,
  renderComment,
  reviewQuestions,
  selectForReview,
  textFromResponse
} from '../scripts/ai-review-questions.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function item(id, exam = EXAMS[0]) {
  return {
    file: exam.data,
    id,
    exam,
    question: {
      id,
      domain: 1,
      topic: 'Governance',
      stem: `Stem for ${id} that asks what the manager should do FIRST.`,
      options: ['Scope the rule before acting.', 'Buy a tool.', 'Email everyone.', 'Delete the data.'],
      answer: 0,
      explanation: 'Applicability comes before a purchase or a broadcast.',
      trap: 'Buying a tool first.',
      hook: 'Scope, then act.',
      source: 'original'
    }
  };
}

function responder(choose) {
  const calls = [];
  const fetchImpl = async (_url, init) => {
    const body = JSON.parse(init.body);
    const user = JSON.parse(body.messages[0].content);
    calls.push({ model: body.model, effort: body.output_config?.effort, ids: user.questions.map((question) => question.id), pass: user.pass });
    assert.match(body.system, /single unambiguous correct answer|Single unambiguous/);
    return {
      ok: true,
      async json() {
        return {
          stop_reason: 'end_turn',
          content: [
            { type: 'thinking', thinking: 'not part of the review' },
            { type: 'text', text: JSON.stringify({ results: choose(body, user) }) }
          ]
        };
      }
    };
  };
  return { calls, fetchImpl };
}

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
  const workflow = readFileSync(path.join(root, '.github/workflows/ai-review-questions.yml'), 'utf8');
  assert.doesNotMatch(script, /claude-/);
  assert.doesNotMatch(workflow, /claude-/);
  assert.match(workflow, /ANTHROPIC_API_KEY/);
  assert.match(workflow, /AI_REVIEW_MODEL_FIRST/);
});

test('a confident pass stays on the cheap model', async () => {
  const config = loadReviewConfig(root, {});
  const { calls, fetchImpl } = responder(() => [{ id: 'q1', verdict: 'pass', confidence: 0.95, reasons: ['One clear best answer.'] }]);
  const results = await reviewQuestions({
    groups: [{ exam: EXAMS[0], questions: [item('q1')] }],
    config,
    rubric: readFileSync(path.join(root, 'docs/question-quality-rules.md'), 'utf8'),
    fetchImpl,
    apiKey: 'test-key'
  });
  assert.deepEqual(calls.map((call) => call.model), [config.firstPass.model]);
  assert.equal(calls[0].effort, config.firstPass.effort);
  assert.equal(results[0].judgedBy, config.firstPass.model);
  assert.equal(results[0].escalated, false);
  assert.equal(results[0].verdict, 'pass');
});

test('fail, borderline, and low confidence escalate, and the stronger verdict wins', async () => {
  const config = loadReviewConfig(root, {});
  const questions = [item('keep'), item('doubt'), item('unsure'), item('edge')];
  const { calls, fetchImpl } = responder((_body, user) => {
    if (user.pass === 'first') {
      return [
        { id: 'keep', verdict: 'pass', confidence: 0.92, reasons: ['Sound.'] },
        { id: 'doubt', verdict: 'fail', confidence: 0.8, reasons: ['Two options are defensible.'] },
        { id: 'unsure', verdict: 'pass', confidence: 0.4, reasons: ['Not sure about the current outline.'] },
        { id: 'edge', verdict: 'borderline', confidence: 0.55, reasons: ['The trap names the wrong option.'] }
      ];
    }
    return user.questions.map((question) => ({
      id: question.id,
      verdict: question.id === 'doubt' ? 'fail' : 'pass',
      confidence: 0.9,
      reasons: [question.id === 'doubt' ? 'Still ambiguous.' : 'The key holds.']
    }));
  });
  const results = await reviewQuestions({
    groups: [{ exam: EXAMS[0], questions }],
    config,
    rubric: 'Single unambiguous correct answer.',
    fetchImpl,
    apiKey: 'test-key'
  });
  assert.deepEqual(calls.map((call) => call.pass), ['first', 'escalation']);
  assert.equal(calls[0].model, config.firstPass.model);
  assert.equal(calls[1].model, config.escalation.model);
  assert.equal(calls[1].effort, config.escalation.effort);
  assert.deepEqual(calls[1].ids.sort(), ['doubt', 'edge', 'unsure']);
  const byId = new Map(results.map((row) => [row.id, row]));
  assert.equal(byId.get('keep').judgedBy, config.firstPass.model);
  assert.equal(byId.get('keep').escalated, false);
  assert.equal(byId.get('doubt').judgedBy, config.escalation.model);
  assert.equal(byId.get('doubt').verdict, 'fail');
  assert.equal(byId.get('doubt').firstPass.verdict, 'fail');
  assert.equal(byId.get('unsure').verdict, 'pass');
  assert.equal(byId.get('unsure').judgedBy, config.escalation.model);
  assert.equal(byId.get('edge').verdict, 'pass');
});

test('parsing, truncation, and the comment name the model that judged each question', () => {
  assert.equal(needsEscalation({ verdict: 'pass', confidence: 0.9 }, 0.75), false);
  assert.equal(needsEscalation({ verdict: 'pass', confidence: 0.74 }, 0.75), true);
  assert.equal(needsEscalation({ verdict: 'fail', confidence: 0.99 }, 0.75), true);
  assert.equal(needsEscalation({ verdict: 'borderline', confidence: 0.99 }, 0.75), true);
  const parsed = parseReviewPayload('```json\n{"results":[{"id":"q","verdict":"pass","confidence":0.8,"reasons":["ok"]}]}\n```');
  assert.equal(parsed[0].id, 'q');
  assert.throws(() => textFromResponse({ stop_reason: 'max_tokens', content: [] }), /max_tokens/);
  assert.equal(textFromResponse({ content: [{ type: 'thinking', thinking: 'x' }, { type: 'text', text: '{"results":[]}' }] }), '{"results":[]}');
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
    env: { ...process.env, ANTHROPIC_API_KEY: '', PR_NUMBER: '', GH_TOKEN: '', GITHUB_TOKEN: '' }
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /ANTHROPIC_API_KEY is not set/);
  assert.match(result.stdout, /No question files changed/);
  assert.match(result.stdout, /does not merge/);
});
