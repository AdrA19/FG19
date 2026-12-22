// Your clubs as your friend sees them: names, colours and kits go over before
// the match. Kits travel as plain pixels, squeezed, never as picture files, so
// all that can come out at the other end is a kit sheet of the right size.
import { CLUBS } from '../sim/teams.js';
import { KITS } from '../customs.js';

const SIDE = 512, RAW = SIDE * SIDE * 3;
const CHUNK = 16000, MOST = 1.2e6; // bytes: of one message; of one squeezed kit
const NAMES = Object.keys(KITS);

const through = (bytes, by) => new Blob([bytes]).stream().pipeThrough(by);
/** 512 x 512 pixels, four bytes each, squeezed. */
export async function squeeze(rgba) {
  const rgb = new Uint8Array(RAW);
  for (let i = 0, o = 0; o < RAW; i += 4) { rgb[o++] = rgba[i]; rgb[o++] = rgba[i + 1]; rgb[o++] = rgba[i + 2]; }
  return new Uint8Array(await new Response(through(rgb, new CompressionStream('deflate'))).arrayBuffer());
}
/** The pixels again, or null if they aren't exactly a kit sheet. */
export async function unsqueeze(bytes) {
  const out = new Uint8ClampedArray(SIDE * SIDE * 4).fill(255), from = through(bytes, new DecompressionStream('deflate')).getReader();
  let n = 0;
  try {
    for (;;) {
      const { done, value } = await from.read();
      if (done) return n === RAW ? out : null;
      if (n + value.length > RAW) { from.cancel(); return null; } // more than there can be
      for (const v of value) { out[Math.floor(n / 3) * 4 + (n % 3)] = v; n++; }
    }
  } catch { return null; }
}

export class Looks {
  /** customs: yours; got(club): something of theirs has come. */
  constructor(link, customs, got) { Object.assign(this, { link, customs, got, count: 0, sent: new Map(), coming: null, busy: Promise.resolve() }); }

  /** Send these clubs as you have them, unless they know already. */
  offer(ids) {
    for (const id of ids) {
      const look = CLUBS[id].look || 0;
      if (this.sent.get(id) === look) continue;
      this.sent.set(id, look);
      this.busy = this.busy.then(() => this.send(id)).catch(() => { /* gone, or a browser too old for it: they see the club as it came */ });
    }
  }
  async send(id) {
    const { edit, kits } = this.customs.mine(id), packed = [];
    for (const [name, pixels] of Object.entries(kits)) packed.push([name, await squeeze(pixels)]);
    await this.link.sendFile(JSON.stringify({ club: id, edit, kits: packed.map(([name, b]) => [name, b.length]) }));
    for (const [, bytes] of packed) for (let i = 0; i < bytes.length; i += CHUNK) await this.link.sendFile(bytes.slice(i, i + CHUNK).buffer);
  }

  /** What comes over: a line that says what follows, then the kits, one after the other. */
  heard(data) {
    if (!(data instanceof ArrayBuffer)) {
      const kits = Array.isArray(data?.kits) ? data.kits.slice(0, NAMES.length).map((k) => [k?.[0], k?.[1]]) : [];
      this.coming = null;
      if (!Number.isInteger(data?.club) || !CLUBS[data.club] || !kits.every(([name, size]) => NAMES.includes(name) && Number.isInteger(size) && size > 0 && size <= MOST)) return;
      this.customs.lend(data.club, data.edit, {});
      this.coming = { club: data.club, edit: data.edit, kits, bytes: kits.length ? new Uint8Array(kits[0][1]) : null, at: 0, ready: {}, no: ++this.count };
      this.got(data.club);
      return;
    }
    const c = this.coming;
    if (!c?.bytes || c.at + data.byteLength > c.bytes.length) { this.coming = null; return; }
    c.bytes.set(new Uint8Array(data), c.at); c.at += data.byteLength;
    if (c.at < c.bytes.length) return;
    const [name] = c.kits.shift(), whole = c.bytes;
    c.bytes = c.kits.length ? new Uint8Array(c.kits[0][1]) : null; c.at = 0;
    unsqueeze(whole).then((pixels) => {
      if (!pixels || this.over || (this.latest?.[c.club] ?? 0) > c.no) return;
      (this.latest ||= {})[c.club] = c.no;
      c.ready[name] = pixels;
      this.customs.lend(c.club, c.edit, c.ready);
      this.got(c.club);
    });
  }
}
