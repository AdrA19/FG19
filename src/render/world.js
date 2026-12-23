import * as THREE from 'three';
import { mainColour, secondColour } from '../sim/teams.js';
import {
  HALF_L, HALF_W, GOAL_W, GOAL_H, GOAL_DEPTH, POST_R, BALL_R, PEN_SPOT, ARENA,
} from '../sim/constants.js';
import { buildCage } from './cage.js';
import { buildGround } from './ground.js';
import { ballPictures } from './ball.js';
import { drawLines } from './lines.js';
import { cloudy, grain, numbers } from './grain.js';
import { footfall, marksIn } from './wear.js';
import { AIR, LIGHT, SNOWBALL, Falling, airAt, lightGround, setLight, through, tone, useAir } from './air.js';
import { GRAIN, contacts } from './light.js';

// Full pitch only (evaluated at load, when the full arena is active): x in [-EXT_X, EXT_X], z in [-EXT_Z, EXT_Z]
const EXT_X = HALF_L + 10;
const EXT_Z = HALF_W + 8;
const PPM = 5; // pixels per metre: only what is wide and soft is in the picture

/** The colour of the grass: patches a bit fresher or drier, and dry where the most is played. The mowing, the blades and the lines come on top in the shader. */
function paintPitch() {
  const W = Math.round(EXT_X * 2 * PPM), H = Math.round(EXT_Z * 2 * PPM), c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d'), img = g.createImageData(W, H), wide = cloudy(7), mid = cloudy(19), small = cloudy(61);
  for (let j = 0, i = 0; j < H; j++) for (let k = 0; k < W; k++, i += 4) {
    const u = k / W, v = j / H, x = Math.abs(k / PPM - EXT_X), z = Math.abs(j / PPM - EXT_Z), n = mid(u, v), s = small(u, v);
    const spot = (cx, cz, rx, rz) => Math.exp(-(((x - cx) / rx) ** 2) - ((z - cz) / rz) ** 2);
    const run = Math.exp(-(((z - HALF_W - 1.4) / 0.5) ** 2)); // where the linesman runs
    const dry = Math.min(0.8, (0.75 * spot(HALF_L - 2, 0, 4.5, 5) + 0.35 * spot(HALF_L - PEN_SPOT, 0, 1.6, 1.6) + 0.4 * spot(0, 0, 4, 4) + 0.35 * run) * (0.45 + 1.1 * s) + 0.3 * Math.max(0, n - 0.55));
    const lush = 1 + (wide(u, v) - 0.5) * 0.16 + (n - 0.5) * 0.14 + (s - 0.5) * 0.09;
    img.data[i] = (50 + 46 * dry) * lush; img.data[i + 1] = (127 - 6 * dry) * lush; img.data[i + 2] = (55 + 8 * dry) * lush; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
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

// Blades of grass, 3 m of them: red is how bright, green how yellow.
function grassDetailTexture() {
  const c = document.createElement('canvas'), N = 512;
  c.width = c.height = N;
  const g = c.getContext('2d'), any = Math.random;
  g.fillStyle = 'rgb(128,0,0)'; g.fillRect(0, 0, N, N);
  g.lineWidth = 1;
  for (let k = 0; k < 40; k++) { // in 40 tones, each drawn at once
    g.strokeStyle = `rgb(${90 + ((k * 17) % 40 + any()) * 2.25 | 0},${k % 8 ? 0 : 255},0)`; g.beginPath();
    for (let i = 0; i < 800; i++) {
      const x = any() * N, y = any() * N, dx = (any() - 0.5) * 3, dy = -2 - any() * 4;
      for (const top of y < 7 ? [0, N] : [0]) { g.moveTo(x, y + top); g.lineTo(x + dx, y + top + dy); } // joins up with the next one
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/**
 * What the grass looks like under the lines: how it is mown, and where it is worn.
 * Leaves `gd` and `gd2` (blades close up and in tufts) and `worn` (0 to 1) for what comes after it.
 */
function drawGrass(shader, uniforms) {
  useAir(shader); // wet
  Object.assign(shader.uniforms, uniforms);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <map_pars_fragment>', `#include <map_pars_fragment>
      uniform sampler2D grassDetail, wear; uniform vec3 mown;
      // -1 and 1 in turn; soft is how much of a stripe it takes to change.
      float mownBand(float at, float soft) {
        float t = at * 0.5, f = fract(t);
        return (f < 0.5 ? -1.0 : 1.0) * smoothstep(0.0, soft + fwidth(t), 0.25 - abs(abs(f - 0.5) - 0.25));
      }`)
    .replace('#include <map_fragment>', `#include <map_fragment>
      vec2 lawn = (vMapUv - 0.5) * vec2(${(EXT_X * 2).toFixed(1)}, ${(-EXT_Z * 2).toFixed(1)}); // in metres, x and z
      vec4 blades = texture2D(grassDetail, lawn / 3.0);
      float gd = blades.r, gd2 = texture2D(grassDetail, mat2(0.8, 0.6, -0.6, 0.8) * lawn / 10.7).r;
      // Mown grass leans to you or away from you: stripes show most when you look along them.
      vec2 look = normalize(cameraPosition.xz - lawn + 0.001);
      float along = mownBand((lawn.x + ${HALF_L.toFixed(1)}) / mown.x, 0.02), across = mownBand((lawn.y + ${(HALF_W + 3).toFixed(1)}) / max(mown.y, 0.1), 0.02), ring = mownBand(length(lawn) / 6.0, 0.02);
      float stripe = mown.z > 0.5 ? ring : mown.y > 0.0 ? -along * across : along * mix(0.7, 1.25, abs(look.y));
      vec2 inside = 1.0 - smoothstep(vec2(-0.1), vec2(0.1), abs(lawn) - vec2(${HALF_L.toFixed(1)}, ${(HALF_W + 3).toFixed(1)}));
      diffuseColor.rgb *= 1.0 + 0.14 * stripe * inside.x * inside.y;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.9, 1.05, 0.7), 0.5 * blades.g);
      float worn = clamp(texture2D(wear, vMapUv).r * (0.1 + 1.7 * gd2), 0.0, 1.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.125, 0.085, 0.04) * (1.0 - 0.45 * wet), 0.5 * worn);`);
}

/** String in squares, with knots: how much of each spot it covers. The picture is one square. */
export function netTexture(thick = 0.05) {
  return numbers(64, (u, v) => {
    const x = Math.min(u, 1 - u), y = Math.min(v, 1 - v), a = Math.min(1, Math.max(0, Math.max(thick - Math.min(x, y), thick * 1.9 - Math.hypot(x, y)) * 64 + 0.5));
    return [a, a, a, 1];
  });
}
/** The net of a goal at `gx`, open towards the pitch: back, roof and sides, hanging a little. s: which goal. */
function netShape(gx, s) {
  const pos = [], uv = [], idx = [], SQUARE = 0.12, half = GOAL_W / 2, hang = (t) => Math.sin(t * Math.PI) * 0.07;
  /** `at` gives a place for two numbers from 0 to 1; the sheet is `w` by `h` metres. */
  const sheet = (w, h, at) => {
    const from = pos.length / 3, n = 8, m = 5;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { pos.push(...at(i / n, j / m)); uv.push((i / n) * w / SQUARE, (j / m) * h / SQUARE); }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const k = from + j * (n + 1) + i; idx.push(k, k + 1, k + n + 2, k, k + n + 2, k + n + 1); }
  };
  sheet(GOAL_W, GOAL_H, (a, b) => [gx + s * (GOAL_DEPTH + hang(a) * Math.sin(b * Math.PI)), b * GOAL_H, (a - 0.5) * GOAL_W]);
  sheet(GOAL_W, GOAL_DEPTH, (a, b) => [gx + s * b * GOAL_DEPTH, GOAL_H - hang(a) * Math.sin(b * Math.PI), (a - 0.5) * GOAL_W]);
  for (const z of [-half, half]) sheet(GOAL_DEPTH, GOAL_H, (a, b) => [gx + s * a * GOAL_DEPTH, b * GOAL_H, z]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// The full pitch, in the stadium of whoever is at home.
function buildStadium(scene, renderer, clubs) {
  const lawnTex = new THREE.CanvasTexture(paintPitch());
  /** Width of the stripes, of the squares across them (0: none), and 1 for rings: every ground has its own pattern. */
  const mowing = (how, to = new THREE.Vector3()) => to.set((HALF_L * 2) / (how === 'wide' ? 10 : 18), how === 'checks' ? (HALF_W * 2 + 6) / 12 : 0, how === 'rings' ? 1 : 0);
  const mown = mowing(clubs[0].ground.mow);
  lawnTex.colorSpace = THREE.SRGBColorSpace;
  lawnTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const pitchMat = new THREE.MeshStandardMaterial({ map: lawnTex, roughness: 0.92, metalness: 0 });
  // Blend a tiled grass-blade texture into the painted pitch for close-up detail
  // (it matters in first person, where the grass fills the bottom of the screen).
  const grass = { grassDetail: { value: grassDetailTexture() }, wear: { value: footfall() }, mown: { value: mown } };
  pitchMat.onBeforeCompile = (shader) => {
    // Each piece goes right after the map, before the ones already there: the last one here comes first.
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb *= 0.55 + 0.9 * gd * (0.75 + 0.5 * gd2);`);
    drawLines(shader, EXT_X * 2, EXT_Z * 2, { half: 0.06, colour: [1, 1, 1], full: true }); // under the blades of grass
    lightGround(shader, EXT_X * 2, EXT_Z * 2, 'worn');
    drawGrass(shader, grass);
  };
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(EXT_X * 2, EXT_Z * 2), pitchMat);
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = true;
  scene.add(pitch);
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), grain(new THREE.MeshStandardMaterial({ color: '#2a3b2a', roughness: 1 }), 3, { grit: 0.35 }));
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
  let dressed = key(clubs), hour = 1;
  let ground = buildGround(...clubs, glow);
  scene.add(ground.group);

  return {
    get extras() { return ground.extras; }, liven() { ground.liven(); },
    /** Move to the home club's ground, with both sets of fans in their colours. */
    setClubs(playing) {
      if (key(playing) === dressed) return;
      dressed = key(playing);
      mowing(playing[0].ground.mow, mown);
      ground.dispose();
      ground = buildGround(...playing, glow);
      scene.add(ground.group);
      ground.setEvening(hour);
    },
    /** k: 0 day to 1 night. */
    setEvening(k) {
      hour = k;
      ground.setEvening(k);
      tone(apron.material.color, k, '#5d7a4c', '#4a5a3c', '#2a3b2a').lerp(white, AIR.snow.value * 0.45);
    },
  };
}

const white = new THREE.Color('#ffffff');

/** Shadows of all that stands on the pitch, the stands around it too (`wide`), or only of what is near the ball. */
export function shadowArea(sun, wide) {
  const c = sun.shadow.camera, r = wide ? 72 : 35;
  Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: wide ? 20 : 125, far: wide ? 360 : 245 }); // the light is about 180 m away
  c.updateProjectionMatrix();
  sun.shadow.bias = -0.04 / (c.far - c.near); sun.shadow.normalBias = 0.03; // 4 cm: more, and shadows start beside the foot
}

/** The scene for the current arena (see setArena in constants.js). */
export function buildWorld(renderer, clubs) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  scene.fog = new THREE.Fog('#000000', 160, 420);

  // Sky dome: stars and a moon at night; sun and drifting clouds by day, more of them in bad weather (see setAir).
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: true, // for the colour of the fog: it is mixed in below
    uniforms: {
      top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, day: { value: 0 }, sunUp: { value: 0 }, cover: { value: 0 }, murk: { value: 0 }, time: { value: 0 },
      fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 1000 },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 top, horizon, sunDir, fogColor; uniform float day, sunUp, cover, murk, time; varying vec3 vP;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float cloud(vec2 p){ return noise(p) * 0.5 + noise(p * 2.1 + 7.0) * 0.27 + noise(p * 4.3 + 3.0) * 0.15 + noise(p * 8.7) * 0.08; }
      void main(){
        vec3 d = normalize(vP);
        float h = clamp(d.y * 1.6, 0.0, 1.0);
        vec3 c = mix(horizon, top, pow(h, 0.6));
        c += vec3(0.020, 0.013, 0.007) * (1.0 - day) * exp(-max(d.y, 0.0) * 9.0); // the town below, at night
        if (d.y > 0.02) {
          float s = max(dot(d, sunDir), 0.0);
          c += vec3(1.0, 0.9, 0.7) * (pow(s, 2500.0) * 6.0 + pow(s, 60.0) * 0.25) * sunUp;
          c = mix(c, vec3(0.75, 0.77, 0.8), smoothstep(0.99984, 0.99989, dot(d, normalize(vec3(0.51, 0.60, -0.61)))) * (1.0 - day) * (1.0 - cover)); // the moon
          vec2 p = d.xz / (d.y + 0.25) * 2.2 + time * 0.006;
          float n = cloud(p), thick = smoothstep(mix(0.5, 0.1, cover), mix(0.78, 0.6, cover), n) * smoothstep(0.02, 0.2, d.y);
          if (thick > 0.0) {
            // A side towards the sun, and one in the shade of the rest of the cloud.
            float lit = clamp(0.62 + (n - cloud(p + sunDir.xz * 0.22)) * 3.0, 0.0, 1.0);
            vec3 bright = mix(vec3(0.88), horizon * 1.15, 1.0 - day), shade1 = mix(vec3(0.5, 0.56, 0.65), horizon * 0.55, 1.0 - day);
            vec3 body = mix(mix(shade1, bright, lit), mix(top, horizon, 0.4 + 0.5 * lit), cover);
            c = mix(c, body, thick * mix(0.35, 0.85, max(day, cover)));
          }
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, murk * (1.0 - smoothstep(0.0, 0.25 + murk, d.y)));
        #ifdef TONE_MAPPING
          gl_FragColor.rgb += ${GRAIN};
        #endif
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

  // Lights: floodlights at night, sunshine by day (levels are set in setAir)
  const hemi = new THREE.HemisphereLight('#bcd3ff', '#28401f', 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffffff', 2.4);
  sun.position.copy(LIGHT.night);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  shadowArea(sun, false);
  scene.add(sun, sun.target);
  // Floodlight fill from the other corners (no shadows, keeps it cheap)
  const fills = [], under1 = contacts(scene, [[45, 45, -30, 0.12], [-45, 45, -30, 0.09], [45, 45, 30, 0.09]]), falling = new Falling(scene, 2000); falling.only(0.6); // see setRich
  for (const [x, z, i] of [[45, -30, 0.7], [-45, -30, 0.5], [45, 30, 0.5]]) {
    const l = new THREE.DirectionalLight('#dfe8ff', i);
    l.position.set(x, 45, z);
    fills.push([l, i]);
    scene.add(l);
  }

  // Everything specific to the venue; each builder returns { setEvening }, and more if it has it.
  const venue = ARENA === 'cage' ? buildCage(scene, glowTexture()) : buildStadium(scene, renderer, clubs);

  marksIn(scene, ARENA === 'cage' ? 'court' : 'grass');

  // Goals
  const postMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 });
  const netMat = new THREE.MeshStandardMaterial({ color: '#eef2f6', alphaMap: netTexture(), roughness: 1, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false });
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
    goal.add(new THREE.Mesh(netShape(gx, s), netMat));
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
    new THREE.MeshStandardMaterial({ ...ballPictures(), roughness: 0.45 }),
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

  for (const m of [ring, landing, marker, meRing, aimDot]) m.material.fog = false; // signs, not things
  const starlight = new THREE.Color('#cfd8ff');
  // What everything reflects a little of: the sky above and the grass below. Only in high.
  const around = new THREE.Scene(), under = new THREE.Mesh(new THREE.CircleGeometry(400, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial());
  under.position.y = -20; around.add(new THREE.Mesh(sky.geometry, skyMat), under);
  let rich = false, now = airAt(1, 'clear'), seen = null, seenAt = 1, stands = false, casts = null;
  const wide = () => stands && now.isSun && now.over < 0.5 && ARENA !== 'cage';
  /** By day the stands and their roofs can throw their shadow on the pitch. */
  function shadows(all = true) {
    if (!all && casts === wide()) return;
    casts = wide(); shadowArea(sun, casts);
    scene.getObjectByName('ground')?.traverse((o) => { if (o.isMesh) o.castShadow = casts && !o.userData.quiet; });
  }
  /** How strong the sky shines, by what is in the reflection and how light it really is now. */
  const bright = (k) => through(k, 1, 0.4, 0.1);
  function levels() {
    scene.environmentIntensity = through(now.k, 0.55, 0.65, 0.9) * Math.min(2, bright(now.k) / bright(seenAt));
    hemi.intensity = through(now.k, 1.3, 1.15, 0.8) * now.sky * (rich ? 0.62 : 1);
  }
  let maker = null;
  function reflect() {
    seen?.dispose(); seen = null; seenAt = now.k;
    if (rich) { maker ||= new THREE.PMREMGenerator(renderer); seen = maker.fromScene(around, 0.03, 0.1, 1000); } else { maker?.dispose(); maker = null; } // kept: its shaders take a moment to compile
    scene.environment = seen?.texture || null;
    levels();
  }
  /** Between a day match (k = 0) and a night match under floodlights (1), in this weather. slowly: a small step during a match, the reflection waits for freshen(). */
  function setAir(k, kind = 'clear', slowly = false) {
    now = airAt(k, kind);
    const { top, horizon, sunDir, day, sunUp, cover, murk } = skyMat.uniforms;
    top.value.copy(now.top); horizon.value.copy(now.low); sunDir.value.copy(now.sun).normalize();
    day.value = 1 - now.night; sunUp.value = now.sunUp; cover.value = now.cover; murk.value = now.murk;
    skyMat.uniforms.fogColor.value.copy(now.fog); // for the reflection, which is made without fog; three.js sets it for the picture itself
    setLight(now, sun, scene.fog, through(k, 3.7, 3.7, 2.9));
    scene.background.copy(now.fog);
    const starry = now.night * (1 - now.cover);
    stars.visible = starry > 0.02; stars.material.color.copy(now.top).lerp(starlight, starry);
    tone(hemi.color, k, '#cfe3ff', '#c9b8c8', '#9fb8f2'); tone(hemi.groundColor, k, '#a09f88', '#7a7260', '#2a3f2a').lerp(white, now.snow * 0.25);
    for (const [l, i] of fills) l.intensity = i * (0.15 + now.lamps * 1.0);
    under1.night = now.night;
    tone(under.material.color, k, '#7d8770', '#59584c', '#1a2a20');
    ballMesh.material.color.set(now.snow ? SNOWBALL : '#ffffff');
    falling.set(now);
    if (slowly) levels(); else reflect();
    venue.setEvening(k);
    shadows(!slowly);
  }
  setAir(1);

  return {
    scene, sun, ballMesh, blob, ring, landing, marker, meRing, aimDot, falling, setAir, skyTime: skyMat.uniforms.time,
    setClubs: venue.setClubs && ((c) => { venue.setClubs(c); shadows(); }),
    setStands(on) { stands = on; shadows(); }, get wide() { return wide(); }, get lightFrom() { return now.from; }, get air() { return now; },
    setRich(on) { if (rich !== on) { rich = on; falling.only(on ? 1 : 0.6); reflect(); } },
    /** Reflect the sky as it is now, if it has changed much: takes a moment, so only when the ball is dead. */
    freshen() { if (!rich || Math.abs(now.k - seenAt) < 0.3) return false; reflect(); return true; },
    /** Once a frame: what moves by itself in the stands. */
    liven() { venue.liven?.(); },
    /** What a small picture can do without. */
    get extras() { return [falling.group, ...(venue.extras || [])]; },
  };
}
