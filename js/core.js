/* ============================================================
   core.js — state, storage, the unlock engine, indicator maths
   No build step, no modules: plain scripts so the page works
   from file:// and from GitHub Pages alike.
   ============================================================ */
(function () {
  "use strict";

  var KEY = "oxford.readers.register.v1";

  /* ---------------------------------------------------------- storage
     localStorage is blocked in some embedded previews, so fall back to
     an in-memory store rather than throwing and losing the session.   */
  var mem = {};
  var canPersist = (function () {
    try {
      var t = "__ox__";
      window.localStorage.setItem(t, "1");
      window.localStorage.removeItem(t);
      return true;
    } catch (e) { return false; }
  })();

  var store = {
    persists: canPersist,
    read: function () {
      try { return canPersist ? window.localStorage.getItem(KEY) : mem[KEY] || null; }
      catch (e) { return mem[KEY] || null; }
    },
    write: function (v) {
      try { if (canPersist) window.localStorage.setItem(KEY, v); else mem[KEY] = v; }
      catch (e) { mem[KEY] = v; }
    },
    clear: function () {
      try { if (canPersist) window.localStorage.removeItem(KEY); } catch (e) {}
      delete mem[KEY];
    }
  };

  /* ---------------------------------------------------------- rng
     mulberry32: small, fast, seeded. The seed lives in saved state so
     every reader gets their own draw order, stable across sessions.  */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, seed) {
    var out = list.slice(), r = rng(seed), i, j, tmp;
    for (i = out.length - 1; i > 0; i--) {
      j = Math.floor(r() * (i + 1));
      tmp = out[i]; out[i] = out[j]; out[j] = tmp;
    }
    return out;
  }

  /* ---------------------------------------------------------- rules
     Every number here is exposed in Settings. Defaults reproduce the
     brief exactly: 150 alumni, then a lecture every 3rd chapter up to
     390, then a 3% bonus per further chapter; 3 colleges per book;
     0.25% advance per page; 13 books to finish.                       */
  var DEFAULT_RULES = {
    pageBoost:       0.25,  // % of the remaining gap closed per page read
    bonusPerChapter: 3,     // % added per chapter beyond the lecture ceiling
    alumniCap:       150,   // one alumnus per chapter, up to this many
    chaptersPerVideo: 3,    // after the cap, one lecture per N chapters
    collegesPerBook: 3,     // colleges opened when a book is archived
    booksToWin:      13     // finish this many and Oxford tops the world
  };

  var DEFAULT_PREFS = {
    theme: "day",          // day | night | auto (follow the device)
    motion: "full",
    textSize: "standard",  // standard | large
    metThorne: false,      // has seen how the library's rules work
    ceremonies: true,      // full-screen unlock moments; off = a quiet note
    revealLocked: false,   // show names of alumni you haven't unlocked yet
    confirmDelete: true
  };

  var DEFAULT_GOALS = { dailyPages: 20, booksPerYear: 13 };

  /* Saves made before the redesign all carry theme:"night", because it was
     the only default. They are moved to the new daylight look once; the
     reader can switch back in one click and that choice then sticks. */
  var LOOK = 2;

  /* ---------------------------------------------------------- indicators
     A reader's pages buy "standing". Each page closes 0.25% of the gap
     between a struggling institution and a world-leading one, so growth
     is fast at first and grinds later — which is how endowments,
     rankings and reputations actually behave.

     standing = pages x ln(1 + boost) / MATURITY, clamped to 1.
     At the default 0.25% that is ~5,206 pages, roughly thirteen books.
     Each indicator then bends that standing by its own exponent, so
     money arrives early and sustainability arrives last.               */
  var MATURITY = 13;

  var INDICATORS = [
    { key: "endowment", label: "Endowment", kind: "money",
      start: 45e6, target: 8.4e9, ease: 0.75,
      note: "Benefactions compound before anything else does." },

    { key: "budget", label: "Annual income", kind: "money",
      start: 68e6, target: 3.05e9, ease: 0.85,
      note: "Research grants follow the endowment by about a decade." },

    { key: "acceptance", label: "Acceptance rate", kind: "percent", lowerIsBetter: true,
      start: 92, target: 15.6, ease: 1.35,
      note: "Selectivity is a symptom of reputation, never a cause." },

    { key: "qs", label: "QS world ranking", kind: "rank", lowerIsBetter: true,
      start: 1401, target: 1, ease: 1.8,
      note: "The stubbornest number here. It moves last, and slowly." },

    { key: "employability", label: "Graduate employability", kind: "score",
      start: 18.4, target: 100, ease: 1.05,
      note: "Employers notice a rising place sooner than rankers do." },

    { key: "reputation", label: "Academic reputation", kind: "score",
      start: 12.7, target: 100, ease: 1.15,
      note: "Built by citation, hiring and forty years of patience." },

    { key: "sustainability", label: "Sustainability", kind: "score",
      start: 9.5, target: 100, ease: 2.4,
      note: "Retrofitting medieval stone is the slowest work of all." }
  ];

  function lerp(a, b, t) { return a + (b - a) * t; }
  function logLerp(a, b, t) { return Math.exp(lerp(Math.log(a), Math.log(b), t)); }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function computeStanding(pages, rules) {
    var boost = Math.max(0.0001, rules.pageBoost) / 100;
    var per = Math.log(1 + boost);
    return clamp((pages * per) / MATURITY, 0, 1);
  }

  function pagesForFullStanding(rules) {
    var boost = Math.max(0.0001, rules.pageBoost) / 100;
    return Math.ceil(MATURITY / Math.log(1 + boost));
  }

  /* Chapters past the lecture ceiling pay a flat bonus per the brief. */
  function bonusPercent(chapters, rules) {
    var ceiling = rules.alumniCap + rules.chaptersPerVideo * window.VIDEOS.length;
    var extra = Math.max(0, chapters - ceiling);
    return { extra: extra, pct: extra * rules.bonusPerChapter, ceiling: ceiling };
  }

  function evaluate(pages, chapters, rules) {
    var standing = computeStanding(pages, rules);
    var bonus = bonusPercent(chapters, rules);
    var mult = 1 + bonus.pct / 100;

    var rows = INDICATORS.map(function (ind) {
      var t = Math.pow(standing, ind.ease);
      var raw, display, sub, over = false;

      if (ind.kind === "money") {
        raw = logLerp(ind.start, ind.target, t) * mult;
        over = mult > 1;
        display = fmtMoney(raw);
        sub = fmtMoney(ind.target) + " target";

      } else if (ind.kind === "percent") {
        raw = clamp(lerp(ind.start, ind.target, t) / mult, 1.5, 100);
        over = mult > 1;
        display = raw.toFixed(1) + "%";
        sub = ind.target.toFixed(1) + "% target";

      } else if (ind.kind === "rank") {
        raw = Math.max(1, Math.round(logLerp(ind.start, ind.target, t)));
        over = raw === 1 && mult > 1;
        display = "#" + raw.toLocaleString("en-GB");
        sub = "#1 target";

      } else { // score out of 100
        raw = clamp(lerp(ind.start, ind.target, t), 0, 100);
        over = raw >= 99.95 && mult > 1;
        display = raw.toFixed(1);
        sub = "100.0 target";
      }

      return {
        key: ind.key, label: ind.label, note: ind.note, kind: ind.kind,
        value: raw, display: display, sub: sub, fill: t, over: over,
        lowerIsBetter: !!ind.lowerIsBetter
      };
    });

    var composite = rows.reduce(function (s, r) { return s + r.fill; }, 0) / rows.length;
    return { standing: standing, composite: composite, bonus: bonus, rows: rows };
  }

  function fmtMoney(v) {
    if (v >= 1e9) return "£" + (v / 1e9).toFixed(2) + "bn";
    if (v >= 1e6) return "£" + (v / 1e6).toFixed(1) + "m";
    if (v >= 1e3) return "£" + Math.round(v / 1e3) + "k";
    return "£" + Math.round(v);
  }

  /* ---------------------------------------------------------- state */
  function freshState() {
    var seed = (Math.random() * 4294967296) >>> 0;
    return {
      v: 2,
      look: LOOK,
      seed: seed,
      reader: "",
      matriculated: new Date().toISOString(),
      books: [],
      rules: Object.assign({}, DEFAULT_RULES),
      prefs: Object.assign({}, DEFAULT_PREFS),
      goals: Object.assign({}, DEFAULT_GOALS),
      history: { days: {}, undated: {} },
      queues: buildQueues(seed),
      granted: { alumni: [], videos: [], colleges: [] },
      log: [],
      seenVictory: false,
      cards: [], rest: [], wish: null, off: [], gifts: [],
      law: { from: window.OXHISTORY.today(), since: window.OXHISTORY.today(), mode: "auto" },
      promise: { on: false, weeks: {} }
    };
  }

  function buildQueues(seed) {
    return {
      alumni:   shuffle(window.ALUMNI.map(function (a) { return a.id; }), seed ^ 0x9E3779B9),
      videos:   shuffle(window.VIDEOS.map(function (v) { return v.id; }), seed ^ 0x85EBCA6B),
      colleges: shuffle(window.COLLEGES.map(function (c) { return c.id; }), seed ^ 0xC2B2AE35)
    };
  }

  var state = null;

  /* Every save, old or imported, passes through here, so the views can
     trust the shape: ids are numbers, ticks are booleans, and grants only
     point at entries that exist. */
  function whole(v, lo, hi, fallback) {
    var n = Math.round(Number(v));
    return isFinite(n) ? clamp(n, lo, hi) : fallback;
  }

  // chapter number -> { t: title, s: one sentence, x: notes, at: last changed }
  function notebook(from) {
    var out = {};
    Object.keys(from && typeof from === "object" ? from : {}).forEach(function (k) {
      var p = from[k];
      if (!/^\d{1,3}$/.test(k) || +k > 500 || !p || typeof p !== "object") return;
      var q = { t: String(p.t || "").slice(0, 140), s: String(p.s || "").slice(0, 600), x: String(p.x || "").slice(0, 20000), at: Number(p.at) || 0 };
      if (q.t || q.s || q.x) out[+k] = q;
    });
    return out;
  }

  function adopt(s) {
    if (!s || typeof s !== "object" || !Array.isArray(s.books)) throw new Error("not a register");
    var kinds = { alumni: window.ALUMNI, videos: window.VIDEOS, colleges: window.COLLEGES };

    s.seed = (Number(s.seed) || 1) >>> 0;
    s.reader = String(s.reader || "").slice(0, 60);
    if (isNaN(new Date(s.matriculated).getTime())) s.matriculated = new Date().toISOString();

    var rules = {};
    Object.keys(DEFAULT_RULES).forEach(function (k) {
      var v = Number((s.rules || {})[k]);
      rules[k] = isFinite(v) && v >= 0 ? v : DEFAULT_RULES[k];
    });
    rules.chaptersPerVideo = Math.max(1, rules.chaptersPerVideo);
    rules.collegesPerBook = Math.max(1, rules.collegesPerBook);
    rules.booksToWin = whole(rules.booksToWin, 1, 100, 13);
    s.rules = rules;

    s.prefs = Object.assign({}, DEFAULT_PREFS, s.prefs || {});
    if (s.look !== LOOK) { s.prefs.theme = "day"; s.look = LOOK; }
    var goals = s.goals || {};
    s.goals = {
      dailyPages: whole(goals.dailyPages, 1, 2000, DEFAULT_GOALS.dailyPages),
      booksPerYear: whole(goals.booksPerYear, 1, 500, DEFAULT_GOALS.booksPerYear)
    };

    var seen = {};
    s.books = s.books.filter(function (b) { return b && typeof b === "object"; }).map(function (b) {
      var id = whole(b.id, 1, 1e9, 0);
      if (!id || seen[id]) id = 0;
      if (id) seen[id] = true;
      var chapters = (Array.isArray(b.chapters) ? b.chapters : []).slice(0, 500).map(Boolean);
      if (!chapters.length) chapters = [false];
      var total = whole(b.totalPages, 1, 20000, 1);
      return {
        id: id,
        title: String(b.title || "Untitled").slice(0, 140),
        author: String(b.author || "").slice(0, 100),
        totalPages: total,
        totalChapters: chapters.length,
        pagesRead: whole(b.pagesRead, 0, total, 0),
        chapters: chapters,
        review: String(b.review || "").slice(0, 4000),
        notes: notebook(b.notes),
        rating: whole(b.rating, 0, 5, 0),
        ribbon: whole(b.ribbon, 0, 6, 0),
        cloth: whole(b.cloth, 0, 10, 0),
        archived: !!b.archived,
        started: b.started || null,
        finished: b.finished || null
      };
    });
    s.books.forEach(function (b) { if (!b.id) b.id = newId(s); });
    delete s.nextBookId;

    var granted = s.granted || {}, queues = s.queues || {}, fresh = buildQueues(s.seed);
    s.granted = {}; s.queues = {};
    Object.keys(kinds).forEach(function (k) {
      var used = {}, valid = {};
      kinds[k].forEach(function (x) { valid[x.id] = true; });
      function take(list) {
        return (Array.isArray(list) ? list : []).filter(function (id) {
          if (!valid[id] || used[id]) return false;
          used[id] = true; return true;
        });
      }
      s.granted[k] = take(granted[k]);
      s.queues[k] = take(queues[k]).concat(take(fresh[k]));
    });
    s.log = (Array.isArray(s.log) ? s.log : []).filter(function (e) {
      return e && kinds[e.kind] && s.granted[e.kind].indexOf(e.ref) > -1;
    }).map(function (e) {
      return { kind: e.kind, ref: e.ref, seq: whole(e.seq, 0, 1e6, 0), at: Number(e.at) || 0,
               book: e.book ? String(e.book).slice(0, 140) : null };
    });

    window.OXHISTORY.adopt(s);
    window.OXHISTORY.adoptCards(s);
    // colleges opened as gifts, on top of those that books open
    s.gifts = (Array.isArray(s.gifts) ? s.gifts : []).filter(function (id, i, all) {
      return all.indexOf(id) === i && window.COLLEGES.some(function (c) { return c.id === id; });
    }).sort(function (a, b) { return a - b; });
    // the person a reader asked to meet next, if they are still to be met
    s.wish = s.queues.alumni.indexOf(s.wish) > -1 ? s.wish : null;
    s.v = 2;
    return s;
  }

  function load() {
    var raw = store.read();
    if (raw) {
      try {
        state = adopt(JSON.parse(raw));
        return state;
      } catch (e) { /* corrupt save: start clean rather than trap the reader */ }
    }
    state = freshState();
    return state;
  }

  function save() {
    try { store.write(JSON.stringify(state)); } catch (e) {}
    if (window.OX.onsave) window.OX.onsave();
  }

  /* ---------------------------------------------------------- totals */
  function totals(s) {
    s = s || state;
    var pages = 0, chapters = 0, done = 0, active = 0;
    s.books.forEach(function (b) {
      pages += b.pagesRead || 0;
      chapters += (b.chapters || []).filter(Boolean).length;
      if (b.archived) done++; else active++;
    });
    return { pages: pages, chapters: chapters, booksDone: done, booksActive: active };
  }

  /* ---------------------------------------------------------- unlock engine
     Unlocks are recomputed from totals rather than accumulated, so
     ticking and un-ticking a chapter always lands on the same state.
     Grants are drawn in order from a per-reader shuffled queue: that
     guarantees a random draw with no repeats, ever, across all books. */
  function targetCounts(t, rules) {
    var alumni = Math.min(t.chapters, rules.alumniCap, window.ALUMNI.length);
    var afterCap = Math.max(0, t.chapters - rules.alumniCap);
    var videos = Math.min(Math.floor(afterCap / rules.chaptersPerVideo), window.VIDEOS.length);
    var colleges = Math.min(t.booksDone * rules.collegesPerBook, window.COLLEGES.length);
    return { alumni: alumni, videos: videos, colleges: colleges };
  }

  function sync(context, s) {
    s = s || state;
    var t = totals(s);
    var want = targetCounts(t, s.rules);
    var fresh = [], gifts = s.gifts || [];
    want.colleges = Math.min(window.COLLEGES.length, want.colleges + gifts.length);

    function note(kind, ref) {
      var entry = {
        kind: kind, ref: ref,
        seq: s.granted[kind].length,
        at: Date.now(),
        book: context && context.bookTitle ? context.bookTitle : null
      };
      s.log.push(entry);
      fresh.push(entry);
    }
    gifts.forEach(function (id) {
      if (s.granted.colleges.indexOf(id) > -1) return;
      s.queues.colleges = s.queues.colleges.filter(function (x) { return x !== id; });
      s.granted.colleges.push(id);
      note("colleges", id);
    });

    ["alumni", "videos", "colleges"].forEach(function (kind) {
      var have = s.granted[kind];
      while (have.length > want[kind]) {
        // a gift is never the one taken back
        var last = have.length - 1;
        while (kind === "colleges" && last > 0 && gifts.indexOf(have[last]) > -1) last--;
        var back = have.splice(last, 1)[0];
        s.queues[kind].unshift(back);
        for (var i = s.log.length - 1; i >= 0; i--) {
          if (s.log[i].kind === kind && s.log[i].ref === back) { s.log.splice(i, 1); break; }
        }
      }
      while (have.length < want[kind] && s.queues[kind].length) {
        var asked = kind === "alumni" && s.wish ? s.queues[kind].indexOf(s.wish) : -1;
        var ref = s.queues[kind].splice(Math.max(0, asked), 1)[0];
        if (asked > -1) s.wish = null;
        have.push(ref);
        note(kind, ref);
      }
    });

    window.OXHISTORY.award(s);
    if (s.log.length > 400) s.log = s.log.slice(-400);
    return fresh;
  }

  /* ---------------------------------------------------------- books */
  /* Ids are random rather than counted, so two devices can each add a book
     while apart without both of them calling it number 14. */
  function newId(s) {
    var id;
    do { id = 100000 + Math.floor(Math.random() * 899999999); }
    while (s.books.some(function (b) { return b.id === id; }));
    return id;
  }

  function addBook(fields) {
    var b = {
      id: newId(state),
      title: fields.title,
      author: fields.author || "",
      totalPages: Math.max(1, fields.totalPages | 0),
      totalChapters: Math.max(1, fields.totalChapters | 0),
      pagesRead: clamp(fields.pagesRead | 0, 0, Math.max(1, fields.totalPages | 0)),
      chapters: [],
      review: "",
      notes: {},
      rating: 0,
      ribbon: 0,
      cloth: 0,
      archived: false,
      started: new Date().toISOString(),
      finished: null
    };
    for (var i = 0; i < b.totalChapters; i++) b.chapters.push(i < (fields.chaptersDone | 0));
    state.books.unshift(b);
    // whatever was read before the book was added has no date, so say so
    window.OXHISTORY.settle(state, b, null);
    save();
    return b;
  }

  function getBook(id) {
    for (var i = 0; i < state.books.length; i++) if (state.books[i].id === id) return state.books[i];
    return null;
  }

  function removeBook(id) {
    state.books = state.books.filter(function (b) { return b.id !== id; });
    window.OXHISTORY.forget(state, id);
    var fresh = sync();
    save();
    return fresh;
  }

  /* Resizing a book keeps whatever chapter ticks still fit. */
  function resizeChapters(book, n) {
    n = Math.max(1, n | 0);
    var next = [];
    for (var i = 0; i < n; i++) next.push(book.chapters[i] || false);
    book.chapters = next;
    book.totalChapters = n;
  }

  window.OX = {
    KEY: KEY,
    store: store,
    rng: rng,
    shuffle: shuffle,
    DEFAULT_RULES: DEFAULT_RULES,
    DEFAULT_PREFS: DEFAULT_PREFS,
    DEFAULT_GOALS: DEFAULT_GOALS,
    adopt: adopt,
    newId: newId,
    onsave: null,
    INDICATORS: INDICATORS,
    MATURITY: MATURITY,
    evaluate: evaluate,
    fmtMoney: fmtMoney,
    computeStanding: computeStanding,
    pagesForFullStanding: pagesForFullStanding,
    bonusPercent: bonusPercent,
    buildQueues: buildQueues,
    freshState: freshState,
    load: load,
    save: save,
    totals: totals,
    targetCounts: targetCounts,
    sync: sync,
    addBook: addBook,
    getBook: getBook,
    removeBook: removeBook,
    resizeChapters: resizeChapters,
    get state() { return state; },
    set state(v) { state = v; }
  };
})();
