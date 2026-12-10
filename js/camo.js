// Vision: how visible is a chameleon from a given eye?
// We render a tiny picture framed on the chameleon twice, with and without it,
// and compare. A perfect camouflage changes nothing in the picture.
import * as THREE from 'three';

// render targets hold linear values; convert to sRGB for perceptual compares
const LUT = new Uint8Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  const s = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  LUT[i] = Math.round(Math.max(0, Math.min(1, s)) * 255);
}

const _box = new THREE.Box3(), _c = new THREE.Vector3(), _s = new THREE.Vector3();

export class Vision {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene;
    this.size = 40;
    const mk = (n) => new THREE.WebGLRenderTarget(n, n, { depthBuffer: true });
    this.rtA = mk(this.size); this.rtB = mk(this.size); this.rtM = mk(this.size);
    const n = this.size * this.size * 4;
    this.bufA = new Uint8Array(n); this.bufB = new Uint8Array(n); this.bufM = new Uint8Array(n);
    this.cam = new THREE.PerspectiveCamera(20, 1, 0.05, 80);
    this.maskMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.maskScene = new THREE.Scene();
    this.hideList = [];          // things seekers should not "see" (cones, fx)
    this.capRTs = new Map();
    this.prevClear = new THREE.Color();
  }

  frame(center, radius, eye, pad = 1.25) {
    const cam = this.cam;
    cam.position.copy(eye); cam.lookAt(center);
    const d = Math.max(0.3, eye.distanceTo(center));
    cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.min(radius * pad / d, 2.5)));
    cam.near = 0.05; cam.far = d + 60;
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }

  begin() {
    this.prevRT = this.r.getRenderTarget();
    this.r.getClearColor(this.prevClear); this.prevAlpha = this.r.getClearAlpha();
    this.hidden = [];
    for (const o of this.hideList) if (o && o.visible) { o.visible = false; this.hidden.push(o); }
  }
  end() {
    for (const o of this.hidden) o.visible = true;
    this.r.setRenderTarget(this.prevRT);
    this.r.setClearColor(this.prevClear, this.prevAlpha);
  }

  // returns { vis 0..1 (difference), camo 0..1, px }
  measure(hider, eye) {
    hider.getBounds(_box); _box.getCenter(_c); _box.getSize(_s);
    const radius = Math.max(0.3, _s.length() / 2);
    this.frame(_c, radius, eye);
    const S = this.size, r = this.r;
    this.begin();
    r.setRenderTarget(this.rtA); r.render(this.scene, this.cam);
    r.readRenderTargetPixels(this.rtA, 0, 0, S, S, this.bufA);
    hider.root.visible = false;
    r.setRenderTarget(this.rtB); r.render(this.scene, this.cam);
    r.readRenderTargetPixels(this.rtB, 0, 0, S, S, this.bufB);
    hider.root.visible = true;
    // mask: the chameleon alone in white
    const parent = hider.root.parent;
    this.maskScene.add(hider.root);
    hider.setOverride(this.maskMat);
    r.setClearColor(0x000000, 1);
    r.setRenderTarget(this.rtM); r.clear(); r.render(this.maskScene, this.cam);
    r.readRenderTargetPixels(this.rtM, 0, 0, S, S, this.bufM);
    hider.setOverride(null);
    if (parent) parent.add(hider.root);
    this.end();
    return this.compare();
  }

  compare() {
    const A = this.bufA, B = this.bufB, M = this.bufM; const n = this.size * this.size;
    let cnt = 0, acc = 0;
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      if (M[o] < 128) continue;
      cnt++;
      const dr = LUT[A[o]] - LUT[B[o]], dg = LUT[A[o + 1]] - LUT[B[o + 1]], db = LUT[A[o + 2]] - LUT[B[o + 2]];
      const d = Math.sqrt(0.3 * dr * dr + 0.59 * dg * dg + 0.11 * db * db) / 255;
      acc += Math.max(0, d - 0.05);
    }
    const vis = cnt ? acc / cnt : 0;
    const camo = Math.max(0, Math.min(1, 1 - (vis - 0.03) / 0.13));
    return { vis, camo, px: cnt };
  }

  // Lighting-aware camouflage: which paint colors would make this chameleon
  // look exactly like the room behind it from `eye`? We render the room
  // without it, then the chameleon in pure white (its own light and shade),
  // and divide. Returns sRGB paint colors, rows bottom-up.
  captureCamo(cham, eye, size, hideRoots, pad = 1.3) {
    let rt = this.capRTs.get(size);
    if (!rt) { rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true }); this.capRTs.set(size, rt); }
    cham.getBounds(_box); _box.getCenter(_c); _box.getSize(_s);
    this.frame(_c, Math.max(0.35, _s.length() / 2), eye, pad);
    if (!this.whiteMat) this.whiteMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff });
    const n = size * size * 4; const bg = new Uint8Array(n), W = new Uint8Array(n), M = new Uint8Array(n);
    const lights = []; this.scene.traverse(o => { if (o.isLight) lights.push([o, o.intensity]); });
    const bgCol = this.scene.background && this.scene.background.isColor ? this.scene.background.clone() : null;
    this.begin();
    const hid = [];
    for (const o of hideRoots) if (o.visible) { o.visible = false; hid.push(o); }
    let LS = 0.32;
    for (let attempt = 0; attempt < 3; attempt++) {
      for (const [l, i] of lights) l.intensity = i * LS;
      if (bgCol) this.scene.background.copy(bgCol).multiplyScalar(LS);
      this.whiteMat.emissive.setScalar(cham.emissive * LS);
      cham.root.visible = false;
      this.r.setRenderTarget(rt); this.r.render(this.scene, this.cam);
      this.r.readRenderTargetPixels(rt, 0, 0, size, size, bg);
      cham.root.visible = true; cham.setOverride(this.whiteMat);
      this.r.setRenderTarget(rt); this.r.render(this.scene, this.cam);
      this.r.readRenderTargetPixels(rt, 0, 0, size, size, W);
      cham.setOverride(null);
      let clip = false;
      for (let i = 0; i < n; i += 4) if (W[i] > 252 || bg[i] > 252 || bg[i + 1] > 252 || bg[i + 2] > 252) { clip = true; break; }
      if (!clip) break;
      LS *= 0.6;
    }
    for (const [l, i] of lights) l.intensity = i;
    if (bgCol) this.scene.background.copy(bgCol);
    // mask of the chameleon itself
    const parent = cham.root.parent;
    this.maskScene.add(cham.root); cham.setOverride(this.maskMat);
    this.r.setClearColor(0x000000, 1); this.r.setRenderTarget(rt); this.r.clear(); this.r.render(this.maskScene, this.cam);
    this.r.readRenderTargetPixels(rt, 0, 0, size, size, M);
    cham.setOverride(null); if (parent) parent.add(cham.root);
    for (const o of hid) o.visible = true;
    this.end();
    // average white-light level of the chameleon, used off its silhouette
    let ar = 0, ag = 0, ab = 0, cnt = 0;
    for (let i = 0; i < n; i += 4) if (M[i] > 127) { ar += W[i]; ag += W[i + 1]; ab += W[i + 2]; cnt++; }
    if (!cnt) { ar = ag = ab = 200; cnt = 1; }
    ar /= cnt; ag /= cnt; ab /= cnt;
    const out = new Uint8Array(n);
    const enc = (v) => { v = Math.max(0, Math.min(1, v)); return Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255); };
    for (let i = 0; i < n; i += 4) {
      const on = M[i] > 127;
      const wr = Math.max(8, on ? W[i] : ar), wg = Math.max(8, on ? W[i + 1] : ag), wb = Math.max(8, on ? W[i + 2] : ab);
      out[i] = enc(bg[i] / wr); out[i + 1] = enc(bg[i + 1] / wg); out[i + 2] = enc(bg[i + 2] / wb); out[i + 3] = 255;
    }
    return { pixels: out, w: size, h: size, camera: this.cam.clone() };
  }
}
