/**
 * Exam registry. Each exam carries its outline (domains and weights, which sum to 1),
 * its format, and the wording its disclaimer needs.
 *
 * DOMAINS, EXAM, EXAM_QUESTIONS, EXAM_MINUTES and SEC_PER_QUESTION are live bindings:
 * app.js calls setExam() once at boot, and every module that imports them sees that exam.
 * They default to CISM, so tests and the daily pages behave as before.
 */
const PALETTE = [
  ['#A78BFA', '#6D28D9'],
  ['#FBBF24', '#B45309'],
  ['#2DD4BF', '#0F766E'],
  ['#FB7185', '#E11D48'],
  ['#7DD3FC', '#0369A1'],
  ['#A3E635', '#4D7C0F'],
  ['#FDBA74', '#C2410C'],
  ['#F0ABFC', '#A21CAF']
];

function outline(rows) {
  return rows.map(([name, short, weight], index) => ({
    id: index + 1,
    name,
    short,
    weight,
    color: PALETTE[index][0],
    deep: PALETTE[index][1]
  }));
}

export const EXAMS = [
  {
    id: 'cism',
    name: 'CISM',
    title: 'Certified Information Security Manager',
    org: 'ISACA',
    mark: 'CISM® is an ISACA trademark.',
    scale: 'the 200–800 exam scale',
    scoreLine: 'ISACA reports the real exam on a 200–800 scale; nothing here forecasts it.',
    outlineNote: 'Outline effective 3 Nov 2026',
    format: '150 questions in 240 minutes',
    mockNote: '',
    questions: 150,
    minutes: 240,
    data: 'data/questions.json',
    publicBank: 'public',
    avoid: 'ISACA QAE items, Review Manual text, course banks, or exam dumps',
    match: [[/govern/, 1], [/risk/, 2], [/program|develop/, 3], [/incident/, 4]],
    domains: outline([
      ['Information Security Governance', 'Governance', 0.18],
      ['Information Security Risk Management', 'Risk', 0.20],
      ['Information Security Program', 'Program', 0.33],
      ['Incident Management', 'Incident', 0.29]
    ])
  },
  {
    id: 'cisa',
    name: 'CISA',
    title: 'Certified Information Systems Auditor',
    org: 'ISACA',
    mark: 'CISA® is an ISACA trademark.',
    scale: 'the 200–800 exam scale',
    scoreLine: 'ISACA reports the real exam on a 200–800 scale; nothing here forecasts it.',
    outlineNote: 'Outline effective 1 Aug 2024',
    format: '150 questions in 240 minutes',
    mockNote: '',
    questions: 150,
    minutes: 240,
    data: 'data/exams/cisa.json',
    publicBank: 'cisa-public',
    avoid: 'ISACA QAE items, Review Manual text, course banks, or exam dumps',
    match: [[/audit/, 1], [/govern|management of it/, 2], [/acqui|develop|implement/, 3], [/operation|resilien/, 4], [/protect|asset/, 5]],
    domains: outline([
      ['Information System Auditing Process', 'Auditing', 0.18],
      ['Governance and Management of IT', 'IT governance', 0.18],
      ['Information Systems Acquisition, Development and Implementation', 'Acquisition', 0.12],
      ['Information Systems Operations and Business Resilience', 'Operations', 0.26],
      ['Protection of Information Assets', 'Protection', 0.26]
    ])
  },
  {
    id: 'cissp',
    name: 'CISSP',
    title: 'Certified Information Systems Security Professional',
    org: 'ISC2',
    mark: 'CISSP® is a registered mark of ISC2, Inc.',
    scale: 'the 1000-point exam scale',
    scoreLine: 'ISC2 reports the real exam on a 1000-point scale with 700 to pass; nothing here forecasts it.',
    outlineNote: 'Outline effective 15 Apr 2024; a new one starts 15 Apr 2027',
    format: 'an adaptive exam of 100–150 questions in 3 hours',
    mockNote: 'Mocks here are fixed-length at 1.2 minutes a question; the real exam adapts and can end at 100.',
    questions: 150,
    minutes: 180,
    data: 'data/exams/cissp.json',
    publicBank: 'cissp-public',
    avoid: 'ISC2 official practice tests, official study guide text, course banks, or exam dumps',
    match: [[/identity|access/, 5], [/software|develop/, 8], [/assess|testing/, 6], [/operation/, 7], [/network|communication/, 4], [/architect|engineer/, 3], [/asset/, 2], [/risk|govern/, 1]],
    domains: outline([
      ['Security and Risk Management', 'Risk', 0.16],
      ['Asset Security', 'Assets', 0.10],
      ['Security Architecture and Engineering', 'Architecture', 0.13],
      ['Communication and Network Security', 'Network', 0.13],
      ['Identity and Access Management', 'IAM', 0.13],
      ['Security Assessment and Testing', 'Testing', 0.12],
      ['Security Operations', 'Operations', 0.13],
      ['Software Development Security', 'Software', 0.10]
    ])
  }
];

export let EXAM = EXAMS[0];
export let DOMAINS = EXAM.domains;
export let EXAM_QUESTIONS = EXAM.questions;
export let EXAM_MINUTES = EXAM.minutes;
export let SEC_PER_QUESTION = (EXAM_MINUTES * 60) / EXAM_QUESTIONS;

export function examById(id) {
  return EXAMS.find((exam) => exam.id === String(id || '').toLowerCase()) || null;
}

/** Make an exam the active one. Unknown ids fall back to CISM. Returns the exam. */
export function setExam(id) {
  EXAM = examById(id) || EXAMS[0];
  DOMAINS = EXAM.domains;
  EXAM_QUESTIONS = EXAM.questions;
  EXAM_MINUTES = EXAM.minutes;
  SEC_PER_QUESTION = (EXAM_MINUTES * 60) / EXAM_QUESTIONS;
  return EXAM;
}

/** Records saved before exams existed belong to CISM. */
export function examOf(record) {
  return (record && record.exam) || 'cism';
}

export function domainById(id) {
  return DOMAINS.find((d) => d.id === Number(id)) || null;
}

export function domainFromInput(value) {
  if (value == null || value === '') return null;
  const text = String(value).trim().toLowerCase();
  if (!text) return null;
  const n = Number(text);
  if (n >= 1 && n <= DOMAINS.length && String(n) === text) return n;
  for (const [pattern, id] of EXAM.match) {
    if (pattern.test(text)) return id;
  }
  return null;
}

/**
 * How many items of a mock should come from each domain.
 * Largest fractional remainder wins; ties go to the heavier domain
 * so a 150-question CISM set lands on 27 / 30 / 50 / 43.
 */
export function domainQuotas(total) {
  const rows = DOMAINS.map((d) => ({
    id: d.id,
    exact: d.weight * total,
    n: Math.floor(d.weight * total)
  }));
  let leftover = total - rows.reduce((sum, row) => sum + row.n, 0);
  const order = rows
    .map((row, index) => ({ index, frac: row.exact - row.n, exact: row.exact }))
    .sort((a, b) => b.frac - a.frac || b.exact - a.exact);
  for (let i = 0; i < leftover; i++) rows[order[i].index].n += 1;
  return rows.map(({ id, n }) => ({ id, n }));
}
