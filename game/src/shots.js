// The ?shot= scenes behind the screenshots. Each starts a real mission, puts the aircraft where a
// player would be at that moment (or flies it there with the same flight model), runs the
// simulation forward and leaves the game in that state: nothing is drawn that play would not show.
import { createAircraft } from './flightModel.js';
import { headingOf, wrapAngle, clamp, add, scale, sub } from './mathx.js';
import { runwayLocal } from './terrain.js';

export function stageShot(name, game) {
  const scene = SCENES[name] || SCENES.cover;
  scene(game);
}

function place(game, opts) {
  const p = createAircraft(opts);
  const old = game.plane;
  p.fuel = opts.fuel ?? old.fuel;
  p.cargo = old.cargo;
  p.damage = { ...old.damage, ...(opts.damage || {}) };
  p.flaps = opts.flaps ?? 0;
  p.flapPos = p.flaps / 2;
  p.rpm = opts.throttle ?? 0.6;
  game.plane = p;
  game.input.setThrottle(opts.throttle ?? 0.6);
  game.rig.snap = true;
  return p;
}

const hold = (pitch, roll, throttle, flaps) => () => ({ pitch, roll, yaw: 0, throttle, brake: false, flaps });

const SCENES = {
  // Golden-hour gate run, six gates down, lined up on gate seven with Port Vell ahead.
  cover(game) {
    game.startMission(0);
    const m = game.mission;
    for (let i = 0; i < 6; i++) m.rings[i].state = 'hit';
    m.ringIndex = 6; m.ringsHit = 6;
    m.time = 141;
    const r = m.rings[6];
    const pos = add(sub(r.pos, scale(r.normal, 235)), [6, -21, 14]);
    place(game, { pos, heading: headingOf(r.normal) + 4, pitch: 2, bank: -17, speed: 52, throttle: 0.62, fuel: 54 });
    m.messages.push({ text: 'RING 6  +100', tone: 'good', t: m.time - 0.4 });
    game.simulate(1.0, hold(0.1, -0.03, 0.62));
  },

  // Dusk, cockpit view, short final into Cinder Field at the end of the ridge run.
  cockpit(game) {
    game.startMission(2);
    const m = game.mission;
    m.rings.forEach((r) => { r.state = 'hit'; });
    m.ringIndex = m.rings.length; m.ringsHit = m.rings.length; m.phase = 'land';
    m.time = 238;
    const rw = game.world.runways.find((x) => x.id === 'CF');
    const thr = add(rw.center, scale(rw.dir, rw.length / 2));
    const pos = add(thr, scale(rw.dir, 430));
    pos[1] = rw.elevation + 29;
    place(game, { pos, heading: (rw.heading + 180) % 360, pitch: -1.5, bank: 3, speed: 39, throttle: 0.32, fuel: 41, flaps: 1 });
    game.rig.mode = 'cockpit';
    game.simulate(0.9, hold(0.02, 0, 0.32));
  },

  // Squall line: low fuel, a coughing engine and a lightning-scarred left wing in the turbulence.
  storm(game) {
    game.startMission(3);
    const m = game.mission;
    m.time = 74;
    place(game, { pos: [6150, 470, 260], heading: 232, pitch: 3, bank: 24, speed: 49, throttle: 0.7, fuel: 17, damage: { engine: 0.34, wingL: 0.58 } });
    m.messages.push({ text: 'LIGHTNING STRIKE · L WING', tone: 'warn', t: m.time - 0.6 });
    game.lightningTimer = 30;
    game.simulate(1.0, hold(0.1, 0.12, 0.7));
    game.flash = 0.25;
  },

  // Lighthouse mail delivered, then a real landing on Port Vell 27 flown by the same model, stopped
  // on the runway with the debrief up.
  landing(game) {
    game.startMission(1);
    const m = game.mission;
    m.drop = { dist: 11.6, wet: false, pts: Math.round(500 * clamp(1 - (11.6 - 8) / 140, 0, 1)) };
    m.phase = 'land';
    m.time = 262;
    const rw = game.world.runways.find((x) => x.id === 'PV');
    const thr = add(rw.center, scale(rw.dir, rw.length / 2));
    const pos = add(thr, scale(rw.dir, 330));
    pos[1] = rw.elevation + 19;
    const plane = place(game, { pos, heading: 270, pitch: -2, speed: 33, throttle: 0.2, fuel: 38, flaps: 2 });
    plane.cargo = false;
    const autopilot = (g) => {
      const p = g.plane;
      if (p.onGround || g.mission.touchdown) return { pitch: -0.1, roll: 0, yaw: 0, throttle: 0, brake: p.groundSpeed < 30 };
      const { across } = runwayLocal(rw, p.pos[0], p.pos[2]);
      // A pilot's flare: hold a gentle descent, then ease the sink off near the ground, damped by
      // the pitch rate so the nose does not porpoise.
      const wantVs = p.agl > 9 ? -1.5 : -0.3 - p.agl * 0.06;
      const hdgErr = wrapAngle(270 - p.heading) + clamp(across * 0.8, -6, 6);
      return {
        pitch: clamp((wantVs - p.vs) * 0.25 - p.rates[0] * 2.0, -0.5, 0.8),
        roll: clamp(hdgErr * 0.06 - p.bank * 0.05, -0.5, 0.5),
        yaw: 0, throttle: p.agl > 4 ? 0.22 : 0, brake: false,
      };
    };
    for (let t = 0; t < 45 && !(m.result && game.mode === 'debrief'); t += 0.25) game.simulate(0.25, (g) => autopilot(g));
  },
};
