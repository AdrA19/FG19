import * as THREE from 'three';
import { mainColour, secondColour } from '../sim/teams.js';
import {
  HALF_L, HALF_W, GOAL_W, GOAL_H, GOAL_DEPTH, POST_R, BALL_R, ARENA,
} from '../sim/constants.js';
import { buildCage } from './cage.js';
import { buildGround } from './ground.js';
import { drawLines } from './lines.js';

// Full pitch only (evaluated at load, when the full arena is active): x in [-EXT_X, EXT_X], z in [-EXT_Z, EXT_Z]
const EXT_X = HALF_L + 10;
const EXT_Z = HALF_W + 8;
const PPM = 20; // pixels per metre

function paintPitch(c, mow) {
  const W = c.width = Math.round(EXT_X * 2 * PPM), H = c.height = Math.round(EXT_Z * 2 * PPM);
  const g = c.getContext('2d');
  const X = (x) => (x + EXT_X) * PPM;
  const Z = (z) => (z + EXT_Z) * PPM;
  g.fillStyle = '#2f7a35';
  g.fillRect(0, 0, W, H);
  // Mowing: every ground has its own pattern
  const light = '#36873b', dark = '#2e7633', z0 = Z(-HALF_W - 3), deep = (HALF_W * 2 + 6) * PPM;
  if (mow === 'rings') {
    g.save();
    g.beginPath(); g.rect(X(-HALF_L), z0, HALF_L * 2 * PPM, deep); g.clip();
    for (let r = 72, i = 0; r > 0; r -= 6, i++) { g.fillStyle = i % 2 ? light : dark; g.beginPath(); g.arc(X(0), Z(0), r * PPM, 0, Math.PI * 2); g.fill(); }
    g.restore();
  } else {
    const n = mow === 'wide' ? 10 : 18, w = (HALF_L * 2) / n, rows = mow === 'checks' ? 12 : 1;
    for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
      g.fillStyle = (i + j) % 2 ? light : dark;
      g.fillRect(X(-HALF_L + i * w), z0 + (j * deep) / rows, w * PPM + 1, deep / rows + 1);
    }
  }
  // Subtle noise
  const img = g.getImageData(0, 0, W, H);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 14;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n * 0.6;
  }
  g.putImageData(img, 0, 0);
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

// The full pitch, in the stadium of whoever is at home.
function buildStadium(scene, renderer, clubs) {
  const lawn = document.createElement('canvas');
  let mown = clubs[0].ground.mow;
  paintPitch(lawn, mown);
  const lawnTex = new THREE.CanvasTexture(lawn);
  lawnTex.colorSpace = THREE.SRGBColorSpace;
  lawnTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const pitchMat = new THREE.MeshStandardMaterial({ map: lawnTex, roughness: 0.92, metalness: 0 });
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
    drawLines(shader, EXT_X * 2, EXT_Z * 2, { half: 0.06, colour: [1, 1, 1], full: true }); // under the blades of grass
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

  const glow = glowTexture();
  const key = ([home, away]) => [home.id, ...[home, away].flatMap((c) => [mainColour(c), secondColour(c)])].join();
  let dressed = key(clubs), isDay = false;
  let ground = buildGround(...clubs, glow);
  scene.add(ground.group);

  return {
    get crowdMats() { return ground.crowdMats; },
    /** Move to the home club's ground, with both sets of fans in their colours. */
    setClubs(playing) {
      if (key(playing) === dressed) return;
      dressed = key(playing);
      const { mow } = playing[0].ground;
      if (mow !== mown) { mown = mow; paintPitch(lawn, mow); lawnTex.needsUpdate = true; }
      ground.dispose();
      ground = buildGround(...playing, glow);
      scene.add(ground.group);
      ground.setDay(isDay);
    },
    setDay(day) {
      isDay = day;
      ground.setDay(day);
      apron.material.color.set(day ? '#5d7a4c' : '#2a3b2a');
    },
  };
}

/** Where the light comes from: the sun by day, the brightest floodlights at night. */
export const LIGHT = { day: new THREE.Vector3(-42, 47, 30), night: new THREE.Vector3(-30, 60, 25) };

/** Shadows of all that stands on the pitch, the stands around it too (`wide`), or only of what is near the ball. */
export function shadowArea(sun, wide) {
  const c = sun.shadow.camera, r = wide ? 72 : 35;
  Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: 20, far: 360 });
  c.updateProjectionMatrix();
}

/** The scene for the current arena (see setArena in constants.js). */
export function buildWorld(renderer, clubs) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  scene.fog = new THREE.Fog('#000000', 160, 420);

  // Sky dome: stars at night; sun and drifting clouds by day (see setDay).
  const SUN_DIR = LIGHT.day.clone().normalize();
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
  sun.position.copy(LIGHT.night);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  shadowArea(sun, false);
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
  // Where a high ball comes down
  const landing = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40), new THREE.MeshBasicMaterial({ color: '#FAF9F5', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
  landing.rotation.x = -Math.PI / 2;
  landing.visible = false;
  scene.add(landing);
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

  // What everything reflects a little of: the sky above and the grass below. Only in high.
  const around = new THREE.Scene(), under = new THREE.Mesh(new THREE.CircleGeometry(400, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial());
  under.position.y = -20; around.add(new THREE.Mesh(sky.geometry, skyMat), under);
  let rich = false, isDay = false, seen = null, stands = false;
  const wide = () => stands && isDay && ARENA !== 'cage';
  /** By day the stands and their roofs can throw their shadow on the pitch. */
  function shadows() {
    shadowArea(sun, wide());
    scene.getObjectByName('ground')?.traverse((o) => { if (o.isMesh) o.castShadow = wide(); });
  }
  function reflect() {
    seen?.dispose(); seen = null;
    if (rich) { const maker = new THREE.PMREMGenerator(renderer); seen = maker.fromScene(around, 0.03, 0.1, 1000); maker.dispose(); }
    scene.environment = seen?.texture || null;
    scene.environmentIntensity = isDay ? 0.55 : 0.9;
    hemi.intensity = (isDay ? 1.15 : 0.8) * (rich ? 0.62 : 1);
  }
  /** Day match (light mode) or night match under floodlights (dark mode). */
  function setDay(day) {
    isDay = day;
    skyMat.uniforms.day.value = day ? 1 : 0;
    skyMat.uniforms.top.value.set(day ? '#2f7fd0' : '#02040b');
    skyMat.uniforms.horizon.value.set(day ? '#b4d6ee' : '#1c2c52');
    scene.background.set(day ? '#b4d6ee' : '#050a16');
    scene.fog.color.set(day ? '#b4d6ee' : '#0a1324');
    scene.fog.near = day ? 220 : 160; scene.fog.far = day ? 700 : 420;
    stars.visible = !day;
    hemi.color.set(day ? '#cfe3ff' : '#9fb8f2'); hemi.groundColor.set(day ? '#a09f88' : '#2a3f2a');
    sun.color.set(day ? '#ffedcb' : '#f6f8ff'); sun.intensity = day ? 3.7 : 2.9;
    for (const [l, i] of fills) l.intensity = i * (day ? 0.5 : 1.15);
    under.material.color.set(day ? '#7d8770' : '#1a2a20');
    reflect();
    venue.setDay(day);
    shadows();
  }
  setDay(false);

  return { scene, sun, ballMesh, blob, ring, landing, marker, meRing, aimDot, get crowdMats() { return venue.crowdMats || []; }, setClubs: venue.setClubs && ((c) => { venue.setClubs(c); shadows(); }), setStands(on) { stands = on; shadows(); }, get wide() { return wide(); }, setDay, setRich(on) { if (rich !== on) { rich = on; reflect(); } }, get lightFrom() { return isDay ? LIGHT.day : LIGHT.night; }, skyTime: skyMat.uniforms.time };
}
