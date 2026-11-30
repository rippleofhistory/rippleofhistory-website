(() => {
  "use strict";
  const R = (window.ROH = window.ROH || {});

  /* =====================================================================
     THE RIP IN HISTORY — music
     Procedural WebAudio. Two styles:
       "theme"   (default) the "Rip in History" main theme + variants
       "classic" the original per-era loops (kept; ROH.musicStyle("classic")
                 or localStorage "roh.music" = "classic")
     Public API (unchanged): ROH.musicStart(actx, master, which),
       ROH.musicStop(), ROH.musicMute(on)
     New: ROH.musicBoss(on), ROH.musicSting(kind, resume),
       ROH.musicTick(secondsLeft), ROH.musicStyle(name),
       ROH.musicRender(offlineCtx, dest, plan) (previews / tests)
     ===================================================================== */

  // ---------------------------------------------------------------- classic
  const CLASSIC = {
    intro: {
      bpm: 112, steps: 32,
      mel: [76,0,74,72,71,0,72,74,76,0,79,76,74,72,71,0,72,0,71,69,67,0,69,71,72,74,76,0,74,0,71,0],
      bas: [45,45,45,45,41,41,41,41,45,45,45,45,43,43,38,38,45,45,45,45,41,41,38,38,45,45,43,43,38,40,45,0],
    },
    1: {
      bpm: 128, steps: 32,
      mel: [65,0,69,70,72,0,70,69,65,0,62,0,65,69,70,0,72,74,72,70,69,0,65,0,62,64,65,0,69,0,65,0],
      bas: [38,38,38,38,45,45,43,43,38,38,38,38,33,33,36,36,38,38,45,45,43,43,41,41,38,38,33,33,38,38,36,0],
    },
    2: {
      bpm: 134, steps: 32,
      mel: [70,70,74,0,77,0,74,70,72,0,74,0,77,79,77,0,75,0,74,72,70,0,67,0,70,72,74,0,70,0,65,0],
      bas: [43,43,43,43,46,46,45,0,43,43,40,40,38,38,43,0,43,43,46,46,45,45,43,0,38,40,43,43,43,0,38,0],
    },
    3: {
      bpm: 120, steps: 32,
      mel: [64,0,67,0,71,0,67,64,62,0,64,0,59,0,62,0,64,67,71,0,67,0,64,0,59,62,64,0,62,0,59,0],
      bas: [40,40,40,40,47,47,45,0,40,40,40,0,35,35,38,0,40,40,47,0,43,43,40,0,35,0,40,40,40,40,38,0],
    },
    4: {
      bpm: 126, steps: 32,
      mel: [65,0,68,70,72,0,70,68,65,0,63,0,65,68,70,0,72,75,72,70,68,0,65,0,63,65,68,0,65,0,60,0],
      bas: [41,41,41,41,48,48,46,46,41,41,41,41,36,36,39,39,41,41,48,48,46,46,41,0,36,39,41,41,41,0,36,0],
    },
    5: {
      bpm: 132, steps: 32,
      mel: [69,0,0,69,72,0,69,0,65,0,0,67,69,0,0,0,72,0,69,0,65,0,62,0,65,67,69,0,65,0,62,0],
      bas: [33,0,33,33,40,0,33,0,29,0,29,29,33,0,28,0,33,0,33,33,29,0,24,0,29,29,33,0,28,0,33,0],
    },
    6: {
      bpm: 124, steps: 32,
      mel: [64,0,67,64,71,0,67,0,62,0,64,0,59,0,62,64,67,0,64,0,59,0,57,0,59,62,64,0,62,0,59,0],
      bas: [40,40,0,40,47,0,40,0,35,35,0,35,40,0,33,0,40,40,47,0,45,0,40,0,35,0,33,0,40,0,35,0],
    },
    7: {
      bpm: 138, steps: 32,
      mel: [73,0,76,0,80,76,73,0,71,0,73,0,68,0,71,0,73,76,80,0,76,0,73,0,68,70,73,0,71,0,68,0],
      bas: [42,42,42,42,49,49,47,47,42,42,42,42,37,37,40,40,42,42,49,49,47,47,42,0,37,40,42,42,42,0,37,0],
    },
  };

  // ------------------------------------------------------------ theme score
  // Written in D major, 16 sixteenth-steps per bar. Tokens: note ("F#5"),
  // "-" holds the previous note, "." is a rest. m = lead, r = answer voice,
  // c = chord per half bar, b = bass style, d = drum style.
  // THE HOOK (bar A1): D5 . . A5 . . D6 . . . B5 . A5 . F#5 .
  //   a 3+3+2 ("tresillo") push up the D-A-D' ladder, then a falling B-A-F#.
  const A = [
    { m: "D5 - - A5 - - D6 - - - B5 - A5 - F#5 -", c: "D" },
    { m: "E5 - F#5 - - - D5 - - - - - . . C#5 D5", c: "G" },
    { m: "E5 - - B5 - - E6 - - - C#6 - B5 - G5 -", c: "Em" },
    { m: "F#5 - G5 - - - E5 - - - - - - - - -", c: "A" },
    { m: "G5 - A5 B5 - - D6 - B5 - A5 - G5 - A5 -", c: "G" },
    { m: "F#5 - - E5 - - D5 - E5 - - - - - . .", c: "D A" },
    { m: "D5 - - A5 - - D6 - - - E6 - F#6 - - -", c: "G A" },
    { m: "D6 - - - - - - - . . . . A5 - G5 -", c: "D", fill: 1 },
  ];
  // Bridge: call (lead) and response (answer voice plays the hook shape on G / A).
  const B = [
    { m: "F#5 . F#5 . A5 - - F#5 - - - - . . . .", c: "Bm" },
    { r: "G4 - - D5 - - G5 - - - . . . . . .", c: "G" },
    { m: "F#5 . F#5 . A5 - - D6 - - - - . . . .", c: "D" },
    { r: "A4 - - E5 - - A5 - - - . . . . . .", c: "A" },
    { m: "D6 . D6 . C#6 - - B5 - - - - . . . .", c: "Bm" },
    { r: "G4 - - D5 - - G5 - B5 - - - . . . .", c: "G" },
    { m: "B5 - A5 - G5 - E5 - - - G5 - A5 - B5 -", c: "Em" },
    { m: "C#6 - - - E6 - - - - - - - . . . .", c: "A7", fill: 1 },
  ];
  const INTRO = [
    { r: "D4 - - A4 - - D5 - - - - - - - - -", c: "D", b: "hold", d: "pulse" },
    { r: "E4 - - A4 - - C#5 - - - - - . . . .", c: "A", b: "hold", d: "roll" },
  ];
  const OUTRO = [
    { m: "D5 - - A5 - - D6 - - - - - - - - -", c: "D", b: "hit", d: "crash" },
    { m: ". . . . . . . . . . . . . . . .", c: "D", b: "hold", d: "none", pad: 1 },
  ];
  // Boss: same hook, D minor, tritone leap in bar 3, galloping bass.
  const BOSS = [
    { m: "D5 - - A5 - - D6 - - - Bb5 - A5 - F5 -", c: "Dm" },
    { m: "E5 - F5 - - - D5 - - - - - . . C#5 D5", c: "Bb" },
    { m: "E5 - - Bb5 - - E6 - - - C#6 - Bb5 - G5 -", c: "A7b9" },
    { m: "F5 - G5 - - - E5 - - - - - - - - -", c: "A7" },
    { m: "D6 - - A5 - - D5 - - - F5 - A5 - D6 -", c: "Dm" },
    { m: "Bb5 - - - - - A5 - G5 - - - F5 - E5 -", c: "Gm A7" },
    { m: "D5 - - A5 - - D6 - - - E6 - F6 - - -", c: "Bb C" },
    { m: "E6 - - - C#6 - - - A5 - - - . . . .", c: "A7", fill: 1 },
  ];
  const STINGS = {
    clear: { bpm: 150, bars: [
      { m: "D5 - A5 - D6 - F#6 - - - - - - - - -", c: "D", b: "hit", d: "crash", arp: 1 },
      { m: ". . . . . . . . . . . . . . . .", c: "D", b: "none", d: "none" },
    ], len: 1.4 },
    gameover: { bpm: 104, bars: [
      { m: "D6 - - A5 - - F5 - - - E5 - - - - -", c: "Dm A", b: "hit", d: "none" },
      { m: "D5 - - - - - - - - - - - . . . .", c: "Dm", b: "hold", d: "none" },
    ], len: 4.2 },
    "continue": { bpm: 150, bars: [
      { m: "D5 - - A5 - - D6 - - - C#6 - - - - -", c: "D A", b: "hit", d: "hit" },
    ], len: 1.7 },
    highscore: { bpm: 160, bars: [
      { m: "D5 - - A5 - - D6 - B5 - A5 - F#5 - E5 -", c: "D G", b: "push", d: "beat", arp: 1 },
      { m: "F#5 - A5 - D6 - F#6 - A6 - - - - - - -", c: "D", b: "hit", d: "crash", arp: 1 },
      { m: ". . . . . . . . . . . . . . . .", c: "D", b: "none", d: "none" },
    ], len: 3.2 },
  };
  const HOOK = [74, 81, 86, 83, 81, 78, 76, 78, 74, 81];

  // Per-era flavour: key (semitones from D), tempo, lead timbre, drum extra.
  const ERA = {
    intro: { key: 0, bpm: 140, lead: "chip" },
    1: { key: 0, bpm: 140, lead: "lyre" },      // Alexander: plucked lyre
    2: { key: 2, bpm: 138, lead: "brass", extra: "toms" }, // Rome: horns + war drums
    3: { key: -2, bpm: 136, lead: "reed" },     // Knights: nasal shawm
    4: { key: 3, bpm: 144, lead: "fife", extra: "military" }, // Napoleon: fife + snare
    5: { key: 0, bpm: 146, lead: "bugle" },     // WWII: bugle/trumpet
    6: { key: -3, bpm: 142, lead: "guitar" },   // Vietnam: overdriven guitar
    7: { key: 1, bpm: 150, lead: "super" },     // Today: supersaw
  };

  // ---------------------------------------------------------------- parsing
  const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function noteNum(tok) {
    const m = /^([A-G])(#|b)?(\d)$/.exec(tok);
    if (!m) return 0;
    return 12 * (+m[3] + 1) + PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
  }
  function parseLine(s) {
    if (!s) return [];
    const toks = s.trim().split(/\s+/);
    const out = [];
    let cur = null;
    for (let i = 0; i < 16; i++) {
      const t = toks[i] || ".";
      if (t === "-") { if (cur) cur.len++; continue; }
      cur = null;
      if (t === ".") continue;
      cur = { s: i, n: noteNum(t), len: 1 };
      out.push(cur);
    }
    return out;
  }
  const QUAL = { "": [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], "7b9": [0, 4, 7, 10, 13], sus4: [0, 5, 7] };
  function parseChord(sym) {
    const m = /^([A-G])(#|b)?(.*)$/.exec(sym);
    const root = PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
    return { root: (root + 12) % 12, iv: QUAL[m[3]] || QUAL[""] };
  }
  const cache = new Map();
  function prep(bar) {
    if (cache.has(bar)) return cache.get(bar);
    const ch = (bar.c || "D").split(/\s+/).map(parseChord);
    const p = { m: parseLine(bar.m), r: parseLine(bar.r), ch: ch.length === 1 ? [ch[0], ch[0]] : ch, src: bar };
    cache.set(bar, p);
    return p;
  }

  // Arrangements -> arrays of bar objects with styles filled in.
  function arr(list, def) { return list.map((b) => Object.assign({}, def, b, b.fill ? { d: def.fillD || "fill" } : {})); }
  function titleLoop() {
    return arr(A, { b: "push", d: "beat", arp: 1, pad: 1 }).concat(arr(B, { b: "drive", d: "beat", arp: 1, pad: 1 }))
      .map((b, i) => (i === 0 || i === 8 ? Object.assign({}, b, { crash: 1 }) : b));
  }
  function gameLoop() {
    // Driving, less busy: hook bars 1-4 and 7-8, groove in 5-6, bridge calls only.
    const a = arr(A, { b: "drive", d: "drive", arp: 1 }).map((b, i) => (i === 4 || i === 5 ? Object.assign({}, b, { m: null, r: i === 4 ? "G4 - - D5 - - G5 - - - . . . . . ." : null }) : b));
    const bb = arr(B, { b: "drive", d: "drive", arp: 1 }).map((b, i) => (i === 7 ? Object.assign({}, b, { m: "C#6 - - - . . . . . . . . . . . ." }) : b));
    return a.concat(bb).map((b, i) => (i === 0 ? Object.assign({}, b, { crash: 1 }) : b));
  }
  function bossLoop() { return arr(BOSS, { b: "gallop", d: "boss", fillD: "bossfill", pad: 1, dark: 1 }).map((b, i) => (i === 0 ? Object.assign({}, b, { crash: 1 }) : b)); }

  function songFor(which, style) {
    const e = ERA[which] || ERA.intro;
    if (which === "boss") return null;
    if (which === "intro") return { id: "intro", bpm: e.bpm, key: e.key, lead: e.lead, intro: arr(INTRO, {}), loop: titleLoop(), era: e };
    return { id: "era" + which, bpm: e.bpm, key: e.key, lead: e.lead, intro: [], loop: gameLoop(), era: e };
  }
  function bossFor(base) {
    const e = base ? base.era : ERA.intro;
    return { id: "boss", bpm: (base ? base.bpm : 140) + 10, key: base ? base.key : 0, lead: base ? base.lead : "chip", intro: [], loop: bossLoop(), era: e, boss: true };
  }

  // ------------------------------------------------------------- synthesis
  let ctx = null, gain = null, delay = null, wet = null, fb = null;
  const NOISE = new WeakMap(), WAVES = new WeakMap(), CURVE = { c: null };
  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  function noiseBuf() {
    let n = NOISE.get(ctx);
    if (n) return n;
    n = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.2), ctx.sampleRate);
    const d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    NOISE.set(ctx, n);
    return n;
  }
  function pulse(duty) {
    let w = WAVES.get(ctx);
    if (!w) { w = {}; WAVES.set(ctx, w); }
    if (w[duty]) return w[duty];
    const N = 48, re = new Float32Array(N), im = new Float32Array(N);
    for (let k = 1; k < N; k++) re[k] = (2 * Math.sin(Math.PI * k * duty)) / (Math.PI * k);
    w[duty] = ctx.createPeriodicWave(re, im);
    return w[duty];
  }
  function oscAt(type, freq, t0) {
    const o = ctx.createOscillator();
    if (typeof type === "number") o.setPeriodicWave(pulse(type)); else o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    return o;
  }
  function env(vol, t0, a, hold, dur) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + a);
    g.gain.exponentialRampToValueAtTime(Math.max(vol * 0.4, 0.0002), t0 + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    return g;
  }
  function out(node, pan, toDelay) {
    let n = node;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; node.connect(p); n = p; }
    n.connect(gain);
    if (toDelay && wet) n.connect(wet);
  }

  function kick(t0, v) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(150, t0);
    o.frequency.exponentialRampToValueAtTime(42, t0 + 0.11);
    g.gain.setValueAtTime(0.17 * (v || 1), t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
    o.connect(g); g.connect(gain);
    o.start(t0); o.stop(t0 + 0.3);
  }
  function snare(t0, v) {
    v = v || 1;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf();
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass"; hp.frequency.setValueAtTime(1800, t0);
    const g = env(0.09 * v, t0, 0.004, 0.03, 0.16);
    src.connect(hp); hp.connect(g); g.connect(gain);
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(210, t0);
    o.frequency.exponentialRampToValueAtTime(120, t0 + 0.08);
    og.gain.setValueAtTime(0.05 * v, t0);
    og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.1);
    o.connect(og); og.connect(gain);
    src.start(t0, Math.random() * 0.5); src.stop(t0 + 0.18);
    o.start(t0); o.stop(t0 + 0.12);
  }
  function hat(t0, vol, open) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf();
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass"; hp.frequency.setValueAtTime(open ? 7000 : 9000, t0);
    const g = env(vol, t0, 0.002, open ? 0.05 : 0.012, open ? 0.18 : 0.05);
    src.connect(hp); hp.connect(g);
    out(g, 0.15);
    src.start(t0, Math.random() * 0.5); src.stop(t0 + (open ? 0.2 : 0.06));
  }
  function crash(t0) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf();
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass"; hp.frequency.setValueAtTime(5200, t0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.05, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.1);
    src.connect(hp); hp.connect(g); out(g, -0.2);
    src.start(t0); src.stop(t0 + 1.15);
  }
  function tom(t0, freq, v) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(freq, t0);
    o.frequency.exponentialRampToValueAtTime(freq * 0.55, t0 + 0.14);
    g.gain.setValueAtTime(0.075 * (v || 1), t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
    o.connect(g); g.connect(gain);
    o.start(t0); o.stop(t0 + 0.2);
  }

  function bassNote(n, dur, t0, v) {
    v = v || 1;
    const freq = midi(n);
    const o1 = oscAt("sawtooth", freq, t0), o2 = oscAt(0.5, freq, t0);
    o2.detune.setValueAtTime(-8, t0);
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.Q.setValueAtTime(6, t0);
    f.frequency.setValueAtTime(240, t0);
    f.frequency.exponentialRampToValueAtTime(1700, t0 + 0.03);
    f.frequency.exponentialRampToValueAtTime(340, t0 + dur * 0.85);
    const g = env(0.06 * v * BASS_GAIN, t0, 0.008, dur * 0.3, dur);
    o1.connect(f); o2.connect(f); f.connect(g); out(g);
    const sub = oscAt("sine", freq, t0), sg = env(0.07 * v * BASS_GAIN, t0, 0.006, dur * 0.5, dur);
    sub.connect(sg); out(sg);
    [o1, o2, sub].forEach((o) => { o.start(t0); o.stop(t0 + dur + 0.03); });
  }

  const LEAD_GAIN = 2.0, BASS_GAIN = 0.7;
  const TIMBRE_TRIM = { fife: 0.65, reed: 1.12, super: 1.12 };
  // Lead voices. All end on an exponential tail so loops never click.
  function leadNote(n, dur, t0, timbre, v) {
    v = v || 1;
    const freq = midi(n);
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    let g, oscs = [], atk = 0.008, vol = 0.05 * v, hold = dur * 0.5, tail = dur + 0.06, vib = 0.004, rate = 5.6;
    const add = (type, mult, det, lvl) => {
      const o = oscAt(type, freq * mult, t0);
      if (det) o.detune.setValueAtTime(det, t0);
      if (lvl !== 1) { const og = ctx.createGain(); og.gain.value = lvl; o.connect(og); og.connect(f); } else o.connect(f);
      oscs.push(o);
    };
    let pre = null;
    switch (timbre) {
      case "lyre":
        add("triangle", 1, 0, 1); add(0.25, 1, 4, 0.45); add("sine", 2, 0, 0.3);
        f.frequency.setValueAtTime(5200, t0); f.frequency.exponentialRampToValueAtTime(1400, t0 + 0.25);
        hold = 0.05; tail = Math.min(dur + 0.25, 0.9); vol = 0.062 * v; vib = 0.0015;
        break;
      case "brass":
        add("sawtooth", 1, -7, 1); add("sawtooth", 1, 7, 1); add(0.5, 0.5, 0, 0.35);
        f.Q.setValueAtTime(1.5, t0);
        f.frequency.setValueAtTime(500, t0); f.frequency.exponentialRampToValueAtTime(3200, t0 + 0.06); f.frequency.exponentialRampToValueAtTime(1500, t0 + dur);
        atk = 0.03; vol = 0.036 * v;
        break;
      case "reed":
        add(0.125, 1, 0, 1); add(0.25, 1, 6, 0.5);
        f.frequency.setValueAtTime(3600, t0); f.Q.setValueAtTime(3, t0);
        vol = 0.042 * v; rate = 6.2;
        break;
      case "fife":
        add("triangle", 1, 0, 1); add("sine", 2, 0, 0.35); add(0.5, 1, 0, 0.12);
        f.frequency.setValueAtTime(6000, t0);
        atk = 0.02; vol = 0.07 * v; vib = 0.008; rate = 6.5;
        { // breath
          const src = ctx.createBufferSource(); src.buffer = noiseBuf();
          const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = freq * 2; bp.Q.value = 4;
          const bg = env(0.012 * v, t0, 0.01, 0.03, 0.12);
          src.connect(bp); bp.connect(bg); out(bg, 0, true);
          src.start(t0, Math.random() * 0.5); src.stop(t0 + 0.14);
        }
        break;
      case "bugle":
        add(0.25, 1, 0, 1); add("sawtooth", 1, 5, 0.5);
        f.Q.setValueAtTime(2, t0);
        f.frequency.setValueAtTime(1200, t0); f.frequency.exponentialRampToValueAtTime(4200, t0 + 0.04); f.frequency.exponentialRampToValueAtTime(2000, t0 + dur);
        atk = 0.015; vol = 0.042 * v;
        break;
      case "guitar": {
        add("sawtooth", 1, -6, 1); add("sawtooth", 0.5, 6, 0.7);
        if (!CURVE.c) {
          const c = new Float32Array(1024);
          for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; c[i] = Math.tanh(x * 4) * 0.8; }
          CURVE.c = c;
        }
        pre = ctx.createWaveShaper(); pre.curve = CURVE.c;
        f.frequency.setValueAtTime(2600, t0); f.Q.setValueAtTime(1.2, t0);
        vol = 0.034 * v; hold = dur * 0.7; vib = 0.005; rate = 5;
        break;
      }
      case "super":
        [-14, -6, 0, 6, 14].forEach((d) => add("sawtooth", 1, d, 0.5)); add(0.5, 0.5, 0, 0.3);
        f.frequency.setValueAtTime(2500, t0); f.frequency.exponentialRampToValueAtTime(6000, t0 + 0.03); f.frequency.exponentialRampToValueAtTime(2200, t0 + dur);
        vol = 0.03 * v;
        break;
      case "answer":
        add(0.5, 1, 0, 1); add("triangle", 1, 0, 0.6);
        f.frequency.setValueAtTime(3000, t0);
        vol = 0.045 * v; vib = 0.002;
        break;
      default: // "chip": 25% pulse + soft detuned saw (chiptune plus modern)
        add(0.25, 1, 0, 1); add("sawtooth", 1, 9, 0.35); add("sawtooth", 1, -9, 0.35);
        f.frequency.setValueAtTime(3000, t0); f.frequency.exponentialRampToValueAtTime(5200, t0 + 0.03); f.frequency.exponentialRampToValueAtTime(2600, t0 + dur);
        vol = 0.042 * v;
    }
    g = env(vol * LEAD_GAIN * (TIMBRE_TRIM[timbre] || 1), t0, atk, hold, tail);
    if (pre) { f.connect(pre); pre.connect(g); } else f.connect(g);
    out(g, 0, true);
    let lfo = null;
    if (dur > 0.3 && vib) {
      lfo = ctx.createOscillator();
      lfo.frequency.value = rate;
      const lg = ctx.createGain();
      lg.gain.setValueAtTime(0, t0);
      lg.gain.linearRampToValueAtTime(0, t0 + 0.14);
      lg.gain.linearRampToValueAtTime(vib * 1200, t0 + 0.4);
      lfo.connect(lg);
      oscs.forEach((o) => lg.connect(o.detune));
      lfo.start(t0); lfo.stop(t0 + tail + 0.05);
    }
    oscs.forEach((o) => { o.start(t0); o.stop(t0 + tail + 0.05); });
  }
  function arpNote(n, t0, len, v) {
    const o = oscAt(0.125, midi(n), t0);
    const g = env(0.05 * (v || 1), t0, 0.003, 0.02, len);
    o.connect(g); out(g, 0.35, true);
    o.start(t0); o.stop(t0 + len + 0.02);
  }
  function padChord(notes, t0, dur, dark) {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass"; f.frequency.setValueAtTime(dark ? 900 : 1500, t0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.011, t0 + 0.08);
    g.gain.setValueAtTime(0.011, t0 + Math.max(0.09, dur - 0.12));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.05);
    f.connect(g); out(g, -0.3);
    notes.forEach((n) => {
      [-10, 10].forEach((d) => {
        const o = oscAt("sawtooth", midi(n), t0);
        o.detune.setValueAtTime(d, t0);
        o.connect(f); o.start(t0); o.stop(t0 + dur + 0.08);
      });
    });
  }

  // ---------------------------------------------------------- bar renderer
  const DRUMS = {
    beat:  { k: "x.....x...x.....", s: "....x.......x...", h: "x.x.x.x.x.x.x.x.", o: "..............x." },
    drive: { k: "x...x...x...x...", s: "....x.......x...", h: "..x...x...x...x.", o: "" },
    fill:  { k: "x.....x...x.....", s: "....x.......xxxx", h: "x.x.x.x.x.x.....", o: "", t: "........x.x....." },
    boss:  { k: "x.x...x.x.x...x.", s: "....x.......x...", h: "xxxxxxxxxxxxxxxx", o: "" },
    bossfill: { k: "x.x...x.x.x.....", s: "....x...x.x.xxxx", h: "xxxxxxxx........", o: "" },
    pulse: { k: "x...x...x...x...", s: "", h: "", o: "" },
    roll:  { k: "x...x...x...x...", s: "x.x.x.x.xxxxxxxx", h: "", o: "" },
    crash: { k: "x...............", s: "", h: "", o: "", c: 1 },
    hit:   { k: "x...............", s: "x...............", h: "", o: "" },
    none:  { k: "", s: "", h: "", o: "" },
  };
  const X = (p, i) => p && p[i] === "x";
  function chordAt(p, i) { return p.ch[i < 8 ? 0 : 1]; }
  function chordNotes(ch, lo, key) {
    const r = ((ch.root + key) % 12 + 12) % 12;
    const out = ch.iv.map((iv) => { let n = lo + ((r + iv - lo) % 12 + 12) % 12; return n; });
    return out.sort((a, b) => a - b);
  }
  // Schedules one bar (all 16 steps) starting at t0. sd = seconds per step.
  let MUTE = null; // offline stem checks only
  function renderBar(bar, t0, sd, song) {
    const p = prep(bar);
    const M = MUTE || {};
    const key = song.key || 0, lead = song.lead || "chip", era = song.era || {};
    const drums = DRUMS[bar.d] || DRUMS.none;
    if (!M.drums && (bar.crash || drums.c)) crash(t0);
    for (let i = 0; i < 16 && !M.drums; i++) {
      const t = t0 + i * sd;
      if (X(drums.k, i)) kick(t);
      if (X(drums.s, i)) snare(t, drums === DRUMS.roll ? 0.4 + i / 26 : 1);
      if (X(drums.h, i)) hat(t, bar.d === "boss" ? (i % 4 === 0 ? 0.026 : 0.012) : (i % 4 === 0 ? 0.03 : 0.018), false);
      if (X(drums.o, i)) hat(t, 0.026, true);
      if (X(drums.t, i)) { tom(t, 200); tom(t + sd, 150); }
      if (era.extra === "military" && bar.d === "drive" && (i % 4 === 1 || i % 4 === 3)) snare(t, 0.22);
      if (era.extra === "toms" && bar.d === "drive" && (i === 6 || i === 14)) tom(t, 120, 1.2);
    }
    // bass
    const bs = M.bass ? "none" : bar.b || "none";
    for (let i = 0; i < 16; i++) {
      const ch = chordAt(p, i);
      const root = 36 + (((ch.root + key) % 12) + 12) % 12; // C2..B2
      const t = t0 + i * sd;
      if (bs === "drive" && i % 2 === 0) bassNote(i % 4 === 2 ? root + 12 : root, sd * 1.8, t);
      else if (bs === "push") {
        const pat = { 0: [0, 3], 3: [0, 3], 6: [12, 2], 8: [0, 2], 10: [7, 2], 12: [0, 2], 14: [12, 2] };
        if (pat[i]) bassNote(root + pat[i][0], sd * pat[i][1] * 0.95, t);
      } else if (bs === "gallop") {
        if (i % 4 !== 1) bassNote(i % 8 === 6 ? root + 12 : root, sd * 0.95, t, 0.9);
      } else if (bs === "hold" && (i === 0 || (i === 8 && p.ch[1] !== p.ch[0]))) bassNote(root, sd * (i === 0 && p.ch[1] === p.ch[0] ? 16 : 8) * 0.98, t);
      else if (bs === "hit" && i === 0) bassNote(root, sd * 6, t);
    }
    // pad + arp
    if (bar.pad && !M.pad) {
      if (p.ch[0] === p.ch[1]) padChord(chordNotes(p.ch[0], 57, key), t0, sd * 16, bar.dark);
      else { padChord(chordNotes(p.ch[0], 57, key), t0, sd * 8, bar.dark); padChord(chordNotes(p.ch[1], 57, key), t0 + sd * 8, sd * 8, bar.dark); }
    }
    if (bar.arp && !M.arp) {
      for (let i = 0; i < 16; i++) {
        const tones = chordNotes(chordAt(p, i), 62, key);
        const seq = tones.concat(tones.map((n) => n + 12));
        const idx = [0, 1, 2, 3, 4, 3, 2, 1][i % 8] % seq.length;
        arpNote(seq[idx], t0 + i * sd, sd * 0.9);
      }
    }
    // melody + answer
    if (!M.lead) p.m.forEach((e) => leadNote(e.n + key, e.len * sd * 0.98, t0 + e.s * sd, lead, bar.dark ? 0.95 : 1));
    if (!M.lead) p.r.forEach((e) => leadNote(e.n + key, e.len * sd * 0.98, t0 + e.s * sd, "answer", 0.9));
  }

  // ------------------------------------------------------------- transport
  let style = "theme";
  try { if (localStorage.getItem("roh.music") === "classic") style = "classic"; } catch (err) { /* ignore */ }
  let timer = 0, song = null, which = null, base = null, pend = null;
  let barList = null, barIdx = 0, nextT = 0, inIntro = false, resumeTok = 0;
  let cl = null, clStep = 0;

  let masterNode = null;
  // v7: music volume slider (0..1) on top of the theme's own level; mute still wins.
  let vol = 1;
  let mutedM = false;
  function musicLevel() { return mutedM ? 0 : 0.85 * vol; }
  function ensureFx(actx, master) {
    if (ctx === actx && gain && masterNode === master) return;
    if (gain) { try { gain.disconnect(); } catch (err) { /* ignore */ } }
    ctx = actx;
    masterNode = master;
    gain = actx.createGain();
    gain.gain.value = musicLevel();
    delay = actx.createDelay(1);
    delay.delayTime.value = 0.27;
    fb = actx.createGain(); fb.gain.value = 0.3;
    wet = actx.createGain(); wet.gain.value = 0.22;
    const hp = actx.createBiquadFilter();
    hp.type = "highpass"; hp.frequency.value = 500;
    gain.connect(master);
    wet.connect(hp); hp.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(master);
  }
  function setDelayFor(bpm, t) { if (delay) delay.delayTime.setValueAtTime(Math.min(0.9, (60 / bpm) * 0.75), t || 0); }
  const sdOf = (s) => 60 / s.bpm / 4;

  function pump() {
    if (!song || !ctx) return;
    const now = ctx.currentTime;
    if (nextT < now - 0.05) nextT = now + 0.05; // fell behind (tab hidden): resync, never burst
    while (nextT < now + 0.25) {
      if (pend && !inIntro) { song = pend; pend = null; barList = song.loop; barIdx = 0; setDelayFor(song.bpm, nextT); }
      const bar = barList[barIdx];
      renderBar(bar, nextT, sdOf(song), song);
      nextT += sdOf(song) * 16;
      barIdx++;
      if (barIdx >= barList.length) { barIdx = 0; barList = song.loop; inIntro = false; }
    }
  }

  function classicTick() {
    if (!cl || !ctx) return;
    const t0 = ctx.currentTime + 0.02, dur = 60 / cl.bpm / 2, i = clStep % cl.steps, beat = i % 8, bar = Math.floor(i / 8) % 4;
    if (beat === 0 || beat === 4) kick(t0);
    if (beat === 2 || beat === 6) snare(t0);
    hat(t0, beat % 2 === 0 ? 0.028 : 0.016, beat === 6 && bar === 3);
    if (bar === 3 && beat === 4) tom(t0, 180);
    if (bar === 3 && beat === 5) tom(t0, 240);
    if (bar === 3 && beat === 7) snare(t0);
    if (cl.bas[i]) bassNote(cl.bas[i], dur * 1.25, t0, 1.1);
    if (cl.mel[i]) leadNote(cl.mel[i], dur * 1.55, t0, "chip");
    clStep++;
  }

  function stopTimer() { if (timer) { clearInterval(timer); timer = 0; } }

  R.musicStart = function (actx, master, w) {
    if (!actx || !master) return;
    ensureFx(actx, master);
    resumeTok++;
    if (style === "classic") {
      const next = CLASSIC[w] || CLASSIC.intro;
      if (cl === next && timer) return;
      R.musicStop();
      cl = next; clStep = 0; which = w;
      classicTick();
      timer = setInterval(classicTick, (60 / cl.bpm / 2) * 1000);
      return;
    }
    const key = ERA[w] ? w : "intro";
    if (which === key && timer && song) return;
    R.musicStop();
    which = key;
    base = songFor(key);
    song = base;
    inIntro = song.intro.length > 0;
    barList = inIntro ? song.intro : song.loop;
    barIdx = 0;
    nextT = ctx.currentTime + 0.06;
    setDelayFor(song.bpm, nextT);
    pump();
    timer = setInterval(pump, 40);
  };

  R.musicStop = function () {
    stopTimer();
    song = null; pend = null; which = null; cl = null;
  };

  R.musicMute = function (on) {
    mutedM = !!on;
    if (gain) gain.gain.value = musicLevel();
  };

  R.musicVolume = function (v) {
    const n = Number(v);
    vol = Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 1;
    if (gain) gain.gain.value = musicLevel();
    // The delay send feeds master directly; follow the slider so a silent theme leaves no echo.
    if (wet) wet.gain.value = 0.22 * (mutedM ? 0 : vol);
    return vol;
  };

  // Boss reharmonisation; switches on the next bar line so the groove never breaks.
  R.musicBoss = function (on) {
    if (style === "classic" || !song || !base) return;
    if (on && !song.boss && !(pend && pend.boss)) pend = bossFor(base);
    else if (!on && (song.boss || (pend && pend.boss))) pend = song.boss ? base : null;
  };
  R.musicIsBoss = function () { return !!(song && song.boss); };
  R.musicState = function () {
    return { style, which, song: song ? song.id : cl ? "classic" : null, boss: !!(song && song.boss), pending: pend ? pend.id : null, running: !!timer, bar: barIdx };
  };

  function playBars(bars, bpm, t0, s) {
    const sd = 60 / bpm / 4;
    bars.forEach((b, i) => renderBar(b, t0 + i * sd * 16, sd, s));
  }
  // Stingers: "clear", "gameover", "continue", "highscore". Stops the loop;
  // pass resume (an era number or "intro") to restart music afterwards.
  R.musicSting = function (kind, resume) {
    const st = STINGS[kind];
    if (!st || !ctx || !gain) return 0;
    const lead = base ? base.lead : "chip";
    const e = base ? base.era : ERA.intro;
    R.musicStop();
    const s = { key: 0, lead: lead === "guitar" || lead === "lyre" ? "chip" : lead, era: e };
    playBars(st.bars, st.bpm, ctx.currentTime + 0.04, s);
    const tok = ++resumeTok;
    if (resume != null && typeof setTimeout === "function") {
      const a = ctx, m = masterNode;
      setTimeout(() => { if (tok === resumeTok && !song) R.musicStart(a, m, resume); }, st.len * 1000 + 300);
    }
    return st.len;
  };
  // Continue countdown: each second plays the next note of the hook.
  R.musicTick = function (secs) {
    if (style === "classic" || !ctx || !gain) return false;
    tickAt(secs, ctx.currentTime + 0.01);
    return true;
  };
  function tickAt(secs, t0) {
    const n = HOOK[Math.max(0, 10 - (secs | 0)) % HOOK.length];
    const low = secs <= 3;
    leadNote(n, 0.14, t0, "chip", low ? 1.15 : 0.9);
    if (low) leadNote(n + 12, 0.1, t0 + 0.09, "chip", 0.7);
    hat(t0, 0.03, false);
  }
  R.musicStyle = function (name) {
    if (name) {
      style = name === "classic" ? "classic" : "theme";
      try { localStorage.setItem("roh.music", style); } catch (err) { /* ignore */ }
    }
    return style;
  };

  // Offline render (previews and tests). plan: [{ song: "intro"|1..7|"boss", part: "intro"|"loop"|"outro" } | { sting: "clear" }]
  R.musicRender = function (octx, dest, plan, eraForBoss, mute) {
    MUTE = mute || null;
    const saveCtx = ctx, saveGain = gain, saveWet = wet, saveDelay = delay;
    ctx = octx;
    gain = octx.createGain(); gain.gain.value = 0.85;
    const d = octx.createDelay(1), f2 = octx.createGain(), hp = octx.createBiquadFilter();
    wet = octx.createGain(); wet.gain.value = 0.22; f2.gain.value = 0.3; hp.type = "highpass"; hp.frequency.value = 500;
    gain.connect(dest); wet.connect(hp); hp.connect(d); d.connect(f2); f2.connect(d); d.connect(dest);
    delay = d;
    let t = 0.05;
    plan.forEach((st) => {
      if (st.gap) { t += st.gap; return; }
      if (st.ticks) { for (let k = 10; k >= 1; k--) { tickAt(k, t); t += 1; } return; }
      if (st.sting) {
        const S = STINGS[st.sting];
        const b = st.era ? songFor(st.era) : songFor("intro");
        playBars(S.bars, S.bpm, t, { key: 0, lead: b.lead === "guitar" || b.lead === "lyre" ? "chip" : b.lead, era: b.era });
        t += S.len + 0.6;
        return;
      }
      let s = st.song === "boss" ? bossFor(songFor(eraForBoss || 1)) : songFor(st.song);
      const bars = st.part === "intro" ? (s.intro.length ? s.intro : arr(INTRO, {})) : st.part === "outro" ? arr(OUTRO, {}) : s.loop;
      d.delayTime.setValueAtTime(Math.min(0.9, (60 / s.bpm) * 0.75), t);
      playBars(bars, s.bpm, t, s);
      t += bars.length * 16 * sdOf(s);
    });
    ctx = saveCtx; gain = saveGain; wet = saveWet; delay = saveDelay;
    MUTE = null;
    return t;
  };
  R.MUSIC_SCORE = { A, B, BOSS, INTRO, OUTRO, STINGS, HOOK, ERA };
})();
