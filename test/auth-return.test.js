import test from 'node:test';
import assert from 'node:assert/strict';
import { authReturn, authReturnMessage } from '../js/auth.js';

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
