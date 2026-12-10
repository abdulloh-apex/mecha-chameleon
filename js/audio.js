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
    }
  }

  // ---------- music ----------
  music(mood) {
    if (mood === this.mood) return;
    this.mood = mood; this.step = 0;
    if (this.ctx) this.nextTime = this.ctx.currentTime + 0.1;
  }

  schedule() {
    if (!this.ctx || !this.mood) return;
    const tempo = this.mood === 'seek' ? 132 : this.mood === 'menu' ? 104 : 116;
    const sixteenth = 60 / tempo / 4;
    const prog = this.mood === 'seek'
      ? [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]
      : [[48, 52, 55], [57, 60, 64], [53, 57, 60], [55, 59, 62]];
    while (this.nextTime < this.ctx.currentTime + 0.3) {
      const s = this.step; const bar = Math.floor(s / 16) % 4; const i = s % 16; const chord = prog[bar];
      const at = this.nextTime - this.ctx.currentTime;
      const hz = n => 440 * Math.pow(2, (n - 69) / 12);
      if (i % 4 === 0) this.tone(hz(chord[0] - 12), sixteenth * 3.5, { type: 'sine', vol: 0.5, at, out: this.mus });
      if (this.mood !== 'menu' || i % 2 === 0) {
        const pat = this.mood === 'seek' ? [0, 2, 1, 2, 0, 2, 1, 0] : [0, 1, 2, 1, 2, 0, 1, 2];
        if ([0, 3, 6, 8, 10, 12, 14].includes(i) || (this.mood === 'menu' && i % 4 === 2)) {
          const n = chord[pat[(i / 2) % 8 | 0]] + 12;
          this.tone(hz(n), sixteenth * 2.2, { type: 'triangle', vol: 0.16, at, out: this.mus });
        }
      }
      if (this.mood === 'seek' && i % 2 === 0) this.noise(0.04, { vol: i % 4 === 2 ? 0.08 : 0.04, freq: 8000, q: 0.7, at, type: 'highpass', out: this.mus });
      if (this.mood === 'hide' && i % 8 === 4) this.noise(0.06, { vol: 0.05, freq: 6000, q: 0.7, at, type: 'highpass', out: this.mus });
      this.nextTime += sixteenth; this.step++;
    }
  }
}
