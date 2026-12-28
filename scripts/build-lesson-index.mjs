import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXAMS, topicSlug } from '../js/domains.js';
import { complete } from './sync-lessons.mjs';

/**
 * The public list, from the private lessons in <root>/data/lessons. Checks every lesson first; errors never quote them.
 * Given the banks (<root>/data), it also checks that a lesson covers topics that exist, each once.
 */
export function lessonIndex(root) {
  const list = {};
  for (const { id: exam, domains } of EXAMS) {
    const file = path.join(root, 'data/lessons', `${exam}.json`);
    if (!fs.existsSync(file)) continue;
    const bank = path.join(root, exam === 'cism' ? 'data/questions.json' : `data/exams/${exam}.json`);
    const topics = fs.existsSync(bank) && new Set(JSON.parse(fs.readFileSync(bank, 'utf8')).questions.map((q) => topicSlug(q.topic)));
    const seen = new Set();
    list[exam] = Object.fromEntries(JSON.parse(fs.readFileSync(file, 'utf8')).map((row, i) => {
      const { title, domain, minutes, also } = row.index || {};
      const fail = (why) => { throw Error(`Private ${exam} lesson ${i + 1}: ${why}.`); };
      if (row.exam !== exam || !complete(row)) fail('incomplete');
      if (!title || title.length > 60 || !domains.some((d) => d.id === domain) || !(minutes > 0) || !Array.isArray(also) || row.id.length > 80) fail('bad list entry');
      for (const slug of [row.id, ...also]) {
        if (!/^[a-z0-9-]+$/.test(slug) || seen.has(slug)) fail('a topic is not a slug or is claimed twice');
        if (topics && !topics.has(slug)) fail('a topic is not in the bank');
        seen.add(slug);
      }
      return [row.id, { title, domain, minutes, also }];
    }));
  }
  if (!list.cism) throw Error('Private CISM lessons missing.');
  return list;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const list = lessonIndex(process.argv[2]);
  if (!process.argv.includes('--check')) {
    fs.writeFileSync(new URL('../js/lesson-index.js', import.meta.url), `export const LESSON_INDEX = ${JSON.stringify(list)};\n`);
  }
  console.log(Object.entries(list).map(([exam, rows]) => `${exam} ${Object.keys(rows).length}`).join(', '));
}
