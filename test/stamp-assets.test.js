import test from 'node:test';
import assert from 'node:assert/strict';
import { stampHtml, stampJs, stampRelease } from '../scripts/stamp-assets.mjs';

test('stampHtml versions local css/js only', () => {
  const html = '<link rel="stylesheet" href="css/app.css" /><script type="module" src="js/app.js"></script>'
    + '<script src="../js/daily-bridge.js"></script><script src="https://cloud.umami.is/script.js"></script>'
    + '<a href="cism/">guide</a><link href="css/x.css?v=old">';
  const out = stampHtml(html, 'abc123');
  assert.match(out, /href="css\/app\.css\?v=abc123"/);
  assert.match(out, /src="js\/app\.js\?v=abc123"/);
  assert.match(out, /src="\.\.\/js\/daily-bridge\.js\?v=abc123"/);
  assert.match(out, /src="https:\/\/cloud\.umami\.is\/script\.js"/);
  assert.match(out, /href="cism\/"/);
  assert.match(out, /href="css\/x\.css\?v=old"/);
});

test('stampJs versions every relative module import the same way', () => {
  const code = "import { a } from './a.js';\nimport {\n  b\n} from \"../js/b.js\";\nimport './side.js';\nconst m = await import('./lazy.js');\nconst s = await import('https://esm.sh/x@1');\ndb.from('banks');";
  const out = stampJs(code, 'v1');
  assert.match(out, /from '\.\/a\.js\?v=v1'/);
  assert.match(out, /from "\.\.\/js\/b\.js\?v=v1"/);
  assert.match(out, /import '\.\/side\.js\?v=v1'/);
  assert.match(out, /import\('\.\/lazy\.js\?v=v1'\)/);
  assert.match(out, /import\('https:\/\/esm\.sh\/x@1'\)/);
  assert.match(out, /from\('banks'\)/);
});

test('the home page names the commit that was deployed', () => {
  const out = stampRelease('<html><head><title>x</title></head><body></head></body></html>', '0279fbfc98aa28fb842b366114e2320bd8ad1c92');
  assert.equal(out.match(/<meta name="release" content="0279fbfc98" \/>/g).length, 1);
  assert.ok(out.indexOf('name="release"') < out.indexOf('<body>'));
});
