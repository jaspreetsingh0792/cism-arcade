import { topicSlug } from './domains.js';

/**
 * Lessons the app can send a learner to: page slug → title, minutes, and other topics of the same exam it also covers.
 * The text lives on the public topic pages (scripts/seo-content/lessons.mjs); test/lessons.test.js keeps both in step.
 */
export const LESSON_INDEX = {
  cism: {
    'roles': { title: 'Security roles and responsibilities', minutes: 5, also: ['roles-and-responsibilities-of-the-board', 'organizational-structure'] },
    'risk-treatment-options': { title: 'Risk treatment', minutes: 5, also: ['calculating-risk-values', 'control-selection'] },
    'third-party-and-vendor-risk-assessment-and-due-diligence': { title: 'Third-party risk', minutes: 5, also: ['third-party', 'third-party-and-nth-party-risk'] },
    'identity-and-access-management': { title: 'Identity and access management', minutes: 5, also: [] },
    'cloud-security-and-shared-responsibility': { title: 'Cloud security and shared responsibility', minutes: 5, also: [] },
    'containment': { title: 'Containment', minutes: 6, also: ['containment-and-response'] },
    'business-impact-analysis': { title: 'Business impact analysis', minutes: 5, also: [] },
    'post-incident-review': { title: 'Post-incident review', minutes: 5, also: ['post-incident-and-hunting'] }
  }
};

const LOW_SCORE = 0.7;

/** The lesson for a question topic, or null while none is written. */
export function lessonFor(exam, topic) {
  const lessons = LESSON_INDEX[exam];
  if (!lessons || !topic) return null;
  const slug = topicSlug(topic);
  const id = Object.keys(lessons).find((key) => key === slug || lessons[key].also.includes(slug));
  return id ? { id, title: lessons[id].title, minutes: lessons[id].minutes, href: `${exam}/${id}.html#lesson` } : null;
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
