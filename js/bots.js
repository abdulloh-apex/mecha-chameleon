// Bot chameleons: walk to a hiding spot, strike a pose, then paint themselves
// to match what a seeker would see behind them.
import * as THREE from 'three';
import { Chameleon } from './chameleon.js';

export const BOT_NAMES = ['Mochi', 'Pickle', 'Kiwi', 'Zuzu', 'Taro', 'Bean', 'Pip', 'Noodle', 'Olive', 'Sprout'];

export class BotHider {
  constructor({ name, seed, quality, stage, spot }) {
    this.cham = new Chameleon({ name, seed });
    this.cham.bot = this;
    this.name = name; this.quality = quality; this.stage = stage; this.spot = spot;
    this.state = 'walk'; this.path = []; this.hop = null; this.paintT = 0;
    this.speed = 2.4 + Math.random() * 0.5;
  }
  get root() { return this.cham.root; }

  planRoute(from) {
    const s = this.spot; const st = this.stage;
    this.cham.root.position.set(from.x, 0, from.z);
    let approach = { x: s.x, z: s.z };
    if (s.y > 0.02) {
      // stand next to the raised spot first, then hop up
      let best = null, bd = Infinity;
      for (let a = 0; a < 16; a++) for (const rr of [0.9, 1.3, 1.8, 2.4]) {
        const x = s.x + Math.cos(a / 16 * Math.PI * 2) * rr, z = s.z + Math.sin(a / 16 * Math.PI * 2) * rr;
        if (!st.isFree(x, z, 0.4, 0, 1.0)) continue;
        if (st.groundAt(x, z, 0.4, 0.05) > 0.05) continue;
        const d = Math.hypot(x - from.x, z - from.z) * 0.2 + rr;
        if (d < bd) { bd = d; best = { x, z }; }
      }
      approach = best || approach;
    }
    this.approach = approach;
    this.path = st.findPath(from.x, from.z, approach.x, approach.z);
  }

  poseForSpot() {
    const s = this.spot; const r = Math.random();
    if (s.kind === 'wall') return r < 0.5 ? 'wall' : r < 0.8 ? 'ball' : 'stand';
    if (s.kind === 'floor') return r < 0.7 ? 'flat' : 'ball';
    return r < 0.55 ? 'ball' : 'flat';
  }

  settle() {
    const s = this.spot; const root = this.cham.root;
    root.position.set(s.x, s.y, s.z);
    const pose = this.poseForSpot();
    this.cham.setPose(pose);
    if (s.against) {
      const [ax, az] = s.against;
      // face away from the surface; the wall pose climbs onto it instead
      root.rotation.y = pose === 'wall' ? Math.atan2(ax, az) : Math.atan2(-ax, -az);
    } else root.rotation.y = Math.random() * Math.PI * 2;
  }

  // where a seeker would most likely look from
  viewPoint() {
    const s = this.spot; const st = this.stage;
    let dir;
    if (s.against) dir = new THREE.Vector2(-s.against[0], -s.against[1]);
    else dir = new THREE.Vector2(-s.x, -s.z).normalize().add(new THREE.Vector2(Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.8)).normalize();
    for (let d = 5.5; d > 1.6; d -= 0.5) {
      const x = s.x + dir.x * d, z = s.z + dir.y * d;
      if (st.isFree(x, z, 0.3, 0, 1.6)) return new THREE.Vector3(x, 1.25, z);
    }
    return new THREE.Vector3(s.x + dir.x * 2, 1.25, s.z + dir.y * 2);
  }

  // produce target colors (does not apply them)
  bake(vision, stageGroup, hideRoots) {
    const cham = this.cham; cham.root.updateMatrixWorld(true);
    const box = cham.getBounds(); this.viewCenter = box.getCenter(new THREE.Vector3());
    const q = this.quality;
    const size = Math.round(14 + q * 34);
    this.view = this.viewPoint();
    const cap = vision.captureCamo(cham, this.view, size, hideRoots, 1.3);
    return cham.projectColors(cap.pixels, cap.w, cap.h, cap.camera, { noise: (1 - q) * 60, avgMix: (1 - q) * 0.25, seed: Math.random() * 50 });
  }

  update(dt, game) {
    const cham = this.cham; const root = cham.root;
    let moving = false;
    if (this.state === 'walk') {
      const t = this.path[0];
      if (!t) { this.state = this.spot.y > 0.02 ? 'hop' : 'arrive'; this.hopT = 0; this.hopFrom = root.position.clone(); }
      else {
        const dx = t.x - root.position.x, dz = t.z - root.position.z; const d = Math.hypot(dx, dz);
        if (d < 0.2) this.path.shift();
        else {
          const step = Math.min(d, this.speed * dt);
          root.position.x += dx / d * step; root.position.z += dz / d * step;
          const yaw = Math.atan2(dx, dz); let dy = yaw - root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          root.rotation.y += dy * Math.min(1, dt * 10);
          moving = true;
        }
      }
    } else if (this.state === 'hop') {
      this.hopT += dt / 0.55;
      const t = Math.min(1, this.hopT); const s = this.spot;
      root.position.x = this.hopFrom.x + (s.x - this.hopFrom.x) * t;
      root.position.z = this.hopFrom.z + (s.z - this.hopFrom.z) * t;
      root.position.y = this.hopFrom.y + (s.y - this.hopFrom.y) * t + Math.sin(t * Math.PI) * 1.0;
      if (t >= 1) this.state = 'arrive';
    } else if (this.state === 'arrive') {
      this.settle();
      this.state = 'posing'; this.paintT = 0.45;
    } else if (this.state === 'posing') {
      this.paintT -= dt;
      if (this.paintT <= 0) {
        cham.update(1, { frozen: true }); // snap pose so the bake sees the final shape
        this.from = cham.snapshot();
        this.to = this.bake(game.vision, game.stage.group, game.hideFromCapture());
        this.state = 'painting'; this.paintT = 0;
        game.fx.burstAt(root.position.clone().add(new THREE.Vector3(0, 0.5, 0)), cham.averageColor(), 10);
      }
    } else if (this.state === 'painting') {
      this.paintT += dt / 2.2;
      cham.revealColors(this.from, this.to, Math.min(1, this.paintT));
      if (this.paintT >= 1) { this.state = 'hidden'; cham.eyesClosed = true; }
    }
    this.movingRecently = moving || this.state === 'hop';
    cham.movingRecently = this.movingRecently;
    cham.update(dt, { moving, speed: this.speed, frozen: this.state === 'hidden' });
  }

  // instant version for seek mode
  hideNow(game) {
    this.settle();
    this.cham.update(1, { frozen: true });
    this.cham.applyColors(this.bake(game.vision, game.stage.group, game.hideFromCapture()));
    this.state = 'hidden'; this.cham.eyesClosed = true;
  }

  finishNow(game) {
    if (this.state === 'hidden' || this.state === 'caught') return;
    if (this.state === 'painting') { this.cham.applyColors(this.to); }
    else this.hideNow(game);
    this.state = 'hidden'; this.cham.eyesClosed = true;
  }
}
