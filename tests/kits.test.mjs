// Your own clubs: reading a kit sheet, and what two clubs wear when one has kits of its own.
import { readSheet, PARTS } from '../src/render/kitsheet.js';
import { CLUBS, kits, clash } from '../src/sim/teams.js';
import { cleanEdit } from '../src/customs.js';
import { Looks, squeeze, unsqueeze } from '../src/net/looks.js';

let ok = true;
const check = (good, what) => { if (!good) { ok = false; console.error('FAIL:', what); } };

// Every part is read from its own piece of the sheet, never from the empty space around.
const inside = { shirt: [135, 117, 505, 275], sleeves: [80, 3, 240, 125], shorts: [47, 390, 450, 505], socks: [374, 2, 503, 117] };
for (const [name, [from]] of Object.entries(PARTS)) {
  const [x0, y0, x1, y1] = inside[name];
  for (let u = 0.005; u < 1; u += 0.01) for (let v = 0.005; v < 1; v += 0.01) {
    const [x, y] = from(u, v);
    if (!(x >= x0 && x <= x1 && y >= y0 && y <= y1)) { check(false, `${name} reads ${x.toFixed(0)}, ${y.toFixed(0)}`); u = v = 1; }
  }
}
// A red sheet with a blue front and white shorts, at twice the size.
const n = 1024, data = new Uint8ClampedArray(n * n * 4).fill(255);
const paint = (x0, y0, x1, y1, c) => { for (let y = y0 * 2; y < y1 * 2; y++) for (let x = x0 * 2; x < x1 * 2; x++) data.set(c, (y * n + x) * 4); };
paint(0, 0, 512, 280, [200, 20, 20]); paint(322, 110, 512, 280, [20, 40, 200]);
const sheet = readSheet(data, n), at = (part, w, x, y) => [...sheet.parts[part].slice((y * w + x) * 4, (y * w + x) * 4 + 3)].join();
check(at('shirt', 1024, 256, 300) === '20,40,200' && at('shirt', 1024, 768, 300) === '200,20,20', 'front and back are mixed up');
check(sheet.colours.shorts === '#ffffff' && sheet.ink === '#ffffff', 'the wrong plain colours');

// An away kit of your own is worn when the shirts clash, and only then.
const [a, b] = [CLUBS[0], CLUBS.find((c) => c.id && clash(CLUBS[0], c))], other = CLUBS.find((c) => c.id && !clash(CLUBS[0], c));
const own = { shirt: '#ff00ff', trim: '#ff00ff', shorts: '#ff00ff', socks: '#ff00ff', pattern: 'plain', art: 'away file' };
check(kits(a, { ...b, art: 'home file', away: own })[1].art === 'away file', 'your away kit stayed at home');
check(kits(a, { ...b, art: 'home file' })[1].art === null, 'a change kit kept the picture of the home kit');
check(kits(a, { ...other, art: 'home file', away: own })[1].art === 'home file', 'no clash, no change');

const e = cleanEdit(3, { name: '  <img src=x>  My  Club ', short: 'a-bcd', shirt: 'red', trim: '#ABCDEF', pattern: 'constructor', rating: 99 });
check(JSON.stringify(e) === JSON.stringify({ name: 'img src=x My Club', short: 'ABC', trim: '#abcdef' }), `an edit was not cleaned: ${JSON.stringify(e)}`);
check(!Object.keys(cleanEdit(3, CLUBS[3])).length, 'an unchanged club counts as changed');
// To a friend: the club arrives as it is here, and nothing but a kit sheet gets through.
const small = new Uint8ClampedArray(512 * 512 * 4).fill(255);
for (let i = 0; i < small.length; i += 4) { small[i] = i % 251; small[i + 1] = (i >> 9) % 256; }
const lent = [], theirs = new Looks(null, { lend: (id, edit, kits) => lent.push([id, edit, { ...kits }]) }, () => {});
const line = { sendFile: async (d) => theirs.heard(typeof d === 'string' ? JSON.parse(d) : d) };
const ours = new Looks(line, { mine: () => ({ edit: { name: 'Mine' }, kits: { home: small, gk: small } }) }, () => {});
const settled = async (n) => { for (let i = 0; i < 200 && lent.length < n; i++) await new Promise((r) => { setTimeout(r, 10); }); };
ours.offer([5]); ours.offer([5]);
await settled(3);
const [id, edit, got] = lent.at(-1);
check(lent.length === 3 && id === 5 && edit.name === 'Mine' && ['home', 'gk'].every((k) => got[k]?.length === small.length && got[k].every((v, i) => v === small[i])), 'the kits did not arrive as they were');
check(await unsqueeze(await squeeze(small).then((b) => b.slice(0, 900))) === null, 'half a kit was accepted');
const bomb = new Uint8Array(await new Response(new Blob([new Uint8Array(3e6)]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
check(await unsqueeze(bomb) === null, 'too big a kit was accepted');
for (const bad of [{ club: 999 }, { club: '__proto__' }, null, { club: 1, kits: [['home', 9e9]] }, { club: 1, kits: [['constructor', 10]] }]) theirs.heard(bad);
theirs.heard(new ArrayBuffer(50));
check(lent.length === 3, 'nonsense was taken for a club');

if (!ok) process.exit(1);
console.log('kits ok');
