// Small things about light that several files need: the shade right under people,
// the soft edge of light on skin, darker feet of blocky things, and noise against bands.
import * as THREE from 'three';

/** GLSL: half a step of brightness up or down, different for every pixel, so that a slow change of colour shows no bands. */
export const GRAIN = '(fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0';

/** main.js says who is on the pitch now: PlayerViews. */
export const people = { shown: () => [] };

const MOST = 24, EACH = 6; // people, and dark spots for each: two feet, a body, three floodlights
const clamp01 = (v) => Math.max(0, Math.min(1, v));
/**
 * The shade right under people, where shadow maps are too coarse to show it, and at night the faint
 * shadows from the floodlights that throw no real ones. lamps: [x, y, z, how dark] of each of those.
 * It is worked out right before each picture, from where the bones are in that picture.
 */
export function contacts(scene, lamps) {
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), dark = new THREE.InstancedBufferAttribute(new Float32Array(MOST * EACH), 1);
  dark.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('dark', dark);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, fog: true,
    uniforms: { fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 1000 } },
    vertexShader: `attribute float dark; varying float vDark, vFar; varying vec2 vAt;
      void main(){
        vDark = dark; vAt = uv * 2.0 - 1.0;
        vec4 seen = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vFar = -seen.z; gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: `uniform float fogNear, fogFar; varying float vDark, vFar; varying vec2 vAt;
      void main(){
        float a = vDark * pow(max(0.0, 1.0 - dot(vAt, vAt)), 1.5) * (1.0 - smoothstep(fogNear, fogFar, vFar));
        #ifdef TONE_MAPPING
          a = 1.0 - pow(1.0 - a, 0.4545); // straight to the screen colours are mixed after gamma: this gives the same darkness
        #endif
        gl_FragColor = vec4(0.0, 0.0, 0.0, a);
      }`,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, MOST * EACH), at = mesh.instanceMatrix.array;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false; mesh.renderOrder = -1; mesh.count = 0;
  scene.add(mesh);
  let n = 0;
  /** A soft oval round x, z: `long` metres in the direction dx, dz and `wide` across. */
  const spot = (x, z, dx, dz, long, wide, much) => {
    if (much < 0.01 || n >= MOST * EACH) return;
    const i = n * 16;
    at.fill(0, i, i + 16);
    at[i] = dx * long; at[i + 2] = dz * long; at[i + 5] = 1; at[i + 8] = -dz * wide; at[i + 10] = dx * wide;
    at[i + 12] = x; at[i + 13] = 0.03; at[i + 14] = z; at[i + 15] = 1;
    dark.array[n++] = much;
  };
  const own = { night: 0, mesh };
  scene.onBeforeRender = () => {
    n = 0;
    for (const v of people.shown()) {
      if (!v.root.visible || !v.body.visible || v.root.parent !== scene) continue;
      const { foot0, foot1, hips, chest } = v.bones, [a, b, h, c] = [foot0, foot1, hips, chest].map((o) => o.matrixWorld.elements);
      const fx = Math.cos(v.root.rotation.y), fz = -Math.sin(v.root.rotation.y); // the way they face
      for (const f of [a, b]) spot(f[12] + fx * 0.05, f[14] + fz * 0.05, fx, fz, 0.42, 0.26, 0.5 * clamp01(1 - (f[13] - 0.1) / 0.35));
      // Standing: a round spot. Lying down: as long as they are, and darker.
      const mx = (a[12] + b[12]) / 2, mz = (a[14] + b[14]) / 2, lx = c[12] - mx, lz = c[14] - mz, l = Math.hypot(lx, lz), low = clamp01(1 - (h[13] - 0.2) / 0.75), up = clamp01(1 - (Math.min(a[13], b[13], h[13]) - 0.1) / 0.8);
      const k = l > 0.05 ? 1 / l : 0;
      spot((c[12] + mx) / 2, (c[14] + mz) / 2, k ? lx * k : 1, k ? lz * k : 0, 1.1 + l * 0.8, 1.1 - low * 0.25, (0.22 + low * 0.2) * up);
      if (own.night > 0.01) for (const [x, y, z, much] of lamps) {
        const flat = Math.hypot(x, z), dx = -x / flat, dz = -z / flat, long = Math.max(0.6, c[13] * 1.3 * flat / y);
        spot(mx + dx * (long / 2 - 0.12), mz + dz * (long / 2 - 0.12), dx, dz, long, 0.62, much * own.night * up);
      }
    }
    mesh.count = n;
    if (n) mesh.instanceMatrix.needsUpdate = dark.needsUpdate = true;
  };
  return own;
}

const DIFFUSE = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF', SOFT = THREE.ShaderChunk.lights_physical_pars_fragment.replace(DIFFUSE, `vec3 skinSoft = vec3(0.20, 0.07, 0.04);
	reflectedLight.directDiffuse += directLight.color * saturate( ( dot( geometryNormal, directLight.direction ) + skinSoft ) / ( ( 1.0 + skinSoft ) * ( 1.0 + skinSoft ) ) ) * diffuseBRDF`);
function soften(shader) { shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>', () => SOFT); }
/** Light goes a little way into skin: where it ends, the edge is soft and warm. Not brighter, and no more shine. */
export function softSkin(material) { material.onBeforeCompile = soften; return material; }

/** For onBeforeCompile: blocky things get darker towards the ground they stand on; flat ground stays as it is. */
export function darken(shader) {
  shader.vertexShader = `varying float vHigh;\n${shader.vertexShader}`.replace('#include <project_vertex>', `#include <project_vertex>
    vec4 stands = vec4( transformed, 1.0 );
    #ifdef USE_INSTANCING
      stands = instanceMatrix * stands;
    #endif
    vHigh = ( modelMatrix * stands ).y;`);
  shader.fragmentShader = `varying float vHigh;\n${shader.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
    if ( vHigh > 0.03 ) diffuseColor.rgb *= mix( 0.78, 1.0, smoothstep( 0.0, 0.7, vHigh ) );`);
}
export function lowShade(material) { material.onBeforeCompile = darken; return material; }
