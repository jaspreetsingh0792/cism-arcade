import { esc } from './format.js';

/* Charts are HTML and CSS so their type stays at reading size on a phone.
   Only the trend line is SVG, and it carries no text. */

export function hbars(rows, { max, suffix = '' } = {}) {
  const top = max || Math.max(1, ...rows.map((row) => row.value || 0));
  const items = rows.map((row) => {
    const pct = Math.max(0, Math.min(1, (row.value || 0) / top)) * 100;
    return `<li class="bar-row" style="--c:${row.color || 'var(--accent)'};--cd:${row.deep || row.color || 'var(--accent)'}">
      <span class="bar-label">${esc(row.label)}</span>
      <span class="bar-value">${esc(row.display ?? '')}${esc(suffix)}</span>
      <span class="bar-track" aria-hidden="true"><i style="width:${pct.toFixed(1)}%"></i></span>
    </li>`;
  }).join('');
  return `<ul class="bars">${items}</ul>`;
}

export function columns(rows, { color = 'var(--accent)' } = {}) {
  const max = Math.max(1, ...rows.map((row) => row.value || 0));
  const total = rows.reduce((sum, row) => sum + (row.value || 0), 0);
  const last = rows.length - 1;
  const cols = rows.map((row, i) => {
    const h = row.value ? Math.max(4, Math.round((row.value / max) * 100)) : 0;
    const tick = i === 0 || i === last || i === Math.floor(last / 2);
    return `<li title="${esc(row.title || row.label)}: ${esc(row.value || 0)}">
      <span class="col-n">${row.value ? esc(row.value) : ''}</span>
      <span class="col-bar" style="height:${h}%;background:${row.color || color}"></span>
      <span class="col-tick">${tick ? esc(row.label) : ''}</span>
    </li>`;
  }).join('');
  return `<ol class="cols" role="img" aria-label="Questions per day, last ${rows.length} days: ${total} in all">${cols}</ol>`;
}

export function lineChart(rows, { color = 'var(--accent)' } = {}) {
  const points = rows.map((row, i) => ({ ...row, i })).filter((row) => row.value != null);
  if (points.length < 3) return '';
  const n = Math.max(rows.length - 1, 1);
  const x = (i) => (i / n) * 100;
  const y = (value) => 4 + (1 - value) * 92;
  const d = points.map((point, index) => `${index ? 'L' : 'M'}${x(point.i).toFixed(2)} ${y(point.value).toFixed(2)}`).join(' ');
  const summary = points.map((point) => `${point.label} ${Math.round(point.value * 100)}%`).join(', ');
  return `<figure class="trend">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Accuracy by day: ${esc(summary)}">
      <line x1="0" x2="100" y1="${y(0.5)}" y2="${y(0.5)}" class="trend-grid" vector-effect="non-scaling-stroke"/>
      <path d="${d}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    </svg>
    <figcaption><span>${esc(rows[0]?.tick || '')}</span><span>50% line</span><span>${esc(rows[rows.length - 1]?.tick || '')}</span></figcaption>
  </figure>`;
}
