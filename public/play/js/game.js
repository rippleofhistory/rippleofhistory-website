(() => {
  "use strict";

  const VW = 480;
  const VH = 270;
  const GROUND = 226;
  const LEVEL_W = 5400;
  const MAX_ENEMIES = 6;
  const GRAVITY = 0.32;
  const TICK_HZ = 60;
  const TICK_MS = 1000 / TICK_HZ;
  const PHYS = {
    dt: 1,
    walkAccel: 0.62,
    airAccel: 0.36,
    groundFriction: 0.48,
    airFriction: 0.1,
    coyoteMs: 90,
    jumpBufMs: 100,
    jumpCut: 0.5,
    fallMul: 1.4,
    cornerNudge: 4,
    pitInset: 8,
  };
  const CAM = {
    lookMin: 35,
    lookMax: 50,
    lookLerp: 0.08,
    xLerp: 0.12,
    yLerp: 0.1,
    yDead: 64,
    yMin: -130,
    yMax: 0,
    runRef: 2.15,
  };
  const MAX_LIVES = 5;
  const LIVES_FLOOR = 3;
  const WIND_UP = 30;
  const MOUNT_UP = 10;
  const WRECK_T = 28;
  const HUEY_HOVER = 112;
  const HUEY_MOUNT_UP = 26;
  const HUEY_WRECK = 72;
  const HUEY_BAIL_T = 60;
  const CANNON_BREAK = 32;
  const CANNON_CYCLE = 90;
  const CANNON_FIRE_AT = 56;
  const SAVE_KEY = "roh.save";
  const BOARD_KEY = "roh.board";
  const TETHER_KEY = "roh.tether";
  const PLAY_STORE = "https://play.google.com/store/apps/details?id=com.rippleofhistory.therip";
  const DAILY_CREDITS = 100;
  const DIFF = {
    easy: { id: "easy", hp: 0.62, dmgIn: 0.5, dmgOut: 1.28, lives: 5, cap: 5, spd: 0.82, charge: 1.7, iFrames: 1.5, parry: 16, chip: 0.06, cd: 0.75, foes: 5 },
    medium: { id: "medium", hp: 1, dmgIn: 1, dmgOut: 1, lives: 3, cap: 5, spd: 1, charge: 1, iFrames: 1, parry: 10, chip: 0.12, cd: 1, foes: 6 },
    hard: { id: "hard", hp: 1.4, dmgIn: 1.45, dmgOut: 0.88, lives: 3, cap: 3, spd: 1.2, charge: 0.62, iFrames: 0.62, parry: 6, chip: 0.24, cd: 1.25, foes: 7 },
    insane: { id: "insane", hp: 2.25, dmgIn: 2.7, dmgOut: 0.68, lives: 1, cap: 1, spd: 1.6, charge: 0.28, iFrames: 0.18, parry: 3, chip: 0.58, cd: 1.6, foes: 9 },
  };
  // GT-25 v9: era-end tally. Clear / time / no-hit all scale with the kill fraction (optional foes only:
  // spawn list, Hard extras, rear ambush; not gate waves), so a pure run-past
  // earns almost nothing here; the difficulty multiplier applies to the tally only.
  const TALLY = {
    clear: 800, time: 600, noHit: 400,
    fastS: 150, slowS: 480, // full time bonus at or under fastS seconds, none at slowS
    warp: 500,              // rift-door bonus per era (was 1500)
    mult: { easy: 1, medium: 1, hard: 1.5, insane: 2.5 },
    show: 330,              // frames the tally panel stays up
    doorWait: 120,          // frames before the exit door can be taken
  };
  const GATE_WAVE = { easy: 3, medium: 4, hard: 5, insane: 6 };
  const GATE_TIMEOUT = 75 * TICK_HZ; // fallback: a soft gate opens after 75 s whatever happens
  let difficulty = "medium";
  let insaneUnlocked = false;
  let keysOn = true;
  let hapticsOn = true;
  let credits = 0;
  let playerId = "";
  let dailyClaimGmt = "";
  // First-time tips (stay on this device; never sent).
  let tipsSeen = {};
  let tip = { text: "", t: 0 };
  // Era medals, a bitmask per era: 1 cleared, 2 unhurt finish (the life you finish on took no damage), 4 no lives lost, 8 purge (v9). Stored in roh.save and included in a cloud backup.
  let medals = {};
  let eraLifeLost = false;
  let slowmo = 0;
  let shareCopiedTimer = 0;
  let autoPaused = false;
  let cliffsHeld = false;
  // --- Shop, credits, continues, profile (see js/economy.js for the numbers) ---
  const ECON = ROH.ECON;
  const BOOST_KEY = "roh.boosted";
  let playerName = "";
  let pendingFirstRun = null;
  let lastNameSuggest = "";
  let stats = freshStats();
  let ownedAmmo = {};
  let activeWeapon = "";
  let wpnCd = 0;
  let wpnTrigger = false;
  let wpnFlash = 0;
  // GT-15: gun art + firing FX (js/gunart.js). Visual only: fire rate, damage and projectiles are unchanged.
  const gunFx = ROH.GunArt ? new ROH.GunArt.Fx(40) : null;
  let wpnKick = 0;        // recoil frames left (drives kick-back + muzzle climb + slide)
  let wpnKickMax = 1;
  let wpnSeed = 1;        // muzzle flash shape
  let wpnEquipT = 0;      // equip flourish frames left
  let wpnShown = "";      // weapon drawn last frame (detects a swap for the flourish)
  let wpnSmokeT = 0;      // lingering barrel smoke after a burst
  let wpnLastFire = 0;
  // in-game size of the GT-15 guns (art units -> game px). Kael is ~45 px tall: rifles ~45-50 px, bow ~30 px.
  const gunScale = (id) => (id === "bow" ? 0.8 : id === "pistol" ? 1.05 : 0.92);
  let shopJust = "";       // id of the item just bought (pulse + test-fire on the next render)
  let shopShownTab = "";   // last tab drawn (cards animate in only when the tab changes)
  const WEAPON_MAX = (() => {
    const W = ROH.SHOP_WEAPONS || [];
    const dps = (w) => w.dmg * (60 / w.cd) * (w.shot === "flame" ? 2 : 1);
    return { dps: Math.max(1, ...W.map(dps)), rate: Math.max(1, ...W.map((w) => 60 / w.cd)), ammo: Math.max(1, ...W.map((w) => w.ammo)), dpsOf: dps };
  })();
  const TOUR_KEY = "roh.tutorial.shop";
  const coach = { on: false, i: 0, forced: false, raf: 0, lastKey: "" };
  const TOUR = [
    { sel: "#btn-shop", title: "THE SHOP", text: "Spend your credits on guns, mounts and continues. Tap SHOP.", need: "shop" },
    { sel: "#shop-screen .shop-tabs", title: "THREE TABS", text: "Credits, Weapons and Mounts. Big tabs, switch any time." },
    { sel: "#tab-weapons", title: "WEAPONS", text: "Tap WEAPONS to see the guns.", need: "weapons" },
    { sel: "#shop-body .shop-item", title: "PICK YOUR GUN", text: "Each card shows power, fire rate and ammo. Tap the picture to test-fire it." },
    { sel: "#shop-body .shop-item .shop-buy", title: "BUY & ARM", text: "Tap the price to buy. A bought gun takes over HEAVY on foot until the ammo runs out." },
    { sel: "#tab-mounts", title: "MOUNTS", text: "Rent a steed, a jeep or even a tank for 45 seconds. Buy them from pause during a run." },
    { sel: "#tab-credits", title: "CREDITS", text: "Foes drop coins, bosses drop purses and the daily reward pays 100. Packs live here too.", last: true },
  ];
  let rental = null;
  let coins = [];
  let contUsed = 0;
  let contT = 0;
  let contHeld = false;
  let contWaiting = false;
  let runStartEra = 1; // a run only counts for No Help Needed if it starts at Era I
  let achievements = {}; // id -> unlock timestamp (local only)
  let lastRunRow = null;
  let boardView = { period: "week", pure: true, difficulty: "" }; // after a SHOP visit the count stays at 0 and never auto-gives-up
  let contFrom = "ground";
  let runBoosted = false;
  let runUsedGun = false; // v8 STEEL ALONE: any player gun shot this run (the 1940 flight is ignored)
  let blades = { chrono: 0, infinite: 0, armed: "" }; // v8 legendary blades (earned timestamps), rides in roh.save + cloud save
  let bladeDrawT = 0;
  const toastQ = []; // v8: achievement / blade toasts from the same win queue up
  let runRecorded = false;
  let shopFrom = "";
  let shopTab = "credits";
  // --- v7: volume sliders, rating prompt, Founder pack, daily missions (js/missions.js), cloud save ---
  let musicVol = 0.8;
  let sfxVol = 1;
  let reviewAsked = false;
  let starterBought = false;
  let founder = false;

  function diffCfg() {
    return DIFF[difficulty] || DIFF.medium;
  }

  const ERA_LABEL = ROH.ERA_LABEL;
  const AQUA = ROH.AQUA;
  const AQUA_STEPS = ROH.AQUA_STEPS;
  const GATE_X = ROH.GATE_X;
  const HALL = ROH.HALL;
  const CART_X = ROH.CART_X;
  const COURT = ROH.COURT;
  const NEST_X = ROH.NEST_X;
  const JEEP_X = ROH.JEEP_X;
  const TANK_X = ROH.TANK_X;
  const NEST_RUBBLE = ROH.NEST_RUBBLE;

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d", { alpha: false });

  const screens = {
    title: document.getElementById("title-screen"),
    how: document.getElementById("how-screen"),
    diff: document.getElementById("diff-screen"),
    eras: document.getElementById("era-screen"),
    pause: document.getElementById("pause-screen"),
    dead: document.getElementById("dead-screen"),
    win: document.getElementById("win-screen"),
    board: document.getElementById("board-screen"),
    load: document.getElementById("load-screen"),
    cont: document.getElementById("cont-screen"),
    shop: document.getElementById("shop-screen"),
    profile: document.getElementById("profile-screen"),
  };

  const SPR = {};
  const FILES = {
    "kael-idle": "assets/kael-idle.jpg",
    "kael-run": "assets/kael-run.jpg",
    "kael-attack": "assets/kael-attack.jpg",
    "kael-heavy": "assets/kael-heavy.jpg",
    "kael-jump": "assets/kael-jump.jpg",
    "kael-block": "assets/kael-block.jpg",
    "kael-hurt": "assets/kael-hurt.jpg",
    "kael-death": "assets/kael-death.jpg",
    infantry: "assets/infantry.jpg",
    slinger: "assets/slinger.jpg",
    elephant: "assets/elephant.jpg",
    boss: "assets/boss.jpg",
    hourglass: "assets/hourglass.jpg",
    plus: "assets/plus.jpg",
    flag: "assets/flag.jpg",
    door: "assets/door.jpg",
    ground: "assets/ground.jpg",
    "kael2-idle": "assets/kael2-idle.jpg",
    "kael2-run": "assets/kael2-run.jpg",
    "kael2-attack": "assets/kael2-attack.jpg",
    "kael2-heavy": "assets/kael2-heavy.jpg",
    "kael2-jump": "assets/kael2-jump.jpg",
    "kael2-block": "assets/kael2-block.jpg",
    "kael2-hurt": "assets/kael2-hurt.jpg",
    "kael2-death": "assets/kael2-death.jpg",
    legionary: "assets/legionary.jpg",
    archer: "assets/archer.jpg",
    horse: "assets/horse.jpg",
    centurion: "assets/centurion.jpg",
    road: "assets/road.jpg",
    brick: "assets/brick.jpg",
    "kael3-idle": "assets/kael3-idle.jpg",
    "kael3-run": "assets/kael3-run.jpg",
    "kael3-attack": "assets/kael3-attack.jpg",
    "kael3-heavy": "assets/kael3-heavy.jpg",
    "kael3-jump": "assets/kael3-jump.jpg",
    "kael3-block": "assets/kael3-block.jpg",
    "kael3-hurt": "assets/kael3-hurt.jpg",
    "kael3-death": "assets/kael3-death.jpg",
    manatarms: "assets/manatarms.jpg",
    crossbow: "assets/crossbow.jpg",
    knight: "assets/knight.jpg",
    baron: "assets/baron.jpg",
    horse3: "assets/horse3.jpg",
    gate: "assets/gate.jpg",
    mud: "assets/mud.jpg",
    palisade: "assets/palisade.jpg",
    keep: "assets/keep.jpg",
    "kael4-idle": "assets/kael4-idle.jpg",
    "kael4-run": "assets/kael4-run.jpg",
    "kael4-attack": "assets/kael4-attack.jpg",
    "kael4-heavy": "assets/kael4-heavy.jpg",
    "kael4-jump": "assets/kael4-jump.jpg",
    "kael4-block": "assets/kael4-block.jpg",
    "kael4-hurt": "assets/kael4-hurt.jpg",
    "kael4-death": "assets/kael4-death.jpg",
    lineinf: "assets/lineinf.jpg",
    lancer: "assets/lancer.jpg",
    powder: "assets/powder.jpg",
    cart: "assets/cart.jpg",
    cannon: "assets/cannon.jpg",
    snow: "assets/snow.jpg",
    "kael5-idle": "assets/kael5-idle.jpg",
    "kael5-run": "assets/kael5-run.jpg",
    "kael5-attack": "assets/kael5-attack.jpg",
    "kael5-heavy": "assets/kael5-heavy.jpg",
    "kael5-jump": "assets/kael5-jump.jpg",
    "kael5-block": "assets/kael5-block.jpg",
    "kael5-hurt": "assets/kael5-hurt.jpg",
    "kael5-death": "assets/kael5-death.jpg",
    rifleinf: "assets/rifleinf.jpg",
    duneinf: "assets/duneinf.jpg",
    raptor: "assets/raptor.jpg",
    hunter: "assets/hunter.jpg",
    rex: "assets/rex.jpg",
    mgnest: "assets/mgnest.jpg",
    armorcar: "assets/armorcar.jpg",
    jeep: "assets/jeep.jpg",
    huey: "assets/huey.jpg",
    colonel: "assets/colonel.jpg",
    cobble: "assets/cobble.jpg",
    staffcar: "assets/staffcar.jpg",
    "kael6-idle": "assets/kael6-idle.jpg",
    "kael6-run": "assets/kael6-run.jpg",
    "kael6-attack": "assets/kael6-attack.jpg",
    "kael6-heavy": "assets/kael6-heavy.jpg",
    "kael6-jump": "assets/kael6-jump.jpg",
    "kael6-block": "assets/kael6-block.jpg",
    "kael6-hurt": "assets/kael6-hurt.jpg",
    "kael6-death": "assets/kael6-death.jpg",
    nva: "assets/nva.jpg",
    vc: "assets/vc.jpg",
    cadre: "assets/cadre.jpg",
    "kael7-idle": "assets/kael7-idle.jpg",
    "kael7-run": "assets/kael7-run.jpg",
    "kael7-attack": "assets/kael7-attack.jpg",
    "kael7-heavy": "assets/kael7-heavy.jpg",
    "kael7-jump": "assets/kael7-jump.jpg",
    "kael7-block": "assets/kael7-block.jpg",
    "kael7-hurt": "assets/kael7-hurt.jpg",
    "kael7-death": "assets/kael7-death.jpg",
    modinf: "assets/modinf.jpg",
    ifv: "assets/ifv.jpg",
    tank: "assets/tank.jpg",
    wreck: "assets/wreck.jpg",
    fracture: "assets/fracture.jpg",
    concrete: "assets/concrete.jpg",
    bg1: "assets/bg1.jpg",
    bg2: "assets/bg2.jpg",
    bg3: "assets/bg3.jpg",
    bg4: "assets/bg4.jpg",
    bg5: "assets/bg5.jpg",
    bg6: "assets/bg6.jpg",
    bg7: "assets/bg7.jpg",
  };

  const keys = new Set();
  const pad = { left: false, right: false, jump: false, light: false, heavy: false, block: false, mount: false, roll: false };
  const tap = { jump: false, light: false, heavy: false, mount: false, roll: false };

  let mode = "title";
  let era = 1;
  let warpT = 0;
  let warpTo = 2;
  let skipCliffs = false;
  let cliffsCleared = true;
  let scene = "ground";
  let sceneBusy = false;
  const SWORD_PACK = [
    "kael-idle", "kael-run", "kael-attack", "kael-heavy", "kael-jump", "kael-block", "kael-hurt", "kael-death",
    "infantry", "slinger", "elephant", "boss", "bg1",
    "kael2-idle", "kael2-run", "kael2-attack", "kael2-heavy", "kael2-jump", "kael2-block", "kael2-hurt", "kael2-death",
    "legionary", "archer", "horse", "centurion", "road", "brick", "bg2",
    "kael3-idle", "kael3-run", "kael3-attack", "kael3-heavy", "kael3-jump", "kael3-block", "kael3-hurt", "kael3-death",
    "manatarms", "crossbow", "knight", "baron", "horse3", "gate", "mud", "palisade", "keep", "bg3",
  ];
  let horse = null;
  let bailT = 0;
  let jurassic = false;
  let ledges = [];
  let villaX = 0;
  let gateCleared = false;
  let rain = [];
  let muds = [];
  let dusts = [];
  let motes = [];
  let cannons = [];
  let snows = [];
  let searchlights = [];
  let nestCleared = false;
  let wrecks = [];
  let covers = [];
  let droneT = 0;
  let ending = false;
  let pits = [];
  let holeSign = null;
  let mines = [];
  let trees = [];
  let slopes = [];
  let stains = [];
  let hurtFlash = 0;
  let unlocked = 1;
  let maxLives = LIVES_FLOOR;
  let muted = false;
  let sfxBus = null; // v7: SFX volume sits between every sound effect and master
  let lifeDamaged = false;
  let gp = { left: false, right: false, jump: false, light: false, heavy: false, block: false, jumpHeld: false, lightHeld: false, heavyHeld: false, rollHeld: false };
  let camX = 0;
  let camY = 0;
  let camLook = 0;
  let camFocus = GROUND;
  let lastDrawCamX = 0;
  let lastDrawCamY = 0;
  let shake = 0;
  let shakeDecay = 0.82;
  let hitstop = 0;
  let time = 0;
  let introT = 0;
  const INTRO_LEN = 480;
  const INTRO_CRAWL = [
    "The Tether of Time has been altered by the Axis of Evil kidnapping the Legends of History!",
    "You must go back and defeat their armies to restore humanity today!",
    "Good luck young warrior! You're going to need it...",
  ];
  let perfLow = false;
  let vignetteCache = null;
  let perfHits = 0;
  let windOn = false;
  let banner = { text: "", t: 0 };
  let rpgDebugOn = false;
  let checkpoint = 80;
  let doorOpen = false;
  let elephantCleared = false;
  let bossCleared = false;
  let lock = null;
  let spawned = 0;
  // GT-25 v9 state (reset in clearWorld)
  let eraFrames = 0;
  let eraHit = false;
  let gates = [];
  let gatePrevX = null;
  let tally = null;
  let rearDone = false;
  let dynSpawns = 0;
  let dynKilled = 0;

  const player = {};
  const progress = new ROH.PlayerProgress();
  const inventory = new ROH.Inventory(progress);
  window.playerProgress = progress;
  window.inventory = inventory;
  progress.onLevelUp = function (lv) {
    announce("LEVEL UP!  LEVEL " + lv, 120);
    banner.kind = "level";
    floatText(player.x, player.y - 58, "LEVEL UP!", "#ffe27a");
    floatText(player.x, player.y - 44, "LEVEL " + lv, "#f3e2a0");
    if (ROH.maxHealthAt && ROH.attackAt && lv > 1) {
      const dHp = ROH.maxHealthAt(lv) - ROH.maxHealthAt(lv - 1);
      const dAtk = Math.round((ROH.attackAt(lv) - ROH.attackAt(lv - 1)) * 1000) / 10;
      floatText(player.x, player.y - 30, "+" + dHp + " HP  +" + dAtk + "% ATK  \u00b7  HEALED", "#d8f0a0");
    }
    sfx("checkpoint");
    player.hp = progress.currentHealth;
    refreshRpgDebug();
  };
  const enemies = [];
  const shots = [];
  const sparks = [];
  const sparkPool = [];
  const bits = [];
  const bitPool = [];
  const dustPool = [];
  const motePool = [];
  const stainPool = [];
  const floatPool = [];
  const rainPool = [];
  const snowPool = [];
  const mudPool = [];
  function seedPool(pool, n) {
    for (let i = 0; i < n; i++) pool.push({});
  }
  seedPool(sparkPool, 96);
  seedPool(bitPool, 110);
  seedPool(dustPool, 90);
  seedPool(motePool, 24);
  seedPool(stainPool, 36);
  seedPool(floatPool, 24);
  seedPool(rainPool, 90);
  seedPool(snowPool, 80);
  seedPool(mudPool, 24);
  function takePool(pool) {
    return pool.length ? pool.pop() : null;
  }
  function recycleDead(list, pool) {
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].life > 0) continue;
      pool.push(list[i]);
      list[i] = list[list.length - 1];
      list.pop();
    }
  }
  function drainToPool(list, pool) {
    while (list.length) pool.push(list.pop());
  }
  const HIT_PAUSE_FRAMES = 5; // v8: light hits land (~85 ms)
  const HIT_OVERHEAD_FRAMES = 7;
  const HIT_HEAVY_MS = 70;
  const HIT_MEGA_MS = 90;
  const PARRY_MS = 80;
  const COMBO_BUF_MS = 150;
  const AIM_LATE_MS = 150;
  const SQUASH_MS = 120;
  const FEEL = { shakeX: 0, shakeY: 0, decay: 0.82 };
  const hairChain = [];
  const beardChain = [];
  const floats = [];
  const pickups = [];
  const flags = [];
  const spawns = [];
  let door = { x: 5080, y: GROUND, taken: false };

  let actx = null;
  let master = null;
  let windNode = null;

  let layoutSoon = false;
  function queueLayout() {
    if (layoutSoon) return;
    layoutSoon = true;
    queueMicrotask(() => {
      layoutSoon = false;
      layoutStage();
    });
  }
  function show(el) { if (!el) return; el.classList.add("active"); queueLayout(); }
  function hide(el) { if (!el) return; el.classList.remove("active"); queueLayout(); }
  function menuLocksUpright() {
    // v7: a run played sideways on an upright phone (after PLAY ANYWAY) stays sideways when paused,
    // on the continue count and in a shop opened mid-run, instead of flipping upright and back.
    if (inRunSideways()) return false;
    return [
      screens.title, screens.how, screens.diff, screens.eras, screens.pause,
      screens.dead, screens.win, screens.board, screens.load, screens.cont,
      screens.shop, screens.profile,
    ].some((el) => el && el.classList.contains("active"));
  }
  function inRunSideways() {
    try {
      if (!rotSkip.landscape) return false;
    } catch (err) {
      return false; // guard not set up yet
    }
    if (mode !== "pause" && mode !== "continue") return false;
    const others = [screens.title, screens.how, screens.diff, screens.eras, screens.dead, screens.win, screens.board, screens.load, screens.profile];
    return !others.some((el) => el && el.classList.contains("active"));
  }
  function hideAllPlay() {
    hide(screens.pause);
    hide(screens.dead);
    hide(screens.win);
    hide(screens.how);
    if (screens.diff) hide(screens.diff);
    if (screens.eras) hide(screens.eras);
    if (screens.board) hide(screens.board);
    if (screens.cont) hide(screens.cont);
    if (screens.shop) hide(screens.shop);
    if (screens.profile) hide(screens.profile);
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("sprite " + src));
      img.src = src;
    });
  }

  function keyGreen(img, isTile) {
    const w = img.width;
    const h = img.height;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const x = c.getContext("2d", { willReadFrequently: !isTile });
    x.drawImage(img, 0, 0);
    if (isTile) return { canvas: c, w, h };
    const data = x.getImageData(0, 0, w, h);
    const p = data.data;
    let minx = w, miny = h, maxx = 0, maxy = 0;
    for (let i = 0; i < p.length; i += 4) {
      const r = p[i], g = p[i + 1], b = p[i + 2];
      if (g > 92 && g > r + 28 && g > b + 28 && r < 190 && b < 190) {
        p[i + 3] = 0;
        continue;
      }
      if (g > r + 10 && g > b + 10) p[i + 1] = Math.max(r, b) + 4;
      const px = (i / 4) % w;
      const py = (i / 4 / w) | 0;
      if (px < minx) minx = px;
      if (py < miny) miny = py;
      if (px > maxx) maxx = px;
      if (py > maxy) maxy = py;
    }
    x.putImageData(data, 0, 0);
    if (maxx <= minx) return { canvas: c, w, h, anchor: 0.5 };
    const pad = 2;
    minx = Math.max(0, minx - pad);
    miny = Math.max(0, miny - pad);
    maxx = Math.min(w - 1, maxx + pad);
    maxy = Math.min(h - 1, maxy + pad);
    const cw = maxx - minx + 1;
    const ch = maxy - miny + 1;
    const out = document.createElement("canvas");
    out.width = cw;
    out.height = ch;
    const ox = out.getContext("2d", { willReadFrequently: true });
    ox.drawImage(c, minx, miny, cw, ch, 0, 0, cw, ch);
    const id = ox.getImageData(0, 0, cw, ch).data;
    const y0 = Math.floor(ch * 0.78);
    let sx = 0, n = 0;
    for (let y = y0; y < ch; y++) {
      for (let px = 0; px < cw; px++) {
        if (id[(y * cw + px) * 4 + 3] > 18) { sx += px; n++; }
      }
    }
    return { canvas: out, w: cw, h: ch, anchor: n ? sx / n / cw : 0.5 };
  }

  function downscale(spr, maxH) {
    if (!spr || spr.h <= maxH) return spr;
    const scale = maxH / spr.h;
    const w = Math.max(1, Math.round(spr.w * scale));
    const h = maxH;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const x = c.getContext("2d", { willReadFrequently: true });
    x.imageSmoothingEnabled = true;
    x.drawImage(spr.canvas, 0, 0, w, h);
    return { canvas: c, w, h, anchor: spr.anchor };
  }

  function outlineSprite(spr, rgb) {
    const w = spr.w, h = spr.h;
    const src = spr.canvas.getContext("2d").getImageData(0, 0, w, h);
    const s = src.data;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const x = c.getContext("2d");
    const dst = x.createImageData(w, h);
    const d = dst.data;
    const [or, og, ob] = rgb || [12, 4, 10];
    const opaque = (i) => s[i + 3] > 18;
    for (let y = 0; y < h; y++) {
      for (let px = 0; px < w; px++) {
        const i = (y * w + px) * 4;
        if (opaque(i)) {
          d[i] = s[i]; d[i + 1] = s[i + 1]; d[i + 2] = s[i + 2]; d[i + 3] = s[i + 3];
          continue;
        }
        let edge = false;
        for (let oy = -1; oy <= 1 && !edge; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const nx = px + ox, ny = y + oy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            if (opaque((ny * w + nx) * 4)) { edge = true; break; }
          }
        }
        if (edge) {
          d[i] = or; d[i + 1] = og; d[i + 2] = ob; d[i + 3] = 230;
        }
      }
    }
    x.putImageData(dst, 0, 0);
    return { canvas: c, w, h, anchor: spr.anchor };
  }

  function boostKaelScarf(spr) {
    const w = spr.w, h = spr.h;
    const x = spr.canvas.getContext("2d");
    const img = x.getImageData(0, 0, w, h);
    const p = img.data;
    for (let i = 0; i < p.length; i += 4) {
      if (p[i + 3] < 18) continue;
      const r = p[i], g = p[i + 1], b = p[i + 2];
      if (r > 145 && g < 82 && b < 88 && r > g + 75 && r > b + 65) {
        const lift = (r - 145) / 110;
        p[i] = 255;
        p[i + 1] = Math.max(22, Math.min(64, 30 + lift * 32));
        p[i + 2] = Math.max(52, Math.min(92, 62 + lift * 24));
      }
    }
    x.putImageData(img, 0, 0);
    return spr;
  }

  function saturateSprite(spr, amount) {
    amount = amount || 1.5;
    const w = spr.w, h = spr.h;
    const x = spr.canvas.getContext("2d");
    const img = x.getImageData(0, 0, w, h);
    const p = img.data;
    for (let i = 0; i < p.length; i += 4) {
      if (p[i + 3] < 18) continue;
      const r = p[i], g = p[i + 1], b = p[i + 2];
      const l = r * 0.299 + g * 0.587 + b * 0.114;
      p[i] = clamp(l + (r - l) * amount, 0, 255);
      p[i + 1] = clamp(l + (g - l) * amount, 0, 255);
      p[i + 2] = clamp(l + (b - l) * amount, 0, 255);
      p[i] = clamp(p[i] * 1.06, 0, 255);
      p[i + 1] = clamp(p[i + 1] * 1.04, 0, 255);
      p[i + 2] = clamp(p[i + 2] * 1.05, 0, 255);
    }
    x.putImageData(img, 0, 0);
    return spr;
  }

  function makeCrackStamp() {
    const c = document.createElement("canvas");
    c.width = 48;
    c.height = 64;
    const x = c.getContext("2d");
    x.strokeStyle = "rgba(230, 195, 92, 0.85)";
    x.lineWidth = 1;
    x.beginPath();
    x.moveTo(22, 4);
    x.lineTo(18, 18);
    x.lineTo(26, 30);
    x.lineTo(16, 44);
    x.lineTo(24, 60);
    x.moveTo(22, 20);
    x.lineTo(32, 28);
    x.moveTo(18, 36);
    x.lineTo(10, 48);
    x.stroke();
    return c;
  }

  function cookSprite(name, img) {
    const isBg = name.indexOf("bg") === 0;
    const isTile = isBg || name === "ground" || name === "road" || name === "brick" || name === "mud" || name === "palisade" || name === "keep" || name === "snow" || name === "cobble" || name === "concrete";
    let spr = keyGreen(img, isTile);
    if (isBg) {
      const c = document.createElement("canvas");
      c.width = 640;
      c.height = 360;
      const gx = c.getContext("2d");
      gx.imageSmoothingEnabled = true;
      gx.drawImage(spr.canvas, 0, 0, 640, 360);
      spr = { canvas: c, w: 640, h: 360 };
    } else if (name.indexOf("kael") === 0) {
      spr = outlineSprite(boostKaelScarf(spr), [10, 2, 8]);
      spr = downscale(spr, 128);
    } else if (name === "infantry" || name === "slinger" || name === "legionary" || name === "archer") {
      spr = saturateSprite(spr, 1.55);
      spr = outlineSprite(spr, [28, 24, 36]);
      spr = downscale(spr, 120);
    } else if (name === "manatarms" || name === "crossbow") {
      spr = saturateSprite(spr, 1.6);
      spr = outlineSprite(spr, [18, 16, 22]);
      spr = downscale(spr, 120);
    } else if (name === "knight") {
      spr = outlineSprite(spr, [12, 10, 16]);
      spr = downscale(spr, 140);
    } else if (name === "elephant") {
      spr = downscale(spr, 160);
    } else if (name === "boss" || name === "centurion" || name === "baron" || name === "powder" || name === "colonel" || name === "fracture") {
      spr = downscale(spr, 168);
    } else if (name === "modinf") {
      spr = saturateSprite(spr, 1.65);
      spr = outlineSprite(spr, [14, 12, 18]);
      spr = downscale(spr, 120);
    } else if (name === "ifv" || name === "tank" || name === "wreck") {
      spr = downscale(spr, name === "tank" ? 160 : 140);
    } else if (name === "rifleinf" || name === "nva" || name === "vc") {
      spr = saturateSprite(spr, 1.65);
      spr = outlineSprite(spr, [16, 14, 20]);
      spr = downscale(spr, 120);
    } else if (name === "cadre") {
      spr = downscale(spr, 168);
    } else if (name === "mgnest") {
      spr = downscale(spr, 140);
    } else if (name === "armorcar" || name === "staffcar") {
      spr = downscale(spr, 150);
    } else if (name === "jeep") {
      spr = outlineSprite(spr, [14, 12, 16]);
      spr = downscale(spr, 130);
    } else if (name === "huey") {
      spr = outlineSprite(spr, [16, 14, 18]);
      spr = downscale(spr, 168);
    } else if (name === "lineinf") {
      spr = saturateSprite(spr, 1.45);
      spr = outlineSprite(spr, [16, 14, 20]);
      spr = downscale(spr, 120);
    } else if (name === "lancer") {
      spr = outlineSprite(spr, [16, 14, 20]);
      spr = downscale(spr, 150);
    } else if (name === "horse" || name === "horse3" || name === "cart") {
      spr = outlineSprite(spr, [18, 14, 22]);
      spr = downscale(spr, name === "cart" ? 140 : 110);
    } else if (name === "cannon") {
      spr = downscale(spr, 90);
    } else if (name === "gate") {
      spr = downscale(spr, 180);
    } else if (name === "flag" || name === "door") {
      spr = downscale(spr, 140);
    } else if (name === "hourglass" || name === "plus") {
      spr = downscale(spr, 64);
    } else if (isTile) {
      spr = downscale(spr, 128);
    }
    return spr;
  }

  // Build-time baked sprites (scripts/bake-sprites.mjs writes assets/baked + js/baked.js).
  // They are the exact output of cookSprite, so the phone skips the green-key / outline / downscale
  // passes on 12+ MB of source art. Any miss falls back to the original JPG path below.
  function bakedInfo(name) {
    const B = window.ROH_BAKED;
    if (!B || !B.sprites || /[?&]nobake=1/.test(location.search)) return null;
    const b = B.sprites[name];
    return b && b.src === FILES[name] ? b : null;
  }

  async function loadBaked(name) {
    const b = bakedInfo(name);
    if (!b) return null;
    try {
      const img = await loadImage(window.ROH_BAKED.dir + b.file + "?v=" + (window.ROH_BAKED.v || 1));
      if (img.width !== b.w || img.height !== b.h) return null;
      const c = document.createElement("canvas");
      c.width = b.w;
      c.height = b.h;
      c.getContext("2d").drawImage(img, 0, 0);
      const spr = { canvas: c, w: b.w, h: b.h };
      if (b.anchor != null) spr.anchor = b.anchor;
      return spr;
    } catch (err) {
      return null;
    }
  }

  async function bakeDump(names) {
    const out = [];
    for (const name of names || Object.keys(FILES)) {
      const img = await loadImage(FILES[name]);
      const spr = cookSprite(name, img);
      const isBg = name.indexOf("bg") === 0;
      const isTile = isBg || ["ground", "road", "brick", "mud", "palisade", "keep", "snow", "cobble", "concrete"].indexOf(name) >= 0;
      const type = isTile ? "image/jpeg" : "image/png";
      out.push({
        name,
        src: FILES[name],
        w: spr.w,
        h: spr.h,
        anchor: spr.anchor != null ? spr.anchor : null,
        ext: isTile ? "jpg" : "png",
        data: spr.canvas.toDataURL(type, 0.92),
      });
    }
    return out;
  }

  async function loadNames(names) {
    const failed = [];
    await Promise.all(names.map(async (name) => {
      if (SPR[name] || !FILES[name]) return;
      try {
        const baked = await loadBaked(name);
        if (baked) {
          SPR[name] = baked;
          return;
        }
        const img = await loadImage(FILES[name]);
        SPR[name] = cookSprite(name, img);
      } catch (err) {
        failed.push(FILES[name]);
        console.error(err);
      }
    }));
    return failed;
  }

  // WEBLOAD-LAZY (Game Developer, Dec 2026): sprites load per era instead of all ~150 before the title.
  // Era packs follow FILES order (kaelN-* opens era N; bgN belongs to era N). Mounts and shared props
  // ride with every era because era clashes (tank in Rome, Huey over knights) can bring them anywhere.
  // After the title shows, the other eras stream in the background; entering an era (begin, warp)
  // waits for its pack behind the BINDING THE TETHER card if it has not arrived yet.
  const SHARED_SPR = ["hourglass", "plus", "flag", "door", "ground", "horse", "horse3", "cart", "tank", "jeep", "huey", "wreck", "elephant", "cannon", "staffcar", "armorcar", "ifv", "gate"];
  const SPR_ALIAS = { javelin: "infantry", pilum: "legionary", arbalist: "crossbow", voltigeur: "lineinf", sniper: "duneinf", marksman: "modinf" };
  const ERA_SPR = (() => {
    const packs = {};
    let cur = 1;
    for (const k of Object.keys(FILES)) {
      const m = /^kael(\d)-/.exec(k);
      if (m) cur = +m[1];
      const b = /^bg(\d)$/.exec(k);
      const e = b ? +b[1] : cur;
      (packs[e] = packs[e] || []).push(k);
    }
    return packs;
  })();
  const lazy = { pending: 0, streamed: false, streaming: null, requested: {} };
  function swordHeld(k) { return era >= 4 && mode !== "title" && SWORD_PACK.indexOf(k) >= 0; }
  function missingFor(n) {
    const out = [];
    for (const k of (ERA_SPR[n] || []).concat(SHARED_SPR)) if (FILES[k] && !SPR[k] && out.indexOf(k) < 0) out.push(k);
    return out;
  }
  function loadLazy(names) {
    lazy.pending++;
    return loadNames(names).then((f) => { lazy.pending--; return f; }, (err) => { lazy.pending--; throw err; });
  }
  function streamRest() {
    if (lazy.streaming) return lazy.streaming;
    lazy.streaming = (async () => {
      const order = [era || 1, 1, 2, 3, 4, 5, 6, 7];
      for (const n of order) {
        const need = missingFor(n).filter((k) => !swordHeld(k));
        if (need.length) await loadLazy(need);
        await new Promise((r) => setTimeout(r, 30));
      }
      lazy.streamed = true;
    })().catch((err) => console.warn("background sprites", err));
    return lazy.streaming;
  }
  function wantSprite(type) {
    const k = SPR_ALIAS[type] || type;
    if (FILES[k] && !SPR[k] && !lazy.requested[k] && !swordHeld(k)) { lazy.requested[k] = 1; loadLazy([k]).then(() => { delete lazy.requested[k]; }); }
  }
  function healEra() {
    if (lazy.pending || (time & 31) !== 0) return;
    const need = missingFor(era).filter((k) => !swordHeld(k));
    if (need.length) loadLazy(need);
  }

  async function loadAll() {
    const failed = await loadNames(ERA_SPR[1] || []);
    SPR.crackStamp = makeCrackStamp();
    if (!SPR["kael-idle"]) {
      throw new Error(failed.length ? "missing " + failed.join(", ") : "kael-idle missing");
    }
    if (failed.length) console.warn("sprites skipped", failed);
  }

  function unlockAudio() {
    if (actx && actx.state === "suspended") actx.resume().catch(() => {});
    if (window.ROHCliffs && window.ROHCliffs.unlockAudio) window.ROHCliffs.unlockAudio();
  }

  function haptic(ms) {
    if (!hapticsOn) return;
    if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
    try { navigator.vibrate(ms); } catch (err) { /* ignore */ }
  }

  function audioInit() {
    if (actx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    actx = new AC();
    master = actx.createGain();
    master.gain.value = muted ? 0 : 0.22;
    master.connect(actx.destination);
    sfxBus = actx.createGain();
    sfxBus.gain.value = sfxVol;
    sfxBus.connect(master);
    applyMute();
    if (ROH.musicStart) ROH.musicStart(actx, master, mode === "play" ? era : "intro");
    unlockAudio();
  }

  function tone(freq, dur, type, vol, slide) {
    if (!actx) return;
    const o = actx.createOscillator();
    const g = actx.createGain();
    o.type = type || "square";
    o.frequency.setValueAtTime(freq, actx.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, actx.currentTime + dur);
    g.gain.setValueAtTime(vol, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
    o.connect(g);
    g.connect(sfxBus || master);
    o.start();
    o.stop(actx.currentTime + dur + 0.02);
  }

  function noiseBurst(dur, vol, hp) {
    if (!actx) return;
    const n = actx.createBuffer(1, actx.sampleRate * dur, actx.sampleRate);
    const d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = actx.createBufferSource();
    src.buffer = n;
    const f = actx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = hp || 1800;
    f.Q.value = 0.7;
    const g = actx.createGain();
    g.gain.setValueAtTime(vol, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
    src.connect(f);
    f.connect(g);
    g.connect(sfxBus || master);
    src.start();
  }

  function sfx(kind) {
    if (!actx) return;
    if ((kind === "countdown" || kind === "countdownLow") && ROH.musicTick && ROH.musicTick(Math.max(1, Math.ceil(contT / 60)))) return;
    if (kind === "swing") {
      const specNow = currentSpec();
      const gun = isGunSpec(specNow) || (era >= 4 && (player.kind === "heavy" || player.kind === "mega"));
      if (gun && specNow && specNow.bazooka) {
        noiseBurst(0.22, 0.46, 280);
        tone(90, 0.2, "sawtooth", 0.08, 40);
      } else if (gun && specNow && specNow.shotgun) {
        noiseBurst(0.16, 0.5, 900);
        tone(140, 0.08, "square", 0.06, 60);
      } else if (gun) {
        noiseBurst(0.07, 0.32, 2600);
        tone(980, 0.04, "square", 0.04, 180);
      } else {
        noiseBurst(0.1, 0.26, 1100);
        tone(player.kind === "heavy" || player.kind === "mega" ? 220 : player.combo >= 3 ? 300 : 480, 0.08, "sawtooth", 0.05, 140);
      }
    } else if (kind === "hit") {
      noiseBurst(0.12, 0.38, 700);
      tone(140, 0.12, "sawtooth", 0.1, 48);
      tone(90, 0.16, "triangle", 0.05, 40);
    } else if (kind === "hurt") {
      tone(160, 0.16, "sawtooth", 0.07, 60);
      noiseBurst(0.12, 0.2, 400);
    } else if (kind === "pickup") {
      tone(660, 0.1, "square", 0.07);
      tone(990, 0.16, "square", 0.05);
    } else if (kind === "life") {
      tone(392, 0.12, "square", 0.07);
      tone(523, 0.14, "square", 0.07);
      tone(784, 0.22, "square", 0.06);
    } else if (kind === "jump") {
      tone(340, 0.08, "square", 0.04, 520);
    } else if (kind === "parry") {
      noiseBurst(0.08, 0.22, 1800);
      tone(880, 0.06, "square", 0.07);
      tone(1320, 0.1, "triangle", 0.05);
    } else if (kind === "aimGold") {
      tone(784, 0.05, "square", 0.032);
      tone(1175, 0.04, "triangle", 0.022);
    } else if (kind === "aimRed") {
      tone(392, 0.05, "square", 0.032);
      tone(294, 0.06, "triangle", 0.022);
    } else if (kind === "block") {
      noiseBurst(0.07, 0.16, 900);
      tone(240, 0.06, "triangle", 0.05);
    } else if (kind === "checkpoint") {
      tone(523, 0.12, "triangle", 0.06);
      tone(784, 0.2, "triangle", 0.05);
    } else if (kind === "death") {
      tone(220, 0.4, "sawtooth", 0.08, 40);
    } else if (kind === "win") {
      [392, 494, 587, 784].forEach((f, i) => setTimeout(() => tone(f, 0.28, "triangle", 0.07), i * 90));
    } else if (kind === "intro") {
      noiseBurst(1.1, 0.18, 280);
      tone(920, 0.45, "sawtooth", 0.05, 140);
      tone(480, 0.7, "sawtooth", 0.06, 90);
      tone(220, 1.1, "triangle", 0.05, 52);
    } else if (kind === "coin") {
      tone(1320, 0.05, "square", 0.045);
      setTimeout(() => tone(1760, 0.09, "square", 0.04), 45);
    } else if (kind === "countdown") {
      tone(440, 0.09, "square", 0.06);
    } else if (kind === "countdownLow") {
      tone(660, 0.12, "square", 0.07);
      tone(330, 0.12, "triangle", 0.04);
    } else if (kind === "vanish") {
      tone(1200, 0.4, "triangle", 0.05, 200);
      noiseBurst(0.3, 0.12, 3000);
    } else if (kind === "wpn_bow") {
      noiseBurst(0.06, 0.14, 2400);
      tone(220, 0.08, "triangle", 0.05, 120);
    } else if (kind === "wpn_pistol") {
      noiseBurst(0.06, 0.3, 2200);
      tone(760, 0.04, "square", 0.04, 200);
    } else if (kind === "wpn_musket") {
      noiseBurst(0.26, 0.5, 500);
      tone(110, 0.2, "sawtooth", 0.07, 50);
    } else if (kind === "wpn_ak47") {
      noiseBurst(0.05, 0.28, 1800);
      tone(520, 0.03, "square", 0.035, 160);
    } else if (kind === "wpn_flamer") {
      if (time % 4 === 0) noiseBurst(0.1, 0.12, 600);
    } else if (kind === "land") {
      tone(196, 0.28, "sawtooth", 0.06);
      tone(294, 0.32, "triangle", 0.05);
      noiseBurst(0.18, 0.14, 500);
    }
  }

  function brassSting() {
    if (!actx) return;
    const notes = [196, 247, 311, 392, 494];
    notes.forEach((f, i) => {
      setTimeout(() => {
        tone(f, 0.7, "sawtooth", 0.07);
        tone(f * 2, 0.35, "square", 0.025);
      }, i * 70);
    });
  }

  function startWind() {
    if (!actx || windNode) return;
    const dur = 2;
    const buf = actx.createBuffer(1, actx.sampleRate * dur, actx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      last = last * 0.97 + (Math.random() * 2 - 1) * 0.03;
      d[i] = last;
    }
    const src = actx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const f = actx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 420;
    f.Q.value = 0.55;
    const g = actx.createGain();
    g.gain.value = 0.045;
    src.connect(f);
    f.connect(g);
    g.connect(sfxBus || master);
    src.start();
    windNode = src;
    windOn = true;
  }

  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function aabb(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  function lightMoves() { const L = legendNow(); return L ? ROH.BLADES[L].light : ROH.lightMoves(bladeEra()); }
  function heavyMove() { const L = legendNow(); return L ? ROH.BLADES[L].heavy : ROH.heavyMove(bladeEra()); }
  function megaMove() { const L = legendNow(); return L ? ROH.BLADES[L].special : ROH.megaMove(bladeEra()); }
  // ---------- v8 blades (GT-17) ----------
  function loadBlades(b) {
    const o = { chrono: 0, infinite: 0, armed: "" };
    if (b && typeof b === "object") {
      const c = Number(b.chrono), n = Number(b.infinite);
      if (Number.isFinite(c) && c > 0) o.chrono = c;
      if (Number.isFinite(n) && n > 0) o.infinite = n;
      if (o.infinite && !o.chrono) o.chrono = o.infinite;
      if (b.armed === "basic" || (b.armed === "chrono" && o.chrono) || (b.armed === "infinite" && o.infinite)) o.armed = b.armed;
    }
    return o;
  }
  function bladeOwned(id) { return id === "basic" || (id === "chrono" && blades.chrono > 0) || (id === "infinite" && blades.infinite > 0); }
  function bladeArmed() { return blades.armed && bladeOwned(blades.armed) ? blades.armed : ""; }
  // Eras IV-VII on foot with a blade drawn: LIGHT / HEAVY / MEGA use the sword, guns stay holstered.
  function bladeStance() {
    return era >= 4 && !!bladeArmed() && !isMounted() && !isMounting() && scene !== "flight" && mode !== "cliffs";
  }
  function meleeNow() { return !isMounted() && (era <= 3 || bladeStance()); }
  function legendNow() { const b = bladeArmed(); return (b === "chrono" || b === "infinite") && meleeNow() ? b : ""; }
  function bladeEra() { return bladeStance() ? 3 : moveEra(); }
  function meleeEra() { return bladeStance() ? 3 : era; }
  function bestBlade() { return blades.infinite ? "infinite" : blades.chrono ? "chrono" : "basic"; }
  function equipBlade(id, quiet) {
    const was = bladeArmed();
    blades.armed = id && bladeOwned(id) ? id : "";
    if (blades.armed && blades.armed !== was) bladeDrawT = 20;
    persistSave();
    if (!quiet && mode === "play") floatText(player.x, player.y - 60, blades.armed ? ROH.BLADES[blades.armed].name + " DRAWN" : "BLADE SHEATHED", blades.armed ? "#ffe27a" : "#e6c35c");
    return blades.armed;
  }
  function toggleBlade() { return equipBlade(bladeArmed() ? "" : bestBlade()); }
  function markGunShot() { if (scene !== "flight" && mode !== "cliffs") runUsedGun = true; }
  function awardBlade(id) {
    if (blades[id] > 0) return false;
    blades[id] = Date.now();
    persistSave({ flush: true });
    showToast("LEGENDARY BLADE", ROH.BLADES[id].name);
    return true;
  }

  function loadUnlock() {
    const n = parseInt(localStorage.getItem("roh.unlocked") || "1", 10);
    return n >= 1 && n <= 7 ? n : 1;
  }
  function loadSave() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(SAVE_KEY) || "{}") || {}; } catch (err) { s = {}; }
    const legacy = loadUnlock();
    unlocked = clamp(s.unlocked != null ? s.unlocked : legacy, 1, 7);
    muted = !!s.muted;
    insaneUnlocked = !!s.insaneUnlocked;
    keysOn = s.keysOn !== false;
    hapticsOn = s.haptics !== false;
    difficulty = DIFF[s.difficulty] ? s.difficulty : "medium";
    if (difficulty === "insane" && !insaneUnlocked) difficulty = "hard";
    progress.load(s.progress);
    inventory.load(s.inventory);
    credits = Math.max(0, parseInt(s.credits, 10) || 0);
    playerName = typeof s.name === "string" ? (cleanBoardName(s.name) || "") : "";
    if (!s.name) playerName = "";
    stats = loadStats(s.stats);
    blades = loadBlades(s.blades);
    achievements = {};
    if (s.ach && typeof s.ach === "object") for (const k of Object.keys(s.ach)) { const n = Number(s.ach[k]); if (Number.isFinite(n) && n > 0) achievements[k] = n; }
    ownedAmmo = loadAmmo(s.ammo);
    activeWeapon = typeof s.weapon === "string" && ownedAmmo[s.weapon] > 0 ? s.weapon : nextStockedWeapon();
    dailyClaimGmt = typeof s.dailyClaimGmt === "string" ? s.dailyClaimGmt.slice(0, 10) : "";
    musicVol = volNum(s.musicVol, 0.8);
    sfxVol = volNum(s.sfxVol, 1);
    reviewAsked = !!s.reviewAsked;
    starterBought = !!s.starterBought;
    founder = !!s.founder;
    if (ROH.MISSIONS) ROH.MISSIONS.load(s);
    tipsSeen = s.tips && typeof s.tips === "object" ? Object.assign({}, s.tips) : {};
    ensurePlayerId(s.playerId);
    medals = {};
    if (s.medals && typeof s.medals === "object") {
      for (let i = 1; i <= 7; i++) {
        const m = parseInt(s.medals[i], 10) || 0;
        if (m > 0) medals[i] = m & 15;
      }
    }
    const d = diffCfg();
    maxLives = d.cap;
    const lv = s.lives != null ? s.lives : d.lives;
    return clamp(lv, 1, maxLives);
  }
  function volNum(v, dflt) {
    const n = Number(v);
    return v != null && Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : dflt;
  }
  function persistSave(opts) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        unlocked,
        maxLives,
        lives: player.lives > 0 ? clamp(player.lives, 1, maxLives) : maxLives,
        muted,
        difficulty,
        insaneUnlocked,
        keysOn,
        haptics: hapticsOn,
        credits: Math.max(0, credits | 0),
        name: playerName || "",
        stats,
        ach: achievements,
        blades: { chrono: blades.chrono || 0, infinite: blades.infinite || 0, armed: blades.armed || "" },
        ammo: ownedAmmo,
        weapon: activeWeapon || "",
        dailyClaimGmt: dailyClaimGmt || "",
        tips: tipsSeen,
        medals,
        progress: progress.toJSON(),
        inventory: inventory.toJSON(),
        musicVol,
        sfxVol,
        reviewAsked,
        starterBought,
        founder,
        playerId: ensurePlayerId(),
        missions: ROH.MISSIONS ? ROH.MISSIONS.toJSON().missions : undefined,
        streak: ROH.MISSIONS ? ROH.MISSIONS.toJSON().streak : undefined,
      }));
      localStorage.setItem("roh.unlocked", String(unlocked));
    } catch (err) { /* ignore quota */ }
    queueTether(opts && opts.flush);
    if (ROH.cloud) ROH.cloud.dirty();
  }

  function gmtDay() {
    return new Date().toISOString().slice(0, 10);
  }

  function refreshCredits() {
    const el = document.getElementById("credit-count");
    if (el) el.textContent = "CREDITS\n" + (credits | 0);
    const sc = document.getElementById("shop-credits");
    if (sc) sc.textContent = String(credits | 0);
    if (mode === "continue") refreshCont();
  }

  function dailyBox() {
    return document.getElementById("daily-toast");
  }

  function dailyBoxOpen() {
    const el = dailyBox();
    return !!(el && !el.hidden && el.classList.contains("show"));
  }

  function hideDailyToast() {
    const el = dailyBox();
    if (!el) return;
    el.classList.remove("show");
    el.hidden = true;
  }

  function titleFront() {
    if (mode !== "title") return false;
    if (!screens.title || !screens.title.classList.contains("active")) return false;
    if (screens.load && screens.load.classList.contains("active")) return false;
    if (screens.how && screens.how.classList.contains("active")) return false;
    if (screens.diff && screens.diff.classList.contains("active")) return false;
    if (screens.eras && screens.eras.classList.contains("active")) return false;
    if (screens.board && screens.board.classList.contains("active")) return false;
    if (screens.shop && screens.shop.classList.contains("active")) return false;
    if (screens.profile && screens.profile.classList.contains("active")) return false;
    if (nameGateOpen()) return false;
    return true;
  }

  function maybeClaimDaily() {
    if (!titleFront()) return false;
    // v9: the update notice comes first; the daily box follows when the player taps LATER.
    if (ROH.updates && typeof ROH.updates.isOpen === "function" && ROH.updates.isOpen()) return false;
    const day = gmtDay();
    if (dailyClaimGmt === day) {
      hideDailyToast();
      return false;
    }
    const el = dailyBox();
    if (!el) return false;
    paintDailyBox();
    el.hidden = false;
    el.classList.add("show");
    return true;
  }
  // v7: the daily box also shows the login streak bonus and today's three missions.
  function paintDailyBox() {
    const M = ROH.MISSIONS;
    const amt = document.querySelector("#daily-toast .daily-amt");
    const st = document.getElementById("daily-streak");
    const list = document.getElementById("daily-missions");
    const p = M ? M.streakPreview(gmtDay()) : { n: 1, bonus: 0 };
    if (amt) amt.textContent = "+" + (DAILY_CREDITS + p.bonus) + " CREDITS";
    if (st) st.textContent = p.n > 1 ? "DAY " + p.n + " IN A ROW · +" + p.bonus + " STREAK BONUS" : "COME BACK TOMORROW TO START A STREAK";
    if (list && M) fillMissionList(list);
  }
  function fillMissionList(list) {
    const M = ROH.MISSIONS;
    if (!list || !M) return;
    list.innerHTML = "";
    for (const m of M.today()) {
      const li = document.createElement("li");
      li.className = m.done ? "done" : "";
      const t = document.createElement("span");
      t.textContent = (m.done ? "\u2713 " : "") + m.text;
      const r = document.createElement("b");
      r.textContent = m.done ? "DONE" : Math.min(m.n, m.goal) + "/" + m.goal + " · +" + m.reward;
      li.append(t, r);
      list.appendChild(li);
    }
  }
  function missionEv(ev, n) {
    const M = ROH.MISSIONS;
    if (!M) return null;
    const r = M.bump(ev, n);
    if (!r.done.length) return r;
    let pay = 0;
    for (const m of r.done) pay += m.reward;
    pay += r.bonus;
    credits = (credits | 0) + pay;
    stats.earned += pay;
    refreshCredits();
    const m = r.done[0];
    showToast(r.bonus ? "ALL MISSIONS DONE" : "MISSION DONE", m.text.toUpperCase() + " · +" + pay + " CR");
    sfx("pickup");
    persistSave();
    return r;
  }

  function collectDaily() {
    if (mode !== "title" || !dailyBoxOpen()) return false;
    const day = gmtDay();
    if (dailyClaimGmt !== day) {
      const bonus = ROH.MISSIONS ? ROH.MISSIONS.claimStreak(day) : 0;
      credits = (credits | 0) + DAILY_CREDITS + bonus;
      stats.earned += DAILY_CREDITS + bonus;
      dailyClaimGmt = day;
      persistSave();
      refreshCredits();
    }
    hideDailyToast();
    return true;
  }

  function flashShareCopied() {
    const btn = document.getElementById("btn-share");
    const label = btn && btn.querySelector("span");
    if (!label) return;
    label.textContent = "LINK COPIED";
    if (shareCopiedTimer) clearTimeout(shareCopiedTimer);
    shareCopiedTimer = setTimeout(() => {
      label.textContent = "SHARE";
      shareCopiedTimer = 0;
    }, 1600);
  }

  async function shareScore(btn) {
    const roman = ["", "I", "II", "III", "IV", "V", "VI", "VII"][era] || "I";
    const text = "I scored " + score + " in The Rip in History, Era " + roman + " on " + String(difficulty === "insane" ? "??????" : difficulty).toUpperCase() + ". Can you hold the line?";
    const label = btn;
    const flash = (t) => {
      if (!label) return;
      label.textContent = t;
      setTimeout(() => { label.textContent = "SHARE SCORE"; }, 1600);
    };
    if (navigator.share) {
      try {
        await navigator.share({ title: "The Rip in History", text, url: PLAY_STORE });
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text + " " + PLAY_STORE);
        flash("COPIED");
        return;
      }
    } catch (err) { /* fall through */ }
    flash("COPY FAILED");
  }

  async function sharePlayStore() {
    const payload = {
      title: "The Rip in History",
      text: "Ripple of History presents The Rip in History.",
      url: PLAY_STORE,
    };
    if (navigator.share) {
      try {
        await navigator.share(payload);
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(PLAY_STORE);
        flashShareCopied();
        return;
      }
    } catch (err) { /* fall through */ }
    if (window.ROHNative && typeof window.ROHNative.openUrl === "function") {
      window.ROHNative.openUrl(PLAY_STORE);
    } else {
      window.open(PLAY_STORE, "_blank", "noopener");
    }
  }

  let score = 0;
  let scoreSaved = false;
  let runStartedAt = 0;
  let tetherTimer = 0;

  function addScore(n, label, x, y) {
    if (!n) return;
    score += n;
    if (label) floatText(x != null ? x : player.x, y != null ? y : player.y - 48, "+" + n, "#ffe27a");
  }

  function isNativeApp() {
    if (window.ROHNative && typeof window.ROHNative.isNative === "function") {
      return window.ROHNative.isNative();
    }
    try {
      if (window.Capacitor && typeof window.Capacitor.isNativePlatform === "function") {
        return window.Capacitor.isNativePlatform();
      }
    } catch (err) { /* ignore */ }
    const proto = location.protocol;
    return proto === "capacitor:" || proto === "ionic:";
  }

  // window.__roh, the F3 RPG panel and other test hooks: local preview only.
  // Scripts on 127.0.0.1 / localhost / file: keep them; the store build and the website do not.
  function devTools() {
    return isLocalPreview() || window.ROH_DEV === true;
  }

  function isLocalPreview() {
    if (isNativeApp()) return false;
    const host = location.hostname;
    if (host === "localhost" || host === "127.0.0.1") return true;
    return location.protocol === "file:";
  }

  // GT-19 / C1: on a local preview, ?api=live or localStorage.rohApi="live" uses the
  // production API host (same as npm start on :4173). Tests on another port need this
  // so a request mock for rippleofhistory.com actually fires. Not honoured in the app
  // or on the live site (devTools() is off there).
  function wantLiveApi() {
    if (!devTools()) return false;
    try { if ((localStorage.getItem("rohApi") || "").toLowerCase() === "live") return true; } catch (err) {}
    try { return new URLSearchParams(location.search).get("api") === "live"; } catch (err) { return false; }
  }
  function liveApi(path) {
    if (isNativeApp()) return "https://www.rippleofhistory.com" + path;
    const host = location.hostname;
    const port = location.port;
    if (location.protocol === "file:") return "https://www.rippleofhistory.com" + path;
    if (wantLiveApi() || ((host === "localhost" || host === "127.0.0.1") && (port === "4173" || !port))) {
      return "https://www.rippleofhistory.com" + path;
    }
    return path;
  }
  function boardApi() { return liveApi("/api/leaderboard"); }
  function tetherApi() { return liveApi("/api/tether"); }

  function newDeviceId() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
      const n = Math.random() * 16 | 0;
      return (ch === "x" ? n : (n & 3 | 8)).toString(16);
    });
  }
  function deviceId() {
    try {
      let id = localStorage.getItem(TETHER_KEY) || "";
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return id;
      id = newDeviceId();
      localStorage.setItem(TETHER_KEY, id);
      return id;
    } catch (err) {
      return "";
    }
  }
  function validPlayerId(id) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(id || ""));
  }
  function ensurePlayerId(fromSave) {
    if (validPlayerId(fromSave)) playerId = String(fromSave).toLowerCase();
    else if (!validPlayerId(playerId)) {
      try {
        const stored = localStorage.getItem("roh.playerId") || "";
        if (validPlayerId(stored)) playerId = stored.toLowerCase();
      } catch (err) { /* ignore */ }
    }
    if (!validPlayerId(playerId)) playerId = newDeviceId();
    try { localStorage.setItem("roh.playerId", playerId); } catch (err) { /* ignore */ }
    if (ROH.promo && typeof ROH.promo.adopt === "function") ROH.promo.adopt(playerId);
    return playerId;
  }
  function queueTether(flush) {
    if (isLocalPreview()) return;
    if (flush) {
      if (tetherTimer) { clearTimeout(tetherTimer); tetherTimer = 0; }
      pushTether();
      return;
    }
    if (tetherTimer) clearTimeout(tetherTimer);
    tetherTimer = setTimeout(() => { tetherTimer = 0; pushTether(); }, 800);
  }
  function pushTether() {
    if (isLocalPreview()) return;
    const id = deviceId();
    if (!id) return;
    const livesNow = player.lives > 0 ? clamp(player.lives, 1, maxLives) : maxLives;
    fetch(tetherApi(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        device_id: id,
        unlocked,
        lives: livesNow,
        max_lives: maxLives,
        insane_unlocked: insaneUnlocked,
        difficulty,
      }),
    }).catch(() => {});
  }
  function pullTether() {
    if (isLocalPreview()) return Promise.resolve();
    const id = deviceId();
    if (!id) return Promise.resolve();
    return fetch(tetherApi() + "?device_id=" + encodeURIComponent(id), { cache: "no-store" }).then((res) => {
      if (!res.ok) throw new Error("tether");
      return res.json();
    }).then((data) => {
      const cloud = data && data.save;
      if (!cloud) return;
      const u = clamp(cloud.unlocked || 1, 1, 7);
      if (u > unlocked) {
        unlocked = u;
        maxLives = Math.max(maxLives, clamp(cloud.max_lives || maxLives, 1, MAX_LIVES));
        if (cloud.lives != null) player.lives = clamp(cloud.lives, 1, maxLives);
      } else if (u === unlocked && cloud.lives > player.lives) {
        player.lives = clamp(cloud.lives, 1, maxLives);
      }
      if (cloud.insane_unlocked) insaneUnlocked = true;
      persistSave();
      refreshEraSelect();
      refreshTitleEra();
      refreshDiff();
    }).catch(() => {});
  }

  function loadBoard() {
    try {
      const rows = JSON.parse(localStorage.getItem(BOARD_KEY) || "[]");
      return Array.isArray(rows) ? rows : [];
    } catch (err) {
      return [];
    }
  }

  function cacheBoard(rows) {
    try { localStorage.setItem(BOARD_KEY, JSON.stringify(rows.slice(0, 10))); } catch (err) { /* ignore */ }
  }

  function paintBoard(rows, hint) {
    const ol = document.getElementById("board-list");
    const hintEl = document.getElementById("board-hint");
    if (hintEl && hint) hintEl.textContent = hint;
    if (!ol) return;
    ol.innerHTML = "";
    if (!rows.length) {
      const li = document.createElement("li");
      li.className = "empty";
      li.textContent = hint && hint.indexOf("Fetching") === 0 ? "Fetching live scores…" : "No scores yet. Be the first.";
      ol.appendChild(li);
      return;
    }
    rows.slice(0, 10).forEach((row, i) => {
      const li = document.createElement("li");
      const rank = document.createElement("span");
      rank.textContent = String(i + 1);
      const who = document.createElement("span");
      who.textContent = row.name || "KAEL";
      if (rowBoosted(row)) {
        const mk = document.createElement("abbr");
        mk.className = "boost-mark";
        mk.title = "Boosted run: used a continue, a bought weapon or a bought mount";
        mk.textContent = " +";
        who.appendChild(mk);
      }
      const pts = document.createElement("span");
      pts.textContent = String(row.score || 0);
      li.append(rank, who, pts);
      ol.appendChild(li);
    });
  }

  // Leaderboard views: Weekly / Monthly / All-time, Pure (default, the prize board) or All, per difficulty.
  // The live server only knows the all-time mixed board today; anything else falls back to this
  // device's bests with a "coming soon" note instead of an error (store/leaderboard-server-change.md §9).
  function boardDiff() { return boardView.difficulty || (DIFF[difficulty] ? difficulty : "medium"); }
  function refreshBoardTabs() {
    const v = boardView;
    document.querySelectorAll("#board-screen [data-period]").forEach((b) => b.classList.toggle("on", b.dataset.period === v.period));
    document.querySelectorAll("#board-screen [data-pure]").forEach((b) => b.classList.toggle("on", (b.dataset.pure === "1") === !!v.pure));
    const sel = document.getElementById("board-diff");
    if (sel) {
      sel.value = boardDiff();
      const opt = sel.querySelector("option[value='insane']");
      if (opt) opt.hidden = !insaneUnlocked;
    }
    const B = ROH.BOARDS;
    const tag = document.getElementById("board-prize");
    if (tag && B) {
      const prizeView = v.pure && v.period !== "all";
      tag.hidden = !prizeView;
      tag.textContent = B.PRIZES_ENABLED ? "PRIZE BOARD · " + B.PRIZE_DIFFICULTY.toUpperCase() + " ONLY" : "PRIZES COMING SOON · " + B.PRIZE_DIFFICULTY.toUpperCase() + " ONLY";
    }
  }
  function boardTitle() {
    const p = { week: "This week", month: "This month", all: "All-time" }[boardView.period] || "All-time";
    return p + " · " + (boardView.pure ? "pure" : "all runs") + " · " + boardDiff();
  }
  function renderBoard(view) {
    if (view) boardView = Object.assign({}, boardView, view);
    refreshBoardTabs();
    const B = ROH.BOARDS;
    const f = { period: boardView.period, pure: boardView.pure, difficulty: boardDiff() };
    const mixedAllTime = f.period === "all" && !f.pure;
    const local = () => (B ? B.localTop(f, 10) : loadBoard());
    const seq = (renderBoard.seq = (renderBoard.seq || 0) + 1);
    paintBoard(mixedAllTime ? loadBoard() : local(), "Fetching live scores…");
    const url = boardApi() + (B ? (boardApi().indexOf("?") >= 0 ? "&" : "?") + B.query(f) : "");
    fetch(url, { cache: "no-store", headers: { "Cache-Control": "no-store" } }).then((res) => {
      if (!res.ok) throw new Error("board");
      return res.json();
    }).then((data) => {
      if (seq !== renderBoard.seq) return;
      const rows = Array.isArray(data && data.rows) ? data.rows : [];
      if (B && B.serverSupports(data, f)) {
        if (mixedAllTime) cacheBoard(rows);
        paintBoard(rows, boardTitle() + " · worldwide.");
      } else if (mixedAllTime) {
        cacheBoard(rows);
        paintBoard(rows, "Best ten runs worldwide · all difficulties.");
      } else {
        paintBoard(local(), boardTitle() + " on this device. Worldwide weekly, monthly and pure boards coming soon.");
      }
    }).catch(() => {
      if (seq !== renderBoard.seq) return;
      const rows = mixedAllTime ? loadBoard() : local();
      paintBoard(rows, mixedAllTime
        ? (rows.length ? "Live board unreachable — showing this device." : "Live board unreachable.")
        : boardTitle() + " on this device. Worldwide weekly, monthly and pure boards coming soon.");
    });
  }

  // Client-side leaderboard hygiene. The server must still validate (see store/leaderboard-server-change.md).
  const BOARD_BLOCK = ["FUCK", "SHIT", "CUNT", "NIGG", "FAGG", "WANK", "BITCH", "WHORE", "SLUT", "HITLER", "NAZI", "KKK", "RETARD", "PEDO", "COCK", "DICK", "PUSSY", "TWAT", "SIEGHEIL", "HEILH"];
  const GAME_VERSION = "0.2.0";
  const SEND_RUN_SUMMARY = false; // flip on once the server accepts the extra fields
  let runKills = 0;
  let runBosses = 0;
  function cleanBoardName(rawName) {
    const name = String(rawName || "KAEL").replace(/[^\w \-']/g, "").trim().slice(0, 16).toUpperCase() || "KAEL";
    const flat = name.replace(/0/g, "O").replace(/[1!|]/g, "I").replace(/3/g, "E").replace(/4/g, "A").replace(/5/g, "S").replace(/7/g, "T").replace(/[^A-Z]/g, "");
    for (const w of BOARD_BLOCK) if (flat.indexOf(w) >= 0) return null;
    return name;
  }
  function plausibleScore() {
    const ms = runStartedAt ? Math.max(0, Date.now() - runStartedAt) : 0;
    if (!Number.isFinite(score) || score !== Math.floor(score) || score <= 0) return false;
    if (score > 9999999) return false;
    // 1500 points a second averaged over the run is far above any real run (the 5x flight
    // multiplier included); the floor covers boss and era bonuses on short runs.
    return score <= 20000 + (ms / 1000) * 1500;
  }

  function submitScore(rawName) {
    if (scoreSaved || score <= 0) return Promise.resolve(false);
    const name = cleanBoardName(rawName);
    if (!name) {
      paintBoard(loadBoard(), "That name can't go on the board. Try another.");
      const hints = document.querySelectorAll(".score-form input");
      hints.forEach((el) => { el.value = ""; el.placeholder = "TRY ANOTHER NAME"; });
      return Promise.resolve(false);
    }
    if (!plausibleScore()) {
      scoreSaved = true;
      return Promise.resolve(false);
    }
    if (runBoosted) rememberBoosted(name, score);
    if (ROH.BOARDS) ROH.BOARDS.nameLatest(name, score);
    return fetch(boardApi(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        score,
        era,
        era_reached: era,
        difficulty,
        duration_ms: runStartedAt ? Math.max(0, Date.now() - runStartedAt) : null,
        ...(SEND_RUN_SUMMARY ? { version: GAME_VERSION, kills: runKills, bosses: runBosses, boosted: runBoosted, continues: contUsed, pure: runIsPure(), start_era: runStartEra, week: ROH.BOARDS && ROH.BOARDS.weekKey(), month: ROH.BOARDS && ROH.BOARDS.monthKey() } : {}),
      }),
    }).then((res) => {
      if (!res.ok) throw new Error("board");
      return res.json();
    }).then((data) => {
      const rows = Array.isArray(data.rows) ? data.rows : [];
      cacheBoard(rows);
      scoreSaved = true;
      boardView = { period: "all", pure: false, difficulty: "" };
      refreshBoardTabs();
      paintBoard(rows, "Best ten runs worldwide.");
      return true;
    }).catch(() => {
      const rows = loadBoard();
      rows.push({ name, score, era, at: Date.now(), boosted: runBoosted || undefined });
      rows.sort((a, b) => b.score - a.score);
      cacheBoard(rows);
      boardView = { period: "all", pure: false, difficulty: "" };
      refreshBoardTabs();
      paintBoard(rows, "Live save failed — kept on this device.");
      return false;
    });
  }

  function fillScoreScreens() {
    const d = document.getElementById("dead-score");
    const w = document.getElementById("win-score");
    if (d) d.textContent = String(score) + (runBoosted ? " +" : "");
    if (w) w.textContent = String(score) + (runBoosted ? " +" : "");
    for (const id of ["dead-boost", "win-boost"]) {
      const n = document.getElementById(id);
      if (n) n.hidden = !runBoosted;
    }
    prefillNames();
  }

  function viewportSize() {
    const vv = window.visualViewport;
    if (vv && vv.width && vv.height) return { w: vv.width, h: vv.height };
    return { w: window.innerWidth, h: window.innerHeight };
  }

  function layoutStage() {
    const stage = document.getElementById("stage");
    const { w, h } = viewportSize();
    const pad = Math.max(8, Math.round(Math.min(w, h) * 0.03));
    const availW = Math.max(160, w - pad * 2);
    const availH = Math.max(90, h - pad * 2);
    const portrait = h > w + 40;
    // The Battle of Britain flight is a 2:3 portrait canvas: on an upright screen it gets its own
    // upright layout instead of the rotated landscape stage.
    const flightUp = portrait && mode === "cliffs";
    const menuUp = menuLocksUpright();
    // GT-14: a tablet held upright (touch, short side 700+ CSS px) never gets TURN YOUR DEVICE, and
    // Android 16 ignores the app's landscape lock on large screens. Spinning the stage there drew the
    // game sideways in about half the screen, so tablets keep it upright: full-width game, controls below.
    const tabletUp = portrait && !flightUp && !menuUp && isTouchDevice() && Math.min(w, h) >= 700;
    // Title, shop, pause and the other menus stay upright. The 90° stage spin is
    // only for ground play after the player skips TURN YOUR DEVICE.
    const spin = portrait && !flightUp && !menuUp && !tabletUp;
    document.documentElement.classList.toggle("force-land", spin);
    if (stage) {
      stage.classList.toggle("flight-up", flightUp);
      stage.classList.toggle("tablet-up", tabletUp);
      // GT-14: thumb controls grow a little on big screens (1.0 on phones, up to 1.3 on 10-inch tablets).
      const tScale = isTouchDevice() ? Math.max(1, Math.min(1.3, Math.min(w, h) / 760)) : 1;
      stage.style.setProperty("--touch-scale", tScale.toFixed(3));
    }
    if (flightUp) {
      const fw = Math.min(availW, availH * 2 / 3);
      const fh = fw * 1.5;
      if (stage) {
        stage.style.width = fw.toFixed(2) + "px";
        stage.style.height = fh.toFixed(2) + "px";
        stage.style.setProperty("--game-h", fh.toFixed(2) + "px");
        stage.style.setProperty("--game-w", (fh * 16 / 9).toFixed(2) + "px");
        stage.style.setProperty("--hud-gutter", "0px");
        stage.classList.remove("wide-hud");
      }
      tryOrientationLock("portrait", portrait);
      return;
    }
    let boxW;
    let boxH;
    if (spin) {
      boxH = Math.min(availW, availH * 9 / 16);
      boxW = boxH * 16 / 9;
    } else {
      boxW = availW;
      boxH = availH;
    }
    let scale = Math.min(boxW / 480, boxH / 270);
    const intScale = Math.max(1, Math.floor(scale + 1e-6));
    if (intScale / scale >= 0.86) scale = intScale;
    const gameW = Math.round(480 * scale);
    const gameH = Math.round(270 * scale);
    const cssW = spin ? gameW : boxW;
    const cssH = spin ? gameH : boxH;
    const gutter = Math.max(0, (cssW - gameW) * 0.5);
    if (stage) {
      stage.style.width = cssW.toFixed(2) + "px";
      stage.style.height = cssH.toFixed(2) + "px";
      stage.style.setProperty("--game-w", gameW + "px");
      stage.style.setProperty("--game-h", gameH + "px");
      stage.style.setProperty("--hud-gutter", gutter.toFixed(1) + "px");
      stage.classList.toggle("wide-hud", !portrait && gutter >= 56);
    }
    if (screens.shop && screens.shop.classList.contains("active")) shopLayout();
    if (coach.on) coachSync();
    if (menuUp) {
      try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (err) { /* ignore */ }
    } else {
      tryOrientationLock(mode === "cliffs" ? "portrait" : "landscape", portrait);
    }
  }
  // Ask the browser / WebView to turn the screen for us where it is allowed (native app, or a
  // fullscreen web page). Usually refused elsewhere; the turn-your-device prompt covers that.
  function tryOrientationLock(want, portrait) {
    try {
      const wrong = (want === "portrait") !== portrait;
      if (screen.orientation && screen.orientation.lock && (isNativeApp() || document.fullscreenElement || wrong)) {
        screen.orientation.lock(want).catch(() => {});
      }
    } catch (err) { /* not allowed until fullscreen */ }
  }

  function saveUnlock(n) {
    if (n > unlocked) {
      unlocked = n;
      persistSave({ flush: true });
      refreshEraSelect();
      refreshTitleEra();
    }
  }
  function refreshTitleEra() {
    const el = document.querySelector("#title-screen .era-tag");
    if (el) el.textContent = ERA_LABEL[unlocked] || ERA_LABEL[1];
  }
  function refreshHapticsButton() {
    const btn = document.getElementById("btn-pause-haptics");
    if (!btn) return;
    btn.textContent = hapticsOn ? "HAPTICS ON" : "HAPTICS OFF";
    btn.classList.toggle("muted", !hapticsOn);
  }
  function toggleHaptics() {
    hapticsOn = !hapticsOn;
    persistSave();
    refreshHapticsButton();
  }
  function refreshMuteButtons() {
    const speaker = document.getElementById("btn-mute");
    if (speaker) {
      speaker.classList.toggle("muted", muted);
      speaker.setAttribute("aria-label", muted ? "Sound off" : "Sound on");
    }
    const pauseMute = document.getElementById("btn-pause-mute");
    if (pauseMute) {
      pauseMute.textContent = muted ? "SOUND OFF" : "SOUND ON";
      pauseMute.classList.toggle("muted", muted);
    }
    const playMute = document.getElementById("btn-play-mute");
    if (playMute) {
      playMute.textContent = muted ? "✕" : "♪";
      playMute.setAttribute("aria-label", muted ? "Unmute" : "Mute");
      playMute.classList.toggle("muted", muted);
    }
  }
  function applyMute() {
    if (master) master.gain.value = muted ? 0 : 0.22;
    if (sfxBus) sfxBus.gain.value = sfxVol;
    if (ROH.musicVolume) ROH.musicVolume(musicVol);
    if (ROH.musicMute) ROH.musicMute(muted);
    if (window.ROHCliffs) window.ROHCliffs.syncMute(muted, sfxVol);
    refreshMuteButtons();
    refreshVolumeSliders();
  }
  function refreshVolumeSliders() {
    for (const [id, v] of [["vol-music", musicVol], ["vol-sfx", sfxVol]]) {
      const inp = document.getElementById(id);
      const pct = Math.round(v * 100);
      if (inp && document.activeElement !== inp) inp.value = String(pct);
      const out = document.getElementById(id + "-val");
      if (out) out.textContent = pct + "%";
      if (inp) inp.style.setProperty("--fill", pct + "%");
    }
  }
  function setVolume(which, pct, save) {
    const v = volNum(Number(pct) / 100, which === "music" ? musicVol : sfxVol);
    if (which === "music") musicVol = v; else sfxVol = v;
    audioInit();
    // Moving a slider up while muted turns sound back on: that's what the player meant.
    if (muted && v > 0) muted = false;
    applyMute();
    if (which === "sfx" && save !== false) sfx("pickup");
    if (save !== false) persistSave();
    return v;
  }
  function toggleMute() {
    muted = !muted;
    audioInit();
    applyMute();
    persistSave();
  }
  function eraCap() {
    return isLocalPreview() ? 7 : unlocked;
  }
  function refreshEraSelect() {
    const cap = eraCap();
    const hint = document.getElementById("era-hint-text");
    if (hint) {
      hint.textContent = isLocalPreview()
        ? "Local preview — every era is open. The live game keeps them locked until you walk each rift door."
        : "Beaten eras stay bound. Locked eras wait on the rift door.";
    }
    for (let i = 1; i <= 7; i++) {
      const btn = document.getElementById("era-btn-" + i);
      if (!btn) continue;
      const open = i <= cap;
      btn.disabled = !open;
      btn.textContent = open ? ERA_LABEL[i] + (medals[i] ? "   " + medalStars(medals[i]) : "") : ERA_LABEL[i].replace(/·.*/, "·  LOCKED");
    }
    const legend = document.getElementById("era-legend");
    if (legend) legend.textContent = "\u2605 Cleared \u00b7 \u2605 Unhurt finish \u00b7 \u2605 No lives lost \u00b7 \u2605 Purge";

  }

  function resetPlayer(x) {
    player.x = x;
    player.y = GROUND;
    player.vx = 0;
    player.vy = 0;
    player.w = 20;
    player.h = 40;
    player.facing = 1;
    player.hp = progress.fill();
    player.onGround = true;
    player.blocking = false;
    player.anim = "idle";
    player.attacking = false;
    player.kind = null;
    player.combo = 0;
    player.phase = null;
    player.phaseT = 0;
    player.buffer = false;
    player.inputBuf = null;
    player.inputBufMs = 0;
    player.parryFlash = 0;
    player.heavyCd = 0;
    player.hurtT = 0;
    player.invuln = 80;
    player.deadT = 0;
    player.swingId = 0;
    player.runT = 0;
    player.trampling = -1;
    player.rollT = 0;
    player.rollMax = 22;
    player.rollDir = 1;
    player.rollCd = 0;
    player.blockT = 0;
    player.rolling = false;
    player.ducking = false;
    player.landT = 0;
    player.gait = 0;
    player.struckT = 0;
    player.coyoteMs = PHYS.coyoteMs;
    player.jumpBufMs = 0;
    player.jumpCut = false;
    player.jumpAge = 0;
    player.squashMs = 0;
    player.squashSx = 1;
    player.squashSy = 1;
    player.gunRecoilT = 0;
    resetHairBeard();
    lifeDamaged = false;
  }

  function clearWorld() {
    enemies.length = 0;
    shots.length = 0;
    drainToPool(sparks, sparkPool);
    drainToPool(bits, bitPool);
    drainToPool(floats, floatPool);
    drainToPool(stains, stainPool);
    pickups.length = 0;
    flags.length = 0;
    spawns.length = 0;
    ledges.length = 0;
    spawned = 0;
    eraFrames = 0;
    eraHit = false;
    gates = [];
    tally = null;
    rearDone = false;
    dynSpawns = 0;
    dynKilled = 0;
    doorOpen = false;
    door.taken = false;
    door.x = 5080;
    elephantCleared = false;
    bossCleared = false;
    lock = null;
    checkpoint = 80;
    shake = 0;
    shakeDecay = 0.82;
    FEEL.shakeX = 0;
    FEEL.shakeY = 0;
    FEEL.decay = 0.82;
    hitstop = 0;
    time = 0;
    introT = 0;
    horse = null;
    bailT = 0;
    villaX = 0;
    gateCleared = false;
    drainToPool(rain, rainPool);
    drainToPool(muds, mudPool);
    drainToPool(dusts, dustPool);
    drainToPool(motes, motePool);
    cannons.length = 0;
    drainToPool(snows, snowPool);
    searchlights.length = 0;
    nestCleared = false;
    wrecks.length = 0;
    covers.length = 0;
    droneT = 0;
    jurassic = false;
    ending = false;
    pits.length = 0;
    holeSign = null;
    mines.length = 0;
    trees.length = 0;
    slopes.length = 0;
    hurtFlash = 0;
  }

  function eraBag() {
    return {
      GROUND,
      flags,
      pickups,
      spawns,
      ledges,
      pits,
      mines,
      trees,
      slopes,
      cannons,
      searchlights,
      wrecks,
      covers,
      get horse() { return horse; },
      set horse(v) { horse = v; },
      get banner() { return banner; },
      set banner(v) { banner = v; },
      get villaX() { return villaX; },
      set villaX(v) { villaX = v; },
      get droneT() { return droneT; },
      set droneT(v) { droneT = v; },
    };
  }

  function holeSignCopy() {
    if (era === 5) return "ACHTUNG!";
    if (era === 2) return "CAVE FOSAM";
    if (era === 3) return "YE OLDE HOLE";
    if (era === 4) return "SAUTEZ!";
    if (era === 6) return "PUNJI!";
    if (era === 7) return "WET FLOOR";
    return "LOOK DOWN";
  }

  function plantHoleSign() {
    holeSign = null;
    if (!pits.length) return;
    let first = pits[0];
    for (let i = 1; i < pits.length; i++) {
      if (pits[i].x < first.x) first = pits[i];
    }
    holeSign = { x: first.x - 26, pitX: first.x, text: holeSignCopy() };
  }

  function resetLevel(opts) {
    opts = opts || {};
    const savedLives = clamp(player.lives > 0 ? player.lives : maxLives, 1, maxLives);
    era = opts.era || 1;
    rental = null;
    coins.length = 0;
    clearWorld();
    ROH.applyEra(era, eraBag());
    plantHoleSign();
    setupV9Era();
    if (era === 4) warmFlight();
    for (const c of cannons) {
      if (c.hp == null) c.hp = 36;
      c.dead = false;
      c.breakT = 0;
    }
    resetPlayer(80);
    if (horse) {
      if (horse.mountT == null) horse.mountT = 0;
      if (horse.wreckT == null) horse.wreckT = 0;
      if (horse.mounted) {
        horse.alive = true;
        horse.hp = horse.maxHp;
        horse.mountT = 0;
        horse.wreckT = 0;
        horse.x = player.x;
        horse.y = player.y;
        horse.facing = player.facing;
      }
    }
    player.lives = savedLives;
    player.invuln = 0;
    camLook = CAM.lookMin;
    camFocus = GROUND;
    camY = 0;
    camX = 0;
    lastDrawCamX = 0;
    lastDrawCamY = 0;
    lifeDamaged = false;
    eraLifeLost = false;
  }

  function announce(text, t) {
    banner = { text, t: t || 110, kind: null };
  }

  // One-line coaching the first time a mechanic matters. Waits if another tip is up.
  function showTip(id, text) {
    if (tipsSeen[id] || mode !== "play" || tip.t > 0) return false;
    tipsSeen[id] = 1;
    tip = { text, t: 240 };
    persistSave();
    return true;
  }

  function touchWords() {
    return playTouchOn || isTouchHud();
  }

  function medalStars(m) {
    m = m || 0;
    return (m & 1 ? "\u2605" : "\u2606") + (m & 2 ? "\u2605" : "\u2606") + (m & 4 ? "\u2605" : "\u2606") + (m & 8 ? "\u2605" : "\u2606");
  }

  function medalCount(m) {
    m = m || 0;
    return (m & 1 ? 1 : 0) + (m & 2 ? 1 : 0) + (m & 4 ? 1 : 0) + (m & 8 ? 1 : 0);
  }

  // ---- GT-25 v9: kill accounting, soft gates, Hard/Insane extras, rear ambush, era tally ----
  function counted(sp) {
    return !ROH.isSpecial(sp.type) && !sp.waived;
  }
  function eraKillStats() {
    let total = dynSpawns;
    let killed = dynKilled;
    for (const sp of spawns) {
      if (!counted(sp)) continue;
      total += 1;
      if (sp.killed) killed += 1;
    }
    return { total, killed, frac: total > 0 ? Math.min(1, killed / total) : 1 };
  }
  function hardExtras() {
    return difficulty === "hard" || difficulty === "insane";
  }
  function safeFloor(x) {
    return !holeAt(x) && !holeAt(x - 20) && !holeAt(x + 20);
  }
  function setupV9Era() {
    gates = (ROH.SOFT_GATES && ROH.SOFT_GATES[era] || []).map((x) => ({ x, state: "wait", wave: [], t: 0, lock: null }));
    gatePrevX = null;
    if (!hardExtras() || !ROH.foesAt) return;
    const every = difficulty === "insane" ? 1 : 2;
    const base = spawns.filter((sp) => !ROH.isSpecial(sp.type) && sp.type !== "knight" && sp.type !== "hunter");
    let n = 0;
    base.forEach((sp, k) => {
      if (k % every !== 0) return;
      const f = ROH.foesAt(era, sp.x + 56);
      const x = sp.x + 56;
      if (!safeFloor(x)) return;
      const ranged = sp.type === f.ranged || k % (every * 2) === 0;
      spawns.push({ x, type: ranged ? f.melee : f.ranged, i: 1000 + n, done: false, extra: true });
      n += 1;
    });
  }
  function dynEnemy(type, x, tag) {
    const e = makeEnemy(type, x);
    e.dyn = tag || true;
    enemies.push(e);
    // gate waves must die anyway, so only optional foes (spawn list, Hard extras, rear ambush) feed the kill fraction
    if (e.dyn !== "gate") dynSpawns += 1;
    return e;
  }
  function openGate(g, why) {
    g.state = "open";
    if (lock && lock === g.lock) lock = null;
    announce(why === "timeout" ? "THE LINE WAVERS" : "THE LINE IS BROKEN", 90);
    sfx("checkpoint");
  }
  function updateGates() {
    if (mode !== "play" || player.deadT > 0) return;
    const prevX = gatePrevX;
    gatePrevX = player.x;
    for (const g of gates) {
      if (g.state === "wait") {
        if (bossCleared || player.x < g.x - 40) continue;
        // Arms only when Kael walks across the trigger this frame; a teleport or a scene that starts past it skips it.
        const walkedIn = prevX != null && prevX < g.x - 40 && player.x - prevX <= 64;
        if (!walkedIn || lock) { g.state = "skipped"; continue; }
        g.state = "active";
        g.t = 0;
        g.lock = { left: Math.floor(g.x - 200), right: Math.floor(g.x + 260), soft: true };
        lock = g.lock;
        const size = GATE_WAVE[difficulty] || 4;
        for (let k = 0; k < size; k++) {
          const behind = k % 2 === 1;
          const x = behind ? g.lock.left + 28 + k * 6 : g.lock.right - 28 - k * 10;
          const f = ROH.foesAt(era, x);
          const e = dynEnemy(k % 3 === 2 ? f.ranged : (behind && hardExtras() ? f.ranged : f.melee), x, "gate");
          e.facing = behind ? 1 : -1;
          g.wave.push(e);
        }
        announce("HOLD THE LINE", 110);
        brassSting();
        continue;
      }
      if (g.state !== "active") continue;
      g.t += 1;
      if (lock !== g.lock) { g.state = "open"; continue; } // a boss or mini-boss took the lock over
      // No softlocks: an enemy that left the arena, fell, or was removed stops counting.
      g.wave = g.wave.filter((e) => e.hp > 0 && e.deadT === 0 && enemies.indexOf(e) >= 0 &&
        e.x > g.lock.left - 40 && e.x < g.lock.right + 40 && e.y < GROUND + 60);
      if (!g.wave.length) openGate(g, "clear");
      else if (g.t >= GATE_TIMEOUT) openGate(g, "timeout");
    }
  }
  function updateRearAmbush() {
    if (rearDone || !hardExtras() || mode !== "play" || player.deadT > 0) return;
    if (player.x < 2900 || lock || bossCleared) return;
    let x = Math.floor(camX - 24);
    for (let k = 0; k < 6 && !safeFloor(x); k++) x -= 30;
    if (!safeFloor(x) || x < 60) return;
    rearDone = true;
    const f = ROH.foesAt(era, x);
    const n = difficulty === "insane" ? 3 : 2;
    for (let k = 0; k < n; k++) {
      const e = dynEnemy(k === 1 ? f.melee : f.ranged, x - k * 26, "rear");
      e.facing = 1;
    }
    announce("FLANKED!", 80);
  }
  function buildTally(e) {
    const ks = eraKillStats();
    const secs = eraFrames / TICK_HZ;
    const speed = clamp((TALLY.slowS - secs) / (TALLY.slowS - TALLY.fastS), 0, 1);
    const clear = Math.round(TALLY.clear * ks.frac);
    const timeB = Math.round(TALLY.time * speed * ks.frac);
    const noHit = eraHit ? 0 : Math.round(TALLY.noHit * ks.frac);
    const mult = TALLY.mult[difficulty] || 1;
    const total = Math.round((clear + timeB + noHit) * mult);
    const purge = ks.total > 0 && ks.killed >= ks.total;
    tally = { t: 0, hit: eraHit, killed: ks.killed, of: ks.total, frac: ks.frac, secs, clear, timeB, noHit, mult, total, purge };
    addScore(total, null, e.x, e.y - e.h - 60);
    return tally;
  }
  function tallyBlocksDoor() {
    return !!(tally && tally.t < TALLY.doorWait);
  }

  function awardMedals(e) {
    const m = 1 | (!lifeDamaged ? 2 : 0) | (!eraLifeLost ? 4 : 0) | (tally && tally.purge ? 8 : 0);
    const before = medals[era] || 0;
    const after = before | m;
    if (after === before) return;
    medals[era] = after;
    persistSave();
    floatText(e.x, e.y - e.h - 50, "MEDALS  " + medalStars(after), "#ffe27a");
  }

  function bumpShake(n, dir) {
    if (n < shake) return;
    shake = n;
    const d = dir == null ? (player.facing || 1) : (dir < 0 ? -1 : 1);
    FEEL.shakeX = d * n * 0.55;
    FEEL.shakeY = -n * 0.22;
    FEEL.decay = n >= 18 ? 0.91 : n >= 12 ? 0.88 : 0.82;
    shakeDecay = FEEL.decay;
  }

  function microShake(dir, px) {
    const n = clamp(px == null ? 2 : px, 1, 3);
    const d = dir == null ? (player.facing || 1) : (dir < 0 ? -1 : 1);
    FEEL.shakeX = d * n;
    FEEL.shakeY = -n * 0.4;
    FEEL.decay = 0.76;
    shakeDecay = FEEL.decay;
    shake = Math.max(shake, n);
  }

  function hitFreeze(ms) {
    hitstop = Math.max(hitstop, Math.max(1, Math.round(ms / TICK_MS)));
  }

  function setSquash(sx, sy) {
    player.squashSx = sx;
    player.squashSy = sy;
    player.squashMs = SQUASH_MS;
  }

  function spawnDustPuff(x, y, n) {
    if (perfLow) return;
    const count = Math.min(n || 8, 12);
    for (let i = 0; i < count; i++) {
      if (dusts.length >= 70) return;
      const d = takePool(dustPool);
      if (!d) return;
      d.x = x + rand(-6, 6);
      d.y = y + rand(-1, 2);
      d.vx = rand(-1.6, 1.6);
      d.vy = rand(-2.4, -0.3);
      d.life = rand(8, 16);
      d.max = 16;
      d.s = rand(1, 2.2);
      d.col = dustColor();
      d.pixel = true;
      d.rooster = false;
      dusts.push(d);
    }
  }

  function hairRootsAt(wx, wy, facing) {
    const f = facing || 1;
    const roll = !!player.rolling;
    if (isMounted()) {
      const seat = riderSeat();
      const sx = wx + (seat.saddle || 0);
      const sy = wy - (seat.lift || 28);
      return {
        crownX: sx - f * 2,
        crownY: sy - visPx(16),
        chinX: sx + f * 1,
        chinY: sy - visPx(6),
      };
    }
    const sc = kaelVisScale();
    return {
      crownX: wx - f * 2.5,
      crownY: wy - (roll ? 16 : 36) * sc,
      chinX: wx + f * 1.4,
      chinY: wy - (roll ? 8 : 18) * sc,
    };
  }

  function hairWindX() {
    let w = Math.sin((time || 0) * 0.07) * 0.1;
    if (mode === "cliffs" || scene === "flight" || isHueyAir()) w += 1.4 + Math.sin((time || 0) * 0.16) * 0.5;
    else if (era === 5 || era === 6) w += 0.5 + Math.sin((time || 0) * 0.1) * 0.25;
    return w;
  }

  function resetHairBeard() {
    hairChain.length = 0;
    beardChain.length = 0;
    const r = hairRootsAt(player.x, player.y, player.facing || 1);
    const f = player.facing || 1;
    for (let i = 0; i < 3; i++) {
      const x = r.crownX - f * (5 + i * 5);
      const y = r.crownY + 3 + i * 4;
      hairChain.push({ x, y, px: x, py: y });
    }
    for (let i = 0; i < 2; i++) {
      const x = r.chinX - f * (1 + i * 3);
      const y = r.chinY + 3 + i * 3.5;
      beardChain.push({ x, y, px: x, py: y });
    }
  }

  function stepChain(chain, rootX, rootY, segs, ax, ay, pin) {
    for (let i = 0; i < chain.length; i++) {
      const n = chain[i];
      const vx = (n.x - n.px) * 0.78;
      const vy = (n.y - n.py) * 0.78;
      n.px = n.x;
      n.py = n.y;
      n.x += vx + ax;
      n.y += vy + ay;
    }
    for (let it = 0; it < 2; it++) {
      let px = rootX;
      let py = rootY;
      for (let i = 0; i < chain.length; i++) {
        const n = chain[i];
        const dx = n.x - px;
        const dy = n.y - py;
        const dist = Math.hypot(dx, dy) || 0.0001;
        const k = i === 0 ? pin : 0.55;
        const diff = (dist - segs[i]) / dist;
        n.x -= dx * diff * k;
        n.y -= dy * diff * k;
        px = n.x;
        py = n.y;
      }
    }
  }

  function stepHairBeard() {
    if (!hairChain.length || !beardChain.length) resetHairBeard();
    const r = hairRootsAt(player.x + footLunge(), player.y, player.facing || 1);
    const f = player.facing || 1;
    const lagX = -(player.vx || 0) * 0.42 + hairWindX();
    const lagY = -(player.vy || 0) * 0.16 + 0.32;
    const rollX = player.rolling ? -(player.rollDir || f) * 1.15 : 0;
    stepChain(hairChain, r.crownX, r.crownY, [5.5, 5.2, 4.8], lagX + rollX, lagY, 0.85);
    stepChain(beardChain, r.chinX, r.chinY, [4.4, 3.8], lagX * 0.55 + rollX * 0.4, lagY * 0.7, 0.9);
  }

  function drawHairBeard(dx, dy, facing, h, scale) {
    if (player.anim === "death" || !hairChain.length) return;
    const sc = scale == null ? 1 : scale;
    const extraY = isMounted() ? 0 : dy - Math.round(player.y);
    const r = hairRootsAt(player.x + footLunge(), player.y, facing || 1);
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(r.crownX - camX, r.crownY + extraY);
    for (let i = 0; i < hairChain.length; i++) ctx.lineTo(hairChain[i].x - camX, hairChain[i].y + extraY);
    ctx.strokeStyle = "#2a140c";
    ctx.lineWidth = 4.4 * sc;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r.crownX - camX, r.crownY + extraY);
    for (let i = 0; i < hairChain.length; i++) ctx.lineTo(hairChain[i].x - camX, hairChain[i].y + extraY);
    ctx.strokeStyle = "#6b3a22";
    ctx.lineWidth = 2.6 * sc;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r.crownX - camX + facing * 0.8, r.crownY + extraY + 0.6);
    for (let i = 0; i < hairChain.length; i++) ctx.lineTo(hairChain[i].x - camX + facing * 0.5, hairChain[i].y + extraY + 0.5);
    ctx.strokeStyle = "#4a2a18";
    ctx.lineWidth = 1.3 * sc;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r.chinX - camX, r.chinY + extraY);
    for (let i = 0; i < beardChain.length; i++) ctx.lineTo(beardChain[i].x - camX, beardChain[i].y + extraY);
    ctx.strokeStyle = "#6a280c";
    ctx.lineWidth = 3.1 * sc;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r.chinX - camX, r.chinY + extraY);
    for (let i = 0; i < beardChain.length; i++) ctx.lineTo(beardChain[i].x - camX, beardChain[i].y + extraY);
    ctx.strokeStyle = "#b4531e";
    ctx.lineWidth = 1.7 * sc;
    ctx.stroke();
    ctx.restore();
  }

  function spawnBit(x, y, opts) {
    const cap = perfLow ? 48 : 110;
    if (bits.length >= cap) return;
    const p = takePool(bitPool);
    if (!p) return;
    p.x = x;
    p.y = y;
    p.vx = opts.vx || 0;
    p.vy = opts.vy || 0;
    p.life = opts.life || 16;
    p.max = opts.max || p.life;
    p.s = opts.s || 2;
    p.kind = opts.kind || "dust";
    p.col = opts.col || "#c48a3c";
    p.grav = opts.grav == null ? 0.12 : opts.grav;
    p.rot = opts.rot || 0;
    p.spin = opts.spin || 0;
    p.w = opts.w || 0;
    p.h = opts.h || 0;
    bits.push(p);
  }

  function eraStrikeBurst(x, y, dir, heavy) {
    if (perfLow || era !== 1) return;
    const n = heavy ? 8 : 5;
    for (let i = 0; i < n; i++) {
      spawnBit(x + rand(-6, 6), y + rand(-4, 4), {
        vx: dir * rand(0.2, 1.6) + rand(-0.8, 0.8),
        vy: rand(-2.4, -0.2),
        life: rand(12, 22),
        s: rand(1.6, 3.4),
        kind: "dust",
        col: Math.random() < 0.5 ? "#c48a3c" : "#e0b060",
        grav: 0.09,
      });
    }
  }

  function coverBurst(x, y, vx, cover) {
    const dir = vx >= 0 ? 1 : -1;
    const bags = era === 4 || (cover && cover.kind === "bags");
    if (!bags) {
      spawnDust(x, y, 6);
      return;
    }
    const n = perfLow ? 4 : 10;
    for (let i = 0; i < n; i++) {
      spawnBit(x + rand(-8, 8), y + rand(-6, 4), {
        vx: dir * rand(0.4, 2.4) + rand(-0.6, 0.6),
        vy: rand(-3.2, -0.4),
        life: rand(14, 26),
        s: rand(1.8, 3.6),
        kind: "dust",
        col: Math.random() < 0.5 ? "#c4a070" : "#8a6a40",
        grav: 0.14,
      });
    }
    const ns = perfLow ? 3 : 8;
    for (let i = 0; i < ns; i++) {
      spawnBit(x + rand(-4, 4), y + rand(-4, 2), {
        vx: dir * rand(0.8, 3.2) + rand(-0.5, 0.5),
        vy: rand(-3.6, -0.6),
        life: rand(16, 28),
        kind: "splinter",
        col: Math.random() < 0.5 ? "#6a4424" : "#8a5a30",
        grav: 0.16,
        rot: rand(0, Math.PI),
        spin: rand(-0.35, 0.35),
        w: rand(4, 8),
        h: rand(1.2, 2.2),
      });
    }
    bumpShake(8, dir);
  }

  function breakCannon(c) {
    if (!c || c.dead) return;
    c.dead = true;
    c.hp = 0;
    c.breakT = CANNON_BREAK;
    bumpShake(12);
    floatText(c.x, GROUND - 36, "SPIKED", "#e6c35c");
    const xpGot = ROH.onEnemyDeath(progress, { type: "cannon" }, difficulty, era);
    if (xpGot && xpGot.gained > 0) floatText(c.x, GROUND - 48, "+" + xpGot.gained + " XP", "#c9a227");
    sparkBurst(c.x, GROUND - 18, 18, true);
    const n = perfLow ? 8 : 16;
    for (let i = 0; i < n; i++) {
      spawnBit(c.x + rand(-18, 18), GROUND - rand(6, 24), {
        vx: rand(-3.2, 3.2),
        vy: rand(-4.6, -0.9),
        life: rand(22, 40),
        kind: "splinter",
        col: Math.random() < 0.4 ? "#3a3a38" : (Math.random() < 0.5 ? "#6a4424" : "#8a7a58"),
        grav: 0.22,
        rot: rand(0, Math.PI),
        spin: rand(-0.42, 0.42),
        w: rand(5, 13),
        h: rand(1.6, 3.6),
      });
    }
    const wheels = perfLow ? 2 : 4;
    for (let i = 0; i < wheels; i++) {
      spawnBit(c.x + rand(-12, 12), GROUND - 12, {
        vx: rand(-2.6, 2.6),
        vy: rand(-3.8, -1.1),
        life: rand(26, 44),
        kind: "splinter",
        col: "#2a2620",
        grav: 0.2,
        rot: rand(0, Math.PI),
        spin: rand(-0.55, 0.55),
        w: rand(7, 12),
        h: rand(6, 11),
      });
    }
    spawnDust(c.x, GROUND - 2, 8);
  }

  function sparkBurst(x, y, n, gold) {
    const cap = perfLow ? 40 : 96;
    const room = cap - sparks.length;
    if (room <= 0) return;
    const blood = gold === "blood";
    n = Math.min(n, perfLow ? 4 : n, room);
    for (let i = 0; i < n; i++) {
      const s = takePool(sparkPool);
      if (!s) return;
      s.x = x;
      s.y = y;
      s.vx = blood ? rand(-1.2, 2.8) * (Math.random() < 0.5 ? -1 : 1) : rand(-2.4, 2.4);
      s.vy = blood ? rand(-4.2, -0.4) : rand(-3.2, 0.6);
      s.life = blood ? rand(16, 34) : rand(12, 26);
      s.max = blood ? 34 : 26;
      s.s = blood ? rand(1.4, 3.2) : rand(1, 2.4);
      s.gold = !blood && gold !== false;
      s.blood = blood;
      s.glow = !blood;
      sparks.push(s);
    }
  }

  function kaelPrefix() {
    return era >= 7 ? "kael7-" : era === 6 ? "kael6-" : era === 5 ? "kael5-" : era === 4 ? "kael4-" : era === 3 ? "kael3-" : era === 2 ? "kael2-" : "kael-";
  }

  function dustColor() {
    if (era === 4) return "rgba(232,240,248,0.7)";
    if (era === 7) return "rgba(90,88,82,0.55)";
    if (era === 6) return "rgba(46,72,32,0.6)";
    if (era === 5 && jurassic) return "rgba(40,80,36,0.55)";
    if (era === 3) return "rgba(74,48,20,0.7)";
    if (era === 2) return "rgba(90,82,70,0.55)";
    return "rgba(196,138,60,0.7)";
  }

  function spawnDust(x, y, n) {
    if (perfLow) return;
    n = Math.min(n || 5, 10);
    for (let i = 0; i < n; i++) {
      if (dusts.length >= 70) return;
      const d = takePool(dustPool);
      if (!d) return;
      d.x = x + rand(-8, 8);
      d.y = y + rand(-2, 2);
      d.vx = rand(-1.1, 1.1);
      d.vy = rand(-1.8, -0.2);
      d.life = rand(10, 20);
      d.max = 20;
      d.s = rand(1.4, 3.4);
      d.col = dustColor();
      d.pixel = false;
      d.rooster = false;
      dusts.push(d);
    }
  }

  function spawnRooster(x, y, dir) {
    if (perfLow) return;
    const d = dir || 1;
    for (let i = 0; i < 2; i++) {
      if (dusts.length >= 90) return;
      const p = takePool(dustPool);
      if (!p) return;
      p.x = x - d * (14 + i * 5) + rand(-3, 3);
      p.y = y - 1 + rand(-1, 2);
      p.vx = -d * rand(1.8, 3.6);
      p.vy = rand(-3.2, -0.7);
      p.life = rand(16, 28);
      p.max = 28;
      p.s = rand(2.6, 5.4);
      p.col = dustColor();
      p.pixel = false;
      p.rooster = true;
      dusts.push(p);
    }
  }

  function bloodBurst(x, y, dir, n, kill) {
    const count = (n || 10) + (kill ? 10 : 0);
    const cap = perfLow ? 40 : 96;
    const room = cap - sparks.length;
    if (room <= 0) return;
    const take = Math.min(count, perfLow ? 6 : count, room);
    for (let i = 0; i < take; i++) {
      const s = takePool(sparkPool);
      if (!s) break;
      s.x = x + rand(-4, 4);
      s.y = y + rand(-6, 4);
      s.vx = (dir || 1) * rand(0.6, 3.6) + rand(-0.8, 0.8);
      s.vy = rand(-4.8, -0.2);
      s.life = rand(18, 36);
      s.max = 36;
      s.s = rand(1.6, 3.6);
      s.gold = false;
      s.blood = true;
      sparks.push(s);
    }
    if (stains.length < 36) {
      const st = takePool(stainPool);
      if (st) {
        st.x = x + rand(-10, 10);
        st.y = GROUND - 1;
        st.w = kill ? rand(10, 22) : rand(5, 12);
        st.h = kill ? rand(3, 6) : rand(2, 4);
        st.a = kill ? 0.62 : 0.42;
        st.life = kill ? 900 : 520;
        stains.push(st);
      }
    }
  }

  function floatText(x, y, text, color) {
    const f = takePool(floatPool);
    if (!f) return;
    f.x = x;
    f.y = y;
    f.text = text;
    f.color = color || "#f3e2a0";
    f.life = 50;
    floats.push(f);
  }

  function aliveEnemies() {
    return enemies.filter((e) => e.hp > 0 && e.deadT === 0).length;
  }

  function makeEnemy(type, x) {
    wantSprite(type);
    const e = {
      type, x, y: floorY(x), vx: 0, vy: 0, facing: -1,
      hp: 1, maxHp: 1, w: 20, h: 38, dw: 48, dh: 52,
      state: "idle", flashT: 0, atkT: 0, hurtT: 0, deadT: 0,
      think: rand(10, 40), hitBy: -1, cd: 0, hits: 0, phase: 1,
      charge: 0, intro: 0,
    };
    e.stunT = 0;
    e.guarded = false;
    e.openT = 0;
    e.ledge = false;
    e.trampleCd = 0;
    e.aim = null;
    e.windMax = 0;
    ROH.fillEnemy(e, type, GROUND, AQUA.y);
    ROH.stampEnemy(e, era);
    if (e.type !== "elephant") {
      e.hp = e.maxHp = Math.max(1, Math.round((e.maxHp || 1) * diffCfg().hp));
    }
    return e;
  }

  function trySpawns() {
    for (const s of spawns) {
      if (s.done) continue;
      if (player.x + 340 < s.x) continue;
      if (s.x < camX - 80) { s.done = true; continue; }
      const special = ROH.isSpecial(s.type);
      if (!special && aliveEnemies() >= diffCfg().foes) continue;
      if (s.type === "elephant" && elephantCleared) { s.done = true; continue; }
      if ((s.type === "boss" || s.type === "centurion") && bossCleared) { s.done = true; continue; }
      const e = makeEnemy(s.type, s.x);
      e.src = s;
      enemies.push(e);
      s.done = true;
      if (special) {
        const boss = ROH.isBoss(s.type);
        for (let i = enemies.length - 1; i >= 0; i--) {
          if (enemies[i] === e) continue;
          const gone = enemies[i];
          // v9: foes cleared away for a mini-boss arena do not count against Purge (they still do at the boss)
          // (only foes ahead of Kael: ones being outrun behind him still count as missed)
          if (!boss && gone.hp > 0 && gone.deadT === 0 && gone.x >= player.x - 60) {
            if (gone.src) gone.src.waived = true;
            if (gone.dyn && gone.dyn !== "gate") dynSpawns = Math.max(0, dynSpawns - 1);
          }
          enemies.splice(i, 1);
        }
        for (const g of gates) if (g.state === "active") g.state = "open";
        shots.length = 0;
      }
      if (s.type === "boss") {
        brassSting();
        announce("MARBLE HETAIROI", 140);
        lock = { left: Math.floor(player.x - 80), right: Math.floor(player.x + 520) };
      }
      if (s.type === "centurion") {
        brassSting();
        announce("CENTURION OF HOURS", 140);
        lock = { left: Math.floor(player.x - 80), right: Math.floor(player.x + 520) };
        showTip("centurion", "HEAVY BASHES THE SHIELD");
      }
      if (s.type === "elephant") {
        announce("THE LINE BREAKS", 120);
        lock = { left: Math.floor(player.x - 80), right: Math.floor(player.x + 480) };
      }
      if (s.type === "gate") {
        announce("THE GATEHOUSE HOLDS", 110);
        lock = { left: Math.floor(e.x - 120), right: Math.floor(e.x + 180) };
      }
      if (s.type === "knight") {
        announce("A PLATED KNIGHT", 110);
      }
      if (s.type === "baron") {
        brassSting();
        announce("CLOCKWORK BARON", 140);
        lock = { left: HALL.left, right: HALL.right };
      }
      if (s.type === "powder") {
        brassSting();
        announce("POWDER GENERAL", 140);
        lock = { left: COURT.left, right: COURT.right };
      }
      if (s.type === "mgnest") {
        announce("MG NEST", 110);
        lock = { left: Math.floor(e.x - 280), right: Math.floor(e.x + 200) };
      }
      if (s.type === "armorcar") {
        announce("ARMOURED CAR", 110);
        lock = { left: Math.floor(player.x - 80), right: Math.floor(player.x + 480) };
      }
      if (s.type === "colonel") {
        brassSting();
        announce("RADIO COLONEL", 140);
        lock = { left: COURT.left, right: COURT.right };
      }
      if (s.type === "rex") {
        brassSting();
        announce("THE KING OF THE FERN", 140);
        lock = { left: Math.floor(player.x - 40), right: Math.floor(e.x + 220) };
      }
      if (s.type === "ifv") {
        announce("IFV", 110);
        lock = { left: Math.floor(player.x - 80), right: Math.floor(player.x + 500) };
      }
      if (s.type === "fracture") {
        brassSting();
        announce("THE FRACTURE", 150);
        lock = { left: COURT.left, right: COURT.right };
      }
    }
  }

  function bodyBox(e) {
    if (e === player && isHueyAir() && !isMounting()) {
      return { x: player.x - 40, y: player.y - 36, w: 80, h: 40 };
    }
    return { x: e.x - e.w / 2, y: e.y - e.h, w: e.w, h: e.h };
  }

  function elephantLegs(e) {
    const w = e.dw;
    const h = e.dh;
    if (e.facing >= 0) {
      return { x: e.x - 8, y: e.y - h * 0.52, w: w * 0.58, h: h * 0.52 };
    }
    return { x: e.x - w * 0.5, y: e.y - h * 0.52, w: w * 0.58, h: h * 0.52 };
  }

  function isMounted() {
    return !!(horse && horse.mounted && horse.alive && (horse.wreckT || 0) <= 0);
  }
  function isMounting() {
    return !!(horse && (horse.mountT || 0) > 0);
  }
  function isWrecking() {
    return !!(horse && (horse.wreckT || 0) > 0);
  }
  function isHuey() {
    return !!(horse && horse.kind === 6);
  }
  function isHueyAir() {
    return isHuey() && (isMounted() || isMounting());
  }
  function isGoldAim(aim) {
    return aim === "gold" || aim === "low" || aim === "jump";
  }
  function isRedAim(aim) {
    return aim === "red" || aim === "roll";
  }
  function beginWind(e, aim, frames) {
    const n = frames == null ? WIND_UP : frames;
    e.state = "flash";
    e.flashT = n;
    e.windMax = n;
    e.aim = aim || null;
    e.vx = 0;
  }
  function airborneDodge() {
    return player.y < floorY(player.x) - 12 || (!player.onGround && player.vy < -0.2);
  }
  function dodgesShot(s) {
    if (!s || s.friendly) return false;
    if (s.duck === "roll") return !!(player.rolling || isDucking());
    if (s.duck === "jump") return airborneDodge();
    if (s.type === "laneshot") return !!(player.rolling || isDucking() || player.y < floorY(player.x) - 18);
    if (s.type === "ball") return player.y < floorY(player.x) - 14;
    return false;
  }

  function firearmEra() {
    return era >= 4 && !bladeStance();
  }

  function isDucking() {
    return !!(player.ducking && firearmEra() && !isMounted());
  }

  // GT-19: match Kael to the era's infantry so he isn't oversized in Era I (soldiers 52)
  // or undersized in IV–VII (soldiers 76). Slightly taller than the rank and file.
  function eraInfantryDrawH() {
    if (era >= 4) return 76;
    if (era >= 2) return 56;
    return 52;
  }
  function kaelVisScale() {
    return (eraInfantryDrawH() * 1.06) / 62;
  }
  function footDrawH() {
    const stand = Math.round(eraInfantryDrawH() * 1.06);
    if (player.rolling) return Math.max(28, Math.round(stand * 48 / 62));
    if (isDucking()) return Math.max(36, Math.round(stand * 58 / 62));
    if (player.anim === "death") return Math.max(24, Math.round(stand * 38 / 62));
    return stand;
  }

  // GT-19 leftover: mounts were authored against the old 62px Kael. Scale
  // jeep, cart, tank, Huey and steeds with his standing height in this era.
  function mountBaseH(kind) {
    const k = kind == null ? ((horse && horse.kind) || era) : kind;
    if (k >= 7) return 48;
    if (k === 6) return 56;
    if (k === 5) return 42;
    if (k === 4) return 64;
    return 58;
  }
  function mountDrawH(kind) {
    const stand = Math.round(eraInfantryDrawH() * 1.06);
    return Math.round(mountBaseH(kind) * stand / 62);
  }
  function visPx(n) {
    const stand = Math.round(eraInfantryDrawH() * 1.06);
    return Math.round(n * stand / 62);
  }
  function mountSprite(kind) {
    const k = kind == null ? ((horse && horse.kind) || era) : kind;
    if (k >= 7) return SPR.tank || SPR.horse;
    if (k === 6) return SPR.huey || SPR.jeep || SPR.horse;
    if (k === 5) return SPR.jeep || SPR.horse;
    if (k === 4) return SPR.cart || SPR.horse;
    if (k === 3) return SPR.horse3 || SPR.horse;
    return SPR.horse;
  }
  function mountDrawW(kind) {
    const spr = mountSprite(kind);
    const dh = mountDrawH(kind);
    if (!spr || !spr.h) return visPx(kind === 7 ? 74 : kind === 5 ? 64 : 56);
    return (spr.w / spr.h) * dh;
  }
  // Distance from the hull's anchor to Kael that keeps him clear of the sprite.
  function mountParkGap(kind) {
    const k = kind == null ? ((horse && horse.kind) || era) : kind;
    const min = visPx(k === 7 ? 74 : k === 5 ? 64 : 56);
    const spr = mountSprite(k);
    if (!spr || !spr.h) return min;
    const w = mountDrawW(k);
    const ax = spr.anchor != null ? spr.anchor : 0.5;
    return Math.max(min, Math.round(Math.max(ax, 1 - ax) * w + visPx(24)));
  }

  function wantDuckHold() {
    if (!firearmEra() || isMounted() || !player.onGround) return false;
    return keys.has("ArrowDown") || keys.has("KeyS") || pad.roll || gp.rollHeld;
  }

  function riderSeat() {
    const kind = (horse && horse.kind) || era;
    const facing = player.facing;
    if (kind >= 7) return { sitH: visPx(20), lift: visPx(26), saddle: facing * visPx(2), srcFrac: 0.48, squash: 0.92, baseLean: 0.04, vehicle: true };
    if (kind === 6) return { sitH: visPx(20), lift: visPx(18), saddle: facing * visPx(8), srcFrac: 0.48, squash: 0.9, baseLean: 0.03, vehicle: true };
    if (kind === 5) return { sitH: visPx(24), lift: visPx(22), saddle: facing * visPx(2), srcFrac: 0.48, squash: 0.9, baseLean: 0.05, vehicle: true };
    if (kind === 4) return { sitH: visPx(26), lift: visPx(30), saddle: facing * visPx(28), srcFrac: 0.46, squash: 0.88, baseLean: 0.08, vehicle: true };
    return { sitH: visPx(32), lift: visPx(36), saddle: facing * visPx(4), srcFrac: 0.46, squash: 0.86, baseLean: 0.1, vehicle: false };
  }

  function playerHitbox() {
    if (!player.attacking || player.phase !== "active") return null;
    const spec = currentSpec();
    const dir = player.facing;
    const riding = isMounted();
    const range = spec.range + (riding && !spec.shot && !spec.burst && !spec.mark ? 18 : 0);
    const x = dir > 0 ? player.x + (riding ? 10 : 6) : player.x - (riding ? 10 : 6) - range;
    const h = spec.tall || 24;
    const y = player.y - (riding ? 42 : player.h) + 8 - (spec.tall ? 10 : 0);
    return { x, y, w: range, h, spec };
  }

  function travelLife(speed) {
    return Math.ceil((VW + 64) / Math.max(1, Math.abs(speed)));
  }

  function isGunSpec(spec) {
    return !!(spec && (spec.shot || spec.burst || spec.mark || spec.shotgun || spec.bazooka));
  }

  function pushRound(round) {
    const speed = round.vx || 0;
    round.vy = round.vy || 0;
    round.life = round.life || travelLife(speed);
    round.friendly = true;
    round.ox = round.x;
    round.oy = round.y;
    round.fresh = true;
    if (round.dmg) round.dmg = progress.dealDamage(round.dmg);
    shots.push(round);
  }

  function footLunge() {
    if (isMounted() || !player.attacking) return 0;
    if (player.phase === "wu") return player.facing * -4;
    if (player.phase === "active") {
      return player.facing * (player.kind === "heavy" || player.kind === "mega" ? 6 : player.combo >= 3 ? 5 : 3);
    }
    return player.facing * 1;
  }

  function gunDrawKick() {
    if (isMounted() || !player.attacking) return 0;
    if (!isGunSpec(currentSpec())) return 0;
    const rec = player.gunRecoilT || 0;
    const base = player.phase === "active" ? (player.kind === "heavy" || player.kind === "mega" ? 4 : 2) : 0;
    return -player.facing * (base + rec * 0.55);
  }

  function mountPose(dh) {
    const kind = (horse && horse.kind) || era;
    const facing = (horse && horse.facing) || player.facing;
    if (kind === 6) {
      const wreck = isWrecking() ? 1 - Math.min(1, horse.wreckT / HUEY_WRECK) : 0;
      const bob = isWrecking() ? 0 : (horse.bob || 0);
      const pitch = isWrecking()
        ? wreck * 0.55 * (facing < 0 ? -1 : 1)
        : (horse.tilt || 0) + Math.sin(time * 0.1) * 0.02 * (facing < 0 ? -1 : 1);
      return { facing, bob, pitch, squash: 1, h: dh || mountDrawH(6) };
    }
    if (kind === 5) {
      const gallop = Math.abs(player.vx) > 0.45;
      const gait = time * (gallop ? 0.42 : 0.12);
      const bob = (horse.suspY || 0) + Math.sin(gait) * (gallop ? 0.7 : 0.25);
      const pitch = (horse.tilt || 0) + Math.sin(gait) * (gallop ? 0.02 : 0.008) * (facing < 0 ? -1 : 1);
      return { facing, bob, pitch, squash: 1, h: dh || mountDrawH(5) };
    }
    const vehicle = kind >= 4;
    const gallop = Math.abs(player.vx) > 0.45;
    const gait = time * (gallop ? 0.5 : 0.14);
    const bob = Math.sin(gait) * (gallop ? (vehicle ? 1.6 : 3.6) : (vehicle ? 0.5 : 1.15));
    const pitchAmt = vehicle ? (gallop ? 0.03 : 0.01) : (gallop ? 0.12 : 0.03);
    const pitch = Math.sin(gait) * pitchAmt * (facing < 0 ? -1 : 1);
    const squash = gallop ? 1 - Math.cos(gait * 2) * (vehicle ? 0.02 : 0.055) : 1;
    return { facing, bob, pitch, squash, h: (dh || mountDrawH(kind)) * squash };
  }

  function spriteMuzzle(spr, maxV) {
    const band = maxV || 0.62;
    if (spr._muzzle && spr._muzzle.band === band) return spr._muzzle;
    const w = spr.w;
    const h = spr.h;
    const d = spr.canvas.getContext("2d").getImageData(0, 0, w, h).data;
    const yLimit = Math.max(1, Math.floor(h * band));
    let maxX = 0;
    for (let y = 0; y < yLimit; y++) {
      for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] > 80 && x > maxX) maxX = x;
      }
    }
    const x0 = Math.max(0, maxX - Math.max(3, Math.round(w * 0.04)));
    let sx = 0, sy = 0, n = 0, hx = 0, hy = 0, hn = 0;
    for (let y = 0; y < yLimit; y++) {
      for (let x = x0; x <= maxX; x++) {
        const i = (y * w + x) * 4;
        if (d[i + 3] < 80) continue;
        sx += x; sy += y; n++;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (r > 200 && g > 110 && b < 180 && r > b + 30) { hx += x; hy += y; hn++; }
      }
    }
    const hot = hn >= 6;
    const u = n ? (hot ? hx / hn : sx / n) / w : 0.9;
    const v = n ? (hot ? hy / hn : sy / n) / h : 0.35;
    spr._muzzle = { band, u, v };
    return spr._muzzle;
  }

  function spritePoint(blitX, blitY, spr, dh, facing, u, v, kick) {
    const h = dh;
    const w = (spr.w / spr.h) * h;
    const ax = spr.anchor != null ? spr.anchor : 0.5;
    const localX = -w * ax + u * w + (kick || 0);
    const localY = -h + v * h;
    const sx = Math.round(blitX - camX);
    const sy = Math.round(blitY);
    return { x: sx + camX + facing * localX, y: sy + localY };
  }

  function mountPoint(spr, dh, u, v) {
    const pose = mountPose(dh);
    const w = (spr.w / spr.h) * dh;
    const ax = spr.anchor != null ? spr.anchor : 0.5;
    const lx = -w * ax + u * w;
    const ly = -pose.h + v * pose.h;
    const c = Math.cos(pose.pitch), s = Math.sin(pose.pitch);
    const rx = lx * c - ly * s;
    const ry = lx * s + ly * c;
    const sx = Math.round(player.x - camX);
    const sy = Math.round(player.y + 2 + pose.bob);
    return { x: sx + camX + pose.facing * rx, y: sy + ry };
  }

  function footGunSprite() {
    const heavy = player.kind === "heavy" || player.kind === "mega";
    const p = kaelPrefix();
    return SPR[p + (heavy ? "heavy" : "attack")] || SPR["kael-attack"];
  }

  function jeepGunTips() {
    const spr = SPR.jeep;
    const dh = mountDrawH(5);
    if (!spr) {
      const dir = player.facing;
      return [
        { x: player.x + dir * visPx(34), y: player.y - visPx(24) },
        { x: player.x + dir * visPx(34), y: player.y - visPx(18) },
      ];
    }
    return [mountPoint(spr, dh, 0.99, 0.38), mountPoint(spr, dh, 0.99, 0.47)];
  }

  function hueyGunTips() {
    const spr = SPR.huey;
    const dh = mountDrawH(6);
    if (!spr) return [{ x: player.x + player.facing * visPx(16), y: player.y - visPx(12) }];
    return [mountPoint(spr, dh, 0.74, 0.58)];
  }

  function riderPoint(spr, u, v) {
    const seat = riderSeat();
    const pose = mountPose(mountDrawH());
    const gallop = Math.abs(player.vx) > 0.45;
    const gait = time * (gallop ? 0.5 : 0.14);
    const bob = pose.bob * 0.85 + Math.sin(gait + 0.4) * (gallop ? 0.8 : 0.3);
    const lean = player.attacking
      ? (player.phase === "wu" ? 0.14 : player.phase === "active" ? (seat.vehicle ? 0.12 : 0.32) : 0.12)
      : (gallop ? seat.baseLean + 0.08 : seat.baseLean);
    const h = seat.sitH;
    const w = (spr.w / spr.h) * h;
    const vv = v / seat.srcFrac;
    const lx = -w * 0.42 + u * w;
    const ly = -h + vv * h;
    const c = Math.cos(lean), s = Math.sin(lean);
    const rx = lx * c - ly * s;
    const ry = lx * s + ly * c;
    const blitX = player.x + seat.saddle;
    const blitY = player.y - seat.lift + bob;
    const sx = Math.round(blitX - camX);
    const sy = Math.round(blitY);
    return { x: sx + camX + player.facing * rx, y: sy + ry * seat.squash };
  }

  function footShotY() {
    if (isMounted() || !firearmEra()) return null;
    const floor = floorY(player.x);
    if (isDucking()) return floor - 12;
    let y = floor - 32;
    let best = null;
    let bestD = 220;
    for (const e of enemies) {
      if (e.hp <= 0 || e.deadT > 0) continue;
      if ((e.x - player.x) * player.facing <= 16) continue;
      const d = Math.abs(e.x - player.x);
      if (d < bestD) { bestD = d; best = e; }
    }
    if (best) {
      const chest = best.y - Math.max(26, Math.round((best.h || 56) * 0.55));
      y = clamp(chest, floor - 38, floor - 24);
    }
    return y;
  }

  function gunMuzzles() {
    if (isMounted() && horse.kind === 6) return hueyGunTips();
    if (isMounted() && horse.kind === 5) return jeepGunTips();
    if (isMounted() && horse.kind === 7 && SPR.tank) {
      const m = spriteMuzzle(SPR.tank, 0.46);
      return [mountPoint(SPR.tank, mountDrawH(7), m.u, m.v)];
    }
    const spec = currentSpec() || {};
    if (isMounted() && horse.kind === 4 && SPR.cart && !spec.shotgun) {
      const m = spriteMuzzle(SPR.cart, 0.52);
      return [mountPoint(SPR.cart, mountDrawH(4), m.u, m.v)];
    }
    const spr = footGunSprite();
    const dh = footDrawH();
    const aimY = footShotY();
    if (!spr) return [{ x: player.x + player.facing * 28, y: aimY != null ? aimY : player.y - 30 }];
    const m = spriteMuzzle(spr, 0.62);
    if (isMounted()) {
      const seat = riderSeat();
      if (m.v <= seat.srcFrac - 0.02) return [riderPoint(spr, m.u, m.v)];
      if (horse.kind === 4 && SPR.cart) {
        const c = spriteMuzzle(SPR.cart, 0.52);
        return [mountPoint(SPR.cart, mountDrawH(4), c.u, c.v)];
      }
    }
    const pt = spritePoint(player.x + footLunge(), player.y, spr, dh, player.facing, m.u, m.v, gunDrawKick());
    if (aimY != null) pt.y = aimY;
    return [pt];
  }

  function applyGunRecoil(spec) {
    if (isMounted()) return;
    const heavy = !!(player.kind === "heavy" || player.kind === "mega" || (spec && (spec.bazooka || spec.shotgun)));
    player.vx -= player.facing * (heavy ? 0.72 : 0.32);
    player.gunRecoilT = heavy ? 6 : 4;
    microShake(-player.facing, heavy ? 1.6 : 1);
  }

  function firePistol() {
    markGunShot();
    const spec = currentSpec() || {};
    if (!isMounted()) applyGunRecoil(spec);
    if (player.kind === "heavy" || player.kind === "mega" || spec.bazooka || spec.mega) haptic(30);
    const huey = isMounted() && horse.kind === 6;
    const jeep = isMounted() && horse.kind === 5;
    const cart = isMounted() && horse.kind === 4;
    const tank = isMounted() && horse.kind === 7;
    const dir = player.facing;
    const mouths = gunMuzzles();
    const muzzle = mouths[0];
    if (huey) {
      if (spec.bazooka || player.kind === "heavy" || player.kind === "mega") {
        const n = spec.mega ? 2 : 1;
        for (let i = 0; i < n; i++) {
          pushRound({
            type: "rocket",
            x: muzzle.x + dir * i * 8,
            y: muzzle.y,
            vx: dir * (2.2 + i * 0.45),
            vy: 5.1 + i * 0.35,
            dmg: spec.mega ? spec.dmg : 44,
            boom: spec.mega ? 36 : 30,
            facing: dir,
          });
        }
        sparkBurst(muzzle.x, muzzle.y, 14, true);
        spawnDust(muzzle.x, muzzle.y, 5);
        sfx("swing");
        return;
      }
      for (let i = 0; i < 6; i++) {
        pushRound({
          type: "mg",
          x: muzzle.x + dir * (i % 2) * 2,
          y: muzzle.y,
          vx: dir * (1.05 + (i % 3) * 0.6),
          vy: 5.7 + (i % 4) * 0.38,
          dmg: 8,
        });
      }
      sparkBurst(muzzle.x, muzzle.y, 10, true);
      spawnDust(muzzle.x, muzzle.y, 3);
      sfx("swing");
      return;
    }
    if (tank || spec.bazooka) {
      const speed = tank ? 7.2 : 6.4;
      pushRound({
        type: "rocket",
        x: muzzle.x,
        y: muzzle.y,
        vx: dir * speed,
        dmg: spec.mega ? spec.dmg : (tank ? 46 : spec.dmg || 42),
        boom: spec.mega ? 36 : 28,
        facing: dir,
      });
      sparkBurst(muzzle.x, muzzle.y, 12, true);
      spawnDust(muzzle.x, muzzle.y, 6);
      sfx("swing");
      return;
    }
    if (jeep) {
      for (let i = 0; i < 4; i++) {
        const m = mouths[i % mouths.length];
        pushRound({
          type: "mg",
          x: m.x,
          y: m.y,
          vx: dir * (9.2 + (i % 2) * 0.25),
          vy: (i < 2 ? -0.18 : 0.18),
          dmg: 9,
        });
        if (i < mouths.length) {
          sparkBurst(m.x, m.y, 8, true);
          spawnDust(m.x, m.y, 2);
        }
      }
      sfx("swing");
      return;
    }
    if (spec.shotgun) {
      const n = spec.pellets || 6;
      for (let i = 0; i < n; i++) {
        const spread = (i - (n - 1) / 2) * 0.42;
        pushRound({
          type: "pellet",
          x: muzzle.x,
          y: muzzle.y,
          vx: dir * 8.4,
          vy: spread,
          dmg: spec.dmg,
        });
      }
      sparkBurst(muzzle.x, muzzle.y, 16, true);
      spawnDust(muzzle.x, muzzle.y, 5);
      sfx("swing");
      return;
    }
    if (cart) {
      pushRound({
        type: "limber",
        x: muzzle.x,
        y: muzzle.y,
        vx: dir * 8,
        dmg: 28,
      });
      sparkBurst(muzzle.x, muzzle.y, 14, true);
      spawnDust(muzzle.x, muzzle.y, 5);
      sfx("swing");
      return;
    }
    const speed = era === 5 || era === 6 ? 11 : era === 7 ? 10 : 9;
    const count = spec.burst ? 3 : 1;
    for (let i = 0; i < count; i++) {
      pushRound({
        type: era === 5 || era === 6 ? "rifle" : era === 7 ? "burst" : "musket",
        x: muzzle.x,
        y: muzzle.y,
        vx: dir * speed,
        vy: (i - (count - 1) / 2) * 0.45,
        dmg: spec.dmg || 14,
      });
    }
    sparkBurst(muzzle.x, muzzle.y, 8, true);
    spawnDust(muzzle.x, muzzle.y, 4);
    sfx("swing");
  }

  function markDamaged() {
    eraHit = true;
    lifeDamaged = true;
  }

  function hurtPlayer(dmg, kb, srcX) {
    if (player.invuln > 0 || player.deadT > 0 || isMounting()) return;
    const d = diffCfg();
    const raw = dmg;
    dmg = Math.max(1, Math.round(dmg * d.dmgIn));
    const dir = player.x >= srcX ? 1 : -1;
    markDamaged();
    if (isMounted() && !player.blocking) {
      horse.hp -= dmg;
      player.vx = dir * kb * 0.35;
      player.invuln = Math.max(4, Math.round(16 * d.iFrames));
      sfx("hurt");
      haptic(30);
      sparkBurst(player.x, player.y - 28, 10, true);
      bumpShake(8);
      if (horse.hp <= 0) dumpHorse();
      return;
    }
    let chipped = false;
    if (!player.blocking && dmg > 0) {
      showTip("parry", touchWords() ? "HOLD G TO BLOCK  \u00b7  TAP IT JUST BEFORE A HIT TO PARRY" : "L / C GUARD  \u00b7  TAP IT JUST BEFORE A HIT TO PARRY");
    }
    if (player.blocking) {
      const fromFront = (srcX - player.x) * player.facing >= 0;
      if (fromFront && player.blockT > 0 && player.blockT <= d.parry) {
        sfx("parry");
        haptic(12);
        sparkBurst(player.x + player.facing * 12, player.y - 22, 18, true);
        eraStrikeBurst(player.x + player.facing * 12, player.y - 22, player.facing, true);
        floatText(player.x, player.y - 52, "PARRY", "#fff6c8");
        missionEv("parry");
        player.invuln = 18;
        player.parryFlash = 8;
        microShake(player.facing, 2);
        hitFreeze(PARRY_MS);
        let best = null;
        let bestD = 80;
        for (const e of enemies) {
          if (e.hp <= 0 || e.deadT > 0) continue;
          const d = Math.abs(e.x - player.x);
          if (d < bestD) { bestD = d; best = e; }
        }
        if (best) {
          best.stunT = Math.max(best.stunT || 0, 54);
          best.hurtT = 10;
          best.vx = (best.x >= player.x ? 1 : -1) * 3.4;
        }
        return;
      }
      if (fromFront) {
        dmg = Math.max(1, Math.ceil(dmg * d.chip));
        chipped = true;
        kb *= 0.18;
        sfx("block");
        sparkBurst(player.x + dir * 10, player.y - 22, 6, true);
        floatText(player.x, player.y - 48, "BLOCK", "#e6c35c");
      } else {
        sfx("hurt");
        player.hurtT = 14;
        player.anim = "hurt";
        player.attacking = false;
        player.phase = null;
        sparkBurst(player.x, player.y - 24, 10, true);
        bloodBurst(player.x, player.y - 22, dir, 8, false);
      }
    } else {
      sfx("hurt");
      player.hurtT = 14;
      player.anim = "hurt";
      player.attacking = false;
      player.phase = null;
      sparkBurst(player.x, player.y - 24, 10, true);
      bloodBurst(player.x, player.y - 22, dir, 8, false);
    }
    haptic(30);
    hurtFlash = Math.max(hurtFlash, player.blocking ? 4 : 10);
    if (!chipped) dmg = ROH.insaneSolidDamage(dmg, raw, d.id, era, progress.level);
    progress.takeDamage(dmg);
    player.hp = progress.currentHealth;
    player.vx = dir * kb;
    player.vy = player.blocking ? player.vy : -1.4;
    player.invuln = Math.max(3, Math.round((player.blocking ? 12 : 46) * d.iFrames));
    bumpShake(player.blocking ? 3 : 7);
    if (player.hp <= 0) {
      player.hp = 0;
      progress.currentHealth = 0;
      loseLife();
    }
  }

  function loseLife() {
    if (rental) endRental("silent");
    if (horse) dumpHorse({ silent: true });
    eraLifeLost = true;
    player.lives -= 1;
    persistSave();
    player.deadT = 70;
    player.anim = "death";
    player.attacking = false;
    player.shotQueued = false;
    sfx("death");
    announce("THE TETHER FRAYS", 70);
    if (player.lives <= 0) {
      persistSave();
      /* updatePlayer shows the dead screen when deadT runs out, so a pause cannot skip it */
    }
  }

  function respawn() {
    resetPlayer(checkpoint);
    player.invuln = 100;
    shots.length = 0;
    tryRespawnVehicle(checkpoint + 36);
    announce("REBOUND", 70);
  }

  function tryRespawnVehicle() {
    /* Mounts are called in from the steed bar, not returned at flags. */
  }

  function ensureHorse(kind, maxHp) {
    if (!horse) {
      horse = { x: player.x, y: GROUND, hp: 0, maxHp, facing: 1, mounted: false, alive: false, shrineX: 0, kind, mountT: 0, wreckT: 0 };
      return;
    }
    horse.kind = kind;
    horse.maxHp = maxHp;
    if (horse.hp > maxHp) horse.hp = maxHp;
    if (horse.mountT == null) horse.mountT = 0;
    if (horse.wreckT == null) horse.wreckT = 0;
  }

  function addMountCharge(amount) {
    if (!horse || horse.mounted) return;
    const before = horse.hp || 0;
    horse.hp = Math.min(horse.maxHp, before + amount);
    if (before < horse.maxHp && horse.hp >= horse.maxHp) {
      floatText(player.x, player.y - 52, "MOUNT READY", "#ffe27a");
      sfx("checkpoint");
      haptic([10, 40, 12]);
    }
  }

  function chargeFromKill(e) {
    if (!horse || horse.mounted) return;
    const max = horse.maxHp || 80;
    let n = Math.ceil(max * 0.22);
    if (ROH.isBoss(e.type)) n = max;
    else if (ROH.isSpecial(e.type) || e.type === "knight" || e.type === "gate" || e.type === "mgnest") n = Math.ceil(max * 0.4);
    addMountCharge(Math.max(1, Math.round(n * diffCfg().charge)));
  }

  function placeExitDoor(fromX) {
    let x = Math.min(LEVEL_W - 50, Math.max(fromX, player.x + 160));
    for (let i = 0; i < 10; i++) {
      const p = overPit(x);
      if (!p) break;
      x = Math.min(LEVEL_W - 50, p.x + p.w + 40);
    }
    door.x = x;
  }

  function seatMount() {
    if (!horse) return;
    horse.alive = true;
    horse.mounted = true;
    horse.mountT = 0;
    horse.wreckT = 0;
    horse.x = player.x;
    horse.y = horse.kind === 6 ? HUEY_HOVER : player.y;
    horse.facing = player.facing;
    player.blocking = false;
    player.rolling = false;
    player.ducking = false;
    player.rollT = 0;
    if (horse.kind === 6) {
      player.y = HUEY_HOVER;
      player.vy = 0;
      player.onGround = false;
      bailT = 0;
    }
  }

  function mountHorse() {
    if (!horse || isMounted() || isMounting() || isWrecking()) return false;
    if ((horse.hp || 0) < horse.maxHp) return false;
    horse.alive = true;
    horse.mounted = false;
    horse.mountT = MOUNT_UP;
    horse.wreckT = 0;
    horse.x = player.x;
    horse.y = player.y;
    horse.facing = player.facing;
    player.blocking = false;
    player.rolling = false;
    player.ducking = false;
    player.rollT = 0;
    player.attacking = false;
    player.phase = null;
    sfx("checkpoint");
    if (horse.kind === 6) {
      horse.mountT = HUEY_MOUNT_UP;
      horse.mountMax = HUEY_MOUNT_UP;
      horse.y = HUEY_HOVER - 80;
    }
    const mk = mountKind();
    if (!horse.rental) announce(mk === 7 ? "HULL DOWN" : mk === 6 ? "HUEY UP" : mk === 5 ? "VICKERS UP" : mk === 4 ? "LIMBER UP" : mk === 3 ? "THE IRON ROAD" : mk === 2 ? "THE WHITE ROAD" : "THE STEED", 70);
    return true;
  }

  function nearestSolidX(px) {
    const p = overPit(px) || holeAt(px);
    if (!p) return px;
    const right = p.x + p.w + 22;
    if (right < LEVEL_W - 40 && !overPit(right) && !holeAt(right)) return right;
    return Math.max(40, p.x - 22);
  }

  function bailFromHuey() {
    bailT = HUEY_BAIL_T;
    player.vy = -4.8;
    player.vx += (player.facing || 1) * -0.9;
    player.vx = clamp(player.vx, -3.4, 3.4);
    player.onGround = false;
    player.anim = "jump";
    player.invuln = Math.max(player.invuln, HUEY_BAIL_T);
    player.x = nearestSolidX(player.x);
    setSquash(0.88, 1.16);
    hitFreeze(70);
    floatText(player.x, player.y - 40, "BAIL OUT", "#ffe27a");
  }

  function dismountHorse() {
    if (!horse || !isMounted()) return;
    if (horse.kind === 6) bailFromHuey();
    horse.mounted = false;
    horse.mountT = 0;
    horse.facing = player.facing;
    player.invuln = Math.max(player.invuln, 12);
    const vehicle = horse.kind === 4 || horse.kind === 5 || horse.kind === 7;
    if (horse.kind === 6) {
      horse.alive = false;
      return;
    }
    if (vehicle) {
      // GT-19: park the jeep/cart/tank behind Kael so a blade-stance dismount
      // doesn't leave him standing inside the cabin.
      horse.alive = true;
      const face = player.facing || 1;
      const gap = mountParkGap(horse.kind);
      // Keep the now-wider hull on-world: a start-of-era dismount parked the
      // scaled jeep at x=-4, half off the left edge.
      const minX = Math.round(mountDrawW(horse.kind) * ((mountSprite(horse.kind) && mountSprite(horse.kind).anchor) || 0.5) + visPx(8));
      let ahead = false;
      let park = player.x - face * gap;
      if (holeAt(park) || overPit(park) || park < minX) {
        const alt = player.x + face * gap;
        if (!holeAt(alt) && !overPit(alt) && alt >= minX) { park = alt; ahead = true; }
        else park = nearestSolidX(Math.max(minX, park));
      }
      horse.x = park;
      horse.y = floorY(horse.x);
      const clear = player.x + (ahead ? -face : face) * visPx(22);
      if (!holeAt(clear) && !overPit(clear)) player.x = clear;
      floatText(player.x, player.y - 50, "ON FOOT", "#ffe27a");
    } else {
      horse.alive = false;
    }
  }

  function dumpHorse(opts) {
    if (!horse) return;
    const had = horse.mounted || horse.alive || (horse.hp || 0) > 0 || isMounting();
    horse.hp = 0;
    horse.mountT = 0;
    horse.x = player.x;
    horse.y = player.y;
    horse.facing = player.facing;
    horse.mounted = false;
    if (!had) {
      horse.alive = false;
      horse.wreckT = 0;
      return;
    }
    if (opts && opts.silent) {
      horse.alive = false;
      horse.wreckT = 0;
      return;
    }
    horse.alive = true;
    if (horse.kind === 6) {
      bailFromHuey();
      horse.wreckT = HUEY_WRECK;
      horse.vy = 0.85;
      horse.boom = false;
      horse.y = Math.min(player.y, HUEY_HOVER);
      player.invuln = Math.max(player.invuln, HUEY_BAIL_T);
      sparkBurst(horse.x, horse.y - 12, 16, true);
      bumpShake(12);
      announce("BAIL OUT", 70);
      return;
    }
    horse.wreckT = WRECK_T;
    player.invuln = Math.max(player.invuln, 48);
    sparkBurst(player.x, player.y - 18, 22, true);
    coverBurst(player.x, player.y - 10, 1);
    bumpShake(16);
    const wk = mountKind();
    announce(wk === 7 ? "HULL LOST" : wk === 5 ? "THE JEEP BURNS" : wk === 4 ? "THE LIMBER SPLITS" : "THE STEED FALLS", 80);
    floatText(player.x, player.y - 56, "ON FOOT", "#ffe27a");
  }

  function updateMount() {
    if (!horse) return;
    if (horse.mountT > 0) {
      horse.mountT--;
      horse.facing = player.facing;
      if (horse.kind === 6) {
        const max = horse.mountMax || HUEY_MOUNT_UP;
        const t = 1 - horse.mountT / max;
        horse.x = player.x;
        horse.y = HUEY_HOVER - (1 - t) * 80;
        player.y = GROUND + (HUEY_HOVER - GROUND) * Math.min(1, t);
        player.vy = 0;
        player.onGround = false;
      } else {
        horse.x = player.x;
        horse.y = player.y;
      }
      if (horse.mountT === 0) seatMount();
    }
    if (horse.wreckT > 0) {
      horse.wreckT--;
      if (horse.kind === 6) {
        const slow = bailT > 0 ? 0.4 : 1;
        horse.vy = (horse.vy || 0.8) + GRAVITY * 0.9 * slow;
        horse.x += (horse.facing || 1) * 0.85 * slow;
        horse.y += horse.vy;
        if (horse.y >= GROUND) {
          horse.y = GROUND;
          horse.vy = 0;
          if (!horse.boom) {
            horse.boom = true;
            sparkBurst(horse.x, GROUND - 10, 28, true);
            coverBurst(horse.x, GROUND - 8, 1);
            bumpShake(20);
            sfx("hit");
            announce("THE HUEY BURNS", 70);
          }
        } else if (time % 2 === 0) {
          sparkBurst(horse.x + rand(-12, 12), horse.y - rand(4, 18), 5, true);
        }
      } else if (time % 2 === 0) {
        sparkBurst(horse.x + rand(-10, 10), horse.y - rand(6, 22), 4, true);
      }
      if (horse.wreckT === 0) {
        horse.alive = false;
        horse.mounted = false;
        horse.hp = 0;
      }
    }
  }

  function overPit(px, inset) {
    const pad = inset == null ? 4 : inset;
    for (const p of pits) {
      if (px > p.x + pad && px < p.x + p.w - pad) return p;
    }
    return null;
  }

  function approach(cur, target, rate) {
    const d = rate * PHYS.dt;
    if (cur < target) return Math.min(target, cur + d);
    return Math.max(target, cur - d);
  }

  function tickMountFeel() {
    if (!horse || !isMounted()) return;
    if (horse.kind === 5) {
      const lift = slopeLift(player.x);
      const dLift = lift - (horse.prevLift == null ? lift : horse.prevLift);
      horse.prevLift = lift;
      horse.suspY = horse.suspY || 0;
      horse.suspV = (horse.suspV || 0) - horse.suspY * 0.22 - (horse.suspV || 0) * 0.28 + dLift * 0.9;
      horse.suspY = clamp(horse.suspY + horse.suspV, -7, 8);
      const ax = player.vx - (horse.prevVx || 0);
      horse.prevVx = player.vx;
      const fwd = ax * (player.facing || 1);
      horse.tilt = (horse.tilt || 0) + ((-fwd * 0.16) - (horse.tilt || 0)) * 0.24;
      if (player.onGround && Math.abs(player.vx) > 1.15 && !perfLow && time % 2 === 0) {
        spawnRooster(player.x, player.y, player.facing);
      }
    } else if (horse.kind === 6) {
      const fwd = clamp((player.vx || 0) / 2.85, -1, 1) * (player.facing || 1);
      horse.tilt = (horse.tilt || 0) + (fwd * 0.22 - (horse.tilt || 0)) * 0.14;
      horse.bob = Math.sin(time * 0.11) * 2.2 + Math.sin(time * 0.19) * 0.95;
    }
  }

  function holeAt(px) {
    const p = overPit(px);
    if (!p) return null;
    for (const L of ledges) {
      if (L.gone) continue;
      const top = L.y + (L.fall || 0);
      if (px >= L.x && px <= L.x + L.w && top >= GROUND - 10) return null;
    }
    return p;
  }

  function pitLip(p, fromX) {
    return fromX <= p.x + p.w * 0.5 ? p.x + 8 : p.x + p.w - 8;
  }

  function gaitFrom(t) {
    const p = (t || 0) * 0.19;
    const swing = Math.sin(p);
    const plant = Math.abs(Math.cos(p));
    return { p, swing, plant, step: swing >= 0 };
  }

  function strideOf(spr) {
    if (!spr || !spr.canvas) return spr;
    if (spr.stride) return spr.stride;
    const w = spr.w, h = spr.h;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const x = c.getContext("2d");
    const split = Math.max(4, (h * 0.56) | 0);
    const shift = Math.max(2, Math.round(w * 0.09));
    x.drawImage(spr.canvas, 0, 0, w, split, 0, 0, w, split);
    x.drawImage(spr.canvas, 0, split, w, h - split, -shift, split, w, h - split);
    spr.stride = { canvas: c, w, h, anchor: spr.anchor };
    return spr.stride;
  }

  function usesStride(type) {
    return type !== "gate" && type !== "mgnest" && type !== "armorcar" && type !== "ifv" && type !== "elephant" && type !== "colonel";
  }

  function foeSolid(e) {
    if (!e || e.hp <= 0 || e.deadT > 0) return false;
    if (e.type === "gate") return false;
    if (e.ledge) return false;
    if (!onFloor(e) && (e.y || 0) < GROUND - 18) return false;
    return true;
  }

  function addLunge(amt) {
    const nx = player.x + player.facing * amt * 4;
    if (player.onGround && holeAt(nx) && !holeAt(player.x)) return;
    player.vx += player.facing * amt;
  }

  function stopOnFoes(prevX) {
    if (isMounted() || player.hurtT > 0 || player.deadT > 0) return;
    if (!player.onGround) return;
    const pw = player.rolling ? 8 : Math.max(8, player.w * 0.45);
    for (const e of enemies) {
      if (!foeSolid(e)) continue;
      if (Math.abs((e.y || GROUND) - player.y) > 28) continue;
      const hw = Math.max(12, (e.w || 18) * 0.5);
      if (player.x + pw <= e.x - hw || player.x - pw >= e.x + hw) continue;
      const nx = prevX <= e.x ? e.x - hw - pw - 0.05 : e.x + hw + pw + 0.05;
      player.x = holeAt(nx) && !holeAt(prevX) ? prevX : nx;
      player.vx = 0;
      if (player.rolling) {
        player.rollT = 0;
        player.rolling = false;
        player.h = 40;
        player.rollCd = 12;
      }
    }
  }

  function holdAtPit(prevX) {
    if (player.hurtT > 0 || player.deadT > 0) return;
    if (!player.onGround) return;
    const hold = player.attacking || (player.struckT || 0) > 0;
    if (!hold) return;
    if (!holeAt(player.x) || holeAt(prevX)) return;
    const p = holeAt(player.x);
    player.x = pitLip(p, prevX);
    player.vx = 0;
    if (player.rolling) {
      player.rollT = 0;
      player.rolling = false;
      player.h = 40;
      player.rollCd = 12;
    }
  }

  function plantOnHit(e) {
    if (!e || isMounted() || player.hurtT > 0 || !player.onGround) return;
    const hw = Math.max(12, (e.w || 18) * 0.5);
    const pw = Math.max(8, player.w * 0.45);
    const face = player.x <= e.x ? e.x - hw - pw : e.x + hw + pw;
    // v8: only push out of an overlap (never pull Kael onto the foe) and keep some momentum, so strings cut through a pack
    if (Math.abs(player.x - e.x) < hw + pw) {
      if (!holeAt(face)) player.x = face;
      else if (!holeAt(player.x)) { /* stay */ }
      else player.x = pitLip(holeAt(face) || holeAt(player.x), player.x);
    }
    player.vx *= 0.45;
    player.struckT = 18;
  }

  function slopeLift(px) {
    let lift = 0;
    for (const s of slopes) {
      if (px <= s.x || px >= s.x + s.w) continue;
      const t = (px - s.x) / s.w;
      lift = Math.max(lift, s.rise * Math.sin(t * Math.PI));
    }
    return lift;
  }

  function floorY(px) {
    return GROUND - slopeLift(px);
  }

  function landed(ent, floor) {
    if (ent.y >= floor || (ent.vy >= 0 && ent.vy < 4.5 && ent.y >= floor - 12)) {
      ent.y = floor;
      ent.vy = 0;
      return true;
    }
    return false;
  }

  function onFloor(e) {
    return Math.abs(e.y - floorY(e.x)) < 10;
  }

  function snapOffHole(e) {
    if (!onFloor(e) || e.ledge) return;
    const p = holeAt(e.x);
    if (!p) return;
    e.x = pitLip(p, e.x);
    e.vx = 0;
    e.vy = 0;
    e.y = floorY(e.x);
  }

  function crowdApart(e) {
    if (!onFloor(e) || e.ledge) return;
    const minGap = Math.max(24, e.w * 0.7 + 10);
    for (const n of enemies) {
      if (n === e || n.hp <= 0 || n.deadT > 0 || n.ledge) continue;
      if (!onFloor(n)) continue;
      if (n.type === "gate" || n.type === "mgnest") continue;
      const d = e.x - n.x;
      const gap = Math.abs(d);
      if (gap > minGap) continue;
      const push = gap < 1 ? 0.7 : (minGap - gap) * 0.2;
      const bias = d > 0 || (gap < 1 && enemies.indexOf(e) > enemies.indexOf(n));
      const nx = e.x + (bias ? push : -push);
      if (!holeAt(nx) && !holeAt(nx + (bias ? 8 : -8))) e.x = nx;
    }
  }

  function steerAwayFromHoles(e) {
    if (e.ledge || e.type === "gate" || e.type === "mgnest" || e.type === "archer" || e.type === "colonel" || e.type === "cadre") return;
    if (!onFloor(e)) return;
    snapOffHole(e);
    const lookDir = e.vx > 0.04 ? 1 : e.vx < -0.04 ? -1 : 0;
    if (lookDir !== 0) {
      const spd = diffCfg().spd;
      const ahead = e.x + lookDir * (Math.max(12, e.w * 0.5) + 10);
      const p = holeAt(ahead) || holeAt(e.x + e.vx * spd);
      if (p) {
        const lip = pitLip(p, e.x);
        const leftSide = e.x <= p.x + p.w * 0.5;
        const mates = [];
        for (const n of enemies) {
          if (n.hp <= 0 || n.deadT > 0 || n.ledge) continue;
          if (n.type === "gate" || n.type === "mgnest" || n.type === "archer") continue;
          if (!onFloor(n)) continue;
          if ((n.x <= p.x + p.w * 0.5) !== leftSide) continue;
          if (Math.abs(n.x - lip) > 200) continue;
          mates.push(n);
        }
        mates.sort((a, b) => Math.abs(a.x - lip) - Math.abs(b.x - lip));
        let rank = 0;
        for (let i = 0; i < mates.length; i++) if (mates[i] === e) rank = i;
        const crowd = mates.length;
        const slot = (crowd <= 1 ? 16 : 42) + rank * 40;
        const dist = Math.abs(e.x - lip);
        const toward = (lip - e.x) * lookDir > 0;
        if (toward) {
          if (dist <= slot) {
            e.vx = 0;
            if (e.state === "charge") {
              e.state = "idle";
              e.charge = 0;
              e.cd = Math.max(e.cd || 0, 24);
            }
          }
          if (dist < slot - 12) e.vx = e.x < lip ? -0.65 : 0.65;
        }
        if (crowd > 1) e.vx += Math.sin(time * 0.06 + e.x * 0.03) * (rank === 0 ? 0.08 : 0.35);
      }
    }
    crowdApart(e);
    snapOffHole(e);
  }

  function standY(px, py, pvy, pitInset) {
    let y = floorY(px);
    let onLedge = false;
    for (const L of ledges) {
      if (L.gone) continue;
      const top = L.y + (L.fall || 0);
      if (px >= L.x && px <= L.x + L.w) {
        if (py <= top + 12 && pvy >= -0.2) {
          y = Math.min(y, top);
          onLedge = true;
        }
      }
    }
    if (!onLedge && overPit(px, pitInset) && y >= GROUND) return VH + 90;
    return y;
  }

  function cornerCorrect() {
    if (player.deadT > 0) return;
    const flying = isMounted() && isHuey();
    if (flying || isMounting()) return;
    const n = PHYS.cornerNudge;
    const head = player.y - player.h;
    for (const L of ledges) {
      if (L.gone) continue;
      const top = L.y + (L.fall || 0);
      const left = L.x;
      const right = L.x + L.w;
      if (player.vy < 0 && head < top + 8 && player.y > top - 6) {
        const pastL = player.x + 8 - left;
        const pastR = right - (player.x - 8);
        if (pastL > 0 && pastL <= n && player.x < left + n) {
          player.x -= pastL;
          continue;
        }
        if (pastR > 0 && pastR <= n && player.x > right - n) {
          player.x += pastR;
          continue;
        }
      }
      if (player.y > top + 16 || player.y < top - 22) continue;
      if (player.x >= left && player.x <= right) continue;
      if (player.x < left && left - player.x <= n) player.x = left + 0.5;
      else if (player.x > right && player.x - right <= n) player.x = right - 0.5;
    }
  }

  function updateLedges() {
    for (const L of ledges) {
      if (L.gone) continue;
      if (L.moveAmp) {
        L.lastX = L.x;
        L.x = L.ox + Math.sin(time * L.moveSpd) * L.moveAmp;
        if (player.onGround && player.x >= Math.min(L.lastX, L.x) - 2 && player.x <= Math.max(L.lastX, L.x) + L.w + 2 && Math.abs(player.y - (L.y + (L.fall || 0))) < 4) {
          player.x += L.x - L.lastX;
        }
      }
      if (L.fragile) {
        const on = player.onGround && player.x >= L.x && player.x <= L.x + L.w && Math.abs(player.y - (L.y + (L.fall || 0))) < 5;
        if (on) L.shakeT = (L.shakeT || 0) + 1;
        else if ((L.shakeT || 0) > 0 && !L.fall) L.shakeT = Math.max(0, L.shakeT - 0.4);
        if (L.shakeT > 16 && !L.fall) {
          L.fall = 0.4;
          floatText(L.x + L.w / 2, L.y - 12, "CRACKS", "#d23a3a");
          if (player.onGround && player.x >= L.x && player.x <= L.x + L.w) player.coyoteMs = PHYS.coyoteMs;
        }
        if (L.fall) {
          L.fall += 0.55;
          if (L.y + L.fall > VH + 20) L.gone = true;
        }
      }
    }
  }

  function faceNearest() {
    let best = null;
    let bestD = 110;
    for (const e of enemies) {
      if (e.hp <= 0 || e.deadT > 0) continue;
      const d = Math.abs(e.x - player.x);
      if (d < bestD) { bestD = d; best = e; }
    }
    if (best) player.facing = best.x >= player.x ? 1 : -1;
  }

  function startAttack(kind, combo) {
    if (kind === "light" && combo === 1 && meleeNow()) {
      showTip("combo", touchWords() ? "TAP LIGHT THREE TIMES  \u00b7  LIGHT, LIGHT, HEAVY = MEGA" : "J J J = COMBO  \u00b7  J, J, K = MEGA");
    }
    if (kind === "light" && combo === 2) {
      showTip("mega", touchWords() ? "NOW HEAVY  \u00b7  LIGHT, LIGHT, HEAVY = MEGA" : "NOW K / X  \u00b7  LIGHT, LIGHT, HEAVY = MEGA");
    }
    if (!wantLeft() && !wantRight()) faceNearest();
    player.attacking = true;
    player.kind = kind;
    player.combo = combo;
    player.phase = "wu";
    player.phaseT = 0;
    player.buffer = false;
    player.swingId += 1;
    player.vx *= 0.3;
    sfx("swing");
    if (kind === "heavy") {
      player.heavyCd = Math.round(heavyMove().cd * diffCfg().cd);
    } else if (kind === "mega") {
      const spec = megaMove();
      player.heavyCd = Math.round((spec.cd || 96) * diffCfg().cd);
      player.combo = 3;
      brassSting();
      if (spec.special) {
        const call = ROH.BLADES[spec.blade].call;
        announce(call, 80);
        floatText(player.x, player.y - player.h - 12, call, spec.special === "timecut" ? "#d9ccff" : "#ffe27a");
        player.invuln = Math.max(player.invuln || 0, 18);
        if (spec.special === "iai") addLunge(4.2);
        else { addLunge(2.4); slowmo = Math.max(slowmo, 400); }
        bumpShake(8);
        addScore(120);
      } else {
        announce("MEGA", 70);
        floatText(player.x, player.y - player.h - 12, "MEGA", "#ffe27a");
        addLunge(2.6);
        addScore(80);
      }
      setSquash(1.14, 0.88);
    } else if (kind === "dash") {
      floatText(player.x, player.y - player.h - 12, "DASH CUT", "#fff6c8");
      addLunge(3.2);
      setSquash(1.16, 0.86);
      addScore(30);
    } else {
      if (meleeNow()) setSquash(combo >= 3 ? 1.1 : combo === 2 ? 0.95 : 1.06, combo >= 3 ? 0.9 : combo === 2 ? 1.06 : 0.95);
      addLunge(combo >= 3 ? 2.0 : 0.7);
      if (combo >= 3) {
        announce("OVERHEAD", 54);
        floatText(player.x, player.y - player.h - 12, "OVERHEAD", "#fff6c8");
        addScore(40);
      }
    }
  }

  const dashSpecs = new WeakMap();
  function dashSpec() {
    const h = heavyMove();
    let d = dashSpecs.get(h);
    if (!d) { d = Object.assign({}, h, { wu: 2, rec: Math.max(8, (h.rec || 18) - 8), dash: true }); delete d.cd; dashSpecs.set(h, d); }
    return d;
  }
  function currentSpec() {
    if (player.kind === "dash") return dashSpec();
    if (player.kind === "mega") return megaMove();
    if (player.kind === "heavy") return heavyMove();
    return lightMoves()[Math.max(0, player.combo - 1)] || lightMoves()[0];
  }

  function isLightRec() {
    return !!(player.attacking && player.kind === "light" && player.phase === "rec");
  }

  function cancelLightRec() {
    if (!isLightRec()) return false;
    player.attacking = false;
    player.kind = null;
    player.combo = 0;
    player.phase = null;
    player.phaseT = 0;
    player.buffer = false;
    player.shotQueued = false;
    player.inputBuf = null;
    player.inputBufMs = 0;
    return true;
  }

  function queueStrike(name) {
    player.inputBuf = name;
    player.inputBufMs = COMBO_BUF_MS;
  }

  function applyQueuedStrike() {
    const name = player.inputBuf;
    if (!name || (player.inputBufMs || 0) <= 0) return;
    if (player.rolling || isMounting() || player.hurtT > 0) return;
    if (!player.attacking) {
      if (name === "light") {
        startAttack("light", 1);
        player.inputBuf = null;
        player.inputBufMs = 0;
      } else if (name === "heavy" && player.heavyCd === 0) {
        startAttack("heavy", 0);
        player.inputBuf = null;
        player.inputBufMs = 0;
      }
      return;
    }
    if (player.kind !== "light") return;
    if (name === "light" && player.combo < 3) {
      if (player.buffer !== "mega") player.buffer = "light";
      player.inputBuf = null;
      player.inputBufMs = 0;
    } else if (name === "heavy" && player.combo === 2 && player.heavyCd === 0) {
      player.buffer = "mega";
      player.inputBuf = null;
      player.inputBufMs = 0;
    }
  }

  function tickQueuedStrike() {
    applyQueuedStrike();
    if (!player.inputBuf) return;
    const hold = player.attacking && player.kind === "light" && (player.phase === "active" || player.phase === "rec");
    if (hold) return;
    player.inputBufMs = Math.max(0, (player.inputBufMs || 0) - TICK_MS);
    if (player.inputBufMs === 0) player.inputBuf = null;
  }

  function isAimLate(e) {
    return !!(e && e.state === "flash" && e.aim && (e.flashT || 0) * TICK_MS <= AIM_LATE_MS);
  }

  function tickAimTells() {
    for (const e of enemies) {
      if (e.hp <= 0 || e.deadT > 0) {
        e.aimCue = false;
        continue;
      }
      if (e.aim && e.state === "flash" && !e.tipSeen) {
        e.tipSeen = true;
        if (isGoldAim(e.aim)) showTip("aimGold", "GOLD LINE  \u00b7  JUMP OVER IT");
        else if (firearmEra()) showTip("aimRedDuck", "RED LINE  \u00b7  DUCK UNDER IT");
        else showTip("aimRed", "RED LINE  \u00b7  ROLL THROUGH IT");
      }
      const late = isAimLate(e);
      if (late && !e.aimCue) {
        e.aimCue = true;
        sfx(isGoldAim(e.aim) ? "aimGold" : "aimRed");
      } else if (!late) e.aimCue = false;
    }
  }

  function wantLeft() { return keys.has("ArrowLeft") || keys.has("KeyA") || pad.left || gp.left; }
  function wantRight() { return keys.has("ArrowRight") || keys.has("KeyD") || pad.right || gp.right; }
  function wantJump() { return keys.has("ArrowUp") || keys.has("KeyW") || pad.jump || gp.jump; }
  function wantBlock() { return keys.has("KeyL") || keys.has("KeyC") || pad.block || gp.block; }

  function consumeTap(name) {
    if (tap[name]) { tap[name] = false; return true; }
    return false;
  }

  function trampleEnemies() {
    if (!isMounted()) return;
    const hb = { x: player.x - 28, y: player.y - 28, w: 56, h: 28 };
    for (const e of enemies) {
      if (e.hp <= 0 || e.deadT > 0) continue;
      if (e.type !== "legionary" && e.type !== "archer" && e.type !== "manatarms" && e.type !== "crossbow" && e.type !== "knight" && e.type !== "lineinf" && e.type !== "lancer" && e.type !== "rifleinf" && e.type !== "duneinf" && e.type !== "raptor" && e.type !== "modinf" && e.type !== "javelin" && e.type !== "pilum" && e.type !== "arbalist" && e.type !== "voltigeur" && e.type !== "sniper" && e.type !== "marksman" && e.type !== "nva" && e.type !== "vc") continue;
      if (e.trampleCd > 0) { e.trampleCd--; continue; }
      const box = bodyBox(e);
      if (!aabb(hb.x, hb.y, hb.w, hb.h, box.x, box.y, box.w, box.h)) continue;
      if (Math.abs(player.vx) < (era === 3 ? 0.7 : 0.85)) continue;
      e.trampleCd = 20;
      e.hp -= progress.dealDamage(era === 3 && e.type === "knight" ? 18 : 12);
      e.hurtT = 10;
      e.stunT = e.type === "knight" ? 70 : 40;
      e.vx = player.facing * (e.type === "knight" ? 4.6 : 3.2);
      e.vy = -1.6;
      if (e.type === "knight") floatText(e.x, e.y - e.h - 8, "PLATE YIELDS", "#ffe27a");
      sparkBurst(e.x, e.y - 18, 10, true);
      bloodBurst(e.x, e.y - 16, player.facing, 8, e.hp <= 0);
      sfx("hit");
      if (e.hp <= 0) killEnemy(e);
    }
    player.trampling = (player.trampling - 1) | 0;
  }

  window.addEventListener("keydown", (e) => {
    if (rotHeld && (e.code === "Enter" || e.code === "NumpadEnter" || e.code === "Space")) {
      e.preventDefault();
      rotRelease(true);
      return;
    }
    if (e.target && e.target.closest && e.target.closest("input, textarea")) return;
    if (mode === "cliffs") {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
      if (!e.repeat && e.code === "KeyM") toggleMute();
      return;
    }
    if (mode === "bind") {
      e.preventDefault();
      return;
    }
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (mode === "intro") {
      skipIntro();
      e.preventDefault();
      return;
    }
    if (!keys.has(e.code)) {
      if ((e.code === "F3" || e.code === "Backquote") && devTools()) {
        e.preventDefault();
        toggleRpgDebug();
      }
      if (e.code === "KeyJ" || e.code === "KeyZ") tap.light = true;
      if (e.code === "KeyK" || e.code === "KeyX") tap.heavy = true;
      if (e.code === "ArrowUp" || e.code === "KeyW") tap.jump = true;
      if (e.code === "ArrowDown" || e.code === "KeyS") tap.roll = true;
      if (e.code === "Space") tap.mount = true;
      if (e.code === "Enter" && mode === "title") {
        if (nameGateOpen()) return;
        requestFirstRun(() => begin(true));
      }
      if (e.code === "Escape") togglePause();
      if (e.code === "KeyM") toggleMute();
      if (e.code === "KeyH") toggleKeys();
      if (e.code === "KeyQ") usePotion();
      if (e.code === "KeyB" && mode === "play") toggleBlade();
    }
    keys.add(e.code);
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));

  function bindTouch() {
    const root = document.getElementById("touch");
    if (!root) return;
    const held = new Map();
    let movePtr = null;
    function flagsFor(act) {
      return {
        left: act === "left" || act === "jump-left" || act === "roll-left",
        right: act === "right" || act === "jump-right" || act === "roll-right",
        jump: act === "jump" || act === "jump-left" || act === "jump-right",
        roll: act === "roll" || act === "roll-left" || act === "roll-right",
        light: act === "light",
        heavy: act === "heavy",
        block: act === "block",
        mount: act === "mount",
      };
    }
    function syncPad() {
      const next = { left: false, right: false, jump: false, light: false, heavy: false, block: false, mount: false, roll: false };
      held.forEach((rec) => {
        if (!rec || !rec.act || rec.act === "neutral") return;
        const f = flagsFor(rec.act);
        Object.keys(f).forEach((k) => { if (f[k]) next[k] = true; });
      });
      if (next.jump && !pad.jump) tap.jump = true;
      if (next.roll && !pad.roll) tap.roll = true;
      if (next.light && !pad.light) tap.light = true;
      if (next.heavy && !pad.heavy) tap.heavy = true;
      if (next.mount && !pad.mount) tap.mount = true;
      pad.left = next.left;
      pad.right = next.right;
      pad.jump = next.jump;
      pad.roll = next.roll;
      pad.light = next.light;
      pad.heavy = next.heavy;
      pad.block = next.block;
      pad.mount = next.mount;
    }
    function markHeld(btn, on) {
      if (btn) btn.classList.toggle("held", !!on);
    }
    function press(id, rec) {
      const old = held.get(id);
      if (old && old.btn && old.btn !== rec.btn) markHeld(old.btn, false);
      held.set(id, rec);
      markHeld(rec.btn, true);
      syncPad();
    }
    function release(id) {
      const rec = held.get(id);
      if (!rec) return;
      markHeld(rec.btn, false);
      held.delete(id);
      if (movePtr === id) movePtr = null;
      syncPad();
    }
    // GT-14: the stage is turned 90° in force-land, so a press measured in screen space came out a
    // quarter-turn off (▲ jump read as walk, ► forward read as ▼ roll). Undo the stage turn first.
    function stageTurn() {
      if (!document.documentElement.classList.contains("force-land")) return 0;
      const st = document.getElementById("stage");
      try {
        const m = new DOMMatrixReadOnly(getComputedStyle(st).transform);
        return Math.atan2(m.b, m.a);
      } catch (err) { return Math.PI / 2; }
    }
    function moveSector(padEl, x, y) {
      const r = padEl.getBoundingClientRect();
      let dx = x - (r.left + r.width * 0.5);
      let dy = y - (r.top + r.height * 0.5);
      const turn = stageTurn();
      if (turn) {
        const c = Math.cos(turn);
        const s = Math.sin(turn);
        const lx = dx * c + dy * s;
        const ly = -dx * s + dy * c;
        dx = lx;
        dy = ly;
      }
      const dist = Math.hypot(dx, dy);
      const rad = r.width * 0.5;
      if (dist < rad * 0.16) return "neutral";
      let deg = Math.atan2(-dy, dx) * 180 / Math.PI;
      if (deg < 0) deg += 360;
      const i = Math.round(deg / 45) % 8;
      return ["right", "jump-right", "jump", "jump-left", "left", "roll-left", "roll", "roll-right"][i];
    }
    function pressMove(padEl, id, x, y) {
      const act = moveSector(padEl, x, y);
      const old = held.get(id);
      if (!act || act === "neutral") {
        if (old && old.btn) markHeld(old.btn, false);
        held.set(id, { kind: "move", el: padEl, btn: null, act: "neutral" });
        syncPad();
        return;
      }
      const btn = padEl.querySelector('[data-act="' + act + '"]');
      press(id, { kind: "move", el: padEl, btn, act });
    }
    function pressAct(btn, id) {
      if (!btn) return;
      press(id, { kind: "act", el: btn, btn, act: btn.dataset.act });
    }
    function onDown(e) {
      const t = e.target;
      if (!t || !t.closest) return;
      const movePad = t.closest(".move-pad");
      const btn = t.closest("[data-act]");
      if (!movePad && !btn) return;
      e.preventDefault();
      e.stopPropagation();
      if (mode === "intro") { skipIntro(); return; }
      const act = btn && btn.dataset && btn.dataset.act;
      if (act === "pause") { togglePause(); return; }
      if (act === "mute") { toggleMute(); return; }
      if (movePad) {
        if (movePtr != null && movePtr !== e.pointerId) return;
        movePtr = e.pointerId;
        pressMove(movePad, e.pointerId, e.clientX, e.clientY);
        return;
      }
      pressAct(btn, e.pointerId);
    }
    function onMove(e) {
      const rec = held.get(e.pointerId);
      if (!rec) return;
      e.preventDefault();
      if (rec.kind === "move") {
        pressMove(rec.el, e.pointerId, e.clientX, e.clientY);
        return;
      }
      if (rec.kind === "act" && rec.el && rec.el.closest && rec.el.closest(".atk-pad")) {
        const hit = document.elementFromPoint(e.clientX, e.clientY);
        const next = hit && hit.closest ? hit.closest(".atk-pad [data-act]") : null;
        if (next && next !== rec.btn) pressAct(next, e.pointerId);
      }
    }
    function onUp(e) {
      if (!held.has(e.pointerId)) return;
      e.preventDefault();
      release(e.pointerId);
    }
    const opts = { capture: true, passive: false };
    root.addEventListener("pointerdown", onDown, opts);
    window.addEventListener("pointermove", onMove, opts);
    window.addEventListener("pointerup", onUp, opts);
    window.addEventListener("pointercancel", onUp, opts);
    root.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  let playTouchOn = false;
  let playTouchSig = "";
  function refreshPlayTouchIfChanged() {
    const lit = !!(horse && (horse.mounted || (horse.hp || 0) >= horse.maxHp));
    const charge = horse && horse.maxHp ? Math.round(((horse.hp || 0) / horse.maxHp) * 10) : -1;
    const sig = mode + "|" + lit + "|" + charge + "|" + !!(horse && horse.mounted) + "|" + keysOn + "|" + era + "|" + (scene || "") + "|" + isTouchHud();
    if (sig === playTouchSig) return;
    playTouchSig = sig;
    refreshPlayTouch();
  }

  function refreshPlayTouch() {
    const st = document.getElementById("stage");
    if (st) st.classList.toggle("play-touch", mode === "play" || mode === "intro" || mode === "pause");
    // v7: paused, the pads hide so only the pause card shows (the II button stays to resume).
    if (st) st.classList.toggle("paused", mode === "pause");
    if (st) st.classList.toggle("wpn-armed", !!armedWeapon());
    playTouchOn = !!(st && st.classList.contains("play-touch"));
    const mountBtn = document.querySelector(".atk-pad [data-act='mount']");
    if (mountBtn) {
      const riding = !!(horse && horse.mounted);
      const full = !!(horse && !riding && (horse.hp || 0) >= horse.maxHp);
      mountBtn.classList.toggle("ready", full);
      mountBtn.classList.toggle("riding", riding);
      mountBtn.classList.toggle("none", !horse);
      const fill = horse && horse.maxHp ? Math.max(0, Math.min(1, (horse.hp || 0) / horse.maxHp)) : 0;
      mountBtn.style.setProperty("--charge", Math.round(fill * 100) + "%");
      const name = mountName(horse ? mountKind() : era);
      const word = riding ? (horse.kind === 6 ? "BAIL" : "EXIT") : name;
      const label = mountBtn.querySelector(".mount-word");
      if (label && label.textContent !== word) label.textContent = word;
      mountBtn.setAttribute("aria-label", riding ? (horse.kind === 6 ? "Bail out" : "Dismount") : (full ? "Call the " + name.toLowerCase() : name.toLowerCase() + " charging"));
    }
    refreshKeys();
  }

  function isTouchHud() {
    const st = document.getElementById("stage");
    return !!(st && st.classList.contains("show-touch"));
  }

  function refreshKeys() {
    const st = document.getElementById("stage");
    const play = mode === "play" || mode === "intro" || mode === "pause";
    const touch = isTouchHud();
    if (st) {
      st.classList.toggle("show-keys", play && keysOn && !touch);
      st.classList.toggle("keys-off", play && !keysOn && !touch);
    }
    const pauseBtn = document.getElementById("btn-pause-keys");
    if (pauseBtn) pauseBtn.textContent = keysOn ? "KEYS ON" : "KEYS OFF";
    const line = document.querySelector("#keys p");
    if (line) {
      const down = firearmEra() ? "DUCK" : "ROLL";
      const html = "<b>A D</b> MOVE <b>W</b> JUMP <b>S</b> " + down + " <b>J</b> LIGHT <b>K</b> HEAVY <b>L</b> GUARD <b>SPACE</b> MOUNT <b>ESC</b> PAUSE";
      if (line.dataset.down !== down) {
        line.innerHTML = html;
        line.dataset.down = down;
      }
    }
    const duckWord = firearmEra() ? "Duck" : "Roll";
    document.querySelectorAll(".move-pad [data-act='roll'], .move-pad [data-act='roll-left'], .move-pad [data-act='roll-right']").forEach((btn) => {
      const act = btn.dataset.act;
      btn.setAttribute("aria-label", act === "roll-left" ? duckWord + " left" : act === "roll-right" ? duckWord + " right" : duckWord);
    });
  }

  function toggleKeys() {
    keysOn = !keysOn;
    persistSave();
    refreshKeys();
  }

  function refreshRpgDebug() {
    const panel = document.getElementById("rpg-debug");
    const stats = document.getElementById("rpg-debug-stats");
    if (!panel || !stats) return;
    panel.classList.toggle("open", rpgDebugOn);
    panel.setAttribute("aria-hidden", rpgDebugOn ? "false" : "true");
    if (!rpgDebugOn) return;
    const s = progress.shop || {};
    const xpLine = progress.level >= ROH.MAX_LEVEL
      ? "XP MAX"
      : "XP " + progress.currentXP + " / " + progress.xpToNextLevel;
    stats.textContent = [
      "LV " + progress.level + "   " + xpLine,
      "HP " + player.hp + " / " + progress.maxHealth,
      "ATK " + progress.attackPower.toFixed(3) + "   DR " + (progress.damageReduction * 100).toFixed(1) + "%",
      "SHOP  HP+" + Math.round(s.bonusMaxHealth || 0) + "  ATK+" + (s.bonusAttack || 0).toFixed(2) + "  DR+" + Math.round((s.bonusDamageReduction || 0) * 100) + "%  XP+" + Math.round((s.bonusXPPercent || 0) * 100) + "%",
      "GEAR  " + (inventory.equipment.weapon ? "SWORD" : "-") + "  " + (inventory.equipment.armor ? "ARMOR" : "-") + "  " + (inventory.equipment.accessory ? "MEDAL" : "-"),
      "POT " + inventory.getQuantity("health_potion_small") + "   RAGE " + inventory.getQuantity("rage_tonic") + "   DIFF " + difficulty,
    ].join("\n");
    const inp = document.getElementById("rpg-debug-lv");
    if (inp && document.activeElement !== inp) inp.value = String(progress.level);
  }

  function toggleRpgDebug() {
    if (!devTools()) { rpgDebugOn = false; return; }
    rpgDebugOn = !rpgDebugOn;
    refreshRpgDebug();
  }

  function setProgressLevel(n) {
    const keep = progress.toJSON();
    progress.load({ level: n, xp: 0, shop: keep.shop });
    player.hp = progress.fill();
    persistSave();
    refreshRpgDebug();
    announce("LEVEL " + progress.level, 70);
    return progress.level;
  }

  function bindRpgDebug() {
    const panel = document.getElementById("rpg-debug");
    if (!panel) return;
    panel.addEventListener("pointerdown", (e) => e.stopPropagation());
    panel.addEventListener("click", (e) => e.stopPropagation());
    panel.querySelectorAll("[data-lv]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        setProgressLevel(parseInt(btn.getAttribute("data-lv"), 10));
      });
    });
    const form = document.getElementById("rpg-debug-form");
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const inp = document.getElementById("rpg-debug-lv");
        const n = inp ? parseInt(inp.value, 10) : 1;
        setProgressLevel(n);
      });
    }
    panel.querySelectorAll("[data-inv]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const act = btn.getAttribute("data-inv");
        if (act === "add-pot") inventory.addItem("health_potion_small", 1);
        else if (act === "use-pot") usePotion();
        else if (act === "sword") {
          if (inventory.equipment.weapon) inventory.unequip("weapon");
          else {
            if (!inventory.hasItem("iron_sword")) inventory.addItem("iron_sword", 1);
            inventory.equip("iron_sword");
          }
          player.hp = progress.currentHealth;
        }
        persistSave();
        refreshRpgDebug();
      });
    });
  }

  function usePotion() {
    if (mode !== "play" && mode !== "pause") return false;
    const id = inventory.getQuantity("health_potion_small") > 0
      ? "health_potion_small"
      : (inventory.getQuantity("health_potion_large") > 0 ? "health_potion_large" : null);
    if (!id) {
      if (mode === "play") floatText(player.x, player.y - 48, "NO POTION", "#e8d48a");
      return false;
    }
    const before = progress.currentHealth;
    if (!inventory.useItem(id)) return false;
    player.hp = progress.currentHealth;
    persistSave();
    const healed = Math.max(0, progress.currentHealth - before);
    floatText(player.x, player.y - 52, healed > 0 ? "+" + healed + " HP" : "FULL", "#d23a3a");
    refreshRpgDebug();
    return true;
  }

  function refreshDiff() {
    document.querySelectorAll("[data-diff]").forEach((btn) => {
      const id = btn.getAttribute("data-diff");
      btn.classList.toggle("on", id === difficulty);
      if (id === "insane") {
        btn.disabled = !insaneUnlocked;
        btn.textContent = insaneUnlocked ? "INSANE" : "??????";
        btn.setAttribute("aria-label", insaneUnlocked ? "Insane difficulty" : "Locked. Beat Hard to unlock.");
      }
    });
  }

  function setDifficulty(id) {
    if (!DIFF[id]) return;
    if (id === "insane" && !insaneUnlocked) return;
    difficulty = id;
    const d = diffCfg();
    maxLives = d.cap;
    persistSave();
    refreshDiff();
  }

  function pausePlay() {
    if (mode === "play") {
      mode = "pause";
      show(screens.pause);
      refreshPlayTouch();
      refreshKeys();
      return true;
    }
    if (mode === "cliffs" && !cliffsHeld) {
      cliffsHeld = true;
      if (window.ROHCliffs && window.ROHCliffs.pause) window.ROHCliffs.pause();
      show(screens.pause);
      return true;
    }
    return false;
  }
  function resumePlay() {
    hide(screens.pause);
    if (cliffsHeld || mode === "cliffs") {
      cliffsHeld = false;
      if (window.ROHCliffs && window.ROHCliffs.resume) window.ROHCliffs.resume();
    } else if (mode === "pause") {
      mode = "play";
    }
    autoPaused = false;
    unlockAudio();
    refreshKeys();
    refreshPlayTouch();
  }
  function togglePause() {
    if (mode === "intro") { skipIntro(); return; }
    if (mode === "continue") { if (shopOpen()) closeShop(); else holdContinue(); return; }
    if (mode === "warp" || mode === "bind") return;
    if (mode === "pause" || cliffsHeld) resumePlay();
    else pausePlay();
  }
  function autoPause() {
    if (mode === "continue") holdContinue(true);
    if (mode === "play" || (mode === "cliffs" && !cliffsHeld)) {
      autoPaused = true;
      pausePlay();
    }
    if (actx && actx.state === "running") actx.suspend().catch(() => {});
  }

  // ---------- turn-your-device guard ----------
  // Ground eras and menus are landscape; the 1940 Spitfire sortie is portrait. On phones (touch, short
  // side under ROT_SHORT_MAX css px) a section held the wrong way round waits under a prompt. Tablets
  // where both orientations fit, and desktops (no touch), never see it. PLAY ANYWAY always works because
  // both layouts stay playable (the stage rotates for landscape; the flight shrinks to a column).
  const ROT_SHORT_MAX = 700;
  const ROT_COUNT = 90; // 1.5 s: 3-2-1 after the screen is the right way round
  let rotHeld = false;
  let rotWant = "";
  let rotCount = 0;
  let rotPending = null;
  let rotCliffsPaused = false;
  const rotSkip = {};
  function isTouchDevice() {
    return (navigator.maxTouchPoints || 0) > 0 || !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  }
  function rotEligible() {
    if (!isTouchDevice()) return false;
    const { w, h } = viewportSize();
    return Math.min(w, h) < ROT_SHORT_MAX;
  }
  function isPortraitView() { const { w, h } = viewportSize(); return h > w; }
  function rotWantNow() { return rotPending || mode === "cliffs" ? "portrait" : "landscape"; }
  function rotNeeds(want) {
    return rotEligible() && !rotSkip[want] && (want === "portrait") !== isPortraitView();
  }
  function rotGuardMode() {
    if (screens.pause && screens.pause.classList.contains("active")) return false;
    if (shopOpen()) return false;
    return mode === "play" || mode === "intro" || mode === "continue" || mode === "cliffs";
  }
  function rotScreen() { return document.getElementById("rot-screen"); }
  function paintRot() {
    const el = rotScreen();
    if (!el) return;
    const up = rotWant === "portrait";
    el.classList.toggle("want-portrait", up);
    el.classList.toggle("want-landscape", !up);
    el.classList.toggle("counting", rotCount > 0);
    const t = document.getElementById("rot-title");
    const sub = document.getElementById("rot-sub");
    const cnt = document.getElementById("rot-count");
    if (t) t.textContent = rotCount > 0 ? "GET READY" : "TURN YOUR DEVICE";
    if (sub) sub.textContent = rotCount > 0 ? "Tap to start now" : (up ? "The Battle of Britain flies upright. Hold your phone tall." : "The ground war plays sideways. Turn your phone on its side.");
    if (cnt) cnt.textContent = rotCount > 0 ? String(Math.ceil(rotCount / (ROT_COUNT / 3))) : "";
  }
  function holdRot(want, pending) {
    rotWant = want;
    if (pending) rotPending = pending;
    rotCount = 0;
    if (!rotHeld) {
      rotHeld = true;
      if (mode === "cliffs" && !rotPending && window.ROHCliffs && window.ROHCliffs.state && window.ROHCliffs.state().active) {
        window.ROHCliffs.pause();
        rotCliffsPaused = true;
      }
      keys.clear();
    }
    const el = rotScreen();
    if (el) { el.hidden = false; el.classList.add("active"); }
    paintRot();
  }
  function rotRelease(skip) {
    if (!rotHeld) return;
    if (skip) rotSkip[rotWant] = true;
    rotHeld = false;
    rotCount = 0;
    const el = rotScreen();
    if (el) { el.classList.remove("active", "counting"); el.hidden = true; }
    keys.clear();
    const go = rotPending;
    rotPending = null;
    if (go) go();
    if (rotCliffsPaused) {
      rotCliffsPaused = false;
      if (mode === "cliffs" && !cliffsHeld && window.ROHCliffs) window.ROHCliffs.resume();
    }
    layoutStage();
  }
  // Called every fixed tick. Returns true while gameplay must stay frozen.
  function rotGuard() {
    if (!rotHeld) {
      if (rotGuardMode() && rotNeeds(rotWantNow())) holdRot(rotWantNow());
      return rotHeld;
    }
    if (!rotGuardMode() && !rotPending) { rotRelease(false); return false; }
    const want = rotWantNow();
    if (want !== rotWant) { rotWant = want; rotCount = 0; paintRot(); }
    if (rotNeeds(want)) {
      if (rotCount) { rotCount = 0; paintRot(); }
      return true;
    }
    if (!rotCount) { rotCount = ROT_COUNT; paintRot(); return true; }
    rotCount--;
    if (rotCount % (ROT_COUNT / 3) === 0) paintRot();
    if (rotCount <= 0) { rotRelease(false); return false; }
    return true;
  }

  function eraBanner(n) {
    if (n === 5) return "1942 · THE SAS DESERT";
    return ERA_LABEL[n] || "ERA I  ·  ALEXANDER";
  }

  function landEra() {
    mode = "play";
    introT = 240;
    tap.light = false;
    tap.heavy = false;
    tap.jump = false;
    keys.clear();
    sfx("land");
    announce(eraBanner(era), 160);
    if (ROH.musicStart && actx) ROH.musicStart(actx, master, era);
  }

  function skipIntro() {
    if (mode !== "intro") return;
    landEra();
  }

  function dropSprite(name) {
    const spr = SPR[name];
    if (!spr) return;
    if (spr.canvas) {
      spr.canvas.width = 1;
      spr.canvas.height = 1;
    }
    delete SPR[name];
  }

  function drainFx() {
    drainToPool(sparks, sparkPool);
    drainToPool(bits, bitPool);
    drainToPool(floats, floatPool);
    drainToPool(stains, stainPool);
    drainToPool(dusts, dustPool);
    drainToPool(motes, motePool);
    drainToPool(rain, rainPool);
    drainToPool(snows, snowPool);
    drainToPool(muds, mudPool);
  }

  function unloadSwordCombat() {
    clearWorld();
    drainFx();
    player.attacking = false;
    player.rolling = false;
    player.ducking = false;
    player.blocking = false;
    player.phase = null;
    player.kind = null;
    player.buffer = false;
    player.inputBuf = null;
    player.inputBufMs = 0;
    player.combo = 0;
    for (let i = 0; i < SWORD_PACK.length; i++) dropSprite(SWORD_PACK[i]);
  }

  function swordLoaded() {
    return !!SPR.infantry && !!SPR["kael-idle"] && !!SPR.knight;
  }

  function missingSword() {
    const out = [];
    for (let i = 0; i < SWORD_PACK.length; i++) {
      if (!SPR[SWORD_PACK[i]]) out.push(SWORD_PACK[i]);
    }
    return out;
  }

  function showBind(sub) {
    const txt = screens.load && screens.load.querySelector(".load-txt");
    if (txt) txt.textContent = "BINDING THE TETHER…";
    const subEl = document.getElementById("load-sub");
    if (subEl) subEl.textContent = sub || "";
    show(screens.load);
  }

  function hideBind() {
    hide(screens.load);
    const subEl = document.getElementById("load-sub");
    if (subEl) subEl.textContent = "";
  }

  function warmFlight() {
    if (window.ROHCliffs && typeof window.ROHCliffs.preload === "function") {
      window.ROHCliffs.preload();
    }
  }

  function leaveFlight() {
    if (window.ROHCliffs && typeof window.ROHCliffs.unload === "function") {
      window.ROHCliffs.unload();
    }
    scene = "ground";
    if (rotPending) { rotPending = null; }
    setTimeout(layoutStage, 0);
  }

  function openCliffs(opts) {
    opts = opts || {};
    layoutStage();
    if (!isNativeApp()) {
      try {
        if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
      } catch (err) { /* ignore */ }
    }
    audioInit();
    unlockAudio();
    applyMute();
    if (ROH.musicStop) ROH.musicStop();
    hide(screens.title);
    hide(screens.how);
    hideAllPlay();
    cliffsCleared = false;
    era = 5;
    scene = "flight";
    rental = null;
    if (!opts.keepLives) {
      const d = diffCfg();
      maxLives = d.cap;
      player.lives = d.lives;
      score = 0;
      scoreSaved = false;
      runStartedAt = Date.now();
      runKills = 0;
      runBosses = 0;
      runStartEra = 5;
      newRunEconomy();
    } else if (opts.freshScore) {
      score = 0;
      scoreSaved = false;
      runStartedAt = Date.now();
      runKills = 0;
      runBosses = 0;
      runStartEra = 5;
      newRunEconomy();
    }
    mode = "cliffs";
    keys.clear();
    tap.light = false;
    tap.heavy = false;
    tap.jump = false;
    tap.roll = false;
    tap.mount = false;
    layoutStage();
    const launch = () => { if (mode === "cliffs" && window.ROHCliffs) window.ROHCliffs.start({ lives: player.lives, muted: muted, sfxVol }); };
    if (rotNeeds("portrait")) holdRot("portrait", launch);
    else launch();
  }

  function gotoFlight(opts) {
    if (sceneBusy) return;
    if (!window.ROHCliffs) {
      cliffsCleared = true;
      begin(false, 5);
      return;
    }
    sceneBusy = true;
    mode = "bind";
    showBind("1940  ·  WASD FLY  ·  X BOMB");
    if (ROH.musicStop) ROH.musicStop();
    unloadSwordCombat();
    const hold = new Promise((resolve) => setTimeout(resolve, 480));
    const warm = window.ROHCliffs.preload ? window.ROHCliffs.preload() : Promise.resolve();
    Promise.all([warm, hold]).then(() => {
      hideBind();
      openCliffs(opts);
    }).catch((err) => {
      console.error(err);
      const txt = screens.load && screens.load.querySelector(".load-txt");
      if (txt) txt.textContent = "TETHER FAILED — reload";
    }).then(() => { sceneBusy = false; });
  }

  function landFromCliffs(opts) {
    opts = opts || {};
    leaveFlight();
    cliffsCleared = true;
    const lives = opts.lives > 0 ? opts.lives : player.lives;
    resetLevel({ era: 5, keepLives: true });
    player.lives = lives;
    if (opts.airScore) addScore(opts.airScore);
    mode = "play";
    announce(eraBanner(5), 160);
    sfx("land");
    if (ROH.musicStart && actx) ROH.musicStart(actx, master, 5);
    persistSave();
  }

  function downFromCliffs(opts) {
    opts = opts || {};
    leaveFlight();
    cliffsCleared = false;
    era = 5;
    if (opts.airScore) addScore(opts.airScore);
    player.lives = 0;
    persistSave();
    hideAllPlay();
    enterContinue("flight");
  }

  function begin(playIntro, startEra) {
    layoutStage();
    if (!isNativeApp()) {
      try {
        if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
      } catch (err) { /* ignore */ }
    }
    audioInit();
    unlockAudio();
    applyMute();
    startWind();
    hide(screens.title);
    hideDailyToast();
    hide(screens.how);
    if (screens.diff) hide(screens.diff);
    hideAllPlay();
    if (scene === "flight") leaveFlight();
    score = 0;
    scoreSaved = false;
    runStartedAt = Date.now();
    runKills = 0;
    runBosses = 0;
    newRunEconomy();
    const d = diffCfg();
    maxLives = d.cap;
    player.lives = d.lives;
    const n = startEra || (playIntro ? 1 : (era || 1));
    runStartEra = n;
    const land = () => {
      if (n === 5) cliffsCleared = true;
      resetLevel({ era: n });
      if (playIntro && n === 1) {
        mode = "intro";
        introT = 0;
        banner.t = 0;
        sfx("intro");
      } else {
        mode = "play";
        announce(eraBanner(n), 140);
        if (ROH.musicStart && actx) ROH.musicStart(actx, master, n);
      }
    };
    const need = missingFor(n);
    if (n <= 3) for (const k of missingSword()) if (need.indexOf(k) < 0) need.push(k);
    if (need.length) {
      mode = "bind";
      showBind(ERA_LABEL[n] || "");
      loadLazy(need).then(() => {
        hideBind();
        land();
      }).catch((err) => {
        console.error(err);
        const txt = screens.load && screens.load.querySelector(".load-txt");
        if (txt) txt.textContent = "TETHER FAILED — reload";
      });
      return;
    }
    land();
  }

  function setWinCopy(n) {
    const h2 = document.querySelector("#win-screen h2");
    const hint = document.querySelector("#win-screen .hint");
    if (!h2 || !hint) return;
    if (n === 7) {
      h2.textContent = "THE LINE HOLDS";
      hint.innerHTML = "The crack is zipped shut.<br />Dawn on the street.";
    } else if (n === 6) {
      h2.textContent = "SEAL VI";
      hint.innerHTML = "Era VI — Vietnam — is bound.<br />Walk the gold door to the next era.";
    } else if (n === 5) {
      h2.textContent = "SEAL V";
      hint.innerHTML = "Era V — World War II — is bound.<br />Walk the gold door to the next era.";
    } else if (n === 4) {
      h2.textContent = "SEAL IV";
      hint.innerHTML = "Era IV — Napoleon — is bound.<br />Walk the gold door to the next era.";
    } else if (n === 3) {
      h2.textContent = "SEAL III";
      hint.innerHTML = "Era III — Knights — is bound.<br />Walk the gold door to the next era.";
    } else if (n === 2) {
      h2.textContent = "SEAL II";
      hint.innerHTML = "Era II — Rome — is bound.<br />Walk the gold door to the next era.";
    } else {
      h2.textContent = "THE RIFT OPENS";
      hint.innerHTML = "Era I — Alexander the Great — is bound.<br />Walk the gold door to the next era.";
    }
  }

  function startWarp(toEra) {
    addScore(TALLY.warp);
    warpTo = toEra || 2;
    if (warpTo === 5 && window.ROHCliffs && !skipCliffs) {
      gotoFlight({ keepLives: true });
      return;
    }
    mode = "warp";
    warpT = 0;
    banner = { text: ERA_LABEL[warpTo] || "THE PALETTE TEARS", t: 130 };
    sfx("intro");
  }

  function toTitle() {
    persistSave();
    if (scene === "flight") leaveFlight();
    hideAllPlay();
    hideDailyToast();
    hideNameGate();
    show(screens.title);
    mode = "title";
    if (ROH.musicStart && actx) ROH.musicStart(actx, master, "intro");
    enemies.length = 0;
    shots.length = 0;
    refreshTitleEra();
    refreshEraSelect();
    refreshCredits();
    maybeClaimDaily();
  }

  function handleBack() {
    if (ROH.updates && typeof ROH.updates.dismissSuggest === "function" && ROH.updates.dismissSuggest()) return true; // v9: Back = LATER on the update modal
    if (window.ROHWings && window.ROHWings.back()) return true;
    if (coach.on) { coachEnd(true); return true; }
    if (nameGateOpen()) { hideNameGate(); return true; }
    if (dailyBoxOpen()) return true;
    if (shopOpen()) { closeShop(); return true; }
    if (screens.profile && screens.profile.classList.contains("active")) { hide(screens.profile); maybeClaimDaily(); return true; }
    if (mode === "continue") { holdContinue(); return true; }
    if (screens.how && screens.how.classList.contains("active")) { hide(screens.how); maybeClaimDaily(); return true; }
    if (screens.diff && screens.diff.classList.contains("active")) { hide(screens.diff); maybeClaimDaily(); return true; }
    if (screens.eras && screens.eras.classList.contains("active")) { hide(screens.eras); maybeClaimDaily(); return true; }
    if (screens.board && screens.board.classList.contains("active")) { hide(screens.board); maybeClaimDaily(); return true; }
    if (mode === "pause" || cliffsHeld) { resumePlay(); return true; }
    if (mode === "dead" || mode === "win") { toTitle(); return true; }
    if (mode === "bind") return true;
    if (mode === "intro") { skipIntro(); return true; }
    if (mode === "play" || mode === "warp" || mode === "cliffs") { togglePause(); return true; }
    return false;
  }

  const privacyBtn = document.getElementById("btn-privacy");
  if (privacyBtn) {
    privacyBtn.addEventListener("click", (e) => {
      const url = privacyBtn.getAttribute("href") || "https://www.rippleofhistory.com/privacy.html";
      if (window.ROHNative && typeof window.ROHNative.openUrl === "function") {
        e.preventDefault();
        window.ROHNative.openUrl(url);
      }
    });
  }
  if (window.ROHNative) {
    window.ROHNative.handleBack = handleBack;
    if (typeof window.ROHNative.boot === "function") window.ROHNative.boot();
  }
  document.getElementById("btn-begin").addEventListener("click", () => {
    refreshDiff();
    show(screens.diff);
  });
  document.getElementById("btn-how").addEventListener("click", () => show(screens.how));
  function howDevice() {
    const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
    if (pads.length) return "pad";
    if (isTouchHud() || isTouchDevice()) return "touch";
    return "keys";
  }
  function refreshHow() {
    const dev = howDevice();
    const root = document.getElementById("how-screen");
    if (root) root.dataset.how = dev;
    const lab = document.getElementById("how-device-label");
    if (lab) lab.textContent = dev === "touch" ? "Touch" : dev === "pad" ? "Gamepad" : "Keyboard";
  }
  window.addEventListener("gamepadconnected", () => { if (screens.how && screens.how.classList.contains("active")) refreshHow(); });
  window.addEventListener("gamepaddisconnected", () => { if (screens.how && screens.how.classList.contains("active")) refreshHow(); });
  const howBtn = document.getElementById("btn-how");
  if (howBtn) howBtn.addEventListener("click", () => refreshHow());
  document.getElementById("btn-how-close").addEventListener("click", () => { hide(screens.how); maybeClaimDaily(); });
  [["btn-how-tour", () => { hide(screens.how); hideDailyToast(); coachStart(true); }], ["coach-skip", () => coachEnd(true)], ["coach-next", () => coachNext()]].forEach(([id, fn]) => {
    const n = document.getElementById(id);
    if (n) n.addEventListener("click", fn);
  });
  setInterval(() => coachMaybeAuto(), 900);
  (function () {
    const el = document.getElementById("rot-screen");
    if (el) el.addEventListener("click", (e) => { if (rotHeld && rotCount > 0) { e.stopPropagation(); rotRelease(false); } });
    const skip = document.getElementById("btn-rot-skip");
    if (skip) skip.addEventListener("click", (e) => { e.stopPropagation(); rotRelease(true); });
  })();
  document.getElementById("btn-board").addEventListener("click", () => { renderBoard({ period: "week", pure: true, difficulty: "" }); show(screens.board); });
  document.querySelectorAll("#board-screen [data-period]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); renderBoard({ period: b.dataset.period }); }));
  document.querySelectorAll("#board-screen [data-pure]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); renderBoard({ pure: b.dataset.pure === "1" }); }));
  (function () {
    const sel = document.getElementById("board-diff");
    if (sel) sel.addEventListener("change", () => renderBoard({ difficulty: sel.value }));
  })();
  document.getElementById("btn-board-close").addEventListener("click", () => { hide(screens.board); maybeClaimDaily(); });
  const shareBtn = document.getElementById("btn-share");
  if (shareBtn) shareBtn.addEventListener("click", () => { sharePlayStore(); });
  document.querySelectorAll(".social-link").forEach((el) => {
    el.addEventListener("click", (e) => {
      const url = el.getAttribute("href");
      if (!url) return;
      if (window.ROHNative && typeof window.ROHNative.openUrl === "function") {
        e.preventDefault();
        window.ROHNative.openUrl(url);
      }
    });
  });
  const dailyCollect = document.getElementById("btn-daily-collect");
  if (dailyCollect) dailyCollect.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    collectDaily();
  });
  function bindScoreForm(formId, inputId) {
    const form = document.getElementById(formId);
    if (!form) return;
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const btn = form.querySelector("button");
      const input = document.getElementById(inputId);
      if (scoreSaved) {
        if (btn) btn.textContent = "SAVED";
        return;
      }
      if (btn) {
        btn.textContent = "SAVING…";
        btn.disabled = true;
      }
      submitScore(input && input.value).then((ok) => {
        if (btn) {
          btn.textContent = ok ? "SAVED" : (score <= 0 ? "NO SCORE YET" : "TRY AGAIN");
          btn.disabled = false;
        }
      });
    });
  }
  const flightBomb = document.getElementById("btn-flight-bomb");
  if (flightBomb) flightBomb.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (mode === "cliffs" && !cliffsHeld && window.ROHCliffs && window.ROHCliffs.bomb) {
      window.ROHCliffs.bomb();
      haptic(14);
    }
  });
  const flightPause = document.getElementById("btn-flight-pause");
  if (flightPause) flightPause.addEventListener("click", () => { if (mode === "cliffs") togglePause(); });
  const boardReport = document.getElementById("board-report");
  if (boardReport) boardReport.addEventListener("click", (e) => {
    if (isNativeApp()) {
      e.preventDefault();
      window.location.href = boardReport.getAttribute("href");
    }
  });
  ["btn-dead-share", "btn-win-share"].forEach((id) => {
    const b = document.getElementById(id);
    if (b) b.addEventListener("click", () => { shareScore(b); });
  });
  bindScoreForm("dead-form", "dead-name");
  const onClick = (id, fn) => { const n = document.getElementById(id); if (n) n.addEventListener("click", fn); };
  onClick("btn-shop", () => { hideDailyToast(); openShop("title"); });
  onClick("btn-profile", () => { hideDailyToast(); openProfile(); });
  onClick("btn-pause-shop", () => openShop("pause"));
  onClick("btn-dead-shop", () => openShop("dead"));
  onClick("btn-cont-shop", () => openShop("continue", (credits | 0) < contCost() ? "credits" : shopTab));
  onClick("btn-cont-go", (e) => { e.stopPropagation(); doContinue(); });
  onClick("btn-cont-skip", (e) => { e.stopPropagation(); giveUpContinue(); });
  onClick("btn-shop-close", () => closeShop());
  onClick("btn-profile-close", () => { hide(screens.profile); maybeClaimDaily(); });
  if (screens.cont) screens.cont.addEventListener("click", (e) => {
    if (contHeld && !(e.target && e.target.closest && e.target.closest("button"))) holdContinue(false);
  });
  const shopTabsEl = document.querySelector(".shop-tabs");
  if (shopTabsEl) shopTabsEl.addEventListener("keydown", (e) => {
    const order = ["credits", "weapons", "mounts"];
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    shopTab = order[(order.indexOf(shopTab) + d + 3) % 3];
    renderShop();
    const on = document.getElementById("tab-" + shopTab);
    if (on) on.focus();
  });
  document.querySelectorAll(".shop-tab").forEach((t) => t.addEventListener("click", () => {
    shopTab = t.getAttribute("data-tab") || "credits";
    shopMsg("");
    renderShop();
  }));
  const profileForm = document.getElementById("profile-form");
  if (profileForm) profileForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const inp = document.getElementById("profile-name");
    saveProfileName(inp && inp.value);
  });
  const nameGateForm = document.getElementById("name-gate-form");
  if (nameGateForm) nameGateForm.addEventListener("submit", (e) => {
    e.preventDefault();
    acceptNameGate();
  });
  const nameGateInp = document.getElementById("name-gate-input");
  if (nameGateInp) nameGateInp.addEventListener("keydown", (e) => e.stopPropagation());
  for (const id of ["dead-name", "win-name"]) {
    const n = document.getElementById(id);
    if (n) n.addEventListener("input", () => { n.dataset.auto = "0"; });
  }
  if (window.ROHBilling) {
    window.ROHBilling.onGrant((pack) => onPackGranted(pack));
  }
  bindScoreForm("win-form", "win-name");
  if (window.ROHCliffs) {
    window.ROHCliffs.onDesert = landFromCliffs;
    window.ROHCliffs.onTitle = () => toTitle();
    window.ROHCliffs.onLife = (n) => { player.lives = n; };
    window.ROHCliffs.onDowned = downFromCliffs;
  }
  document.getElementById("btn-eras").addEventListener("click", () => { refreshEraSelect(); show(screens.eras); });
  document.getElementById("btn-era-close").addEventListener("click", () => { hide(screens.eras); maybeClaimDaily(); });
  for (let i = 1; i <= 7; i++) {
    const btn = document.getElementById("era-btn-" + i);
    if (!btn) continue;
    btn.addEventListener("click", () => {
      if (i > eraCap()) return;
      hide(screens.eras);
      requestFirstRun(() => {
        if (i === 5 && window.ROHCliffs) {
          gotoFlight({});
          return;
        }
        begin(i === 1, i);
      });
    });
  }
  document.getElementById("btn-resume").addEventListener("click", () => resumePlay());
  document.getElementById("btn-pause-title").addEventListener("click", toTitle);
  document.getElementById("btn-mute").addEventListener("click", toggleMute);
  document.getElementById("btn-pause-mute").addEventListener("click", toggleMute);
  for (const [id, which] of [["vol-music", "music"], ["vol-sfx", "sfx"]]) {
    const inp = document.getElementById(id);
    if (!inp) continue;
    inp.addEventListener("input", () => setVolume(which, inp.value, false));
    inp.addEventListener("change", () => setVolume(which, inp.value, true));
    // Arrow keys move the slider, not Kael; Esc still resumes.
    inp.addEventListener("keydown", (e) => { if (e.key !== "Escape") e.stopPropagation(); });
  }
  onClick("btn-cloud-backup", () => cloudBackup());
  const cloudForm = document.getElementById("cloud-restore");
  if (cloudForm) cloudForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const inp = document.getElementById("cloud-code-in");
    cloudRestore(inp ? inp.value : "");
  });
  const cloudIn = document.getElementById("cloud-code-in");
  if (cloudIn) cloudIn.addEventListener("keydown", (e) => e.stopPropagation());
  onClick("btn-delete-data", () => deleteMyData());
  const pauseHaptics = document.getElementById("btn-pause-haptics");
  if (pauseHaptics) pauseHaptics.addEventListener("click", toggleHaptics);
  const pauseKeys = document.getElementById("btn-pause-keys");
  if (pauseKeys) pauseKeys.addEventListener("click", toggleKeys);
  const diffClose = document.getElementById("btn-diff-close");
  if (diffClose) diffClose.addEventListener("click", () => { hide(screens.diff); maybeClaimDaily(); });
  document.querySelectorAll("[data-diff]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-diff");
      setDifficulty(id);
      if (!screens.diff || !screens.diff.classList.contains("active")) return;
      if (difficulty !== id) return;
      hide(screens.diff);
      requestFirstRun(() => begin(true, 1));
    });
  });
  const keysHide = document.getElementById("btn-keys-hide");
  const keysShow = document.getElementById("btn-keys-show");
  if (keysHide) keysHide.addEventListener("click", (e) => { e.stopPropagation(); toggleKeys(); });
  if (keysShow) keysShow.addEventListener("click", (e) => { e.stopPropagation(); toggleKeys(); });
  bindRpgDebug();
  document.getElementById("btn-restart").addEventListener("click", () => {
    hide(screens.dead);
    player.lives = maxLives;
    persistSave();
    if (era === 5 && !cliffsCleared && window.ROHCliffs) {
      gotoFlight({ keepLives: true, freshScore: true });
      return;
    }
    begin(false);
  });
  document.getElementById("btn-dead-title").addEventListener("click", toTitle);
  document.getElementById("btn-win-title").addEventListener("click", toTitle);

  function skipIntroIfOn() { if (mode === "intro") skipIntro(); }
  function skipTallyIfOn(e) { if (skipTally() && e) { e.preventDefault(); e.stopPropagation(); } }
  canvas.addEventListener("pointerdown", skipIntroIfOn);
  canvas.addEventListener("pointerdown", skipTallyIfOn);
  const stageEl = document.getElementById("stage");
  if (stageEl) {
    stageEl.addEventListener("pointerdown", skipIntroIfOn);
    stageEl.addEventListener("pointerdown", skipTallyIfOn);
  }

  function updatePlayer() {
    if (player.deadT > 0) {
      player.deadT--;
      player.vx *= 0.8;
      player.x += player.vx;
      if (player.deadT === 0 && player.lives > 0) respawn();
      else if (player.deadT === 0 && player.lives <= 0 && mode === "play") {
        enterContinue("ground");
      }
      return;
    }

    if (player.heavyCd > 0) player.heavyCd--;
    if (player.invuln > 0) player.invuln--;
    if (player.hurtT > 0) player.hurtT--;
    if (bailT > 0) bailT--;
    if ((player.struckT || 0) > 0) player.struckT--;

    const canAct = player.hurtT === 0;
    const attackingLocked = player.attacking && player.phase !== "rec";
    const mounted = isMounted();
    const tappedAtk = tap.light || tap.heavy;
    const duckHold = wantDuckHold();
    const nowBlock = canAct && (!player.attacking || isLightRec()) && wantBlock() && player.onGround && !mounted && !tappedAtk && !duckHold;
    if (nowBlock && player.attacking) cancelLightRec();
    if (nowBlock && !player.blocking) player.blockT = 0;
    player.blocking = nowBlock;
    if (player.blocking) {
      player.blockT = (player.blockT || 0) + 1;
      player.vx = 0;
    } else player.blockT = 0;

    if (canAct && consumeTap("mount")) {
      if (isWrecking() || isMounting()) { /* wait for the swap */ }
      else if (mounted) dismountHorse();
      else if (!mountHorse()) floatText(player.x, player.y - 48, "KILL TO CALL MOUNT", "#e6c35c");
    }

    if (mounted && era >= 4 && bladeArmed() && scene !== "flight") showTip("bladeMount", "DISMOUNT TO USE THE BLADE");
    if (bladeDrawT > 0) bladeDrawT--;
    if (isMounting()) {
      player.vx *= 0.55;
      player.rolling = false;
      player.ducking = false;
      player.blocking = false;
    }

    if (player.rollCd > 0) player.rollCd--;
    if (player.rollT > 0) {
      player.rollT--;
      player.rolling = player.rollT > 0;
      player.h = player.rolling ? 20 : 40;
      player.vx = player.rollDir * 4.6;
      if (time % 2 === 0) sparkBurst(player.x - player.rollDir * 8, player.y - 4, 2, false);
      // v8 dash-cut: LIGHT in the last third of a roll spends it on a lunging slash (melee eras / blade stance)
      if (player.rolling && canAct && !mounted && meleeNow() && player.rollT <= Math.floor((player.rollMax || 22) / 3) && consumeTap("light")) {
        player.rollT = 0;
        player.rolling = false;
        player.h = 40;
        player.rollCd = 12;
        player.inputBuf = null;
        player.inputBufMs = 0;
        startAttack("dash", 0);
        player.vx = player.facing * 3.4;
      }
      if (!player.rolling && player.kind !== "dash") {
        player.h = 40;
        player.rollCd = 12;
        player.vx *= 0.4;
      }
    } else if (firearmEra()) {
      player.rolling = false;
      consumeTap("roll");
    } else if (canAct && player.onGround && (!player.attacking || isLightRec()) && !player.blocking && !mounted && !isMounting() && player.rollCd === 0 && consumeTap("roll")) {
      cancelLightRec();
      player.rollMax = 22;
      player.rollT = player.rollMax;
      player.rolling = true;
      player.rollDir = wantLeft() && !wantRight() ? -1 : wantRight() && !wantLeft() ? 1 : player.facing;
      player.facing = player.rollDir;
      player.h = 20;
      player.vx = player.rollDir * 4.6;
      player.anim = "run";
      sfx("jump");
      sparkBurst(player.x, player.y - 6, 8, true);
      spawnDustPuff(player.x, player.y - 2, 10);
    }

    const wasDucking = player.ducking;
    if (duckHold && canAct && isLightRec() && !wasDucking && !player.rolling && !mounted && !player.blocking && !isMounting()) cancelLightRec();
    player.ducking = duckHold && canAct && !player.rolling && !mounted && !player.blocking && !isMounting();
    if (!player.rolling) player.h = player.ducking ? 24 : 40;

    if (canAct && !player.rolling && !isMounting()) {
      if (consumeTap("light")) {
        player.blocking = false;
        player.blockT = 0;
        queueStrike("light");
      }
      if (consumeTap("heavy")) {
        player.blocking = false;
        player.blockT = 0;
        if (weaponReady()) wpnTrigger = true;
        else queueStrike("heavy");
      }
    }
    tickQueuedStrike();
    tickWeapon(canAct);

    if (player.attacking) {
      const spec = currentSpec();
      const len = player.phase === "wu" ? spec.wu : player.phase === "active" ? spec.act : spec.rec;
      player.phaseT++;
      if (player.phase === "active" && spec.hits > 1) {
        const every = Math.max(2, Math.floor(spec.act / spec.hits));
        if (player.phaseT < spec.act && player.phaseT % every === 0) player.swingId += 1;
      }
      if (player.phase === "wu" && player.phaseT === 1 && !isGunSpec(spec)) {
        addLunge(player.kind === "heavy" || player.kind === "mega" ? 1.8 : player.combo >= 3 ? 1.4 : 0.9);
      }
      if (player.phaseT >= len) {
        player.phaseT = 0;
        if (player.phase === "wu") {
          player.phase = "active";
          if (spec.shot || spec.burst || spec.mark) player.shotQueued = true;
        } else if (player.phase === "active") player.phase = "rec";
        else {
          if (player.buffer === "mega") {
            startAttack("mega", 3);
          } else if (player.buffer === "light" && player.kind === "light" && player.combo < 3) {
            startAttack("light", player.combo + 1);
          } else {
            player.attacking = false;
            player.kind = null;
            player.combo = 0;
            player.phase = null;
          }
        }
      }
    }

    let moving = false;
    if (player.rolling) {
      moving = true;
    } else if (!player.blocking && !attackingLocked && player.hurtT === 0) {
      const spd = (mounted
        ? (player.attacking ? 1.05 : (mountKind() === 7 ? 1.35 : mountKind() === 6 ? 2.85 : mountKind() === 5 ? 4.15 : mountKind() === 4 ? 2.2 : mountKind() === 3 ? 2.45 : 3.55))
        : (player.attacking ? 0.7 : 2.15)) * (player.ducking ? 0.42 : 1);
      const left = wantLeft() && !wantRight();
      const right = wantRight() && !wantLeft();
      if (left) player.facing = -1;
      else if (right) player.facing = 1;
      if (mounted) {
        const kind = horse.kind;
        if (kind === 5) {
          if (left || right) { player.vx = approach(player.vx, left ? -spd : spd, 0.34); moving = true; }
          else player.vx = approach(player.vx, 0, 0.24);
        } else if (kind === 6) {
          if (left || right) { player.vx = approach(player.vx, left ? -spd : spd, 0.22); moving = true; }
          else player.vx = approach(player.vx, 0, 0.16);
        } else if (left) { player.vx = -spd; moving = true; }
        else if (right) { player.vx = spd; moving = true; }
        else player.vx *= 0.7;
      } else {
        const accel = player.onGround ? PHYS.walkAccel : PHYS.airAccel;
        const friction = player.onGround ? PHYS.groundFriction : PHYS.airFriction;
        if (left || right) {
          player.vx = approach(player.vx, (left ? -spd : spd), accel);
          moving = true;
        } else {
          player.vx = approach(player.vx, 0, friction);
        }
      }
    } else if (player.blocking) {
      player.vx = approach(player.vx, 0, PHYS.groundFriction * 1.2);
    }

    if (consumeTap("jump")) player.jumpBufMs = PHYS.jumpBufMs;
    else if (player.jumpBufMs > 0) player.jumpBufMs = Math.max(0, player.jumpBufMs - TICK_MS);

    const flying = mounted && isHuey();
    const lifting = isMounting() && isHuey();
    const canJump = canAct && (player.onGround || player.coyoteMs > 0) && !player.blocking && !player.rolling && !flying && !lifting && (!player.attacking || isLightRec());
    if (canJump && player.jumpBufMs > 0) {
      cancelLightRec();
      player.vy = era === 2 ? -7.2 : (era === 3 || era === 5 || era === 6 || era === 7) ? -6.8 : -6.35;
      player.onGround = false;
      player.coyoteMs = 0;
      player.jumpBufMs = 0;
      player.jumpCut = true;
      player.jumpAge = 0;
      setSquash(0.9, 1.12);
      spawnDustPuff(player.x, player.y - 2, 8);
      sfx("jump");
    }

    updateLedges();
    const wasAir = !player.onGround;
    const prevX = player.x;
    const wasGround = player.onGround;
    if (flying || lifting) {
      player.vy = 0;
      player.jumpCut = false;
      if (flying) player.y += (HUEY_HOVER - player.y) * 0.22;
    } else {
      if (player.jumpCut && player.jumpAge > 0 && !wantJump() && player.vy < 0) {
        player.vy *= PHYS.jumpCut;
        player.jumpCut = false;
      }
      const g = GRAVITY * PHYS.dt * (bailT > 0 ? 0.36 : (player.vy > 0 ? PHYS.fallMul : 1));
      player.vy += g;
      if (player.jumpCut) player.jumpAge = (player.jumpAge || 0) + 1;
    }
    player.x += player.vx * PHYS.dt;
    if (wasGround && !flying && !lifting) {
      stopOnFoes(prevX);
      holdAtPit(prevX);
    }
    if (!flying && !lifting) {
      cornerCorrect();
      player.y += player.vy * PHYS.dt;
    }

    const floor = standY(player.x, player.y, player.vy, mounted ? 4 : PHYS.pitInset);
    if (flying || lifting) player.onGround = false;
    else player.onGround = landed(player, floor);
    if (player.onGround) {
      player.coyoteMs = PHYS.coyoteMs;
      player.jumpCut = false;
      player.jumpAge = 0;
    } else {
      player.coyoteMs = Math.max(0, (player.coyoteMs || 0) - TICK_MS);
    }
    if (wasAir && player.onGround) {
      player.landT = 9;
      setSquash(1.15, 0.85);
      spawnDustPuff(player.x, player.y - 2, 10);
      sparkBurst(player.x, player.y - 4, 4, true);
    }
    if ((player.landT || 0) > 0) player.landT--;
    if ((player.squashMs || 0) > 0) player.squashMs = Math.max(0, player.squashMs - TICK_MS);
    if ((player.gunRecoilT || 0) > 0) player.gunRecoilT--;
    stepHairBeard();

    if (player.deadT === 0 && player.y > GROUND + 28) {
      if (bailT > 0 || flying || lifting) {
        player.x = nearestSolidX(player.x);
        player.y = floorY(player.x);
        player.vy = 0;
        player.onGround = true;
      } else {
        announce(era === 7 ? "THE CELLAR TAKES YOU" : era === 6 ? "THE PIT TAKES YOU" : era === 5 ? (jurassic ? "THE FERN TAKES YOU" : "THE DUNES TAKE YOU") : era === 4 ? "THE ICE TAKES YOU" : era === 3 ? "THE MOAT TAKES YOU" : era === 2 ? "THE CISTERN TAKES YOU" : "THE EARTH TAKES YOU", 80);
        player.hp = 0;
        loseLife();
        player.y = Math.min(player.y, GROUND + 46);
      }
    }

    if (mounted) {
      horse.x = player.x;
      horse.y = player.y;
      horse.facing = player.facing;
      tickMountFeel();
      if (!flying) trampleEnemies();
      if (era === 7 && horse.kind === 7) {
        for (const w of wrecks) {
          if (!w.alive) continue;
          if (Math.abs(player.x - w.x) < 42) {
            w.alive = false;
            sparkBurst(w.x, GROUND - 12, 14, true);
            bumpShake(10);
            floatText(w.x, GROUND - 40, "CRUSHED", "#e6c35c");
          }
        }
      }
    } else if (horse && horse.alive && !horse.mounted && !(isWrecking() && horse.kind === 6)) {
      horse.y = floorY(horse.x);
    }

    const minX = lock ? lock.left + 10 : 40;
    let maxX = lock ? lock.right - 10 : LEVEL_W - 40;
    const gate = enemies.find((n) => n.type === "gate" && n.hp > 0);
    if (gate) maxX = Math.min(maxX, gate.x - 28);
    player.x = clamp(player.x, minX, maxX);

    if (era === 3 && player.onGround && moving && !perfLow && (time % 3 === 0)) {
      const mud = takePool(mudPool);
      if (mud) {
        mud.x = player.x - player.facing * 8;
        mud.y = GROUND - 2;
        mud.vx = -player.facing * rand(0.4, 1.2);
        mud.vy = -rand(0.6, 1.8);
        mud.life = 14;
        muds.push(mud);
      }
    }
    if (player.onGround && moving && !player.rolling) {
      player.gait = (player.gait || 0) + Math.max(0.7, Math.abs(player.vx));
      const g = gaitFrom(player.gait);
      if (!perfLow && g.plant > 0.88) spawnDust(player.x - player.facing * 6, player.y - 1, mounted ? 3 : 2);
    } else if (!moving && player.onGround && !player.rolling) {
      player.gait = 0;
    }
    if (player.onGround && moving && !perfLow && !player.rolling && time % 4 === 0) {
      spawnDust(player.x - player.facing * 8, player.y - 1, mounted ? 3 : 2);
    }
    if (mounted && player.onGround && moving && !perfLow && time % 2 === 0) {
      const mud = takePool(mudPool);
      if (mud) {
        mud.x = player.x - player.facing * 10;
        mud.y = GROUND - 1;
        mud.vx = -player.facing * rand(0.5, 1.6);
        mud.vy = -rand(0.4, 1.4);
        mud.life = 12;
        muds.push(mud);
      }
    }

    if (player.rolling) player.anim = "run";
    else if (player.hurtT > 0) player.anim = "hurt";
    else if (player.blocking) player.anim = "block";
    else if (player.ducking && !player.attacking) player.anim = "idle";
    else if (player.attacking) {
      const specNow = currentSpec();
      const gunNow = isGunSpec(specNow);
      player.anim = (player.kind === "heavy" || player.kind === "mega" || player.kind === "dash" || (!gunNow && player.kind === "light" && player.combo >= 3)) ? "heavy" : "attack";
    }
    else if (mounted) {
      player.anim = "idle";
      if (moving) player.runT++;
      else player.runT = 0;
    } else if (!player.onGround) player.anim = "jump";
    else if (moving) { player.anim = "run"; player.runT++; }
    else { player.anim = "idle"; player.runT = 0; }

    if (player.shotQueued) {
      player.shotQueued = false;
      if (player.deadT === 0 && player.attacking && player.phase === "active") firePistol();
    }
  }

  function hitEnemies() {
    const hb = playerHitbox();
    if (!hb) return;
    if (hb.spec && hb.spec.shot) return;
    for (const e of enemies) {
      if (e.hp <= 0 || e.deadT > 0 || e.hitBy === player.swingId) continue;
      let box = bodyBox(e);
      let valid = true;
      if (e.type === "elephant") {
        const legs = elephantLegs(e);
        if (!aabb(hb.x, hb.y, hb.w, hb.h, legs.x, legs.y, legs.w, legs.h)) {
          if (aabb(hb.x, hb.y, hb.w, hb.h, box.x, box.y, box.w, box.h)) {
            e.hitBy = player.swingId;
            sparkBurst(e.x, e.y - 30, 6, true);
            floatText(e.x, e.y - e.h - 8, "THE HIDE HOLDS", "#e8d48a");
          }
          continue;
        }
        box = legs;
      } else if (!aabb(hb.x, hb.y, hb.w, hb.h, box.x, box.y, box.w, box.h)) continue;

      e.hitBy = player.swingId;
      plantOnHit(e);
      const spec = hb.spec;
      const dir = player.facing;
      const mega = player.kind === "mega";
      const power = player.kind === "heavy" || mega || player.kind === "dash";
      const mEra = meleeEra();
      const special = !!spec.special; // v8 blade specials cut through front plate / nests / cover
      const bash = (mEra === 2 && power) || (mega && spec.stun);
      const cleave = (mEra === 3 && power) || (mega && spec.overhead);
      if (e.type === "legionary" && e.stunT <= 0 && !bash && !mega) {
        sparkBurst(e.x, e.y - 24, 8, true);
        floatText(e.x, e.y - e.h - 8, "THE SCUTUM HOLDS", "#e8d48a");
        sfx("block");
        e.vx = dir * 0.8;
        continue;
      }
      if (e.type === "mgnest" && !special && player.x < e.x + 8 && player.y > e.y - 24) {
        sparkBurst(e.x - 16, e.y - 24, 8, true);
        floatText(e.x, e.y - e.h - 8, "THE NEST HOLDS", "#e8d48a");
        sfx("block");
        continue;
      }
      if ((e.type === "armorcar" || e.type === "ifv") && !special && player.x < e.x + 8) {
        sparkBurst(e.x - 10, e.y - 20, 8, true);
        floatText(e.x, e.y - e.h - 8, "THE PLATE HOLDS", "#e8d48a");
        sfx("block");
        continue;
      }
      if (e.type === "modinf" && e.guarded && !special && player.x < e.x) {
        sparkBurst(e.x - 12, e.y - 22, 6, true);
        floatText(e.x, e.y - e.h - 8, "COVER", "#e8d48a");
        sfx("block");
        continue;
      }
      if (e.type === "colonel" && e.guarded) {
        sparkBurst(e.x - 20, e.y - 24, 8, true);
        floatText(e.x, e.y - e.h - 8, "THE STAFF CAR HOLDS", "#e8d48a");
        sfx("block");
        continue;
      }
      if (e.type === "knight" && e.guarded && !cleave && !mega) {
        sparkBurst(e.x, e.y - 28, 8, true);
        floatText(e.x, e.y - e.h - 8, "THE PLATE HOLDS", "#e8d48a");
        sfx("block");
        e.vx = dir * 0.6;
        continue;
      }
      if (e.type === "centurion" && e.guarded && !bash && !mega) {
        sparkBurst(e.x, e.y - 30, 8, true);
        floatText(e.x, e.y - e.h - 8, "THE WALL HOLDS", "#e8d48a");
        sfx("block");
        continue;
      }
      if (e.type === "baron" && e.guarded && !cleave && !mega) {
        sparkBurst(e.x, e.y - 32, 8, true);
        floatText(e.x, e.y - e.h - 8, "THE VISOR HOLDS", "#e8d48a");
        sfx("block");
        continue;
      }
      if (bash) {
        e.stunT = spec.stun || 90;
        if (e.type === "centurion") {
          e.guarded = false;
          e.openT = 150;
          floatText(e.x, e.y - e.h - 10, "SHIELD BROKEN", "#ffe27a");
        } else {
          floatText(e.x, e.y - e.h - 8, "STUNNED", "#ffe27a");
        }
      }
      if (cleave) {
        e.stunT = 70;
        if (e.type === "knight" || e.type === "baron") {
          e.guarded = false;
          e.openT = 160;
          floatText(e.x, e.y - e.h - 10, e.type === "baron" ? "VISOR OPENS" : "CLEAVED", "#ffe27a");
        }
      }
      if (e.type === "elephant") {
        e.hits += 1;
        e.hp = 3 - e.hits;
        floatText(e.x, e.y - e.h, "LEG  " + e.hits + " / 3", "#ffe27a");
        e.hurtT = 16;
        e.vx = dir * 1.4;
        sparkBurst(box.x + box.w / 2, box.y + box.h * 0.3, 16, true);
        bloodBurst(box.x + box.w / 2, box.y + box.h * 0.4, dir, 12, e.hits >= 3);
        sfx("hit");
        haptic(30);
        hitFreeze(HIT_HEAVY_MS);
        microShake(dir, power ? 3 : 2);
        if (e.hits >= 3) killEnemy(e);
      } else {
        const dealt = Math.max(1, Math.round(progress.dealDamage(spec.dmg) * diffCfg().dmgOut));
        e.hp -= dealt;
        // v8 feel: real stagger + a front-loaded shove for rank-and-file; bosses keep the short v7 flinch
        const boss = ROH.isBoss(e.type);
        e.hurtT = boss ? (power ? 16 : 12) : (power ? 32 : player.combo === 3 ? 26 : 22);
        e.hurtMax = e.hurtT;
        e.flashT = 0;
        e.state = "hurt";
        e.vx = dir * spec.kb * (boss ? 1 : 1.35);
        e.vy = spec.lift || (power ? -1.8 : player.combo === 3 ? -2.8 : -0.8);
        e.facing = -dir;
        sparkBurst(e.x, e.y - e.h * 0.5, power || player.combo === 3 ? 18 : 10, true);
        bloodBurst(e.x, e.y - e.h * 0.45, dir, power || player.combo === 3 ? 16 : 8, e.hp <= 0);
        eraStrikeBurst(e.x, e.y - e.h * 0.5, dir, power || player.combo === 3);
        floatText(e.x + dir * 6, e.y - e.h - 6, "-" + dealt, "#d23a3a");
        sfx("hit");
        haptic(power ? 30 : 12);
        if (mega) {
          hitFreeze(HIT_MEGA_MS);
          microShake(dir, 3);
          bumpShake(special ? 9 : 7, dir);
        } else if (player.kind === "heavy" || player.kind === "dash") {
          hitFreeze(HIT_HEAVY_MS);
          microShake(dir, 2.8);
        } else if (player.combo === 3) {
          hitstop = Math.max(hitstop, HIT_OVERHEAD_FRAMES);
          microShake(dir, 2.6);
        } else {
          hitstop = Math.max(hitstop, HIT_PAUSE_FRAMES);
          microShake(dir, player.combo === 2 ? 2.4 : 2.1);
        }
        if (e.hp <= 0) killEnemy(e);
      }
    }
  }

  function killEnemy(e) {
    e.hp = 0;
    e.deadT = ROH.isSpecial(e.type) || e.type === "knight" ? 90 : 40;
    e.state = "dead";
    sparkBurst(e.x, e.y - 20, 22, true);
    bloodBurst(e.x, e.y - 16, player.facing || 1, 16, true);
    bumpShake(Math.max(shake, 10));
    let pts = ROH.isBoss(e.type) ? 1000 : (ROH.isSpecial(e.type) || e.type === "knight" || e.type === "gate") ? 250 : 100;
    if (player.kind === "mega") pts += 150;
    else if (player.combo === 3) pts += 50;
    addScore(pts, null, e.x, e.y - e.h - 20);
    floatText(e.x, e.y - e.h - 20, "+" + pts, "#ffe27a");
    const xpGot = ROH.onEnemyDeath(progress, e, difficulty, era);
    if (xpGot && xpGot.gained > 0) floatText(e.x, e.y - e.h - 32, "+" + xpGot.gained + " XP", "#c9a227");
    chargeFromKill(e);
    runKills += 1;
    stats.kills += 1;
    if (e.src) e.src.killed = true;
    if (e.dyn && e.dyn !== "gate") dynKilled += 1;
    dropCreditsFrom(e);
    missionEv("kill");
    if (player.kind === "mega") missionEv("mega");
    if (e.type === "elephant") {
      elephantCleared = true;
      lock = null;
      announce("THE BEAST FALLS", 120);
      slowmo = 450;
      flags[1].on = true;
      checkpoint = flags[1].x;
      sfx("checkpoint");
      bumpShake(22);
      sparkBurst(e.x, e.y - 28, 28, true);
    }
    if (ROH.isBoss(e.type)) {
      runBosses += 1;
      stats.bosses += 1;
      missionEv("boss");
      if (!(contUsed > 0)) missionEv("bossNoCont");
      if (!lifeDamaged) missionEv("bossFlawless");
      if (difficulty === "hard" || difficulty === "insane") missionEv("bossHard");
      bossCleared = true;
      slowmo = 650;
      haptic([30, 40, 60]);
      buildTally(e);
      awardMedals(e);
      lock = null;
      doorOpen = true;
      placeExitDoor(Math.max(e.x + 140, player.x + 170));
      if (ROH.musicSting) ROH.musicSting("clear", era);
      announce(e.type === "fracture" ? "THE RIFT STILLS" : e.type === "cadre" ? "SEAL VI" : (e.type === "colonel" || e.type === "rex") ? "SEAL V" : e.type === "powder" ? "SEAL IV" : e.type === "baron" ? "SEAL III" : e.type === "centurion" ? "SEAL II" : "STONE REMEMBERS", 130);
      sfx("win");
      if (!lifeDamaged) {
        const d = diffCfg();
        if (d.id !== "insane") {
          if (player.lives >= maxLives && maxLives < d.cap) maxLives += 1;
          if (player.lives < maxLives) {
            player.lives += 1;
            persistSave();
            floatText(e.x, e.y - e.h - 18, "FLAWLESS TETHER", "#ffe27a");
            announce("FLAWLESS TETHER", 90);
          }
        }
        addScore(500, "FLAWLESS +500", e.x, e.y - e.h - 34);
      }
      if (e.type === "boss") saveUnlock(2);
      if (e.type === "centurion") saveUnlock(3);
      if (e.type === "baron") saveUnlock(4);
      if (e.type === "powder") saveUnlock(5);
      if (e.type === "colonel" || e.type === "rex") saveUnlock(6);
      if (e.type === "cadre") saveUnlock(7);
      if (e.type === "fracture") saveUnlock(7);
    }
    if (e.type === "mgnest") {
      nestCleared = true;
      lock = null;
      announce("THE NEST IS SILENT", 110);
      ensureHorse(5, 48);
      horse.hp = horse.maxHp;
      floatText(player.x, player.y - 52, "MOUNT READY", "#f3e2a0");
      haptic([10, 40, 12]);
    }
    if (e.type === "armorcar" || e.type === "ifv") {
      lock = null;
      announce(e.type === "ifv" ? "THE IFV STOPS" : "THE CAR BURNS OUT", 100);
    }
    if (e.type === "gate") {
      gateCleared = true;
      lock = null;
      announce("THE GATEHOUSE FALLS", 120);
      bumpShake(16);
      ensureHorse(3, 110);
      horse.hp = horse.maxHp;
      floatText(player.x, player.y - 52, "MOUNT READY", "#f3e2a0");
      sfx("checkpoint");
      haptic([10, 40, 12]);
    }
  }

  function lobStone(e) {
    const dx = player.x - e.x;
    const dist = Math.abs(dx);
    shots.push({
      type: "stone",
      x: e.x + e.facing * 10,
      y: e.y - 28,
      vx: e.facing * clamp(dist / 55, 1.4, 2.8),
      vy: -4.6 - rand(0, 0.4),
      dmg: 10,
      life: 160,
    });
  }

  function rainSpear(px) {
    shots.push({
      type: "spear",
      x: px,
      y: -20,
      vx: 0,
      vy: 0,
      warn: 36,
      dmg: 16,
      life: 200,
    });
  }

  function dropChandelier(px) {
    shots.push({
      type: "chandelier",
      x: px,
      y: 18,
      vx: 0,
      vy: 0,
      warn: 42,
      dmg: 18,
      life: 220,
    });
  }

  function leadShot(e, speed, dmg, type, duck) {
    const flying = isHueyAir() && !isMounting();
    const low = duck === "jump" && !flying;
    const sx = e.x + e.facing * 16;
    const sy = low ? floorY(e.x) - 12 : e.y - 26;
    let vx;
    let vy;
    if (low) {
      vx = e.facing * speed;
      vy = 0.05;
    } else {
      const tx = player.x + (player.vx || 0) * 3;
      const ty = flying ? player.y - 14 : floorY(player.x) - 22;
      const dx = tx - sx;
      const dy = ty - sy;
      const dist = Math.max(1, Math.hypot(dx, dy));
      vx = (dx / dist) * speed;
      vy = (dy / dist) * speed;
    }
    shots.push({
      type,
      x: sx,
      y: sy,
      vx,
      vy,
      dmg,
      life: travelLife(speed) + 24,
      duck,
    });
    sfx("swing");
  }

  function hurlJavelin(e) {
    const dist = Math.abs(player.x - e.x);
    const speed = clamp(dist / 46, 2.1, 3.6);
    shots.push({
      type: "javelin",
      x: e.x + e.facing * 14,
      y: e.y - 32,
      vx: e.facing * speed,
      vy: -2.15 - Math.min(1.4, dist / 260),
      dmg: 12,
      life: 140,
      duck: "jump",
    });
    sfx("swing");
  }

  function holdAndThrow(e, adx, opts) {
    if (e.stunT > 0) { e.stunT--; e.vx *= 0.85; return; }
    if (e.state === "flash") {
      e.flashT--;
      e.vx = 0;
      e.aim = opts.aim || e.aim;
      if (e.flashT <= 0) {
        e.state = "attack";
        e.atkT = opts.atk || 12;
        e.aim = null;
        opts.fire(e, adx);
      }
      return;
    }
    if (e.state === "attack") {
      e.atkT--;
      e.vx = 0;
      e.aim = null;
      if (e.atkT <= 0) { e.state = "idle"; e.cd = opts.cd; }
      return;
    }
    e.aim = null;
    if (adx < opts.near) {
      e.vx = -e.facing * opts.back;
      e.state = "walk";
    } else if (adx > opts.far) {
      e.vx = e.facing * opts.chase;
      e.state = "walk";
    } else {
      e.vx = 0;
      e.state = "idle";
      if (e.cd === 0) beginWind(e, opts.aim, opts.wind || WIND_UP);
    }
  }

  function updateEnemy(e) {
    if (e.type === "centurion" && e.hp > 0 && e.deadT === 0) showTip("centurion", "HEAVY BASHES THE SHIELD");
    if (e.deadT > 0) {
      e.deadT--;
      e.vx *= 0.85;
      e.x += e.vx;
      return;
    }
    if (e.hp <= 0) return;
    if (e.hurtT > 0) {
      e.hurtT--;
      e.x += e.vx;
      snapOffHole(e);
      if (e.ledge) {
        e.vy = 0;
        e.y = AQUA.y;
      } else {
        e.vy += GRAVITY;
        e.y += e.vy;
        const floor = standY(e.x, e.y, e.vy);
        landed(e, floor);
      }
      e.vx *= 0.84;
      if (e.hurtT === 0) e.state = "idle";
      return;
    }

    if (e.intro > 0) { e.intro--; return; }

    const dx = player.x - e.x;
    e.facing = dx >= 0 ? 1 : -1;
    const adx = Math.abs(dx);
    if (e.cd > 0) e.cd--;

    if (e.type === "spear") {
      if (e.state === "flash") {
        e.flashT--;
        if (e.flashT <= 0) { e.state = "attack"; e.atkT = 14; }
      } else if (e.state === "attack") {
        e.atkT--;
        if (e.atkT === 10) {
          const hx = e.facing > 0 ? e.x + 8 : e.x - 40;
          const pb = bodyBox(player);
          if (aabb(hx, e.y - 30, 32, 24, pb.x, pb.y, pb.w, pb.h)) {
            hurtPlayer(14, 3.2, e.x);
          }
        }
        if (e.atkT <= 0) { e.state = "idle"; e.cd = 40; }
      } else if (adx > 28) {
        e.vx = e.facing * 0.9;
        e.state = "walk";
      } else {
        e.vx = 0;
        if (e.cd === 0) { e.state = "flash"; e.flashT = 22; }
      }
    } else if (e.type === "slinger") {
      if (e.state === "flash") {
        e.flashT--;
        if (e.flashT <= 0) {
          e.state = "attack";
          e.atkT = 12;
          lobStone(e);
        }
      } else if (e.state === "attack") {
        e.atkT--;
        if (e.atkT <= 0) { e.state = "idle"; e.cd = 70; }
      } else if (adx < 90) {
        e.vx = -e.facing * 0.85;
        e.state = "walk";
      } else if (adx > 160) {
        e.vx = e.facing * 0.75;
        e.state = "walk";
      } else {
        e.vx = 0;
        if (e.cd === 0) { e.state = "flash"; e.flashT = 20; }
      }
    } else if (e.type === "elephant") {
      if (e.state === "flash") {
        e.flashT--;
        if (e.flashT <= 0) {
          e.state = "attack";
          e.atkT = 18;
          bumpShake(10);
        }
      } else if (e.state === "attack") {
        e.atkT--;
        if (e.atkT === 12) {
          const hx = e.facing > 0 ? e.x + 10 : e.x - 70;
          const pb = bodyBox(player);
          if (aabb(hx, e.y - 40, 70, 40, pb.x, pb.y, pb.w, pb.h)) hurtPlayer(18, 4.4, e.x);
        }
        if (e.atkT <= 0) { e.state = "idle"; e.cd = 55; }
      } else if (adx > 78) {
        e.vx = e.facing * 0.55;
        e.state = "walk";
      } else {
        e.vx = 0;
        if (e.cd === 0) { e.state = "flash"; e.flashT = 26; }
      }
    } else if (e.type === "boss") {
      if (e.hp <= 90 && e.phase === 1) {
        e.phase = 2;
        announce("FALLING BRONZE", 100);
        brassSting();
      }
      if (e.state === "flash") {
        e.flashT--;
        if (e.flashT <= 0) {
          e.state = "charge";
          e.charge = 48;
          e.vx = e.facing * (e.phase === 2 ? 4.2 : 5.2);
        }
      } else if (e.state === "charge") {
        e.charge--;
        const pb = bodyBox(player);
        const box = bodyBox(e);
        if (aabb(box.x, box.y, box.w, box.h, pb.x, pb.y, pb.w, pb.h)) {
          hurtPlayer(22, 5.0, e.x);
        }
        if (e.charge <= 0) { e.state = "idle"; e.cd = e.phase === 2 ? 50 : 36; e.vx = 0; }
      } else {
        if (e.phase === 2 && e.cd === 18) {
          rainSpear(player.x);
          rainSpear(player.x + 50);
          rainSpear(player.x - 50);
        }
        if (adx > 90) {
          e.vx = e.facing * 1.15;
          e.state = "walk";
        } else e.vx = e.facing * 0.4;
        if (e.cd === 0) { e.state = "flash"; e.flashT = 24; e.vx = 0; }
      }
    } else if (e.type === "legionary") {
      if (e.stunT > 0) {
        e.stunT--;
        e.vx *= 0.85;
      } else if (e.state === "flash") {
        e.flashT--;
        if (e.flashT <= 0) { e.state = "attack"; e.atkT = 16; }
      } else if (e.state === "attack") {
        e.atkT--;
        if (e.atkT === 10) {
          const hx = e.facing > 0 ? e.x + 8 : e.x - 42;
          const pb = bodyBox(player);
          if (aabb(hx, e.y - 32, 36, 26, pb.x, pb.y, pb.w, pb.h)) hurtPlayer(15, 3.0, e.x);
        }
        if (e.atkT <= 0) { e.state = "idle"; e.cd = 36; }
      } else if (adx > 32) {
        e.vx = e.facing * 0.72;
        e.state = "walk";
      } else {
        e.vx = 0;
        if (e.cd === 0) { e.state = "flash"; e.flashT = 20; }
      }
    } else if (e.type === "archer") {
      e.y = AQUA.y;
      e.vy = 0;
      if (e.state === "flash") {
        e.flashT--;
        if (e.flashT <= 0) {
          e.state = "attack";
          e.atkT = 14;
          shots.push({
            type: "arrow",
            x: e.x + e.facing * 12,
            y: e.y - 26,
            vx: e.facing * 2.15,
            vy: 0.35,
            dmg: 12,
            life: 180,
          });
        }
      } else if (e.state === "attack") {
        e.atkT--;
        if (e.atkT <= 0) { e.state = "idle"; e.cd = 78; }
      } else {
        e.vx = 0;
        if (e.cd === 0 && adx < 360) { e.state = "flash"; e.flashT = 22; }
      }
    } else if (e.type === "centurion") {
      if (e.openT > 0) {
        e.openT--;
        if (e.openT === 0) e.guarded = true;
      }
      if (e.stunT > 0) e.stunT--;
      if (e.hp <= 100 && e.phase === 1) {
        e.phase = 2;
        announce("THE HOURS CHARGE", 100);
        brassSting();
      }
      if (e.stunT > 0) {
        e.vx *= 0.8;
      } else if (e.state === "flash") {
        e.flashT--;
        if (e.flashT <= 0) {
          e.state = "charge";
          e.charge = e.phase === 2 ? 52 : 36;
          e.vx = e.facing * (e.phase === 2 ? 4.6 : 2.4);
        }
      } else if (e.state === "charge") {
        e.charge--;
        const pb = bodyBox(player);
        const box = bodyBox(e);
        if (aabb(box.x, box.y, box.w, box.h, pb.x, pb.y, pb.w, pb.h)) {
          hurtPlayer(e.phase === 2 ? 22 : 16, 4.6, e.x);
        }
        if (e.charge <= 0) { e.state = "idle"; e.cd = e.phase === 2 ? 42 : 50; e.vx = 0; }
      } else {
        if (adx > 70) {
          e.vx = e.facing * (e.guarded ? 0.55 : 1.05);
          e.state = "walk";
        } else e.vx = e.facing * 0.2;
        if (e.cd === 0) { e.state = "flash"; e.flashT = e.guarded ? 28 : 16; e.vx = 0; }
      }
    } else if (e.type === "manatarms") {
      if (e.stunT > 0) {
        e.stunT--;
        e.vx *= 0.85;
      } else if (e.state === "flash") {
        e.flashT--;
        if (e.flashT <= 0) { e.state = "attack"; e.atkT = 16; }
      } else if (e.state === "attack") {
        e.atkT--;
        if (e.atkT === 10) {
          const hx = e.facing > 0 ? e.x + 8 : e.x - 40;
          const pb = bodyBox(player);
          if (aabb(hx, e.y - 32, 34, 26, pb.x, pb.y, pb.w, pb.h)) hurtPlayer(15, 3.1, e.x);
        }
        if (e.atkT <= 0) { e.state = "idle"; e.cd = 38; }
      } else if (adx > 30) {
        e.vx = e.facing * 0.78;
        e.state = "walk";
      } else {
        e.vx = 0;
        if (e.cd === 0) { e.state = "flash"; e.flashT = 20; }
      }
    } else if (e.type === "crossbow") {
      if (e.state === "flash") {
        e.flashT--;
        e.vx = 0;
        e.aim = "gold";
        if (e.flashT <= 0) {
          e.state = "attack";
          e.atkT = 16;
          e.aim = null;
          leadShot(e, 1.35, 14, "bolt", "jump");
        }
      } else if (e.state === "attack") {
        e.atkT--;
        if (e.atkT <= 0) { e.state = "idle"; e.cd = 96; }
      } else if (adx < 80) {
        e.vx = -e.facing * 0.7;
        e.state = "walk";
      } else if (adx > 200) {
        e.vx = e.facing * 0.55;
        e.state = "walk";
      } else {
        e.vx = 0;
        if (e.cd === 0) beginWind(e, "gold");
      }
    } else if (e.type === "knight") {
      if (e.openT > 0) {
        e.openT--;
        if (e.openT === 0) e.guarded = true;
      }
      if (e.stunT > 0) {
        e.stunT--;
        e.vx *= 0.82;
      } else if (e.state === "flash") {
        e.flashT--;
        if (e.flashT <= 0) { e.state = "attack"; e.atkT = 18; }
      } else if (e.state === "attack") {
        e.atkT--;
        if (e.atkT === 12) {
          const hx = e.facing > 0 ? e.x + 10 : e.x - 48;
          const pb = bodyBox(player);
          if (aabb(hx, e.y - 36, 42, 32, pb.x, pb.y, pb.w, pb.h)) hurtPlayer(20, 4.2, e.x);
        }
        if (e.atkT <= 0) { e.state = "idle"; e.cd = 44; }
      } else if (adx > 36) {
        e.vx = e.facing * 0.58;
        e.state = "walk";
      } else {
        e.vx = 0;
        if (e.cd === 0) { e.state = "flash"; e.flashT = 24; }
      }
    } else if (e.type === "gate") {
      e.vx = 0;
      e.facing = 1;
    } else if (e.type === "baron") {
      if (e.openT > 0) {
        e.openT--;
        if (e.openT === 0 && e.phase === 1) e.guarded = true;
      }
      if (e.stunT > 0) e.stunT--;
      if (e.hp <= 110 && e.phase === 1) {
        e.phase = 2;
        e.guarded = false;
        e.openT = 240;
        announce("THE VISOR OPENS", 110);
        brassSting();
      }
      if (e.stunT > 0) {
        e.vx *= 0.8;
      } else if (e.state === "flash") {
        e.flashT--;
        if (e.flashT <= 0) {
          e.state = "charge";
          e.charge = e.phase === 2 ? 44 : 32;
          e.vx = e.facing * (e.phase === 2 ? 3.6 : 2.2);
        }
      } else if (e.state === "charge") {
        e.charge--;
        const pb = bodyBox(player);
        const box = bodyBox(e);
        if (aabb(box.x, box.y, box.w, box.h, pb.x, pb.y, pb.w, pb.h)) {
          hurtPlayer(e.phase === 2 ? 24 : 18, 4.8, e.x);
        }
        if (e.charge <= 0) { e.state = "idle"; e.cd = e.phase === 2 ? 40 : 48; e.vx = 0; }
      } else {
        if (e.phase === 2 && e.cd === 20) {
          dropChandelier(player.x);
          dropChandelier(player.x + 70);
          dropChandelier(player.x - 70);
        }
        if (adx > 70) {
          e.vx = e.facing * (e.guarded ? 0.5 : 0.95);
          e.state = "walk";
        } else e.vx = e.facing * 0.2;
        if (e.cd === 0) { e.state = "flash"; e.flashT = e.guarded ? 26 : 16; e.vx = 0; }
      }
    } else if (e.type === "lineinf") {
      holdAndThrow(e, adx, { near: 50, far: 320, back: 0.4, chase: 0.75, wind: WIND_UP, cd: 48, atk: 14, aim: "red", fire: (en) => leadShot(en, 2.8, 13, "musket", "roll") });
    } else if (e.type === "lancer") {
      if (e.stunT > 0) { e.stunT--; e.vx *= 0.8; }
      else if (e.state === "flash") {
        e.flashT--;
        if (e.flashT <= 0) {
          e.state = "charge";
          e.charge = 40;
          e.vx = e.facing * 3.8;
        }
      } else if (e.state === "charge") {
        e.charge--;
        const pb = bodyBox(player);
        const box = bodyBox(e);
        if (aabb(box.x, box.y, box.w, box.h, pb.x, pb.y, pb.w, pb.h)) hurtPlayer(18, 4.4, e.x);
        if (e.charge <= 0) { e.state = "idle"; e.cd = 50; e.vx = 0; }
      } else if (adx > 50) {
        e.vx = e.facing * 1.15;
        e.state = "walk";
        if (e.cd === 0 && adx < 220) { e.state = "flash"; e.flashT = 18; e.vx = 0; }
      } else {
        e.vx = e.facing * 0.3;
        if (e.cd === 0) { e.state = "flash"; e.flashT = 16; }
      }
    } else if (e.type === "powder") {
      if (e.stunT > 0) e.stunT--;
      if (e.hp <= 120 && e.phase === 1) {
        e.phase = 2;
        announce("POWDER IN THE AIR", 110);
        brassSting();
      }
      if (e.stunT > 0) e.vx *= 0.8;
      else if (e.state === "flash") {
        e.flashT--;
        if (e.flashT <= 0) {
          e.state = "attack";
          e.atkT = 20;
          if (e.phase === 1) {
            shots.push({ type: "ball", x: e.x, y: GROUND - 8, vx: e.facing * 2.2, vy: 0, dmg: 18, life: travelLife(2.2) });
          } else {
            shots.push({
              type: "bomb", x: player.x, y: GROUND - 12, vx: 0, vy: 0,
              fuse: 84, dmg: 24, life: 84, r: 40,
            });
          }
        }
      } else if (e.state === "attack") {
        e.atkT--;
        if (e.atkT <= 0) { e.state = "idle"; e.cd = e.phase === 2 ? 46 : 40; }
      } else {
        if (adx > 80) { e.vx = e.facing * 0.7; e.state = "walk"; }
        else e.vx = e.facing * 0.25;
        if (e.cd === 0) { e.state = "flash"; e.flashT = 22; e.vx = 0; }
      }
    } else if (e.type === "rifleinf" || e.type === "duneinf") {
      if (e.stunT > 0) { e.stunT--; e.vx *= 0.85; }
      else if (e.state === "flash") {
        e.flashT--;
        e.vx = 0;
        e.aim = "red";
        if (e.flashT <= 0) {
          e.state = "attack";
          e.atkT = 14;
          e.aim = null;
          leadShot(e, 3.4, 12, "musket", "roll");
        }
      } else if (e.state === "attack") {
        e.atkT--;
        if (e.atkT <= 0) { e.state = "idle"; e.cd = 70; }
      } else if (adx > 140) {
        e.vx = e.facing * 0.75; e.state = "walk";
      } else {
        e.vx = 0;
        if (e.cd === 0) beginWind(e, "red");
      }
    } else if (e.type === "raptor") {
      const leapHole = holeAt(e.x + e.facing * 42);
      if (e.stunT > 0) { e.stunT--; e.vx *= 0.8; }
      else if (e.state === "flash") {
        e.flashT--;
        if (e.flashT <= 0) {
          e.state = "attack";
          e.atkT = 12;
          e.vy = leapHole || adx < 34 ? 0 : -3.2;
          e.vx = e.facing * (leapHole ? 0.4 : 2.2);
        }
      } else if (e.state === "attack") {
        e.atkT--;
        if (e.atkT === 8) {
          const hx = e.facing > 0 ? e.x + 6 : e.x - 36;
          const pb = bodyBox(player);
          if (aabb(hx, e.y - 28, 34, 22, pb.x, pb.y, pb.w, pb.h)) hurtPlayer(12, 2.6, e.x);
        }
        if (e.atkT <= 0) { e.state = "idle"; e.cd = 28; }
      } else if (adx > 26) {
        e.vx = e.facing * 1.85;
        e.state = "walk";
      } else {
        e.vx = 0;
        if (e.cd === 0) { e.state = "flash"; e.flashT = 10; }
      }
    } else if (e.type === "hunter") {
      if (e.stunT > 0) { e.stunT--; e.vx *= 0.85; }
      else if (e.state === "flash") {
        e.flashT--;
        if (e.flashT <= 0) { e.state = "attack"; e.atkT = 16; }
      } else if (e.state === "attack") {
        e.atkT--;
        if (e.atkT === 10) {
          const hx = e.facing > 0 ? e.x + 8 : e.x - 52;
          const pb = bodyBox(player);
          if (aabb(hx, e.y - 36, 48, 30, pb.x, pb.y, pb.w, pb.h)) hurtPlayer(18, 4.2, e.x);
        }
        if (e.atkT <= 0) { e.state = "idle"; e.cd = 48; }
      } else if (adx > 48) {
        e.vx = e.facing * 0.95;
        e.state = "walk";
      } else {
        e.vx = 0;
        if (e.cd === 0) { e.state = "flash"; e.flashT = 16; }
      }
    } else if (e.type === "mgnest") {
      e.vx = 0;
      e.facing = 1;
      if (e.state === "flash") {
        e.flashT--;
        e.aim = "red";
        if (e.flashT <= 0) {
          e.state = "attack";
          e.atkT = 24;
          e.aim = null;
          shots.push({ type: "mg", x: e.x - 28, y: e.y - 28, vx: -4.2, vy: 0, dmg: 8, life: travelLife(4.2), duck: "roll" });
        }
      } else if (e.state === "attack") {
        e.atkT--;
        if (e.atkT === 12) shots.push({ type: "mg", x: e.x - 28, y: e.y - 26, vx: -4.2, vy: 0, dmg: 8, life: travelLife(4.2), duck: "roll" });
        if (e.atkT <= 0) { e.state = "idle"; e.cd = 36; }
      } else if (e.cd === 0 && player.x < e.x) {
        beginWind(e, "red");
      }
    } else if (e.type === "armorcar") {
      if (e.stunT > 0) { e.stunT--; e.vx *= 0.8; }
      else if (e.state === "flash") {
        e.flashT--;
        e.aim = "red";
        if (e.flashT <= 0) {
          e.state = "attack";
          e.atkT = 16;
          e.aim = null;
          leadShot(e, 4.0, 16, "musket", "roll");
        }
      } else if (e.state === "attack") {
        e.atkT--;
        if (e.atkT <= 0) { e.state = "idle"; e.cd = 50; }
      } else {
        if (adx > 80) { e.vx = e.facing * 0.85; e.state = "walk"; }
        else e.vx = e.facing * 0.2;
        if (e.cd === 0) beginWind(e, "red");
      }
    } else if (e.type === "colonel") {
      if (e.stunT > 0) e.stunT--;
      if (e.hp <= 115 && e.phase === 1) {
        e.phase = 2;
        announce("FIRE MISSION", 110);
        brassSting();
      }
      if (e.state === "flash") {
        e.guarded = false;
        e.flashT--;
        if (e.flashT <= 0) {
          e.state = "attack";
          e.atkT = 20;
          const gap = e.phase === 2 ? 52 : 64;
          const spots = [player.x - gap - 20, player.x + 8, player.x + gap + 36];
          for (const x of spots) {
            shots.push({ type: "arty", x, y: GROUND, warn: 48, r: 24, dmg: 18, life: 48 });
          }
        }
      } else if (e.state === "attack") {
        e.atkT--;
        e.guarded = false;
        if (e.atkT <= 0) { e.state = "idle"; e.cd = e.phase === 2 ? 42 : 52; e.guarded = true; }
      } else {
        e.guarded = true;
        e.vx = 0;
        if (e.cd === 0) { e.state = "flash"; e.flashT = 16; }
      }
    } else if (e.type === "rex") {
      if (e.hp <= 130 && e.phase === 1) {
        e.phase = 2;
        announce("THE KING TURNS", 110);
        brassSting();
      }
      if (e.state === "flash") {
        e.flashT--;
        if (e.flashT <= 0) {
          e.state = "charge";
          e.charge = e.phase === 2 ? 42 : 28;
          e.vx = e.facing * (e.phase === 2 ? 3.4 : 2.2);
        }
      } else if (e.state === "charge") {
        e.charge--;
        const pb = bodyBox(player);
        const box = bodyBox(e);
        if (aabb(box.x, box.y, box.w, box.h, pb.x, pb.y, pb.w, pb.h)) {
          hurtPlayer(e.phase === 2 ? 24 : 18, 5.2, e.x);
        }
        if (e.charge <= 0) { e.state = "idle"; e.cd = e.phase === 2 ? 36 : 48; e.vx = 0; }
      } else {
        if (adx > 80) {
          e.vx = e.facing * (e.phase === 2 ? 1.25 : 0.7);
          e.state = "walk";
        } else e.vx = e.facing * 0.25;
        if (e.cd === 0) { e.state = "flash"; e.flashT = e.phase === 2 ? 14 : 22; e.vx = 0; }
      }
    } else if (e.type === "modinf") {
      const cover = wrecks.find((w) => w.alive && Math.abs(w.x - e.x) < 80);
      if (cover && player.x < cover.x && e.x > cover.x - 30) {
        e.guarded = true;
        e.x += (cover.x + 16 - e.x) * 0.15;
        e.vx = 0;
        if (e.cd === 0) { e.state = "flash"; e.flashT = 22; }
      } else e.guarded = false;
      if (e.stunT > 0) { e.stunT--; e.vx *= 0.85; }
      else if (e.state === "flash") {
        e.flashT--;
        e.vx = 0;
        e.aim = "red";
        if (e.flashT <= 0) {
          e.state = "attack";
          e.atkT = 12;
          e.aim = null;
          leadShot(e, 4.6, 11, "burst", "roll");
        }
      } else if (e.state === "attack") {
        e.atkT--;
        if (e.atkT <= 0) { e.state = "idle"; e.cd = 64; }
      } else if (!e.guarded && adx > 90) {
        e.vx = e.facing * 0.8; e.state = "walk";
      } else if (!e.guarded && e.cd === 0) {
        beginWind(e, "red");
      }
    } else if (e.type === "ifv") {
      if (e.stunT > 0) { e.stunT--; e.vx *= 0.8; }
      else if (e.state === "flash") {
        e.flashT--;
        e.aim = "red";
        if (e.flashT <= 0) {
          e.state = "attack"; e.atkT = 16;
          e.aim = null;
          leadShot(e, 4.8, 16, "burst", "roll");
        }
      } else if (e.state === "attack") {
        e.atkT--;
        if (e.atkT <= 0) { e.state = "idle"; e.cd = 48; }
      } else {
        if (adx > 90) { e.vx = e.facing * 0.7; e.state = "walk"; }
        else e.vx = e.facing * 0.15;
        if (e.cd === 0) beginWind(e, "red");
      }
    } else if (e.type === "fracture") {
      if (e.stunT > 0) e.stunT--;
      if (e.hp <= 200 && e.phase === 1) { e.phase = 2; announce("AFTERIMAGE", 100); brassSting(); }
      if (e.hp <= 100 && e.phase === 2) { e.phase = 3; announce("THE BARREL OPENS", 110); brassSting(); }
      if (e.stunT > 0) e.vx *= 0.8;
      else if (e.state === "flash") {
        e.flashT--;
        if (e.flashT <= 0) {
          e.state = "attack";
          e.atkT = e.phase === 2 ? 36 : 22;
          if (e.phase === 1) {
            e.vx = e.facing * 2.4;
          } else if (e.phase === 2) {
            e.vx = e.facing * 3.6;
            shots.push({ type: "ghosthorse", x: e.x, y: GROUND, vx: e.facing * 3.4, vy: 0, dmg: 14, life: 50, facing: e.facing });
          } else {
            e.vx = 0;
            shots.push({ type: "shell", x: e.x + e.facing * 20, y: e.y - 28, vx: e.facing * 5.2, vy: 0, dmg: 22, life: travelLife(5.2), warn: 14, facing: e.facing });
            shots.push({ type: "divedrone", x: player.x + rand(-50, 50), y: -8, vx: 0, vy: 0, warn: 36, dmg: 14, life: 70 });
          }
        }
      } else if (e.state === "attack") {
        e.atkT--;
        const pb = bodyBox(player);
        const box = bodyBox(e);
        if (e.phase < 3 && aabb(box.x, box.y, box.w, box.h, pb.x, pb.y, pb.w, pb.h)) {
          hurtPlayer(e.phase === 2 ? 18 : 16, 4.0, e.x);
        }
        if (e.atkT <= 0) { e.state = "idle"; e.cd = e.phase === 3 ? 40 : 46; e.vx = 0; }
      } else {
        if (adx > 70) { e.vx = e.facing * (e.phase === 2 ? 1.1 : 0.7); e.state = "walk"; }
        else e.vx = e.facing * 0.2;
        if (e.cd === 0) { e.state = "flash"; e.flashT = e.phase === 1 ? 18 : 14; e.vx = 0; }
      }
    } else if (e.type === "javelin") {
      holdAndThrow(e, adx, { near: 100, far: 230, back: 0.8, chase: 0.7, wind: WIND_UP, cd: 74, atk: 14, aim: "gold", fire: hurlJavelin });
    } else if (e.type === "pilum") {
      holdAndThrow(e, adx, { near: 90, far: 250, back: 0.75, chase: 0.65, wind: WIND_UP, cd: 68, aim: "red", fire: (en) => leadShot(en, 3.8, 13, "pilum", "roll") });
    } else if (e.type === "arbalist") {
      holdAndThrow(e, adx, { near: 110, far: 280, back: 0.6, chase: 0.5, wind: WIND_UP, cd: 92, aim: "gold", fire: (en) => leadShot(en, 4.4, 16, "bolt", "jump") });
    } else if (e.type === "voltigeur") {
      holdAndThrow(e, adx, { near: 70, far: 360, back: 0.5, chase: 0.65, wind: WIND_UP, cd: 42, aim: "red", fire: (en) => leadShot(en, 4.8, 14, "musket", "roll") });
    } else if (e.type === "sniper") {
      holdAndThrow(e, adx, { near: 180, far: 420, back: 0.55, chase: 0.45, wind: WIND_UP, cd: 100, aim: "red", fire: (en) => leadShot(en, 6.2, 18, "rifle", "roll") });
    } else if (e.type === "marksman") {
      holdAndThrow(e, adx, { near: 150, far: 380, back: 0.7, chase: 0.55, wind: WIND_UP, cd: 84, aim: "red", fire: (en) => leadShot(en, 6.8, 16, "rifle", "roll") });
    } else if (e.type === "nva" || e.type === "vc") {
      if ((e.dropT || 0) > 0) {
        e.dropT--;
        e.vx = 0;
      } else if (isHueyAir() && !isMounting()) {
        holdAndThrow(e, adx, {
          near: 80,
          far: 380,
          back: 0.4,
          chase: 0.55,
          wind: WIND_UP,
          cd: e.type === "vc" ? 36 : 42,
          atk: 12,
          aim: "red",
          fire: (en) => {
            en.aaN = (en.aaN || 0) + 1;
            const rocket = en.aaN % 3 === 0;
            leadShot(en, rocket ? 3.1 : 4.6, rocket ? 18 : 9, rocket ? "rocket" : "mg", null);
          },
        });
      } else {
        holdAndThrow(e, adx, { near: 70, far: 340, back: 0.55, chase: 0.7, wind: WIND_UP, cd: e.type === "vc" ? 40 : 46, atk: 12, aim: "red", fire: (en) => leadShot(en, 4.4, 12, "rifle", "roll") });
      }
    } else if (e.type === "cadre") {
      if (e.stunT > 0) e.stunT--;
      if (e.hp <= 125 && e.phase === 1) {
        e.phase = 2;
        announce("THE CADRE CALLS", 110);
        brassSting();
      }
      if (e.stunT > 0) {
        e.vx *= 0.8;
      } else if (e.state === "flash") {
        e.flashT--;
        e.aim = "red";
        e.vx = 0;
        if (e.flashT <= 0) {
          e.state = "attack";
          e.atkT = 16;
          e.aim = null;
          if (isHueyAir() && !isMounting()) {
            leadShot(e, 3.2, 20, "rocket", null);
            if (e.phase === 2) leadShot(e, 4.8, 10, "mg", null);
          } else {
            leadShot(e, 5.2, 14, "rifle", "roll");
            if (e.phase === 2) {
              leadShot(e, 4.4, 12, "rifle", "roll");
              shots.push({ type: "arty", x: player.x + rand(-24, 24), y: GROUND, warn: 42, r: 22, dmg: 16, life: 42 });
            }
          }
        }
      } else if (e.state === "attack") {
        e.atkT--;
        if (e.atkT <= 0) { e.state = "idle"; e.cd = e.phase === 2 ? 36 : 48; }
      } else if (adx > 70) {
        e.vx = e.facing * (e.phase === 2 ? 1.05 : 0.65);
        e.state = "walk";
        if (e.cd === 0) { e.state = "flash"; e.flashT = WIND_UP; e.vx = 0; }
      } else {
        e.vx = e.facing * 0.2;
        if (e.cd === 0) { e.state = "flash"; e.flashT = WIND_UP; e.vx = 0; }
      }
    }

    if (e.ledge) {
      e.vy = 0;
      e.y = AQUA.y;
    } else {
      e.vy += GRAVITY;
      e.y += e.vy;
      const floor = standY(e.x, e.y, e.vy);
      landed(e, floor);
    }
    steerAwayFromHoles(e);
    if (e.gait == null) e.gait = e.x * 0.13;
    const step = e.vx * diffCfg().spd;
    e.gait += Math.abs(step);
    e.x += step;
    const left = lock ? lock.left + 20 : 40;
    const right = lock ? lock.right - 20 : LEVEL_W - 40;
    e.x = clamp(e.x, left, right);
    snapOffHole(e);
  }

  function coverSolids() {
    const boxes = covers.slice();
    for (const w of wrecks) {
      if (!w.alive) continue;
      boxes.push({ x: w.x - 22, y: GROUND - 30, w: 44, h: 30, kind: "wreck" });
    }
    return boxes;
  }

  function shotHitsCover(x0, x1, y) {
    if (y == null || x0 == null || x1 == null) return null;
    const left = Math.min(x0, x1);
    const right = Math.max(x0, x1);
    for (const b of coverSolids()) {
      if (y < b.y || y > b.y + b.h) continue;
      if (right < b.x || left > b.x + b.w) continue;
      return b;
    }
    return null;
  }

  function updateShots() {
    const pb = bodyBox(player);
    for (const s of shots) {
      if (s.type === "dronestrike") {
        s.fuse = (s.fuse || s.life) - 1;
        s.life--;
        if (s.fuse <= 0) {
          sparkBurst(s.x, s.y - 10, 22, true);
          bumpShake(14);
          sfx("hit");
          const pb2 = bodyBox(player);
          const dx = player.x - s.x, dy = player.y - s.y;
          if (dx * dx + dy * dy < (s.r || 38) * (s.r || 38)) hurtPlayer(Math.ceil(s.dmg * 0.35), 2.4, s.x);
          for (const e of enemies) {
            if (e.hp <= 0 || e.deadT > 0) continue;
            const ddx = e.x - s.x;
            if (ddx * ddx < (s.r || 38) * (s.r || 38)) {
              e.hp -= s.dmg;
              e.hurtT = 12;
              if (e.hp <= 0) killEnemy(e);
            }
          }
          s.dead = true;
        }
        continue;
      }
      if (s.type === "bomb") {
        s.fuse = (s.fuse || s.life) - 1;
        s.life--;
        const secs = Math.ceil(s.fuse / 60);
        if (s.fuse === 60 || s.fuse === 30) floatText(s.x, s.y - 22, String(Math.max(1, secs)), "#ffe27a");
        if (s.fuse <= 0) {
          sparkBurst(s.x, s.y, 22, true);
          bumpShake(12);
          sfx("hit");
          const dx = player.x - s.x, dy = player.y - s.y;
          if (dx * dx + dy * dy < (s.r || 40) * (s.r || 40)) hurtPlayer(s.dmg, 4.0, s.x);
          s.dead = true;
        }
        continue;
      }
      if (s.life-- <= 0) { s.dead = true; continue; }
      if ((s.type === "spear" || s.type === "chandelier" || s.type === "divedrone") && s.warn > 0) {
        s.warn--;
        if (s.warn === 0) s.vy = s.type === "chandelier" ? 5.4 : s.type === "divedrone" ? 6.2 : 7.2;
        continue;
      }
      if (s.type === "shell" && s.warn > 0) {
        s.warn--;
        if (s.warn === 0) { /* flies next frames */ }
        else continue;
      }
      const born = !!s.fresh;
      if (s.fresh) s.fresh = false;
      const prevX = s.x;
      if (!born) {
        s.vy += s.grav ? s.grav : s.type === "stone" ? 0.18 : s.type === "javelin" ? 0.12 : s.type === "bolt" ? 0.04 : 0;
        if (s.type === "flame") { s.age = (s.age || 0) + 1; s.max = s.max || s.life + s.age; s.vx *= 0.95; s.vy -= 0.02; }
        s.x += s.vx || 0;
        s.y += s.vy || 0;
        if (s.vx && ((s.vx > 0 && s.x > camX + VW + 16) || (s.vx < 0 && s.x < camX - 16))) {
          s.dead = true;
          continue;
        }
        if (s.y < -28 || s.y > VH + 24) {
          s.dead = true;
          continue;
        }
        if (s.friendly && s.type === "rocket" && s.vy > 1.4 && s.y >= floorY(s.x) - 6) {
          s.y = floorY(s.x) - 6;
          const boom = s.boom || 28;
          sparkBurst(s.x, s.y, 16, true);
          bumpShake(8, s.vx >= 0 ? 1 : -1);
          sfx("hit");
          for (const e of enemies) {
            if (e.hp <= 0 || e.deadT > 0) continue;
            if (Math.abs(e.x - s.x) >= boom || Math.abs(e.y - e.h * 0.45 - s.y) >= boom * 0.8) continue;
            const dmg = Math.ceil(s.dmg * 0.55);
            e.hp -= dmg;
            e.hurtT = 12;
            e.vx = (s.vx > 0 ? 1 : -1) * 3.6;
            floatText(e.x, e.y - e.h - 4, "-" + dmg, "#d23a3a");
            if (e.hp <= 0) killEnemy(e);
          }
          s.dead = true;
          continue;
        }
        if (s.type !== "arty" && s.type !== "bomb" && s.type !== "dronestrike" && s.type !== "divedrone" && s.type !== "ghosthorse" && s.type !== "chandelier") {
          const cover = shotHitsCover(prevX, s.x, s.y);
          if (cover) {
            sparkBurst(s.x, s.y, s.type === "rocket" || s.type === "shell" || s.type === "laneshot" || s.type === "ball" ? 14 : 6, true);
            coverBurst(s.x, s.y, s.vx || 0, cover);
            if (s.type === "rocket" || s.type === "shell") bumpShake(6, s.vx >= 0 ? 1 : -1);
            s.dead = true;
            continue;
          }
        }
        if (s.type !== "ball" && s.type !== "laneshot" && s.type !== "rocket" && s.y > floorY(s.x) - 4) {
          s.dead = true; sparkBurst(s.x, floorY(s.x) - 4, 5, true); continue;
        }
      }
      if (s.type === "ball") s.y = GROUND - 8;
      const sw = s.type === "chandelier" ? 22 : s.type === "limber" ? 12 : s.type === "ball" ? 10 : 8;
      const sh = s.type === "chandelier" ? 16 : s.type === "spear" ? 22 : s.type === "ball" ? 10 : 8;
      if (s.type === "arty") {
        s.warn = (s.warn || 0) - 1;
        if (s.warn <= 0) {
          sparkBurst(s.x, s.y - 8, 16, true);
          bumpShake(10);
          const dx = player.x - s.x, dy = player.y - s.y;
          if (dx * dx + dy * dy < (s.r || 24) * (s.r || 24) && player.y > GROUND - 20) hurtPlayer(s.dmg, 3.2, s.x);
          s.dead = true;
        }
        continue;
      }
      if (s.type === "ghosthorse") {
        if (aabb(s.x - 20, s.y - 28, 40, 28, pb.x, pb.y, pb.w, pb.h)) {
          hurtPlayer(s.dmg, 3.2, s.x);
          s.dead = true;
        }
        continue;
      }
      if (s.friendly) {
        let hit = false;
        const boom = s.type === "rocket" ? (s.boom || 28) : 0;
        for (const e of enemies) {
          if (e.hp <= 0 || e.deadT > 0) continue;
          if (!boom && e.type === "mgnest" && s.x < e.x) continue;
          if (!boom && e.type === "modinf" && e.guarded && s.x < e.x) continue;
          const box = bodyBox(e);
          const direct = aabb(s.x - 6, s.y - 12, 14, 24, box.x, box.y, box.w, box.h);
          const splash = boom && Math.abs(e.x - s.x) < boom && Math.abs(e.y - e.h * 0.45 - s.y) < boom * 0.65;
          if (!direct && !splash) continue;
          if (!direct && shotHitsCover(s.x, e.x, e.y - 16)) continue;
          if (s.pierce) {
            s.hitIds = s.hitIds || [];
            if (s.hitIds.indexOf(e) >= 0) continue;
            s.hitIds.push(e);
          }
          const dmg = direct ? s.dmg : Math.ceil(s.dmg * 0.4);
          e.hp -= dmg;
          e.hurtT = 12;
          e.vx = (s.vx > 0 ? 1 : -1) * (boom ? 4.2 : 3.2);
          sparkBurst(s.x, s.y, boom ? 16 : 10, true);
          bloodBurst(direct ? s.x : e.x, direct ? s.y : e.y - e.h * 0.4, s.vx > 0 ? 1 : -1, 10, e.hp <= 0);
          if (s.type !== "flame" || e.hp <= 0) floatText(e.x, e.y - e.h - 4, "-" + dmg, "#d23a3a");
          if (s.type !== "flame") { sfx("hit"); hitstop = Math.max(hitstop, boom ? 6 : 4); }
          else e.vx *= 0.3;
          hit = true;
          if (e.hp <= 0) killEnemy(e);
          if (!boom && !(s.pierce && s.hitIds.length <= s.pierce)) break;
        }
        if (!hit && era === 4) {
          for (const c of cannons) {
            if (c.dead) continue;
            const box = { x: c.x - 26, y: GROUND - 28, w: 52, h: 28 };
            const direct = aabb(s.x - 6, s.y - 8, 14, 16, box.x, box.y, box.w, box.h);
            const splash = boom && Math.abs(c.x - s.x) < boom && Math.abs(GROUND - 14 - s.y) < boom * 0.65;
            if (!direct && !splash) continue;
            c.hp = (c.hp == null ? 36 : c.hp) - (direct ? s.dmg : Math.ceil(s.dmg * 0.4));
            sparkBurst(s.x, s.y, boom ? 16 : 8, true);
            sfx("hit");
            hit = true;
            if (c.hp <= 0) breakCannon(c);
            if (!boom) break;
          }
        }
        if (hit && !(s.pierce && s.hitIds && s.hitIds.length <= s.pierce)) {
          s.dead = true;
          if (boom) bumpShake(10);
        }
        continue;
      }
      if (aabb(s.x - sw / 2, s.y - sh / 2, sw, sh, pb.x, pb.y, pb.w, pb.h)) {
        if (dodgesShot(s)) continue;
        hurtPlayer(s.dmg, 2.6, s.x);
        s.dead = true;
        sparkBurst(s.x, s.y, 8, true);
      }
    }
    for (let i = shots.length - 1; i >= 0; i--) if (shots[i].dead) shots.splice(i, 1);
  }

  // ===================== Credits, shop, continues, profile =====================
  function freshStats() {
    return { kills: 0, bosses: 0, eras: 0, runs: 0, deaths: 0, continues: 0, earned: 0, spent: 0, bought: 0, playMs: 0, best: { easy: 0, medium: 0, hard: 0, insane: 0 } };
  }
  function loadStats(s) {
    const out = freshStats();
    if (!s || typeof s !== "object") return out;
    for (const k of Object.keys(out)) {
      if (k === "best") continue;
      const n = Number(s[k]);
      if (Number.isFinite(n) && n >= 0) out[k] = Math.floor(n);
    }
    if (s.best && typeof s.best === "object") {
      for (const d of Object.keys(out.best)) {
        const n = Number(s.best[d]);
        if (Number.isFinite(n) && n >= 0) out.best[d] = Math.floor(n);
      }
    }
    return out;
  }
  function loadAmmo(a) {
    const out = {};
    if (!a || typeof a !== "object") return out;
    for (const w of ROH.SHOP_WEAPONS) {
      const n = parseInt(a[w.id], 10) || 0;
      if (n > 0) out[w.id] = Math.min(9999, n);
    }
    return out;
  }

  function addCredits(n, x, y) {
    n = n | 0;
    if (n <= 0) return;
    credits = (credits | 0) + n;
    stats.earned += n;
    if (x != null) floatText(x, y, "+" + n + " CR", "#ffe27a");
    refreshCredits();
  }
  function spendCredits(n) {
    n = n | 0;
    if (n <= 0) return true;
    if ((credits | 0) < n) return false;
    credits = (credits | 0) - n;
    stats.spent += n;
    refreshCredits();
    return true;
  }

  // ---------- coin drops ----------
  const MID_FOES = ["elephant", "knight", "gate", "mgnest", "armorcar", "hunter", "ifv"];
  function dropKind(e) {
    if (ROH.isBoss(e.type)) return "boss";
    if (MID_FOES.indexOf(e.type) >= 0 || ROH.isSpecial(e.type)) return "mid";
    return "normal";
  }
  function spawnCoins(x, y, total) {
    if (total <= 0) return;
    // Bosses burst into several coins worth the purse between them.
    const n = Math.min(10, total);
    let left = total;
    for (let i = 0; i < n; i++) {
      const v = i === n - 1 ? left : Math.max(1, Math.round(total / n));
      left -= v;
      coins.push({ x: x + rand(-6, 6), y: y - 8, vx: rand(-1.6, 1.6) + (n > 1 ? (i - n / 2) * 0.25 : 0), vy: -rand(2.6, 4.4), v, life: ECON.coinLifeFrames, spin: rand(0, 6), landed: false, magnet: false, delay: 14 + i * 2 });
      if (left <= 0) break;
    }
  }
  function dropCreditsFrom(e) {
    const kind = dropKind(e);
    const total = ROH.rollDrop(kind);
    if (total > 0) spawnCoins(e.x, e.y - (e.h || 30) * 0.5, total);
  }
  function updateCoins() {
    for (const c of coins) {
      if (c.taken) continue;
      c.life--;
      c.spin += 0.25;
      if (c.delay > 0) c.delay--;
      const dx = player.x - c.x;
      const dy = (player.y - 22) - c.y;
      const d2 = dx * dx + dy * dy;
      if (!c.magnet && c.delay <= 0 && player.deadT === 0 && d2 < ECON.magnetPx * ECON.magnetPx) c.magnet = true;
      if (c.magnet) {
        const d = Math.max(0.001, Math.sqrt(d2));
        c.msp = Math.min(11, (c.msp || 2.2) + 0.45);
        const stepLen = Math.min(d, c.msp);
        c.x += (dx / d) * stepLen;
        c.y += (dy / d) * stepLen;
        if (d - stepLen < 12) {
          c.taken = true;
          addCredits(c.v);
          missionEv("coin");
          floatText(c.x, c.y - 10, "+" + c.v, "#ffe27a");
          sparkBurst(c.x, c.y, c.v > 1 ? 10 : 5, true);
          sfx("coin");
          if (c.v >= 5) haptic(8);
        }
      } else {
        c.vy += 0.22;
        c.x += c.vx;
        c.y += c.vy;
        const fl = floorY(c.x) - 5;
        if (c.y >= fl) {
          if (holeAt(c.x) || overPit(c.x, 0)) {
            if (c.y > GROUND + 40) c.life = 0;
          } else {
            c.y = fl;
            if (Math.abs(c.vy) > 1.2) { c.vy *= -0.45; spawnDust(c.x, fl + 4, 1); }
            else c.vy = 0;
            c.vx *= 0.82;
            c.landed = true;
          }
        }
      }
      if (c.life <= 0) c.taken = true;
    }
    for (let i = coins.length - 1; i >= 0; i--) if (coins[i].taken) coins.splice(i, 1);
  }
  function drawCoins() {
    for (const c of coins) {
      if (c.taken) continue;
      if (c.life < 120 && time % 8 < 4) continue;
      const x = Math.round(c.x - camX);
      const y = Math.round(c.y);
      if (x < -10 || x > VW + 10) continue;
      const big = c.v >= 5;
      const r = big ? 5 : 3.5;
      const w = Math.max(0.6, Math.abs(Math.cos(c.spin))) * r;
      ctx.save();
      if (!perfLow) {
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = "rgba(255,226,122,0.28)";
        ctx.beginPath();
        ctx.arc(x, y, r + 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.fillStyle = "#8a6a1c";
      ctx.beginPath();
      ctx.ellipse(x, y + 0.6, w, r, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffe27a";
      ctx.beginPath();
      ctx.ellipse(x, y, w * 0.86, r * 0.86, 0, 0, Math.PI * 2);
      ctx.fill();
      if (w > r * 0.5) {
        ctx.fillStyle = "#c9a227";
        ctx.fillRect(x - 0.5, y - r * 0.5, 1, r);
      }
      ctx.restore();
    }
  }

  // ---------- arcade continue ----------
  function contCost() { return ROH.continueCost(contUsed); }
  function contScreenOn() { return !!(screens.cont && screens.cont.classList.contains("active")); }
  function shopOpen() { return !!(screens.shop && screens.shop.classList.contains("active")); }
  function enterContinue(from) {
    contFrom = from || "ground";
    contT = ECON.continueSecs * 60;
    contHeld = false;
    contWaiting = false;
    mode = "continue";
    stats.deaths += 1;
    hideAllPlay();
    show(screens.cont);
    refreshPlayTouch();
    refreshCont();
    if (!(ROH.musicSting && ROH.musicSting("continue"))) sfx("countdown");
    persistSave();
  }
  function refreshCont() {
    const cost = contCost();
    const secs = Math.max(0, Math.ceil(contT / 60));
    const set = (id, t) => { const el = document.getElementById(id); if (el && el.textContent !== t) el.textContent = t; };
    set("cont-count", String(secs));
    set("cont-cost", String(cost));
    set("cont-wallet", "CREDITS " + (credits | 0));
    const go = document.getElementById("btn-cont-go");
    const shopBtn = document.getElementById("btn-cont-shop");
    const short = (credits | 0) < cost;
    if (go) go.disabled = short;
    if (shopBtn) shopBtn.classList.toggle("want", short);
    const hint = document.getElementById("cont-hint");
    if (hint) {
      const t = short ? "Need " + (cost - (credits | 0)) + " more credits. Tap SHOP." : contWaiting ? "TAP CONTINUE when ready. No rush." : (contUsed ? "Continue " + (contUsed + 1) + " costs more each time this run." : "Pay to hold the tether. Your score stays.");
      if (hint.textContent !== t) hint.textContent = t;
    }
    const held = document.getElementById("cont-held");
    if (held) held.hidden = !contHeld || contWaiting || shopOpen();
    const count = document.getElementById("cont-count");
    if (count) {
      count.classList.toggle("low", secs <= 3 && !contWaiting);
      count.classList.toggle("waiting", contWaiting);
    }
  }
  function tickContinue() {
    if (contWaiting || contHeld || shopOpen()) return;
    contT--;
    if (contT > 0 && contT % 60 === 0) {
      sfx(contT <= 180 ? "countdownLow" : "countdown");
      if (contT <= 180) haptic(10);
    }
    if (contT % 6 === 0 || contT <= 0) refreshCont();
    if (contT <= 0) giveUpContinue();
  }
  function holdContinue(on) {
    if (mode !== "continue" || contWaiting) return;
    contHeld = on == null ? !contHeld : !!on;
    refreshCont();
  }
  function giveUpContinue() {
    if (mode !== "continue") return;
    hide(screens.cont);
    if (shopOpen()) hide(screens.shop);
    mode = "dead";
    recordRunEnd();
    fillScoreScreens();
    show(screens.dead);
    if (ROH.musicSting) ROH.musicSting(recordRunEnd.best ? "highscore" : "gameover");
    refreshPlayTouch();
  }
  function doContinue() {
    if (mode !== "continue") return false;
    const cost = contCost();
    if (!spendCredits(cost)) {
      openShop("continue", "credits");
      shopMsg("You need " + (cost - (credits | 0)) + " more credits to continue.");
      return false;
    }
    contUsed += 1;
    stats.continues += 1;
    runBoosted = true;
    hide(screens.cont);
    const d = diffCfg();
    player.lives = clamp(d.lives, 1, maxLives);
    sfx("life");
    haptic([20, 30, 20]);
    if (contFrom === "flight") {
      persistSave();
      gotoFlight({ keepLives: true });
      return true;
    }
    const x = nearestSolidX(player.x);
    const keepFacing = player.facing;
    resetPlayer(x);
    player.facing = keepFacing || 1;
    progress.currentHealth = progress.maxHealth;
    player.hp = progress.currentHealth;
    player.invuln = 150;
    shots.length = 0;
    mode = "play";
    if (ROH.musicStart && actx) ROH.musicStart(actx, master, era);
    announce("CONTINUE  ·  THE TETHER HOLDS", 100);
    sparkBurst(player.x, player.y - 30, 26, true);
    bumpShake(8);
    persistSave();
    refreshPlayTouch();
    return true;
  }

  function recordRunEnd() {
    if (runRecorded) return;
    runRecorded = true;
    const d = DIFF[difficulty] ? difficulty : "medium";
    recordRunEnd.best = score > 0 && score > (stats.best[d] || 0);
    if (score > (stats.best[d] || 0)) stats.best[d] = score;
    // Local per-period bests (weekly / monthly / all-time, pure vs all) live in ROH.BOARDS.
    lastRunRow = ROH.BOARDS ? ROH.BOARDS.recordRun({ name: playerName || "", score, era, difficulty: d, boosted: runBoosted, continues: contUsed }) : null;
    persistSave();
  }
  // A continue keeps the score (arcade style); the run is just marked boosted.
  function runIsPure() { return !runBoosted && !(contUsed > 0); }

  // ---------- achievements (local; no native achievements system in this game) ----------
  const ACHIEVEMENTS = [
    { id: "noHelp", name: "NO HELP NEEDED", desc: "Clear all seven eras in one run from Era I with no continues, bought weapons or timed mounts." },
    { id: "bladeOnly", name: "STEEL ALONE", desc: "Clear all seven eras in one run from Era I using only a blade. Continues are fine; the 1940 flight doesn't count." },
  ];
  function steelAloneEarned(run) {
    return !!run && run.won && run.startEra === 1 && run.era === 7 && !run.usedGun;
  }
  function noHelpEarned(run) {
    return !!run && run.won && run.startEra === 1 && run.era === 7 && !run.boosted && !(run.continues > 0);
  }
  function unlockAchievement(id) {
    if (achievements[id]) return false;
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    if (!a) return false;
    achievements[id] = Date.now();
    persistSave({ flush: true });
    showAchToast(a);
    sfx("win");
    return true;
  }
  function showAchToast(a) { showToast("ACHIEVEMENT", a.name); }
  function showToast(kicker, name) {
    const t = document.getElementById("ach-toast");
    if (!t) return;
    // toasts from the same moment (e.g. a win that unlocks two things) queue; an older one is simply replaced
    if (t.classList.contains("show") && Date.now() - (showToast.at || 0) < 1500) { toastQ.push([kicker, name]); return; }
    showToast.at = Date.now();
    const k = t.querySelector("span");
    if (k) k.textContent = kicker;
    const n = document.getElementById("ach-toast-name");
    if (n) n.textContent = name;
    t.hidden = false;
    t.classList.add("show");
    clearTimeout(showAchToast.timer);
    showAchToast.timer = setTimeout(() => {
      t.classList.remove("show");
      t.hidden = true;
      const nx = toastQ.shift();
      if (nx) setTimeout(() => showToast(nx[0], nx[1]), 250);
    }, 4200);
  }
  // v7: ask for a Play rating once, at a happy moment: walking out of the first era whose boss fell.
  // Google decides whether the sheet actually shows (quota); we never ask again either way.
  function maybeAskReview(stub) {
    if (reviewAsked || stats.bosses < 1) return false;
    const N = stub || window.ROHNative;
    if (!stub && !isNativeApp()) return false;
    if (!N || typeof N.requestReview !== "function") return false;
    reviewAsked = true;
    persistSave();
    setTimeout(() => { try { Promise.resolve(N.requestReview()).catch(() => {}); } catch (err) { /* ignore */ } }, stub ? 0 : 1400);
    return true;
  }
  function checkRunAchievements(won) {
    if (noHelpEarned({ won, startEra: runStartEra, era, boosted: runBoosted, continues: contUsed })) unlockAchievement("noHelp");
    if (steelAloneEarned({ won, startEra: runStartEra, era, usedGun: runUsedGun })) unlockAchievement("bladeOnly");
    // v8 legendary blades: the whole game from Era I on Hard (ChronoBlade) or Insane (both). Continues allowed.
    if (won && runStartEra === 1 && era === 7) {
      if (difficulty === "hard" || difficulty === "insane") awardBlade("chrono");
      if (difficulty === "insane") awardBlade("infinite");
    }
  }

  // ---------- leaderboard marks for boosted runs ----------
  function loadBoosted() {
    try { const r = JSON.parse(localStorage.getItem(BOOST_KEY) || "[]"); return Array.isArray(r) ? r : []; } catch (err) { return []; }
  }
  function rememberBoosted(name, sc) {
    const r = loadBoosted();
    r.push({ name, score: sc, at: Date.now() });
    try { localStorage.setItem(BOOST_KEY, JSON.stringify(r.slice(-50))); } catch (err) { /* ignore */ }
  }
  function rowBoosted(row) {
    if (row && row.boosted) return true;
    const r = loadBoosted();
    return r.some((b) => b.name === row.name && b.score === row.score);
  }

  // ---------- bought weapons ----------
  function heavyHeld() { return keys.has("KeyK") || keys.has("KeyX") || pad.heavy || gp.heavyHeld; }
  function armedWeapon() {
    if (bladeArmed()) return null; // v8: a drawn blade holsters bought guns
    if (!activeWeapon || !(ownedAmmo[activeWeapon] > 0)) return null;
    return ROH.weaponById(activeWeapon);
  }
  function weaponReady() {
    return !!armedWeapon() && !isMounted() && !isMounting() && scene !== "flight";
  }
  function nextStockedWeapon() {
    for (const w of ROH.SHOP_WEAPONS) if (ownedAmmo[w.id] > 0) return w.id;
    return "";
  }
  function fireWeapon(w) {
    const dir = player.facing || 1;
    const low = isDucking();
    const mx = player.x + footLunge() + dir * 20;
    const my = player.y - (low ? 18 : 30) * kaelVisScale();
    if (w.shot === "flame") {
      for (let i = 0; i < 2; i++) {
        pushRound({ type: "flame", x: mx + dir * 2, y: my + rand(-2, 2), vx: dir * (w.speed + rand(-0.6, 0.8)), vy: rand(-0.35, 0.25), dmg: w.dmg, life: w.life || 24, pierce: w.pierce, age: 0, wpn: w.id });
      }
    } else {
      const spread = w.spread ? rand(-w.spread, w.spread) : 0;
      pushRound({ type: w.shot, x: mx, y: my, vx: dir * w.speed, vy: spread, dmg: w.dmg, pierce: w.pierce || 0, grav: w.grav || 0, wpn: w.id, life: w.shot === "arrow" ? 90 : undefined });
    }
    ownedAmmo[w.id] = Math.max(0, (ownedAmmo[w.id] || 0) - 1);
    markGunShot();
    wpnCd = w.cd;
    wpnFlash = w.shot === "flame" ? 2 : 5;
    runBoosted = true;
    player.vx -= dir * (w.id === "musket" ? 0.9 : w.id === "flamer" ? 0.05 : 0.25);
    player.gunRecoilT = w.id === "musket" ? 7 : 3;
    if (w.id !== "flamer") microShake(-dir, w.id === "musket" ? 2 : 1);
    if (w.smoke) { spawnDust(mx + dir * 6, my, 8); sparkBurst(mx, my, 12, true); bumpShake(5, dir); }
    else if (w.shot !== "flame") sparkBurst(mx, my, 5, true);
    sfx("wpn_" + w.id);
    gunFireFx(w, dir, low);
    if (w.id === "musket") haptic(25);
    if (!(ownedAmmo[w.id] > 0)) {
      delete ownedAmmo[w.id];
      floatText(player.x, player.y - 56, w.name + " EMPTY", "#e6c35c");
      activeWeapon = nextStockedWeapon();
      if (activeWeapon) floatText(player.x, player.y - 68, ROH.weaponById(activeWeapon).name + " UP", "#ffe27a");
      persistSave();
    } else if (ownedAmmo[w.id] % 10 === 0) {
      persistSave();
    }
  }
  // GT-15: world-space anchor for the held gun (matches drawHeldWeapon) and the FX each shot leaves.
  function gunAnchor(low) {
    const f = player.facing || 1;
    return { f, x: player.x + footLunge() + f * 8, y: player.y - (low ? 18 : 30) * kaelVisScale() };
  }
  function gunPoint(pt, low, id) {
    const a = gunAnchor(low);
    const k = gunScale(id);
    return { x: a.x + a.f * pt[0] * k, y: a.y + pt[1] * k };
  }
  function gunFireFx(w, dir, low) {
    const G = ROH.GunArt;
    if (!G || !gunFx) return;
    const sp = G.SPECS[w.id];
    if (!sp) return;
    wpnKickMax = w.id === "musket" ? 14 : w.id === "pistol" ? 8 : w.id === "ak47" ? 5 : w.id === "bow" ? 18 : 3;
    wpnKick = wpnKickMax;
    wpnSeed = (wpnSeed * 48271 + 7) % 2147483647;
    wpnLastFire = time;
    const m = gunPoint(sp.muzzle, low, w.id);
    const lite = perfLow;
    if (sp.eject && !lite) { const e = gunPoint(sp.eject, low, w.id); gunFx.casing(e.x, e.y, dir, player.y - 1, 1); }
    if (w.id === "musket") {
      gunFx.smoke(m.x, m.y, dir, lite ? 3 : 7, 3.4, 1);
      const pn = gunPoint(sp.pan, low, w.id);
      gunFx.smoke(pn.x, pn.y - 1, dir * 0.2, lite ? 1 : 3, 1.8, 1);
      wpnSmokeT = 70;
    } else if (w.id === "flamer") {
      if (!lite) gunFx.ember(m.x, m.y, dir, 1, 1);
      if (!lite && (ownedAmmo[w.id] % 6) === 0) gunFx.smoke(m.x + dir * 10, m.y - 2, dir, 1, 3, 1);
    } else if (w.id !== "bow") {
      if (!lite) gunFx.smoke(m.x, m.y, dir, 1, 1.4, 1);
      wpnSmokeT = w.id === "ak47" ? 50 : 30;
    }
  }
  function tickWeapon(canAct) {
    if (wpnCd > 0) wpnCd--;
    if (wpnFlash > 0) wpnFlash--;
    if (wpnKick > 0) wpnKick--;
    if (wpnEquipT > 0) wpnEquipT--;
    if (gunFx) {
      // a thin wisp curls off the barrel for a moment after the last shot
      if (wpnSmokeT > 0) {
        wpnSmokeT--;
        const aw = armedWeapon();
        if (aw && aw.id !== "flamer" && aw.id !== "bow" && time - wpnLastFire > 8 && wpnSmokeT % 7 === 0 && !perfLow && ROH.GunArt) {
          const m = gunPoint(ROH.GunArt.SPECS[aw.id].muzzle, isDucking(), aw.id);
          gunFx.smoke(m.x, m.y - 1, (player.facing || 1) * 0.2, 1, 1.1, 1);
        }
      }
      gunFx.tick();
    }
    const w = armedWeapon();
    const want = wpnTrigger || (w && w.auto && heavyHeld());
    wpnTrigger = false;
    if (!w || !want || wpnCd > 0) return;
    if (!canAct || player.rolling || player.blocking || isMounted() || isMounting() || player.deadT > 0) return;
    if (player.attacking && !isLightRec()) return;
    if (player.attacking) cancelLightRec();
    fireWeapon(w);
  }
  function drawHeldWeapon() {
    const w = armedWeapon();
    const hidden = !w || isMounted() || isMounting() || player.rolling || player.deadT > 0;
    if (w && w.id !== wpnShown) { wpnEquipT = wpnShown || !hidden ? 24 : 0; wpnShown = w.id; }
    if (!w) wpnShown = "";
    if (!w) { drawHeldBlade(); return; }
    if (hidden) return;
    const G = ROH.GunArt;
    const f = player.facing || 1;
    const low = isDucking();
    const hx = player.x + footLunge() - camX + f * 8;
    const hy = player.y - (low ? 18 : 30) * kaelVisScale();
    if (!G || !G.SPECS[w.id]) return drawHeldWeaponBasic(w, f, low, hx, hy);
    const sp = G.SPECS[w.id];
    // recoil: snap back fast, ease home; climb lifts the muzzle a touch
    const k = wpnKick > 0 ? Math.pow(wpnKick / wpnKickMax, 1.6) : 0;
    const kick = w.id === "bow" ? 0 : k * (sp.kick || 0);
    const climb = w.id === "bow" ? 0 : k * (sp.climb || 0);
    // equip flourish: swings up from low-ready with a little overshoot and a glint
    let eq = 0;
    if (wpnEquipT > 0) { const t = 1 - wpnEquipT / 24; eq = (1 - t) * (1 - t) * 1.1 - Math.sin(t * Math.PI) * 0.12; }
    const st = { t: time, low: true };
    if (w.id === "pistol" || w.id === "ak47") st.slide = k;
    if (w.id === "musket") st.cock = wpnKick > 0 ? 1 : 0;
    if (w.id === "bow") {
      // nocked and half drawn at rest, string snaps forward on release then re-nocks
      if (wpnKick > 10) { st.pull = 0; st.arrow = false; st.twang = (wpnKick - 10) / 8 * 1.4; }
      else if (wpnKick > 0) { st.pull = 0.15; st.arrow = true; }
      else { st.pull = heavyHeld() ? 0.85 : 0.35; st.arrow = true; }
    }
    if (w.id === "flamer") st.pack = true;
    ctx.save();
    const gs = gunScale(w.id);
    ctx.translate(Math.round(hx) - f * kick * gs, Math.round(hy));
    ctx.scale(f * gs, gs);
    ctx.rotate(eq * 0.9 - climb);
    if (w.id === "bow") ctx.rotate(-0.08);
    G.draw(ctx, w.id, st);
    if (wpnEquipT > 0 && wpnEquipT < 16) {
      // glint sweeping along the barrel
      const gx = sp.box[0] + (sp.box[2] - sp.box[0]) * (1 - wpnEquipT / 16);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = "rgba(255,246,200,0.85)";
      ctx.beginPath();
      ctx.moveTo(gx, -4); ctx.lineTo(gx + 0.8, -1.2); ctx.lineTo(gx + 3.6, -0.8); ctx.lineTo(gx + 0.8, -0.4); ctx.lineTo(gx, 2.4); ctx.lineTo(gx - 0.8, -0.4); ctx.lineTo(gx - 3.6, -0.8); ctx.lineTo(gx - 0.8, -1.2);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    if (wpnFlash > 0 && w.id !== "bow") {
      const m = sp.muzzle;
      if (w.id === "flamer") {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const g = ctx.createRadialGradient(m[0] + 1, m[1], 0, m[0] + 1, m[1], 5);
        g.addColorStop(0, "rgba(255,250,215,0.95)"); g.addColorStop(0.5, "rgba(255,160,50,0.6)"); g.addColorStop(1, "rgba(255,90,20,0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(m[0] + 1, m[1], 5, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else {
        const fk = wpnFlash / 5;
        G.flash(ctx, m[0] + 0.5, m[1], w.id === "musket" ? 3.2 : w.id === "ak47" ? 2.2 : 2.0, fk, wpnSeed, w.id);
        if (w.id === "musket") G.flash(ctx, sp.pan[0], sp.pan[1] - 0.5, 1.3, fk, wpnSeed + 5, "pan");
      }
    }
    ctx.restore();
  }
  // v8: procedural blade in the hand. Always in blade stance (eras IV-VII) or with a legendary armed;
  // in eras I-III with the basic blade only an after-image during the swing (the sprites already carry a weapon).
  function bladeAngle() {
    if (!player.attacking) return -1.05;
    const spec = currentSpec() || {};
    const over = !!(spec.overhead || player.kind === "mega");
    const t = player.phase === "wu" ? player.phaseT / Math.max(1, spec.wu || 1) : player.phase === "active" ? Math.min(1, player.phaseT / Math.max(1, spec.act || 1)) : 1;
    if (player.phase === "wu") return over ? -1.6 - t * 0.6 : player.combo === 2 ? 0.9 + t * 0.3 : -1.2 - t * 0.5;
    if (player.phase === "active") return over ? -2.2 + t * 2.9 : player.combo === 2 ? 1.2 - t * 2.4 : -1.7 + t * 2.3;
    return 0.45;
  }
  // v9 GT-25 sword grip: the front (weapon) hand on each Kael sheet, as a fraction of the cooked sprite
  // (u from the left, v from the top, facing right), plus the painted weapon's angle in degrees for the
  // sword eras (the legendary blade lies over the painted one at rest). Eras IV-VII sheets hold a gun;
  // the blade rides the forward hand there. Measured from bakeDump() frames (tools/grip-shots.mjs).
  const KAEL_HAND = {
    "kael-idle": [0.88, 0.45, -90], "kael-run": [0.91, 0.47, -85], "kael-attack": [0.68, 0.39, -22], "kael-heavy": [0.70, 0.38, -9], "kael-jump": [0.86, 0.42, -90],
    "kael2-idle": [0.50, 0.60, 23], "kael2-run": [0.70, 0.46, -30], "kael2-attack": [0.65, 0.43, -21], "kael2-heavy": [0.83, 0.32, -150], "kael2-jump": [0.79, 0.19, -115],
    "kael3-idle": [0.25, 0.60, 45], "kael3-run": [0.35, 0.62, 42], "kael3-attack": [0.65, 0.43, 0], "kael3-heavy": [0.86, 0.28, -155], "kael3-jump": [0.37, 0.47, -10],
    "kael4-idle": [0.62, 0.46], "kael4-run": [0.69, 0.42], "kael4-jump": [0.63, 0.40],
    "kael5-idle": [0.52, 0.45], "kael5-run": [0.67, 0.45], "kael5-jump": [0.62, 0.36],
    "kael6-idle": [0.62, 0.46], "kael6-run": [0.55, 0.46], "kael6-jump": [0.66, 0.55],
    "kael7-idle": [0.62, 0.47], "kael7-run": [0.72, 0.47], "kael7-jump": [0.63, 0.47],
  };
  let kaelDrawn = null;
  function sprName(spr) {
    for (const k in KAEL_HAND) if (SPR[k] === spr) return k;
    return "";
  }
  // Where the weapon hand is on screen this frame, following the same lunge, bob, squash, lean and pivot as blitKael.
  function bladeHand() {
    const f = player.facing || 1;
    const K = kaelDrawn || { x: player.x + footLunge(), y: player.y, dh: footDrawH(), bob: 0, spr: kaelSprite() };
    const pose = kaelPose();
    const spr = K.spr;
    const hand = spr ? KAEL_HAND[sprName(spr)] : null;
    const h = K.dh;
    let lx = 6;
    let ly = -(isDucking() ? 18 : 30) * kaelVisScale();
    if (spr && hand) {
      const w = (spr.w / spr.h) * h;
      const ax = spr.anchor != null ? spr.anchor : 0.5;
      lx = (hand[0] - ax) * w;
      ly = hand[1] * h - h * (pose.yOff || 1);
    }
    const pv = (pose.pivot || 0) * h * (pose.yOff || 1);
    const rot = pose.rot || 0;
    const c = Math.cos(rot), sn = Math.sin(rot);
    const py = ly + pv;
    const rx = lx * c - py * sn;
    const ry = lx * sn + py * c - pv;
    const kick = gunDrawKick();
    return {
      x: Math.round(K.x - camX) + f * pose.sx * (rx + kick),
      y: Math.round(K.y + (K.bob || 0)) + pose.sy * ry,
      rot,
      rest: hand && hand[2] != null ? hand[2] * Math.PI / 180 : null,
    };
  }
  function drawHeldBlade() {
    const G = ROH.GunArt;
    if (!G || !G.BLADE_SPECS || player.deadT > 0 || player.rolling || isMounted() || isMounting() || !meleeNow()) return;
    const id = bladeArmed() || "basic";
    const legend = id === "chrono" || id === "infinite";
    const always = bladeStance() || legend;
    if (!always && !(player.attacking && player.phase === "active")) return;
    const f = player.facing || 1;
    const hand = bladeHand();
    // rest: lie along the painted sword/spear in eras I-III; swings: the arc, turned with Kael's lean
    let a = (!player.attacking && hand.rest != null && !bladeStance() ? hand.rest : bladeAngle()) + hand.rot;
    if (bladeDrawT > 0) a = -1.05 + (bladeDrawT / 20) * 2.2;
    ctx.save();
    ctx.translate(hand.x, hand.y);
    ctx.scale(f, 1);
    ctx.rotate(a);
    if (!always) ctx.globalAlpha = 0.55;
    G.draw(ctx, "blade_" + id, { t: time });
    ctx.restore();
  }
  function drawGunFx() {
    if (gunFx && gunFx.p.length) gunFx.draw(ctx, camX, 0);
  }
  // Pre-GT-15 look, kept only as a fallback if js/gunart.js failed to load.
  function drawHeldWeaponBasic(w, f, low, hx, hy) {
    const kick = (player.gunRecoilT || 0) > 0 ? -f * 2 : 0;
    ctx.save();
    ctx.translate(Math.round(hx) + kick, Math.round(hy));
    ctx.scale(f * 1.35, 1.35);
    const R = (x, y, ww, hh, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, ww, hh); };
    if (w.id === "pistol") { R(0, -2, 10, 3, "#2a2a2e"); R(1, 1, 3, 4, "#4a3420"); }
    else if (w.id === "musket") { R(-6, -1, 24, 2, "#4a3020"); R(4, -2, 14, 1, "#7a7a80"); }
    else if (w.id === "ak47") { R(-6, -2, 20, 3, "#2a2a2e"); R(-8, -2, 5, 4, "#7a4a1c"); R(2, 1, 3, 5, "#2a2a2e"); }
    else if (w.id === "flamer") { R(-6, -3, 16, 4, "#4a5030"); R(-10, -6, 5, 10, "#6a2a1a"); }
    else { ctx.strokeStyle = "#7a4a1c"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(2, 0, 9, -1.2, 1.2); ctx.stroke(); }
    ctx.restore();
  }
  function drawFlame(s) {
    // GT-15: a smoky orange body (normal blend, so it reads on snow and sand) under an additive hot core,
    // turning to dark smoke as it dies.
    const age = (s.age || 0);
    const k = Math.min(1, age / (s.max || 24));
    const r = 2.5 + k * 8.5;
    const x = s.x - camX;
    const y = s.y - k * 5;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 0.6 - k * 0.45);
    ctx.fillStyle = k < 0.45 ? "#e2581c" : "#8a2e12";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    if (!perfLow) ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = Math.max(0, 0.95 - k * 1.1);
    ctx.fillStyle = k < 0.3 ? "#fff6c8" : "#ffb23a";
    ctx.beginPath();
    ctx.arc(x, y, r * 0.58, 0, Math.PI * 2);
    ctx.fill();
    if (k > 0.55 && !perfLow) {
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = (k - 0.55) * 0.55;
      ctx.fillStyle = "#3c3430";
      ctx.beginPath();
      ctx.arc(x - (s.vx || 0) * 0.5, y - 3, r * 1.05, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }


  // ---------- timed out-of-era mounts ----------
  const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII"];
  function rentBlock(m) {
    if (unlocked < m.kind) return "REACH ERA " + ROMAN[m.kind];
    if (scene === "flight" || mode === "cliffs" || cliffsHeld) return "NOT IN THE SKY";
    if (!(mode === "play" || mode === "pause")) return "IN A RUN";
    if (rental) return "ONE AT A TIME";
    if (isMounted() || isMounting() || isWrecking()) return "ON FOOT ONLY";
    if (player.deadT > 0) return "IN A RUN";
    return "";
  }
  function rentMount(id) {
    const m = ROH.mountById(id);
    if (!m) return Promise.resolve({ ok: false, error: "unknown" });
    const why = rentBlock(m);
    if (why) return Promise.resolve({ ok: false, error: why });
    if ((credits | 0) < m.price) return Promise.resolve({ ok: false, error: "credits" });
    const need = SPR[m.sprite] ? Promise.resolve() : loadNames([m.sprite]);
    return need.then(() => {
      if (!SPR[m.sprite]) return { ok: false, error: "LOADING FAILED" };
      const again = rentBlock(m);
      if (again) return { ok: false, error: again };
      if (!spendCredits(m.price)) return { ok: false, error: "credits" };
      stats.bought += 1;
      runBoosted = true;
      const max = ECON.rentSecs * 60;
      rental = { id: m.id, kind: m.kind, name: m.name, t: max, max, prev: horse };
      horse = { x: player.x, y: player.y, hp: m.hull, maxHp: m.hull, facing: player.facing, mounted: false, alive: false, shrineX: 0, kind: m.kind, mountT: 0, wreckT: 0, rental: true };
      mountHorse();
      sparkBurst(player.x, player.y - 30, 30, true);
      bumpShake(10);
      announce(m.name + "  ·  " + ECON.rentSecs + "s FROM THE RIFT", 110);
      persistSave();
      return { ok: true };
    });
  }
  function endRental(why) {
    if (!rental) return;
    const r = rental;
    rental = null;
    if (horse && horse.rental) {
      const was = isMounted() || isMounting();
      const hx = was ? player.x : horse.x;
      const hy = was ? player.y : horse.y;
      if (was && horse.kind === 6) bailFromHuey();
      if (why !== "silent") {
        sparkBurst(hx, hy - 24, 34, true);
        sparkBurst(hx, hy - 10, 18, false);
        bumpShake(10);
        floatText(hx, hy - 60, "THE RIFT TAKES THE " + r.name + " BACK", "#ffe27a");
        sfx("vanish");
        if (was) player.invuln = Math.max(player.invuln, 40);
      }
      horse.mounted = false;
      horse.alive = false;
      horse = r.prev || null;
      if (horse) { horse.mounted = false; horse.alive = false; horse.mountT = 0; horse.wreckT = 0; }
    }
    refreshPlayTouch();
  }
  function tickRental() {
    if (!rental) return;
    if (!horse || !horse.rental) { rental = null; return; }
    rental.t--;
    if (rental.t === 600 || rental.t === 300) floatText(player.x, player.y - 60, Math.round(rental.t / 60) + "s LEFT", "#e6c35c");
    if (rental.t <= 0) { endRental("time"); return; }
    if ((horse.hp || 0) <= 0 && !isWrecking()) endRental("wrecked");
  }
  function moveEra() {
    return rental && horse && horse.rental && isMounted() ? horse.kind : era;
  }
  function mountKind() { return horse && horse.kind ? horse.kind : era; }
  function mountName(k) {
    return k === 7 ? "TANK" : k === 6 ? "HUEY" : k === 5 ? "JEEP" : k === 4 ? "CART" : "STEED";
  }

  // ---------- shop UI ----------
  function shopMsg(t) {
    const el = document.getElementById("shop-msg");
    if (el) el.textContent = t || "";
  }
  function openShop(from, tab) {
    shopFrom = from || (mode === "title" ? "title" : mode);
    if (tab) shopTab = tab;
    shopMsg("");
    if (window.ROHBilling) window.ROHBilling.init().then(() => { if (shopOpen()) renderShop(); });
    show(screens.shop);
    renderShop();
    if (mode === "continue") {
      // Opening SHOP mid-countdown stops the clock for good: back on the continue screen it reads 0,
      // and CONTINUE / GIVE UP stay available until the player picks one.
      contWaiting = true;
      contHeld = false;
      contT = 0;
      refreshCont();
    }
  }
  function closeShop() {
    if (ROH.promo) ROH.promo.close();
    hide(screens.shop);
    if (ROH.GunArt) ROH.GunArt.unmountAll();
    shopShownTab = "";
    if (mode === "continue") { contHeld = false; refreshCont(); }
    if (shopFrom === "title") maybeClaimDaily();
    refreshCredits();
  }
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  // GT-15 shop v2: art cards with stat bars, price buttons with a coin, owned / armed badges.
  function weaponStats(w) {
    const r = (v) => Math.max(0.08, Math.min(1, v));
    return [
      ["POWER", r(WEAPON_MAX.dpsOf(w) / WEAPON_MAX.dps)],
      ["FIRE RATE", r((60 / w.cd) / WEAPON_MAX.rate)],
      ["AMMO", r(Math.sqrt(w.ammo / WEAPON_MAX.ammo))],
    ];
  }
  function svgLock() {
    const n = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    n.setAttribute("viewBox", "0 0 28 28");
    n.setAttribute("class", "shop-lock");
    n.innerHTML = '<rect x="6" y="12" width="16" height="12" rx="2" fill="#3a2a18" stroke="#e6c35c" stroke-width="1.6"/><path d="M9 12V9a5 5 0 0 1 10 0v3" fill="none" stroke="#e6c35c" stroke-width="2"/><circle cx="14" cy="18" r="1.8" fill="#e6c35c"/>';
    return n;
  }
  function shopItem(opts) {
    const card = el("div", "shop-item" + (opts.badge ? " best" : "") + (opts.cls ? " " + opts.cls : ""));
    if (opts.name && opts.name.length > 9) card.setAttribute("data-long", "1");
    if (opts.id) card.setAttribute("data-id", opts.id);
    card.style.setProperty("--i", String(opts.i || 0));
    if (opts.badge) card.appendChild(el("span", "shop-badge", opts.badge));
    if (opts.ribbon) card.appendChild(el("span", "shop-ribbon", opts.ribbon));
    const art = el("div", "shop-art");
    if (opts.art) {
      const cv = document.createElement("canvas");
      cv.className = "shop-canvas";
      cv.setAttribute("aria-hidden", "true");
      art.appendChild(cv);
      card.__art = { canvas: cv, id: opts.art, opts: opts.artOpts || {} };
    } else if (opts.icon) {
      art.appendChild(el("span", "shop-icon icon-" + opts.icon));
    }
    if (opts.locked) art.appendChild(svgLock());
    card.appendChild(art);
    const name = el("p", "shop-name");
    if (opts.big) { name.appendChild(el("span", "big", opts.big)); name.appendChild(document.createTextNode(opts.name)); }
    else name.textContent = opts.name;
    card.appendChild(name);
    if (opts.era) card.appendChild(el("p", "shop-era", opts.era));
    if (opts.stats) {
      const box = el("div", "shop-stats");
      for (const [label, v] of opts.stats) {
        const row = el("div", "stat");
        row.appendChild(el("span", "stat-l", label));
        const bar = el("span", "stat-bar");
        const fill = el("i");
        fill.style.setProperty("--v", v.toFixed(3));
        bar.appendChild(fill);
        row.appendChild(bar);
        box.appendChild(row);
      }
      card.appendChild(box);
    }
    if (opts.chips && opts.chips.length) {
      const box = el("div", "shop-chips");
      for (const c of opts.chips) box.appendChild(el("span", "chip" + (c[1] ? " " + c[1] : ""), c[0]));
      card.appendChild(box);
    }
    if (opts.sub) card.appendChild(el("p", "shop-sub", opts.sub));
    if (opts.own) card.appendChild(el("p", "shop-own", opts.own));
    const b = el("button", "gold-btn shop-buy");
    b.type = "button";
    if (opts.coin) b.appendChild(el("span", "coin"));
    b.appendChild(document.createTextNode(opts.btn));
    if (opts.id) b.setAttribute("data-buy", opts.id);
    if (opts.disabled) b.disabled = true;
    if (opts.aria) b.setAttribute("aria-label", opts.aria);
    b.addEventListener("click", opts.onBuy);
    card.appendChild(b);
    if (opts.need) card.appendChild(el("p", "shop-need", opts.need));
    return card;
  }
  // Size the shop to the stage: rail (landscape) or top (portrait) tabs, and a type scale for tablets.
  function shopLayout() {
    const card = screens.shop && screens.shop.querySelector(".shop-card");
    const stage = document.getElementById("stage");
    if (!card || !stage) return;
    const W = stage.offsetWidth || window.innerWidth;
    const H = stage.offsetHeight || window.innerHeight;
    const rail = W >= H * 1.25;
    const su = rail ? Math.min(W / 840, H / 400) : Math.min(W / 460, H / 820);
    const s = Math.max(0.86, Math.min(1.5, Math.max(rail ? 0 : Math.min(1, W / 400), su)));
    const sh = Math.max(1, Math.min(1.35, s));
    screens.shop.style.setProperty("--su", s.toFixed(3));
    screens.shop.style.setProperty("--sh", sh.toFixed(3));
    card.setAttribute("data-lay", rail ? "rail" : "top");
    if (rail && H * 0.96 < 440 * s) card.setAttribute("data-short", "1"); else card.removeAttribute("data-short");
  }
  function mountShopArt(body, animateIn) {
    const G = ROH.GunArt;
    if (!G) return;
    G.unmountAll();
    if (!shopOpen()) return; // a buy from a hook / pause re-rendered a closed shop: no showcase loop
    let k = 0;
    for (const card of body.querySelectorAll(".shop-item")) {
      const a = card.__art;
      if (!a) continue;
      const sc = G.mount(a.canvas, a.id, Object.assign({ phase: k++ }, a.opts));
      const art = card.querySelector(".shop-art");
      art.addEventListener("pointerenter", () => { sc.hover = true; if (sc.burst <= 0 && sc.fireT <= 0) sc.trigger(); });
      art.addEventListener("pointerleave", () => { sc.hover = false; });
      art.addEventListener("click", () => sc.trigger());
      if (card.getAttribute("data-id") === shopJust) sc.trigger();
    }
    if (animateIn) {
      body.classList.remove("enter");
      void body.offsetWidth;
      body.classList.add("enter");
    } else body.classList.remove("enter");
  }
  function renderShop() {
    const body = document.getElementById("shop-body");
    if (!body) return;
    shopLayout();
    const billMode = window.ROHBilling ? window.ROHBilling.mode() : "web";
    const set = (id, t) => { const n = document.getElementById(id); if (n) n.textContent = t; };
    set("shop-credits", String(credits | 0));
    const tb = document.getElementById("shop-test");
    if (tb) tb.hidden = billMode !== "test";
    document.querySelectorAll(".shop-tab").forEach((t) => {
      const on = t.getAttribute("data-tab") === shopTab;
      t.classList.toggle("on", on);
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.tabIndex = on ? 0 : -1;
    });
    const animateIn = shopShownTab !== shopTab;
    shopShownTab = shopTab;
    body.innerHTML = "";
    body.setAttribute("data-tab", shopTab);
    body.setAttribute("role", "tabpanel");
    const grid = el("div", "shop-grid");
    let i = 0;
    if (shopTab === "credits") {
      if (billMode === "web") {
        const box = el("div", "shop-note");
        box.appendChild(el("p", "shop-note-big", "Buy credits in the Android app"));
        box.appendChild(el("p", null, "On the web you still earn credits: foes drop coins, bosses drop purses, and the daily reward pays 100. Spend them on continues, weapons and mounts."));
        const g = el("button", "gold-btn ghost", "GET IT ON GOOGLE PLAY");
        g.type = "button";
        g.id = "btn-shop-play";
        g.addEventListener("click", () => {
          if (window.ROHNative && typeof window.ROHNative.openUrl === "function") window.ROHNative.openUrl(PLAY_STORE);
          else window.open(PLAY_STORE, "_blank", "noopener");
        });
        box.appendChild(g);
        body.appendChild(box);
        mountShopArt(body, animateIn);
        return;
      }
      if (billMode === "off") {
        const box = el("div", "shop-note");
        box.appendChild(el("p", "shop-note-big", "The Play Store isn't reachable"));
        box.appendChild(el("p", null, "Check you're signed in to Google Play and online, then reopen the shop."));
        body.appendChild(box);
        mountShopArt(body, animateIn);
        return;
      }
      const S = ROH.STARTER;
      if (ROH.STARTER_PACK_ENABLED && S && !starterBought) {
        grid.appendChild(shopItem({
          id: S.id, i: i++, cls: "pack", art: "coins", artOpts: { tier: 3 }, name: S.name, era: S.credits + " CREDITS + FOUNDER BADGE", sub: billMode === "test" ? "TEST · free" : "", badge: S.badge,
          btn: window.ROHBilling ? window.ROHBilling.priceOf(S.id) : S.price,
          onBuy: () => buyPack(S.id),
        }));
      }
      ROH.PACKS.forEach((p, n) => {
        const price = window.ROHBilling ? window.ROHBilling.priceOf(p.id) : p.price;
        grid.appendChild(shopItem({
          id: p.id, i: i++, cls: "pack", art: "coins", artOpts: { tier: n + 1 }, big: String(p.credits), name: " CREDITS", era: n === 0 ? "A FEW CONTINUES" : n === 1 ? "A WEAPON AND CHANGE" : n === 2 ? "A FULL LOADOUT" : "THE WAR CHEST",
          sub: billMode === "test" ? "TEST · free" : "", badge: p.badge, btn: price, aria: "Buy " + p.credits + " credits for " + price,
          onBuy: () => buyPack(p.id),
        }));
      });
    } else if (shopTab === "weapons") {
      const G = ROH.GunArt;
      for (const w of ROH.SHOP_WEAPONS) {
        const have = ownedAmmo[w.id] || 0;
        const short = (credits | 0) < w.price;
        const armed = have > 0 && activeWeapon === w.id;
        const sp = G && G.SPECS[w.id];
        const chips = [["+" + w.ammo + " " + w.unit]];
        if (w.auto) chips.push(["AUTO"]);
        if (w.pierce) chips.push([w.pierce >= 99 ? "PIERCES ALL" : "PIERCE " + w.pierce]);
        if (have) chips.push(["HAVE " + have, "own"]);
        grid.appendChild(shopItem({
          id: w.id, i: i++, cls: (short ? "short" : "") + (armed ? " armed" : ""), art: G ? w.id : null, icon: G ? null : w.id,
          name: w.name, era: sp ? sp.era + " · " + sp.model : "", stats: weaponStats(w), chips,
          ribbon: armed ? "ARMED" : have ? "OWNED" : "",
          own: have ? "HAVE " + have + (armed ? " · ARMED" : "") : "",
          btn: w.price + " CR", coin: true, short, aria: "Buy " + w.name + " for " + w.price + " credits",
          need: short ? "NEED " + (w.price - (credits | 0)) + " MORE" : "",
          onBuy: () => buyWeapon(w.id),
        }));
      }
      // v8 blades: basic is always yours; legendaries are earned, never sold
      for (const id of ["basic", "chrono", "infinite"]) {
        const b = ROH.BLADES && ROH.BLADES[id];
        if (!b) continue;
        const owned = bladeOwned(id);
        const on = bladeArmed() === id;
        const earn = id === "chrono" ? "EARN ON HARD" : "EARN ON INSANE";
        const how = id === "basic" ? "ANY ERA · ALWAYS YOURS" : id === "chrono" ? "1.55x · IAI SPECIAL" : "2x · TIME CUT SPECIAL";
        grid.appendChild(shopItem({
          id: "blade_" + id, i: i++, cls: "blade" + (owned ? "" : " locked") + (on ? " armed" : ""),
          art: G ? "blade_" + id : null, icon: G ? null : "bow", artOpts: owned ? {} : { locked: true }, locked: !owned,
          name: b.name, era: how,
          chips: owned ? [[on ? "EQUIPPED" : "OWNED", "own"]] : [[earn, "warn"]],
          ribbon: on ? "EQUIPPED" : owned ? "" : earn,
          own: owned ? (on ? "EQUIPPED" : "") : (id === "infinite" && !insaneUnlocked ? "Beat Hard to unlock Insane" : "Clear Era I to VII"),
          btn: owned ? (on ? "SHEATHE" : "EQUIP") : "LOCKED", disabled: !owned,
          aria: owned ? (on ? "Sheathe " : "Equip ") + b.name : b.name + " locked: " + earn,
          onBuy: () => { if (!bladeOwned(id)) return; equipBlade(on ? "" : id, true); shopJust = "blade_" + id; shopMsg(on ? b.name + " sheathed. Guns are back." : b.name + " equipped. LIGHT, HEAVY and MEGA use it in every era."); renderShop(); },
        }));
      }
    } else {
      for (const m of ROH.SHOP_MOUNTS) {
        if (unlocked < m.kind) {
          grid.appendChild(shopItem({
            id: m.id, i: i++, cls: "locked", icon: m.id, locked: true, name: "??????", era: "REACH ERA " + ROMAN[m.kind] + " TO UNLOCK", own: "",
            btn: m.price + " CR", coin: true, disabled: true, onBuy: () => {},
          }));
          continue;
        }
        const why = rentBlock(m);
        const short = (credits | 0) < m.price;
        grid.appendChild(shopItem({
          id: m.id, i: i++, cls: short ? "short" : "", icon: m.id, name: m.name, era: m.from + " · " + ECON.rentSecs + " SECONDS",
          stats: [["HULL", Math.max(0.1, m.hull / 200)], ["TIME", ECON.rentSecs / 60]],
          chips: [[why ? why : (rental ? "ONE AT A TIME" : "RIDE NOW"), why ? "warn" : "own"]],
          own: why ? why : (rental ? "" : "RIDE NOW"),
          btn: m.price + " CR", coin: true, disabled: !!why,
          onBuy: () => buyMount(m.id),
        }));
      }
    }
    body.appendChild(grid);
    if (shopTab === "weapons") body.appendChild(el("p", "shop-foot", "A bought weapon takes over HEAVY on foot until its ammo runs out. Runs that use one are marked on the leaderboard. EQUIP a blade to fight with steel in every era (guns stay holstered; B on a keyboard). Legendary blades are prizes for clearing the whole game from Era I. They stay yours."));
    if (shopTab === "mounts") body.appendChild(el("p", "shop-foot", "Any era, " + ECON.rentSecs + " seconds, then the rift takes it back. Buy from the pause menu during a run. Not in the 1940 sky."));
    if (shopTab === "credits" && billMode === "test") body.appendChild(el("p", "shop-foot", "Test mode on this preview. In the Android app these are real Google Play purchases."));
    mountShopArt(body, animateIn);
    if (shopJust) {
      const j = body.querySelector('.shop-item[data-id="' + shopJust + '"]');
      if (j) j.classList.add("just");
      shopJust = "";
    }
    coachSync();
  }
  function bumpWallet() {
    const w = screens.shop && screens.shop.querySelector(".shop-wallet");
    if (!w) return;
    w.classList.remove("bump");
    void w.offsetWidth;
    w.classList.add("bump");
  }
  function buyPack(id) {
    if (!window.ROHBilling) return Promise.resolve(false);
    shopMsg("…");
    return window.ROHBilling.buy(id).then((r) => {
      if (r.ok) shopMsg("+" + r.pack.credits + " credits" + (r.pack.starter ? " and the FOUNDER badge" : "") + (r.mode === "test" ? " (test mode, nothing charged)" : ". Thank you!"));
      else if (r.error === "cancelled") shopMsg("Purchase cancelled.");
      else if (r.error === "web") shopMsg("Buy credits in the Android app.");
      else if (r.error === "owned") shopMsg("An earlier purchase was restored. Check your credits, then try again.");
      else if (r.error === "unavailable-product") shopMsg("This pack isn't available from Google Play yet. You weren't charged. (" + (r.code || "PRODUCT_NOT_FOUND") + ")");
      else shopMsg("Purchase didn't go through. You weren't charged." + (r.code ? " (" + r.code + ")" : ""));
      renderShop();
      return !!r.ok;
    });
  }
  function onPackGranted(pack) {
    if (pack.starter) { starterBought = true; founder = true; }
    credits = (credits | 0) + pack.credits;
    shopJust = pack.id;
    bumpWallet();
    stats.bought += 1;
    persistSave({ flush: true });
    refreshCredits();
    sfx("life");
    if (shopOpen()) renderShop();
  }
  function buyWeapon(id) {
    const w = ROH.weaponById(id);
    if (!w) return false;
    if (!spendCredits(w.price)) {
      shopMsg("Need " + (w.price - (credits | 0)) + " more credits.");
      shopTab = "credits";
      renderShop();
      return false;
    }
    ownedAmmo[w.id] = (ownedAmmo[w.id] || 0) + w.ammo;
    if (bladeArmed()) equipBlade("", true);
    if (activeWeapon !== w.id) wpnEquipT = 24;
    activeWeapon = w.id;
    wpnShown = w.id;
    shopJust = w.id;
    bumpWallet();
    stats.bought += 1;
    persistSave();
    sfx("pickup");
    shopMsg(w.name + " armed · " + ownedAmmo[w.id] + " " + w.unit.toLowerCase() + ". HEAVY fires it.");
    renderShop();
    return true;
  }
  function buyMount(id) {
    const m = ROH.mountById(id);
    if (!m) return Promise.resolve(false);
    if ((credits | 0) < m.price) {
      shopMsg("Need " + (m.price - (credits | 0)) + " more credits.");
      shopTab = "credits";
      renderShop();
      return Promise.resolve(false);
    }
    return rentMount(id).then((r) => {
      if (r.ok) {
        shopMsg(m.name + " is waiting. " + ECON.rentSecs + "s once you resume.");
        sfx("checkpoint");
      } else shopMsg(r.error === "credits" ? "Not enough credits." : m.name + ": " + r.error.toLowerCase());
      renderShop();
      return !!r.ok;
    });
  }

  // ---------- GT-15 first-run shop tour ----------
  // One-time coach marks: SHOP button > the tabs > WEAPONS > a weapon card > its price > MOUNTS > CREDITS.
  // Done is stored in localStorage (roh.tutorial.shop) and in the save's tips (so cloud save carries it).
  // Skippable at every step, Back closes it, and HOW TO PLAY > SHOP TOUR replays it.
  function tourDone() {
    try { if (localStorage.getItem(TOUR_KEY) === "done") return true; } catch (err) { /* ignore */ }
    return !!(tipsSeen && tipsSeen.shopTour);
  }
  function markTourDone() {
    try { localStorage.setItem(TOUR_KEY, "done"); } catch (err) { /* ignore */ }
    tipsSeen.shopTour = 1;
    persistSave();
  }
  function coachEl() { return document.getElementById("coach"); }
  function coachMaybeAuto() {
    if (coach.on || tourDone()) return;
    // automated test browsers (navigator.webdriver) never get the auto tour; __roh.tour.start() forces it
    if (navigator.webdriver) return;
    if (!titleFront() || dailyBoxOpen()) return;
    if (screens.how && screens.how.classList.contains("active")) return;
    coachStart(false);
  }
  function coachStart(forced) {
    const box = coachEl();
    if (!box) return false;
    if (shopOpen()) closeShop();
    coach.on = true;
    coach.forced = !!forced;
    coach.i = 0;
    coach.lastKey = "";
    box.hidden = false;
    coachSync();
    if (!coach.raf) coach.raf = requestAnimationFrame(coachTick);
    return true;
  }
  function coachEnd(skipped) {
    const box = coachEl();
    coach.on = false;
    if (coach.raf) cancelAnimationFrame(coach.raf);
    coach.raf = 0;
    if (box) box.hidden = true;
    markTourDone();
    coachEnd.last = skipped ? "skipped" : "done";
  }
  function coachNext() {
    if (!coach.on) return;
    const step = TOUR[coach.i];
    if (step && step.last) { coachEnd(false); return; }
    // NEXT does the action the step asks for, so the tour can never get stuck
    // (coachSync then sees the step's need is met and moves on by itself)
    const was = coach.i;
    if (step && step.need === "shop" && !shopOpen()) { hideDailyToast(); openShop(mode === "title" ? "title" : mode, "credits"); }
    if (step && step.need === "weapons" && shopTab !== "weapons") { shopTab = "weapons"; shopMsg(""); renderShop(); }
    coachSync();
    if (coach.i === was) { coach.i = Math.min(TOUR.length - 1, coach.i + 1); coachSync(); }
  }
  function coachTick() {
    coach.raf = 0;
    if (!coach.on) return;
    coachSync();
    coach.raf = requestAnimationFrame(coachTick);
  }
  // Rect of an element in stage coordinates (undoes the 90° stage spin on sideways phones).
  function stageRect(elm) {
    const stage = document.getElementById("stage");
    const r = elm.getBoundingClientRect();
    const sr = stage.getBoundingClientRect();
    const W = stage.offsetWidth, H = stage.offsetHeight;
    if (!document.documentElement.classList.contains("force-land")) return { x: r.left - sr.left, y: r.top - sr.top, w: r.width, h: r.height, W, H };
    let turn = Math.PI / 2;
    try { const m = new DOMMatrixReadOnly(getComputedStyle(stage).transform); turn = Math.atan2(m.b, m.a); } catch (err) { /* keep 90° */ }
    const cx = sr.left + sr.width / 2, cy = sr.top + sr.height / 2;
    const dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
    const c = Math.cos(turn), sn = Math.sin(turn);
    const lx = dx * c + dy * sn, ly = -dx * sn + dy * c;
    const sw = Math.abs(c) > 0.5 ? r.width : r.height, shh = Math.abs(c) > 0.5 ? r.height : r.width;
    return { x: W / 2 + lx - sw / 2, y: H / 2 + ly - shh / 2, w: sw, h: shh, W, H };
  }
  function coachSync() {
    if (!coach.on) return;
    const box = coachEl();
    if (!box) return;
    let step = TOUR[coach.i];
    // advance when the player does the thing themselves
    if (step.need === "shop" && shopOpen()) { coach.i++; step = TOUR[coach.i]; }
    if (step.need === "weapons" && shopTab === "weapons") { coach.i++; step = TOUR[coach.i]; }
    // the shop was closed mid-tour (BACK): go back to the SHOP button step
    if (coach.i > 0 && !shopOpen()) { coach.i = 0; step = TOUR[0]; }
    // steps 4-5 need the weapons tab showing
    if ((coach.i === 3 || coach.i === 4) && shopTab !== "weapons") { shopTab = "weapons"; renderShop(); return; }
    if (!shopOpen() && mode !== "title") { coachEnd(true); return; }
    const waiting = !shopOpen() && !titleFront(); // another title panel is up: hide and wait
    box.classList.toggle("wait", waiting);
    if (waiting) return;
    const target = document.querySelector(step.sel);
    if (!target) return;
    if (coach.i === 3 || coach.i === 4) {
      const pane = target.closest(".shop-pane");
      if (pane && coach.lastKey !== "scrolled" + coach.i) { try { target.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (err) { /* ignore */ } coach.lastKey = "scrolled" + coach.i; }
    }
    const r = stageRect(target);
    const pad = 6;
    const x = Math.max(2, r.x - pad), y = Math.max(2, r.y - pad);
    const w = Math.min(r.W - x - 2, r.w + pad * 2), h = Math.min(r.H - y - 2, r.h + pad * 2);
    const px = (n) => Math.round(n) + "px";
    for (const b of box.querySelectorAll(".coach-block")) {
      const side = b.getAttribute("data-side");
      if (side === "t") Object.assign(b.style, { left: "0px", top: "0px", width: "100%", height: px(y) });
      else if (side === "b") Object.assign(b.style, { left: "0px", top: px(y + h), width: "100%", height: px(Math.max(0, r.H - y - h)) });
      else if (side === "l") Object.assign(b.style, { left: "0px", top: px(y), width: px(x), height: px(h) });
      else Object.assign(b.style, { left: px(x + w), top: px(y), width: px(Math.max(0, r.W - x - w)), height: px(h) });
    }
    const ring = box.querySelector(".coach-ring");
    Object.assign(ring.style, { left: px(x), top: px(y), width: px(w), height: px(h) });
    // tip goes where there is most room; the arrow points from the tip side at the target
    const tip = box.querySelector(".coach-tip");
    const hand = box.querySelector(".coach-hand");
    const key = coach.i + ":" + Math.round(x) + ":" + Math.round(y) + ":" + Math.round(w) + ":" + Math.round(h) + ":" + r.W + ":" + r.H;
    if (key === coach.lastKey) return;
    coach.lastKey = key;
    document.getElementById("coach-step").textContent = (coach.i + 1) + " / " + TOUR.length;
    document.getElementById("coach-title").textContent = step.title;
    document.getElementById("coach-text").textContent = step.text;
    const nx = document.getElementById("coach-next");
    nx.textContent = step.last ? "GOT IT" : step.need === "shop" ? "OPEN SHOP" : step.need === "weapons" ? "SHOW ME" : "NEXT";
    const tw = tip.offsetWidth || 280, th = tip.offsetHeight || 140;
    const room = { below: r.H - (y + h), above: y, right: r.W - (x + w), left: x };
    let tx, ty, dir;
    const hs = 40;
    if (room.below >= th + hs + 8) { dir = "down"; ty = y + h + hs + 4; tx = x + w / 2 - tw / 2; hand.style.left = px(x + w / 2 - hs / 2); hand.style.top = px(y + h + 2); }
    else if (room.above >= th + hs + 8) { dir = "up"; ty = y - hs - 4 - th; tx = x + w / 2 - tw / 2; hand.style.left = px(x + w / 2 - hs / 2); hand.style.top = px(y - hs - 2); }
    else if (room.right >= tw + hs + 8) { dir = "right"; tx = x + w + hs + 4; ty = y + h / 2 - th / 2; hand.style.left = px(x + w + 2); hand.style.top = px(y + h / 2 - hs / 2); }
    else if (room.left >= tw + hs + 8) { dir = "left"; tx = x - hs - 4 - tw; ty = y + h / 2 - th / 2; hand.style.left = px(x - hs - 2); hand.style.top = px(y + h / 2 - hs / 2); }
    else { dir = "none"; tx = r.W / 2 - tw / 2; ty = r.H - th - 10; }
    // the arrow svg points down by default: it sits on the far side of the target from the tip
    hand.hidden = dir === "none";
    hand.setAttribute("data-dir", dir === "down" ? "up" : dir === "up" ? "down" : dir === "right" ? "left" : "right");
    tip.style.left = px(Math.max(6, Math.min(r.W - tw - 6, tx)));
    tip.style.top = px(Math.max(6, Math.min(r.H - th - 6, ty)));
  }

  // ---------- profile ----------
  function fmtTime(ms) {
    const m = Math.floor(ms / 60000);
    const h = Math.floor(m / 60);
    return h > 0 ? h + "h " + (m % 60) + "m" : m + "m";
  }
  // GT-19: last JS error, stored locally only (see the early hook in index.html). There is no error-report endpoint to post to.
  const ERR_KEY = "roh.lastError";
  function readLastError() {
    if (window.__rohLastError && typeof window.__rohLastError === "object") return window.__rohLastError;
    try {
      const raw = localStorage.getItem(ERR_KEY);
      if (!raw) return null;
      const o = JSON.parse(raw);
      return o && typeof o === "object" ? o : null;
    } catch (err) { return null; }
  }
  function openProfile() {
    const inp = document.getElementById("profile-name");
    if (inp) inp.value = playerName;
    const msg = document.getElementById("profile-msg");
    if (msg) msg.textContent = playerName ? "" : "Set a name once; it fills in the leaderboard for you.";
    const set = (id, t) => { const n = document.getElementById(id); if (n) n.textContent = t; };
    set("profile-lv", "LV " + progress.level);
    const fb = document.getElementById("profile-founder");
    if (fb) fb.hidden = !founder;
    const pm = document.getElementById("profile-missions");
    if (pm) fillMissionList(pm);
    const ps = document.getElementById("profile-streak");
    if (ps && ROH.MISSIONS) {
      const st = ROH.MISSIONS.streak();
      const live = st.day === gmtDay() || st.day === ROH.MISSIONS.prevDay(gmtDay());
      ps.textContent = live && st.n > 0 ? "LOGIN STREAK · " + st.n + (st.n === 1 ? " DAY" : " DAYS") : "LOGIN STREAK · collect the daily reward to start one";
    }
    paintCloud();
    const maxed = progress.level >= ROH.MAX_LEVEL;
    set("profile-xp", maxed ? "XP MAX" : progress.currentXP + " / " + progress.xpToNextLevel + " XP");
    const fill = document.getElementById("profile-xp-fill");
    if (fill) fill.style.width = Math.round((maxed ? 1 : progress.currentXP / Math.max(1, progress.xpToNextLevel)) * 100) + "%";
    let stars = 0;
    for (let i = 1; i <= 7; i++) stars += medalCount(medals[i]);
    const dl = (id, rows) => {
      const n = document.getElementById(id);
      if (!n) return;
      n.innerHTML = "";
      for (const [k, v] of rows) {
        const d = el("div");
        d.appendChild(el("dt", null, k));
        d.appendChild(el("dd", null, String(v)));
        n.appendChild(d);
      }
    };
    const b = stats.best;
    dl("profile-stats", [
      ["KILLS", stats.kills],
      ["BOSSES", stats.bosses],
      ["ERAS CLEARED", stats.eras],
      ["BEST · EASY", b.easy],
      ["BEST · MEDIUM", b.medium],
      ["BEST · HARD", b.hard],
      ...(insaneUnlocked || b.insane ? [["BEST · ??????", b.insane]] : []),
      ["CONTINUES", stats.continues],
      ["CREDITS", "+" + stats.earned + " earned · " + stats.spent + " spent"],
      ["PLAY TIME", fmtTime(stats.playMs)],
      ["MEDALS", stars + " / 28 stars"],
    ]);
    const B = ROH.BOARDS;
    if (B) {
      const d = DIFF[difficulty] ? difficulty : "medium";
      const top = (period, pure) => { const r = B.localTop({ period, pure, difficulty: d }, 1)[0]; return r ? r.score : 0; };
      const h = document.getElementById("profile-periods-h");
      if (h) h.textContent = "BESTS · " + d.toUpperCase();
      dl("profile-periods", [
        ["WEEK", top("week", true) + " pure · " + top("week", false) + " all"],
        ["MONTH", top("month", true) + " pure · " + top("month", false) + " all"],
        ["ALL-TIME", top("all", true) + " pure · " + top("all", false) + " all"],
      ]);
    }
    const ach = document.getElementById("profile-ach");
    if (ach) {
      ach.innerHTML = "";
      for (const a of ACHIEVEMENTS) {
        const got = achievements[a.id];
        const li = el("li", got ? "got" : "locked");
        li.appendChild(el("strong", null, (got ? "\u2605 " : "\u2606 ") + a.name));
        li.appendChild(el("span", null, got ? "Unlocked " + new Date(got).toLocaleDateString("en-GB") : a.desc));
        li.title = a.desc;
        ach.appendChild(li);
      }
    }
    const weps = ROH.SHOP_WEAPONS.filter((w) => ownedAmmo[w.id] > 0).map((w) => w.name + " " + ownedAmmo[w.id] + (activeWeapon === w.id ? "*" : ""));
    const crashBox = document.getElementById("profile-crash-wrap");
    const crashP = document.getElementById("profile-last-error");
    const crash = readLastError();
    if (crashBox && crashP) {
      if (crash) {
        crashBox.hidden = false;
        const when = crash.at ? new Date(crash.at).toLocaleString("en-GB", { timeZone: "Europe/London" }) : "";
        crashP.textContent = (when ? when + "\n" : "") + (crash.msg || "error") + (crash.stack ? "\n" + crash.stack : "") + (crash.era ? "\nera " + crash.era : "");
      } else {
        crashBox.hidden = true;
        crashP.textContent = "";
      }
    }
    dl("profile-loadout", [
      ["CREDITS", credits | 0],
      ["WEAPONS", weps.length ? weps.join(" · ") : "None. Visit the shop."],
      ["BLADES", ["basic", "chrono", "infinite"].filter((id) => bladeOwned(id)).map((id) => ROH.BLADES[id].name + (bladeArmed() === id ? "*" : "")).join(" · ")],
      ["MOUNTS", rental ? rental.name + " " + Math.ceil(rental.t / 60) + "s left" : ROH.SHOP_MOUNTS.filter((m) => unlocked >= m.kind).map((m) => m.name + " " + m.price).join(" · ") + " CR (" + ECON.rentSecs + "s, from pause in a run)"],
      ["UNLOCKED", "ERA " + ["", "I", "II", "III", "IV", "V", "VI", "VII"][unlocked]],
    ]);
    show(screens.profile);
  }
  // ---------- v7 cloud save (js/cloudsave.js) and delete-my-data ----------
  function cloudPayload() {
    let save = null;
    try { save = JSON.parse(localStorage.getItem(SAVE_KEY) || "null"); } catch (err) { save = null; }
    let iap = [];
    try { iap = JSON.parse(localStorage.getItem("roh.iap.granted") || "[]") || []; } catch (err) { iap = []; }
    return { v: 1, at: Date.now(), save, iap: Array.isArray(iap) ? iap.slice(-200) : [] };
  }
  function applyCloudPayload(p) {
    if (!p || typeof p !== "object" || !p.save || typeof p.save !== "object") return false;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(p.save));
      const u = parseInt(p.save.unlocked, 10);
      if (u >= 1 && u <= 7) localStorage.setItem("roh.unlocked", String(u));
      if (Array.isArray(p.iap)) {
        let mine = [];
        try { mine = JSON.parse(localStorage.getItem("roh.iap.granted") || "[]") || []; } catch (err) { mine = []; }
        const all = Array.from(new Set(mine.concat(p.iap))).slice(-200);
        localStorage.setItem("roh.iap.granted", JSON.stringify(all));
      }
      return true;
    } catch (err) {
      return false;
    }
  }
  function cloudMsg(t) { const n = document.getElementById("cloud-msg"); if (n) n.textContent = t || ""; }
  function paintCloud() {
    const C = ROH.cloud;
    const box = document.getElementById("profile-cloud");
    if (!box || !C) return;
    const st = document.getElementById("cloud-status");
    const codeEl = document.getElementById("cloud-code");
    const bk = document.getElementById("btn-cloud-backup");
    const form = document.getElementById("cloud-restore");
    const ready = C.isReady();
    const code = C.code();
    box.classList.toggle("off", ready !== true);
    if (codeEl) { codeEl.textContent = code; codeEl.hidden = !code; }
    if (bk) { bk.disabled = ready !== true; bk.textContent = code ? "BACK UP NOW" : "BACK UP MY PROGRESS"; }
    if (form) form.querySelectorAll("input,button").forEach((n) => { n.disabled = ready !== true; });
    if (st) {
      if (ready === true) {
        const at = C.lastAt();
        st.textContent = code
          ? "Backed up " + (at ? new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "soon") + ". Keep this code safe: on a new phone, type it below to get everything back."
          : "Back up your eras, credits and unlocks. You get a code to restore them on any phone.";
      } else if (ready === false) {
        st.textContent = "Cloud save is switching on soon. Your progress is safe on this phone.";
      } else {
        st.textContent = "Checking cloud save…";
        C.probe().then(() => { if (screens.profile && screens.profile.classList.contains("active")) paintCloud(); });
      }
    }
  }
  function cloudBackup() {
    const C = ROH.cloud;
    if (!C) return Promise.resolve(false);
    persistSave();
    cloudMsg("Backing up…");
    return C.backupNow().then((r) => {
      cloudMsg(r.ok ? "Saved to the cloud." : r.error === "not ready" ? "Cloud save isn't on yet." : "Couldn't back up (" + r.error + "). Try again later.");
      paintCloud();
      return !!r.ok;
    });
  }
  function cloudRestore(raw, skipConfirm) {
    const C = ROH.cloud;
    if (!C) return Promise.resolve(false);
    cloudMsg("Looking for that save…");
    return C.fetchSave(raw).then((r) => {
      if (!r.ok) { cloudMsg(r.error); return false; }
      const when = r.at ? new Date(r.at).toLocaleDateString("en-GB") : "the cloud";
      if (!skipConfirm && !window.confirm("Replace the progress on this phone with the save from " + when + "? This can't be undone.")) { cloudMsg("Restore cancelled."); return false; }
      if (!applyCloudPayload(r.save)) { cloudMsg("That save couldn't be read."); return false; }
      C.adopt(r.code, r.at);
      cloudMsg("Restored. Reloading…");
      if (!skipConfirm) setTimeout(() => location.reload(), 600);
      return true;
    });
  }
  function deleteMyData(skipConfirm) {
    if (!skipConfirm && !window.confirm("Delete all your Rip in History data on this phone (eras, credits, scores, name)? Purchased credits can't be restored afterwards unless you have a cloud save code.")) return false;
    const id = (() => { try { return localStorage.getItem(TETHER_KEY) || ""; } catch (err) { return ""; } })();
    const name = playerName;
    const mail = "mailto:rippleofhistory@gmail.com?subject=" + encodeURIComponent("Delete my Rip in History data")
      + "&body=" + encodeURIComponent("Please delete my leaderboard scores and saved data.\nName on the board: " + (name || "(none)") + "\nDevice ID: " + (id || "(none)") + "\n");
    const C = ROH.cloud;
    const wipe = () => {
      try {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf("roh.") === 0) keys.push(k); }
        for (const k of keys) localStorage.removeItem(k);
      } catch (err) { /* ignore */ }
    };
    deleteMyData.lastMail = mail;
    return Promise.resolve(C ? C.forget(true) : null).then(() => {
      wipe();
      if (skipConfirm) return true;
      // Server copies (leaderboard rows, the tether save) are removed by email request.
      const a = document.createElement("a");
      a.href = mail;
      a.target = "_blank";
      a.rel = "noopener";
      document.body.appendChild(a);
      try { a.click(); } catch (err) { /* ignore */ }
      a.remove();
      setTimeout(() => location.reload(), 900);
      return true;
    });
  }
  // GT-19: one-tap name box before the first run, if no leaderboard name is saved yet.
  // There is no Play Games / Games Services plugin in this project (see native-entry.js /
  // package.json). We try an optional runtime hook in case one is added later, and otherwise
  // fall back to a random fun name such as PRIVATE KAEL 482.
  const FUN_RANKS = ["PRIVATE", "SCOUT", "RIDER", "WATCH", "BLADE", "SENTRY"];
  function makeFunName() {
    const rank = FUN_RANKS[(Math.random() * FUN_RANKS.length) | 0];
    const room = 16 - (rank.length + 6); // " KAEL " is 6 characters
    const digits = room >= 4 ? 4 : Math.max(3, room);
    let n = "";
    for (let i = 0; i < digits; i++) n += String((Math.random() * 10) | 0);
    if (/^0+$/.test(n)) n = ("4821").slice(0, digits);
    return (rank + " KAEL " + n).slice(0, 16);
  }
  function readPlayGamesName() {
    return Promise.resolve().then(() => {
      try {
        const cap = window.Capacitor;
        const platform = cap && typeof cap.getPlatform === "function" ? cap.getPlatform() : "";
        if (platform && platform !== "android") return "";
        const plugins = (cap && cap.Plugins) || {};
        const pg = plugins.PlayGames || plugins.GooglePlayGames || window.ROHPlayGames;
        if (!pg) return "";
        const fn = pg.getPlayer || pg.getCurrentPlayer || pg.getDisplayName;
        if (typeof fn !== "function") return "";
        return Promise.resolve(fn.call(pg)).then((p) => {
          const raw = (p && (p.displayName || p.playerName || p.name)) || (typeof p === "string" ? p : "");
          return cleanBoardName(raw) || "";
        }).catch(() => "");
      } catch (err) { return ""; }
    });
  }
  function suggestPlayerName() {
    return readPlayGamesName().then((pg) => {
      lastNameSuggest = pg || makeFunName();
      return lastNameSuggest;
    });
  }
  function nameGateEl() { return document.getElementById("name-gate"); }
  function nameGateOpen() {
    const el = nameGateEl();
    return !!(el && !el.hidden && el.classList.contains("show"));
  }
  function hideNameGate() {
    const el = nameGateEl();
    if (!el) return;
    el.classList.remove("show");
    el.hidden = true;
    pendingFirstRun = null;
  }
  function acceptNameGate() {
    const inp = document.getElementById("name-gate-input");
    const msg = document.getElementById("name-gate-msg");
    const raw = inp ? inp.value : lastNameSuggest;
    const name = cleanBoardName(raw);
    if (!name) {
      if (msg) msg.textContent = "That name can't be used. Try another.";
      if (inp) { inp.value = ""; inp.focus(); }
      return false;
    }
    const go = pendingFirstRun;
    playerName = name;
    persistSave({ flush: true });
    prefillNames();
    const pinp = document.getElementById("profile-name");
    if (pinp) pinp.value = name;
    if (inp) inp.value = name;
    if (msg) msg.textContent = "";
    const el = nameGateEl();
    if (el) { el.classList.remove("show"); el.hidden = true; }
    pendingFirstRun = null;
    if (typeof go === "function") go();
    return true;
  }
  function showNameGate(suggestion, go) {
    hideDailyToast();
    pendingFirstRun = go;
    lastNameSuggest = suggestion || makeFunName();
    const el = nameGateEl();
    const inp = document.getElementById("name-gate-input");
    const msg = document.getElementById("name-gate-msg");
    if (inp) inp.value = lastNameSuggest;
    if (msg) msg.textContent = "";
    if (el) { el.hidden = false; el.classList.add("show"); }
    const btn = document.getElementById("btn-name-gate");
    if (btn && btn.focus) setTimeout(() => { try { btn.focus(); } catch (err) { /* ignore */ } }, 0);
  }
  function requestFirstRun(go) {
    if (playerName) { go(); return; }
    suggestPlayerName().then((sug) => {
      if (playerName) { go(); return; }
      showNameGate(sug, go);
    });
  }

  function saveProfileName(raw) {

    const msg = document.getElementById("profile-msg");
    const trimmed = String(raw || "").trim();
    if (!trimmed) {
      playerName = "";
      persistSave();
      if (msg) msg.textContent = "Name cleared.";
      prefillNames();
      return true;
    }
    const name = cleanBoardName(trimmed);
    if (!name) {
      if (msg) msg.textContent = "That name can't be used. Try another.";
      return false;
    }
    playerName = name;
    persistSave();
    const inp = document.getElementById("profile-name");
    if (inp) inp.value = name;
    if (msg) msg.textContent = "Saved. It fills in your scores.";
    prefillNames();
    return true;
  }
  function prefillNames() {
    for (const id of ["dead-name", "win-name"]) {
      const n = document.getElementById(id);
      if (n && (!n.value || n.dataset.auto === "1")) { n.value = playerName; n.dataset.auto = "1"; }
    }
  }

  function newRunEconomy() {
    contUsed = 0;
    runBoosted = false;
    runUsedGun = false;
    toastQ.length = 0;
    { const t = document.getElementById("ach-toast"); if (t) { t.classList.remove("show"); t.hidden = true; } }
    runRecorded = false;
    rental = null;
    coins.length = 0;
    stats.runs += 1;
  }

  function updatePickups() {
    for (const p of pickups) {
      if (p.taken) continue;
      if (Math.abs(player.x - p.x) < 18 && Math.abs(player.y - p.y) < 30) {
        p.taken = true;
        if (p.type === "plus") {
          progress.currentHealth = Math.min(progress.maxHealth, progress.currentHealth + 25);
          player.hp = progress.currentHealth;
          addScore(25);
          floatText(p.x, p.y - 16, "+25", "#ff6b6b");
          sfx("pickup");
        } else {
          const capNow = diffCfg().cap;
          if (player.lives >= maxLives && maxLives < capNow) maxLives += 1;
          if (player.lives < maxLives) player.lives += 1;
          persistSave();
          addScore(100);
          floatText(p.x, p.y - 16, "+TETHER", "#e6c35c");
          sfx("life");
        }
        sparkBurst(p.x, p.y, 12, true);
      }
    }
    for (const f of flags) {
      if (!f.on && player.x > f.x - 10) {
        f.on = true;
        checkpoint = f.x;
        floatText(f.x, f.y - 70, "TETHER ANCHORED", "#e6c35c");
        sfx("checkpoint");
        tryRespawnVehicle(f.x + 36);
      }
    }
    if (doorOpen && !door.taken && !tallyBlocksDoor() && player.x > door.x - 16) {
      door.taken = true;
      stats.eras += 1;
      missionEv("era");
      maybeAskReview();
      if (era === 1) {
        saveUnlock(2);
        startWarp(2);
      } else if (era === 2) {
        saveUnlock(3);
        startWarp(3);
      } else if (era === 3) {
        saveUnlock(4);
        startWarp(4);
      } else if (era === 4) {
        saveUnlock(5);
        startWarp(5);
      } else if (era === 5) {
        saveUnlock(6);
        startWarp(6);
      } else if (era === 6) {
        saveUnlock(7);
        startWarp(7);
      } else {
        saveUnlock(7);
        if ((difficulty === "hard" || difficulty === "insane") && !insaneUnlocked) {
          insaneUnlocked = true;
          persistSave({ flush: true });
          refreshDiff();
        } else {
          persistSave({ flush: true });
        }
        addScore(2500);
        ending = true;
        setWinCopy(7);
        mode = "win";
        recordRunEnd();
        fillScoreScreens();
        show(screens.win);
        if (ROH.musicSting) ROH.musicSting(recordRunEnd.best ? "highscore" : "clear", "intro");
        else sfx("win");
        checkRunAchievements(true);
      }
    }
  }

  function updateFx() {
    for (const s of sparks) {
      s.x += s.vx;
      s.y += s.vy;
      s.vy += 0.12;
      s.life--;
    }
    recycleDead(sparks, sparkPool);
    const sparkCap = perfLow ? 40 : 96;
    while (sparks.length > sparkCap) sparkPool.push(sparks.pop());
    for (const st of stains) st.life--;
    recycleDead(stains, stainPool);
    if (hurtFlash > 0) hurtFlash--;
    if ((player.parryFlash || 0) > 0) player.parryFlash--;
    for (const f of floats) { f.y -= 0.45; f.life--; }
    recycleDead(floats, floatPool);
    if (banner.t > 0) banner.t--;
    FEEL.shakeX *= FEEL.decay;
    FEEL.shakeY *= FEEL.decay;
    if (Math.abs(FEEL.shakeX) < 0.12) FEEL.shakeX = 0;
    if (Math.abs(FEEL.shakeY) < 0.12) FEEL.shakeY = 0;
    shake = Math.hypot(FEEL.shakeX, FEEL.shakeY);
    for (const b of bits) {
      b.x += b.vx;
      b.y += b.vy;
      b.vy += b.grav;
      b.rot += b.spin || 0;
      b.life--;
    }
    recycleDead(bits, bitPool);
    if (era === 4 && mode === "play") {
      const n = perfLow ? 1 : 2;
      for (let i = 0; i < n; i++) {
        if (snows.length >= 80) break;
        const p = takePool(snowPool);
        if (!p) break;
        p.x = camX + rand(-10, VW + 10);
        p.y = rand(-12, 20);
        p.vy = rand(0.6, 1.4);
        p.vx = rand(-0.3, 0.2);
        p.life = 70;
        snows.push(p);
      }
      for (const r of snows) { r.y += r.vy; r.x += r.vx; r.life--; }
      for (let i = snows.length - 1; i >= 0; i--) {
        if (snows[i].life <= 0 || snows[i].y > GROUND) {
          snowPool.push(snows[i]);
          snows[i] = snows[snows.length - 1];
          snows.pop();
        }
      }
    } else drainToPool(snows, snowPool);
    if (era === 3 && mode === "play") {
      const n = perfLow ? 1 : 3;
      for (let i = 0; i < n; i++) {
        if (rain.length >= 90) break;
        const p = takePool(rainPool);
        if (!p) break;
        p.x = camX + rand(-20, VW + 20);
        p.y = rand(-20, 40);
        p.vy = rand(4.2, 6.4);
        p.life = 40;
        rain.push(p);
      }
      for (const r of rain) { r.y += r.vy; r.x += 0.35; r.life--; }
      for (let i = rain.length - 1; i >= 0; i--) {
        if (rain[i].y > GROUND && rain[i].life > 2) spawnDust(rain[i].x, GROUND - 1, 1);
        if (rain[i].life <= 0 || rain[i].y > GROUND) {
          rainPool.push(rain[i]);
          rain[i] = rain[rain.length - 1];
          rain.pop();
        }
      }
      for (const m of muds) { m.x += m.vx; m.y += m.vy; m.vy += 0.18; m.life--; }
      recycleDead(muds, mudPool);
    } else {
      drainToPool(rain, rainPool);
      drainToPool(muds, mudPool);
    }
    for (const d of dusts) { d.x += d.vx; d.y += d.vy; d.vy += 0.08; d.life--; }
    recycleDead(dusts, dustPool);
    if (!perfLow && motes.length < 16 && time % 5 === 0 && (mode === "play" || mode === "pause")) {
      const m = takePool(motePool);
      if (m) {
        m.x = camX + rand(-20, VW + 20);
        m.y = rand(18, GROUND - 24);
        m.vx = rand(-0.18, 0.18);
        m.vy = rand(-0.16, 0.08);
        m.life = rand(70, 140);
        m.max = 140;
        m.s = rand(0.7, 1.6);
        motes.push(m);
      }
    }
    for (const m of motes) { m.x += m.vx; m.y += m.vy; m.life--; }
    recycleDead(motes, motePool);
    while (motes.length > 24) motePool.push(motes.pop());
  }

  function lookAheadDist() {
    const t = Math.max(0, Math.min(1, Math.abs(player.vx || 0) / CAM.runRef));
    return CAM.lookMin + (CAM.lookMax - CAM.lookMin) * t;
  }

  function camFloorY() {
    if (isHueyAir()) return player.y;
    let y = floorY(player.x);
    for (const L of ledges) {
      if (L.gone) continue;
      const top = L.y + (L.fall || 0);
      if (player.x >= L.x && player.x <= L.x + L.w && player.y <= top + 12) y = Math.min(y, top);
    }
    return y;
  }

  function updateCamera() {
    camLook += ((player.facing || 1) * lookAheadDist() - camLook) * CAM.lookLerp;
    const target = player.x - VW * 0.38 + camLook;
    let min = 0;
    let max = LEVEL_W - VW;
    if (lock) {
      min = lock.left - 40;
      max = lock.right - VW + 40;
    }
    camX += (clamp(target, min, max) - camX) * CAM.xLerp;
    camX = clamp(camX, min, max);

    const flying = isMounted() && isHuey();
    const lifting = isMounting() && isHuey();
    if (flying || lifting) camFocus = player.y;
    else if (player.onGround) {
      if (Math.abs(player.y - camFocus) > CAM.yDead) camFocus = player.y;
    } else if (player.vy > 0.35) {
      const dest = camFloorY();
      if (dest > camFocus + CAM.yDead && dest <= GROUND + 8) camFocus = dest;
    }
    camY += (camFocus - GROUND - camY) * CAM.yLerp;
    camY = clamp(camY, CAM.yMin, CAM.yMax);
  }

  function cull() {
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (e.hp <= 0 && e.deadT <= 0) { enemies.splice(i, 1); continue; }
      if (!ROH.isSpecial(e.type) && e.type !== "knight" && e.x < camX - 260) enemies.splice(i, 1);
    }
  }

  function pollGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let g = null;
    for (let i = 0; i < pads.length; i++) if (pads[i]) { g = pads[i]; break; }
    if (!g) {
      gp.left = gp.right = gp.jump = gp.light = gp.heavy = gp.block = false;
      gp.jumpHeld = gp.lightHeld = gp.heavyHeld = false;
      gp.rollHeld = false;
      return;
    }
    const ax = g.axes && g.axes[0] != null ? g.axes[0] : 0;
    const pressed = (i) => !!(g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > 0.5));
    const dpadL = pressed(14);
    const dpadR = pressed(15);
    const dpadU = pressed(12);
    const dpadD = pressed(13);
    gp.left = ax < -0.38 || dpadL;
    gp.right = ax > 0.38 || dpadR;
    const a = pressed(0);
    const b = pressed(1);
    const x = pressed(2);
    const y = pressed(3);
    if ((a || dpadU) && !gp.jumpHeld) tap.jump = true;
    gp.jumpHeld = a || dpadU;
    gp.jump = a || dpadU;
    if (dpadD && !gp.rollHeld) tap.roll = true;
    gp.rollHeld = dpadD;
    gp.block = b;
    if (x && !gp.lightHeld) tap.light = true;
    gp.lightHeld = x;
    gp.light = x;
    if (y && !gp.heavyHeld) tap.heavy = true;
    gp.heavyHeld = y;
    gp.heavy = y;
  }

  function update() {
    refreshPlayTouchIfChanged();
    pollGamepad();
    // Turn-your-device hold: nothing ticks (play, continue countdown, timed mounts) while it shows.
    if (rotGuard()) return;
    time++;
    inventory.updateBuffs();
    if (mode === "intro") {
      introT++;
      if (introT >= INTRO_LEN) landEra();
      return;
    }
    if (mode === "warp") {
      warpT++;
      if (banner.t > 0) banner.t--;
      if (warpT >= 120) {
        const lives = player.lives;
        const next = warpTo || 2;
        const wait = next === 5 && window.ROHCliffs && !skipCliffs ? [] : missingFor(next).filter((k) => !(next >= 4 && SWORD_PACK.indexOf(k) >= 0));
        if (wait.length) {
          if (!lazy.pending) loadLazy(wait);
          warpT = 120;
          if (banner.t < 2) banner.t = 2;
          return;
        }
        if (next === 5 && window.ROHCliffs && !skipCliffs) {
          gotoFlight({ keepLives: true });
          return;
        }
        if (next === 5) cliffsCleared = true;
        resetLevel({ era: next, keepLives: true });
        player.lives = lives;
        mode = "play";
        announce(eraBanner(next), 150);
        sfx("land");
        if (ROH.musicStart && actx) ROH.musicStart(actx, master, next);
      }
      return;
    }
    if (mode === "continue") { tickContinue(); return; }
    if (mode !== "play") return;
    healEra();
    if (ROH.musicBoss && (time & 15) === 0) ROH.musicBoss(enemies.some((e) => ROH.isBoss(e.type) && e.hp > 0));
    stats.playMs += TICK_MS;
    if (!bossCleared) eraFrames += 1;
    if (tally) tally.t += 1;
    if (hitstop > 0) { hitstop--; updateFx(); return; }
    trySpawns();
    updateGates();
    updateRearAmbush();
    tickRental();
    updateMount();
    updatePlayer();
    hitEnemies();
    for (const e of enemies) updateEnemy(e);
    tickAimTells();
    if (era === 5 && !jurassic && player.x >= ROH.RIFT_X && player.deadT === 0) {
      jurassic = true;
      announce("THE RIFT OPENS", 140);
      brassSting();
      bumpShake(18);
      sparkBurst(player.x, player.y - 40, 24, true);
    }
    if (era === 5 && searchlights.length && player.deadT === 0 && !player.rolling) {
      for (const L of searchlights) {
        L.a += L.da;
        if (L.a < 0.12 || L.a > 1.55) L.da *= -1;
        const cx = L.x + Math.sin(L.a) * 70;
        if (player.y > GROUND - 22 && Math.abs(player.x - cx) < L.w * 0.5) {
          if (time % 16 === 0) {
            progress.takeDamage(2);
            player.hp = progress.currentHealth;
            markDamaged();
            sparkBurst(player.x, player.y - 20, 3, true);
            if (player.hp <= 0) { player.hp = 0; progress.currentHealth = 0; loseLife(); }
          }
        }
      }
    }
    if (era === 7 && mode === "play") {
      droneT--;
      if (droneT <= 0) {
        droneT = 720;
        shots.push({ type: "divedrone", x: player.x + rand(-36, 36), y: -8, vx: 0, vy: 0, warn: 40, dmg: 16, life: 80 });
      }
    }
    if (era === 6 && mode === "play") {
      for (const m of mines) {
        if (m.dead) {
          if (m.boomT > 0) m.boomT--;
          continue;
        }
        m.flash++;
        if (player.deadT === 0 && player.onGround && Math.abs(player.x - m.x) < 14 && Math.abs(player.y - GROUND) < 10) {
          m.dead = true;
          m.boomT = 20;
          sparkBurst(m.x, GROUND - 8, 22, true);
          coverBurst(m.x, GROUND - 8, 1);
          bumpShake(14);
          hurtPlayer(26, 3.4, m.x);
          announce("MINE", 40);
          sfx("swing");
        }
      }
      for (const t of trees) {
        if (t.sprung) continue;
        if (player.x > t.x - 72 && player.x < t.x + 86) {
          t.sprung = true;
          const e = makeEnemy(t.drop || "vc", t.x);
          e.y = GROUND - 92;
          e.vy = 1.6;
          e.dropT = 22;
          e.facing = player.x < t.x ? -1 : 1;
          enemies.push(e);
          announce("FROM THE TREES", 50);
          sfx("checkpoint");
        }
      }
    }
    updateShots();
    if (era === 4) {
      for (const c of cannons) {
        if (c.breakT > 0) c.breakT--;
        if (c.dead) continue;
        c.t++;
        if (c.t % CANNON_CYCLE === CANNON_FIRE_AT) {
          shots.push({
            type: "laneshot",
            x: c.x + c.facing * 20,
            y: GROUND - 24,
            vx: c.facing * 2.5,
            vy: 0,
            dmg: 16,
            life: 170,
          });
          sparkBurst(c.x + c.facing * 22, GROUND - 24, 8, true);
          sfx("swing");
        }
      }
    }
    updatePickups();
    updateCoins();
    updateFx();
    updateCamera();
    cull();
  }

  function blitMount(spr, x, y, facing, dh) {
    if (!spr) return;
    const pose = mountPose(dh);
    const h = pose.h;
    const w = (spr.w / spr.h) * dh;
    const dx = Math.round(x - camX);
    const dy = Math.round(y + pose.bob);
    const ax = spr.anchor != null ? spr.anchor : 0.5;
    ctx.save();
    ctx.translate(dx, dy);
    ctx.scale(facing < 0 ? -1 : 1, 1);
    ctx.rotate(pose.pitch);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(spr.canvas, -w * ax, -h, w, h);
    ctx.restore();
    horse.bob = pose.bob;
  }

  function drawJeepGuns() {
    const dir = player.facing > 0 ? 1 : -1;
    const len = visPx(20);
    const thick = Math.max(3, visPx(3));
    const cap = Math.max(4, visPx(4));
    ctx.save();
    for (const m of jeepGunTips()) {
      const x = m.x - camX;
      const y = m.y;
      ctx.fillStyle = "#14160f";
      ctx.fillRect(dir > 0 ? x - len : x, y - thick / 2, len, thick);
      ctx.fillStyle = "#3a4030";
      ctx.fillRect(dir > 0 ? x - cap : x, y - cap / 2, cap, cap);
    }
    ctx.restore();
  }

  function drawHueyRotors(wx, wy, facing, dh) {
    const mx = wx - camX + facing * 8;
    const my = wy - dh * 0.88;
    const spin = isWrecking() ? 0.35 : 1;
    ctx.save();
    ctx.translate(mx, my);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.28 * spin;
    ctx.fillStyle = "#d8c48a";
    ctx.beginPath();
    ctx.ellipse(0, 0, dh * 0.95, 3.2, time * 0.9 * spin, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.55 * spin;
    ctx.strokeStyle = "#c4b070";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-dh * 0.92, 0);
    ctx.lineTo(dh * 0.92, 0);
    ctx.stroke();
    ctx.restore();
  }

  function blitRider(spr, x, y, facing) {
    if (!spr || !horse) return;
    const seat = riderSeat();
    const gallop = Math.abs(player.vx) > 0.45;
    const gait = time * (gallop ? 0.5 : 0.14);
    const bob = (horse.bob || 0) * 0.85 + Math.sin(gait + 0.4) * (gallop ? 0.8 : 0.3);
    const lean = player.attacking
      ? (player.phase === "wu" ? 0.14 : player.phase === "active" ? (seat.vehicle ? 0.12 : 0.32) : 0.12)
      : (gallop ? seat.baseLean + 0.08 : seat.baseLean);
    const h = seat.sitH;
    const w = (spr.w / spr.h) * h;
    const ax = 0.42;
    const dx = Math.round(x - camX + seat.saddle);
    const dy = Math.round(y - seat.lift + bob);
    if (!seat.vehicle) {
      ctx.save();
      ctx.fillStyle = "rgba(12, 6, 4, 0.55)";
      ctx.beginPath();
      ctx.ellipse(dx, dy + 1, 10, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(dx, dy);
    ctx.scale(facing < 0 ? -1 : 1, seat.squash);
    ctx.rotate(lean);
    ctx.imageSmoothingEnabled = true;
    ctx.shadowColor = "rgba(8, 0, 6, 0.85)";
    ctx.shadowBlur = perfLow ? 0 : 5;
    const src = spr.canvas;
    const srcH = Math.max(1, (src.height * seat.srcFrac) | 0);
    ctx.drawImage(src, 0, 0, src.width, srcH, -w * ax, -h, w, h);
    ctx.restore();
    drawScarfTrail(dx, dy - h * 0.15, facing, h, bob);
  }

  function blit(spr, x, y, facing, dh, flash, bob, squash) {
    if (!spr) return;
    const h = dh;
    const w = (spr.w / spr.h) * h;
    const dx = Math.round(x - camX);
    const dy = Math.round(y + (bob || 0));
    const ax = spr.anchor != null ? spr.anchor : 0.5;
    const sy = squash == null ? 1 : squash;
    ctx.save();
    ctx.translate(dx, dy);
    ctx.scale(facing < 0 ? -1 : 1, sy);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(spr.canvas, -w * ax, -h, w, h);
    if (flash) {
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = typeof flash === "number" ? Math.min(1, flash) : 0.55;
      ctx.drawImage(spr.canvas, -w * ax, -h, w, h);
    }
    ctx.restore();
  }

  function kaelPose() {
    if (player.rolling) {
      const p = 1 - player.rollT / Math.max(1, player.rollMax);
      return { sx: 1.08, sy: 0.7, rot: player.facing * p * Math.PI * 2.1, yOff: 0.55 };
    }
    if (isDucking()) {
      let rot = player.facing * 0.22;
      let sx = 1.06;
      let sy = 1;
      const spec = player.attacking ? currentSpec() : null;
      if (spec && isGunSpec(spec) && (player.phase === "active" || (player.gunRecoilT || 0) > 0)) {
        rot += player.facing * 0.04;
        sx *= 1.03;
      }
      return { sx, sy, rot, yOff: 0.76 };
    }
    let sx = 1, sy = 1, rot = 0, yOff = 1;
    const sm = player.squashMs || 0;
    if (sm > 0) {
      const t = 1 - sm / SQUASH_MS;
      const ease = t * t * (3 - 2 * t);
      sx = (player.squashSx || 1) + (1 - (player.squashSx || 1)) * ease;
      sy = (player.squashSy || 1) + (1 - (player.squashSy || 1)) * ease;
    } else if (!player.onGround) {
      if (player.vy < -0.4) {
        const k = clamp((-player.vy - 0.4) / 5.5, 0, 1);
        sx = 1 - 0.1 * k;
        sy = 1 + 0.12 * k;
      } else if (player.vy > 1.2) {
        const k = clamp((player.vy - 1.2) / 6, 0, 1);
        sx = 1 + 0.1 * k;
        sy = 1 - 0.12 * k;
      }
    } else if (player.anim === "run") {
      const g = gaitFrom(player.gait || player.runT || 0);
      sx = 1 + g.plant * 0.08;
      sy = 1 - g.plant * 0.1;
      rot = g.swing * 0.07;
    } else if (player.anim === "idle") {
      const b = Math.sin(time * 0.08);
      sx = 1 + b * 0.012;
      sy = 1 - b * 0.02;
    }
    const spec = player.attacking ? currentSpec() : null;
    const gunPose = !!(spec && isGunSpec(spec));
    if (player.attacking && !gunPose) {
      const combo = player.combo || 1;
      const heavy = player.kind === "heavy" || player.kind === "mega";
      const overhead = !!(spec && (spec.overhead || player.kind === "mega" || (player.kind === "light" && combo === 3)));
      const phaseT = player.phaseT || 0;
      if (player.phase === "wu") {
        const ant = Math.min(1, phaseT / 3);
        if (overhead) { rot += -0.38 * ant; sx *= 0.92; sy *= 1.08; }
        else if (combo === 2) { rot += -0.28 * ant; sx *= 0.94; sy *= 1.06; }
        else if (heavy) { rot += -0.42 * ant; sx *= 0.9; sy *= 1.1; }
        else { rot += -0.18 * ant; sx *= 0.96; sy *= 1.04; }
      } else if (player.phase === "active") {
        if (overhead) { rot += 0.55; sx *= 1.12; sy *= 0.88; }
        else if (combo === 2) { rot += 0.42; sx *= 1.1; sy *= 0.9; }
        else if (heavy) { rot += 0.48; sx *= 1.14; sy *= 0.86; }
        else { rot += 0.28; sx *= 1.08; sy *= 0.94; }
      } else {
        const recK = 1 - Math.min(1, phaseT / Math.max(1, (spec && spec.rec) || 10));
        if (overhead) { rot += 0.22 * recK; sx *= 1 + 0.04 * recK; sy *= 1 - 0.04 * recK; }
        else if (combo === 2) rot += 0.12 * recK;
        else if (heavy) { rot += 0.18 * recK; sx *= 1.06; sy *= 0.94; }
        else rot += 0.08 * recK;
      }
    } else if (player.attacking && gunPose) {
      const rec = player.gunRecoilT || 0;
      let pivot = 0;
      if (!isMounted() && firearmEra()) {
        rot += era <= 4 ? 0.16 : 0.26;
        yOff = 1;
        pivot = 0.48;
      }
      if (player.phase === "wu") { rot += -0.04; sx *= 0.98; sy *= 1.03; }
      else if (player.phase === "active" || rec > 0) {
        rot += 0.06;
        sx *= 1.04;
        sy *= 0.96;
      }
      return { sx, sy, rot, yOff, pivot };
    }
    return { sx, sy, rot, yOff };
  }

  function drawBlobShadow(wx, footY, rw) {
    if (perfLow) return;
    if (overPit(wx)) return;
    const dx = wx - camX;
    const dy = Math.min(footY, GROUND) + 1;
    if (dx < -24 || dx > VW + 24) return;
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.ellipse(dx, dy, rw, rw * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function blitKael(spr, x, y, facing, dh, bob) {
    if (!spr) return;
    const pose = kaelPose();
    const h = dh;
    const w = (spr.w / spr.h) * h;
    const dx = Math.round(x - camX);
    const dy = Math.round(y + (bob || 0));
    const ax = spr.anchor != null ? spr.anchor : 0.5;
    ctx.save();
    ctx.translate(dx, dy);
    ctx.imageSmoothingEnabled = true;
    ctx.scale(facing < 0 ? -pose.sx : pose.sx, pose.sy);
    const kick = gunDrawKick();
    if (kick) ctx.translate(kick, 0);
    if (pose.rot) {
      const pivot = (pose.pivot || 0) * h * (pose.yOff || 1);
      ctx.translate(0, -pivot);
      ctx.rotate(pose.rot);
      ctx.translate(0, pivot);
    }
    ctx.shadowColor = player.rolling ? "rgba(243, 226, 160, 0.45)" : "rgba(8, 0, 6, 0.9)";
    ctx.shadowBlur = player.rolling ? 8 : (perfLow ? 0 : 6);
    ctx.drawImage(spr.canvas, -w * ax, -h * pose.yOff, w, h);
    ctx.shadowBlur = 0;
    ctx.restore();
    if (!player.rolling && player.anim !== "death" && player.anim !== "idle") drawScarfTrail(dx, dy, facing, h, bob);
  }

  function drawPits() {
    for (const p of pits) {
      const x = p.x - camX;
      if (x + p.w < -8 || x > VW + 8) continue;
      ctx.fillStyle = era === 4 ? "#8aa0b0" : era === 7 ? "#2a2c30" : era === 6 ? "#0c1810" : era === 5 ? "#0c0c0a" : era === 3 ? "#0a0806" : era === 2 ? "#1a1814" : "#4a3014";
      ctx.fillRect(x, GROUND - 4, p.w, VH - GROUND + 10);
      ctx.fillStyle = "#060402";
      ctx.fillRect(x + 3, GROUND + 6, p.w - 6, 48);
      ctx.fillStyle = era === 1 ? "#3a140c" : "#1a0c08";
      const spikes = Math.max(3, (p.w / 18) | 0);
      for (let i = 0; i < spikes; i++) {
        const sx = x + 10 + i * (p.w - 20) / Math.max(1, spikes - 1);
        ctx.beginPath();
        ctx.moveTo(sx - 5, VH - 6);
        ctx.lineTo(sx, GROUND + 18);
        ctx.lineTo(sx + 5, VH - 6);
        ctx.fill();
      }
      ctx.fillStyle = "rgba(230,195,92,0.22)";
      ctx.fillRect(x, GROUND - 5, p.w, 2);
      ctx.fillStyle = "rgba(210,58,58,0.18)";
      ctx.fillRect(x + 6, GROUND + 10, p.w - 12, 8);
    }
  }

  function drawHoleSign() {
    if (!holeSign) return;
    const gx = holeSign.x - camX;
    if (gx < -48 || gx > VW + 48) return;
    const gy = floorY(holeSign.x);
    const ww2 = era === 5;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(-0.1);
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.fillRect(-3, -4, 8, 5);
    ctx.fillStyle = "#2a180c";
    ctx.fillRect(-2, -38, 4, 38);
    ctx.fillStyle = "#6a4420";
    ctx.fillRect(-1, -36, 2, 34);
    if (ww2) {
      ctx.translate(0, -50);
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(18, 14);
      ctx.lineTo(-18, 14);
      ctx.closePath();
      ctx.fillStyle = "#0a0a08";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(14, 12);
      ctx.lineTo(-14, 12);
      ctx.closePath();
      ctx.fillStyle = "#f0d24a";
      ctx.fill();
      ctx.fillStyle = "#111008";
      ctx.font = "bold 12px Cinzel, serif";
      ctx.textAlign = "center";
      ctx.fillText("!", 0, 8);
      ctx.fillStyle = "#f4ead0";
      ctx.fillRect(-30, 16, 60, 14);
      ctx.strokeStyle = "#111008";
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-30, 16, 60, 14);
      ctx.fillStyle = "#111008";
      ctx.font = "bold 7px Cinzel, serif";
      ctx.fillText("ACHTUNG!", 0, 26);
    } else {
      ctx.translate(0, -46);
      ctx.save();
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = "#1a1208";
      ctx.fillRect(-13, -13, 26, 26);
      ctx.fillStyle = "#e8c84a";
      ctx.fillRect(-11, -11, 22, 22);
      ctx.restore();
      ctx.fillStyle = "#1a1208";
      ctx.font = "bold 12px Cinzel, serif";
      ctx.textAlign = "center";
      ctx.fillText("!", 0, 5);
      ctx.fillStyle = "#f3e2a0";
      ctx.fillRect(-32, 16, 64, 13);
      ctx.strokeStyle = "#3a2410";
      ctx.lineWidth = 1;
      ctx.strokeRect(-32, 16, 64, 13);
      ctx.fillStyle = "#5a1020";
      ctx.font = "bold 6px Cinzel, serif";
      ctx.fillText(holeSign.text, 0, 25);
    }
    ctx.restore();
  }

  function drawLedges() {
    for (const L of ledges) {
      if (L.gone || !L.kind) continue;
      const x = L.x - camX + ((L.fragile && L.shakeT > 8) ? Math.sin(time * 1.4) * 1.5 : 0);
      const y = L.y + (L.fall || 0);
      if (x + L.w < -8 || x > VW + 8) continue;
      const top = L.kind === "ice" ? "#d8e4ee" : L.kind === "wood" ? "#6a4422" : L.kind === "brick" ? "#8a5a40" : L.kind === "rubble" ? "#4a443c" : L.kind === "concrete" ? "#6a6e72" : "#d4a85c";
      const side = L.kind === "ice" ? "#9ab0c0" : L.kind === "wood" ? "#3a2410" : L.kind === "brick" ? "#5a3828" : L.kind === "rubble" ? "#2a2620" : L.kind === "concrete" ? "#4a4e52" : "#8a6428";
      const drop = Math.min(22, Math.max(8, GROUND - y - 8));
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(x + 3, y + 4, L.w - 2, drop);
      ctx.fillStyle = side;
      ctx.fillRect(x, y, L.w, drop);
      ctx.fillStyle = top;
      ctx.fillRect(x - 2, y - 6, L.w + 4, 7);
      ctx.fillStyle = "rgba(255,246,200,0.35)";
      ctx.fillRect(x - 1, y - 6, L.w + 2, 2);
      ctx.fillStyle = side;
      ctx.beginPath();
      ctx.moveTo(x + 6, y + drop);
      ctx.lineTo(x + 10, y + drop + 8);
      ctx.lineTo(x + 14, y + drop);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x + L.w - 14, y + drop);
      ctx.lineTo(x + L.w - 10, y + drop + 8);
      ctx.lineTo(x + L.w - 6, y + drop);
      ctx.fill();
      if (L.kind === "wood") {
        ctx.fillStyle = "rgba(0,0,0,0.3)";
        ctx.fillRect(x + 8, y - 4, 1, 5);
        ctx.fillRect(x + L.w * 0.5, y - 4, 1, 5);
      }
      if (L.fragile) {
        ctx.fillStyle = "rgba(80,10,10,0.55)";
        ctx.fillRect(x + 6, y - 3, L.w * 0.3, 2);
        ctx.fillRect(x + L.w * 0.55, y - 2, L.w * 0.28, 2);
      }
    }
  }

  function drawCoverCrate(x, y, w, h) {
    ctx.fillStyle = "#1a1008";
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = "#8a5a28";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#c48a48";
    ctx.fillRect(x, y, w, 5);
    ctx.fillStyle = "#6a4018";
    ctx.fillRect(x, y + h - 5, w, 5);
    ctx.fillStyle = "#d4af37";
    ctx.fillRect(x, y + 6, w, 3);
    ctx.fillRect(x, y + h - 9, w, 3);
    ctx.fillStyle = "#3a2410";
    ctx.fillRect(x + w * 0.48, y, 3, h);
    ctx.strokeStyle = "#5a3814";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 6, y + 8);
    ctx.lineTo(x + w - 6, y + h - 8);
    ctx.moveTo(x + w - 6, y + 8);
    ctx.lineTo(x + 6, y + h - 8);
    ctx.stroke();
    ctx.strokeStyle = "#f0e0b0";
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.strokeStyle = "#e6c35c";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x - 1.5, y - 1.5, w + 3, h + 3);
  }

  function drawCovers() {
    for (const c of covers) {
      const x = c.x - camX;
      if (x + c.w < -8 || x > VW + 8) continue;
      const y = c.y;
      const w = c.w;
      const h = c.h;
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.beginPath();
      ctx.ellipse(x + w * 0.5, GROUND + 3, w * 0.52, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      if (c.kind === "frond") {
        drawCoverCrate(x, y + 10, w, h - 10);
        ctx.fillStyle = "#0e3a14";
        ctx.fillRect(x + w * 0.45, y + 2, 5, h - 4);
        ctx.fillStyle = "#1f7a32";
        ctx.beginPath();
        ctx.moveTo(x + 2, y + h - 8);
        ctx.lineTo(x + 18, y - 8);
        ctx.lineTo(x + 28, y + h - 10);
        ctx.fill();
        ctx.fillStyle = "#3cb44a";
        ctx.beginPath();
        ctx.moveTo(x + 16, y + h - 6);
        ctx.lineTo(x + 34, y - 4);
        ctx.lineTo(x + w - 2, y + h - 8);
        ctx.fill();
        ctx.strokeStyle = "#e6c35c";
        ctx.lineWidth = 1.4;
        ctx.strokeRect(x - 1.5, y + 8.5, w + 3, h - 9);
      } else if (c.kind === "bags") {
        ctx.fillStyle = "#1a1208";
        ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
        const rows = 3;
        for (let row = 0; row < rows; row++) {
          const n = row === 1 ? 2 : 3;
          for (let i = 0; i < n; i++) {
            const bw = w / n;
            const bx = x + i * bw + (row === 1 ? bw * 0.22 : 0);
            const by = y + row * (h / rows);
            ctx.fillStyle = row % 2 ? "#c4a86a" : "#e2cc88";
            ctx.beginPath();
            ctx.ellipse(bx + bw * 0.42, by + h / rows * 0.55, bw * 0.44, h / rows * 0.46, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#2a1c0c";
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.fillStyle = "rgba(255,245,210,0.4)";
            ctx.beginPath();
            ctx.ellipse(bx + bw * 0.32, by + h / rows * 0.38, bw * 0.16, h / rows * 0.14, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.strokeStyle = "#e6c35c";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x - 1.5, y - 1.5, w + 3, h + 3);
      } else {
        drawCoverCrate(x, y, w, h);
      }
      ctx.restore();
    }
  }

  function drawSwing() {
    if (!player.attacking || player.deadT > 0) return;
    const spec = currentSpec();
    if (!spec) return;
    const dir = player.facing;
    const riding = isMounted();
    const seat = riding ? riderSeat() : null;
    const kind = horse && horse.kind ? horse.kind : era;
    let ox = player.x - camX + dir * (riding ? 14 : 8) + (seat ? seat.saddle : 0);
    let oy = player.y - (riding ? seat.lift + 6 : 22);
    if (!riding) { ox += footLunge(); oy = player.y - 22 * kaelVisScale(); } // v9: follow the drawn Kael
    if (riding && kind >= 7) { ox += dir * visPx(26); oy = player.y - visPx(22); }
    else if (riding && kind === 6) { ox += dir * visPx(10); oy = player.y - visPx(10); }
    else if (riding && kind === 5) { ox += dir * visPx(16); oy = player.y - visPx(18); }
    else if (riding && kind === 4) { ox += dir * visPx(10); oy = player.y - visPx(28); }
    const gun = isGunSpec(spec);
    const t = player.phase === "wu" ? player.phaseT / Math.max(1, spec.wu) : player.phase === "active" ? 1 : 0.35;
    const mega = player.kind === "mega";
    ctx.save();
    if (gun) {
      const mouths = gunMuzzles();
      const flashR = spec.shotgun ? 20 : spec.bazooka ? 16 : (mega ? 14 : 10);
      for (const m of mouths) {
        const mx = m.x - camX;
        const my = m.y;
        if (player.phase === "active") {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const g = ctx.createRadialGradient(mx, my, 1, mx, my, flashR * 1.35);
          g.addColorStop(0, "rgba(255,255,240,1)");
          g.addColorStop(0.28, spec.bazooka ? "rgba(255,160,50,0.85)" : "rgba(255,220,140,0.75)");
          g.addColorStop(1, "rgba(210,58,58,0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(mx, my, flashR * 1.35, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#fff6c8";
          ctx.beginPath();
          ctx.moveTo(mx, my - 3);
          ctx.lineTo(mx + dir * (flashR + 8), my);
          ctx.lineTo(mx, my + 3);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          if (spec.shotgun) {
            ctx.strokeStyle = "rgba(255,236,180,0.45)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(mx, my);
            ctx.lineTo(mx + dir * 28, my - 10);
            ctx.moveTo(mx, my);
            ctx.lineTo(mx + dir * 34, my);
            ctx.moveTo(mx, my);
            ctx.lineTo(mx + dir * 28, my + 10);
            ctx.stroke();
          }
        } else if (player.phase === "wu") {
          ctx.fillStyle = "rgba(255,246,200," + (0.25 + t * 0.35) + ")";
          ctx.fillRect(mx - 1, my - 1, 3, 3);
        }
      }
      ctx.restore();
      return;
    }
    const heavy = player.kind === "heavy" || mega || player.kind === "dash";
    const overhead = !!(spec.overhead || mega);
    const reach = spec.range * (heavy ? 1.08 : overhead ? 1.05 : player.combo === 2 ? 0.8 : 0.66);
    const ridingMelee = riding && !gun;
    const saber = ridingMelee && !heavy;
    const lance = ridingMelee && heavy;
    const mEra = meleeEra();
    const legend = spec.blade || "";
    const thrust = (mEra === 5 && !heavy && !riding) || lance;
    const spear = (mEra === 1 && heavy && !riding && !legend) || lance;
    const bash = mEra === 2 && heavy && !riding && !legend;
    const cleave = mEra === 3 && heavy && !riding;
    const a = player.phase === "active" ? 1 : player.phase === "wu" ? 0.3 + t * 0.3 : 0.22;
    const hiCol = legend === "infinite" ? "#efe6ff" : "#fff6c8";
    const loCol = legend === "infinite" ? "#8a5cff" : legend === "chrono" ? "#ffe27a" : "#e6c35c";
    ctx.globalAlpha = a;
    ctx.strokeStyle = mega ? (legend === "infinite" ? "#c9b2ff" : "#ffe27a") : heavy ? hiCol : "#f3e2a0";
    ctx.lineWidth = mega ? 6 : heavy ? (cleave ? 5 : 3.4) : overhead ? 4 : 1.8;
    ctx.lineCap = "round";
    if ((overhead || mega) && player.phase === "active") {
      const burst = ctx.createRadialGradient(ox + dir * 16, oy - 18, 2, ox + dir * 16, oy - 18, mega ? 34 : 24);
      burst.addColorStop(0, "rgba(255,246,200,0.9)");
      burst.addColorStop(0.4, "rgba(230,195,92,0.45)");
      burst.addColorStop(1, "rgba(210,58,58,0)");
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = burst;
      ctx.beginPath();
      ctx.arc(ox + dir * 16, oy - 18, mega ? 34 : 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = a;
    }
    if (saber) {
      const start = dir > 0 ? -1.05 : Math.PI + 1.05;
      const span = 1.85 * dir;
      const r = 14 + reach * (player.phase === "wu" ? 0.45 + t * 0.3 : 1.05);
      const cutY = 6;
      if (player.phase === "active") {
        for (let i = 3; i >= 1; i--) {
          ctx.globalAlpha = 0.28 * i;
          ctx.lineWidth = 3.2 * (i / 3);
          ctx.strokeStyle = i === 1 ? "#fff6c8" : "#e6c35c";
          ctx.beginPath();
          ctx.arc(ox + dir * 4, oy + cutY + i, r - i * 2, start, start + span, dir < 0);
          ctx.stroke();
        }
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = "#e6c35c";
        const tipA = start + span * 0.92;
        ctx.beginPath();
        ctx.arc(ox + dir * 4 + Math.cos(tipA) * r, oy + cutY + Math.sin(tipA) * r, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(ox + dir * 4, oy + cutY, r, start, start + span, dir < 0);
        ctx.stroke();
      }
    } else if (thrust || spear) {
      const len = (player.phase === "active" ? reach : reach * (0.3 + t * 0.5)) * (lance ? 1.35 : 1);
      const fromY = lance ? 10 : (spear || overhead ? -18 : 2);
      const toY = lance ? 2 : (spear || overhead ? -28 : 2);
      ctx.lineWidth = lance ? (mega ? 5 : 3.6) : ctx.lineWidth;
      ctx.beginPath();
      ctx.moveTo(ox + dir * 6, oy + fromY);
      ctx.lineTo(ox + dir * (6 + len), oy + toY);
      ctx.stroke();
      if (player.phase === "active") {
        ctx.strokeStyle = lance ? "#fff6c8" : "rgba(255,255,255,0.7)";
        ctx.lineWidth = lance ? (mega ? 2.6 : 1.8) : 1.2;
        ctx.beginPath();
        ctx.moveTo(ox + dir * 8, oy + fromY * 0.4);
        ctx.lineTo(ox + dir * (8 + len * 0.85), oy + toY * 0.5);
        ctx.stroke();
        if (lance) {
          ctx.fillStyle = "#e6c35c";
          ctx.beginPath();
          ctx.moveTo(ox + dir * (6 + len), oy + toY);
          ctx.lineTo(ox + dir * (6 + len + 10), oy + toY - 4);
          ctx.lineTo(ox + dir * (6 + len), oy + toY + 4);
          ctx.fill();
        }
      }
    } else if (bash && player.phase === "active") {
      ctx.strokeStyle = "rgba(230,195,92,0.8)";
      ctx.lineWidth = mega ? 5 : 3;
      ctx.beginPath();
      ctx.arc(ox + dir * 10, oy + 4, 16 + t * 10, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      const anticipate = player.phase === "wu" && player.phaseT <= 3;
      // v8: each hit of the string has its own arc. L1 = low forward slash, L2 = rising backhand, L3 / heavy = overhead
      const rising = player.kind === "light" && player.combo === 2;
      const low = player.kind === "light" && player.combo === 1;
      const start = rising
        ? (dir > 0 ? 1.0 : Math.PI - 1.0)
        : dir > 0 ? (overhead ? -2.35 : low ? -0.75 : -1.15) : Math.PI - (overhead ? -0.4 : low ? 0.75 : 0.4);
      const span = (cleave || mega ? 2.65 : heavy ? 2.15 : overhead ? 2.3 : rising ? -1.9 : 1.5) * dir * (anticipate ? 0.45 : 1);
      const r = 10 + reach * (player.phase === "wu" ? (anticipate ? 0.22 : 0.4 + t * 0.25) : player.phase === "rec" ? 0.72 : 0.95);
      const lift = overhead ? -22 : cleave ? -8 : rising ? -6 : low ? 6 : 2;
      const ccw = (dir < 0) !== (span * dir < 0);
      if (player.phase === "active") {
        const smears = (overhead || heavy || player.combo === 3) ? 6 : 5;
        const prog = Math.min(1, (player.phaseT + 1) / Math.max(1, spec.act * 0.6));
        ctx.save();
        if (!perfLow) ctx.globalCompositeOperation = "lighter";
        for (let i = smears; i >= 1; i--) {
          ctx.globalAlpha = Math.min(1, 0.2 * i);
          ctx.lineWidth = (mega ? 9 : heavy ? 6.5 : overhead ? 5 : 3.6) * (i / smears);
          ctx.strokeStyle = i === 1 ? hiCol : loCol;
          ctx.beginPath();
          ctx.arc(ox - dir * i * 2.5, oy + lift + i, r - i * 2.4, start, start + span * prog, ccw);
          ctx.stroke();
        }
        ctx.restore();
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(ox, oy + lift, r * 0.72, start, start + span * prog * 0.9, ccw);
        ctx.stroke();
        // blade after-image at the leading edge of the arc
        const tipA = start + span * prog;
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = hiCol;
        ctx.lineWidth = heavy ? 2.6 : 2;
        ctx.beginPath();
        ctx.moveTo(ox + Math.cos(tipA) * r * 0.35, oy + lift + Math.sin(tipA) * r * 0.35);
        ctx.lineTo(ox + Math.cos(tipA) * r, oy + lift + Math.sin(tipA) * r);
        ctx.stroke();
        if (spec.special === "timecut" && !perfLow) {
          // two extra crossing cuts for Time Cut
          ctx.globalAlpha = 0.6;
          ctx.strokeStyle = "#78f0ff";
          ctx.lineWidth = 2;
          for (let k = 1; k <= 2; k++) {
            ctx.beginPath();
            ctx.moveTo(ox + dir * 8, oy - 34 + k * 14);
            ctx.lineTo(ox + dir * (8 + reach), oy - 4 - k * 12);
            ctx.stroke();
          }
        }
      } else {
        ctx.beginPath();
        ctx.arc(ox, oy + lift, r, start, start + span, dir < 0);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawScarfTrail(dx, dy, facing, h, bob) {
    const t = time;
    const back = -facing;
    const rootX = dx - facing * 3;
    const rootY = dy - h * 0.66 + (bob || 0) * 0.2;
    const motion = player.anim === "run" ? 1 : player.anim === "jump" ? 1.15 : 0.7;
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    const ribbons = [
      { w: 2.2, len: 11 * motion, phase: 0, y: 0 },
      { w: 1.6, len: 8 * motion, phase: 1.6, y: 4 },
    ];
    for (const rb of ribbons) {
      const tipX = rootX + back * rb.len + Math.sin(t * 0.2 + rb.phase) * 2;
      const tipY = rootY + 7 + rb.y + Math.sin(t * 0.24 + rb.phase) * 2.4;
      const midX = rootX + back * (rb.len * 0.45);
      const midY = rootY + 3 + rb.y * 0.4;
      ctx.beginPath();
      ctx.moveTo(rootX, rootY + rb.y);
      ctx.quadraticCurveTo(midX, midY, tipX, tipY);
      ctx.strokeStyle = "#120108";
      ctx.lineWidth = rb.w + 1.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(rootX, rootY + rb.y);
      ctx.quadraticCurveTo(midX, midY, tipX, tipY);
      ctx.strokeStyle = "#ff2a52";
      ctx.lineWidth = rb.w;
      ctx.stroke();
    }
    ctx.restore();
  }

  function wrapIntroLine(str, maxW) {
    ctx.font = "12px Cinzel, serif";
    const words = str.split(/\s+/);
    const lines = [];
    let cur = "";
    for (let i = 0; i < words.length; i++) {
      const test = cur ? cur + " " + words[i] : words[i];
      if (cur && ctx.measureText(test).width > maxW) {
        lines.push(cur);
        cur = words[i];
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function drawIntro() {
    const t = introT;
    const p = Math.min(1, t / INTRO_LEN);
    ctx.fillStyle = "#050814";
    ctx.fillRect(0, 0, VW, VH);

    const crackH = Math.min(VH, t * 3.4);
    ctx.save();
    ctx.translate(VW * 0.5, 0);
    ctx.fillStyle = "#e6c35c";
    ctx.shadowColor = "#e6c35c";
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(-1, 0);
    for (let y = 0; y < crackH; y += 8) {
      ctx.lineTo(Math.sin(y * 0.18 + t * 0.08) * 6 + (y % 16 < 8 ? 2 : -3), y);
    }
    ctx.lineTo(1, crackH);
    for (let y = crackH; y >= 0; y -= 8) {
      ctx.lineTo(Math.sin(y * 0.18 + t * 0.08) * 6 + (y % 16 < 8 ? -1 : 2), y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const rows = [];
    for (let pi = 0; pi < INTRO_CRAWL.length; pi++) {
      const wrapped = wrapIntroLine(INTRO_CRAWL[pi], 400);
      for (let li = 0; li < wrapped.length; li++) {
        rows.push({ text: wrapped[li], punch: pi === INTRO_CRAWL.length - 1 });
      }
      if (pi < INTRO_CRAWL.length - 1) rows.push({ text: "", punch: false });
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const gap = 22;
    const speed = (VH + 48 + rows.length * gap) / INTRO_LEN;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!row.text) continue;
      const y = VH + 28 + i * gap - t * speed;
      if (y < -18 || y > VH + 18) continue;
      let a = 1;
      if (y < 28) a = Math.max(0, (y + 14) / 42);
      if (y > VH - 52) a = Math.min(a, Math.max(0, (VH - 22 - y) / 30));
      const sway = Math.sin(t * 0.06 + i * 0.7) * 5;
      const cx = VW / 2 + sway;
      ctx.font = row.punch ? "13px Cinzel, serif" : "12px Cinzel, serif";
      const tw = ctx.measureText(row.text).width;
      ctx.globalAlpha = a * 0.82;
      ctx.fillStyle = "#050814";
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(cx - tw / 2 - 11, y - 10, tw + 22, 20, 6);
      } else {
        ctx.rect(cx - tw / 2 - 11, y - 10, tw + 22, 20);
      }
      ctx.fill();
      ctx.globalAlpha = a;
      ctx.lineJoin = "round";
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#0b1220";
      ctx.shadowColor = "rgba(5,8,20,0.9)";
      ctx.shadowBlur = 8;
      ctx.strokeText(row.text, cx, y);
      ctx.shadowBlur = 0;
      ctx.fillStyle = row.punch ? "#ffe27a" : "#f6e7a8";
      ctx.fillText(row.text, cx, y);
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ctx.textBaseline = "alphabetic";

    ctx.fillStyle = "#cbb57a";
    ctx.font = "8px Cinzel, serif";
    ctx.textAlign = "center";
    ctx.fillText("TAP TO SKIP", VW / 2, 14);

    if (p > 0.82) {
      const a = (p - 0.82) / 0.18;
      ctx.fillStyle = "rgba(224,154,74," + (a * 0.55) + ")";
      ctx.fillRect(0, 0, VW, VH);
    }
  }

  function drawSky() {
    const g = ctx.createLinearGradient(0, 0, 0, GROUND);
    if (ending || (era === 7 && mode === "win")) {
      g.addColorStop(0, "#6a88b0");
      g.addColorStop(0.4, "#c8a070");
      g.addColorStop(0.72, "#e8c090");
      g.addColorStop(1, "#f0d8b0");
    } else if (era === 7) {
      g.addColorStop(0, "#4a5460");
      g.addColorStop(0.4, "#6a7078");
      g.addColorStop(0.75, "#8a8884");
      g.addColorStop(1, "#9a9488");
    } else if (era === 6) {
      g.addColorStop(0, "#1a2438");
      g.addColorStop(0.35, "#3a2848");
      g.addColorStop(0.7, "#6a4830");
      g.addColorStop(1, "#2a3a22");
    } else if (era === 5 && jurassic) {
      g.addColorStop(0, "#1a3a28");
      g.addColorStop(0.45, "#3a6a3a");
      g.addColorStop(0.78, "#6a8a48");
      g.addColorStop(1, "#c4b070");
    } else if (era === 5) {
      g.addColorStop(0, "#6aa0d0");
      g.addColorStop(0.4, "#e0b070");
      g.addColorStop(0.75, "#e8c080");
      g.addColorStop(1, "#f0d0a0");
    } else if (era === 4) {
      g.addColorStop(0, "#9aa8b4");
      g.addColorStop(0.4, "#c4ced6");
      g.addColorStop(0.75, "#e2e8ee");
      g.addColorStop(1, "#f0f4f8");
    } else if (era === 3) {
      g.addColorStop(0, "#07080c");
      g.addColorStop(0.4, "#12161c");
      g.addColorStop(0.72, "#1c2228");
      g.addColorStop(1, "#2a2418");
    } else if (era === 2) {
      g.addColorStop(0, "#14182c");
      g.addColorStop(0.38, "#3a3348");
      g.addColorStop(0.7, "#8a6a58");
      g.addColorStop(1, "#c4a078");
    } else {
      g.addColorStop(0, "#1b1630");
      g.addColorStop(0.35, "#5a3a3a");
      g.addColorStop(0.62, "#c46a38");
      g.addColorStop(1, "#e09a4a");
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, -180, VW, VH + 360);
    drawEraBack();

    ctx.save();
    ctx.globalAlpha = ending ? 0.35 : 0.85;
    ctx.strokeStyle = "#e6c35c";
    ctx.lineWidth = ending ? 1 : 1.4;
    ctx.shadowColor = "#e6c35c";
    ctx.shadowBlur = ending || perfLow ? 0 : 8;
    const ox = -((camX * 0.12) % 400);
    if (ending) {
      ctx.beginPath();
      ctx.moveTo(VW * 0.5, 8);
      ctx.lineTo(VW * 0.5, GROUND - 8);
      ctx.stroke();
    } else for (let k = 0; k < 4; k++) {
      const base = ox + k * 160 + 30;
      ctx.beginPath();
      let x = base, y = 6 + (k % 3) * 8;
      ctx.moveTo(x, y);
      for (let i = 0; i < 9; i++) {
        x += 7 + ((k * 13 + i * 9) % 11);
        y += 10 + ((k + i) % 5) - 2;
        ctx.lineTo(x + Math.sin(time * 0.03 + i) * 0.6, y);
      }
      ctx.stroke();
      if (k === 1) {
        ctx.beginPath();
        ctx.moveTo(base + 28, 40);
        ctx.lineTo(base + 18, 62);
        ctx.lineTo(base + 30, 90);
        ctx.stroke();
      }
    }
    ctx.restore();

    if (!SPR["bg" + era]) {
      if (era === 7 && (ending || mode === "win")) {
        const sun = ctx.createRadialGradient(400, 58, 4, 400, 58, 46);
        sun.addColorStop(0, "#ffd27a");
        sun.addColorStop(1, "rgba(255,140,60,0)");
        ctx.fillStyle = sun;
        ctx.fillRect(350, 20, 100, 80);
      } else if (era === 5) {
        ctx.fillStyle = "rgba(255, 210, 120, 0.12)";
        ctx.fillRect(300, 20, 80, 40);
      } else if (era === 4) {
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.beginPath();
        ctx.arc(86, 38, 16, 0, Math.PI * 2);
        ctx.fill();
      } else if (era !== 3 && era !== 6) {
        const sun = ctx.createRadialGradient(400, 58, 4, 400, 58, 46);
        sun.addColorStop(0, "#ffd27a");
        sun.addColorStop(1, "rgba(255,140,60,0)");
        ctx.fillStyle = sun;
        ctx.fillRect(350, 20, 100, 80);
      } else if (era === 3) {
        const moon = ctx.createRadialGradient(390, 42, 3, 390, 42, 28);
        moon.addColorStop(0, "#c8d0d8");
        moon.addColorStop(1, "rgba(80,90,110,0)");
        ctx.fillStyle = moon;
        ctx.fillRect(360, 18, 60, 50);
      }
    }
  }

  // The camera can rise up to -CAM.yMin px (aqueduct tops, Huey flight). The backdrop art starts at
  // world y 0, so a hard band of plain gradient used to show above it. Extend it upward instead:
  // mirror the art's top strip (no stretching, and the edge stays seamless), fade that mirror into the
  // art's average top colour, and fill the rest of the sky with that colour.
  const skyCaps = new Map();
  const SKY_MIRROR = 56;
  function skyCap(spr) {
    let cap = skyCaps.get(spr.canvas);
    if (cap) return cap;
    const src = spr.canvas;
    let r = 0, gg = 0, b = 0, ok = false;
    try {
      const rows = Math.max(1, Math.round(src.height * 0.04));
      const d = src.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, src.width, rows).data;
      for (let o = 0; o < d.length; o += 4) { r += d[o]; gg += d[o + 1]; b += d[o + 2]; }
      const n = d.length / 4;
      r = Math.round(r / n); gg = Math.round(gg / n); b = Math.round(b / n);
      ok = true;
    } catch (e) {
      ok = false;
    }
    const fade = ctx.createLinearGradient(0, -SKY_MIRROR, 0, 0);
    fade.addColorStop(0, "rgba(" + r + "," + gg + "," + b + ",1)");
    fade.addColorStop(1, "rgba(" + r + "," + gg + "," + b + ",0)");
    cap = { ok, fill: "rgb(" + r + "," + gg + "," + b + ")", fade, srcH: Math.max(1, Math.round(SKY_MIRROR * src.height / GROUND)) };
    skyCaps.set(spr.canvas, cap);
    return cap;
  }

  function drawEraBack() {
    if (era === 5) return;
    const spr = SPR["bg" + era];
    if (!spr || !spr.canvas) return;
    const extra = 80;
    const ox = -((camX * 0.08) % extra);
    ctx.save();
    ctx.globalAlpha = ending ? 0.55 : 0.94;
    if (lastDrawCamY < 0) {
      const cap = skyCap(spr);
      if (cap.ok) {
        const top = lastDrawCamY - 24;
        ctx.fillStyle = cap.fill;
        ctx.fillRect(ox, top, VW + extra, -top - SKY_MIRROR + 1);
        ctx.save();
        ctx.scale(1, -1);
        ctx.drawImage(spr.canvas, 0, 0, spr.canvas.width, cap.srcH, ox, 0, VW + extra, SKY_MIRROR);
        ctx.restore();
        ctx.fillStyle = cap.fade;
        ctx.fillRect(ox, -SKY_MIRROR, VW + extra, SKY_MIRROR);
      }
    }
    ctx.drawImage(spr.canvas, ox, 0, VW + extra, GROUND);
    ctx.restore();
  }

  function drawKeep() {
    const p = camX * 0.18;
    if (!SPR["bg" + era]) {
      ctx.fillStyle = "#141820";
      ctx.beginPath();
      ctx.moveTo(0, 150);
      ctx.lineTo(VW, 158);
      ctx.lineTo(VW, GROUND);
      ctx.lineTo(0, GROUND);
      ctx.fill();
    }

    const pal = SPR.palisade;
    if (pal && !SPR["bg" + era]) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      const tw = 72;
      const start = -((camX * 0.45) % tw);
      for (let x = start; x < VW + tw; x += tw) {
        ctx.drawImage(pal.canvas, x, 132, tw, GROUND - 132);
      }
      ctx.restore();
    } else if (!SPR["bg" + era]) {
      ctx.fillStyle = "#1a1612";
      for (let i = 0; i < 18; i++) {
        const x = ((i * 36 - camX * 0.45) % (VW + 40));
        ctx.fillRect(x, 140, 10, GROUND - 140);
        ctx.fillRect(x - 2, 136, 14, 6);
      }
    }

    if (!SPR["bg" + era]) {
      const kx = 3900 - camX * 0.32;
      ctx.fillStyle = "#10141a";
      ctx.fillRect(kx, 78, 160, GROUND - 78);
      ctx.fillRect(kx + 40, 42, 36, 40);
      ctx.fillRect(kx + 100, 28, 28, 54);
      ctx.fillStyle = "#0a0c10";
      ctx.beginPath();
      ctx.moveTo(kx - 8, 80);
      ctx.lineTo(kx + 80, 48);
      ctx.lineTo(kx + 168, 80);
      ctx.fill();
      ctx.fillStyle = "#e6c35c";
      ctx.globalAlpha = 0.35;
      ctx.fillRect(kx + 22, 110, 10, 16);
      ctx.fillRect(kx + 70, 118, 10, 16);
      ctx.fillRect(kx + 118, 108, 10, 16);
      ctx.globalAlpha = 1;
    }

    if (lock && enemies.some((n) => n.type === "baron" && n.hp > 0)) {
      ctx.fillStyle = "rgba(8, 6, 10, 0.45)";
      ctx.fillRect(0, 0, VW, GROUND);
      const stone = SPR.keep;
      if (stone) {
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.drawImage(stone.canvas, 0, 40, VW, GROUND - 48);
        ctx.restore();
      }
      ctx.fillStyle = "#2a2018";
      ctx.fillRect(40, 36, VW - 80, 14);
      ctx.fillStyle = "#c9a227";
      for (let i = 0; i < 5; i++) {
        const cx = 70 + i * 86;
        ctx.beginPath();
        ctx.arc(cx, 58, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#6a5420";
        ctx.fillRect(cx - 1, 58, 2, 18);
        ctx.fillStyle = "#c9a227";
      }
    }

    const sx = GATE_X + 220 - camX;
    ctx.fillStyle = "#1a1410";
    ctx.fillRect(sx - 36, GROUND - 52, 72, 52);
    ctx.fillStyle = "#2a2218";
    ctx.beginPath();
    ctx.moveTo(sx - 42, GROUND - 50);
    ctx.lineTo(sx, GROUND - 74);
    ctx.lineTo(sx + 42, GROUND - 50);
    ctx.fill();
    ctx.fillStyle = "rgba(230,195,92,0.22)";
    ctx.fillRect(sx - 10, GROUND - 40, 20, 40);
  }

  function drawEmpire() {
    if (!SPR["bg" + era]) {
      ctx.fillStyle = "#c5cdd4";
      ctx.beginPath();
      ctx.moveTo(0, 168);
      ctx.lineTo(VW, 176);
      ctx.lineTo(VW, GROUND);
      ctx.lineTo(0, GROUND);
      ctx.fill();
    }

    if (!SPR["bg" + era]) {
      for (let i = 0; i < 10; i++) {
        const x = ((i * 92 - camX * 0.4) % (VW + 80)) - 20;
        ctx.fillStyle = "#3a4a3a";
        ctx.beginPath();
        ctx.moveTo(x, GROUND - 8);
        ctx.lineTo(x - 9, GROUND - 48 - (i % 3) * 10);
        ctx.lineTo(x, GROUND - 78 - (i % 4) * 8);
        ctx.lineTo(x + 9, GROUND - 48 - (i % 3) * 10);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#2a1810";
        ctx.fillRect(x - 1.5, GROUND - 12, 3, 12);
      }
    }

    for (let i = 0; i < 5; i++) {
      const x = ((i * 210 - camX * 0.22) % (VW + 60));
      const h = 40 + (i % 3) * 16 + Math.sin(time * 0.03 + i) * 6;
      ctx.fillStyle = "rgba(40,40,44,0.35)";
      ctx.beginPath();
      ctx.moveTo(x, GROUND - 90);
      ctx.bezierCurveTo(x - 10, GROUND - 90 - h * 0.4, x + 8, GROUND - 90 - h * 0.7, x - 4, GROUND - 90 - h);
      ctx.lineTo(x + 10, GROUND - 90 - h);
      ctx.bezierCurveTo(x + 16, GROUND - 90 - h * 0.5, x + 6, GROUND - 90 - h * 0.2, x + 12, GROUND - 90);
      ctx.fill();
    }

    const mx = 3600 - camX * 0.3;
    ctx.fillStyle = "#6a6460";
    ctx.fillRect(mx, GROUND - 70, 110, 70);
    ctx.fillStyle = "#4a4440";
    ctx.beginPath();
    ctx.moveTo(mx - 8, GROUND - 68);
    ctx.lineTo(mx + 40, GROUND - 98);
    ctx.lineTo(mx + 88, GROUND - 62);
    ctx.lineTo(mx + 118, GROUND - 70);
    ctx.fill();
    ctx.fillStyle = "#2a2420";
    ctx.fillRect(mx + 18, GROUND - 36, 16, 36);
    ctx.fillRect(mx + 70, GROUND - 28, 12, 16);

    if (lock && enemies.some((n) => n.type === "powder" && n.hp > 0)) {
      ctx.fillStyle = "rgba(90, 96, 104, 0.35)";
      ctx.fillRect(0, 40, VW, GROUND - 40);
      ctx.strokeStyle = "#8a9098";
      ctx.strokeRect(30, 48, VW - 60, GROUND - 56);
    }

    const park = CART_X - camX;
    ctx.fillStyle = "#5a5048";
    ctx.fillRect(park - 50, GROUND - 8, 100, 6);
    ctx.fillStyle = "rgba(230,195,92,0.2)";
    ctx.fillRect(park - 16, GROUND - 28, 32, 20);
  }

  function drawNightStreet() {
    if (!SPR["bg" + era]) {
      ctx.fillStyle = "#141820";
      ctx.fillRect(0, 130, VW, GROUND - 130);
    }
    if (!SPR["bg" + era]) {
      for (let i = 0; i < 8; i++) {
        const x = ((i * 140 - camX * 0.28) % (VW + 80)) - 20;
        ctx.fillStyle = i % 2 ? "#1c1814" : "#181410";
        ctx.fillRect(x, 70, 48, GROUND - 70);
        ctx.fillStyle = "rgba(255, 140, 60, 0.18)";
        ctx.fillRect(x + 12, 100, 8, 10);
        ctx.fillRect(x + 28, 118, 8, 10);
      }
    }
    for (const L of NEST_RUBBLE) {
      const x = L.x - camX;
      ctx.fillStyle = "#3a342c";
      ctx.fillRect(x, L.y, L.w, GROUND - L.y);
      ctx.fillStyle = "#2a241c";
      ctx.fillRect(x - 2, L.y - 5, L.w + 4, 6);
    }
    for (let i = 0; i < 6; i++) {
      const x = ((i * 190 - camX * 0.18) % (VW + 40));
      const flick = 14 + Math.sin(time * 0.2 + i) * 6;
      ctx.fillStyle = "rgba(255, 120, 40, 0.35)";
      ctx.fillRect(x, GROUND - 40 - flick, 8, flick);
      ctx.fillStyle = "rgba(255, 200, 80, 0.2)";
      ctx.beginPath();
      ctx.arc(x + 4, GROUND - 44 - flick * 0.3, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const L of searchlights) {
      const cx = L.x - camX;
      const tip = cx + Math.sin(L.a) * 70;
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = "#f3e2a0";
      ctx.beginPath();
      ctx.moveTo(cx, 8);
      ctx.lineTo(tip - L.w / 2, GROUND);
      ctx.lineTo(tip + L.w / 2, GROUND);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    const col = enemies.find((n) => n.type === "colonel" && n.hp > 0);
    if (col && SPR.staffcar) blit(SPR.staffcar, col.x - 56, GROUND, 1, 48, false, 0);
  }

  function drawJungle() {
    if (!SPR["bg" + era]) {
      ctx.fillStyle = "#16301c";
      ctx.fillRect(0, 90, VW, GROUND - 90);
      for (let i = 0; i < 8; i++) {
        const x = ((i * 92 - camX * 0.28) % (VW + 70)) - 20;
        ctx.fillStyle = i % 2 ? "#1a3a22" : "#142c1a";
        ctx.fillRect(x + 10, 70, 10, GROUND - 70);
        ctx.fillStyle = "#1e4a28";
        ctx.beginPath();
        ctx.ellipse(x + 15, 78, 28, 22, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawNamHazards() {
    if (era !== 6) return;
    for (const t of trees) {
      const x = t.x - camX;
      if (x < -40 || x > VW + 40) continue;
      ctx.fillStyle = "#3a2414";
      ctx.fillRect(x - 5, GROUND - 78, 10, 78);
      ctx.fillStyle = t.sprung ? "#2a5c32" : "#1e4a28";
      ctx.beginPath();
      ctx.ellipse(x, GROUND - 86, 22, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#163820";
      ctx.beginPath();
      ctx.ellipse(x - 10, GROUND - 74, 14, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      if (!t.sprung && time % 24 < 12) {
        ctx.fillStyle = "rgba(230,195,92,0.45)";
        ctx.fillRect(x - 2, GROUND - 96, 4, 4);
      }
    }
    for (const m of mines) {
      const x = m.x - camX;
      if (x < -16 || x > VW + 16) continue;
      if (m.dead) {
        if (m.boomT > 0) {
          const a = m.boomT / 20;
          ctx.globalAlpha = a;
          ctx.fillStyle = "#e6c35c";
          ctx.beginPath();
          ctx.arc(x, GROUND - 8, 10 + (20 - m.boomT), 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#d23a3a";
          ctx.beginPath();
          ctx.arc(x, GROUND - 8, 6 + (20 - m.boomT) * 0.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        continue;
      }
      const lit = (m.flash % 20) < 10;
      ctx.fillStyle = "#2a2a22";
      ctx.beginPath();
      ctx.ellipse(x, GROUND - 3, 8, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = lit ? "#e6c35c" : "#d23a3a";
      ctx.beginPath();
      ctx.arc(x, GROUND - 6, lit ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPresent() {
    if (!SPR["bg" + era]) {
      ctx.fillStyle = "#5a5e64";
      ctx.fillRect(0, 110, VW, GROUND - 110);
    }
    if (!SPR["bg" + era]) {
      for (let i = 0; i < 7; i++) {
        const x = ((i * 130 - camX * 0.3) % (VW + 90)) - 30;
        ctx.fillStyle = i % 2 ? "#6a6e74" : "#585c62";
        ctx.fillRect(x, 48, 70, GROUND - 48);
        ctx.fillStyle = "#3a3e44";
        ctx.fillRect(x + 10, 70, 12, 16);
        ctx.fillRect(x + 40, 90, 12, 16);
        ctx.fillRect(x + 22, GROUND - 36, 18, 36);
      }
    }
    if (!SPR["bg" + era]) {
      for (let i = 0; i < 8; i++) {
        const x = ((i * 88 - camX * 0.42) % (VW + 60)) - 16;
        ctx.fillStyle = "#2a3228";
        ctx.beginPath();
        ctx.moveTo(x, GROUND - 6);
        ctx.lineTo(x - 6, GROUND - 40);
        ctx.lineTo(x, GROUND - 62);
        ctx.lineTo(x + 6, GROUND - 40);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.fillStyle = "#6a5420";
    for (let i = 0; i < 4; i++) {
      const x = ((i * 210 - camX * 0.5) % (VW + 40));
      ctx.globalAlpha = 0.35;
      ctx.fillRect(x, 80, 18, 4);
      ctx.fillRect(x + 4, 78, 3, 10);
      ctx.globalAlpha = 1;
    }
    const gx = TANK_X - camX;
    ctx.fillStyle = "#4a4e52";
    ctx.fillRect(gx - 70, GROUND - 64, 140, 64);
    ctx.fillStyle = "#3a3e42";
    ctx.fillRect(gx - 74, GROUND - 70, 60, 12);
    ctx.fillRect(gx + 10, GROUND - 58, 70, 10);
    for (const w of wrecks) {
      if (!w.alive || !SPR.wreck) continue;
      blit(SPR.wreck, w.x, GROUND, 1, 36, false, 0);
    }
  }

  function drawFern() {
    const p = camX * 0.22;
    ctx.fillStyle = "#14301c";
    ctx.beginPath();
    ctx.moveTo(0, 150);
    for (let x = 0; x <= VW; x += 16) {
      const wx = x + p;
      ctx.lineTo(x, 132 + Math.sin(wx * 0.02) * 14 + Math.sin(wx * 0.05) * 6);
    }
    ctx.lineTo(VW, GROUND);
    ctx.lineTo(0, GROUND);
    ctx.fill();
    ctx.fillStyle = "#1e4a28";
    for (let i = 0; i < 9; i++) {
      const x = ((i * 78 - camX * 0.35) % (VW + 60)) - 20;
      ctx.beginPath();
      ctx.moveTo(x, GROUND - 8);
      ctx.lineTo(x - 16, GROUND - 48);
      ctx.lineTo(x, GROUND - 70);
      ctx.lineTo(x + 16, GROUND - 48);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#2f6a34";
      ctx.fillRect(x - 1, GROUND - 28, 3, 22);
      ctx.fillStyle = "#1e4a28";
    }
    if (!perfLow) {
      ctx.fillStyle = "rgba(180, 220, 120, 0.12)";
      for (let y = 40; y < 120; y += 6) ctx.fillRect(0, y + Math.sin(time * 0.03 + y) * 2, VW, 2);
    }
  }

  function drawTimeRift() {
    const x = ROH.RIFT_X - camX;
    if (x < -30 || x > VW + 30) return;
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = "#e6c35c";
    ctx.shadowColor = "#e6c35c";
    ctx.shadowBlur = perfLow ? 0 : 12;
    ctx.lineWidth = 2;
    ctx.beginPath();
    let y = 8;
    ctx.moveTo(x, y);
    for (let i = 0; i < 14; i++) {
      y += 16;
      ctx.lineTo(x + Math.sin(time * 0.08 + i) * 6, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawDunes() {
    const p = camX * 0.25;
    if (era === 5 || !SPR["bg" + era]) {
      ctx.fillStyle = "#b86a32";
      ctx.beginPath();
      ctx.moveTo(0, 168);
      for (let x = 0; x <= VW; x += 16) {
        const wx = x + p;
        const y = 150 + Math.sin(wx * 0.01) * 10 + Math.sin(wx * 0.023) * 6;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(VW, GROUND);
      ctx.lineTo(0, GROUND);
      ctx.fill();

      const p2 = camX * 0.4;
      ctx.fillStyle = "#c97a3a";
      ctx.beginPath();
      ctx.moveTo(0, 190);
      for (let x = 0; x <= VW; x += 12) {
        const wx = x + p2;
        const y = 176 + Math.sin(wx * 0.014) * 8;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(VW, GROUND);
      ctx.lineTo(0, GROUND);
      ctx.fill();
    }

    const p3 = camX * 0.38;
    ctx.fillStyle = "#2a1810";
    const armyN = perfLow ? 28 : 70;
    for (let i = 0; i < armyN; i++) {
      const x = ((i * 47 - p3) % (VW + 80)) - 20;
      const y = 168 + (i % 5) * 2 + Math.sin(time * 0.02 + i) * 0.7;
      const h = 3 + (i % 4);
      ctx.fillRect(x, y - h, 1.6, h);
      if (i % 9 === 0) {
        ctx.fillStyle = "#6b1c16";
        ctx.fillRect(x - 1, y - h - 5, 5, 4);
        ctx.fillStyle = "#2a1810";
      }
    }

    if (!perfLow) {
      ctx.fillStyle = "rgba(232, 170, 90, 0.18)";
      for (let y = 148; y < 176; y += 2) {
        const ox = Math.sin(time * 0.05 + y * 0.4) * 1.8;
        ctx.fillRect(ox, y, VW, 1);
      }
    }
  }

  function drawCypress(wx, baseY, h) {
    const x = wx - camX * 0.45;
    ctx.fillStyle = "#1c2418";
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.lineTo(x - 7, baseY - h * 0.35);
    ctx.lineTo(x - 4, baseY - h * 0.7);
    ctx.lineTo(x, baseY - h);
    ctx.lineTo(x + 4, baseY - h * 0.7);
    ctx.lineTo(x + 7, baseY - h * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#2a1810";
    ctx.fillRect(x - 1.5, baseY - 6, 3, 8);
  }

  function drawRome() {
    const p = camX * 0.22;
    if (!SPR["bg" + era]) {
      ctx.fillStyle = "#6a5a4a";
      ctx.beginPath();
      ctx.moveTo(0, 170);
      for (let x = 0; x <= VW; x += 18) {
        const wx = x + p;
        ctx.lineTo(x, 148 + Math.sin(wx * 0.012) * 10);
      }
      ctx.lineTo(VW, GROUND);
      ctx.lineTo(0, GROUND);
      ctx.fill();
    }

    if (!SPR["bg" + era]) {
      for (let i = 0; i < 9; i++) {
        const wx = i * 220 + 40;
        drawCypress(((wx - camX * 0.45) % (VW + 160)) - 40, 176, 38 + (i % 3) * 8);
      }
    }

    if (horse && horse.alive && !horse.mounted && horse.shrineX) {
      const sx = horse.shrineX - camX;
      const pulse = 0.4 + Math.sin(time * 0.16) * 0.25;
      ctx.save();
      const grd = ctx.createRadialGradient(sx, GROUND - 28, 4, sx, GROUND - 20, 36);
      grd.addColorStop(0, "rgba(255,236,160," + pulse + ")");
      grd.addColorStop(1, "rgba(230,195,92,0)");
      ctx.fillStyle = grd;
      ctx.fillRect(sx - 40, GROUND - 70, 80, 70);
      ctx.fillStyle = "#e6c35c";
      ctx.fillRect(sx - 8, GROUND - 18, 16, 18);
      ctx.fillRect(sx - 12, GROUND - 22, 24, 4);
      ctx.restore();
    }

    if (villaX) {
      const vx = villaX - camX;
      ctx.fillStyle = "#3a2a22";
      ctx.fillRect(vx, GROUND - 58, 86, 58);
      ctx.fillStyle = "#5a3020";
      ctx.beginPath();
      ctx.moveTo(vx - 8, GROUND - 56);
      ctx.lineTo(vx + 43, GROUND - 86);
      ctx.lineTo(vx + 94, GROUND - 56);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 120, 40, 0.55)";
      const flick = 10 + Math.sin(time * 0.3) * 6;
      ctx.fillRect(vx + 18, GROUND - 40 - flick * 0.2, 12, flick);
      ctx.fillRect(vx + 48, GROUND - 36 - flick * 0.15, 10, flick * 0.8);
      ctx.fillStyle = "rgba(255, 200, 80, 0.35)";
      ctx.beginPath();
      ctx.arc(vx + 40, GROUND - 70, 22 + Math.sin(time * 0.2) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawAqueduct() {
    const x0 = AQUA.x - camX;
    const top = AQUA.y;
    const brick = SPR.brick;
    ctx.save();
    for (const s of AQUA_STEPS) {
      const sx = s.x - camX;
      ctx.fillStyle = "#4a4440";
      ctx.fillRect(sx, s.y, s.w, GROUND - s.y);
      if (brick) {
        ctx.globalAlpha = 0.5;
        ctx.drawImage(brick.canvas, sx, s.y, s.w, GROUND - s.y);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = "#6a645c";
      ctx.fillRect(sx - 2, s.y - 6, s.w + 4, 7);
    }
    ctx.fillStyle = "#4a4440";
    ctx.fillRect(x0, top, AQUA.w, GROUND - top);
    if (brick) {
      ctx.globalAlpha = 0.55;
      ctx.imageSmoothingEnabled = true;
      for (let x = x0; x < x0 + AQUA.w; x += 64) {
        ctx.drawImage(brick.canvas, x, top, 64, GROUND - top);
      }
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = "#2a2624";
    for (let i = 0; i < 7; i++) {
      const ax = x0 + 40 + i * 92;
      ctx.beginPath();
      ctx.moveTo(ax, GROUND);
      ctx.quadraticCurveTo(ax + 28, top + 18, ax + 56, GROUND);
      ctx.lineTo(ax + 48, GROUND);
      ctx.quadraticCurveTo(ax + 28, top + 28, ax + 8, GROUND);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = "#6a645c";
    ctx.fillRect(x0 - 4, top - 8, AQUA.w + 8, 10);
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(x0, top - 8, AQUA.w, 3);
    ctx.restore();
  }

  function drawWarp() {
    draw();
    const p = Math.min(1, warpT / 120);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.25 + Math.sin(warpT * 0.4) * 0.12;
    ctx.fillStyle = warpT % 16 < 8 ? "#e6c35c" : "#7ad0e6";
    ctx.fillRect(0, 0, VW, VH);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, VW, VH);
    for (let i = 0; i < 18; i++) {
      const y = ((i * 31 + warpT * 7) % (VH + 20)) - 10;
      ctx.fillStyle = i % 2 ? "#e6c35c" : "#f3e2a0";
      ctx.globalAlpha = 0.35;
      ctx.fillRect(0, y, VW, 2);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#f3e2a0";
    ctx.font = "13px Cinzel, serif";
    ctx.textAlign = "center";
    ctx.fillText(ERA_LABEL[warpTo] || "ERA II  ·  ROME", VW / 2, VH / 2);
    ctx.fillStyle = "#8a7340";
    ctx.font = "8px Cinzel, serif";
    ctx.fillText("THE PALETTE TEARS", VW / 2, VH / 2 + 16);
    ctx.restore();
    if (p > 0.82) {
      ctx.fillStyle = "rgba(230,195,92," + ((p - 0.82) / 0.18) + ")";
      ctx.fillRect(0, 0, VW, VH);
    }
  }

  function drawSlopes() {
    if (!slopes.length) return;
    const lip = era === 4 ? "#f7fbff" : era === 7 ? "#d0cec8" : era === 6 ? "#8ed082" : era === 5 && jurassic ? "#8ed082" : era === 5 ? "#f6d48a" : era === 3 ? "#8a6840" : era === 2 ? "#c4b49a" : "#f6d090";
    const fill = era === 4 ? "#d5e0ea" : era === 7 ? "#7a7874" : era === 6 ? "#2a5c32" : era === 5 && jurassic ? "#2a5c32" : era === 5 ? "#d09848" : era === 3 ? "#3a3020" : era === 2 ? "#6e6658" : "#d09848";
    const shade = era === 4 ? "#8ea0b0" : era === 7 ? "#3a3836" : era === 6 ? "#0c2412" : era === 5 && jurassic ? "#0c2412" : era === 5 ? "#7a4818" : era === 3 ? "#120e0a" : era === 2 ? "#2a2622" : "#7a4818";
    for (const s of slopes) {
      const x0 = s.x - camX;
      const x1 = s.x + s.w - camX;
      if (x1 < -24 || x0 > VW + 24) continue;
      const top = GROUND - s.rise;
      ctx.beginPath();
      ctx.moveTo(x0, GROUND + 2);
      const steps = 20;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const y = GROUND - s.rise * Math.sin(t * Math.PI);
        ctx.lineTo(s.x + s.w * t - camX, y);
      }
      ctx.lineTo(x1, GROUND + 2);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, top, 0, GROUND + 4);
      g.addColorStop(0, fill);
      g.addColorStop(0.55, fill);
      g.addColorStop(1, shade);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const y = GROUND - s.rise * Math.sin(t * Math.PI);
        const x = s.x + s.w * t - camX;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = lip;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function drawGround() {
    if (era === 7) {
      ctx.fillStyle = "#6a6864";
      ctx.fillRect(0, GROUND - 4, VW, VH - (GROUND - 4));
      const tile = SPR.concrete || SPR.cobble;
      if (tile) {
        ctx.save();
        ctx.globalAlpha = 0.82;
        const tw = 128;
        const start = -((camX) % tw);
        for (let x = start; x < VW + tw; x += tw) {
          ctx.drawImage(tile.canvas, x, GROUND - 2, tw, VH - GROUND + 4);
        }
        ctx.restore();
      }
      return;
    }
    if (era === 6) {
      ctx.fillStyle = "#1c3a22";
      ctx.fillRect(0, GROUND - 4, VW, VH - (GROUND - 4));
      const tile = SPR.mud || SPR.ground;
      if (tile) {
        ctx.save();
        ctx.globalAlpha = 0.78;
        const tw = 128;
        const start = -((camX) % tw);
        for (let x = start; x < VW + tw; x += tw) {
          ctx.drawImage(tile.canvas, x, GROUND - 2, tw, VH - GROUND + 4);
        }
        ctx.restore();
      }
      return;
    }
    if (era === 5) {
      ctx.fillStyle = jurassic ? "#1c3a22" : "#c48a3c";
      ctx.fillRect(0, GROUND - 4, VW, VH - (GROUND - 4));
      ctx.fillStyle = jurassic ? "#14301c" : "#a86c28";
      ctx.fillRect(0, GROUND + 12, VW, VH - GROUND - 12);
      const tile = jurassic ? (SPR.mud || SPR.ground) : (SPR.ground || SPR.cobble);
      if (tile) {
        ctx.save();
        ctx.globalAlpha = 0.8;
        const tw = 128;
        const start = -((camX) % tw);
        for (let x = start; x < VW + tw; x += tw) {
          ctx.drawImage(tile.canvas, x, GROUND - 2, tw, VH - GROUND + 4);
        }
        ctx.restore();
      }
      ctx.fillStyle = jurassic ? "rgba(0,0,0,0.35)" : "rgba(0,0,0,0.18)";
      ctx.fillRect(0, GROUND - 4, VW, 3);
      return;
    }
    if (era === 4) {
      ctx.fillStyle = "#d8e0e8";
      ctx.fillRect(0, GROUND - 4, VW, VH - (GROUND - 4));
      ctx.fillStyle = "#b8c4d0";
      ctx.fillRect(0, GROUND + 16, VW, VH - GROUND - 16);
      const tile = SPR.snow || SPR.ground;
      if (tile) {
        ctx.save();
        ctx.globalAlpha = 0.85;
        const tw = 128;
        const start = -((camX) % tw);
        for (let x = start; x < VW + tw; x += tw) {
          ctx.drawImage(tile.canvas, x, GROUND - 2, tw, VH - GROUND + 4);
        }
        ctx.restore();
      }
      ctx.fillStyle = "rgba(255,255,255,0.25)";
      ctx.fillRect(0, GROUND - 4, VW, 3);
      return;
    }
    if (era === 3) {
      ctx.fillStyle = "#2a2418";
      ctx.fillRect(0, GROUND - 4, VW, VH - (GROUND - 4));
      ctx.fillStyle = "#1a1610";
      ctx.fillRect(0, GROUND + 16, VW, VH - GROUND - 16);
      const tile = SPR.mud || SPR.ground;
      if (tile) {
        ctx.save();
        ctx.globalAlpha = 0.78;
        ctx.imageSmoothingEnabled = true;
        const tw = 128;
        const start = -((camX) % tw);
        for (let x = start; x < VW + tw; x += tw) {
          ctx.drawImage(tile.canvas, x, GROUND - 2, tw, VH - GROUND + 4);
        }
        ctx.restore();
      }
      ctx.fillStyle = "rgba(0,0,0,0.4)";
      ctx.fillRect(0, GROUND - 4, VW, 3);
      return;
    }
    if (era === 2) {
      ctx.fillStyle = "#5a5348";
      ctx.fillRect(0, GROUND - 4, VW, VH - (GROUND - 4));
      ctx.fillStyle = "#3e3a34";
      ctx.fillRect(0, GROUND + 14, VW, VH - GROUND - 14);
      const tile = SPR.road || SPR.ground;
      if (tile) {
        ctx.save();
        ctx.globalAlpha = 0.72;
        ctx.imageSmoothingEnabled = true;
        const tw = 128;
        const start = -((camX) % tw);
        for (let x = start; x < VW + tw; x += tw) {
          ctx.drawImage(tile.canvas, x, GROUND - 2, tw, VH - GROUND + 4);
        }
        ctx.restore();
      }
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.fillRect(0, GROUND - 4, VW, 3);
      return;
    }
    ctx.fillStyle = "#c48a3c";
    ctx.fillRect(0, GROUND - 4, VW, VH - (GROUND - 4));
    ctx.fillStyle = "#a86c28";
    ctx.fillRect(0, GROUND + 10, VW, VH - GROUND - 10);
    ctx.fillStyle = "#8a541c";
    ctx.fillRect(0, GROUND + 28, VW, 4);

    if (SPR.ground) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.imageSmoothingEnabled = true;
      const tw = 128;
      const start = -((camX) % tw);
      for (let x = start; x < VW + tw; x += tw) {
        ctx.drawImage(SPR.ground.canvas, x, GROUND - 2, tw, VH - GROUND + 4);
      }
      ctx.restore();
    }

    ctx.fillStyle = "#d8a050";
    for (let i = 0; i < 28; i++) {
      const wx = i * 73;
      const x = ((wx - camX) % (VW + 40) + (VW + 40)) % (VW + 40) - 10;
      ctx.fillRect(x, GROUND + 4 + (i % 3) * 6, 2 + (i % 2), 1);
    }
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(0, GROUND - 4, VW, 3);
  }

  function kaelSprite() {
    const p = kaelPrefix();
    let anim = player.anim;
    // Blade stance: the era IV–VII attack/heavy sheets are gun-firing poses.
    // Keep the era costume and let the procedural blade carry the swing.
    if (bladeStance() && (anim === "attack" || anim === "heavy")) {
      anim = (player.onGround && Math.abs(player.vx || 0) > 0.35) ? "run" : "idle";
    }
    switch (anim) {
      case "run": {
        const g = gaitFrom(player.gait || player.runT || 0);
        if (g.swing < -0.2 && g.plant > 0.45) return SPR[p + "idle"] || SPR["kael-idle"];
        return SPR[p + "run"] || SPR["kael-run"];
      }
      case "jump": return SPR[p + "jump"] || SPR["kael-jump"];
      case "attack": return SPR[p + "attack"] || SPR["kael-attack"];
      case "heavy": return SPR[p + "heavy"] || SPR["kael-heavy"];
      case "block": return SPR[p + "block"] || SPR["kael-block"];
      case "hurt": return SPR[p + "hurt"] || SPR["kael-hurt"];
      case "death": return SPR[p + "death"] || SPR["kael-death"];
      default: return SPR[p + "idle"] || SPR["kael-idle"];
    }
  }

  function drawHeart(x, y, on) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = on ? "#d23a3a" : "#3a2424";
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.bezierCurveTo(-8, -4, -8, 8, 0, 12);
    ctx.bezierCurveTo(8, 8, 8, -4, 0, 4);
    ctx.fill();
    if (on) {
      ctx.fillStyle = "#f2a0a0";
      ctx.fillRect(-2, 1, 2, 2);
    }
    ctx.restore();
  }

  // GT-19: status text is at least 10px virtual, with a dark outline so it reads on bright skies
  function hudFont(px) {
    ctx.font = Math.max(10, px | 0) + "px Cinzel, serif";
  }
  function hudText(text, x, y, color) {
    ctx.save();
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(8, 6, 4, 0.92)";
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color || "#e6c35c";
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function drawHUD() {
    for (let i = 0; i < player.lives; i++) drawHeart(16 + i * 18, 12, true);
    ctx.textAlign = "left";
    hudFont(10);
    hudText("LV " + progress.level, 16 + player.lives * 18 + 6, 16, "#e6c35c");
    ctx.fillStyle = "#1a120c";
    ctx.fillRect(8, 24, 104, 8);
    ctx.fillStyle = "#5a2018";
    ctx.fillRect(9, 25, 102, 6);
    const hpMax = Math.max(1, progress.maxHealth);
    ctx.fillStyle = player.hp > hpMax * 0.3 ? "#d23a3a" : "#e6c35c";
    ctx.fillRect(9, 25, 102 * (player.hp / hpMax), 6);
    ctx.strokeStyle = "#e6c35c";
    ctx.lineWidth = 1;
    ctx.strokeRect(8.5, 24.5, 103, 7);
    const xpFill = progress.level >= ROH.MAX_LEVEL ? 1 : progress.currentXP / Math.max(1, progress.xpToNextLevel);
    ctx.fillStyle = "#1a120c";
    ctx.fillRect(8, 33, 104, 5);
    ctx.fillStyle = "#3a3420";
    ctx.fillRect(9, 34, 102, 3);
    ctx.fillStyle = "#e6c35c";
    ctx.fillRect(9, 34, 102 * Math.max(0, Math.min(1, xpFill)), 3);
    ctx.strokeStyle = "#c9a227";
    ctx.strokeRect(8.5, 33.5, 103, 4);
    ctx.textAlign = "left";
    hudFont(10);
    hudText(progress.level >= ROH.MAX_LEVEL ? "XP MAX" : progress.currentXP + "/" + progress.xpToNextLevel, 116, 37, "#c9a227");
    const pots = inventory.getQuantity("health_potion_small") + inventory.getQuantity("health_potion_large");
    if (pots > 0) hudText("Q " + pots, 168, 37, "#c9a227");
    if (rpgDebugOn && (time % 10 === 0)) refreshRpgDebug();

    ctx.textAlign = "center";
    hudFont(11);
    hudText(String(score), VW / 2, 14, "#e6c35c");
    const touchHud = playTouchOn;
    ctx.textAlign = "right";
    hudFont(10);
    hudText(era === 7 ? "ERA VII  TODAY" : era === 6 ? "ERA VI  1969" : era === 5 ? (jurassic ? "ERA V  JURASSIC" : "ERA V  1942") : era === 4 ? "ERA IV  NAPOLEON" : era === 3 ? "ERA III  KNIGHTS" : era === 2 ? "ERA II  ROME" : "ERA I  ALEXANDER", VW - 10, touchHud ? 44 : 16, "#e6c35c");

    {
      let ry = touchHud ? 56 : 28;
      ctx.textAlign = "right";
      hudFont(10);
      ctx.fillStyle = "#ffe27a";
      ctx.beginPath();
      ctx.arc(VW - 14, ry - 3, 3, 0, Math.PI * 2);
      ctx.fill();
      hudText(String(credits | 0), VW - 20, ry, "#ffe27a");
      const aw = armedWeapon();
      if (aw) {
        ry += 12;
        const left = ownedAmmo[aw.id] | 0;
        hudText(aw.name + "  " + left, VW - 10, ry, left <= Math.max(3, aw.ammo * 0.15) && time % 20 < 10 ? "#d23a3a" : "#f3e2a0");
      }
      if (rental) {
        ry += 12;
        const secs = Math.max(0, Math.ceil(rental.t / 60));
        hudText(rental.name + "  0:" + String(secs).padStart(2, "0"), VW - 10, ry, secs <= 5 && time % 20 < 10 ? "#d23a3a" : "#ffe27a");
        ctx.fillStyle = "#1a120c";
        ctx.fillRect(VW - 70, ry + 3, 60, 3);
        ctx.fillStyle = "#ffe27a";
        ctx.fillRect(VW - 70, ry + 3, 60 * Math.max(0, rental.t / rental.max), 3);
      }
    }
    ctx.textAlign = "left";
    ctx.fillStyle = player.heavyCd > 0 ? "#5a4a28" : "#e6c35c";
    const vickers = era === 5 && isMounted();
    const hueyGun = era === 6 && isMounted();
    const drawn = bladeStance() ? bladeArmed() : "";
    const ready = drawn && ROH.BLADES[drawn] ? ROH.BLADES[drawn].name + " READY" : vickers ? "VICKERS READY" : hueyGun ? "MINIGUN READY" : era === 7 ? "SHOTGUN READY" : era === 6 ? "M16 READY" : era === 5 ? "RIFLE READY" : era === 4 ? "PISTOL READY" : era === 3 ? "CLEAVE READY" : era === 2 ? "BASH READY" : "SPEAR READY";
    const wait = drawn && ROH.BLADES[drawn] ? ROH.BLADES[drawn].name : vickers ? "VICKERS" : hueyGun ? "ROCKETS" : era === 7 ? "SHOTGUN" : era === 6 ? "LAW" : era === 5 ? "RIFLE" : era === 4 ? "PISTOL" : era === 3 ? "CLEAVE" : era === 2 ? "BASH" : "SPEAR";
    const showSteed = !!horse;
    if (showSteed) {
      const filled = (horse.hp || 0) / Math.max(1, horse.maxHp);
      const mountedNow = isMounted() || isMounting();
      const callReady = !mountedNow && filled >= 1;
      ctx.fillStyle = callReady ? "#ffe27a" : "#8a7340";
      hudFont(10);
      hudText(mountedNow
        ? (horse.rental && rental ? rental.name : mountKind() === 5 ? "VICKERS" : mountName(mountKind()))
        : (callReady ? "MOUNT READY" : "MOUNT"), 116, 49, callReady ? "#ffe27a" : "#8a7340");
      ctx.fillStyle = "#1a120c";
      ctx.fillRect(8, 43, 104, 7);
      ctx.fillStyle = "#3a3428";
      ctx.fillRect(9, 44, 102, 5);
      ctx.fillStyle = mountedNow ? "#d8c48a" : (callReady ? "#ffe27a" : "#c9a227");
      ctx.fillRect(9, 44, 102 * Math.max(0, Math.min(1, filled)), 5);
      ctx.strokeStyle = "#e6c35c";
      ctx.lineWidth = 1;
      ctx.strokeRect(8.5, 43.5, 103, 6);
      ctx.fillStyle = player.heavyCd > 0 ? "#5a4a28" : "#e6c35c";
      hudFont(10);
      hudText(weaponReady() ? armedWeapon().name + " ON HEAVY" : (player.heavyCd > 0 ? wait : ready), 8, 62, player.heavyCd > 0 ? "#5a4a28" : "#e6c35c");
    } else {
      hudFont(10);
      hudText(weaponReady() ? armedWeapon().name + " ON HEAVY" : (player.heavyCd > 0 ? wait : ready), 8, 48, player.heavyCd > 0 ? "#5a4a28" : "#e6c35c");
    }

    const boss = enemies.find((e) => (e.type === "boss" || e.type === "centurion" || e.type === "baron" || e.type === "powder" || e.type === "colonel" || e.type === "rex" || e.type === "cadre" || e.type === "fracture") && (e.hp > 0 || e.deadT > 0));
    if (boss && boss.hp > 0) {
      // GT-19: bar + name sit under the score (was y20, overlapping the 9px score at y16)
      const by = 28;
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(VW / 2 - 80, by, 160, 12);
      ctx.fillStyle = "#c9a227";
      ctx.fillRect(VW / 2 - 78, by + 2, 156 * (boss.hp / boss.maxHp), 8);
      ctx.strokeStyle = "#e6c35c";
      ctx.strokeRect(VW / 2 - 80.5, by - 0.5, 161, 13);
      ctx.textAlign = "center";
      hudFont(10);
      const name = boss.type === "fracture" ? "THE FRACTURE" : boss.type === "cadre" ? "THE CADRE" : boss.type === "rex" ? "THE KING" : boss.type === "colonel" ? "RADIO COLONEL" : boss.type === "powder" ? "POWDER GENERAL" : boss.type === "baron" ? "CLOCKWORK BARON" : boss.type === "centurion" ? "CENTURION OF HOURS" : "MARBLE HETAIROI";
      hudText(name + "  ·  PH " + boss.phase, VW / 2, by + 24, "#f3e2a0");
    }

    const ele = enemies.find((e) => e.type === "elephant" && e.hp > 0);
    if (ele && ele.x > camX - 40 && ele.x < camX + VW + 40) {
      ctx.textAlign = "center";
      hudFont(10);
      hudText("STRIKE THE GOLDEN LEGS   " + ele.hits + " / 3", VW / 2, VH - 12, "#f3e2a0");
    }

    if (horse && !isMounted() && !isMounting() && !isWrecking() && (horse.hp || 0) >= horse.maxHp) {
      const touchOn = playTouchOn;
      const keysVisible = keysOn && !isTouchHud();
      // GT-19 leftover: the key bar already lists SPACE MOUNT. Drawing the same
      // hint at VH-12 sat on top of that bar (e5-stance-l1).
      if (!keysVisible) {
        ctx.textAlign = "center";
        hudFont(10);
        hudText(touchOn ? "MOUNT READY" : "SPACE  ·  CALL MOUNT", VW / 2, VH - 28, "#f3e2a0");
      }
      if (mode === "play") showTip("mount", touchOn ? "TAP MOUNT TO RIDE  \u00b7  ITS HULL HAS ITS OWN HP" : "SPACE TO RIDE  \u00b7  ITS HULL HAS ITS OWN HP");
    }
    const gateHint = enemies.find((e) => e.type === "gate" && e.hp > 0);
    if (gateHint && Math.abs(player.x - gateHint.x) < 90) {
      ctx.textAlign = "center";
      hudFont(10);
      hudText("SMASH THE GATEHOUSE", VW / 2, VH - 12, "#f3e2a0");
    }

    if (tip.t > 0) {
      if (mode === "play") tip.t--;
      const ta = tip.t > 30 ? 1 : tip.t / 30;
      ctx.save();
      ctx.globalAlpha = ta;
      hudFont(10);
      ctx.textAlign = "center";
      const tw = Math.min(VW - 16, ctx.measureText(tip.text).width + 20);
      ctx.fillStyle = "rgba(10, 8, 4, 0.78)";
      ctx.fillRect(VW / 2 - tw / 2, VH - 46, tw, 18);
      ctx.strokeStyle = "#e6c35c";
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(VW / 2 - tw / 2) + 0.5, VH - 45.5, Math.round(tw) - 1, 17);
      hudText(tip.text, VW / 2, VH - 33, "#ffe27a");
      ctx.restore();
    }
    if (mode === "play" && firearmEra() && tip.t <= 0 && !tipsSeen.duck && introT >= 240) {
      showTip("duck", touchWords() ? "GUN ERA  \u00b7  HOLD \u25bc TO DUCK AND FIRE LOW" : "GUN ERA  \u00b7  HOLD S / DOWN TO DUCK AND FIRE LOW");
    }

    if (banner.t > 0) {
      const a = banner.t > 20 ? 1 : banner.t / 20;
      const levelUp = banner.kind === "level";
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = levelUp ? "rgba(20, 12, 4, 0.62)" : "rgba(0,0,0,0.4)";
      ctx.fillRect(VW / 2 - 120, levelUp ? 44 : 48, 240, levelUp ? 28 : 22);
      ctx.fillStyle = levelUp ? "#ffe27a" : "#f3e2a0";
      ctx.font = levelUp ? "12px Cinzel, serif" : "11px Cinzel, serif";
      ctx.textAlign = "center";
      ctx.fillText(banner.text, VW / 2, levelUp ? 63 : 63);
      ctx.restore();
    }
    if (tally && tally.t < TALLY.show) drawTally();
  }

  // v9 era tally: a small panel, rows count in, then it fades. Packed to the rows (no empty slot).
  // On a tall / portrait window the 16:9 stage is letterboxed, so the panel sits under the HUD instead of over Kael and the door.
  let lastTallyBox = null;
  function tallyIsTallView() { return typeof innerHeight === "number" && innerHeight > innerWidth; }
  function skipTally() {
    if (!tally || tally.t >= TALLY.show) return false;
    tally.t = Math.max(TALLY.show, TALLY.doorWait);
    return true;
  }
  function tallyLayout(T) {
    if (!T) return null;
    const rows = 3 + (T.mult !== 1 ? 1 : 0);
    const h = 22 + rows * 13 + 18;
    const tall = tallyIsTallView();
    return { x: Math.round(VW / 2 - 236 / 2), y: tall ? 40 : 76, w: 236, h, tall };
  }
  function drawTally() {
    const T = tally;
    const a = T.t < 12 ? T.t / 12 : T.t > TALLY.show - 30 ? (TALLY.show - T.t) / 30 : 1;
    const mm = Math.floor(T.secs / 60);
    const ss = String(Math.floor(T.secs % 60)).padStart(2, "0");
    const rows = [
      ["CLEARED  " + T.killed + " / " + T.of, "+" + T.clear],
      ["TIME  " + mm + ":" + ss, "+" + T.timeB],
      [T.hit ? "HIT TAKEN" : "NO HITS", "+" + T.noHit],
    ];
    if (T.mult !== 1) rows.push([String(difficulty).toUpperCase(), "\u00d7" + T.mult]);
    const box = tallyLayout(T);
    const { x, y, w, h } = box;
    lastTallyBox = box;
    ctx.save();
    ctx.globalAlpha = Math.max(0, a);
    ctx.fillStyle = "rgba(12, 8, 4, 0.78)";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(230, 195, 92, 0.8)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.textAlign = "center";
    hudFont(11);
    hudText("ERA TALLY", VW / 2, y + 15, "#ffe27a");
    hudFont(10);
    const shownRows = Math.min(rows.length, Math.floor(T.t / 14));
    for (let i = 0; i < shownRows; i++) {
      const ry = y + 31 + i * 14;
      ctx.textAlign = "left";
      hudText(rows[i][0], x + 12, ry, "#f3e2a0");
      ctx.textAlign = "right";
      hudText(rows[i][1], x + w - 12, ry, "#ffe27a");
    }
    if (T.t >= rows.length * 14 + 8) {
      ctx.textAlign = "left";
      hudText(T.purge ? "PURGE \u2605" : "TOTAL", x + 12, y + h - 10, T.purge ? "#ffe27a" : "#f3e2a0");
      ctx.textAlign = "right";
      hudText("+" + T.total, x + w - 12, y + h - 10, "#ffe27a");
    }
    ctx.restore();
  }

  function draw() {
    lastDrawCamX = Math.round(camX);
    lastDrawCamY = Math.round(camY);
    const physCamX = camX;
    camX = lastDrawCamX;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.translate(FEEL.shakeX, FEEL.shakeY - lastDrawCamY);

    drawSky();
    if (era === 7) drawPresent();
    else if (era === 6) drawJungle();
    else if (era === 5) {
      if (jurassic) drawFern();
      else drawDunes();
      drawTimeRift();
    }
    else if (era === 4) drawEmpire();
    else if (era === 3) drawKeep();
    else if (era === 2) drawRome();
    else drawDunes();
    drawGround();
    drawSlopes();
    drawPits();
    drawHoleSign();
    if (era === 2) drawAqueduct();
    drawLedges();
    drawCovers();
    drawNamHazards();

    for (const st of stains) {
      ctx.globalAlpha = Math.min(1, Math.max(0, st.a * Math.min(1, st.life / 400)));
      ctx.fillStyle = "#6a1010";
      ctx.beginPath();
      ctx.ellipse(st.x - camX, st.y, st.w * 0.5, st.h, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    for (const f of flags) {
      const bob = Math.sin(time * 0.08) * 1.2;
      const gx = f.x - camX;
      const pulse = 0.35 + Math.sin(time * 0.14) * 0.2;
      ctx.save();
      ctx.globalAlpha = f.on ? 0.85 : 0.42;
      const grd = ctx.createRadialGradient(gx, f.y - 42 + bob, 3, gx, f.y - 36, f.on ? 38 : 28);
      grd.addColorStop(0, "rgba(255, 236, 160," + (0.55 + pulse) + ")");
      grd.addColorStop(0.45, "rgba(230, 195, 92, 0.35)");
      grd.addColorStop(1, "rgba(230, 195, 92, 0)");
      ctx.fillStyle = grd;
      ctx.fillRect(gx - 40, f.y - 88, 80, 92);
      ctx.restore();
      blit(SPR.flag, f.x, f.y, 1, 64, f.on, bob);
    }

    for (const p of pickups) {
      if (p.taken) continue;
      const bob = Math.sin(time * 0.1 + p.x) * 3;
      blit(p.type === "plus" ? SPR.plus : SPR.hourglass, p.x, p.y + bob, 1, 22, false, 0);
    }
    drawCoins();

    for (const c of cannons) {
      if (c.dead) {
        const p = Math.max(0, (c.breakT || 0) / CANNON_BREAK);
        if (p <= 0 || !SPR.cannon) continue;
        ctx.save();
        ctx.globalAlpha = p;
        const dx = Math.round(c.x - camX);
        ctx.translate(dx, GROUND + 4);
        ctx.rotate((1 - p) * 0.95 * (c.facing || 1));
        ctx.translate(-dx, -(GROUND + 4));
        blit(SPR.cannon, c.x, GROUND + (1 - p) * 12, c.facing, 24 + p * 18, false, 0);
        ctx.restore();
        continue;
      }
      const beat = c.t % CANNON_CYCLE;
      const warn = beat > CANNON_FIRE_AT - 28 && beat < CANNON_FIRE_AT;
      blit(SPR.cannon, c.x, GROUND, c.facing, 42, warn && time % 6 < 3, 0);
      if (warn) {
        ctx.save();
        ctx.globalAlpha = 0.35 + (time % 8 < 4 ? 0.2 : 0);
        ctx.fillStyle = "#e6c35c";
        ctx.fillRect(c.x - camX - 40, GROUND - 28, 80, 3);
        ctx.restore();
      }
    }

    if (doorOpen) {
      const glow = 0.6 + Math.sin(time * 0.15) * 0.4;
      ctx.save();
      ctx.globalAlpha = glow;
      ctx.fillStyle = "#e6c35c";
      ctx.shadowColor = "#e6c35c";
      ctx.shadowBlur = 18;
      ctx.fillRect(door.x - camX - 8, GROUND - 96, 16, 96);
      ctx.restore();
      blit(SPR.door, door.x, GROUND, 1, 96, false, 0);
    }

    for (const e of enemies) {
      const winding = e.state === "flash";
      const telegraph = winding && (e.aim ? true : (time % 6 < 3));
      const walking = e.deadT === 0 && e.hurtT === 0 && usesStride(e.type) && (e.state === "walk" || Math.abs(e.vx) > 0.12);
      const gWalk = walking ? gaitFrom(e.gait || 0) : null;
      const bob = gWalk ? -Math.abs(Math.sin(gWalk.p)) * 3.8 : (e.state === "walk" ? Math.sin(time * 0.25) * 1.4 : 0);
      const squash = e.deadT > 0 ? 0.72 : e.hurtT > 0 ? 0.88 : gWalk ? 1 - gWalk.plant * 0.12 : e.state === "walk" ? 1 - Math.sin(time * 0.25) * 0.05 : 1;
      let spr = SPR.infantry;
      let dh = 52;
      if (e.type === "javelin") { spr = SPR.infantry; dh = 52; }
      if (e.type === "slinger") { spr = SPR.slinger; dh = 52; }
      if (e.type === "pilum") { spr = SPR.legionary; dh = 56; }
      if (e.type === "legionary") { spr = SPR.legionary; dh = 56; }
      if (e.type === "archer") { spr = SPR.archer; dh = 52; }
      if (e.type === "elephant") { spr = SPR.elephant; dh = 78; }
      if (e.type === "boss") { spr = SPR.boss; dh = 90; }
      if (e.type === "centurion") { spr = SPR.centurion; dh = 90; }
      if (e.type === "manatarms") { spr = SPR.manatarms; dh = 56; }
      if (e.type === "crossbow") { spr = SPR.crossbow; dh = 54; }
      if (e.type === "arbalist") { spr = SPR.crossbow; dh = 54; }
      if (e.type === "knight") { spr = SPR.knight; dh = 68; }
      if (e.type === "gate") { spr = SPR.gate; dh = 110; }
      if (e.type === "baron") { spr = SPR.baron; dh = 92; }
      if (e.type === "lineinf") { spr = SPR.lineinf; dh = 76; }
      if (e.type === "voltigeur") { spr = SPR.lineinf; dh = 76; }
      if (e.type === "lancer") { spr = SPR.lancer; dh = 80; }
      if (e.type === "powder") { spr = SPR.powder; dh = 90; }
      if (e.type === "rifleinf") { spr = SPR.rifleinf; dh = 76; }
      if (e.type === "duneinf") { spr = SPR.duneinf || SPR.rifleinf; dh = 76; }
      if (e.type === "sniper") { spr = SPR.duneinf || SPR.rifleinf; dh = 76; }
      if (e.type === "raptor") { spr = SPR.raptor || SPR.elephant; dh = 50; }
      if (e.type === "hunter") { spr = SPR.hunter || SPR.elephant; dh = 72; }
      if (e.type === "rex") { spr = SPR.rex || SPR.boss; dh = 100; }
      if (e.type === "mgnest") { spr = SPR.mgnest; dh = 70; }
      if (e.type === "armorcar") { spr = SPR.armorcar; dh = 56; }
      if (e.type === "colonel") { spr = SPR.colonel; dh = 88; }
      if (e.type === "nva") { spr = SPR.nva || SPR.rifleinf; dh = 76; }
      if (e.type === "vc") { spr = SPR.vc || SPR.rifleinf; dh = 76; }
      if (e.type === "cadre") { spr = SPR.cadre || SPR.colonel; dh = 90; }
      if (e.type === "modinf") { spr = SPR.modinf; dh = 76; }
      if (e.type === "marksman") { spr = SPR.modinf; dh = 76; }
      if (e.type === "ifv") { spr = SPR.ifv; dh = 58; }
      if (e.type === "fracture") { spr = SPR.fracture; dh = 92; }
      const deadSink = e.deadT > 0 ? (40 - Math.min(40, e.deadT)) * 0.4 : 0;
      drawBlobShadow(e.x, e.y + deadSink, e.type === "elephant" || e.type === "rex" ? 22 : e.type === "gate" ? 18 : 11);
      if (e.hurtT > 0) {
        ctx.save();
        ctx.globalAlpha = 0.75;
      }
      const pop = e.hurtT > 0 ? ((e.hurtMax || 12) - e.hurtT < 4 ? 1 : 0.4) : 0;
      blit(gWalk && !gWalk.step ? strideOf(spr) : spr, e.x, e.y + deadSink, e.facing, dh, pop || telegraph, bob, squash);
      if (winding && e.aim && e.deadT === 0) {
        ctx.fillStyle = isRedAim(e.aim) ? "rgba(255, 70, 50, 0.22)" : "rgba(230, 195, 92, 0.22)";
        ctx.fillRect(e.x - camX - 16, e.y + deadSink - dh, 32, dh);
      }
      if (e.hurtT > 0) {
        ctx.fillStyle = "rgba(180, 20, 20, 0.12)";
        ctx.fillRect(e.x - camX - 16, e.y + deadSink - dh, 32, dh);
        ctx.restore();
      }
      if (e.type === "fracture" && e.deadT === 0) {
        ctx.globalAlpha = 0.38;
        if (e.phase === 1 && SPR.boss) blit(SPR.boss, e.x, e.y, e.facing, 78, false, bob);
        if (e.phase === 3 && SPR.tank) blit(SPR.tank, e.x + e.facing * visPx(6), e.y, e.facing, visPx(34), false, bob);
        ctx.globalAlpha = 1;
      }
      if ((e.type === "javelin" || e.type === "pilum") && e.deadT === 0 && e.state !== "attack") {
        ctx.save();
        ctx.strokeStyle = e.type === "pilum" ? "#e6c35c" : "#f0d8b0";
        ctx.lineWidth = 2;
        ctx.beginPath();
        const hx = e.x - camX + e.facing * 8;
        const hy = e.y - 30 + bob;
        ctx.moveTo(hx - e.facing * 6, hy + 8);
        ctx.lineTo(hx + e.facing * 16, hy - 10);
        ctx.stroke();
        ctx.restore();
      }
      if (e.aim && e.state === "flash" && e.deadT === 0) {
        const gold = isGoldAim(e.aim);
        const flying = isHueyAir() && !isMounting();
        const sx = e.x + e.facing * 14;
        const sy = gold && !flying ? floorY(e.x) - 12 : e.y - 26;
        const tx = player.x;
        const ty = flying ? player.y - 16 : floorY(player.x) - (gold ? 8 : 22);
        const max = Math.max(1, e.windMax || WIND_UP);
        const p = 1 - clamp(e.flashT / max, 0, 1);
        const late = isAimLate(e);
        const pulse = late ? (time % 2 === 0 ? 1 : 0.28) : (0.3 + p * 0.65);
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.strokeStyle = gold ? "#e6c35c" : "#ff5a4a";
        ctx.shadowColor = gold ? "rgba(230,195,92,0.9)" : "rgba(255,70,50,0.9)";
        ctx.shadowBlur = perfLow ? 0 : (late ? 14 : 8);
        ctx.lineWidth = late ? 3.4 : 1.4 + p * 1.8;
        ctx.setLineDash(late || p > 0.78 ? [] : (gold ? [6, 5] : [3, 6]));
        ctx.beginPath();
        ctx.moveTo(sx - camX, sy);
        ctx.lineTo(tx - camX, ty);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.shadowBlur = 0;
        ctx.fillStyle = gold ? "#ffe27a" : "#ff8a78";
        ctx.beginPath();
        ctx.arc(sx - camX, sy, (late ? 3.4 : 1.8) + p * 2.2, 0, Math.PI * 2);
        ctx.fill();
        // GT-19: shape cue so gold (jump) and red (duck/roll) stay distinct without colour
        const mx = (sx + tx) / 2 - camX;
        const my = (sy + ty) / 2;
        const mark = (late ? 6 : 4.5) + p * 1.5;
        ctx.beginPath();
        if (gold) {
          ctx.moveTo(mx, my - mark);
          ctx.lineTo(mx - mark * 0.7, my + mark * 0.5);
          ctx.lineTo(mx + mark * 0.7, my + mark * 0.5);
        } else {
          ctx.moveTo(mx, my + mark);
          ctx.lineTo(mx - mark * 0.7, my - mark * 0.5);
          ctx.lineTo(mx + mark * 0.7, my - mark * 0.5);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(8,6,4,0.85)";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
      if ((e.type === "spear" || e.type === "slinger" || e.type === "javelin") && SPR.crackStamp && e.deadT === 0) {
        const h = dh;
        const w = (spr.w / spr.h) * h;
        const dx = Math.round(e.x - camX);
        const dy = Math.round(e.y + deadSink + bob);
        ctx.save();
        ctx.translate(dx, dy);
        ctx.scale(e.facing < 0 ? -1 : 1, 1);
        ctx.globalAlpha = 0.7;
        ctx.globalCompositeOperation = "lighter";
        ctx.drawImage(SPR.crackStamp, -w * 0.28, -h * 0.92, w * 0.55, h * 0.85);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    if (isMounted() || isMounting() || isWrecking()) {
      const huey = horse.kind === 6;
      const hx = huey && (isMounting() || isWrecking()) ? horse.x : ((isMounted() || isMounting()) ? player.x : horse.x);
      const hy = huey && (isMounting() || isWrecking()) ? horse.y : ((isMounted() || isMounting()) ? player.y : horse.y);
      const hk = horse.kind || era;
      const hs = hk === 7 ? (SPR.tank || SPR.horse)
        : huey ? (SPR.huey || SPR.jeep || SPR.horse)
        : hk === 5 ? (SPR.jeep || SPR.horse)
        : hk === 4 ? (SPR.cart || SPR.horse)
        : hk === 3 ? (SPR.horse3 || SPR.horse) : SPR.horse;
      const dh = mountDrawH(hk);
      ctx.save();
      if (isMounting()) ctx.globalAlpha = 1 - horse.mountT / (horse.mountMax || MOUNT_UP);
      if (isWrecking()) ctx.globalAlpha = Math.max(0.18, horse.wreckT / (huey ? HUEY_WRECK : WRECK_T));
      drawBlobShadow(hx, huey ? GROUND : hy + 2, visPx(huey ? 22 : horse.kind >= 7 ? 22 : horse.kind >= 5 ? 18 : horse.kind === 4 ? 20 : 16));
      if (horse.rental && rental && isMounted() && rental.t < 300 && time % 10 < 5) ctx.globalAlpha *= 0.55;
      if (hs) blitMount(hs, hx, hy + 2, horse.facing || player.facing, dh);
      if (horse.rental && !perfLow) {
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = "rgba(255,226,122," + (0.10 + Math.sin(time * 0.2) * 0.05).toFixed(3) + ")";
        ctx.beginPath();
        ctx.ellipse(hx - camX, hy - dh * 0.4, dh * 0.75, dh * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
      }
      if (horse.kind === 5 && isMounted()) drawJeepGuns();
      if (huey) drawHueyRotors(hx, hy + 2, horse.facing || player.facing, dh);
      ctx.restore();
    } else if (horse && horse.alive && !horse.mounted && (horse.kind === 4 || horse.kind === 5 || horse.kind === 7)) {
      const hk = horse.kind;
      const hs = hk === 7 ? (SPR.tank || SPR.horse) : hk === 5 ? (SPR.jeep || SPR.horse) : (SPR.cart || SPR.horse);
      const dh = mountDrawH(hk);
      drawBlobShadow(horse.x, horse.y + 2, visPx(hk >= 7 ? 22 : hk === 5 ? 18 : 20));
      if (hs) blitMount(hs, horse.x, horse.y + 2, horse.facing || 1, dh);
    }

    if (player.rolling || player.invuln === 0 || time % 4 < 2 || player.deadT > 0) {
      const mounted = isMounted();
      const bob = mounted || player.rolling || isDucking() ? 0 : player.anim === "idle" ? Math.sin(time * 0.08) * 1.1 : player.anim === "run" ? -Math.abs(Math.sin(gaitFrom(player.gait || 0).p)) * 4.4 : 0;
      const lunge = footLunge();
      const dh = footDrawH();
      if (!mounted) drawBlobShadow(player.x + lunge, player.y, player.rolling || isDucking() ? 14 : 10);
      if (player.rolling && !perfLow) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.42;
        blitKael(kaelSprite(), player.x - player.rollDir * 14, player.y, player.facing, dh, 0);
        ctx.globalAlpha = 0.22;
        blitKael(kaelSprite(), player.x - player.rollDir * 26, player.y, player.facing, dh, 0);
        ctx.restore();
      } else if (!mounted && (airborneDodge() || bailT > 0) && !perfLow) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.38;
        blitKael(kaelSprite(), player.x + lunge - (player.vx || 0) * 5, player.y - (player.vy || 0) * 3.5, player.facing, dh, bob);
        ctx.globalAlpha = 0.18;
        blitKael(kaelSprite(), player.x + lunge - (player.vx || 0) * 10, player.y - (player.vy || 0) * 7, player.facing, dh, bob);
        ctx.restore();
      } else if (!mounted && player.attacking && player.phase === "active" && !isGunSpec(currentSpec()) && !perfLow) {
        const dir = player.facing;
        const lift = (player.kind === "mega" || player.combo === 3) ? 4 : 0;
        ctx.save();
        ctx.globalAlpha = 0.22;
        blitKael(kaelSprite(), player.x + lunge - dir * 10, player.y, player.facing, dh, bob);
        ctx.globalAlpha = 0.1;
        blitKael(kaelSprite(), player.x + lunge - dir * 18, player.y - lift, player.facing, dh, bob);
        ctx.restore();
      } else if (!mounted && player.anim === "run" && Math.abs(player.vx) > 1.4 && !perfLow) {
        ctx.save();
        ctx.globalAlpha = 0.16;
        blitKael(kaelSprite(), player.x + lunge - player.facing * 9, player.y, player.facing, dh, bob);
        ctx.restore();
      }
      if (mounted) blitRider(kaelSprite(), player.x, player.y, player.facing);
      else blitKael(kaelSprite(), player.x + lunge, player.y, player.facing, dh, bob);
      kaelDrawn = mounted ? null : { x: player.x + lunge, y: player.y, dh, bob, spr: kaelSprite() };
      if (player.anim !== "death") {
        if (mounted) {
          const seat = riderSeat();
          drawHairBeard(Math.round(player.x - camX + seat.saddle), Math.round(player.y - seat.lift), player.facing, seat.sitH, 0.75);
        } else {
          const hairH = isDucking() ? dh * 0.62 : dh;
          const hairX = isDucking() ? player.facing * 10 : 0;
          drawHairBeard(Math.round(player.x + lunge + hairX - camX), Math.round(player.y + bob), player.facing, hairH, 1);
        }
      }
      if (player.blocking) {
        const px = player.x - camX + player.facing * 14;
        const py = player.y - 22;
        ctx.save();
        ctx.globalAlpha = player.blockT <= 10 ? 0.9 : 0.5;
        ctx.strokeStyle = player.blockT <= 10 ? "#fff6c8" : "#e6c35c";
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (player.facing > 0) ctx.arc(px, py, 16, -1.15, 1.15);
        else ctx.arc(px, py, 16, Math.PI - 1.15, Math.PI + 1.15);
        ctx.stroke();
        ctx.restore();
      }
      if ((player.parryFlash || 0) > 0) {
        const px = player.x - camX + player.facing * 14;
        const py = player.y - 22;
        const a = Math.min(1, player.parryFlash / 6);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = a;
        const g = ctx.createRadialGradient(px, py, 2, px, py, 30);
        g.addColorStop(0, "rgba(255,255,240,0.95)");
        g.addColorStop(0.35, "rgba(255,226,122,0.75)");
        g.addColorStop(1, "rgba(230,195,92,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#fff6c8";
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        if (player.facing > 0) ctx.arc(px, py, 18, -1.2, 1.2);
        else ctx.arc(px, py, 18, Math.PI - 1.2, Math.PI + 1.2);
        ctx.stroke();
        ctx.globalAlpha = a * 0.7;
        blitKael(kaelSprite(), player.x + lunge, player.y, player.facing, dh, bob);
        ctx.restore();
      }
      drawSwing();
      drawHeldWeapon();
      drawGunFx();
      if ((era === 6 || era === 7) && !bladeStance() && player.attacking && (player.kind === "heavy" || player.kind === "mega") && player.phase === "wu") {
        const tankAim = !!(horse && horse.mounted && horse.kind === 7);
        const hueyAim = !!(horse && horse.mounted && horse.kind === 6);
        const aim = gunMuzzles()[0];
        ctx.save();
        ctx.strokeStyle = tankAim || hueyAim ? "rgba(230,195,92,0.8)" : "rgba(243,226,160,0.55)";
        ctx.lineWidth = tankAim || hueyAim ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(aim.x - camX, aim.y);
        if (hueyAim) ctx.lineTo(aim.x - camX + player.facing * 36, aim.y + 90);
        else ctx.lineTo(aim.x - camX + player.facing * (tankAim ? 140 : 110), aim.y);
        ctx.stroke();
        ctx.restore();
      }
      if (era === 5 && player.attacking && (player.kind === "heavy" || player.kind === "mega") && player.phase === "wu" && !(horse && horse.mounted && horse.kind === 5)) {
        const aim = gunMuzzles()[0];
        ctx.save();
        ctx.strokeStyle = "rgba(243, 226, 160, 0.7)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(aim.x - camX, aim.y);
        ctx.lineTo(aim.x - camX + player.facing * 160, aim.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    for (const s of shots) {
      if (s.type === "spear" && s.warn > 0) {
        ctx.save();
        ctx.globalAlpha = 0.25 + (time % 8 < 4 ? 0.2 : 0);
        ctx.fillStyle = "#e6c35c";
        ctx.fillRect(s.x - camX - 5, GROUND - 8, 10, 6);
        ctx.fillRect(s.x - camX - 1, 0, 2, GROUND);
        ctx.restore();
      } else if (s.type === "spear") {
        ctx.fillStyle = "#d8c8a0";
        ctx.fillRect(s.x - camX - 2, s.y, 4, 18);
        ctx.fillStyle = "#e6c35c";
        ctx.fillRect(s.x - camX - 3, s.y, 6, 6);
      } else if (s.type === "chandelier") {
        if (s.warn > 0) {
          ctx.save();
          ctx.globalAlpha = 0.28 + (time % 8 < 4 ? 0.2 : 0);
          ctx.strokeStyle = "#e6c35c";
          ctx.beginPath();
          ctx.arc(s.x - camX, GROUND - 8, 12, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = "#e6c35c";
          ctx.fillRect(s.x - camX - 1, 8, 2, 28);
          ctx.restore();
        } else {
          ctx.fillStyle = "#c9a227";
          ctx.beginPath();
          ctx.arc(s.x - camX, s.y, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#6a5420";
          ctx.fillRect(s.x - camX - 8, s.y - 2, 16, 4);
          ctx.fillStyle = "#e6c35c";
          ctx.fillRect(s.x - camX - 1, s.y - 18, 2, 16);
        }
      } else if (s.type === "dronestrike") {
        ctx.save();
        ctx.strokeStyle = "#e6c35c";
        ctx.globalAlpha = 0.45;
        ctx.beginPath();
        ctx.arc(s.x - camX, GROUND - 4, s.r || 38, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "#e6c35c";
        ctx.font = "8px Cinzel, serif";
        ctx.textAlign = "center";
        ctx.globalAlpha = 1;
        ctx.fillText(String(Math.max(1, Math.ceil((s.fuse || 0) / 60))), s.x - camX, GROUND - 48);
        ctx.restore();
      } else if (s.type === "divedrone") {
        if (s.warn > 0) {
          ctx.strokeStyle = "#e6c35c";
          ctx.globalAlpha = 0.4;
          ctx.strokeRect(s.x - camX - 8, GROUND - 16, 16, 8);
          ctx.globalAlpha = 1;
        } else {
          ctx.fillStyle = "#2a2e32";
          ctx.fillRect(s.x - camX - 6, s.y, 12, 5);
          ctx.fillStyle = "#e6c35c";
          ctx.fillRect(s.x - camX - 2, s.y + 1, 4, 2);
        }
      } else if (s.type === "ghosthorse") {
        ctx.globalAlpha = 0.45;
        blit(SPR.horse, s.x, s.y, s.facing || 1, visPx(50), true, 0);
        ctx.globalAlpha = 1;
      } else if (s.type === "shell" && s.warn > 0) {
        ctx.strokeStyle = "rgba(230,195,92,0.7)";
        ctx.beginPath();
        ctx.moveTo(s.x - camX, s.y);
        ctx.lineTo(s.x - camX + (s.facing || 1) * 90, s.y);
        ctx.stroke();
      } else if (s.type === "arty") {
        ctx.save();
        ctx.strokeStyle = "#d23a3a";
        ctx.globalAlpha = 0.35 + (time % 8 < 4 ? 0.25 : 0);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(s.x - camX, GROUND - 4, s.r || 24, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "rgba(210, 58, 58, 0.18)";
        ctx.fill();
        ctx.restore();
      } else if (s.type === "bomb") {
        const fuseA = Math.max(0.3, (s.fuse || 0) / 84);
        ctx.fillStyle = "#3a2a18";
        ctx.beginPath();
        ctx.arc(s.x - camX, s.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#e6c35c";
        ctx.globalAlpha = 0.4;
        ctx.beginPath();
        ctx.arc(s.x - camX, s.y, s.r || 40, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = fuseA > 0.35 ? "#ffe27a" : "#d23a3a";
        ctx.font = "8px Cinzel, serif";
        ctx.textAlign = "center";
        ctx.fillText(String(Math.max(1, Math.ceil((s.fuse || 0) / 60))), s.x - camX, s.y - 14);
        ctx.fillStyle = "#e6c35c";
        ctx.fillRect(s.x - camX - 1, s.y - 12, 2, 6);
      } else if (s.type === "ball" || s.type === "laneshot" || s.type === "pistol" || s.type === "limber" || s.type === "musket" || s.type === "rifle" || s.type === "mg" || s.type === "burst" || s.type === "shell" || s.type === "pellet" || s.type === "rocket") {
        const gunshot = s.type === "pistol" || s.type === "limber" || s.type === "rifle" || s.type === "mg" || s.type === "burst" || s.type === "shell" || s.type === "musket" || s.type === "pellet" || s.type === "rocket";
        if (gunshot) {
          ctx.strokeStyle = s.type === "rocket" ? "rgba(255,120,40,0.85)" : s.type === "shell" ? "rgba(230,195,92,0.7)" : "rgba(255,220,140,0.75)";
          ctx.lineWidth = s.type === "rocket" ? 4 : s.type === "shell" ? 3 : s.type === "pellet" ? 1.2 : 2;
          const dirS = Math.sign(s.vx || 1) || 1;
          let back;
          if (s.ox != null) {
            const traveled = Math.hypot(s.x - s.ox, s.y - s.oy);
            const cap = s.type === "rocket" ? 16 : s.type === "pellet" ? 5 : 12;
            back = Math.min(traveled, cap);
          } else {
            const trail = s.type === "rocket" ? 8 : s.type === "pellet" ? 2 : 5;
            back = Math.abs(s.vx || 4) * trail * 0.35;
          }
          ctx.beginPath();
          ctx.moveTo(s.x - camX - dirS * back, s.y - (s.vy || 0) * (back / Math.max(1, Math.abs(s.vx || 1))));
          ctx.lineTo(s.x - camX, s.y);
          ctx.stroke();
        }
        ctx.fillStyle = s.type === "rocket" ? "#ff8a2a" : s.type === "pellet" || s.type === "rifle" || s.type === "musket" || s.type === "burst" ? "#fff6c8" : s.type === "pistol" || s.type === "limber" ? "#fff6c8" : "#2a2420";
        const r = s.type === "rocket" ? 4.5 : s.type === "limber" || s.type === "shell" ? 5 : s.type === "ball" ? 6 : s.type === "pellet" ? 2 : 3;
        ctx.beginPath();
        ctx.arc(s.x - camX, s.y, r, 0, Math.PI * 2);
        ctx.fill();
        if (s.type === "laneshot") {
          ctx.fillStyle = "#5a4a28";
          ctx.fillRect(s.x - camX - 6, s.y - 2, 12, 4);
        }
      } else if (s.type === "flame") {
        drawFlame(s);
      } else if (s.type === "arrow" || s.type === "bolt" || s.type === "javelin" || s.type === "pilum") {
        ctx.save();
        ctx.translate(s.x - camX, s.y);
        ctx.rotate(Math.atan2(s.vy, s.vx));
        const spear = s.type === "javelin" || s.type === "pilum";
        ctx.fillStyle = s.type === "bolt" || s.type === "pilum" ? "#2a1c12" : "#3a2a18";
        ctx.fillRect(spear ? -12 : s.type === "bolt" ? -10 : -8, spear ? -1.2 : -1.5, spear ? 22 : s.type === "bolt" ? 18 : 14, spear ? 2.4 : s.type === "bolt" ? 3 : 2);
        ctx.fillStyle = "#c9a227";
        ctx.fillRect(spear ? 8 : s.type === "bolt" ? 6 : 4, -2, 5, 4);
        ctx.restore();
      } else {
        ctx.fillStyle = "#3a3228";
        ctx.beginPath();
        ctx.arc(s.x - camX, s.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const s of sparks) {
      const a = Math.max(0, s.life / s.max);
      const px = s.x - camX;
      ctx.globalAlpha = a;
      if (s.glow && !perfLow) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = s.gold ? "rgba(255,246,200,0.55)" : "rgba(255,255,255,0.4)";
        ctx.beginPath();
        ctx.arc(px, s.y, s.s * 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.globalAlpha = a;
      }
      ctx.fillStyle = s.blood ? (s.life > 14 ? "#d23a3a" : "#6a1010") : s.gold ? (s.life > 10 ? "#fff6c8" : "#e6c35c") : "#fff";
      ctx.beginPath();
      ctx.arc(px, s.y, Math.max(0.8, s.s * 0.55), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    for (const d of dusts) {
      ctx.globalAlpha = Math.max(0, d.life / (d.max || 20)) * 0.7;
      ctx.fillStyle = d.col || dustColor();
      const px = Math.round(d.x - camX);
      const py = Math.round(d.y);
      if (d.rooster) {
        ctx.beginPath();
        ctx.ellipse(px, py, d.s * 1.7, Math.max(1.1, d.s * 0.42), d.vx >= 0 ? 0.38 : -0.38, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.pixel) {
        const s = Math.max(1, Math.round(d.s));
        ctx.fillRect(px, py, s, s);
      } else {
        ctx.beginPath();
        ctx.arc(px, d.y, d.s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    for (const b of bits) {
      const a = Math.max(0, b.life / (b.max || 1));
      ctx.globalAlpha = a;
      const px = b.x - camX;
      if (b.kind === "splinter") {
        ctx.save();
        ctx.translate(px, b.y);
        ctx.rotate(b.rot);
        ctx.fillStyle = b.col;
        ctx.fillRect(-b.w * 0.5, -b.h * 0.5, b.w, b.h);
        ctx.restore();
      } else {
        ctx.fillStyle = b.col;
        ctx.beginPath();
        ctx.arc(px, b.y, b.s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (!perfLow) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const m of motes) {
        ctx.globalAlpha = Math.max(0, m.life / (m.max || 140)) * 0.35;
        ctx.fillStyle = era === 4 ? "#e8f0f8" : era === 3 ? "#9ab0c8" : era === 7 ? "#e6c35c" : era === 6 ? "#9ed082" : "#ffe27a";
        ctx.fillRect(m.x - camX, m.y, m.s, m.s);
      }
      ctx.restore();
    }

    ctx.font = "8px Cinzel, serif";
    ctx.textAlign = "center";
    for (const f of floats) {
      ctx.globalAlpha = Math.min(1, f.life / 20);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x - camX, f.y);
      ctx.globalAlpha = 1;
    }

    if (era === 4) {
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      for (const r of snows) ctx.fillRect(r.x - camX, r.y, 2, 2);
    }
    if (era === 3) {
      ctx.strokeStyle = "rgba(186, 196, 210, 0.42)";
      ctx.lineWidth = 1;
      for (const r of rain) {
        ctx.beginPath();
        ctx.moveTo(r.x - camX, r.y);
        ctx.lineTo(r.x - camX + 1.4, r.y + 9);
        ctx.stroke();
      }
      for (const m of muds) {
        ctx.globalAlpha = Math.max(0, m.life / 14);
        ctx.fillStyle = "#4a3014";
        ctx.fillRect(m.x - camX, m.y, 3, 2);
        ctx.globalAlpha = 1;
      }
    }

    if (era === 1 && !perfLow) {
      ctx.save();
      ctx.globalAlpha = 0.07;
      ctx.fillStyle = "#ffc070";
      for (let y = 132; y < GROUND; y += 3) {
        ctx.fillRect(Math.sin(time * 0.07 + y * 0.18) * 2.2, y, VW, 1);
      }
      ctx.restore();
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!perfLow) {
      const vgKey = era + "|" + VW + "x" + VH;
      if (!vignetteCache || vignetteCache.key !== vgKey) {
        const vg = ctx.createRadialGradient(VW * 0.5, VH * 0.52, 70, VW * 0.5, VH * 0.52, 280);
        vg.addColorStop(0, "rgba(0,0,0,0)");
        vg.addColorStop(1, era === 3 ? "rgba(0,0,4,0.38)" : era === 7 ? "rgba(4,0,10,0.32)" : era === 6 ? "rgba(0,8,4,0.3)" : "rgba(0,0,0,0.26)");
        vignetteCache = { key: vgKey, g: vg };
      }
      ctx.fillStyle = vignetteCache.g;
      ctx.fillRect(0, 0, VW, VH);
    }
    if (hurtFlash > 0) {
      ctx.fillStyle = "rgba(120, 8, 8," + Math.min(0.28, hurtFlash * 0.03) + ")";
      ctx.fillRect(0, 0, VW, VH);
    }
    if (mode === "play" || mode === "pause") drawHUD();
    camX = physCamX;
  }

  let acc = 0;
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(50, now - last);
    last = now;
    if (slowmo > 0 && mode === "play") {
      slowmo = Math.max(0, slowmo - dt);
      acc += dt * 0.35;
    } else {
      acc += dt;
    }
    while (acc >= TICK_MS) {
      update();
      acc -= TICK_MS;
    }
    if (dt > 24) perfHits = Math.min(18, perfHits + 1);
    else if (dt < 18) perfHits = Math.max(0, perfHits - 1);
    perfLow = perfHits > 8;

    if (mode === "intro") drawIntro();
    else if (mode === "warp") drawWarp();
    else if (mode === "play" || mode === "pause" || mode === "dead" || mode === "win" || mode === "continue") draw();
    else if (mode === "cliffs" || mode === "bind") {
      ctx.fillStyle = "#061018";
      ctx.fillRect(0, 0, VW, VH);
    } else if (mode === "title") {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, VW, VH);
    }
    requestAnimationFrame(loop);
  }

  // ---------- Wings of WW2 store trip: save / restore the run (js/wingslink.js) ----------
  // Only offered on the 1940 victory card, so the run is at a clean point: the sortie is won and the
  // next thing that happens is landing in the 1942 desert. The snapshot is used once at most and keeps
  // the run's boosted / continue / start-era flags and lives as they were (pure board stays honest).
  function wingsSnapshot(reason) {
    if (mode !== "cliffs" || !window.ROHCliffs || !window.ROHCliffs.state) return null;
    const fs = window.ROHCliffs.state();
    if (!fs || fs.mode !== "victory") return null;
    persistSave();
    return {
      v: 1, kind: "cliffs-cleared", reason: reason || "", era: 5, savedAt: Date.now(),
      difficulty, maxLives, lives: clamp(player.lives | 0, 1, maxLives),
      score: score | 0, airScore: fs.score | 0,
      runStartedAt, runKills, runBosses, contUsed, runBoosted, runStartEra, runUsedGun,
      credits: credits | 0, weapon: activeWeapon || "", ammo: Object.assign({}, ownedAmmo),
    };
  }
  function wingsRestore(s) {
    if (!s || s.kind !== "cliffs-cleared" || mode !== "title") return false;
    layoutStage();
    audioInit();
    unlockAudio();
    applyMute();
    startWind();
    hide(screens.title);
    hideDailyToast();
    hide(screens.how);
    if (screens.diff) hide(screens.diff);
    if (screens.profile) hide(screens.profile);
    hideAllPlay();
    if (scene === "flight") leaveFlight();
    if (DIFF[s.difficulty]) difficulty = s.difficulty;
    maxLives = clamp((s.maxLives | 0) || diffCfg().cap, 1, 99);
    score = s.score | 0;
    scoreSaved = false;
    runStartedAt = s.runStartedAt || Date.now();
    runKills = s.runKills | 0;
    runBosses = s.runBosses | 0;
    contUsed = s.contUsed | 0;
    runBoosted = !!s.runBoosted;
    runUsedGun = s.runUsedGun == null ? true : !!s.runUsedGun; // pre-v8 snapshots can't prove a blade-only run
    runRecorded = false;
    runStartEra = s.runStartEra || 5;
    rental = null;
    coins.length = 0;
    cliffsCleared = true;
    const lives = clamp(s.lives | 0, 1, maxLives);
    player.lives = lives;
    resetLevel({ era: 5, keepLives: true });
    player.lives = lives;
    if (s.airScore) addScore(s.airScore);
    mode = "play";
    announce(eraBanner(5), 160);
    sfx("land");
    if (ROH.musicStart && actx) ROH.musicStart(actx, master, 5);
    persistSave();
    refreshPlayTouch();
    return true;
  }
  window.ROHRun = {
    mode: () => mode,
    busy: () => mode === "continue" || shopOpen() || rotHeld || !!rotPending || cliffsHeld || (mode === "title" && dailyBoxOpen())
      || nameGateOpen()
      || !!(screens.pause && screens.pause.classList.contains("active"))
      || !!(screens.profile && screens.profile.classList.contains("active")),
    snapshot: (reason) => wingsSnapshot(reason),
    restore: (s) => wingsRestore(s),
    holdForStore: () => { if (actx && actx.state === "running") actx.suspend().catch(() => {}); },
    resumeIfPaused: () => {
      if (cliffsHeld || mode === "pause" || (screens.pause && screens.pause.classList.contains("active"))) resumePlay();
      else if (mode === "cliffs" && window.ROHCliffs && window.ROHCliffs.resume) window.ROHCliffs.resume();
    },
    hapticsOn: () => hapticsOn,
    setMuted: (m) => { if (!!m === muted) return; muted = !!m; audioInit(); applyMute(); persistSave(); },
  };
  if (devTools()) window.ROHRun._state = () => ({
    mode, era, score, lives: player.lives, maxLives, difficulty, contUsed, runBoosted, runStartEra,
    runStartedAt, runKills, runBosses, runs: stats.runs, credits: credits | 0, muted, hapticsOn,
    cliffsCleared, cliffsHeld, scene,
    busyWhy: { cont: mode === "continue", shop: shopOpen(), rotHeld, rotPending: !!rotPending, daily: dailyBoxOpen() },
  });

  if (devTools()) window.__roh = {
    snap: () => ({
      mode,
      era,
      introT,
      warpT,
      lives: player.lives,
      hp: player.hp,
      level: progress.level,
      xp: progress.currentXP,
      xpToNext: progress.xpToNextLevel,
      rpgDebug: rpgDebugOn,
      pots: inventory.getQuantity("health_potion_small"),
      weapon: inventory.equipment.weapon,
      maxHealth: progress.maxHealth,
      attackPower: +progress.attackPower.toFixed(3),
      damageReduction: +progress.damageReduction.toFixed(4),
      x: player.x | 0,
      y: player.y | 0,
      anim: player.anim,
      gait: +(player.gait || 0).toFixed(1),
      vx: +(player.vx || 0).toFixed(2),
      struckT: player.struckT | 0,
      blocking: !!player.blocking,
      enemies: enemies.map((e) => ({ type: e.type, x: e.x | 0, y: e.y | 0, h: e.h | 0, hp: e.hp, facing: e.facing, state: e.state, hits: e.hits, guarded: e.guarded, aim: e.aim || null, flashT: e.flashT | 0, windMax: e.windMax | 0, aimCue: !!e.aimCue })),
      lock,
      doorOpen,
      doorX: door.x | 0,
      checkpoint,
      horse: horse && { x: horse.x | 0, y: horse.y | 0, hp: horse.hp, maxHp: horse.maxHp, mounted: horse.mounted, alive: horse.alive, kind: horse.kind || 0, mountT: horse.mountT | 0, wreckT: horse.wreckT | 0, tilt: +(horse.tilt || 0).toFixed(3), suspY: +(horse.suspY || 0).toFixed(2), bob: +(horse.bob || 0).toFixed(2) },
      drawH: footDrawH(),
      unlocked,
      maxLives,
      muted,
      lifeDamaged,
      gateCleared,
      cannons: cannons.length,
      cannonState: cannons.map((c) => ({ x: c.x | 0, hp: c.hp | 0, dead: !!c.dead, breakT: c.breakT | 0 })),
      rolling: !!player.rolling,
      ducking: !!player.ducking,
      haptics: !!hapticsOn,
      autoPaused: !!autoPaused,
      wideHud: !!(document.getElementById("stage") && document.getElementById("stage").classList.contains("wide-hud")),
      pools: { dust: dusts.length, dustFree: dustPool.length, spark: sparks.length, sparkFree: sparkPool.length, mote: motes.length, moteFree: motePool.length, rain: rain.length, rainFree: rainPool.length },
      pad: { left: !!pad.left, right: !!pad.right, jump: !!pad.jump, roll: !!pad.roll, light: !!pad.light, heavy: !!pad.heavy, block: !!pad.block, mount: !!pad.mount },
      onGround: !!player.onGround,
      vy: +(player.vy || 0).toFixed(2),
      coyoteMs: +(player.coyoteMs || 0).toFixed(1),
      jumpBufMs: +(player.jumpBufMs || 0).toFixed(1),
      squashSx: +(player.squashSx || 1).toFixed(3),
      squashSy: +(player.squashSy || 1).toFixed(3),
      squashMs: +(player.squashMs || 0).toFixed(1),
      poseSx: +kaelPose().sx.toFixed(3),
      poseSy: +kaelPose().sy.toFixed(3),
      poseRot: +kaelPose().rot.toFixed(3),
      poseYOff: +kaelPose().yOff.toFixed(3),
      playerH: player.h | 0,
      hitstop: hitstop | 0,
      gunRecoilT: player.gunRecoilT | 0,
      shakeX: +FEEL.shakeX.toFixed(2),
      shakeY: +FEEL.shakeY.toFixed(2),
      hairN: hairChain.length,
      beardN: beardChain.length,
      hairTipX: hairChain.length ? +(hairChain[hairChain.length - 1].x - player.x).toFixed(1) : 0,
      dustPixel: dusts.filter((d) => d.pixel).length,
      phaseT: player.phaseT | 0,
      buffer: player.buffer || null,
      inputBuf: player.inputBuf || null,
      inputBufMs: +(player.inputBufMs || 0).toFixed(1),
      parryFlash: player.parryFlash | 0,
      blocking: !!player.blocking,
      blockT: player.blockT | 0,
      invuln: player.invuln | 0,
      bailT: bailT | 0,
      rooster: dusts.filter((d) => d.rooster).length,
      combo: player.combo || 0,
      kind: player.kind || null,
      phase: player.phase || null,
      attacking: !!player.attacking,
      score,
      difficulty,
      localPreview: isLocalPreview(),
      jurassic,
      scene,
      swordLoaded: swordLoaded(),
      flightReady: !!(window.ROHCliffs && window.ROHCliffs.ready && window.ROHCliffs.ready()),
      covers: covers.length,
      coverList: covers.map((c) => ({ x: c.x | 0, y: c.y | 0, w: c.w | 0, h: c.h | 0, kind: c.kind || "crate" })),
      pitList: pits.map((p) => ({ x: p.x | 0, w: p.w | 0 })),
      shots: shots.filter((s) => !s.dead).map((s) => ({ type: s.type, x: s.x | 0, y: s.y | 0, vx: +(s.vx || 0).toFixed(1), vy: +(s.vy || 0).toFixed(1), friendly: !!s.friendly, life: s.life | 0, duck: s.duck || null })),
      nestCleared,
      pits: pits.length,
      holeSign: holeSign && { x: holeSign.x | 0, pitX: holeSign.pitX | 0, text: holeSign.text },
      mines: mines.map((m) => ({ x: m.x | 0, dead: !!m.dead, boomT: m.boomT | 0 })),
      trees: trees.map((t) => ({ x: t.x | 0, sprung: !!t.sprung, drop: t.drop })),
      slopes: slopes.length,
      floor: floorY(player.x) | 0,
      facing: player.facing | 0,
      camX: +camX.toFixed(3),
      camY: +camY.toFixed(3),
      drawCamX: Math.round(camX),
      drawCamY: Math.round(camY),
      lastDrawCamX: lastDrawCamX | 0,
      lastDrawCamY: lastDrawCamY | 0,
      camLook: +camLook.toFixed(2),
      camFocus: +camFocus.toFixed(1),
      credits: credits | 0,
      coins: coins.length,
      contT,
      contHeld,
      contWaiting,
      runStartEra,
      rotHeld,
      rotWant,
      rotCount,
      rotPending: !!rotPending,
      rotSkip: Object.assign({}, rotSkip),
      runPure: runIsPure(),
      achievements: Object.assign({}, achievements),
      boardView: Object.assign({}, boardView),
      lastRunRow,
      contUsed,
      contCost: contCost(),
      runBoosted,
      ammo: Object.assign({}, ownedAmmo),
      activeWeapon,
      rental: rental && { id: rental.id, kind: rental.kind, t: rental.t, max: rental.max },
      horseKind: horse ? horse.kind : 0,
      shopOpen: shopOpen(),
      shopTab,
      billing: window.ROHBilling ? window.ROHBilling.mode() : "none",
      playerName,
      stats: JSON.parse(JSON.stringify(stats)),
      dailyClaimGmt: dailyClaimGmt || "",
      dailyToast: !!(document.getElementById("daily-toast") && document.getElementById("daily-toast").classList.contains("show")),
    }),
    mute: () => toggleMute(),
    back: () => handleBack(),
    persist: () => persistSave(),
    progress: () => progress.toJSON(),
    inventory: () => inventory.toJSON(),
    addItem: (id, n) => { const ok = inventory.addItem(id, n); persistSave(); return ok; },
    useItem: (id) => {
      const ok = inventory.useItem(id);
      player.hp = progress.currentHealth;
      persistSave();
      return ok;
    },
    equip: (id) => {
      const ok = inventory.equip(id);
      player.hp = progress.currentHealth;
      persistSave();
      return ok;
    },
    unequip: (slot) => {
      const ok = inventory.unequip(slot);
      player.hp = progress.currentHealth;
      persistSave();
      return ok;
    },
    addXP: (n, diff, foe) => progress.addXP(n, diff, foe),
    setLevel: (n) => {
      setProgressLevel(n);
      return ROH.previewInsaneHit(progress.level, 1);
    },
    toggleRpgDebug,
    previewInsane: (n, era) => ROH.previewInsaneHit(n != null ? n : progress.level, era),
    debugInsane: () => ROH.debugInsane(),
    applyXPPack: (n) => {
      const g = progress.applyXPPack(n);
      player.hp = progress.currentHealth;
      persistSave();
      return g;
    },
    applyPermanentUpgrade: (type, value) => {
      const ok = progress.applyPermanentUpgrade(type, value);
      player.hp = progress.currentHealth;
      persistSave();
      return ok;
    },
    buyHealthUpgrade: (n) => {
      const ok = progress.buyHealthUpgrade(n);
      player.hp = progress.currentHealth;
      persistSave();
      return ok;
    },
    buyAttackUpgrade: (n) => {
      const ok = progress.buyAttackUpgrade(n);
      persistSave();
      return ok;
    },
    buyReductionUpgrade: (n) => {
      const ok = progress.buyReductionUpgrade(n);
      persistSave();
      return ok;
    },
    buyXPBoost: (n) => {
      const ok = progress.buyXPBoost(n);
      persistSave();
      return ok;
    },
    tp: (x, y) => {
      player.x = x;
      if (y != null) {
        player.y = y;
        player.vy = 0;
        player.onGround = true;
      }
      camLook = (player.facing || 1) * lookAheadDist();
      camX = clamp(player.x - VW * 0.38 + camLook, 0, LEVEL_W - VW);
    },
    wipe: () => { player.hp = 0; progress.currentHealth = 0; player.lives = 0; loseLife(); },
    killSpecial: (type) => {
      const e = enemies.find((n) => n.type === type);
      if (e) killEnemy(e);
    },
    skipIntro,
    begin,
    skipCliffs: () => { skipCliffs = true; },
    scene: () => scene,
    title: () => toTitle(),
    claimDaily: () => maybeClaimDaily(),
    bakeDump: (names) => bakeDump(names),
    bakedCount: () => Object.keys(SPR).filter((k) => !!bakedInfo(k)).length,
    howFor: () => {
      refreshHow();
      const h = document.querySelector("#how-screen");
      if (!h) return "";
      const c = h.cloneNode(true);
      const dev = h.dataset.how || "keys";
      c.querySelectorAll(".how-controls").forEach((n) => { if (n.getAttribute("data-how") !== dev) n.remove(); });
      return c.textContent.replace(/\s+/g, " ").trim();
    },
    tip: () => ({ text: tip.text, t: tip.t, seen: Object.keys(tipsSeen) }),
    medals: () => Object.assign({}, medals),
    v9: () => ({ eraFrames, eraHit, kills: eraKillStats(), gates: gates.map((g) => ({ x: g.x, state: g.state, wave: g.wave.length, t: g.t })), tally: tally && Object.assign({}, tally), tallyBox: (tally && tally.t < TALLY.show ? tallyLayout(tally) : lastTallyBox), rearDone, dynSpawns, dynKilled, spawnCount: spawns.length, lock, camX }),
    showTally: (opts) => { tally = Object.assign({ t: 110, hit: false, killed: 10, of: 10, frac: 1, secs: 190, clear: 800, timeB: 400, noHit: 400, mult: 1, total: 1600, purge: true }, opts || {}); },
    skipTally,
    setMedalsRaw: (m) => { medals = Object.assign({}, m); },
    loadSaveRaw: (obj) => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(obj)); } catch (err) { /* ignore */ } },
    setEraFrames: (n) => { eraFrames = n | 0; },
    bladeHand: () => { const h = bladeHand(); const K = kaelDrawn; return { x: h.x, y: h.y, rot: h.rot, rest: h.rest, kx: K ? K.x - camX : null, ky: K ? K.y : null, dh: K ? K.dh : null, spr: K ? sprName(K.spr) : "" }; },
    killAll: () => { let n = 0; for (const e of enemies.slice()) { if (e.hp > 0 && e.deadT === 0 && !ROH.isSpecial(e.type)) { killEnemy(e); n++; } } return n; },
    killWave: () => { let n = 0; for (const g of gates) for (const e of g.wave.slice()) { if (e.hp > 0 && e.deadT === 0) { killEnemy(e); n++; } } return n; },
    gateT: (n) => { for (const g of gates) if (g.state === "active") g.t = n | 0; },
    slowmo: () => slowmo,
    boardName: (n) => cleanBoardName(n),
    plausible: (s, ms) => { const a = score; const b = runStartedAt; score = s; runStartedAt = Date.now() - ms; const ok = plausibleScore(); score = a; runStartedAt = b; return ok; },
    collectDaily: () => collectDaily(),
    setDailyClaim: (day) => {
      dailyClaimGmt = typeof day === "string" ? day.slice(0, 10) : "";
      persistSave();
      return dailyClaimGmt;
    },
    dumpHorse: () => dumpHorse(),
    die: () => { player.hp = 0; progress.currentHealth = 0; loseLife(); },
    clearFoes: () => {
      for (const e of enemies) {
        if (e.hp <= 0) continue;
        e.hp = 0;
        e.deadT = 1;
        e.vx = 0;
      }
    },
    chargeMount: () => { if (horse) horse.hp = horse.maxHp; },
    setLives: (n) => {
      player.lives = clamp(n, 1, MAX_LIVES);
      lifeDamaged = false;
    },
    era2: () => {
      hide(screens.title);
      hideAllPlay();
      resetLevel({ era: 2, keepLives: true });
      mode = "play";
    },
    era3: () => {
      hide(screens.title);
      hideAllPlay();
      resetLevel({ era: 3, keepLives: true });
      mode = "play";
    },
    era4: () => {
      hide(screens.title);
      hideAllPlay();
      resetLevel({ era: 4, keepLives: true });
      mode = "play";
    },
    era5: () => {
      hide(screens.title);
      hideAllPlay();
      cliffsCleared = true;
      resetLevel({ era: 5, keepLives: true });
      mode = "play";
    },
    era6: () => {
      hide(screens.title);
      hideAllPlay();
      resetLevel({ era: 6, keepLives: true });
      mode = "play";
    },
    era7: () => {
      hide(screens.title);
      hideAllPlay();
      resetLevel({ era: 7, keepLives: true });
      mode = "play";
    },
    smashNest: () => {
      const e = enemies.find((n) => n.type === "mgnest");
      if (e) killEnemy(e);
    },
    unlock: (n) => saveUnlock(n),
    poke: (s) => shots.push(s),
    spikeCannon: () => {
      const c = cannons.find((n) => !n.dead);
      if (c) breakCannon(c);
    },
    smashGate: () => {
      const e = enemies.find((n) => n.type === "gate");
      if (e) killEnemy(e);
    },
    mount: () => { if (horse) { horse.hp = horse.maxHp; horse.mountT = 0; horse.wreckT = 0; seatMount(); } },
    hold: () => { mode = "pause"; },
    step: () => {
      const was = mode;
      if (was !== "continue") mode = "play";
      update();
      if (was === "pause" && mode === "play") mode = "pause";
    },
    setCredits: (n) => { credits = Math.max(0, n | 0); persistSave(); refreshCredits(); return credits; },
    spawnCoins: (x, y, n) => spawnCoins(x, y, n),
    dropFrom: (type) => { const e = makeEnemy(type, player.x + 40); dropCreditsFrom(e); return coins.length; },
    rollDrops: (type, n) => { let t = 0; const e = { type }; for (let i = 0; i < n; i++) t += ROH.rollDrop(dropKind(e)); return t; },
    openShop: (tab) => openShop(mode === "title" ? "title" : mode, tab),
    tour: {
      start: () => coachStart(true),
      next: () => coachNext(),
      skip: () => coachEnd(true),
      state: () => ({ on: coach.on, i: coach.i, n: TOUR.length, done: tourDone(), last: coachEnd.last || "", title: (document.getElementById("coach-title") || {}).textContent, ls: (() => { try { return localStorage.getItem(TOUR_KEY); } catch (e) { return null; } })(), tip: !!(tipsSeen && tipsSeen.shopTour) }),
      reset: () => { try { localStorage.removeItem(TOUR_KEY); } catch (e) { /* ignore */ } delete tipsSeen.shopTour; persistSave(); },
      auto: () => { const w = navigator.webdriver; Object.defineProperty(navigator, "webdriver", { get: () => false, configurable: true }); coachMaybeAuto(); Object.defineProperty(navigator, "webdriver", { get: () => w, configurable: true }); return coach.on; },
    },
    gun: () => ({ shown: wpnShown, kick: wpnKick, equipT: wpnEquipT, fx: gunFx ? gunFx.p.length : -1, casings: gunFx ? gunFx.p.filter((p) => p.t === "c").length : 0, smoke: gunFx ? gunFx.p.filter((p) => p.t === "s").length : 0, art: !!ROH.GunArt, showcases: ROH.GunArt ? ROH.GunArt.liveCount() : 0 }),
    giveAmmo: (id, n) => { ownedAmmo[id] = (ownedAmmo[id] || 0) + (n | 0); if (!activeWeapon) activeWeapon = id; if (shopOpen()) renderShop(); return ownedAmmo[id]; },
    closeShop: () => closeShop(),
    buyPack: (id) => buyPack(id),
    buyWeapon: (id) => buyWeapon(id),
    buyMount: (id) => buyMount(id),
    rentCheck: (id) => rentBlock(ROH.mountById(id)),
    rotState: () => ({ held: rotHeld, want: rotWant, count: rotCount, eligible: rotEligible(), portrait: isPortraitView(), touch: isTouchDevice() }),
    rotResetSkip: () => { for (const k of Object.keys(rotSkip)) delete rotSkip[k]; },
    setRentalT: (n) => { if (rental) rental.t = n; return rental && rental.t; },
    forceBilling: (m) => window.ROHBilling && window.ROHBilling._forceMode(m),
    contTick: (n) => { for (let i = 0; i < (n || 1); i++) update(); return contT; },
    autoPause: () => autoPause(),
    openProfile: () => openProfile(),
    renderBoard: (v) => { renderBoard(v); show(screens.board); },
    noHelpEarned: (run) => noHelpEarned(run),
    checkAch: (won) => { checkRunAchievements(won); return Object.assign({}, achievements); },
    setRunStartEra: (n) => { runStartEra = n; },
    setScore: (n) => { score = n | 0; },
    clearAch: () => { achievements = {}; persistSave(); },
    // v7 hooks
    missions: () => (ROH.MISSIONS ? ROH.MISSIONS.today() : []),
    missionEv: (ev, n) => missionEv(ev, n),
    vols: () => ({ musicVol, sfxVol, muted, sfxBus: sfxBus ? +sfxBus.gain.value.toFixed(3) : null }),
    setVol: (which, pct) => setVolume(which, pct, true),
    askReview: (stub) => maybeAskReview(stub),
    reviewState: () => ({ reviewAsked, bosses: stats.bosses }),
    setBosses: (n) => { stats.bosses = n | 0; },
    resetReview: () => { reviewAsked = false; persistSave(); },
    starter: () => ({ starterBought, founder, enabled: !!ROH.STARTER_PACK_ENABLED }),
    cloudPayload: () => cloudPayload(),
    applyCloud: (p) => applyCloudPayload(p),
    cloudRestore: (code) => cloudRestore(code, true),
    cloudBackup: () => cloudBackup(),
    deleteData: () => deleteMyData(true),
    deleteMail: () => deleteMyData.lastMail || "",
    inRunSideways: () => inRunSideways(),
    paintDaily: () => paintDailyBox(),
    togglePause: () => togglePause(),
    winNow: () => { era = 7; addScore(2500); ending = true; setWinCopy(7); mode = "win"; recordRunEnd(); fillScoreScreens(); show(screens.win); checkRunAchievements(true); },
    saveName: (n) => saveProfileName(n),
    fire: () => { wpnTrigger = true; },
    liveApi: (p) => liveApi(p),
    lastError: () => readLastError(),
    dismount: () => dismountHorse(),
    drawH: () => footDrawH(),
    infantryH: () => eraInfantryDrawH(),
    mountH: (k) => mountDrawH(k),
    mountGap: (k) => mountParkGap(k),
    seat: () => riderSeat(),
    suggestName: () => makeFunName(),
    nameGate: () => ({
      open: nameGateOpen(),
      value: ((document.getElementById("name-gate-input") || {}).value || ""),
      msg: ((document.getElementById("name-gate-msg") || {}).textContent || ""),
      suggest: lastNameSuggest || "",
    }),
    requestBegin: (intro, era) => requestFirstRun(() => begin(!!intro, era)),
    acceptNameGate: () => acceptNameGate(),
    fillNameGate: (v) => {
      const inp = document.getElementById("name-gate-input");
      if (inp) inp.value = v == null ? "" : String(v);
    },
    wipeFoes: () => { enemies.length = 0; },
    seeTips: () => {
      ["duck", "aimGold", "aimRed", "aimRedDuck", "combo", "mega", "mount", "centurion", "parry", "bladeMount", "shopTour"].forEach((id) => { tipsSeen[id] = 1; });
      tip.t = 0;
      tip.text = "";
      floats.length = 0;
    },
    // v8 GT-17 hooks
    blades: () => ({ chrono: blades.chrono, infinite: blades.infinite, armed: blades.armed, drawn: bladeArmed(), stance: bladeStance(), melee: meleeNow(), legend: legendNow() }),
    setBlades: (o) => { blades = loadBlades(Object.assign({}, blades, o || {})); persistSave(); return blades; },
    equipBlade: (id) => equipBlade(id),
    toggleBlade: () => toggleBlade(),
    runUsedGun: () => runUsedGun,
    setRunUsedGun: (v) => { runUsedGun = !!v; },
    setDiffRaw: (d) => { if (DIFF[d]) difficulty = d; },
    spec: () => { const sp = player.attacking ? currentSpec() : null; return sp && { dmg: sp.dmg, range: sp.range, special: sp.special || "", blade: sp.blade || "", dash: !!sp.dash, shot: !!sp.shot }; },
    feel: () => ({ hitstop, kind: player.kind, combo: player.combo, vx: +player.vx.toFixed(2), x: +player.x.toFixed(1), invuln: player.invuln, slowmo, swingId: player.swingId }),
    foes: () => enemies.filter((e) => e.hp > 0 && e.deadT === 0).map((e) => ({ type: e.type, x: +e.x.toFixed(1), hp: e.hp, hurtT: e.hurtT, hurtMax: e.hurtMax || 0, vx: +(e.vx || 0).toFixed(2), state: e.state })),
    spawnFoe: (type, dx) => { const e = makeEnemy(type, player.x + (dx == null ? 30 : dx)); enemies.push(e); return enemies.length; },
    lazySprites: () => ({ loaded: Object.keys(FILES).filter((k) => SPR[k]).length, total: Object.keys(FILES).length, pending: lazy.pending, streamed: lazy.streamed, missingEra: (n) => missingFor(n) }),
    streamWait: () => streamRest().then(() => true),
    warpTo: (n) => startWarp(n),
    muzzles: () => gunMuzzles().map((m) => ({ x: +m.x.toFixed(1), y: +m.y.toFixed(1) })),
  };

  loadAll()
    .then(() => {
      player.lives = loadSave();
      refreshEraSelect();
      refreshTitleEra();
      refreshMuteButtons();
      refreshDiff();
      refreshKeys();
      refreshCredits();
      if (window.ROHBilling) window.ROHBilling.init();
      pullTether();
      // Cloud save probes lazily (Profile open, or the first backup), never on every launch.
      if (ROH.cloud) ROH.cloud.init({ api: liveApi("/api/cloudsave"), getSave: cloudPayload, probe: false, quiet: isLocalPreview() });
      if (ROH.promo) ROH.promo.init({
        api: liveApi("/api/redeem"),
        getPlayerId: () => ensurePlayerId(),
        grant: (n) => { addCredits(n); bumpWallet(); persistSave({ flush: true }); if (shopOpen()) renderShop(); sfx("life"); },
      });
      // v9: the daily box waits for the update check (native only; the web resolves at once, offline
      // fails open within the 4 s timeout) and for LATER if an update was offered.
      setTimeout(streamRest, 400);
      const updCheck = ROH.updates ? ROH.updates.check() : null;
      if (ROH.updates && typeof ROH.updates.onLater === "function") ROH.updates.onLater(() => maybeClaimDaily());
      hide(screens.load);
      Promise.resolve(updCheck).catch(() => null).then(() => maybeClaimDaily());
      bindTouch();
      layoutStage();
      refreshHapticsButton();
      window.addEventListener("resize", layoutStage);
      window.addEventListener("orientationchange", layoutStage);
      if (window.visualViewport) {
        window.visualViewport.addEventListener("resize", layoutStage);
        window.visualViewport.addEventListener("scroll", layoutStage);
      }
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) autoPause();
      });
      window.addEventListener("blur", () => {
        if (document.hidden || !isLocalPreview()) autoPause();
      });
      window.addEventListener("pagehide", autoPause);
      try {
        const capApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
        if (isNativeApp() && capApp && typeof capApp.addListener === "function") {
          capApp.addListener("pause", () => autoPause());
          capApp.addListener("appStateChange", (st) => {
            if (st && st.isActive === false) { autoPause(); if (ROH.cloud) ROH.cloud.flush(); }
            else if (st && st.isActive && ROH.updates) ROH.updates.onResume();
          });
        }
      } catch (err) { /* plugin optional */ }
      if (!devTools()) {
        const dbg = document.getElementById("rpg-debug");
        if (dbg) dbg.remove();
      }
      window.addEventListener("pointerdown", unlockAudio, true);
      window.addEventListener("keydown", unlockAudio, true);
      if ("ontouchstart" in window || navigator.maxTouchPoints > 0) {
        document.getElementById("stage").classList.add("show-touch");
      }
      if (window.ROHWings && window.ROHWings.boot) window.ROHWings.boot();
      requestAnimationFrame(loop);
    })
    .catch((err) => {
      console.error(err);
      screens.load.querySelector(".load-txt").textContent = "TETHER FAILED — reload";
    });
})();
