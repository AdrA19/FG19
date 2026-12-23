// Your own clubs: reading a kit sheet, and what two clubs wear when one has kits of its own.
import { readSheet, layoutOf, LAYOUTS } from '../src/render/kitsheet.js';
import { CLUBS, kits, clash, squadNames, squadNumbers } from '../src/sim/teams.js';
import { cleanEdit } from '../src/customs.js';
import { clearAround, filled } from '../src/cutout.js';
import { Looks, squeeze, unsqueeze } from '../src/net/looks.js';

let ok = true;
const check = (good, what) => { if (!good) { ok = false; console.error('FAIL:', what); } };

// Every part is read from its own piece of the sheet, never from the empty space around.
const inside = {
  lying: { shirt: [135, 117, 505, 275], sleeves: [80, 3, 240, 125], shorts: [47, 390, 450, 505], socks: [374, 2, 503, 117] },
  standing: { shirt: [163, 0, 350, 379], sleeves: [74, 118, 440, 268], shorts: [1, 383, 511, 509], socks: [355, 272, 503, 377] },
};
for (const [layout, boxes] of Object.entries(inside)) for (const [name, [x0, y0, x1, y1]] of Object.entries(boxes)) {
  const from = LAYOUTS[layout].from[name];
  for (let u = 0.005; u < 1; u += 0.01) for (let v = 0.005; v < 1; v += 0.01) {
    const [x, y] = from(u, v);
    if (!(x >= x0 && x <= x1 && y >= y0 && y <= y1)) { check(false, `${layout} ${name} reads ${x.toFixed(0)}, ${y.toFixed(0)}`); u = v = 1; }
  }
}
// A red sheet with a blue front and white shorts, at twice the size.
const n = 1024, data = new Uint8ClampedArray(n * n * 4).fill(255);
const paint = (x0, y0, x1, y1, c) => { for (let y = y0 * 2; y < y1 * 2; y++) for (let x = x0 * 2; x < x1 * 2; x++) data.set(c, (y * n + x) * 4); };
paint(0, 0, 512, 280, [200, 20, 20]); paint(322, 110, 512, 280, [20, 40, 200]);
const sheet = readSheet(data, n), at = (part, w, x, y) => [...sheet.parts[part].slice((y * w + x) * 4, (y * w + x) * 4 + 3)].join();
check(at('shirt', 1024, 256, 300) === '20,40,200' && at('shirt', 1024, 768, 300) === '200,20,20', 'front and back are mixed up');
check(sheet.colours.shorts === '#ffffff' && sheet.ink === '#ffffff', 'the wrong plain colours');

// The older layout is told apart by where its pieces are: see-through or white in between.
for (const empty of [[0, 0, 0, 0], [255, 255, 255, 255]]) {
  const old = new Uint8ClampedArray(512 * 512 * 4), fill = (x0, y0, x1, y1, c) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) old.set(c, (y * 512 + x) * 4); };
  fill(0, 0, 512, 512, empty);
  fill(182, 0, 331, 178, [200, 20, 20, 255]); fill(163, 178, 350, 378, [20, 40, 200, 255]); // back, front
  for (const [a, b, c, d] of [[74, 118, 174, 268], [340, 118, 440, 268], [10, 272, 158, 377], [355, 272, 503, 377], [1, 383, 226, 509], [288, 383, 511, 509]]) fill(a, b, c, d, [30, 160, 60, 255]);
  const kit = readSheet(old, 512), px = (x) => [...kit.parts.shirt.slice((300 * 1024 + x) * 4, (300 * 1024 + x) * 4 + 3)].join();
  check(layoutOf(old, 512) === 'standing' && px(256) === '20,40,200' && px(768) === '200,20,20' && kit.colours.shorts === '#1ea03c', 'the older layout is read wrong');
}
{ // Something painted behind the pieces: no empty space to tell by.
  const full = (f) => { const d = new Uint8ClampedArray(512 * 512 * 4); for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) d.set([...f(x, y), 255], (y * 512 + x) * 4); return d; };
  const stripes = (k) => (Math.floor(k / 40) % 2 ? [200, 30, 60] : [230, 230, 235]);
  check(layoutOf(full((x, y) => stripes(Math.abs(x - 255.5) + y)), 512) === 'standing', 'a full sheet in the older layout is not known');
  check(layoutOf(full((x, y) => stripes(Math.abs(y - 193.5) + x)), 512) === 'lying', 'a full sheet in the newer layout is not known');
}
check(layoutOf(data, n) === 'lying', 'the newer layout is taken for the older');

// The badge can be taken off: the stripes under it stay, and its middle is found.
{
  const d = new Uint8ClampedArray(512 * 512 * 4), put = (x, y, c) => d.set([...c, 255], (y * 512 + x) * 4), stripe = (x) => (Math.floor(Math.abs(x - 255.5) / 40) % 2 ? [200, 30, 60] : [230, 230, 235]);
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) put(x, y, stripe(Math.abs(x - 255.5) + 255.5 + (y < 180 ? y : 0)));
  for (let y = 214; y < 238; y++) for (let x = 276; x < 296; x++) put(x, y, [0, 160, 0]);
  const { bare, parts } = readSheet(d, 512), { x, y, w, data: cloth, at } = bare.shirt, green = (r, g, b) => g > r + 40 && g > b + 40;
  const under = (at[1] * 1024 + at[0]) * 4, over = ((at[1] - y) * w + at[0] - x) * 4;
  let left = 0; for (let i = 0; i < cloth.length; i += 4) if (green(cloth[i], cloth[i + 1], cloth[i + 2])) left++;
  check(layoutOf(d, 512) === 'standing' && green(...parts.shirt.slice(under, under + 3)) && !green(...cloth.slice(over, over + 3)) && left === 0, 'the badge on a kit file stays');
}

// An away kit of your own is worn when the shirts clash, and only then.
const [a, b] = [CLUBS[0], CLUBS.find((c) => c.id && clash(CLUBS[0], c))], other = CLUBS.find((c) => c.id && !clash(CLUBS[0], c));
const own = { shirt: '#ff00ff', trim: '#ff00ff', shorts: '#ff00ff', socks: '#ff00ff', pattern: 'plain', art: 'away file' };
check(kits(a, { ...b, art: 'home file', away: own })[1].art === 'away file', 'your away kit stayed at home');
check(kits(a, { ...b, art: 'home file' })[1].art === null, 'a change kit kept the picture of the home kit');
check(kits(a, { ...other, art: 'home file', away: own })[1].art === 'home file', 'no clash, no change');

const e = cleanEdit(3, { name: '  <img src=x>  My  Club ', short: 'a-bcd', shirt: 'red', trim: '#ABCDEF', pattern: 'constructor', rating: 99 });
check(JSON.stringify(e) === JSON.stringify({ name: 'img src=x My Club', short: 'ABC', trim: '#abcdef' }), `an edit was not cleaned: ${JSON.stringify(e)}`);
check(!Object.keys(cleanEdit(3, CLUBS[3])).length, 'an unchanged club counts as changed');
check(JSON.stringify(cleanEdit(3, { main: '#ABCDEF', accent: 'blue' })) === '{"main":"#abcdef"}', 'team colours were not cleaned');
// A logo with white, or painted grey squares, around it: only what is around goes.
const badge = (back) => { const d = new Uint8ClampedArray(64 * 64 * 4); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const r = Math.hypot(x - 32, y - 32); d.set(r > 20 ? back(x, y) : r > 12 ? [20, 40, 160, 255] : [255, 255, 255, 255], (y * 64 + x) * 4); } return d; };
const seen = (d, x, y) => d[(y * 64 + x) * 4 + 3];
for (const back of [() => [255, 255, 255, 255], (x, y) => ((x >> 3) + (y >> 3)) % 2 ? [255, 255, 255, 255] : [204, 204, 204, 255]]) {
  const d = badge(back);
  check(clearAround(d, 64, 64) && !seen(d, 0, 0) && !seen(d, 60, 32) && seen(d, 32, 32) === 255 && seen(d, 32, 16) === 255 && filled(d, 64, 64)[0] === 12, 'the white around a logo stays, or too much goes');
}
for (const back of [() => [0, 0, 0, 0], () => [200, 20, 30, 255]]) { const d = badge(back), was = d.join(); check(!clearAround(d, 64, 64) && d.join() === was, 'a logo that is fine was changed'); }

// To a friend: the club arrives as it is here, and nothing but a kit sheet gets through.
const small = new Uint8ClampedArray(512 * 512 * 4).fill(255);
for (let i = 0; i < small.length; i += 4) { small[i] = i % 251; small[i + 1] = (i >> 9) % 256; }
const logo = new Uint8ClampedArray(128 * 128 * 4).map((_, i) => (i * 7) % 256); // see-through in places
// Players of your own: only what can be chosen, and the name shows everywhere.
const who = cleanEdit(5, { players: { 3: { name: ' <b>Raju "10" ', skin: 2, hair: 9, face: 4, eyes: '#ABCDEF', boots: 'red', evil: 1 }, 40: { name: 'x' }, a: { skin: 1 }, 7: { skin: 7 }, 8: null } });
check(JSON.stringify(who) === JSON.stringify({ players: { 3: { name: 'bRaju 10', skin: 2, face: 4, eyes: '#abcdef' } } }), `a player was not cleaned: ${JSON.stringify(who)}`);
CLUBS[5].players = { 9: { number: 10 }, 3: { number: 77 } };
{ const n = squadNumbers(5); check(n[9] === 10 && n[7] === 9 && n[3] === 77 && new Set(n).size === n.length, `shirt numbers: ${n}`); }
CLUBS[5].players = who.players;
check(squadNames(5)[3] === 'bRaju 10' && squadNames(5)[4] !== 'bRaju 10', 'the name you gave');
CLUBS[5].players = null;

const lent = [], theirs = new Looks(null, { lend: (id, edit, kits) => lent.push([id, edit, { ...kits }]) }, () => {});
const line = { sendFile: async (d) => theirs.heard(typeof d === 'string' ? JSON.parse(d) : d) };
const ours = new Looks(line, { mine: () => ({ edit: { name: 'Mine' }, kits: { logo, home: small, gk: small } }) }, () => {});
const settled = async (n) => { for (let i = 0; i < 200 && lent.length < n; i++) await new Promise((r) => { setTimeout(r, 10); }); };
ours.offer([5]); ours.offer([5]);
await settled(4);
const [id, edit, got] = lent.at(-1);
check(lent.length === 4 && id === 5 && edit.name === 'Mine' && ['home', 'gk'].every((k) => got[k]?.length === small.length && got[k].every((v, i) => v === small[i])) && got.logo?.every((v, i) => v === logo[i]), 'the kits did not arrive as they were');
check(await unsqueeze(await squeeze(small).then((b) => b.slice(0, 900)), 'home') === null, 'half a kit was accepted');
const bomb = new Uint8Array(await new Response(new Blob([new Uint8Array(3e6)]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
check(await unsqueeze(bomb, 'home') === null && await unsqueeze(bomb, 'logo') === null, 'too big a kit was accepted');
for (const bad of [{ club: 999 }, { club: '__proto__' }, null, { club: 1, kits: [['home', 9e9]] }, { club: 1, kits: [['constructor', 10]] }]) theirs.heard(bad);
theirs.heard(new ArrayBuffer(50));
check(lent.length === 4, 'nonsense was taken for a club');

if (!ok) process.exit(1);
console.log('kits ok');
