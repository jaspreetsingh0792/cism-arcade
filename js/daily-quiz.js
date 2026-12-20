// Daily quiz. Data comes from #daily-data (built by scripts/build-pages.mjs).
// /daily/day-N.html (the first CISM sets) has its questions inline and keeps the old store, so
// existing streaks carry on. /daily/<exam>/ has the exam's id order instead: today's ids come from
// js/daily-pick.js and each question loads with get_question(), so the bank stays private.
import { CONFIG } from './config.js';
import { DAILY_COUNT, dailyPick, dayNumber } from './daily-pick.js';
import { cardLines, shareWithCard } from './score-card.js';

const data = JSON.parse(document.getElementById('daily-data').textContent);
const LIVE = Array.isArray(data.order);
const EXAM = data.exam || 'cism';
const EXAM_NAME = data.examName || 'CISM';
const UP = LIVE ? '../../' : '../';
let QS = LIVE ? [] : data.questions;
const DAY = LIVE ? dayNumber() : data.day;
const KEY = LIVE ? `daily.${EXAM}.v1` : 'cismDaily_v1';
const PKEY = LIVE ? `daily.${EXAM}.progress` : `cismDay${DAY}_progress`;
const LETTERS = ['A', 'B', 'C', 'D'];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const $ = (sel, root = document) => root.querySelector(sel);
const hero = $('#d-hero');
const stage = $('#d-stage');
const more = $('#d-more');

const esc = (text) => String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const indexOf = (letter) => LETTERS.indexOf(letter);

function today() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
function dayBefore(iso) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
function loadStore() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { points: s.points || 0, streak: s.streak || 0, lastActive: s.lastActive || '', completedDays: s.completedDays && typeof s.completedDays === 'object' ? s.completedDays : {} };
  } catch {
    return { points: 0, streak: 0, lastActive: '', completedDays: {} };
  }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
}

const state = { mode: 'intro', ix: 0, picked: null, answers: [], shownAt: 0, store: loadStore() };
function setIds() {
  return JSON.stringify(QS.map(q => q.bankId));
}
function resume() {
  try {
    const p = JSON.parse(localStorage.getItem(PKEY) || 'null');
    if (p && Array.isArray(p.answers) && p.mode === 'ask' && p.answers.length < QS.length && (!LIVE || (p.day === DAY && p.ids === setIds()))) Object.assign(state, { mode: 'paused', ix: p.answers.length, answers: p.answers });
  } catch { /* ignore */ }
}

const score = () => state.answers.reduce((n, letter, i) => n + (letter === QS[i].answer ? 1 : 0), 0);
function runLength() {
  let n = 0;
  for (let i = state.answers.length - 1; i >= 0 && state.answers[i] === QS[i].answer; i--) n++;
  return n;
}

/* ---------- hero ---------- */
function paintHero() {
  const s = state.store;
  const set = (name, value) => { const el = $(`[data-stat="${name}"]`); if (el) el.textContent = value; };
  set('streak', s.streak);
  set('points', s.points);
  set('done', Object.keys(s.completedDays).length);
  for (const link of document.querySelectorAll('#d-days a[data-day]')) {
    const done = s.completedDays[link.dataset.day];
    link.classList.toggle('done', Boolean(done));
    if (done) link.title = `Done: ${done.score}/${QS.length}`;
  }
  const start = $('[data-act="start"]', hero);
  const done = s.completedDays[String(DAY)];
  if (LIVE) start.textContent = `Start today’s ${QS.length}`;
  if (state.mode === 'paused') start.textContent = `Resume at question ${state.ix + 1}`;
  else if (done) start.textContent = `Play again (best so far ${done.score}/${QS.length})`;
}

/* ---------- quiz ---------- */
function progressBar() {
  const cells = QS.map((q, i) => {
    const a = state.answers[i];
    const cls = a == null ? (i === state.ix ? 'now' : '') : (a === q.answer ? 'ok' : 'no');
    return `<i class="${cls}"></i>`;
  }).join('');
  const run = runLength();
  return `
    <div class="d-bar">
      <div class="d-bar-top">
        <span>Question <strong>${Math.min(state.ix + 1, QS.length)}</strong> of ${QS.length}</span>
        <span class="d-bar-right">${run >= 2 ? `<span class="d-combo">🔥 ${run} in a row</span>` : ''}<span class="d-score">${score()} ✓</span></span>
      </div>
      <div class="d-segs" role="progressbar" aria-valuemin="0" aria-valuemax="${QS.length}" aria-valuenow="${state.answers.length}">${cells}</div>
    </div>`;
}

function renderQuestion() {
  const q = QS[state.ix];
  const locked = state.picked != null;
  const ok = locked && state.picked === q.answer;
  const options = q.choices.map((text, i) => {
    const letter = LETTERS[i];
    let cls = 'd-opt';
    if (locked && letter === q.answer) cls += ' right';
    else if (locked && letter === state.picked) cls += ' wrong';
    else if (locked) cls += ' dim';
    const tag = locked && letter === q.answer ? '<span class="d-tag">✓ Best answer</span>' : (locked && letter === state.picked ? '<span class="d-tag">✗ Your pick</span>' : '');
    return `<button class="${cls}" type="button" data-act="pick" data-letter="${letter}" ${locked ? 'disabled' : ''}>
        <span class="d-letter">${letter}</span><span class="d-opt-text">${tag}${esc(text)}</span></button>`;
  }).join('');
  const last = state.ix === QS.length - 1;
  const feedback = locked ? `
      <div class="d-feedback ${ok ? 'is-ok' : 'is-no'}">
        <p class="d-verdict">${ok ? `<span aria-hidden="true">✓</span> ${EXAM === 'cism' ? 'That’s the manager’s call.' : 'Right.'}` : `<span aria-hidden="true">✗</span> Not this one. The best answer is ${q.answer}.`}</p>
        ${q.b ? `<p class="d-why">${esc(q.b)}</p>` : ''}
        ${q.x ? `<div class="d-box d-trap"><span>The trap</span>${esc(q.x)}</div>` : ''}
        ${q.m ? `<div class="d-box d-hook"><span>Memory hook</span>${esc(q.m)}</div>` : ''}
        <button class="btn d-next" type="button" data-act="next">${last ? 'See my score' : 'Next question'} <kbd>Enter</kbd></button>
        <p class="d-report"><a href="${UP}?exam=${EXAM}#/feedback?report=${encodeURIComponent(LIVE ? q.bankId : `daily-day-${DAY}-q${state.ix + 1}`)}">Report this question</a></p>
      </div>` : '<p class="d-hint">Pick the best answer. Keys <kbd>A</kbd>–<kbd>D</kbd> work too.</p>';
  stage.innerHTML = `
    ${progressBar()}
    <article class="d-card" data-topic="${esc(q.t)}">
      <p class="d-meta"><span class="d-chip">${esc(q.t)}</span>${q.k ? `<span class="d-chip ghost">${esc(q.k)}</span>` : ''}</p>
      <h2 class="d-q">${esc(q.q)}</h2>
    </article>
    <div class="d-opts">${options}</div>
    ${feedback}`;
  if (locked) {
    if (ok) floatPoints();
    const target = $('.d-feedback', stage);
    if (target && target.getBoundingClientRect().top > innerHeight - 120) target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
    $('[data-act="next"]', stage)?.focus({ preventScroll: true });
  }
}

function floatPoints() {
  const btn = $('.d-opt.right', stage);
  if (!btn || reduced) return;
  const tag = document.createElement('span');
  tag.className = 'd-plus';
  tag.textContent = '+20';
  btn.appendChild(tag);
  tag.addEventListener('animationend', () => tag.remove());
}

function pick(letter) {
  if (state.mode !== 'ask' || state.picked != null) return;
  const q = QS[state.ix];
  state.picked = letter;
  state.answers[state.ix] = letter;
  save(PKEY, { mode: 'ask', answers: state.answers, day: DAY, ids: setIds() });
  const correct = letter === q.answer;
  if (q.bankId && window.CISMDaily) {
    window.CISMDaily.onAnswer({
      questionId: q.bankId,
      choice: indexOf(letter),
      choiceText: q.choices[indexOf(letter)],
      correct,
      timeMs: Date.now() - state.shownAt,
      topic: q.t,
      domain: q.domain || 1,
      exam: EXAM,
      bank: data.bank || 'public'
    });
  }
  renderQuestion();
  if (!correct && !reduced) $('.d-opt.wrong', stage)?.classList.add('shake');
}

function next() {
  if (state.picked == null) return;
  if (state.ix === QS.length - 1) return finish();
  state.ix += 1;
  state.picked = null;
  state.shownAt = Date.now();
  renderQuestion();
  stage.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
}

function start() {
  if (state.mode !== 'paused') { state.ix = 0; state.answers = []; }
  state.mode = 'ask';
  state.picked = null;
  state.shownAt = Date.now();
  hero.hidden = true;
  more.hidden = true;
  stage.hidden = false;
  renderQuestion();
  stage.scrollIntoView({ block: 'start' });
  window.umami?.track?.('daily-start', { day: DAY, exam: EXAM });
}

/* ---------- results ---------- */
function finish() {
  const s = score();
  const t = today();
  const prev = state.store;
  const already = Boolean(prev.completedDays[String(DAY)]);
  let { points, streak } = prev;
  let earned = 0;
  if (!already) {
    earned = s * 20 + (s === QS.length ? 25 : 0);
    points += earned;
    streak = prev.lastActive === t ? streak : (prev.lastActive === dayBefore(t) ? streak + 1 : 1);
  }
  const best = Math.max(s, prev.completedDays[String(DAY)]?.score || 0);
  state.store = {
    points,
    streak,
    lastActive: already ? prev.lastActive : t,
    completedDays: { ...prev.completedDays, [DAY]: { date: t, score: best, code: `Day ${DAY}: ${state.answers.map((l, i) => `${i + 1}${l}`).join(' ')}` } }
  };
  save(KEY, state.store);
  try { localStorage.removeItem(PKEY); } catch { /* ignore */ }
  state.mode = 'result';
  renderResult(s, earned, already);
  window.umami?.track?.('daily-finish', { day: DAY, exam: EXAM });
}

function verdict(s) {
  const r = s / QS.length;
  if (r === 1) return ['Perfect score.', 'Every call was the right one. Come back tomorrow to keep the streak.'];
  if (r >= 0.8) return ['Strong work.', 'Almost a clean sweep. Read the traps on the few you missed.'];
  if (r >= 0.6) return ['Solid start.', 'The traps below are where the points went. They come back on exam day.'];
  return ['Good effort.', 'These are hard on purpose. Read the hooks below, then try again tomorrow.'];
}

function renderResult(s, earned, replay) {
  const pct = Math.round((s / QS.length) * 100);
  const [title, line] = verdict(s);
  const topics = new Map();
  QS.forEach((q, i) => {
    const row = topics.get(q.t) || { right: 0, n: 0 };
    row.n += 1;
    if (state.answers[i] === q.answer) row.right += 1;
    topics.set(q.t, row);
  });
  const bars = [...topics].sort((a, b) => a[1].right / a[1].n - b[1].right / b[1].n).map(([t, r]) => `
      <li data-topic="${esc(t)}"><span class="d-tb-name">${esc(t)}</span><span class="d-tb-track"><i style="--w:${Math.round((r.right / r.n) * 100)}%"></i></span><span class="d-tb-n">${r.right}/${r.n}</span></li>`).join('');
  const review = QS.map((q, i) => {
    const a = state.answers[i];
    const ok = a === q.answer;
    return `
      <details class="d-rev ${ok ? 'ok' : 'no'}"${ok ? '' : ' open'}>
        <summary><span class="d-rev-n">${i + 1}</span><span class="d-rev-q">${esc(q.q)}</span><span class="d-rev-s">${ok ? '✓' : '✗'}</span></summary>
        <p><strong>Best answer, ${q.answer}:</strong> ${esc(q.choices[indexOf(q.answer)])}</p>
        ${ok ? '' : `<p class="d-rev-you">You picked ${a}: ${esc(q.choices[indexOf(a)])}</p>`}
        ${q.x ? `<div class="d-box d-trap"><span>The trap</span>${esc(q.x)}</div>` : ''}
        ${q.m ? `<div class="d-box d-hook"><span>Memory hook</span>${esc(q.m)}</div>` : ''}
      </details>`;
  }).join('');
  const C = 2 * Math.PI * 52;
  stage.innerHTML = `
    <canvas class="d-confetti" aria-hidden="true"></canvas>
    <section class="d-result">
      <div class="d-ring" style="--pct:${pct}">
        <svg viewBox="0 0 120 120" aria-hidden="true"><circle class="bg" cx="60" cy="60" r="52"/><circle class="fg" cx="60" cy="60" r="52" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg>
        <div class="d-ring-in"><strong data-count="${s}">0</strong><span>of ${QS.length}</span></div>
      </div>
      <div class="d-result-text">
        <p class="d-kicker">${LIVE ? `Today’s ${esc(EXAM_NAME)} set done` : `Day ${DAY} done`}</p>
        <h2>${title}</h2>
        <p>${line}</p>
        <ul class="d-stats small">
          <li><strong>${replay ? '0' : `+${earned}`}</strong><span>${replay ? 'points (replay)' : 'points'}</span></li>
          <li><strong>${state.store.streak}</strong><span>day streak</span></li>
          <li><strong>${pct}%</strong><span>accuracy</span></li>
        </ul>
        <div class="actions">
          <button class="btn" type="button" data-act="share">Share my score</button>
          <a class="btn quiet" href="${UP}?exam=${EXAM}#/practice">Practise more ${esc(EXAM_NAME)}</a>
        </div>
        <p class="d-share-note" hidden></p>
      </div>
    </section>
    <div class="d-sub-slot"></div>
    <h2 class="d-h">By topic</h2>
    <ul class="d-tbars">${bars}</ul>
    <h2 class="d-h">Review</h2>
    <div class="d-review">${review}</div>
    <div class="actions d-end">
      ${LIVE ? '<span class="d-tomorrow">A new set arrives tomorrow.</span>' : (data.next ? `<a class="btn" href="day-${data.next}.html">Day ${data.next} →</a>` : `<a class="btn" href="cism/">Today’s CISM questions →</a>`)}
      ${!LIVE && data.prev ? `<a class="btn quiet" href="day-${data.prev}.html">← Day ${data.prev}</a>` : ''}
      <button class="btn quiet" type="button" data-act="again">${LIVE ? 'Play today’s set again' : `Play day ${DAY} again`}</button>
    </div>`;
  // Offer the daily email here too (same form as the hero; daily-subscribe.js handles it).
  const form = document.querySelector('form[data-sub]');
  if (form) $('.d-sub-slot', stage).appendChild(form);
  stage.scrollIntoView({ block: 'start' });
  animateResult(s, C, pct);
  if (pct >= 80 && !reduced) confetti();
}

function animateResult(s, C, pct) {
  const ring = $('.d-ring .fg', stage);
  const num = $('[data-count]', stage);
  if (reduced) { ring.style.strokeDashoffset = C * (1 - pct / 100); num.textContent = s; return; }
  requestAnimationFrame(() => { ring.style.strokeDashoffset = C * (1 - pct / 100); });
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / 900);
    num.textContent = Math.round(s * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  setTimeout(() => stage.querySelectorAll('.d-tbars i').forEach((bar) => bar.classList.add('in')), 300);
}

function confetti() {
  const canvas = $('.d-confetti', stage);
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;
  const ratio = devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  ctx.scale(ratio, ratio);
  const colors = ['#2f62e8', '#5fd497', '#e8b64e', '#e2557a', '#8db1ff', '#b48cf2'];
  const parts = Array.from({ length: 110 }, (_, i) => ({ x: w / 2, y: h * 0.25, vx: (Math.random() - 0.5) * 10, vy: -Math.random() * 9 - 3, c: colors[i % colors.length], s: 4 + Math.random() * 5, r: Math.random() * 6, life: 90 + Math.random() * 40 }));
  let frame = 0;
  const tick = () => {
    ctx.clearRect(0, 0, w, h);
    let alive = false;
    for (const p of parts) {
      if (--p.life <= 0) continue;
      alive = true;
      p.x += p.vx; p.y += p.vy; p.vy += 0.22; p.r += 0.1;
      ctx.globalAlpha = Math.min(1, p.life / 60);
      ctx.fillStyle = p.c;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.6); ctx.restore();
    }
    if (alive && ++frame < 180) requestAnimationFrame(tick);
    else ctx.clearRect(0, 0, w, h);
  };
  requestAnimationFrame(tick);
}

async function share() {
  const s = score();
  const grid = QS.map((q, i) => (state.answers[i] === q.answer ? '🟩' : '🟥')).join('');
  const text = LIVE
    ? `${EXAM_NAME} daily, ${new Date().toISOString().slice(0, 10)}: ${s}/${QS.length}\n${grid}\n${location.origin}/daily/${EXAM}/`
    : `CISM daily, day ${DAY}: ${s}/${QS.length}\n${grid}\n${location.origin}/daily/day-${DAY}.html`;
  const note = $('.d-share-note', stage);
  const card = cardLines({ exam: EXAM_NAME, kind: 'daily', right: s, total: QS.length, grid: QS.map((q, i) => state.answers[i] === q.answer), path: LIVE ? `/daily/${EXAM}/` : '/daily/' });
  try {
    if (await shareWithCard(text, card) === 'copied') { note.textContent = 'Text copied and picture saved. Paste the text and attach the picture.'; note.hidden = false; }
  } catch { /* cancelled */ }
}

/* ---------- events ---------- */
document.addEventListener('click', (event) => {
  const el = event.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (act === 'start') start();
  else if (act === 'pick') pick(el.dataset.letter);
  else if (act === 'next') next();
  else if (act === 'share') share();
  else if (act === 'again') { state.mode = 'intro'; start(); }
});
document.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey || state.mode !== 'ask') return;
  const key = event.key.toUpperCase();
  const i = LETTERS.indexOf(key) >= 0 ? LETTERS.indexOf(key) : ['1', '2', '3', '4'].indexOf(key);
  if (i >= 0 && state.picked == null) { event.preventDefault(); pick(LETTERS[i]); }
  else if (event.key === 'Enter' && state.picked != null && !event.target.closest?.('button,a')) { event.preventDefault(); next(); }
});

/* ---------- today's questions (/daily/<exam>/) ---------- */
async function getQuestion(id) {
  const res = await fetch(`${CONFIG.supabaseUrl}/rest/v1/rpc/get_question`, {
    method: 'POST',
    headers: { apikey: CONFIG.supabaseAnonKey, authorization: `Bearer ${CONFIG.supabaseAnonKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ p_exam: EXAM, p_id: id })
  });
  const text = await res.text();
  if (!res.ok) throw new Error(/rate_limited/.test(text) ? 'rate_limited' : `HTTP ${res.status}`);
  const q = JSON.parse(text);
  if (!q || !q.stem || !Array.isArray(q.options) || !Number.isInteger(q.answer)) return null;
  return { q: q.stem, choices: q.options, answer: LETTERS[q.answer], t: q.topic || EXAM_NAME, b: q.explanation, x: q.trap, m: q.hook, bankId: q.id, domain: Number(q.domain) || null };
}

async function loadToday() {
  const button = $('[data-act="start"]', hero);
  const label = $('[data-today]', hero);
  if (label) label.textContent = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'long' }).format(new Date());
  try {
    QS = (await Promise.all(dailyPick(data.order, DAY).map(getQuestion))).filter(Boolean);
    if (QS.length !== DAILY_COUNT) throw new Error('empty');
  } catch (error) {
    const note = $('[data-load-error]', hero);
    note.textContent = error.message === 'rate_limited'
      ? 'Too many questions from this connection today. Try again later.'
      : 'Today’s questions didn’t load. Check your connection and reload the page.';
    note.hidden = false;
    button.textContent = 'Not loaded';
    return;
  }
  button.disabled = false;
  resume();
  paintHero();
}

if (LIVE) loadToday();
else { resume(); paintHero(); }

// From the daily email: ?pick=B answers question 1 straight away.
const fromEmail = new URLSearchParams(location.search).get('pick');
if (!LIVE && fromEmail && LETTERS.includes(fromEmail.toUpperCase())) {
  state.mode = 'intro';
  start();
  pick(fromEmail.toUpperCase());
  history.replaceState(null, '', location.pathname);
}
