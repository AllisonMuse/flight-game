// Keyboard + mouse input. Keys are tracked as a set; the game reads a per-frame
// control vector from it. Mouse position and clicks drive the menus.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouseX = 0; this.mouseY = 0;
    this.clicked = null; // {x, y} consumed by the game each frame
    this._down = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      this.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    };
    this._up = (e) => this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    this._move = (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouseY = (e.clientY - r.top) * (canvas.height / r.height);
    };
    this._click = (e) => { this._move(e); this.clicked = { x: this.mouseX, y: this.mouseY }; };
    window.addEventListener('keydown', this._down);
    window.addEventListener('keyup', this._up);
    canvas.addEventListener('mousemove', this._move);
    canvas.addEventListener('click', this._click);
  }

  down(...names) { return names.some((n) => this.keys.has(n)); }

  // Flight control vector for this frame: pitch + = pull up, roll + = bank right.
  flight() {
    const pitch = (this.down('ArrowUp', 'w') ? 1 : 0) - (this.down('ArrowDown', 's') ? 1 : 0);
    const roll = (this.down('ArrowRight', 'd') ? 1 : 0) - (this.down('ArrowLeft', 'a') ? 1 : 0);
    const throttleDelta = (this.down('Shift') ? 1 : 0) - (this.down('Control') ? 1 : 0)
      + (this.down('=') ? 1 : 0) - (this.down('-') ? 1 : 0);
    return { pitch, roll, throttleDelta };
  }

  pressed(name) {
    if (!this.keys.has(name)) return false;
    this.keys.delete(name);
    return true;
  }

  takeClick() {
    const c = this.clicked;
    this.clicked = null;
    return c;
  }

  isTouching(x, y, w, h) {
    return this.mouseX >= x && this.mouseX <= x + w && this.mouseY >= y && this.mouseY <= y + h;
  }
}
