// Stage building: rooms, props, colliders, the seekers' walking graph and
// hiding spots for the bot chameleons.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './lib/RoundedBoxGeometry.js';
import * as T from './textures.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function boxGeometry(w, h, d, tile = 1) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (tile > 0) {
    const uv = g.attributes.uv;
    const spans = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let i = 0; i < uv.count; i++) {
      const [su, sv] = spans[Math.floor(i / 4)];
      uv.setXY(i, uv.getX(i) * su / tile, uv.getY(i) * sv / tile);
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
    this.buildRoom();
    def.build(this, T);
    this.group.updateMatrixWorld(true);
    this.buildNav();
    this.buildSpots();
  }

  dispose() {
    this.group.traverse(o => {
      if (o.geometry) o.geometry.dispose();
    });
    for (const m of this.mats.values()) { if (m.map) m.map.dispose(); m.dispose(); }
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

  at(x, z, rot, fn) {
    const prev = this.frame;
    this.frame = { x, z, rot: ((rot % 4) + 4) % 4 };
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

  collider(lx0, y0, lz0, lx1, y1, lz1, opts = {}) {
    const [ax, az] = this.tf(lx0, lz0);
    const [bx, bz] = this.tf(lx1, lz1);
    const c = {
      box: new THREE.Box3(
        new THREE.Vector3(Math.min(ax, bx), y0, Math.min(az, bz)),
        new THREE.Vector3(Math.max(ax, bx), y1, Math.max(az, bz))),
      hideTop: !!opts.hideTop,
      wall: !!opts.wall,
    };
    this.colliders.push(c);
    return c;
  }

  // box with y = bottom
  box(o) {
    const { y = 0, h, color = '#ffffff', tex = null, tile = 1, round = 0, collide = true, cast = true,
      receive = true, hideTop = false, pick = true } = o;
    const [x, z, w, d] = this.tf(o.x || 0, o.z || 0, o.w, o.d);
    const geo = round > 0 && !tex ? new RoundedBoxGeometry(w, h, d, 3, Math.min(round, w / 2, h / 2, d / 2))
      : boxGeometry(w, h, d, tex ? tile : 0);
    const m = this.addMesh(geo, this.mat(color, tex), { cast, receive, pick });
    m.position.set(x, y + h / 2, z);
    if (collide) {
      this.colliders.push({ box: new THREE.Box3(new THREE.Vector3(x - w / 2, y, z - d / 2), new THREE.Vector3(x + w / 2, y + h, z + d / 2)), hideTop, wall: !!o.wall });
    }
    return m;
  }

  // cylinder: axis 'y' (standing, y = bottom) or 'x'/'z' (lying, y = bottom)
  cyl(o) {
    const { y = 0, r, rTop = r, h, color = '#ffffff', tex = null, capTex = null, capColor = null, seg = 28, collide = true,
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
      if (collide) this.colliders.push({ box: new THREE.Box3(new THREE.Vector3(x - R, y, z - R), new THREE.Vector3(x + R, y + h, z + R)), hideTop });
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
    const { y = 0, r, h, color = '#ffffff', axis = 'y', flip = false, collide = false } = o;
    const [x, z] = this.tf(o.x || 0, o.z || 0);
    let ax = axis;
    if (ax !== 'y' && this.frame.rot % 2 === 1) ax = ax === 'x' ? 'z' : 'x';
    const m = this.addMesh(new THREE.ConeGeometry(r, h, 24), this.mat(color));
    if (ax === 'y') { m.position.set(x, y + h / 2, z); if (flip) m.rotation.x = Math.PI; }
    else if (ax === 'x') { m.rotation.z = flip ? Math.PI / 2 : -Math.PI / 2; m.position.set(x, y + r, z); }
    else { m.rotation.x = flip ? -Math.PI / 2 : Math.PI / 2; m.position.set(x, y + r, z); }
    if (collide) this.colliders.push({ box: new THREE.Box3().setFromObject(m) });
    return m;
  }

  sphere(o) {
    const { y = 0, r, color = '#ffffff', tex = null, sx = 1, sy = 1, sz = 1, collide = true, hideTop = false } = o;
    const [x, z] = this.tf(o.x || 0, o.z || 0);
    const m = this.addMesh(new THREE.SphereGeometry(r, 32, 20), this.mat(color, tex));
    m.scale.set(sx, sy, sz);
    m.position.set(x, y + r * sy, z);
    if (collide) {
      this.colliders.push({ box: new THREE.Box3(new THREE.Vector3(x - r * sx * 0.9, y, z - r * sz * 0.9), new THREE.Vector3(x + r * sx * 0.9, y + 2 * r * sy, z + r * sz * 0.9)), hideTop });
    }
    return m;
  }

  torus(o) {
    const { y = 0, R, r, color = '#ffffff', tex = null, collide = true, flat = true } = o;
    const [x, z] = this.tf(o.x || 0, o.z || 0);
    const m = this.addMesh(new THREE.TorusGeometry(R, r, 18, 40), this.mat(color, tex));
    if (flat) { m.rotation.x = Math.PI / 2; m.position.set(x, y + r, z); }
    else m.position.set(x, y + R + r, z);
    if (collide) this.colliders.push({ box: new THREE.Box3().setFromObject(m) });
    return m;
  }

  // ---------- room ----------
  buildRoom() {
    const { W, D } = this; const H = this.wallH; const d = this.def; const t = 0.5;
    // floor
    const floor = this.addMesh(boxGeometry(W, 0.3, D, d.floor.tile), this.mat(d.floor.color || '#ffffff', d.floor.tex()), { cast: false });
    floor.position.set(0, -0.15, 0);
    // walls (n, e, s, w)
    const walls = d.walls;
    const make = (key, x, z, w, dd) => {
      const wd = walls[key];
      const m = this.addMesh(boxGeometry(w, H, dd, wd.tile), this.mat(wd.color || '#ffffff', wd.tex()), { cast: true });
      m.position.set(x, H / 2, z);
      this.colliders.push({ box: new THREE.Box3(new THREE.Vector3(x - w / 2, 0, z - dd / 2), new THREE.Vector3(x + w / 2, H, z + dd / 2)), wall: true });
    };
    make('n', 0, -D / 2 - t / 2, W + 2 * t, t);
    make('s', 0, D / 2 + t / 2, W + 2 * t, t);
    make('w', -W / 2 - t / 2, 0, t, D);
    make('e', W / 2 + t / 2, 0, t, D);
    // baseboards and top trim
    const trim = d.trim || '#ffffff';
    const bb = 0.22, bt = 0.06;
    const tb = (x, z, w, dd, y, h) => {
      const m = this.addMesh(new THREE.BoxGeometry(w, h, dd), this.mat(trim), { cast: false });
      m.position.set(x, y + h / 2, z);
    };
    tb(0, -D / 2 + bt / 2, W, bt, 0, bb); tb(0, D / 2 - bt / 2, W, bt, 0, bb);
    tb(-W / 2 + bt / 2, 0, bt, D, 0, bb); tb(W / 2 - bt / 2, 0, bt, D, 0, bb);
    tb(0, -D / 2 - t / 2, W + 2 * t + 0.1, t + 0.1, H, 0.12); tb(0, D / 2 + t / 2, W + 2 * t + 0.1, t + 0.1, H, 0.12);
    tb(-W / 2 - t / 2, 0, t + 0.1, D + 2 * t, H, 0.12); tb(W / 2 + t / 2, 0, t + 0.1, D + 2 * t, H, 0.12);
    // outside ground so looking over the walls never shows a void
    const g = new THREE.Mesh(new THREE.CircleGeometry(90, 48), new THREE.MeshLambertMaterial({ color: new THREE.Color(d.outside || '#9fd18b') }));
    g.rotation.x = -Math.PI / 2; g.position.y = -0.32; g.receiveShadow = true;
    this.group.add(g);
  }

  // ---------- queries ----------
  isFree(x, z, r, y0 = 0, h = 1.4, ignoreLow = false) {
    const hw = this.W / 2, hd = this.D / 2;
    if (x < -hw + r || x > hw - r || z < -hd + r || z > hd - r) return false;
    for (const c of this.colliders) {
      const b = c.box;
      if (b.max.y <= y0 + 0.02 || b.min.y >= y0 + h) continue;
      if (ignoreLow && b.max.y < y0 + 0.62) continue;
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
    let g = 0;
    for (const c of this.colliders) {
      const b = c.box;
      if (b.max.y > yRef + step) continue;
      if (x + r * 0.6 < b.min.x || x - r * 0.6 > b.max.x || z + r * 0.6 < b.min.z || z - r * 0.6 > b.max.z) continue;
      if (b.max.y > g) g = b.max.y;
    }
    return g;
  }

  // push a cylinder (feet at y, height h) out of colliders; returns pushed pos
  resolve(pos, r, h, step = 0.36) {
    const hw = this.W / 2 - r, hd = this.D / 2 - r;
    pos.x = clamp(pos.x, -hw, hw); pos.z = clamp(pos.z, -hd, hd);
    for (let it = 0; it < 2; it++) {
      for (const c of this.colliders) {
        const b = c.box;
        if (b.max.y <= pos.y + step || b.min.y >= pos.y + h) continue;
        const cx = clamp(pos.x, b.min.x, b.max.x), cz = clamp(pos.z, b.min.z, b.max.z);
        let dx = pos.x - cx, dz = pos.z - cz; const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2); const push = r - d;
          pos.x += dx / d * push; pos.z += dz / d * push;
        } else {
          // centre inside: leave along the shortest side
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
  rayDistance(origin, dir, maxDist, skipWallsBelow = -1) {
    const ray = new THREE.Ray(origin, dir); const hit = new THREE.Vector3(); let best = Infinity;
    for (const c of this.colliders) {
      if (c.box.max.y < skipWallsBelow) continue;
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
    return this.rayDistance(a, dir, len) >= len - 0.35;
  }

  // ---------- navigation for seekers ----------
  buildNav() {
    const step = 1.0, r = 0.58; const nodes = []; const grid = new Map();
    const hw = this.W / 2, hd = this.D / 2;
    for (let x = -hw + 0.9; x <= hw - 0.9; x += step) {
      for (let z = -hd + 0.9; z <= hd - 0.9; z += step) {
        if (this.isFree(x, z, r, 0, 1.6, true)) {
          const n = { id: nodes.length, x, z, edges: [] };
          nodes.push(n); grid.set(Math.round(x / step) + ',' + Math.round(z / step), n);
        }
      }
    }
    for (const n of nodes) {
      const gx = Math.round(n.x / step), gz = Math.round(n.z / step);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dz) continue;
        const m = grid.get((gx + dx) + ',' + (gz + dz));
        if (m && m.id > n.id && this.segmentFree(n.x, n.z, m.x, m.z, 0.5, true, 0, 1.6)) {
          const d = Math.hypot(m.x - n.x, m.z - n.z);
          n.edges.push([m.id, d]); m.edges.push([n.id, d]);
        }
      }
    }
    // keep the biggest connected group only
    const comp = new Array(nodes.length).fill(-1); let best = -1, bestSize = 0, ci = 0;
    for (const n of nodes) {
      if (comp[n.id] >= 0) continue;
      const stack = [n.id]; comp[n.id] = ci; let size = 0;
      while (stack.length) { const k = stack.pop(); size++; for (const [e] of nodes[k].edges) if (comp[e] < 0) { comp[e] = ci; stack.push(e); } }
      if (size > bestSize) { bestSize = size; best = ci; }
      ci++;
    }
    this.nav = nodes.filter(n => comp[n.id] === best);
    this.navById = new Map(this.nav.map(n => [n.id, n]));
  }

  nearestNode(x, z) {
    let best = null, bd = Infinity;
    for (const n of this.nav) { const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; best = n; } }
    return best;
  }

  findPath(fx, fz, tx, tz) {
    const a = this.nearestNode(fx, fz), b = this.nearestNode(tx, tz);
    if (!a || !b) return [{ x: tx, z: tz }];
    const open = new Map([[a.id, 0]]); const g = new Map([[a.id, 0]]); const came = new Map(); const closed = new Set();
    const h = n => Math.hypot(n.x - b.x, n.z - b.z);
    let found = false;
    while (open.size) {
      let cur = null, cf = Infinity;
      for (const [id, f] of open) if (f < cf) { cf = f; cur = id; }
      open.delete(cur);
      if (cur === b.id) { found = true; break; }
      closed.add(cur);
      const n = this.navById.get(cur);
      for (const [e, d] of n.edges) {
        if (closed.has(e) || !this.navById.has(e)) continue;
        const ng = g.get(cur) + d;
        if (ng < (g.get(e) ?? Infinity)) { g.set(e, ng); came.set(e, cur); open.set(e, ng + h(this.navById.get(e))); }
      }
    }
    const pts = [];
    if (found) { let k = b.id; while (k !== undefined) { const n = this.navById.get(k); pts.unshift({ x: n.x, z: n.z }); k = came.get(k); } }
    pts.push({ x: tx, z: tz });
    // string pulling
    const out = [{ x: fx, z: fz }]; let i = 0;
    while (i < pts.length) {
      let j = pts.length - 1;
      const last = out[out.length - 1];
      while (j > i && !this.segmentFree(last.x, last.z, pts[j].x, pts[j].z, 0.45, true, 0, 1.6)) j--;
      out.push(pts[j]); i = j + 1;
    }
    out.shift();
    return out;
  }

  randomNavPoint(rand = Math.random) {
    const n = this.nav[Math.floor(rand() * this.nav.length)];
    return { x: n.x, z: n.z };
  }

  // ---------- hiding spots for bots ----------
  buildSpots() {
    const spots = []; const hw = this.W / 2, hd = this.D / 2; const step = 0.7; const r = 0.42;
    const dirs = [];
    for (let k = 0; k < 8; k++) dirs.push([Math.cos(k / 8 * Math.PI * 2), Math.sin(k / 8 * Math.PI * 2)]);
    const avoid = this.def.dock;
    for (let x = -hw + 0.6; x <= hw - 0.6; x += step) {
      for (let z = -hd + 0.6; z <= hd - 0.6; z += step) {
        if (avoid && Math.hypot(x - avoid.x, z - avoid.z) < 3) continue;
        const gy = this.groundAt(x, z, r, 2.5, 3);
        if (gy > 0.02 && gy < 0.6 && this.isFree(x, z, r, gy, 1.0)) {
          spots.push({ x, y: gy, z, against: null, kind: 'raised' });
          continue;
        }
        if (gy > 0.02 || !this.isFree(x, z, r, 0, 1.0)) continue;
        let against = null;
        for (const [dx, dz] of dirs) {
          if (!this.isFree(x + dx * 0.72, z + dz * 0.72, 0.05, 0.3, 0.6)) { against = [dx, dz]; break; }
        }
        spots.push({ x, y: 0, z, against, kind: against ? 'wall' : 'floor' });
      }
    }
    for (const c of this.colliders) {
      const b = c.box;
      if (!c.hideTop) continue;
      if (b.max.x - b.min.x < 0.75 || b.max.z - b.min.z < 0.75) continue;
      if (b.max.y < 0.35 || b.max.y > 2.6) continue;
      const x = (b.min.x + b.max.x) / 2, z = (b.min.z + b.max.z) / 2;
      if (!this.isFree(x, z, 0.3, b.max.y + 0.01, 1.0)) continue;
      spots.push({ x, y: b.max.y, z, against: null, kind: 'top', base: b });
    }
    this.spots = spots;
  }

  pickSpots(n, rand, avoid = []) {
    const chosen = []; const pool = this.spots.slice();
    const weight = s => (s.kind === 'wall' ? 3 : s.kind === 'top' ? 2.5 : s.kind === 'raised' ? 2 : 0.8);
    let guard = 0;
    while (chosen.length < n && guard++ < 600) {
      let total = 0; for (const s of pool) total += weight(s);
      let t = rand() * total; let pick = pool[0];
      for (const s of pool) { t -= weight(s); if (t <= 0) { pick = s; break; } }
      const ok = chosen.concat(avoid).every(c => Math.hypot(c.x - pick.x, c.z - pick.z) > 3.2);
      if (ok) chosen.push(pick);
      pool.splice(pool.indexOf(pick), 1);
      if (!pool.length) break;
    }
    return chosen;
  }
}

// ---------------------------------------------------------------------------
// Composite props
function bookshelf(s, x, z, rot, { w = 4, h = 2.6, d = 0.85, wood = '#c98e55', booksTex }) {
  s.at(x, z, rot, () => {
    const t = 0.1; const rows = Math.max(2, Math.round(h / 0.72)); const rowH = (h - t) / rows;
    s.box({ x: 0, z: -d / 2 + t / 2, w, h, d: t, color: wood, collide: false });
    s.box({ x: -w / 2 + t / 2, z: 0, w: t, h, d, color: wood, collide: false });
    s.box({ x: w / 2 - t / 2, z: 0, w: t, h, d, color: wood, collide: false });
    for (let i = 0; i <= rows; i++) s.box({ x: 0, z: 0, y: i * rowH, w, h: t, d, color: wood, collide: false });
    for (let i = 0; i < rows; i++) {
      s.box({ x: 0, z: 0.02, y: i * rowH + t, w: w - 2 * t - 0.04, h: rowH - t - 0.06, d: d - t - 0.14, tex: booksTex, tile: 1.4, collide: false, cast: false });
    }
    s.collider(-w / 2, 0, -d / 2, w / 2, h, d / 2);
  });
}

function table(s, x, z, rot, { w = 2.4, d = 1.5, h = 0.8, top = '#ffffff', legs = '#ffffff', tex = null }) {
  s.at(x, z, rot, () => {
    s.box({ x: 0, z: 0, y: h - 0.12, w, h: 0.12, d, color: top, tex, tile: 2, round: 0.04, collide: false, hideTop: true });
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      s.cyl({ x: lx * (w / 2 - 0.15), z: lz * (d / 2 - 0.15), r: 0.07, h: h - 0.12, color: legs, collide: true });
    }
    s.collider(-w / 2, h - 0.14, -d / 2, w / 2, h, d / 2, { hideTop: true });
  });
}

function plant(s, x, z, { pot = '#e07a4f', leaf = '#4cb963', leaf2 = '#2f9e57', big = 1 }) {
  s.cyl({ x, z, r: 0.42 * big, rTop: 0.5 * big, h: 0.7 * big, color: pot, hideTop: false });
  s.sphere({ x, z, y: 0.55 * big, r: 0.55 * big, color: leaf, collide: false });
  s.sphere({ x: x + 0.3 * big, z: z + 0.2 * big, y: 0.9 * big, r: 0.42 * big, color: leaf2, collide: false });
  s.sphere({ x: x - 0.25 * big, z: z - 0.25 * big, y: 1.05 * big, r: 0.38 * big, color: leaf, collide: false });
  s.collider(x - 0.6 * big, 0, z - 0.6 * big, x + 0.6 * big, 1.8 * big, z + 0.6 * big);
}

function poster(s, wall, pos, y, w, h, tex) {
  // pos = along-wall coordinate
  const W = s.W, D = s.D, t = 0.05;
  if (wall === 'n') s.box({ x: pos, z: -D / 2 + t / 2, y, w, h, d: t, tex, tile: 0, collide: false, cast: false });
  if (wall === 's') s.box({ x: pos, z: D / 2 - t / 2, y, w, h, d: t, tex, tile: 0, collide: false, cast: false });
  if (wall === 'w') s.box({ x: -W / 2 + t / 2, z: pos, y, w: t, h, d: w, tex, tile: 0, collide: false, cast: false });
  if (wall === 'e') s.box({ x: W / 2 - t / 2, z: pos, y, w: t, h, d: w, tex, tile: 0, collide: false, cast: false });
}

// ---------------------------------------------------------------------------
export const STAGES = [
  {
    id: 'toyroom',
    name: 'Toy Room',
    level: 'Easy',
    blurb: 'Stripes, blocks and a ball pit',
    swatch: ['#7cc7f2', '#ffd45c', '#ff7f6e', '#b8a4f4', '#7fe0c2'],
    size: [26, 20], wallH: 4.6,
    outside: '#a6dd8f', bg: '#bfe6ff', trim: '#ffffff',
    light: { sky: '#ffffff', ground: '#d9b98c', hemi: 1.55, sun: 2.1, sunPos: [10, 18, 8] },
    floor: { tile: 2.2, tex: () => T.planks(['#e8b97a', '#deaa6a', '#ecc188', '#e1b072']) },
    walls: {
      n: { tile: 1.6, tex: () => T.stripes(['#7cc7f2', '#f2f9ff'], { dir: 'v' }) },
      e: { tile: 1.5, tex: () => T.dots('#ffd45c', '#fff8e0', { n: 3, r: 0.13 }) },
      s: { tile: 2.0, tex: () => T.chevron('#ff8f7e', '#fff3ee', { n: 4 }) },
      w: { tile: 1.3, tex: () => T.checker('#b8a4f4', '#f4f0ff') },
    },
    dock: { x: 0, z: 8.2 },
    spawn: { x: 0, z: 1.5 },
    build(s, T) {
      const booksTex = T.books(['#e94f4f', '#ffb938', '#3e86f5', '#45c48b', '#9a6cf0', '#ff7fb0', '#fdfdfd']);
      bookshelf(s, -6.5, -9.45, 0, { w: 4.6, h: 2.7, d: 0.9, booksTex });
      bookshelf(s, 12.5, 2.5, 3, { w: 3.2, h: 1.9, d: 0.9, wood: '#ffffff', booksTex });
      // rugs
      s.box({ x: -3.5, z: 1.8, w: 6, h: 0.03, d: 4.2, tex: T.chevron('#ff8fb8', '#ffffff', { n: 4 }), tile: 1.2, collide: false, cast: false });
      s.box({ x: 6.2, z: -3.4, w: 4.2, h: 0.03, d: 4.2, tex: T.checker('#7fe0c2', '#2d3a6b', { n: 2 }), tile: 0.9, collide: false, cast: false });
      // bed along east wall
      s.box({ x: 11.1, z: -5.6, w: 2.8, h: 0.55, d: 4.4, color: '#c98e55', round: 0.05, collide: false });
      s.box({ x: 11.1, z: -5.5, y: 0.55, w: 2.7, h: 0.34, d: 4.2, tex: T.dots('#b8a4f4', '#ffffff', { n: 4, r: 0.11 }), tile: 0.9, collide: false });
      s.box({ x: 11.1, z: -7.3, y: 0.89, w: 2.0, h: 0.26, d: 0.7, color: '#ffffff', round: 0.12, collide: false });
      s.box({ x: 11.1, z: -7.95, w: 2.8, h: 1.6, d: 0.2, color: '#c98e55', round: 0.06, collide: false });
      s.collider(9.7, 0, -7.95 - 0.1, 12.5, 1.6, -7.85);
      s.collider(9.7, 0, -7.8, 12.5, 0.89, -3.4, { hideTop: true });
      // ball pit
      const bx = -8.2, bz = 5.6, bs = 4.0, bt = 0.24, bh = 0.7;
      const rim = '#ff7f6e';
      s.box({ x: bx, z: bz - bs / 2 + bt / 2, w: bs, h: bh, d: bt, color: rim, round: 0.1 });
      s.box({ x: bx, z: bz + bs / 2 - bt / 2, w: bs, h: bh, d: bt, color: rim, round: 0.1 });
      s.box({ x: bx - bs / 2 + bt / 2, z: bz, w: bt, h: bh, d: bs - 2 * bt, color: rim, round: 0.1 });
      s.box({ x: bx + bs / 2 - bt / 2, z: bz, w: bt, h: bh, d: bs - 2 * bt, color: rim, round: 0.1 });
      s.collider(bx - bs / 2 + bt, 0, bz - bs / 2 + bt, bx + bs / 2 - bt, 0.46, bz + bs / 2 - bt);
      const ballCols = ['#e94f4f', '#ffc93c', '#3e86f5', '#45c48b', '#ffffff', '#ff7fb0'].map(c => new THREE.Color(c));
      const inner = bs - 2 * bt - 0.3; const rr = T.rng(42);
      const balls = []; for (let layer = 0; layer < 2; layer++) {
        const n = layer === 0 ? 150 : 110;
        for (let i = 0; i < n; i++) balls.push([bx + (rr() - 0.5) * inner, 0.17 + layer * 0.22 + rr() * 0.08, bz + (rr() - 0.5) * inner]);
      }
      const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 14, 10), new THREE.MeshLambertMaterial({ color: '#ffffff' }), balls.length);
      const mtx = new THREE.Matrix4();
      balls.forEach((p, i) => { mtx.makeTranslation(p[0], p[1], p[2]); im.setMatrixAt(i, mtx); im.setColorAt(i, ballCols[Math.floor(rr() * ballCols.length)]); });
      im.castShadow = true; im.receiveShadow = true; s.group.add(im); s.pickables.push(im);
      // toy blocks
      const bc = ['#e94f4f', '#ffc93c', '#3e86f5', '#45c48b', '#9a6cf0'];
      const block = (x, z, y, c, size = 0.8) => s.box({ x, z, y, w: size, h: size, d: size, color: c, round: 0.08, hideTop: true });
      block(2.5, -7.4, 0, bc[0]); block(3.35, -7.4, 0, bc[2]); block(2.9, -7.4, 0.8, bc[1]); block(4.25, -7.2, 0, bc[3], 0.9);
      block(-1.2, -3.8, 0, bc[4]); block(-0.3, -4.1, 0, bc[1], 0.6);
      block(8.2, 3.2, 0, bc[2], 1.0); block(8.2, 3.2, 1.0, bc[0], 0.7);
      block(-11.2, -7.6, 0, bc[3], 1.0); block(-11.2, -7.6, 1.0, bc[1], 0.8); block(-10.1, -8.1, 0, bc[0], 0.7);
      // toy chest
      s.box({ x: -11.8, z: -2.6, w: 1.3, h: 1.0, d: 2.4, tex: T.stripes(['#e94f4f', '#ffffff'], { dir: 'h' }), tile: 0.8, hideTop: true });
      s.box({ x: -11.8, z: -2.6, y: 1.0, w: 1.4, h: 0.14, d: 2.5, color: '#ffc93c', round: 0.05, collide: false });
      // kids table and chairs
      table(s, 4.2, 4.6, 0, { w: 2.6, d: 1.6, h: 0.82, top: '#ffd45c', legs: '#3e86f5' });
      s.box({ x: 4.2, z: 6.2, w: 0.8, h: 0.5, d: 0.8, color: '#7fe0c2', round: 0.08, hideTop: true });
      s.box({ x: 2.2, z: 4.6, w: 0.8, h: 0.5, d: 0.8, color: '#ff8fb8', round: 0.08, hideTop: true });
      // giant crayons
      const crayon = (x, z, c, axis = 'x') => {
        s.cyl({ x, z, r: 0.22, h: 2.0, color: c, axis });
        if (axis === 'x') s.cone({ x: x + 1.3, z, r: 0.22, h: 0.6, color: c, axis: 'x' });
        else s.cone({ x, z: z + 1.3, r: 0.22, h: 0.6, color: c, axis: 'z' });
      };
      crayon(-1.5, 6.6, '#3e86f5'); crayon(-1.1, 7.3, '#45c48b'); crayon(9.6, 0.2, '#e94f4f', 'z');
      // beanbag
      s.sphere({ x: 9.2, z: 6.6, r: 1.0, sx: 1.25, sy: 0.6, sz: 1.15, color: '#ffc93c' });
      // plant
      plant(s, 12.1, 9.0, {});
      plant(s, -12.2, 9.0, { pot: '#3e86f5' });
      // posters
      poster(s, 'n', 3.2, 1.4, 2.2, 1.6, T.art(['#fff4d6', '#e94f4f', '#3e86f5', '#ffc93c', '#45c48b'], { seed: 3 }));
      poster(s, 'n', 7.4, 1.7, 1.5, 1.5, T.art(['#2d3a6b', '#ff8fb8', '#ffd45c', '#7fe0c2'], { seed: 8 }));
      poster(s, 'w', 3.0, 1.3, 2.4, 1.6, T.art(['#ffffff', '#9a6cf0', '#ff7f6e', '#7cc7f2'], { seed: 12 }));
      poster(s, 's', -5.5, 1.5, 2.0, 1.4, T.art(['#7cc7f2', '#ffffff', '#ffc93c', '#2d3a6b'], { seed: 21 }));
    },
  },
  {
    id: 'studio',
    name: 'Paint Studio',
    level: 'Medium',
    blurb: 'Splatters, canvases and a swatch wall',
    swatch: ['#2f5bea', '#ff8a2b', '#f0468f', '#ffe14d', '#23b5a5'],
    size: [26, 20], wallH: 4.8,
    outside: '#b7c7a0', bg: '#d6e4f0', trim: '#2b2840',
    light: { sky: '#fffaf0', ground: '#bdb6aa', hemi: 1.5, sun: 2.2, sunPos: [-9, 18, 10] },
    floor: { tile: 3.2, tex: () => T.splatter('#d3cec6', ['#2f5bea', '#ff8a2b', '#f0468f', '#ffe14d', '#23b5a5', '#ffffff'], { count: 22, scale: 0.8 }) },
    walls: {
      n: { tile: 2.4, tex: () => T.bricks('#efece6', '#cfc9bf') },
      e: { tile: 3.4, tex: () => T.waves(['#2f5bea', '#23b5a5', '#ffe14d', '#f0468f'], { n: 1, amp: 14 }) },
      s: { tile: 1.4, tex: () => T.pegboard('#d9b98c', '#6e5236', { n: 8 }) },
      w: { tile: 2.4, tex: () => T.bricks('#c9574a', '#e6d7cc', { seed: 8 }) },
    },
    dock: { x: 0, z: 8.2 },
    spawn: { x: 0, z: 1.5 },
    build(s, T) {
      const pal = ['#2f5bea', '#ff8a2b', '#f0468f', '#ffe14d', '#23b5a5'];
      // drop cloth
      s.box({ x: 1.2, z: 1.6, w: 6.4, h: 0.03, d: 5.0, tex: T.splatter('#e9dcc4', pal, { count: 30, seed: 4 }), tile: 2.4, collide: false, cast: false });
      // easels with canvases
      const easel = (x, z, rot, seed) => s.at(x, z, rot, () => {
        const wood = '#8a5a3b';
        s.box({ x: -0.5, z: 0, w: 0.09, h: 2.0, d: 0.09, color: wood, collide: false });
        s.box({ x: 0.5, z: 0, w: 0.09, h: 2.0, d: 0.09, color: wood, collide: false });
        s.box({ x: 0, z: -0.45, w: 0.09, h: 1.8, d: 0.09, color: wood, collide: false });
        s.box({ x: 0, z: 0.06, y: 0.8, w: 1.3, h: 0.08, d: 0.2, color: wood, collide: false });
        s.box({ x: 0, z: 0.1, y: 0.88, w: 1.5, h: 1.15, d: 0.06, tex: T.art(['#ffffff', ...pal], { seed }), tile: 0, collide: false });
        s.collider(-0.75, 0, -0.5, 0.75, 2.05, 0.2);
      });
      easel(-5.5, -2.8, 0, 31); easel(2.4, -6.2, 0, 44); easel(7.4, 2.0, 3, 57);
      // paint buckets
      const bucket = (x, z, c) => {
        s.cyl({ x, z, r: 0.32, rTop: 0.36, h: 0.55, color: '#f2f2f2', capColor: c, hideTop: false });
        s.cyl({ x, z, y: 0.55, r: 0.33, h: 0.04, color: c, collide: false });
      };
      bucket(-9.2, 6.3, pal[0]); bucket(-8.4, 6.8, pal[1]); bucket(-9.0, 7.6, pal[3]);
      bucket(10.2, -7.4, pal[2]); bucket(11.0, -6.8, pal[4]); bucket(10.6, -8.3, pal[1]);
      // worktable along north wall with jars
      table(s, -3.2, -8.6, 0, { w: 6, d: 1.6, h: 0.95, top: '#f6f3ee', legs: '#2b2840', tex: T.splatter('#f6f3ee', pal, { count: 18, seed: 13 }) });
      [-5.4, -4.6, -3.6, -2.2, -1.2].forEach((jx, i) => s.cyl({ x: jx, z: -8.7, y: 0.95, r: 0.18, h: 0.4, color: pal[i % 5], collide: false }));
      // swatch wall (east)
      s.box({ x: 12.95, z: -1.8, y: 0.3, w: 0.1, h: 2.6, d: 4.4, tex: T.tiles(['#2f5bea', '#ff8a2b', '#f0468f', '#ffe14d', '#23b5a5', '#ffffff', '#2b2840', '#9b6cf0'], '#ffffff', { n: 4, seed: 7 }), tile: 1.1, collide: false });
      // leaning canvases on the west wall
      const lean = [[-6.4, 1.8, 61], [-4.9, 1.3, 62], [-3.3, 1.6, 63]];
      lean.forEach(([z, h, seed], i) => s.box({ x: -12.85 + i * 0.12, z, w: 0.08, h, d: 1.3, tex: T.art(['#ffffff', ...pal], { seed }), tile: 0 }));
      // sofa
      s.at(8.6, 6.4, 2, () => {
        const c = '#23b5a5';
        s.box({ x: 0, z: 0, w: 3.0, h: 0.5, d: 1.2, color: c, round: 0.12, hideTop: true });
        s.box({ x: 0, z: -0.5, y: 0.5, w: 3.0, h: 0.75, d: 0.3, color: c, round: 0.12, collide: false });
        s.box({ x: -1.4, z: 0, y: 0.5, w: 0.3, h: 0.35, d: 1.2, color: c, round: 0.12, collide: false });
        s.box({ x: 1.4, z: 0, y: 0.5, w: 0.3, h: 0.35, d: 1.2, color: c, round: 0.12, collide: false });
        s.box({ x: 0.5, z: 0.05, y: 0.5, w: 1.3, h: 0.06, d: 1.0, tex: T.stripes(['#ffe14d', '#f0468f', '#ffffff'], { dir: 'v' }), tile: 0.8, collide: false });
        s.collider(-1.5, 0.5, -0.65, 1.5, 1.25, -0.35);
      });
      // sculpture on a plinth
      s.box({ x: -7.2, z: 1.4, w: 1.3, h: 0.95, d: 1.3, color: '#ffffff', round: 0.04, hideTop: true });
      s.sphere({ x: -7.2, z: 1.4, y: 0.95, r: 0.42, color: '#f0468f', collide: false });
      // jar shelf on the south wall
      bookshelf(s, -5.8, 9.5, 2, { w: 3.6, h: 1.6, d: 0.8, wood: '#2b2840', booksTex: T.books(pal.concat(['#ffffff']), { back: '#f6f3ee', seed: 5 }) });
      // big crate stack
      const crate = T.planks(['#d8a96d', '#cf9d5f'], { n: 3, seed: 2 });
      s.box({ x: 4.6, z: -1.6, w: 1.2, h: 1.2, d: 1.2, tex: crate, tile: 1.2, hideTop: true });
      s.box({ x: 5.9, z: -1.4, w: 1.0, h: 0.9, d: 1.0, tex: crate, tile: 1.2, hideTop: true });
      s.box({ x: 4.6, z: -1.6, y: 1.2, w: 0.9, h: 0.9, d: 0.9, tex: crate, tile: 1.2, hideTop: true });
      plant(s, 12.0, 9.0, { pot: '#2b2840', leaf: '#3aa860', leaf2: '#2b8a4c', big: 1.2 });
      plant(s, -12.0, -9.0, { pot: '#ff8a2b' });
      poster(s, 'n', 4.5, 1.6, 2.6, 1.8, T.art(['#ffffff', '#2f5bea', '#ff8a2b', '#2b2840'], { seed: 71 }));
      poster(s, 'n', 9.2, 1.4, 1.6, 2.0, T.art(['#ffe14d', '#f0468f', '#2b2840', '#ffffff'], { seed: 72 }));
    },
  },
  {
    id: 'sweets',
    name: 'Sweet Shop',
    level: 'Hard',
    blurb: 'Candy stripes and gumballs everywhere',
    swatch: ['#ff9ec4', '#8ee6cf', '#ffe27a', '#c7a6ff', '#e8344e'],
    size: [26, 20], wallH: 4.6,
    outside: '#9fdcb8', bg: '#ffe0ee', trim: '#ffffff',
    light: { sky: '#fff6fb', ground: '#ffc7dc', hemi: 1.55, sun: 2.0, sunPos: [8, 18, -10] },
    floor: { tile: 2.4, tex: () => T.checker('#ffb3cf', '#fff6fa') },
    walls: {
      n: { tile: 1.2, tex: () => T.stripes(['#8ee6cf', '#f2fffa'], { dir: 'v' }) },
      e: { tile: 1.3, tex: () => T.dots('#c7a6ff', ['#ffffff', '#ff9ec4'], { n: 4, r: 0.12 }) },
      s: { tile: 1.6, tex: () => T.stripes(['#e8344e', '#fff6fa'], { dir: 'd' }) },
      w: { tile: 2.2, tex: () => T.waves(['#ffe27a', '#ffb3cf', '#fff6fa'], { n: 1, amp: 12 }) },
    },
    dock: { x: 0, z: 8.2 },
    spawn: { x: 0, z: 1.0 },
    build(s, T) {
      const pal = ['#ff9ec4', '#8ee6cf', '#ffe27a', '#c7a6ff', '#e8344e', '#8fd3ff'];
      // counter
      s.box({ x: -1, z: -6.6, w: 9, h: 1.05, d: 1.3, tex: T.stripes(['#ff9ec4', '#ffffff'], { dir: 'v' }), tile: 1.0, hideTop: true });
      s.box({ x: -1, z: -6.6, y: 1.05, w: 9.2, h: 0.12, d: 1.45, color: '#7a4b3a', round: 0.05, collide: false });
      // cupcakes on the counter
      [-4.5, -2.6, 0.6, 2.4].forEach((cx, i) => {
        s.cyl({ x: cx, z: -6.6, y: 1.17, r: 0.22, rTop: 0.28, h: 0.28, color: pal[(i + 1) % 6], collide: false });
        s.sphere({ x: cx, z: -6.6, y: 1.4, r: 0.27, sy: 0.8, color: '#fff6fa', collide: false });
        s.sphere({ x: cx, z: -6.6, y: 1.78, r: 0.07, color: '#e8344e', collide: false });
      });
      // candy shelves (west)
      const boxes = T.books(pal, { back: '#fff6fa', seed: 33 });
      bookshelf(s, -12.5, -4.2, 1, { w: 4.2, h: 2.2, d: 0.9, wood: '#ffffff', booksTex: boxes });
      bookshelf(s, 12.5, 3.6, 3, { w: 3.6, h: 1.8, d: 0.9, wood: '#c7a6ff', booksTex: T.books(pal, { back: '#ffffff', seed: 34 }) });
      // giant lollipops
      const lolly = (x, z, cols, axis = 'z') => {
        s.cyl({ x, z, r: 0.07, h: 1.5, color: '#ffffff' });
        s.cyl({ x, z, y: 1.5 - 0.7, r: 0.75, h: 0.2, axis, color: cols[0], capTex: T.spiral(cols), collide: false });
        s.collider(x - 0.8, 0.8, z - 0.8, x + 0.8, 2.3, z + 0.8);
      };
      lolly(-8.8, 6.2, ['#e8344e', '#ffffff', '#ffe27a']);
      lolly(9.0, -3.8, ['#c7a6ff', '#ffffff', '#8ee6cf'], 'x');
      lolly(3.2, 7.4, ['#ff9ec4', '#ffffff'], 'z');
      // gumball machines
      const gumball = (x, z) => {
        s.cyl({ x, z, r: 0.42, rTop: 0.34, h: 0.85, color: '#e8344e' });
        s.sphere({ x, z, y: 0.82, r: 0.6, tex: T.dots('#fff6fa', pal, { n: 5, r: 0.18 }), collide: false });
        s.cyl({ x, z, y: 1.98, r: 0.22, h: 0.16, color: '#e8344e', collide: false });
        s.collider(x - 0.6, 0.8, z - 0.6, x + 0.6, 2.1, z + 0.6);
      };
      gumball(10.4, 6.6); gumball(-3.4, 2.4);
      // giant donut
      s.torus({ x: -6.2, z: -0.8, R: 0.95, r: 0.42, color: '#ff9ec4', tex: T.confetti('#ff9ec4', ['#ffffff', '#8ee6cf', '#ffe27a', '#c7a6ff'], { count: 40 }) });
      // tiered cake
      s.cyl({ x: 5.6, z: 1.6, r: 1.1, h: 0.6, tex: T.confetti('#fff6fa', pal), tile: 1.2, hideTop: true });
      s.cyl({ x: 5.6, z: 1.6, y: 0.6, r: 0.8, h: 0.5, color: '#ff9ec4', collide: false });
      s.cyl({ x: 5.6, z: 1.6, y: 1.1, r: 0.5, h: 0.45, tex: T.stripes(['#8ee6cf', '#ffffff'], { dir: 'v' }), tile: 0.6, collide: false });
      s.collider(4.8, 0.6, 0.8, 6.4, 1.55, 2.4);
      // candy jars
      const jar = (x, z, c) => {
        s.cyl({ x, z, r: 0.55, h: 1.1, tex: T.dots(c, pal, { n: 4, r: 0.2, seed: 3 }), tile: 0.9, hideTop: true });
        s.cyl({ x, z, y: 1.1, r: 0.45, h: 0.18, color: '#ffffff', collide: false });
      };
      jar(-11.2, 8.4, '#fff6fa'); jar(-10.0, 8.6, '#ffe27a'); jar(11.4, -8.4, '#8ee6cf');
      // cafe tables
      const cafe = (x, z, c) => {
        s.cyl({ x, z, y: 0.78, r: 0.85, h: 0.08, color: c, collide: false, hideTop: true });
        s.cyl({ x, z, r: 0.08, h: 0.78, color: '#ffffff' });
        s.cyl({ x, z, r: 0.4, h: 0.04, color: '#ffffff', collide: false });
        s.collider(x - 0.85, 0.72, z - 0.85, x + 0.85, 0.86, z + 0.85, { hideTop: true });
      };
      cafe(0.8, -1.6, '#8ee6cf'); cafe(-1.2, 5.4, '#ffe27a'); cafe(8.6, 2.0 + 4.6, '#c7a6ff');
      // ice cream cone sculpture
      s.cone({ x: -11.6, z: 1.6, r: 0.45, h: 1.3, color: '#e2a463', flip: true });
      s.sphere({ x: -11.6, z: 1.6, y: 1.2, r: 0.5, color: '#ff9ec4', collide: false });
      s.sphere({ x: -11.6, z: 1.6, y: 1.75, r: 0.42, color: '#8ee6cf', collide: false });
      s.collider(-12.1, 0, 1.1, -11.1, 2.6, 2.1);
      // rug
      s.box({ x: 1.0, z: 2.6, w: 5.2, h: 0.03, d: 3.6, tex: T.confetti('#fff6fa', pal, { count: 70 }), tile: 1.6, collide: false, cast: false });
      poster(s, 'n', 7.2, 1.6, 2.2, 1.5, T.art(['#fff6fa', '#e8344e', '#8ee6cf', '#ffe27a'], { seed: 91 }));
      poster(s, 'e', -6.0, 1.4, 2.0, 1.5, T.art(['#ffffff', '#c7a6ff', '#ff9ec4', '#8fd3ff'], { seed: 92 }));
    },
  },
];
