/**
 * Account-scoped state: who is signed in, their progress store, their exam passes,
 * their waitlist button and their daily-email switch.
 *
 * Every identity change (guest → A, A → B, A → guest) bumps a generation number and clears
 * the previous identity's state at once. Async work captures the generation when it starts
 * and drops its result if the identity changed meanwhile, so a late answer for A can never
 * update B, a guest, or A's own state after a sign-out. Same-user events (token refresh) change nothing.
 */
import { cleanEntitlements } from './premium.js';
import { applyDelta, deltaCount, emptyStore, GUEST_KEY, guestDelta, loadStore, mergeStores, payloadToDelta, saveStore, userKey, withBank } from './store.js';
import { examOf } from './domains.js';
import { parseBankFile } from './import-bank.js';
import { uid } from './format.js';
import { isMissingRelation } from './sync.js';
import { freshCohortState } from './cohorts.js';
import { freshStudy } from './study-areas.js';

/** Fresh account-scoped fields for an identity (null = guest). */
export function identityFields(user) {
  return {
    user: user || null,
    memoryKey: user ? userKey(user.id) : GUEST_KEY,
    entitlements: { status: user ? 'loading' : 'guest', rows: [], userId: user?.id || null },
    waitlist: { status: '', exam: '', userId: user?.id || null },
    dailyEmail: null,
    cohort: freshCohortState(),
    study: freshStudy(),
    hideMigration: false,
    // A confirmation such as "Delete my cloud data" belongs to the identity that opened it, and so do
    // status lines such as "Cloud data deleted."
    dialog: null,
    notice: '',
    importErrors: [],
    syncing: Boolean(user)
  };
}

/**
 * @param deps.state     the app's state object (mutated)
 * @param deps.storage   localStorage
 * @param deps.client    () => the Supabase client, or null
 * @param deps.pullAll   (supabase) => remote store
 * @param deps.pushDelta (supabase, delta, userId) => void
 * @param deps.persist   () => void, saves state.store under state.memoryKey
 * @param deps.render    () => void
 * @param deps.billing   true when subscriptions exist (CONFIG.passBilling)
 * @param deps.exam      () => current exam id
 * @param deps.track     (event, data) => void; failures are ignored
 * @param deps.onIdentity (user, generation) => void, after the switch and before any await
 * @param deps.examName  () => current exam name, for messages
 * @param deps.remote    { deleteAttemptsRemote, deleteAllRemote, pushBank }: account writes, from sync.js
 * @param deps.cloud     (task) => void, runs task(supabase, userId) for the current account, reporting failures
 */
export function createAccount(deps) {
  const { state, storage, client, pullAll, pushDelta, persist, render, exam } = deps;
  let generation = 0;
  let entitlementRequest = 0;
  /** The current identity's first sync, so a repeat adopt() for the same user can wait for it. */
  let syncing = null;
  const track = (name, data) => {
    try { deps.track?.(name, data); } catch { /* analytics must never block anything */ }
  };

  const isCurrent = (token) => token === generation;

  function adopt(session) {
    const user = session?.user || null;
    if ((user?.id || null) === (state.user?.id || null)) {
      if (user) state.user = user;
      return syncing || Promise.resolve();
    }
    const token = ++generation;
    syncing = switchTo(user, token).finally(() => {
      if (isCurrent(token)) syncing = null;
    });
    return syncing;
  }

  async function switchTo(user, token) {
    Object.assign(state, identityFields(user));
    state.accountMessage = '';
    // Never show the previous identity's progress while this one loads.
    state.store = loadStore(storage, state.memoryKey);
    deps.onIdentity?.(user, token);
    if (!user) {
      render();
      return;
    }
    void loadEntitlements();
    void loadDailyEmail();
    render();
    const local = state.store;
    try {
      const remoteStore = await pullAll(client());
      if (!isCurrent(token)) return;
      const extra = guestDelta(local, remoteStore);
      state.store = mergeStores(remoteStore, local);
      persist();
      if (deltaCount(extra)) await pushDelta(client(), extra, user.id);
      if (!isCurrent(token)) return;
      state.accountMessage = '';
    } catch (error) {
      if (!isCurrent(token)) return;
      state.store = loadStore(storage, state.memoryKey);
      state.accountMessage = isMissingRelation(error)
        ? 'Signed in. Answer history stays in this browser until the attempts table exists.'
        : error.message;
    }
    state.syncing = false;
    render();
  }

  /** Reads my_entitlements(). On failure the status is 'error' (not "no pass") and no access is given. */
  async function loadEntitlements() {
    const user = state.user;
    const supabase = client();
    if (!user || !supabase) return;
    const token = generation;
    const request = ++entitlementRequest;
    state.entitlements = { status: 'loading', rows: [], userId: user.id };
    render();
    let next;
    try {
      const [{ data, error }, subs] = await Promise.all([
        supabase.rpc('my_entitlements'),
        deps.billing ? supabase.rpc('my_pass_subscriptions') : { data: [] }
      ]);
      next = error || !Array.isArray(data)
        ? { status: 'error', rows: [] }
        : { status: 'ready', rows: cleanEntitlements(data), subscriptions: subs.data || [], billingError: Boolean(subs.error) };
    } catch {
      next = { status: 'error', rows: [] };
    }
    if (!isCurrent(token) || request !== entitlementRequest) return;
    state.entitlements = { ...next, userId: user.id };
    deps.onEntitlements?.();
    render();
  }

  /**
   * The waitlist button. Guests are counted in analytics only (no database row).
   * Signed-in users are added once per exam; only 'joined' or 'already' from the RPC count as success.
   */
  async function joinWaitlist({ count = true } = {}) {
    const examId = exam();
    const current = state.waitlist || {};
    if (current.status === 'busy') return;
    const user = state.user;
    const supabase = client();
    if (!user || !supabase) {
      if (current.status === 'guest' && current.exam === examId) return;
      state.waitlist = { status: 'guest', exam: examId, userId: null };
      track('pass-waitlist', { exam: examId, signedIn: false });
      render();
      return;
    }
    if ((current.status === 'joined' || current.status === 'already') && current.exam === examId) return;
    const token = generation;
    state.waitlist = { status: 'busy', exam: examId, userId: user.id };
    // A join confirmed from an emailed link was already counted when the guest sent the form.
    if (count) track('pass-waitlist', { exam: examId, signedIn: true });
    render();
    let status = 'error';
    try {
      const { data, error } = await supabase.rpc('join_pass_waitlist', { p_exam: examId });
      if (!error && (data === 'joined' || data === 'already')) status = data;
      else if (/rate_limited/.test(error?.message || '')) status = 'limited';
    } catch { /* network failure: allow a retry */ }
    if (!isCurrent(token) || state.waitlist.exam !== examId) return;
    state.waitlist = { status, exam: examId, userId: user.id };
    if (status === 'limited') track('pass-waitlist-error', { exam: examId, reason: 'rate-limited' });
    else track(`pass-waitlist-${status}`, { exam: examId });
    render();
  }

  // The daily email switch on the Account page (supabase/migrations/006_account_daily_email.sql).
  async function loadDailyEmail() {
    const supabase = client();
    if (!supabase || !state.user) return;
    const token = generation;
    let value = null;
    try {
      const { data, error } = await supabase.rpc('my_daily_email');
      value = error || !Array.isArray(data) ? null : data;
    } catch { /* hidden until it loads */ }
    if (!isCurrent(token)) return;
    state.dailyEmail = value;
    render();
  }

  /** The daily email switch. A response that arrives after an identity change is dropped. */
  async function setDailyEmail(on) {
    const supabase = client();
    if (!supabase || !state.user) return;
    const token = generation;
    const before = state.dailyEmail;
    state.dailyEmail = 'busy';
    render();
    let data = null;
    let error = null;
    try {
      ({ data, error } = await supabase.rpc('set_my_daily_email', { p_exam: exam(), p_on: on }));
    } catch (thrown) {
      error = thrown;
    }
    if (!isCurrent(token)) return;
    const saved = !error && Array.isArray(data) && data.includes(exam()) === on;
    state.dailyEmail = saved ? data : before;
    const name = deps.examName();
    state.accountMessage = !saved
      ? 'Could not change the daily email. Try again in a minute.'
      : on ? `Daily ${name} email is on. The first question arrives at 07:00 Amsterdam time.` : `Daily ${name} email is off.`;
    render();
    return saved;
  }

  /** Saves this browser's guest progress to the signed-in account that asked for it, and nowhere else. */
  async function migrateGuest(shouldClear) {
    const user = state.user;
    if (!user) return;
    const delta = guestDelta(loadStore(storage, GUEST_KEY), state.store);
    if (!deltaCount(delta)) return;
    const token = generation;
    try {
      if (client()) await pushDelta(client(), delta, user.id);
    } catch (error) {
      if (!isCurrent(token)) return;
      state.accountMessage = error.message;
      render();
      return;
    }
    if (!isCurrent(token)) return;
    state.store = applyDelta(state.store, delta);
    persist();
    if (shouldClear) saveStore(storage, { ...emptyStore(), migratedTo: user.id }, GUEST_KEY);
    state.notice = 'Guest progress is saved to your account.';
    state.hideMigration = true;
    state.accountMessage = '';
    render();
  }

  /** Deletes this exam's answers for the identity that asked: in the account first, then in this browser. */
  async function deleteProgress() {
    const examId = exam();
    const name = deps.examName();
    const token = generation;
    const user = state.user;
    let cloudNote = '';
    if (client() && user) {
      try {
        await deps.remote.deleteAttemptsRemote(client(), user.id, examId);
        cloudNote = ' and your account';
      } catch (error) {
        if (!isCurrent(token)) return;
        if (!isMissingRelation(error)) {
          state.accountMessage = error.message;
          state.notice = 'Account answer history was not deleted. The copy in this browser is unchanged.';
          render();
          return;
        }
        cloudNote = '. The account table is not there yet, so nothing was removed in the cloud';
      }
    }
    // Another identity is showing now: its progress must not be touched. The account's rows are gone,
    // so clear that account's own copy in this browser too (as wipeCloud does).
    if (!isCurrent(token)) {
      if (user) {
        const saved = loadStore(storage, userKey(user.id));
        saveStore(storage, { ...saved, attempts: saved.attempts.filter((row) => examOf(row) !== examId) }, userKey(user.id));
      }
      return;
    }
    state.store = { ...state.store, attempts: state.store.attempts.filter((row) => examOf(row) !== examId) };
    persist();
    state.notice = `Answer history for ${name} was deleted from this browser${cloudNote}.`;
    render();
  }

  /** Deletes the account's cloud data, then clears the local copy of that same account only. */
  async function wipeCloud() {
    const user = state.user;
    if (!client() || !user) return;
    const token = generation;
    try {
      await deps.remote.deleteAllRemote(client(), user.id);
    } catch (error) {
      if (!isCurrent(token)) return;
      state.accountMessage = error.message;
      render();
      return;
    }
    if (isCurrent(token)) {
      state.store = emptyStore();
      persist();
      state.notice = 'Cloud data deleted.';
      render();
    } else {
      // The cloud rows are gone; also clear that account's copy in this browser, not the current one.
      saveStore(storage, emptyStore(), userKey(user.id));
    }
  }

  /**
   * Imports a question bank or restores an export into the identity that chose the file.
   * @param file { name, size, text() }
   * @param kind 'restore' or 'import-bank'
   */
  async function importFile(file, kind, bankName = '') {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      state.importErrors = ['That file is larger than 2 MB.'];
      render();
      return;
    }
    const token = generation;
    const text = await file.text();
    if (!isCurrent(token)) return;
    if (kind === 'restore') {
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
      deps.cloud?.(async (supabase, userId) => pushDelta(supabase, parsed.delta, userId));
      render();
      return;
    }
    const parsed = parseBankFile(file.name, text);
    if (parsed.errors.length || !parsed.questions.length) {
      state.importErrors = parsed.errors.length ? parsed.errors : ['No questions found in that file.'];
      render();
      return;
    }
    const id = uid();
    const bank = {
      id,
      name: bankName || parsed.name || 'Imported bank',
      exam: exam(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      questions: parsed.questions.map((question) => ({ ...question, bank: id }))
    };
    state.store = withBank(state.store, bank);
    persist();
    state.importErrors = [];
    state.notice = `Imported “${bank.name}” (${bank.questions.length}). It stays private to you.`;
    deps.cloud?.(async (supabase, userId) => deps.remote.pushBank(supabase, bank, userId));
    render();
  }

  return {
    adopt,
    loadEntitlements,
    joinWaitlist,
    loadDailyEmail,
    setDailyEmail,
    migrateGuest,
    deleteProgress,
    wipeCloud,
    importFile,
    isCurrent,
    get generation() { return generation; }
  };
}
