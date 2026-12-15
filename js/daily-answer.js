// daily/answer.html: the page an answer button in the daily email opens.
// ?exam=cisa&id=cisa-d1-001&pick=C. Loads that one question with get_question()
// (supabase/migrations/003_question_api.sql) and shows the verdict, explanation, trap and hook.
import { CONFIG } from './config.js';
import { EXAMS } from './domains.js';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const esc = (text) => String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function answerView(exam, q, pick, here) {
  const picked = LETTERS.indexOf(pick);
  const locked = picked >= 0 && picked < q.options.length;
  const ok = locked && picked === q.answer;
  const options = q.options.map((text, i) => {
    let cls = 'd-opt';
    if (locked && i === q.answer) cls += ' right';
    else if (locked && i === picked) cls += ' wrong';
    else if (locked) cls += ' dim';
    const tag = locked && i === q.answer ? '<span class="d-tag">✓ Best answer</span>' : (locked && i === picked ? '<span class="d-tag">✗ Your pick</span>' : '');
    const inner = `<span class="d-letter">${LETTERS[i]}</span><span class="d-opt-text">${tag}${esc(text)}</span>`;
    if (locked) return `<div class="${cls}">${inner}</div>`;
    const url = new URL(here);
    url.searchParams.set('pick', LETTERS[i]);
    return `<a class="${cls}" href="${esc(url.pathname + url.search)}">${inner}</a>`;
  }).join('');
  const feedback = locked ? `
      <div class="d-feedback ${ok ? 'is-ok' : 'is-no'}">
        <p class="d-verdict">${ok ? '<span aria-hidden="true">✓</span> Right.' : `<span aria-hidden="true">✗</span> Not this one. The best answer is ${LETTERS[q.answer]}.`}</p>
        ${q.explanation ? `<p class="d-why">${esc(q.explanation)}</p>` : ''}
        ${q.trap ? `<div class="d-box d-trap"><span>The trap</span>${esc(q.trap)}</div>` : ''}
        ${q.hook ? `<div class="d-box d-hook"><span>Memory hook</span>${esc(q.hook)}</div>` : ''}
      </div>` : '<p class="d-hint">Pick the best answer.</p>';
  return `
    <article class="d-card">
      <p class="d-meta"><span class="d-chip">${esc(exam.name)}</span>${q.topic ? `<span class="d-chip ghost">${esc(q.topic)}</span>` : ''}</p>
      <h2 class="d-q">${esc(q.stem)}</h2>
    </article>
    <div class="d-opts">${options}</div>
    ${feedback}
    <div class="actions">
      <a class="btn d-start" href="../?exam=${encodeURIComponent(exam.id)}#/practice">Practise more ${esc(exam.name)}</a>
      <a class="btn quiet" href="../?exam=${encodeURIComponent(exam.id)}#/account">Daily email settings</a>
    </div>
    <p class="d-report"><a href="../?exam=${encodeURIComponent(exam.id)}#/feedback?report=${encodeURIComponent(q.id)}">Report this question</a></p>`;
}

async function load() {
  const root = document.getElementById('d-answer');
  if (!root) return;
  const params = new URLSearchParams(location.search);
  const exam = EXAMS.find((e) => e.id === params.get('exam'));
  const id = params.get('id');
  const fail = (text) => { root.innerHTML = `<p class="lede">${esc(text)}</p><div class="actions"><a class="btn d-start" href="../#/practice">Open practice</a></div>`; };
  if (!exam || !id) return fail('This link is missing its question. Open practice to keep going.');
  try {
    const res = await fetch(`${CONFIG.supabaseUrl}/rest/v1/rpc/get_question`, {
      method: 'POST',
      headers: { apikey: CONFIG.supabaseAnonKey, authorization: `Bearer ${CONFIG.supabaseAnonKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ p_exam: exam.id, p_id: id })
    });
    const q = res.ok ? await res.json() : null;
    if (!q?.stem) return fail('We couldn’t find that question. It may have been retired from the bank.');
    document.title = `${exam.name} daily question | SecurityCertPrep`;
    for (const link of document.querySelectorAll('a.btn[href*="?exam="]')) {
      if (root.contains(link)) continue;
      link.href = link.getAttribute('href').replace(/\?exam=[a-z]+/, `?exam=${exam.id}`);
      link.textContent = `Practise ${exam.name} free`;
    }
    root.innerHTML = answerView(exam, q, (params.get('pick') || '').toUpperCase(), location.href);
  } catch {
    fail('We couldn’t load the question. Check your connection and try again.');
  }
}

if (typeof document !== 'undefined') load();
