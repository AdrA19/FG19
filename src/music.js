// The game's own tune, played live from notes: a slow-building groove in A
// minor, 32 bars round. In pixel mode the same tune plays on square waves.
const BPM = 104, STEP = 60 / BPM / 4; // sixteenths
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
// One chord a bar: bass note, then the notes above it.
const CHORDS = [
  [45, 57, 60, 64, 67], [41, 57, 60, 64, 65], [38, 57, 60, 62, 65], [43, 55, 59, 62, 69],
  [45, 57, 60, 64, 71], [36, 55, 60, 64, 67], [38, 57, 60, 65, 69], [40, 56, 59, 62, 64],
];
const BASS = [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 2]; // 2: an octave up
const ARP = [1, 3, 2, 4, 3, 2, 4, 1];
// Lead line, two bars of sixteenths (0 = rest), then its answer.
const LEAD = [
  [76, 0, 0, 74, 0, 0, 72, 0, 0, 0, 69, 0, 72, 0, 74, 0, 72, 0, 0, 69, 0, 0, 67, 0, 0, 0, 0, 0, 64, 0, 67, 0],
  [69, 0, 0, 72, 0, 0, 74, 0, 0, 0, 77, 0, 76, 0, 74, 0, 71, 0, 0, 74, 0, 0, 67, 0, 0, 0, 0, 0, 0, 0, 0, 0],
];

export class Music {
  constructor(ctx, out, noise) {
    this.ctx = ctx; this.noise = noise;
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    this.gain.connect(out);
    this.level = 0; this.step = 0; this.next = 0;
    this.chip = false;
  }

  /** 0 = off. Fades over a moment. */
  setLevel(v) {
    if (v === this.level) return;
    this.level = v;
    this.gain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.15);
  }

  /** Call every frame: keeps the next moments of the tune lined up. */
  update(ahead = 0.3) {
    if (!this.level) return;
    const now = this.ctx.currentTime;
    if (this.next < now) this.next = now + 0.05; // just started, or the page was asleep
    for (; this.next < now + ahead; this.next += STEP) this.play(this.step++, this.next);
  }

  play(step, at) {
    const s = step % 16, bar = Math.floor(step / 16) % 32, part = bar >> 3; // four parts of eight bars
    const t = at + (s % 2 ? STEP * 0.12 : 0); // a little swing
    const chord = CHORDS[bar % 8], quiet = part === 3 && bar < 28;
    const drums = part > 0 && !quiet;
    if (s === 0) for (const n of chord.slice(1)) this.pad(hz(n), t, STEP * 17);
    if (BASS[s] && !quiet) this.note(hz(chord[0] + (BASS[s] === 2 ? 12 : 0)), t, 0.22, 0.3, 'triangle', 700);
    if (part > 0 && s % 2 === 0) this.note(hz(chord[ARP[(s / 2 + bar) % 8]] + 12), t, 0.16, quiet ? 0.05 : 0.07, 'sawtooth', 1800);
    if (drums && (s === 0 || s === 8 || (s === 11 && bar % 2))) this.kick(t);
    if (drums && (s === 4 || s === 12)) this.hiss(t, 0.14, 1700, 0.24);
    if (!quiet && s % 2 === 0) this.hiss(t, s % 4 === 2 ? 0.07 : 0.03, 8000, 0.07);
    if (bar === 31 && s >= 12) this.hiss(t, 0.1, 1700, 0.08 + (s - 12) * 0.05); // fill, and round again
    if (part >= 2 && !quiet) {
      const n = LEAD[(bar >> 1) % 2][(bar % 2) * 16 + s];
      if (n) this.note(hz(n), t, 0.3, 0.12, 'square', 2200);
    }
  }

  note(f, t, dur, vol, type, cut) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(), lp = this.ctx.createBiquadFilter();
    o.type = this.chip ? 'square' : type; o.frequency.value = f;
    if (this.chip) vol *= type === 'triangle' ? 0.35 : 0.6;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(this.chip ? 6000 : cut, t);
    if (!this.chip) lp.frequency.exponentialRampToValueAtTime(cut * 0.35, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(lp).connect(g).connect(this.gain); o.start(t); o.stop(t + dur + 0.02);
  }
  pad(f, t, dur) {
    if (this.chip) return; // four thin squares would only buzz
    for (const cents of [-6, 6]) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain(), lp = this.ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = cents;
      lp.type = 'lowpass'; lp.frequency.value = 650;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.028, t + 0.4); g.gain.setValueAtTime(0.028, t + dur - 0.3); g.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(lp).connect(g).connect(this.gain); o.start(t); o.stop(t + dur);
    }
  }
  kick(t) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g).connect(this.gain); o.start(t); o.stop(t + 0.24);
  }
  hiss(t, dur, freq, vol) {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise; f.type = freq > 5000 ? 'highpass' : 'bandpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.gain); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
}
