// All sounds are synthesised with WebAudio: no audio assets to load.
export class Audio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.excite = 0;
  }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0.6;
    this.master.connect(ctx.destination);

    // Noise buffer shared by crowd and impacts
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    this.brown = buf;
    const wbuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const wd = wbuf.getChannelData(0);
    for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;
    this.white = wbuf;

    // Crowd bed
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 600; bp.Q.value = 0.6;
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = 0.18;
    src.connect(bp).connect(this.crowdGain).connect(this.master);
    src.start();
  }

  setVolume(v) { if (this.master) this.master.gain.value = v; }

  kick(strength = 10) {
    const ctx = this.ctx; if (!ctx || !this.enabled) return;
    const t = ctx.currentTime;
    const v = Math.min(1, strength / 28);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(180 + v * 60, t);
    o.frequency.exponentialRampToValueAtTime(50, t + 0.12);
    g.gain.setValueAtTime(0.25 + v * 0.6, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + 0.16);
    this.noiseBurst(0.06, 1800, 0.25 * v + 0.05);
  }

  noiseBurst(dur, freq, vol, type = 'lowpass') {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource();
    s.buffer = this.white;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  post() {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    for (const f of [520, 1310, 2150]) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = f; o.type = 'sine';
      g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
      o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.9);
    }
    this.react(0.8);
  }

  /** Ball rattling the cage. */
  fence(strength = 5) { this.noiseBurst(0.22, 2600, Math.min(0.3, 0.04 + strength * 0.012), 'bandpass'); }

  net() { this.noiseBurst(0.25, 900, 0.18, 'bandpass'); }

  whistle(long = false) {
    const ctx = this.ctx; if (!ctx || !this.enabled) return;
    const t = ctx.currentTime;
    const blasts = long ? [[0, 0.35], [0.45, 0.35], [0.9, 0.9]] : [[0, 0.32]];
    for (const [st, dur] of blasts) {
      const o = ctx.createOscillator(); const lfo = ctx.createOscillator(); const lg = ctx.createGain(); const g = ctx.createGain();
      o.frequency.value = 2900; lfo.frequency.value = 38; lg.gain.value = 120;
      lfo.connect(lg).connect(o.frequency);
      g.gain.setValueAtTime(0, t + st);
      g.gain.linearRampToValueAtTime(0.12, t + st + 0.02);
      g.gain.setValueAtTime(0.12, t + st + dur - 0.05);
      g.gain.linearRampToValueAtTime(0, t + st + dur);
      o.connect(g).connect(this.master);
      o.start(t + st); lfo.start(t + st); o.stop(t + st + dur); lfo.stop(t + st + dur);
    }
  }

  // Crowd swells: excitement decays over time.
  react(amount) { this.excite = Math.min(1.5, this.excite + amount); }

  goal() {
    this.react(2);
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.brown; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + 0.4); g.gain.exponentialRampToValueAtTime(0.01, t + 5);
    s.connect(f).connect(g).connect(this.master); s.start(t); s.stop(t + 5);
  }

  /** Nobody in the stands while you're in the menus or paused. */
  hush() { this.excite = 0; if (this.crowdGain) this.crowdGain.gain.value = 0; }

  update(dt, tension) {
    if (!this.crowdGain) return;
    this.excite = Math.max(0, this.excite - dt * 0.6);
    this.crowdGain.gain.value = 0.14 + tension * 0.12 + this.excite * 0.25;
  }
}
