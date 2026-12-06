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
