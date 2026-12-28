import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stagedLessons } from './sync-lessons.mjs';
import { stagedScenes } from './sync-scenes.mjs';

export function checkSite(site, stage) {
  const rows = stagedScenes(stage).flat();
  const validator = path.join(stage, 'scenes/scene-check.js');
  if (!fs.existsSync(validator)) throw Error('Missing staged scene validator.');
  const privateText = [fs.readFileSync(validator, 'utf8').trim()];
  // Every sentence in a scene is private, whichever field holds it. Short labels
  // ("Legal") and the two public fields would match ordinary pages.
  const sentences = v => typeof v === 'string' ? (v.length >= 25 ? [v] : [])
    : v && typeof v === 'object' ? Object.values(v).flatMap(sentences) : [];
  for (const { topic, outline, ...s } of rows) {
    const found = sentences(s);
    if (!s.id || !s.title || !found.length) throw Error('Incomplete staged scene text.');
    privateText.push(s.id, s.title, ...found);
  }
  // Every full sentence of a lesson is private; short headings can equal a topic name. Its sources are public pages, so their names and links may appear anywhere. `index` is the public list entry, and a lesson may have the same title there.
  for (const { exam, id, incident: { sources, ...incident }, links, index, ...lesson } of stagedLessons(stage)) {
    privateText.push(...sentences({ ...lesson, incident }).filter((s) => s.length >= 45 && s !== index?.title));
  }
  // The same words can be wrapped over lines or written with HTML or JS escapes.
  const flat = s => s.replace(/\s+/g,' ');
  const patterns = privateText.map(flat).flatMap(s => [s, JSON.stringify(s).slice(1,-1),
    JSON.stringify(s).slice(1,-1).replace(/[^\x20-\x7e]/g,c => '\\u' + c.charCodeAt(0).toString(16).padStart(4,'0')),
    s.replace(/[&<>"']/g,c => `&#${c.charCodeAt(0)};`),
    s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')]);
  const needles = [...new Set(patterns)];
  function scan(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '.git') continue;
      const file = path.join(dir, entry.name);
      if (entry.isSymbolicLink() || /^(scenes|scene-check\.js|scenes?(-check)?\.test\.js)$/i.test(entry.name)) {
        throw Error('Unexpected private files or symlink in Pages tree.');
      }
      if (entry.isDirectory()) scan(file);
      else {
        const text = flat(fs.readFileSync(file, 'utf8'));
        if (needles.some(value => text.includes(value))) throw Error('Private scene content or lesson text in Pages tree.');
      }
    }
  }
  scan(site);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  checkSite(process.cwd(), process.env.SCENES_ROOT);
}
