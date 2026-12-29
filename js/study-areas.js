import { EXAM } from './domains.js';
import { dayKey, esc } from './format.js';

/**
 * "What to study next" and "Already taken the exam?" on the Stats page. OFF until CONFIG.studyAreas is true.
 * The model is private and runs in the study-areas Edge Function; this file only sends and draws.
 */
export function freshStudy() {
  return { key: '', status: 'idle', areas: null, areasError: false, results: null, form: {} };
}

export const AREA_TEXT = { strong: 'Strong', borderline: 'Borderline', weak: 'Weak' };
/** The existing colours for the three levels. */
export const AREA_KIND = { strong: 'strong', borderline: 'on-track', weak: 'focus' };

const FAILED = 'Could not save it. Try again in a minute.';
const ERRORS = {
  400: 'Check the date and your answer, then try again.',
  401: 'Sign in again, then save your result.',
  429: 'You have saved ten results, which is the most we keep. Remove one first.'
};

/** @param deps { state, client, render, open: () => pass is open, track }. state.study is replaced on every identity change. */
export function createStudy({ state, client, render, open, track }) {
  async function load() {
    const slice = state.study;
    const key = slice.key;
    const current = () => state.study === slice && slice.key === key;
    slice.status = 'loading';
    const [areas, results] = await Promise.all([
      open() ? invoke({ action: 'areas', exam: EXAM.id }) : null,
      Promise.resolve(client().from('exam_results').select('exam_date, passed').eq('exam', EXAM.id).order('exam_date', { ascending: false })).catch((error) => ({ error }))
    ]);
    if (!current()) return;
    slice.status = 'ready';
    slice.areas = areas?.data || null;
    slice.areasError = Boolean(areas && !areas.data);
    slice.results = results.error ? null : results.data;
    render();
  }

  async function invoke(body) {
    try {
      const { data, error } = await client().functions.invoke('study-areas', { body });
      return error ? { status: error.context?.status || 0 } : { data };
    } catch { return { status: 0 }; }
  }

  return {
    /** Loads once per account, pass state and number of answers. */
    ensure() {
      if (!state.user || !client() || state.syncing) return;
      const n = state.store.attempts.filter((row) => (row.exam || 'cism') === EXAM.id).length;
      const key = `${state.user.id}:${open()}:${n}`;
      if (state.study.key === key) return;
      state.study.key = key;
      void load();
    },
    retry() { state.study.key = ''; render(); },
    async submit(fields) {
      const slice = state.study;
      if (slice.form.busy) return;
      const draft = { date: String(fields.get('date') || ''), passed: String(fields.get('passed') || ''), consent: fields.get('consent') === 'on' };
      slice.form = { ...draft, busy: true };
      render();
      const { data, status } = await invoke({ action: 'result', exam: EXAM.id, date: draft.date, passed: draft.passed === 'yes', consent: draft.consent });
      if (state.study !== slice) return;
      if (data?.result === 'saved') {
        slice.form = { saved: true };
        slice.results = [{ exam_date: draft.date, passed: draft.passed === 'yes' }, ...(slice.results || []).filter((r) => r.exam_date !== draft.date)]
          .sort((a, b) => b.exam_date.localeCompare(a.exam_date));
        track('exam-result-saved', { exam: EXAM.id });
      } else slice.form = { ...draft, error: ERRORS[status] || FAILED };
      render();
    },
    async remove(date) {
      const slice = state.study;
      // A save on its way could put the removed result back.
      if (slice.form.busy) return;
      slice.form = { ...slice.form, busy: true, removing: true };
      render();
      const { error } = await Promise.resolve(client().from('exam_results').delete().eq('user_id', state.user.id).eq('exam', EXAM.id).eq('exam_date', date)).catch((e) => ({ error: e }));
      if (state.study !== slice) return;
      if (error) slice.form = { ...slice.form, busy: false, removing: false, error: 'Could not remove it. Try again in a minute.' };
      else { slice.results = (slice.results || []).filter((r) => r.exam_date !== date); slice.form = {}; }
      render();
    }
  };
}

const nameOf = (id) => esc(EXAM.domains.find((d) => d.id === id)?.short || '');
const when = (date) => new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

function areasPanel(study) {
  const head = '<h2 id="study-next-title">What to study next</h2>';
  const wrap = (body) => `<section class="panel span2" id="study-next" aria-labelledby="study-next-title">${head}${body}</section>`;
  if (study.areasError) return wrap('<p>We couldn’t work out your areas just now. <button class="btn small" type="button" data-act="study-retry">Try again</button></p>');
  if (!study.areas) return wrap('<p class="meta" role="status">Looking at your answers…</p>');
  const { areas, studyNext, weakTopics, missing } = study.areas;
  const label = new Map(areas.map((a) => [a.id, a.label]));
  const need = new Map(missing.map((m) => [m.id, m.need]));
  const next = studyNext.filter((id) => label.get(id) !== 'strong').slice(0, 3);
  const rows = next.map((id, i) => `<li><span>${i + 1}. ${nameOf(id)}</span><span class="tag tag-${AREA_KIND[label.get(id)] || 'pending'}">${AREA_TEXT[label.get(id)] || `Need ${need.get(id)} more`}</span></li>`).join('');
  return wrap(`
    <p class="meta">In this order, study should help your ${esc(EXAM.name)} result most. It weighs your answers, how recent they are and how much of the exam each domain is. It is a study guide, not a prediction of your result.</p>
    ${rows ? `<ol class="missed-topics">${rows}</ol>` : '<p>Every domain looks strong. Keep them fresh with a mixed practice set.</p>'}
    ${weakTopics.length ? `<h3>Topics to go over</h3><ul class="missed-topics">${weakTopics.map((t) => `<li><span>${esc(t.topic)}</span><span class="meta">${nameOf(t.domain)}</span></li>`).join('')}</ul>` : ''}`);
}

function resultPanel(model) {
  const { form, results, status } = model.study;
  const exam = esc(EXAM.name);
  const wrap = (body) => `<section class="panel span2" id="exam-result" aria-labelledby="exam-result-title"><h2 id="exam-result-title">Already taken the ${exam} exam?</h2>${body}</section>`;
  if (!model.user) return wrap('<p>Tell us how it went and help us make the study advice better. <a href="#/account">Sign in to add your result</a></p>');
  if (status !== 'ready') return wrap('<p class="meta" role="status">Loading…</p>');
  const busy = form.busy ? 'disabled' : '';
  const saved = results?.map((r) => `<li><span>${r.passed ? 'Passed' : 'Did not pass'}, ${when(r.exam_date)}</span><button class="btn small ghost danger" type="button" data-act="result-remove" data-date="${esc(r.exam_date)}" ${busy} aria-label="Remove the result of ${when(r.exam_date)}">Remove</button></li>`).join('');
  // Never look empty when a shared result may exist: people must be able to find and remove it.
  if (!results) return wrap('<p>We couldn’t load your saved results. <button class="btn small" type="button" data-act="study-retry">Try again</button></p>');
  const radio = (value, text) => `<label class="check"><input type="radio" name="passed" value="${value}" required ${form.passed === value ? 'checked' : ''} ${busy}/> ${text}</label>`;
  return wrap(`
    ${form.saved ? '<p role="status">Thank you. Your result is saved.</p>' : '<p>Pass or fail, your result helps us check and improve the study advice for everyone.</p>'}
    ${saved ? `<ul class="missed-topics">${saved}</ul>` : ''}
    ${form.error ? `<p class="toast" role="alert">${esc(form.error)}</p>` : ''}
    ${form.saved ? '' : `<form class="stack auth-box" data-act="exam-result">
      <label class="field">Exam date
        <input type="date" name="date" required max="${dayKey(new Date())}" value="${esc(form.date || '')}" ${busy}/>
      </label>
      <fieldset class="result-choice"><legend>Did you pass?</legend>${radio('yes', 'Yes')}${radio('no', 'No')}</fieldset>
      <label class="check"><input type="checkbox" name="consent" required ${form.consent ? 'checked' : ''} ${busy}/> I agree that SecurityCertPrep uses this result, with my practice answers from before the exam, to check and improve its study advice.</label>
      <p class="fineprint">Saved in your account and never shown to other users or trainers. You can remove it here at any time. <a href="privacy.html#exam-results">Privacy</a></p>
      <button class="btn primary" type="submit" ${busy}>${form.busy && !form.removing ? 'Saving…' : 'Save my result'}</button>
    </form>`}`);
}

/** Both panels, or '' while the feature is off. */
export function studySections(model, open) {
  if (!model.studyOn) return '';
  return `${open && model.user ? areasPanel(model.study) : ''}${resultPanel(model)}`;
}
