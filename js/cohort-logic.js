/**
 * Trainer tracker maths. Pure: no network, no DOM.
 * Input: rows from cohort_domain_stats ({ member_no, display_name, domain, attempts, correct }; domain is
 * null for a member with no attempts), the exam's domain list, a threshold and a minimum attempt count.
 */
export const THRESHOLDS = [60, 65, 70];
export const DEFAULT_THRESHOLD = 65;
/** Answers a student needs in a domain before it counts. With 5, a student who usually scores 75% still lands
 * below 65% more than one time in three; with 20 it is about one in ten. */
export const MIN_ATTEMPTS = 20;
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

/**
 * What a saved snapshot keeps: group figures per domain only (no names, no member numbers), plus the
 * threshold and minimum they were worked out with, so a later comparison uses the same rules.
 */
export function snapshotData(tracker) {
  return {
    threshold: tracker.threshold,
    minAttempts: tracker.minAttempts,
    total: tracker.total,
    domains: tracker.domains.map(({ domain, counted, avg, below }) => ({ domain, counted, avg, below }))
  };
}

/** Whole days from a snapshot to now, at least 1: the window for "since the snapshot". */
export function daysSince(takenAt, now = Date.now()) {
  const ms = now - new Date(takenAt).getTime();
  return Number.isFinite(ms) ? Math.max(1, Math.ceil(ms / 86400000)) : 1;
}

/**
 * Before (the snapshot) against after (a tracker built from answers since the snapshot, with the snapshot's
 * threshold and minimum). change is null when either side has no students with enough answers.
 */
export function compareSnapshot(snapshot, after, domains) {
  const before = new Map((snapshot?.domains || []).map((d) => [d.domain, d]));
  const now = new Map((after?.domains || []).map((d) => [d.domain, d]));
  return domains.map(({ id }) => {
    const b = before.get(id) || { counted: 0, avg: null, below: 0 };
    const a = now.get(id) || { counted: 0, avg: null, below: 0 };
    return {
      domain: id,
      before: { counted: b.counted, avg: b.avg, below: b.below },
      after: { counted: a.counted, avg: a.avg, below: a.below },
      change: b.avg == null || a.avg == null ? null : a.avg - b.avg
    };
  });
}
