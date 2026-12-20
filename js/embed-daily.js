// The "question of the day" box other sites embed in an iframe (/embed/<exam>.html, built by
// scripts/build-pages.mjs). It shows question 1 of today's daily set, the same one as the daily
// email and the social post, and links to the full daily quiz.
import { CONFIG } from './config.js';
import { dailyPick, dayNumber } from './daily-pick.js';

const data = JSON.parse(document.getElementById('embed-data').textContent);
const LETTERS = ['A', 'B', 'C', 'D'];
const box = document.getElementById('box');
const esc = (text) => String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const theme = new URLSearchParams(location.search).get('theme');
if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;

async function today() {
  const [id] = dailyPick(data.order, dayNumber(), 1);
  const res = await fetch(`${CONFIG.supabaseUrl}/rest/v1/rpc/get_question`, {
    method: 'POST',
    headers: { apikey: CONFIG.supabaseAnonKey, authorization: `Bearer ${CONFIG.supabaseAnonKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ p_exam: data.exam, p_id: id })
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const q = await res.json();
  if (!q || !q.stem || !Array.isArray(q.options) || !Number.isInteger(q.answer)) throw new Error('empty');
  return q;
}

function render(q) {
  box.querySelector('.e-q').innerHTML = `
    <p class="e-stem">${esc(q.stem)}</p>
    <div class="e-opts">${q.options.map((o, i) => `<button type="button" data-i="${i}"><b>${LETTERS[i]}</b><span>${esc(o)}</span></button>`).join('')}</div>
    <div class="e-why" aria-live="polite"></div>`;
  box.querySelector('.e-opts').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-i]');
    if (!button || box.dataset.done) return;
    box.dataset.done = '1';
    const picked = Number(button.dataset.i);
    box.querySelectorAll('.e-opts button').forEach((b) => {
      b.disabled = true;
      const i = Number(b.dataset.i);
      if (i === q.answer) b.classList.add('ok');
      else if (i === picked) b.classList.add('no');
    });
    const right = picked === q.answer;
    box.querySelector('.e-why').innerHTML = `
      <p class="e-verdict ${right ? 'ok' : 'no'}">${right ? 'Correct.' : `Not quite. The best answer is ${LETTERS[q.answer]}.`}</p>
      ${q.explanation ? `<p>${esc(q.explanation)}</p>` : ''}
      ${q.trap ? `<p><strong>The trap:</strong> ${esc(q.trap)}</p>` : ''}`;
    window.umami?.track?.('embed-answer', { exam: data.exam, correct: right });
  });
}

today().then(render).catch(() => {
  box.querySelector('.e-q').innerHTML = `<p class="e-stem">Today’s question didn’t load. <a href="${data.link}" target="_blank" rel="noopener">Try today’s ${esc(data.examName)} questions on SecurityCertPrep</a>.</p>`;
});
