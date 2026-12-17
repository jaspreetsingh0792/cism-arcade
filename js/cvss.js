// CVSS v3.1 base score, following the FIRST specification (section 7 formulas and Appendix A Roundup).

export const METRICS = [
  { id: 'AV', name: 'Attack Vector', values: [['N', 'Network', 0.85], ['A', 'Adjacent', 0.62], ['L', 'Local', 0.55], ['P', 'Physical', 0.2]] },
  { id: 'AC', name: 'Attack Complexity', values: [['L', 'Low', 0.77], ['H', 'High', 0.44]] },
  { id: 'PR', name: 'Privileges Required', values: [['N', 'None', 0.85], ['L', 'Low', 0.62], ['H', 'High', 0.27]] },
  { id: 'UI', name: 'User Interaction', values: [['N', 'None', 0.85], ['R', 'Required', 0.62]] },
  { id: 'S', name: 'Scope', values: [['U', 'Unchanged'], ['C', 'Changed']] },
  { id: 'C', name: 'Confidentiality', values: [['H', 'High', 0.56], ['L', 'Low', 0.22], ['N', 'None', 0]] },
  { id: 'I', name: 'Integrity', values: [['H', 'High', 0.56], ['L', 'Low', 0.22], ['N', 'None', 0]] },
  { id: 'A', name: 'Availability', values: [['H', 'High', 0.56], ['L', 'Low', 0.22], ['N', 'None', 0]] }
];

const weight = (id, value) => METRICS.find((m) => m.id === id).values.find(([v]) => v === value)[2];

/** Appendix A: the smallest number with one decimal that is >= the input, free of floating point drift. */
export function roundup(x) {
  const n = Math.round(x * 100000);
  return n % 10000 === 0 ? n / 100000 : (Math.floor(n / 10000) + 1) / 10;
}

export function severity(score) {
  if (score === 0) return 'None';
  if (score < 4) return 'Low';
  if (score < 7) return 'Medium';
  if (score < 9) return 'High';
  return 'Critical';
}

/** Parse "CVSS:3.1/AV:N/..." or "AV:N/...": the eight base metrics, or null if anything is missing, repeated or unknown. */
export function parseVector(text) {
  const parts = String(text || '').trim().replace(/^CVSS:3\.[01]\//, '').split('/');
  const metrics = {};
  for (const part of parts) {
    const [key, value, extra] = part.split(':');
    const metric = METRICS.find((m) => m.id === key);
    if (!metric || extra !== undefined || key in metrics || !metric.values.some(([v]) => v === value)) return null;
    metrics[key] = value;
  }
  return METRICS.every((m) => m.id in metrics) ? metrics : null;
}

export function vectorString(metrics) {
  return 'CVSS:3.1/' + METRICS.map((m) => `${m.id}:${metrics[m.id]}`).join('/');
}

/** Base score and its parts for complete metrics. */
export function baseScore(metrics) {
  const changed = metrics.S === 'C';
  const pr = metrics.PR === 'N' ? 0.85 : metrics.PR === 'L' ? (changed ? 0.68 : 0.62) : (changed ? 0.5 : 0.27);
  const iss = 1 - (1 - weight('C', metrics.C)) * (1 - weight('I', metrics.I)) * (1 - weight('A', metrics.A));
  const impact = changed ? 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss - 0.02, 15) : 6.42 * iss;
  const exploitability = 8.22 * weight('AV', metrics.AV) * weight('AC', metrics.AC) * pr * weight('UI', metrics.UI);
  const score = impact <= 0 ? 0 : roundup(Math.min((changed ? 1.08 : 1) * (impact + exploitability), 10));
  return { score, severity: severity(score), impact: impact <= 0 ? 0 : roundup(impact), exploitability: roundup(exploitability) };
}
