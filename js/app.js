import { CONFIG } from './config.js';
import { answerMilestones, startAnalytics, trackEvent, trackView } from './umami.js';
import { connect, configured, redirectTo, authReturn, authReturnMessage } from './auth.js';
import { summarize } from './analytics.js';
import { focusQuestions, summarizeProgress } from './mastery.js';
import { isPremium, passFor } from './premium.js';
import { dayKey, esc, uid } from './format.js';
import { DOMAINS, EXAM, EXAM_QUESTIONS, examById, examOf, setExam } from './domains.js';
import { parseBankFile } from './import-bank.js';
import { coverageGoal, buildQueue, mistakeNotebook, studyPlan, unseenPool, mockAllottedMs, srsQueue } from './queue.js';
import {
  checkAnswer,
  closeMock,
  continueSession,
  createSession,
  currentQuestion,
  nextMock,
  remainingMs,
  selectOption
} from './session.js';
import {
  applyDelta,
  deltaCount,
  emptyStore,
  exportPayload,
  GUEST_KEY,
  guestDelta,
  loadStore,
  mergeStores,
  payloadToDelta,
  readDailyStreak,
  saveStore,
  scheduleAttempt,
  userKey,
  withAttempt,
  withBank,
  withoutBank,
  withSession
} from './store.js';
import { deleteAllRemote, deleteAttemptsRemote, deleteBankRemote, isMissingRelation, pullAll, pushAttempt, pushBank, pushDelta, pushSession, pushSrs } from './sync.js';
import {
  shell,
  viewAccount,
  viewBanks,
  viewDaily,
  viewDashboard,
  viewDrill,
  viewFeedback,
  viewPass,
  REPORT_REASONS,
  viewMock,
  viewPractice,
  viewQuestionLoading,
  viewReview,
  viewSession,
  viewSrs,
  viewChooseExam
} from './views.js';

const EXAM_KEY = 'cism.exam';
let LIVE = 'cism.liveSession';
/** First visit with no exam chosen yet: home shows the certification chooser. */
let CHOOSE = false;

/** Set when this page was opened with ?exam= (a link or an exam switch): the account then follows it. */
let URL_EXAM = null;

/** The exam saved on the signed-in account, read from the stored session without a network call. */
function accountExam() {
  try {
    const key = Object.keys(localStorage).find((k) => /^sb-.+-auth-token$/.test(k));
    const stored = key && JSON.parse(localStorage.getItem(key));
    const exam = (stored?.user || stored?.currentSession?.user)?.user_metadata?.exam;
    return examById(exam) ? exam : null;
  } catch {
    return null;
  }
}

/** The exam comes from ?exam= in the URL, else the last one used here, else the signed-in account. */
function pickExam() {
  const fromUrl = new URLSearchParams(location.search).get('exam');
  let saved = null;
  try { saved = localStorage.getItem(EXAM_KEY); } catch {}
  URL_EXAM = examById(fromUrl) ? examById(fromUrl).id : null;
  const choice = URL_EXAM || (examById(saved) ? saved : null) || accountExam();
  CHOOSE = !choice;
  const exam = setExam(choice);
  if (!CHOOSE) { try { localStorage.setItem(EXAM_KEY, exam.id); } catch {} }
  LIVE = exam.id === 'cism' ? 'cism.liveSession' : `cism.liveSession.${exam.id}`;
  // The choice is remembered, so keep ?exam= out of the address bar, bookmarks and autocomplete.
  if (fromUrl !== null) {
    const url = new URL(location.href);
    url.searchParams.delete('exam');
    history.replaceState(history.state, '', url.toString());
  }
}

/**
 * Keeps the account's exam in step: a page opened with ?exam= saves that exam to the account;
 * otherwise an exam chosen on another device wins, with one reload before any session starts.
 */
async function syncExamChoice(user) {
  if (!remote?.supabase) return;
  let saved = user.user_metadata?.exam;
  try { saved = (await remote.supabase.auth.getUser()).data.user?.user_metadata?.exam ?? saved; } catch {}
  if (!URL_EXAM && examById(saved) && saved !== EXAM.id && !state.session && !state.savedSession) {
    // ?exam= makes the next load settle on that exam (it wins and is saved here), so this runs once.
    location.replace(`${location.pathname}?exam=${encodeURIComponent(saved)}${location.hash}`);
    return;
  }
  if (saved === EXAM.id || CHOOSE) return;
  try { await remote.supabase.auth.updateUser({ data: { exam: EXAM.id } }); } catch {}
}

const mine = (record) => examOf(record) === EXAM.id;

const state = {
  route: 'home',
  publicQuestions: [],
  questionError: '',
  loadError: '',
  store: emptyStore(),
  session: null,
  savedSession: null,
  notice: '',
  accountMessage: '',
  /** Feedback page: { kind, message, email, busy, error, sent, replyTo }. */
  feedback: {},
  /** Inline report on a session question: { id, reason, detail, busy, error, sent }. */
  report: null,
  dailyEmail: null,
  importErrors: [],
  dialog: null,
  authEnabled: false,
  authMode: 'signin',
  examCounts: null,
  providers: null,
  recovery: false,
  user: null,
  syncing: false,
  includePrivate: true,
  drillDomain: '',
  drillTopic: '',
  hideMigration: false,
  allowLeave: false,
  /** Option picked on the landing's sample question, kept across redraws. */
  demoPick: null,
  /** The chosen exam's sample for the landing (data/index/samples/<exam>.json); CISM's is built in. */
  demoSample: null,
  /** Active exam passes from my_entitlements() (migration 011); empty for guests. */
  entitlements: [],
  /** Exam pass waitlist button: '', 'busy', 'joined', 'already', 'guest' or 'error'. */
  waitlist: ''
};

let memoryKey = GUEST_KEY;
let remote = null;
let timer = 0;
/** Same as index.html's <title>, so the landing keeps it after JS runs. */
const LANDING_TITLE = 'Free CISM, CISSP, CISA & Security+ practice questions | SecurityCertPrep';
/** Routes that are part of the app (need the bank); anything else shows the landing. */
// Set when an emailed confirmation, sign-in or reset link brought the visitor here.
const AUTH_BACK = authReturn(location.href);
const APP_ROUTES = new Set(['session', 'practice', 'exam', 'mock', 'drill', 'review', 'srs', 'daily', 'dashboard', 'banks', 'account', 'feedback', 'pass']);
/** Last landing HTML, so a re-render with no change doesn't restart its animations. */
let lastLanding = '';
let adoptPromise = null;

function persist() {
  saveStore(localStorage, state.store, memoryKey);
  localStorage.setItem('cism.practice.activeKey', memoryKey);
}

function cloud(task) {
  if (!remote?.supabase || !state.user) return;
  Promise.resolve(task(remote.supabase, state.user.id)).catch((error) => {
    state.notice = isMissingRelation(error)
      ? 'Saved in this browser. Account sync waits until the attempts table exists.'
      : `Saved in this browser. Sync failed: ${error.message}`;
    const slot = document.getElementById('notice');
    if (slot) {
      slot.hidden = false;
      slot.textContent = state.notice;
    }
  });
}

function catalog(includePrivate = true) {
  const list = state.publicQuestions.map((question) => ({ ...question, bank: EXAM.publicBank }));
  if (!includePrivate) return list;
  for (const bank of state.store.banks.filter(mine)) {
    for (const question of bank.questions) list.push({ ...question, bank: bank.id });
  }
  return list;
}

function topicSummary(questions) {
  const map = new Map();
  for (const question of questions) {
    const topic = question.topic || 'Untagged';
    if (!map.has(topic)) map.set(topic, { topic, domain: question.domain, n: 0 });
    map.get(topic).n += 1;
  }
  return [...map.values()].sort((a, b) => (a.domain || 9) - (b.domain || 9) || a.topic.localeCompare(b.topic));
}

function migrationDelta() {
  if (!state.user) return null;
  const guest = loadStore(localStorage, GUEST_KEY);
  const delta = guestDelta(guest, state.store);
  return deltaCount(delta) ? delta : null;
}

function currentRoute() {
  const raw = (location.hash || '#/').replace(/^#\/?/, '');
  const name = raw.split('?')[0];
  return name || 'home';
}

function mockLive() {
  return Boolean(state.session && state.session.mode === 'mock' && state.session.phase !== 'summary');
}

function saveLive() {
  if (!state.session || state.session.phase === 'summary') {
    sessionStorage.removeItem(LIVE);
    state.savedSession = null;
    return;
  }
  sessionStorage.setItem(LIVE, JSON.stringify(state.session));
}

function loadLive() {
  try {
    const raw = sessionStorage.getItem(LIVE);
    if (!raw) return null;
    const session = JSON.parse(raw);
    if (!session || !Array.isArray(session.questions)) return null;
    return session;
  } catch {
    return null;
  }
}

function model() {
  const all = catalog(true);
  const active = catalog(state.includePrivate);
  const seen = new Set(state.store.attempts.filter((attempt) => attempt.bank === EXAM.publicBank).map((attempt) => attempt.questionId));
  const publicTopics = topicSummary(state.publicQuestions).map((topic) => {
    const rows = state.publicQuestions.filter((question) => question.topic === topic.topic);
    return { ...topic, total: rows.length, seen: rows.filter((question) => seen.has(question.id)).length };
  });
  const domainCounts = Object.fromEntries(DOMAINS.map((domain) => [domain.id, 0]));
  for (const question of all) {
    if (domainCounts[question.domain] != null) domainCounts[question.domain] += 1;
  }
  let drillPool = active.slice();
  if (state.drillDomain) drillPool = drillPool.filter((question) => String(question.domain) === String(state.drillDomain));
  const drillTopics = topicSummary(drillPool);
  if (state.drillTopic) drillPool = drillPool.filter((question) => question.topic === state.drillTopic);
  const delta = migrationDelta();
  const attempts = state.store.attempts.filter(mine);
  const notebook = mistakeNotebook(active, attempts);
  const today = dayKey(new Date());
  const examDate = state.store.examDates[EXAM.id] || '';
  return {
    stats: summarize({
      attempts,
      sessions: state.store.sessions.filter(mine),
      questions: all,
      now: new Date()
    }),
    publicTopics,
    domainCounts,
    topics: topicSummary(active),
    questionCount: active.length,
    includePrivate: state.includePrivate,
    missed: notebook.length,
    notebook,
    plan: state.route === 'practice' || state.route === 'exam' ? studyPlan(active, { ...state.store, attempts }, dayKey(new Date())) : null,
    examDate,
    goal: examDate && ['practice','exam'].includes(state.route) ? coverageGoal(active, attempts, today, examDate) : null,
    unseen: ['practice', 'exam', 'mock'].includes(state.route) ? unseenPool(active, attempts).length : 0,
    due: srsQueue(all, state.store, Date.now(), 0).length,
    srsReady: srsQueue(all, state.store, Date.now(), 10).length,
    ready: srsQueue(all, state.store, Date.now(), 10).length,
    daily: readDailyStreak(localStorage, EXAM.id),
    resume: state.savedSession && !state.session ? state.savedSession.label : '',
    today,
    drillDomain: state.drillDomain,
    drillTopic: state.drillTopic,
    topicsForDrill: drillTopics,
    pool: drillPool.length,
    banks: state.store.banks.filter(mine),
    importErrors: state.importErrors,
    publicCount: state.publicQuestions.length,
    authEnabled: state.authEnabled,
    authMode: state.authMode,
    providers: state.providers,
    recovery: state.recovery,
    user: state.user,
    accountMessage: state.accountMessage,
    dailyEmail: state.dailyEmail,
    feedback: state.feedback,
    reportRef: reportRef(),
    exam: EXAM,
    migration: delta,
    progress: summarizeProgress({
      attempts: state.store.attempts,
      questions: all,
      domains: DOMAINS,
      now: new Date(),
      exam: EXAM.id
    }),
    premium: isPremium(EXAM.id, localStorage, state.entitlements),
    pass: passFor(EXAM.id, state.entitlements),
    waitlist: state.waitlist,
    userEmail: state.user?.email || '',
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
  };
}

/** Landing sections fade up once as they scroll into view. */
function armReveal() {
  const items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    items.forEach((el) => el.classList.add('in'));
    return;
  }
  const seen = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('in');
      seen.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -8% 0px' });
  items.forEach((el) => seen.observe(el));
}

function render() {
  const root = document.getElementById('app');
  if (!root) return;
  if (state.loadError) {
    root.innerHTML = `<div class="app"><h1>The question bank didn’t load.</h1><p>${esc(state.loadError)}</p></div>`;
    return;
  }
  const data = model();
  const route = state.route;
  let body;
  let landing = '';
  if (route === 'session' && state.session && needsBody(currentQuestion(state.session))) {
    body = viewQuestionLoading(state.questionError);
    if (!state.questionError) void fillCurrent();
  } else if (route === 'session' && state.session) {
    body = viewSession(state.session, Date.now(), state.report);
    void fillCurrent();
  }
  else if ((route === 'practice' || route === 'exam') && !CHOOSE) body = viewPractice(data);
  else if (route === 'mock') body = viewMock(data);
  else if (route === 'drill') body = viewDrill({ ...data, topics: data.topicsForDrill });
  else if (route === 'review') body = viewReview(data);
  else if (route === 'srs') body = viewSrs(data);
  else if (route === 'daily') body = viewDaily(data);
  else if (route === 'dashboard') body = viewDashboard(data);
  else if (route === 'banks') body = viewBanks(data);
  else if (route === 'account') body = viewAccount(data);
  else if (route === 'feedback') body = viewFeedback(data);
  else if (route === 'pass') body = viewPass(data);
  else {
    body = viewChooseExam(EXAM.id, CHOOSE, state.examCounts, state.demoSample);
    landing = CHOOSE ? 'first' : 'again';
  }
  // Until the bank and sign-in have loaded, only the landing page (which needs neither) is drawn.
  if (!state.ready && (!landing || route === 'session')) return;
  const html = shell({
    route,
    body,
    user: state.user,
    authEnabled: state.authEnabled,
    syncing: state.syncing,
    notice: state.notice,
    migration: data.migration && !state.hideMigration,
    dialog: state.dialog,
    landing
  });
  document.title = landing ? LANDING_TITLE : `${EXAM.name} practice questions · SecurityCertPrep`;
  if (landing && html === lastLanding) return;
  lastLanding = landing ? html : '';
  root.innerHTML = html;
  if (landing) armReveal();
  // Loading the bank after the first tap redraws the landing; keep a sample answer already given.
  const demo = landing && state.demoPick != null && root.querySelector('.demo');
  if (demo) showDemoAnswer(demo, state.demoPick);
  trackView(EXAM.id, landing ? 'home' : route);
  armTimer();
}

/** Public questions arrive one at a time from Supabase get_question(); the browser never has the whole bank. */
const bodies = new Map();
function needsBody(question) {
  return Boolean(question) && question.bank === EXAM.publicBank && question.stem == null;
}

const LOCAL_DEV = ['localhost', '127.0.0.1'].includes(location.hostname);
let localBank = null;
async function requestQuestion(id) {
  if (LOCAL_DEV) {
    // Local development reads the bank checked out from the private repo into data/.
    localBank ||= fetch(new URL(`../${EXAM.data}`, import.meta.url)).then((res) => res.json());
    const found = ((await localBank).questions || []).find((question) => String(question.id) === String(id));
    if (!found) throw new Error('This question is no longer in the bank.');
    return found;
  }
  const res = await fetch(`${CONFIG.supabaseUrl}/rest/v1/rpc/get_question`, {
    method: 'POST',
    headers: { apikey: CONFIG.supabaseAnonKey, authorization: `Bearer ${CONFIG.supabaseAnonKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ p_exam: EXAM.id, p_id: String(id) })
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(/rate_limited/.test(text)
      ? 'You have opened a lot of questions in a short time. Wait a minute, then try again.'
      : `The question didn’t load (HTTP ${res.status}). Check your connection and try again.`);
  }
  const body = await res.json();
  if (!body) throw new Error('This question is no longer in the bank.');
  return body;
}

function fetchQuestion(id) {
  const key = String(id);
  if (!bodies.has(key)) {
    const pending = requestQuestion(id);
    bodies.set(key, pending);
    pending.catch(() => bodies.delete(key));
  }
  return bodies.get(key);
}

/** Loads the current question if needed, and the next one in the background. */
async function fillCurrent() {
  const session = state.session;
  if (!session || session.phase === 'summary') return;
  const next = session.questions[session.index + 1];
  const question = currentQuestion(session);
  if (!needsBody(question)) {
    if (needsBody(next)) fetchQuestion(next.id).catch(() => {});
    return;
  }
  try {
    const body = await fetchQuestion(question.id);
    const live = state.session;
    if (!live || live.id !== session.id) return;
    const at = live.questions.findIndex((row) => row.id === question.id && row.bank === question.bank);
    if (at < 0 || !needsBody(live.questions[at])) return;
    state.session = { ...live, questions: live.questions.map((row, i) => (i === at ? { ...body, bank: row.bank } : row)), qStarted: at === live.index ? Date.now() : live.qStarted };
    // Keep it for this visit, so the dashboard can show the trap for repeated misses.
    state.publicQuestions = state.publicQuestions.map((row) => (row.id === question.id ? { ...body, bank: row.bank } : row));
    saveLive();
  } catch (error) {
    state.questionError = error.message;
  }
  render();
}

function readInclude() {
  const box = document.getElementById('include-private');
  if (box) state.includePrivate = box.checked;
}

function openSession(session) {
  state.session = session;
  state.savedSession = null;
  state.notice = '';
  state.questionError = '';
  state.route = 'session';
  saveLive();
  if (currentRoute() !== 'session') location.hash = '#/session';
  else render();
}

function begin(mode, extra = {}) {
  readInclude();
  const source = extra.questions || catalog(state.includePrivate);
  const questions = buildQueue({
    mode,
    questions: source,
    topic: extra.topic || '',
    domain: extra.domain || '',
    store: state.store,
    limit: extra.limit,
    seed: extra.seed || dayKey(new Date()),
    now: Date.now()
  });
  if (!questions.length) {
    state.notice = 'No questions match that set yet.';
    render();
    return;
  }
  const labels = {
    practice: extra.topic ? `Practice · ${extra.topic}` : (extra.label || 'Practice'),
    drill: extra.label || (extra.topic ? `Drill · ${extra.topic}` : 'Drill'),
    mock: extra.label || 'Mock',
    review: 'Review missed',
    srs: 'Spaced repetition',
    daily: 'Quick practice'
  };
  openSession(createSession({
    mode,
    questions,
    label: labels[mode] || mode,
    allottedMs: mode === 'mock' ? mockAllottedMs(questions.length) : null
  }));
}

function remember(attempt, grade) {
  if (!attempt) return;
  attempt = { ...attempt, exam: EXAM.id };
  const key = `${attempt.bank}:${attempt.questionId}`;
  const previous = state.store;
  state.store = withAttempt(state.store, attempt);
  if (state.store === previous) return;
  state.store = scheduleAttempt(state.store, attempt, grade);
  persist();
  for (const event of answerMilestones(previous.attempts.filter(mine), attempt)) {
    trackEvent(event, { exam: EXAM.id });
  }
  const card = state.store.srs[key];
  cloud(async (supabase, userId) => {
    await pushAttempt(supabase, attempt, userId);
    if (card) await pushSrs(supabase, key, card, userId);
  });
}

function finishMock(session) {
  if (state.store.sessions.some((row) => row.id === session.id)) return;
  const correct = session.log.filter((attempt) => attempt.correct).length;
  const record = {
    id: session.id,
    mode: 'mock',
    label: session.label,
    startedAt: new Date(session.startedAt).toISOString(),
    finishedAt: new Date(session.finishedAt || Date.now()).toISOString(),
    questionCount: session.questions.length,
    correct,
    timeMs: (session.finishedAt || Date.now()) - session.startedAt,
    allottedMs: session.allottedMs,
    bank: 'mixed',
    exam: EXAM.id
  };
  state.store = withSession(state.store, record);
  persist();
  trackEvent('mock-finished', { exam: EXAM.id, questions: session.questions.length });
  sessionStorage.removeItem(LIVE);
  cloud(async (supabase, userId) => {
    await pushSession(supabase, record, userId);
  });
}

function endMock() {
  if (!state.session || state.session.phase === 'summary') return;
  state.dialog = null;
  const closed = closeMock(state.session);
  for (const attempt of closed.attempts) remember(attempt);
  state.session = closed.session;
  finishMock(state.session);
  saveLive();
  render();
}

function discardSession() {
  state.session = null;
  state.savedSession = null;
  sessionStorage.removeItem(LIVE);
}

function armTimer() {
  clearInterval(timer);
  timer = 0;
  if (!mockLive()) return;
  timer = window.setInterval(() => {
    if (!mockLive()) return;
    const left = remainingMs(state.session);
    const clockEl = document.getElementById('clock');
    if (clockEl) clockEl.textContent = formatClock(left);
    if (left <= 0) {
      clearInterval(timer);
      endMock();
    }
  }, 250);
}

function formatClock(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function ask(dialog) {
  state.dialog = dialog;
  render();
}

async function migrateGuest() {
  const delta = migrationDelta();
  if (!delta || !state.user) return;
  const clearBox = document.getElementById('clear-guest');
  const shouldClear = Boolean(clearBox && clearBox.checked);
  try {
    if (remote?.supabase) await pushDelta(remote.supabase, delta, state.user.id);
    state.store = applyDelta(state.store, delta);
    persist();
    if (shouldClear) saveStore(localStorage, { ...emptyStore(), migratedTo: state.user.id }, GUEST_KEY);
    state.notice = 'Guest progress is saved to your account.';
    state.hideMigration = true;
    state.accountMessage = '';
  } catch (error) {
    state.accountMessage = error.message;
  }
  render();
}

async function adopt(session) {
  const user = session?.user || null;
  if (!user) {
    if (!state.user) return;
    state.user = null;
    state.hideMigration = false;
    state.dailyEmail = null;
    state.entitlements = [];
    memoryKey = GUEST_KEY;
    state.store = loadStore(localStorage, memoryKey);
    render();
    return;
  }
  if (state.user?.id === user.id) {
    state.user = user;
    return;
  }
  if (adoptPromise) return adoptPromise;
  adoptPromise = doAdopt(user).finally(() => {
    adoptPromise = null;
  });
  return adoptPromise;
}

async function doAdopt(user) {
  state.user = user;
  void syncExamChoice(user);
  loadDailyEmail();
  void loadEntitlements();
  memoryKey = userKey(user.id);
  const local = loadStore(localStorage, memoryKey);
  state.syncing = true;
  render();
  try {
    const remoteStore = await pullAll(remote.supabase);
    const extra = guestDelta(local, remoteStore);
    state.store = mergeStores(remoteStore, local);
    persist();
    if (deltaCount(extra)) await pushDelta(remote.supabase, extra, user.id);
    state.accountMessage = '';
  } catch (error) {
    state.store = loadStore(localStorage, memoryKey);
    state.accountMessage = isMissingRelation(error)
      ? 'Signed in. Answer history stays in this browser until the attempts table exists.'
      : error.message;
  } finally {
    state.syncing = false;
    render();
  }
}

// Exam passes (supabase/migrations/011_exam_pass.sql). Until 011 runs the call fails and nobody has a pass.
async function loadEntitlements() {
  if (!remote?.supabase || !state.user) return;
  const { data, error } = await remote.supabase.rpc('my_entitlements');
  state.entitlements = error || !Array.isArray(data) ? [] : data;
  render();
}

/** Counts every click in Umami; signed-in people are also added to pass_waitlist so we can email them. */
async function joinWaitlist() {
  if (state.waitlist === 'busy') return;
  trackEvent('pass-waitlist', { exam: EXAM.id, signedIn: Boolean(state.user) });
  if (!remote?.supabase || !state.user) {
    state.waitlist = 'guest';
    render();
    return;
  }
  state.waitlist = 'busy';
  render();
  const { data, error } = await remote.supabase.rpc('join_pass_waitlist', { p_exam: EXAM.id });
  state.waitlist = error ? 'error' : (data === 'already' ? 'already' : 'joined');
  render();
}

// The daily email switch on the Account page (supabase/migrations/006_account_daily_email.sql).
// If the functions are not there yet the panel stays hidden.
async function loadDailyEmail() {
  if (!remote?.supabase || !state.user) return;
  const { data, error } = await remote.supabase.rpc('my_daily_email');
  state.dailyEmail = error || !Array.isArray(data) ? null : data;
  render();
}

async function setDailyEmail(on) {
  if (!remote?.supabase || !state.user) return;
  const before = state.dailyEmail;
  state.dailyEmail = 'busy';
  render();
  const { data, error } = await remote.supabase.rpc('set_my_daily_email', { p_exam: EXAM.id, p_on: on });
  state.dailyEmail = error || !Array.isArray(data) ? before : data;
  state.accountMessage = error
    ? 'Could not change the daily email. Try again in a minute.'
    : on ? `Daily ${EXAM.name} email is on. The first question arrives at 07:00 Amsterdam time.` : `Daily ${EXAM.name} email is off.`;
  render();
}

// The Feedback page (supabase/migrations/008_feedback.sql). Guests can send it too.
/** #/feedback?report=<question id> opens the Feedback page about one question (daily and answer pages link here). */
function reportRef() {
  const query = (location.hash.split('?')[1] || '');
  return (new URLSearchParams(query).get('report') || '').slice(0, 80);
}

/** Sends one message through send_feedback; returns '' or an error to show. */
async function postFeedback({ kind, message, email, page }) {
  await ensureLoaded();
  if (!remote?.supabase) return 'Could not send it. Try again in a minute, or email hello@securitycertprep.com.';
  const { data, error } = await remote.supabase.rpc('send_feedback', {
    p_kind: kind,
    p_message: message,
    p_email: email || null,
    p_exam: EXAM.id,
    p_page: page
  });
  if (!error && data === 'sent') return '';
  if (data === 'invalid') return 'Check your message and email address, then send it again.';
  if (/rate_limited/.test(error?.message || '')) return 'That’s a lot of messages in one hour. Try again later, or email hello@securitycertprep.com.';
  return 'Could not send it. Try again in a minute, or email hello@securitycertprep.com.';
}

async function sendFeedback(fields) {
  const about = reportRef();
  const draft = {
    kind: String(fields.get('kind') || 'other'),
    message: String(fields.get('message') || '').trim(),
    email: String(fields.get('email') || '').trim()
  };
  state.feedback = { ...draft, busy: true };
  render();
  const error = await postFeedback({
    ...draft,
    message: about ? `${draft.message}\n\nQuestion ${about} (${EXAM.name})` : draft.message,
    page: about ? `question ${about}` : location.pathname
  });
  state.feedback = error ? { ...draft, error } : { sent: true, replyTo: draft.email };
  if (!error) trackEvent('feedback-sent', { exam: EXAM.id, kind: draft.kind });
  render();
}

// The Report link under each session question (same feedback table, kind 'question').
async function sendReport(fields) {
  const question = state.session && currentQuestion(state.session);
  if (!question || !state.report || state.report.id !== question.id) return;
  const reason = String(fields.get('reason') || '');
  const detail = String(fields.get('detail') || '').trim();
  state.report = { ...state.report, reason, detail, busy: true, error: '' };
  render();
  const error = await postFeedback({
    kind: 'question',
    message: `${REPORT_REASONS[reason] || 'Something else'}${detail ? `: ${detail}` : ''}\n\nQuestion ${question.id} (${EXAM.name}): ${String(question.stem || '').slice(0, 300)}`,
    email: state.user?.email || '',
    page: `question ${question.id}`
  });
  if (state.report?.id !== question.id) return;
  state.report = error ? { ...state.report, busy: false, error } : { id: question.id, sent: true };
  if (!error) trackEvent('question-reported', { exam: EXAM.id, reason });
  render();
}

function download(filename, value) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function onFile(input) {
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) {
    state.importErrors = ['That file is larger than 2 MB.'];
    render();
    return;
  }
  const text = await file.text();
  if (input.dataset.act === 'restore') {
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      state.importErrors = ['That file is not valid JSON.'];
      render();
      return;
    }
    const parsed = payloadToDelta(payload);
    if (parsed.error) {
      state.importErrors = [parsed.error];
      render();
      return;
    }
    state.store = applyDelta(state.store, parsed.delta);
    persist();
    state.importErrors = [];
    state.notice = 'Export merged into this profile.';
    cloud(async (supabase, userId) => pushDelta(supabase, parsed.delta, userId));
    render();
    return;
  }
  const parsed = parseBankFile(file.name, text);
  const nameInput = document.getElementById('bank-name');
  if (parsed.errors.length || !parsed.questions.length) {
    state.importErrors = parsed.errors.length ? parsed.errors : ['No questions found in that file.'];
    render();
    return;
  }
  const id = uid();
  const bank = {
    id,
    name: (nameInput && nameInput.value.trim()) || parsed.name || 'Imported bank',
    exam: EXAM.id,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    questions: parsed.questions.map((question) => ({ ...question, bank: id }))
  };
  state.store = withBank(state.store, bank);
  persist();
  state.importErrors = [];
  state.notice = `Imported “${bank.name}” (${bank.questions.length}). It stays private to you.`;
  cloud(async (supabase, userId) => pushBank(supabase, bank, userId));
  render();
}

function leaveTo(href) {
  state.allowLeave = true;
  if (href.startsWith('#')) location.hash = href;
  else location.assign(href);
}

/** Mock score as plain text: the native share sheet on phones, the clipboard elsewhere. */
async function shareScore(button) {
  const text = `I scored ${button.dataset.score}% on a ${button.dataset.total}-question ${EXAM.name} practice mock. Free practice questions: ${location.origin}/${EXAM.id}/`;
  try {
    if (navigator.share) await navigator.share({ text });
    else {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied. Paste it anywhere.';
    }
    trackEvent('score-shared', { exam: EXAM.id });
  } catch { /* cancelled */ }
}

/** Marks the landing's sample question as answered; re-applied after a redraw. */
function showDemoAnswer(demo, picked) {
  const answer = Number(demo.dataset.answer);
  demo.classList.add('answered');
  demo.querySelectorAll('.demo-opt').forEach((opt) => {
    const i = Number(opt.dataset.i);
    opt.disabled = true;
    if (i === answer) opt.classList.add('is-right');
    else if (i === picked) opt.classList.add('is-wrong');
  });
  const why = demo.querySelector('.demo-why');
  why.querySelector('.demo-verdict').textContent = picked === answer ? demo.dataset.right : demo.dataset.wrong;
  why.hidden = false;
}

function onClick(event) {
  const link = event.target.closest('a[href]');
  if (link?.dataset.track) trackEvent(link.dataset.track, link.dataset.exam ? { exam: link.dataset.exam } : undefined);
  if (link && mockLive() && !state.dialog) {
    const href = link.getAttribute('href') || '';
    if (href.startsWith('#') || href.includes('daily/')) {
      event.preventDefault();
      ask({
        type: 'leave',
        href,
        title: 'Leave the mock?',
        body: 'Score it now and unanswered questions count as incorrect, leave with only the answers you already submitted, or keep going.',
        actions: [
          { id: 'stay', label: 'Keep going', kind: 'primary' },
          { id: 'score', label: 'Score now', kind: 'rose' },
          { id: 'discard', label: 'Leave without scoring the rest', kind: 'ghost' }
        ]
      });
      return;
    }
  }
  const button = event.target.closest('[data-act]');
  if (!button) return;
  const act = button.dataset.act;
  if (act === 'scroll') {
    const target = document.getElementById(button.dataset.to);
    if (target) target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  } else if (act === 'demo-pick') {
    const demo = button.closest('.demo');
    if (!demo || demo.classList.contains('answered')) return;
    state.demoPick = Number(button.dataset.i);
    showDemoAnswer(demo, state.demoPick);
    trackEvent('demo-answer', { correct: state.demoPick === Number(demo.dataset.answer) });
  } else if (act === 'join-waitlist') {
    void joinWaitlist();
  } else if (act === 'share-score') {
    void shareScore(button);
  } else if (act === 'pick-exam') {
    if (mockLive() || !examById(button.dataset.exam)) return;
    trackEvent('exam-picked', { exam: button.dataset.exam });
    try { localStorage.setItem(EXAM_KEY, button.dataset.exam); } catch {}
    location.assign(`${location.pathname}?exam=${encodeURIComponent(button.dataset.exam)}#/practice`);
  } else if (act === 'retry-mistake') {
    const questions = catalog(state.includePrivate).filter(q =>
      q.bank === button.dataset.bank && String(q.id) === button.dataset.question);
    begin('review', { questions });
  } else if (act === 'focus-practice') {
    if (!isPremium(EXAM.id, localStorage, state.entitlements)) return;
    const questions = focusQuestions(catalog(true), state.store.attempts.filter(mine), model().progress);
    if (!questions.length) {
      state.notice = 'No focus questions yet. Miss one, or answer five in a domain.';
      render();
      return;
    }
    begin('drill', { questions, limit: questions.length, label: 'Focus areas' });
  } else if (act === 'start') {
    const mode = button.dataset.mode || 'practice';
    begin(mode, {
      topic: button.dataset.topic || '',
      domain: button.dataset.domain || '',
      limit: mode === 'drill' ? 10 : (mode === 'srs' ? 10 : undefined)
    });
  } else if (act === 'remove-exam-date') {
    delete state.store.examDates[EXAM.id];
    persist();
    render();
  } else if (act === 'coverage-goal') {
    const questions = model().goal?.items;
    if (!questions?.length) return render();
    trackEvent('coverage-start', { exam: EXAM.id });
    openSession(createSession({ mode: 'drill', questions, label: 'Daily coverage' }));
  } else if (act === 'study-plan') {
    trackEvent('study-plan-start', { exam: EXAM.id });
    const { questions } = model().plan;
    if (questions.length) openSession(createSession({ mode: 'drill', questions, label: 'My study plan' }));
  } else if (act === 'start-mock') {
    if (button.dataset.preset !== 'quick' && !isPremium(EXAM.id, localStorage, state.entitlements)) {
      location.hash = '#/pass';
      return;
    }
    readInclude();
    const pool = catalog(state.includePrivate);
    if (button.dataset.preset === 'unseen' || button.dataset.preset === 'unseen-full') {
      const questions = unseenPool(pool, state.store.attempts.filter(mine));
      const limit = button.dataset.preset === 'unseen' ? 25 : EXAM_QUESTIONS;
      if (questions.length >= limit) begin('mock', { questions, limit, label: 'Unseen mock' });
      return;
    }
    const full = button.dataset.preset === 'full';
    const count = Math.min(full ? EXAM_QUESTIONS : 25, pool.length);
    begin('mock', { limit: count, label: full ? 'Full mock' : 'Quick mock' });
  } else if (act === 'start-drill') {
    readInclude();
    const domain = document.getElementById('drill-domain')?.value || state.drillDomain;
    const topic = document.getElementById('drill-topic')?.value || '';
    state.drillDomain = domain;
    state.drillTopic = topic;
    begin('drill', { domain, topic, limit: 10 });
  } else if (act === 'practice-bank') {
    const bank = state.store.banks.find((item) => item.id === button.dataset.bank);
    if (!bank) return;
    begin('practice', {
      questions: bank.questions.map((question) => ({ ...question, bank: bank.id })),
      label: bank.name
    });
  } else if (act === 'retry-question') {
    state.questionError = '';
    render();
  } else if (act === 'pick') {
    if (!state.session || state.session.phase !== 'ask') return;
    state.session = selectOption(state.session, button.dataset.i);
    saveLive();
    render();
  } else if (act === 'check') {
    const result = checkAnswer(state.session);
    if (!result.attempt) return;
    remember(result.attempt);
    state.session = result.session;
    saveLive();
    render();
    document.querySelector('.feedback')?.scrollIntoView({ block: 'nearest' });
  } else if (act === 'next') {
    state.session = continueSession(state.session);
    saveLive();
    render();
  } else if (act === 'mock-next') {
    const result = nextMock(state.session);
    if (!result.attempt) return;
    remember(result.attempt);
    state.session = result.session;
    if (state.session.phase === 'summary') finishMock(state.session);
    saveLive();
    render();
  } else if (act === 'rate') {
    const last = state.session?.log.at(-1);
    if (last) {
      const key = `${last.bank}:${last.questionId}`;
      state.store = scheduleAttempt(state.store, last, button.dataset.grade);
      persist();
      const card = state.store.srs[key];
      if (card) cloud(async (supabase, userId) => pushSrs(supabase, key, card, userId));
    }
    state.session = continueSession(state.session);
    saveLive();
    render();
  } else if (act === 'end-mock') {
    ask({
      type: 'end-mock',
      title: 'End the exam?',
      body: 'Unanswered questions are marked incorrect. Questions you already submitted stay as they are.',
      actions: [
        { id: 'stay', label: 'Keep going', kind: 'primary' },
        { id: 'score', label: 'Score now', kind: 'rose' }
      ]
    });
  } else if (act === 'resume') {
    if (!state.savedSession) return;
    state.session = state.savedSession;
    state.savedSession = null;
    if (state.session.mode === 'mock' && state.session.phase !== 'summary' && remainingMs(state.session) <= 0) {
      endMock();
    }
    openSession(state.session);
  } else if (act === 'discard') {
    discardSession();
    render();
  } else if (act === 'dialog') {
    const dialog = state.dialog;
    const choice = button.dataset.choice;
    state.dialog = null;
    if (!dialog || choice === 'stay') {
      render();
      return;
    }
    if (dialog.type === 'end-mock' && choice === 'score') endMock();
    else if (dialog.type === 'leave' && choice === 'score') {
      endMock();
      leaveTo(dialog.href);
    } else if (dialog.type === 'leave' && choice === 'discard') {
      discardSession();
      leaveTo(dialog.href);
    } else if (dialog.type === 'clear' && choice === 'yes') {
      state.store = emptyStore();
      persist();
      state.notice = 'Practice data on this browser was erased.';
      render();
    } else if (dialog.type === 'delete-bank' && choice === 'yes') {
      state.store = withoutBank(state.store, dialog.bankId);
      persist();
      state.notice = 'Private bank deleted. Past attempts stay in your history.';
      cloud(async (supabase) => deleteBankRemote(supabase, dialog.bankId));
      render();
    } else if (dialog.type === 'delete-cloud' && choice === 'yes') {
      wipeCloud();
    } else if (dialog.type === 'delete-progress' && choice === 'yes') {
      void deleteProgress();
    } else render();
  } else if (act === 'migrate') {
    migrateGuest();
  } else if (act === 'dismiss-migrate') {
    state.hideMigration = true;
    render();
  } else if (act === 'export') {
    download('cism-practice-export.json', exportPayload(state.store));
  } else if (act === 'delete-bank') {
    ask({
      type: 'delete-bank',
      bankId: button.dataset.bank,
      title: 'Delete this private bank?',
      body: 'The questions are removed from this profile. Attempts you already made stay in your history. This does not affect anyone else.',
      actions: [
        { id: 'no', label: 'Keep it', kind: 'primary' },
        { id: 'yes', label: 'Delete bank', kind: 'bad' }
      ]
    });
  } else if (act === 'clear-guest') {
    ask({
      type: 'clear',
      title: 'Erase practice data on this browser?',
      body: 'Attempts, mocks, spaced repetition, and private banks stored here will be removed. A signed-in copy in Supabase is not touched from this screen.',
      actions: [
        { id: 'no', label: 'Cancel', kind: 'primary' },
        { id: 'yes', label: 'Erase', kind: 'bad' }
      ]
    });
  } else if (act === 'delete-progress') {
    ask({
      type: 'delete-progress',
      title: `Delete ${EXAM.name} answer history?`,
      body: 'This removes your answers for this exam from this browser. If you are signed in, it also deletes those rows from your account. Other exams, private banks, mock summaries, and spaced repetition stay. Nobody else’s data is affected.',
      actions: [
        { id: 'no', label: 'Keep it', kind: 'primary' },
        { id: 'yes', label: 'Delete my progress data', kind: 'bad' }
      ]
    });
  } else if (act === 'delete-cloud') {
    ask({
      type: 'delete-cloud',
      title: 'Delete cloud data?',
      body: 'This removes your attempts, mocks, private banks, and spaced-repetition rows from the connected project. The copy in this browser is cleared too.',
      actions: [
        { id: 'no', label: 'Cancel', kind: 'primary' },
        { id: 'yes', label: 'Delete cloud data', kind: 'bad' }
      ]
    });
  } else if (act === 'daily-email') {
    setDailyEmail(button.dataset.on === '1');
  } else if (act === 'report-open') {
    const question = state.session && currentQuestion(state.session);
    if (!question) return;
    state.report = { id: question.id };
    render();
    document.querySelector('.report-form select')?.focus({ preventScroll: true });
  } else if (act === 'report-cancel') {
    state.report = null;
    render();
  } else if (act === 'feedback-again') {
    state.feedback = {};
    render();
  } else if (act === 'sign-out') {
    remote?.supabase.auth.signOut();
  } else if (act === 'oauth') {
    signInWith(button.dataset.provider);
  } else if (act === 'auth-mode') {
    state.authMode = button.dataset.mode;
    state.accountMessage = '';
    render();
  }
}

async function signInWith(provider) {
  if (!remote?.supabase) return;
  const { error } = await remote.supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: redirectTo() }
  });
  if (error) {
    state.accountMessage = error.message;
    render();
  }
}

async function deleteProgress() {
  const examId = EXAM.id;
  let cloudNote = '';
  if (remote?.supabase && state.user) {
    try {
      await deleteAttemptsRemote(remote.supabase, state.user.id, examId);
      cloudNote = ' and your account';
    } catch (error) {
      if (!isMissingRelation(error)) {
        state.accountMessage = error.message;
        state.notice = 'Account answer history was not deleted. The copy in this browser is unchanged.';
        render();
        return;
      }
      cloudNote = '. The account table is not there yet, so nothing was removed in the cloud';
    }
  }
  state.store = {
    ...state.store,
    attempts: state.store.attempts.filter((row) => examOf(row) !== examId)
  };
  persist();
  state.notice = `Answer history for ${EXAM.name} was deleted from this browser${cloudNote}.`;
  render();
}

async function wipeCloud() {
  if (!remote?.supabase || !state.user) return;
  try {
    await deleteAllRemote(remote.supabase, state.user.id);
    state.store = emptyStore();
    persist();
    state.notice = 'Cloud data deleted.';
  } catch (error) {
    state.accountMessage = error.message;
  }
  render();
}

function onChange(event) {
  const target = event.target;
  if (target.name === 'confidence' && state.session?.phase === 'ask') {
    state.session.confidence = target.value || null;
    saveLive();
    return;
  }
  if (target.id === 'exam-select') {
    if (mockLive() || !examById(target.value)) return;
    try { localStorage.setItem(EXAM_KEY, target.value); } catch {}
    location.assign(`${location.pathname}?exam=${encodeURIComponent(target.value)}#/practice`);
    return;
  }
  if (target.id === 'include-private') {
    state.includePrivate = target.checked;
    render();
  } else if (target.id === 'drill-domain') {
    state.drillDomain = target.value;
    state.drillTopic = '';
    render();
  } else if (target.id === 'drill-topic') {
    state.drillTopic = target.value;
    render();
  } else if (target.dataset.act === 'import-bank' || target.dataset.act === 'restore') {
    onFile(target);
  }
}

async function onSubmit(event) {
  const form = event.target.closest('form[data-act]');
  if (!form) return;
  event.preventDefault();
  if (form.dataset.act === 'exam-date') {
    const date = form.elements.examDate.value;
    if (!date || date < dayKey(new Date())) return;
    state.store.examDates[EXAM.id] = date;
    trackEvent('exam-date-set', { exam: EXAM.id });
    persist();
    render();
    return;
  }
  if (form.dataset.act === 'feedback') return sendFeedback(new FormData(form));
  if (form.dataset.act === 'report') return sendReport(new FormData(form));
  if (!remote?.supabase) return;
  const fields = new FormData(form);
  const email = String(fields.get('email') || '').trim();
  const password = String(fields.get('password') || '');
  const auth = remote.supabase.auth;
  let error = null;
  let message = '';
  const act = form.dataset.act;
  if (act === 'magic') {
    ({ error } = await auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo() } }));
    message = 'Check your email for the sign-in link. It expires after a short while.';
  } else if (act === 'signin') {
    ({ error } = await auth.signInWithPassword({ email, password }));
    message = 'Signed in.';
  } else if (act === 'signup') {
    const result = await auth.signUp({ email, password, options: { emailRedirectTo: redirectTo() } });
    error = result.error;
    message = result.data?.session ? 'Account created. You are signed in.' : 'Account created. Check your email to confirm it, then sign in.';
  } else if (act === 'reset') {
    ({ error } = await auth.resetPasswordForEmail(email, { redirectTo: redirectTo() }));
    message = 'If that address has an account, a reset link is on its way.';
  } else if (act === 'new-password') {
    ({ error } = await auth.updateUser({ password }));
    message = 'Password updated.';
    if (!error) state.recovery = false;
  } else return;
  if (!error && act !== 'new-password') trackEvent('sign-in-requested', { exam: EXAM.id, method: act });
  state.accountMessage = error ? error.message : message;
  render();
}

function onKey(event) {
  if (event.target.closest('input, textarea, select')) return;
  if (!state.session || state.session.phase !== 'ask') return;
  const index = '1234'.indexOf(event.key);
  if (index >= 0) {
    event.preventDefault();
    state.session = selectOption(state.session, index);
    saveLive();
    render();
  } else if (event.key === 'Enter') {
    event.preventDefault();
    if (state.session.mode === 'mock') {
      const result = nextMock(state.session);
      if (!result.attempt) return;
      remember(result.attempt);
      state.session = result.session;
      if (state.session.phase === 'summary') finishMock(state.session);
      saveLive();
      render();
    } else {
      const result = checkAnswer(state.session);
      if (!result.attempt) return;
      remember(result.attempt);
      state.session = result.session;
      saveLive();
      render();
    }
  }
}

function onHash() {
  if (!state.ready) void ensureLoaded();
  const route = currentRoute();
  if (mockLive() && route !== 'session' && !state.allowLeave) {
    const href = location.hash || '#/';
    history.pushState(null, '', '#/session');
    ask({
      type: 'leave',
      href,
      title: 'Leave the mock?',
      body: 'Score it now and unanswered questions count as incorrect, leave with only the answers you already submitted, or keep going.',
      actions: [
        { id: 'stay', label: 'Keep going', kind: 'primary' },
        { id: 'score', label: 'Score now', kind: 'rose' },
        { id: 'discard', label: 'Leave without scoring the rest', kind: 'ghost' }
      ]
    });
    return;
  }
  state.allowLeave = false;
  if (route === 'session' && !state.session) {
    if (state.savedSession) {
      state.session = state.savedSession;
      state.savedSession = null;
    } else {
      location.hash = '#/practice';
      return;
    }
  }
  state.route = route === 'session' && !state.session ? 'practice' : route;
  render();
  window.scrollTo(0, 0);
}

/** Only offer the sign-in methods the Supabase project has switched on. */
async function loadProviders() {
  const cfg = configured(CONFIG);
  try {
    const res = await fetch(`${cfg.url}/auth/v1/settings`, { headers: { apikey: cfg.key } });
    if (!res.ok) return;
    const external = (await res.json()).external || {};
    state.providers = Object.keys(external).filter((id) => external[id]);
    render();
  } catch {}
}

async function loadCounts() {
  const sample = !CHOOSE && EXAM.id !== 'cism'
    ? fetch(`data/index/samples/${EXAM.id}.json`).then((res) => (res.ok ? res.json() : null)).catch(() => null)
    : null;
  try {
    const res = await fetch('data/index/counts.json', { cache: 'no-cache' });
    if (res.ok) state.examCounts = await res.json();
  } catch {}
  const loaded = await sample;
  // Never swap the question under someone who has already answered it.
  if (loaded?.options?.length && state.demoPick == null) state.demoSample = loaded;
  render();
}

async function boot() {
  pickExam();
  if (!AUTH_BACK && !location.hash.includes('access_token=')) startAnalytics(CONFIG);
  state.store = loadStore(localStorage, GUEST_KEY);
  state.savedSession = loadLive();
  // Same sign-in label from the first paint, so the landing isn't redrawn when auth loads.
  state.authEnabled = Boolean(configured(CONFIG));
  // An emailed link lands on the account page, keeping its ?code= for the auth library.
  if (AUTH_BACK) history.replaceState(null, '', `${location.pathname}${location.search}#/account`);
  state.route = currentRoute();
  document.addEventListener('click', onClick);
  document.addEventListener('change', onChange);
  document.addEventListener('submit', onSubmit);
  // Keep a half-typed report when the session redraws (picking an option, sync).
  document.addEventListener('input', (event) => {
    if (state.report && event.target.matches?.('.report-form textarea')) state.report.detail = event.target.value;
  });
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', onHash);
  void loadCounts();
  // The landing needs neither the question bank nor sign-in: load them on the
  // visitor's first interaction (or after 10 s), and at once if they head into
  // the app (onHash). Keeps the landing's main thread free while it first shows.
  if (!AUTH_BACK && (CHOOSE || !APP_ROUTES.has(state.route))) {
    const go = () => void ensureLoaded();
    for (const type of ['pointerdown', 'keydown', 'touchstart']) addEventListener(type, go, { once: true, passive: true });
    setTimeout(go, 10000);
  } else void ensureLoaded();
}

/** Question bank, live session and sign-in; runs once, then draws the current route. */
let loading = null;
function ensureLoaded() {
  if (!loading) loading = loadRest();
  return loading;
}

async function loadRest() {
  try {
    // Only ids, domains and topics; question text is fetched one at a time (issue #7).
    const response = await fetch(new URL(`../data/index/${EXAM.id}.json`, import.meta.url));
    if (!response.ok) throw new Error(`The question list returned ${response.status}.`);
    const data = await response.json();
    state.publicQuestions = (data.questions || []).map((question) => ({ ...question, bank: EXAM.publicBank }));
  } catch (error) {
    state.loadError = error.message || 'The question bank could not be loaded.';
  }
  window.addEventListener('storage', (event) => {
    if (event.key === memoryKey) {
      state.store = loadStore(localStorage, memoryKey);
      render();
    }
  });
  try {
    const conn = await connect(CONFIG);
    state.authEnabled = conn.enabled;
    if (conn.enabled) void loadProviders();
    if (conn.enabled) {
      remote = conn;
      // Token-hash links work in any browser; ?code= links only in the one that asked.
      let failure = '';
      if (AUTH_BACK?.tokenHash) {
        const { error } = await conn.supabase.auth.verifyOtp({ token_hash: AUTH_BACK.tokenHash, type: AUTH_BACK.type });
        if (error) failure = error.message;
        else if (AUTH_BACK.type === 'recovery') state.recovery = true;
      }
      const { data } = await conn.supabase.auth.getSession();
      conn.supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY') {
          state.recovery = true;
          location.hash = '#/account';
        }
        void adopt(session);
      });
      if (data.session) await adopt(data.session);
      if (AUTH_BACK) {
        history.replaceState(null, '', new URL('#/account', AUTH_BACK.clean).toString());
        if (data.session) state.accountMessage = state.recovery ? '' : 'You are signed in.';
        else {
          state.authMode = 'signin';
          state.accountMessage = authReturnMessage(AUTH_BACK, failure);
        }
      }
    }
  } catch (error) {
    state.authEnabled = Boolean(configured(CONFIG));
    state.accountMessage = 'Sign-in is configured, but the auth library did not load. Guest mode still works.';
  }
  const route = currentRoute();
  if (route === 'session') {
    if (state.savedSession) {
      state.session = state.savedSession;
      state.savedSession = null;
    } else state.route = 'practice';
  }
  state.route = state.session ? 'session' : (route === 'session' ? 'practice' : route);
  state.ready = true;
  render();
}

boot();
