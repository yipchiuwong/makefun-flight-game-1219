// Procedural sound with WebAudio, no sample files: a two-oscillator engine whose pitch follows
// RPM, wind rush that grows with airspeed, rain hiss, a pulsing stall horn, and one-shot chimes,
// tyre chirps, thunder, the cargo release and the crash.

export function createAudio() {
  let ctx = null, master = null, muted = false;
  let engineA, engineB, engineFilter, engineGain, windGain, windFilter, rainGain, hornGain, noise;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.7;
      master.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      engineA = ctx.createOscillator(); engineA.type = 'sawtooth';
      engineB = ctx.createOscillator(); engineB.type = 'square';
      engineFilter = ctx.createBiquadFilter(); engineFilter.type = 'lowpass'; engineFilter.Q.value = 3;
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      const bMix = ctx.createGain(); bMix.gain.value = 0.45;
      engineA.connect(engineFilter); engineB.connect(bMix); bMix.connect(engineFilter);
      engineFilter.connect(engineGain); engineGain.connect(master);
      engineA.start(); engineB.start();
      const wind = loopNoise();
      windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.Q.value = 0.6;
      windGain = ctx.createGain(); windGain.gain.value = 0;
      wind.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
      const rain = loopNoise();
      const rainF = ctx.createBiquadFilter(); rainF.type = 'highpass'; rainF.frequency.value = 2500;
      rainGain = ctx.createGain(); rainGain.gain.value = 0;
      rain.connect(rainF); rainF.connect(rainGain); rainGain.connect(master);
      const horn = ctx.createOscillator(); horn.type = 'square'; horn.frequency.value = 440;
      hornGain = ctx.createGain(); hornGain.gain.value = 0;
      horn.connect(hornGain); hornGain.connect(master); horn.start();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }

  function loopNoise() {
    const src = ctx.createBufferSource();
    src.buffer = noise; src.loop = true; src.start();
    return src;
  }

  function update(s) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const rpm = s.active ? s.rpm : 0;
    const f = 34 + rpm * 78 + s.throttle * 6;
    engineA.frequency.setTargetAtTime(f, t, 0.08);
    engineB.frequency.setTargetAtTime(f * 0.5 + (s.engineHealth < 0.6 ? Math.sin(t * 13) * 4 : 0), t, 0.08);
    engineFilter.frequency.setTargetAtTime(260 + rpm * 1500, t, 0.1);
    let eg = s.active ? 0.04 + rpm * 0.15 : 0;
    if (s.engineHealth < 0.6 && Math.sin(t * 7.3) > 0.82) eg *= 0.4;
    engineGain.gain.setTargetAtTime(eg, t, 0.06);
    const w = Math.min(1, Math.max(0, (s.speed - 8) / 70));
    windGain.gain.setTargetAtTime(s.active ? w * w * 0.32 : 0, t, 0.15);
    windFilter.frequency.setTargetAtTime(400 + w * 1600, t, 0.2);
    rainGain.gain.setTargetAtTime(s.active ? s.rain * 0.06 : 0, t, 0.3);
    const hornOn = s.active && s.stall && Math.floor(t * 4) % 2 === 0;
    hornGain.gain.setTargetAtTime(hornOn ? 0.05 : 0, t, 0.01);
  }

  function tone(freq, start, dur, type = 'sine', vol = 0.15, slide = 0) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, start);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), start + dur);
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(vol, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g); g.connect(master);
    o.start(start); o.stop(start + dur + 0.05);
  }

  function burst(start, dur, freq, q, vol, type = 'bandpass') {
    const src = ctx.createBufferSource(); src.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(start, Math.random()); src.stop(start + dur + 0.05);
  }

  function play(kind, amount = 1) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    if (kind === 'ring') { tone(660, t, 0.18); tone(880, t + 0.08, 0.2); tone(1320, t + 0.16, 0.3); }
    else if (kind === 'miss') { tone(330, t, 0.25, 'triangle', 0.15, 0.6); }
    else if (kind === 'touchdown') { burst(t, 0.25, 1800, 2, 0.25 * amount); tone(90, t, 0.25, 'sine', 0.25 * amount, 0.5); }
    else if (kind === 'crash') { burst(t, 1.6, 400, 0.5, 0.9, 'lowpass'); tone(60, t, 1.2, 'sawtooth', 0.4, 0.3); }
    else if (kind === 'thunder') { burst(t + 0.3, 2.8, 180, 0.4, 0.7, 'lowpass'); burst(t, 0.3, 1200, 0.8, 0.3); }
    else if (kind === 'drop') { tone(200, t, 0.12, 'square', 0.12, 0.5); burst(t, 0.4, 800, 1, 0.12); }
    else if (kind === 'warn') { tone(880, t, 0.12, 'square', 0.07); tone(880, t + 0.2, 0.12, 'square', 0.07); }
    else if (kind === 'click') { tone(1200, t, 0.05, 'square', 0.05); }
    else if (kind === 'complete') { [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.11, 0.35, 'triangle', 0.13)); }
  }

  function setMuted(m) {
    muted = m;
    if (master) master.gain.value = m ? 0 : 0.7;
  }

  return { ensure, update, play, setMuted, get muted() { return muted; } };
}
