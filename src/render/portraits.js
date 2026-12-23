// Head-and-shoulders pictures of the players for their cards, taken of the same
// models that play. They are drawn a few a frame in a corner of the game's own
// canvas, just before the match is drawn over it.
import * as THREE from 'three';
import { PlayerView } from './players.js';
import { squadNames, squadNumbers } from '../sim/teams.js';
import { FACES } from '../sim/squads.js';

const SIZE = 192;
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

export class Portraits {
  constructor(renderer) {
    this.renderer = renderer;
    this.done = new Map(); // key: picture as a data URL
    this.jobs = new Map();
    this.scene = new THREE.Scene();
    const key = new THREE.DirectionalLight('#fff3e0', 2.6), rim = new THREE.DirectionalLight('#cfe0ff', 1.6);
    key.position.set(3, 3, 1.6); rim.position.set(-2, 2, -3);
    this.scene.add(new THREE.HemisphereLight('#eaf2ff', '#b5a898', 2.1), key, rim);
    this.camera = new THREE.PerspectiveCamera(11.2, 1, 0.1, 20);
    [this.canvas, this.back] = [SIZE, 64].map((n) => { const c = document.createElement('canvas'); c.width = c.height = n; return c; });
    this.scene.background = new THREE.CanvasTexture(this.back);
    this.scene.background.colorSpace = THREE.SRGBColorSpace;
  }

  /** An <img> of someone (a Player, or an entry of the bench). It fills in by itself. */
  html(p, club, blocks) {
    const keeper = (p.role || p.natural) === 'GK', key = [club.id, p.squad, keeper ? club.gk : club.shirt, club.look || '', blocks || '', ...Object.values(FACES.get(p.squad) || {})].join(); // the look: another career has other people with the same ids
    if (!this.done.has(key) && !this.jobs.has(key)) this.jobs.set(key, { club, blocks, who: { team: 0, index: -1, role: keeper ? 'GK' : 'MID', number: p.number, squad: p.squad, name: p.name, yaw: 0 } });
    return `<img class="face" data-face="${key}" src="${this.done.get(key) || BLANK}" alt="" draggable="false">`;
  }

  /** An <img> of everything a club wears: front, back, the away kit if it has its own, and the keeper. */
  wardrobe(club, blocks) {
    const key = ['kits', club.id, club.look || '', blocks || ''].join();
    if (!this.done.has(key) && !this.jobs.has(key)) this.jobs.set(key, { club, blocks, all: true });
    return `<img class="wardrobe" data-face="${key}" src="${this.done.get(key) || BLANK}" alt="${club.name}: the kits" draggable="false">`;
  }

  /** An <img> of one player from head to toe, front and back. */
  figure(p, club, blocks) {
    const key = ['figure', club.id, p.squad, club.look || '', blocks || ''].join();
    if (!this.done.has(key) && !this.jobs.has(key)) this.jobs.set(key, { club, blocks, all: true, who: { team: 0, index: -1, role: p.role, number: p.number, squad: p.squad, name: p.name, yaw: 0 } });
    return `<img class="figure" data-face="${key}" src="${this.done.get(key) || BLANK}" alt="${p.name}, front and back" draggable="false">`;
  }

  /** Take the next `n` pictures. Whatever is drawn next must cover the whole canvas. */
  work(n) {
    for (const [key, job] of this.jobs) {
      if (n-- <= 0) return;
      this.jobs.delete(key);
      if (this.done.size > 150) this.done.clear();
      const url = job.all ? this.takeAll(job) : this.take(job);
      this.done.set(key, url);
      for (const img of document.querySelectorAll(`img[data-face="${key}"]`)) img.src = url;
    }
  }

  takeAll({ club, blocks, who: one }) {
    const { renderer: r, scene } = this, el = r.domElement, names = squadNames(club.id);
    const who = (squad, role) => ({ team: 0, index: -1, role, number: squadNumbers(club.id)[squad], squad, name: names[squad], yaw: 0 });
    const shots = one ? [[club, one, 0.25], [club, one, Math.PI]] : [[club, who(9, 'FWD'), 0], [club, who(9, 'FWD'), Math.PI], ...(club.away ? [[{ ...club, ...club.away }, who(7, 'MID'), 0]] : []), [club, who(0, 'GK'), 0]];
    const views = shots.map(([c, p, turn], i) => {
      const v = new PlayerView(p, c, scene, blocks);
      v.label.visible = false; v.root.scale.setScalar(1); // all the same size, to compare the kits
      v.root.rotation.y = turn; v.root.position.set(0, 0, (shots.length - 1) / 2 * 0.95 - i * 0.95);
      return v;
    });
    const w = shots.length * 0.95, h = 2.1, back = scene.background, camera = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.1, 20);
    camera.position.set(5, 0.98, 0); camera.lookAt(0, 0.98, 0);
    scene.background = new THREE.Color('#5d5d58');
    const k = Math.min(300, el.width / w, el.height / h), W = Math.floor(w * k), H = Math.floor(h * k), ratio = r.getPixelRatio();
    r.setRenderTarget(null);
    r.setScissorTest(true); r.setScissor(0, 0, W / ratio, H / ratio); r.setViewport(0, 0, W / ratio, H / ratio);
    r.render(scene, camera);
    r.setScissorTest(false); r.setViewport(0, 0, innerWidth, innerHeight);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    c.getContext('2d').drawImage(el, 0, el.height - H, W, H, 0, 0, W, H);
    scene.background = back;
    this.drop(views);
    return c.toDataURL('image/jpeg', 0.92);
  }

  /** The last picture's materials stay until the next one is taken, and so do the shader programs both need. */
  drop(views) {
    for (const m of this.old || []) m.dispose();
    this.old = views.flatMap((v) => v.drop());
  }

  take({ who, club, blocks }) {
    const { renderer: r, scene, camera } = this, el = r.domElement;
    const g = this.back.getContext('2d'), fade = g.createRadialGradient(32, 26, 4, 32, 32, 46);
    fade.addColorStop(0, '#ffffff'); fade.addColorStop(1, '#5d5d58');
    g.globalCompositeOperation = 'source-over'; g.fillStyle = who.role === 'GK' ? club.gk : club.shirt; g.fillRect(0, 0, 64, 64);
    g.fillStyle = 'rgba(25,25,25,0.35)'; g.fillRect(0, 0, 64, 64);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = fade; g.fillRect(0, 0, 64, 64);
    scene.background.needsUpdate = true;

    const view = new PlayerView(who, club, scene, blocks);
    view.label.visible = false;
    view.root.rotation.y = -0.28; view.bones.neck.rotation.y = 0.1;
    view.root.updateMatrixWorld(true);
    const y = view.bones.head.getWorldPosition(new THREE.Vector3()).y - 0.045;
    camera.position.set(2.3, y + 0.04, 0); camera.lookAt(0, y, 0);

    const ratio = r.getPixelRatio(), px = Math.min(SIZE, el.width, el.height);
    r.setRenderTarget(null);
    r.setScissorTest(true); r.setScissor(0, 0, px / ratio, px / ratio); r.setViewport(0, 0, px / ratio, px / ratio);
    r.render(scene, camera);
    r.setScissorTest(false); r.setViewport(0, 0, innerWidth, innerHeight);
    const out = this.canvas.getContext('2d');
    out.imageSmoothingEnabled = px === SIZE;
    out.drawImage(el, 0, el.height - px, px, px, 0, 0, SIZE, SIZE);

    this.drop([view]);
    return this.canvas.toDataURL('image/jpeg', 0.9);
  }
}
