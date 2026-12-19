// Chase and cockpit cameras. The chase camera trails the aircraft on a damped spring in the
// aircraft's own frame, leans only part of the bank and never dips below the ground; the cockpit
// camera sits at the pilot's eye. Right-drag looks around in either view and springs back.
import { add, sub, scale, normalize, mix3, quatRotate, bodyAxes, clamp, DEG } from './mathx.js';

export function updateCamera(rig, plane, world, dt, look) {
  rig.lookYaw += ((look.active ? look.yaw : 0) - rig.lookYaw) * Math.min(1, dt * (look.active ? 14 : 3));
  rig.lookPitch += ((look.active ? look.pitch : 0) - rig.lookPitch) * Math.min(1, dt * (look.active ? 14 : 3));
  if (rig.mode === 'cockpit') return cockpitView(rig, plane);
  return chaseView(rig, plane, world, dt);
}

function chaseView(rig, plane, world, dt) {
  const { up, fwd } = bodyAxes(plane.q);
  const speed = Math.hypot(plane.vel[0], plane.vel[1], plane.vel[2]);
  const velDir = speed > 5 ? scale(plane.vel, 1 / speed) : fwd;
  const along = normalize(mix3(fwd, velDir, 0.4));
  const camUp = normalize(mix3([0, 1, 0], up, 0.35));
  const dist = rig.debrief ? 27 : rig.distance, height = rig.debrief ? 8 : rig.height;
  let offset = add(scale(along, -dist), scale(camUp, height));
  if (rig.lookYaw || rig.lookPitch) offset = orbit(offset, rig.lookYaw, rig.lookPitch);
  if (!rig.offset || rig.snap) { rig.offset = offset; rig.snap = false; }
  const k = 1 - Math.exp(-dt * 4.5);
  rig.offset = add(rig.offset, scale(sub(offset, rig.offset), k));
  const eye = add(plane.pos, rig.offset);
  const ground = Math.max(world.heightAt(eye[0], eye[2]), 0) + 2.5;
  if (eye[1] < ground) eye[1] = ground;
  const target = add(add(plane.pos, scale(along, 14)), scale(camUp, rig.debrief ? 9 : rig.aim));
  rig.up = normalize(mix3(rig.up || [0, 1, 0], camUp, 1 - Math.exp(-dt * 3)));
  return { eye, target, up: rig.up, fov: 58, near: 1.5 };
}

function cockpitView(rig, plane) {
  const eye = add(plane.pos, quatRotate(plane.q, [0, 0.62, -1.15]));
  let dir = [0, 0, -1];
  const cy = Math.cos(rig.lookYaw), sy = Math.sin(rig.lookYaw), cp = Math.cos(rig.lookPitch), sp = Math.sin(rig.lookPitch);
  dir = [-sy * cp, sp + 0.04, -cy * cp];
  const target = add(eye, quatRotate(plane.q, dir));
  return { eye, target, up: quatRotate(plane.q, [0, 1, 0]), fov: 66, near: 0.8 };
}

function orbit(v, yaw, pitch) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  let x = v[0] * c - v[2] * s, z = v[0] * s + v[2] * c, y = v[1];
  const r = Math.hypot(x, z);
  const lift = clamp(pitch, -0.6, 1.2) * r * 0.8;
  return [x, y + lift, z];
}

export function createCameraRig(mode = 'chase') {
  return { mode, distance: 19, height: 4.2, aim: 1.6, lookYaw: 0, lookPitch: 0, offset: null, snap: true, up: [0, 1, 0] };
}

export function toggleCameraMode(rig) {
  rig.mode = rig.mode === 'chase' ? 'cockpit' : 'chase';
  rig.snap = true;
  return rig.mode;
}

export const LOOK_LIMIT = 150 * DEG;
