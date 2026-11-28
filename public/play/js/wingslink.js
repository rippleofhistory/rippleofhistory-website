/**
 * Wings of WW2 cross-promo + "welcome back" run resume.
 *
 * ONE CONFIG SPOT. To switch the promo on once Wings of WW2 is live on Google Play:
 *   1. set WINGS_PLAY_ID to the Wings app's real applicationId (Play Console > app > Dashboard),
 *   2. set WINGS_PROMO_ENABLED = true,
 *   3. bump versionCode and ship a normal update. (store/WINGS-PROMO.md has the details.)
 *
 * The promo never shows mid-fight, during a continue countdown, with the shop or pause menu open,
 * or under the turn-your-device prompt. The post-flight card shows at most once per session and
 * then rests for a few days ("NOT NOW") or a month ("GET IT"). The profile tile is user-initiated.
 *
 * Leaving for the store saves the run first (js/game.js window.ROHRun.snapshot). Coming back warm
 * (app resume / tab visible) shows WELCOME BACK over the paused game; a cold start after Android
 * killed the app restores the saved run once, from the same point, with its boosted/continue/
 * start-era flags and lives exactly as they were, so it cannot clean a run for the pure board.
 */
(() => {
  "use strict";

  // ---------------- config (the only place to edit) ----------------
  const WINGS_PROMO_ENABLED = false; // Wings of WW2 is not on Google Play yet (checked 27 Nov 2026)
  const WINGS_PLAY_ID = "com.rippleofhistory.wings"; // PLACEHOLDER: replace with the real Wings applicationId
  const WINGS_PLAY_URL = "https://play.google.com/store/apps/details?id=" + WINGS_PLAY_ID;
  // ------------------------------------------------------------------

  const PROMO_KEY = "roh.wings.promo";
  const RESUME_KEY = "roh.wings.resume";
  const DAY = 86400000;
  const REST_AFTER_NOT_NOW = 3 * DAY;
  const REST_AFTER_GET = 30 * DAY;
  const RESUME_MAX_AGE = 7 * DAY;
  const SHOW_DELAY = 1100; // let THE COAST HOLDS card land first

  const dev = (() => {
    try {
      const h = location.hostname;
      const native = location.protocol === "capacitor:" || location.protocol === "ionic:";
      return !native && (h === "localhost" || h === "127.0.0.1" || location.protocol === "file:" || window.ROH_DEV === true);
    } catch (err) { return false; }
  })();

  let enabled = WINGS_PROMO_ENABLED;
  let playId = WINGS_PLAY_ID;
  let playUrl = WINGS_PLAY_URL;
  let shownThisSession = false;
  let away = false;          // we sent the player to the store and they have not come back yet
  let showTimer = 0;
  let card = null;
  let welcome = null;
  let opener = null;         // dev hook to stub the store opener in tests
  let log = [];

  function now() { return Date.now(); }
  function run() { return window.ROHRun || null; }

  function readJSON(key) {
    try { const v = JSON.parse(localStorage.getItem(key) || "null"); return v && typeof v === "object" ? v : null; } catch (err) { return null; }
  }
  function writeJSON(key, v) {
    try { if (v == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch (err) { /* quota / private mode */ }
  }
  function promoState() { return readJSON(PROMO_KEY) || { lastShown: 0, lastGet: 0, declines: 0 }; }

  function css() {
    if (document.getElementById("wings-promo-css")) return;
    const s = document.createElement("style");
    s.id = "wings-promo-css";
    s.textContent = [
      ".wings-veil{position:absolute;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(4,8,16,.72);touch-action:none;}",
      ".wings-card{position:relative;width:min(88%,430px);max-height:94%;overflow:hidden;border:1.5px solid rgba(230,195,92,.9);border-radius:12px;background:linear-gradient(180deg,#14304f 0%,#0b1a2e 55%,#07101c 100%);color:#f3ead2;font-family:Georgia,'Palatino Linotype',serif;text-align:center;box-shadow:0 10px 40px rgba(0,0,0,.6);}",
      ".wings-sky{position:relative;height:clamp(84px,24vh,150px);overflow:hidden;background:radial-gradient(ellipse at 50% 120%,#3d6f9c 0%,#1d4166 45%,#14304f 100%);}",
      ".wings-sky img{position:absolute;image-rendering:auto;pointer-events:none;}",
      ".wings-cloud{opacity:.55;width:62%;left:-8%;top:30%;}",
      ".wings-cloud.b{left:52%;top:-6%;width:56%;opacity:.4;}",
      ".wings-hero{height:86%;left:50%;top:7%;transform:translateX(-50%) rotate(-8deg);filter:drop-shadow(0 6px 6px rgba(0,0,0,.45));animation:wingsBob 2.6s ease-in-out infinite;}",
      ".wings-foe{height:34%;right:8%;top:10%;transform:rotate(172deg);opacity:.9;}",
      "@keyframes wingsBob{0%,100%{margin-top:0}50%{margin-top:-5px}}",
      ".wings-body{padding:10px 18px 14px;}",
      ".wings-kicker{font:700 11px/1.2 Georgia,serif;letter-spacing:.18em;color:#e6c35c;margin:2px 0 4px;}",
      ".wings-title{font:700 clamp(22px,4.4vh,30px)/1.05 Georgia,serif;letter-spacing:.06em;margin:0 0 6px;color:#fff3cf;text-shadow:0 2px 0 #000;}",
      ".wings-copy{font-size:clamp(12px,2.2vh,15px);line-height:1.35;margin:0 0 10px;color:#e9dfc3;}",
      ".wings-note{font-size:11px;color:#9fb3c8;margin:8px 0 0;}",
      ".wings-get{display:block;width:100%;padding:11px 10px;border:0;border-radius:8px;background:#e6c35c;color:#0b1a2e;font:700 15px/1 Georgia,serif;letter-spacing:.06em;cursor:pointer;}",
      ".wings-get small{display:block;font:600 10px/1.3 Georgia,serif;letter-spacing:.14em;opacity:.8;margin-bottom:2px;}",
      ".wings-skip{margin-top:8px;background:none;border:0;color:#c9d6e3;font:600 13px Georgia,serif;letter-spacing:.08em;padding:6px 12px;cursor:pointer;}",
      ".wings-x{position:absolute;top:6px;right:8px;z-index:2;width:30px;height:30px;border-radius:50%;border:1px solid rgba(230,195,92,.6);background:rgba(7,16,28,.7);color:#e6c35c;font:700 16px/1 Georgia,serif;cursor:pointer;}",
      ".wings-welcome .wings-card{padding:22px 18px 18px;}",
      ".wings-welcome .wings-title{font-size:clamp(20px,4vh,26px);}",
      ".wings-tap{margin-top:12px;font:700 15px Georgia,serif;letter-spacing:.12em;color:#e6c35c;animation:wingsPulse 1.2s ease-in-out infinite;}",
      "@keyframes wingsPulse{0%,100%{opacity:1}50%{opacity:.45}}",
      ".wings-tile{display:flex;align-items:center;gap:10px;width:100%;margin:8px 0 0;padding:8px 10px;border:1px solid rgba(230,195,92,.7);border-radius:8px;background:linear-gradient(90deg,#14304f,#0b1a2e);color:#f3ead2;font:600 13px Georgia,serif;text-align:left;cursor:pointer;}",
      ".wings-tile img{height:34px;transform:rotate(-8deg);}",
      ".wings-tile b{display:block;color:#e6c35c;letter-spacing:.08em;}",
    ].join("\n");
    document.head.appendChild(s);
  }

  function stageRoot() { return document.getElementById("stage") || document.body; }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function img(src, cls) {
    const i = document.createElement("img");
    i.src = src;
    i.alt = "";
    i.className = cls;
    i.draggable = false;
    return i;
  }

  // Swallow every input while a card is up so nothing reaches the paused game underneath.
  function guard(node) {
    const stop = (e) => { e.stopPropagation(); };
    ["pointerdown", "pointerup", "pointermove", "touchstart", "touchend", "touchmove", "mousedown", "mouseup", "click"].forEach((t) => node.addEventListener(t, stop));
  }
  function onKey(e) {
    if (!card && !welcome) return;
    e.stopPropagation();
    e.preventDefault();
    if (e.type !== "keydown") return;
    if (welcome && (e.key === "Enter" || e.key === " " || e.key === "Escape")) dismissWelcome();
    else if (card && e.key === "Escape") closeCard("dismiss");
    else if (card && e.key === "Enter") get();
  }
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("keyup", onKey, true);

  // ---------------- the promo card ----------------
  function canAutoShow() {
    if (!enabled || shownThisSession || card || welcome || away) return false;
    const st = promoState();
    const t = now();
    if (st.lastGet && t - st.lastGet < REST_AFTER_GET) return false;
    if (st.lastShown && t - st.lastShown < REST_AFTER_NOT_NOW) return false;
    return true;
  }

  function hostClear() {
    const R = run();
    if (!R) return false;
    if (R.busy()) return false; // continue countdown, shop, pause menu, rotate prompt, profile...
    if (R.mode() !== "cliffs") return false;
    const C = window.ROHCliffs;
    const s = C && C.state ? C.state() : null;
    return !!(s && s.mode === "victory"); // only on the THE COAST HOLDS card, never mid-fight
  }

  function buildCard(from) {
    css();
    const veil = el("div", "wings-veil wings-promo");
    veil.id = "wings-promo";
    veil.setAttribute("role", "dialog");
    veil.setAttribute("aria-label", "Wings of WW2 on Google Play");
    veil.dataset.from = from;
    const box = el("div", "wings-card");
    const x = el("button", "wings-x", "\u00d7");
    x.type = "button";
    x.setAttribute("aria-label", "Close");
    x.id = "wings-promo-close";
    x.addEventListener("click", () => closeCard("dismiss"));
    const sky = el("div", "wings-sky");
    sky.appendChild(img("wings/assets/cloud.png", "wings-cloud"));
    sky.appendChild(img("wings/assets/cloud.png", "wings-cloud b"));
    sky.appendChild(img("wings/assets/bf109.png", "wings-foe"));
    sky.appendChild(img("wings/assets/player.png", "wings-hero"));
    const body = el("div", "wings-body");
    body.appendChild(el("p", "wings-kicker", from === "flight" ? "LOVED THE DOGFIGHT?" : "THE FULL AIR WAR"));
    body.appendChild(el("h2", "wings-title", "WINGS OF WW2"));
    body.appendChild(el("p", "wings-copy", "Fly the whole air war: Dunkirk, the White Cliffs, the Bismarck torpedo run, Midway, the B-17 raid and on to Germany. Spitfire, P-38 or Swordfish."));
    const getBtn = el("button", "wings-get");
    getBtn.type = "button";
    getBtn.id = "wings-promo-get";
    getBtn.appendChild(el("small", null, "GET IT ON"));
    getBtn.appendChild(document.createTextNode("GOOGLE PLAY"));
    getBtn.addEventListener("click", () => get());
    const skip = el("button", "wings-skip", from === "flight" ? "NOT NOW \u00b7 CONTINUE" : "NOT NOW");
    skip.type = "button";
    skip.id = "wings-promo-skip";
    skip.addEventListener("click", () => closeCard("dismiss"));
    body.appendChild(getBtn);
    body.appendChild(skip);
    if (from === "flight") body.appendChild(el("p", "wings-note", "Your run waits here. Come back and pick up right where you left off."));
    box.appendChild(x);
    box.appendChild(sky);
    box.appendChild(body);
    veil.appendChild(box);
    veil.addEventListener("click", (e) => { if (e.target === veil) closeCard("dismiss"); });
    guard(veil);
    return veil;
  }

  function showCard(from) {
    if (card) return false;
    card = buildCard(from);
    stageRoot().appendChild(card);
    if (from === "flight") {
      shownThisSession = true;
      const st = promoState();
      st.lastShown = now();
      writeJSON(PROMO_KEY, st);
      const C = window.ROHCliffs;
      if (C && C.pause) C.pause(); // freeze the victory card underneath; no tap can skip it
    }
    log.push({ ev: "show", from, t: now() });
    return true;
  }

  function closeCard(why) {
    if (!card) return;
    const from = card.dataset.from;
    card.remove();
    card = null;
    log.push({ ev: why, from, t: now() });
    if (why === "dismiss") {
      const st = promoState();
      st.declines = (st.declines | 0) + 1;
      writeJSON(PROMO_KEY, st);
    }
    if (from === "flight" && !away) resumeGame();
  }

  function resumeGame() {
    const C = window.ROHCliffs;
    if (C && C.clearInput) C.clearInput();
    const R = run();
    if (R && R.resumeIfPaused) R.resumeIfPaused();
  }

  function isNative() {
    try { return !!(window.ROHNative && window.ROHNative.isNative && window.ROHNative.isNative()); } catch (err) { return false; }
  }
  function isAndroid() { return /Android/i.test(navigator.userAgent || ""); }

  function openStore() {
    if (opener) { opener(playUrl, playId); return; }
    if (isNative() && isAndroid()) {
      // Capacitor hands non-http schemes to Android as an intent, so market:// opens the Play Store app.
      let left = false;
      const mark = () => { if (document.hidden) left = true; };
      document.addEventListener("visibilitychange", mark);
      try { window.location.href = "market://details?id=" + encodeURIComponent(playId); } catch (err) { /* fall through */ }
      setTimeout(() => {
        document.removeEventListener("visibilitychange", mark);
        if (left || document.hidden) return;
        if (window.ROHNative && window.ROHNative.openUrl) window.ROHNative.openUrl(playUrl);
        else window.open(playUrl, "_blank", "noopener");
      }, 1200);
      return;
    }
    if (window.ROHNative && window.ROHNative.openUrl && isNative()) { window.ROHNative.openUrl(playUrl); return; }
    window.open(playUrl, "_blank", "noopener");
  }

  function get() {
    if (!card) return;
    const from = card.dataset.from;
    const R = run();
    // Save first: Android may kill the app while the Play Store is open.
    if (from === "flight" && R && R.snapshot) {
      const snap = R.snapshot("wings-store");
      if (snap) writeJSON(RESUME_KEY, snap);
    }
    const st = promoState();
    st.lastGet = now();
    writeJSON(PROMO_KEY, st);
    away = from === "flight";
    card.remove();
    card = null;
    log.push({ ev: "get", from, t: now() });
    if (from === "flight" && R && R.holdForStore) R.holdForStore();
    openStore();
  }

  // ---------------- welcome back ----------------
  function buildWelcome(cold, snap) {
    css();
    const veil = el("div", "wings-veil wings-welcome");
    veil.id = "wings-welcome";
    veil.dataset.cold = cold ? "1" : "0";
    const box = el("div", "wings-card");
    box.appendChild(el("p", "wings-kicker", "WINGS OF WW2 \u00b7 RIP IN HISTORY"));
    box.appendChild(el("h2", "wings-title", "WELCOME BACK, PILOT"));
    let line = "Your run is right where you left it.";
    if (snap) line += " 1940 cleared \u00b7 score " + (((snap.score | 0) + (snap.airScore | 0)).toLocaleString("en-GB")) + " \u00b7 " + (snap.lives | 0) + (snap.lives === 1 ? " life" : " lives") + ".";
    box.appendChild(el("p", "wings-copy", line));
    box.appendChild(el("div", "wings-tap", "TAP TO CONTINUE"));
    if (cold) {
      const fresh = el("button", "wings-skip", "START FRESH INSTEAD");
      fresh.type = "button";
      fresh.id = "wings-welcome-fresh";
      fresh.addEventListener("click", (e) => { e.stopPropagation(); discardResume(); });
      box.appendChild(fresh);
    }
    veil.appendChild(box);
    veil.addEventListener("click", () => dismissWelcome());
    guard(veil);
    return veil;
  }

  function showWelcome(cold, snap) {
    if (welcome) return;
    if (card) { card.remove(); card = null; }
    welcome = buildWelcome(cold, snap);
    welcome._snap = snap || null;
    stageRoot().appendChild(welcome);
    log.push({ ev: cold ? "welcome-cold" : "welcome-warm", t: now() });
  }

  function dismissWelcome() {
    if (!welcome) return;
    const cold = welcome.dataset.cold === "1";
    const snap = welcome._snap;
    welcome.remove();
    welcome = null;
    away = false;
    // The live run carries on, so the stored copy must go: it can only ever be used once.
    writeJSON(RESUME_KEY, null);
    if (cold) {
      const R = run();
      if (R && R.restore && snap) R.restore(snap);
      log.push({ ev: "restored", t: now() });
    } else {
      resumeGame();
      log.push({ ev: "resumed", t: now() });
    }
  }

  function discardResume() {
    writeJSON(RESUME_KEY, null);
    if (welcome) { welcome.remove(); welcome = null; }
    away = false;
    log.push({ ev: "discard", t: now() });
  }

  function cameBack() {
    if (!away || welcome) return;
    showWelcome(false, readJSON(RESUME_KEY));
  }

  document.addEventListener("visibilitychange", () => { if (!document.hidden) cameBack(); });
  window.addEventListener("focus", () => setTimeout(cameBack, 60));
  window.addEventListener("pageshow", () => cameBack());
  window.addEventListener("pointerdown", () => { if (away && !welcome) cameBack(); }, true);
  try {
    const capApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (capApp && typeof capApp.addListener === "function") {
      capApp.addListener("resume", () => cameBack());
      capApp.addListener("appStateChange", (st) => { if (st && st.isActive) cameBack(); });
    }
  } catch (err) { /* plugin optional */ }

  // Called by js/game.js once the save is loaded and the title is up (cold start).
  function boot() {
    const snap = readJSON(RESUME_KEY);
    if (!snap) return false;
    const R = run();
    const fresh = snap.v === 1 && snap.kind === "cliffs-cleared" && now() - (snap.savedAt || 0) < RESUME_MAX_AGE && snap.lives > 0;
    if (!fresh || !R || R.mode() !== "title") {
      if (!fresh) writeJSON(RESUME_KEY, null);
      return false;
    }
    showWelcome(true, snap);
    return true;
  }

  // Called by js/cliffs.js when the 1940 sortie is won (THE COAST HOLDS).
  function flightCleared() {
    if (!canAutoShow()) return false;
    if (showTimer) clearTimeout(showTimer);
    showTimer = setTimeout(() => {
      showTimer = 0;
      if (canAutoShow() && hostClear()) showCard("flight");
    }, SHOW_DELAY);
    return true;
  }

  // Profile tile (title screen only, so there is never a live run to save).
  function mountTile() {
    const host = document.querySelector("#profile-screen .profile-grid") || document.querySelector("#profile-screen .panel") || document.getElementById("profile-screen");
    if (!host) return;
    let tile = document.getElementById("wings-tile");
    if (!enabled) { if (tile) tile.remove(); return; }
    if (tile) return;
    css();
    tile = el("button", "wings-tile");
    tile.type = "button";
    tile.id = "wings-tile";
    tile.appendChild(img("wings/assets/player.png", ""));
    const txt = el("span");
    txt.appendChild(el("b", null, "WINGS OF WW2"));
    txt.appendChild(document.createTextNode("The full air war, on Google Play"));
    tile.appendChild(txt);
    tile.addEventListener("click", () => {
      const R = run();
      if (R && R.mode() !== "title") return;
      showCard("profile");
    });
    const back = document.getElementById("btn-profile-close");
    if (back && back.parentNode) back.parentNode.insertBefore(tile, back);
    else host.appendChild(tile);
  }

  // Android back button / Escape route from js/game.js handleBack().
  function back() {
    if (welcome) { dismissWelcome(); return true; }
    if (card) { closeCard("dismiss"); return true; }
    return false;
  }

  window.ROHWings = {
    get enabled() { return enabled; },
    get url() { return playUrl; },
    get playId() { return playId; },
    boot,
    flightCleared,
    mountTile,
    back,
    showing: () => (card ? "promo" : welcome ? "welcome" : ""),
    isAway: () => away,
  };

  if (dev) {
    Object.assign(window.ROHWings, {
      _setEnabled: (on) => { enabled = !!on; mountTile(); },
      _setPlay: (id) => { playId = id; playUrl = "https://play.google.com/store/apps/details?id=" + id; },
      _setOpener: (fn) => { opener = fn; },
      _resetSession: () => { shownThisSession = false; },
      _clearState: () => { writeJSON(PROMO_KEY, null); writeJSON(RESUME_KEY, null); shownThisSession = false; },
      _ageState: (ms) => { const st = promoState(); if (st.lastShown) st.lastShown -= ms; if (st.lastGet) st.lastGet -= ms; writeJSON(PROMO_KEY, st); },
      _show: (from) => showCard(from || "profile"),
      _get: () => get(),
      _skip: () => closeCard("dismiss"),
      _cameBack: () => cameBack(),
      _resumeSnap: () => readJSON(RESUME_KEY),
      _log: () => log.slice(),
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountTile);
  else mountTile();
})();
