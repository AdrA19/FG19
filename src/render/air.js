// The time of day: what the light and the sky look like now.
import * as THREE from 'three';

/** Towards the sun over the ground, shorter the weaker it is: shared by all shaders that ask for it with lightGround(). */
const sunFlat = { value: new THREE.Vector2() };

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
/** Everything about the light at k (0 day to 1 night), the same for every kind of graphics. */
export function airAt(k) {
  const night = ramp(0.55, 0.7, k), h = mix(HIGH, LOW, Math.min(1, k / 0.55)), isSun = k < 0.55;
  const sun = new THREE.Vector3(-42 / FLAT * Math.cos(h), Math.sin(h), 30 / FLAT * Math.cos(h)).multiplyScalar(FAR);
  const a = {
    k, night, sun, isSun,
    from: isSun ? sun : LIGHT.night, // one light throws the shadows: between sun and floodlights it is off for a moment
    sunUp: 1 - ramp(0.4, 0.55, k), lamps: ramp(0.45, 0.6, k),
    main: isSun ? (1 - 0.45 * ramp(0, 0.4, k)) * (1 - ramp(0.4, 0.55, k)) : night, // of its full strength
    top: tone(new THREE.Color(), k, '#2f7fd0', '#3a4f82', '#02040b'), low: tone(new THREE.Color(), k, '#b4d6ee', '#d99a6c', '#1c2c52'),
    fog: tone(new THREE.Color(), k, '#b4d6ee', '#a98f8c', '#0a1324'), near: through(k, 220, 190, 160), far: through(k, 700, 560, 420), // how things pale far away
  };
  sunFlat.value.set(sun.x, sun.z).normalize().multiplyScalar(a.sunUp);
  return a;
}
/** What the time does to the light that throws the shadows, and to how things pale far away. */
export function setLight(a, sun, fog, strength) {
  sun.color.set(a.isSun ? '#ffedcb' : '#f6f8ff'); if (a.isSun) sun.color.lerp(other.set('#ff9d5c'), ramp(0.05, 0.5, a.k) * 0.7);
  sun.intensity = strength * a.main;
  fog.color.copy(a.fog); fog.near = a.near; fog.far = a.far;
}

/**
 * Low light on flat ground whose picture covers w by d metres. low: how much grass it is.
 * Call it after drawLines() and before what colours the ground, as the piece added last runs first.
 */
export function lightGround(shader, w, d, low = 1) {
  shader.uniforms.sunFlat = sunFlat;
  shader.fragmentShader = `uniform vec2 sunFlat;\n${shader.fragmentShader}`.replace('#include <map_fragment>', `#include <map_fragment>
      {
        // Low over the grass: a little warmer against the sun, deeper with it behind you.
        vec3 eye = normalize(cameraPosition - vec3((vMapUv.x - 0.5) * ${w.toFixed(3)}, 0.0, (0.5 - vMapUv.y) * ${d.toFixed(3)}));
        float slant = 1.0 - clamp(eye.y, 0.0, 1.0); slant *= slant; slant *= slant;
        float against = -dot(normalize(eye.xz + vec2(1e-5)), sunFlat);
        diffuseColor.rgb *= 1.0 + ${low.toFixed(2)} * slant * (against > 0.0 ? 0.10 : 0.07) * against * vec3(1.0, 1.0, 0.6);
      }`);
}
