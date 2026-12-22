// Your own hands on the ball, seen through your eyes: for throw-ins.
import * as THREE from 'three';
import { BALL_R } from '../sim/constants.js';

/** A point near the ball's skin: `turn` round from the side facing you, `up` from its middle. */
function on(turn, up, off = 0.012) {
  const r = BALL_R + off;
  return new THREE.Vector3(Math.sin(turn) * Math.cos(up) * r, Math.sin(up) * r, Math.cos(turn) * Math.cos(up) * r);
}
const tube = (points, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 14, r, 8);

export class Hands {
  constructor() {
    this.skin = new THREE.MeshStandardMaterial({ roughness: 0.62 });
    this.root = new THREE.Group();
    this.hold = new THREE.Group(); // turns forward from the shoulders
    this.root.add(this.hold);
    this.ball = new THREE.Mesh();
    const grip = this.grip = new THREE.Group();
    grip.position.set(0, 0.22, -0.52);
    grip.add(this.ball);
    this.hold.add(grip);
    const round = this.round = new THREE.Group(), boxes = this.boxes = new THREE.Group(); // boxes: for the ultra low graphics
    grip.add(round, boxes);
    const add = (geo, to = round) => { const m = new THREE.Mesh(geo, this.skin); m.frustumCulled = false; to.add(m); return m; };
    const tip = (at, r) => add(new THREE.SphereGeometry(r, 10, 8)).position.copy(at);
    for (const s of [-1, 1]) {
      // Fingers fan out up the sides, thumbs behind the ball nearly touching.
      for (let k = 0; k < 4; k++) {
        const end = on(s * (0.66 + k * 0.36), 0.78 - k * 0.2 - (k === 0 ? 0.08 : 0)), r = [0.0125, 0.013, 0.0122, 0.0105][k];
        add(tube([on(s * (0.66 + k * 0.13), -0.3 - k * 0.03, 0.012), on(s * (0.67 + k * 0.2), 0.06 - k * 0.04, 0.02), on(s * (0.67 + k * 0.3), 0.44 - k * 0.13, 0.016), end], r));
        tip(end, r);
      }
      const thumb = on(s * 0.17, 0.02);
      add(tube([on(s * 0.68, -0.52, 0.012), on(s * 0.42, -0.28, 0.02), thumb], 0.0145));
      tip(thumb, 0.0145);
      const palm = add(new THREE.SphereGeometry(0.046, 18, 14));
      palm.position.copy(on(s * 0.8, -0.46, 0.012)); palm.scale.set(1, 1.05, 0.42); palm.lookAt(0, 0, 0);
      const wrist = on(s * 0.86, -0.82, 0.03), elbow = new THREE.Vector3(s * 0.34, -0.66, 0.3);
      const arm = add(new THREE.CylinderGeometry(0.043, 0.026, 1, 14)); // thin end at the wrist
      arm.position.copy(wrist).add(elbow).multiplyScalar(0.5);
      arm.scale.y = wrist.distanceTo(elbow);
      arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), elbow.clone().sub(wrist).normalize());
      tip(wrist, 0.028);
      add(new THREE.BoxGeometry(0.06, 0.2, 0.15), boxes).position.set(s * (BALL_R + 0.03), -0.02, 0.02);
      const block = add(new THREE.BoxGeometry(0.085, 0.62, 0.085), boxes);
      block.position.set(s * (BALL_R + 0.09), -0.4, 0.14); block.rotation.set(-0.45, 0, s * 0.2);
    }
    this.root.visible = false;
    this.thrown = 9; // seconds since the ball left them
  }

  /** holding: the ball is in them right now. */
  update(ballMesh, blocky, camera, holding, skin, dt) {
    if (this.root.parent !== ballMesh.parent) ballMesh.parent.add(this.root); // each arena is a scene of its own
    this.ball.geometry = ballMesh.geometry; this.ball.material = ballMesh.material;
    this.round.visible = !blocky; this.boxes.visible = blocky;
    this.thrown = holding ? 0 : this.thrown + dt;
    const t = Math.min(1, this.thrown / 0.28);
    this.root.visible = t < 1;
    if (!this.root.visible) return;
    this.skin.color.set(skin);
    this.ball.visible = holding;
    this.root.position.copy(camera.position); this.root.quaternion.copy(camera.quaternion);
    this.hold.rotation.x = -t * 1.1; // arms follow the ball forward and down
    this.hold.position.z = -t * 0.12;
  }
  hide() { this.root.visible = false; this.thrown = 9; }
}
