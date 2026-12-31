// Builds the static exam guide pages, sitemap.xml and robots.txt from the question files.
// Search engines can read these; the app itself (behind #routes) is one page to them.
//   node scripts/build-pages.mjs          write the files
//   node scripts/build-pages.mjs --check  fail if a committed file is out of date
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXAMS, topicSlug } from '../js/domains.js';
import { METRICS as CVSS_METRICS, baseScore as cvssScore, parseVector as parseCvss, vectorString as vectorCvss } from '../js/cvss.js';
const CVSS_DEFAULT = parseCvss('AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H');
import { CONFIG } from '../js/config.js';
import { DAILY_COUNT, dailyOrder } from '../js/daily-pick.js';
import * as CISM from './seo-content/cism.mjs';
import { AI_HUB_START } from './seo-content/ai-hubs.mjs';
import { TOPIC_GUIDES } from './seo-content/topic-guides.mjs';
import { TOPIC_OVERVIEWS } from './seo-content/overviews.mjs';
import { TOPIC_SNIPPETS } from './seo-content/snippets.mjs';
import { lastmodManifest, parseManifest } from './lastmod.mjs';
import { SITEMAP_BATCH_URLS } from './seo-content/sitemap-batches.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://securitycertprep.com';
const LETTERS = 'ABCD';
const OG_IMAGE = `${SITE}/assets/og.png`;
const STOP = new Set(['and', 'of', 'the', 'a', 'an', 'for', 'to', 'in', 'on', 'with']);

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const legacySlug = (s) => String(s).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// "ATT&CK" used to become "attandck"; the old address now redirects to the readable one.
export const slug = topicSlug;
// Topic pages with fewer questions stay live and indexable but are left out of the sitemap,
// so a young domain points Google's crawl at its strongest pages first.
export const SITEMAP_MIN_QUESTIONS = 20;
const pct = (w) => `${Math.round(w * 100)}%`;
const questionWord = (n) => (n === 1 ? 'question' : 'questions');
const asSentence = (s) => {
  const t = String(s || '').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
};

const THEME = `<script>(function(){var t=null;try{t=localStorage.getItem('cism.theme')}catch(e){}if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';document.documentElement.dataset.theme=t})();</script>`;
const UMAMI = CONFIG.umamiSrc && CONFIG.umamiWebsiteId
  ? `\n  <script defer src="${esc(CONFIG.umamiSrc)}" data-website-id="${esc(CONFIG.umamiWebsiteId)}"${CONFIG.umamiDomains ? ` data-domains="${esc(CONFIG.umamiDomains)}"` : ''}></script>`
  : '';
const OG = `
  <meta property="og:image" content="${OG_IMAGE}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="SecurityCertPrep, free security certification practice" />`;

const lastmodCache = new Map();
function lastmod(rel) {
  if (lastmodCache.has(rel)) return lastmodCache.get(rel);
  let date = '';
  try {
    // The commit date in UTC, like `today`: a commit made just after midnight in Europe must not look like a future date.
    date = execFileSync('git', ['log', '-1', '--format=%cd', '--date=format-local:%Y-%m-%d', '--', rel], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, TZ: 'UTC' } }).trim();
  } catch { /* shallow checkouts and missing files fall through */ }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    try { date = fs.statSync(path.join(ROOT, rel)).mtime.toISOString().slice(0, 10); }
    catch { date = '2026-12-10'; }
  }
  lastmodCache.set(rel, date);
  return date;
}

function jsonLdScript(data) {
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  return `\n  <script type="application/ld+json">${json}</script>`;
}

function breadcrumbLd(parts) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: parts.map((part, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: part.name,
      item: part.absolute
    }))
  };
}

function crumbs(parts) {
  const items = parts.map((part) => (
    part.href
      ? `<li><a href="${part.href}">${esc(part.name)}</a></li>`
      : `<li aria-current="page">${esc(part.name)}</li>`
  )).join('');
  return `<nav class="crumbs" aria-label="Breadcrumb"><ol>${items}</ol></nav>`;
}

// Click events for static calls to action (Umami's data-umami-event attributes; fixed values only).
export function track(event, props = {}) {
  const attrs = [`data-umami-event="${esc(event)}"`];
  for (const [key, value] of Object.entries(props)) {
    if (/^[a-z]{2,12}$/.test(key) && /^[a-z0-9-]{1,32}$/.test(String(value))) attrs.push(`data-umami-event-${key}="${esc(value)}"`);
  }
  return attrs.join(' ');
}

function page({ title, description, url, depth, body, exam, refresh, robots, linkedData, disclaimer, privateLink = false, head = '', scripts = '', ogType = 'website', pageType = 'page' }) {
  const up = '../'.repeat(depth);
  const extras = [
    refresh ? `<meta http-equiv="refresh" content="0; url=${esc(refresh)}" />` : '',
    robots ? `<meta name="robots" content="${esc(robots)}" />` : ''
  ].filter(Boolean).join('\n  ');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  ${privateLink ? '<meta name="referrer" content="no-referrer" />' : ''}
  ${THEME}
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${SITE}${url}" />
  ${extras ? `${extras}\n  ` : ''}<meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${SITE}${url}" />
  <meta property="og:type" content="${ogType}" />
  <meta property="og:site_name" content="SecurityCertPrep" />
  <meta name="twitter:card" content="summary_large_image" />${OG}
  <link rel="icon" href="${up}favicon.ico" />
  <link rel="stylesheet" href="${up}css/pages.css" />${head}${linkedData || ''}${privateLink ? '' : UMAMI}
</head>
<body>
  <div class="wrap">
    <header class="top">
      <a class="brand" href="${up}">SecurityCertPrep</a>
      <a class="btn" href="${up}?exam=${exam.id}#/practice"${privateLink ? '' : ` ${track('seo-practice-click', { exam: exam.id, page: pageType, cta: 'header' })}`}>Practise ${esc(exam.name)} free</a>
    </header>
${body}
    <footer class="fine">
      <p>Unofficial practice. Not affiliated with or endorsed by ${esc(disclaimer || `${exam.org}. ${exam.mark}`)} All questions on SecurityCertPrep are original writing, not exam items.</p>
      <p><a href="${up}cism/">CISM</a> · <a href="${up}cisa/">CISA</a> · <a href="${up}cissp/">CISSP</a> · <a href="${up}daily/">Daily quiz</a> · <a href="${up}about/">About and methodology</a> · <a href="${up}trainers/">For trainers</a> · <a href="${up}#/feedback">Feedback</a> · <a href="${up}privacy.html">Privacy</a> · <a href="mailto:hello@securitycertprep.com">hello@securitycertprep.com</a></p>
    </footer>
  </div>${scripts}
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

function stemWord(word) {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}
function toks(value) {
  return String(value).split('-').filter((word) => word && !STOP.has(word)).map(stemWord);
}
function longestPhrase(a, b) {
  let best = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      let k = 0;
      while (i + k < a.length && j + k < b.length && a[i + k] === b[j + k]) k++;
      if (k > best) best = k;
    }
  }
  return best;
}
function contained(thin, sibling) {
  if (!thin.length || thin.length > sibling.length) return false;
  for (let j = 0; j <= sibling.length - thin.length; j++) {
    let ok = true;
    for (let k = 0; k < thin.length; k++) if (thin[k] !== sibling[j + k]) { ok = false; break; }
    if (ok) return true;
  }
  return false;
}
function jaccard(a, b) {
  const left = new Set(a);
  const right = new Set(b);
  let inter = 0;
  for (const token of left) if (right.has(token)) inter++;
  const union = left.size + right.size - inter;
  return union ? inter / union : 0;
}

// A one-question page merges only into a clearly closer, larger sibling.
// A single shared word across domains is not enough. Ambiguous ties stay put
// and are marked noindex instead of being folded into the wrong topic.
function chooseSibling(thin, pages) {
  const mine = toks(thin.slug);
  const candidates = [];
  for (const page of pages) {
    if (page.slug === thin.slug || page.items.length < 2) continue;
    const theirs = toks(page.slug);
    const phrase = longestPhrase(mine, theirs);
    const contains = contained(mine, theirs);
    const overlap = jaccard(mine, theirs);
    const same = page.primaryDomain === thin.primaryDomain;
    const good = (contains && (same || mine.length >= 2)) || (same && phrase >= 2) || (same && overlap >= 0.6);
    if (!good) continue;
    candidates.push({ page, contains, phrase, overlap, same, extra: theirs.length - phrase });
  }
  candidates.sort((a, b) => {
    if (a.contains !== b.contains) return a.contains ? -1 : 1;
    if (a.same !== b.same) return a.same ? -1 : 1;
    if (a.phrase !== b.phrase) return b.phrase - a.phrase;
    if (Math.abs(a.overlap - b.overlap) > 0.01) return b.overlap - a.overlap;
    if (a.extra !== b.extra) return a.extra - b.extra;
    return b.page.items.length - a.page.items.length;
  });
  if (!candidates.length) return null;
  const best = candidates[0];
  const second = candidates[1];
  if (second && second.contains === best.contains && second.same === best.same && second.phrase === best.phrase && Math.abs(second.overlap - best.overlap) < 0.08 && Math.abs(second.extra - best.extra) <= 1) {
    return null;
  }
  return best.page;
}

function domainById(exam, id) {
  return exam.domains.find((domain) => domain.id === id);
}

function domainPhrase(exam, group) {
  const ids = [...group.domainCounts.keys()].sort((a, b) => a - b);
  if (ids.length <= 1) {
    const domain = domainById(exam, ids[0] ?? group.primaryDomain);
    return `Domain ${domain.id}: ${domain.name}`;
  }
  return ids.map((id) => {
    const domain = domainById(exam, id);
    const n = group.domainCounts.get(id);
    return `Domain ${domain.id}: ${domain.name} (${n} ${questionWord(n)})`;
  }).join('; ');
}

function ledeWhere(exam, group) {
  const ids = [...group.domainCounts.keys()].sort((a, b) => a - b);
  if (ids.length <= 1) {
    const domain = domainById(exam, ids[0] ?? group.primaryDomain);
    return `Domain ${domain.id}, ${domain.name} (${pct(domain.weight)} of the exam)`;
  }
  return domainPhrase(exam, group);
}

function renderQuestionList(items) {
  const own = items.filter((q) => !q.mergedFrom);
  let html = own.map((q, i) => questionHtml(q, i + 1)).join('\n');
  let n = own.length;
  const merged = new Map();
  for (const q of items) {
    if (!q.mergedFrom) continue;
    if (!merged.has(q.mergedFrom)) merged.set(q.mergedFrom, []);
    merged.get(q.mergedFrom).push(q);
  }
  for (const [topic, questions] of merged) {
    const moved = questions.length === 1
      ? `This question was filed under ${esc(topic)}.`
      : `These questions were filed under ${esc(topic)}.`;
    html += `\n      <h2>Also practice: ${esc(topic)}</h2>
      <p>${moved} The wording is unchanged; this is now their page.</p>`;
    html += questions.map((q) => questionHtml(q, ++n)).join('\n');
  }
  return html;
}

export function indexEntry(q) {
  return { id: q.id, domain: q.domain, topic: q.topic, tags: q.tags || [] };
}

// Topic pages show a sample, not the whole bank (issue #7): the rest is served one question at a time in the app.
import topicPlan from './factory/topics.json' with { type: 'json' };
const studyNotes = new Map(topicPlan.map(t => [t.url, t.note]));
export const SAMPLE_PER_TOPIC = 3;

export function samplePick(items) {
  items = items.filter(q => !q.id.startsWith('fv2-'));
  return items.filter((q) => !q.mergedFrom).concat(items.filter((q) => q.mergedFrom)).slice(0, SAMPLE_PER_TOPIC);
}

function sampleLine(n, shown) {
  return n > shown
    ? `Here are ${shown} to try before you open the answer; the other ${n - shown} are in the free practice app.`
    : 'Try each one before you open the answer.';
}

function moreBlock(exam, n, shown, topic) {
  if (n <= shown) return '';
  const rest = n - shown;
  return `
      <h2>${rest} more ${questionWord(rest)} on this topic</h2>
      <p>Practise them in the app, free and without sign-up, with your score, a dashboard by domain and spaced repetition for the ones you miss.</p>
      <div class="actions"><a class="btn" href="../?exam=${exam.id}&amp;topic=${topic}#/practice" ${track('seo-practice-click', { exam: exam.id, page: 'topic', cta: 'more' })}>Practise ${rest} more ${esc(exam.name)} ${questionWord(rest)}</a></div>`;
}

function pickRelated(group, groups) {
  const others = groups.filter((page) => page.slug !== group.slug && !page.redirectTo && page.domainCounts.has(group.primaryDomain));
  const ranked = others
    .map((page) => ({ page, score: jaccard(toks(group.slug), toks(page.slug)) }))
    .sort((a, b) => b.score - a.score || Number(a.page.noindex) - Number(b.page.noindex) || b.page.items.length - a.page.items.length || a.page.slug.localeCompare(b.page.slug));
  return ranked.slice(0, Math.min(8, ranked.length)).map((row) => row.page);
}

function topicGuideBlock(guide) {
  const row = ([name, ...cells]) => `<tr><th scope="row">${esc(name)}</th>${cells.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`;
  return `
      <section class="guide topic-guide">
        <h2>${esc(guide.title)}</h2>
        ${guide.intro.map((text) => `<p>${esc(text)}</p>`).join('\n        ')}
        <table class="facts">
          <thead><tr>${guide.table.head.map((cell) => `<th scope="col">${esc(cell)}</th>`).join('')}</tr></thead>
          <tbody>
          ${guide.table.rows.map(row).join('\n          ')}
          </tbody>
        </table>${guide.extra ? `
        <p>${esc(guide.extra)}</p>` : ''}
        <h3>Worked example</h3>
        <p>${esc(guide.example)}</p>
        <h3>Choosing between close answers</h3>
        <ul class="checklist">${guide.tips.map((tip) => `<li>${esc(tip)}</li>`).join('')}</ul>
        <p>Read next: ${guide.links.map((link) => `<a href="${link.href}">${esc(link.label)}</a>`).join(' · ')}</p>
      </section>`;
}

function overviewBlock(overview) {
  if (!overview) return '';
  const list = (items) => `<ul class="checklist">${items.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>`;
  return `
      <section class="guide topic-overview">
        <h2>${esc(overview.title)}</h2>
        <p>${esc(overview.intro)}</p>
        <h3>${esc(overview.principlesTitle)}</h3>
        ${list(overview.principles)}
        <h3>${esc(overview.rightsTitle)}</h3>
        ${list(overview.rights)}
        <h3>${esc(overview.othersTitle)}</h3>
        ${list(overview.others)}
        <p>${esc(overview.closing)}</p>
      </section>`;
}

function relatedBlock(related) {
  if (!related.length) return '';
  const items = related.map((page) => `<li><a href="${page.slug}.html">${esc(page.topic)}</a> <span class="count">${page.items.length} ${questionWord(page.items.length)}</span></li>`).join('\n        ');
  return `
      <h2>Related topics</h2>
      <ul class="related">
        ${items}
      </ul>`;
}

function groupTopics(questions) {
  const groups = new Map();
  for (const q of questions) {
    const key = slug(q.topic);
    if (!groups.has(key)) {
      groups.set(key, {
        slug: key,
        topic: q.topic,
        items: [],
        domainCounts: new Map(),
        primaryDomain: q.domain,
        redirectTo: null,
        noindex: false
      });
    }
    const group = groups.get(key);
    group.items.push(q);
    group.domainCounts.set(q.domain, (group.domainCounts.get(q.domain) || 0) + 1);
  }
  for (const group of groups.values()) {
    let bestCount = -1;
    for (const [domain, count] of group.domainCounts) {
      if (count > bestCount) {
        bestCount = count;
        group.primaryDomain = domain;
      }
    }
  }
  const list = [...groups.values()];
  const thin = list.filter((group) => group.items.length === 1).sort((a, b) => a.slug.localeCompare(b.slug));
  for (const group of thin) {
    const target = chooseSibling(group, list);
    if (!target) {
      group.noindex = true;
      continue;
    }
    for (const q of group.items) {
      target.items.push({ ...q, mergedFrom: group.topic });
      target.domainCounts.set(q.domain, (target.domainCounts.get(q.domain) || 0) + 1);
    }
    group.redirectTo = target.slug;
    group.items = [];
    group.domainCounts = new Map();
  }
  for (const group of list) {
    if (group.redirectTo || !group.domainCounts.size) continue;
    let bestCount = -1;
    for (const [domain, count] of group.domainCounts) {
      if (count > bestCount) {
        bestCount = count;
        group.primaryDomain = domain;
      }
    }
  }
  return list;
}

export function extractQuestions(html) {
  const marker = 'const QUESTIONS = ';
  const start = html.indexOf(marker);
  if (start < 0) return null;
  let i = start + marker.length;
  if (html[i] !== '[') return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let j = i; j < html.length; j++) {
    const c = html[j];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') { inString = true; continue; }
    if (c === '[') depth++;
    else if (c === ']') {
      depth--;
      if (depth === 0) return JSON.parse(html.slice(i, j + 1));
    }
  }
  return null;
}




// Daily pages: each daily/day-N.html is the source of that day's question ids; the build writes
// the site's daily quiz (css/daily.css, js/daily-quiz.js) over it. js/daily-quiz.js loads each question
// with get_question(), so the bank stays private and an edited question is up to date here too.
// A source file has `const QUESTIONS = [...]`; a page this build already wrote has #daily-data.
export function dailyCards(html) {
  const built = html.match(/<script type="application\/json" id="daily-data">([\s\S]*?)<\/script>/);
  return built ? JSON.parse(built[1]).questions : extractQuestions(html);
}

export function subscribeForm(source) {
  return `
        <form class="d-sub" data-sub="${source}" novalidate>
          <label for="d-sub-${source}"><strong>Get one question every morning.</strong> Free, at 07:00 Amsterdam time, with a link to that day’s 10.</label>
          <div class="d-sub-row">
            <input id="d-sub-${source}" type="email" name="email" required autocomplete="email" placeholder="you@example.com" />
            <input class="d-hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" />
            <button class="btn" type="submit">Subscribe</button>
          </div>
          <p class="d-sub-msg" role="status"></p>
          <p class="d-sub-fine">We’ll email you a link to confirm. Unsubscribe from any email. <a href="../privacy.html">Privacy</a></p>
        </form>`;
}

function emailPage(kind) {
  const exam = EXAMS.find((e) => e.id === 'cism');
  const copy = kind === 'confirm'
    ? { h: 'Confirm your daily CISM question', p: 'One tap and you’ll get one manager-level question every morning at 07:00 Amsterdam time.', btn: 'Confirm my subscription', act: 'confirm' }
    : { h: 'Unsubscribe from the daily question', p: 'You’ll stop getting the daily question email for every exam. You can turn it on again from your Account page.', btn: 'Unsubscribe', act: 'unsubscribe' };
  const body = `
    <main class="daily d-mail">
      <section class="d-hero">
        <p class="d-kicker">CISM daily by email</p>
        <h1>${copy.h}</h1>
        <p class="lede">${copy.p}</p>
        <div class="actions"><button class="btn d-start" type="button" data-mail="${copy.act}">${copy.btn}</button></div>
        <p class="d-sub-msg" role="status"></p>
        <p><a href="today.html">Open today’s daily quiz</a></p>
      </section>
    </main>`;
  return page({
    title: `${copy.h} | SecurityCertPrep`,
    description: copy.p,
    url: `/daily/${kind}.html`,
    depth: 1,
    exam,
    body,
    privateLink: true,
    robots: 'noindex, nofollow',
    head: `\n  <link rel="stylesheet" href="../css/daily.css" />`,
    scripts: `\n  <script type="module" src="../js/daily-subscribe.js"></script>`
  });
}

// daily/answer.html: answer buttons in the daily email land here (js/daily-answer.js).
function answerPage() {
  const body = `
    <main class="daily d-mail">
      <section class="d-hero">
        <p class="d-kicker">Daily question</p>
        <h1>Your answer</h1>
      </section>
      <section class="d-stage" id="d-answer" aria-live="polite"><p class="lede">Loading the question…</p></section>
    </main>`;
  return page({
    title: 'Daily question | SecurityCertPrep',
    description: 'The answer, the trap and a memory hook for today’s practice question.',
    url: '/daily/answer.html',
    depth: 1,
    exam: EXAMS.find((e) => e.id === 'cism'),
    disclaimer: 'ISACA, ISC2 or CompTIA. CISM®, CISA® and other names are trademarks of their owners.',
    body,
    privateLink: true,
    robots: 'noindex, nofollow',
    head: `\n  <link rel="stylesheet" href="../css/daily.css" />`,
    scripts: `\n  <script type="module" src="../js/daily-answer.js"></script>`
  });
}

export function dailyPage(filename, html, dayNumbers) {
  const day = Number(filename.match(/^day-(\d+)\.html$/)[1]);
  const cards = dailyCards(html);
  if (!cards) throw new Error(`daily/${filename} has no QUESTIONS array`);
  const exam = EXAMS.find((e) => e.id === 'cism');
  const topics = [...cards.reduce((m, c) => m.set(c.t, (m.get(c.t) || 0) + 1), new Map())];
  const minutes = Math.max(5, Math.round(cards.length * 0.75));
  const prev = dayNumbers.includes(day - 1) ? day - 1 : null;
  const next = dayNumbers.includes(day + 1) ? day + 1 : null;
  const latest = Math.max(...dayNumbers);
  const data = {
    day,
    latest,
    prev,
    next,
    questions: cards
  };
  const trail = [
    { name: 'SecurityCertPrep', href: '../', absolute: `${SITE}/` },
    { name: 'CISM', href: '../cism/', absolute: `${SITE}/cism/` },
    { name: `Daily quiz, day ${day}`, href: null, absolute: `${SITE}/daily/${filename}` }
  ];
  const body = `
    <main class="daily" id="daily">
      ${crumbs(trail)}
      <section class="d-hero" id="d-hero">
        <p class="d-kicker"><span class="d-dot" aria-hidden="true"></span>CISM daily${day === latest ? ' · today' : ''} · Domain 1, governance</p>
        <h1>Day ${day}: ${cards.length} manager-level questions</h1>
        <p class="lede">FIRST, BEST and MOST scenarios, the way the exam asks them. Pick an answer and see straight away why it's right, the trap behind the wrong one, and a hook to remember it. About ${minutes} minutes.</p>
        <ul class="d-stats" id="d-stats" aria-label="Your daily progress">
          <li><strong data-stat="streak">0</strong><span>day streak</span></li>
          <li><strong data-stat="points">0</strong><span>points</span></li>
          <li><strong data-stat="done">0</strong><span>days done</span></li>
        </ul>
        <div class="actions">
          <button class="btn d-start" type="button" data-act="start" disabled>Loading day ${day}…</button>
          ${prev ? `<a class="btn quiet" href="day-${prev}.html">← Day ${prev}</a>` : ''}
          ${next ? `<a class="btn quiet" href="day-${next}.html">Day ${next} →</a>` : ''}
        </div>
        ${subscribeForm('hero')}
        <ul class="d-topics" aria-label="Topics today">${topics.map(([t, n]) => `<li data-topic="${esc(t)}">${esc(t)} <span>${n}</span></li>`).join('')}</ul>
        <p class="d-note" data-load-error hidden></p>
        <noscript><p class="d-note">The quiz needs JavaScript.</p></noscript>
      </section>
      <section class="d-stage" id="d-stage" hidden aria-live="polite"></section>
      <section class="d-more" id="d-more">
        <h2>Every daily set</h2>
        <ol class="d-days" id="d-days">${dayNumbers.map((n) => `<li><a href="day-${n}.html"${n === day ? ' aria-current="page"' : ''} data-day="${n}">Day ${n}</a></li>`).join('')}</ol>
        <p>New every day: <a href="cism/">today’s 10 CISM questions from every domain</a>. <a href="./">Daily quizzes for other exams</a>.</p>
        <p>Want more than ${cards.length}? <a href="../?exam=cism#/practice">Practise all ${exam.name} domains in the app</a>, free with a dashboard and spaced repetition.</p>
      </section>
    </main>`;
  return page({
    title: `CISM daily quiz, day ${day}: ${cards.length} practice questions | SecurityCertPrep`,
    description: `Day ${day} of the free CISM daily quiz: ${cards.length} manager-level governance questions with instant feedback, the trap behind each wrong answer and a memory hook.`,
    url: `/daily/${filename}`,
    depth: 1,
    exam,
    body,
    head: `\n  <link rel="stylesheet" href="../css/daily.css" />`,
    linkedData: jsonLdScript(breadcrumbLd(trail)),
    scripts: `\n  <script type="application/json" id="daily-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>\n  <script src="../js/daily-bridge.js"></script>\n  <script type="module" src="../js/daily-quiz.js"></script>\n  <script type="module" src="../js/daily-subscribe.js"></script>`
  });
}

// daily/<exam>/: today's DAILY_COUNT questions for one exam. The page has the exam's id order
// (ids only, like data/index/) and one sample already shown on the compare pages; js/daily-quiz.js
// works out today's ids (js/daily-pick.js) and loads each question with get_question(), so the bank
// stays private. Question 1 is the one in that morning's daily email.
export function dailyExamPage(exam, questions) {
  const order = dailyOrder(questions);
  const sample = sampleQuestion(exam);
  const url = `/daily/${exam.id}/`;
  const trail = [
    { name: 'SecurityCertPrep', href: '../../', absolute: `${SITE}/` },
    { name: 'Daily quiz', href: '../', absolute: `${SITE}/daily/` },
    { name: exam.name, href: null, absolute: `${SITE}${url}` }
  ];
  const data = { exam: exam.id, examName: exam.name, bank: exam.publicBank, order };
  const sampleHtml = sample ? `
        <details class="d-preview">
          <summary>Try a sample ${esc(exam.name)} question</summary>
          <div class="d-preview-list"><p>${esc(sample.stem)}</p><ol type="A">${sample.options.map((o) => `<li>${esc(o)}</li>`).join('')}</ol>
          <p><strong>Answer: ${LETTERS[sample.answer]}.</strong> ${esc(sample.explanation || '')}</p></div>
        </details>` : '';
  const body = `
    <main class="daily" id="daily">
      ${crumbs(trail)}
      <section class="d-hero" id="d-hero">
        <p class="d-kicker"><span class="d-dot" aria-hidden="true"></span>${esc(exam.name)} daily · <span data-today>today</span></p>
        <h1>Today’s ${DAILY_COUNT} ${esc(exam.name)} questions</h1>
        <p class="lede">A new set every day at midnight Amsterdam time, from every ${esc(exam.name)} domain. Pick an answer and see straight away why it’s right, the trap in the wrong ones and a hook to remember it. About ${Math.round(DAILY_COUNT * 0.75)} minutes.</p>
        <ul class="d-stats" id="d-stats" aria-label="Your daily progress">
          <li><strong data-stat="streak">0</strong><span>day streak</span></li>
          <li><strong data-stat="points">0</strong><span>points</span></li>
          <li><strong data-stat="done">0</strong><span>days done</span></li>
        </ul>
        <div class="actions">
          <button class="btn d-start" type="button" data-act="start" disabled>Loading today’s questions…</button>
          <a class="btn quiet" href="../../?exam=${exam.id}#/account">Get one by email</a>
        </div>
        <p class="d-note" data-load-error hidden></p>
        <noscript><p class="d-note">The quiz needs JavaScript. You can also <a href="../../?exam=${exam.id}#/practice">practise ${esc(exam.name)} in the app</a>.</p></noscript>
      </section>
      <section class="d-stage" id="d-stage" hidden aria-live="polite"></section>
      <section class="d-more" id="d-more">${sampleHtml}
        <h2>${esc(exam.title)}</h2>
        <p>The exam: ${esc(exam.format)}. Today’s set comes from ${order.length.toLocaleString('en-US')} original practice questions across ${exam.domains.length} domains:</p>
        <ul>${exam.domains.map((d) => `<li>Domain ${d.id}: ${esc(d.name)} (${pct(d.weight)})</li>`).join('')}</ul>
        <p>Want more than ${DAILY_COUNT}? <a href="../../?exam=${exam.id}#/practice">Practise all ${esc(exam.name)} domains in the app</a>, free with a dashboard and spaced repetition. <a href="../../${exam.id}/">${esc(exam.name)} topics and study guide</a>.</p>
        <p><a href="../">Daily quizzes for other exams</a> · <a href="../../trainers/#embed">Put today’s question on your site</a></p>
      </section>
    </main>`;
  return page({
    title: `${exam.name} daily quiz: ${DAILY_COUNT} free practice questions a day | SecurityCertPrep`,
    description: `Free ${exam.name} daily quiz: ${DAILY_COUNT} new exam-style questions every day with instant feedback, the trap behind each wrong answer and a memory hook. Original questions, not exam dumps.`,
    url,
    depth: 2,
    exam,
    body,
    head: `\n  <link rel="stylesheet" href="../../css/daily.css" />`,
    linkedData: jsonLdScript(breadcrumbLd(trail)),
    scripts: `\n  <script type="application/json" id="daily-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>\n  <script src="../../js/daily-bridge.js"></script>\n  <script type="module" src="../../js/daily-quiz.js"></script>`
  });
}

/** The embed code a site owner pastes: the iframe plus a plain link, so the host page links to us. */
export function embedCode(exam) {
  return `<iframe src="${SITE}/embed/${exam.id}.html" title="${exam.name} question of the day" width="100%" height="520" style="border:0;max-width:600px" loading="lazy"></iframe>
<p><a href="${SITE}/daily/${exam.id}/">Free ${exam.name} practice questions</a> from SecurityCertPrep</p>`;
}

// embed/<exam>.html: today's question 1 in a small box other sites show in an iframe. Not indexed.
export function embedPage(exam, questions) {
  const link = `${SITE}/daily/${exam.id}/`;
  const data = { exam: exam.id, examName: exam.name, order: dailyOrder(questions), link };
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, follow" />
  <title>${esc(exam.name)} question of the day | SecurityCertPrep</title>
  <link rel="canonical" href="${link}" />
  <style>
    :root { --bg: #fff; --ink: #14213d; --muted: #52607a; --line: #d6dcea; --accent: #2457d6; --ok: #12733f; --okbg: #e3f6ea; --no: #b42318; --nobg: #fdecea; }
    @media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg: #111a2e; --ink: #e8edf7; --muted: #a3afc6; --line: #2b3954; --accent: #8db1ff; --ok: #5fd497; --okbg: #12341f; --no: #ff8a80; --nobg: #3a1717; } }
    :root[data-theme="dark"] { --bg: #111a2e; --ink: #e8edf7; --muted: #a3afc6; --line: #2b3954; --accent: #8db1ff; --ok: #5fd497; --okbg: #12341f; --no: #ff8a80; --nobg: #3a1717; }
    * { box-sizing: border-box; }
    html, body { height: 100%; }
    body { margin: 0; font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: var(--ink); background: transparent; }
    .e-box { display: flex; flex-direction: column; height: 100%; background: var(--bg); border: 1px solid var(--line); border-radius: 12px; padding: 16px 18px; max-width: 600px; }
    .e-q { flex: 1; min-height: 0; overflow-y: auto; }
    .e-head { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; color: var(--muted); margin-bottom: 8px; }
    .e-head strong { color: var(--accent); }
    .e-stem { font-weight: 600; margin: 0 0 12px; }
    .e-opts { display: grid; gap: 8px; }
    .e-opts button { display: flex; gap: 10px; align-items: flex-start; text-align: left; font: inherit; color: inherit; background: transparent; border: 1px solid var(--line); border-radius: 8px; padding: 8px 10px; cursor: pointer; }
    .e-opts button:hover:not(:disabled), .e-opts button:focus-visible { border-color: var(--accent); }
    .e-opts button:disabled { cursor: default; }
    .e-opts button b { color: var(--accent); }
    .e-opts .ok { border-color: var(--ok); background: var(--okbg); }
    .e-opts .no { border-color: var(--no); background: var(--nobg); }
    .e-why p { margin: 10px 0 0; }
    .e-verdict { font-weight: 700; }
    .e-verdict.ok { color: var(--ok); } .e-verdict.no { color: var(--no); }
    .e-foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; margin-top: 14px; padding-top: 10px; border-top: 1px solid var(--line); font-size: 13px; }
    .e-foot a { color: var(--accent); font-weight: 600; }
    .e-foot span { color: var(--muted); }
  </style>${UMAMI}
</head>
<body>
  <div class="e-box" id="box">
    <div class="e-head"><strong>${esc(exam.name)} question of the day</strong><span>SecurityCertPrep</span></div>
    <div class="e-q"><p class="e-stem">Loading today’s question…</p></div>
    <div class="e-foot"><a href="${link}" target="_blank" rel="noopener" ${track('embed-click', { exam: exam.id })}>Try today’s ${DAILY_COUNT} ${esc(exam.name)} questions →</a><span>Free, original practice questions. Unofficial.</span></div>
  </div>
  <script type="application/json" id="embed-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
  <script type="module" src="../js/embed-daily.js"></script>
</body>
</html>
`;
}

// daily/: one link per exam's daily quiz.
export function dailyHub(lastDay) {
  const cism = EXAMS.find((e) => e.id === 'cism');
  const trail = [
    { name: 'SecurityCertPrep', href: '../', absolute: `${SITE}/` },
    { name: 'Daily quiz', href: null, absolute: `${SITE}/daily/` }
  ];
  const orgs = [...new Set(EXAMS.map((e) => e.org))];
  const groups = orgs.map((org) => `
        <h2>${esc(org)}</h2>
        <ul class="d-exams">${EXAMS.filter((e) => e.org === org).map((e) => `<li><a href="${e.id}/"><strong>${esc(e.name)}</strong><span>${esc(e.title)}</span></a></li>`).join('')}</ul>`).join('');
  const body = `
    <main class="daily" id="daily">
      ${crumbs(trail)}
      <section class="d-hero">
        <p class="d-kicker"><span class="d-dot" aria-hidden="true"></span>Daily quiz</p>
        <h1>${DAILY_COUNT} free questions a day, for ${EXAMS.length} security exams</h1>
        <p class="lede">Pick your exam. Each day brings a new set with instant feedback, the trap in the wrong answers and a memory hook. Want one in your inbox each morning? Turn on the daily email on your Account page.</p>
      </section>
      <section class="d-more">${groups}
        ${lastDay ? `<p>The first ${lastDay} CISM sets stay up: <a href="day-1.html">CISM day 1</a> to <a href="day-${lastDay}.html">day ${lastDay}</a>.</p>` : ''}
      </section>
    </main>`;
  return page({
    title: 'Daily practice quiz for CISM, CISA, CISSP, Security+ and more | SecurityCertPrep',
    description: `A free daily quiz for ${EXAMS.length} security certifications: ${DAILY_COUNT} new original practice questions every day with instant feedback.`,
    url: '/daily/',
    depth: 1,
    exam: cism,
    disclaimer: 'ISACA, ISC2 or CompTIA. Exam names are trademarks of their owners.',
    body,
    head: `\n  <link rel="stylesheet" href="../css/daily.css" />`,
    linkedData: jsonLdScript(breadcrumbLd(trail))
  });
}

function dailyRedirect(dayFile) {
  const target = `${SITE}/daily/${dayFile}`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta http-equiv="refresh" content="0; url=${target}" />
  <link rel="canonical" href="${target}" />
  <title>Today’s practice questions | SecurityCertPrep</title>
  <meta property="og:image" content="${OG_IMAGE}" />
  <script>location.replace(${JSON.stringify(target)});</script>
</head>
<body style="background:#0f1316;color:#e9eef1;font-family:system-ui,sans-serif;padding:24px">
  <p>Opening <a href="${target}" style="color:#8db1ff">today’s practice questions</a>.</p>
  <p>Unofficial practice. Not affiliated with or endorsed by ISACA. CISM® is an ISACA trademark.</p>
</body>
</html>
`;
}

const PATH_IDS = ['secplus', 'cysa', 'pentest', 'securityx'];
const COMPTIA_PAGES = {
  secplus: { url: 'https://www.comptia.org/en-us/certifications/security/', who: 'Anyone starting in security, and the usual first CompTIA security exam. It covers the broad ground the other three build on.', experience: null },
  cysa: { url: 'https://www.comptia.org/en-us/certifications/cybersecurity-analyst/', who: 'Defenders who watch, triage and respond: SOC and security analysts, threat and vulnerability analysts.', experience: null },
  pentest: { url: 'https://www.comptia.org/en-us/certifications/pentest/', who: 'People who test systems by attacking them: penetration testers and red-team members.', experience: 'Recommended experience: 3–4 years in a penetration tester job role, with Network+ and Security+ or equivalent knowledge' },
  securityx: { url: 'https://www.comptia.org/en-us/certifications/securityx/', who: 'Experienced practitioners and architects who design and decide, not only operate.', experience: 'Recommended experience: minimum of 10 years of general hands-on IT experience, including 5 years of hands-on security' }
};
const SOURCE_MONTH = 'December 2026';

function sampleQuestion(exam) {
  const bank = JSON.parse(fs.readFileSync(path.join(ROOT, exam.data), 'utf8'));
  return (bank.questions || []).find((q) => !q.id.startsWith('fv2-') && q.trap && q.stem.length < 320 && q.options.every((o) => o.length < 140)) || null;
}

function comptiaPathPage() {
  const exams = PATH_IDS.map((id) => EXAMS.find((e) => e.id === id));
  const url = '/compare/comptia-security-path.html';
  const trail = [
    { name: 'SecurityCertPrep', href: '../', absolute: `${SITE}/` },
    { name: 'Security+ vs CySA+ vs PenTest+ vs SecurityX', href: null, absolute: `${SITE}${url}` }
  ];
  const head = exams.map((e) => `<th scope="col">${esc(e.name)}</th>`).join('');
  const row = (label, fn) => `<tr><th scope="row">${label}</th>${exams.map((e) => `<td>${fn(e)}</td>`).join('')}</tr>`;
  const domainCell = (e) => `<ul>${e.domains.map((d) => `<li>${esc(d.name)} (${pct(d.weight)})</li>`).join('')}</ul>`;
  const table = `
      <table class="facts">
        <thead><tr><th scope="col">&nbsp;</th>${head}</tr></thead>
        <tbody>
        ${row('Exam code', (e) => esc(e.title.match(/\(([^)]+)\)/)[1]))}
        ${row('Format', (e) => esc(asSentence(e.format)))}
        ${row('Domains and weights', domainCell)}
        </tbody>
      </table>
      <p>Format and domain weights come from the exam outlines used for the practice banks on this site. The real exams also include performance-based questions; check the official page before you book.</p>`;
  const who = exams.map((e) => `
      <h3>${esc(e.name)}</h3>
      <p>${esc(COMPTIA_PAGES[e.id].who)} <a href="${COMPTIA_PAGES[e.id].url}" rel="noopener">Official ${esc(e.name)} page on comptia.org</a>.</p>`).join('');
  const experience = exams.filter((e) => COMPTIA_PAGES[e.id].experience).map((e) =>
    `<li><strong>${esc(e.name)}:</strong> “${esc(COMPTIA_PAGES[e.id].experience)}” (<a href="${COMPTIA_PAGES[e.id].url}" rel="noopener">comptia.org</a>, as of ${SOURCE_MONTH})</li>`).join('');
  const samples = exams.map((e) => {
    const q = sampleQuestion(e);
    return q ? `
      <h3>${esc(e.name)} sample question</h3>${questionHtml(q, 1)}
      <p><a class="btn quiet" href="../?exam=${e.id}#/practice">Practise ${esc(e.name)} free</a> <a href="../${e.id}/">${esc(e.name)} guide</a></p>` : '';
  }).join('');
  const body = `
    <main>
      ${crumbs(trail)}
      <h1>Security+ vs CySA+ vs PenTest+ vs SecurityX: which CompTIA security exam first?</h1>
      <p class="lede">The CompTIA security path starts with Security+, branches into CySA+ (defence) or PenTest+ (offence), and tops out at SecurityX. Here is who each exam is for, how the formats and domains differ, and a real practice question from each.</p>
      <h2>The path in order</h2>
      <ol>
        <li><strong>Security+</strong>: the broad foundation.</li>
        <li><strong>CySA+</strong> or <strong>PenTest+</strong>: pick the defensive or the offensive branch. Many people take both over time.</li>
        <li><strong>SecurityX</strong>: the advanced, architect-level exam.</li>
      </ol>
      <p>This is a suggested order, not a rule. We have not seen a CompTIA page that makes any of these exams a prerequisite for another.</p>
      <h2>Who each exam is for</h2>${who}
      <h2>Side by side</h2>${table}
      <h2>Recommended experience</h2>
      <p>Only figures stated on CompTIA’s own pages are repeated here. The Security+ and CySA+ pages did not state a recommended experience line when checked, so none is given. We do not quote prices or renewal terms: they change, so read them on comptia.org.</p>
      ${experience ? `<ul>${experience}</ul>` : ''}
      <h2>One sample question from each exam</h2>
      <p>Original questions from our banks. Try each one before you open the answer.</p>${samples}
      <h2>Start practising</h2>
      <p>${exams.map((e) => `<a href="../${e.id}/">${esc(e.name)} practice questions</a>`).join(' · ')}</p>
    </main>`;
  return page({
    title: 'Security+ vs CySA+ vs PenTest+ vs SecurityX: which first? | SecurityCertPrep',
    description: 'Compare CompTIA Security+, CySA+, PenTest+ and SecurityX: the path in order, who each is for, exam format and domain weights, and a free sample question from each.',
    url, depth: 1, exam: exams[0], body,
    linkedData: jsonLdScript(breadcrumbLd(trail))
  });
}

// Experience and CPE figures below were read from the official pages on the date in AS_OF.
// Exam fees are left out: neither official page we could read states one.
const AS_OF = 'December 2026';
const COMPARE_SAMPLES = [
  { examId: 'cism', id: 'd1-003' },
  { examId: 'cisa', id: 'cisa-d1-003' },
  { examId: 'cissp', id: 'cissp-d1-002' }
];

/** A free CVSS v3.1 base score calculator (js/cvss.js does the maths, js/cvss-page.js the form). */
function cvssPage() {
  const pentest = EXAMS.find((e) => e.id === 'pentest');
  const url = '/tools/cvss-calculator.html';
  const crumbList = [
    { name: 'SecurityCertPrep', href: '../', absolute: `${SITE}/` },
    { name: 'CVSS v3.1 calculator', href: null, absolute: `${SITE}${url}` }
  ];
  const fieldsets = CVSS_METRICS.map((m) => `
        <fieldset class="cvss-metric">
          <legend>${esc(m.name)} (${m.id})</legend>
          <div class="cvss-options">${m.values.map(([v, label]) => `<label><input type="radio" name="${m.id}" value="${v}"${CVSS_DEFAULT[m.id] === v ? ' checked' : ''} /> ${esc(label)}</label>`).join('')}</div>
        </fieldset>`).join('');
  const example = (vector, note) => {
    const r = cvssScore(parseCvss(vector));
    return `<tr><td><a href="#CVSS:3.1/${vector}"><code>${vector}</code></a></td><td>${r.score.toFixed(1)} ${r.severity}</td><td>${esc(note)}</td></tr>`;
  };
  const start = cvssScore(CVSS_DEFAULT);
  const practice = (exam, slug, label) => `<a class="btn${exam === 'pentest' ? '' : ' quiet'}" href="../?exam=${exam}&amp;topic=${slug}#/practice" ${track('tool-practice-click', { exam, page: 'tool', cta: 'cvss' })}>${label}</a>`;
  const body = `
    <main>
      ${crumbs(crumbList)}
      <h1>CVSS v3.1 calculator</h1>
      <p class="lede">Choose the eight base metrics, or paste a vector, to get the CVSS v3.1 base score and severity. The score is worked out in your browser with the formulas from the FIRST specification; nothing you enter is sent anywhere.</p>
      <form class="cvss" id="cvss" aria-describedby="cvss-result">${fieldsets}
        <div class="cvss-result" id="cvss-result" role="status" aria-live="polite">
          <p class="cvss-score"><b id="cvss-score">${start.score.toFixed(1)}</b> <span id="cvss-severity" class="cvss-sev" data-sev="${start.severity}">${start.severity}</span></p>
          <p class="reviewed">Impact <span id="cvss-impact">${start.impact.toFixed(1)}</span> · Exploitability <span id="cvss-expl">${start.exploitability.toFixed(1)}</span></p>
          <p><code id="cvss-vector">${vectorCvss(CVSS_DEFAULT)}</code></p>
        </div>
        <label class="cvss-paste">Paste a vector<input type="text" id="cvss-input" spellcheck="false" autocomplete="off" placeholder="CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H" /></label>
        <p class="reviewed" id="cvss-error" role="alert"></p>
        <noscript><p>The calculator needs JavaScript. The worked examples below show scores for common vectors.</p></noscript>
      </form>
      <h2>How the base score is worked out</h2>
      <p>The base score combines two parts. <strong>Exploitability</strong> comes from Attack Vector, Attack Complexity, Privileges Required and User Interaction: how easy the flaw is to reach and use. <strong>Impact</strong> comes from the loss of confidentiality, integrity and availability. <strong>Scope</strong> says whether a successful attack reaches beyond the vulnerable component’s own security authority, for example escaping a virtual machine. When scope is changed, Privileges Required weighs less and the total is multiplied by 1.08. If there is no impact at all, the score is 0. The result is rounded <em>up</em> to one decimal and capped at 10.</p>
      <table class="facts cvss-table">
        <thead><tr><th scope="col">Score</th><th scope="col">Severity (v3.1)</th></tr></thead>
        <tbody><tr><td>0.0</td><td>None</td></tr><tr><td>0.1–3.9</td><td>Low</td></tr><tr><td>4.0–6.9</td><td>Medium</td></tr><tr><td>7.0–8.9</td><td>High</td></tr><tr><td>9.0–10.0</td><td>Critical</td></tr></tbody>
      </table>
      <h2>Worked examples</h2>
      <table class="facts cvss-table">
        <thead><tr><th scope="col">Vector</th><th scope="col">Score</th><th scope="col">What it describes</th></tr></thead>
        <tbody>
          ${example('AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H', 'Anyone on the network can take the component over, with no login and no help')}
          ${example('AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N', 'Anyone on the network can read everything, but change nothing')}
          ${example('AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H', 'A local user can take full control: a typical privilege escalation')}
          ${example('AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N', 'Reflected cross-site scripting: the victim must click, and the script runs in their browser')}
        </tbody>
      </table>
      <h2>What the base score leaves out</h2>
      <ul>
        <li><strong>Exploitation in the wild.</strong> The base score never changes when exploit code appears. Temporal metrics (Threat metrics in CVSS v4.0), EPSS and the CISA Known Exploited Vulnerabilities catalog cover that.</li>
        <li><strong>Your environment.</strong> How important the asset is to you, and the controls around it, belong in the environmental metrics or your own risk rating, not in a changed base score.</li>
        <li><strong>The version.</strong> A CVSS v4.0 score uses different metrics and formulas. Always quote the version and the vector with a score. This calculator covers v3.1 (v3.0 vectors score the same way here).</li>
      </ul>
      <p>Read more in <a href="../cysa/cvss-scoring.html">reading a CVSS vector (CySA+)</a> and <a href="../pentest/cvss-scoring.html">CVSS, EPSS and KEV for a test report (PenTest+)</a>.</p>
      <h2>Practise CVSS questions</h2>
      <p>Exam questions rarely ask you to calculate a score. They ask what a metric means, which finding to fix first, or what a score leaves out. Try the free questions on this topic.</p>
      <div class="actions">
        ${practice('pentest', 'cvss-scoring', 'PenTest+ CVSS questions')}
        ${practice('cysa', 'cvss-scoring', 'CySA+ CVSS questions')}
      </div>
      <p class="reviewed">CVSS is a published standard of FIRST.Org, Inc. This calculator is an independent implementation of the v3.1 base formulas; check important scores against the <a href="https://www.first.org/cvss/calculator/3.1" rel="noopener">official FIRST calculator</a>.</p>
    </main>`;
  return page({
    title: 'CVSS v3.1 Calculator: Base Score and Severity | SecurityCertPrep',
    description: 'Free CVSS v3.1 base score calculator. Pick the metrics or paste a vector to get the score and severity, with worked examples and what the score leaves out.',
    url, depth: 1, exam: pentest, body, pageType: 'tool',
    disclaimer: 'FIRST.Org or CompTIA. CVSS is a FIRST standard; PenTest+ and CySA+ are CompTIA trademarks.',
    linkedData: jsonLdScript(breadcrumbLd(crumbList)),
    scripts: `\n  <script type="module" src="../js/cvss-page.js"></script>`
  });
}

function comparePage() {
  const [cism, cisa, cissp] = ['cism', 'cisa', 'cissp'].map((id) => EXAMS.find((e) => e.id === id));
  const all = [cism, cisa, cissp];
  const url = '/compare/cism-vs-cisa-vs-cissp.html';
  const crumbList = [
    { name: 'SecurityCertPrep', href: '../', absolute: `${SITE}/` },
    { name: 'CISM vs CISA vs CISSP', href: null, absolute: `${SITE}${url}` }
  ];
  const cells = (fn) => all.map((e) => `<td>${fn(e)}</td>`).join('');
  const domainCell = (e) => `<ul>${e.domains.map((d) => `<li>${esc(d.name)} (${pct(d.weight)})</li>`).join('')}</ul>`;
  const source = (href, label) => `<a href="${href}" rel="noopener">${label}</a>`;
  const samples = COMPARE_SAMPLES.map((s, i) => {
    const exam = all.find((e) => e.id === s.examId);
    const bank = JSON.parse(fs.readFileSync(path.join(ROOT, exam.data), 'utf8')).questions;
    const q = bank.find((x) => x.id === s.id);
    if (!q) throw new Error(`compare sample ${s.id} not found in ${exam.data}`);
    return `
${questionHtml(q, i + 1)}`;
  }).join('\n');
  const body = `
    <main>
      ${crumbs(crumbList)}
      <h1>CISM vs CISA vs CISSP: which security certification should you take?</h1>
      <p class="lede">CISM is for people who manage a security program, CISA is for people who audit systems and controls, and CISSP is for hands-on practitioners and architects who work across the whole field. This guide compares them side by side and helps you choose.</p>
      <div class="actions">
        <a class="btn" href="../?exam=cism#/practice">Practise CISM</a>
        <a class="btn quiet" href="../?exam=cisa#/practice">Practise CISA</a>
        <a class="btn quiet" href="../?exam=cissp#/practice">Practise CISSP</a>
      </div>
      <h2>Who each certification is for</h2>
      <ul>
        <li><strong>CISM (manager).</strong> You decide how security fits the business: governance, risk appetite, the security program and incident response. Typical roles are security manager, head of security and CISO.</li>
        <li><strong>CISA (auditor).</strong> You check that systems and controls work and report on them independently. Typical roles are IT auditor, internal auditor and compliance or assurance lead.</li>
        <li><strong>CISSP (practitioner and architect).</strong> You design, build and run security across many technical areas, from networks and identity to software and operations. Typical roles are security engineer, architect, analyst and consultant.</li>
      </ul>
      <h2>Side-by-side comparison</h2>
      <table class="facts compare">
        <tr><th></th>${all.map((e) => `<th scope="col">${e.name}</th>`).join('')}</tr>
        <tr><th scope="row">Full name</th>${cells((e) => esc(e.title))}</tr>
        <tr><th scope="row">Awarded by</th>${cells((e) => esc(e.org))}</tr>
        <tr><th scope="row">Exam format</th>${cells((e) => esc(asSentence(e.format)))}</tr>
        <tr><th scope="row">Domains and weights</th>${cells(domainCell)}</tr>
        <tr><th scope="row">Outline</th>${cells((e) => esc(e.outlineNote))}</tr>
        <tr><th scope="row">Experience</th>
          <td>At least 5 years of professional information security management work experience. ${source('https://www.isaca.org/credentialing/cism/get-cism-certified', 'ISACA')}</td>
          <td>At least 5 years of professional information systems auditing, control or security work experience, gained within the 10 years before you apply. ${source('https://www.isaca.org/credentialing/cisa/get-cisa-certified', 'ISACA')}</td>
          <td>At least 5 years of cumulative, full-time experience in two or more of the eight domains. A degree or an approved credential can cover up to one year. Without the experience you can pass the exam and become an Associate of ISC2, then have six years to gain it. ${source('https://www.isc2.org/certifications/cissp/cissp-experience-requirements', 'ISC2')}</td></tr>
        <tr><th scope="row">Keeping it current (CPE)</th>
          <td>120 CPE hours per three-year period, at least 20 per year. ${source('https://www.isaca.org/credentialing/cism/get-cism-certified', 'ISACA')}</td>
          <td>120 CPE hours per three-year period, at least 20 per year. ${source('https://www.isaca.org/credentialing/cisa/get-cisa-certified', 'ISACA')}</td>
          <td>Not confirmed here. Check ${source('https://www.isc2.org/certifications/cissp', 'ISC2')}.</td></tr>
      </table>
      <p class="fine">Experience and CPE figures are as of ${AS_OF}, from the linked official pages. Exam fees are left out because we could not confirm them on the official pages. Check the awarding body before you pay or apply, since requirements change.</p>
      <h2>Which should you take first?</h2>
      <ul>
        <li><strong>You want to lead a security program or become a CISO:</strong> start with CISM. It speaks to governance, risk and program management.</li>
        <li><strong>You work in audit, assurance or compliance:</strong> start with CISA. It is built around how audits are planned, evidenced and reported.</li>
        <li><strong>You build or run technical security, or want the broadest base:</strong> start with CISSP. Its eight domains cover the widest range of topics.</li>
        <li><strong>You are moving from technical work into management:</strong> CISSP first for breadth, then CISM once you manage people or programs.</li>
        <li><strong>You are moving from audit into security leadership:</strong> CISA first, then CISM, since the governance and risk thinking carries over.</li>
        <li><strong>Not sure:</strong> pick the one that matches the job you want in two years, not the one you have today. Check that you meet the experience requirement above.</li>
      </ul>
      <p>We make no claims here about pass rates or salaries. Neither is something we can source.</p>
      <h2>Try one question from each exam</h2>
      <p>All three are original questions from our free banks. Pick an answer in your head, then open it and read the trap.</p>
${samples}
      <h2>Start practising</h2>
      <div class="actions">
        <a class="btn" href="../cism/">CISM practice</a>
        <a class="btn" href="../cisa/">CISA practice</a>
        <a class="btn" href="../cissp/">CISSP practice</a>
      </div>
    </main>`;
  return page({
    title: 'CISM vs CISA vs CISSP: Which Should You Take? | SecurityCertPrep',
    description: 'CISM vs CISA vs CISSP compared: who each is for, exam format, domains and weights, experience and CPE, and which to take first. Free practice for each.',
    url, depth: 1, exam: cism, body,
    disclaimer: 'ISACA or ISC2. CISM® and CISA® are ISACA trademarks; CISSP® is a registered mark of ISC2, Inc.',
    linkedData: jsonLdScript(breadcrumbLd(crumbList))
  });
}

// ---- CISM flagship pages (content in scripts/seo-content/cism.mjs) ----

const nf = (n) => n.toLocaleString('en-US');

/** A sample with its answer, explanation, why the other options lose, the principle and its domain. */
function sampleArticle(q, exam, { n = null, principle = '', others = '', note = '', level = 3 } = {}) {
  const domain = domainById(exam, q.domain);
  const options = q.options.map((o) => `<li>${esc(o)}</li>`).join('');
  return `
      <article class="q" id="${esc(q.id)}">
        <h${level}>${n ? `${n}. ` : ''}${esc(q.stem)}</h${level}>
        <ol type="A">${options}</ol>
        <details>
          <summary>Show the answer</summary>
          <p class="right">${LETTERS[q.answer]}. ${esc(q.options[q.answer])}</p>
          <p>${esc(q.explanation)}</p>
          ${others ? `<p><strong>Why not the others:</strong> ${esc(others)}</p>` : ''}
          ${note ? `<p><strong>Reasoning:</strong> ${esc(note)}</p>` : ''}
          ${q.trap ? `<p class="trap"><strong>Trap:</strong> ${esc(q.trap)}</p>` : ''}
          ${principle ? `<p><strong>Principle tested:</strong> ${esc(principle)}</p>` : ''}
          <p class="q-meta">Domain ${domain.id}: ${esc(domain.name)} · <a href="${esc(q.topicHref || '')}">${esc(q.topic)} practice</a></p>
        </details>
      </article>`;
}

/** Ids already shown as samples on indexable topic pages: the only bank questions these pages may reuse. */
function publicSamples(exam, groups) {
  const out = new Map();
  for (const group of groups) {
    if (group.redirectTo || group.noindex) continue;
    for (const q of samplePick(group.items)) out.set(q.id, { ...q, topicHref: `${group.slug}.html` });
  }
  return out;
}

/** "Start here" links on the AAIA and AAISM hubs: topic pages that already get impressions. */
function aiStartBlock(exam, groups) {
  const config = AI_HUB_START[exam.id];
  if (!config) return '';
  const live = new Map(groups.filter((group) => !group.redirectTo && !group.noindex).map((group) => [group.slug, group]));
  const items = config.start.filter(([key]) => live.has(key)).map(([key, line]) =>
    `<li><a href="${key}.html">${esc(live.get(key).topic)}</a>: ${esc(line)}</li>`);
  if (!items.length) return '';
  return `<h2>Start here: ${esc(config.covers)} topics</h2>
      <ul class="start-here">
        ${items.join('\n        ')}
      </ul>
      `;
}

/** Sample questions for an exam hub: at least one per domain, six or more in all, each from a different topic, biggest topics first. */
export function hubSamples(exam, groups) {
  const size = new Map(groups.map((g) => [`${g.slug}.html`, g.items.length]));
  const left = [...publicSamples(exam, groups).values()].sort((a, b) => size.get(b.topicHref) - size.get(a.topicHref));
  const out = [];
  const used = new Set();
  const want = Math.max(6, exam.domains.length);
  for (let before = -1; out.length < want && out.length > before;) {
    before = out.length;
    for (const domain of exam.domains) {
      const q = out.length < want && left.find((x) => x.domain === domain.id && !used.has(x.topicHref));
      if (!q) continue;
      used.add(q.topicHref);
      out.push(q);
    }
  }
  return out.sort((a, b) => a.domain - b.domain);
}

function hubSampleBlock(exam, groups, count) {
  const samples = hubSamples(exam, groups);
  if (!samples.length) return '';
  return `<h2 id="samples">Try ${samples.length} ${esc(exam.name)} questions</h2>
      <p>They cover every domain. Pick your answer before you open the explanation.</p>${samples.map((q, i) => `${questionHtml(q, i + 1)}
      <p class="meta">Domain ${q.domain}: ${esc(domainById(exam, q.domain).name)} · <a href="${q.topicHref}">More on ${esc(q.topic)}</a></p>`).join('')}
      <div class="actions"><a class="btn" href="../?exam=${exam.id}#/practice" ${track('seo-practice-click', { exam: exam.id, page: 'hub', cta: 'samples' })}>Practise all ${count.toLocaleString('en-US')} questions</a></div>
      `;
}

function pickSample(pub, id) {
  const q = pub.get(id);
  if (!q) throw new Error(`${id} is not a public topic-page sample, so it cannot be shown here`);
  return q;
}

/** Rewrites a topic link for a page that sits deeper than /cism/. */
function deeper(q, prefix) {
  return { ...q, topicHref: `${prefix}${q.topicHref}` };
}

const sourcesList = () => `<ul class="sources">${CISM.SOURCES.map((s) => `<li><a href="${s.href}" rel="noopener">${esc(s.label)}</a></li>`).join('')}</ul>`;
const reviewedLine = () => `<p class="reviewed">Exam facts last checked against ISACA’s pages on <time datetime="${CISM.REVIEWED}">${CISM.REVIEWED_LABEL}</time>. Applies to the CISM exam outline in use from ${CISM.EXAM_FACTS.outlineDate}.</p>`;

/**
 * A short study path on the CISSP and CISM hubs, built only from features the site already has.
 * `topicLinks` is already-escaped anchor HTML; `guideHtml` is optional trusted HTML appended to step 3.
 */
export function freeStudyPlan(exam, { topicLinks = '', guideHtml = '' } = {}) {
  const e = encodeURIComponent(exam.id);
  const where = { exam: exam.id, page: 'hub', cta: 'study-plan' };
  return `<h2 id="study-plan">Free ${esc(exam.name)} study plan</h2>
      <p>A simple path through the free tools on this site. Adjust the pace to your own exam date.</p>
      <ol class="study-plan">
        <li><strong>Start with today’s quiz.</strong> Answer the <a href="../daily/${e}/" ${track('seo-daily-click', where)}>daily 10-question quiz</a> and read every explanation, including those for options you rejected.</li>
        <li><strong>Practise one domain at a time.</strong> Pick the domain you know least from the list on this page and open <a href="../?exam=${e}#/practice" ${track('seo-practice-click', where)}>domain practice</a>.</li>
        <li><strong>Read a topic page when you miss a concept.</strong> ${topicLinks ? `Good places to begin: ${topicLinks}.` : 'Each domain above lists its topic pages.'}${guideHtml}</li>
        <li><strong>Retry misses with spaced repetition.</strong> Questions you get wrong come back through <a href="../?exam=${e}#/srs" ${track('seo-practice-click', where)}>spaced repetition</a> and the mistake notebook.</li>
        <li><strong>Check progress with a timed mock.</strong> After each week, take the <a href="../?exam=${e}#/mock" ${track('seo-mock-click', where)}>free 25-question mock</a> and choose the next domain to work on.</li>
      </ol>
      <p>This is a self-study routine, not official training, and a practice score does not predict your exam result. SecurityCertPrep is unofficial and not affiliated with or endorsed by ${esc(exam.org)}.</p>
      `;
}

const topTopicLinks = (groups) => groups.filter((g) => !g.redirectTo && !g.noindex)
  .sort((a, b) => b.items.length - a.items.length).slice(0, 3)
  .map((g) => `<a href="${g.slug}.html">${esc(g.topic)}</a>`).join(', ');

export function cismLanding(exam, questions, groups, pub) {
  const count = questions.length;
  const counts = new Map(exam.domains.map((d) => [d.id, questions.filter((q) => q.domain === d.id).length]));
  const crumbsList = [
    { name: 'SecurityCertPrep', href: '../', absolute: `${SITE}/` },
    { name: 'CISM', href: null, absolute: `${SITE}/cism/` }
  ];
  const cta = (event, place) => track(event, { exam: 'cism', page: 'hub', cta: place });
  const samples = CISM.LANDING_SAMPLES.map((s, i) => sampleArticle(pickSample(pub, s.id), exam, { n: i + 1, principle: s.principle, others: s.others })).join('');
  const domainCards = exam.domains.map((d) => {
    const topics = groups.filter((g) => !g.redirectTo && g.primaryDomain === d.id && !g.noindex)
      .sort((a, b) => b.items.length - a.items.length).slice(0, 6)
      .map((g) => `<a href="${g.slug}.html">${esc(g.topic)}</a>`).join(' · ');
    return `<li><span class="w">${pct(d.weight)}</span><h3><a href="domain-${d.id}/" ${track('seo-domain-click', { exam: 'cism', page: 'hub', domain: `d${d.id}` })}>Domain ${d.id}: ${esc(d.name)}</a></h3>
          <p>${esc(CISM.DOMAIN_PAGES[d.id].lede)}</p>
          <p class="topics">${nf(counts.get(d.id))} practice questions. Popular topics: ${topics}</p></li>`;
  }).join('\n        ');
  const faq = [
    ['Are the CISM practice questions free?', `Yes. All ${nf(count)} practice questions, their explanations, the daily quiz, 25-question quick mocks and the mistake notebook are free. Full-length 150-question mocks, unseen-question mocks and readiness analytics are planned for an optional paid exam pass, which is not on sale yet.`],
    ['Do I need an account?', 'No. You can practise without registering; your progress is kept in this browser. A free account is optional and lets your progress follow you to another device.'],
    ['How many questions are available?', `${nf(count)} CISM questions across the four domains. Each topic page shows up to ${SAMPLE_PER_TOPIC} samples; the rest are in the practice app.`],
    ['How long is the CISM exam?', `ISACA states ${CISM.EXAM_FACTS.questions} multiple-choice questions in four hours (${CISM.EXAM_FACTS.minutes} minutes), scored on a ${CISM.EXAM_FACTS.scale} scale with ${CISM.EXAM_FACTS.pass} needed to pass.`],
    ['What are the CISM domains?', exam.domains.map((d) => `Domain ${d.id}, ${d.name} (${pct(d.weight)})`).join('; ') + '.'],
    ['Are these official ISACA questions?', 'No. SecurityCertPrep is independent and is not affiliated with or endorsed by ISACA. The questions are original practice items, not exam questions or dumps.'],
    ['How should I review incorrect answers?', 'Read why the right answer is right and why yours was tempting, then write one line on what the examiner wanted. The mistake notebook collects your misses so you can retry them later.'],
    ['Can I take a timed practice test?', 'Yes. The free quick mock is 25 questions with a timer based on the real exam’s pace. Full-length timed mocks are part of the planned exam pass.'],
    ['Is my progress saved?', 'Yes, in this browser without an account. With a free account it is also saved to your account.'],
    ['Does the practice score predict an exam pass?', 'No. Our questions are original and are not calibrated to ISACA’s scoring, so a practice score cannot forecast your result. Use it to find weak domains.']
  ];
  const body = `
    <main class="landing">
      ${crumbs(crumbsList)}
      <section class="hero">
        <h1>Free CISM practice questions</h1>
        <p class="lede">Practise with ${nf(count)} original questions across all four CISM domains. See why each answer is right, why the alternatives are wrong and what the examiner is testing.</p>
        <div class="actions">
          <a class="btn" href="../?exam=cism#/practice" ${cta('seo-practice-click', 'hero')}>Start practising free</a>
          <a class="btn quiet" href="../?exam=cism#/mock" ${cta('seo-mock-click', 'hero')}>Take a free 25-question mock</a>
          <a class="btn quiet" href="../daily/cism/" ${cta('seo-daily-click', 'hero')}>Try today’s 10 questions</a>
        </div>
        <ul class="trust">
          <li>No registration needed for free practice</li>
          <li>An explanation and the trap for every answer</li>
          <li>Original questions, not exam dumps</li>
          <li>All four domains of the ${esc(CISM.EXAM_FACTS.outlineDate)} outline</li>
          <li>Independent and unofficial</li>
        </ul>
      </section>
      <nav class="toc" aria-label="On this page"><a href="#samples">Sample questions</a> · <a href="#exam">The exam</a> · <a href="#domains">Domains</a> · <a href="#approach">How to answer</a> · <a href="#study">How to study</a> · <a href="#study-plan">Free study plan</a> · <a href="#free">Free and paid</a> · <a href="#faq">FAQ</a></nav>

      <h2 id="samples">Ten CISM sample questions with explanations</h2>
      <p>Pick an answer in your head, then open it. Each explanation shows why the other options lose and which management principle the question tests.</p>
      ${samples}
      <div class="actions"><a class="btn" href="../?exam=cism#/practice" ${cta('seo-practice-click', 'after-samples')}>Practise ${nf(count - CISM.LANDING_SAMPLES.length)} more questions</a></div>

      <h2 id="exam">How the CISM exam is structured</h2>
      <table class="facts">
        <tr><th scope="row">Questions</th><td>${CISM.EXAM_FACTS.questions} multiple-choice</td></tr>
        <tr><th scope="row">Time</th><td>4 hours (${CISM.EXAM_FACTS.minutes} minutes)</td></tr>
        <tr><th scope="row">Scoring</th><td>Scaled ${CISM.EXAM_FACTS.scale}; ${CISM.EXAM_FACTS.pass} or higher passes</td></tr>
        <tr><th scope="row">Outline</th><td>Updated exam available from ${CISM.EXAM_FACTS.outlineDate}</td></tr>
        <tr><th scope="row">Awarded by</th><td>ISACA</td></tr>
      </table>
      <p>What changed in the new outline, and what it means for your preparation: <a href="guides/cism-exam-outline-2026.html">the 2026 CISM exam outline</a>. To compare certifications, see <a href="../compare/cism-vs-cisa-vs-cissp.html">CISM vs CISA vs CISSP</a>.</p>

      <h2 id="domains">What each domain tests</h2>
      <ul class="domains">
        ${domainCards}
      </ul>

      <h2 id="approach">How to answer management scenarios</h2>
      <p>CISM rewards the answer an information security manager would give: start from the business objective, put the decision with its owner, get the sequence right and fix causes rather than symptoms. Read <a href="guides/think-like-a-cism-manager.html">how to think like a CISM manager</a>.</p>
      <p>The qualifier word tells you which kind of right answer is wanted. FIRST asks for sequence, BEST for the strongest overall option, MOST for degree and PRIMARY for the main purpose. The method and examples are in <a href="guides/first-best-most-questions.html">FIRST, BEST, MOST and PRIMARY questions</a>.</p>

      <h2 id="study">How to study with this site</h2>
      <ul>
        <li><strong>Review incorrect answers properly.</strong> For each miss, read why your choice was tempting and write one line on what the examiner wanted.</li>
        <li><strong>Use the mistake notebook.</strong> Every miss goes there. Retry them on review days until you get them right for the right reason.</li>
        <li><strong>Take a quick mock at checkpoints.</strong> A 25-question timed mock after each week of study shows which domain to fix next.</li>
        <li><strong>Keep the schedule realistic.</strong> Short daily sessions beat occasional long ones. Our <a href="guides/30-day-study-plan.html">illustrative 30-day study plan</a> shows one way to pace it.</li>
        <li><strong>Start without signing up.</strong> Open the practice app, pick a domain and answer. Your progress stays in this browser.</li>
      </ul>

      ${freeStudyPlan(exam, { topicLinks: topTopicLinks(groups), guideHtml: ' The <a href="guides/30-day-study-plan.html">30-day study plan</a> shows one way to pace it.' })}
      <h2 id="free">What is free and what is planned</h2>
      <p>Free: every practice question with its explanation, the daily quiz, 25-question quick mocks, the mistake notebook and spaced repetition. Planned for an optional paid exam pass: full-length 150-question mocks, unseen-question mocks and readiness analytics. The exam pass is not on sale yet.</p>

      <h2 id="faq">Frequently asked questions</h2>
      <div class="faq">${faq.map(([q, a]) => `
        <h3>${esc(q)}</h3>
        <p>${esc(a)}</p>`).join('')}
      </div>

      <h2>Sources</h2>
      ${sourcesList()}
      ${reviewedLine()}
    </main>`;
  return { body, title: 'Free CISM Practice Questions with Explanations | SecurityCertPrep',
    description: `Prepare for CISM with ${nf(count)} free practice questions, detailed explanations, 25-question timed quick mocks and all four ISACA domains. No registration required.`,
    crumbs: crumbsList };
}

export function cismDomainPage(exam, domain, questions, groups, pub) {
  const content = CISM.DOMAIN_PAGES[domain.id];
  const url = `/cism/domain-${domain.id}/`;
  const trail = [
    { name: 'SecurityCertPrep', href: '../../', absolute: `${SITE}/` },
    { name: 'CISM', href: '../', absolute: `${SITE}/cism/` },
    { name: `Domain ${domain.id}: ${domain.name}`, href: null, absolute: `${SITE}${url}` }
  ];
  const count = questions.filter((q) => q.domain === domain.id).length;
  const topics = groups.filter((g) => !g.redirectTo && !g.noindex && g.primaryDomain === domain.id)
    .sort((a, b) => b.items.length - a.items.length || a.topic.localeCompare(b.topic));
  const scenarios = content.scenarios.map((s, i) => sampleArticle(deeper(pickSample(pub, s.id), '../'), exam, { n: i + 1, note: s.note })).join('');
  const others = exam.domains.filter((d) => d.id !== domain.id).map((d) => `<a href="../domain-${d.id}/">Domain ${d.id}: ${esc(d.name)}</a>`).join(' · ');
  const cta = (place) => track('seo-domain-practice-click', { exam: 'cism', page: 'domain', domain: `d${domain.id}`, cta: place });
  // Opens Practice with this domain offered (js/app.js reads ?domain= only together with ?exam=).
  const practiceHref = `../../?exam=cism&amp;domain=${domain.id}#/practice`;
  const body = `
    <main>
      ${crumbs(trail)}
      <h1>CISM Domain ${domain.id}: ${esc(domain.name)}</h1>
      <p class="lede">${esc(content.lede)} It is ${pct(domain.weight)} of the exam.</p>
      <div class="actions"><a class="btn" href="${practiceHref}" ${cta('hero')}>Practise ${nf(count)} Domain ${domain.id} questions free</a></div>
      <h2>Decisions this domain tests</h2>
      <ul>${content.decisions.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
      <h2>Key concepts</h2>
      <dl class="concepts">${content.concepts.map(([t, d]) => `<dt>${esc(t)}</dt><dd>${esc(d)}</dd>`).join('')}</dl>
      <h2>Common mistakes</h2>
      <ul>${content.mistakes.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>
      <h2>Worked scenarios</h2>
      <p>Original questions from our practice bank, with the reasoning behind every option.</p>
      ${scenarios}
      <h2>Revision checklist</h2>
      <ul class="checklist">${content.checklist.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
      <h2>Domain ${domain.id} practice topics</h2>
      <ul class="related">
        ${topics.map((g) => `<li><a href="../${g.slug}.html">${esc(g.topic)}</a> <span class="count">${g.items.length} ${questionWord(g.items.length)}</span></li>`).join('\n        ')}
      </ul>
      <div class="actions"><a class="btn" href="${practiceHref}" ${cta('after-topics')}>Start Domain ${domain.id} practice</a></div>
      <p>The button opens free practice with Domain ${domain.id} selected. No account needed.</p>
      <h2>Study guides</h2>
      <p>${CISM.GUIDES.map((g) => `<a href="../guides/${g.slug}.html">${esc(g.title)}</a>`).join(' · ')}</p>
      <h2>Other CISM domains</h2>
      <p>${others}</p>
      <p><a href="../">Back to the CISM practice questions overview</a></p>
      ${reviewedLine()}
    </main>`;
  return {
    file: `cism/domain-${domain.id}/index.html`,
    url,
    html: page({
      title: `CISM Domain ${domain.id}: ${domain.name} (${pct(domain.weight)}) | SecurityCertPrep`,
      description: `CISM Domain ${domain.id}, ${domain.name}: the decisions it tests, key concepts, common mistakes, worked scenarios and ${nf(count)} free practice questions.`,
      url, depth: 2, exam, body, pageType: 'domain',
      linkedData: jsonLdScript(breadcrumbLd(trail))
    })
  };
}

export function cismGuidePage(exam, guide, pub) {
  const url = `/cism/guides/${guide.slug}.html`;
  const trail = [
    { name: 'SecurityCertPrep', href: '../../', absolute: `${SITE}/` },
    { name: 'CISM', href: '../', absolute: `${SITE}/cism/` },
    { name: guide.title, href: null, absolute: `${SITE}${url}` }
  ];
  const body = `
    <main>
      ${crumbs(trail)}
      <article class="guide">
        <h1>${esc(guide.title)}</h1>
        <p class="lede">${esc(guide.lede)}</p>
        ${guide.body.replace(/\{\{sample:([a-z0-9-]+)\}\}/g, (_, id) => sampleArticle(deeper(pickSample(pub, id), '../'), exam))}
        <div class="actions">
          <a class="btn" href="../../?exam=cism#/practice" ${track('study-guide-practice-click', { exam: 'cism', page: 'guide', cta: guide.slug.slice(0, 32) })}>Practise CISM questions free</a>
          <a class="btn quiet" href="../">CISM overview</a>
        </div>
        <h2>Sources</h2>
        ${sourcesList()}
        ${reviewedLine()}
      </article>
    </main>`;
  const ld = [breadcrumbLd(trail), {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: guide.title,
    description: guide.description,
    url: `${SITE}${url}`,
    mainEntityOfPage: `${SITE}${url}`,
    dateModified: CISM.REVIEWED,
    inLanguage: 'en',
    author: { '@type': 'Organization', name: 'SecurityCertPrep', url: `${SITE}/` },
    publisher: { '@type': 'Organization', name: 'SecurityCertPrep', url: `${SITE}/`, logo: { '@type': 'ImageObject', url: `${SITE}/assets/logo-512.png` } },
    image: OG_IMAGE
  }];
  return {
    file: `cism/guides/${guide.slug}.html`,
    url,
    html: page({
      title: `${guide.metaTitle} | SecurityCertPrep`,
      description: guide.description,
      url, depth: 2, exam, body, ogType: 'article', pageType: 'guide',
      linkedData: ld.map(jsonLdScript).join('')
    })
  };
}

/**
 * Where questions came from, by the bank's own `source` field. Only the pipeline (scripts/qgen) writes
 * 'generated'; 'original' means added outside it. Anything else is unknown, never assumed to be AI.
 * Used for internal reports; the public page states the process, not these counts.
 */
export function provenance(questions) {
  const out = { total: 0, original: 0, generated: 0, unknown: 0 };
  for (const q of questions) {
    out.total++;
    if (q?.source === 'original') out.original++;
    else if (q?.source === 'generated') out.generated++;
    else out.unknown++;
  }
  return out;
}

/** /about/: what the site is, how questions are made and checked, and how to report a mistake. */
export function aboutPage(totals) {
  const exam = EXAMS.find((e) => e.id === 'cism');
  const trail = [
    { name: 'SecurityCertPrep', href: '../', absolute: `${SITE}/` },
    { name: 'About and methodology', href: null, absolute: `${SITE}/about/` }
  ];
  const body = `
    <main>
      ${crumbs(trail)}
      <h1>About SecurityCertPrep and how the questions are made</h1>
      <p class="lede">SecurityCertPrep is an independent practice site for ${EXAMS.length} security certifications from ISACA, ISC2 and CompTIA. It is not affiliated with or endorsed by any of them.</p>
      <h2>What the site does</h2>
      <p>It offers ${nf(totals.all)} practice questions across ${EXAMS.length} certifications, each with the correct answer, an explanation, the trap in the tempting wrong answer and a memory hook. Practice, the daily quiz, 25-question quick mocks and the mistake notebook are free and work without an account.</p>
      <h2>How questions are written</h2>
      <p>SecurityCertPrep uses AI-assisted drafting alongside original author-written questions and automated quality checks. Questions are designed around published certification exam outlines. We welcome reports of inaccuracies and regularly update our practice material.</p>
      <ul>
        <li><strong>AI-assisted drafting:</strong> most questions are drafted with an AI model, working from the published exam outline and our written question-quality rules.</li>
        <li><strong>Written directly:</strong> a smaller set of questions, including scenario questions supplied by the site’s owner, was written for the site outside the drafting pipeline.</li>
      </ul>
      <p>Questions are practice material written to test the published outlines. They are not official exam questions, and we do not claim that any question appears on a real exam. If you think a question is too close to someone else’s material, tell us and we will review it.</p>
      <h2>How questions are checked</h2>
      <p>Every change to a question bank runs automated checks: the answer key and structure, four distinct options, no “all of the above”, a minimum explanation length, no placeholder text, and duplicate and near-duplicate detection within and across exams.</p>
      <p>These checks are automated. They catch structural mistakes and copies, but they cannot confirm that every answer is the best one, and not every question has been reviewed by a certified subject-matter expert. That is why every question can be reported.</p>
      <h2>How outlines are mapped</h2>
      <p>Each question is filed under one domain of the current outline for its exam, using the domain names and weights the certification body publishes. When an outline changes, we update the domains and weights and review the mapping. For CISM, see <a href="../cism/guides/cism-exam-outline-2026.html">the 2026 outline update</a>.</p>
      <h2>Report a mistake</h2>
      <p>Use <strong>Report this question</strong> in a practice session or on a daily quiz answer, send a note from the <a href="../#/feedback">Feedback page</a>, or email <a href="mailto:hello@securitycertprep.com">hello@securitycertprep.com</a>. Reports are read by the site’s owner. Confirmed errors are fixed in the question bank, and the corrected question goes live with the next daily site update.</p>
      <h2>Limits of practice scores</h2>
      <p>Our questions are original and not calibrated to any exam’s scoring, so a practice score, mock result or readiness view cannot forecast your exam result. Use them to find weak domains.</p>
      <h2>Trademarks</h2>
      <p>CISM®, CISA®, CRISC®, CGEIT®, CDPSE® and other ISACA certification names are trademarks of ISACA. CISSP®, CCSP®, CSSLP® and other ISC2 certification names are registered marks of ISC2, Inc. CompTIA Security+, CySA+, PenTest+ and SecurityX are trademarks of CompTIA, Inc. Their use here only identifies the exams; it does not imply endorsement.</p>
      <h2>Contact</h2>
      <p><a href="mailto:hello@securitycertprep.com">hello@securitycertprep.com</a> · <a href="../privacy.html">Privacy</a></p>
    </main>`;
  return page({
    title: 'About SecurityCertPrep: How Our Practice Questions Are Made',
    description: 'How SecurityCertPrep writes, checks and maps its practice questions to exam outlines, how to report a mistake, and why practice scores do not predict exam results.',
    url: '/about/', depth: 1, exam, body, pageType: 'about',
    disclaimer: 'ISACA, ISC2 or CompTIA. Certification names are trademarks of their owners.',
    linkedData: jsonLdScript(breadcrumbLd(trail))
  });
}

/** /trainers/: the cohort offer for certification trainers (free pilot, no own-domain white label yet). */
export function trainersPage(totals) {
  const exam = EXAMS.find((e) => e.id === 'cissp');
  const trail = [
    { name: 'SecurityCertPrep', href: '../', absolute: `${SITE}/` },
    { name: 'For trainers', href: null, absolute: `${SITE}/trainers/` }
  ];
  // Illustration only: made-up names and scores, labelled as an example.
  const sample = [['Student A', [82, 74, 58, 77]], ['Student B', [71, 69, 52, 80]], ['Student C', [88, 79, 63, 72]], ['Student D', [64, 81, 70, 66]]];
  const domains = ['Risk', 'Assets', 'IAM', 'Operations'];
  const cell = (v) => `<td class="heat heat-${v < 65 ? 'red' : v < 75 ? 'amber' : 'green'}">${v}%</td>`;
  const table = `<div class="table-wrap"><table class="cohort-heat"><caption>Example tracker with made-up students: three of four are below 65% on IAM, so that is the next session’s focus.</caption>
        <thead><tr><th scope="col">Student</th>${domains.map((d) => `<th scope="col">${d}</th>`).join('')}</tr></thead>
        <tbody>${sample.map(([n, v]) => `<tr><th scope="row">${n}</th>${v.map(cell).join('')}</tr>`).join('')}</tbody></table></div>`;
  const mail = 'mailto:hello@securitycertprep.com?subject=Trainer%20pilot';
  const body = `
    <main>
      ${crumbs(trail)}
      <h1>A practice platform and batch tracker for certification trainers</h1>
      <p class="lede">Give your students ${nf(totals.all)} original practice questions for ${EXAMS.length} ISACA, ISC2 and CompTIA exams, and see which exam domain your batch needs to work on before the next session.</p>
      <div class="actions"><a class="btn" href="${mail}" ${track('trainer-pilot-click', { page: 'trainers', cta: 'hero' })}>Ask for a free pilot</a></div>
      <h2>What you get</h2>
      <ul>
        <li><strong>A join link for your batch.</strong> Students sign in, open your link and agree to share their progress with you. No setup on your side.</li>
        <li><strong>A domain heatmap.</strong> Accuracy per student and per exam domain over the last 14 days, with a line that tells you where most of the batch is below your threshold (60, 65 or 70%). A student’s domain only counts once they have answered at least 20 questions in it, so a few lucky or unlucky answers don’t decide it.</li>
        <li><strong>Before and after.</strong> Save a snapshot of the batch, for example at the end of week one, and compare it with the answers given since.</li>
        <li><strong>Practice that explains the trap.</strong> Every question has the answer, an explanation and why the tempting wrong option is wrong. Students also get the daily quiz, timed mocks and a mistake notebook.</li>
        <li><strong>Your name on it.</strong> Students see your batch name when they join.</li>
      </ul>
      ${table}
      <h2>The free pilot</h2>
      <p>The batch tracker is new, and we are now starting free pilots with a few trainers, for one batch each. In return we ask for a short feedback call after the batch, and, if you are happy with it, a testimonial we may publish with your name.</p>
      <h2>What students share, and what they don’t</h2>
      <p>Students join only by ticking a consent box. You see the display name they choose and their accuracy per domain for your batch’s exam. You do not see their email address or their individual answers, and they can leave the batch at any time from their account. See <a href="../privacy.html">Privacy</a>.</p>
      <h2>Good to know</h2>
      <ul>
        <li>The questions are original practice material written to the published exam outlines, drafted with AI assistance and checked automatically. Not every question has been reviewed by a certified expert, so every question has a report link, and confirmed errors are fixed with the next daily update. See <a href="../about/">how questions are made</a>.</li>
        <li>SecurityCertPrep is not affiliated with ISACA, ISC2 or CompTIA, and it is not official training material. Please don’t present it as such.</li>
        <li>The question bank is not exported or licensed for other platforms; students practise on SecurityCertPrep.</li>
      </ul>
      <h2 id="embed">Put today’s question on your own site</h2>
      <p>A free box with one new practice question a day, with the answer and the trap explained. It suits a training site, a blog or a study-group page. Paste this code where you want it:</p>
      <pre class="embed-code"><code>${esc(embedCode(exam))}</code></pre>
      <p>For another exam, replace both <code>cissp</code> in the code with one of these, and the exam name in the link text: ${EXAMS.filter((e) => e.id !== 'cissp').map((e) => `<code>${e.id}</code> (${esc(e.name)})`).join(', ')}. Add <code>?theme=dark</code> or <code>?theme=light</code> after <code>.html</code> to fix the colours; otherwise it follows the visitor’s setting.</p>
      <iframe src="../embed/cissp.html" title="Preview: ${esc(exam.name)} question of the day" width="100%" height="520" style="border:0;max-width:600px" loading="lazy"></iframe>
      <h2>Start a pilot</h2>
      <p>Email <a href="${mail}">hello@securitycertprep.com</a> with your batch’s exam, its size and start date. We will set up your batch and send you the join link.</p>
    </main>`;
  return page({
    title: 'For Trainers: Free Batch Tracker and Practice Questions | SecurityCertPrep',
    description: `Give your CISSP, CISM or Security+ batch ${nf(totals.all)} free practice questions and see which exam domain they need to work on. Free pilot for trainers.`,
    url: '/trainers/', depth: 1, exam, body, pageType: 'about',
    disclaimer: 'ISACA, ISC2 or CompTIA. Certification names are trademarks of their owners.',
    linkedData: jsonLdScript(breadcrumbLd(trail))
  });
}

/** llms.txt (llmstxt.org): a short map of the site for AI assistants that cite sources. */
function llmsTxt() {
  const exams = EXAMS.map((exam) => `- [${exam.name} practice questions](${SITE}/${exam.id}/): ${exam.org} ${exam.title}. Original questions by domain with explanations and the trap behind each wrong answer.`).join('\n');
  return `# SecurityCertPrep

> Free, unofficial practice questions for ${EXAMS.length} security certifications from ISACA, ISC2 and CompTIA. Every question is original (never exam dumps) and explains the best answer and why the tempting wrong answers are wrong. Not affiliated with or endorsed by ISACA, ISC2 or CompTIA.

The web app at ${SITE}/ offers free practice by domain, 25-question timed mocks and progress stats with no sign-up. Progress is stored in the browser. Full-length mocks and readiness analytics are planned for an optional paid exam pass; payments are not open yet.

## Exams

${exams}

## Daily practice

- [Daily quizzes](${SITE}/daily/): 10 questions a day for each exam, the same for everyone that day.

## CISM study resources

- [CISM practice questions](${SITE}/cism/): overview, ten sample questions with explanations, exam structure and FAQ.
${EXAMS.find((e) => e.id === 'cism').domains.map((d) => `- [CISM Domain ${d.id}: ${d.name}](${SITE}/cism/domain-${d.id}/): what the domain tests, worked scenarios and a revision checklist.`).join('\n')}
${CISM.GUIDES.map((g) => `- [${g.title}](${SITE}/cism/guides/${g.slug}.html): ${g.description}`).join('\n')}

## Guides

- [About and methodology](${SITE}/about/): how questions are written, checked and corrected.
- [CISM vs CISA vs CISSP](${SITE}/compare/cism-vs-cisa-vs-cissp.html): which certification fits which role.
- [CompTIA security path](${SITE}/compare/comptia-security-path.html): Security+, CySA+, PenTest+ and SecurityX in order.
`;
}

export { lastmodManifest } from './lastmod.mjs';

/**
 * Builds every generated file in memory. `previous` and `status` come from the last deploy's
 * page-lastmod.json (see scripts/lastmod.mjs); `today` is passed in so tests control the clock.
 */
export function build({ previous = null, status = previous ? 'ok' : 'absent', today = new Date().toISOString().slice(0, 10) } = {}) {
  const files = new Map();
  const urls = [
    { url: '/', source: 'index.html' },
    { url: '/privacy.html', source: 'privacy.html' }
  ];
  // Smaller topic pages listed anyway: ones that already rank, the Search Console batches, and pages with a study guide.
  const guideUrls = Object.keys(TOPIC_GUIDES).map((key) => `/${key}.html`);
  const ranking = new Set([...CISM.RANKING_URLS, ...SITEMAP_BATCH_URLS, ...guideUrls]);
  const totals = { all: 0 };
  for (const exam of EXAMS) {
    const bank = JSON.parse(fs.readFileSync(path.join(ROOT, exam.data), 'utf8'));
    const questions = bank.questions || [];
    totals.all += questions.length;
    const groups = groupTopics(questions);
    const domainRows = exam.domains.map((domain) => {
      const mine = groups.filter((group) => !group.redirectTo && group.domainCounts.has(domain.id));
      const links = mine.length
        ? mine.map((group) => `<a href="${group.slug}.html">${esc(group.topic)}</a> (${group.domainCounts.get(domain.id)})`).join(' · ')
        : 'Questions for this domain are being written.';
      return `<li><span class="w">${pct(domain.weight)}</span><strong>Domain ${domain.id}: ${esc(domain.name)}</strong><p class="topics">${links}</p></li>`;
    }).join('\n        ');
    // What the app needs to plan sessions and stats, without any question text (issue #7).
    files.set(`data/index/${exam.id}.json`, JSON.stringify({ exam: exam.id, questions: questions.map(indexEntry) }));
    const count = questions.length;
    const hubCrumbs = [
      { name: 'SecurityCertPrep', href: '../', absolute: `${SITE}/` },
      { name: exam.name, href: null, absolute: `${SITE}/${exam.id}/` }
    ];
    const indexBody = `
    <main>
      ${crumbs(hubCrumbs)}
      <h1>Free ${esc(exam.name)} practice questions</h1>
      <p class="lede">${esc(exam.title)} (${esc(exam.name)}) practice with an explanation, the trap and a memory hook for every answer. ${count ? `${count} original ${questionWord(count)} so far, free, no sign-up.` : 'Questions are being written now.'}</p>
      <div class="actions">
        <a class="btn" href="../?exam=${exam.id}#/practice" ${track('seo-practice-click', { exam: exam.id, page: 'hub', cta: 'hero' })}>Start practising</a>
        <a class="btn quiet" href="../?exam=${exam.id}#/mock" ${track('seo-mock-click', { exam: exam.id, page: 'hub', cta: 'hero' })}>Free 25-question timed mock</a>
        <a class="btn quiet" href="../daily/${exam.id}/">Daily quiz</a>
      </div>
      <h2>The ${esc(exam.name)} exam at a glance</h2>
      <table class="facts">
        <tr><th>Format</th><td>${esc(asSentence(exam.format))}${exam.mockNote ? `. ${esc(exam.mockNote)}` : ''}</td></tr>
        <tr><th>Awarded by</th><td>${esc(exam.org)}</td></tr>
        <tr><th>Outline</th><td>${esc(exam.outlineNote)}</td></tr>
        <tr><th>Domains</th><td>${exam.domains.length}</td></tr>
      </table>
      ${aiStartBlock(exam, groups)}${hubSampleBlock(exam, groups, count)}${PATH_IDS.includes(exam.id) ? `<p class="compare-link"><a href="../compare/comptia-security-path.html">Security+ vs CySA+ vs PenTest+ vs SecurityX: which one first?</a></p>
      ` : ''}${['cism', 'cisa', 'cissp'].includes(exam.id) ? `<p class="compare-link"><a href="../compare/cism-vs-cisa-vs-cissp.html">CISM vs CISA vs CISSP: which exam fits you?</a></p>
      ` : ''}      <h2>Domains and their share of the exam</h2>
      <ul class="domains">
        ${domainRows}
      </ul>
      ${exam.id === 'cissp' ? freeStudyPlan(exam, { topicLinks: topTopicLinks(groups) }) : ''}
    </main>`;
    const pub = publicSamples(exam, groups);
    if (exam.id === 'cism') {
      const landing = cismLanding(exam, questions, groups, pub);
      files.set('cism/index.html', page({
        title: landing.title, description: landing.description,
        url: '/cism/', depth: 1, exam, body: landing.body, pageType: 'hub',
        linkedData: jsonLdScript(breadcrumbLd(landing.crumbs))
      }));
      for (const domain of exam.domains) {
        const built = cismDomainPage(exam, domain, questions, groups, pub);
        files.set(built.file, built.html);
        urls.push({ url: built.url, source: 'scripts/seo-content/cism.mjs' });
      }
      for (const guide of CISM.GUIDES) {
        const built = cismGuidePage(exam, guide, pub);
        files.set(built.file, built.html);
        urls.push({ url: built.url, source: 'scripts/seo-content/cism.mjs' });
      }
    } else {
      files.set(`${exam.id}/index.html`, page({
        // People search for CompTIA exams by code, such as SY0-801.
        title: AI_HUB_START[exam.id]
          ? `Free ${exam.name} (${exam.title}) practice questions | SecurityCertPrep`
          : `Free ${[exam.name, exam.title.match(/\((\w+-\d+)\)/)?.[1]].filter(Boolean).join(' ')} practice questions with explanations | SecurityCertPrep`,
        description: AI_HUB_START[exam.id]
          ? `${count.toLocaleString('en-US')} ${AI_HUB_START[exam.id].description}`
          : `${count.toLocaleString('en-US')} free ${exam.name} practice questions by domain, each with an explanation, the trap in the wrong answers and a memory hook. Free timed mocks, no sign-up.`,
        url: `/${exam.id}/`, depth: 1, exam, body: indexBody, pageType: 'hub',
        linkedData: jsonLdScript(breadcrumbLd(hubCrumbs))
      }));
    }
    urls.push({ url: `/${exam.id}/`, source: exam.data });
    for (const group of groups) {
      if (group.redirectTo) {
        const target = groups.find((page) => page.slug === group.redirectTo);
        const targetUrl = `/${exam.id}/${target.slug}.html`;
        const body = `
    <main>
      ${crumbs([
        { name: 'SecurityCertPrep', href: '../', absolute: `${SITE}/` },
        { name: exam.name, href: './', absolute: `${SITE}/${exam.id}/` },
        { name: group.topic, href: null, absolute: `${SITE}${targetUrl}` }
      ])}
      <h1>${esc(group.topic)} is now part of ${esc(target.topic)}</h1>
      <p class="lede">The ${esc(exam.name)} practice question on ${esc(group.topic)} now sits on the ${esc(target.topic)} page. The wording is unchanged.</p>
      <p><a href="${target.slug}.html">Continue to ${esc(target.topic)}</a></p>
    </main>`;
        files.set(`${exam.id}/${group.slug}.html`, page({
          title: `${exam.name} ${group.topic} practice questions now with ${target.topic} | SecurityCertPrep`,
          description: `The ${exam.name} practice question on ${group.topic} is now on the ${target.topic} page.`,
          url: targetUrl,
          depth: 1,
          exam,
          body,
          refresh: `${SITE}${targetUrl}`
        }));
        continue;
      }
      const n = group.items.length;
      const word = questionWord(n);
      const primary = domainById(exam, group.primaryDomain);
      const hasDomainPage = exam.id === 'cism';
      const guide = TOPIC_GUIDES[`${exam.id}/${group.slug}`];
      const label = guide?.label || group.topic;
      const snippet = TOPIC_SNIPPETS[`${exam.id}/${group.slug}`];
      const overview = TOPIC_OVERVIEWS[`${exam.id}/${group.slug}`];
      const topicCrumbs = [
        { name: 'SecurityCertPrep', href: '../', absolute: `${SITE}/` },
        { name: exam.name, href: './', absolute: `${SITE}/${exam.id}/` },
        ...(hasDomainPage ? [{ name: `Domain ${primary.id}: ${primary.name}`, href: `domain-${primary.id}/`, absolute: `${SITE}/${exam.id}/domain-${primary.id}/` }] : []),
        { name: label, href: null, absolute: `${SITE}/${exam.id}/${group.slug}.html` }
      ];
      const related = pickRelated(group, groups);
      // The practice links name this page's topic plus any one-question topics merged into it (js/domains.js entryTopic).
      const practiceTopics = [group.slug, ...new Set(group.items.filter((q) => q.mergedFrom).map((q) => slug(q.mergedFrom)))].join(',');
      const samples = samplePick(group.items);
      const note = studyNotes.get('/' + exam.id + '/' + group.slug + '.html');
      const topicNote = CISM.TOPIC_NOTES[`${exam.id}/${group.slug}`];
      const noteHtml = topicNote ? `
      <p class="topic-note">${esc(topicNote.note)}${topicNote.guide ? ` <a href="${topicNote.guide.href}">${esc(topicNote.guide.label)}</a>.` : ''}</p>` : '';
      const domainLink = hasDomainPage ? `
      <p>Part of <a href="domain-${primary.id}/">CISM Domain ${primary.id}: ${esc(primary.name)}</a>: the decisions it tests, common mistakes and worked scenarios.</p>` : '';
      const body = `
    <main>
      ${crumbs(topicCrumbs)}
      <h1>${esc(exam.name)} practice questions: ${esc(label)}</h1>${snippet ? `
      <p class="definition">${esc(snippet.definition)}</p>` : ''}
      <p class="lede">${n} original ${word} from ${esc(ledeWhere(exam, group))}. ${sampleLine(n, samples.length)}</p>${note ? `<p class="topic-note">${esc(note)}</p>` : ''}${noteHtml}${domainLink}
      <div class="actions"><a class="btn" href="../?exam=${exam.id}&amp;topic=${practiceTopics}#/practice" ${track('seo-practice-click', { exam: exam.id, page: 'topic', cta: 'hero' })}>Practise ${n === 1 ? 'this question' : `these ${n} ${word}`} with a score</a></div>${guide ? topicGuideBlock(guide) : ''}${overviewBlock(overview)}${topicNote?.section || ''}
      ${relatedBlock(related)}
      ${renderQuestionList(samples)}
      ${moreBlock(exam, n, samples.length, practiceTopics)}
    </main>`;
      files.set(`${exam.id}/${group.slug}.html`, page({
        title: snippet?.title || `${exam.name} ${label} practice questions (free) | SecurityCertPrep`,
        description: snippet?.description || overview?.description || (guide
          ? `${guide.title}${/[?]$/.test(guide.title) ? '' : '.'} Study guide with a worked example, plus ${n} free ${exam.name} practice ${word} on ${label}.`
          : `${n} free ${exam.name} practice ${word} on ${label}, ${domainPhrase(exam, group)}, with explanations and the trap behind each wrong answer.`),
        url: `/${exam.id}/${group.slug}.html`,
        depth: 1,
        exam,
        body,
        robots: group.noindex ? 'noindex, follow' : '',
        linkedData: jsonLdScript(breadcrumbLd(topicCrumbs))
      }));
      if (!group.noindex && (n >= SITEMAP_MIN_QUESTIONS || ranking.has(`/${exam.id}/${group.slug}.html`))) urls.push({ url: `/${exam.id}/${group.slug}.html`, source: exam.data });
      const oldSlug = legacySlug(group.topic);
      if (oldSlug !== group.slug && !files.has(`${exam.id}/${oldSlug}.html`)) {
        files.set(`${exam.id}/${oldSlug}.html`, page({
          title: `${exam.name} ${group.topic} practice questions (free) | SecurityCertPrep`,
          description: `This page moved to /${exam.id}/${group.slug}.html.`,
          url: `/${exam.id}/${group.slug}.html`,
          depth: 1,
          exam,
          body: `
    <main>
      <h1>${esc(group.topic)}</h1>
      <p><a href="${group.slug}.html">This page has moved. Continue to ${esc(group.topic)}</a></p>
    </main>`,
          refresh: `${SITE}/${exam.id}/${group.slug}.html`
        }));
      }
    }
  }

  for (const exam of EXAMS) {
    // One public sample per exam for the landing's try-it question (also shown on the compare pages).
    const q = sampleQuestion(exam);
    if (q) files.set(`data/index/samples/${exam.id}.json`, JSON.stringify({ q: q.stem, options: q.options, answer: q.answer, trap: q.trap }));
  }
  files.set('data/index/counts.json', JSON.stringify(Object.fromEntries(EXAMS.map((exam) => [exam.id, (JSON.parse(fs.readFileSync(path.join(ROOT, exam.data), 'utf8')).questions || []).length]))));
  files.set('compare/comptia-security-path.html', comptiaPathPage());
  urls.push({ url: '/compare/comptia-security-path.html', source: 'scripts/build-pages.mjs' });
  files.set('compare/cism-vs-cisa-vs-cissp.html', comparePage());
  urls.push({ url: '/compare/cism-vs-cisa-vs-cissp.html', source: 'scripts/build-pages.mjs' });

  const dailyDir = path.join(ROOT, 'daily');
  const dayFiles = fs.readdirSync(dailyDir).filter((name) => /^day-\d+\.html$/.test(name)).sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
  const dayNumbers = dayFiles.map((name) => Number(name.match(/\d+/)[0]));
  for (const name of dayFiles) {
    files.set(`daily/${name}`, dailyPage(name, fs.readFileSync(path.join(dailyDir, name), 'utf8'), dayNumbers));
    urls.push({ url: `/daily/${name}`, source: `daily/${name}` });
  }
  if (dayFiles.length) {
    files.set('daily/today.html', dailyRedirect('cism/'));
    files.set('daily/index.html', dailyHub(dayNumbers[dayNumbers.length - 1]));
    urls.push({ url: '/daily/', source: 'scripts/build-pages.mjs' });
    for (const exam of EXAMS) {
      const questions = JSON.parse(fs.readFileSync(path.join(ROOT, exam.data), 'utf8')).questions || [];
      files.set(`daily/${exam.id}/index.html`, dailyExamPage(exam, questions));
      urls.push({ url: `/daily/${exam.id}/`, source: 'scripts/build-pages.mjs' });
      files.set(`embed/${exam.id}.html`, embedPage(exam, questions));
    }
    files.set('daily/confirm.html', emailPage('confirm'));
    files.set('daily/unsubscribe.html', emailPage('unsubscribe'));
    files.set('daily/answer.html', answerPage());
  }

  files.set('about/index.html', aboutPage(totals));
  urls.push({ url: '/about/', source: 'scripts/build-pages.mjs' });
  files.set('trainers/index.html', trainersPage(totals));
  urls.push({ url: '/trainers/', source: 'scripts/build-pages.mjs' });
  files.set('tools/cvss-calculator.html', cvssPage());
  urls.push({ url: '/tools/cvss-calculator.html', source: 'scripts/build-pages.mjs' });

  const seen = new Set();
  const entries = urls.filter((entry) => {
    if (seen.has(entry.url)) return false;
    seen.add(entry.url);
    return true;
  });
  const pageHtml = (entry) => {
    const key = entry.url === '/' ? 'index.html' : entry.url.endsWith('/') ? `${entry.url.slice(1)}index.html` : entry.url.slice(1);
    return files.get(key) ?? (fs.existsSync(path.join(ROOT, key)) ? fs.readFileSync(path.join(ROOT, key), 'utf8') : '');
  };
  const manifest = lastmodManifest(entries, pageHtml, { status, previous, today, fallback: (entry) => lastmod(entry.source) });
  files.set('page-lastmod.json', `${JSON.stringify(manifest, null, 0)}\n`);
  // A page whose date cannot be known gets no <lastmod> (it is optional) rather than a made-up one.
  const body = entries.map((entry) => `  <url><loc>${SITE}${entry.url}</loc>${manifest[entry.url].date ? `<lastmod>${manifest[entry.url].date}</lastmod>` : ''}</url>`).join('\n');
  files.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`);
  files.set('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  files.set('llms.txt', llmsTxt());
  return files;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const check = process.argv.includes('--check');
  const stale = [];
  // The deploy runs scripts/fetch-lastmod.mjs first, which leaves a status file and, when valid, the live
  // page-lastmod.json. Locally there is no status file and the last build's copy is used.
  const today = new Date().toISOString().slice(0, 10);
  const manifestFile = path.join(ROOT, 'page-lastmod.json');
  const statusFile = process.env.LASTMOD_STATUS_FILE || path.join(process.env.RUNNER_TEMP || path.join(ROOT, '.seo-audit'), 'lastmod-status');
  const fetched = fs.existsSync(statusFile) ? fs.readFileSync(statusFile, 'utf8').trim() : null;
  let status = fetched === 'unknown' ? 'unknown' : 'absent';
  let previous = null;
  if (fetched !== 'unknown' && fs.existsSync(manifestFile)) {
    const parsed = parseManifest(fs.readFileSync(manifestFile, 'utf8'), today);
    status = parsed.status;
    previous = parsed.entries || null;
    if (parsed.status !== 'ok') console.warn(`page-lastmod.json not usable (${parsed.reason}); <lastmod> left out`);
  }
  for (const [rel, content] of build({ previous, status, today })) {
    const file = path.join(ROOT, rel);
    const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    if (current === content) continue;
    if (check) stale.push(rel);
    else { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, content); console.log('wrote', rel); }
  }
  if (check && stale.length) { console.error(`Out of date, run node scripts/build-pages.mjs:\n${stale.join('\n')}`); process.exit(1); }
}
