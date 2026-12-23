// Weather and the time of day: what the light, the sky and the ground look like now.
// Only pictures: the ball and the players never notice.
import * as THREE from 'three';

/** Shared by all shaders that ask for them with useAir(). Only airAt() here writes the weather, the light and the time. */
export const AIR = {
  wet: { value: 0 }, snow: { value: 0 }, eve: { value: 0 }, // 0 to 1; eve: 0 day, 1 night
  skyLow: { value: new THREE.Color() }, // the sky low down, for puddles
  sunFlat: { value: new THREE.Vector2() }, // towards the sun over the ground, shorter the weaker it is
  thick: { value: 1 }, // drops, wider in pixel mode or they'd vanish
  dryAt: { value: new THREE.Vector3() }, dryHalf: { value: new THREE.Vector3() }, // no rain in this box: its middle and half its size
};

/** cover: clouds, murk: how far the sky goes into the fog; near and far: of the fog, in metres (none: as on a clear day). */
export const WEATHERS = {
  clear: { cover: 0, murk: 0, wet: 0, snow: 0 },
  rain: { cover: 0.85, murk: 0.35, wet: 1, snow: 0, near: 40, far: 330 },
  fog: { cover: 1, murk: 1, wet: 0.25, snow: 0, near: -10, far: 190 },
  snow: { cover: 0.9, murk: 0.5, wet: 0, snow: 1, near: 10, far: 260 },
};
/** The weather for a match by its seed: mostly clear. Dice of its own, so the match itself stays the same. */
export function weatherOf(seed) {
  const x = (Math.imul((seed | 0) ^ 0x2f6e2b1, 0x9e3779b1) >>> 0) / 2 ** 32;
  return x < 0.72 ? 'clear' : x < 0.86 ? 'rain' : x < 0.93 ? 'fog' : 'snow';
}

export const ramp = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
/** Between a value by day, one at dusk (halfway) and one at night. */
export const through = (k, day, dusk, night) => (k < 0.5 ? mix(day, dusk, k * 2) : mix(dusk, night, k * 2 - 1));
const other = new THREE.Color();
/** The same with colours, into `out`. */
export function tone(out, k, day, dusk, night) { return k < 0.5 ? out.set(day).lerp(other.set(dusk), k * 2) : out.set(dusk).lerp(other.set(night), k * 2 - 1); }

/** Where the light comes from: the sun by day, the brightest floodlights at night. */
export const LIGHT = { day: new THREE.Vector3(-42, 47, 30), night: new THREE.Vector3(-30, 60, 25) };
const FLAT = Math.hypot(42, 30), HIGH = Math.atan2(47, FLAT), LOW = 14 * Math.PI / 180, FAR = LIGHT.day.length();
/** Everything about the light at k (0 day to 1 night) in this weather, the same for every kind of graphics. */
export function airAt(k, kind) {
  const w = WEATHERS[kind] || WEATHERS.clear, night = ramp(0.55, 0.7, k), h = mix(HIGH, LOW, Math.min(1, k / 0.55));
  const sun = new THREE.Vector3(-42 / FLAT * Math.cos(h), Math.sin(h), 30 / FLAT * Math.cos(h)).multiplyScalar(FAR);
  const over = w.cover * (1 - night), isSun = k < 0.55; // clouds don't dim floodlights
  const a = {
    ...w, k, night, over, sun, isSun,
    from: isSun ? sun : LIGHT.night, // one light throws the shadows: between sun and floodlights it is off for a moment
    sunUp: (1 - ramp(0.4, 0.55, k)) * (1 - w.cover), lamps: ramp(0.45, 0.6, k),
    main: (isSun ? (1 - 0.45 * ramp(0, 0.4, k)) * (1 - ramp(0.4, 0.55, k)) : night) * (1 - 0.65 * over), // of its full strength
    shadow: 1 - 0.5 * over, sky: 1 + 0.25 * over,
    top: tone(new THREE.Color(), k, '#2f7fd0', '#3a4f82', '#02040b'), low: tone(new THREE.Color(), k, '#b4d6ee', '#d99a6c', '#1c2c52'),
    fog: tone(new THREE.Color(), k, '#b4d6ee', '#a98f8c', '#0a1324'),
    near: w.near ?? through(k, 220, 190, 160), far: w.far ?? through(k, 700, 560, 420),
  };
  const grey = tone(new THREE.Color(), k, '#a9b3ba', '#6f7077', '#1b222c');
  a.top.lerp(grey, w.cover * 0.8); a.low.lerp(grey, w.cover * 0.85); a.fog.lerp(grey, w.cover);
  AIR.wet.value = w.wet; AIR.snow.value = w.snow; AIR.eve.value = k;
  AIR.skyLow.value.copy(a.low).multiplyScalar(0.8);
  AIR.sunFlat.value.set(sun.x, sun.z).normalize().multiplyScalar(a.sunUp);
  return a;
}
/** What the time and the weather do to the light that throws the shadows and to the fog. */
export function setLight(a, sun, fog, strength) {
  sun.color.set(a.isSun ? '#ffedcb' : '#f6f8ff'); if (a.isSun) sun.color.lerp(other.set('#ff9d5c'), ramp(0.05, 0.5, a.k) * 0.7);
  sun.intensity = strength * a.main; sun.shadow.intensity = a.shadow;
  fog.color.copy(a.fog); fog.near = a.near; fog.far = a.far;
}

const PARS = `uniform float wet, snow, eve; uniform vec3 skyLow; uniform vec2 sunFlat;
float airDice(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float airNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(airDice(i), airDice(i + vec2(1.0, 0.0)), f.x), mix(airDice(i + vec2(0.0, 1.0)), airDice(i + vec2(1.0, 1.0)), f.x), f.y); }
/** Rain and snow on ground of colour c. at: the place in metres, bare: how worn the grass is. Gives back how much of a puddle it is. */
float weathered(inout vec3 c, vec2 at, float bare) {
  float puddle = 0.0;
  if (wet + snow > 0.01) {
    vec2 wide = fwidth(at);
    float dot1 = clamp(max(wide.x, wide.y), 0.0, 1.0), n = airNoise(at * 0.16 + 57.0) * 0.65 + airNoise(at * 0.6 + 91.0) * 0.35;
    float soft = 0.03 + 0.15 * dot1; // no hard edges where they'd flicker, far away
    puddle = smoothstep(0.75 - soft, 0.75 + soft, n + bare * 0.15) * smoothstep(0.4, 1.0, wet);
    c *= (1.0 - 0.25 * wet) * (1.0 - 0.45 * puddle);
    float lies = smoothstep(0.34, 0.56, n + (airNoise(at * 3.0) - 0.5) * 0.25 * (1.0 - dot1) - bare * 0.5);
    c = mix(c, vec3(0.46, 0.50, 0.56), lies * 0.85 * snow);
  }
  return puddle;
}
`;
/** Gives a shader (in onBeforeCompile) the uniforms wet, snow, eve, skyLow, sunFlat and the function weathered(), once. */
export function useAir(shader) {
  if (shader.uniforms.skyLow) return;
  for (const key of ['wet', 'snow', 'eve', 'skyLow', 'sunFlat']) shader.uniforms[key] = AIR[key];
  shader.fragmentShader = PARS + shader.fragmentShader;
}
/**
 * Weather and low light on flat ground whose picture covers w by d metres. `bare`: GLSL for how worn it is; low: how much grass it is.
 * Call it after drawLines() and before what colours the ground, as the piece added last runs first.
 */
export function lightGround(shader, w, d, bare = '0.0', low = 1) {
  useAir(shader);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <map_fragment>', `#include <map_fragment>
      vec3 airAt = vec3((vMapUv.x - 0.5) * ${w.toFixed(3)}, 0.0, (0.5 - vMapUv.y) * ${d.toFixed(3)}), airEye = normalize(cameraPosition - airAt);
      {
        // Low over the grass: a little warmer against the sun, deeper with it behind you.
        float slant = 1.0 - clamp(airEye.y, 0.0, 1.0); slant *= slant; slant *= slant;
        float against = -dot(normalize(airEye.xz + vec2(1e-5)), sunFlat);
        diffuseColor.rgb *= 1.0 + ${low.toFixed(2)} * slant * (against > 0.0 ? 0.10 : 0.07) * against * vec3(1.0, 1.0, 0.6);
      }
      float puddle = weathered(diffuseColor.rgb, airAt.xz, ${bare});`)
    .replace('#include <opaque_fragment>', `
      outgoingLight = mix(outgoingLight, skyLow, puddle * min(0.5, 0.03 + 0.97 * pow(1.0 - clamp(airEye.y, 0.0, 1.0), 5.0)));
      #include <opaque_fragment>`);
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const CORNERS = [-1, -1, 1, -1, 1, 1, -1, 1];
/** n little squares: four corners each, with room for these numbers per corner (name: how many); each(i) fills some in. */
function squares(n, names, each) {
  const g = new THREE.BufferGeometry(), corner = new Float32Array(n * 8), index = new Uint16Array(n * 6);
  const lists = Object.fromEntries(Object.entries(names).map(([name, size]) => [name, new THREE.BufferAttribute(new Float32Array(n * 4 * size), size)]));
  for (let i = 0; i < n; i++) {
    corner.set(CORNERS, i * 8); index.set([0, 1, 2, 0, 2, 3].map((k) => i * 4 + k), i * 6);
    if (each) for (const [name, list] of Object.entries(each(i))) for (let k = 0; k < 4; k++) lists[name].array.set(list, (i * 4 + k) * names[name]);
  }
  for (const name in lists) g.setAttribute(name, lists[name]);
  g.setAttribute('corner', new THREE.BufferAttribute(corner, 2)); g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}
const SHOW = `gl_FragColor = vec4(tint, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>`;
const SPRAY = 160;
/** Rain or snow round the camera, and what flies up from a wet pitch. Both move in the vertex shader. square: no round flakes, for the blocks. */
export class Falling {
  group = new THREE.Group();
  next = 0; time = 0;
  constructor(scene, most, square = false) {
    this.square = square;
    const clock = { value: 0 }, tint = { value: new THREE.Color() }, how = { transparent: true, depthWrite: false, side: THREE.DoubleSide };
    const look = this.look = { clock, tint, wind: { value: new THREE.Vector3(0, -1, 0) }, sway: { value: 0 }, size: { value: new THREE.Vector2() }, much: { value: 0 }, flake: { value: 0 }, thick: AIR.thick, dryAt: AIR.dryAt, dryHalf: AIR.dryHalf };
    const drops = this.drops = new THREE.Mesh(squares(most, { position: 3 }, () => ({ position: [Math.random(), Math.random(), Math.random()] })), new THREE.ShaderMaterial({
      ...how, uniforms: look,
      vertexShader: `attribute vec2 corner; uniform float clock, sway, thick; uniform vec3 wind, dryAt, dryHalf; uniform vec2 size; varying vec2 vAt; varying float vNear;
        void main(){
          vec3 room = vec3(24.0, 14.0, 24.0), at = position * room + wind * clock * (0.85 + 0.3 * fract(position.x * 37.0));
          at.xz += sway * vec2(sin(clock * 1.3 + position.z * 40.0), cos(clock * 1.1 + position.x * 40.0));
          at = cameraPosition + mod(at - cameraPosition, room) - room * 0.5; // the same drops wherever you go, always round you
          vec3 along = normalize(wind), eye = at - cameraPosition, side = cross(along, eye);
          side /= max(length(side), 1e-3);
          vNear = length(eye); vAt = corner;
          bool dry = all(lessThan(abs(at - dryAt), dryHalf)) || at.y < 0.0;
          at += along * corner.y * size.y + side * corner.x * size.x * thick;
          gl_Position = dry ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(at, 1.0);
        }`,
      fragmentShader: `uniform vec3 tint; uniform float much, flake; varying vec2 vAt; varying float vNear;
        void main(){
          float a = much * mix(1.0 - abs(vAt.x) * 0.6, 1.0 - smoothstep(0.5, 1.0, length(vAt)), flake) * smoothstep(0.5, 2.0, vNear);
          ${SHOW}
        }`,
    }));
    const spray = this.spray = new THREE.Mesh(squares(SPRAY, { position: 3, speed: 3, born: 1 }), new THREE.ShaderMaterial({
      ...how, uniforms: { clock, tint, thick: AIR.thick, snow: AIR.snow },
      vertexShader: `attribute vec2 corner; attribute vec3 speed; attribute float born; uniform float clock, thick, snow; varying vec2 vAt; varying float vLeft;
        void main(){
          float age = clock - born, life = 0.6 + 0.5 * snow;
          vec3 at = position + speed * age; at.y -= mix(4.9, 1.6, snow) * age * age;
          vLeft = 1.0 - age / life; vAt = corner;
          vec4 seen = viewMatrix * vec4(at, 1.0);
          seen.xy += corner * mix(0.014, 0.05, snow) * thick * (1.0 + age * 2.0);
          gl_Position = born <= 0.0 || age < 0.0 || age > life || at.y < 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * seen;
        }`,
      fragmentShader: `uniform vec3 tint; varying vec2 vAt; varying float vLeft;
        void main(){
          float a = 0.55 * vLeft * ${square ? '1.0' : '(1.0 - smoothstep(0.5, 1.0, length(vAt)))'};
          ${SHOW}
        }`,
    }));
    this.most = most; this.only(1);
    for (const m of [drops, spray]) { m.frustumCulled = false; m.renderOrder = 4; m.visible = false; this.group.add(m); }
    scene.add(this.group);
  }
  /** Draw this share of the drops. */
  only(share) { this.drops.geometry.setDrawRange(0, Math.round(this.most * share * (calm.matches ? 0.5 : 1)) * 6); }
  /** a: from airAt(). */
  set(a) {
    const { look } = this, snow = a.snow > 0, on = snow || a.wet > 0.5;
    this.drops.visible = this.spray.visible = on;
    if (!on) return;
    if (snow) look.wind.value.set(0.7, -1.5, 0.4); else look.wind.value.set(1.4, -9, 0.8);
    if (snow) look.size.value.set(0.02, 0.02); else look.size.value.set(0.006, 0.22);
    look.sway.value = snow ? 0.35 : 0; look.much.value = snow ? 0.8 : 0.3; look.flake.value = snow && !this.square ? 1 : 0;
    look.tint.value.set(snow ? '#e3e8ee' : '#aeb9c4').multiplyScalar(through(a.k, 0.75, 0.5, 0.4)); // grey: not lighter than what is around it
  }
  /** time: seconds of movement drawn so far. */
  tick(time) { this.look.clock.value = this.time = time; }
  /** Water or snow flies up at x, z from someone who moves at vx, vz. */
  splash(x, z, vx, vz, n) {
    if (!this.spray.visible || this.time <= 0) return;
    const { position, speed, born } = this.spray.geometry.attributes, spread = () => (Math.random() - 0.5) * 2.4;
    for (; n > 0; n--) {
      const i = this.next; this.next = (i + 1) % SPRAY;
      const at = [x + spread() * 0.12, 0.04, z + spread() * 0.12], v = [vx * 0.45 + spread(), 0.8 + Math.random() * 1.7, vz * 0.45 + spread()];
      for (let k = i * 4; k < i * 4 + 4; k++) { position.setXYZ(k, ...at); speed.setXYZ(k, ...v); born.setX(k, this.time); }
    }
    position.needsUpdate = speed.needsUpdate = born.needsUpdate = true;
  }
}
/** The ball and the lines are orange in snow, as they'd be hard to see. */
export const SNOWBALL = '#ff9a4d';
