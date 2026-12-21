// Minimal 3D vector used by the simulation (kept independent of the renderer
// so the whole match can run headless in Node for tests).
export class V3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  clone() { return new V3(this.x, this.y, this.z); }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  scale(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  addScaled(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  len() { return Math.hypot(this.x, this.y, this.z); }
  lenXZ() { return Math.hypot(this.x, this.z); }
  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
  normalize() { const l = this.len(); if (l > 1e-9) this.scale(1 / l); return this; }
  normalizeXZ() { this.y = 0; return this.normalize(); }
  cross(v) {
    const { x, y, z } = this;
    this.x = y * v.z - z * v.y;
    this.y = z * v.x - x * v.z;
    this.z = x * v.y - y * v.x;
    return this;
  }
  distXZ(v) { return Math.hypot(this.x - v.x, this.z - v.z); }
  dist(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
  isFinite() { return Number.isFinite(this.x) && Number.isFinite(this.y) && Number.isFinite(this.z); }
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const angleDiff = (a, b) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};
// Yaw convention: facing angle 0 points along +x, angle increases toward +z.
export const dirFromYaw = (yaw, out = new V3()) => out.set(Math.cos(yaw), 0, Math.sin(yaw));
export const yawOf = (x, z) => Math.atan2(z, x);

// Seedable RNG so headless tests are reproducible.
export function makeRng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
