// Missions and their rules: ring courses, a timed ridge run, a mail drop with a parachute crate,
// a storm diversion on low fuel and a free flight. Each mission tracks its phase, the next target
// for the HUD, the messages it flashes, and the debrief score when the aircraft stops or crashes.
import { quatFromHeadingPitchBank, headingOf, pitchOfDir, sub, normalize, dot, length, add, scale, clamp, DEG } from './mathx.js';
import { touchdownFromThreshold, gradeLanding } from './landing.js';
import { runwayUnder } from './terrain.js';
import { hullIntegrity } from './fuelDamage.js';

export function createMission(def, world) {
  const m = { def, phase: def.kind === 'drop' ? 'drop' : def.rings ? 'rings' : 'land', time: 0, rings: [], ringIndex: 0, ringsHit: 0, ringsMissed: 0, crate: null, drop: null, touchdown: null, result: null, messages: [], prevSide: null };
  if (def.rings) {
    const pts = def.rings.map(([x, z, alt]) => [x, Math.max(alt, world.heightAt(x, z) + 45), z]);
    pts.forEach((p, i) => {
      const next = pts[i + 1], prev = pts[i - 1];
      const n = normalize(next ? sub(next, p) : sub(p, prev));
      m.rings.push({ pos: p, normal: n, radius: def.ringRadius || 18, q: quatFromHeadingPitchBank(headingOf(n), pitchOfDir(n), 0), state: 'pending' });
    });
  }
  m.landRunway = def.landAt ? world.runways.find((r) => r.id === def.landAt) : null;
  return m;
}

export function updateMission(m, plane, world, wind, dt) {
  if (m.result) return;
  m.time += dt;
  if (m.phase === 'rings') checkRings(m, plane);
  if (m.crate) stepCrate(m, world, wind, dt);
  if (m.touchdown && plane.onGround && plane.groundSpeed < 1.2) finishLanding(m, plane, world);
  if (plane.fuel <= 0 && !m.fuelOutSaid) { m.fuelOutSaid = true; say(m, 'ENGINE OUT · GLIDE TO LAND', 'warn'); }
}

function checkRings(m, plane) {
  const ring = m.rings[m.ringIndex];
  if (!ring) return;
  const rel = sub(plane.pos, ring.pos);
  const side = dot(rel, ring.normal);
  if (m.prevSide !== null && m.prevSide < 0 && side >= 0) {
    const lateral = length(sub(rel, scale(ring.normal, side)));
    if (lateral <= ring.radius) { ring.state = 'hit'; m.ringsHit++; say(m, 'RING ' + (m.ringIndex + 1) + '  +100', 'good'); }
    else { ring.state = 'missed'; m.ringsMissed++; say(m, 'MISSED RING ' + (m.ringIndex + 1), 'warn'); }
    advanceRing(m);
    return;
  }
  // Skipping past a gate by flying through the next one counts the skipped gate as missed.
  const next = m.rings[m.ringIndex + 1];
  if (next) {
    const relN = sub(plane.pos, next.pos);
    const sideN = dot(relN, next.normal);
    if (Math.abs(sideN) < 30 && length(sub(relN, scale(next.normal, sideN))) < next.radius && side > 0) {
      ring.state = 'missed'; m.ringsMissed++;
      say(m, 'MISSED RING ' + (m.ringIndex + 1), 'warn');
      advanceRing(m);
      return;
    }
  }
  m.prevSide = side;
}

function advanceRing(m) {
  m.ringIndex++;
  m.prevSide = null;
  if (m.ringIndex >= m.rings.length) {
    m.phase = 'land';
    say(m, m.def.kind === 'timed' ? 'COURSE DONE · LAND AT ' + m.landRunway.name : 'ALL GATES · LAND AT ' + m.landRunway.name, 'good');
  }
}

export function dropCargo(m, plane) {
  if (m.phase !== 'drop' || m.crate) return false;
  m.crate = { pos: add(plane.pos, [0, -1.8, 0]), vel: plane.vel.slice(), q: plane.q.slice(), age: 0, landed: false };
  plane.cargo = false;
  say(m, 'MAIL AWAY', 'info');
  return true;
}

function stepCrate(m, world, wind, dt) {
  const c = m.crate;
  if (c.landed) return;
  c.age += dt;
  const chute = c.age > 1.2;
  const drag = chute ? 0.9 : 0.05;
  const rel = sub(c.vel, wind);
  c.vel = add(c.vel, scale(rel, -drag * dt));
  c.vel[1] -= 9.81 * dt;
  c.pos = add(c.pos, scale(c.vel, dt));
  const h = Math.max(world.heightAt(c.pos[0], c.pos[2]), 0);
  if (c.pos[1] <= h + 0.35) {
    c.pos[1] = h + 0.35;
    c.landed = true;
    const pad = world.dropPad;
    const dist = Math.hypot(c.pos[0] - pad[0], c.pos[2] - pad[2]);
    const wet = world.heightAt(c.pos[0], c.pos[2]) < 0.3;
    m.drop = { dist, wet, pts: wet ? 0 : Math.round(500 * clamp(1 - (dist - 8) / 140, 0, 1)) };
    say(m, wet ? 'MAIL LOST AT SEA' : 'MAIL DOWN ' + Math.round(dist) + ' m FROM PAD  +' + m.drop.pts, wet ? 'warn' : 'good');
    m.phase = 'land';
    m.landRunway = m.landRunway || world.runways[0];
  }
}

export function missionTouchdown(m, td, plane) {
  if (m.result) return;
  if (td.runway) td.fromThreshold = touchdownFromThreshold(td, plane.heading);
  m.touchdown = td;
  say(m, 'TOUCHDOWN  ' + Math.round(td.fpm) + ' FPM', td.fpm < 400 ? 'good' : 'warn');
}

export function missionLiftoff(m) {
  if (m.touchdown && !m.result) say(m, 'TOUCH AND GO', 'info');
  m.touchdown = null;
}

export function missionCrash(m, plane, reason) {
  if (m.result) return;
  m.result = { crashed: true, reason, letter: 'F', total: 0, lines: [{ label: 'CAUSE', value: reason }], landing: null, time: m.time, fuel: plane.fuel, hull: hullIntegrity(plane) };
}

function finishLanding(m, plane, world) {
  const td = m.touchdown;
  const on = runwayUnder(world, plane.pos[0], plane.pos[2], 0);
  const landing = gradeLanding(td, { stopped: true, stoppedOnRunway: !!on });
  const lines = [];
  let total = 0, max = 0;
  if (m.rings.length) {
    total += m.ringsHit * 100; max += m.rings.length * 100;
    lines.push({ label: 'GATES', value: m.ringsHit + '/' + m.rings.length, pts: m.ringsHit * 100 });
  }
  if (m.def.kind === 'drop') {
    const pts = m.drop ? m.drop.pts : 0;
    total += pts; max += 500;
    lines.push({ label: 'MAIL DROP', value: m.drop ? (m.drop.wet ? 'LOST' : Math.round(m.drop.dist) + ' m') : 'NOT DROPPED', pts });
  }
  if (m.def.timeLimit) {
    const spare = m.def.timeLimit - m.time;
    const pts = Math.round(spare > 0 ? spare * 3 : spare * 4);
    total += pts; max += 180;
    lines.push({ label: 'TIME', value: fmtTime(m.time) + ' / ' + fmtTime(m.def.timeLimit), pts });
  }
  const wrongField = m.landRunway && td.runway && td.runway.id !== m.landRunway.id;
  const offField = !td.runway;
  let landPts = landing.score;
  if (wrongField) landPts = Math.round(landPts * 0.5);
  total += landPts; max += 1000;
  lines.push({ label: 'LANDING ' + landing.letter, value: td.runway ? td.runway.name + (wrongField ? ' (DIVERT)' : '') : 'OFF-FIELD', pts: landPts });
  const fuelPts = Math.round(plane.fuel * (m.def.kind === 'divert' ? 6 : 2));
  total += fuelPts; max += m.def.kind === 'divert' ? 150 : 120;
  const hull = hullIntegrity(plane);
  const hullPts = -Math.round((1 - hull) * 500);
  total += hullPts;
  lines.push({ label: 'FUEL LEFT', value: Math.round(plane.fuel) + '%', pts: fuelPts });
  lines.push({ label: 'HULL', value: Math.round(hull * 100) + '%', pts: hullPts });
  const ratio = clamp(total / max, 0, 1);
  const letter = offField ? 'D' : ratio >= 0.88 ? 'S' : ratio >= 0.76 ? 'A' : ratio >= 0.6 ? 'B' : ratio >= 0.42 ? 'C' : 'D';
  m.result = { crashed: false, letter, total, lines, landing, td, time: m.time, fuel: plane.fuel, hull };
  say(m, 'MISSION COMPLETE', 'good');
}

export function missionTarget(m, world, plane) {
  if (m.phase === 'rings') {
    const r = m.rings[m.ringIndex];
    return r ? { pos: r.pos, label: (m.def.kind === 'timed' ? 'GATE ' : 'RING ') + (m.ringIndex + 1) + '/' + m.rings.length, kind: 'ring' } : null;
  }
  if (m.phase === 'drop') return { pos: world.dropPad, label: 'DROP ZONE', kind: 'drop' };
  const rw = m.landRunway || nearestRunway(world, plane.pos);
  const ends = [-1, 1].map((s) => [rw.x + rw.dir[0] * s * rw.length / 2, rw.elevation, rw.z + rw.dir[2] * s * rw.length / 2]);
  const d0 = Math.hypot(ends[0][0] - plane.pos[0], ends[0][2] - plane.pos[2]);
  const d1 = Math.hypot(ends[1][0] - plane.pos[0], ends[1][2] - plane.pos[2]);
  const thr = d0 < d1 ? ends[0] : ends[1];
  const landHdg = d0 < d1 ? rw.heading : (rw.heading + 180) % 360;
  const num = String(Math.round(landHdg / 10) || 36).padStart(2, '0');
  return { pos: thr, label: rw.name + ' ' + num, kind: 'runway', runway: rw, landHeading: landHdg };
}

export function nearestRunway(world, pos) {
  let best = world.runways[0], bd = Infinity;
  for (const rw of world.runways) {
    const d = Math.hypot(rw.x - pos[0], rw.z - pos[2]);
    if (d < bd) { bd = d; best = rw; }
  }
  return best;
}

export function missionObjective(m) {
  if (m.result) return m.result.crashed ? 'MISSION FAILED' : 'MISSION COMPLETE';
  if (m.phase === 'rings') return (m.def.kind === 'timed' ? 'GATE ' : 'RING ') + Math.min(m.ringIndex + 1, m.rings.length) + '/' + m.rings.length;
  if (m.phase === 'drop') return 'DROP MAIL ON THE PAD [SPACE]';
  if (m.touchdown) return 'BRAKE TO A STOP [B]';
  return m.landRunway ? 'LAND · ' + m.landRunway.name : 'LAND AT ANY FIELD';
}

function say(m, text, tone) { m.messages.push({ text, tone, t: m.time }); }

export function fmtTime(s) {
  const a = Math.max(0, Math.floor(Math.abs(s)));
  return (s < 0 ? '-' : '') + Math.floor(a / 60) + ':' + String(a % 60).padStart(2, '0');
}

export const MISSIONS = [
  {
    id: 'harbor-gates', name: 'HARBOR GATES', kind: 'rings', atmosphere: 'golden',
    brief: 'Thread eight gates round Gull Key in the evening light, then land on Port Vell runway 27.',
    start: { pos: [3600, 300, -900], heading: 175, speed: 52, throttle: 0.62 }, fuel: 62,
    rings: [[3450, -100, 280], [3550, 850, 240], [4050, 1650, 200], [4850, 1900, 170], [5500, 1250, 170], [5000, 650, 160], [3800, 800, 130], [2400, 800, 95]],
    landAt: 'PV',
  },
  {
    id: 'lighthouse-mail', name: 'LIGHTHOUSE MAIL', kind: 'drop', atmosphere: 'noon',
    brief: 'Take off from Port Vell, drop the keeper\'s mail on the Beacon Rock pad, fly home and land.',
    start: { runway: 'PV', end: 1, heading: 270 }, fuel: 70, cargo: true, landAt: 'PV',
  },
  {
    id: 'ridge-run', name: 'RIDGE RUN', kind: 'timed', atmosphere: 'dusk',
    brief: 'Race the dusk through the Vell saddle and down the strait. Land at Cinder Field inside 5:00.',
    start: { pos: [300, 330, 300], heading: 355, speed: 55, throttle: 0.8 }, fuel: 85, timeLimit: 300,
    rings: [[150, -500, 300], [-20, -1150, 300], [-700, -2300, 230], [-2500, -1300, 220], [-2700, 1200, 200], [-1700, 3300, 170], [-1300, 5250, 140], [-2238, 5250, 100]],
    ringRadius: 22, landAt: 'CF',
  },
  {
    id: 'squall-divert', name: 'SQUALL DIVERT', kind: 'divert', atmosphere: 'storm',
    brief: 'Engine coughing, fuel at 24%, a squall line ahead. Pick a field and get her down.',
    start: { pos: [7600, 600, -1500], heading: 225, speed: 50, throttle: 0.55 }, fuel: 24, damage: { engine: 0.68 },
  },
  {
    id: 'free-flight', name: 'FREE FLIGHT', kind: 'free', atmosphere: 'noon',
    brief: 'No clock, no cargo. Tour the Vellmar Isles and land on any strip for a grade.',
    start: { runway: 'PV', end: -1, heading: 90 }, fuel: 100,
  },
];
