// WebGL2 renderer: uploads the archipelago, props, runways and aircraft once, then draws each
// frame in passes (sky, terrain, props, runways, aircraft, rings, sea, shadow, propeller disc,
// then clouds and particles sorted far to near) under one atmosphere: sun, ambient and fog.
import { LIT_VERTEX, LIT_FRAGMENT, SKY_VERTEX, SKY_FRAGMENT, WATER_VERTEX, WATER_FRAGMENT, RUNWAY_VERTEX, RUNWAY_FRAGMENT, SPRITE_VERTEX, SPRITE_FRAGMENT } from './shaders.js';
import { buildAircraftGeometry, buildPropellerGeometry, buildRingGeometry, buildCrateGeometry, buildTerrainGeometry, buildPropsGeometry, buildRunwayGeometry } from './meshes.js';
import { mat4Perspective, mat4LookAt, mat4Mul, mat4FromQuatPos, normalize, sub, cross, dot, DEG, quatAxisAngle, quatMul } from './mathx.js';

export function createRenderer(canvas, world) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL2 is not available in this browser');

  const progLit = program(gl, LIT_VERTEX, LIT_FRAGMENT);
  const progSky = program(gl, SKY_VERTEX, SKY_FRAGMENT);
  const progWater = program(gl, WATER_VERTEX, WATER_FRAGMENT);
  const progRunway = program(gl, RUNWAY_VERTEX, RUNWAY_FRAGMENT);
  const progSprite = program(gl, SPRITE_VERTEX, SPRITE_FRAGMENT);

  const terrainGeo = buildTerrainGeometry(world);
  const terrain = litMesh(gl, progLit, terrainGeo.verts, terrainGeo.indices);
  const props = litMesh(gl, progLit, buildPropsGeometry(world));
  const aircraft = litMesh(gl, progLit, buildAircraftGeometry());
  const propeller = litMesh(gl, progLit, buildPropellerGeometry());
  const ring = litMesh(gl, progLit, buildRingGeometry());
  const crate = litMesh(gl, progLit, buildCrateGeometry());
  const disc = litMesh(gl, progLit, discGeometry(1, 28, [0.1, 0.1, 0.1]));
  const blur = litMesh(gl, progLit, discGeometry(1.5, 28, [0.75, 0.75, 0.72]));

  const runwayData = buildRunwayGeometry(world);
  const runway = { vao: gl.createVertexArray(), count: runwayData.length / 7 };
  gl.bindVertexArray(runway.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, runwayData, gl.STATIC_DRAW);
  attrib(gl, progRunway, 'aPos', 3, 28, 0);
  attrib(gl, progRunway, 'aMark', 4, 28, 12);

  const sky = { vao: gl.createVertexArray() };
  gl.bindVertexArray(sky.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  attrib(gl, progSky, 'aPos', 2, 8, 0);

  const W = 30000;
  const water = { vao: gl.createVertexArray() };
  gl.bindVertexArray(water.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-W, -W, W, -W, W, W, -W, -W, W, W, -W, W]), gl.STATIC_DRAW);
  attrib(gl, progWater, 'aPos', 2, 8, 0);

  const MAX_SPRITES = 6000;
  const spriteData = new Float32Array(MAX_SPRITES * 8);
  const sprites = { vao: gl.createVertexArray(), buf: gl.createBuffer() };
  gl.bindVertexArray(sprites.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  attrib(gl, progSprite, 'aCorner', 2, 8, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, sprites.buf);
  gl.bufferData(gl.ARRAY_BUFFER, spriteData.byteLength, gl.DYNAMIC_DRAW);
  attrib(gl, progSprite, 'aCenter', 4, 32, 0, 1);
  attrib(gl, progSprite, 'aColor', 4, 32, 16, 1);
  gl.bindVertexArray(null);

  const identity = mat4FromQuatPos([0, 0, 0, 1], [0, 0, 0]);
  let width = 1, height = 1;

  function resize(w, h) {
    width = w; height = h;
    canvas.width = w; canvas.height = h;
  }

  function setAtmosphere(p, atmo, cam, time, flash) {
    gl.useProgram(p.prog);
    set3(gl, p, 'uSunDir', atmo.sunDir);
    set3(gl, p, 'uSunColor', atmo.sunColor);
    set3(gl, p, 'uSkyAmbient', atmo.skyAmbient);
    set3(gl, p, 'uGroundAmbient', atmo.groundAmbient);
    set3(gl, p, 'uFogColor', atmo.fogColor);
    set1(gl, p, 'uFogDensity', atmo.fogDensity);
    set3(gl, p, 'uCamPos', cam.eye);
    set1(gl, p, 'uTime', time);
    set1(gl, p, 'uFlash', flash);
  }

  function drawLit(mesh, model, viewProj, alpha = 1, tint = [1, 1, 1, 0]) {
    const p = progLit;
    gl.uniformMatrix4fv(p.u.uModel, false, model);
    gl.uniformMatrix4fv(p.u.uViewProj, false, viewProj);
    gl.uniform1f(p.u.uAlpha, alpha);
    gl.uniform4fv(p.u.uTint, tint);
    gl.bindVertexArray(mesh.vao);
    if (mesh.indexed) gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
    else gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  function render(frame) {
    const { cam, atmo, time, flash = 0 } = frame;
    gl.viewport(0, 0, width, height);
    const aspect = width / height;
    const proj = mat4Perspective(cam.fov * DEG, aspect, cam.near || 1.5, 32000);
    const view = mat4LookAt(cam.eye, cam.target, cam.up);
    const viewProj = mat4Mul(proj, view);
    const fwd = normalize(sub(cam.target, cam.eye));
    const right = normalize(cross(fwd, cam.up));
    const up = cross(right, fwd);
    const tanY = Math.tan(cam.fov * DEG / 2);

    gl.clearColor(atmo.fogColor[0], atmo.fogColor[1], atmo.fogColor[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Sky.
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    setAtmosphere(progSky, atmo, cam, time, flash);
    set3(gl, progSky, 'uCamRight', right);
    set3(gl, progSky, 'uCamUp', up);
    set3(gl, progSky, 'uCamFwd', fwd);
    gl.uniform2f(progSky.u.uTanHalf, tanY * aspect, tanY);
    set3(gl, progSky, 'uZenith', atmo.zenith);
    set3(gl, progSky, 'uHorizon', atmo.horizon);
    gl.bindVertexArray(sky.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Opaque world.
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    setAtmosphere(progLit, atmo, cam, time, flash);
    drawLit(terrain, identity, viewProj);
    drawLit(props, identity, viewProj);

    gl.useProgram(progRunway.prog);
    setAtmosphere(progRunway, atmo, cam, time, flash);
    gl.uniformMatrix4fv(progRunway.u.uViewProj, false, viewProj);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(-2, -6);
    gl.bindVertexArray(runway.vao);
    gl.drawArrays(gl.TRIANGLES, 0, runway.count);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    gl.useProgram(progLit.prog);
    for (const c of frame.crates || []) drawLit(crate, mat4FromQuatPos(c.q, c.pos), viewProj);
    for (const r of frame.rings || []) {
      const m = mat4FromQuatPos(r.q, r.pos, r.radius);
      drawLit(ring, m, viewProj, 1, [r.color[0], r.color[1], r.color[2], 1]);
    }
    const plane = frame.plane;
    if (plane && plane.visible) {
      drawLit(aircraft, mat4FromQuatPos(plane.q, plane.pos), viewProj);
      if (plane.propSpeed < 0.6) {
        const pq = quatMul(plane.q, quatAxisAngle([0, 0, 1], plane.propAngle));
        drawLit(propeller, mat4FromQuatPos(pq, offsetPoint(plane, [0, 0.12, -3.62])), viewProj);
      }
    }

    // Sea, blended over the shallow sea floor.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    setAtmosphere(progWater, atmo, cam, time, flash);
    gl.uniformMatrix4fv(progWater.u.uViewProj, false, viewProj);
    set3(gl, progWater, 'uWaterDeep', atmo.waterDeep);
    set3(gl, progWater, 'uWaterShallow', atmo.waterShallow);
    set3(gl, progWater, 'uZenith', atmo.zenith);
    set3(gl, progWater, 'uHorizon', atmo.horizon);
    set1(gl, progWater, 'uWaveScale', atmo.waveScale || 1);
    gl.bindVertexArray(water.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // Blob shadow and the spinning propeller disc.
    gl.depthMask(false);
    gl.useProgram(progLit.prog);
    if (frame.shadow) {
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(-4, -8);
      const s = frame.shadow;
      const q = quatAxisAngle([0, 1, 0], -s.heading * DEG);
      const m = mat4FromQuatPos(q, s.pos, 1);
      m[0] *= 5.8; m[1] *= 5.8; m[2] *= 5.8; m[8] *= 3.8; m[9] *= 3.8; m[10] *= 3.8;
      drawLit(disc, rotX90(m), viewProj, s.alpha);
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    if (plane && plane.visible && plane.propSpeed > 0.25) {
      drawLit(blur, mat4FromQuatPos(plane.q, offsetPoint(plane, [0, 0.12, -3.64])), viewProj, 0.25 * Math.min(1, plane.propSpeed));
    }

    // Clouds, smoke and glows, far to near.
    const list = (frame.sprites || []).concat(frame.clouds || []);
    const n = Math.min(list.length, MAX_SPRITES);
    const order = [];
    for (let i = 0; i < n; i++) {
      const s = list[i];
      const d = (s.pos[0] - cam.eye[0]) * fwd[0] + (s.pos[1] - cam.eye[1]) * fwd[1] + (s.pos[2] - cam.eye[2]) * fwd[2];
      if (d < -s.size) continue;
      order.push([d, s]);
    }
    order.sort((a, b) => b[0] - a[0]);
    let k = 0;
    for (const [, s] of order) {
      spriteData[k++] = s.pos[0]; spriteData[k++] = s.pos[1]; spriteData[k++] = s.pos[2];
      spriteData[k++] = s.glow ? -s.size : s.size;
      spriteData[k++] = s.color[0]; spriteData[k++] = s.color[1]; spriteData[k++] = s.color[2]; spriteData[k++] = s.color[3];
    }
    if (order.length) {
      setAtmosphere(progSprite, atmo, cam, time, flash);
      gl.uniformMatrix4fv(progSprite.u.uViewProj, false, viewProj);
      set3(gl, progSprite, 'uCamRight', right);
      set3(gl, progSprite, 'uCamUp', up);
      set3(gl, progSprite, 'uSunScreen', normalize([dot(atmo.sunDir, right), dot(atmo.sunDir, up), -dot(atmo.sunDir, fwd)]));
      gl.bindBuffer(gl.ARRAY_BUFFER, sprites.buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, spriteData.subarray(0, order.length * 8));
      gl.bindVertexArray(sprites.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, order.length);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    return { viewProj, right, up, fwd };
  }

  return { gl, resize, render };
}

function offsetPoint(plane, local) {
  const m = mat4FromQuatPos(plane.q, plane.pos);
  return [m[0] * local[0] + m[4] * local[1] + m[8] * local[2] + m[12], m[1] * local[0] + m[5] * local[1] + m[9] * local[2] + m[13], m[2] * local[0] + m[6] * local[1] + m[10] * local[2] + m[14]];
}

// The disc geometry lies in the XY plane (facing along z); the shadow wants it flat on the ground.
function rotX90(m) {
  const r = new Float32Array(m);
  for (let i = 0; i < 3; i++) { r[4 + i] = -m[8 + i]; r[8 + i] = m[4 + i]; }
  return r;
}

function discGeometry(r, seg, color) {
  const out = [];
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
    out.push(0, 0, 0, ...color, 0, Math.cos(a0) * r, Math.sin(a0) * r, 0, ...color, 0, Math.cos(a1) * r, Math.sin(a1) * r, 0, ...color, 0);
  }
  return new Float32Array(out);
}

function litMesh(gl, p, verts, indices) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  attrib(gl, p, 'aPos', 3, 28, 0);
  attrib(gl, p, 'aColor', 4, 28, 12);
  let count = verts.length / 7, indexed = false;
  if (indices) {
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    count = indices.length; indexed = true;
  }
  gl.bindVertexArray(null);
  return { vao, count, indexed };
}

function attrib(gl, p, name, size, stride, offset, divisor = 0) {
  const loc = gl.getAttribLocation(p.prog, name);
  if (loc < 0) return;
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset);
  if (divisor) gl.vertexAttribDivisor(loc, divisor);
}

function program(gl, vs, fs) {
  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src.slice(0, 200));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  const u = {};
  const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(prog, i);
    u[info.name] = gl.getUniformLocation(prog, info.name);
  }
  return { prog, u };
}

function set3(gl, p, name, v) { if (p.u[name]) gl.uniform3f(p.u[name], v[0], v[1], v[2]); }
function set1(gl, p, name, v) { if (p.u[name]) gl.uniform1f(p.u[name], v); }
