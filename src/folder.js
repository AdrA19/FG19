// The download: a zip that unpacks to a folder "FG 19" with the game in it and
// a folder "recordings" for the saved replays. Browsers that can write to a
// folder of yours (Chrome, Edge) put new recordings straight into it.
const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function crc(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = TABLE[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
/** files: [{ name, blob }], a name ending in / is a folder. Nothing is compressed: video already is. */
export async function zip(files) {
  const parts = [], index = [], now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), day = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  let at = 0;
  const block = (...fields) => { // [bytes, value] each, little-endian
    const b = new DataView(new ArrayBuffer(fields.reduce((n, [size]) => n + size, 0)));
    let i = 0;
    for (const [size, v] of fields) { if (size === 2) b.setUint16(i, v, true); else b.setUint32(i, v, true); i += size; }
    return b.buffer;
  };
  for (const { name, blob } of files) {
    const data = blob ? new Uint8Array(await blob.arrayBuffer()) : new Uint8Array(), label = new TextEncoder().encode(name);
    const about = [[2, 20], [2, 0x800], [2, 0], [2, time], [2, day], [4, crc(data)], [4, data.length], [4, data.length], [2, label.length], [2, 0]]; // 0x800: names are UTF-8
    parts.push(block([4, 0x04034b50], ...about), label, data);
    index.push(block([4, 0x02014b50], [2, 20], ...about, [2, 0], [2, 0], [2, 0], [4, name.endsWith('/') ? 16 : 0], [4, at]), label);
    at += 30 + label.length + data.length;
  }
  const size = index.reduce((n, p) => n + p.byteLength, 0);
  return new Blob([...parts, ...index, block([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0])], { type: 'application/zip' });
}

/** `recordings`: [{ name, blob }]. */
export const gameFolder = (html, recordings) => zip([
  { name: 'FG 19/' }, { name: 'FG 19/FG19.html', blob: new Blob([html], { type: 'text/html' }) },
  { name: 'FG 19/recordings/' }, ...recordings.map((r) => ({ name: `FG 19/recordings/${r.name}`, blob: r.blob })),
]);

// ------------------------------------------------ a folder of yours, remembered
const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('fg19.folder', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('at');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function store(mode, run) {
  const db = await open();
  try {
    return await new Promise((ok, no) => { const tx = db.transaction('at', mode), q = run(tx.objectStore('at')); tx.oncomplete = () => ok(q.result); tx.onerror = tx.onabort = () => no(tx.error); });
  } finally { db.close(); }
}
let folder; // undefined: not looked up yet
export const canPickFolder = () => typeof showDirectoryPicker === 'function' && window === top;
export async function theFolder() {
  if (folder === undefined) { try { folder = (canPickFolder() && await store('readonly', (s) => s.get('recordings'))) || null; } catch { folder = null; } }
  return folder;
}
/** Ask which one. Rejects if that was cancelled. */
export async function pickFolder(ask = () => showDirectoryPicker({ id: 'fg19', mode: 'readwrite' })) {
  let dir = await ask();
  // Picked the game's folder: the one for recordings is inside it.
  if (dir.name === 'FG 19') dir = await dir.getDirectoryHandle('recordings', { create: true });
  folder = dir;
  await store('readwrite', (s) => s.put(dir, 'recordings')).catch(() => {}); // else until the page is closed
  return dir;
}
/** May we write there? After a restart the browser asks again, which it only does on a click or a key. */
export async function allowed() {
  const dir = await theFolder();
  if (!dir) return false;
  try { return (await dir.queryPermission?.({ mode: 'readwrite' }) ?? 'granted') === 'granted' || await dir.requestPermission({ mode: 'readwrite' }) === 'granted'; } catch { return false; }
}
/** Put a recording in it, in the folder `inside` there, unless it is already there. */
export async function putInFolder(inside, name, blob) {
  const to = await folder.getDirectoryHandle(inside, { create: true });
  let file;
  for (let n = 1; ; n++) { // never over another recording of the same name
    const [, first, end] = name.match(/^(.*?)(\.\w+)?$/);
    file = await to.getFileHandle(n > 1 ? `${first} (${n})${end || ''}` : name, { create: true });
    const { size } = await file.getFile();
    if (size === blob.size) return;
    if (!size) break;
  }
  const w = await file.createWritable();
  await w.write(blob); await w.close();
}
