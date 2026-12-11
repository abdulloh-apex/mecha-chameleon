// Seeker robots: patrol the room, notice anything that stands out or moves,
// grow suspicious, investigate and finally catch.
import * as THREE from 'three';
import { softDot } from './textures.js';

const EYE_COLORS = { calm: new THREE.Color('#5ff2ff'), curious: new THREE.Color('#ffd23f'), alert: new THREE.Color('#ff3b5c'), off: new THREE.Color('#3a4066'), frozen: new THREE.Color('#bff0ff') };
let glowTex = null;

function coneMaterial(L) {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color('#5ff2ff') }, opacity: { value: 0.16 } },
    vertexShader: `varying float vLen; varying vec3 vN; varying vec3 vV;
      void main(){ vLen = position.z / ${L.toFixed(2)}; vec4 mv = modelViewMatrix * vec4(position,1.0);
      vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 color; uniform float opacity; varying float vLen; varying vec3 vN; varying vec3 vV;
      void main(){ float t = clamp(vLen, 0.0, 1.0); float edge = pow(1.0 - abs(dot(vN, vV)), 1.5);
      float a = opacity * (1.0 - t) * (0.35 + edge); gl_FragColor = vec4(color * a, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

let ID = 0;
export const SEEKER_SCALE = 0.85;
export const SKINS = {
  navy: { label: 'Classic', price: 0, body: '#2c3160', accent: '#ffb020' },
  mint: { label: 'Mint', price: 80, body: '#2bb39a', accent: '#ffffff' },
  cherry: { label: 'Cherry', price: 80, body: '#d6304f', accent: '#ffd23f' },
  sunny: { label: 'Sunny', price: 100, body: '#ffc83d', accent: '#1d1a33' },
  galaxy: { label: 'Galaxy', price: 300, body: '#3b1f6e', accent: '#5ff2ff' },
  gold: { label: 'Gold', price: 400, body: '#d9a520', accent: '#fff3c4', metal: 0.8 },
  lava: { label: 'Lava', price: 180, body: '#3a1410', accent: '#ff5a1f' },
  ocean: { label: 'Ocean', price: 150, body: '#1565a8', accent: '#7ff0ff' },
  candy: { label: 'Candy', price: 150, body: '#ff9ec4', accent: '#ffffff' },
  ninja: { label: 'Ninja', price: 220, body: '#15141c', accent: '#e94f4f' },
  army: { label: 'Army', price: 200, body: '#4f6b3a', accent: '#c9b07a' },
  ice: { label: 'Ice', price: 260, body: '#bfe9ff', accent: '#2f5bea', metal: 0.6 },
};
export class Seeker {
  constructor({ controlled = false, skill = 1, name = 'Seeker' } = {}) {
    this.id = ++ID; this.name = name; this.controlled = controlled; this.skill = skill;
    this.root = new THREE.Group();
    this.pos = this.root.position;
    this.yaw = 0; this.pitch = 0;
    this.state = 'dock'; this.timer = 0; this.path = []; this.target = null;
    this.susp = new Map(); this.alert = ''; this.bob = Math.random() * 6;
    this.range = 12; this.halfFov = THREE.MathUtils.degToRad(38);
    this.speed = 2.3 * (0.85 + 0.15 * skill);
    this.visited = new Map();
    this.bored = new Map();
    this.lookBase = 0;
    this.build();
  }

  build() {
    if (!glowTex) glowTex = softDot(64);
    const navy = new THREE.MeshStandardMaterial({ color: '#2c3160', roughness: 0.35, metalness: 0.35 });
    const accent = new THREE.MeshStandardMaterial({ color: '#ffb020', roughness: 0.4, metalness: 0.2 });
    this.bodyMat = navy; this.accentMat = accent;
    this.root.scale.setScalar(SEEKER_SCALE);
    const glass = new THREE.MeshStandardMaterial({ color: '#0f1230', roughness: 0.12, metalness: 0.5 });
    this.body = new THREE.Group(); this.root.add(this.body);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.48, 36, 24), navy);
    shell.position.y = 1.15; shell.scale.set(1, 0.95, 1);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.465, 0.05, 12, 48), accent);
    band.rotation.x = Math.PI / 2; band.position.y = 1.08;
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.3, 32, 16), glass);
    visor.position.set(0, 1.22, 0.3); visor.scale.set(1.15, 0.72, 0.55);
    this.eyeMat = new THREE.MeshBasicMaterial({ color: EYE_COLORS.off });
    const eye = new THREE.Mesh(new THREE.CircleGeometry(0.12, 32), this.eyeMat);
    eye.position.set(0, 1.22, 0.47);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.045, 0.07, 32), new THREE.MeshBasicMaterial({ color: '#0f1230' }));
    ring.position.set(0, 1.22, 0.475);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: EYE_COLORS.off, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.9 }));
    this.glow.position.set(0, 1.22, 0.52); this.glow.scale.setScalar(0.55);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 8), accent);
    ant.position.y = 1.72;
    this.antTip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), new THREE.MeshBasicMaterial({ color: '#ff3b5c' }));
    this.antTip.position.y = 1.9;
    const ears = [-1, 1].map(s => { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.09, 24), accent); e.rotation.z = Math.PI / 2; e.position.set(s * 0.47, 1.2, 0); return e; });
    this.arms = [-1, 1].map(s => { const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.22, 4, 10), navy); a.position.set(s * 0.53, 0.92, 0.05); a.rotation.z = s * 0.25; return a; });
    const thr = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.32, 20), glass);
    thr.rotation.x = Math.PI; thr.position.y = 0.6;
    this.flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#5ff2ff', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.8 }));
    this.flame.position.y = 0.38; this.flame.scale.set(0.35, 0.5, 1);
    for (const m of [shell, band, visor, eye, ring, ant, this.antTip, ...ears, ...this.arms, thr]) { m.castShadow = m !== eye && m !== ring; this.body.add(m); }
    this.body.add(this.glow, this.flame);
    // vision cone (visual only)
    const L = 6.5, R = L * Math.tan(this.halfFov) * 0.8;
    const cg = new THREE.ConeGeometry(R, L, 40, 1, true);
    // apex at the eye, opening forward along +z
    cg.rotateX(-Math.PI / 2); cg.translate(0, 0, L / 2);
    this.coneMat = coneMaterial(L);
    this.cone = new THREE.Mesh(cg, this.coneMat);
    this.cone.position.set(0, 1.22, 0.45);
    this.cone.rotation.x = 0.18;
    this.cone.renderOrder = 5;
    this.body.add(this.cone);
    this.cone.visible = !this.controlled;
    // a squeaky toy hammer for tagging hiders
    this.hammer = new THREE.Group(); this.hammer.position.set(0.56, 0.9, 0.12);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 10), new THREE.MeshStandardMaterial({ color: '#ffc93c', roughness: 0.5 }));
    handle.position.y = 0.22;
    const headM = new THREE.MeshStandardMaterial({ color: '#ff4f6d', roughness: 0.45 });
    const hh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.26, 18), headM); hh.rotation.z = Math.PI / 2; hh.position.y = 0.5;
    const caps = [-1, 1].map(sd => { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.04, 18), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 })); c.rotation.z = Math.PI / 2; c.position.set(sd * 0.14, 0.5, 0); return c; });
    this.hammer.add(handle, hh, ...caps); this.hammer.traverse(o => { if (o.isMesh) o.castShadow = true; });
    this.hammer.rotation.x = 0.5;
    this.body.add(this.hammer);
    this.hammer.visible = this.controlled;
    this.swingT = 0;
  }

  swing() { this.swingT = 0.32; this.hammer.visible = true; }

  get eye() { const k = SEEKER_SCALE; return new THREE.Vector3(this.pos.x + Math.sin(this.yaw) * 0.5 * k, this.pos.y + (1.22 + Math.sin(this.bob) * 0.05) * k, this.pos.z + Math.cos(this.yaw) * 0.5 * k); }

  setSkin(name) {
    const sk = SKINS[name] || SKINS.navy;
    this.bodyMat.color.set(sk.body); this.accentMat.color.set(sk.accent);
    this.bodyMat.metalness = sk.metal || 0.35; this.bodyMat.roughness = sk.metal ? 0.25 : 0.35;
  }
  get forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }

  setEye(kind) {
    const c = EYE_COLORS[kind];
    this.eyeMat.color.copy(c); this.glow.material.color.copy(c); this.coneMat.uniforms.color.value.copy(c);
    this.coneMat.uniforms.opacity.value = kind === 'off' ? 0 : kind === 'alert' ? 0.28 : kind === 'curious' ? 0.22 : 0.14;
  }

  activate() { this.state = 'patrol'; this.path = []; this.setEye('calm'); this.timer = Math.random() * 0.8; }

  animate(dt) {
    this.bob += dt * 2.2;
    this.body.position.y = Math.sin(this.bob) * 0.05;
    this.root.rotation.y = this.yaw;
    this.body.rotation.x = this.pitch;
    this.arms.forEach((a, i) => { a.rotation.x = Math.sin(this.bob * 1.3 + i * 2) * 0.25; });
    this.flame.scale.set(0.32 + Math.sin(this.bob * 9) * 0.04, 0.45 + Math.sin(this.bob * 7) * 0.08, 1);
    this.antTip.material.color.set(Math.sin(this.bob * 3) > 0 ? '#ff3b5c' : '#7a1d2e');
    if (this.swingT > 0) {
      this.swingT = Math.max(0, this.swingT - dt);
      const t = 1 - this.swingT / 0.32;    // up, smack down, back
      this.hammer.rotation.x = t < 0.35 ? 0.5 - t / 0.35 * 1.4 : t < 0.55 ? -0.9 + (t - 0.35) / 0.2 * 2.6 : 1.7 - (t - 0.55) / 0.45 * 1.2;
    } else this.hammer.rotation.x = 0.5 + Math.sin(this.bob * 1.3) * 0.08;
  }

  turnTo(yaw, dt, rate = 5) {
    let d = yaw - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += Math.max(-rate * dt, Math.min(rate * dt, d));
    return Math.abs(d);
  }

  moveAlong(dt, speed) {
    if (!this.path.length) return true;
    const t = this.path[0]; const dx = t.x - this.pos.x, dz = t.z - this.pos.z; const d = Math.hypot(dx, dz);
    if (d < 0.25) { this.path.shift(); return !this.path.length; }
    const yaw = Math.atan2(dx, dz); this.turnTo(yaw, dt, 6);
    const step = Math.min(d, speed * dt);
    this.pos.x += dx / d * step; this.pos.z += dz / d * step;
    return false;
  }

  pickPatrolGoal(stage, rand) {
    let best = null, bestScore = -Infinity; const now = performance.now() / 1000;
    for (let i = 0; i < 7; i++) {
      const p = stage.randomNavPoint(rand);
      const key = Math.round(p.x / 4) + ',' + Math.round(p.z / 4);
      const last = this.visited.get(key) ?? -100;
      const dist = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
      const score = Math.min(40, now - last) + Math.min(dist, 9) * 0.8 + rand() * 4;
      if (score > bestScore) { bestScore = score; best = p; }
    }
    this.visited.set(Math.round(best.x / 4) + ',' + Math.round(best.z / 4), now);
    return best;
  }

  // ctx: { stage, hiders, getVis(seeker, hider), onCatch(seeker, hider), rand, others }
  update(dt, ctx) {
    if (this.frozenT > 0) {   // hit by a Freeze ray
      this.frozenT -= dt; this.animate(dt * 0.05);
      if (this.frozenT <= 0) this.setEye(this.state === 'chase' ? 'alert' : 'calm');
      return;
    }
    this.animate(dt);
    if (this.controlled || this.state === 'dock' || this.state === 'off') return;
    this.timer -= dt;
    this.senseTimer = (this.senseTimer || 0) - dt;
    // look around ten times a second
    this.senseAcc = (this.senseAcc || 0) + dt;
    if (this.state !== 'catch' && this.senseAcc >= 0.1) { this.sense(this.senseAcc, ctx); this.senseAcc = 0; }

    let maxS = 0, top = null;
    for (const [h, s] of this.susp) if (!h.caught && s > maxS) { maxS = s; top = h; }

    if (this.state === 'patrol' || this.state === 'look') {
      if (top && maxS > 0.4) { this.state = 'investigate'; this.target = top; this.path = []; this.timer = 0; this.patience = 3.5 + this.skill * 2; }
    }
    switch (this.state) {
      case 'patrol': {
        if (!this.path.length) {
          const g = this.pickPatrolGoal(ctx.stage, ctx.rand);
          this.path = ctx.stage.findPath(this.pos.x, this.pos.z, g.x, g.z);
        }
        if (this.moveAlong(dt, this.speed)) { this.state = 'look'; this.timer = 1.6 + ctx.rand() * 1.6; this.lookBase = this.yaw; }
        this.alert = '';
        break;
      }
      case 'look': {
        const t = this.timer;
        this.turnTo(this.lookBase + Math.sin(t * 1.8) * 1.3, dt, 2.5);
        if (t <= 0) this.state = 'patrol';
        this.alert = '';
        break;
      }
      case 'investigate': {
        const h = this.target; const s = this.susp.get(h) || 0;
        if (!h || h.caught) { this.state = 'patrol'; this.path = []; break; }
        this.alert = '?';
        if (s >= 1) { this.state = 'chase'; this.path = []; this.timer = 0; this.lostFor = 0; this.chaseT = 0; this.canSee = true; ctx.onSpot && ctx.onSpot(this, h); break; }
        this.patience -= dt;
        if (s < 0.15 || this.patience <= 0) {
          // could not make sure: lose interest in this one for a while
          if (this.patience <= 0) { this.susp.set(h, 0.08); this.bored.set(h, 9); }
          this.state = 'look'; this.timer = 1.5; this.lookBase = this.yaw; this.target = null; break;
        }
        const hp = h.root.position; const dx = hp.x - this.pos.x, dz = hp.z - this.pos.z; const d = Math.hypot(dx, dz);
        this.timer -= 0;
        if (d > 2.6) {
          if (!this.path.length || this.repath <= 0) {
            const tx = hp.x - dx / d * 2.2, tz = hp.z - dz / d * 2.2;
            this.path = ctx.stage.findPath(this.pos.x, this.pos.z, tx, tz); this.repath = 1.2;
          }
          this.repath -= dt;
          this.moveAlong(dt, this.speed * 0.7);
        }
        this.turnTo(Math.atan2(dx, dz), dt, 3);
        break;
      }
      case 'chase': {
        const h = this.target;
        if (!h || h.caught) { this.state = 'patrol'; this.path = []; this.alert = ''; break; }
        this.alert = '!';
        const hp = h.root.position; const dx = hp.x - this.pos.x, dz = hp.z - this.pos.z; const d = Math.hypot(dx, dz);
        this.turnTo(Math.atan2(dx, dz), dt, 8);
        if (d < 1.25) { this.state = 'catch'; this.timer = 1.1; ctx.onCatch(this, h); break; }
        // lose sight of the hider for a moment and it gives up
        this.losT = (this.losT || 0) - dt;
        if (this.losT <= 0) { this.losT = 0.15; this.canSee = ctx.stage.lineOfSight(this.eye, new THREE.Vector3(hp.x, hp.y + h.height * 0.6, hp.z)); }
        this.lostFor = this.canSee && d < 10 ? 0 : (this.lostFor || 0) + dt;
        this.chaseT = (this.chaseT || 0) + dt;
        if (this.lostFor > 1.8 || (this.chaseT > 12 && d > 4)) {
          this.susp.set(h, 0.35); this.bored.set(h, 4);
          this.state = 'look'; this.timer = 2; this.lookBase = this.yaw; this.target = null; this.alert = ''; this.path = [];
          ctx.onEscape && ctx.onEscape(this, h);
          break;
        }
        if (!this.path.length || this.repath <= 0) { this.path = ctx.stage.findPath(this.pos.x, this.pos.z, hp.x, hp.z); this.repath = 0.5; }
        this.repath -= dt;
        this.moveAlong(dt, this.speed * 1.75);
        break;
      }
      case 'catch': {
        this.alert = '!';
        if (this.timer <= 0) { this.state = 'look'; this.timer = 1.2; this.lookBase = this.yaw; this.target = null; this.alert = ''; this.susp.clear(); }
        break;
      }
    }
    // eye color by mood
    const mood = this.state === 'chase' || this.state === 'catch' ? 'alert' : this.state === 'investigate' ? 'curious' : 'calm';
    if (mood !== this.mood) { this.mood = mood; this.setEye(mood); }
  }

  // a hider made a noise at p: come and look
  hear(p, h, strength = 0.35) {
    if (this.controlled || this.state === 'dock' || this.state === 'off' || this.state === 'chase' || this.state === 'catch') return false;
    if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > 15) return false;
    this.bored.delete(h);
    this.susp.set(h, Math.min(0.92, (this.susp.get(h) || 0) + strength));
    this.state = 'investigate'; this.target = h; this.path = []; this.patience = 4 + this.skill * 2;
    return true;
  }

  sense(dt, ctx) {
    const eye = this.eye; const fwd = this.forward;
    for (const [h, t] of this.bored) { if (t - dt <= 0) this.bored.delete(h); else this.bored.set(h, t - dt); }
    for (const h of ctx.hiders) {
      if (h.caught) { this.susp.delete(h); continue; }
      let s = this.susp.get(h) || 0;
      const hb = h.root.position; const center = new THREE.Vector3(hb.x, hb.y + h.height * 0.5, hb.z);
      const to = new THREE.Vector3().subVectors(center, eye); const dist = to.length();
      let seen = false, rate = 0;
      if (dist < this.range) {
        const flat = new THREE.Vector3(to.x, 0, to.z).normalize();
        const ang = Math.acos(Math.max(-1, Math.min(1, flat.dot(fwd))));
        if (ang < this.halfFov || dist < 1.6) {
          if (ctx.stage.lineOfSight(eye, center)) {
            seen = true;
            const vis = ctx.getVis(this, h, eye);
            const distF = Math.max(0.15, Math.min(1, 1.25 - dist / 9));
            let vf = vis == null ? 0 : Math.max(0, Math.min(1, (vis - 0.04) / 0.16));
            vf = vf * vf * (3 - 2 * vf);
            const moving = h.movingRecently ? 2.6 * (h.quietFeet ? 0.65 : 1) : 0;
            const focus = this.target === h ? 1.4 : 1;
            const bored = this.bored.has(h) && !h.movingRecently ? 0.25 : 1;
            rate = (vf * 1.35 + moving) * distF * focus * bored * this.skill * 0.4;
          }
        }
      }
      if (seen && rate > 0.04) s += rate * dt;
      else s -= (seen ? 0.05 : 0.09) * dt;
      s = Math.max(0, Math.min(1.05, s));
      if (s > 0) this.susp.set(h, s); else this.susp.delete(h);
    }
  }
}
