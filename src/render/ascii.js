// ASCII mode: the picture written in characters. The scene is drawn small, a few dots for each
// character; this turns them into one letter each, in their colour: thick ones where it is
// bright, and strokes along the edges of things. Behind the letters is the picture itself, soft
// and darker, so that colours run on from one to the next.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const SOME = '.\'`,:-~;!=+ilv?rczLCtJ7YaoXU5mkbZOQ08#%&B@$', EDGES = '|-/\\', COUNT = SOME.length + EDGES.length;
/** From thin to thick, by how much of its box each one really covers. */
function sorted() {
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), covers = {};
  c.width = 24; c.height = 40; g.font = '700 36px "JetBrains Mono", "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const ch of SOME) { g.fillStyle = '#000'; g.fillRect(0, 0, 24, 40); g.fillStyle = '#fff'; g.fillText(ch, 12, 21); covers[ch] = g.getImageData(0, 0, 24, 40).data.reduce((s, v, i) => (i % 4 ? s : s + v), 0); }
  return [...SOME].sort((a, b) => covers[a] - covers[b]).join('');
}
const ACROSS = 2, DOWN = 3; // dots for each character

export class AsciiPass extends ShaderPass {
  constructor() {
    super({
      uniforms: { tDiffuse: { value: null }, glyphs: { value: null }, cell: { value: new THREE.Vector2(6, 11) }, size: { value: new THREE.Vector2(1, 1) }, origin: { value: new THREE.Vector2() }, plain: { value: 0 } },
      vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse, glyphs; uniform vec2 cell, size, origin; uniform float plain;
        float light(vec3 c){ return dot(c, vec3(0.3, 0.59, 0.11)); }
        vec3 at(vec2 p){ vec3 c = texture2D(tDiffuse, p * cell / size).rgb; return plain > 0.5 ? pow(clamp(c, 0.0, 1.0), vec3(0.45)) : c; }
        void main(){
          vec2 p = gl_FragCoord.xy - origin, id = floor(p / cell), dot_ = floor(p - id * cell);
          vec3 a = at(id + vec2(0.25, 0.75)), b = at(id + vec2(0.75, 0.75)), c = at(id + vec2(0.25, 0.25)), d = at(id + vec2(0.75, 0.25)), m = (a + b + c + d) * 0.25;
          float la = light(a), lb = light(b), lc = light(c), ld = light(d);
          vec2 g = vec2(lb + ld - la - lc, la + lb - lc - ld) * 0.5, s = abs(g);
          float n = clamp(floor(pow(light(m), 0.75) * ${SOME.length}.0), 0.0, ${SOME.length - 1}.0);
          if (length(g) > 0.13) n = ${SOME.length}.0 + (s.x > 2.4 * s.y ? 0.0 : s.y > 2.4 * s.x ? 1.0 : g.x * g.y > 0.0 ? 3.0 : 2.0);
          float ink = texture2D(glyphs, vec2((n * cell.x + dot_.x + 0.5) / (${COUNT}.0 * cell.x), (dot_.y + 0.5) / cell.y)).r;
          vec3 back = at(p / cell);
          gl_FragColor = vec4(mix(back * 0.55, clamp(m * 1.35 + 0.06, 0.0, 1.0), ink), 1.0);
        }`,
    });
    this.page = document.createElement('canvas');
    this.made = '';
  }

  /** For a picture w by h, with letters `high` tall, all in the canvas's own pixels. Returns how big the scene has to be drawn. */
  fit(w, h, high) {
    const u = this.uniforms, wide = Math.max(4, Math.round(high * 0.56)), cols = Math.ceil(w / wide), rows = Math.ceil(h / high);
    u.cell.value.set(wide, high); u.size.value.set(cols * wide, rows * high);
    this.letters(wide, high);
    return [cols * ACROSS, rows * DOWN];
  }
  /** All the characters next to each other, drawn exactly as big as they are used. */
  letters(wide, high, again = false) {
    if (this.made === `${wide} ${high}` && !again) return;
    this.made = `${wide} ${high}`;
    const c = this.page, g = c.getContext('2d', { willReadFrequently: true }), all = sorted() + EDGES;
    c.width = wide * COUNT; c.height = high;
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, high);
    g.fillStyle = '#fff'; g.font = `700 ${Math.round(high * 0.92)}px "JetBrains Mono", "Courier New", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
    [...all].forEach((ch, i) => { g.save(); g.beginPath(); g.rect(i * wide, 0, wide, high); g.clip(); g.fillText(ch, (i + 0.5) * wide, high * 0.53); g.restore(); });
    this.uniforms.glyphs.value?.dispose();
    const t = this.uniforms.glyphs.value = new THREE.CanvasTexture(c);
    t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false;
  }

  /** A second, small picture in a corner of the screen, in the same letters. x, y, w, h: canvas pixels, from the bottom left. */
  inset(renderer, scene, camera, x, y, w, h) {
    const u = this.uniforms, { x: wide, y: high } = u.cell.value, cols = Math.ceil(w / wide), rows = Math.ceil(h / high), ratio = renderer.getPixelRatio();
    const t = this.small ||= new THREE.WebGLRenderTarget(1, 1, { samples: 4 }), kept = [u.tDiffuse.value, u.size.value.x, u.size.value.y];
    t.setSize(cols * ACROSS, rows * DOWN);
    renderer.setRenderTarget(t); renderer.clear(); renderer.render(scene, camera); renderer.setRenderTarget(null);
    renderer.setScissorTest(true); renderer.setScissor(x / ratio, y / ratio, w / ratio, h / ratio);
    u.tDiffuse.value = t.texture; u.size.value.set(cols * wide, rows * high); u.origin.value.set(Math.round(x), Math.round(y)); u.plain.value = 1;
    this._fsQuad.material = this.material; this._fsQuad.render(renderer);
    renderer.setScissorTest(false);
    [u.tDiffuse.value] = kept; u.size.value.set(kept[1], kept[2]); u.origin.value.set(0, 0); u.plain.value = 0;
  }
}
