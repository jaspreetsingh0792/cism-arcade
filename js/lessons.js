import { DOMAINS, EXAM, topicSlug } from './domains.js';
import { esc } from './format.js';

/**
 * Lessons come with the exam pass. This list is public: titles, reading time and the bank topics each lesson covers.
 * The text is private (cism-arcade-banks, data/lessons) and served by get_lesson to pass holders only.
 * scripts/sync-lessons.mjs stops a deploy when this list and the private text don't match.
 */
export const LESSON_INDEX = {
  cism: {
    'strategy': { title: 'Security strategy', domain: 1, minutes: 6, also: ['defining-information-security-strategy', 'alignment-of-information-security-strategy-with-organizational-goals-and-objectives', 'governance-and-strategy'] },
    'governance': { title: 'Security governance', domain: 1, minutes: 5, also: ['information-security-governance-frameworks-and-standards'] },
    'roles': { title: 'Security roles and responsibilities', domain: 1, minutes: 7, also: ['roles-and-responsibilities-of-the-board', 'organizational-structure'] },
    'information-security-policy-hierarchy': { title: 'Policies, standards and procedures', domain: 1, minutes: 6, also: ['policy'] },
    'culture': { title: 'Security culture', domain: 1, minutes: 6, also: ['organizational-culture', 'digital-trust-and-culture'] },
    'metrics': { title: 'Metrics and indicators', domain: 1, minutes: 6, also: ['metrics-and-kris', 'security-metrics', 'security-program-metrics'] },
    'business-case-development-and-justification-for-security-investments': { title: 'The business case', domain: 1, minutes: 6, also: [] },
    'legal': { title: 'Laws, contracts and notification', domain: 1, minutes: 7, also: ['legal-and-regulatory'] },
    'information-asset-identification': { title: 'Assets and classification', domain: 2, minutes: 6, also: ['information-asset-classification'] },
    'threat-and-threat-actor-identification': { title: 'Threats and threat intelligence', domain: 2, minutes: 6, also: ['threat-intelligence', 'threat-modelling', 'threat-assessment'] },
    'vulnerability-identification-and-assessment': { title: 'Vulnerabilities and patching', domain: 2, minutes: 6, also: ['vulnerability-management', 'vulnerability-and-patch-management-operations-and-configuration-management'] },
    'risk-assessment-methodologies': { title: 'Risk assessment', domain: 2, minutes: 6, also: ['risk-analysis-and-evaluation-to-determine-impact-and-likelihood', 'risk-management'] },
    'risk-treatment-options': { title: 'Risk treatment', domain: 2, minutes: 7, also: ['calculating-risk-values', 'control-selection'] },
    'risk-appetite': { title: 'Risk appetite, register and monitoring', domain: 2, minutes: 6, also: ['risk-register-development', 'risk-monitoring'] },
    'third-party-and-vendor-risk-assessment-and-due-diligence': { title: 'Third-party risk', domain: 2, minutes: 7, also: ['third-party', 'third-party-and-nth-party-risk'] },
    'information-security-program-development': { title: 'Building the security programme', domain: 3, minutes: 6, also: [] },
    'security-control-design': { title: 'Control design and testing', domain: 3, minutes: 6, also: ['controls-and-assurance'] },
    'security-architecture-and-defense-in-depth': { title: 'Security architecture', domain: 3, minutes: 6, also: ['zero-trust', 'ea', 'security-architecture'] },
    'identity-and-access-management': { title: 'Identity and access management', domain: 3, minutes: 7, also: ['iam-and-api-security'] },
    'network': { title: 'Networks, encryption and industrial systems', domain: 3, minutes: 6, also: ['ot-security'] },
    'cloud-security-and-shared-responsibility': { title: 'Cloud security and shared responsibility', domain: 3, minutes: 6, also: ['cloud-architecture'] },
    'security-in-the-system-and-software-development-life-cycle': { title: 'Secure development', domain: 3, minutes: 6, also: ['policy-as-code-and-devsecops'] },
    'security-awareness-and-training-program-design-and-measurement': { title: 'Awareness and training', domain: 3, minutes: 6, also: ['awareness-and-training'] },
    'emerging-technology-security': { title: 'AI and new technology', domain: 3, minutes: 6, also: ['ai-governance', 'ai-supply-chain', 'ai-security', 'quantum-computing'] },
    'incident-management-program-objectives': { title: 'Incident programme and team roles', domain: 4, minutes: 6, also: ['incident-response-team-roles', 'incident-communication'] },
    'business-impact-analysis': { title: 'Business impact analysis', domain: 4, minutes: 7, also: [] },
    'business-continuity-plan-development-and-alternate-recovery-site-strategies': { title: 'Continuity and disaster recovery', domain: 4, minutes: 7, also: ['disaster-recovery-planning', 'bc-dr'] },
    'testing-incident-response': { title: 'Testing and exercises', domain: 4, minutes: 6, also: [] },
    'incident-detection': { title: 'Detecting and classifying incidents', domain: 4, minutes: 7, also: ['incident-classification', 'apt', 'ai-enabled-threats'] },
    'containment': { title: 'Containment', domain: 4, minutes: 8, also: ['containment-and-response'] },
    'digital-forensics': { title: 'Digital forensics', domain: 4, minutes: 7, also: ['forensics', 'insider-threat'] },
    'post-incident-review': { title: 'Post-incident review', domain: 4, minutes: 7, also: ['post-incident-and-hunting'] }
  }
};

const LOW_SCORE = 0.7;
const entry = (exam, id) => ({ id, ...LESSON_INDEX[exam][id], href: `#/lessons/${id}` });

export function lessonsOf(exam) {
  return Object.keys(LESSON_INDEX[exam] || {}).map((id) => entry(exam, id));
}

/** '' for the list, an id for one lesson, null for any other route. */
export function lessonRoute(path) {
  if (path === 'lessons') return '';
  return /^lessons\/([a-z0-9-]{1,80})$/.exec(path)?.[1] ?? null;
}

/** The lesson for a question topic, or null while none is written. */
export function lessonFor(exam, topic) {
  if (!topic) return null;
  const slug = topicSlug(topic);
  return lessonsOf(exam).find((lesson) => lesson.id === slug || lesson.also.includes(slug)) || null;
}

/** Lessons for the topics missed in one session, most misses first. */
export function lessonsForMisses(exam, topics) {
  const found = new Map();
  for (const topic of topics) {
    const lesson = lessonFor(exam, topic);
    if (lesson) found.set(lesson.id, { ...lesson, misses: (found.get(lesson.id)?.misses || 0) + 1 });
  }
  return [...found.values()].sort((a, b) => b.misses - a.misses);
}

/** Lessons for topics scored under 70%, A–Z. The order gives nothing away: ranking topics is part of the pass. */
export function lessonsForScores(exam, topics) {
  const found = new Map();
  for (const topic of topics) {
    const lesson = topic.n && topic.accuracy != null && topic.accuracy < LOW_SCORE ? lessonFor(exam, topic.topic) : null;
    if (lesson) found.set(lesson.id, lesson);
  }
  return [...found.values()].sort((a, b) => a.title.localeCompare(b.title));
}

/** One lesson's text. The server checks the pass again; localhost with the dev switch reads the staged file. */
export async function readLesson(client, exam, id, status) {
  if (status === 'dev') {
    const response = await fetch(new URL(`../data/lessons/${exam}.json`, import.meta.url), { cache: 'no-store' });
    if (!response.ok) throw Error('local_data');
    return (await response.json()).find((row) => row.id === id) || null;
  }
  if (!client?.rpc) throw Error('unavailable');
  const { data, error } = await client.rpc('get_lesson', { p_exam: exam, p_id: id });
  if (error) throw error;
  return data;
}

const paras = (list) => list.map((text) => `<p>${esc(text)}</p>`).join('');
const bullets = (list) => `<ul>${list.map((text) => `<li>${esc(text)}</li>`).join('')}</ul>`;

function lessonBody(lesson) {
  const { incident, table, decision, tool } = lesson;
  const next = lesson.links.filter((link) => LESSON_INDEX[lesson.exam]?.[link.id]);
  return `<article class="lesson">
    <h1>${esc(lesson.title)}</h1>
    <p class="lesson-goal">${esc(lesson.goal)}</p>
    ${lesson.sections.map((part) => `<h2>${esc(part.h)}</h2>${paras(part.p)}`).join('')}
    <h2>At a glance</h2>
    <div class="lesson-table" tabindex="0" role="region" aria-label="Comparison table"><table>
      <thead><tr>${table.head.map((cell) => `<th scope="col">${esc(cell)}</th>`).join('')}</tr></thead>
      <tbody>${table.rows.map(([name, ...cells]) => `<tr><th scope="row">${esc(name)}</th>${cells.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>
    <h2>The Tarnholt case</h2>
    <p class="meta">${esc(lesson.chapter)}. Tarnholt is an invented shop for camping gear. Elin is the managing director, Mira runs security, Tom runs IT operations, Dana runs the warehouse and Jonas runs online sales.</p>${paras(lesson.example)}
    <section class="panel">
      <h2>Find the SOLE best answer</h2>
      <p class="meta">${esc(decision.how)}</p>
      <p><strong>${esc(decision.q)}</strong></p>
      <ol class="lesson-options">${decision.options.map((text) => `<li>${esc(text)}</li>`).join('')}</ol>
      <details><summary>Show the answer and the four checks</summary>
        <p><strong>${'ABCD'[decision.answer]}. ${esc(decision.options[decision.answer])}</strong></p>
        <ul>${decision.steps.map((step) => `<li><strong>${esc(step.name)}.</strong> ${esc(step.text)}</li>`).join('')}</ul>
      </details>
    </section>
    <section class="panel">
      <h2>Real incident: ${esc(incident.title)}</h2>${paras(incident.what)}
      <h3>What a security manager can learn from it</h3>${bullets(incident.lessons)}
      ${incident.note ? `<p>${esc(incident.note)}</p>` : ''}
      <p class="meta">Sources, read on ${esc(lesson.checked)}: ${incident.sources.map((s) => `<a href="${esc(s.href)}" target="_blank" rel="noopener">${esc(s.label)}</a>`).join(' · ')}. The lessons drawn are ours.</p>
    </section>
    <h2>Traps in our questions</h2>
    <ul class="lesson-traps">${lesson.traps.map((trap) => `<li><strong>“${esc(trap.pull)}”</strong> ${esc(trap.why)}<br><span>Better: ${esc(trap.instead)}</span></li>`).join('')}</ul>
    <h2>How the exam asks about it</h2>${bullets(lesson.tips)}
    <section class="panel">
      <h2>Use it at work: ${esc(tool.title)}</h2><p>${esc(tool.intro)}</p>
      <ol>${tool.lines.map((line) => `<li>${esc(line)}</li>`).join('')}</ol>
    </section>
    <h2>Check yourself</h2>
    ${lesson.check.map((c) => `<details><summary>${esc(c.q)}</summary><p>${esc(c.a)}</p></details>`).join('')}
    <p class="meta">© SecurityCertPrep. An original lesson for pass holders. Please don’t copy or share it. Tarnholt and its people are invented.</p>
    ${next.length ? `<p>Read next: ${next.map((link) => `<a href="#/lessons/${link.id}">${esc(link.label)}</a>`).join(' · ')}</p>` : ''}
  </article>`;
}

/** The list of lessons, or one lesson. `gate` is open, checking, error or locked (views.js gate). */
export function viewLessons({ id, gate, lesson }) {
  const all = lessonsOf(EXAM.id);
  const known = all.find((row) => row.id === id);
  const back = id ? '<p><a href="#/lessons">All lessons</a></p>' : '';
  const pass = `<a class="btn primary" href="#/pass" data-track="paywall-click" data-feature="lessons" data-exam="${EXAM.id}">See the ${esc(EXAM.name)} exam pass</a>`;
  if (id && !known) return `${back}<h1>Lesson not found</h1><p>There is no ${esc(EXAM.name)} lesson at this address.</p>`;
  if (id) {
    if (gate === 'open' && lesson?.status === 'ready') return back + lessonBody(lesson.body);
    const failed = '<button class="btn" type="button" data-act="retry-lesson">Try again</button>';
    return `${back}<h1>${esc(known.title)}</h1>${
      gate === 'checking' ? '<p class="meta" role="status">Checking your exam pass…</p>'
      : gate === 'error' ? '<p>We couldn’t check your exam pass.</p><button class="btn" type="button" data-act="retry-pass">Try again</button>'
      : gate === 'locked' || lesson?.status === 'locked' ? `<p>This ${known.minutes}-minute lesson comes with the ${esc(EXAM.name)} exam pass. It has a chapter of our running company case, a real incident, the traps in our questions and a checklist for work.</p>${pass}`
      : lesson?.status === 'error' ? `<p>The lesson didn’t load. Check your connection.</p>${failed}`
      : '<p class="meta" role="status">Loading the lesson…</p>'}`;
  }
  if (!all.length) return `<h1>Lessons</h1><p>There are no ${esc(EXAM.name)} lessons yet.</p>`;
  return `<h1>${esc(EXAM.name)} lessons</h1>
    <p>Read a topic before you practise it. Each lesson has a chapter of our running company case, a real incident, the traps in our questions and a checklist for work.</p>
    ${gate === 'open' ? '' : `<p class="meta">Lessons come with the ${esc(EXAM.name)} exam pass.</p>${pass}`}
    ${DOMAINS.map((domain) => {
      const rows = all.filter((lesson) => lesson.domain === domain.id);
      return rows.length ? `<section class="panel lesson-list"><h2>${esc(domain.name)}</h2><ul>${rows.map((lesson) => `<li><a class="lesson-link" href="${lesson.href}">${esc(lesson.title)}</a><span class="meta">${lesson.minutes} min read</span></li>`).join('')}</ul></section>` : '';
    }).join('')}`;
}
