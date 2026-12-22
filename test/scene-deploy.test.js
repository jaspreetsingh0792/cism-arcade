import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { assetVersion } from '../scripts/stamp-assets.mjs';
import { syncScenes } from '../scripts/sync-scenes.mjs';
import { checkSite } from '../scripts/check-scene-leaks.mjs';
import { CONFIG } from '../js/config.js';
import { SCENE_EXAMS } from '../js/scene-exams.js';

const freeSample = { exam:'cism', id:'cism-s-998', free:true, title:'Sample title',
  brief:'Sample brief', steps:[{goal:'Sample goal',say:'Sample line'}], ask:'Sample prompt', options:[{text:'Sample option',why:'Sample reason'}],
  lesson:'Sample lesson' };
const sample = { exam:'cism', id:'cism-s-999', free:false, title:'Example title',
  brief:'Example brief', steps:[{goal:'Example goal',say:'Example line'}], ask:'Example prompt', options:[{text:'Example option',why:'Example reason'}],
  lesson:'Example lesson' };

function fixture(t) {
  const stage = fs.mkdtempSync(path.resolve('.scene-test-'));
  t.after(() => fs.rmSync(stage,{recursive:true,force:true}));
  const site = path.join(stage,'site');
  fs.mkdirSync(site);
  fs.mkdirSync(path.join(stage,'scenes'));
  fs.mkdirSync(path.join(stage,'data/scenes'),{recursive:true});
  fs.writeFileSync(path.join(stage,'data/questions.json'),'{"questions":[]}');
  fs.writeFileSync(path.join(stage,'scenes/scene-worlds.js'),'export const worlds = {};');
  fs.writeFileSync(path.join(stage,'scenes/scene-check.js'),
    'export function validateScenes(rows) { if (!rows[0].title) throw Error(rows[0].ask); }');
  const write = rows => fs.writeFileSync(path.join(stage,'data/scenes/cism.json'), JSON.stringify(rows));
  write([freeSample, sample]);
  return {stage,site,write};
}

test('absent staging blocks publish and sync even before the private release', async () => {
  assert.throws(() => checkSite('.',undefined),/staging missing/);
  await assert.rejects(syncScenes(undefined,'stub',assert.fail),/staging missing/);
  const workflow = fs.readFileSync('.github/workflows/deploy.yml','utf8');
  assert.match(workflow,/scenes: required[^]*stamp-assets.mjs[^]*mv data\/questions.json data\/exams[^]*check-scene-leaks.mjs[^]*sync-scenes.mjs[^]*upload-pages-artifact/);
  assert.match(fs.readFileSync('.github/workflows/test.yml','utf8'),/scenes: optional/);
  const action = fs.readFileSync('.github/actions/banks/action.yml','utf8');
  assert.match(action,/uses: actions\/checkout@v4/);
  assert.match(action,/repository: jaspreetsingh0792\/cism-arcade-banks/);
  assert.match(action,/path: \.banks/);
  assert.match(action,/persist-credentials: false/);
  assert.match(action,/default: 'off'/);
  assert.match(action,/rm -rf \.banks/);
  assert.doesNotMatch(action,/\bcurl\b/);
});

test('publish guard catches renamed files, embedded private copy (including sample) and validator', {skip:!SCENE_EXAMS.length}, t => {
  const {stage,site} = fixture(t);
  const file = path.join(site,'asset.txt');
  fs.writeFileSync(file,'Generic pass page');
  checkSite(site,stage);
  for (const leak of [freeSample.id, freeSample.title, freeSample.brief, freeSample.steps[0].goal, freeSample.steps[0].say, freeSample.options[0].text, freeSample.lesson,
    JSON.stringify(freeSample), sample.title, sample.brief, sample.steps[0].goal, sample.steps[0].say, sample.options[0].text, sample.lesson,
    JSON.stringify(sample),fs.readFileSync(path.join(stage,'scenes/scene-check.js'),'utf8')]) {
    fs.writeFileSync(file,'before '+leak+' after');
    assert.throws(() => checkSite(site,stage),/Private scene content/);
  }
  fs.unlinkSync(file);
  fs.mkdirSync(path.join(site,'scenes'));
  assert.throws(() => checkSite(site,stage),/Unexpected private/);
});

test('sync validates first, upserts and prunes only stale rows for the staged exam', {skip:!SCENE_EXAMS.length}, async t => {
  const {stage,write} = fixture(t);
  const calls = [];
  const send = async (url, init) => { calls.push({url,...init}); return {ok:true}; };
  const sync = key => syncScenes(stage,key,send,stage);
  for (const key of ['',CONFIG.supabaseAnonKey]) await assert.rejects(sync(key),/service role/);
  for (const invalid of [
    [], [sample], [freeSample,{...sample,free:true}],
    [{...freeSample,free:'true'}], [{...freeSample,free:1}], [{...freeSample,free:null}],
    [{...freeSample,title:null}]
  ]) {
    write(invalid);
    await assert.rejects(sync('stub'),/staging|validation/);
  }
  assert.equal(calls.length,0);
  write([freeSample, sample]);
  await assert.rejects(syncScenes(stage,'stub',async (_,init) => {
    assert.equal(init.method,'POST');
    return {ok:false,status:404,text:assert.fail};
  },stage),/migration 018/);
  await sync('stub');
  assert.deepEqual(calls.map(c => c.method),['POST','DELETE']);
  const [upsert,prune] = calls;
  assert.equal(upsert.headers.authorization,'Bearer stub');
  assert.match(upsert.url,/scenes\?on_conflict=exam,id$/);
  assert.match(upsert.headers.prefer,/merge-duplicates/);
  const rows = JSON.parse(upsert.body);
  assert.deepEqual(rows.map(r => r.body),[freeSample, sample]);
  assert.equal(new URL(prune.url).searchParams.get('exam'),'eq.cism');
  assert.equal(new URL(prune.url).searchParams.get('updated_at'),'lt.' + rows[0].updated_at);
});

test('asset version follows both the public commit and every private browser file', t => {
  const {stage} = fixture(t);
  const commit = '0123456789abcdef';
  assert.equal(assetVersion(commit), '0123456789');
  const files = ['scenes.js','scene-worlds.js','scenes.css'].map(f => path.join(stage,'scenes',f));
  for (const file of files) fs.writeFileSync(file,'initial');
  assert.notEqual(assetVersion(commit,stage),assetVersion(commit+'x',stage));
  for (const file of files) {
    const before = assetVersion(commit,stage);
    fs.appendFileSync(file,'x');
    assert.notEqual(assetVersion(commit,stage),before);
  }
});
