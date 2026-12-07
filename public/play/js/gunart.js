// GT-15: weapon art, firing FX and shop showcase for the five shop weapons.
// Everything is drawn with canvas paths (no image files), in "art units": 1 unit = 1 game pixel at
// scale 1, origin at Kael's firing hand, barrel pointing +x, y down. The same drawing feeds the
// 480x270 game canvas (about 1.35 px per unit) and the shop cards (6-12 px per unit), so the gun you
// buy is the gun you hold. Period pieces: composite recurve bow (antiquity), Brown Bess flintlock
// (Napoleonic), M1911A1 (WWII service pistol), AK-47 (Cold War / Vietnam), M2 flamethrower (WWII).
(() => {
  "use strict";
  const R = (window.ROH = window.ROH || {});
  const TAU = Math.PI * 2;
  const OUT = "#0b0907";

  // ---------- palettes ----------
  const STEEL = ["#9aa3af", "#4b525d", "#23272e", "#111317"];
  const BLUED = ["#7d8796", "#3a404b", "#1b1e24", "#0c0d10"];
  const BRIGHT = ["#e8ecf0", "#a9b1bb", "#5f6772", "#2c3037"];
  const WALNUT = ["#b07436", "#7d4a1f", "#553012", "#2e1a0a"];
  const LAMINATE = ["#c0602a", "#8e3f18", "#5e260d", "#331306"];
  const BRASS = ["#fff0a8", "#e3bd4a", "#a37a1e", "#5a4210"];
  const OLIVE = ["#9aa767", "#66733d", "#434c27", "#262c15"];

  function grad(ctx, y0, y1, pal) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, pal[0]);
    g.addColorStop(0.28, pal[1]);
    g.addColorStop(0.72, pal[2]);
    g.addColorStop(1, pal[3]);
    return g;
  }
  function path(ctx, pts, close) {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    if (close !== false) ctx.closePath();
  }
  function shape(ctx, pts, fill, lw) {
    path(ctx, pts);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = lw || 0.32;
    ctx.strokeStyle = OUT;
    ctx.stroke();
  }
  function rect(ctx, x, y, w, h, fill, lw) {
    shape(ctx, [x, y, x + w, y, x + w, y + h, x, y + h], fill, lw);
  }
  function line(ctx, x0, y0, x1, y1, c, w, a) {
    ctx.save();
    if (a != null) ctx.globalAlpha *= a;
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.restore();
  }
  function dot(ctx, x, y, r, c) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = c;
    ctx.fill();
  }
  // Wood grain: a few long darker strokes clipped to the current path.
  function grain(ctx, x0, x1, y0, y1, seed, c) {
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = c || "rgba(30,14,4,0.45)";
    ctx.lineWidth = 0.18;
    let s = seed || 1;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const n = Math.max(3, Math.round((y1 - y0) * 1.4));
    for (let i = 0; i < n; i++) {
      const y = y0 + (i + rnd() * 0.6) * (y1 - y0) / n;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.bezierCurveTo(x0 + (x1 - x0) * 0.3, y + (rnd() - 0.5) * 1.2, x0 + (x1 - x0) * 0.7, y + (rnd() - 0.5) * 1.2, x1, y + (rnd() - 0.5) * 0.6);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---------- weapons ----------
  // st: { slide 0..1 (pistol slide / AK bolt back), cock 0..1 (musket hammer fallen), pull 0..1 (bow draw),
  //       arrow (bool, bow nocked), t (frames, for pilot light), low (bool: in-game, skip hair-fine detail) }
  function drawPistol(ctx, st) {
    const sl = (st.slide || 0) * 2.2;
    // frame + dust cover
    shape(ctx, [-3.6, -2.1, 11.4, -2.1, 11.4, -0.8, 7.0, -0.8, 6.4, -0.3, 1.6, -0.3, 1.4, -0.9, -3.6, -0.9], grad(ctx, -2.1, -0.3, BLUED));
    // trigger guard + trigger
    ctx.strokeStyle = OUT; ctx.lineWidth = 0.95;
    ctx.beginPath(); ctx.moveTo(6.6, -0.6); ctx.quadraticCurveTo(6.9, 2.6, 3.8, 2.5); ctx.lineTo(1.6, 2.4); ctx.stroke();
    ctx.strokeStyle = BLUED[1]; ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(6.6, -0.6); ctx.quadraticCurveTo(6.9, 2.6, 3.8, 2.5); ctx.lineTo(1.6, 2.4); ctx.stroke();
    shape(ctx, [3.4, -0.4, 4.3, -0.4, 4.0, 1.2, 3.5, 1.5], grad(ctx, -0.4, 1.5, STEEL), 0.22);
    // grip frame + walnut panel with checkering
    shape(ctx, [-3.9, -1.0, 1.6, -1.0, 1.2, 0.8, -0.4, 7.6, -4.6, 7.6, -5.0, 6.9, -3.9, 0.6, -5.2, -0.9, -4.6, -1.7], grad(ctx, -1, 7.6, BLUED));
    path(ctx, [-3.3, 0.2, 0.6, 0.2, -1.0, 6.7, -4.5, 6.7]);
    ctx.fillStyle = grad(ctx, 0, 6.7, WALNUT);
    ctx.fill();
    if (!st.low) {
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = "rgba(25,10,2,0.55)"; ctx.lineWidth = 0.14;
      for (let i = -8; i < 8; i += 0.75) {
        ctx.beginPath(); ctx.moveTo(-6 + i, 0); ctx.lineTo(-6 + i + 7, 7); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(2 + i, 0); ctx.lineTo(2 + i - 7, 7); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.strokeStyle = OUT; ctx.lineWidth = 0.22; path(ctx, [-3.3, 0.2, 0.6, 0.2, -1.0, 6.7, -4.5, 6.7]); ctx.stroke();
    dot(ctx, -1.7, 1.2, 0.42, BRIGHT[2]); dot(ctx, -2.7, 5.6, 0.42, BRIGHT[2]);
    // magazine base
    rect(ctx, -4.7, 7.5, 4.0, 0.7, grad(ctx, 7.5, 8.2, STEEL), 0.2);
    // hammer (cocks back as the slide cycles)
    ctx.save();
    ctx.translate(-4.2, -3.2);
    ctx.rotate(-(st.slide || 0) * 0.5);
    shape(ctx, [0.4, 0.5, -1.0, -1.3, -1.6, -1.0, -0.5, 1.0], grad(ctx, -1.3, 1.0, STEEL), 0.22);
    ctx.restore();
    // slide (moves back on recoil)
    ctx.save();
    ctx.translate(-sl, 0);
    // barrel visible when the slide is back
    rect(ctx, 9.4, -4.2, 3.2, 1.6, grad(ctx, -4.2, -2.6, BRIGHT), 0.2);
    shape(ctx, [-4.2, -2.1, -4.2, -4.4, -3.6, -5.1, 11.4, -5.1, 12.0, -4.5, 12.0, -2.1], grad(ctx, -5.1, -2.1, BLUED));
    if (!st.low) for (let x = -3.6; x < -0.8; x += 0.55) line(ctx, x, -4.7, x, -2.5, "rgba(0,0,0,0.6)", 0.16);
    // ejection port (casing brass glints inside when cycling)
    rect(ctx, 3.9, -4.7, 3.1, 1.3, "#07080a", 0.15);
    if ((st.slide || 0) > 0.2) rect(ctx, 4.4, -4.5, 1.7, 0.9, grad(ctx, -4.5, -3.6, BRASS), 0.1);
    // sights
    rect(ctx, 10.5, -5.9, 0.8, 0.85, BLUED[2], 0.15);
    rect(ctx, -3.8, -6.0, 1.5, 0.95, BLUED[2], 0.15);
    // muzzle bushing
    dot(ctx, 11.95, -3.4, 0.55, "#050506");
    // highlight
    line(ctx, -3.3, -4.85, 11.3, -4.85, "rgba(210,220,235,0.75)", 0.28);
    line(ctx, -3.3, -2.35, 11.6, -2.35, "rgba(0,0,0,0.5)", 0.2);
    ctx.restore();
    // slide stop + safety
    rect(ctx, 0.8, -2.5, 3.6, 0.55, grad(ctx, -2.5, -1.9, STEEL), 0.15);
    dot(ctx, 1.1, -2.2, 0.45, STEEL[1]);
  }

  function drawAK(ctx, st) {
    const bolt = (st.slide || 0) * 2.4;
    // stock (laminate)
    path(ctx, [-4.2, -2.6, -17.2, -1.6, -18.6, -1.8, -18.6, 4.4, -17.4, 4.6, -11, 2.4, -4.2, 0.7]);
    ctx.fillStyle = grad(ctx, -2.6, 4.6, LAMINATE); ctx.fill();
    if (!st.low) grain(ctx, -18.6, -4.2, -2.6, 4.6, 7);
    ctx.strokeStyle = OUT; ctx.lineWidth = 0.32;
    path(ctx, [-4.2, -2.6, -17.2, -1.6, -18.6, -1.8, -18.6, 4.4, -17.4, 4.6, -11, 2.4, -4.2, 0.7]); ctx.stroke();
    rect(ctx, -19.3, -1.9, 0.8, 6.6, grad(ctx, -1.9, 4.7, STEEL), 0.2);
    line(ctx, -17.6, -1.2, -6, -2.0, "rgba(255,200,150,0.35)", 0.25);
    // magazine (curved, ribbed)
    ctx.beginPath();
    ctx.moveTo(2.6, 0.7); ctx.lineTo(7.0, 0.7);
    ctx.quadraticCurveTo(7.9, 6.2, 11.8, 10.8);
    ctx.lineTo(8.3, 12.8);
    ctx.quadraticCurveTo(3.9, 7.8, 2.6, 0.7);
    ctx.closePath();
    ctx.fillStyle = grad(ctx, 0.7, 12.8, BLUED); ctx.fill();
    ctx.lineWidth = 0.32; ctx.strokeStyle = OUT; ctx.stroke();
    line(ctx, 3.8, 1.2, 9.2, 11.6, "rgba(200,210,225,0.35)", 0.3);
    // pistol grip
    path(ctx, [-2.7, 0.5, 0.5, 0.5, -0.5, 7.4, -3.7, 7.1, -3.9, 6.3]);
    ctx.fillStyle = grad(ctx, 0.5, 7.4, LAMINATE); ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = 0.3; ctx.stroke();
    if (!st.low) for (let y = 2; y < 7; y += 1.1) line(ctx, -3.2 + y * 0.12, y, -0.3 - y * 0.08, y, "rgba(0,0,0,0.35)", 0.16);
    // trigger guard + trigger
    ctx.strokeStyle = OUT; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(0.4, 0.8); ctx.lineTo(0.9, 3.2); ctx.lineTo(3.2, 3.2); ctx.lineTo(2.9, 0.8); ctx.stroke();
    ctx.strokeStyle = STEEL[1]; ctx.lineWidth = 0.4; ctx.stroke();
    shape(ctx, [1.4, 0.8, 2.0, 0.8, 1.8, 2.4, 1.5, 2.4], STEEL[1], 0.15);
    // receiver
    shape(ctx, [-4.6, -3.5, 8.6, -3.5, 9.6, -2.8, 9.6, 0.8, -4.6, 0.8, -4.6, -1.4], grad(ctx, -3.5, 0.8, BLUED));
    // top cover bulge
    shape(ctx, [-4.4, -3.5, -3.6, -4.2, 7.6, -4.2, 8.4, -3.5], grad(ctx, -4.2, -3.5, STEEL), 0.22);
    // magazine-well dimple, rivets, selector lever
    rect(ctx, 2.8, -1.6, 3.4, 1.9, "rgba(0,0,0,0.25)", 0.12);
    dot(ctx, -2.6, -0.2, 0.32, BRIGHT[1]); dot(ctx, 7.6, -0.2, 0.32, BRIGHT[1]); dot(ctx, 8.6, -2.2, 0.28, BRIGHT[1]);
    line(ctx, -3.4, -2.4, 4.2, -1.9, BLUED[0], 0.42);
    line(ctx, -3.4, -2.4, -3.4, -1.3, BLUED[0], 0.42);
    // bolt carrier + charging handle (cycles back on each shot)
    rect(ctx, 3.6 - bolt, -3.1, 3.6, 0.9, "#07080a", 0.12);
    shape(ctx, [6.0 - bolt, -2.9, 7.9 - bolt, -2.9, 8.3 - bolt, -2.3, 6.0 - bolt, -2.2], grad(ctx, -2.9, -2.2, BRIGHT), 0.18);
    line(ctx, -4.3, -3.3, 8.4, -3.3, "rgba(210,220,235,0.55)", 0.22);
    // rear sight block + leaf
    shape(ctx, [9.2, -3.5, 11.6, -3.5, 11.4, -4.6, 9.6, -4.4], grad(ctx, -4.6, -3.5, STEEL), 0.2);
    // lower handguard (wood, swelled)
    path(ctx, [9.6, -3.1, 18.6, -3.1, 18.6, -0.8, 17.8, 0.3, 10.5, 0.6, 9.6, -0.2]);
    ctx.fillStyle = grad(ctx, -3.1, 0.6, LAMINATE); ctx.fill();
    if (!st.low) grain(ctx, 9.6, 18.6, -3.1, 0.6, 11);
    ctx.strokeStyle = OUT; ctx.lineWidth = 0.3; path(ctx, [9.6, -3.1, 18.6, -3.1, 18.6, -0.8, 17.8, 0.3, 10.5, 0.6, 9.6, -0.2]); ctx.stroke();
    // upper handguard over the gas tube + gas tube + gas block
    rect(ctx, 18.4, -4.5, 3.6, 0.95, grad(ctx, -4.5, -3.55, STEEL), 0.2);
    shape(ctx, [11.4, -3.1, 11.4, -4.2, 12.0, -4.8, 18.4, -4.8, 18.8, -4.2, 18.8, -3.1], grad(ctx, -4.8, -3.1, LAMINATE), 0.26);
    shape(ctx, [21.6, -4.8, 22.8, -4.8, 23.4, -2.0, 21.9, -1.8], grad(ctx, -4.8, -1.8, BLUED), 0.22);
    rect(ctx, 18.5, -3.2, 1.1, 3.0, grad(ctx, -3.2, -0.2, STEEL), 0.2);
    // barrel, cleaning rod, front sight, slant muzzle brake
    rect(ctx, 19.4, -2.7, 8.4, 1.05, grad(ctx, -2.7, -1.65, STEEL), 0.22);
    line(ctx, 19.5, -1.15, 25.4, -1.15, STEEL[1], 0.4);
    shape(ctx, [25.0, -1.6, 25.6, -5.1, 26.0, -5.1, 26.1, -3.2, 26.8, -3.2, 26.9, -5.1, 27.3, -5.1, 27.6, -1.6], grad(ctx, -5.1, -1.6, BLUED), 0.2);
    shape(ctx, [27.7, -2.9, 29.6, -2.9, 29.0, -1.4, 27.7, -1.4], grad(ctx, -2.9, -1.4, BLUED), 0.2);
    line(ctx, 19.6, -2.55, 27.6, -2.55, "rgba(220,228,240,0.6)", 0.18);
  }

  function drawMusket(ctx, st) {
    // stock (walnut)
    const S = [-20.4, -2.3, -10, -1.7, -4, -1.9, 2, -2.3, 28.6, -2.3, 28.6, -0.5, 3, -0.5, 1.0, 1.1, -3, 1.6, -8, 2.3, -20, 5.6, -20.9, 5.2];
    path(ctx, S);
    ctx.fillStyle = grad(ctx, -2.3, 5.6, WALNUT); ctx.fill();
    if (!st.low) grain(ctx, -21, 28.6, -2.3, 5.6, 3);
    ctx.strokeStyle = OUT; ctx.lineWidth = 0.32; path(ctx, S); ctx.stroke();
    line(ctx, -19.6, -1.8, 26, -1.9, "rgba(255,210,150,0.3)", 0.3);
    // brass butt plate + trigger guard + side plate + ramrod pipes
    shape(ctx, [-20.4, -2.3, -21.3, -2.0, -21.7, 5.3, -20.0, 5.7], grad(ctx, -2.3, 5.7, BRASS), 0.22);
    ctx.strokeStyle = OUT; ctx.lineWidth = 0.75;
    ctx.beginPath(); ctx.moveTo(-6.2, 2.0); ctx.quadraticCurveTo(-2.6, 3.9, 1.0, 1.2); ctx.stroke();
    ctx.strokeStyle = BRASS[1]; ctx.lineWidth = 0.4; ctx.stroke();
    shape(ctx, [-1.6, 1.4, -1.0, 1.3, -1.3, 2.7, -1.7, 2.6], STEEL[1], 0.15);
    // ramrod
    line(ctx, 3.5, -0.95, 33.6, -0.95, "#3b2a1a", 0.5);
    line(ctx, 32.8, -0.95, 33.8, -0.95, BRIGHT[1], 0.6);
    for (const x of [12, 20, 27]) rect(ctx, x, -1.5, 1.2, 1.1, grad(ctx, -1.5, -0.4, BRASS), 0.15);
    // barrel (polished "bright" steel, slight taper) + muzzle ring + bayonet lug
    shape(ctx, [-2.4, -3.5, 34.2, -3.15, 34.2, -2.05, -2.4, -1.8], grad(ctx, -3.5, -1.8, BRIGHT), 0.26);
    rect(ctx, 33.4, -3.3, 0.9, 1.35, grad(ctx, -3.3, -1.95, BRIGHT), 0.18);
    rect(ctx, 32.2, -3.75, 0.7, 0.55, BRASS[2], 0.12);
    line(ctx, -2, -3.15, 33.8, -2.85, "rgba(255,255,255,0.75)", 0.22);
    // lock plate
    path(ctx, [-5.2, -1.6, -3.4, -2.6, 2.6, -2.6, 3.6, -1.6, 2.6, -0.7, -3.4, -0.7]);
    ctx.fillStyle = grad(ctx, -2.6, -0.7, STEEL); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 0.25; ctx.stroke();
    // pan + frizzen (springs open when fired)
    rect(ctx, 0.0, -3.0, 1.6, 0.5, BRASS[2], 0.15);
    ctx.save();
    ctx.translate(1.4, -2.9);
    ctx.rotate((st.cock || 0) * 0.7);
    shape(ctx, [-0.3, 0, 0.3, 0, 0.4, -2.6, -0.1, -2.6], grad(ctx, -2.6, 0, STEEL), 0.18);
    ctx.restore();
    // cock (hammer) with flint, falls forward when fired
    ctx.save();
    ctx.translate(-2.6, -2.2);
    ctx.rotate((st.cock || 0) * 0.85);
    ctx.lineCap = "round";
    ctx.strokeStyle = OUT; ctx.lineWidth = 1.05;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-1.4, -1.0, -0.6, -2.6, 0.6, -3.0); ctx.stroke();
    ctx.strokeStyle = STEEL[1]; ctx.lineWidth = 0.6; ctx.stroke();
    rect(ctx, 0.4, -3.6, 1.2, 0.5, STEEL[2], 0.12);
    shape(ctx, [1.6, -3.4, 2.5, -3.2, 1.6, -2.9], "#6f6a60", 0.12);
    ctx.restore();
    dot(ctx, -2.6, -2.2, 0.35, BRIGHT[1]);
  }

  function bowGeom(pull) {
    const p = Math.max(0, Math.min(1, pull || 0));
    const tipX = -4.0 - p * 2.6;
    const tipY = 15.8 - p * 1.2;
    return { p, tipX, tipY, nockX: -4.4 - p * 2.2 - p * 9.5 };
  }
  function drawBow(ctx, st) {
    const g = bowGeom(st.pull);
    const limb = (sgn) => {
      ctx.beginPath();
      ctx.moveTo(0.3, -2.6 * sgn);
      ctx.bezierCurveTo(0.6, -8 * sgn, g.tipX + 1.2, -12.8 * sgn, g.tipX, -g.tipY * sgn);
      ctx.quadraticCurveTo(g.tipX - 0.5, -(g.tipY + 1.6) * sgn, g.tipX + 1.6, -(g.tipY + 2.4) * sgn);
    };
    // string (drawn first so the limbs overlap it)
    const sx = g.nockX + 4.2;
    ctx.strokeStyle = "#efe6cf"; ctx.lineWidth = 0.32;
    ctx.beginPath(); ctx.moveTo(g.tipX - 0.2, -g.tipY); ctx.lineTo(g.tipX - 0.2 + (sx - g.tipX) * (g.p > 0.02 ? 1 : 0) - (g.p > 0.02 ? 0 : 0), 0); ctx.lineTo(g.tipX - 0.2, g.tipY);
    if (g.p > 0.02) { ctx.beginPath(); ctx.moveTo(g.tipX - 0.2, -g.tipY); ctx.lineTo(g.nockX, 0); ctx.lineTo(g.tipX - 0.2, g.tipY); }
    else { ctx.beginPath(); ctx.moveTo(g.tipX - 0.2, -g.tipY); ctx.quadraticCurveTo(g.tipX - 0.2 - (st.twang || 0) * Math.sin((st.t || 0) * 2.2), 0, g.tipX - 0.2, g.tipY); }
    ctx.stroke();
    for (const sgn of [1, -1]) {
      limb(sgn); ctx.strokeStyle = OUT; ctx.lineWidth = 2.1; ctx.lineCap = "round"; ctx.stroke();
      limb(sgn); ctx.strokeStyle = "#6b3d17"; ctx.lineWidth = 1.45; ctx.stroke();
      limb(sgn); ctx.strokeStyle = "#c79a5a"; ctx.lineWidth = 0.45; ctx.stroke(); // sinew back highlight
      // horn tip caps
      dot(ctx, g.tipX + 1.6, -(g.tipY + 2.4) * sgn, 0.55, BRASS[1]);
      // gold limb bands
      rect(ctx, -0.6, -3.4 * sgn - 0.35, 1.6, 0.7, grad(ctx, -0.35, 0.35, BRASS), 0.12);
    }
    // riser + leather grip wrap
    shape(ctx, [-0.9, -3.2, 1.3, -3.2, 1.5, 3.2, -0.9, 3.2], grad(ctx, -3.2, 3.2, ["#8a3a26", "#6a2216", "#4a160e", "#2a0a06"]), 0.25);
    if (!st.low) for (let y = -2.8; y < 3; y += 0.8) line(ctx, -0.8, y, 1.3, y + 0.5, "rgba(0,0,0,0.45)", 0.16);
    // arrow
    if (st.arrow) {
      const ax = g.nockX;
      line(ctx, ax, 0, 15.2, 0, "#2a1c10", 0.8);
      line(ctx, ax, 0, 15.2, 0, "#d2b483", 0.42);
      shape(ctx, [15.0, -0.95, 17.8, 0, 15.0, 0.95, 15.5, 0], grad(ctx, -0.95, 0.95, BRIGHT), 0.15);
      shape(ctx, [ax + 0.6, 0, ax + 3.4, -0.1, ax + 4.0, -1.3, ax + 1.4, -1.25], "#b01028", 0.12);
      shape(ctx, [ax + 0.6, 0, ax + 3.4, 0.1, ax + 4.0, 1.3, ax + 1.4, 1.25], "#e8dcc0", 0.12);
      dot(ctx, ax, 0, 0.35, "#e6c35c");
    }
  }

  function drawFlamerPack(ctx, st) {
    // twin fuel tanks + pressure sphere, worn on the back (drawn behind the wand)
    const tank = (x, dark) => {
      ctx.beginPath();
      ctx.moveTo(x, -9.6); ctx.arc(x + 1.75, -9.6, 1.75, Math.PI, 0); ctx.lineTo(x + 3.5, 6.4); ctx.arc(x + 1.75, 6.4, 1.75, 0, Math.PI); ctx.closePath();
      const gg = ctx.createLinearGradient(x, 0, x + 3.5, 0);
      const P = dark ? ["#3c4524", "#2a3118", "#1c210f", "#10140a"] : OLIVE;
      gg.addColorStop(0, P[2]); gg.addColorStop(0.35, P[0]); gg.addColorStop(0.7, P[1]); gg.addColorStop(1, P[3]);
      ctx.fillStyle = gg; ctx.fill(); ctx.lineWidth = 0.3; ctx.strokeStyle = OUT; ctx.stroke();
    };
    tank(-18.8, true);
    tank(-15.6, false);
    // straps
    rect(ctx, -19.4, -5.8, 8.4, 0.8, "#4a3a22", 0.15);
    rect(ctx, -19.4, 3.0, 8.4, 0.8, "#4a3a22", 0.15);
    // pressure sphere + valves
    dot(ctx, -15.7, -12.4, 2.0, OUT);
    const sg = ctx.createRadialGradient(-16.3, -13.0, 0.2, -15.7, -12.4, 2.0);
    sg.addColorStop(0, "#c8d0a0"); sg.addColorStop(0.5, OLIVE[1]); sg.addColorStop(1, OLIVE[3]);
    dot(ctx, -15.7, -12.4, 1.75, sg);
    rect(ctx, -17.6, -11.8, 0.9, 0.8, BRASS[1], 0.12);
    rect(ctx, -14.4, -11.8, 0.9, 0.8, BRASS[1], 0.12);
    if (!st.low) {
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.font = "bold 1.3px sans-serif";
      ctx.save(); ctx.translate(-13.4, -2); ctx.rotate(-Math.PI / 2); ctx.fillText("M2-2", 0, 0); ctx.restore();
    }
    // hose
    ctx.lineCap = "round";
    ctx.strokeStyle = OUT; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-13.6, 7.6); ctx.bezierCurveTo(-11, 11, -8.2, 4, -6.8, -0.8); ctx.stroke();
    ctx.strokeStyle = "#2c2a26"; ctx.lineWidth = 0.95; ctx.stroke();
    if (!st.low) { ctx.strokeStyle = "rgba(255,255,255,0.18)"; ctx.lineWidth = 0.25; ctx.setLineDash([0.5, 0.6]); ctx.stroke(); ctx.setLineDash([]); }
  }
  function drawFlamer(ctx, st) {
    if (st.pack !== false) drawFlamerPack(ctx, st);
    // rear grip + fuel valve lever
    shape(ctx, [-1.6, -0.8, 1.0, -0.8, 0.4, 5.4, -2.2, 5.2], grad(ctx, -0.8, 5.4, ["#3a3530", "#24201c", "#171411", "#0b0a08"]), 0.28);
    shape(ctx, [1.2, -0.6, 4.6, 1.8, 4.2, 2.4, 1.0, 0.4], grad(ctx, -0.6, 2.4, STEEL), 0.2);
    // main fuel tube
    shape(ctx, [-7.4, -2.6, 14.4, -2.6, 14.4, -0.5, -7.4, -0.5], grad(ctx, -2.6, -0.5, OLIVE), 0.3);
    line(ctx, -7, -2.25, 14, -2.25, "rgba(230,240,200,0.45)", 0.22);
    for (const x of [-5.6, 4.2, 12.6]) rect(ctx, x, -2.85, 0.9, 2.6, grad(ctx, -2.85, -0.25, STEEL), 0.15);
    // front grip
    shape(ctx, [8.0, -0.5, 10.0, -0.5, 9.8, 4.6, 7.6, 4.4], grad(ctx, -0.5, 4.6, ["#3a3530", "#24201c", "#171411", "#0b0a08"]), 0.26);
    // igniter cylinder
    shape(ctx, [14.2, -3.8, 18.6, -3.8, 18.6, 0.8, 14.2, 0.8], grad(ctx, -3.8, 0.8, STEEL), 0.28);
    if (!st.low) for (let x = 15.0; x < 18.4; x += 0.9) line(ctx, x, -3.6, x, 0.6, "rgba(0,0,0,0.45)", 0.2);
    line(ctx, 14.4, -3.4, 18.4, -3.4, "rgba(230,236,245,0.6)", 0.22);
    // nozzle
    rect(ctx, 18.6, -2.2, 4.6, 1.3, grad(ctx, -2.2, -0.9, BLUED), 0.22);
    rect(ctx, 23.1, -2.5, 1.1, 1.9, grad(ctx, -2.5, -0.6, BRASS), 0.2);
    // pilot flame flicker under the tip
    const t = st.t || 0;
    if (st.pilot !== false) {
      const fl = 0.7 + 0.3 * Math.sin(t * 0.9) + 0.15 * Math.sin(t * 2.3);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const pg = ctx.createRadialGradient(24.6, -0.3, 0, 24.6, -0.3, 1.6 * fl);
      pg.addColorStop(0, "rgba(220,240,255,0.95)"); pg.addColorStop(0.4, "rgba(90,170,255,0.75)"); pg.addColorStop(1, "rgba(255,150,40,0)");
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.ellipse(24.7, -0.4, 1.7 * fl, 0.9 * fl, -0.3, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  // Per-weapon specs: muzzle + ejection port in art units, bounding box for framing, showcase tilt.
  const SPECS = {
    bow: { draw: drawBow, muzzle: [17.8, 0], eject: null, box: [-9, -19, 18.5, 19], tilt: -0.62, era: "ANTIQUITY", model: "COMPOSITE RECURVE", kick: 0, climb: 0 },
    pistol: { draw: drawPistol, muzzle: [12.2, -3.4], eject: [5.4, -4.7], box: [-6, -6.4, 13, 8.4], tilt: 0, era: "WORLD WAR II", model: "M1911A1 .45", kick: 1.6, climb: 0.32 },
    musket: { draw: drawMusket, muzzle: [34.4, -2.6], eject: null, pan: [0.8, -3.2], box: [-22, -6.4, 35, 6], tilt: 0, era: "NAPOLEONIC", model: "BROWN BESS FLINTLOCK", kick: 2.6, climb: 0.2 },
    ak47: { draw: drawAK, muzzle: [29.8, -2.15], eject: [5.2, -3.3], box: [-19.6, -5.4, 30, 13], tilt: 0, era: "COLD WAR", model: "AK-47 7.62", kick: 1.1, climb: 0.1 },
    flamer: { draw: drawFlamer, muzzle: [24.4, -1.55], eject: null, box: [-20.8, -14.8, 26.5, 11], tilt: 0, era: "WORLD WAR II", model: "M2 FLAMETHROWER", kick: 0.25, climb: 0.02 },
  };


  // ---------- v8 (GT-17): blades, drawn the same way (art units, origin at the grip, edge along +x) ----------
  function bladeShape(ctx, len, curve, w) {
    // a single-edged blade from the guard (x=2) to the tip, curving up by `curve`
    ctx.beginPath();
    ctx.moveTo(2, -w * 0.5);
    ctx.quadraticCurveTo(len * 0.55, -w * 0.55 - curve, len, -curve * 1.6);
    ctx.quadraticCurveTo(len * 0.6, w * 0.5 - curve * 0.6, 2, w * 0.5);
    ctx.closePath();
  }
  function drawBasicBlade(ctx, st) {
    // grip + pommel
    ctx.fillStyle = "#4a2c18"; ctx.fillRect(-6, -1, 7, 2);
    ctx.fillStyle = "#b08a3c"; ctx.beginPath(); ctx.arc(-6.4, 0, 1.4, 0, TAU); ctx.fill();
    // cross guard
    ctx.fillStyle = "#c9a24a"; ctx.fillRect(0.6, -3.6, 1.8, 7.2);
    // blade
    const g = ctx.createLinearGradient(0, -1.6, 0, 1.6);
    g.addColorStop(0, "#f1efe6"); g.addColorStop(0.5, "#b9bcc2"); g.addColorStop(1, "#7d828c");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(2.4, -1.5); ctx.lineTo(20, -1.1); ctx.lineTo(23, 0); ctx.lineTo(20, 1.1); ctx.lineTo(2.4, 1.5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(60,60,70,0.7)"; ctx.lineWidth = 0.35; ctx.beginPath(); ctx.moveTo(3, 0); ctx.lineTo(19, 0); ctx.stroke();
  }
  function drawChronoBlade(ctx, st) {
    const t = st.t || 0;
    ctx.fillStyle = "#1d1a24"; ctx.fillRect(-9, -1.1, 10, 2.2);
    ctx.fillStyle = "#e6c35c";
    for (let i = 0; i < 4; i++) ctx.fillRect(-8.2 + i * 2.4, -1.1, 0.7, 2.2);
    // clock-ring tsuba
    ctx.strokeStyle = "#e6c35c"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(1.4, 0, 3.2, 0, TAU); ctx.stroke();
    ctx.save(); ctx.translate(1.4, 0); ctx.rotate(t * 0.05);
    ctx.strokeStyle = "#fff6c8"; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -2.4); ctx.moveTo(0, 0); ctx.lineTo(1.6, 0); ctx.stroke();
    ctx.restore();
    const g = ctx.createLinearGradient(0, -2, 0, 2);
    g.addColorStop(0, "#ffffff"); g.addColorStop(0.45, "#cfd6e2"); g.addColorStop(1, "#6f7890");
    ctx.fillStyle = g; bladeShape(ctx, 30, 1.6, 2.6); ctx.fill();
    ctx.strokeStyle = "rgba(255,226,122,0.75)"; ctx.lineWidth = 0.45;
    ctx.beginPath(); ctx.moveTo(4, -0.6); ctx.quadraticCurveTo(17, -1.6, 28, -2.4); ctx.stroke();
  }
  // v1.2 (GT-24 art, Game Developer): Infinite Blade v2 katana sprite. 6 px per art unit,
  // canvas 444x228 = x -24..50, y -22..16 units, grip at px (144,132). Falls back to the
  // vector blade below until the PNGs load (or if they fail, e.g. a missing asset).
  const IB = { blade: null, aura: [], ok: false, failed: false };
  (function loadIB() {
    if (typeof Image === "undefined") return;
    let left = 5;
    const mk = (src) => {
      const i = new Image();
      i.onload = () => { if (--left === 0 && !IB.failed) IB.ok = true; };
      i.onerror = () => { IB.failed = true; IB.ok = false; };
      i.src = src;
      return i;
    };
    IB.blade = mk("assets/infinite-blade-v2-blade.png");
    for (let k = 0; k < 4; k++) IB.aura[k] = mk("assets/infinite-blade-v2-aura-f" + k + ".png");
  })();
  function drawInfiniteBlade(ctx, st) {
    if (!IB.ok) return drawInfiniteBladeVector(ctx, st);
    const t = st.t || 0;
    const k = Math.floor(t / 6.6) % 4;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.translate(-24, -22);
    ctx.scale(1 / 6, 1 / 6);
    ctx.globalAlpha *= 0.85 + 0.15 * Math.sin(t * 0.21);
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(IB.aura[(k + 4) % 4], 0, 0);
    ctx.restore();
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.translate(-24, -22);
    ctx.scale(1 / 6, 1 / 6);
    ctx.drawImage(IB.blade, 0, 0);
    ctx.restore();
  }
  function drawInfiniteBladeVector(ctx, st) {
    const t = st.t || 0;
    ctx.fillStyle = "#0d0a14"; ctx.fillRect(-10, -1.2, 11, 2.4);
    ctx.fillStyle = "#8a5cff";
    for (let i = 0; i < 4; i++) ctx.fillRect(-9.2 + i * 2.6, -1.2, 0.7, 2.4);
    ctx.fillStyle = "#2a2140"; ctx.beginPath(); ctx.ellipse(1.4, 0, 1.6, 3.8, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = "#b99cff"; ctx.lineWidth = 0.5; ctx.stroke();
    const g = ctx.createLinearGradient(0, -2, 0, 2);
    g.addColorStop(0, "#5b5f78"); g.addColorStop(0.5, "#22243a"); g.addColorStop(1, "#0b0c16");
    ctx.fillStyle = g; bladeShape(ctx, 34, 1.9, 2.7); ctx.fill();
    // time-rift edge: a thin flickering violet/cyan line
    const k = 0.6 + 0.4 * Math.sin(t * 0.21);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = "rgba(170,140,255," + (0.85 * k) + ")"; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(3, -1.2); ctx.quadraticCurveTo(18, -2.6, 33.4, -3.1); ctx.stroke();
    ctx.strokeStyle = "rgba(120,240,255," + (0.6 * k) + ")"; ctx.lineWidth = 0.3;
    ctx.beginPath(); ctx.moveTo(6, -1.4); ctx.quadraticCurveTo(19, -2.4, 31, -2.9); ctx.stroke();
    ctx.restore();
  }
  const BLADE_SPECS = {
    blade_basic: { draw: drawBasicBlade, blade: "basic", box: [-8, -4, 23.5, 4], tilt: -0.5, era: "ANY ERA", model: "TRUSTY SWORD", trail: "#fff6c8", glow: "#e6c35c", len: 23 },
    blade_chrono: { draw: drawChronoBlade, blade: "chrono", box: [-10, -5, 30.5, 4], tilt: -0.5, era: "HARD · FULL CLEAR", model: "IAI SPECIAL", trail: "#fff6c8", glow: "#ffe27a", len: 30 },
    blade_infinite: { draw: drawInfiniteBlade, blade: "infinite", box: [-11, -5.5, 34.5, 4.5], tilt: -0.5, era: "INSANE · FULL CLEAR", model: "TIME CUT SPECIAL", trail: "#d9ccff", glow: "#8a5cff", len: 34 },
  };
  function specOf(id) { return SPECS[id] || BLADE_SPECS[id]; }
  // A quick crescent slash in art units, used by the shop showcase. k 1 = fresh.
  function slash(ctx, sp, k) {
    if (k <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const r = (sp.len || 24) * 0.95;
    for (let i = 3; i >= 1; i--) {
      ctx.strokeStyle = i === 1 ? sp.trail : sp.glow;
      ctx.globalAlpha = Math.min(1, k * 0.35 * i);
      ctx.lineWidth = 2.6 * (i / 3) * k + 0.4;
      ctx.beginPath(); ctx.arc(-2, 2, r - i * 1.5, -1.9, 0.5 + (1 - k) * 0.6); ctx.stroke();
    }
    ctx.restore();
  }

  function draw(ctx, id, st) {
    const s = specOf(id);
    if (!s) return;
    ctx.save();
    ctx.lineJoin = "round";
    s.draw(ctx, st || {});
    ctx.restore();
  }

  // Muzzle flash: hot core + forward spikes + side flares. k 0..1 (1 = fresh).
  function flash(ctx, x, y, size, k, seed, kind) {
    if (k <= 0) return;
    let s = (seed | 0) || 1;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = "lighter";
    const L = size * (0.6 + 0.6 * k);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, L * 1.6);
    glow.addColorStop(0, "rgba(255,250,220," + (0.9 * k) + ")");
    glow.addColorStop(0.35, "rgba(255,190,70," + (0.55 * k) + ")");
    glow.addColorStop(1, "rgba(255,90,20,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(L * 0.3, 0, L * 1.6, 0, TAU); ctx.fill();
    // spikes
    const n = kind === "musket" ? 7 : 5;
    ctx.fillStyle = "rgba(255,236,170," + (0.95 * k) + ")";
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * (kind === "pistol" ? 0.42 : 0.34) + (rnd() - 0.5) * 0.18;
      const len = L * (i === (n - 1) >> 1 ? 2.3 : 1.1 + rnd() * 0.7);
      const w = L * 0.22;
      ctx.moveTo(Math.cos(a + Math.PI / 2) * w * 0.5, Math.sin(a + Math.PI / 2) * w * 0.5);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.lineTo(Math.cos(a - Math.PI / 2) * w * 0.5, Math.sin(a - Math.PI / 2) * w * 0.5);
    }
    ctx.fill();
    // side flares (muzzle brake / ports)
    if (kind === "ak47") {
      ctx.fillStyle = "rgba(255,210,120," + (0.8 * k) + ")";
      ctx.beginPath(); ctx.ellipse(-0.4, -L * 0.75, L * 0.18, L * 0.7, 0.25, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-0.4, L * 0.75, L * 0.18, L * 0.7, -0.25, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = "rgba(255,255,255," + k + ")";
    ctx.beginPath(); ctx.ellipse(L * 0.25, 0, L * 0.45, L * 0.28, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // ---------- particle FX (casings, smoke, embers) ----------
  // Shared by the game (world coords) and each shop card (card coords). Hard caps keep phones happy.
  function Fx(cap) {
    this.cap = cap || 48;
    this.p = [];
  }
  Fx.prototype.casing = function (x, y, dir, floor, scale) {
    const k = scale || 1;
    this.add({ t: "c", x, y, vx: -dir * (0.7 + Math.random() * 0.8) * k, vy: -(1.6 + Math.random() * 0.9) * k, g: 0.16 * k, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 0.9, floor, life: 70, max: 70, s: k, bounced: 0 });
  };
  Fx.prototype.smoke = function (x, y, dir, n, size, scale) {
    const k = scale || 1;
    for (let i = 0; i < (n || 1); i++) {
      this.add({ t: "s", x: x + (Math.random() - 0.5) * 2 * k, y: y + (Math.random() - 0.5) * 2 * k, vx: dir * (0.15 + Math.random() * 0.5) * k, vy: -(0.12 + Math.random() * 0.25) * k, r: (size || 2) * k * (0.7 + Math.random() * 0.6), gr: 0.05 * k * (size || 2), life: 50 + Math.random() * 30, max: 80, a: 0.32 + Math.random() * 0.18 });
    }
  };
  Fx.prototype.ember = function (x, y, dir, n, scale) {
    const k = scale || 1;
    for (let i = 0; i < (n || 1); i++) {
      this.add({ t: "e", x, y, vx: dir * (0.6 + Math.random() * 1.6) * k, vy: (Math.random() - 0.8) * 0.9 * k, life: 14 + Math.random() * 12, max: 26, s: k });
    }
  };
  Fx.prototype.add = function (o) {
    if (this.p.length >= this.cap) this.p.shift();
    this.p.push(o);
  };
  Fx.prototype.tick = function () {
    const p = this.p;
    for (let i = p.length - 1; i >= 0; i--) {
      const o = p[i];
      o.life--;
      if (o.t === "c") {
        o.vy += o.g; o.x += o.vx; o.y += o.vy; o.rot += o.vr;
        if (o.floor != null && o.y > o.floor) {
          o.y = o.floor;
          if (o.bounced < 2) { o.vy *= -0.38; o.vx *= 0.55; o.vr *= 0.6; o.bounced++; } else { o.vy = 0; o.vx *= 0.8; o.vr = 0; }
        }
      } else if (o.t === "s") {
        o.x += o.vx; o.y += o.vy; o.vx *= 0.97; o.r += o.gr;
      } else {
        o.x += o.vx; o.y += o.vy; o.vy -= 0.04;
      }
      if (o.life <= 0) p.splice(i, 1);
    }
  };
  Fx.prototype.draw = function (ctx, ox, oy) {
    const dx = -(ox || 0), dy = -(oy || 0);
    for (const o of this.p) {
      const a = Math.min(1, o.life / 18);
      if (o.t === "c") {
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(o.x + dx, o.y + dy);
        ctx.rotate(o.rot);
        ctx.fillStyle = "#e3bd4a";
        ctx.fillRect(-1.0 * o.s, -0.45 * o.s, 2.0 * o.s, 0.9 * o.s);
        ctx.fillStyle = "#fff0a8";
        ctx.fillRect(-1.0 * o.s, -0.45 * o.s, 2.0 * o.s, 0.3 * o.s);
        ctx.restore();
      } else if (o.t === "s") {
        const k = o.life / o.max;
        ctx.save();
        ctx.globalAlpha = o.a * k;
        const g = ctx.createRadialGradient(o.x + dx, o.y + dy, 0, o.x + dx, o.y + dy, o.r);
        g.addColorStop(0, "rgba(225,220,210,0.9)");
        g.addColorStop(1, "rgba(150,145,140,0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(o.x + dx, o.y + dy, o.r, 0, TAU); ctx.fill();
        ctx.restore();
      } else {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = a;
        ctx.fillStyle = o.life > 12 ? "#ffe9a0" : "#ff7a2a";
        ctx.fillRect(o.x + dx - 0.5 * o.s, o.y + dy - 0.5 * o.s, 1 * o.s, 1 * o.s);
        ctx.restore();
      }
    }
  };

  // ---------- shop showcase ----------
  // One per weapon card. Idle: slow float + tilt + a light sheen sweeping the metal. Every few seconds
  // (and on hover / tap) it test-fires: recoil, flash, casing, smoke. Credits cards draw coin piles.
  const reduceMotion = () => { try { return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } };
  function Showcase(canvas, id, opts) {
    this.c = canvas;
    this.id = id;
    this.o = opts || {};
    this.fx = new Fx(40);
    this.t = (this.o.phase || 0) * 60;
    this.fireT = 0;
    this.nextFire = 120 + (this.o.phase || 0) * 45;
    this.burst = 0;
    this.hover = false;
    this.seed = 1;
    this.w = 0; this.h = 0; this.dpr = 1;
  }
  Showcase.prototype.size = function () {
    const r = this.c.getBoundingClientRect();
    const cw = Math.max(40, Math.round(this.c.clientWidth || r.width || 160));
    const ch = Math.max(30, Math.round(this.c.clientHeight || r.height || 90));
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    if (cw !== this.w || ch !== this.h || dpr !== this.dpr) {
      this.w = cw; this.h = ch; this.dpr = dpr;
      this.c.width = Math.round(cw * dpr);
      this.c.height = Math.round(ch * dpr);
    }
  };
  Showcase.prototype.trigger = function () {
    if (this.id === "coins") { this.fireT = 40; return; }
    if (BLADE_SPECS[this.id]) { if (!this.o.locked) this.fireT = 28; return; }
    const auto = this.id === "ak47" || this.id === "flamer";
    this.burst = auto ? (this.id === "flamer" ? 26 : 5) : 1;
    this.nextFire = 0;
  };
  Showcase.prototype.frame = function (dtFrames) {
    this.size();
    const still = reduceMotion() || this.o.still;
    const steps = Math.max(1, Math.min(3, Math.round(dtFrames || 1)));
    for (let i = 0; i < steps; i++) this.step(still);
    this.render(still);
  };
  Showcase.prototype.layout = function () {
    if (this.id === "coins") return { s: Math.min(this.w, this.h) / 30, cx: this.w / 2, cy: this.h / 2 };
    const sp = specOf(this.id);
    const b = sp.box;
    const tilt = sp.tilt || 0;
    const bw = (b[2] - b[0]), bh = (b[3] - b[1]);
    const ca = Math.abs(Math.cos(tilt)), sa = Math.abs(Math.sin(tilt));
    const rw = bw * ca + bh * sa, rh = bw * sa + bh * ca;
    const s = Math.min(this.w * 0.86 / rw, this.h * (this.id === "bow" ? 0.9 : 0.8) / rh);
    return { s, cx: this.w / 2 - ((b[0] + b[2]) / 2) * s * Math.cos(tilt) + ((b[1] + b[3]) / 2) * s * Math.sin(tilt), cy: this.h / 2 - ((b[1] + b[3]) / 2) * s * Math.cos(tilt) - ((b[0] + b[2]) / 2) * s * Math.sin(tilt), tilt };
  };
  Showcase.prototype.step = function (still) {
    this.t++;
    if (this.id === "coins") { if (this.fireT > 0) this.fireT--; return; }
    if (this.fireT > 0) this.fireT--;
    if (BLADE_SPECS[this.id]) {
      if (!still && !this.o.locked) {
        if (this.nextFire > 0) this.nextFire--;
        else { this.nextFire = 240 + Math.random() * 120; this.fireT = 28; }
      }
      this.fx.tick();
      return;
    }
    if (!still) {
      if (this.nextFire > 0) this.nextFire--;
      else if (this.burst <= 0) { this.nextFire = 210 + Math.random() * 120; this.trigger(); }
    }
    const sp = specOf(this.id);
    const auto = this.id === "ak47" || this.id === "flamer";
    if (this.burst > 0 && this.fireT <= (auto ? (this.id === "flamer" ? 0 : 3) : 0)) {
      this.burst--;
      this.fireT = this.id === "musket" ? 26 : this.id === "bow" ? 30 : auto ? (this.id === "flamer" ? 2 : 6) : 12;
      this.seed = (this.seed * 48271 + 11) % 2147483647;
      const L = this.layout();
      const m = this.world(sp.muzzle, L);
      if (sp.eject) { const e = this.world(sp.eject, L); this.fx.casing(e[0], e[1], 1, this.h * 0.92, L.s * 0.9); }
      if (this.id === "musket") { this.fx.smoke(m[0], m[1], 1, 7, 3.2, L.s); const pn = this.world(sp.pan, L); this.fx.smoke(pn[0], pn[1], 0.2, 3, 1.6, L.s); }
      else if (this.id === "flamer") { this.fx.ember(m[0], m[1], 1, 2, L.s * 0.9); if (this.burst % 4 === 0) this.fx.smoke(m[0] + L.s * 6, m[1], 1, 1, 2.6, L.s); }
      else if (this.id !== "bow") this.fx.smoke(m[0], m[1], 1, 2, 1.6, L.s);
    }
    this.fx.tick();
  };
  Showcase.prototype.world = function (pt, L) {
    const sp = specOf(this.id);
    const k = this.kickNow();
    const a = (L.tilt || 0) + this.bobA() - k * (sp.climb || 0);
    const x = pt[0] - k * (sp.kick || 0), y = pt[1];
    const by = this.bobY();
    return [L.cx + (x * Math.cos(a) - y * Math.sin(a)) * L.s, L.cy + by * L.s + (x * Math.sin(a) + y * Math.cos(a)) * L.s];
  };
  Showcase.prototype.kickNow = function () {
    if (BLADE_SPECS[this.id]) return 0;
    const total = this.id === "musket" ? 26 : this.id === "bow" ? 30 : 12;
    if (this.id === "flamer" || this.id === "bow") return 0;
    const f = this.fireT / total;
    return f > 0.6 ? 1 : f / 0.6 * f / 0.6;
  };
  Showcase.prototype.bobY = function () { return (reduceMotion() || this.o.still) ? 0 : Math.sin(this.t * 0.035) * 0.9; };
  Showcase.prototype.bobA = function () { return (reduceMotion() || this.o.still) ? 0 : Math.sin(this.t * 0.022 + 1) * 0.035 + (this.hover ? -0.05 : 0); };
  Showcase.prototype.render = function (still) {
    const ctx = this.c.getContext("2d");
    const W = this.w, H = this.h;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // spotlight backdrop
    const bg = ctx.createRadialGradient(W / 2, H * 0.55, 2, W / 2, H * 0.55, Math.max(W, H) * 0.7);
    bg.addColorStop(0, this.o.locked ? "rgba(80,80,90,0.25)" : "rgba(230,195,92,0.20)");
    bg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    // floor shadow
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath(); ctx.ellipse(W / 2, H * 0.9, W * 0.34, H * 0.05, 0, 0, TAU); ctx.fill();
    if (this.id === "coins") { drawCoins(ctx, W, H, this.o.tier || 1, this.t, this.fireT, still); return; }
    const sp = specOf(this.id);
    const L = this.layout();
    const k = this.kickNow();
    const st = { t: this.t, low: false };
    if (this.id === "pistol" || this.id === "ak47") st.slide = this.fireT > 0 ? Math.min(1, this.fireT / (this.id === "ak47" ? 6 : 12) * 1.6) : 0;
    if (this.id === "musket") st.cock = this.fireT > 0 ? 1 : 0;
    if (this.id === "bow") {
      // draw back slowly, loose, string twangs, re-nock
      const cyc = this.fireT;
      if (cyc > 0) { st.pull = 0; st.arrow = false; st.twang = cyc / 30 * 1.4; }
      else if (still) { st.pull = 0.55; st.arrow = true; }
      else { const ph = Math.min(1, Math.max(0, (180 - this.nextFire) / 90)); st.pull = this.nextFire < 180 ? ph * 0.9 : 0.15; st.arrow = true; }
    }
    // the gun is drawn on its own layer so the sheen can be clipped to the metal (source-atop)
    if (!this.layer) this.layer = document.createElement("canvas");
    const lay = this.layer;
    if (lay.width !== this.c.width || lay.height !== this.c.height) { lay.width = this.c.width; lay.height = this.c.height; }
    const lx = lay.getContext("2d");
    lx.setTransform(1, 0, 0, 1, 0, 0);
    lx.clearRect(0, 0, lay.width, lay.height);
    lx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const place = (c) => {
      c.translate(L.cx, L.cy + this.bobY() * L.s);
      c.rotate((L.tilt || 0) + this.bobA() - k * (sp.climb || 0));
      c.translate(-k * (sp.kick || 0), 0);
      c.scale(L.s, L.s);
    };
    lx.save();
    place(lx);
    draw(lx, this.id, st);
    if (!still && !this.o.locked) {
      const ph = (this.t % 240) / 240;
      if (ph < 0.4) {
        const b = sp.box;
        const span = b[2] - b[0] + 24;
        const x = b[0] - 12 + span * (ph / 0.4);
        lx.globalCompositeOperation = "source-atop";
        const g = lx.createLinearGradient(x - 2.5, 0, x + 2.5, 0);
        g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,244,210,0.5)"); g.addColorStop(1, "rgba(255,255,255,0)");
        lx.fillStyle = g;
        lx.fillRect(b[0] - 2, b[1] - 2, b[2] - b[0] + 4, b[3] - b[1] + 4);
        lx.globalCompositeOperation = "source-over";
      }
    }
    lx.restore();
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.o.locked) ctx.filter = "brightness(0.15)";
    ctx.drawImage(lay, 0, 0);
    ctx.filter = "none";
    ctx.restore();
    ctx.save();
    place(ctx);
    // muzzle flash / flame
    if (sp.blade) {
      if (this.fireT > 0) slash(ctx, sp, this.fireT / 28);
    } else if (this.fireT > 0 && this.id !== "bow") {
      const m = sp.muzzle;
      if (this.id === "flamer") {
        drawFlameJet(ctx, m[0], m[1], this.t, Math.min(1, this.burst > 0 || this.fireT > 0 ? 1 : 0));
      } else {
        const total = this.id === "musket" ? 26 : this.id === "ak47" ? 6 : 12;
        const fk = Math.max(0, (this.fireT - total * 0.55) / (total * 0.45));
        flash(ctx, m[0] + 0.6, m[1], this.id === "musket" ? 3.4 : 2.4, fk, this.seed, this.id);
        if (this.id === "musket" && fk > 0) flash(ctx, sp.pan[0], sp.pan[1] - 0.6, 1.4, fk, this.seed + 3, "pan");
      }
    }
    ctx.restore();
    this.fx.draw(ctx, 0, 0);
  };
  function drawFlameJet(ctx, x, y, t, k) {
    if (k <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 9; i++) {
      const f = i / 8;
      const px = x + 1 + f * 22;
      const py = y + Math.sin(t * 0.6 + i) * f * 1.6 - f * f * 3;
      const r = 1 + f * 4.2;
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, f < 0.25 ? "rgba(255,250,215,0.9)" : "rgba(255,200,90,0.75)");
      g.addColorStop(0.6, f < 0.5 ? "rgba(255,140,40,0.55)" : "rgba(210,70,30,0.45)");
      g.addColorStop(1, "rgba(120,30,10,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  function drawCoin(ctx, x, y, r, tilt) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, tilt);
    ctx.beginPath(); ctx.arc(0, 0.35 * r / tilt * 0.3, r, 0, TAU); ctx.fillStyle = "#6b4c10"; ctx.fill();
    const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
    g.addColorStop(0, "#fff6c4"); g.addColorStop(0.45, "#f0c94a"); g.addColorStop(1, "#a37a1e");
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = r * 0.12; ctx.strokeStyle = "#7a5a14"; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, r * 0.68, 0, TAU); ctx.lineWidth = r * 0.08; ctx.strokeStyle = "rgba(122,90,20,0.8)"; ctx.stroke();
    ctx.fillStyle = "#8a6416";
    ctx.font = "italic 700 " + (r * 1.0).toFixed(2) + "px Georgia, serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("R", 0, r * 0.05);
    ctx.restore();
  }
  function drawCoins(ctx, W, H, tier, t, pop, still) {
    const s = Math.min(W / 46, H / 28);
    const cx = W / 2, base = H * 0.86;
    const stacks = [[1, 3], [2, 4, 3], [3, 6, 5, 2], [5, 8, 7, 6, 4]][Math.max(0, Math.min(3, tier - 1))];
    const n = stacks.length;
    const r = 4.4 * s;
    const coinH = 1.3 * s;
    const gap = r * 1.7;
    const lift = pop > 0 ? Math.sin((40 - pop) / 40 * Math.PI) * 2 * s : 0;
    for (let i = 0; i < n; i++) {
      const x = cx + (i - (n - 1) / 2) * gap;
      const h = stacks[i];
      for (let j = 0; j < h; j++) {
        const y = base - j * coinH - (j === h - 1 ? lift : 0);
        drawCoin(ctx, x, y, r, 0.42);
      }
    }
    if (tier >= 4) {
      // a gem-studded medal on top of the hoard
      const x = cx, y = base - 9 * coinH - lift;
      drawCoin(ctx, x, y - r * 0.4, r * 1.25, 1);
      ctx.save(); ctx.translate(x, y - r * 0.4); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = "#b01028"; ctx.fillRect(-r * 0.32, -r * 0.32, r * 0.64, r * 0.64);
      ctx.fillStyle = "rgba(255,255,255,0.6)"; ctx.fillRect(-r * 0.28, -r * 0.28, r * 0.22, r * 0.22);
      ctx.restore();
    }
    if (!still) {
      // twinkles
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 2 + tier; i++) {
        const ph = ((t * 0.02) + i * 0.37) % 1;
        const a = Math.sin(ph * Math.PI);
        const x = cx + Math.sin(i * 12.9898) * gap * n * 0.5;
        const y = base - (2 + (i * 3) % (4 + tier * 2)) * coinH;
        const L = (0.8 + a * 1.8) * s;
        if (a < 0.05) continue;
        ctx.fillStyle = "rgba(255,250,225," + (0.9 * a) + ")";
        ctx.beginPath();
        ctx.moveTo(x, y - L); ctx.quadraticCurveTo(x, y, x + L, y); ctx.quadraticCurveTo(x, y, x, y + L); ctx.quadraticCurveTo(x, y, x - L, y); ctx.quadraticCurveTo(x, y, x, y - L);
        ctx.fill();
        ctx.fillStyle = "rgba(255,226,122," + (0.35 * a) + ")";
        ctx.beginPath(); ctx.arc(x, y, L * 0.45, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
  }

  // Drives every visible showcase from one rAF loop while the shop is open (about 30 fps on low-end).
  const live = new Set();
  let raf = 0;
  let last = 0;
  function loop(ts) {
    raf = 0;
    if (!live.size) return;
    const dt = last ? Math.min(100, ts - last) : 16.7;
    if (dt < 30 && document.documentElement.classList.contains("perf-low")) { raf = requestAnimationFrame(loop); return; }
    last = ts;
    for (const sc of live) {
      if (!sc.c.isConnected) { live.delete(sc); continue; }
      sc.frame(dt / 16.7);
    }
    if (live.size) raf = requestAnimationFrame(loop);
  }
  function mount(canvas, id, opts) {
    const sc = new Showcase(canvas, id, opts);
    canvas.__show = sc;
    live.add(sc);
    sc.frame(1);
    if (!raf && !(opts && opts.still)) { last = 0; raf = requestAnimationFrame(loop); }
    return sc;
  }
  function unmountAll() {
    live.clear();
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  R.GunArt = { SPECS, BLADE_SPECS, specOf, slash, draw, flash, drawFlameJet, Fx, Showcase, mount, unmountAll, liveCount: () => live.size, bowGeom, infiniteSprite: () => IB.ok };
})();
