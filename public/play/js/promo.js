// Promo-code redemption UI + API client for The Rip in History.
(() => {
  "use strict";
  const R = (window.ROH = window.ROH || {});
  const PLAYER_KEY = "roh.playerId";
  const PLAYER_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const MESSAGES = {
    invalid: "That code isn't valid. Check it and try again.",
    expired: "That code has expired.",
    used_up: "That code has been fully claimed.",
    already_redeemed: "You've already used that code.",
    rate_limited: "Too many tries. Wait a moment and try again.",
    offline: "Connect to the internet to redeem.",
    method: "Couldn't redeem that code. Try again later.",
  };

  let api = "";
  let getPlayerId = null;
  let grant = null;
  let lastFocus = null;

  function validPlayerId(id) { return PLAYER_RE.test(String(id || "")); }
  function newId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
      const n = Math.random() * 16 | 0;
      return (ch === "x" ? n : (n & 3 | 8)).toString(16);
    });
  }
  function storeId(id) {
    try { localStorage.setItem(PLAYER_KEY, id); } catch (err) { /* ignore */ }
    return id;
  }
  function playerId() {
    if (typeof getPlayerId === "function") {
      const id = getPlayerId();
      if (validPlayerId(id)) return storeId(String(id).toLowerCase());
    }
    try {
      const stored = localStorage.getItem(PLAYER_KEY) || "";
      if (validPlayerId(stored)) return stored.toLowerCase();
    } catch (err) { /* ignore */ }
    return storeId(newId());
  }
  function adopt(id) {
    if (validPlayerId(id)) return storeId(String(id).toLowerCase());
    return playerId();
  }

  function timeout(ms) {
    if (typeof AbortController !== "function") return {};
    const ctl = new AbortController();
    setTimeout(() => ctl.abort(), ms);
    return { signal: ctl.signal };
  }
  function isOffline() {
    return typeof navigator !== "undefined" && navigator.onLine === false;
  }

  function modal() { return document.getElementById("redeem-modal"); }
  function input() { return document.getElementById("redeem-code"); }
  function msgEl() { return document.getElementById("redeem-msg"); }
  function goBtn() { return document.getElementById("btn-redeem-go"); }

  function setMsg(text, kind) {
    const el = msgEl();
    if (!el) return;
    el.textContent = text || "";
    el.className = "redeem-msg" + (kind ? " " + kind : "");
  }

  function openModal() {
    const box = modal();
    if (!box) return;
    lastFocus = document.activeElement;
    box.hidden = false;
    box.classList.remove("ok");
    setMsg("", "");
    const field = input();
    if (field) { field.value = ""; field.disabled = false; field.focus(); }
    const go = goBtn();
    if (go) { go.disabled = false; go.textContent = "REDEEM"; }
    if (isOffline()) setMsg(MESSAGES.offline, "err");
  }
  function closeModal() {
    const box = modal();
    if (!box) return;
    box.hidden = true;
    box.classList.remove("ok");
    setMsg("", "");
    if (lastFocus && typeof lastFocus.focus === "function") {
      try { lastFocus.focus(); } catch (err) { /* ignore */ }
    }
  }
  function isOpen() {
    const box = modal();
    return !!(box && !box.hidden);
  }

  async function redeem(raw) {
    const code = String(raw || "").toUpperCase().replace(/\s+/g, "").replace(/-/g, "");
    if (!api) return { ok: false, error: "offline" };
    if (!code) return { ok: false, error: "invalid" };
    if (isOffline()) return { ok: false, error: "offline" };
    try {
      const res = await fetch(api, Object.assign({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, playerId: playerId(), v: 1 }),
      }, timeout(8000)));
      const j = await res.json().catch(() => null);
      if (j && j.ok && Number(j.credits) > 0) return { ok: true, credits: Number(j.credits) };
      const err = (j && j.error) || (res.status === 429 ? "rate_limited" : (res.status >= 500 ? "offline" : "invalid"));
      return { ok: false, error: err };
    } catch (err) {
      return { ok: false, error: "offline" };
    }
  }

  async function submit(ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    const field = input();
    const go = goBtn();
    const raw = field ? field.value : "";
    if (isOffline()) { setMsg(MESSAGES.offline, "err"); return false; }
    if (go) { go.disabled = true; go.textContent = "…"; }
    setMsg("Checking…", "");
    const r = await redeem(raw);
    if (!r.ok) {
      setMsg(MESSAGES[r.error] || MESSAGES.method, "err");
      if (go) { go.disabled = false; go.textContent = "REDEEM"; }
      if (field) field.focus();
      return false;
    }
    if (typeof grant === "function") grant(r.credits);
    const box = modal();
    if (box) box.classList.add("ok");
    setMsg("+" + r.credits + " credits added to your wallet.", "ok");
    if (go) { go.disabled = true; go.textContent = "REDEEMED"; }
    if (field) field.disabled = true;
    return true;
  }

  function onKey(ev) {
    if (!isOpen()) return;
    if (ev.key === "Escape") { ev.preventDefault(); closeModal(); }
  }

  function bind() {
    const openBtn = document.getElementById("btn-shop-redeem");
    if (openBtn) openBtn.addEventListener("click", openModal);
    const form = document.getElementById("redeem-form");
    if (form) form.addEventListener("submit", submit);
    const closeBtn = document.getElementById("btn-redeem-close");
    if (closeBtn) closeBtn.addEventListener("click", closeModal);
    const box = modal();
    if (box) box.addEventListener("click", (ev) => { if (ev.target === box) closeModal(); });
    document.addEventListener("keydown", onKey);
  }

  R.promo = {
    init: (opts) => {
      api = (opts && opts.api) || "";
      getPlayerId = (opts && opts.getPlayerId) || null;
      grant = (opts && opts.grant) || null;
      bind();
    },
    playerId, adopt, redeem, open: openModal, close: closeModal, isOpen,
    validPlayerId, newId,
  };
})();
