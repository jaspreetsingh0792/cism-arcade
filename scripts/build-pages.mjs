// Builds the static exam guide pages, sitemap.xml and robots.txt from the question files.
// Search engines can read these; the app itself (behind #routes) is one page to them.
//   node scripts/build-pages.mjs          write the files
//   node scripts/build-pages.mjs --check  fail if a committed file is out of date
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXAMS } from '../js/domains.js';
import { CONFIG } from '../js/config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://securitycertprep.com';
const LETTERS = 'ABCD';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const slug = (s) => String(s).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const pct = (w) => `${Math.round(w * 100)}%`;

const THEME = `<script>(function(){var t=null;try{t=localStorage.getItem('cism.theme')}catch(e){}if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';document.documentElement.dataset.theme=t})();</script>`;
const UMAMI = CONFIG.umamiSrc && CONFIG.umamiWebsiteId
  ? `\n  <script defer src="${esc(CONFIG.umamiSrc)}" data-website-id="${esc(CONFIG.umamiWebsiteId)}"${CONFIG.umamiDomains ? ` data-domains="${esc(CONFIG.umamiDomains)}"` : ''}></script>`
  : '';

function page({ title, description, url, depth, body, exam }) {
  const up = '../'.repeat(depth);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  ${THEME}
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${SITE}${url}" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${SITE}${url}" />
  <meta property="og:type" content="website" />
  <link rel="icon" href="${up}favicon.ico" />
  <link rel="stylesheet" href="${up}css/pages.css" />${UMAMI}
</head>
<body>
  <div class="wrap">
    <header class="top">
      <a class="brand" href="${up}">SecurityCertPrep</a>
      <a class="btn" href="${up}?exam=${exam.id}#/practice">Practise ${esc(exam.name)} free</a>
    </header>
${body}
    <footer class="fine">
      <p>Unofficial practice. Not affiliated with or endorsed by ${esc(exam.org)}. ${esc(exam.mark)} All questions on SecurityCertPrep are original writing, not exam items.</p>
      <p><a href="${up}cism/">CISM</a> · <a href="${up}cisa/">CISA</a> · <a href="${up}cissp/">CISSP</a> · <a href="${up}privacy.html">Privacy</a> · <a href="mailto:hello@securitycertprep.com">hello@securitycertprep.com</a></p>
    </footer>
  </div>
</body>
</html>
`;
}

function questionHtml(q, n) {
  const options = q.options.map((o) => `<li>${esc(o)}</li>`).join('');
  return `
    <article class="q" id="${esc(q.id)}">
      <h3>${n}. ${esc(q.stem)}</h3>
      <ol type="A">${options}</ol>
      <details>
        <summary>Show the answer</summary>
        <p class="right">${LETTERS[q.answer]}. ${esc(q.options[q.answer])}</p>
        <p>${esc(q.explanation)}</p>
        ${q.trap ? `<p class="trap"><strong>Trap:</strong> ${esc(q.trap)}</p>` : ''}
        ${q.hook ? `<p><strong>Memory hook:</strong> ${esc(q.hook)}</p>` : ''}
      </details>
    </article>`;
}

export function build() {
  const files = new Map();
  const urls = ['/', '/privacy.html'];
  for (const exam of EXAMS) {
    const bank = JSON.parse(fs.readFileSync(path.join(ROOT, exam.data), 'utf8'));
    const questions = bank.questions || [];
    const topics = new Map();
    for (const q of questions) {
      const key = `${q.domain}|${q.topic}`;
      if (!topics.has(key)) topics.set(key, { domain: q.domain, topic: q.topic, slug: slug(q.topic), items: [] });
      topics.get(key).items.push(q);
    }
    const domainRows = exam.domains.map((d) => {
      const mine = [...topics.values()].filter((t) => t.domain === d.id);
      const links = mine.length
        ? mine.map((t) => `<a href="${t.slug}.html">${esc(t.topic)}</a> (${t.items.length})`).join(' · ')
        : 'Questions for this domain are being written.';
      return `<li><span class="w">${pct(d.weight)}</span><strong>Domain ${d.id}: ${esc(d.name)}</strong><p class="topics">${links}</p></li>`;
    }).join('\n        ');
    const count = questions.length;
    const indexBody = `
    <main>
      <p class="crumbs"><a href="../">SecurityCertPrep</a> / ${esc(exam.name)}</p>
      <h1>Free ${esc(exam.name)} practice questions</h1>
      <p class="lede">${esc(exam.title)} (${esc(exam.name)}) practice with an explanation, the trap and a memory hook for every answer. ${count ? `${count} original questions so far, free, no sign-up.` : 'Questions are being written now.'}</p>
      <div class="actions">
        <a class="btn" href="../?exam=${exam.id}#/practice">Start practising</a>
        <a class="btn quiet" href="../?exam=${exam.id}#/mock">Timed mock exam</a>
      </div>
      <h2>The ${esc(exam.name)} exam at a glance</h2>
      <table class="facts">
        <tr><th>Format</th><td>${esc(exam.format.charAt(0).toUpperCase() + exam.format.slice(1))}${exam.mockNote ? `. ${esc(exam.mockNote)}` : ''}</td></tr>
        <tr><th>Awarded by</th><td>${esc(exam.org)}</td></tr>
        <tr><th>Outline</th><td>${esc(exam.outlineNote)}</td></tr>
        <tr><th>Domains</th><td>${exam.domains.length}</td></tr>
      </table>
      <h2>Domains and their share of the exam</h2>
      <ul class="domains">
        ${domainRows}
      </ul>
    </main>`;
    files.set(`${exam.id}/index.html`, page({
      title: `Free ${exam.name} practice questions with explanations | SecurityCertPrep`,
      description: `Free, unofficial ${exam.name} practice questions by domain, with the trap and a memory hook for every answer. ${exam.format}.`,
      url: `/${exam.id}/`, depth: 1, exam, body: indexBody
    }));
    urls.push(`/${exam.id}/`);
    for (const t of topics.values()) {
      const domain = exam.domains.find((d) => d.id === t.domain);
      const body = `
    <main>
      <p class="crumbs"><a href="../">SecurityCertPrep</a> / <a href="./">${esc(exam.name)}</a> / ${esc(t.topic)}</p>
      <h1>${esc(exam.name)} practice questions: ${esc(t.topic)}</h1>
      <p class="lede">${t.items.length} original question${t.items.length === 1 ? '' : 's'} from Domain ${domain.id}, ${esc(domain.name)} (${pct(domain.weight)} of the exam). Try each one before you open the answer.</p>
      <div class="actions"><a class="btn" href="../?exam=${exam.id}#/practice">Practise with a score and a dashboard</a></div>
      ${t.items.map((q, i) => questionHtml(q, i + 1)).join('\n')}
    </main>`;
      files.set(`${exam.id}/${t.slug}.html`, page({
        title: `${exam.name} ${t.topic} practice questions (free) | SecurityCertPrep`,
        description: `${t.items.length} free ${exam.name} practice questions on ${t.topic}, Domain ${domain.id}: ${domain.name}, with explanations and the trap behind each wrong answer.`,
        url: `/${exam.id}/${t.slug}.html`, depth: 1, exam, body
      }));
      urls.push(`/${exam.id}/${t.slug}.html`);
    }
  }
  for (const f of fs.readdirSync(path.join(ROOT, 'daily'))) if (/^day-\d+\.html$/.test(f)) urls.push(`/daily/${f}`);
  files.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${SITE}${u}</loc></url>`).join('\n')}\n</urlset>\n`);
  files.set('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  return files;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const check = process.argv.includes('--check');
  const stale = [];
  for (const [rel, content] of build()) {
    const file = path.join(ROOT, rel);
    const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    if (current === content) continue;
    if (check) stale.push(rel);
    else { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, content); console.log('wrote', rel); }
  }
  if (check && stale.length) { console.error(`Out of date, run node scripts/build-pages.mjs:\n${stale.join('\n')}`); process.exit(1); }
}
