// Saved replays: films the game's own picture while a replay runs and keeps it
// in the browser (IndexedDB). On the Replays page each replay is a folder with
// a video of every view, to download together or one by one. MP4 where
// the browser can make it (Chrome, Edge, Safari), WebM otherwise (Firefox).
import { allowed, canPickFolder, pickFolder, putInFolder, theFolder, zip } from './folder.js';

const TYPES = ['video/mp4;codecs="avc1.640028,mp4a.40.2"', 'video/mp4;codecs="avc1.42E01F,mp4a.40.2"', 'video/mp4', 'video/webm;codecs="vp9,opus"', 'video/webm'];
export const videoType = () => (typeof MediaRecorder === 'undefined' ? null : TYPES.find((t) => MediaRecorder.isTypeSupported(t)) || null);
const ext = (type) => (type.startsWith('video/mp4') ? 'mp4' : 'webm');
/** The views: what they are called in file names and on the page. */
export const VIEWS = { 'view-side': 'Side view', 'view-goal': 'Behind the goal', 'view-eye': 'Player’s eyes' };

const sheets = new WeakMap(); // drawn once for all the films
/** What the commentators say, one under the other: { name, colour, text } each. */
function sheet(cards, font) {
  if (sheets.has(cards)) return sheets.get(cards);
  const c = document.createElement('canvas'), g = c.getContext('2d'), W = 320, LINE = 21, body = `16px ${font}`;
  g.font = body;
  const all = cards.map((card) => {
    const lines = [''];
    for (const word of card.text.split(' ')) { const more = `${lines.at(-1)} ${word}`.trim(); if (g.measureText(more).width > W - 32 && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = more; }
    return { ...card, lines, tall: 32 + lines.length * LINE };
  });
  c.width = W; c.height = Math.max(1, all.reduce((h, a) => h + a.tall + 6, 0));
  g.textBaseline = 'middle';
  let y = 0;
  for (const { name, colour, lines, tall } of all) {
    g.fillStyle = 'rgba(25,25,25,0.78)'; g.fillRect(0, y, W, tall);
    g.fillStyle = colour; g.fillRect(0, y, 5, tall);
    g.font = `700 13px ${font}`; g.fillStyle = '#C9C7BD'; g.fillText(name, 16, y + 15);
    g.font = body; g.fillStyle = '#FAF9F5';
    lines.forEach((text, i) => g.fillText(text, 16, y + 35 + i * LINE));
    y += tall + 6;
  }
  sheets.set(cards, c);
  return c;
}

/** One clip being made: call frame() after every picture, then stop(). */
export class Film {
  constructor({ source, sound, caption, sharp, font }) {
    this.source = source; this.caption = caption; this.font = font;
    const k = 1280 / Math.max(source.width, source.height), even = (v) => Math.round((v * k) / 2) * 2;
    const c = (this.canvas = document.createElement('canvas'));
    c.width = even(source.width); c.height = even(source.height);
    this.g = c.getContext('2d', { alpha: false });
    this.g.imageSmoothingEnabled = !sharp;
    const stream = c.captureStream(60);
    for (const t of sound?.getAudioTracks() || []) stream.addTrack(t);
    this.type = videoType();
    this.rec = new MediaRecorder(stream, { mimeType: this.type, videoBitsPerSecond: 9e6 });
    this.parts = [];
    this.rec.ondataavailable = (e) => { if (e.data.size) this.parts.push(e.data); };
    this.over = new Promise((done) => { this.rec.onstop = () => done(true); this.rec.onerror = () => done(false); });
    this.rec.start(500);
  }

  /** Paused: that goes into the film as nothing at all. */
  hold() { if (this.rec.state === 'recording') this.rec.pause(); }
  /** word: a comment that is on the screen. cards: what the commentators say. */
  frame(word = '', cards = null) {
    this.begun = true;
    if (this.rec.state === 'paused') this.rec.resume();
    const { g, canvas: c } = this;
    g.drawImage(this.source, 0, 0, c.width, c.height);
    g.font = '700 24px Arial, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left';
    const w = g.measureText(this.caption).width + 32, y = c.height - 62;
    g.fillStyle = 'rgba(25,25,25,0.75)'; g.fillRect(22, y, w, 40);
    g.fillStyle = '#D97757'; g.fillRect(22, y, 5, 40);
    g.fillStyle = '#FAF9F5'; g.fillText(this.caption, 40, y + 21);
    if (cards?.length) { const s = sheet(cards, this.font || 'Arial, sans-serif'), low = y - 10, tall = Math.min(s.height, low - c.height * 0.36); g.drawImage(s, 0, s.height - tall, s.width, tall, 22, low - tall, s.width, tall); } // over the caption, the latest at the bottom
    if (!word) return;
    let size = 50;
    const font = () => { g.font = `700 ${size}px ${this.font || 'Arial, sans-serif'}`; return g.measureText(word).width; };
    if (font() > c.width - 100) size *= (c.width - 100) / font();
    const wide = font() + 56, tall = size * 1.55, left = (c.width - wide) / 2, top = c.height * 0.2;
    g.fillStyle = 'rgba(25,25,25,0.82)'; g.fillRect(left, top, wide, tall);
    g.fillStyle = '#D97757'; g.fillRect(left, top + tall, wide, 4);
    g.fillStyle = '#FAF9F5'; g.textAlign = 'center'; g.fillText(word, c.width / 2, top + tall / 2 + 2);
  }

  /** The finished video, or null if the browser could not make it. */
  async stop() {
    if (this.rec.state !== 'inactive') this.rec.stop();
    const ok = await this.over;
    for (const t of this.rec.stream.getVideoTracks()) t.stop();
    return ok && this.parts.length ? new Blob(this.parts, { type: this.type.split(';')[0] }) : null;
  }
}

const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('fg19', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('clips', { keyPath: 'id', autoIncrement: true });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function store(mode, run) {
  const db = await open();
  try {
    return await new Promise((ok, no) => {
      const tx = db.transaction('clips', mode), q = run(tx.objectStore('clips'));
      tx.oncomplete = () => ok(q.result); tx.onerror = tx.onabort = () => no(tx.error);
    });
  } finally { db.close(); }
}
// Where the browser won't keep anything, clips last until the page is closed.
const kept = [];
/** clip: { title, about, number, view, at, blob }. True if it will still be there next time. */
export async function saveClip(clip) {
  if (await allowed()) await putInFolder(folderName(clip), fileName(clip), clip.blob).catch(() => {}); // the folder may be gone: it is kept here all the same
  try { await store('readwrite', (s) => s.add(clip)); return true; } catch { kept.push({ ...clip, id: `t${kept.length}${clip.at}` }); return false; }
}
export async function allClips() {
  let saved = [];
  try { saved = await store('readonly', (s) => s.getAll()); } catch { /* not allowed here */ }
  return [...saved, ...kept].sort((a, b) => b.at - a.at);
}
async function dropClip(id) {
  const i = kept.findIndex((c) => c.id === id);
  if (i >= 0) kept.splice(i, 1); else await store('readwrite', (s) => s.delete(id));
}

/** The number for the next replay: one more than the last, whatever is still here. */
export async function nextNumber(last = 0) { return Math.max(last, ...(await allClips()).map((c) => c.number || 0)) + 1; }
const safe = (name) => name.replace(/[\\/:*?"<>|]+/g, ' ').trim();
/** “Replay 1”. The oldest ones have no number, just their match. */
export const folderName = (c) => (c.number ? `Replay ${c.number}` : safe(c.title || c.name || 'Replay'));
/** “FG-19 replay 1 view-eye.mp4”. */
export function fileName({ blob, name, at, number, view }) {
  if (number) return `FG-19 replay ${number} ${view}.${ext(blob.type)}`;
  const d = new Date(at), two = (n) => String(n).padStart(2, '0');
  return `${name}-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.${ext(blob.type)}`;
}
/** The clips by replay, newest first, the views of each in their usual order. */
export function replays(clips) {
  const by = new Map(), order = Object.keys(VIEWS);
  for (const c of clips) { const key = c.number ? `n${c.number}` : `c${c.id}`; by.set(key, [...(by.get(key) || []), c]); }
  return [...by].map(([key, list]) => ({ key, name: folderName(list[0]), views: list.sort((a, b) => order.indexOf(a.view) - order.indexOf(b.view)) }));
}
/** Hand over a file. Rejects if that was cancelled. */
export async function saveFile(blob, filename) {
  const own = await window.claude?.use?.('downloads'); // inside an artifact, links can't save files
  if (own) { await own.save({ filename, data: blob }); return; }
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Where recordings go: a folder of your choice, with all you have so far. */
async function folderRow(clips, el) {
  const row = document.createElement('div'), p = document.createElement('p'), b = document.createElement('button'), dir = await theFolder();
  row.className = 'clips-folder'; p.className = 'note'; b.className = 'secondary';
  p.setAttribute('role', 'status');
  p.textContent = dir ? `Every replay also goes into your folder “${dir.name}”, in a folder of its own.` : 'Pick your “FG 19” folder (or any other) on your computer and every replay goes into it too.';
  b.textContent = dir ? 'Change folder' : 'Choose a folder';
  b.addEventListener('click', async () => {
    try { await pickFolder(); } catch { return; }
    try { for (const c of clips) await putInFolder(folderName(c), fileName(c), c.blob); } catch { p.textContent = 'Couldn’t write to that folder. Try another one.'; return; }
    clipsScreen(el);
  });
  row.append(p, b);
  return row;
}

const make = (tag, text = '', cls = '') => Object.assign(document.createElement(tag), { textContent: text, className: cls });
const size = (list) => `${(list.reduce((n, c) => n + c.blob.size, 0) / 1e6).toFixed(1)} MB`;
function button(text, cls, run) { const b = make('button', text, cls); b.addEventListener('click', () => run(b)); return b; }
const download = (text, cls, get) => button(text, cls, async (b) => {
  b.textContent = 'One moment…';
  try { await saveFile(...await get()); b.textContent = text; } catch { b.textContent = 'Download was cancelled. Try again'; }
});
const about = (c) => `${c.number ? `${c.title}. ` : ''}${c.about}. ${new Date(c.at).toLocaleDateString()}`;

let urls = [];
const video = (c, more) => { const src = URL.createObjectURL(c.blob); urls.push(src); return Object.assign(document.createElement('video'), { src, preload: 'metadata', playsInline: true, muted: true, ...more }); };
/** The Replays page: a folder for each replay, or what is in the one called `key`. */
export async function clipsScreen(el, key = null) {
  const clips = await allClips(), all = replays(clips), open = all.find((r) => r.key === key), row = open ? null : canPickFolder() && await folderRow(clips, el);
  for (const u of urls) URL.revokeObjectURL(u);
  urls = [];
  el.replaceChildren();
  if (open) { inside(el, open); return; }
  if (row) el.append(row);
  if (!all.length) el.append(make('p', 'Nothing saved yet. Press Save while a replay is running and it will be here, with every view of it.', 'note'));
  for (const { key: k, name, views } of all) {
    const b = button('', 'replay-folder', () => clipsScreen(el, k));
    b.append(video(views[0], { tabIndex: -1 }), make('b', name), make('span', about(views[0])), make('span', `${views.length} ${views.length > 1 ? 'views' : 'view'}, ${size(views)}`));
    el.append(b);
  }
}
function inside(el, { name, views }) {
  const head = make('div', '', 'replay-head'), tools = make('div'), [c] = views;
  head.append(button('← All replays', 'secondary', () => clipsScreen(el)), make('h3', name), make('p', about(c), 'note'), tools);
  if (views.length > 1) tools.append(download(`Download all ${views.length} views (${size(views)})`, 'primary', async () => [await zip(views.map((v) => ({ name: `${name}/${fileName(v)}`, blob: v.blob }))), `FG-19 ${name.toLowerCase()}.zip`]));
  tools.append(button('Delete this replay', 'secondary', async (b) => {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Really delete it?'; return; }
    for (const v of views) await dropClip(v.id);
    clipsScreen(el);
  }));
  el.append(head);
  for (const v of views) {
    const box = make('article');
    box.append(video(v, { controls: true, loop: true, muted: false }), make('h4', VIEWS[v.view] || 'Video'), download(`Download ${ext(v.blob.type).toUpperCase()} (${size([v])})`, 'secondary', () => [v.blob, fileName(v)]));
    el.append(box);
  }
}
