// Your own names, colours, logos and kits for the clubs. They are written over the
// clubs in sim/teams.js, so everything that shows a club shows yours. Kept in
// this browser: names and colours in localStorage, kits and logos in IndexedDB.
import { CLUBS, SQUAD_NUMBERS, squadNumbers } from './sim/teams.js';
import { clearAround, filled } from './cutout.js';
import { readSheet, SIZES } from './render/kitsheet.js';

const KEY = 'fg19.clubs.v1';
export const PATTERNS = { plain: 'Plain', stripes: 'Stripes', hoops: 'Hoops', half: 'Half', sash: 'Sash' };
export const COLOURS = { shirt: 'Shirt', trim: 'Second colour', shorts: 'Shorts', socks: 'Socks', gk: 'Goalkeeper' };
export const TEAM = { main: 'Main colour', accent: 'Second colour' };
export const KITS = { home: 'Home kit', away: 'Away kit', gk: 'Goalkeeper kit' };
export const FILES = { logo: 'Logo', ...KITS };
export const LOGO = 128; // pixels, square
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

/** What can be changed about a player: which skin, face and hair (see PEOPLE in render/players.js), and colours. */
const PICKS = { skin: 3, face: 5, hair: 5 }, PAINT = ['hairColour', 'eyes', 'boots'];
export function cleanPlayers(list) {
  const out = {};
  for (const [i, p] of Object.entries(list && typeof list === 'object' ? list : {})) {
    if (!/^\d{1,2}$/.test(i) || Number(i) >= SQUAD_NUMBERS.length || !p || typeof p !== 'object') continue;
    const to = {}, name = String(p.name ?? '').replace(/[<>"&`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18);
    if (name) to.name = name;
    for (const [k, n] of Object.entries(PICKS)) if (Number.isInteger(p[k]) && p[k] >= 0 && p[k] < n) to[k] = p[k];
    if (Number.isInteger(Number(p.number)) && p.number >= 1 && p.number <= 99) to.number = Number(p.number);
    for (const k of PAINT) if (/^#[0-9a-f]{6}$/i.test(p[k])) to[k] = p[k].toLowerCase();
    if (Object.keys(to).length) out[i] = to;
  }
  return out;
}

/** Only what makes sense, and only what differs from the club as it came. */
export function cleanEdit(id, e) {
  const was = original[id], out = {}, put = (k, v) => { if (v && v !== was[k]) out[k] = v; };
  put('name', String(e?.name ?? '').replace(/[<>"&`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 22));
  put('short', String(e?.short ?? '').toUpperCase().replace(/[^\p{L}\p{N}]/gu, '').slice(0, 3));
  if (Object.hasOwn(PATTERNS, e?.pattern)) put('pattern', e.pattern);
  for (const k of Object.keys(COLOURS)) if (/^#[0-9a-f]{6}$/i.test(e?.[k])) put(k, e[k].toLowerCase());
  for (const k of Object.keys(TEAM)) if (/^#[0-9a-f]{6}$/i.test(e?.[k])) out[k] = e[k].toLowerCase();
  const players = cleanPlayers(e?.players);
  if (Object.keys(players).length) out.players = players;
  return out;
}

/** A kit sheet's pixels as a kit, ready to wear. */
function sewKit(data, n) {
  const sheet = readSheet(data, n);
  for (const [name, [w, h]] of Object.entries(SIZES)) {
    const to = document.createElement('canvas'); to.width = w; to.height = h;
    to.getContext('2d').putImageData(new ImageData(sheet.parts[name], w, h), 0, 0);
    sheet.parts[name] = to;
  }
  for (const b of Object.values(sheet.bare)) {
    b.cloth = document.createElement('canvas'); b.cloth.width = b.w; b.cloth.height = b.h;
    b.cloth.getContext('2d').putImageData(new ImageData(b.data, b.w, b.h), 0, 0);
    delete b.data;
  }
  return sheet;
}
/** A picture file as a kit. Throws a message for the player if it can't be one. */
async function readKit(file) {
  let img;
  try { img = await createImageBitmap(file); } catch { throw new Error('That file isn’t a picture this browser can open. Use a PNG.'); }
  if (Math.abs(img.width / img.height - 1) > 0.02 || img.width < 256) throw new Error('That isn’t a kit sheet. It has to be square, 512 x 512, with the shirt, sleeves, shorts and socks laid out flat.');
  const pixels = (n) => {
    const c = document.createElement('canvas'); c.width = c.height = n;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, n, n);
    return g.getImageData(0, 0, n, n).data;
  };
  const n = Math.min(1024, img.width), kit = sewKit(pixels(n), n);
  kit.small = pixels(512); // for a friend
  img.close();
  return kit;
}

/** A logo from its pixels, for the menus and the shirts. */
function makeLogo(data) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = LOGO;
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data), LOGO, LOGO), 0, 0);
  return { canvas, url: canvas.toDataURL(), small: data };
}
/** Any picture as a logo: without the white around it, in the middle of a square. */
async function readLogo(file) {
  let img;
  try { img = await createImageBitmap(file); } catch { throw new Error('That file isn’t a picture this browser can open. Use a PNG, JPG or WebP.'); }
  const scale = Math.min(1, 512 / Math.max(img.width, img.height)), big = document.createElement('canvas');
  big.width = Math.max(1, Math.round(img.width * scale)); big.height = Math.max(1, Math.round(img.height * scale));
  const from = big.getContext('2d', { willReadFrequently: true });
  from.imageSmoothingQuality = 'high';
  from.drawImage(img, 0, 0, big.width, big.height); img.close();
  const picture = from.getImageData(0, 0, big.width, big.height);
  if (clearAround(picture.data, big.width, big.height)) from.putImageData(picture, 0, 0);
  const [x, y, bw, bh] = filled(picture.data, big.width, big.height), k = LOGO / Math.max(bw, bh), w = bw * k, h = bh * k;
  const c = document.createElement('canvas'); c.width = c.height = LOGO;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(big, x, y, bw, bh, (LOGO - w) / 2, (LOGO - h) / 2, w, h);
  return makeLogo(g.getImageData(0, 0, LOGO, LOGO).data);
}
const readFile = (which, file) => (which === 'logo' ? readLogo : readKit)(file);

export class Customs {
  /** changed: called when a club looks or is called different. */
  constructor(changed) {
    this.changed = changed; this.edits = {}; this.kits = new Map(); this.note = ''; this.looks = 0; this.lent = new Map(); this.own = () => true; // kits: 'club.home' and so on
    try { for (const [id, e] of Object.entries(JSON.parse(localStorage.getItem(KEY)) || {})) if (CLUBS[id]) this.edits[id] = cleanEdit(id, e); } catch { /* none kept */ }
    for (const id of Object.keys(this.edits)) this.apply(id);
  }

  /** Get the kits kept here. */
  async load() {
    let all = [];
    try { all = await store('readonly', (s) => s.getAll()); } catch { return; }
    all = all.filter(({ id }) => CLUBS[id.split('.')[0]]);
    // The logos first and at once: they are small, and on every page.
    const logo = ({ id }) => id.endsWith('.logo');
    for (const some of [all.filter(logo), all.filter((f) => !logo(f))]) {
      let got = false;
      await Promise.all(some.map(async ({ id, file }) => {
        const [club, which] = id.split('.');
        if (this.kits.has(id)) return;
        let made;
        try { made = await readFile(which, file); } catch { return; }
        if (this.kits.has(id)) return; // changed by you in the meantime
        this.kits.set(id, made); this.apply(club); got = true;
      }));
      if (got) this.changed();
    }
  }

  has(id, which) { return this.kits.has(`${id}.${which}`); }
  isEdited(id) { return Object.keys(this.edits[id] || {}).length > 0 || Object.keys(FILES).some((k) => this.has(id, k)); }
  get some() { return CLUBS.some((c) => this.isEdited(c.id)); }

  /** A club as you have it: what a friend needs to see it the same way. */
  mine(id) { return { edit: this.edits[id] || {}, kits: Object.fromEntries(Object.keys(FILES).filter((k) => this.has(id, k)).map((k) => [k, this.kits.get(`${id}.${k}`).small])) }; }
  /** A friend's version of a club, for as long as you play them. kits: pixels by name, 512 x 512 or a logo's. Nothing of it is kept. */
  lend(id, edit, kits) {
    this.lent.set(id, { edit: cleanEdit(id, edit), kits: Object.fromEntries(Object.entries(kits).map(([k, data]) => [k, k === 'logo' ? makeLogo(data) : sewKit(data, 512)])) });
    this.apply(id);
  }
  /** Which clubs look your way, whatever a friend has lent you: own(id). */
  settle(own) { this.own = own; for (const id of this.lent.keys()) this.apply(id); }
  giveBack() { const ids = [...this.lent.keys()]; this.lent.clear(); this.own = () => true; for (const id of ids) this.apply(id); return ids.length > 0; }

  /** Dress the club in what it has now. */
  apply(id) {
    const c = CLUBS[id], theirs = this.own(Number(id)) ? null : this.lent.get(Number(id)), kit = (k) => (theirs ? theirs.kits[k] : this.kits.get(`${id}.${k}`)), home = kit('home'), away = kit('away'), gk = kit('gk');
    Object.assign(c, { main: null, accent: null, players: null }, original[id], theirs ? theirs.edit : this.edits[id], home?.colours, { art: home || null, away: away ? { ...away.colours, art: away } : null, gkArt: gk || null, logo: kit('logo') || null, look: ++this.looks });
    if (gk) c.gk = gk.colours.shirt;
  }

  /** Change one player's name or look; `patch` null: back to how they came. */
  /** Another number for a player. If you gave it to somebody else before, they swap. */
  number(id, squad, n) {
    const list = squadNumbers(id), other = list.indexOf(n), was = list[squad];
    if (!(n >= 1 && n <= 99) || n === was) { this.edit(id, {}); return; }
    if (other >= 0 && this.edits[id]?.players?.[other]?.number) this.editPlayer(id, other, { number: was });
    this.editPlayer(id, squad, { number: n });
  }
  editPlayer(id, squad, patch) { const { players } = this.edits[id] || {}; this.edit(id, { players: { ...players, [squad]: patch && { ...players?.[squad], ...patch } } }); }

  save() { try { localStorage.setItem(KEY, JSON.stringify(this.edits)); return true; } catch { return false; } }

  edit(id, patch) {
    this.edits[id] = cleanEdit(id, { ...this.edits[id], ...patch });
    this.apply(id);
    this.note = this.save() ? '' : 'This browser couldn’t keep that, so it will be gone when you close the game.';
    this.changed();
  }

  async addKit(id, which, file) {
    const key = `${id}.${which}`;
    try { this.kits.set(key, await readFile(which, file)); } catch (e) { this.note = e.message; this.changed(); return; }
    this.note = '';
    try { await store('readwrite', (s) => s.put({ id: key, file })); } catch { this.note = 'This browser couldn’t keep the file, so it will be gone when you close the game.'; }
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
    const one = ids.length === 1 && ids[0];
    ids = ids.filter((id) => this.isEdited(id));
    for (const id of ids) delete this.edits[id];
    this.save();
    await this.removeKits([...this.kits.keys()].filter((k) => ids.includes(Number(k.split('.')[0]))));
    for (const id of ids) this.apply(id);
    this.note = one !== false ? `${CLUBS[one].name} is back to how it was.` : 'All clubs are back to how they were.';
    this.changed();
  }
}
