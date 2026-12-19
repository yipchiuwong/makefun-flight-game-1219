// The Vellmar archipelago: a seeded height field of five islands and their islets, three runways
// cut flat into it, a lighthouse rock for mail drops, and the trees, hangars and houses placed on
// the land. Physics and rendering both read heights from the same triangles.
import { createNoise2, createRng, smoothstep, clamp, lerp, DEG } from './mathx.js';

export function buildArchipelago(seed = 7) {
  const noise = createNoise2(seed);
  const size = 16000;
  const res = 401;
  const cell = size / (res - 1);
  const half = size / 2;

  const islands = [
    { name: 'VELL', x: 0, z: 0, rx: 2900, rz: 2200, rot: 15, plateau: 22, hills: 70 },
    { name: 'GULL KEY', x: 4700, z: 1700, rx: 950, rz: 520, rot: -25, plateau: 9, hills: 14 },
    { name: 'BEACON ROCK', x: -3600, z: -3400, rx: 330, rz: 270, rot: 30, plateau: 12, hills: 10 },
    { name: 'CINDER ISLE', x: -4300, z: 3900, rx: 1700, rz: 1450, rot: -10, plateau: 16, hills: 40 },
    { name: 'SKERRY', x: 2600, z: -3600, rx: 420, rz: 260, rot: 50, plateau: 8, hills: 25 },
    { name: 'TWIN SKERRY', x: -1400, z: 3700, rx: 360, rz: 230, rot: -40, plateau: 7, hills: 20 },
    { name: 'OUTER CAY', x: 5600, z: -2200, rx: 520, rz: 330, rot: 10, plateau: 8, hills: 22 },
    { name: 'SOUTH CAY', x: 1900, z: 4100, rx: 300, rz: 220, rot: 0, plateau: 6, hills: 12 },
  ];
  const peaks = [
    { x: -700, z: -900, r: 950, h: 560 },
    { x: 650, z: -1350, r: 720, h: 430 },
    { x: -1700, z: -200, r: 650, h: 250 },
    { x: 1500, z: -500, r: 520, h: 150 },
    { x: -4700, z: 3500, r: 760, h: 820, crater: 0.32 },
    { x: 2600, z: -3600, r: 260, h: 70 },
  ];
  const runways = [
    { id: 'PV', name: 'PORT VELL', x: 300, z: 800, heading: 90, length: 1000, width: 30 },
    { id: 'GK', name: 'GULL KEY', x: 4700, z: 1700, heading: 65, length: 650, width: 22 },
    { id: 'CF', name: 'CINDER FIELD', x: -3450, z: 4550, heading: 120, length: 800, width: 26 },
  ];

  function islandShape(isl, x, z) {
    const dx = x - isl.x, dz = z - isl.z;
    const c = Math.cos(isl.rot * DEG), s = Math.sin(isl.rot * DEG);
    const lx = (dx * c + dz * s) / isl.rx, lz = (-dx * s + dz * c) / isl.rz;
    const wobble = 1 + 0.5 * (noise.fbm(x / 650 + isl.x * 0.001, z / 650, 4) - 0.5);
    return 1 - Math.hypot(lx, lz) * wobble;
  }

  function naturalHeight(x, z) {
    let h = -42 + 14 * noise.fbm(x / 1500, z / 1500, 3);
    let land = 0;
    for (const isl of islands) {
      const c = islandShape(isl, x, z);
      if (c < -0.35) continue;
      const shore = smoothstep(-0.12, 0.3, c);
      let ih = -32 + (32 + isl.plateau) * shore;
      const inland = smoothstep(0.08, 0.45, c);
      ih += isl.hills * (noise.fbm(x / 520, z / 520, 4) - 0.38) * inland;
      if (ih > h) h = ih;
      land = Math.max(land, inland);
    }
    for (const p of peaks) {
      const d2 = ((x - p.x) ** 2 + (z - p.z) ** 2) / (p.r * p.r);
      if (d2 > 6) continue;
      let bump = p.h * Math.exp(-d2 * 2.4) * (0.72 + 0.5 * noise.ridge(x / 420, z / 420, 4));
      if (p.crater) bump -= p.h * 0.35 * Math.exp(-d2 / (p.crater * p.crater) * 2.0);
      h += bump * Math.max(land, 0.25);
    }
    return h;
  }

  for (const rw of runways) {
    rw.dir = [Math.sin(rw.heading * DEG), 0, -Math.cos(rw.heading * DEG)];
    rw.right = [-rw.dir[2], 0, rw.dir[0]];
    rw.elevation = Math.max(4, naturalHeight(rw.x, rw.z));
    rw.center = [rw.x, rw.elevation, rw.z];
  }

  const heights = new Float32Array(res * res);
  for (let j = 0; j < res; j++) {
    for (let i = 0; i < res; i++) {
      const x = -half + i * cell, z = -half + j * cell;
      let h = naturalHeight(x, z);
      for (const rw of runways) {
        const { along, across } = runwayLocal(rw, x, z);
        const outA = Math.max(0, Math.abs(along) - (rw.length / 2 + 70));
        const outC = Math.max(0, Math.abs(across) - (rw.width / 2 + 45));
        const out = Math.hypot(outA, outC);
        const w = 1 - smoothstep(0, 160, out);
        if (w > 0) h = lerp(h, rw.elevation, w);
      }
      heights[j * res + i] = h;
    }
  }

  // Same triangle split as the mesh: diagonal from (i+1, j) to (i, j+1).
  function heightAt(x, z) {
    const gx = clamp((x + half) / cell, 0, res - 1.001);
    const gz = clamp((z + half) / cell, 0, res - 1.001);
    const i = Math.floor(gx), j = Math.floor(gz);
    const fx = gx - i, fz = gz - j;
    const h00 = heights[j * res + i], h10 = heights[j * res + i + 1];
    const h01 = heights[(j + 1) * res + i], h11 = heights[(j + 1) * res + i + 1];
    if (fx + fz < 1) return h00 + (h10 - h00) * fx + (h01 - h00) * fz;
    return h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
  }

  function slopeAt(x, z) {
    const e = cell * 0.5;
    const dx = heightAt(x + e, z) - heightAt(x - e, z);
    const dz = heightAt(x, z + e) - heightAt(x, z - e);
    return Math.hypot(dx, dz) / (2 * e);
  }

  const beacon = islands[2];
  const lighthouse = [beacon.x + 40, heightAt(beacon.x + 40, beacon.z - 30), beacon.z - 30];
  const dropPad = [beacon.x - 70, heightAt(beacon.x - 70, beacon.z + 40), beacon.z + 40];

  const world = { size, res, cell, half, heights, islands, runways, noise, heightAt, slopeAt, lighthouse, dropPad };
  world.trees = scatterTrees(world, seed);
  world.buildings = placeBuildings(world);
  return world;
}

export function runwayLocal(rw, x, z) {
  const dx = x - rw.x, dz = z - rw.z;
  return { along: dx * rw.dir[0] + dz * rw.dir[2], across: dx * rw.right[0] + dz * rw.right[2] };
}

export function runwayUnder(world, x, z, margin = 0) {
  for (const rw of world.runways) {
    const { along, across } = runwayLocal(rw, x, z);
    if (Math.abs(along) <= rw.length / 2 + margin && Math.abs(across) <= rw.width / 2 + margin) return { runway: rw, along, across };
  }
  return null;
}

export function terrainColor(world, x, z, h, slope) {
  const n = world.noise;
  const v = n.fbm(x / 180, z / 180, 3);
  const v2 = n(x / 40, z / 40);
  if (h < -1.5) {
    const t = smoothstep(-34, -2, h);
    return mixc([0.05, 0.2, 0.28], [0.32, 0.6, 0.56], t);
  }
  if (h < 2.2) return mixc([0.72, 0.66, 0.5], [0.86, 0.8, 0.6], smoothstep(-1.5, 2.2, h));
  if (h < 5 + v * 4) return mixc([0.88, 0.81, 0.6], [0.8, 0.76, 0.52], v2);
  const volcanic = Math.exp(-(((x + 4700) ** 2 + (z - 3500) ** 2) / (900 * 900)));
  let c;
  if (slope > 0.75 || h > 420 + v * 80) c = mixc([0.42, 0.39, 0.36], [0.55, 0.51, 0.46], v2);
  else {
    const forest = smoothstep(0.52, 0.62, v) * (1 - smoothstep(260, 360, h));
    const grass = mixc([0.46, 0.6, 0.26], [0.62, 0.64, 0.33], smoothstep(0.3, 0.7, n.fbm(x / 600, z / 600, 2)));
    c = mixc(grass, [0.2, 0.37, 0.17], forest);
    c = mixc(c, [0.47, 0.44, 0.38], smoothstep(0.45, 0.75, slope));
    c = mixc(c, mixc(c, [0.9, 0.95, 0.85], 0.1), v2 * 0.6);
  }
  if (volcanic > 0.05) c = mixc(c, mixc([0.24, 0.21, 0.21], [0.38, 0.33, 0.3], v2), smoothstep(0.05, 0.5, volcanic) * smoothstep(30, 120, h));
  return c;
}

function mixc(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function scatterTrees(world, seed) {
  const rng = createRng(seed * 31 + 5);
  const trees = [];
  for (let tries = 0; tries < 26000 && trees.length < 3400; tries++) {
    const x = (rng() - 0.5) * world.size * 0.9, z = (rng() - 0.5) * world.size * 0.9;
    const h = world.heightAt(x, z);
    if (h < 7 || h > 330) continue;
    if (world.slopeAt(x, z) > 0.55) continue;
    if (runwayUnder(world, x, z, 90)) continue;
    const forest = world.noise.fbm(x / 180, z / 180, 3);
    if (forest < 0.47 && rng() > 0.08) continue;
    trees.push({ x, y: h, z, s: 0.7 + rng() * 0.8, kind: h > 160 || rng() < 0.6 ? 0 : 1 });
  }
  return trees;
}

function placeBuildings(world) {
  const list = [];
  const pv = world.runways[0];
  const at = (rw, along, across) => {
    const x = rw.x + rw.dir[0] * along + rw.right[0] * across;
    const z = rw.z + rw.dir[2] * along + rw.right[2] * across;
    return [x, world.heightAt(x, z), z];
  };
  // Port Vell: two hangars, a tower and an apron on the south side of the runway.
  list.push({ kind: 'apron', pos: at(pv, -150, 70), w: 260, d: 70, heading: pv.heading });
  list.push({ kind: 'hangar', pos: at(pv, -230, 95), w: 34, d: 26, h: 11, heading: pv.heading, color: [0.72, 0.3, 0.22] });
  list.push({ kind: 'hangar', pos: at(pv, -180, 95), w: 30, d: 24, h: 10, heading: pv.heading, color: [0.36, 0.48, 0.6] });
  list.push({ kind: 'tower', pos: at(pv, -90, 92), heading: pv.heading });
  list.push({ kind: 'windsock', pos: at(pv, 380, 40), heading: pv.heading });
  const rng = createRng(99);
  for (let k = 0; k < 16; k++) {
    const p = at(pv, -420 + rng() * 520, 200 + rng() * 260);
    if (p[1] < 5) continue;
    list.push({ kind: 'house', pos: p, w: 8 + rng() * 6, d: 7 + rng() * 5, h: 5 + rng() * 3, heading: pv.heading + (rng() - 0.5) * 30, color: rng() < 0.5 ? [0.78, 0.33, 0.24] : [0.3, 0.42, 0.52] });
  }
  const gk = world.runways[1];
  list.push({ kind: 'hangar', pos: at(gk, -120, 45), w: 22, d: 18, h: 8, heading: gk.heading, color: [0.85, 0.7, 0.3] });
  list.push({ kind: 'windsock', pos: at(gk, 200, 25), heading: gk.heading });
  const cf = world.runways[2];
  list.push({ kind: 'hangar', pos: at(cf, -200, 50), w: 26, d: 20, h: 9, heading: cf.heading, color: [0.55, 0.55, 0.52] });
  list.push({ kind: 'windsock', pos: at(cf, 260, 30), heading: cf.heading });
  list.push({ kind: 'lighthouse', pos: world.lighthouse });
  list.push({ kind: 'pad', pos: world.dropPad });
  return list;
}
