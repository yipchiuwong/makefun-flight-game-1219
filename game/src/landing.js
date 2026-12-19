// Touchdowns and their verdicts: what surface a wheel meets, whether a contact is a landing, a
// hard landing that bends the gear, or a crash (and which one), and the landing grade from sink
// rate, centreline offset, touchdown point and whether the aircraft stopped on the runway.
import { runwayUnder } from './terrain.js';
import { clamp } from './mathx.js';

export function judgeTouchdown(ev) {
  const fpm = ev.sink * 196.85;
  const res = { fpm, bank: ev.bank, pitch: ev.pitch, speedKt: ev.speed * 1.944, surface: ev.surface, runway: ev.ground.runway || null, crash: null, gearDamage: 0 };
  if (ev.surface === 'water') res.crash = 'DITCHED IN THE SEA';
  else if (ev.surface === 'rough') res.crash = 'CRASHED ON ROUGH GROUND';
  else if (fpm > 1250) res.crash = 'HARD IMPACT  ' + Math.round(fpm) + ' FPM';
  else if (Math.abs(ev.bank) > 22) res.crash = 'CARTWHEELED: BANK ' + Math.round(Math.abs(ev.bank)) + '°';
  else if (ev.pitch < -7) res.crash = 'NOSE GEAR COLLAPSE';
  else if (fpm > 650) res.gearDamage = clamp((fpm - 650) / 700, 0.1, 0.9);
  if (res.runway) {
    res.along = ev.ground.along;
    res.across = ev.ground.across;
  }
  return res;
}

export function surfaceAt(world, x, z) {
  const height = world.heightAt(x, z);
  const rw = runwayUnder(world, x, z, 3);
  if (rw) return { height: rw.runway.elevation + 0.18, surface: 'runway', runway: rw.runway, along: rw.along, across: rw.across };
  if (height < 0.4) return { height: 0, surface: 'water' };
  const slope = world.slopeAt(x, z);
  return { height, surface: slope > 0.22 ? 'rough' : 'grass' };
}

// Touchdown point measured from the threshold the aircraft crossed, by its direction of travel.
export function touchdownFromThreshold(td, headingDeg) {
  const rw = td.runway;
  const dirDot = Math.sin(headingDeg * Math.PI / 180) * rw.dir[0] - Math.cos(headingDeg * Math.PI / 180) * rw.dir[2];
  const along = dirDot >= 0 ? td.along : -td.along;
  return along + rw.length / 2;
}

export function gradeLanding(td, rollout) {
  if (!td || td.crash) return { score: 0, letter: '—', items: [] };
  const items = [];
  const sinkPts = Math.round(400 * clamp(1 - (td.fpm - 120) / 700, 0, 1));
  items.push({ label: 'SINK RATE', value: Math.round(td.fpm) + ' fpm', pts: sinkPts, max: 400 });
  if (td.runway) {
    const off = Math.abs(td.across);
    const linePts = Math.round(300 * clamp(1 - (off - 1.5) / (td.runway.width / 2 - 1.5), 0, 1));
    items.push({ label: 'CENTRELINE', value: off.toFixed(1) + ' m', pts: linePts, max: 300 });
    const fromThr = td.fromThreshold;
    const zone = fromThr < 60 ? clamp(fromThr / 60, 0, 1) : fromThr <= 450 ? 1 : clamp(1 - (fromThr - 450) / 350, 0, 1);
    items.push({ label: 'TOUCHDOWN', value: Math.round(fromThr) + ' m', pts: Math.round(200 * zone), max: 200 });
  } else {
    items.push({ label: 'FIELD', value: 'OFF-RUNWAY', pts: 60, max: 500 });
  }
  const stopPts = rollout.stoppedOnRunway ? 100 : rollout.stopped ? 40 : 0;
  items.push({ label: 'ROLLOUT', value: rollout.stoppedOnRunway ? 'ON RUNWAY' : rollout.stopped ? 'OFF RUNWAY' : '—', pts: stopPts, max: 100 });
  const score = items.reduce((s, it) => s + it.pts, 0);
  return { score, letter: letterFor(score), items };
}

export function letterFor(score) {
  if (score >= 900) return 'S';
  if (score >= 780) return 'A';
  if (score >= 620) return 'B';
  if (score >= 450) return 'C';
  return 'D';
}
