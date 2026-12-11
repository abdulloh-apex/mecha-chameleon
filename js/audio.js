// All sound is synthesized: no files to load.
export class Sound {
  constructor() { this.ctx = null; this.sfxOn = true; this.musicOn = true; this.mood = null; this.step = 0; }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    this.ctx = new AC();
    const comp = this.ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.connect(this.ctx.destination);
    this.master = this.ctx.createGain(); this.master.gain.value = 0.9; this.master.connect(comp);
    this.sfx = this.ctx.createGain(); this.sfx.gain.value = this.sfxOn ? 0.8 : 0; this.sfx.connect(this.master);
    this.mus = this.ctx.createGain(); this.mus.gain.value = this.musicOn ? 0.32 : 0; this.mus.connect(this.master);
    const len = this.ctx.sampleRate;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.timer = setInterval(() => this.schedule(), 90);
    if (this.mood) this.nextTime = this.ctx.currentTime + 0.1;
  }

  setSfx(on) { this.sfxOn = on; if (this.sfx) this.sfx.gain.value = on ? 0.8 : 0; }
  setMusic(on) { this.musicOn = on; if (this.mus) this.mus.gain.setTargetAtTime(on ? 0.32 : 0, this.ctx.currentTime, 0.1); }

  tone(f, dur, { type = 'sine', vol = 0.3, to = null, at = 0, attack = 0.005, out = null } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out || this.sfx); o.start(t); o.stop(t + dur + 0.02);
  }

  noise(dur, { vol = 0.2, freq = 1200, q = 0.8, to = null, at = 0, type = 'bandpass', out = null } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + at;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out || this.sfx); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  play(name) {
    if (!this.ctx || !this.sfxOn) return;
    switch (name) {
      case 'click': this.tone(660, 0.07, { type: 'triangle', vol: 0.18, to: 880 }); break;
      case 'pop': this.tone(420, 0.12, { vol: 0.3, to: 900 }); break;
      case 'splat': this.noise(0.18, { vol: 0.35, freq: 900, to: 200, type: 'lowpass' }); this.tone(180, 0.12, { vol: 0.15, to: 90 }); break;
      case 'dab': this.noise(0.06, { vol: 0.05, freq: 2400, q: 1.5 }); break;
      case 'dropper': this.tone(520, 0.08, { vol: 0.25, to: 300 }); this.tone(700, 0.1, { vol: 0.2, at: 0.07, to: 1100 }); break;
      case 'snap': this.noise(0.08, { vol: 0.4, freq: 4000, q: 0.5 }); this.noise(0.35, { vol: 0.2, freq: 3000, to: 600, at: 0.05 }); this.tone(1200, 0.25, { type: 'triangle', vol: 0.12, at: 0.06, to: 2400 }); break;
      case 'pose': this.tone(300, 0.1, { type: 'triangle', vol: 0.2, to: 520 }); break;
      case 'jump': this.tone(300, 0.16, { type: 'square', vol: 0.07, to: 640 }); break;
      case 'tick': this.tone(1000, 0.05, { type: 'square', vol: 0.06 }); break;
      case 'go': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.25, { type: 'triangle', vol: 0.2, at: i * 0.07 })); break;
      case 'curious': this.tone(700, 0.12, { type: 'triangle', vol: 0.18 }); this.tone(950, 0.16, { type: 'triangle', vol: 0.18, at: 0.12 }); break;
      case 'spotted': this.tone(220, 0.25, { type: 'sawtooth', vol: 0.18, to: 440 }); this.tone(880, 0.18, { type: 'square', vol: 0.1, at: 0.05 }); break;
      case 'caught': this.tone(880, 0.5, { type: 'sawtooth', vol: 0.15, to: 110 }); this.noise(0.5, { vol: 0.2, freq: 3000, to: 300 }); break;
      case 'found': [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.18, { type: 'triangle', vol: 0.18, at: i * 0.06 })); this.tone(300, 0.12, { vol: 0.3, to: 900 }); break;
      case 'miss': this.tone(200, 0.22, { type: 'square', vol: 0.1, to: 120 }); break;
      case 'scan': this.tone(300, 0.7, { vol: 0.2, to: 1400 }); this.tone(600, 0.7, { type: 'triangle', vol: 0.06, to: 2800 }); break;
      case 'win': [523, 659, 784, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', vol: 0.22, at: i * 0.11 })); break;
      case 'lose': [392, 349, 311, 262].forEach((f, i) => this.tone(f, 0.35, { type: 'triangle', vol: 0.2, at: i * 0.16 })); break;
      case 'whoosh': this.noise(0.45, { vol: 0.25, freq: 400, to: 2400, q: 1.2 }); break;
      // taunts: silly noises a hider makes on purpose
      case 'taunt0': [0, 0.14, 0.28].forEach((t, i) => this.tone(520 + i * 140, 0.12, { type: 'square', vol: 0.1, at: t, to: 380 + i * 140 })); break;   // nyah nyah
      case 'taunt1': this.tone(300, 0.5, { type: 'sawtooth', vol: 0.09, to: 900 }); this.tone(900, 0.35, { type: 'sawtooth', vol: 0.07, at: 0.45, to: 260 }); break; // slide whistle
      case 'taunt2': [0, 0.09, 0.18, 0.27].forEach((t, i) => this.tone(i % 2 ? 340 : 260, 0.08, { type: 'square', vol: 0.12, at: t })); this.noise(0.25, { vol: 0.08, freq: 700, at: 0.36 }); break; // honk honk
      case 'taunt3': this.tone(1200, 0.08, { vol: 0.2, to: 1800 }); this.tone(1500, 0.12, { vol: 0.2, at: 0.1, to: 2200 }); this.tone(900, 0.2, { type: 'triangle', vol: 0.12, at: 0.2, to: 600 }); break; // tweet
      case 'bonk': this.tone(220, 0.16, { type: 'square', vol: 0.18, to: 110 }); this.noise(0.08, { vol: 0.3, freq: 1600, q: 1.4 }); this.tone(1400, 0.18, { type: 'triangle', vol: 0.1, at: 0.03, to: 2000 }); break;
      case 'eek': this.tone(900, 0.12, { type: 'square', vol: 0.12, to: 1700 }); this.tone(1700, 0.2, { type: 'square', vol: 0.1, at: 0.11, to: 1300 }); break;
      case 'run': this.noise(0.12, { vol: 0.08, freq: 500, q: 1.2 }); break;
      case 'level': [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.35, { type: 'square', vol: 0.08, at: i * 0.08 })); this.tone(1568, 0.6, { type: 'triangle', vol: 0.15, at: 0.42 }); break;
      case 'quest': [784, 1046, 1318].forEach((f, i) => this.tone(f, 0.22, { type: 'triangle', vol: 0.2, at: i * 0.09 })); break;
      case 'coin': this.tone(988, 0.08, { type: 'square', vol: 0.08 }); this.tone(1318, 0.25, { type: 'square', vol: 0.08, at: 0.07 }); break;
      case 'join': this.tone(523, 0.12, { type: 'triangle', vol: 0.2 }); this.tone(784, 0.18, { type: 'triangle', vol: 0.2, at: 0.1 }); break;
      case 'leave': this.tone(784, 0.12, { type: 'triangle', vol: 0.18 }); this.tone(523, 0.18, { type: 'triangle', vol: 0.18, at: 0.1 }); break;
      case 'beep': this.tone(880, 0.12, { type: 'square', vol: 0.09 }); break;
      case 'power': this.tone(330, 0.3, { type: 'sawtooth', vol: 0.07, to: 1320 }); this.tone(660, 0.25, { type: 'triangle', vol: 0.14, at: 0.12, to: 1760 }); this.noise(0.2, { vol: 0.08, freq: 3000, at: 0.05 }); break;
      case 'beepHi': this.tone(1320, 0.3, { type: 'square', vol: 0.1 }); break;
    }
  }

  // ---------- music ----------
  // A little band made of oscillators: drums, bass, chords and a tune.
  // intensity (0..1) speeds it up and adds drums when time is running out.
  music(mood) {
    if (mood === this.mood) return;
    this.mood = mood; this.step = 0; this.intensity = 0;
    if (this.ctx) this.nextTime = this.ctx.currentTime + 0.1;
  }
  setIntensity(v) { this.intensity = Math.max(0, Math.min(1, v)); }

  kick(at) { this.tone(150, 0.16, { vol: 0.55, to: 45, at, out: this.mus }); }
  snare(at, v = 0.16) { this.noise(0.12, { vol: v, freq: 1900, q: 0.9, at, out: this.mus }); this.tone(190, 0.07, { type: 'triangle', vol: 0.1, at, out: this.mus }); }
  hat(at, v = 0.05) { this.noise(0.035, { vol: v, freq: 8500, q: 0.7, at, type: 'highpass', out: this.mus }); }

  schedule() {
    if (!this.ctx || !this.mood || !this.musicOn) { if (this.ctx) this.nextTime = this.ctx.currentTime + 0.1; return; }
    const M = SONGS[this.mood] || SONGS.menu; const I = this.intensity || 0;
    const tempo = M.tempo * (1 + I * 0.12);
    const sixteenth = 60 / tempo / 4;
    const hz = n => 440 * Math.pow(2, (n - 69) / 12);
    while (this.nextTime < this.ctx.currentTime + 0.3) {
      const s = this.step; const bar = Math.floor(s / 16) % M.prog.length; const i = s % 16; const chord = M.prog[bar];
      const at = Math.max(0, this.nextTime - this.ctx.currentTime);
      const section = Math.floor(s / (16 * M.prog.length)) % 2;   // A and B halves
      // drums
      if (M.kick.includes(i) || (I > 0.5 && i === 10)) this.kick(at);
      if (M.snare.includes(i)) this.snare(at);
      if (i % 2 === 0 || I > 0.3) this.hat(at, i % 4 === 2 ? 0.06 : 0.035);
      // bass
      const bn = M.bass[i]; if (bn != null) this.tone(hz(chord[0] - 24 + bn), sixteenth * 1.8, { type: 'triangle', vol: 0.42, at, out: this.mus });
      // chord stabs
      if (M.stab.includes(i)) for (const n of chord) this.tone(hz(n), sixteenth * 1.4, { type: 'square', vol: 0.025, at, out: this.mus });
      // tune: notes taken from the chord and the scale, a different line in each half
      const line = section ? M.tuneB : M.tuneA; const step = line[(bar * 16 + i) % line.length];
      if (step != null) {
        const n = M.root + M.scale[((step % M.scale.length) + M.scale.length) % M.scale.length] + 12 * Math.floor(step / M.scale.length) + 12;
        this.tone(hz(n), sixteenth * (M.legato || 1.6), { type: M.lead || 'triangle', vol: 0.13, at, out: this.mus });
      }
      this.nextTime += sixteenth; this.step++;
    }
  }
}

const _ = null;
const SONGS = {
  menu: {
    tempo: 112, root: 60, scale: [0, 2, 4, 7, 9],
    prog: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]],
    kick: [0, 8], snare: [4, 12], stab: [2, 6, 10, 14],
    bass: [0, _, _, 0, _, _, 7, _, 0, _, _, 0, _, 12, _, 7],
    tuneA: [5, _, 7, _, 8, _, 7, _, 5, _, 4, _, 2, _, _, _, 4, _, 5, _, 7, _, 5, _, 4, _, 2, _, 0, _, _, _, 2, _, 4, _, 5, _, 4, _, 2, _, 0, _, 2, _, _, _, 4, _, 2, _, 4, _, 5, _, 7, _, _, _, _, _, _, _],
    tuneB: [7, _, _, 8, _, _, 9, _, 8, _, 7, _, 5, _, _, _, 7, _, _, 5, _, _, 4, _, 5, _, 4, _, 2, _, _, _, 0, _, 2, _, 4, _, 5, _, 7, _, 5, _, 4, _, _, _, 5, _, 4, _, 2, _, 4, _, 0, _, _, _, _, _, _, _],
  },
  lobby: {
    tempo: 98, root: 62, scale: [0, 3, 5, 7, 10], lead: 'sine', legato: 2.4,
    prog: [[62, 65, 69], [58, 62, 65], [60, 64, 67], [57, 60, 64]],
    kick: [0, 7, 10], snare: [4, 12], stab: [4, 12],
    bass: [0, _, _, _, _, _, _, 0, _, _, 7, _, _, _, _, _],
    tuneA: [5, _, _, _, 4, _, 3, _, _, _, 2, _, _, _, _, _, 3, _, _, _, 4, _, 5, _, _, _, 7, _, _, _, _, _],
    tuneB: [7, _, _, _, 6, _, 5, _, _, _, 4, _, _, _, _, _, 5, _, 4, _, 3, _, 2, _, _, _, 0, _, _, _, _, _],
  },
  hide: {
    tempo: 118, root: 60, scale: [0, 2, 4, 5, 7, 9, 11],
    prog: [[60, 64, 67], [65, 69, 72], [57, 60, 64], [55, 59, 62]],
    kick: [0, 6, 8], snare: [4, 12], stab: [3, 11],
    bass: [0, _, 0, _, _, _, 7, _, 0, _, 0, _, 5, _, 7, _],
    tuneA: [4, _, 4, 5, 6, _, 4, _, 2, _, 4, _, _, _, _, _, 3, _, 3, 4, 5, _, 3, _, 1, _, 3, _, _, _, _, _, 2, _, 2, 3, 4, _, 2, _, 0, _, 2, _, 4, _, 6, _, 4, _, _, _, 5, _, 4, _, 1, _, _, _, _, _, _, _],
    tuneB: [7, _, 6, _, 7, _, 9, _, 7, _, 6, _, 4, _, _, _, 5, _, 4, _, 5, _, 7, _, 5, _, 4, _, 2, _, _, _, 4, _, 5, _, 6, _, 7, _, 9, _, 7, _, 6, _, 4, _, 5, _, 4, _, 2, _, 1, _, _, _, _, _, _, _],
  },
  seek: {
    tempo: 132, root: 57, scale: [0, 2, 3, 5, 7, 8, 10], lead: 'square', legato: 1.2,
    prog: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59]],
    kick: [0, 3, 8, 11], snare: [4, 12], stab: [6, 14],
    bass: [0, _, 0, 0, _, _, 0, _, 0, _, 0, 0, _, _, 7, _],
    tuneA: [4, _, _, 4, 3, _, 4, _, _, _, 6, _, 4, _, _, _, 2, _, _, 2, 1, _, 2, _, _, _, 4, _, 2, _, _, _, 3, _, _, 3, 2, _, 3, _, _, _, 5, _, 3, _, _, _, 1, _, 2, _, 3, _, 4, _, _, _, _, _, _, _, _, _],
    tuneB: [7, _, 6, _, 4, _, 6, _, 7, _, 9, _, 7, _, _, _, 5, _, 4, _, 2, _, 4, _, 5, _, 7, _, 5, _, _, _, 6, _, 5, _, 3, _, 5, _, 6, _, 8, _, 6, _, _, _, 4, _, 3, _, 2, _, 1, _, 0, _, _, _, _, _, _, _],
  },
};
