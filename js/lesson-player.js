import { DOMAINS } from './domains.js';
import { esc } from './format.js';
import { LESSON_INDEX } from './lesson-index.js';

/**
 * A lesson as short screens instead of one long page. `play` is the learner's place in it:
 * { i, beat, pick, flips, open, ticks, shown, marks }. act() changes it, viewPlay() draws it.
 */
const FACES = new Set(['elin', 'mira', 'tom', 'dana', 'jonas', 'farid', 'anouk', 'sanne', 'ines']);

const has = (list, value) => list.includes(value);
const toggle = (list, value) => (has(list, value) ? list.filter((x) => x !== value) : [...list, value]);

/** The screens of one lesson. `beats` counts the parts that Continue shows one by one. */
export function lessonSteps(lesson) {
  return [
    { kind: 'cover', name: 'Start' },
    ...lesson.sections.map((part, n) => ({ kind: 'idea', name: part.h, n, beats: part.p.length })),
    { kind: 'table', name: 'At a glance' },
    { kind: 'story', name: 'The Tarnholt case', beats: lesson.example.length },
    { kind: 'decide', name: 'Your decision' },
    { kind: 'incident', name: 'Real incident', beats: lesson.incident.what.length + 1 },
    { kind: 'traps', name: 'Traps in our questions' },
    { kind: 'tips', name: 'How the exam asks about it' },
    { kind: 'recall', name: 'Check yourself' },
    { kind: 'tool', name: 'Use it at work' },
    { kind: 'finish', name: 'Finish' }
  ];
}

export function newPlay(saved, lesson) {
  const last = lessonSteps(lesson).length - 1;
  const i = Number.isInteger(saved?.i) && saved.i > 0 && saved.i < last ? saved.i : 0;
  return { i, beat: 1, pick: null, flips: [], open: [], ticks: [], shown: false, marks: [], move: 'in' };
}

/** The next state after one action; the same object when nothing changes. */
export function act(play, lesson, action, value) {
  const steps = lessonSteps(lesson);
  const step = steps[play.i];
  const go = (i, move, beat = 1) => ({ ...play, i, beat, move });
  if (action === 'next') {
    if (play.beat < (step.beats || 1)) return { ...play, beat: play.beat + 1, move: 'beat' };
    return play.i < steps.length - 1 ? go(play.i + 1, 'next') : play;
  }
  // Going back shows the whole screen: it was read before.
  if (action === 'back') return play.i ? go(play.i - 1, 'back', 99) : play;
  if (action === 'jump') return steps[value] && value !== play.i ? go(value, value > play.i ? 'next' : 'back') : play;
  if (action === 'pick') return play.pick === null && lesson.decision.options[value] ? { ...play, pick: value, move: 'pick' } : play;
  if (action === 'flip') return { ...play, flips: toggle(play.flips, value), move: '' };
  if (action === 'open') return { ...play, open: toggle(play.open, value), move: '' };
  if (action === 'tick') return { ...play, ticks: toggle(play.ticks, value), move: '' };
  if (action === 'show') return { ...play, shown: true, move: 'show' };
  if (action === 'mark') return play.shown && play.marks.length < lesson.check.length ? { ...play, shown: false, marks: [...play.marks, Boolean(value)], move: 'card' } : play;
  if (action === 'again') return { ...newPlay(null, lesson), move: 'back' };
  return play;
}

/** Everyone the lesson's cast line introduces, so a new exam's main character gets a badge too. */
function castNames(lesson) {
  const met = [...(lesson.cast || '').matchAll(/\b([A-Z][a-z]+) (?:is|runs|leads|works|audits|manages|tests)\b/g)].map((m) => m[1]).filter((name) => name !== 'Tarnholt');
  return [...new Set([...met, ...[...FACES].map((name) => name[0].toUpperCase() + name.slice(1))])];
}

function people(text, names) {
  return names.map((name) => [name, text.search(new RegExp(`\\b${name}\\b`))]).filter(([, at]) => at >= 0).sort((a, b) => a[1] - b[1]).map(([name]) => name);
}

function face(name) {
  const id = name.toLowerCase();
  return `<span class="avatar face"><span>${FACES.has(id) ? `<img src="assets/cast/${id}.svg" alt="" width="64" height="64">` : `<b>${esc(name[0])}</b>`}</span></span>`;
}

const cast = (names, max = 4) => names.length ? `<div class="faces">${names.slice(0, max).map((name) => `<span class="person">${face(name)}<span>${esc(name)}</span></span>`).join('')}</div>` : '';

/** The first sentence stands out; the text stays the same. */
function lead(text) {
  const found = /^(.{12,160}?[.?!])\s+(?=[A-Z“])/.exec(text);
  return found ? `<strong class="lead">${esc(found[1])}</strong> ${esc(text.slice(found[0].length))}` : esc(text);
}

const button = (action, label, { value, cls = '', attrs = '' } = {}) =>
  `<button class="${cls}" type="button" data-act="lesson-${action}"${value === undefined ? '' : ` data-i="${value}"`} ${attrs}>${label}</button>`;

/** Marks the part that Continue just added, so only that part moves in. */
const fresh = (play, n) => (play.move === 'beat' && n === play.beat - 1 ? ' data-fresh tabindex="-1"' : '');

const SCREENS = {
  cover: ({ lesson, minutes, names }) => `<div class="lp-cover">
      <p class="lp-kicker">${minutes ? `${minutes} minutes · ` : ''}${lessonSteps(lesson).length - 1} short screens</p>
      <h1 tabindex="-1">${esc(lesson.title)}</h1>
      <p class="lp-goal">${esc(lesson.goal)}</p>
      <div class="lp-chapter">${cast(people(lesson.example.join(' '), names))}<p><b>In this chapter</b>${esc(lesson.chapter)}</p></div>
    </div>`,

  idea: ({ lesson, play, step }) => {
    const part = lesson.sections[step.n];
    return `<p class="lp-kicker">Idea ${step.n + 1} of ${lesson.sections.length}</p>
      <h1 tabindex="-1">${esc(part.h)}</h1>
      ${part.p.slice(0, play.beat).map((text, n) => `<p class="lp-para"${fresh(play, n)}>${n ? esc(text) : lead(text)}</p>`).join('')}`;
  },

  table: ({ lesson, play }) => {
    const [, ...heads] = lesson.table.head;
    return `<p class="lp-kicker">At a glance</p>
      <h1 tabindex="-1">Say it first, then open it</h1>
      <p class="lp-hint">${esc(lesson.table.head[0])}: what do you know about each one?</p>
      <div class="lp-rows">${lesson.table.rows.map(([name, ...cells], n) => {
        const open = has(play.open, n);
        return `<div class="lp-row">${button('open', `<span>${esc(name)}</span>`, { value: n, attrs: `aria-expanded="${open}" aria-controls="lp-row-${n}"` })}
          <dl id="lp-row-${n}"${open ? '' : ' hidden'}>${cells.map((cell, c) => `<div><dt>${esc(heads[c])}</dt><dd>${esc(cell)}</dd></div>`).join('')}</dl></div>`;
      }).join('')}</div>`;
  },

  story: ({ lesson, play, names, castLine }) => `<p class="lp-kicker">The Tarnholt case</p>
      <h1 tabindex="-1">${esc(lesson.chapter)}</h1>
      ${lesson.example.slice(0, play.beat).map((text, n) => `<div class="lp-beat"${fresh(play, n)}>${cast(people(text, names), 3)}<p>${esc(text)}</p></div>`).join('')}
      <details class="lp-more"><summary>Who is who?</summary><p>${esc(castLine)}</p></details>`,

  decide: ({ lesson, play }) => {
    const { decision } = lesson;
    const done = play.pick !== null;
    const right = play.pick === decision.answer;
    return `<p class="lp-kicker">Your decision</p>
      <h1 class="lp-q" tabindex="-1">${esc(decision.q)}</h1>
      <div class="lp-options${play.move === 'pick' ? (right ? ' is-right' : ' is-wrong') : ''}">${decision.options.map((text, n) => {
        const state = !done ? '' : n === decision.answer ? 'right' : n === play.pick ? 'wrong' : 'rest';
        const note = state === 'right' ? '<em>Best answer</em>' : state === 'wrong' ? '<em>Your answer</em>' : '';
        return button('pick', `<b>${'ABCD'[n]}</b><span>${esc(text)}</span>${note}`, { value: n, cls: state, attrs: done ? 'disabled' : '' });
      }).join('')}</div>
      ${done ? `<div class="lp-verdict" role="status" tabindex="-1"><strong>${right ? 'Yes. That is the sole best answer.' : `Not this one. ${'ABCD'[decision.answer]} is the sole best answer.`}</strong> These four checks lead to it:</div>
        ${decision.steps.map((step, n) => `<div class="chat chat-start lp-check" style="--n:${n}"><div class="chat-image lp-num">${n + 1}</div><div class="chat-bubble"><b>${esc(step.name)}</b>${esc(step.text)}</div></div>`).join('')}`
      : `<details class="lp-more"><summary>Need a hint?</summary><p>${esc(decision.how)}</p></details>`}`;
  },

  incident: ({ lesson, play }) => {
    const { incident } = lesson;
    const parts = [
      ...incident.what.map((text) => `<p>${lead(text)}</p>`),
      `<h2>What you can learn from it</h2><ul>${incident.lessons.map((text) => `<li>${esc(text)}</li>`).join('')}</ul>${incident.note ? `<p>${esc(incident.note)}</p>` : ''}`
    ];
    const shown = parts.slice(0, play.beat);
    return `<p class="lp-kicker"><span class="lp-real">This really happened</span></p>
      <h1 tabindex="-1">${esc(incident.title)}</h1>
      <ul class="timeline timeline-vertical timeline-compact timeline-snap-icon">${shown.map((html, n) => `<li${fresh(play, n)}>${n ? '<hr>' : ''}<div class="timeline-middle lp-num${n === parts.length - 1 ? ' lp-star' : ''}">${n === parts.length - 1 ? '★' : n + 1}</div><div class="timeline-end">${html}</div>${n < shown.length - 1 ? '<hr>' : ''}</li>`).join('')}</ul>
      <p class="meta">Sources, read on ${esc(lesson.checked)}: ${incident.sources.map((s) => `<a href="${esc(s.href)}" target="_blank" rel="noopener">${esc(s.label)}</a>`).join(' · ')}. The lessons drawn are ours.</p>`;
  },

  traps: ({ lesson, play }) => `<p class="lp-kicker">Traps in our questions</p>
      <h1 tabindex="-1">Why is each of these wrong?</h1>
      <p class="lp-hint">Tap a card to turn it over.</p>
      <div class="lp-cards">${lesson.traps.map((trap, n) => {
        const on = has(play.flips, n);
        return button('flip', `<span class="swap-off" aria-hidden="${on}"><small>Tempting</small><q>${esc(trap.pull)}</q></span>
          <span class="swap-on" aria-hidden="${!on}"><span>${esc(trap.why)}</span><span class="lp-better"><small>Better</small>${esc(trap.instead)}</span></span>`, { value: n, cls: `swap swap-flip${on ? ' swap-active' : ''}` });
      }).join('')}</div>`,

  tips: ({ lesson }) => `<p class="lp-kicker">Exam tips</p>
      <h1 tabindex="-1">How the exam asks about it</h1>
      <ol class="lp-tips">${lesson.tips.map((text, n) => `<li style="--n:${n}"><span class="lp-num" aria-hidden="true">${n + 1}</span><span>${esc(text)}</span></li>`).join('')}</ol>`,

  recall: ({ lesson, play }) => {
    const n = play.marks.length;
    const card = lesson.check[n];
    const dots = `<p class="lp-dots" aria-hidden="true">${lesson.check.map((_, k) => `<i class="${k < n ? (play.marks[k] ? 'yes' : 'no') : k === n ? 'now' : ''}"></i>`).join('')}</p>`;
    if (!card) {
      const known = play.marks.filter(Boolean).length;
      return `<p class="lp-kicker">Check yourself</p><h1 tabindex="-1">You knew ${known} of ${n}</h1>${dots}<p class="lp-hint">${known === n ? 'All of them. Well done.' : 'The ones you missed are waiting on the last screen.'}</p>`;
    }
    return `<p class="lp-kicker">Check yourself · card ${n + 1} of ${lesson.check.length}</p>
      <h1 class="lp-q" tabindex="-1">${esc(card.q)}</h1>${dots}
      ${play.shown ? `<div class="lp-answer" role="status" tabindex="-1">${esc(card.a)}</div><div class="lp-marks">${button('mark', 'Not yet', { value: 0, cls: 'btn' })}${button('mark', 'I knew it', { value: 1, cls: 'btn lp-yes' })}</div>`
        : `<p class="lp-hint">Say your answer out loud first.</p>${button('show', 'Show the answer', { cls: 'btn lp-show' })}`}`;
  },

  tool: ({ lesson, play }) => `<p class="lp-kicker">Use it at work</p>
      <h1 tabindex="-1">${esc(lesson.tool.title)}</h1>
      <p class="lp-hint">${esc(lesson.tool.intro)}</p>
      <div class="lp-ticks">${lesson.tool.lines.map((text, n) => button('tick', `<i aria-hidden="true"></i><span>${esc(text)}</span>`, { value: n, attrs: `role="checkbox" aria-checked="${has(play.ticks, n)}"` })).join('')}</div>`,

  finish: ({ lesson, play, topic, exam }) => {
    const total = lesson.check.length;
    const known = play.marks.filter(Boolean).length;
    const missed = lesson.check.filter((_, n) => play.marks[n] === false);
    const next = lesson.links.filter((link) => LESSON_INDEX[lesson.exam]?.[link.id]);
    return `<div class="lp-finish"><div class="radial-progress" style="--value:${play.marks.length ? Math.round((100 * known) / total) : 100}" aria-hidden="true">${play.marks.length ? `${known}/${total}` : '✓'}</div>
      <h1 tabindex="-1">Lesson complete</h1>
      <p>${play.marks.length ? `You knew ${known} of ${total} cards. ` : ''}${play.pick === null ? '' : play.pick === lesson.decision.answer ? 'You made the right decision in the case question.' : 'The case question caught you this time.'}</p></div>
      ${missed.length ? `<section class="lp-again"><h2>Look at these once more</h2>${missed.map((card) => `<p><strong>${esc(card.q)}</strong> ${esc(card.a)}</p>`).join('')}</section>` : ''}
      <div class="lp-after">${topic ? `<button class="btn lp-go" type="button" data-act="start" data-mode="drill" data-topic="${esc(topic)}">Practise this topic</button>` : ''}
        ${button('again', 'Start again', { cls: 'btn' })}<a class="btn" href="#/lessons">All ${esc(exam)} lessons</a></div>
      ${next.length ? `<h2>Read next</h2><div class="lp-next">${next.map((link) => `<a href="#/lessons/${link.id}"><span>${esc(link.label)}</span><span class="meta">${LESSON_INDEX[lesson.exam][link.id].minutes} min</span></a>`).join('')}</div>` : ''}
      <p class="meta">© SecurityCertPrep. An original lesson for pass holders. Please don’t copy or share it. Tarnholt and its people are invented.</p>`;
  }
};

/** What the main button says. A question may be skipped, but the button never looks like the answer. */
function nextLabel(step, play, lesson) {
  if (step.kind === 'cover') return 'Start the lesson';
  if (step.kind === 'incident' && play.beat === step.beats - 1) return 'What can I learn?';
  if (step.beats && play.beat < step.beats) return step.kind === 'story' || step.kind === 'incident' ? 'What happened next?' : 'Continue';
  if (step.kind === 'decide' && play.pick === null) return 'Skip';
  if (step.kind === 'recall' && play.marks.length < lesson.check.length) return 'Skip';
  if (step.kind === 'tool') return 'Finish';
  return 'Continue';
}

export function viewPlay(lesson, play, { castLine, topic, exam, fullscreen = '' }) {
  const steps = lessonSteps(lesson);
  const step = steps[play.i];
  const last = steps.length - 1;
  const entry = LESSON_INDEX[lesson.exam]?.[lesson.id];
  const domain = DOMAINS.find((d) => d.id === entry?.domain) || DOMAINS[0];
  const label = nextLabel(step, play, lesson);
  const context = { lesson, play, step, topic, exam, castLine, minutes: entry?.minutes, names: castNames({ ...lesson, cast: castLine }) };
  return `<section class="play" data-kind="${step.kind}" data-move="${play.move}" style="--c:${domain.color};--cd:${domain.deep}" aria-label="Lesson: ${esc(lesson.title)}">
    <div class="lp-top"><a class="lp-x" href="#/lessons" aria-label="Close the lesson">✕</a>
      <div class="lp-bar" role="progressbar" aria-label="Lesson progress" aria-valuemin="0" aria-valuemax="${last}" aria-valuenow="${play.i}">${steps.slice(1).map((_, n) => `<i class="${n < play.i ? 'on' : ''}"></i>`).join('')}</div>
      ${fullscreen}</div>
    <div class="lp-stage">${SCREENS[step.kind](context)}</div>
    <div class="lp-nav">${play.i ? button('back', 'Back', { cls: 'btn' }) : ''}
      <label class="lp-jump"><span class="sr-only">Go to a screen</span><select data-lesson-jump>${steps.map((s, n) => `<option value="${n}"${n === play.i ? ' selected' : ''}>${n ? `${n}. ` : ''}${esc(s.name)}</option>`).join('')}</select></label>
      ${play.i < last ? button('next', label, { cls: `btn ${label === 'Skip' ? '' : 'lp-go'}` }) : ''}</div>
    <p class="lp-foot">${button('page', 'Read as one page', { cls: 'lp-link' })}</p>
  </section>`;
}

const KEY = 'scp.lessons.v1';
const read = (storage) => { try { return JSON.parse(storage.getItem(KEY)) || {}; } catch { return {}; } };

/** { lessonId: { i, done, known, of, at } } for one learner and exam. sync.js copies it to the account. */
export function lessonProgress(storage, owner, exam) {
  return read(storage)[`${owner}/${exam}`] || {};
}

export function saveLesson(storage, owner, lesson, play, now = Date.now()) {
  const all = read(storage);
  const mine = all[`${owner}/${lesson.exam}`] ||= {};
  const finished = play.i === lessonSteps(lesson).length - 1;
  const row = { ...mine[lesson.id], i: finished ? 0 : play.i, at: now };
  if (finished) row.done = true;
  if (finished && play.marks.length) Object.assign(row, { known: play.marks.filter(Boolean).length, of: lesson.check.length });
  mine[lesson.id] = row;
  write(storage, all);
}

const write = (storage, all) => { try { storage.setItem(KEY, JSON.stringify(all)); } catch {} };

/**
 * Joins the account's rows with this browser's. The newest place wins and a finished lesson stays finished,
 * as in save_lesson_progress(). Returns what changed here ("exam/id") and the rows the account still lacks.
 */
export function mergeLessons(storage, owner, rows) {
  const all = read(storage);
  const changed = [];
  const known = new Map(rows.map((row) => [`${row.exam}/${row.id}`, row]));
  for (const { exam, id, ...theirs } of rows) {
    const mine = (all[`${owner}/${exam}`] ||= {})[id];
    if (mine && (mine.at || 1) >= theirs.at && (mine.done || !theirs.done)) continue;
    const [newer, older] = mine && (mine.at || 1) >= theirs.at ? [mine, theirs] : [theirs, mine || {}];
    all[`${owner}/${exam}`][id] = { ...older, ...newer, ...(older.done || newer.done ? { done: true } : {}) };
    changed.push(`${exam}/${id}`);
  }
  if (changed.length) write(storage, all);
  const missing = Object.entries(all).filter(([key]) => key.startsWith(`${owner}/`)).flatMap(([key, lessons]) => {
    const exam = key.slice(owner.length + 1);
    return Object.entries(lessons).map(([id, row]) => ({ exam, id, ...row, at: row.at || 1 }))
      .filter((row) => { const theirs = known.get(`${exam}/${row.id}`); return !theirs || row.at > theirs.at || (row.done && !theirs.done); });
  });
  return { changed, missing };
}

export function clearLessons(storage, owner) {
  write(storage, Object.fromEntries(Object.entries(read(storage)).filter(([key]) => !key.startsWith(`${owner}/`))));
}
