// Your clubs as your friend sees them: names, colours, logos and kits go over
// before the match. Pictures travel as plain pixels, squeezed, never as picture files, so
// all that can come out at the other end is a kit sheet or a logo of the right size.
import { CLUBS, isCasual } from '../sim/teams.js';
import { FILES, LOGO } from '../customs.js';

/** How many bytes of pixels. */
const sizeOf = (name) => (name === 'logo' ? LOGO * LOGO : 512 * 512) * 4;
const CHUNK = 16000, MOST = 1.6e6; // bytes: of one message; of one squeezed kit
const OFFERS = 300; // clubs from one friend: more than anybody changes theirs in an evening
const NAMES = Object.keys(FILES);

const through = (bytes, by) => new Blob([bytes]).stream().pipeThrough(by);
/** The pixels of a kit or logo, squeezed. */
export async function squeeze(pixels) { return new Uint8Array(await new Response(through(pixels, new CompressionStream('deflate'))).arrayBuffer()); }
/** The pixels again, or null if they aren't exactly as many as a `name` has. */
export async function unsqueeze(bytes, name) {
  const out = new Uint8ClampedArray(sizeOf(name)), from = through(bytes, new DecompressionStream('deflate')).getReader();
  let n = 0;
  try {
    for (;;) {
      const { done, value } = await from.read();
      if (done) return n === out.length ? out : null;
      if (n + value.length > out.length) { from.cancel().catch(() => {}); return null; } // more than there can be
      out.set(value, n); n += value.length;
    }
  } catch { return null; }
}

export class Looks {
  /** customs: yours; got(club): something of theirs has come. */
  constructor(link, customs, got) { Object.assign(this, { link, customs, got, count: 0, sent: new Map(), coming: null, latest: {}, busy: Promise.resolve(), opening: Promise.resolve() }); }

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
      if (!Number.isInteger(data?.club) || !isCasual(data.club) || this.count >= OFFERS || !kits.every(([name, size]) => NAMES.includes(name) && Number.isInteger(size) && size > 0 && size <= MOST)) return;
      this.customs.lend(data.club, data.edit, {});
      this.coming = { club: data.club, edit: data.edit, kits, bytes: kits.length ? new Uint8Array(kits[0][1]) : null, at: 0, ready: {}, no: ++this.count };
      this.latest[data.club] = this.count; // what is still to come of an older one is no use any more
      this.got(data.club);
      return;
    }
    const c = this.coming;
    if (!c?.bytes || c.at + data.byteLength > c.bytes.length) { this.coming = null; return; }
    c.bytes.set(new Uint8Array(data), c.at); c.at += data.byteLength;
    if (c.at < c.bytes.length) return;
    const [name] = c.kits.shift(), whole = c.bytes;
    c.bytes = c.kits.length ? new Uint8Array(c.kits[0][1]) : null; c.at = 0;
    // One after the other: unpacked they are big.
    const old = () => this.over || this.latest[c.club] !== c.no;
    this.opening = this.opening.then(async () => {
      const pixels = old() ? null : await unsqueeze(whole, name);
      if (!pixels || old()) return;
      c.ready[name] = pixels;
      this.customs.lend(c.club, c.edit, c.ready);
      this.got(c.club);
    }).catch((e) => console.warn('A kit that can’t be worn:', e));
  }
}
