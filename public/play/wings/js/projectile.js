/**
 * Player tracers and enemy cannon shells.
 * Friendly shots die on the first target. The heavy cannon is not a projectile;
 * Player applies it as a beam in player.js.
 */
(function (WOW) {
  function Projectile(x, y, vx, vy, opts) {
    opts = opts || {};
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.r = opts.r || 3;
    this.dmg = opts.dmg || 1;
    this.friendly = !!opts.friendly;
    this.alive = true;
    this.grazed = false;
    this.life = opts.life || 2.4;
    this.rocket = !!opts.rocket;
    this.splash = opts.splash || 0;
    /* Enemy rockets: kind 'rocket' draws a rocket; burst seconds until it bursts into a ring. */
    this.kind = opts.kind || '';
    this.burst = opts.burst || 0;
    this.burstN = opts.burstN || 8;
    this.burstSpeed = opts.burstSpeed || 120;
    this.popped = false;
  }

  Projectile.prototype.update = function (dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;
    if (this.life <= 0) this.alive = false;
    if (this.burst > 0) {
      this.burst -= dt;
      if (this.burst <= 0) {
        this.alive = false;
        this.popped = true;
      }
    }
    if (this.y < -30 || this.y > WOW.H + 30 || this.x < -30 || this.x > WOW.W + 30) {
      this.alive = false;
    }
  };

  Projectile.prototype.draw = function (ctx) {
    const ang = Math.atan2(this.vx, this.vy);
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(ang);
    if (this.rocket) {
      ctx.fillStyle = 'rgba(255, 110, 40, 0.4)';
      ctx.beginPath();
      ctx.ellipse(0, 12, 3.5, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f4f0e6';
      ctx.fillRect(-2.4, -8, 4.8, 16);
      ctx.fillStyle = '#c4522a';
      ctx.fillRect(-2.4, 2, 4.8, 5);
      ctx.fillStyle = '#f0d090';
      ctx.beginPath();
      ctx.moveTo(-2.6, -8);
      ctx.lineTo(0, -15);
      ctx.lineTo(2.6, -8);
      ctx.fill();
    } else if (this.kind === 'rocket') {
      ctx.fillStyle = 'rgba(255, 140, 40, 0.45)';
      ctx.beginPath();
      ctx.ellipse(0, -13, 4, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3c3a34';
      ctx.fillRect(-3.4, -8, 6.8, 18);
      ctx.fillStyle = '#d8402a';
      ctx.beginPath();
      ctx.moveTo(-3.4, 10);
      ctx.lineTo(0, 16);
      ctx.lineTo(3.4, 10);
      ctx.fill();
      ctx.fillStyle = (this.burst * 6) % 2 < 1 ? '#fff4c2' : '#ff6a2a';
      ctx.beginPath();
      ctx.arc(0, 4, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (this.friendly) {
      ctx.fillStyle = 'rgba(255, 214, 120, 0.28)';
      ctx.fillRect(-2.2, -14, 4.4, 20);
      ctx.fillStyle = '#fff8dc';
      ctx.fillRect(-0.9, -12, 1.8, 14);
    } else {
      WOW.drawEnemyRound(ctx, this.r);
    }
    ctx.restore();
  };

  /* paintEnemyRound builds a radial gradient. Bake it once per radius instead of per shell per frame. */
  const roundCache = {};
  WOW.drawEnemyRound = function (ctx, r) {
    let c = roundCache[r];
    if (!c) {
      const pad = r + 6;
      const s = WOW.SCALE || 2;
      c = document.createElement('canvas');
      c.width = Math.ceil(pad * 2 * s);
      c.height = c.width;
      const g = c.getContext('2d');
      g.scale(s, s);
      g.translate(pad, pad);
      WOW.paintEnemyRound(g, r);
      c.pad = pad;
      roundCache[r] = c;
    }
    ctx.drawImage(c, -c.pad, -c.pad, c.pad * 2, c.pad * 2);
  };

  /* Pale core and a red-orange ring. Radius is visual only; shot.r stays the hit size. */
  WOW.paintEnemyRound = function (ctx, r) {
    const glow = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r + 5.5);
    glow.addColorStop(0, 'rgba(255, 160, 48, 0.4)');
    glow.addColorStop(0.5, 'rgba(255, 64, 16, 0.78)');
    glow.addColorStop(1, 'rgba(160, 16, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r + 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ff4d14';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(0, 0, r + 1.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff4c2';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(2.2, r * 0.9), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1.2, r * 0.45), 0, Math.PI * 2);
    ctx.fill();
  };

  WOW.Projectile = Projectile;
})(window.WOW = window.WOW || {});
