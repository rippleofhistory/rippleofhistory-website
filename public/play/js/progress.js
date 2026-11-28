(() => {
  "use strict";
  const R = (window.ROH = window.ROH || {});

  /**
   * Light RPG for Kael. Drop-in: new ROH.PlayerProgress(), then
   *   kill  → ROH.onEnemyDeath(progress, e, difficulty, era)
   *   hurt  → progress.takeDamage(dmg); player.hp = progress.currentHealth
   *   hit   → e.hp -= progress.dealDamage(base)
   *   spawn → player.hp = progress.maxHealth
   * XP table, effectiveLevel, and Insane solid hits live in ROH.ENEMY (js/enemy.js).
   * Nested in roh.save.progress so persistSave cannot wipe it.
   * Shop: PlayerProgress.applyXPPack / applyPermanentUpgrade after a verified
   * Stripe or Play Billing grant. No checkout UI or prices in this file.
   */
  const MAX_LEVEL = 100;
  const SAVE_KEY = "roh.save";

  const XP_DIFF = (R.ENEMY && R.ENEMY.difficulty) || { easy: 0.8, medium: 1, hard: 1.7, insane: 3 };

  /**
   * Player combat scaling. Tune these anchors only.
   *   maxHealth  L1=100, L25=130, L50=170, L75=200, L100=230
   *   attackPower = 1 + 0.008*(level-1)     L25=1.192  L50=1.392  L75=1.592  L100=1.792
   *   damageReduction = 0.18*(level-1)/99   L50≈8.9%   L100=18%
   *   xpToNext   L1=80, L25=1400, L50=5500, L75=14000  (L100 unused)
   * dealDamage:  round(baseWeaponDamage * attackPower)
   * takeDamage:  round(amount * (1 - damageReduction))
   */
  const SCALING = {
    hpL1: 100,
    hpL25: 130,
    hpL50: 170,
    hpL75: 200,
    hpL100: 230,
    atkPerLevel: 0.008,
    drAt100: 0.18,
    drShopCap: 0.40,
  };

  const XP_CURVE = [
    { lv: 1, xp: 80 },
    { lv: 25, xp: 1400 },
    { lv: 50, xp: 5500 },
    { lv: 75, xp: 14000 },
    { lv: 100, xp: 25000 },
  ];

  // Front-loaded: the first ten levels give about twice the old per-level gain, so early
  // level-ups are felt. L25 / 50 / 75 / 100 are unchanged.
  const HP_CURVE = [
    { lv: 1, hp: SCALING.hpL1 },
    { lv: 10, hp: SCALING.hpL1 + (SCALING.hpL25 - SCALING.hpL1) * 0.66 },
    { lv: 25, hp: SCALING.hpL25 },
    { lv: 50, hp: SCALING.hpL50 },
    { lv: 75, hp: SCALING.hpL75 },
    { lv: 100, hp: SCALING.hpL100 },
  ];

  // Catalog SKUs only (no prices). Stripe / Play Billing maps a paid SKU → these grants.
  const SHOP_PACKS = {
    pouch: { id: "pouch", xp: 500 },
    crate: { id: "crate", xp: 2500 },
    minor: { id: "minor", xp: 2500 },
    cache: { id: "cache", xp: 5000 },
    chest: { id: "chest", xp: 10000 },
    major: { id: "major", xp: 12000 },
    vault: { id: "vault", xp: 25000 },
  };
  const SHOP_UPGRADES = {
    taut: { id: "taut", type: "health", value: 16 },
    crystal: { id: "crystal", type: "health", value: 25 },
    sinew: { id: "sinew", type: "health", value: 30 },
    edge: { id: "edge", type: "attack", value: 0.08 },
    rune: { id: "rune", type: "attack", value: 0.08 },
    point: { id: "point", type: "attack", value: 0.10 },
    lore: { id: "lore", type: "xp", value: 0.15 },
    booster: { id: "booster", type: "xp", value: 0.15 },
    saga: { id: "saga", type: "xp", value: 0.20 },
    ward: { id: "ward", type: "reduction", value: 0.05 },
    headstart: { id: "headstart", type: "startLevel", value: 10 },
  };
  const SHOP_BUNDLES = {
    kit: {
      id: "kit",
      grants: [
        { type: "health", value: 40 },
        { type: "reduction", value: 0.05 },
      ],
    },
  };
  // Named catalog for a later shop screen. No prices or buy UI here.
  const SHOP_ITEMS = [
    { id: "crystal", name: "Small Health Crystal", effect: "+25 Max HP", sku: "crystal" },
    { id: "rune", name: "Attack Rune", effect: "+8% Attack", sku: "rune" },
    { id: "booster", name: "XP Booster", effect: "+15% all XP", sku: "booster" },
    { id: "minor", name: "Minor XP Pack", effect: "+2,500 XP", sku: "minor" },
    { id: "major", name: "Major XP Pack", effect: "+12,000 XP", sku: "major" },
    { id: "kit", name: "Insane Survival Kit", effect: "+40 HP and +5% DR", sku: "kit" },
  ];

  function clamp(n, a, b) {
    return n < a ? a : n > b ? b : n;
  }

  function lerpSteps(level, steps, key) {
    const lv = clamp(level | 0, 1, MAX_LEVEL);
    for (let i = 0; i < steps.length - 1; i++) {
      const a = steps[i];
      const b = steps[i + 1];
      if (lv <= b.lv) {
        const t = (lv - a.lv) / (b.lv - a.lv);
        return a[key] + (b[key] - a[key]) * t;
      }
    }
    return steps[steps.length - 1][key];
  }

  // Piecewise through XP_CURVE. Easy 0.8× stalls once farmMul cuts in (gap > 4 vs the foe).
  function xpToNext(level) {
    return Math.round(lerpSteps(level, XP_CURVE, "xp"));
  }

  function maxHealthAt(level) {
    return Math.floor(lerpSteps(level, HP_CURVE, "hp"));
  }

  function attackAt(level) {
    const lv = clamp(level | 0, 1, MAX_LEVEL);
    const linear = 1 + SCALING.atkPerLevel * (lv - 1);
    if (lv >= 25) return linear;
    const at25 = 1 + SCALING.atkPerLevel * 24;
    const at10 = 1 + (at25 - 1) * 0.66;
    if (lv <= 10) return 1 + (at10 - 1) * (lv - 1) / 9;
    return at10 + (at25 - at10) * (lv - 10) / 15;
  }

  /**
   * Permanent paid bonuses. Stored on roh.save.progress.shop.
   * bonusMaxHealth         — flat HP after the level curve
   * bonusAttack            — added to attackPower (0.08 ≈ +8%)
   * bonusDamageReduction   — added to DR, capped with level DR at drShopCap
   * bonusXPPercent         — XP from kills and packs (0.15 ≈ +15%)
   * bonusStartLevel        — floor for Kael's level after a headstart pack
   */
  function ShopUpgrades(data) {
    data = data || {};
    this.bonusMaxHealth = Math.max(0, Number(data.bonusMaxHealth) || 0);
    this.bonusAttack = Math.max(0, Number(data.bonusAttack != null ? data.bonusAttack : data.bonusAttackMultiplier) || 0);
    this.bonusDamageReduction = Math.max(0, Number(data.bonusDamageReduction) || 0);
    this.bonusXPPercent = Math.max(0, Number(data.bonusXPPercent) || 0);
    const start = data.bonusStartLevel != null ? data.bonusStartLevel : data.startingLevelBonus;
    this.bonusStartLevel = clamp(parseInt(start, 10) || 1, 1, MAX_LEVEL);
  }

  ShopUpgrades.prototype.toJSON = function () {
    return {
      bonusMaxHealth: this.bonusMaxHealth,
      bonusAttack: this.bonusAttack,
      bonusDamageReduction: this.bonusDamageReduction,
      bonusXPPercent: this.bonusXPPercent,
      bonusStartLevel: this.bonusStartLevel,
    };
  };

  function shopFromSave(data) {
    data = data || {};
    if (data.shop) return new ShopUpgrades(data.shop);
    const u = data.upgrades || {};
    return new ShopUpgrades({
      bonusMaxHealth: u.taut ? 16 : 0,
      bonusAttack: u.edge ? 0.08 : 0,
      bonusXPPercent: u.lore ? 0.15 : 0,
      bonusStartLevel: 1,
    });
  }

  function damageReductionAt(level) {
    return SCALING.drAt100 * (clamp(level, 1, MAX_LEVEL) - 1) / 99;
  }

  // Full XP within farm.grace of the foe. Then perLevel off, cap at farm.cap.
  // L5 vs Alexander (gap 4) = full. L40 vs Alexander ≈ 77% off. L70+ early ≈ nothing.
  function farmMul(playerLevel, foeLevel) {
    if (foeLevel == null) return 1;
    const cfg = (R.ENEMY && R.ENEMY.farm) || {
      grace: 4, perLevel: 0.022, cap: 0.92, crushMul: 0.6, crushRatio: 2.5, crushGap: 50,
    };
    const foe = Math.max(1, foeLevel | 0);
    const over = playerLevel - foe;
    let mul = 1;
    if (over > cfg.grace) {
      mul *= 1 - Math.min(cfg.cap, (over - cfg.grace) * cfg.perLevel);
    }
    if (playerLevel > foe * cfg.crushRatio && over > cfg.crushGap) {
      mul *= cfg.crushMul;
    }
    return mul;
  }

  function PlayerProgress() {
    this.level = 1;
    this.currentXP = 0;
    this.xpToNextLevel = xpToNext(1);
    this.baseMaxHealth = SCALING.hpL1;
    this.maxHealth = 100;
    this.currentHealth = 100;
    this.attackPower = 1;
    this.attackMultiplier = 1;
    this.damageReduction = 0;
    this.totalXPBonus = 0;
    this.lastTaken = 0;
    this.shop = new ShopUpgrades();
    this.shopUpgrades = this.shop;
    this.equipmentBonuses = { attackMultiplier: 0, bonusMaxHealth: 0, damageReduction: 0, xpPercent: 0 };
    this.inventory = null;
    this.onLevelUp = null;
  }

  PlayerProgress.prototype.xpMul = function () {
    return 1 + (this.totalXPBonus || 0);
  };

  PlayerProgress.prototype.applyAllStats = function () {
    const shop = this.shopUpgrades || this.shop || {};
    const equip = this.equipmentBonuses || {
      attackMultiplier: 0,
      bonusMaxHealth: 0,
      damageReduction: 0,
      xpPercent: 0,
    };
    this.equipmentBonuses = equip;
    const levelHealth = maxHealthAt(this.level);
    const levelAttack = attackAt(this.level);
    const levelDR = damageReductionAt(this.level);
    const shopAtk = shop.bonusAttack || shop.bonusAttackMultiplier || 0;
    const bag = this.inventory
      || (typeof window !== "undefined" && window.inventory && window.inventory.progress === this
        ? window.inventory
        : null);
    const tempAttack = bag && typeof bag.getActiveAttackBonus === "function"
      ? bag.getActiveAttackBonus()
      : 0;
    this.maxHealth = levelHealth + Math.round(shop.bonusMaxHealth || 0) + Math.round(equip.bonusMaxHealth || 0);
    this.attackMultiplier = levelAttack + shopAtk + (equip.attackMultiplier || 0) + tempAttack;
    this.attackPower = this.attackMultiplier;
    this.damageReduction = Math.min(
      SCALING.drShopCap,
      levelDR + (shop.bonusDamageReduction || 0) + (equip.damageReduction || 0)
    );
    this.totalXPBonus = (shop.bonusXPPercent || 0) + (equip.xpPercent || 0);
    if (this.currentHealth > this.maxHealth) this.currentHealth = this.maxHealth;
    return this;
  };

  PlayerProgress.prototype.recalc = function () {
    this.shopUpgrades = this.shop;
    this.level = clamp(this.level | 0, 1, MAX_LEVEL);
    if (this.shop && this.level < this.shop.bonusStartLevel) this.level = this.shop.bonusStartLevel;
    this.xpToNextLevel = xpToNext(this.level);
    return this.applyAllStats();
  };

  PlayerProgress.prototype.fill = function () {
    this.currentHealth = this.maxHealth;
    return this.currentHealth;
  };

  PlayerProgress.prototype.toJSON = function () {
    return {
      level: this.level,
      xp: this.currentXP,
      shop: this.shop.toJSON(),
    };
  };

  PlayerProgress.prototype.levelUp = function (silent) {
    if (this.level >= MAX_LEVEL) {
      this.currentXP = 0;
      this.recalc();
      return this.level;
    }
    this.currentXP = Math.max(0, this.currentXP - this.xpToNextLevel);
    this.level += 1;
    const prevMax = this.maxHealth;
    this.recalc();
    this.currentHealth = this.maxHealth;
    if (!silent && typeof this.onLevelUp === "function") this.onLevelUp(this.level, this.maxHealth - prevMax);
    return this.level;
  };

  function xpGrant(gained, leveledUp, level) {
    return { gained: gained | 0, leveledUp: !!leveledUp, level: level | 0 };
  }

  function resolveKillXP(amountOrType) {
    if (typeof amountOrType === "string") {
      if (typeof R.xpForKill === "function") return R.xpForKill(amountOrType);
      const table = (R.ENEMY && R.ENEMY.xp) || {};
      return table[amountOrType] != null ? table[amountOrType] : 12;
    }
    return Math.max(0, Number(amountOrType) || 0);
  }

  /**
   * Kill: addXP(enemy.type, difficulty, enemy.effectiveLevel)
   * Pack: addXP(amount, null, null, { paid: true })
   * Returns { gained, leveledUp, level }.
   */
  PlayerProgress.prototype.addXP = function (amountOrType, difficulty, foeLevel, opts) {
    if (this.level >= MAX_LEVEL) return xpGrant(0, false, this.level);
    const paid = opts && opts.paid;
    let granted = paid ? Math.max(0, Number(amountOrType) || 0) : resolveKillXP(amountOrType);
    if (granted <= 0) return xpGrant(0, false, this.level);
    if (!paid) {
      if (difficulty) granted *= XP_DIFF[difficulty] != null ? XP_DIFF[difficulty] : 1;
      granted *= farmMul(this.level, foeLevel);
      granted *= 1 + (this.totalXPBonus || 0);
      granted = Math.max(1, Math.floor(granted));
    } else {
      granted = Math.floor(granted);
      if (granted <= 0) return xpGrant(0, false, this.level);
    }
    const startLv = this.level;
    this.currentXP += granted;
    while (this.level < MAX_LEVEL && this.currentXP >= this.xpToNextLevel) this.levelUp();
    if (this.level >= MAX_LEVEL) this.currentXP = 0;
    this.save();
    return xpGrant(granted, this.level > startLv, this.level);
  };

  PlayerProgress.prototype.takeDamage = function (amount) {
    const incoming = Math.max(0, Number(amount) || 0);
    const taken = Math.max(0, Math.round(incoming * (1 - this.damageReduction)));
    this.lastTaken = taken;
    this.currentHealth = Math.max(0, this.currentHealth - taken);
    return this.currentHealth;
  };

  PlayerProgress.prototype.dealDamage = function (baseWeaponDamage) {
    return Math.max(1, Math.round((Number(baseWeaponDamage) || 0) * this.attackPower));
  };

  /**
   * After Stripe / payment success webhook or client callback:
   *   progress.buyHealthUpgrade(30);
   *   progress.buyAttackUpgrade(0.10);
   *   progress.applyPermanentUpgrade("reduction", 0.05);
   *   progress.buyXPBoost(0.20);
   *   progress.applyXPPack(5000);
   *   progress.applyXPPack(25000);
   * Or ROH.SHOP.onPaymentSuccess(progress, skuId).
   * Do not call these from a buy-button click. Packs skip difficulty and farm; shop XP% applies.
   */
  PlayerProgress.prototype.applyXPPack = function (amount) {
    const raw = Math.max(0, Number(amount) || 0);
    const granted = Math.round(raw * this.xpMul());
    const result = this.addXP(granted, null, null, { paid: true });
    result.granted = result.gained;
    return result;
  };

  /**
   * Stripe / Play Billing: after payment is verified, add a permanent bonus.
   *   type: "health" | "attack" | "reduction" | "xp" | "startLevel"
   *   progress.applyPermanentUpgrade("health", 30)
   *   progress.applyPermanentUpgrade("attack", 0.10)
   *   progress.applyPermanentUpgrade("reduction", 0.05)
   *   progress.applyPermanentUpgrade("xp", 0.20)
   *   progress.applyPermanentUpgrade("startLevel", 10)
   */
  PlayerProgress.prototype.applyPermanentUpgrade = function (type, value) {
    const n = Number(value);
    if (!(n > 0)) return false;
    const prevMax = this.maxHealth;
    if (type === "health" || type === "bonusMaxHealth") {
      this.shop.bonusMaxHealth += n;
    } else if (type === "attack" || type === "bonusAttack" || type === "bonusAttackMultiplier") {
      this.shop.bonusAttack += n;
    } else if (type === "reduction" || type === "dr" || type === "bonusDamageReduction") {
      this.shop.bonusDamageReduction += n;
    } else if (type === "xp" || type === "bonusXPPercent") {
      this.shop.bonusXPPercent += n;
    } else if (type === "startLevel" || type === "bonusStartLevel" || type === "startingLevelBonus") {
      this.shop.bonusStartLevel = clamp(Math.max(this.shop.bonusStartLevel, Math.round(n)), 1, MAX_LEVEL);
      if (this.level < this.shop.bonusStartLevel) {
        this.level = this.shop.bonusStartLevel;
        this.currentXP = 0;
      }
    } else {
      return false;
    }
    this.recalc();
    if (this.maxHealth > prevMax) {
      this.currentHealth = Math.min(this.maxHealth, this.currentHealth + (this.maxHealth - prevMax));
    }
    this.save();
    return true;
  };

  PlayerProgress.prototype.buyHealthUpgrade = function (amount) {
    return this.applyPermanentUpgrade("health", amount == null ? 30 : amount);
  };
  PlayerProgress.prototype.buyAttackUpgrade = function (amount) {
    return this.applyPermanentUpgrade("attack", amount == null ? 0.10 : amount);
  };
  PlayerProgress.prototype.buyReductionUpgrade = function (amount) {
    return this.applyPermanentUpgrade("reduction", amount == null ? 0.05 : amount);
  };
  PlayerProgress.prototype.buyXPBoost = function (percent) {
    return this.applyPermanentUpgrade("xp", percent == null ? 0.20 : percent);
  };

  PlayerProgress.prototype.load = function (data) {
    data = data || {};
    this.shop = shopFromSave(data);
    this.shopUpgrades = this.shop;
    this.level = clamp(parseInt(data.level, 10) || 1, 1, MAX_LEVEL);
    this.currentXP = Math.max(0, parseInt(data.xp, 10) || 0);
    this.recalc();
    this.currentHealth = this.maxHealth;
    while (this.level < MAX_LEVEL && this.currentXP >= this.xpToNextLevel) this.levelUp(true);
    return this;
  };

  // Merge into roh.save so a later persistSave that includes .progress cannot fight this.
  PlayerProgress.prototype.save = function () {
    try {
      let s = {};
      try { s = JSON.parse(localStorage.getItem(SAVE_KEY) || "{}") || {}; } catch (err) { s = {}; }
      s.progress = this.toJSON();
      localStorage.setItem(SAVE_KEY, JSON.stringify(s));
    } catch (err) { /* quota */ }
    return this;
  };

  function applyPack(id, progress) {
    const pack = SHOP_PACKS[id];
    if (!pack || !progress) return 0;
    const result = progress.applyXPPack(pack.xp);
    return result && result.gained != null ? result.gained : result;
  }

  function applyUpgrade(id, progress) {
    const spec = SHOP_UPGRADES[id];
    if (!spec || !progress) return false;
    return progress.applyPermanentUpgrade(spec.type, spec.value);
  }

  function applyBundle(id, progress) {
    const spec = SHOP_BUNDLES[id];
    if (!spec || !progress || !spec.grants) return false;
    spec.grants.forEach((g) => progress.applyPermanentUpgrade(g.type, g.value));
    return true;
  }

  /**
   * Stripe / Play Billing success callback.
   * Verify the session/purchase first, then:
   *   ROH.SHOP.onPaymentSuccess(progress, skuId)
   * Suggested later shop: crystal, rune, booster, minor, major, kit.
   */
  function onPaymentSuccess(progress, skuId) {
    if (!progress || !skuId) return null;
    if (SHOP_PACKS[skuId]) return applyPack(skuId, progress);
    if (SHOP_UPGRADES[skuId]) return applyUpgrade(skuId, progress);
    if (SHOP_BUNDLES[skuId]) return applyBundle(skuId, progress);
    return null;
  }

  function previewInsaneHit(level, era) {
    const p = new PlayerProgress();
    p.load({ level: level, xp: 0 });
    const raw = 14;
    const applied = Math.max(1, Math.round(raw * 2.7));
    const incoming = R.insaneSolidDamage
      ? R.insaneSolidDamage(applied, raw, "insane", era == null ? 1 : era, p.level)
      : applied;
    p.takeDamage(incoming);
    return {
      level: p.level,
      maxHealth: p.maxHealth,
      attackPower: +p.attackPower.toFixed(3),
      damageReduction: +p.damageReduction.toFixed(4),
      incoming: incoming,
      taken: p.lastTaken,
      hpAfter: p.currentHealth,
      survives: p.currentHealth > 0,
    };
  }

  function debugInsane() {
    const rows = [1, 40, 49, 50, 100].map((lv) => previewInsaneHit(lv, 1));
    if (typeof console !== "undefined" && console.table) console.table(rows);
    return rows;
  }

  R.MAX_LEVEL = MAX_LEVEL;
  R.SCALING = SCALING;
  R.XP_CURVE = XP_CURVE;
  R.XP_DIFF = XP_DIFF;
  R.xpToNext = xpToNext;
  R.maxHealthAt = maxHealthAt;
  R.attackAt = attackAt;
  R.damageReductionAt = damageReductionAt;
  R.previewInsaneHit = previewInsaneHit;
  R.debugInsane = debugInsane;
  R.farmMul = farmMul;
  R.ShopUpgrades = ShopUpgrades;
  R.PlayerProgress = PlayerProgress;
  R.SHOP = {
    packs: SHOP_PACKS,
    upgrades: SHOP_UPGRADES,
    bundles: SHOP_BUNDLES,
    items: SHOP_ITEMS,
    applyPack: applyPack,
    applyUpgrade: applyUpgrade,
    applyBundle: applyBundle,
    onPaymentSuccess: onPaymentSuccess,
  };
})();
