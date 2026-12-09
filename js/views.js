import { domainById, DOMAINS, EXAM, EXAMS, SEC_PER_QUESTION } from './domains.js';
import { clock, esc, humanTime, pctLabel } from './format.js';
import { columns, hbars, lineChart } from './charts.js';
import { currentQuestion, remainingMs, sessionScore } from './session.js';

const NAV = [
  ['home', 'Home'],
  ['practice', 'Practice'],
  ['dashboard', 'Stats'],
  ['banks', 'Banks'],
  ['account', 'Account']
];

function letter(index) {
  return 'ABCD'[index] || '?';
}

/* Domain colour for both themes: --c (bright, dark theme) and --cd (deep, light theme). */
function dstyle(domain) {
  return domain ? `--c:${domain.color};--cd:${domain.deep || domain.color}` : '--c:var(--muted);--cd:var(--muted)';
}

/* Black or white text, whichever reads better on a hex background. */
function textOn(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  return (l + 0.05) / 0.0566 >= 1.05 / (l + 0.05) ? '#111' : '#fff';
}

const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  practice: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  dashboard: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  banks: '<ellipse cx="12" cy="5.5" rx="8" ry="2.5"/><path d="M4 5.5v13c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5v-13M4 12c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5"/>',
  account: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'
};

function icon(id) {
  return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[id] || ''}</svg>`;
}

function themeSwitch() {
  const theme = typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  return `<div class="theme-switch" role="group" aria-label="Theme">
    <button type="button" data-theme-set="light" aria-pressed="${theme === 'light'}">Light</button>
    <button type="button" data-theme-set="dark" aria-pressed="${theme === 'dark'}">Dark</button>
  </div>`;
}

function timingSentence(timing) {
  if (timing.medianCorrectMs == null || timing.medianWrongMs == null) {
    return 'Answer a few correct and a few incorrect and this compares how long each takes.';
  }
  if (timing.medianWrongMs > timing.medianCorrectMs * 1.15) {
    return 'Incorrect answers are taking longer. Those topics are worth a slow second pass, then a drill.';
  }
  if (timing.medianCorrectMs > timing.medianWrongMs * 1.15) {
    return 'Incorrect answers are faster than correct ones. That usually means rushing or guessing.';
  }
  return 'Correct and incorrect answers are taking a similar amount of time.';
}

function readinessNote(domain) {
  if (!domain.available && !domain.n) return 'No questions yet. Import a private bank you have the rights to use.';
  if (!domain.n) return `${domain.available} question${domain.available === 1 ? '' : 's'} waiting.`;
  if (domain.estimate == null) return `${domain.n} of 5 attempts needed for an estimate.`;
  const confidence = { low: 'Low confidence', medium: 'Medium confidence', high: 'Higher confidence' }[domain.confidence] || 'Estimate';
  const coverage = domain.available ? `${domain.seen} of ${domain.available} seen` : 'no catalog coverage';
  return `${confidence} · ${coverage}`;
}

function paceShort(sec) {
  if (sec == null) return '—';
  if (sec >= 60) return `${(sec / 60).toFixed(1)} min/q`;
  return sec < 1 ? '<1s/q' : `${Math.round(sec)}s/q`;
}

/** Exam pace, e.g. "1.6 min". */
function pace() {
  return `${(SEC_PER_QUESTION / 60).toFixed(1)} min`;
}

const ORGS = ['ISACA', 'ISC2', 'CompTIA'];

function examPicker(locked) {
  const options = ORGS.map((org) => `<optgroup label="${org}">${EXAMS.filter((exam) => exam.org === org).map((exam) => `<option value="${exam.id}" ${exam.id === EXAM.id ? 'selected' : ''}>${exam.name}</option>`).join('')}</optgroup>`).join('');
  return `<label class="exam-pick"><span class="sr-only">Exam</span><select id="exam-select" ${locked ? 'disabled title="Finish or leave this session to switch exams"' : ''}>${options}</select></label>`;
}

function quietLink(href, title, meta = '') {
  return `<a class="row-link" href="${href}"><span>${title}</span>${meta ? `<span class="meta">${meta}</span>` : ''}</a>`;
}

export function shell({ route, body, user, authEnabled, syncing, notice, migration, dialog }) {
  const current = route === 'session' ? 'practice' : route;
  const who = user ? (user.email || 'Signed in') : (authEnabled ? 'Sign in' : 'This browser');
  const nav = NAV.map(([id, label]) => {
    const href = id === 'home' ? '#/' : `#/${id}`;
    const on = current === id ? ' aria-current="page"' : '';
    return `<a href="${href}"${on}>${icon(id)}<span>${label}</span></a>`;
  }).join('');
  return `
    <nav class="tabbar" aria-label="Main">
      <a class="brand side-brand" href="#/">SecurityCertPrep</a>
      <div class="tabbar-in">${nav}</div>
    </nav>
    <div class="app app--${esc(route)}">
      <header class="top">
        <a class="brand top-brand" href="#/"><span>Security<wbr>CertPrep</span></a>
        <div class="top-right">${examPicker(route === 'session')}${themeSwitch()}<a class="who" href="#/account">${esc(who)}${syncing ? ' · syncing' : ''}</a></div>
      </header>
      ${notice ? `<p class="toast" id="notice">${esc(notice)}</p>` : '<p class="toast" id="notice" hidden></p>'}
      ${migration ? `<div class="banner"><p>This browser has guest progress that is not in your account yet.</p><button class="btn small primary" type="button" data-act="migrate">Save it to my account</button><button class="btn small ghost" type="button" data-act="dismiss-migrate">Not now</button></div>` : ''}
      <main id="main">${body}</main>
      <footer class="foot">
        <p class="fineprint">Unofficial practice. Not affiliated with or endorsed by ${EXAM.org}. ${EXAM.mark} Readiness figures are study estimates, not a prediction of ${EXAM.scale}.</p>
        <p class="fineprint"><a href="${EXAM.id}/">${EXAM.name} exam guide and free questions</a> · <a href="privacy.html">Privacy</a> · <a href="mailto:hello@securitycertprep.com">hello@securitycertprep.com</a></p>
      </footer>
    </div>
    ${dialog ? dialogHtml(dialog) : ''}`;
}

function dialogHtml(dialog) {
  const buttons = (dialog.actions || []).map((action) =>
    `<button class="btn ${action.kind || 'ghost'}" type="button" data-act="dialog" data-choice="${esc(action.id)}">${esc(action.label)}</button>`
  ).join('');
  return `<div class="dialog-back"><div class="dialog" role="dialog" aria-modal="true">
    <h2>${esc(dialog.title)}</h2>
    <p>${esc(dialog.body)}</p>
    ${dialog.extra || ''}
    <div class="stack">${buttons}</div>
  </div></div>`;
}

/** Every certification, grouped by the body that awards it. */
export function viewChooseExam(current, first, counts) {
  const groups = ORGS.map((org) => `
    <section class="section">
      <h2>${org}</h2>
      <div class="exam-grid">${EXAMS.filter((exam) => exam.org === org).map((exam) => `
        <button class="exam-card" type="button" data-act="pick-exam" data-exam="${exam.id}" ${!first && exam.id === current ? 'aria-current="true"' : ''} ${counts && !counts[exam.id] ? 'disabled' : ''}>
          <b>${esc(exam.name)}${counts ? `<small>${counts[exam.id] ? `${counts[exam.id]} questions` : 'Coming soon'}</small>` : ''}</b>
          <span>${esc(exam.org === 'CompTIA' ? exam.outlineNote.replace(/,.*$/, '') : exam.title)}</span>
        </button>`).join('')}
      </div>
    </section>`).join('');
  return `
    <section class="home-head">
      <div>
        <h1>${first ? 'Free practice for security certifications.' : 'Choose a certification.'}</h1>
        <p class="lede">${EXAMS.length} exams from ISACA, ISC2 and CompTIA. Original questions, an explanation and the common trap on every answer, timed mocks and a stats dashboard. No sign-up needed.</p>
      </div>
    </section>
    ${groups}`;
}

export function viewHome(model) {
  const stats = model.stats;
  const last = stats.mocks[0];
  const kpis = [
    ['Study readiness', stats.readiness.overall == null ? '—' : String(stats.readiness.overall), stats.readiness.overall == null ? 'Needs 5 attempts in a domain' : 'Estimate, not an exam score'],
    ['Accuracy', pctLabel(stats.overall.accuracy), stats.overall.n ? `${stats.overall.correct} of ${stats.overall.n} correct` : 'No attempts yet'],
    ['Answered', String(stats.overall.n), `${stats.todayCount} today`],
    ['Streak', `${stats.streak.current} day${stats.streak.current === 1 ? '' : 's'}`, `Longest ${stats.streak.longest}`],
    ['Time per question', humanTime(stats.timing.medianMs), `Median · exam pace ${humanTime(SEC_PER_QUESTION * 1000)}`],
    ['Last mock', last ? `${last.correct}/${last.questionCount}` : '—', last ? `${pctLabel(last.accuracy)} · ${esc((last.finishedAt || '').slice(0, 10))}` : 'No mock yet']
  ].map(([label, value, sub]) => `<div class="kpi"><span class="kpi-label">${label}</span><b class="kpi-value">${value}</b><span class="kpi-sub">${sub}</span></div>`).join('');
  const mix = DOMAINS.map((domain) => `<span class="mix-seg" style="${dstyle(domain)};--t:${textOn(domain.color)};--td:${textOn(domain.deep || domain.color)};flex-basis:${domain.weight * 100}%"><span>${Math.round(domain.weight * 100)}%</span></span>`).join('');
  const mixLabel = DOMAINS.map((domain) => `${domain.short} ${Math.round(domain.weight * 100)}%`).join(', ');
  const cards = stats.byDomain.map((domain) => {
    const available = model.domainCounts[domain.id] || 0;
    const coverage = available ? Math.round(((domain.seen || 0) / available) * 100) : 0;
    return `<article class="domain-card" style="${dstyle(domain)}">
      <div class="dc-top">
        <span class="dc-num">Domain ${domain.id}</span>
        <span class="dc-weight">${Math.round(domain.weight * 100)}%<small>of the exam</small></span>
      </div>
      <h3>${esc(domain.name)}</h3>
      <dl class="dc-stats">
        <div><dt>Accuracy</dt><dd>${pctLabel(domain.accuracy)}</dd></div>
        <div><dt>Estimate</dt><dd>${domain.estimate == null ? '—' : domain.estimate}</dd></div>
        <div><dt>Attempts</dt><dd>${domain.n}</dd></div>
      </dl>
      <div class="dc-cover">
        <span class="meta">${available ? `${domain.seen || 0} of ${available} questions seen` : 'No questions yet — import a bank you have the rights to use'}</span>
        <span class="meter" aria-hidden="true"><i style="width:${coverage}%"></i></span>
      </div>
      <button class="btn small" type="button" data-act="start" data-mode="drill" data-domain="${domain.id}" ${available ? '' : 'disabled'}>Drill ${esc(domain.short)}</button>
    </article>`;
  }).join('');
  const topics = model.publicTopics.map((topic) => {
    const pct = topic.total ? Math.round((topic.seen / topic.total) * 100) : 0;
    return `<button class="topic-row" type="button" data-act="start" data-mode="drill" data-topic="${esc(topic.topic)}" data-domain="${topic.domain}" style="${dstyle(domainById(topic.domain))}">
      <span class="topic-name">${esc(topic.topic)}</span>
      <span class="meta">${topic.seen}/${topic.total} seen</span>
      <span class="meter" aria-hidden="true"><i style="width:${pct}%"></i></span>
    </button>`;
  }).join('');
  const builtIn = new Map();
  for (const topic of model.publicTopics) builtIn.set(topic.domain, (builtIn.get(topic.domain) || 0) + topic.total);
  const missing = DOMAINS.filter((domain) => !builtIn.get(domain.id)).map((domain) => domain.id);
  const bankLine = !model.publicCount
    ? `There are no built-in ${EXAM.name} questions yet. Import a bank you have the rights to use, and it stays private to you.`
    : `The built-in bank has ${model.publicCount} original questions${missing.length ? `. Domain${missing.length === 1 ? '' : 's'} ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} yours to add, privately, if you have the rights` : ''}.`;
  return `
    <section class="home-head">
      <div>
        <h1>Sit the question. Keep the reason.</h1>
        <p class="lede">${esc(EXAM.title)} practice: original questions, instant explanations, and a record of every attempt. ${bankLine}</p>
      </div>
      <div class="home-actions">
        <button class="btn primary" type="button" data-act="start" data-mode="practice">Start practice</button>
        <a class="btn" href="#/mock">Mock exam</a>
        <a class="btn ghost" href="#/exams">All certifications</a>
        <a class="btn" href="${EXAM.id === 'cism' ? 'daily/today.html' : '#/daily'}">Today’s 5</a>
      </div>
    </section>
    ${model.resume ? `<div class="banner"><p>You have an unfinished ${esc(model.resume)}.</p><button class="btn small primary" type="button" data-act="resume">Resume</button><button class="btn small ghost" type="button" data-act="discard">Discard</button></div>` : ''}
    ${model.questionCount ? '' : `<div class="banner"><p>No ${EXAM.name} questions to practise yet. Import a bank of original questions you have the rights to use.</p><a class="btn small primary" href="#/banks">Import a bank</a></div>`}
    <section class="kpis" aria-label="Key metrics">${kpis}</section>
    <section class="section">
      <div class="head-row"><h2>Exam domains</h2><span class="meta">Share of the ${EXAM.name} exam · ${esc(EXAM.outlineNote)}</span></div>
      <div class="mix" role="img" aria-label="Exam mix: ${mixLabel}">${mix}</div>
      <div class="domain-cards">${cards}</div>
    </section>
    <div class="section split-2">
      <section class="panel">
        <h2>Keep going</h2>
        <div class="menu">
          ${quietLink('#/review', 'Review missed', String(model.missed))}
          ${quietLink('#/srs', 'Spaced repetition', `${model.srsReady} ready`)}
          ${quietLink('#/daily', 'Daily set in the app', 'five from your banks')}
          ${quietLink('#/dashboard', 'Full stats', 'topics, time, mistakes')}
        </div>
        ${model.daily ? `<p class="meta">Published daily quiz: ${model.daily.streak} day streak · ${model.daily.points} pts · ${model.daily.completed} days logged here.</p>` : ''}
      </section>
      ${topics ? `<section class="panel">
        <div class="head-row"><h2>Built-in topics</h2><span class="meta">10-question drill</span></div>
        <div class="topic-list">${topics}</div>
      </section>` : ''}
    </div>`;
}

export function viewPractice(model) {
  const topics = model.topics.map((topic) => `
    <div class="list-row">
      <div class="list-main">
        <strong>${esc(topic.topic)}</strong>
        <span class="meta">${topic.n} · ${esc(domainById(topic.domain)?.short || 'Untagged')}</span>
      </div>
      <div class="row">
        <button class="btn small" type="button" data-act="start" data-mode="drill" data-topic="${esc(topic.topic)}">Drill 10</button>
        <button class="btn small ghost" type="button" data-act="start" data-mode="practice" data-topic="${esc(topic.topic)}">All</button>
      </div>
    </div>`).join('');
  return `
    <div class="split-2">
    <section>
      <h1>Practice</h1>
      <p class="lede">${model.questionCount} questions available${model.includePrivate ? ', including private banks' : ', public bank only'}.</p>
      <label class="check"><input type="checkbox" id="include-private" ${model.includePrivate ? 'checked' : ''}/> Include my private banks</label>
      <div class="stack">
        <button class="btn primary" type="button" data-act="start" data-mode="practice">Practice all <span class="btn-meta">untimed, instant feedback</span></button>
      </div>
      <div class="menu">
        ${quietLink('#/mock', 'Timed mock exam', `${pace()} a question`)}
        ${quietLink('#/review', 'Review missed', String(model.missed))}
        ${quietLink('#/srs', 'Spaced repetition', `${model.srsReady} ready`)}
        ${quietLink('#/daily', 'Daily set of 5')}
        ${quietLink('#/drill', 'Filter a drill by domain')}
      </div>
    </section>
    <section class="panel">
      <h2>By topic</h2>
      <div class="list">${topics || '<p class="meta">No topics yet.</p>'}</div>
    </section>
    </div>`;
}

export function viewMock(model) {
  const full = Math.min(EXAM.questions, model.questionCount);
  return `
    <section>
      <h1>Mock exam</h1>
      <p class="lede">The real ${EXAM.name} exam is ${EXAM.format}, about ${pace()} a question. ${esc(EXAM.mockNote)} Feedback waits until you submit. You can change an answer before Next. Unanswered questions are marked incorrect if you end or time out.</p>
      <label class="check"><input type="checkbox" id="include-private" ${model.includePrivate ? 'checked' : ''}/> Include my private banks (${model.questionCount} questions)</label>
      <div class="stack">
        <button class="btn primary" type="button" data-act="start-mock" data-preset="quick">Quick mock <span class="btn-meta">25 questions · ${clock(25 * SEC_PER_QUESTION * 1000)}</span></button>
        <button class="btn" type="button" data-act="start-mock" data-preset="full">Full mock <span class="btn-meta">${full} questions · ${clock(full * SEC_PER_QUESTION * 1000)}</span></button>
      </div>
      ${full < EXAM.questions ? `<p class="meta">The full set is shorter than ${EXAM.questions} because your banks have ${model.questionCount} questions. The clock still uses ${pace()} each.</p>` : ''}
    </section>`;
}

export function viewDrill(model) {
  const domains = ['<option value="">All domains</option>'].concat(DOMAINS.map((domain) =>
    `<option value="${domain.id}" ${String(model.drillDomain) === String(domain.id) ? 'selected' : ''}>${esc(domain.short)}</option>`
  )).join('');
  const topics = ['<option value="">All topics</option>'].concat(model.topics.map((topic) =>
    `<option value="${esc(topic.topic)}" ${model.drillTopic === topic.topic ? 'selected' : ''}>${esc(topic.topic)} (${topic.n})</option>`
  )).join('');
  return `
    <section>
      <h1>Ten questions, one slice.</h1>
      <p class="lede">Instant feedback, same as practice. ${model.pool} questions match this filter.</p>
      <div class="stack">
        <label class="field">Domain<select id="drill-domain">${domains}</select></label>
        <label class="field">Topic<select id="drill-topic">${topics}</select></label>
        <button class="btn primary" type="button" data-act="start-drill" ${model.pool ? '' : 'disabled'}>Start drill</button>
      </div>
    </section>`;
}

export function viewReview(model) {
  return `
    <section>
      <h1>Review what you got wrong.</h1>
      <p class="lede">${model.missed ? `${model.missed} questions whose latest attempt was incorrect.` : 'Nothing in the miss pile. That is either a clean start or a clean sheet.'}</p>
      <div class="stack">
        <button class="btn primary" type="button" data-act="start" data-mode="review" ${model.missed ? '' : 'disabled'}>Review missed</button>
      </div>
    </section>`;
}

export function viewSrs(model) {
  return `
    <section>
      <h1>Due cards, then a few new ones.</h1>
      <p class="lede">${model.due} due for review. This session also introduces up to 10 new cards (${model.ready} in the queue). Misses in other modes are scheduled too. After you check an answer, rate it Again, Good, or Easy.</p>
      <div class="stack">
        <button class="btn primary" type="button" data-act="start" data-mode="srs" ${model.ready ? '' : 'disabled'}>Start session</button>
      </div>
    </section>`;
}

export function viewDaily(model) {
  const published = EXAM.id === 'cism';
  return `
    <section>
      <h1>Five for today.</h1>
      ${published ? '<p class="lede">The published quiz lives at the same address every morning: <a href="daily/today.html">daily/today.html</a>, which opens <code>daily/day-N.html</code>. Answers there are stored with your other attempts.</p>' : ''}
      <p class="lede">This in-app set is a stable five from your ${esc(EXAM.name)} banks for ${esc(model.today)}. Retaking it records another attempt.</p>
      <div class="stack">
        <button class="btn primary" type="button" data-act="start" data-mode="daily">Start the in-app five</button>
        ${published ? '<a class="btn" href="daily/today.html">Open today’s published page</a>' : ''}
      </div>
    </section>`;
}

export function viewSession(session, now) {
  if (session.phase === 'summary') return viewSummary(session);
  const question = currentQuestion(session);
  const locked = session.phase === 'feedback';
  const ok = locked && session.selected === question.answer;
  const domain = domainById(question.domain);
  const options = question.options.map((option, index) => {
    let cls = 'opt';
    let tag = '';
    if (!locked && session.selected === index) cls += ' selected';
    if (locked && index === question.answer) {
      cls += ' right';
      tag = `<span class="opt-tag">✓ ${index === session.selected ? 'Your answer, best' : 'Best answer'}</span>`;
    } else if (locked && index === session.selected) {
      cls += ' wrong';
      tag = '<span class="opt-tag">✗ Your answer</span>';
    } else if (locked) {
      cls += ' other';
    }
    return `<button class="${cls}" type="button" data-act="pick" data-i="${index}" ${locked ? 'disabled' : `aria-pressed="${session.selected === index}"`}>
      <span class="letter">${letter(index)}</span><span class="opt-text">${tag}${esc(option)}</span></button>`;
  }).join('');
  const rationales = (question.rationales || []).map((text, index) =>
    text ? `<li><strong>${letter(index)}.</strong> ${esc(text)}</li>` : ''
  ).join('');
  const left = remainingMs(session, now);
  const last = session.index === session.questions.length - 1;
  const actions = session.mode === 'mock'
    ? `<button class="btn primary" type="button" data-act="mock-next" ${session.selected == null ? 'disabled' : ''}>${last ? 'Submit exam' : 'Next question'}</button>
       <button class="btn ghost" type="button" data-act="end-mock">End exam now</button>`
    : (locked
      ? (session.mode === 'srs'
        ? `<div class="rate" role="group" aria-label="How well did you know it?">
            <button class="btn" type="button" data-act="rate" data-grade="again">Again</button>
            <button class="btn primary" type="button" data-act="rate" data-grade="good">Good</button>
            <button class="btn" type="button" data-act="rate" data-grade="easy">Easy</button>
          </div>`
        : `<button class="btn primary" type="button" data-act="next">${last ? 'See results' : 'Next question'}</button>`)
      : `<button class="btn primary" type="button" data-act="check" ${session.selected == null ? 'disabled' : ''}>Check answer</button>`);
  return `
    <div class="progress">
      <div class="progress-text">
        <span class="meta">${esc(session.label)}</span>
        <strong>Question ${session.index + 1} of ${session.questions.length}</strong>
      </div>
      ${left == null ? '' : `<div class="clock" id="clock" role="timer" aria-label="Time left">${clock(left)}</div>`}
    </div>
    <div class="session${locked ? ' is-locked' : ''}">
    <div class="q-main">
    <article class="paper${locked ? ' pinned' : ''}">
      <p class="paper-meta"><span class="dot" style="${dstyle(domain)}" aria-hidden="true"></span>${domain ? esc(domain.short) : 'Untagged'}${question.topic ? ` · ${esc(question.topic)}` : ''}${question.style ? ` · ${esc(question.style)}` : ''}</p>
      <div class="stem">${esc(question.stem)}</div>
    </article>
    <div class="opts${locked ? ' locked' : ''}">${options}</div>
    </div>
    <div class="q-side">
    ${session.selections.length > 1 && !locked ? '<p class="meta">Answer changed. The first choice and the one you submit are both recorded.</p>' : ''}
    ${!locked && session.mode !== 'mock' ? '<p class="meta q-hint">Pick the best answer, then check it.</p>' : ''}
    ${locked ? `<section class="feedback" aria-live="polite">
      <p class="verdict ${ok ? 'ok' : 'no'}"><span aria-hidden="true">${ok ? '✓' : '✗'}</span> ${ok ? 'That’s the best call.' : `Not this one. The best answer is ${letter(question.answer)}.`}</p>
      <p class="explain">${esc(question.explanation)}</p>
      ${question.hook || question.trap ? `<div class="notes">
        ${question.hook ? `<div class="hook"><span>Memory hook</span>${esc(question.hook)}</div>` : ''}
        ${question.trap ? `<div class="trap"><span>Trap</span>${esc(question.trap)}</div>` : ''}
      </div>` : ''}
      ${rationales ? `<details class="why"><summary>Why each option</summary><ul class="rationales">${rationales}</ul></details>` : ''}
    </section>` : ''}
    <div class="actions">${actions}</div>
    </div>
    </div>`;
}

function viewSummary(session) {
  const score = sessionScore(session);
  const used = session.finishedAt && session.startedAt ? session.finishedAt - session.startedAt : 0;
  const perQ = score.total ? (used / 1000) / score.total : null;
  const within = perQ != null && perQ <= SEC_PER_QUESTION + 0.05;
  const review = session.questions.map((question, index) => {
    const attempt = session.log[index];
    const correct = Boolean(attempt?.correct);
    const skipped = Boolean(attempt?.skipped);
    const status = skipped ? 'Unanswered' : (correct ? '✓ Correct' : '✗ Not this one');
    return `<details class="miss" ${correct ? '' : 'open'}>
      <summary><span>Q${index + 1} · ${esc(question.topic || 'Question')}</span><span class="${correct ? 'good' : 'bad'}">${status}</span></summary>
      <p class="miss-stem">${esc(question.stem)}</p>
      <p><strong>Best answer:</strong> ${letter(question.answer)}. ${esc(question.options[question.answer])}</p>
      ${attempt?.choiceText ? `<p><strong>You chose:</strong> ${esc(attempt.choiceText)}</p>` : ''}
      <p class="explain">${esc(question.explanation)}</p>
      ${question.hook || question.trap ? `<div class="notes">
        ${question.hook ? `<div class="hook"><span>Memory hook</span>${esc(question.hook)}</div>` : ''}
        ${question.trap ? `<div class="trap"><span>Trap</span>${esc(question.trap)}</div>` : ''}
      </div>` : ''}
    </details>`;
  }).join('');
  return `
    <section>
      <p class="meta">${esc(session.label)}</p>
      <h1>Results</h1>
      <div class="score">${score.correct}/${score.total}</div>
      <p>${pctLabel(score.accuracy)} · ${score.skipped ? `${score.skipped} unanswered, counted incorrect` : 'every question answered'}</p>
      ${session.mode === 'mock' ? `<p class="meta">Time ${clock(used)} of ${clock(session.allottedMs || 0)}. Pace ${paceShort(perQ)} — ${within ? 'within' : 'slower than'} the ${pace()} exam pace.</p>` : ''}
      <div class="stack">
        <a class="btn primary" href="#/dashboard">See this on the dashboard</a>
        <a class="btn ghost" href="#/practice">Practice something else</a>
      </div>
    </section>
    <section class="section"><h2>Review</h2><div class="list">${review}</div></section>`;
}

export function viewDashboard(model) {
  const stats = model.stats;
  const domains = stats.byDomain.map((domain) => `
    <article class="dcard" style="${dstyle(domain)}">
      <p class="dcard-head"><span class="dot" aria-hidden="true"></span>${esc(domain.short)}<span class="meta">${Math.round(domain.weight * 100)}%</span></p>
      <div class="estimate${domain.estimate == null ? ' none' : ''}">${domain.estimate == null ? 'Not enough yet' : domain.estimate}</div>
      <p class="meta">${readinessNote(domain)}</p>
      <dl class="dcard-stats">
        <div><dt>Accuracy</dt><dd>${pctLabel(domain.accuracy)}</dd></div>
        <div><dt>Attempts</dt><dd>${domain.n}</dd></div>
      </dl>
    </article>`).join('');
  const topicRows = stats.byTopic.slice(0, 12).map((topic) => ({
    label: topic.topic,
    value: topic.accuracy == null ? 0 : Math.round(topic.accuracy * 100),
    display: `${topic.n ? pctLabel(topic.accuracy) : '—'} · ${topic.n}`,
    color: domainById(topic.domain)?.color,
    deep: domainById(topic.domain)?.deep
  }));
  const dayBars = stats.days.map((day) => ({
    label: new Date(`${day.date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
    title: day.date,
    value: day.n
  }));
  const trend = stats.days.map((day) => ({
    label: day.date,
    tick: new Date(`${day.date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
    value: day.n ? day.accuracy : null
  }));
  const trendChart = lineChart(trend);
  const areaList = (rows) => rows.map((topic) =>
    `<div class="statline"><span>${esc(topic.topic)}</span><strong>${pctLabel(topic.accuracy)} <span class="meta">· ${topic.n}</span></strong></div>`
  ).join('');
  const strong = areaList(stats.areas.strong);
  const weak = areaList(stats.areas.weak);
  const misses = stats.mistakes.repeatedMisses.map((miss) => `
    <li class="miss-row">
      <div class="miss-top"><strong>${esc(miss.topic || 'Question')}</strong><span class="count">${miss.count}×</span></div>
      ${miss.trap ? `<p class="clamp" title="${esc(miss.trap)}"><span class="meta">Trap:</span> ${esc(miss.trap)}</p>` : (miss.stem ? `<p class="clamp" title="${esc(miss.stem)}">${esc(miss.stem)}</p>` : '')}
    </li>`).join('');
  const distractors = stats.mistakes.distractors.map((row) =>
    `<div class="statline"><span class="clamp" title="${esc(row.text)}">${esc(row.text)}</span><strong>${row.count}×</strong></div>`
  ).join('');
  const mocks = stats.mocks.map((mock) => `
    <tr>
      <td>${esc(mock.label || 'Mock')}<span class="meta">${esc((mock.finishedAt || '').slice(0, 10))}</span></td>
      <td class="num">${mock.correct}/${mock.questionCount}<span class="meta">${pctLabel(mock.accuracy)}</span></td>
      <td class="num ${mock.paceSec == null ? '' : (mock.withinPace ? 'good' : 'bad')}">${paceShort(mock.paceSec)}<span class="meta">${mock.paceSec == null ? '' : (mock.withinPace ? `within ${pace()}` : `over ${pace()}`)}</span></td>
    </tr>`).join('');
  const slow = stats.slowestTopics.map((topic) =>
    `<div class="statline"><span>${esc(topic.topic)}</span><strong>${humanTime(topic.medianMs)}</strong></div>`
  ).join('');
  const t = stats.timing;
  const timeMax = Math.max(SEC_PER_QUESTION * 1000, t.medianCorrectMs || 0, t.medianWrongMs || 0);
  const timeBar = (ms) => ms == null ? 0 : Math.round((ms / timeMax) * 100);
  return `
    <div class="dash">
    <section class="panel span2 readiness">
      <div class="ready-main">
        <p class="meta">${esc(stats.readiness.label)}</p>
        <h1>${stats.readiness.overall == null ? 'Not enough yet' : stats.readiness.overall}</h1>
        <p class="caption">Study estimate, not an exam score. ${esc(EXAM.scoreLine)}</p>
        <p class="meta">Weighted by the exam outline over the ${stats.readiness.domainsPracticed} of 4 domains with an estimate. Five attempts in a domain unlock its estimate.</p>
      </div>
      <div class="dgrid">${domains}</div>
    </section>
    <section class="panel">
      <h2>Time per question</h2>
      <div class="statline"><span>Accuracy</span><strong>${pctLabel(stats.overall.accuracy)} <span class="meta">· ${stats.overall.correct} of ${stats.overall.n}</span></strong></div>
      <div class="statline"><span>Median · average</span><strong>${humanTime(t.medianMs)} · ${humanTime(t.avgMs)}</strong></div>
      <ul class="bars timebars">
        <li class="bar-row" style="--c:var(--good);--cd:var(--good)"><span class="bar-label">✓ When correct</span><span class="bar-value">${humanTime(t.medianCorrectMs)}</span><span class="bar-track" aria-hidden="true"><i style="width:${timeBar(t.medianCorrectMs)}%"></i><b style="left:${timeBar(SEC_PER_QUESTION * 1000)}%"></b></span></li>
        <li class="bar-row" style="--c:var(--bad);--cd:var(--bad)"><span class="bar-label">✗ When wrong</span><span class="bar-value">${humanTime(t.medianWrongMs)}</span><span class="bar-track" aria-hidden="true"><i style="width:${timeBar(t.medianWrongMs)}%"></i><b style="left:${timeBar(SEC_PER_QUESTION * 1000)}%"></b></span></li>
      </ul>
      <p class="meta">${timingSentence(t)} The tick is the exam pace, ${pace()} (${Math.round(SEC_PER_QUESTION)}s).</p>
    </section>
    <section class="panel">
      <div class="head-row"><h2>Questions per day</h2><span class="meta">Last 14 days</span></div>
      ${columns(dayBars)}
      <p class="meta">Streak ${stats.streak.current} · longest ${stats.streak.longest}</p>
      ${trendChart ? `<h3>Accuracy by day</h3>${trendChart}` : ''}
    </section>
    <section class="panel">
      <div class="head-row"><h2>Accuracy by topic</h2><span class="meta">Worst first</span></div>
      ${topicRows.length ? hbars(topicRows, { max: 100 }) : '<p class="meta">Topics appear after the first attempt.</p>'}
    </section>
    ${strong || weak || slow ? `<section class="panel">
      ${weak ? `<h2>Weaker</h2>${weak}` : ''}
      ${strong ? `<h2>Stronger</h2>${strong}` : ''}
      ${slow ? `<h2>Slowest topics</h2>${slow}` : ''}
    </section>` : ''}
    <section class="panel">
      <h2>Mistake patterns</h2>
      <p class="meta">${stats.mistakes.changed} answer${stats.mistakes.changed === 1 ? '' : 's'} changed before submit${stats.mistakes.changed ? `, ${pctLabel(stats.mistakes.changedAccuracy)} of those correct` : ''}.</p>
      ${misses ? `<ul class="misses">${misses}</ul>` : '<p class="meta">Repeated misses show up here, with the trap you keep meeting.</p>'}
      ${distractors ? `<h3>Wrong choices you pick most</h3>${distractors}` : ''}
    </section>
    <section class="panel">
      <h2>Mock exam history</h2>
      ${mocks ? `<table class="mocks"><thead><tr><th>Mock</th><th class="num">Score</th><th class="num">Pace</th></tr></thead><tbody>${mocks}</tbody></table>` : '<p class="meta">No finished mocks yet. A quick mock is 25 questions and 40 minutes.</p>'}
    </section>
    </div>`;
}

export function viewBanks(model) {
  const banks = model.banks.map((bank) => `
    <div class="list-row">
      <div class="list-main">
        <strong>${esc(bank.name)}</strong>
        <span class="meta">${bank.questions.length} private questions · ${esc((bank.createdAt || '').slice(0, 10))}</span>
      </div>
      <div class="row">
        <button class="btn small" type="button" data-act="practice-bank" data-bank="${esc(bank.id)}">Practice</button>
        <button class="btn small ghost danger" type="button" data-act="delete-bank" data-bank="${esc(bank.id)}">Delete</button>
      </div>
    </div>`).join('');
  const errors = model.importErrors.slice(0, 8).map((error) => `<li>${esc(error)}</li>`).join('');
  return `
    <div class="split-2">
    <section>
      <h1>Bring your own.</h1>
      <aside class="rights" role="note">
        <strong><span aria-hidden="true">⚠</span> Only import questions you have the right to use.</strong>
        <p>Imported banks stay on this browser, or in your account if you are signed in. This app never publishes or shares them. Do not import ${esc(EXAM.avoid)}.</p>
      </aside>
      <div class="stack">
        <label class="field">Bank name (optional)<input id="bank-name" type="text" maxlength="80" placeholder="My notes"/></label>
        <label class="field">CSV or JSON file<input class="file" id="bank-file" data-act="import-bank" type="file" accept=".csv,.json,text/csv,application/json"/></label>
        <div class="row">
          <a class="btn small ghost" href="data/sample-bank.csv" download>Sample CSV</a>
          <a class="btn small ghost" href="data/sample-bank.json" download>Sample JSON</a>
        </div>
      </div>
      ${errors ? `<ul class="errors">${errors}</ul>` : ''}
      <details class="why">
        <summary>File format</summary>
        <p class="meta">CSV columns: stem, option_a, option_b, option_c, option_d, answer, and optionally explanation, rationale_a–d, domain (1–4 or a name), tags (split on |), topic, source, trap, hook, id. answer is A–D, 1–4, or the exact option text.</p>
        <p class="meta">JSON is a questions array, or { "name", "questions": [...] }. Each question needs stem, options (four strings, or A–D), and answer. JSON numbers are 0–3. Letters A–D work in both formats.</p>
      </details>
    </section>
    <div>
    <section class="panel">
      <h2>Public bank</h2>
      <p class="meta">${model.publicCount ? `${model.publicCount} original ${EXAM.name} questions ship with the app. None are taken from ${EXAM.org} materials.` : `No built-in ${EXAM.name} questions yet.`}</p>
    </section>
    <section class="panel">
      <h2>Private banks</h2>
      <div class="list">${banks || '<p class="meta">None yet. The sample file is a safe thing to try — it is original template text, not exam content.</p>'}</div>
    </section>
    <section class="panel">
      <h2>Your data</h2>
      <p class="meta">Export is attempts, mock history, spaced-repetition state, and private banks. It does not include the public bank.</p>
      <div class="stack">
        <button class="btn" type="button" data-act="export">Download my data</button>
        <label class="field">Restore a data export<input class="file" id="restore-file" data-act="restore" type="file" accept=".json,application/json"/></label>
      </div>
    </section>
    </div>
    </div>`;
}

const PROVIDERS = [
  ['google', 'Continue with Google', '<path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z"/>'],
  ['azure', 'Continue with Microsoft', '<path fill="#F25022" d="M1 1h10.5v10.5H1z"/><path fill="#7FBA00" d="M12.5 1H23v10.5H12.5z"/><path fill="#00A4EF" d="M1 12.5h10.5V23H1z"/><path fill="#FFB900" d="M12.5 12.5H23V23H12.5z"/>'],
  ['github', 'Continue with GitHub', '<path fill="currentColor" d="M12 .5a11.5 11.5 0 0 0-3.6 22.4c.6.1.8-.3.8-.6v-2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.7 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.4 11.4 0 0 1 6 0C17.3 4 18.3 4.3 18.3 4.3c.6 1.7.2 2.9.1 3.2.8.8 1.2 1.8 1.2 3.1 0 4.4-2.7 5.4-5.3 5.7.4.4.8 1.1.8 2.2v3.2c0 .3.2.7.8.6A11.5 11.5 0 0 0 12 .5z"/>']
];

function providerButtons(enabled, on) {
  return PROVIDERS.filter(([id]) => !on || on.includes(id)).map(([id, label, svg]) => `<button class="btn sso" type="button" data-act="oauth" data-provider="${id}" ${enabled ? '' : 'disabled'}><svg viewBox="0 0 24 24" aria-hidden="true">${svg}</svg>${label}</button>`).join('');
}

function emailForm(mode, enabled) {
  const off = enabled ? '' : 'disabled';
  if (mode === 'reset') {
    return `<form class="stack" data-act="reset">
      <label class="field">Email<input type="email" name="email" required autocomplete="email" ${off}/></label>
      <button class="btn primary" type="submit" ${off}>Send a reset link</button>
      <button class="btn ghost" type="button" data-act="auth-mode" data-mode="signin">Back to sign in</button>
    </form>`;
  }
  if (mode === 'magic') {
    return `<form class="stack" data-act="magic">
      <label class="field">Email<input type="email" name="email" required autocomplete="email" ${off}/></label>
      <button class="btn primary" type="submit" ${off}>Email me a sign-in link</button>
      <button class="btn ghost" type="button" data-act="auth-mode" data-mode="signin">Use a password instead</button>
    </form>`;
  }
  const signup = mode === 'signup';
  return `<form class="stack" data-act="${signup ? 'signup' : 'signin'}">
      <label class="field">Email<input type="email" name="email" required autocomplete="email" ${off}/></label>
      <label class="field">Password<input type="password" name="password" required minlength="8" autocomplete="${signup ? 'new-password' : 'current-password'}" ${off}/></label>
      <button class="btn primary" type="submit" ${off}>${signup ? 'Create account' : 'Sign in'}</button>
      <p class="auth-links">
        ${signup ? '<button class="linkish" type="button" data-act="auth-mode" data-mode="signin">I already have an account</button>'
          : '<button class="linkish" type="button" data-act="auth-mode" data-mode="signup">Create an account</button> · <button class="linkish" type="button" data-act="auth-mode" data-mode="reset">Forgot password?</button>'}
        · <button class="linkish" type="button" data-act="auth-mode" data-mode="magic">Email me a link</button>
      </p>
    </form>`;
}

export function viewAccount(model) {
  if (!model.authEnabled) {
    return `
      <section class="auth">
        <h1>Your progress is saved in this browser.</h1>
        <p class="lede">Accounts are opening soon, so you can keep progress across devices with Google, Microsoft, GitHub or an email and password. Until then everything you do here stays on this device, and it will move into your account when you sign up.</p>
        <div class="auth-box" aria-disabled="true">
          <div class="stack">${providerButtons(false)}</div>
          <p class="auth-or"><span>or</span></p>
          ${emailForm('signin', false)}
        </div>
        <div class="stack">
          <button class="btn ghost danger" type="button" data-act="clear-guest">Erase this browser’s data</button>
        </div>
      </section>`;
  }
  if (model.user && model.recovery) {
    return `
      <section class="auth">
        <h1>Set a new password.</h1>
        ${model.accountMessage ? `<p class="toast">${esc(model.accountMessage)}</p>` : ''}
        <form class="stack auth-box" data-act="new-password">
          <label class="field">New password<input type="password" name="password" required minlength="8" autocomplete="new-password"/></label>
          <button class="btn primary" type="submit">Save password</button>
        </form>
      </section>`;
  }
  if (!model.user) {
    const mode = model.authMode || 'signin';
    return `
      <section class="auth">
        <h1>${mode === 'signup' ? 'Create a free account.' : 'Sign in to keep your progress.'}</h1>
        <p class="lede">Save progress across devices. Practice you did as a guest moves into your account after you sign in.</p>
        ${model.accountMessage ? `<p class="toast">${esc(model.accountMessage)}</p>` : ''}
        <div class="auth-box">
          ${PROVIDERS.some(([id]) => model.providers?.includes(id)) ? `<div class="stack">${providerButtons(true, model.providers)}</div>
          <p class="auth-or"><span>or</span></p>` : ''}
          ${emailForm(mode, true)}
        </div>
      </section>`;
  }
  return `
    <section>
      <p class="meta">Signed in</p>
      <h1>${esc(model.user.email || 'Account')}</h1>
      <p class="lede">Attempts and private banks sync to your Supabase project. This browser also keeps a copy so a blip doesn’t eat a session.</p>
      ${model.accountMessage ? `<p class="toast">${esc(model.accountMessage)}</p>` : ''}
      ${model.migration ? `<div class="panel">
        <p>Guest data on this browser is not all in the account yet (${model.migration.attempts.length} attempts, ${model.migration.banks.length} banks).</p>
        <label class="check"><input id="clear-guest" type="checkbox" checked/> Remove the browser-only copy after saving</label>
        <button class="btn primary" type="button" data-act="migrate">Save guest data to this account</button>
      </div>` : ''}
      <div class="stack">
        <button class="btn" type="button" data-act="sign-out">Sign out</button>
        <button class="btn ghost danger" type="button" data-act="delete-cloud">Delete my cloud data</button>
      </div>
    </section>`;
}
