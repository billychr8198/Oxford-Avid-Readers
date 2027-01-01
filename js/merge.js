/* ============================================================
   merge.js: joining the registers of two devices

   Pure functions, no network. `base` is the last version both sides
   agreed on. For every detail, a side that changed it since then wins;
   if both changed it, the rule below keeps the most reading:
   the further page, every finished chapter, both sets of notes.
   With no base (a first sign-in) books are matched by title and author.
   ============================================================ */
(function () {
  "use strict";

  var OX = window.OX, H = window.OXHISTORY;

  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  function sorted(x) {
    if (Array.isArray(x)) return x.map(sorted);
    if (!x || typeof x !== "object") return x;
    var out = {};
    Object.keys(x).sort().forEach(function (k) { out[k] = sorted(x[k]); });
    return out;
  }

  /* What travels to the account. Theme, text size and the like belong to a
     device, and the draw queues can always be rebuilt from the seed. */
  function pack(state) {
    var s = clone(state);
    delete s.prefs; delete s.look; delete s.queues; delete s.v;
    return JSON.stringify(sorted(s));
  }

  /* A tab left open on last month's version saves books without their
     notebooks, because it has never heard of them. Leaving the gap visible
     here lets the merge tell "never knew" from "deleted". */
  function unpack(text) {
    var raw = JSON.parse(text), s = OX.adopt(JSON.parse(text)), blind = {};
    (raw.books || []).forEach(function (b) { if (b && !b.notes) blind[b.id] = 1; });
    s.books.forEach(function (b) { if (blind[b.id]) delete b.notes; });
    return s;
  }

  function same(a, b) { return JSON.stringify(sorted(a)) === JSON.stringify(sorted(b)); }

  function pick(b, m, t, both) {
    if (same(m, t) || (b !== undefined && same(m, b))) return t;
    if (b !== undefined && same(t, b)) return m;
    return both ? both(m, t) : t;
  }
  function more(m, t) { return Math.max(m, t); }
  function some(m, t) { return t || m; }

  function notes(m, t) {
    if (t.indexOf(m) > -1) return t;
    if (m.indexOf(t) > -1) return m;
    var joined = t + "\n\n" + m;
    return joined.length <= 4000 ? joined : (t.length >= m.length ? t : m);
  }

  /* Two devices wrote on the same page: keep the account's version and add
     the lines that only this device has, so neither loses a thought. */
  function lines(b, m, t) {
    var old = {}, have = {};
    (b || "").split("\n").forEach(function (l) { old[l] = 1; });
    t.split("\n").forEach(function (l) { have[l] = 1; });
    var extra = m.split("\n").filter(function (l) { return l.trim() && !old[l] && !have[l]; });
    var out = t + (extra.length ? (t ? "\n" : "") + extra.join("\n") : "");
    return out.length <= 20000 ? out : (t.length >= m.length ? t : m);
  }
  function mergeNotes(b, m, t) {
    var out = {}, none = { t: "", s: "", x: "", at: 0 }, keys = {};
    Object.keys(m).concat(Object.keys(t)).forEach(function (k) { keys[k] = 1; });
    Object.keys(keys).forEach(function (k) {
      var pb = b[k] || none, pm = m[k] || none, pt = t[k] || none, newer = function (x, y) { return !x ? y : !y ? x : pm.at > pt.at ? x : y; };
      var p = {
        t: pick(pb.t, pm.t, pt.t, newer), s: pick(pb.s, pm.s, pt.s, newer),
        x: pick(pb.x, pm.x, pt.x, function (x, y) { return lines(pb.x, x, y); }), at: Math.max(pm.at, pt.at)
      };
      if (p.t || p.s || p.x) out[k] = p;
    });
    return out;
  }

  function mergeBook(b, m, t) {
    b = b || {};
    var n = pick(b.totalChapters, m.totalChapters, t.totalChapters, more), chapters = [];
    for (var i = 0; i < n; i++) {
      chapters.push(pick(b.chapters ? !!b.chapters[i] : undefined, !!m.chapters[i], !!t.chapters[i], some));
    }
    var archived = pick(b.archived, m.archived, t.archived, some);
    return {
      id: t.id,
      title: pick(b.title, m.title, t.title),
      author: pick(b.author, m.author, t.author, some),
      totalPages: pick(b.totalPages, m.totalPages, t.totalPages),
      totalChapters: n,
      pagesRead: pick(b.pagesRead, m.pagesRead, t.pagesRead, more),
      chapters: chapters,
      review: pick(b.review, m.review, t.review, notes),
      notes: mergeNotes(b.notes || {}, m.notes || b.notes || {}, t.notes || b.notes || {}),
      rating: pick(b.rating, m.rating, t.rating, some),
      ribbon: pick(b.ribbon, m.ribbon, t.ribbon, some),
      cloth: pick(b.cloth, m.cloth, t.cloth, some),
      archived: archived,
      started: pick(b.started, m.started, t.started, function (x, y) { return !x ? y : !y ? x : x < y ? x : y; }),
      finished: archived ? pick(b.finished, m.finished, t.finished, some) || m.finished || t.finished : null
    };
  }

  /* First sign-in: the two registers have never met, so book number 3 here
     is not book number 3 there. */
  function relabel(mine, theirs) {
    var used = {}, map = {}, taken = {};
    function name(b) { return (b.title + "\u0000" + b.author).trim().toLowerCase(); }
    theirs.books.forEach(function (b) { taken[b.id] = true; });
    mine.books.forEach(function (b) {
      var twin = theirs.books.filter(function (t) { return !used[t.id] && name(t) === name(b); })[0];
      if (twin) { used[twin.id] = true; map[b.id] = twin.id; }
      else map[b.id] = taken[b.id] ? OX.newId({ books: mine.books.concat(theirs.books) }) : b.id;
    });
    mine.books.forEach(function (b) { b.id = map[b.id]; });
    function swap(day) {
      var out = {};
      Object.keys(day).forEach(function (id) { if (map[id]) out[map[id]] = day[id]; });
      return out;
    }
    Object.keys(mine.history.days).forEach(function (k) { mine.history.days[k] = swap(mine.history.days[k]); });
    mine.history.undated = swap(mine.history.undated);
  }

  function find(s, id) { return s && s.books.filter(function (b) { return b.id === id; })[0]; }

  function readingOf(s, id) {
    var out = {};
    if (!s) return out;
    Object.keys(s.history.days).forEach(function (k) { if (s.history.days[k][id]) out[k] = s.history.days[k][id]; });
    if (s.history.undated[id]) out[""] = s.history.undated[id];
    return out;
  }

  function merge(base, mine, theirs) {
    mine = clone(mine); theirs = clone(theirs); base = base ? clone(base) : null;
    if (!base) relabel(mine, theirs);

    var out = clone(theirs), latest = {};
    out.history = { days: {}, undated: {} };
    out.books = [];

    var ids = [];
    mine.books.forEach(function (b) { if (!find(theirs, b.id)) ids.push(b.id); });
    theirs.books.forEach(function (b) { ids.push(b.id); });

    ids.forEach(function (id) {
      var b = find(base, id), m = find(mine, id), t = find(theirs, id);
      var rb = readingOf(base, id), rm = readingOf(mine, id), rt = readingOf(theirs, id), book;
      if (m && t) book = mergeBook(b, m, t);
      else {
        // only one side has it: new there, or removed on the other side
        var only = m || t, r = m ? rm : rt;
        if (b && same(b, only) && same(rb, r)) return;
        book = clone(only);
        rm = rt = r; rb = {};
      }
      out.books.push(book);

      var keys = {};
      [rb, rm, rt].forEach(function (r) { Object.keys(r).forEach(function (k) { keys[k] = 1; }); });
      Object.keys(keys).forEach(function (k) {
        var e = [0, 1].map(function (i) {
          var v = function (r) { return r[k] ? r[k][i] : 0; };
          return pick(base ? v(rb) : undefined, v(rm), v(rt), more);
        });
        if (k && (!same(rm[k], rb[k]) || !same(rt[k], rb[k])) && (!latest[id] || k > latest[id])) latest[id] = k;
        if (!e[0] && !e[1]) return;
        if (k) (out.history.days[k] = out.history.days[k] || {})[id] = e;
        else out.history.undated[id] = e;
      });
    });

    // each book's dated and undated reading must add up to its totals again
    out.books.forEach(function (b) { b.pagesRead = Math.min(b.pagesRead, b.totalPages); H.settle(out, b, latest[b.id] || null); });

    ["rules", "goals"].forEach(function (g) {
      Object.keys(theirs[g]).forEach(function (k) { out[g][k] = pick(base ? base[g][k] : undefined, mine[g][k], theirs[g][k]); });
    });
    out.reader = pick(base ? base.reader : undefined, mine.reader, theirs.reader, some);
    out.seed = pick(base ? base.seed : undefined, mine.seed, theirs.seed);
    out.matriculated = pick(base ? base.matriculated : undefined, mine.matriculated, theirs.matriculated, function (x, y) { return x < y ? x : y; });
    out.seenVictory = pick(base ? base.seenVictory : undefined, mine.seenVictory, theirs.seenVictory, some);

    out.wish = pick(base ? base.wish : undefined, mine.wish, theirs.wish, some);

    // cards and rest days: keep what either side has, unless one side undid it
    function held(list, id) { return (list || []).filter(function (x) { return (x.id || x) === id; })[0]; }
    function join(b, m, t) {
      var ids = {};
      m.concat(t).forEach(function (x) { ids[x.id || x] = 1; });
      return Object.keys(ids).filter(function (id) { return (held(m, id) && held(t, id)) || !held(b, id); });
    }
    out.rest = join(base ? base.rest : [], mine.rest, theirs.rest);
    out.off = join(base ? base.off : [], mine.off, theirs.off);
    out.gifts = join(base ? base.gifts : [], mine.gifts, theirs.gifts).map(Number);

    var rule = pick(base ? [base.law.mode, base.law.since] : undefined, [mine.law.mode, mine.law.since], [theirs.law.mode, theirs.law.since]);
    out.law = { from: mine.law.from < theirs.law.from ? mine.law.from : theirs.law.from, mode: rule[0], since: rule[1] };

    var weeks = {}, bw = base ? base.promise.weeks : {}, mw = mine.promise.weeks, tw = theirs.promise.weeks;
    Object.keys(mw).concat(Object.keys(tw)).forEach(function (k) {
      // a promise can be raised but not lowered, so the larger one stands
      var e = pick(base ? bw[k] || null : undefined, mw[k] || null, tw[k] || null, function (x, y) {
        return !x ? y : !y ? x : { days: Math.max(x.days, y.days), made: x.made < y.made ? x.made : y.made };
      });
      if (e) weeks[k] = e;
    });
    out.promise = { on: pick(base ? base.promise.on : undefined, mine.promise.on, theirs.promise.on, some), weeks: weeks };
    out.cards = join(base ? base.cards : [], mine.cards, theirs.cards).map(function (id) {
      var m = held(mine.cards, id), t = held(theirs.cards, id);
      if (!m || !t) return m || t;
      var first = m.day < t.day ? m : t;
      return { id: id, day: first.day, book: first.book, open: m.open || t.open, used: m.used || t.used };
    });

    var known = {};
    ["alumni", "videos", "colleges"].forEach(function (k) {
      out.granted[k] = theirs.granted[k].concat(mine.granted[k].filter(function (id) { return theirs.granted[k].indexOf(id) < 0; }));
    });
    out.log = theirs.log.concat(mine.log).filter(function (e) {
      var k = e.kind + e.ref;
      if (known[k]) return false;
      known[k] = true; return true;
    }).sort(function (a, b) { return a.at - b.at || (a.kind + a.ref < b.kind + b.ref ? -1 : 1); });

    delete out.queues;
    out = OX.adopt(out);
    OX.sync(null, out);   // unlocks always follow from the totals
    return out;
  }

  window.OXMERGE = { merge: merge, pack: pack, unpack: unpack };
})();
