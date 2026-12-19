// Full-screen cards drawn over the live 3D scene: the hangar menu with the mission board and
// controls, the pause card, and the debrief with the big grade letter, landing numbers, score
// lines and the next mission. Each returns the click regions it drew.
import { HUD_COLORS, outlinedText, roundRect } from './hud.js';
import { fmtTime } from './missions.js';

const KIND_TAGS = { rings: 'RING COURSE', drop: 'CARGO DROP', timed: 'TIMED RUN', divert: 'STORM DIVERT', free: 'SANDBOX' };

export function drawMenu(ctx, v) {
  const { w, h, missions, selected, career } = v;
  const S = Math.min(w / 1280, h / 800);
  const hits = [];
  const g = ctx.createLinearGradient(0, 0, w * 0.62, 0);
  g.addColorStop(0, 'rgba(6,10,16,0.88)');
  g.addColorStop(0.75, 'rgba(6,10,16,0.55)');
  g.addColorStop(1, 'rgba(6,10,16,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  outlinedText(ctx, 'SALTWIND', 56 * S, 84 * S, 78 * S, HUD_COLORS.amber, 'left', 900);
  outlinedText(ctx, 'ISLAND AIR COURIER  ·  THE VELLMAR ISLES', 60 * S, 138 * S, 19 * S, HUD_COLORS.white, 'left', 600);
  missions.forEach((m, i) => {
    const x = 56 * S, y = 180 * S + i * 78 * S, cw = 560 * S, ch = 66 * S;
    const sel = i === selected;
    ctx.fillStyle = sel ? 'rgba(255,184,77,0.2)' : 'rgba(10,16,24,0.6)';
    roundRect(ctx, x, y, cw, ch, 8 * S);
    ctx.fill();
    ctx.strokeStyle = sel ? HUD_COLORS.amber : 'rgba(244,241,232,0.18)';
    ctx.lineWidth = (sel ? 3 : 1.5) * S;
    ctx.stroke();
    outlinedText(ctx, String(i + 1), x + 26 * S, y + ch / 2, 28 * S, sel ? HUD_COLORS.amber : 'rgba(244,241,232,0.6)', 'center', 800);
    outlinedText(ctx, m.name, x + 56 * S, y + 24 * S, 24 * S, HUD_COLORS.white, 'left', 800);
    outlinedText(ctx, KIND_TAGS[m.kind] + '  ·  ' + atmoName(m.atmosphere), x + 56 * S, y + 48 * S, 14 * S, HUD_COLORS.green, 'left', 600);
    const best = career.best[m.id];
    outlinedText(ctx, best ? best.letter : '–', x + cw - 34 * S, y + ch / 2, 34 * S, best ? gradeColor(best.letter) : 'rgba(244,241,232,0.3)', 'center', 900);
    if (best) outlinedText(ctx, String(best.total), x + cw - 74 * S, y + ch / 2, 14 * S, 'rgba(244,241,232,0.7)', 'right', 600);
    hits.push({ x, y, w: cw, h: ch, action: 'select', index: i });
  });
  const m = missions[selected];
  const by = 180 * S + missions.length * 78 * S + 6 * S;
  wrapText(ctx, m.brief, 60 * S, by + 18 * S, 540 * S, 18 * S, 26 * S, HUD_COLORS.white);
  const bx = 56 * S, bw = 300 * S, bh = 54 * S, byy = by + 80 * S;
  ctx.fillStyle = HUD_COLORS.amber;
  roundRect(ctx, bx, byy, bw, bh, 8 * S);
  ctx.fill();
  ctx.font = `900 ${24 * S}px ui-monospace, Menlo, monospace`;
  ctx.fillStyle = '#14110c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('FLY  [ENTER]', bx + bw / 2, byy + bh / 2 + 1);
  hits.push({ x: bx, y: byy, w: bw, h: bh, action: 'fly' });
  drawControls(ctx, w - 420 * S, h - 330 * S, S);
  return hits;
}

export function drawControls(ctx, x, y, S) {
  const lines = [
    ['W / S  ↑ / ↓', 'PITCH'], ['A / D  ← / →', 'ROLL'], ['Q / E', 'RUDDER · STEER'], ['R / F  WHEEL', 'THROTTLE'],
    ['V', 'FLAPS'], ['B', 'BRAKES'], ['SPACE', 'DROP CARGO'], ['C', 'CHASE / COCKPIT'],
    ['LEFT DRAG', 'MOUSE YOKE'], ['RIGHT DRAG', 'LOOK AROUND'], ['P · M · ESC', 'PAUSE · MUTE · MENU'],
  ];
  ctx.fillStyle = 'rgba(8,12,18,0.72)';
  roundRect(ctx, x, y, 390 * S, 34 * S + lines.length * 25 * S, 10 * S);
  ctx.fill();
  outlinedText(ctx, 'CONTROLS', x + 18 * S, y + 20 * S, 16 * S, HUD_COLORS.amber, 'left', 800);
  lines.forEach(([k, d], i) => {
    outlinedText(ctx, k, x + 18 * S, y + 46 * S + i * 25 * S, 15 * S, HUD_COLORS.white, 'left', 700);
    outlinedText(ctx, d, x + 372 * S, y + 46 * S + i * 25 * S, 14 * S, HUD_COLORS.green, 'right', 600);
  });
}

export function drawPause(ctx, w, h) {
  const S = Math.min(w / 1280, h / 800);
  ctx.fillStyle = 'rgba(4,8,12,0.55)';
  ctx.fillRect(0, 0, w, h);
  outlinedText(ctx, 'PAUSED', w / 2, h * 0.22, 64 * S, HUD_COLORS.amber, 'center', 900);
  outlinedText(ctx, 'P  RESUME     ESC  MENU     T  RESTART', w / 2, h * 0.3, 18 * S, HUD_COLORS.white, 'center', 700);
  drawControls(ctx, w / 2 - 195 * S, h * 0.36, S);
}

export function drawDebrief(ctx, v) {
  const { w, h, result, mission, next } = v;
  const S = Math.min(w / 1280, h / 800);
  const hits = [];
  const cw = 700 * S, ch = 420 * S;
  const x = (w - cw) / 2, y = h * 0.09;
  ctx.fillStyle = 'rgba(6,10,16,0.86)';
  roundRect(ctx, x, y, cw, ch, 14 * S);
  ctx.fill();
  const accent = result.crashed ? HUD_COLORS.red : gradeColor(result.letter);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3 * S;
  ctx.stroke();
  outlinedText(ctx, result.crashed ? 'MISSION FAILED' : 'MISSION COMPLETE', x + 30 * S, y + 40 * S, 28 * S, accent, 'left', 900);
  outlinedText(ctx, mission.def.name + '  ·  ' + fmtTime(result.time), x + 30 * S, y + 72 * S, 17 * S, 'rgba(244,241,232,0.8)', 'left', 600);
  outlinedText(ctx, result.letter, x + cw - 100 * S, y + 110 * S, 150 * S, accent, 'center', 900);
  if (!result.crashed) outlinedText(ctx, 'SCORE ' + result.total, x + cw - 100 * S, y + 202 * S, 20 * S, HUD_COLORS.white, 'center', 800);
  if (result.crashed) {
    outlinedText(ctx, result.reason, x + 30 * S, y + 140 * S, result.reason.length > 22 ? 28 * S : 36 * S, HUD_COLORS.white, 'left', 900);
    outlinedText(ctx, 'FUEL ' + Math.round(result.fuel) + '%   HULL ' + Math.round(result.hull * 100) + '%', x + 30 * S, y + 190 * S, 20 * S, HUD_COLORS.green, 'left', 700);
  } else {
    const td = result.td;
    const big = [
      ['SINK', Math.round(td.fpm), 'fpm'],
      ['CENTRE', td.runway ? Math.abs(td.across).toFixed(1) : '—', 'm'],
      ['FUEL', Math.round(result.fuel), '%'],
    ];
    big.forEach(([l, val, u], i) => {
      const bx = x + 30 * S + i * 160 * S;
      outlinedText(ctx, l, bx, y + 118 * S, 17 * S, HUD_COLORS.green, 'left', 700);
      outlinedText(ctx, String(val), bx, y + 164 * S, 50 * S, HUD_COLORS.white, 'left', 900);
      outlinedText(ctx, u, bx + (String(val).length * 31 + 6) * S, y + 174 * S, 17 * S, HUD_COLORS.green, 'left', 700);
    });
  }
  const lines = result.lines || [];
  lines.slice(0, 6).forEach((ln, i) => {
    const ly = y + 236 * S + i * 25 * S;
    outlinedText(ctx, ln.label, x + 30 * S, ly, 16 * S, 'rgba(244,241,232,0.85)', 'left', 700);
    outlinedText(ctx, String(ln.value), x + 330 * S, ly, 16 * S, HUD_COLORS.white, 'right', 700);
    if (ln.pts !== undefined) outlinedText(ctx, (ln.pts >= 0 ? '+' : '') + ln.pts, x + 430 * S, ly, 16 * S, ln.pts >= 0 ? HUD_COLORS.green : HUD_COLORS.red, 'right', 800);
  });
  if (next) outlinedText(ctx, 'NEXT: ' + next.name, x + 30 * S, y + ch - 34 * S, 24 * S, HUD_COLORS.amber, 'left', 900);
  outlinedText(ctx, 'ENTER NEXT · T RETRY · ESC MENU', x + cw - 30 * S, y + ch - 34 * S, 14 * S, 'rgba(244,241,232,0.8)', 'right', 700);
  hits.push({ x, y, w: cw, h: ch, action: 'next' });
  return hits;
}

export function gradeColor(letter) {
  return letter === 'S' ? '#7CF7FF' : letter === 'A' ? HUD_COLORS.green : letter === 'B' ? '#C8F06A' : letter === 'C' ? HUD_COLORS.amber : HUD_COLORS.red;
}

function atmoName(a) {
  return { golden: 'GOLDEN HOUR', dusk: 'DUSK', storm: 'SQUALL', noon: 'CLEAR NOON' }[a] || a.toUpperCase();
}

function wrapText(ctx, text, x, y, maxW, size, lineH, color) {
  ctx.font = `600 ${size}px ui-monospace, Menlo, monospace`;
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      outlinedText(ctx, line, x, yy, size, color, 'left', 600);
      line = word; yy += lineH;
    } else line = test;
  }
  if (line) outlinedText(ctx, line, x, yy, size, color, 'left', 600);
}
