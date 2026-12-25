// Independent review follow-up: account-scoped operations that await something must not land on the
// identity that is current when they finish. Each test switches identity while the operation is pending.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccount } from '../js/account.js';
import { createMemoryStorage, emptyStore, GUEST_KEY, loadStore, saveStore, userKey } from '../js/store.js';

function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
const tick = () => new Promise((r) => setTimeout(r, 0));
const A = { id: 'user-a', email: 'a@example.test' };
const B = { id: 'user-b', email: 'b@example.test' };
const attempt = (id, exam = 'cism') => ({ id, questionId: id, bank: 'public', exam, domain: 1, correct: true, at: '2026-12-15T10:00:00Z' });
const storeWith = (...ids) => ({ ...emptyStore(), attempts: ids.map((id) => attempt(id)) });

/** Every network call waits for the test; pulls resolve to whatever each account has in `remoteStores`. */
function harness(storage = createMemoryStorage()) {
  const waits = [];
  const wait = (name, args) => { const d = deferred(); waits.push({ name, args, ...d }); return d.promise; };
  const remoteStores = {};
  const state = { user: null, store: emptyStore(), memoryKey: GUEST_KEY, entitlements: { status: 'guest', rows: [] }, waitlist: { status: '' }, dailyEmail: null, accountMessage: '', notice: '', importErrors: [], dialog: null };
  const cloudTasks = [];
  const account = createAccount({
    state,
    storage,
    client: () => ({ rpc: (name, args) => (name === 'set_my_daily_email' ? wait(name, args) : Promise.resolve({ data: name === 'my_daily_email' ? [] : [], error: null })) }),
    pullAll: async () => remoteStores[state.user?.id] || emptyStore(),
    pushDelta: (_s, delta, userId) => wait('pushDelta', { delta, userId }),
    persist: () => saveStore(storage, state.store, state.memoryKey),
    render: () => {},
    exam: () => 'cism',
    examName: () => 'CISM',
    remote: {
      deleteAttemptsRemote: (_s, userId, exam) => wait('deleteAttemptsRemote', { userId, exam }),
      deleteAllRemote: (_s, userId) => wait('deleteAllRemote', { userId }),
      pushBank: async () => {}
    },
    cloud: (task) => cloudTasks.push({ task, userId: state.user?.id }),
    track: () => {}
  });
  const pending = (name) => waits.filter((w) => w.name === name);
  return { state, account, storage, remoteStores, pending, cloudTasks };
}

/** Signs in as `user` with `local` answers already in this browser for that account. */
async function signIn(h, user, ...local) {
  saveStore(h.storage, storeWith(...local), userKey(user.id));
  h.remoteStores[user.id] = storeWith(...local);
  await h.account.adopt({ user });
}

test('cloud progress deletion finishing after a switch does not erase the new account’s answers', async () => {
  const h = harness();
  await signIn(h, A, 'a-1');
  const del = h.account.deleteProgress();
  await signIn(h, B, 'b-1', 'b-2');
  h.pending('deleteAttemptsRemote')[0].resolve();
  await del;
  assert.equal(h.pending('deleteAttemptsRemote')[0].args.userId, A.id, 'the cloud call was for A');
  assert.deepEqual(h.state.store.attempts.map((a) => a.id), ['b-1', 'b-2'], 'B’s answers on screen kept');
  assert.deepEqual(loadStore(h.storage, userKey(B.id)).attempts.map((a) => a.id), ['b-1', 'b-2'], 'B’s saved answers kept');
  assert.deepEqual(loadStore(h.storage, userKey(A.id)).attempts, [], 'A’s own browser copy cleared, as A asked');
});

test('a status line or import error from one identity is not shown to the next', async () => {
  const h = harness();
  await signIn(h, A);
  h.state.notice = 'Cloud data deleted.';
  h.state.importErrors = ['That file is not valid JSON.'];
  await signIn(h, B);
  assert.equal(h.state.notice, '');
  assert.deepEqual(h.state.importErrors, []);
  h.state.notice = 'Imported “Mine” (1).';
  await h.account.adopt(null);
  assert.equal(h.state.notice, '');
});

test('progress deletion still works when nobody switches', async () => {
  const h = harness();
  await signIn(h, A, 'a-1');
  const del = h.account.deleteProgress();
  h.pending('deleteAttemptsRemote')[0].resolve();
  await del;
  assert.deepEqual(h.state.store.attempts, []);
  assert.match(h.state.notice, /deleted from this browser and your account/);
});

test('progress deletion after sign-out does not touch the guest’s answers', async () => {
  const storage = createMemoryStorage();
  saveStore(storage, storeWith('guest-1'), GUEST_KEY);
  const h = harness(storage);
  await signIn(h, A, 'a-1');
  const del = h.account.deleteProgress();
  await h.account.adopt(null);
  h.pending('deleteAttemptsRemote')[0].resolve();
  await del;
  assert.deepEqual(loadStore(storage, GUEST_KEY).attempts.map((a) => a.id), ['guest-1']);
});

test('cloud wipe finishing after a switch clears A’s copy, never B’s', async () => {
  const h = harness();
  await signIn(h, A, 'a-1');
  const wipe = h.account.wipeCloud();
  await signIn(h, B, 'b-1');
  h.pending('deleteAllRemote')[0].resolve();
  await wipe;
  assert.deepEqual(h.state.store.attempts.map((a) => a.id), ['b-1']);
  assert.deepEqual(loadStore(h.storage, userKey(B.id)).attempts.map((a) => a.id), ['b-1']);
  assert.deepEqual(loadStore(h.storage, userKey(A.id)).attempts, [], 'A’s browser copy cleared, as A asked');
  assert.doesNotMatch(h.state.notice, /Cloud data deleted/, 'no message shown to B');
});

test('guest migration finishing after a switch is not merged into the new account', async () => {
  const storage = createMemoryStorage();
  saveStore(storage, storeWith('guest-1'), GUEST_KEY);
  const h = harness(storage);
  await signIn(h, A);
  const migrate = h.account.migrateGuest(true);
  assert.equal(h.pending('pushDelta').at(-1).args.userId, A.id);
  await signIn(h, B, 'b-1');
  h.pending('pushDelta').at(-1).resolve();
  await migrate;
  assert.deepEqual(h.state.store.attempts.map((a) => a.id), ['b-1'], 'guest answers not merged into B');
  assert.deepEqual(loadStore(storage, userKey(B.id)).attempts.map((a) => a.id), ['b-1']);
  assert.deepEqual(loadStore(storage, GUEST_KEY).attempts.map((a) => a.id), ['guest-1'], 'guest copy kept for a later migration');
});

test('guest migration still works when nobody switches', async () => {
  const storage = createMemoryStorage();
  saveStore(storage, storeWith('guest-1'), GUEST_KEY);
  const h = harness(storage);
  await signIn(h, A);
  const migrate = h.account.migrateGuest(true);
  h.pending('pushDelta').at(-1).resolve();
  await migrate;
  assert.deepEqual(h.state.store.attempts.map((a) => a.id), ['guest-1']);
  assert.equal(loadStore(storage, GUEST_KEY).migratedTo, A.id);
});

test('an open confirmation dialog is dismissed when the identity changes', async () => {
  for (const type of ['delete-cloud', 'delete-progress', 'clear', 'delete-bank']) {
    const h = harness();
    await signIn(h, A, 'a-1');
    h.state.dialog = { type, title: 'Sure?' };
    await signIn(h, B);
    assert.equal(h.state.dialog, null, `${type} closed on switch`);
    h.state.dialog = { type };
    await h.account.adopt(null);
    assert.equal(h.state.dialog, null, `${type} closed on sign-out`);
  }
  const same = harness();
  await signIn(same, A);
  same.state.dialog = { type: 'delete-cloud' };
  await same.account.adopt({ user: A });
  assert.deepEqual(same.state.dialog, { type: 'delete-cloud' }, 'a token refresh keeps it');
});

function slowFile(name, body) {
  const d = deferred();
  return { file: { name, size: body.length, text: () => d.promise }, finish: () => d.resolve(body) };
}

test('a bank import read after a switch is not added to the new account', async () => {
  const h = harness();
  await signIn(h, A);
  const { file, finish } = slowFile('bank.json', JSON.stringify({ name: 'Mine', questions: [{ stem: 'Q?', options: ['a', 'b', 'c', 'd'], answer: 0 }] }));
  const imported = h.account.importFile(file, 'import-bank');
  await signIn(h, B);
  finish();
  await imported;
  assert.deepEqual(h.state.store.banks, []);
  assert.deepEqual(loadStore(h.storage, userKey(B.id)).banks, []);
  assert.equal(h.cloudTasks.length, 0, 'nothing pushed to B’s account');
});

test('a restore read after sign-out is not merged into the guest', async () => {
  const h = harness();
  await signIn(h, A);
  const { file, finish } = slowFile('export.json', JSON.stringify({ version: 1, attempts: [attempt('restored')] }));
  const restored = h.account.importFile(file, 'restore');
  await h.account.adopt(null);
  finish();
  await restored;
  assert.ok(!h.state.store.attempts.some((a) => a.id === 'restored'));
  assert.ok(!loadStore(h.storage, GUEST_KEY).attempts.some((a) => a.id === 'restored'));
});

test('imports still work when nobody switches', async () => {
  const h = harness();
  await signIn(h, A);
  const { file, finish } = slowFile('bank.json', JSON.stringify({ name: 'Mine', questions: [{ stem: 'Q?', options: ['a', 'b', 'c', 'd'], answer: 0 }] }));
  const imported = h.account.importFile(file, 'import-bank', 'My notes');
  finish();
  await imported;
  assert.equal(h.state.store.banks.length, 1);
  assert.equal(h.state.store.banks[0].name, 'My notes');
  assert.equal(h.cloudTasks[0].userId, A.id);
  const big = await h.account.importFile({ name: 'x', size: 3 * 1024 * 1024, text: async () => '' }, 'import-bank');
  assert.equal(big, undefined);
  assert.deepEqual(h.state.importErrors, ['That file is larger than 2 MB.']);
});

test('a daily-email change answered after a switch does not overwrite the new account’s switch', async () => {
  const h = harness();
  await signIn(h, A);
  const change = h.account.setDailyEmail(true);
  assert.equal(h.state.dailyEmail, 'busy');
  await signIn(h, B);
  await tick();
  const bValue = h.state.dailyEmail;
  h.pending('set_my_daily_email')[0].resolve({ data: ['cism'], error: null });
  await change;
  assert.deepEqual(h.state.dailyEmail, bValue, 'B’s switch untouched');
  assert.doesNotMatch(h.state.accountMessage, /Daily CISM email is on/);
});

test('a daily-email change still works, and a thrown error restores the previous value', async () => {
  const h = harness();
  await signIn(h, A);
  await tick();
  const before = h.state.dailyEmail;
  const on = h.account.setDailyEmail(true);
  h.pending('set_my_daily_email')[0].resolve({ data: ['cism'], error: null });
  await on;
  assert.deepEqual(h.state.dailyEmail, ['cism']);
  const off = h.account.setDailyEmail(false);
  h.pending('set_my_daily_email')[1].reject(new Error('offline'));
  await off;
  assert.deepEqual(h.state.dailyEmail, ['cism']);
  assert.match(h.state.accountMessage, /Could not change the daily email/);
  assert.notDeepEqual(before, 'busy');
});

test('daily enrollment requires confirmation of the selected exam', async () => {
  const h = harness();
  await signIn(h, A);
  await tick();
  const result = h.account.setDailyEmail(true);
  h.pending('set_my_daily_email')[0].resolve({ data: ['cisa'], error: null });
  assert.equal(await result, false);
  assert.deepEqual(h.state.dailyEmail, []);
  assert.match(h.state.accountMessage, /Could not change/);
});
