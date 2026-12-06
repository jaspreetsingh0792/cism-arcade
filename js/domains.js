/** CISM job-practice outline effective 3 November 2026. Weights sum to 1. */
export const EXAM_QUESTIONS = 150;
export const EXAM_MINUTES = 240;
export const SEC_PER_QUESTION = (EXAM_MINUTES * 60) / EXAM_QUESTIONS;

export const DOMAINS = [
  {
    id: 1,
    name: 'Information Security Governance',
    short: 'Governance',
    weight: 0.18,
    color: '#A78BFA',
    deep: '#6D28D9',
    emoji: '🏛️'
  },
  {
    id: 2,
    name: 'Information Security Risk Management',
    short: 'Risk',
    weight: 0.20,
    color: '#FBBF24',
    deep: '#D97706',
    emoji: '⚖️'
  },
  {
    id: 3,
    name: 'Information Security Program',
    short: 'Program',
    weight: 0.33,
    color: '#2DD4BF',
    deep: '#0F766E',
    emoji: '🛠️'
  },
  {
    id: 4,
    name: 'Incident Management',
    short: 'Incident',
    weight: 0.29,
    color: '#FB7185',
    deep: '#E11D48',
    emoji: '🚨'
  }
];

export function domainById(id) {
  return DOMAINS.find((d) => d.id === Number(id)) || null;
}

export function domainFromInput(value) {
  if (value == null || value === '') return null;
  const text = String(value).trim().toLowerCase();
  if (!text) return null;
  const n = Number(text);
  if (n >= 1 && n <= 4 && String(n) === text) return n;
  if (text.includes('govern')) return 1;
  if (text.includes('risk')) return 2;
  if (text.includes('program') || text.includes('develop')) return 3;
  if (text.includes('incident')) return 4;
  return null;
}

/**
 * How many items of a mock should come from each domain.
 * Largest fractional remainder wins; ties go to the heavier domain
 * so a 150-question set lands on 27 / 30 / 50 / 43.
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
