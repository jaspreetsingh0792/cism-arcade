import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('the app keeps index.html <title> on the landing page', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const app = fs.readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const title = html.match(/<title>([^<]+)<\/title>/)[1].replace(/&amp;/g, '&');
  const constant = app.match(/const LANDING_TITLE = '([^']+)'/)[1];
  assert.equal(constant, title);
});
