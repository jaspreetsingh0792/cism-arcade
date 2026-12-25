import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const js = new URL('../js/', import.meta.url);
const files = fs.readdirSync(js).filter((name) => name.endsWith('.js'));

// EasyPrivacy blocks "/umami.js" on every site. A blocked static import blanks the app.
test('the site loads when an ad blocker refuses the visit counter', () => {
  assert.ok(!files.includes('umami.js'));
  for (const name of files) {
    assert.doesNotMatch(fs.readFileSync(new URL(name, js), 'utf8'), /(from|import)\s*['"]\.\/visits\.js/, name);
  }
  assert.match(fs.readFileSync(new URL('app.js', js), 'utf8'), /import\('\.\/visits\.js'\)\.catch\(/);
});
