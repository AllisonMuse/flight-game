// Keyboard + mouse input. Arrows fly the plane, Shift/Ctrl work the throttle,
// F flaps, G gear, C camera, Space boost, P pause, M mute. The mouse steers
// gently while the left button is held (a virtual stick), and menus are
// clickable. Every key the game uses is listed on the controls bar.

export class Input {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set(); // keys pressed since last poll (edge-triggered)
    this.mouseDown = false;
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.onAnyKey = null;
    this._onKeyDown = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (!e.repeat) {
        this.pressed.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
        if (this.onAnyKey) this.onAnyKey();
      }
      this.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    };
    this._onKeyUp = (e) => {
      this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    };
    this._onMouseDown = (e) => {
      this.mouseDown = true;
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    };
    this._onMouseUp = () => {
      this.mouseDown = false;
    };
    this._onMouseMove = (e) => {
      if (this.mouseDown) {
        this.mouseDX += e.clientX - this.mouseX;
        this.mouseDY += e.clientY - this.mouseY;
      }
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('mousemove', this._onMouseMove);
  }

  down(...names) {
    return names.some((n) => this.keys.has(n));
  }

  // True once, the frame after the key went down.
  hit(...names) {
    return names.some((n) => this.pressed.has(n));
  }

  // Flight controls for this frame, -1..1.
  flightControls() {
    let pitch = 0;
    let roll = 0;
    if (this.down('ArrowUp')) pitch += 1;
    if (this.down('ArrowDown')) pitch -= 1;
    if (this.down('ArrowLeft')) roll -= 1;
    if (this.down('ArrowRight')) roll += 1;
    // Virtual stick: drag with the mouse held.
    if (this.mouseDown) {
      roll += Math.max(-1, Math.min(1, this.mouseDX / 120));
      pitch -= Math.max(-1, Math.min(1, this.mouseDY / 120));
    }
    let throttle = 0;
    if (this.down('Shift')) throttle += 1;
    if (this.down('Control')) throttle -= 1;
    return {
      pitch: Math.max(-1, Math.min(1, pitch)),
      roll: Math.max(-1, Math.min(1, roll)),
      throttle,
      boost: this.down(' '),
      flaps: false, // toggled by main.js on 'f'
      gear: true,   // toggled by main.js on 'g'
    };
  }

  endFrame() {
    this.pressed.clear();
    this.mouseDX = 0;
    this.mouseDY = 0;
  }
}
