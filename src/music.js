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

// European Nights, for the walk-out: a slow tune for choir and brass, D minor
// turning to D major at the end. Everything in beats: [when, how long, notes].
const BEAT = 0.72;
const CHOIR = [[0, 4, 50, 57, 62, 65], [4, 4, 46, 58, 62, 65], [8, 2, 53, 57, 60, 65], [10, 2, 48, 55, 60, 64], [12, 2, 43, 55, 58, 62], [14, 2, 45, 57, 61, 64], [16, 5, 50, 57, 62, 66]];
const BRASS = [[0, 1.5, 74], [1.5, 0.5, 76], [2, 1, 77], [3, 1, 81], [4, 1.5, 82], [5.5, 0.5, 81], [6, 2, 77], [8, 1, 81], [9, 0.5, 79], [9.5, 0.5, 77], [10, 1, 76], [11, 1, 79], [12, 1, 82], [13, 1, 79], [14, 1, 81], [15, 1, 85], [16, 4, 86]];
const DRUM = [[0, 45], [4, 41], [8, 41], [10, 36], [12, 43], [14, 45], [15, 45], [15.25, 45], [15.5, 45], [15.75, 45], [16, 38]];
const HYMN = [
  ...CHOIR.map(([b, n, ...notes]) => ({ at: b * BEAT, play: (m, t) => { for (const x of notes) m.voice(hz(x), t, n * BEAT, 0.034 + b * 0.0012); } })),
  ...BRASS.map(([b, n, x]) => ({ at: b * BEAT, play: (m, t) => { m.brass(hz(x), t, n * BEAT, 0.045 + b * 0.002); if (b >= 8) m.brass(hz(x - 12), t, n * BEAT, 0.04); } })),
  ...DRUM.map(([b, x]) => ({ at: b * BEAT, play: (m, t) => m.timpani(hz(x), t, b === 16 ? 0.5 : 0.22 + b * 0.01) })),
  { at: 16 * BEAT, play: (m, t) => m.hiss(t, 2.4, 6500, 0.09) }, // cymbals
].sort((a, b) => a.at - b.at);

export class Music {
  constructor(ctx, out, noise) {
    this.ctx = ctx; this.out = out; this.noise = noise;
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    this.gain.connect(out);
    this.level = 0; this.step = 0; this.next = 0;
    this.chip = false;
  }

  /** 0 = off. Fades over a moment. */
  setLevel(v, secs = 0.15) {
    if (v === this.level) return;
    this.level = v;
    this.gain.gain.setTargetAtTime(v, this.ctx.currentTime, secs);
  }

  /** Call every frame: keeps the next moments of the tune lined up. */
  update(ahead = 0.3) {
    if (!this.level) return;
    const now = this.ctx.currentTime;
    if (this.next < now) this.next = now + 0.05; // just started, or the page was asleep
    for (; this.next < now + ahead; this.next += STEP) this.play(this.step++, this.next);
  }

  /** The tune of European Nights, `t` seconds in: call it every frame from the start. Standing still, it holds. */
  hymn(t, ahead = 0.3) {
    if (!this.hall) this.echo();
    if (t < (this.was ?? 0)) this.step = 0; // from the top
    this.was = t;
    for (; this.step < HYMN.length && HYMN[this.step].at < t + ahead; this.step++) {
      const { at, play } = HYMN[this.step];
      if (at > t - 0.2) play(this, this.ctx.currentTime + Math.max(0.01, at - t)); // later than that, it is left out
    }
  }
  /** The sound of a big stadium around it. */
  echo() {
    const { ctx } = this, n = Math.floor(ctx.sampleRate * 1.7), room = ctx.createBuffer(2, n, ctx.sampleRate), wet = ctx.createGain();
    for (let c = 0; c < 2; c++) { const x = room.getChannelData(c); for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
    this.hall = ctx.createConvolver(); this.hall.buffer = room;
    wet.gain.value = 0.45;
    this.gain.connect(this.hall).connect(wet).connect(this.out);
  }
  /** One singer of a choir: slow to start, a little out of tune with each other, an open "ah". */
  voice(f, t, dur, vol) {
    if (this.chip) { this.note(f, t, dur, vol * 1.2, 'triangle', 6000); return; }
    const { ctx } = this, g = ctx.createGain(), lp = ctx.createBiquadFilter(), ah = ctx.createBiquadFilter(), end = t + dur + 0.25;
    lp.type = 'lowpass'; lp.frequency.value = 1300;
    ah.type = 'peaking'; ah.frequency.value = 760; ah.Q.value = 1.6; ah.gain.value = 9;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.22); g.gain.setValueAtTime(vol, t + dur - 0.1); g.gain.linearRampToValueAtTime(0, end);
    for (const cents of [-9, 1, 8]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = f; o.detune.setValueAtTime(cents, t); o.detune.linearRampToValueAtTime(-cents, end);
      o.connect(ah); o.start(t); o.stop(end);
    }
    ah.connect(lp).connect(g).connect(this.gain);
  }
  /** A horn: it opens up as it is blown, and trembles a little on a long note. */
  brass(f, t, dur, vol) {
    if (this.chip) { this.note(f, t, dur, vol * 1.6, 'square', 6000); return; }
    const { ctx } = this, g = ctx.createGain(), lp = ctx.createBiquadFilter(), end = t + dur + 0.06;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 1.2, t); lp.frequency.linearRampToValueAtTime(f * 4, t + 0.1); lp.frequency.linearRampToValueAtTime(f * 2.6, end);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.06); g.gain.setValueAtTime(vol * 0.85, t + dur - 0.05); g.gain.linearRampToValueAtTime(0, end);
    for (const cents of [-4, 5]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = cents;
      if (dur > 1) { const v = ctx.createOscillator(), deep = ctx.createGain(); v.frequency.value = 5; deep.gain.setValueAtTime(0, t + 0.3); deep.gain.linearRampToValueAtTime(9, t + 0.8); v.connect(deep).connect(o.detune); v.start(t); v.stop(end); }
      o.connect(lp); o.start(t); o.stop(end);
    }
    lp.connect(g).connect(this.gain);
  }
  timpani(f, t, vol) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.frequency.setValueAtTime(f * 1.25, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1);
    o.connect(g).connect(this.gain); o.start(t); o.stop(t + 1.02);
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
