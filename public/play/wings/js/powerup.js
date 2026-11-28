/**
 * Upgrade crates. They drift down under a parachute.
 * Pickup is overlap only — no magnet — with a generous radius.
 */
(function (WOW) {
  function PowerUp(x, y) {
    this.x = x;
    this.y = y;
    this.vy = 58;
    this.t = Math.random() * 2;
    this.r = 28;
    this.alive = true;
    this.life = 14;
  }

  PowerUp.prototype.update = function (dt) {
    this.t += dt;
    this.life -= dt;
    this.y += this.vy * dt;
    this.x += Math.sin(this.t * 1.6) * 18 * dt;
    if (this.life <= 0 || this.y > WOW.H + 40) this.alive = false;
  };

  PowerUp.prototype.draw = function (ctx) {
    const bob = Math.sin(this.t * 3) * 3;
    const pulse = 0.45 + Math.sin(this.t * 5) * 0.2;
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = '#ffe08a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(this.x, this.y + 8, 18 + Math.sin(this.t * 4) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    WOW.blit(ctx, 'crate', this.x, this.y + bob, 62, Math.sin(this.t * 1.4) * 0.06, 1);
  };

  WOW.PowerUp = PowerUp;

  /* Ace medal. Drifts down, separate from the weapon crate. */
  function Medal(x, y) {
    this.x = x;
    this.y = y;
    this.vy = 42;
    this.t = Math.random() * 4;
    this.r = 14;
    this.alive = true;
    this.life = 8;
  }

  Medal.prototype.update = function (dt) {
    this.t += dt;
    this.life -= dt;
    this.y += this.vy * dt;
    this.x += Math.sin(this.t * 1.3) * 14 * dt;
    if (this.life <= 0 || this.y > WOW.H + 30) this.alive = false;
  };

  Medal.prototype.draw = function (ctx) {
    const pulse = 0.45 + Math.sin(this.t * 6) * 0.2;
    ctx.save();
    ctx.translate(this.x, this.y);
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 15);
    glow.addColorStop(0, 'rgba(255, 220, 130, ' + (0.35 + pulse * 0.35) + ')');
    glow.addColorStop(1, 'rgba(255, 196, 70, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e6c35c';
    ctx.beginPath();
    ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff6d0';
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.fillStyle = '#5c3e10';
    ctx.beginPath();
    ctx.moveTo(0, -3.2);
    ctx.lineTo(0.9, -0.9);
    ctx.lineTo(3.3, -0.7);
    ctx.lineTo(1.4, 0.8);
    ctx.lineTo(2, 3.2);
    ctx.lineTo(0, 1.8);
    ctx.lineTo(-2, 3.2);
    ctx.lineTo(-1.4, 0.8);
    ctx.lineTo(-3.3, -0.7);
    ctx.lineTo(-0.9, -0.9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  WOW.Medal = Medal;
})(window.WOW = window.WOW || {});
