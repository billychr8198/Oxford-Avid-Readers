/* ============================================================
   ui.js: the shell, the views and every interaction.
   The Progress tab lives in progress.js.
   ============================================================ */
(function () {
  "use strict";

  var OX = window.OX, H = window.OXHISTORY;
  var S = function () { return OX.state; };
  var ALUMNI = window.ALUMNI, COLLEGES = window.COLLEGES, VIDEOS = window.VIDEOS;

  var byId = { alumni: index(ALUMNI), colleges: index(COLLEGES), videos: index(VIDEOS) };
  function index(list) { var m = {}; list.forEach(function (x) { m[x.id] = x; }); return m; }

  var route = "register";
  var recentColleges = [];
  var ceremonyQueue = [];
  var opener = null;
  var filters = { alumni: "all", alumniShow: "all", alumniFind: "", lectures: "all", colleges: "all" };

  /* ---------------------------------------------------------- helpers */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function num(n) { return Number(n || 0).toLocaleString("en-GB"); }
  function plural(n, one, many) { return num(n) + " " + (n === 1 ? one : many || one + "s"); }
  function pct(a, b) { return b ? Math.min(100, Math.max(0, (a / b) * 100)) : 0; }
  function meter(p, over, label) {
    return '<div class="meter' + (over ? " meter--over" : "") + '" role="img" aria-label="' +
      esc(label || Math.round(p) + " percent") + '"><i style="width:' + p.toFixed(2) + '%"></i></div>';
  }
  function longDate(d) { return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }); }
  function doneChapters(b) { return b.chapters.filter(Boolean).length; }
  function openBooks() { return S().books.filter(function (b) { return !b.archived; }); }

  /* The source files use paragraphs, **bold labels** and *italic
     entries*, and nothing else. */
  function md(text) {
    return String(text || "").split(/\n{2,}/).map(function (block) {
      var b = block.trim();
      if (!b || /^-{3,}$/.test(b)) return "";
      b = esc(b)
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/(^|[\s(])\*([^*\n]+)\*/g, "$1<em>$2</em>")
        .replace(/\n/g, "<br>");
      return "<p>" + b + "</p>";
    }).join("");
  }

  function initials(name) {
    var parts = String(name).replace(/[^A-Za-z .'-]/g, "").split(/[\s.]+/).filter(Boolean);
    if (!parts.length) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  /* Two entries have no picture, so they get a plain lettered plate. */
  function letterPlate(name) {
    return '<svg class="plate-svg" viewBox="0 0 120 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<rect width="120" height="150" fill="#1F4F3F"/>' +
      '<text x="60" y="90" text-anchor="middle" font-family="Alegreya, Georgia, serif" font-size="46" fill="#F6E8C6">' +
      esc(initials(name)) + '</text></svg>';
  }
  function portrait(a) {
    return a.image ? '<img src="' + esc(a.image) + '" alt="" loading="lazy">' : letterPlate(a.name);
  }

  function icon(d) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  }
  var ICON = {
    register: icon('<path d="M4 11 12 4l8 7v8.5a.5.5 0 0 1-.5.5H15v-6H9v6H4.5a.5.5 0 0 1-.5-.5z"/>'),
    reading: icon('<path d="M12 6.5S9.5 4.5 4 4.5v13.5c5.5 0 8 2 8 2s2.5-2 8-2V4.5c-5.5 0-8 2-8 2z"/><path d="M12 6.5V20"/>'),
    progress: icon('<path d="M4 20h16"/><path d="M6.5 16v-4M11.5 16V8M16.5 16V4.5"/>'),
    notes: icon('<path d="M6 3.5h9.5L19 7v13.5H6z"/><path d="M9 9h5M9 12.5h7M9 16h7"/>'),
    library: icon('<rect x="3.5" y="4" width="4" height="16" rx="1"/><rect x="9.5" y="4" width="4" height="16" rx="1"/><path d="m16 5.5 3.8 14"/>'),
    alumni: icon('<path d="M2 9l10-4.5L22 9l-10 4.5z"/><path d="M6 11v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/>'),
    colleges: icon('<path d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>'),
    lectures: icon('<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="m10.5 9.3 4.6 2.7-4.6 2.7z"/>'),
    settings: icon('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
    more: icon('<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>'),
    lock: icon('<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',
    moon: icon('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
    sun: icon('<circle cx="12" cy="12" r="4"/><path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M18.4 5.6l-1.1 1.1M6.7 17.3l-1.1 1.1"/>'),
    person: icon('<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.6-3.8 3.4-6 7-6s6.4 2.2 7 6"/>'),
    cloud: icon('<path d="M7 18.5a4.3 4.3 0 0 1-.4-8.6 5.6 5.6 0 0 1 10.8 1.1 3.8 3.8 0 0 1-.4 7.5z"/>'),
    warn: icon('<path d="M12 4 3 19.5h18z"/><path d="M12 10v4.5M12 17v.1"/>'),
    left: icon('<path d="m14.5 6-6 6 6 6"/>'),
    right: icon('<path d="m9.5 6 6 6-6 6"/>')
  };

  function toast(msg, undo) {
    var stack = $("#toasts");
    while (stack.children.length > 1) stack.firstChild.remove();
    var t = document.createElement("div");
    t.className = "toast";
    t.appendChild(document.createElement("span")).textContent = msg;
    if (undo) {
      $$("button", stack).forEach(function (b) { b.parentNode.remove(); });
      var b = document.createElement("button");
      b.type = "button"; b.textContent = "Undo";
      b.addEventListener("click", function () { t.remove(); undo(); });
      t.appendChild(b);
    }
    stack.appendChild(t);
    setTimeout(function () { t.remove(); }, undo ? 7000 : 3200);
  }

  function granted(kind, id) { return S().granted[kind].indexOf(id) > -1; }

  /* ---------------------------------------------------------- routing */
  var VIEWS = {
    register: { label: "Home" },
    reading:  { label: "Reading",  count: function (t) { return t.booksActive || ""; } },
    notes:    { label: "Notes" },
    progress: { label: "Progress and reports", short: "Progress" },
    library:  { label: "Library",  extra: true, count: function (t) { return t.booksDone || ""; } },
    alumni:   { label: "Alumni",   extra: true, count: function () { return S().granted.alumni.length + "/" + ALUMNI.length; } },
    colleges: { label: "Colleges", extra: true, count: function () { return S().granted.colleges.length + "/" + COLLEGES.length; } },
    lectures: { label: "Lectures", extra: true, count: function () { return S().granted.videos.length + "/" + VIDEOS.length; } },
    settings: { label: "Settings", extra: true }
  };

  function navItem(k, t) {
    var v = VIEWS[k];
    return '<button class="nav__item' + (v.extra ? " nav__item--extra" : "") + '" data-action="goto" data-to="' + k + '"' +
      (route === k ? ' aria-current="page"' : "") + '>' + ICON[k] +
      '<span>' + (v.short ? '<span class="long">' + v.short + '</span>' : v.label) + '</span>' +
      '<span class="nav__count">' + (v.count ? v.count(t) : "") + '</span></button>';
  }

  function refreshNav(t, ev) {
    var focus = document.activeElement && document.activeElement.closest("#nav [data-to]");
    var to = focus && focus.dataset.to;
    $("#nav").innerHTML = Object.keys(VIEWS).map(function (k) { return navItem(k, t); }).join("") +
      '<button class="nav__item nav__item--more" data-action="more"' + (VIEWS[route].extra ? ' aria-current="page"' : "") +
      '>' + ICON.more + '<span>More</span></button>';
    if (to) { var again = $('#nav [data-to="' + to + '"]'); if (again) again.focus({ preventScroll: true }); }

    $("#railStanding").textContent = (ev.composite * 100).toFixed(1) + "%";
    $("#railBar").style.width = (ev.composite * 100).toFixed(1) + "%";
    var night = document.documentElement.dataset.theme === "night";
    $("#themeQuick").innerHTML = (night ? ICON.sun : ICON.moon) + (night ? "Switch to daylight" : "Switch to lamplight");
  }

  /* "notes/123/4" is chapter 4 of book 123, so the back button and
     bookmarks work inside a notebook too */
  function read(path) {
    var parts = String(path).split("/");
    route = VIEWS[parts[0]] ? parts[0] : "register";
    window.OXNOTES.path(route === "notes" ? parts.slice(1) : []);
    return VIEWS[parts[0]] ? path : "register";
  }
  function go(name) {
    name = read(name);
    if (location.hash.slice(1) !== name) history.pushState(null, "", "#" + name);
    render(true);
    window.scrollTo(0, 0);
  }

  /* ---------------------------------------------------------- render
     Views are rebuilt from state on every change. What the reader was in
     the middle of (an open panel, a half-typed field, the focused
     button) is carried across, so logging a page never loses their place. */
  function focusKey(el) {
    if (!el || !el.closest("#view")) return null;
    if (el.id) return "#" + el.id;
    if (!el.dataset.action) return null;
    return "[data-action=\"" + el.dataset.action + "\"]" + ["id", "i", "delta", "k", "v", "f", "to"].map(function (k) {
      return el.dataset[k] == null ? "" : "[data-" + k + "=\"" + CSS.escape(el.dataset[k]) + "\"]";
    }).join("");
  }

  function render(fresh) {
    var host = $("#view"), t = OX.totals(), ev = OX.evaluate(t.pages, t.chapters, S().rules);
    var keep = {}, drafts = {}, key = null, scroll = {};
    if (!fresh) {
      key = focusKey(document.activeElement);
      $$("details[data-keep]", host).forEach(function (d) { keep[d.dataset.keep] = d.open; });
      $$("[data-draft]", host).forEach(function (i) { drafts[i.id] = i.value; });
      $$("[data-scroll]", host).forEach(function (s) { scroll[s.dataset.scroll] = [s.scrollLeft, s.scrollTop]; });
    }

    var held = fresh ? null : window.OXNOTES.hold();
    host.innerHTML = {
      notes: window.OXNOTES.view, register: viewHome, reading: viewReading, library: viewLibrary, alumni: viewAlumni,
      colleges: viewColleges, lectures: viewLectures, settings: viewSettings,
      progress: window.OXPROGRESS.view
    }[route](t, ev);

    $$("details[data-keep]", host).forEach(function (d) { if (d.dataset.keep in keep) d.open = keep[d.dataset.keep]; });
    $$("[data-draft]", host).forEach(function (i) { if (i.id in drafts) i.value = drafts[i.id]; });
    refreshNav(t, ev);
    if (route === "colleges") mountMap();
    if (route === "progress") window.OXPROGRESS.mount();
    if (route === "notes") window.OXNOTES.mount(held);
    $$("[data-scroll]", host).forEach(function (s) {
      var at = scroll[s.dataset.scroll];
      if (at) { s.scrollLeft = at[0]; s.scrollTop = at[1]; } else if (s.dataset.scroll === "heat") s.scrollLeft = s.scrollWidth;
    });
    if (key) { var el = $(key, host); if (el) el.focus({ preventScroll: true }); }
    window.OXACCOUNT.paint();
    document.title = (route === "notes" ? window.OXNOTES.title() : VIEWS[route].label) + " | The Reader's Register";
  }

  /* ============================================================
     THE SHELF
     ============================================================ */
  var CLOTH = ["#17406F", "#2B6250", "#7C2A36", "#7A5B17", "#5A3E63", "#2F5F73", "#23262B", "#8F4A22", "#4F6B45", "#94701A"];

  function spineSize(b) {
    var w = Math.round(40 + Math.min(1, b.totalPages / 900) * 30);
    var h = Math.round(180 + ((b.id * 37 + b.totalPages) % 48));
    return "width:" + w + "px;height:" + h + "px;--cloth:" + CLOTH[b.cloth ? b.cloth - 1 : (b.id - 1) % 6] + ";";
  }
  function spine(b, cls) {
    var at = b.archived ? 100 : pct(b.pagesRead, b.totalPages);
    var name = b.title.split(/:\s/)[0];
    if (name.length > 44) name = name.slice(0, 42).replace(/\s+\S*$/, "") + "\u2026";
    var inner = (at > 0 && at < 100 ? '<span class="spine__mark"></span>' : "") + '<b' + (name.length > 19 ? ' class="long"' : "") + '><span>' + esc(name) + '</span></b>';
    var style = 'style="' + spineSize(b) + "--at:" + at.toFixed(1) + '%"';
    if (b.cloth === 10) cls = (cls || "") + " spine--gold";
    if (cls && cls !== " spine--gold") return '<div class="spine ' + cls + '" ' + style + ' aria-hidden="true">' + inner + '</div>';
    var state = b.archived ? "finished" : Math.round(at) + " percent read";
    if (b.ribbon) inner += '<i class="ribbon rb--' + b.ribbon + '"></i>';
    return '<button class="spine' + (cls || "") + '" data-action="openbook" data-id="' + b.id + '" ' + style +
      ' title="' + esc(b.title) + ", " + state + '" aria-label="' + esc(b.title) + ", " + state + '">' + inner + '</button>';
  }

  function shelf(t, withGaps, dusty) {
    var done = S().books.filter(function (b) { return b.archived; }).sort(function (a, b) {
      return new Date(a.finished || 0) - new Date(b.finished || 0);
    });
    var books = withGaps ? done.concat(openBooks().reverse()) : done;
    var gaps = "", missing = withGaps ? Math.max(0, S().rules.booksToWin - books.length) : 0;
    for (var i = 0; i < Math.min(missing, 30); i++) gaps += '<span class="gap" style="height:' + ((books.length ? 150 : 74) + (i * 53) % 46) + 'px"></span>';
    return '<div class="shelf' + (books.length ? "" : " shelf--bare") + (dusty ? " shelf--dusty" : "") + '"><div class="shelf__books" data-scroll="shelf">' +
      books.map(function (b) { return spine(b); }).join("") + gaps + '</div><div class="shelf__board"></div></div>';
  }

  /* ============================================================
     THE STORYBOOK
     One ox, and one river seen from the same bank five times over. The
     city grows with finished books, so the last scene arrives with the
     book that makes Oxford first in the world.
     ============================================================ */
  var CITY = [
    { name: "A ford at dawn", grows: "" },
    { name: "A village by the river", grows: "a village grows by the river" },
    { name: "The first courtyards", grows: "the first courtyards rise" },
    { name: "A town of colleges", grows: "a town of colleges surrounds them" },
    { name: "A city of spires", grows: "the lamps come on in a city of spires" }
  ];
  /* books needed for each scene: the first book, then even steps to the last */
  function cityAt(i) {
    var win = S().rules.booksToWin;
    return i === 0 ? 0 : Math.max(1, Math.round(1 + (win - 1) * (i - 1) / 3));
  }
  function cityStage(books) {
    var at = 0;
    CITY.forEach(function (c, i) { if (books >= cityAt(i)) at = i; });
    return at;
  }
  function cityImg(i, cls, small) {
    return '<img class="' + cls + '" src="assets/story/city-' + (i + 1) + (small ? "-small" : "") + '.webp" alt="' + (small ? "" : CITY[i].name) +
      '" width="' + (small ? 420 : 1536) + '" height="' + (small ? 280 : 1024) + '"' + (small ? ' loading="lazy"' : "") + '>';
  }

  var OX_SIZE = { hopeful: [392, 560], armchair: [531, 560], asleep: [640, 439], books: [450, 560], cheering: [578, 560], lantern: [399, 560] };
  function ox(pose, cls) {
    return '<img class="ox ' + (cls || "") + '" src="assets/story/ox-' + pose + '.webp" alt="" width="' + OX_SIZE[pose][0] + '" height="' + OX_SIZE[pose][1] + '">';
  }

  function openCity(i) {
    if (i > cityStage(OX.totals().booksDone)) return;
    showModal('<div class="modal__body"><h2>' + CITY[i].name + '</h2><p class="byline">' +
      (i ? "Reached with " + plural(cityAt(i), "finished book") + "." : "Where every register begins.") + '</p></div>', "modal--wide",
      cityImg(i, "scene__full"));
  }

  /* ============================================================
     HOME
     ============================================================ */
  function viewHome(t, ev) {
    var r = S().rules, hour = new Date().getHours();
    var hello = hour < 5 ? "Still up" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    var left = Math.max(0, r.booksToWin - t.booksDone);
    var line = !S().books.length
      ? "Add the book you are reading. Every page lifts the University, every chapter introduces someone who studied there, and " + r.booksToWin + " finished books make Oxford first in the world."
      : "You have read " + plural(t.pages, "page") + " and " + plural(t.chapters, "chapter") + ". " +
        (left ? "Finish " + plural(left, "more book", "more books") + " and Oxford is first in the world." : "Oxford is first in the world, and you put it there.");

    var stage = cityStage(t.booksDone), more = stage < 4 ? cityAt(stage + 1) - t.booksDone : 0;
    var lib = window.OXLIBRARY, s = H.streaks(S()), mood = lib.cityLine(s);
    var h = '<div class="hero"' + lib.dim(s) + '>' + cityImg(stage, "hero__scene") + (window.OXCARDS.owned("golden") ? '<div class="statue">' + ox("hopeful") + '</div>' : "") + '<header class="pagehead"><h1>' + hello + (S().reader ? ", " + esc(S().reader) : "") + '</h1><p>' + line + '</p>' +
      (S().reader ? "" : '<form class="row" data-form="sign" style="margin-top:16px"><label class="sr" for="readerName">Your name</label>' +
        '<input class="input" id="readerName" data-draft placeholder="Your name" style="max-width:240px" autocomplete="given-name" maxlength="60">' +
        '<button class="btn">Sign the register</button></form>') +
      '<p class="hero__next">' + (mood ? mood + '</p></header></div>' : '<strong>' + CITY[stage].name + '.</strong> ' + (more ? "Finish " + plural(more, stage ? "more book" : "book", stage ? "more books" : "books") + " and " + CITY[stage + 1].grows + "." : "Your reading built this.") + '</p></header></div>');

    h += lib.notice(s) + shelf(t, true, s.dark > 0) + '<div class="shelf__note"><span>' +
      (t.booksDone ? plural(t.booksDone, "book") + " finished" : "No books finished yet") +
      (t.booksActive ? ", " + num(t.booksActive) + " open" : "") + '</span>' +
      (t.booksActive ? '<span>Each spine colours in as you read it.</span>' : "") + '</div>';

    if (t.booksDone >= r.booksToWin) h += victoryPanel(t, ev);

    h += '<div class="home__top">' + nowPanel() + todayPanel() + '</div>' + window.OXCARDS.chain() + lib.promise(s) + unlockPanel(t, ev);

    h += '<section class="section"><div class="section__head"><div><h2>How the University is doing</h2>' +
      '<p>Each page closes ' + r.pageBoost + '% of the gap to world-class, so the climb starts fast and finishes slowly.' +
      (ev.bonus.pct > 0 ? ' Your extra chapters add a further ' + ev.bonus.pct + '%.' : '') + '</p></div></div>' +
      '<div class="inds">' + ev.rows.map(function (row) {
        return '<div class="ind"><div class="ind__head"><span class="ind__name">' + esc(row.label) + '</span>' +
          '<span class="ind__val">' + row.display + '</span></div>' +
          meter(row.fill * 100, row.over, row.label + ", " + Math.round(row.fill * 100) + " percent of the way") +
          '<div class="spread"><p>' + esc(row.note) + '</p><p class="num">' + esc(row.sub) + '</p></div></div>';
      }).join("") + '</div></section>';

    return h + feedPanel();
  }

  function pageForm(b) {
    return '<div class="pageline"><label for="pg' + b.id + '">I&rsquo;m on page</label>' +
      '<input class="input input--num" id="pg' + b.id + '" type="number" min="0" max="' + b.totalPages + '" value="' + b.pagesRead +
      '" data-action="setpages" data-id="' + b.id + '" inputmode="numeric">' +
      '<span class="quiet">of ' + num(b.totalPages) + '</span><span class="row">' +
      [5, 10, 25].map(function (n) {
        return '<button class="btn btn--sm" data-action="pages" data-id="' + b.id + '" data-delta="' + n + '"' + (b.pagesRead >= b.totalPages ? " disabled" : "") + '>+' + n + '</button>';
      }).join("") + '</span></div>';
  }

  function chapterButton(b) {
    var next = b.chapters.indexOf(false);
    if (next < 0) return '<button class="btn btn--primary" data-action="archive" data-id="' + b.id + '">Finish this book</button>';
    return '<button class="btn btn--primary" data-action="nextchapter" data-id="' + b.id + '">Finish chapter ' + (next + 1) + '</button>';
  }

  function bookStatus(b) {
    return '<div class="spread quiet num"><span>' + num(b.pagesRead) + ' of ' + num(b.totalPages) + ' pages</span><span>' +
      doneChapters(b) + ' of ' + plural(b.totalChapters, "chapter") + '</span></div>';
  }

  function nowPanel() {
    var open = openBooks();
    if (!open.length) {
      return '<section class="sheet start">' + ox("hopeful") + '<div><h2>What are you reading?</h2><p class="quiet">Add a book with its page and chapter counts. You can start partway through.</p>' +
        '<button class="btn btn--primary" data-action="addfirst">Add a book</button></div></section>';
    }
    // the book touched most recently is the one to carry on with
    var last = {}, days = S().history.days;
    Object.keys(days).forEach(function (k) { Object.keys(days[k]).forEach(function (id) { if (!last[id] || k > last[id]) last[id] = k; }); });
    var b = open.slice().sort(function (x, y) { return (last[y.id] || "").localeCompare(last[x.id] || ""); })[0];
    return '<section class="sheet now">' + spine(b, "now__spine") + '<div class="now__body"><h2>' + esc(b.title) + '</h2>' +
      (b.author ? '<p class="byline">' + esc(b.author) + '</p>' : '') +
      meter(pct(b.pagesRead, b.totalPages), false, Math.round(pct(b.pagesRead, b.totalPages)) + " percent read") + bookStatus(b) + pageForm(b) +
      '<div class="row now__do">' + chapterButton(b) +
      '<button class="btn btn--plain" data-action="openbook" data-id="' + b.id + '">Open book</button>' +
      (open.length > 1 ? '<button class="btn btn--plain" data-action="goto" data-to="reading">All ' + open.length + ' open books</button>' : "") +
      '</div>' + window.OXNOTES.quick(b) + '</div></section>';
  }

  function ring(value, goal) {
    var c = 2 * Math.PI * 62, p = Math.min(1, value / goal);
    return '<div class="ring"><svg viewBox="0 0 148 148" aria-hidden="true"><circle class="a" cx="74" cy="74" r="62"/>' +
      (p ? '<circle class="b" cx="74" cy="74" r="62" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + (c * (1 - p)).toFixed(1) + '"/>' : "") +
      '</svg><div><strong>' + num(value) + '</strong><span class="quiet">of ' + num(goal) + ' pages</span></div></div>';
  }

  function weekDots() {
    var now = H.today(), dow = (H.dateOf(now).getDay() + 6) % 7, goal = S().goals.dailyPages, out = "";
    ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].forEach(function (name, i) {
      var k = H.shift(now, i - dow), d = H.day(S(), k), full = d.pages >= goal, some = d.pages || d.chapters;
      out += '<li class="' + (full ? "full" : some ? "some" : "") + (i === dow ? " now-day" : "") + (i > dow ? " future" : "") + '">' +
        name + '<i aria-hidden="true">' + (full ? "&#10003;" : "") + '</i><span class="sr">' +
        (i > dow ? "" : full ? "goal met" : some ? "read a little" : "nothing logged") + '</span></li>';
    });
    return '<ul class="week">' + out + '</ul>';
  }

  function todayPanel() {
    return '<section class="sheet today"><h2>Today</h2>' + ring(H.day(S(), H.today()).pages, S().goals.dailyPages) + weekDots() +
      window.OXCARDS.today(H.day(S(), H.today()).pages) +
      '<button class="btn" data-action="goto" data-to="progress">See your progress</button></section>';
  }

  function unlockPanel(t, ev) {
    var r = S().rules, cap = Math.min(r.alumniCap, ALUMNI.length), g = S().granted;
    var into = Math.max(0, t.chapters - r.alumniCap), need = r.chaptersPerVideo - (into % r.chaptersPerVideo);
    var alumni = t.chapters < cap ? "Your next chapter introduces someone new." : "You have met everyone on the roll.";
    var colleges = g.colleges.length < COLLEGES.length ? "Your next finished book opens " + plural(Math.min(r.collegesPerBook, COLLEGES.length - g.colleges.length), "college") + "." : "Every college is open.";
    var lectures = t.chapters < r.alumniCap ? "These start after " + num(r.alumniCap) + " chapters."
      : g.videos.length < VIDEOS.length ? plural(need, "more chapter") + " opens the next one."
      : "All open. Each further chapter adds " + r.bonusPerChapter + "% to the University.";
    function cell(to, name, have, all, text) {
      return '<button data-action="goto" data-to="' + to + '"><span class="spread"><strong>' + name + '</strong><span class="quiet num">' +
        num(have) + ' of ' + num(all) + '</span></span>' + meter(pct(have, all), false, have + " of " + all) + '<p>' + text + '</p></button>';
    }
    return '<div class="trio">' + cell("alumni", "Alumni met", g.alumni.length, ALUMNI.length, alumni) +
      cell("colleges", "Colleges open", g.colleges.length, COLLEGES.length, colleges) +
      cell("lectures", "Lectures open", g.videos.length, VIDEOS.length, lectures) + '</div>';
  }

  function thumb(kind, x) {
    if (kind === "videos") return '<span class="thumb thumb--wide">' + ICON.lectures + '</span>';
    return '<span class="thumb' + (kind === "colleges" ? " thumb--wide" : "") + '">' + portrait(x) + '</span>';
  }

  function feedPanel() {
    var log = S().log.slice(-8).reverse();
    if (!log.length) return "";
    var act = { alumni: "alumnus", videos: "lecture", colleges: "college" };
    return '<section class="section"><div class="section__head"><h2>Recently unlocked</h2></div><ul class="feed">' + log.map(function (e) {
      var x = byId[e.kind][e.ref];
      return '<li><button data-action="' + act[e.kind] + '" data-id="' + e.ref + '">' + thumb(e.kind, x) +
        '<span><b>' + esc(x.name || x.title) + '</b><small>' +
        (e.book ? "While reading " + esc(e.book) : e.kind === "colleges" ? "College" : e.kind === "videos" ? "Lecture" : "Alumnus") +
        '</small></span></button></li>';
    }).join("") + '</ul></section>';
  }

  function victoryPanel(t, ev) {
    return '<section class="victory">' + ox("cheering") + '<div>' +
      '<h2>Oxford is the best university in the world</h2><p>' + plural(t.booksDone, "book") + ', ' + plural(t.pages, "page") + ' and ' +
      plural(t.chapters, "chapter") + '. The endowment stands at ' + ev.rows[0].display + '. Keep reading for as long as you like.</p></div></section>';
  }

  /* ============================================================
     READING
     ============================================================ */
  function viewReading() {
    var open = openBooks();
    var h = '<header class="pagehead pagehead--pal">' + ox("armchair") + '<div><h1>Reading</h1><p>Say what page you have reached, and mark a chapter when you finish it. ' +
      'Finishing a chapter also moves your page forward if you are behind.</p></div></header>';

    h += '<details class="adder" data-keep="adder"' + (open.length ? "" : " open") + '><summary class="btn btn--primary">Add a book</summary>' +
      '<form class="sheet" data-form="addbook"><div class="formgrid">' +
      field("nbTitle", "Title", '<input class="input" id="nbTitle" data-draft placeholder="The Name of the Rose" autocomplete="off" maxlength="140" required>', "c6") +
      field("nbAuthor", "Author", '<input class="input" id="nbAuthor" data-draft placeholder="Umberto Eco" autocomplete="off" maxlength="100">', "c6") +
      field("nbPages", "Pages", '<input class="input input--num" id="nbPages" data-draft type="number" min="1" max="20000" placeholder="320" inputmode="numeric" required>', "c3") +
      field("nbChapters", "Chapters", '<input class="input input--num" id="nbChapters" data-draft type="number" min="1" max="500" placeholder="24" inputmode="numeric" required>', "c3") +
      field("nbAt", "Already on page", '<input class="input input--num" id="nbAt" data-draft type="number" min="0" max="20000" placeholder="0" inputmode="numeric">', "c3") +
      field("nbDone", "Chapters finished", '<input class="input input--num" id="nbDone" data-draft type="number" min="0" max="500" placeholder="0" inputmode="numeric">', "c3") +
      '</div><p class="hint">Leave the last two empty if you are starting from the beginning. You can change everything later.</p>' +
      '<button class="btn btn--primary" style="margin-top:16px">Add to my desk</button></form></details>';

    if (!open.length) return h;
    return h + '<div style="margin-top:24px">' + open.map(bookCard).join("") + '</div>';
  }

  function field(id, label, control, cls, hint) {
    return '<div class="field ' + (cls || "") + '"><label for="' + id + '">' + label + '</label>' + control +
      (hint ? '<p class="hint">' + hint + '</p>' : "") + '</div>';
  }

  function bookCard(b) {
    var done = doneChapters(b), id = b.id;
    var complete = done === b.totalChapters && b.pagesRead >= b.totalPages;
    var p = H.pace(S(), b);
    var chips = b.chapters.map(function (on, i) {
      return '<button class="chip' + (window.OXNOTES.has(b, i + 1) ? " chip--noted" : "") + '" aria-pressed="' + on + '" data-action="chapter" data-id="' + id + '" data-i="' + i +
        '" aria-label="Chapter ' + (i + 1) + '">' + (i + 1) + '</button>';
    }).join("");
    function edit(f, label, type, cls, extra) {
      return field("ed" + f + id, label, '<input class="input" id="ed' + f + id + '"' + (type === "number" ? ' type="number" min="1" inputmode="numeric"' : "") +
        ' value="' + esc(b[f]) + '" data-action="edit" data-id="' + id + '" data-f="' + f + '"' + (extra || "") + '>', cls);
    }

    return '<article class="book" id="book' + id + '">' + spine(b, "book__spine") + '<div class="book__body">' +
      '<h2>' + esc(b.title) + '</h2>' + (b.author ? '<p class="byline">' + esc(b.author) + '</p>' : '') +
      meter(pct(b.pagesRead, b.totalPages), false, Math.round(pct(b.pagesRead, b.totalPages)) + " percent read") + bookStatus(b) +
      (p && p.left ? '<p class="small" style="margin:6px 0 0">At ' + plural(Math.max(1, Math.round(p.perDay)), "page") + ' a day you will finish around ' +
        H.dateOf(p.finish).toLocaleDateString("en-GB", { day: "numeric", month: "long" }) + '.</p>' : "") +
      pageForm(b) + '<div class="row">' + chapterButton(b) + window.OXNOTES.buttons(b) + '</div>' + window.OXCARDS.ribbons(b) +
      (complete ? '<p class="ready">Every page and chapter is logged. Finish the book to put it in your library and open ' +
        plural(S().rules.collegesPerBook, "college") + '.</p>' : '') +

      '<details data-keep="ch' + id + '"' + (b.totalChapters <= 40 ? " open" : "") + '><summary>Chapters</summary><div class="chapters">' + chips + '</div>' +
      '<div class="row" style="margin-top:12px"><button class="btn btn--sm" data-action="allchapters" data-id="' + id + '">Mark all finished</button>' +
      '<button class="btn btn--sm" data-action="nochapters" data-id="' + id + '">Clear all</button></div></details>' +

      '<details data-keep="rv' + id + '"' + (b.review || b.rating ? " open" : "") + '><summary>Thoughts and rating</summary>' +
      '<label class="sr" for="rv' + id + '">Thoughts on ' + esc(b.title) + '</label>' +
      '<textarea class="textarea" id="rv' + id + '" data-action="review" data-id="' + id + '" maxlength="4000" placeholder="A line you want to keep, or what you made of it. Saved as you type.">' + esc(b.review) + '</textarea>' +
      '<div class="row" style="margin-top:8px"><span>Your rating</span>' + starPicker(b) + '</div></details>' +

      '<details data-keep="ed' + id + '"><summary>Edit details</summary><div class="formgrid" style="margin-top:10px">' +
      edit("title", "Title", "text", "c6", ' maxlength="140"') + edit("author", "Author", "text", "c6", ' maxlength="100"') +
      edit("totalPages", "Pages", "number", "c3", ' max="20000"') + edit("totalChapters", "Chapters", "number", "c3", ' max="500"') +
      '</div><p class="hint">Lowering the chapter count takes back the alumni those chapters introduced.</p></details>' +

      '<div class="book__foot"><button class="btn btn--sm" data-action="archive" data-id="' + id + '">Finish and move to library</button>' +
      '<button class="btn btn--sm btn--danger" data-action="delbook" data-id="' + id + '">Remove book</button></div>' +
      '</div></article>';
  }

  function starPicker(b) {
    var out = '<span class="stars">';
    for (var i = 1; i <= 5; i++) {
      out += '<button data-action="rate" data-id="' + b.id + '" data-v="' + i + '" aria-pressed="' + (i === b.rating) + '" aria-label="' + plural(i, "star") + '">' +
        (i <= b.rating ? "&#9733;" : "<i>&#9733;</i>") + '</button>';
    }
    return out + '</span>';
  }
  function stars(n) {
    var s = "";
    for (var i = 1; i <= 5; i++) s += i <= n ? "&#9733;" : "<i>&#9733;</i>";
    return '<span class="stars" role="img" aria-label="' + (n ? n + " out of 5" : "Not rated") + '">' + s + '</span>';
  }

  /* ============================================================
     LIBRARY
     ============================================================ */
  function viewLibrary(t) {
    var done = S().books.filter(function (b) { return b.archived; }).sort(function (a, b) {
      return new Date(b.finished || 0) - new Date(a.finished || 0);
    });
    var pages = 0; done.forEach(function (b) { pages += b.pagesRead; });
    var h = '<header class="pagehead"><h1>Library</h1><p>' + (done.length
      ? plural(done.length, "finished book") + ", " + plural(pages, "page") + " between them."
      : "Finished books live here, with your notes and rating.") + '</p></header>';
    if (!done.length) {
      return h + '<div class="empty">' + ox("hopeful") + '<h2>Your shelf is ready</h2><p>Finish a book in Reading and it takes its place here. ' +
        'Each one also opens ' + plural(S().rules.collegesPerBook, "college") + ' on the map.</p>' +
        '<button class="btn btn--primary" data-action="goto" data-to="reading">Go to Reading</button></div>';
    }
    return h + shelf(t, false) + '<div class="tomes">' + done.map(function (b) {
      return '<article class="tome" id="book' + b.id + '"><h2>' + esc(b.title) + '</h2>' +
        (b.author ? '<p class="byline">' + esc(b.author) + '</p>' : '') + (b.rating ? stars(b.rating) : "") +
        '<p class="tome__meta">' + plural(b.pagesRead, "page") + ', ' + plural(doneChapters(b), "chapter") +
        (b.finished ? '. Finished ' + longDate(b.finished) + '.' : '.') + '</p>' +
        (b.review ? '<blockquote>' + esc(b.review) + '</blockquote>' : '') +
        '<div class="row">' + window.OXNOTES.buttons(b).replace(/class="btn"/g, 'class="btn btn--sm"') + '<button class="btn btn--sm" data-action="unarchive" data-id="' + b.id + '">Reopen</button>' +
        '<button class="btn btn--sm btn--danger" data-action="delbook" data-id="' + b.id + '">Remove</button></div></article>';
    }).join("") + '</div>';
  }

  /* ============================================================
     ALUMNI
     ============================================================ */
  function seg(k, options) {
    return '<div class="seg">' + options.map(function (o) {
      return '<button data-action="filter" data-k="' + k + '" data-v="' + esc(o[0]) + '" aria-pressed="' + (filters[k] === o[0]) + '">' + esc(o[1]) + '</button>';
    }).join("") + '</div>';
  }

  function viewAlumni(t) {
    var parts = [["all", "Everyone"]], seen = {};
    ALUMNI.forEach(function (a) { if (!seen[a.part]) { seen[a.part] = 1; parts.push([a.part, a.part.split(",")[0]]); } });
    var n = S().granted.alumni.length;
    return '<header class="pagehead"><h1>Alumni</h1><p>' + (n ? "You have met " + num(n) + " of " + ALUMNI.length + ". " : "") +
      'Each chapter you finish introduces one person who studied at Oxford, chosen at random and never repeated.</p></header>' +
      '<div class="filters">' + seg("alumniShow", [["all", "All"], ["open", "Met"], ["locked", "Not yet"]]) + seg("alumni", parts) +
      '<label class="sr" for="findAlumni">Find by name</label><input class="input" id="findAlumni" type="search" placeholder="Find by name" value="' + esc(filters.alumniFind) + '"></div>' +
      '<div id="alumniGrid">' + alumniGrid() + '</div>';
  }

  function alumniGrid() {
    var q = filters.alumniFind.trim().toLowerCase(), reveal = S().prefs.revealLocked;
    var list = ALUMNI.filter(function (a) {
      var open = granted("alumni", a.id);
      if (filters.alumni !== "all" && a.part !== filters.alumni) return false;
      if (filters.alumniShow === "open" && !open || filters.alumniShow === "locked" && open) return false;
      return !q || ((open || reveal) && a.name.toLowerCase().indexOf(q) > -1);
    }).sort(function (a, b) { return granted("alumni", b.id) - granted("alumni", a.id) || a.id - b.id; });
    if (!list.length) {
      return '<div class="empty"><h2>No one here</h2><p>' + (q ? "Nobody you have met matches that name." :
        filters.alumniShow === "open" ? "Finish a chapter to meet the first." : "You have met everyone in this group.") + '</p></div>';
    }
    return '<div class="cards">' + list.map(function (a) {
      if (!granted("alumni", a.id)) {
        return '<div class="card card--locked"><span class="card__img">' + ICON.lock + '</span><span class="card__name">' +
          (reveal ? esc(a.name) : "Not met yet") + '</span></div>';
      }
      return '<button class="card" data-action="alumnus" data-id="' + a.id + '"><span class="card__img">' + portrait(a) +
        '</span><span class="card__name">' + esc(a.name) + '</span><span class="card__sub">' + esc(a.part.split(",")[0]) + '</span></button>';
    }).join("") + '</div>';
  }

  function openAlumnus(id) {
    var a = byId.alumni[id];
    if (!a || !granted("alumni", id)) return;
    var entry = S().log.filter(function (e) { return e.kind === "alumni" && e.ref === id; })[0];
    showModal('<div class="modal__body"><div class="plate"><div class="plate__pic">' + portrait(a) + '</div><div>' +
      '<h2>' + esc(a.name) + '</h2><p class="byline">' + esc(a.part) + '</p>' +
      (entry && entry.book ? '<p class="small" style="margin:8px 0 0">You met while reading ' + esc(entry.book) + '.</p>' : "") +
      '</div></div><div class="prose">' + md(a.body) + '</div></div>');
  }

  /* ============================================================
     COLLEGES
     ============================================================ */
  function viewColleges() {
    var open = S().granted.colleges.length, r = S().rules;
    var left = Math.ceil((COLLEGES.length - open) / r.collegesPerBook);
    return '<header class="pagehead"><h1>Colleges</h1><p>Each book you finish opens ' + plural(r.collegesPerBook, "college") + ' at its real place in the city. ' +
      (left > 0 ? plural(left, "more book", "more books") + " will open them all." : "All of them are open.") + '</p></header>' +
      '<div class="mapwrap"><div><div class="mapstage"><div class="maptools">' +
      '<button class="btn btn--icon" data-action="mapzoom" data-f="1.4" aria-label="Zoom in">+</button>' +
      '<button class="btn btn--icon" data-action="mapzoom" data-f="0.714" aria-label="Zoom out">&minus;</button>' +
      '<button class="btn btn--icon" data-action="mapreset" aria-label="Show the whole city">&#8634;</button>' +
      '<button class="btn btn--icon" data-action="mapnames" aria-label="College names" aria-pressed="' + window.OXMAP.showNames + '">Aa</button>' +
      '</div><div id="mapmount"></div></div>' +
      '<p class="hint">Drag to move, scroll or pinch to zoom. Map data &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors. ' +
      'See also the <a href="https://maps.ox.ac.uk/" target="_blank" rel="noopener noreferrer">University&rsquo;s own map</a>.</p></div>' +
      '<div>' + seg("colleges", [["all", "All " + COLLEGES.length], ["open", "Open " + open], ["locked", "Locked " + (COLLEGES.length - open)]]) +
      '<div class="maplist" data-scroll="colleges">' + collegeList() + '</div></div></div>';
  }

  function collegeList() {
    var open = COLLEGES.filter(function (c) { return granted("colleges", c.id); });
    var locked = COLLEGES.length - open.length, h = "";
    if (filters.colleges !== "locked") {
      h += open.map(function (c) {
        return '<button data-action="college" data-id="' + c.id + '"><b>' + esc(c.name) + '</b><small>Founded ' + esc(c.founded) + '. ' + esc(c.hook) + '</small></button>';
      }).join("");
      if (!open.length) h += '<p class="quiet" style="padding:12px 6px">Finish your first book to open the first colleges.</p>';
    }
    if (filters.colleges !== "open" && locked) h += '<p class="quiet" style="padding:12px 6px;border-top:1px solid var(--line)">' + plural(locked, "college") + ' still to open. They show as hollow rings on the map.</p>';
    return h;
  }

  function mountMap() {
    var isOpen = function (id) { return granted("colleges", id); };
    window.OXMAP.build($("#mapmount"), COLLEGES, isOpen, openCollege);
    window.OXMAP.refresh(isOpen, recentColleges);
  }

  function openCollege(id) {
    var c = byId.colleges[id];
    if (!c || !granted("colleges", id)) { toast("Finish a book to open more colleges"); return; }
    if (route === "colleges") window.OXMAP.setSelected(id, function (x) { return granted("colleges", x); });
    showModal('<div class="modal__body"><h2>' + esc(c.name) + '</h2><p class="byline">Founded ' + esc(c.founded) + '. ' + esc(c.hook) + '</p>' +
      '<div class="row" style="margin:16px 0 22px"><button class="btn btn--sm" data-action="mapfocus" data-id="' + c.id + '">Show on the map</button></div>' +
      '<div class="prose">' + md(c.body) + '</div></div>', "modal--wide",
      '<div class="modal__hero">' + (c.image ? '<img src="' + esc(c.image) + '" alt="' + esc(c.name) + '">' : letterPlate(c.name)) + '</div>');
  }

  /* ============================================================
     LECTURES
     ============================================================ */
  function viewLectures(t) {
    var r = S().rules, open = S().granted.videos.length, cats = [["all", "All"]], seen = {};
    VIDEOS.forEach(function (v) { if (!seen[v.cat]) { seen[v.cat] = 1; cats.push([v.cat, v.cat]); } });
    var gate = t.chapters < r.alumniCap
      ? "Lectures start once you have finished " + num(r.alumniCap) + " chapters. " + num(r.alumniCap - t.chapters) + " to go."
      : open < VIDEOS.length ? "You have " + num(open) + " of " + VIDEOS.length + ". Every " + r.chaptersPerVideo + " chapters opens another."
      : "All " + VIDEOS.length + " are open.";
    var list = VIDEOS.filter(function (v) { return filters.lectures === "all" || v.cat === filters.lectures; })
      .sort(function (a, b) { return granted("videos", b.id) - granted("videos", a.id) || a.id - b.id; });
    return '<header class="pagehead"><h1>Lectures</h1><p>' + gate + ' Videos load only when you press play.</p></header>' +
      '<div class="filters">' + seg("lectures", cats) + '</div><div class="lectures">' + list.map(function (v) {
        if (!granted("videos", v.id)) return '<div class="lecture lecture--locked"><div class="lecture__frame">' + ICON.lock + '</div><h3>Not open yet</h3></div>';
        return '<article class="lecture" data-v="' + v.id + '"><div class="lecture__frame"><button class="lecture__poster" data-action="play" data-id="' + v.id +
          '" style="background-image:url(https://i.ytimg.com/vi/' + v.yt + '/hqdefault.jpg)" aria-label="Play ' + esc(v.title) + '"><span>' + ICON.play + '</span></button></div>' +
          '<h3>' + esc(v.title) + '</h3><p class="small">' + esc(v.cat) + '</p></article>';
      }).join("") + '</div>';
  }

  function play(id) {
    var v = byId.videos[id], frame = $('.lecture[data-v="' + id + '"] .lecture__frame');
    if (!frame || !v) return;
    frame.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + v.yt + '?rel=0&autoplay=1" title="' + esc(v.title) +
      '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" ' +
      'referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>';
  }

  /* ============================================================
     SETTINGS
     ============================================================ */
  function viewSettings(t) {
    var r = S().rules, p = S().prefs, g = S().goals, ceiling = r.alumniCap + r.chaptersPerVideo * VIDEOS.length;
    function choice(k, label, options, hint) {
      return '<div class="field"><span class="label">' + label + '</span><div class="seg">' + options.map(function (o) {
        return '<button data-action="pref" data-k="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (p[k] === o[0]) + '">' + o[1] + '</button>';
      }).join("") + '</div>' + (hint ? '<p class="hint">' + hint + '</p>' : "") + '</div>';
    }
    function toggle(k, label, hint) {
      return '<label class="toggle"><input type="checkbox" id="pf' + k + '" data-action="pref" data-k="' + k + '"' + (p[k] ? " checked" : "") +
        '><span class="toggle__track"></span><span>' + label + '<small>' + hint + '</small></span></label>';
    }
    function rule(k, label, min, max, step, hint) {
      return field("ru" + k, label, '<input class="input input--num" id="ru' + k + '" type="number" min="' + min + '" max="' + max + '" step="' + step +
        '" value="' + r[k] + '" data-action="rule" data-k="' + k + '" inputmode="decimal">', "c4", hint);
    }
    function goal(k, label, max, hint) {
      return field("go" + k, label, '<input class="input input--num" id="go' + k + '" type="number" min="1" max="' + max + '" value="' + g[k] +
        '" data-action="goal" data-k="' + k + '" inputmode="numeric">', "c4", hint);
    }

    return '<header class="pagehead"><h1>Settings</h1><p>Changes apply straight away.</p></header><div class="settings">' +
      '<section class="sheet"><h2>You and your goals</h2><div class="formgrid">' +
      field("setName", "Your name", '<input class="input" id="setName" value="' + esc(S().reader) + '" data-action="name" maxlength="60" autocomplete="given-name">', "c4") +
      goal("dailyPages", "Pages a day", 2000, "Used for the daily ring and the reading calendar.") +
      goal("booksPerYear", "Books a year", 500, "Shown on the Progress tab.") + '</div></section>' +

      window.OXLIBRARY.settings() + '<section class="sheet" data-account-card></section>' +

      '<section class="sheet"><h2>Comfort</h2><div class="choices"><div>' +
      choice("theme", "Light", [["day", "Daylight"], ["night", "Lamplight"]].concat(window.OXCARDS.owned("owl") ? [["moon", "Moonlight"]] : [], window.OXCARDS.owned("stargazer") ? [["aurora", "Northern lights"]] : [], [["auto", "Match device"]])) + '</div><div>' +
      choice("textSize", "Text size", [["standard", "Standard"], ["large", "Large"]]) + '</div><div>' +
      choice("motion", "Movement", [["full", "Normal"], ["calm", "None"]]) + '</div></div><div style="margin-top:14px">' +
      toggle("ceremonies", "Celebrate each unlock", "Shows a portrait or college when you earn one. Turn off for a small note instead.") +
      toggle("revealLocked", "Show the names of alumni you have not met", "Off keeps the draw a surprise.") +
      toggle("confirmDelete", "Ask before removing a book", "Removing a book takes back what its chapters unlocked.") + '</div></section>' +

      '<section class="sheet"><h2>Rules of the game</h2><p class="quiet">Unlocks are worked out from your totals, so changing a rule never loses your reading.</p><div class="formgrid">' +
      rule("pageBoost", "Gain per page (%)", 0.01, 5, 0.01, "Full standing takes " + num(OX.pagesForFullStanding(r)) + " pages.") +
      rule("booksToWin", "Books to reach first place", 1, 100, 1, "Finish this many and Oxford leads the world.") +
      rule("collegesPerBook", "Colleges per book", 1, 10, 1, "There are " + COLLEGES.length + " colleges.") +
      rule("alumniCap", "Alumni to meet", 1, ALUMNI.length, 1, "One per chapter, up to " + ALUMNI.length + ".") +
      rule("chaptersPerVideo", "Chapters per lecture", 1, 20, 1, "Counts once every alumnus is met.") +
      rule("bonusPerChapter", "Bonus per extra chapter (%)", 0, 25, 0.5, "For chapters past " + num(ceiling) + ".") +
      '</div><button class="btn btn--sm" style="margin-top:18px" data-action="defaults">Restore the default rules</button></section>' +

      '<section class="sheet"><h2>Your data</h2><p>' + (OX.store.persists
        ? (window.OXACCOUNT.signedIn() ? "Your register is saved in this browser and in your account." : "Your register is saved in this browser only. Sign in to keep it on every device, or export a copy now and then.")
        : "<strong>This browser is blocking storage</strong>, so your register lasts only until you close this tab. Export it first.") + '</p>' +
      '<div class="row"><button class="btn" data-action="export">Export a copy</button>' +
      '<label class="btn" tabindex="0" role="button" id="importLabel">Import a copy<input type="file" accept="application/json,.json" id="importFile" hidden></label>' +
      '<button class="btn btn--danger" data-action="reset">Erase everything</button></div>' +
      '<dl class="facts"><dt>Started</dt><dd>' + longDate(S().matriculated) + '</dd><dt>Logged</dt><dd>' + plural(t.pages, "page") + ", " +
      plural(t.chapters, "chapter") + ", " + plural(t.booksDone, "finished book") + '</dd></dl></section>' +

      '<section class="sheet"><h2>About</h2><p>An unofficial fan project by Billy Christopher. It is not affiliated with or endorsed by the University of Oxford. ' +
      'The University&rsquo;s name and logo belong to the University.</p>' +
      '<p class="quiet">The ox, Clasp, Wren, Ding, Madam Thorne, the cards and the growing city were made for this site with ChatGPT.</p>' +
      '<p class="quiet">There are no adverts and no analytics. If you create an account, your email and register are stored with Google Firebase so your devices can share them, and you can delete both above.</p>' +
      '<p class="quiet">Lectures play from YouTube in its privacy-enhanced player. Map data &copy; OpenStreetMap contributors.</p></section></div>';
  }

  /* ============================================================
     DIALOGS
     ============================================================ */
  // hold the page still behind a dialog without the layout jumping sideways
  function lock(on) {
    var b = document.body.style;
    if (on && b.overflow === "hidden") return;
    b.paddingRight = on ? (window.innerWidth - document.documentElement.clientWidth) + "px" : "";
    b.overflow = on ? "hidden" : "";
  }

  function showModal(inner, cls, hero) {
    var scrim = $("#scrim");
    if (scrim.hidden) opener = focusKey(document.activeElement) || opener;
    scrim.innerHTML = '<div class="modal ' + (cls || "") + '" role="dialog" aria-modal="true">' +
      '<div class="modal__bar"><button class="modal__close" data-action="closemodal" aria-label="Close">&times;</button></div>' + (hero || "") + inner + '</div>';
    scrim.hidden = false;
    lock(true);
    var h = $("h2", scrim);
    if (h) { h.id = "dlgTitle"; $(".modal", scrim).setAttribute("aria-labelledby", "dlgTitle"); }
    $(".modal__close", scrim).focus();
  }
  function closeModal() {
    var was = !$("#scrim").hidden;
    $("#scrim").hidden = true; $("#scrim").innerHTML = "";
    lock(false);
    var el = opener && $(opener); opener = null;
    if (el) el.focus({ preventScroll: true });
    if (was) window.OXACCOUNT.closed();
  }

  function clearUndo() { $$("#toasts button").forEach(function (b) { b.parentNode.remove(); }); }

  var pending = null;
  function ask(title, text, label, fn) {
    pending = fn;
    showModal('<div class="modal__body"><h2 style="font-size:1.5rem">' + esc(title) + '</h2><p class="quiet" style="margin:10px 0 20px">' + esc(text) +
      '</p><div class="row"><button class="btn btn--primary" data-action="confirmed">' + esc(label) + '</button>' +
      '<button class="btn" data-action="closemodal">Cancel</button></div></div>', "modal--small");
  }

  function trap(box, e) {
    var f = $$("button, a[href], input, textarea, iframe", box).filter(function (x) { return x.offsetParent; });
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { f[f.length - 1].focus(); e.preventDefault(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { f[0].focus(); e.preventDefault(); }
  }

  /* ---------------------------------------------------------- unlock moments */
  function announce(fresh) {
    if (!fresh.length) return false;
    var by = { alumni: [], videos: [], colleges: [] };
    fresh.forEach(function (e) { by[e.kind].push(e.ref); });
    if (by.colleges.length) recentColleges = by.colleges;
    if (!S().prefs.ceremonies) return false;
    // finishing a chapter shows one person; ticking twenty shows one group
    Object.keys(by).forEach(function (kind) {
      if (kind !== "colleges" && by[kind].length <= 2) by[kind].forEach(function (id) { ceremonyQueue.push({ kind: kind, refs: [id] }); });
      else if (by[kind].length) ceremonyQueue.push({ kind: kind, refs: by[kind] });
    });
    nextCeremony();
    return true;
  }

  function unlockedText(fresh) {
    var a = fresh.filter(function (e) { return e.kind === "alumni"; });
    if (a.length === 1) return " You met " + byId.alumni[a[0].ref].name + ".";
    if (a.length) return " You met " + a.length + " alumni.";
    return fresh.length ? " Something new is open." : "";
  }

  function nextButton() {
    return '<button class="btn btn--primary" data-action="cernext">' + (ceremonyQueue.length ? "Next" : "Keep reading") + '</button>';
  }

  function nextCeremony() {
    var cer = $("#ceremony"), e = ceremonyQueue.shift();
    if (!e) {
      cer.hidden = true; cer.innerHTML = ""; lock(false);
      var back = opener && $(opener); opener = null;
      if (back) back.focus({ preventScroll: true });
      return;
    }
    if (cer.hidden) opener = focusKey(document.activeElement);
    var next = nextButton();
    var x = byId[e.kind] && byId[e.kind][(e.refs || [])[0]], h;
    if (e.kind === "victory") {
      h = '<div class="seal seal--wide">' + ox("cheering") + '<h2>Oxford is the best university in the world</h2>' +
        '<p>' + e.text + ' Thank you for reading.</p><div class="row">' + next + '</div></div>';
    } else if (e.kind === "book") {
      h = '<div class="seal">' + ox("books") + '<h2>You finished ' + esc(e.title) + '</h2><p>' + e.text + '</p><div class="row">' + next + '</div></div>';
    } else if (e.kind === "paid" || e.kind === "kept") {
      h = window.OXLIBRARY.moment(e.kind, e.days) + '<div class="row">' + next + '</div></div>';
    } else if (e.kind === "card") {
      h = window.OXCARDS.sealed(e.id);
    } else if (e.kind === "city") {
      h = '<div class="seal seal--wide"><div class="grow">' + cityImg(e.to - 1, "grow__was") + cityImg(e.to, "grow__now") + '</div><h2>' + CITY[e.to].name +
        '</h2><p>Your reading is building something.</p><div class="row">' + next + '</div></div>';
    } else if (e.kind === "alumni" && e.refs.length === 1) {
      h = '<div class="seal"><h2>' + esc(x.name) + '</h2><p>joins the alumni you have met</p><div class="seal__pic">' + portrait(x) + '</div><div class="row">' + next +
        '<button class="btn" data-action="cerread" data-id="' + x.id + '">Read their story</button></div></div>';
    } else if (e.kind === "alumni") {
      h = '<div class="seal seal--wide"><h2>You met ' + e.refs.length + ' alumni</h2><div class="seal__many">' + e.refs.map(function (id) {
        return '<span title="' + esc(byId.alumni[id].name) + '">' + portrait(byId.alumni[id]) + '</span>';
      }).join("") + '</div><div class="row">' + next + '<button class="btn" data-action="cergo" data-to="alumni">Meet them</button></div></div>';
    } else if (e.kind === "videos") {
      h = '<div class="seal"><h2>' + (e.refs.length === 1 ? "A new lecture is open" : e.refs.length + " new lectures are open") + '</h2><div class="seal__pic seal__pic--film">' +
        '<img src="https://i.ytimg.com/vi/' + x.yt + '/hqdefault.jpg" alt=""></div><p>' + esc(x.title) + '</p><div class="row">' + next +
        '<button class="btn" data-action="cergo" data-to="lectures">Watch it</button></div></div>';
    } else {
      h = '<div class="seal"><h2>' + plural(e.refs.length, "college is", "colleges are") + ' open</h2><ul class="plain">' + e.refs.map(function (id) {
        var c = byId.colleges[id];
        return '<li><b>' + esc(c.name) + '</b><small>' + esc(c.hook) + '</small></li>';
      }).join("") + '</ul><div class="row">' + next + '<button class="btn" data-action="cergo" data-to="colleges">See the map</button></div></div>';
    }
    cer.innerHTML = h; cer.hidden = false;
    lock(true);
    $(".btn--primary", cer).focus();
  }

  function endCeremony() { ceremonyQueue.length = 0; nextCeremony(); }

  /* ============================================================
     CHANGES
     Every change takes a snapshot first, so one Undo puts back the
     pages, the history and the unlocks together.
     ============================================================ */
  function change(message, book, fn) {
    var before = JSON.stringify(S());
    fn();
    if (book && OX.getBook(book.id)) H.settle(S(), book, H.today());
    var pages = H.day(S(), H.today()).pages, held = JSON.parse(before);
    // reading today after a gap: passes step in before anything is counted
    var spent = 0, owed = H.streaks(held).owed;
    if (H.streaks(S()).today && !H.streaks(held).today) { spent = H.useRest(held); S().rest = held.rest.slice(); }
    var then = H.streaks(held), nowS = H.streaks(S()), paid = owed && !nowS.owed && nowS.today && S().law.since === held.law.since;
    var kept = nowS.week.result === "kept" && then.week.result !== "kept" && nowS.today;
    var fresh = OX.sync(book ? { bookTitle: book.title } : null);
    var cards = S().cards.filter(function (c) { return !held.cards.some(function (x) { return x.id === c.id; }); });
    if (JSON.stringify(S()) === before) return;
    OX.save();
    render();
    if (S().prefs.ceremonies) {
      if (paid) ceremonyQueue.push({ kind: "paid" });
      if (kept) ceremonyQueue.push({ kind: "kept", days: nowS.week.promise.days });
    }
    if (S().prefs.ceremonies) cards.forEach(function (c) { ceremonyQueue.push({ kind: "card", id: c.id }); });
    if (!announce(fresh) && ceremonyQueue.length && (cards.length || paid || kept) && $("#ceremony").hidden) nextCeremony();
    var goal = S().goals.dailyPages, met = pages >= goal && H.day(held, H.today()).pages < goal;
    if (met) window.OXCARDS.lap();
    if (paid) message += " Fine paid in full.";
    else if (spent) message += spent === 1 ? " A Rest Day pass covered your missed day." : " " + spent + " Rest Day passes covered your missed days.";
    else if (nowS.owed && nowS.owed < owed) message += " " + plural(nowS.owed, "page") + " left to pay.";
    else if (met) message += " Goal met!";
    if (message) toast(message + (S().prefs.ceremonies ? "" : unlockedText(fresh) + (cards.length ? " A Reader's Card is waiting." : "")), function () {
      OX.state = JSON.parse(before);
      OX.save(); endCeremony(); applyPrefs(); render(); toast("Undone");
    });
  }

  function setPages(book, v) {
    var to = Math.max(0, Math.min(book.totalPages, Math.round(v) || 0)), diff = to - book.pagesRead;
    change(diff > 0 ? "Logged " + plural(diff, "page") + "." : "Now on page " + num(to) + ".", book, function () { book.pagesRead = to; });
  }

  function finishChapter(book, i) {
    book.chapters[i] = true;
    // finishing a chapter means its pages were read, if the page count is behind
    var implied = Math.round(((i + 1) / book.totalChapters) * book.totalPages);
    if (implied > book.pagesRead) book.pagesRead = Math.min(book.totalPages, implied);
  }

  function archive(book) {
    var done = doneChapters(book) === book.totalChapters && book.pagesRead >= book.totalPages;
    function run() {
      var had = OX.totals().booksDone, was = cityStage(had), now = cityStage(had + 1);
      if (S().prefs.ceremonies) {
        ceremonyQueue.push({ kind: "book", title: book.title, text: plural(book.pagesRead, "page") + " and " + plural(doneChapters(book), "chapter") + ". That makes " + plural(had + 1, "finished book") + "." });
        if (now > was) ceremonyQueue.push({ kind: "city", to: now });
      }
      change("Moved to your library.", book, function () { book.archived = true; book.finished = new Date().toISOString(); });
      if (ceremonyQueue.length && $("#ceremony").hidden) nextCeremony();
      var t = OX.totals();
      if (t.booksDone >= S().rules.booksToWin && !S().seenVictory) {
        S().seenVictory = true; OX.save();
        ceremonyQueue.push({ kind: "victory", text: plural(t.booksDone, "book") + ", " + plural(t.pages, "page") + " and " + plural(t.chapters, "chapter") + "." });
        if ($("#ceremony").hidden) nextCeremony();
      }
    }
    if (done) run();
    else ask("Finish " + book.title + "?", "You have logged " + num(book.pagesRead) + " of " + plural(book.totalPages, "page") + " and " +
      doneChapters(book) + " of " + plural(book.totalChapters, "chapter") + ". It will go to your library with those numbers.", "Finish it", run);
  }

  /* ============================================================
     EVENTS
     ============================================================ */
  function onClick(e) {
    var el = e.target.closest("[data-action]");
    if (!el || /^(INPUT|TEXTAREA)$/.test(el.tagName)) return;
    var act = el.dataset.action, id = +el.dataset.id, book = id ? OX.getBook(id) : null;
    if (window.OXPROGRESS.click(act, el) || window.OXCARDS.click(act, el) || window.OXLIBRARY.click(act, el) || window.OXNOTES.click(act, el) || window.OXACCOUNT.click(act, el)) return;

    switch (act) {
      case "goto": if (!$("#scrim").hidden) { opener = null; closeModal(); } go(el.dataset.to); break;
      case "more":
        var t = OX.totals();
        showModal('<div class="modal__body"><h2>More</h2><div class="sheetnav" style="margin-top:12px">' +
          Object.keys(VIEWS).filter(function (k) { return VIEWS[k].extra; }).map(function (k) { return navItem(k, t).replace("nav__item--extra", ""); }).join("") +
          '<button class="nav__item" data-action="account" data-sync="full"></button>' +
          '<button class="nav__item" data-action="themequick">' + $("#themeQuick").innerHTML + '</button></div></div>', "modal--small");
        window.OXACCOUNT.paint();
        break;
      case "closemodal": pending = null; closeModal(); break;
      case "confirmed": { var fn = pending; pending = null; closeModal(); if (fn) fn(); break; }

      case "addfirst": go("reading"); $(".adder").open = true; $("#nbTitle").focus(); break;
      case "openbook":
        if (book) {
          go(book.archived ? "library" : "reading");
          $("#book" + id).scrollIntoView({ block: "start" });
        }
        break;

      case "pages": if (book) setPages(book, book.pagesRead + (+el.dataset.delta)); break;
      case "chapter":
        if (book) {
          var i = +el.dataset.i;
          change(book.chapters[i] ? "Chapter " + (i + 1) + " unmarked." : "Chapter " + (i + 1) + " finished.", book, function () { book.chapters[i] = !book.chapters[i]; });
        }
        break;
      case "nextchapter":
        if (book) {
          var n = book.chapters.indexOf(false);
          if (n > -1) change("Chapter " + (n + 1) + " finished.", book, function () { finishChapter(book, n); });
        }
        break;
      case "allchapters":
        if (book) change("All chapters finished.", book, function () { finishChapter(book, book.totalChapters - 1); book.chapters = book.chapters.map(function () { return true; }); });
        break;
      case "nochapters":
        if (book) change("Chapters cleared.", book, function () { book.chapters = book.chapters.map(function () { return false; }); });
        break;
      case "rate": if (book) { book.rating = book.rating === +el.dataset.v ? 0 : +el.dataset.v; OX.save(); render(); } break;

      case "archive": if (book) archive(book); break;
      case "unarchive": if (book) change("Back on your desk.", book, function () { book.archived = false; book.finished = null; }); break;
      case "delbook":
        if (book) {
          var remove = function () { change("Removed " + book.title + ".", null, function () { OX.removeBook(id); }); };
          if (S().prefs.confirmDelete) ask("Remove " + book.title + "?", "Its pages, notebook and reading history go with it, along with whatever its chapters unlocked.", "Remove it", remove);
          else remove();
        }
        break;

      case "alumnus": openAlumnus(id); break;
      case "college": openCollege(id); break;
      case "city": openCity(+el.dataset.i); break;
      case "lecture": go("lectures"); { var card = $('.lecture[data-v="' + id + '"]'); if (card) card.scrollIntoView({ block: "center" }); } break;
      case "play": play(id); break;
      case "filter": filters[el.dataset.k] = el.dataset.v; render(); break;

      case "mapzoom": window.OXMAP.zoomBy(+el.dataset.f); break;
      case "mapreset": window.OXMAP.reset(); break;
      case "mapnames":
        window.OXMAP.setShowNames(!window.OXMAP.showNames, function (x) { return granted("colleges", x); });
        el.setAttribute("aria-pressed", window.OXMAP.showNames);
        break;
      case "mapfocus": {
        var c = byId.colleges[id];
        opener = null; closeModal();
        if (route !== "colleges") go("colleges");
        window.OXMAP.focusOn(c.lat, c.lng, 4);
        $(".mapstage").scrollIntoView({ block: "center" });
        break;
      }

      case "themequick": if (!$("#scrim").hidden) closeModal(); S().prefs.theme = document.documentElement.dataset.theme === "night" ? "day" : "night"; applyPrefs(); OX.save(); render(); break;
      case "pref": S().prefs[el.dataset.k] = el.dataset.v; applyPrefs(); OX.save(); render(); break;
      case "defaults": change("Default rules restored.", null, function () { S().rules = Object.assign({}, OX.DEFAULT_RULES); }); break;

      case "export": download("oxford-register-" + H.today() + ".json", "application/json", JSON.stringify(S(), null, 2)); toast("Copy exported"); break;
      case "reset":
        ask("Erase everything?", "This deletes every book, note and unlock " + (window.OXACCOUNT.signedIn() ? "here, in your account and on your other devices" : "in this browser") + ". It cannot be undone, so export a copy first if you might want it back.", "Erase it all", function () {
          OX.store.clear(); OX.state = OX.freshState(); OX.save(); applyPrefs(); go("register"); toast("Your register is empty");
        });
        break;

      case "cernext": nextCeremony(); break;
      case "cergo": opener = null; endCeremony(); go(el.dataset.to); break;
      case "cerread": opener = null; endCeremony(); openAlumnus(id); break;
    }
  }

  function onChange(e) {
    var el = e.target, act = el.dataset.action, k = el.dataset.k;
    var book = el.dataset.id ? OX.getBook(+el.dataset.id) : null;
    if (el.id === "importFile") { if (el.files[0]) importData(el.files[0]); return; }

    if (window.OXLIBRARY.toggled(el) || window.OXNOTES.change(el)) return;
    if (act === "setpages" && book) {
      if (el.value.trim() === "") { el.value = book.pagesRead; return; }
      setPages(book, +el.value);
    } else if (act === "edit" && book) {
      var f = el.dataset.f;
      change("Saved.", book, function () {
        if (f === "title") {
          var was = book.title;
          book.title = el.value.trim().slice(0, 140) || was;
          S().log.forEach(function (x) { if (x.book === was) x.book = book.title; });
        } else if (f === "author") book.author = el.value.trim().slice(0, 100);
        else if (f === "totalPages") {
          book.totalPages = Math.max(1, Math.min(20000, parseInt(el.value, 10) || book.totalPages));
          book.pagesRead = Math.min(book.pagesRead, book.totalPages);
        } else if (f === "totalChapters") OX.resizeChapters(book, Math.min(500, parseInt(el.value, 10) || book.totalChapters));
      });
    } else if (act === "rule") {
      var lim = { pageBoost: [0.01, 5], bonusPerChapter: [0, 25], alumniCap: [1, ALUMNI.length], chaptersPerVideo: [1, 20], collegesPerBook: [1, 10], booksToWin: [1, 100] }[k];
      var v = parseFloat(el.value);
      if (isNaN(v)) { render(); return; }
      v = Math.min(lim[1], Math.max(lim[0], v));
      if (k !== "pageBoost" && k !== "bonusPerChapter") v = Math.round(v);
      change("Rule updated.", null, function () { S().rules[k] = v; });
    } else if (act === "goal") {
      var g = parseInt(el.value, 10);
      if (g > 0) { S().goals[k] = Math.min(+el.max, g); OX.save(); toast("Goal saved"); }
      render();
    } else if (act === "name") {
      S().reader = el.value.trim().slice(0, 60); OX.save(); toast("Name saved");
    } else if (act === "pref" && el.type === "checkbox") {
      S().prefs[k] = el.checked; OX.save(); render();
    }
  }

  function onInput(e) {
    var el = e.target;
    if (window.OXNOTES.input(el)) return;
    if (el.dataset.action === "review") {
      var book = OX.getBook(+el.dataset.id);
      if (book) { book.review = el.value.slice(0, 4000); OX.save(); }
    } else if (el.id === "findAlumni") {
      filters.alumniFind = el.value;
      $("#alumniGrid").innerHTML = alumniGrid();
    }
  }

  function onSubmit(e) {
    var form = e.target.dataset.form;
    if (!form) return;
    e.preventDefault();
    if (form === "sign") {
      S().reader = $("#readerName").value.trim().slice(0, 60);
      OX.save(); render();
      if (S().reader) toast("Welcome, " + S().reader);
    } else if (form === "addbook") {
      var val = function (id) { return parseInt($("#" + id).value, 10) || 0; };
      var title = $("#nbTitle").value.trim();
      if (!title) { $("#nbTitle").focus(); toast("Give the book a title"); return; }
      var chapters = Math.min(500, Math.max(1, val("nbChapters")));
      var book;
      var fields = {
        title: title.slice(0, 140), author: $("#nbAuthor").value.trim().slice(0, 100),
        totalPages: Math.min(20000, Math.max(1, val("nbPages"))), totalChapters: chapters,
        pagesRead: val("nbAt"), chaptersDone: Math.min(chapters, Math.max(0, val("nbDone")))
      };
      $$("[data-draft]", e.target).forEach(function (i) { i.value = ""; });
      $(".adder").open = false;
      change("Added " + fields.title + ".", null, function () { book = OX.addBook(fields); });
      var card = $("#book" + book.id);
      if (card) card.scrollIntoView({ block: "start" });
    } else if (!window.OXNOTES.submit(form, e.target) && !window.OXLIBRARY.submit(form) && !window.OXACCOUNT.submit(form)) window.OXPROGRESS.submit(form);
  }

  /* ---------------------------------------------------------- files */
  function download(name, type, text) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: type }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  function importData(file) {
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var before = JSON.stringify(S());
        OX.state = OX.adopt(JSON.parse(fr.result));
        OX.sync(); OX.save(); applyPrefs(); go("register");
        toast("Copy imported.", function () { OX.state = JSON.parse(before); OX.save(); applyPrefs(); render(); toast("Undone"); });
      } catch (err) { toast("That file is not an exported register"); }
    };
    fr.readAsText(file);
  }

  /* ---------------------------------------------------------- preferences */
  var dark = window.matchMedia("(prefers-color-scheme: dark)");
  function applyPrefs() {
    var p = S().prefs, root = document.documentElement;
    root.dataset.moon = p.theme === "moon" ? "1" : p.theme === "aurora" ? "2" : "0";
    root.dataset.theme = p.theme === "night" || p.theme === "moon" || p.theme === "aurora" || (p.theme === "auto" && dark.matches) ? "night" : "day";
    root.dataset.motion = p.motion;
    root.dataset.text = p.textSize;
    $('meta[name="theme-color"]').setAttribute("content", root.dataset.theme === "night" ? "#142739" : "#FBFCFA");
  }

  /* ============================================================
     BOOT
     ============================================================ */
  function boot() {
    OX.load(); OX.sync(); OX.save(); applyPrefs();
    document.addEventListener("click", onClick);
    document.addEventListener("change", onChange);
    document.addEventListener("input", onInput);
    document.addEventListener("submit", onSubmit);
    $("#scrim").addEventListener("click", function (e) { if (e.target.id === "scrim") { pending = null; closeModal(); } });
    document.addEventListener("keydown", function (e) {
      var cer = $("#ceremony"), scrim = $("#scrim"), top = !cer.hidden ? cer : !scrim.hidden ? scrim : null;
      if (e.key === "Escape" && top) { if (top === cer) nextCeremony(); else { pending = null; closeModal(); } }
      else if (e.key === "Tab" && top) trap(top, e);
      else if ((e.key === "Enter" || e.key === " ") && e.target.id === "importLabel") { e.preventDefault(); $("#importFile").click(); }
    });
    window.addEventListener("hashchange", function () { go(location.hash.slice(1) || "register"); });
    window.addEventListener("popstate", function () { go(location.hash.slice(1) || "register"); });
    if (dark.addEventListener) dark.addEventListener("change", function () { applyPrefs(); render(); });
    // another tab of the register saved: pick its state up instead of overwriting it
    window.addEventListener("storage", function (e) { if (e.newValue && e.key === OX.KEY) { OX.load(); applyPrefs(); render(); } });

    read(location.hash.slice(1));
    render(true);
    window.OXACCOUNT.boot();
  }

  window.OXUI = {
    $: $, $$: $$, esc: esc, num: num, plural: plural, pct: pct, meter: meter, ring: ring, weekDots: weekDots,
    stars: stars, thumb: thumb, icons: ICON, byId: byId, toast: toast, change: change, render: render, download: download,
    portrait: portrait, spine: spine, go: go, cloth: CLOTH, nextButton: nextButton,
    stopCeremony: function () { if (!$("#ceremony").hidden) { opener = null; endCeremony(); } },
    leaveModal: function () { if (!$("#scrim").hidden) { opener = null; closeModal(); } },
    setTheme: function (t) { S().prefs.theme = t; applyPrefs(); OX.save(); render(); },
    ox: ox, city: CITY, cityAt: cityAt, cityStage: cityStage, cityImg: cityImg, modal: showModal, closeModal: closeModal, clearUndo: clearUndo, openBooks: openBooks, doneChapters: doneChapters, longDate: longDate, field: field
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
