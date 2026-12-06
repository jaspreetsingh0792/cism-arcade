import { domainFromInput } from './domains.js';

const MAX_QUESTIONS = 2000;

function clean(value) {
  return String(value ?? '').replace(/\r/g, '').trim();
}

export function parseCsvTable(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let i = 0;
  let quoted = false;
  const src = String(text).replace(/^\uFEFF/, '');
  while (i < src.length) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        quoted = false;
        i += 1;
        continue;
      }
      cell += ch;
      i += 1;
      continue;
    }
    if (ch === '"') {
      quoted = true;
      i += 1;
      continue;
    }
    if (ch === ',') {
      row.push(cell);
      cell = '';
      i += 1;
      continue;
    }
    if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
      row.push(cell);
      cell = '';
      if (row.some((value) => value.trim() !== '')) rows.push(row);
      row = [];
      i += 1;
      continue;
    }
    cell += ch;
    i += 1;
  }
  if (cell.length || row.length) {
    row.push(cell);
    if (row.some((value) => value.trim() !== '')) rows.push(row);
  }
  return rows;
}

function headerKey(value) {
  return clean(value).toLowerCase().replace(/[\s-]+/g, '_');
}

function splitTags(value) {
  return clean(value)
    .split(/[|;]/)
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function resolveAnswer(raw, options, { csv = false } = {}) {
  const text = clean(raw);
  if (!text) return { error: 'answer is empty' };
  const letter = text.toUpperCase();
  if (/^[ABCD]$/.test(letter)) return { index: letter.charCodeAt(0) - 65 };
  if (csv && /^[1-4]$/.test(text)) return { index: Number(text) - 1 };
  if (!csv && /^[0-3]$/.test(text)) return { index: Number(text) };
  const found = options.findIndex((option) => option === text);
  if (found >= 0) return { index: found };
  return { error: `answer "${text}" is not A–D${csv ? ', 1–4,' : ', a 0–3 index,'} or the exact option text` };
}

function buildQuestion(fields, rowNumber, { csv = false } = {}) {
  const stem = clean(fields.stem || fields.question || fields.q);
  const options = [
    clean(fields.option_a ?? fields.a),
    clean(fields.option_b ?? fields.b),
    clean(fields.option_c ?? fields.c),
    clean(fields.option_d ?? fields.d)
  ];
  if (Array.isArray(fields.options)) {
    for (let i = 0; i < 4; i++) options[i] = clean(fields.options[i]);
  } else if (fields.options && typeof fields.options === 'object') {
    const bag = fields.options;
    options[0] = clean(bag.A ?? bag.a ?? options[0]);
    options[1] = clean(bag.B ?? bag.b ?? options[1]);
    options[2] = clean(bag.C ?? bag.c ?? options[2]);
    options[3] = clean(bag.D ?? bag.d ?? options[3]);
  }
  const errors = [];
  if (!stem) errors.push('stem is empty');
  options.forEach((option, index) => {
    if (!option) errors.push(`option ${'ABCD'[index]} is empty`);
  });
  if (new Set(options.filter(Boolean)).size !== options.filter(Boolean).length) {
    errors.push('options must be distinct');
  }
  const resolved = resolveAnswer(fields.answer ?? fields.correct ?? '', options, { csv });
  if (resolved.error) errors.push(resolved.error);
  if (errors.length) return { error: `Row ${rowNumber}: ${errors.join('; ')}` };

  const rationalesRaw = Array.isArray(fields.rationales) ? fields.rationales : [
    fields.rationale_a, fields.rationale_b, fields.rationale_c, fields.rationale_d
  ];
  const rationales = [0, 1, 2, 3].map((i) => {
    const value = clean(rationalesRaw?.[i]);
    return value || null;
  });
  const tags = Array.isArray(fields.tags) ? fields.tags.map((tag) => clean(tag)).filter(Boolean) : splitTags(fields.tags);
  const topic = clean(fields.topic) || tags[0] || null;
  if (topic && !tags.includes(topic)) tags.unshift(topic);
  const domain = domainFromInput(fields.domain);

  return {
    question: {
      id: clean(fields.id) || `q-${String(rowNumber).padStart(3, '0')}`,
      domain,
      topic,
      tags,
      style: clean(fields.style) || null,
      stem,
      options,
      answer: resolved.index,
      explanation: clean(fields.explanation || fields.explain) || '',
      rationales,
      trap: clean(fields.trap) || '',
      hook: clean(fields.hook || fields.memory_hook) || '',
      source: clean(fields.source) || 'imported'
    }
  };
}

export function parseBankCsv(text, name) {
  const table = parseCsvTable(text);
  if (!table.length) return { name: name || 'Imported bank', questions: [], errors: ['The CSV has no rows.'] };
  const headers = table[0].map(headerKey);
  const required = ['stem', 'option_a', 'option_b', 'option_c', 'option_d', 'answer'];
  const missing = required.filter((key) => !headers.includes(key) && !(key === 'stem' && headers.includes('question')));
  if (missing.length) {
    return { name: name || 'Imported bank', questions: [], errors: [`Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}`] };
  }
  const questions = [];
  const errors = [];
  const seen = new Set();
  for (let r = 1; r < table.length; r++) {
    const fields = {};
    headers.forEach((key, index) => { fields[key] = table[r][index] ?? ''; });
    if (required.every((key) => !clean(fields[key])) && !clean(fields.question)) continue;
    const built = buildQuestion(fields, r + 1, { csv: true });
    if (built.error) {
      errors.push(built.error);
      continue;
    }
    if (seen.has(built.question.id)) errors.push(`Row ${r + 1}: duplicate id "${built.question.id}"`);
    seen.add(built.question.id);
    questions.push(built.question);
  }
  if (questions.length > MAX_QUESTIONS) {
    return { name: name || 'Imported bank', questions: [], errors: [`A bank can hold up to ${MAX_QUESTIONS} questions.`] };
  }
  return { name: name || 'Imported bank', questions, errors };
}

export function parseBankJson(text, fallbackName) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { name: fallbackName || 'Imported bank', questions: [], errors: ['That file is not valid JSON.'] };
  }
  const name = clean(data?.name) || fallbackName || 'Imported bank';
  const list = Array.isArray(data) ? data : data?.questions;
  if (!Array.isArray(list)) {
    return { name, questions: [], errors: ['JSON must be an array of questions or an object with a questions array.'] };
  }
  const questions = [];
  const errors = [];
  const seen = new Set();
  list.forEach((item, index) => {
    if (!item || typeof item !== 'object') {
      errors.push(`Row ${index + 1}: question must be an object`);
      return;
    }
    const fields = { ...item };
    if (Array.isArray(item.options)) fields.options = item.options;
    const built = buildQuestion(fields, index + 1, { csv: false });
    if (built.error) {
      errors.push(built.error);
      return;
    }
    if (seen.has(built.question.id)) errors.push(`Row ${index + 1}: duplicate id "${built.question.id}"`);
    seen.add(built.question.id);
    questions.push(built.question);
  });
  if (questions.length > MAX_QUESTIONS) {
    return { name, questions: [], errors: [`A bank can hold up to ${MAX_QUESTIONS} questions.`] };
  }
  return { name, questions, errors };
}

export function parseBankFile(filename, text) {
  const lower = filename.toLowerCase();
  const base = filename.replace(/\.[^.]+$/, '');
  if (lower.endsWith('.csv')) return parseBankCsv(text, base);
  if (lower.endsWith('.json')) return parseBankJson(text, base);
  return { name: base, questions: [], errors: ['Import a .csv or .json file.'] };
}
