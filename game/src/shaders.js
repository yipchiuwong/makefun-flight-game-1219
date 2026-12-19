// GLSL ES 3.0 sources for every pass: faceted lit meshes and terrain, sky dome with sun, animated
// sea, painted runways and soft billboards for clouds, smoke and lights. One sun, one fog.

const COMMON = `
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyAmbient;
uniform vec3 uGroundAmbient;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uCamPos;
uniform float uTime;
uniform float uFlash;
vec3 applyFog(vec3 c, vec3 rel) {
  float d = length(rel);
  float f = 1.0 - exp(-pow(d * uFogDensity, 1.6));
  float sunAmt = max(dot(normalize(rel), uSunDir), 0.0);
  vec3 fogC = uFogColor + uSunColor * pow(sunAmt, 8.0) * 0.25;
  return mix(c, fogC, clamp(f, 0.0, 1.0));
}
vec3 lightFacet(vec3 base, vec3 n, float glow) {
  float diff = max(dot(n, uSunDir), 0.0);
  vec3 amb = mix(uGroundAmbient, uSkyAmbient, n.y * 0.5 + 0.5);
  vec3 lit = base * (amb + uSunColor * diff) + base * uFlash * 0.6;
  return mix(lit, base * 1.6, glow);
}
`;

export const LIT_VERTEX = `#version 300 es
in vec3 aPos;
in vec4 aColor;
uniform mat4 uViewProj;
uniform mat4 uModel;
uniform vec3 uCamPos;
uniform vec4 uTint;
out vec3 vRel;
flat out vec4 vColor;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vRel = world.xyz - uCamPos;
  vColor = vec4(mix(aColor.rgb, uTint.rgb * aColor.rgb, uTint.a), aColor.a);
  gl_Position = uViewProj * world;
}`;

export const LIT_FRAGMENT = `#version 300 es
precision highp float;
${COMMON}
in vec3 vRel;
flat in vec4 vColor;
uniform float uAlpha;
out vec4 outColor;
void main() {
  vec3 n = normalize(cross(dFdx(vRel), dFdy(vRel)));
  vec3 c = lightFacet(vColor.rgb, n, vColor.a);
  float wy = vRel.y + uCamPos.y;
  if (wy < 0.0) c = mix(c, vec3(0.05, 0.25, 0.3), clamp(-wy / 30.0, 0.0, 0.85));
  outColor = vec4(applyFog(c, vRel), uAlpha);
}`;

export const SKY_VERTEX = `#version 300 es
in vec2 aPos;
out vec2 vNdc;
void main() { vNdc = aPos; gl_Position = vec4(aPos, 0.9999, 1.0); }`;

export const SKY_FRAGMENT = `#version 300 es
precision highp float;
${COMMON}
in vec2 vNdc;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uCamFwd;
uniform vec2 uTanHalf;
uniform vec3 uZenith;
uniform vec3 uHorizon;
out vec4 outColor;
void main() {
  vec3 dir = normalize(uCamFwd + uCamRight * vNdc.x * uTanHalf.x + uCamUp * vNdc.y * uTanHalf.y);
  float h = clamp(dir.y, -1.0, 1.0);
  vec3 c = mix(uHorizon, uZenith, pow(max(h, 0.0), 0.55));
  float s = max(dot(dir, uSunDir), 0.0);
  c += uSunColor * (pow(s, 6.0) * 0.28 + pow(s, 64.0) * 0.6);
  c += vec3(1.0, 0.95, 0.85) * smoothstep(0.9993, 0.9997, s) * 2.0;
  if (h < 0.0) c = mix(uHorizon, uFogColor, clamp(-h * 8.0, 0.0, 1.0));
  c += vec3(0.8, 0.85, 1.0) * uFlash * 0.5;
  outColor = vec4(c, 1.0);
}`;

export const WATER_VERTEX = `#version 300 es
in vec2 aPos;
uniform mat4 uViewProj;
uniform vec3 uCamPos;
out vec3 vRel;
out vec2 vWorld;
void main() {
  vec3 world = vec3(aPos.x + floor(uCamPos.x / 64.0) * 64.0, 0.0, aPos.y + floor(uCamPos.z / 64.0) * 64.0);
  vRel = world - uCamPos;
  vWorld = world.xz;
  gl_Position = uViewProj * vec4(world, 1.0);
}`;

export const WATER_FRAGMENT = `#version 300 es
precision highp float;
${COMMON}
in vec3 vRel;
in vec2 vWorld;
uniform vec3 uWaterDeep;
uniform vec3 uWaterShallow;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform float uWaveScale;
out vec4 outColor;
float wave(vec2 p, vec2 d, float f, float sp) { return sin(dot(p, d) * f + uTime * sp); }
void main() {
  vec2 p = vWorld;
  float dist = length(vRel);
  float fade = clamp(1.0 - dist / 1800.0, 0.0, 1.0);
  float fineFade = clamp(1.0 - dist / 450.0, 0.0, 1.0);
  vec2 g = vec2(0.0);
  vec2 q = p + vec2(sin(p.y * 0.013), cos(p.x * 0.011)) * 18.0;
  g += vec2(0.8, 0.6) * cos(dot(q, vec2(0.8, 0.6)) * 0.07 + uTime * 1.1) * 0.07;
  g += vec2(-0.5, 0.86) * cos(dot(q, vec2(-0.5, 0.86)) * 0.13 + uTime * 1.7) * 0.05;
  g += vec2(0.2, -0.98) * cos(dot(q, vec2(0.2, -0.98)) * 0.37 + uTime * 2.5) * 0.03 * fineFade;
  g += vec2(-0.9, -0.3) * cos(dot(q, vec2(-0.9, -0.3)) * 0.93 + uTime * 3.4) * 0.018 * fineFade;
  vec3 n = normalize(vec3(-g.x * uWaveScale * fade, 1.0, -g.y * uWaveScale * fade));
  vec3 v = normalize(-vRel);
  float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
  vec3 r = reflect(-v, n);
  vec3 sky = mix(uHorizon, uZenith, pow(max(r.y, 0.0), 0.6));
  vec3 base = mix(uWaterShallow, uWaterDeep, clamp(fres * 1.4 + 0.25, 0.0, 1.0));
  vec3 c = mix(base * (uSkyAmbient + uSunColor * 0.35), sky, clamp(fres * 0.9 + 0.08, 0.0, 0.9));
  float spec = pow(max(dot(r, uSunDir), 0.0), 120.0);
  c += uSunColor * spec * 1.3;
  c += vec3(0.8, 0.85, 1.0) * uFlash * 0.25;
  float alpha = clamp(0.72 + fres * 0.3, 0.0, 0.97);
  outColor = vec4(applyFog(c, vRel), alpha);
}`;

export const RUNWAY_VERTEX = `#version 300 es
in vec3 aPos;
in vec4 aMark;
uniform mat4 uViewProj;
uniform vec3 uCamPos;
out vec3 vRel;
out vec4 vMark;
void main() {
  vRel = aPos - uCamPos;
  vMark = aMark;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

export const RUNWAY_FRAGMENT = `#version 300 es
precision highp float;
${COMMON}
in vec3 vRel;
in vec4 vMark;
out vec4 outColor;
float band(float x, float a, float b) { return step(a, x) * step(x, b); }
void main() {
  float across = vMark.x, along = vMark.y, hw = vMark.z, len = vMark.w;
  float ax = abs(across);
  float fromEnd = min(along, len - along);
  float grain = fract(sin(dot(floor(vec2(across, along) * 2.0), vec2(12.9898, 78.233))) * 43758.5453);
  vec3 asphalt = vec3(0.27, 0.28, 0.3) + grain * 0.035;
  vec3 shoulder = vec3(0.5, 0.48, 0.42);
  float paint = 0.0;
  paint += band(ax, hw - 1.6, hw - 0.7);
  paint += band(ax, 0.0, 0.45) * step(mod(along, 50.0), 30.0) * step(60.0, fromEnd);
  float keys = step(mod(ax, 3.6), 1.8) * step(ax, hw - 2.5) * band(fromEnd, 8.0, 40.0);
  paint += keys;
  paint += band(ax, hw * 0.35, hw * 0.35 + 4.5) * band(fromEnd, 150.0, 200.0);
  paint += band(ax, hw * 0.3, hw * 0.3 + 1.8) * (band(fromEnd, 80.0, 100.0) + band(fromEnd, 260.0, 280.0) + band(fromEnd, 340.0, 360.0));
  paint += band(fromEnd, 1.0, 3.0) * step(ax, hw - 0.7);
  vec3 c = ax > hw ? shoulder : mix(asphalt, vec3(0.93, 0.93, 0.9), clamp(paint, 0.0, 1.0));
  vec3 lit = lightFacet(c, vec3(0.0, 1.0, 0.0), 0.0);
  outColor = vec4(applyFog(lit, vRel), 1.0);
}`;

export const SPRITE_VERTEX = `#version 300 es
in vec2 aCorner;
in vec4 aCenter;
in vec4 aColor;
uniform mat4 uViewProj;
uniform vec3 uCamPos;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
out vec2 vUv;
out vec4 vColor;
out vec3 vRel;
out float vKind;
void main() {
  float size = abs(aCenter.w);
  vKind = aCenter.w < 0.0 ? 1.0 : 0.0;
  vec3 world = aCenter.xyz + (uCamRight * aCorner.x + uCamUp * aCorner.y) * size;
  vUv = aCorner;
  vColor = aColor;
  vRel = world - uCamPos;
  gl_Position = uViewProj * vec4(world, 1.0);
}`;

export const SPRITE_FRAGMENT = `#version 300 es
precision highp float;
${COMMON}
in vec2 vUv;
in vec4 vColor;
in vec3 vRel;
in float vKind;
uniform vec3 uSunScreen;
out vec4 outColor;
void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  if (vKind > 0.5) {
    float g = pow(1.0 - r, 2.2);
    outColor = vec4(vColor.rgb * (1.0 + g), g * vColor.a);
    return;
  }
  float soft = smoothstep(1.0, 0.25, r);
  float bump = sqrt(max(1.0 - r * r, 0.0));
  vec3 nrm = normalize(vec3(vUv, bump * 1.2));
  float lit = clamp(dot(nrm, uSunScreen) * 0.5 + 0.55, 0.0, 1.0);
  vec3 c = vColor.rgb * mix(0.62, 1.12, lit) + vec3(0.8, 0.85, 1.0) * uFlash * 0.35;
  outColor = vec4(applyFog(c, vRel), soft * vColor.a);
}`;
