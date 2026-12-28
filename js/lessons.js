import { DOMAINS, EXAM, topicSlug } from './domains.js';
import { esc } from './format.js';
import { LESSON_INDEX } from './lesson-index.js';
import { newPlay, viewPlay } from './lesson-player.js';

export { LESSON_INDEX };

const LOW_SCORE = 0.7;
const entry = (exam, id) => ({ id, ...LESSON_INDEX[exam][id], href: `#/lessons/${id}` });

export function lessonsOf(exam) {
  return Object.keys(LESSON_INDEX[exam] || {}).map((id) => entry(exam, id));
}

/** '' for the list, an id for one lesson, null for any other route. */
export function lessonRoute(path) {
  if (path === 'lessons') return '';
  return /^lessons\/([a-z0-9-]{1,80})$/.exec(path)?.[1] ?? null;
}

/** Hidden by css where the browser has no full screen (iPhones). The label follows the state in css too. */
export const FULLSCREEN = '<button class="btn ghost fs-btn" type="button" data-act="fullscreen"><span class="fs-on">Full screen</span><span class="fs-off">Exit full screen</span></button>';

/** The lesson for a question topic, or null while none is written. */
export function lessonFor(exam, topic) {
  if (!topic) return null;
  const slug = topicSlug(topic);
  return lessonsOf(exam).find((lesson) => lesson.id === slug || lesson.also.includes(slug)) || null;
}

/** Lessons for the topics missed in one session, most misses first. */
export function lessonsForMisses(exam, topics) {
  const found = new Map();
  for (const topic of topics) {
    const lesson = lessonFor(exam, topic);
    if (lesson) found.set(lesson.id, { ...lesson, misses: (found.get(lesson.id)?.misses || 0) + 1 });
  }
  return [...found.values()].sort((a, b) => b.misses - a.misses);
}

/** Lessons for topics scored under 70%, A–Z. The order gives nothing away: ranking topics is part of the pass. */
export function lessonsForScores(exam, topics) {
  const found = new Map();
  for (const topic of topics) {
    const lesson = topic.n && topic.accuracy != null && topic.accuracy < LOW_SCORE ? lessonFor(exam, topic.topic) : null;
    if (lesson) found.set(lesson.id, lesson);
  }
  return [...found.values()].sort((a, b) => a.title.localeCompare(b.title));
}

/** One lesson's text. The server checks the pass again; localhost with the dev switch reads the staged file. */
export async function readLesson(client, exam, id, status) {
  if (status === 'dev') {
    const response = await fetch(new URL(`../data/lessons/${exam}.json`, import.meta.url), { cache: 'no-store' });
    if (!response.ok) throw Error('local_data');
    return (await response.json()).find((row) => row.id === id) || null;
  }
  if (!client?.rpc) throw Error('unavailable');
  const { data, error } = await client.rpc('get_lesson', { p_exam: exam, p_id: id });
  if (error) throw error;
  return data;
}

const paras = (list) => list.map((text) => `<p>${esc(text)}</p>`).join('');
const bullets = (list) => `<ul>${list.map((text) => `<li>${esc(text)}</li>`).join('')}</ul>`;

const CAST = 'Tarnholt is an invented shop for camping gear. Elin is the managing director, Mira runs security, Tom runs IT operations, Dana runs the warehouse and Jonas runs online sales.';

function lessonBody(lesson) {
  const { incident, table, decision, tool } = lesson;
  const next = lesson.links.filter((link) => LESSON_INDEX[lesson.exam]?.[link.id]);
  return `<article class="lesson">
    <h1>${esc(lesson.title)}</h1>
    <p class="lesson-goal">${esc(lesson.goal)}</p>
    ${lesson.sections.map((part) => `<h2>${esc(part.h)}</h2>${paras(part.p)}`).join('')}
    <h2>At a glance</h2>
    <div class="lesson-table" tabindex="0" role="region" aria-label="Comparison table"><table>
      <thead><tr>${table.head.map((cell) => `<th scope="col">${esc(cell)}</th>`).join('')}</tr></thead>
      <tbody>${table.rows.map(([name, ...cells]) => `<tr><th scope="row">${esc(name)}</th>${cells.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>
    <h2>The Tarnholt case</h2>
    <p class="meta">${esc(lesson.chapter)}. ${esc(lesson.cast || CAST)}</p>${paras(lesson.example)}
    <section class="panel">
      <h2>Find the SOLE best answer</h2>
      <p class="meta">${esc(decision.how)}</p>
      <p><strong>${esc(decision.q)}</strong></p>
      <ol class="lesson-options">${decision.options.map((text) => `<li>${esc(text)}</li>`).join('')}</ol>
      <details><summary>Show the answer and the four checks</summary>
        <p><strong>${'ABCD'[decision.answer]}. ${esc(decision.options[decision.answer])}</strong></p>
        <ul>${decision.steps.map((step) => `<li><strong>${esc(step.name)}.</strong> ${esc(step.text)}</li>`).join('')}</ul>
      </details>
    </section>
    <section class="panel">
      <h2>Real incident: ${esc(incident.title)}</h2>${paras(incident.what)}
      <h3>What you can learn from it</h3>${bullets(incident.lessons)}
      ${incident.note ? `<p>${esc(incident.note)}</p>` : ''}
      <p class="meta">Sources, read on ${esc(lesson.checked)}: ${incident.sources.map((s) => `<a href="${esc(s.href)}" target="_blank" rel="noopener">${esc(s.label)}</a>`).join(' · ')}. The lessons drawn are ours.</p>
    </section>
    <h2>Traps in our questions</h2>
    <ul class="lesson-traps">${lesson.traps.map((trap) => `<li><strong>“${esc(trap.pull)}”</strong> ${esc(trap.why)}<br><span>Better: ${esc(trap.instead)}</span></li>`).join('')}</ul>
    <h2>How the exam asks about it</h2>${bullets(lesson.tips)}
    <section class="panel">
      <h2>Use it at work: ${esc(tool.title)}</h2><p>${esc(tool.intro)}</p>
      <ol>${tool.lines.map((line) => `<li>${esc(line)}</li>`).join('')}</ol>
    </section>
    <h2>Check yourself</h2>
    ${lesson.check.map((c) => `<details><summary>${esc(c.q)}</summary><p>${esc(c.a)}</p></details>`).join('')}
    <p class="meta">© SecurityCertPrep. An original lesson for pass holders. Please don’t copy or share it. Tarnholt and its people are invented.</p>
    ${next.length ? `<p>Read next: ${next.map((link) => `<a href="#/lessons/${link.id}">${esc(link.label)}</a>`).join(' · ')}</p>` : ''}
  </article>`;
}

/** The list of lessons, or one lesson. `gate` is open, checking, error or locked (views.js gate). */
export function viewLessons({ id, gate, lesson, progress = {}, topic }) {
  const all = lessonsOf(EXAM.id);
  const known = all.find((row) => row.id === id);
  const back = id ? '<p><a href="#/lessons">All lessons</a></p>' : '';
  const pass = `<a class="btn primary" href="#/pass" data-track="paywall-click" data-feature="lessons" data-exam="${EXAM.id}">See the ${esc(EXAM.name)} exam pass</a>`;
  if (id && !known) return `${back}<h1>Lesson not found</h1><p>There is no ${esc(EXAM.name)} lesson at this address.</p>`;
  if (id) {
    if (gate === 'open' && lesson?.status === 'ready') {
      if (!lesson.page) return viewPlay(lesson.body, lesson.play || newPlay(null, lesson.body), { castLine: lesson.body.cast || CAST, topic, exam: EXAM.name, fullscreen: FULLSCREEN });
      return `<div class="lesson-top">${back}<button class="btn ghost" type="button" data-act="lesson-page">Back to the short screens</button>${FULLSCREEN}</div>${lessonBody(lesson.body)}`;
    }
    const failed = '<button class="btn" type="button" data-act="retry-lesson">Try again</button>';
    return `${back}<h1>${esc(known.title)}</h1>${
      gate === 'checking' ? '<p class="meta" role="status">Checking your exam pass…</p>'
      : gate === 'error' ? '<p>We couldn’t check your exam pass.</p><button class="btn" type="button" data-act="retry-pass">Try again</button>'
      : gate === 'locked' || lesson?.status === 'locked' ? `<p>This ${known.minutes}-minute lesson comes with the ${esc(EXAM.name)} exam pass. It has a chapter of our running company case, a real incident, the traps in our questions and a checklist for work.</p>${pass}`
      : lesson?.status === 'error' ? `<p>The lesson didn’t load. Check your connection.</p>${failed}`
      : '<p class="meta" role="status">Loading the lesson…</p>'}`;
  }
  if (!all.length) return `<h1>Lessons</h1><p>There are no ${esc(EXAM.name)} lessons yet.</p>`;
  const done = all.filter((row) => progress[row.id]?.done).length;
  // Carry on with a started lesson, else the first one not done yet.
  const up = gate === 'open' && (all.find((row) => progress[row.id]?.i) || all.find((row) => !progress[row.id]?.done));
  return `<div class="ll-head"><div><h1>${esc(EXAM.name)} lessons</h1>
      <p>Short screens instead of long pages: a running company case, a real incident, a decision to make and cards to test yourself.</p></div>
      ${gate === 'open' ? `<div class="radial-progress" style="--value:${Math.round((100 * done) / all.length)}" role="img" aria-label="${done} of ${all.length} lessons done">${done}/${all.length}</div>` : ''}</div>
    ${gate === 'open' ? '' : `<p class="meta">Lessons come with the ${esc(EXAM.name)} exam pass.</p>${pass}`}
    ${up ? `<a class="ll-up" href="${up.href}" style="${tint(up.domain)}"><span>${progress[up.id]?.i ? 'Carry on' : done ? 'Up next' : 'Start here'}</span><b>${esc(up.title)}</b><span>${up.minutes} minutes</span></a>` : ''}
    ${DOMAINS.map((domain) => {
      const rows = all.filter((lesson) => lesson.domain === domain.id);
      return rows.length ? `<section class="ll-domain" style="${tint(domain.id)}"><h2>${esc(domain.name)}</h2><ul class="ll-cards">${rows.map((lesson) => {
        const mine = progress[lesson.id];
        return `<li><a class="lesson-link ll-card${mine?.done ? ' done' : ''}" href="${lesson.href}"><i aria-hidden="true">${mine?.done ? '✓' : ''}</i><span>${esc(lesson.title)}</span><span class="meta">${mine?.done ? `Done${mine.of ? `, knew ${mine.known} of ${mine.of}` : ''}` : mine?.i ? 'Started' : `${lesson.minutes} min`}</span></a></li>`;
      }).join('')}</ul></section>` : '';
    }).join('')}`;
}

const tint = (id) => { const domain = DOMAINS.find((d) => d.id === id); return domain ? `--c:${domain.color};--cd:${domain.deep}` : ''; };
