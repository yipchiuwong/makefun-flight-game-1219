// The head-up display, drawn on a 2D canvas over the 3D view: heading tape, speed and altitude
// tapes with boxed readouts, a conformal pitch ladder and flight-path marker, throttle, fuel and
// hull bars, the damage diagram, the mission line, the target marker, warnings and messages.
import { PART_LABELS } from './fuelDamage.js';
import { fmtTime } from './missions.js';

export const HUD_COLORS = { green: '#4BFFB8', amber: '#FFB84D', red: '#FF4D5A', white: '#F4F1E8', dim: 'rgba(75,255,184,0.55)' };

export function drawHud(ctx, v) {
  const { w, h, plane } = v;
  const S = Math.min(w / 1280, h / 800);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (v.cameraMode === 'chase' && !v.debrief) {
    drawPitchLadder(ctx, v, S);
    drawHeadingTape(ctx, w / 2, 18 * S, 520 * S, plane.heading, S, v.targetBearing);
    drawSpeedTape(ctx, 34 * S, h * 0.3, h * 0.4, plane.airspeed * 1.944, S);
    drawAltitudeTape(ctx, w - 34 * S, h * 0.3, h * 0.4, plane.pos[1] * 3.281, plane.vs * 196.85, plane.agl * 3.281, S);
  }
  drawTitle(ctx, v, S);
  if (!v.debrief) drawTargetMarker(ctx, v, S);
  if (v.cameraMode === 'chase') {
    drawResourceBars(ctx, v, S);
    drawDamageDiagram(ctx, 330 * S, h - 128 * S, 118 * S, plane.damage, v.time, S);
    drawMissionPanel(ctx, v, S, h - 132 * S);
  } else {
    drawDamageDiagram(ctx, 150 * S, 64 * S, 96 * S, plane.damage, v.time, S);
    drawMissionPanel(ctx, v, S, 52 * S);
  }
  // The debrief card owns the middle of the screen: no centre banners under it.
  if (!v.debrief) {
    drawWarnings(ctx, v, S);
    drawMessages(ctx, v, S);
  }
  ctx.restore();
}

export function outlinedText(ctx, text, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(2, size * 0.16);
  ctx.strokeStyle = 'rgba(6,10,14,0.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function panel(ctx, x, y, w, h, S, alpha = 0.42) {
  ctx.fillStyle = `rgba(8,14,20,${alpha})`;
  roundRect(ctx, x, y, w, h, 8 * S);
  ctx.fill();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTitle(ctx, v, S) {
  outlinedText(ctx, 'SALTWIND', 24 * S, 26 * S, 26 * S, HUD_COLORS.amber, 'left', 800);
  outlinedText(ctx, v.atmoLabel || '', 24 * S, 52 * S, 14 * S, 'rgba(244,241,232,0.8)', 'left', 600);
}

function drawHeadingTape(ctx, cx, top, width, heading, S, targetBearing) {
  const ppd = width / 80;
  panel(ctx, cx - width / 2 - 8 * S, top - 4 * S, width + 16 * S, 50 * S, S, 0.3);
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - width / 2, top - 6 * S, width, 60 * S);
  ctx.clip();
  ctx.strokeStyle = HUD_COLORS.green;
  ctx.lineWidth = 2 * S;
  const start = Math.floor((heading - 45) / 5) * 5;
  for (let d = start; d <= heading + 45; d += 5) {
    const x = cx + (d - heading) * ppd;
    const major = d % 10 === 0;
    ctx.beginPath();
    ctx.moveTo(x, top + 34 * S);
    ctx.lineTo(x, top + (major ? 22 : 28) * S);
    ctx.stroke();
    if (d % 30 === 0) {
      const n = ((d % 360) + 360) % 360;
      const lbl = n === 0 ? 'N' : n === 90 ? 'E' : n === 180 ? 'S' : n === 270 ? 'W' : String(n / 10).padStart(2, '0');
      outlinedText(ctx, lbl, x, top + 10 * S, 15 * S, HUD_COLORS.green, 'center');
    }
  }
  if (targetBearing !== undefined && targetBearing !== null) {
    let rel = ((targetBearing - heading + 540) % 360) - 180;
    rel = Math.max(-40, Math.min(40, rel));
    const x = cx + rel * ppd;
    ctx.fillStyle = HUD_COLORS.amber;
    ctx.beginPath();
    ctx.moveTo(x, top + 34 * S); ctx.lineTo(x - 7 * S, top + 44 * S); ctx.lineTo(x + 7 * S, top + 44 * S);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  const bw = 170 * S, bh = 46 * S;
  ctx.fillStyle = 'rgba(6,12,16,0.82)';
  roundRect(ctx, cx - bw / 2, top + 48 * S, bw, bh, 6 * S);
  ctx.fill();
  ctx.strokeStyle = HUD_COLORS.green;
  ctx.lineWidth = 2 * S;
  ctx.stroke();
  outlinedText(ctx, 'HDG', cx - bw / 2 + 12 * S, top + 71 * S, 17 * S, HUD_COLORS.green);
  outlinedText(ctx, String(Math.round(heading) % 360).padStart(3, '0'), cx + 30 * S, top + 72 * S, 36 * S, HUD_COLORS.white, 'center', 800);
}

function drawSpeedTape(ctx, x, top, height, kt, S) {
  const ppk = height / 70;
  const cy = top + height / 2;
  const tw = 96 * S;
  panel(ctx, x - 6 * S, top - 30 * S, tw + 12 * S, height + 44 * S, S, 0.3);
  outlinedText(ctx, 'SPD  kt', x + 4 * S, top - 14 * S, 16 * S, HUD_COLORS.green);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, top, tw, height); ctx.clip();
  const band = (from, to, color) => {
    const y0 = cy - (to - kt) * ppk, y1 = cy - (from - kt) * ppk;
    ctx.fillStyle = color;
    ctx.fillRect(x + tw - 12 * S, y0, 8 * S, y1 - y0);
  };
  band(0, 50, HUD_COLORS.red);
  band(50, 58, HUD_COLORS.amber);
  band(140, 159, HUD_COLORS.amber);
  band(159, 400, HUD_COLORS.red);
  ctx.strokeStyle = HUD_COLORS.green; ctx.lineWidth = 2 * S;
  for (let s = Math.floor((kt - 40) / 5) * 5; s <= kt + 40; s += 5) {
    if (s < 0) continue;
    const y = cy - (s - kt) * ppk;
    ctx.beginPath(); ctx.moveTo(x + tw - 14 * S, y); ctx.lineTo(x + tw - (s % 10 ? 22 : 30) * S, y); ctx.stroke();
    if (s % 10 === 0) outlinedText(ctx, String(s), x + tw - 36 * S, y, 16 * S, HUD_COLORS.green, 'right');
  }
  ctx.restore();
  readoutBox(ctx, x - 2 * S, cy - 26 * S, 132 * S, 52 * S, String(Math.round(kt)), kt < 50 ? HUD_COLORS.red : HUD_COLORS.white, S, 'left');
}

function drawAltitudeTape(ctx, xr, top, height, ft, fpm, aglFt, S) {
  const ppf = height / 800;
  const cy = top + height / 2;
  const tw = 104 * S, x = xr - tw;
  panel(ctx, x - 6 * S, top - 30 * S, tw + 12 * S, height + 44 * S, S, 0.3);
  outlinedText(ctx, 'ALT  ft', xr - 4 * S, top - 14 * S, 16 * S, HUD_COLORS.green, 'right');
  ctx.save();
  ctx.beginPath(); ctx.rect(x, top, tw, height); ctx.clip();
  ctx.strokeStyle = HUD_COLORS.green; ctx.lineWidth = 2 * S;
  for (let a = Math.floor((ft - 450) / 50) * 50; a <= ft + 450; a += 50) {
    const y = cy - (a - ft) * ppf;
    ctx.beginPath(); ctx.moveTo(x + 6 * S, y); ctx.lineTo(x + (a % 100 ? 14 : 22) * S, y); ctx.stroke();
    if (a % 100 === 0) outlinedText(ctx, String(a), x + 28 * S, y, 16 * S, HUD_COLORS.green, 'left');
  }
  const gy = cy + aglFt * ppf;
  if (gy < top + height) {
    ctx.fillStyle = 'rgba(255,184,77,0.55)';
    ctx.fillRect(x, gy, tw, top + height - gy);
  }
  ctx.restore();
  readoutBox(ctx, xr - 150 * S + 2 * S, cy - 26 * S, 150 * S, 52 * S, String(Math.round(ft)), aglFt < 150 && fpm < -600 ? HUD_COLORS.red : HUD_COLORS.white, S, 'right');
  const vsColor = fpm < -1000 ? HUD_COLORS.red : HUD_COLORS.green;
  outlinedText(ctx, 'VS ' + (fpm >= 0 ? '+' : '') + Math.round(fpm / 10) * 10, xr - 4 * S, top + height + 30 * S, 18 * S, vsColor, 'right');
  outlinedText(ctx, 'AGL ' + Math.max(0, Math.round(aglFt)), xr - 4 * S, top + height + 54 * S, 16 * S, 'rgba(244,241,232,0.85)', 'right');
}

function readoutBox(ctx, x, y, w, h, text, color, S, side) {
  // Near-black and nearly opaque, so the tape numerals scrolling behind never show through.
  ctx.fillStyle = 'rgba(2,4,6,0.97)';
  roundRect(ctx, x, y, w, h, 6 * S);
  ctx.fill();
  ctx.strokeStyle = HUD_COLORS.green;
  ctx.lineWidth = 2.5 * S;
  ctx.stroke();
  outlinedText(ctx, text, side === 'left' ? x + w - 14 * S : x + w - 14 * S, y + h / 2 + 1 * S, 38 * S, color, 'right', 800);
}

function drawPitchLadder(ctx, v, S) {
  const { project, w, h, cam } = v;
  if (!project) return;
  ctx.save();
  // Keep the ladder below the heading box and any warning banners, and above the bottom panels.
  const nWarn = v.warnings ? v.warnings.length : 0;
  const clipTop = Math.max(120 * S, nWarn ? h * 0.25 + (nWarn - 0.5) * 44 * S + 4 * S : 0);
  const clipBottom = h - 140 * S;
  ctx.beginPath();
  ctx.rect(0, clipTop, w, Math.max(0, clipBottom - clipTop));
  ctx.clip();
  ctx.strokeStyle = 'rgba(75,255,184,0.5)';
  ctx.fillStyle = 'rgba(75,255,184,0.7)';
  ctx.lineWidth = 1.6 * S;
  const camHdg = v.camHeading * Math.PI / 180;
  const dirAt = (elev, az) => {
    const e = elev * Math.PI / 180, a = camHdg + az * Math.PI / 180;
    return [cam.eye[0] + Math.sin(a) * Math.cos(e) * 2000, cam.eye[1] + Math.sin(e) * 2000, cam.eye[2] - Math.cos(a) * Math.cos(e) * 2000];
  };
  for (let e = -20; e <= 30; e += 10) {
    const span = e === 0 ? 22 : 7, gap = e === 0 ? 7 : 3.2;
    const a = project(dirAt(e, -span)), b = project(dirAt(e, -gap)), c = project(dirAt(e, gap)), d = project(dirAt(e, span));
    if (!a.front || !d.front) continue;
    // A rung that would cross the edge of the band is left out whole rather than cut in half.
    if (Math.min(a.y, d.y) < clipTop + 8 * S || Math.max(a.y, d.y) > clipBottom - 8 * S) continue;
    ctx.setLineDash(e < 0 ? [6 * S, 5 * S] : []);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.stroke();
    if (e !== 0) {
      ctx.font = `600 ${12 * S}px ui-monospace, Menlo, monospace`;
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText(String(e), a.x - 4 * S, a.y);
    }
  }
  ctx.setLineDash([]);
  const vel = v.plane.vel;
  const sp = Math.hypot(vel[0], vel[1], vel[2]);
  if (sp > 8) {
    const p = project([cam.eye[0] + vel[0] / sp * 2000, cam.eye[1] + vel[1] / sp * 2000, cam.eye[2] + vel[2] / sp * 2000]);
    if (p.front && p.x > 0 && p.x < w && p.y > 0 && p.y < h) {
      ctx.strokeStyle = HUD_COLORS.green;
      ctx.lineWidth = 2.2 * S;
      const r = 8 * S;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.moveTo(p.x - r, p.y); ctx.lineTo(p.x - r * 2.6, p.y);
      ctx.moveTo(p.x + r, p.y); ctx.lineTo(p.x + r * 2.6, p.y);
      ctx.moveTo(p.x, p.y - r); ctx.lineTo(p.x, p.y - r * 1.9);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawTargetMarker(ctx, v, S) {
  const t = v.target;
  if (!t || !v.project) return;
  const p = v.project(t.pos);
  const { w, h } = v;
  const dist = t.distance;
  const label = t.label + '  ' + (dist >= 1000 ? (dist / 1000).toFixed(1) + ' km' : Math.round(dist) + ' m');
  const onScreen = p.front && p.x > 40 * S && p.x < w - 40 * S && p.y > 40 * S && p.y < h - 40 * S;
  ctx.save();
  ctx.strokeStyle = HUD_COLORS.amber;
  ctx.lineWidth = 2.5 * S;
  if (onScreen && t.kind === 'runway') {
    const y = p.y - 30 * S;
    ctx.fillStyle = HUD_COLORS.amber;
    ctx.beginPath(); ctx.moveTo(p.x, y + 12 * S); ctx.lineTo(p.x - 11 * S, y - 4 * S); ctx.lineTo(p.x + 11 * S, y - 4 * S); ctx.closePath(); ctx.fill();
    outlinedText(ctx, label, p.x, y - 18 * S, 16 * S, HUD_COLORS.amber, 'center');
  } else if (onScreen) {
    const r = 16 * S;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - r); ctx.lineTo(p.x + r, p.y); ctx.lineTo(p.x, p.y + r); ctx.lineTo(p.x - r, p.y); ctx.closePath();
    ctx.stroke();
    outlinedText(ctx, label, p.x, p.y - r - 14 * S, 16 * S, HUD_COLORS.amber, 'center');
  } else {
    let dx = p.x - w / 2, dy = p.y - h / 2;
    if (!p.front) { dx = -dx; dy = -dy; }
    const a = Math.atan2(dy, dx);
    const rx = w * 0.36, ry = h * 0.34;
    const ex = w / 2 + Math.cos(a) * rx, ey = h / 2 + Math.sin(a) * ry;
    ctx.translate(ex, ey);
    ctx.rotate(a);
    ctx.fillStyle = HUD_COLORS.amber;
    ctx.beginPath(); ctx.moveTo(18 * S, 0); ctx.lineTo(-8 * S, -11 * S); ctx.lineTo(-8 * S, 11 * S); ctx.closePath(); ctx.fill();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    outlinedText(ctx, label, ex, ey + 24 * S, 15 * S, HUD_COLORS.amber, 'center');
  }
  ctx.restore();
}

function drawResourceBars(ctx, v, S) {
  const { h, plane } = v;
  const x = 22 * S, y = h - 132 * S, bw = 200 * S;
  panel(ctx, x - 8 * S, y - 12 * S, bw + 96 * S, 124 * S, S, 0.45);
  const bar = (row, label, value, color, txt) => {
    const yy = y + row * 34 * S;
    outlinedText(ctx, label, x, yy + 10 * S, 18 * S, HUD_COLORS.green);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x + 62 * S, yy + 2 * S, bw - 70 * S, 16 * S);
    ctx.fillStyle = color;
    ctx.fillRect(x + 62 * S, yy + 2 * S, (bw - 70 * S) * Math.max(0, Math.min(1, value)), 16 * S);
    outlinedText(ctx, txt, x + bw + 76 * S, yy + 10 * S, 18 * S, HUD_COLORS.white, 'right');
  };
  bar(0, 'THR', plane.throttle, HUD_COLORS.green, Math.round(plane.throttle * 100) + '%');
  const fuelColor = plane.fuel < 20 ? HUD_COLORS.red : plane.fuel < 35 ? HUD_COLORS.amber : HUD_COLORS.green;
  bar(1, 'FUEL', plane.fuel / 100, fuelColor, Math.round(plane.fuel) + '%');
  const hull = v.hull;
  bar(2, 'HULL', hull, hull < 0.5 ? HUD_COLORS.red : hull < 0.85 ? HUD_COLORS.amber : HUD_COLORS.green, Math.round(hull * 100) + '%');
  const flapTxt = ['FLAPS UP', 'FLAPS 1', 'FLAPS 2'][plane.flaps];
  outlinedText(ctx, flapTxt + (v.brake ? '  BRAKE' : ''), x, y + 104 * S, 13 * S, 'rgba(244,241,232,0.85)');
}

export function drawDamageDiagram(ctx, x, y, size, dmg, time, S) {
  const col = (hp) => hp > 0.75 ? HUD_COLORS.green : hp > 0.4 ? HUD_COLORS.amber : HUD_COLORS.red;
  const blink = (hp) => hp <= 0.4 && Math.floor(time * 3) % 2 === 0;
  const s = size / 120;
  panel(ctx, x - 6 * S, y - 4 * S, size + 12 * S, size * 0.9 + 8 * S, S, 0.45);
  ctx.save();
  ctx.translate(x + size / 2, y + size * 0.44);
  ctx.lineWidth = 2 * s;
  const part = (name, draw) => {
    const hp = dmg[name];
    ctx.fillStyle = col(hp);
    ctx.globalAlpha = blink(hp) ? 0.35 : 0.9;
    ctx.beginPath(); draw(); ctx.fill();
  };
  part('wingL', () => ctx.rect(-56 * s, -20 * s, 50 * s, 15 * s));
  part('wingR', () => ctx.rect(6 * s, -20 * s, 50 * s, 15 * s));
  part('engine', () => ctx.rect(-7 * s, -42 * s, 14 * s, 16 * s));
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = 'rgba(244,241,232,0.85)';
  ctx.beginPath(); ctx.rect(-6 * s, -26 * s, 12 * s, 56 * s); ctx.fill();
  part('tail', () => { ctx.rect(-22 * s, 28 * s, 44 * s, 9 * s); ctx.rect(-3 * s, 22 * s, 6 * s, 16 * s); });
  part('gear', () => { ctx.arc(-13 * s, 4 * s, 4.5 * s, 0, 7); ctx.moveTo(17 * s, 4 * s); ctx.arc(13 * s, 4 * s, 4.5 * s, 0, 7); ctx.moveTo(4 * s, -30 * s); ctx.arc(0, -30 * s, 3.5 * s, 0, 7); });
  ctx.restore();
  let worst = 'engine';
  for (const k of Object.keys(dmg)) if (dmg[k] < dmg[worst]) worst = k;
  if (dmg[worst] < 0.95) outlinedText(ctx, PART_LABELS[worst] + ' ' + Math.round(dmg[worst] * 100) + '%', x + size / 2, y + size * 0.9 - 6 * S, 12 * S, col(dmg[worst]), 'center');
}

function drawMissionPanel(ctx, v, S, top) {
  const { w, mission } = v;
  if (!mission) return;
  const pw = 380 * S, ph = 112 * S;
  const x = w - pw - 20 * S, y = top;
  panel(ctx, x, y, pw, ph, S, 0.5);
  ctx.fillStyle = HUD_COLORS.amber;
  ctx.fillRect(x, y, 5 * S, ph);
  const def = mission.def;
  const clock = def.timeLimit ? fmtTime(def.timeLimit - mission.time) : fmtTime(mission.time);
  outlinedText(ctx, def.name, x + 18 * S, y + 20 * S, 17 * S, HUD_COLORS.amber);
  outlinedText(ctx, (def.timeLimit ? 'LEFT ' : 'T+ ') + clock, x + pw - 14 * S, y + 20 * S, 17 * S, def.timeLimit && def.timeLimit - mission.time < 30 ? HUD_COLORS.red : HUD_COLORS.white, 'right');
  const t = v.target;
  const dist = t ? (t.distance >= 1000 ? (t.distance / 1000).toFixed(1) + ' km' : Math.round(t.distance) + ' m') : '';
  const obj = v.objective + (t && mission.phase !== 'land' ? '  ·  ' + dist : '');
  outlinedText(ctx, obj, x + 18 * S, y + 56 * S, obj.length > 22 ? 21 * S : 26 * S, HUD_COLORS.white, 'left', 800);
  const wind = v.wind;
  const wkt = Math.round(Math.hypot(wind[0], wind[2]) * 1.944);
  const wfrom = Math.round(((Math.atan2(-wind[0], wind[2]) * 180 / Math.PI) + 360) % 360);
  const sub = t && mission.phase === 'land' ? t.label + ' · ' + dist + '   WIND ' + String(wfrom).padStart(3, '0') + '/' + wkt : 'WIND ' + String(wfrom).padStart(3, '0') + '° / ' + wkt + ' kt';
  outlinedText(ctx, sub, x + 18 * S, y + 90 * S, 15 * S, 'rgba(244,241,232,0.85)');
}

function drawWarnings(ctx, v, S) {
  const { w, h } = v;
  const blink = Math.floor(v.time * 2.5) % 2 === 0;
  let row = 0;
  const show = (text, color, big) => {
    const y = h * 0.25 + row * 44 * S;
    row++;
    if (!big && !blink) return;
    const tw = text.length * 26 * S + 40 * S;
    ctx.fillStyle = 'rgba(10,6,6,0.55)';
    roundRect(ctx, w / 2 - tw / 2, y - 22 * S, tw, 44 * S, 6 * S);
    ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 2.5 * S; ctx.stroke();
    outlinedText(ctx, text, w / 2, y + 1 * S, 34 * S, color, 'center', 800);
  };
  for (const wn of v.warnings) show(wn.text, wn.color, wn.steady);
}

function drawMessages(ctx, v, S) {
  const msgs = v.messages;
  let row = 0;
  for (let i = msgs.length - 1; i >= 0 && row < 3; i--) {
    const m = msgs[i];
    const age = v.missionTime - m.t;
    if (age > 3.5) break;
    const a = Math.min(1, (3.5 - age) * 2);
    const color = m.tone === 'good' ? HUD_COLORS.green : m.tone === 'warn' ? HUD_COLORS.amber : HUD_COLORS.white;
    ctx.globalAlpha = a;
    outlinedText(ctx, m.text, v.w / 2, 150 * S + row * 30 * S, 22 * S, color, 'center', 800);
    ctx.globalAlpha = 1;
    row++;
  }
}
