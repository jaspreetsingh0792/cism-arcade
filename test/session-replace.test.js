// Starting any new session (Start practice, drills, mocks, review, spaced repetition, quick practice, study plan,
// coverage goal, private banks) asks before replacing unfinished work. app.js runs only in a browser, so like
// session-start.test.js these tests read its source; the dialog itself is drawn by dialogHtml() in views.js.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const app = fs.readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');

function body(name) {
  const start = app.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `function ${name} exists`);
  let depth = 0;
  for (let i = app.indexOf(') {', start) + 2; i < app.length; i++) {
    if (app[i] === '{') depth++;
    else if (app[i] === '}' && --depth === 0) return app.slice(start, i + 1);
  }
  throw new Error(`unbalanced ${name}`);
}
const branch = (name) => { const s = app.indexOf(`act === '${name}'`); return app.slice(s, app.indexOf('} else if (act ===', s + 1)); };
const dialogBranch = () => { const s = app.indexOf("act === 'dialog'"); return app.slice(s, app.indexOf("} else if (act === 'migrate'", s)); };

test('startSession asks before replacing unfinished work, and nothing starts or is counted first', () => {
  const start = body('startSession');
  const guard = start.indexOf('const current = replace ? null : unfinishedSession();');
  assert.ok(guard >= 0, 'checks for unfinished work unless already confirmed');
  const asking = start.slice(guard, start.indexOf('return;', guard) + 7);
  assert.match(asking, /if \(current\) \{\s*ask\(\{\s*type: 'replace',/);
  assert.ok(start.indexOf('return;', guard) < start.indexOf("trackEvent('session-start'"), 'no session-start event while asking');
  assert.ok(start.indexOf('return;', guard) < start.indexOf('openSession(session)'), 'the current session is untouched while asking');
});

test('the question offers Resume only when the session can resume, plus Start new session and Cancel', () => {
  const start = body('startSession');
  assert.match(start, /\.\.\.\(current\.decision === 'resume' \? \[\{ id: 'resume', label: 'Resume existing session'/);
  assert.match(start, /\{ id: 'start', label: 'Start new session'/);
  assert.match(start, /\{ id: 'stay', label: 'Cancel'/, "Cancel uses 'stay', which only closes the dialog");
  assert.match(start, /start: \{ session, kind, domain \}/, 'the new session waits in the dialog until chosen');
});

test('Start new session replaces it, Resume goes back to it, Cancel changes nothing', () => {
  const dialog = dialogBranch();
  assert.match(dialog, /if \(!dialog \|\| choice === 'stay'\) \{\s*render\(\);\s*return;\s*\}/);
  assert.match(dialog, /dialog\.type === 'replace' && choice === 'start'\) startSession\(dialog\.start\.session, dialog\.start\.kind, dialog\.start\.domain, true\);/);
  assert.match(dialog, /dialog\.type === 'replace' && choice === 'resume'\) resumeUnfinished\(\);/);
});

test('every start path reaches the check: begin() and the direct starts all call startSession', () => {
  assert.match(body('begin'), /startSession\([\s\S]*Boolean\(extra\.replace\)\);/);
  const direct = [...app.matchAll(/startSession\([^\n]*\n?/g)].map((m) => m[0]);
  const confirmed = direct.filter((call) => /, true\);/.test(call));
  assert.deepEqual(confirmed.map((c) => c.trim()), ['startSession(dialog.start.session, dialog.start.kind, dialog.start.domain, true);'],
    'only the confirmed dialog choice skips the check');
  assert.doesNotMatch(app.replace(body('begin'), ''), /replace: true/, 'no start path opts out');
});

test('the domain banner asks inline, then passes its answer through instead of asking twice', () => {
  assert.match(branch('start'), /replace: entryStart && button\.dataset\.replace === '1'/);
});

test('an open session is returned to, a saved one resumes only through the restore policy', () => {
  const fn = body('resumeUnfinished');
  assert.match(fn, /if \(state\.session && !state\.session\.finishedAt\) \{/);
  assert.match(fn, /if \(tryResume\(\)\) openSession\(state\.session\);\s*else render\(\);/);
});
