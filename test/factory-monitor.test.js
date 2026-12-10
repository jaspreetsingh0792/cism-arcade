import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from '../scripts/build-pages.mjs';

const html = readFileSync(new URL('../factory/index.html', import.meta.url), 'utf8');
const logic = html.match(/<script id="factory-logic">([\s\S]*?)<\/script>/);
assert.ok(logic, 'factory logic script');
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(logic[1], sandbox);
const Factory = sandbox.Factory;
const plain = (value) => JSON.parse(JSON.stringify(value));

function run(partial) {
  return {
    id: partial.id || 1,
    name: partial.name,
    status: partial.status || 'completed',
    conclusion: partial.conclusion || 'success',
    event: partial.event || 'pull_request',
    headSha: partial.headSha,
    branch: partial.branch || 'batch',
    createdAt: partial.createdAt || '2026-12-10T00:12:00Z',
    startedAt: partial.startedAt || '2026-12-10T00:12:00Z',
    updatedAt: partial.updatedAt || '2026-12-10T00:12:30Z',
    htmlUrl: 'https://github.com/jaspreetsingh0792/cism-arcade/actions/runs/1',
    prNumbers: partial.prNumbers || [],
    path: partial.path || ''
  };
}

const pr4 = {
  number: 4,
  title: 'Add quality gates for question pull requests',
  state: 'open',
  draft: false,
  mergedAt: null,
  closedAt: null,
  createdAt: '2026-12-10T00:11:21Z',
  updatedAt: '2026-12-10T00:12:10Z',
  htmlUrl: 'https://github.com/jaspreetsingh0792/cism-arcade/pull/4',
  user: 'jaspreetsingh0792',
  headSha: '3d4c48dc0f',
  headRef: 'cursor/question-quality-gates-2972',
  baseRef: 'main',
  mergeSha: '91b5634c81',
  labels: []
};

test('an open pull request with passing gates and no review comment waits for a person', () => {
  const runs = [
    run({ name: 'Question checks', headSha: pr4.headSha, prNumbers: [4] }),
    run({ name: 'Tests', headSha: pr4.headSha, prNumbers: [4] }),
    run({ name: 'AI question review', headSha: pr4.headSha, prNumbers: [4] }),
    run({ name: 'Tests', headSha: 'older', conclusion: 'failure', prNumbers: [4], createdAt: '2026-12-10T00:10:00Z' })
  ];
  const stage = Factory.analyze(pr4, runs, null);
  assert.equal(stage.column, 'needs');
  assert.equal(stage.reason, 'no-comment');
  assert.equal(stage.checksState, 'pass');
  assert.equal(stage.aiState, 'pass');
  const card = Factory.buildCard(pr4, runs, null, Factory.DEFAULT_MODELS, { added: 0, removed: 0, filesTouched: 0, patchMissing: false });
  assert.equal(card.chips.checks.detail, 'pass');
  assert.equal(card.chips.ai.first.model, 'claude-haiku-5-5');
  assert.equal(card.chips.ai.first.detail, 'no comment');
  assert.equal(card.chips.ai.escalation.model, 'claude-sonnet-5-5');
  assert.equal(card.chips.ai.escalation.detail, 'not used');
  assert.equal(card.questions, 'no question files');
  assert.equal(card.chips.deploy, null);
});

test('the test-merge sha on an open pull request is not a deploy', () => {
  const raw = Factory.normalizePull({
    number: 4,
    title: 'gates',
    state: 'open',
    merged_at: null,
    created_at: '2026-12-10T00:00:00Z',
    updated_at: '2026-12-10T00:00:00Z',
    html_url: 'https://example.test/4',
    user: { login: 'octocat' },
    head: { sha: 'abc', ref: 'topic' },
    base: { ref: 'main' },
    merge_commit_sha: 'should-not-count',
    labels: []
  });
  assert.equal(raw.mergedAt, null);
  assert.equal(Factory.analyze(raw, [run({ name: 'Deploy site', headSha: 'should-not-count', event: 'push' })], null).column, 'opened');
});

test('stage moves opened, checks, ai review, needs you, merged, or closed', () => {
  const open = { ...pr4, labels: [] };
  assert.equal(Factory.analyze(open, [], null).column, 'opened');
  const running = [run({ name: 'Question checks', headSha: open.headSha, status: 'in_progress', conclusion: null })];
  assert.equal(Factory.analyze(open, running, null).column, 'checks');
  const aiRunning = [
    run({ name: 'Question checks', headSha: open.headSha }),
    run({ name: 'Tests', headSha: open.headSha }),
    run({ name: 'AI question review', headSha: open.headSha, status: 'in_progress', conclusion: null })
  ];
  assert.equal(Factory.analyze(open, aiRunning, null).reason, 'ai-running');
  const waiting = [
    run({ name: 'Question checks', headSha: open.headSha }),
    run({ name: 'Tests', headSha: open.headSha })
  ];
  assert.equal(Factory.analyze(open, waiting, null).reason, 'ai-waiting');
  assert.equal(Factory.analyze({ ...open, labels: ['ai-review-failed'] }, waiting.concat([run({ name: 'AI question review', headSha: open.headSha })]), null).reason, 'ai-failed');
  assert.equal(Factory.analyze(open, [run({ name: 'Question checks', headSha: open.headSha, conclusion: 'failure' })], null).reason, 'checks-failed');
  assert.equal(Factory.analyze(open, [
    run({ name: 'Question checks', headSha: open.headSha }),
    run({ name: 'Tests', headSha: open.headSha, conclusion: 'failure' })
  ], null).reason, 'tests-failed');
  const merged = { ...open, state: 'closed', mergedAt: '2026-12-10T02:00:00Z', mergeSha: 'merge' };
  const deployed = Factory.analyze(merged, [run({ name: 'Deploy site', headSha: 'merge', event: 'push', conclusion: 'success' })], null);
  assert.equal(deployed.column, 'deployed');
  assert.equal(deployed.deployState, 'pass');
  assert.equal(Factory.analyze({ ...open, state: 'closed', closedAt: '2026-12-10T02:00:00Z' }, [], null).column, 'closed');
});

test('parallel runs stay in automatic checks until those jobs finish', () => {
  const runs = [
    run({ name: 'Question checks', headSha: pr4.headSha, status: 'in_progress', conclusion: null }),
    run({ name: 'AI question review', headSha: pr4.headSha, status: 'in_progress', conclusion: null })
  ];
  assert.equal(Factory.analyze(pr4, runs, null).column, 'checks');
});

test('AI review comments parse, and anything else is ignored', () => {
  const body = [
    '<!-- securitycertprep-ai-review -->',
    '## AI question review',
    '',
    'First pass: `claude-haiku-5-5` (effort `low`).',
    'Escalation: `claude-sonnet-5-5` (effort `high`), used for 1 of 2 reviewed questions. When escalation runs, its verdict is the one that counts.',
    '',
    '| ID | Final | Judged by | First pass | Reasons |',
    '| --- | --- | --- | --- | --- |',
    '| d1-200 | pass | claude-haiku-5-5 | pass 0.91 | |',
    '| d1-201 | pass | claude-sonnet-5-5 | borderline 0.40 | The stem was close. |',
    '',
    'Label: `ai-review-passed`.',
    '',
    'This review does not merge the pull request. The owner reads it and merges.'
  ].join('\n');
  const parsed = Factory.parseReview(body);
  assert.equal(parsed.firstModel, 'claude-haiku-5-5');
  assert.equal(parsed.escalationModel, 'claude-sonnet-5-5');
  assert.equal(parsed.escalatedCount, 1);
  assert.equal(parsed.reviewedCount, 2);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[1].reasons, 'The stem was close.');
  assert.equal(parsed.label, 'ai-review-passed');
  const skipped = Factory.parseReview('<!-- securitycertprep-ai-review -->\n## AI question review\n\nSkipped: repository secret `ANTHROPIC_API_KEY` is not set, so 3 changed questions were not reviewed.\n');
  assert.equal(skipped.skipped, true);
  assert.equal(Factory.parseReview('thanks, looks good'), null);
  assert.equal(Factory.parseReview(''), null);
  const picked = Factory.pickReviews([
    { issue_url: 'https://api.github.com/repos/jaspreetsingh0792/cism-arcade/issues/4', updated_at: '2026-12-10T01:00:00Z', body: 'a human note' },
    { issue_url: 'https://api.github.com/repos/jaspreetsingh0792/cism-arcade/issues/4', updated_at: '2026-12-10T00:30:00Z', body }
  ]);
  assert.equal(picked.get(4).escalatedCount, 1);
  const share = Factory.escalationShare([parsed, skipped, null]);
  assert.equal(share.reviews, 1);
  assert.equal(share.escalatedReviews, 1);
  assert.equal(share.escalatedQuestions, 1);
  assert.equal(share.questions, 2);
});

test('question counts come from added ids and ignore non-banks', () => {
  const change = Factory.countQuestionChanges([
    { filename: 'data/questions.json', patch: '@@\n+    "id": "d1-200",\n     "id": "d1-001",\n-    "id": "d1-002",\n' },
    { filename: 'data/exams/counts.json', patch: '+    "id": "nope",\n' },
    { filename: 'README.md', patch: '+ "id": "x"\n' },
    { filename: 'data/exams/cissp.json' }
  ]);
  assert.deepEqual(plain(change), { added: 1, removed: 1, filesTouched: 2, patchMissing: true });
  assert.equal(Factory.questionLabel(change), 'question diff too large to count');
  assert.equal(Factory.questionLabel(Factory.countQuestionChanges([
    { filename: 'data/exams/cissp.json', patch: '@@\n-    "explanation": "short"\n+    "explanation": "a real reason"\n' }
  ])), '1 question file edited');
  assert.equal(Factory.questionLabel(null), 'question count pending');
});

test('baseline size counts findings and distinct questions', () => {
  const stats = Factory.summarizeBaseline({
    entries: [
      { id: 'a', file: 'data/questions.json' },
      { id: 'a', file: 'data/questions.json' },
      { id: 'b', file: 'data/exams/cissp.json', peerId: 'c', peerFile: 'data/exams/cisa.json' }
    ]
  });
  assert.deepEqual(plain(stats), { entries: 3, questions: 3 });
  const chart = Factory.baselineChart([
    { date: '2026-12-10T00:00:00Z', entries: 3, questions: 2 }
  ]);
  assert.match(chart, /<svg/);
  assert.match(chart, /3 findings/);
});

test('pass rate ignores pull requests the gate never ran on', () => {
  const older = { ...pr4, number: 3, headSha: 'old', state: 'closed', mergedAt: '2026-12-09T00:00:00Z', labels: [] };
  const series = Factory.outcomeSeries([older, pr4], [
    run({ name: 'Question checks', headSha: pr4.headSha }),
    run({ name: 'AI question review', headSha: pr4.headSha })
  ], new Map());
  assert.deepEqual(plain(series.map((item) => item.checks)), ['none', 'pass']);
  const rate = Factory.rateOf(series, 'checks');
  assert.equal(rate.passed, 1);
  assert.equal(rate.total, 1);
  assert.equal(Factory.rateOf(series, 'ai'), null);
  assert.match(Factory.passChart(series), /#4/);
  const timeline = Factory.mergeTimeline({
    'docs/question-quality-rules.md': [{ sha: 'abc', date: '2026-12-10T00:00:00Z', message: 'Add the rubric', url: 'https://example.test/abc' }],
    'quality/question-baseline.json': [{ sha: 'def', date: '2026-12-10T00:00:00Z', message: 'Baseline', url: 'https://example.test/def' }]
  });
  assert.equal(timeline.length, 1);
  assert.equal(timeline[0].message, 'Add the rubric');
});

test('the page is one unlisted file and does not ship a token', () => {
  assert.match(html, /<meta name="robots" content="noindex"\s*\/?>/);
  assert.match(html, /If-None-Match/);
  assert.match(html, /30000/);
  assert.match(html, /securitycertprep\.factory\.githubToken/);
  assert.match(html, /https:\/\/api\.github\.com/);
  assert.match(html, /claude-haiku-5-5/);
  assert.match(html, /claude-sonnet-5-5/);
  assert.match(html, /How the factory improves itself/);
  assert.match(html, /prefers-reduced-motion/);
  assert.doesNotMatch(html, /ghp_[A-Za-z0-9]{20,}/);
  assert.doesNotMatch(html, /github_pat_[A-Za-z0-9]{20,}/);
  assert.equal((html.match(/<script/g) || []).length, 2);
  for (const rel of ['index.html', 'privacy.html', 'js/views.js', 'js/app.js']) {
    const source = readFileSync(new URL('../' + rel, import.meta.url), 'utf8');
    assert.equal(source.includes('/factory'), false, rel);
    assert.equal(source.includes('factory/index.html'), false, rel);
  }
});

test('the sitemap builder does not publish /factory/', () => {
  const files = build();
  const sitemap = files.get('sitemap.xml');
  assert.match(sitemap, /<loc>https:\/\/securitycertprep\.com\/cissp\/<\/loc>/);
  assert.doesNotMatch(sitemap, /factory/);
  assert.doesNotMatch(files.get('robots.txt'), /factory/);
  for (const [name, body] of files) {
    if (name.endsWith('.html')) assert.equal(body.includes('/factory'), false, name);
  }
});
