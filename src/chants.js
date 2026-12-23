// Your own chants for a club: sound files its fans sing when it plays at home,
// in place of the game's. Kept in this browser (IndexedDB).
export const LONGEST = 40; // seconds of a file that are sung
const BIGGEST = 20e6; // bytes

const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('fg19-chants', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('chants', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function store(mode, run) {
  const db = await open();
  try {
    return await new Promise((ok, no) => {
      const tx = db.transaction('chants', mode), q = run(tx.objectStore('chants'));
      tx.oncomplete = () => ok(q?.result); tx.onerror = tx.onabort = () => no(tx.error);
    });
  } finally { db.close(); }
}

/** The sound in a file, ready to play: the part after any silence, all as loud as each other. */
export async function hear(file, { longest = LONGEST, shortest = 0.5, loud = 0.13 } = {}) {
  const all = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await file.arrayBuffer());
  const rate = all.sampleRate, left = all.getChannelData(0), right = all.getChannelData(all.numberOfChannels > 1 ? 1 : 0);
  let from = 0;
  while (from < left.length && Math.abs(left[from] + right[from]) < 0.03) from++;
  const n = Math.min(left.length - from, longest * rate);
  if (n < rate * shortest) throw new Error('nothing to hear');
  const buffer = new AudioBuffer({ length: n, sampleRate: rate, numberOfChannels: 1 }), x = buffer.getChannelData(0), fade = Math.min(n / 4, 1.5 * rate);
  let sum = 0;
  for (let i = 0; i < n; i++) { x[i] = (left[from + i] + right[from + i]) / 2 * Math.min(1, (n - i) / fade); sum += x[i] * x[i]; }
  const gain = Math.min(6, loud / Math.sqrt(sum / n)); // about as loud as the game's own songs
  for (let i = 0; i < n; i++) x[i] = Math.tanh(x[i] * gain);
  return { buffer, at: 0 };
}

export class Chants {
  /** changed: called when a club has other chants, or one is put on or off. */
  constructor(changed) {
    this.changed = changed;
    this.all = []; this.note = ''; this.on = null;
    this.el = document.createElement('audio');
    this.el.addEventListener('ended', () => this.stop());
    this.ready = store('readonly', (s) => s.getAll()).then((kept) => { this.all = [...kept, ...this.all]; changed(); }).catch(() => { /* nothing kept here */ });
  }
  of(club) { return this.all.filter((c) => c.club === Number(club)); }

  async add(club, files) {
    this.note = '';
    const bad = [], fresh = [];
    for (const file of files) {
      try { if (file.size > BIGGEST) throw new Error('too big'); await hear(file); } catch { bad.push(file.name); continue; }
      fresh.push({ id: Math.max(Date.now(), ...this.all.map((c) => c.id + 1), ...fresh.map((c) => c.id + 1)), club: Number(club), name: file.name.replace(/\.\w+$/, ''), file });
    }
    this.all.push(...fresh);
    if (bad.length) this.note = `Couldn’t use ${bad.join(', ')}. It has to be a sound file with something to hear, up to 20 MB.`;
    try { if (fresh.length) await store('readwrite', (s) => { for (const c of fresh) s.put(c); }); } catch { this.note = 'This browser couldn’t keep the chants, so they will be gone when you close the game.'; }
    this.changed();
  }
  async remove(gone) {
    if (gone.some((c) => c.id === this.on)) this.stop();
    this.all = this.all.filter((c) => !gone.includes(c));
    this.note = '';
    this.changed();
    try { if (gone.length) await store('readwrite', (s) => { for (const c of gone) s.delete(c.id); }); } catch { /* it wasn't kept either */ }
  }

  /** Hear one on the Clubs page; again to stop it. */
  listen(id, volume) {
    const c = this.all.find((q) => q.id === id), again = this.on === id;
    this.stop();
    if (!c || again) return;
    this.url = URL.createObjectURL(c.file);
    this.el.src = this.url; this.el.volume = volume; this.on = id;
    this.el.play().catch(() => { if (this.on === id) this.stop(); });
    this.changed();
  }
  stop() {
    if (this.on === null) return;
    this.on = null; this.el.pause(); this.el.removeAttribute('src'); URL.revokeObjectURL(this.url);
    this.changed();
  }
}
