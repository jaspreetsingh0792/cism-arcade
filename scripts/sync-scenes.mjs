import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CONFIG } from '../js/config.js';
import { EXAMS } from '../js/domains.js';
import { SCENE_EXAMS } from '../js/scene-exams.js';

const site = fileURLToPath(new URL('../', import.meta.url));

export function stagedScenes(root) {
  if (!root || !SCENE_EXAMS.length) throw Error('Private scene staging missing.');
  try {
    const dir = path.join(root, 'data/scenes');
    const files = fs.readdirSync(dir);
    if (files.length !== SCENE_EXAMS.length) throw Error();
    return SCENE_EXAMS.map(id => {
      const rows = JSON.parse(fs.readFileSync(path.join(dir, id + '.json'), 'utf8'));
      if (!Array.isArray(rows) || !rows.length || rows.some(s => s.exam !== id || typeof s.free !== 'boolean')) throw Error();
      if (rows.filter(s => s.free).length !== (id === 'cism' ? 1 : 0)) throw Error();
      return rows;
    });
  } catch {
    throw Error('Private scene staging missing, empty or invalid. Refusing to sync or publish.');
  }
}

export async function syncScenes(root, key, request = fetch, bankRoot = site) {
  if (!key || key === CONFIG.supabaseAnonKey) throw Error('Set SUPABASE_SERVICE_ROLE_KEY to the service role key.');
  const banks = stagedScenes(root);
  try {
    const load = name => import(pathToFileURL(path.resolve(root, 'scenes', name)));
    const { validateScenes } = await load('scene-check.js');
    const { worlds } = await load('scene-worlds.js');
    for (const rows of banks) {
      const exam = EXAMS.find(e => e.id === rows[0].exam);
      const topics = JSON.parse(fs.readFileSync(path.join(bankRoot, exam.data), 'utf8')).questions;
      validateScenes(rows, exam, worlds, topics);
    }
  } catch {
    throw Error('Private scene validation failed. Check staging and topic banks.');
  }
  const stamp = new Date().toISOString();
  async function send(method, query, rows) {
    const res = await request(`${CONFIG.supabaseUrl}/rest/v1/scenes?${query}`, {
      method,
      headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json',
        prefer: rows ? 'resolution=merge-duplicates,return=minimal' : 'return=minimal' },
      body: JSON.stringify(rows)
    }).catch(() => { throw Error('Scene sync request failed.'); });
    if (!res.ok) throw Error(`Scene ${method} failed (HTTP ${res.status}). Verify migration 018 and service grants.`);
  }
  for (const rows of banks) {
    const exam = rows[0].exam;
    for (let i = 0; i < rows.length; i += 500) {
      await send('POST', 'on_conflict=exam,id', rows.slice(i,i+500).map(body => ({ exam, id: body.id, body, updated_at: stamp })));
    }
    await send('DELETE', `exam=eq.${exam}&updated_at=lt.${encodeURIComponent(stamp)}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  syncScenes(process.env.SCENES_ROOT, process.env.SUPABASE_SERVICE_ROLE_KEY, fetch, process.env.SCENES_ROOT).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
