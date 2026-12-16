import { reviewCard, cardKey } from './srs.js';

export const GUEST_KEY = 'cism.practice.v1';
export const DAILY_KEY = 'cismDaily_v1';

export function emptyStore() {
  return {
    version: 1,
    examDates: {},
    attempts: [],
    sessions: [],
    banks: [],
    srs: {},
    migratedTo: null
  };
}

export function userKey(uid) {
  return `cism.practice.u.${uid}`;
}

export function createMemoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); }
  };
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

export function normalizeStore(raw) {
  const base = emptyStore();
  if (!raw || typeof raw !== 'object') return base;
  return {
    version: 1,
    examDates: raw.examDates || {},
    attempts: asArray(raw.attempts),
    sessions: asArray(raw.sessions),
    banks: asArray(raw.banks).filter((bank) => bank && bank.id && Array.isArray(bank.questions)),
    srs: raw.srs && typeof raw.srs === 'object' ? raw.srs : {},
    migratedTo: raw.migratedTo || null
  };
}

export function loadStore(storage, key = GUEST_KEY) {
  try {
    const raw = storage.getItem(key);
    if (!raw) return emptyStore();
    return normalizeStore(JSON.parse(raw));
  } catch {
    return emptyStore();
  }
}

export function saveStore(storage, store, key = GUEST_KEY) {
  storage.setItem(key, JSON.stringify(normalizeStore(store)));
}

export function withAttempt(store, attempt) {
  if (!attempt?.id) return store;
  if (store.attempts.some((row) => row.id === attempt.id)) return store;
  return { ...store, attempts: store.attempts.concat(attempt) };
}

export function withAttempts(store, attempts) {
  return attempts.reduce((next, attempt) => withAttempt(next, attempt), store);
}

export function withSession(store, session) {
  if (!session?.id) return store;
  const sessions = store.sessions.slice();
  const index = sessions.findIndex((row) => row.id === session.id);
  if (index >= 0) sessions[index] = session;
  else sessions.push(session);
  return { ...store, sessions };
}

export function withSrs(store, key, card) {
  return { ...store, srs: { ...store.srs, [key]: card } };
}

export function scheduleAttempt(store, attempt, grade, now = Date.now()) {
  if (!attempt || attempt.skipped) return store;
  let resolved = grade;
  if (!resolved) {
    if (attempt.mode === 'srs') return store;
    resolved = attempt.correct && attempt.confidence !== 'guess' ? 'good' : 'again';
  }
  const key = cardKey(attempt.bank, attempt.questionId);
  return withSrs(store, key, reviewCard(store.srs[key], resolved, now));
}

export function withBank(store, bank) {
  const banks = store.banks.filter((row) => row.id !== bank.id).concat(bank);
  return { ...store, banks };
}

export function withoutBank(store, bankId) {
  return { ...store, banks: store.banks.filter((bank) => bank.id !== bankId) };
}

function unionById(primary, extra) {
  const map = new Map();
  for (const row of extra || []) if (row?.id) map.set(row.id, row);
  for (const row of primary || []) if (row?.id) map.set(row.id, row);
  return [...map.values()];
}

export function mergeStores(remote, local) {
  const remoteStore = normalizeStore(remote);
  const localStore = normalizeStore(local);
  const srs = { ...localStore.srs };
  for (const [key, card] of Object.entries(remoteStore.srs)) {
    const current = srs[key];
    if (!current || String(card.updatedAt || '') >= String(current.updatedAt || '')) srs[key] = card;
  }
  // Confidence stays on this device when the cloud returns the same attempt.
  const ratings = new Map(localStore.attempts.filter(a => a.confidence).map(a => [a.id, a.confidence]));
  return normalizeStore({
    examDates: localStore.examDates,
    attempts: unionById(remoteStore.attempts, localStore.attempts).map(a =>
      ratings.has(a.id) ? { ...a, confidence: ratings.get(a.id) } : a),
    sessions: unionById(remoteStore.sessions, localStore.sessions),
    banks: unionById(remoteStore.banks, localStore.banks),
    srs,
    migratedTo: localStore.migratedTo || remoteStore.migratedTo
  });
}

export function guestDelta(guest, user) {
  const userStore = normalizeStore(user);
  const guestStore = normalizeStore(guest);
  const attemptIds = new Set(userStore.attempts.map((row) => row.id));
  const sessionIds = new Set(userStore.sessions.map((row) => row.id));
  const bankIds = new Set(userStore.banks.map((row) => row.id));
  const srs = {};
  for (const [key, card] of Object.entries(guestStore.srs)) {
    if (!userStore.srs[key]) srs[key] = card;
  }
  return {
    attempts: guestStore.attempts.filter((row) => !attemptIds.has(row.id)),
    sessions: guestStore.sessions.filter((row) => !sessionIds.has(row.id)),
    banks: guestStore.banks.filter((row) => !bankIds.has(row.id)),
    srs
  };
}

export function deltaCount(delta) {
  return delta.attempts.length + delta.sessions.length + delta.banks.length + Object.keys(delta.srs).length;
}

export function applyDelta(store, delta) {
  let next = withAttempts(store, delta.attempts || []);
  for (const session of delta.sessions || []) next = withSession(next, session);
  for (const bank of delta.banks || []) next = withBank(next, bank);
  for (const [key, card] of Object.entries(delta.srs || {})) {
    if (!next.srs[key]) next = withSrs(next, key, card);
  }
  return next;
}

export function exportPayload(store) {
  const clean = normalizeStore(store);
  return {
    app: 'cism-practice',
    version: 1,
    exportedAt: new Date().toISOString(),
    attempts: clean.attempts,
    sessions: clean.sessions,
    banks: clean.banks,
    srs: clean.srs
  };
}

export function payloadToDelta(payload) {
  if (!payload || typeof payload !== 'object') {
    return { error: 'That file is not a CISM Practice export.' };
  }
  if (payload.app && payload.app !== 'cism-practice') {
    return { error: 'That file is not a CISM Practice export.' };
  }
  return {
    delta: {
      attempts: asArray(payload.attempts),
      sessions: asArray(payload.sessions),
      banks: asArray(payload.banks).filter((bank) => bank && bank.id && Array.isArray(bank.questions)),
      srs: payload.srs && typeof payload.srs === 'object' ? payload.srs : {}
    }
  };
}

export function readDailyStreak(storage, exam) {
  try {
    const raw = storage.getItem(exam ? `daily.${exam}.v1` : DAILY_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return {
      points: data.points || 0,
      streak: data.streak || 0,
      completed: data.completedDays ? Object.keys(data.completedDays).length : 0
    };
  } catch {
    return null;
  }
}
