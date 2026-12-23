// The shaders you can turn on, besides the shadows of the stands (world.js): soft
// shade where things meet (under players, in corners and folds), sunbeams through the stands by day, and richer colours.
// It works on the finished picture and how far away everything in it is.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const SHADER = {
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, dot1: { value: new THREE.Vector2() }, half2: { value: new THREE.Vector2() }, near: { value: 0.05 }, far: { value: 600 }, sun: { value: new THREE.Vector3() }, day: { value: 1 }, sway: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse, tDepth; uniform vec2 dot1, half2; uniform vec3 sun; uniform float near, far, day, sway; varying vec2 vUv;
    float away(vec2 uv){ float d = texture2D(tDepth, uv).x; return near * far / (far - d * (far - near)); }
    vec3 at(vec2 uv){ float z = away(uv); return vec3((uv * 2.0 - 1.0) * half2 * z, -z); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb, p = at(vUv);
      float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      grain = mix(0.5, grain, sway); // in pixel mode it would flicker in big squares
      // Shade: how much of what is close by sticks out in front of this surface.
      float shut = 0.0;
      if (-p.z > 0.6 && -p.z < 90.0) {
        vec3 r = at(vUv + vec2(dot1.x, 0.0)) - p, l = p - at(vUv - vec2(dot1.x, 0.0)), u = at(vUv + vec2(0.0, dot1.y)) - p, d = p - at(vUv - vec2(0.0, dot1.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
        vec2 reach = min(vec2(0.25), 0.25 / (-p.z * half2));
        for (int i = 0; i < 10; i++) {
          float k = (float(i) + grain) / 10.0, a = float(i) * 2.39996 + grain * 6.2832;
          vec3 v = at(vUv + vec2(cos(a), sin(a)) * sqrt(k) * reach) - p;
          float far1 = length(v);
          shut += max(0.0, dot(n, v) / (far1 + 1e-4) - 0.12) * smoothstep(0.9, 0.25, far1);
        }
        shut = min(0.8, shut * 0.23) * smoothstep(90.0, 45.0, -p.z);
      }
      // The grain evens out between a pixel and the ones next to it, on the same surface; and in full sun there is less of this shade.
      vec2 odd = mod(floor(gl_FragCoord.xy), 2.0) - 0.5;
      float same = step(fwidth(p.z), 0.1), across = dFdx(shut) * same;
      shut -= across * odd.x;
      shut -= dFdy(shut) * same * odd.y;
      c *= 1.0 - clamp(shut, 0.0, 0.8) * mix(1.0, 0.6, smoothstep(0.1, 0.6, dot(c, vec3(0.2126, 0.7152, 0.0722))));
      // Sunbeams: light that reaches this spot past everything between it and the sun.
      if (sun.z > 0.0) {
        vec2 to = (sun.xy - vUv) / 12.0;
        float light = 0.0, k = 1.0;
        for (int i = 0; i < 12; i++) {
          vec2 q = vUv + to * (float(i) + grain);
          if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) { light += k * 0.5; k *= 0.89; continue; }
          light += step(0.99999, texture2D(tDepth, q).x) * k; k *= 0.89;
        }
        vec2 off = (vUv - sun.xy) * vec2(half2.x / half2.y, 1.0);
        c += vec3(1.0, 0.82, 0.55) * max(0.0, light / 6.8 - 0.15) * sun.z * 0.1 * exp(-dot(off, off) * 2.2);
      }
      // Colours: fuller, deeper, warm where it is light and cool where it is dark; darker towards the corners.
      float g = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = max(vec3(0.0), mix(vec3(g), c, 1.08));
      c = 0.2 * pow(c / 0.2, vec3(1.05));
      c *= mix(mix(vec3(0.9, 0.98, 1.14), vec3(0.94, 0.99, 1.08), day), mix(vec3(1.05, 1.0, 0.95), vec3(1.07, 1.01, 0.92), day), smoothstep(0.02, 0.6, g));
      vec2 e = vUv - 0.5;
      gl_FragColor = vec4(c * (1.0 - 0.35 * dot(e, e)) * 0.92, 1.0);
    }`,
};

const v = new THREE.Vector3(), f = new THREE.Vector3();
export class Shade extends ShaderPass {
  constructor() { super(SHADER); this.camera = null; this.sun = null; this.day = 1; this.sunUp = 1; this.still = false; }
  render(renderer, write, read, ...rest) {
    const u = this.uniforms, cam = this.camera, m = cam.projectionMatrix.elements;
    u.tDepth.value = read.depthTexture;
    u.dot1.value.set(1 / read.width, 1 / read.height); u.half2.value.set(1 / m[0], 1 / m[5]);
    u.near.value = cam.near; u.far.value = cam.far; u.day.value = this.day; u.sway.value = this.still ? 0 : 1;
    // Where the sun is on the screen, and how much you are looking its way.
    const ahead = cam.getWorldDirection(f).dot(v.copy(this.sun.position).normalize());
    v.multiplyScalar(400).add(cam.position).project(cam);
    u.sun.value.set(v.x / 2 + 0.5, v.y / 2 + 0.5, THREE.MathUtils.smoothstep(ahead, 0.1, 0.6) * this.sunUp);
    super.render(renderer, write, read, ...rest);
  }
}
