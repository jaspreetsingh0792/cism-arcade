function rowAttempt(row) {
  return {
    id: row.id,
    questionId: row.question_id,
    bank: row.bank,
    choice: row.choice,
    choiceText: row.choice_text,
    correct: row.correct,
    timeMs: row.time_ms,
    at: row.answered_at,
    mode: row.mode,
    domain: row.domain,
    topic: row.topic,
    tags: row.tags || [],
    changed: row.changed,
    skipped: row.skipped,
    sessionId: row.session_id,
    exam: row.exam || 'cism'
  };
}

export function attemptToRow(attempt, userId) {
  return {
    id: attempt.id,
    user_id: userId,
    question_id: attempt.questionId,
    bank: attempt.bank,
    choice: attempt.choice,
    choice_text: attempt.choiceText,
    correct: Boolean(attempt.correct),
    time_ms: attempt.timeMs,
    answered_at: attempt.at,
    mode: attempt.mode,
    domain: attempt.domain,
    topic: attempt.topic,
    tags: attempt.tags || [],
    changed: Boolean(attempt.changed),
    skipped: Boolean(attempt.skipped),
    session_id: attempt.sessionId,
    exam: attempt.exam || 'cism'
  };
}

function rowSession(row) {
  return {
    id: row.id,
    mode: row.mode,
    label: row.label,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    questionCount: row.question_count,
    correct: row.correct,
    timeMs: row.time_ms,
    allottedMs: row.allotted_ms,
    bank: row.bank,
    exam: row.exam || 'cism'
  };
}

export function sessionToRow(session, userId) {
  return {
    id: session.id,
    user_id: userId,
    mode: session.mode,
    label: session.label,
    started_at: session.startedAt,
    finished_at: session.finishedAt,
    question_count: session.questionCount,
    correct: session.correct,
    time_ms: session.timeMs,
    allotted_ms: session.allottedMs,
    bank: session.bank || null,
    exam: session.exam || 'cism'
  };
}

function rowBank(row) {
  return {
    id: row.id,
    name: row.name,
    exam: row.exam || 'cism',
    questions: row.questions || [],
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function bankToRow(bank, userId) {
  return {
    id: bank.id,
    user_id: userId,
    name: bank.name,
    exam: bank.exam || 'cism',
    questions: bank.questions,
    created_at: bank.createdAt,
    updated_at: bank.updatedAt || new Date().toISOString()
  };
}

function rowSrs(row) {
  return {
    ease: row.ease,
    interval: row.interval_days,
    due: new Date(row.due_at).getTime(),
    reps: row.reps,
    lapses: row.lapses,
    updatedAt: row.updated_at
  };
}

export function srsToRow(key, card, userId) {
  return {
    user_id: userId,
    card_key: key,
    ease: card.ease,
    interval_days: card.interval,
    due_at: new Date(card.due).toISOString(),
    reps: card.reps,
    lapses: card.lapses,
    updated_at: card.updatedAt || new Date().toISOString()
  };
}

function unwrap(result, label) {
  if (result?.error) {
    const message = result.error.message || `${label} failed`;
    const error = new Error(message);
    error.status = result.error.status || result.status;
    error.code = result.error.code;
    throw error;
  }
  return result?.data;
}

export async function pullAll(supabase) {
  const [attempts, sessions, banks, srs] = await Promise.all([
    supabase.from('attempts').select('*').order('answered_at', { ascending: true }),
    supabase.from('sessions').select('*').order('started_at', { ascending: true }),
    supabase.from('banks').select('*').order('created_at', { ascending: true }),
    supabase.from('srs_states').select('*')
  ]);
  const attemptRows = unwrap(attempts, 'Loading attempts') || [];
  const sessionRows = unwrap(sessions, 'Loading sessions') || [];
  const bankRows = unwrap(banks, 'Loading banks') || [];
  const srsRows = unwrap(srs, 'Loading spaced repetition') || [];
  const srsMap = {};
  for (const row of srsRows) srsMap[row.card_key] = rowSrs(row);
  return {
    attempts: attemptRows.map(rowAttempt),
    sessions: sessionRows.map(rowSession),
    banks: bankRows.map(rowBank),
    srs: srsMap
  };
}

async function upsert(supabase, table, rows, options) {
  if (!rows.length) return;
  const result = await supabase.from(table).upsert(rows, options);
  unwrap(result, `Saving ${table}`);
}

export async function pushDelta(supabase, delta, userId) {
  await upsert(supabase, 'attempts', (delta.attempts || []).map((row) => attemptToRow(row, userId)), { onConflict: 'id' });
  await upsert(supabase, 'sessions', (delta.sessions || []).map((row) => sessionToRow(row, userId)), { onConflict: 'id' });
  await upsert(supabase, 'banks', (delta.banks || []).map((row) => bankToRow(row, userId)), { onConflict: 'id' });
  const srsRows = Object.entries(delta.srs || {}).map(([key, card]) => srsToRow(key, card, userId));
  await upsert(supabase, 'srs_states', srsRows, { onConflict: 'user_id,card_key' });
}

export async function pushAttempt(supabase, attempt, userId) {
  await pushDelta(supabase, { attempts: [attempt] }, userId);
}

export async function pushSession(supabase, session, userId) {
  await pushDelta(supabase, { sessions: [session] }, userId);
}

export async function pushBank(supabase, bank, userId) {
  await pushDelta(supabase, { banks: [bank] }, userId);
}

export async function pushSrs(supabase, key, card, userId) {
  await pushDelta(supabase, { srs: { [key]: card } }, userId);
}

export async function deleteBankRemote(supabase, bankId) {
  const result = await supabase.from('banks').delete().eq('id', bankId);
  unwrap(result, 'Deleting bank');
}

/** This account's place in every lesson, in the shape lesson-player.js keeps. */
export async function pullLessons(supabase) {
  const rows = unwrap(await supabase.from('lesson_progress').select('exam,lesson,step,done,known,total,updated_at'), 'Loading lesson progress') || [];
  return rows.map((row) => ({
    exam: row.exam, id: row.lesson, i: row.step, at: Date.parse(row.updated_at),
    ...(row.done ? { done: true } : {}), ...(row.known === null ? {} : { known: row.known, of: row.total })
  }));
}

export async function pushLessons(supabase, rows, userId) {
  if (!rows.length) return;
  unwrap(await supabase.rpc('save_lesson_progress', {
    p_user: userId,
    p_rows: rows.map((row) => ({ exam: row.exam, lesson: row.id, step: row.i, done: Boolean(row.done), known: row.known ?? null, total: row.of ?? null, at: row.at }))
  }), 'Saving lesson progress');
}

/** True when PostgREST or Postgres says the attempts table (or a later RPC) is not there yet. */
export function isMissingRelation(error) {
  const code = String(error?.code || '');
  const message = String(error?.message || '');
  return code === '42P01' || code === 'PGRST205' || /does not exist|schema cache|could not find the table|could not find the function/i.test(message);
}

/** Deletes this user’s rows for one exam. RLS still requires auth.uid() = user_id. */
export async function deleteAttemptsRemote(supabase, userId, examId) {
  const result = await supabase.from('attempts').delete().eq('user_id', userId).eq('exam', examId);
  unwrap(result, 'Deleting answer history');
}

export async function deleteAllRemote(supabase, userId) {
  // Shared exam results go too, also while study areas are switched off. Before migration 022 there is no table.
  const shared = await supabase.from('exam_results').delete().eq('user_id', userId);
  if (shared.error && !isMissingRelation(shared.error)) unwrap(shared, 'Deleting exam_results');
  const tables = ['attempts', 'sessions', 'banks', 'srs_states', 'lesson_progress'];
  for (const table of tables) {
    const result = await supabase.from(table).delete().eq('user_id', userId);
    unwrap(result, `Deleting ${table}`);
  }
}
