// Keyboard and mouse: held keys for stick, rudder, throttle and brakes with smoothed ramps, edge
// presses for one-shot actions, a mouse yoke on left-drag, look-around on right-drag, the wheel
// for throttle, and clicks for the menu cards.
import { clamp } from './mathx.js';

export function createInput(target) {
  const held = new Set();
  const presses = [];
  const clicks = [];
  const mouse = { yoke: false, x0: 0, y0: 0, dx: 0, dy: 0, wheel: 0 };
  const look = { active: false, yaw: 0, pitch: 0, x0: 0, y0: 0 };
  const smooth = { pitch: 0, roll: 0, yaw: 0 };
  let throttleCmd = 0.6;
  const blockDefault = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']);

  window.addEventListener('keydown', (e) => {
    if (blockDefault.has(e.code)) e.preventDefault();
    if (!e.repeat) presses.push(e.code);
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => { held.clear(); mouse.yoke = false; look.active = false; });
  target.addEventListener('contextmenu', (e) => e.preventDefault());
  target.addEventListener('pointerdown', (e) => {
    target.setPointerCapture?.(e.pointerId);
    if (e.button === 2) { look.active = true; look.x0 = e.clientX; look.y0 = e.clientY; look.yaw = 0; look.pitch = 0; }
    else if (e.button === 0) { mouse.yoke = true; mouse.x0 = e.clientX; mouse.y0 = e.clientY; mouse.dx = 0; mouse.dy = 0; clicks.push({ x: e.clientX, y: e.clientY }); }
  });
  target.addEventListener('pointermove', (e) => {
    const s = Math.min(window.innerWidth, window.innerHeight);
    if (mouse.yoke) { mouse.dx = clamp((e.clientX - mouse.x0) / (s * 0.2), -1, 1); mouse.dy = clamp((e.clientY - mouse.y0) / (s * 0.2), -1, 1); }
    if (look.active) { look.yaw = clamp(-(e.clientX - look.x0) / (s * 0.45), -2.6, 2.6); look.pitch = clamp(-(e.clientY - look.y0) / (s * 0.6), -0.7, 1.0); }
  });
  const release = (e) => {
    if (e.button === 2) look.active = false;
    if (e.button === 0) { mouse.yoke = false; mouse.dx = 0; mouse.dy = 0; }
  };
  target.addEventListener('pointerup', release);
  target.addEventListener('pointercancel', release);
  target.addEventListener('wheel', (e) => { e.preventDefault(); mouse.wheel += e.deltaY; }, { passive: false });

  const isDown = (...codes) => codes.some((c) => held.has(c));

  function readControls(dt) {
    const tp = (isDown('KeyS', 'ArrowDown') ? 1 : 0) - (isDown('KeyW', 'ArrowUp') ? 1 : 0);
    const tr = (isDown('KeyD', 'ArrowRight') ? 1 : 0) - (isDown('KeyA', 'ArrowLeft') ? 1 : 0);
    const ty = (isDown('KeyE') ? 1 : 0) - (isDown('KeyQ') ? 1 : 0);
    const ramp = (cur, tgt, rate) => cur + clamp(tgt - cur, -rate * dt, rate * dt);
    smooth.pitch = ramp(smooth.pitch, tp, tp ? 3.2 : 5);
    smooth.roll = ramp(smooth.roll, tr, tr ? 4 : 6);
    smooth.yaw = ramp(smooth.yaw, ty, 4);
    if (isDown('KeyR', 'PageUp', 'Equal')) throttleCmd += 0.45 * dt;
    if (isDown('KeyF', 'PageDown', 'Minus')) throttleCmd -= 0.45 * dt;
    if (mouse.wheel) { throttleCmd -= mouse.wheel * 0.0006; mouse.wheel = 0; }
    throttleCmd = clamp(throttleCmd, 0, 1);
    const yokeP = mouse.yoke ? mouse.dy : 0, yokeR = mouse.yoke ? mouse.dx : 0;
    return {
      pitch: clamp(smooth.pitch + yokeP, -1, 1),
      roll: clamp(smooth.roll + yokeR, -1, 1),
      yaw: smooth.yaw,
      throttle: throttleCmd,
      brake: isDown('KeyB'),
    };
  }

  return {
    readControls,
    look,
    takePresses: () => presses.splice(0),
    takeClicks: () => clicks.splice(0),
    setThrottle: (v) => { throttleCmd = clamp(v, 0, 1); },
    reset: () => { smooth.pitch = smooth.roll = smooth.yaw = 0; mouse.yoke = false; look.active = false; },
    isDown,
  };
}
