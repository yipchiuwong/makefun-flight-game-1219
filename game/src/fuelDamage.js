// Fuel burn and damage by part. Engine, left wing, right wing, tail and gear each hold a health
// from 1 to 0; overspeed, high g, hard landings, tail strikes and storm strikes wear them down,
// and each part's health changes how the aircraft flies (thrust, roll pull, drag, brakes, leaks).

export function damageEffects(plane) {
  const d = plane.damage;
  const engine = d.engine;
  return {
    thrustFactor: engine <= 0.05 ? 0 : 0.35 + 0.65 * engine,
    liftFactor: 0.7 + 0.15 * (d.wingL + d.wingR),
    rollBias: (d.wingL - d.wingR) * 0.9,
    aileronFactor: 0.45 + 0.275 * (d.wingL + d.wingR),
    tailFactor: 0.35 + 0.65 * d.tail,
    dragAdd: (1 - d.wingL) * 0.012 + (1 - d.wingR) * 0.012 + (1 - d.gear) * 0.01,
    brakeFactor: 0.4 + 0.6 * d.gear,
    gearPull: (1 - d.gear) * 0.08,
  };
}

export function burnFuel(plane, dt) {
  if (!plane.engineOn || plane.fuel <= 0) return;
  const leak = (1 - plane.damage.engine) * 0.12;
  const rate = 0.03 + 0.3 * Math.pow(plane.throttle, 1.3) + leak;
  plane.fuel = Math.max(0, plane.fuel - rate * dt);
  if (plane.fuel === 0) plane.engineOn = false;
}

export function damagePart(plane, part, amount, log, cause) {
  const before = plane.damage[part];
  plane.damage[part] = Math.max(0, before - amount);
  if (log && before - plane.damage[part] > 0.004) log.push({ part, cause, amount: before - plane.damage[part] });
  if (part === 'engine' && plane.damage.engine <= 0.05) plane.engineOn = false;
}

export function applyAirframeStress(plane, dt, log) {
  const over = plane.airspeed - 82;
  if (over > 0) {
    damagePart(plane, 'wingL', over * 0.004 * dt, log, 'OVERSPEED');
    damagePart(plane, 'wingR', over * 0.004 * dt, log, 'OVERSPEED');
    damagePart(plane, 'tail', over * 0.003 * dt, log, 'OVERSPEED');
  }
  const g = plane.gLoad;
  if (g > 4.4 || g < -1.8) {
    const k = (g > 0 ? g - 4.4 : -1.8 - g) * 0.06 * dt;
    damagePart(plane, 'wingL', k, log, 'OVER-G');
    damagePart(plane, 'wingR', k, log, 'OVER-G');
  }
  if (plane.throttle > 0.95 && plane.airspeed < 30 && !plane.onGround) damagePart(plane, 'engine', 0.002 * dt, log, 'ENGINE HEAT');
}

export function hullIntegrity(plane) {
  const d = plane.damage;
  return (d.engine + d.wingL + d.wingR + d.tail + d.gear) / 5;
}

export function structuralFailure(plane) {
  const d = plane.damage;
  if (d.wingL <= 0 || d.wingR <= 0) return 'WING FAILURE';
  if (d.tail <= 0) return 'TAIL FAILURE';
  return null;
}

export const PART_LABELS = { engine: 'ENGINE', wingL: 'L WING', wingR: 'R WING', tail: 'TAIL', gear: 'GEAR' };
