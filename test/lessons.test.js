import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { setExam, topicSlug } from '../js/domains.js';
import { LESSON_INDEX, lessonFor, lessonRoute, lessonsForMisses, lessonsForScores, readLesson, viewLessons } from '../js/lessons.js';
import { act, clearLessons, lessonProgress, lessonSteps, mergeLessons, newPlay, saveLesson, viewPlay } from '../js/lesson-player.js';
import { viewPass, viewSession } from '../js/views.js';
import { checkSite } from '../scripts/check-scene-leaks.mjs';
import { lessonIndex } from '../scripts/build-lesson-index.mjs';
import { stagedLessons, syncLessons } from '../scripts/sync-lessons.mjs';

setExam('cism');
const body = {
  exam: 'cism', id: 'containment', checked: 'today', title: 'Private <title>', goal: 'Private goal',
  sections: Array(4).fill({ h: 'Heading', p: ['Private paragraph of the lesson'] }), table: { head: ['A', 'B'], rows: Array(3).fill(['a', 'b']) },
  example: ['Private example', 'e', 'e'], chapter:'Chapter', decision:{how:'h',q:'q',options:['a','b','c','d'],answer:1,steps:['Stage','Owner','Lever','Evidence'].map((name)=>({name,text:'s'}))}, traps:Array(3).fill({pull:'p',why:'w',instead:'i'}), tool:{title:'t',intro:'i <b>',lines:['1','2','3','4']}, tips: ['t', 't', 't'], check: Array(3).fill({ q: 'q', a: 'a' }),
  incident: { title: 'Case', what: ['w', 'w'], lessons: ['l', 'l'], sources: [{ href: 'https://example.com/r', label: 'Report' }] },
  links: [{ id: 'roles', label: 'Roles' }, { id: 'not-written', label: 'Missing' }]
};

test('lesson text is shown to pass holders only', () => {
  const lesson = { status: 'ready', body, page: true };
  const open = viewLessons({ id: 'containment', gate: 'open', lesson });
  assert.match(open, /Private &lt;title&gt;[\s\S]*Real incident: Case[\s\S]*href="https:\/\/example\.com\/r" target="_blank" rel="noopener"/);
  assert.match(open, /href="#\/lessons\/roles"/);
  assert.match(open, /<details><summary>Show the answer[\s\S]*<strong>B\. b<\/strong>[\s\S]*“p”[\s\S]*i &lt;b&gt;/, 'decision, traps and checklist');
  assert.doesNotMatch(open, /not-written/, 'no link to a lesson that does not exist');
  for (const gate of ['locked', 'checking', 'error']) assert.doesNotMatch(viewLessons({ id: 'containment', gate, lesson }), /Private/, gate);
  assert.match(viewLessons({ id: 'containment', gate: 'locked' }), /comes with the CISM exam pass[\s\S]*#\/pass/);
  assert.match(viewLessons({ id: 'containment', gate: 'open', lesson: { status: 'locked' } }), /exam pass/, 'the server refused');
  assert.match(viewLessons({ id: 'containment', gate: 'open', lesson: { status: 'error' } }), /retry-lesson/);
  assert.match(viewLessons({ id: 'nope', gate: 'open' }), /not found/);
  assert.match(viewLessons({ id: '', gate: 'locked' }), /Lessons come with the CISM exam pass[\s\S]*#\/lessons\/containment/);
});

test('the server is asked for one lesson; a refusal is passed on', async () => {
  const calls = [];
  const client = (reply) => ({ rpc: async (...args) => { calls.push(args); return reply; } });
  assert.equal(await readLesson(client({ data: body }), 'cism', 'containment', 'active'), body);
  assert.deepEqual(calls, [['get_lesson', { p_exam: 'cism', p_id: 'containment' }]]);
  await assert.rejects(readLesson(client({ error: Error('pass_required') }), 'cism', 'containment', 'active'), /pass_required/);
  await assert.rejects(readLesson(null, 'cism', 'containment', 'active'), /unavailable/);
});

test('routes', () => {
  assert.deepEqual(['lessons', 'lessons/containment', 'lessons/a/b', 'lessons/A', 'scenes'].map(lessonRoute), ['', 'containment', null, null, null]);
});

test('no lesson text in this public repository', () => {
  assert.ok(!fs.existsSync(new URL('../scripts/seo-content/lessons.mjs', import.meta.url)));
  assert.match(fs.readFileSync(new URL('../.gitignore', import.meta.url), 'utf8'), /^\/data\/lessons\/$/m);
  const sql = fs.readFileSync(new URL('../supabase/migrations/020_lessons.sql', import.meta.url), 'utf8');
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.lessons from public, anon, authenticated;/);
  assert.deepEqual(sql.match(/grant execute.*/g), ['grant execute on function public.get_lesson(text, text) to authenticated;']);
});

test('sync and publish need every listed lesson, complete; the site must not contain their text', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lessons-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const rows = Object.keys(LESSON_INDEX.cism).map((id) => ({ ...body, id }));
  const write = (list) => fs.writeFileSync(path.join(root, 'data/lessons/cism.json'), JSON.stringify(list));
  assert.throws(() => stagedLessons(undefined), /staging missing/);
  assert.throws(() => stagedLessons(root), /missing or unreadable/);
  fs.mkdirSync(path.join(root, 'data/lessons'), { recursive: true });
  write(rows.slice(1));
  assert.throws(() => stagedLessons(root), /don't match/);
  write(rows.map((r, i) => (i ? r : { ...r, incident: { ...r.incident, sources: [] } })));
  assert.throws(() => stagedLessons(root), /lesson 1 is incomplete/);
  write(rows);
  const calls = [];
  await syncLessons(root, 'service', async (url, init) => { calls.push([init.method, url, init.body]); return { ok: true }; });
  assert.deepEqual(calls.map((c) => c[0]), ['POST', 'DELETE']);
  assert.equal(JSON.parse(calls[0][2]).length, rows.length);
  await assert.rejects(syncLessons(root, 'service', async () => ({ ok: false, status: 404 })), /migration 020/);
  const deploy = fs.readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  assert.match(deploy, /check-scene-leaks\.mjs[^]*sync-lessons\.mjs[^]*upload-pages-artifact/);
  assert.equal(typeof checkSite, 'function');
});

test('every topic a lesson claims to cover exists in the full bank, once', () => {
  const bank = JSON.parse(fs.readFileSync(new URL('../data/questions.json', import.meta.url), 'utf8')).questions;
  const topics = new Set(bank.map((q) => topicSlug(q.topic)));
  const claimed = Object.entries(LESSON_INDEX.cism).flatMap(([id, l]) => [id, ...l.also]);
  assert.equal(new Set(claimed).size, claimed.length);
  if (bank.length > 500) assert.deepEqual([...topics].sort(), claimed.sort(), 'every bank topic has a lesson');
});

test('low scores and misses lead to the right lesson', () => {
  assert.equal(lessonFor('cism', 'Containment & Response').id, 'containment');
  assert.equal(lessonFor('cism', 'Digital Trust & Culture').id, 'culture');
  assert.equal(lessonFor('cism', 'No such topic'), null);
  assert.equal(lessonFor('cissp', 'Containment'), null);
  assert.deepEqual(lessonsForMisses('cism', ['Roles', 'Containment', 'Containment & Response', 'No such topic']).map((l) => [l.id, l.misses]), [['containment', 2], ['roles', 1]]);
  const scores = [{ topic: 'Roles', n: 3, accuracy: 0.6 }, { topic: 'Containment', n: 4, accuracy: 0.2 }, { topic: 'Business impact analysis', n: 5, accuracy: 0.7 }, { topic: 'Risk treatment options', n: 0, accuracy: null }];
  assert.deepEqual(lessonsForScores('cism', scores).map((l) => l.id), ['containment', 'roles'], 'A–Z, not worst first');
});

test('results list lessons for missed topics; free learners also see how to get them', () => {
  const q = (id, topic) => ({ id, topic, stem: 's', options: ['a', 'b', 'c', 'd'], answer: 0, explanation: 'e', domain: 4 });
  const run = (correct, pass) => viewSession({ phase: 'summary', mode: 'practice', label: 'x', questions: [q(1, 'Containment'), q(2, 'Roles')], log: [{ correct }, { correct: true }], startedAt: 1, finishedAt: 2, selections: [] }, 3, null, '', [], pass);
  assert.match(run(false, 'locked'), /Read this next[\s\S]*See the CISM exam pass[\s\S]*#\/lessons\/containment[\s\S]*1 missed · 8 min read/);
  assert.doesNotMatch(run(false, 'open'), /#\/pass" data-track="pass-discovery" data-source="results-lessons"/);
  assert.doesNotMatch(run(false, 'open'), /lessons\/roles/);
  assert.doesNotMatch(run(true, 'open'), /Read this next/);
  assert.match(viewPass({ access: { status: 'none' }, user: { id: 'u' }, currency: 'EUR' }), /Lessons<\/a> with a running company case, real incidents and checklists \(32 lessons\)/);
});

test('a deploy builds the public list from the private lessons', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lesson-index-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'data/lessons'), { recursive: true });
  const index = { title: 'Containment', domain: 4, minutes: 8, also: ['containment-and-response'] };
  const write = (exam, rows) => fs.writeFileSync(path.join(root, 'data/lessons', `${exam}.json`), JSON.stringify(rows));
  assert.throws(() => lessonIndex(root), /CISM lessons missing/);
  write('cism', [{ ...body, index }]);
  write('cissp', [{ ...body, exam: 'cissp', index }]);
  assert.deepEqual(lessonIndex(root), { cism: { containment: index }, cissp: { containment: index } });
  for (const [bad, why] of [[{ index: undefined }, /bad list entry/], [{ index: { ...index, domain: 9 } }, /bad list entry/], [{ index: { ...index, also: ['containment'] } }, /claimed twice/], [{ tips: [] }, /incomplete/]]) {
    write('cissp', [{ ...body, exam: 'cissp', index, ...bad }]);
    assert.throws(() => lessonIndex(root), why);
  }
  const deploy = fs.readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  assert.match(deploy, /npm test[^]*build-lesson-index\.mjs[^]*stamp-assets\.mjs[^]*sync-lessons\.mjs/);
});

test('a lesson may name its own characters', () => {
  const show = (extra) => viewLessons({ id: 'containment', gate: 'open', lesson: { status: 'ready', page: true, body: { ...body, ...extra } } });
  assert.match(show({}), /Mira runs security/);
  assert.match(show({ cast: 'Noor audits Tarnholt.' }), /Noor audits Tarnholt\./);
});

test('a wrong answer points pass holders to the lesson and others to the pass, never in an exam or after a right answer', () => {
  const show = (selected, pass, mode = 'practice', topic = 'Containment') => viewSession({ phase: 'feedback', mode, label: 'x', index: 0, selected,
    questions: [{ id: 1, topic, stem: 's', options: ['a', 'b', 'c', 'd'], answer: 0, explanation: 'e', domain: 4 }], log: [{ correct: selected === 0, choice: selected }], startedAt: 1, selections: [selected] }, 3, null, '', [], pass);
  assert.match(show(1, 'locked'), /class="explain"[^]*Clear up this concept[^]*8-minute lesson “Containment”[^]*href="#\/pass"/);
  assert.doesNotMatch(show(1, 'locked'), /#\/lessons\//);
  assert.match(show(1, 'open'), /#\/lessons\/containment/);
  for (const html of [show(0, 'locked'), show(1, 'open'), show(1, 'checking'), show(1, 'error'), show(1, 'locked', 'mock'), show(1, 'locked', 'practice', 'No such topic')]) assert.doesNotMatch(html, /Clear up this concept/);
  assert.match(show(1, 'locked'), /data-act="fullscreen"/);
});

const context = { castLine: 'Mira runs security.', topic: 'Containment', exam: 'CISM' };
const run = (play, ...actions) => actions.reduce((p, [name, value]) => act(p, body, name, value), play);
const at = (kind, play = newPlay(null, body)) => run(play, ['jump', lessonSteps(body).findIndex((s) => s.kind === kind)]);

test('the short screens contain every part of the lesson, one bit at a time', () => {
  const full = { ...body, sections: Array.from({ length: 4 }, (_, n) => ({ h: `H${n}`, p: [`first ${n}`, `second <${n}>`] })), incident: { ...body.incident, what: ['what 0', 'what 1'], lessons: ['learn 0'], note: 'the note' } };
  let play = newPlay(null, full);
  const seen = [viewPlay(full, play, context)];
  for (let guard = 0; guard < 80; guard++) {
    const next = act(play, full, 'next');
    if (next === play) break;
    seen.push(viewPlay(full, play = next, context));
  }
  const all = seen.join('');
  for (const text of ['Private &lt;title&gt;', 'Private goal', 'second &lt;3&gt;', 'Private example', 'what 1', 'learn 0', 'the note', 'i &lt;b&gt;', 'Lesson complete', '#/lessons/roles', 'https://example.com/r']) assert.ok(all.includes(text), text);
  assert.doesNotMatch(all, /not-written|<title>/);
  assert.match(seen[1], /first 0/);
  assert.doesNotMatch(seen[1], /second/, 'the second paragraph waits for Continue');
  assert.match(viewLessons({ id: 'containment', gate: 'open', lesson: { status: 'ready', body } }), /data-kind="cover"/);
  assert.doesNotMatch(viewLessons({ id: 'containment', gate: 'locked', lesson: { status: 'ready', body } }), /Private/);
});

test('a decision counts once and hides the answer until then', () => {
  const ask = at('decide');
  assert.doesNotMatch(viewPlay(body, ask, context), /Best answer|class="right"/);
  const wrong = run(ask, ['pick', 0], ['pick', 1]);
  assert.equal(wrong.pick, 0);
  assert.match(viewPlay(body, wrong, context), /Not this one\. B is the sole best answer[^]*Evidence/);
  assert.match(viewPlay(body, run(ask, ['pick', 1]), context), /Yes\. That is the sole best answer/);
});

test('cards: the answer shows on request, missed ones come back at the end, and progress is kept per learner', () => {
  const start = at('recall');
  assert.doesNotMatch(viewPlay(body, start, context), /lp-answer/);
  assert.equal(act(start, body, 'mark', 1), start, 'no mark before the answer');
  const done = run(start, ['show'], ['mark', 1], ['show'], ['mark', 0], ['show'], ['mark', 1], ['show'], ['mark', 1]);
  assert.deepEqual(done.marks, [true, false, true]);
  const end = at('finish', done);
  assert.match(viewPlay(body, end, context), /2\/3[^]*Look at these once more[^]*data-topic="Containment"/);

  const kept = {};
  const storage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } };
  saveLesson(storage, 'u1', body, at('decide'));
  assert.equal(newPlay(lessonProgress(storage, 'u1', 'cism').containment, body).i, at('decide').i, 'carries on where it stopped');
  saveLesson(storage, 'u1', body, end, 5);
  assert.deepEqual(lessonProgress(storage, 'u1', 'cism'), { containment: { i: 0, at: 5, done: true, known: 2, of: 3 } });
  assert.deepEqual(lessonProgress(storage, 'u2', 'cism'), {});
  const list = viewLessons({ id: '', gate: 'open', progress: lessonProgress(storage, 'u1', 'cism') });
  assert.match(list, /1\/32[^]*Done, knew 2 of 3/);
  storage.setItem('scp.lessons.v1', '{broken');
  assert.deepEqual(lessonProgress(storage, 'u1', 'cism'), {});
});

test('a new main character gets a badge without a drawing', () => {
  const noor = { ...body, example: ['Noor visits Mira.', 'e', 'e'] };
  assert.match(viewPlay(noor, newPlay(null, noor), { ...context, castLine: 'Tarnholt is a shop. Noor audits it.' }), /<b>N<\/b>[^]*assets\/cast\/mira\.svg/);
});

test('two devices share lesson progress: newest place wins, finished stays finished', () => {
  const device = () => { const kept = {}; return { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }; };
  const [laptop, phone] = [device(), device()];
  const row = (storage) => lessonProgress(storage, 'u1', 'cism').containment;
  saveLesson(laptop, 'u1', body, at('table'), 1000);
  const first = mergeLessons(laptop, 'u1', []);
  assert.deepEqual(first, { changed: [], missing: [{ exam: 'cism', id: 'containment', i: at('table').i, at: 1000 }] });
  assert.deepEqual(mergeLessons(phone, 'u1', first.missing), { changed: ['cism/containment'], missing: [] });
  assert.equal(row(phone).i, at('table').i);
  saveLesson(phone, 'u1', body, at('finish'), 2000);
  saveLesson(laptop, 'u1', body, at('story'), 3000);
  const merged = mergeLessons(laptop, 'u1', mergeLessons(phone, 'u1', first.missing).missing);
  assert.deepEqual(row(laptop), { i: at('story').i, at: 3000, done: true }, 'newer place, still finished');
  assert.equal(merged.missing.length, 1, 'the account is told');
  assert.deepEqual(mergeLessons(laptop, 'u1', merged.missing), { changed: [], missing: [] }, 'then nothing is left to do');
  assert.deepEqual(mergeLessons(laptop, 'u2', []).missing, [], 'another learner on this browser sends nothing');
  clearLessons(laptop, 'u1');
  assert.equal(row(laptop), undefined);
});

test('migration 021 keeps rows private to their owner', () => {
  const sql = fs.readFileSync(new URL('../supabase/migrations/021_lesson_progress.sql', import.meta.url), 'utf8');
  assert.match(sql, /force row level security/);
  assert.match(sql, /for all to authenticated using \(auth\.uid\(\) = user_id\) with check \(auth\.uid\(\) = user_id\)/);
  assert.match(sql, /security invoker/);
  assert.doesNotMatch(sql, /to anon/);
});
