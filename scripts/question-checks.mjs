// Deterministic checks for the published exam banks.
// This module does not call a model and does not read API keys.
import fs from 'node:fs';
import path from 'node:path';
import { EXAMS } from '../js/domains.js';

export const BASELINE_PATH = 'quality/question-baseline.json';

/** Words that show up in almost every stem template and must not count as similarity. */
const STOP = new Set(`
  a an the of to and or for in on with by from that this these those
  is are was were be been being it its as at
  which what who whom how why when where there their they them then than
  should would could can may might must will shall
  do does did doing have has had
  not only also more less such
  best most first following
  into over after before about your
  between among during within without under above across per via
  if else both each other another same
  using used use
  describes describe described description
  manager
`.trim().split(/\s+/));

const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const BOILERPLATE_OPTION = /^(?:all|none) of the above[.!]?$/i;
const PLACEHOLDER = /\b(?:todo|tbd|fixme|lorem ipsum|placeholder)\b/i;
const MOJIBAKE = /\uFFFD|Ã[\u0080-\u00FF]|â€|Â[\u00A0-\u00BF]/;
const CONTROLS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/;

const REQUIRED_STRINGS = ['id', 'topic', 'style', 'stem', 'explanation', 'trap', 'hook', 'source'];

export function normalizeText(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function contentWords(value) {
  const seen = new Set();
  for (const word of normalizeText(value).split(' ')) {
    if (word.length > 3 && !STOP.has(word)) seen.add(word);
  }
  return [...seen];
}

export function stemSimilarity(left, right) {
  const a = contentWords(left);
  const b = contentWords(right);
  const bSet = new Set(b);
  let shared = 0;
  for (const word of a) if (bSet.has(word)) shared++;
  const union = a.length + b.length - shared;
  const minSize = Math.min(a.length, b.length);
  return {
    shared,
    jaccard: union ? shared / union : 0,
    containment: minSize ? shared / minSize : 0
  };
}

/**
 * Case, whitespace, and a trailing sentence period only.
 * Colons stay, so compressed IPv6 addresses do not collapse into each other.
 */
export function normalizeOption(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?]+$/g, '')
    .trim();
}

export function optionKey(question) {
  return (question.options || [])
    .map((option) => normalizeOption(option))
    .sort()
    .join('|');
}

/**
 * Near-duplicate, or null. Exact stem matches are reported separately.
 * Thresholds were tuned on the published banks: they catch rewritten clones
 * and repeated calculation skeletons, and they leave ordinary "BEST / FIRST"
 * items on different topics alone.
 */
export function nearDuplicate(left, right) {
  if (normalizeText(left.stem) === normalizeText(right.stem)) return null;
  const sim = stemSimilarity(left.stem, right.stem);
  if (sim.shared >= 6 && sim.jaccard >= 0.66) return { ...sim, how: 'stem' };
  if (sim.shared >= 8 && sim.containment >= 0.9) return { ...sim, how: 'stem' };
  if (optionKey(left) && optionKey(left) === optionKey(right) && sim.shared >= 6 && sim.jaccard >= 0.5) {
    return { ...sim, how: 'options' };
  }
  return null;
}

function finding(partial) {
  return {
    check: partial.check,
    file: partial.file,
    id: partial.id || '',
    exam: partial.exam || '',
    peerFile: partial.peerFile || '',
    peerId: partial.peerId || '',
    message: partial.message
  };
}

export function findingKey(item) {
  return [item.check, item.file, item.id, item.peerFile || '', item.peerId || ''].join('\t');
}

function encodingProblem(value) {
  const text = String(value ?? '');
  if (text.includes('\uFFFD')) return 'contains the Unicode replacement character U+FFFD';
  if (CONTROLS.test(text)) return 'contains a control character';
  if (MOJIBAKE.test(text)) return 'looks like mojibake (text decoded with the wrong encoding)';
  return '';
}

function checkEncoding(value, label, ctx) {
  const problem = encodingProblem(value);
  if (!problem) return [];
  return [finding({
    ...ctx,
    check: 'encoding',
    message: `${label} ${problem}`
  })];
}

export function checkQuestion(question, ctx) {
  const { file, exam } = ctx;
  const findings = [];
  const base = { file, exam: exam.id };
  if (!question || typeof question !== 'object' || Array.isArray(question)) {
    return [finding({ ...base, check: 'invalid-question', message: 'question must be a JSON object' })];
  }
  const id = typeof question.id === 'string' ? question.id : '';
  base.id = id;

  if (typeof question.id !== 'string') {
    findings.push(finding({ ...base, check: 'missing-field', message: 'id is missing' }));
  } else if (!question.id.trim()) {
    findings.push(finding({ ...base, check: 'empty-string', message: 'id is empty' }));
  } else if (!ID_RE.test(question.id)) {
    findings.push(finding({
      ...base,
      check: 'invalid-id',
      message: `id ${JSON.stringify(question.id)} must be lowercase letters, digits, and hyphens`
    }));
  }

  for (const field of REQUIRED_STRINGS) {
    if (field === 'id') continue;
    if (question[field] == null) {
      findings.push(finding({ ...base, check: 'missing-field', message: `${field} is missing` }));
    } else if (typeof question[field] !== 'string') {
      findings.push(finding({ ...base, check: 'invalid-type', message: `${field} must be a string` }));
    } else if (!question[field].trim()) {
      findings.push(finding({ ...base, check: 'empty-string', message: `${field} is empty` }));
    }
  }

  if (question.domain == null) {
    findings.push(finding({ ...base, check: 'missing-field', message: 'domain is missing' }));
  } else if (!Number.isInteger(question.domain)) {
    findings.push(finding({ ...base, check: 'invalid-type', message: 'domain must be an integer' }));
  } else if (!exam.domains.some((domain) => domain.id === question.domain)) {
    findings.push(finding({
      ...base,
      check: 'invalid-domain',
      message: `domain ${question.domain} is not in the ${exam.id} outline (${exam.domains.map((domain) => domain.id).join(', ')})`
    }));
  }

  if (typeof question.source === 'string' && question.source.trim() && !['original', 'generated'].includes(question.source)) {
    findings.push(finding({
      ...base,
      check: 'invalid-source',
      message: `source ${JSON.stringify(question.source)} must be "original" or "generated"`
    }));
  }

  if (question.tags == null) {
    findings.push(finding({ ...base, check: 'missing-field', message: 'tags is missing' }));
  } else if (!Array.isArray(question.tags) || question.tags.some((tag) => typeof tag !== 'string')) {
    findings.push(finding({ ...base, check: 'bad-tags', message: 'tags must be an array of strings' }));
  } else if (question.tags.length === 0 || question.tags.some((tag) => !tag.trim())) {
    findings.push(finding({ ...base, check: 'empty-string', message: 'tags must contain at least one non-empty string' }));
  }

  let options = [];
  if (question.options == null) {
    findings.push(finding({ ...base, check: 'missing-field', message: 'options is missing' }));
  } else if (!Array.isArray(question.options)) {
    findings.push(finding({ ...base, check: 'invalid-type', message: 'options must be an array' }));
  } else {
    options = question.options;
    if (options.length !== 4) {
      findings.push(finding({
        ...base,
        check: 'option-count',
        message: `expected 4 options, found ${options.length}`
      }));
    }
    options.forEach((option, index) => {
      const label = `option ${index + 1}`;
      if (typeof option !== 'string') {
        findings.push(finding({ ...base, check: 'invalid-type', message: `${label} must be a string` }));
      } else if (!option.trim()) {
        findings.push(finding({ ...base, check: 'empty-string', message: `${label} is empty` }));
      } else if (BOILERPLATE_OPTION.test(option.trim())) {
        findings.push(finding({
          ...base,
          check: 'boilerplate-option',
          message: `${label} is ${JSON.stringify(option.trim())}`
        }));
      }
    });
    const normalized = options
      .filter((option) => typeof option === 'string')
      .map((option) => normalizeOption(option))
      .filter(Boolean);
    if (new Set(normalized).size !== normalized.length) {
      findings.push(finding({ ...base, check: 'duplicate-option', message: 'two options are the same after normalizing case and punctuation' }));
    }
  }

  if (question.answer == null) {
    findings.push(finding({ ...base, check: 'missing-field', message: 'answer is missing' }));
  } else if (!Number.isInteger(question.answer)) {
    findings.push(finding({
      ...base,
      check: 'invalid-answer',
      message: `answer must be the 0-based index of the correct option, not ${JSON.stringify(question.answer)}`
    }));
  } else if (question.answer < 0 || question.answer >= options.length) {
    findings.push(finding({
      ...base,
      check: 'invalid-answer',
      message: `answer ${question.answer} is not among the ${options.length} options`
    }));
  }

  if (typeof question.stem === 'string' && question.stem.trim() && question.stem.trim().length < 20) {
    findings.push(finding({
      ...base,
      check: 'short-stem',
      message: `stem is only ${question.stem.trim().length} characters`
    }));
  }
  if (typeof question.explanation === 'string' && question.explanation.trim()) {
    const explanation = question.explanation.trim();
    if (explanation.length < 40) {
      findings.push(finding({
        ...base,
        check: 'short-explanation',
        message: `explanation is only ${explanation.length} characters`
      }));
    }
    const correct = Number.isInteger(question.answer) ? options[question.answer] : undefined;
    if (typeof correct === 'string' && correct.trim() && normalizeText(explanation) === normalizeText(correct)) {
      findings.push(finding({
        ...base,
        check: 'explanation-copies-answer',
        message: 'explanation repeats the correct option and does not add a reason'
      }));
    }
  }
  if (typeof question.trap === 'string' && question.trap.trim() && question.trap.trim().length < 8) {
    findings.push(finding({
      ...base,
      check: 'short-trap',
      message: `trap is only ${question.trap.trim().length} characters`
    }));
  }
  if (typeof question.hook === 'string' && question.hook.trim() && question.hook.trim().length < 8) {
    findings.push(finding({
      ...base,
      check: 'short-hook',
      message: `hook is only ${question.hook.trim().length} characters`
    }));
  }

  if (question.rationales == null) {
    findings.push(finding({ ...base, check: 'missing-field', message: 'rationales is missing' }));
  } else if (!Array.isArray(question.rationales) || question.rationales.length !== 4) {
    findings.push(finding({
      ...base,
      check: 'bad-rationales',
      message: 'rationales must be an array of 4 entries (a string or null)'
    }));
  } else {
    question.rationales.forEach((rationale, index) => {
      if (rationale == null) return;
      if (typeof rationale !== 'string') {
        findings.push(finding({ ...base, check: 'bad-rationales', message: `rationale ${index + 1} must be a string or null` }));
      } else if (!rationale.trim()) {
        findings.push(finding({ ...base, check: 'empty-string', message: `rationale ${index + 1} is empty` }));
      }
    });
  }

  const blob = [question.stem, question.explanation, question.trap, question.hook, ...(Array.isArray(question.options) ? question.options : [])]
    .filter((part) => typeof part === 'string')
    .join('\n');
  if (PLACEHOLDER.test(blob)) {
    findings.push(finding({
      ...base,
      check: 'placeholder',
      message: 'stem, options, or explanation still contains placeholder text (TODO, TBD, FIXME, lorem ipsum, or placeholder)'
    }));
  }

  for (const field of ['stem', 'explanation', 'trap', 'hook', 'topic', 'id']) {
    if (typeof question[field] === 'string') findings.push(...checkEncoding(question[field], field, base));
  }
  if (Array.isArray(question.options)) {
    question.options.forEach((option, index) => {
      if (typeof option === 'string') findings.push(...checkEncoding(option, `option ${index + 1}`, base));
    });
  }
  return findings;
}

function locate(question, file, exam) {
  return { question, file, exam: exam.id, id: question && question.id };
}

export function crossFindings(items) {
  const findings = [];
  const byId = new Map();
  items.forEach((item, index) => {
    if (!item.id) return;
    if (!byId.has(item.id)) byId.set(item.id, []);
    byId.get(item.id).push({ ...item, index });
  });
  for (const [id, locs] of byId) {
    const perFile = new Map();
    for (const loc of locs) perFile.set(loc.file, (perFile.get(loc.file) || 0) + 1);
    for (const [file, count] of perFile) {
      if (count < 2) continue;
      findings.push(finding({
        check: 'duplicate-id',
        file,
        id,
        exam: locs.find((loc) => loc.file === file).exam,
        peerId: String(count),
        message: `id ${id} appears ${count} times in ${file}`
      }));
    }
    for (let i = 0; i < locs.length; i++) {
      for (let j = i + 1; j < locs.length; j++) {
        if (locs[i].file === locs[j].file) continue;
        const [left, right] = [locs[i], locs[j]].sort((a, b) => `${a.file}\t${a.id}`.localeCompare(`${b.file}\t${b.id}`));
        findings.push(finding({
          check: 'duplicate-id',
          file: left.file,
          id: left.id,
          exam: left.exam,
          peerFile: right.file,
          peerId: right.id,
          message: `id ${id} is also used in ${right.file}`
        }));
      }
    }
  }

  const stems = new Map();
  for (const item of items) {
    if (!item.question || typeof item.question.stem !== 'string') continue;
    const key = normalizeText(item.question.stem);
    if (!key) continue;
    if (!stems.has(key)) stems.set(key, []);
    stems.get(key).push(item);
  }
  const exactPairs = new Set();
  for (const group of stems.values()) {
    if (group.length < 2) continue;
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const [left, right] = orderPair(group[i], group[j]);
        const key = `${left.file}\t${left.id}\t${right.file}\t${right.id}`;
        exactPairs.add(key);
        findings.push(finding({
          check: 'exact-duplicate',
          file: left.file,
          id: left.id,
          exam: left.exam,
          peerFile: right.file,
          peerId: right.id,
          message: `same stem as ${right.file} ${right.id}`
        }));
      }
    }
  }

  const postings = new Map();
  items.forEach((item, index) => {
    if (!item.question || typeof item.question.stem !== 'string') return;
    for (const word of contentWords(item.question.stem)) {
      if (!postings.has(word)) postings.set(word, []);
      postings.get(word).push(index);
    }
  });
  const seen = new Set();
  for (let i = 0; i < items.length; i++) {
    const left = items[i];
    if (!left.question || typeof left.question.stem !== 'string') continue;
    const scores = new Map();
    for (const word of contentWords(left.question.stem)) {
      for (const j of postings.get(word) || []) {
        if (j > i) scores.set(j, (scores.get(j) || 0) + 1);
      }
    }
    for (const [j, shared] of scores) {
      if (shared < 6) continue;
      const right = items[j];
      const [a, b] = orderPair(left, right);
      const pairKey = `${a.file}\t${a.id}\t${b.file}\t${b.id}`;
      if (seen.has(pairKey) || exactPairs.has(pairKey)) continue;
      const match = nearDuplicate(left.question, right.question);
      if (!match) continue;
      seen.add(pairKey);
      const where = a.exam === b.exam ? 'in the same exam' : 'across exams';
      const detail = match.how === 'options'
        ? `same options and a similar stem (${where}; Jaccard ${match.jaccard.toFixed(2)}, ${match.shared} shared words)`
        : `similar stem ${where} (Jaccard ${match.jaccard.toFixed(2)}, ${match.shared} shared words)`;
      findings.push(finding({
        check: 'near-duplicate',
        file: a.file,
        id: a.id,
        exam: a.exam,
        peerFile: b.file,
        peerId: b.id,
        message: `${detail}: ${b.file} ${b.id}`
      }));
    }
  }
  return findings;
}

function orderPair(left, right) {
  return `${left.file}\t${left.id}` <= `${right.file}\t${right.id}` ? [left, right] : [right, left];
}

export function decodeBank(buffer, file) {
  if (buffer.length >= 2 && buffer[0] === 0xFF && buffer[1] === 0xFE) {
    return { error: finding({ check: 'encoding', file, message: 'file is UTF-16, not UTF-8' }) };
  }
  if (buffer.length >= 3 && buffer[0] === 0xEF && buffer[1] === 0xBB && buffer[2] === 0xBF) {
    return { error: finding({ check: 'encoding', file, message: 'file starts with a UTF-8 BOM' }) };
  }
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    return { text };
  } catch {
    return { error: finding({ check: 'encoding', file, message: 'file is not valid UTF-8' }) };
  }
}

export function checkBankValue(bank, exam, file) {
  const findings = [];
  if (!bank || typeof bank !== 'object' || Array.isArray(bank)) {
    return [finding({ check: 'invalid-bank', file, exam: exam.id, message: 'bank file must be a JSON object with a questions array' })];
  }
  if (typeof bank.name !== 'string' || !bank.name.trim()) {
    findings.push(finding({ check: 'invalid-bank', file, exam: exam.id, message: 'bank name is missing or empty' }));
  }
  if (typeof bank.disclaimer !== 'string' || !bank.disclaimer.trim()) {
    findings.push(finding({ check: 'invalid-bank', file, exam: exam.id, message: 'bank disclaimer is missing or empty' }));
  }
  if (!Array.isArray(bank.questions)) {
    findings.push(finding({ check: 'invalid-bank', file, exam: exam.id, message: 'questions must be an array' }));
    return findings;
  }
  const items = [];
  bank.questions.forEach((question) => {
    findings.push(...checkQuestion(question, { file, exam }));
    if (question && typeof question === 'object' && !Array.isArray(question)) items.push(locate(question, file, exam));
  });
  return { findings, items };
}

export function unregisteredBankFiles(root, exams = EXAMS) {
  const dir = path.join(root, 'data', 'exams');
  if (!fs.existsSync(dir)) return [];
  const known = new Set(exams.map((exam) => path.normalize(exam.data)));
  known.add(path.normalize('data/exams/counts.json'));
  const findings = [];
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.json')) continue;
    const file = path.normalize(path.join('data', 'exams', name));
    if (!known.has(file)) {
      findings.push(finding({
        check: 'unregistered-bank',
        file: file.split(path.sep).join('/'),
        message: 'JSON file under data/exams is not counts.json and is not an exam in js/domains.js'
      }));
    }
  }
  return findings;
}

export function checkRepository(root, exams = EXAMS) {
  const findings = [...unregisteredBankFiles(root, exams)];
  const items = [];
  let questions = 0;
  for (const exam of exams) {
    const file = exam.data.split(path.sep).join('/');
    const absolute = path.join(root, exam.data);
    if (!fs.existsSync(absolute)) {
      findings.push(finding({ check: 'invalid-bank', file, exam: exam.id, message: 'bank file does not exist' }));
      continue;
    }
    const decoded = decodeBank(fs.readFileSync(absolute), file);
    if (decoded.error) {
      findings.push(decoded.error);
      continue;
    }
    let bank;
    try {
      bank = JSON.parse(decoded.text);
    } catch (error) {
      findings.push(finding({
        check: 'invalid-json',
        file,
        exam: exam.id,
        message: `JSON parse failed: ${error.message}`
      }));
      continue;
    }
    const result = checkBankValue(bank, exam, file);
    findings.push(...result.findings);
    items.push(...result.items);
    questions += result.items.length;
  }
  findings.push(...crossFindings(items));
  findings.sort(compareFindings);
  return { findings, questions, exams: exams.length };
}

function compareFindings(a, b) {
  return findingKey(a).localeCompare(findingKey(b)) || a.message.localeCompare(b.message);
}

export function loadBaseline(root) {
  const file = path.join(root, BASELINE_PATH);
  if (!fs.existsSync(file)) return { version: 1, entries: [], missing: true };
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!parsed || !Array.isArray(parsed.entries)) throw new Error(`${BASELINE_PATH} must contain an entries array`);
  return parsed;
}

export function applyBaseline(findings, baseline) {
  const allowed = new Set((baseline.entries || []).map(findingKey));
  const used = new Set();
  const fresh = [];
  for (const item of findings) {
    const key = findingKey(item);
    if (allowed.has(key)) used.add(key);
    else fresh.push(item);
  }
  const unused = (baseline.entries || []).filter((entry) => !used.has(findingKey(entry)));
  return { fresh, unused };
}

export function summarize(findings) {
  const byCheck = new Map();
  for (const item of findings) {
    if (!byCheck.has(item.check)) byCheck.set(item.check, { findings: 0, questions: new Set() });
    const row = byCheck.get(item.check);
    row.findings += 1;
    if (item.id) row.questions.add(`${item.file}\t${item.id}`);
    if (item.peerId && item.check !== 'duplicate-id') row.questions.add(`${item.peerFile}\t${item.peerId}`);
  }
  return [...byCheck.entries()]
    .map(([check, row]) => ({ check, findings: row.findings, questions: row.questions.size }))
    .sort((a, b) => a.check.localeCompare(b.check));
}

export function formatReport({ questions, exams, findings, fresh, unused, baselined }) {
  const lines = [];
  lines.push(`Checked ${questions} questions across ${exams} exams.`);
  const legacy = findings.length - fresh.length;
  lines.push(`Findings: ${findings.length} (${legacy} legacy, ${fresh.length} new).`);
  if (baselined) {
    lines.push('Legacy questions by check (baselined, not failing this run):');
    const freshKeys = new Set(fresh.map(findingKey));
    const legacyFindings = findings.filter((item) => !freshKeys.has(findingKey(item)));
    const rows = summarize(legacyFindings);
    if (rows.length === 0) lines.push('  none');
    for (const row of rows) {
      const questionsLabel = row.questions === 1 ? '1 question' : `${row.questions} questions`;
      const findingsLabel = row.findings === 1 ? '1 finding' : `${row.findings} findings`;
      lines.push(`  ${row.check}: ${questionsLabel}, ${findingsLabel}`);
    }
  }
  if (unused.length) {
    lines.push(`Baseline entries that no longer match a finding: ${unused.length}. Run --update-baseline after reviewing them.`);
  }
  if (fresh.length === 0) {
    lines.push('New findings: 0');
    lines.push('Result: pass');
    return lines.join('\n');
  }
  lines.push(`New findings: ${fresh.length}`);
  for (const item of fresh) {
    const where = `${item.file}${item.id ? ' ' + item.id : ''}`;
    lines.push(`FAIL ${where} ${item.check}: ${item.message}`);
  }
  lines.push('Result: fail');
  return lines.join('\n');
}

export function baselineDocument(findings, previous = null) {
  const reasons = new Map();
  for (const entry of previous?.entries || []) {
    if (typeof entry.reason === 'string' && entry.reason.trim()) reasons.set(findingKey(entry), entry.reason);
  }
  const entries = findings.map((item) => {
    const entry = { check: item.check, file: item.file, id: item.id };
    if (item.peerFile) entry.peerFile = item.peerFile;
    if (item.peerId) entry.peerId = item.peerId;
    const reason = reasons.get(findingKey(entry));
    if (reason) entry.reason = reason;
    return entry;
  });
  entries.sort((a, b) => findingKey(a).localeCompare(findingKey(b)));
  return {
    version: 1,
    description: 'Known failures in the published banks. The checker ignores a finding only when check, file, id, peerFile, and peerId all match an entry. A reason, when present, says why that pair was kept. Do not add an entry by hand to hide a new question. Refresh with: node scripts/check-questions.mjs --update-baseline',
    entries
  };
}
