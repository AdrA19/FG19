// Your own names, colours and kits for the clubs. They are written over the
// clubs in sim/teams.js, so everything that shows a club shows yours. Kept in
// this browser: names and colours in localStorage, kit files in IndexedDB.
import { CLUBS } from './sim/teams.js';
import { readSheet } from './render/kitsheet.js';

const KEY = 'fg19.clubs.v1';
export const PATTERNS = { plain: 'Plain', stripes: 'Stripes', hoops: 'Hoops', half: 'Half', sash: 'Sash' };
export const COLOURS = { shirt: 'Shirt', trim: 'Second colour', shorts: 'Shorts', socks: 'Socks', gk: 'Goalkeeper' };
export const KITS = { home: 'Home kit', away: 'Away kit', gk: 'Goalkeeper kit' };
const original = CLUBS.map(({ name, short, pattern, shirt, trim, shorts, socks, gk }) => ({ name, short, pattern, shirt, trim, shorts, socks, gk }));

const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('fg19-kits', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kits', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function store(mode, run) {
  const db = await open();
  try {
    return await new Promise((ok, no) => {
      const tx = db.transaction('kits', mode), q = run(tx.objectStore('kits'));
      tx.oncomplete = () => ok(q?.result); tx.onerror = tx.onabort = () => no(tx.error);
    });
  } finally { db.close(); }
}

/** Only what makes sense, and only what differs from the club as it came. */
export function cleanEdit(id, e) {
  const was = original[id], out = {}, put = (k, v) => { if (v && v !== was[k]) out[k] = v; };
  put('name', String(e?.name ?? '').replace(/[<>"&`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 22));
  put('short', String(e?.short ?? '').toUpperCase().replace(/[^\p{L}\p{N}]/gu, '').slice(0, 3));
  if (Object.hasOwn(PATTERNS, e?.pattern)) put('pattern', e.pattern);
  for (const k of Object.keys(COLOURS)) if (/^#[0-9a-f]{6}$/i.test(e?.[k])) put(k, e[k].toLowerCase());
  return out;
}

/** A picture file as a kit, ready to wear. Throws a message for the player if it can't be one. */
async function readKit(file) {
  let img;
  try { img = await createImageBitmap(file); } catch { throw new Error('That file isn’t a picture this browser can open. Use a PNG.'); }
  if (Math.abs(img.width / img.height - 1) > 0.02 || img.width < 256) throw new Error('That isn’t a kit sheet. It has to be square, 512 x 512, with the shirt, sleeves, shorts and socks laid out flat.');
  const n = Math.min(1024, img.width), c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, n, n); img.close();
  const sheet = readSheet(g.getImageData(0, 0, n, n).data, n);
  for (const [name, w, h] of [['shirt', 1024, 512], ['sleeves', 512, 128], ['shorts', 512, 256], ['socks', 256, 256]]) {
    const to = document.createElement('canvas'); to.width = w; to.height = h;
    to.getContext('2d').putImageData(new ImageData(sheet.parts[name], w, h), 0, 0);
    sheet.parts[name] = to;
  }
  return sheet;
}

export class Customs {
  /** changed: called when a club looks or is called different. */
  constructor(changed) {
    this.changed = changed; this.edits = {}; this.kits = new Map(); this.note = ''; this.looks = 0; // kits: 'club.home' and so on
    try { for (const [id, e] of Object.entries(JSON.parse(localStorage.getItem(KEY)) || {})) if (CLUBS[id]) this.edits[id] = cleanEdit(id, e); } catch { /* none kept */ }
    for (const id of Object.keys(this.edits)) this.apply(id);
  }

  /** Get the kits kept here. */
  async load() {
    let all = [];
    try { all = await store('readonly', (s) => s.getAll()); } catch { return; }
    for (const { id, file } of all) {
      if (this.kits.has(id) || !CLUBS[id.split('.')[0]]) continue;
      try { this.kits.set(id, await readKit(file)); } catch { continue; }
      this.apply(id.split('.')[0]);
    }
    if (all.length) this.changed();
  }

  has(id, which) { return this.kits.has(`${id}.${which}`); }
  isEdited(id) { return Object.keys(this.edits[id] || {}).length > 0 || Object.keys(KITS).some((k) => this.has(id, k)); }
  get some() { return CLUBS.some((c) => this.isEdited(c.id)); }

  /** Dress the club in what it has now. */
  apply(id) {
    const c = CLUBS[id], kit = (k) => this.kits.get(`${id}.${k}`), home = kit('home'), away = kit('away'), gk = kit('gk');
    Object.assign(c, original[id], this.edits[id], home?.colours, { art: home || null, away: away ? { ...away.colours, art: away } : null, gkArt: gk || null, look: ++this.looks });
    if (gk) c.gk = gk.colours.shirt;
  }

  save() { try { localStorage.setItem(KEY, JSON.stringify(this.edits)); return true; } catch { return false; } }

  edit(id, patch) {
    this.edits[id] = cleanEdit(id, { ...this.edits[id], ...patch });
    this.apply(id);
    this.note = this.save() ? '' : 'This browser couldn’t keep that, so it will be gone when you close the game.';
    this.changed();
  }

  async addKit(id, which, file) {
    const key = `${id}.${which}`;
    try { this.kits.set(key, await readKit(file)); } catch (e) { this.note = e.message; this.changed(); return; }
    this.note = '';
    try { await store('readwrite', (s) => s.put({ id: key, file })); } catch { this.note = 'This browser couldn’t keep the kit, so it will be gone when you close the game.'; }
    this.apply(id);
    this.changed();
  }

  async removeKits(keys) {
    for (const k of keys) this.kits.delete(k);
    try { if (keys.length) await store('readwrite', (s) => { for (const k of keys) s.delete(k); }); } catch { /* it wasn't kept either */ }
  }
  async removeKit(id, which) { this.note = ''; await this.removeKits([`${id}.${which}`]); this.apply(id); this.changed(); }

  /** Back to how the clubs came: one of them, or all. */
  async reset(ids = CLUBS.map((c) => c.id)) {
    ids = ids.filter((id) => this.isEdited(id));
    for (const id of ids) delete this.edits[id];
    this.save();
    await this.removeKits([...this.kits.keys()].filter((k) => ids.includes(Number(k.split('.')[0]))));
    for (const id of ids) this.apply(id);
    this.note = ids.length === 1 ? `${CLUBS[ids[0]].name} is back to how it was.` : 'All clubs are back to how they were.';
    this.changed();
  }
}
