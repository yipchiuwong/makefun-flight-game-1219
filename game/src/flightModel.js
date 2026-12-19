// Flight model of the Skimmer LK-3: lift with a stall break, induced and flap drag, propeller
// thrust that fades with speed, control authority that grows with dynamic pressure, weathervane
// and dihedral stability, and tricycle-gear ground handling with brakes and nosewheel steering.
// Units are metres, seconds, kilograms and radians; body axes are right +x, up +y, forward -z.
import { add, scale, dot, cross, normalize, length, quatMul, quatAxisAngle, quatNormalize, quatRotate, bodyAxes, headingOf, quatFromHeadingPitchBank, clamp, smoothstep, DEG } from './mathx.js';

export const AIRFRAME = {
  emptyMass: 830, payload: 180, fuelMassPerPercent: 0.8,
  wingArea: 16.2, cl0: 0.28, clAlpha: 5.2, alphaStall: 15.5 * DEG,
  cd0: 0.031, induced: 0.052, thrustMax: 4400, vne: 82, stallKt: 50,
  wheels: [[0, -1.5, -2.55], [-1.2, -1.5, 0.1], [1.2, -1.5, 0.1]],
  wingtips: [[-5.9, 1.05, -1.05], [5.9, 1.05, -1.05]],
  hardPoints: [[0, 0.1, -3.7], [0, 0.6, 4.5], [0, 2.0, 4.6]],
};

export function stepAircraft(plane, controls, env, dt) {
  const events = [];
  if (plane.crashed) return events;
  const A = AIRFRAME;
  const eff = env.effects;
  const g = 9.81;
  plane.mass = A.emptyMass + A.payload + plane.fuel * A.fuelMassPerPercent + (plane.cargo ? 60 : 0);
  const m = plane.mass;

  // Engine and flaps.
  const running = plane.engineOn && plane.fuel > 0 && eff.thrustFactor > 0.02;
  plane.throttle += (controls.throttle - plane.throttle) * Math.min(1, dt * 2.2);
  plane.rpm += ((running ? 0.25 + 0.75 * plane.throttle : 0) - plane.rpm) * Math.min(1, dt * (running ? 1.8 : 0.6));
  plane.flapPos += clamp(plane.flaps / 2 - plane.flapPos, -dt * 0.5, dt * 0.5);

  const air = [plane.vel[0] - env.wind[0], plane.vel[1] - env.wind[1], plane.vel[2] - env.wind[2]];
  const V = length(air);
  const { right, up, fwd } = bodyAxes(plane.q);
  const vf = dot(air, fwd);
  const alpha = Math.atan2(-dot(air, up), Math.max(vf, 0.5));
  const beta = Math.atan2(dot(air, right), Math.max(vf, 0.5));
  const rho = 1.225 * Math.exp(-Math.max(plane.pos[1], 0) / 9000);
  const qbar = 0.5 * rho * V * V;

  // Lift with a stall break; flaps add lift and drag.
  const cl0 = A.cl0 + 0.5 * plane.flapPos;
  const aStall = A.alphaStall - plane.flapPos * 1.5 * DEG;
  const aNeg = -aStall * 0.8;
  let CL, stallDepth = 0;
  if (alpha > aStall) {
    stallDepth = smoothstep(0, 0.16, alpha - aStall);
    CL = (cl0 + A.clAlpha * aStall) * (1 - 0.42 * stallDepth);
  } else if (alpha < aNeg) {
    stallDepth = smoothstep(0, 0.16, aNeg - alpha);
    CL = (cl0 + A.clAlpha * aNeg) * (1 - 0.42 * stallDepth);
  } else CL = cl0 + A.clAlpha * alpha;
  CL *= eff.liftFactor;
  const CD = A.cd0 + A.induced * CL * CL + plane.flapPos * 0.045 + eff.dragAdd + stallDepth * 0.12;
  const S = A.wingArea;

  let force = [0, -m * g, 0];
  let liftN = 0;
  if (V > 0.5) {
    const airDir = scale(air, 1 / V);
    const liftDir = normalize(cross(right, airDir));
    liftN = qbar * S * CL;
    force = add(force, scale(liftDir, liftN));
    force = add(force, scale(airDir, -qbar * S * CD));
    force = add(force, scale(right, -qbar * S * 0.55 * beta));
  }
  const thrust = running ? A.thrustMax * plane.throttle * eff.thrustFactor * clamp(1 - V / 118, 0.15, 1) : 0;
  force = add(force, scale(fwd, thrust));

  plane.aoa = alpha;
  plane.beta = beta;
  plane.stallDepth = plane.onGround ? 0 : stallDepth;
  plane.stallWarning = !plane.onGround && V > 8 && alpha > aStall - 3.5 * DEG;
  plane.gLoad = liftN / (m * g);
  plane.thrust = thrust;

  // Rotation: rate commands scaled by dynamic pressure plus aerodynamic stability.
  const qRef = 0.5 * 1.225 * 42 * 42;
  const auth = clamp(qbar / qRef, 0.1, 1.35);
  const { pitch, bank } = attitudeOf(plane.q);
  if (!plane.onGround) {
    const W = m * g;
    const clNeed = clamp(W / Math.max(qbar * S * eff.liftFactor, 1), -0.2, 2);
    const alphaTrim = clamp((clNeed - cl0) / A.clAlpha, -2 * DEG, 9 * DEG);
    if (stallDepth > 0.05 && !plane.dropDir) plane.dropDir = (Math.floor(plane.pos[0] + plane.pos[2]) & 1) ? 1 : -1;
    if (stallDepth < 0.02) plane.dropDir = 0;
    let tPitch = controls.pitch * 1.15 * auth * eff.tailFactor - (alpha - alphaTrim) * 2.4 * auth - stallDepth * 0.7;
    let tRoll = controls.roll * 2.3 * auth * eff.aileronFactor + eff.rollBias * auth - beta * 0.9 * auth + stallDepth * (plane.dropDir || 0) * 1.3;
    if (Math.abs(controls.roll) < 0.05) tRoll -= bank * 0.22 * auth;
    let tYaw = controls.yaw * 0.55 * auth * eff.tailFactor + beta * 3.2 * auth + (g * Math.sin(bank) / Math.max(V, 20)) * 0.85;
    const kP = 1 - Math.exp(-dt * 5), kR = 1 - Math.exp(-dt * 7), kY = 1 - Math.exp(-dt * 4);
    plane.rates[0] += (tPitch - plane.rates[0]) * kP;
    plane.rates[1] += (tYaw - plane.rates[1]) * kY;
    plane.rates[2] += (tRoll - plane.rates[2]) * kR;
    const w = [plane.rates[0], -plane.rates[1], -plane.rates[2]];
    const wl = length(w);
    if (wl > 1e-6) plane.q = quatNormalize(quatMul(plane.q, quatAxisAngle(scale(w, 1 / wl), wl * dt)));
  }

  // Translation.
  const acc = scale(force, 1 / m);
  plane.vel = add(plane.vel, scale(acc, dt));
  plane.pos = add(plane.pos, scale(plane.vel, dt));

  // Ground contact through the three wheels; anything else touching is an impact.
  let pen = -1e9, surfaceInfo = null;
  for (const w of A.wheels) {
    const p = add(plane.pos, quatRotate(plane.q, w));
    const gi = env.groundAt(p[0], p[2]);
    const d = gi.height - p[1];
    if (d > pen) { pen = d; surfaceInfo = gi; }
  }
  for (const w of A.wingtips) {
    const p = add(plane.pos, quatRotate(plane.q, w));
    const gi = env.groundAt(p[0], p[2]);
    if (gi.height - p[1] > 0) events.push({ type: 'impact', reason: gi.surface === 'water' ? 'WINGTIP IN THE WATER' : 'WINGTIP STRIKE' });
  }
  for (const w of A.hardPoints) {
    const p = add(plane.pos, quatRotate(plane.q, w));
    const gi = env.groundAt(p[0], p[2]);
    if (gi.height - p[1] > 0.15) events.push({ type: 'impact', reason: gi.surface === 'water' ? 'DITCHED IN THE SEA' : 'TERRAIN IMPACT' });
  }

  if (pen > 0) {
    if (!plane.onGround) {
      const horiz = Math.hypot(plane.vel[0], plane.vel[2]);
      events.push({ type: 'touchdown', sink: -plane.vel[1], bank: bank / DEG, pitch: pitch / DEG, speed: horiz, surface: surfaceInfo.surface, ground: surfaceInfo, pos: plane.pos.slice() });
      plane.onGround = true;
    }
    plane.pos[1] += pen;
    if (plane.vel[1] < 0) plane.vel[1] = 0;
    groundRoll(plane, controls, surfaceInfo, eff, auth, dt, events);
  } else if (pen < -0.25 && plane.onGround) {
    plane.onGround = false;
    events.push({ type: 'liftoff' });
  }

  // Readouts.
  const att = attitudeOf(plane.q);
  plane.pitch = att.pitch / DEG;
  plane.bank = att.bank / DEG;
  plane.heading = headingOf(bodyAxes(plane.q).fwd);
  plane.airspeed = V;
  plane.groundSpeed = Math.hypot(plane.vel[0], plane.vel[2]);
  plane.vs = plane.vel[1];
  const under = env.groundAt(plane.pos[0], plane.pos[2]);
  plane.agl = plane.pos[1] - 1.5 - Math.max(under.height, 0);
  plane.propAngle = (plane.propAngle + plane.rpm * 140 * dt) % (Math.PI * 2);
  return events;
}

function groundRoll(plane, controls, surface, eff, auth, dt, events) {
  const { pitch, bank, heading } = attitudeOf(plane.q);
  const hd = heading;
  const fwdFlat = [Math.sin(hd), 0, -Math.cos(hd)];
  const rightFlat = [-fwdFlat[2], 0, fwdFlat[0]];
  let vF = dot(plane.vel, fwdFlat);
  let vR = dot(plane.vel, rightFlat);
  vR *= Math.exp(-dt * 9);
  const paved = surface.surface === 'runway';
  const roll = paved ? 0.22 : 0.9;
  const brake = controls.brake ? (paved ? 4.6 : 2.4) * eff.brakeFactor : 0;
  const decel = (roll + brake) * dt;
  vF = Math.abs(vF) <= decel ? 0 : vF - Math.sign(vF) * decel;
  plane.vel = [fwdFlat[0] * vF + rightFlat[0] * vR, plane.vel[1], fwdFlat[2] * vF + rightFlat[2] * vR];

  const speed = Math.abs(vF);
  const steer = 0.55 * clamp(speed / 5, 0, 1) * (1 - 0.7 * smoothstep(20, 40, speed)) + 0.3 * auth;
  const newHeading = hd + controls.yaw * steer * dt + eff.gearPull * clamp(speed / 20, 0, 1) * dt;
  let p = pitch + (controls.pitch * 0.45 * clamp(auth * 1.4, 0, 1) - (pitch > 0.4 * DEG ? 0.12 : 0)) * dt;
  p = clamp(p, -1 * DEG, 15 * DEG);
  if (p > 12.5 * DEG && speed > 10) events.push({ type: 'tailstrike' });
  const b = bank * Math.exp(-dt * 12);
  plane.q = quatFromHeadingPitchBank(newHeading / DEG, p / DEG, b / DEG);
  plane.rates = [0, 0, 0];
  if (surface.surface === 'water') events.push({ type: 'impact', reason: 'DITCHED IN THE SEA' });
  else if (surface.surface === 'rough' && speed > 14) events.push({ type: 'impact', reason: 'RAN INTO ROUGH GROUND' });
}

export function attitudeOf(q) {
  const { right, up, fwd } = bodyAxes(q);
  const pitch = Math.asin(clamp(fwd[1], -1, 1));
  const bank = Math.atan2(-right[1], up[1]);
  const heading = Math.atan2(fwd[0], -fwd[2]);
  return { pitch, bank, heading };
}

export function createAircraft({ pos, heading = 0, pitch = 0, bank = 0, speed = 0, fuel = 100, onGround = false, throttle = 0.6, flaps = 0 }) {
  const q = quatFromHeadingPitchBank(heading, pitch, bank);
  const fwd = bodyAxes(q).fwd;
  return {
    pos: pos.slice(), vel: scale(fwd, speed), q, rates: [0, 0, 0],
    throttle, flaps, flapPos: flaps / 2, fuel, engineOn: true, rpm: throttle, propAngle: 0,
    onGround, crashed: false, cargo: false, dropDir: 0,
    damage: { engine: 1, wingL: 1, wingR: 1, tail: 1, gear: 1 },
    airspeed: speed, groundSpeed: speed, vs: 0, heading, pitch, bank, agl: 0, aoa: 0, beta: 0, gLoad: 1,
    stallWarning: false, stallDepth: 0, mass: 1100, thrust: 0,
  };
}
