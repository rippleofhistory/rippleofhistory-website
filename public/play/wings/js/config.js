/**
 * Wings of WW2 — tunables for the eight-sortie campaign.
 * Scroll speed, fire rate, drop rate, and the difficulty curve live here
 * so the feel can be locked before a stage is lifted into another game.
 *
 * Sprite files are nose-up. Enemy drawing rotates them onto their heading.
 */
(function (WOW) {
  WOW.W = 480;
  WOW.H = 720;
  WOW.SCALE = 2;

  /*
   * Dev flag. Test hooks (window.__wow, __WOW_HALT, __WOW_FORCE_TURN) only
   * exist on localhost / 127.0.0.1 or with ?dev=1, never on a public deploy.
   */
  WOW.DEV = (function () {
    try {
      if (window.__WOW_FORCE_PROD) return false;
      const host = location.hostname;
      return host === 'localhost' || host === '127.0.0.1' || /[?&]dev=1\b/.test(location.search);
    } catch (err) {
      return false;
    }
  })();

  /* Phone-sized touch screen. Touch laptops stay on the desktop rules. */
  WOW.isPhone = function () {
    try {
      const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      return !!coarse && Math.min(screen.width, screen.height) < 600;
    } catch (err) {
      return false;
    }
  };

  /* Short haptic pulse on Android (iOS Safari ignores vibrate). Off while muted. */
  WOW.buzz = function (ms) {
    try {
      if (WOW.audio && WOW.audio.muted) return;
      if (navigator.vibrate) navigator.vibrate(ms);
    } catch (err) { /* unsupported */ }
  };

  /* Seconds an end screen ignores taps, so a dying thumb does not skip it. */
  WOW.END_GRACE = 0.5;

  WOW.PLAYER = {
    speed: 280,
    focus: 118,
    hitR: 8,
    lives: 3,
    bombs: 2,
    drawW: 96,
    /* Top of the play lane. Keeps the fighter out of the spawn row. */
    minY: 250,
  };

  /* Permanent ladder. A crate past rockets arms the timed heavy cannon. */
  WOW.WEAPONS = [
    { name: 'MACHINE GUNS', rate: 0.115, kind: 'single' },
    { name: 'TWIN GUNS', rate: 0.105, kind: 'dual' },
    { name: 'SPREAD SHOT', rate: 0.12, kind: 'spread' },
    { name: 'WING PODS', rate: 0.10, kind: 'pods' },
    { name: 'ROCKETS', rate: 0.30, kind: 'rockets' },
  ];

  /* White Cliffs: chalk lip, and the sea lane the fighter may not cross. */
  WOW.CLIFF_LIP = 112;
  WOW.CLIFF_LANE = 164;

  WOW.LASER_TIME = 7.5;
  WOW.LASER_DPS = 26;
  WOW.SHOT_SPEED = 660;

  WOW.SCROLL = {
    foam: 34,
    island: 48,
    cloud: 76,
  };

  /* Vertical parallax. Far is the ground. High wisps cross the planes. */
  WOW.PARALLAX = {
    base: 52,
    far: 1,
    mid: 1.6,
    high: 2.5,
  };

  WOW.SCORE = {
    fighter: 100,
    sweeper: 150,
    diver: 150,
    elite: 400,
    bomber: 700,
    boss: 3000,
    crate: 50,
    graze: 10,
    tank: 280,
    torpedo: 1000,
    medal: 400,
  };

  /* A kill inside this window steps the score multiplier, up to 5x. */
  WOW.COMBO_WINDOW = 2.5;

  /* Seconds to fill the escort bar, and how long the fighters stay. */
  WOW.ESCORT_FILL = 13;
  WOW.ESCORT_TIME = 8;

  /* Per-sortie aircraft. Mission locks (fortress, thunderbolt, the Bismarck Swordfish) live here. */
  WOW.CRAFT = {
    spitfire: { id: 'spitfire', sprite: 'player', speed: 280, focus: 118, hitR: 8, drawW: 96, minY: 250, edge: 20 },
    fortress: { id: 'fortress', sprite: 'b17', speed: 164, focus: 86, hitR: 14, drawW: 210, minY: 292, edge: 36 },
    thunderbolt: { id: 'thunderbolt', sprite: 'p47', speed: 248, focus: 108, hitR: 10, drawW: 108, minY: 250, edge: 24 },
    swordfish: { id: 'swordfish', sprite: 'player', speed: 150, focus: 90, hitR: 12, drawW: 120, minY: 70, edge: 28 },
    /* Midway: the island's Marine fighters and the carrier air groups flew the F4F, not Spitfires or P-38s. */
    wildcat: { id: 'wildcat', sprite: 'wildcat', speed: 262, focus: 112, hitR: 9, drawW: 100, minY: 250, edge: 22 },
  };

  /* Shown on the sortie card when a mission swaps out the aircraft you picked. */
  WOW.CRAFT_NAMES = {
    fortress: 'B-17 FLYING FORTRESS',
    thunderbolt: 'P-47 THUNDERBOLT',
    swordfish: 'FAIREY SWORDFISH',
    wildcat: 'F4F WILDCAT',
    spitfire: 'SPITFIRE MK I',
    lightning: 'P-38 LIGHTNING',
  };

  /* Title-screen pick. hp is hits the airframe can take before a life is lost. */
  WOW.PLANES = [
    {
      id: 'spitfire', name: 'SPITFIRE MK I', note: '8 × .303 BROWNING',
      speed: 340, focus: 160, hp: 1, kind: 'dual', rate: 0.068, dmg: 1,
      sprite: 'player', drawW: 96, hitR: 8, minY: 250, edge: 20,
    },
    {
      id: 'lightning', name: 'P-38 LIGHTNING', note: '20MM HISPANO + 4 × .50',
      speed: 255, focus: 118, hp: 3, kind: 'cannon', rate: 0.16, dmg: 2,
      sprite: 'lightning', drawW: 112, hitR: 11, minY: 250, edge: 28,
    },
    {
      id: 'swordfish', name: 'SWORDFISH', note: 'RP-3 ROCKETS',
      speed: 188, focus: 96, hp: 1, kind: 'rockets', rate: 0.5, dmg: 6, shipBonus: 1.4,
      sprite: 'swordfish', drawW: 118, hitR: 12, minY: 250, edge: 26,
    },
  ];

  /* Enemy bodies. drop is the random crate chance. forceDrop on a spawn ignores this. */
  WOW.ENEMIES = {
    fighter: { sprite: 'fw190', w: 78, hp: 1, r: 14, score: 100, drop: 0.2, vy: 112, shoot: 0, pattern: 'straight' },
    sweeper: { sprite: 'fw190', w: 78, hp: 2, r: 14, score: 150, drop: 0.24, vy: 40, shoot: 1.65, pattern: 'sweep', shot: 'down' },
    diver: { sprite: 'bf109', w: 76, hp: 1, r: 13, score: 150, drop: 0.16, vy: 48, shoot: 0, pattern: 'dive' },
    elite: { sprite: 'bf109', w: 92, hp: 20, r: 16, score: 400, drop: 0.72, vy: 70, shoot: 0.9, pattern: 'weave', shot: 'aimed' },
    bomber: { sprite: 'bomber', w: 176, hp: 52, r: 32, score: 700, drop: 0.8, vy: 46, shoot: 1.2, pattern: 'cruise', shot: 'fan' },
    gun: { sprite: '', w: 28, hp: 12, r: 13, score: 220, drop: 0.45, vy: 42, shoot: 1.35, pattern: 'gun', shot: 'across', name: 'FLAK' },
    boss: { sprite: 'bomber', w: 228, hp: 460, r: 50, score: 3000, drop: 1, vy: 36, shoot: 0, pattern: 'boss', shot: 'boss', name: 'JU 88', boss: true },
    boss2: { sprite: 'he111', w: 240, hp: 520, r: 52, score: 3500, drop: 1, vy: 36, shoot: 0, pattern: 'boss2', shot: 'boss', name: 'HE 111', boss: true },
    ace: { sprite: 'fw190', w: 112, hp: 280, r: 18, score: 2500, drop: 1, vy: 50, shoot: 0, pattern: 'ace', name: 'FW 190', boss: true },
    /* One boss per theatre. surface bosses sit on the ground or sea: no altitude shadow, no ramming. */
    carrier: { sprite: 'carrier', w: 64, hp: 640, r: 24, span: 168, score: 4000, drop: 1, vy: 30, shoot: 0, pattern: 'carrier', name: 'AKAGI', boss: true, surface: true },
    zerstorer: { sprite: 'bf110', w: 150, hp: 360, r: 34, score: 3500, drop: 1, vy: 40, shoot: 0, pattern: 'zerstorer', name: 'BF 110 ROCKETS', boss: true },
    battery: { sprite: '', w: 150, hp: 520, r: 30, span: 52, score: 3500, drop: 1, vy: 40, shoot: 0, pattern: 'battery', name: 'ATLANTIC WALL CASEMATE', boss: true, surface: true },
    kingtiger: { sprite: 'tank', w: 104, hp: 380, r: 32, score: 3500, drop: 1, vy: 36, shoot: 0, pattern: 'kingtiger', name: 'TIGER II', boss: true, surface: true },
    jet: { sprite: 'me262', w: 116, hp: 420, r: 22, score: 4000, drop: 1, vy: 60, shoot: 0, pattern: 'jet', name: 'ME 262', boss: true },
  };

  /* Per-sortie enemy skins: 1940 skies get the Bf 109E and Ju 87, Midway gets the Kido Butai air groups. */
  const SKIES_1940 = {
    fighter: { sprite: 'bf109' },
    sweeper: { sprite: 'bf109' },
    diver: { sprite: 'ju87', w: 84 },
  };
  const KIDO_BUTAI = {
    fighter: { sprite: 'zero' },
    sweeper: { sprite: 'zero' },
    diver: { sprite: 'val', w: 82 },
    elite: { sprite: 'zero', w: 96 },
    bomber: { sprite: 'kate', w: 128, r: 26 },
  };

  /**
   * Eight sorties. Dunkirk and the White Cliffs stay first. Midway follows
   * Bismarck, Normandy sits before the Bulge, Germany is last. A clear carries
   * score, lives, weapon tier, and bombs. WOW.LEVEL is the sortie
   * currently being flown. card is the one-line theater title.
   */
  WOW.LEVELS = [
    {
      id: 'channel-patrol',
      name: 'DUNKIRK',
      short: 'DUNKIRK',
      card: 'DUNKIRK — MAY 1940',
      clear: 'BEACH HELD',
      nextHint: 'ENTER  THE WHITE CLIFFS',
      scenery: 'dunkirk',
      skins: SKIES_1940,
      bossBanner: 'JU 88 INBOUND',
      bossType: 'boss',
      events: [
        { t: 1.1, kind: 'vform', drop: 'lead' },
        { t: 7.2, kind: 'line', n: 4 },
        { t: 12.4, kind: 'side', side: 'left', n: 3 },
        { t: 14.6, kind: 'side', side: 'right', n: 3 },
        { t: 19.2, kind: 'divers', n: 4 },
        { t: 25.0, kind: 'bomber', drop: true },
        { t: 30.0, kind: 'vform' },
        { t: 35.5, kind: 'elite', drop: true },
        { t: 39.0, kind: 'side', side: 'left', n: 3 },
        { t: 41.2, kind: 'divers', n: 3 },
        { t: 46.0, kind: 'dense' },
        { t: 58.0, kind: 'boss' },
      ],
    },
    {
      id: 'white-cliffs',
      name: 'THE WHITE CLIFFS',
      short: 'CLIFFS',
      card: 'BATTLE OF BRITAIN — SUMMER 1940',
      clear: 'COAST CLEAR',
      nextHint: 'ENTER  BISMARCK',
      scenery: 'cliffs',
      skins: SKIES_1940,
      bossBanner: 'HE 111 INBOUND',
      bossType: 'boss2',
      events: [
        { t: 1.2, kind: 'divers', n: 3 },
        { t: 6.4, kind: 'flak', drop: true },
        { t: 12.0, kind: 'line', n: 4 },
        { t: 17.2, kind: 'pincer' },
        { t: 23.0, kind: 'vform', drop: 'lead' },
        { t: 29.5, kind: 'bomber', drop: true },
        { t: 36.0, kind: 'flak' },
        { t: 41.0, kind: 'elite', drop: true },
        { t: 46.5, kind: 'side', side: 'left', n: 3 },
        { t: 48.6, kind: 'side', side: 'right', n: 3 },
        { t: 55.0, kind: 'dense' },
        { t: 68.0, kind: 'boss' },
      ],
    },
    {
      id: 'bismarck',
      name: 'BISMARCK',
      short: 'SWORD',
      card: 'BISMARCK — 26 MAY 1941',
      clear: 'RUDDER JAMMED',
      nextHint: 'ENTER  MIDWAY',
      scenery: 'atlantic',
      side: true,
      craft: 'swordfish',
      bossBanner: 'BISMARCK',
      events: [],
    },
    {
      id: 'midway',
      name: 'MIDWAY',
      short: 'MIDWAY',
      card: 'MIDWAY — JUNE 1942',
      clear: 'FOUR CARRIERS SUNK',
      nextHint: 'ENTER  SCHWEINFURT',
      scenery: 'sea',
      craft: 'wildcat',
      skins: KIDO_BUTAI,
      bossBanner: 'KIDO BUTAI — AKAGI',
      bossType: 'carrier',
      events: [
        { t: 1.0, kind: 'vform', drop: 'lead' },
        { t: 6.5, kind: 'line', n: 5 },
        { t: 12.0, kind: 'divers', n: 4 },
        { t: 18.0, kind: 'side', side: 'left', n: 3 },
        { t: 20.2, kind: 'side', side: 'right', n: 3 },
        { t: 26.0, kind: 'bomber', drop: true },
        { t: 32.0, kind: 'pincer' },
        { t: 38.0, kind: 'elite', drop: true },
        { t: 44.0, kind: 'dense' },
        { t: 52.0, kind: 'vform' },
        { t: 60.0, kind: 'boss' },
      ],
    },
    {
      id: 'schweinfurt',
      name: 'SCHWEINFURT',
      short: 'FORTRESS',
      card: 'SCHWEINFURT — OCTOBER 1943',
      clear: 'TARGET HIT',
      nextHint: 'ENTER  NORMANDY',
      scenery: 'reich',
      craft: 'fortress',
      escort: true,
      /* The P-47s turned back near the German border for lack of range; the target leg was unescorted. */
      escortUntil: 30,
      flakEvery: 0.95,
      cap: 14,
      bossBanner: 'ZERSTÖRER — ROCKETS',
      bossType: 'zerstorer',
      events: [
        { t: 1.0, kind: 'line', n: 5 },
        { t: 4.0, kind: 'flak' },
        { t: 6.2, kind: 'divers', n: 5 },
        { t: 10.0, kind: 'pincer' },
        { t: 13.5, kind: 'side', side: 'left', n: 4 },
        { t: 15.6, kind: 'side', side: 'right', n: 4 },
        { t: 19.5, kind: 'vform', drop: 'lead' },
        { t: 24.0, kind: 'flak' },
        { t: 26.5, kind: 'elite', drop: true },
        { t: 31.5, kind: 'dense' },
        { t: 37.0, kind: 'divers', n: 4 },
        { t: 41.0, kind: 'side', side: 'left', n: 4 },
        { t: 43.0, kind: 'side', side: 'right', n: 4 },
        { t: 48.0, kind: 'bomber', drop: true },
        { t: 54.0, kind: 'dense' },
        { t: 60.0, kind: 'elite' },
        { t: 68.0, kind: 'boss' },
      ],
    },
    {
      id: 'normandy',
      name: 'NORMANDY',
      short: 'NORMANDY',
      card: 'NORMANDY — JUNE 1944',
      clear: 'BEACH TAKEN',
      nextHint: 'ENTER  THE BULGE',
      scenery: 'normandy',
      armor: true,
      bossBanner: 'ATLANTIC WALL',
      bossType: 'battery',
      events: [
        { t: 1.2, kind: 'armor', n: 2 },
        { t: 3.0, kind: 'line', n: 4 },
        { t: 8.0, kind: 'vform' },
        { t: 14.0, kind: 'armor', n: 3 },
        { t: 18.0, kind: 'divers', n: 4 },
        { t: 24.0, kind: 'bomber', drop: true },
        { t: 30.0, kind: 'pincer' },
        { t: 36.0, kind: 'elite', drop: true },
        { t: 42.0, kind: 'armor', n: 3 },
        { t: 48.0, kind: 'dense' },
        { t: 58.0, kind: 'boss' },
      ],
    },
    {
      id: 'bulge',
      name: 'BATTLE OF THE BULGE',
      short: 'BULGE',
      card: 'THE ARDENNES — DECEMBER 1944',
      clear: 'ARDENNES CLEAR',
      nextHint: 'ENTER  GERMANY',
      scenery: 'forest',
      craft: 'thunderbolt',
      armor: true,
      flakEvery: 1.7,
      cap: 12,
      bossBanner: 'KÖNIGSTIGER',
      bossType: 'kingtiger',
      events: [
        { t: 1.2, kind: 'armor', n: 3 },
        { t: 3.2, kind: 'line', n: 4 },
        { t: 8.0, kind: 'armor', n: 2 },
        { t: 10.5, kind: 'divers', n: 4 },
        { t: 15.0, kind: 'flak' },
        { t: 18.5, kind: 'pincer' },
        { t: 23.5, kind: 'armor', n: 4 },
        { t: 28.0, kind: 'elite', drop: true },
        { t: 33.5, kind: 'side', side: 'left', n: 3 },
        { t: 35.6, kind: 'side', side: 'right', n: 3 },
        { t: 41.0, kind: 'armor', n: 3 },
        { t: 46.0, kind: 'dense' },
        { t: 53.0, kind: 'vform' },
        { t: 59.0, kind: 'armor', n: 4 },
        { t: 67.0, kind: 'boss' },
      ],
    },
    {
      id: 'germany',
      name: 'GERMANY',
      short: 'GERMANY',
      card: 'GERMANY — APRIL 1945',
      clear: 'REICH CLEAR',
      nextHint: 'ENTER TO FLY AGAIN',
      scenery: 'forest',
      craft: 'thunderbolt',
      armor: true,
      flakEvery: 1.2,
      cap: 14,
      bossBanner: 'ME 262 — JET ALARM',
      bossType: 'jet',
      events: [
        { t: 1.0, kind: 'armor', n: 4 },
        { t: 2.8, kind: 'divers', n: 4 },
        { t: 6.5, kind: 'line', n: 5 },
        { t: 11.0, kind: 'armor', n: 3 },
        { t: 14.5, kind: 'pincer' },
        { t: 18.0, kind: 'flak' },
        { t: 22.0, kind: 'elite', drop: true },
        { t: 27.0, kind: 'armor', n: 4 },
        { t: 32.0, kind: 'dense' },
        { t: 38.0, kind: 'side', side: 'left', n: 4 },
        { t: 40.2, kind: 'side', side: 'right', n: 4 },
        { t: 45.5, kind: 'bomber', drop: true },
        { t: 51.0, kind: 'armor', n: 5 },
        { t: 57.0, kind: 'vform' },
        { t: 63.0, kind: 'dense' },
        { t: 72.0, kind: 'boss' },
      ],
    },
  ];
  WOW.LEVEL = WOW.LEVELS[0];

  WOW.clamp = function (v, a, b) {
    return Math.max(a, Math.min(b, v));
  };

  WOW.len = function (x, y) {
    return Math.hypot(x, y) || 1;
  };

  WOW.hit = function (ax, ay, ar, bx, by, br) {
    const dx = ax - bx;
    const dy = ay - by;
    const r = ar + br;
    return dx * dx + dy * dy < r * r;
  };
})(window.WOW = window.WOW || {});
