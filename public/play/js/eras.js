(() => {
  "use strict";
  const R = (window.ROH = window.ROH || {});

  R.ERA_LABEL = ["", "ERA I  ·  ALEXANDER", "ERA II  ·  ROME", "ERA III  ·  KNIGHTS", "ERA IV  ·  NAPOLEON", "ERA V  ·  WORLD WAR II", "ERA VI  ·  VIETNAM", "ERA VII  ·  TODAY"];

  R.WEAPONS = {
    light: {
      1: [
        { wu: 4, act: 8, rec: 10, dmg: 8, kb: 2.6, range: 30, lift: 0 },
        { wu: 3, act: 8, rec: 12, dmg: 11, kb: 3.2, range: 34, lift: 0 },
        { wu: 7, act: 12, rec: 18, dmg: 22, kb: 6.2, range: 42, lift: -3.2, tall: 40, overhead: true },
      ],
      2: [
        { wu: 3, act: 6, rec: 8, dmg: 7, kb: 2.0, range: 24, lift: 0 },
        { wu: 2, act: 6, rec: 9, dmg: 9, kb: 2.4, range: 26, lift: 0 },
        { wu: 6, act: 10, rec: 16, dmg: 18, kb: 5.4, range: 32, lift: -2.8, tall: 36, overhead: true },
      ],
      3: [
        { wu: 4, act: 8, rec: 10, dmg: 9, kb: 2.8, range: 36, lift: 0 },
        { wu: 4, act: 8, rec: 12, dmg: 12, kb: 3.4, range: 40, lift: 0 },
        { wu: 7, act: 12, rec: 18, dmg: 24, kb: 6.4, range: 48, lift: -3.0, tall: 42, overhead: true },
      ],
      4: [
        { wu: 8, act: 5, rec: 14, dmg: 14, kb: 2.2, range: 480, lift: 0, shot: true },
        { wu: 7, act: 5, rec: 12, dmg: 16, kb: 2.4, range: 480, lift: 0, shot: true },
        { wu: 8, act: 5, rec: 14, dmg: 18, kb: 2.6, range: 480, lift: 0, shot: true },
      ],
      5: [
        { wu: 6, act: 4, rec: 10, dmg: 16, kb: 2.4, range: 480, lift: 0, shot: true },
        { wu: 5, act: 4, rec: 10, dmg: 18, kb: 2.6, range: 480, lift: 0, shot: true },
        { wu: 6, act: 4, rec: 12, dmg: 20, kb: 2.8, range: 480, lift: 0, shot: true },
      ],
      6: [
        { wu: 5, act: 4, rec: 9, dmg: 15, kb: 2.3, range: 480, lift: 0, shot: true },
        { wu: 4, act: 4, rec: 8, dmg: 17, kb: 2.5, range: 480, lift: 0, shot: true },
        { wu: 5, act: 4, rec: 10, dmg: 19, kb: 2.7, range: 480, lift: 0, shot: true, burst: true },
      ],
      7: [
        { wu: 4, act: 4, rec: 8, dmg: 12, kb: 2.0, range: 480, lift: 0, shot: true },
        { wu: 3, act: 4, rec: 7, dmg: 13, kb: 2.1, range: 480, lift: 0, shot: true },
        { wu: 4, act: 5, rec: 8, dmg: 15, kb: 2.4, range: 480, lift: 0, shot: true, burst: true },
      ],
    },
    heavy: {
      1: { wu: 9, act: 10, rec: 18, dmg: 22, kb: 5.6, range: 52, lift: 0, cd: 78 },
      2: { wu: 6, act: 8, rec: 14, dmg: 16, kb: 4.8, range: 36, lift: 0, cd: 64, stun: 90 },
      3: { wu: 8, act: 12, rec: 18, dmg: 24, kb: 6.2, range: 62, lift: -1.2, cd: 84, tall: 36 },
      4: { wu: 10, act: 6, rec: 18, dmg: 8, kb: 3.2, range: 220, lift: 0, cd: 72, shot: true, shotgun: true, pellets: 6 },
      5: { wu: 14, act: 8, rec: 20, dmg: 42, kb: 5.2, range: 480, lift: 0, cd: 86, shot: true, bazooka: true },
      6: { wu: 13, act: 8, rec: 18, dmg: 40, kb: 5.0, range: 480, lift: 0, cd: 82, shot: true, bazooka: true },
      7: { wu: 8, act: 6, rec: 16, dmg: 9, kb: 3.4, range: 200, lift: 0, cd: 68, shot: true, shotgun: true, pellets: 6 },
    },
    mega: {
      1: { wu: 10, act: 14, rec: 22, dmg: 42, kb: 8.2, range: 62, lift: -3.6, tall: 52, overhead: true, mega: true, cd: 96 },
      2: { wu: 8, act: 12, rec: 20, dmg: 34, kb: 7.4, range: 48, lift: -2.4, tall: 40, mega: true, stun: 110, cd: 88 },
      3: { wu: 10, act: 16, rec: 22, dmg: 46, kb: 8.6, range: 72, lift: -3.2, tall: 48, overhead: true, mega: true, cd: 100 },
      4: { wu: 12, act: 8, rec: 22, dmg: 46, kb: 6.0, range: 480, lift: 0, shot: true, bazooka: true, mega: true, cd: 100 },
      5: { wu: 16, act: 8, rec: 22, dmg: 58, kb: 6.4, range: 480, lift: 0, shot: true, bazooka: true, mega: true, cd: 110 },
      6: { wu: 14, act: 8, rec: 20, dmg: 52, kb: 6.0, range: 480, lift: 0, shot: true, bazooka: true, mega: true, cd: 104 },
      7: { wu: 12, act: 8, rec: 20, dmg: 54, kb: 6.2, range: 480, lift: 0, shot: true, bazooka: true, mega: true, cd: 104 },
    },
  };

  // v8 (GT-17): legendary blades. Earned, never sold. ~1.55x / ~2.0x the Era III sword.
  // "special" replaces MEGA (Light, Light, Heavy) while the blade is armed.
  R.BLADES = {
    basic: { id: "basic", name: "BASIC BLADE", sub: "ALWAYS YOURS" },
    chrono: {
      id: "chrono", name: "CHRONOBLADE", sub: "EARN ON HARD", call: "IAI",
      light: [
        { wu: 4, act: 8, rec: 9, dmg: 14, kb: 3.6, range: 46, lift: 0, blade: "chrono" },
        { wu: 3, act: 8, rec: 10, dmg: 18, kb: 4.2, range: 50, lift: 0, blade: "chrono" },
        { wu: 6, act: 12, rec: 16, dmg: 36, kb: 7.6, range: 58, lift: -3.2, tall: 44, overhead: true, blade: "chrono" },
      ],
      heavy: { wu: 7, act: 12, rec: 16, dmg: 38, kb: 7.4, range: 72, lift: -1.2, cd: 80, tall: 38, blade: "chrono" },
      special: { wu: 8, act: 14, rec: 16, dmg: 70, kb: 9.6, range: 96, lift: -2.6, tall: 52, overhead: true, mega: true, cd: 240, special: "iai", blade: "chrono" },
    },
    infinite: {
      id: "infinite", name: "INFINITE BLADE", sub: "EARN ON INSANE", call: "TIME CUT",
      light: [
        { wu: 3, act: 8, rec: 9, dmg: 18, kb: 4.0, range: 50, lift: 0, blade: "infinite" },
        { wu: 3, act: 8, rec: 10, dmg: 24, kb: 4.6, range: 54, lift: 0, blade: "infinite" },
        { wu: 5, act: 12, rec: 15, dmg: 48, kb: 8.2, range: 62, lift: -3.4, tall: 46, overhead: true, blade: "infinite" },
      ],
      heavy: { wu: 6, act: 12, rec: 15, dmg: 52, kb: 8.0, range: 78, lift: -1.4, cd: 76, tall: 40, blade: "infinite" },
      // three slashes of ~37 (about 110 in all) while foes are slowed
      special: { wu: 7, act: 18, rec: 18, dmg: 37, kb: 6.4, range: 104, lift: -2.2, tall: 56, overhead: true, mega: true, cd: 360, special: "timecut", hits: 3, blade: "infinite" },
    },
  };
  R.bladeById = function (id) { return R.BLADES[id] || null; };

  R.AQUA = { x: 1480, w: 700, y: 148 };
  R.AQUA_STEPS = [{ x: 1410, w: 72, y: 188 }];
  R.GATE_X = 1680;
  R.HALL = { left: 4480, right: 5280 };
  R.CART_X = 1960;
  R.COURT = { left: 4480, right: 5280 };
  R.NEST_X = 1680;
  R.RIFT_X = 2480;
  R.JEEP_X = 1980;
  R.TANK_X = 1980;
  R.NEST_RUBBLE = [
    { x: 1490, w: 90, y: 192 },
    { x: 1570, w: 240, y: 170 },
  ];

  R.lightMoves = function (era) {
    return R.WEAPONS.light[era] || R.WEAPONS.light[1];
  };
  R.heavyMove = function (era) {
    return R.WEAPONS.heavy[era] || R.WEAPONS.heavy[1];
  };
  R.megaMove = function (era) {
    return R.WEAPONS.mega[era] || R.WEAPONS.mega[1];
  };

  function spawn(W, list) {
    list.forEach(([x, type], i) => W.spawns.push({ x, type, i, done: false }));
  }

  function ledge(W, p) {
    const L = { x: p.x, w: p.w, y: p.y, kind: p.kind || "stone" };
    if (p.fragile) { L.fragile = true; L.shakeT = 0; L.fall = 0; L.gone = false; }
    if (p.moveAmp) { L.ox = p.x; L.moveAmp = p.moveAmp; L.moveSpd = p.moveSpd || 0.025; L.lastX = p.x; }
    W.ledges.push(L);
  }

  function crossing(W, pitX, pitW, platforms) {
    W.pits.push({ x: pitX, w: pitW });
    platforms.forEach((p) => ledge(W, p));
  }

  function hops(W, x, n, pitW, land) {
    const w = Math.min(pitW, 64);
    const gap = n > 1 ? Math.max(land, 56) : land;
    for (let i = 0; i < n; i++) W.pits.push({ x: x + i * (w + gap), w });
  }

  function hill(W, x, w, rise) {
    if (!W.slopes) return;
    W.slopes.push({ x, w, rise });
  }

  function placeCover(W, xs, kind) {
    xs.forEach((x) => W.covers.push({ x: x - 26, y: W.GROUND - 36, w: 52, h: 36, kind }));
  }

  // GT-25 v9: soft arena gates (lock until the wave dies) and the grunt / shooter types each era uses
  // for gate waves, Hard/Insane extras and the rear ambush. Gate x sits on flat ground: no pit in [x-200, x+260].
  R.SOFT_GATES = {
    1: [700, 3300],
    2: [900, 3100],
    3: [700, 3600],
    4: [800, 3400],
    5: [700, 2900],
    6: [650, 2800],
    7: [800, 3600],
  };
  R.ERA_FOES = {
    1: { melee: "spear", ranged: "slinger" },
    2: { melee: "legionary", ranged: "pilum" },
    3: { melee: "manatarms", ranged: "crossbow" },
    4: { melee: "lancer", ranged: "lineinf" },
    5: { melee: "duneinf", ranged: "sniper", late: { melee: "raptor", ranged: "raptor" } },
    6: { melee: "nva", ranged: "vc" },
    7: { melee: "modinf", ranged: "marksman" },
  };
  R.foesAt = function (era, x) {
    const f = R.ERA_FOES[era] || R.ERA_FOES[1];
    if (f.late && R.RIFT_X != null && x >= R.RIFT_X) return f.late;
    return f;
  };

  R.applyEra = function (n, W) {
    const G = W.GROUND;
    if (n === 2) {
      W.banner = { text: "ERA II  ROME", t: 160 };
      W.villaX = 2860;
      R.AQUA_STEPS.forEach((s) => W.ledges.push({ x: s.x, w: s.w, y: s.y }));
      W.ledges.push({ x: R.AQUA.x, w: R.AQUA.w, y: R.AQUA.y });
      W.flags.push({ x: 380, y: G, on: false });
      W.flags.push({ x: W.villaX + 40, y: G, on: false });
      W.pickups.push({ type: "plus", x: 920, y: G - 18, taken: false });
      W.pickups.push({ type: "plus", x: R.AQUA.x + 220, y: R.AQUA.y - 18, taken: false });
      W.pickups.push({ type: "hourglass", x: 3320, y: G - 20, taken: false });
      W.pickups.push({ type: "plus", x: 3880, y: G - 18, taken: false });
      W.horse = { x: 0, y: G, hp: 0, maxHp: 80, facing: 1, mounted: false, alive: false, shrineX: 0, kind: 2 };
      hops(W, 2208, 1, 64, 0);
      crossing(W, 2680, 160, [
        { x: 2692, w: 48, y: 192, kind: "brick" },
        { x: 2754, w: 44, y: 168, kind: "brick", moveAmp: 16, moveSpd: 0.028 },
        { x: 2818, w: 46, y: 192, kind: "brick" },
      ]);
      crossing(W, 3520, 170, [
        { x: 3532, w: 46, y: 192, kind: "brick" },
        { x: 3592, w: 40, y: 166, kind: "brick", fragile: true },
        { x: 3654, w: 48, y: 188, kind: "brick" },
      ]);
      hops(W, 4240, 2, 56, 40);
      ledge(W, { x: 980, w: 64, y: 186, kind: "brick" });
      ledge(W, { x: 1056, w: 56, y: 164, kind: "brick" });
      hill(W, 560, 240, 26);
      hill(W, 1140, 220, 30);
      hill(W, 3980, 220, 28);
      spawn(W, [
        [560, "legionary"], [680, "legionary"], [840, "legionary"],
        [1080, "legionary"], [1220, "pilum"],
        [1620, "archer"], [1980, "archer"],
        [2320, "legionary"], [2480, "legionary"], [2640, "legionary"],
        [3100, "legionary"], [3260, "legionary"], [3440, "legionary"],
        [3720, "legionary"], [3920, "legionary"], [4120, "pilum"],
        [4560, "centurion"],
      ]);
      return;
    }
    if (n === 3) {
      W.banner = { text: "ERA III  KNIGHTS", t: 160 };
      W.flags.push({ x: 360, y: G, on: false }, { x: 2920, y: G, on: false });
      W.pickups.push({ type: "plus", x: 880, y: G - 18, taken: false });
      W.pickups.push({ type: "plus", x: 2140, y: G - 18, taken: false });
      W.pickups.push({ type: "hourglass", x: 3380, y: G - 20, taken: false });
      W.pickups.push({ type: "plus", x: 3920, y: G - 18, taken: false });
      W.horse = { x: 0, y: G, hp: 0, maxHp: 110, facing: 1, mounted: false, alive: false, shrineX: 0, kind: 3 };
      hops(W, 2040, 1, 56, 0);
      crossing(W, 1120, 180, [
        { x: 1132, w: 46, y: 192, kind: "wood" },
        { x: 1188, w: 40, y: 164, kind: "wood", fragile: true },
        { x: 1240, w: 48, y: 188, kind: "wood" },
      ]);
      crossing(W, 2976, 128, [
        { x: 2988, w: 44, y: 188, kind: "wood" },
        { x: 3048, w: 42, y: 164, kind: "wood", moveAmp: 14, moveSpd: 0.032 },
      ]);
      crossing(W, 4230, 200, [
        { x: 4242, w: 46, y: 192, kind: "wood" },
        { x: 4304, w: 40, y: 168, kind: "wood", fragile: true },
        { x: 4364, w: 44, y: 176, kind: "wood", moveAmp: 18, moveSpd: 0.024 },
        { x: 4430, w: 48, y: 192, kind: "wood" },
      ]);
      ledge(W, { x: 2360, w: 70, y: 180, kind: "wood" });
      hill(W, 700, 160, 28);
      hill(W, 2520, 380, 34);
      hill(W, 3480, 300, 30);
      spawn(W, [
        [520, "manatarms"], [640, "manatarms"], [780, "arbalist"],
        [980, "manatarms"], [1040, "crossbow"], [1480, "manatarms"],
        [R.GATE_X, "gate"],
        [2140, "manatarms"], [2280, "manatarms"], [2440, "crossbow"],
        [2680, "manatarms"], [2710, "arbalist"],
        [3120, "knight"],
        [3480, "manatarms"], [3620, "arbalist"], [3780, "manatarms"],
        [4020, "manatarms"], [4160, "crossbow"],
        [4560, "baron"],
      ]);
      return;
    }
    if (n === 4) {
      W.banner = { text: "ERA IV  NAPOLEON", t: 160 };
      W.flags.push({ x: 360, y: G, on: false }, { x: 2860, y: G, on: false });
      W.pickups.push({ type: "plus", x: 840, y: G - 18, taken: false });
      W.pickups.push({ type: "plus", x: 2280, y: G - 18, taken: false });
      W.pickups.push({ type: "hourglass", x: 3340, y: G - 20, taken: false });
      W.pickups.push({ type: "plus", x: 3880, y: G - 18, taken: false });
      W.cannons.push({ x: 980, facing: -1, t: 20 }, { x: 1480, facing: 1, t: 70 }, { x: 2480, facing: -1, t: 40 }, { x: 3480, facing: 1, t: 10 });
      placeCover(W, [700, 1760, 3080], "crate");
      placeCover(W, [1180, 2320, 3680, 4080], "bags");
      W.horse = { x: 0, y: G, hp: 0, maxHp: 120, facing: 1, mounted: false, alive: false, shrineX: 0, kind: 4 };
      hops(W, 1336, 1, 60, 0);
      crossing(W, 2050, 140, [
        { x: 2062, w: 44, y: 190, kind: "ice" },
        { x: 2120, w: 40, y: 166, kind: "ice", moveAmp: 16, moveSpd: 0.03 },
        { x: 2182, w: 44, y: 190, kind: "ice" },
      ]);
      crossing(W, 2640, 180, [
        { x: 2652, w: 48, y: 192, kind: "ice" },
        { x: 2718, w: 42, y: 166, kind: "ice", moveAmp: 18, moveSpd: 0.022 },
        { x: 2788, w: 44, y: 192, kind: "ice", fragile: true },
      ]);
      hops(W, 4256, 1, 80, 0);
      ledge(W, { x: 2388, w: 58, y: 178, kind: "ice" });
      hill(W, 500, 160, 24);
      hill(W, 2890, 150, 28);
      spawn(W, [
        [520, "lineinf"], [640, "voltigeur"], [780, "lancer"],
        [1100, "lineinf"], [1240, "lineinf"],
        [1680, "lancer"], [1840, "lineinf"],
        [2200, "lineinf"], [2360, "lancer"], [2580, "lineinf"],
        [3000, "voltigeur"], [3180, "lancer"], [3360, "lineinf"],
        [3720, "lineinf"], [3920, "lancer"], [4120, "voltigeur"],
        [4560, "powder"],
      ]);
      return;
    }
    if (n === 5) {
      W.banner = { text: "THE WESTERN DESERT", t: 170 };
      W.flags.push({ x: 360, y: G, on: false }, { x: 2100, y: G, on: false });
      W.pickups.push({ type: "plus", x: 860, y: G - 18, taken: false });
      W.pickups.push({ type: "plus", x: 1760, y: G - 18, taken: false });
      W.pickups.push({ type: "hourglass", x: 3600, y: G - 20, taken: false });
      W.pickups.push({ type: "plus", x: 4040, y: G - 18, taken: false });
      W.horse = { x: 80, y: G, hp: 96, maxHp: 96, facing: 1, mounted: true, alive: true, shrineX: 0, kind: 5, mountT: 0, wreckT: 0 };
      placeCover(W, [700, 1080, 1560, 2060], "bags");
      placeCover(W, [2860, 3680, 4000], "frond");
      hops(W, 1240, 1, 56, 0);
      crossing(W, 3340, 150, [
        { x: 3352, w: 44, y: 190, kind: "wood" },
        { x: 3410, w: 40, y: 166, kind: "wood", fragile: true },
        { x: 3464, w: 44, y: 188, kind: "wood" },
      ]);
      hops(W, 4180, 1, 70, 0);
      hill(W, 900, 150, 26);
      hill(W, 1340, 180, 24);
      hill(W, 2180, 240, 30);
      hill(W, 2920, 170, 28);
      hill(W, 4300, 200, 26);
      spawn(W, [
        [520, "duneinf"], [680, "duneinf"], [900, "sniper"],
        [1120, "duneinf"], [1480, "duneinf"],
        [1900, "armorcar"],
        [2300, "sniper"],
        [2720, "raptor"], [2940, "raptor"], [3180, "raptor"],
        [3600, "hunter"],
        [3860, "raptor"], [4080, "raptor"], [4360, "raptor"],
        [4560, "rex"],
      ]);
      return;
    }
    if (n === 6) {
      W.banner = { text: "1969  THE JUNGLE", t: 160 };
      W.flags.push({ x: 360, y: G, on: false }, { x: 2860, y: G, on: false });
      W.pickups.push({ type: "plus", x: 880, y: G - 18, taken: false });
      W.pickups.push({ type: "plus", x: 2280, y: G - 18, taken: false });
      W.pickups.push({ type: "hourglass", x: 3460, y: G - 20, taken: false });
      W.pickups.push({ type: "plus", x: 3920, y: G - 18, taken: false });
      W.horse = { x: 0, y: G, hp: 0, maxHp: 160, facing: 1, mounted: false, alive: false, shrineX: 0, kind: 6 };
      placeCover(W, [700, 1760, 2320, 3080, 3720], "frond");
      hops(W, 1080, 2, 48, 36);
      crossing(W, 1680, 180, [
        { x: 1692, w: 46, y: 192, kind: "wood" },
        { x: 1750, w: 40, y: 166, kind: "wood", fragile: true },
        { x: 1808, w: 44, y: 188, kind: "wood" },
      ]);
      hops(W, 2480, 1, 56, 0);
      crossing(W, 3180, 160, [
        { x: 3192, w: 46, y: 190, kind: "wood" },
        { x: 3252, w: 40, y: 164, kind: "wood", moveAmp: 16, moveSpd: 0.03 },
        { x: 3310, w: 44, y: 188, kind: "wood", fragile: true },
      ]);
      hops(W, 4220, 1, 80, 0);
      ledge(W, { x: 2388, w: 58, y: 178, kind: "wood" });
      hill(W, 500, 160, 24);
      hill(W, 1340, 180, 26);
      hill(W, 2140, 200, 28);
      hill(W, 4000, 180, 26);
      [760, 1400, 2060, 2740, 3640].forEach((x) => W.mines.push({ x, flash: 0, dead: false, boomT: 0 }));
      [
        [640, "vc"], [960, "nva"], [1540, "vc"], [1900, "nva"],
        [2320, "vc"], [2940, "nva"], [3500, "vc"], [3980, "nva"],
      ].forEach(([x, drop]) => W.trees.push({ x, sprung: false, drop }));
      spawn(W, [
        [520, "nva"], [800, "vc"], [1280, "nva"],
        [1480, "vc"], [1880, "nva"], [2200, "vc"],
        [2640, "nva"], [3000, "vc"],
        [3400, "nva"], [3760, "vc"], [4080, "nva"],
        [4560, "cadre"],
      ]);
      return;
    }
    if (n === 7) {
      W.banner = { text: "ERA VII  TODAY", t: 160 };
      W.flags.push({ x: 360, y: G, on: false }, { x: 2860, y: G, on: false });
      W.pickups.push({ type: "plus", x: 880, y: G - 18, taken: false });
      W.pickups.push({ type: "plus", x: 2280, y: G - 18, taken: false });
      W.pickups.push({ type: "hourglass", x: 3340, y: G - 20, taken: false });
      W.pickups.push({ type: "plus", x: 3920, y: G - 18, taken: false });
      [640, 980, 1320, 2360, 2680, 3480, 3820].forEach((x) => W.wrecks.push({ x, alive: true }));
      W.horse = { x: 0, y: G, hp: 0, maxHp: 200, facing: 1, mounted: false, alive: false, shrineX: 0, kind: 7 };
      W.droneT = 720;
      hops(W, 2088, 1, 64, 0);
      crossing(W, 1560, 200, [
        { x: 1572, w: 48, y: 192, kind: "concrete" },
        { x: 1638, w: 42, y: 166, kind: "concrete", moveAmp: 20, moveSpd: 0.03 },
        { x: 1710, w: 46, y: 188, kind: "concrete", fragile: true },
      ]);
      crossing(W, 2888, 180, [
        { x: 2900, w: 46, y: 190, kind: "concrete" },
        { x: 2962, w: 40, y: 164, kind: "concrete", fragile: true },
        { x: 3024, w: 46, y: 186, kind: "concrete", moveAmp: 14, moveSpd: 0.028 },
      ]);
      hops(W, 4270, 1, 64, 0);
      placeCover(W, [780, 1160, 2000, 2520, 3200, 4080], "crate");
      ledge(W, { x: 2380, w: 64, y: 176, kind: "concrete" });
      hill(W, 460, 150, 22);
      hill(W, 1080, 200, 28);
      hill(W, 1800, 240, 26);
      hill(W, 2440, 200, 30);
      hill(W, 4000, 220, 28);
      spawn(W, [
        [520, "modinf"], [720, "modinf"], [900, "modinf"],
        [1140, "marksman"], [1480, "modinf"],
        [2200, "modinf"], [2480, "modinf"], [2720, "modinf"],
        [3120, "ifv"],
        [3520, "modinf"], [3760, "modinf"], [4040, "marksman"],
        [4560, "fracture"],
      ]);
      return;
    }
    W.banner = { text: "ALEXANDER THE GREAT", t: 160 };
    W.horse = { x: 0, y: G, hp: 0, maxHp: 80, facing: 1, mounted: false, alive: false, shrineX: 0, kind: 1 };
    W.flags.push({ x: 360, y: G, on: false }, { x: 2920, y: G, on: false });
    // Extra anchors before the LOOK DOWN hops (1270) and the sand crossing / elephant (2180-2480).
    // Appended so flags[1] stays the 2920 flag that the elephant kill lights.
    W.flags.push({ x: 1200, y: G, on: false }, { x: 2120, y: G, on: false });
    W.pickups.push({ type: "plus", x: 880, y: G - 18, taken: false });
    W.pickups.push({ type: "plus", x: 1680, y: G - 18, taken: false });
    W.pickups.push({ type: "hourglass", x: 3180, y: G - 20, taken: false });
    W.pickups.push({ type: "plus", x: 3720, y: G - 18, taken: false });
    hops(W, 1270, 2, 52, 44);
    hops(W, 1724, 2, 44, 40);
    crossing(W, 2180, 230, [
      { x: 2194, w: 54, y: 188, kind: "sand" },
      { x: 2264, w: 50, y: 176, kind: "sand", moveAmp: 10, moveSpd: 0.026 },
      { x: 2334, w: 54, y: 188, kind: "sand" },
      { x: 2396, w: 44, y: 180, kind: "sand", fragile: true },
    ]);
    W.pickups.push({ type: "plus", x: 2283, y: 158, taken: false });
    crossing(W, 2620, 220, [
      { x: 2632, w: 52, y: 188, kind: "sand" },
      { x: 2694, w: 48, y: 176, kind: "sand" },
      { x: 2752, w: 48, y: 176, kind: "sand", fragile: true },
      { x: 2810, w: 52, y: 180, kind: "sand" },
    ]);
    hops(W, 4240, 1, 64, 0);
    ledge(W, { x: 1000, w: 62, y: 186, kind: "sand" });
    ledge(W, { x: 1074, w: 54, y: 164, kind: "sand" });
    W.pickups.push({ type: "plus", x: 1100, y: 146, taken: false });
    hill(W, 1880, 220, 32);
    hill(W, 3340, 260, 34);
    spawn(W, [
      [520, "spear"], [620, "spear"], [760, "slinger"],
      [980, "spear"], [1080, "spear"],
      [1420, "spear"], [1480, "javelin"], [1540, "slinger"], [1680, "spear"],
      [1860, "spear"], [1960, "javelin"], [2100, "slinger"],
      [2480, "elephant"],
      [3040, "spear"], [3140, "spear"], [3280, "slinger"],
      [3440, "javelin"], [3580, "slinger"], [3720, "spear"],
      [3900, "spear"], [4020, "slinger"], [4140, "spear"],
      [4560, "boss"],
    ]);
  };
})();
