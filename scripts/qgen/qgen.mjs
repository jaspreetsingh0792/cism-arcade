#!/usr/bin/env node
// Question pipeline: plan topics -> write batches -> review each batch -> assemble the bank.
// Every step is resumable: finished files in .qgen/ are skipped on the next run.
//
//   node scripts/qgen/qgen.mjs plan     [exam ...]
//   node scripts/qgen/qgen.mjs write    [exam ...]   --jobs 8
//   node scripts/qgen/qgen.mjs review   [exam ...]   --jobs 8
//   node scripts/qgen/qgen.mjs assemble [exam ...]
//   node scripts/qgen/qgen.mjs status
//
// It calls the local `claude` CLI in print mode with no tools. Nothing here needs an API key.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { EXAMS } from '../../js/domains.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WORK = path.join(ROOT, '.qgen');
const TARGET = Number(process.env.QGEN_TARGET || 1000);
const BATCH = 12;
const MODEL = process.env.QGEN_MODEL || 'sonnet';

const args = process.argv.slice(2);
const cmd = args[0];
const jobsAt = args.indexOf('--jobs');
const JOBS = jobsAt > -1 ? Number(args[jobsAt + 1]) : 8;
const picked = args.slice(1).filter((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--jobs');
const exams = picked.length ? EXAMS.filter((e) => picked.includes(e.id)) : EXAMS;

const read = (p, fallback) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fallback; } };
const write = (p, data) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(data, null, 1)); };
const bankPath = (exam) => path.join(ROOT, exam.data);
const log = (...m) => console.log(new Date().toISOString().slice(11, 19), ...m);

function claude(prompt, system) {
  return new Promise((resolve, reject) => {
    const child = spawn('claude', ['-p', '--model', MODEL, '--tools', '', '--no-session-persistence', '--system-prompt', system],
      { cwd: WORK, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), 8 * 60 * 1000);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) => { clearTimeout(timer); code === 0 ? resolve(out) : reject(new Error(`claude exit ${code}: ${(err || out).slice(0, 300)}`)); });
    child.stdin.end(prompt);
  });
}

function json(text) {
  const start = text.search(/[[{]/);
  const end = Math.max(text.lastIndexOf(']'), text.lastIndexOf('}'));
  if (start < 0 || end < start) throw new Error('no JSON in reply');
  return JSON.parse(text.slice(start, end + 1));
}

async function pool(tasks, n) {
  let i = 0, done = 0, failed = 0;
  async function worker() {
    while (i < tasks.length) {
      const task = tasks[i++];
      for (let attempt = 1; attempt <= 3; attempt++) {
        try { await task.run(); done++; break; } catch (e) {
          if (/hit your|usage limit|rate limit|429|overloaded|resets/i.test(e.message)) { log('limit hit, waiting 15 min:', e.message.slice(0, 120)); await new Promise((r) => setTimeout(r, 900000)); attempt--; continue; }
          if (attempt === 3) { failed++; log('FAILED', task.name, e.message.slice(0, 200)); }
        }
      }
      if ((done + failed) % 10 === 0) log(`${done + failed}/${tasks.length} done (${failed} failed)`);
    }
  }
  await Promise.all(Array.from({ length: n }, worker));
  log(`finished ${done}/${tasks.length}, ${failed} failed`);
}

const STYLE = {
  ISACA: 'ISACA style: managerial and risk-based judgment. Many stems ask what the professional should do FIRST, what is MOST important, or what BEST achieves an objective. The best answer aligns with business objectives, governance and risk appetite, not the most technical fix.',
  ISC2: 'ISC2 style: think like a security manager and adviser. Questions test judgment across the domain, often asking what is BEST, FIRST or MOST important; protecting human life comes first, then senior management priorities and due care.',
  CompTIA: 'CompTIA style: practical, hands-on scenarios a practitioner meets on the job: logs, tool output, commands, configurations, attack indicators and which control or action fits. Use concrete details (ports, protocols, commands, log lines) where they help.'
};

const SYSTEM = 'You are a senior certification exam item writer and subject-matter expert. You write original items only, never copied or paraphrased from official exams, official practice tests, study guides or dumps. You output only valid JSON, with no prose and no code fences.';

// ---------- plan ----------
async function plan(exam) {
  const file = path.join(WORK, 'plans', `${exam.id}.json`);
  if (fs.existsSync(file)) return;
  const domains = exam.domains.map((d) => `${d.id}. ${d.name} (${Math.round(d.weight * 100)}%)`).join('\n');
  const reply = await claude(`Certification: ${exam.title} (${exam.org}), ${exam.outlineNote}.
Domains:
${domains}

For each domain, list 12 distinct subtopics that the current official exam outline covers, specific enough to write 10 to 20 different questions on each (for example "Business impact analysis" rather than "Continuity"). Cover the whole domain.
Output JSON: {"domains":[{"domain":1,"topics":["...", "..."]}, ...]}`, SYSTEM);
  const data = json(reply);
  if (!Array.isArray(data.domains) || data.domains.length !== exam.domains.length) throw new Error('bad plan shape');
  write(file, data);
  log('planned', exam.id);
}

// ---------- write ----------
function existing(exam) {
  return read(bankPath(exam), { questions: [] }).questions;
}

function writeTasks(exam) {
  const planned = read(path.join(WORK, 'plans', `${exam.id}.json`));
  if (!planned) return [];
  const have = existing(exam);
  const tasks = [];
  for (const d of exam.domains) {
    const want = Math.round(TARGET * d.weight) - have.filter((q) => q.domain === d.id).length;
    if (want <= 0) continue;
    const topics = planned.domains.find((x) => x.domain === d.id)?.topics || [];
    const per = Math.ceil(want / topics.length);
    let left = want;
    const dir = path.join(WORK, 'raw', exam.id);
    const done = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
    topics.forEach((topic, t) => {
      // Continue after batches already written, so a later round adds new files instead of skipping old names.
      const prefix = `d${d.id}-t${String(t).padStart(2, '0')}-`;
      let k = done.filter((f) => f.startsWith(prefix)).length;
      for (let n = Math.min(per, left); n > 0; n -= BATCH, k++) {
        const count = Math.min(BATCH, n);
        const file = path.join(dir, `${prefix}${k}.json`);
        tasks.push({ name: path.relative(WORK, file), file, exam, domain: d, topic, count, k });
      }
      left -= Math.min(per, left);
    });
  }
  return tasks;
}

function writePrompt({ exam, domain, topic, count, file }) {
  const dir = path.dirname(file);
  const prefix = path.basename(file).replace(/-\d+\.json$/, '-');
  const seen = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.startsWith(prefix)).flatMap((f) => read(path.join(dir, f), [])).map((q) => `- ${q.stem.slice(0, 140)}`) : [];
  return `Write ${count} original multiple-choice practice questions for ${exam.title} (${exam.org}).
Domain ${domain.id}: ${domain.name}
Subtopic: ${topic}
${STYLE[exam.org]}

Rules:
- Exactly 4 options. The correct answer is ALWAYS options[0]; the app shuffles them later. Never refer to options by letter or position.
- One unambiguously best answer that an expert would agree on; distractors are plausible mistakes a candidate really makes, similar in length and tone to the answer. No "all of the above" or "none of the above".
- Facts must be accurate and current (standards, frameworks, protocols, laws). If unsure of a detail, write the question around something you are sure of.
- Mix styles: about half short scenarios, plus definitions, comparisons and "FIRST/BEST/MOST" judgment items. Vary the angle; do not repeat the same question in new words.
- explanation: 1-3 sentences on why the answer is right and why the strongest distractor is wrong.
- trap: one sentence naming the wrong option people fall for and why it is tempting.
- hook: one short memorable line to recall the idea.
- style: one of Scenario, Definition, Comparison, Judgment, Calculation, Process.
${seen.length ? `\nAlready written for this subtopic; do not repeat these:\n${seen.join('\n')}\n` : ''}
Output a JSON array: [{"stem":"...","options":["correct","wrong","wrong","wrong"],"explanation":"...","trap":"...","hook":"...","style":"Scenario"}]`;
}

function validRaw(q) {
  return q && typeof q.stem === 'string' && q.stem.length > 25 && Array.isArray(q.options) && q.options.length === 4
    && q.options.every((o) => typeof o === 'string' && o.trim()) && new Set(q.options.map((o) => o.trim().toLowerCase())).size === 4
    && typeof q.explanation === 'string' && q.explanation.length > 20 && typeof q.trap === 'string';
}

async function writeAll() {
  const tasks = [];
  // Batches of one subtopic run in order so later batches see earlier stems; spread subtopics across workers.
  // Round-robin across exams, and within an exam across domains and subtopics, so every bank grows evenly.
  const lists = exams.map((exam) => writeTasks(exam).filter((t) => !fs.existsSync(t.file))
    .map((t, i) => ({ t, key: t.k * 1000 + Number(path.basename(t.file).match(/-t(\d+)-/)[1]) * 10 + t.domain.id }))
    .sort((a, b) => a.key - b.key).map((x) => x.t));
  for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (l[i]) tasks.push(l[i]);
  log(`write: ${tasks.length} batches`);
  await pool(tasks.map((t) => ({
    name: t.name,
    run: async () => {
      const items = json(await claude(writePrompt(t), SYSTEM)).filter(validRaw).slice(0, t.count);
      if (items.length < Math.ceil(t.count / 2)) throw new Error(`only ${items.length} valid items`);
      write(t.file, items.map((q) => ({ ...q, topic: t.topic })));
    }
  })), JOBS);
}

// ---------- review ----------
async function reviewAll() {
  const tasks = [];
  for (const exam of exams) {
    const dir = path.join(WORK, 'raw', exam.id);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      const out = path.join(WORK, 'reviewed', exam.id, f);
      if (!fs.existsSync(out)) tasks.push({ name: `${exam.id}/${f}`, exam, src: path.join(dir, f), out });
    }
  }
  log(`review: ${tasks.length} batches`);
  await pool(tasks.map((t) => ({
    name: t.name,
    run: async () => {
      const items = read(t.src, []);
      const listing = items.map((q, i) => ({ i, stem: q.stem, correct: q.options[0], wrong: q.options.slice(1), explanation: q.explanation }));
      const reply = json(await claude(`You are the second, independent reviewer for ${t.exam.title} (${t.exam.org}) practice questions. For each item, check as a strict expert:
1. Is "correct" truly the single best answer under current standards and the ${t.exam.org} way of thinking?
2. Could any "wrong" option also be defended as correct?
3. Is anything factually wrong or outdated in the stem, options or explanation?
Verdicts: "keep" (sound), "fix" (a small correction makes it sound: give the corrected fields; the right answer must stay first in options), "drop" (wrong key, ambiguous or unfixable).
Items:
${JSON.stringify(listing)}
Output a JSON array: [{"i":0,"verdict":"keep"},{"i":1,"verdict":"fix","stem":"...","options":["correct","wrong","wrong","wrong"],"explanation":"..."},{"i":2,"verdict":"drop","why":"..."}]`, SYSTEM));
      const byI = new Map(reply.map((r) => [r.i, r]));
      const kept = [];
      let dropped = 0;
      items.forEach((q, i) => {
        const r = byI.get(i);
        if (!r || r.verdict === 'drop') { dropped++; return; }
        const next = r.verdict === 'fix' ? { ...q, ...(r.stem ? { stem: r.stem } : {}), ...(Array.isArray(r.options) && r.options.length === 4 ? { options: r.options } : {}), ...(r.explanation ? { explanation: r.explanation } : {}) } : q;
        if (validRaw(next)) kept.push({ ...next, review: r.verdict }); else dropped++;
      });
      write(t.out, kept);
    }
  })), JOBS);
}

// ---------- assemble ----------
function words(s) { return new Set(String(s).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3)); }
function similar(a, b) { let n = 0; for (const w of a) if (b.has(w)) n++; return n / Math.max(1, Math.min(a.size, b.size)); }

// Deterministic shuffle so a rebuild gives the same order.
function seeded(seed) { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296; }

function assemble(exam) {
  const dir = path.join(WORK, 'reviewed', exam.id);
  const bank = read(bankPath(exam), null) || { bank: exam.publicBank, name: `Original ${exam.name} practice`, disclaimer: 'Original practice questions only. None are taken from official exam materials.', questions: [] };
  const original = bank.questions.filter((q) => q.source !== 'generated');
  const seen = original.map((q) => words(q.stem));
  const counts = {};
  const added = [];
  const positions = [0, 0, 0, 0];
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []) {
    const domain = Number(f.match(/^d(\d+)/)[1]);
    for (const q of read(path.join(dir, f), [])) {
      const w = words(q.stem);
      if (seen.some((s) => similar(w, s) > 0.85)) continue;
      seen.push(w);
      counts[domain] = (counts[domain] || 0) + 1;
      const rand = seeded(`${exam.id}-${q.stem}`);
      // Put the answer in the least-used position so keys spread evenly, ties broken at random.
      const min = Math.min(...positions);
      const free = positions.map((n, i) => (n === min ? i : -1)).filter((i) => i >= 0);
      const answer = free[Math.floor(rand() * free.length)];
      positions[answer]++;
      const wrong = q.options.slice(1).sort(() => rand() - 0.5);
      const options = [...wrong.slice(0, answer), q.options[0], ...wrong.slice(answer)];
      added.push({
        id: `${exam.id}-d${domain}-g${String(counts[domain]).padStart(4, '0')}`,
        domain,
        topic: q.topic.split(/[:(,;]| - /)[0].trim(),
        tags: [q.topic.split(/[:(,;]| - /)[0].trim()],
        style: q.style || 'Scenario',
        stem: q.stem,
        options,
        answer,
        explanation: q.explanation,
        trap: q.trap,
        hook: q.hook || q.explanation.split(/(?<=\.)\s/)[0],
        rationales: [null, null, null, null],
        source: 'generated'
      });
    }
  }
  bank.questions = [...original, ...added];
  write(bankPath(exam), bank);
  log(`${exam.id}: ${original.length} original + ${added.length} generated = ${bank.questions.length}`);
}

function status() {
  for (const exam of EXAMS) {
    const n = (sub) => { const d = path.join(WORK, sub, exam.id); return fs.existsSync(d) ? fs.readdirSync(d).reduce((a, f) => a + read(path.join(d, f), []).length, 0) : 0; };
    console.log(exam.id.padEnd(10), 'plan', fs.existsSync(path.join(WORK, 'plans', `${exam.id}.json`)) ? 'y' : '-', 'raw', String(n('raw')).padStart(5), 'reviewed', String(n('reviewed')).padStart(5), 'bank', existing(exam).length);
  }
}

fs.mkdirSync(WORK, { recursive: true });
if (cmd === 'plan') await pool(exams.map((e) => ({ name: e.id, run: () => plan(e) })), JOBS);
else if (cmd === 'write') await writeAll();
else if (cmd === 'review') await reviewAll();
else if (cmd === 'assemble') {
  exams.forEach(assemble);
  // Question counts for the certification chooser, so it need not load every bank.
  write(path.join(ROOT, 'data/exams/counts.json'), Object.fromEntries(EXAMS.map((e) => [e.id, existing(e).length])));
}
else if (cmd === 'status') status();
else console.log('usage: qgen.mjs plan|write|review|assemble|status [exam ...] [--jobs N]');
