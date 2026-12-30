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

  /* ---------------------------------------------------------- the library's rules
     Streaks, passes, fines, darkness and weekly promises all come from
     walking the calendar one day at a time. Nothing here is a stored score,
     so every device agrees and a corrected page count corrects the lot.

     A streak grows by one for each day with reading. A missed day costs
     seven, never the whole streak. A Rest Day pass or a holiday covers a
     missed day completely. Every 7th day earns a pass.

     Missing days in a row also dims the city, and brings a fine in pages.
     Reading pays the fine, and those pages count like any others.

       state.rest   days covered by passes
       state.off    days of holiday, announced beforehand
       state.law    { from, since, mode }: `from` is when sliding streaks
                    began for this reader (before it, a gap ended a streak);
                    `since` is when the current strictness was chosen, so a
                    new rule never punishes an old gap
       state.promise { on, weeks: { monday: { days, made } } }             */
  var CARDS = [
    { id: "spark", days: 3 }, { id: "lamplighter", days: 7 }, { id: "regular", days: 14 },
    { id: "bookbinder", days: 21 }, { id: "owl", days: 30 }, { id: "scholar", days: 45 },
    { id: "navigator", days: 60 }, { id: "storyteller", days: 75 }, { id: "keeper", days: 90 },
    { id: "stargazer", days: 105 }, { id: "golden", days: 120 }, { id: "welcome", days: 0 }
  ];
  var AWAY = 7, SLIP = 7, WORTH_SAVING = 3, MAX_OFF = 14, MODES = ["auto", "gentle", "firm", "strict"];

  function fineFor(mode, missed) {
    if (mode === "firm") return missed < 2 ? 0 : Math.min(30, 10 + 5 * (missed - 2));
    if (mode === "strict") return Math.min(50, 10 * missed);
    return 0;
  }
  function mondayOf(key) { return shift(key, -((dateOf(key).getDay() + 6) % 7)); }
  function setOf(list) { var o = {}; (list || []).forEach(function (k) { o[k] = true; }); return o; }

  function walk(state, extra) {
    var days = state.history.days, now = today(), law = state.law, weeks = state.promise.weeks;
    var rest = setOf(state.rest.concat(extra || [])), off = setOf(state.off);
    var r = { current: 0, best: 0, today: !!days[now], passes: 0, earned: {}, owed: 0, peak: 0, dark: 0, missed: [], before: 0,
              stamps: 0, week: null, last: null, mode: law.mode, saved: null, holiday: !!off[now] && !days[now] };
    var roomy = state.cards.some(function (c) { return c.id === "navigator"; });

    var starts = Object.keys(days).concat(Object.keys(weeks).map(function (k) { return weeks[k].made; })).filter(function (k) { return k <= now; }).sort();
    var first = starts[0] || now;
    if (span(first, now) > 1500) first = shift(now, -1500);

    var gap = 0, fined = 0, peakDark = 0, started = false, w = null;
    function mode() { return law.mode === "auto" ? (r.best >= 7 ? "firm" : "gentle") : law.mode; }
    function room() { return roomy || r.best >= 60 ? 3 : 2; }
    function win(id, k) { if (r.earned[id]) r.earned[id].times++; else r.earned[id] = { day: k, times: 1 }; }
    function pass() { if (r.passes < room()) { r.passes++; return true; } return false; }
    function open(key) {
      if (w && w.promise && w.promise.days && !w.result) w.result = "broken";
      r.last = w && w.key === shift(key, -7) ? w : null;
      w = { key: key, count: 0, promise: weeks[key] || null, staked: false, result: null, off: 0, bonus: false };
      for (var i = 0; i < 7; i++) if (off[shift(key, i)]) w.off++;
      w.need = w.promise ? Math.min(w.promise.days, 7 - w.off) : 0;
    }

    var d = dateOf(first), k = first;
    open(mondayOf(first));
    for (; k <= now; d.setDate(d.getDate() + 1), k = keyOf(d)) {
      if (d.getDay() === 1 && k !== w.key) open(k);
      if (w.promise && w.promise.days && w.promise.made === k && r.passes > 0) { r.passes--; w.staked = true; }

      if (days[k]) {
        if (gap >= AWAY) { win("welcome", k); pass(); }
        gap = 0; fined = 0; r.missed = []; started = true;
        r.current++; r.best = Math.max(r.best, r.current);
        CARDS.forEach(function (c) { if (c.days === r.current) win(c.id, k); });
        if (r.current % 7 === 0) pass();

        // reading pays the fine and brings the lights back in step with it
        var pages = 0; Object.keys(days[k]).forEach(function (id) { pages += days[k][id][0]; });
        r.owed = Math.max(0, r.owed - pages);
        r.dark = r.owed ? peakDark * r.owed / r.peak : Math.max(0, r.peak ? 0 : r.dark - .5);
        if (!r.owed) r.peak = 0;
        if (!r.dark) peakDark = 0;
        r.before = r.current;

        w.count++;
        if (w.promise && w.promise.days && !w.result && k >= w.promise.made && w.count >= w.need) {
          w.result = "kept";
          if (w.staked) pass();
          r.stamps += w.promise.days === 7 ? 2 : 1;
          if (w.promise.days >= 5) { if (pass()) w.bonus = true; else r.stamps++; }
        }
      } else if (off[k] || k === now || !started) { /* frozen: a holiday, or a day not over yet */ }
      else if (rest[k]) { r.passes = Math.max(0, r.passes - 1); }
      else {
        gap++; r.missed.push(k);
        r.current = k < law.from ? 0 : Math.max(0, r.current - SLIP);
        if (k >= law.since) {
          fined++;
          var m = mode(), add = fineFor(m, fined) - fineFor(m, fined - 1), cap = m === "strict" ? 50 : 30;
          if (add) { r.owed = Math.min(cap, r.owed + add); r.peak = Math.max(r.peak, r.owed); }
          if (fined >= 2) { r.dark = Math.max(r.dark, Math.min(m === "gentle" ? .5 : 1, (fined - 1) / 5)); peakDark = Math.max(peakDark, r.dark); }
        }
      }
    }
    r.week = w; r.mode = mode(); r.room = room();
    return r;
  }

  /* What the reader sees. If they have missed days and hold passes that are
     worth spending, the result shows the streak as today's reading will
     leave it, with `saved` saying which days the passes will cover. */
  function streaks(state) {
    var r = walk(state), n = Math.min(r.passes, r.missed.length);
    if (!n || r.before < WORTH_SAVING) return r;
    var cover = r.missed.slice(0, n), s = walk(state, cover);
    if (s.current <= r.current) return r;
    s.saved = { days: cover, run: s.current };
    s.passes = r.passes;
    return s;
  }

  /* Called just before reading is logged today. Returns the passes spent. */
  function useRest(state) {
    var s = streaks(state);
    if (s.today || !s.saved) return 0;
    state.rest = state.rest.concat(s.saved.days).sort();
    return s.saved.days.length;
  }

  function adoptRules(state) {
    var now = today(), law = state.law || {};
    state.law = {
      from: isKey(String(law.from)) && law.from <= now ? law.from : now,
      since: isKey(String(law.since)) && law.since <= now ? law.since : now,
      mode: MODES.indexOf(law.mode) > -1 ? law.mode : "auto"
    };
    var once = {};
    state.off = (Array.isArray(state.off) ? state.off : []).filter(function (k) {
      if (typeof k !== "string" || !isKey(k) || once[k] || k > shift(now, 60)) return false;
      once[k] = true; return true;
    }).sort();
    var p = state.promise || {}, weeks = {};
    Object.keys(p.weeks || {}).forEach(function (k) {
      var e = p.weeks[k];
      if (!isKey(k) || mondayOf(k) !== k || !e || !isKey(String(e.made)) || mondayOf(e.made) !== k || e.made > now) return;
      weeks[k] = { days: Math.min(7, Math.max(0, Math.round(Number(e.days)) || 0)), made: e.made };
    });
    state.promise = { on: !!p.on, weeks: weeks };
  }

  // one fixed order, so two devices holding the same cards agree they match
  function inOrder(cards) {
    function at(c) { return CARDS.map(function (x) { return x.id; }).indexOf(c.id); }
    cards.sort(function (a, b) { return at(a) - at(b); });
  }

  /* Cards are kept once earned, even if the streak or the history changes. */
  function award(state) {
    var earned = walk(state).earned, fresh = [];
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
    adoptRules(state);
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
    streaks: streaks, useRest: useRest, award: award, adoptCards: adoptCards, CARDS: CARDS, MAX_OFF: MAX_OFF, SLIP: SLIP, mondayOf: mondayOf, pace: pace
  };
})();
