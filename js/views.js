import { domainById, DOMAINS, SEC_PER_QUESTION } from './domains.js';
import { clock, esc, humanTime, pctLabel } from './format.js';
import { columns, donut, hbars, lineChart } from './charts.js';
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

function domainColor(id) {
  return domainById(id)?.color || '#A78BFA';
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
  if (!domain.available && !domain.n) return 'No questions for this domain yet. Import a private bank you have the rights to use.';
  if (!domain.n) return `${domain.available} questions waiting. No attempts yet.`;
  if (domain.estimate == null) return `${domain.n} attempt${domain.n === 1 ? '' : 's'} — five are needed before an estimate.`;
  const confidence = { low: 'Low confidence', medium: 'Medium confidence', high: 'Higher confidence' }[domain.confidence] || 'Estimate';
  const coverage = domain.available ? `${domain.seen} of ${domain.available} questions seen` : 'no catalog coverage to measure';
  return `${confidence}. Recent accuracy, blended with coverage (${coverage}).`;
}

function paceText(mock) {
  if (mock.paceSec == null) return '—';
  const label = mock.paceSec >= 60
    ? `${(mock.paceSec / 60).toFixed(1)} min/q`
    : (mock.paceSec < 1 ? '<1s/q' : `${Math.round(mock.paceSec)}s/q`);
  return `${label} · ${mock.withinPace ? 'within' : 'slower than'} the 1.6 min exam pace`;
}

export function shell({ route, body, user, authEnabled, syncing, notice, migration, dialog }) {
  const current = route === 'session' ? 'practice' : route;
  const who = user ? (user.email || 'Signed in') : (authEnabled ? 'Sign in' : 'This browser');
  const nav = NAV.map(([id, label]) => {
    const href = id === 'home' ? '#/' : `#/${id}`;
    const on = current === id ? ' aria-current="page"' : '';
    return `<a href="${href}"${on}>${label}</a>`;
  }).join('');
  return `
    <div class="app">
      <header class="top">
        <a class="brand" href="#/">CISM Practice <em>unofficial</em></a>
        <a class="who" href="#/account">${esc(who)}${syncing ? ' · syncing' : ''}</a>
      </header>
      <p class="fineprint">Unofficial practice. Not affiliated with or endorsed by ISACA. CISM® is an ISACA trademark. Readiness figures are study estimates, not a prediction of the 200–800 exam scale.</p>
      ${notice ? `<p class="toast" id="notice">${esc(notice)}</p>` : '<p class="toast" id="notice" hidden></p>'}
      ${migration ? `<div class="banner"><p>This browser has guest progress that is not in your account yet.</p><button class="btn small primary" type="button" data-act="migrate">Save it to my account</button><button class="btn small ghost" type="button" data-act="dismiss-migrate">Not now</button></div>` : ''}
      <main id="main">${body}</main>
    </div>
    <nav class="tabbar">${nav}</nav>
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

export function viewHome(model) {
  const stats = model.stats;
  const topics = model.publicTopics.map((topic) => {
    const color = domainColor(topic.domain);
    const pct = topic.total ? Math.round((topic.seen / topic.total) * 100) : 0;
    return `<button class="panel" type="button" data-act="start" data-mode="drill" data-topic="${esc(topic.topic)}" data-domain="${topic.domain}" style="text-align:left;color:inherit;cursor:pointer;border:0">
      <div class="row" style="justify-content:space-between"><strong style="color:${color}">${esc(topic.topic)}</strong><span class="hint">${topic.seen}/${topic.total}</span></div>
      <div class="meter" style="--c:${color}"><i style="width:${pct}%"></i></div>
    </button>`;
  }).join('');
  const outline = DOMAINS.map((domain) => `
    <article class="domain" style="--c:${domain.color}">
      <div class="kicker">${domain.emoji} ${Math.round(domain.weight * 100)}% of the exam</div>
      <h3>${esc(domain.short)}</h3>
      <p class="hint">${esc(domain.name)}</p>
      <p class="hint" style="margin-top:6px">${model.domainCounts[domain.id] || 0} questions in your banks</p>
    </article>`).join('');
  return `
    <section class="section">
      <p class="kicker">Exam practice for the four CISM domains</p>
      <h1>Sit the question. Keep the reason.</h1>
      <p class="hint">Original questions, instant explanations, and a record of every attempt. The built-in bank is 103 Domain 1 items. Domains 2–4 are yours to add, privately, if you have the rights.</p>
      <div class="tiles">
        <div class="tile"><span class="kicker">Streak</span><b>${stats.streak.current}</b><span class="hint">day${stats.streak.current === 1 ? '' : 's'}</span></div>
        <div class="tile"><span class="kicker">Today</span><b>${stats.todayCount}</b><span class="hint">answered</span></div>
        <div class="tile"><span class="kicker">Accuracy</span><b>${pctLabel(stats.overall.accuracy)}</b><span class="hint">${stats.overall.n} attempts</span></div>
      </div>
      ${model.daily ? `<p class="hint" style="margin-top:10px">Published daily quiz streak: ${model.daily.streak} · ${model.daily.points} pts · ${model.daily.completed} days logged on this browser.</p>` : ''}
      ${model.resume ? `<div class="banner"><p>You have an unfinished ${esc(model.resume)}.</p><button class="btn small primary" type="button" data-act="resume">Resume</button><button class="btn small ghost" type="button" data-act="discard">Discard</button></div>` : ''}
    </section>
    <div class="stack">
      <button class="btn primary" type="button" data-act="start" data-mode="practice">Practice — instant feedback</button>
      <a class="btn rose" href="#/mock">Mock exam — real exam pace</a>
      <a class="btn" href="daily/today.html">Today’s published 5</a>
      <a class="btn teal" href="#/daily">Daily set inside the app</a>
      <a class="btn amber" href="#/dashboard">Open the dashboard</a>
    </div>
    <section class="section">
      <h2>Outline weight</h2>
      <p class="hint">Effective 3 November 2026. A full mock aims at this mix when the questions exist.</p>
      <div class="domain-grid" style="margin-top:10px">${outline}</div>
    </section>
    <section class="section">
      <h2>Domain 1 topics</h2>
      <p class="hint">A 10-question drill. Open Practice for the whole topic, missed questions, or spaced repetition.</p>
      <div class="stack">${topics}</div>
    </section>`;
}

export function viewPractice(model) {
  const topics = model.topics.map((topic) => `
    <div class="panel">
      <div class="row" style="justify-content:space-between">
        <strong>${esc(topic.topic)}</strong>
        <span class="hint">${topic.n} · ${esc(domainById(topic.domain)?.short || 'Untagged')}</span>
      </div>
      <div class="row" style="margin-top:8px">
        <button class="btn small primary" type="button" data-act="start" data-mode="drill" data-topic="${esc(topic.topic)}">Drill 10</button>
        <button class="btn small ghost" type="button" data-act="start" data-mode="practice" data-topic="${esc(topic.topic)}">All</button>
      </div>
    </div>`).join('');
  return `
    <section>
      <p class="kicker">Modes</p>
      <h1>Practice</h1>
      <p class="hint">${model.questionCount} questions available${model.includePrivate ? ', including private banks' : ', public bank only'}.</p>
      <label class="check hint" style="margin-top:10px"><input type="checkbox" id="include-private" ${model.includePrivate ? 'checked' : ''}/> Include my private banks</label>
      <div class="stack">
        <button class="btn primary" type="button" data-act="start" data-mode="practice">Practice all — untimed, instant feedback</button>
        <a class="btn rose" href="#/mock">Timed mock exam</a>
        <a class="btn teal" href="#/review">Review missed · ${model.missed}</a>
        <a class="btn amber" href="#/srs">Spaced repetition · ${model.srsReady} ready</a>
        <a class="btn" href="#/daily">Daily set of 5</a>
        <a class="btn ghost" href="#/drill">Filter a drill by domain</a>
      </div>
    </section>
    <section class="section">
      <h2>By topic</h2>
      <div class="list">${topics || '<p class="hint">No topics yet.</p>'}</div>
    </section>`;
}

export function viewMock(model) {
  const full = Math.min(150, model.questionCount);
  return `
    <section>
      <p class="kicker">Timed</p>
      <h1>Mock exam</h1>
      <p class="hint">The real exam is 150 questions in 240 minutes, about ${ (SEC_PER_QUESTION / 60).toFixed(1) } minutes each. Feedback waits until you submit. You can change an answer before Next. Unanswered questions are marked incorrect if you end or time out.</p>
      <label class="check hint" style="margin-top:10px"><input type="checkbox" id="include-private" ${model.includePrivate ? 'checked' : ''}/> Include my private banks (${model.questionCount} questions)</label>
      <div class="stack">
        <button class="btn rose" type="button" data-act="start-mock" data-preset="quick">Quick mock · 25 questions · 40:00</button>
        <button class="btn primary" type="button" data-act="start-mock" data-preset="full">Full mock · ${full} questions · ${clock(full * SEC_PER_QUESTION * 1000)}</button>
      </div>
      ${full < 150 ? `<p class="hint" style="margin-top:10px">The full set is shorter than 150 because your banks have ${model.questionCount} questions. The clock still uses 1.6 minutes each.</p>` : ''}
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
      <p class="kicker">Drill</p>
      <h1>Ten questions, one slice.</h1>
      <p class="hint">Instant feedback, same as practice. ${model.pool} questions match this filter.</p>
      <div class="stack">
        <label>Domain<select id="drill-domain">${domains}</select></label>
        <label>Topic<select id="drill-topic">${topics}</select></label>
        <button class="btn primary" type="button" data-act="start-drill" ${model.pool ? '' : 'disabled'}>Start drill</button>
      </div>
    </section>`;
}

export function viewReview(model) {
  return `
    <section>
      <p class="kicker">Missed</p>
      <h1>Review what you got wrong.</h1>
      <p class="hint">${model.missed ? `${model.missed} questions whose latest attempt was incorrect.` : 'Nothing in the miss pile. That is either a clean start or a clean sheet.'}</p>
      <div class="stack">
        <button class="btn teal" type="button" data-act="start" data-mode="review" ${model.missed ? '' : 'disabled'}>Review missed</button>
      </div>
    </section>`;
}

export function viewSrs(model) {
  return `
    <section>
      <p class="kicker">Spaced repetition</p>
      <h1>Due cards, then a few new ones.</h1>
      <p class="hint">${model.due} due for review. This session also introduces up to 10 new cards (${model.ready} in the queue). Misses in other modes are scheduled too. After you check an answer, rate it Again, Good, or Easy.</p>
      <div class="stack">
        <button class="btn amber" type="button" data-act="start" data-mode="srs" ${model.ready ? '' : 'disabled'}>Start session</button>
      </div>
    </section>`;
}

export function viewDaily(model) {
  return `
    <section>
      <p class="kicker">Daily</p>
      <h1>Five for today.</h1>
      <p class="hint">The published quiz lives at the same address every morning: <a href="daily/today.html">daily/today.html</a>, which opens <code>daily/day-N.html</code>. Answers there are stored with your other attempts.</p>
      <p class="hint" style="margin-top:8px">This in-app set is a stable five from your banks for ${esc(model.today)}. Retaking it records another attempt.</p>
      <div class="stack">
        <a class="btn rose" href="daily/today.html">Open today’s published page</a>
        <button class="btn primary" type="button" data-act="start" data-mode="daily">Start the in-app five</button>
      </div>
    </section>`;
}

export function viewSession(session, now) {
  if (session.phase === 'summary') return viewSummary(session);
  const question = currentQuestion(session);
  const locked = session.phase === 'feedback';
  const ok = locked && session.selected === question.answer;
  const color = domainColor(question.domain);
  const domain = domainById(question.domain);
  const options = question.options.map((option, index) => {
    let cls = 'opt';
    if (!locked && session.selected === index) cls += ' selected';
    if (locked && index === question.answer) cls += ' right';
    else if (locked && index === session.selected) cls += ' wrong';
    return `<button class="${cls}" type="button" data-act="pick" data-i="${index}" ${locked ? 'disabled' : ''}>
      <span class="letter">${letter(index)}</span><span>${esc(option)}</span></button>`;
  }).join('');
  const rationales = (question.rationales || []).map((text, index) =>
    text ? `<li><strong>${letter(index)}.</strong> ${esc(text)}</li>` : ''
  ).join('');
  const left = remainingMs(session, now);
  const actions = session.mode === 'mock'
    ? `<button class="btn rose" type="button" data-act="mock-next" ${session.selected == null ? 'disabled' : ''}>${session.index === session.questions.length - 1 ? 'Submit exam' : 'Next question'}</button>
       <button class="btn ghost" type="button" data-act="end-mock">End exam now</button>`
    : (locked
      ? (session.mode === 'srs'
        ? `<div class="row">
            <button class="btn bad" type="button" data-act="rate" data-grade="again">Again</button>
            <button class="btn good" type="button" data-act="rate" data-grade="good">Good</button>
            <button class="btn primary" type="button" data-act="rate" data-grade="easy">Easy</button>
          </div>`
        : `<button class="btn primary" type="button" data-act="next">${session.index === session.questions.length - 1 ? 'See results' : 'Next question'}</button>`)
      : `<button class="btn primary" type="button" data-act="check" ${session.selected == null ? 'disabled' : ''}>Check answer</button>`);
  return `
    <div class="progress">
      <div>
        <div class="kicker">${esc(session.label)}</div>
        <strong>Question ${session.index + 1} of ${session.questions.length}</strong>
      </div>
      ${left == null ? '' : `<div class="clock" id="clock">${clock(left)}</div>`}
    </div>
    <article class="paper" style="--accent:${color}">
      <div class="row">
        <span class="pill" style="background:${color};color:#1a1024">${domain ? domain.emoji + ' ' + esc(domain.short) : 'Untagged'}</span>
        ${question.topic ? `<span class="pill" style="background:#2a160c">${esc(question.topic)}</span>` : ''}
        ${question.style ? `<span class="pill" style="background:#2a160c">${esc(question.style)}</span>` : ''}
      </div>
      <div class="stem">${esc(question.stem)}</div>
    </article>
    <div class="stack">${options}</div>
    ${session.selections.length > 1 && !locked ? '<p class="hint" style="margin-top:8px">Answer changed. The first choice and the one you submit are both recorded.</p>' : ''}
    ${locked ? `<section class="feedback" style="margin-top:12px">
      <div class="verdict ${ok ? 'ok' : 'no'}">${ok ? 'That’s the best call.' : `The best answer is ${letter(question.answer)}.`}</div>
      <p style="margin-top:8px">${esc(question.explanation)}</p>
      ${question.hook ? `<div class="hook"><span>Memory hook</span>${esc(question.hook)}</div>` : ''}
      ${question.trap ? `<div class="trap"><span>Trap</span>${esc(question.trap)}</div>` : ''}
      ${rationales ? `<ul class="rationales">${rationales}</ul>` : ''}
    </section>` : ''}
    <div class="stack">${actions}</div>`;
}

function viewSummary(session) {
  const score = sessionScore(session);
  const used = session.finishedAt && session.startedAt ? session.finishedAt - session.startedAt : 0;
  const pace = score.total ? (used / 1000) / score.total : null;
  const within = pace != null && pace <= SEC_PER_QUESTION + 0.05;
  const review = session.questions.map((question, index) => {
    const attempt = session.log[index];
    const correct = Boolean(attempt?.correct);
    const skipped = Boolean(attempt?.skipped);
    const status = skipped ? 'Unanswered' : (correct ? 'Correct' : 'Not this one');
    return `<details class="miss" ${correct ? '' : 'open'}>
      <summary>Q${index + 1} · ${esc(question.topic || 'Question')} · ${status}</summary>
      <p style="margin-top:8px">${esc(question.stem)}</p>
      <p style="margin-top:8px"><strong>Best answer:</strong> ${letter(question.answer)}. ${esc(question.options[question.answer])}</p>
      ${attempt?.choiceText ? `<p><strong>You chose:</strong> ${esc(attempt.choiceText)}</p>` : ''}
      <p style="margin-top:8px">${esc(question.explanation)}</p>
      ${question.hook ? `<div class="hook"><span>Memory hook</span>${esc(question.hook)}</div>` : ''}
      ${question.trap ? `<div class="trap"><span>Trap</span>${esc(question.trap)}</div>` : ''}
    </details>`;
  }).join('');
  return `
    <section>
      <p class="kicker">${esc(session.label)}</p>
      <h1>Results</h1>
      <div class="score">${score.correct}/${score.total}</div>
      <p>${pctLabel(score.accuracy)} · ${score.skipped ? `${score.skipped} unanswered, counted incorrect` : 'every question answered'}</p>
      ${session.mode === 'mock' ? `<p class="hint" style="margin-top:8px">Time ${clock(used)} of ${clock(session.allottedMs || 0)}. Pace ${pace == null ? '—' : (pace >= 60 ? (pace / 60).toFixed(1) + ' min/q' : Math.round(pace) + 's/q')} — ${within ? 'within' : 'slower than'} the 1.6 min exam pace.</p>` : ''}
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
    <article class="domain" style="--c:${domain.color}">
      <div class="kicker">${domain.emoji} ${esc(domain.short)} · ${Math.round(domain.weight * 100)}% of the exam</div>
      <div class="estimate">${domain.estimate == null ? '—' : domain.estimate}</div>
      <p>${readinessNote(domain)}</p>
      <p class="hint" style="margin-top:6px">Accuracy ${pctLabel(domain.accuracy)} · ${domain.n} attempts · median ${humanTime(domain.medianMs)}</p>
      <div class="meter"><i style="width:${domain.accuracy == null ? 0 : Math.round(domain.accuracy * 100)}%"></i></div>
    </article>`).join('');
  const topicRows = stats.byTopic.slice(0, 12).map((topic) => ({
    label: topic.topic.slice(0, 14),
    value: topic.accuracy == null ? 0 : Math.round(topic.accuracy * 100),
    display: topic.n ? pctLabel(topic.accuracy) : '—',
    color: topic.accuracy == null ? '#6b6280' : topic.accuracy >= 0.75 ? '#34d399' : topic.accuracy >= 0.5 ? '#FBBF24' : '#FB7185'
  }));
  const dayBars = stats.days.map((day) => ({
    label: day.date.slice(8),
    value: day.n,
    color: '#A78BFA'
  }));
  const trend = stats.days.map((day) => ({
    label: day.date,
    tick: day.date.slice(5),
    value: day.n ? day.accuracy : null
  }));
  const areaList = (rows, empty) => rows.length
    ? rows.map((topic) => `<div class="statline"><span>${esc(topic.topic)}</span><strong>${pctLabel(topic.accuracy)} · ${topic.n}</strong></div>`).join('')
    : `<p class="hint">${empty}</p>`;
  const misses = stats.mistakes.repeatedMisses.map((miss) => `
    <article class="panel">
      <div class="kicker">${miss.count} miss${miss.count === 1 ? '' : 'es'} · ${esc(miss.topic || 'Question')}</div>
      <p>${esc(miss.stem || miss.questionId)}</p>
      ${miss.choiceText ? `<p class="hint" style="margin-top:6px">Last wrong choice: ${esc(miss.choiceText)}</p>` : ''}
      ${miss.trap ? `<div class="trap"><span>Trap</span>${esc(miss.trap)}</div>` : ''}
    </article>`).join('');
  const distractors = stats.mistakes.distractors.map((row) =>
    `<div class="statline"><span>${esc(row.text.slice(0, 140))}</span><strong>${row.count}</strong></div>`
  ).join('');
  const mocks = stats.mocks.map((mock) => `
    <article class="panel">
      <div class="kicker">${esc(mock.label || 'Mock')} · ${esc((mock.finishedAt || '').slice(0, 10))}</div>
      <h3>${mock.correct}/${mock.questionCount} · ${pctLabel(mock.accuracy)}</h3>
      <p class="hint">${paceText(mock)}. Clock ${humanTime(mock.timeMs)} of ${humanTime(mock.allottedMs)}.</p>
    </article>`).join('');
  const slow = stats.slowestTopics.map((topic) =>
    `<div class="statline"><span>${esc(topic.topic)}</span><strong>${humanTime(topic.medianMs)} median</strong></div>`
  ).join('');
  return `
    <section>
      <p class="kicker">${esc(stats.readiness.label)}</p>
      <h1>${stats.readiness.overall == null ? 'Not enough yet' : stats.readiness.overall}</h1>
      <p>Overall study readiness across domains that have an estimate (${stats.readiness.domainsPracticed} of 4). Weights follow the exam outline and are renormalized over the domains you have actually practiced. This is not an ISACA scaled score.</p>
      <div class="callout"><strong>Estimate, not a prediction</strong> ISACA reports the real exam on a 200–800 scale. Nothing here forecasts that number. Five attempts in a domain unlock a rough study estimate; more attempts and broader coverage raise confidence.</div>
    </section>
    <section class="section domain-grid">${domains}</section>
    <section class="section split">
      <article class="panel" style="display:grid;justify-items:center">
        ${donut(stats.overall.accuracy, '#A78BFA', 'Accuracy')}
        <p class="hint">${stats.overall.correct} correct of ${stats.overall.n}</p>
      </article>
      <article class="panel">
        <h2>Time</h2>
        <div class="statline"><span>Median</span><strong>${humanTime(stats.timing.medianMs)}</strong></div>
        <div class="statline"><span>Average</span><strong>${humanTime(stats.timing.avgMs)}</strong></div>
        <div class="statline"><span>Median when correct</span><strong>${humanTime(stats.timing.medianCorrectMs)}</strong></div>
        <div class="statline"><span>Median when wrong</span><strong>${humanTime(stats.timing.medianWrongMs)}</strong></div>
        <p class="hint" style="margin-top:8px">${timingSentence(stats.timing)} Exam pace is 1.6 min (96s) per question.</p>
      </article>
    </section>
    <section class="section">
      <h2>Accuracy by day</h2>
      <div class="chart">${lineChart(trend)}</div>
    </section>
    <section class="section">
      <h2>Questions per day</h2>
      <p class="hint">Last 14 days. Streak ${stats.streak.current} (longest ${stats.streak.longest}).</p>
      <div class="chart">${columns(dayBars)}</div>
    </section>
    <section class="section">
      <h2>Accuracy by topic</h2>
      ${topicRows.length ? `<div class="chart">${hbars(topicRows, { max: 100 })}</div>` : '<p class="hint">Topics appear after the first attempt.</p>'}
    </section>
    <section class="section split">
      <article class="panel"><h2>Stronger</h2>${areaList(stats.areas.strong, 'Needs at least 3 attempts in a topic, at 70% or better.')}</article>
      <article class="panel"><h2>Weaker</h2>${areaList(stats.areas.weak, 'Needs at least 3 attempts in a topic under 80%.')}</article>
    </section>
    <section class="section">
      <h2>Slowest topics</h2>
      <div class="panel">${slow || '<p class="hint">Needs at least 3 timed attempts in a topic.</p>'}</div>
    </section>
    <section class="section">
      <h2>Mistake patterns</h2>
      <p class="hint">${stats.mistakes.changed} answer${stats.mistakes.changed === 1 ? '' : 's'} changed before submit${stats.mistakes.changed ? `, ${pctLabel(stats.mistakes.changedAccuracy)} of those correct` : ''}.</p>
      <div class="list" style="margin-top:10px">${misses || '<p class="hint">Repeated misses show up here, with the trap you keep meeting.</p>'}</div>
      ${distractors ? `<h3 style="margin-top:14px">Wrong choices you pick most</h3><div class="panel">${distractors}</div>` : ''}
    </section>
    <section class="section">
      <h2>Mock exam history</h2>
      <div class="list">${mocks || '<p class="hint">No finished mocks yet. A quick mock is 25 questions and 40 minutes.</p>'}</div>
    </section>`;
}

export function viewBanks(model) {
  const banks = model.banks.map((bank) => `
    <article class="panel">
      <h3>${esc(bank.name)}</h3>
      <p class="hint">${bank.questions.length} private questions · ${esc((bank.createdAt || '').slice(0, 10))}</p>
      <div class="row" style="margin-top:8px">
        <button class="btn small primary" type="button" data-act="practice-bank" data-bank="${esc(bank.id)}">Practice</button>
        <button class="btn small ghost" type="button" data-act="delete-bank" data-bank="${esc(bank.id)}">Delete</button>
      </div>
    </article>`).join('');
  const errors = model.importErrors.slice(0, 8).map((error) => `<li>${esc(error)}</li>`).join('');
  return `
    <section>
      <p class="kicker">Question banks</p>
      <h1>Bring your own.</h1>
      <aside class="rights">
        <strong>Only import questions you have the right to use.</strong>
        <p style="margin-top:6px">Imported banks stay on this browser, or in your account if you are signed in. This app never publishes or shares them. Do not import ISACA QAE items, Review Manual text, course banks, or exam dumps.</p>
      </aside>
      <div class="stack">
        <label>Bank name (optional)<input id="bank-name" type="text" maxlength="80" placeholder="My notes"/></label>
        <label>CSV or JSON file<input class="file" id="bank-file" data-act="import-bank" type="file" accept=".csv,.json,text/csv,application/json"/></label>
        <div class="row">
          <a class="btn small ghost" href="data/sample-bank.csv" download>Sample CSV</a>
          <a class="btn small ghost" href="data/sample-bank.json" download>Sample JSON</a>
        </div>
      </div>
      ${errors ? `<ul class="errors">${errors}</ul>` : ''}
      <details class="panel" style="margin-top:14px">
        <summary><strong>Schema</strong></summary>
        <p class="hint" style="margin-top:8px">CSV columns: stem, option_a, option_b, option_c, option_d, answer, and optionally explanation, rationale_a–d, domain (1–4 or a name), tags (split on |), topic, source, trap, hook, id. answer is A–D, 1–4, or the exact option text.</p>
        <p class="hint" style="margin-top:8px">JSON is a questions array, or { "name", "questions": [...] }. Each question needs stem, options (four strings, or A–D), and answer. JSON numbers are 0–3. Letters A–D work in both formats.</p>
      </details>
    </section>
    <section class="section">
      <h2>Public bank</h2>
      <p class="hint">${model.publicCount} original Domain 1 questions ship with the app. They are not from the ISACA QAE or Review Manual.</p>
    </section>
    <section class="section">
      <h2>Private banks</h2>
      <div class="list">${banks || '<p class="hint">None yet. The sample file is a safe thing to try — it is original template text, not exam content.</p>'}</div>
    </section>
    <section class="section">
      <h2>Your data</h2>
      <p class="hint">Export is attempts, mock history, spaced-repetition state, and private banks. It does not include the public bank.</p>
      <div class="stack">
        <button class="btn primary" type="button" data-act="export">Download my data</button>
        <label>Restore a data export<input class="file" id="restore-file" data-act="restore" type="file" accept=".json,application/json"/></label>
      </div>
    </section>`;
}

export function viewAccount(model) {
  if (!model.authEnabled) {
    return `
      <section>
        <p class="kicker">Account</p>
        <h1>Saved in this browser.</h1>
        <p>Accounts are not configured on this copy, so nothing here can sign you in. Practice, stats, and private banks still work. They stay in local storage on this device until you add a free Supabase project.</p>
        <div class="panel" style="margin-top:14px">
          <p>The owner fills <code>js/config.js</code> with a project URL and the anon key, then runs <code>supabase/migrations/001_init.sql</code>. The anon key is public. Row Level Security is what keeps banks private. Steps are in the README.</p>
        </div>
        <div class="stack">
          <button class="btn ghost" type="button" data-act="clear-guest">Erase this browser’s data</button>
        </div>
      </section>`;
  }
  if (!model.user) {
    return `
      <section>
        <p class="kicker">Account</p>
        <h1>Sign in to keep progress.</h1>
        <p class="hint">Email a magic link, or use GitHub or Google if those providers are turned on in the Supabase project. Guest progress can move onto the account after you sign in.</p>
        ${model.accountMessage ? `<p class="toast">${esc(model.accountMessage)}</p>` : ''}
        <form class="stack" data-act="magic">
          <label>Email<input type="email" name="email" required autocomplete="email" placeholder="you@example.com"/></label>
          <button class="btn primary" type="submit">Email me a sign-in link</button>
        </form>
        <div class="stack">
          <button class="btn ghost" type="button" data-act="oauth" data-provider="github">Continue with GitHub</button>
          <button class="btn ghost" type="button" data-act="oauth" data-provider="google">Continue with Google</button>
        </div>
      </section>`;
  }
  return `
    <section>
      <p class="kicker">Signed in</p>
      <h1>${esc(model.user.email || 'Account')}</h1>
      <p class="hint">Attempts and private banks sync to your Supabase project. This browser also keeps a copy so a blip doesn’t eat a session.</p>
      ${model.accountMessage ? `<p class="toast">${esc(model.accountMessage)}</p>` : ''}
      ${model.migration ? `<div class="panel" style="margin-top:12px">
        <p>Guest data on this browser is not all in the account yet (${model.migration.attempts.length} attempts, ${model.migration.banks.length} banks).</p>
        <label class="check" style="margin-top:8px"><input id="clear-guest" type="checkbox" checked/> Remove the browser-only copy after saving</label>
        <button class="btn primary" type="button" data-act="migrate" style="margin-top:8px">Save guest data to this account</button>
      </div>` : ''}
      <div class="stack">
        <button class="btn ghost" type="button" data-act="sign-out">Sign out</button>
        <button class="btn bad" type="button" data-act="delete-cloud">Delete my cloud data</button>
      </div>
    </section>`;
}
