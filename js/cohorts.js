/**
 * Trainer cohorts: the #/trainer tracker, the #/join page and the Account list (supabase/migrations/014_cohorts.sql).
 * Students are never shown to anyone but their trainer, and only as a display name plus accuracy per domain.
 */
import { cohortTracker, weeklyProgress, compareSnapshot, DEFAULT_THRESHOLD, MIN_ATTEMPTS, MIN_GROUP, THRESHOLDS } from './cohort-logic.js';
import { EXAMS, examById } from './domains.js';
import { esc } from './format.js';

export const CONSENT_LINE = 'Your trainer will see your name and per-domain answer counts and accuracy for this exam over the last 14 days. Your practice contributes to group weekly participation and score comparisons. They will not see your email or individual answers. You can leave at any time from Account.';

export function freshCohortState() {
  return {
    mine: { status: 'idle', rows: [], error: '' },
    trainer: { status: 'idle', list: [], error: '', selected: '', stats: null, week: null, statsStatus: 'idle', threshold: DEFAULT_THRESHOLD, panel: null, copied: false, snapshot: null, since: null, sinceError: false, snapStatus: 'idle', loadId: 0 },
    join: { code: '', status: 'idle', preview: null, error: '', name: '' }
  };
}

/** The join code in #/join?code=XXXX; only letters and digits are accepted. */
export function joinCodeFromHash(hash) {
  const raw = new URLSearchParams(String(hash || '').split('?')[1] || '').get('code') || '';
  return /^[a-z0-9]{4,32}$/i.test(raw) ? raw.toLowerCase() : '';
}

const PENDING_JOIN = 'pending-cohort-join';

export function rememberJoin(storage, hash) {
  const code = joinCodeFromHash(hash);
  if (code) storage.setItem(PENDING_JOIN, code);
  else storage.removeItem(PENDING_JOIN);
}

// Consume once when sign-in returns. The URL then holds the code until submission.
export function takeJoin(storage) {
  const code = storage.getItem(PENDING_JOIN);
  storage.removeItem(PENDING_JOIN);
  return /^[a-z0-9]{4,32}$/i.test(code || '') ? '#/join?code=' + code : '';
}

export function joinLink(code, loc) {
  return `${loc.origin}${loc.pathname}#/join?code=${encodeURIComponent(code)}`;
}

function friendly(error) {
  const text = String(error?.message || error || '');
  if (/unknown code/.test(text)) return 'That join code is not active. Ask your trainer for a new link.';
  if (/consent required/.test(text)) return 'Tick the box to agree before joining.';
  if (/name must be/.test(text)) return 'Enter a display name of 1 to 40 characters.';
  if (/not your cohort/.test(text)) return 'That cohort is not yours.';
  if (/sign in first/.test(text)) return 'Sign in first.';
  if (/relation|function|schema cache|does not exist/i.test(text)) return 'Cohorts are not switched on for this project yet.';
  return 'Something went wrong. Try again in a minute.';
}

/**
 * @param deps.state   the app state (state.cohort is this module's slice, reset on every identity change)
 * @param deps.client  () => Supabase client or null
 * @param deps.render  () => void
 * @param deps.track   (name, data) => void
 */
export function createCohorts(deps) {
  const { state, client, render } = deps;
  const slice = () => state.cohort;
  /** Work for one identity is dropped if the slice or the user changed while it was in flight. */
  const guard = () => {
    const current = slice();
    const user = state.user?.id || null;
    return () => slice() === current && (state.user?.id || null) === user;
  };

  async function loadMine() {
    const supabase = client();
    if (!state.user || !supabase) return;
    const ok = guard();
    slice().mine = { status: 'loading', rows: [], error: '' };
    const { data, error } = await supabase.rpc('my_cohorts');
    if (!ok()) return;
    slice().mine = error ? { status: 'error', rows: [], error: friendly(error) } : { status: 'ready', rows: data || [], error: '' };
    render();
  }

  async function leave(cohortId) {
    const supabase = client();
    if (!state.user || !supabase) return;
    const ok = guard();
    const { error } = await supabase.rpc('leave_cohort', { p_cohort_id: cohortId });
    if (!ok()) return;
    if (error) slice().mine = { ...slice().mine, error: friendly(error) };
    else await loadMine();
    render();
  }

  async function ensureJoin(code) {
    const supabase = client();
    const join = slice().join;
    if (!state.user || !supabase || !code || join.code === code) return;
    const ok = guard();
    const pending = { code, status: 'loading', preview: null, error: '', name: join.name };
    slice().join = pending;
    const { data, error } = await supabase.rpc('cohort_preview', { p_code: code });
    if (!ok() || slice().join !== pending) return;
    const found = Array.isArray(data) ? data[0] : null;
    const name = state.user.user_metadata?.full_name || state.user.user_metadata?.name || '';
    slice().join = error || !found
      ? { code, status: 'error', preview: null, error: error ? friendly(error) : friendly('unknown code'), name: '' }
      : { code, status: 'ready', preview: found, error: '', name: String(name).slice(0, 40) };
    render();
  }

  async function submitJoin(fields) {
    const supabase = client();
    const join = slice().join;
    if (!state.user || !supabase || join.status !== 'ready') return;
    const name = String(fields.get('name') || '').trim();
    const consent = fields.get('consent') === 'on';
    if (!consent) { slice().join = { ...join, name, error: friendly('consent required') }; render(); return; }
    const ok = guard();
    const pending = { ...join, name, status: 'busy', error: '' };
    slice().join = pending;
    render();
    const args = { p_code: join.code, p_display_name: name, p_consent: true };
    let { data, error } = await supabase.rpc('join_cohort_weekly', args);
    if (ok() && error?.code === 'PGRST202') {
      ({ data, error } = await supabase.rpc('join_cohort', args));
    }
    if (!ok()) return;
    // The join counts even if another invitation is on screen by now.
    if (!error) { deps.track?.('cohort-joined', { exam: join.preview?.exam }); void loadMine(); }
    if (slice().join !== pending) return;
    slice().join = error ? { ...slice().join, status: 'ready', error: friendly(error) } : { ...slice().join, status: 'done', result: data };
    render();
  }

  async function loadTrainer() {
    const supabase = client();
    const trainer = slice().trainer;
    if (!state.user || !supabase || trainer.status === 'loading') return;
    const ok = guard();
    trainer.status = 'loading';
    const { data, error } = await supabase.from('cohorts').select('id,name,exam,join_code,created_at').is('archived_at', null).order('created_at', { ascending: false });
    if (!ok()) return;
    const next = slice().trainer;
    next.status = error ? 'error' : 'ready';
    next.error = error ? friendly(error) : '';
    next.list = data || [];
    if (!next.list.some((c) => c.id === next.selected)) next.selected = next.list[0]?.id || '';
    render();
    if (next.selected) void loadStats();
  }

  async function loadStats() {
    const supabase = client();
    const trainer = slice().trainer;
    if (!state.user || !supabase || !trainer.selected) return;
    const ok = guard();
    const id = trainer.selected;
    // Each load or save takes a number; a reply for an older number is dropped, so a refresh that
    // started before a save cannot overwrite it.
    const load = ++trainer.loadId;
    const current = () => ok() && slice().trainer.selected === id && slice().trainer.loadId === load;
    trainer.statsStatus = 'loading';
    trainer.panel = null;
    trainer.snapshot = null;
    trainer.since = null;
    trainer.sinceError = false;
    trainer.snapStatus = 'idle';
    render();
    const [{ data, error }, recent, snap] = await Promise.all([
      supabase.rpc('cohort_domain_stats', { p_cohort_id: id, p_days: 14 }),
      supabase.rpc('cohort_weekly', { p_cohort_id: id }),
      supabase.from('cohort_snapshots').select('id,taken_at,threshold,min_attempts,domains').eq('cohort_id', id).order('taken_at', { ascending: false }).limit(1)
    ]);
    if (!current()) return;
    const next = slice().trainer;
    next.week = recent?.error ? null : recent?.data ?? null;
    next.stats = error ? null : data || [];
    next.statsStatus = error ? 'error' : 'ready';
    next.error = error ? friendly(error) : '';
    // Without migration 015 the snapshot table is missing: hide snapshots, keep the tracker.
    next.snapStatus = snap.error ? 'off' : 'ready';
    next.snapshot = snap.error ? null : snap.data?.[0] || null;
    render();
    if (next.snapshot) await loadSince(next.snapshot, current);
  }

  /** Group figures from answers after the snapshot, worked out in the database (cohort_snapshot_since). */
  async function loadSince(snapshot, current) {
    const supabase = client();
    const { data, error } = await supabase.rpc('cohort_snapshot_since', { p_snapshot_id: snapshot.id });
    if (!current()) return;
    slice().trainer.since = error ? null : data || [];
    slice().trainer.sinceError = Boolean(error);
    render();
  }

  async function saveSnapshot() {
    const supabase = client();
    const trainer = slice().trainer;
    if (!state.user || !supabase || !trainer.selected || trainer.snapStatus !== 'ready') return;
    const ok = guard();
    const id = trainer.selected;
    const load = ++trainer.loadId;
    const current = () => ok() && slice().trainer.selected === id && slice().trainer.loadId === load;
    const previous = trainer.snapshot;
    trainer.snapStatus = 'saving';
    trainer.sinceError = false;
    render();
    const { data: saved, error } = await supabase.rpc('save_cohort_snapshot', { p_cohort_id: id, p_threshold: trainer.threshold });
    if (!current()) return;
    const next = slice().trainer;
    next.snapStatus = 'ready';
    if (error || !saved) {
      next.error = friendly(error);
      // Taking a number above dropped any comparison still loading for the previous snapshot: load it again.
      if (previous && !next.since) { render(); await loadSince(previous, current); return; }
      render();
      return;
    }
    next.error = '';
    next.snapshot = saved;
    next.since = null;
    next.sinceError = false;
    deps.track?.('cohort-snapshot', { exam: next.list.find((c) => c.id === id)?.exam });
    render();
    await loadSince(saved, current);
  }

  async function createCohort(fields) {
    const supabase = client();
    if (!state.user || !supabase) return;
    const name = String(fields.get('name') || '').trim();
    const exam = examById(String(fields.get('exam') || ''))?.id;
    if (!name || name.length > 80 || !exam) { slice().trainer.error = 'Enter a cohort name and pick an exam.'; render(); return; }
    const ok = guard();
    const { data, error } = await supabase.from('cohorts').insert({ owner_id: state.user.id, name, exam }).select('id').single();
    if (!ok()) return;
    if (error) { slice().trainer.error = friendly(error); render(); return; }
    slice().trainer.error = '';
    slice().trainer.selected = data?.id || '';
    slice().trainer.status = 'idle';
    slice().trainer.stats = null;
    deps.track?.('cohort-created', { exam });
    void loadTrainer();
  }

  async function archive(id) {
    const supabase = client();
    if (!state.user || !supabase) return;
    const ok = guard();
    const { error } = await supabase.from('cohorts').update({ archived_at: new Date().toISOString() }).eq('id', id);
    if (!ok()) return;
    if (error) { slice().trainer.error = friendly(error); render(); return; }
    slice().trainer.status = 'idle';
    slice().trainer.stats = null;
    void loadTrainer();
  }

  function act(name, el, loc) {
    const trainer = slice().trainer;
    if (name === 'cohort-select') {
      trainer.selected = el.value || el.dataset.id || '';
      trainer.stats = null;
      void loadStats();
    } else if (name === 'cohort-threshold') {
      const value = Number(el.dataset.value);
      if (THRESHOLDS.includes(value)) { trainer.threshold = value; trainer.panel = null; render(); }
    } else if (name === 'cohort-panel') {
      trainer.panel = Number(el.dataset.domain);
      render();
    } else if (name === 'cohort-snapshot') {
      void saveSnapshot();
    } else if (name === 'cohort-since-retry') {
      const snapshot = trainer.snapshot;
      if (snapshot && trainer.snapStatus === 'ready') {
        const ok = guard();
        const id = trainer.selected;
        const load = ++trainer.loadId;
        const current = () => ok() && slice().trainer.selected === id && slice().trainer.loadId === load && slice().trainer.snapshot === snapshot;
        trainer.sinceError = false;
        render();
        void loadSince(snapshot, current);
      }
    } else if (name === 'cohort-refresh') {
      void loadStats();
    } else if (name === 'cohort-archive') {
      void archive(trainer.selected);
    } else if (name === 'cohort-copy') {
      const cohort = trainer.list.find((c) => c.id === trainer.selected);
      if (!cohort) return;
      const link = joinLink(cohort.join_code, loc);
      Promise.resolve(navigator.clipboard?.writeText(link)).then(() => { trainer.copied = cohort.id; render(); }).catch(() => {});
    } else if (name === 'cohort-leave') {
      void leave(el.dataset.id);
    }
  }

  function submit(name, fields) {
    if (name === 'cohort-create') return createCohort(fields);
    if (name === 'cohort-join') return submitJoin(fields);
    return undefined;
  }

  return { loadMine, ensureJoin, loadTrainer, act, submit };
}

// ---- views -------------------------------------------------------------------------------------

function gate(model, what) {
  if (!model.authEnabled) return `<section class="auth cohort-auth"><h1>${esc(what)}</h1><p class="lede">Accounts are not switched on here yet.</p></section>`;
  if (!model.user) {
    return `<section class="auth cohort-auth"><h1>${esc(what)}</h1><p class="lede">Sign in first. Your answers are only stored for signed-in accounts, so a cohort cannot see guest practice.</p>
      <div class="actions"><a class="btn primary" href="#/account"${model.joinCode ? ' data-act="cohort-signin"' : ''}>Sign in or create an account</a></div>
      <p class="fineprint">${model.joinCode ? 'Sign in here to return to this invitation and review consent.' : 'After signing in, open this link again.'}</p></section>`;
  }
  return '';
}

export function viewJoin(model) {
  const blocked = gate(model, 'Join your trainer’s cohort');
  if (blocked) return blocked;
  const join = model.cohort.join;
  if (!model.joinCode) return `<section class="auth cohort-auth"><h1>Join your trainer’s cohort</h1><p class="lede">Open the join link your trainer gave you.</p></section>`;
  if (join.status === 'loading' || join.status === 'idle') return `<section class="auth cohort-auth"><h1>Join your trainer’s cohort</h1><p class="lede">Checking the code…</p></section>`;
  if (join.status === 'error') return `<section class="auth cohort-auth"><h1>Join your trainer’s cohort</h1><p class="toast">${esc(join.error)}</p></section>`;
  const exam = examById(join.preview.exam);
  if (join.status === 'done') {
    return `<section class="auth cohort-auth"><h1>You joined ${esc(join.preview.name)}.</h1>
      <p class="lede">${join.result === 'already' ? 'You were already a member. ' : ''}Keep practising ${esc(exam?.name || join.preview.exam)}. You can leave any time from Account.</p>
      <div class="actions"><a class="btn primary" href="?exam=${encodeURIComponent(join.preview.exam)}#/practice">Back to practice</a> <a class="btn ghost" href="#/account">Account</a></div></section>`;
  }
  const busy = join.status === 'busy' ? 'disabled' : '';
  return `<section class="auth cohort-auth">
    <h1>Join ${esc(join.preview.name)}</h1>
    <p class="lede">Exam: ${esc(exam?.name || join.preview.exam)}.</p>
    ${join.error ? `<p class="toast">${esc(join.error)}</p>` : ''}
    <form class="stack auth-box" data-act="cohort-join">
      <label class="field">Display name (your trainer sees this)
        <input type="text" name="name" required minlength="1" maxlength="40" autocomplete="nickname" value="${esc(join.name || '')}" ${busy}/>
      </label>
      <label class="check"><input type="checkbox" name="consent" required ${busy}/> ${esc(CONSENT_LINE)}</label>
      <button class="btn primary" type="submit" ${busy}>${join.status === 'busy' ? 'Joining…' : 'Join cohort'}</button>
    </form>
  </section>`;
}

export function cohortsPanel(model) {
  if (!model.user) return '';
  const mine = model.cohort?.mine || freshCohortState().mine;
  const trainerLink = '<p class="fineprint">Training a group? <a href="#/trainer">Open the trainer tracker</a>.</p>';
  if (!mine.rows.length && !mine.error) return `<div class="panel">${trainerLink}</div>`;
  return `<div class="panel">
    <h2>Your cohorts</h2>
    ${trainerLink}
    ${mine.error ? `<p class="toast">${esc(mine.error)}</p>` : ''}
    <ul class="stack">${mine.rows.map((c) => `<li>${esc(c.name)} · ${esc(examById(c.exam)?.name || c.exam)}
      <button class="btn small ghost" type="button" data-act="cohort-leave" data-id="${esc(c.cohort_id)}" aria-label="Leave ${esc(c.name)}">Leave</button></li>`).join('')}</ul>
    <p class="fineprint">While you are a member, your trainer sees your display name and your accuracy per domain for that exam. Not your email or individual answers.</p>
  </div>`;
}

function heat(cell, threshold) {
  if (cell.pct == null) return `<td class="heat heat-none" title="Fewer than ${MIN_ATTEMPTS} attempts">—</td>`;
  const word = { red: 'below threshold', amber: 'close to threshold', green: 'on track' }[cell.level];
  return `<td class="heat heat-${cell.level}" title="${cell.correct} of ${cell.attempts} correct">${cell.pct}%<span class="sr-only"> ${word}</span></td>`;
}

export function viewTrainer(model) {
  const blocked = gate(model, 'Trainer tracker');
  if (blocked) return blocked;
  const t = model.cohort.trainer;
  const cohort = t.list.find((c) => c.id === t.selected);
  const create = `<form class="stack auth-box" data-act="cohort-create">
      <label class="field">Cohort name<input type="text" name="name" required maxlength="80" placeholder="e.g. March CISM batch"/></label>
      <label class="field">Exam<select name="exam">${EXAMS.map((e) => `<option value="${esc(e.id)}">${esc(e.name)}</option>`).join('')}</select></label>
      <button class="btn primary" type="submit">Create cohort</button>
    </form>`;
  let body = '';
  if (t.status === 'loading' || t.status === 'idle') body = '<p class="lede">Loading your cohorts…</p>';
  else if (cohort) body = trackerBody(model, t, cohort);
  else if (t.status !== 'error') body = '<p class="lede">No cohort yet. Create one and share its join link.</p>';
  return `<section>
    <p class="meta">Trainer</p>
    <h1>${cohort ? esc(cohort.exam.toUpperCase() + ' · ' + cohort.name) : 'Where does your batch need focus?'}</h1>
    ${t.error ? `<p class="toast">${esc(t.error)}</p>` : ''}
    ${t.list.length ? `<label class="field">Cohort<select data-act="cohort-select">${t.list.map((c) => `<option value="${esc(c.id)}"${c.id === t.selected ? ' selected' : ''}>${esc(c.name)} (${esc(examById(c.exam)?.name || c.exam)})</option>`).join('')}</select></label>` : ''}
    ${body}
    <details class="panel"><summary>Create a cohort</summary>${create}</details>
    <p class="fineprint">You see each student’s display name and domain accuracy for the last 14 days. Emails and individual answers stay private. They can leave at any time.</p>
  </section>`;
}

function trackerBody(model, t, cohort) {
  const exam = examById(cohort.exam);
  const link = model.joinLink;
  const head = `<div class="panel">
      <p>Join link: <code class="invite-url">${esc(link)}</code>
      <button class="btn small" type="button" data-act="cohort-copy">${t.copied === cohort.id ? 'Copied' : 'Copy link'}</button></p>
      <button class="btn small ghost" type="button" data-act="cohort-refresh">Refresh</button>
      <button class="btn small ghost danger" type="button" data-act="cohort-archive">Archive cohort</button>
    </div>`;
  if (!exam) return `${head}<p class="toast">This cohort’s exam is not available.</p>`;
  if (t.statsStatus === 'loading' || !t.stats) return `${head}<p class="lede">${t.statsStatus === 'error' ? 'Could not load the results.' : 'Loading results…'}</p>`;
  const tracker = cohortTracker(t.stats, exam.domains, { threshold: t.threshold, minAttempts: MIN_ATTEMPTS });
  if (!tracker.total) return `${head}<p class="lede">No students have joined yet. Share the link above.</p>`;
  const names = new Map(exam.domains.map((d) => [d.id, d.name]));
  const f = tracker.focus;
  const banner = f
    ? `<div class="panel focus-banner" role="status"><strong>${f.below} of ${f.total} students need attention on ${esc(names.get(f.domain))}</strong>
        <p>Cohort average there is ${f.avg}% among ${tracker.domains.find(d => d.domain === f.domain).counted} qualifying students.</p></div>`
    : !tracker.domains.some(d => d.counted)
      ? `<div class="panel focus-banner" role="status"><strong>Waiting for practice results</strong>
        <p>Ask students to answer at least ${MIN_ATTEMPTS} questions in one domain within 14 days.</p></div>`
      : `<div class="panel focus-banner focus-ok" role="status"><strong>No domain needs extra focus right now</strong>
        <p>Nobody with at least ${MIN_ATTEMPTS} attempts is below ${t.threshold}% in any domain.</p></div>`;
  const switcher = `<div class="cohort-thresholds" role="group" aria-label="Threshold">${THRESHOLDS.map((v) =>
    `<button class="btn small ${v === t.threshold ? 'primary' : 'ghost'}" type="button" data-act="cohort-threshold" data-value="${v}" aria-pressed="${v === t.threshold}">${v}%</button>`).join('')}</div>`;
  const selected = t.panel ?? f?.domain ?? exam.domains[0].id;
  const header = exam.domains.map((d, i) => `<th scope="col"><button class="btn small ghost" type="button" data-act="cohort-panel" data-domain="${d.id}" aria-pressed="${selected === d.id}">${esc(d.short)}<br/>${tracker.domains[i].counted ? `${tracker.domains[i].below} need help` : 'Not enough data'}</button></th>`).join('');
  const rows = tracker.students.map((s) => `<tr><th scope="row">${esc(s.name)}</th>${s.cells.map((c) => heat(c, t.threshold)).join('')}</tr>`).join('');
  const avg = `<tr><th scope="row">Cohort average</th>${tracker.domains.map((d) => `<td class="heat heat-avg">${d.avg == null ? '—' : `${d.avg}%`}</td>`).join('')}</tr>`;
  const d = tracker.domains.find((x) => x.domain === selected);
  const panel = `<aside class="panel" aria-label="${esc(names.get(selected))}"><h2>${esc(names.get(selected))}</h2>
    ${!d.counted ? '<p>Not enough data to assess this domain.</p>' : d.weakest.length ? `<ol>${d.weakest.map((w) => `<li>${esc(w.name)} · ${w.pct}%</li>`).join('')}</ol>` : `<p>Nobody is below ${t.threshold}% here.</p>`}
    <p class="fineprint">${d.counted} of ${tracker.total} students have at least ${MIN_ATTEMPTS} attempts here.</p></aside>`;
  return `<p>${tracker.total} participants · last 14 days · needs attention = below ${t.threshold}% in a domain</p>
    ${head}${switcher}${banner}${weeklyPanel(t, exam, tracker.total)}${snapshotPanel(t, exam, names)}
    <div class="tracker-results">
    <div class="table-wrap"><table class="cohort-heat"><caption>Accuracy per domain, last 14 days. “—” means fewer than ${MIN_ATTEMPTS} attempts.</caption>
      <thead><tr><th scope="col">Student</th>${header}</tr></thead><tbody>${rows}${avg}</tbody></table></div>
    ${panel}</div>`;
}

const REVIEW_DROP = 5;

function intervention(exam, domain) {
  const cue = exam.id === 'cism' ? {
    1: 'Ask pairs to separate a board decision from a management task. Who owns the decision and why?',
    2: 'Give pairs a risk scenario. Have them name the risk owner and justify a response before choosing a control.',
    3: 'Ask teams to connect a control to a business objective and choose a measure of its effectiveness.',
    4: 'Walk through an incident. Pause before containment and ask what to protect first and whom to notify.'
  }[domain.id] : '';
  return `<p><strong>Review ${esc(domain.name)}</strong> · ${cue || 'Have students answer independently, then explain which detail rules out the strongest alternative.'}
    Try five fresh questions afterwards.
    <a href="?exam=${esc(exam.id)}&amp;domain=${domain.id}#/practice">Open domain practice</a></p>`;
}

function weeklyPanel(t, exam, total) {
  const week = weeklyProgress(t.week, exam.domains);
  if (total < MIN_GROUP) return '';
  if (!week || week.total > total) return '<p class="fineprint">Weekly participation unavailable. The 14-day tracker is still available. Weekly reporting requires at least three members to accept weekly sharing via the join link.</p>';
  const changed = week.domains.filter(g => g.joined || g.lost);
  const declines = week.domains.filter(g => g.change <= -REVIEW_DROP).sort((a,b) => a.change - b.change);
  const rows = week.domains.map((g,i) => g.paired < MIN_GROUP
    ? `<tr><th scope="row">${esc(exam.domains[i].name)}</th><td colspan="4">Insufficient shared results</td></tr>`
    : `<tr>
    <th scope="row">${esc(exam.domains[i].name)}</th>
    <td>${g.before} → ${g.after}${g.joined || g.lost ? `<br><span class="fineprint">${g.joined} newly qualified · ${g.lost} no longer qualified</span>` : ''}</td>
    <td>${g.paired}</td>
    <td>${g.change == null ? '—' : `${g.from}% → ${g.to}%`}</td>
    <td>${g.change == null ? '—' : `${g.change > 0 ? '+' : ''}${g.change} pts`}</td></tr>`).join('');
  return `<div class="panel weekly-progress">
    <h2>Weekly participation</h2>
    <p>Weekly sharing includes ${week.total} of ${total} students. ${week.active == null ? '' : `<strong>${week.active} of ${week.total}</strong> answered questions in the last 7 days.`}</p>
    ${week.paused ? `<p>Active in the previous week with no answers in the last 7 days: <strong>${week.paused}</strong>. Offer the group a short practice set.</p>` : ''}
    ${changed.length ? '<p class="participation-note"><strong>Who qualified changed.</strong> Group averages can shift when different students qualify. Compare the same students below.</p>' : ''}
    <div class="table-wrap" tabindex="0" role="region" aria-label="Weekly domain comparison">
      <table class="cohort-compare"><caption>Previous 7 days → last 7 days. Accuracy compares only current students with at least ${MIN_ATTEMPTS} answers in that domain each week. Domain figures are hidden when fewer than ${MIN_GROUP} students qualify in both weeks.</caption>
      <thead><tr><th scope="col">Domain</th><th scope="col">Qualified</th><th scope="col">Both weeks</th><th scope="col">Same students’ accuracy</th><th scope="col">Change</th></tr></thead>
      <tbody>${rows}</tbody></table>
    </div>
    ${declines.length ? `<h3>Where to reteach</h3><p>Review drops of ${REVIEW_DROP} points or more. This is a teaching prompt, not a significance test.</p>${declines.map(g => intervention(exam,exam.domains.find(d => d.id === g.domain))).join('')}` : ''}
    <p class="fineprint">These windows move with each refresh. Changes in practice scores alone cannot establish what caused them.</p>
  </div>`;
}

function shortDate(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** Save a snapshot (e.g. at the end of week one), then compare it with the answers given since. */
function snapshotPanel(t, exam, names) {
  if (t.snapStatus === 'off' || t.snapStatus === 'idle') return '';
  const saving = t.snapStatus === 'saving';
  const button = `<button class="btn small" type="button" data-act="cohort-snapshot" ${saving ? 'disabled' : ''}>${saving ? 'Saving…' : t.snapshot ? 'Save a new snapshot' : 'Save a snapshot'}</button>`;
  const intro = `<p class="fineprint">A snapshot keeps group figures per domain for the last 14 days, without student names, so you can compare before and after. For a two-week pilot, save one at the end of week one. Domains with fewer than ${MIN_GROUP} students with enough answers show no figures, so no single student’s score can be read from them.</p>`;
  if (!t.snapshot) return `<div class="panel cohort-snapshot"><h2>Before and after</h2>${intro}${button}</div>`;
  const snap = t.snapshot;
  const threshold = THRESHOLDS.includes(Number(snap.threshold)) ? Number(snap.threshold) : DEFAULT_THRESHOLD;
  const minAttempts = Number.isInteger(Number(snap.min_attempts)) && Number(snap.min_attempts) > 0 ? Number(snap.min_attempts) : MIN_ATTEMPTS;
  const fmt = (side) => side.avg == null
    ? `— <span class="fineprint">(${side.counted} with enough answers)</span>`
    : `${side.avg}% <span class="fineprint">(${side.below} of ${side.counted} below)</span>`;
  let table = '<p class="lede">Loading answers since the snapshot…</p>';
  if (t.sinceError) table = '<p class="toast">Could not load the answers since the snapshot. <button class="btn small ghost" type="button" data-act="cohort-since-retry">Retry</button></p>';
  else if (t.since) {
    const comparison = compareSnapshot(snap, { domains: t.since }, exam.domains);
    const rows = comparison.map((r) => `<tr><th scope="row">${esc(names.get(r.domain))}</th>
      <td>${fmt(r.before)}</td><td>${fmt(r.after)}</td>
      <td>${r.change == null ? '—' : `${r.change > 0 ? '+' : ''}${r.change} pts`}</td></tr>`).join('');
    const shifted = comparison.filter(r => r.before.counted !== r.after.counted).map(r => esc(names.get(r.domain)));
    const declines = comparison.filter(r => r.change <= -REVIEW_DROP);
    table = `<p class="participation-note">${shifted.length ? `<strong>Participation changed in ${shifted.join(', ')}.</strong> ` : ''}Snapshots compare groups. Even equal counts can include different students. Check weekly participation before interpreting a change.</p>
      <div class="table-wrap"><table class="cohort-compare"><caption>Group average per domain, and students below ${threshold}% among those with at least ${minAttempts} answers. The snapshot covers the 14 days before it; “since then” counts only answers given after it, within the last 14 days.</caption>
      <thead><tr><th scope="col">Domain</th><th scope="col">Snapshot ${esc(shortDate(snap.taken_at))}</th><th scope="col">Since then</th><th scope="col">Change</th></tr></thead>
      <tbody>${rows}</tbody></table></div>
      ${declines.length ? `<details><summary>Review group drops of ${REVIEW_DROP}+ points (${declines.length})</summary><p>First check who qualified and how much practice each period covers.</p>${declines.map(r => intervention(exam,exam.domains.find(d => d.id === r.domain))).join('')}</details>` : ''}`;
  }
  return `<div class="panel cohort-snapshot"><h2>Before and after</h2>${table}${intro}${button}</div>`;
}
