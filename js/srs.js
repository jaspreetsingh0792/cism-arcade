const DAY = 24 * 60 * 60 * 1000;

export function blankCard(now) {
  return { ease: 2.5, interval: 0, due: now, reps: 0, lapses: 0, updatedAt: new Date(now).toISOString() };
}

/**
 * SM-2-style scheduler.
 * grade: 'again' | 'good' | 'easy'
 */
export function reviewCard(prev, grade, now = Date.now()) {
  const card = prev ? { ...prev } : blankCard(now);
  if (grade === 'again') {
    card.reps = 0;
    card.lapses = (card.lapses || 0) + 1;
    card.ease = Math.max(1.3, (card.ease || 2.5) - 0.2);
    card.interval = 0;
    card.due = now + 10 * 60 * 1000;
  } else if (grade === 'easy') {
    if (!card.reps) card.interval = 4;
    else card.interval = Math.round((card.interval || 1) * card.ease * 1.3 * 10) / 10;
    card.reps = (card.reps || 0) + 1;
    card.ease = (card.ease || 2.5) + 0.15;
    card.due = now + card.interval * DAY;
  } else {
    if (!card.reps) card.interval = 1;
    else if (card.reps === 1) card.interval = 3;
    else card.interval = Math.round((card.interval || 1) * card.ease * 10) / 10;
    card.reps = (card.reps || 0) + 1;
    card.due = now + card.interval * DAY;
  }
  card.updatedAt = new Date(now).toISOString();
  return card;
}

export function cardKey(bank, questionId) {
  return `${bank}:${questionId}`;
}
