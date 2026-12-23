// Saved replays: films the game's own picture while a replay runs, keeps the
// clips in the browser (IndexedDB) and hands them out as video files. MP4 where
// the browser can make it (Chrome, Edge, Safari), WebM otherwise (Firefox).
import { allowed, canPickFolder, pickFolder, putInFolder, theFolder } from './folder.js';

const TYPES = ['video/mp4;codecs="avc1.640028,mp4a.40.2"', 'video/mp4;codecs="avc1.42E01F,mp4a.40.2"', 'video/mp4', 'video/webm;codecs="vp9,opus"', 'video/webm'];
export const videoType = () => (typeof MediaRecorder === 'undefined' ? null : TYPES.find((t) => MediaRecorder.isTypeSupported(t)) || null);
const ext = (type) => (type.startsWith('video/mp4') ? 'mp4' : 'webm');
export const formatName = () => (videoType()?.startsWith('video/mp4') ? 'MP4' : 'video');

/** One clip being made: call frame() after every picture, then stop(). */
export class Film {
  constructor({ source, sound, caption, sharp }) {
    this.source = source; this.caption = caption;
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
  frame() {
    this.begun = true;
    if (this.rec.state === 'paused') this.rec.resume();
    const { g, canvas: c } = this;
    g.drawImage(this.source, 0, 0, c.width, c.height);
    g.font = '700 24px Arial, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left';
    const w = g.measureText(this.caption).width + 32, y = c.height - 62;
    g.fillStyle = 'rgba(25,25,25,0.75)'; g.fillRect(22, y, w, 40);
    g.fillStyle = '#D97757'; g.fillRect(22, y, 5, 40);
    g.fillStyle = '#FAF9F5'; g.fillText(this.caption, 40, y + 21);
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
  if (await allowed()) await putInFolder(fileName(clip), clip.blob).catch(() => {}); // the folder may be gone: it is kept here all the same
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

/** The number for the next recording: one more than the last, whatever is still here. */
export async function nextNumber(last = 0) { return Math.max(last, ...(await allClips()).map((c) => c.number || 0)) + 1; }
/** “FG-19 recording 1 view-eye.mp4”. Older ones have the match and when it was saved. */
export function fileName({ blob, name, at, number, view }) {
  if (number) return `FG-19 recording ${number} ${view}.${ext(blob.type)}`;
  const d = new Date(at), two = (n) => String(n).padStart(2, '0');
  return `${name}-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.${ext(blob.type)}`;
}
export const downloadClip = (clip) => saveFile(clip.blob, fileName(clip));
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
  p.textContent = dir ? `Every recording also goes into your folder “${dir.name}”.` : 'Pick your “FG 19” folder (or any other) and every recording goes into it too.';
  b.textContent = dir ? 'Change folder' : 'Choose a folder';
  b.addEventListener('click', async () => {
    try { await pickFolder(); } catch { return; }
    try { for (const c of clips) await putInFolder(fileName(c), c.blob); } catch { p.textContent = 'Couldn’t write to that folder. Try another one.'; return; }
    clipsScreen(el);
  });
  row.append(p, b);
  return row;
}

let urls = [];
/** The Replays screen. */
export async function clipsScreen(el) {
  const clips = await allClips();
  for (const u of urls) URL.revokeObjectURL(u);
  urls = [];
  el.replaceChildren();
  if (canPickFolder()) el.append(await folderRow(clips, el));
  if (!clips.length) { const p = document.createElement('p'); p.className = 'note'; p.textContent = 'Nothing saved yet. Press Save while a replay is running (or F on the keyboard) and every view of it will be here.'; el.append(p); return; }
  for (const c of clips) {
    const box = document.createElement('article'), url = URL.createObjectURL(c.blob);
    urls.push(url);
    const video = Object.assign(document.createElement('video'), { src: url, controls: true, loop: true, preload: 'metadata', playsInline: true });
    const h = document.createElement('h3'), p = document.createElement('p'), row = document.createElement('div');
    h.textContent = c.number ? fileName(c).replace(/\.\w+$/, '') : c.title;
    p.className = 'note'; p.textContent = `${c.number ? `${c.title}. ` : ''}${c.about}. ${new Date(c.at).toLocaleDateString()}, ${(c.blob.size / 1e6).toFixed(1)} MB`;
    const button = (text, cls, run) => { const b = document.createElement('button'); b.className = cls; b.textContent = text; b.addEventListener('click', () => run(b)); row.append(b); };
    button(`Download ${ext(c.blob.type).toUpperCase()}`, 'primary', (b) => downloadClip(c).catch(() => { b.textContent = 'Download was cancelled. Try again'; }));
    button('Delete', 'secondary', async (b) => {
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Really delete?'; return; }
      await dropClip(c.id); clipsScreen(el);
    });
    box.append(video, h, p, row);
    el.append(box);
  }
}
