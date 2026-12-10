// Keyboard, mouse and touch: a floating joystick on the left, drag to look,
// pinch or wheel to zoom, taps and paint strokes routed to the game.
export class Input {
  constructor(canvas, joyEl) {
    this.canvas = canvas; this.joyEl = joyEl; this.knob = joyEl.querySelector('.knob');
    this.keys = new Set();
    this.move = { x: 0, y: 0 };
    this.joy = { x: 0, y: 0, id: null, cx: 0, cy: 0 };
    this.look = { dx: 0, dy: 0 }; this.zoom = 0;
    this.pointers = new Map();
    this.allowMove = false;
    this.handlers = {};
    this.pinch = null;
    canvas.addEventListener('pointerdown', e => this.down(e));
    window.addEventListener('pointermove', e => this.moveEv(e));
    window.addEventListener('pointerup', e => this.up(e));
    window.addEventListener('pointercancel', e => this.up(e, true));
    canvas.addEventListener('wheel', e => { e.preventDefault(); this.zoom += Math.sign(e.deltaY) * 0.6; }, { passive: false });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('keydown', e => {
      if (e.target && (e.target.tagName === 'INPUT')) return;
      const k = e.key.toLowerCase();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
      if (!this.keys.has(k)) this.emit('key', k, e);
      this.keys.add(k);
    });
    window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => { this.keys.clear(); this.releaseJoy(); });
  }

  on(name, fn) { this.handlers[name] = fn; }
  emit(name, ...a) { const f = this.handlers[name]; return f ? f(...a) : undefined; }

  down(e) {
    this.canvas.setPointerCapture?.(e.pointerId);
    const touch = e.pointerType !== 'mouse';
    const w = window.innerWidth;
    if (touch && this.allowMove && this.joy.id === null && e.clientX < w * 0.42 && e.clientY > window.innerHeight * 0.35) {
      this.joy.id = e.pointerId; this.joy.cx = e.clientX; this.joy.cy = e.clientY; this.joy.t = performance.now(); this.joy.far = 0;
      this.joyEl.style.left = e.clientX + 'px'; this.joyEl.style.top = e.clientY + 'px';
      this.joyEl.classList.add('on'); this.knob.style.transform = 'translate(-50%,-50%)';
      return;
    }
    const p = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), role: null, button: e.button, moved: false };
    this.pointers.set(e.pointerId, p);
    const gesture = [...this.pointers.values()];
    if (gesture.length === 2) {
      // start pinch; cancel any stroke
      for (const g of gesture) { if (g.role === 'paint') this.emit('strokeEnd'); g.role = 'pinch'; }
      this.pinch = Math.hypot(gesture[0].x - gesture[1].x, gesture[0].y - gesture[1].y);
      return;
    }
    if (e.button === 2) { p.role = 'orbit'; return; }
    const r = this.emit('press', e.clientX, e.clientY, e);
    if (r === 'paint') p.role = 'paint';
  }

  moveEv(e) {
    if (e.pointerId === this.joy.id) {
      let dx = e.clientX - this.joy.cx, dy = e.clientY - this.joy.cy; const R = 56; const d = Math.hypot(dx, dy);
      this.joy.far = Math.max(this.joy.far, d);
      if (d > R) { dx = dx / d * R; dy = dy / d * R; }
      this.joy.x = dx / R; this.joy.y = dy / R;
      this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      return;
    }
    const p = this.pointers.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (p.role === 'pinch') {
      const g = [...this.pointers.values()];
      if (g.length === 2) {
        const d = Math.hypot(g[0].x - g[1].x, g[0].y - g[1].y);
        if (this.pinch) this.zoom -= (d - this.pinch) * 0.02;
        this.pinch = d;
      }
      return;
    }
    if (!p.moved && Math.hypot(p.x - p.sx, p.y - p.sy) > 7) p.moved = true;
    if (p.role === 'paint') { this.emit('stroke', e.clientX, e.clientY); return; }
    if (p.moved) { p.role = 'orbit'; this.look.dx += dx; this.look.dy += dy; }
  }

  up(e, cancel = false) {
    if (e.pointerId === this.joy.id) {
      // a quick tap inside the stick area still counts as a tap
      const quick = !cancel && this.joy.far < 8 && performance.now() - this.joy.t < 300;
      this.releaseJoy();
      if (quick) this.emit('tap', this.joy.cx, this.joy.cy, e);
      return;
    }
    const p = this.pointers.get(e.pointerId); if (!p) return;
    this.pointers.delete(e.pointerId);
    if (p.role === 'paint') this.emit('strokeEnd');
    else if (!cancel && !p.moved && p.role !== 'pinch' && performance.now() - p.t < 450) this.emit('tap', p.x, p.y, e);
    if (this.pointers.size < 2) this.pinch = null;
  }

  releaseJoy() {
    this.joy.id = null; this.joy.x = 0; this.joy.y = 0;
    this.joyEl.classList.remove('on');
  }

  cancelAll() {
    for (const p of this.pointers.values()) if (p.role === 'paint') this.emit('strokeEnd');
    this.pointers.clear(); this.releaseJoy();
  }

  update() {
    let x = 0, y = 0; const k = this.keys;
    if (k.has('w') || k.has('arrowup')) y -= 1;
    if (k.has('s') || k.has('arrowdown')) y += 1;
    if (k.has('a') || k.has('arrowleft')) x -= 1;
    if (k.has('d') || k.has('arrowright')) x += 1;
    x += this.joy.x; y += this.joy.y;
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    this.move.x = this.allowMove ? x : 0; this.move.y = this.allowMove ? y : 0;
  }

  consumeLook() { const l = { ...this.look }; this.look.dx = 0; this.look.dy = 0; const z = this.zoom; this.zoom = 0; return { ...l, zoom: z }; }
}
