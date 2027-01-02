// Where session-start is counted. app.js runs only in a browser, so (like one-at-a-time.test.js) these
// tests read its source and pin the paths that open a session; the payload itself is tested with a
// fake Umami in seo-analytics.test.js.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const app = fs.readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');

/** The source of `function name(...) { ... }`, by brace matching. */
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

/** The branch of the click handler for one data-act value, up to the next branch. */
function act(name) {
  const start = app.indexOf(`act === '${name}'`);
  assert.ok(start >= 0, `act ${name} exists`);
  const next = app.indexOf('} else if (act ===', start + 1);
  return app.slice(start, next < 0 ? undefined : next);
}

test('session-start is sent from one place, before the session opens', () => {
  assert.equal(app.match(/trackEvent\('session-start'/g).length, 1);
  const start = body('startSession');
  assert.ok(start.indexOf("trackEvent('session-start'") < start.indexOf('openSession(session)'));
});

test('every new session goes through startSession; direct openSession calls are only resumes', () => {
  const calls = [...app.matchAll(/^.*\bopenSession\((?!session\) \{).*$/gm)].map((m) => m[0].trim());
  const direct = calls.filter((line) => !line.startsWith('openSession(session);') && !line.startsWith('function openSession'));
  assert.deepEqual(direct, ['if (tryResume()) openSession(state.session);', 'if (tryResume()) openSession(state.session);'], 'boot resume and the Resume button');
  assert.ok(body('startSession').includes('openSession(session);'));
  assert.doesNotMatch(body('openSession'), /trackEvent/, 'opening (or reopening) a session is not a start');
  assert.doesNotMatch(body('tryResume'), /trackEvent\('session-start'|startSession/, 'resuming is not a start');
});

test('an empty or failed start sends nothing', () => {
  const begin = body('begin');
  const empty = begin.indexOf('if (!questions.length)');
  assert.ok(empty >= 0 && empty < begin.indexOf('startSession('));
  assert.match(begin.slice(empty, begin.indexOf('}', empty)), /return;/);
  for (const name of ['coverage-goal', 'study-plan']) {
    const branch = act(name);
    const guard = branch.search(/if \(!questions(\?)?\.length\) return render\(\);/);
    assert.ok(guard >= 0, `${name} returns early when empty`);
    assert.ok(guard < branch.indexOf('trackEvent(') && guard < branch.indexOf('startSession('), `${name}: nothing is tracked for an empty set`);
  }
});

test('rendering never starts or counts a session', () => {
  for (const fn of ['render', 'model']) {
    assert.doesNotMatch(body(fn), /startSession\(|trackEvent\('session-start'/, fn);
  }
});

test('every start passes a fixed kind; the domain goes only to domain practice', () => {
  const starts = [...app.matchAll(/startSession\(([\s\S]*?)\);\n/g)].map((m) => m[1]);
  assert.ok(starts.length >= 3);
  assert.match(body('begin'), /startSession\([\s\S]*extra\.kind \|\| mode\), extra\.kind \|\| mode, extra\.domain \? Number\(extra\.domain\) : null, Boolean\(extra\.replace\)\);/);
  assert.match(act('coverage-goal'), /startSession\(createSession\([^)]*\), 'coverage'\);/);
  assert.match(act('study-plan'), /startSession\(createSession\([^)]*\), 'study-plan'\);/);
});

test('practice starts are counted only after the replacement guard for new practice sessions', () => {
  const start = body('startSession');
  const event = "if (session.mode === 'practice') trackEvent('practice-start', { exam: EXAM.id });";
  assert.equal(app.split("trackEvent('practice-start'").length, 2);
  assert.ok(start.indexOf(event) > start.indexOf("trackEvent('session-start'"));
  assert.ok(start.indexOf(event) < start.indexOf('openSession(session)'));
});
