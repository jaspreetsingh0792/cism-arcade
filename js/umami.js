import { dayKey } from './format.js';

// Umami: cookieless counts of page views and a few funnel events.
// Off unless umamiSrc and umamiWebsiteId are set in js/config.js.
// Nothing here identifies a person: no email, no user id, no answers.

let on = false;
let lastView = '';
const queue = [];

function call(fn) {
  if (window.umami) fn();
  else queue.push(fn);
}

export function startAnalytics(config) {
  if (!config.umamiSrc || !config.umamiWebsiteId) return;
  const script = document.createElement('script');
  script.defer = true;
  script.src = config.umamiSrc;
  script.dataset.websiteId = config.umamiWebsiteId;
  script.dataset.autoTrack = 'false';
  if (config.umamiDomains) script.dataset.domains = config.umamiDomains;
  script.onload = () => queue.splice(0).forEach((fn) => fn());
  document.head.appendChild(script);
  on = true;
}

/** One view per screen, e.g. /app/cissp/mock. */
export function trackView(exam, route) {
  const url = `/app/${exam}/${route}`;
  if (!on || url === lastView) return;
  lastView = url;
  call(() => window.umami.track((props) => ({ ...props, url })));
}

export function trackEvent(name, data) {
  if (on) call(() => window.umami.track(name, data));
}

// Scoped to one exam and one local history. A return means a different
// calendar day, regardless of how many sessions someone opened.
export function answerMilestones(previous, attempt) {
  if (attempt.skipped) return [];
  const answered = previous.filter(a => !a.skipped);
  const events = [];
  if (!answered.length) events.push('first-answer');
  if (answered.length === 4) events.push('five-answers');
  if (answered.length) {
    const firstDay = dayKey(answered[0].at);
    if (dayKey(attempt.at) !== firstDay && answered.every(a => dayKey(a.at) === firstDay)) {
      events.push('second-study-day');
    }
  }
  return events;
}
