// Weather and light: four atmospheres (golden afternoon, blue dusk, squall, clear noon), the wind
// and turbulence felt at any point, storm cells that shake the airframe and throw lightning, and
// the cloud field drawn for each atmosphere.
import { createRng, normalize, DEG, smoothstep } from './mathx.js';

export function sampleWind(weather, pos, t) {
  const n = weather.noise;
  const gust = weather.gust * (Math.sin(t * 0.37 + pos[0] * 0.002) * 0.6 + Math.sin(t * 1.13 + pos[2] * 0.003) * 0.4);
  let wx = weather.wind[0] * (1 + gust * 0.08), wz = weather.wind[2] * (1 + gust * 0.08), wy = 0;
  let turb = weather.turbulence;
  for (const cell of weather.cells) {
    const d = Math.hypot(pos[0] - cell.x, pos[2] - cell.z);
    const k = 1 - smoothstep(cell.r * 0.4, cell.r, d);
    if (k <= 0) continue;
    turb += cell.turb * k;
    wy -= cell.downdraft * k;
  }
  const s = t * 2.1;
  wx += turb * (Math.sin(s * 1.7 + pos[1] * 0.05) + Math.sin(s * 3.1 + pos[2] * 0.02) * 0.5);
  wy += turb * 0.8 * (Math.sin(s * 2.3 + pos[0] * 0.03) + Math.sin(s * 4.7) * 0.4);
  wz += turb * (Math.cos(s * 1.9 + pos[0] * 0.04) + Math.cos(s * 2.9) * 0.5);
  return [wx, wy, wz];
}

export function stormExposure(weather, pos) {
  let k = 0;
  for (const cell of weather.cells) {
    const d = Math.hypot(pos[0] - cell.x, pos[2] - cell.z);
    k = Math.max(k, 1 - smoothstep(cell.r * 0.3, cell.r * 0.85, d));
  }
  return k;
}

export function createWeather(name, seed = 3) {
  const atmo = ATMOSPHERES[name] || ATMOSPHERES.noon;
  const rng = createRng(seed);
  const wind = [Math.sin(atmo.windFrom * DEG) * -atmo.windSpeed, 0, Math.cos(atmo.windFrom * DEG) * atmo.windSpeed];
  const cells = (atmo.cells || []).map((c) => ({ ...c }));
  return { name, atmo, wind, gust: atmo.gust, turbulence: atmo.turbulence, cells, rain: atmo.rain || 0, noise: rng, clouds: buildCloudField(atmo, seed), lightningTimer: 3 };
}

export function buildCloudField(atmo, seed) {
  const rng = createRng(seed * 7 + 1);
  const puffs = [];
  const count = atmo.cloudCount;
  for (let c = 0; c < count; c++) {
    let cx = (rng() - 0.5) * 22000, cz = (rng() - 0.5) * 22000;
    let base = atmo.cloudBase + rng() * atmo.cloudSpread;
    let big = 1;
    if (atmo.cells && c < atmo.cells.length * 6) {
      const cell = atmo.cells[c % atmo.cells.length];
      cx = cell.x + (rng() - 0.5) * cell.r * 1.4; cz = cell.z + (rng() - 0.5) * cell.r * 1.4;
      base = atmo.cloudBase * 0.7 + rng() * 200; big = 1.8;
    }
    const n = 4 + Math.floor(rng() * 6);
    for (let i = 0; i < n; i++) {
      const size = (90 + rng() * 140) * big;
      const shade = 0.88 + rng() * 0.12;
      puffs.push({
        pos: [cx + (rng() - 0.5) * 420 * big, base + rng() * 120 * big + (i % 3) * 40, cz + (rng() - 0.5) * 300 * big],
        size,
        color: [atmo.cloudColor[0] * shade, atmo.cloudColor[1] * shade, atmo.cloudColor[2] * shade, atmo.cloudAlpha],
      });
    }
  }
  return puffs;
}

function sun(azimuthDeg, elevationDeg) {
  const az = azimuthDeg * DEG, el = elevationDeg * DEG;
  return normalize([Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)]);
}

export const ATMOSPHERES = {
  golden: {
    label: 'GOLDEN AFTERNOON',
    sunDir: sun(235, 17), sunColor: [1.25, 0.95, 0.66],
    zenith: [0.24, 0.43, 0.72], horizon: [0.96, 0.78, 0.58], fogColor: [0.9, 0.78, 0.64], fogDensity: 0.000105,
    skyAmbient: [0.46, 0.52, 0.66], groundAmbient: [0.36, 0.3, 0.24],
    waterDeep: [0.06, 0.22, 0.36], waterShallow: [0.14, 0.45, 0.5], waveScale: 0.55,
    cloudColor: [1, 0.9, 0.8], cloudAlpha: 0.85, cloudCount: 70, cloudBase: 900, cloudSpread: 500,
    windFrom: 250, windSpeed: 4, gust: 1, turbulence: 0.15, runwayLights: 0.55,
  },
  dusk: {
    label: 'BLUE DUSK',
    sunDir: sun(290, 3), sunColor: [0.95, 0.52, 0.38],
    zenith: [0.06, 0.1, 0.26], horizon: [0.55, 0.42, 0.52], fogColor: [0.34, 0.33, 0.45], fogDensity: 0.00013,
    skyAmbient: [0.26, 0.3, 0.46], groundAmbient: [0.12, 0.12, 0.18],
    waterDeep: [0.03, 0.07, 0.16], waterShallow: [0.08, 0.2, 0.28], waveScale: 0.8,
    cloudColor: [0.6, 0.52, 0.66], cloudAlpha: 0.8, cloudCount: 45, cloudBase: 1100, cloudSpread: 600,
    windFrom: 300, windSpeed: 3, gust: 0.6, turbulence: 0.08, runwayLights: 1,
  },
  storm: {
    label: 'SQUALL LINE',
    sunDir: sun(200, 32), sunColor: [0.55, 0.56, 0.62],
    zenith: [0.22, 0.22, 0.3], horizon: [0.46, 0.46, 0.52], fogColor: [0.38, 0.38, 0.44], fogDensity: 0.00034,
    skyAmbient: [0.42, 0.42, 0.5], groundAmbient: [0.2, 0.2, 0.24],
    waterDeep: [0.07, 0.1, 0.14], waterShallow: [0.16, 0.22, 0.26], waveScale: 2.4,
    cloudColor: [0.46, 0.45, 0.52], cloudAlpha: 0.9, cloudCount: 90, cloudBase: 520, cloudSpread: 300,
    windFrom: 220, windSpeed: 11, gust: 4, turbulence: 0.9, rain: 1, runwayLights: 0.9,
    cells: [
      { x: 5600, z: -300, r: 1400, turb: 3.2, downdraft: 4.5 },
      { x: 3100, z: 2700, r: 1100, turb: 2.6, downdraft: 3.5 },
      { x: 6900, z: 2300, r: 1200, turb: 2.4, downdraft: 3 },
    ],
  },
  noon: {
    label: 'CLEAR NOON',
    sunDir: sun(150, 52), sunColor: [1.02, 0.98, 0.9],
    zenith: [0.2, 0.45, 0.85], horizon: [0.72, 0.85, 0.95], fogColor: [0.74, 0.84, 0.92], fogDensity: 0.00009,
    skyAmbient: [0.42, 0.48, 0.6], groundAmbient: [0.28, 0.26, 0.22],
    waterDeep: [0.03, 0.26, 0.46], waterShallow: [0.1, 0.55, 0.6], waveScale: 1,
    cloudColor: [1, 1, 1], cloudAlpha: 0.9, cloudCount: 55, cloudBase: 1200, cloudSpread: 400,
    windFrom: 90, windSpeed: 5, gust: 1.2, turbulence: 0.2, runwayLights: 0.25,
  },
};
