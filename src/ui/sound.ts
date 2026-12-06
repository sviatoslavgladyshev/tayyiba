// All sound is synthesized with the Web Audio API — no downloaded files.
// A warm low drone (like an oud's open string humming in a quiet room) plus soft UI blips.
import { settings, onChange } from '../state';

let ctx: AudioContext | null = null;
let master: GainNode;
let ambient: GainNode;

function ensure() {
  if (ctx) return ctx;
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);

  ambient = ctx.createGain();
  ambient.gain.value = 0.22;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 700;
  lp.Q.value = 0.4;
  ambient.connect(lp).connect(master);

  // Drone: root + fifth + octave, slightly detuned, each slowly breathing.
  [[73.42, 0.5], [110.0, 0.28], [146.83, 0.18], [220.0, 0.06]].forEach(([f, g], i) => {
    const o = ctx!.createOscillator();
    o.type = i === 0 ? 'triangle' : 'sine';
    o.frequency.value = f;
    o.detune.value = (i % 2 ? 4 : -3);
    const v = ctx!.createGain();
    v.gain.value = g;
    const lfo = ctx!.createOscillator();
    lfo.frequency.value = 0.05 + i * 0.031;
    const lfoGain = ctx!.createGain();
    lfoGain.gain.value = g * 0.45;
    lfo.connect(lfoGain).connect(v.gain);
    o.connect(v).connect(ambient);
    o.start(); lfo.start();
  });

  // Soft air: filtered noise, very quiet.
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.5;
  const noise = ctx.createBufferSource();
  noise.buffer = buf; noise.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.6;
  const ng = ctx.createGain(); ng.gain.value = 0.025;
  noise.connect(bp).connect(ng).connect(ambient);
  noise.start();
  return ctx;
}

function fadeTo(v: number, t = 1.2) {
  if (!ctx) return;
  const now = ctx.currentTime;
  master.gain.cancelScheduledValues(now);
  master.gain.setValueAtTime(master.gain.value, now);
  master.gain.linearRampToValueAtTime(v, now + t);
}

onChange((s, key) => {
  if (key !== 'sound') return;
  if (s.sound) { ensure(); ctx!.resume(); fadeTo(0.9); } else fadeTo(0, 0.5);
});

function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, delay = 0) {
  if (!settings.sound || !ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}

export const sfx = {
  hover: () => tone(1320, 0.08, 'sine', 0.03),
  click: () => tone(880, 0.12, 'sine', 0.08),
  whoosh: () => { tone(220, 0.9, 'sine', 0.05); tone(330, 0.9, 'sine', 0.03, 0.05); },
  correct: () => { tone(659.25, 0.5, 'sine', 0.14); tone(987.77, 0.8, 'sine', 0.12, 0.09); },
  wrong: () => tone(146.83, 0.45, 'triangle', 0.14),
  tick: () => tone(1760, 0.04, 'square', 0.02),
  fanfare: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.9, 'sine', 0.1, i * 0.11)),
};
