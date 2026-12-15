import { seededShuffle } from './format.js';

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

// Reserve one slot per domain each day. Smaller domains may have to cycle
// before larger ones do. Fill spare slots with unseen questions first.
export function dailyOrder(questions) {
  const items = questions.filter(askable).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const shuffled = seededShuffle(items, 'daily');
  if (items.length <= DAILY_COUNT) return shuffled.map(q => q.id);
  const pools = new Map();
  for (const q of shuffled) {
    if (!pools.has(q.domain)) pools.set(q.domain, []);
    pools.get(q.domain).push(q.id);
  }
  const groups = [...pools.values()];
  if (groups.length >= DAILY_COUNT) throw new Error('Daily schedule needs room for all domains and extra questions');
  const days = [];
  let remaining = items.length;
  while (remaining > days.length * (DAILY_COUNT - groups.length)) {
    const i = days.length;
    days.push(groups.map(ids => ids[i % ids.length]));
    remaining -= groups.filter(ids => i < ids.length).length;
  }
  const extras = seededShuffle(groups.flatMap(ids => ids.slice(days.length)), 'extras');
  return days.flatMap((ids, i) => {
    while (ids.length < DAILY_COUNT) ids.push(extras.pop() ?? shuffled.find(q => !ids.includes(q.id)).id);
    return seededShuffle(ids, String(i));
  });
}

export function dailyPick(order, day, count = DAILY_COUNT) {
  if (!order.length) return [];
  const start = ((day - 1) * DAILY_COUNT % order.length + order.length) % order.length;
  return Array.from({ length: Math.min(count, order.length) }, (_, i) => order[(start + i) % order.length]);
}
