// ASCII mode in the menus: badges, shirts, faces and icons become letters too. Whatever
// picture comes into view is painted once more by fg19ascii (loadingScene.js) and takes
// the place of the old one, which is put back when the mode goes off.
const WHAT = ':is(#menu, .overlay, #ref, #tour, #intro, #touch-ui) svg, #hud svg.crest, img[data-face]';
const SLICES = { s1: '#', s2: 'o', s3: '+', s4: '%', s5: '=' }; // every slice of a pie has a letter of its own, the same as in the list beside it
// Signs that are no letters, in what is written.
const SIGNS = { '★': '*', '☆': '.', '●': 'o', '○': '.', '✚': '+', '→': '>', '←': '<', '↑': '^', '↓': 'v', '▲': '^', '▼': 'v', '✓': 'x', '✔': 'x' }, SIGN = new RegExp(`[${Object.keys(SIGNS).join('')}]`, 'g');
const said = new Map(); // text: what it was
const LETTER = 4.4; // px: how wide one is
const kept = new Map(); // picture: what it was, or for a face its own address
const made = new Map(); // what comes out for what goes in
let watch = null, seen = null;

const image = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
/** From something that can be drawn: a picture in letters, `w` by `h` on the page. */
function write(pic, w, h, solid, letter = LETTER, marks = null) {
  const c = document.createElement('canvas'), cols = Math.max(7, Math.round(w / letter)), rows = Math.max(4, Math.round(h / letter / 1.75)), k = 3, wide = Math.max(4, Math.round(w / cols * k)), high = Math.max(7, Math.round(h / rows * k));
  c.width = cols * wide; c.height = rows * high;
  window.fg19ascii(pic, c.getContext('2d'), cols, rows, wide, high, { solid, marks, onDark: document.documentElement.dataset.look === 'dark' });
  return c.toDataURL();
}
/** A drawing as it looks on the page, with the colours it gets from the stylesheet. */
async function drawing(svg, w, h, ground = null) {
  const pic = document.createElement('canvas'), box = svg.viewBox.baseVal, own = svg.querySelector('image');
  pic.width = Math.ceil(w * 2); pic.height = Math.ceil(h * 2);
  const g = pic.getContext('2d');
  if (own) { // a logo of yours
    const i = await image(own.getAttribute('href')), k = pic.width / box.width, at = (a) => Number(own.getAttribute(a) || 0) * k;
    g.drawImage(i, at('x'), at('y'), at('width'), at('height'));
    return pic;
  }
  ground?.(g, pic.width, pic.height);
  const copy = svg.cloneNode(true), from = [svg, ...svg.querySelectorAll('*')], to = [copy, ...copy.querySelectorAll('*')];
  from.forEach((e, i) => { const s = getComputedStyle(e); for (const p of ['fill', 'stroke', 'stroke-width', 'opacity', 'stroke-linecap', 'stroke-linejoin']) to[i].style.setProperty(p, s.getPropertyValue(p)); if (ground && i) { to[i].style.vectorEffect = 'non-scaling-stroke'; to[i].style.strokeWidth = '8px'; if (s.stroke !== 'none') to[i].style.stroke = '#f1f3ea'; } });
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); copy.setAttribute('width', pic.width); copy.setAttribute('height', pic.height);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }));
  try { g.drawImage(await image(url), 0, 0, pic.width, pic.height); } finally { URL.revokeObjectURL(url); }
  return pic;
}
/** What is under the lines of a tactics pitch: mown grass, or the roof around the court. */
const under = (cage) => (g, w, h) => {
  if (cage) { g.fillStyle = '#3a4149'; g.fillRect(0, 0, w, h); return; }
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#489744' : '#357332'; g.fillRect(0, Math.floor(i * h / 8), w, Math.ceil(h / 8)); }
};
const colour = (css) => { const g = document.createElement('canvas').getContext('2d'); g.fillStyle = css; g.fillRect(0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); };
const paint = async (el, w, h) => {
  const board = el.closest('.tp');
  if (board) return write(await drawing(el, w, h, under(board.classList.contains('court'))), w, h, true, 6);
  if (!el.closest('.pie')) return write(await drawing(el, w, h), w, h, false);
  const marks = [...el.querySelectorAll('[class]')].map((s) => [colour(getComputedStyle(s).fill), SLICES[s.getAttribute('class')]]);
  return write(await drawing(el, w, h), w, h, false, 5.5, [...marks, [colour(getComputedStyle(document.documentElement).getPropertyValue('--ivory')), ' ']]);
};
async function turn(el) {
  const face = el.tagName === 'IMG';
  if (face ? el.src === el.lettered || el.src.startsWith('data:image/gif') : kept.has(el)) return;
  const { width: w, height: tall } = el.getBoundingClientRect(), box = face ? null : el.viewBox.baseVal;
  if (w < 4 || (box && !box.width)) return;
  const was = face ? el.src : el.innerHTML, h = face || el.closest('.tp') ? tall : w * box.height / box.width;
  const key = `${Math.round(w)} ${Math.round(h)} ${document.documentElement.dataset.look} ${face ? was : getComputedStyle(el).color + el.outerHTML.replace(/crest\d+|kit\d+/g, '')}`;
  kept.set(el, was);
  try {
    if (made.size > 400) made.clear();
    if (!made.has(key)) made.set(key, face ? write(await image(was), w, h, true) : await paint(el, w, h));
    if (!watch || !el.isConnected) { if (!watch) kept.delete(el); return; }
    if (face) { if (el.src === was) { el.lettered = made.get(key); el.src = el.lettered; } } else el.innerHTML = `<image href="${made.get(key)}" x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" preserveAspectRatio="none"/>${el.closest('.pie') ? `<g>${was}</g>` : ''}`; // the slices stay on top, unseen: pointing at one still says what it is
  } catch { /* it stays a picture */ }
}
const look = (el) => { if (el.closest('.tp')) turn(el); seen.unobserve(el); seen.observe(el); }; // a pitch at once: it is drawn anew with every change
/** The signs in the texts of `el`. */
function respell(el) {
  const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let t = texts.currentNode; t; t = texts.nextNode()) if (t.nodeType === 3 && t.data.search(SIGN) >= 0) { said.set(t, t.data); t.data = t.data.replace(SIGN, (c) => SIGNS[c]); }
}
const TEXTS = '#menu, .overlay, #tour, #ball-arrow, #controls-panel, #replay';

/** On or off; again: the colours have changed. */
export function asciiUI(on, again = false) {
  if (again && !watch) return;
  if (watch) {
    watch.disconnect(); seen.disconnect(); watch = seen = null;
    for (const [el, was] of kept) if (el.tagName === 'IMG') { if (el.src === el.lettered) el.src = was; } else el.innerHTML = was;
    for (const [t, was] of said) t.data = was;
    kept.clear(); said.clear();
  }
  if (!on) { made.clear(); return; }
  seen = new IntersectionObserver((all) => { for (const { target, isIntersecting } of all) if (isIntersecting) turn(target); });
  watch = new MutationObserver((all) => {
    for (const { type, target, addedNodes } of all) {
      if (type === 'attributes') { if (target.matches('img[data-face]') && target.src !== target.lettered) look(target); continue; }
      if (addedNodes.length && target.closest?.(TEXTS)) for (const n of addedNodes) respell(n);
      for (const n of addedNodes) if (n.nodeType === 1) { if (n.matches(WHAT)) look(n); for (const el of n.querySelectorAll(WHAT)) look(el); }
    }
    if (kept.size > 600) for (const el of kept.keys()) if (!el.isConnected) kept.delete(el);
    if (said.size > 600) for (const t of said.keys()) if (!t.isConnected) said.delete(t);
  });
  watch.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
  for (const el of document.querySelectorAll(WHAT)) look(el);
  for (const el of document.querySelectorAll(TEXTS)) respell(el);
}
