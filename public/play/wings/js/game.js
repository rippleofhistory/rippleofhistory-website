/**
 * Wings of WW2 campaign. Dunkirk opens it.
 * Bismarck is the sideways sortie: Ark Royal, then the torpedo run.
 *
 * Extractable pieces, all on window.WOW:
 *   Player, Projectile, Enemy, PowerUp, WaveManager, Game, WEAPONS, LEVEL
 *
 * Host API, on window.WingsOfWW2:
 *   startLevel(save?), pause(), resume(), getScore(), getState(),
 *   onLevelComplete(fn), onGameOver(fn)
 *
 * save / getState fields that can carry into another stage:
 *   score, lives, weaponTier, bombs
 * Optional save.levelId starts that sortie. Omitted, startLevel begins Dunkirk.
 * getState also returns weaponName, laser, mode, levelId, levelName.
 *
 * The stage fires `wings:complete` and `wings:gameover` on window.
 */
(function (WOW) {
  function panel(ctx, x, y, w, h) {
    ctx.save();
    ctx.fillStyle = 'rgba(7, 16, 28, 0.8)';
    ctx.strokeStyle = 'rgba(230, 195, 92, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(230, 195, 92, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x + 5, y + 5, w - 10, h - 10, 6);
    ctx.stroke();
    ctx.restore();
  }

  function plate(ctx, x, y, w, h) {
    ctx.save();
    ctx.fillStyle = 'rgba(6, 12, 20, 0.82)';
    ctx.strokeStyle = 'rgba(230, 195, 92, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function lifeMark(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#e6c35c';
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(6.5, 5);
    ctx.lineTo(0, 2.2);
    ctx.lineTo(-6.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(40, 24, 8, 0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  function Game(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = new WOW.Input(canvas);
    this.fx = new WOW.Fx();
    this.onComplete = [];
    this.onOver = [];
    this.mode = 'title';
    this.side = null;
    this.decorT = 0;
    this.levelIndex = 0;
    this.level = WOW.LEVELS[0];
    this.planePick = 0;
    this.card = null;
    this.best = 0;
    try { this.best = Number(localStorage.getItem('wow.best')) || 0; } catch (err) { /* private mode */ }
    /* Furthest sortie reached, so a closed tab does not send the player back to Dunkirk. */
    this.progress = null;
    try {
      const saved = JSON.parse(localStorage.getItem('wow.progress') || 'null');
      if (saved && saved.i > 0 && saved.i < WOW.LEVELS.length) this.progress = saved;
    } catch (err) { /* private mode or bad JSON */ }
    this.tutored = false;
    try { this.tutored = localStorage.getItem('wow.tutored') === '1'; } catch (err) { /* private mode */ }
    /* Best points scored inside each sortie, so a replay has something to beat. */
    this.records = {};
    try { this.records = JSON.parse(localStorage.getItem('wow.records') || '{}') || {}; } catch (err) { this.records = {}; }
    this.newRecord = false;
    this.tips = null;
    this.tip = null;
    this.tipClock = 0;
    this.sortieStart = null;
    this.prePause = 'playing';
    this.lastMode = this.mode;
    this.modeAge = 0;
    this.endSubY = 0;
    this.pauseItems = [];
    this.sideways = false;
    this.gradCache = {};
    this.phone = WOW.isPhone();
    const self = this;
    window.addEventListener('resize', function () { self.phone = WOW.isPhone(); });
    this.input.hudHit = function (x, y) { return self.hudHit(x, y); };
    this.resetWorld();
  }

  /* Gradients depend only on the stage size, so build each once instead of every frame. */
  Game.prototype.grad = function (key, make) {
    const k = key + ':' + WOW.W + 'x' + WOW.H;
    let g = this.gradCache[k];
    if (!g) {
      g = make(this.ctx);
      this.gradCache[k] = g;
    }
    return g;
  };

  Game.prototype.resetWorld = function () {
    this.player = new WOW.Player();
    this.waves = new WOW.WaveManager(this.level);
    this.enemies = [];
    this.playerShots = [];
    this.enemyShots = [];
    this.powerups = [];
    this.medals = [];
    this.spawnQ = [];
    this.ground = [];
    this.bursts = [];
    this.escorts = [];
    this.escortHome = false;
    this.newRecord = false;
    this.flakT = 1.1;
    this.score = 0;
    this.chain = 0;
    this.mult = 1;
    this.maxMult = 1;
    this.comboT = 0;
    this.downs = 0;
    this.time = 0;
    this.shake = 0;
    this.shakeMag = 0;
    this.shakeDur = 0;
    this.shakeLeft = 0;
    this.hitStop = 0;
    this.banner = null;
    this.deathT = 0;
    this.pendingVictory = 0;
    this.completeSent = false;
    this.overSent = false;
    this.fx.parts.length = 0;
    this.fx.floats.length = 0;
    this.fx.flash = 0;
    this.scrollFar = 0;
    this.scrollMid = 0;
    this.scrollHigh = 0;
    this.midClouds = [];
    this.highClouds = [];
    this.puffs = [];
    this.pieces = [];
    this.puffT = 4.2;
    this.pieceT = 7;
    this.foam = [];
    for (let i = 0; i < 4; i++) {
      this.midClouds.push({
        x: Math.random() * WOW.W,
        y: Math.random() * WOW.H,
        s: 120 + Math.random() * 70,
        a: 0.32 + Math.random() * 0.16,
      });
    }
    for (let i = 0; i < 3; i++) {
      this.highClouds.push({
        x: Math.random() * WOW.W,
        y: Math.random() * WOW.H,
        s: 72 + Math.random() * 36,
        a: 0.15 + Math.random() * 0.1,
      });
    }
    this.spawnPiece(true);
    for (let i = 0; i < 56; i++) {
      this.foam.push({
        x: Math.random() * WOW.W,
        y: Math.random() * WOW.H,
        r: 0.8 + Math.random() * 2,
        a: 0.06 + Math.random() * 0.12,
        sp: 0.55 + Math.random() * 0.7,
      });
    }
  };

  Game.prototype.sortieIndex = function (save) {
    if (!save || !save.levelId) return 0;
    for (let i = 0; i < WOW.LEVELS.length; i++) {
      if (WOW.LEVELS[i].id === save.levelId) return i;
    }
    return 0;
  };

  /* Fresh sortie. save carries score, lives, weapon tier, and bombs. */
  Game.prototype.beginSortie = function (index, save) {
    this.levelIndex = WOW.clamp(index, 0, WOW.LEVELS.length - 1);
    this.level = WOW.LEVELS[this.levelIndex];
    WOW.LEVEL = this.level;
    this.mode = 'playing';
    this.resetWorld();
    if (save) {
      if (save.lives != null) this.player.lives = save.lives;
      if (save.weaponTier != null) this.player.tier = WOW.clamp(save.weaponTier, 0, WOW.WEAPONS.length - 1);
      if (save.bombs != null) this.player.bombs = save.bombs;
      if (save.score != null) this.score = save.score;
    }
    const roster = WOW.PLANES || [];
    const picked = roster[this.planePick] || roster[0];
    this.player.applyCraft(this.level.craft || (picked ? picked.id : 'spitfire'));
    /* Checkpoint: a retry restores the weapon and bombs this sortie started with. */
    this.sortieStart = { weaponTier: this.player.tier, bombs: this.player.bombs, score: this.score };
    this.saveProgress();
    this.side = this.level.side ? new WOW.SideRun(this) : null;
    this.setupTips();
    this.fitStage();
    this.mode = 'playing';
    this.card = { text: this.level.card || this.level.name, age: 0, sub: '' };
    /* Say so when the mission swaps out the aircraft picked on the title. */
    const lock = this.level.craft;
    if (lock && !(picked && picked.id === lock) && WOW.CRAFT_NAMES && WOW.CRAFT_NAMES[lock]) {
      this.card.sub = 'THIS SORTIE YOU FLY THE ' + WOW.CRAFT_NAMES[lock];
    }
    this.banner = null;
    WOW.audio.ensure();
  };

  Game.prototype.saveProgress = function () {
    if (this.levelIndex <= 0) return;
    if (this.progress && this.progress.i > this.levelIndex) return;
    this.progress = { i: this.levelIndex, tier: this.player.tier, bombs: this.player.bombs };
    try { localStorage.setItem('wow.progress', JSON.stringify(this.progress)); } catch (err) { /* private mode */ }
  };

  Game.prototype.continueSaved = function () {
    const p = this.progress;
    if (!p) return;
    this.beginSortie(p.i, { weaponTier: p.tier || 0, bombs: Math.max(WOW.PLAYER.bombs, p.bombs || 0) });
  };

  Game.prototype.retrySortie = function () {
    const s = this.sortieStart || {};
    this.beginSortie(this.levelIndex, {
      weaponTier: s.weaponTier || 0,
      bombs: Math.max(WOW.PLAYER.bombs, s.bombs || 0),
    });
  };

  Game.prototype.toTitle = function () {
    this.mode = 'title';
    this.side = null;
    this.levelIndex = 0;
    this.level = WOW.LEVELS[0];
    WOW.LEVEL = this.level;
    this.tips = null;
    this.tip = null;
  };

  /* First-run coaching on Dunkirk only. Each line shows once, then never again. */
  Game.prototype.setupTips = function () {
    this.tip = null;
    this.tipClock = 0;
    this.tips = null;
    if (this.tutored || this.levelIndex !== 0) return;
    const input = this.input;
    const game = this;
    const touch = function () { return input.lastTouch || game.phone; };
    this.tips = [
      { at: 2.6, text: function () { return touch() ? 'DRAG ANYWHERE TO FLY · GUNS FIRE THEMSELVES' : 'ARROWS / WASD TO FLY · GUNS FIRE THEMSELVES'; } },
      { at: 9.0, text: function () { return 'DOWN THE LEADER · CATCH CRATES TO UPGRADE'; } },
      { at: 21.0, text: function () { return touch() ? 'IN TROUBLE? TAP BOMB TO CLEAR THE SKY' : 'IN TROUBLE? X DROPS A BOMB'; } },
      { at: 31.0, text: function () { return 'QUICK KILLS CHAIN THE SCORE UP TO x5'; } },
    ];
  };

  Game.prototype.tickTips = function (dt) {
    if (this.tip) {
      this.tip.t -= dt;
      if (this.tip.t <= 0) this.tip = null;
    }
    if (!this.tips) return;
    this.tipClock += dt;
    const next = this.tips[0];
    if (next && !this.tip && this.tipClock >= next.at) {
      this.tips.shift();
      this.tip = { text: next.text(), t: 3.4 };
    }
    if (!this.tips.length) {
      this.tips = null;
      this.tutored = true;
      try { localStorage.setItem('wow.tutored', '1'); } catch (err) { /* private mode */ }
    }
  };

  /* Bismarck uses a wide stage. Every other sortie stays 480×720. */
  Game.prototype.fitStage = function () {
    const side = this.mode !== 'title' && this.level && this.level.side;
    const w = side ? 800 : 480;
    const h = side ? 450 : 720;
    if (this.canvas && this.sideClass !== !!side) {
      this.sideClass = !!side;
      this.canvas.classList.toggle('side', !!side);
    }
    if (WOW.W === w && WOW.H === h && this.canvas && this.canvas.width === w * WOW.SCALE) return;
    WOW.W = w;
    WOW.H = h;
    if (!this.canvas) return;
    this.canvas.width = w * WOW.SCALE;
    this.canvas.height = h * WOW.SCALE;
    this.ctx = this.canvas.getContext('2d');
  };

  Game.prototype.startLevel = function (save) {
    this.beginSortie(this.sortieIndex(save), save);
  };

  Game.prototype.continueSortie = function () {
    if (this.levelIndex >= WOW.LEVELS.length - 1) {
      this.startLevel();
      return;
    }
    this.beginSortie(this.levelIndex + 1, {
      lives: this.player.lives,
      weaponTier: this.player.tier,
      bombs: this.player.bombs,
      score: this.score,
    });
  };

  Game.prototype.noteRecord = function () {
    if (!this.level) return;
    const gained = Math.max(0, this.score - ((this.sortieStart && this.sortieStart.score) || 0));
    this.sortieGained = gained;
    const prev = Number(this.records[this.level.id]) || 0;
    this.newRecord = gained > prev;
    if (!this.newRecord) return;
    this.records[this.level.id] = gained;
    try { localStorage.setItem('wow.records', JSON.stringify(this.records)); } catch (err) { /* private mode */ }
  };

  Game.prototype.noteScore = function () {
    if (this.score <= this.best) return;
    this.best = this.score;
    try { localStorage.setItem('wow.best', String(this.best)); } catch (err) { /* private mode */ }
  };

  Game.prototype.pause = function () {
    if (this.mode === 'playing' || this.mode === 'dying') {
      this.prePause = this.mode;
      this.mode = 'paused';
      this.input.releasePointer();
    }
  };

  Game.prototype.resume = function () {
    if (this.mode === 'paused') this.mode = this.prePause || 'playing';
  };

  Game.prototype.getScore = function () {
    return this.score;
  };

  Game.prototype.getState = function () {
    const tier = this.player ? this.player.tier : 0;
    return {
      score: this.score,
      lives: this.player ? this.player.lives : 0,
      weaponTier: tier,
      weaponName: WOW.WEAPONS[tier].name,
      bombs: this.player ? this.player.bombs : 0,
      laser: this.player ? this.player.laser : 0,
      craft: this.player && this.player.craft ? this.player.craft.id : 'spitfire',
      mode: this.mode,
      levelId: this.level ? this.level.id : WOW.LEVELS[0].id,
      levelName: this.level ? this.level.name : WOW.LEVELS[0].name,
    };
  };

  Game.prototype.onLevelComplete = function (fn) { this.onComplete.push(fn); };
  Game.prototype.onGameOver = function (fn) { this.onOver.push(fn); };

  Game.prototype.emitOver = function () {
    if (this.overSent) return;
    this.overSent = true;
    this.noteScore();
    const state = this.getState();
    for (let i = 0; i < this.onOver.length; i++) this.onOver[i](state);
    window.dispatchEvent(new CustomEvent('wings:gameover', { detail: state }));
  };

  Game.prototype.finishLevel = function () {
    this.mode = 'victory';
    this.noteScore();
    this.noteRecord();
    if (this.completeSent) return;
    this.completeSent = true;
    const state = this.getState();
    for (let i = 0; i < this.onComplete.length; i++) this.onComplete[i](state);
    window.dispatchEvent(new CustomEvent('wings:complete', { detail: state }));
  };

  Game.prototype.livingCount = function () {
    let n = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].alive && !this.enemies[i].boss) n++;
    }
    return n;
  };

  Game.prototype.bossAlive = function () {
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].alive && this.enemies[i].boss) return true;
    }
    return false;
  };

  Game.prototype.bossRef = function () {
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].alive && this.enemies[i].boss) return this.enemies[i];
    }
    return null;
  };

  Game.prototype.queueEnemy = function (enemy) {
    this.spawnQ.push(enemy);
  };

  /* Crate pickup. Past rockets, a crate arms the timed heavy cannon and adds a bomb. */
  Game.prototype.grantUpgrade = function (x, y) {
    const p = this.player;
    if (p.tier < WOW.WEAPONS.length - 1) {
      p.tier += 1;
      this.banner = { text: WOW.WEAPONS[p.tier].name, t: 1.45 };
    } else {
      p.laser = Math.min(10, p.laser + WOW.LASER_TIME);
      p.bombs = Math.min(5, p.bombs + 1);
      this.banner = { text: 'HEAVY CANNON', t: 1.45 };
    }
    this.score += WOW.SCORE.crate;
    this.fx.explode(x, y, 'pickup');
    this.fx.float(x, y - 18, '+50', '#ffe08a');
    WOW.audio.pickup();
  };

  /* Peak offset is 3–5 playfield pixels, then a linear fade across 150–250ms. */
  Game.prototype.addShake = function (px) {
    const mag = Math.max(3, Math.min(5, px));
    const dur = 0.15 + Math.random() * 0.1;
    if (!(this.shakeLeft > 0) || mag >= this.shakeMag) {
      this.shakeMag = mag;
      this.shakeDur = dur;
      this.shakeLeft = dur;
    }
    this.shake = this.shakeMag;
  };

  Game.prototype.decayShake = function (dt) {
    if (!(this.shakeLeft > 0)) {
      this.shake = 0;
      return;
    }
    this.shakeLeft -= dt;
    if (this.shakeLeft <= 0) {
      this.shakeLeft = 0;
      this.shakeMag = 0;
      this.shake = 0;
      return;
    }
    this.shake = this.shakeMag * (this.shakeLeft / this.shakeDur);
  };

  Game.prototype.tickHitFlash = function () {
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].hitFlash > 0) this.enemies[i].hitFlash -= 1;
    }
    for (let i = 0; i < this.ground.length; i++) {
      if (this.ground[i].hitFlash > 0) this.ground[i].hitFlash -= 1;
    }
  };

  /* A kill inside the window steps 1x through 5x. Damage clears it. */
  Game.prototype.award = function (base, x, y, kind) {
    if (this.comboT > 0) this.chain += 1;
    else this.chain = 1;
    this.mult = Math.min(5, this.chain);
    if (this.mult > this.maxMult) this.maxMult = this.mult;
    this.comboT = WOW.COMBO_WINDOW;
    if (kind === 'plane') this.downs += 1;
    const pts = base * this.mult;
    this.score += pts;
    this.fx.float(x, y - 12, String(pts), '#fff6d8');
  };

  Game.prototype.breakCombo = function () {
    this.chain = 0;
    this.mult = 1;
    this.comboT = 0;
  };

  /* RAF ranks in order. "Ace" is a title for five or more victories, not a rank. */
  Game.prototype.rankFor = function (score) {
    if (score >= 16000) return 'GROUP CAPTAIN';
    if (score >= 8000) return 'WING COMMANDER';
    if (score >= 3000) return 'SQUADRON LEADER';
    if (score >= 2200) return 'FLIGHT LIEUTENANT';
    if (score >= 1600) return 'FLYING OFFICER';
    if (score >= 1200) return 'PILOT OFFICER';
    return 'FLIGHT SERGEANT';
  };

  Game.prototype.titleFor = function (downs) {
    return downs >= 5 ? 'ACE' : '';
  };

  Game.prototype.collectMedal = function (medal) {
    const bonus = WOW.SCORE.medal * this.mult;
    this.score += bonus;
    this.comboT = Math.min(WOW.COMBO_WINDOW, this.comboT + 1.5);
    this.fx.float(medal.x, medal.y - 14, '+' + bonus, '#ffe08a');
    this.fx.burst(medal.x, medal.y, 'spark');
    WOW.audio.pickup();
  };

  Game.prototype.onKill = function (enemy) {
    const big = enemy.boss || enemy.type === 'bomber';
    this.fx.explode(enemy.x, enemy.y, enemy.boss ? 'boss' : big ? 'big' : 'small');
    /* A long hull goes up along its length, not just in the middle. */
    if (enemy.span) {
      this.fx.explode(enemy.x - enemy.span * 0.7, enemy.y, 'big');
      this.fx.explode(enemy.x + enemy.span * 0.7, enemy.y, 'big');
    }
    if (big) this.addShake(enemy.boss ? 5 : 4);
    /* A beat of hit-stop sells the big kills. hitStop existed but was never set. */
    if (enemy.boss) this.hitStop = Math.max(this.hitStop, 0.09);
    else if (enemy.type === 'bomber') this.hitStop = Math.max(this.hitStop, 0.04);
    WOW.audio.explode(!!enemy.boss || enemy.type === 'bomber');
    this.award(enemy.score, enemy.x, enemy.y, enemy.pattern === 'gun' || enemy.surface ? 'gun' : 'plane');
    if (enemy.leader || enemy.boss || enemy.type === 'elite' || enemy.type === 'bomber') {
      this.medals.push(new WOW.Medal(enemy.x, enemy.y + 6));
    }
    if (enemy.forceDrop || Math.random() < enemy.drop) {
      this.powerups.push(new WOW.PowerUp(enemy.x, enemy.y));
    }
    if (this.level && this.level.escort && !this.escortHome && this.player.escortLeft <= 0 && this.player.escort < 1) {
      this.player.escort = Math.min(1, this.player.escort + 0.08);
      if (this.player.escort >= 1 && !this.player.escortReady) {
        this.player.escortReady = true;
        this.banner = { text: 'ESCORT READY', t: 1.35 };
      }
    }
    if (enemy.boss) this.pendingVictory = 1.55;
  };

  Game.prototype.tickBanner = function (dt) {
    if (this.banner) {
      this.banner.t -= dt;
      if (this.banner.t <= 0) this.banner = null;
    }
  };

  Game.prototype.updateBackground = function (dt) {
    const far = WOW.PARALLAX.base * WOW.PARALLAX.far;
    const mid = WOW.PARALLAX.base * WOW.PARALLAX.mid;
    const high = WOW.PARALLAX.base * WOW.PARALLAX.high;
    this.scrollFar += far * dt;
    this.scrollMid += mid * dt;
    this.scrollHigh += high * dt;
    const wrap = function (list, speed) {
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        o.y += speed * dt;
        if (o.y > WOW.H + 100) {
          o.y = -110 - Math.random() * 50;
          o.x = 24 + Math.random() * (WOW.W - 48);
        }
      }
    };
    const cull = function (list, speed) {
      for (let i = list.length - 1; i >= 0; i--) {
        list[i].y += speed * dt;
        if (list[i].y > WOW.H + 90) list.splice(i, 1);
      }
    };
    for (let i = 0; i < this.foam.length; i++) {
      const f = this.foam[i];
      f.y += far * f.sp * dt;
      if (f.y > WOW.H + 20) f.y = -10;
    }
    wrap(this.midClouds, mid);
    wrap(this.highClouds, high);
    cull(this.puffs, mid);
    cull(this.pieces, far);
    this.puffT -= dt;
    if (this.puffT <= 0) {
      this.puffT = 3.6 + Math.random() * 2.6;
      if (this.puffs.length < 5) {
        this.puffs.push({
          x: 36 + Math.random() * (WOW.W - 72),
          y: -28,
          r: 16 + Math.random() * 18,
          a: 0.16 + Math.random() * 0.1,
        });
      }
    }
    this.pieceT -= dt;
    if (this.pieceT <= 0) {
      this.pieceT = 8 + Math.random() * 5;
      this.spawnPiece(false);
    }
  };

  Game.prototype.spawnPiece = function (onScreen) {
    if (this.pieces.length >= 2) return;
    const scene = this.mode === 'title' ? 'sea' : ((this.level && this.level.scenery) || 'sea');
    const land = scene === 'forest' || scene === 'reich';
    const kind = land ? 'runway' : (Math.random() < 0.62 ? 'ship' : 'island');
    let x = 120 + Math.random() * (WOW.W - 240);
    if (kind === 'runway') x = Math.random() < 0.5 ? 92 : WOW.W - 92;
    else if (scene === 'cliffs') x = 250 + Math.random() * 120;
    else if (scene === 'dunkirk') x = 360 + Math.random() * 70;
    else if (scene === 'normandy') x = 400 + Math.random() * 40;
    this.pieces.push({
      kind: kind,
      x: x,
      y: onScreen ? 80 + Math.random() * (WOW.H - 160) : -70 - Math.random() * 80,
      w: kind === 'ship' ? 46 : kind === 'runway' ? 108 : 74,
    });
  };

  Game.prototype.stepActors = function (dt) {
    for (let i = 0; i < this.enemies.length; i++) this.enemies[i].update(dt, this);
    for (let i = 0; i < this.playerShots.length; i++) this.playerShots[i].update(dt);
    for (let i = 0; i < this.enemyShots.length; i++) this.enemyShots[i].update(dt);
    this.popRockets();
    for (let i = 0; i < this.powerups.length; i++) this.powerups[i].update(dt);
    for (let i = 0; i < this.medals.length; i++) this.medals[i].update(dt);
    for (let i = 0; i < this.ground.length; i++) this.ground[i].update(dt, this);
    this.collide();
    this.sweep();
    if (this.spawnQ.length) {
      for (let i = 0; i < this.spawnQ.length; i++) this.enemies.push(this.spawnQ[i]);
      this.spawnQ.length = 0;
    }
    this.fx.update(dt);
  };

  /* Time-fused rockets burst into a ring of shrapnel where they were aimed. */
  Game.prototype.popRockets = function () {
    const list = this.enemyShots;
    const n = list.length;
    for (let i = 0; i < n; i++) {
      const r = list[i];
      if (!r.popped) continue;
      r.popped = false;
      this.fx.explode(r.x, r.y, 'small');
      if (list.length > 120) continue;
      const turn = Math.random() * Math.PI;
      for (let k = 0; k < r.burstN; k++) {
        const a = turn + (k / r.burstN) * Math.PI * 2;
        list.push(new WOW.Projectile(r.x, r.y, Math.cos(a) * r.burstSpeed, Math.sin(a) * r.burstSpeed, { r: 3.5, dmg: 1, life: 3 }));
      }
    }
  };

  /* Swordfish ordnance hits large ships and bosses harder. Fighters are unchanged. */
  Game.prototype.payload = function (enemy, dmg) {
    const craft = this.player && this.player.craft;
    const bonus = craft && craft.shipBonus;
    if (!bonus || !enemy) return dmg;
    if (enemy.boss || enemy.type === 'bomber' || (enemy.w || 0) >= 140) return dmg * bonus;
    return dmg;
  };

  Game.prototype.blast = function (x, y, radius, dmg) {
    this.fx.explode(x, y, 'small');
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.alive) continue;
      const dist = e.gap(x, y);
      const limit = radius + e.r;
      if (dist >= limit) continue;
      const fall = 1 - dist / limit;
      e.hurt(Math.max(1, this.payload(e, dmg) * (0.4 + 0.6 * fall)), this);
    }
    for (let i = 0; i < this.ground.length; i++) {
      const tank = this.ground[i];
      if (!tank.alive) continue;
      const dist = Math.hypot(tank.x - x, tank.y - y);
      const limit = radius + tank.r;
      if (dist >= limit) continue;
      const fall = 1 - dist / limit;
      tank.hurt(Math.max(1, dmg * (0.4 + 0.6 * fall)), this);
    }
  };

  Game.prototype.collide = function () {
    const p = this.player;
    for (let s = 0; s < this.playerShots.length; s++) {
      const shot = this.playerShots[s];
      if (!shot.alive) continue;
      if (shot.rocket) {
        let struck = false;
        for (let i = 0; i < this.enemies.length; i++) {
          const e = this.enemies[i];
          if (e.alive && e.hitBy(shot.x, shot.y, shot.r)) {
            struck = true;
            break;
          }
        }
        if (!struck) {
          for (let g = 0; g < this.ground.length; g++) {
            const tank = this.ground[g];
            if (tank.alive && WOW.hit(shot.x, shot.y, shot.r, tank.x, tank.y, tank.r)) {
              struck = true;
              break;
            }
          }
        }
        if (struck) {
          shot.alive = false;
          this.blast(shot.x, shot.y, shot.splash || 36, shot.dmg);
        }
        continue;
      }
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (!e.alive) continue;
        if (e.hitBy(shot.x, shot.y, shot.r)) {
          shot.alive = false;
          e.hurt(this.payload(e, shot.dmg), this);
          this.fx.burst(shot.x, shot.y, 'spark');
          break;
        }
      }
      if (!shot.alive) continue;
      for (let g = 0; g < this.ground.length; g++) {
        const tank = this.ground[g];
        if (!tank.alive) continue;
        if (WOW.hit(shot.x, shot.y, shot.r, tank.x, tank.y, tank.r)) {
          shot.alive = false;
          tank.hurt(shot.dmg, this);
          this.fx.burst(shot.x, shot.y, 'spark');
          break;
        }
      }
    }
    if (!p.alive) return;
    for (let s = 0; s < this.enemyShots.length; s++) {
      const shot = this.enemyShots[s];
      if (!shot.alive) continue;
      const dx = shot.x - p.x;
      const dy = shot.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist < shot.r + (p.hitR || WOW.PLAYER.hitR)) {
        shot.alive = false;
        p.hit(this);
        return;
      }
      if (!shot.grazed && dist < 24) {
        shot.grazed = true;
        this.score += WOW.SCORE.graze;
        this.fx.burst(shot.x, shot.y, 'muzzle');
      }
    }
    if (!p.alive) return;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.alive || e.surface) continue;
      if (WOW.hit(p.x, p.y, p.hitR || WOW.PLAYER.hitR, e.x, e.y, e.r * 0.72)) {
        p.hit(this);
        if (!e.boss) e.hurt(8, this);
        return;
      }
    }
    for (let i = 0; i < this.powerups.length; i++) {
      const c = this.powerups[i];
      if (!c.alive) continue;
      if (WOW.hit(p.x, p.y, 14, c.x, c.y, c.r)) {
        c.alive = false;
        this.grantUpgrade(c.x, c.y);
      }
    }
    for (let i = 0; i < this.medals.length; i++) {
      const medal = this.medals[i];
      if (!medal.alive) continue;
      if (WOW.hit(p.x, p.y, 14, medal.x, medal.y, medal.r)) {
        medal.alive = false;
        this.collectMedal(medal);
      }
    }
  };

  function isAlive(o) { return o.alive; }

  /* In-place compaction: six fresh arrays per frame were steady GC churn on phones. */
  Game.prototype.sweep = function () {
    WOW.compact(this.enemies, isAlive);
    WOW.compact(this.playerShots, isAlive);
    WOW.compact(this.enemyShots, isAlive);
    WOW.compact(this.powerups, isAlive);
    WOW.compact(this.medals, isAlive);
    WOW.compact(this.ground, isAlive);
  };

  Game.prototype.respawn = function () {
    const p = this.player;
    p.alive = true;
    p.x = WOW.W / 2;
    p.y = WOW.H - 120;
    p.prevX = p.x;
    p.iFrames = 2.3;
    p.hp = p.maxHp || 1;
    p.spawn = 0.28;
    p.laser = 0;
    this.enemyShots.length = 0;
    this.mode = 'playing';
  };

  Game.prototype.updateEscorts = function (dt) {
    const p = this.player;
    if (!p) return;
    /* Schweinfurt: the P-47s reach the limit of their range and turn for home. */
    const lv = this.level;
    if (lv && lv.escortUntil && !this.escortHome && this.waves && this.waves.t >= lv.escortUntil) {
      this.escortHome = true;
      p.escort = 0;
      p.escortReady = false;
      p.escortLeft = 0;
      this.banner = { text: 'ESCORT TURNING BACK', t: 2.2 };
    }
    if (this.escortHome) {
      for (let i = this.escorts.length - 1; i >= 0; i--) {
        const escort = this.escorts[i];
        escort.y -= 300 * dt;
        escort.x += escort.side * 90 * dt;
        if (escort.y < -80) this.escorts.splice(i, 1);
      }
      return;
    }
    if (p.escortLeft <= 0) return;
    p.escortLeft = Math.max(0, p.escortLeft - dt);
    for (let i = 0; i < this.escorts.length; i++) {
      const escort = this.escorts[i];
      const tx = p.x + escort.side * 86;
      const ty = p.y + 20;
      escort.x += (tx - escort.x) * Math.min(1, dt * 4.2);
      escort.y += (ty - escort.y) * Math.min(1, dt * 4.2);
      escort.cool -= dt;
      if (escort.cool <= 0) {
        escort.cool = 0.12;
        this.playerShots.push(new WOW.Projectile(
          escort.x, escort.y - 18, escort.side * 36, -WOW.SHOT_SPEED * 0.9,
          { friendly: true, dmg: 1, r: 3 }
        ));
      }
    }
    if (p.escortLeft <= 0) this.escorts.length = 0;
  };

  Game.prototype.spawnBurst = function () {
    const p = this.player;
    let x = 60;
    let y = 120;
    for (let n = 0; n < 6; n++) {
      x = 46 + Math.random() * (WOW.W - 92);
      y = 64 + Math.random() * (WOW.H * 0.58);
      if (!p || Math.hypot(x - p.x, y - p.y) > 78) break;
    }
    this.bursts.push({ x: x, y: y, t: 0.92, hit: false, r: 30 });
  };

  Game.prototype.updateFlak = function (dt) {
    if (!this.level || !this.level.flakEvery) return;
    this.flakT -= dt;
    if (this.flakT <= 0) {
      this.flakT = this.level.flakEvery * (0.72 + Math.random() * 0.55);
      this.spawnBurst();
    }
    const p = this.player;
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const burst = this.bursts[i];
      burst.t -= dt;
      if (!burst.hit && burst.t <= 0.34 && burst.t > 0.06 && p && p.alive) {
        if (WOW.hit(p.x, p.y, p.hitR || 8, burst.x, burst.y, burst.r * 0.72)) {
          burst.hit = true;
          p.hit(this);
        }
      }
      if (burst.t <= 0) this.bursts.splice(i, 1);
    }
  };

  Game.prototype.update = function (dt) {
    this.time += dt;
    this.updateBackground(dt);
    this.tickBanner(dt);
    this.comboT = Math.max(0, this.comboT - dt);
    if (this.comboT <= 0) {
      this.chain = 0;
      this.mult = 1;
    }

    this.tickTips(dt);
    if (this.side && this.mode === 'playing') {
      this.side.update(dt);
      this.fx.update(dt);
      if (this.pendingVictory > 0) {
        this.pendingVictory -= dt;
        if (this.pendingVictory <= 0) this.finishLevel();
      }
      return;
    }

    if (this.mode === 'dying') {
      this.deathT -= dt;
      this.stepActors(dt);
      if (this.deathT <= 0) this.respawn();
      return;
    }

    this.player.update(dt, this);
    this.updateEscorts(dt);
    this.updateFlak(dt);
    this.waves.update(dt, this);
    this.stepActors(dt);
    if (this.pendingVictory > 0 && this.mode === 'playing') {
      this.pendingVictory -= dt;
      if (this.pendingVictory <= 0) this.finishLevel();
    }
  };

  /* On-screen buttons while flying. Returns the id the input layer should press. */
  Game.prototype.pauseButton = function () {
    return { x: WOW.W - 28, y: 76, r: 15 };
  };

  Game.prototype.hudHit = function (x, y) {
    if (this.mode !== 'playing' && this.mode !== 'dying') return null;
    const pb = this.pauseButton();
    if (Math.hypot(x - pb.x, y - pb.y) < pb.r + 10) return 'pause';
    if (this.side) return null;
    if (x < 118 && y > WOW.H - 50) return 'bomb';
    if (this.level && this.level.escort && x < 180 && y > WOW.H - 80 && y <= WOW.H - 50) return 'escort';
    return null;
  };

  Game.prototype.continueRowY = function () {
    return 348;
  };

  Game.prototype.onEndSub = function (y) {
    return this.endSubY > 0 && Math.abs(y - (this.endSubY - 4)) < 15;
  };

  Game.prototype.pauseItemAt = function (x, y) {
    for (let i = 0; i < this.pauseItems.length; i++) {
      const item = this.pauseItems[i];
      if (x > item.x0 && x < item.x1 && Math.abs(y - (item.y - 5)) < 15) return item.id;
    }
    return null;
  };

  Game.prototype.handleMeta = function () {
    const input = this.input;
    if (input.pressed('KeyM')) {
      WOW.audio.ensure();
      WOW.audio.toggle();
    }
    if (this.mode !== this.lastMode) {
      this.lastMode = this.mode;
      this.modeAge = 0;
    }
    const settled = this.modeAge >= WOW.END_GRACE;
    if (this.mode === 'title') {
      if (input.pressed('ArrowLeft') || input.pressed('ArrowUp') || input.pressed('KeyA')) this.cyclePlane(-1);
      if (input.pressed('ArrowRight') || input.pressed('ArrowDown') || input.pressed('KeyD')) this.cyclePlane(1);
      if (this.progress && input.pressed('KeyC')) this.continueSaved();
      else if (input.pointer.edge) {
        const row = this.planeRowAt(input.pointer.x, input.pointer.y);
        if (this.progress && row < 0 && Math.abs(input.pointer.y - (this.continueRowY() - 5)) < 15) this.continueSaved();
        else if (row >= 0) {
          if (row === this.planePick) this.startLevel();
          else this.planePick = row;
        } else this.startLevel();
      } else if (input.pressed('Enter') || input.pressed('Space')) this.startLevel();
    } else if (this.mode === 'playing' || this.mode === 'dying') {
      if (input.pressed('Escape') || input.pressed('KeyP') || input.tapped('pause')) this.pause();
      if (input.pressed('KeyF')) this.player.auto = !this.player.auto;
    } else if (this.mode === 'paused') {
      if (this.sideways) return;
      const pick = input.pointer.edge ? this.pauseItemAt(input.pointer.x, input.pointer.y) : null;
      if (pick === 'sound') {
        WOW.audio.ensure();
        WOW.audio.toggle();
      } else if (pick === 'quit' || input.pressed('KeyQ')) {
        this.toTitle();
      } else if (pick === 'resume' || input.pressed('Escape') || input.pressed('KeyP') || input.pressed('Enter')) {
        this.resume();
      }
    } else if (this.mode === 'gameover') {
      if (!settled) return;
      if (input.pressed('KeyR') || (input.pointer.edge && this.onEndSub(input.pointer.y))) this.toTitle();
      else if (input.pressed('Enter') || input.pointer.edge) this.retrySortie();
    } else if (this.mode === 'victory') {
      if (!settled) return;
      const last = this.levelIndex >= WOW.LEVELS.length - 1;
      const sub = !last && input.pointer.edge && this.onEndSub(input.pointer.y);
      if (input.pressed('KeyR') || sub) this.retrySortie();
      else if (!last && (input.pressed('Enter') || input.pointer.edge)) this.continueSortie();
      else if (last && (input.pressed('Enter') || input.pointer.edge)) this.startLevel();
    }
  };

  Game.prototype.frame = function (dt) {
    this.fitStage();
    /* Vertical sorties on a phone held sideways: pause and ask for portrait. */
    const wide = window.innerWidth > window.innerHeight + 30;
    this.sideways = !!(this.phone && wide && this.level && !this.level.side && this.mode !== 'title');
    if (this.sideways && (this.mode === 'playing' || this.mode === 'dying')) this.pause();
    if (this.mode !== 'paused') {
      this.decorT += dt;
      this.decayShake(dt);
      this.tickCard(dt);
    }
    if (this.hitStop > 0 && (this.mode === 'playing' || this.mode === 'dying')) {
      this.hitStop -= dt;
    } else if (this.mode === 'playing' || this.mode === 'dying') {
      this.update(dt);
    } else if (this.mode !== 'paused') {
      this.updateBackground(dt);
      this.tickBanner(dt);
      this.fx.update(dt);
    }
    this.draw();
    if (this.mode !== 'paused') this.tickHitFlash();
    this.modeAge += dt;
    this.handleMeta();
    this.input.endFrame();
  };

  Game.prototype.draw = function () {
    const ctx = this.ctx;
    ctx.setTransform(WOW.SCALE, 0, 0, WOW.SCALE, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.clearRect(0, 0, WOW.W, WOW.H);
    ctx.save();
    if (this.shake > 0) {
      const kick = this.shake * 2;
      ctx.translate((Math.random() - 0.5) * kick, (Math.random() - 0.5) * kick);
    }
    if (this.side && this.mode !== 'title') {
      this.side.draw(ctx);
      this.fx.draw(ctx);
    } else {
      this.drawLayer1(ctx);
      if (this.mode !== 'title') this.drawAltitudeShadows(ctx);
      this.drawLayer2(ctx);
      if (this.mode !== 'title') {
        for (let i = 0; i < this.ground.length; i++) this.ground[i].draw(ctx);
        for (let i = 0; i < this.powerups.length; i++) this.powerups[i].draw(ctx);
        for (let i = 0; i < this.medals.length; i++) this.medals[i].draw(ctx);
        for (let i = 0; i < this.enemies.length; i++) this.enemies[i].draw(ctx);
        this.drawEscorts(ctx);
        if (this.player.alive) this.player.draw(ctx, this.input.focusHeld());
        this.drawLayer3(ctx);
        this.drawBursts(ctx);
        for (let i = 0; i < this.enemyShots.length; i++) this.enemyShots[i].draw(ctx);
        for (let i = 0; i < this.playerShots.length; i++) this.playerShots[i].draw(ctx);
        this.fx.draw(ctx);
      } else {
        this.drawLayer3(ctx);
      }
    }
    ctx.restore();
    this.drawVignette(ctx);
    if (this.mode !== 'title') this.drawHUD(ctx);
    this.drawBanner(ctx);
    this.drawCard(ctx);
    this.drawTip(ctx);
    const touch = this.input.lastTouch || this.phone;
    this.endSubY = 0;
    if (this.mode === 'title') this.drawTitle(ctx);
    else if (this.mode === 'paused') this.drawPause(ctx);
    else if (this.mode === 'gameover') {
      this.drawEnd(ctx, 'SHOT DOWN', touch ? 'TAP TO RETRY THE SORTIE' : 'ENTER TO RETRY', touch ? '[ BACK TO TITLE ]' : 'R  BACK TO TITLE');
    } else if (this.mode === 'victory') {
      const last = this.levelIndex >= WOW.LEVELS.length - 1;
      const title = last ? 'SORTIES COMPLETE' : this.level.clear;
      let hint = last ? 'ENTER TO FLY AGAIN' : this.level.nextHint;
      if (touch) hint = hint.replace(/^ENTER/, 'TAP');
      const sub = last ? '' : (touch ? '[ REPLAY THIS SORTIE ]' : 'R  REPLAY THIS SORTIE');
      this.drawEnd(ctx, title, hint, sub);
    }
  };

  /*
   * The ground used ctx.filter = 'saturate(0.75) contrast(0.75)', which Chrome
   * applies to every one of several hundred draw calls (Dunkirk took seconds per
   * frame in software raster) and older Safari ignores. Two full-screen washes give
   * the same look: a 25% 'saturation' blend toward grey, then a 25% lerp to mid-grey,
   * which is exactly contrast(0.75).
   */
  Game.prototype.drawLayer1 = function (ctx) {
    ctx.save();
    this.drawSea(ctx);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'saturation';
    ctx.fillStyle = 'rgba(128, 128, 128, 0.25)';
    ctx.fillRect(0, 0, WOW.W, WOW.H);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillRect(0, 0, WOW.W, WOW.H);
    ctx.restore();
    this.drawPieces(ctx);
  };

  Game.prototype.drawLayer2 = function (ctx) {
    for (let i = 0; i < this.midClouds.length; i++) {
      const c = this.midClouds[i];
      WOW.blit(ctx, 'cloud', c.x, c.y, c.s, 0, c.a);
    }
    for (let i = 0; i < this.puffs.length; i++) {
      const p = this.puffs[i];
      ctx.globalAlpha = p.a;
      ctx.fillStyle = '#9aa3a8';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.arc(p.x + p.r * 0.55, p.y + 3, p.r * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  Game.prototype.drawLayer3 = function (ctx) {
    for (let i = 0; i < this.highClouds.length; i++) {
      const c = this.highClouds[i];
      WOW.blit(ctx, 'cloud', c.x, c.y, c.s, 0, c.a);
    }
  };

  Game.prototype.drawAltitudeShadows = function (ctx) {
    for (let i = 0; i < this.enemies.length; i++) {
      const enemy = this.enemies[i];
      if (!enemy.alive || enemy.pattern === 'gun' || enemy.surface) continue;
      WOW.planeShadow(ctx, enemy.sprite, enemy.x, enemy.y, enemy.w, enemy.heading());
    }
    for (let i = 0; i < this.escorts.length; i++) {
      const escort = this.escorts[i];
      WOW.planeShadow(ctx, 'p47', escort.x, escort.y, 52, escort.side * 0.08);
    }
    const player = this.player;
    if (!player || !player.alive) return;
    const sprite = player.sprite || 'player';
    const bank = player.bank || 0;
    if (player.tier >= 3 && !(player.craft && player.craft.id === 'fortress')) {
      for (let i = 0; i < player.pods.length; i++) {
        const pod = player.pods[i];
        WOW.planeShadow(ctx, sprite, pod.x, pod.y, 40, bank * 0.4);
      }
    }
    WOW.planeShadow(ctx, sprite, player.x, player.y, player.drawW || WOW.PLAYER.drawW, bank);
  };

  Game.prototype.drawPieces = function (ctx) {
    for (let i = 0; i < this.pieces.length; i++) {
      const piece = this.pieces[i];
      if (piece.kind === 'island') {
        WOW.blit(ctx, 'island', piece.x, piece.y, piece.w, 0, 0.9);
      } else if (piece.kind === 'runway') {
        this.drawRunway(ctx, piece);
      } else {
        this.drawWakeShip(ctx, piece);
      }
    }
  };

  Game.prototype.drawWakeShip = function (ctx, piece) {
    const sway = Math.sin(this.decorT * 3 + piece.x) * 3;
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.strokeStyle = 'rgba(232, 242, 246, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-5, 14);
    ctx.lineTo(-18 - sway, 34);
    ctx.moveTo(5, 14);
    ctx.lineTo(18 + sway, 36);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(210, 228, 236, 0.4)';
    ctx.beginPath();
    ctx.moveTo(-4, 16);
    ctx.lineTo(-24 - sway, 44);
    ctx.moveTo(4, 16);
    ctx.lineTo(24 + sway, 46);
    ctx.stroke();
    ctx.fillStyle = '#243038';
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(9, 6);
    ctx.lineTo(6, 15);
    ctx.lineTo(-6, 15);
    ctx.lineTo(-9, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4c5c68';
    ctx.fillRect(-3.5, -4, 7, 10);
    ctx.restore();
  };

  Game.prototype.drawRunway = function (ctx, piece) {
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.fillStyle = '#2e332c';
    ctx.fillRect(-14, -46, 28, 92);
    ctx.fillStyle = 'rgba(226, 216, 176, 0.8)';
    for (let y = -36; y < 40; y += 16) ctx.fillRect(-1.4, y, 2.8, 8);
    ctx.restore();
  };

  Game.prototype.drawSea = function (ctx) {
    const scene = this.mode !== 'title' && this.level ? this.level.scenery : 'sea';
    if (scene === 'forest') this.drawForest(ctx);
    else if (scene === 'reich') this.drawReich(ctx);
    else if (scene === 'dunkirk') this.drawDunkirk(ctx);
    else if (scene === 'normandy') this.drawNormandy(ctx);
    else this.drawWater(ctx);
  };

  Game.prototype.drawWater = function (ctx) {
    const g = this.grad('water', function (c) {
      const lg = c.createLinearGradient(0, 0, 0, WOW.H);
      lg.addColorStop(0, '#061624');
      lg.addColorStop(0.38, '#0b4668');
      lg.addColorStop(0.72, '#0a3a58');
      lg.addColorStop(1, '#062433');
      return lg;
    });
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WOW.W, WOW.H);

    const off = (this.scrollFar * 0.54) % 52;
    ctx.lineWidth = 1.15;
    for (let i = 0; i < 16; i++) {
      const y = -16 + off + i * 48;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(186, 214, 228, 0.2)' : 'rgba(120, 168, 196, 0.16)';
      ctx.beginPath();
      for (let x = 0; x <= WOW.W; x += 16) {
        const wy = y + Math.sin(x * 0.04 + i * 1.3 + this.decorT * 1.4) * 2.6;
        if (x === 0) ctx.moveTo(0, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    for (let i = 0; i < this.foam.length; i++) {
      const f = this.foam[i];
      ctx.globalAlpha = f.a;
      ctx.fillStyle = '#d5ebf6';
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, f.r * 3.2, f.r * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (this.level && this.level.scenery === 'cliffs' && this.mode !== 'title') this.drawCliffs(ctx);
  };

  Game.prototype.drawForest = function (ctx) {
    const scroll = this.scrollFar % 80;
    const ground = this.grad('forest', function (c) {
      const lg = c.createLinearGradient(0, 0, 0, WOW.H);
      lg.addColorStop(0, '#10261c');
      lg.addColorStop(1, '#183628');
      return lg;
    });
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, WOW.W, WOW.H);
    for (let i = 0; i < 26; i++) {
      const y = ((i * 64 - scroll * 1.7) % (WOW.H + 100)) - 46;
      const x = 18 + ((i * 89) % (WOW.W - 36));
      ctx.fillStyle = 'rgba(6, 16, 10, 0.4)';
      ctx.beginPath();
      ctx.ellipse(x + 5, y + 7, 36, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = i % 3 === 0 ? '#1b4a32' : '#246044';
      ctx.beginPath();
      ctx.ellipse(x, y, 34, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(146, 186, 112, 0.38)';
      ctx.beginPath();
      ctx.ellipse(x - 8, y - 5, 14, 7, -0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#2a261e';
    ctx.fillRect(WOW.W / 2 - 24, 0, 48, WOW.H);
    ctx.fillStyle = '#6a5e48';
    ctx.fillRect(WOW.W / 2 - 16, 0, 32, WOW.H);
    ctx.fillStyle = 'rgba(214, 196, 150, 0.7)';
    for (let y = -40 + (scroll % 64); y < WOW.H; y += 64) {
      ctx.fillRect(WOW.W / 2 - 1.5, y, 3, 14);
    }
    ctx.fillStyle = 'rgba(86, 110, 58, 0.45)';
    ctx.fillRect(WOW.W / 2 - 28, 0, 5, WOW.H);
    ctx.fillRect(WOW.W / 2 + 23, 0, 5, WOW.H);
  };

  Game.prototype.drawReich = function (ctx) {
    const scroll = this.scrollFar % 96;
    const tones = ['#6d7c46', '#8d7348', '#56703e', '#7d6842'];
    const furrows = ['#5e6c3c', '#7a643c', '#4a6234', '#6c5a38'];
    ctx.fillStyle = '#243222';
    ctx.fillRect(0, 0, WOW.W, WOW.H);
    for (let row = -1; row < 10; row++) {
      for (let col = 0; col < 4; col++) {
        const x = col * 120 + 3;
        const y = row * 96 + scroll + 3;
        const idx = (row + col + 4) % tones.length;
        ctx.fillStyle = tones[idx];
        ctx.fillRect(x, y, 110, 84);
        ctx.fillStyle = furrows[idx];
        for (let f = 8; f < 76; f += 7) ctx.fillRect(x + 5, y + f, 100, 1.4);
        ctx.strokeStyle = 'rgba(22, 34, 18, 0.72)';
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 1.5, y + 1.5, 107, 81);
      }
    }
    ctx.fillStyle = '#3e3a32';
    ctx.fillRect(WOW.W / 2 - 8, 0, 16, WOW.H);
    ctx.fillStyle = 'rgba(230, 214, 170, 0.45)';
    for (let y = (scroll % 46) - 16; y < WOW.H; y += 46) ctx.fillRect(WOW.W / 2 - 1, y, 2, 9);
  };

  Game.prototype.drawEscorts = function (ctx) {
    for (let i = 0; i < this.escorts.length; i++) {
      const escort = this.escorts[i];
      WOW.blit(ctx, 'p47', escort.x, escort.y, 52, escort.side * 0.08, 1);
    }
  };

  Game.prototype.drawBursts = function (ctx) {
    for (let i = 0; i < this.bursts.length; i++) {
      const burst = this.bursts[i];
      if (burst.t > 0.34) {
        const k = (0.92 - burst.t) / 0.58;
        ctx.strokeStyle = 'rgba(230, 195, 92, 0.9)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(burst.x, burst.y, 8 + k * burst.r, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(28, 28, 28, 0.55)';
        ctx.beginPath();
        ctx.arc(burst.x, burst.y, burst.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(226, 120, 48, 0.55)';
        ctx.beginPath();
        ctx.arc(burst.x, burst.y, burst.r * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  /* Seven Sisters rhythm: headlands of turf, bays of chalk, sea to the right. */
  Game.prototype.cliffEdge = function (y, scroll) {
    return WOW.CLIFF_LIP
      + Math.sin((y + scroll) * 0.024) * 28
      + Math.sin(y * 0.07 + 1.2) * 10;
  };

  Game.prototype.drawCliffs = function (ctx) {
    const scroll = this.scrollFar;
    const steps = 42;
    const trace = function (extra) {
      ctx.beginPath();
      ctx.moveTo(0, -40);
      for (let i = 0; i <= steps; i++) {
        const y = -40 + (i / steps) * (WOW.H + 80);
        ctx.lineTo(this.cliffEdge(y, scroll) + extra, y);
      }
      ctx.lineTo(0, WOW.H + 40);
      ctx.closePath();
    }.bind(this);

    trace(22);
    ctx.fillStyle = 'rgba(3, 12, 22, 0.42)';
    ctx.fill();

    trace(0);
    ctx.fillStyle = '#f7f4ec';
    ctx.fill();
    ctx.save();
    ctx.clip();
    const downs = this.grad('downs', function (c) {
      const lg = c.createLinearGradient(0, 0, 90, 0);
      lg.addColorStop(0, '#2a6230');
      lg.addColorStop(1, '#3a7438');
      return lg;
    });
    ctx.fillStyle = downs;
    ctx.fillRect(0, 0, 150, WOW.H);
    ctx.fillStyle = '#3f7c3c';
    for (let i = 0; i < 9; i++) {
      const y = ((i * 100 - scroll) % (WOW.H + 80)) - 30;
      ctx.beginPath();
      ctx.ellipse(26 + (i % 2) * 16, y, 30, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#6a9848';
    for (let i = 0; i < 5; i++) {
      const y = ((i * 160 + scroll * 0.35) % (WOW.H + 60)) - 20;
      ctx.beginPath();
      ctx.ellipse(18, y, 12, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(92, 78, 62, 0.55)';
    for (let i = 0; i <= steps; i += 1) {
      const y = -40 + (i / steps) * (WOW.H + 80);
      const x = this.cliffEdge(y, scroll);
      ctx.fillRect(x - 16, y - 3, 16, 7);
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 252, 246, 0.85)';
    ctx.lineWidth = 2.25;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const y = -40 + (i / steps) * (WOW.H + 80);
      const x = this.cliffEdge(y, scroll);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(210, 230, 236, 0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const y = -40 + (i / steps) * (WOW.H + 80);
      const x = this.cliffEdge(y, scroll) + 5;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    const lightY = ((scroll * 0.72) % (WOW.H + 90)) - 40;
    const lightX = WOW.CLIFF_LANE + 26;
    ctx.fillStyle = 'rgba(255, 220, 140, 0.18)';
    ctx.beginPath();
    ctx.arc(lightX, lightY - 22, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d7d2c6';
    ctx.fillRect(lightX - 8, lightY + 10, 16, 5);
    ctx.fillStyle = '#f7f4ee';
    ctx.fillRect(lightX - 4, lightY - 18, 8, 28);
    ctx.fillStyle = '#9c2b22';
    ctx.fillRect(lightX - 4, lightY - 12, 8, 4);
    ctx.fillRect(lightX - 4, lightY - 2, 8, 4);
    ctx.fillRect(lightX - 4, lightY + 8, 8, 3);
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(lightX - 6, lightY - 28, 12, 10);
    ctx.fillStyle = '#ffe9a0';
    ctx.fillRect(lightX - 3, lightY - 25, 6, 4);

    for (let i = 0; i < 3; i++) {
      const y = ((i * 250 + scroll * 0.55) % (WOW.H + 100)) - 50;
      const x = 214 + (i % 2) * 64;
      ctx.fillStyle = 'rgba(8, 20, 32, 0.35)';
      ctx.beginPath();
      ctx.ellipse(x + 4, y + 3, 12, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f7f3ea';
      ctx.beginPath();
      ctx.ellipse(x, y, 11, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4f7a38';
      ctx.beginPath();
      ctx.ellipse(x - 1, y - 11, 8, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(220, 236, 242, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(x, y + 16, 16, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  };

  /* Dunkirk beach under the fighter: sand, queues, and the little ships. */
  Game.prototype.drawDunkirk = function (ctx) {
    const scroll = this.scrollFar;
    const shoreX = function (y) {
      return 300 + Math.sin((y + scroll) * 0.018) * 14 + Math.sin(y * 0.05) * 5;
    };
    const troop = function (x, y) {
      const bob = Math.sin(this.decorT * 6 + y * 0.35) * 1.1;
      const px = x + bob;
      ctx.fillStyle = 'rgba(40, 28, 14, 0.28)';
      ctx.beginPath();
      ctx.ellipse(px, y + 5, 3.2, 1.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a3428';
      ctx.fillRect(px - 2.2, y + 1.4, 1.4, 3.6);
      ctx.fillRect(px + 0.8, y + 1.4, 1.4, 3.6);
      ctx.fillStyle = '#6b5c38';
      ctx.fillRect(px - 2.6, y - 3.2, 5.2, 5.2);
      ctx.fillStyle = '#8a7044';
      ctx.fillRect(px - 2.2, y - 2.6, 1.6, 3.4);
      ctx.fillStyle = '#3d4a2c';
      ctx.beginPath();
      ctx.arc(px, y - 5.1, 2.15, 0, Math.PI * 2);
      ctx.fill();
    }.bind(this);
    const boat = function (x, y) {
      ctx.fillStyle = 'rgba(220, 236, 242, 0.42)';
      ctx.beginPath();
      ctx.ellipse(x + 16, y + 1, 18, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1c282e';
      ctx.beginPath();
      ctx.moveTo(x - 16, y);
      ctx.lineTo(x - 8, y - 8);
      ctx.lineTo(x + 16, y - 7);
      ctx.lineTo(x + 22, y);
      ctx.lineTo(x + 16, y + 7);
      ctx.lineTo(x - 8, y + 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3a4a52';
      ctx.beginPath();
      ctx.moveTo(x - 8, y - 7);
      ctx.lineTo(x + 14, y - 6);
      ctx.lineTo(x + 10, y - 1);
      ctx.lineTo(x - 6, y - 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c4a06a';
      ctx.fillRect(x - 1, y - 4, 8, 6);
      ctx.fillStyle = '#141a1e';
      ctx.fillRect(x + 2, y - 11, 2, 7);
    };

    const sea = this.grad('dunkirkSea', function (c) {
      const lg = c.createLinearGradient(0, 0, 0, WOW.H);
      lg.addColorStop(0, '#163848');
      lg.addColorStop(1, '#0c2230');
      return lg;
    });
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, WOW.W, WOW.H);
    ctx.strokeStyle = 'rgba(170, 206, 220, 0.16)';
    ctx.lineWidth = 1;
    const swell = (this.scrollFar * 0.42) % 36;
    for (let i = 0; i < 18; i++) {
      const y = -10 + swell + i * 42;
      ctx.beginPath();
      for (let x = 260; x <= WOW.W; x += 18) {
        const wy = y + Math.sin(x * 0.05 + i) * 2;
        if (x === 260) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.moveTo(0, -30);
    const steps = 36;
    for (let i = 0; i <= steps; i++) {
      const y = -30 + (i / steps) * (WOW.H + 60);
      ctx.lineTo(shoreX(y), y);
    }
    ctx.lineTo(0, WOW.H + 30);
    ctx.closePath();
    const sand = this.grad('sand', function (c) {
      const lg = c.createLinearGradient(0, 0, 280, 0);
      lg.addColorStop(0, '#c9b07a');
      lg.addColorStop(0.55, '#e4d2a4');
      lg.addColorStop(1, '#d2b888');
      return lg;
    });
    ctx.fillStyle = sand;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#edd9a8';
    for (let i = 0; i < 7; i++) {
      const y = ((i * 120 - scroll) % (WOW.H + 80)) - 20;
      ctx.beginPath();
      ctx.ellipse(120 + (i % 3) * 40, y, 34, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(120, 96, 58, 0.16)';
    for (let i = 0; i < 18; i++) {
      const y = ((i * 46 - scroll * 0.6) % (WOW.H + 40)) - 10;
      ctx.beginPath();
      ctx.ellipse(70 + (i * 37) % 160, y, 2.2, 1.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.strokeStyle = '#b89a68';
    ctx.lineWidth = 14;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const y = -30 + (i / steps) * (WOW.H + 60);
      const x = shoreX(y);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(236, 242, 236, 0.82)';
    ctx.lineWidth = 2;
    ctx.stroke();

    for (let i = 0; i < 16; i++) {
      const y = ((i * 48 - scroll) % (WOW.H + 48)) - 24;
      const w = 20 + (i % 4) * 7;
      const h = 16 + (i % 3) * 6;
      const x = 8 + (i % 2) * 16;
      ctx.fillStyle = 'rgba(20, 14, 10, 0.28)';
      ctx.fillRect(x + 2, y + 3, w, h);
      ctx.fillStyle = i % 5 === 0 ? '#6a4e40' : '#7a7162';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = i % 2 === 0 ? '#8d4a3a' : '#4e463c';
      ctx.beginPath();
      ctx.moveTo(x - 1, y);
      ctx.lineTo(x + w / 2, y - 6);
      ctx.lineTo(x + w + 1, y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(214, 196, 150, 0.55)';
      ctx.fillRect(x + 3, y + 5, 3, 4);
    }

    const gap = 108;
    const row0 = (scroll % gap) - 20;
    for (let row = -1; row < 9; row++) {
      const y = row0 + row * gap;
      const end = shoreX(y) - 18;
      for (let x = 108; x < end; x += 20) {
        troop(x, y - 6);
        troop(x + 8, y + 6);
      }
      boat(shoreX(y) + 22, y);
      troop(shoreX(y) - 6, y + 2);
    }

    const moleY = (scroll % 680) - 60;
    if (moleY > -30 && moleY < WOW.H + 30) {
      const mx = shoreX(moleY);
      ctx.fillStyle = '#4a4034';
      ctx.fillRect(mx - 6, moleY - 7, 128, 14);
      ctx.fillStyle = '#2a241c';
      ctx.fillRect(mx - 6, moleY - 7, 128, 2);
      for (let x = mx + 6; x < mx + 110; x += 16) troop(x, moleY - 1);
      boat(mx + 132, moleY);
    }

    const shipY = ((scroll * 0.8) % (WOW.H + 180)) - 70;
    ctx.fillStyle = 'rgba(200, 220, 230, 0.28)';
    ctx.beginPath();
    ctx.ellipse(400, shipY + 16, 28, 5, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#243038';
    ctx.beginPath();
    ctx.moveTo(418, shipY - 28);
    ctx.lineTo(460, shipY - 6);
    ctx.lineTo(448, shipY + 28);
    ctx.lineTo(408, shipY + 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3c4c56';
    ctx.fillRect(424, shipY - 16, 18, 10);
    ctx.fillStyle = '#141c20';
    ctx.fillRect(430, shipY - 28, 5, 14);
    ctx.fillStyle = '#9c2b22';
    ctx.fillRect(426, shipY - 8, 8, 3);

    for (let i = 0; i < 4; i++) {
      const y = ((i * 180 - scroll) % (WOW.H + 80)) - 20;
      const x = 24 + (i % 2) * 18;
      ctx.fillStyle = 'rgba(72, 70, 66, 0.4)';
      ctx.beginPath();
      ctx.ellipse(x + 4, y - 26, 12, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(90, 88, 82, 0.28)';
      ctx.beginPath();
      ctx.ellipse(x + 10, y - 46, 16, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < this.foam.length; i++) {
      const f = this.foam[i];
      if (f.x < shoreX(f.y) + 6) continue;
      ctx.globalAlpha = f.a;
      ctx.fillStyle = '#e7f3f8';
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, f.r * 3.2, f.r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  /*
   * Normandy, 6 June 1944: not the Dunkirk evacuation art. Bocage fields and
   * bluffs with bunkers on the left, a tidal beach sown with hedgehogs, and
   * landing craft running in from the transport area with a destroyer firing
   * close inshore. Everything here is heading for the beach, not leaving it.
   */
  Game.prototype.drawNormandy = function (ctx) {
    const scroll = this.scrollFar;
    const W = WOW.W;
    const H = WOW.H;
    const coast = function (y) {
      return 236 + Math.sin((y + scroll) * 0.012) * 18 + Math.sin((y + scroll) * 0.041) * 6;
    };
    const steps = 30;

    const sea = this.grad('normandySea', function (c) {
      const lg = c.createLinearGradient(260, 0, WOW.W, 0);
      lg.addColorStop(0, '#5a6e66');
      lg.addColorStop(0.25, '#3d5560');
      lg.addColorStop(1, '#22363f');
      return lg;
    });
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(196, 214, 214, 0.14)';
    ctx.lineWidth = 1;
    const swell = (scroll * 0.42) % 34;
    for (let i = 0; i < 22; i++) {
      const y = -10 + swell + i * 34;
      ctx.beginPath();
      for (let x = 250; x <= W; x += 20) {
        const wy = y + Math.sin(x * 0.045 + i * 0.9) * 2.2;
        if (x === 250) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }

    /* Bocage: small hedged fields. */
    const fields = ['#5f7440', '#6b7d46', '#56693a', '#74804c', '#667a42'];
    const cell = 64;
    const off = scroll % cell;
    for (let row = -1; row < H / cell + 1; row++) {
      for (let col = 0; col < 3; col++) {
        const fx = col * 66 - 8;
        const fy = row * cell + off;
        const idx = (((row - Math.floor(scroll / cell)) * 3 + col * 7) % fields.length + fields.length) % fields.length;
        ctx.fillStyle = fields[idx];
        ctx.fillRect(fx, fy, 64, cell - 2);
        ctx.strokeStyle = '#2e3e22';
        ctx.lineWidth = 4;
        ctx.strokeRect(fx + 2, fy + 2, 60, cell - 6);
      }
    }
    ctx.strokeStyle = 'rgba(60, 82, 40, 0.9)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      const y = ((i * 44 + off) % (H + 44)) - 22;
      ctx.beginPath();
      ctx.arc(10 + (i * 53) % 180, y, 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    /* Bluff face, then the beach down to the waterline. */
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const y = -30 + (i / steps) * (H + 60);
      const x = coast(y) - 44;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let i = steps; i >= 0; i--) {
      const y = -30 + (i / steps) * (H + 60);
      ctx.lineTo(coast(y) + 26, y);
    }
    ctx.closePath();
    const beach = this.grad('normandyBeach', function (c) {
      const lg = c.createLinearGradient(180, 0, 280, 0);
      lg.addColorStop(0, '#7c7458');
      lg.addColorStop(0.3, '#b9a87c');
      lg.addColorStop(0.75, '#cbb88a');
      lg.addColorStop(1, '#8f8a74');
      return lg;
    });
    ctx.fillStyle = beach;
    ctx.fill();
    ctx.strokeStyle = '#4d4a36';
    ctx.lineWidth = 6;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const y = -30 + (i / steps) * (H + 60);
      const x = coast(y) - 44;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(236, 242, 236, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const y = -30 + (i / steps) * (H + 60);
      const x = coast(y) + 26 + Math.sin(this.decorT * 2 + i) * 1.5;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    /* Bunkers on the bluff line. */
    for (let i = 0; i < 4; i++) {
      const y = ((i * 210 + scroll) % (H + 120)) - 60;
      const x = coast(y) - 62;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.fillRect(x + 3, y - 9, 24, 20);
      ctx.fillStyle = '#8e8b80';
      ctx.fillRect(x, y - 12, 24, 20);
      ctx.fillStyle = '#1c1c1a';
      ctx.fillRect(x + 18, y - 6, 6, 8);
    }

    /* Hedgehogs and stake obstacles in the tidal flat. */
    ctx.strokeStyle = '#2a2622';
    ctx.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      const y = ((i * 31 + scroll) % (H + 40)) - 20;
      const x = coast(y) + 4 + (i % 3) * 8;
      ctx.beginPath();
      ctx.moveTo(x - 4, y - 4);
      ctx.lineTo(x + 4, y + 4);
      ctx.moveTo(x + 4, y - 4);
      ctx.lineTo(x - 4, y + 4);
      ctx.moveTo(x, y - 5);
      ctx.lineTo(x, y + 5);
      ctx.stroke();
    }

    /* Troops moving up the beach (leftward) in small groups. */
    for (let i = 0; i < 12; i++) {
      const y = ((i * 63 + scroll) % (H + 40)) - 20;
      const adv = ((this.decorT * 6 + i * 13) % 40);
      const x = coast(y) - 4 - adv;
      for (let k = 0; k < 3; k++) {
        ctx.fillStyle = '#3d4a2c';
        ctx.beginPath();
        ctx.arc(x - k * 7, y + (k % 2) * 4, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    /* Higgins boats running in, bow toward the beach, wakes trailing out to sea. */
    for (let i = 0; i < 7; i++) {
      const lane = ((i * 104 + scroll * 0.9) % (H + 100)) - 50;
      const run = (this.decorT * 14 + i * 37) % 150;
      const x = W - 20 - run - (i % 2) * 40;
      if (x < coast(lane) + 40) continue;
      ctx.fillStyle = 'rgba(228, 240, 244, 0.38)';
      ctx.beginPath();
      ctx.moveTo(x + 8, lane - 5);
      ctx.lineTo(x + 48, lane - 11);
      ctx.lineTo(x + 48, lane + 11);
      ctx.lineTo(x + 8, lane + 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#4a5844';
      ctx.fillRect(x - 10, lane - 5, 20, 10);
      ctx.fillStyle = '#2e3a2a';
      ctx.fillRect(x - 11, lane - 5, 3, 10);
      ctx.fillStyle = '#6b7660';
      ctx.fillRect(x - 6, lane - 3, 11, 6);
    }

    /* Destroyer close inshore, guns flashing at the bluffs. */
    const dY = ((scroll * 0.7) % (H + 220)) - 90;
    const dX = 420;
    ctx.fillStyle = 'rgba(220, 234, 240, 0.3)';
    ctx.beginPath();
    ctx.ellipse(dX + 6, dY + 46, 8, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a545a';
    ctx.beginPath();
    ctx.moveTo(dX, dY - 44);
    ctx.lineTo(dX + 9, dY - 20);
    ctx.lineTo(dX + 9, dY + 34);
    ctx.lineTo(dX - 9, dY + 34);
    ctx.lineTo(dX - 9, dY - 20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6c767c';
    ctx.fillRect(dX - 5, dY - 10, 10, 18);
    ctx.fillStyle = '#2a3034';
    ctx.fillRect(dX - 3, dY - 2, 6, 6);
    if (Math.floor(this.decorT * 1.6) % 3 === 0) {
      ctx.fillStyle = 'rgba(255, 210, 120, 0.85)';
      ctx.beginPath();
      ctx.arc(dX - 12, dY - 26, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    /* Shell smoke drifting over the bluffs. */
    for (let i = 0; i < 4; i++) {
      const y = ((i * 190 + scroll) % (H + 80)) - 30;
      const x = coast(y) - 80 + (i % 2) * 30;
      ctx.fillStyle = 'rgba(70, 68, 64, 0.34)';
      ctx.beginPath();
      ctx.ellipse(x, y - 18, 16, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(110, 106, 98, 0.24)';
      ctx.beginPath();
      ctx.ellipse(x + 10, y - 40, 20, 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < this.foam.length; i++) {
      const f = this.foam[i];
      if (f.x < coast(f.y) + 34) continue;
      ctx.globalAlpha = f.a;
      ctx.fillStyle = '#e7f3f8';
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, f.r * 3.2, f.r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  Game.prototype.drawVignette = function (ctx) {
    const g = this.grad('vignette', function (c) {
      const rg = c.createRadialGradient(WOW.W / 2, WOW.H / 2, WOW.H * 0.25, WOW.W / 2, WOW.H / 2, WOW.H * 0.72);
      rg.addColorStop(0, 'rgba(0,0,0,0)');
      rg.addColorStop(1, 'rgba(0,0,0,0.32)');
      return rg;
    });
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WOW.W, WOW.H);
  };

  Game.prototype.drawHUD = function (ctx) {
    plate(ctx, 10, 8, 138, 42);
    ctx.textAlign = 'left';
    ctx.font = '700 11px "Segoe UI", Tahoma, sans-serif';
    ctx.fillStyle = 'rgba(243,234,210,0.78)';
    ctx.fillText('SCORE', 18, 22);
    ctx.font = '700 22px "Segoe UI", Tahoma, sans-serif';
    ctx.fillStyle = '#e6c35c';
    ctx.fillText(String(this.score).padStart(6, '0'), 18, 44);
    if (this.comboT > 0) {
      const bx = 18;
      const by = 64;
      ctx.font = '700 12px "Segoe UI", Tahoma, sans-serif';
      ctx.fillStyle = '#e6c35c';
      ctx.fillText('x' + this.mult, bx, by);
      const bw = 44;
      ctx.fillStyle = 'rgba(243,234,210,0.22)';
      ctx.fillRect(bx + 20, by - 7, bw, 2);
      ctx.fillStyle = 'rgba(230, 195, 92, 0.92)';
      ctx.fillRect(bx + 20, by - 7, bw * (this.comboT / WOW.COMBO_WINDOW), 2);
    }

    const lives = this.player.lives;
    for (let i = 0; i < lives; i++) lifeMark(ctx, WOW.W - 22 - i * 18, 28);
    /* Lightning soaks three hits per life: show what is left of the airframe. */
    const maxHp = this.player.maxHp || 1;
    if (maxHp > 1 && !this.side) {
      for (let i = 0; i < maxHp; i++) {
        ctx.fillStyle = i < (this.player.hp || 0) ? '#9fd48a' : 'rgba(243,234,210,0.22)';
        ctx.fillRect(WOW.W - 16 - (maxHp - i) * 14, 37, 11, 3);
      }
    }
    this.drawPauseButton(ctx);

    const boss = this.bossRef();
    if (boss) {
      const bw = 230;
      const bh = 8;
      const x = (WOW.W - bw) / 2;
      const y = 62;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(x, y, bw, bh);
      ctx.fillStyle = '#e25b3a';
      ctx.fillRect(x, y, bw * Math.max(0, boss.hp / boss.maxHp), bh);
      ctx.strokeStyle = '#e6c35c';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, bw - 1, bh - 1);
      ctx.font = '700 11px "Segoe UI", Tahoma, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f3ead2';
      ctx.fillText(boss.name || 'JU 88', WOW.W / 2, y + 22);
    }

    if (!this.side) {
      /* Bomb is a real button now: phones had no way to drop one. */
      plate(ctx, 10, WOW.H - 46, 100, 36);
      ctx.strokeStyle = this.player.bombs > 0 ? 'rgba(230, 195, 92, 0.75)' : 'rgba(243,234,210,0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(10.5, WOW.H - 45.5, 99, 35, 4);
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.font = '700 14px "Segoe UI", Tahoma, sans-serif';
      ctx.fillStyle = this.player.bombs > 0 ? '#f3ead2' : 'rgba(243,234,210,0.45)';
      ctx.fillText('BOMB  ' + this.player.bombs, 22, WOW.H - 22);
    }
    if (this.level && this.level.escort && this.escortHome) {
      ctx.font = '700 11px "Segoe UI", Tahoma, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(243,234,210,0.5)';
      ctx.fillText('ESCORT HOME — NO FUEL', 16, WOW.H - 58);
    } else if (this.level && this.level.escort) {
      const charging = this.player.escortLeft > 0;
      const ready = this.player.escort >= 1 && !charging;
      const fill = charging ? this.player.escortLeft / WOW.ESCORT_TIME : this.player.escort;
      ctx.font = '700 11px "Segoe UI", Tahoma, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = ready ? '#b7e39a' : 'rgba(243,234,210,0.75)';
      const touchNow = this.input.lastTouch || this.phone;
      ctx.fillText(ready ? (touchNow ? 'TAP ESCORT' : 'E  ESCORT') : 'ESCORT', 16, WOW.H - 58);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(84, WOW.H - 66, 92, 6);
      ctx.fillStyle = ready || charging ? '#9fd48a' : '#e6c35c';
      ctx.fillRect(84, WOW.H - 66, 92 * WOW.clamp(fill, 0, 1), 6);
    }
    if (this.level) {
      ctx.font = '700 10px "Segoe UI", Tahoma, sans-serif';
      ctx.fillStyle = 'rgba(243,234,210,0.55)';
      ctx.textAlign = 'right';
      ctx.fillText(this.level.short + '  ' + (this.levelIndex + 1) + '/' + WOW.LEVELS.length, WOW.W - 16, 48);
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = '#e6c35c';
    if (this.side) {
      plate(ctx, WOW.W - 248, WOW.H - 34, 236, 24);
      ctx.font = '700 13px "Segoe UI", Tahoma, sans-serif';
      ctx.fillText(this.side.hint(), WOW.W - 18, WOW.H - 17);
    } else {
      plate(ctx, WOW.W - 156, WOW.H - 40, 144, 30);
      const name = WOW.WEAPONS[this.player.tier].name;
      ctx.fillText(name, WOW.W - 16, WOW.H - 18);
      for (let i = 0; i < WOW.WEAPONS.length; i++) {
        ctx.fillStyle = i <= this.player.tier ? '#e6c35c' : 'rgba(243,234,210,0.25)';
        ctx.fillRect(WOW.W - 16 - (WOW.WEAPONS.length - i) * 12, WOW.H - 32, 8, 4);
      }
      if (this.player.laser > 0) {
        const w = 70 * (this.player.laser / 10);
        ctx.fillStyle = '#fff6d0';
        ctx.fillRect(WOW.W - 16 - 70, WOW.H - 40, w, 3);
      }
      if (!this.player.auto) {
        ctx.font = '700 11px "Segoe UI", Tahoma, sans-serif';
        ctx.fillStyle = 'rgba(243,234,210,0.75)';
        ctx.fillText('MANUAL', WOW.W - 16, WOW.H - 48);
      }
    }
    if (WOW.audio.muted) {
      ctx.textAlign = 'center';
      ctx.font = '700 11px "Segoe UI", Tahoma, sans-serif';
      ctx.fillStyle = 'rgba(243,234,210,0.7)';
      ctx.fillText('MUTED', WOW.W / 2, WOW.H - 18);
    }
  };

  Game.prototype.drawPauseButton = function (ctx) {
    if (this.mode !== 'playing' && this.mode !== 'dying') return;
    const b = this.pauseButton();
    ctx.save();
    ctx.fillStyle = 'rgba(6, 12, 20, 0.62)';
    ctx.strokeStyle = 'rgba(230, 195, 92, 0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f3ead2';
    ctx.fillRect(b.x - 5, b.y - 6, 3.5, 12);
    ctx.fillRect(b.x + 1.5, b.y - 6, 3.5, 12);
    ctx.restore();
  };

  Game.prototype.drawTip = function (ctx) {
    if (!this.tip || this.mode !== 'playing') return;
    const t = this.tip.t;
    const alpha = Math.min(1, t * 2, (3.4 - t) * 3);
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '700 12px "Segoe UI", Tahoma, sans-serif';
    ctx.textAlign = 'center';
    const w = Math.min(WOW.W - 20, ctx.measureText(this.tip.text).width + 28);
    plate(ctx, (WOW.W - w) / 2, WOW.H - 108, w, 26);
    ctx.fillStyle = '#f3ead2';
    ctx.fillText(this.tip.text, WOW.W / 2, WOW.H - 90, WOW.W - 30);
    ctx.restore();
  };

  Game.prototype.planeRows = function () {
    const roster = WOW.PLANES || [];
    const rows = [];
    for (let i = 0; i < roster.length; i++) rows.push({ y: 262 + i * 28, plane: roster[i] });
    return rows;
  };

  Game.prototype.cyclePlane = function (dir) {
    const n = (WOW.PLANES || []).length || 1;
    this.planePick = (this.planePick + dir + n * 4) % n;
  };

  Game.prototype.planeRowAt = function (x, y) {
    if (x < 40 || x > WOW.W - 40) return -1;
    const rows = this.planeRows();
    for (let i = 0; i < rows.length; i++) {
      if (Math.abs(y - rows[i].y) < 14) return i;
    }
    return -1;
  };

  /* One line for 2.5s. Gameplay keeps running. */
  Game.prototype.tickCard = function (dt) {
    if (!this.card || this.mode === 'title' || this.mode === 'paused') return;
    this.card.age += dt;
    if (this.card.age >= (this.card.sub ? 3.6 : 2.5)) this.card = null;
  };

  Game.prototype.drawCard = function (ctx) {
    if (!this.card || this.mode === 'title') return;
    const age = this.card.age;
    const end = this.card.sub ? 3.6 : 2.5;
    let alpha = 1;
    if (age < 0.4) alpha = age / 0.4;
    else if (age > end - 0.6) alpha = Math.max(0, (end - age) / 0.6);
    if (alpha <= 0.01) return;
    const y = WOW.H < 520 ? 36 : 96;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.font = '15px Georgia, "Palatino Linotype", serif';
    ctx.fillStyle = '#f4efe2';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 4;
    ctx.fillText(this.card.text, WOW.W / 2, y);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(230, 195, 92, 0.92)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(WOW.W / 2 - 46, y + 8);
    ctx.lineTo(WOW.W / 2 + 46, y + 8);
    ctx.stroke();
    if (this.card.sub) {
      ctx.font = '700 12px "Segoe UI", Tahoma, sans-serif';
      ctx.fillStyle = '#e6c35c';
      ctx.shadowBlur = 4;
      ctx.fillText(this.card.sub, WOW.W / 2, y + 28);
    }
    ctx.restore();
  };

  Game.prototype.drawBanner = function (ctx) {
    if (!this.banner || this.mode === 'title') return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, this.banner.t * 2);
    ctx.textAlign = 'center';
    ctx.font = '700 26px Georgia, "Palatino Linotype", serif';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#e6c35c';
    ctx.fillText(this.banner.text, WOW.W / 2, WOW.H * 0.38);
    ctx.restore();
  };

  Game.prototype.drawTitle = function (ctx) {
    ctx.fillStyle = 'rgba(4, 10, 18, 0.28)';
    ctx.fillRect(0, 0, WOW.W, WOW.H);
    const roster = WOW.PLANES || [];
    const picked = roster[this.planePick] || roster[0];
    const sprite = picked ? picked.sprite : 'player';
    const bob = Math.sin(this.decorT * 1.5) * 6;
    const tilt = Math.sin(this.decorT * 0.8) * 0.05;
    WOW.planeShadow(ctx, sprite, WOW.W / 2, 424 + bob, 120, tilt);
    WOW.blit(ctx, sprite, WOW.W / 2, 424 + bob, 120, tilt, 1);

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(230, 195, 92, 0.8)';
    ctx.font = '12px Georgia, "Palatino Linotype", serif';
    ctx.fillText('RIPPLE OF HISTORY PRESENTS', WOW.W / 2, 118);
    ctx.fillStyle = '#f3ead2';
    ctx.font = '700 34px Georgia, "Palatino Linotype", serif';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 12;
    ctx.fillText('WINGS OF WW2', WOW.W / 2, 162);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(230, 195, 92, 0.85)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(WOW.W / 2 - 70, 178);
    ctx.lineTo(WOW.W / 2 + 70, 178);
    ctx.stroke();
    ctx.fillStyle = '#e6c35c';
    ctx.font = '15px Georgia, "Palatino Linotype", serif';
    ctx.fillText('BRITAIN   ·   MIDWAY   ·   NORMANDY', WOW.W / 2, 204);
    const touch = this.input.lastTouch || this.phone;
    ctx.fillStyle = 'rgba(243,234,210,0.62)';
    ctx.font = '12px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(touch ? 'TAP AN AIRCRAFT · TAP AGAIN TO FLY' : 'LEFT / RIGHT    CHOOSE AIRCRAFT', WOW.W / 2, 228);

    const rows = this.planeRows();
    for (let i = 0; i < rows.length; i++) {
      const on = i === this.planePick;
      const y = rows[i].y;
      if (on) {
        ctx.fillStyle = 'rgba(230, 195, 92, 0.14)';
        ctx.fillRect(72, y - 16, WOW.W - 144, 26);
      }
      ctx.font = on ? '700 15px Georgia, "Palatino Linotype", serif' : '15px Georgia, "Palatino Linotype", serif';
      ctx.fillStyle = on ? '#e6c35c' : 'rgba(243,234,210,0.55)';
      ctx.textAlign = 'left';
      ctx.fillText(rows[i].plane.name, 96, y);
      ctx.font = '12px "Segoe UI", Tahoma, sans-serif';
      ctx.fillStyle = on ? 'rgba(230, 195, 92, 0.92)' : 'rgba(243,234,210,0.42)';
      ctx.textAlign = 'right';
      ctx.fillText(rows[i].plane.note, WOW.W - 96, y);
    }

    if (this.progress) {
      const next = WOW.LEVELS[this.progress.i];
      const cy = this.continueRowY();
      ctx.fillStyle = 'rgba(159, 212, 138, 0.12)';
      ctx.fillRect(72, cy - 16, WOW.W - 144, 26);
      ctx.textAlign = 'center';
      ctx.font = '700 13px "Segoe UI", Tahoma, sans-serif';
      ctx.fillStyle = '#b7e39a';
      ctx.fillText((touch ? 'CONTINUE  ' : 'C  CONTINUE  ') + next.short + '  ' + (this.progress.i + 1) + '/' + WOW.LEVELS.length, WOW.W / 2, cy);
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(243,234,210,0.88)';
    ctx.font = '13px "Segoe UI", Tahoma, sans-serif';
    const lines = touch ? [
      'DRAG ANYWHERE   FLY',
      'GUNS FIRE ON THEIR OWN',
      'BOMB BUTTON   CLEARS THE SKY',
      'II   PAUSE AND SOUND',
    ] : [
      'ARROWS / WASD   MOVE',
      'SHIFT  FOCUS    X  BOMB    E  ESCORT',
      'SPACE / CLICK   SHOOT',
      'F  AUTOFIRE     M  MUTE     ESC  PAUSE',
    ];
    for (let i = 0; i < lines.length; i++) ctx.fillText(lines[i], WOW.W / 2, 548 + i * 22);

    if (this.best > 0) {
      ctx.fillStyle = 'rgba(230, 195, 92, 0.85)';
      ctx.font = '13px "Segoe UI", Tahoma, sans-serif';
      ctx.fillText('BEST  ' + String(this.best).padStart(6, '0'), WOW.W / 2, 646);
    }

    if (Math.floor(this.decorT * 2) % 2 === 0) {
      ctx.fillStyle = '#e6c35c';
      ctx.font = '700 16px Georgia, "Palatino Linotype", serif';
      ctx.fillText(touch ? 'TAP TO SCRAMBLE' : 'PRESS ENTER', WOW.W / 2, 678);
    }
  };

  Game.prototype.drawPause = function (ctx) {
    const landscape = WOW.H < 520;
    const w = 260;
    const h = this.sideways ? 150 : 196;
    const x = (WOW.W - w) / 2;
    const y = landscape ? (WOW.H - h) / 2 : 262;
    panel(ctx, x, y, w, h);
    ctx.textAlign = 'center';
    this.pauseItems = [];
    if (this.sideways) {
      ctx.fillStyle = '#e6c35c';
      ctx.font = '700 24px Georgia, "Palatino Linotype", serif';
      ctx.fillText('TURN YOUR PHONE', WOW.W / 2, y + 62);
      ctx.fillStyle = '#f3ead2';
      ctx.font = '14px "Segoe UI", Tahoma, sans-serif';
      ctx.fillText('THIS SORTIE FLIES UPRIGHT', WOW.W / 2, y + 100);
      return;
    }
    const touch = this.input.lastTouch || this.phone;
    ctx.fillStyle = '#e6c35c';
    ctx.font = '700 28px Georgia, "Palatino Linotype", serif';
    ctx.fillText('PAUSED', WOW.W / 2, y + 50);
    const items = [
      { id: 'resume', label: touch ? 'RESUME' : 'ENTER  RESUME' },
      { id: 'sound', label: (touch ? 'SOUND  ' : 'M  SOUND  ') + (WOW.audio.muted ? 'OFF' : 'ON') },
      { id: 'quit', label: touch ? 'QUIT TO TITLE' : 'Q  QUIT TO TITLE' },
    ];
    for (let i = 0; i < items.length; i++) {
      const iy = y + 96 + i * 34;
      ctx.fillStyle = i === 0 ? 'rgba(230, 195, 92, 0.14)' : 'rgba(243,234,210,0.06)';
      ctx.fillRect(x + 30, iy - 19, w - 60, 28);
      ctx.fillStyle = i === 0 ? '#e6c35c' : '#f3ead2';
      ctx.font = (i === 0 ? '700 ' : '') + '14px "Segoe UI", Tahoma, sans-serif';
      ctx.fillText(items[i].label, WOW.W / 2, iy);
      this.pauseItems.push({ id: items[i].id, y: iy, x0: x + 24, x1: x + w - 24 });
    }
  };

  Game.prototype.drawEnd = function (ctx, title, hint, sub) {
    const landscape = WOW.H < 520;
    const w = landscape ? 420 : 360;
    const h = landscape ? 300 : 332;
    const y = landscape ? (WOW.H - h) / 2 : 188;
    const gear = this.mode === 'victory' && this.side ? 'TORPEDOES' : WOW.WEAPONS[this.player.tier].name;
    const rank = this.rankFor(this.score);
    panel(ctx, (WOW.W - w) / 2, y, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e6c35c';
    ctx.font = '700 26px Georgia, "Palatino Linotype", serif';
    ctx.fillText(title, WOW.W / 2, y + 40);
    ctx.font = '700 18px Georgia, "Palatino Linotype", serif';
    ctx.fillText(rank, WOW.W / 2, y + 72);
    ctx.fillStyle = '#f3ead2';
    ctx.font = '700 15px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('SCORE  ' + String(this.score).padStart(6, '0'), WOW.W / 2, y + 106);
    ctx.font = '13px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('MAX COMBO  x' + (this.maxMult || 1), WOW.W / 2, y + 130);
    const honour = this.titleFor(this.downs || 0);
    ctx.fillText('PLANES DOWNED  ' + (this.downs || 0) + (honour ? '   ·   ' + honour : ''), WOW.W / 2, y + 152);
    ctx.fillStyle = 'rgba(243,234,210,0.78)';
    ctx.fillText(gear, WOW.W / 2, y + 176);
    ctx.fillStyle = 'rgba(230, 195, 92, 0.85)';
    ctx.font = '12px Georgia, "Palatino Linotype", serif';
    if (this.mode === 'victory' && this.level && this.records) {
      const rec = Number(this.records[this.level.id]) || 0;
      ctx.fillText((this.newRecord ? 'NEW SORTIE RECORD  ' : 'SORTIE RECORD  ') + String(rec).padStart(6, '0'), WOW.W / 2, y + 200);
    } else {
      ctx.fillText('A RIPPLE OF HISTORY SORTIE', WOW.W / 2, y + 200);
    }
    let hintY = y + 232;
    if (this.best > 0) {
      ctx.fillStyle = 'rgba(243,234,210,0.7)';
      ctx.font = '12px "Segoe UI", Tahoma, sans-serif';
      ctx.fillText('BEST  ' + String(this.best).padStart(6, '0'), WOW.W / 2, y + 222);
      hintY = y + 252;
    }
    if (Math.floor(this.decorT * 2) % 2 === 0) {
      ctx.fillStyle = '#e6c35c';
      ctx.font = '700 15px Georgia, "Palatino Linotype", serif';
      ctx.fillText(hint, WOW.W / 2, hintY);
    }
    if (sub) {
      ctx.fillStyle = 'rgba(243,234,210,0.75)';
      ctx.font = '12px "Segoe UI", Tahoma, sans-serif';
      ctx.fillText(sub, WOW.W / 2, hintY + 22);
      this.endSubY = hintY + 22;
    }
  };

  WOW.Game = Game;
})(window.WOW = window.WOW || {});
