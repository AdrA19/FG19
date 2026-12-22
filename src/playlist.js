// Your own songs: MP3, M4A or MP4 files you add, kept in this browser
// (IndexedDB) and played one after the other in place of the game's music.
const KINDS = /\.(mp3|m4a|mp4)$/i;

const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('fg19-songs', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('songs', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function store(mode, run) {
  const db = await open();
  try {
    return await new Promise((ok, no) => {
      const tx = db.transaction('songs', mode), q = run(tx.objectStore('songs'));
      tx.oncomplete = () => ok(q?.result); tx.onerror = tx.onabort = () => no(tx.error);
    });
  } finally { db.close(); }
}

export class Playlist {
  /** changed: called when the list, or the song that is on, is another. */
  constructor(changed) {
    this.changed = changed;
    this.songs = []; this.now = null; this.level = 0; this.shuffle = false; this.repeat = false; this.note = ''; this.last = null; // last: the id of the song to start with
    this.el = document.createElement('audio');
    this.el.addEventListener('ended', () => { if (this.repeat && this.now) { this.el.currentTime = 0; this.run(); } else this.next(); });
    this.el.addEventListener('error', () => { if (!this.now) return; this.now.bad = true; this.next(); });
    this.ready = store('readonly', (s) => s.getAll()).then((all) => { this.songs = [...all.sort((a, b) => a.id - b.id), ...this.songs]; changed(); }).catch(() => { /* nothing kept here */ });
  }

  /** Something in it can be played. */
  get some() { return this.songs.some((s) => !s.bad); }

  async add(files) {
    const good = [...files].filter((f) => KINDS.test(f.name)), wrong = files.length - good.length;
    let id = Math.max(Date.now(), ...this.songs.map((s) => s.id + 1));
    const fresh = good.map((f) => ({ id: id++, name: f.name.replace(KINDS, ''), file: f }));
    this.songs.push(...fresh);
    this.note = wrong ? `${wrong} file${wrong > 1 ? 's were' : ' was'} left out: only MP3, M4A and MP4 work.` : '';
    this.changed();
    try { if (fresh.length) await store('readwrite', (s) => { for (const song of fresh) s.put(song); }); } catch {
      this.note = 'This browser couldn’t keep the songs, so they will be gone when you close the game.';
      this.changed();
    }
  }

  remove(song) {
    this.songs = this.songs.filter((s) => s !== song);
    if (song === this.now) this.next();
    this.changed();
    store('readwrite', (s) => s.delete(song.id)).catch(() => { /* it was never kept */ });
  }

  /** Put a song on. Without one: silence. */
  play(song) {
    if (this.url) URL.revokeObjectURL(this.url);
    this.now = song; this.url = null;
    if (song) {
      this.url = URL.createObjectURL(song.file);
      this.el.src = this.url;
      if (this.level) this.run();
    } else { this.el.pause(); this.el.removeAttribute('src'); }
    this.changed();
  }
  next() {
    const can = this.songs.filter((s) => !s.bad);
    if (this.shuffle && can.length > 1) { const others = can.filter((s) => s !== this.now); this.play(others[Math.floor(Math.random() * others.length)]); return; }
    const after = this.now ? can.find((s) => s.id > this.now.id) : null;
    this.play(after || can[0] || null);
  }
  run() { this.el.play().catch(() => { /* another song was put on, or it can't be played: 'error' tells */ }); }

  /** How loud, 0 = paused. Call it as often as you like. */
  setLevel(v, ctx, out) {
    if (v && !this.gain) {
      this.gain = ctx.createGain(); this.gain.gain.value = 0;
      ctx.createMediaElementSource(this.el).connect(this.gain).connect(out);
    }
    if (v && !this.now) { const last = this.songs.find((s) => s.id === this.last && !s.bad); if (last) this.play(last); else this.next(); } // on with the one you heard last
    if (v === this.level) return;
    const was = this.level;
    this.level = v;
    this.gain.gain.setTargetAtTime(v, ctx.currentTime, 0.05);
    if (!v) this.el.pause(); else if (!was) this.run();
  }
  /** The page is out of sight, or back. */
  sleep(on) { if (on) this.el.pause(); else if (this.level && this.now) this.run(); }
}

/** The list in the settings: click a song to put it on. */
export function drawPlaylist(el, list) {
  el.replaceChildren(...list.songs.map((song) => {
    const li = document.createElement('li'), play = document.createElement('button'), off = document.createElement('button');
    play.textContent = song.bad ? `${song.name} (this browser can’t play it)` : song.name;
    play.disabled = !!song.bad;
    if (song === list.now) play.setAttribute('aria-current', 'true');
    play.addEventListener('click', () => list.play(song));
    off.textContent = 'Remove'; off.setAttribute('aria-label', `Remove ${song.name}`);
    off.addEventListener('click', () => list.remove(song));
    li.append(play, off);
    return li;
  }));
}
