// In-app purchase layer. game.js talks only to window.ROHBilling; the store plugin stays behind it.
//
// Modes
//   "native" - Android app with @capgo/native-purchases (Google Play Billing). Consumables.
//   "test"   - local preview (127.0.0.1 / localhost / file:) or window.ROH_DEV: grants credits,
//              never charges. Clearly labelled TEST MODE in the shop.
//   "web"    - the website build: real-money packs are hidden ("Buy credits in the Android app").
//              Credits can still be earned and spent.
//   "off"    - native app but the billing plugin is missing or Play Billing is unavailable.
//
// Real purchases are consumed (isConsumable: true) after the credits are granted, so a pack can be
// bought again. Tokens already granted are remembered on the device so a crash between "granted"
// and "consumed" never pays twice. See store/IAP-SETUP.md for the Play Console side and the
// recommended server-side verification.
(() => {
  "use strict";
  const R = (window.ROH = window.ROH || {});
  const LEDGER_KEY = "roh.iap.granted";
  const listeners = [];
  let mode = "web";
  let plugin = null;
  let ready = false;
  let prices = {};
  let found = null;      // Set of product ids Play returned, or null if the query failed
  let lastError = null;  // { code, message, where } for diagnostics (shown in the shop, logged)

  function errInfo(err, where) {
    const code = String((err && (err.code || (err.data && err.data.code))) || "");
    const message = String((err && (err.message || err.errorMessage)) || err || "");
    lastError = { code, message, where };
    try { console.warn("[ROHBilling]", where, code, message); } catch (e) { /* ignore */ }
    return lastError;
  }

  function isNative() {
    try {
      if (window.ROHNative && typeof window.ROHNative.isNative === "function") return window.ROHNative.isNative();
      if (window.Capacitor && typeof window.Capacitor.isNativePlatform === "function") return window.Capacitor.isNativePlatform();
    } catch (err) { /* ignore */ }
    return location.protocol === "capacitor:" || location.protocol === "ionic:";
  }

  function isLocalPreview() {
    if (isNative()) return false;
    const h = location.hostname;
    return h === "localhost" || h === "127.0.0.1" || location.protocol === "file:";
  }

  function findPlugin() {
    if (window.ROHNative && window.ROHNative.purchases) return window.ROHNative.purchases;
    const cap = window.Capacitor;
    if (!cap) return null;
    if (cap.Plugins && cap.Plugins.NativePurchases) return cap.Plugins.NativePurchases;
    if (typeof cap.registerPlugin === "function") {
      try { return cap.registerPlugin("NativePurchases"); } catch (err) { return null; }
    }
    return null;
  }

  function ledger() {
    try { return JSON.parse(localStorage.getItem(LEDGER_KEY) || "[]") || []; } catch (err) { return []; }
  }
  function remember(token) {
    if (!token) return;
    const l = ledger();
    if (l.indexOf(token) >= 0) return;
    l.push(token);
    try { localStorage.setItem(LEDGER_KEY, JSON.stringify(l.slice(-200))); } catch (err) { /* ignore */ }
  }
  function granted(token) { return !!token && ledger().indexOf(token) >= 0; }

  function packs() { return R.PACKS || []; }
  // Ids asked of Play: the four packs, plus the Founder pack once ECON says the product exists.
  function productIds() {
    const ids = packs().map((p) => p.id);
    if (R.STARTER_PACK_ENABLED && R.STARTER) ids.push(R.STARTER.id);
    return ids;
  }

  function emitGrant(pack, info) {
    for (const fn of listeners) {
      try { fn(pack, info || {}); } catch (err) { console.error(err); }
    }
  }

  async function grantAndConsume(tx) {
    const id = tx && (tx.productIdentifier || tx.productId);
    const pack = R.packById ? R.packById(id) : null;
    const token = tx && (tx.purchaseToken || tx.transactionId);
    if (!pack) return false;
    if (tx.purchaseState != null && String(tx.purchaseState) !== "1" && String(tx.purchaseState).toUpperCase() !== "PURCHASED") return false;
    // Server-side verification hook (store/IAP-SETUP.md §6): POST { productId, purchaseToken } to
    // a verify endpoint here and return false unless it confirms the purchase. Not wired: no server yet.
    if (!granted(token)) {
      remember(token);
      emitGrant(pack, { mode: "native", token });
    }
    if (plugin && token && typeof plugin.consumePurchase === "function") {
      try { await plugin.consumePurchase({ purchaseToken: token }); } catch (err) { /* already consumed */ }
    }
    return true;
  }

  async function recover() {
    // Purchases paid for but never consumed (app killed mid-purchase): grant once, then consume.
    if (!plugin || typeof plugin.getPurchases !== "function") return;
    try {
      const res = await plugin.getPurchases({ productType: "inapp" });
      const list = (res && res.purchases) || [];
      for (const tx of list) await grantAndConsume(tx);
    } catch (err) { /* ignore */ }
  }

  async function init() {
    // A transient Play failure must not leave the shop dead for the whole session: retry when "off".
    if (ready && mode !== "off") return mode;
    ready = true;
    if (isNative()) {
      plugin = findPlugin();
      mode = "off";
      if (plugin) {
        try {
          const s = typeof plugin.isBillingSupported === "function" ? await plugin.isBillingSupported() : { isBillingSupported: true };
          if (s && s.isBillingSupported) mode = "native";
          else errInfo({ code: "BILLING_UNAVAILABLE", message: "isBillingSupported returned false" }, "init");
        } catch (err) { mode = "off"; errInfo(err, "init"); }
      } else {
        errInfo({ code: "PLUGIN_MISSING", message: "NativePurchases plugin not found" }, "init");
      }
      if (mode === "native") {
        try {
          const res = await plugin.getProducts({ productIdentifiers: productIds(), productType: "inapp" });
          found = new Set();
          for (const p of (res && res.products) || []) {
            if (p && p.identifier) found.add(p.identifier);
            if (p && p.identifier && p.priceString) prices[p.identifier] = p.priceString;
          }
          if (!found.size) errInfo({ code: "PRODUCT_NOT_FOUND", message: "Play returned none of " + productIds().join(",") }, "getProducts");
        } catch (err) { found = null; errInfo(err, "getProducts"); }
        recover();
      }
    } else if (isLocalPreview() || window.ROH_DEV === true) {
      mode = "test";
    } else {
      mode = "web";
    }
    return mode;
  }

  function priceOf(id) {
    if (prices[id]) return prices[id];
    const p = R.packById ? R.packById(id) : null;
    return p ? p.price : "";
  }

  // Resolves { ok, pack, mode, error }
  async function buy(id) {
    const pack = R.packById ? R.packById(id) : null;
    if (!pack) return { ok: false, error: "unknown pack" };
    await init();
    if (mode === "test") {
      emitGrant(pack, { mode: "test" });
      return { ok: true, pack, mode };
    }
    if (mode !== "native") return { ok: false, pack, mode, error: mode === "web" ? "web" : "unavailable", code: (lastError && lastError.code) || "BILLING_OFF" };
    try {
      const tx = await plugin.purchaseProduct({ productIdentifier: id, productType: "inapp", quantity: 1, isConsumable: true });
      const ok = await grantAndConsume(Object.assign({ productIdentifier: id }, tx || {}));
      if (!ok) errInfo({ code: "NOT_GRANTED", message: "purchaseState " + (tx && tx.purchaseState) }, "buy");
      return { ok, pack, mode, error: ok ? undefined : "failed", code: ok ? undefined : "NOT_GRANTED" };
    } catch (err) {
      const e = errInfo(err, "buy");
      // The plugin rejects a user cancel as message "Purchase is not purchased", code "USER_CANCELED".
      if (e.code === "USER_CANCELED" || /cancel/i.test(e.message)) return { ok: false, pack, mode, error: "cancelled", code: e.code };
      if (e.code === "ITEM_ALREADY_OWNED") {
        // An earlier purchase was never consumed: grant + consume it now, so the next tap works.
        await recover();
        return { ok: false, pack, mode, error: "owned", code: e.code };
      }
      if (e.code === "PRODUCT_NOT_FOUND" || e.code === "ITEM_UNAVAILABLE" || /not found/i.test(e.message)) {
        return { ok: false, pack, mode, error: "unavailable-product", code: e.code || "PRODUCT_NOT_FOUND" };
      }
      return { ok: false, pack, mode, error: "failed", code: e.code || e.message || "UNKNOWN" };
    }
  }

  window.ROHBilling = {
    init,
    buy,
    priceOf,
    mode: () => mode,
    lastError: () => lastError,
    // ids Play actually returned (null = query failed / not native); for diagnostics
    foundProducts: () => (found ? Array.from(found) : null),
    onGrant: (fn) => { if (typeof fn === "function") listeners.push(fn); },
    // tests only: force a mode on a local preview
    _forceMode: (m) => { if (isLocalPreview()) { mode = m; ready = true; } return mode; },
  };
})();
