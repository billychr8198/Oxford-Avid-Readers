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
  var $ = U.$, esc = U.esc, plural = U.plural;

  /* ---------------------------------------------------------- the cast */
  var SIZE = {
    "clasp-chained": [383, 560], "clasp-hopeful": [384, 560], "clasp-free": [540, 560],
    "ding-running": [510, 560], "ding-waiting": [401, 560],
    "wren-dim": [275, 560], "wren-glow": [276, 560], "wren-dazzling": [433, 560]
  };
  function pal(name, cls) {
    return '<img class="ox ' + (cls || "") + '" src="assets/story/' + name + '.webp" alt="" width="' + SIZE[name][0] + '" height="' + SIZE[name][1] + '">';
  }

  /* A line stays put for the day; tapping the character brings the next. */
  var taps = {};
  function line(who, list) {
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
    if (s.saved) {
      img = U.ox("lantern");
      text = "Your " + s.saved.run + "-day streak is still here. Read today and " + (s.saved.missed === 1 ? "a Rest Day pass covers" : "two Rest Day passes cover") + " the gap.";
      return '<div class="pal">' + img + say("today", text) + '</div>';
    }
    if (s.current && !s.today && new Date().getHours() >= 17) {
      return '<button class="pal" data-action="cdtap" data-who="ding">' + pal("ding-waiting") +
        say("ding", line("ding", ["Tick, tock. One page keeps your " + s.current + "-day streak alive.", "I've been ringing since 1840. You can manage tonight.", "There's still time. There's always time for one page."])) + '</button>';
    }
    var mood = pages >= goal ? "dazzling" : pages ? "glow" : "dim";
    return '<button class="pal pal--wren" data-action="cdtap" data-who="wren">' + pal("wren-" + mood) + say("wren", line("wren", WREN[mood])) + '</button>';
  }

  /* ============================================================
     THE CARDS
     ============================================================ */
  var CARD = {
    spark: { name: "The Spark", gift: "Ribbons", power: "Tie a coloured ribbon to any book you are reading. You will find them in Reading, on each book." },
    lamplighter: { name: "The Lamplighter", gift: "Rest Day pass", power: "Miss a day and your streak survives. Every 7 days of a streak brings another pass, and you can hold two." },
    regular: { name: "The Regular", gift: "Choose who you meet", power: "Three alumni are waiting behind their doors. Pick one, and your next chapter introduces them." },
    owl: { name: "The Night Owl", gift: "Moonlight", power: "A new look for the whole site: deep blue, starlit and quiet." },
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
    if (c.id === "owl") b = '<button class="btn" data-action="cdmoon">' + (S().prefs.theme === "moon" ? "Back to daylight" : "Turn on moonlight") + '</button>';
    return b;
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
    var s = H.streaks(S()), run = s.saved ? s.saved.run : s.current, broken = run ? ((run - 1) % 7) + 1 : 0;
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
      '<div class="chain__mid">' + say("clasp", line("clasp", CLASP[broken])) +
      '<div class="links" role="img" aria-label="' + broken + ' of 7 links broken">' + links + '</div>' +
      '<p class="quiet">' + (broken === 7 ? "Seven days. Clasp is free." : (run ? "Streak: " + plural(run, "day") + ". " : "") + plural(7 - broken, run ? "more day of reading frees" : "day of reading frees", run ? "more days of reading free" : "days of reading free") + " Clasp.") +
      (s.passes ? ' <span class="passes">' + plural(s.passes, "Rest Day pass", "Rest Day passes") + ' ready.</span>' : "") + '</p></div>' + side + '</section>';
  }

  /* ============================================================
     THE ALBUM (Progress)
     ============================================================ */
  function album() {
    var s = H.streaks(S());
    return '<section class="section"><div class="section__head"><div><h2>Reader&rsquo;s Cards</h2><p>Cards are yours for good. A broken streak never takes one back.</p></div><p class="passes">' +
      (s.passes ? plural(s.passes, "Rest Day pass", "Rest Day passes") + " ready, of 2" : "No Rest Day passes yet") + '</p></div><ul class="album">' + H.CARDS.map(function (c) {
      var o = owned(c.id);
      if (!o) return '<li><span class="rcard rcard--later">' + art(c.id, true) + '</span><b>' + CARD[c.id].name + '</b><span>' + how(c.id) + '</span></li>';
      var times = (s.earned[c.id] || {}).times || 1;
      return '<li><button data-action="cdshow" data-id="' + c.id + '" aria-label="' + (o.open ? CARD[c.id].name : "Open a sealed card") + '"><span class="rcard' + (o.open ? "" : " rcard--wait") + '">' + (o.open ? face(c.id, true) : art("back", true)) + '</span></button>' +
        '<b>' + (o.open ? CARD[c.id].gift : "Sealed") + '</b><span>' + (o.open ? (times > 1 ? "Earned " + times + " times" : H.dateOf(o.day).toLocaleDateString("en-GB", { day: "numeric", month: "long" })) : "Tap to break the seal") + '</span></li>';
    }).join("") + '</ul></section>';
  }

  /* ---------------------------------------------------------- ribbons */
  var RIBBONS = ["None", "Oxblood", "Brass", "Green", "Sky", "Rose", "Violet"];
  function ribbons(b) {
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
      case "cdmoon": U.stopCeremony(); if (!$("#scrim").hidden) U.closeModal(); U.setTheme(S().prefs.theme === "moon" ? "day" : "moon"); return true;
      case "cdribbon": { var b = OX.getBook(+id); if (b) { b.ribbon = +el.dataset.v; OX.save(); U.render(); } return true; }
    }
    return false;
  }

  window.OXCARDS = { click: click, today: today, chain: chain, album: album, sealed: sealed, ribbons: ribbons, lap: lap, owned: owned, name: function (id) { return CARD[id].name; } };
})();
