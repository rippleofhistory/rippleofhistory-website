// Credit economy: catalog, prices and drop tables for the in-game shop.
// Pure data + helpers so the numbers can be tuned (and simulated) in one place.
(() => {
  "use strict";
  const R = (window.ROH = window.ROH || {});

  const ECON = {
    // Arcade continue: 50, then 100, 150... within one run.
    continueBase: 50,
    continueStep: 50,
    continueSecs: 10,
    // Drops. Normal foes roll dropRate for 1 credit; mid-bosses pay a flat purse; bosses 10-50.
    dropRate: 0.25,
    dropMid: 5,
    bossMin: 10,
    bossMax: 50,
    coinLifeFrames: 540, // 9 s on the floor, blinking for the last 2 s
    magnetPx: 96,
    // Timed out-of-era mounts.
    rentSecs: 45,
  };

  // Real-money packs (consumable Play products). Prices are fallbacks; the Play Billing
  // plugin's localised priceString replaces them when it loads.
  const PACKS = [
    { id: "credits_120", credits: 120, price: "£0.99" },
    { id: "credits_350", credits: 350, price: "£2.49" },
    { id: "credits_800", credits: 800, price: "£4.99" },
    { id: "credits_2000", credits: 2000, price: "£9.99", badge: "BEST VALUE" },
  ];

  // Starter "Founder" pack (v7): one per player, cheap first purchase, credits plus a gold FOUNDER badge on
  // the profile. Needs a NEW Play product "starter_pack" (consumable, £1.99). Stays hidden until it exists:
  // flip STARTER_PACK_ENABLED to true in the build after the product is Active in Play Console.
  // (No ads in this game, so there is no "remove ads" option.)
  const STARTER_PACK_ENABLED = false;
  const STARTER = { id: "starter_pack", credits: 600, price: "£1.99", name: "FOUNDER PACK", badge: "ONE TIME", starter: true };

  // Bought weapons. While ammo lasts they take over HEAVY on foot.
  // shot: projectile type reused from the shot system; auto: hold to keep firing.
  const WEAPONS = [
    { id: "bow", name: "BOW", price: 30, ammo: 20, unit: "ARROWS", cd: 24, shot: "arrow", speed: 7.4, dmg: 34, pierce: 1, grav: 0.05 },
    { id: "pistol", name: "PISTOL", price: 40, ammo: 24, unit: "ROUNDS", cd: 13, shot: "pistol", speed: 10, dmg: 24 },
    { id: "musket", name: "MUSKET", price: 45, ammo: 12, unit: "BALLS", cd: 52, shot: "musket", speed: 11, dmg: 72, pierce: 2, smoke: true },
    { id: "ak47", name: "AK-47", price: 80, ammo: 90, unit: "ROUNDS", cd: 6, shot: "rifle", speed: 11, dmg: 13, auto: true, spread: 0.35 },
    { id: "flamer", name: "FLAMETHROWER", price: 100, ammo: 160, unit: "FUEL", cd: 3, shot: "flame", speed: 4.6, dmg: 4, auto: true, life: 24, pierce: 99 },
  ];

  // Timed mounts. kind matches the horse.kind each era already uses.
  // sprite: what has to be loaded to draw it.
  const MOUNTS = [
    { id: "steed", kind: 1, name: "STEED", price: 40, hull: 90, sprite: "horse", from: "ERA I" },
    { id: "cart", kind: 4, name: "GUN CART", price: 50, hull: 120, sprite: "cart", from: "ERA IV" },
    { id: "jeep", kind: 5, name: "SAS JEEP", price: 60, hull: 96, sprite: "jeep", from: "ERA V" },
    { id: "huey", kind: 6, name: "HUEY", price: 90, hull: 160, sprite: "huey", from: "ERA VI" },
    { id: "tank", kind: 7, name: "TANK", price: 100, hull: 200, sprite: "tank", from: "ERA VII" },
  ];

  function continueCost(n) {
    // n = continues already used this run
    return ECON.continueBase + ECON.continueStep * Math.max(0, n | 0);
  }

  function rollBossPurse(rng) {
    const r = typeof rng === "function" ? rng() : Math.random();
    return ECON.bossMin + Math.floor(r * (ECON.bossMax - ECON.bossMin + 1));
  }

  // Credits a kill drops: 0 or more. kind: "normal" | "mid" | "boss"
  function rollDrop(kind, rng) {
    const r = typeof rng === "function" ? rng : Math.random;
    if (kind === "boss") return rollBossPurse(r);
    if (kind === "mid") return ECON.dropMid;
    return r() < ECON.dropRate ? 1 : 0;
  }

  R.ECON = ECON;
  R.PACKS = PACKS;
  R.SHOP_WEAPONS = WEAPONS;
  R.SHOP_MOUNTS = MOUNTS;
  R.weaponById = (id) => WEAPONS.find((w) => w.id === id) || null;
  R.mountById = (id) => MOUNTS.find((m) => m.id === id) || null;
  R.packById = (id) => PACKS.find((p) => p.id === id) || (id === STARTER.id ? STARTER : null);
  R.STARTER = STARTER;
  R.STARTER_PACK_ENABLED = STARTER_PACK_ENABLED;
  R.continueCost = continueCost;
  R.rollDrop = rollDrop;
})();
