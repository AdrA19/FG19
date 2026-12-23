// Sound: short recordings from sounds/ (see sounds/README.md), played with a
// little variety, from where they happen on the pitch, over a living crowd.
import { Music } from './music.js';

// How many versions there are of each: sounds/kick-1.mp3, kick-2.mp3, ...
const SOUNDS = {
  kick: 3, shot: 3, tap: 3, bounce: 2, step: 4, slide: 2, tackle: 2, catch: 2, net: 2, post: 2, fence: 2, whoosh: 1, whistle: 2, drum: 1, clap: 2, click: 1,
  calm: 1, loud: 1, roar: 2, cheer: 2, chant: 1, english: 3, spanish: 3, samba: 1, applause: 1, ooh: 2, groan: 1, boo: 1,
};
// Crowd that goes round without a seam, and how long one round is.
const BEDS = { calm: 12, loud: 8.5, samba: 57.6 };
// Drum and claps between the songs, in eighths: 1 drum, 2 clap. `step`: seconds each.
const RHYTHMS = {
  english: { step: 0.2, line: [2, 0, 2, 0, 2, 2, 2, 0, 2, 2, 2, 2, 0, 1, 1, 0] },
  spanish: { step: 0.23, line: [1, 0, 2, 1, 0, 2, 1, 0, 2, 0, 2, 0] },
};
const MEME_SONGS = ['goofy', 'clumsy', 'comedy', 'cat'];
const HERE = { vol: 1, pan: 0 };

export class Audio {
  constructor() {
    this.ctx = null;
    this.excite = 0;
    this.terraces = ['english', 'spanish']; // how the home end sings
    this.fans = 0; // 1 in a full stadium, less by the cage, none in practice
    this.chant = { wait: 9, left: 0, step: 0, next: 0 };
    this.clips = {}; // name: decoded versions
    this.last = {};
    this.beds = {}; this.said = {}; this.shouts = [];
    this.songs = []; this.tunes = MEME_SONGS.map((f) => this.fetch(`songs/${f}`));
    // Fetched at once, so they are ready by the time there may be sound.
    this.files = Object.entries(SOUNDS).flatMap(([name, n]) => Array.from({ length: n }, (_, i) => ({ name, i, data: this.fetch(`${name}-${i + 1}`) })));
  }

  async fetch(file) {
    const packed = window.fg19sounds?.[file]; // the one-file version carries them inside
    try {
      if (packed) return Uint8Array.from(atob(packed), (c) => c.charCodeAt(0)).buffer;
      const r = await fetch(`sounds/${file}.mp3`);
      return r.ok ? await r.arrayBuffer() : null;
    } catch { return null; }
  }

  /** Browsers only allow sound after a click or key press: call it from one. */
  start(given = null) {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!given && !AC) return;
    const ctx = given || new AC();
    this.ctx = ctx; this.given = !!given;
    this.master = ctx.createGain();
    this.master.gain.value = 1;
    // A goal, the crowd and the net at once must not crackle: above 0.7 it bends
    // instead of cutting off. (A compressor here would swallow every kick.)
    const half = ctx.createGain(), limit = ctx.createWaveShaper();
    half.gain.value = 0.5;
    limit.curve = Float32Array.from({ length: 1025 }, (_, i) => { const x = i / 256 - 2, a = Math.abs(x); return a < 0.7 ? x : Math.sign(x) * (0.7 + 0.29 * Math.tanh((a - 0.7) / 0.29)); });
    this.master.connect(half).connect(limit).connect(ctx.destination);
    this.out = limit;
    // Everything but the music, with a slider of its own.
    this.effects = ctx.createGain();
    this.effects.connect(this.master);
    this.jokes = ctx.createGain();
    this.jokes.connect(this.master);
    this.crowd = ctx.createGain();
    this.crowd.connect(this.effects);

    const white = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), wd = white.getChannelData(0);
    for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;
    this.music = new Music(ctx, this.master, white);
    this.tunes.forEach((data, i) => data.then((d) => d && ctx.decodeAudioData(d)).then((b) => { this.songs[i] = b; }).catch(() => { /* this one stays silent */ }));
    for (const f of this.files) {
      f.data.then((d) => d && ctx.decodeAudioData(d)).then((buffer) => {
        if (!buffer) return;
        // They start with a moment of silence: skip it, or every kick is late.
        const x = buffer.getChannelData(0);
        let at = 0;
        while (at < x.length && Math.abs(x[at]) < 0.03) at++;
        (this.clips[f.name] ||= [])[f.i] = { buffer, at: Math.max(0, at / buffer.sampleRate - 0.002) };
      }).catch(() => { /* this one stays silent */ });
    }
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

  /** Of everything but the music and the meme sounds. */
  setVolume(v) { if (this.effects) this.effects.gain.value = v; }
  setJokes(v) { if (this.jokes) this.jokes.gain.value = v; }

  /**
   * Play one version of a sound, never the same twice running.
   * at: { vol, pan } of where it happens; rate: speed and pitch; secs: stop after so long.
   */
  play(name, vol = 1, { at = HERE, rate = 1, vary = 0.05, delay = 0, secs = 0, fade = 0.8, which = null, bus = this.effects, skip = 0, rise = 0 } = {}) {
    const list = this.clips[name]?.filter(Boolean);
    if (!this.on || !list?.length || vol * at.vol < 0.004) return null;
    let i = which ?? Math.floor(Math.random() * list.length);
    if (which === null && list.length > 1 && i === this.last[name]) i = (i + 1) % list.length;
    this.last[name] = i;
    const { ctx } = this, { buffer, at: lead } = list[Math.min(i, list.length - 1)], t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buffer; s.playbackRate.value = rate * (1 + (Math.random() - 0.5) * 2 * vary);
    const loud = vol * at.vol;
    if (rise) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + rise); } else g.gain.setValueAtTime(loud, t);
    if (secs) { g.gain.setValueAtTime(loud, t + Math.max(rise, secs - fade)); g.gain.linearRampToValueAtTime(0, t + secs); }
    let end = s.connect(g);
    if (at.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = at.pan; end = end.connect(p); }
    end.connect(bus);
    s.start(t, lead + skip);
    if (secs) s.stop(t + secs + 0.02);
    return s;
  }

  /** One of your meme sounds. Each plays to its end, over the others. */
  meme(clip) {
    const on = this.memesOn ||= new Set(); // what can still be heard, to be stopped: see noMemes
    if (clip.url) { // played from where it is; each time a new one, so they can overlap
      if (!this.jokes?.gain.value) return;
      const tag = clip.tag.cloneNode();
      tag.volume = Math.min(1, this.jokes.gain.value);
      const one = { stop: () => { one.gone = true; tag.pause(); } };
      on.add(one); tag.onended = () => on.delete(one);
      tag.play().then(() => { if (one.gone) tag.pause(); else setTimeout(() => { tag.pause(); on.delete(one); }, clip.secs * 1000); }).catch(() => { on.delete(one); /* no connection */ });
      return;
    }
    this.clips.meme = [clip];
    const s = this.play('meme', 1, { vary: 0, bus: this.jokes });
    if (s) { on.add(s); s.onended = () => on.delete(s); }
  }
  /** Back in the menus: none of them plays on. */
  noMemes() { for (const s of this.memesOn || []) try { s.stop(); } catch { /* it had ended */ } this.memesOn?.clear(); this.memeSongs(0); }

  // ---------------------------------------------------------------- the ball
  /** struck: hard, low and lofted kicks all sound the same, only louder the harder they are. The rest are touches. */
  kick(strength = 10, at = HERE, struck = false) {
    const v = Math.min(1, strength / 28);
    if (struck) { this.play('shot', 0.4 + v * 0.7, { at, rate: 0.94 + v * 0.1 }); if (strength > 20) this.play('whoosh', 0.35, { at, rate: 0.8 + v * 0.5 }); } else this.play('kick', 0.22 + v * 0.75, { at, rate: 0.9 + v * 0.2 });
  }
  tap(at) { this.play('tap', 0.5, { at, vary: 0.09 }); }
  bounce(strength, at) { this.play('bounce', Math.min(0.8, strength * 0.075), { at, vary: 0.08 }); }
  glove(at) { this.play('catch', 0.9, { at }); }
  tackle(at) { this.play('tackle', 0.8, { at }); }
  slide(at) { this.play('slide', 0.7, { at }); }
  step(speed) { this.play('step', 0.1 + speed * 0.035, { rate: 0.9 + speed * 0.02, vary: 0.1 }); }
  post(at) { this.play('post', 0.9, { at, vary: 0.03 }); }
  /** Ball rattling the cage. */
  fence(strength = 5, at = HERE) { this.play('fence', Math.min(0.9, 0.12 + strength * 0.05), { at, vary: 0.1 }); }
  net(at) { this.play('net', 0.85, { at }); }
  whistle(long = false) { this.play('whistle', 0.5, { which: long ? 1 : 0, vary: 0.012 }); }

  // --------------------------------------------------------------- the menus
  /** Short run of notes: menus, and the final score. */
  notes(list, gap = 0.12, vol = 0.12, type = 'triangle') {
    const ctx = this.ctx; if (!this.on) return;
    list.forEach((n, i) => {
      const t = ctx.currentTime + i * gap, o = ctx.createOscillator(), g = ctx.createGain(), dur = i === list.length - 1 ? gap * 5 : gap * 1.6;
      o.type = type; o.frequency.value = 440 * 2 ** ((n - 69) / 12);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(this.effects); o.start(t); o.stop(t + dur + 0.01);
    });
  }
  click() { this.play('click', 0.7, { vary: 0.03 }); }
  result(diff) { this.notes(diff > 0 ? [69, 72, 76, 81] : diff < 0 ? [69, 65, 62, 57] : [69, 72, 69], 0.16, 0.16); }


  // --------------------------------------------------------------- the crowd
  /** Excitement in the stands; it dies down by itself. */
  react(amount) { this.excite = Math.min(1.5, this.excite + amount); }
  /** From the stands: only once in a while the same reaction twice. */
  fromStands(name, vol, opts) {
    const now = this.ctx?.currentTime ?? 0;
    if (now - (this.said[name] ?? -9) < 1.2) return null;
    this.said[name] = now;
    const s = this.play(name, vol, { bus: this.crowd, vary: 0.03, ...opts });
    this.shouts.push(s);
    if (this.shouts.length > 8) this.shouts.shift();
    return s;
  }
  /** So close! */
  ooh() { this.fromStands('ooh', 0.75); this.react(0.6); }
  /** A chance wasted. */
  groan() { this.fromStands('groan', 0.7); }
  /** The home crowd didn't like that. */
  boo() { this.fromStands('boo', 0.6); }
  cheer(vol = 0.6) { this.fromStands('cheer', vol, { rise: 0.1 }); }
  applause(secs = 4, vol = 0.6) { this.fromStands('applause', vol, { secs: Math.min(8, secs), rise: 0.3, fade: 1.5 }); }
  goal(mine = true) {
    if (!mine) { // silence at home, and a few hundred going mad in the corner
      this.fromStands('groan', 0.7); this.fromStands('roar', 0.2, { rate: 1.08, delay: 0.25 });
      this.excite = 0.2;
      return;
    }
    this.fromStands('roar', 0.75);
    this.fromStands('cheer', 0.5, { delay: 1.1 });
    this.fromStands('applause', 0.35, { delay: 3, rise: 1.5 });
    this.react(1.5);
  }

  /** Nobody in the stands while you're in the menus or paused. */
  hush() {
    this.excite = 0; this.chant.left = 0; this.said = {};
    for (const s of this.shouts.splice(0)) try { s?.stop(); } catch { /* it had ended */ }
    if (this.crowd) { this.crowd.gain.value = 0; for (const n in this.beds) this.beds[n].gain.gain.value = 0; }
  }

  update(dt, tension) {
    if (!this.on) return;
    for (const name of ['calm', 'loud']) {
      const clip = this.clips[name]?.[0];
      if (clip && !this.beds[name]) this.beds[name] = this.bed(clip, BEDS[name]);
    }
    this.excite = Math.max(0, this.excite - dt * 0.45);
    this.crowd.gain.value = 0.4 + 0.6 * this.fans;
    const calm = this.beds.calm?.gain.gain, loud = this.beds.loud?.gain.gain;
    if (calm) calm.value = this.fans * (0.3 + tension * 0.12);
    if (loud) loud.value = this.fans * Math.min(0.6, Math.max(0, tension - 0.35) * 0.3 + this.excite * 0.3);
    if (this.fans === 1) this.sing(dt, tension);
    this.blow();
  }

  /** Rain on the ground, or wind over the snow: noise, made the first time it is needed. `sky` is the weather. */
  blow() {
    const loud = { rain: 0.05, snow: 0.035 }[this.sky] || 0;
    if (!this.air) {
      if (!loud) return;
      const { ctx } = this, noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), d = noise.getChannelData(0), tone = ctx.createBiquadFilter();
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.air = { ...this.bed({ buffer: noise }, 3.6, tone), tone };
      tone.connect(this.crowd);
    }
    this.air.tone.type = this.sky === 'snow' ? 'lowpass' : 'highpass';
    this.air.tone.frequency.value = this.sky === 'snow' ? 420 : 1600;
    this.air.gain.gain.value = loud;
  }

  /** A stretch of crowd going round for ever. */
  bed(clip, round, out = this.crowd) {
    const s = this.ctx.createBufferSource(), gain = this.ctx.createGain();
    s.buffer = clip.buffer; s.loop = true;
    s.loopStart = 0.3; s.loopEnd = 0.3 + round;
    gain.gain.value = 0;
    s.connect(gain).connect(out);
    s.start(0, 0.3 + (out === this.crowd ? Math.random() * round : 0));
    return { s, gain };
  }

  /** Meme songs behind a match, one after the other, never the same twice running. They have the slider of the meme sounds. */
  memeSongs(v) {
    if (v && !this.song && this.on) {
      const all = this.songs.filter((b) => b && b !== this.heard), buffer = all[Math.floor(Math.random() * all.length)];
      if (!buffer) return;
      const s = this.ctx.createBufferSource(), gain = this.ctx.createGain(), song = { s, gain, level: 0 };
      s.buffer = this.heard = buffer; gain.gain.value = 0;
      s.connect(gain).connect(this.jokes); s.start();
      s.onended = () => { if (this.song === song) this.song = null; };
      this.song = song;
    }
    if (!this.song || v === this.song.level) return;
    const { s, gain } = this.song;
    this.song.level = v;
    gain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.06);
    if (!v) { s.stop(this.ctx.currentTime + 0.4); this.song = null; }
  }
  /** The samba of the cage, from the top each time it comes on. */
  samba(v) {
    const clip = this.clips.samba?.[0];
    if (v && !this.street && clip) this.street = this.bed(clip, BEDS.samba, this.master);
    if (!this.street) return;
    const { s, gain, level } = this.street;
    if (v === level) return;
    this.street.level = v;
    gain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.06);
    if (!v) { s.stop(this.ctx.currentTime + 0.4); this.street = null; }
  }

  /** Your own chants for the club at home: decoded sounds, or none. */
  async homeChants(sounds) {
    this.clips.own = null; this.homeOf = sounds;
    // One after the other: a long file takes a lot of memory to open.
    for (const get of sounds) {
      const one = await get();
      if (this.homeOf !== sounds) return; // another match has started since
      if (one) (this.clips.own ||= []).push(one);
    }
  }

  /** Every so often the home end gets going: a song, or drum and claps, louder near goal. */
  sing(dt, tension) {
    const c = this.chant;
    if (!c.left) {
      if ((c.wait -= dt) > 0) return;
      c.wait = 9 + Math.random() * 14; c.step = 0;
      const style = this.terraces[Math.floor(Math.random() * this.terraces.length)], own = this.clips.own?.length;
      if (own || Math.random() < 0.72) {
        const s = this.fromStands(own ? 'own' : Math.random() < 0.88 ? style : 'chant', 0.45 + tension * 0.2, { rise: 0.6, vary: 0.012 });
        c.wait += s?.buffer.duration ?? 0;
        return;
      }
      c.beat = RHYTHMS[style];
      c.left = c.beat.line.length * (3 + Math.floor(Math.random() * 3));
    }
    const now = this.ctx.currentTime;
    if (c.next < now) c.next = now + 0.05;
    for (; c.left && c.next < now + 0.2; c.next += c.beat.step, c.left--) {
      const hit = c.beat.line[c.step++ % c.beat.line.length], opts = { delay: c.next - now, bus: this.crowd, vary: 0.02 };
      if (hit === 1) this.play('drum', 0.4 + tension * 0.25, opts); else if (hit === 2) this.play('clap', 0.35 + tension * 0.25, opts);
    }
  }
}
