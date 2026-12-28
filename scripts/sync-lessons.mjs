import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../js/config.js';
import { LESSON_INDEX } from '../js/lessons.js';

const text = (v, min = 1) => typeof v === 'string' && v.trim().length >= min;
const texts = (v, n) => Array.isArray(v) && v.length >= n && v.every((x) => text(x));

export function complete(row) {
  return text(row.title) && text(row.goal) && text(row.checked)
    && row.sections?.length >= 4 && row.sections.every((s) => text(s.h) && texts(s.p, 1))
    && row.table?.rows?.length >= 3 && row.table.rows.every((r) => texts(r, 2) && r.length === row.table.head.length)
    && texts(row.example, 3) && text(row.chapter)
    && row.decision?.options?.length === 4 && texts(row.decision.options, 4) && row.decision.options[row.decision.answer] && text(row.decision.q) && text(row.decision.how)
    && row.decision.steps?.map((s) => s.name).join() === 'Stage,Owner,Lever,Evidence' && row.decision.steps.every((s) => text(s.text))
    && row.traps?.length >= 3 && row.traps.every((t) => text(t.pull) && text(t.why) && text(t.instead))
    && text(row.tool?.title) && text(row.tool.intro) && texts(row.tool.lines, 4)
    && texts(row.tips, 3) && row.check?.length >= 3 && row.check.every((c) => text(c.q) && text(c.a))
    && text(row.incident?.title) && texts(row.incident.what, 2) && texts(row.incident.lessons, 2)
    && row.incident.sources?.length && row.incident.sources.every((s) => /^https:\/\//.test(s.href) && text(s.label))
    && Array.isArray(row.links) && row.links.every((l) => /^[a-z0-9-]+$/.test(l.id) && text(l.label));
}

/** The private lessons beside the site. They must match the public list in js/lessons.js one to one. Errors never quote them. */
export function stagedLessons(root) {
  if (!root) throw Error('Private lesson staging missing.');
  return Object.entries(LESSON_INDEX).flatMap(([exam, index]) => {
    let rows;
    try { rows = JSON.parse(fs.readFileSync(path.join(root, 'data/lessons', `${exam}.json`), 'utf8')); } catch { throw Error(`Private ${exam} lessons missing or unreadable.`); }
    if (JSON.stringify(rows.map((r) => r.id).sort()) !== JSON.stringify(Object.keys(index).sort())) throw Error(`Private ${exam} lessons don't match js/lessons.js.`);
    rows.forEach((row, i) => { if (row.exam !== exam || !complete(row)) throw Error(`Private ${exam} lesson ${i + 1} is incomplete.`); });
    return rows;
  });
}

export async function syncLessons(root, key, request = fetch) {
  if (!key || key === CONFIG.supabaseAnonKey) throw Error('Set SUPABASE_SERVICE_ROLE_KEY to the service role key.');
  const rows = stagedLessons(root);
  const stamp = new Date().toISOString();
  const send = async (method, query, body) => {
    const res = await request(`${CONFIG.supabaseUrl}/rest/v1/lessons?${query}`, {
      method,
      headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json', prefer: body ? 'resolution=merge-duplicates,return=minimal' : 'return=minimal' },
      body: body && JSON.stringify(body)
    }).catch(() => { throw Error('Lesson sync request failed.'); });
    if (!res.ok) throw Error(`Lesson ${method} failed (HTTP ${res.status}). Is migration 020 applied?`);
  };
  for (let i = 0; i < rows.length; i += 50) {
    await send('POST', 'on_conflict=exam,id', rows.slice(i, i + 50).map((body) => ({ exam: body.exam, id: body.id, body, updated_at: stamp })));
  }
  await send('DELETE', `updated_at=lt.${encodeURIComponent(stamp)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  syncLessons(process.env.SCENES_ROOT, process.env.SUPABASE_SERVICE_ROLE_KEY).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
