/**
 * Trainer tracker maths. Pure: no network, no DOM.
 * Input: rows from cohort_domain_stats ({ member_no, display_name, domain, attempts, correct }; domain is
 * null for a member with no attempts), the exam's domain list, a threshold and a minimum attempt count.
 */
export const THRESHOLDS = [60, 65, 70];
export const DEFAULT_THRESHOLD = 65;
export const MIN_ATTEMPTS = 5;
/** A cell within this many points above the threshold is amber. */
export const AMBER_BAND = 10;

export function cellLevel(pct, threshold) {
  if (pct == null) return 'none';
  if (pct < threshold) return 'red';
  if (pct < threshold + AMBER_BAND) return 'amber';
  return 'green';
}

export function cohortTracker(rows, domains, { threshold = DEFAULT_THRESHOLD, minAttempts = MIN_ATTEMPTS } = {}) {
  const students = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row) continue;
    const key = row.member_no ?? row.display_name;
    if (!students.has(key)) students.set(key, { key, name: String(row.display_name ?? ''), byDomain: new Map() });
    if (row.domain == null) continue;
    const have = students.get(key).byDomain.get(row.domain) || { attempts: 0, correct: 0 };
    have.attempts += Number(row.attempts) || 0;
    have.correct += Number(row.correct) || 0;
    students.get(key).byDomain.set(row.domain, have);
  }
  const list = [...students.values()]
    .sort((a, b) => (typeof a.key === 'number' && typeof b.key === 'number' ? a.key - b.key : a.name.localeCompare(b.name)))
    .map((s) => ({
      key: s.key,
      name: s.name,
      cells: domains.map((d) => {
        const { attempts, correct } = s.byDomain.get(d.id) || { attempts: 0, correct: 0 };
        const pct = attempts > 0 && attempts >= minAttempts ? Math.round((100 * correct) / attempts) : null;
        return { domain: d.id, attempts, correct, pct, level: cellLevel(pct, threshold) };
      })
    }));
  const perDomain = domains.map((d, index) => {
    const counted = list.map((student) => ({ student, cell: student.cells[index] })).filter(({ cell }) => cell.pct != null);
    const below = counted
      .filter(({ cell }) => cell.pct < threshold)
      .sort((a, b) => a.cell.pct - b.cell.pct || a.student.name.localeCompare(b.student.name));
    const avg = counted.length ? Math.round(counted.reduce((sum, { cell }) => sum + cell.pct, 0) / counted.length) : null;
    return {
      domain: d.id,
      counted: counted.length,
      avg,
      below: below.length,
      weakest: below.map(({ student, cell }) => ({ key: student.key, name: student.name, pct: cell.pct }))
    };
  });
  let focus = null;
  for (const d of perDomain) {
    // Strictly greater: a tie keeps the earlier (lower index) domain.
    if (d.below > 0 && (!focus || d.below > focus.below)) focus = d;
  }
  return {
    threshold,
    minAttempts,
    total: list.length,
    students: list,
    domains: perDomain,
    focus: focus && { domain: focus.domain, below: focus.below, total: list.length, avg: focus.avg, weakest: focus.weakest }
  };
}
