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

/** Fewer students than this in a domain and a group figure would be one student's own score. */
export const MIN_GROUP = 3;

const num = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.round(Number(v)) : null);

/**
 * Before (a snapshot row from save_cohort_snapshot: { threshold, min_attempts, domains: [{ domain, counted,
 * avg, below }] }) against after (a tracker built from answers since the snapshot with the snapshot's
 * threshold and minimum). Values are coerced to numbers. A side with fewer than MIN_GROUP students shows no
 * average or count below; change is null unless both sides have an average.
 */
export function compareSnapshot(snapshot, after, domains) {
  const before = new Map((Array.isArray(snapshot?.domains) ? snapshot.domains : []).map((d) => [num(d?.domain), d]));
  const now = new Map((after?.domains || []).map((d) => [d.domain, d]));
  const side = (d) => {
    const counted = num(d?.counted) ?? 0;
    const shown = counted >= MIN_GROUP;
    return { counted, avg: shown ? num(d?.avg) : null, below: shown ? num(d?.below) : null };
  };
  return domains.map(({ id }) => {
    const b = side(before.get(id));
    const a = side(now.get(id));
    return { domain: id, before: b, after: a, change: b.avg == null || a.avg == null ? null : a.avg - b.avg };
  });
}

/** Subtract the last seven days from the rolling 14. Never pair separate saved snapshots. */
export function weeklyProgress(fortnight, week, domains) {
  if (!Array.isArray(fortnight) || !Array.isArray(week)) return null;
  const total = cohortTracker(fortnight, domains).students;
  const recent = cohortTracker(week, domains).students;
  if (total.length !== recent.length) return null;
  const groups = domains.map(d => ({ domain: d.id, before: 0, after: 0, paired: 0, from: 0, to: 0 }));
  let active = 0;
  const paused = [];
  for (const [i, student] of total.entries()) {
    const current = recent[i];
    if (student.key !== current.key || student.name !== current.name) return null;
    let previousCount = 0, currentCount = 0;
    for (const [j, cell] of student.cells.entries()) {
      const now = current.cells[j];
      const n = cell.attempts - now.attempts;
      const correct = cell.correct - now.correct;
      if (correct < 0 || correct > n || now.correct < 0 || now.correct > now.attempts) return null;
      previousCount += n;
      currentCount += now.attempts;
      const g = groups[j];
      if (n >= MIN_ATTEMPTS) g.before++;
      if (now.attempts >= MIN_ATTEMPTS) g.after++;
      if (n >= MIN_ATTEMPTS && now.attempts >= MIN_ATTEMPTS) {
        g.paired++;
        g.from += 100 * correct / n;
        g.to += 100 * now.correct / now.attempts;
      }
    }
    if (currentCount) active++;
    else if (previousCount) paused.push(student.name);
  }
  const round = value => Math.round(value * 10) / 10;
  for (const g of groups) {
    g.joined = g.after - g.paired;
    g.lost = g.before - g.paired;
    const show = g.paired >= MIN_GROUP;
    g.change = show ? round((g.to - g.from) / g.paired) : null;
    g.from = show ? round(g.from / g.paired) : null;
    g.to = show ? round(g.to / g.paired) : null;
  }
  return { active, paused, domains: groups };
}
