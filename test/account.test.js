// Phases 1.2, 1.3 and 2.2: identity changes, entitlement loading and the waitlist, with
// mocked async calls whose resolution order each test controls. No network, no analytics.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccount } from '../js/account.js';
import { passStatus } from '../js/premium.js';
import { createMemoryStorage, emptyStore, GUEST_KEY, loadStore, saveStore, userKey } from '../js/store.js';

function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
const tick = () => new Promise((r) => setTimeout(r, 0));
const A = { id: 'user-a', email: 'a@example.test' };
const B = { id: 'user-b', email: 'b@example.test' };
const C = { id: 'user-c', email: 'c@example.test' };
const FUTURE = '2027-06-16T00:00:00Z';
const attempt = (id, exam = 'cism') => ({ id, questionId: id, bank: 'public', exam, domain: 1, correct: true, at: '2026-12-15T10:00:00Z' });

/** A fake Supabase whose rpc/pull calls wait until the test resolves them, in any order. */
function harness({ storage = createMemoryStorage(), examId = 'cism' } = {}) {
  const calls = [];
  const pulls = [];
  const pushes = [];
  const events = [];
  const supabase = {
    rpc(name, args) {
      const d = deferred();
      calls.push({ name, args, ...d });
      return d.promise;
    }
  };
  const state = { user: null, store: emptyStore(), memoryKey: GUEST_KEY, entitlements: { status: 'guest', rows: [] }, waitlist: { status: '' }, dailyEmail: null, accountMessage: '' };
  let renders = 0;
  const account = createAccount({
    state,
    storage,
    client: () => supabase,
    pullAll: () => { const d = deferred(); pulls.push(d); return d.promise; },
    pushDelta: async (_s, delta, userId) => { pushes.push({ delta, userId }); },
    persist: () => saveStore(storage, state.store, state.memoryKey),
    render: () => { renders++; },
    exam: () => examId,
    track: (name, data) => events.push({ name, data })
  });
  const pending = (name) => calls.filter((c) => c.name === name);
  return { state, account, calls, pulls, pushes, events, storage, pending, renders: () => renders };
}

const remoteWith = (...ids) => ({ ...emptyStore(), attempts: ids.map((id) => attempt(id)) });

test('guest → signed in: loads the account, clears guest-only state, migration still offered', async () => {
  const storage = createMemoryStorage();
  saveStore(storage, { ...emptyStore(), attempts: [attempt('guest-1')] }, GUEST_KEY);
  const h = harness({ storage });
  h.state.store = loadStore(storage, GUEST_KEY);
  h.state.waitlist = { status: 'guest', exam: 'cism', userId: null };
  const done = h.account.adopt({ user: A });
  assert.equal(h.state.user.id, A.id);
  assert.equal(h.state.entitlements.status, 'loading');
  assert.equal(h.state.waitlist.status, '', 'guest waitlist note cleared');
  assert.deepEqual(h.state.store.attempts, [], 'A’s local copy shown, not the guest store');
  h.pulls[0].resolve(remoteWith('remote-1'));
  await done;
  assert.deepEqual(h.state.store.attempts.map((a) => a.id), ['remote-1']);
  assert.equal(h.state.syncing, false);
  // The guest store is untouched, so the migration banner can still offer it.
  assert.deepEqual(loadStore(storage, GUEST_KEY).attempts.map((a) => a.id), ['guest-1']);
});

test('account A → guest clears entitlements, waitlist and progress at once', async () => {
  const h = harness();
  const first = h.account.adopt({ user: A });
  h.pulls[0].resolve(remoteWith('a-1'));
  await first;
  h.pending('my_entitlements')[0].resolve({ data: [{ exam: 'cism', expires_at: FUTURE }], error: null });
  await tick();
  h.state.waitlist = { status: 'joined', exam: 'cism', userId: A.id };
  assert.equal(passStatus('cism', h.state.entitlements, { host: 'securitycertprep.com' }).status, 'active');
  await h.account.adopt(null);
  assert.equal(h.state.user, null);
  assert.equal(h.state.entitlements.status, 'guest');
  assert.deepEqual(h.state.entitlements.rows, []);
  assert.equal(h.state.waitlist.status, '');
  assert.equal(h.state.memoryKey, GUEST_KEY);
  assert.ok(!h.state.store.attempts.some((a) => a.id === 'a-1'), 'A’s answers not shown to the guest');
});

test('paid A → free B: A’s pass and waitlist note are gone before B’s answers arrive', async () => {
  const h = harness();
  const first = h.account.adopt({ user: A });
  h.pulls[0].resolve(remoteWith());
  await first;
  h.pending('my_entitlements')[0].resolve({ data: [{ exam: 'cism', expires_at: FUTURE }], error: null });
  await tick();
  h.state.waitlist = { status: 'joined', exam: 'cism', userId: A.id };
  h.account.adopt({ user: B });
  assert.equal(passStatus('cism', h.state.entitlements, { host: 'x.test' }).premium, false);
  assert.equal(passStatus('cism', h.state.entitlements, { host: 'x.test' }).status, 'loading');
  assert.equal(h.state.waitlist.status, '');
  h.pending('my_entitlements')[1].resolve({ data: [], error: null });
  await tick();
  assert.equal(passStatus('cism', h.state.entitlements, { host: 'x.test' }).status, 'none');
});

test('free A → paid B gets B’s pass', async () => {
  const h = harness();
  h.account.adopt({ user: A });
  h.pending('my_entitlements')[0].resolve({ data: [], error: null });
  h.account.adopt({ user: B });
  h.pending('my_entitlements')[1].resolve({ data: [{ exam: 'all', expires_at: FUTURE }], error: null });
  await tick();
  assert.equal(h.state.user.id, B.id);
  assert.equal(passStatus('cism', h.state.entitlements, { host: 'x.test' }).status, 'active');
});

test('A → B → C with responses out of order settles on C, and nobody’s data lands in another key', async () => {
  const storage = createMemoryStorage();
  const h = harness({ storage });
  h.account.adopt({ user: A });
  h.account.adopt({ user: B });
  const last = h.account.adopt({ user: C });
  assert.equal(h.pulls.length, 3, 'a newer identity is never swallowed by a pending one');
  // C answers first, then B, then A.
  h.pulls[2].resolve(remoteWith('c-1'));
  h.pending('my_entitlements')[2].resolve({ data: [], error: null });
  await last;
  h.pulls[1].resolve(remoteWith('b-1'));
  h.pending('my_entitlements')[1].resolve({ data: [{ exam: 'cism', expires_at: FUTURE }], error: null });
  h.pulls[0].resolve(remoteWith('a-1'));
  h.pending('my_entitlements')[0].resolve({ data: [{ exam: 'all', expires_at: FUTURE }], error: null });
  await tick(); await tick();
  assert.equal(h.state.user.id, C.id);
  assert.deepEqual(h.state.store.attempts.map((a) => a.id), ['c-1']);
  assert.equal(passStatus('cism', h.state.entitlements, { host: 'x.test' }).status, 'none');
  assert.deepEqual(loadStore(storage, userKey(C.id)).attempts.map((a) => a.id), ['c-1']);
  assert.deepEqual(loadStore(storage, userKey(A.id)).attempts, [], 'A’s late pull did not persist anywhere');
  assert.deepEqual(loadStore(storage, userKey(B.id)).attempts, []);
});

test('sign-out while entitlements load: the late answer does not restore a pass', async () => {
  const h = harness();
  h.account.adopt({ user: A });
  await h.account.adopt(null);
  h.pending('my_entitlements')[0].resolve({ data: [{ exam: 'cism', expires_at: FUTURE }], error: null });
  await tick();
  assert.equal(h.state.entitlements.status, 'guest');
  assert.equal(passStatus('cism', h.state.entitlements, { host: 'x.test' }).premium, false);
});

test('sign-out while progress loads: A’s answers are not shown to or saved for the guest', async () => {
  const storage = createMemoryStorage();
  const h = harness({ storage });
  h.account.adopt({ user: A });
  await h.account.adopt(null);
  h.pulls[0].resolve(remoteWith('a-secret'));
  await tick();
  assert.ok(!h.state.store.attempts.some((a) => a.id === 'a-secret'));
  assert.ok(!loadStore(storage, GUEST_KEY).attempts.some((a) => a.id === 'a-secret'), 'not persisted to the guest key');
  assert.equal(h.state.syncing, false);
});

test('account switch while a waitlist request is pending: B never sees A’s confirmation', async () => {
  const h = harness();
  h.account.adopt({ user: A });
  const join = h.account.joinWaitlist();
  assert.equal(h.state.waitlist.status, 'busy');
  h.account.adopt({ user: B });
  h.pending('join_pass_waitlist')[0].resolve({ data: 'joined', error: null });
  await join;
  assert.equal(h.state.user.id, B.id);
  assert.equal(h.state.waitlist.status, '');
});

test('a late entitlement answer from an earlier login of the same user is ignored after a retry', async () => {
  const h = harness();
  h.account.adopt({ user: A });
  const retry = h.account.loadEntitlements();
  h.pending('my_entitlements')[1].resolve({ data: [], error: null });
  await retry;
  h.pending('my_entitlements')[0].resolve({ data: [{ exam: 'cism', expires_at: FUTURE }], error: null });
  await tick();
  assert.equal(passStatus('cism', h.state.entitlements, { host: 'x.test' }).status, 'none', 'stale response did not win');
});

test('same-user token refresh changes nothing and refetches nothing', async () => {
  const h = harness();
  const first = h.account.adopt({ user: A });
  h.pulls[0].resolve(remoteWith('a-1'));
  await first;
  h.pending('my_entitlements')[0].resolve({ data: [{ exam: 'cism', expires_at: FUTURE }], error: null });
  await tick();
  h.state.waitlist = { status: 'joined', exam: 'cism', userId: A.id };
  const callsBefore = h.calls.length;
  await h.account.adopt({ user: { ...A, email: 'a@example.test' } });
  assert.equal(h.calls.length, callsBefore);
  assert.equal(h.pulls.length, 1);
  assert.equal(h.state.waitlist.status, 'joined');
  assert.equal(h.state.entitlements.status, 'ready');
});

test('a second adopt() for the same user waits for the first sync (start-up path)', async () => {
  const h = harness();
  const first = h.account.adopt({ user: A });
  let second = false;
  h.account.adopt({ user: A }).then(() => { second = true; });
  await tick();
  assert.equal(second, false);
  h.pulls[0].resolve(remoteWith());
  await first; await tick();
  assert.equal(second, true);
});

test('local answers missing from the account are pushed for that account only', async () => {
  const storage = createMemoryStorage();
  saveStore(storage, { ...emptyStore(), attempts: [attempt('a-local')] }, userKey(A.id));
  const h = harness({ storage });
  const first = h.account.adopt({ user: A });
  h.pulls[0].resolve(remoteWith());
  await first;
  assert.equal(h.pushes.length, 1);
  assert.equal(h.pushes[0].userId, A.id);
});

// 1.3 entitlement states

async function loaded(response, { reject = false } = {}) {
  const h = harness();
  h.account.adopt({ user: A });
  const call = h.pending('my_entitlements')[0];
  if (reject) call.reject(new Error('offline')); else call.resolve(response);
  await tick();
  return h;
}
const status = (h, exam = 'cism', now) => passStatus(exam, h.state.entitlements, { host: 'securitycertprep.com', now });

test('entitlements: guest, loading, empty, per-exam, all, several', async () => {
  const h = harness();
  assert.equal(status(h).status, 'guest');
  h.account.adopt({ user: A });
  assert.equal(status(h).status, 'loading');
  assert.equal(status(h).premium, false, 'no access before the check returns');
  assert.equal(status(await loaded({ data: [], error: null })).status, 'none');
  const per = await loaded({ data: [{ exam: 'cism', expires_at: FUTURE }], error: null });
  assert.equal(status(per).status, 'active');
  assert.equal(status(per, 'cissp').status, 'none');
  const all = await loaded({ data: [{ exam: 'all', expires_at: FUTURE }], error: null });
  assert.equal(status(all, 'cissp').status, 'active');
  const many = await loaded({ data: [{ exam: 'cism', expires_at: '2027-01-01T00:00:00Z' }, { exam: 'all', expires_at: FUTURE }], error: null });
  assert.equal(status(many).pass.expires_at, FUTURE, 'latest expiry wins');
});

test('entitlements: expiry, exact boundary, invalid timestamps and malformed rows', async () => {
  const now = new Date('2027-06-16T00:00:00Z');
  const h = await loaded({ data: [{ exam: 'cism', expires_at: FUTURE }], error: null });
  assert.equal(status(h, 'cism', now).status, 'none', 'expires exactly at expires_at');
  assert.equal(status(h, 'cism', new Date(now - 1)).status, 'active');
  const expired = await loaded({ data: [{ exam: 'cism', expires_at: '2026-01-01T00:00:00Z' }], error: null });
  assert.equal(status(expired).status, 'none');
  const bad = await loaded({ data: [{ exam: 'cism', expires_at: 'soon' }, null, { exam: 7, expires_at: FUTURE }, { expires_at: FUTURE }], error: null });
  assert.equal(status(bad).status, 'none');
  assert.deepEqual(bad.state.entitlements.rows, []);
  const notArray = await loaded({ data: { exam: 'cism' }, error: null });
  assert.equal(status(notArray).status, 'error');
});

test('entitlements: an RPC error or a thrown network error is "error", not "free"; retry recovers', async () => {
  const rpcError = await loaded({ data: null, error: { message: 'function does not exist' } });
  assert.equal(status(rpcError).status, 'error');
  assert.equal(status(rpcError).premium, false);
  const thrown = await loaded(null, { reject: true });
  assert.equal(status(thrown).status, 'error');
  const retry = thrown.account.loadEntitlements();
  assert.equal(status(thrown).status, 'loading');
  thrown.pending('my_entitlements')[1].resolve({ data: [{ exam: 'cism', expires_at: FUTURE }], error: null });
  await retry;
  assert.equal(status(thrown).status, 'active');
});

test('entitlements are fetched once per identity, not per render', async () => {
  const h = harness();
  h.account.adopt({ user: A });
  for (let i = 0; i < 5; i++) passStatus('cism', h.state.entitlements);
  assert.equal(h.pending('my_entitlements').length, 1);
});

test('switching exams during loading: the one response serves every exam', async () => {
  const h = harness();
  h.account.adopt({ user: A });
  assert.equal(status(h, 'cism').status, 'loading');
  assert.equal(status(h, 'cissp').status, 'loading');
  h.pending('my_entitlements')[0].resolve({ data: [{ exam: 'cissp', expires_at: FUTURE }], error: null });
  await tick();
  assert.equal(status(h, 'cism').status, 'none');
  assert.equal(status(h, 'cissp').status, 'active');
});

// 2.2 waitlist

test('waitlist: guests are counted in analytics only, once, with no database call', async () => {
  const h = harness();
  h.state.user = null;
  const noClient = createAccount({ ...{}, state: h.state, storage: h.storage, client: () => null, pullAll: async () => emptyStore(), pushDelta: async () => {}, persist: () => {}, render: () => {}, exam: () => 'cism', track: (n, d) => h.events.push({ name: n, data: d }) });
  await noClient.joinWaitlist();
  await noClient.joinWaitlist();
  assert.equal(h.calls.length, 0);
  assert.equal(h.state.waitlist.status, 'guest');
  assert.deepEqual(h.events, [{ name: 'pass-waitlist', data: { exam: 'cism', signedIn: false } }]);
});

test('waitlist: joined, already, rapid double clicks', async () => {
  const h = harness();
  h.account.adopt({ user: A });
  const one = h.account.joinWaitlist();
  const two = h.account.joinWaitlist();
  assert.equal(h.pending('join_pass_waitlist').length, 1, 'second click ignored while busy');
  h.pending('join_pass_waitlist')[0].resolve({ data: 'joined', error: null });
  await Promise.all([one, two]);
  assert.equal(h.state.waitlist.status, 'joined');
  await h.account.joinWaitlist();
  assert.equal(h.pending('join_pass_waitlist').length, 1, 'no repeat call after success');
  assert.deepEqual(h.events.map((e) => e.name), ['pass-waitlist', 'pass-waitlist-joined']);

  const again = harness();
  again.account.adopt({ user: B });
  const join = again.account.joinWaitlist();
  again.pending('join_pass_waitlist')[0].resolve({ data: 'already', error: null });
  await join;
  assert.equal(again.state.waitlist.status, 'already');
});

test('waitlist: a join confirmed from the emailed link is not counted as a second click', async () => {
  const h = harness();
  h.account.adopt({ user: A });
  const join = h.account.joinWaitlist({ count: false });
  h.pending('join_pass_waitlist')[0].resolve({ data: 'joined', error: null });
  await join;
  assert.equal(h.state.waitlist.status, 'joined');
  assert.deepEqual(h.events.map((e) => e.name), ['pass-waitlist-joined']);
});

test('waitlist: RPC error, thrown error and unexpected values are errors; retry works', async () => {
  for (const outcome of [{ data: null, error: { message: 'nope' } }, 'throw', { data: 'ok', error: null }, { data: true, error: null }, { data: undefined, error: null }]) {
    const h = harness();
    h.account.adopt({ user: A });
    const join = h.account.joinWaitlist();
    const call = h.pending('join_pass_waitlist')[0];
    if (outcome === 'throw') call.reject(new Error('offline')); else call.resolve(outcome);
    await join;
    assert.equal(h.state.waitlist.status, 'error', JSON.stringify(outcome));
    assert.equal(h.events.at(-1).name, 'pass-waitlist-error');
    const retry = h.account.joinWaitlist();
    assert.equal(h.state.waitlist.status, 'busy', 'retry allowed');
    h.pending('join_pass_waitlist')[1].resolve({ data: 'joined', error: null });
    await retry;
    assert.equal(h.state.waitlist.status, 'joined');
  }
});

test('waitlist: sign-out after confirmation clears it; another exam is scoped separately', async () => {
  const h = harness();
  h.account.adopt({ user: A });
  const join = h.account.joinWaitlist();
  h.pending('join_pass_waitlist')[0].resolve({ data: 'joined', error: null });
  await join;
  await h.account.adopt(null);
  assert.equal(h.state.waitlist.status, '');

  let exam = 'cism';
  const s = harness();
  const acc = createAccount({ state: s.state, storage: s.storage, client: () => ({ rpc: async () => ({ data: 'joined', error: null }) }), pullAll: async () => emptyStore(), pushDelta: async () => {}, persist: () => {}, render: () => {}, exam: () => exam });
  await acc.adopt({ user: A });
  await acc.joinWaitlist();
  assert.equal(s.state.waitlist.exam, 'cism');
  const { viewPass } = await import('../js/views.js');
  const { setExam } = await import('../js/domains.js');
  const page = () => viewPass({ waitlist: s.state.waitlist, access: { status: 'none' }, user: A, userEmail: A.email, currency: 'USD' });
  assert.match(page(), /You’re on the waitlist for the CISM exam pass/);
  try {
    exam = 'cissp';
    setExam('cissp');
    // The page for another exam does not show the CISM confirmation, and offers the button again.
    assert.doesNotMatch(page(), /You’re on the waitlist/);
    assert.match(page(), /data-act="join-waitlist"/);
  } finally {
    setExam('cism');
  }
});

test('waitlist: an analytics failure does not stop the registration', async () => {
  const h = harness();
  const acc = createAccount({ state: h.state, storage: h.storage, client: () => ({ rpc: async (name) => (name === 'join_pass_waitlist' ? { data: 'joined', error: null } : { data: [], error: null }) }), pullAll: async () => emptyStore(), pushDelta: async () => {}, persist: () => {}, render: () => {}, exam: () => 'cism', track: () => { throw new Error('blocked'); } });
  await acc.adopt({ user: A });
  await acc.joinWaitlist();
  assert.equal(h.state.waitlist.status, 'joined');
});

test('daily email switch from A is not shown for B', async () => {
  const h = harness();
  h.account.adopt({ user: A });
  h.account.adopt({ user: B });
  h.pending('my_daily_email')[0].resolve({ data: ['cism'], error: null });
  await tick();
  assert.equal(h.state.dailyEmail, null);
});

test('waitlist: a rate-limited request says so, counts as an error event, and can be retried later', async () => {
  const h = harness();
  h.account.adopt({ user: A });
  const join = h.account.joinWaitlist();
  h.pending('join_pass_waitlist')[0].resolve({ data: null, error: { message: 'rate_limited' } });
  await join;
  assert.equal(h.state.waitlist.status, 'limited');
  assert.deepEqual(h.events.at(-1), { name: 'pass-waitlist-error', data: { exam: 'cism', reason: 'rate-limited' } });
  const { viewPass } = await import('../js/views.js');
  const page = viewPass({ waitlist: h.state.waitlist, access: { status: 'none' }, user: A, currency: 'USD' });
  assert.match(page, /Too many tries in the last hour/);
  assert.match(page, /data-act="join-waitlist"/, 'button still offered');
});
