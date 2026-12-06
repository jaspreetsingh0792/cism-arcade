import { esc } from './format.js';

function svg(width, height, body) {
  return `<svg viewBox="0 0 ${width} ${height}" role="img" width="100%" height="${height}">${body}</svg>`;
}

export function donut(ratio, color, label) {
  const pct = ratio == null ? 0 : Math.max(0, Math.min(1, ratio));
  const r = 46;
  const c = 2 * Math.PI * r;
  const dash = pct * c;
  const text = ratio == null ? '—' : `${Math.round(pct * 100)}`;
  return svg(140, 140, `
    <title>${esc(label)} ${esc(text)}</title>
    <circle cx="70" cy="70" r="${r}" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="12"/>
    <circle cx="70" cy="70" r="${r}" fill="none" stroke="${color}" stroke-width="12"
      stroke-linecap="round" stroke-dasharray="${dash} ${c - dash}"
      transform="rotate(-90 70 70)"/>
    <text x="70" y="66" text-anchor="middle" fill="#F8F4FF" font-size="28" font-weight="700">${esc(text)}${ratio == null ? '' : '<tspan font-size="14">%</tspan>'}</text>
    <text x="70" y="88" text-anchor="middle" fill="#C4B5E0" font-size="11">${esc(label)}</text>
  `);
}

export function hbars(rows, { max, suffix = '' } = {}) {
  const width = 400;
  const labelW = 112;
  const rowH = 32;
  const height = Math.max(rowH, rows.length * rowH + 8);
  const top = max || Math.max(1, ...rows.map((row) => row.value || 0));
  const body = rows.map((row, i) => {
    const y = 8 + i * rowH;
    const w = Math.max(0, Math.min(1, (row.value || 0) / top)) * (width - labelW - 72);
    return `
      <text x="0" y="${y + 16}" fill="#EDE4FF" font-size="12">${esc(row.label)}</text>
      <rect x="${labelW}" y="${y + 4}" width="${width - labelW - 64}" height="14" rx="7" fill="rgba(255,255,255,.08)"/>
      <rect x="${labelW}" y="${y + 4}" width="${w}" height="14" rx="7" fill="${row.color || '#A78BFA'}"/>
      <text x="${width - 4}" y="${y + 16}" text-anchor="end" fill="#F8F4FF" font-size="13" font-weight="700">${esc(row.display ?? '')}${esc(suffix)}</text>
    `;
  }).join('');
  return svg(width, height, `<title>${esc(rows.map((row) => `${row.label} ${row.display ?? ''}`).join(', '))}</title>${body}`);
}

export function columns(rows, { color = '#A78BFA' } = {}) {
  const width = 400;
  const height = 180;
  const max = Math.max(1, ...rows.map((row) => row.value || 0));
  const gap = 8;
  const n = Math.max(rows.length, 1);
  const barW = (width - gap * (n + 1)) / n;
  const body = rows.map((row, i) => {
    const h = Math.round(((row.value || 0) / max) * 120);
    const x = gap + i * (barW + gap);
    const y = 136 - h;
    return `
      <rect x="${x}" y="${y}" width="${barW}" height="${Math.max(h, row.value ? 4 : 0)}" rx="5" fill="${row.color || color}"/>
      <text x="${x + barW / 2}" y="156" text-anchor="middle" fill="#C4B5E0" font-size="10">${esc(row.label)}</text>
      ${row.value ? `<text x="${x + barW / 2}" y="${y - 4}" text-anchor="middle" fill="#F8F4FF" font-size="10">${esc(row.value)}</text>` : ''}
    `;
  }).join('');
  return svg(width, height, `<title>Questions per day</title><line x1="0" y1="136" x2="${width}" y2="136" stroke="rgba(255,255,255,.15)"/>${body}`);
}

export function lineChart(rows, { color = '#FBBF24' } = {}) {
  const width = 400;
  const height = 180;
  const points = rows.map((row, i) => ({ ...row, i })).filter((row) => row.value != null);
  if (!points.length) {
    return svg(width, height, `<text x="16" y="90" fill="#C4B5E0" font-size="14">Accuracy by day shows up after your first attempts.</text>`);
  }
  const n = Math.max(rows.length - 1, 1);
  const x = (i) => 24 + (i / n) * (width - 48);
  const y = (value) => 24 + (1 - value) * 112;
  const d = points.map((point, index) => `${index ? 'L' : 'M'} ${x(point.i).toFixed(1)} ${y(point.value).toFixed(1)}`).join(' ');
  const dots = points.map((point) => `<circle cx="${x(point.i)}" cy="${y(point.value)}" r="4" fill="${color}"><title>${esc(point.label)} ${Math.round(point.value * 100)}%</title></circle>`).join('');
  const labels = rows.filter((_, i) => i % Math.ceil(rows.length / 6) === 0 || i === rows.length - 1)
    .map((row, _, arr) => {
      const i = rows.indexOf(row);
      return `<text x="${x(i)}" y="168" text-anchor="middle" fill="#C4B5E0" font-size="10">${esc(row.tick || '')}</text>`;
    }).join('');
  return svg(width, height, `
    <title>Accuracy trend</title>
    <line x1="24" y1="${y(1)}" x2="${width - 16}" y2="${y(1)}" stroke="rgba(255,255,255,.08)"/>
    <line x1="24" y1="${y(0.5)}" x2="${width - 16}" y2="${y(0.5)}" stroke="rgba(255,255,255,.08)"/>
    <line x1="24" y1="${y(0)}" x2="${width - 16}" y2="${y(0)}" stroke="rgba(255,255,255,.12)"/>
    <path d="${d}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round"/>
    ${dots}${labels}
  `);
}
