// Copies every exam bank into the private Supabase table public.questions (issue #7).
// Runs in the deploy workflow with SUPABASE_SERVICE_ROLE_KEY (a GitHub secret; never commit it).
// Questions removed from a bank are deleted from the table.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXAMS } from '../js/domains.js';
import { CONFIG } from '../js/config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function rowsFor(exam, bank, stamp) {
  return (bank.questions || []).map((question) => ({ exam: exam.id, id: String(question.id), body: question, updated_at: stamp }));
}

async function call(url, key, init) {
  const res = await fetch(url, {
    ...init,
    headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json', ...init.headers }
  });
  if (!res.ok) throw new Error(`${init.method} ${url.split('?')[0]}: HTTP ${res.status} ${await res.text()}`);
}

async function main() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set.');
  if (key === CONFIG.supabaseAnonKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY holds the public anon key. Use the service_role key (Supabase → Project Settings → API keys → Legacy API Keys).');
  const table = `${CONFIG.supabaseUrl}/rest/v1/questions`;
  const stamp = new Date().toISOString();
  for (const exam of EXAMS) {
    const bank = JSON.parse(fs.readFileSync(path.join(ROOT, exam.data), 'utf8'));
    const rows = rowsFor(exam, bank, stamp);
    if (!rows.length) throw new Error(`${exam.data} has no questions; refusing to empty ${exam.id}.`);
    for (let i = 0; i < rows.length; i += 500) {
      await call(`${table}?on_conflict=exam,id`, key, {
        method: 'POST',
        headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(rows.slice(i, i + 500))
      });
    }
    await call(`${table}?exam=eq.${exam.id}&updated_at=lt.${encodeURIComponent(stamp)}`, key, { method: 'DELETE', headers: { prefer: 'return=minimal' } });
    console.log(`${exam.id}: ${rows.length} questions synced`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
