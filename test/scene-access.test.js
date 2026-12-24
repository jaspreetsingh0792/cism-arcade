import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setExam } from '../js/domains.js';
import { passStatus } from '../js/premium.js';
import { sceneStatus, sceneSessionFor, readScenes } from '../js/scene-access.js';
import { SCENE_EXAMS } from '../js/scene-exams.js';
import { sceneGate, sceneRoute, matchingScene, viewPass } from '../js/views.js';

const now = new Date('2026-01-01T00:00:00Z');
const pass = exam => ({ exam, expires_at: '2026-02-01T00:00:00Z' });
const status = (state, rows) => passStatus('cism', { status: state, rows }, { now, host: 'example.org' }).status;
const freeRow = { id: 'cism-s-998', domain: 4, topic: 'Sample topic', title: 'Sample placeholder', free: true };
const row = { id: 'cism-s-999', domain: 3, topic: 'Example only', title: 'Placeholder', free: false };

test('guests, non-pass, checking and failed checks get only the sample and never locked bodies', async () => {
  for (const [state, rows, expected] of [
    ['guest', [], 'guest'], ['loading', [], 'loading'], ['error', [], 'error'],
    ['ready', [], 'none'], ['ready', [pass('cisa')], 'none'],
    ['ready', [{ exam: 'cism', expires_at: now.toISOString() }], 'none'],
    ['ready', [{ exam: 'all', expires_at: '2025-01-01T00:00:00Z' }], 'none']
  ]) {
    const gate = status(state, rows);
    assert.equal(gate, expected);
    await assert.rejects(readScenes(null, 'cism', gate, freeRow.id), /unavailable/);
    const calls = [];
    const client = { rpc: async (name, args) => {
      calls.push([name, args]);
      // Even if a misbehaving server returned a locked row, the client filters it out.
      return { data: name === 'list_scenes' ? [freeRow, row] : { ...freeRow, lesson: 'Fixture only' } };
    }};
    const list = await readScenes(client, 'cism', gate);
    assert.deepEqual(list.rows, [freeRow]);
    const sample = await readScenes(client, 'cism', gate, freeRow.id);
    assert.equal(sample.scene.id, freeRow.id);
    const locked = await readScenes(client, 'cism', gate, row.id);
    assert.equal(locked.scene, null);
    assert.deepEqual(calls, [
      ['list_scenes', { p_exam: 'cism' }],
      ['list_scenes', { p_exam: 'cism' }],
      ['get_scene', { p_exam: 'cism', p_id: freeRow.id }],
      ['list_scenes', { p_exam: 'cism' }]
    ]);
    assert.equal(matchingScene([freeRow, row], freeRow, false), freeRow);
    assert.equal(matchingScene([freeRow, row], row, false), undefined);
    const html = sceneGate(gate);
    assert.match(html, /href="#\/scenes"/);
    if (['guest','none'].includes(gate)) assert.match(html, /href="#\/pass" data-track="paywall-click" data-feature="scenes"/);
    else assert.doesNotMatch(html, /#\/pass|paywall-click/);
    assert.ok(!html.includes(row.title) && !html.includes(freeRow.title));
  }
  const wrongBody = { rpc: async name => ({ data: name === 'list_scenes' ? [freeRow] : { ...row, lesson: 'Nope' } }) };
  await assert.rejects(readScenes(wrongBody, 'cism', 'guest', freeRow.id), /pass_required/);
  await assert.rejects(readScenes(wrongBody, 'cisa', 'active'), /pass_required/);
  assert.equal(sceneGate(sceneStatus('cisa', { status: 'active' }, true)), '');
  assert.equal(sceneStatus('cism', {status:'guest'}, false), SCENE_EXAMS.length ? 'loading' : 'hidden');
});

test('pass page states free sample and exact scene availability honestly', t => {
  t.after(() => setExam('cism'));
  const cismPass = viewPass({ access: { status: 'guest' } });
  const cismHas = SCENE_EXAMS.includes('cism');
  assert.equal(cismPass.includes('One sample CISM workplace scene'), cismHas);
  assert.equal(cismPass.includes('workplace scenes'), Boolean(SCENE_EXAMS.length));
  if (cismHas) {
    assert.match(cismPass, /The full set of interactive workplace scenes \(currently available for CISM only\)/);
  }
  setExam('cisa');
  const cisaPass = viewPass({ access: { status: 'guest' } });
  assert.equal(cisaPass.includes('One sample CISM workplace scene'), cismHas);
  if (cismHas) {
    assert.match(cisaPass, /currently available for CISM only — not yet for CISA/);
  }
});

test('exam and all passes use the authenticated client, one body at a time', async () => {
  for (const exam of ['cism','all']) {
    const calls = [];
    const client = { rpc: async (name,args) => {
      calls.push([name,args]);
      return { data: name === 'list_scenes' ? [freeRow, row] : { ...row, lesson: 'Fixture only' } };
    }};
    const gate = status('ready',[pass(exam)]);
    assert.equal(gate,'active');
    assert.deepEqual(await readScenes(client,'cism',gate), {rows:[freeRow, row]});
    const result = await readScenes(client,'cism',gate,row.id);
    assert.equal(result.scene.id,row.id);
    assert.deepEqual(calls, [
      ['list_scenes',{p_exam:'cism'}], ['list_scenes',{p_exam:'cism'}],
      ['get_scene',{p_exam:'cism',p_id:row.id}]
    ]);
    assert.deepEqual(matchingScene(result.rows,row),row);
    assert.equal(matchingScene(result.rows,{...row,domain:1}),undefined);
    assert.equal(matchingScene(result.rows,{...row,topic:'Other'}),undefined);
  }
  const denied = {rpc: async () => ({error: Error('pass_required')})};
  await assert.rejects(readScenes(denied,'cism','active',row.id), /pass_required/);
});

test('localhost-only override reads ignored data and strips list bodies', async t => {
  const storage = { getItem: () => '1' };
  assert.equal(passStatus('cism',[],{storage,host:'example.org'}).status,'none');
  await assert.rejects(readScenes(null,'cism','dev'),/pass_required/);
  globalThis.location = {hostname:'localhost'};
  t.after(() => { delete globalThis.location; });
  const status = passStatus('cism',[],{storage}).status;
  assert.equal(status,'dev');
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.match(url.pathname,/\/data\/scenes\/cism.json$/);
    assert.equal(opts.cache,'no-store');
    return {ok:true,json:async () => [{...freeRow,lesson:'Sample'}, {...row,lesson:'Example only'}]};
  });
  assert.deepEqual((await readScenes(null,'cism',status)).rows,[freeRow, row]);
});

test('player is loaded dynamically, routes are bounded, and pass loss keeps only the sample open', () => {
  assert.equal(sceneRoute('scenes'),'');
  assert.equal(sceneRoute('scenes/'+row.id),row.id);
  assert.equal(sceneRoute('scenes/../x'),'invalid');
  assert.equal(sceneRoute('practice'),null);
  const src = readFileSync('js/app.js','utf8');
  assert.doesNotMatch(src,/(?:from|import)\s*['"].*scene(?:s|-worlds)\.js/);
  assert.match(src,/await readScenes[^;]+;\s*if \(!current\(\)\) return;[^]*?import\('\.\/scenes\.js'\)/);
  assert.match(src,/if \(current\(\)\)[^]*?player\.mount/);
  assert.match(src,/if \(!scenes && !state.ready[^{}]+{\s*root.querySelector\('#scenes'\)\?\.remove\(\);\s*return;/);
  assert.match(src,/data-act="retry-scenes"/);
  assert.match(src,/hasPass \? \(sceneSession\?\.rows \|\| \[\]\) : \(sceneSession\?\.rows \|\| \[\]\)\.filter\(s => s\.free === true\)/);
});

test('account changes isolate requests and retain only the mounted sample', () => {
  const a = {}, b = {};
  const old = { owner:a, status:'active', rows:[freeRow,row], scene:freeRow, control:{}, checking:true };
  for (const status of ['active','loading','guest','none','error']) {
    const next = sceneSessionFor(old,b,status,freeRow.id);
    assert.notEqual(next,old);
    assert.equal(old.owner,a);
    assert.equal(next.owner,b);
    assert.equal(next.checking,undefined);
    assert.equal(next.control,old.control);
    assert.deepEqual(next.rows,[freeRow]);
    assert.equal(sceneSessionFor({...old,scene:row},b,status,row.id).control,null);
  }
  assert.equal(sceneSessionFor(old,a,'hidden',null),null);
  assert.equal(sceneSessionFor({...old,scene:row},a,'none',row.id).scene,null);
});
