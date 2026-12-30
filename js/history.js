/* ============================================================
   history.js: what was read on which day

   A book only knows its running totals, so this ledger keeps the dates:

     history.days["2026-12-26"][bookId] = [pages, chapters]
     history.undated[bookId]            = [pages, chapters]

   One rule holds everything together: for each book, the dated entries
   plus the undated remainder always add up to the book's own totals.
   settle() restores that after any change, so correcting a page count
   corrects the history too, and nothing is ever counted twice.
   ============================================================ */
(function () {
  "use strict";

  var DAY = 86400000;

  /* ---------------------------------------------------------- dates
     Days are local calendar days. Arithmetic goes through noon so that
     daylight-saving changes can never skip or repeat a date. */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function keyOf(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function dateOf(key) {
    var p = key.split("-");
    return new Date(+p[0], +p[1] - 1, +p[2], 12);
  }
  function today() { return keyOf(new Date()); }
  function shift(key, n) { var d = dateOf(key); d.setDate(d.getDate() + n); return keyOf(d); }
  function span(a, b) { return Math.round((dateOf(b) - dateOf(a)) / DAY); }
  function isKey(k) { return /^\d{4}-\d{2}-\d{2}$/.test(k) && keyOf(dateOf(k)) === k; }

  function count(book) { return book.chapters.filter(Boolean).length; }

  function recorded(h, id) {
    var sum = [0, 0], u = h.undated[id];
    if (u) { sum[0] += u[0]; sum[1] += u[1]; }
    Object.keys(h.days).forEach(function (k) {
      var e = h.days[k][id];
      if (e) { sum[0] += e[0]; sum[1] += e[1]; }
    });
    return sum;
  }

  function bump(h, key, id, i, n) {
    var bucket = key ? (h.days[key] = h.days[key] || {}) : h.undated;
    var e = bucket[id] = bucket[id] || [0, 0];
    e[i] += n;
    tidy(h, key, id);
  }

  function tidy(h, key, id) {
    var bucket = key ? h.days[key] : h.undated;
    if (!bucket) return;
    if (bucket[id] && !bucket[id][0] && !bucket[id][1]) delete bucket[id];
    if (key && !Object.keys(bucket).length) delete h.days[key];
  }

  /* Bring the ledger into line with the book. New reading lands on `key`
     (null means "date unknown"); removals come off that day first, then
     the most recent days, then the undated remainder. */
  function settle(state, book, key) {
    var h = state.history, have = recorded(h, book.id), want = [book.pagesRead, count(book)];
    [0, 1].forEach(function (i) {
      var diff = want[i] - have[i];
      if (diff > 0) { bump(h, key, book.id, i, diff); return; }
      if (!diff) return;
      var left = -diff;
      var order = Object.keys(h.days).sort().reverse();
      if (key) order = [key].concat(order.filter(function (k) { return k !== key; }));
      order.concat([null]).forEach(function (k) {
        var bucket = k ? h.days[k] : h.undated, e = bucket && bucket[book.id];
        if (!left || !e) return;
        var cut = Math.min(left, e[i]);
        e[i] -= cut; left -= cut;
        tidy(h, k, book.id);
      });
    });
  }

  function forget(state, id) {
    var h = state.history;
    delete h.undated[id];
    Object.keys(h.days).forEach(function (k) { delete h.days[k][id]; tidy(h, k, id); });
  }

  /* Move undated reading on to a real day. */
  function assign(state, id, key, pages, chapters) {
    var h = state.history, u = h.undated[id];
    if (!u || !isKey(key) || key > today()) return [0, 0];
    var p = Math.min(u[0], Math.max(0, pages | 0)), c = Math.min(u[1], Math.max(0, chapters | 0));
    if (p) { bump(h, null, id, 0, -p); bump(h, key, id, 0, p); }
    if (c) { bump(h, null, id, 1, -c); bump(h, key, id, 1, c); }
    return [p, c];
  }

  /* ---------------------------------------------------------- loading
     Registers saved before this ledger existed never dated their pages,
     but every alumnus carries the moment they were admitted and the book
     that did it. That is one real chapter on one real day, so those are
     recovered. Pages stay undated: guessing would invent history. */
  function adopt(state) {
    var old = state.history, h = { days: {}, undated: {} }, ids = {};
    state.books.forEach(function (b) { ids[b.id] = b; });

    function copy(from, key) {
      Object.keys(from || {}).forEach(function (id) {
        var e = from[id];
        if (!ids[id] || !Array.isArray(e)) return;
        var p = Math.max(0, Math.round(Number(e[0])) || 0), c = Math.max(0, Math.round(Number(e[1])) || 0);
        if (p) bump(h, key, id, 0, p);
        if (c) bump(h, key, id, 1, c);
      });
    }

    if (old && old.days) {
      Object.keys(old.days).forEach(function (k) { if (isKey(k)) copy(old.days[k], k); });
      copy(old.undated, null);
    } else {
      var room = {};
      state.books.forEach(function (b) { room[b.id] = count(b); });
      state.log.forEach(function (e) {
        if (e.kind !== "alumni" || !e.book || !e.at) return;
        var b = state.books.filter(function (x) { return x.title === e.book && room[x.id] > 0; })[0];
        if (!b) return;
        room[b.id]--;
        bump(h, keyOf(new Date(e.at)), b.id, 1, 1);
      });
    }
    state.history = h;
    state.books.forEach(function (b) { settle(state, b, null); });
  }

  /* ---------------------------------------------------------- reading it back */
  function day(state, key) {
    var out = { key: key, pages: 0, chapters: 0, books: [] }, d = state.history.days[key] || {};
    Object.keys(d).forEach(function (id) {
      out.pages += d[id][0]; out.chapters += d[id][1];
      out.books.push({ id: +id, pages: d[id][0], chapters: d[id][1] });
    });
    out.books.sort(function (a, b) { return b.pages - a.pages || b.chapters - a.chapters; });
    return out;
  }

  function range(state, from, to) {
    var out = { pages: 0, chapters: 0, days: 0, best: null, bestChapters: null, books: {} };
    Object.keys(state.history.days).sort().forEach(function (k) {
      if (k < from || k > to) return;
      var d = day(state, k);
      out.pages += d.pages; out.chapters += d.chapters; out.days++;
      if (d.pages && (!out.best || d.pages > out.best.pages)) out.best = d;
      if (d.chapters && (!out.bestChapters || d.chapters > out.bestChapters.chapters)) out.bestChapters = d;
      d.books.forEach(function (b) {
        var t = out.books[b.id] = out.books[b.id] || { id: b.id, pages: 0, chapters: 0 };
        t.pages += b.pages; t.chapters += b.chapters;
      });
    });
    return out;
  }

  function firstDay(state) { return Object.keys(state.history.days).sort()[0] || null; }

  function undated(state) {
    var out = { pages: 0, chapters: 0, books: [] };
    state.books.forEach(function (b) {
      var u = state.history.undated[b.id];
      if (!u) return;
      out.pages += u[0]; out.chapters += u[1];
      out.books.push({ id: b.id, title: b.title, pages: u[0], chapters: u[1] });
    });
    return out;
  }

  /* ---------------------------------------------------------- streaks and cards
     Everything about streaks comes from replaying the days in order, so it
     is the same on every device and corrects itself when history does.

     A streak counts days with reading. It stays alive through today and
     breaks once a whole day passes with nothing logged, unless a Rest Day
     pass covers it. Every 7th day of a streak earns a pass, two at most.
     state.rest lists the days that passes have covered. */
  var CARDS = [
    { id: "spark", days: 3 }, { id: "lamplighter", days: 7 }, { id: "regular", days: 14 },
    { id: "owl", days: 30 }, { id: "welcome", days: 0 }
  ];
  var AWAY = 7, MAX_PASSES = 2, WORTH_SAVING = 3;

  function replay(state) {
    var days = state.history.days, rest = {}, now = today();
    (state.rest || []).forEach(function (k) { if (!days[k]) rest[k] = true; });
    var run = 0, best = 0, passes = 0, prev = null, earned = {};
    function win(id, k) { if (earned[id]) earned[id].times++; else earned[id] = { day: k, times: 1 }; }

    Object.keys(days).concat(Object.keys(rest)).filter(function (k) { return k <= now; }).sort().forEach(function (k) {
      var gap = prev ? span(prev, k) : 0;
      prev = k;
      if (gap > 1) run = 0;
      if (rest[k]) { if (run) passes = Math.max(0, passes - 1); return; }
      if (gap > AWAY) { win("welcome", k); passes = Math.min(MAX_PASSES, passes + 1); }
      run++; best = Math.max(best, run);
      CARDS.forEach(function (c) { if (c.days === run) win(c.id, k); });
      if (run % 7 === 0) passes = Math.min(MAX_PASSES, passes + 1);
    });

    var missed = prev ? span(prev, now) - 1 : 0, saved = null;
    if (missed > 0) {
      if (run >= WORTH_SAVING && passes >= missed) saved = { run: run, missed: missed, from: shift(prev, 1) };
      run = 0;
    }
    return { current: run, best: best, today: !!days[now], passes: passes, saved: saved, earned: earned };
  }
  function streaks(state) { return replay(state); }

  /* Called just before reading is logged today: spend passes on the days
     that were missed, if that keeps a streak alive. Returns how many. */
  function useRest(state) {
    var s = replay(state);
    if (s.today || !s.saved) return 0;
    for (var i = 0; i < s.saved.missed; i++) state.rest.push(shift(s.saved.from, i));
    state.rest.sort();
    return s.saved.missed;
  }

  // one fixed order, so two devices holding the same cards agree they match
  function inOrder(cards) {
    function at(c) { return CARDS.map(function (x) { return x.id; }).indexOf(c.id); }
    cards.sort(function (a, b) { return at(a) - at(b); });
  }

  /* Cards are kept once earned, even if the streak or the history changes. */
  function award(state) {
    var earned = replay(state).earned, fresh = [];
    CARDS.forEach(function (c) {
      var e = earned[c.id];
      if (!e || state.cards.some(function (x) { return x.id === c.id; })) return;
      var top = day(state, e.day).books[0], book = top && state.books.filter(function (b) { return b.id === top.id; })[0];
      var card = { id: c.id, day: e.day, book: book ? book.title : "", open: false, used: false };
      state.cards.push(card); fresh.push(card);
    });
    inOrder(state.cards);
    return fresh;
  }

  function adoptCards(state) {
    var seen = {}, now = today();
    state.cards = (Array.isArray(state.cards) ? state.cards : []).filter(function (c) {
      if (!c || seen[c.id] || !isKey(String(c.day)) || !CARDS.some(function (x) { return x.id === c.id; })) return false;
      seen[c.id] = true; return true;
    }).map(function (c) { return { id: c.id, day: c.day, book: String(c.book || "").slice(0, 140), open: !!c.open, used: !!c.used }; });
    inOrder(state.cards);
    var once = {};
    state.rest = (Array.isArray(state.rest) ? state.rest : []).filter(function (k) {
      if (typeof k !== "string" || !isKey(k) || k > now || once[k] || state.history.days[k]) return false;
      once[k] = true; return true;
    }).sort();
  }

  /* Average over the last fortnight, or since the book was first logged
     if that is more recent. Rest days count, so the finish date is honest. */
  function pace(state, book) {
    var now = today(), from = shift(now, -13), first = null, pages = 0;
    Object.keys(state.history.days).sort().forEach(function (k) {
      var e = state.history.days[k][book.id];
      if (!e || !e[0] || k < from || k > now) return;
      first = first || k; pages += e[0];
    });
    if (!pages) return null;
    var started = Object.keys(state.history.days).some(function (k) {
      return k < from && state.history.days[k][book.id];
    });
    var length = span(started ? from : first, now) + 1;
    if (length < 3) return null;   // one good evening is not a pace
    var perDay = pages / length;
    var left = Math.max(0, book.totalPages - book.pagesRead);
    return { perDay: perDay, left: left, finish: left ? shift(now, Math.ceil(left / perDay)) : now };
  }

  window.OXHISTORY = {
    today: today, keyOf: keyOf, dateOf: dateOf, shift: shift, span: span, isKey: isKey,
    settle: settle, forget: forget, assign: assign, adopt: adopt,
    day: day, range: range, firstDay: firstDay, undated: undated,
    streaks: streaks, useRest: useRest, award: award, adoptCards: adoptCards, CARDS: CARDS, pace: pace
  };
})();
