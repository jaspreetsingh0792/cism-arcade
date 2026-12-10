import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const workflow = readFileSync(new URL('../.github/workflows/agent-factory.yml', import.meta.url), 'utf8');
const brief = readFileSync(new URL('../agents/factory.md', import.meta.url), 'utf8');
const readme = readFileSync(new URL('../agents/README.md', import.meta.url), 'utf8');
const template = readFileSync(new URL('../.github/ISSUE_TEMPLATE/factory-request.yml', import.meta.url), 'utf8');

test('the factory runs an owner issue and ignores question submissions', () => {
  assert.match(workflow, /name: "Agent: factory"/);
  assert.match(workflow, /types: \[opened, labeled, reopened\]/);
  assert.match(workflow, /allowed_bots:/);
  assert.match(workflow, /author_association == 'OWNER'/);
  assert.match(workflow, /cursor\[bot\]/);
  assert.match(workflow, /app\/cursor/);
  assert.match(workflow, /!startsWith\(github\.event\.issue\.title, 'Question:'\)/);
  assert.match(workflow, /github\.event\.label\.name == 'factory'/);
  assert.match(workflow, /agents\/factory\.md/);
  assert.match(workflow, /workflow_dispatch:/);
  assert.doesNotMatch(workflow, /ghp_[A-Za-z0-9]{20,}/);
  assert.doesNotMatch(workflow, /CLAUDE_CODE_OAUTH_TOKEN:\s+\S+/);
});

test('the factory brief opens a pull request and does not merge', () => {
  assert.match(brief, /Never merge/);
  assert.match(brief, /agent\/factory-<number>/);
  assert.match(brief, /npm test/);
  assert.match(brief, /Never make the repository private/);
  assert.match(brief, /Fixes #<number>/);
  assert.match(readme, /\[factory\.md\]\(factory\.md\)/);
  assert.match(template, /What should the factory do/);
});
