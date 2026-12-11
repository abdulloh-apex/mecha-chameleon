// Stage engine: builds a map from boxes, cylinders and walls, keeps tight
// hitboxes (boxes and circles), a walking graph for seekers, hiding spots for
// bots, and merges everything static into a few meshes so big maps run fast.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './lib/RoundedBoxGeometry.js';
import * as T from './textures.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Box with uvs measured in world units (tile = texture repeat length).
// Pass ox/oy/oz to line patterns up with the world (walls, floors).
export function boxGeometry(w, h, d, tile = 1, o = null) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (tile > 0) {
    const uv = g.attributes.uv;
    const spans = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    // per-face offsets so neighbouring boxes continue the same pattern
    const offs = o ? [[-(o.z + d), o.y], [o.z, o.y], [o.x, -(o.z + d)], [o.x, o.z], [o.x, o.y], [-(o.x + w), o.y]] : null;
    for (let i = 0; i < uv.count; i++) {
      const f = Math.floor(i / 4); const [su, sv] = spans[f];
      let u = uv.getX(i) * su, v = uv.getY(i) * sv;
      if (offs) { u += offs[f][0]; v += offs[f][1]; }
      uv.setXY(i, u / tile, v / tile);
    }
  }
  return g;
}

const _c = new THREE.Color();
// Color (sRGB 0-255) of a surface where a ray hit it.
export function sampleHit(hit, out) {
  const obj = hit.object;
  if (obj.userData.sampler) return obj.userData.sampler(hit, out);
  let m = obj.material;
  if (Array.isArray(m)) m = m[hit.face ? hit.face.materialIndex : 0] || m[0];
  let r = 255, g = 255, b = 255;
  if (m.map && hit.uv && m.map.userData.pixels) {
    T.sampleTexture(m.map, hit.uv, out); r = out[0]; g = out[1]; b = out[2];
  }
  if (obj.isInstancedMesh && obj.instanceColor && hit.instanceId != null) obj.getColorAt(hit.instanceId, _c);
  else _c.copy(m.color);
  _c.convertLinearToSRGB();
  out[0] = r * _c.r; out[1] = g * _c.g; out[2] = b * _c.b;
  return out;
}

// ---------- binary heap for path finding ----------
class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(id, f) {
    const a = this.a; a.push([f, id]); let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
  }
  pop() {
    const a = this.a; const top = a[0]; const last = a.pop();
    if (a.length) {
      a[0] = last; let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1; let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m;
      }
    }
    return top[1];
  }
}

export class Stage {
  constructor(def) {
    this.def = def;
    this.id = def.id;
    this.name = def.name;
    this.W = def.size[0];
    this.D = def.size[1];
    this.wallH = def.wallH || 4.6;
    this.group = new THREE.Group();
    this.colliders = [];
    this.pickables = [];
    this.mats = new Map();
    this.frame = { x: 0, z: 0, rot: 0 };
    this.texCache = new Map();
    this.doors = [];
    this.buildBase();
    def.build(this, T);
    this.finalize();
    this.buildNav();
    this.buildSpots();
  }

  dispose() {
    if (this.shaftMat) this.shaftMat.dispose();
    this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    for (const m of this.mats.values()) {
      if (m.map) m.map.dispose();
      if (m.userData.basic) m.userData.basic.dispose();
      m.dispose();
    }
  }

  // texture made once per map, by key
  tex(key, make) {
    let t = this.texCache.get(key);
    if (!t) { t = make(); this.texCache.set(key, t); }
    return t;
  }

  // ---------- building helpers ----------
  mat(color = '#ffffff', tex = null) {
    const key = color + '|' + (tex ? tex.uuid : '');
    let m = this.mats.get(key);
    if (!m) {
      m = new THREE.MeshLambertMaterial({ color: new THREE.Color(color), map: tex || null });
      this.mats.set(key, m);
    }
    return m;
  }

  addMesh(geo, material, { cast = true, receive = true, pick = true } = {}) {
    const m = new THREE.Mesh(geo, material);
    m.castShadow = cast; m.receiveShadow = receive;
    this.group.add(m);
    if (pick) this.pickables.push(m);
    return m;
  }

  // a soft beam of daylight from a window into the room (local frame: window at z=0 facing +z)
  shaft({ x = 0, y = 0.85, w = 1.2, h = 1.0, len = 2.6, drop = 0.75, strength = 0.22 } = {}) {
    const top = y + h, d0 = 0.06;
    const fz = d0 + Math.min(len, top / drop);      // where the beam meets the floor
    const loc = [
      [-w / 2, top, d0], [w / 2, top, d0], [w / 2, y, d0], [-w / 2, y, d0],                       // window end
      [-w / 2, Math.max(0.02, top - (fz - d0) * drop), fz], [w / 2, Math.max(0.02, top - (fz - d0) * drop), fz],
      [w / 2, 0.02, Math.min(fz + h * 0.9, fz + 1.2)], [-w / 2, 0.02, Math.min(fz + h * 0.9, fz + 1.2)],
    ];
    const pos = [], col = [], idx = [];
    const warm = [1, 0.93, 0.78];
    loc.forEach(([lx, ly, lz], i) => {
      const [wx, wz] = this.tf(lx, lz);
      pos.push(wx, ly, wz);
      const k = i < 4 ? strength : 0; col.push(warm[0] * k, warm[1] * k, warm[2] * k);
    });
    for (const [a, b, c, d] of [[0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]]) idx.push(a, b, c, a, c, d);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    if (!this.shaftMat) this.shaftMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const m = new THREE.Mesh(geo, this.shaftMat); m.userData.keep = true; m.userData.noAO = true; m.renderOrder = 2;
    this.group.add(m);
    return m;
  }

  at(x, z, rot, fn) {
    const prev = this.frame;
    // frames nest: local coordinates inside an `at` are relative to it
    const [wx, wz] = this.tf(x, z);
    this.frame = { x: wx, z: wz, rot: (((prev.rot + rot) % 4) + 4) % 4 };
    fn();
    this.frame = prev;
  }

  tf(lx, lz, w = 0, d = 0) {
    const { x, z, rot } = this.frame;
    switch (rot) {
      case 1: return [x + lz, z - lx, d, w];
      case 2: return [x - lx, z - lz, w, d];
      case 3: return [x - lz, z + lx, d, w];
      default: return [x + lx, z + lz, w, d];
    }
  }

  // box collider in local coordinates
  collider(lx0, y0, lz0, lx1, y1, lz1, opts = {}) {
    const [ax, az] = this.tf(lx0, lz0);
    const [bx, bz] = this.tf(lx1, lz1);
    const c = {
      box: new THREE.Box3(
        new THREE.Vector3(Math.min(ax, bx), y0, Math.min(az, bz)),
        new THREE.Vector3(Math.max(ax, bx), y1, Math.max(az, bz))),
      hideTop: !!opts.hideTop, wall: !!opts.wall,
    };
    this.colliders.push(c);
    return c;
  }

  // round collider (for pots, buckets, poles...)
  circle(lx, lz, r, y0, y1, opts = {}) {
    const [x, z] = this.tf(lx, lz);
    const c = {
      box: new THREE.Box3(new THREE.Vector3(x - r, y0, z - r), new THREE.Vector3(x + r, y1, z + r)),
      circle: { x, z, r }, hideTop: !!opts.hideTop,
    };
    this.colliders.push(c);
    return c;
  }

  // box with y = bottom
  box(o) {
    const { y = 0, h, color = '#ffffff', tex = null, tile = 1, round = 0, collide = true, cast = true,
      receive = true, hideTop = false, pick = true, world = false } = o;
    const [x, z, w, d] = this.tf(o.x || 0, o.z || 0, o.w, o.d);
    const geo = round > 0 && !tex ? new RoundedBoxGeometry(w, h, d, 2, Math.min(round, w / 2, h / 2, d / 2))
      : boxGeometry(w, h, d, tex ? tile : 0, world ? { x: x - w / 2, y, z: z - d / 2 } : null);
    const m = this.addMesh(geo, this.mat(color, tex), { cast, receive, pick });
    m.position.set(x, y + h / 2, z);
    if (collide) {
      this.colliders.push({ box: new THREE.Box3(new THREE.Vector3(x - w / 2, y, z - d / 2), new THREE.Vector3(x + w / 2, y + h, z + d / 2)), hideTop, wall: !!o.wall });
    }
    return m;
  }

  // cylinder: axis 'y' (standing, y = bottom) or 'x'/'z' (lying, y = bottom)
  cyl(o) {
    const { y = 0, r, rTop = r, h, color = '#ffffff', tex = null, capTex = null, capColor = null, seg = 22, collide = true,
      cast = true, hideTop = false, tile = 0 } = o;
    let axis = o.axis || 'y';
    const [x, z] = this.tf(o.x || 0, o.z || 0);
    if (axis !== 'y' && this.frame.rot % 2 === 1) axis = axis === 'x' ? 'z' : 'x';
    const geo = new THREE.CylinderGeometry(rTop, r, h, seg, 1, false);
    if (tex && tile > 0) {
      const uv = geo.attributes.uv; const sideCount = (seg + 1) * 2;
      for (let i = 0; i < sideCount; i++) uv.setXY(i, uv.getX(i) * (Math.PI * 2 * r) / tile, uv.getY(i) * h / tile);
    }
    const side = this.mat(color, tex);
    const cap = capTex || capColor ? this.mat(capColor || color, capTex) : side;
    const m = this.addMesh(geo, [side, cap, cap], { cast });
    const R = Math.max(r, rTop);
    if (axis === 'y') {
      m.position.set(x, y + h / 2, z);
      if (collide) this.colliders.push({ box: new THREE.Box3(new THREE.Vector3(x - R, y, z - R), new THREE.Vector3(x + R, y + h, z + R)), circle: { x, z, r: R }, hideTop });
    } else if (axis === 'x') {
      m.rotation.z = Math.PI / 2; m.position.set(x, y + R, z);
      if (collide) this.colliders.push({ box: new THREE.Box3(new THREE.Vector3(x - h / 2, y, z - R), new THREE.Vector3(x + h / 2, y + 2 * R, z + R)), hideTop });
    } else {
      m.rotation.x = Math.PI / 2; m.position.set(x, y + R, z);
      if (collide) this.colliders.push({ box: new THREE.Box3(new THREE.Vector3(x - R, y, z - h / 2), new THREE.Vector3(x + R, y + 2 * R, z + h / 2)), hideTop });
    }
    return m;
  }

  cone(o) {
    const { y = 0, r, h, color = '#ffffff', axis = 'y', flip = false, collide = false, seg = 20 } = o;
    const [x, z] = this.tf(o.x || 0, o.z || 0);
    let ax = axis;
    if (ax !== 'y' && this.frame.rot % 2 === 1) ax = ax === 'x' ? 'z' : 'x';
    const m = this.addMesh(new THREE.ConeGeometry(r, h, seg), this.mat(color, o.tex || null));
    if (ax === 'y') { m.position.set(x, y + h / 2, z); if (flip) m.rotation.x = Math.PI; }
    else if (ax === 'x') { m.rotation.z = flip ? Math.PI / 2 : -Math.PI / 2; m.position.set(x, y + r, z); }
    else { m.rotation.x = flip ? -Math.PI / 2 : Math.PI / 2; m.position.set(x, y + r, z); }
    if (collide) this.colliders.push(ax === 'y' ? { box: new THREE.Box3().setFromObject(m), circle: { x, z, r: r * 0.8 } } : { box: new THREE.Box3().setFromObject(m) });
    return m;
  }

  sphere(o) {
    const { y = 0, r, color = '#ffffff', tex = null, sx = 1, sy = 1, sz = 1, collide = true, hideTop = false } = o;
    const [x, z] = this.tf(o.x || 0, o.z || 0);
    const m = this.addMesh(new THREE.SphereGeometry(r, 24, 16), this.mat(color, tex));
    m.scale.set(sx, sy, sz);
    m.position.set(x, y + r * sy, z);
    if (collide) {
      const R = r * Math.max(sx, sz) * 0.88;
      this.colliders.push({ box: new THREE.Box3(new THREE.Vector3(x - R, y, z - R), new THREE.Vector3(x + R, y + 2 * r * sy, z + R)), circle: { x, z, r: R }, hideTop });
    }
    return m;
  }

  torus(o) {
    const { y = 0, R, r, color = '#ffffff', tex = null, collide = true, flat = true } = o;
    const [x, z] = this.tf(o.x || 0, o.z || 0);
    const m = this.addMesh(new THREE.TorusGeometry(R, r, 14, 32), this.mat(color, tex));
    if (flat) { m.rotation.x = Math.PI / 2; m.position.set(x, y + r, z); }
    else { m.position.set(x, y + R + r, z); m.rotation.y = (o.rotY || 0) + this.frame.rot * Math.PI / 2; }
    if (collide) this.colliders.push({ box: new THREE.Box3().setFromObject(m), circle: flat ? { x, z, r: R + r } : null });
    return m;
  }

  // flat patch of flooring for one room (sits on the base floor)
  floor(x0, z0, x1, z1, tex, tile = 2, color = '#ffffff') {
    const w = x1 - x0, d = z1 - z0;
    const m = this.addMesh(boxGeometry(w, 0.02, d, tile, { x: x0, y: 0, z: z0 }), this.mat(color, tex), { cast: false });
    m.position.set((x0 + x1) / 2, -0.01, (z0 + z1) / 2);
    return m;
  }

  // Wall from (x0,z0) to (x1,z1), axis aligned, with doorways.
  // sides: for walls along x use { n, s }, along z use { w, e }; each { tex, tile, color }.
  wall(x0, z0, x1, z1, { h = this.wallH, t = 0.2, doors = [], trim = '#ffffff', cap = '#f2efe9', ...sides } = {}) {
    const alongX = Math.abs(z1 - z0) < 1e-6;
    const a0 = alongX ? Math.min(x0, x1) : Math.min(z0, z1), a1 = alongX ? Math.max(x0, x1) : Math.max(z0, z1);
    const c = alongX ? z0 : x0;
    const sideA = alongX ? sides.n : sides.w, sideB = alongX ? sides.s : sides.e;   // -z / -x face, +z / +x face
    const capM = this.mat(cap);
    const matA = sideA ? this.mat(sideA.color || '#ffffff', sideA.tex || null) : capM;
    const matB = sideB ? this.mat(sideB.color || '#ffffff', sideB.tex || null) : capM;
    const tileA = sideA && sideA.tile || 2, tileB = sideB && sideB.tile || 2;
    const segs = []; let cur = a0;
    const ds = doors.slice().sort((p, q) => p.at - q.at);
    for (const dr of ds) {
      this.doors.push(alongX ? { x: dr.at, z: c, w: dr.w } : { x: c, z: dr.at, w: dr.w });
      const s = dr.at - dr.w / 2, e = dr.at + dr.w / 2;
      if (s > cur) segs.push([cur, s, 0, h]);
      segs.push([s, e, dr.h || 1.85, h, dr]);
      cur = e;
    }
    if (cur < a1) segs.push([cur, a1, 0, h]);
    for (const [s, e, y0, y1, dr] of segs) {
      const len = e - s, hh = y1 - y0; if (len <= 0.001 || hh <= 0.001) continue;
      const mid = (s + e) / 2;
      const geo = new THREE.BoxGeometry(alongX ? len : t, hh, alongX ? t : len);
      // world-aligned uvs so wallpaper continues across doorways
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        const f = Math.floor(i / 4); let u = uv.getX(i), v = uv.getY(i);
        const along = (alongX ? (f === 5 ? (1 - u) : u) : (f === 0 ? (1 - u) : u)) * len + s;
        const tile = (alongX ? (f === 5 ? tileA : tileB) : (f === 1 ? tileA : tileB));
        uv.setXY(i, (alongX ? (f === 5 ? -along : along) : (f === 0 ? -along : along)) / tile, (v * hh + y0) / tile);
      }
      // groups: +x, -x, +y, -y, +z, -z
      const mats = alongX ? [capM, capM, capM, capM, matB, matA] : [matB, matA, capM, capM, capM, capM];
      const m = this.addMesh(geo, mats);
      if (alongX) m.position.set(mid, y0 + hh / 2, c); else m.position.set(c, y0 + hh / 2, mid);
      const hw = alongX ? len / 2 : t / 2, hd = alongX ? t / 2 : len / 2;
      const px = alongX ? mid : c, pz = alongX ? c : mid;
      this.colliders.push({ box: new THREE.Box3(new THREE.Vector3(px - hw, y0, pz - hd), new THREE.Vector3(px + hw, y1, pz + hd)), wall: true });
      if (y0 === 0) {
        // baseboards on both sides
        for (const sgn of [-1, 1]) {
          const bb = this.addMesh(new THREE.BoxGeometry(alongX ? len : 0.04, 0.14, alongX ? 0.04 : len), this.mat(trim), { cast: false });
          if (alongX) bb.position.set(mid, 0.07, c + sgn * (t / 2 + 0.02)); else bb.position.set(c + sgn * (t / 2 + 0.02), 0.07, mid);
        }
      } else if (dr && dr.frame !== false) {
        // door frame
        const fw = 0.07, fd = t + 0.06;
        for (const end of [s, e]) {
          const j = this.addMesh(new THREE.BoxGeometry(alongX ? fw : fd, y0, alongX ? fd : fw), this.mat(trim), { cast: false });
          if (alongX) j.position.set(end, y0 / 2, c); else j.position.set(c, y0 / 2, end);
        }
        const top = this.addMesh(new THREE.BoxGeometry(alongX ? len + fw : fd, fw, alongX ? fd : len + fw), this.mat(trim), { cast: false });
        if (alongX) top.position.set(mid, y0, c); else top.position.set(c, y0, mid);
      }
    }
  }

  // ---------- room shell for single-room maps ----------
  buildBase() {
    const { W, D } = this; const d = this.def;
    // base floor under everything
    const baseTex = d.floor ? d.floor.tex() : null;
    const floor = this.addMesh(boxGeometry(W + 1, 0.3, D + 1, d.floor ? d.floor.tile : 2, { x: -W / 2 - 0.5, y: 0, z: -D / 2 - 0.5 }),
      this.mat((d.floor && d.floor.color) || '#d8d2c8', baseTex), { cast: false });
    floor.position.set(0, -0.17, 0);
    if (d.walls) {
      const H = this.wallH; const t = 0.5;
      const w = d.walls; const side = (k) => ({ tex: w[k].tex(), tile: w[k].tile, color: w[k].color });
      this.wall(-W / 2 - t, -D / 2 - t / 2, W / 2 + t, -D / 2 - t / 2, { h: H, t, s: side('n'), trim: d.trim, cap: d.trim || '#ffffff' });
      this.wall(-W / 2 - t, D / 2 + t / 2, W / 2 + t, D / 2 + t / 2, { h: H, t, n: side('s'), trim: d.trim, cap: d.trim || '#ffffff' });
      this.wall(-W / 2 - t / 2, -D / 2, -W / 2 - t / 2, D / 2, { h: H, t, e: side('w'), trim: d.trim, cap: d.trim || '#ffffff' });
      this.wall(W / 2 + t / 2, -D / 2, W / 2 + t / 2, D / 2, { h: H, t, w: side('e'), trim: d.trim, cap: d.trim || '#ffffff' });
    }
    // outside ground so looking over the walls never shows a void
    const g = new THREE.Mesh(new THREE.CircleGeometry(Math.max(W, D) * 2.5, 48), new THREE.MeshLambertMaterial({ color: new THREE.Color(d.outside || '#9fd18b') }));
    g.rotation.x = -Math.PI / 2; g.position.y = -0.34; g.receiveShadow = true;
    this.group.add(g);
  }

  // ---------- merge static meshes and index colliders ----------
  finalize() {
    // spatial grid for colliders
    this.cell = 2;
    this.grid = new Map();
    this.colliders.forEach((c, i) => {
      c.id = i;
      const b = c.box;
      for (let gx = Math.floor(b.min.x / this.cell); gx <= Math.floor(b.max.x / this.cell); gx++)
        for (let gz = Math.floor(b.min.z / this.cell); gz <= Math.floor(b.max.z / this.cell); gz++) {
          const k = gx * 10007 + gz; let a = this.grid.get(k); if (!a) { a = []; this.grid.set(k, a); } a.push(c);
        }
    });
    this.stamp = new Int32Array(this.colliders.length); this.stampN = 0;
    // merge by material, shadow flags and 12 m chunk
    const buckets = new Map(); const keep = [];
    const CH = this.W * this.D > 1500 ? 22 : 12;   // bigger pieces on huge maps: fewer draw calls
    const pickSet = new Set(this.pickables);
    this.group.updateMatrixWorld(true);
    for (const m of this.group.children.slice()) {
      if (!m.isMesh || m.isInstancedMesh || m.userData.keep) { keep.push(m); continue; }
      const geo = m.geometry; if (!geo.index) { keep.push(m); continue; }
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const groups = geo.groups.length ? geo.groups : [{ start: 0, count: geo.index.count, materialIndex: 0 }];
      const chunk = Math.floor(m.position.x / CH) + ',' + Math.floor(m.position.z / CH);
      for (const gr of groups) {
        const mat = mats[gr.materialIndex] || mats[0];
        const key = mat.uuid + '|' + m.castShadow + '|' + m.receiveShadow + '|' + chunk + '|' + pickSet.has(m);
        let b = buckets.get(key);
        if (!b) { b = { mat, cast: m.castShadow, receive: m.receiveShadow, pick: pickSet.has(m), items: [] }; buckets.set(key, b); }
        b.items.push({ geo, matrix: m.matrixWorld.clone(), start: gr.start, count: gr.count });
      }
      this.group.remove(m);
    }
    const merged = [];
    for (const b of buckets.values()) {
      let vc = 0, ic = 0;
      for (const it of b.items) { vc += it.geo.attributes.position.count; ic += it.count; }
      const pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3), uv = new Float32Array(vc * 2);
      const idx = vc > 65535 ? new Uint32Array(ic) : new Uint16Array(ic);
      let vo = 0, io = 0; const v = new THREE.Vector3(); const nm = new THREE.Matrix3();
      for (const it of b.items) {
        const g = it.geo; const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
        nm.getNormalMatrix(it.matrix);
        for (let i = 0; i < P.count; i++) {
          v.fromBufferAttribute(P, i).applyMatrix4(it.matrix); pos.set([v.x, v.y, v.z], (vo + i) * 3);
          v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.set([v.x, v.y, v.z], (vo + i) * 3);
          if (U) { uv[(vo + i) * 2] = U.getX(i); uv[(vo + i) * 2 + 1] = U.getY(i); }
        }
        const src = g.index.array;
        for (let k = 0; k < it.count; k++) idx[io + k] = src[it.start + k] + vo;
        vo += P.count; io += it.count;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.computeBoundingSphere(); geo.computeBoundingBox();
      const mesh = new THREE.Mesh(geo, b.mat); mesh.castShadow = b.cast; mesh.receiveShadow = b.receive;
      this.group.add(mesh); merged.push(mesh);
      if (b.pick) this.pickables.push(mesh);
    }
    const old = new Set();
    for (const b of buckets.values()) for (const it of b.items) old.add(it.geo);
    for (const g of old) g.dispose();
    this.pickables = this.pickables.filter(m => m.parent === this.group);
    this.meshCount = merged.length + keep.length;
  }

  // colliders near a rectangle (each returned once)
  near(x0, z0, x1, z1) {
    if (!this.grid) return this.colliders;   // while the map is still being built
    const out = []; const s = ++this.stampN;
    for (let gx = Math.floor(x0 / this.cell); gx <= Math.floor(x1 / this.cell); gx++)
      for (let gz = Math.floor(z0 / this.cell); gz <= Math.floor(z1 / this.cell); gz++) {
        const a = this.grid.get(gx * 10007 + gz); if (!a) continue;
        for (const c of a) if (this.stamp[c.id] !== s) { this.stamp[c.id] = s; out.push(c); }
      }
    return out;
  }

  // ---------- queries ----------
  isFree(x, z, r, y0 = 0, h = 1.4, ignoreLow = false) {
    const hw = this.W / 2, hd = this.D / 2;
    if (x < -hw + r || x > hw - r || z < -hd + r || z > hd - r) return false;
    for (const c of this.near(x - r, z - r, x + r, z + r)) {
      const b = c.box;
      if (b.max.y <= y0 + 0.02 || b.min.y >= y0 + h) continue;
      if (ignoreLow && b.max.y < y0 + 0.62) continue;
      if (c.circle) {
        const dx = x - c.circle.x, dz = z - c.circle.z, rr = r + c.circle.r;
        if (dx * dx + dz * dz < rr * rr) return false;
        continue;
      }
      const cx = clamp(x, b.min.x, b.max.x), cz = clamp(z, b.min.z, b.max.z);
      const dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz < r * r) return false;
    }
    return true;
  }

  segmentFree(ax, az, bx, bz, r, ignoreLow = true, y0 = 0, h = 1.4) {
    const len = Math.hypot(bx - ax, bz - az); const n = Math.max(1, Math.ceil(len / 0.2));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      if (!this.isFree(ax + (bx - ax) * t, az + (bz - az) * t, r, y0, h, ignoreLow)) return false;
    }
    return true;
  }

  // highest surface under a circle that is at most `step` above yRef
  groundAt(x, z, r, yRef, step = 0.36) {
    let g = 0; const rr = r * 0.6;
    for (const c of this.near(x - rr, z - rr, x + rr, z + rr)) {
      const b = c.box;
      if (b.max.y > yRef + step) continue;
      if (c.circle) {
        const dx = x - c.circle.x, dz = z - c.circle.z, R = c.circle.r + rr;
        if (dx * dx + dz * dz > R * R) continue;
      } else if (x + rr < b.min.x || x - rr > b.max.x || z + rr < b.min.z || z - rr > b.max.z) continue;
      if (b.max.y > g) g = b.max.y;
    }
    return g;
  }

  // push a cylinder (feet at y, height h) out of colliders; returns pushed pos
  resolve(pos, r, h, step = 0.36) {
    const hw = this.W / 2 - r, hd = this.D / 2 - r;
    pos.x = clamp(pos.x, -hw, hw); pos.z = clamp(pos.z, -hd, hd);
    for (let it = 0; it < 2; it++) {
      for (const c of this.near(pos.x - r, pos.z - r, pos.x + r, pos.z + r)) {
        const b = c.box;
        if (b.max.y <= pos.y + step || b.min.y >= pos.y + h) continue;
        if (c.circle) {
          const dx = pos.x - c.circle.x, dz = pos.z - c.circle.z; const d = Math.hypot(dx, dz); const R = c.circle.r + r;
          if (d >= R) continue;
          if (d > 1e-6) { pos.x = c.circle.x + dx / d * R; pos.z = c.circle.z + dz / d * R; } else pos.x += R;
          continue;
        }
        const cx = clamp(pos.x, b.min.x, b.max.x), cz = clamp(pos.z, b.min.z, b.max.z);
        const dx = pos.x - cx, dz = pos.z - cz; const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2); const push = r - d;
          pos.x += dx / d * push; pos.z += dz / d * push;
        } else {
          const l = pos.x - b.min.x, rr = b.max.x - pos.x, f = pos.z - b.min.z, bk = b.max.z - pos.z;
          const m = Math.min(l, rr, f, bk);
          if (m === l) pos.x = b.min.x - r; else if (m === rr) pos.x = b.max.x + r;
          else if (m === f) pos.z = b.min.z - r; else pos.z = b.max.z + r;
        }
      }
    }
    return pos;
  }

  // distance along a ray to the first collider (or Infinity)
  rayDistance(origin, dir, maxDist) {
    const ray = new THREE.Ray(origin, dir); const hit = new THREE.Vector3(); let best = Infinity;
    const ex = origin.x + dir.x * maxDist, ez = origin.z + dir.z * maxDist;
    for (const c of this.near(Math.min(origin.x, ex), Math.min(origin.z, ez), Math.max(origin.x, ex), Math.max(origin.z, ez))) {
      if (c.box.containsPoint(origin)) continue;
      if (ray.intersectBox(c.box, hit)) {
        const d = hit.distanceTo(origin);
        if (d < best && d <= maxDist) best = d;
      }
    }
    return best;
  }

  lineOfSight(a, b) {
    const dir = new THREE.Vector3().subVectors(b, a); const len = dir.length(); dir.normalize();
    return this.rayDistance(a, dir, len) >= len - 0.3;
  }

  // ---------- navigation for seekers ----------
  buildNav() {
    const step = 0.5, r = 0.5; const nodes = []; const grid = new Map();
    const hw = this.W / 2, hd = this.D / 2;
    for (let x = -hw + 0.75; x <= hw - 0.75; x += step) {
      for (let z = -hd + 0.75; z <= hd - 0.75; z += step) {
        if (this.isFree(x, z, r, 0, 1.6, true)) {
          const n = { id: nodes.length, x, z, edges: [] };
          nodes.push(n); grid.set(Math.round(x / step) + ',' + Math.round(z / step), n);
        }
      }
    }
    for (const n of nodes) {
      const gx = Math.round(n.x / step), gz = Math.round(n.z / step);
      for (const [dx, dz] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
        const m = grid.get((gx + dx) + ',' + (gz + dz));
        if (m && this.segmentFree(n.x, n.z, m.x, m.z, 0.45, true, 0, 1.6)) {
          const d = Math.hypot(m.x - n.x, m.z - n.z);
          n.edges.push([m.id, d]); m.edges.push([n.id, d]);
        }
      }
    }
    // keep the biggest connected group only
    const comp = new Int32Array(nodes.length).fill(-1); let best = -1, bestSize = 0, ci = 0;
    for (const n of nodes) {
      if (comp[n.id] >= 0) continue;
      const stack = [n.id]; comp[n.id] = ci; let size = 0;
      while (stack.length) { const k = stack.pop(); size++; for (const [e] of nodes[k].edges) if (comp[e] < 0) { comp[e] = ci; stack.push(e); } }
      if (size > bestSize) { bestSize = size; best = ci; }
      ci++;
    }
    this.nav = nodes.filter(n => comp[n.id] === best);
    this.navAll = nodes; this.navComp = comp; this.navMain = best;
    this.navGrid = new Map();
    for (const n of this.nav) {
      const k = Math.floor(n.x / 2) + ',' + Math.floor(n.z / 2);
      let a = this.navGrid.get(k); if (!a) { a = []; this.navGrid.set(k, a); } a.push(n);
    }
  }

  nearestNode(x, z) {
    let best = null, bd = Infinity;
    for (let ring = 0; ring < 30 && !best; ring++) {
      const cx = Math.floor(x / 2), cz = Math.floor(z / 2);
      for (let gx = cx - ring; gx <= cx + ring; gx++) for (let gz = cz - ring; gz <= cz + ring; gz++) {
        if (Math.max(Math.abs(gx - cx), Math.abs(gz - cz)) !== ring) continue;
        const a = this.navGrid.get(gx + ',' + gz); if (!a) continue;
        for (const n of a) { const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; best = n; } }
      }
      if (best && ring > 0) break;
    }
    return best;
  }

  findPath(fx, fz, tx, tz) {
    const a = this.nearestNode(fx, fz), b = this.nearestNode(tx, tz);
    if (!a || !b) return [{ x: tx, z: tz }];
    const N = this.navAll.length;
    const g = new Float32Array(N).fill(Infinity); const came = new Int32Array(N).fill(-1); const closed = new Uint8Array(N);
    const heap = new Heap(); g[a.id] = 0; heap.push(a.id, 0);
    const nodes = this.navAll; let found = false;
    while (heap.size) {
      const cur = heap.pop();
      if (closed[cur]) continue; closed[cur] = 1;
      if (cur === b.id) { found = true; break; }
      const n = nodes[cur];
      for (const [e, d] of n.edges) {
        if (closed[e]) continue;
        const ng = g[cur] + d;
        if (ng < g[e]) { g[e] = ng; came[e] = cur; const m = nodes[e]; heap.push(e, ng + Math.hypot(m.x - b.x, m.z - b.z)); }
      }
    }
    const pts = [];
    if (found) { let k = b.id; while (k >= 0) { pts.unshift({ x: nodes[k].x, z: nodes[k].z }); k = came[k]; } }
    pts.push({ x: tx, z: tz });
    // greedy shortcutting
    const out = []; let from = { x: fx, z: fz }; let i = 0;
    while (i < pts.length) {
      let j = i;
      while (j + 1 < pts.length && this.segmentFree(from.x, from.z, pts[j + 1].x, pts[j + 1].z, 0.42, true, 0, 1.6)) j++;
      out.push(pts[j]); from = pts[j]; i = j + 1;
    }
    return out;
  }

  randomNavPoint(rand = Math.random) {
    const n = this.nav[Math.floor(rand() * this.nav.length)];
    return { x: n.x, z: n.z };
  }

  // ---------- hiding spots for bots ----------
  buildSpots() {
    const spots = []; const hw = this.W / 2, hd = this.D / 2; const step = 0.6; const r = 0.24;
    const dirs = [];
    for (let k = 0; k < 8; k++) dirs.push([Math.cos(k / 8 * Math.PI * 2), Math.sin(k / 8 * Math.PI * 2)]);
    const avoid = this.def.dock;
    for (let x = -hw + 0.5; x <= hw - 0.5; x += step) {
      for (let z = -hd + 0.5; z <= hd - 0.5; z += step) {
        if (avoid && Math.hypot(x - avoid.x, z - avoid.z) < 3) continue;
        const gy = this.groundAt(x, z, r, 2.5, 3);
        if (gy > 0.02 && gy < 0.6 && this.isFree(x, z, r, gy, 1.2)) {
          spots.push({ x, y: gy, z, against: null, kind: 'raised' });
          continue;
        }
        if (gy > 0.02 || !this.isFree(x, z, r, 0, 1.2)) continue;
        // must be reachable from the walking graph
        const nn = this.nearestNode(x, z); if (!nn || Math.hypot(nn.x - x, nn.z - z) > 1.6) continue;
        let against = null;
        for (const [dx, dz] of dirs) {
          if (!this.isFree(x + dx * 0.4, z + dz * 0.4, 0.05, 0.3, 0.6)) { against = [dx, dz]; break; }
        }
        spots.push({ x, y: 0, z, against, kind: against ? 'wall' : 'floor' });
      }
    }
    for (const c of this.colliders) {
      const b = c.box;
      if (!c.hideTop) continue;
      if (b.max.x - b.min.x < 0.6 || b.max.z - b.min.z < 0.6) continue;
      if (b.max.y < 0.3 || b.max.y > 1.6) continue;
      const x = (b.min.x + b.max.x) / 2, z = (b.min.z + b.max.z) / 2;
      if (!this.isFree(x, z, 0.2, b.max.y + 0.01, 1.2)) continue;
      spots.push({ x, y: b.max.y, z, against: null, kind: 'top', base: b });
    }
    this.spots = spots;
  }

  pickSpots(n, rand, avoid = []) {
    const chosen = []; const pool = this.spots.slice();
    const weight = s => (s.kind === 'wall' ? 3 : s.kind === 'top' ? 2.5 : s.kind === 'raised' ? 2 : 0.8);
    const minSep = Math.max(3.2, Math.min(this.W, this.D) / 6);
    let guard = 0;
    while (chosen.length < n && guard++ < 1500 && pool.length) {
      let total = 0; for (const s of pool) total += weight(s);
      let t = rand() * total; let pick = pool[0];
      for (const s of pool) { t -= weight(s); if (t <= 0) { pick = s; break; } }
      const sep = guard > 900 ? 2 : minSep;
      if (chosen.concat(avoid).every(c => Math.hypot(c.x - pick.x, c.z - pick.z) > sep)) chosen.push(pick);
      pool.splice(pool.indexOf(pick), 1);
    }
    return chosen;
  }
}
