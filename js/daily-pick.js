// Which questions are "today's" for an exam. Shared by the daily email (scripts/daily-email.mjs)
// and the daily quiz pages (js/daily-exam.js), so the email's question is question 1 of that
// day's quiz. Works in the browser and in Node.

export const DAILY_COUNT = 10;
const FIRST_DAY = Date.UTC(2026, 11, 16); // day 1 of the daily email and quizzes

export function amsterdamDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(now);
}

/** Days since the first daily, counted in Amsterdam time. Everyone gets the same questions that day. */
export function dayNumber(now = new Date()) {
  return Math.floor((Date.parse(`${amsterdamDate(now)}T00:00:00Z`) - FIRST_DAY) / 86400000) + 1;
}

/** Questions that can be asked: a stem, at least two options and a whole-number answer. */
export function askable(q) {
  return Boolean(q && q.stem && Array.isArray(q.options) && q.options.length >= 2 && Number.isInteger(q.answer));
}

/** The order the daily goes through a bank: askable question ids, sorted. */
export function dailyOrder(questions) {
  return questions.filter(askable).map((q) => String(q.id)).sort((a, b) => a.localeCompare(b));
}

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/**
 * Today's ids from a dailyOrder list. Steps through the list `count` a day with a stride near
 * n × 0.618 that shares no factor with n: every id comes once before any repeats (a 1,000-question
 * bank lasts 100 days), and each day's set is spread over the whole bank, so over every domain.
 */
export function dailyPick(order, day, count = DAILY_COUNT) {
  const n = order.length;
  if (!n) return [];
  let stride = Math.max(1, Math.round(n * 0.618));
  while (gcd(stride, n) !== 1) stride += 1;
  return Array.from({ length: Math.min(count, n) }, (_, k) => {
    const position = (day - 1) * count + k;
    return order[(((position * stride) % n) + n) % n];
  });
}
