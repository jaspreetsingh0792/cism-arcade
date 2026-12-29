import { MIN_ANSWERS } from './analytics.js';
import { CURRENCIES } from './premium.js';
import { mockAvailability, QUICK_MOCK, reviewShare } from './queue.js';
import { DAILY_COUNT } from './daily-pick.js';
import { domainById, DOMAINS, EXAM, examById, EXAMS, SEC_PER_QUESTION } from './domains.js';
import { clock, esc, examCountdown, humanTime, pctLabel } from './format.js';
import { columns, hbars, lineChart } from './charts.js';
import { cohortsPanel } from './cohorts.js';
import { progressSection } from './progress-panel.js';
import { studySections } from './study-areas.js';
import { currentQuestion, remainingMs, sessionScore } from './session.js';
import { SCENE_EXAMS } from './scene-exams.js';
import { FULLSCREEN, lessonFor, lessonsForMisses, lessonsForScores, lessonsOf } from './lessons.js';

function lessonList(lessons, open, source, title, intro) {
  if (!lessons.length) return '';
  return `<section class="panel span2 lesson-list">
    <h2>${title}</h2>
    <p class="meta">${intro}${open ? '' : ` Lessons come with the exam pass. <a href="#/pass" data-track="pass-discovery" data-source="${source}" data-exam="${EXAM.id}">See the ${esc(EXAM.name)} exam pass</a>`}</p>
    <ul>${lessons.map((lesson) => `<li><a class="lesson-link" href="${lesson.href}">${esc(lesson.title)}</a><span class="meta">${lesson.misses ? `${lesson.misses} missed · ` : ''}${lesson.minutes} min read</span></li>`).join('')}</ul>
  </section>`;
}

export function sceneGate(status) {
  if (status === 'hidden') return '';
  if (status === 'loading') {
    return '<p>Try the free sample scene.</p><a class="btn" href="#/scenes">Play the sample scene</a><p class="meta" role="status">Checking your exam pass…</p>';
  }
  if (status === 'error') {
    return '<p>Try the free sample scene.</p><a class="btn" href="#/scenes">Play the sample scene</a><p class="meta">Couldn’t check your exam pass.</p><button class="btn" data-act="retry-pass">Try again</button>';
  }
  if (status === 'guest' || status === 'none') {
    return `<p>Try one free sample scene. The full set requires an active ${esc(EXAM.name)} exam pass.</p>
      <a class="btn" href="#/scenes">Play the sample scene</a>
      <a class="btn locked" href="#/pass" data-track="paywall-click" data-feature="scenes" data-exam="${EXAM.id}">See the exam pass</a>`;
  }
  return '<a class="btn" href="#/scenes">Play a scene</a>';
}

export function sceneRoute(path) {
  if (path === 'scenes') return '';
  if (!path.startsWith('scenes/')) return null;
  return /^scenes\/[a-z0-9]+-s-\d{3}$/.test(path) ? path.slice(7) : 'invalid';
}

export function matchingScene(rows, question, hasPass = true) {
  return rows.find(s => (hasPass || s.free === true) && s.domain === question.domain && s.topic === question.topic);
}

const NAV = [
  ['home', 'Home'],
  ['practice', 'Practice'],
  ['dashboard', 'Stats'],
  ['pass', 'Exam pass', 'Pass'],
  ['banks', 'Banks'],
  ['account', 'Account'],
  ['feedback', 'Feedback']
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
  pass: '<path d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a3 3 0 0 0 0 6v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a3 3 0 0 0 0-6z"/><path d="m12 8.5 1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z"/>',
  banks: '<ellipse cx="12" cy="5.5" rx="8" ry="2.5"/><path d="M4 5.5v13c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5v-13M4 12c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5"/>',
  account: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  feedback: '<path d="M4 5h16v11H9l-5 4z"/>'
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
  if (domain.estimate == null) return `${domain.seen} of ${MIN_ANSWERS} different questions answered.`;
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

export function shell({ route, body, user, authEnabled, syncing, notice, migration, dialog, landing }) {
  const current = route === 'scenes' || route === 'lessons' || route === 'session' || route === 'exam' || route === 'mock' ? 'practice' : (NAV.some(([id]) => id === route) ? route : 'home');
  const who = user ? (user.email || 'Signed in') : (authEnabled ? 'Sign in' : 'This browser');
  const nav = NAV.map(([id, label, short]) => {
    const href = `#/${id}`;
    const on = current === id ? ' aria-current="page"' : '';
    // A shorter label on narrow screens; the accessible name stays the full label.
    const text = short
      ? `<span class="nav-long">${label}</span><span class="nav-short" aria-hidden="true">${short}</span>`
      : `<span>${label}</span>`;
    const track = id === 'pass' ? ` data-track="pass-discovery" data-source="menu" data-exam="${EXAM.id}"` : '';
    return `<a href="${href}"${on}${short ? ` aria-label="${label}"` : ''}${track}>${icon(id)}${text}</a>`;
  }).join('');
  return `
    <nav class="tabbar" aria-label="Main">
      <a class="brand side-brand" href="#/home">SecurityCertPrep</a>
      <div class="tabbar-in">${nav}</div>
    </nav>
    <div class="app app--${esc(route)}${landing ? ' app--landing' : ''}">
      <header class="top">
        <a class="brand top-brand" href="#/home"><span>Security<wbr>CertPrep</span></a>
        <div class="top-right">${landing === 'first' ? '' : examPicker(route === 'session')}${themeSwitch()}<a class="who" href="#/account">${esc(who)}${syncing ? ' · syncing' : ''}</a></div>
      </header>
      ${notice ? `<p class="toast" id="notice">${esc(notice)}</p>` : '<p class="toast" id="notice" hidden></p>'}
      ${migration ? `<div class="banner"><p>This browser has guest progress that is not in your account yet.</p><button class="btn small primary" type="button" data-act="migrate">Save it to my account</button><button class="btn small ghost" type="button" data-act="dismiss-migrate">Not now</button></div>` : ''}
      <main id="main">${body}</main>
      <footer class="foot">
        ${landing
          ? `<p class="fineprint">Unofficial practice with original questions. Not affiliated with or endorsed by ISACA, ISC2 or CompTIA. CISM, CISA, CISSP, Security+ and the other certification names are trademarks of their respective owners. Readiness figures are study estimates, not a prediction of any exam score.</p>
        <p class="fineprint">Exam guides: <a href="cism/">CISM</a> · <a href="cisa/">CISA</a> · <a href="cissp/">CISSP</a> · <a href="secplus/">Security+</a> · <a href="#/feedback">Feedback</a> · <a href="privacy.html">Privacy</a> · <a href="mailto:hello@securitycertprep.com">hello@securitycertprep.com</a></p>`
          : `<p class="fineprint">Unofficial practice. Not affiliated with or endorsed by ${EXAM.org}. ${EXAM.mark} Readiness figures are study estimates, not a prediction of ${EXAM.scale}.</p>
        <p class="fineprint"><a href="${EXAM.id}/">${EXAM.name} exam guide and free questions</a> · <a href="#/feedback">Feedback</a> · <a href="privacy.html">Privacy</a> · <a href="mailto:hello@securitycertprep.com">hello@securitycertprep.com</a></p>`}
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

/* Landing-page artwork: original line icons and a sample question (not from any exam). */
const FEATURE_ICONS = {
  trap: '<path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6z"/><path d="M12 8v5"/><circle cx="12" cy="16.2" r=".6"/>',
  mock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>',
  stats: '<path d="M4 20V11M10 20V5M16 20v-6M22 20H2"/>',
  srs: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v4.5h-4.5"/>'
};

function featureIcon(id) {
  return `<svg class="f-ico" viewBox="0 0 24 24" aria-hidden="true">${FEATURE_ICONS[id]}</svg>`;
}

const SAMPLE = {
  q: 'A new privacy regulation changes how customer data must be stored. What should the information security manager do FIRST?',
  options: [
    'Encrypt every customer database immediately',
    'Assess the gap between current controls and the regulation',
    'Ask the board to approve a new security budget',
    'Rewrite the information security policy'
  ],
  answer: 1,
  trap: 'Encrypting sounds decisive, which is why people pick it. But you cannot choose controls before you know the gap. FIRST questions reward assessment before action.',
  heading: 'A manager-level question, the way the exam asks it',
  right: 'Correct. Assess first, then choose controls.',
  wrong: 'Not quite. The best answer is B: assess the gap first.'
};

function heroArt() {
  return `<div class="hero-art" aria-hidden="true">
    <svg class="hero-grid" viewBox="0 0 600 520" preserveAspectRatio="xMidYMid slice">
      <defs>
        <pattern id="g" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0v40" fill="none" stroke="currentColor" stroke-width="1"/></pattern>
        <radialGradient id="fade" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
        <mask id="m"><rect width="600" height="520" fill="url(#fade)"/></mask>
      </defs>
      <rect width="600" height="520" fill="url(#g)" mask="url(#m)"/>
      <path class="hero-shield" d="M300 70 190 112v86c0 70 47 124 110 140 63-16 110-70 110-140v-86z"/>
    </svg>
    <div class="mock-q">
      <div class="mock-q-head"><span class="pill">Domain 3 · Program</span><span class="mock-timer">01:24</span></div>
      <p class="mock-q-text">Which control BEST reduces the risk of a former employee keeping access?</p>
      <ol class="mock-opts">
        <li>Quarterly access reviews</li>
        <li class="is-wrong">Stronger password rules</li>
        <li class="is-right">Leaver process tied to HR records</li>
        <li>Security awareness training</li>
      </ol>
      <div class="mock-trap"><span class="trap-label">The trap</span><span>Passwords don't remove access. Offboarding does.</span></div>
    </div>
    <div class="float-chip chip-ready">
      <svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" class="ring-bg"/><circle cx="18" cy="18" r="15" class="ring"/></svg>
      <span><b>72</b><small>Readiness</small></span>
    </div>
    <div class="float-chip chip-streak"><span class="flame"></span><span><b>12 days</b><small>Study streak</small></span></div>
  </div>`;
}

/** The landing page: what the site is, a sample question, and every certification grouped by awarding body. */
/** The landing's try-it question: one from the chosen exam once loaded, else the CISM one. */
function demoSample(sample, current, first) {
  if (!sample || first) return SAMPLE;
  const exam = examById(current);
  return {
    q: sample.q,
    options: sample.options,
    answer: sample.answer,
    trap: sample.trap,
    heading: `A ${exam?.name || 'practice'} question, the way the exam asks it`,
    right: 'Correct.',
    wrong: `Not quite. The best answer is ${letter(sample.answer)}.`
  };
}

export function viewChooseExam(current, first, counts, sample = null) {
  const demo = demoSample(sample, current, first);
  const total = counts ? Object.values(counts).reduce((sum, n) => sum + (n || 0), 0) : 0;
  const totalLabel = total ? `${(Math.floor(total / 1000) * 1000).toLocaleString('en')}+` : 'Thousands of';
  const groups = ORGS.map((org) => {
    const exams = EXAMS.filter((exam) => exam.org === org);
    return `
    <section class="org-group reveal" data-org="${org.toLowerCase()}">
      <div class="org-head"><h3>${org}</h3><span class="meta">${exams.length} certifications</span></div>
      <div class="exam-grid">${exams.map((exam) => `
        <button class="exam-card" type="button" data-act="pick-exam" data-exam="${exam.id}" ${!first && exam.id === current ? 'aria-current="true"' : ''} ${counts && !counts[exam.id] ? 'disabled' : ''}>
          <b>${esc(exam.name)}${counts ? `<small>${counts[exam.id] ? `${counts[exam.id].toLocaleString('en')} questions` : 'Coming soon'}</small>` : ''}</b>
          <span>${esc(exam.org === 'CompTIA' ? exam.outlineNote.replace(/,.*$/, '') : exam.title)}</span>
          <i class="go" aria-hidden="true">Start →</i>
        </button>`).join('')}
      </div>
    </section>`;
  }).join('');
  const resume = !first && examById(current);
  const options = demo.options.map((text, i) => `<li><button type="button" class="demo-opt" data-act="demo-pick" data-i="${i}"><span class="demo-letter">${letter(i)}</span><span>${esc(text)}</span></button></li>`).join('');
  const features = [
    ['trap', 'Every answer explains the trap', 'Not just the right letter. You see why the tempting wrong answer is wrong, the way the exam writers set it up.'],
    ['mock', 'Timed mocks at exam pace', 'Practise pacing with free 25-question timed mocks. Full-length mocks are planned for the optional exam pass. Adaptive exams can end earlier and vary in difficulty.'],
    ['stats', 'Readiness by domain', 'Accuracy, pace and coverage for each domain are free. Readiness estimates weighted like the exam are planned for the optional exam pass.'],
    ['srs', 'Spaced repetition for misses', 'Questions you get wrong come back at the right moment until they stick.']
  ].map(([id, title, body]) => `<article class="feature reveal">${featureIcon(id)}<h3>${title}</h3><p>${body}</p></article>`).join('');
  return `
    <section class="hero">
      <div class="hero-copy">
        <p class="eyebrow"><span class="dot"></span>Free · No sign-up · ${EXAMS.length} certifications</p>
        <h1>Pass your security exam by learning <em>the trap</em>, not just the answer.</h1>
        <p class="lede">${totalLabel} original practice questions for ISACA, ISC2 and CompTIA exams. Every answer explains the reasoning and the mistake the exam is waiting for. Free timed quick mocks and progress stats included.</p>
        <div class="hero-actions">
          ${resume
            ? `<a class="btn primary" href="#/practice">Continue ${esc(resume.name)} practice</a><a class="btn ghost" href="daily/${resume.id}/" data-track="home-daily" data-exam="${resume.id}">Today’s 10 ${esc(resume.name)} questions</a><button class="btn ghost" type="button" data-act="scroll" data-to="certs">Switch certification</button>`
            : `<button class="btn primary" type="button" data-act="scroll" data-to="try">Try a question now</button><button class="btn ghost" type="button" data-act="scroll" data-to="certs">Choose your exam</button><a class="btn ghost" href="daily/" data-track="home-daily">Today’s 10 questions</a>`}
        </div>
        <ul class="hero-proof">
          <li>No account needed</li>
          <li>Progress saved in your browser</li>
          <li>Original questions, never exam dumps</li>
        </ul>
      </div>
      ${heroArt()}
    </section>

    <section class="land-section try" id="try">
      <div class="try-copy reveal">
        <p class="eyebrow">Try one now</p>
        <h2>${esc(demo.heading)}</h2>
        <p class="lede">Pick an answer. You'll see the reasoning and the trap straight away, the same as every question on the site.</p>
      </div>
      <div class="demo reveal" data-answer="${demo.answer}" data-right="${esc(demo.right)}" data-wrong="${esc(demo.wrong)}">
        <p class="demo-q">${esc(demo.q)}</p>
        <ol class="demo-opts">${options}</ol>
        <div class="demo-why" hidden>
          <p class="demo-verdict"></p>
          <p><b>The trap:</b> ${esc(demo.trap)}</p>
          ${resume
            ? `<a class="btn small primary" href="#/practice">Practise more ${esc(resume.name)} questions</a>`
            : '<button class="btn small primary" type="button" data-act="scroll" data-to="certs">Choose your exam and keep going</button>'}
        </div>
      </div>
    </section>

    <section class="stat-band reveal" aria-label="At a glance">
      <div><b>${EXAMS.length}</b><span>certifications</span></div>
      <div><b>${totalLabel.replace(' of', '')}</b><span>practice questions</span></div>
      <div><b>3</b><span>awarding bodies covered</span></div>
      <div><b>$0</b><span>to start, no card</span></div>
    </section>

    <section class="land-section">
      <div class="land-head reveal"><p class="eyebrow">Why it works</p><h2>Built around how these exams actually trick you</h2></div>
      <div class="features">${features}</div>
    </section>

    <section class="land-section" id="certs">
      <div class="land-head reveal"><p class="eyebrow">Certifications</p><h2>${first ? 'Choose your exam to start' : 'Choose a certification'}</h2><p class="lede">Pick one. You can switch any time from the menu at the top.</p></div>
      ${groups}
    </section>

    <section class="land-section steps reveal">
      <ol>
        <li><b>Pick your exam</b><span>Explore practice questions grouped by exam domain and topic.</span></li>
        <li><b>Practise in short sets</b><span>Ten minutes a day, with an explanation after every answer.</span></li>
        <li><b>Mock when you're ready</b><span>A free 25-question timed mock checks your pace and accuracy.</span></li>
      </ol>
    </section>`;
}

export function examDatePanel({ today, examDate, unseen, goal }) {
  const countdown = examCountdown(today, examDate, unseen);
  const date = countdown ? examDate : '';
  let heading = '';
  let pace = '';
  if (countdown) {
    const { days, perDay } = countdown;
    heading = days < 0 ? 'Your exam date has passed' : days === 0 ? 'Exam day' :
      `${days} day${days === 1 ? '' : 's'} until ${esc(EXAM.name)}`;
    if (days > 0 && !goal) pace = perDay
      ? `To cover the remaining ${unseen} questions before exam day, aim for ${perDay} new question${perDay === 1 ? '' : 's'} a day.`
      : 'You’ve attempted every question in your selected banks. Review your mistakes.';
    if (goal) {
      const { done, target, remaining, items } = goal;
      pace = remaining ? `<strong>${done} of ${target}</strong> first answers today · ${remaining} questions left before exam day.` :
        'You’ve answered every question in your selected banks. Review your mistakes.';
      if (target) pace += `<progress aria-label="Daily coverage" max="${target}" value="${Math.min(done,target)}"></progress>`;
      if (items.length) pace += `<button class="btn small primary" type="button" data-act="coverage-goal">Practise ${items.length} unanswered question${items.length === 1 ? '' : 's'}</button>`;
      else if (remaining) pace += 'Daily goal reached. Review mistakes or come back tomorrow.';
    }
  }
  return `<section class="exam-date" aria-label="Exam countdown">
    ${date ? `<div><strong>${heading}</strong> · <time datetime="${date}">${date}</time>${pace ? `<p class="meta">${pace}</p>` : ''}</div>` : ''}
    <details>
      <summary>${date ? 'Change exam date' : 'Set an exam date'}</summary>
      <form data-act="exam-date">
        <label>${esc(EXAM.name)} exam date <input type="date" name="examDate" required min="${today}" max="9999-12-31" value="${date >= today ? date : ''}"></label>
        <button type="submit" class="btn small primary">Save date</button>
        ${date ? '<button type="button" class="btn small ghost" data-act="remove-exam-date">Remove date</button>' : ''}
      </form>
      <p class="meta">Saved only in this browser for this exam. The pace covers unanswered questions in your selected banks.</p>
    </details>
  </section>`;
}

/**
 * What to show for a paid feature: 'open' (pass or dev override), 'checking' (signed-in pass check
 * still running: no upsell yet), 'error' (check failed: offer a retry) or 'locked' (free).
 */
export function gate(model) {
  if (model.premium || model.access?.premium) return 'open';
  const status = model.access?.status;
  if (status === 'loading') return 'checking';
  if (status === 'error') return 'error';
  return 'locked';
}

/** One line for locked analytics: an upsell for free users, nothing definitive while checking. */
export function passNote(model, text, source) {
  const g = gate(model);
  if (g === 'open') return '';
  if (g === 'checking') return '<p class="meta" role="status">Checking your exam pass…</p>';
  if (g === 'error') return `<p class="meta">We couldn’t check your exam pass. Free practice still works. <button class="linkish" type="button" data-act="retry-pass">Try again</button></p>`;
  return `<p class="meta">${text} <a href="#/pass" data-track="pass-discovery" data-source="${source}" data-exam="${EXAM.id}">See the ${esc(EXAM.name)} exam pass</a></p>`;
}

/** The unfinished-session banner, following the restore policy in premium.js. */
/** The domain a public domain page sent the visitor to practise. Starting is the visitor's choice. */
/**
 * The banner a domain link (?domain=N) leaves on the practice page. With `confirming`, the visitor
 * pressed Start while an unfinished session is saved: ask before replacing it. Resume is offered only
 * when that session can actually resume (`resume.decision === 'resume'`).
 */
export function entryBanner(domain, { confirming = false, resume = null, topic = null } = {}) {
  if (!domain && topic) return topicBanner(topic, { confirming, resume });
  if (!domain) return '';
  if (confirming) {
    const label = esc(resume?.label || 'session');
    return `<div class="banner entry-domain" role="region" aria-label="Replace your unfinished session?">
      <p><strong>You have an unfinished ${label}.</strong><br>Starting Domain ${domain.id} practice will replace your saved session.</p>
      ${resume?.decision === 'resume' ? '<button class="btn primary" type="button" data-act="resume">Resume existing session</button>' : ''}
      <button class="btn" type="button" data-act="start" data-mode="practice" data-domain="${domain.id}" data-replace="1">Start new practice</button>
      <button class="btn ghost" type="button" data-act="cancel-replace">Cancel</button>
    </div>`;
  }
  return `<div class="banner entry-domain" role="region" aria-label="Domain ${domain.id} practice">
      <p><strong>Domain ${domain.id}: ${esc(domain.name)}</strong><br>${domain.count} free ${domain.count === 1 ? 'question' : 'questions'} from this domain only, with an explanation for every answer.</p>
      <button class="btn primary" type="button" data-act="start" data-mode="practice" data-domain="${domain.id}" ${domain.count ? '' : 'disabled'}>Start Domain ${domain.id} practice</button>
      <button class="btn ghost" type="button" data-act="clear-entry">All domains</button>
    </div>`;
}

/** Offered after arriving from a topic page: practise only that topic's questions. */
function topicBanner(topic, { confirming, resume }) {
  const start = `data-act="start" data-mode="practice" data-entry-topic="${esc(topic.slug)}"`;
  if (confirming) {
    const label = esc(resume?.label || 'session');
    return `<div class="banner entry-domain" role="region" aria-label="Replace your unfinished session?">
      <p><strong>You have an unfinished ${label}.</strong><br>Starting ${esc(topic.name)} practice will replace your saved session.</p>
      ${resume?.decision === 'resume' ? '<button class="btn primary" type="button" data-act="resume">Resume existing session</button>' : ''}
      <button class="btn" type="button" ${start} data-replace="1">Start new practice</button>
      <button class="btn ghost" type="button" data-act="cancel-replace">Cancel</button>
    </div>`;
  }
  return `<div class="banner entry-domain" role="region" aria-label="${esc(topic.name)} practice">
      <p><strong>${esc(topic.name)}</strong><br>${topic.count} free ${topic.count === 1 ? 'question' : 'questions'} on this topic only, with an explanation for every answer.</p>
      <button class="btn primary" type="button" ${start}>Start ${esc(topic.name)} practice</button>
      <button class="btn ghost" type="button" data-act="clear-entry">All topics</button>
    </div>`;
}

export function resumeBanner(resume) {
  if (!resume || resume.decision === 'drop') return '';
  const label = esc(resume.label || 'session');
  const discard = '<button class="btn small ghost" type="button" data-act="discard">Discard</button>';
  if (resume.decision === 'wait') return `<div class="banner"><p role="status">You have an unfinished ${label}. Checking your exam pass before it can resume…</p>${discard}</div>`;
  if (resume.decision === 'locked') return `<div class="banner"><p>Your unfinished ${label} needs an active ${esc(EXAM.name)} exam pass to resume.</p><a class="btn small" href="#/pass">See the exam pass</a>${discard}</div>`;
  return `<div class="banner"><p>You have an unfinished ${label}.</p><button class="btn small primary" type="button" data-act="resume">Resume</button>${discard}</div>`;
}

/** Seen, available and accuracy in one short line. */
function progressLine(model) {
  const { overall, byDomain, readiness, streak } = model.stats;
  const seen = byDomain.reduce((sum, d) => sum + (d.seen || 0), 0);
  const available = byDomain.reduce((sum, d) => sum + (d.available || 0), 0);
  if (!overall.n) return `${available} questions, with an explanation for every answer.`;
  const parts = [`${seen} of ${available} questions seen`, `${pctLabel(overall.accuracy)} correct`];
  if (streak.current > 1) parts.push(`${streak.current}-day streak`);
  if (gate(model) === 'open' && readiness.overall != null) parts.push(`Study readiness ${readiness.overall}`);
  return `${parts.join(' · ')} <a href="#/dashboard">See your stats</a>`;
}

/** What a session of this size holds. app.js calls it again while the slider moves. */
export function sessionText(size, review, fresh) {
  const old = reviewShare(size, review, fresh);
  const added = Math.min(size - old, fresh);
  const known = size - old - added;
  const minutes = Math.max(1, Math.round((size * SEC_PER_QUESTION) / 60));
  const time = minutes < 90 ? `${minutes} minute${minutes === 1 ? '' : 's'}` : `${Math.round(minutes / 30) / 2} hours`;
  const parts = [[old, 'to review'], [added, 'new'], [known, 'you got right before']].filter(([n]) => n);
  return {
    start: `Start ${size} question${size === 1 ? '' : 's'}`,
    about: `About ${time}: ${parts.length === 1 ? `all ${parts[0][1]}` : parts.map(([n, text]) => `${n} ${text}`).join(', ')}.`
  };
}

/** One start button: a session from the chosen domains, as long as the learner likes. */
function sessionCard(model) {
  const { sessionTotal: total, sessionDomains: picked } = model;
  if (!model.questionCount) return '';
  const size = model.plan.questions.length;
  const { review, fresh } = model.plan.pool;
  const text = sessionText(size, review, fresh);
  // A banner above already offers the main action (resume, or a domain or topic link).
  const busy = model.resume?.decision === 'resume' || model.entryDomain || model.entryTopic;
  const chip = (id, value, name, on, off = false) => `<label class="chip"><input type="checkbox" name="session-domain" id="${id}" value="${value}" ${on ? 'checked' : ''} ${off ? 'disabled' : ''}/><span>${esc(name)}</span></label>`;
  const counts = new Map();
  for (const topic of model.topics) counts.set(topic.domain, (counts.get(topic.domain) || 0) + topic.n);
  // The slider moves in fives; its end may pass the total, and the count box then shows the total.
  const step = total > 10 ? 5 : 1;
  return `<section class="panel session-card" aria-labelledby="session-title">
      <h2 id="session-title">Today’s session</h2>
      <fieldset class="chips"><legend>Domains</legend><div>
        ${chip('session-domain-all', '', 'All', !picked.length)}
        ${DOMAINS.map((d) => chip(`session-domain-${d.id}`, d.id, d.short, picked.includes(d.id), !counts.get(d.id))).join('')}
      </div></fieldset>
      <div class="amount">
        <label for="session-count">Questions</label>
        <input type="number" id="session-count" inputmode="numeric" min="1" max="${total}" value="${size}"/>
        <input type="range" id="session-size" aria-label="Number of questions" min="${step}" max="${Math.ceil(total / step) * step}" step="${step}" value="${size}" data-total="${total}" data-review="${review}" data-fresh="${fresh}" aria-valuetext="${size} of ${total} questions"/>
        <span class="meta">${total} available</span>
      </div>
      <div class="session-go">
        <button class="${busy ? 'btn' : 'btn primary'}" type="button" data-act="study-plan">${text.start}</button>
        <p class="meta" id="session-about">${text.about}</p>
      </div>
    </section>`;
}

/** Practise by topic: one closed row per domain, its topics inside. */
function domainRows(model) {
  const known = new Set(DOMAINS.map((domain) => domain.id));
  const groups = model.stats.byDomain.map((domain) => ({ ...domain, topics: model.topics.filter((t) => t.domain === domain.id) }));
  const other = model.topics.filter((t) => !known.has(t.domain));
  if (other.length) groups.push({ id: 'other', name: 'Other topics', topics: other });
  return groups.map((group) => {
    const total = group.topics.reduce((sum, t) => sum + t.n, 0);
    const isDomain = known.has(group.id);
    const seen = group.seen || 0;
    const facts = !total ? 'No questions yet' : !isDomain ? `${total} questions` :
      `${seen} of ${group.available} seen${group.n ? ` · ${pctLabel(group.accuracy)} correct` : ''}`;
    const topics = group.topics.map((topic) => `
        <div class="list-row">
          <strong class="list-main">${esc(topic.topic)}</strong>
          <div class="row">
            ${topic.n > 10 ? `<button class="btn small ghost" type="button" data-act="start" data-mode="practice" data-topic="${esc(topic.topic)}" aria-label="All ${topic.n} questions: ${esc(topic.topic)}">All ${topic.n}</button>` : ''}
            <button class="btn small" type="button" data-act="start" data-mode="drill" data-topic="${esc(topic.topic)}" aria-label="Practise ${Math.min(10, topic.n)}: ${esc(topic.topic)}">Practise ${Math.min(10, topic.n)}</button>
          </div>
        </div>`).join('');
    return `<details class="domain-row" id="domain-${group.id}" ${isDomain ? `style="${dstyle(group)}"` : ''}>
      <summary>
        <span class="domain-name">${isDomain ? `${group.id}. ` : ''}${esc(group.name)}</span>
        <span class="meta">${isDomain ? `${Math.round(group.weight * 100)}% of the exam · ` : ''}${facts}</span>
        ${isDomain ? `<span class="meter" aria-hidden="true"><i style="width:${group.available ? Math.round((seen / group.available) * 100) : 0}%"></i></span>` : ''}
      </summary>
      ${isDomain && total ? `<div class="list-row"><strong class="list-main">All topics, mixed</strong><button class="btn small" type="button" data-act="start" data-mode="drill" data-domain="${group.id}" aria-label="Practise ${Math.min(10, total)}: ${esc(group.name)}">Practise ${Math.min(10, total)}</button></div>` : ''}
      ${topics || '<p class="meta">Import a bank you have the rights to use to add questions here. <a href="#/banks">Import a bank</a></p>'}
    </details>`;
  }).join('');
}

/** Practice: one session to start, a few other ways to study, then topics by domain. */
export function viewPractice(model) {
  const other = (href, title, text) => `<a class="row-link" href="${href}"><span>${title}</span><span class="meta">${text}</span></a>`;
  const scenes = SCENE_EXAMS.includes(EXAM.id)
    ? other('#/scenes', 'Workplace scenes', gate(model) === 'open' ? 'Play a short decision game' : 'A short decision game, one free') : '';
  return `
    <section class="practice-head">
      <h1>${esc(EXAM.name)} practice</h1>
      <p class="lede">${progressLine(model)}</p>
    </section>
    ${resumeBanner(model.resume)}
    ${entryBanner(model.entryDomain, { confirming: Boolean(model.replace), resume: model.replace, topic: model.entryTopic })}
    ${model.questionCount ? '' : `<div class="banner"><p>No ${EXAM.name} questions to practise yet. Import a bank of original questions you have the rights to use.</p><a class="btn small primary" href="#/banks">Import a bank</a></div>`}
    ${sessionCard(model)}
    ${examDatePanel(model)}
    <section class="section" aria-labelledby="other-ways">
      <h2 id="other-ways">Other ways to study</h2>
      <div class="ways">
        <button class="row-link" type="button" data-act="scroll" data-to="topics"><span>Practise by topic</span><span class="meta">Pick a domain or topic</span></button>
        ${other('#/mock', 'Mock exam', `Timed, ${QUICK_MOCK} questions or more`)}
        ${other('#/review', 'Review mistakes', model.missed ? `${model.missed} to revisit` : 'None to revisit')}
        ${scenes}
      </div>
      <p class="meta more-ways">Also: <a href="daily/${EXAM.id}/">Daily quiz</a>${model.daily?.streak ? ` (${model.daily.streak}-day streak)` : ''} · <a href="#/srs">Spaced repetition</a></p>
    </section>
    <section class="section" id="topics" aria-labelledby="topics-title">
      <h2 id="topics-title">Practise by topic</h2>
      ${domainRows(model)}
      ${model.banks?.length ? `<label class="check"><input type="checkbox" id="include-private" ${model.includePrivate ? 'checked' : ''}/> Include my private banks</label>` : ''}
      ${passNote(model, 'Full-length mocks and readiness estimates come with the exam pass.', 'practice')}
    </section>`;
}

export function viewMock(model) {
  const g = gate(model);
  const sizes = { pool: model.questionCount, unseen: model.unseen, examQuestions: EXAM.questions };
  const [quick, full, unseen, unseenFull] = ['quick', 'full', 'unseen', 'unseen-full'].map((id) => mockAvailability(id, sizes));
  const time = (n) => clock(n * SEC_PER_QUESTION * 1000);
  const start = (a, primary = false) => `<button class="btn${primary ? ' primary' : ''}" type="button" data-act="start-mock" data-preset="${a.preset}"${a.ok ? '' : ' disabled'}>${a.label} <span class="btn-meta">${a.need} questions · ${time(a.need)}</span></button>`;
  const locked = (a, feature) => `<a class="btn locked" href="#/pass" data-track="paywall-click" data-feature="${feature}" data-exam="${EXAM.id}" aria-label="${a.label}, ${a.need} questions: needs the ${esc(EXAM.name)} exam pass">${a.label} <span class="btn-meta">${a.need} questions · Exam pass</span></a>`;
  const checking = (a) => `<button class="btn" type="button" disabled>${a.label} <span class="btn-meta">Checking your exam pass…</span></button>`;
  const paid = (a, feature) => (g === 'open' ? start(a) : g === 'checking' ? checking(a) : locked(a, feature));
  const pool = model.includePrivate === false ? ' (private banks excluded)' : '';
  const shortfall = (a) => (a.ok ? '' : `<p class="meta">${a.label} needs ${a.need} questions; ${a.have} ${a.preset.startsWith('unseen') ? 'unseen ' : ''}${a.have === 1 ? 'is' : 'are'} available${pool}.${a.preset === 'quick' && a.have ? ' You can still practise them from <a href="#/practice">Practice</a>.' : ''}</p>`);
  return `
    <section>
      <h1>Mock exam</h1>
      <p class="lede">The real ${EXAM.name} exam is ${EXAM.format}, about ${pace()} a question. ${esc(EXAM.mockNote)} Feedback waits until you submit. You can change an answer before Next. Unanswered questions are marked incorrect if you end or time out.</p>
      <label class="check"><input type="checkbox" id="include-private" ${model.includePrivate ? 'checked' : ''}/> Include my private banks (${model.questionCount} questions)</label>
      <div class="stack">
        ${start(quick, true)}
        ${paid(full, 'full-mock')}
      </div>
      ${shortfall(quick)}${g === 'open' ? shortfall(full) : ''}
      <h2>Unseen questions</h2>
      <p class="meta">${model.unseen} questions have no recorded attempts. These mocks exclude previous answers and skips. The domain mix may vary as you use the pool.</p>
      <div class="stack">
        ${paid(unseen, 'unseen-quick')}
        ${paid(unseenFull, 'unseen-full')}
      </div>
      ${g === 'open' ? shortfall(unseen) + shortfall(unseenFull) : ''}
      ${passNote(model, `Full-length and unseen mocks are part of the ${esc(EXAM.name)} exam pass. The ${QUICK_MOCK}-question quick mock stays free.`, 'mock')}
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
  const rows = model.notebook.map(({ question, attempt, count }) => `
    <div class="list-row">
      <div class="list-main">
        <strong>${esc(question.topic || 'Practice question')}</strong>
        <span class="meta">${esc(domainById(question.domain)?.short || '')} · ${count ? `${count} miss${count === 1 ? '' : 'es'}` : 'Skipped'} · ${esc(question.id)}</span>
        ${attempt.choiceText ? `<details><summary>My last choice</summary><p>${esc(attempt.choiceText)}</p></details>` : ''}
      </div>
      <button class="btn small" type="button" data-act="retry-mistake" data-bank="${esc(question.bank)}" data-question="${esc(question.id)}" aria-label="Retry ${esc(question.id)}">Retry</button>
    </div>`).join('');
  return `
    <section>
      <h1>Mistake notebook</h1>
      <p class="lede">${rows ? 'Repeated misses appear first. Answer a question correctly to clear it from this list.' : 'No mistakes to revisit in your selected banks.'}</p>
      ${rows ? `<button class="btn primary" type="button" data-act="start" data-mode="review">Review all (${model.missed})</button>
        <div class="list">${rows}</div>` : '<a class="btn primary" href="#/practice">Go to practice</a>'}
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
  return `
    <section>
      <h1>Quick practice · ${esc(EXAM.name)}</h1>
      <p class="lede">This in-app set is a stable five from your ${esc(EXAM.name)} banks for ${esc(model.today)}. Retaking it records another attempt.</p>
      <div class="stack">
        <button class="btn primary" type="button" data-act="start" data-mode="daily">Start 5 questions</button>
        <a class="btn" href="daily/${EXAM.id}/">Open today’s ${DAILY_COUNT}-question quiz</a>
      </div>
    </section>`;
}

function confidenceNote(attempt) {
  if (!attempt || attempt.skipped) return '';
  if (attempt.correct && attempt.confidence === 'guess') return 'Correct guess';
  if (!attempt.correct && attempt.confidence === 'sure') return 'Confident miss';
  return '';
}

function choiceReason(question, attempt) {
  if (!attempt || attempt.correct || attempt.skipped) return '';
  const reason = question.rationales?.[attempt.choice];
  return reason ? `<p class="explain"><strong>Why ${letter(attempt.choice)} falls short</strong> · ${esc(reason)}</p>` : '';
}

export function dailyOfferPanel(status, exam) {
  if (!status) return '';
  const name = esc(exam.name);
  if (status === 'saved') return `<p class="panel" role="status">Daily ${name} email is on. You can turn it off in <a href="#/account">Account</a>.</p>`;
  if (status === 'busy') return '<p class="panel" role="status">Saving your email preference…</p>';
  return `<aside class="panel daily-offer" data-daily-offer aria-label="Daily practice by email">
    <h2>One ${name} question each morning?</h2>
    <p>We’ll send a free question to your sign-in email every day at 07:00 Amsterdam time. Unsubscribe anytime.</p>
    ${status === 'error' ? '<p role="alert">Couldn’t confirm your subscription. Please try again.</p>' : ''}
    <div class="daily-offer-actions">
      <button class="btn" type="button" data-act="daily-enroll">Send me daily questions</button>
      <button class="btn ghost" type="button" data-act="daily-later">Maybe later</button>
    </div>
  </aside>`;
}

/** Past this many questions the rail is one bar, not a mark per question. */
export const RAIL_MARKS = 40;

/**
 * The strip under the session header, built from the log: one mark per question (right, missed,
 * skipped, current, to come). A mock shows only "answered", since it gives no feedback until the end.
 * Decorative: "Question 3 of 10" beside it says the same in words.
 */
export function sessionRail(session) {
  const total = session.questions.length;
  if (!total) return '';
  const feedback = session.phase === 'feedback';
  if (total > RAIL_MARKS) {
    const done = session.index + (feedback ? 1 : 0);
    return `<div class="rail rail-bar" aria-hidden="true"><i style="width:${Math.round((done / total) * 1000) / 10}%"></i></div>`;
  }
  const marks = session.questions.map((_, index) => {
    const attempt = session.log?.[index];
    let cls = '';
    if (attempt) cls = session.mode === 'mock' ? 'done' : (attempt.skipped ? 'skip' : (attempt.correct ? 'ok' : 'no'));
    if (index === session.index) cls += ' now';
    return `<i${cls.trim() ? ` class="${cls.trim()}"` : ''}></i>`;
  }).join('');
  return `<div class="rail" aria-hidden="true">${marks}</div>`;
}

// The question and phase last drawn, so the entry motion plays once and not on every redraw.
let lastFrame = '';

export function viewSession(session, now, report = null, offer = '', scenes = [], pass = 'locked') {
  if (session.phase === 'summary') return viewSummary(session, pass);
  const question = currentQuestion(session);
  const locked = session.phase === 'feedback';
  const frame = `${session.id}:${session.index}:${session.phase}`;
  const enter = frame === lastFrame ? '' : ' enter';
  lastFrame = frame;
  const ok = locked && session.selected === question.answer;
  // Pass holders get the lesson. Others see, below the full explanation, that it comes with the pass (owner, 28 December 2026).
  const lesson = locked && !ok && session.mode !== 'mock' && ['open', 'locked'].includes(pass) ? lessonFor(EXAM.id, question.topic) : null;
  const scene = locked && !ok && session.mode === 'practice' && matchingScene(scenes, question);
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
  const attempt = locked ? session.log[session.index] : null;
  const note = confidenceNote(attempt);
  const reason = choiceReason(question, attempt);
  const rationales = (question.rationales || []).map((text, index) =>
    text && !(reason && index === attempt.choice) ? `<li><strong>${letter(index)}.</strong> ${esc(text)}</li>` : ''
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
  // Beside the button, so on a phone both stay in view together (css: .actions).
  const rating = !locked && session.selected != null && !['mock','srs'].includes(session.mode) ? `
      <label class="confidence-picker">How confident are you?
        <select name="confidence" aria-describedby="confidence-note">
          ${[['','Skip rating'],['guess','Guessing'],['unsure','Somewhat sure'],['sure','Very confident']].map(([value,label]) =>
            `<option value="${value}" ${session.confidence === value ? 'selected' : ''}>${label}</option>`).join('')}
        </select>
      </label>` : '';
  return `
    <div class="progress">
      <div class="progress-text">
        <span class="meta">${esc(session.label)}</span>
        <strong>Question ${session.index + 1} of ${session.questions.length}</strong>
      </div>
      ${left == null ? '' : `<div class="clock" id="clock" role="timer" aria-label="Time left">${clock(left)}</div>`}
      ${FULLSCREEN}
      ${sessionRail(session)}
    </div>
    <div class="session${locked ? ' is-locked' : ''}${enter}" style="${dstyle(domain)}">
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
      ${note ? `<p class="meta"><strong>${note}</strong> · ${ok ? 'Scheduled for another look in 10 minutes.' : 'Revisit this in your study plan.'}</p>` : ''}
      ${reason}
      ${scene ? `<a class="btn" href="#/scenes/${esc(scene.id)}">Play this topic · ${esc(scene.title)}</a>` : ''}
      <p class="explain">${esc(question.explanation)}</p>
      ${question.hook || question.trap ? `<div class="notes">
        ${question.hook ? `<div class="hook"><span>Memory hook</span>${esc(question.hook)}</div>` : ''}
        ${question.trap ? `<div class="trap"><span>Trap</span>${esc(question.trap)}</div>` : ''}
      </div>` : ''}
      ${lesson && pass === 'open' ? `<a class="btn" href="${lesson.href}">Read the lesson · ${esc(lesson.title)}</a>` : ''}
      ${rationales ? `<details class="why"><summary>${reason ? 'Other options' : 'Why each option'}</summary><ul class="rationales">${rationales}</ul></details>` : ''}
      ${lesson && pass === 'locked' ? `<aside class="nudge"><p><strong>Clear up this concept.</strong> The ${lesson.minutes}-minute lesson “${esc(lesson.title)}” explains it with a real incident. It comes with the ${esc(EXAM.name)} exam pass.</p>
        <a class="btn" href="#/pass" data-track="paywall-click" data-feature="wrong-answer-lesson" data-exam="${EXAM.id}">See the exam pass</a></aside>` : ''}
    </section>` : ''}
    <div class="actions">${rating}${actions}</div>
    ${rating ? '<p class="meta" id="confidence-note">The rating is optional and saved in this browser. Guesses return sooner for review.</p>' : ''}
    ${reportPanel(report, question)}
    ${dailyOfferPanel(offer, EXAM)}
    </div>
    </div>`;
}

export const REPORT_REASONS = {
  answer: 'The marked answer is wrong',
  unclear: 'The question or options are unclear',
  typo: 'A typo or formatting problem',
  other: 'Something else'
};

/** "Report this question" under a session question; the form opens in place, so the session is not left. */
function reportPanel(report, question) {
  if (!report || report.id !== question.id) {
    return '<button class="report-link" type="button" data-act="report-open">Report this question</button>';
  }
  if (report.sent) return `<p class="meta report-done" role="status">Thanks. We’ll check this question.${report.replyTo ? ` We’ll reply to ${esc(report.replyTo)}.` : ''}</p>`;
  const busy = report.busy ? 'disabled' : '';
  return `<form class="report-form stack" data-act="report">
      <p class="report-title">Report this question</p>
      ${report.error ? `<p class="toast">${esc(report.error)}</p>` : ''}
      <label class="field">What’s wrong?
        <select name="reason" required ${busy}><option value="">Choose a reason</option>${Object.entries(REPORT_REASONS).map(([id, label]) => `<option value="${id}"${id === report.reason ? ' selected' : ''}>${label}</option>`).join('')}</select>
      </label>
      <label class="field">Details (optional)
        <textarea name="detail" rows="3" maxlength="2000" placeholder="What should it say?" ${busy}>${esc(report.detail || '')}</textarea>
      </label>
      <label class="field">Your email (optional, so we can reply)
        <input type="email" name="email" autocomplete="email" maxlength="254" value="${esc(report.email || '')}" ${busy}/>
      </label>
      <div class="report-actions">
        <button class="btn small primary" type="submit" ${busy}>${report.busy ? 'Sending…' : 'Send report'}</button>
        <button class="btn small ghost" type="button" data-act="report-cancel" ${busy}>Cancel</button>
      </div>
    </form>`;
}

export function viewQuestionLoading(error) {
  return error
    ? `<div class="app-state" role="alert"><p>${esc(error)}</p>
        <div class="actions"><button class="btn primary" type="button" data-act="retry-question">Try again</button>
        <a class="btn ghost" href="#/practice">Back to practice</a></div></div>`
    : '<div class="app-state" aria-busy="true"><p class="meta">Loading the question…</p></div>';
}

function viewSummary(session, pass) {
  const score = sessionScore(session);
  const used = session.finishedAt && session.startedAt ? session.finishedAt - session.startedAt : 0;
  const perQ = score.total ? (used / 1000) / score.total : null;
  const within = perQ != null && perQ <= SEC_PER_QUESTION + 0.05;
  const missed = lessonsForMisses(EXAM.id, session.questions.filter((q, i) => session.log[i] && !session.log[i].correct && !session.log[i].skipped).map((q) => q.topic));
  const review = session.questions.map((question, index) => {
    const attempt = session.log[index];
    const correct = Boolean(attempt?.correct);
    const skipped = Boolean(attempt?.skipped);
    const status = confidenceNote(attempt) || (skipped ? 'Unanswered' : (correct ? '✓ Correct' : '✗ Not this one'));
    if (question.stem == null) {
      return `<details class="miss"><summary><span>Q${index + 1} · ${esc(question.topic || 'Question')}</span><span class="bad">${status}</span></summary>
      <p class="meta">You didn’t reach this question, so it wasn’t loaded.</p></details>`;
    }
    return `<details class="miss" ${correct && !confidenceNote(attempt) ? '' : 'open'}>
      <summary><span>Q${index + 1} · ${esc(question.topic || 'Question')}</span><span class="${correct ? 'good' : 'bad'}">${status}</span></summary>
      <p class="miss-stem">${esc(question.stem)}</p>
      <p><strong>Best answer:</strong> ${letter(question.answer)}. ${esc(question.options[question.answer])}</p>
      ${choiceReason(question, attempt)}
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
      ${session.mode === 'mock' ? `<div class="stack">
        <button class="btn ghost" type="button" data-act="share-score" data-score="${Math.round(score.accuracy * 100)}" data-total="${score.total}">Share my score</button>
        <a class="btn ghost" href="daily/${EXAM.id}/" data-track="mock-daily" data-exam="${EXAM.id}">Get one ${esc(EXAM.name)} question every morning</a>
      </div>` : ''}
      ${session.mode === 'mock' && !session.meta?.paid ? `<div class="banner mock-pass">
        <p><strong>Ready for the full ${EXAM.questions}-question ${esc(EXAM.name)} mock?</strong><br>The planned exam pass adds full-length timed mocks, unseen mocks and a readiness score by domain. It isn’t on sale yet: join the free waitlist and we’ll email you once when it launches.</p>
        <a class="btn" href="#/pass" data-track="pass-discovery" data-source="mock-summary" data-exam="${EXAM.id}">See the exam pass</a>
      </div>` : ''}
    </section>
    ${lessonList(missed, pass === 'open', 'results-lessons', 'Read this next', 'Lessons on the topics you missed.')}
    <section class="section"><h2>Review</h2><div class="list">${review}</div></section>`;
}

export function confidencePanel(ratings) {
  if (!ratings?.length) return '';
  const sure = ratings.find(r => r.value === 'sure');
  const misses = sure ? sure.n - sure.correct : 0;
  return `<section class="panel span2">
    <h2>Confidence and accuracy</h2>
    <p class="meta">First answers with a confidence rating on this device. Retries don’t change these results.</p>
    ${ratings.map(r => `<div class="statline"><span>${r.label}</span><strong>${r.correct}/${r.n} · ${pctLabel(r.accuracy)}</strong></div>`).join('')}
    ${misses ? `<p>You missed ${misses} question${misses === 1 ? '' : 's'} you felt very confident about. Check which assumptions led you there.</p><a class="btn small" href="#/review">Review mistakes</a>` : ''}
  </section>`;
}

export function viewDashboard(model) {
  const stats = model.stats;
  const open = gate(model) === 'open';
  // Free: accuracy, attempts and coverage per domain. Paid: the readiness estimate on top.
  const freeDomains = stats.byDomain.map((domain) => `
    <article class="dcard" style="${dstyle(domain)}">
      <p class="dcard-head"><span class="dot" aria-hidden="true"></span>${esc(domain.short)}<span class="meta">${Math.round(domain.weight * 100)}%</span></p>
      <dl class="dcard-stats">
        <div><dt>Accuracy</dt><dd>${pctLabel(domain.accuracy)}</dd></div>
        <div><dt>Attempts</dt><dd>${domain.n}</dd></div>
        <div><dt>Seen</dt><dd>${domain.available ? `${domain.seen} of ${domain.available}` : '—'}</dd></div>
      </dl>
    </article>`).join('');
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
  // Free: every topic's accuracy, A–Z. Pass: the 12 weakest, ranked (a ranked top 12 would leak the ranking).
  const topicList = open ? stats.byTopic.slice(0, 12) : stats.byTopic.slice().sort((a, b) => a.topic.localeCompare(b.topic));
  const topicRows = topicList.map((topic) => ({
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
    ${open ? `<section class="panel span2 readiness">
      <div class="ready-main">
        <p class="meta">${esc(stats.readiness.label)}</p>
        <h1>${stats.readiness.overall == null ? 'Not enough yet' : stats.readiness.overall}</h1>
        <p class="caption">Study estimate, not an exam score. ${esc(EXAM.scoreLine)}</p>
        <p class="meta">Ready domains: ${stats.readiness.domainsPracticed} of ${DOMAINS.length}. Answer ${MIN_ANSWERS} different questions in each. Each domain combines first-attempt accuracy on the latest 30 distinct questions (75%) with coverage (25%). Domains are weighted by the exam outline.</p>
      </div>
      <div class="dgrid">${domains}</div>
    </section>` : `<section class="panel span2 readiness">
      <div class="ready-main">
        <p class="meta">Domain accuracy</p>
        <h1>${pctLabel(stats.overall.accuracy)}</h1>
        <p class="caption">${stats.overall.correct} of ${stats.overall.n} correct across ${esc(EXAM.name)} domains.</p>
        ${passNote(model, 'Readiness estimates, domain labels and the accuracy trend come with the exam pass.', 'stats-domains')}
      </div>
      <div class="dgrid">${freeDomains}</div>
    </section>`}
    ${lessonList(lessonsForScores(EXAM.id, stats.byTopic), open, 'stats-lessons', 'What to read next', 'Lessons for the topics where you score under 70%.')}
    ${confidencePanel(stats.ratings)}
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
      ${open && trendChart ? `<h3>Accuracy by day</h3>${trendChart}` : ''}
    </section>
    <section class="panel">
      <div class="head-row"><h2>Accuracy by topic</h2><span class="meta">${open ? 'Weakest 12, worst first' : 'A–Z'}</span></div>
      ${topicRows.length ? hbars(topicRows, { max: 100 }) : '<p class="meta">Topics appear after the first attempt.</p>'}
      ${topicRows.length ? passNote(model, 'Your weakest topics ranked, and most-missed topics, come with the exam pass.', 'stats-topics') : ''}
    </section>
    ${(open && (strong || weak)) || slow ? `<section class="panel">
      ${open && weak ? `<h2>Weaker</h2>${weak}` : ''}
      ${open && strong ? `<h2>Stronger</h2>${strong}` : ''}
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
    ${progressSection(model)}
    ${studySections(model, open)}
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

// The daily email is off unless the user turns it on here, one exam at a time.
// exams: the exams the user gets (array), 'busy' while saving, null when the switch could not load.
function dailyEmailPanel(exams, exam) {
  if (!exam || (exams !== 'busy' && !Array.isArray(exams))) return '';
  const busy = exams === 'busy';
  const list = Array.isArray(exams) ? exams : [];
  const on = list.includes(exam.id);
  const others = EXAMS.filter((e) => e.id !== exam.id && list.includes(e.id)).map((e) => e.name);
  const also = others.length ? ` You also get ${others.join(', ')}.` : '';
  return `<div class="panel daily-email">
        <h2>Daily ${esc(exam.name)} question by email</h2>
        <p>${on
          ? `On. One ${esc(exam.name)} question arrives every morning at 07:00 Amsterdam time.${esc(also)} Turn it off here, or use the unsubscribe link in any email.`
          : `Off. Turn it on to get one ${esc(exam.name)} question every morning at 07:00 Amsterdam time, sent to the email you sign in with.${esc(also)} Pick another exam at the top to add it too.`}</p>
        <button class="btn${on ? '' : ' primary'}" type="button" data-act="daily-email" data-on="${on ? '0' : '1'}"${busy ? ' disabled' : ''}>${busy ? 'Saving…' : on ? `Turn off daily ${esc(exam.name)} email` : `Turn on daily ${esc(exam.name)} email`}</button>
      </div>`;
}

export function viewAccount(model) {
  if (!model.authEnabled) {
    return `
      <section class="auth">
        <h1>Your progress is saved in this browser.</h1>
        <p class="lede">Accounts are opening soon, so you can keep progress across devices with Google or an email and password. Until then everything you do here stays on this device, and it will move into your account when you sign up.</p>
        <div class="auth-box" aria-disabled="true">
          <div class="stack">${providerButtons(false)}</div>
          <p class="auth-or"><span>or</span></p>
          ${emailForm('signin', false)}
        </div>
        <div class="stack">
          <button class="btn ghost danger" type="button" data-act="delete-progress">Delete my progress data</button>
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
        <div class="stack">
          <button class="btn ghost danger" type="button" data-act="delete-progress">Delete my progress data</button>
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
      ${dailyEmailPanel(model.dailyEmail, model.exam)}
      ${cohortsPanel(model)}
      <div class="stack">
        <button class="btn" type="button" data-act="sign-out">Sign out</button>
        <button class="btn ghost danger" type="button" data-act="delete-progress">Delete my progress data</button>
        <button class="btn ghost danger" type="button" data-act="delete-cloud">Delete my cloud data</button>
      </div>
    </section>`;
}

const FEEDBACK_KINDS = [
  ['idea', 'An idea or a wish'],
  ['problem', 'Something is broken'],
  ['question', 'A question looks wrong'],
  ['other', 'Something else']
];

const CURRENCY_NAMES = { USD: 'US dollars (US$)', INR: 'Indian rupees (₹)', EUR: 'Euros (€)' };

/** Exact expiry in the datetime attribute; the visible text in the reader's locale and time zone. */
function expiryTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return esc(String(iso));
  let text = date.toISOString();
  try { text = date.toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' }); } catch { /* keep ISO */ }
  return `<time datetime="${date.toISOString()}">${esc(text)}</time>`;
}

/** The exam pass page: what is free, what the planned pass adds, and the waitlist. */
export function viewPass(model) {
  const hasScenes = SCENE_EXAMS.includes(EXAM.id);
  const sceneNames = SCENE_EXAMS.map(id => esc(examById(id).name)).join(', ');
  const sceneLink = `${lessonsOf(EXAM.id).length ? '<a class="btn" href="#/lessons">Read lessons</a>' : ''}${hasScenes ? '<a class="btn" href="#/scenes">Play workplace scenes</a>' : ''}`;
  const exam = esc(EXAM.name);
  const access = model.access || (model.pass ? { status: 'active', pass: model.pass } : { status: model.user ? 'none' : 'guest' });
  const notice = `<p class="fineprint">Unofficial practice. Not affiliated with or endorsed by ${esc(EXAM.org)}. ${esc(EXAM.mark)} Readiness figures are study estimates, not a prediction of ${esc(EXAM.scale)}.</p>`;
  const ending = {
    ending: 'Cancelling…',
    cancelled: 'Your renewal is cancelled. You won’t be charged again.',
    withdrawn: 'Your pass is cancelled and your refund is on its way.',
    failed: 'We couldn’t cancel just now. Try again, or email <a href="mailto:hello@securitycertprep.com">hello@securitycertprep.com</a> and we’ll do it for you. Your request counts from the moment you send it.'
  }[model.checkout] || '';
  const endingNote = ending ? `<p class="meta" id="checkout-status" data-announce>${ending}</p>` : '';
  if (access.status === 'active' && access.pass) {
    const sub = model.subscription;
    const busy = model.checkout === 'ending' ? ' disabled aria-disabled="true"' : '';
    const manage = sub ? `
      <h2>Your subscription</h2>
      <p>${sub.will_end ? 'Your subscription is cancelled and won’t renew.' : 'Your pass renews every month until you cancel.'}</p>
      <div class="stack">
        ${sub.will_end ? '' : `<button class="btn" type="button" data-act="end-pass" data-how="cancel"${busy}>Cancel renewal</button>`}
        ${sub.can_withdraw ? `<button class="btn" type="button" data-act="end-pass" data-how="withdraw"${busy}>Cancel and refund</button>` : ''}
      </div>
      ${sub.can_withdraw ? '<p class="meta">You can get a full refund within 14 days of buying, for any reason.</p>' : ''}`
      : model.billingError ? '<p class="meta">We couldn’t load your subscription. Refresh the pass status, or email <a href="mailto:hello@securitycertprep.com">hello@securitycertprep.com</a> to cancel.</p>' : '';
    return `
    <section>
      <h1>${exam} exam pass</h1>
      <p class="pass-active"><span class="badge">✓ Active</span> Your ${exam} exam pass is active${sub && !sub.will_end ? '' : ` until ${expiryTime(access.pass.expires_at)} (your time zone)`}.</p>
      <p class="meta">Full-length mocks, unseen mocks and full analytics are unlocked for ${exam}.${sub && !sub.will_end ? '' : ' Access ends at the time shown.'}</p>
      <div class="stack">${sceneLink}<a class="btn primary" href="#/mock">Take a full mock</a><a class="btn" href="#/dashboard">See my readiness</a><button class="btn ghost" type="button" data-act="refresh-pass">Refresh pass status</button></div>
      ${manage}
      ${endingNote}
      ${notice}
    </section>`;
  }
  if (access.status === 'dev') {
    return `
    <section>
      <h1>${exam} exam pass</h1>
      ${sceneLink}
      <p class="pass-active"><span class="badge">Development override</span> Paid features are unlocked on this computer for testing.</p>
      <p class="meta">This is the localhost-only <code>cism.premium.dev</code> switch, not a purchase. It has no expiry and does nothing on the live site.</p>
      ${notice}
    </section>`;
  }
  const currency = CURRENCIES.includes(model.currency) ? model.currency : 'USD';
  const waitlist = model.waitlist && typeof model.waitlist === 'object' && model.waitlist.exam === EXAM.id ? model.waitlist : { status: '' };
  const note = waitlist.status;
  const email = model.userEmail ? esc(model.userEmail) : 'your account email';
  const messages = {
    joined: `You’re on the waitlist for the ${exam} exam pass. We’ll email ${email} when it launches.`,
    already: `You’re already on the waitlist for the ${exam} exam pass. We’ll email ${email} when it launches.`,
    guest: 'You have not joined yet. To get an email when it launches, <a href="#/account">sign in</a> and join the waitlist. Without an account we can’t email you.',
    error: 'That didn’t work, so you’re not on the waitlist yet. Check your connection and try again.',
    limited: 'Too many tries in the last hour, so you’re not on the waitlist yet. Try again later.',
    sent: `Check ${esc(waitlist.email || 'your email')} and open the link we sent, in this browser. You’re on the waitlist once you do; until then nothing is saved.`,
    'send-error': `We couldn’t send the email, so you’re not on the waitlist yet${waitlist.message ? ` (${esc(waitlist.message)})` : ''}. Check the address and try again in a minute.`
  };
  const price = esc(model.passPrice || '');
  const open = Boolean(price);
  const checkout = model.checkout || '';
  let action;
  if (open && (checkout === 'confirming' || checkout === 'slow')) {
    action = `<p id="checkout-status" data-announce>${checkout === 'confirming' ? 'Thanks. We’re confirming your payment…' : 'Your payment isn’t confirmed yet. This can take a few minutes. Don’t pay again: refresh the pass status, or write to <a href="mailto:hello@securitycertprep.com">hello@securitycertprep.com</a>.'}</p>
          ${checkout === 'slow' ? '<button class="btn" type="button" data-act="refresh-pass">Refresh pass status</button>' : ''}`;
  } else if (access.status === 'loading') {
    action = '<p class="meta">Checking your exam pass…</p>';
  } else if (access.status === 'error') {
    action = `<p class="meta">We couldn’t check whether you have an exam pass. Free practice still works.</p>
          <button class="btn" type="button" data-act="retry-pass">Try again</button>`;
  } else if (open) {
    const busy = checkout === 'busy';
    action = access.status === 'guest'
      ? '<button class="btn primary" type="button" data-act="sign-in-to-buy">Sign in to buy</button>'
      : `<form class="stack" data-act="buy-pass">
          <label class="check"><input type="checkbox" name="consent" value="yes" required${busy ? ' disabled' : ''}/> <span>I agree to the <a href="terms.html">terms of sale</a> and want my pass to start right away. I can still withdraw within 14 days and get a full refund.</span></label>
          <button class="btn primary" type="submit" id="buy-pass"${busy ? ' disabled aria-disabled="true"' : ''}>${busy ? 'Opening checkout…' : `Subscribe and pay ${price} per month`}</button>
          <p class="meta" id="checkout-status" data-announce>${{ already: 'You already have a subscription for this exam. Refresh the pass status.', error: 'Checkout didn’t open and you have not been charged. Try again in a minute.', limited: 'Too many tries in the last hour. You have not been charged. Try again later.' }[checkout] || ''}</p>
        </form>
        <p class="meta">Bought a pass already? <button class="linkish" type="button" data-act="refresh-pass">Refresh pass status</button></p>`;
  } else if (access.status === 'guest' && model.authEnabled && note !== 'guest') {
    // Guests join with an email only: the ticked box is their consent, the emailed link confirms the address.
    const busy = note === 'busy';
    action = `${note === 'sent' ? '' : `<form class="stack" data-act="waitlist-email">
          <label class="field">Email<input type="email" name="email" required autocomplete="email" maxlength="254"${busy ? ' disabled' : ''}/></label>
          <label class="check"><input type="checkbox" name="consent" value="yes" required${busy ? ' disabled' : ''}/> Email me when the ${exam} exam pass launches</label>
          <button class="btn primary" type="submit" id="join-waitlist"${busy ? ' disabled aria-disabled="true"' : ''}>${busy ? 'Sending…' : 'Join the waitlist'}</button>
          <p class="meta">We’ll email you a link to confirm. Opening it also creates a free account for that address; no password needed. You can delete the account, and with it your registration, at any time. <a href="privacy.html#waitlist">How we use your email</a></p>
        </form>`}
          <p class="meta" id="waitlist-status" tabindex="-1" data-announce>${messages[note] || ''}</p>
          <p class="meta">Already have an account? <button class="linkish" type="button" data-act="join-waitlist">Sign in to join</button></p>`;
  } else {
    const joined = note === 'joined' || note === 'already';
    action = `${access.status === 'guest' && !note ? '<p>Interested in the exam pass? Sign in first, then confirm here to receive a launch email.</p>' : ''}
          ${joined ? '' : `<button class="btn primary" type="button" id="join-waitlist" data-act="join-waitlist"${note === 'busy' ? ' disabled aria-disabled="true"' : ''}>${note === 'busy' ? 'Joining…' : access.status === 'guest' ? 'Sign in to join the waitlist' : 'Join the waitlist'}</button>`}
          <p class="meta" id="waitlist-status" tabindex="-1" data-announce>${messages[note] || ''}</p>
          ${access.status === 'none' ? '<p class="meta">Bought a pass already? <button class="linkish" type="button" data-act="refresh-pass">Refresh pass status</button></p>' : ''}`;
  }
  const options = CURRENCIES.map((code) => `<option value="${code}"${code === currency ? ' selected' : ''}>${CURRENCY_NAMES[code]}</option>`).join('');
  return `
    <section>
      ${open ? '' : '<p class="eyebrow">Coming soon</p>'}
      <h1>${exam} exam pass</h1>
      <p class="lede">${open ? 'Practice stays free. The exam pass adds full-length mocks and deeper analytics for one exam.' : 'Practice stays free. The planned exam pass adds full-length mocks and deeper analytics for one exam. Payments aren’t open yet: join the waitlist and we’ll tell you when they are.'}</p>
      <div class="split-2 pass-compare">
        <div class="panel">
          <h2>Free, always</h2>
          <ul class="ticks">
            <li>Every practice question with full explanations</li>
            <li>The daily ${DAILY_COUNT}-question quiz</li>
            <li>Quick ${QUICK_MOCK}-question timed mocks and mock history</li>
            <li>Mistake notebook and spaced repetition</li>
            <li>Study plan and daily coverage goals</li>
            <li>Accuracy, answer counts, coverage, streaks and timing</li>
            <li>Accuracy by domain and by topic, and your weakest domain</li>
            ${SCENE_EXAMS.includes('cism') ? '<li>One sample CISM workplace scene</li>' : ''}
          </ul>
        </div>
        <div class="panel pass-panel">
          <h2>Exam pass</h2>
          ${open ? `<p class="pass-price"><b>${price}</b> per month, including any VAT</p>
          <p class="meta">Renews every month until you cancel. Cancel online at any time. <a href="refunds.html">Full refund within 14 days</a>.</p>` : ''}
          <p class="meta">For one exam (${exam}).</p>
          ${open ? '' : '<p class="meta">Payments are not open yet. Joining the waitlist is free.</p>'}
          <ul class="ticks">
            <li>Full-length timed mocks at real exam length (${EXAM.questions} questions)</li>
            <li>Unseen quick and full-length mocks that skip questions you’ve answered</li>
            <li>Readiness score with estimates and labels for each domain</li>
            <li>Accuracy trend, your weakest topics ranked, and most-missed topics</li>
            <li>A personalised focus drill on your weakest areas</li>
            ${lessonsOf(EXAM.id).length ? `<li><a href="#/lessons">Lessons</a> with a running company case, real incidents and checklists (${lessonsOf(EXAM.id).length} lessons)</li>` : ''}
            ${SCENE_EXAMS.length ? `<li>The full set of interactive workplace scenes (${hasScenes ? `currently available for ${sceneNames} only` : `currently available for ${sceneNames} only — not yet for ${exam}`})</li>` : ''}
          </ul>
          ${endingNote}
          ${action}
          ${open ? `<div class="currency-pick">
            <label for="pass-currency">Currency</label>
            <select id="pass-currency">${options}</select>
          </div>` : ''}
        </div>
      </div>
      ${notice}
    </section>`;
}

/** The Feedback page: anyone can send a message; it goes to the feedback table (migration 008). */
export function viewFeedback(model) {
  const state = model.feedback || {};
  if (state.sent) {
    return `
    <section class="auth">
      <h1>Thanks, we got it.</h1>
      <p class="lede">We read every message.${state.replyTo ? ` If we need to know more, we’ll write to ${esc(state.replyTo)}.` : ''}</p>
      <div class="actions">
        <a class="btn primary" href="#/practice">Back to practice</a>
        <button class="btn ghost" type="button" data-act="feedback-again">Send more feedback</button>
      </div>
    </section>`;
  }
  const busy = state.busy ? 'disabled' : '';
  const kind = state.kind || (model.reportRef ? 'question' : 'idea');
  return `
    <section class="auth">
      <h1>Tell us what to fix or add.</h1>
      <p class="lede">Ideas, bugs, a question you think is wrong: we read every message.</p>
      ${model.reportRef ? `<p class="meta">About question ${esc(model.reportRef)} (${esc(model.exam.name)}). Tell us what’s wrong with it.</p>` : ''}
      ${state.error ? `<p class="toast">${esc(state.error)}</p>` : ''}
      <form class="stack auth-box feedback-form" data-act="feedback">
        <label class="field">What is it about?
          <select name="kind" ${busy}>${FEEDBACK_KINDS.map(([id, label]) => `<option value="${id}"${id === kind ? ' selected' : ''}>${label}</option>`).join('')}</select>
        </label>
        <label class="field">Your message
          <textarea name="message" rows="6" required minlength="3" maxlength="4000" placeholder="If it’s about a question, paste part of it so we can find it." ${busy}>${esc(state.message || '')}</textarea>
        </label>
        <label class="field">Your email (optional, only if you want a reply)
          <input type="email" name="email" autocomplete="email" maxlength="254" value="${esc(state.email ?? model.user?.email ?? '')}" ${busy}/>
        </label>
        <p class="fineprint">Along with your message we save the exam you had open (${esc(model.exam.name)})${model.user ? ' and your account' : ''}. Nothing else.</p>
        <button class="btn primary" type="submit" ${busy}>${state.busy ? 'Sending…' : 'Send feedback'}</button>
      </form>
    </section>`;
}
