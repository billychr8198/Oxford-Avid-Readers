/* ============================================================
   library.js: Madam Thorne and the library's rules, as readers see them

     the notice    a fine in pages, and how it is being paid
     the promise   an optional number of days for this week
     the lights    how dark the city and dusty the shelf have become
     holidays      days agreed beforehand that count for nothing

   The arithmetic is all in history.js.
   ============================================================ */
(function () {
  "use strict";

  var OX = window.OX, H = window.OXHISTORY, U = window.OXUI, C = window.OXCARDS;
  var S = function () { return OX.state; };
  var $ = U.$, esc = U.esc, num = U.num, plural = U.plural;
  var DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

  function day(k, o) { return H.dateOf(k).toLocaleDateString("en-GB", o || { day: "numeric", month: "long" }); }
  function speech(who, text) { return '<p class="speech" id="say-' + who + '">' + text + '</p>'; }

  /* ---------------------------------------------------------- the lights */
  function dim(s) {
    // applied to the painting, never to text or controls
    return s.dark ? ' style="--dim:' + s.dark.toFixed(2) + '"' : "";
  }
  function cityLine(s) {
    if (s.holiday) return "<strong>On holiday.</strong> The library is minding your streak until you are back.";
    if (s.dark >= .8) return "<strong>The city is dark.</strong> Your reading lights it again.";
    if (s.dark) return "<strong>Lights are going out in the city.</strong> Your reading brings them back.";
    return "";
  }

  /* ---------------------------------------------------------- the notice */
  var STERN = {
    fresh: ["These are the rules, and you are quite capable of them.", "I am strict because I think you can do it.", "The books have been asking after you. I have run out of excuses."],
    paying: ["Good. Keep going. I'm counting.", "Better. I shall put the kettle on.", "You see? It was only ever reading."]
  };
  function notice(s) {
    if (!S().books.length) return "";
    if (!S().prefs.metThorne) return welcome(s);
    if (!s.owed) return "";
    var paid = s.peak - s.owed, away = s.missed.length + (s.saved ? s.saved.days.length : 0);
    return '<section class="notice" aria-label="Library notice"><button class="notice__pal" data-action="cdtap" data-who="thorne" aria-label="Madam Thorne. Tap to hear more.">' + C.pal("thorne-stern") + '</button><div>' +
      '<h2>' + (paid ? num(s.owed) + " pages left to pay" : "You owe the library " + num(s.owed) + " pages") + '</h2>' +
      speech("thorne", C.line("thorne", paid ? STERN.paying : STERN.fresh)) +
      U.meter(U.pct(paid, s.peak), false, num(paid) + " of " + num(s.peak) + " pages paid") +
      '<p class="quiet">' + (away && !paid ? "You missed " + plural(away, "day") + (s.saved ? ", and " + plural(s.saved.days.length, "pass covers", "passes cover") + " " + num(s.saved.days.length) + " of them" : "") + ". " : "") +
      "Read " + num(s.owed) + " pages of anything on your desk. They count as normal progress, and the lights come back as you go.</p></div></section>";
  }

  /* Nobody is held to rules they have not been told about. */
  function welcome(s) {
    return '<section class="notice notice--new" aria-label="Meet Madam Thorne"><div class="notice__pal">' + C.pal("thorne-stern") + '</div><div><h2>Madam Thorne has taken over the library</h2>' +
      speech("thorne", "Good evening. I am strict, I am fair, and I do not do surprises. So here is how it works.").replace("Good evening", new Date().getHours() < 5 ? "Good evening" : new Date().getHours() < 12 ? "Good morning" : new Date().getHours() < 18 ? "Good afternoon" : "Good evening") +
      '<ul class="rules"><li><strong>A missed day costs 7 days of your streak,</strong> never all of it. Passes and holidays cover missed days.</li>' +
      '<li><strong>Stay away longer</strong> and the city goes dark, then a fine arrives in pages. You pay it by reading.</li>' +
      '<li><strong>Your books, pages, alumni, colleges and cards</strong> are never touched.</li></ul>' +
      '<p class="quiet">' + (s.mode === "gentle" ? "You are on Gentle, with no fines, until your first 7-day streak." : "You are on " + label(s.mode) + ".") + ' You can change this in Settings. Nothing before ' + day(S().law.since) + ' counts against you.</p>' +
      '<div class="row"><button class="btn btn--primary" data-action="lbmet">Understood</button><button class="btn" data-action="goto" data-to="settings">See the rules</button></div></div></section>';
  }

  /* ---------------------------------------------------------- the weekly promise */
  function options(s) {
    var now = H.today(), left = 7 - H.span(s.week.key, now) - (s.today ? 1 : 0), most = Math.min(7, s.week.count + left), out = [];
    for (var n = Math.max(3, s.week.count + 1); n <= most; n++) out.push(n);
    return out;
  }
  function usual() {
    var now = H.mondayOf(H.today()), total = 0, seen = 0, first = H.firstDay(S());
    for (var i = 1; i <= 4; i++) {
      var from = H.shift(now, -7 * i);
      if (!first || H.shift(from, 6) < first) break;
      total += H.range(S(), from, H.shift(from, 6)).days; seen++;
    }
    return seen ? Math.round(total / seen) : 0;
  }
  function reward(n) { return n === 7 ? "2 stamps and an extra pass" : n >= 5 ? "a stamp and an extra pass" : "a stamp"; }

  function promise(s) {
    if (!S().promise.on || !S().books.length) return "";
    var w = s.week, p = w.promise, opts = options(s), h = "", mood = "stern";
    if (!p) {
      if (!opts.length) { h = '<h2>This week&rsquo;s promise</h2><p class="quiet">It is too late in the week for a new one. Come back on Monday.</p>'; }
      else {
        var u = usual(), pick = Math.min(opts[opts.length - 1], Math.max(opts[0], u + 1));
        h = '<h2>How many days will you read this week?</h2><p class="quiet">' + (w.count ? "You have " + num(w.count) + " already. " : "") + (u ? "You usually manage " + num(u) + ". Try " + num(pick) + "? " : "") +
          (s.passes ? "One Rest Day pass goes on the table until it is settled." : "You have no passes to put on the table, so there is nothing to lose.") + '</p><div class="row">' +
          opts.map(function (n) { return '<button class="btn' + (n === pick ? " btn--primary" : "") + '" data-action="lbpromise" data-v="' + n + '" title="Earns ' + reward(n) + '">' + n + ' days</button>'; }).join("") +
          '<button class="btn btn--plain" data-action="lbpromise" data-v="0">Not this week</button></div><p class="hint">3 or 4 days earns a stamp. 5 or 6 adds an extra pass. All 7 earns two stamps and a pass.</p>';
      }
      if (s.last && s.last.result) h = '<p class="settled">' + (s.last.result === "kept" ? "Last week: promise kept." : "Last week: promise broken" + (s.last.staked ? ", and the pass is mine" : "") + ". Monday is a new week.") + '</p>' + h;
    } else if (!p.days) return "";
    else if (w.result === "kept") {
      mood = "pleased";
      h = '<h2>Promise kept</h2><p class="quiet">' + num(p.days) + " days, as you said. You earned " + reward(p.days) + (w.staked ? ", and your own pass is back" : "") + ".</p>";
    } else {
      var left = 6 - H.span(w.key, H.today()) + (s.today ? 0 : 1), more = w.need - w.count;
      h = '<h2>' + num(w.count) + " of " + plural(w.need, "day") + ' kept</h2>' + U.meter(U.pct(w.count, w.need), false, w.count + " of " + w.need + " days") +
        '<p class="quiet">' + (more > left ? "It can't be done this week. I shall keep the pass, and we start again on Monday." : more === 1 ? "One more day and she has to smile. " + plural(left, "day") + " left." : num(more) + " more days, with " + num(left) + " left this week.") +
        (w.staked ? " One pass is on the table." : "") + '</p>' + (opts.filter(function (n) { return n > p.days; }).length && more <= left ? '<div class="row"><span class="small">Raise it to</span>' +
        opts.filter(function (n) { return n > p.days; }).map(function (n) { return '<button class="btn btn--sm" data-action="lbpromise" data-v="' + n + '">' + n + '</button>'; }).join("") + '</div>' : "");
    }
    return '<section class="promise" aria-label="Weekly promise"><span class="promise__pal">' + C.pal("thorne-" + mood) + '</span><div>' + h + '</div>' + stamps(s) + '</section>';
  }

  function stamps(s) {
    var n = s.stamps % 4, h = "";
    for (var i = 0; i < 4; i++) h += '<i class="' + (i < n ? "on" : "") + '"></i>';
    return '<div class="stamps"><strong>Stamps</strong><span role="img" aria-label="' + n + ' of 4 stamps">' + h + '</span><small>' + (C.collegesOwed() ? '<button class="btn btn--sm" data-action="cdcollege">Open a college</button>' : plural(4 - n, "more opens", "more open") + " a college of your choice") + '</small></div>';
  }

  /* ============================================================
     SETTINGS
     ============================================================ */
  function label(m) { return { gentle: "Gentle", firm: "Firm", strict: "Strict" }[m]; }
  var MODE = {
    gentle: "No fines. The city dims a little if you are away for days.",
    firm: "A 10-page fine after two missed days, growing by 5 a day up to 30.",
    strict: "A 10-page fine for every missed day, up to 50."
  };
  function holidayAhead() { var now = H.today(); return S().off.filter(function (k) { return k >= now; }); }

  function settings() {
    var s = H.streaks(S()), auto = S().law.mode === "auto", away = holidayAhead(), now = H.today();
    return '<section class="sheet"><h2>Library rules</h2><p class="quiet">A missed day costs 7 days of your streak. These set what else happens. Your books, pages, unlocks and cards are never touched.</p>' +
      '<div class="field"><span class="label">How strict should Madam Thorne be?</span><div class="seg">' + ["gentle", "firm", "strict"].map(function (m) {
        return '<button data-action="lbmode" data-v="' + m + '" aria-pressed="' + (s.mode === m) + '">' + label(m) + '</button>';
      }).join("") + '</div><p class="hint">' + MODE[s.mode] + (auto && s.mode === "gentle" ? " You move to Firm after your first 7-day streak, unless you choose for yourself." : "") + ' A change counts from the day you make it' + (s.owed ? ", and clears today's fine" : "") + '.</p></div>' +

      '<div class="field" style="margin-top:22px"><span class="label">Going away?</span>' + (away.length
        ? '<p>You are on holiday from ' + day(away[0]) + ' to ' + day(away[away.length - 1]) + '. Nothing is counted against you.</p><button class="btn btn--sm" data-action="lbback">' + (away[0] <= now ? "I'm back early" : "Cancel the holiday") + '</button>'
        : '<form class="row" data-form="holiday"><label for="offFrom">From</label><input class="input" style="width:auto" type="date" id="offFrom" data-draft min="' + now + '" max="' + H.shift(now, 45) + '" required>' +
          '<label for="offTo">to</label><input class="input" style="width:auto" type="date" id="offTo" data-draft min="' + now + '" max="' + H.shift(now, 59) + '" required><button class="btn">Tell the library</button></form>' +
          '<p class="hint">Up to ' + H.MAX_OFF + ' days, from today onwards. Your streak waits for you, and you can still read.</p>') + '</div>' +

      '<label class="toggle" style="margin-top:14px"><input type="checkbox" id="lbprom" data-action="lbprom"' + (S().promise.on ? " checked" : "") + '><span class="toggle__track"></span><span>Weekly promise<small>Each week, say how many days you will read. Keep it to earn stamps and passes. Break it and you lose the pass you put on the table.</small></span></label></section>';
  }

  /* ---------------------------------------------------------- moments */
  function moment(kind, data) {
    var h = kind === "paid"
      ? "<h2>Paid in full</h2><p>&ldquo;I knew you were good for it.&rdquo; The lights are back on.</p>"
      : "<h2>Promise kept</h2><p>" + num(data) + " days, exactly as you said. You earned " + reward(data) + ".</p>";
    return '<div class="seal">' + C.pal("thorne-pleased") + h;
  }

  /* ============================================================
     EVENTS (called from ui.js)
     ============================================================ */
  function click(act, el) {
    var v = el.dataset.v;
    switch (act) {
      case "lbmet": S().prefs.metThorne = true; OX.save(); U.render(); return true;
      case "lbmode":
        if (S().law.mode === v) return true;
        U.change("Madam Thorne is now " + v + ".", null, function () { S().law.mode = v; S().law.since = H.today(); });
        return true;
      case "lbback":
        U.change("Welcome back.", null, function () { var now = H.today(); S().off = S().off.filter(function (k) { return k < now; }); });
        return true;
      case "lbinvite": U.change("Weekly promise is on. See Home.", null, function () { S().promise.on = true; }); U.go("register"); return true;
      case "lbpromise": {
        var s = H.streaks(S()), key = s.week.key, n = +v;
        U.change(n ? "Promised " + plural(n, "day") + "." : "No promise this week.", null, function () {
          var old = S().promise.weeks[key];
          S().promise.weeks[key] = { days: n, made: old && old.days ? old.made : H.today() };
        });
        return true;
      }
    }
    return false;
  }
  function toggled(el) {
    if (el.dataset.action !== "lbprom") return false;
    S().promise.on = el.checked; OX.save(); U.render();
    U.toast(el.checked ? "Weekly promise is on. See Home." : "Weekly promise is off.");
    return true;
  }
  function submit(form) {
    if (form !== "holiday") return false;
    var from = $("#offFrom").value, to = $("#offTo").value, now = H.today();
    if (!H.isKey(from) || !H.isKey(to) || from < now || to < from) { U.toast("Choose a start from today, and an end after it"); return true; }
    if (H.span(from, to) + 1 > H.MAX_OFF) { U.toast("A holiday can be up to " + H.MAX_OFF + " days"); return true; }
    $("#offFrom").value = ""; $("#offTo").value = "";
    U.change("The library knows. Enjoy your holiday.", null, function () { for (var k = from; k <= to; k = H.shift(k, 1)) if (S().off.indexOf(k) < 0) S().off.push(k); S().off.sort(); });
    return true;
  }

  function invite() {
    return S().promise.on ? "" : '<p class="invite">Want a challenge? Promise Madam Thorne how many days you will read each week, and earn stamps. <button class="btn btn--sm" data-action="lbinvite">Turn on the weekly promise</button></p>';
  }

  window.OXLIBRARY = { dim: dim, cityLine: cityLine, notice: notice, promise: promise, settings: settings, moment: moment, click: click, toggled: toggled, submit: submit, invite: invite };
})();
