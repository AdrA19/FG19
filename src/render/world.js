import * as THREE from 'three';
import {
  HALF_L, HALF_W, GOAL_W, GOAL_H, GOAL_DEPTH, POST_R, BOX_DEPTH, BOX_W, SIX_DEPTH, SIX_W,
  CIRCLE_R, PEN_SPOT, BOARD_X, BOARD_Z, BALL_R,
  ARENA,
} from '../sim/constants.js';
import { buildCage } from './cage.js';

// Full pitch only (evaluated at load, when the full arena is active): x in [-EXT_X, EXT_X], z in [-EXT_Z, EXT_Z]
const EXT_X = HALF_L + 10;
const EXT_Z = HALF_W + 8;
const PPM = 20; // pixels per metre

function pitchTexture(renderer) {
  const W = Math.round(EXT_X * 2 * PPM), H = Math.round(EXT_Z * 2 * PPM);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const X = (x) => (x + EXT_X) * PPM;
  const Z = (z) => (z + EXT_Z) * PPM;
  g.fillStyle = '#2f7a35';
  g.fillRect(0, 0, W, H);
  // Mowing stripes
  const stripes = 18;
  const sw = (HALF_L * 2) / stripes;
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 ? '#36873b' : '#2e7633';
    g.fillRect(X(-HALF_L + i * sw), Z(-HALF_W - 3), sw * PPM, (HALF_W * 2 + 6) * PPM);
  }
  // Subtle noise
  const img = g.getImageData(0, 0, W, H);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 14;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n * 0.6;
  }
  g.putImageData(img, 0, 0);

  g.strokeStyle = 'rgba(255,255,255,0.92)';
  g.lineWidth = 0.12 * PPM;
  const rect = (x0, z0, x1, z1) => g.strokeRect(X(x0), Z(z0), (x1 - x0) * PPM, (z1 - z0) * PPM);
  rect(-HALF_L, -HALF_W, HALF_L, HALF_W);
  g.beginPath(); g.moveTo(X(0), Z(-HALF_W)); g.lineTo(X(0), Z(HALF_W)); g.stroke();
  g.beginPath(); g.arc(X(0), Z(0), CIRCLE_R * PPM, 0, Math.PI * 2); g.stroke();
  g.fillStyle = 'white';
  const dot = (x, z, r = 0.2) => { g.beginPath(); g.arc(X(x), Z(z), r * PPM, 0, Math.PI * 2); g.fill(); };
  dot(0, 0, 0.25);
  for (const s of [-1, 1]) {
    const gx = s * HALF_L;
    if (s < 0) { rect(gx, -BOX_W / 2, gx + BOX_DEPTH, BOX_W / 2); rect(gx, -SIX_W / 2, gx + SIX_DEPTH, SIX_W / 2); }
    else { rect(gx - BOX_DEPTH, -BOX_W / 2, gx, BOX_W / 2); rect(gx - SIX_DEPTH, -SIX_W / 2, gx, SIX_W / 2); }
    const px = gx - s * PEN_SPOT;
    dot(px, 0);
    // Penalty arc (outside the box only)
    const a = Math.acos((BOX_DEPTH - PEN_SPOT) / CIRCLE_R);
    g.beginPath();
    if (s < 0) g.arc(X(px), Z(0), CIRCLE_R * PPM, -a, a);
    else g.arc(X(px), Z(0), CIRCLE_R * PPM, Math.PI - a, Math.PI + a);
    g.stroke();
    // Corner arcs
    for (const t of [-1, 1]) {
      g.beginPath();
      const cx = X(gx), cz = Z(t * HALF_W);
      const start = s < 0 ? (t < 0 ? 0 : -Math.PI / 2) : (t < 0 ? Math.PI / 2 : Math.PI);
      g.arc(cx, cz, 1 * PPM, start, start + Math.PI / 2);
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

// Seated fans: rows of heads and shoulders in mixed colours over seats.
function paintCrowd(c, homeColor, awayColor) {
  const g = c.getContext('2d');
  g.fillStyle = '#15181f'; g.fillRect(0, 0, 1024, 512);
  const cols = [homeColor, homeColor, homeColor, awayColor, '#e6e6e6', '#2a2a2a', '#3d5a80', '#8d99ae', '#f2c230', '#7a4f2b'];
  const skins = ['#f1c7a5', '#d9a47c', '#a86f4c', '#7a4b31', '#e8b893'];
  const rowH = 16;
  for (let y = 0; y < 512; y += rowH) {
    g.fillStyle = '#23272f'; g.fillRect(0, y + rowH - 4, 1024, 4); // seat row edge
    for (let x = 2; x < 1024; x += 11) {
      if (Math.random() < 0.08) { g.fillStyle = '#39404d'; g.fillRect(x, y + 6, 8, 7); continue; } // empty seat
      const jx = x + (Math.random() - 0.5) * 2, jy = y + 3 + Math.random() * 2;
      g.fillStyle = cols[Math.floor(Math.random() * cols.length)];
      g.beginPath(); g.ellipse(jx + 4, jy + 9, 5, 5, 0, Math.PI, 0); g.fill();
      g.fillRect(jx - 1, jy + 9, 10, 4);
      g.fillStyle = skins[Math.floor(Math.random() * skins.length)];
      g.beginPath(); g.arc(jx + 4, jy + 2.5, 2.6, 0, Math.PI * 2); g.fill();
      if (Math.random() < 0.15) { g.fillStyle = cols[Math.floor(Math.random() * 3)]; g.fillRect(jx - 2, jy - 3, 3, 6); } // scarf / raised arm
    }
  }
}
function crowdTexture(homeColor, awayColor) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  paintCrowd(c, homeColor, awayColor);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,250,235,1)');
  r.addColorStop(0.15, 'rgba(255,245,220,0.6)');
  r.addColorStop(0.5, 'rgba(255,240,210,0.12)');
  r.addColorStop(1, 'rgba(255,240,210,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Fine grass detail, tiled many times over the pitch texture.
function grassDetailTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const v = 90 + Math.random() * 90;
    g.strokeStyle = `rgb(${v},${v},${v})`;
    g.lineWidth = 1;
    const x = Math.random() * 256, y = Math.random() * 256;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 3, y - 2 - Math.random() * 4); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function boardTexture(text, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 64);
  g.fillStyle = fg;
  g.font = 'bold 38px Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Modern match-ball look: white with curved coloured panels and seams.
function ballTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f7f7f4'; g.fillRect(0, 0, 512, 256);
  const swoosh = (y0, color, phase) => {
    g.fillStyle = color;
    g.beginPath();
    for (let x = 0; x <= 512; x += 8) g.lineTo(x, y0 + Math.sin(x / 512 * Math.PI * 6 + phase) * 26);
    for (let x = 512; x >= 0; x -= 8) g.lineTo(x, y0 + 14 + Math.sin(x / 512 * Math.PI * 6 + phase + 0.6) * 22);
    g.fill();
  };
  swoosh(70, '#1d3fbf', 0);
  swoosh(160, '#e8322b', 2.1);
  swoosh(116, '#f2c230', 4.2);
  g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2;
  for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(i * 512 / 6, 0); g.bezierCurveTo(i * 85 + 40, 90, i * 85 - 40, 170, i * 85, 256); g.stroke(); }
  g.beginPath(); g.moveTo(0, 128); g.lineTo(512, 128); g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// The full pitch in its stadium.
function buildStadium(scene, renderer, clubs) {
  // Ground
  const pitchMat = new THREE.MeshStandardMaterial({ map: pitchTexture(renderer), roughness: 0.92, metalness: 0 });
  // Blend a tiled grass-blade texture into the painted pitch for close-up detail
  // (it matters in first person, where the grass fills the bottom of the screen).
  const detail = grassDetailTexture();
  pitchMat.onBeforeCompile = (shader) => {
    shader.uniforms.grassDetail = { value: detail };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D grassDetail;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float gd = texture2D(grassDetail, vMapUv * vec2(${(EXT_X * 2 / 1.5).toFixed(1)}, ${(EXT_Z * 2 / 1.5).toFixed(1)})).r;
        float gd2 = texture2D(grassDetail, vMapUv * vec2(${(EXT_X * 2 / 7).toFixed(1)}, ${(EXT_Z * 2 / 7).toFixed(1)})).r;
        diffuseColor.rgb *= 0.55 + 0.9 * gd * (0.75 + 0.5 * gd2);`);
  };
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(EXT_X * 2, EXT_Z * 2), pitchMat);
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = true;
  scene.add(pitch);
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: '#2a3b2a', roughness: 1 }));
  apron.rotation.x = -Math.PI / 2; apron.position.y = -0.02;
  // Drawn before the pitch and out of the depth buffer, so it can't bleed through the grass.
  apron.material.depthWrite = false; apron.renderOrder = -1;
  scene.add(apron);

  const postMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 });
  // Corner flags
  const flagMat = new THREE.MeshStandardMaterial({ color: '#ffcf33', side: THREE.DoubleSide });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.5), postMat);
    pole.position.set(sx * HALF_L, 0.75, sz * HALF_W);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.3), flagMat);
    flag.position.set(sx * HALF_L + 0.2, 1.35, sz * HALF_W);
    scene.add(pole, flag);
  }

  // Advertising boards (the ball bounces off these in the sim)
  const ads = [['FG 19', '#0b3d91', '#ffffff'], ['PLAY FAIR', '#1c1c1c', '#ffd21f'], ['FIRST PERSON FOOTBALL', '#b3122e', '#ffffff'], ['GRASSROOTS', '#0e6b3a', '#ffffff']];
  const boardH = 0.9;
  const boardMats = [];
  let ai = 0;
  const addBoard = (x, z, len, rotY) => {
    const [t, bg, fg] = ads[ai++ % ads.length];
    const mat = new THREE.MeshStandardMaterial({ map: boardTexture(t, bg, fg), emissive: '#ffffff', emissiveIntensity: 0.35 });
    mat.emissiveMap = mat.map;
    boardMats.push(mat);
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, boardH, 0.15), mat);
    m.position.set(x, boardH / 2, z);
    m.rotation.y = rotY;
    scene.add(m);
  };
  for (let x = -HALF_L; x < HALF_L; x += 15) { addBoard(x + 7.5, -BOARD_Z, 14.8, 0); addBoard(x + 7.5, BOARD_Z, 14.8, Math.PI); }
  for (let z = -HALF_W; z < HALF_W; z += 17) { addBoard(-BOARD_X, z + 8.5, 16.8, Math.PI / 2); addBoard(BOARD_X, z + 8.5, 16.8, -Math.PI / 2); }

  // Stands
  const crowd = crowdTexture(clubs ? clubs[0].shirt : '#1f5fd6', clubs ? clubs[1].shirt : '#d62b2b');
  const crowdMats = [];
  let dressed = clubs && clubs[0].shirt + clubs[1].shirt;
  const standMat = new THREE.MeshStandardMaterial({ map: crowd, roughness: 1 });
  const concrete = new THREE.MeshStandardMaterial({ color: '#3a3f4a', roughness: 1 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#20242c', roughness: 0.8, side: THREE.DoubleSide });
  const stripMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#eaf2ff', emissiveIntensity: 1.1 });
  const stand = (len, depth, height, x, z, rotY) => {
    const g = new THREE.Group();
    const tiers = 2;
    for (let t = 0; t < tiers; t++) {
      const d = depth / tiers;
      const h = height / tiers;
      const slope = new THREE.Mesh(new THREE.PlaneGeometry(len, Math.hypot(d, h)), standMat.clone());
      slope.material.map = crowd.clone();
      slope.material.map.repeat.set(len / 24, 1.5);
      slope.material.map.needsUpdate = true;
      crowdMats.push(slope.material);
      const ang = Math.atan2(h, d);
      slope.rotation.x = -Math.PI / 2 + ang;
      slope.position.set(0, h * t + h / 2 + 1.2, -(d * t + d / 2));
      g.add(slope);
      const front = new THREE.Mesh(new THREE.BoxGeometry(len, 1.2, 0.3), concrete);
      front.position.set(0, h * t + 0.6, -(d * t));
      g.add(front);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(len, height + 4, 1), concrete);
    back.position.set(0, (height + 4) / 2, -depth - 0.5);
    g.add(back);
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(len, depth + 6), roofMat);
    roof.rotation.x = Math.PI / 2 - 0.12;
    roof.position.set(0, height + 6, -depth / 2 + 1);
    g.add(roof);
    // Strip of lights along the roof edge
    const strip = new THREE.Mesh(new THREE.BoxGeometry(len, 0.3, 0.4), stripMat);
    strip.position.set(0, height + 5.6, 3.8);
    g.add(strip);
    // Pillars holding up the roof
    for (let px = -len / 2 + 8; px < len / 2; px += 30) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, height + 6), concrete);
      pillar.position.set(px, (height + 6) / 2, -depth - 0.2);
      g.add(pillar);
    }
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    scene.add(g);
  };
  stand(HALF_L * 2 + 20, 24, 18, 0, -(BOARD_Z + 4), 0);
  stand(HALF_L * 2 + 20, 24, 18, 0, BOARD_Z + 4, Math.PI);
  stand(HALF_W * 2 + 20, 20, 15, -(BOARD_X + 5), 0, Math.PI / 2);
  stand(HALF_W * 2 + 20, 20, 15, BOARD_X + 5, 0, -Math.PI / 2);

  // Floodlight towers
  const lampMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff6dd', emissiveIntensity: 4 });
  const frameMat2 = new THREE.MeshStandardMaterial({ color: '#2b2f38', roughness: 0.6, metalness: 0.4 });
  const glowMat = new THREE.SpriteMaterial({ map: glowTexture(), color: '#fff4dc', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
  const glows = [];
  const bulbGeo = new THREE.BoxGeometry(1.2, 0.9, 0.2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 45), concrete);
    tower.position.set(sx * (HALF_L + 22), 22.5, sz * (HALF_W + 28));
    scene.add(tower);
    const head = new THREE.Group();
    head.position.set(sx * (HALF_L + 21), 46, sz * (HALF_W + 27));
    head.lookAt(0, 0, 0);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(9, 5, 0.6), frameMat2);
    panel.position.z = -0.35;
    head.add(panel);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
      const bulb = new THREE.Mesh(bulbGeo, lampMat);
      bulb.position.set(-3.6 + i * 1.45, -1.65 + j * 1.1, 0);
      head.add(bulb);
    }
    const glow = new THREE.Sprite(glowMat);
    glows.push(glow);
    glow.scale.set(18, 18, 1);
    glow.position.set(0, 0, 1);
    head.add(glow);
    scene.add(head);
  }

  return {
    crowdMats,
    /** Dress the crowd in the colours of the two clubs playing. */
    setClubs([home, away]) {
      const key = home.shirt + away.shirt;
      if (key === dressed) return;
      dressed = key;
      paintCrowd(crowd.image, home.shirt, away.shirt);
      for (const mtl of crowdMats) mtl.map.needsUpdate = true;
    },
    setDay(day) {
      for (const mt of boardMats) mt.emissiveIntensity = day ? 0.05 : 0.35;
      for (const g of glows) g.visible = !day;
      lampMat.emissiveIntensity = day ? 0.1 : 4;
      stripMat.emissiveIntensity = day ? 0 : 1.1;
      concrete.color.set(day ? '#a9a89f' : '#3a3f4a');
      roofMat.color.set(day ? '#d8d5ca' : '#20242c');
      apron.material.color.set(day ? '#5d7a4c' : '#2a3b2a');
    },
  };
}

/** The scene for the current arena (see setArena in constants.js). */
export function buildWorld(renderer, clubs = null) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  scene.fog = new THREE.Fog('#000000', 160, 420);

  // Sky dome: stars at night; sun and drifting clouds by day (see setDay).
  const SUN_DIR = new THREE.Vector3(-30, 60, 25).normalize();
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, sunDir: { value: SUN_DIR }, day: { value: 0 }, time: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 top, horizon, sunDir; uniform float day, time; varying vec3 vP;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec3 d = normalize(vP);
        float h = clamp(d.y * 1.6, 0.0, 1.0);
        vec3 c = mix(horizon, top, pow(h, 0.6));
        if (day > 0.5 && d.y > 0.02) {
          vec2 p = d.xz / (d.y + 0.25) * 2.2 + time * 0.006;
          float n = noise(p) * 0.5 + noise(p * 2.1 + 7.0) * 0.27 + noise(p * 4.3 + 3.0) * 0.15 + noise(p * 8.7) * 0.08;
          c = mix(c, vec3(0.88), smoothstep(0.5, 0.78, n) * 0.85 * smoothstep(0.02, 0.2, d.y));
          float s = max(dot(d, sunDir), 0.0);
          c += vec3(1.0, 0.9, 0.7) * (pow(s, 2500.0) * 6.0 + pow(s, 60.0) * 0.25);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), skyMat);
  sky.renderOrder = -3; // sky, then stars, then the ground around the pitch
  scene.add(sky);
  const starPos = [];
  for (let i = 0; i < 1500; i++) {
    const t = Math.random() * Math.PI * 2, u = 0.15 + Math.random() * 0.85;
    const r = 480, y = u * r, rr = Math.sqrt(r * r - y * y);
    starPos.push(Math.cos(t) * rr, y, Math.sin(t) * rr);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#cfd8ff', size: 1.2, sizeAttenuation: false, fog: false }));
  stars.renderOrder = -2;
  scene.add(stars);

  // Lights: floodlights at night, sunshine by day (levels are set in setDay)
  const hemi = new THREE.HemisphereLight('#bcd3ff', '#28401f', 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffffff', 2.4);
  sun.position.set(-30, 60, 25);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -35; sc.right = 35; sc.top = 35; sc.bottom = -35; sc.near = 10; sc.far = 160;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  // Floodlight fill from the other corners (no shadows, keeps it cheap)
  const fills = [];
  for (const [x, z, i] of [[45, -30, 0.7], [-45, -30, 0.5], [45, 30, 0.5]]) {
    const l = new THREE.DirectionalLight('#dfe8ff', i);
    l.position.set(x, 45, z);
    fills.push([l, i]);
    scene.add(l);
  }

  // Everything specific to the venue; each builder returns { setDay, crowdMats }.
  const venue = ARENA === 'cage' ? buildCage(scene, glowTexture()) : buildStadium(scene, renderer, clubs);

  // Goals
  const postMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 });
  const netMat = new THREE.LineBasicMaterial({ color: '#e8eef5', transparent: true, opacity: 0.55 });
  for (const s of [-1, 1]) {
    const gx = s * HALF_L;
    const goal = new THREE.Group();
    const postGeo = new THREE.CylinderGeometry(POST_R, POST_R, GOAL_H, 12);
    for (const z of [-GOAL_W / 2, GOAL_W / 2]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(gx, GOAL_H / 2, z);
      post.castShadow = true;
      goal.add(post);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(POST_R, POST_R, GOAL_W + POST_R * 2, 12), postMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(gx, GOAL_H, 0);
    bar.castShadow = true;
    goal.add(bar);
    // Net as a line grid: back, roof, sides.
    const pts = [];
    const bx = gx + s * GOAL_DEPTH;
    const step = 0.25;
    for (let z = -GOAL_W / 2; z <= GOAL_W / 2 + 1e-6; z += step) {
      pts.push(bx, 0, z, bx, GOAL_H, z); // back verticals
      pts.push(gx, GOAL_H, z, bx, GOAL_H, z); // roof
    }
    for (let y = 0; y <= GOAL_H + 1e-6; y += step) pts.push(bx, y, -GOAL_W / 2, bx, y, GOAL_W / 2);
    for (let x = 0; x <= GOAL_DEPTH + 1e-6; x += step) {
      const xx = gx + s * x;
      pts.push(xx, GOAL_H, -GOAL_W / 2, xx, GOAL_H, GOAL_W / 2);
      for (const z of [-GOAL_W / 2, GOAL_W / 2]) pts.push(xx, 0, z, xx, GOAL_H, z);
    }
    for (const z of [-GOAL_W / 2, GOAL_W / 2]) for (let y = 0; y <= GOAL_H + 1e-6; y += step) pts.push(gx, y, z, bx, y, z);
    const ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    goal.add(new THREE.LineSegments(ng, netMat));
    // back frame
    const frameMat = new THREE.MeshStandardMaterial({ color: '#cfd6dd' });
    for (const z of [-GOAL_W / 2, GOAL_W / 2]) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, GOAL_DEPTH), frameMat);
      r.rotation.z = Math.PI / 2;
      r.position.set(gx + s * GOAL_DEPTH / 2, 0.02, z);
      goal.add(r);
    }
    scene.add(goal);
  }

  // Ball
  const ballMesh = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_R, 32, 20),
    new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.35 }),
  );
  ballMesh.castShadow = true;
  scene.add(ballMesh);
  // Fake contact shadow so the ball's height reads clearly in first person.
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(BALL_R * 1.2, 20),
    new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.35, depthWrite: false }),
  );
  blob.rotation.x = -Math.PI / 2;
  scene.add(blob);

  // Pass-target ring
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.75, 32),
    new THREE.MeshBasicMaterial({ color: '#D97757', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  scene.add(ring);
  // Controlled-player marker (for broadcast cam)
  const marker = new THREE.Mesh(
    new THREE.ConeGeometry(0.25, 0.45, 3),
    new THREE.MeshBasicMaterial({ color: '#D97757' }),
  );
  marker.rotation.x = Math.PI;
  scene.add(marker);
  // ...and a ring at their feet
  const meRing = new THREE.Mesh(
    new THREE.RingGeometry(0.5, 0.6, 40),
    new THREE.MeshBasicMaterial({ color: '#FAF9F5', transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide }),
  );
  meRing.rotation.x = -Math.PI / 2;
  scene.add(meRing);
  // Shot aim marker (where the crosshair hits)
  const aimDot = new THREE.Mesh(
    new THREE.RingGeometry(0.12, 0.2, 20),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, depthTest: false, side: THREE.DoubleSide }),
  );
  aimDot.renderOrder = 10;
  aimDot.visible = false;
  scene.add(aimDot);

  /** Day match (light mode) or night match under floodlights (dark mode). */
  function setDay(day) {
    skyMat.uniforms.day.value = day ? 1 : 0;
    skyMat.uniforms.top.value.set(day ? '#2f7fd0' : '#02040b');
    skyMat.uniforms.horizon.value.set(day ? '#b4d6ee' : '#1c2c52');
    scene.background.set(day ? '#b4d6ee' : '#050a16');
    scene.fog.color.set(day ? '#b4d6ee' : '#0a1324');
    scene.fog.near = day ? 220 : 160; scene.fog.far = day ? 700 : 420;
    stars.visible = !day;
    hemi.color.set(day ? '#dcecff' : '#bcd3ff'); hemi.groundColor.set(day ? '#a8a498' : '#28401f');
    hemi.intensity = day ? 1.7 : 0.9;
    sun.color.set(day ? '#fff1d6' : '#ffffff'); sun.intensity = day ? 3.4 : 2.4;
    for (const [l, i] of fills) l.intensity = day ? i * 0.35 : i;
    venue.setDay(day);
  }
  setDay(false);

  return { scene, sun, ballMesh, blob, ring, marker, meRing, aimDot, crowdMats: venue.crowdMats || [], setClubs: venue.setClubs, setDay, skyTime: skyMat.uniforms.time };
}
