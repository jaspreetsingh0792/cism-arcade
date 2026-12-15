import { uid } from './format.js';

export function createSession({ mode, questions, label, allottedMs = null, now = Date.now() }) {
  return {
    id: uid(),
    mode,
    label,
    questions,
    index: 0,
    phase: questions.length ? 'ask' : 'summary',
    selected: null,
    confidence: null,
    selections: [],
    qStarted: now,
    startedAt: now,
    allottedMs,
    deadline: allottedMs ? now + allottedMs : null,
    log: [],
    finishedAt: questions.length ? null : now
  };
}

export function currentQuestion(session) {
  return session.questions[session.index] || null;
}

export function remainingMs(session, now = Date.now()) {
  if (!session.deadline) return null;
  return Math.max(0, session.deadline - now);
}

export function selectOption(session, choice) {
  if (!session || session.phase !== 'ask') return session;
  const choiceIndex = Number(choice);
  if (!Number.isInteger(choiceIndex) || choiceIndex < 0 || choiceIndex > 3) return session;
  const selections = session.selections.includes(choiceIndex)
    ? session.selections
    : session.selections.concat(choiceIndex);
  return { ...session, selected: choiceIndex, selections, confidence: choiceIndex === session.selected ? session.confidence : null };
}

function attemptFrom(session, question, { choice, skipped, timeMs, now }) {
  const changed = session.selections.length > 1;
  return {
    id: uid(),
    questionId: question.id,
    bank: question.bank,
    choice: choice ?? null,
    choiceText: choice == null ? null : question.options[choice],
    correct: choice != null && choice === question.answer && !skipped,
    timeMs,
    at: new Date(now).toISOString(),
    mode: session.mode,
    ...(session.confidence && !skipped ? { confidence: session.confidence } : {}),
    domain: question.domain,
    topic: question.topic,
    tags: question.tags || [],
    changed: Boolean(changed) && !skipped,
    skipped: Boolean(skipped),
    sessionId: session.mode === 'mock' ? session.id : null
  };
}

function commitCurrent(session, now, { forceSkip = false } = {}) {
  const question = currentQuestion(session);
  if (!question) return { session, attempt: null };
  const skipped = forceSkip || session.selected == null;
  if (!forceSkip && session.selected == null) return { session, attempt: null };
  const attempt = attemptFrom(session, question, {
    choice: skipped ? null : session.selected,
    skipped,
    timeMs: Math.max(0, now - session.qStarted),
    now
  });
  return {
    attempt,
    session: { ...session, log: session.log.concat(attempt) }
  };
}

function advance(session, now) {
  const nextIndex = session.index + 1;
  if (nextIndex >= session.questions.length) {
    return { ...session, phase: 'summary', finishedAt: now, selected: null, confidence: null, selections: [] };
  }
  return {
    ...session,
    index: nextIndex,
    phase: 'ask',
    selected: null,
    confidence: null,
    selections: [],
    qStarted: now
  };
}

/** Practice-style modes: lock the answer and show feedback. */
export function checkAnswer(session, now = Date.now()) {
  if (!session || session.phase !== 'ask' || session.selected == null) return { session, attempt: null };
  const { session: next, attempt } = commitCurrent(session, now);
  return { attempt, session: { ...next, phase: 'feedback' } };
}

export function continueSession(session, now = Date.now()) {
  if (!session || session.phase !== 'feedback') return session;
  return advance(session, now);
}

/** Mock: record the current selection and move on. Requires a selection. */
export function nextMock(session, now = Date.now()) {
  if (!session || session.phase !== 'ask' || session.selected == null) return { session, attempt: null };
  const { session: logged, attempt } = commitCurrent(session, now);
  return { attempt, session: advance(logged, now) };
}

/** Time's up, or the sitter ends early. Unanswered items are skipped, not guessed. */
export function closeMock(session, now = Date.now()) {
  if (!session || session.phase === 'summary') return { session, attempts: [] };
  const attempts = [];
  const question = currentQuestion(session);
  if (question && session.phase === 'ask') {
    const skipped = session.selected == null;
    attempts.push(attemptFrom(session, question, {
      choice: skipped ? null : session.selected,
      skipped,
      timeMs: Math.max(0, now - session.qStarted),
      now
    }));
  }
  for (let i = session.index + 1; i < session.questions.length; i++) {
    attempts.push(attemptFrom({ ...session, selections: [] }, session.questions[i], {
      choice: null,
      skipped: true,
      timeMs: null,
      now
    }));
  }
  return {
    attempts,
    session: {
      ...session,
      log: session.log.concat(attempts),
      phase: 'summary',
      finishedAt: now,
      selected: null,
      confidence: null,
      selections: []
    }
  };
}

export function sessionScore(session) {
  const answered = session.log.filter((a) => !a.skipped);
  const correct = session.log.filter((a) => a.correct).length;
  return {
    correct,
    total: session.questions.length,
    answered: answered.length,
    skipped: session.log.filter((a) => a.skipped).length,
    accuracy: session.questions.length ? correct / session.questions.length : null
  };
}
