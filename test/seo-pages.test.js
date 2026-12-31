import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EXAMS } from '../js/domains.js';
import { build, SITEMAP_MIN_QUESTIONS, slug } from '../scripts/build-pages.mjs';
import { RANKING_URLS } from '../scripts/seo-content/cism.mjs';
import { TOPIC_GUIDES } from '../scripts/seo-content/topic-guides.mjs';
import { TOPIC_OVERVIEWS } from '../scripts/seo-content/overviews.mjs';
import { TOPIC_SNIPPETS } from '../scripts/seo-content/snippets.mjs';
import { SITEMAP_BATCH_URLS } from '../scripts/seo-content/sitemap-batches.mjs';

const SITE = 'https://securitycertprep.com';

function locs(sitemap) {
  return [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
}

test('the sitemap has unique URLs and a lastmod on every one', () => {
  const files = build();
  const sitemap = files.get('sitemap.xml');
  const urls = locs(sitemap);
  assert.equal(new Set(urls).size, urls.length);
  assert.equal(sitemap.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g).length, urls.length);
  assert.doesNotMatch(sitemap, /factory/);
  for (const url of urls) {
    const path = url.slice(SITE.length);
    if (path === '/' || path === '/privacy.html') continue;
    const key = path.endsWith('/') ? `${path.slice(1)}index.html` : path.slice(1);
    const html = files.get(key);
    assert.ok(html, `sitemap entry has a page: ${key}`);
    assert.doesNotMatch(html, /noindex/, `${key} is indexable`);
    assert.doesNotMatch(html, /http-equiv="refresh"/, `${key} is not a redirect`);
  }
});

test('the CISSP and CISM hubs carry a free study plan with internal links and the disclaimer', () => {
  const files = build();
  for (const id of ['cissp', 'cism']) {
    const html = files.get(`${id}/index.html`);
    const plan = html.slice(html.indexOf('id="study-plan"'));
    assert.ok(plan.includes(`Free ${id.toUpperCase()} study plan`), id);
    const list = plan.split('<ol class="study-plan">')[1].split('</ol>')[0];
    assert.equal((list.match(/<li>/g) || []).length, 5, id);
    for (const link of [`../daily/${id}/`, `?exam=${id}#/practice`, `?exam=${id}#/srs`, `?exam=${id}#/mock`]) {
      assert.ok(plan.includes(link), `${id} ${link}`);
    }
    assert.match(plan, /not affiliated with or endorsed by/, id);
    assert.doesNotMatch(plan, /pass rate|guarantee/i, id);
  }
});

test('every other exam hub shows sample questions from all its domains, all already public on topic pages', () => {
  const files = build();
  for (const exam of EXAMS.filter((e) => e.id !== 'cism')) {
    const html = files.get(`${exam.id}/index.html`);
    const shown = [...html.matchAll(/<article class="q" id="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(shown.length, Math.max(6, exam.domains.length), exam.id);
    const links = [...html.matchAll(/<p class="meta">Domain (\d+): [^<]* · <a href="([^"]+)">/g)];
    assert.equal(new Set(links.map((m) => m[1])).size, exam.domains.length, `${exam.id} covers every domain`);
    assert.equal(new Set(links.map((m) => m[2])).size, shown.length, `${exam.id} uses different topics`);
    links.forEach((m, i) => assert.ok(files.get(`${exam.id}/${m[2]}`).includes(`id="${shown[i]}"`), `${shown[i]} is already public`));
  }
  assert.match(files.get('secplus/index.html'), /<title>Free Security\+ SY0-801 practice questions/);
  assert.match(files.get('cissp/index.html'), /<title>Free CISSP practice questions/);
});

test('topic pages link to related topics, breadcrumbs and BreadcrumbList JSON-LD', () => {
  const files = build();
  const page = files.get('cism/culture.html');
  assert.match(page, /<nav class="crumbs" aria-label="Breadcrumb">/);
  assert.match(page, /"@type":"BreadcrumbList"/);
  assert.match(page, /<h2>Related topics<\/h2>/);
  const block = page.split('<h2>Related topics</h2>')[1].split('</ul>')[0];
  const links = block.match(/<a href="[^"]+\.html">/g);
  assert.ok(links.length >= 5 && links.length <= 8, `related links: ${links && links.length}`);
  assert.doesNotMatch(page, /FAQPage|PracticeProblem|eduQuestionType|"@type":"Quiz"/);
  const hub = files.get('cissp/index.html');
  assert.match(hub, /"@type":"BreadcrumbList"/);
  assert.match(hub, /An adaptive exam of 100–150 questions in 3 hours/);
  assert.doesNotMatch(hub, /answer\. an adaptive/);
  assert.match(hub, /href="\.\.\/daily\/"/);
  assert.match(files.get('cism/index.html'), /data-website-id="6ac5912b-a916-4871-b7c6-631ad2aeedac"/);
});

test('one-question topics are merged or noindexed, and slug collisions keep every question', () => {
  const files = build();
  const sitemap = files.get('sitemap.xml');
  const urls = new Set(locs(sitemap));
  for (const [name, html] of files) {
    if (!/^[a-z0-9]+\/(?!index\.html$)[a-z0-9-]+\.html$/.test(name)) continue;
    if (name.startsWith('daily/') || name.startsWith('tools/') || name.startsWith('embed/')) continue;
    const articles = (html.match(/<article class="q"/g) || []).length;
    const url = `${SITE}/${name}`;
    if (html.includes('http-equiv="refresh"')) {
      assert.equal(articles, 0, `${name} redirect has no questions of its own`);
      assert.ok(!urls.has(url), `${name} redirect is out of the sitemap`);
      assert.match(html, /<link rel="canonical" href="https:\/\/securitycertprep\.com\/[^"]+\.html" \/>/);
      continue;
    }
    if (/noindex/.test(html)) {
      assert.ok(articles >= 1, `${name} noindex page still shows its question`);
      assert.match(html, /noindex, follow/);
      assert.ok(!urls.has(url), `${name} noindex page is out of the sitemap`);
      continue;
    }
    assert.ok(articles >= 2, `${name} indexable topic page has ${articles} questions`);
    const total = Number((html.match(/<p class="lede">(\d+) original/) || [])[1]);
    // Pages Search Console already shows (RANKING_URLS), the sitemap batches and pages with a study guide are listed below the size threshold.
    assert.equal(urls.has(url), Number.isNaN(total) || total >= SITEMAP_MIN_QUESTIONS || RANKING_URLS.includes(`/${name}`) || SITEMAP_BATCH_URLS.includes(`/${name}`) || name.replace(/\.html$/, '') in TOPIC_GUIDES, `${name} (${total} questions) sitemap entry`);
  }
  const legal = files.get('cism/legal.html');
  assert.equal((legal.match(/<article class="q"/g) || []).length, 3, 'topic pages show 3 sample questions');
  assert.match(legal, /30 more questions on this topic/);
  assert.equal([...sitemap.matchAll(/cism\/legal\.html/g)].length, 1);
  for (const [name, html] of files) {
    const description = html.match(/<meta name="description" content="([^"]*)"/);
    if (!description) continue;
    assert.doesNotMatch(description[1], /\b1 free [^"]* practice questions\b/, name);
  }
});

test('daily pages are static HTML with absolute canonicals', () => {
  const files = build();
  const day = files.get('daily/day-1.html');
  assert.match(day, /<link rel="canonical" href="https:\/\/securitycertprep\.com\/daily\/day-1\.html" \/>/);
  assert.match(day, /<h1>Day 1: 5 manager-level questions<\/h1>/);
  assert.match(day, /"questions":\[\{"id":"d1-017","t":"Culture"\}/, 'question ids only');
  for (const [name, html] of files) if (/^daily\/day-/.test(name)) assert.doesNotMatch(html, /"choices"|"answer"|Module 1/, `${name} keeps the bank private`);
  assert.match(day, /<script type="application\/json" id="daily-data">/);
  assert.match(day, /src="\.\.\/js\/daily-quiz\.js"/);
  assert.match(day, /href="\.\.\/css\/daily\.css"/);
  assert.doesNotMatch(day, /Back to the Arcade|#12081F/, 'old arcade page is gone');
  const data = JSON.parse(day.match(/id="daily-data">([\s\S]*?)<\/script>/)[1]);
  assert.equal(data.day, 1);
  assert.ok(data.questions.every((q) => /^d1-\d{3}$/.test(q.id)));
  assert.match(day, /Not affiliated with or endorsed by ISACA/);
  const dayNames = [...files.keys()]
    .filter((name) => /^daily\/day-\d+\.html$/.test(name))
    .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
  assert.ok(dayNames.includes('daily/day-6.html'));
  const escapePath = (name) => name.replace(/[.]/g, '\\.');
  assert.match(files.get('daily/today.html'), /<link rel="canonical" href="https:\/\/securitycertprep\.com\/daily\/cism\/" \/>/);
  assert.match(files.get('daily/day-1.html'), /href="cism\/">today’s 10 CISM questions/, 'old sets point to the daily');
  assert.doesNotMatch(files.get('sitemap.xml'), /\/daily\/today\.html/);
  for (const name of dayNames) {
    assert.match(files.get('sitemap.xml'), new RegExp(`/${escapePath(name)}`));
    assert.match(
      files.get(name),
      new RegExp(`<link rel="canonical" href="https://securitycertprep\\.com/${escapePath(name)}" />`)
    );
  }
});

test('every exam has a daily quiz page that loads today\'s questions without publishing the bank', () => {
  const files = build();
  const hub = files.get('daily/index.html');
  assert.match(hub, /<link rel="canonical" href="https:\/\/securitycertprep\.com\/daily\/" \/>/);
  for (const exam of EXAMS) {
    assert.match(hub, new RegExp(`href="${exam.id}/"`), exam.id);
    const html = files.get(`daily/${exam.id}/index.html`);
    assert.ok(html, exam.id);
    assert.match(html, new RegExp(`<link rel="canonical" href="https://securitycertprep\\.com/daily/${exam.id}/" />`));
    assert.match(files.get('sitemap.xml'), new RegExp(`/daily/${exam.id}/<`));
    const data = JSON.parse(html.match(/id="daily-data">([\s\S]*?)<\/script>/)[1]);
    assert.equal(data.exam, exam.id);
    assert.equal(data.bank, exam.publicBank);
    assert.ok(data.order.length > 100 && data.order.every((id) => typeof id === 'string'));
    assert.equal(data.questions, undefined, 'only ids, no question text');
    assert.equal((html.match(/<ol type="A">/g) || []).length <= 1, true, 'at most the one sample');
    assert.match(html, /src="\.\.\/\.\.\/js\/daily-quiz\.js"/);
  }
  assert.match(files.get('daily/day-1.html'), /Not affiliated with or endorsed by ISACA/);
});

test('the homepage links to every exam hub and the daily quiz in the raw HTML', () => {
  const home = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(home, /Loading practice/);
  assert.ok(home.indexOf('class="guide-foot"') > home.indexOf('id="app"'));
  assert.match(home, /href="daily\/"/);
  assert.match(home, /property="og:image"/);
  for (const exam of EXAMS) assert.match(home, new RegExp(`href="${exam.id}/"`), exam.id);
  assert.match(home, /Not affiliated with or endorsed by ISACA, ISC2 or CompTIA/);
});

test('the factory reads the vendored SEO skills and still cannot merge', () => {
  const brief = readFileSync(new URL('../agents/factory.md', import.meta.url), 'utf8');
  const workflow = readFileSync(new URL('../.github/workflows/agent-factory.yml', import.meta.url), 'utf8');
  assert.match(brief, /\.claude\/skills\/seo-audit\/SKILL\.md/);
  assert.match(brief, /\.claude\/skills\/seo-schema\/SKILL\.md/);
  assert.match(brief, /Never merge/);
  assert.match(workflow, /,Skill,/);
  assert.doesNotMatch(workflow, /gh pr merge/);
});

test('the CompTIA path comparison page is built, linked and in the sitemap', () => {
  const files = build();
  const page = files.get('compare/comptia-security-path.html');
  assert.ok(page, 'comparison page exists');
  assert.equal([...page.matchAll(/<h1[ >]/g)].length, 1);
  assert.match(page, /<link rel="canonical" href="https:\/\/securitycertprep\.com\/compare\/comptia-security-path\.html"/);
  assert.match(page, /BreadcrumbList/);
  assert.match(page, /not affiliated with or endorsed by CompTIA/i);
  assert.doesNotMatch(page, /CASP\+/);
  assert.ok(locs(files.get('sitemap.xml')).includes(`${SITE}/compare/comptia-security-path.html`));
  for (const id of ['secplus', 'cysa', 'pentest', 'securityx']) {
    assert.match(files.get(`${id}/index.html`), /compare\/comptia-security-path\.html/, `${id} hub links to it`);
  }
});

test('the CISM vs CISA vs CISSP guide is built, sourced, disclaimed and in the sitemap', () => {
  const files = build();
  const html = files.get('compare/cism-vs-cisa-vs-cissp.html');
  assert.ok(html);
  assert.equal((html.match(/<h1>/g) || []).length, 1);
  assert.match(html, /<title>CISM vs CISA vs CISSP/);
  assert.match(html, /"@type":"BreadcrumbList"/);
  assert.match(html, /Not affiliated with or endorsed by ISACA or ISC2/);
  assert.equal((html.match(/<article class="q"/g) || []).length, 3);
  assert.match(html, /isaca\.org\/credentialing\/cism/);
  assert.match(html, /isc2\.org\/certifications\/cissp/);
  assert.doesNotMatch(html, /\$\d/);
  assert.match(files.get('sitemap.xml'), /\/compare\/cism-vs-cisa-vs-cissp\.html/);
  for (const id of ['cism', 'cisa', 'cissp']) {
    assert.match(files.get(id + '/index.html'), /href="\.\.\/compare\/cism-vs-cisa-vs-cissp\.html"/);
  }
});

test('building a daily page twice gives the same page (the build writes over its source)', async () => {
  const { dailyPage } = await import('../scripts/build-pages.mjs');
  const fs = await import('node:fs');
  const source = fs.readFileSync(new URL('../daily/day-9.html', import.meta.url), 'utf8');
  const days = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const once = dailyPage('day-9.html', source, days);
  assert.equal(dailyPage('day-9.html', once, days), once);
});

test('ATT&CK topics get a readable address and the old one redirects', () => {
  const files = build();
  assert.equal(slug('MITRE ATT&CK framework structure and usage'), 'mitre-attack-framework-structure-and-usage');
  assert.equal(slug('IT governance & audit'), 'it-governance-and-audit');
  const moved = files.get('ccoa/mitre-attandck-framework-structure-and-usage.html');
  assert.ok(files.get('ccoa/mitre-attack-framework-structure-and-usage.html'));
  assert.match(moved, /http-equiv="refresh" content="0; url=https:\/\/securitycertprep\.com\/ccoa\/mitre-attack-framework-structure-and-usage\.html"/);
  assert.match(moved, /<link rel="canonical" href="https:\/\/securitycertprep\.com\/ccoa\/mitre-attack-framework-structure-and-usage\.html" \/>/);
  assert.doesNotMatch(files.get('sitemap.xml'), /attandck/);
});

test('llms.txt links every exam hub, the daily quizzes and the guides', () => {
  const llms = build().get('llms.txt');
  assert.match(llms, /^# SecurityCertPrep\n\n> Free, unofficial/);
  for (const exam of EXAMS) assert.ok(llms.includes(`(${SITE}/${exam.id}/)`), exam.id);
  assert.ok(llms.includes(`(${SITE}/daily/)`));
  assert.match(llms, /Not affiliated with or endorsed by ISACA, ISC2 or CompTIA/);
});

test('each exam has a landing sample with a trap', () => {
  const files = build();
  for (const exam of EXAMS) {
    const sample = JSON.parse(files.get(`data/index/samples/${exam.id}.json`));
    assert.ok(sample.q && sample.trap, exam.id);
    assert.equal(sample.options.length, 4, exam.id);
    assert.ok(Number.isInteger(sample.answer), exam.id);
  }
});

test('every topic study guide is on its page, with working links and its own text', () => {
  const files = build();
  const seen = new Set();
  for (const [key, guide] of Object.entries(TOPIC_GUIDES)) {
    const html = files.get(`${key}.html`);
    assert.ok(html, `guide has a page: ${key}`);
    assert.doesNotMatch(html, /noindex|http-equiv="refresh"/, key);
    const block = html.split('<section class="guide topic-guide">')[1]?.split('</section>')[0];
    assert.ok(block, `${key} shows its guide`);
    assert.ok(html.indexOf('topic-guide') < html.indexOf('<article class="q"'), `${key} guide comes before the questions`);
    assert.ok(block.replace(/<[^>]+>/g, ' ').split(/\s+/).length >= 220, `${key} guide is substantial`);
    for (const row of guide.table.rows) assert.equal(row.length, guide.table.head.length, `${key}: ${row[0]}`);
    for (const { href } of guide.links) {
      const target = new URL(href, `${SITE}/${key}.html`).pathname.slice(1);
      assert.ok(files.has(target), `${key} links to ${target}`);
      assert.doesNotMatch(files.get(target), /http-equiv="refresh"/, `${key} links to a redirect: ${target}`);
    }
    for (const text of [...guide.intro, guide.example, guide.title, ...guide.tips]) {
      assert.ok(!seen.has(text), `repeated text in ${key}`);
      seen.add(text);
    }
  }
  assert.match(files.get('cism/ea.html'), /<title>CISM Enterprise architecture \(EA\) practice questions/);
});

test('topic pages with question-led snippets use them and stay within display limits', () => {
  const files = build();
  const titles = new Set();
  for (const [key, snippet] of Object.entries(TOPIC_SNIPPETS)) {
    const html = files.get(`${key}.html`);
    assert.ok(html, `${key} exists`);
    assert.ok(snippet.title.length <= 62, `${key} title length ${snippet.title.length}`);
    assert.ok(snippet.description.length <= 160, `${key} description length ${snippet.description.length}`);
    assert.ok(!titles.has(snippet.title), `${key} title is unique`);
    titles.add(snippet.title);
    assert.ok(html.includes(`<title>${snippet.title}</title>`), `${key} title`);
    assert.ok(html.includes(`<p class="definition">${snippet.definition}</p>`), `${key} definition`);
    assert.ok(html.indexOf('class="definition"') < html.indexOf('<article class="q"'), `${key} definition is above the questions`);
    assert.match(html, /Not affiliated with or endorsed by/);
  }
});

test('topic overviews render above the questions with a short meta description', () => {
  const files = build();
  for (const [key, overview] of Object.entries(TOPIC_OVERVIEWS)) {
    const html = files.get(`${key}.html`);
    assert.ok(html, `${key} exists`);
    assert.ok(overview.description.length <= 160, `${key} description length ${overview.description.length}`);
    assert.ok(html.includes(`<meta name="description" content="${overview.description}" />`), `${key} meta description`);
    assert.ok(html.includes(`<h2>${overview.title}</h2>`), `${key} overview heading`);
    assert.ok(html.indexOf('class="guide topic-overview"') < html.indexOf('<article class="q"'), `${key} overview is above the questions`);
    assert.match(html, /Not affiliated with or endorsed by/);
  }
});

test('every exam has an embeddable question box: noindex, out of the sitemap, no bank in the page, code links back', async () => {
  const { embedCode } = await import('../scripts/build-pages.mjs');
  const files = build();
  const sitemap = files.get('sitemap.xml');
  for (const exam of EXAMS) {
    const html = files.get(`embed/${exam.id}.html`);
    assert.ok(html, exam.id);
    assert.match(html, /<meta name="robots" content="noindex, follow" \/>/);
    assert.ok(!sitemap.includes(`/embed/${exam.id}.html`));
    assert.match(html, /src="\.\.\/js\/embed-daily\.js"/);
    assert.doesNotMatch(html, /"stem"|"explanation"/, 'only question ids, never question text, are in the page');
    assert.match(html, new RegExp(`href="https://securitycertprep\\.com/daily/${exam.id}/" target="_blank" rel="noopener"`));
  }
  const code = embedCode(EXAMS.find((e) => e.id === 'cissp'));
  assert.match(code, /<iframe src="https:\/\/securitycertprep\.com\/embed\/cissp\.html"[^>]* loading="lazy"><\/iframe>/);
  assert.match(code, /<p><a href="https:\/\/securitycertprep\.com\/daily\/cissp\/">Free CISSP practice questions<\/a>/, 'a plain link outside the iframe');
  assert.match(files.get('trainers/index.html'), /id="embed"[\s\S]*&lt;iframe src=&quot;https:\/\/securitycertprep\.com\/embed\/cissp\.html/);
  assert.match(files.get('daily/cissp/index.html'), /href="\.\.\/\.\.\/trainers\/#embed"/);
});

test('the AAIA and AAISM hubs open with a Start here block of working topic links and name the exam in full', () => {
  const files = build();
  for (const [id, full, covers] of [['aaia', 'Advanced in AI Audit', 'AI audit'], ['aaism', 'Advanced in AI Security Management', 'AI security management']]) {
    const hub = files.get(`${id}/index.html`);
    const title = hub.match(/<title>([^<]+)<\/title>/)[1];
    const description = hub.match(/<meta name="description" content="([^"]+)"/)[1];
    assert.ok(title.includes(full), `${id} title names the exam in full`);
    assert.ok(description.includes(full), `${id} description names the exam in full`);
    const block = hub.match(/<ul class="start-here">([\s\S]*?)<\/ul>/);
    assert.ok(block, `${id} hub has a Start here list`);
    assert.match(hub, new RegExp(`Start here: ${covers} topics`));
    const links = [...block[1].matchAll(/href="([^"]+\.html)"/g)].map((m) => m[1]);
    assert.ok(links.length >= 3 && links.length <= 6, `${id} links 3 to 6 topics`);
    for (const link of links) assert.ok(files.has(`${id}/${link}`), `${id}/${link} exists`);
    assert.ok(hub.indexOf('start-here') < hub.indexOf('class="domains"'), 'block sits above the domain list');
    assert.match(hub, /not affiliated/i);
  }
});
