// Shared fixture for the exam pass tests: a CISM history big enough for every paid metric
// (readiness in all four domains, domain labels, a trend over several days, most-missed topics).
// Not a test file itself; node --test loads it and finds no tests.
import { summarize } from '../../js/analytics.js';
import { DOMAINS, EXAM } from '../../js/domains.js';
import { summarizeProgress } from '../../js/mastery.js';

export const NOW = new Date('2026-12-16T12:00:00Z');

/** 4 domains × 12 public questions; topic "Topic d-a" or "Topic d-b". */
export function questions() {
  const list = [];
  for (const domain of DOMAINS) {
    for (let i = 0; i < 12; i++) {
      list.push({ id: `q${domain.id}-${i}`, bank: EXAM.publicBank, domain: domain.id, topic: `Topic ${domain.id}-${i % 2 ? 'b' : 'a'}` });
    }
  }
  return list;
}

/** 8 first answers per domain over four days. Domain 1 is weak; each wrong answer is on a different question. */
export function attempts() {
  const rows = [];
  for (const domain of DOMAINS) {
    for (let i = 0; i < 8; i++) {
      const day = String(10 + (i % 4)).padStart(2, '0');
      const wrong = domain.id === 1 ? i % 2 === 0 : i === 0;
      rows.push({
        id: `a${domain.id}-${i}`,
        questionId: `q${domain.id}-${i}`,
        bank: EXAM.publicBank,
        exam: 'cism',
        domain: domain.id,
        topic: `Topic ${domain.id}-${i % 2 ? 'b' : 'a'}`,
        correct: !wrong,
        choice: wrong ? 0 : 1,
        timeMs: 40000 + i * 1000,
        at: `2026-12-${day}T09:0${i}:00Z`,
        mode: 'practice'
      });
    }
  }
  return rows;
}

/** The model app.js builds, for the views. `pass` is a passStatus() result. */
export function model({ premium = false, status = premium ? 'active' : 'none', user = null, route = 'dashboard', extra = {} } = {}) {
  const qs = questions();
  const at = attempts();
  const domainCounts = Object.fromEntries(DOMAINS.map((d) => [d.id, qs.filter((q) => q.domain === d.id).length]));
  return {
    stats: summarize({ attempts: at, sessions: [], questions: qs, now: NOW }),
    progress: summarizeProgress({ attempts: at, questions: qs, domains: DOMAINS, now: NOW, exam: 'cism' }),
    publicTopics: [],
    domainCounts,
    topics: [],
    questionCount: qs.length,
    includePrivate: true,
    missed: 0,
    notebook: [],
    plan: { questions: qs.slice(0, 10), review: 5, pool: { review: 7, fresh: 16 } },
    sessionDomains: [],
    sessionTotal: qs.length,
    examDate: '',
    goal: null,
    unseen: qs.length - at.length,
    srsReady: 0,
    daily: null,
    resume: '',
    today: '2026-12-16',
    publicCount: qs.length,
    user,
    exam: EXAM,
    route,
    premium,
    access: { status, premium, pass: premium && status === 'active' ? { exam: 'cism', expires_at: '2027-06-16T00:00:00Z' } : null },
    pass: premium && status === 'active' ? { exam: 'cism', expires_at: '2027-06-16T00:00:00Z' } : null,
    waitlist: { status: '', exam: 'cism' },
    currency: 'EUR',
    ...extra
  };
}

/** The HTML inside the locked preview, or ''. */
export function lockedPreview(html) {
  const start = html.indexOf('class="progress-locked"');
  if (start < 0) return '';
  const end = html.indexOf('<!-- /progress-locked -->', start);
  return html.slice(start, end < 0 ? undefined : end);
}
