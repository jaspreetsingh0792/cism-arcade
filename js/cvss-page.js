// The CVSS calculator page (tools/cvss-calculator.html): radios or a pasted vector in, score out.
// The current vector is kept in the address (#CVSS:3.1/...), so a result can be shared or bookmarked.
import { METRICS, baseScore, parseVector, vectorString } from './cvss.js';

const form = document.getElementById('cvss');
const $ = (id) => document.getElementById(id);

function current() {
  return Object.fromEntries(METRICS.map((m) => [m.id, form.elements[m.id].value]));
}

function show(metrics, { updateHash = true } = {}) {
  for (const m of METRICS) form.elements[m.id].value = metrics[m.id];
  const r = baseScore(metrics);
  const vector = vectorString(metrics);
  $('cvss-score').textContent = r.score.toFixed(1);
  $('cvss-severity').textContent = r.severity;
  $('cvss-severity').dataset.sev = r.severity;
  $('cvss-impact').textContent = r.impact.toFixed(1);
  $('cvss-expl').textContent = r.exploitability.toFixed(1);
  $('cvss-vector').textContent = vector;
  if (updateHash) history.replaceState(null, '', `#${vector}`);
}

function fromHash() {
  const metrics = parseVector(decodeURIComponent(location.hash.slice(1)));
  if (metrics) show(metrics, { updateHash: false });
}

let tracked = false;
form.addEventListener('change', (event) => {
  if (event.target.id === 'cvss-input') return;
  $('cvss-error').textContent = '';
  show(current());
  // One event per page view, so Umami counts people using the calculator, not clicks.
  if (!tracked) { tracked = true; window.umami?.track?.('tool-cvss-use'); }
});

$('cvss-input').addEventListener('input', (event) => {
  const text = event.target.value.trim();
  if (!text) { $('cvss-error').textContent = ''; return; }
  const metrics = parseVector(text);
  $('cvss-error').textContent = metrics ? '' : 'That is not a complete CVSS v3.1 base vector yet: it needs AV, AC, PR, UI, S, C, I and A once each.';
  if (metrics) {
    show(metrics);
    if (!tracked) { tracked = true; window.umami?.track?.('tool-cvss-use'); }
  }
});
form.addEventListener('submit', (event) => event.preventDefault());

window.addEventListener('hashchange', fromHash);
fromHash();
