// Geometry for everything drawn in 3D, built as plain arrays the renderer uploads once: the
// Skimmer LK-3 bush plane (body and spinning propeller), target rings, runways with marking
// coordinates, the archipelago height mesh, trees, hangars, the lighthouse and the mail crate.
// Vertices are [x, y, z, r, g, b, glow]; normals come from screen derivatives in the shader.
import { terrainColor } from './terrain.js';
import { DEG } from './mathx.js';

export function buildAircraftGeometry() {
  const m = new MeshBuilder();
  const cream = [0.93, 0.9, 0.82], red = [0.82, 0.22, 0.16], dark = [0.16, 0.17, 0.2];
  const glass = [0.2, 0.33, 0.45], metal = [0.55, 0.56, 0.58], tire = [0.08, 0.08, 0.09];
  // Fuselage: cowl, cabin, tail cone (frusta along -z = forward).
  m.frustum(-3.35, -2.2, 0.9, 0.86, 1.12, 1.16, 0.08, 0.15, red);
  m.frustum(-2.2, 0.3, 1.12, 1.16, 1.16, 1.34, 0.15, 0.25, cream);
  m.frustum(0.3, 4.5, 1.16, 1.34, 0.24, 0.34, 0.25, 0.62, cream);
  m.frustum(0.3, 4.5, 1.18, 0.18, 0.26, 0.08, 0.02, 0.5, red);
  // Windows and windscreen.
  m.box([0, 0.72, -2.05], [1.0, 0.44, 0.12], glass, { pitch: 38 });
  m.box([-0.59, 0.52, -1.25], [0.04, 0.42, 1.2], glass);
  m.box([0.59, 0.52, -1.25], [0.04, 0.42, 1.2], glass);
  m.box([-0.53, 0.45, 0.05], [0.04, 0.34, 0.5], glass);
  m.box([0.53, 0.45, 0.05], [0.04, 0.34, 0.5], glass);
  // High wing with slight dihedral, red tips.
  for (const side of [-1, 1]) {
    m.box([side * 2.9, 0.98, -1.05], [5.2, 0.17, 1.6], cream, { roll: side * 2.5 });
    m.box([side * 5.65, 1.1, -1.05], [0.5, 0.18, 1.6], red, { roll: side * 2.5 });
    m.box([side * 3.1, 0.88, -0.32], [2.6, 0.06, 0.25], metal, { roll: side * 2.5 });
    m.strut([side * 0.55, -0.25, -1.1], [side * 2.7, 0.92, -1.25], 0.07, metal);
    m.strut([side * 0.55, -0.25, -0.9], [side * 2.7, 0.92, -0.55], 0.06, metal);
  }
  // Tail: stabiliser and fin.
  m.box([0, 0.62, 4.15], [3.6, 0.09, 0.95], cream);
  m.box([-1.65, 0.62, 4.2], [0.3, 0.1, 0.85], red);
  m.box([1.65, 0.62, 4.2], [0.3, 0.1, 0.85], red);
  m.fin([0, 0.66, 3.4], [0, 0.66, 4.6], [0, 2.05, 4.65], [0, 2.05, 4.15], 0.09, red);
  // Tricycle gear with tundra tyres.
  for (const side of [-1, 1]) {
    m.strut([side * 0.5, -0.45, 0.1], [side * 1.12, -1.12, 0.1], 0.08, dark);
    m.cylinder([side * 1.2, -1.12, 0.1], 'x', 0.38, 0.3, 10, tire);
    m.cylinder([side * 1.36, -1.12, 0.1], 'x', 0.18, 0.04, 8, metal);
  }
  m.strut([0, -0.35, -2.5], [0, -1.18, -2.55], 0.07, dark);
  m.cylinder([0, -1.2, -2.55], 'x', 0.3, 0.2, 10, tire);
  // Spinner, exhaust and beacon.
  m.cone([0, 0.12, -3.35], 'z-', 0.36, 0.55, 10, cream);
  m.box([0.35, -0.42, -2.6], [0.1, 0.1, 0.5], dark);
  m.box([0, 1.12, -0.6], [0.14, 0.1, 0.22], [1, 0.25, 0.2], {}, 0.9);
  // Navigation lights: red left, green right, white tail.
  m.box([-5.92, 1.1, -1.05], [0.1, 0.12, 0.3], [1, 0.15, 0.1], {}, 1);
  m.box([5.92, 1.1, -1.05], [0.1, 0.12, 0.3], [0.1, 1, 0.35], {}, 1);
  m.box([0, 2.1, 4.66], [0.1, 0.12, 0.12], [1, 1, 0.95], {}, 1);
  return m.finish();
}

export function buildPropellerGeometry() {
  const m = new MeshBuilder();
  const blade = [0.12, 0.12, 0.13], tip = [0.95, 0.78, 0.2];
  m.box([0, 0.78, 0], [0.16, 1.3, 0.06], blade, { roll: 8 });
  m.box([0, -0.78, 0], [0.16, 1.3, 0.06], blade, { roll: 8 });
  m.box([0, 1.36, 0], [0.17, 0.14, 0.07], tip);
  m.box([0, -1.36, 0], [0.17, 0.14, 0.07], tip);
  return m.finish();
}

export function buildRingGeometry() {
  const m = new MeshBuilder();
  const segU = 40, segV = 6, R = 1, r = 0.075;
  for (let i = 0; i < segU; i++) {
    for (let j = 0; j < segV; j++) {
      const p = (a, b) => {
        const u = (a / segU) * Math.PI * 2, v = (b / segV) * Math.PI * 2;
        return [(R + r * Math.cos(v)) * Math.cos(u), (R + r * Math.cos(v)) * Math.sin(u), r * Math.sin(v)];
      };
      const c = [1, 1, 1];
      m.tri(p(i, j), p(i + 1, j), p(i + 1, j + 1), c, 1);
      m.tri(p(i, j), p(i + 1, j + 1), p(i, j + 1), c, 1);
    }
  }
  // Four chevron markers on the rim so the ring reads as a gate even edge-on.
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 4;
    const cx = Math.cos(a) * 1.0, cy = Math.sin(a) * 1.0;
    m.box([cx, cy, 0], [0.16, 0.16, 0.22], [1, 1, 1], { roll: a / DEG }, 1);
  }
  return m.finish();
}

export function buildCrateGeometry() {
  const m = new MeshBuilder();
  m.box([0, 0, 0], [0.9, 0.7, 1.1], [0.62, 0.42, 0.22]);
  m.box([0, 0, 0], [0.94, 0.12, 1.14], [0.85, 0.2, 0.15]);
  m.box([0, 1.6, 0], [2.4, 0.05, 2.4], [0.95, 0.95, 0.92], {}, 0.2);
  m.strut([0.4, 0.3, 0.5], [1.1, 1.58, 1.1], 0.02, [0.9, 0.9, 0.9]);
  m.strut([-0.4, 0.3, 0.5], [-1.1, 1.58, 1.1], 0.02, [0.9, 0.9, 0.9]);
  m.strut([0.4, 0.3, -0.5], [1.1, 1.58, -1.1], 0.02, [0.9, 0.9, 0.9]);
  m.strut([-0.4, 0.3, -0.5], [-1.1, 1.58, -1.1], 0.02, [0.9, 0.9, 0.9]);
  return m.finish();
}

export function buildTerrainGeometry(world) {
  const { res, cell, half, heights } = world;
  const verts = new Float32Array(res * res * 7);
  for (let j = 0; j < res; j++) {
    for (let i = 0; i < res; i++) {
      const x = -half + i * cell, z = -half + j * cell;
      const h = heights[j * res + i];
      const hx = heights[j * res + Math.min(i + 1, res - 1)] - heights[j * res + Math.max(i - 1, 0)];
      const hz = heights[Math.min(j + 1, res - 1) * res + i] - heights[Math.max(j - 1, 0) * res + i];
      const slope = Math.hypot(hx, hz) / (2 * cell);
      const c = terrainColor(world, x, z, h, slope);
      const o = (j * res + i) * 7;
      verts[o] = x; verts[o + 1] = h; verts[o + 2] = z;
      verts[o + 3] = c[0]; verts[o + 4] = c[1]; verts[o + 5] = c[2]; verts[o + 6] = 0;
    }
  }
  const idx = new Uint32Array((res - 1) * (res - 1) * 6);
  let k = 0;
  for (let j = 0; j < res - 1; j++) {
    for (let i = 0; i < res - 1; i++) {
      const a = j * res + i, b = a + 1, c = a + res, d = c + 1;
      idx[k++] = a; idx[k++] = c; idx[k++] = b;
      idx[k++] = b; idx[k++] = c; idx[k++] = d;
    }
  }
  return { verts, indices: idx };
}

export function buildPropsGeometry(world) {
  const m = new MeshBuilder();
  for (const t of world.trees) {
    const s = t.s;
    if (t.kind === 0) {
      m.cylinder([t.x, t.y + 1.5 * s, t.z], 'y', 0.35 * s, 3 * s, 5, [0.36, 0.26, 0.18]);
      m.cone([t.x, t.y + 2.2 * s, t.z], 'y', 3.2 * s, 7 * s, 6, [0.17, 0.36, 0.17]);
      m.cone([t.x, t.y + 5.4 * s, t.z], 'y', 2.3 * s, 5.5 * s, 6, [0.22, 0.43, 0.2]);
    } else {
      m.cylinder([t.x, t.y + 2 * s, t.z], 'y', 0.4 * s, 4 * s, 5, [0.4, 0.3, 0.2]);
      m.box([t.x, t.y + 5.6 * s, t.z], [5.5 * s, 4.2 * s, 5.5 * s], [0.32, 0.5, 0.22], { yaw: t.x * 7 });
    }
  }
  for (const b of world.buildings) {
    const [x, y, z] = b.pos;
    if (b.kind === 'apron') m.box([x, y + 0.08, z], [b.w, 0.3, b.d],[0.42, 0.43, 0.44], { yaw: -b.heading + 90 });
    if (b.kind === 'hangar') {
      m.box([x, y + b.h / 2, z], [b.d, b.h, b.w], [0.82, 0.82, 0.8], { yaw: -b.heading + 90 });
      m.roof([x, y + b.h, z], b.d, b.w, b.h * 0.35, b.color, -b.heading + 90);
      m.box([x - Math.cos(b.heading * DEG) * 0.1, y + b.h * 0.4, z], [b.d * 0.5, b.h * 0.8, b.w + 0.2], [0.25, 0.27, 0.3], { yaw: -b.heading + 90 });
    }
    if (b.kind === 'house') {
      m.box([x, y + b.h / 2, z], [b.d, b.h, b.w], [0.92, 0.88, 0.8], { yaw: -b.heading + 90 });
      m.roof([x, y + b.h, z], b.d, b.w, b.h * 0.6, b.color, -b.heading + 90);
    }
    if (b.kind === 'tower') {
      m.box([x, y + 7, z], [4, 14, 4], [0.85, 0.84, 0.8]);
      m.box([x, y + 15.5, z], [6, 3, 6], [0.2, 0.32, 0.42], {}, 0.15);
      m.box([x, y + 17.3, z], [6.6, 0.6, 6.6], [0.75, 0.25, 0.2]);
    }
    if (b.kind === 'windsock') {
      m.cylinder([x, y + 4, z], 'y', 0.12, 8, 5, [0.85, 0.85, 0.85]);
      m.box([x + 1.4, y + 7.6, z], [2.8, 0.7, 0.7], [1, 0.45, 0.1], {}, 0.25);
    }
    if (b.kind === 'lighthouse') {
      for (let k = 0; k < 6; k++) {
        m.cylinder([x, y + 3 + k * 5, z], 'y', 3.2 - k * 0.25, 5, 10, k % 2 ? [0.82, 0.18, 0.15] : [0.95, 0.94, 0.9]);
      }
      m.cylinder([x, y + 32.5, z], 'y', 2.2, 3, 10, [1, 0.92, 0.6], 1);
      m.cone([x, y + 34, z], 'y', 2.8, 3, 10, [0.2, 0.2, 0.22]);
      m.box([x + 6, y + 2, z + 4], [6, 4, 5], [0.92, 0.9, 0.84]);
      m.roof([x + 6, y + 4, z + 4], 6, 5, 2, [0.75, 0.25, 0.2], 0);
    }
    if (b.kind === 'pad') {
      m.disc([x, y + 0.35, z], 32, 24, [0.95, 0.95, 0.92], 0.2);
      m.disc([x, y + 0.4, z], 24, 24, [0.85, 0.2, 0.15], 0.25);
      m.disc([x, y + 0.45, z], 15, 24, [0.95, 0.95, 0.92], 0.2);
      m.disc([x, y + 0.5, z], 7, 24, [0.85, 0.2, 0.15], 0.3);
    }
  }
  return m.finish();
}

// Runway strips: [x, y, z, across, along, halfWidth, length] per vertex; the shader paints marks.
export function buildRunwayGeometry(world) {
  const out = [];
  for (const rw of world.runways) {
    const hw = rw.width / 2, hl = rw.length / 2;
    const corner = (a, c) => [rw.x + rw.dir[0] * a + rw.right[0] * c, rw.elevation + 0.18, rw.z + rw.dir[2] * a + rw.right[2] * c, c, a + hl, hw, rw.length];
    const p = [corner(-hl, -hw - 3), corner(hl, -hw - 3), corner(hl, hw + 3), corner(-hl, hw + 3)];
    for (const i of [0, 1, 2, 0, 2, 3]) out.push(...p[i]);
  }
  return new Float32Array(out);
}

export class MeshBuilder {
  constructor() { this.data = []; }
  tri(a, b, c, color, glow = 0) {
    for (const p of [a, b, c]) this.data.push(p[0], p[1], p[2], color[0], color[1], color[2], glow);
  }
  quad(a, b, c, d, color, glow) { this.tri(a, b, c, color, glow); this.tri(a, c, d, color, glow); }
  finish() { return new Float32Array(this.data); }

  // Axis-aligned box rotated by yaw/pitch/roll (degrees) about its centre.
  box(center, size, color, rot = {}, glow = 0) {
    const [sx, sy, sz] = size.map((v) => v / 2);
    const tf = rotator(rot);
    const v = [[-sx, -sy, -sz], [sx, -sy, -sz], [sx, sy, -sz], [-sx, sy, -sz], [-sx, -sy, sz], [sx, -sy, sz], [sx, sy, sz], [-sx, sy, sz]]
      .map((p) => { const r = tf(p); return [r[0] + center[0], r[1] + center[1], r[2] + center[2]]; });
    const faces = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]];
    for (const f of faces) this.quad(v[f[0]], v[f[1]], v[f[2]], v[f[3]], color, glow);
  }

  // A frustum along z from z0 to z1, widths/heights at each end and centre heights y0, y1.
  frustum(z0, z1, w0, h0, w1, h1, y0, y1, color) {
    const ring = (z, w, h, y) => [[-w / 2, y - h / 2, z], [w / 2, y - h / 2, z], [w / 2, y + h / 2, z], [-w / 2, y + h / 2, z]];
    const a = ring(z0, w0, h0, y0), b = ring(z1, w1, h1, y1);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(a[i], a[j], b[j], b[i], color);
    }
    this.quad(a[3], a[2], a[1], a[0], color);
    this.quad(b[0], b[1], b[2], b[3], color);
  }

  strut(p0, p1, r, color) {
    const d = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
    const len = Math.hypot(d[0], d[1], d[2]);
    const f = [d[0] / len, d[1] / len, d[2] / len];
    const up = Math.abs(f[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const s = norm(crossv(f, up)), t = crossv(s, f);
    const pts = (p) => [0, 1, 2, 3].map((k) => {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      return [p[0] + (s[0] * Math.cos(a) + t[0] * Math.sin(a)) * r, p[1] + (s[1] * Math.cos(a) + t[1] * Math.sin(a)) * r, p[2] + (s[2] * Math.cos(a) + t[2] * Math.sin(a)) * r];
    });
    const a = pts(p0), b = pts(p1);
    for (let i = 0; i < 4; i++) this.quad(a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i], color);
  }

  fin(a, b, c, d, thick, color) {
    const o = thick / 2;
    const L = [a, b, c, d].map((p) => [p[0] - o, p[1], p[2]]), R = [a, b, c, d].map((p) => [p[0] + o, p[1], p[2]]);
    this.quad(L[0], L[1], L[2], L[3], color);
    this.quad(R[3], R[2], R[1], R[0], color);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(L[i], R[i], R[j], L[j], color); }
  }

  cylinder(center, axis, r, len, seg, color, glow = 0) {
    const pt = (a, h) => {
      const c = Math.cos(a) * r, s = Math.sin(a) * r;
      if (axis === 'x') return [center[0] + h, center[1] + c, center[2] + s];
      if (axis === 'z') return [center[0] + c, center[1] + s, center[2] + h];
      return [center[0] + c, center[1] + h, center[2] + s];
    };
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      this.quad(pt(a0, -len / 2), pt(a1, -len / 2), pt(a1, len / 2), pt(a0, len / 2), color, glow);
      this.tri(pt(a0, len / 2), pt(a1, len / 2), axis === 'x' ? [center[0] + len / 2, center[1], center[2]] : axis === 'z' ? [center[0], center[1], center[2] + len / 2] : [center[0], center[1] + len / 2, center[2]], color, glow);
      this.tri(pt(a1, -len / 2), pt(a0, -len / 2), axis === 'x' ? [center[0] - len / 2, center[1], center[2]] : axis === 'z' ? [center[0], center[1], center[2] - len / 2] : [center[0], center[1] - len / 2, center[2]], color, glow);
    }
  }

  cone(base, axis, r, h, seg, color) {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      let p0, p1, tip;
      if (axis === 'z-') {
        p0 = [base[0] + Math.cos(a0) * r, base[1] + Math.sin(a0) * r, base[2]];
        p1 = [base[0] + Math.cos(a1) * r, base[1] + Math.sin(a1) * r, base[2]];
        tip = [base[0], base[1], base[2] - h];
      } else {
        p0 = [base[0] + Math.cos(a0) * r, base[1], base[2] + Math.sin(a0) * r];
        p1 = [base[0] + Math.cos(a1) * r, base[1], base[2] + Math.sin(a1) * r];
        tip = [base[0], base[1] + h, base[2]];
      }
      this.tri(p0, p1, tip, color);
      this.tri(p1, p0, base, color);
    }
  }

  disc(center, r, seg, color, glow = 0) {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      this.tri(center, [center[0] + Math.cos(a1) * r, center[1], center[2] + Math.sin(a1) * r], [center[0] + Math.cos(a0) * r, center[1], center[2] + Math.sin(a0) * r], color, glow);
    }
  }

  roof(base, d, w, h, color, yawDeg) {
    const tf = rotator({ yaw: yawDeg });
    const P = (x, y, z) => { const r = tf([x, y, z]); return [r[0] + base[0], r[1] + base[1], r[2] + base[2]]; };
    const a = P(-d / 2 - 0.3, 0, -w / 2 - 0.3), b = P(d / 2 + 0.3, 0, -w / 2 - 0.3), c = P(d / 2 + 0.3, 0, w / 2 + 0.3), e = P(-d / 2 - 0.3, 0, w / 2 + 0.3);
    const r0 = P(0, h, -w / 2 - 0.3), r1 = P(0, h, w / 2 + 0.3);
    this.quad(a, r0, r1, e, color);
    this.quad(b, c, r1, r0, color);
    this.tri(a, b, r0, color);
    this.tri(c, e, r1, color);
  }
}

function rotator({ yaw = 0, pitch = 0, roll = 0 }) {
  const cy = Math.cos(yaw * DEG), sy = Math.sin(yaw * DEG);
  const cp = Math.cos(pitch * DEG), sp = Math.sin(pitch * DEG);
  const cr = Math.cos(roll * DEG), sr = Math.sin(roll * DEG);
  return (p) => {
    let [x, y, z] = p;
    [x, y] = [x * cr - y * sr, x * sr + y * cr];
    [y, z] = [y * cp - z * sp, y * sp + z * cp];
    [x, z] = [x * cy + z * sy, -x * sy + z * cy];
    return [x, y, z];
  };
}

function crossv(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
