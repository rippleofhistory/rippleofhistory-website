/**
 * Enemy fighters, flak, dive attacks, bombers, and one boss per theatre:
 * JU 88 (Dunkirk), HE 111 (Cliffs), Akagi (Midway), Bf 110 rocket Zerstörer
 * (Schweinfurt), an Atlantic Wall casemate (Normandy), a Tiger II (Bulge)
 * and an Me 262 (Germany).
 * Patterns write vx/vy. The sprite stays nose-up on disk and is rotated here.
 */
(function (WOW) {
  function Enemy(type, x, y, opts) {
    const spec = WOW.ENEMIES[type];
    this.type = type;
    this.sprite = spec.sprite;
    this.w = spec.w;
    this.hp = spec.hp;
    this.maxHp = spec.hp;
    this.r = spec.r;
    this.score = spec.score;
    this.drop = spec.drop;
    this.pattern = spec.pattern;
    this.shot = spec.shot || '';
    this.shootEvery = spec.shoot;
    this.name = spec.name || '';
    this.boss = !!spec.boss;
    this.surface = !!spec.surface;
    this.span = spec.span || 0;
    /* Sortie skins: the same wave patterns flown by the right aircraft for the theatre. */
    const level = WOW.LEVEL;
    const skin = level && level.skins && level.skins[type];
    if (skin) {
      if (skin.sprite) this.sprite = skin.sprite;
      if (skin.w) this.w = skin.w;
      if (skin.r) this.r = skin.r;
    }
    this.state = '';
    this.stateT = 0;
    this.aim = Math.PI;
    this.wakeT = 0;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = spec.vy;
    this.t = 0;
    this.cool = 0.45 + Math.random() * 0.4;
    this.alive = true;
    this.seed = Math.random() * Math.PI * 2;
    this.flash = 0;
    this.hitFlash = 0;
    this.smokeT = 0;
    this.forceDrop = false;
    this.leader = false;
    this.diving = 0;
    this.diveT = 0;
    this.diveX = x;
    this.diveCd = 5;
    this.addT = 6;
    this.homeY = 132;
    if (opts) {
      if (opts.vx != null) this.vx = opts.vx;
      if (opts.vy != null) this.vy = opts.vy;
      if (opts.forceDrop) this.forceDrop = true;
    }
  }

  Enemy.prototype.update = function (dt, game) {
    if (!this.alive) return;
    this.t += dt;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 4);
    this.runPattern(dt, game);
    /* The boss moves itself inside the pattern so a dive can be a lerp. */
    if (!this.boss) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (this.pattern !== 'sweep' && this.pattern !== 'gun') {
        this.x = WOW.clamp(this.x, 28, WOW.W - 28);
      }
    }

    if (!this.boss && this.y > WOW.H + 90) {
      this.alive = false;
      return;
    }
    this.trailSmoke(dt, game);
    if (!this.boss && this.shootEvery > 0 && this.y > 30 && this.y < WOW.H - 80) {
      this.cool -= dt;
      if (this.cool <= 0) {
        this.cool = this.shootEvery * (0.85 + Math.random() * 0.35);
        this.fire(game);
      }
    }
  };

  Enemy.prototype.runPattern = function (dt, game) {
    const W = WOW.W;
    if (this.pattern === 'straight') {
      this.vx = Math.sin(this.t * 1.5 + this.seed) * 26;
    } else if (this.pattern === 'sweep') {
      const margin = 64;
      if (this.x < margin) this.vx = Math.abs(this.vx) || 150;
      else if (this.x > W - margin) this.vx = -Math.abs(this.vx) || -150;
      else {
        this.vx *= Math.pow(0.35, dt);
        this.vx += Math.sin(this.t * 2 + this.seed) * 16;
        this.vy = Math.min(160, this.vy + 55 * dt);
      }
    } else if (this.pattern === 'dive') {
      if (this.t < 0.8) {
        this.vx = WOW.clamp((game.player.x - this.x) * 1.5, -220, 220);
        this.vy = 55;
      } else {
        this.vy = Math.min(360, this.vy + 320 * dt);
        this.vx *= Math.pow(0.15, dt);
      }
    } else if (this.pattern === 'weave') {
      this.vx = Math.sin(this.t * 2.1 + this.seed) * 130;
      if (this.t > 13) this.vy = 170;
      else if (this.y > WOW.H * 0.48) this.vy = -55;
      else if (this.y < 70) this.vy = 80;
      else this.vy = 36;
    } else if (this.pattern === 'cruise') {
      this.vx = Math.sin(this.t * 0.7 + this.seed) * 40;
      if (this.t > 15) this.vy = 90;
      else this.vy = this.y > WOW.H * 0.4 ? 32 : 50;
    } else if (this.pattern === 'gun') {
      this.vx = 0;
      this.vy = 42;
    } else if (this.pattern === 'boss' || this.pattern === 'boss2') {
      this.runBoss(dt, game);
    } else if (this.pattern === 'ace') {
      this.runAce(dt, game);
    } else if (this.pattern === 'carrier') {
      this.runCarrier(dt, game);
    } else if (this.pattern === 'zerstorer') {
      this.runZerstorer(dt, game);
    } else if (this.pattern === 'battery') {
      this.runBattery(dt, game);
    } else if (this.pattern === 'kingtiger') {
      this.runTiger(dt, game);
    } else if (this.pattern === 'jet') {
      this.runJet(dt, game);
    }
  };

  /* Distance from a point to the body. Long bodies (the carrier) are a segment, not a circle. */
  Enemy.prototype.gap = function (x, y) {
    if (!this.span) return Math.hypot(x - this.x, y - this.y);
    const dx = Math.max(0, Math.abs(x - this.x) - this.span);
    return Math.hypot(dx, y - this.y);
  };

  Enemy.prototype.hitBy = function (x, y, r) {
    return this.gap(x, y) < r + this.r;
  };

  Enemy.prototype.hpPhase = function (a, b) {
    const f = this.hp / this.maxHp;
    return f > a ? 1 : f > b ? 2 : 3;
  };

  Enemy.prototype.settle = function (dt, tx, ty, kx, ky) {
    this.x += (tx - this.x) * Math.min(1, dt * kx);
    this.y += (ty - this.y) * Math.min(1, dt * ky);
  };

  /*
   * Midway: Akagi, beam-on and turning into the wind. Deck AA walks a curtain
   * along the hull, Zeros launch off the bow, and the island fires flak fans.
   */
  Enemy.prototype.runCarrier = function (dt, game) {
    const phase = this.hpPhase(0.66, 0.33);
    this.phase = phase;
    const tx = WOW.W / 2 + Math.sin(this.t * 0.22 + this.seed) * 34;
    this.settle(dt, tx, 150, 0.8, 1.1);
    this.vx = -18;
    this.vy = 0;
    if (this.y < 100 || game.enemyShots.length > 70) return;
    this.cool -= dt;
    if (this.cool <= 0) {
      /* Four gun tubs along the hull fire in turn. */
      this.gunIdx = ((this.gunIdx || 0) + 1) % 4;
      const gx = this.x + (this.gunIdx - 1.5) * this.span * 0.62;
      const dx = game.player.x - gx;
      const dy = game.player.y - this.y;
      const a = Math.atan2(dx, dy) + (Math.random() - 0.5) * 0.16;
      const sp = phase === 1 ? 210 : 235;
      this.shell(game, gx, this.y + 14, Math.sin(a) * sp, Math.cos(a) * sp);
      if (phase === 3) this.shell(game, gx, this.y + 14, Math.sin(a + 0.14) * sp, Math.cos(a + 0.14) * sp);
      this.cool = phase === 1 ? 0.34 : phase === 2 ? 0.27 : 0.22;
    }
    this.addT -= dt;
    if (this.addT <= 0) {
      this.addT = phase === 1 ? 7.5 : 6;
      /* Zeros off the bow (left end). */
      const bow = this.x - this.span * 0.9;
      game.queueEnemy(new Enemy('fighter', bow, this.y + 8, { vx: 60, vy: 120 }));
      game.queueEnemy(new Enemy('fighter', bow + 40, this.y - 8, { vx: 90, vy: 110 }));
    }
    if (phase >= 2) {
      this.diveCd -= dt;
      if (this.diveCd <= 0) {
        this.diveCd = phase === 2 ? 3.2 : 2.4;
        this.fan(game, phase === 2 ? 5 : 7, 1.1, 175);
      }
    }
  };

  /*
   * Schweinfurt, 14 October 1943: Bf 110s lobbed time-fused Wfr.Gr. 21 rockets
   * into the bomber box. Here each rocket bursts into a ring of shrapnel.
   */
  Enemy.prototype.runZerstorer = function (dt, game) {
    const phase = this.hpPhase(0.5, 0);
    this.phase = phase;
    const sway = phase === 1 ? 120 : 160;
    const tx = WOW.W / 2 + Math.sin(this.t * 0.6 + this.seed) * sway;
    this.settle(dt, tx, 120, 1.6, 1.4);
    this.vx = Math.cos(this.t * 0.6 + this.seed) * 72;
    this.vy = 0;
    if (this.y < 70 || game.enemyShots.length > 74) return;
    this.cool -= dt;
    if (this.cool <= 0) {
      const n = phase === 1 ? 2 : 4;
      for (let i = 0; i < n; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const lx = this.x + side * this.w * 0.3;
        const lead = game.player.x + (Math.random() - 0.5) * 140;
        const dist = WOW.clamp(game.player.y - this.y - 40 - Math.floor(i / 2) * 50, 140, 520);
        const a = Math.atan2(lead - lx, dist);
        const sp = 170;
        game.enemyShots.push(new WOW.Projectile(lx, this.y + 20, Math.sin(a) * sp, Math.cos(a) * sp, {
          r: 6, dmg: 1, life: 6, kind: 'rocket', burst: dist / sp, burstN: phase === 1 ? 8 : 10, burstSpeed: 120,
        }));
      }
      this.cool = phase === 1 ? 2.1 : 1.6;
    }
    this.diveCd -= dt;
    if (this.diveCd <= 0) {
      this.diveCd = phase === 1 ? 1.1 : 0.8;
      this.aimed(game, 3, 0.1, 250, 0.08);
    }
    if (phase === 2) {
      this.addT -= dt;
      if (this.addT <= 0) {
        this.addT = 7;
        game.queueEnemy(new Enemy('fighter', WOW.W / 2 - 90, -24));
        game.queueEnemy(new Enemy('fighter', WOW.W / 2 + 90, -24));
      }
    }
  };

  /*
   * Normandy: a concrete casemate on the bluff. The gun traverses onto you and
   * fires heavy rounds; flak pits open on both sides as it is knocked about.
   */
  Enemy.prototype.runBattery = function (dt, game) {
    const phase = this.hpPhase(0.66, 0.33);
    this.phase = phase;
    if (this.aimInit == null) {
      this.aimInit = true;
      this.aim = 0;
    }
    this.settle(dt, WOW.W / 2, 156, 1, 0.9);
    this.vx = 0;
    this.vy = 0;
    const want = Math.atan2(game.player.x - this.x, game.player.y - this.y);
    this.aim += WOW.clamp(want - this.aim, -dt * 1.4, dt * 1.4);
    this.aim = WOW.clamp(this.aim, -1.1, 1.1);
    if (this.y < 110 || game.enemyShots.length > 72) return;
    this.cool -= dt;
    if (this.cool <= 0) {
      const mx = this.x + Math.sin(this.aim) * 30;
      const my = this.y + Math.cos(this.aim) * 30;
      const n = phase === 3 ? 3 : 1;
      for (let i = 0; i < n; i++) {
        const a = this.aim + (i - (n - 1) / 2) * 0.16;
        game.enemyShots.push(new WOW.Projectile(mx, my, Math.sin(a) * 245, Math.cos(a) * 245, { r: 6.5, dmg: 1, life: 4 }));
      }
      game.fx.burst(mx, my, 'muzzle');
      this.cool = phase === 1 ? 1.05 : phase === 2 ? 0.85 : 0.75;
    }
    this.diveCd -= dt;
    if (this.diveCd <= 0) {
      /* MG embrasures either side sweep a short fan. */
      this.diveCd = phase === 1 ? 2.4 : 1.7;
      this.fan(game, phase === 1 ? 5 : 7, 1.25, 190);
    }
    if (phase >= 2) {
      this.addT -= dt;
      if (this.addT <= 0) {
        this.addT = 9;
        game.queueEnemy(new Enemy('gun', 54, -28));
        game.queueEnemy(new Enemy('gun', WOW.W - 54, -70));
      }
    }
  };

  /*
   * The Ardennes: a Tiger II. The turret glows white before the 88 fires (the
   * same tell as the bomber dive), the hull MG chatters, and Panthers come up.
   */
  Enemy.prototype.runTiger = function (dt, game) {
    const phase = this.hpPhase(0.5, 0);
    this.phase = phase;
    const tx = WOW.W / 2 + Math.sin(this.t * 0.32 + this.seed) * 130;
    this.settle(dt, tx, 168, 0.9, 0.9);
    this.vx = Math.cos(this.t * 0.32 + this.seed) * 42;
    this.vy = 0;
    const want = Math.atan2(game.player.x - this.x, -(game.player.y - this.y));
    let d = want - this.aim;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.aim += WOW.clamp(d, -dt * 0.9, dt * 0.9);
    if (this.y < 120 || game.enemyShots.length > 72) return;
    if (this.state === 'lay') {
      this.stateT -= dt;
      this.flash = 1;
      if (this.stateT <= 0) {
        this.state = '';
        const n = phase === 1 ? 1 : 3;
        const mx = this.x + Math.sin(this.aim) * this.w * 0.9;
        const my = this.y - Math.cos(this.aim) * this.w * 0.9;
        for (let i = 0; i < n; i++) {
          const a = this.aim + (i - (n - 1) / 2) * 0.2;
          game.enemyShots.push(new WOW.Projectile(mx, my, Math.sin(a) * 330, -Math.cos(a) * 330, { r: 6, dmg: 1, life: 4 }));
        }
        game.fx.burst(mx, my, 'muzzle');
        game.addShake(2);
        this.cool = phase === 1 ? 1.9 : 1.4;
      }
      return;
    }
    this.cool -= dt;
    if (this.cool <= 0) {
      this.state = 'lay';
      this.stateT = 0.55;
    }
    this.diveCd -= dt;
    if (this.diveCd <= 0) {
      this.diveCd = phase === 1 ? 1.5 : 1.1;
      this.aimed(game, 4, 0.07, 230, 0.18);
    }
    if (phase === 2) {
      this.addT -= dt;
      if (this.addT <= 0 && game.ground.length < 4) {
        this.addT = 8;
        game.ground.push(new WOW.Ground(80, -40));
        game.ground.push(new WOW.Ground(WOW.W - 80, -90));
      }
    }
  };

  /*
   * Germany, April 1945: an Me 262. Too fast to dogfight, it holds, telegraphs,
   * then slashes through the lane on a firing pass and comes round again.
   */
  Enemy.prototype.runJet = function (dt, game) {
    const phase = this.hpPhase(0.5, 0);
    this.phase = phase;
    if (!this.state) {
      this.state = 'hold';
      this.stateT = 2.2;
    }
    this.stateT -= dt;
    if (this.state === 'hold') {
      const tx = WOW.W / 2 + Math.sin(this.t * 1.1 + this.seed) * 120;
      const ox = this.x;
      this.settle(dt, tx, 112, 2.4, 2);
      this.vx = (this.x - ox) / Math.max(dt, 0.001);
      this.vy = 0;
      this.cool -= dt;
      if (this.cool <= 0 && this.y > 70 && game.enemyShots.length < 74) {
        this.aimed(game, 4, 0.06, 285, 0.05);
        this.cool = phase === 1 ? 0.9 : 0.65;
      }
      if (this.stateT <= 0) {
        this.state = 'tell';
        this.stateT = 0.5;
        this.diveX = WOW.clamp(game.player.x + (this.x < WOW.W / 2 ? 120 : -120), 40, WOW.W - 40);
        WOW.audio.warning();
      }
    } else if (this.state === 'tell') {
      this.flash = 1;
      this.vx = 0;
      this.vy = 0;
      if (this.stateT <= 0) {
        this.state = 'pass';
        const dx = this.diveX - this.x;
        const dy = WOW.H + 120 - this.y;
        const k = 560 / Math.hypot(dx, dy);
        this.vx = dx * k;
        this.vy = dy * k;
        this.stateT = 3;
        this.gunT = 0;
      }
    } else if (this.state === 'pass') {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.gunT -= dt;
      if (this.gunT <= 0 && this.y < WOW.H - 60 && game.enemyShots.length < 80) {
        this.gunT = 0.07;
        const sp = Math.hypot(this.vx, this.vy) + 200;
        const ux = this.vx / (sp - 200);
        const uy = this.vy / (sp - 200);
        this.shell(game, this.x + ux * 30, this.y + uy * 30, ux * sp, uy * sp);
      }
      if (this.y > WOW.H + 100 || this.stateT <= 0) {
        this.state = 'return';
        this.x = 60 + Math.random() * (WOW.W - 120);
        this.y = -120;
        this.vx = 0;
        this.vy = 0;
        this.stateT = 1.2;
        if (phase === 2) {
          game.queueEnemy(new Enemy('fighter', WOW.W / 2 - 80, -30));
          game.queueEnemy(new Enemy('fighter', WOW.W / 2 + 80, -30));
        }
      }
    } else {
      this.settle(dt, this.x, 112, 1, 3);
      this.vx = 0;
      this.vy = 0;
      if (this.stateT <= 0) {
        this.state = 'hold';
        this.stateT = phase === 1 ? 2.6 : 1.7;
      }
    }
  };

  Enemy.prototype.runBoss = function (dt, game) {
    const phase = this.hp / this.maxHp > 0.68 ? 1 : this.hp / this.maxHp > 0.36 ? 2 : 3;
    this.phase = phase;
    if (this.diving === 1) {
      this.diveT -= dt;
      this.flash = 1;
      this.vx = 0;
      this.vy = 0;
      if (this.diveT <= 0) {
        this.diving = 2;
        this.diveT = 0.72;
      }
      return;
    }
    if (this.diving === 2) {
      this.diveT -= dt;
      this.x += (this.diveX - this.x) * Math.min(1, dt * 7);
      const destY = this.pattern === 'boss2' ? 250 : 470;
      this.y += (destY - this.y) * Math.min(1, dt * 5.5);
      this.vx = 0;
      this.vy = 0;
      if (this.diveT <= 0) {
        this.diving = 3;
        this.diveT = 1;
      }
      return;
    }
    if (this.diving === 3) {
      this.diveT -= dt;
      this.y += (this.homeY - this.y) * Math.min(1, dt * 2.4);
      this.vy = 0;
      this.vx = 0;
      if (this.diveT <= 0) this.diving = 0;
      return;
    }

    const cliff = this.pattern === 'boss2';
    const sway = phase === 1 ? 110 : phase === 2 ? 145 : 165;
    const freq = phase === 1 ? 0.65 : phase === 2 ? 1 : 1.3;
    const tx = WOW.W / 2 + Math.sin(this.t * freq + this.seed) * sway;
    this.x += (tx - this.x) * Math.min(1, dt * 2);
    this.y += (this.homeY - this.y) * Math.min(1, dt * 1.5);
    this.vx = Math.cos(this.t * freq + this.seed) * 80;
    this.vy = 0;

    this.cool -= dt;
    if (this.cool <= 0 && game.enemyShots.length < 70) {
      if (cliff && phase === 1) {
        this.fan(game, 3, 0.85, 180);
        this.mine(game);
        this.cool = 1.35;
      } else if (cliff && phase === 2) {
        this.aimed(game, 3, 0.2, 230, 0.12);
        this.mine(game);
        this.cool = 0.9;
      } else if (cliff) {
        this.fan(game, 5, 1.2, 200);
        this.mine(game);
        this.cool = 0.62;
      } else if (phase === 1) {
        this.aimed(game, 3, 0.18, 220, 0.2);
        this.cool = 1.25;
      } else if (phase === 2) {
        if (Math.random() < 0.5) this.fan(game, 5, 1.05, 190);
        else this.aimed(game, 2, 0.12, 250, 0.12);
        this.cool = 0.82;
      } else {
        this.aimed(game, 3, 0.14, 270, 0.1);
        if (Math.random() < 0.45) this.fan(game, 6, 1.15, 200);
        this.cool = 0.58;
      }
    }

    if (phase >= 2) {
      this.addT -= dt;
      if (this.addT <= 0) {
        this.addT = cliff ? 7.5 : 8.5;
        if (cliff) {
          game.queueEnemy(new Enemy('fighter', WOW.W / 2 - 80, -30));
          game.queueEnemy(new Enemy('fighter', WOW.W / 2 + 80, -30));
        } else {
          game.queueEnemy(new Enemy('sweeper', -30, 90, { vx: 150, vy: 50 }));
          game.queueEnemy(new Enemy('sweeper', WOW.W + 30, 150, { vx: -150, vy: 50 }));
        }
      }
    }
    if (phase === 3) {
      this.diveCd -= dt;
      if (this.diveCd <= 0) {
        this.diveCd = 8;
        this.diving = 1;
        this.diveT = 0.55;
        this.diveX = game.player.x;
      }
    }
  };

  /* Fighter leader. Stays in the top of the lane and rakes the box. */
  Enemy.prototype.runAce = function (dt, game) {
    const phase = this.hp / this.maxHp > 0.5 ? 1 : 2;
    this.phase = phase;
    const sway = phase === 1 ? 100 : 150;
    const freq = phase === 1 ? 0.85 : 1.35;
    const tx = WOW.W / 2 + Math.sin(this.t * freq + this.seed) * sway;
    this.x += (tx - this.x) * Math.min(1, dt * 2.6);
    this.y += (118 - this.y) * Math.min(1, dt * 1.7);
    this.vx = Math.cos(this.t * freq + this.seed) * 100;
    this.vy = 0;
    this.cool -= dt;
    if (this.cool <= 0 && game.enemyShots.length < 74) {
      this.aimed(game, phase === 1 ? 3 : 4, 0.16, 255, 0.08);
      if (phase === 2) this.fan(game, 4, 0.95, 185);
      this.cool = phase === 1 ? 0.78 : 0.48;
    }
    if (phase === 2) {
      this.addT -= dt;
      if (this.addT <= 0) {
        this.addT = 6.5;
        game.queueEnemy(new Enemy('fighter', WOW.W / 2 - 70, -24));
        game.queueEnemy(new Enemy('fighter', WOW.W / 2 + 70, -24));
      }
    }
  };

  Enemy.prototype.fire = function (game) {
    if (game.enemyShots.length > 80) return;
    if (this.shot === 'down') {
      this.shell(game, this.x, this.y + 16, 0, 210);
    } else if (this.shot === 'across') {
      const dir = this.x < WOW.W / 2 ? 1 : -1;
      const aim = WOW.clamp((game.player.y - this.y) * 0.18, -50, 90);
      this.shell(game, this.x + dir * 10, this.y, dir * 250, aim);
    } else if (this.shot === 'aimed') {
      this.aimed(game, 2, 0.14, 240, 0.22);
    } else if (this.shot === 'fan') {
      this.fan(game, 3, 0.7, 200);
    }
  };

  Enemy.prototype.shell = function (game, x, y, vx, vy) {
    game.enemyShots.push(new WOW.Projectile(x, y, vx, vy, { r: 4, dmg: 1, life: 4 }));
  };

  Enemy.prototype.aimed = function (game, count, spread, speed, inaccuracy) {
    const dx = game.player.x - this.x;
    const dy = game.player.y - this.y;
    const base = Math.atan2(dx, dy);
    const mid = (count - 1) / 2;
    for (let i = 0; i < count; i++) {
      const a = base + (i - mid) * spread + (Math.random() - 0.5) * inaccuracy;
      this.shell(game, this.x, this.y + 10, Math.sin(a) * speed, Math.cos(a) * speed);
    }
  };

  Enemy.prototype.mine = function (game) {
    const vx = (Math.random() - 0.5) * 36;
    game.enemyShots.push(new WOW.Projectile(
      this.x + (Math.random() - 0.5) * 50,
      this.y + 24,
      vx,
      76,
      { r: 6.5, dmg: 1, life: 6 }
    ));
  };

  Enemy.prototype.fan = function (game, count, width, speed) {
    const mid = (count - 1) / 2;
    for (let i = 0; i < count; i++) {
      const a = (i - mid) * (width / Math.max(1, count - 1));
      this.shell(game, this.x, this.y + 18, Math.sin(a) * speed, Math.cos(a) * speed);
    }
  };

  /* Sprite nose is up. atan2(vx, -vy) turns that nose onto the velocity. */
  Enemy.prototype.heading = function () {
    if (this.pattern === 'carrier') return -Math.PI / 2;
    if (this.pattern === 'battery') return 0;
    if (this.pattern === 'kingtiger') return this.aim;
    if (this.pattern === 'jet' && this.state === 'pass') return Math.atan2(this.vx, -this.vy);
    if (this.boss || this.pattern === 'cruise') {
      return Math.PI + WOW.clamp(this.vx / 280, -0.3, 0.3);
    }
    const sp = Math.hypot(this.vx, this.vy);
    if (sp < 12) return Math.PI;
    return Math.atan2(this.vx, -this.vy);
  };

  /* Opposite the velocity. A hover has no speed, so the trail goes up-screen, behind the nose. */
  Enemy.prototype.trailSmoke = function (dt, game) {
    if (this.pattern === 'gun' || this.hp >= this.maxHp * 0.4) return;
    this.smokeT -= dt;
    if (this.smokeT > 0) return;
    this.smokeT = 0.042;
    const sp = Math.hypot(this.vx, this.vy);
    let ux = 0;
    let uy = -1;
    if (sp >= 12) {
      ux = -this.vx / sp;
      uy = -this.vy / sp;
    }
    const back = Math.max(18, this.w * 0.38);
    const side = (Math.random() - 0.5) * 22;
    game.fx.damageSmoke(
      this.x + ux * back - uy * side * 0.2,
      this.y + uy * back + ux * side * 0.2,
      ux * 34 - uy * side,
      uy * 34 + ux * side
    );
  };

  Enemy.prototype.hurt = function (amount, game) {
    if (!this.alive) return;
    this.hp -= amount;
    this.hitFlash = 2;
    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      game.onKill(this);
    }
  };

  Enemy.prototype.drawGun = function (ctx) {
    const dir = this.x < WOW.W / 2 ? 1 : -1;
    const hot = this.hitFlash > 0;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.fillStyle = hot ? '#fff' : '#6d5b3c';
    ctx.fillRect(-13, -8, 26, 16);
    ctx.strokeStyle = hot ? '#fff' : '#2a2418';
    ctx.lineWidth = 1;
    ctx.strokeRect(-13, -8, 26, 16);
    ctx.fillStyle = hot ? '#fff' : '#1c1c1c';
    ctx.fillRect(dir > 0 ? 2 : -18, -2.5, 16, 5);
    ctx.fillStyle = hot ? '#fff' : '#3a3a36';
    ctx.fillRect(-4, -16, 8, 12);
    ctx.restore();
  };

  /* Concrete casemate: the gun slit faces the beach, the barrel traverses onto you. */
  Enemy.prototype.drawBattery = function (ctx) {
    const hot = this.hitFlash > 0;
    const w = this.w;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 6, -34 + 8, w, 70, 14);
    ctx.fill();
    ctx.fillStyle = hot ? '#fff' : '#6f6c62';
    ctx.beginPath();
    ctx.roundRect(-w / 2 - 12, -18, w + 24, 46, 10);
    ctx.fill();
    ctx.fillStyle = hot ? '#fff' : '#9a968a';
    ctx.beginPath();
    ctx.roundRect(-w / 2, -34, w, 62, 12);
    ctx.fill();
    ctx.fillStyle = hot ? '#fff' : '#b3ae9f';
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 10, -28, w - 20, 34, 8);
    ctx.fill();
    if (!hot) {
      ctx.fillStyle = 'rgba(70, 86, 52, 0.55)';
      for (let i = 0; i < 9; i++) {
        ctx.beginPath();
        ctx.arc(-w / 2 + 14 + i * 15, -24 + (i % 3) * 9, 6 + (i % 2) * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#1a1a18';
      ctx.fillRect(-36, 18, 72, 9);
      ctx.fillRect(-w / 2 + 6, 20, 16, 6);
      ctx.fillRect(w / 2 - 22, 20, 16, 6);
      ctx.fillStyle = '#a89470';
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.ellipse(-w / 2 - 6 + i * 6, 34 - (i % 2) * 2, 5, 3, 0, 0, Math.PI * 2);
        ctx.ellipse(w / 2 + 6 - i * 6, 34 - (i % 2) * 2, 5, 3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.save();
    ctx.translate(0, 20);
    ctx.rotate(-this.aim);
    ctx.fillStyle = hot ? '#fff' : '#2c2c28';
    ctx.fillRect(-4, 0, 8, 34);
    ctx.fillStyle = hot ? '#fff' : '#454540';
    ctx.fillRect(-6, 30, 12, 6);
    ctx.restore();
    ctx.restore();
  };

  /* Akagi's wake trails off the stern (right end) as she steams to port. */
  Enemy.prototype.drawWake = function (ctx) {
    const stern = this.x + this.span + 18;
    ctx.save();
    ctx.fillStyle = 'rgba(230, 242, 248, 0.32)';
    for (let i = 0; i < 6; i++) {
      const k = i / 6;
      const wob = Math.sin(this.t * 2 + i) * 2;
      ctx.beginPath();
      ctx.ellipse(stern + i * 26, this.y + wob, 18 + i * 4, 6 + i * 3, 0, 0, Math.PI * 2);
      ctx.globalAlpha = 0.9 - k * 0.8;
      ctx.fill();
    }
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.ellipse(this.x - this.span - 10, this.y, 14, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  Enemy.prototype.draw = function (ctx) {
    if (this.pattern === 'gun') {
      this.drawGun(ctx);
      return;
    }
    if (this.pattern === 'battery') {
      this.drawBattery(ctx);
      return;
    }
    if (this.pattern === 'carrier') this.drawWake(ctx);
    else if (this.surface) WOW.shadow(ctx, this.x, this.y, this.w * 0.55);
    const rot = this.heading();
    if (this.type === 'elite' && !(this.hitFlash > 0)) {
      ctx.save();
      ctx.strokeStyle = 'rgba(230, 195, 92, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r + 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (this.hitFlash > 0) {
      WOW.blitTint(ctx, this.sprite, this.x, this.y, this.w, rot, 1, 'white');
      return;
    }
    WOW.blit(ctx, this.sprite, this.x, this.y, this.w, rot, 1);
    /* Boss dive telegraph: a white wash over the sprite, no canvas filter. */
    if (this.flash > 0.4) WOW.blitTint(ctx, this.sprite, this.x, this.y, this.w, rot, 0.55, 'white');
  };

  WOW.Enemy = Enemy;
})(window.WOW = window.WOW || {});
