import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  applyBaseline,
  baselineDocument,
  checkQuestion,
  checkRepository,
  crossFindings,
  decodeBank,
  nearDuplicate
} from '../scripts/question-checks.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exam = {
  id: 'cism',
  domains: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }]
};
const file = 'data/questions.json';

function question(overrides = {}) {
  return {
    id: 'cism-d1-t001',
    domain: 1,
    topic: 'Governance',
    tags: ['Governance'],
    style: 'Scenario',
    stem: 'A board asks the security manager which action comes first when a new regulation might apply to customer data. What should the manager do FIRST?',
    options: [
      'Determine whether the regulation applies and what it requires before changing controls.',
      'Buy a tool that claims to cover the regulation.',
      'Ask the help desk to email every employee the full regulation.',
      'Delete the customer data so the regulation cannot apply.'
    ],
    answer: 0,
    explanation: 'Applicability comes before treatment. Buying a tool or emailing the text does not establish whether the rule applies.',
    trap: 'Buying a tool before knowing the obligation.',
    hook: 'Scope the rule, then act.',
    rationales: [null, 'A tool is not a decision.', 'Broadcasting text is not analysis.', 'Deleting data is not the first step.'],
    source: 'original',
    ...overrides
  };
}

function checks(overrides) {
  return checkQuestion(question(overrides), { file, exam }).map((item) => item.check);
}

test('a well formed question has no findings', () => {
  assert.deepEqual(checks(), []);
});

test('schema, answer key, empty text, and short explanation are named per question', () => {
  assert.ok(checks({ explanation: undefined }).includes('missing-field'));
  assert.ok(checks({ stem: '   ' }).includes('empty-string'));
  assert.ok(checks({ answer: 'B' }).includes('invalid-answer'));
  assert.ok(checks({ answer: 4 }).includes('invalid-answer'));
  assert.ok(checks({ options: ['One', 'Two', 'Three'] }).includes('option-count'));
  assert.ok(checks({ options: ['Same choice.', 'Same choice', 'Third option here', 'Fourth option here'] }).includes('duplicate-option'));
  assert.ok(checks({
    options: ['2001::db8::1', '2001:db8::1::', '2001:db8::1', '2001:db8:1']
  }).includes('duplicate-option') === false);
  assert.ok(checks({ options: ['All of the above', 'Keep the risk', 'Transfer the risk', 'Avoid the risk'] }).includes('boilerplate-option'));
  assert.ok(checks({ explanation: 'Integrity.' }).includes('short-explanation'));
  assert.ok(checks({
    explanation: 'Applicability comes before treatment, and the explanation is long enough to teach.'
  }).includes('short-explanation') === false);
  assert.ok(checks({
    explanation: 'Determine whether the regulation applies and what it requires before changing controls.'
  }).includes('explanation-copies-answer'));
  assert.ok(checks({ domain: 9 }).includes('invalid-domain'));
  assert.ok(checks({ source: 'dump' }).includes('invalid-source'));
  assert.ok(checks({ stem: 'TODO write a real stem that is otherwise long enough to pass.' }).includes('placeholder'));
  assert.ok(checks({ stem: 'A scan reports GHSA-xxxx on a transitive library during the build. What should the team consult FIRST?' }).includes('placeholder') === false);
  const encoded = checks({ explanation: 'The manager\uFFFD owns the risk and must record the acceptance explicitly.' });
  assert.ok(encoded.includes('encoding'));
  const mojibake = checks({ hook: 'Risk is owned \u00E2\u20AC\u2122 not hidden.' });
  assert.ok(mojibake.includes('encoding'));
});

test('invalid UTF-8 is reported against the file', () => {
  const decoded = decodeBank(Buffer.from([0xFF, 0xFE, 0x61, 0x00]), 'data/questions.json');
  assert.equal(decoded.error.check, 'encoding');
  assert.equal(decoded.error.file, 'data/questions.json');
});

test('exact and near duplicates are reported across exams and not for unrelated stems', () => {
  const left = question({ id: 'cism-d1-a', stem: 'Which statement BEST distinguishes microsegmentation from traditional VLAN-based segmentation?' });
  const right = question({
    id: 'secplus-d3-b',
    stem: 'Which statement BEST distinguishes microsegmentation from traditional VLAN-based network segmentation?'
  });
  const other = question({
    id: 'cissp-d1-c',
    stem: 'Who is ultimately accountable for information-asset protection when a breach reaches the board?'
  });
  const items = [
    { question: left, file: 'data/questions.json', exam: 'cism', id: left.id },
    { question: right, file: 'data/exams/secplus.json', exam: 'secplus', id: right.id },
    { question: other, file: 'data/exams/cissp.json', exam: 'cissp', id: other.id },
    { question: { ...left, id: 'cisa-d1-copy' }, file: 'data/exams/cisa.json', exam: 'cisa', id: 'cisa-d1-copy' }
  ];
  const found = crossFindings(items);
  const exact = found.filter((item) => item.check === 'exact-duplicate');
  const near = found.filter((item) => item.check === 'near-duplicate');
  assert.equal(exact.length, 1);
  assert.equal(exact[0].id, 'cisa-d1-copy');
  assert.equal(exact[0].peerId, 'cism-d1-a');
  assert.ok(near.some((item) => item.peerId === 'secplus-d3-b' || item.id === 'secplus-d3-b'));
  assert.equal(nearDuplicate(other, left), null);
});

test('the baseline hides a known pair and still fails a new pair', () => {
  const known = {
    check: 'near-duplicate',
    file: 'data/questions.json',
    id: 'cism-d1-a',
    peerFile: 'data/exams/secplus.json',
    peerId: 'secplus-d3-b',
    message: 'similar'
  };
  const fresh = {
    check: 'near-duplicate',
    file: 'data/questions.json',
    id: 'cism-d1-new',
    peerFile: 'data/exams/secplus.json',
    peerId: 'secplus-d3-b',
    message: 'similar'
  };
  const applied = applyBaseline([known, fresh], { entries: [{ ...known }] });
  assert.deepEqual(applied.fresh.map((item) => item.id), ['cism-d1-new']);
  assert.equal(applied.unused.length, 0);
});

test('refreshing the baseline keeps a reason only while the pair is still present', () => {
  const known = {
    check: 'near-duplicate',
    file: 'data/questions.json',
    id: 'cism-d1-a',
    peerFile: 'data/exams/secplus.json',
    peerId: 'secplus-d3-b',
    message: 'similar'
  };
  const previous = { entries: [{ check: known.check, file: known.file, id: known.id, peerFile: known.peerFile, peerId: known.peerId, reason: 'Different figures.' }] };
  const doc = baselineDocument([known], previous);
  assert.equal(doc.entries[0].reason, 'Different figures.');
  const dropped = baselineDocument([], previous);
  assert.deepEqual(dropped.entries, []);
});

test('the checker module stays free of model calls', () => {
  const source = readFileSync(path.join(root, 'scripts/question-checks.mjs'), 'utf8');
  assert.doesNotMatch(source, /anthropic|ANTHROPIC|claude-|fetch\(/i);
  const cli = readFileSync(path.join(root, 'scripts/check-questions.mjs'), 'utf8');
  assert.doesNotMatch(cli, /anthropic|ANTHROPIC|claude-|fetch\(/i);
});

test('published banks have no findings outside the legacy baseline', () => {
  const { findings, questions } = checkRepository(root);
  assert.ok(questions > 1000);
  const baseline = JSON.parse(readFileSync(path.join(root, 'quality/question-baseline.json'), 'utf8'));
  const { fresh } = applyBaseline(findings, baseline);
  assert.deepEqual(fresh, []);
});
