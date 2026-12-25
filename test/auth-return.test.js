import test from 'node:test';
import assert from 'node:assert/strict';
import { exchangeReturn, authReturn, authReturnMessage, takeWaitlistReturn } from '../js/auth.js';

test('a plain visit is not an auth return', () => {
  assert.equal(authReturn('https://securitycertprep.com/?exam=cism#/practice'), null);
});

test('a PKCE confirmation link is read and cleaned', () => {
  const back = authReturn('https://securitycertprep.com/?code=abc-123');
  assert.equal(back.code, 'abc-123');
  assert.equal(back.clean, 'https://securitycertprep.com/');
});

test('a token-hash link keeps its type and other parameters survive', () => {
  const back = authReturn('https://securitycertprep.com/?exam=cisa&token_hash=pkce_x&type=recovery');
  assert.equal(back.tokenHash, 'pkce_x');
  assert.equal(back.type, 'recovery');
  assert.equal(back.clean, 'https://securitycertprep.com/?exam=cisa');
});

test('an error in the hash is read and removed', () => {
  const back = authReturn('https://securitycertprep.com/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
  assert.equal(back.errorCode, 'otp_expired');
  assert.equal(back.error, 'Email link is invalid or has expired');
  assert.equal(back.clean, 'https://securitycertprep.com/');
});

test('the message explains an expired link and a different-browser link', () => {
  assert.match(authReturnMessage({ errorCode: 'otp_expired', error: '' }), /expired or was already used/);
  assert.match(authReturnMessage({ errorCode: '', error: '' }), /different browser/);
  assert.match(authReturnMessage({ errorCode: '', error: '' }), /sign in below with your email and password/);
});

test('waitlist return is single-use, exam specific and expires', () => {
  let saved;
  const storage = { getItem: () => saved, removeItem: () => { saved = null; } };
  const entry = JSON.stringify({ exam: 'cism', until: 100 });
  saved = entry;
  assert.deepEqual(takeWaitlistReturn(storage, 'cism', 99), { join: false }, 'a return destination only');
  assert.equal(takeWaitlistReturn(storage, 'cism', 99), null);
  saved = entry;
  assert.equal(takeWaitlistReturn(storage, 'cc', 99), null);
  saved = entry;
  assert.equal(takeWaitlistReturn(storage, 'cism', 100), null);
  saved = 'broken';
  assert.equal(takeWaitlistReturn(storage, 'cism', 99), null);
  saved = JSON.stringify({ exam: 'cism', until: 100, join: true });
  assert.deepEqual(takeWaitlistReturn(storage, 'cism', 99), { join: true }, 'consent given in the email form');
  saved = JSON.stringify({ exam: 'cism', until: 100, join: 'yes' });
  assert.deepEqual(takeWaitlistReturn(storage, 'cism', 99), { join: false }, 'only a literal true counts');
});

test('only a successful recovery exchange opens password replacement', async () => {
  const exchange = (data, error = null) => exchangeReturn({
    async exchangeCodeForSession(code) {
      assert.equal(code, 'one-use');
      return { data, error };
    }
  }, 'one-use');
  const data = { session: {}, redirectType: 'PASSWORD_RECOVERY' };
  assert.equal((await exchange(data)).recovery, true);
  assert.equal((await exchange({ session: {}, redirectType: null })).recovery, false);
  assert.equal((await exchange({ ...data, session: null })).recovery, false);
  assert.deepEqual(await exchange(data, { message: 'expired' }), { failure: 'expired', recovery: false });
});
