/**
 * Player fighter. Fixed near the bottom of the waterfall.
 * Weapon tier is permanent for the sortie. Rockets are the top of the ladder.
 * The heavy cannon is a timed beam granted by a crate collected past rockets.
 * Wing pods are the R-Type "options": they lag behind and fire on their own.
 */
(function (WOW) {
  function Player() {
    this.reset(true);
  }

  Player.prototype.reset = function (full) {
    this.x = WOW.W / 2;
    this.y = WOW.H - 110;
    this.prevX = this.x;
    this.bank = 0;
    this.cool = 0;
    this.podCool = 0;
    this.rocketCool = 0;
    this.iFrames = 1.5;
    this.alive = true;
    this.auto = true;
    this.laser = 0;
    this.bombCd = 0;
    this.spawn = 0.35;
    this.pods = [
      { x: this.x - 46, y: this.y + 20 },
      { x: this.x + 46, y: this.y + 20 },
    ];
    this.applyCraft('spitfire');
    if (full) {
      this.lives = WOW.PLAYER.lives;
      this.bombs = WOW.PLAYER.bombs;
      this.tier = 0;
    }
  };

  Player.prototype.applyCraft = function (id) {
    let picked = null;
    const roster = WOW.PLANES || [];
    for (let i = 0; i < roster.length; i++) {
      if (roster[i].id === id) picked = roster[i];
    }
    const base = WOW.CRAFT[id] || picked || WOW.CRAFT.spitfire;
    const src = picked || base;
    this.craft = {
      id: src.id || base.id,
      sprite: src.sprite || base.sprite,
      speed: src.speed || base.speed,
      focus: src.focus || base.focus,
      hitR: src.hitR || base.hitR,
      drawW: src.drawW || base.drawW,
      minY: src.minY != null ? src.minY : base.minY,
      edge: src.edge != null ? src.edge : base.edge,
      kind: src.kind || null,
      rate: src.rate || null,
      dmg: src.dmg || 1,
      shipBonus: src.shipBonus || 0,
      hp: src.hp || 1,
    };
    /* Fortress and Thunderbolt are not title picks, so they keep the mission profile. */
    if (!picked && base) {
      this.craft.speed = base.speed;
      this.craft.focus = base.focus;
      this.craft.hitR = base.hitR;
      this.craft.drawW = base.drawW;
      this.craft.minY = base.minY;
      this.craft.edge = base.edge;
      this.craft.sprite = base.sprite;
      this.craft.hp = 1;
      this.craft.kind = null;
      this.craft.shipBonus = 0;
    }
    this.speed = this.craft.speed;
    this.focusSpeed = this.craft.focus;
    this.hitR = this.craft.hitR;
    this.drawW = this.craft.drawW;
    this.minY = this.craft.minY;
    this.sprite = this.craft.sprite;
    this.maxHp = this.craft.hp || 1;
    this.hp = this.maxHp;
    this.escort = 0;
    this.escortLeft = 0;
    this.escortReady = false;
  };

  /* Plane armament outranks a weaker crate. Rockets and pods still take over once earned. */
  Player.prototype.nativeArm = function () {
    const tier = WOW.WEAPONS[this.tier] || WOW.WEAPONS[0];
    const craft = this.craft;
    const rank = { single: 0, dual: 1, cannon: 2, spread: 2, pods: 3, rockets: 4 };
    if (!craft || !craft.kind) return { kind: tier.kind, rate: tier.rate, dmg: tier.kind === 'rockets' ? 5 : 1 };
    if ((rank[tier.kind] || 0) > (rank[craft.kind] || 0)) {
      return { kind: tier.kind, rate: tier.rate, dmg: tier.kind === 'rockets' ? 5 : 1 };
    }
    return { kind: craft.kind, rate: craft.rate || tier.rate, dmg: craft.dmg || 1 };
  };

  Player.prototype.update = function (dt, game) {
    if (!this.alive) return;
    if (this.spawn > 0) {
      this.spawn -= dt;
      const u = 1 - Math.max(this.spawn, 0) / 0.35;
      this.y = WOW.H - 36 - u * 74;
    }

    const input = game.input;
    const focus = input.focusHeld();
    const speed = focus ? (this.focusSpeed || WOW.PLAYER.focus) : (this.speed || WOW.PLAYER.speed);
    const axes = input.moveAxes();
    const mag = Math.hypot(axes.x, axes.y);
    if (mag > 0 && this.spawn <= 0) {
      this.x += (axes.x / mag) * speed * dt;
      this.y += (axes.y / mag) * speed * dt;
    }
    if (input.touchLiftPending) {
      if (this.spawn <= 0 && input.pointer.held && input.pointer.touch && input.touchOrigin) {
        const scale = input.playfieldPerCss();
        const cdx = (input.touchOrigin.x - this.x) / scale.x;
        const cdy = (input.touchOrigin.y - this.y) / scale.y;
        input.touchLift = (cdx * cdx + cdy * cdy) <= 100 * 100 ? 70 * scale.y : 0;
      }
      input.touchLiftPending = false;
    }
    if (this.spawn <= 0 && input.pointer.touch) {
      this.x += input.touchDx;
      this.y += input.touchDy;
      if (input.pointer.held && input.touchLift > 0) {
        const targetY = input.pointer.y - input.touchLift;
        this.y += (targetY - this.y) * Math.min(1, dt * 9);
      }
    } else if (input.pointer.held && this.spawn <= 0) {
      const k = Math.min(1, dt * (focus ? 8 : 14));
      this.x += (input.pointer.x - this.x) * k;
      this.y += (input.pointer.y - this.y) * k;
    }

    const edge = (this.craft && this.craft.edge) || 20;
    this.x = WOW.clamp(this.x, edge, WOW.W - edge);
    const minY = this.minY || WOW.PLAYER.minY;
    const tail = this.craft && this.craft.id === 'fortress' ? 100 : 72;
    this.y = WOW.clamp(this.y, minY, WOW.H - tail);
    this.x = WOW.clamp(this.x, 0, WOW.W);
    this.y = WOW.clamp(this.y, 0, WOW.H);

    const vx = (this.x - this.prevX) / Math.max(dt, 0.001);
    this.prevX = this.x;
    const targetBank = WOW.clamp(vx / 700, -0.42, 0.42);
    this.bank += (targetBank - this.bank) * Math.min(1, dt * 8);

    if (this.iFrames > 0) this.iFrames -= dt;
    if (this.bombCd > 0) this.bombCd -= dt;
    if (this.laser > 0) this.laser = Math.max(0, this.laser - dt);

    this.cool -= dt;
    if (this.rocketCool > 0) this.rocketCool -= dt;
    const shooting = this.auto || input.shootHeld();
    const isFort = this.craft && this.craft.id === 'fortress';
    const arm = this.nativeArm();
    const kind = WOW.WEAPONS[this.tier].kind;
    if (shooting && this.spawn <= 0) {
      if (!isFort && arm.kind === 'rockets') {
        if (this.rocketCool <= 0) {
          this.fireRockets(game, arm.dmg || 5);
          this.rocketCool = arm.rate;
        }
      } else if (this.cool <= 0) {
        this.fire(game);
        const pace = isFort ? 1.22 : 1;
        const rate = isFort ? WOW.WEAPONS[Math.min(this.tier, 3)].rate : arm.rate;
        this.cool = rate * pace;
      }
      if (isFort && kind === 'rockets' && this.rocketCool <= 0) {
        this.fireRockets(game, 5);
        this.rocketCool = 0.46;
      }
    }
    this.updatePods(dt, game);

    if (this.laser > 0) this.applyLaser(dt, game);
    if (game.level && game.level.escort) this.chargeEscort(dt, game);
    if (input.pressed('KeyE') || input.tapped('escort')) this.callEscort(game);
    if (input.bombPressed()) this.useBomb(game);
  };

  Player.prototype.chargeEscort = function (dt, game) {
    if (game.escortHome || this.escortLeft > 0) return;
    if (this.escort >= 1) return;
    this.escort = Math.min(1, this.escort + dt / WOW.ESCORT_FILL);
    if (this.escort >= 1 && !this.escortReady) {
      this.escortReady = true;
      game.banner = { text: 'ESCORT READY', t: 1.35 };
    }
  };

  Player.prototype.callEscort = function (game) {
    if (!game.level || !game.level.escort || game.escortHome) return;
    if (this.escort < 1 || this.escortLeft > 0 || !this.alive) return;
    this.escort = 0;
    this.escortReady = false;
    this.escortLeft = WOW.ESCORT_TIME;
    game.escorts = [
      { side: -1, x: this.x - 78, y: this.y + 24, cool: 0 },
      { side: 1, x: this.x + 78, y: this.y + 24, cool: 0 },
    ];
    game.banner = { text: 'LITTLE FRIENDS', t: 1.45 };
    WOW.audio.warning();
  };

  Player.prototype.fire = function (game) {
    if (this.craft && this.craft.id === 'fortress') {
      this.fireFortress(game);
      return;
    }
    const arm = this.nativeArm();
    const kind = arm.kind;
    const y = this.y - 34;
    const s = WOW.SHOT_SPEED;
    const dmg = arm.dmg || 1;
    if (kind === 'rockets') {
      this.fireRockets(game, dmg);
      return;
    }
    if (kind === 'single') this.shot(game, this.x, y, 0, -s, dmg);
    if (kind === 'dual' || kind === 'pods') {
      this.shot(game, this.x - 12, y, 0, -s, dmg);
      this.shot(game, this.x + 12, y + 1, 0, -s, dmg);
    }
    if (kind === 'cannon') {
      /* P-38: one 20 mm Hispano and four .50s, all in the nose, so no convergence. */
      this.shot(game, this.x, y - 4, 0, -s, dmg);
      this.shot(game, this.x - 5, y, 0, -s, dmg / 2);
      this.shot(game, this.x + 5, y, 0, -s, dmg / 2);
    }
    if (kind === 'spread') {
      this.shot(game, this.x, y, 0, -s, dmg);
      this.shot(game, this.x, y, Math.sin(-0.22) * s, -Math.cos(0.22) * s, dmg);
      this.shot(game, this.x, y, Math.sin(0.22) * s, -Math.cos(0.22) * s, dmg);
    }
    game.fx.burst(this.x, y, 'muzzle');
    WOW.audio.shot();
  };

  /* Nose, waist, and tail guns. Tiers open more of the box. */
  Player.prototype.fireFortress = function (game) {
    const y = this.y - 52;
    const s = WOW.SHOT_SPEED * 0.82;
    const tier = this.tier;
    this.shot(game, this.x - 14, y, 0, -s);
    this.shot(game, this.x + 14, y, 0, -s);
    if (tier >= 1) {
      this.shot(game, this.x - 46, this.y - 8, -s * 0.32, -s * 0.82);
      this.shot(game, this.x + 46, this.y - 8, s * 0.32, -s * 0.82);
    }
    if (tier >= 2) {
      this.shot(game, this.x, this.y + 36, -70, s * 0.42);
      this.shot(game, this.x, this.y + 36, 70, s * 0.42);
    }
    if (tier >= 3) {
      this.shot(game, this.x, y, Math.sin(-0.16) * s, -Math.cos(0.16) * s);
      this.shot(game, this.x, y, Math.sin(0.16) * s, -Math.cos(0.16) * s);
    }
    game.fx.burst(this.x, y, 'muzzle');
    WOW.audio.shot();
  };

  Player.prototype.shot = function (game, x, y, vx, vy, dmg) {
    game.playerShots.push(new WOW.Projectile(x, y, vx, vy, {
      friendly: true, dmg: dmg || 1, r: 3.2,
    }));
  };

  /* Wing pair. Pods keep the machine-gun stream once that tier is owned. */
  Player.prototype.fireRockets = function (game, dmg) {
    const y = this.y - 28;
    const s = 430;
    this.rocket(game, this.x - 18, y, -28, -s, dmg || 5);
    this.rocket(game, this.x + 18, y, 28, -s, dmg || 5);
    WOW.audio.rocket();
  };

  Player.prototype.rocket = function (game, x, y, vx, vy, dmg) {
    game.playerShots.push(new WOW.Projectile(x, y, vx, vy, {
      friendly: true, dmg: dmg || 5, r: 6, rocket: true, splash: 40,
    }));
  };

  Player.prototype.updatePods = function (dt, game) {
    const k = Math.min(1, dt * 5.5);
    for (let i = 0; i < 2; i++) {
      const p = this.pods[i];
      const tx = this.x + (i === 0 ? -48 : 48);
      const ty = this.y + 28;
      p.x += (tx - p.x) * k;
      p.y += (ty - p.y) * k;
    }
    if (this.tier < 3 || this.spawn > 0) return;
    if (this.craft && this.craft.id === 'fortress') return;
    this.podCool -= dt;
    if (this.podCool > 0) return;
    if (!(this.auto || game.input.shootHeld())) return;
    this.podCool = 0.15;
    this.shot(game, this.pods[0].x, this.pods[0].y - 12, -50, -600);
    this.shot(game, this.pods[1].x, this.pods[1].y - 12, 50, -600);
  };

  /* Beam damages anything overlapping the vertical lane from the nose to the top. */
  Player.prototype.applyLaser = function (dt, game) {
    const dmg = WOW.LASER_DPS * dt;
    const half = 12;
    for (let i = 0; i < game.enemies.length; i++) {
      const e = game.enemies[i];
      if (!e.alive) continue;
      if (e.y > this.y) continue;
      if (Math.abs(e.x - this.x) < e.r + half) e.hurt(dmg, game);
    }
    if (!game.ground) return;
    for (let i = 0; i < game.ground.length; i++) {
      const tank = game.ground[i];
      if (!tank.alive || tank.y > this.y) continue;
      if (Math.abs(tank.x - this.x) < tank.r + half) tank.hurt(dmg, game);
    }
  };

  Player.prototype.useBomb = function (game) {
    if (this.bombs <= 0 || this.bombCd > 0 || !this.alive) return;
    this.bombs -= 1;
    this.bombCd = 0.45;
    game.enemyShots.length = 0;
    for (let i = 0; i < game.enemies.length; i++) {
      const e = game.enemies[i];
      if (!e.alive) continue;
      e.hurt(e.boss ? 48 : e.hp, game);
    }
    if (game.ground) {
      for (let i = 0; i < game.ground.length; i++) {
        const tank = game.ground[i];
        if (!tank.alive) continue;
        const dx = tank.x - this.x;
        const dy = tank.y - this.y;
        if (dx * dx + dy * dy < 190 * 190) tank.hurt(tank.hp, game);
      }
    }
    WOW.buzz(45);
    game.fx.bombFlash();
    game.fx.explode(this.x, this.y, 'boss');
    WOW.audio.bomb();
  };

  Player.prototype.hit = function (game) {
    if (this.iFrames > 0 || !this.alive || this.spawn > 0) return;
    game.breakCombo();
    if ((this.hp || 1) > 1) {
      this.hp -= 1;
      this.iFrames = 0.55;
      game.fx.burst(this.x, this.y, 'spark');
      WOW.audio.hurt();
      WOW.buzz(25);
      return;
    }
    WOW.buzz(90);
    this.alive = false;
    this.lives -= 1;
    this.laser = 0;
    game.fx.explode(this.x, this.y, 'player');
    game.addShake(5);
    WOW.audio.hurt();
    if (this.lives <= 0) {
      game.mode = 'gameover';
      game.emitOver();
    } else {
      game.mode = 'dying';
      game.deathT = 0.9;
    }
  };

  Player.prototype.draw = function (ctx, showHit) {
    if (!this.alive) return;
    const blink = this.iFrames > 0 && Math.floor(performance.now() / 70) % 2 === 0;
    const alpha = blink ? 0.35 : 1;
    const sprite = this.sprite || 'player';
    if (this.tier >= 3 && !(this.craft && this.craft.id === 'fortress')) {
      for (let i = 0; i < this.pods.length; i++) {
        const p = this.pods[i];
        WOW.blit(ctx, sprite, p.x, p.y, 40, this.bank * 0.4, alpha);
      }
    }
    WOW.blit(ctx, sprite, this.x, this.y, this.drawW || WOW.PLAYER.drawW, this.bank, alpha);

    ctx.fillStyle = '#fff8e4';
    ctx.beginPath();
    ctx.arc(this.x, this.y, 1.6, 0, Math.PI * 2);
    ctx.fill();
    if (showHit) {
      ctx.strokeStyle = 'rgba(255,248,228,0.85)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.hitR || WOW.PLAYER.hitR, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (this.laser > 0) {
      const flicker = 0.75 + Math.sin(performance.now() / 30) * 0.25;
      ctx.save();
      ctx.globalAlpha = 0.22 * flicker;
      ctx.fillStyle = '#fff4c8';
      ctx.fillRect(this.x - 16, 0, 32, this.y - 30);
      ctx.globalAlpha = 0.55 * flicker;
      ctx.fillStyle = '#ffe7a4';
      ctx.fillRect(this.x - 5, 0, 10, this.y - 30);
      ctx.globalAlpha = 0.95 * flicker;
      ctx.fillStyle = '#fffdf6';
      ctx.fillRect(this.x - 1.4, 0, 2.8, this.y - 30);
      ctx.restore();
    }
  };

  WOW.Player = Player;
})(window.WOW = window.WOW || {});
