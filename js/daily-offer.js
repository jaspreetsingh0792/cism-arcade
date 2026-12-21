import { dayKey } from './format.js';

const WEEK = 7 * 86400000;

export function offerEligible({ user, session, dailyEmail }, until, now = Date.now()) {
  if (!user || session?.meta?.owner !== user.id || !Array.isArray(dailyEmail) || dailyEmail.length) return false;
  return now >= until && ['practice', 'daily', 'drill'].includes(session.mode) &&
    session.phase === 'feedback' && session.log.length > 0 &&
    session.log.length === Math.min(10, session.questions.length);
}

// Local to this account and device. No account identifiers enter analytics.
export function createDailyOffer(state, storage, account, track, render) {
  const key = () => state.memoryKey + '.daily-offer';
  let offer;
  let observer;

  function status() {
    const session = state.session;
    if (!session || session.phase !== 'feedback' || !state.user) return '';
    if (offer?.id === session.id && offer.owner === state.user.id && offer.index === session.index && ['busy','saved'].includes(offer.status)) return offer.status;
    let until;
    try { until = Number(storage.getItem(key())); } catch { return ''; }
    if (!offerEligible(state, until)) return '';
    if (offer?.id !== session.id || offer.owner !== state.user.id) {
      offer = { id: session.id, index: session.index, owner: state.user.id, exam: session.meta.exam, status: 'ready' };
    }
    return offer.status;
  }

  function observe(element) {
    observer?.disconnect();
    const current = offer;
    if (!element || !current || current.seen || !globalThis.IntersectionObserver) return;
    observer = new IntersectionObserver(entries => {
      if (!element.isConnected || current.seen || !entries.some(e => e.isIntersecting)) return;
      current.seen = true;
      track('daily-offer-view', { exam: current.exam });
      observer.disconnect();
    });
    observer.observe(element);
  }

  async function act(action) {
    if (!['ready','error'].includes(status())) return;
    const current = offer;
    const exam = current.exam;
    if (action === 'daily-later') {
      current.status = '';
      try { storage.setItem(key(), String(Date.now() + WEEK)); } catch {}
      track('daily-offer-dismiss', { exam });
      render();
      return;
    }
    if (action !== 'daily-enroll') return;
    current.status = 'busy';
    const saved = await account.setDailyEmail(true);
    if (saved == null) return; // account changed
    current.status = saved ? 'saved' : 'error';
    if (saved) {
      try { storage.setItem(key() + '.' + exam, dayKey(new Date())); } catch {}
    }
    track(saved ? 'daily-offer-enroll' : 'daily-offer-error', { exam });
    render();
  }

  function answered(exam) {
    if (!state.user) return;
    const marker = key() + '.' + exam;
    try {
      const joined = storage.getItem(marker);
      if (joined && joined < dayKey(new Date())) {
        storage.removeItem(marker);
        track('daily-offer-return', { exam });
      }
    } catch {}
  }

  return { status, observe, act, answered };
}

// Both analytics sinks are best effort. Only a fixed event name reaches the counter.
export function countDailyOffer(client, name) {
  if (!client || !/^daily-offer-(view|dismiss|enroll|error|return)$/.test(name)) return;
  void Promise.resolve().then(() => client.rpc('count_daily_offer', {
    p_event: name.slice('daily-offer-'.length)
  })).catch(() => {});
}
