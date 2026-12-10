// Little effects: paint bursts, confetti, scan rings, capture bubbles, beams.
import * as THREE from 'three';
import { softDot } from './textures.js';

const MAX = 900;
export class FX {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group);
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 3); this.col = new Float32Array(MAX * 3);
    this.vel = new Float32Array(MAX * 3); this.life = new Float32Array(MAX); this.max = new Float32Array(MAX);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setDrawRange(0, MAX);
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.13, vertexColors: true, map: softDot(32), transparent: true, depthWrite: false, alphaTest: 0.05 }));
    this.points.frustumCulled = false;
    for (let i = 0; i < MAX; i++) this.pos[i * 3 + 1] = -999;
    this.group.add(this.points);
    this.next = 0;
    this.items = [];
  }

  spawn(p, rgb, v, life) {
    const i = this.next; this.next = (this.next + 1) % MAX;
    this.pos.set([p.x, p.y, p.z], i * 3); this.vel.set(v, i * 3);
    const c = new THREE.Color(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255).convertSRGBToLinear();
    this.col.set([c.r, c.g, c.b], i * 3);
    this.life[i] = life; this.max[i] = life;
  }

  burstAt(p, rgb, n = 12, speed = 2.2) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, u = Math.random();
      this.spawn(p, rgb, [Math.cos(a) * speed * u, 1 + Math.random() * speed, Math.sin(a) * speed * u], 0.5 + Math.random() * 0.5);
    }
  }

  confetti(p, n = 50) {
    const cols = [[255, 79, 139], [255, 200, 61], [91, 217, 106], [63, 184, 245], [155, 108, 255]];
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, u = 0.5 + Math.random();
      this.spawn(p, cols[k % cols.length], [Math.cos(a) * 2.2 * u, 2 + Math.random() * 3.5, Math.sin(a) * 2.2 * u], 0.9 + Math.random() * 0.7);
    }
  }

  ring(p, color = '#5ff2ff', maxR = 4, dur = 0.9) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2; m.position.copy(p); m.position.y += 0.05;
    this.group.add(m);
    this.items.push({ kind: 'ring', m, t: 0, dur, maxR });
  }

  beam(a, b, color = '#ff3b5c', dur = 0.6) {
    const len = a.distanceTo(b);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 8, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().subVectors(b, a).normalize());
    this.group.add(m);
    this.items.push({ kind: 'fade', m, t: 0, dur });
  }

  bubble(target) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.75, 32, 20), new THREE.MeshStandardMaterial({ color: '#bfefff', transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.1, depthWrite: false }));
    m.position.copy(target.position); m.position.y += 0.5; m.scale.setScalar(0.01);
    this.group.add(m);
    const it = { kind: 'bubble', m, t: 0, dur: 1.8, target, y0: target.position.y };
    this.items.push(it);
    return it;
  }

  update(dt) {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const o = i * 3;
      this.vel[o + 1] -= 7 * dt;
      this.pos[o] += this.vel[o] * dt; this.pos[o + 1] += this.vel[o + 1] * dt; this.pos[o + 2] += this.vel[o + 2] * dt;
      if (this.pos[o + 1] < 0.02) { this.pos[o + 1] = 0.02; this.vel[o] *= 0.6; this.vel[o + 2] *= 0.6; this.vel[o + 1] *= -0.3; }
      if (this.life[i] <= 0) this.pos[o + 1] = -999;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
    this.items = this.items.filter(it => {
      it.t += dt; const k = it.t / it.dur;
      if (it.kind === 'ring') { const r = 0.2 + k * it.maxR; it.m.scale.setScalar(r); it.m.material.opacity = 0.8 * (1 - k); }
      if (it.kind === 'fade') it.m.material.opacity = 0.9 * (1 - k);
      if (it.kind === 'bubble') {
        const grow = Math.min(1, it.t / 0.25);
        it.m.scale.setScalar(grow * (1 + Math.sin(it.t * 8) * 0.03));
        const lift = Math.max(0, it.t - 0.45) * 1.6;
        it.target.position.y = it.y0 + lift;
        it.m.position.set(it.target.position.x, it.target.position.y + 0.5, it.target.position.z);
        if (k >= 1) { this.confetti(it.m.position, 30); it.target.visible = false; }
      }
      if (k >= 1) { this.group.remove(it.m); it.m.geometry.dispose(); it.m.material.dispose(); return false; }
      return true;
    });
  }

  clear() {
    for (const it of this.items) { this.group.remove(it.m); it.m.geometry.dispose(); it.m.material.dispose(); }
    this.items = [];
    this.life.fill(0); for (let i = 0; i < MAX; i++) this.pos[i * 3 + 1] = -999;
  }
}
