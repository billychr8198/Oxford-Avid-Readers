/* ============================================================
   cards.js: Reader's Cards and the characters who hand them out

     Clasp  the chained book: one link breaks for each day of a streak
     Wren   her jar fills with letters as today's pages add up
     Ding   the bell: the evening nudge, and a lap of honour at the goal

   The rules for streaks, passes and earning live in history.js.
   ============================================================ */
(function () {
  "use strict";

  var OX = window.OX, H = window.OXHISTORY, U = window.OXUI;
  var S = function () { return OX.state; };
  var $ = U.$, esc = U.esc, num = U.num, plural = U.plural;

  /* ---------------------------------------------------------- the cast */
  var SIZE = {
    "clasp-chained": [383, 560], "clasp-hopeful": [384, 560], "clasp-free": [540, 560],
    "ding-running": [510, 560], "ding-waiting": [401, 560],
    "wren-dim": [275, 560], "wren-glow": [276, 560], "wren-dazzling": [433, 560],
    "thorne-stern": [261, 640], "thorne-pleased": [271, 640]
  };
  function pal(name, cls) {
    return '<img class="ox ' + (cls || "") + '" src="assets/story/' + name + '.webp" alt="" width="' + SIZE[name][0] + '" height="' + SIZE[name][1] + '">';
  }

  /* A line stays put for the day; tapping the character brings the next. */
  var taps = {};
  function line(who, list) {
    if (owned("storyteller") && EXTRA[who]) list = list.concat(EXTRA[who]);
    var n = H.span("2026-01-01", H.today()) + (taps[who] || 0);
    return list[((n % list.length) + list.length) % list.length];
  }

  var CLASP = [
    ["Seven links. Seven days. I am not holding my breath. I have no lungs.", "They chained me so nobody would steal me. Nobody has tried in years.", "Read a page. Just one. I'll pretend not to notice."],
    ["Hm. A link. Probably rust.", "One down. Beginner's luck.", "I felt that. Do it again tomorrow."],
    ["Two! I mean, two. How ordinary.", "You came back. People say they will, you know.", "Is it draughty in here, or am I nearly loose?"],
    ["Three links gone. I am not smiling. That's a crease.", "I've started stretching. For no reason.", "Don't make this emotional. Read."],
    ["Only three left! I may have hummed a little.", "I can see the window from here. There's a window!", "Past halfway. You're rather good at this."],
    ["Two links. I've planned what I'll say when I'm out.", "Tell no one, but you're my favourite reader.", "I can feel my pages breathing."],
    ["One link! One! Come back tomorrow, I beg you.", "I shan't sleep. Books don't, but still.", "Tomorrow I see the outside. Bring biscuits."],
    ["FREE! Look at my pages! They go all the way through!", "I knew you'd do it. I said so. Quietly. To myself.", "Let's do it again. I'll fetch the chain."]
  ];
  /* when days have been missed, by how many */
  var CLASP_CROSS = [
    ["One day. I counted.", "A day off, was it? The chain noticed.", "I left a light on. You did not come."],
    ["Two days. I've started talking to the shelf.", "Dust. On ME.", "I had plans for that window."],
    ["Oh. It's you. I'd composed a rather sad poem.", "Still here. Still chained. Still, somehow, hoping.", "Say nothing. Just open a book."]
  ];
  /* gifts of The Storyteller */
  var EXTRA = {
    clasp: ["I was once read by candlelight in a single night. I still think about it.", "My first owner wrote 'dull' in my margin. My second crossed it out.", "I'm not old. I'm a first edition."],
    wren: ["I once dropped the jar. We were finding vowels for weeks.", "The letter Q is the hardest to catch. It never travels alone.", "I read the last page first, once. I apologised to the book."],
    ding: ["I have a cousin in a clock tower. Very high opinion of himself.", "I stopped once, for a sneeze. Nobody wrote that down."],
    thorne: ["I was fined myself once. Two weeks. A novel. No regrets.", "Between us, I keep a biscuit tin behind the encyclopaedias."]
  };
  var TALES = [
    ["The Night the Shelves Moved", "Wren swears that on the longest night of the year, the library shelves shuffle one place to the left. She sat up to see it, with her jar and a flask of tea.\n\nAt three in the morning there was a sigh, a creak, and a great soft scraping. In the morning everything was where it should be. But a book of poems that nobody had borrowed in ninety years was lying open on her desk.\n\nShe read it twice. She has never told anyone which page it was open at."],
    ["How Clasp Got His Chain", "Clasp was chained because he was precious, and he was proud of it for about a week.\n\nThen a small boy came in from the rain, looked at every book on the shelf, and put out his hand for Clasp. The chain was too short to reach the reading bench. So the boy sat on the floor beneath the shelf, in a puddle, and read standing up when his legs went numb.\n\nHe came back for seven days. On the last day, the old librarian unlocked the chain herself. Clasp has been fond of the number seven ever since."],
    ["Madam Thorne's Overdue Book", "There is one unpaid fine in Madam Thorne's ledger. It is forty-one years old, and it is hers.\n\nShe borrowed a book about a lighthouse the week she started work, and could not bear to finish it. So she did not. Each year she reads one page, on her birthday, and puts it back in the drawer.\n\nThere are three pages left. She says the fine will be paid in full. She is just in no hurry about it."]
  ];

  var WREN = {
    dim: ["Every page puts a letter in my jar. It's a little dark in here.", "No flames in the library. So we make our own light.", "Start small. Even one page glows.", "Somebody in your book is waiting for you to turn up."],
    glow: ["There it goes. Can you feel it getting warmer?", "Lovely. A few more and I can read by this.", "You could stop here. But you're curious, aren't you?"],
    dazzling: ["Look at it! You did that. With your eyes!", "Goal met. The whole staircase is lit up.", "I'll carry this light down to the reading room. Well done."]
  };

  function say(who, text) {
    return '<p class="speech" id="say-' + who + '">' + text + '</p>';
  }

  /* ---------------------------------------------------------- today's companion */
  function today(pages) {
    var s = H.streaks(S()), goal = S().goals.dailyPages, img, text;
    if (s.saved && !s.owed) {
      img = U.ox("lantern");
      text = "Your streak is safe at " + plural(s.saved.run, "day") + ". Read today and " + plural(s.saved.days.length, "Rest Day pass covers", "Rest Day passes cover") + " the gap.";
      return '<div class="pal">' + img + say("today", text) + '</div>';
    }
    if (s.current && !s.today && !s.holiday && new Date().getHours() >= 17) {
      return '<button class="pal" data-action="cdtap" data-who="ding">' + pal("ding-waiting") +
        say("ding", line("ding", [s.current > H.SLIP ? "Tick, tock. One page tonight stops " + s.current + " days slipping to " + (s.current - H.SLIP) + "." : "Tick, tock. One page keeps your " + s.current + "-day streak alive.", "I've been ringing since 1840. You can manage tonight.", "There's still time. There's always time for one page."])) + '</button>';
    }
    var mood = pages >= goal ? "dazzling" : pages ? "glow" : "dim";
    return '<button class="pal pal--wren" data-action="cdtap" data-who="wren">' + pal("wren-" + mood) + say("wren", line("wren", WREN[mood])) + '</button>';
  }

  /* ============================================================
     THE CARDS
     ============================================================ */
  var CARD = {
    spark: { name: "The Spark", gift: "Ribbons", power: "Tie a coloured ribbon to any book you are reading. You will find them in Reading, on each book." },
    lamplighter: { name: "The Lamplighter", gift: "Rest Day pass", power: "Miss a day and your streak survives. Every 7 days of a streak brings another pass." },
    regular: { name: "The Regular", gift: "Choose who you meet", power: "Three alumni are waiting behind their doors. Pick one, and your next chapter introduces them." },
    owl: { name: "The Night Owl", gift: "Moonlight", power: "A new look for the whole site: deep blue, starlit and quiet." },
    bookbinder: { name: "The Bookbinder", gift: "Cover colours", power: "Rebind any book on your shelf in the cloth you like best." },
    scholar: { name: "The Scholar", gift: "Open a college", power: "Choose any college on the map and walk straight in." },
    navigator: { name: "The Navigator", gift: "A third pass", power: "You can now hold three Rest Day passes instead of two." },
    storyteller: { name: "The Storyteller", gift: "Secret stories", power: "Three tales from behind the shelves. Everyone in the library has more to say to you now, too." },
    keeper: { name: "The Keeper of Keys", gift: "Gold covers", power: "Gold joins your cover colours. Save it for the books that changed you." },
    stargazer: { name: "The Stargazer", gift: "Northern lights", power: "A new look for the whole site, green and violet over deep navy." },
    golden: { name: "The Golden Ox", gift: "A statue in your city", power: "It stands on Home from today, for good. You can print a record of all 120 days as well." },
    welcome: { name: "Welcome Back", gift: "A Rest Day pass", power: "Coming back is the hardest page to turn, so here is a pass to protect your new streak." }
  };
  function info(id) { return H.CARDS.filter(function (c) { return c.id === id; })[0]; }
  function owned(id) { return S().cards.filter(function (c) { return c.id === id; })[0]; }
  function how(id) { var d = info(id).days; return d ? d + "-day streak" : "Returning after a week away"; }

  function art(id, small) {
    return '<img src="assets/story/card-' + id + (small ? "-small" : "") + '.webp" alt="" width="' + (small ? 320 : 720) + '" height="' + (small ? 480 : 1080) + '"' + (small ? ' loading="lazy"' : "") + '>';
  }
  function face(id, small) {
    return art(id, small) + '<span class="rcard__text"><b>' + CARD[id].name + '</b><span>' + how(id) + '</span></span>';
  }

  /* the big, turning card, used when one is opened */
  function turning(id, up) {
    return '<div class="turn' + (up ? " turn--up" : "") + '" id="turn"><div class="turn__in"><div class="rcard turn__back">' + art("back") + '</div><div class="rcard turn__front">' + face(id) + '<i class="shine"></i></div></div></div>';
  }
  function gift(c) {
    var b = "";
    if (c.id === "spark") b = '<button class="btn" data-action="cdgo" data-to="reading">Choose a ribbon</button>';
    if (c.id === "regular" && !c.used && choices().length) b = '<button class="btn" data-action="cdchoose">Choose who to meet</button>';
    if (c.id === "owl") b = themeButton("moon", "moonlight");
    if (c.id === "stargazer") b = themeButton("aurora", "the northern lights");
    if (c.id === "bookbinder" || c.id === "keeper") b = '<button class="btn" data-action="cdgo" data-to="reading">Choose a cover</button>';
    if (c.id === "scholar" && collegesOwed()) b = '<button class="btn" data-action="cdcollege">Choose a college</button>';
    if (c.id === "storyteller") b = TALES.map(function (t, i) { return '<button class="btn btn--sm" data-action="cdtale" data-v="' + i + '">' + t[0] + '</button>'; }).join("");
    if (c.id === "golden") b = '<button class="btn" data-action="cdrecord">Print the record</button>';
    return b;
  }

  function themeButton(t, name) {
    return '<button class="btn" data-action="cdtheme" data-v="' + t + '">' + (S().prefs.theme === t ? "Back to daylight" : "Turn on " + name) + '</button>';
  }

  /* ---------------------------------------------------------- colleges opened by choice */
  function collegesOwed() {
    var s = H.streaks(S()), shut = window.COLLEGES.length - S().granted.colleges.length;
    return Math.max(0, Math.min(shut, (owned("scholar") ? 1 : 0) + Math.floor(s.stamps / 4) - S().gifts.length));
  }
  function chooseCollege() {
    var shut = window.COLLEGES.filter(function (c) { return S().granted.colleges.indexOf(c.id) < 0; });
    U.modal('<div class="modal__body"><h2>Which college?</h2><p class="quiet" style="margin:8px 0 14px">Pick one to open now. The rest still open as you finish books.</p><div class="maplist">' + shut.map(function (c) {
      return '<button data-action="cdopen" data-id="' + c.id + '"><b>' + esc(c.name) + '</b><small>Founded ' + esc(c.founded) + '. ' + esc(c.hook) + '</small></button>';
    }).join("") + '</div></div>', "modal--wide");
  }

  /* ---------------------------------------------------------- the record of 120 days */
  function record() {
    var c = owned("golden"); if (!c) return;
    var days = Object.keys(S().history.days).filter(function (k) { return k <= c.day; }).sort().slice(-120), pages = 0, chapters = 0, books = {};
    days.forEach(function (k) { var d = H.day(S(), k); pages += d.pages; chapters += d.chapters; d.books.forEach(function (b) { books[b.id] = 1; }); });
    var old = $("#record"); if (old) old.remove();
    var el = document.createElement("div");
    el.id = "record";
    el.innerHTML = '<img src="assets/story/card-golden.webp" alt=""><h1>' + (S().reader ? esc(S().reader) : "A reader") + '</h1><p class="record__what">read on 120 days</p><p>' +
      U.longDate(H.dateOf(days[0])) + " to " + U.longDate(H.dateOf(c.day)) + '</p><p>' + plural(pages, "page") + (chapters ? " and " + plural(chapters, "chapter") : "") + '</p><p>' +
      Object.keys(books).map(function (id) { return OX.getBook(+id); }).filter(Boolean).map(function (b) { return "<em>" + esc(b.title) + "</em>"; }).join(", ") +
      '</p><small>The Reader&rsquo;s Register, a fan project. A personal reading record, not an Oxford University document or award.</small>';
    document.body.appendChild(el);
    document.body.classList.add("printing");
    var img = $("img", el), done = false;
    function go() { if (done) return; done = true; window.print(); document.body.classList.remove("printing"); el.remove(); }
    if (img.complete) go(); else { img.onload = img.onerror = go; }
  }

  /* ceremony: sealed first, then turned over by the reader */
  function sealed(id) {
    return '<div class="seal seal--card"><h2>A card has arrived</h2><p>It has your name on it.</p>' + turning(id) +
      '<div class="row"><button class="btn btn--primary" data-action="cdbreak" data-id="' + id + '">Break the seal</button></div></div>';
  }
  function reveal(id, next) {
    var box = $("#ceremony .seal"), c = owned(id);
    if (!box || !c) return;
    c.open = true; OX.save(); U.render();
    $("#turn").classList.add("turn--up");
    $("h2", box).textContent = CARD[id].name;
    $("p", box).textContent = how(id) + (c.book ? ", reading " + c.book : "");
    $(".row", box).outerHTML = '<p class="gift"><strong>' + CARD[id].gift + '.</strong> ' + CARD[id].power + '</p><div class="row">' + next + gift(c) + '</div>';
    $(".btn--primary", box).focus();
  }

  function show(id) {
    var c = owned(id);
    if (!c) return;
    var first = !c.open, times = (H.streaks(S()).earned[id] || {}).times || 1;
    U.modal('<div class="modal__body cardview">' + turning(id, !first) + '<div><h2>' + CARD[id].name + '</h2><p class="byline">' + how(id) + '</p><p class="small">Earned ' + U.longDate(H.dateOf(c.day)) +
      (c.book ? " while reading " + esc(c.book) : "") + (times > 1 ? ", and " + plural(times - 1, "more time", "more times") + " since" : "") + '.</p>' +
      '<p class="gift"><strong>' + CARD[id].gift + '.</strong> ' + CARD[id].power + '</p><div class="row">' + gift(c) + '</div></div></div>', "modal--wide");
    if (first) {
      c.open = true; OX.save(); U.render();
      setTimeout(function () { var t = $("#turn"); if (t) t.classList.add("turn--up"); }, 350);
    }
  }

  /* ---------------------------------------------------------- The Regular: three doors */
  function choices() {
    var q = S().queues.alumni, out = [], parts = {};
    q.forEach(function (id) {
      var p = U.byId.alumni[id].part;
      if (out.length < 3 && !parts[p]) { parts[p] = 1; out.push(id); }
    });
    return out.length === 3 ? out : q.slice(0, 3);
  }
  function choose() {
    U.modal('<div class="modal__body"><h2>Three doors</h2><p class="quiet" style="margin:8px 0 20px">You can only choose once, and only the subject is written on each door.</p><div class="doors">' + choices().map(function (id) {
      return '<button class="rcard" data-action="cdpick" data-id="' + id + '">' + art("back", true) + '<span class="rcard__text"><b>' + esc(U.byId.alumni[id].part.split(",")[0]) + '</b></span></button>';
    }).join("") + '</div></div>', "modal--wide");
  }
  function pick(id) {
    var a = U.byId.alumni[id];
    if (!a || choices().indexOf(id) < 0) return;
    U.change("", null, function () { S().wish = id; owned("regular").used = true; });
    U.modal('<div class="modal__body" style="text-align:center"><div class="seal__pic">' + U.portrait(a) + '</div><h2>' + esc(a.name) + '</h2><p class="quiet" style="margin:8px 0 18px">is putting the kettle on. Finish your next chapter to meet.</p>' +
      '<button class="btn btn--primary" data-action="cdgo" data-to="reading">Go to Reading</button></div>', "modal--small");
  }

  /* ============================================================
     THE CHAIN (Home)
     ============================================================ */
  function nextCard(run) {
    return H.CARDS.filter(function (c) { return c.days && !owned(c.id) && c.days > run; })[0];
  }

  function chain() {
    var s = H.streaks(S()), run = s.current, broken = run ? ((run - 1) % 7) + 1 : 0, lost = s.missed.length;
    // a full chain is only "free" on the day itself; tomorrow a new week starts
    if (broken === 7 && !s.today) broken = 0;
    var mood = broken === 7 ? "free" : broken >= 4 ? "hopeful" : "chained", links = "";
    for (var i = 1; i <= 7; i++) links += '<i class="' + (i <= broken ? "off" : "") + (i === broken && s.today ? " just" : "") + '"></i>';
    var n = nextCard(run), waiting = S().cards.filter(function (c) { return !c.open; }), side;
    if (waiting.length) {
      side = '<button class="nextcard" data-action="cdshow" data-id="' + waiting[0].id + '"><span class="rcard rcard--wait">' + art("back", true) + '</span><span><strong>' +
        (waiting.length === 1 ? "A card is waiting" : waiting.length + " cards are waiting") + '</strong>Break the seal</span></button>';
    } else if (n) {
      side = '<div class="nextcard"><span class="rcard rcard--later">' + art(n.id, true) + '</span><span><strong>' + CARD[n.id].name + '</strong>' +
        (run ? plural(n.days - run, "more day") : plural(n.days, "day") + " in a row") + '</span></div>';
    } else {
      side = '<div class="nextcard"><span class="rcard">' + art("lamplighter", true) + '</span><span><strong>Rest Day pass</strong>' + (broken === 7 ? "Another at the next free day" : plural(7 - broken, "more day")) + '</span></div>';
    }
    return '<section class="chain" aria-label="Your streak"><button class="chain__pal" data-action="cdtap" data-who="clasp" aria-label="Clasp the chained book. Tap to hear more.">' + pal("clasp-" + mood) + '</button>' +
      '<div class="chain__mid">' + say("clasp", s.holiday ? "Holiday, is it? Send a postcard. I'll be here. Obviously." : line("clasp", lost ? CLASP_CROSS[Math.min(3, lost) - 1] : CLASP[broken])) +
      '<div class="links" role="img" aria-label="' + broken + ' of 7 links broken">' + links + '</div>' +
      '<p class="quiet">' + (lost ? (s.before > run ? "Your streak slipped from " + num(s.before) + " to " + num(run) + ". " : "") + "Read today to start it climbing again." : broken === 7 ? "Seven days. Clasp is free." : (run ? "Streak: " + plural(run, "day") + ". " : "") + plural(7 - broken, run ? "more day of reading frees" : "day of reading frees", run ? "more days of reading free" : "days of reading free") + " Clasp.") +
      (s.saved ? ' <span class="passes">' + plural(s.saved.days.length, "pass", "passes") + " will cover " + plural(s.saved.days.length, "missed day") + '.</span>' : s.passes ? ' <span class="passes">' + plural(s.passes, "Rest Day pass", "Rest Day passes") + ' ready.</span>' : "") + '</p></div>' + side + '</section>';
  }

  /* ============================================================
     THE ALBUM (Progress)
     ============================================================ */
  function album() {
    var s = H.streaks(S());
    return '<section class="section"><div class="section__head"><div><h2>Reader&rsquo;s Cards</h2><p>Cards are yours for good. A broken streak never takes one back.</p></div><p class="passes">' +
      (s.passes ? plural(s.passes, "Rest Day pass", "Rest Day passes") + " ready, of " + s.room : "No Rest Day passes yet") + '</p></div><ul class="album">' + H.CARDS.map(function (c) {
      var o = owned(c.id);
      if (!o) return '<li><span class="rcard rcard--later">' + art(c.id, true) + '</span><b>' + CARD[c.id].name + '</b><span>' + how(c.id) + '</span></li>';
      var times = (s.earned[c.id] || {}).times || 1;
      return '<li><button data-action="cdshow" data-id="' + c.id + '" aria-label="' + (o.open ? CARD[c.id].name : "Open a sealed card") + '"><span class="rcard' + (o.open ? "" : " rcard--wait") + '">' + (o.open ? face(c.id, true) : art("back", true)) + '</span></button>' +
        '<b>' + (o.open ? CARD[c.id].gift : "Sealed") + '</b><span>' + (o.open ? (times > 1 ? "Earned " + times + " times" : H.dateOf(o.day).toLocaleDateString("en-GB", { day: "numeric", month: "long" })) : "Tap to break the seal") + '</span></li>';
    }).join("") + '</ul></section>';
  }

  /* ---------------------------------------------------------- ribbons */
  var RIBBONS = ["None", "Oxblood", "Brass", "Green", "Sky", "Rose", "Violet"];
  function ribbons(b) { return covers(b) + ribbonRow(b); }
  var CLOTHS = ["As it came", "Oxford blue", "Green", "Oxblood", "Ochre", "Plum", "Teal", "Black", "Rust", "Sage", "Gold"];
  function covers(b) {
    if (!owned("bookbinder")) return "";
    return '<div class="ribbons" role="group" aria-label="Cover for ' + esc(b.title) + '"><span>Cover</span>' + CLOTHS.map(function (r, i) {
      if (i === 10 && !owned("keeper")) return "";
      return '<button data-action="cdcloth" data-id="' + b.id + '" data-v="' + i + '" class="rb' + (i ? "" : " rb--0") + '" style="' + (i ? "background:" + U.cloth[i - 1] : "") + '" aria-pressed="' + ((b.cloth || 0) === i) + '" aria-label="' + r + '" title="' + r + '"></button>';
    }).join("") + '</div>';
  }
  function ribbonRow(b) {
    if (!owned("spark")) return "";
    return '<div class="ribbons" role="group" aria-label="Ribbon for ' + esc(b.title) + '"><span>Ribbon</span>' + RIBBONS.map(function (r, i) {
      return '<button data-action="cdribbon" data-id="' + b.id + '" data-v="' + i + '" class="rb rb--' + i + '" aria-pressed="' + ((b.ribbon || 0) === i) + '" aria-label="' + r + '" title="' + r + '"></button>';
    }).join("") + '</div>';
  }

  /* ---------------------------------------------------------- Ding's lap of honour */
  function lap() {
    var old = $("#lap"); if (old) old.remove();
    var d = document.createElement("div");
    d.id = "lap"; d.className = "lap"; d.setAttribute("aria-hidden", "true"); d.innerHTML = pal("ding-running");
    document.body.appendChild(d);
    setTimeout(function () { d.remove(); }, 3600);
  }

  /* ============================================================
     EVENTS (called from ui.js)
     ============================================================ */
  function click(act, el) {
    var id = el.dataset.id;
    switch (act) {
      case "cdtap": {
        var who = el.dataset.who;
        taps[who] = (taps[who] || 0) + 1;
        U.render();
        var img = $('[data-who="' + who + '"] .ox'); if (img) img.classList.add("hop");
        return true;
      }
      case "cdshow": show(id); return true;
      case "cdbreak": reveal(id, U.nextButton()); return true;
      case "cdchoose": U.stopCeremony(); choose(); return true;
      case "cdpick": pick(+id); return true;
      case "cdgo": U.stopCeremony(); U.leaveModal(); U.go(el.dataset.to); return true;
      case "cdtheme": U.stopCeremony(); if (!$("#scrim").hidden) U.closeModal(); U.setTheme(S().prefs.theme === el.dataset.v ? "day" : el.dataset.v); return true;
      case "cdcloth": { var k = OX.getBook(+id); if (k) { k.cloth = +el.dataset.v; OX.save(); U.render(); } return true; }
      case "cdcollege": U.stopCeremony(); chooseCollege(); return true;
      case "cdopen": if (collegesOwed()) { U.leaveModal(); U.change("", null, function () { S().gifts.push(+id); S().gifts.sort(function (a, b) { return a - b; }); }); } return true;
      case "cdtale": { var t = TALES[+el.dataset.v]; U.stopCeremony(); U.modal('<div class="modal__body"><h2>' + t[0] + '</h2><div class="prose" style="margin-top:16px">' + t[1].split("\n\n").map(function (p) { return "<p>" + p + "</p>"; }).join("") + '</div></div>'); return true; }
      case "cdrecord": record(); return true;
      case "cdribbon": { var b = OX.getBook(+id); if (b) { b.ribbon = +el.dataset.v; OX.save(); U.render(); } return true; }
    }
    return false;
  }

  window.OXCARDS = { pal: pal, line: line, collegesOwed: collegesOwed, click: click, today: today, chain: chain, album: album, sealed: sealed, ribbons: ribbons, lap: lap, owned: owned, name: function (id) { return CARD[id].name; } };
})();
