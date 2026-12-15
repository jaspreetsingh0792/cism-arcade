import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { summarize, median } from '../js/analytics.js';
import { DOMAINS, EXAMS, SEC_PER_QUESTION, domainFromInput, domainQuotas, examOf, setExam } from '../js/domains.js';
import { parseBankCsv, parseBankFile, parseBankJson } from '../js/import-bank.js';
import { buildQueue, pickMock } from '../js/queue.js';
import { reviewCard } from '../js/srs.js';
import { checkAnswer, closeMock, createSession, nextMock, selectOption } from '../js/session.js';
import { applyDelta, createMemoryStorage, deltaCount, emptyStore, exportPayload, guestDelta, loadStore, mergeStores, payloadToDelta, saveStore, scheduleAttempt, withAttempt, withBank } from '../js/store.js';
import { attemptToRow, bankToRow, pullAll, pushDelta, sessionToRow } from '../js/sync.js';

const q = (id, domain, answer = 0, topic = 'Topic') => ({
  id, bank: 'public', domain, topic, tags: [topic], stem: `Stem ${id}`,
  options: ['A', 'B', 'C', 'D'], answer, explanation: 'Because', trap: `Trap ${id}`, hook: 'Hook', rationales: [null, null, null, null], source: 'test'
});

function attempt(partial) {
  return {
    id: partial.id,
    questionId: partial.questionId,
    bank: 'public',
    choice: 0,
    choiceText: 'A',
    correct: true,
    timeMs: 1000,
    at: partial.at,
    mode: 'practice',
    domain: partial.domain ?? 1,
    topic: partial.topic ?? 'Topic',
    tags: [partial.topic ?? 'Topic'],
    changed: false,
    skipped: false,
    sessionId: null,
    ...partial
  };
}

test('median handles odd and even counts', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 4]), 2.5);
  assert.equal(median([]), null);
});

test('domain quotas for a 150-question mock follow the outline', () => {
  const quotas = domainQuotas(150);
  assert.deepEqual(quotas.map((row) => row.n), [27, 30, 50, 43]);
  assert.equal(quotas.reduce((sum, row) => sum + row.n, 0), 150);
});

test('readiness is withheld under 5 attempts and labelled from coverage', () => {
  const questions = Array.from({ length: 10 }, (_, i) => q(`q${i}`, 1, 0, 'Governance'));
  const tooFew = summarize({
    attempts: [attempt({ id: 'a', questionId: 'q0', at: '2026-12-06T10:00:00' })],
    questions,
    now: new Date(2026, 11, 6, 12)
  });
  assert.equal(tooFew.byDomain[0].estimate, null);
  assert.equal(tooFew.readiness.overall, null);

  const attempts = [0, 1, 2, 3, 4].map((i) => attempt({
    id: `a${i}`, questionId: `q${i}`, at: `2026-12-06T10:0${i}:00`, correct: true, timeMs: 20000
  }));
  const stats = summarize({ attempts, questions, now: new Date(2026, 11, 6, 12) });
  assert.equal(stats.byDomain[0].estimate, 88);
  assert.equal(stats.byDomain[0].confidence, 'low');
  assert.equal(stats.readiness.overall, null);
  const repeated = attempts.map(a => ({ ...a, questionId: 'q0' }));
  assert.equal(summarize({ attempts: repeated, questions }).byDomain[0].estimate, null);
  const all = [1,2,3,4].flatMap(domain => attempts.map(a => ({ ...a, domain, questionId: domain + a.questionId })));
  assert.equal(summarize({ attempts: all }).readiness.overall, 100);
  all[0].skipped = true;
  assert.equal(summarize({ attempts: all }).readiness.overall, null);
  assert.match(stats.readiness.label, /estimate/i);
});

test('streaks, daily volume, timing, and changed answers', () => {
  const attempts = [
    attempt({ id: '1', questionId: 'q1', at: '2026-12-04T09:00:00', correct: false, timeMs: 40000, changed: true, choiceText: 'Buy another tool', topic: 'Strategy' }),
    attempt({ id: '2', questionId: 'q1', at: '2026-12-05T09:00:00', correct: true, timeMs: 15000, topic: 'Strategy' }),
    attempt({ id: '3', questionId: 'q2', at: '2026-12-06T09:00:00', correct: false, timeMs: 50000, topic: 'Policy', choiceText: 'Buy another tool' }),
    attempt({ id: '4', questionId: 'q2', at: '2026-12-06T10:00:00', correct: false, timeMs: 45000, topic: 'Policy', choiceText: 'Ignore the owner' }),
    attempt({ id: '5', questionId: 'q3', at: '2026-12-06T11:00:00', correct: false, timeMs: 42000, topic: 'Policy', choiceText: 'Ignore the owner' })
  ];
  const questions = [
    q('q1', 1, 1, 'Strategy'),
    q('q2', 1, 2, 'Policy')
  ];
  const stats = summarize({
    attempts,
    questions,
    sessions: [{
      id: 'm1', mode: 'mock', label: 'Quick mock', startedAt: '2026-12-06T08:00:00', finishedAt: '2026-12-06T08:20:00',
      questionCount: 25, correct: 18, timeMs: 20 * 60 * 1000, allottedMs: 40 * 60 * 1000
    }],
    now: new Date(2026, 11, 6, 12)
  });
  assert.equal(stats.streak.current, 3);
  assert.equal(stats.streak.longest, 3);
  assert.equal(stats.days.at(-1).n, 3);
  assert.equal(stats.days.filter((day) => day.n).length, 3);
  assert.equal(stats.timing.medianWrongMs > stats.timing.medianCorrectMs, true);
  assert.equal(stats.mistakes.changed, 1);
  assert.equal(stats.mistakes.changedCorrect, 0);
  assert.equal(stats.mistakes.repeatedMisses[0].questionId, 'q2');
  assert.equal(stats.mistakes.repeatedMisses[0].trap, 'Trap q2');
  assert.equal(stats.mistakes.distractors[0].text, 'Buy another tool');
  assert.equal(stats.mocks[0].withinPace, true);
  assert.ok(stats.areas.weak.some((topic) => topic.topic === 'Policy'));
});

test('a gap breaks the current streak but yesterday still counts', () => {
  const attempts = [
    attempt({ id: '1', questionId: 'q1', at: '2026-12-04T09:00:00' }),
    attempt({ id: '2', questionId: 'q2', at: '2026-12-06T09:00:00' })
  ];
  const broken = summarize({ attempts, now: new Date(2026, 11, 6, 12) });
  assert.equal(broken.streak.current, 1);
  assert.equal(broken.streak.longest, 1);
  const held = summarize({
    attempts: [attempt({ id: '1', questionId: 'q1', at: '2026-12-05T09:00:00' })],
    now: new Date(2026, 11, 6, 12)
  });
  assert.equal(held.streak.current, 1);
});

test('csv and json import the sample bank and reject a bad row', () => {
  const csv = readFileSync(new URL('../data/sample-bank.csv', import.meta.url), 'utf8');
  const json = readFileSync(new URL('../data/sample-bank.json', import.meta.url), 'utf8');
  const fromCsv = parseBankFile('sample-bank.csv', csv);
  const fromJson = parseBankFile('sample-bank.json', json);
  assert.equal(fromCsv.errors.length, 0);
  assert.equal(fromJson.errors.length, 0);
  assert.equal(fromCsv.questions.length, 3);
  assert.equal(fromJson.questions.length, 3);
  assert.deepEqual(fromCsv.questions.map((item) => item.answer), fromJson.questions.map((item) => item.answer));
  assert.deepEqual(fromCsv.questions.map((item) => item.domain), [2, 3, 4]);
  assert.equal(fromJson.questions[0].rationales[1], null);
  assert.match(fromCsv.questions[0].explanation, /record, not a marketing page/);

  const quoted = parseBankCsv('stem,option_a,option_b,option_c,option_d,answer\n"Hello, world",A1,B1,C1,D1,A\n');
  assert.equal(quoted.errors.length, 0);
  assert.equal(quoted.questions[0].stem, 'Hello, world');
  assert.equal(quoted.questions[0].answer, 0);

  const bad = parseBankJson(JSON.stringify({ questions: [{ stem: 'Only a stem', options: ['A', 'B', 'C', ''], answer: 'Q' }] }));
  assert.equal(bad.questions.length, 0);
  assert.ok(bad.errors.length >= 1);

  const missing = parseBankCsv('stem,option_a\nHi,There\n');
  assert.match(missing.errors[0], /Missing column/);
});

test('json accepts a zero-based index and the option text', () => {
  const byIndex = parseBankJson(JSON.stringify([{ stem: 'S', options: ['A', 'B', 'C', 'D'], answer: 2, domain: 'incident' }]));
  assert.equal(byIndex.questions[0].answer, 2);
  assert.equal(byIndex.questions[0].domain, 4);
  const byText = parseBankJson(JSON.stringify([{ stem: 'S', options: ['A', 'B', 'C', 'D'], answer: 'C' }]));
  assert.equal(byText.questions[0].answer, 2);
});

test('srs again comes back soon and good pushes the interval out', () => {
  const now = Date.parse('2026-12-06T12:00:00Z');
  const again = reviewCard(null, 'again', now);
  assert.equal(again.lapses, 1);
  assert.ok(again.due - now < 60 * 60 * 1000);
  const good = reviewCard(null, 'good', now);
  assert.equal(good.interval, 1);
  assert.equal(good.reps, 1);
  const second = reviewCard(good, 'good', now);
  assert.equal(second.interval, 3);
  const easy = reviewCard(null, 'easy', now);
  assert.equal(easy.interval, 4);
});

test('practice records a changed answer and mock skips the tail', () => {
  const questions = [q('a', 1, 1), q('b', 1, 0), q('c', 2, 3)];
  let session = createSession({ mode: 'practice', questions, label: 'Practice', now: 1_000 });
  session = selectOption(session, 0);
  session = selectOption(session, 2);
  const checked = checkAnswer(session, 5_000);
  assert.equal(checked.attempt.changed, true);
  assert.equal(checked.attempt.correct, false);
  assert.equal(checked.attempt.timeMs, 4000);
  assert.equal(checked.session.phase, 'feedback');

  let mock = createSession({ mode: 'mock', questions, label: 'Quick', allottedMs: 1000, now: 0 });
  mock = selectOption(mock, 1);
  const closed = closeMock(mock, 500);
  assert.equal(closed.attempts.length, 3);
  assert.equal(closed.attempts[0].correct, true);
  assert.equal(closed.attempts[0].skipped, false);
  assert.equal(closed.attempts[1].skipped, true);
  assert.equal(closed.attempts[1].timeMs, null);
  assert.equal(closed.session.phase, 'summary');
  assert.equal(closed.session.log.length, 3);
});

test('mock next refuses an empty selection', () => {
  const session = createSession({ mode: 'mock', questions: [q('a', 1, 0), q('b', 1, 1)], label: 'M', now: 0 });
  const skipped = nextMock(session, 10);
  assert.equal(skipped.attempt, null);
  assert.equal(skipped.session.index, 0);
});

test('mock draw fills from other domains when one domain is short', () => {
  const questions = [
    ...Array.from({ length: 5 }, (_, i) => q(`g${i}`, 1)),
    ...Array.from({ length: 2 }, (_, i) => q(`r${i}`, 2))
  ];
  const picked = pickMock(questions, 10, () => 0.2);
  assert.equal(picked.length, 7);
  assert.equal(new Set(picked.map((item) => item.id)).size, 7);
});

test('daily queue is stable for a date seed', () => {
  const questions = Array.from({ length: 20 }, (_, i) => q(`q${i}`, 1));
  const a = buildQueue({ mode: 'daily', questions, store: emptyStore(), seed: '2026-12-06' });
  const b = buildQueue({ mode: 'daily', questions, store: emptyStore(), seed: '2026-12-06' });
  assert.equal(a.length, 5);
  assert.deepEqual(a.map((item) => item.id), b.map((item) => item.id));
});

test('guest store roundtrip, migration delta, and export restore', () => {
  const storage = createMemoryStorage();
  let store = withAttempt(emptyStore(), attempt({ id: 'a1', questionId: 'q1', at: '2026-12-06T00:00:00Z' }));
  store = scheduleAttempt(store, store.attempts[0], null, Date.parse('2026-12-06T00:00:00Z'));
  store = withBank(store, { id: 'bank-1', name: 'Mine', questions: [q('x', 2)], createdAt: '2026-12-06T00:00:00Z' });
  saveStore(storage, store);
  const loaded = loadStore(storage);
  assert.equal(loaded.attempts.length, 1);
  assert.equal(loaded.banks[0].questions.length, 1);
  assert.ok(loaded.srs['public:q1']);

  const user = emptyStore();
  const delta = guestDelta(loaded, user);
  assert.equal(deltaCount(delta) > 0, true);
  const merged = applyDelta(user, delta);
  assert.equal(merged.attempts.length, 1);
  assert.equal(guestDelta(loaded, merged).attempts.length, 0);

  const remote = withAttempt(emptyStore(), attempt({ id: 'remote', questionId: 'q9', at: '2026-12-01T00:00:00Z' }));
  const union = mergeStores(remote, loaded);
  assert.equal(union.attempts.length, 2);

  const payload = exportPayload(loaded);
  const restored = payloadToDelta(payload);
  assert.equal(restored.delta.banks.length, 1);
  assert.equal(payloadToDelta({ app: 'other' }).error.length > 0, true);
});

test('sync maps rows and a fake client round-trips', async () => {
  const tables = { attempts: [], sessions: [], banks: [], srs_states: [] };
  const supabase = {
    from(table) {
      const state = { rows: null };
      const builder = {
        select() { return builder; },
        order() { return builder; },
        delete() { return builder; },
        eq(column, value) {
          tables[table] = tables[table].filter((row) => row[column] !== value);
          return builder;
        },
        upsert(rows) {
          state.rows = rows;
          tables[table].push(...rows);
          return Promise.resolve({ data: rows, error: null });
        },
        then(resolve, reject) {
          return Promise.resolve({ data: tables[table], error: null }).then(resolve, reject);
        }
      };
      return builder;
    }
  };
  const attemptRow = attempt({ id: '11111111-1111-4111-8111-111111111111', questionId: 'q1', at: '2026-12-06T00:00:00Z', choice: null, skipped: true, timeMs: null });
  await pushDelta(supabase, {
    attempts: [attemptRow],
    sessions: [{ id: '22222222-2222-4222-8222-222222222222', mode: 'mock', label: 'Quick', startedAt: '2026-12-06T00:00:00Z', finishedAt: '2026-12-06T00:10:00Z', questionCount: 1, correct: 0, timeMs: 1000, allottedMs: 2000 }],
    banks: [{ id: '33333333-3333-4333-8333-333333333333', name: 'Private', questions: [], createdAt: '2026-12-06T00:00:00Z' }],
    srs: { 'public:q1': { ease: 2.3, interval: 1, due: Date.parse('2026-12-07T00:00:00Z'), reps: 1, lapses: 0, updatedAt: '2026-12-06T00:00:00Z' } }
  }, 'user-1');
  const pulled = await pullAll(supabase);
  assert.equal(pulled.attempts[0].skipped, true);
  assert.equal(pulled.attempts[0].choice, null);
  assert.equal(pulled.sessions[0].label, 'Quick');
  assert.equal(pulled.banks[0].name, 'Private');
  assert.equal(pulled.srs['public:q1'].interval, 1);
  assert.equal(attemptToRow(attemptRow, 'user-1').user_id, 'user-1');
  assert.equal(sessionToRow(pulled.sessions[0], 'user-1').question_count, 1);
});

test('public CISM bank keeps its 103 first domain 1 questions and the 100-question manager set, all with four options', () => {
  const bank = JSON.parse(readFileSync(new URL('../data/questions.json', import.meta.url), 'utf8'));
  const first = bank.questions.filter((question) => /^d1-/.test(question.id));
  assert.equal(first.length, 103);
  assert.ok(first.every((question) => question.domain === 1 && question.source === 'original'));
  const manager = bank.questions.filter((question) => question.id.startsWith('cism-sim-'));
  assert.equal(manager.length, 100);
  assert.deepEqual([...new Set(manager.map((question) => question.domain))].sort(), [1, 2, 3, 4]);
  const ids = new Set();
  for (const question of bank.questions) {
    assert.equal(question.options.length, 4);
    assert.ok(['original', 'generated'].includes(question.source));
    assert.ok(question.answer >= 0 && question.answer <= 3);
    assert.equal(question.options[question.answer].length > 0, true);
    assert.ok(question.stem && question.explanation && question.trap && question.hook);
    ids.add(question.id);
  }
  assert.equal(ids.size, bank.questions.length);
});

test('sql migration locks every table to the signed-in user', () => {
  const sql = readFileSync(new URL('../supabase/migrations/001_init.sql', import.meta.url), 'utf8');
  for (const table of ['attempts', 'sessions', 'banks', 'srs_states']) {
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`, 'i'));
    assert.match(sql, new RegExp(`alter table public\\.${table} force row level security`, 'i'));
  }
  assert.equal((sql.match(/auth\.uid\(\) = user_id/g) || []).length >= 16, true);
  assert.match(sql, /revoke all on table public\.banks from anon, public/i);
  assert.doesNotMatch(sql, /for select to anon/i);
  assert.doesNotMatch(sql, /service_role/);
});

test('every exam outline is numbered 1..n, has colours, and its weights sum to 1', () => {
  assert.deepEqual(EXAMS.slice(0, 3).map((exam) => exam.id), ['cism', 'cisa', 'cissp']);
  assert.equal(EXAMS.length, 21);
  assert.deepEqual([...new Set(EXAMS.map((exam) => exam.org))].sort(), ['CompTIA', 'ISACA', 'ISC2']);
  for (const exam of EXAMS) {
    const total = exam.domains.reduce((sum, d) => sum + d.weight, 0);
    assert.ok(Math.abs(total - 1) < 1e-9, `${exam.id} weights sum to ${total}`);
    assert.deepEqual(exam.domains.map((d) => d.id), exam.domains.map((_, i) => i + 1));
    for (const d of exam.domains) assert.ok(d.color && d.deep, `${exam.id} ${d.short} colours`);
    assert.ok(exam.org && exam.mark && exam.scale && exam.data && exam.publicBank, `${exam.id} copy`);
    const bank = JSON.parse(readFileSync(new URL(`../${exam.data}`, import.meta.url), 'utf8'));
    assert.ok(Array.isArray(bank.questions), `${exam.id} bank file`);
  }
});

test('setExam switches the live outline, pace, and import matching', () => {
  try {
    setExam('cissp');
    assert.equal(DOMAINS.length, 8);
    assert.equal(SEC_PER_QUESTION, 72);
    assert.equal(domainQuotas(150).reduce((sum, row) => sum + row.n, 0), 150);
    assert.equal(domainFromInput('Identity and Access Management'), 5);
    assert.equal(domainFromInput('Security Operations'), 7);
    assert.equal(domainFromInput('Software Development Security'), 8);
    assert.equal(domainFromInput('8'), 8);
    setExam('cisa');
    assert.equal(DOMAINS.length, 5);
    assert.equal(domainFromInput('Protection of Information Assets'), 5);
    assert.equal(domainFromInput('Information System Auditing Process'), 1);
    assert.equal(setExam('nope').id, 'cism');
    assert.equal(domainFromInput('5'), null);
    assert.equal(domainFromInput('incident'), 4);
  } finally {
    setExam('cism');
  }
});

test('records without an exam belong to CISM and sync keeps the exam', () => {
  assert.equal(examOf({}), 'cism');
  assert.equal(examOf({ exam: 'cissp' }), 'cissp');
  assert.equal(attemptToRow({ id: 'a', correct: true }, 'u').exam, 'cism');
  assert.equal(attemptToRow({ id: 'a', correct: true, exam: 'cisa' }, 'u').exam, 'cisa');
  assert.equal(sessionToRow({ id: 's', exam: 'cissp' }, 'u').exam, 'cissp');
  assert.equal(bankToRow({ id: 'b', name: 'n', questions: [] }, 'u').exam, 'cism');
});

test('exam migration adds the exam column to attempts, sessions and banks', () => {
  const sql = readFileSync(new URL('../supabase/migrations/002_exam.sql', import.meta.url), 'utf8');
  for (const table of ['attempts', 'sessions', 'banks']) {
    assert.match(sql, new RegExp(`alter table public\\.${table} add column if not exists exam text not null default 'cism'`));
  }
});

test('every built-in bank is well formed and original', () => {
  for (const exam of EXAMS) {
    const bank = JSON.parse(readFileSync(new URL(`../${exam.data}`, import.meta.url), 'utf8'));
    const ids = new Set();
    const positions = [0, 0, 0, 0];
    for (const q of bank.questions) {
      assert.ok(!ids.has(q.id), `${exam.id}: duplicate id ${q.id}`);
      ids.add(q.id);
      assert.equal(q.options.length, 4, `${q.id}: four options`);
      assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4, `${q.id}: answer index`);
      assert.ok(exam.domains.some((d) => d.id === q.domain), `${q.id}: domain in the ${exam.id} outline`);
      assert.ok(['original', 'generated'].includes(q.source), `${q.id}: source`);
      for (const field of ['stem', 'topic', 'explanation', 'trap', 'hook']) assert.ok(String(q[field] || '').trim(), `${q.id}: ${field}`);
      assert.equal(new Set(q.options).size, 4, `${q.id}: options differ`);
      positions[q.answer]++;
    }
    if (bank.questions.length >= 12) {
      assert.ok(Math.max(...positions) <= bank.questions.length * 0.45, `${exam.id}: answers spread across A–D (${positions})`);
    }
  }
});

test('guide pages cover every exam, keep the disclaimer, and fill the sitemap', async () => {
  const { build, slug } = await import('../scripts/build-pages.mjs');
  const files = build();
  for (const exam of EXAMS) {
    const index = files.get(`${exam.id}/index.html`);
    assert.ok(index, `${exam.id} guide page`);
    assert.match(index, new RegExp(`Not affiliated with or endorsed by ${exam.org}`));
    assert.ok(index.includes(exam.mark), `${exam.id} trademark line`);
    assert.ok(index.includes(`<link rel="canonical" href="https://securitycertprep.com/${exam.id}/" />`));
    const bank = JSON.parse(readFileSync(new URL(`../${exam.data}`, import.meta.url), 'utf8'));
    for (const topic of new Set(bank.questions.map((q) => q.topic))) {
      const page = files.get(`${exam.id}/${slug(topic)}.html`);
      assert.ok(page, `${exam.id} topic page ${topic}`);
      const canonical = page.match(/<link rel="canonical" href="https:\/\/securitycertprep\.com\/([^"]+)"/);
      assert.ok(canonical, `${exam.id} ${topic} canonical`);
      const key = canonical[1].endsWith('/') ? `${canonical[1]}index.html` : canonical[1];
      const dest = files.get(key);
      assert.ok(dest && dest.includes('Show the answer'), `${exam.id} ${topic} sample answers live on ${key}`);
      assert.ok((dest.match(/<article class="q"/g) || []).length <= 3, `${key} shows a sample, not the whole bank`);
    }
  }
  assert.match(files.get('sitemap.xml'), /<loc>https:\/\/securitycertprep\.com\/cissp\/<\/loc>/);
  assert.match(files.get('robots.txt'), /Sitemap: https:\/\/securitycertprep\.com\/sitemap\.xml/);
  assert.equal(slug('IT governance & audit'), 'it-governance-and-audit');
});

test('retries do not override first attempts and daily streaks stay exam-specific', async () => {
  const { firstAnswers } = await import('../js/analytics.js');
  const { readDailyStreak } = await import('../js/store.js');
  const first = { bank: 'one', questionId: 'q', at: '2026-01-02', correct: false };
  assert.deepEqual(firstAnswers([{ ...first, at: '2026-01-03', correct: true }, first,
    { ...first, at: '2026-01-01', skipped: true }]), [first]);
  const storage = { getItem: key => key === 'daily.cisa.v1' ? '{"streak":4}' : null };
  assert.equal(readDailyStreak(storage, 'cisa').streak, 4);
  assert.equal(readDailyStreak(storage, 'cism'), null);
});
