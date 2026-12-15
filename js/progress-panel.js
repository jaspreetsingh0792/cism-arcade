import { lineChart } from './charts.js';
import { EXAM } from './domains.js';
import { esc, pctLabel } from './format.js';
import { LABEL_TEXT, MIN_ANSWERS } from './mastery.js';

function dstyle(domain) {
  return domain?.color ? `--c:${domain.color};--cd:${domain.deep || domain.color}` : '--c:var(--muted);--cd:var(--muted)';
}

function tick(date) {
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function domainRows(domains) {
  return domains.map((domain) => {
    const text = domain.label ? LABEL_TEXT[domain.label] : `Need ${MIN_ANSWERS - domain.n} more`;
    const kind = domain.label || 'pending';
    return `<li style="${dstyle(domain)}">
      <span class="dot" aria-hidden="true"></span>
      <span class="mastery-name">${esc(domain.short)}</span>
      <span class="tag tag-${esc(kind)}">${esc(text)}</span>
      <span class="mastery-score">${pctLabel(domain.accuracy)}</span>
      <span class="meta">${domain.n} answer${domain.n === 1 ? '' : 's'}</span>
    </li>`;
  }).join('');
}

function detail(progress) {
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
    <ul class="mastery">${domainRows(progress.domains)}</ul>
    <h3>Readiness</h3>
    <p class="readiness-score">${progress.readiness.score == null ? 'Not enough yet' : progress.readiness.score}</p>
    <p class="meta">${esc(progress.readiness.caveat)} ${esc(EXAM.scoreLine)}</p>
    <h3>Accuracy trend</h3>
    ${trend || `<p class="meta">A line appears after answers on three different days. Each point is your accuracy up to that day, with newer answers counting more.</p>`}
    <h3>Most-missed topics</h3>
    ${missed ? `<ul class="missed-topics">${missed}</ul>` : '<p class="meta">Topics you miss at least twice show up here.</p>'}
    ${drill}
  </div>`;
}

function waitlist() {
  return `<div class="waitlist" id="analytics-waitlist" tabindex="-1">
    <h3>Full analytics are coming soon</h3>
    <p>Strong, On track, and Focus area labels, the readiness estimate, the accuracy trend, most-missed topics, and the focus drill will be a paid feature. This page does not take payment.</p>
    <p>Join the waitlist by emailing <a href="mailto:hello@securitycertprep.com?subject=Analytics%20waitlist">hello@securitycertprep.com</a> with the exam you are studying. We will write when you can buy it.</p>
  </div>`;
}

/**
 * New block on the existing Stats dashboard. The free Stats view above it is unchanged.
 * Free visitors see an overall score and their weakest domain; the rest is blurred.
 */
export function progressSection(model) {
  const progress = model.progress;
  if (!progress) return '';
  const exam = esc(EXAM.name);
  if (!progress.n) {
    return `<section class="panel span2 progress-panel" id="my-progress" aria-labelledby="my-progress-title">
      <h2 id="my-progress-title">My progress</h2>
      <p>No ${exam} answers yet. Each one you submit is saved in this browser, and in your account when you are signed in. A domain is labelled only after ${MIN_ANSWERS} distinct answers.</p>
    </section>`;
  }
  const overall = `<div class="kpi">
    <span class="kpi-label">Overall score</span>
    <b class="kpi-value">${pctLabel(progress.accuracy)}</b>
    <span class="kpi-sub">${progress.correct} of ${progress.n} correct</span>
  </div>`;
  if (model.premium) {
    const ready = progress.readiness.score == null ? '—' : String(progress.readiness.score);
    return `<section class="panel span2 progress-panel" id="my-progress" aria-labelledby="my-progress-title">
      <div class="head-row"><h2 id="my-progress-title">My progress</h2><span class="meta">${exam} · your answers only</span></div>
      <p class="meta">Recent first attempts count more than older ones. A domain needs ${MIN_ANSWERS} distinct answers before it is labelled Strong, On track, or Focus area.</p>
      <div class="progress-kpis">${overall}<div class="kpi">
        <span class="kpi-label">Readiness</span>
        <b class="kpi-value">${ready}</b>
        <span class="kpi-sub">${progress.readiness.domainsUsed} of ${progress.readiness.domainsTotal} domains</span>
      </div></div>
      ${detail(progress)}
      <div class="progress-delete"><button class="btn small ghost danger" type="button" data-act="delete-progress">Delete my progress data</button></div>
    </section>`;
  }
  const weak = progress.weakest;
  const weakValue = weak ? esc(weak.short) : '—';
  const weakSub = weak
    ? `${pctLabel(weak.accuracy)} · ${weak.n} answer${weak.n === 1 ? '' : 's'}`
    : 'Answer a domain to see it';
  return `<section class="panel span2 progress-panel" id="my-progress" aria-labelledby="my-progress-title">
    <div class="head-row"><h2 id="my-progress-title">My progress</h2><span class="meta">${exam} · your answers only</span></div>
    <p class="meta">Your score and weakest domain are free. Domain labels, readiness, the trend, most-missed topics, and a focus drill are part of full analytics.</p>
    <div class="progress-kpis">${overall}<div class="kpi">
      <span class="kpi-label">Weakest domain</span>
      <b class="kpi-value">${weakValue}</b>
      <span class="kpi-sub">${weakSub}</span>
    </div></div>
    <div class="progress-locked" inert aria-hidden="true">${detail(progress)}</div>
    <a class="btn primary" href="#analytics-waitlist">Unlock full analytics</a>
    ${waitlist()}
    <div class="progress-delete"><button class="btn small ghost danger" type="button" data-act="delete-progress">Delete my progress data</button></div>
  </section>`;
}
