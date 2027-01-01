/* ============================================================
   notes.js: a notebook for every book

     Write    one page per chapter: a title, one sentence, and free notes
     Rewind   the whole book again, from the reader's own words
     Recall   chapter by chapter, from memory, then check

   A page is stored on its book as { t, s, x, at }: title, sentence, text
   and when it last changed. The text is light markup, one block a line,
   so it is small, easy to merge between devices and safe to display:

     # heading     - list item     > quote     anything else, a paragraph
     **bold**      __italic__      ==highlight==      \\ before a literal
   ============================================================ */
(function () {
  "use strict";

  var OX = window.OX, H = window.OXHISTORY, U = window.OXUI;
  var S = function () { return OX.state; };
  var $ = U.$, $$ = U.$$, esc = U.esc, num = U.num, plural = U.plural;

  var MAX = { t: 140, s: 600, x: 20000 };
  var ui = { book: 0, ch: 0, mode: "write", show: "all", find: "" };
  var recall = null;

  function icon(d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }

  /* ============================================================
     MARKUP
     ============================================================ */
  var MARKS = [["**", "b"], ["__", "i"], ["==", "m"]];

  function parse(line) {
    var runs = [], on = { b: false, i: false, m: false }, buf = "";
    function flush() { if (buf) runs.push({ text: buf, b: on.b, i: on.i, m: on.m }); buf = ""; }
    for (var n = 0; n < line.length; n++) {
      if (line[n] === "\\" && n + 1 < line.length) { buf += line[++n]; continue; }
      var two = line.substr(n, 2), hit = MARKS.filter(function (k) { return k[0] === two; })[0];
      if (hit) { flush(); on[hit[1]] = !on[hit[1]]; n++; } else buf += line[n];
    }
    flush();
    return runs;
  }
  function kind(line) {
    var k = { "# ": "h", "- ": "li", "> ": "q" }[line.slice(0, 2)];
    return k ? { k: k, text: line.slice(2) } : { k: "p", text: line };
  }
  function inline(line) {
    return parse(line).map(function (r) {
      var h = esc(r.text);
      // highlights are styled spans, not <mark>, so the browser's own toggle can split them
      if (r.m) h = '<span style="background-color:#F6DC8C">' + h + '</span>';
      if (r.i) h = "<em>" + h + "</em>";
      if (r.b) h = "<strong>" + h + "</strong>";
      return h;
    }).join("");
  }
  function toHtml(text) {
    var out = "", list = false;
    String(text || "").split("\n").forEach(function (line) {
      var b = kind(line), h = inline(b.text);
      if (b.k === "li" && !list) { out += "<ul>"; list = true; }
      if (b.k !== "li" && list) { out += "</ul>"; list = false; }
      out += b.k === "li" ? "<li>" + (h || "<br>") + "</li>" : b.k === "h" ? "<h3>" + (h || "<br>") + "</h3>"
        : b.k === "q" ? "<blockquote>" + (h || "<br>") + "</blockquote>" : "<p>" + (h || "<br>") + "</p>";
    });
    return out + (list ? "</ul>" : "");
  }
  function plain(line) { return parse(kind(line).text).map(function (r) { return r.text; }).join(""); }
  function plainText(text) { return String(text || "").split("\n").map(plain).join("\n"); }

  /* Reading the editor back. Browsers and pasted content disagree about
     elements, so this goes by what the reader sees: blocks, and whether
     each stretch of text is bold, italic or highlighted. */
  function quoteText(s) { return s.replace(/\\/g, "\\\\").replace(/([*_=])(?=\1)/g, "\\$1").replace(/([*_=])$/, "\\$1"); }
  function runsToLine(runs) {
    var joined = [];
    runs.forEach(function (r) {
      var last = joined[joined.length - 1];
      if (last && last.b === r.b && last.i === r.i && last.m === r.m) last.text += r.text; else joined.push({ text: r.text, b: r.b, i: r.i, m: r.m });
    });
    return joined.map(function (r) {
      var core = r.text.trim();
      if (!core) return r.text;
      var at = r.text.indexOf(core), s = quoteText(core);
      MARKS.forEach(function (k) { if (r[k[1]]) s = k[0] + s + k[0]; });
      return r.text.slice(0, at) + s + r.text.slice(at + core.length);
    }).join("");
  }
  // Chrome writes the page's own colours onto text it moves, so only ours counts
  function lit(colour) { return /246, ?220, ?140|#F6DC8C/i.test(colour); }
  function fromDom(root) {
    var lines = [], cur = null;
    function end() {
      if (!cur) return;
      var parts = [[]];
      cur.runs.forEach(function (r) { if (r === "\n") parts.push([]); else parts[parts.length - 1].push(r); });
      if (parts.length > 1 && !parts[parts.length - 1].length) parts.pop();   // the <br> browsers keep in a block
      parts.forEach(function (p) {
        var s = runsToLine(p).replace(/\u00a0/g, " ").replace(/\s+$/, "");
        lines.push(cur.k === "h" ? "# " + s : cur.k === "li" ? "- " + s : cur.k === "q" ? "> " + s : s.replace(/^([#\->]) /, "\\$1 "));
      });
      cur = null;
    }
    function walk(node, f, k) {
      Array.prototype.forEach.call(node.childNodes, function (n) {
        if (n.nodeType === 3) {
          var text = n.nodeValue.replace(/[\n\r\t]+/g, " ");
          if (!cur && !text.trim()) return;
          cur = cur || { k: k, runs: [] };
          cur.runs.push({ text: text, b: f.b, i: f.i, m: f.m });
          return;
        }
        if (n.nodeType !== 1) return;
        var tag = n.tagName;
        if (tag === "BR") { cur = cur || { k: k, runs: [] }; cur.runs.push("\n"); return; }
        if (/^(SCRIPT|STYLE|IMG|SVG)$/i.test(tag)) return;
        var st = n.style, g = { b: f.b, i: f.i, m: f.m };
        if (/^(B|STRONG)$/.test(tag)) g.b = true;
        if (/^(I|EM)$/.test(tag)) g.i = true;
        if (tag === "MARK") g.m = true;
        if (st.fontWeight) g.b = st.fontWeight === "bold" || +st.fontWeight >= 600;
        if (st.fontStyle) g.i = st.fontStyle === "italic";
        if (st.backgroundColor) g.m = lit(st.backgroundColor);
        var kn = /^H[1-6]$/.test(tag) ? "h" : tag === "LI" ? "li" : tag === "BLOCKQUOTE" ? "q" : null;
        if (kn || /^(P|DIV|UL|OL)$/.test(tag)) {
          end();
          if (kn === "h") g.b = false;
          walk(n, g, kn || (/^(UL|OL)$/.test(tag) ? "li" : k));
          end();
        } else walk(n, g, k);
      });
    }
    walk(root, { b: false, i: false, m: false }, "p");
    end();
    // blocks with nothing in them yet are not worth keeping at either end
    while (lines.length && /^([#\->] )?\s*$/.test(lines[lines.length - 1])) lines.pop();
    while (lines.length && !lines[0].trim()) lines.shift();
    return lines.join("\n");
  }

  /* ============================================================
     PAGES
     ============================================================ */
  function page(b, ch) { return (b.notes && b.notes[ch]) || { t: "", s: "", x: "", at: 0 }; }
  function filled(p) { return !!(p.t || p.s || p.x); }
  function put(b, ch, patch) {
    b.notes = b.notes || {};
    var p = page(b, ch), q = { t: p.t, s: p.s, x: p.x, at: Date.now() };
    Object.keys(patch).forEach(function (k) { q[k] = String(patch[k]).slice(0, MAX[k]); });
    if (filled(q)) b.notes[ch] = q; else delete b.notes[ch];
  }
  // chapters beyond the count stay reachable if they hold notes
  function last(b) { return Math.max.apply(null, [b.totalChapters].concat(Object.keys(b.notes || {}).map(Number))); }
  function noted(b) { return Object.keys(b.notes || {}).filter(function (k) { return +k > 0 && filled(b.notes[k]); }).length; }
  function touched(b) { return Math.max.apply(null, [0].concat(Object.keys(b.notes || {}).map(function (k) { return b.notes[k].at || 0; }))); }
  function hasAny(b) { return !!(b.review || Object.keys(b.notes || {}).length); }
  function name(b, ch) { return ch ? "Chapter " + ch + (page(b, ch).t ? ": " + page(b, ch).t : "") : "The whole book"; }
  function current(b) { var n = b.chapters.indexOf(false); return n < 0 ? b.totalChapters : n + 1; }
  function finishedLast(b) { return b.chapters.lastIndexOf(true) + 1; }
  function ago(at) {
    var n = H.span(H.keyOf(new Date(at)), H.today());
    return n <= 0 ? "today" : n === 1 ? "yesterday" : n < 7 ? n + " days ago" : new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
  }

  var timer = null;
  function saveSoon() {
    U.clearUndo();   // undoing an earlier change must not take these words with it
    var s = $("#nbSaved"); if (s) s.textContent = "Saving\u2026";
    clearTimeout(timer); timer = setTimeout(flush, 500);
  }
  function flush() {
    if (!timer) return;
    clearTimeout(timer); timer = null;
    OX.save();
    var s = $("#nbSaved"); if (s) s.textContent = "Saved";
  }

  function link(b, ch, mode) { return "notes/" + b.id + "/" + (mode === "rewind" ? "rewind" : ch); }

  /* ============================================================
     ALL NOTEBOOKS
     ============================================================ */
  function index() {
    var books = S().books.slice().sort(function (a, b) { return touched(b) - touched(a) || a.archived - b.archived; });
    var h = '<header class="pagehead pagehead--pal">' + window.OXCARDS.pal("wren-glow") + '<div><h1>Notes</h1><p>A notebook for every book, with a page for every chapter. Write a little as you go, then rewind the whole story in your own words.</p></div></header>';
    if (!books.length) {
      return h + '<div class="empty"><h2>No notebooks yet</h2><p>Add a book and its notebook appears here, one page for each chapter.</p><button class="btn btn--primary" data-action="addfirst">Add a book</button></div>';
    }
    return h + '<div class="filters"><label class="sr" for="findNotes">Search all your notes</label><input class="input nb__find" id="findNotes" type="search" placeholder="Search all your notes" value="' + esc(ui.find) + '"></div>' +
      '<div id="notesList">' + (ui.find.trim() ? results() : shelf(books)) + '</div>';
  }

  function shelf(books) {
    return '<div class="nbs">' + books.map(function (b) {
      var n = noted(b), at = touched(b), write = b.archived ? 0 : current(b);
      return '<article class="nb">' + U.spine(b, "nb__spine") + '<div><h2>' + esc(b.title) + '</h2>' + (b.author ? '<p class="byline">' + esc(b.author) + '</p>' : "") +
        '<p class="quiet nb__meta">' + (n ? num(n) + " of " + plural(last(b), "chapter") + " noted" : hasAny(b) ? "Notes on the whole book" : "Nothing written yet") + (at ? ", last " + ago(at) : "") + '</p>' +
        '<div class="row"><button class="btn btn--sm' + (hasAny(b) && b.archived ? "" : " btn--primary") + '" data-action="nbgo" data-to="' + link(b, write) + '">' + (write ? "Write chapter " + write : "Open notebook") + '</button>' +
        (hasAny(b) ? '<button class="btn btn--sm' + (b.archived ? " btn--primary" : "") + '" data-action="nbgo" data-to="' + link(b, 0, "rewind") + '">Rewind</button>' : "") + '</div></div></article>';
    }).join("") + '</div>';
  }

  function results() {
    var q = ui.find.trim().toLowerCase(), hits = [];
    S().books.forEach(function (b) {
      for (var ch = 0; ch <= last(b); ch++) {
        var p = page(b, ch), all = [p.t, p.s, ch ? "" : b.review].concat(plainText(p.x).split("\n"));
        var line = all.filter(function (l) { return l && l.toLowerCase().indexOf(q) > -1; })[0];
        if (line) hits.push({ b: b, ch: ch, line: line });
      }
    });
    if (!hits.length) return '<div class="empty"><h2>No notes mention that</h2><p>Try a shorter word, or a character&rsquo;s name.</p></div>';
    return '<p class="quiet">' + plural(hits.length, "page") + ' found.</p><div class="hits">' + hits.slice(0, 80).map(function (h) {
      var at = h.line.toLowerCase().indexOf(q), from = Math.max(0, at - 60), cut = h.line.slice(from, at + q.length + 110), i = at - from;
      return '<button data-action="nbgo" data-to="' + link(h.b, h.ch) + '"><b>' + esc(h.b.title) + '</b><span class="small">' + esc(name(h.b, h.ch)) + '</span><span class="hits__line">' + (from ? "&hellip;" : "") +
        esc(cut.slice(0, i)) + "<mark>" + esc(cut.slice(i, i + q.length)) + "</mark>" + esc(cut.slice(i + q.length)) + (from + cut.length < h.line.length ? "&hellip;" : "") + '</span></button>';
    }).join("") + '</div>';
  }

  /* ============================================================
     THE NOTEBOOK
     ============================================================ */
  var TOOLS = [
    ["bold", "Bold", "Ctrl B", "<b>B</b>"], ["italic", "Italic", "Ctrl I", "<i>I</i>"],
    ["mark", "Highlight", "Ctrl Shift H", icon('<path d="m14.500 4.500 5 5L10 19H5v-5z"/><path d="M4 22h16"/>'.replace(/(\.\d)00/g, "$1"))],
    ["h", "Heading", "# and a space", "<b>H</b>"],
    ["li", "List", "- and a space", icon('<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.500 6h.01M4.500 12h.01M4.500 18h.01"/>'.replace(/(\.\d)00/g, "$1"))],
    ["q", "Quote", "> and a space", icon('<path d="M9.500 7C6.500 8 5 10 5 13v4h5v-5H7.500M19 7c-3 1-4.500 3-4.500 6v4h5v-5H17"/>'.replace(/(\.\d)00/g, "$1"))]
  ];
  var STARTERS = [
    ["What happened", "# What happened\n- "], ["People", "# People\n- "], ["Key ideas", "# Key ideas\n- "], ["A line to keep", "> "], ["My questions", "# My questions\n- "]
  ];

  function head(b) {
    return '<header class="nbhead noprint"><button class="btn btn--sm btn--plain" data-action="nbgo" data-to="notes">' + U.icons.left + 'All notebooks</button>' +
      '<h1>' + esc(b.title) + '</h1><div class="seg">' + [["write", "Write"], ["rewind", "Rewind"]].map(function (o) {
        return '<button data-action="nbgo" data-to="' + link(b, ui.ch, o[0]) + '" aria-pressed="' + (ui.mode === o[0]) + '">' + o[1] + '</button>';
      }).join("") + '</div></header>';
  }

  function chapters(b) {
    var out = "";
    for (var ch = 0; ch <= last(b); ch++) {
      var p = page(b, ch), has = ch ? filled(p) : filled(p) || b.review;
      out += '<button data-action="nbgo" data-to="' + link(b, ch) + '"' + (ch === ui.ch ? ' aria-current="true"' : "") + ' class="' + (has ? "has" : "") + '"><span class="nbch__n">' + (ch || "&#9733;") + '</span><span class="nbch__t">' +
        (ch ? esc(p.t || p.s || (b.chapters[ch - 1] ? "Finished, no notes yet" : ch === current(b) ? "Reading now" : "Not read yet")) : "The whole book") + '</span>' + (has ? '<span class="sr">has notes</span>' : "") + '</button>';
    }
    return out;
  }

  function write(b) {
    var ch = ui.ch, p = page(b, ch), end = last(b), mac = /Mac|iP/.test(navigator.platform || "");
    return head(b) + '<div class="nbook"><nav class="nbch noprint" aria-label="Chapters" data-scroll="nbch">' + chapters(b) + '</nav>' +
      '<div class="nbmain"><div class="nbjump"><label class="sr" for="nbJump">Chapter</label><select class="input" id="nbJump" data-action="nbjump">' + (function () {
        var o = ""; for (var i = 0; i <= end; i++) o += '<option value="' + i + '"' + (i === ch ? " selected" : "") + '>' + esc(name(b, i)) + '</option>'; return o;
      })() + '</select></div>' +
      '<article class="page" id="nbPage" data-book="' + b.id + '" data-ch="' + ch + '">' +
      (ch ? '<div class="page__title"><span>Chapter ' + ch + '</span><input id="nbT" data-note="t" maxlength="140" value="' + esc(p.t) + '" placeholder="Give it a title" aria-label="Title of chapter ' + ch + '" autocomplete="off"></div>' +
        '<label class="page__label" for="nbS">In one sentence</label><textarea id="nbS" data-note="s" maxlength="600" rows="1" placeholder="What happened, or what was the point?">' + esc(p.s) + '</textarea>'
        : '<div class="page__title"><span>The whole book</span></div><label class="page__label" for="nbS">What you make of it</label><textarea id="nbS" data-note="review" maxlength="4000" rows="1" placeholder="What is it about, and what will stay with you?">' + esc(b.review) + '</textarea>') +
      '<div class="tools noprint" role="toolbar" aria-label="Formatting">' + TOOLS.map(function (t) {
        return '<button type="button" data-tool="' + t[0] + '" aria-pressed="false" aria-label="' + t[1] + '" title="' + t[1] + " (" + t[2].replace("Ctrl", mac ? "\u2318" : "Ctrl") + ')">' + t[3] + '</button>';
      }).join("") + '<span class="tools__end"><button type="button" class="tools__quiet" data-action="nbquiet" aria-pressed="' + (document.documentElement.dataset.quiet === "1") + '">Quiet page</button></span></div>' +
      '<div class="starters noprint" id="nbStart"' + (p.x ? " hidden" : "") + '><span>Start with</span>' + STARTERS.map(function (s, i) {
        return '<button type="button" class="btn btn--sm" data-action="nbstart" data-v="' + i + '">' + s[0] + '</button>';
      }).join("") + '</div>' +
      '<div class="ed" id="nbX" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Notes for ' + esc(name(b, ch)) + '" data-placeholder="Write anything. It saves as you type." data-empty="' + (p.x ? 0 : 1) + '">' + toHtml(p.x) + '</div>' +
      '<footer class="page__foot noprint"><span id="nbSaved" role="status">' + (p.at ? "Saved" : "") + '</span><span id="nbWords">' + words(p.x) + '</span></footer></article>' +
      '<div class="nbturn noprint">' + turn(b, ch - 1, "left") + turn(b, ch + 1, "right") + '</div></div></div>';
  }
  function turn(b, ch, side) {
    if (ch < 0 || ch > last(b)) return "<span></span>";
    return '<button class="btn" data-action="nbgo" data-to="' + link(b, ch) + '">' + (side === "left" ? U.icons.left : "") + '<span>' + (ch ? "Chapter " + ch : "The whole book") + '</span>' + (side === "right" ? U.icons.right : "") + '</button>';
  }
  function words(x) { var t = plainText(x).trim(); return t ? plural(t.split(/\s+/).length, "word") : ""; }

  /* ============================================================
     REWIND
     ============================================================ */
  function highlights(x) {
    return String(x || "").split("\n").map(function (line) {
      var b = kind(line);
      if (b.k === "q" && b.text.trim()) return "> " + b.text;
      return parse(b.text).filter(function (r) { return r.m; }).map(function (r) { return "- " + runsToLine([{ text: r.text, b: r.b, i: r.i, m: false }]); }).join("\n");
    }).filter(Boolean).join("\n");
  }

  function rewind(b) {
    if (recall && recall.book === b.id) return head(b) + recallView(b);
    var n = 0, body = "", thin = 0;
    for (var ch = 0; ch <= last(b); ch++) {
      var p = page(b, ch), lead = ch ? p.s : b.review, x = ui.show === "all" ? p.x : ui.show === "marks" ? highlights(p.x) : "";
      if (ui.show === "marks" ? !x : !(filled(p) || lead)) continue;
      if (ui.show === "short" && !lead && ch) thin++;
      n++;
      body += '<section class="rw"><div class="rw__head"><h2>' + esc(name(b, ch)) + '</h2><button class="btn btn--sm btn--plain noprint" data-action="nbgo" data-to="' + link(b, ch) + '" aria-label="Edit notes for ' + esc(name(b, ch)) + '">Edit</button></div>' +
        (lead && ui.show !== "marks" ? '<p class="rw__lead">' + esc(lead).replace(/\n/g, "<br>") + '</p>' : ui.show === "short" && ch ? '<p class="small">No one-sentence summary yet.</p>' : "") + (x ? '<div class="ed ed--read">' + toHtml(x) + '</div>' : "") + '</section>';
    }
    return head(b) + '<div class="rwbar noprint"><div class="seg">' + [["short", "In short"], ["marks", "Highlights"], ["all", "Everything"]].map(function (o) {
      return '<button data-action="nbshow" data-v="' + o[0] + '" aria-pressed="' + (ui.show === o[0]) + '">' + o[1] + '</button>';
    }).join("") + '</div><div class="row">' + (testable(b).length ? '<button class="btn btn--sm btn--primary" data-action="nbrecall">Test my memory</button>' : "") +
      '<button class="btn btn--sm" data-action="nbprint">Print</button><button class="btn btn--sm" data-action="nbexport">Download</button></div></div>' +
      '<div class="printhead"><h1>' + esc(b.title) + '</h1><p>' + esc(b.author) + '</p></div>' +
      (n ? '<article class="rwpage">' + body + '</article>' : '<div class="empty">' + U.ox("asleep") + '<h2>' + (ui.show === "marks" ? "No highlights yet" : "Nothing to rewind yet") + '</h2><p>' +
        (ui.show === "marks" ? "Highlight a phrase or add a quote on any page, and it is gathered here." : "Write one sentence after each chapter and the whole book comes back in a minute.") +
        '</p><button class="btn btn--primary" data-action="nbgo" data-to="' + link(b, current(b)) + '">Write chapter ' + current(b) + '</button></div>');
  }

  /* ---------------------------------------------------------- recall */
  function testable(b) {
    var out = [];
    for (var ch = 1; ch <= last(b); ch++) { var p = page(b, ch); if (p.s || p.x) out.push(ch); }
    return out;
  }
  function recallView(b) {
    var r = recall, ch = r.list[r.at];
    if (r.at >= r.list.length) {
      var got = r.list.length - r.missed.length;
      return '<div class="recall">' + window.OXCARDS.pal(r.missed.length ? "wren-glow" : "wren-dazzling") + '<h2>You remembered ' + num(got) + " of " + num(r.list.length) + '</h2>' +
        (r.missed.length ? '<p class="quiet">Worth another look:</p><div class="row">' + r.missed.map(function (c) { return '<button class="btn btn--sm" data-action="nbgo" data-to="' + link(b, c) + '">' + esc(name(b, c)) + '</button>'; }).join("") + '</div>' : '<p class="quiet">Every chapter, from memory. The book is yours now.</p>') +
        '<div class="row" style="margin-top:22px">' + (r.missed.length ? '<button class="btn btn--primary" data-action="nbrecall" data-v="missed">Try those again</button>' : "") + '<button class="btn" data-action="nbstop">Back to Rewind</button></div></div>';
    }
    var p = page(b, ch);
    return '<div class="recall"><p class="quiet num">' + (r.at + 1) + " of " + r.list.length + '</p>' + U.meter(U.pct(r.at, r.list.length), false, r.at + " of " + r.list.length + " chapters done") +
      '<h2>' + esc(name(b, ch)) + '</h2>' + (r.shown
        ? '<div class="recall__answer">' + (p.s ? '<p class="rw__lead">' + esc(p.s) + '</p>' : "") + (p.x ? '<div class="ed ed--read">' + toHtml(p.x) + '</div>' : "") + '</div><div class="row"><button class="btn btn--primary" data-action="nbmark" data-v="1">I remembered</button><button class="btn" data-action="nbmark" data-v="0">Not quite</button></div>'
        : '<p class="recall__ask">What happened here? Say it in your head, or out loud, before you look.</p><div class="row"><button class="btn btn--primary" data-action="nbreveal">Show my notes</button></div>') +
      '<button class="btn btn--sm btn--plain" style="margin-top:18px" data-action="nbstop">Stop</button></div>';
  }

  /* ============================================================
     ON OTHER PAGES
     ============================================================ */
  /* Home: where the story had got to, and a quick place to catch a thought */
  function quick(b) {
    var done = finishedLast(b), p = done ? page(b, done) : null, now = current(b), opts = "";
    var h = p && p.s ? '<p class="lasttime"><strong>Last time,</strong> in chapter ' + done + ': ' + esc(p.s) + '</p>'
      : done ? '<p class="lasttime"><button class="linkish" data-action="nbgo" data-to="' + link(b, done) + '">Sum up chapter ' + done + ' in one sentence</button> while it is fresh.</p>' : "";
    for (var i = 0; i <= last(b); i++) opts += '<option value="' + i + '"' + (i === now ? " selected" : "") + '>' + (i ? "Chapter " + i : "Whole book") + '</option>';
    return h + '<form class="quick" data-form="quicknote" data-id="' + b.id + '"><label class="sr" for="qnText">Quick note</label><textarea class="textarea" id="qnText" data-draft maxlength="2000" placeholder="Catch a thought or a line worth keeping"></textarea>' +
      '<div class="row"><label class="sr" for="qnCh">Save it to</label><select class="input" id="qnCh" data-draft>' + opts + '</select><button class="btn btn--sm">Add note</button><button type="button" class="btn btn--sm btn--plain" data-action="nbgo" data-to="' + link(b, now) + '">Open notebook</button></div></form>';
  }
  function buttons(b) {
    var n = noted(b);
    return '<button class="btn" data-action="nbgo" data-to="' + link(b, b.archived ? 0 : current(b)) + '">' + (n ? "Notes (" + n + ")" : "Write notes") + '</button>' + (hasAny(b) && b.archived ? '<button class="btn" data-action="nbgo" data-to="' + link(b, 0, "rewind") + '">Rewind</button>' : "");
  }

  /* ============================================================
     VIEW, ROUTES, EVENTS
     ============================================================ */
  function path(parts) {
    flush();
    var b = OX.getBook(+parts[0]);
    if (!b) { ui.book = 0; recall = null; quiet(false); return; }
    if (ui.book !== b.id) recall = null;
    ui.book = b.id;
    ui.mode = parts[1] === "rewind" ? "rewind" : "write";
    if (ui.mode === "write") { ui.ch = Math.min(last(b), Math.max(0, parseInt(parts[1], 10) || 0)); recall = null; } else quiet(false);
  }
  function view() {
    var b = ui.book && OX.getBook(ui.book);
    return !b ? index() : ui.mode === "rewind" ? rewind(b) : write(b);
  }
  function title() {
    var b = ui.book && OX.getBook(ui.book);
    return b ? (ui.mode === "rewind" ? "Rewind" : name(b, ui.ch)) + ", " + b.title : "Notes";
  }

  /* A redraw can arrive while someone is writing (another device synced).
     If their page says the same thing, the live one goes straight back in,
     cursor and undo history included. */
  function hold() {
    var pg = $("#nbPage"); if (!pg) return null;
    var sel = window.getSelection(), r = sel.rangeCount && pg.contains(sel.anchorNode) ? [sel.anchorNode, sel.anchorOffset, sel.focusNode, sel.focusOffset] : null;   // a Range would be emptied when the page is lifted out
    return { el: pg, active: pg.contains(document.activeElement) ? document.activeElement : null, range: r, book: pg.dataset.book, ch: pg.dataset.ch, now: reading(pg) };
  }
  function reading(pg) {
    var t = $("#nbT", pg), s = $("#nbS", pg);
    return JSON.stringify([t ? t.value : "", s.value, fromDom($("#nbX", pg))]);
  }
  function mount(held) {
    var pg = $("#nbPage");
    if (pg && held && held.book === pg.dataset.book && held.ch === pg.dataset.ch && held.now === reading(pg)) {
      pg.replaceWith(held.el);
      if (held.active) {
        held.active.focus({ preventScroll: true });
        if (held.range) { window.getSelection().setBaseAndExtent(held.range[0], held.range[1], held.range[2], held.range[3]); }
      }
    } else if (pg) {
      try { document.execCommand("defaultParagraphSeparator", false, "p"); document.execCommand("styleWithCSS", false, false); } catch (e) {}
    }
    grow($("#nbS"));
    var cur = $('.nbch [aria-current="true"]'), nav = $(".nbch");
    if (cur && nav && (cur.offsetTop < nav.scrollTop || cur.offsetTop + cur.offsetHeight > nav.scrollTop + nav.clientHeight)) nav.scrollTop = cur.offsetTop - nav.clientHeight / 2;
  }
  function grow(t) { if (t) { t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; } }

  function quiet(on) { document.documentElement.dataset.quiet = on ? "1" : "0"; }

  /* ---------------------------------------------------------- the editor */
  function block() {
    var sel = window.getSelection(), ed = $("#nbX");
    if (!ed || !sel.rangeCount || !ed.contains(sel.anchorNode)) return null;
    var n = sel.anchorNode;
    while (n && n !== ed && !/^(P|DIV|LI|H[1-6]|BLOCKQUOTE)$/.test(n.nodeName)) n = n.parentNode;
    return n === ed ? null : n;
  }
  function state(tool) {
    var b = block(), tag = b ? b.nodeName : "";
    if (tool === "h") return /^H/.test(tag);
    if (tool === "li") return tag === "LI";
    if (tool === "q") return tag === "BLOCKQUOTE" || !!(b && b.closest("blockquote"));
    if (tool === "mark") {
      var n = window.getSelection().anchorNode, ed = $("#nbX");
      for (n = n && n.nodeType === 3 ? n.parentNode : n; n && n !== ed; n = n.parentNode) if (n.style && n.style.backgroundColor) return lit(n.style.backgroundColor);
      return false;
    }
    return document.queryCommandState(tool) && !(tool === "bold" && /^H/.test(tag));
  }
  function run(tool) {
    var ed = $("#nbX"); if (!ed) return;
    if (document.activeElement !== ed) ed.focus();
    var on = state(tool);
    if (tool === "mark") {
      document.execCommand("styleWithCSS", false, true);
      if (!document.execCommand("hiliteColor", false, on ? "transparent" : "#F6DC8C")) document.execCommand("backColor", false, on ? "transparent" : "#F6DC8C");
      document.execCommand("styleWithCSS", false, false);
    } else if (tool === "li") {
      if (!on && (state("h") || state("q"))) document.execCommand("formatBlock", false, "p");
      document.execCommand("insertUnorderedList");
    } else if (tool === "h" || tool === "q") {
      if (state("li")) document.execCommand("insertUnorderedList");
      if (on && tool === "q") { document.execCommand("outdent"); if (state("q")) document.execCommand("formatBlock", false, "p"); }
      else document.execCommand("formatBlock", false, on ? "p" : tool === "h" ? "h3" : "blockquote");
    } else document.execCommand(tool);
    if (/^(h|li|q)$/.test(tool) && !block()) document.execCommand("formatBlock", false, "p");
    edited(); lights();
  }
  function lights() {
    $$("[data-tool]").forEach(function (b) { b.setAttribute("aria-pressed", !!state(b.dataset.tool)); });
  }
  function edited() {
    var ed = $("#nbX"), pg = $("#nbPage"), b = pg && OX.getBook(+pg.dataset.book);
    if (!b) return;
    var x = fromDom(ed);
    put(b, +pg.dataset.ch, { x: x });
    ed.dataset.empty = x || ed.querySelector("li,h3,blockquote") ? 0 : 1;
    $("#nbStart").hidden = !!x;
    $("#nbWords").textContent = x.length >= MAX.x ? "This page is full. Carry on in the next chapter." : words(x);
    relist(b); saveSoon();
  }
  function relist(b) {
    var nav = $(".nbch"); if (!nav) return;
    var at = nav.scrollTop; nav.innerHTML = chapters(b); nav.scrollTop = at;
  }

  function input(el) {
    if (el.id === "findNotes") {
      ui.find = el.value;
      $("#notesList").innerHTML = ui.find.trim() ? results() : shelf(S().books.slice().sort(function (a, b) { return touched(b) - touched(a) || a.archived - b.archived; }));
      return true;
    }
    if (el.id === "nbX") { edited(); lights(); return true; }
    if (!el.dataset.note) return false;
    var pg = $("#nbPage"), b = OX.getBook(+pg.dataset.book);
    if (!b) return true;
    if (el.dataset.note === "review") b.review = el.value.slice(0, 4000);
    else { var patch = {}; patch[el.dataset.note] = el.value.replace(/\n+/g, " "); put(b, +pg.dataset.ch, patch); }
    if (el.tagName === "TEXTAREA") grow(el);
    relist(b); saveSoon();
    return true;
  }

  function keydown(e) {
    if (e.key === "Escape" && document.documentElement.dataset.quiet === "1" && $("#scrim").hidden && $("#ceremony").hidden) { quiet(false); $('[data-action="nbquiet"]').setAttribute("aria-pressed", "false"); return; }
    var el = e.target;
    if (e.key === "Enter" && !e.isComposing && el.dataset && (el.dataset.note === "t" || el.dataset.note === "s")) {
      e.preventDefault(); (el.dataset.note === "t" ? $("#nbS") : $("#nbX")).focus(); return;
    }
    if (el.id !== "nbX" || e.isComposing) return;
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "h") { e.preventDefault(); run("mark"); return; }
    var sel = window.getSelection(), b = block();
    if (e.key === " " && sel.isCollapsed && sel.anchorNode.nodeType === 3) {
      // "- ", "# " and "> " at the start of a line become a list, heading or quote
      var before = sel.anchorNode.nodeValue.slice(0, sel.anchorOffset), tool = { "-": "li", "*": "li", "#": "h", ">": "q" }[before];
      if (tool && (!b || /^(P|DIV)$/.test(b.nodeName)) && !sel.anchorNode.previousSibling) { e.preventDefault(); document.execCommand("delete"); run(tool); }
      return;
    }
    if (e.key === "Enter" && !e.shiftKey && b && /^(H[1-6]|BLOCKQUOTE)$/.test(b.nodeName)) {
      // leaving a heading or a finished quote returns to ordinary writing
      if (!b.textContent.trim()) { e.preventDefault(); document.execCommand("formatBlock", false, "p"); edited(); lights(); return; }
      var r = document.createRange(); r.selectNodeContents(b); r.setStart(sel.focusNode, sel.focusOffset);
      if (!r.toString().trim()) { e.preventDefault(); document.execCommand("insertParagraph"); document.execCommand("formatBlock", false, "p"); edited(); lights(); }
    }
    if (e.key === "Backspace" && sel.isCollapsed && b && /^(H[1-6]|BLOCKQUOTE|LI)$/.test(b.nodeName)) {
      var q = document.createRange(); q.selectNodeContents(b); q.setEnd(sel.anchorNode, sel.anchorOffset);
      if (!q.toString()) { e.preventDefault(); run(b.nodeName === "LI" ? "li" : b.nodeName === "BLOCKQUOTE" ? "q" : "h"); }
    }
  }

  function paste(e) {
    if (e.target.closest && e.target.closest("#nbX")) {
      var text = (e.clipboardData || window.clipboardData).getData("text/plain");
      e.preventDefault();
      // each pasted line becomes its own paragraph; fonts and colours stay behind
      var html = text.replace(/\r/g, "").split(/\n+/).map(function (l) { return l.trim(); }).filter(Boolean);
      if (html.length > 1) document.execCommand("insertHTML", false, html.map(function (l) { return "<p>" + esc(l) + "</p>"; }).join(""));
      else document.execCommand("insertText", false, html[0] || "");
    }
  }

  function click(act, el) {
    var b = ui.book && OX.getBook(ui.book), v = el.dataset.v;
    switch (act) {
      case "nbgo": if (!$("#scrim").hidden) U.leaveModal(); U.go(el.dataset.to); return true;
      case "nbshow": ui.show = v; U.render(); return true;
      case "nbquiet": { var on = document.documentElement.dataset.quiet !== "1"; quiet(on); el.setAttribute("aria-pressed", on); grow($("#nbS")); return true; }
      case "nbstart": {
        var ed = $("#nbX"); ed.focus(); ed.innerHTML = toHtml(STARTERS[+v][1]);
        var sel = window.getSelection(), r = document.createRange(); r.selectNodeContents(ed.lastChild.lastChild && ed.lastChild.nodeName === "UL" ? ed.lastChild.lastChild : ed.lastChild); r.collapse(true); sel.removeAllRanges(); sel.addRange(r);
        edited(); lights(); return true;
      }
      case "nbrecall": recall = { book: b.id, list: v === "missed" ? recall.missed : testable(b), at: 0, shown: false, missed: [] }; U.render(); window.scrollTo(0, 0); return true;
      case "nbreveal": recall.shown = true; U.render(); $('[data-action="nbmark"]').focus({ preventScroll: true }); return true;
      case "nbmark": if (v === "0") recall.missed.push(recall.list[recall.at]); recall.at++; recall.shown = false; U.render(); window.scrollTo(0, 0); return true;
      case "nbstop": recall = null; U.render(); return true;
      case "nbprint": window.print(); return true;
      case "nbexport": {
        var out = "# " + b.title + "\n" + (b.author ? "\n*" + b.author + "*\n" : "");
        for (var ch = 0; ch <= last(b); ch++) {
          var p = page(b, ch), lead = ch ? p.s : b.review;
          if (!filled(p) && !lead) continue;
          out += "\n## " + name(b, ch) + "\n" + (lead ? "\n" + (ch ? "**In one sentence:** " : "") + lead + "\n" : "") + (p.x ? "\n" + p.x.split("\n").map(function (l) {
            var k = kind(l); return (k.k === "h" ? "### " : k.k === "li" ? "- " : k.k === "q" ? "> " : "") + k.text.replace(/__/g, "*") + (k.k === "li" ? "" : "\n");
          }).join("\n") + "\n" : "");
        }
        U.download((b.title.replace(/[^\p{L}\p{N} ._-]+/gu, "").trim().slice(0, 60) || "book") + " notes.md", "text/markdown", out);
        U.toast("Notes downloaded");
        return true;
      }
    }
    return false;
  }

  function change(el) {
    if (el.id !== "nbJump") return false;
    U.go(link(OX.getBook(ui.book), +el.value)); return true;
  }

  function submit(form, el) {
    if (form !== "quicknote") return false;
    var text = $("#qnText").value.trim(), ch = +$("#qnCh").value, b = OX.getBook(+el.dataset.id);
    if (!b) return true;
    if (!text) { $("#qnText").focus(); U.toast("Write something first"); return true; }
    var add = text.split(/\n+/).map(function (l) { return quoteText(l.trim()).replace(/^([#\->]) /, "\\$1 "); }).filter(Boolean).join("\n"), old = page(b, ch).x;
    if (old.length + add.length + 1 > MAX.x) { U.toast("That page is full. Save it to another chapter."); return true; }
    $("#qnText").value = "";
    U.change("Added to " + (ch ? "chapter " + ch : "the whole book") + ".", null, function () { put(b, ch, { x: (old ? old + "\n" : "") + add }); });
    return true;
  }

  // keep the cursor where it is when a tool is pressed
  document.addEventListener("mousedown", function (e) { if (e.target.closest && e.target.closest("[data-tool]")) e.preventDefault(); });
  document.addEventListener("click", function (e) { var t = e.target.closest && e.target.closest("[data-tool]"); if (t) run(t.dataset.tool); });
  document.addEventListener("selectionchange", function () { if (document.activeElement && document.activeElement.id === "nbX") lights(); });
  document.addEventListener("keydown", keydown);
  document.addEventListener("paste", paste);
  document.addEventListener("drop", function (e) { if (e.target.closest && e.target.closest("#nbX")) e.preventDefault(); });
  document.addEventListener("focusout", flush);
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", flush, true);

  window.OXNOTES = { view: view, title: title, path: path, hold: hold, mount: mount, input: input, click: click, change: change, submit: submit, quick: quick, buttons: buttons, has: function (b, ch) { return filled(page(b, ch)); }, toHtml: toHtml, fromDom: fromDom, quoteText: quoteText };
})();
