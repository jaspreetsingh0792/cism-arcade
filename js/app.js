import { act as lessonAct, clearLessons, lessonProgress, lessonSteps, mergeLessons, newPlay, saveLesson } from './lesson-player.js';
import { lessonFor, lessonRoute, readLesson, viewLessons } from './lessons.js';
import { readScenes, sceneStatus, sceneSessionFor } from './scene-access.js';
import { createDailyOffer, countDailyOffer } from './daily-offer.js';
import * as config from './config.js';
import { cardLines, shareWithCard } from './score-card.js';
import { connect, configured, redirectTo, exchangeReturn, authReturn, authReturnMessage, takeWaitlistReturn } from './auth.js';
import { summarize } from './analytics.js';
import { focusQuestions, summarizeProgress } from './mastery.js';
import { chosenCurrency, paidActionGate, passStatus, PAID_KINDS, restoreDecision, saveCurrency, sessionKind } from './premium.js';
import { createAccount } from './account.js';
import { managePass, monthlyPrice, openCheckout } from './checkout.js';
import { createCohorts, freshCohortState, joinCodeFromHash, joinLink, rememberJoin, takeJoin, viewJoin, viewTrainer } from './cohorts.js';
import { createStudy, freshStudy } from './study-areas.js';
import { dayKey, esc } from './format.js';
import { DOMAINS, EXAM, EXAM_QUESTIONS, domainById, entryDomain, entryTopic, examById, examOf, setExam, topicSlug } from './domains.js';
import { coverageGoal, buildQueue, mistakeNotebook, mockAvailability, studyPlan, unseenPool, mockAllottedMs, srsQueue } from './queue.js';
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
  deltaCount,
  emptyStore,
  exportPayload,
  GUEST_KEY,
  guestDelta,
  loadStore,
  readDailyStreak,
  saveStore,
  scheduleAttempt,
  withAttempt,
  withoutBank,
  withSession
} from './store.js';
import { deleteAllRemote, deleteAttemptsRemote, deleteBankRemote, isMissingRelation, pullAll, pullLessons, pushLessons, pushAttempt, pushBank, pushDelta, pushSession, pushSrs } from './sync.js';
import {
  gate, shell, sceneRoute, sceneGate, sessionText,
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

const { CONFIG = {} } = config;

// Some browsers throw even when reading the storage object.
let localStorage;
try { localStorage = window.localStorage; } catch {
  localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
}

const EXAM_KEY = 'cism.exam';
let LIVE = 'cism.liveSession';
/** First visit with no exam chosen yet: home shows the certification chooser. */
let CHOOSE = false;

/** Set when this page was opened with ?exam= (a link or an exam switch): the account then follows it. */
let URL_EXAM = null;
let CHECKOUT_DONE = false;

/** Domain offered on Practice after a public domain page linked here (?exam=<id>&domain=<n>). Kept for this tab only. */
let ENTRY_DOMAIN = null;
const entryKey = (id) => `cism.entryDomain.${id}`;
let ENTRY_TOPIC = null;
const topicKey = (id) => `cism.entryTopic.${id}`;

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
  const params = new URLSearchParams(location.search);
  const fromUrl = params.get('exam');
  let saved = null;
  try { saved = localStorage.getItem(EXAM_KEY); } catch {}
  URL_EXAM = examById(fromUrl) ? examById(fromUrl).id : null;
  const choice = URL_EXAM || (examById(saved) ? saved : null) || accountExam();
  CHOOSE = !choice;
  const exam = setExam(choice);
  if (!CHOOSE) { try { localStorage.setItem(EXAM_KEY, exam.id); } catch {} }
  LIVE = exam.id === 'cism' ? 'cism.liveSession' : `cism.liveSession.${exam.id}`;
  // A domain only counts with an explicit ?exam= for the same exam, so it can never land on another exam.
  const fromDomain = URL_EXAM ? entryDomain(exam, params.get('domain')) : null;
  try {
    if (fromDomain) sessionStorage.setItem(entryKey(exam.id), String(fromDomain));
    else if (URL_EXAM) sessionStorage.removeItem(entryKey(exam.id));
    ENTRY_DOMAIN = entryDomain(exam, sessionStorage.getItem(entryKey(exam.id)));
  } catch { ENTRY_DOMAIN = fromDomain; }
  // A topic page link works the same way (?exam=<id>&topic=<slug>); it is matched against topic names once the index loads.
  const fromTopic = URL_EXAM && !fromDomain ? entryTopic(params.get('topic')) : null;
  try {
    if (fromTopic) sessionStorage.setItem(topicKey(exam.id), fromTopic);
    else if (URL_EXAM) sessionStorage.removeItem(topicKey(exam.id));
    ENTRY_TOPIC = entryTopic(sessionStorage.getItem(topicKey(exam.id)));
  } catch { ENTRY_TOPIC = fromTopic; }
  // The choice is remembered, so keep ?exam=, ?domain= and ?topic= out of the address bar, bookmarks and autocomplete.
  CHECKOUT_DONE = params.get('checkout') === 'done';
  if (fromUrl !== null || params.has('domain') || params.has('topic') || params.has('checkout')) {
    const url = new URL(location.href);
    url.searchParams.delete('exam');
    url.searchParams.delete('domain');
    url.searchParams.delete('topic');
    url.searchParams.delete('checkout');
    history.replaceState(history.state, '', url.toString());
  }
}

/**
 * Keeps the account's exam in step: a page opened with ?exam= saves that exam to the account;
 * otherwise an exam chosen on another device wins, with one reload before any session starts.
 */
async function syncExamChoice(user, token) {
  if (!remote?.supabase) return;
  let saved = user.user_metadata?.exam;
  try { saved = (await remote.supabase.auth.getUser()).data.user?.user_metadata?.exam ?? saved; } catch {}
  // Another sign-in or a sign-out happened meanwhile: this answer is about someone else.
  if (!account.isCurrent(token)) return;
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
  confirmReplace: false,
  notice: '',
  accountMessage: '',
  /** Trainer cohorts (js/cohorts.js); replaced on every identity change. */
  cohort: freshCohortState(),
  /** Study areas and shared exam results (js/study-areas.js); replaced on every identity change. */
  study: freshStudy(),
  /** Feedback page: { kind, message, email, busy, error, sent, replyTo }. */
  feedback: {},
  /** Inline report on a session question: { id, reason, detail, email, busy, error, sent, replyTo }. */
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
  /** The next session on the practice page: how many questions, and which domains (none = all). */
  sessionSize: 10,
  sessionDomains: [],
  drillDomain: '',
  drillTopic: '',
  hideMigration: false,
  allowLeave: false,
  /** Option picked on the landing's sample question, kept across redraws. */
  demoPick: null,
  /** The chosen exam's sample for the landing (data/index/samples/<exam>.json); CISM's is built in. */
  demoSample: null,
  /** Exam passes from my_entitlements() (migration 011): status 'guest' | 'loading' | 'ready' | 'error'. */
  entitlements: { status: 'guest', rows: [], userId: null },
  /** Exam pass waitlist button for one exam and account: status '', 'busy', 'joined', 'already', 'guest' or 'error'. */
  waitlist: { status: '', exam: '', userId: null },
  /** Buying or ending a pass: '', 'busy', 'confirming', 'slow', 'already', 'limited', 'error', 'ending', 'cancelled', 'withdrawn' or 'failed'. */
  checkout: '',
  /** localStorage key of the current identity's progress (guest or the signed-in user). */
  memoryKey: GUEST_KEY,
  /** #/session was opened while a paid session waited for the pass check: open it once the check passes. */
  pendingResume: false
};

let remote = null;
let timer = 0;
/** Same as index.html's <title>, so the landing keeps it after JS runs. */
const LANDING_TITLE = 'Free CISM, CISSP, CISA & Security+ practice questions | SecurityCertPrep';
/** Routes that are part of the app (need the bank); anything else shows the landing. */
// Set when an emailed confirmation, sign-in or reset link brought the visitor here.
const AUTH_BACK = authReturn(location.href);
const APP_ROUTES = new Set(['scenes', 'lessons', 'session', 'practice', 'exam', 'mock', 'drill', 'review', 'srs', 'daily', 'dashboard', 'banks', 'account', 'feedback', 'pass', 'trainer', 'join']);
/** Last landing HTML, so a re-render with no change doesn't restart its animations. */
let lastLanding = '';

function persist() {
  saveStore(localStorage, state.store, state.memoryKey);
  localStorage.setItem('cism.practice.activeKey', state.memoryKey);
}

let returnToPass = false;

// Ad blockers may refuse this file. Never import it statically: that would blank the whole site.
const visits = import('./visits.js').catch(() => null);
const startAnalytics = (config) => visits.then((v) => v?.startAnalytics(config));
const trackView = (exam, route) => visits.then((v) => v?.trackView(exam, route));
const trackEvent = (name, data) => visits.then((v) => v?.trackEvent(name, data));
const trackMilestones = (previous, attempt, exam) => visits.then((v) => {
  for (const event of v?.answerMilestones(previous, attempt) || []) v.trackEvent(event, { exam });
});

function trackWaitlist(name, data) {
  trackEvent(name, data);
  if (name === 'pass-waitlist' && remote?.supabase) {
    // Analytics failure must never block joining.
    void Promise.resolve(remote.supabase.rpc('count_waitlist_click')).catch(() => {});
  }
}

const cohorts = createCohorts({
  state,
  client: () => remote?.supabase || null,
  render: () => render(),
  track: (name, data) => trackEvent(name, data)
});

const study = createStudy({
  state,
  client: () => remote?.supabase || null,
  render: () => render(),
  open: () => gate({ access: access() }) === 'open',
  track: (name, data) => trackEvent(name, data)
});

const account = createAccount({
  state,
  storage: localStorage,
  client: () => remote?.supabase || null,
  pullAll,
  pushDelta,
  persist,
  render: () => render(),
  exam: () => EXAM.id,
  billing: CONFIG.passBilling === true,
  examName: () => EXAM.name,
  remote: {
    deleteAttemptsRemote,
    deleteAllRemote: async (supabase, userId) => { await deleteAllRemote(supabase, userId); clearLessons(localStorage, userId); },
    pushBank
  },
  cloud,
  track: trackWaitlist,
  onIdentity: (user, token) => {
    // A session started by another account never continues under this one (its answers would land here).
    const owner = state.session?.meta?.owner;
    if (state.session && owner && owner !== (user?.id || null)) {
      state.session = null;
      sessionStorage.removeItem(LIVE);
      if (state.route === 'session') state.route = 'practice';
    }
    state.pendingResume = false;
    const back = user && !state.recovery && !state.session && currentRoute() === 'account' ? takeWaitlistReturn(localStorage, EXAM.id) : null;
    if (back) {
      URL_EXAM = EXAM.id;
      if (state.ready) location.hash = '#/pass';
      else returnToPass = true;
      // The guest ticked "email me when it launches" before the link was sent: that link is their confirmation.
      if (back.join) queueMicrotask(() => void account.joinWaitlist({ count: false }));
    }
    if (user && !state.recovery) void syncExamChoice(user, token);
    if (user) void syncLessons();
  },
  onEntitlements: () => {
    if (!state.pendingResume || currentRoute() !== 'session' || state.session) return;
    state.pendingResume = false;
    if (tryResume()) openSession(state.session);
  }
});

const dailyOffer = createDailyOffer(state, localStorage, account, (name, data) => {
  trackEvent(name, data);
  if (state.user && location.hostname === 'securitycertprep.com') countDailyOffer(remote?.supabase, name);
}, render);

/** This exam's pass status: guest, loading, error, none, active or dev (see premium.js). */
function access() {
  return passStatus(EXAM.id, state.entitlements, { storage: localStorage });
}

/** One restore policy for saved sessions (Resume, #/session, start-up, reload). Identity must be known first. */
function savedDecision() {
  if (!state.savedSession) return 'drop';
  if (!state.ready) return 'wait';
  return restoreDecision(state.savedSession, { exam: EXAM.id, userId: state.user?.id || null, access: access(), publicBank: EXAM.publicBank });
}

/** Takes the saved session for resuming, stamping older ones with what we now know about them. */
function takeSaved() {
  const session = state.savedSession;
  state.savedSession = null;
  if (session && !session.meta) {
    const kind = sessionKind(session);
    session.meta = { exam: EXAM.id, kind, paid: PAID_KINDS.has(kind), owner: state.user?.id || null };
  }
  return session;
}

/** Resumes the saved session if the policy allows; returns whether it did. */
function tryResume() {
  const decision = savedDecision();
  if (decision === 'resume') {
    state.session = takeSaved();
    if (state.session.mode === 'mock' && state.session.phase !== 'summary' && remainingMs(state.session) <= 0) endMock();
    return true;
  }
  if (decision === 'wait') state.pendingResume = true;
  if (decision === 'drop') {
    state.savedSession = null;
    sessionStorage.removeItem(LIVE);
  }
  return false;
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

function routePath() {
  return location.hash.replace(/^#\/?/, '').split('?')[0];
}

function currentRoute() {
  const name = routePath();
  if (lessonRoute(name) !== null) return 'lessons';
  return sceneRoute(name) !== null ? 'scenes' : name || 'home';
}

function mockLive() {
  return Boolean(state.session && state.session.mode === 'mock' && state.session.phase !== 'summary');
}

/** The unfinished session a new start would replace: the open one, or the one saved for later. */
function unfinishedSession() {
  if (state.session && !state.session.finishedAt) return { label: state.session.label, decision: 'resume' };
  const decision = state.savedSession ? savedDecision() : 'drop';
  return decision === 'drop' ? null : { label: state.savedSession.label, decision };
}

/** Back to the unfinished session: the open one, or the saved one if the restore policy allows. */
function resumeUnfinished() {
  if (state.session && !state.session.finishedAt) {
    if (currentRoute() === 'session') render();
    else location.hash = '#/session';
    return;
  }
  if (!state.savedSession) return render();
  if (tryResume()) openSession(state.session);
  else render();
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

function timeZone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; }
}

/** access (full status), premium (can use paid features) and pass (the active entitlement row, if any). */
function passModel() {
  const status = access();
  return { access: status, premium: status.premium, pass: status.pass };
}

function model() {
  const all = catalog(true);
  const active = catalog(state.includePrivate);
  const sessionPool = state.sessionDomains.length ? active.filter((question) => state.sessionDomains.includes(question.domain)) : active;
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
    topics: topicSummary(active),
    questionCount: active.length,
    includePrivate: state.includePrivate,
    missed: notebook.length,
    notebook,
    plan: state.route === 'practice' || state.route === 'exam' ? studyPlan(sessionPool, { ...state.store, attempts }, dayKey(new Date()), Date.now(), state.sessionSize) : null,
    sessionDomains: state.sessionDomains,
    sessionTotal: sessionPool.length,
    examDate,
    goal: examDate && ['practice','exam'].includes(state.route) ? coverageGoal(active, attempts, today, examDate) : null,
    unseen: ['practice', 'exam', 'mock'].includes(state.route) ? unseenPool(active, attempts).length : 0,
    due: srsQueue(all, state.store, Date.now(), 0).length,
    ready: srsQueue(all, state.store, Date.now(), 10).length,
    daily: readDailyStreak(localStorage, EXAM.id),
    resume: state.savedSession && !state.session ? { label: state.savedSession.label, decision: savedDecision() } : null,
    today,
    drillDomain: state.drillDomain,
    replace: state.confirmReplace ? unfinishedSession() : null,
    entryDomain: ENTRY_DOMAIN && domainById(ENTRY_DOMAIN) ? { ...domainById(ENTRY_DOMAIN), count: catalog(state.includePrivate).filter((q) => q.domain === ENTRY_DOMAIN).length } : null,
    entryTopic: entryTopicModel(),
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
    cohort: state.cohort,
    study: state.study,
    studyOn: CONFIG.studyAreas === true,
    joinCode: joinCodeFromHash(location.hash),
    joinLink: selectedJoinLink(),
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
    ...passModel(),
    waitlist: state.waitlist,
    passPrice: monthlyPrice(CONFIG, EXAM, chosenCurrency(timeZone())),
    subscription: state.entitlements.subscriptions?.find((s) => s.exam === EXAM.id) || null,
    billingError: state.entitlements.billingError === true,
    checkout: state.checkout,
    userEmail: state.user?.email || '',
    currency: chosenCurrency(timeZone())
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

/** The tracker and join pages are private: ask search engines to leave them out. */
function setRobots(noindex) {
  let meta = document.querySelector('meta[name="robots"]');
  if (noindex) {
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'robots';
      document.head.append(meta);
    }
    meta.content = 'noindex';
    meta.dataset.cohort = '1';
  } else if (meta?.dataset.cohort) {
    meta.remove();
  }
}

function selectedJoinLink() {
  const t = state.cohort.trainer;
  const cohort = t.list.find((c) => c.id === t.selected);
  return cohort ? joinLink(cohort.join_code, location) : '';
}

/** Loads what the current cohort route needs, once per identity and code. */
function cohortRoute(route) {
  if (!state.user || !remote?.supabase) return;
  if (route === 'trainer' && state.cohort.trainer.status === 'idle') void cohorts.loadTrainer();
  else if (route === 'join') void cohorts.ensureJoin(joinCodeFromHash(location.hash));
  else if (route === 'account' && state.cohort.mine.status === 'idle') void cohorts.loadMine();
}

/** The open lesson. A new account, pass state or exam starts over, so one person's text never shows for another. */
let lesson = null;
function lessonModel() {
  const id = lessonRoute(routePath());
  const pass = access();
  const open = pass.premium || pass.status === 'active' || pass.status === 'dev';
  const key = id && open ? `${state.user?.id || 'dev'}:${EXAM.id}:${id}` : '';
  if (lesson?.key !== key) lesson = key ? { key, status: 'new' } : null;
  if (lesson?.status === 'new') void loadLesson(lesson, id, pass.status);
  const topic = id && state.publicQuestions?.find((q) => lessonFor(EXAM.id, q.topic)?.id === id)?.topic;
  return { id, gate: gate({ access: pass }), lesson, topic, progress: lessonProgress(localStorage, lessonOwner(), EXAM.id) };
}

const lessonOwner = () => state.user?.id || 'guest';

let lessonSync = null;
/** Brings lesson progress from the account and sends what it lacks. A failure is retried at the next sync. */
function syncLessons() {
  const owner = state.user?.id;
  const supabase = remote?.supabase;
  if (!owner || !supabase) return Promise.resolve();
  if (lessonSync?.owner === owner) return lessonSync.work;
  const work = (async () => {
    const { changed, missing } = mergeLessons(localStorage, owner, await pullLessons(supabase));
    if (state.user?.id !== owner) return;
    // Another device went further in the lesson that is open here: go to that screen.
    const id = lesson?.status === 'ready' ? lesson.body.id : null;
    if (id && changed.includes(`${EXAM.id}/${id}`)) {
      const saved = lessonProgress(localStorage, owner, EXAM.id)[id];
      if (saved.i !== lesson.play.i) lesson.play = newPlay(saved, lesson.body);
    }
    if (changed.length && state.route === 'lessons' && state.ready) render();
    await pushLessons(supabase, missing, owner);
  })().catch(() => {}).finally(() => { if (lessonSync?.work === work) lessonSync = null; });
  lessonSync = { owner, work };
  return work;
}

let lessonStyles;
/** The lesson pages have their own styles, so the first page stays light. A failed load never blocks the text. */
function loadLessonStyles() {
  return lessonStyles ??= Promise.all(['../css/vendor/daisyui.css', '../css/lesson.css'].map((path) => new Promise((resolve) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = sceneUrl(path);
    link.onload = link.onerror = resolve;
    document.head.append(link);
  }))).then(() => { lessonStyles.done = true; });
}

/** One tap or key in a lesson: change the state, then redraw only the lesson. */
function playLesson(action, value) {
  if (state.route !== 'lessons' || lesson?.status !== 'ready') return;
  if (action === 'page') {
    lesson.page = !lesson.page;
    render();
    scrollTo(0, 0);
    return;
  }
  const before = lesson.play;
  lesson.play = lessonAct(before, lesson.body, action, value);
  if (lesson.play === before) return;
  const { play } = lesson;
  const root = document.querySelector('.play');
  if (!root) return;
  if (play.move) {
    root.outerHTML = viewLessons(lessonModel());
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const [selector, block] = { beat: ['[data-fresh]', 'nearest'], pick: ['.lp-verdict', 'center'], show: ['.lp-answer', 'nearest'] }[play.move] || ['.lp-stage h1', ''];
    const target = document.querySelector(`.play ${selector}`);
    target?.focus({ preventScroll: true });
    if (block) target?.scrollIntoView({ block, behavior: calm ? 'auto' : 'smooth' });
    else scrollTo(0, 0);
    play.move = '';
  } else {
    // Turning a card or ticking a line changes that control in place, so it can move.
    const el = root.querySelector(`[data-act="lesson-${action}"][data-i="${value}"]`);
    if (action === 'tick') el.setAttribute('aria-checked', String(play.ticks.includes(value)));
    if (action === 'open') {
      const open = play.open.includes(value);
      el.setAttribute('aria-expanded', String(open));
      document.getElementById(`lp-row-${value}`).hidden = !open;
    }
    if (action === 'flip') {
      const on = play.flips.includes(value);
      el.classList.toggle('swap-active', on);
      el.querySelector('.swap-off').setAttribute('aria-hidden', String(on));
      el.querySelector('.swap-on').setAttribute('aria-hidden', String(!on));
    }
  }
  if (play.i !== before.i) {
    const owner = lessonOwner();
    const { exam, id } = lesson.body;
    saveLesson(localStorage, owner, lesson.body, play);
    if (state.user && remote?.supabase) void pushLessons(remote.supabase, [{ exam, id, ...lessonProgress(localStorage, owner, exam)[id] }], owner).catch(() => {});
  }
  const finished = play.i !== before.i && play.i === lessonSteps(lesson.body).length - 1;
  if (finished) trackEvent('lesson-done', { exam: EXAM.id });
  if (finished || (action === 'pick' && value === lesson.body.decision.answer)) void celebrate(finished);
}

async function celebrate(big) {
  try {
    const { default: confetti } = await import('./vendor/confetti.js');
    void confetti({ particleCount: big ? 140 : 50, spread: big ? 100 : 60, origin: { y: big ? 0.5 : 0.7 }, disableForReducedMotion: true });
  } catch {}
}

async function loadLesson(current, id, status) {
  current.status = 'loading';
  try {
    const [body] = await Promise.all([readLesson(remote?.supabase, EXAM.id, id, status), loadLessonStyles(),
      // Open at the place reached on another device, but never wait long for it.
      Promise.race([syncLessons(), new Promise((resolve) => setTimeout(resolve, 2500))])]);
    if (!body) throw Error('missing');
    Object.assign(current, { status: 'ready', body, play: newPlay(lessonProgress(localStorage, lessonOwner(), EXAM.id)[id], body) });
    trackEvent('lesson-open', { exam: EXAM.id });
  } catch (error) {
    current.status = /pass_required/.test(error?.message) ? 'locked' : 'error';
  }
  if (current === lesson && state.route === 'lessons') render();
}

function sceneUrl(path) {
  const url = new URL(path, import.meta.url);
  const version = new URL(import.meta.url).searchParams.get('v');
  if (version) url.searchParams.set('v', version);
  return url;
}

let styles, sceneSession, sceneTimer;
function currentSceneStatus() {
  return sceneStatus(EXAM.id, access(), state.ready);
}

function stillAllowed(session) {
  return session === sceneSession && session.owner === state.entitlements && session.status === currentSceneStatus();
}

function sceneError(session, error) {
  if (!stillAllowed(session)) return;
  if (error.message === 'pass_required' && state.user) {
    state.entitlements = { status: 'ready', rows: state.entitlements.rows.filter(row =>
      row.exam !== EXAM.id && row.exam !== 'all'), userId: state.user.id };
    render();
  }
}

// Expiry is local. Recheck early revocation while private material is visible.
async function recheckScenes() {
  const session = sceneSession;
  if (!session) return;
  if (!stillAllowed(session)) return render();
  if (session.status !== 'active') return;
  // Do not defer the expiry timer while the server is slow or unreachable.
  watchScenePass();
  if (session.checking) return;
  session.checking = true;
  try {
    const { data, error } = await remote.supabase.rpc('my_entitlements');
    if (error || !Array.isArray(data)) throw Error();
    if (stillAllowed(session) && !passStatus(EXAM.id, data, { storage: localStorage }).pass) {
      sceneError(session, Error('pass_required'));
    }
  } catch {
    if (stillAllowed(session)) void account.loadEntitlements();
  } finally {
    session.checking = false;
  }
}

function watchScenePass() {
  clearTimeout(sceneTimer);
  if (sceneSession?.status !== 'active') return;
  const expires = Date.parse(access().pass?.expires_at);
  sceneTimer = setTimeout(recheckScenes, Math.min(60000, Math.max(0, expires - Date.now())));
}

function loadStyles() {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = sceneUrl('../css/scenes.css');
  return new Promise((resolve, reject) => {
    link.onload = resolve;
    link.onerror = () => { link.remove(); styles = null; reject(); };
    document.head.append(link);
  });
}

async function openScenes(node, id, session) {
  const current = () => node.isConnected && stillAllowed(session);
  if (session.status !== 'dev' && !state.ready && !remote?.supabase) {
    node.textContent = 'Loading scenes…';
    return;
  }
  try {
    const { rows, scene } = await readScenes(remote?.supabase, EXAM.id, session.status, id);
    if (!current()) return;
    if (!rows.length && !id) {
      if (session.status === 'loading') node.innerHTML = '<p role="status">Checking your exam pass…</p>';
      else if (session.status === 'error') node.innerHTML = '<p>Couldn’t check your exam pass.</p><button class="btn" type="button" data-act="retry-pass">Try again</button>';
      else node.textContent = 'No scenes available.';
      return;
    }
    const [player] = await Promise.all([import('./scenes.js'), styles ??= loadStyles()]);
    if (current()) {
      session.rows = rows;
      session.scene = scene || null;
      session.control = player.mount(node, rows, DOMAINS, scene, trackEvent, { status: session.status, exam: EXAM.id }) || null;
    }
  } catch (error) {
    if (!current()) return;
    if (error.message === 'pass_required') {
      sceneError(session, error);
      if (stillAllowed(session)) {
        node.innerHTML = `<p>This scene requires an active ${esc(EXAM.name)} exam pass.</p><a class="btn locked" href="#/pass" data-track="paywall-click" data-feature="scenes" data-exam="${EXAM.id}">See the exam pass</a>`;
      }
      return;
    }
    node.innerHTML = `<p>${error.message === 'rate_limited'
      ? 'You have opened a lot of scenes in a short time. Wait a minute, then try again.'
      : 'Scenes aren’t available right now. Please try again.'}</p><button class="btn" type="button" data-act="retry-scenes">Try again</button>`;
  }
}

async function practiceLinks(session) {
  if (session.status !== 'dev' && !state.ready && !remote?.supabase) return;
  session.rows = [];
  try {
    const { rows } = await readScenes(remote?.supabase, EXAM.id, session.status);
    if (!stillAllowed(session)) return;
    session.rows = rows;
    render();
  } catch (error) {
    sceneError(session, error);
  }
}

// Keep the live player connected while account state and notices change.
function updateSceneShell(root, html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  for (const selector of ['.top', '#notice', '.app > .banner', '.dialog-back']) {
    const old = root.querySelector(selector);
    const next = template.content.querySelector(selector);
    if (old && next) old.replaceWith(next);
    else if (old) old.remove();
    else if (next && selector === '.dialog-back') root.append(next);
    else if (next) root.querySelector('#main').before(next);
  }
}

/** Full screen hides the menus while a question or lesson is open, and ends on any other page. */
function focusView(route) {
  const on = route === 'session' ? Boolean(state.session) && state.session.phase !== 'summary' : route === 'lessons' && Boolean(lessonRoute(routePath()));
  document.documentElement.classList.toggle('focus-view', on);
  if (!on && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
}

function render() {
  const root = document.getElementById('app');
  if (!root) return;
  const scenes = state.route === 'scenes';
  const id = scenes ? sceneRoute(routePath()) : null;
  const feedback = state.route === 'session' && state.session?.mode === 'practice' &&
    state.session.phase === 'feedback' && state.session.selected !== currentQuestion(state.session).answer;
  const status = scenes || feedback ? currentSceneStatus() : 'hidden';
  const hasPass = status === 'active' || status === 'dev';
  const previous = sceneSession;
  sceneSession = sceneSessionFor(previous, state.entitlements, status, id);
  if (previous !== sceneSession) watchScenePass();
  if (!scenes && state.loadError) {
    root.innerHTML = `<div class="app"><h1>The question bank didn’t load.</h1><p>${esc(state.loadError)}</p></div>`;
    return;
  }
  if (state.ready && state.savedSession && !state.session && savedDecision() === 'drop') {
    state.savedSession = null;
    sessionStorage.removeItem(LIVE);
  }
  if (state.ready && state.user && !state.session && !state.recovery && state.route === 'account' && currentRoute() === 'account') {
    const invite = takeJoin(sessionStorage);
    if (invite) {
      history.replaceState(null, '', invite);
      state.route = 'join';
    }
  }
  const data = scenes ? { migration: migrationDelta() } : model();
  const route = state.route;
  cohortRoute(route);
  if (CONFIG.studyAreas && route === 'dashboard') study.ensure();
  let body;
  let landing = '';
  if (scenes) body = `${state.session?.mode === 'practice' ? '<a class="btn" href="#/session">Return to practice</a>' : ''}
    ${sceneSession ? `<div id="scenes" data-id="${esc(id)}">Loading scenes…</div>` :
      status === 'hidden' ? '<p>Page unavailable.</p>' : `<h1>Workplace scenes</h1>${sceneGate(status)}`}`;
  else if (route === 'session' && state.session && needsBody(currentQuestion(state.session))) {
    body = viewQuestionLoading(state.questionError);
    if (!state.questionError) void fillCurrent();
  } else if (route === 'session' && state.session) {
    if (feedback && sceneSession && !sceneSession.rows) void practiceLinks(sceneSession);
    const sceneRows = hasPass ? (sceneSession?.rows || []) : (sceneSession?.rows || []).filter(s => s.free === true);
    body = viewSession(state.session, Date.now(), state.report, dailyOffer.status(), sceneRows, gate({ access: access() }));
    void fillCurrent();
  }
  else if ((route === 'practice' || route === 'exam') && !CHOOSE) body = viewPractice(data);
  else if (route === 'mock') body = viewMock(data);
  else if (route === 'drill') body = viewDrill({ ...data, topics: data.topicsForDrill });
  else if (route === 'review') body = viewReview(data);
  else if (route === 'srs') body = viewSrs(data);
  else if (route === 'daily') body = viewDaily(data);
  else if (route === 'dashboard') body = viewDashboard(data);
  else if (route === 'lessons') {
    if (!lessonStyles?.done) void loadLessonStyles().then(() => { if (state.route === 'lessons') render(); });
    body = lessonStyles?.done ? viewLessons(lessonModel()) : '<p class="meta" role="status">Loading the lessons…</p>';
  }
  else if (route === 'banks') body = viewBanks(data);
  else if (route === 'account') body = viewAccount(data);
  else if (route === 'feedback') body = viewFeedback(data);
  else if (route === 'pass') body = viewPass(data);
  else if (route === 'trainer') body = viewTrainer(data);
  else if (route === 'join') body = viewJoin(data);
  else {
    body = viewChooseExam(EXAM.id, CHOOSE, state.examCounts, state.demoSample);
    landing = CHOOSE ? 'first' : 'again';
  }
  // The scene gate renders while sign-in settles.
  if (!scenes && !state.ready && (!landing || route === 'session')) {
    root.querySelector('#scenes')?.remove();
    return;
  }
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
  setRobots(route === 'trainer' || route === 'join');
  document.title = landing ? LANDING_TITLE : `${EXAM.name} practice questions · SecurityCertPrep`;
  if (landing && html === lastLanding) return;
  lastLanding = landing ? html : '';
  const focus = focusKey(root);
  const active = root.querySelector('#scenes');
  if (scenes && sceneSession && active?.dataset.id === id &&
      (previous === sceneSession || sceneSession.control)) {
    updateSceneShell(root, html);
    if (previous !== sceneSession) sceneSession.control.setStatus(status, sceneSession.rows);
  } else {
    // A redraw (sync, size choice) keeps the domains the learner opened.
    const open = [...root.querySelectorAll('.domain-row[open]')].map((el) => el.id);
    root.innerHTML = html;
    // A later redraw (sync, sign-in) must not play the lesson's entrance again.
    if (lesson?.play) lesson.play.move = '';
    for (const id of open) root.querySelector(`#${id}`)?.setAttribute('open', '');
    if (scenes && sceneSession) void openScenes(root.querySelector('#scenes'), id, sceneSession);
  }
  focusView(route);
  dailyOffer.observe(root.querySelector('[data-daily-offer]'));
  if (scenes && state.dialog) root.querySelector('.dialog button')?.focus();
  else if (!scenes || !active?.contains(document.activeElement)) restoreFocus(root, focus);
  announce(root);
  if (landing) armReveal();
  // Loading the bank after the first tap redraws the landing; keep a sample answer already given.
  const demo = landing && state.demoPick != null && root.querySelector('.demo');
  if (demo) showDemoAnswer(demo, state.demoPick);
  // Before an exam is chosen the app falls back to CISM; count that landing as no exam, not as CISM demand.
  trackView(landing && CHOOSE ? 'none' : EXAM.id, landing ? 'home' : route);
  armTimer();
}

/** Which control had focus, so a redraw can put focus back on the same control. */
function focusKey(root) {
  const el = document.activeElement;
  if (!el || el === document.body || !root.contains(el)) return null;
  if (el.id) return { selector: `#${CSS.escape(el.id)}` };
  if (!el.dataset?.act) return null;
  let selector = `[data-act="${CSS.escape(el.dataset.act)}"]`;
  for (const key of ['preset', 'mode', 'i', 'choice', 'domain', 'topic']) {
    if (el.dataset[key] != null) selector += `[data-${key}="${CSS.escape(el.dataset[key])}"]`;
  }
  return { selector };
}

function restoreFocus(root, key) {
  if (!key) return;
  // The button may be gone (the waitlist confirmation replaces it): move focus to its status instead.
  const el = root.querySelector(key.selector) || (key.selector === '#join-waitlist' ? root.querySelector('#waitlist-status') : null);
  el?.focus({ preventScroll: true });
}

/** Status text the page marks with data-announce goes to the persistent live region in index.html. */
let lastAnnounced = '';
function announce(root) {
  const live = document.getElementById('live');
  const text = root.querySelector('[data-announce]')?.textContent.trim() || '';
  if (!live || text === lastAnnounced) return;
  lastAnnounced = text;
  live.textContent = text;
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
  if (showWhenLoaded) showQuestion();
}

function readInclude() {
  const box = document.getElementById('include-private');
  if (box) state.includePrivate = box.checked;
}

/** Sessions carry what the restore policy needs: exam, kind (preset), whether it is paid, and the account. */
function withMeta(session, kind = session.mode) {
  if (session.meta) return session;
  return { ...session, meta: { exam: EXAM.id, kind, paid: PAID_KINDS.has(kind), owner: state.user?.id || null } };
}

function clearEntryDomain() {
  ENTRY_DOMAIN = null;
  ENTRY_TOPIC = null;
  try { sessionStorage.removeItem(entryKey(EXAM.id)); sessionStorage.removeItem(topicKey(EXAM.id)); } catch {}
}

/** The questions of the topic page the visitor came from (matched by slug, so merged spellings count too). */
function entryTopicQuestions() {
  if (!ENTRY_TOPIC) return [];
  const slugs = new Set(ENTRY_TOPIC.split(','));
  return catalog(state.includePrivate).filter((q) => q.topic && slugs.has(topicSlug(q.topic)));
}

function entryTopicName(questions, slugs) {
  const main = slugs?.split(',')[0];
  return questions.find((q) => topicSlug(q.topic) === main)?.topic || '';
}

function entryTopicModel() {
  const questions = entryTopicQuestions();
  const name = entryTopicName(questions, ENTRY_TOPIC);
  return name ? { slug: ENTRY_TOPIC, name, count: questions.length } : null;
}

/**
 * Every new session starts here: one session-start event, then the session opens. Resuming does not count.
 * Unfinished work is never replaced silently: unless the person already chose to replace it, ask first.
 */
function startSession(session, kind, domain = null, replace = false) {
  const current = replace ? null : unfinishedSession();
  if (current) {
    ask({
      type: 'replace',
      start: { session, kind, domain },
      title: 'Replace your unfinished session?',
      body: `You have an unfinished ${current.label || 'session'}. Starting a new session will replace it.`,
      actions: [
        ...(current.decision === 'resume' ? [{ id: 'resume', label: 'Resume existing session', kind: 'primary' }] : []),
        { id: 'start', label: 'Start new session', kind: 'rose' },
        { id: 'stay', label: 'Cancel', kind: 'ghost' }
      ]
    });
    return;
  }
  trackEvent('session-start', { exam: EXAM.id, kind, ...(domain ? { domain } : {}) });
  if (session.mode === 'practice') trackEvent('practice-start', { exam: EXAM.id });
  openSession(session);
}

function openSession(session) {
  state.session = withMeta(session);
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
  const domainName = extra.domain ? domainById(extra.domain)?.name : '';
  const labels = {
    practice: extra.topic ? `Practice · ${extra.topic}` : (extra.label || (domainName ? `Practice · Domain ${extra.domain}: ${domainName}` : 'Practice')),
    drill: extra.label || (extra.topic ? `Drill · ${extra.topic}` : 'Drill'),
    mock: extra.label || 'Mock',
    review: 'Review missed',
    srs: 'Spaced repetition',
    daily: 'Quick practice'
  };
  startSession(withMeta(createSession({
    mode,
    questions,
    label: labels[mode] || mode,
    allottedMs: mode === 'mock' ? mockAllottedMs(questions.length) : null
  }), extra.kind || mode), extra.kind || mode, extra.domain ? Number(extra.domain) : null, Boolean(extra.replace));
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
  if (!attempt.skipped) dailyOffer.answered(EXAM.id);
  trackMilestones(previous.attempts.filter(mine), attempt, EXAM.id);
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

function migrateGuest() {
  const clearBox = document.getElementById('clear-guest');
  return account.migrateGuest(Boolean(clearBox && clearBox.checked));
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
  const email = String(fields.get('email') || '').trim();
  state.report = { ...state.report, reason, detail, email, busy: true, error: '' };
  render();
  const error = await postFeedback({
    kind: 'question',
    message: `${REPORT_REASONS[reason] || 'Something else'}${detail ? `: ${detail}` : ''}\n\nQuestion ${question.id} (${EXAM.name}): ${String(question.stem || '').slice(0, 300)}`,
    email,
    page: `question ${question.id}`
  });
  if (state.report?.id !== question.id) return;
  state.report = error ? { ...state.report, busy: false, error } : { id: question.id, sent: true, replyTo: email };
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

function onFile(input) {
  const file = input.files && input.files[0];
  input.value = '';
  const bankName = document.getElementById('bank-name')?.value.trim() || '';
  return account.importFile(file, input.dataset.act, bankName);
}

function leaveTo(href) {
  state.allowLeave = true;
  if (href.startsWith('#')) location.hash = href;
  else location.assign(href);
}

/** Mock score: a picture plus text, in the share sheet on phones, copied and downloaded elsewhere. */
async function shareScore(button) {
  const text = `I scored ${button.dataset.score}% on a ${button.dataset.total}-question ${EXAM.name} practice mock. Free practice questions: ${location.origin}/${EXAM.id}/`;
  const total = Number(button.dataset.total);
  const right = Math.round((Number(button.dataset.score) / 100) * total);
  try {
    const card = { ...cardLines({ exam: EXAM.name, kind: 'mock', right, total, path: `/${EXAM.id}/` }), big: `${button.dataset.score}%` };
    const how = await shareWithCard(text, card);
    if (how === 'copied') button.textContent = 'Text copied, picture saved';
    if (how !== 'cancelled') trackEvent('score-shared', { exam: EXAM.id });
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
  if (link?.dataset.track && !(mockLive() && !state.dialog)) {
    // Only fixed attributes from our own markup; visits.js drops anything else.
    const { exam, feature, source } = link.dataset;
    trackEvent(link.dataset.track, { exam, feature, source });
  }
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
  if (act === 'cohort-signin') return rememberJoin(sessionStorage, location.hash);
  if (act.startsWith('cohort-')) {
    if (button.tagName === 'SELECT' || button.tagName === 'FORM') return;
    cohorts.act(act, button, location);
    return;
  }
  if (act === 'fullscreen') {
    if (document.fullscreenElement) void document.exitFullscreen();
    else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  } else if (act === 'scroll') {
    const target = document.getElementById(button.dataset.to);
    if (target) target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  } else if (act === 'demo-pick') {
    const demo = button.closest('.demo');
    if (!demo || demo.classList.contains('answered')) return;
    state.demoPick = Number(button.dataset.i);
    showDemoAnswer(demo, state.demoPick);
    trackEvent('demo-answer', { correct: state.demoPick === Number(demo.dataset.answer) });
  } else if (act === 'join-waitlist') {
    void account.joinWaitlist();
    if (!state.user && remote?.supabase) {
      try { localStorage.setItem('pass.return', JSON.stringify({ exam: EXAM.id, until: Date.now() + 3600000 })); } catch {}
      state.accountMessage = 'Sign in or create a free account, then confirm on the exam pass page. You have not joined yet.';
      location.hash = '#/account';
    }
  } else if (act === 'end-pass') {
    const refund = button.dataset.how === 'withdraw';
    ask({
      type: 'end-pass',
      action: button.dataset.how,
      title: refund ? `Cancel your ${EXAM.name} pass and get a refund?` : `Cancel the renewal of your ${EXAM.name} pass?`,
      body: refund
        ? 'Your pass stops now and the full amount goes back to the payment method you used. Your account and answers stay.'
        : 'You won’t be charged again. You keep your pass until the end of the month you paid for.',
      actions: [
        { id: 'yes', label: refund ? 'Confirm: cancel and refund' : 'Confirm: cancel renewal', kind: 'primary' },
        { id: 'stay', label: 'Keep my pass' }
      ]
    });
  } else if (act === 'sign-in-to-buy') {
    try { localStorage.setItem('pass.return', JSON.stringify({ exam: EXAM.id, until: Date.now() + 3600000 })); } catch {}
    state.accountMessage = 'Sign in or create a free account first. Your pass is saved to that account.';
    location.hash = '#/account';
  } else if (act === 'retry-pass' || act === 'refresh-pass') {
    void account.loadEntitlements();
  } else if (act.startsWith('lesson-')) {
    playLesson(act.slice(7), button.dataset.i === undefined ? undefined : Number(button.dataset.i));
  } else if (act === 'retry-lesson') {
    lesson = null;
    render();
  } else if (act === 'retry-scenes') {
    const node = document.getElementById('scenes');
    if (node && sceneSession) {
      node.textContent = 'Loading scenes…';
      void openScenes(node, sceneRoute(routePath()), sceneSession);
    } else render();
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
    // Checked here, not only by hiding the button.
    const gate = paidActionGate(access());
    if (gate === 'pass') location.hash = '#/pass';
    if (gate) return;
    const questions = focusQuestions(catalog(true), state.store.attempts.filter(mine), model().progress);
    if (!questions.length) {
      state.notice = 'No focus questions yet. Miss one, or answer five in a domain.';
      render();
      return;
    }
    begin('drill', { questions, limit: questions.length, label: 'Focus areas', kind: 'focus' });
  } else if (act === 'clear-entry') {
    state.confirmReplace = false;
    clearEntryDomain();
    render();
  } else if (act === 'cancel-replace') {
    // Only closes the question: the saved session and the domain choice both stay.
    state.confirmReplace = false;
    render();
  } else if (act === 'start') {
    if (state.route === 'scenes' && (!state.ready || state.loadError)) {
      button.textContent = 'Practice unavailable until questions load. Try again';
      return;
    }
    const mode = button.dataset.mode || 'practice';
    const topicStart = Boolean(ENTRY_TOPIC) && button.dataset.entryTopic === ENTRY_TOPIC;
    const entryStart = topicStart || (Boolean(ENTRY_DOMAIN) && Number(button.dataset.domain) === ENTRY_DOMAIN);
    // A domain link never silently replaces unfinished work: ask first, start only on "Start new practice".
    if (entryStart && unfinishedSession() && button.dataset.replace !== '1') {
      state.confirmReplace = true;
      render();
      return;
    }
    state.confirmReplace = false;
    if (topicStart) {
      const questions = entryTopicQuestions();
      clearEntryDomain();
      const name = entryTopicName(questions, button.dataset.entryTopic);
      begin('practice', { questions, label: `Practice · ${name}`, replace: button.dataset.replace === '1' });
      return;
    }
    if (entryStart) clearEntryDomain();
    begin(mode, {
      topic: button.dataset.topic || '',
      domain: button.dataset.domain || '',
      limit: mode === 'drill' ? 10 : (mode === 'srs' ? 10 : undefined),
      // The domain banner already asked; its "Start new practice" is that answer.
      replace: entryStart && button.dataset.replace === '1'
    });
  } else if (act === 'remove-exam-date') {
    delete state.store.examDates[EXAM.id];
    persist();
    render();
  } else if (act === 'coverage-goal') {
    const questions = model().goal?.items;
    if (!questions?.length) return render();
    trackEvent('coverage-start', { exam: EXAM.id });
    startSession(createSession({ mode: 'drill', questions, label: 'Daily coverage' }), 'coverage');
  } else if (act === 'study-plan') {
    const { questions } = model().plan;
    if (!questions.length) return render();
    trackEvent('study-plan-start', { exam: EXAM.id });
    startSession(createSession({ mode: 'practice', questions, label: 'Practice session' }), 'study-plan');
  } else if (act === 'start-mock') {
    // The pass and the pool size are checked here too, in case the page is stale.
    readInclude();
    const preset = button.dataset.preset;
    const pool = catalog(state.includePrivate);
    const unseen = unseenPool(pool, state.store.attempts.filter(mine));
    const plan = mockAvailability(preset, { pool: pool.length, unseen: unseen.length, examQuestions: EXAM_QUESTIONS });
    if (!plan) return;
    if (plan.paid) {
      const gate = paidActionGate(access());
      if (gate === 'pass') location.hash = '#/pass';
      if (gate) return;
    }
    if (!plan.ok) {
      state.notice = `${plan.label} needs ${plan.need} questions; ${plan.have} ${plan.have === 1 ? 'is' : 'are'} available.`;
      render();
      return;
    }
    begin('mock', { questions: preset.startsWith('unseen') ? unseen : undefined, limit: plan.need, label: plan.label, kind: preset });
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
    showCheck();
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
    showQuestion();
  } else if (act === 'mock-next') {
    const result = nextMock(state.session);
    if (!result.attempt) return;
    remember(result.attempt);
    state.session = result.session;
    if (state.session.phase === 'summary') finishMock(state.session);
    saveLive();
    render();
    showQuestion();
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
    showQuestion();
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
    state.confirmReplace = false;
    resumeUnfinished();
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
    if (dialog.type === 'replace' && choice === 'start') startSession(dialog.start.session, dialog.start.kind, dialog.start.domain, true);
    else if (dialog.type === 'replace' && choice === 'resume') resumeUnfinished();
    else if (dialog.type === 'end-mock' && choice === 'score') endMock();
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
      void account.wipeCloud();
    } else if (dialog.type === 'end-pass' && choice === 'yes') {
      void endPass(dialog.action);
    } else if (dialog.type === 'delete-progress' && choice === 'yes') {
      void account.deleteProgress();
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
      body: 'This removes your attempts, mocks, private banks, spaced-repetition rows, lesson progress and shared exam results from the connected project. The copy in this browser is cleared too.',
      actions: [
        { id: 'no', label: 'Cancel', kind: 'primary' },
        { id: 'yes', label: 'Delete cloud data', kind: 'bad' }
      ]
    });
  } else if (act === 'daily-enroll' || act === 'daily-later') {
    void dailyOffer.act(act);
  } else if (act === 'daily-email') {
    void account.setDailyEmail(button.dataset.on === '1');
  } else if (act === 'report-open') {
    const question = state.session && currentQuestion(state.session);
    if (!question) return;
    state.report = { id: question.id, email: state.user?.email || '' };
    render();
    document.querySelector('.report-form select')?.focus({ preventScroll: true });
  } else if (act === 'report-cancel') {
    state.report = null;
    render();
  } else if (act === 'study-retry') {
    study.retry();
  } else if (act === 'result-remove') {
    void study.remove(button.dataset.date);
  } else if (act === 'feedback-again') {
    state.feedback = {};
    render();
  } else if (act === 'sign-out') {
    remote?.supabase.auth.signOut();
    // Clear this account's passes, waitlist and progress now, not when the sign-out event arrives.
    void account.adopt(null);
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

/** A whole number between 1 and what is available; an empty box goes back to 10. */
function sessionSize(input) {
  const total = Number(document.getElementById('session-size').dataset.total);
  return Math.min(total, Math.max(1, Math.round(Number(input.value)) || 10));
}

/** While the slider moves or a number is typed, only the numbers on the card change. A redraw would drop the drag. */
function previewSession(input) {
  if (!input.value) return;
  const slider = document.getElementById('session-size');
  const count = document.getElementById('session-count');
  const size = sessionSize(input);
  const { total, review, fresh } = slider.dataset;
  const text = sessionText(size, Number(review), Number(fresh));
  if (input === slider) count.value = size;
  else slider.value = size;
  slider.setAttribute('aria-valuetext', `${size} of ${total} questions`);
  document.querySelector('[data-act="study-plan"]').textContent = text.start;
  document.getElementById('session-about').textContent = text.about;
}

function onChange(event) {
  const target = event.target;
  if (target.dataset?.act === 'cohort-select') {
    cohorts.act('cohort-select', target, location);
    return;
  }
  if ('lessonJump' in target.dataset) return playLesson('jump', Number(target.value));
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
  if (target.id === 'pass-currency') {
    saveCurrency(target.value);
    render();
    return;
  }
  if (target.id === 'session-size' || target.id === 'session-count') {
    state.sessionSize = sessionSize(target);
    render();
  } else if (target.name === 'session-domain') {
    const id = Number(target.value);
    if (!id) state.sessionDomains = [];
    else state.sessionDomains = target.checked ? [...state.sessionDomains, id] : state.sessionDomains.filter((d) => d !== id);
    // Every domain ticked is the same as "All".
    if (state.sessionDomains.length === DOMAINS.length) state.sessionDomains = [];
    render();
  } else if (target.id === 'include-private') {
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
  if (form.dataset.act.startsWith('cohort-')) return cohorts.submit(form.dataset.act, new FormData(form));
  if (form.dataset.act === 'feedback') return sendFeedback(new FormData(form));
  if (form.dataset.act === 'report') return sendReport(new FormData(form));
  if (!remote?.supabase) return;
  if (form.dataset.act === 'exam-result') return study.submit(new FormData(form));
  if (form.dataset.act === 'buy-pass') return buyPass(new FormData(form));
  if (form.dataset.act === 'waitlist-email') return joinByEmail(new FormData(form));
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

/**
 * A guest joins the waitlist with only an email: the consent box must be ticked, then a sign-in link is sent.
 * Opening it (in this browser) signs them in and adds them to this exam's waitlist; until then nothing is stored.
 */
async function joinByEmail(fields) {
  const email = String(fields.get('email') || '').trim();
  const exam = EXAM.id;
  if (!email || fields.get('consent') !== 'yes' || state.user || state.waitlist?.status === 'busy') return;
  try { localStorage.setItem('pass.return', JSON.stringify({ exam, until: Date.now() + 3600000, join: true })); } catch {}
  state.waitlist = { status: 'busy', exam, userId: null };
  trackWaitlist('pass-waitlist', { exam, signedIn: false, method: 'email' });
  render();
  let error = null;
  try {
    ({ error } = await remote.supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo() } }));
  } catch (failure) { error = failure; }
  if (state.user || state.waitlist.exam !== exam) return;
  state.waitlist = error ? { status: 'send-error', exam, userId: null, message: error.message || '' } : { status: 'sent', exam, userId: null, email };
  if (error) {
    try { localStorage.removeItem('pass.return'); } catch {}
    trackEvent('pass-waitlist-error', { exam, reason: 'email-not-sent' });
  } else trackEvent('pass-waitlist-email-sent', { exam });
  render();
}

async function buyPass(fields) {
  if (!monthlyPrice(CONFIG, EXAM, chosenCurrency(timeZone())) || fields.get('consent') !== 'yes' || !state.user || state.checkout === 'busy') return;
  state.checkout = 'busy';
  render();
  trackEvent('checkout-start', { exam: EXAM.id });
  state.checkout = await openCheckout({ supabase: remote.supabase, config: CONFIG, exam: EXAM.id, currency: chosenCurrency(timeZone()) });
  render();
}

async function endPass(action) {
  state.checkout = 'ending';
  render();
  const result = await managePass({ supabase: remote.supabase, exam: EXAM.id, action });
  state.checkout = result;
  if (result !== 'failed') trackEvent('pass-ended', { exam: EXAM.id, action });
  await account.loadEntitlements();
}

/** Back from a payment: the pass appears once the provider's webhook lands, usually within seconds. */
async function confirmPurchase() {
  state.checkout = 'confirming';
  for (let i = 0; i < 10; i += 1) {
    await account.loadEntitlements();
    if (passModel().premium) {
      state.checkout = '';
      render();
      return;
    }
    await new Promise((done) => setTimeout(done, 3000));
  }
  state.checkout = 'slow';
  render();
}

/** After Next the page is still scrolled down at the old explanation, so bring the new question (or the results) to the top (owner, 30 December 2026). */
let showWhenLoaded = false;
function showQuestion() {
  const progress = document.querySelector('.progress');
  // No question on screen yet: it is still loading (fillCurrent shows it), or these are the results.
  showWhenLoaded = !progress && state.session?.phase !== 'summary';
  if (!progress) return scrollTo(0, 0);
  // A timed exam keeps the progress bar stuck to the top, so aim at the question under it; scroll-padding-top clears the bar.
  const stuck = getComputedStyle(progress).position === 'sticky';
  (stuck ? document.querySelector('.session') || progress : progress).scrollIntoView({ block: 'start' });
}

/** On a phone the options fill the screen, so after a pick scroll just enough to show the button, keeping the picked option in view. */
function showCheck() {
  const button = document.querySelector('[data-act="check"], [data-act="mock-next"]');
  const picked = document.querySelector('.opt.selected');
  if (!button || !picked) return;
  if (getComputedStyle(button.parentElement).position === 'sticky') {
    picked.scrollIntoView({ block: 'nearest' });
    return;
  }
  const { scrollPaddingTop, scrollPaddingBottom } = getComputedStyle(document.documentElement);
  const hidden = button.getBoundingClientRect().bottom - (window.innerHeight - (parseFloat(scrollPaddingBottom) || 0));
  const room = picked.getBoundingClientRect().top - (parseFloat(scrollPaddingTop) || 0) - 8;
  const by = Math.min(hidden, room);
  if (by > 0) window.scrollBy({ top: by, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

function onKey(event) {
  if (state.route === 'scenes' || event.target.closest('.fs-btn')) return;
  if (event.target.closest('input, textarea, select')) return;
  if (state.route === 'lessons' && !event.metaKey && !event.ctrlKey && !event.altKey) {
    if (event.key === 'ArrowRight') playLesson('next');
    else if (event.key === 'ArrowLeft') playLesson('back');
    return;
  }
  if (!state.session || state.session.phase !== 'ask') return;
  const index = '1234'.indexOf(event.key);
  if (index >= 0) {
    event.preventDefault();
    state.session = selectOption(state.session, index);
    saveLive();
    render();
    showCheck();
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
  if (route === 'lessons') void syncLessons();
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
  // Before sign-in has settled, loadRest() decides about #/session once it knows who this is.
  if (route === 'session' && !state.session && state.ready && !tryResume()) {
    if (!state.pendingResume) {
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
  // Consume the callback once ourselves so the SDK cannot discard the recovery type.
  if (AUTH_BACK) history.replaceState(null, '', new URL('#/account', AUTH_BACK.clean).toString());
  state.route = currentRoute();
  document.addEventListener('click', onClick);
  document.addEventListener('change', onChange);
  document.addEventListener('submit', onSubmit);
  // Keep a half-typed report when the session redraws (picking an option, sync).
  document.addEventListener('input', (event) => {
    if (event.target.id === 'session-size' || event.target.id === 'session-count') previewSession(event.target);
    if (state.report && event.target.matches?.('.report-form [name]')) state.report[event.target.name] = event.target.value;
  });
  document.addEventListener('keydown', onKey);
  document.documentElement.classList.toggle('no-fullscreen', !document.fullscreenEnabled);
  window.addEventListener('hashchange', onHash);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void recheckScenes();
    if (!document.hidden && state.route === 'lessons') void syncLessons();
  });
  window.addEventListener('storage', event => {
    if (event.key === 'cism.premium.dev' && (sceneSession || state.route === 'scenes')) render();
  });
  if (state.route === 'scenes') render();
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
    if (event.key === state.memoryKey) {
      state.store = loadStore(localStorage, state.memoryKey);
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
      if (AUTH_BACK?.code) {
        const result = await exchangeReturn(conn.supabase.auth, AUTH_BACK.code);
        failure = result.failure;
        state.recovery = result.recovery;
      } else if (AUTH_BACK?.tokenHash) {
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
        void account.adopt(session);
      });
      if (data.session) await account.adopt(data.session);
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
  if (returnToPass && state.user && !state.recovery) location.hash = '#/pass';
  const route = currentRoute();
  state.ready = true;
  if (CHECKOUT_DONE && state.user) void confirmPurchase();
  if (route === 'session' && !state.session) tryResume();
  state.route = state.session && route !== 'scenes' && route !== 'lessons' ? 'session' : (route === 'session' ? 'practice' : route);
  render();
}

boot();
