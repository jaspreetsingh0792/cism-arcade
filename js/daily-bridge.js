/* Records a published daily-page answer into the same guest store the app uses.
   Loaded by /daily/day-N.html. Safe to include more than once. */
(function () {
  if (window.CISMDaily) return;
  function storeKey() {
    try {
      return localStorage.getItem('cism.practice.activeKey') || 'cism.practice.v1';
    } catch (e) {
      return 'cism.practice.v1';
    }
  }

  function empty() {
    return { version: 1, attempts: [], sessions: [], banks: [], srs: {}, migratedTo: null };
  }
  function load() {
    try {
      var raw = localStorage.getItem(storeKey());
      if (!raw) return empty();
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return empty();
      data.attempts = Array.isArray(data.attempts) ? data.attempts : [];
      data.sessions = Array.isArray(data.sessions) ? data.sessions : [];
      data.banks = Array.isArray(data.banks) ? data.banks : [];
      data.srs = data.srs && typeof data.srs === 'object' ? data.srs : {};
      data.version = 1;
      return data;
    } catch (e) {
      return empty();
    }
  }
  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  function pad(n) {
    n = String(n);
    while (n.length < 3) n = '0' + n;
    return n;
  }

  window.CISMDaily = {
    onAnswer: function (payload) {
      if (!payload) return;
      var questionId = payload.questionId;
      if (!questionId && payload.legacyId != null) questionId = 'd1-' + pad(payload.legacyId);
      if (!questionId) return;
      var store = load();
      var now = payload.at || new Date().toISOString();
      store.attempts.push({
        id: uid(),
        questionId: questionId,
        bank: payload.bank || 'public',
        choice: payload.choice,
        choiceText: payload.choiceText || null,
        correct: Boolean(payload.correct),
        timeMs: typeof payload.timeMs === 'number' ? payload.timeMs : null,
        at: now,
        mode: 'daily',
        domain: payload.domain || 1,
        topic: payload.topic || null,
        tags: payload.tags || (payload.topic ? [payload.topic] : []),
        changed: Boolean(payload.changed),
        skipped: false,
        sessionId: null,
        exam: payload.exam || 'cism'
      });
      var key = (payload.bank || 'public') + ':' + questionId;
      var card = store.srs[key] || { ease: 2.5, interval: 0, due: Date.now(), reps: 0, lapses: 0 };
      if (payload.correct) {
        card.interval = card.reps ? Math.max(1, card.interval * 2 || 1) : 1;
        card.reps = (card.reps || 0) + 1;
        card.due = Date.now() + card.interval * 86400000;
      } else {
        card.reps = 0;
        card.lapses = (card.lapses || 0) + 1;
        card.interval = 0;
        card.due = Date.now() + 10 * 60 * 1000;
      }
      card.updatedAt = now;
      store.srs[key] = card;
      try { localStorage.setItem(storeKey(), JSON.stringify(store)); } catch (e) {}
    }
  };
})();
