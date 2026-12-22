// All sounds are synthesised with WebAudio: no audio assets to load.
import { Music } from './music.js';

// The drum and claps of the home end, in eighths: 1 drum, 2 clap.
const CHANT = [1, 0, 1, 0, 2, 2, 0, 1, 1, 0, 1, 0, 2, 0, 2, 0], CHANT_STEP = 0.27;
export class Audio {
  constructor() {
    this.ctx = null;
    this.excite = 0;
    this.chant = { wait: 9, left: 0, step: 0, next: 0 };
  }

  /** Browsers only allow sound after a click or key press: call it from one. */
  start(given = null) {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!given && !AC) return;
    const ctx = given || new AC();
    this.ctx = ctx; this.given = !!given;
    this.master = ctx.createGain();
    this.master.gain.value = 0.6;
    const limit = ctx.createDynamicsCompressor(); // a goal, the crowd and the net at once must not crackle
    limit.threshold.value = -10; limit.ratio.value = 8;
    this.master.connect(limit).connect(ctx.destination);
    this.out = limit;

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

    // A few hundred people clapping
    const cbuf = (this.claps = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)), cd = cbuf.getChannelData(0);
    for (let n = 0; n < 420; n++) {
      const at = Math.floor(Math.random() * (cd.length - 900)), loud = 0.1 + Math.random() * 0.25, fade = 90 + Math.random() * 120;
      for (let i = 0; i < 900; i++) cd[at + i] += (Math.random() * 2 - 1) * loud * Math.exp(-i / fade);
    }

    // Crowd bed
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 600; bp.Q.value = 0.6;
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = 0;
    src.connect(bp).connect(this.crowdGain).connect(this.master);
    src.start();
    this.music = new Music(ctx, this.master, wbuf);
  }

  /** What you hear, as a stream to record. */
  stream() {
    if (!this.ctx?.createMediaStreamDestination) return null;
    if (!this.tapped) { this.tapped = this.ctx.createMediaStreamDestination(); this.out.connect(this.tapped); }
    return this.tapped.stream;
  }

  /** Sound can be made right now. While it can't, sounds must not pile up. */
  get on() { return !!this.ctx && (this.given || this.ctx.state === 'running'); }
  /** The page went out of sight, or came back. */
  sleep(on) { if (this.ctx) { if (on) this.ctx.suspend(); else this.ctx.resume(); } }

  setVolume(v) { if (this.master) this.master.gain.value = v; }

  kick(strength = 10) {
    const ctx = this.ctx; if (!this.on) return;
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
    const ctx = this.ctx; if (!this.on) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource();
    s.buffer = this.white;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol * 4, t); // the filter lets little through
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  post() {
    const ctx = this.ctx; if (!this.on) return;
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
    const ctx = this.ctx; if (!this.on) return;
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

  /** Many voices at once, sliding from one pitch to another: "ooh", "yeah", "aww". */
  voices(from, to, dur, vol, vowel = 600) {
    const ctx = this.ctx; if (!this.on) return;
    const t = ctx.currentTime;
    const out = ctx.createGain(), f = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = vowel; f.Q.value = 1.2;
    f2.type = 'lowpass'; f2.frequency.value = vowel * 2.5;
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(vol, t + dur * 0.2); out.gain.exponentialRampToValueAtTime(0.001, t + dur);
    f.connect(f2).connect(out).connect(this.master);
    for (let i = 0; i < 12; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), k = (i % 3 ? 1 : 1.5) * (0.9 + Math.random() * 0.2), late = Math.random() * 0.12;
      o.type = 'sawtooth'; g.gain.value = 0.12;
      o.frequency.setValueAtTime(from * k, t + late); o.frequency.exponentialRampToValueAtTime(to * k, t + dur);
      o.connect(g).connect(f); o.start(t + late); o.stop(t + dur);
    }
  }
  /** Close! */
  ooh() { this.voices(300, 190, 1.3, 0.55, 480); this.react(0.7); }
  /** The home crowd didn't like that. */
  boo() { this.voices(150, 125, 1.5, 0.45, 380); }
  applause(dur = 4, vol = 0.7) {
    const ctx = this.ctx; if (!this.on) return;
    const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.claps; s.loop = true;
    f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.5;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.4); g.gain.setValueAtTime(vol, t + dur * 0.5); g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + dur);
  }

  // Close to the grass
  step(speed) { this.noiseBurst(0.05, 380 + speed * 25, 0.12 + speed * 0.03); }
  tap() { this.noiseBurst(0.04, 700, 0.3); }
  slide() { this.noiseBurst(0.55, 1300, 0.16, 'bandpass'); }
  whoosh(strength) { this.noiseBurst(0.3, 700 + strength * 25, 0.22, 'bandpass'); }
  tackle() { this.kick(5); this.noiseBurst(0.12, 500, 0.35); }
  glove() { this.noiseBurst(0.07, 900, 0.5); this.noiseBurst(0.16, 240, 0.5); }

  /** Short run of notes: menus, and the final score. */
  notes(list, gap = 0.12, vol = 0.12, type = 'triangle') {
    const ctx = this.ctx; if (!this.on) return;
    list.forEach((n, i) => {
      const t = ctx.currentTime + i * gap, o = ctx.createOscillator(), g = ctx.createGain(), dur = i === list.length - 1 ? gap * 5 : gap * 1.6;
      o.type = type; o.frequency.value = 440 * 2 ** ((n - 69) / 12);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.01);
    });
  }
  click() { this.notes([81], 0.04, 0.22); }
  result(diff) { this.notes(diff > 0 ? [69, 72, 76, 81] : diff < 0 ? [69, 65, 62, 57] : [69, 72, 69], 0.16, 0.16); }

  goal(mine = true) {
    if (!mine) { this.voices(230, 130, 2, 0.6, 420); this.react(0.5); return; }
    this.voices(230, 330, 2.4, 0.4, 850);
    this.applause(5);
    this.react(2);
    const ctx = this.ctx; if (!this.on) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.brown; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + 0.4); g.gain.exponentialRampToValueAtTime(0.01, t + 5);
    s.connect(f).connect(g).connect(this.master); s.start(t); s.stop(t + 5);
  }

  /** Nobody in the stands while you're in the menus or paused. */
  hush() { this.excite = 0; this.chant.left = 0; if (this.crowdGain) this.crowdGain.gain.value = 0; }

  update(dt, tension) {
    if (!this.crowdGain) return;
    this.excite = Math.max(0, this.excite - dt * 0.6);
    this.crowdGain.gain.value = 0.14 + tension * 0.12 + this.excite * 0.25;
    if (this.stands) this.sing(dt, tension);
  }

  /** Every so often the home end starts drumming and clapping, louder near goal. */
  sing(dt, tension) {
    const c = this.chant;
    if (!this.on) return;
    if (!c.left) {
      if ((c.wait -= dt) > 0) return;
      c.left = CHANT.length * (3 + Math.floor(Math.random() * 3)); c.wait = 14 + Math.random() * 16; c.step = 0;
    }
    const now = this.ctx.currentTime;
    if (c.next < now) c.next = now + 0.05;
    for (; c.left && c.next < now + 0.2; c.next += CHANT_STEP, c.left--) {
      const hit = CHANT[c.step++ % CHANT.length], vol = 0.22 + tension * 0.18;
      if (hit === 1) this.drum(c.next, vol * 1.6); else if (hit === 2) this.clap(c.next, vol);
    }
  }
  drum(t, vol) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(105, t); o.frequency.exponentialRampToValueAtTime(62, t + 0.2);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.36);
  }
  clap(t, vol) { // not quite together
    const ctx = this.ctx;
    for (let i = 0; i < 5; i++) {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), at = t + Math.random() * 0.035;
      s.buffer = this.white; f.type = 'bandpass'; f.frequency.value = 1100 + Math.random() * 700;
      g.gain.setValueAtTime(vol * 0.6, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.09);
      s.connect(f).connect(g).connect(this.master); s.start(at, Math.random() * 0.5); s.stop(at + 0.1);
    }
  }
}
