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


function isaca(id, name, title, outlineNote, questions, minutes, rows, match, extra = {}) {
  return {
    id, name, title, org: 'ISACA',
    mark: `${name}® is an ISACA trademark.`,
    scale: 'the 200–800 exam scale',
    scoreLine: 'ISACA reports the real exam on a 200–800 scale; nothing here forecasts it.',
    outlineNote,
    format: `${questions} questions in ${minutes} minutes`,
    mockNote: '',
    questions, minutes,
    data: `data/exams/${id}.json`,
    publicBank: `${id}-public`,
    avoid: 'ISACA QAE items, Review Manual text, course banks, or exam dumps',
    match,
    domains: outline(rows),
    ...extra
  };
}

function isc2(id, name, title, outlineNote, questions, minutes, format, rows, match, extra = {}) {
  return {
    id, name, title, org: 'ISC2',
    mark: `${name}® is a registered mark of ISC2, Inc.`,
    scale: 'the 1000-point exam scale',
    scoreLine: 'ISC2 reports the real exam on a 1000-point scale with 700 to pass; nothing here forecasts it.',
    outlineNote, format,
    mockNote: '',
    questions, minutes,
    data: `data/exams/${id}.json`,
    publicBank: `${id}-public`,
    avoid: 'ISC2 official practice tests, official study guide text, course banks, or exam dumps',
    match,
    domains: outline(rows),
    ...extra
  };
}

function comptia(id, name, title, outlineNote, questions, minutes, rows, match, extra = {}) {
  return {
    id, name, title, org: 'CompTIA',
    mark: `${name} is a trademark of CompTIA, Inc.`,
    scale: 'the 100–900 exam scale',
    scoreLine: 'CompTIA reports the real exam on a 100–900 scale with 750 to pass; nothing here forecasts it.',
    outlineNote,
    format: `up to ${questions} questions in ${minutes} minutes`,
    mockNote: 'Mocks here are multiple-choice only; the real exam adds performance-based questions.',
    questions, minutes,
    data: `data/exams/${id}.json`,
    publicBank: `${id}-public`,
    avoid: 'CompTIA official practice tests, CertMaster content, course banks, or exam dumps',
    match,
    domains: outline(rows),
    ...extra
  };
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
  ,
  // ---- added: every security certification from ISACA, ISC2 and CompTIA ----
  isaca('crisc', 'CRISC', 'Certified in Risk and Information Systems Control', 'Outline updated 2025', 150, 240, [
    ['Governance', 'Governance', 0.26],
    ['IT Risk Assessment', 'Assessment', 0.22],
    ['Risk Response and Reporting', 'Response', 0.32],
    ['Information Technology and Security', 'Tech & security', 0.20]
  ], [[/govern/, 1], [/assess/, 2], [/respon|report/, 3], [/technolog|security/, 4]]),
  isaca('cgeit', 'CGEIT', 'Certified in the Governance of Enterprise IT', 'Current outline', 150, 240, [
    ['Governance of Enterprise IT', 'Governance', 0.40],
    ['IT Resources', 'Resources', 0.15],
    ['Benefits Realization', 'Benefits', 0.26],
    ['Risk Optimization', 'Risk', 0.19]
  ], [[/govern/, 1], [/resource/, 2], [/benefit/, 3], [/risk/, 4]]),
  isaca('cdpse', 'CDPSE', 'Certified Data Privacy Solutions Engineer', 'Outline effective 2 Jun 2025', 120, 210, [
    ['Privacy Governance', 'Governance', 0.20],
    ['Privacy Risk Management and Compliance', 'Risk & compliance', 0.18],
    ['Data Life Cycle Management', 'Data life cycle', 0.23],
    ['Privacy Engineering', 'Engineering', 0.39]
  ], [[/govern/, 1], [/risk|complian/, 2], [/life ?cycle|data/, 3], [/engineer/, 4]]),
  isaca('ccoa', 'CCOA', 'Certified Cybersecurity Operations Analyst', 'Current outline', 115, 184, [
    ['Technology Essentials', 'Technology', 0.25],
    ['Cybersecurity Principles and Risks', 'Principles', 0.20],
    ['Adversarial Tactics, Techniques, and Procedures', 'Adversary TTPs', 0.10],
    ['Incident Detection and Response', 'Detection & response', 0.34],
    ['Securing Assets', 'Assets', 0.11]
  ], [[/technolog/, 1], [/principle|risk/, 2], [/advers|tactic/, 3], [/incident|detect/, 4], [/asset/, 5]],
  { format: '115 multiple-choice and 25 performance-based questions', mockNote: 'Mocks here are multiple-choice only, timed at 1.6 minutes a question.' }),
  isaca('aaism', 'AAISM', 'Advanced in AI Security Management', 'A new outline starts 18 May 2027', 90, 150, [
    ['AI Governance and Program Management', 'Governance', 0.31],
    ['AI Risk Management', 'Risk', 0.31],
    ['AI Technologies and Controls', 'Tech & controls', 0.38]
  ], [[/govern|program/, 1], [/risk/, 2], [/technolog|control/, 3]]),
  isaca('aaia', 'AAIA', 'Advanced in AI Audit', 'Current outline', 90, 150, [
    ['AI Governance and Risk', 'Governance', 0.33],
    ['AI Operations', 'Operations', 0.46],
    ['AI Auditing Tools and Techniques', 'Audit tools', 0.21]
  ], [[/govern|risk/, 1], [/operation/, 2], [/audit|tool/, 3]]),
  // ISC2 rounds three weights to tenths (99.9% total). Normalise for mock allocation.
  isc2('cc', 'CC', 'Certified in Cybersecurity', 'Outline effective 1 Sep 2026', 100, 120, 'an adaptive exam of 100–125 questions in 2 hours', [
    ['Security Principles', 'Principles', 0.24 / 0.999],
    ['Security Governance', 'Governance', 0.173 / 0.999],
    ['Identity and Access Management Concepts', 'IAM', 0.20 / 0.999],
    ['Networking and Cloud Security Concepts', 'Network & cloud', 0.213 / 0.999],
    ['Security Operations and Incident Response', 'Operations', 0.173 / 0.999]
  ], [[/identity|access/, 3], [/network|cloud/, 4], [/operation|incident/, 5], [/govern/, 2], [/principle/, 1]], { passTier: 'entry' }),
  isc2('sscp', 'SSCP', 'Systems Security Certified Practitioner', 'Outline effective 1 Oct 2025', 100, 120, 'an adaptive exam of 100–125 questions in 2 hours', [
    ['Security Concepts and Practices', 'Concepts', 0.16],
    ['Access Controls', 'Access', 0.15],
    ['Risk Identification, Monitoring and Analysis', 'Risk', 0.15],
    ['Incident Response and Recovery', 'Incident', 0.14],
    ['Cryptography', 'Crypto', 0.09],
    ['Network and Communications Security', 'Network', 0.16],
    ['Systems and Application Security', 'Systems', 0.15]
  ], [[/access/, 2], [/risk|monitor/, 3], [/incident|recover/, 4], [/crypt/, 5], [/network|communication/, 6], [/system|application/, 7], [/concept|practice/, 1]], { passTier: 'entry' }),
  isc2('ccsp', 'CCSP', 'Certified Cloud Security Professional', 'Outline effective 1 Aug 2026', 150, 180, 'an adaptive exam of 100–150 questions in 3 hours', [
    ['Cloud Concepts, Architecture and Design', 'Concepts', 0.17],
    ['Cloud Data Security', 'Data', 0.20],
    ['Cloud Platform and Infrastructure Security', 'Platform', 0.17],
    ['Cloud Application Security', 'Applications', 0.16],
    ['Cloud Security Operations', 'Operations', 0.17],
    ['Legal, Risk and Compliance', 'Legal & risk', 0.13]
  ], [[/data/, 2], [/platform|infrastructure/, 3], [/application/, 4], [/operation/, 5], [/legal|risk|complian/, 6], [/concept|architect|design/, 1]],
  { mockNote: 'Mocks here are fixed-length at 1.2 minutes a question; the real exam adapts and can end at 100.' }),
  isc2('csslp', 'CSSLP', 'Certified Secure Software Lifecycle Professional', 'Outline effective 15 Sep 2023', 125, 180, '125 questions in 3 hours', [
    ['Secure Software Concepts', 'Concepts', 0.12],
    ['Secure Software Lifecycle Management', 'Lifecycle', 0.11],
    ['Secure Software Requirements', 'Requirements', 0.13],
    ['Secure Software Architecture and Design', 'Design', 0.15],
    ['Secure Software Implementation', 'Implementation', 0.14],
    ['Secure Software Testing', 'Testing', 0.14],
    ['Secure Software Deployment, Operations, Maintenance', 'Deployment', 0.11],
    ['Secure Software Supply Chain', 'Supply chain', 0.10]
  ], [[/supply/, 8], [/deploy|operation|mainten/, 7], [/test/, 6], [/implement/, 5], [/architect|design/, 4], [/requirement/, 3], [/lifecycle/, 2], [/concept/, 1]]),
  isc2('cgrc', 'CGRC', 'Certified in Governance, Risk and Compliance', 'Outline effective 15 Jun 2024', 125, 180, '125 questions in 3 hours', [
    ['Security and Privacy Governance, Risk Management, and Compliance Program', 'GRC program', 0.16],
    ['Scope of the System', 'Scope', 0.10],
    ['Selection and Approval of Framework, Security, and Privacy Controls', 'Selection', 0.14],
    ['Implementation of Security and Privacy Controls', 'Implementation', 0.17],
    ['Assessment/Audit of Security and Privacy Controls', 'Assessment', 0.16],
    ['System Compliance', 'Compliance', 0.14],
    ['Compliance Maintenance', 'Maintenance', 0.13]
  ], [[/scope/, 2], [/select|approv/, 3], [/implement/, 4], [/assess|audit/, 5], [/maint/, 7], [/system compliance/, 6], [/govern|program/, 1]]),
  isc2('issap', 'ISSAP', 'Information Systems Security Architecture Professional', 'Outline effective 1 Aug 2025', 125, 180, '125 questions in 3 hours', [
    ['Governance, Risk, and Compliance', 'GRC', 0.21],
    ['Security Architecture Modeling', 'Modeling', 0.22],
    ['Infrastructure and System Security', 'Infrastructure', 0.32],
    ['Identity and Access Management Architecture', 'IAM', 0.25]
  ], [[/identity|access/, 4], [/infrastructure|system/, 3], [/model/, 2], [/govern|risk|complian/, 1]]),
  isc2('issep', 'ISSEP', 'Information Systems Security Engineering Professional', 'Outline effective 1 Aug 2025', 125, 180, '125 questions in 3 hours', [
    ['Systems Security Engineering Foundations', 'Foundations', 0.24],
    ['Risk Management', 'Risk', 0.20],
    ['Security Planning and Engineering', 'Planning', 0.22],
    ['Systems Security Implementation, Verification, and Validation', 'Verification', 0.20],
    ['Secure Operations, Change Management and Disposal', 'Operations', 0.14]
  ], [[/risk/, 2], [/planning/, 3], [/implement|verif|valid/, 4], [/operation|change|dispos/, 5], [/foundation/, 1]]),
  isc2('issmp', 'ISSMP', 'Information Systems Security Management Professional', 'Outline effective 1 Aug 2025', 125, 180, '125 questions in 3 hours', [
    ['Leadership and Organizational Management', 'Leadership', 0.21],
    ['Systems Lifecycle Management', 'Lifecycle', 0.15],
    ['Risk Management', 'Risk', 0.20],
    ['Security Operations', 'Operations', 0.18],
    ['Contingency Management', 'Contingency', 0.12],
    ['Law, Ethics, and Security Compliance Management', 'Law & ethics', 0.14]
  ], [[/lifecycle/, 2], [/risk/, 3], [/operation/, 4], [/contingen/, 5], [/law|ethic|complian/, 6], [/leader|organi/, 1]]),
  comptia('secplus', 'Security+', 'CompTIA Security+ (SY0-801)', 'Exam SY0-801, launched 17 Nov 2026', 90, 90, [
    ['General Security Concepts', 'Concepts', 0.16],
    ['Threats, Vulnerabilities, and Attacks', 'Threats', 0.24],
    ['Security Architecture', 'Architecture', 0.19],
    ['Security Operations', 'Operations', 0.27],
    ['Security Program Management and Oversight', 'Program', 0.14]
  ], [[/threat|vulnerab|attack/, 2], [/architect/, 3], [/operation/, 4], [/program|oversight/, 5], [/concept/, 1]], { passTier: 'entry' }),
  comptia('cysa', 'CySA+', 'CompTIA CySA+ (CS0-004)', 'Exam CS0-004, launched 23 Jun 2026', 85, 165, [
    ['Security Operations', 'Operations', 0.34],
    ['Vulnerability Management', 'Vulnerabilities', 0.26],
    ['Incident Response and Management', 'Incident', 0.24],
    ['Reporting and Communication', 'Reporting', 0.16]
  ], [[/vulnerab/, 2], [/incident/, 3], [/report|communic/, 4], [/operation/, 1]]),
  comptia('pentest', 'PenTest+', 'CompTIA PenTest+ (PT0-003)', 'Exam PT0-003, launched 17 Dec 2024', 90, 165, [
    ['Engagement Management', 'Engagement', 0.13],
    ['Reconnaissance and Enumeration', 'Recon', 0.21],
    ['Vulnerability Discovery and Analysis', 'Discovery', 0.17],
    ['Attacks and Exploits', 'Attacks', 0.35],
    ['Post-exploitation and Lateral Movement', 'Post-exploitation', 0.14]
  ], [[/engage/, 1], [/recon|enumer/, 2], [/vulnerab|discover/, 3], [/post|lateral/, 5], [/attack|exploit/, 4]]),
  comptia('securityx', 'SecurityX', 'CompTIA SecurityX (CAS-005)', 'Exam CAS-005, launched 17 Dec 2024', 90, 165, [
    ['Governance, Risk, and Compliance', 'GRC', 0.20],
    ['Security Architecture', 'Architecture', 0.27],
    ['Security Engineering', 'Engineering', 0.31],
    ['Security Operations', 'Operations', 0.22]
  ], [[/govern|risk|complian/, 1], [/architect/, 2], [/engineer/, 3], [/operation/, 4]],
  { scale: 'a pass/fail result', scoreLine: 'CompTIA reports SecurityX as pass or fail; nothing here forecasts it.' })
];

export let EXAM = EXAMS[0];
export let DOMAINS = EXAM.domains;
export let EXAM_QUESTIONS = EXAM.questions;
export let EXAM_MINUTES = EXAM.minutes;
export let SEC_PER_QUESTION = (EXAM_MINUTES * 60) / EXAM_QUESTIONS;

export function examById(id) {
  return EXAMS.find((exam) => exam.id === String(id || '').toLowerCase()) || null;
}

/**
 * A domain chosen on a public page (?exam=<id>&domain=<n>): the domain number of that exam, or null.
 * Only a plain number that is one of that exam's own domains is accepted; anything else is ignored.
 */
export function entryDomain(exam, value) {
  if (!exam || typeof value !== 'string' || !/^[1-9]$/.test(value)) return null;
  const id = Number(value);
  return exam.domains.some((d) => d.id === id) ? id : null;
}

/** The URL slug of a topic page (scripts/build-pages.mjs uses this for /<exam>/<slug>.html). */
export function topicSlug(topic) {
  return String(topic).replace(/ATT&CK/gi, 'attack').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/**
 * A topic chosen on a public topic page (?exam=<id>&topic=<slug>[,<slug>…]): the page's own slug first, then any
 * one-question topics merged into that page. Returns the comma-joined slugs, or null if any part is not slug-shaped.
 */
export function entryTopic(value) {
  if (typeof value !== 'string' || value.length > 400) return null;
  const slugs = value.split(',');
  return slugs.length <= 10 && slugs.every((s) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s)) ? value : null;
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
