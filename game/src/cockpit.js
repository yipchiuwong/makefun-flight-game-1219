// The cockpit view's instrument panel, drawn over the 3D windscreen: frame and glareshield, five
// backlit round gauges (airspeed, attitude, altimeter, heading, vertical speed), fuel and engine
// gauges, a digital strip with speed, altitude and heading, and the annunciator lamps.
import { HUD_COLORS, outlinedText, roundRect } from './hud.js';

export function drawCockpitPanel(ctx, v) {
  const { w, h, plane } = v;
  const S = Math.min(w / 1280, h / 800);
  const ox = (w - 1280 * S) / 2;
  const top = h - 272 * S;
  ctx.save();
  // Windscreen frame: roof band, posts, glareshield.
  ctx.fillStyle = '#1b1d22';
  ctx.fillRect(0, 0, w, 34 * S);
  ctx.fillStyle = '#2a2d33';
  ctx.fillRect(0, 34 * S, w, 8 * S);
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? 0 : w;
    ctx.fillStyle = '#16181c';
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0 - side * 120 * S, 0);
    ctx.lineTo(x0 - side * 34 * S, top);
    ctx.lineTo(x0, top);
    ctx.closePath();
    ctx.fill();
  }
  const grad = ctx.createLinearGradient(0, top - 22 * S, 0, h);
  grad.addColorStop(0, '#24252a');
  grad.addColorStop(0.08, '#121316');
  grad.addColorStop(0.12, '#3a3631');
  grad.addColorStop(1, '#25231f');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, top + 6 * S);
  ctx.quadraticCurveTo(w / 2, top - 30 * S, w, top + 6 * S);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  const kt = plane.airspeed * 1.944, ft = plane.pos[1] * 3.281, fpm = plane.vs * 196.85;
  const gy = top + 128 * S, r = 76 * S;
  airspeedGauge(ctx, ox + 300 * S, gy, r, kt, S);
  attitudeGauge(ctx, ox + 475 * S, gy, r, plane.pitch, plane.bank, S);
  altimeterGauge(ctx, ox + 650 * S, gy, r, ft, S);
  headingGauge(ctx, ox + 825 * S, gy, r, plane.heading, v.targetBearing, S);
  vsiGauge(ctx, ox + 1000 * S, gy, r, fpm, S);
  smallGauge(ctx, ox + 1158 * S, top + 82 * S, 46 * S, plane.fuel / 100, 'FUEL', Math.round(plane.fuel) + '%', plane.fuel < 20, S);
  smallGauge(ctx, ox + 1158 * S, top + 196 * S, 46 * S, plane.rpm, 'RPM', String(Math.round(plane.rpm * 2700)), false, S);

  // Digital strip and annunciators.
  const sx = ox + 40 * S, sy = top + 44 * S;
  ctx.fillStyle = '#07090b';
  roundRect(ctx, sx, sy, 160 * S, 168 * S, 8 * S);
  ctx.fill();
  ctx.strokeStyle = '#4a4740'; ctx.lineWidth = 3 * S; ctx.stroke();
  const rows = [['SPD', Math.round(kt) + '', 'kt'], ['ALT', Math.round(ft) + '', 'ft'], ['HDG', String(Math.round(plane.heading) % 360).padStart(3, '0'), '°']];
  rows.forEach(([l, val, u], i) => {
    const yy = sy + 30 * S + i * 54 * S;
    outlinedText(ctx, l, sx + 12 * S, yy, 15 * S, HUD_COLORS.green);
    outlinedText(ctx, val, sx + 128 * S, yy + 2 * S, 32 * S, HUD_COLORS.white, 'right', 800);
    outlinedText(ctx, u, sx + 150 * S, yy + 6 * S, 12 * S, HUD_COLORS.green, 'right');
  });
  const lamps = [
    ['STALL', plane.stallWarning, HUD_COLORS.red],
    ['LOW FUEL', plane.fuel < 20, HUD_COLORS.amber],
    ['ENGINE', plane.damage.engine < 0.75 || !plane.engineOn, HUD_COLORS.red],
    ['FLAPS ' + plane.flaps, plane.flaps > 0, HUD_COLORS.green],
    ['BRAKE', v.brake, HUD_COLORS.amber],
  ];
  lamps.forEach(([label, on, color], i) => {
    const lx = ox + (330 + i * 150) * S, ly = top + 6 * S;
    ctx.fillStyle = on ? color : '#191a1c';
    ctx.globalAlpha = on ? 0.95 : 1;
    roundRect(ctx, lx, ly, 124 * S, 24 * S, 4 * S);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.font = `800 ${13 * S}px ui-monospace, Menlo, monospace`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = on ? '#111' : '#55524b';
    ctx.fillText(label, lx + 62 * S, ly + 12.5 * S);
  });
  ctx.restore();
}

function bezel(ctx, x, y, r, S) {
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.2, x, y, r * 1.12);
  g.addColorStop(0, '#6d6a64');
  g.addColorStop(1, '#1a1917');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r * 1.12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0b0c0d';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  const glow = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
  glow.addColorStop(0, 'rgba(255,190,110,0.10)');
  glow.addColorStop(1, 'rgba(255,190,110,0.0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

function lit(ctx, color, blur) {
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
}

function dialTicks(ctx, x, y, r, from, to, a0, a1, minor, major, label, S, fmt = (v) => String(v)) {
  ctx.strokeStyle = '#f2ead8';
  lit(ctx, 'rgba(255,200,120,0.9)', 6 * S);
  for (let v = from; v <= to; v += minor) {
    const a = a0 + (a1 - a0) * (v - from) / (to - from);
    const big = v % major === 0;
    ctx.lineWidth = (big ? 2.6 : 1.4) * S;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.lineTo(x + Math.cos(a) * r * (big ? 0.76 : 0.83), y + Math.sin(a) * r * (big ? 0.76 : 0.83));
    ctx.stroke();
    if (big && label) {
      ctx.fillStyle = '#f2ead8';
      ctx.font = `700 ${r * 0.18}px ui-monospace, Menlo, monospace`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(fmt(v), x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6);
    }
  }
  ctx.shadowBlur = 0;
}

function needle(ctx, x, y, r, a, len, color, width, S) {
  lit(ctx, 'rgba(255,220,160,0.8)', 5 * S);
  ctx.strokeStyle = color;
  ctx.lineWidth = width * S;
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(a) * r * 0.12, y - Math.sin(a) * r * 0.12);
  ctx.lineTo(x + Math.cos(a) * r * len, y + Math.sin(a) * r * len);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#333';
  ctx.beginPath(); ctx.arc(x, y, r * 0.07, 0, Math.PI * 2); ctx.fill();
}

function windowText(ctx, x, y, r, text, S, color = '#ffffff') {
  ctx.fillStyle = '#000';
  roundRect(ctx, x - r * 0.42, y + r * 0.22, r * 0.84, r * 0.3, 3 * S);
  ctx.fill();
  ctx.font = `800 ${r * 0.24}px ui-monospace, Menlo, monospace`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  lit(ctx, color, 6 * S);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y + r * 0.375);
  ctx.shadowBlur = 0;
}

function caption(ctx, x, y, r, text) {
  ctx.fillStyle = 'rgba(242,234,216,0.75)';
  ctx.font = `700 ${r * 0.13}px ui-monospace, Menlo, monospace`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - r * 0.3);
}

function arcBand(ctx, x, y, r, a0, a1, color, S) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 6 * S;
  ctx.beginPath(); ctx.arc(x, y, r * 0.95, a0, a1); ctx.stroke();
}

function airspeedGauge(ctx, x, y, r, kt, S) {
  bezel(ctx, x, y, r, S);
  const a0 = Math.PI * 0.7, a1 = Math.PI * 2.3;
  const ang = (v) => a0 + (a1 - a0) * Math.min(v, 180) / 180;
  arcBand(ctx, x, y, r, ang(42), ang(85), '#e8e8e8', S);
  arcBand(ctx, x, y, r * 0.97, ang(55), ang(130), '#2fd36a', S);
  arcBand(ctx, x, y, r * 0.97, ang(130), ang(159), '#f2c230', S);
  arcBand(ctx, x, y, r * 0.97, ang(159), ang(165), '#ff3b3b', S);
  dialTicks(ctx, x, y, r, 0, 180, a0, a1, 10, 20, true, S);
  caption(ctx, x, y, r, 'KNOTS');
  windowText(ctx, x, y, r, String(Math.round(kt)), S);
  needle(ctx, x, y, r, ang(Math.max(0, kt)), 0.86, '#ffffff', 3.4, S);
}

function altimeterGauge(ctx, x, y, r, ft, S) {
  bezel(ctx, x, y, r, S);
  const a0 = -Math.PI / 2, a1 = Math.PI * 1.5;
  dialTicks(ctx, x, y, r, 0, 1000, a0, a1, 20, 100, true, S, (v) => v === 1000 ? '' : String(v / 100));
  caption(ctx, x, y, r, 'ALT FT');
  windowText(ctx, x, y, r, String(Math.round(ft)), S);
  needle(ctx, x, y, r, a0 + ((ft / 10000) % 1) * Math.PI * 2, 0.5, '#ffffff', 5, S);
  needle(ctx, x, y, r, a0 + ((ft / 1000) % 1) * Math.PI * 2, 0.86, '#ffffff', 3, S);
}

function vsiGauge(ctx, x, y, r, fpm, S) {
  bezel(ctx, x, y, r, S);
  const a0 = Math.PI * 0.15, a1 = Math.PI * 1.85;
  const ang = (v) => Math.PI - (Math.max(-2000, Math.min(2000, v)) / 2000) * (Math.PI - a0);
  ctx.strokeStyle = '#f2ead8';
  lit(ctx, 'rgba(255,200,120,0.9)', 6 * S);
  for (let v = -2000; v <= 2000; v += 250) {
    const a = ang(v);
    const big = v % 1000 === 0;
    ctx.lineWidth = (big ? 2.6 : 1.4) * S;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.lineTo(x + Math.cos(a) * r * (big ? 0.76 : 0.84), y + Math.sin(a) * r * (big ? 0.76 : 0.84));
    ctx.stroke();
    if (big) {
      ctx.fillStyle = '#f2ead8';
      ctx.font = `700 ${r * 0.18}px ui-monospace, Menlo, monospace`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.abs(v / 1000)), x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6);
    }
  }
  ctx.shadowBlur = 0;
  void a1;
  caption(ctx, x, y, r, 'VS x1000');
  windowText(ctx, x, y, r, (fpm >= 0 ? '+' : '') + Math.round(fpm / 10) * 10, S, fpm < -900 ? '#ff6a6a' : '#ffffff');
  needle(ctx, x, y, r, ang(fpm), 0.86, '#ffffff', 3.4, S);
}

function attitudeGauge(ctx, x, y, r, pitch, bank, S) {
  bezel(ctx, x, y, r, S);
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r * 0.98, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-bank * Math.PI / 180);
  const ppd = r / 30;
  const off = pitch * ppd;
  ctx.fillStyle = '#2f7fd0';
  ctx.fillRect(-r * 2, -r * 2 + off, r * 4, r * 2);
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(-r * 2, off, r * 4, r * 2);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.4 * S;
  ctx.beginPath(); ctx.moveTo(-r * 2, off); ctx.lineTo(r * 2, off); ctx.stroke();
  ctx.lineWidth = 1.5 * S;
  for (let p = -20; p <= 20; p += 10) {
    if (!p) continue;
    const yy = off - p * ppd, hw = r * (Math.abs(p) === 10 ? 0.22 : 0.34);
    ctx.beginPath(); ctx.moveTo(-hw, yy); ctx.lineTo(hw, yy); ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#f2ead8';
  ctx.lineWidth = 2 * S;
  for (const b of [-60, -30, -20, -10, 10, 20, 30, 60]) {
    const a = (b - 90) * Math.PI / 180;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98);
    ctx.lineTo(Math.cos(a) * r * (Math.abs(b) % 30 === 0 ? 0.8 : 0.87), Math.sin(a) * r * (Math.abs(b) % 30 === 0 ? 0.8 : 0.87));
    ctx.stroke();
  }
  ctx.rotate(-bank * Math.PI / 180);
  ctx.fillStyle = '#ffb000';
  ctx.beginPath(); ctx.moveTo(0, -r * 0.98); ctx.lineTo(-r * 0.06, -r * 0.84); ctx.lineTo(r * 0.06, -r * 0.84); ctx.closePath(); ctx.fill();
  ctx.restore();
  lit(ctx, 'rgba(255,170,0,0.9)', 8 * S);
  ctx.strokeStyle = '#ffb000';
  ctx.lineWidth = 4 * S;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.18, y); ctx.lineTo(x - r * 0.08, y + r * 0.1);
  ctx.moveTo(x + r * 0.55, y); ctx.lineTo(x + r * 0.18, y); ctx.lineTo(x + r * 0.08, y + r * 0.1);
  ctx.stroke();
  ctx.fillStyle = '#ffb000';
  ctx.beginPath(); ctx.arc(x, y, 4 * S, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
}

function headingGauge(ctx, x, y, r, hdg, targetBearing, S) {
  bezel(ctx, x, y, r, S);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-hdg * Math.PI / 180);
  ctx.strokeStyle = '#f2ead8';
  lit(ctx, 'rgba(255,200,120,0.9)', 6 * S);
  for (let d = 0; d < 360; d += 10) {
    const a = (d - 90) * Math.PI / 180;
    const big = d % 30 === 0;
    ctx.lineWidth = (big ? 2.4 : 1.3) * S;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92);
    ctx.lineTo(Math.cos(a) * r * (big ? 0.78 : 0.85), Math.sin(a) * r * (big ? 0.78 : 0.85));
    ctx.stroke();
    if (big) {
      ctx.save();
      ctx.translate(Math.cos(a) * r * 0.63, Math.sin(a) * r * 0.63);
      ctx.rotate((d) * Math.PI / 180);
      ctx.fillStyle = d % 90 === 0 ? '#ffb84d' : '#f2ead8';
      ctx.font = `800 ${r * 0.17}px ui-monospace, Menlo, monospace`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33'][d / 30], 0, 0);
      ctx.restore();
    }
  }
  if (targetBearing !== null && targetBearing !== undefined) {
    const a = (targetBearing - 90) * Math.PI / 180;
    ctx.fillStyle = '#ffb84d';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95, 5 * S, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffb000';
  ctx.beginPath(); ctx.moveTo(x, y - r * 0.98); ctx.lineTo(x - r * 0.07, y - r * 0.8); ctx.lineTo(x + r * 0.07, y - r * 0.8); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffb000'; ctx.lineWidth = 3 * S;
  ctx.beginPath(); ctx.moveTo(x, y - r * 0.3); ctx.lineTo(x, y + r * 0.3); ctx.moveTo(x - r * 0.25, y - r * 0.05); ctx.lineTo(x + r * 0.25, y - r * 0.05); ctx.moveTo(x - r * 0.1, y + r * 0.25); ctx.lineTo(x + r * 0.1, y + r * 0.25); ctx.stroke();
  windowText(ctx, x, y + r * 0.12, r, String(Math.round(hdg) % 360).padStart(3, '0'), S);
}

function smallGauge(ctx, x, y, r, frac, label, text, warn, S) {
  bezel(ctx, x, y, r, S);
  const a0 = Math.PI * 0.8, a1 = Math.PI * 2.2;
  arcBand(ctx, x, y, r, a0, a0 + (a1 - a0) * 0.2, '#ff3b3b', S);
  arcBand(ctx, x, y, r, a0 + (a1 - a0) * 0.2, a1, '#2fd36a', S);
  caption(ctx, x, y - r * 0.15, r * 1.6, label);
  ctx.fillStyle = warn ? '#ff6a6a' : '#f2ead8';
  ctx.font = `800 ${r * 0.34}px ui-monospace, Menlo, monospace`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + r * 0.5);
  needle(ctx, x, y, r, a0 + (a1 - a0) * Math.max(0, Math.min(1, frac)), 0.85, warn ? '#ff6a6a' : '#ffffff', 3, S);
}
