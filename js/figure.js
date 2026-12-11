// The hider: a smooth white figure with a round head and rounded limbs.
// Every body part carries its own paintable texture. Painting works in 3D:
// a brush dab colors every texel within a radius of the hit point, so
// strokes flow across joints and parts.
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
// Joint angles in radians. L is the figure's left side (+x), it faces +z.
// sh = shoulder, el = elbow, hp = hip, kn = knee. Arms and legs hang along -y.
const A = (x = 0, y = 0, z = 0) => [x, y, z];
const base = {
  hipsY: 0.5, hipsZ: 0, body: A(), spine: A(), neck: A(),
  shL: A(0, 0, 0.12), elL: A(-0.12), shR: A(0, 0, -0.12), elR: A(-0.12),
  hpL: A(0, 0, 0.02), knL: A(), hpR: A(0, 0, -0.02), knR: A(),
};
const pose = (label, height, radius, o) => ({ label, height, radius, ...JSON.parse(JSON.stringify(base)), ...o });
const kneelLegs = { hpL: A(0, 0, 0.06), knL: A(1.57), hpR: A(0, 0, -0.06), knR: A(1.57) };
const heelLegs = { hpL: A(-1.45, 0, 0.12), knL: A(2.75), hpR: A(-1.45, 0, -0.12), knR: A(2.75) };

export const POSES = {
  stand: pose('Stand', 1.2, 0.17, {}),
  point: pose('Point', 1.2, 0.17, {
    shR: A(-1.5, 0, -0.06), elR: A(0), shL: A(0.15, 0, 0.85), elL: A(0, 0, -1.95), neck: A(0, -0.15, 0),
  }),
  facepalm: pose('Facepalm', 1.2, 0.17, {
    neck: A(0.38, 0, 0), spine: A(0.08, 0, 0),
    shR: A(-1.55, 0.3, 0.55), elR: A(-2.3, 0, 0), shL: A(-0.9, 0, -0.5), elL: A(-1.7, -0.4, 0),
  }),
  oops: pose('Hands up', 1.25, 0.18, {
    shL: A(0, 0, 2.45), elL: A(0, 0, 1.95), shR: A(0, 0, -2.45), elR: A(0, 0, -1.95), neck: A(0.1, 0, 0),
  }),
  cheer: pose('Cheer', 1.5, 0.17, {
    shL: A(0, 0, 2.7), elL: A(0, 0, 0.12), shR: A(0, 0, -2.7), elR: A(0, 0, -0.12), neck: A(-0.15, 0, 0),
  }),
  star: pose('Star', 1.45, 0.22, {
    hipsY: 0.465, shL: A(0, 0, 2.2), elL: A(0, 0, 0.1), shR: A(0, 0, -2.2), elR: A(0, 0, -0.1),
    hpL: A(0, 0, 0.42), hpR: A(0, 0, -0.42),
  }),
  pray: pose('Pray', 0.85, 0.2, {
    hipsY: 0.31, hipsZ: 0.08, ...kneelLegs, neck: A(0.3, 0, 0),
    shL: A(-0.55, 0, -0.12), elL: A(-1.75, -0.55, 0), shR: A(-0.55, 0, 0.12), elR: A(-1.75, 0.55, 0),
  }),
  sit: pose('Sit', 0.72, 0.22, {
    hipsY: 0.19, hipsZ: -0.1, ...heelLegs,
    shL: A(-0.55, 0, 0.1), elL: A(-0.35), shR: A(-0.55, 0, -0.1), elR: A(-0.35),
  }),
  curl: pose('Curl up', 0.48, 0.24, {
    hipsY: 0.19, hipsZ: -0.15, ...heelLegs, spine: A(1.15, 0, 0), neck: A(0.9, 0, 0),
    shL: A(-0.35, 0, -0.25), elL: A(-1.3), shR: A(-0.35, 0, 0.25), elR: A(-1.3),
  }),
  lie: pose('Lie down', 0.3, 0.3, {
    hipsY: 0.13, hipsZ: 0.12, body: A(-Math.PI / 2, 0, 0),
    shL: A(0, 0, 0.18), elL: A(0), shR: A(0, 0, -0.18), elR: A(0),
  }),
};
export const HATS = {
  cap: { label: 'Cap', price: 60 },
  beanie: { label: 'Beanie', price: 60 },
  party: { label: 'Party hat', price: 80 },
  tophat: { label: 'Top hat', price: 120 },
  bunny: { label: 'Bunny ears', price: 150 },
  crown: { label: 'Crown', price: 250 },
  cowboy: { label: 'Cowboy hat', price: 140 },
  chef: { label: 'Chef hat', price: 110 },
  viking: { label: 'Viking helmet', price: 220 },
  wizard: { label: 'Wizard hat', price: 200 },
  pirate: { label: 'Pirate hat', price: 180 },
  halo: { label: 'Halo', price: 300 },
  headphones: { label: 'Headphones', price: 160 },
  cat: { label: 'Cat ears', price: 120 },
  flowers: { label: 'Flower crown', price: 170 },
  propeller: { label: 'Propeller cap', price: 190 },
  antlers: { label: 'Antlers', price: 230 },
  astro: { label: 'Space helmet', price: 350 },
};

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

export const POSE_ORDER = ['stand', 'point', 'facepalm', 'oops', 'cheer', 'star', 'pray', 'sit', 'curl', 'lie'];
// poses that keep the legs free to walk in
const STANDING = new Set(['stand', 'point', 'facepalm', 'oops', 'cheer']);
const VEC_KEYS = ['body', 'spine', 'neck', 'shL', 'elL', 'shR', 'elR', 'hpL', 'knL', 'hpR', 'knR'];

// Brush styles: pick between two colors by where the texel is in the room
// (u runs along the camera's right side, so stripes line up with what you see).
function patColor(wx, wy, wz, id, rgb, pat) {
  const u = wx * pat.rx + wz * pat.rz, s = pat.s;
  switch (pat.kind) {
    case 'stripes': return (Math.floor(u / s) & 1) ? pat.rgb2 : rgb;
    case 'checker': return ((Math.floor(u / s) + Math.floor(wy / s)) & 1) ? pat.rgb2 : rgb;
    case 'dots': { const fu = u / s - Math.floor(u / s) - 0.5, fv = wy / s - Math.floor(wy / s) - 0.5; return fu * fu + fv * fv < 0.07 ? pat.rgb2 : rgb; }
    case 'spray': { const h = ((Math.imul(id, 2654435761) >>> 0) % 1000) / 1000; return h < 0.32 ? pat.rgb2 : rgb; }
    default: return rgb;
  }
}

export class Figure {
  constructor({ name = 'You', isPlayer = false, seed = 1 } = {}) {
    this.name = name; this.isPlayer = isPlayer; this.seed = seed;
    this.emissive = 0.14;
    this.root = new THREE.Group();
    this.root.userData.figure = this;
    this.parts = [];
    this.extras = [];
    this.eyes = [];                       // no face: kept so shared code stays simple
    this.mouth = new THREE.Object3D();
    this.pose = 'stand';
    this.p = JSON.parse(JSON.stringify(POSES.stand));
    this.time = Math.random() * 10;
    this.walk = 0; this.walkAmt = 0;
    this.eyesClosed = false;
    this.fidgetT = 5 + Math.random() * 6; this.fidget = 0; this.fidgety = false;
    this.build();
    this.root.traverse(o => { if (o.isMesh) o.userData.chameleon = this; });
  }

  addPart(name, region, geo, size, parent, position, scale) {
    const p = new PaintPart(name, geo, size, this);
    p.region = region; p.seed = this.parts.length * 7919;
    if (position) p.mesh.position.copy(position);
    if (scale) p.mesh.scale.copy(scale);
    parent.add(p.mesh);
    this.parts.push(p);
    return p;
  }

  build() {
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const J = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    this.hips = J(this.root, 0, 0.5, 0);
    this.spine = J(this.hips, 0, 0, 0);
    this.body = this.addPart('torso', 'torso', new THREE.CapsuleGeometry(0.12, 0.2, 10, 24), 128, this.spine, V(0, 0.21, 0), V(1.22, 1, 0.84));
    this.neck = J(this.spine, 0, 0.43, 0);
    this.head = this.addPart('head', 'head', new THREE.SphereGeometry(0.138, 36, 26), 128, this.neck, V(0, 0.13, 0));
    this.joints = { neck: this.neck, spine: this.spine };
    for (const [side, s] of [[1, 'L'], [-1, 'R']]) {
      const sh = J(this.spine, side * 0.158, 0.355, 0);
      // segments overlap at the joints so elbows and knees bend smoothly
      this.addPart('upperArm' + s, 'arm' + s, new THREE.CapsuleGeometry(0.048, 0.19, 6, 16), 64, sh, V(0, -0.115, 0));
      const el = J(sh, 0, -0.22, 0);
      this.addPart('foreArm' + s, 'arm' + s, new THREE.CapsuleGeometry(0.047, 0.17, 6, 16), 64, el, V(0, -0.09, 0));
      const hp = J(this.hips, side * 0.076, 0, 0);
      this.addPart('thigh' + s, 'leg' + s, new THREE.CapsuleGeometry(0.066, 0.17, 6, 18), 64, hp, V(0, -0.125, 0));
      const kn = J(hp, 0, -0.25, 0);
      this.addPart('shin' + s, 'leg' + s, new THREE.CapsuleGeometry(0.058, 0.16, 6, 18), 64, kn, V(0, -0.112, 0));
      Object.assign(this.joints, { ['sh' + s]: sh, ['el' + s]: el, ['hp' + s]: hp, ['kn' + s]: kn });
    }
  }

  // Hats are paintable too, so they never give you away
  setHat(name) {
    this.parts = this.parts.filter(p => {
      if (p.region !== 'hat') return true;
      p.mesh.parent.remove(p.mesh); p.tex.dispose(); p.material.dispose(); p.mesh.geometry.dispose(); return false;
    });
    this.hat = HATS[name] ? name : null;
    if (!this.hat) return;
    const V = (x, y, z) => new THREE.Vector3(x, y, z); const n = this.neck;
    const add = (nm, geo, size, pos, scale, rot) => { const p = this.addPart(nm, 'hat', geo, size, n, pos, scale); if (rot) p.mesh.rotation.copy(rot); p.mesh.userData.chameleon = this; return p; };
    const E = (x, y, z) => new THREE.Euler(x, y, z);
    if (name === 'cap') {
      add('hatTop', new THREE.SphereGeometry(0.147, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), 64, V(0, 0.135, 0), null, E(-0.08, 0, 0));
      add('hatBrim', new THREE.SphereGeometry(1, 20, 10), 64, V(0, 0.145, 0.15), V(0.12, 0.014, 0.1));
    } else if (name === 'beanie') {
      add('hatTop', new THREE.SphereGeometry(0.151, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), 64, V(0, 0.125, 0), V(1, 1.12, 1));
      add('hatPom', new THREE.SphereGeometry(0.048, 14, 10), 32, V(0, 0.31, 0));
    } else if (name === 'party') {
      add('hatTop', new THREE.ConeGeometry(0.085, 0.24, 20, 1, true), 64, V(0.02, 0.36, 0), null, E(0, 0, -0.15));
      add('hatPom', new THREE.SphereGeometry(0.032, 12, 8), 32, V(0.04, 0.49, 0));
    } else if (name === 'tophat') {
      add('hatTop', new THREE.CylinderGeometry(0.095, 0.095, 0.2, 24, 1, true), 64, V(0, 0.36, 0));
      add('hatLid', new THREE.SphereGeometry(1, 20, 8), 32, V(0, 0.46, 0), V(0.095, 0.012, 0.095));
      add('hatBrim', new THREE.SphereGeometry(1, 24, 10), 64, V(0, 0.262, 0), V(0.18, 0.014, 0.18));
    } else if (name === 'bunny') {
      for (const sd of [-1, 1]) add('hatEar', new THREE.CapsuleGeometry(0.032, 0.17, 6, 12), 32, V(sd * 0.065, 0.36, -0.02), V(1, 1, 0.6), E(0, 0, -sd * 0.22));
    } else if (name === 'crown') {
      add('hatBand', new THREE.CylinderGeometry(0.108, 0.1, 0.06, 24, 1, true), 64, V(0, 0.275, 0));
      const spikes = [];
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2; const g = new THREE.ConeGeometry(0.026, 0.075, 8, 1, true);
        g.translate(Math.cos(a) * 0.1, 0.34, Math.sin(a) * 0.1);
        const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k) * 0.96 + 0.02) / 6);
        spikes.push(g);
      }
      add('hatSpikes', mergeGeos(spikes), 64, V(0, 0, 0));
    } else if (name === 'cowboy') {
      add('hatBrim', new THREE.SphereGeometry(1, 28, 10), 64, V(0, 0.25, 0), V(0.25, 0.018, 0.22));
      add('hatTop', new THREE.CylinderGeometry(0.085, 0.1, 0.12, 24, 1, false), 64, V(0, 0.32, 0), V(1, 1, 0.85));
    } else if (name === 'chef') {
      add('hatBand', new THREE.CylinderGeometry(0.115, 0.11, 0.1, 24, 1, true), 64, V(0, 0.28, 0));
      add('hatTop', new THREE.SphereGeometry(0.15, 24, 14), 64, V(0, 0.39, 0), V(1, 0.7, 1));
    } else if (name === 'viking') {
      add('hatTop', new THREE.SphereGeometry(0.155, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), 64, V(0, 0.13, 0), V(1, 1.08, 1));
      for (const sd of [-1, 1]) add('hatHorn', new THREE.ConeGeometry(0.035, 0.17, 12), 32, V(sd * 0.17, 0.27, 0), null, E(0, 0, -sd * 0.9));
    } else if (name === 'wizard') {
      add('hatBrim', new THREE.SphereGeometry(1, 24, 8), 64, V(0, 0.24, 0), V(0.21, 0.012, 0.21));
      add('hatTop', new THREE.ConeGeometry(0.12, 0.36, 24, 1, true), 64, V(-0.02, 0.42, 0), null, E(0, 0, 0.18));
    } else if (name === 'pirate') {
      add('hatBrim', new THREE.CylinderGeometry(0.2, 0.2, 0.08, 3, 1, false), 64, V(0, 0.28, 0), V(1, 1, 0.9), E(0, Math.PI / 2, 0));
      add('hatTop', new THREE.SphereGeometry(0.12, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), 64, V(0, 0.3, 0));
    } else if (name === 'halo') {
      add('hatHalo', new THREE.TorusGeometry(0.1, 0.016, 10, 32), 32, V(0, 0.42, 0), null, E(Math.PI / 2, 0, 0));
    } else if (name === 'headphones') {
      add('hatBand', new THREE.TorusGeometry(0.16, 0.018, 8, 28, Math.PI), 64, V(0, 0.14, 0));
      for (const sd of [-1, 1]) add('hatCup', new THREE.CylinderGeometry(0.06, 0.06, 0.05, 18), 32, V(sd * 0.16, 0.13, 0), null, E(0, 0, Math.PI / 2));
    } else if (name === 'cat') {
      for (const sd of [-1, 1]) add('hatEar', new THREE.ConeGeometry(0.05, 0.1, 4), 32, V(sd * 0.085, 0.3, 0), V(1, 1, 0.55), E(0, Math.PI / 4, -sd * 0.35));
    } else if (name === 'flowers') {
      add('hatBand', new THREE.TorusGeometry(0.135, 0.018, 8, 32), 64, V(0, 0.24, 0), null, E(Math.PI / 2 - 0.12, 0, 0));
      const fl = [];
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2; const g = new THREE.SphereGeometry(0.03, 10, 8);
        g.translate(Math.cos(a) * 0.135, 0.245 + Math.sin(a) * 0.016, Math.sin(a) * 0.135);
        const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k) * 0.96 + 0.02) / 8);
        fl.push(g);
      }
      add('hatFlowers', mergeGeos(fl), 64, V(0, 0, 0));
    } else if (name === 'propeller') {
      add('hatTop', new THREE.SphereGeometry(0.147, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), 64, V(0, 0.135, 0));
      add('hatStem', new THREE.CylinderGeometry(0.012, 0.012, 0.07, 8), 32, V(0, 0.31, 0));
      add('hatBlade', new THREE.BoxGeometry(0.26, 0.008, 0.04), 32, V(0, 0.35, 0), null, E(0, 0.6, 0));
    } else if (name === 'antlers') {
      for (const sd of [-1, 1]) {
        add('hatAntler', new THREE.CylinderGeometry(0.014, 0.02, 0.2, 8), 32, V(sd * 0.09, 0.36, 0), null, E(0, 0, -sd * 0.45));
        add('hatTine', new THREE.CylinderGeometry(0.011, 0.014, 0.1, 8), 32, V(sd * 0.16, 0.43, 0), null, E(0, 0, sd * 0.5));
      }
    } else if (name === 'astro') {
      add('hatBowl', new THREE.SphereGeometry(0.21, 28, 18), 64, V(0, 0.14, 0.01));
      add('hatRing', new THREE.TorusGeometry(0.17, 0.025, 10, 28), 64, V(0, -0.04, 0.01), null, E(Math.PI / 2, 0, 0));
    }
  }

  get meshes() { return this.parts.map(p => p.mesh); }
  setPose(name) { if (POSES[name]) this.pose = name; }
  get height() { return POSES[this.pose].height; }
  get radius() { return POSES[this.pose].radius; }
  get standing() { return STANDING.has(this.pose); }

  // ---------- animation ----------
  update(dt, { moving = 0, speed = 0, frozen = false } = {}) {
    this.time += dt;
    const target = POSES[this.pose]; const k = 1 - Math.exp(-dt * 11); const p = this.p;
    p.hipsY += (target.hipsY - p.hipsY) * k; p.hipsZ += (target.hipsZ - p.hipsZ) * k;
    for (const key of VEC_KEYS) for (let i = 0; i < 3; i++) p[key][i] += (target[key][i] - p[key][i]) * k;
    this.walkAmt += ((moving ? 1 : 0) - this.walkAmt) * (1 - Math.exp(-dt * 10));
    if (moving) this.walk += dt * (5 + speed * 2.4);
    const wa = this.walkAmt * (STANDING.has(this.pose) ? 1 : 0);
    const sw = Math.sin(this.walk);
    const breathe = frozen ? 0 : Math.sin(this.time * 2.2) * 0.02;
    // fidget: a hider who can't stay perfectly still (used by bots in Seek)
    let fid = 0;
    if (frozen && this.fidgety) {
      this.fidgetT -= dt;
      if (this.fidgetT <= 0) { this.fidget = 0.6; this.fidgetT = 6 + Math.random() * 6; this.fidgetDir = Math.random() < 0.5 ? -1 : 1; }
    }
    if (this.fidget > 0) { this.fidget -= dt; fid = Math.sin((0.6 - this.fidget) / 0.6 * Math.PI) * 0.35 * (this.fidgetDir || 1); }
    const set = (g, v, add = [0, 0, 0]) => g.rotation.set(v[0] + add[0], v[1] + add[1], v[2] + add[2]);
    const j = this.joints;
    this.hips.position.set(0, p.hipsY + Math.abs(Math.cos(this.walk)) * 0.03 * wa, p.hipsZ);
    set(this.hips, p.body);
    set(j.spine, p.spine, [breathe * 0.5 + 0.04 * wa, 0, 0]);
    set(j.neck, p.neck, [0, (frozen ? 0 : Math.sin(this.time * 0.7) * 0.12 * (1 - wa)) + fid, 0]);
    set(j.shL, p.shL, [sw * 0.55 * wa, 0, -breathe * 0.3]);
    set(j.shR, p.shR, [-sw * 0.55 * wa, 0, breathe * 0.3]);
    set(j.elL, p.elL, [-0.35 * wa, 0, 0]);
    set(j.elR, p.elR, [-0.35 * wa, 0, 0]);
    set(j.hpL, p.hpL, [-sw * 0.6 * wa, 0, 0]);
    set(j.hpR, p.hpR, [sw * 0.6 * wa, 0, 0]);
    set(j.knL, p.knL, [Math.max(0, -Math.cos(this.walk)) * 0.9 * wa, 0, 0]);
    set(j.knR, p.knR, [Math.max(0, Math.cos(this.walk)) * 0.9 * wa, 0, 0]);
  }

  // ---------- painting ----------
  prepareWorld() {
    this.root.updateMatrixWorld(true);
    for (const p of this.parts) p.updateWorld();
  }

  dab(point, radius, rgb, opacity = 1, hardness = 0.55, pat = null) {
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
        const c = pat ? patColor(Wd[k * 3], Wd[k * 3 + 1], Wd[k * 3 + 2], T[k] + part.seed, rgb, pat) : rgb;
        D[i] += (c[0] - D[i]) * a; D[i + 1] += (c[1] - D[i + 1]) * a; D[i + 2] += (c[2] - D[i + 2]) * a;
      }
      part.dirty = true;
    }
  }

  // see-through, for the Ghost power
  setOpacity(a) {
    if (this.opacity === a) return;
    this.opacity = a;
    for (const p of this.parts) { p.material.transparent = a < 1; p.material.opacity = a; p.material.depthWrite = a >= 1; p.material.needsUpdate = true; }
  }

  fillPart(part, rgb) {
    const D = part.data;
    for (const t of part.texels) { const i = t * 4; D[i] = rgb[0]; D[i + 1] = rgb[1]; D[i + 2] = rgb[2]; }
    part.dirty = true;
  }

  // Fill covers the whole region you tapped: head, body, one arm or one leg
  fillGroup(part, rgb, pat = null) {
    for (const p of this.parts) {
      if (p.region !== part.region) continue;
      if (!pat) { this.fillPart(p, rgb); continue; }
      p.updateWorld(); const Wd = p.world, T = p.texels, D = p.data;
      for (let k = 0; k < T.length; k++) {
        const c = patColor(Wd[k * 3], Wd[k * 3 + 1], Wd[k * 3 + 2], T[k] + p.seed, rgb, pat); const i = T[k] * 4;
        D[i] = c[0]; D[i + 1] = c[1]; D[i + 2] = c[2];
      }
      p.dirty = true;
    }
  }

  fillAll(rgb) { for (const p of this.parts) this.fillPart(p, rgb); }

  flush() { for (const p of this.parts) p.flush(); }

  // all paint textures packed into one picture, for sending to friends
  atlasLayout() {
    const W = 512; let x = 0, y = 0, rowH = 0; const list = [];
    for (const p of this.parts) { if (x + p.w > W) { x = 0; y += rowH; rowH = 0; } list.push({ p, x, y }); x += p.w; rowH = Math.max(rowH, p.h); }
    return { list, w: W, h: y + rowH };
  }
  paintImage(quality = 0.8, scale = 1) {
    const L = this.atlasLayout(); const c = document.createElement('canvas'); c.width = L.w; c.height = L.h;
    const g = c.getContext('2d');
    for (const { p, x, y } of L.list) g.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.w, p.h), x, y);
    if (scale === 1) return c.toDataURL('image/jpeg', quality);
    const s = document.createElement('canvas'); s.width = Math.round(L.w * scale); s.height = Math.round(L.h * scale);
    s.getContext('2d').drawImage(c, 0, 0, s.width, s.height);
    return s.toDataURL('image/jpeg', quality);
  }
  applyImage(url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const L = this.atlasLayout(); const c = document.createElement('canvas'); c.width = L.w; c.height = L.h;
        const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, L.w, L.h);
        for (const { p, x, y } of L.list) { p.data.set(g.getImageData(x, y, p.w, p.h).data); p.dirty = true; }
        this.flush(); resolve(true);
      };
      img.onerror = () => resolve(false);
      img.src = url;
    });
  }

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

// Small silhouette pictures of every pose, for the pose picker.
export function poseThumbnails(renderer, size = 96, color = '#1d1a33') {
  const fig = new Figure({ name: 'thumb' });
  const scene = new THREE.Scene(); scene.add(fig.root);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  fig.setOverride(mat);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  const rt = new THREE.WebGLRenderTarget(size, size);
  const buf = new Uint8Array(size * size * 4);
  const prevRT = renderer.getRenderTarget(); const prevClear = new THREE.Color(); renderer.getClearColor(prevClear); const prevA = renderer.getClearAlpha();
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d'); const img = ctx.createImageData(size, size);
  const ink = new THREE.Color(color); const out = {};
  for (const name of POSE_ORDER) {
    fig.setPose(name); fig.root.rotation.y = name === 'lie' ? 0.35 : 0.5;
    for (let i = 0; i < 3; i++) fig.update(1, { frozen: true });
    fig.root.updateMatrixWorld(true);
    const box = new THREE.Box3(); for (const p of fig.parts) box.expandByObject(p.mesh);
    const c = box.getCenter(new THREE.Vector3()); const r = box.getSize(new THREE.Vector3()).length() / 2;
    cam.position.set(c.x + 0.3, c.y + 0.25, c.z + r / Math.tan(THREE.MathUtils.degToRad(15)) * 1.05);
    cam.lookAt(c); cam.updateProjectionMatrix();
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, size, size, buf);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const s = ((size - 1 - y) * size + x) * 4, d = (y * size + x) * 4;
      img.data[d] = ink.r * 255; img.data[d + 1] = ink.g * 255; img.data[d + 2] = ink.b * 255; img.data[d + 3] = buf[s + 3];
    }
    ctx.putImageData(img, 0, 0);
    out[name] = canvas.toDataURL();
  }
  renderer.setRenderTarget(prevRT); renderer.setClearColor(prevClear, prevA);
  rt.dispose(); mat.dispose(); fig.dispose();
  return out;
}
