// Your own songs: MP3, M4A or MP4 files you add, kept in this browser
// (IndexedDB) and played one after the other in place of the game's music. There
// are two lists that work the same, each kept under a name of its own: your playlist
// and the meme songs. The second starts with a few that come with the game.
const FADE = 0.7; // seconds: one song out, and then the next one in
const KINDS = /\.(mp3|m4a|mp4)$/i;

const open = (name) => new Promise((ok, no) => {
  const r = indexedDB.open(`fg19-${name}`, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('songs', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function store(name, mode, run) {
  const db = await open(name);
  try {
    return await new Promise((ok, no) => {
      const tx = db.transaction('songs', mode), q = run(tx.objectStore('songs'));
      tx.oncomplete = () => ok(q?.result); tx.onerror = tx.onabort = () => no(tx.error);
    });
  } finally { db.close(); }
}

/** As you arranged them; any the order doesn't know come last, oldest first. */
function inOrder(songs, key) {
  let order = [];
  try { order = JSON.parse(localStorage.getItem(key)) || []; } catch { /* none kept */ }
  const place = (s) => { const i = order.indexOf(s.id); return i < 0 ? order.length : i; };
  return songs.sort((a, b) => place(a) - place(b) || a.id - b.id);
}

export class Playlist {
  /**
   * changed: called when the list, or the song that is on, is another. name: what it is kept under.
   * given: songs that come with the game, { id, name, file: a promise of it }. They make room for the
   * first song of your own, come back when your last one goes, and you can take them out or put them back.
   */
  constructor(changed, name = 'songs', given = []) {
    this.changed = changed; this.name = name; this.order = `fg19.${name}.order`; // the ids, in the order you put them in
    this.songs = []; this.now = null; this.on = null; this.level = 0; this.shuffle = false; this.repeat = false; this.note = ''; this.last = null; // last: the id of the song to start with
    this.el = document.createElement('audio');
    // now: the song you chose; on: the one you still hear, for a moment longer.
    this.el.addEventListener('timeupdate', () => { // towards the end it goes quiet
      const left = this.el.duration - this.el.currentTime;
      if (left < FADE && !this.swap && !this.repeat && !this.ending && this.level) { this.ending = true; this.fade(0); }
    });
    this.el.addEventListener('ended', () => { if (this.swap) return; if (this.repeat && this.now) { this.el.currentTime = 0; this.run(); } else this.next(); });
    this.el.addEventListener('error', () => { if (!this.on) return; this.on.bad = true; if (this.on === this.now) this.next(); });
    this.given = given; this.out = null; // out: the ids of those you took out; null: you never chose
    try { const out = JSON.parse(localStorage.getItem(`fg19.${name}.out`)); if (Array.isArray(out)) this.out = out; } catch { /* none kept */ }
    this.ready = this.load();
  }
  async load() {
    const [all, theirs] = await Promise.all([
      store(this.name, 'readonly', (s) => s.getAll()).catch(() => []), // nothing kept here
      Promise.all(this.given.map(async (s) => ({ ...s, file: await s.file, given: true }))),
    ]);
    this.given = theirs.filter((s) => s.file);
    if (!this.out) this.out = all.length || this.songs.length ? this.given.map((s) => s.id) : [];
    this.songs = [...inOrder([...all, ...this.given.filter((s) => !this.out.includes(s.id))], this.order), ...this.songs];
    this.changed();
  }
  /** Some of the game's songs are not in the list. */
  get lacking() { return this.given.some((s) => !this.songs.includes(s)); }
  /** Put them back in, or take them out. */
  givenIn(on) {
    this.songs = on ? [...this.songs, ...this.given.filter((s) => !this.songs.includes(s))] : this.songs.filter((s) => !s.given);
    this.keepOut();
    if (!on && this.now?.given) this.next(-1);
  }
  keepOut() {
    this.out = this.given.filter((s) => !this.songs.includes(s)).map((s) => s.id);
    try { localStorage.setItem(`fg19.${this.name}.out`, JSON.stringify(this.out)); } catch { /* only until you close the game */ }
  }

  /** Something in it can be played. */
  get some() { return this.songs.some((s) => !s.bad); }

  async add(files) {
    const good = [...files].filter((f) => KINDS.test(f.name)), wrong = files.length - good.length;
    let id = Math.max(Date.now(), ...this.songs.map((s) => s.id + 1));
    const fresh = good.map((f) => ({ id: id++, name: f.name.replace(KINDS, ''), file: f }));
    const first = fresh.length > 0 && this.songs.every((s) => s.given);
    this.songs.push(...fresh);
    if (first && this.songs.length > fresh.length) this.givenIn(false);
    this.note = wrong ? `${wrong} file${wrong > 1 ? 's were' : ' was'} left out: only MP3, M4A and MP4 work.` : '';
    this.changed();
    try { if (fresh.length) await store(this.name, 'readwrite', (s) => { for (const song of fresh) s.put(song); }); } catch {
      this.note = 'This browser couldn’t keep the songs, so they will be gone when you close the game.';
      this.changed();
    }
  }

  remove(song) {
    const i = this.songs.indexOf(song);
    this.songs = this.songs.filter((s) => s !== song);
    if (song.given) this.keepOut(); else if (!this.songs.length && this.given.length) this.givenIn(true);
    if (song === this.now) this.next(i - 1);
    this.changed();
    if (!song.given) store(this.name, 'readwrite', (s) => s.delete(song.id)).catch(() => { /* it was never kept */ });
  }

  /** Give a song another place in the list. */
  move(song, to) {
    this.songs = this.songs.filter((s) => s !== song);
    this.songs.splice(to, 0, song);
    try { localStorage.setItem(this.order, JSON.stringify(this.songs.map((s) => s.id))); } catch { /* only until you close the game */ }
    this.changed();
  }

  /** Put a song on: the one before fades out first. Without one: silence. */
  play(song) {
    this.now = song;
    if (this.level && this.on && !this.el.paused && !this.el.ended) { if (!this.swap) { this.fade(0); this.swap = setTimeout(() => this.start(), FADE * 1000); } } else this.start();
    this.changed();
  }
  /** Now for the song that was chosen, from silence. */
  start() {
    clearTimeout(this.swap); this.swap = null; this.ending = false;
    if (this.url) URL.revokeObjectURL(this.url);
    this.on = this.now; this.url = null;
    if (!this.now) { this.el.pause(); this.el.removeAttribute('src'); return; }
    this.url = URL.createObjectURL(this.now.file);
    this.el.src = this.url;
    if (this.level && !this.asleep) this.run();
    this.fade(this.level, true);
  }
  /** To another loudness, little by little. */
  fade(v, fromSilence = false) {
    if (!this.gain) return;
    const { gain } = this.gain, t = this.ctx.currentTime;
    gain.cancelScheduledValues(t);
    if (fromSilence) gain.setValueAtTime(0, t);
    gain.setTargetAtTime(v, t, FADE / 4);
  }
  /** The one after the song that is on, or after place `from`. */
  next(from = this.songs.indexOf(this.now)) {
    const can = this.songs.filter((s) => !s.bad);
    if (this.shuffle && can.length > 1) { const others = can.filter((s) => s !== this.now); this.play(others[Math.floor(Math.random() * others.length)]); return; }
    this.play(this.songs.slice(from + 1).find((s) => !s.bad) || can[0] || null);
  }
  run() { this.el.play().catch(() => { /* another song was put on, or it can't be played: 'error' tells */ }); }

  /** How loud, 0 = paused. Call it as often as you like. */
  setLevel(v, ctx, out) {
    if (v && !this.gain) {
      this.ctx = ctx; this.gain = ctx.createGain(); this.gain.gain.value = 0;
      ctx.createMediaElementSource(this.el).connect(this.gain).connect(out);
    }
    if (v && !this.now) { const last = this.songs.find((s) => s.id === this.last && !s.bad); if (last) this.play(last); else this.next(); } // on with the one you heard last
    if (v === this.level) return;
    const was = this.level;
    this.level = v;
    clearTimeout(this.quiet);
    if (!this.swap && !(v && this.ending)) this.fade(v);
    if (!v) this.quiet = setTimeout(() => this.el.pause(), FADE * 1000); else if (!was) this.run();
  }
  /** The page is out of sight, or back. */
  sleep(on) { this.asleep = on; if (on) this.el.pause(); else if (this.level && this.now) this.run(); }
}

/** Drag a row by its handle, or use the arrow keys on it. The other rows step aside; it stays, so the pointer isn't lost. */
function movable(el, list, li, grip, song) {
  const place = () => [...el.children].indexOf(li);
  grip.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); grip.setPointerCapture(e.pointerId); li.classList.add('moving'); });
  grip.addEventListener('pointermove', (e) => {
    if (!li.classList.contains('moving')) return;
    const middle = (row) => { const r = row.getBoundingClientRect(); return r.top + r.height / 2; };
    for (let row; (row = li.previousElementSibling) && e.clientY < middle(row);) li.after(row);
    for (let row; (row = li.nextElementSibling) && e.clientY > middle(row);) li.before(row);
    li.scrollIntoView({ block: 'nearest' });
  });
  for (const t of ['pointerup', 'pointercancel']) grip.addEventListener(t, () => { if (li.classList.contains('moving')) { li.classList.remove('moving'); list.move(song, place()); } });
  grip.addEventListener('keydown', (e) => {
    const to = place() + ({ ArrowUp: -1, ArrowDown: 1 }[e.key] || 0);
    if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault(); e.stopPropagation();
    if (to < 0 || to >= el.children.length) return;
    list.move(song, to);
    el.children[to].querySelector('.grip').focus();
  });
}

/** The list in the settings: click a song to put it on. */
export function drawPlaylist(el, list) {
  if (el.querySelector('.moving')) return; // drawn once it is let go
  el.replaceChildren(...list.songs.map((song) => {
    const li = document.createElement('li'), play = document.createElement('button'), off = document.createElement('button'), grip = document.createElement('button');
    grip.className = 'grip'; grip.title = 'Drag to change the order'; grip.setAttribute('aria-label', `Move ${song.name}: drag, or press up or down`);
    movable(el, list, li, grip, song);
    play.className = 'name';
    play.textContent = song.bad ? `${song.name} (this browser can’t play it)` : song.name;
    play.disabled = !!song.bad;
    if (song === list.now) play.setAttribute('aria-current', 'true');
    play.addEventListener('click', () => list.play(song));
    off.textContent = 'Remove'; off.setAttribute('aria-label', `Remove ${song.name}`);
    off.addEventListener('click', () => list.remove(song));
    li.append(grip, play, off);
    return li;
  }));
}
