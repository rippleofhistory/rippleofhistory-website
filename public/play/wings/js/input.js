/**
 * Keyboard + pointer. Mouse flight aims at the cursor. Touch flight is a
 * relative drag: player.js adds touchDx/touchDy and does not snap to the finger.
 * Edges are sampled once per frame so a held key does not repeat a bomb.
 */
(function (WOW) {
  function Input(canvas) {
    this.canvas = canvas;
    this.keys = Object.create(null);
    this.prev = Object.create(null);
    this.pointer = { x: WOW.W / 2, y: WOW.H - 120, held: false, inside: false, edge: false, touch: false, id: null };
    this.touchDx = 0;
    this.touchDy = 0;
    this.touchLift = 0;
    this.touchLiftPending = false;
    this.touchOrigin = null;
    this.touchLast = { x: 0, y: 0 };
    this.hasLast = false;
    /* One-frame presses from the on-screen HUD buttons (bomb, escort, pause...). */
    this.virtual = Object.create(null);
    /* Set by the game: (x, y) -> button id or null. A HUD tap never steers or fires. */
    this.hudHit = null;
    this.lastTouch = false;
    const self = this;

    window.addEventListener('keydown', function (e) {
      if (e.repeat) return;
      self.keys[e.code] = true;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) {
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', function (e) {
      self.keys[e.code] = false;
    });
    window.addEventListener('blur', function () {
      self.keys = Object.create(null);
      self.releasePointer();
    });
    /* Android / iOS gesture interrupt: a cancelled pointer must not stay held. */
    window.addEventListener('pointercancel', function () { self.releasePointer(); });

    canvas.addEventListener('pointerdown', function (e) {
      if (self.pointer.held && self.pointer.touch && e.pointerId !== self.pointer.id) return;
      canvas.focus();
      const touch = e.pointerType === 'touch';
      if (touch) e.preventDefault();
      self.lastTouch = touch;
      if (self.hudHit) {
        self.place(e);
        const button = self.hudHit(self.pointer.x, self.pointer.y, touch);
        if (button) {
          self.virtual[button] = true;
          return;
        }
      }
      self.pointer.held = true;
      self.pointer.edge = true;
      self.pointer.touch = touch;
      self.pointer.id = e.pointerId;
      self.touchDx = 0;
      self.touchDy = 0;
      self.touchLift = 0;
      self.touchLiftPending = touch;
      self.place(e);
      self.touchOrigin = { x: self.pointer.x, y: self.pointer.y };
      self.touchLast.x = self.pointer.x;
      self.touchLast.y = self.pointer.y;
      self.hasLast = true;
      if (touch) {
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ }
      }
    }, { passive: false });
    canvas.addEventListener('pointermove', function (e) {
      if (self.pointer.touch) {
        if (!self.pointer.held || e.pointerId !== self.pointer.id) return;
        e.preventDefault();
        self.place(e);
        if (self.hasLast) {
          self.touchDx += self.pointer.x - self.touchLast.x;
          self.touchDy += self.pointer.y - self.touchLast.y;
        }
        self.touchLast.x = self.pointer.x;
        self.touchLast.y = self.pointer.y;
        self.hasLast = true;
        return;
      }
      if (e.pointerType === 'touch') return;
      self.place(e);
    }, { passive: false });
    const up = function (e) {
      if (self.pointer.id != null && e.pointerId != null && e.pointerId !== self.pointer.id) return;
      self.pointer.held = false;
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', function () { self.pointer.inside = false; });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  Input.prototype.releasePointer = function () {
    this.pointer.held = false;
    this.pointer.touch = false;
    this.pointer.id = null;
    this.touchDx = 0;
    this.touchDy = 0;
    this.touchLift = 0;
    this.touchLiftPending = false;
    this.touchOrigin = null;
    this.hasLast = false;
  };

  /* Playfield units per CSS pixel. A 70px thumb gap stays 70px on screen. */
  Input.prototype.playfieldPerCss = function () {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: r.width > 0 ? WOW.W / r.width : 1,
      y: r.height > 0 ? WOW.H / r.height : 1,
    };
  };

  Input.prototype.place = function (e) {
    const r = this.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - r.left) / r.width) * WOW.W;
    this.pointer.y = ((e.clientY - r.top) / r.height) * WOW.H;
    this.pointer.inside = true;
  };

  Input.prototype.down = function (code) {
    return !!this.keys[code];
  };

  Input.prototype.pressed = function (code) {
    return !!this.keys[code] && !this.prev[code];
  };

  /* A HUD button tapped this frame. */
  Input.prototype.tapped = function (id) {
    return !!this.virtual[id];
  };

  Input.prototype.shootHeld = function () {
    return this.down('Space') || this.down('KeyZ') || this.down('KeyJ') || this.pointer.held;
  };

  Input.prototype.moveAxes = function () {
    let x = 0;
    let y = 0;
    if (this.down('ArrowLeft') || this.down('KeyA')) x -= 1;
    if (this.down('ArrowRight') || this.down('KeyD')) x += 1;
    if (this.down('ArrowUp') || this.down('KeyW')) y -= 1;
    if (this.down('ArrowDown') || this.down('KeyS')) y += 1;
    return { x: x, y: y };
  };

  Input.prototype.focusHeld = function () {
    return this.down('ShiftLeft') || this.down('ShiftRight');
  };

  Input.prototype.bombPressed = function () {
    return this.pressed('KeyX') || this.pressed('KeyC') || this.tapped('bomb');
  };

  Input.prototype.endFrame = function () {
    /* Reuse the previous-frame map instead of allocating one per frame. */
    const prev = this.prev;
    for (const k in prev) prev[k] = false;
    for (const k in this.keys) prev[k] = this.keys[k];
    for (const k in this.virtual) this.virtual[k] = false;
    this.pointer.edge = false;
    this.touchDx = 0;
    this.touchDy = 0;
    if (!this.pointer.held) {
      this.pointer.touch = false;
      this.pointer.id = null;
      this.touchLift = 0;
      this.touchLiftPending = false;
      this.touchOrigin = null;
      this.hasLast = false;
    }
  };

  WOW.Input = Input;
})(window.WOW = window.WOW || {});
