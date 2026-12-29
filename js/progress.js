/* ============================================================
   progress.js: the Progress tab.
     Tracker: goals, streak, reading calendar, books under way
     Reports: any week, month or year, with a chart, a breakdown by
              book, what was unlocked, and print or CSV export
   ============================================================ */
(function () {
  "use strict";

  var OX = window.OX, H = window.OXHISTORY, U = window.OXUI;
  var S = function () { return OX.state; };
  var esc = U.esc, num = U.num, plural = U.plural, $ = U.$, $$ = U.$$;

  var WEEKS = 26;
  var ui = { tab: "tracker", day: null, period: "month", offset: 0, measure: "pages" };

  function fmt(key, opts) { return H.dateOf(key).toLocaleDateString("en-GB", opts); }
  var FULL = { weekday: "long", day: "numeric", month: "long" };

  function view(t, ev) {
    return '<header class="pagehead pagehead--split noprint"><div><h1>Progress and reports</h1></div>' +
      '<div class="seg">' + [["tracker", "Tracker"], ["reports", "Reports"]].map(function (o) {
        return '<button data-action="ptab" data-v="' + o[0] + '" aria-pressed="' + (ui.tab === o[0]) + '">' + o[1] + '</button>';
      }).join("") + '</div></header>' + (ui.tab === "tracker" ? tracker(t, ev) : reports());
  }

  /* ============================================================
     TRACKER
     ============================================================ */
  function tile(label, value, unit, note) {
    return '<div class="tile"><dt>' + label + '</dt><dd>' + value + (unit ? ' <small>' + unit + '</small>' : "") + '</dd>' + (note ? '<p>' + note + '</p>' : "") + '</div>';
  }

  function tracker(t, ev) {
    var now = H.today(), today = H.day(S(), now), goal = S().goals, s = H.streaks(S());
    var monday = H.shift(now, -((H.dateOf(now).getDay() + 6) % 7)), week = H.range(S(), monday, now);
    var year = now.slice(0, 4);
    var thisYear = S().books.filter(function (b) { return b.archived && b.finished && H.keyOf(new Date(b.finished)).slice(0, 4) === year; }).length;

    var h = '<dl class="tiles" style="margin:0">' +
      tile("Today", num(today.pages), "of " + num(goal.dailyPages) + " pages", today.pages >= goal.dailyPages ? "Goal met" : num(goal.dailyPages - today.pages) + " to go") +
      tile("This week", num(week.pages), week.pages === 1 ? "page" : "pages", "Read on " + plural(week.days, "day")) +
      tile("Streak", num(s.current), s.current === 1 ? "day" : "days", s.current && !s.today ? "Read today to keep it" : "Best " + plural(s.best, "day")) +
      tile("Finished in " + year, num(thisYear), "of " + plural(goal.booksPerYear, "book"), yearPace(thisYear, goal.booksPerYear, now)) + '</dl>';

    h += undatedPanel();

    h += '<section class="sheet" style="margin-top:16px"><h2>Reading calendar</h2><div class="cal"><div><div class="heat" data-scroll="heat">' + heat(now) + '</div>' +
      '<div class="heat__key">' + [["Nothing", 0], ["Under half your goal", 1], ["Over half", 2], ["Goal met", 3], ["Double or more", 4]].map(function (k) {
        return '<span><i class="cell" data-l="' + k[1] + '" style="cursor:default"></i>' + k[0] + '</span>';
      }).join("") + '</div></div>' + dayCard(ui.day || now) + '</div></section>';

    var open = U.openBooks();
    if (open.length) {
      h += '<section class="section"><div class="section__head"><h2>Books under way</h2></div><div class="sheet scroll"><table class="table"><thead><tr><th>Book</th><th class="bar">Progress</th><th class="n">Pages left</th><th class="n">Pages a day</th><th class="n">Likely finish</th></tr></thead><tbody>' +
        open.map(function (b) {
          var p = H.pace(S(), b), at = U.pct(b.pagesRead, b.totalPages);
          return '<tr><td><b>' + esc(b.title) + '</b></td><td class="bar">' + U.meter(at, false, Math.round(at) + " percent read") + '</td><td class="n">' + num(b.totalPages - b.pagesRead) +
            '</td><td class="n">' + (p ? num(Math.max(1, Math.round(p.perDay))) : "&ndash;") + '</td><td class="n">' +
            (p && p.left ? fmt(p.finish, { day: "numeric", month: "short", year: p.finish.slice(0, 4) === year ? undefined : "numeric" }) : "&ndash;") + '</td></tr>';
        }).join("") + '</tbody></table></div><p class="hint">Pace is your average over the last two weeks, days off included. It appears once a book has three days of history.</p></section>';
    }
    return h + road(t, ev);
  }

  function yearPace(done, goal, now) {
    if (done >= goal) return "Goal met";
    var y = now.slice(0, 4), gone = H.span(y + "-01-01", now) + 1, all = H.span(y + "-01-01", y + "-12-31") + 1;
    var due = Math.floor(goal * gone / all);
    return done >= due ? "On track" : plural(due - done, "book") + " behind an even pace";
  }

  function level(d) {
    var g = S().goals.dailyPages;
    if (!d.pages) return d.chapters ? 1 : 0;
    return d.pages >= g * 2 ? 4 : d.pages >= g ? 3 : d.pages >= g / 2 ? 2 : 1;
  }

  function told(d) {
    if (!d.pages && !d.chapters) return "nothing logged";
    return [d.pages ? plural(d.pages, "page") : "", d.chapters ? plural(d.chapters, "chapter") : ""].filter(Boolean).join(" and ");
  }

  function heat(now) {
    var dow = (H.dateOf(now).getDay() + 6) % 7, start = H.shift(now, -dow - 7 * (WEEKS - 1));
    var chosen = ui.day || now, out = '<span></span><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span><span>Sun</span>', month = "";
    for (var w = 0; w < WEEKS; w++) {
      var first = H.shift(start, w * 7), m = first.slice(0, 7), nextM = H.shift(first, 14).slice(0, 7);
      // a month is named on its first full column, unless it is about to end
      out += '<span class="m">' + (m !== month && m === nextM ? fmt(first, { month: "short" }) : "") + '</span>';
      if (m === nextM) month = m;
      for (var i = 0; i < 7; i++) {
        var k = H.shift(first, i);
        if (k > now) { out += "<span></span>"; continue; }
        var d = H.day(S(), k), text = fmt(k, FULL) + ": " + told(d);
        out += '<button class="cell" data-l="' + level(d) + '" data-action="pday" data-v="' + k + '" tabindex="' + (k === chosen ? 0 : -1) +
          '" aria-pressed="' + (k === chosen) + '" title="' + text + '" aria-label="' + text + '"></button>';
      }
    }
    return '<div class="heat__grid" id="heatGrid">' + out + '</div>';
  }

  function dayCard(k) {
    var d = H.day(S(), k);
    return '<div class="daycard" aria-live="polite"><h3>' + (k === H.today() ? "Today" : fmt(k, FULL)) + '</h3><p class="quiet" style="margin:2px 0 0">' +
      told(d).replace(/^n/, "N") + '</p>' + (d.books.length ? '<ul>' + d.books.map(function (b) {
        return '<li><b>' + esc(OX.getBook(b.id).title) + '</b><br><span class="quiet">' + told(b) + '</span></li>';
      }).join("") + '</ul>' : '<p class="small" style="margin-top:12px">Pick any day to see what you read.</p>') + '</div>';
  }

  /* Reading from before daily tracking has no date. It counts in every
     total, and the reader can place it on a day if they remember. */
  function undatedPanel() {
    var u = H.undated(S());
    if (!u.pages && !u.chapters) return "";
    return '<section class="sheet" style="margin-top:16px"><details data-keep="undated"><summary>' + [u.pages ? plural(u.pages, "page") : "", u.chapters ? plural(u.chapters, "chapter") : ""].filter(Boolean).join(" and ") +
      ' without a date</summary><p class="quiet" style="margin:8px 0 16px">You read these before daily tracking began. They count towards your books and unlocks, but not in the calendar or reports. If you remember when you read some of them, put them on that day.</p>' +
      '<form class="formgrid" data-form="undated">' +
      U.field("udBook", "Book", '<select class="input" id="udBook" data-draft>' + u.books.map(function (b) {
        return '<option value="' + b.id + '">' + esc(b.title) + " (" + told(b) + ')</option>';
      }).join("") + '</select>', "c4") +
      U.field("udDay", "Day", '<input class="input" id="udDay" data-draft type="date" max="' + H.today() + '" required>', "c4") +
      U.field("udPages", "Pages", '<input class="input input--num" id="udPages" data-draft type="number" min="0" inputmode="numeric" placeholder="0">', "c2") +
      U.field("udChapters", "Chapters", '<input class="input input--num" id="udChapters" data-draft type="number" min="0" inputmode="numeric" placeholder="0">', "c2") +
      '<div class="c12"><button class="btn">Put on this day</button></div></form></details></section>';
  }

  /* Scenes still to come are blurred, so there is something to look forward to. */
  function growing(t) {
    var at = U.cityStage(t.booksDone);
    return '<ol class="growing">' + U.city.map(function (c, i) {
      var need = U.cityAt(i), books = plural(need, "book"), inner = U.cityImg(i, "", true);
      if (i > at) return '<li class="later"><span class="growing__pic">' + inner + '</span><span>At ' + books + '</span></li>';
      return '<li' + (i === at ? ' class="here"' : "") + '><button data-action="city" data-i="' + i + '"><span class="growing__pic">' + inner + '</span><span>' + c.name + (i === at ? '<span class="sr">, where you are now</span>' : "") + '</span></button></li>';
    }).join("") + '</ol>';
  }

  function road(t, ev) {
    var r = S().rules, g = S().granted, A = window.ALUMNI.length, C = window.COLLEGES.length, V = window.VIDEOS.length;
    var cap = Math.min(r.alumniCap, A), full = OX.pagesForFullStanding(r);
    function item(name, have, all, text) {
      return '<div><div class="spread"><strong>' + name + '</strong><span class="num">' + num(have) + ' of ' + num(all) + '</span></div>' +
        U.meter(U.pct(have, all), false, name + ": " + num(have) + " of " + num(all)) + '<p>' + text + '</p></div>';
    }
    var lectureCh = Math.max(0, t.chapters - r.alumniCap), lectureAll = V * r.chaptersPerVideo;
    return '<section class="section"><div class="section__head"><h2>The road to first in the world</h2></div>' + growing(t) + '<div class="road">' +
      item("Books finished", t.booksDone, r.booksToWin, t.booksDone >= r.booksToWin ? "Oxford leads the world." : plural(r.booksToWin - t.booksDone, "more book", "more books") + " to go.") +
      item("Pages towards full standing", Math.min(t.pages, full), full, "The University stands at " + (ev.composite * 100).toFixed(1) + "%.") +
      item("Alumni met", g.alumni.length, cap, g.alumni.length >= cap ? "You have met them all." : plural(cap - t.chapters, "more chapter", "more chapters") + " to meet everyone.") +
      item("Colleges open", g.colleges.length, C, g.colleges.length >= C ? "The whole city is open." : plural(Math.ceil((C - g.colleges.length) / r.collegesPerBook), "more book", "more books") + " to open them all.") +
      item("Lectures open", g.videos.length, V, g.videos.length >= V ? "All open." : lectureCh ? num(lectureAll - lectureCh) + " more chapters to open them all." : "Lectures begin after " + num(r.alumniCap) + " chapters.") +
      '</div></section>';
  }

  /* ============================================================
     REPORTS
     ============================================================ */
  function monthKey(y, m) { var d = new Date(y, m, 1, 12); return H.keyOf(d); }

  function windowFor(period, offset) {
    var now = H.today(), d = H.dateOf(now), y = d.getFullYear(), m = d.getMonth(), from, to, name;
    if (period === "week") {
      from = H.shift(now, -((d.getDay() + 6) % 7) + offset * 7); to = H.shift(from, 6);
      name = offset === 0 ? "This week" : offset === -1 ? "Last week"
        : fmt(from, { day: "numeric", month: "short" }) + " to " + fmt(to, { day: "numeric", month: "short", year: "numeric" });
    } else if (period === "month") {
      from = monthKey(y, m + offset); to = H.shift(monthKey(y, m + offset + 1), -1);
      name = fmt(from, { month: "long", year: "numeric" });
    } else if (period === "year") {
      from = (y + offset) + "-01-01"; to = (y + offset) + "-12-31"; name = String(y + offset);
    } else {
      from = (H.firstDay(S()) || now).slice(0, 7) + "-01"; to = now; name = "All time";
    }
    return { from: from, to: to, end: to > now ? now : to, name: name, running: to > now };
  }

  function buckets(w) {
    var out = [], k;
    if (ui.period === "week" || ui.period === "month") {
      for (k = w.from; k <= w.to; k = H.shift(k, 1)) {
        var d = H.day(S(), k);
        out.push({ label: ui.period === "week" ? fmt(k, { weekday: "short" }) : String(+k.slice(8)), title: fmt(k, FULL), pages: d.pages, chapters: d.chapters, future: k > H.today() });
      }
      return out;
    }
    var many = H.span(w.from, w.to) > 370;
    for (k = w.from; k <= w.to; k = monthKey(+k.slice(0, 4), +k.slice(5, 7))) {
      var r = H.range(S(), k, H.shift(monthKey(+k.slice(0, 4), +k.slice(5, 7)), -1));
      out.push({ label: fmt(k, { month: "short" }) + (many && (k.slice(5, 7) === "01" || !out.length) ? " " + k.slice(2, 4) : ""), title: fmt(k, { month: "long", year: "numeric" }), pages: r.pages, chapters: r.chapters, future: k > H.today() });
    }
    return out;
  }

  function finishedIn(w) {
    return S().books.filter(function (b) {
      if (!b.archived || !b.finished) return false;
      var k = H.keyOf(new Date(b.finished));
      return k >= w.from && k <= w.end;
    });
  }

  function reports() {
    var w = windowFor(ui.period, ui.offset), r = H.range(S(), w.from, w.end), done = finishedIn(w);
    var first = H.firstDay(S()), canBack = ui.period !== "all" && first && windowFor(ui.period, ui.offset - 1).to >= first;

    var h = '<div class="printhead"><h1>' + (S().reader ? esc(S().reader) + "&rsquo;s reading" : "Reading report") + '</h1><p>The Reader&rsquo;s Register, a fan project. Not an Oxford University document.</p></div>' +
      '<div class="repbar noprint"><div class="seg">' + [["week", "Week"], ["month", "Month"], ["year", "Year"], ["all", "All time"]].map(function (o) {
        return '<button data-action="pperiod" data-v="' + o[0] + '" aria-pressed="' + (ui.period === o[0]) + '">' + o[1] + '</button>';
      }).join("") + '</div>' +
      (ui.period === "all" ? "" : '<div class="stepper"><button class="btn btn--icon btn--sm" data-action="pstep" data-delta="-1" aria-label="Earlier"' + (canBack ? "" : " disabled") + '>' + U.icons.left + '</button>' +
        '<strong>' + w.name + '</strong><button class="btn btn--icon btn--sm" data-action="pstep" data-delta="1" aria-label="Later"' + (ui.offset < 0 ? "" : " disabled") + '>' + U.icons.right + '</button></div>') +
      '<div class="row end"><button class="btn btn--sm" data-action="pprint">Print or save as PDF</button><button class="btn btn--sm" data-action="pcsv"' + (r.days ? "" : " disabled") + '>Download CSV</button></div></div>';

    if (!r.days && !done.length) {
      var u = H.undated(S());
      return h + '<div class="empty">' + U.ox("asleep") + '<h2>Nothing logged ' + (ui.period === "all" ? "yet" : "in " + (w.name.indexOf("week") > -1 ? w.name.toLowerCase() : w.name)) + '</h2><p>' +
        (u.pages ? "Your " + plural(u.pages, "earlier page") + " have no date, so reports cannot place them. You can add dates on the Tracker." :
          "Log a page or finish a chapter and your report starts to fill in.") + '</p><button class="btn btn--primary" data-action="goto" data-to="reading">Go to Reading</button></div>';
    }

    var cmp = compare(w);
    h += '<h2 class="sr">Report for ' + w.name + '</h2><p class="lead">' + summary(w, r, done) + '</p>';
    h += '<dl class="tiles" style="margin:0 0 16px">' +
      tile("Pages", num(r.pages), "", cmp && delta(r.pages, cmp.pages, cmp.name)) +
      tile("Chapters", num(r.chapters), "", cmp && delta(r.chapters, cmp.chapters, cmp.name)) +
      tile("Reading days", num(r.days), "of " + num(H.span(w.from, w.end) + 1), r.pages ? num(Math.round(r.pages / r.days)) + " pages on a reading day" : "") +
      tile("Books finished", num(done.length), "", done.length === 1 ? esc(done[0].title) : "") + '</dl>';

    var per = ui.period === "week" || ui.period === "month" ? "day" : "month";
    h += '<section class="sheet"><div class="section__head"><h2>' + (ui.measure === "pages" ? "Pages" : "Chapters") + ' each ' + per + '</h2><div class="seg noprint">' +
      [["pages", "Pages"], ["chapters", "Chapters"]].map(function (o) {
        return '<button data-action="pmeasure" data-v="' + o[0] + '" aria-pressed="' + (ui.measure === o[0]) + '">' + o[1] + '</button>';
      }).join("") + '</div></div><div class="chart" id="repChart"></div>' +
      '<details data-keep="reptable" class="noprint" style="margin-top:14px"><summary>Show as a table</summary><div class="scroll"><table class="table"><thead><tr><th>' + (per === "day" ? "Day" : "Month") +
      '</th><th class="n">Pages</th><th class="n">Chapters</th></tr></thead><tbody>' + buckets(w).filter(function (b) { return b.pages || b.chapters; }).map(function (b) {
        return '<tr><td>' + b.title + '</td><td class="n">' + num(b.pages) + '</td><td class="n">' + num(b.chapters) + '</td></tr>';
      }).join("") + '</tbody></table></div></details></section>';

    h += '<div class="reportcols">' + byBook(r) + unlocked(w) + '</div>';
    if (done.length) {
      h += '<section class="sheet" style="margin-top:16px"><h2>Books finished</h2><ul class="plain">' + done.map(function (b) {
        return '<li class="spread"><span><b style="font-family:var(--f-book);font-size:1.1rem">' + esc(b.title) + '</b><br><span class="quiet">' + (b.author ? esc(b.author) + ", " : "") + plural(b.pagesRead, "page") + '</span></span><span>' + (b.rating ? U.stars(b.rating) : "") + '</span></li>';
      }).join("") + '</ul></section>';
    }
    return h;
  }

  /* A period still running is compared with the same number of days last
     time round, never with a finished one. */
  function compare(w) {
    if (ui.period === "all") return null;
    var p = windowFor(ui.period, ui.offset - 1), first = H.firstDay(S());
    var end = w.running ? H.shift(p.from, H.span(w.from, w.end)) : p.to;
    if (end > p.to) end = p.to;
    if (!first || first > end) return null;
    var r = H.range(S(), p.from, end);
    return { pages: r.pages, chapters: r.chapters, name: (w.running ? "by this point " : "") +
      (ui.period === "week" ? (ui.offset ? "the week before" : "last week") : "in " + p.name.replace(/ \d{4}$/, "")) };
  }
  function delta(a, b, name) {
    return a === b ? "The same as " + name : num(Math.abs(a - b)) + (a > b ? " more than " : " fewer than ") + name;
  }

  function summary(w, r, done) {
    var bits = [], best = r.best || r.bestChapters;
    var when = ui.period === "all" ? "Since " + fmt(H.firstDay(S()) || H.today(), { day: "numeric", month: "long", year: "numeric" }) + " you"
      : /week$/.test(w.name) ? w.name + " you" : ui.period === "week" ? "In the week of " + fmt(w.from, { day: "numeric", month: "long" }) + " you" : "In " + w.name + " you";
    bits.push(when + " read " + told(r) + " over " + plural(r.days, "day") + (done.length ? " and finished " + plural(done.length, "book") : "") + ".");
    if (best && r.days > 1) bits.push("Your biggest day was " + fmt(best.key, FULL) + ", with " + (r.best ? plural(best.pages, "page") : plural(best.chapters, "chapter")) + ".");
    return bits.join(" ");
  }

  function byBook(r) {
    var m = ui.measure, list = Object.keys(r.books).map(function (k) { return r.books[k]; }).filter(function (b) { return b[m]; }).sort(function (a, b) { return b[m] - a[m]; });
    var top = list.length ? list[0][m] : 1, name = m === "pages" ? "Pages" : "Chapters";
    return '<section class="sheet"><h2>' + name + ' by book</h2>' + (list.length ? '<table class="table"><thead class="sr"><tr><th>Book</th><th class="bar">Share</th><th>' + name + '</th></tr></thead><tbody>' + list.map(function (b) {
      return '<tr><td><b>' + esc(OX.getBook(b.id).title) + '</b></td><td class="bar"><i style="width:' + (b[m] / top * 100).toFixed(1) + '%"></i></td><td class="n">' + num(b[m]) + '</td></tr>';
    }).join("") + '</tbody></table>' : '<p class="quiet">No ' + m + ' logged in this period. Try ' + (m === "pages" ? "Chapters" : "Pages") + ' above.</p>') + '</section>';
  }

  function unlocked(w) {
    var got = S().log.filter(function (e) { var k = H.keyOf(new Date(e.at)); return e.at && k >= w.from && k <= w.end; });
    var by = { alumni: [], colleges: [], videos: [] };
    got.forEach(function (e) { by[e.kind].push(e.ref); });
    var h = '<section class="sheet"><h2>What it unlocked</h2>';
    if (!got.length) return h + '<p class="quiet">Nothing new in this period. Finish a chapter to meet someone.</p></section>';
    h += '<p class="quiet" style="margin:0">' + [["alumni", "alumnus", "alumni"], ["colleges", "college"], ["videos", "lecture"]].filter(function (k) { return by[k[0]].length; }).map(function (k) {
      return plural(by[k[0]].length, k[1], k[2]);
    }).join(", ") + '</p>';
    var show = by.colleges.map(function (id) { return ["colleges", id, "college"]; }).concat(by.alumni.slice().reverse().map(function (id) { return ["alumni", id, "alumnus"]; }));
    return h + '<div class="opened">' + show.slice(0, 21).map(function (x) {
      var it = U.byId[x[0]][x[1]];
      return '<button style="border:0;background:none;padding:0;cursor:pointer" data-action="' + x[2] + '" data-id="' + x[1] + '" title="' + esc(it.name) + '" aria-label="' + esc(it.name) + '">' + U.thumb(x[0], it) + '</button>';
    }).join("") + '</div>' + (show.length > 21 ? '<p class="small" style="margin:10px 0 0">and ' + (show.length - 21) + ' more</p>' : "") + '</section>';
  }

  /* ---------------------------------------------------------- the column chart */
  function niceTop(v) {
    if (v <= 4) return 4;
    var p = Math.pow(10, Math.floor(Math.log(v) / Math.LN10)), n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 4 : n <= 6 ? 6 : n <= 8 ? 8 : 10) * p;
  }

  function drawChart() {
    var host = $("#repChart");
    if (!host) return;
    var data = buckets(windowFor(ui.period, ui.offset)), m = ui.measure, W = Math.max(280, host.clientWidth), Ht = 250;
    var goal = m === "pages" && (ui.period === "week" || ui.period === "month") ? S().goals.dailyPages : 0;
    var top = niceTop(Math.max.apply(null, data.map(function (d) { return d[m]; }).concat([goal, 1])));
    var L = 44, B = 28, T = 22, step = (W - L) / data.length, bw = Math.min(24, Math.max(3, step * 0.68));
    var y = function (v) { return T + (Ht - T - B) * (1 - v / top); }, s = "", ticks = top % 4 === 0 ? 4 : 2;
    for (var i = 0; i <= ticks; i++) {
      var v = top / ticks * i;
      s += '<line class="grid" x1="' + L + '" x2="' + W + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (L - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + num(v) + '</text>';
    }
    if (goal) {
      s += '<line class="goal" x1="' + L + '" x2="' + W + '" y1="' + y(goal) + '" y2="' + y(goal) + '"/>';
    }
    var every = Math.ceil((ui.period === "month" ? 26 : 40) / step);
    data.forEach(function (d, n) {
      var x = L + step * n, cx = x + step / 2, hgt = y(0) - y(d[m]), r = Math.min(4, hgt, bw / 2);
      s += '<g data-n="' + n + '"><rect class="band" x="' + x + '" y="' + T + '" width="' + step + '" height="' + (Ht - T - B) + '"/>' +
        (d[m] ? '<path class="col" d="M' + (cx - bw / 2) + ' ' + y(0) + 'v' + -(hgt - r) + 'q0 ' + -r + ' ' + r + ' ' + -r + 'h' + (bw - 2 * r) + 'q' + r + ' 0 ' + r + ' ' + r + 'v' + (hgt - r) + 'z"/>' : "") + '</g>';
      if (n % every === 0) s += '<text x="' + cx + '" y="' + (Ht - 8) + '" text-anchor="middle">' + d.label + '</text>';
    });
    if (goal) s += '<text class="goal-t" x="' + W + '" y="' + (y(goal) - 6) + '" text-anchor="end" style="paint-order:stroke;stroke:var(--surface);stroke-width:4px">Goal ' + num(goal) + '</text>';
    host.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + Ht + '" height="' + Ht + '" tabindex="0" role="img" aria-label="Column chart. Use the left and right arrow keys to read each value, or open the table below.">' + s + '</svg><div class="tip" hidden></div><div class="sr" aria-live="polite"></div>';

    var svg = $("svg", host), tip = $(".tip", host), said = $(".sr", host), at = -1;
    function show(n, speak) {
      $$(".hot", svg).forEach(function (g) { g.classList.remove("hot"); });
      at = n;
      tip.hidden = n < 0;
      if (n < 0) return;
      var d = data[n], g = $('[data-n="' + n + '"]', svg);
      g.classList.add("hot");
      tip.textContent = "";
      tip.appendChild(document.createElement("strong")).textContent = d.future ? "Still to come" : told(d).replace(/^n/, "N");
      tip.appendChild(document.createElement("span")).textContent = d.title + (goal ? ", goal " + num(goal) : "");
      var k = host.clientWidth / W, half = tip.offsetWidth / 2, x = (L + step * (n + .5)) * k;
      tip.style.left = Math.min(host.clientWidth - half, Math.max(half, x)) + "px";
      tip.style.top = (y(d[m]) - 8) + "px";
      if (speak) said.textContent = tip.textContent.replace(d.title, ". " + d.title);
    }
    svg.addEventListener("pointermove", function (e) { var g = e.target.closest("[data-n]"); show(g ? +g.dataset.n : -1); });
    svg.addEventListener("pointerdown", function (e) { var g = e.target.closest("[data-n]"); if (g) show(+g.dataset.n); });
    svg.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") show(-1); });
    svg.addEventListener("blur", function () { show(-1); });
    svg.addEventListener("keydown", function (e) {
      var d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      show(Math.min(data.length - 1, Math.max(0, at < 0 ? (d > 0 ? 0 : data.length - 1) : at + d)), true);
    });
  }

  function csv() {
    var w = windowFor(ui.period, ui.offset), rows = [["Date", "Book", "Author", "Pages", "Chapters"]];
    Object.keys(S().history.days).sort().forEach(function (k) {
      if (k < w.from || k > w.end) return;
      H.day(S(), k).books.forEach(function (b) { var x = OX.getBook(b.id); rows.push([k, x.title, x.author, b.pages, b.chapters]); });
    });
    U.download("reading-" + w.from + "-to-" + w.end + ".csv", "text/csv", "\ufeff" + rows.map(function (r) {
      return r.map(function (c) {
        var s = String(c);
        if (typeof c === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;   // never let a title run as a formula
        return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(",");
    }).join("\r\n"));
    U.toast("CSV downloaded");
  }

  /* ============================================================
     EVENTS (called from ui.js)
     ============================================================ */
  function click(act, el) {
    var v = el.dataset.v;
    switch (act) {
      case "ptab": ui.tab = v; U.render(); return true;
      case "pday": ui.day = v; U.render(); return true;
      case "pperiod": ui.period = v; ui.offset = 0; U.render(); return true;
      case "pstep": ui.offset = Math.min(0, ui.offset + (+el.dataset.delta)); U.render(); return true;
      case "pmeasure": ui.measure = v; U.render(); return true;
      case "pprint": window.print(); return true;
      case "pcsv": csv(); return true;
    }
    return false;
  }

  function submit(form) {
    if (form !== "undated") return;
    var id = +$("#udBook").value, day = $("#udDay").value;
    var pages = parseInt($("#udPages").value, 10) || 0, chapters = parseInt($("#udChapters").value, 10) || 0;
    if (!pages && !chapters) { U.toast("Enter how many pages or chapters"); $("#udPages").focus(); return; }
    if (!H.isKey(day) || day > H.today()) { U.toast("Choose today or an earlier day"); $("#udDay").focus(); return; }
    $("#udPages").value = ""; $("#udChapters").value = "";
    ui.day = day;
    var moved;
    U.change("Added to " + fmt(day, { day: "numeric", month: "long" }) + ".", null, function () { moved = H.assign(S(), id, day, pages, chapters); });
    if (!moved[0] && !moved[1]) U.toast("That book has no undated reading of that kind");
  }

  function mount() {
    drawChart();
    var grid = $("#heatGrid");
    if (grid) grid.addEventListener("keydown", function (e) {
      var n = { ArrowRight: 7, ArrowLeft: -7, ArrowUp: -1, ArrowDown: 1 }[e.key], from = e.target.dataset.v;
      if (!n || !from) return;
      e.preventDefault();
      var to = $('[data-v="' + H.shift(from, n) + '"]', grid);
      if (to) { e.target.tabIndex = -1; to.tabIndex = 0; to.focus(); }
    });
  }

  var timer;
  window.addEventListener("resize", function () { clearTimeout(timer); timer = setTimeout(drawChart, 120); });
  window.addEventListener("beforeprint", drawChart);

  window.OXPROGRESS = { view: view, mount: mount, click: click, submit: submit };
})();
