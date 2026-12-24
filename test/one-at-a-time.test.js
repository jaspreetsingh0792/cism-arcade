import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { build, indexEntry } from '../scripts/build-pages.mjs';
import { rowsFor } from '../scripts/sync-questions.mjs';
import { EXAMS } from '../js/domains.js';

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

test('the public index has ids, domains and topics but no question text', () => {
  const files = build();
  for (const exam of EXAMS) {
    const index = JSON.parse(files.get(`data/index/${exam.id}.json`));
    const bank = JSON.parse(read(exam.data));
    assert.equal(index.questions.length, bank.questions.length, exam.id);
    for (const row of index.questions) {
      assert.deepEqual(Object.keys(row).sort(), ['domain', 'id', 'tags', 'topic'], `${exam.id} ${row.id}`);
    }
  }
  const counts = JSON.parse(files.get('data/index/counts.json'));
  assert.equal(counts.cism, JSON.parse(read('data/questions.json')).questions.length);
  assert.deepEqual(indexEntry({ id: 'x', domain: 2, topic: 't', stem: 's', options: [] }), { id: 'x', domain: 2, topic: 't', tags: [] });
});

test('sync rows carry the exam, a string id and the whole question', () => {
  const rows = rowsFor({ id: 'cism' }, { questions: [{ id: 7, stem: 'Q' }] }, '2026-12-14T00:00:00Z');
  assert.deepEqual(rows, [{ exam: 'cism', id: '7', body: { id: 7, stem: 'Q' }, updated_at: '2026-12-14T00:00:00Z' }]);
});

test('deploy syncs to Supabase first and never uploads the banks', () => {
  const deploy = read('.github/workflows/deploy.yml');
  const sync = deploy.indexOf('sync-questions.mjs');
  const drop = deploy.indexOf('mv data/questions.json data/exams "$SCENES_ROOT/data/"');
  const upload = deploy.indexOf('upload-pages-artifact');
  assert.ok(sync > 0 && drop > sync && upload > drop);
  assert.match(deploy, /SUPABASE_SERVICE_ROLE_KEY: \$\{\{ secrets\.SUPABASE_SERVICE_ROLE_KEY \}\}/);
  const app = read('js/app.js');
  const uses = app.split('${EXAM.data}').length - 1;
  assert.equal(uses, 1, 'the app reads a bank file in one place only');
  const at = app.indexOf('${EXAM.data}');
  assert.match(app.slice(at - 200, at), /if \(LOCAL_DEV\)/, 'and only in local development');
});

test('browsers can only call get_question, which is rate-limited', () => {
  const sql = read('supabase/migrations/003_question_api.sql');
  assert.match(sql, /alter table public\.questions enable row level security/);
  assert.doesNotMatch(sql, /create policy/i);
  assert.match(sql, /security definer/);
  assert.match(sql, /per_minute > 60 or per_day > 1500/);
});
