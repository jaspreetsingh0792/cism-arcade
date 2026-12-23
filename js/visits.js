import { dayKey } from './format.js';

// Umami: cookieless counts of page views and a few funnel events.
// Off unless umamiSrc and umamiWebsiteId are set in js/config.js.
// Nothing here identifies a person: no email, no user id, no answers.

let on = false;
let lastView = '';
const queue = [];

// Analytics must never break the app: a blocked or broken script only loses the count.
function call(fn) {
  const safe = () => { try { fn(); } catch { /* ignore */ } };
  if (window.umami) safe();
  else queue.push(safe);
}

/**
 * Event properties are limited to these keys and shapes, so no email, account id, auth data,
 * question or answer text, URL or free text can reach Umami through trackEvent.
 */
const SLUG = /^[a-z0-9-]{1,32}$/;
const ALLOWED = {
  exam: (v) => typeof v === 'string' && /^[a-z0-9]{2,12}$/.test(v),
  signedIn: (v) => typeof v === 'boolean',
  correct: (v) => typeof v === 'boolean',
  questions: (v) => Number.isInteger(v) && v >= 0 && v <= 1000,
  kind: (v) => typeof v === 'string' && SLUG.test(v),
  reason: (v) => typeof v === 'string' && SLUG.test(v),
  method: (v) => typeof v === 'string' && SLUG.test(v),
  feature: (v) => typeof v === 'string' && SLUG.test(v),
  source: (v) => typeof v === 'string' && SLUG.test(v),
  domain: (v) => Number.isInteger(v) && v >= 1 && v <= 9
};

export function eventData(data) {
  if (!data || typeof data !== 'object') return undefined;
  const clean = {};
  for (const [key, value] of Object.entries(data)) {
    if (ALLOWED[key]?.(value)) clean[key] = value;
  }
  return Object.keys(clean).length ? clean : undefined;
}

/** Only app route names; anything else (for example an auth fragment) is counted as "other". */
export function viewUrl(exam, route) {
  const id = /^[a-z0-9]{2,12}$/.test(String(exam)) ? exam : 'unknown';
  const name = /^[a-z-]{1,20}$/.test(String(route)) ? route : 'other';
  return `/app/${id}/${name}`;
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
  script.onerror = () => { queue.length = 0; };
  document.head.appendChild(script);
  on = true;
}

/** One view per screen, e.g. /app/cissp/mock. */
export function trackView(exam, route) {
  const url = viewUrl(exam, route);
  if (!on || url === lastView) return;
  lastView = url;
  call(() => window.umami.track((props) => ({ ...props, url })));
}

export function trackEvent(name, data) {
  if (!on || !/^[a-z0-9-]{1,40}$/.test(String(name))) return;
  const clean = eventData(data);
  call(() => window.umami.track(name, clean));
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
