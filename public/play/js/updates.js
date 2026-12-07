// Force / suggested updates for the Android app (v7+). Two sources, checked on launch and on resume:
//   1. version.json on the website (https://www.rippleofhistory.com/play/version.json):
//        { "minVersionCode": 7, "latestVersionCode": 7 }
//      Below minVersionCode the game is blocked behind UPDATE NOW. Below latestVersionCode a centred
//      "new version" modal with UPDATE and LATER is offered (only when Play also has the update, so the
//      button works). v9: it comes before the daily reward box; the game shows the daily after LATER.
//   2. Google Play in-app updates (@capawesome/capacitor-app-update): when Play has the update and allows
//      it, UPDATE NOW runs Google's own full-screen immediate update. An update published in Play Console
//      with in-app update priority 5 is also treated as required, even if the website is unreachable.
// Everything fails open: offline, a slow site, a missing plugin or a bad file never blocks play.
// The website build (and local preview) never checks: the web game is always the latest.
(() => {
  "use strict";
  const R = (window.ROH = window.ROH || {});
  const VERSION_URL = "https://www.rippleofhistory.com/play/version.json";
  const PLAY_URL = "https://play.google.com/store/apps/details?id=com.rippleofhistory.therip";
  const BUILT_VERSION_CODE = 9; // keep in step with android/app/build.gradle (fallback only)
  const TIMEOUT_MS = 4000;
  const RECHECK_MS = 30 * 60 * 1000;
  const AVAILABLE = 2; // AppUpdateAvailability.UPDATE_AVAILABLE
  let lastCheck = 0;
  let blocked = false;
  let suggested = false;
  let laterFns = [];

  function native() { return window.ROHNative || null; }
  function isNative() {
    const n = native();
    try { if (n && typeof n.isNative === "function") return n.isNative(); } catch (err) { /* ignore */ }
    return location.protocol === "capacitor:" || location.protocol === "ionic:";
  }
  function plugin() { const n = native(); return (n && n.appUpdate) || null; }

  function int(v) { const n = parseInt(v, 10); return Number.isFinite(n) && n > 0 ? n : 0; }

  function withTimeout(p, ms) {
    return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
  }

  function parseRemote(j) {
    if (typeof j === "string") { try { j = JSON.parse(j); } catch (err) { return null; } }
    if (!j || typeof j !== "object") return null;
    return { min: int(j.minVersionCode), latest: int(j.latestVersionCode), message: typeof j.message === "string" ? j.message.slice(0, 160) : "" };
  }

  async function fetchRemote(url) {
    const n = native();
    // In the app, use Capacitor's native HTTP: the static file on the website sends no CORS header.
    if (n && typeof n.httpGetJson === "function") {
      try {
        const res = await withTimeout(n.httpGetJson((url || VERSION_URL) + "?t=" + Date.now()), TIMEOUT_MS);
        if (!res || res.status < 200 || res.status >= 300) return null;
        return parseRemote(res.data);
      } catch (err) {
        return null;
      }
    }
    try {
      const ctl = typeof AbortController === "function" ? new AbortController() : null;
      const t = setTimeout(() => { if (ctl) ctl.abort(); }, TIMEOUT_MS);
      const res = await fetch((url || VERSION_URL) + "?t=" + Date.now(), { cache: "no-store", signal: ctl ? ctl.signal : undefined });
      clearTimeout(t);
      if (!res.ok) return null;
      return parseRemote(await res.json());
    } catch (err) {
      return null;
    }
  }

  async function currentCode() {
    const n = native();
    try {
      if (n && typeof n.appInfo === "function") {
        const info = await withTimeout(n.appInfo(), TIMEOUT_MS);
        const c = int(info && info.build);
        if (c) return c;
      }
    } catch (err) { /* fall back */ }
    return BUILT_VERSION_CODE;
  }

  async function playInfo() {
    const p = plugin();
    if (!p || typeof p.getAppUpdateInfo !== "function") return null;
    try { return await withTimeout(p.getAppUpdateInfo(), TIMEOUT_MS); } catch (err) { return null; }
  }

  // Pure decision, unit-tested by scripts/verify-v7.mjs.
  //   cur: installed versionCode; remote: { min, latest } or null; play: AppUpdateInfo or null
  function decide(cur, remote, play) {
    cur = int(cur);
    if (!cur) return { action: "none", why: "no version" };
    const playHas = !!(play && Number(play.updateAvailability) === AVAILABLE);
    if (remote && remote.min && cur < remote.min) return { action: "force", why: "below minVersionCode " + remote.min };
    if (playHas && Number(play.updatePriority) >= 5) return { action: "force", why: "Play update priority " + play.updatePriority };
    if (playHas && remote && remote.latest && cur < remote.latest) return { action: "suggest", why: "below latestVersionCode " + remote.latest };
    if (playHas && !remote) return { action: "suggest", why: "Play has an update" };
    return { action: "none", why: "up to date" };
  }

  async function updateNow() {
    const p = plugin();
    try {
      const info = await playInfo();
      if (p && info && Number(info.updateAvailability) === AVAILABLE && info.immediateUpdateAllowed !== false && typeof p.performImmediateUpdate === "function") {
        await p.performImmediateUpdate();
        return true;
      }
    } catch (err) { /* user backed out or Play refused: fall back to the store page */ }
    try {
      if (p && typeof p.openAppStore === "function") { await p.openAppStore(); return true; }
    } catch (err) { /* ignore */ }
    const n = native();
    if (n && typeof n.openUrl === "function") n.openUrl(PLAY_URL);
    else window.open(PLAY_URL, "_blank", "noopener");
    return true;
  }

  function overlay(id, cls) {
    let el = document.getElementById(id);
    if (el) return el;
    el = document.createElement("div");
    el.id = id;
    el.className = cls;
    document.body.appendChild(el);
    return el;
  }

  function showBlock(message) {
    blocked = true;
    const el = overlay("update-screen", "update-screen");
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.innerHTML = "";
    const box = document.createElement("div");
    box.className = "update-box";
    const h = document.createElement("h2");
    h.textContent = "UPDATE NEEDED";
    const p = document.createElement("p");
    p.textContent = message || "A new version of The Rip in History is out. Update from Google Play to keep playing. Your progress and credits stay on this phone.";
    const b = document.createElement("button");
    b.type = "button";
    b.className = "gold-btn";
    b.id = "btn-update-now";
    b.textContent = "UPDATE NOW";
    b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); updateNow(); });
    box.append(h, p, b);
    el.appendChild(box);
    el.hidden = false;
    // Swallow every gesture so nothing underneath can start a run.
    for (const t of ["pointerdown", "touchstart", "keydown"]) el.addEventListener(t, (e) => { if (e.target !== b) e.stopPropagation(); }, true);
    if (window.ROHRun && typeof window.ROHRun.holdForStore === "function") { try { window.ROHRun.holdForStore(); } catch (err) { /* ignore */ } }
  }

  // v9: a big centred modal (was a small bottom bar). Same ids, so old tests and hooks still find it.
  function showSuggest(message) {
    if (suggested || blocked) return;
    suggested = true;
    const el = overlay("update-bar", "update-screen update-suggest");
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-labelledby", "update-suggest-title");
    el.innerHTML = "";
    const box = document.createElement("div");
    box.className = "update-box";
    const h = document.createElement("h2");
    h.id = "update-suggest-title";
    h.textContent = "NEW VERSION OUT";
    const p = document.createElement("p");
    p.textContent = message || "A new version of The Rip in History is on Google Play. Update now, or keep playing and update later. Your progress and credits stay on this phone.";
    const row = document.createElement("div");
    row.className = "update-actions";
    const go = document.createElement("button");
    go.type = "button";
    go.className = "gold-btn";
    go.id = "btn-update-bar";
    go.textContent = "UPDATE";
    go.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); updateNow(); });
    const later = document.createElement("button");
    later.type = "button";
    later.className = "gold-btn ghost";
    later.id = "btn-update-later";
    later.textContent = "LATER";
    later.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      dismissSuggest();
    });
    row.append(go, later);
    box.append(h, p, row);
    el.appendChild(box);
    el.hidden = false;
    // Taps outside the two buttons don't fall through to the title screen.
    for (const t of ["pointerdown", "touchstart"]) el.addEventListener(t, (e) => { if (e.target !== go && e.target !== later) e.stopPropagation(); }, true);
  }
  // LATER, also used by the Android back button. Returns true if a suggest modal was open and is now closed.
  function dismissSuggest() {
    const el = document.getElementById("update-bar");
    if (!el || el.hidden || blocked) return false;
    el.hidden = true;
    for (const fn of laterFns.slice()) { try { fn(); } catch (err) { /* ignore */ } }
    return true;
  }
  function suggestOpen() {
    const el = document.getElementById("update-bar");
    return !!(el && !el.hidden);
  }

  // opts (tests only): { force: true, cur, remote, play } skips the native checks.
  async function check(opts) {
    const o = opts || {};
    if (!o.force && !isNative()) return { action: "none", why: "web" };
    if (blocked) return { action: "force", why: "already blocked" };
    lastCheck = Date.now();
    try {
      const [cur, remote, play] = o.force
        ? [o.cur, o.remote || null, o.play || null]
        : await Promise.all([currentCode(), fetchRemote(), playInfo()]);
      const d = decide(cur, remote, play);
      if (d.action === "force") {
        // Google's own immediate-update screen first; ours stays underneath if they back out.
        showBlock(remote && remote.message);
        if (!o.force && play && Number(play.updateAvailability) === AVAILABLE && play.immediateUpdateAllowed) {
          const p = plugin();
          try { if (p && p.performImmediateUpdate) await p.performImmediateUpdate(); } catch (err) { /* stays blocked */ }
        }
      } else if (d.action === "suggest") {
        showSuggest(remote && remote.message);
      }
      return d;
    } catch (err) {
      return { action: "none", why: "error" };
    }
  }

  function onResume() {
    if (Date.now() - lastCheck < RECHECK_MS) return;
    check();
  }

  R.updates = {
    check,
    fetchRemote,
    decide,
    onResume,
    updateNow,
    isBlocked: () => blocked,
    isOpen: () => blocked || suggestOpen(),
    dismissSuggest,
    onLater: (fn) => { if (typeof fn === "function") laterFns.push(fn); },
    VERSION_URL,
    BUILT_VERSION_CODE,
    // tests only
    _reset: () => {
      blocked = false; suggested = false;
      for (const id of ["update-screen", "update-bar"]) { const n = document.getElementById(id); if (n) n.remove(); }
    },
  };
})();
