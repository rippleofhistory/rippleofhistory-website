// Cloud save by recovery code (v7). Losing a phone no longer loses credits, eras and unlocks.
//
// How it works for the player: Profile > CLOUD SAVE > BACK UP gives a code like RIP-7KQ2-M9XD-4TFA.
// On a new phone, Profile > CLOUD SAVE > type the code > RESTORE brings everything back. Once a code
// exists the game backs up by itself a few seconds after progress changes.
//
// Server: POST/GET/DELETE /api/cloudsave on rippleofhistory.com (draft: store/cloud-save-server.md).
// Until that endpoint is live the probe fails and the section reads "switching on soon", so no new app
// build is needed to turn it on: deploy the endpoint and it lights up.
// No account, no email, no Google sign-in: only a random code. The server keeps a hash of the code.
(() => {
  "use strict";
  const R = (window.ROH = window.ROH || {});
  const CODE_KEY = "roh.cloud";
  const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I/L
  const DEBOUNCE_MS = 15000;
  let api = "";
  let ready = null; // null unknown, true live, false offline / not deployed
  let probing = null;
  let timer = 0;
  let pending = null;
  let getSave = null;
  let quiet = false; // local preview: the live site isn't CORS-open to 127.0.0.1, so don't probe unless forced

  function load() {
    try { const o = JSON.parse(localStorage.getItem(CODE_KEY) || "{}"); return o && typeof o === "object" ? o : {}; } catch (err) { return {}; }
  }
  function store(o) { try { localStorage.setItem(CODE_KEY, JSON.stringify(o)); } catch (err) { /* ignore */ } }
  function code() { const c = load().code; return validCode(c) ? normalise(c) : ""; }

  function normalise(raw) {
    const s = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^RIP/, "");
    if (s.length !== 12) return "";
    return "RIP-" + s.slice(0, 4) + "-" + s.slice(4, 8) + "-" + s.slice(8, 12);
  }
  function validCode(raw) {
    const n = normalise(raw);
    if (!n) return false;
    for (const ch of n.slice(4).replace(/-/g, "")) if (ALPHABET.indexOf(ch) < 0) return false;
    return true;
  }
  function newCode() {
    const bytes = new Uint8Array(12);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
    else for (let i = 0; i < 12; i++) bytes[i] = Math.floor(Math.random() * 256);
    let s = "";
    for (let i = 0; i < 12; i++) s += ALPHABET[bytes[i] % ALPHABET.length];
    return normalise(s);
  }

  function timeout(ms) {
    if (typeof AbortController !== "function") return {};
    const ctl = new AbortController();
    setTimeout(() => ctl.abort(), ms);
    return { signal: ctl.signal };
  }

  async function probe(force) {
    if (!api) return false;
    if (quiet && !force) { if (ready === null) ready = false; return ready; }
    if (ready !== null && !force) return ready;
    if (probing) return probing;
    probing = fetch(api + "?probe=1", Object.assign({ cache: "no-store" }, timeout(5000)))
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { ready = !!(j && j.ok); return ready; })
      .catch(() => { ready = false; return false; })
      .finally(() => { probing = null; });
    return probing;
  }

  async function upload(save) {
    const c = code();
    if (!c || !api || !save) return { ok: false, error: "no code" };
    try {
      const res = await fetch(api, Object.assign({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: c, save, v: 1 }),
      }, timeout(8000)));
      const j = await res.json().catch(() => null);
      if (!res.ok || !j || !j.saved) return { ok: false, error: (j && j.error) || "HTTP " + res.status };
      const o = load();
      o.at = Date.now();
      store(o);
      return { ok: true, at: o.at };
    } catch (err) {
      return { ok: false, error: "offline" };
    }
  }

  async function backupNow() {
    if (!(await probe())) return { ok: false, error: "not ready" };
    if (!code()) store({ code: newCode(), at: 0 });
    const save = getSave ? getSave() : null;
    return upload(save);
  }

  // Called by game.js after each local save. Debounced; only runs once the player has a code.
  function dirty() {
    if (!code() || ready === false) return;
    pending = true;
    if (timer) return;
    timer = setTimeout(() => { timer = 0; flush(); }, DEBOUNCE_MS);
  }
  function flush() {
    if (timer) { clearTimeout(timer); timer = 0; }
    if (!pending || !code()) return Promise.resolve(null);
    pending = false;
    return probe().then((ok) => (ok ? upload(getSave ? getSave() : null) : null));
  }

  async function fetchSave(raw) {
    const c = normalise(raw);
    if (!validCode(c)) return { ok: false, error: "That code doesn't look right. It's RIP- then 12 letters and numbers." };
    if (!(await probe(true))) return { ok: false, error: "Cloud save isn't reachable right now. Try again later." };
    try {
      const res = await fetch(api + "?code=" + encodeURIComponent(c), Object.assign({ cache: "no-store" }, timeout(8000)));
      const j = await res.json().catch(() => null);
      if (res.status === 404 || (j && j.save === null)) return { ok: false, error: "No save found for that code." };
      if (!res.ok || !j || !j.save || typeof j.save !== "object") return { ok: false, error: "Couldn't load that save. Try again later." };
      return { ok: true, code: c, save: j.save, at: Number(j.updated_at) || 0 };
    } catch (err) {
      return { ok: false, error: "You look offline. Try again when you're connected." };
    }
  }
  // After a successful fetchSave: remember the code here so later backups go to the same slot.
  function adopt(c, at) { store({ code: normalise(c), at: at || Date.now() }); }

  async function forget(alsoServer) {
    const c = code();
    if (alsoServer && c && api) {
      try {
        await fetch(api, Object.assign({ method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: c }) }, timeout(6000)));
      } catch (err) { /* best effort */ }
    }
    try { localStorage.removeItem(CODE_KEY); } catch (err) { /* ignore */ }
  }

  R.cloud = {
    init: (opts) => {
      api = (opts && opts.api) || "";
      getSave = (opts && opts.getSave) || null;
      quiet = !!(opts && opts.quiet);
      if (opts && opts.probe !== false) probe();
    },
    probe, backupNow, dirty, flush, fetchSave, adopt, forget,
    code, lastAt: () => load().at || 0,
    isReady: () => ready,
    normalise, validCode, newCode,
  };
})();
