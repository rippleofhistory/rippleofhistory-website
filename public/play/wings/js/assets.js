/**
 * Sprite loader. Painted plates are PNG with real alpha.
 * If a file is missing, a flat silhouette keeps the tester playable.
 * Nose of every aircraft file points up.
 */
(function (WOW) {
  WOW.images = {};
  WOW.assetsReady = false;

  WOW.FILES = {
    player: 'wings/assets/player.png',
    bf109: 'wings/assets/bf109.png',
    fw190: 'wings/assets/fw190.png',
    bomber: 'wings/assets/bomber.png',
    crate: 'wings/assets/crate.png',
    cloud: 'wings/assets/cloud.png',
    island: 'wings/assets/island.png',
    b17: 'wings/assets/b17.png',
    p47: 'wings/assets/p47.png',
    tank: 'wings/assets/tank.png',
    lightning: 'wings/assets/lightning.png',
    swordfish: 'wings/assets/swordfish.png',
    ju87: 'wings/assets/ju87.png',
    he111: 'wings/assets/he111.png',
    zero: 'wings/assets/zero.png',
    val: 'wings/assets/val.png',
    kate: 'wings/assets/kate.png',
    wildcat: 'wings/assets/wildcat.png',
    carrier: 'wings/assets/carrier.png',
    bf110: 'wings/assets/bf110.png',
    me262: 'wings/assets/me262.png',
  };

  WOW.loadAssets = function () {
    const names = Object.keys(WOW.FILES);
    return Promise.all(names.map(function (name) {
      return new Promise(function (resolve) {
        const img = new Image();
        img.onload = function () {
          WOW.images[name] = prepare(img);
          resolve();
        };
        img.onerror = function () {
          WOW.images[name] = null;
          resolve();
        };
        img.src = WOW.FILES[name];
      });
    })).then(function () {
      WOW.assetsReady = true;
    });
  };

  /*
   * The painted plates are stored at most 512 px wide (2x the widest draw;
   * small props such as the crate, tank and island at 256) and draw at
   * 40–240 playfield px. Each is scaled once if needed, and a black
   * and a white silhouette are baked beside it. That replaces the per-frame
   * ctx.filter calls, which are slow on phones and ignored by older Safari.
   */
  const MAX_W = 512;
  function prepare(img) {
    try {
      const k = Math.min(1, MAX_W / img.width);
      const w = Math.max(1, Math.round(img.width * k));
      const h = Math.max(1, Math.round(img.height * k));
      const base = document.createElement('canvas');
      base.width = w;
      base.height = h;
      const bg = base.getContext('2d');
      bg.imageSmoothingEnabled = true;
      bg.imageSmoothingQuality = 'high';
      bg.drawImage(img, 0, 0, w, h);
      base.tint = {
        black: silhouetteOf(base, '#000'),
        white: silhouetteOf(base, '#fff'),
      };
      return base;
    } catch (err) {
      return img;
    }
  }

  function silhouetteOf(src, color) {
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    return c;
  }

  /* Same as blit, but the sprite is drawn as a flat white or black shape. */
  WOW.blitTint = function (ctx, name, x, y, w, rot, alpha, tone) {
    const img = WOW.images[name];
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    if (img && img.tint && img.tint[tone]) {
      const h = w * (img.height / img.width);
      ctx.drawImage(img.tint[tone], -w / 2, -h / 2, w, h);
    } else {
      ctx._ink = tone === 'white' ? '#fff' : '#000';
      silhouette(ctx, name, w);
      ctx._ink = null;
    }
    ctx.restore();
  };

  WOW.blit = function (ctx, name, x, y, w, rot, alpha) {
    const img = WOW.images[name];
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    if (img) {
      const h = w * (img.height / img.width);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
    } else {
      silhouette(ctx, name, w);
    }
    ctx.restore();
  };

  function silhouette(ctx, name, w) {
    const h = name === 'bomber' ? w * 0.72 : name === 'crate' ? w * 1.15 : w * 0.8;
    if (name === 'lightning') {
      ctx.fillStyle = ctx._ink || '#6d7a55';
      ctx.strokeStyle = ctx._ink || '#1b1b1b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-w * 0.48, -h * 0.04);
      ctx.lineTo(w * 0.48, -h * 0.04);
      ctx.lineTo(w * 0.40, h * 0.08);
      ctx.lineTo(-w * 0.40, h * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(-w * 0.34, h * 0.02, w * 0.09, h * 0.38);
      ctx.fillRect(w * 0.25, h * 0.02, w * 0.09, h * 0.38);
      ctx.fillRect(-w * 0.40, h * 0.34, w * 0.80, h * 0.07);
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.46);
      ctx.lineTo(w * 0.09, -h * 0.18);
      ctx.lineTo(w * 0.08, h * 0.14);
      ctx.lineTo(0, h * 0.20);
      ctx.lineTo(-w * 0.08, h * 0.14);
      ctx.lineTo(-w * 0.09, -h * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return;
    }
    if (name === 'swordfish') {
      ctx.fillStyle = ctx._ink || '#8a8660';
      ctx.strokeStyle = ctx._ink || '#1b1b1b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.46);
      ctx.lineTo(w * 0.07, -h * 0.12);
      ctx.lineTo(w * 0.05, h * 0.26);
      ctx.lineTo(w * 0.16, h * 0.42);
      ctx.lineTo(0, h * 0.32);
      ctx.lineTo(-w * 0.16, h * 0.42);
      ctx.lineTo(-w * 0.05, h * 0.26);
      ctx.lineTo(-w * 0.07, -h * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -h * 0.08, w * 0.46, h * 0.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, h * 0.08, w * 0.36, h * 0.04, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(w * 0.02, h * 0.14, w * 0.03, h * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      return;
    }
    ctx.fillStyle = ctx._ink || (name === 'player' ? '#7f8f62' : name === 'crate' ? '#e0b23a' : '#5e6a48');
    ctx.strokeStyle = ctx._ink || '#1b1b1b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (name === 'cloud') {
      ctx.ellipse(0, 0, w * 0.4, w * 0.22, 0, 0, Math.PI * 2);
    } else if (name === 'island') {
      ctx.ellipse(0, 0, w * 0.36, w * 0.24, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#cbb98a';
    } else if (name === 'crate') {
      ctx.rect(-w * 0.28, -h * 0.2, w * 0.56, h * 0.4);
    } else {
      ctx.moveTo(0, -h * 0.48);
      ctx.lineTo(w * 0.46, h * 0.05);
      ctx.lineTo(w * 0.12, h * 0.08);
      ctx.lineTo(w * 0.16, h * 0.42);
      ctx.lineTo(0, h * 0.28);
      ctx.lineTo(-w * 0.16, h * 0.42);
      ctx.lineTo(-w * 0.12, h * 0.08);
      ctx.lineTo(-w * 0.46, h * 0.05);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  /* Altitude shadow: the sprite knocked to black, offset down-right. */
  WOW.planeShadow = function (ctx, name, x, y, w, rot) {
    const img = WOW.images[name];
    ctx.save();
    ctx.translate(x + 30, y + 35);
    if (rot) ctx.rotate(rot);
    ctx.scale(0.85, 0.85);
    ctx.globalAlpha = 0.35;
    if (img) {
      const h = w * (img.height / img.width);
      ctx.drawImage(img.tint ? img.tint.black : img, -w / 2, -h / 2, w, h);
    } else {
      ctx._ink = '#000';
      silhouette(ctx, name, w);
      ctx._ink = null;
    }
    ctx.restore();
  };

  WOW.shadow = function (ctx, x, y, rx) {
    ctx.save();
    ctx.translate(x + 3, y + rx * 0.55);
    ctx.scale(1, 0.38);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
})(window.WOW = window.WOW || {});
