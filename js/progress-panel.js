import { lineChart } from './charts.js';
import { EXAM } from './domains.js';
import { esc, pctLabel } from './format.js';
import { LABEL_TEXT, MIN_ANSWERS } from './mastery.js';
import { AREA_KIND, AREA_TEXT } from './study-areas.js';

/** 'open', 'checking', 'error' or 'locked'; the same rule as gate() in views.js. */
function gateOf(model) {
  if (model.premium || model.access?.premium) return 'open';
  const status = model.access?.status;
  return status === 'loading' ? 'checking' : status === 'error' ? 'error' : 'locked';
}

function dstyle(domain) {
  return domain?.color ? `--c:${domain.color};--cd:${domain.deep || domain.color}` : '--c:var(--muted);--cd:var(--muted)';
}

function tick(date) {
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** The study model's labels replace the simple ones when they are there, so a domain never has two. */
function domainRows(domains, areas) {
  return domains.map((domain) => {
    const area = areas?.find((a) => a.id === domain.id)?.label;
    const text = AREA_TEXT[area] || (domain.label ? LABEL_TEXT[domain.label] : `Need ${MIN_ANSWERS - domain.n} more`);
    const kind = AREA_KIND[area] || domain.label || 'pending';
    return `<li style="${dstyle(domain)}">
      <span class="dot" aria-hidden="true"></span>
      <span class="mastery-name">${esc(domain.short)}</span>
      <span class="tag tag-${esc(kind)}">${esc(text)}</span>
      <span class="mastery-score">${pctLabel(domain.accuracy)}</span>
      <span class="meta">${domain.n} answer${domain.n === 1 ? '' : 's'}</span>
    </li>`;
  }).join('');
}

function detail(progress, areas) {
  const first = progress.trend.findIndex((row) => row.accuracy != null);
  const trendRows = first < 0 ? [] : progress.trend.slice(first);
  const trend = lineChart(trendRows.map((row) => ({
    label: row.date,
    tick: tick(row.date),
    value: row.accuracy
  })));
  const missed = progress.missedTopics.map((topic) =>
    `<li><span>${esc(topic.topic)}</span><strong>${topic.misses} missed of ${topic.n}</strong></li>`
  ).join('');
  const drill = progress.focusCount
    ? `<button class="btn primary" type="button" data-act="focus-practice">Practice my focus areas</button>`
    : `<button class="btn" type="button" disabled>Practice my focus areas</button><p class="meta">Miss a question, or answer ${MIN_ANSWERS} in a domain, and this draws a set from the weakest ones.</p>`;
  return `<div class="progress-detail">
    <h3>Domains</h3>
    <ul class="mastery">${domainRows(progress.domains, areas)}</ul>
    <h3>Accuracy trend</h3>
    ${trend || `<p class="meta">A line appears after answers on three different days. Each point is your accuracy up to that day, with newer answers counting more.</p>`}
    <h3>Most-missed topics</h3>
    ${missed ? `<ul class="missed-topics">${missed}</ul>` : '<p class="meta">Topics you miss at least twice show up here.</p>'}
    ${drill}
  </div>`;
}


/**
 * Static stand-in for the locked analytics: the same shape as the real panel, with made-up
 * example values. It never contains the visitor's own numbers; it is inert and hidden from
 * assistive technology, and the link to the pass sits outside it.
 */
const PREVIEW = `<div class="progress-locked" inert aria-hidden="true">
    <div class="progress-detail">
      <h3>Domains</h3>
      <ul class="mastery">
        <li style="--c:var(--muted);--cd:var(--muted)"><span class="dot"></span><span class="mastery-name">Domain A</span><span class="tag tag-strong">Strong</span><span class="mastery-score">84%</span><span class="meta">24 answers</span></li>
        <li style="--c:var(--muted);--cd:var(--muted)"><span class="dot"></span><span class="mastery-name">Domain B</span><span class="tag tag-on-track">On track</span><span class="mastery-score">71%</span><span class="meta">18 answers</span></li>
        <li style="--c:var(--muted);--cd:var(--muted)"><span class="dot"></span><span class="mastery-name">Domain C</span><span class="tag tag-focus">Focus area</span><span class="mastery-score">52%</span><span class="meta">15 answers</span></li>
      </ul>
      <h3>Accuracy trend</h3>
      <p class="meta">Example chart</p>
      <h3>Most-missed topics</h3>
      <ul class="missed-topics"><li><span>Example topic</span><strong>3 missed of 7</strong></li></ul>
    </div>
  </div><!-- /progress-locked -->`;

/**
 * "My progress" on the Stats dashboard. Overall score and weakest domain are free.
 * Domain labels, the trend, most-missed topics and the focus drill come with the exam pass.
 */
export function progressSection(model) {
  const progress = model.progress;
  if (!progress) return '';
  const exam = esc(EXAM.name);
  const g = gateOf(model);
  const remove = '<div class="progress-delete"><button class="btn small ghost danger" type="button" data-act="delete-progress">Delete my progress data</button></div>';
  const status = g === 'checking'
    ? '<p class="meta" role="status">Checking your exam pass…</p>'
    : g === 'error'
      ? '<p class="meta">We couldn’t check your exam pass. Free stats still work. <button class="btn small" type="button" data-act="retry-pass">Try again</button></p>'
      : '';
  if (!progress.n) {
    return `<section class="panel span2 progress-panel" id="my-progress" aria-labelledby="my-progress-title">
      <h2 id="my-progress-title">My progress</h2>
      <p>No ${exam} answers yet. Each one you submit is saved in this browser, and in your account when you are signed in. A domain is labelled only after ${MIN_ANSWERS} distinct answers.</p>
      ${g === 'locked' ? `<p class="meta">Readiness, domain labels and the accuracy trend come with the ${exam} exam pass. <a href="#/pass" data-track="pass-discovery" data-source="stats-empty" data-exam="${EXAM.id}">See the exam pass</a></p>` : status}
      ${remove}
    </section>`;
  }
  const overall = `<div class="kpi">
    <span class="kpi-label">Overall score</span>
    <b class="kpi-value">${pctLabel(progress.accuracy)}</b>
    <span class="kpi-sub">${progress.correct} of ${progress.n} correct</span>
  </div>`;
  const weak = progress.weakest;
  const weakest = `<div class="kpi">
      <span class="kpi-label">Weakest domain</span>
      <b class="kpi-value">${weak ? esc(weak.short) : '—'}</b>
      <span class="kpi-sub">${weak ? `${pctLabel(weak.accuracy)} · ${weak.n} answer${weak.n === 1 ? '' : 's'}` : 'Answer a domain to see it'}</span>
    </div>`;
  if (g === 'open') {
    const areas = model.studyOn ? model.study?.areas?.areas : null;
    return `<section class="panel span2 progress-panel" id="my-progress" aria-labelledby="my-progress-title">
      <div class="head-row"><h2 id="my-progress-title">My progress</h2><span class="meta">${exam} · your answers only</span></div>
      <p class="meta">Recent first attempts count more than older ones. A domain needs ${MIN_ANSWERS} distinct answers before it is labelled ${areas ? 'Strong, Borderline or Weak' : 'Strong, On track, or Focus area'}.</p>
      <div class="progress-kpis">${overall}${weakest}</div>
      ${detail(progress, areas)}
      ${remove}
    </section>`;
  }
  return `<section class="panel span2 progress-panel" id="my-progress" aria-labelledby="my-progress-title">
    <div class="head-row"><h2 id="my-progress-title">My progress</h2><span class="meta">${exam} · your answers only</span></div>
    <p class="meta">Your score and weakest domain are free. Domain labels, the accuracy trend, most-missed topics and a focus drill are part of the ${exam} exam pass.</p>
    <div class="progress-kpis">${overall}${weakest}</div>
    ${g === 'locked' ? `${PREVIEW}
    <a class="btn primary" href="#/pass" data-track="paywall-click" data-feature="analytics" data-exam="${EXAM.id}">Unlock full analytics with the ${exam} exam pass</a>` : status}
    ${remove}
  </section>`;
}
