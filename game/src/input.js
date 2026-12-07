// Keyboard + mouse + touch. Tombol sekali tekan dikoleksi sebagai bit flag agar tidak hilang
// di antara frame; arah gerak dibaca sebagai state tiap langkah simulasi.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_PASS = 4;
export const ACTION_SHOOT = 8;
export const ACTION_THROUGH = 16;
export const ACTION_CHIP = 32;
export const ACTION_TACKLE = 64;
export const ACTION_SPRINT = 128;
export const ACTION_TACTIC_DEF = 256;
export const ACTION_TACTIC_BAL = 512;
export const ACTION_TACTIC_ATK = 1024;
export const ACTION_SUB = 2048;
export const ACTION_STATS = 4096;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const PASS = new Set(['KeyX', 'KeyJ']);
const THROUGH = new Set(['KeyC', 'KeyK']);
const CHIP = new Set(['KeyV', 'KeyL']);
const TACKLE = new Set(['KeyZ', 'KeyB']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const TACTIC_DEF = new Set(['Digit1']);
const TACTIC_BAL = new Set(['Digit2']);
const TACTIC_ATK = new Set(['Digit3']);
const SUB = new Set(['KeyQ']);
const STATS = new Set(['Tab', 'KeyH']);

export function createInput(canvas) {
  let up = false, down = false, left = false, right = false, sprint = false;
  let actions = 0;
  let mouse = { x: 0, y: 0, down: false };

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (SPRINT.has(event.code)) sprint = true;
    else if (CONFIRM.has(event.code)) { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (PAUSE.has(event.code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (PASS.has(event.code)) { if (!event.repeat) actions |= ACTION_PASS; }
    else if (THROUGH.has(event.code)) { if (!event.repeat) actions |= ACTION_THROUGH; }
    else if (CHIP.has(event.code)) { if (!event.repeat) actions |= ACTION_CHIP; }
    else if (TACKLE.has(event.code)) { if (!event.repeat) actions |= ACTION_TACKLE; }
    else if (TACTIC_DEF.has(event.code)) { if (!event.repeat) actions |= ACTION_TACTIC_DEF; }
    else if (TACTIC_BAL.has(event.code)) { if (!event.repeat) actions |= ACTION_TACTIC_BAL; }
    else if (TACTIC_ATK.has(event.code)) { if (!event.repeat) actions |= ACTION_TACTIC_ATK; }
    else if (SUB.has(event.code)) { if (!event.repeat) actions |= ACTION_SUB; }
    else if (STATS.has(event.code)) { if (!event.repeat) actions |= ACTION_STATS; }
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (SPRINT.has(event.code)) sprint = false;
  });
  window.addEventListener('blur', () => { up = down = left = right = sprint = false; });
  canvas.addEventListener('pointermove', (event) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - r.left) * (canvas.width / r.width);
    mouse.y = (event.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('pointerdown', (event) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - r.left) * (canvas.width / r.width);
    mouse.y = (event.clientY - r.top) * (canvas.height / r.height);
    mouse.down = true;
    actions |= ACTION_SHOOT;
  });
  canvas.addEventListener('pointerup', () => { mouse.down = false; });

  return {
    move() {
      const x = (right ? 1 : 0) - (left ? 1 : 0);
      const y = (down ? 1 : 0) - (up ? 1 : 0);
      return { x, y, sprint };
    },
    mouse() { return mouse; },
    takeActions() { const t = actions; actions = 0; return t; },
    peekActions() { return actions; },
  };
}
