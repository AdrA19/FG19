import * as THREE from 'three';
import { mainColour, secondColour } from '../sim/teams.js';
import { HALF_L, HALF_W, BOARD_X, BOARD_Z } from '../sim/constants.js';
import { CROWD, smoking } from './crowd.js';
import { grain } from './grain.js';

// A club's own ground: stands, roof, crowd, boards and floodlights, from the
// `ground` in teams.js. Built again whenever another club is at home.
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const DEPTH = [0, 16, 24, 33], HEIGHT = [0, 11, 18, 28]; // by number of tiers
const CORNER = 8; // how far a bowl's corners curve in

/** Black or white, whichever reads better on a colour. */
const inkOn = (c) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); return r * 0.3 + g * 0.59 + b * 0.11 > 140 ? '#17181b' : '#ffffff'; };

function texture(c, repeat) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// ---------------------------------------------------------------- fans
const ACROSS = 48, KINDS = 8, TALL = 1.7; // people next to each other in the picture (24 m), rows of them, and how high a row is in metres
/**
 * People in 8 rows, sitting, and below that the same people standing with their
 * arms up; mostly in `color`, on the home side's seats, with nothing around them.
 */
function crowdTexture(color, trim, seat) {
  const N = 1024, c = canvas(N, N), g = c.getContext('2d', { willReadFrequently: true }), any = Math.random;
  const cols = [color, color, color, color, trim, '#dcdcdc', '#2a2a2a', '#3d5a80', '#8d99ae'], legs = ['#20242c', '#2b3440', '#3a3a3a', '#4a4438'];
  const skins = ['#e3b893', '#cc9871', '#a06a49', '#74482f', '#dcae88'], hairs = ['#2a2019', '#4a3323', '#6b4a2e', '#1b1816', '#8a8078', '#a8814e'];
  const box = (x, y, w, h, fill) => { g.fillStyle = fill; g.fillRect(x, y, w, h); }; // in metres, y up from their feet
  const row = N / KINDS / 2;
  for (let k = 0; k < KINDS; k++) for (let i = 0; i < ACROSS; i++) {
    const free = any() < 0.08, shirt = pick(cols), skin = pick(skins), hair = pick(hairs), leg = pick(legs), scarf = any() < 0.17, tall = 0.94 + any() * 0.1, dx = (any() - 0.5) * 0.06, one = any() < 0.3;
    for (const up of [0, 1]) {
      g.setTransform(N / 24, 0, 0, -row / TALL, (i + 0.5) * N / ACROSS, (k + up * KINDS + 1) * row);
      box(-0.23, 0.3, 0.46, 0.5, seat); box(-0.23, 0.3, 0.46, 0.06, 'rgba(0,0,0,0.35)');
      if (free) continue;
      g.translate(dx, 0); g.scale(1, tall);
      const low = up ? 0.12 : 0; // standing up, their heads are higher
      box(-0.17, 0, 0.34, 0.5 + low, leg); box(-0.02, 0, 0.04, 0.4, 'rgba(0,0,0,0.4)');
      g.fillStyle = shirt; g.beginPath(); g.roundRect(-0.21, 0.42 + low, 0.42, 0.56, 0.1); g.fill();
      box(-0.21, 0.42 + low, 0.42, 0.14, 'rgba(0,0,0,0.22)'); box(-0.21, 0.42 + low, 0.05, 0.45, 'rgba(0,0,0,0.18)');
      if (up) {
        for (const a of one ? [1] : [-1, 1]) {
          g.strokeStyle = shirt; g.lineWidth = 0.09; g.beginPath(); g.moveTo(a * 0.17, 1.02); g.lineTo(a * 0.21, 1.32); g.stroke();
          g.strokeStyle = skin; g.lineWidth = 0.07; g.beginPath(); g.moveTo(a * 0.21, 1.3); g.lineTo(a * 0.19, 1.5); g.stroke();
        }
      } else { box(-0.15, 0.44, 0.1, 0.07, skin); box(0.05, 0.44, 0.1, 0.07, skin); }
      box(-0.045, 0.95 + low, 0.09, 0.08, skin);
      g.fillStyle = hair; g.beginPath(); g.ellipse(0, 1.12 + low, 0.105, 0.125, 0, 0, 7); g.fill();
      g.fillStyle = skin; g.beginPath(); g.ellipse(0, 1.085 + low, 0.088, 0.1, 0, 0, 7); g.fill();
      if (scarf) { const y = up && !one ? 1.42 : 0.9 + low; for (let q = 0; q < 6; q++) box(-0.21 + q * 0.07, y, 0.071, 0.1, q % 2 ? color : trim); }
    }
  }
  // Around them their own average colour, unseen, or they would have dark edges and be darker from far away.
  const { data } = g.getImageData(0, 0, N, N), sum = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < data.length; i += 4 * 13) if (data[i + 3] > 200) { for (let q = 0; q < 3; q++) sum[q] += data[i + q]; n++; }
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] < 8) for (let q = 0; q < 3; q++) data[i + q] = sum[q] / n;
  const t = new THREE.DataTexture(new Uint8Array(data.buffer), N, N);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** Shows that picture on rows(), and who jumps now. mood: a { value } of CROWD. */
function living(material, mood) {
  const uniforms = { cheer: mood, crowdTime: CROWD.time };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform float cheer, crowdTime;')
      .replace('#include <map_fragment>', `
        vec2 fanUv = vec2(vMapUv.x, vMapUv.y / 16.0), fanX = dFdx(fanUv), fanY = dFdy(fanUv);
        if (vMapUv.y < -0.5) diffuseColor.rgb *= vec3(0.15, 0.155, 0.165); // the steps
        else {
          vec2 seat = vec2(floor(vMapUv.x * 48.0), floor(vMapUv.y));
          float own = fract(sin(dot(seat, vec2(12.9898, 78.233))) * 43758.5453);
          float up = step(own * 0.99 + 0.01, cheer), hop = up * abs(sin(crowdTime * (6.0 + 2.5 * own) + own * 40.0)) * 0.09;
          float high = fract(vMapUv.y) - hop;
          vec4 fan = textureGrad(map, vec2(vMapUv.x, (seat.y + up * 8.0 + 1.0 - clamp(high, 0.01, 0.99)) / 16.0), fanX, fanY);
          // Where people are only a few pixels high they are one closed row, or they would flicker.
          float tiny = clamp((abs(fanX.y) + abs(fanY.y)) * 128.0 - 0.8, 0.0, 1.0);
          fan.a = max(fan.a, tiny * step(high, 0.62));
          diffuseColor *= fan;
        }`);
  };
  return material;
}

/**
 * Steps with people on them, as one shape. Each tier in `tiers`: { back, y } where it starts, { d, h } how deep and high it is.
 * place(t, back) gives [x, z] for a place from 0 to 1 along it, long(back) how long it is there; bends: how many straight pieces it is made of.
 */
function rows(tiers, place, long, bends = 1) {
  const pos = [], nor = [], uv = [], col = [], idx = [];
  const quad = (t0, t1, [b0, y0], [b1, y1], n, uvs, light) => {
    const o = pos.length / 3, [ax, az] = place(t0, b0), [bx, bz] = place(t1, b0), [cx, cz] = place(t1, b1), [dx, dz] = place(t0, b1);
    pos.push(ax, y0, az, bx, y0, bz, cx, y1, cz, dx, y1, dz);
    // Out of the stand, towards the pitch, and up.
    for (const t of [t0, t1, t1, t0]) { const [x0, z0] = place(t, 0), [x1, z1] = place(t, 1); nor.push((x0 - x1) * n[0], n[1], (z0 - z1) * n[0]); col.push(light, light, light); }
    uv.push(...uvs); idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  const STEP = [0, -1, 0, -1, 0, -1, 0, -1];
  for (const { back, y, d, h } of tiers) {
    const many = Math.round(d / 0.85), deep = d / many, rise = h / many;
    for (let r = 0; r < many; r++) {
      const b = back + r * deep, at = y + r * rise, len = long(b), light = 1 - Math.min(0.42, (b + 5) * 0.013); // darker further back, under the roof
      for (let k = 0; k < bends; k++) {
        quad(k / bends, (k + 1) / bends, [b, at], [b + deep, at], [0, 1], STEP, light);
        quad(k / bends, (k + 1) / bends, [b + deep, at], [b + deep, at + rise], [1, 0], STEP, light);
      }
      // The people, in blocks with stairs between them; every row begins somewhere else in the picture.
      const blocks = Math.max(1, Math.round(len / 12)), parts = Math.ceil(bends / blocks), kind = Math.floor(Math.random() * KINDS), from = Math.floor(Math.random() * ACROSS) / ACROSS, gap = 0.5 / len;
      for (let k = 0; k < blocks; k++) for (let q = 0; q < parts; q++) {
        const t = (e) => k / blocks + gap + (1 / blocks - 2 * gap) * (e / parts), t0 = t(q), t1 = t(q + 1), u0 = from + t0 * len / 24, u1 = from + t1 * len / 24;
        quad(t0, t1, [b + deep * 0.5, at], [b + deep * 0.5, at + TALL], [0.6, 0.8], [u0, kind + 0.004, u1, kind + 0.004, u1, kind + 0.996, u0, kind + 0.996], light);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  g.setIndex(idx);
  return g;
}

/** A few shapes as one, each in its own colour: [shape, colour, x, y, z]. */
function together(parts) {
  const pos = [], nor = [], uv = [], col = [], c = new THREE.Color();
  for (const [geo, color, x, y, z] of parts) {
    const g = (geo.index ? geo.toNonIndexed() : geo).translate(x, y, z);
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array);
    c.set(color); for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  return g;
}

/** Flags on poles, waving. list: [x, y, z, turn, size, colour, second colour]. */
function flags(list) {
  const cloth = new THREE.PlaneGeometry(2.2, 1.4, 8, 3), n = cloth.index.count, geo = together([[cloth, '#ffffff', 1.12, 2.6, 0], [new THREE.BoxGeometry(0.05, 3.3, 0.05), '#ffffff', 0, 1.65, 0]]);
  geo.deleteAttribute('color');
  geo.setAttribute('cloth', new THREE.Float32BufferAttribute(Array.from({ length: geo.attributes.position.count }, (_, i) => (i < n ? 1 : 0)), 1));
  const second = new Float32Array(list.length * 3), c = new THREE.Color(), o = new THREE.Object3D();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), m = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach(([x, y, z, turn, size, one, two], i) => {
    o.position.set(x, y, z); o.rotation.y = turn; o.scale.setScalar(size); o.updateMatrix();
    m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(one)); c.set(two).toArray(second, i * 3);
  });
  geo.setAttribute('second', new THREE.InstancedBufferAttribute(second, 3));
  const uniforms = { crowdTime: CROWD.time, cheer: CROWD.any };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float cloth; attribute vec3 second; uniform float crowdTime, cheer; varying vec3 vSecond; varying vec2 vCloth;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float flagOwn = float(gl_InstanceID) * 1.7, out1 = cloth * position.x;
        transformed.z += sin(position.x * 2.6 - crowdTime * 5.0 + flagOwn) * 0.13 * out1 * (1.0 + 0.5 * cheer);
        transformed.y -= 0.07 * out1;
        transformed.x += sin(crowdTime * 2.2 + flagOwn) * (0.02 + 0.08 * cheer) * position.y;
        vSecond = second; vCloth = vec2(uv.y, cloth);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSecond; varying vec2 vCloth;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vCloth.y < 0.5) diffuseColor.rgb = vec3(0.4); else if (abs(vCloth.x - 0.5) < 0.17) diffuseColor.rgb = vSecond;`);
  };
  m.frustumCulled = false;
  return m;
}

function lettering(text, bg, fg, w = 512, h = 64, framed = false) {
  const c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = fg;
  g.font = `bold ${h * 0.6}px Arial, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h * 0.54, w - 24);
  if (framed) { // panels next to each other in a frame, dirty along the grass
    const dirt = g.createLinearGradient(0, h * 0.7, 0, h);
    dirt.addColorStop(0, 'rgba(20,18,12,0)'); dirt.addColorStop(1, 'rgba(20,18,12,0.35)');
    g.fillStyle = dirt; g.fillRect(0, h * 0.7, w, h * 0.3);
    g.fillStyle = 'rgba(0,0,0,0.3)'; for (let i = 1; i < 5; i++) g.fillRect(i * w / 5 - 1, 0, 2, h);
    g.strokeStyle = '#15171b'; g.lineWidth = h * 0.09; g.strokeRect(0, 0, w, h);
  }
  return texture(c, true);
}

/** Returns { group, extras, setEvening, liven, dispose }. `glow` is the floodlight halo. */
export function buildGround(home, away, glow) {
  const { name, tiers, roof, bowl } = home.ground;
  const group = Object.assign(new THREE.Group(), { name: 'ground' }), crowdMats = [], owned = [];
  const std = (o) => { const m = new THREE.MeshStandardMaterial(o); owned.push(m); return m; };
  const mesh = (geo, mat, x = 0, y = 0, z = 0, to = group) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); to.add(m); return m; };

  const concrete = grain(std({ roughness: 1 }), 2.4, { grit: 0.3, slabs: 0.35 }), roofMat = grain(std({ roughness: 0.8, side: THREE.DoubleSide }), 3, { grit: 0.15, ribs: 0.4 });
  const stripMat = std({ color: '#ffffff', emissive: '#eaf2ff' });
  const colour = mainColour(home);
  const fans = [crowdTexture(colour, secondColour(home), colour), crowdTexture(mainColour(away), secondColour(away), colour)];
  const lit = []; // boards and signs glow a little at night
  const sign = (tex) => { const m = std({ map: tex, emissiveMap: tex, emissive: '#ffffff' }); lit.push(m); return m; };
  const fanMats = fans.map((map, side) => { const m = living(std({ map, roughness: 1, side: THREE.DoubleSide, vertexColors: true, alphaTest: 0.5 }), side ? CROWD.away : CROWD.home); crowdMats.push(m); return m; });
  const crowd = (side, geo, x, y, z, to) => { mesh(geo, fanMats[side], x, y, z, to).userData.quiet = true; }; // no shadow of their own: the walls and roofs have one
  const poles = [], stewards = [], [one, two] = [[colour, secondColour(home)], [mainColour(away), secondColour(away)]];

  // Advertising boards (the ball bounces off these in the sim)
  const ads = [[home.name.toUpperCase(), colour, inkOn(colour)], ['FG 19', '#0b3d91', '#ffffff'], [name.toUpperCase(), '#1c1c1c', '#ffd21f'], ['PLAY FAIR', '#0e6b3a', '#ffffff']]
    .map(([t, bg, fg]) => sign(lettering(t, bg, fg, 2048, 128, true)));
  const backs = [], o = new THREE.Object3D();
  let n = 0;
  const board = (x, z, len, turn) => {
    mesh(new THREE.PlaneGeometry(len, 0.9), ads[n++ % ads.length], x + Math.sin(turn) * 0.1, 0.45, z + Math.cos(turn) * 0.1).rotation.y = turn;
    o.position.set(x, 0.45, z); o.rotation.y = turn; o.scale.set(len, 0.9, 0.15); o.updateMatrix(); backs.push(o.matrix.clone());
  };
  for (let x = -HALF_L; x < HALF_L; x += 15) { board(x + 7.5, -BOARD_Z, 14.8, 0); board(x + 7.5, BOARD_Z, 14.8, Math.PI); }
  for (let z = -HALF_W; z < HALF_W; z += 17) { board(-BOARD_X, z + 8.5, 16.8, Math.PI / 2); board(BOARD_X, z + 8.5, 16.8, -Math.PI / 2); }
  const boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std({ color: '#22252b', roughness: 0.8 }), backs.length);
  backs.forEach((m, i) => boxes.setMatrixAt(i, m)); group.add(boxes);

  // The name along the front of the roofs, once every 30 m or so.
  const nameTex = lettering(home.name.toUpperCase(), colour, inkOn(colour), 1024, 64);
  const band = (len) => { const t = nameTex.clone(); t.repeat.set(Math.max(1, Math.round(len / 30)), 1); t.needsUpdate = true; return sign(t); };

  /** One stand facing the middle of the pitch; `guests` is how much of it is for the away fans. */
  const stand = (len, t, covered, x, z, turn, guests = 0) => {
    const g = new THREE.Group(), depth = DEPTH[t], height = HEIGHT[t], d = depth / t, h = height / t;
    const edge = len * (0.5 - guests), parts = guests ? [[-len / 2, edge - 1, 0], [edge + 1, len / 2, 1]] : [[-len / 2, len / 2, 0]];
    const levels = Array.from({ length: t }, (_, i) => ({ back: d * i, y: h * i + 1.2, d, h }));
    for (const [a, b, side] of parts) crowd(side, rows(levels, (s, back) => [a + (b - a) * s, -back], () => b - a), 0, 0, 0, g);
    for (let i = 0; i < t; i++) mesh(new THREE.BoxGeometry(len, 1.2, 0.3), concrete, 0, h * i + 0.6, -d * i, g);
    /** From a place in this stand to one in the ground. */
    const out = (lx, y, back) => [x + lx * Math.cos(turn) - back * Math.sin(turn), y, z - lx * Math.sin(turn) - back * Math.cos(turn)];
    const many1 = Math.round(d / 0.85), onStep = (lx, back) => out(lx, 1.2 + h * Math.floor(back / d) + (h / many1) * Math.floor(((back % d) / d) * many1), back); // as in rows()
    for (const [a, b, side] of parts) {
      const many = side ? 4 : turn === Math.PI ? 0 : turn === Math.PI / 2 ? 6 : 3; // none in the main stand, where the television camera is
      for (let i = 0; i < many; i++) poles.push([...onStep(a + (b - a) * (i + 0.3 + Math.random() * 0.4) / many, 2 + Math.random() * Math.min(12, depth - 4)), turn, 1, ...(side ? two : one)]);
    }
    if (guests) {
      // The guests have a corner of their own: an empty strip with stewards next to it, and their name in front.
      for (let back = 1; back < depth - 1; back += 2.6) stewards.push([...onStep(edge + (stewards.length % 2 ? 0.3 : -0.3), back), turn]);
      mesh(new THREE.PlaneGeometry(12, 1), sign(lettering(away.name.toUpperCase(), two[0], inkOn(two[0]), 768, 64)), (edge + len / 2) / 2, 0.62, 0.2, g);
    }
    mesh(new THREE.BoxGeometry(len, height + 4, 1), concrete, 0, (height + 4) / 2, -depth - 0.5, g);
    if (covered) {
      const r = mesh(new THREE.PlaneGeometry(len, depth + 6), roofMat, 0, height + 6, -depth / 2 + 1, g);
      r.rotation.x = Math.PI / 2 - 0.12;
      mesh(new THREE.BoxGeometry(len, 1.7, 0.3), band(len), 0, height + 6.6, 4.1, g);
      mesh(new THREE.BoxGeometry(len, 0.3, 0.4), stripMat, 0, height + 5.6, 3.8, g);
      for (let px = -len / 2 + 8; px < len / 2; px += 30) mesh(new THREE.CylinderGeometry(0.25, 0.25, height + 6), concrete, px, (height + 6) / 2, -depth - 0.2, g);
    } else mesh(new THREE.BoxGeometry(len, 1.7, 0.3), band(len), 0, height + 3.4, -depth + 0.2, g); // on the back wall
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    group.add(g);
  };

  const fx = BOARD_X + 5, fz = BOARD_Z + 4;
  const long = bowl ? 2 * (fx - CORNER) : HALF_L * 2 + 20, short = bowl ? 2 * (fz - CORNER) : HALF_W * 2 + 20;
  // The stand the television camera sits in is the main one: big and covered at every ground.
  const main = Math.max(2, tiers), ends = bowl ? tiers : Math.max(1, tiers - 1);
  stand(long, tiers, roof !== 'main', 0, -fz, 0);
  stand(long, main, true, 0, fz, Math.PI);
  stand(short, ends, roof === 'all', -fx, 0, Math.PI / 2);
  stand(short, ends, roof === 'all', fx, 0, -Math.PI / 2, 0.35);
  if (bowl) {
    const depth = DEPTH[tiers], height = HEIGHT[tiers], d = depth / tiers, h = height / tiers;
    const turn = (points, mat, start, x, z, y = 0) => mesh(new THREE.LatheGeometry(points.map(([r, py]) => new THREE.Vector2(r, py)), 8, start, Math.PI / 2), mat, x, y, z);
    const wall = grain(std({ roughness: 1, side: THREE.DoubleSide }), 2.4, { grit: 0.3, slabs: 0.35 }), curve = std({ color: colour, roughness: 0.7, side: THREE.DoubleSide });
    concrete.userData.like = wall;
    [[1, 1, 0], [1, -1, 1], [-1, -1, 2], [-1, 1, 3]].forEach(([sx, sz, q]) => {
      const x = sx * (fx - CORNER), z = sz * (fz - CORNER), start = (q * Math.PI) / 2, back = CORNER + depth;
      const levels = Array.from({ length: tiers }, (_, i) => ({ back: d * i, y: h * i + 1.2, d, h }));
      const bend = (s, b) => { const a = start + (1 - s) * Math.PI / 2; return [Math.sin(a) * (CORNER + b), Math.cos(a) * (CORNER + b)]; };
      crowd(q ? 0 : 1, rows(levels, bend, (b) => (CORNER + b) * Math.PI / 2, 8), x, 0, z); // the one next to the guests is theirs too
      for (let i = 0; i < tiers; i++) turn([[CORNER + d * i, h * i], [CORNER + d * i, h * i + 1.2]], wall, start, x, z);
      turn([[back, 0], [back, height + 4]], wall, start, x, z);
      if (roof === 'all') {
        turn([[CORNER - 4, height + 6.4], [back + 1, height + 5]], roofMat, start, x, z);
        turn([[CORNER - 4.1, height + 5.7], [CORNER - 4.1, height + 7.4]], curve, start, x, z);
      } else turn([[back - 0.2, height + 2.6], [back - 0.2, height + 4.2]], curve, start, x, z);
    });
  }

  // Flags of the home side behind each end.
  for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) {
    const x = s * (fx + DEPTH[ends] + 1), y = HEIGHT[ends] + (roof === 'all' ? 9 : 6);
    poles.push([x, y - 3, i * 14, -Math.PI / 2, 2, ...one]);
  }

  const waving = flags(poles); owned.push(waving.material); group.add(waving);
  const yellow = '#d8e028', guard = new THREE.InstancedMesh(together([
    [new THREE.BoxGeometry(0.3, 0.8, 0.2), '#1d2026', 0, 0.4, 0], [new THREE.BoxGeometry(0.46, 0.62, 0.26), yellow, 0, 1.1, 0], [new THREE.IcosahedronGeometry(0.13, 1), '#c99a76', 0, 1.56, 0],
  ]), std({ vertexColors: true, roughness: 0.9 }), stewards.length);
  stewards.forEach(([x, y, z, turn], i) => { o.position.set(x, y, z); o.rotation.y = turn; o.scale.setScalar(1); o.updateMatrix(); guard.setMatrixAt(i, o.matrix); });
  group.add(guard);

  // Smoke from two flares in the end behind a goal, for a while after one: plain grey-coloured puffs, they give no light.
  const PUFFS = 30, puffs = new THREE.BufferGeometry(), smokeAt = new Float32Array(PUFFS * 3), smokeLook = new Float32Array(PUFFS * 4), tint = new THREE.Color();
  puffs.setAttribute('position', new THREE.BufferAttribute(smokeAt, 3)); puffs.setAttribute('color', new THREE.BufferAttribute(smokeLook, 4));
  const smokeMat = new THREE.PointsMaterial({ map: glow, size: 5, vertexColors: true, transparent: true, depthWrite: false }), smoke = new THREE.Points(puffs, smokeMat);
  owned.push(smokeMat); smoke.frustumCulled = false; smoke.visible = false; group.add(smoke);
  let late = 0;
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  // Floodlights: on towers in the corners, or along the roof of a covered bowl.
  const lampMat = std({ color: '#ffffff', emissive: '#fff6dd' }), frame = std({ color: '#2b2f38', roughness: 0.6, metalness: 0.4 });
  const halo = new THREE.SpriteMaterial({ map: glow, color: '#fff4dc', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
  owned.push(halo);
  const glows = [];
  const bulb = new THREE.BoxGeometry(1.2, 0.9, 0.2);
  const lamps = (x, y, z, cols, rows) => {
    const head = new THREE.Group();
    head.position.set(x, y, z);
    head.lookAt(0, 0, 0);
    mesh(new THREE.BoxGeometry(cols * 1.5, rows * 1.25, 0.6), frame, 0, 0, -0.35, head);
    const bulbs = new THREE.InstancedMesh(bulb, lampMat, cols * rows), at = new THREE.Matrix4();
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) bulbs.setMatrixAt(i * rows + j, at.makeTranslation((i - (cols - 1) / 2) * 1.45, (j - (rows - 1) / 2) * 1.1, 0));
    head.add(bulbs);
    const s = new THREE.Sprite(halo);
    s.scale.set(rows * 4.5, rows * 4.5, 1);
    s.position.z = 1;
    head.add(s); glows.push(s);
    group.add(head);
  };
  if (bowl && roof === 'all') {
    for (const sz of [-1, 1]) for (const x of [-36, -12, 12, 36]) lamps(x, HEIGHT[sz > 0 ? main : tiers] + 8.6, sz * (fz - 4), 7, 1);
  } else {
    const x = fx + DEPTH[ends] * 0.75, z = fz + DEPTH[tiers] + 3;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      mesh(new THREE.CylinderGeometry(0.5, 0.9, 45), concrete, sx * x, 22.5, sz * z);
      lamps(sx * (x - 1), 46, sz * (z - 1), 6, 4);
    }
  }

  group.traverse((it) => { it.updateMatrix(); it.matrixAutoUpdate = false; }); // nothing here ever moves
  const between = (m, day, night, k) => m.color.set(day).lerp(tint.set(night), k);
  /** k: 0 by day, 1 at night. Only colours and strengths, so it can change during a match. */
  function setEvening(k) {
    const on = THREE.MathUtils.smoothstep(k, 0.45, 0.6);
    late = k;
    for (const m of crowdMats) m.color.setScalar(0.7 + 0.3 * k); // the roof keeps the sun off them
    for (const m of lit) m.emissiveIntensity = 0.05 + 0.3 * on;
    halo.opacity = on; for (const g of glows) g.visible = on > 0.01;
    lampMat.emissiveIntensity = 0.1 + 3.9 * on;
    stripMat.emissiveIntensity = 1.1 * on;
    between(concrete, '#a9a89f', '#3a3f4a', k);
    concrete.userData.like?.color.copy(concrete.color);
    between(roofMat, '#d8d5ca', '#20242c', k);
  }
  return {
    group, extras: [waving, smoke, guard], setEvening,
    /** Once a frame. */
    liven() {
      const t = still.matches ? -1 : smoking();
      smoke.visible = t >= 0;
      if (t < 0) return;
      const side = CROWD.flares, x = side ? fx : -fx, strong = Math.min(1, t, (12 - t) / 3) * 0.5;
      tint.set((side ? two : one)[0]).lerp(new THREE.Color('#b9bcc2'), 0.45).multiplyScalar(0.8 - 0.4 * late);
      for (let i = 0; i < PUFFS; i++) {
        const age = (t * 0.22 + i / 15) % 1, own = Math.sin(i * 12.9898) * 0.5, z = (side ? short * 0.36 : -4) + (i < 15 ? 0 : 7);
        smokeAt.set([x + Math.sign(x) * (4 + own * 2 + age * 5), 5 + age * 9, z + own * 3 + age * 6], i * 3);
        smokeLook.set([tint.r, tint.g, tint.b, Math.sin(age * Math.PI) * strong], i * 4);
      }
      puffs.attributes.position.needsUpdate = puffs.attributes.color.needsUpdate = true;
    },
    dispose() {
      group.removeFromParent();
      group.traverse((it) => { if (it.geometry && !it.isSprite) it.geometry.dispose(); if (it.isInstancedMesh) it.dispose(); });
      for (const m of owned) { if (m.map && m.map !== glow) m.map.dispose(); m.dispose(); }
      for (const t of [...fans, nameTex]) t.dispose();
    },
  };
}
