// The chameleon: a cute character whose every body part carries its own
// paintable texture. Painting works in 3D: a brush dab colors every texel
// within a radius of the hit point, so strokes flow across seams and parts.
import * as THREE from 'three';

const BASE = [240, 240, 238];

// ---------- small value noise ----------
function hash3(x, y, z) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const s = t => t * t * (3 - 2 * t);
  const u = s(xf), v = s(yf), w = s(zf);
  const l = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v),
    l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w);
}

function mergeGeos(list) {
  const pos = [], nor = [], uv = [], idx = []; let off = 0;
  for (const g of list) {
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(u.getX(i), u.getY(i)); }
    const ix = g.index; for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + off);
    off += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}

// ---------- one paintable mesh ----------
class PaintPart {
  constructor(name, geometry, size, owner) {
    this.name = name; this.owner = owner;
    this.w = size; this.h = size;
    this.data = new Uint8Array(size * size * 4);
    for (let i = 0; i < size * size; i++) {
      this.data[i * 4] = BASE[0]; this.data[i * 4 + 1] = BASE[1]; this.data[i * 4 + 2] = BASE[2]; this.data[i * 4 + 3] = 255;
    }
    this.tex = new THREE.DataTexture(this.data, size, size);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.magFilter = THREE.LinearFilter; this.tex.minFilter = THREE.LinearFilter;
    this.tex.generateMipmaps = false;
    this.tex.needsUpdate = true;
    // a little self-light from the paint keeps the shaded side from going too dark
    this.material = new THREE.MeshLambertMaterial({ map: this.tex, emissiveMap: this.tex, emissive: new THREE.Color().setScalar(owner.emissive) });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    this.mesh.userData.part = this;
    this.mesh.userData.sampler = (hit, out) => this.sampleUv(hit.uv, out);
    this.rasterize(geometry);
    this.world = new Float32Array(this.local.length);
    this.lastMatrix = new Float32Array(16).fill(NaN);
    this.center = new THREE.Vector3(); this.radius = 0;
    this.dirty = false;
  }

  // Map every texel to the 3D point it covers by drawing triangles in uv space.
  rasterize(geo) {
    const W = this.w, H = this.h;
    const pos = geo.attributes.position, uv = geo.attributes.uv, idx = geo.index;
    const pmap = new Float32Array(W * H * 3); const mask = new Uint8Array(W * H);
    const tri = idx ? idx.count / 3 : pos.count / 3;
    const g = (k) => (idx ? idx.getX(k) : k);
    for (let t = 0; t < tri; t++) {
      const a = g(t * 3), b = g(t * 3 + 1), c = g(t * 3 + 2);
      const ax = uv.getX(a) * W, ay = uv.getY(a) * H, bx = uv.getX(b) * W, by = uv.getY(b) * H, cx = uv.getX(c) * W, cy = uv.getY(c) * H;
      const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(den) < 1e-9) continue;
      const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx))), maxX = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
      const minY = Math.max(0, Math.floor(Math.min(ay, by, cy))), maxY = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
      for (let py = minY; py <= maxY; py++) for (let px = minX; px <= maxX; px++) {
        const x = px + 0.5, y = py + 0.5;
        const w0 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / den;
        const w1 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / den;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;
        const i = py * W + px;
        mask[i] = 1;
        pmap[i * 3] = pos.getX(a) * w0 + pos.getX(b) * w1 + pos.getX(c) * w2;
        pmap[i * 3 + 1] = pos.getY(a) * w0 + pos.getY(b) * w1 + pos.getY(c) * w2;
        pmap[i * 3 + 2] = pos.getZ(a) * w0 + pos.getZ(b) * w1 + pos.getZ(c) * w2;
      }
    }
    // grow islands by 2 texels so filtering never shows unpainted gaps
    for (let pass = 0; pass < 2; pass++) {
      const add = [];
      for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
        const i = py * W + px; if (mask[i]) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
          const nx = px + dx, ny = py + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const j = ny * W + nx;
          if (mask[j] === 1 || (mask[j] === 2 && pass > 0)) { add.push([i, j]); break; }
        }
      }
      for (const [i, j] of add) { mask[i] = 2; pmap[i * 3] = pmap[j * 3]; pmap[i * 3 + 1] = pmap[j * 3 + 1]; pmap[i * 3 + 2] = pmap[j * 3 + 2]; }
    }
    const list = []; for (let i = 0; i < W * H; i++) if (mask[i]) list.push(i);
    this.texels = Int32Array.from(list);
    this.local = new Float32Array(list.length * 3);
    list.forEach((i, k) => { this.local[k * 3] = pmap[i * 3]; this.local[k * 3 + 1] = pmap[i * 3 + 1]; this.local[k * 3 + 2] = pmap[i * 3 + 2]; });
  }

  updateWorld() {
    const e = this.mesh.matrixWorld.elements; let same = true;
    for (let i = 0; i < 16; i++) if (e[i] !== this.lastMatrix[i]) { same = false; break; }
    if (same) return;
    this.lastMatrix.set(e);
    const L = this.local, Wd = this.world; const n = L.length / 3;
    let cx = 0, cy = 0, cz = 0;
    for (let k = 0; k < n; k++) {
      const x = L[k * 3], y = L[k * 3 + 1], z = L[k * 3 + 2];
      const wx = e[0] * x + e[4] * y + e[8] * z + e[12];
      const wy = e[1] * x + e[5] * y + e[9] * z + e[13];
      const wz = e[2] * x + e[6] * y + e[10] * z + e[14];
      Wd[k * 3] = wx; Wd[k * 3 + 1] = wy; Wd[k * 3 + 2] = wz;
      cx += wx; cy += wy; cz += wz;
    }
    this.center.set(cx / n, cy / n, cz / n);
    let r2 = 0;
    for (let k = 0; k < n; k++) {
      const dx = Wd[k * 3] - this.center.x, dy = Wd[k * 3 + 1] - this.center.y, dz = Wd[k * 3 + 2] - this.center.z;
      const d = dx * dx + dy * dy + dz * dz; if (d > r2) r2 = d;
    }
    this.radius = Math.sqrt(r2);
  }

  sampleUv(uv, out) {
    if (!uv) { out[0] = out[1] = out[2] = 255; return out; }
    const x = Math.min(this.w - 1, Math.max(0, Math.floor(uv.x * this.w)));
    const y = Math.min(this.h - 1, Math.max(0, Math.floor(uv.y * this.h)));
    const i = (y * this.w + x) * 4;
    out[0] = this.data[i]; out[1] = this.data[i + 1]; out[2] = this.data[i + 2];
    return out;
  }

  flush() { if (this.dirty) { this.tex.needsUpdate = true; this.dirty = false; } }
}

// ---------- poses ----------
// rig pivots around the body centre (y = 0.5); fz pushes the body forward
// (the wall pose climbs onto the surface in front, belly against it)
export const POSES = {
  stand: { label: 'Stand', y: 0, fz: 0, pitch: 0, roll: 0, sx: 1, sy: 1, sz: 1, spread: 0.22, tuck: 1, head: 0, tail: 1, legF: 0, legB: 0, height: 0.95 },
  flat: { label: 'Flat', y: -0.27, fz: 0, pitch: 0, roll: 0, sx: 1.32, sy: 0.46, sz: 1.12, spread: 1.25, tuck: 1, head: 0.1, tail: 1.05, legF: 0, legB: 0, height: 0.48 },
  ball: { label: 'Ball', y: -0.05, fz: 0, pitch: 0.25, roll: 0, sx: 1.0, sy: 0.92, sz: 0.8, spread: 0.1, tuck: 0.35, head: 0.75, tail: 0.8, legF: 0, legB: 0, height: 0.82 },
  tall: { label: 'Tall', y: 0.27, fz: 0, pitch: -1.05, roll: 0, sx: 0.95, sy: 1.05, sz: 1.05, spread: 0.35, tuck: 1, head: -0.7, tail: 1, legF: -0.3, legB: 1.0, height: 1.38 },
  wall: { label: 'Wall', y: 0.42, fz: 0.2, pitch: -Math.PI / 2, roll: 0, sx: 1.2, sy: 0.45, sz: 1.08, spread: 1.0, tuck: 1, head: -0.1, tail: 0.9, legF: 0.5, legB: -0.5, height: 1.4 },
};
export const POSE_ORDER = ['stand', 'flat', 'ball', 'tall', 'wall'];
const POSE_KEYS = ['y', 'fz', 'pitch', 'roll', 'sx', 'sy', 'sz', 'spread', 'tuck', 'head', 'tail', 'legF', 'legB'];

export class Chameleon {
  constructor({ name = 'You', isPlayer = false, seed = 1 } = {}) {
    this.name = name; this.isPlayer = isPlayer; this.seed = seed;
    this.emissive = 0.14;
    this.root = new THREE.Group();
    this.root.userData.chameleon = this;
    this.rig = new THREE.Group(); this.rig.position.y = 0.5;
    this.inner = new THREE.Group(); this.inner.position.y = -0.5;
    this.rig.add(this.inner); this.root.add(this.rig);
    this.parts = [];
    this.extras = [];
    this.pose = 'stand';
    this.p = { ...POSES.stand };
    this.time = Math.random() * 10;
    this.walk = 0; this.walkAmt = 0;
    this.eyesClosed = false; this.blinkT = 2 + Math.random() * 3; this.blinking = 0;
    this.eyeTargets = [0, 0]; this.eyeT = 0;
    this.build();
    this.root.traverse(o => { if (o.isMesh) o.userData.chameleon = this; });
  }

  addPart(name, geo, size, parent, position, scale, rotation) {
    const p = new PaintPart(name, geo, size, this);
    if (position) p.mesh.position.copy(position);
    if (scale) p.mesh.scale.copy(scale);
    if (rotation) p.mesh.rotation.copy(rotation);
    parent.add(p.mesh);
    this.parts.push(p);
    return p;
  }

  build() {
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    // body
    this.body = this.addPart('body', new THREE.SphereGeometry(1, 40, 26), 128, this.inner, V(0, 0.5, -0.02), V(0.34, 0.35, 0.52));
    // spine spikes, merged into one paintable part (each spike gets its own uv strip)
    const spikes = [];
    for (let i = 0; i < 7; i++) {
      const z = 0.3 - i * 0.12; const t = z / 0.53;
      const y = 0.5 + 0.35 * Math.sqrt(Math.max(0, 1 - t * t)) - 0.015;
      const h = 0.1 - Math.abs(i - 2.5) * 0.008;
      const g = new THREE.ConeGeometry(0.04, h, 10, 1, true);
      g.rotateX(-0.35); g.translate(0, y + h * 0.4, z - 0.02);
      const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k) * 0.96 + 0.02) / 7);
      spikes.push(g);
    }
    this.addPart('spikes', mergeGeos(spikes), 64, this.inner, V(0, 0, 0));
    // head
    this.headGroup = new THREE.Group(); this.headGroup.position.set(0, 0.6, 0.36); this.inner.add(this.headGroup);
    this.head = this.addPart('head', new THREE.SphereGeometry(1, 36, 24), 128, this.headGroup, V(0, 0.06, 0.19), V(0.26, 0.24, 0.33));
    // casque: the helmet-like crest chameleons have
    this.addPart('casque', new THREE.SphereGeometry(1, 24, 16), 64, this.headGroup, V(0, 0.22, 0.04), V(0.055, 0.17, 0.22), new THREE.Euler(-0.55, 0, 0));
    // smile line wrapping round the snout (hidden while holding still)
    const mp = [];
    for (let i = 0; i <= 16; i++) {
      const f = -1.05 + i / 16 * 2.1; const e = -0.34 + 0.16 * f * f;
      mp.push(new THREE.Vector3(Math.sin(f) * Math.cos(e) * 0.262, 0.06 + Math.sin(e) * 0.242, 0.19 + Math.cos(f) * Math.cos(e) * 0.332));
    }
    const mouth = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mp), 32, 0.009, 6, false), new THREE.MeshBasicMaterial({ color: 0x2a2438 }));
    this.headGroup.add(mouth); this.mouth = mouth; this.extras.push(mouth);
    // eyes: paintable turrets with dark pupils that give you away unless closed
    this.eyes = [];
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x15131f });
    const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const side of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(side * 0.205, 0.1, 0.28); g.rotation.y = side * 0.42;
      this.headGroup.add(g);
      this.addPart(side < 0 ? 'eyeL' : 'eyeR', new THREE.SphereGeometry(0.112, 24, 16), 64, g, V(0, 0, 0));
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), pupilMat);
      pupil.position.set(0, 0, 0.1); pupil.scale.set(1, 1, 0.55);
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), shineMat);
      shine.position.set(0.018, 0.022, 0.03); pupil.add(shine);
      g.add(pupil);
      this.extras.push(pupil, shine);
      this.eyes.push({ group: g, pupil, side });
    }
    // legs
    this.legs = [];
    for (const [sx, sz, front] of [[-1, 1, true], [1, 1, true], [-1, -1, false], [1, -1, false]]) {
      const g = new THREE.Group(); g.position.set(sx * 0.22, 0.36, sz * (front ? 0.27 : 0.25));
      this.inner.add(g);
      const geo = new THREE.CapsuleGeometry(0.075, 0.24, 6, 14);
      const part = this.addPart('leg', geo, 64, g, V(0, -0.19, 0));
      this.legs.push({ group: g, side: sx, front, part });
    }
    // curled tail
    const pts = []; const c = new THREE.Vector3(0, 0.26, -0.66);
    const th0 = Math.atan2(0.18, 0.17); const sweep = Math.PI * 2.25;
    for (let i = 0; i <= 48; i++) {
      const t = i / 48; const th = th0 - t * sweep;
      const r = 0.25 * Math.pow(1 - t, 0.85) + 0.03;
      pts.push(new THREE.Vector3(0, c.y + r * Math.cos(th), c.z + r * Math.sin(th)));
    }
    pts.unshift(new THREE.Vector3(0, 0.47, -0.3));
    const curve = new THREE.CatmullRomCurve3(pts);
    const segs = 90, radial = 14;
    const tube = new THREE.TubeGeometry(curve, segs, 1, radial, false);
    const pos = tube.attributes.position; const P = new THREE.Vector3(); const v = new THREE.Vector3();
    for (let i = 0; i <= segs; i++) {
      const t = i / segs; curve.getPointAt(t, P);
      const taper = 0.115 * (1 - t) + 0.028 * t;
      for (let j = 0; j <= radial; j++) {
        const k = i * (radial + 1) + j;
        v.fromBufferAttribute(pos, k).sub(P).multiplyScalar(taper).add(P);
        pos.setXYZ(k, v.x, v.y, v.z);
      }
    }
    pos.needsUpdate = true; tube.computeBoundingSphere(); tube.computeBoundingBox();
    this.tailGroup = new THREE.Group(); this.tailGroup.position.set(0, 0.45, -0.3); this.inner.add(this.tailGroup);
    tube.translate(0, -0.45, 0.3);
    this.tail = this.addPart('tail', tube, 128, this.tailGroup, V(0, 0, 0));
  }

  get meshes() { return this.parts.map(p => p.mesh); }

  setPose(name) { if (POSES[name]) this.pose = name; }
  get height() { return POSES[this.pose].height; }

  // ---------- animation ----------
  update(dt, { moving = 0, speed = 0, frozen = false } = {}) {
    this.time += dt;
    const target = POSES[this.pose]; const k = 1 - Math.exp(-dt * 12);
    for (const key of POSE_KEYS) this.p[key] += (target[key] - this.p[key]) * k;
    const p = this.p;
    this.walkAmt += ((moving ? 1 : 0) - this.walkAmt) * (1 - Math.exp(-dt * 10));
    this.walk += dt * (4 + speed * 3.2) * (moving ? 1 : 0);
    const wa = this.walkAmt;
    const breathe = frozen ? 0 : Math.sin(this.time * 2.4) * 0.012;
    this.rig.position.y = 0.5 + p.y + Math.abs(Math.sin(this.walk)) * 0.035 * wa;
    this.rig.position.z = p.fz;
    this.rig.rotation.set(p.pitch + Math.sin(this.walk * 2) * 0.03 * wa, 0, p.roll);
    this.rig.scale.set(p.sx, p.sy * (1 + breathe), p.sz);
    this.headGroup.rotation.x = p.head + Math.sin(this.walk) * 0.04 * wa;
    this.tailGroup.scale.setScalar(p.tail);
    this.tailGroup.rotation.x = frozen ? 0 : Math.sin(this.time * 1.3) * 0.05;
    for (const L of this.legs) {
      const diag = (L.side > 0) === L.front ? 1 : -1;
      const swing = Math.sin(this.walk) * 0.75 * wa * diag;
      L.group.rotation.set(swing + (L.front ? p.legF : p.legB), 0, L.side * p.spread);
      L.group.scale.set(1, p.tuck, 1);
    }
    // eyes swivel independently, chameleon style
    this.eyeT -= dt;
    if (this.eyeT <= 0 && !frozen) {
      this.eyeT = 0.6 + Math.random() * 1.8;
      this.eyeTargets = [(Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9];
    }
    this.eyes.forEach((e, i) => {
      const ty = e.side * 0.42 + this.eyeTargets[i];
      e.group.rotation.y += (ty - e.group.rotation.y) * (1 - Math.exp(-dt * 8));
      e.group.rotation.x += (this.eyeTargets[1 - i] * 0.4 - e.group.rotation.x) * (1 - Math.exp(-dt * 8));
    });
    // blinking
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blinking = 0.16; this.blinkT = 2.5 + Math.random() * 4; }
    if (this.blinking > 0) this.blinking -= dt;
    const open = this.eyesClosed ? (this.blinking > 0 ? 1 : 0) : (this.blinking > 0 ? 0 : 1);
    this.mouth.visible = !this.eyesClosed;
    for (const e of this.eyes) {
      const s = e.pupil.scale; const ty = open ? 1 : 0.001;
      s.y += (ty - s.y) * (1 - Math.exp(-dt * 30)); s.x = open ? 1 : Math.max(0.001, s.y);
      e.pupil.visible = s.y > 0.02;
    }
  }

  // ---------- painting ----------
  prepareWorld() {
    this.root.updateMatrixWorld(true);
    for (const p of this.parts) p.updateWorld();
  }

  dab(point, radius, rgb, opacity = 1, hardness = 0.55) {
    const r2 = radius * radius; const inner = radius * hardness;
    for (const part of this.parts) {
      part.updateWorld();
      if (part.center.distanceTo(point) > part.radius + radius) continue;
      const Wd = part.world, T = part.texels, D = part.data; const n = T.length;
      for (let k = 0; k < n; k++) {
        const dx = Wd[k * 3] - point.x, dy = Wd[k * 3 + 1] - point.y, dz = Wd[k * 3 + 2] - point.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > r2) continue;
        const d = Math.sqrt(d2);
        let a = d <= inner ? 1 : 1 - (d - inner) / (radius - inner);
        a = a * a * (3 - 2 * a) * opacity;
        const i = T[k] * 4;
        D[i] += (rgb[0] - D[i]) * a; D[i + 1] += (rgb[1] - D[i + 1]) * a; D[i + 2] += (rgb[2] - D[i + 2]) * a;
      }
      part.dirty = true;
    }
  }

  fillPart(part, rgb) {
    const D = part.data;
    for (const t of part.texels) { const i = t * 4; D[i] = rgb[0]; D[i + 1] = rgb[1]; D[i + 2] = rgb[2]; }
    part.dirty = true;
  }

  // a "fill" on the body also covers every part whose name matches (all legs etc.)
  fillGroup(part, rgb) {
    for (const p of this.parts) if (p === part || (part.name === 'leg' && p.name === 'leg') || (part.name.startsWith('eye') && p.name.startsWith('eye'))) this.fillPart(p, rgb);
  }

  fillAll(rgb) { for (const p of this.parts) this.fillPart(p, rgb); }

  flush() { for (const p of this.parts) p.flush(); }

  snapshot() { return this.parts.map(p => p.data.slice()); }
  restore(snap) { this.parts.forEach((p, i) => { p.data.set(snap[i]); p.dirty = true; }); this.flush(); }

  // Paint by a function of the position relative to the chameleon root.
  paintFunction(fn) {
    this.prepareWorld();
    const inv = new THREE.Matrix4().copy(this.root.matrixWorld).invert(); const e = inv.elements; const out = [0, 0, 0];
    for (const part of this.parts) {
      const Wd = part.world, T = part.texels, D = part.data;
      for (let k = 0; k < T.length; k++) {
        const x = Wd[k * 3], y = Wd[k * 3 + 1], z = Wd[k * 3 + 2];
        const lx = e[0] * x + e[4] * y + e[8] * z + e[12], ly = e[1] * x + e[5] * y + e[9] * z + e[13], lz = e[2] * x + e[6] * y + e[10] * z + e[14];
        fn(lx, ly, lz, out, part);
        const i = T[k] * 4; D[i] = out[0]; D[i + 1] = out[1]; D[i + 2] = out[2];
      }
      part.dirty = true;
    }
    this.flush();
  }

  // Compute colors projected from a captured picture (sRGB rgba, rows bottom-up)
  // into per-part arrays without touching the live textures.
  projectColors(pixels, w, h, camera, { noise = 0, avgMix = 0, seed = 1 } = {}) {
    this.prepareWorld();
    camera.updateMatrixWorld();
    const M = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); const e = M.elements;
    let ar = 0, ag = 0, ab = 0, cnt = 0;
    for (let i = 0; i < pixels.length; i += 16) { ar += pixels[i]; ag += pixels[i + 1]; ab += pixels[i + 2]; cnt++; }
    ar /= cnt; ag /= cnt; ab /= cnt;
    const result = [];
    for (const part of this.parts) {
      const Wd = part.world, T = part.texels; const out = part.data.slice();
      for (let k = 0; k < T.length; k++) {
        const x = Wd[k * 3], y = Wd[k * 3 + 1], z = Wd[k * 3 + 2];
        const cw = e[3] * x + e[7] * y + e[11] * z + e[15];
        if (cw <= 0.0001) continue;
        let nx = (e[0] * x + e[4] * y + e[8] * z + e[12]) / cw;
        let ny = (e[1] * x + e[5] * y + e[9] * z + e[13]) / cw;
        nx = Math.max(-1, Math.min(1, nx)); ny = Math.max(-1, Math.min(1, ny));
        const fx = (nx * 0.5 + 0.5) * w - 0.5, fy = (ny * 0.5 + 0.5) * h - 0.5;
        const x0 = Math.max(0, Math.min(w - 1, Math.floor(fx))), y0 = Math.max(0, Math.min(h - 1, Math.floor(fy)));
        const x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1);
        const tx = Math.max(0, Math.min(1, fx - x0)), ty = Math.max(0, Math.min(1, fy - y0));
        const i00 = (y0 * w + x0) * 4, i10 = (y0 * w + x1) * 4, i01 = (y1 * w + x0) * 4, i11 = (y1 * w + x1) * 4;
        const o = T[k] * 4;
        let nz = 0;
        if (noise) nz = (noise3(x * 5 + seed, y * 5, z * 5) - 0.5) * noise;
        for (let ch = 0; ch < 3; ch++) {
          let v = (pixels[i00 + ch] * (1 - tx) + pixels[i10 + ch] * tx) * (1 - ty) + (pixels[i01 + ch] * (1 - tx) + pixels[i11 + ch] * tx) * ty;
          if (avgMix) v += ([ar, ag, ab][ch] - v) * avgMix;
          out[o + ch] = Math.max(0, Math.min(255, v + nz));
        }
      }
      result.push(out);
    }
    return result;
  }

  applyColors(datas, strength = 1) {
    this.parts.forEach((p, i) => {
      const src = datas[i], D = p.data;
      if (strength >= 1) D.set(src);
      else for (const t of p.texels) { const o = t * 4; for (let c = 0; c < 3; c++) D[o + c] += (src[o + c] - D[o + c]) * strength; }
      p.dirty = true;
    });
    this.flush();
  }

  // blotchy reveal used when bots paint themselves
  revealColors(from, to, progress) {
    this.parts.forEach((p, pi) => {
      if (!p.noiseT) {
        p.noiseT = new Float32Array(p.texels.length);
        for (let k = 0; k < p.texels.length; k++) {
          const x = p.local[k * 3], y = p.local[k * 3 + 1], z = p.local[k * 3 + 2];
          p.noiseT[k] = noise3(x * 6 + pi, y * 6, z * 6) * 0.75 + Math.random() * 0.25;
        }
      }
      const D = p.data, A = from[pi], B = to[pi];
      for (let k = 0; k < p.texels.length; k++) {
        const o = p.texels[k] * 4; const src = p.noiseT[k] < progress ? B : A;
        D[o] = src[o]; D[o + 1] = src[o + 1]; D[o + 2] = src[o + 2];
      }
      p.dirty = true;
    });
    this.flush();
  }

  averageColor() {
    let r = 0, g = 0, b = 0, n = 0;
    for (const p of [this.body, this.head]) for (let k = 0; k < p.texels.length; k += 7) { const o = p.texels[k] * 4; r += p.data[o]; g += p.data[o + 1]; b += p.data[o + 2]; n++; }
    return [r / n, g / n, b / n];
  }

  setOverride(mat) {
    for (const p of this.parts) p.mesh.material = mat || p.material;
    for (const e of this.extras) {
      if (!e.userData.mat) e.userData.mat = e.material;
      e.material = mat || e.userData.mat;
    }
  }

  getBounds(box = new THREE.Box3()) {
    this.root.updateMatrixWorld(true);
    box.makeEmpty();
    for (const p of this.parts) box.expandByObject(p.mesh);
    return box;
  }

  dispose() {
    for (const p of this.parts) { p.tex.dispose(); p.material.dispose(); p.mesh.geometry.dispose(); }
  }
}
