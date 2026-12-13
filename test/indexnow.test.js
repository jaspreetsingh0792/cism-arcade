import test from 'node:test';
import assert from 'node:assert/strict';
import { changedUrls, urlToFile } from '../scripts/indexnow.mjs';

test('urlToFile maps sitemap URLs to built files', () => {
  assert.equal(urlToFile('https://securitycertprep.com/'), 'index.html');
  assert.equal(urlToFile('https://securitycertprep.com/cism/'), 'cism/index.html');
  assert.equal(urlToFile('https://securitycertprep.com/cism/culture.html'), 'cism/culture.html');
});

test('changedUrls returns new and changed pages only', () => {
  assert.deepEqual(changedUrls({ a: '1', b: '2' }, { a: '1', b: '3', c: '4' }), ['b', 'c']);
});
