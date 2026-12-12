// Keyboard, mouse (pointer lock) and touch, folded into actions.
const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyC: 'crouch', ControlLeft: 'crouch',
  KeyE: 'act', KeyF: 'act', KeyJ: 'bash', KeyK: 'strike', Space: 'dodge', KeyL: 'roar',
  Tab: 'journal', Escape: 'pause', KeyP: 'pause',
};

export class Input {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ui = ui;
    this.down = new Set();
    this.edges = new Set();
    this.look = { x: 0, y: 0 };
    this.stick = { x: 0, y: 0 };
    this.enabled = true;
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.locked = false;
    this.sensitivity = 0.0024;
    this.stamps = {};

    addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      const a = KEYMAP[e.code];
      if (!a) return;
      if (a === 'journal' || a === 'dodge' || a === 'crouch') e.preventDefault();
      if (!this.down.has(a)) { this.edges.add(a); this.stamps[a] = performance.now(); }
      this.down.add(a);
    });
    addEventListener('keyup', (e) => { const a = KEYMAP[e.code]; if (a) this.down.delete(a); });
    addEventListener('blur', () => this.down.clear());

    canvas.addEventListener('mousedown', (e) => {
      if (this.touch) return;
      if (!this.locked && this.wantLock) { canvas.requestPointerLock?.(); }
      if (e.button === 0) { this.edges.add('bash'); this.edges.add('click'); this.stamps.click = performance.now(); }
      if (e.button === 2) this.edges.add('strike');
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; });
    addEventListener('mousemove', (e) => {
      if (this.locked) { this.look.x += e.movementX; this.look.y += e.movementY; }
      else if (e.buttons & 1 && !this.touch && e.target === canvas) { this.look.x += e.movementX; this.look.y += e.movementY; }
    });

    // touch: left stick, drag anywhere else to look, buttons
    this.bindTouch();
  }

  bindTouch() {
    const root = this.ui.touch;
    const stick = root.querySelector('.t-stick'), knob = stick.querySelector('i');
    let sid = null, cx = 0, cy = 0;
    stick.addEventListener('pointerdown', (e) => { sid = e.pointerId; const r = stick.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; stick.setPointerCapture(sid); this.touch = true; });
    stick.addEventListener('pointermove', (e) => {
      if (e.pointerId !== sid) return;
      let dx = (e.clientX - cx) / 50, dy = (e.clientY - cy) / 50;
      const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      this.stick.x = dx; this.stick.y = dy;
      knob.style.transform = `translate(${dx * 40}px, ${dy * 40}px)`;
    });
    const end = (e) => { if (e.pointerId !== sid) return; sid = null; this.stick.x = this.stick.y = 0; knob.style.transform = ''; };
    stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
    root.querySelectorAll('[data-k]').forEach((b) => {
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); const k = b.dataset.k; this.edges.add(k); this.stamps[k] = performance.now(); this.down.add(k); if (k === 'crouch') this.down.delete('crouch'); });
      b.addEventListener('pointerup', () => this.down.delete(b.dataset.k));
    });
    let lid = null, lx = 0, ly = 0;
    this.canvas.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') return; this.touch = true; lid = e.pointerId; lx = e.clientX; ly = e.clientY; this.edges.add('click'); this.stamps.click = performance.now(); });
    this.canvas.addEventListener('pointermove', (e) => { if (e.pointerId !== lid) return; this.look.x += (e.clientX - lx) * 1.6; this.look.y += (e.clientY - ly) * 1.6; lx = e.clientX; ly = e.clientY; });
    this.canvas.addEventListener('pointerup', (e) => { if (e.pointerId === lid) lid = null; });
  }

  // movement intent in screen space: x right, y forward
  axis() {
    let x = (this.down.has('right') ? 1 : 0) - (this.down.has('left') ? 1 : 0) + this.stick.x;
    let y = (this.down.has('up') ? 1 : 0) - (this.down.has('down') ? 1 : 0) - this.stick.y;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y, mag: Math.min(1, l) };
  }
  // was any of these actions pressed after time t (performance.now())?
  since(t, ...acts) { return acts.some((a) => (this.stamps[a] ?? -1) > t); }
  held(a) { return this.enabled && this.down.has(a); }
  pressed(a) { return this.enabled && this.edges.has(a); }
  consumeLook() { const l = { x: this.look.x, y: this.look.y }; this.look.x = this.look.y = 0; return l; }
  endFrame() { this.edges.clear(); }
  releaseLock() { if (document.pointerLockElement) document.exitPointerLock?.(); }
}
