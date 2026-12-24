import * as THREE from 'three';
import { ROLE } from '../sim/player.js';

import { HAIR as HAIR_STYLES, hairline, paintAngle, paintAcross, faceAngle, HEAD_TOP, HEAD_BOTTOM, BONES, HEADS, upperWith, lowerBody, UPPER_SLOTS, LOWER_SLOTS, simpler, farUpper, farLower, casterGeo } from './body.js';
import { blockBody, blockMaterial, blockCaster } from './blocks.js';
import { Animator } from './animate.js';
import { lowShade, softSkin } from './light.js';
import { lookFor } from '../sim/squads.js';
import { drawCrest } from '../crest.js';
import { cloudy, numbers } from './grain.js';
import { dirtOf } from './wear.js';
import { mainColour } from '../sim/teams.js';
import { positionName } from '../sim/tactics.js';
import { ARENA } from '../sim/constants.js';

const LIGHT = '#e6b592', TAN = '#bb805a', BROWN = '#89583d';
const SKIN_MIX = [...Array(3).fill(LIGHT), ...Array(5).fill(TAN), ...Array(2).fill(BROWN)]; // 30%, 50% and 20% of the players
const HAIR = ['#44321f', '#533522', '#7d5735', '#d0a663', '#3b332e', '#8a4824', '#443d39'];
const DARK_STYLES = HAIR_STYLES.filter((s) => s.dreads); // black players always have dreads, the others any hair
const DARK_HAIR = ['#44321f', '#3b332e', '#4a3323'];
const BOOTS = ['#141414', '#f4f4f4', '#ff4f1f', '#18c3ff', '#d8ff2e', '#ff2e8a'];
/** What you can choose for a player of your own; the order is the number that is kept. */
export const PEOPLE = { skin: ['Light', 'Tan', 'Brown'], hair: ['Crop', 'Textured', 'Bun', 'Dreads', 'Bald'], face: ['1', '2', '3', '4', '5'] };
const SKINS = [LIGHT, TAN, BROWN];
/** What someone looks like: the same in every match, with what you chose for them over it. From 100 on they are people in a career, who keep their face when they change clubs. */
export function lookOf(club, squad, known = lookFor(club.id, squad)) {
  const seed = Math.abs(Math.sin((squad >= 100 ? 0 : club.id * 31.7) + squad * 7.31) * 1000), own = { ...known, ...(squad < 100 && club.players?.[squad]) };
  const pick = (arr, k) => arr[Math.floor(seed * k) % arr.length];
  const skin = own.skin ?? SKINS.indexOf(pick(SKIN_MIX, 1.3)), dark = skin === 2;
  const hair = own.hair ?? HAIR_STYLES.indexOf(pick(dark ? DARK_STYLES : HAIR_STYLES, 5.3));
  return { seed, pick, skin, hair, face: own.face ?? Math.floor((seed * 9.7 % 1) * HEADS.length), hairColour: own.hairColour ?? pick(dark ? DARK_HAIR : HAIR, 2.1), eyes: own.eyes ?? (dark ? '#4a2f1b' : pick(EYES, 4.3)), boots: own.boots ?? pick(BOOTS, 3.7) };
}
const EYES = ['#4a2f1b', '#5b3a20', '#39566b', '#4b5f3a', '#2d1c12'];

const isDark = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return r * 0.3 + g * 0.59 + b * 0.11 < 145; };

// ------------------------------------------------------------ textures
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function colorTexture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Cloth folds, shared by every kit as a normal map (a bump map ripples up close).
let folds = null;
function foldsTexture() {
  if (folds) return folds;
  const N = 256, high = new Float32Array(N * N), data = new Uint8Array(N * N * 4), dots = Array.from({ length: 4096 }, () => Math.random());
  const ease = (t) => t * t * (3 - 2 * t), mod = (a, n) => ((a % n) + n) % n;
  /** Smooth noise that repeats every `wide` in x. */
  const noise = (x, y, wide, layer) => {
    const i = Math.floor(x), j = Math.floor(y), fx = ease(x - i), fy = ease(y - j);
    const at = (a, b) => dots[(mod(a, wide) + mod(b, 32) * 32 + layer * 997) % 4096];
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
  };
  const crease = (n) => Math.exp(-(((2 * n - 1) / 0.42) ** 2)); // a rounded ridge, not a ripple
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N, bend = noise(u * 3, v * 3, 3, 1) * 1.6;
      const h = 0.62 * crease(noise(u * 5 + v * 3 + bend, v * 1.8, 5, 2)) + 0.4 * crease(noise(u * 7 - v * 4 + bend, v * 3 + 9, 7, 3)) + 0.3 * noise(u * 9, v * 8, 9, 4);
      high[y * N + x] = h;
    }
  }
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const at = (a, b) => high[Math.max(0, Math.min(N - 1, b)) * N + mod(a, N)];
      const nx = (at(x - 1, y) - at(x + 1, y)) * 7, ny = (at(x, y - 1) - at(x, y + 1)) * 7, l = Math.hypot(nx, ny, 1);
      data.set([128 + 127 * nx / l, 128 + 127 * ny / l, 128 + 127 / l, 255], (y * N + x) * 4);
    }
  }
  folds = new THREE.DataTexture(data, N, N);
  folds.wrapS = THREE.RepeatWrapping;
  folds.magFilter = THREE.LinearFilter;
  folds.minFilter = THREE.LinearMipmapLinearFilter;
  folds.generateMipmaps = true; folds.anisotropy = 4;
  folds.needsUpdate = true;
  return folds;
}

let knit = null;
/** 25 cm of cloth, for all kits: red is where mud sticks first, green the threads. */
function knitTexture() {
  if (knit) return knit;
  const big = cloudy(4), mid = cloudy(11), small = cloudy(37);
  return knit = numbers(256, (u, v) => {
    const mud = big(u, v) * 0.45 + mid(u, v) * 0.35 + small(u, v) * 0.2;
    return [0.5 + (mud - 0.5) * 1.9, 0.5 + 0.4 * Math.sin((u * 64 + (Math.floor(v * 64) % 2) / 2) * Math.PI * 2), 0, 1];
  });
}
/** Threads and mud on a material of a kit. dirt: { value }, from 0 to 1; across, down: how often that piece of cloth fits on it. */
function sewn(material, dirt, across, down, side) {
  const uniforms = { knit: { value: knitTexture() }, dirt, cloth1: { value: new THREE.Vector3(across, down, side) } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D knit; uniform float dirt; uniform vec3 cloth1;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          #if defined( USE_MAP )
            vec2 on = vMapUv;
          #elif defined( USE_NORMALMAP )
            vec2 on = vNormalMapUv;
          #else
            vec2 on = vec2(0.5);
          #endif
          vec4 thread = texture2D(knit, on * cloth1.xy);
          diffuseColor.rgb *= 1.0 + (thread.g - 0.5) * 0.15;
          // More of it lower down, and on the side they fell on.
          float much = dirt * clamp(0.95 - 0.5 * on.y + 0.2 * sin(on.x * 6.2832 + cloth1.z), 0.0, 1.0);
          float mud = smoothstep(1.0 - much, 1.25 - much, thread.r);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.07, 0.036), 0.7 * mud);
        }`);
  };
  return material;
}

// Hair, shared by every head and tinted by its colour: roots at the bottom, tips at the top.
let strands = null, ropes = null;
/** Fine hairs side by side, in bunches a bit lighter or darker. Towards the tips each ends where it likes, with gaps in between. */
function strandTexture() {
  if (strands) return strands;
  const W = 2048, H = 512, [c, g] = canvas(W, H);
  const grey = (v, a = 1) => `rgba(${v},${v * 0.985 | 0},${v * 0.96 | 0},${a})`;
  g.fillStyle = '#4b4946'; g.fillRect(0, H * 0.7, W, H);
  const hair = (x, wide, tone, end, sway) => {
    const r = g.createLinearGradient(0, H, 0, end);
    r.addColorStop(0, grey(tone * 0.42 | 0)); r.addColorStop(0.45, grey(tone * 0.8 | 0)); r.addColorStop(1, grey(Math.min(255, tone * 1.12) | 0));
    g.fillStyle = r; g.beginPath(); g.moveTo(x - wide, H); g.quadraticCurveTo(x - wide + sway, H * 0.6, x + sway * 1.6, end); g.quadraticCurveTo(x + wide + sway, H * 0.6, x + wide, H); g.fill();
  };
  for (const [n, wide, dark] of [[1100, 2.6, 0.74], [1700, 1.8, 1], [500, 1.1, 1.2]]) {
    for (let i = 0; i < n; i++) {
      const x = ((i + Math.random()) / n) * W, bunch = 0.82 + 0.18 * Math.sin(x * 0.11 + 2 * Math.sin(x * 0.031));
      hair(x, wide * (0.7 + Math.random() * 0.6), (130 + Math.random() * 70) * dark * bunch, H * 0.72 * Math.random() ** 0.8, (Math.random() - 0.5) * 22);
    }
  }
  strands = colorTexture(c); strands.wrapS = THREE.RepeatWrapping; strands.userData.shared = true;
  return strands;
}
/** Matted hair for dreads: short fibres wound round and round, tight in some places, with a little frizz. */
function ropeTexture() {
  if (ropes) return ropes;
  const W = 1024, H = 512, [c, g] = canvas(W, H);
  g.fillStyle = '#8f8a84'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) { // lumps
    const x = Math.random() * W, y = Math.random() * H, r = 14 + Math.random() * 26, q = g.createRadialGradient(x, y, 0, x, y, r), v = Math.random() < 0.5 ? '0,0,0' : '215,205,190';
    q.addColorStop(0, `rgba(${v},0.3)`); q.addColorStop(1, `rgba(${v},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  g.lineCap = 'round';
  for (let i = 0; i < 15000; i++) {
    const x = Math.random() * W, y = Math.random() * H, a = -0.5 + (Math.random() - 0.5) * 1.5, l = 5 + Math.random() * 15, dx = Math.cos(a) * l, dy = Math.sin(a) * l, v = Math.random() < 0.45 ? 30 + Math.random() * 50 : 165 + Math.random() * 90;
    g.strokeStyle = `rgba(${v | 0},${v * 0.97 | 0},${v * 0.92 | 0},0.42)`; g.lineWidth = 0.6 + Math.random() * 1.1;
    g.beginPath(); g.moveTo(x - dx, y - dy); g.quadraticCurveTo(x + (Math.random() - 0.5) * 9, y + (Math.random() - 0.5) * 9, x + dx, y + dy); g.stroke();
  }
  ropes = colorTexture(c); ropes.wrapS = ropes.wrapT = THREE.RepeatWrapping; ropes.userData.shared = true;
  return ropes;
}
/** Tone-on-tone cloth patterns, a different one for each club: subtle lines in a shade of the shirt. */
function weave(g, W, H, kind) {
  g.save();
  g.lineWidth = 7; g.strokeStyle = 'rgba(0,0,0,0.075)'; g.beginPath();
  if (kind === 0) for (let y = -40; y < H + 40; y += 34) for (let x = 0; x < W; x += 64) { g.moveTo(x, y); g.lineTo(x + 32, y + 20); g.lineTo(x + 64, y); } // chevrons
  else if (kind === 1) for (let x = 0; x < W; x += 32) { g.moveTo(x + 16, 0); g.lineTo(x + 16, H); } // pinstripes
  else if (kind === 2) for (let x = -H; x < W; x += 48) { g.moveTo(x, H); g.lineTo(x + H, 0); } // diagonals
  else if (kind === 3) for (let y = 0; y < H; y += 44) for (let x = 0; x < W; x += 64) { const o = (y / 44) % 2 ? 32 : 0; g.moveTo(x + o + 32, y + 4); g.lineTo(x + o + 52, y + 22); g.lineTo(x + o + 32, y + 40); g.lineTo(x + o + 12, y + 22); g.closePath(); } // diamonds
  else for (let y = 0; y < H + 20; y += 26) { g.moveTo(0, y); for (let x = 0; x < W; x += 128) g.bezierCurveTo(x + 32, y - 22, x + 96, y + 22, x + 128, y); } // waves
  g.stroke();
  const fade = g.createLinearGradient(0, 0, 0, H);
  fade.addColorStop(0, 'rgba(255,255,255,0.05)'); fade.addColorStop(1, 'rgba(0,0,0,0.12)');
  g.fillStyle = fade; g.fillRect(0, 0, W, H);
  g.restore();
}

/** Stripes, pinstripes, hoops, a band, a sash (it can have a second colour) or two halves, round a shirt S wide and high. u = 0.25 is the chest, 0.75 the back, 0 / 0.5 the sides. */
const DRAWN = ['stripes', 'pins', 'hoops', 'band', 'sash', 'half'];
function drawPattern(g, { pattern, trim2 }, S) {
  if (pattern === 'stripes') for (let i = 0; i < 12; i += 2) g.fillRect((i + 0.5) * S / 12, 0, S / 12, S);
  else if (pattern === 'hoops') for (let i = 1; i < 6; i += 2) g.fillRect(0, S * (0.12 + i * 0.15), S, S * 0.085);
  else if (pattern === 'pins') for (let i = 0; i < 24; i++) g.fillRect((i + 0.5) * S / 24, 0, S / 150, S);
  else if (pattern === 'band') g.fillRect(0, S * 0.28, S, S * 0.2);
  else if (pattern === 'sash') {
    const strip = (x, from, to) => { g.beginPath(); g.moveTo(x + S * (0.08 + 0.115 * from), S * 0.12); g.lineTo(x + S * (0.08 + 0.115 * to), S * 0.12); g.lineTo(x + S * (0.32 + 0.14 * to), S); g.lineTo(x + S * (0.32 + 0.14 * from), S); g.fill(); };
    for (const x of [0, S / 2]) strip(x, 0, 1);
    if (trim2) { g.fillStyle = trim2; for (const x of [0, S / 2]) strip(x, 0.5, 1); }
  } else if (pattern === 'half') g.fillRect(S * 0.25, 0, S * 0.5, S);
}
const drawn = new Map();
/** For the simple models: everything in its own colour, but with the club's pattern on the shirt. One small picture for the whole team: the shirt, and beside it white for the rest. */
function patterned(club) {
  const key = [club.pattern, club.shirt, club.trim, club.trim2].join();
  if (drawn.has(key)) return drawn.get(key);
  const [c, g] = canvas(256, 128);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 128);
  g.beginPath(); g.rect(0, 0, 208, 128); g.clip();
  for (const x of [0, 192]) { // and a bit more of it, so that the white does not show at the seam
    g.save(); g.translate(x, 0); g.scale(192 / 128, 1);
    g.fillStyle = club.shirt; g.fillRect(0, 0, 128, 128);
    g.fillStyle = club.trim; drawPattern(g, club, 128);
    g.restore();
  }
  const m = lowShade(new THREE.MeshLambertMaterial({ map: colorTexture(c), vertexColors: true }));
  m.userData.shared = m.map.userData.shared = true;
  drawn.set(key, m);
  return m;
}
function shirtTexture(club, base, number, name, isGK) {
  const S = 512;
  const [c, g] = canvas(S * 2, S); // twice as wide, so the print is not stretched
  const trim = isGK ? '#191919' : club.trim;
  g.save(); g.scale(2, 1);
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  if (!isGK) {
    g.fillStyle = trim;
    g.globalAlpha = 0.95;
    drawPattern(g, club, S);
    g.globalAlpha = 1;
  }
  g.save(); g.scale(0.5, 1); weave(g, S * 2, S, club.id % 5); g.restore();
  // Panels down the sides, edged in the second colour.
  for (const x of [0, S / 2, S]) {
    for (const [w, color] of [[3, trim], [0, isGK ? 'rgba(0,0,0,0.35)' : club.id % 2 ? trim : base], [0, 'rgba(0,0,0,0.12)']]) {
      g.fillStyle = color;
      g.beginPath(); g.moveTo(x - 6 - w, S * 0.2); g.lineTo(x + 6 + w, S * 0.2); g.quadraticCurveTo(x + 8 + w, S * 0.6, x + 24 + w, S); g.lineTo(x - 24 - w, S); g.quadraticCurveTo(x - 8 - w, S * 0.6, x - 6 - w, S * 0.2); g.fill();
    }
  }
  for (let y = 0; y < S; y += 4) { g.fillStyle = 'rgba(255,255,255,0.03)'; g.fillRect(0, y, S, 1); } // knit
  g.fillStyle = trim;
  g.fillRect(0, S - 8, S, 8); // hem
  // Seams: a dark line and stitches beside it, along the panels, over the shoulders and above the hem.
  for (const [ink, off, dash] of [['rgba(0,0,0,0.16)', 0, []], ['rgba(255,255,255,0.13)', 1.6, [2.5, 2]]]) {
    g.strokeStyle = ink; g.lineWidth = 1; g.setLineDash(dash);
    g.beginPath();
    for (const y of [38, S - 13]) { g.moveTo(0, y + off); g.lineTo(S, y + off); }
    for (const x of [0, S / 2, S]) for (const a of [-1, 1]) { const e = a * (off + 3); g.moveTo(x + a * 6 + e, S * 0.2); g.quadraticCurveTo(x + a * 8 + e, S * 0.6, x + a * 24 + e, S); }
    g.stroke();
  }
  g.setLineDash([]);
  g.restore();
  // Print on a plain patch when the pattern would swallow it.
  const busy = !isGK && club.pattern && !['plain', 'sleeves', 'pins'].includes(club.pattern);
  const ink = busy ? '#FAF9F5' : trim;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const print = (text, font, x, y, w) => {
    g.font = font;
    if (busy) { g.lineWidth = w; g.strokeStyle = '#191919'; g.strokeText(text, x, y); }
    g.fillStyle = ink; g.fillText(text, x, y);
  };
  print('FG 19', 'italic 900 62px Arial, sans-serif', 256, 236, 9);
  print(String(number), 'bold 42px Arial, sans-serif', 184, 158, 7);
  const surname = name.split(' ').pop().toUpperCase();
  print(surname, `bold ${surname.length > 8 ? 34 : 42}px Arial, sans-serif`, 768, 122, 7);
  print(String(number), 'bold 176px Arial, sans-serif', 768, 238, 14);
  drawCrest(g, club.id, 334, 156, 74, 74); // over the heart
  drawCrest(g, club.id, 768, 66, 30, 30); // small, below the collar
  return colorTexture(c);
}

/** Your own logo in place of the badge drawn on a kit file. */
function rebadge(g, art, part, club, w, h) {
  const { cloth, x, y, at } = art.bare[part];
  if (!club.logo) return;
  g.drawImage(cloth, x, y);
  drawCrest(g, club.id, at[0], at[1], w, h);
}
function fileShorts(art, club) {
  const [c, g] = canvas(512, 256);
  g.drawImage(art.parts.shorts, 0, 0);
  rebadge(g, art, 'shorts', club, 32, 66);
  return colorTexture(c);
}
/** A shirt from a kit file, with the name and number on the back. */
function fileShirt(art, club, number, name) {
  const [c, g] = canvas(1024, 512), surname = name.split(' ').pop().toUpperCase();
  g.drawImage(art.parts.shirt, 0, 0);
  rebadge(g, art, 'shirt', club, 76, 66);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.fillStyle = art.ink; g.strokeStyle = art.ink === '#ffffff' ? '#17181b' : '#ffffff';
  for (const [text, size, y, w] of [[surname, surname.length > 8 ? 34 : 42, 122, 7], [String(number), 176, 238, 12]]) { g.font = `bold ${size}px Arial, sans-serif`; g.lineWidth = w; g.strokeText(text, 768, y); g.fillText(text, 768, y); }
  return colorTexture(c);
}

/** Boots seen from the side: a flash along each flank, laces on top. v runs from the heel to the toe. */
function bootTexture(color, flash) {
  const [c, g] = canvas(256, 128);
  g.fillStyle = color; g.fillRect(0, 0, 256, 128);
  g.fillStyle = flash;
  for (const x of [0, 128, 256]) { g.beginPath(); g.moveTo(x - 20, 92); g.lineTo(x + 20, 80); g.lineTo(x + 9, 38); g.lineTo(x - 9, 44); g.fill(); }
  g.fillRect(0, 112, 256, 16); // heel
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(168, 40, 48, 48); // tongue
  g.strokeStyle = flash; g.lineWidth = 4;
  for (let y = 46; y < 88; y += 9) { g.beginPath(); g.moveTo(172, y); g.lineTo(212, y); g.stroke(); }
  // A toe cap with stitches, creases where the foot bends, and shade above the sole.
  g.lineWidth = 1; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.moveTo(0, 26); g.lineTo(256, 26); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.3)'; g.setLineDash([3, 2]); g.beginPath(); g.moveTo(0, 28.5); g.lineTo(256, 28.5); g.stroke(); g.setLineDash([]);
  g.strokeStyle = 'rgba(0,0,0,0.16)'; for (const y of [33, 36.5, 40]) { g.beginPath(); g.moveTo(140, y); g.quadraticCurveTo(192, y + 3, 244, y); g.stroke(); }
  return colorTexture(c);
}

/** Both legs side by side, the left one first: the crest on one thigh, the number on the other. */
function shortsTexture(club, base, trim, number) {
  const W = 512, H = 256, [c, g] = canvas(W, H);
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  weave(g, W, H, club.id % 5);
  g.fillStyle = trim;
  g.fillRect(0, H - 12, W, 12);
  g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(0, H - 17, W, 2); g.fillRect(0, 9, W, 2); // seams above the hem and under the waist
  for (const x of [0, 256]) g.fillRect(x, 0, 2, H); // and inside the legs
  g.fillStyle = trim;
  // A stripe down the outside of each leg.
  for (const x of [128, 256, 512]) { g.beginPath(); g.moveTo(x - 7, 0); g.lineTo(x + 7, 0); g.lineTo(x + 14, H); g.lineTo(x - 14, H); g.fill(); }
  drawCrest(g, club.id, 64, 176, 32, 66);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 62px Arial, sans-serif';
  g.save(); g.translate(320, 178); g.scale(0.55, 1); g.fillText(String(number), 0, 0); g.restore();
  return colorTexture(c);
}

/** What the sleeves are made of: the shirt's colour, or the second one if the club has them so. */
const arms = (club, isGK, shirt) => (!isGK && club.pattern === 'sleeves' ? club.trim : shirt);
/** Both sleeves side by side: the cloth of the shirt, and the league's badge on the outside. */
function sleeveTexture(club, base, trim, isGK) {
  const W = 512, H = 128, [c, g] = canvas(W, H);
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  if (!isGK) {
    g.fillStyle = trim;
    if (club.pattern === 'hoops') g.fillRect(0, 46, W, 30);
    else if (club.pattern === 'half') g.fillRect(0, 0, W / 2, H); // each half carries on down its arm
  }
  weave(g, W, H, club.id % 5);
  for (const x of [128, 256, 512]) {
    g.save(); g.translate(x, 78); g.scale(0.62, 1);
    g.fillStyle = '#17181b'; g.beginPath(); g.roundRect(-20, -18, 40, 36, 8); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#ffffff'; g.font = 'italic 900 22px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('FG', -1, 1);
    g.restore();
  }
  return colorTexture(c);
}

/** Socks: plain, or with one, two or three rings. */
function sockTexture(base, trim, rings) {
  const W = 64, [c, g] = canvas(W, 128);
  g.fillStyle = base; g.fillRect(0, 0, W, 128);
  g.fillStyle = trim;
  for (let i = 0; i < rings; i++) g.fillRect(0, 26 + i * 11, W, 6);
  g.fillStyle = 'rgba(0,0,0,0.1)'; for (let x = 0; x < W; x += 4) g.fillRect(x, 0, 1.6, 128); // ribs
  g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, 20, W, 2); // where the top is turned over
  return colorTexture(c);
}

const faces = new Map(); // the last ones painted: they take the longest of all, and the same people come back in the match and on their cards
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, k) => { const q = rgb(b); return `#${rgb(a).map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0')).join('')}`; };
/** The face, painted onto the head in millimetres. Its shape is in the model, so there is hardly any shading here. */
function faceTexture(skin, hair, eye, style, seed) {
  const W = 1024, H = 512, who = [skin, hair, eye, HAIR_STYLES.indexOf(style), seed].join(), known = faces.get(who);
  if (known) { faces.delete(who); faces.set(who, known); return colorTexture(known); }
  const [c, g] = canvas(W, H);
  faces.set(who, c); if (faces.size > 24) faces.delete(faces.keys().next().value); // whoever was last seen the longest ago
  const Y = (y) => ((HEAD_TOP - y / 1000) / (HEAD_TOP - HEAD_BOTTOM)) * H, tall = Y(0) - Y(1);
  const across = (z, y) => paintAcross(faceAngle(z / 1000, y / 1000)) * W;
  const shade = mix(skin, '#4a1408', 0.5), pale = mix(skin, '#ffe9d2', 0.35);
  g.fillStyle = skin; g.fillRect(0, 0, W, H);
  /** Draw in mm around a point z to the side of the nose at height y: x outwards, y up. */
  const at = (z, y, side, draw) => {
    g.save(); g.translate(across(z * side, y), Y(y)); g.scale(((across(z + 8, y) - across(z - 8, y)) / 16) * side, -tall);
    draw(); g.restore();
  };
  const soft = (z, y, rx, ry, color, a) => {
    for (const side of z ? [-1, 1] : [1]) {
      at(z, y, side, () => {
        g.scale(rx, ry); g.globalAlpha = a;
        const r = g.createRadialGradient(0, 0, 0, 0, 0, 1);
        r.addColorStop(0, color); r.addColorStop(0.5, `${color}80`); r.addColorStop(1, `${color}00`);
        g.fillStyle = r; g.fillRect(-1, -1, 2, 2);
      });
    }
  };
  soft(47, -14, 20, 13, '#d2503a', 0.12); // cheeks
  soft(0, -88, 18, 12, pale, 0.2); // light on the chin
  soft(0, -20, 12, 12, '#d2503a', 0.12); // nose
  soft(0, 52, 44, 20, pale, 0.3); // forehead
  soft(22, 14, 9, 8, shade, 0.28); // beside the bridge of the nose
  soft(33, 17, 20, 7, shade, 0.22); // under the brow
  soft(0, -38, 15, 6, shade, 0.2); // under the nose
  soft(0, -69, 20, 6, shade, 0.26); // under the lip
  for (const side of [-1, 1]) at(6.4, -30.5, side, () => { g.globalAlpha = 0.6; g.fillStyle = mix(skin, '#200805', 0.75); g.beginPath(); g.ellipse(0, 0, 3.4, 1.7, -0.25, 0, 7); g.fill(); });

  // Hair: solid where locks grow over it, shaved shorter and shorter down to the hairline, and little strokes at the edge.
  const root = mix(hair, '#000000', 0.45);
  g.lineWidth = 1.2;
  for (let x = 0; x < W && !style.bald; x += 2) {
    const a = Math.PI / 2 + paintAngle(x / W), low = hairline(style, a) * 1000, high = Math.max(low, hairline({ ...style, ...style.cut }, a) * 1000 + 6), y = Y(low), top = Y(high);
    g.globalAlpha = 1; g.fillStyle = g.strokeStyle = root; g.fillRect(x, 0, 2, high - low > 8 ? top : y);
    if (high - low > 8) {
      const fade = g.createLinearGradient(0, top, 0, y);
      for (const [t, k] of [[0, 'ff'], [0.35, 'b8'], [0.7, '58'], [1, '00']]) fade.addColorStop(t, root + k);
      g.globalAlpha = 1; g.fillStyle = fade; g.fillRect(x, top, 2, y - top);
      for (let n = 0; n < 34; n++) { const t = Math.random(), dark = Math.random() < 0.8; g.globalAlpha = (dark ? 0.75 : 0.2) * (1 - t); g.fillStyle = dark ? root : skin; g.fillRect(x + Math.random() * 2, top + t * (y - top), 0.8, dark ? 1.9 : 0.9); }
    } else {
      g.globalAlpha = 0.5;
      for (let n = 0; n < 3; n++) { g.beginPath(); g.moveTo(x, y - 3); g.lineTo(x + Math.random() * 5 - 2.5, y + Math.random() * 5 * tall); g.stroke(); }
    }
  }
  g.globalAlpha = 1;
  const lid = () => { g.moveTo(-14.5, -2.2); g.bezierCurveTo(-9, 5, 4, 8, 15.5, 1.2); };
  const ink = mix(skin, '#140805', 0.88), wide = 1.12 + (seed * 2.9 % 1) * 0.12, tilt = (seed * 4.7 % 1) * 0.1 - 0.02;
  for (const side of [-1, 1]) {
    at(31.5, 8, side, () => {
      g.rotate(tilt); g.scale(wide, wide);
      g.save();
      g.beginPath(); lid(); g.bezierCurveTo(9, -5.4, -5, -6.6, -14.5, -2.2); g.clip();
      g.fillStyle = '#ded5cb'; g.fillRect(-16, -9, 33, 18);
      g.fillStyle = mix(eye, '#0c0705', 0.6); g.beginPath(); g.arc(0.2, 0.4, 6.6, 0, 7); g.fill();
      g.fillStyle = eye; g.beginPath(); g.arc(0.2, 0.2, 5.4, 0, 7); g.fill();
      g.fillStyle = '#0b0706'; g.beginPath(); g.arc(0.2, 0.4, 2.9, 0, 7); g.fill();
      g.lineWidth = 5; g.strokeStyle = 'rgba(30,12,8,0.4)'; g.beginPath(); lid(); g.stroke(); // the lid's shadow
      g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(0.2 + side * 2, 2.4, 1.25, 0, 7); g.fill();
      g.restore();
      g.lineCap = 'round';
      g.strokeStyle = ink; g.lineWidth = 1.7; g.beginPath(); lid(); g.stroke();
      g.strokeStyle = shade; g.globalAlpha = 0.7; g.lineWidth = 0.9;
      g.beginPath(); g.moveTo(-14.5, -2.2); g.bezierCurveTo(-5, -6.6, 9, -5.4, 15.5, 1.2); g.stroke();
      g.beginPath(); g.moveTo(-11, 4.2); g.bezierCurveTo(-6, 9.4, 5, 11, 15, 5); g.stroke(); // fold
    });
    const thick = 1.15 + (seed * 3.7 % 1) * 0.5;
    at(31, 24.5, side, () => {
      g.fillStyle = mix(hair, '#1b120c', 0.35); g.globalAlpha = 0.88;
      g.beginPath(); g.moveTo(-16, -1.7 * thick); g.quadraticCurveTo(-17.5, 0.5, -15, 2.2 * thick); g.quadraticCurveTo(5, 6.2 * thick, 20, -0.8); g.quadraticCurveTo(5, 0.6, -16, -1.7 * thick); g.fill();
      g.strokeStyle = mix(hair, '#0c0705', 0.55); g.lineWidth = 0.5; g.lineCap = 'round';
      for (let n = 0; n < 46; n++) { const t = Math.random(), x = -16 + t * 34, y = (t < 0.6 ? t * 2.2 : (1 - t) * 3.3) * thick; g.globalAlpha = 0.55; g.beginPath(); g.moveTo(x, y - 1.6 * thick); g.lineTo(x + 2.2 + t * 2.4, y + (1.9 - t * 2.2) * thick); g.stroke(); } // single hairs
    });
  }
  const lips = mix(skin, '#a0403e', 0.34), full = 0.85 + (seed * 5.9 % 1) * 0.35;
  at(0, -52, 1, () => {
    g.scale(1.12, 1.12);
    g.fillStyle = mix(lips, '#4a1410', 0.12); g.globalAlpha = 0.9;
    g.beginPath(); g.moveTo(-24, 1); g.bezierCurveTo(-14, 3.4 * full, -7, 6.6 * full, -3, 6 * full); g.quadraticCurveTo(0, 4.8 * full, 3, 6 * full); g.bezierCurveTo(7, 6.6 * full, 14, 3.4 * full, 24, 1); g.quadraticCurveTo(0, -1.8, -24, 1); g.fill();
    g.fillStyle = lips;
    g.beginPath(); g.moveTo(-23, 0.8); g.quadraticCurveTo(0, -1.8, 23, 0.8); g.bezierCurveTo(14, -6.4 * full, 8, -9 * full, 0, -9 * full); g.bezierCurveTo(-8, -9 * full, -14, -6.4 * full, -23, 0.8); g.fill();
    g.strokeStyle = mix(skin, '#2a0c08', 0.78); g.globalAlpha = 0.85; g.lineWidth = 1.1; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-25, 1.6); g.quadraticCurveTo(-10, -1, 0, -0.2); g.quadraticCurveTo(10, -1, 25, 1.6); g.stroke();
  });
  soft(0, -57.5, 11, 2.6, pale, 0.3); // light on the lower lip
  return colorTexture(c);
}

/** Number and position over a player's head, outlined in their team's colour, and a red cross on white if they are hurt. */
const LABEL = { w: 192, h: 56 };
function labelTexture(text, colour, highlight, hurt) {
  const c = document.createElement('canvas');
  c.width = LABEL.w; c.height = LABEL.h;
  const g = c.getContext('2d');
  g.font = 'bold 38px Arial, sans-serif'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const wide = g.measureText(text).width, x = (LABEL.w - wide - (hurt ? 46 : 0)) / 2;
  const [r, gr, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16)), pale = r * 0.3 + gr * 0.59 + b * 0.11 > 165;
  g.lineWidth = 11; g.strokeStyle = colour; g.strokeText(text, x, 30);
  g.fillStyle = pale ? (highlight ? '#B8431C' : '#191919') : highlight ? '#FFD2A8' : '#fff'; g.fillText(text, x, 30);
  if (hurt) {
    g.translate(x + wide + 12, 11);
    g.fillStyle = '#fff'; g.fillRect(0, 0, 34, 34);
    g.fillStyle = '#d3222a'; g.fillRect(12.5, 4, 9, 26); g.fillRect(4, 12.5, 26, 9);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------ view
/** Materials for every part of a detailed player. */
function kit({ player, club, art, isGK, seed, eyes, bootColor, shirtColor, shortsColor, socksColor, skinColor, hairColor, style }) {
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const mat = (color, rough = 0.75, extra = {}) => std({ color, roughness: rough, ...extra });
  const cloth = { roughness: 0.96, normalMap: foldsTexture() }, dirt = dirtOf(player), sew = (m, across, down) => sewn(m, dirt, across, down, seed);
  const skin = softSkin(mat(skinColor, 0.82));
  const face = softSkin(std({ map: faceTexture(skinColor, hairColor, eyes, style, seed), roughness: 0.84 }));
  // Every surface its own: matt hair, soft skin, dull cloth, knitted socks, polished boots, rubber gloves. Only the boots may shine.
  const hair = style.dreads ? mat(mix(hairColor, '#ffffff', 0.03), 0.95, { map: ropeTexture(), vertexColors: false })
    : mat(mix(hairColor, '#ffffff', 0.1), 0.88, { map: strandTexture(), alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: false });
  const flat = club.plain ? (color) => sew(std({ color, side: THREE.DoubleSide, ...cloth }), 4, 3) : null; // one colour and nothing on it: the referee
  const shirt = flat ? flat(shirtColor) : sew(std({ map: art ? fileShirt(art, club, player.number, player.name) : shirtTexture(club, shirtColor, player.number, player.name, isGK), side: THREE.DoubleSide, ...cloth }), 4, 3);
  const plainShirt = sew(mat(shirtColor, 0.96, { normalMap: foldsTexture() }), 2, 2);
  const sleeve = flat ? shirt : sew(std({ map: art ? colorTexture(art.parts.sleeves) : sleeveTexture(club, arms(club, isGK, shirtColor), club.trim, isGK), side: THREE.DoubleSide, ...cloth }), 4, 1);
  const edge = (color) => mat(color, 0.8, { side: THREE.DoubleSide }), trim = edge(art ? art.collar : isGK ? '#191919' : club.trim), cuff = flat ? shirt : art ? edge(art.cuff) : trim;
  const shorts = flat ? flat(shortsColor) : sew(std({ map: art ? fileShorts(art, club) : shortsTexture(club, shortsColor, isGK ? '#191919' : shortsColor === club.trim ? club.shirt : club.trim, player.number), side: THREE.DoubleSide, ...cloth }), 4, 2);
  const plainShorts = flat ? shorts : sew(mat(shortsColor, 0.96, cloth), 4, 2);
  const second = art ? socksColor : isGK ? '#191919' : socksColor === club.trim ? club.shirt : club.trim;
  const socks = flat ? flat(socksColor) : sew(std({ map: art ? colorTexture(art.parts.socks) : sockTexture(socksColor, second, club.id % 4), roughness: 1 }), 3, 2), sockTrim = flat ? socks : mat(second, 1);
  const boots = std({ map: bootTexture(bootColor, isDark(bootColor) ? '#f4f4f4' : '#141414'), roughness: 0.38 });
  const dark = mat('#1b1b1b', 0.5);
  const glove = mat('#e9ff3b', 0.72);
  const band = mat('#f7d21e', 0.8, { visible: !!player.captain, side: THREE.DoubleSide }); // the captain

  return {
    shirt, sleeve, cuff, trim, arm: isGK ? plainShirt : skin, hand: isGK ? glove : skin, skin, face, hair, band, strap: isGK ? dark : mat('#fff', 1, { visible: false }),
    shorts, pelvis: plainShorts, socks, sockTop: sockTrim, boots, sole: dark,
  };
}

const bodies = new WeakMap(), UPWARDS = Object.keys(BONES).indexOf('neck');
/** The same upper body without head and neck. */
function headless(geo) {
  let out = bodies.get(geo);
  if (out) return out;
  const { skinIndex: b, skinWeight: w } = geo.attributes, idx = [];
  const up = (v) => { let n = 0; for (let k = 0; k < 4; k++) if (b.array[v * 4 + k] >= UPWARDS && b.array[v * 4 + k] <= UPWARDS + 1) n += w.array[v * 4 + k]; return n > 0.5; };
  out = new THREE.BufferGeometry();
  for (const name in geo.attributes) out.setAttribute(name, geo.attributes[name]);
  const parts = geo.groups.length ? geo.groups : [{ start: 0, count: geo.index.count, materialIndex: 0 }];
  for (const { start, count, materialIndex } of parts) {
    const from = idx.length;
    for (let i = start; i < start + count; i += 3) { const t = [0, 1, 2].map((k) => geo.index.array[i + k]); if (!t.some(up)) idx.push(...t); }
    out.addGroup(from, idx.length - from, materialIndex);
  }
  out.setIndex(idx);
  bodies.set(geo, out);
  return out;
}
const joints = new WeakMap(); // shape: { which parts are one: the same shape in fewer pieces }
/** The same shape, with neighbouring parts of the same material drawn as one: arm, hand and neck are all skin. */
function joined(geo, mats) {
  const groups = [];
  for (const g of geo.groups) {
    const last = groups[groups.length - 1];
    if (last && mats[last.materialIndex] === mats[g.materialIndex] && last.start + last.count === g.start) last.count += g.count; else groups.push({ ...g });
  }
  if (groups.length === geo.groups.length) return geo;
  if (!joints.has(geo)) joints.set(geo, {});
  const known = joints.get(geo), key = groups.map((g) => g.materialIndex).join();
  if (known[key]) return known[key];
  const out = known[key] = new THREE.BufferGeometry();
  for (const name in geo.attributes) out.setAttribute(name, geo.attributes[name]);
  out.setIndex(geo.index); out.groups = groups;
  return out;
}

const toChest = new THREE.Matrix4(), aim = new THREE.Vector3(), turn = new THREE.Quaternion(), DOWN = new THREE.Vector3(0, -1, 0);

export const UNSEEN = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); // seen by the sun only
const BANDS = { blocks: new THREE.BoxGeometry(0.165, 0.045, 0.155), round: new THREE.CylinderGeometry(0.09, 0.09, 0.045, 10) }, BAND_MAT = lowShade(new THREE.MeshLambertMaterial({ color: '#f7d21e' })); // the captain's, on the simple models
UNSEEN.userData.shared = blockMaterial.userData.shared = BAND_MAT.userData.shared = true; // everybody's: stays when somebody goes
export class PlayerView {
  /** blocks: 'blocks' for the boxy ultra low model, 'round' for the round low one. */
  constructor(player, club, scene, blocks = false) {
    this.p = player;
    const isGK = this.isGK = player.role === ROLE.GK;
    const person = lookOf(club, player.squad), { seed } = person;
    const shirtColor = isGK ? club.gk : club.shirt;
    const art = (isGK ? club.gkArt : club.art) || null, plain = isGK && art ? art.colours : club; // art: a kit from a file
    const shortsColor = isGK && !art ? club.gk : plain.shorts; // keepers are one colour from head to toe
    const socksColor = isGK && !art ? club.gk : plain.socks;
    const skinColor = SKINS[person.skin], hairColor = person.hairColour, style = HAIR_STYLES[person.hair];
    this.skinColor = skinColor;
    const look = { player, club, art, isGK, seed, eyes: person.eyes, bootColor: person.boots, shirtColor, shortsColor, socksColor, skinColor, hairColor, style };

    // Skeleton, posed by the animator. `body` leans, falls and dives as a whole.
    const root = new THREE.Group();
    const body = new THREE.Bone();
    root.add(body);
    const bones = {};
    for (const [name, [parent, x, y, z]] of Object.entries(BONES)) {
      const b = bones[name] = new THREE.Bone();
      b.position.set(x, y, z);
      (parent ? bones[parent] : body).add(b);
    }
    this.root = root; this.body = body; this.bones = bones;
    root.updateMatrixWorld(true);
    const skeleton = this.skeleton = new THREE.Skeleton(Object.values(bones));
    this.own = []; // shapes made for this one alone
    const skinnedMesh = (geo, material, unseen = false) => {
      const m = new THREE.SkinnedMesh(geo, material);
      m.castShadow = unseen; m.receiveShadow = !blocks && !unseen;
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.5); // roomy enough for dives
      root.add(m);
      m.bind(skeleton, new THREE.Matrix4());
      return m;
    };
    if (blocks) {
      const trim = art ? art.collar : isGK ? '#191919' : club.trim, prints = art ? ['shirt', 'sleeve', 'shorts', 'socks'] : [], pattern = !art && !isGK && DRAWN.includes(club.pattern) ? patterned(club) : null;
      const geo = blockBody({
        shirt: shirtColor, sleeve: pattern && club.pattern === 'half' ? club.trim : arms(club, isGK, shirtColor), sleeve2: arms(club, isGK, shirtColor), trim, skin: skinColor, hair: hairColor, dark: '#191919', arm: isGK ? shirtColor : skinColor,
        hand: isGK ? '#e9ff3b' : skinColor, shorts: shortsColor, socks: socksColor, boots: person.boots,
      }, blocks === 'round', prints, person.hair, !!pattern);
      const print = (map) => lowShade(new THREE.MeshLambertMaterial({ map, vertexColors: true }));
      const cloth = prints.length ? [blockMaterial, print(fileShirt(art, club, player.number, player.name)), print(colorTexture(art.parts.sleeves)), print(fileShorts(art, club)), print(colorTexture(art.parts.socks))] : blockMaterial;
      if (blocks === 'round') this.far = [simpler(geo.upper, 0.045), simpler(geo.lower, 0.045)];
      this.own.push(geo.upper, geo.lower, ...(this.far || []));
      this.lower = skinnedMesh(geo.lower, cloth);
      this.upper = skinnedMesh(geo.upper, pattern || cloth);
      this.hair = new THREE.Group();
      this.armband = new THREE.Mesh(BANDS[blocks] || BANDS.blocks, BAND_MAT);
      this.armband.position.set(0, -0.11, blocks === 'round' ? -0.05 : -0.06);
      bones.arm0.add(this.armband);
    } else {
      const slots = kit(look);
      this.armband = slots.band;
      this.lower = skinnedMesh(lowerBody(), LOWER_SLOTS.map((n) => slots[n]));
      const head = person.face;
      this.upper = skinnedMesh(upperWith(head, !!style.bald), UPPER_SLOTS.map((n) => slots[n]));
      this.far = [farUpper(head, !!style.bald), farLower(), style.far];
      this.hair = style.geo ? new THREE.Mesh(style.geo, slots.hair) : new THREE.Group();
      this.hair.receiveShadow = true;
    }
    // Shadows come from one simple shape: it also has a head when you look out of it.
    skinnedMesh(blocks ? blockCaster(blocks === 'round') : casterGeo(), UNSEEN, true);
    if (!blocks) {
      const fewer = ([upper, lower, hair]) => [joined(upper, this.upper.material), joined(lower, this.lower.material), hair];
      this.far = fewer(this.far); [this.upper.geometry, this.lower.geometry] = fewer([this.upper.geometry, this.lower.geometry]);
    }
    this.full = [this.upper.geometry, this.lower.geometry, this.hair.geometry];
    bones.head.add(this.hair);
    if (isGK) for (const i of [0, 1]) bones[`hand${i}`].scale.set(1.35, 1.25, 1.9);
    // Very small differences in build.
    const size = isGK ? 1.015 : 0.985 + (seed * 3.1 % 1) * 0.03;
    root.scale.set(size * (0.98 + (seed * 1.7 % 1) * 0.03), size, size * (0.98 + (seed * 2.3 % 1) * 0.03));
    // Tall faces, some more than others.
    if (blocks) bones.head.scale.y = 1.12; else bones.head.scale.set(1, 1.04 + (seed * 6.7 % 1) * 0.07, 1.02 + (seed * 7.9 % 1) * 0.07);
    this.animator = new Animator(player);
    this.last = null;

    this.colour = mainColour(club);
    this.says = { pics: [] }; // what is on the label
    this.labelMat = new THREE.SpriteMaterial({ depthTest: false, transparent: true, fog: false });
    this.label = new THREE.Sprite(this.labelMat);
    this.label.position.y = 2.25;
    this.label.renderOrder = 5;
    root.add(this.label);

    scene.add(root);
  }

  /**
   * Out of the scene, and everything made for this one alone is given back. All
   * but the materials, which you get: dispose of them once the next people are
   * drawn, or the shader programs go too and have to be compiled again.
   */
  drop() {
    const mats = new Set();
    this.root.removeFromParent();
    this.root.traverse((o) => { for (const m of [o.material].flat()) if (m && !m.userData.shared) mats.add(m); });
    for (const m of mats) if (m.map && !m.map.userData.shared) m.map.dispose();
    for (const g of this.own) { bodies.get(g)?.dispose(); g.dispose(); }
    for (const t of this.says.pics) t?.dispose();
    this.skeleton.dispose();
    return [...mats];
  }

  /** on: this is whose eyes we look through, so no head in the way; look down and there is the rest of you. `hidden`: nothing above the legs at all. */
  setFirstPerson(on, hidden = false) {
    this.eyes = on; this.hair.visible = !on; this.upper.visible = !(on && hidden);
    this.show(this.small && !on);
  }
  /** You may be them soon: have the body without a head ready, as it takes a moment to make. */
  prepare() { headless(this.full[0]); }
  /** In full, or (`small`) the simple version for far away. */
  show(small) {
    this.small = small;
    const [upper, lower, hair] = small ? this.far : this.full;
    this.upper.geometry = this.eyes ? headless(upper) : upper;
    this.lower.geometry = lower;
    if (hair) this.hair.geometry = hair;
  }

  /** After update: who the pass would go to stands out. Both pictures of a label stay, as this changes all the time while you aim. */
  setHighlight(on) {
    if (!this.label.visible) return;
    const { number } = this.p, hurt = !!this.p.hurt, place = positionName(this.p, ARENA === 'cage'), is = this.says;
    if (is.number !== number || is.place !== place || is.hurt !== hurt) {
      for (const t of is.pics) t?.dispose();
      this.says = { number, place, hurt, pics: [null, null] };
    }
    this.lit = on;
    const pic = this.says.pics[on ? 1 : 0] ||= labelTexture(`${number}/${place}`, this.colour, on, hurt), { map } = this.labelMat;
    if (map === pic) return;
    this.labelMat.map = pic;
    if (!map) this.labelMat.needsUpdate = true; // the first one: it was drawn without a picture until now
  }

  /** charge: 0..1 while this player winds up a kick. */
  update(cam, showLabel, ball, time, charge = 0) {
    const p = this.p;
    const r = this.root;
    r.position.set(p.pos.x, p.pos.y, p.pos.z);
    this.armband.visible = !!p.captain && this.upper.visible; // it may go to someone else
    if (cam && this.far && !this.eyes) { // how big they are on the screen decides
      const small = cam.position.distanceTo(r.position) * Math.tan(cam.fov * Math.PI / 360) > (this.small ? 8.5 : 9.5);
      if (small !== !!this.small) this.show(small);
    }
    r.rotation.y = -p.yaw;
    const dt = this.last === null ? 0 : Math.min(0.1, Math.max(0, time - this.last));
    this.last = time;
    this.animator.eyes = this.eyes;
    const q = this.animator.update(dt, time, ball, charge);
    const B = this.bones;
    this.body.position.set(q.bx - (this.eyes ? 0.07 : 0), q.by, 0); // a little behind your eyes
    this.body.rotation.set(q.brx, q.bry, q.brz);
    this.body.visible = !(this.eyes && this.animator.whole && dt === 0); // a replay filmed from outside too
    B.hips.rotation.set(q.px, q.py, q.pz);
    B.waist.rotation.set(q.sx, q.sy, q.sz);
    B.chest.rotation.set(q.cx, q.cy, q.cz);
    if (this.eyes) { // your eyes stay over your shoulders, however far you lean
      const lean = q.brz + q.pz + q.sz + q.cz;
      if (lean < 0) B.waist.rotation.z -= lean;
    }
    for (const i of [0, 1]) {
      const side = i ? 1 : -1;
      B[`leg${i}`].rotation.set(q[`l${i}a`], q[`l${i}w`], q[`l${i}h`]);
      B[`knee${i}`].rotation.z = q[`l${i}k`];
      B[`foot${i}`].rotation.z = q[`l${i}f`];
      B[`toe${i}`].rotation.z = q[`l${i}t`];
      B[`arm${i}`].rotation.set(-side * q[`a${i}o`], q[`a${i}w`], q[`a${i}s`]);
      B[`elbow${i}`].rotation.z = q[`a${i}e`];
      B[`hand${i}`].rotation.z = 0.12;
    }

    // Head and neck track the ball.
    if (ball && !this.eyes) {
      const dx = ball.x - p.pos.x, dz = ball.z - p.pos.z;
      let rel = Math.atan2(dz, dx) - p.yaw;
      rel -= Math.round(rel / (Math.PI * 2)) * Math.PI * 2;
      const k = 1 - Math.exp(-9 * dt);
      // Not everyone stares at it: some look where they are going and glance back.
      const see = p.watch || p.isHuman || Math.hypot(dx, dz) < 5 || (time * 0.55 + p.index * 0.37) % 1 < 0.3 ? 1 : 0;
      const yaw = Math.max(-1.25, Math.min(1.25, rel)) * see + q.py + q.sy + q.cy;
      // Head up: the eyes do most of the looking down, and the neck makes up for a body that leans.
      const angle = Math.atan2(ball.y - 1.7, Math.hypot(dx, dz));
      const pitch = (angle > 0 ? Math.min(0.5, angle) : Math.max(-0.16, angle * 0.35)) * see - (q.pz + q.sz + q.cz) + 0.03;
      this.lookYaw = (this.lookYaw || 0) + (yaw - (this.lookYaw || 0)) * k;
      this.lookPitch = (this.lookPitch || 0) + (pitch - (this.lookPitch || 0)) * k;
      B.neck.rotation.set(0, -this.lookYaw * 0.4, this.lookPitch * 0.4);
      B.head.rotation.set(0, -this.lookYaw * 0.6, this.lookPitch * 0.6);
    }

    // Keepers reach for the ball with their hands, wherever it comes past.
    const near = this.isGK && !p.holding && ball ? Math.hypot(ball.x - p.pos.x, ball.z - p.pos.z) : 99;
    this.reach = (this.reach || 0) + ((near < 3 && p.stun <= 0 ? 1 : 0) - (this.reach || 0)) * (1 - Math.exp(-14 * dt));
    if (this.reach > 0.02) {
      const { chest } = B;
      chest.updateWorldMatrix(true, false);
      toChest.copy(chest.matrixWorld).invert();
      for (const i of [0, 1]) {
        const arm = B[`arm${i}`];
        aim.copy(ball).applyMatrix4(toChest).sub(arm.position);
        const w = this.reach * Math.min(1, Math.max(0, (p.dive > 0 ? 1.9 : 1.6) - aim.length()));
        if (w <= 0) continue;
        arm.quaternion.slerp(turn.setFromUnitVectors(DOWN, aim.normalize()), w);
        B[`elbow${i}`].rotation.z *= 1 - w * 0.9;
      }
    }

    this.label.visible = showLabel;
    if (showLabel && cam) {
      const d = cam.position.distanceTo(r.position);
      const s = Math.min(2, Math.max(0.35, d * 0.027)), size = s * (this.lit ? 1.35 : 1.1);
      this.label.scale.set(size * LABEL.w / LABEL.h, size, 1);
      this.label.position.y = 2.1 + s * 0.3;
    }
  }
}
