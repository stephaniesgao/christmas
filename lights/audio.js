const MUSIC_SRC = '../src/client/audio/christmas-mix.m4a';

let ctx;
let master;
let music;
let musicOn = false;

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function bell(freq, when = 0, dur = 1.2, vol = 0.18) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + when;
  [1, 2.01, 3.03].forEach((mult, i) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = i === 0 ? 'sine' : 'triangle';
    o.frequency.value = freq * mult;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol / (i + 1), t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur / (i + 1));
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur);
  });
}

function noise(dur, type, freq, vol, when = 0) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + when;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  const g = c.createGain();
  g.gain.value = vol;
  src.connect(filter).connect(g).connect(master);
  src.start(t);
}

// Fireworks swell gently instead of starting with an explosive impulse.
// Keep this separate from fireplace crackles and the other game sound effects.
let lastFirework = -Infinity;
function fireworkWash(duration, frequency, volume, delay = 0, airy = false) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + delay;
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * duration), c.sampleRate);
  const data = buffer.getChannelData(0);
  let low = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    low = (low + white * 0.025) / 1.025;
    data[i] = airy ? white * 0.3 : low * 4;
  }
  const source = c.createBufferSource(); source.buffer = buffer;
  const filter = c.createBiquadFilter(); filter.type = airy ? 'bandpass' : 'lowpass';
  filter.Q.value = 0.45;
  filter.frequency.setValueAtTime(frequency, t);
  filter.frequency.exponentialRampToValueAtTime(frequency * 0.45, t + duration);
  const gain = c.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume, t + (airy ? 0.3 : 0.18));
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration - 0.05);
  gain.gain.linearRampToValueAtTime(0, t + duration);
  source.connect(filter).connect(gain).connect(master);
  source.start(t); source.stop(t + duration);
}

export const sfx = {
  unlock: () => ac(),
  pickup(index) {
    // rising scale as the strand fills
    const scale = [0, 2, 4, 5, 7, 9, 11, 12];
    bell(880 * Math.pow(2, scale[index % 8] / 12), 0, 0.5, 0.1);
  },
  throw() {
    // quick rising whoosh-y glide
    const c = ac();
    if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(330, t);
    o.frequency.exponentialRampToValueAtTime(990, t + 0.35);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 0.45);
  },
  hook() {
    bell(659, 0, 0.4, 0.1);
  },
  hang() {
    [523, 659, 784, 1047].forEach((f, i) => bell(f, i * 0.07, 1.1, 0.12));
  },
  cabinDone() {
    [523, 659, 784, 1047, 1319].forEach((f, i) => bell(f, i * 0.12, 1.6, 0.14));
  },
  finale() {
    [392, 523, 659, 784, 1047, 784, 1047, 1319, 1568].forEach((f, i) => bell(f, i * 0.16, 2, 0.13));
  },
  error() {
    bell(220, 0, 0.3, 0.08);
  },
  // fireworks: a rising whistle, then a soft boom that's quieter far away
  whistle() {
    const c = ac();
    if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(700, t);
    o.frequency.exponentialRampToValueAtTime(1900, t + 1.3);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.018, t + 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 1.5);
  },
  boom(distance = 40) {
    const c = ac();
    if (!c || c.currentTime - lastFirework < 0.22) return;
    lastFirework = c.currentTime;
    const vol = Math.min(0.12, 3 / Math.max(25, distance));
    fireworkWash(1.9, 220, vol);
    fireworkWash(2.4, 1700, vol * 0.2, 0.12, true);
  },
  fireworkShimmer() {
    fireworkWash(2.1, 2100, 0.018, 0, true);
  },
  // "Jingle Bells" on the bells, to go with the fireworks
  jingle() {
    const N = { C: 523, D: 587, E: 659, F: 698, G: 784, A: 880, B: 988, c: 1047 };
    const tune = 'E1 E1 E2 E1 E1 E2 E1 G1 C1.5 D.5 E4 F1 F1 F1.5 F.5 F1 E1 E1 E.5 E.5 E1 D1 D1 E1 D2 G2 E1 E1 E2 E1 E1 E2 E1 G1 C1.5 D.5 E4 F1 F1 F1.5 F.5 F1 E1 E1 E.5 E.5 G1 G1 F1 D1 C4';
    const beat = 0.24;
    let at = 0.4;
    for (const n of tune.split(' ')) {
      const len = parseFloat(n.slice(1));
      bell(N[n[0]], at, Math.max(0.5, len * beat * 2.2), 0.1);
      bell(N[n[0]] / 2, at, Math.max(0.5, len * beat * 2.2), 0.04);
      at += len * beat;
    }
  },
  // A quiet winter breeze with a warm, flute-like chord for Santa's flyover.
  sleighPass(seconds = 9) {
    const c = ac();
    if (!c) return;
    const t = c.currentTime;
    const duration = Math.max(3, Math.min(15, seconds));
    const envelope = (gain, volume) => {
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(volume, t + duration * 0.3);
      gain.gain.setValueAtTime(volume, t + duration * 0.55);
      gain.gain.linearRampToValueAtTime(0, t + duration);
    };
    const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * duration), c.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const breeze = c.createBufferSource();
    breeze.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 650;
    filter.Q.value = 0.4;
    const windGain = c.createGain();
    envelope(windGain, 0.045);
    breeze.connect(filter).connect(windGain).connect(master);
    breeze.start(t); breeze.stop(t + duration);
    [196, 246.94, 293.66].forEach((frequency) => {
      const tone = c.createOscillator();
      tone.type = 'sine';
      tone.frequency.value = frequency;
      const gain = c.createGain();
      envelope(gain, 0.008);
      tone.connect(gain).connect(master);
      tone.start(t); tone.stop(t + duration);
    });
  },
  // short filtered noise bursts: snowball thud, ice crack, camera shutter
  snowThud() {
    noise(0.18, 'lowpass', 700, 0.22);
  },
  crack() {
    noise(0.12, 'highpass', 2500, 0.18);
    bell(1320, 0.04, 0.6, 0.08);
  },
  door() {
    noise(0.25, 'lowpass', 400, 0.3);
    [1568, 1976, 2349].forEach((f, i) => bell(f, 0.05 + i * 0.05, 0.5, 0.05)); // a little door jingle
  },
  crackle() {
    noise(0.03 + Math.random() * 0.04, 'highpass', 1800 + Math.random() * 2000, 0.05 + Math.random() * 0.06);
  },
  sip() {
    noise(0.35, 'bandpass', 600, 0.12);
  },
  shutter() {
    noise(0.05, 'bandpass', 3000, 0.25);
    noise(0.06, 'bandpass', 2200, 0.2, 0.09);
  },
};

export function setMusic(on) {
  getMusic();
  musicOn = on;
  if (on) music.play().catch(() => {});
  else music.pause();
  return musicOn;
}

// the <audio> element behind the music card (made on first use)
export function getMusic() {
  if (!music) {
    music = new Audio(MUSIC_SRC);
    music.loop = true;
    music.volume = 0.3;
    music.preload = 'metadata';
  }
  return music;
}

export function isMusicOn() {
  return musicOn;
}
