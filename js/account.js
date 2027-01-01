/* ============================================================
   account.js: optional sign-in, and keeping devices in step

   The register always lives on the device first; an account adds a copy
   that every signed-in device shares. Nothing here runs, and nothing is
   fetched from Google, until a reader chooses to sign in.

   Each device remembers the last version it agreed with the account
   (`base`). Comparing that with what is here and what is there shows who
   changed what, and merge.js joins the two.
   ============================================================ */
(function () {
  "use strict";

  var OX = window.OX, U = window.OXUI, M = window.OXMERGE;
  var $ = U.$, $$ = U.$$, esc = U.esc;

  var KEY = "oxford.readers.account.v1", BACKUP = "oxford.readers.backup.v1";
  var VERSION = 7;                // same number as ?v= in index.html
  var LIMIT = 700000;             // must match firestore.rules
  var user = null, status = "off", linked = false, applying = false;
  var pushTimer, retryTimer, running = null, again = false, lastTyped = 0, mode = "in";

  /* ---------------------------------------------------------- what this device remembers */
  function recall() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function remember(m) { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {} }
  function backup(text) { try { localStorage.setItem(BACKUP, text); } catch (e) {} }

  function isEmpty(s) { return !s.books.length; }
  function dirty() { return linked && M.pack(OX.state) !== recall().base; }

  /* ---------------------------------------------------------- loading Firebase */
  var loading = null;
  function start() {
    if (loading) return loading;
    loading = new Promise(function (done, fail) {
      var s = document.createElement("script");
      s.src = "js/vendor/firebase.js?v=" + VERSION;
      s.onload = function () {
        try {
          window.OXFB.init(window.OX_FIREBASE, window.OX_EMULATOR);
          window.OXFB.onUser(onUser);
          done();
        } catch (e) { fail(e); }
      };
      s.onerror = function () { loading = null; s.remove(); fail(new Error("offline")); };
      document.head.appendChild(s);
    });
    return loading;
  }

  function onUser(u) {
    user = u;
    if (u) { link(); return; }
    var m = recall();
    linked = false; clearTimeout(pushTimer); clearTimeout(retryTimer);
    set("off");
    if (m.on) {   // ended elsewhere: password changed, account deleted, long absence
      m.on = false; remember(m);
      U.toast("You have been signed out. Your reading is still on this device.");
    }
  }

  /* ---------------------------------------------------------- first meeting of device and account */
  function link() {
    var m = recall(), uid = user.uid;
    if (m.uid === uid && m.base) { m.on = true; remember(m); linked = true; return cycle(); }
    set("saving");
    return window.OXFB.load(uid).then(function (remote) {
      if (!user || user.uid !== uid) return;
      var here = OX.state, there = remote && M.unpack(remote.data);
      var stranger = m.uid && m.uid !== uid && !isEmpty(here);
      if (!there && !stranger) return join(null, 0);
      if (there && isEmpty(here)) return useAccount(remote);
      if (there && isEmpty(there) && !stranger) return join(null, 0);
      if (there && M.pack(here) === remote.data) return join(remote.data, remote.rev);
      choose(remote, there, stranger);
    }).catch(failed);
  }

  function join(base, rev) {
    remember({ uid: user.uid, on: true, base: base, rev: rev });
    linked = true;
    return cycle();
  }

  function useAccount(remote) {
    if (!isEmpty(OX.state)) backup(JSON.stringify(OX.state));
    put(M.unpack(remote.data));
    return join(remote.data, remote.rev);
  }

  function useDevice(remote) {
    if (remote) backup(remote.data);
    var mine = M.pack(OX.state), uid = user.uid;
    set("saving");
    return window.OXFB.transact(uid, function () { return mine; }).then(function (r) { return join(r.data, r.rev); }).catch(failed);
  }

  function about(s) {
    var t = OX.totals(s);
    return U.plural(s.books.length, "book") + ", " + U.plural(t.pages, "page") + " and " + U.plural(t.chapters, "chapter");
  }

  var waiting = null;
  function choose(remote, there, stranger) {
    waiting = { remote: remote };
    function option(act, title, text, first) {
      return '<button class="option' + (first ? " option--first" : "") + '" data-action="' + act + '"><strong>' + title + '</strong><span>' + text + '</span></button>';
    }
    var fresh = !there;
    U.modal('<div class="modal__body"><h2>' + (fresh ? "Whose reading is this?" : "You have reading in two places") + '</h2><p class="quiet" style="margin:8px 0 18px">' +
      (stranger ? "The reading on this device was last saved to a different account. " : "") +
      "This device has " + about(OX.state) + "." + (fresh ? "" : " Your account has " + about(there) + ".") + '</p><div class="options">' +
      (fresh ? option("acdevice", "Add it to my account", "Everything on this device is saved to this account.", true) +
          option("acfresh", "Start my account empty", "Clears this device's copy. It stays in the other account if it was saved there.")
        : option("accombine", "Combine them", "Keeps every book from both. Where they overlap, the further page is kept.", true) +
          option("acaccount", "Use my account", "Replaces what is on this device.") +
          option("acdevice", "Use this device", "Replaces what is in your account, on every device.")) +
      '</div><button class="btn btn--plain" style="margin-top:12px" data-action="acout2">Sign out and decide later</button></div>', "modal--small");
  }

  /* ============================================================
     THE SYNC CYCLE
     ============================================================ */
  function queue(ms) {
    if (!linked) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(cycle, ms);
  }

  // never swap the register out from under an open dialog or a half-typed field
  function busy() {
    if (!$("#scrim").hidden || !$("#ceremony").hidden) return true;
    var at = document.activeElement || {};
    return (at.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName)) && Date.now() - lastTyped < 4000;
  }
  function calm() {
    return new Promise(function (go) { (function look() { if (busy()) setTimeout(look, 400); else go(); })(); });
  }

  function put(state) {
    state.prefs = OX.state.prefs; state.look = OX.state.look;
    applying = true;
    OX.state = state; OX.sync(); OX.save();
    applying = false;
    U.clearUndo();   // an old snapshot must not undo another device's reading
    U.render();
  }

  function cycle() {
    if (!linked || !user) return Promise.resolve();
    if (running) { again = true; return running; }
    clearTimeout(pushTimer); clearTimeout(retryTimer);
    var uid = user.uid, meta = recall(), before = OX.state, mine = M.pack(before);
    if (mine !== meta.base) set("saving");

    running = window.OXFB.transact(uid, function (remote) {
      var now;
      if (!remote) now = mine;
      else if (remote.rev === meta.rev) now = mine;
      else now = M.pack(M.merge(meta.base ? M.unpack(meta.base) : null, JSON.parse(JSON.stringify(before)), M.unpack(remote.data)));
      // Firestore counts bytes, and Chinese or accented notes take more than one each
      if (now.length > LIMIT || new Blob([now]).size > 1000000) throw { code: "too-large" };
      return remote && now === remote.data ? null : now;
    }).then(function (r) {
      if (r.data === mine) { settle(uid, r); return; }
      return calm().then(function () {
        if (!user || user.uid !== uid || !linked) return;
        // anything logged while we waited is carried on top
        var next = M.unpack(r.data);
        if (M.pack(OX.state) !== mine) next = M.merge(meta.base ? M.unpack(mine) : null, OX.state, next);
        settle(uid, r);
        put(next);
        U.toast("Updated with reading from your other device.");
      });
    }).then(function () {
      running = null;
      if (again || dirty()) { again = false; queue(1500); } else if (linked) set("saved");
    }).catch(function (e) { running = null; again = false; failed(e); });
    return running;
  }

  function settle(uid, r) { remember({ uid: uid, on: true, base: r.data, rev: r.rev }); }

  function failed(e) {
    var code = (e && e.code) || "";
    if (window.console) console.warn("Sync:", code || e);
    if (code === "too-large") return set("full");
    if (/permission-denied/.test(code)) return set("refused");
    set(navigator.onLine === false || /unavailable|network|offline|deadline|fetch/i.test(code + (e && e.message)) ? "offline" : "error");
    clearTimeout(retryTimer);
    retryTimer = setTimeout(function () { if (linked) cycle(); else if (user && $("#scrim").hidden) link(); }, 30000);
  }

  /* ============================================================
     WHAT THE READER SEES
     ============================================================ */
  var WORDS = {
    off: "Sign in to sync", saving: "Saving\u2026", saved: "Saved to your account", offline: "Offline. Will save later",
    error: "Not saved yet. Retrying", refused: "Account storage refused", full: "Register too large to sync"
  };
  function set(s) { status = s; paint(); }
  function paint() {
    $$("[data-sync]").forEach(function (el) {
      var bare = el.dataset.sync === "icon";
      el.innerHTML = (status === "off" ? U.icons.person : /saving|saved/.test(status) ? U.icons.cloud : U.icons.warn) + (bare ? "" : "<span>" + WORDS[status] + "</span>");
      el.dataset.state = status;
      if (bare) el.setAttribute("aria-label", "Account: " + WORDS[status]);
    });
    $$("[data-account-card]").forEach(function (card) { card.innerHTML = cardBody(); });
  }

  function cardBody() {
    if (!user) {
      return '<h2>Your account</h2><p>Sign in and your register follows you: log a page on your phone, see it on your laptop. You can keep reading without an account too.</p>' +
        '<button class="btn btn--primary" data-action="account">Sign in or create an account</button>';
    }
    return '<h2>Your account</h2><p>Signed in as <strong>' + esc(user.email || user.displayName || "a reader") + '</strong>. ' + WORDS[status] + '.</p>' + trouble() +
      '<div class="row"><button class="btn" data-action="acsync">Sync now</button><button class="btn" data-action="acout">Sign out</button>' +
      '<button class="btn btn--danger" data-action="acdelete">Delete account</button></div>';
  }
  function trouble() {
    return status === "refused" ? '<p class="ready">The database is refusing to save. Your reading is safe on this device. If this is your own copy of the site, publish firestore.rules in the Firebase console.</p>'
      : status === "full" ? '<p class="ready">Your register has outgrown what an account can hold. It is safe on this device. Shortening long notes will help.</p>' : "";
  }

  function form(note, email) {
    var up = mode === "up";
    U.modal('<div class="modal__body"><h2>' + (up ? "Create your account" : "Sign in") + '</h2><p class="quiet" style="margin:8px 0 18px">Your reading will be saved to your account and kept the same on every device you sign in on.</p>' +
      '<button class="btn wide" data-action="acgoogle">Continue with Google</button><p class="or">or with email</p>' +
      '<form data-form="account"><div class="field"><label for="acEmail">Email</label><input class="input" id="acEmail" type="email" autocomplete="username" required value="' + esc(email || "") + '"></div>' +
      '<div class="field" style="margin-top:12px"><label for="acPass">Password</label><input class="input" id="acPass" type="password" minlength="' + (up ? 8 : 1) + '" autocomplete="' + (up ? "new-password" : "current-password") + '" required>' +
      (up ? '<p class="hint">At least 8 characters.</p>' : "") + '</div>' +
      '<p class="formnote" id="acNote" role="alert">' + esc(note || "") + '</p>' +
      '<button class="btn btn--primary wide">' + (up ? "Create account" : "Sign in") + '</button></form>' +
      '<div class="spread" style="margin-top:10px"><button class="btn btn--plain btn--sm" data-action="acmode" data-v="' + (up ? "in" : "up") + '">' + (up ? "I already have an account" : "Create an account") + '</button>' +
      (up ? "" : '<button class="btn btn--plain btn--sm" data-action="acreset">Forgot password</button>') + '</div>' +
      '<p class="hint">Your email and your register are stored with Google Firebase. Other readers cannot see it.</p></div>', "modal--small");
    if (window.matchMedia("(pointer: fine)").matches) $("#acEmail").focus();
  }

  var SAY = {
    "auth/invalid-credential": "That email and password do not match an account.",
    "auth/wrong-password": "That email and password do not match an account.",
    "auth/user-not-found": "That email and password do not match an account.",
    "auth/invalid-email": "Check the email address.",
    "auth/email-already-in-use": "There is already an account with that email. Sign in instead, or use Google if that is how you joined.",
    "auth/weak-password": "Choose a longer password.",
    "auth/password-does-not-meet-requirements": "Choose a longer password, mixing letters and numbers.",
    "auth/too-many-requests": "Too many tries. Wait a few minutes, then try again.",
    "auth/network-request-failed": "No connection. Check your internet and try again.",
    "auth/popup-blocked": "Your browser blocked the Google window. Allow pop-ups for this site, or use email.",
    "auth/operation-not-allowed": "This way of signing in is not switched on yet.",
    "auth/configuration-not-found": "Accounts are not switched on for this site yet.",
    "auth/unauthorized-domain": "This web address has not been approved for sign-in yet.",
    "auth/user-disabled": "This account has been disabled."
  };
  function explain(e) {
    var c = e && e.code;
    if (c === "auth/popup-closed-by-user" || c === "auth/cancelled-popup-request" || c === "auth/user-cancelled") return "";
    return SAY[c] || (e && e.message === "offline" ? SAY["auth/network-request-failed"] : "That did not work. Try again in a moment.");
  }
  function note(text) { var n = $("#acNote"); if (n) n.textContent = text; }

  function attempt(job, after) {
    var buttons = $$("#scrim .btn");
    buttons.forEach(function (b) { b.disabled = true; });
    note("");
    return start().then(job).then(function (v) { after(v); }).catch(function (e) { note(explain(e)); })
      .then(function () { buttons.forEach(function (b) { b.disabled = false; }); });
  }
  // onUser may already have opened the "two places" question; leave that alone
  function welcomed() {
    if ($("#acEmail") || $("#acPass")) U.closeModal();
    if (!waiting) U.toast("Signed in. Your reading will follow you.");
  }

  function forget() {
    try { localStorage.removeItem(KEY); localStorage.removeItem(BACKUP); } catch (e) {}
  }
  function clearDevice() {
    var keep = OX.state.prefs;
    applying = true;
    OX.state = OX.freshState(); OX.state.prefs = keep; OX.save();
    applying = false;
    U.clearUndo(); U.render();
  }
  function leave() {
    var m = recall(); m.on = false; remember(m);
    linked = false; waiting = null;
    return window.OXFB.signOut();
  }

  function click(act, el) {
    switch (act) {
      case "account":
        if (user) {
          U.modal('<div class="modal__body" data-account-card>' + cardBody() + '</div>', "modal--small");
        } else { mode = "in"; form(); start().catch(function (e) { note(explain(e)); }); }
        return true;
      case "acmode": mode = el.dataset.v; form("", $("#acEmail").value); return true;
      case "acgoogle": attempt(function () { return window.OXFB.google(); }, welcomed); return true;
      case "acreset": {
        var email = $("#acEmail").value.trim();
        if (!email) { note("Type your email first, then choose Forgot password."); $("#acEmail").focus(); return true; }
        attempt(function () { return window.OXFB.reset(email); }, function () { note("If that email has an account, a reset link is on its way."); });
        return true;
      }
      case "acsync": if ($("#scrim .modal__body[data-account-card]")) U.closeModal(); Promise.resolve(linked ? cycle() : link()).then(function () { if (status === "saved") U.toast("Everything is saved"); }); return true;

      case "accombine": waiting = null; U.closeModal(); join(null, -1); return true;
      case "acaccount": { var w = waiting; waiting = null; U.closeModal(); useAccount(w.remote); return true; }
      case "acdevice": { var d = waiting; waiting = null; U.closeModal(); useDevice(d.remote); return true; }
      case "acfresh": waiting = null; U.closeModal(); clearDevice(); join(null, 0); return true;
      case "acout2": U.closeModal(); leave(); return true;

      case "acout":
        U.modal('<div class="modal__body"><h2>Sign out</h2><p class="quiet" style="margin:8px 0 18px">Your reading stays in your account either way.</p><div class="options">' +
          '<button class="option option--first" data-action="ackeep"><strong>Keep a copy on this device</strong><span>For your own phone or computer.</span></button>' +
          '<button class="option" data-action="acwipe"><strong>Remove it from this device</strong><span>For a shared or borrowed one.</span></button></div>' +
          '<p class="formnote" id="acNote" role="alert"></p></div>', "modal--small");
        return true;
      case "ackeep": case "acwipe":
        // a dialog is open, so ask only for a save, not for another device's news
        Promise.resolve(dirty() ? save() : null).then(function () {
          if (act === "acwipe" && (linked ? dirty() : !isEmpty(OX.state))) { note("Your latest reading has not reached your account yet, so it was not removed. Check your connection and try again."); return; }
          U.closeModal();
          return leave().then(function () {
            if (act === "acwipe") { forget(); clearDevice(); }
            U.toast("Signed out");
          });
        });
        return true;

      case "acdelete": {
        var pass = user.providerData.some(function (p) { return p.providerId === "password"; });
        U.modal('<div class="modal__body"><h2>Delete your account?</h2><p class="quiet" style="margin:8px 0 18px">This removes your sign-in and the copy of your register in your account. It cannot be undone. The reading on this device stays here.</p>' +
          '<form data-form="deleteaccount">' + (pass ? '<div class="field"><label for="acPass">Your password, to confirm</label><input class="input" id="acPass" type="password" autocomplete="current-password" required></div>' : '<p>Google will ask you to confirm it is you.</p>') +
          '<p class="formnote" id="acNote" role="alert"></p><div class="row"><button class="btn btn--primary">Delete my account</button><button type="button" class="btn" data-action="closemodal">Cancel</button></div></form></div>', "modal--small");
        return true;
      }
    }
    return false;
  }

  /* One save that never touches this device's copy: used while a dialog is up. */
  function save() {
    var uid = user.uid, meta = recall(), mine = M.pack(OX.state);
    return Promise.resolve(running && Promise.race([running, new Promise(function (r) { setTimeout(r, 3000); })])).then(function () {
      meta = recall(); mine = M.pack(OX.state);
      return window.OXFB.transact(uid, function (remote) {
        if (!remote || remote.rev === meta.rev) return mine;
        return M.pack(M.merge(meta.base ? M.unpack(meta.base) : null, OX.state, M.unpack(remote.data)));
      });
    }).then(function (r) {
      if (r.data === mine) settle(uid, r);
      else { settle(uid, r); applying = true; var p = OX.state.prefs; OX.state = M.unpack(r.data); OX.state.prefs = p; OX.save(); applying = false; }
    }).catch(failed);
  }

  function submit(name) {
    if (name === "account") {
      var email = $("#acEmail").value.trim(), pass = $("#acPass").value, up = mode === "up";
      if (up && pass.length < 8) { note("Use at least 8 characters."); return true; }
      attempt(function () { return up ? window.OXFB.signUp(email, pass) : window.OXFB.signIn(email, pass); }, welcomed);
      return true;
    }
    if (name === "deleteaccount") {
      var field = $("#acPass"), was = linked;
      linked = false;   // no save may slip in and recreate what is being deleted
      clearTimeout(pushTimer);
      var m = recall(); m.on = false; remember(m);
      attempt(function () { return window.OXFB.deleteAccount(field ? field.value : ""); }, function () {
        forget(); was = false; user = null; U.closeModal(); set("off"); U.toast("Account deleted. Your reading is still on this device.");
      }).then(function () { if (was && user) { linked = true; m.on = true; remember(m); } });
      return true;
    }
    return false;
  }

  /* closing the "two places" question without answering is not an answer */
  function closed() { if (waiting) leave(); }

  /* ---------------------------------------------------------- when to look */
  OX.onsave = function () { if (!applying && linked) { set("saving"); queue(2000); } };
  document.addEventListener("input", function () { lastTyped = Date.now(); });
  document.addEventListener("visibilitychange", function () {
    if (!linked) return;
    if (document.hidden) { if (dirty()) cycle(); } else cycle();
  });
  window.addEventListener("online", function () { if (linked) cycle(); else if (user) link(); });
  window.addEventListener("offline", function () { if (linked) set("offline"); });
  setInterval(function () { if (linked && !document.hidden && navigator.onLine !== false && !busy()) cycle(); }, 90000);

  function boot() { paint(); if (recall().on) { set("saving"); start().catch(failed); } }

  window.OXACCOUNT = { click: click, submit: submit, paint: paint, closed: closed, boot: boot, signedIn: function () { return linked; } };
})();
