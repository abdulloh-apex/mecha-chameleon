import * as THREE from 'three';
import { Stage, sampleHit } from './stage.js';
import { STAGES } from './maps.js';
import { Figure, POSES, POSE_ORDER, HATS, noise3, poseThumbnails } from './figure.js';
import { Vision } from './camo.js';
import { Seeker, SKINS, SEEKER_SCALE } from './seekers.js';
import { online, onOnline, ensureJoined, syncMe, probeBoard, isDefaultName, rename, NAME_MSG, cleanName, nameError, submitRound, loadBoard } from './online.js';
import { POWERUPS, POWERS, BRUSHES, HAT_COLORS, shopThumbs } from './shop.js';
import { Room, newCode, cleanCode } from './net.js';
import { BotHider, BOT_NAMES } from './bots.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { FX } from './fx.js';
import { rng, rgbToHex, hexToRgb } from './textures.js';
import { Quests, levelInfo, levelReward } from './quests.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const isTouch = matchMedia('(pointer: coarse)').matches;

// ---------------------------------------------------------------- save data
const SAVE_KEY = 'crownChameleon.v1';
let saved = {};
try { saved = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); } catch { saved = {}; }
const save = Object.assign({ stars: {}, sfx: true, music: true, hq: !isTouch, tips: {}, recent: [], coins: 0, hat: null, robot: 'navy', owned: { hats: [], skins: ['navy'], up: [] }, namePrompted: false, xp: 0, inv: {}, brushMode: 'solid' }, saved);
if (!save.owned.brushes) save.owned.brushes = [];
if (!save.inv || typeof save.inv !== 'object') save.inv = {};
save.owned = Object.assign({ hats: [], skins: ['navy'], up: [] }, save.owned);
const hasUp = (k) => save.owned.up.includes(k);
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ } };
const quests = new Quests(save, persist);

// ---------------------------------------------------------------- renderer
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 220);
const hemi = new THREE.HemisphereLight('#ffffff', '#d9b98c', 1.5);
const sun = new THREE.DirectionalLight('#ffffff', 2);
sun.castShadow = true;
sun.shadow.camera.left = -17; sun.shadow.camera.right = 17; sun.shadow.camera.top = 17; sun.shadow.camera.bottom = -17;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 60;
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
scene.add(hemi, sun, sun.target);

function applyQuality() {
  const pr = Math.min(window.devicePixelRatio || 1, save.hq ? 2 : 1.25);
  renderer.setPixelRatio(pr);
  const size = save.hq ? (isTouch ? 2048 : 4096) : 1024;
  if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  if (save.hq) setupPost(); else dropPost();
  tuneShafts();
  resize();
}
// light beams add up differently with and without best graphics
function tuneShafts() { if (G.stage && G.stage.shaftMat) G.stage.shaftMat.opacity = post && save.hq ? 1 : 0.45; }
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.fov = w / h < 1 ? 68 : 55; camera.updateProjectionMatrix();
  if (post) { post.composer.setPixelRatio(renderer.getPixelRatio()); post.composer.setSize(w, h); }
}

// ---- best graphics: soft shadows in corners (ambient occlusion) and a gentle vignette
let post = null, postLoading = false;
const VignetteShader = {
  uniforms: { tDiffuse: { value: null }, amount: { value: 0.32 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform sampler2D tDiffuse; uniform float amount; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); vec2 d = vUv - 0.5; c.rgb *= 1.0 - amount * dot(d, d) * 1.8; gl_FragColor = c; }',
};
async function setupPost() {
  if (post || postLoading || G.noPost || location.search.includes('nopost')) return;
  postLoading = true;
  try {
    const M = await import('./lib/post.min.js');
    if (!save.hq) return;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    const composer = new M.EffectComposer(renderer, rt);
    composer.addPass(new M.RenderPass(scene, camera));
    const gtao = new M.GTAOPass(scene, camera, size.x, size.y);
    // work at half size on sharp screens: it costs a lot and looks the same
    const half = renderer.getPixelRatio() > 1.2;
    const setSize = gtao.setSize.bind(gtao);
    gtao.setSize = (w, h) => setSize(half ? Math.ceil(w / 2) : w, half ? Math.ceil(h / 2) : h);
    gtao.setSize(size.x, size.y);
    gtao.updateGtaoMaterial({ radius: 0.5, distanceExponent: 1.5, thickness: 1.5, scale: 1.0, samples: isTouch ? 8 : 12 });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: isTouch ? 8 : 12 });
    gtao.blendIntensity = 0.85;
    // see-through things (vision cones, light beams, effects) do not make shadows
    const hide = gtao._overrideVisibility.bind(gtao);
    gtao._overrideVisibility = function () {
      hide(); const c = this._visibilityCache;
      this.scene.traverse(o => { if (o.isMesh && o.visible && (o.userData.noAO || (o.material && o.material.transparent))) { o.visible = false; c.push(o); } });
    };
    composer.addPass(gtao);
    composer.addPass(new M.ShaderPass(VignetteShader));
    composer.addPass(new M.OutputPass());
    post = { composer, gtao };
    tuneShafts(); resize();
  } catch (e) { console.warn('Best graphics are not available here', e); G.noPost = true; }
  finally { postLoading = false; }
}
function dropPost() { if (post) { post.composer.dispose(); post.gtao.dispose(); post = null; } }
window.addEventListener('resize', resize);

const sound = new Sound(); sound.setSfx(save.sfx); sound.setMusic(save.music);
const input = new Input(canvas, $('joystick'));
const vision = new Vision(renderer, scene);
const fx = new FX(scene);
vision.hideList.push(fx.group);
const raycaster = new THREE.Raycaster();

// ---------------------------------------------------------------- game state
const G = {
  state: 'loading', mode: 'hide', stageIdx: 0, stage: null,
  player: null, robot: null, bots: [], seekers: [], hiders: [],
  phaseT: 0, painting: false, tool: 'brush', brush: 0.1, color: [87, 212, 104], color2: [255, 255, 255],
  undo: [], snaps: 2, paused: false, clock: 0, stats: {}, showcase: null, menuSeeker: null,
  vision, fx, rand: rng(Date.now() & 0xffff),
};
window.__game = G;
const PRESETS = ['#ffffff', '#1d1a33', '#e94f4f', '#ff8a2b', '#ffc93c', '#57d468', '#23b5a5', '#3e86f5', '#9a6cf0', '#ff7fb0', '#c98e55', '#8a8a8a'];


G.hideFromCapture = () => {
  const list = [fx.group, atmo];
  if (G.player) list.push(G.player.root);
  if (G.robot) list.push(G.robot.root);
  for (const b of G.bots) list.push(b.root);
  for (const s of G.seekers) list.push(s.root);
  if (G.showcase) list.push(G.showcase.root);
  if (G.menuSeeker) list.push(G.menuSeeker.root);
  for (const ns of G.netSeekers || []) list.push(ns.root);
  for (const h of G.hiders) if (h.netId || h.decoy) list.push(h.root);
  return list;
};

// ---------------------------------------------------------------- stage & entities
function loadStage(idx) {
  if (G.stage && G.stageIdx === idx) return;
  if (G.stage) { scene.remove(G.stage.group); G.stage.dispose(); }
  G.stageIdx = idx;
  const def = STAGES[idx];
  G.stage = new Stage(def);
  scene.add(G.stage.group);
  scene.background = new THREE.Color(def.bg);
  hemi.color.set(def.light.sky); hemi.groundColor.set(def.light.ground); hemi.intensity = def.light.hemi;
  sun.intensity = def.light.sun; sun.target.position.set(0, 0, 0);
  // shadows cover the whole map
  const half = Math.max(G.stage.W, G.stage.D) / 2 + 2;
  const sp = new THREE.Vector3(...def.light.sunPos).normalize().multiplyScalar(half + 20);
  sun.position.copy(sp);
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: half * 2 + 45 });
  sun.shadow.camera.updateProjectionMatrix();
  document.body.style.background = def.bg;
  buildAtmo(); tuneShafts();
}

// ---- floating dust that catches the light
const atmo = new THREE.Group(); scene.add(atmo);
let dust = null;
function buildAtmo() {
  if (dust) { atmo.remove(dust); dust.geometry.dispose(); dust.material.dispose(); dust = null; }
  const st = G.stage; const n = Math.min(900, Math.round(st.W * st.D * 0.9));
  const pos = new Float32Array(n * 3); const seed = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * st.W; pos[i * 3 + 1] = 0.2 + Math.random() * (st.wallH - 0.3); pos[i * 3 + 2] = (Math.random() - 0.5) * st.D; seed[i] = Math.random() * 100; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d');
  const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  const m = new THREE.PointsMaterial({ size: 0.045, map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, color: '#fff3d6' });
  dust = new THREE.Points(g, m); dust.userData.seed = seed; dust.frustumCulled = false;
  atmo.add(dust);
}
function updateAtmo(dt) {
  if (!dust) return;
  const p = dust.geometry.attributes.position; const a = p.array; const sd = dust.userData.seed; const t = G.clock;
  const h = G.stage.wallH;
  for (let i = 0; i < sd.length; i++) {
    a[i * 3] += Math.sin(t * 0.3 + sd[i]) * 0.04 * dt;
    a[i * 3 + 1] += (Math.cos(t * 0.23 + sd[i] * 1.7) * 0.03 + 0.008) * dt;
    a[i * 3 + 2] += Math.cos(t * 0.27 + sd[i] * 0.6) * 0.04 * dt;
    if (a[i * 3 + 1] > h - 0.1) a[i * 3 + 1] = 0.2;
  }
  p.needsUpdate = true;
}

function clearEntities() {
  const kill = (root) => { if (root && root.parent) root.parent.remove(root); };
  if (G.player) { kill(G.player.root); G.player.dispose(); }
  if (G.robot) kill(G.robot.root);
  for (const b of G.bots) { kill(b.root); b.cham.dispose(); }
  for (const s of G.seekers) kill(s.root);
  if (G.showcase) { kill(G.showcase.root); G.showcase.dispose(); }
  if (G.menuSeeker) kill(G.menuSeeker.root);
  for (const h of G.hiders) if (h.netId) { kill(h.root); h.dispose(); }
  for (const ns of G.netSeekers || []) kill(ns.root);
  for (const d of G.decoys || []) { kill(d.root); d.dispose(); }
  G.player = G.robot = G.showcase = G.menuSeeker = G.netSeeker = null; G.netSeekers = []; G.decoys = [];
  G.bots = []; G.seekers = []; G.hiders = [];
  vision.hideList = [fx.group, atmo];
  visCache.clear(); visQueue.clear();
  fx.clear(); clearLabels();
}

// ---------------------------------------------------------------- camera rig
const cam = { yaw: Math.PI, pitch: 0.42, dist: 4.4, want: 4.4, target: new THREE.Vector3(), smooth: new THREE.Vector3(), mode: 'follow', min: 1.4, max: 9 };
const _v = new THREE.Vector3(), _d = new THREE.Vector3();
function updateCamera(dt, focus, { lookOnly = false } = {}) {
  const l = input.consumeLook();
  cam.yaw -= l.dx * 0.0062; cam.pitch = clamp(cam.pitch + l.dy * 0.0048, -0.12, 1.35);
  cam.want = clamp(cam.want + l.zoom, cam.min, cam.max);
  cam.smooth.lerp(focus, 1 - Math.exp(-dt * 12));
  if (lookOnly) return;
  _d.set(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch));
  let dist = cam.want;
  if (G.stage) {
    const hit = G.stage.rayDistance(cam.smooth, _d, cam.want + 0.3);
    if (hit < dist + 0.3) dist = Math.max(0.55, hit - 0.3);
  }
  cam.dist += (dist - cam.dist) * (1 - Math.exp(-dt * (dist < cam.dist ? 25 : 6)));
  camera.position.copy(cam.smooth).addScaledVector(_d, cam.dist);
  if (camera.position.y < 0.15) camera.position.y = 0.15;
  camera.lookAt(cam.smooth);
}

// ---------------------------------------------------------------- labels (DOM over 3D)
const labelLayer = $('labels'); const labels = new Map();
function label(key, cls, html) {
  let el = labels.get(key);
  if (!el) { el = document.createElement('div'); labelLayer.appendChild(el); labels.set(key, el); el.dataset.html = ''; }
  if (el.className !== 'wl ' + cls) el.className = 'wl ' + cls;
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
  return el;
}
function dropLabel(key) { const el = labels.get(key); if (el) { el.remove(); labels.delete(key); } }
function clearLabels() { for (const el of labels.values()) el.remove(); labels.clear(); }
const _p = new THREE.Vector3();
function toScreen(pos) {
  _p.copy(pos).project(camera);
  return { x: (_p.x * 0.5 + 0.5) * window.innerWidth, y: (-_p.y * 0.5 + 0.5) * window.innerHeight, behind: _p.z > 1 };
}
function place(el, pos) {
  const s = toScreen(pos);
  el.style.display = s.behind ? 'none' : '';
  el.style.transform = `translate(${s.x}px, ${s.y}px)`;
  return s;
}
function screenPop(x, y, cls, html = '', life = 1000) {
  const el = document.createElement('div'); el.className = 'wl ' + cls; el.innerHTML = html;
  el.style.transform = `translate(${x}px, ${y}px)`; labelLayer.appendChild(el);
  setTimeout(() => el.remove(), life);
}

// ---------------------------------------------------------------- HUD helpers
function show(id, on = true) { $(id).classList.toggle('show', on); }
function announce(big, small = '', cls = '') {
  const a = $('announce'); a.className = cls;
  a.innerHTML = `<span class="big">${big}</span>${small ? `<span class="small">${small}</span>` : ''}`;
}
let tipTimer = 0;
function tip(key, text, dur = 6) {
  if (key && save.tips[key]) return;
  if (key) { save.tips[key] = 1; persist(); }
  const t = $('tip'); t.textContent = text; t.classList.add('show'); tipTimer = dur;
}
function feed(text) {
  const d = document.createElement('div'); d.textContent = text; $('feed').appendChild(d);
  setTimeout(() => d.remove(), 3800);
}
const fmt = (t) => { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
function renderHiders() {
  const el = $('hiders'); el.innerHTML = '';
  if (G.mode === 'seek' || (G.mode === 'party' && G.role === 'seeker')) {
    const list = G.mode === 'seek' ? G.bots.map(b => b.cham) : G.hiders.filter(h => !h.left && !h.decoy);
    const found = list.filter(h => h.caught).length;
    const c = document.createElement('div'); c.className = 'count'; c.textContent = `Found ${found}/${list.length}`; el.appendChild(c);
    return;
  }
  for (const h of G.hiders) {
    if (h.decoy || h.left) continue;
    const d = document.createElement('div'); d.className = 'hider' + (h === G.player ? ' you' : '') + (h.caught ? ' out' : '');
    d.style.background = rgbToHex(h.averageColor()); d.title = h.name; el.appendChild(d);
  }
}

// ---------------------------------------------------------------- vision scheduling
const visCache = new Map(); const visQueue = new Map();
function getVis(seeker, hider, eye) {
  if (hider.ghostT > 0) return 0;
  const key = seeker.id + ':' + hider.uid;
  const c = visCache.get(key);
  const stale = !c || G.clock - c.t > 0.5 || c.eye.distanceToSquared(eye) > 0.6 || (hider.lastMove || 0) > c.t;
  if (stale) visQueue.set(key, { seeker, hider, eye: eye.clone(), age: c ? G.clock - c.t : 99 });
  return c ? c.vis : null;
}
function processVision(budget) {
  for (let n = 0; n < budget && visQueue.size; n++) {
    let bestKey = null, best = null;
    for (const [k, q] of visQueue) if (!best || q.age > best.age) { best = q; bestKey = k; }
    visQueue.delete(bestKey);
    if (best.hider.caught) continue;
    const m = vision.measure(best.hider, best.eye);
    visCache.set(bestKey, { vis: m.vis, t: G.clock, eye: best.eye });
  }
}

// ---------------------------------------------------------------- menu
let menuPattern = 0, menuT = 0;
const MENU_POSES = ['cheer', 'point', 'star', 'oops', 'facepalm', 'stand'];
function buildLogo() {
  const word = 'Chameleon'; const el = $('logoWord'); el.innerHTML = '';
  [...word].forEach((ch, i) => {
    const s = document.createElement('span'); s.textContent = ch;
    s.style.setProperty('--r', ((i % 2 ? 1 : -1) * (2 + (i * 7) % 4)) + 'deg');
    s.style.setProperty('--y', ((i * 13) % 5 - 2) + 'px');
    s.style.animationDelay = (-i * 0.42) + 's';
    el.appendChild(s);
  });
}
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z"/></svg>';
function stars(n, cls = '') { let s = ''; for (let i = 0; i < 3; i++) s += STAR.replace('<svg', `<svg class="${i < n ? 'on' : ''} ${cls}"`); return s; }
function renderStages() {
  const list = $('stageList'); const keep = list.scrollLeft; list.innerHTML = '';
  let total = 0;
  STAGES.forEach((s, i) => {
    const hs = save.stars['hide:' + s.id] || 0, ss = save.stars['seek:' + s.id] || 0; total += hs + ss;
    const b = document.createElement('button'); b.className = 'stage' + (i === G.stageIdx ? ' sel' : '');
    b.innerHTML = `<span class="sw">${s.swatch.map(c => `<i style="background:${c}"></i>`).join('')}</span>
      <b>${s.name}${s.huge ? '<em class="big huge">Huge</em>' : s.big ? '<em class="big">Big</em>' : ''}</b><small>${s.blurb}</small>
      <span class="st" title="Hide stars ${hs}/3, Seek stars ${ss}/3"><i class="dot hide"></i>${stars(hs)}<i class="dot seek"></i>${stars(ss)}<em class="lvl ${s.level}">${s.level}</em></span>`;
    b.addEventListener('click', () => { sound.init(); sound.play('click'); if (G.stageIdx !== i) { loadStage(i); setupShowcase(); } renderStages(); });
    list.appendChild(b);
  });
  $('starTotal').textContent = total;
  $('starTotal').nextElementSibling.textContent = '/' + STAGES.length * 6;
  list.scrollLeft = keep;
  const sel = list.children[G.stageIdx];
  if (sel) { const l = sel.offsetLeft - list.offsetLeft, r = l + sel.offsetWidth; if (l < list.scrollLeft) list.scrollLeft = l; else if (r > list.scrollLeft + list.clientWidth) list.scrollLeft = r - list.clientWidth; }
  stageEdges();
}
// the room list scrolls sideways: arrows, mouse wheel and a fade show there is more
function stageEdges() {
  const L = $('stageList'); const max = L.scrollWidth - L.clientWidth;
  L.classList.toggle('more-r', L.scrollLeft < max - 4); L.classList.toggle('more-l', L.scrollLeft > 4);
  $('stPrev').disabled = L.scrollLeft <= 4; $('stNext').disabled = L.scrollLeft >= max - 4;
}
$('stageList').addEventListener('scroll', stageEdges, { passive: true });
$('stageList').addEventListener('wheel', (e) => {
  const L = e.currentTarget; if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || L.scrollWidth <= L.clientWidth) return;
  e.preventDefault(); L.scrollBy({ left: e.deltaY, behavior: 'smooth' });
}, { passive: false });
for (const [id, dir] of [['stPrev', -1], ['stNext', 1]]) $(id).addEventListener('click', () => { sound.init(); sound.play('click'); const L = $('stageList'); L.scrollBy({ left: dir * L.clientWidth * 0.9, behavior: 'smooth' }); });
addEventListener('resize', () => stageEdges());

function setupShowcase() {
  clearEntities();
  const st = G.stage;
  const c = new Figure({ name: 'Showcase' });
  c.root.position.set(st.def.spawn.x, 0, st.def.spawn.z);
  c.root.rotation.y = 0.5; c.root.scale.setScalar(1.2);
  c.setPose('cheer'); c.setHat(save.hat);
  scene.add(c.root); G.showcase = c;
  const s = new Seeker({ controlled: true });
  s.pos.set(st.def.spawn.x - 2.2, 0, st.def.spawn.z - 1.6); s.yaw = 0.6; s.setEye('calm'); s.cone.visible = false; s.setSkin(save.robot);
  scene.add(s.root); G.menuSeeker = s;
  menuPattern = 0; menuT = 0;
  paintShowcase();
}

function paintShowcase() {
  const c = G.showcase; if (!c) return;
  const pal = STAGES[G.stageIdx].swatch.map(hexToRgb);
  const k = menuPattern % 4; const a = pal[menuPattern % pal.length], b = pal[(menuPattern + 2) % pal.length], d = pal[(menuPattern + 3) % pal.length];
  c.paintFunction((x, y, z, out) => {
    let col;
    if (k === 0) { const n = noise3(x * 7 + 3, y * 7, z * 7); col = n > 0.62 ? b : n > 0.42 ? a : d; }
    else if (k === 1) { col = Math.floor((y + 2) * 9) % 2 ? a : d; }
    else if (k === 2) { col = x > 0 ? a : b; }
    else { const t = clamp(y / 1.2, 0, 1); col = [0, 1, 2].map(i => b[i] + (a[i] - b[i]) * t); }
    out[0] = col[0]; out[1] = col[1]; out[2] = col[2];
  });
  fx.burstAt(c.root.position.clone().add(new THREE.Vector3(0, 0.6, 0)), a, 14);
}

function showMenu() {
  G.state = 'menu'; G.paused = false;
  exitPaint(true);
  for (const id of ['hud', 'paintbar', 'results', 'pause', 'loading', 'blind']) show(id, false);
  G.shake = 0; sound.setIntensity(0);
  $('count').classList.remove('show');
  $('announce').innerHTML = '';
  loadStage(G.stageIdx);
  setupShowcase();
  renderStages();
  show('menu');
  renderCoins(); renderQuestBadge(); setTimeout(maybeAskName, 400);
  input.allowMove = false;
  cam.yaw = 0.35; cam.pitch = 0.3; cam.want = cam.dist = 5.2;
  sound.music('menu');
}

function updateMenu(dt) {
  const c = G.showcase; if (!c) return;
  menuT += dt;
  if (menuT > 3) {
    menuT = 0; menuPattern++; paintShowcase(); sound.play('dab');
    c.setPose(MENU_POSES[menuPattern % MENU_POSES.length]);
  }
  c.update(dt, {});
  // face the camera in a three-quarter view, swaying gently
  c.root.rotation.y = cam.yaw - 0.75 + Math.sin(G.clock * 0.6) * 0.45;
  if (G.menuSeeker) {
    const s = G.menuSeeker; s.animate(dt);
    const t = G.clock * 0.4; s.pos.x = c.root.position.x - 2.4 + Math.sin(t) * 0.4; s.pos.z = c.root.position.z - 1.4 + Math.cos(t * 0.7) * 0.3;
    s.yaw = Math.atan2(c.root.position.x - s.pos.x, c.root.position.z - s.pos.z);
  }
  cam.yaw += dt * 0.06;
  const W = window.innerWidth, H = window.innerHeight; const narrow = W < 560;
  const dist = narrow ? 6.4 : 5.0;
  const focus = c.root.position.clone().add(new THREE.Vector3(0, narrow ? -0.75 : 0.65, 0));
  // put the figure in the middle of the space the menu leaves free
  const menuRight = narrow ? 0 : $('menu').querySelector('.menu-main').getBoundingClientRect().right;
  const targetX = narrow ? W / 2 : (menuRight + W) / 2;
  const ndc = targetX / W * 2 - 1;
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * dist * camera.aspect;
  const right = new THREE.Vector3(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw));
  focus.addScaledVector(right, -ndc * half);
  cam.smooth.copy(focus);
  _d.set(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch));
  const from = c.root.position.clone().add(new THREE.Vector3(0, 0.9, 0));
  const hit = G.stage.rayDistance(from, _d, dist + 0.5);
  const dd = Math.min(dist, Math.max(1.6, hit - 0.4));
  camera.position.copy(focus).addScaledVector(_d, dd);
  camera.lookAt(focus);
}

// ---------------------------------------------------------------- start a round
function startRound(mode) {
  for (const id of ['nameM', 'boardM', 'shopM', 'questM']) show(id, false);
  sound.init();
  G.mode = mode; G.role = null; G.paused = false;
  show('menu', false); show('results', false); show('pause', false); show('blind', false);
  $('btnAgain').style.display = ''; $('btnMenu').textContent = 'Menu';
  clearEntities();
  const st = G.stage; const def = st.def; const D = { ...def.diff };
  if (hasUp('time')) D.hide += 10;
  G.diff = D; G.rand = rng((Date.now() ^ (G.stageIdx * 7919)) & 0xffffff);
  G.stats = { maxSusp: 0, camoAtSeek: 0, seekSurvived: 0, misses: 0, found: 0, botsCaught: 0 };
  G.undo = []; G.snaps = hasUp('snap') ? 3 : 2; G.painting = false; G.tool = 'brush';
  G.hearts = mode === 'seek' ? 5 : null; G.maxHearts = 5; G.outOfHearts = false;
  const hatKeys = Object.keys(HATS);
  let uid = 1;
  const spawn = def.spawn; const dock = def.dock;

  if (mode === 'hide') {
    const p = new Figure({ name: 'You', isPlayer: true });
    p.uid = uid++; p.root.position.set(spawn.x, 0, spawn.z); p.root.rotation.y = Math.PI;
    p.vel = new THREE.Vector3(); p.onGround = true; p.lastMove = 0;
    p.setHat(save.hat); p.quietFeet = hasUp('quiet');
    scene.add(p.root); G.player = p; G.hiders = [p];
    const names = shuffle(BOT_NAMES.slice());
    const spots = st.pickSpots(D.bots, G.rand, [{ x: spawn.x, z: spawn.z }]);
    spots.forEach((spot, i) => {
      const q = D.botQ[0] + (D.botQ[1] - D.botQ[0]) * G.rand();
      const b = new BotHider({ name: names[i], seed: i + 1, quality: q, stage: st, spot });
      b.cham.uid = uid++;
      if (G.rand() < 0.45) b.cham.setHat(hatKeys[Math.floor(G.rand() * hatKeys.length)]);
      const nn = st.nearestNode(spawn.x + (i - (spots.length - 1) / 2) * 1.7, spawn.z - 2.4 - (i % 2) * 0.7);
      b.planRoute(nn ? { x: nn.x, z: nn.z } : { x: spawn.x, z: spawn.z }); b.cham.root.rotation.y = Math.PI;
      scene.add(b.root); G.bots.push(b); G.hiders.push(b.cham);
    });
    for (let i = 0; i < D.seekers; i++) {
      const s = new Seeker({ skill: D.skill, name: 'Seeker ' + (i + 1) });
      const sn = st.nearestNode(dock.x + (i - (D.seekers - 1) / 2) * 1.3, dock.z) || dock;
      s.pos.set(sn.x, 0, sn.z); s.yaw = Math.PI; s.setEye('off');
      scene.add(s.root); G.seekers.push(s); vision.hideList.push(s.root);
    }
    G.state = 'intro'; G.phaseT = 2.6; G.introT = 0;
    cam.yaw = Math.PI * 0 + 0.0; cam.pitch = 0.5; cam.want = 4.2; cam.dist = 4.2;
    $('phaseLabel').textContent = 'Hide and paint'; $('phaseTime').textContent = fmt(D.hide);
    announce('Hide!', `Paint yourself to blend in. Seekers wake up in ${D.hide} seconds.`, 'hide');
    sound.music('hide'); sound.play('whoosh');
  } else {
    const r = new Seeker({ controlled: true, name: 'You' });
    const rn = st.nearestNode(dock.x, dock.z - 2.2) || dock;
    r.pos.set(rn.x, 0, rn.z); r.yaw = Math.PI; r.setEye('calm'); r.setSkin(save.robot);
    scene.add(r.root); G.robot = r;
    const names = shuffle(BOT_NAMES.slice());
    const spots = st.pickSpots(D.seekBots, G.rand, [{ x: dock.x, z: dock.z }]);
    spots.forEach((spot, i) => {
      const q = D.seekQ[0] + (D.seekQ[1] - D.seekQ[0]) * G.rand();
      const b = new BotHider({ name: names[i], seed: i + 1, quality: q, stage: st, spot });
      b.cham.uid = uid++; b.state = 'pending';
      if (G.rand() < 0.45) b.cham.setHat(hatKeys[Math.floor(G.rand() * hatKeys.length)]);
      scene.add(b.root); G.bots.push(b); G.hiders.push(b.cham);
      b.settle();
    });
    G.state = 'count'; G.phaseT = 3.2; G.countShown = -1; G.bakeIdx = 0;
    cam.yaw = 0; cam.pitch = 0.36; cam.want = cam.dist = 4.4;
    $('count').classList.add('show');
    sound.music('seek');
  }
  renderHiders();
  show('hud');
  $('btnReady').style.display = mode === 'hide' ? '' : 'none';
  $('btnPaint').style.display = mode === 'hide' ? '' : 'none';
  $('btnPose').style.display = mode === 'hide' ? '' : 'none';
  $('btnJump').style.display = mode === 'hide' ? '' : 'none';
  $('btnScan').style.display = mode === 'seek' ? '' : 'none';
  $('btnTaunt').style.display = 'none'; $('btnSprint').style.display = '';
  G.stam = 1; G.tired = false; tauntCool = 0; G.shake = 0;
  $('meter').style.display = mode === 'hide' ? '' : 'none';
  $('crosshair').style.display = 'none';
  $('btnReady').disabled = false; $('btnPaint').disabled = false;
  $('phaseLabel').parentElement.classList.remove('hurry');
  setActions(true);
  resetPowers();
}

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(G.rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function setActions(on) { $('actions').style.display = on ? '' : 'none'; }

// ---------------------------------------------------------------- running
G.stam = 1; G.tired = false; G.sprintHeld = false; G.sprintSec = 0;
let puffT = 0;
function sprintFactor(dt, moving, pos) {
  const want = (input.keys.has('shift') || G.sprintHeld) && moving && !G.tired;
  if (want) {
    G.stam -= dt / 2.8; G.sprintSec += dt;
    if (G.sprintSec >= 5) { quests.add('sprint', Math.floor(G.sprintSec)); G.sprintSec %= 1; }
    if (G.stam <= 0) { G.stam = 0; G.tired = true; }
    puffT -= dt; if (pos && puffT <= 0) { puffT = 0.09; fx.burstAt(new THREE.Vector3(pos.x, (pos.y || 0) + 0.05, pos.z), [235, 232, 225], 1, 0.5); }
  } else {
    G.stam = Math.min(1, G.stam + dt / (G.tired ? 5 : 3.2));
    if (G.tired && G.stam > 0.35) G.tired = false;
  }
  const b = $('btnSprint'); b.style.setProperty('--s', G.stam.toFixed(3)); b.classList.toggle('on', want); b.classList.toggle('tired', G.tired);
  return want ? 1.65 : 1;
}

// ---------------------------------------------------------------- hide mode: player
const _move = new THREE.Vector3();
function updatePlayer(dt) {
  const p = G.player; if (!p || p.caught) return;
  const root = p.root; const st = G.stage;
  const canMove = !G.painting && (G.state === 'hide' || G.state === 'seek');
  input.allowMove = canMove;
  const mx = input.move.x, my = input.move.y;
  const fwdX = -Math.sin(cam.yaw), fwdZ = -Math.cos(cam.yaw);
  const rX = Math.cos(cam.yaw), rZ = -Math.sin(cam.yaw);
  _move.set(fwdX * -my + rX * mx, 0, fwdZ * -my + rZ * mx);
  // walking always gets you back on your feet
  if (_move.lengthSq() > 0.01 && !p.standing && p.onGround) p.setPose('stand');
  const sp = 3.7 * sprintFactor(dt, _move.lengthSq() > 0.01, root.position);
  const acc = 1 - Math.exp(-dt * 14);
  p.vel.x += (_move.x * sp - p.vel.x) * acc; p.vel.z += (_move.z * sp - p.vel.z) * acc;
  const before = root.position.clone();
  root.position.x += p.vel.x * dt; root.position.z += p.vel.z * dt;
  st.resolve(root.position, p.radius, p.height);
  p.vel.y -= 24 * dt;
  root.position.y += p.vel.y * dt;
  const ground = st.groundAt(root.position.x, root.position.z, 0.3, Math.max(root.position.y, before.y));
  if (root.position.y <= ground) { root.position.y = ground; p.vel.y = 0; p.onGround = true; } else p.onGround = false;
  const moved = Math.hypot(root.position.x - before.x, root.position.z - before.z) + Math.abs(root.position.y - before.y);
  const moving = _move.lengthSq() > 0.01 && moved > 0.002;
  if (moved > 0.004) p.lastMove = G.clock;
  if (moving) {
    const yaw = Math.atan2(_move.x, _move.z); let d = yaw - root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
    root.rotation.y += d * (1 - Math.exp(-dt * 12));
  }
  p.movingRecently = G.clock - p.lastMove < 0.6;
  p.eyesClosed = G.state === 'seek' && !p.movingRecently;
  p.update(dt, { moving, speed: Math.hypot(p.vel.x, p.vel.z), frozen: G.state === 'seek' && !moving });
}

function jump() {
  const p = G.player; if (!p || G.painting || p.caught || !p.onGround) return;
  if (G.state !== 'hide' && G.state !== 'seek') return;
  p.vel.y = 7.4; p.onGround = false; p.lastMove = G.clock; sound.play('jump');
}

// ---------------------------------------------------------------- powers
// Bought in the shop and used up. Each kind can be used once per round.
function myRole() { return G.mode === 'seek' || (G.mode === 'party' && G.role === 'seeker') ? 'seek' : 'hide'; }
function resetPowers() {
  G.used = new Set(); G.decoys = [];
  G.radarT = G.xrayT = G.speedT = G.frozenT = 0; G.splashNext = false; G.seekerOut = false;
  G.stats.sneaky = 0; sneakyT = 0; sneakyShow = 0;
  renderPowers(); renderHearts();
}
function renderPowers() {
  const box = $('powers'); if (!box) return;
  const live = ['intro', 'hide', 'seek', 'count'].includes(G.state) && !(G.player && G.player.caught) && !G.seekerOut;
  const role = myRole();
  const list = Object.entries(POWERS).filter(([k, p]) => p.role === role && ((save.inv[k] || 0) > 0 || G.used.has(k)));
  const key = live + role + list.map(([k]) => k + (save.inv[k] || 0) + G.used.has(k)).join();
  if (box.dataset.k === key) return;
  box.dataset.k = key;
  box.innerHTML = live ? list.map(([k, p]) => `<button class="${p.role}${G.used.has(k) ? ' used' : ''}" data-pow="${k}" aria-label="${p.label}" title="${p.label}">${p.icon}<i>${save.inv[k] || 0}</i></button>`).join('') : '';
}
$('powers').addEventListener('click', (e) => { const b = e.target.closest('button[data-pow]'); if (b) usePower(b.dataset.pow); });
function usePower(k) {
  const p = POWERS[k]; if (!p || G.used.has(k) || !(save.inv[k] > 0) || G.paused) return;
  if (p.role !== myRole()) return;
  const hunting = G.state === 'seek';
  if (k !== 'decoy' && !hunting) { tip('pw-wait', p.role === 'hide' ? 'Save this power for when the seekers are searching.' : 'Use this power when the search starts.', 4); return; }
  if (k === 'decoy' && (!G.player || G.player.caught || G.painting)) return;
  save.inv[k]--; persist(); G.used.add(k); sound.play('power');
  const me = G.player ? G.player.root.position.clone() : G.robot ? G.robot.pos.clone() : new THREE.Vector3();
  switch (k) {
    case 'decoy': {
      const d = spawnDecoy(G.player.root.position.clone(), G.player.root.rotation.y, G.player.pose, save.hat, G.player.snapshot());
      if (G.mode === 'party') partySend('decoy', { id: myPid, x: +me.x.toFixed(2), y: +me.y.toFixed(2), z: +me.z.toFixed(2), r: +G.player.root.rotation.y.toFixed(2), p: POSE_ORDER.indexOf(G.player.pose), h: save.hat || '', img: G.player.paintImage(0.8) });
      d.netId = null; feed('Decoy placed! Now sneak away from it.');
      break;
    }
    case 'smoke':
      smokeFx(me);
      for (const sk of G.seekers) if (sk.target === G.player || sk.state === 'chase' || sk.state === 'investigate') { sk.susp.set(G.player, 0); sk.bored.set(G.player, 6); if (sk.state === 'chase' || sk.state === 'investigate') { sk.state = 'look'; sk.timer = 2; sk.target = null; sk.path = []; sk.alert = ''; } }
      setGhost(G.player, 3);
      if (G.mode === 'party') { partySend('smoke', { x: +me.x.toFixed(2), y: +me.y.toFixed(2), z: +me.z.toFixed(2) }); partySend('ghost', { id: myPid, t: 3 }); }
      feed('Poof! Run and hide again.');
      break;
    case 'freeze':
      fx.ring(me, '#8fe3ff', 14, 1.0); fx.burstAt(me.clone().setY(me.y + 1), [180, 240, 255], 30, 2.4);
      for (const sk of G.seekers) if (sk.pos.distanceTo(me) < 14) { sk.frozenT = 6; sk.setEye('frozen'); }
      if (G.mode === 'party') partySend('freeze', { x: +me.x.toFixed(2), z: +me.z.toFixed(2) });
      feed('Seekers near you are frozen!');
      break;
    case 'ghost':
      setGhost(G.player, 8);
      if (G.mode === 'party') partySend('ghost', { id: myPid, t: 8 });
      feed('You are a ghost for 8 seconds: move freely!');
      break;
    case 'radar': G.radarT = 15; feed('Radar on: you can see every seeker.'); break;
    case 'xray': G.xrayT = 2.2; fx.ring(me, '#5ff2ff', 15, 1.0); break;
    case 'speed': G.speedT = 10; G.stam = 1; G.tired = false; feed('Rocket boots on!'); break;
    case 'heart': G.hearts = (G.hearts || 0) + 1; renderHearts(true); break;
    case 'clock':
      G.phaseT += 20; feed('+20 seconds!');
      if (G.mode === 'party') partySend('addtime', { n: P.round ? P.round.seed : 0, t: 20 });
      break;
    case 'splash': G.splashNext = true; feed('Your next shot splashes everything nearby!'); break;
  }
  renderPowers();
}
function smokeFx(p) {
  for (let i = 0; i < 4; i++) fx.burstAt(p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.4 + i * 0.35, (Math.random() - 0.5) * 0.8)), [215, 215, 222], 26, 2.2);
  fx.ring(p, '#d7d7de', 3.5, 0.8); sound.play('whoosh');
}
function setGhost(f, t) { if (!f) return; f.ghostT = Math.max(f.ghostT || 0, t); f.setOpacity(0.28); }
function spawnDecoy(pos, rotY, pose, hat, snap, img) {
  const d = new Figure({ name: 'Decoy' }); d.decoy = true; d.uid = 5000 + (G.decoys.length + 1) * 17;
  d.setHat(hat || null); if (POSES[pose]) d.setPose(pose);
  if (snap) d.restore(snap); else if (img) d.applyImage(img);
  d.flush(); d.eyesClosed = true;
  d.root.position.copy(pos); d.root.rotation.y = rotY;
  d.update(0.016, { frozen: true });
  scene.add(d.root); G.hiders.push(d); G.decoys.push(d);
  fx.burstAt(pos.clone().setY(pos.y + 0.8), [255, 255, 255], 14, 1.2);
  return d;
}
function removeDecoy(d) {
  if (!d || d.gone) return; d.gone = true; d.caught = true;
  fx.burstAt(d.root.position.clone().setY(d.root.position.y + 0.7), [230, 230, 236], 30, 2);
  sound.play('pop');
  if (d.root.parent) d.root.parent.remove(d.root); d.dispose();
  G.hiders = G.hiders.filter(h => h !== d); G.decoys = G.decoys.filter(h => h !== d);
}
function updatePowers(dt) {
  if (G.radarT > 0) G.radarT -= dt;
  if (G.xrayT > 0) G.xrayT -= dt;
  if (G.speedT > 0) G.speedT -= dt;
  if (G.frozenT > 0) { G.frozenT -= dt; }
  $('frozenFx').classList.toggle('on', G.frozenT > 0);
  for (const h of G.hiders) if (h.ghostT > 0) { h.ghostT -= dt; if (h.ghostT <= 0) h.setOpacity(1); }
  for (const d of G.decoys) if (!d.gone) d.update(dt, { frozen: true });
  renderPowers();
}

// ---------------------------------------------------------------- hearts (seekers)
function renderHearts(pop) {
  const el = $('hearts'); const on = myRole() === 'seek' && G.hearts != null && ['count', 'seek', 'hide'].includes(G.state) && (G.mode !== 'party' || G.role === 'seeker');
  el.classList.toggle('on', !!on);
  if (!on) return;
  const n = Math.max(0, G.hearts), max = Math.max(n, G.maxHearts || 5);
  el.innerHTML = Array.from({ length: max }, (_, i) => `<i class="${i < n ? '' : 'gone'}${pop && i === n - 1 ? ' pop' : ''}"></i>`).join('');
}
function loseHeart() {
  G.hearts = Math.max(0, (G.hearts || 0) - 1); renderHearts();
  if (navigator.vibrate) navigator.vibrate(60);
  G.shake = Math.max(G.shake || 0, 0.3);
  if (G.hearts > 0) { if (G.hearts === 1) feed('Careful: one heart left!'); return false; }
  return true;   // out of hearts
}

// ---------------------------------------------------------------- sneaky seconds
// Time a seeker is looking right at you without finding you.
let sneakyT = 0, sneakyShow = 0;
const _se = new THREE.Vector3(), _sc = new THREE.Vector3();
function sneakyTick(dt, lookers) {
  const p = G.player; if (!p || p.caught) { $('sneaky').classList.remove('on'); return; }
  sneakyT -= dt; sneakyShow -= dt;
  if (sneakyT <= 0) {
    sneakyT = 0.25;
    _sc.copy(p.root.position); _sc.y += p.height * 0.55;
    let seen = false;
    for (const L of lookers) {
      _se.copy(L.eye); const dx = _sc.x - _se.x, dz = _sc.z - _se.z; const d = Math.hypot(dx, dz);
      if (d > 14 || d < 0.8) continue;
      if ((Math.sin(L.yaw) * dx + Math.cos(L.yaw) * dz) / d < 0.78) continue;
      if (!G.stage.lineOfSight(_se, _sc)) continue;
      seen = true; break;
    }
    if (seen) { G.stats.sneaky = (G.stats.sneaky || 0) + 0.25; sneakyShow = 1.2; }
  }
  const el = $('sneaky');
  if (sneakyShow > 0 && G.stats.sneaky >= 1) { el.textContent = `Right under their nose! ${Math.floor(G.stats.sneaky)}s`; el.classList.add('on'); }
  else el.classList.remove('on');
}

// ---------------------------------------------------------------- taunts
let tauntCool = 0;
const TAUNT_COOL = 7;
function canTaunt() { return G.player && !G.player.caught && !G.painting && G.state === 'seek' && (G.mode === 'hide' || (G.mode === 'party' && G.role === 'hider')); }
function taunt() {
  if (!canTaunt() || tauntCool > 0) return;
  const p = G.player; tauntCool = TAUNT_COOL;
  const k = Math.floor(Math.random() * 4); sound.play('taunt' + k);
  const pos = p.root.position.clone();
  tauntFx(pos);
  if (p.onGround) { p.vel.y = 4.2; p.onGround = false; }
  p.lastMove = G.clock;
  G.stats.taunts = (G.stats.taunts || 0) + 1;
  screenPop(innerWidth / 2, innerHeight * 0.55, 'float', G.stats.taunts <= 10 ? '+4 coins if you get away with it' : 'Taunt!', 1300);
  quests.add('taunt');
  if (G.mode === 'hide') for (const s of G.seekers) s.hear(pos, p, 0.35);
  else partySend('taunt', { k, x: +pos.x.toFixed(2), y: +pos.y.toFixed(2), z: +pos.z.toFixed(2) });
  tip('taunt', 'Taunting is loud: seekers come to look. Get away with it for extra coins!', 6);
}
function tauntFx(pos) {
  fx.ring(pos, '#ffb020', 5, 0.9);
  fx.burstAt(pos.clone().add(new THREE.Vector3(0, 1.1, 0)), [255, 200, 60], 12, 1.6);
}

function cyclePose(name) {
  const p = G.player; if (!p || p.caught) return;
  const next = name || POSE_ORDER[(POSE_ORDER.indexOf(p.pose) + 1) % POSE_ORDER.length];
  if (next === p.pose || !POSES[next]) return;
  p.setPose(next); p.lastMove = G.clock; sound.play('pose');
  renderPoses();
  screenPop(window.innerWidth / 2, window.innerHeight * 0.62, 'float', POSES[next].label, 900);
}

// ---------------------------------------------------------------- painting
function enterPaint() {
  if (!(G.mode === 'hide' || (G.mode === 'party' && G.role === 'hider')) || G.state !== 'hide' || !G.player || G.player.caught || G.painting) return;
  G.painting = true; input.allowMove = false; input.releaseJoy();
  show('paintbar'); setActions(false);
  document.body.classList.add('painting');
  document.body.style.setProperty('--pbh', document.querySelector('#paintbar .pb').offsetHeight + 'px');
  cam.want = 2.5; cam.min = 1.1;
  renderPoses(); renderColors(); setTool(G.tool);
  sound.play('pop');
  tip('paint', isTouch ? 'Tap Picker, then tap the room to copy its color. Brush it on. Drag away from yourself to turn the camera.' : 'Click Picker, then click the room to copy its color. Brush it on. Drag away from yourself to turn the camera.', 8);
}
function exitPaint(silent = false) {
  if (!G.painting) return;
  G.painting = false; input.cancelAll(); show('paintbar', false);
  if (G.mode === 'party' && P.paintDirty) sendPaint(true);
  document.body.classList.remove('painting');
  if (G.state === 'hide' || G.state === 'seek') setActions(true);
  cam.want = 4.2; cam.min = 1.4;
  if (!silent) sound.play('click');
}
function setTool(t) {
  G.tool = t;
  document.querySelectorAll('.tool[data-tool]').forEach(b => b.classList.toggle('sel', b.dataset.tool === t));
}
function setColor(rgb, addRecent = true, fromShade = false) {
  const next = rgb.map(v => clamp(Math.round(v), 0, 255));
  if (!fromShade) {
    if (G.color && rgbToHex(G.color) !== rgbToHex(next)) G.color2 = G.color.slice();
    G.baseColor = next.slice(); G.shade = 0; $('shade').value = 0;
  }
  G.color = next;
  updateStyleBtn();
  const hex = rgbToHex(G.color);
  $('currentColor').style.setProperty('--c', hex);
  $('colorInput').value = hex;
  if (addRecent) {
    save.recent = [hex, ...save.recent.filter(h => h !== hex)].slice(0, 8); persist();
  }
  renderColors();
}
// lighter or darker version of the picked color
function shadeOf(rgb, k) {
  if (!k) return rgb.slice();
  return k > 0 ? rgb.map(c => c + (255 - c) * k * 0.1) : rgb.map(c => c * (1 + k * 0.11));
}
$('shade').addEventListener('input', (e) => { G.shade = +e.target.value; setColor(shadeOf(G.baseColor || G.color, G.shade), false, true); });
const STYLE_NAMES = { solid: 'Solid', spray: 'Spray', stripes: 'Stripes', checker: 'Checker', dots: 'Dots' };
function styles() { return ['solid', ...Object.keys(BRUSHES).filter(k => save.owned.brushes.includes(k))]; }
function updateStyleBtn() {
  const b = $('btnStyle'); if (!b) return;
  const list = styles(); if (!list.includes(save.brushMode)) save.brushMode = 'solid';
  b.style.display = list.length > 1 ? '' : 'none';
  b.dataset.mode = save.brushMode; $('styleName').textContent = STYLE_NAMES[save.brushMode];
  b.style.setProperty('--c1', rgbToHex(G.color || [255, 255, 255])); b.style.setProperty('--c2', rgbToHex(G.color2 || [255, 255, 255]));
}
bind('btnStyle', () => {
  const list = styles(); save.brushMode = list[(list.indexOf(save.brushMode) + 1) % list.length]; persist();
  sound.play('click'); updateStyleBtn();
  if (save.brushMode !== 'solid') tip('style', 'Brush styles use your color and the color you had before it. Brush size changes the pattern size.', 6);
});
function curPattern() {
  if (save.brushMode === 'solid' || !save.owned.brushes.includes(save.brushMode)) return null;
  return { kind: save.brushMode, rgb2: G.color2 || [255, 255, 255], s: 0.03 + G.brush * 0.75, rx: Math.cos(cam.yaw), rz: -Math.sin(cam.yaw) };
}

function renderColors() {
  const hex = rgbToHex(G.color);
  $('currentColor').style.setProperty('--c', hex);
  const mk = (box, list) => {
    box.innerHTML = '';
    list.forEach(h => {
      const b = document.createElement('button'); b.className = 'sw-btn' + (h === hex ? ' sel' : ''); b.style.background = h; b.setAttribute('aria-label', 'Color ' + h);
      b.addEventListener('click', () => { setColor(hexToRgb(h), false); sound.play('click'); if (G.tool === 'dropper') setTool('brush'); });
      box.appendChild(b);
    });
  };
  mk($('recent'), save.recent); mk($('presets'), PRESETS);
  $('snapLeft').textContent = G.snaps; $('btnSnap').disabled = G.snaps <= 0;
}
let poseThumbs = null;
function renderPoses() {
  const box = $('poses'); box.innerHTML = '';
  if (!poseThumbs) poseThumbs = poseThumbnails(renderer);
  for (const k of POSE_ORDER) {
    const b = document.createElement('button'); b.className = 'pose' + (G.player && G.player.pose === k ? ' sel' : '');
    b.innerHTML = `<img src="${poseThumbs[k]}" alt="">${POSES[k].label}`;
    b.addEventListener('click', () => cyclePose(k));
    box.appendChild(b);
  }
}
function pushUndo() { if (!G.player) return; G.undo.push(G.player.snapshot()); if (G.undo.length > 20) G.undo.shift(); }
function undo() { const s = G.undo.pop(); if (s) { G.player.restore(s); markPaint(); sound.play('click'); } }

function rayFrom(x, y) {
  raycaster.setFromCamera(new THREE.Vector2(x / window.innerWidth * 2 - 1, -(y / window.innerHeight) * 2 + 1), camera);
  return raycaster;
}
function hitPlayer(x, y) {
  if (!G.player) return null;
  const hits = rayFrom(x, y).intersectObjects(G.player.meshes, false);
  return hits[0] || null;
}
let strokeLast = null, dabSound = 0;
function strokeTo(point) {
  const p = G.player; const r = G.brush;
  const pat = curPattern();
  if (!strokeLast) { p.dab(point, r, G.color, 1, 0.55, pat); strokeLast = point.clone(); }
  else {
    const d = strokeLast.distanceTo(point); const step = r * 0.3; const n = Math.max(1, Math.ceil(d / step));
    if (d > r * 6) { strokeLast.copy(point); }
    for (let i = 1; i <= n; i++) p.dab(_v.lerpVectors(strokeLast, point, i / n), r, G.color, 1, 0.55, pat);
    strokeLast.copy(point);
  }
  p.flush(); markPaint();
  if (G.clock - dabSound > 0.09) { sound.play('dab'); dabSound = G.clock; }
  if (Math.random() < 0.3) fx.burstAt(point, G.color, 2, 0.8);
}

function dropperAt(x, y) {
  const objs = [...G.stage.pickables];
  for (const h of G.hiders) objs.push(...h.meshes);
  const hit = rayFrom(x, y).intersectObjects(objs, false)[0];
  if (!hit) return;
  const out = [0, 0, 0]; sampleHit(hit, out);
  setColor(out);
  sound.play('dropper'); quests.add('pick');
  screenPop(x, y, 'drop', '', 700);
  const el = labelLayer.lastChild; if (el) el.style.background = rgbToHex(out);
  setTool('brush');
  tip('brush', 'Now brush it on yourself. The camo meter at the top shows how well you blend in.', 6);
}

function snap() {
  if (G.snaps <= 0 || !G.player) return;
  const p = G.player; const box = p.getBounds(); const c = box.getCenter(new THREE.Vector3());
  const r = Math.max(0.35, box.getSize(new THREE.Vector3()).length() / 2);
  pushUndo();
  const cap = vision.captureCamo(p, camera.position.clone(), 22, G.hideFromCapture(), 1.4);
  const cols = p.projectColors(cap.pixels, cap.w, cap.h, cap.camera, { noise: 10, avgMix: 0.12 });
  p.applyColors(cols, 0.9); markPaint();
  G.snaps--; renderColors();
  $('flash').classList.remove('go'); void $('flash').offsetWidth; $('flash').classList.add('go');
  sound.play('snap');
}

input.on('press', (x, y) => {
  sound.init();
  if (G.paused) return null;
  if (G.painting && G.tool === 'brush') {
    const hit = hitPlayer(x, y);
    if (hit) { pushUndo(); strokeLast = null; strokeTo(hit.point); return 'paint'; }
  }
  return null;
});
input.on('stroke', (x, y) => { if (!G.painting) return; const hit = hitPlayer(x, y); if (hit) strokeTo(hit.point); else strokeLast = null; });
input.on('strokeEnd', () => { strokeLast = null; renderHiders(); });
input.on('tap', (x, y) => {
  if (G.paused) return;
  if (G.painting) {
    if (G.tool === 'dropper') dropperAt(x, y);
    else if (G.tool === 'fill') {
      const hit = hitPlayer(x, y);
      if (hit) { pushUndo(); G.player.fillGroup(hit.object.userData.part, G.color, curPattern()); G.player.flush(); markPaint(); sound.play('splat'); fx.burstAt(hit.point, G.color, 14); renderHiders(); }
    }
    return;
  }
  if ((G.mode === 'seek' || (G.mode === 'party' && G.role === 'seeker')) && G.state === 'seek') tagAt(x, y);
});
input.on('key', (k, e) => {
  sound.init();
  if (k === 'escape') { if (G.painting) exitPaint(); else if (G.state === 'hide' || G.state === 'seek' || G.state === 'intro') togglePause(); return; }
  if (G.paused) return;
  if (k === 't') taunt();
  if (G.mode === 'hide' || (G.mode === 'party' && G.role === 'hider')) {
    if (k === ' ') jump();
    if (k === 'e') G.painting ? exitPaint() : enterPaint();
    if (k === 'q') cyclePose();
    if (G.painting) {
      if (k === '1') setTool('brush'); if (k === '2') setTool('dropper'); if (k === '3') setTool('fill');
      if (k === 'f') snap();
      if (k === 'z' && (e.ctrlKey || e.metaKey)) undo();
    }
  } else if (k === ' ' || k === 'f') scan();
});

// ---------------------------------------------------------------- seek mode
function updateRobot(dt) {
  const r = G.robot; if (!r) return;
  input.allowMove = G.state === 'seek';
  const mx = input.move.x, my = input.move.y;
  const fwdX = -Math.sin(cam.yaw), fwdZ = -Math.cos(cam.yaw), rX = Math.cos(cam.yaw), rZ = -Math.sin(cam.yaw);
  _move.set(fwdX * -my + rX * mx, 0, fwdZ * -my + rZ * mx);
  if (!r.vel) r.vel = new THREE.Vector3();
  const acc = 1 - Math.exp(-dt * 10);
  if (G.frozenT > 0) _move.set(0, 0, 0);
  const rs = 4.4 * (G.speedT > 0 ? 1.8 : sprintFactor(dt, _move.lengthSq() > 0.01, r.pos));
  r.vel.x += (_move.x * rs - r.vel.x) * acc; r.vel.z += (_move.z * rs - r.vel.z) * acc;
  r.pos.x += r.vel.x * dt; r.pos.z += r.vel.z * dt;
  G.stage.resolve(r.pos, 0.48 * SEEKER_SCALE, 1.8 * SEEKER_SCALE, 0.62);
  if (_move.lengthSq() > 0.01) r.turnTo(Math.atan2(_move.x, _move.z), dt, 9);
  r.pitch = clamp(r.vel.length() * 0.04, 0, 0.18);
  r.animate(dt);
}

function tagAt(x, y) {
  if (G.clock - (G.lastTag || 0) < 0.35) return;
  G.lastTag = G.clock;
  if (G.mode === 'party') return partyTag(x, y);
  G.robot.swing(); sound.play('bonk');
  const live = G.bots.filter(b => !b.cham.caught);
  const objs = [...G.stage.pickables]; for (const b of live) objs.push(...b.cham.meshes);
  const hit = rayFrom(x, y).intersectObjects(objs, false)[0];
  if (!hit) return;
  const cham = hit.object.userData.chameleon;
  const dist = hit.point.distanceTo(G.robot.pos.clone().setY(1));
  if (G.splashNext && dist <= 11) {
    G.splashNext = false; fx.ring(hit.point, '#5ff2ff', 2.2, 0.6); fx.burstAt(hit.point, [95, 242, 255], 40, 2.5);
    const got = live.filter(b => b.root.position.distanceTo(hit.point) < 2.0);
    if (got.length) { got.forEach(b => found(b, b.root.position.clone().setY(b.root.position.y + 0.6))); screenPop(x, y, 'ripple', '', 600); return; }
  }
  if (cham && cham.bot) {
    if (dist > 11) { screenPop(x, y - 30, 'float', 'Get closer', 1000); return; }
    found(cham.bot, hit.point);
    screenPop(x, y, 'ripple', '', 600);
  } else {
    G.stats.misses++;
    sound.play('miss'); screenPop(x, y, 'ripple miss', '', 600); screenPop(x, y - 30, 'float', '-1 heart', 1000);
    if (loseHeart()) { G.outOfHearts = true; announce('Out of hearts!', '', 'seek'); setTimeout(() => endRound(false), 900); return; }
    // a hider right next to a wrong tap gets nervous and runs for it
    const near = live.filter(b => b.state === 'hidden' && b.root.position.distanceTo(hit.point) < 2.8)
      .sort((a, b) => a.root.position.distanceTo(hit.point) - b.root.position.distanceTo(hit.point));
    if (near.length && G.rand() < 0.6) boltBot(near[0]);
  }
}

function boltBot(b, spot) {
  if (!spot) {
    const avoid = G.bots.filter(o => o !== b).map(o => ({ x: o.spot.x, z: o.spot.z }));
    avoid.push({ x: G.robot ? G.robot.pos.x : 0, z: G.robot ? G.robot.pos.z : 0 }, { x: b.spot.x, z: b.spot.z });
    spot = G.stage.pickSpots(1, G.rand, avoid)[0];
  }
  if (!spot) return null;
  b.bolt(spot); sound.play('eek'); feed(`${b.name} is running away! Catch them!`);
  G.shake = Math.max(G.shake || 0, 0.25);
  return spot;
}

function found(bot, point) {
  const c = bot.cham; c.caught = true;
  if (bot.running) { bot.running = false; G.stats.runners = (G.stats.runners || 0) + 1; quests.add('runner'); feed(`Caught ${bot.name} on the run! +10 coins`); }
  bot.state = 'caught';
  G.shake = Math.max(G.shake || 0, 0.35);
  if (G.mode === 'seek') quests.add('find');
  fx.beam(G.robot.eye, point, '#5ff2ff', 0.5);
  fx.bubble(c.root); fx.confetti(point, 30);
  sound.play('found'); feed(`Found ${bot.name}!`); G.stats.found++;
  c.eyesClosed = false;
  renderHiders();
  if (G.bots.every(b => b.cham.caught)) setTimeout(() => endRound(true), 1300);
}

let scanCool = 0;
function scan() {
  if (G.mode !== 'seek' || G.state !== 'seek' || scanCool > 0 || !G.robot) return;
  scanCool = hasUp('scan') ? 8 : 14;
  const p = G.robot.pos.clone();
  fx.ring(p, '#5ff2ff', 6.5, 1.1); sound.play('scan');
  setTimeout(() => {
    for (const b of G.bots) {
      if (b.cham.caught) continue;
      const bp = b.root.position; if (bp.distanceTo(p) > 7) continue;
      const j = new THREE.Vector3(bp.x + (Math.random() - 0.5) * 1.2, bp.y + 0.6, bp.z + (Math.random() - 0.5) * 1.2);
      for (let k = 0; k < 3; k++) setTimeout(() => fx.burstAt(j, [255, 236, 140], 10, 1.4), k * 250);
    }
  }, 500);
}

// ---------------------------------------------------------------- catching (hide mode)
function onCatch(seeker, h) {
  if (h.caught) return;
  if (h.decoy) {
    fx.beam(seeker.eye, h.root.position.clone().setY(h.root.position.y + 0.5), '#ff3b5c', 0.5);
    removeDecoy(h); seeker.bored.set(h, 99);
    feed('A seeker grabbed your decoy! +10 coins'); G.stats.decoyHits = (G.stats.decoyHits || 0) + 1;
    return;
  }
  h.caught = true; h.eyesClosed = false;
  const center = h.root.position.clone().add(new THREE.Vector3(0, 0.45, 0));
  fx.beam(seeker.eye, center, '#ff3b5c', 0.7);
  fx.bubble(h.root);
  sound.play('caught');
  if (h === G.player) {
    G.shake = 0.6;
    feed('A seeker found you!');
    exitPaint(true);
    G.state = 'caught'; G.caughtT = 2.4;
    announce('Found you!', '', 'seek');
  } else {
    G.stats.botsCaught++;
    feed(`${h.name} was found`);
  }
  renderHiders();
}
function onSpot(seeker, h) {
  if (h !== G.player) return;
  sound.play('spotted'); if (navigator.vibrate) navigator.vibrate(120);
  G.shake = Math.max(G.shake || 0, 0.4);
  announce('Spotted!', isTouch ? 'Run! Hold Run and get out of its sight.' : 'Run! Hold Shift and get out of its sight.', 'seek');
}
function onEscape(seeker, h) {
  if (h !== G.player) return;
  G.stats.escapes = (G.stats.escapes || 0) + 1; quests.add('escape');
  sound.play('coin'); feed('You got away! +15 coins');
  announce('You got away!', 'Find a new spot and hold still.', 'hide');
}

// ---------------------------------------------------------------- phases
function beginSeekPhase() {
  const D = G.diff;
  exitPaint(true);
  for (const b of G.bots) { b.finishNow(G); dropLabel('bot' + b.cham.uid); }
  for (const s of G.seekers) s.activate();
  G.state = 'seek'; G.phaseT = D.seek;
  $('phaseLabel').textContent = 'Seekers are searching';
  $('btnReady').style.display = 'none'; $('btnPaint').disabled = true; $('btnPaint').style.display = 'none';
  $('btnTaunt').style.display = '';
  G.stats.camo80 = (G.camoNow || 0) >= 0.8;
  announce('Ready or not!', 'Hold still. Seekers notice anything that moves.', 'seek');
  sound.play('go'); sound.music('seek');
  G.stats.camoAtSeek = G.camoNow || 0;
  tip('freeze', 'Freeze! Moving or changing pose while a seeker looks your way gets you spotted fast.', 6);
  renderHiders();
}

// coins, XP and level-ups shown on the results card
let questDone = [];
quests.onDone((q) => { questDone.push(q); sound.play('quest'); if (G.state !== 'menu') feed(`Quest done: ${q.text}!`); renderQuestBadge(); });
function finishRewards(coins) {
  const before = levelInfo(save.xp);
  const xp = 15 + coins;
  save.xp += xp; save.coins += coins;
  const after = levelInfo(save.xp);
  let bonus = 0;
  for (let lv = before.lv + 1; lv <= after.lv; lv++) bonus += levelReward(lv);
  save.coins += bonus; persist(); renderCoins(); refreshName();
  $('resCoins').innerHTML = `<span class="coin"></span>+${coins + bonus} coins`;
  $('resRank').textContent = '';
  $('resLv').textContent = 'Level ' + after.lv;
  $('resXpGain').textContent = '+' + xp + ' XP';
  const fill = $('resXpFill');
  fill.style.transition = 'none'; fill.style.width = (after.lv > before.lv ? 0 : before.into / before.need * 100) + '%';
  setTimeout(() => { fill.style.transition = ''; fill.style.width = (after.into / after.need * 100) + '%'; }, 900);
  const notes = [];
  if (after.lv > before.lv) { notes.push(`Level up! You are level ${after.lv} now (+${bonus} coins)`); setTimeout(() => sound.play('level'), 1200); }
  for (const q of questDone) notes.push(`Quest done: ${q.text}. Claim ${q.reward} coins in Quests!`);
  questDone = [];
  $('resQuest').textContent = notes.join(' ');
  return coins + bonus;
}

function endRound(win) {
  if (G.state === 'end') return;
  G.state = 'end'; exitPaint(true); input.allowMove = false; input.releaseJoy();
  const st = STAGES[G.stageIdx]; const key = G.mode + ':' + st.id;
  let n = 0; const S = G.stats; const list = [];
  if (G.mode === 'hide') {
    const alive = !G.player.caught;
    if (alive) n = 1 + (S.camoAtSeek >= 0.7 ? 1 : 0) + (S.maxSusp < 0.5 ? 1 : 0);
    $('resTitle').textContent = alive ? 'You survived!' : 'Found you!';
    $('resSub').textContent = alive ? 'The seekers walked right past you.' : 'A seeker spotted you. Try a spot that matches better, and hold still.';
    list.push(['Camo when seekers woke up', Math.round(S.camoAtSeek * 100) + '%']);
    list.push(['Closest call', Math.round(Math.min(1, S.maxSusp) * 100) + '% noticed']);
    list.push(['Time hidden', fmt(S.seekSurvived)]);
    list.push(['Bots found by seekers', `${S.botsCaught} of ${G.bots.length}`]);
    if (S.sneaky >= 1) list.push(['Seen but not found', `${Math.floor(S.sneaky)}s (+${Math.min(30, Math.floor(S.sneaky / 2))} coins)`]);
  } else {
    const total = G.bots.length; const f = S.found; const left = Math.max(0, G.phaseT);
    if (f >= Math.ceil(total / 2)) n = 1;
    if (f === total) n = 2 + (left >= G.diff.seekTime * 0.4 ? 1 : 0);
    $('resTitle').textContent = f === total ? 'You found them all!' : G.outOfHearts ? 'Out of hearts' : 'Time is up';
    $('resSub').textContent = f === total ? 'Nothing gets past your eye.' : G.outOfHearts ? 'Every wrong shot costs a heart. The rest are marked in the room.' : 'The rest are marked in the room. Can you see how they hid?';
    list.push(['Hiders found', `${f} of ${total}`]);
    list.push(['Time left', fmt(left)]);
    list.push(['Wrong shots', String(S.misses)]);
    list.push(['Hearts left', String(Math.max(0, G.hearts || 0))]);
    if (f < total) for (const b of G.bots) if (!b.cham.caught) b.reveal = true;
  }
  const gained = Math.max(0, n - (save.stars[key] || 0));
  if (n > (save.stars[key] || 0)) { save.stars[key] = n; persist(); }
  // coins
  let coins = 10 + n * 10;
  if (G.mode === 'hide') {
    const alive = !G.player.caught;
    coins += (S.decoyHits || 0) * 10 + (alive ? 30 : 0) + Math.floor(S.seekSurvived / 4) + (S.escapes || 0) * 15 + (alive ? Math.min(10, S.taunts || 0) * 4 : 0) + Math.min(30, Math.floor((S.sneaky || 0) / 2));
    if (S.taunts) list.push(['Taunts', alive ? `${S.taunts} (+${Math.min(10, S.taunts) * 4} coins)` : String(S.taunts)]);
    if (S.escapes) list.push(['Escaped a chase', `${S.escapes} (+${S.escapes * 15} coins)`]);
  } else {
    coins += S.found * 6 + (S.found === G.bots.length ? 20 : 0) + (S.runners || 0) * 10;
    if (S.runners) list.push(['Caught on the run', `${S.runners} (+${S.runners * 10} coins)`]);
  }
  if (st.big) coins = Math.round(coins * (st.huge ? 1.5 : 1.3));
  coins = Math.min(250, coins);
  const won = G.mode === 'hide' ? !G.player.caught : S.found === G.bots.length;
  // quests
  if (G.mode === 'hide' && won) quests.add('survive');
  if (G.mode === 'hide' && S.camo80) quests.add('camo');
  if (st.big) quests.add('big');
  if (gained) quests.add('stars', gained);
  quests.add('coins', coins);
  finishRewards(coins);
  submitRound(G.mode, won, coins, S.found).then(rank => { if (rank && G.state === 'end') $('resRank').textContent = `${online.me ? online.me.name : 'You'}, you're #${rank} on the coins leaderboard!`; });
  $('resStars').innerHTML = stars(n);
  $('resStats').innerHTML = list.map(([a, b]) => `<li><span>${a}</span><b>${b}</b></li>`).join('');
  $('btnNext').style.display = G.stageIdx < STAGES.length - 1 ? '' : 'none';
  sound.play(n > 0 ? 'win' : 'lose');
  if (n > 0) fx.confetti((G.player ? G.player.root.position : G.robot.pos).clone().add(new THREE.Vector3(0, 1, 0)), 70);
  setTimeout(() => { show('results'); setActions(false); }, G.mode === 'seek' && n < 2 ? 1800 : 700);
}

function togglePause(force) {
  const on = force !== undefined ? force : !G.paused;
  if (!['hide', 'seek', 'intro', 'count', 'caught'].includes(G.state)) return;
  if (G.mode === 'party') { show('pause', on); input.cancelAll(); return; }   // a shared round never stops
  G.paused = on; show('pause', on); input.cancelAll();
  if (on) sound.play('click');
}

// ---------------------------------------------------------------- play with friends
// One player is the seeker robot, everyone else hides. Each computer runs its
// own player and shows the others from the messages they send. The first
// player in the room (by join time) is the host: it starts rounds, keeps the
// clock and decides when a round ends.
const P = { room: null, code: '', peers: new Map(), round: null, lobbyMap: 0, next: 0, hiT: 0, sendT: 0, lastSent: '', timeT: 0, paintDirty: false, paintT: 0, joinedAt: 0, watching: false };
const PCOLORS = ['#ff4f8b', '#3e86f5', '#45c48b', '#ffb020', '#9a6cf0', '#23b5a5', '#e94f4f', '#ff7fb0'];
const myPid = Math.random().toString(36).slice(2, 10);
const safeName = (n) => { const t = cleanName(n).slice(0, 16); return t && (isDefaultName(t) || !nameError(t)) ? t : 'Player'; };
const myName = () => (online.me ? online.me.name : 'Player');
function partySend(ev, d) { if (P.room) P.room.send(ev, d); }
function netSeekers() { const out = []; if (P.round) for (const e of P.round.ents.values()) if (e.seeker) out.push(e.seeker); return out; }
function addNetSeeker(id, x, z, r) {
  const pr = P.peers.get(id) || {};
  const sk = new Seeker({ name: pr.n || 'Seeker' }); sk.netId = id;
  sk.pos.set(x, 0, z); sk.yaw = r || 0; sk.setEye(P.round && P.round.phase === 'seek' ? 'calm' : 'off'); sk.setSkin(pr.r || 'navy'); sk.hammer.visible = true;
  scene.add(sk.root); G.netSeekers.push(sk); vision.hideList.push(sk.root);
  if (!G.netSeeker) G.netSeeker = sk;
  P.round.ents.set(id, { seeker: sk, x, y: 0, z, r: r || 0, m: 0 });
  return sk;
}
function myProfile() { return { id: myPid, n: myName(), h: save.hat || '', r: save.robot, t0: P.joinedAt, lv: levelInfo(save.xp).lv, ir: P.round ? 1 : 0 }; }
function roster() {
  const now = performance.now(); const list = [{ ...myProfile(), me: true }];
  for (const p of P.peers.values()) if (now - p.last < 15000) list.push(p);
  list.sort((a, b) => a.t0 - b.t0 || (a.id < b.id ? -1 : 1));
  return list.slice(0, 8);
}
const isHost = () => roster()[0].id === myPid;
const peerName = (id) => (id === myPid ? myName() : (P.peers.get(id) || {}).n || 'Someone');
function lobbyMsg(t) { $('lobbyMsg').textContent = t; }

function openPartyModal(msg = '') {
  sound.init(); show('partyM');
  $('partyMsg').textContent = msg; $('partyMsg').style.color = msg ? '#d6304f' : '';
  ensureJoined();
}
async function joinRoom(code) {
  leaveRoom(true);
  P.code = code; P.joinedAt = Date.now(); P.peers.clear(); P.round = null; P.next = 0; P.lobbyMap = G.stageIdx; P.watching = false;
  $('partyMsg').style.color = ''; $('partyMsg').textContent = 'Connecting';
  $('btnCreate').disabled = $('btnJoin').disabled = true;
  const room = new Room(code); P.room = room;
  room.on('hi', onHi).on('bye', d => d && removePeer(d.id, true)).on('lobby', onLobby).on('start', onStart)
    .on('s', onState).on('paint', onPaint).on('ready', onReady).on('phase', onPhase).on('time', onTime)
    .on('tag', onTag).on('miss', onMiss).on('bolt', onBolt).on('taunt', onTaunt).on('end', onEnd)
    .on('decoy', onDecoy).on('decoyhit', onDecoyHit).on('smoke', d => { if (P.round && d) smokeFx(new THREE.Vector3(+d.x || 0, +d.y || 0, +d.z || 0)); })
    .on('freeze', onFreeze).on('ghost', onGhost).on('addtime', onAddTime).on('out', d => { if (P.round && d) P.round.out.add(d.id); })
    .on('_status', st => { if (st === 'lost') { lobbyMsg('Connection lost. Trying again'); feed('Connection lost. Trying again'); } });
  const ok = await room.connect();
  $('btnCreate').disabled = $('btnJoin').disabled = false;
  if (P.room !== room) return;
  if (!ok) { room.close(); P.room = null; $('partyMsg').textContent = "Can't reach online rooms right now. Check your internet and try again."; $('partyMsg').style.color = '#d6304f'; return; }
  show('partyM', false); show('lobby');
  try { const u = new URL(location.href); u.searchParams.set('room', code); history.replaceState(null, '', u); } catch { /* ignore */ }
  sound.music('lobby'); sound.play('join');
  P.hiT = performance.now(); sendHi(); renderLobby();
}
function leaveRoom(silent) {
  if (!P.room) return;
  P.room.send('bye', { id: myPid }); const r = P.room; setTimeout(() => r.close(), 150);
  P.room = null; P.peers.clear(); P.round = null; P.watching = false;
  show('lobby', false);
  try { const u = new URL(location.href); u.searchParams.delete('room'); history.replaceState(null, '', u); } catch { /* ignore */ }
  if (!silent) sound.play('leave');
}
function sendHi() { partySend('hi', myProfile()); }
function sendLobby() { partySend('lobby', { from: myPid, map: P.lobbyMap, next: P.next, infect: !!P.infect }); }

function onHi(d) {
  if (!d || d.id === myPid || typeof d.id !== 'string') return;
  const isNew = !P.peers.has(d.id);
  P.peers.set(d.id, { id: d.id, n: safeName(d.n), h: HATS[d.h] ? d.h : '', r: SKINS[d.r] ? d.r : 'navy', t0: +d.t0 || 0, lv: d.lv | 0, ir: !!d.ir, last: performance.now() });
  if (isNew) { sound.play('join'); if (!P.round) lobbyMsg(`${safeName(d.n)} joined!`); sendHi(); if (isHost() && !P.round) sendLobby(); }
  renderLobby();
}
function removePeer(id, said) {
  const p = P.peers.get(id); if (!p) return;
  P.peers.delete(id); sound.play('leave');
  if (P.round) {
    const e = P.round.ents.get(id);
    if (e && e.fig) { scene.remove(e.fig.root); e.fig.caught = true; e.fig.left = true; G.hiders = G.hiders.filter(h => h !== e.fig); dropLabel('mate' + id); renderHiders(); }
    P.round.ents.delete(id);
    feed(`${p.n} left the room`);
  } else lobbyMsg(`${p.n} left`);
  renderLobby();
}
function pruneP() { const now = performance.now(); for (const p of [...P.peers.values()]) if (now - p.last > 15000) removePeer(p.id); }
function onLobby(d) {
  if (!d) return;
  const r = roster(); if (r[0].id !== d.from) return;
  P.lobbyMap = clamp(d.map | 0, 0, STAGES.length - 1); P.next = d.next | 0; P.infect = !!d.infect;
  renderLobby();
}

function renderLobby() {
  if (!P.room) return;
  const r = roster();
  if (!r.some(p => p.me)) { leaveRoom(true); show('lobby', false); openPartyModal('That room is full. Up to 8 players can play together.'); return; }
  $('lobbyCode').textContent = P.code;
  const host = r[0]; const iAmHost = host.me; const sk = r[P.next % r.length];
  $('plist').innerHTML = r.map((p, i) => `<li class="${p.me ? 'me' : ''}"><span class="av" style="background:${PCOLORS[i % 8]}">${esc(p.n.charAt(0).toUpperCase())}</span><span class="nm">${esc(p.n)}${p.me ? ' (you)' : ''}</span>${p === host ? '<em>Host</em>' : ''}${p.id === sk.id ? '<em class="sk">Seeker</em>' : ''}</li>`).join('')
    + (r.length < 2 ? '<li class="empty">Waiting for friends</li>' : '');
  $('lobbyMap').textContent = STAGES[P.lobbyMap].name;
  $('mapPrev').disabled = !iAmHost || P.lobbyMap <= 0; $('mapNext').disabled = !iAmHost || P.lobbyMap >= STAGES.length - 1;
  $('infectT').classList.toggle('on', !!P.infect); $('infectT').disabled = !iAmHost;
  const busy = r.some(p => p.ir);
  $('btnStartRound').style.display = iAmHost ? '' : 'none';
  $('btnStartRound').disabled = r.length < 2 || busy;
  if (P.watching || busy) lobbyMsg('A round is being played. You can join the next one.');
  else if (r.length < 2) lobbyMsg('Send the code to a friend. You need at least 2 players.');
  else if (!iAmHost) lobbyMsg(`Waiting for ${host.n} to start the round`);
  else if (!$('lobbyMsg').textContent || /^(Waiting|Send the code|A round)/.test($('lobbyMsg').textContent)) lobbyMsg('Everyone here? Start the round!');
}

function hostStartRound() {
  const r = roster(); if (!isHost() || r.length < 2 || P.round) return;
  const sk = r[P.next % r.length]; const def = STAGES[P.lobbyMap];
  const hiders = r.filter(p => p.id !== sk.id).map(p => p.id);
  const msg = { from: myPid, seed: (Math.random() * 1e9) | 0, map: P.lobbyMap, seeker: sk.id, hiders, bots: Math.max(0, Math.min(3, 4 - hiders.length)), hide: def.diff.hide, seek: def.diff.seekTime };
  P.next++;
  msg.infect = !!P.infect;
  partySend('start', msg); onStart(msg);
}
function onStart(d) {
  if (!d || !P.room || (P.round && P.round.seed === d.seed)) return;
  P.next = Math.max(P.next, ((roster().findIndex(p => p.id === d.seeker) + 1) || P.next));
  if (d.seeker !== myPid && !(d.hiders || []).includes(myPid)) { P.watching = true; renderLobby(); return; }
  beginPartyRound(d);
}

function beginPartyRound(d) {
  for (const id of ['lobby', 'partyM', 'menu', 'results', 'pause', 'nameM', 'boardM', 'shopM', 'questM']) show(id, false);
  sound.init();
  P.watching = false;
  P.round = { ...d, phase: 'hide', caught: new Set(), ready: new Set(), ents: new Map(), pings: [], over: false, foundHumans: 0, foundBots: 0, seekers: new Set([d.seeker]), out: new Set(), myFinds: 0 };
  loadStage(clamp(d.map | 0, 0, STAGES.length - 1)); clearEntities();
  const st = G.stage; const def = st.def; const spawn = def.spawn, dock = def.dock;
  G.mode = 'party'; G.role = d.seeker === myPid ? 'seeker' : 'hider'; G.paused = false;
  G.diff = { ...def.diff, hide: d.hide }; G.rand = rng(d.seed & 0xffffff);
  G.stats = { maxSusp: 0, camoAtSeek: 0, seekSurvived: 0, misses: 0, found: 0, botsCaught: 0, taunts: 0, escapes: 0 };
  G.undo = []; G.snaps = hasUp('snap') ? 3 : 2; G.painting = false; G.tool = 'brush';
  G.stam = 1; G.tired = false; tauntCool = 0; G.shake = 0; P.paintDirty = false; P.lastSent = ''; G.netSeekers = []; G.decoys = [];
  let uid = 1;
  // computer hiders fill the room: the same on every computer
  const hatKeys = Object.keys(HATS); const names = shuffle(BOT_NAMES.slice());
  const spots = st.pickSpots(d.bots, G.rand, [{ x: spawn.x, z: spawn.z }, { x: dock.x, z: dock.z }]);
  spots.forEach((spot, i) => {
    const q = def.diff.seekQ[0] + (def.diff.seekQ[1] - def.diff.seekQ[0]) * G.rand();
    const b = new BotHider({ name: names[i], seed: i + 1, quality: q, stage: st, spot });
    b.idx = i; b.cham.uid = uid++; b.state = 'pending';
    if (G.rand() < 0.45) b.cham.setHat(hatKeys[Math.floor(G.rand() * hatKeys.length)]);
    scene.add(b.root); G.bots.push(b); G.hiders.push(b.cham); b.settle();
  });
  G.bakeIdx = 0;
  d.hiders.forEach((id, i) => {
    const nn = st.nearestNode(spawn.x + (i - (d.hiders.length - 1) / 2) * 1.3, spawn.z) || spawn;
    if (id === myPid) {
      const p = new Figure({ name: 'You', isPlayer: true });
      p.uid = uid++; p.root.position.set(nn.x, 0, nn.z); p.root.rotation.y = Math.PI;
      p.vel = new THREE.Vector3(); p.onGround = true; p.lastMove = 0;
      p.setHat(save.hat); p.quietFeet = hasUp('quiet');
      scene.add(p.root); G.player = p; G.hiders.push(p);
    } else {
      const pr = P.peers.get(id) || {};
      const f = new Figure({ name: pr.n || 'Friend' }); f.uid = uid++; f.netId = id; f.setHat(pr.h || null);
      f.root.position.set(nn.x, 0, nn.z); f.root.rotation.y = Math.PI;
      scene.add(f.root); G.hiders.push(f);
      P.round.ents.set(id, { fig: f, x: nn.x, y: 0, z: nn.z, r: Math.PI, m: 0 });
    }
  });
  const sn = st.nearestNode(dock.x, dock.z) || dock;
  if (G.role === 'seeker') {
    const r = new Seeker({ controlled: true, name: 'You' });
    r.pos.set(sn.x, 0, sn.z); r.yaw = Math.PI; r.setEye('calm'); r.setSkin(save.robot);
    scene.add(r.root); G.robot = r;
  } else addNetSeeker(d.seeker, sn.x, sn.z, Math.PI);
  G.hearts = G.role === 'seeker' ? 5 : null; G.maxHearts = 5;
  // HUD
  show('hud'); setActions(true);
  const hider = G.role === 'hider';
  for (const [id, on] of [['btnReady', hider], ['btnPaint', hider], ['btnPose', hider], ['btnJump', hider], ['btnScan', false], ['btnTaunt', false], ['btnSprint', true], ['meter', hider]]) $(id).style.display = on ? '' : 'none';
  $('btnReady').disabled = false; $('btnReady').textContent = "I'm hidden"; $('btnPaint').disabled = false;
  $('crosshair').style.display = 'none';
  $('phaseLabel').parentElement.classList.remove('hurry');
  $('phaseLabel').textContent = hider ? 'Hide and paint' : 'Hiders are hiding';
  G.phaseT = d.hide; $('phaseTime').textContent = fmt(d.hide);
  sound.music('hide');
  resetPowers();
  if (hider) {
    G.state = 'intro'; G.introT = 0; G.diff.hide = d.hide;
    announce('Hide!', `${peerName(d.seeker)} is the seeker. Paint yourself to blend in!`, 'hide');
    sound.play('whoosh');
  } else {
    G.state = 'hide';
    cam.yaw = 0; cam.pitch = 0.36; cam.want = cam.dist = 4.4;
    show('blind'); $('blindMsg').textContent = 'The hiders are painting themselves. No peeking!';
  }
  renderHiders();
}

// ---- every frame
function partyTick(dt) {
  if (!P.room) return;
  // say hello every few seconds of real time, so slow computers stay in the room
  const nowMs = performance.now();
  if (nowMs - P.hiT > 2500) { P.hiT = nowMs; sendHi(); pruneP(); if (isHost() && !P.round) sendLobby(); if (!P.round && $('lobby').classList.contains('show')) renderLobby(); }
  if (!P.round || P.round.over) return;
  // my position, a few times a second while it changes
  P.sendT -= dt;
  if (P.sendT <= 0) {
    let d = null;
    if (G.role === 'hider' && G.player) { const p = G.player, q = p.root.position; d = { id: myPid, x: +q.x.toFixed(2), y: +q.y.toFixed(2), z: +q.z.toFixed(2), r: +p.root.rotation.y.toFixed(2), p: POSE_ORDER.indexOf(p.pose), m: p.movingRecently ? 1 : 0 }; }
    else if (G.robot) { const r = G.robot; d = { id: myPid, x: +r.pos.x.toFixed(2), y: 0, z: +r.pos.z.toFixed(2), r: +r.yaw.toFixed(2), m: r.vel && r.vel.lengthSq() > 0.05 ? 1 : 0 }; }
    if (d) {
      const k = JSON.stringify(d);
      if (k !== P.lastSent || P.sendT < -0.9) { partySend('s', d); P.lastSent = k; P.sendT = 0.16; }
      else P.sendT = 0;
    }
  }
  // paint: a small preview while painting, the full picture when done
  if (G.role === 'hider' && G.player && P.paintDirty) { P.paintT -= dt; if (P.paintT <= 0 && G.painting) sendPaint(false); }
  // the host keeps the clock
  if (isHost()) {
    P.timeT -= dt;
    if (P.timeT <= 0) { P.timeT = 1; partySend('time', { n: P.round.seed, ph: P.round.phase, t: +G.phaseT.toFixed(1) }); }
    hostCheck();
  }
}
function markPaint() { if (G.mode === 'party') { P.paintDirty = true; if (P.paintT <= 0) P.paintT = 1.2; } }
function sendPaint(full) {
  if (!G.player || !P.round) return;
  P.paintDirty = false; P.paintT = 2.5;
  partySend('paint', { id: myPid, h: save.hat || '', img: G.player.paintImage(full ? 0.82 : 0.6, full ? 1 : 0.5) });
}

function updateRemote(dt) {
  if (!P.round) return;
  const k = 1 - Math.exp(-dt * 12);
  for (const [id, e] of P.round.ents) {
    if (e.fig) {
      const f = e.fig; const q = f.root.position;
      const before = q.clone();
      q.x += (e.x - q.x) * k; q.y += (e.y - q.y) * k; q.z += (e.z - q.z) * k;
      let dy = e.r - f.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); f.root.rotation.y += dy * k;
      const moved = before.distanceTo(q) / Math.max(dt, 1e-3);
      f.movingRecently = !!e.m; if (e.m) f.lastMove = G.clock;
      f.update(dt, { moving: moved > 0.3, speed: moved, frozen: G.state === 'seek' && !e.m });
    } else if (e.seeker) {
      const s = e.seeker; s.pos.x += (e.x - s.pos.x) * k; s.pos.z += (e.z - s.pos.z) * k;
      let dy = e.r - s.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); s.yaw += dy * k;
      s.animate(dt);
    }
  }
}

function updatePartyHide(dt) {
  G.phaseT -= dt;
  if (G.bakeIdx < G.bots.length) G.bots[G.bakeIdx++].hideNow(G);
  updateRemote(dt);
  for (const b of G.bots) b.cham.update(dt, { frozen: true });
  if (G.role === 'hider') {
    updatePlayer(dt); updateCamera(dt, playerFocus()); updateCamoMeter(dt);
  } else {
    G.robot.animate(dt); updateCamera(dt, playerFocus());
    $('blindT').textContent = fmt(G.phaseT);
    const br = P.round.hiders.filter(id => id === myPid || P.peers.has(id)).map(id => `<span class="${P.round.ready.has(id) ? 'on' : ''}">${esc(peerName(id))}</span>`).join('');
    if ($('blindReady').dataset.h !== br) { $('blindReady').innerHTML = br; $('blindReady').dataset.h = br; }
  }
  phaseClock(15, 0.5);
}
function phaseClock(hurry, maxI) {
  const t = Math.ceil(G.phaseT);
  $('phaseTime').textContent = fmt(G.phaseT);
  $('phaseLabel').parentElement.classList.toggle('hurry', G.phaseT < 10);
  if (G.phaseT < 10 && G.phaseT > 0 && t !== lastTick) { lastTick = t; sound.play('tick'); }
  sound.setIntensity(G.phaseT < hurry ? maxI * (1 - G.phaseT / hurry) : 0);
}

function updatePartySeek(dt) {
  G.phaseT -= dt;
  updateRemote(dt); updateBots(dt);
  if (G.role === 'hider') {
    const p = G.player;
    const sks = netSeekers();
    if (!p.caught) { updatePlayer(dt); G.stats.seekSurvived += dt; updateCamera(dt, playerFocus()); sneakyTick(dt, sks.filter(k => !(k.frozenT > 0))); }
    else { p.update(dt, {}); const s0 = sks[0]; updateCamera(dt, s0 ? s0.pos.clone().add(new THREE.Vector3(0, 1.6, 0)) : playerFocus()); }
    // how close is the nearest seeker?
    let s = null, bd = 1e9; for (const k of sks) { const dd = k.pos.distanceTo(p.root.position); if (dd < bd) { bd = dd; s = k; } }
    if (s && !p.caught) {
      const q = p.root.position; const dx = q.x - s.pos.x, dz = q.z - s.pos.z; const d = Math.hypot(dx, dz);
      const facing = (Math.sin(s.yaw) * dx + Math.cos(s.yaw) * dz) / Math.max(d, 0.01);
      const m = clamp((13 - d) / 10, 0, 1) * (facing > 0.4 ? 1 : 0.55);
      setMeter(m > 0.6 ? 'The seeker is close! Freeze!' : m > 0.25 ? 'The seeker is nearby' : 'The seeker is far away', m, m > 0.6 ? 'danger' : m > 0.25 ? 'warn' : '');
      $('meterVal').textContent = '';
    } else if (p.caught) { setMeter('Found! Watch the seeker', 1, 'danger'); $('meterVal').textContent = ''; }
  } else { updateRobot(dt); updateCamera(dt, playerFocus()); }
  P.round.pings = P.round.pings.filter(pg => pg.until > G.clock);
  phaseClock(20, 1);
}

// ---- host decisions
function hostCheck() {
  const R = P.round; if (!R || R.over) return;
  const present = (id) => id === myPid || P.peers.has(id);
  const seekersHere = [...R.seekers].filter(present);
  if (!seekersHere.length) return hostEnd('hiders', 'The seeker left the room.');
  if (R.phase === 'seek' && seekersHere.every(id => R.out.has(id))) return hostEnd('hiders', 'The seekers ran out of hearts.');
  const live = G.hiders.filter(h => !h.caught && !h.left && !h.decoy);
  if (!live.length) return hostEnd(R.phase === 'seek' ? 'seeker' : 'hiders', R.phase === 'seek' ? '' : 'Everyone left.');
  if (R.phase === 'hide') {
    const humans = R.hiders.filter(present);
    if (G.phaseT <= 0 || (humans.length && humans.every(id => R.ready.has(id)))) hostBeginSeek();
  } else if (R.phase === 'seek' && G.phaseT <= 0) hostEnd('hiders', '');
}
function hostBeginSeek() { const t = P.round.seek; partySend('phase', { n: P.round.seed, ph: 'seek', t }); partyBeginSeek(t); }
function hostEnd(win, reason) { const R = P.round; if (!R || R.over) return; partySend('end', { n: R.seed, win, reason }); partyEnd({ win, reason }); }

// ---- messages
function forRound(d) { return P.round && d && d.n === P.round.seed && !P.round.over; }
function seen(id) { const p = P.peers.get(id); if (p) p.last = performance.now(); }
function onState(d) {
  if (d) seen(d.id);
  if (!P.round || !d) return; const e = P.round.ents.get(d.id); if (!e) return;
  e.x = +d.x || 0; e.y = +d.y || 0; e.z = +d.z || 0; e.r = +d.r || 0; e.m = d.m ? 1 : 0;
  if (e.fig && POSE_ORDER[d.p] && e.fig.pose !== POSE_ORDER[d.p]) e.fig.setPose(POSE_ORDER[d.p]);
}
function onPaint(d) {
  if (!P.round || !d || typeof d.img !== 'string' || !d.img.startsWith('data:image/') || d.img.length > 400000) return;
  const e = P.round.ents.get(d.id); if (!e || !e.fig) return;
  const hat = HATS[d.h] ? d.h : null;
  if ((e.fig.hat || null) !== hat) e.fig.setHat(hat);
  e.fig.applyImage(d.img).then(() => renderHiders());
}
function onReady(d) {
  if (!P.round || !d) return; P.round.ready.add(d.id);
  if (G.role === 'hider' && d.id !== myPid) feed(`${peerName(d.id)} is hidden`);
  updateReadyBtn();
}
function updateReadyBtn() {
  if (G.mode !== 'party' || G.role !== 'hider' || !P.round) return;
  if (!P.round.ready.has(myPid)) return;
  const hum = P.round.hiders.filter(id => id === myPid || P.peers.has(id));
  $('btnReady').textContent = `Waiting for others ${hum.filter(id => P.round.ready.has(id)).length}/${hum.length}`;
  $('btnReady').disabled = true;
}
function onPhase(d) { if (forRound(d) && d.ph === 'seek') partyBeginSeek(+d.t || P.round.seek); }
function onTime(d) {
  if (!forRound(d) || d.ph !== P.round.phase) return;
  if (Math.abs(G.phaseT - d.t) > 0.6) G.phaseT = +d.t;
}
function onTag(d) { if (P.round && d && !P.round.over) { const e = P.round.ents.get(d.by); if (e && e.seeker) e.seeker.swing(); applyTag(d.who, d.by); } }
function onMiss(d) { if (!P.round || !d) return; const e = P.round.ents.get(d.by); if (e && e.seeker) { e.seeker.swing(); sound.play('bonk'); } }
function onBolt(d) {
  if (!P.round || !d || !d.spot) return; const b = G.bots[d.b | 0]; if (!b || b.cham.caught) return;
  const s = d.spot; b.bolt({ x: +s.x, y: +s.y || 0, z: +s.z, kind: s.kind, against: Array.isArray(s.against) ? s.against : null });
  sound.play('eek'); feed(`${b.name} is running away!`);
}
function onTaunt(d) {
  if (!P.round || !d) return;
  const pos = new THREE.Vector3(+d.x || 0, +d.y || 0, +d.z || 0);
  const me = G.robot ? G.robot.pos : G.player ? G.player.root.position : pos;
  if (pos.distanceTo(me) < 30) sound.play('taunt' + ((d.k | 0) % 4));
  tauntFx(pos);
  if (G.role === 'seeker') { P.round.pings.push({ pos, until: G.clock + 2.2 }); feed('A hider taunted you! Listen...'); }
}
function onEnd(d) { if (forRound(d)) partyEnd(d); }
function onDecoy(d) {
  if (!P.round || !d || typeof d.img !== 'string' || !d.img.startsWith('data:image/') || d.img.length > 400000) return;
  const dec = spawnDecoy(new THREE.Vector3(+d.x || 0, +d.y || 0, +d.z || 0), +d.r || 0, POSE_ORDER[d.p] || 'stand', HATS[d.h] ? d.h : null, null, d.img);
  dec.owner = d.id;
}
function onDecoyHit(d) {
  if (!P.round || !d) return;
  const dec = G.decoys.find(x => x.owner === d.id || (d.id === myPid && !x.owner)); if (dec) removeDecoy(dec);
  if (d.id === myPid) { G.stats.decoyHits = (G.stats.decoyHits || 0) + 1; feed('The seeker hit your decoy! +10 coins'); }
}
function onFreeze(d) {
  if (!P.round || !d || G.role !== 'seeker' || !G.robot) return;
  if (Math.hypot(G.robot.pos.x - (+d.x || 0), G.robot.pos.z - (+d.z || 0)) > 14) return;
  G.frozenT = 4; G.robot.setEye('frozen'); setTimeout(() => G.robot && G.robot.setEye('calm'), 4000);
  announce('Frozen!', 'A hider used a Freeze ray.', 'seek'); sound.play('miss');
}
function onGhost(d) { if (!P.round || !d) return; const e = P.round.ents.get(d.id); if (e && e.fig) setGhost(e.fig, Math.min(10, +d.t || 3)); }
function onAddTime(d) { if (forRound(d) && P.round.phase === 'seek') G.phaseT += Math.min(30, +d.t || 0); }

function partyBeginSeek(t) {
  const R = P.round; if (!R || R.phase !== 'hide') return;
  R.phase = 'seek';
  for (const b of G.bots) if (b.state !== 'hidden' && b.state !== 'caught') b.hideNow(G);
  G.state = 'seek'; G.phaseT = t;
  show('blind', false);
  for (const ns of netSeekers()) ns.setEye('calm');
  renderHearts();
  if (G.role === 'hider') {
    exitPaint(true); sendPaint(true); setTimeout(() => { if (P.round === R) sendPaint(true); }, 1500);
    $('btnReady').style.display = 'none'; $('btnPaint').style.display = 'none'; $('btnTaunt').style.display = '';
    G.stats.camoAtSeek = G.camoNow || 0; G.stats.camo80 = G.stats.camoAtSeek >= 0.8;
    $('phaseLabel').textContent = 'The seeker is coming';
    announce('Ready or not!', 'Hold still. The seeker notices anything that moves.', 'seek');
    tip('ptaunt', 'Taunt to earn extra coins, but the seeker hears where it came from!', 6);
  } else {
    $('crosshair').style.display = '';
    $('phaseLabel').textContent = 'Find the hiders';
    announce('Go find them!', isTouch ? 'Tap anything that looks a little off.' : 'Click anything that looks a little off.', 'sun');
    tip('seek', 'They are painted to match the room from one side. Walk around them: from other angles they look wrong.', 7);
  }
  sound.play('go'); sound.music('seek');
  renderHiders();
}

// the seeker taps
function partyTag(x, y) {
  if (G.role !== 'seeker' || !P.round || P.round.phase !== 'seek' || G.seekerOut || G.frozenT > 0) return;
  G.robot.swing(); sound.play('bonk');
  const live = G.hiders.filter(h => !h.caught && !h.left);
  const objs = [...G.stage.pickables]; for (const h of live) objs.push(...h.meshes);
  const hit = rayFrom(x, y).intersectObjects(objs, false)[0];
  if (!hit) return;
  const f = hit.object.userData.chameleon;
  const whoOf = (h) => h.netId || (h.bot ? 'b' + h.bot.idx : null);
  if (G.splashNext && hit.point.distanceTo(G.robot.pos.clone().setY(1)) <= 11) {
    G.splashNext = false; fx.ring(hit.point, '#5ff2ff', 2.2, 0.6); fx.burstAt(hit.point, [95, 242, 255], 40, 2.5);
    const got = live.filter(h => !h.decoy && h.root.position.distanceTo(hit.point) < 2.0);
    if (got.length) { for (const h of got) { const who = whoOf(h); if (who) { partySend('tag', { by: myPid, who }); applyTag(who, myPid); } } screenPop(x, y, 'ripple', '', 600); return; }
  }
  if (f && f.decoy && !f.gone) {
    partySend('decoyhit', { id: f.owner }); removeDecoy(f);
    screenPop(x, y - 30, 'float', "It's a decoy!", 1100);
  } else if (f && !f.caught) {
    if (hit.point.distanceTo(G.robot.pos.clone().setY(1)) > 11) { screenPop(x, y - 30, 'float', 'Get closer', 1000); return; }
    const who = f.netId || (f.bot ? 'b' + f.bot.idx : null); if (!who) return;
    partySend('tag', { by: myPid, who });
    applyTag(who, myPid);
    screenPop(x, y, 'ripple', '', 600);
  } else {
    G.stats.misses++; partySend('miss', { by: myPid });
    sound.play('miss'); screenPop(x, y, 'ripple miss', '', 600); screenPop(x, y - 30, 'float', '-1 heart', 1000);
    if (loseHeart()) {
      G.seekerOut = true; P.round.out.add(myPid); partySend('out', { id: myPid });
      announce('Out of hearts!', 'You can watch the others now.', 'seek'); $('crosshair').style.display = 'none'; renderPowers();
      return;
    }
    const near = G.bots.filter(b => !b.cham.caught && b.state === 'hidden' && b.root.position.distanceTo(hit.point) < 2.8);
    if (near.length && Math.random() < 0.6) {
      const b = near[0]; const spot = boltBot(b);
      if (spot) partySend('bolt', { b: b.idx, spot: { x: spot.x, y: spot.y, z: spot.z, kind: spot.kind, against: spot.against || null } });
    }
  }
}
function applyTag(who, by) {
  const R = P.round; if (!R || R.caught.has(who)) return;
  let f = null, bot = null;
  if (typeof who === 'string' && who[0] === 'b' && G.bots[+who.slice(1)]) { bot = G.bots[+who.slice(1)]; f = bot.cham; }
  else if (who === myPid) f = G.player;
  else { const e = R.ents.get(who); f = e && e.fig; }
  if (!f || f.caught) return;
  if (f.decoy) return;
  R.caught.add(who); f.caught = true; f.eyesClosed = false;
  if (bot) { if (bot.running) { bot.running = false; if (G.role === 'seeker') { G.stats.runners = (G.stats.runners || 0) + 1; quests.add('runner'); } } bot.state = 'caught'; R.foundBots++; }
  else R.foundHumans++;
  const center = f.root.position.clone().add(new THREE.Vector3(0, 0.5, 0));
  const tagger = by === myPid ? G.robot : (P.round.ents.get(by) || {}).seeker;
  const eye = tagger ? tagger.eye : center;
  if (by === myPid) R.myFinds = (R.myFinds || 0) + 1;
  fx.beam(eye, center, '#5ff2ff', 0.5); fx.bubble(f.root); fx.confetti(center, 30);
  sound.play('found'); G.shake = Math.max(G.shake || 0, 0.35);
  if (by === myPid) { G.stats.found++; quests.add('find'); }
  if (f === G.player) {
    exitPaint(true); G.shake = 0.6; sound.play('caught');
    if (R.infect) setTimeout(() => becomeSeeker(), 1200);
    else {
      announce('Found you!', 'Now watch the seeker look for the others.', 'seek');
      $('btnTaunt').style.display = 'none'; $('btnSprint').style.display = 'none'; $('btnJump').style.display = 'none'; $('btnPose').style.display = 'none';
    }
  } else {
    feed(`${bot ? bot.name : peerName(who)} was found!`);
    if (R.infect && !bot) setTimeout(() => { if (P.round !== R || R.over) return; const e = R.ents.get(who); if (!e || !e.fig) return;
      const q = e.fig.root.position; scene.remove(e.fig.root); G.hiders = G.hiders.filter(h => h !== e.fig); dropLabel('mate' + who);
      R.ents.delete(who); R.seekers.add(who); addNetSeeker(who, q.x, q.z, e.fig.root.rotation.y).setEye('calm'); renderHiders(); }, 1200);
  }
  renderHiders();
}

// Infection: a found hider turns into a seeker robot and helps hunt
function becomeSeeker() {
  const R = P.round; if (!R || R.over || G.role === 'seeker' || !G.player) return;
  const q = G.player.root.position.clone();
  scene.remove(G.player.root); G.hiders = G.hiders.filter(h => h !== G.player);
  G.player.dispose(); G.player = null;
  const r = new Seeker({ controlled: true, name: 'You' });
  r.pos.set(q.x, 0, q.z); r.yaw = cam.yaw + Math.PI; r.setEye('calm'); r.setSkin(save.robot);
  scene.add(r.root); G.robot = r; G.role = 'seeker'; R.seekers.add(myPid);
  G.hearts = 3; G.maxHearts = 3; G.seekerOut = false; G.used = new Set(); G.splashNext = false;
  for (const id of ['btnTaunt', 'btnJump', 'btnPose', 'btnPaint', 'btnReady', 'meter']) $(id).style.display = 'none';
  $('btnSprint').style.display = ''; $('crosshair').style.display = '';
  $('phaseLabel').textContent = 'Find the hiders';
  announce('You are a seeker now!', isTouch ? 'Help find the others. Tap anything that looks off.' : 'Help find the others. Click anything that looks off.', 'sun');
  P.lastSent = ''; renderHearts(); renderPowers(); renderHiders();
}

function partyEnd(d) {
  const R = P.round; if (!R || R.over) return;
  R.over = true; G.state = 'end'; exitPaint(true); input.allowMove = false; input.releaseJoy();
  show('blind', false); $('crosshair').style.display = 'none';
  const st = STAGES[G.stageIdx]; const S = G.stats;
  const seekerWon = d.win === 'seeker';
  const me = G.role; const alive = me === 'hider' && G.player && !G.player.caught;
  $('sneaky').classList.remove('on'); $('hearts').classList.remove('on'); $('powers').innerHTML = ''; $('powers').dataset.k = '';
  let title, sub;
  const wasHider = R.hiders.includes(myPid);
  if (me === 'seeker' && !wasHider) { title = seekerWon ? 'You found everyone!' : 'Some hiders got away'; sub = seekerWon ? 'Nothing gets past your eye.' : 'Next time, walk around things and look from new sides.'; }
  else if (me === 'seeker') { title = seekerWon ? 'The seekers win!' : 'The hiders win!'; sub = `You were found, then you found ${R.myFinds || 0} as a seeker.`; }
  else { title = alive ? 'You stayed hidden!' : seekerWon ? 'The seeker wins' : 'The hiders win!'; sub = alive ? 'The seeker walked right past you.' : 'You were found. Better luck next round!'; }
  if (d.reason) sub = d.reason;
  $('resTitle').textContent = title; $('resSub').textContent = sub; $('resStars').innerHTML = '';
  // everyone in the round
  const rows = [[peerName(R.seeker) + (R.seeker === myPid ? ' (you)' : ''), `Seeker, ${R.foundHumans + R.foundBots} found in all`]];
  for (const id of R.hiders) rows.push([peerName(id) + (id === myPid ? ' (you)' : ''), R.caught.has(id) ? (R.infect ? 'Found, then seeker' : 'Found') : (id === myPid || P.peers.has(id)) ? 'Stayed hidden' : 'Left']);
  if (G.bots.length) rows.push(['Computer hiders', `${G.bots.filter(b => b.cham.caught).length} of ${G.bots.length} found`]);
  $('resStats').innerHTML = rows.map(([a, b]) => `<li><span>${esc(a)}</span><b>${esc(b)}</b></li>`).join('');
  // rewards
  let coins;
  if (me === 'seeker' && !wasHider) coins = 15 + (R.myFinds || 0) * 18 + (S.runners || 0) * 10 + (seekerWon ? 30 : 0);
  else coins = (alive ? 45 + Math.min(10, S.taunts || 0) * 4 : 12) + Math.floor(S.seekSurvived / 4) + Math.min(30, Math.floor((S.sneaky || 0) / 2)) + (R.myFinds || 0) * 15 + (S.decoyHits || 0) * 10;
  if (S.sneaky >= 1) rows.push(['Seen but not found (you)', `${Math.floor(S.sneaky)}s`]);
  if (st.big) coins = Math.round(coins * (st.huge ? 1.5 : 1.3));
  coins = Math.min(250, coins);
  const won = me === 'seeker' && !wasHider ? seekerWon : me === 'seeker' ? seekerWon : alive;
  quests.add('party'); if (st.big) quests.add('big'); quests.add('coins', coins);
  if (me === 'hider' && alive) quests.add('survive');
  if (me === 'hider' && S.camo80) quests.add('camo');
  finishRewards(coins);
  submitRound(me === 'seeker' && !wasHider ? 'seek' : 'hide', won, coins, R.myFinds || 0)
    .then(rank => { if (rank && G.state === 'end') $('resRank').textContent = `${myName()}, you're #${rank} on the coins leaderboard!`; });
  $('btnAgain').style.display = 'none'; $('btnNext').style.display = 'none'; $('btnMenu').textContent = 'Back to room';
  sound.play(won ? 'win' : 'lose');
  if (won && (G.player || G.robot)) fx.confetti((G.player ? G.player.root.position : G.robot.pos).clone().add(new THREE.Vector3(0, 1, 0)), 70);
  for (const b of G.bots) if (!b.cham.caught) b.reveal = true;
  setTimeout(() => { if (G.state === 'end' && G.mode === 'party') { show('results'); setActions(false); } }, 1400);
}
function backToRoom() {
  show('results', false);
  P.round = null; G.role = null;
  showMenu();
  if (P.room) { show('lobby'); sound.music('lobby'); sendHi(); renderLobby(); }
}

// ---- buttons
bind('btnParty', () => { sound.play('click'); if (P.room) { show('lobby'); renderLobby(); } else openPartyModal(); });
bind('btnCreate', () => { sound.play('click'); joinRoom(newCode()); });
bind('btnJoin', () => {
  const c = cleanCode($('codeIn').value);
  if (c.length !== 4) { $('partyMsg').textContent = 'Type the 4-letter room code from your friend.'; $('partyMsg').style.color = '#d6304f'; sound.play('miss'); return; }
  sound.play('click'); joinRoom(c);
});
$('codeIn').addEventListener('input', (e) => { const v = cleanCode(e.target.value); if (e.target.value !== v) e.target.value = v; });
$('codeIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btnJoin').click(); });
bind('btnLeave', () => { leaveRoom(); show('lobby', false); sound.music('menu'); });
bind('btnStartRound', () => { sound.play('click'); hostStartRound(); });
bind('infectT', () => { if (!isHost()) return; P.infect = !P.infect; sound.play('click'); sendLobby(); renderLobby(); });
bind('mapPrev', () => { if (!isHost()) return; P.lobbyMap = Math.max(0, P.lobbyMap - 1); sound.play('click'); sendLobby(); renderLobby(); });
bind('mapNext', () => { if (!isHost()) return; P.lobbyMap = Math.min(STAGES.length - 1, P.lobbyMap + 1); sound.play('click'); sendLobby(); renderLobby(); });
bind('btnShare', async () => {
  const u = new URL(location.href); u.search = ''; u.searchParams.set('room', P.code);
  const text = `Play Crown Chameleon with me! Room code: ${P.code}`;
  try {
    if (navigator.share) { await navigator.share({ title: 'Crown Chameleon', text, url: u.toString() }); return; }
    await navigator.clipboard.writeText(`${text} ${u}`); lobbyMsg('Link copied! Send it to your friends.');
  } catch { lobbyMsg(`Tell your friends the code: ${P.code}`); }
});
addEventListener('pagehide', () => { if (P.room) P.room.send('bye', { id: myPid }); });
G.party = P; G.partyStart = hostStartRound; G.joinRoom = joinRoom; G.myPid = myPid;
G.partyDbg = { applyTag, partySend, roster, isHost, backToRoom, leaveRoom };

// ---------------------------------------------------------------- update
function update(dt) {
  G.clock += dt;
  partyTick(dt);
  if (['intro', 'hide', 'seek', 'count', 'caught', 'end'].includes(G.state)) updatePowers(dt);
  fx.update(dt);
  if (tipTimer > 0) { tipTimer -= dt; if (tipTimer <= 0) $('tip').classList.remove('show'); }
  if (scanCool > 0) scanCool = Math.max(0, scanCool - dt);
  if (tauntCool > 0) tauntCool = Math.max(0, tauntCool - dt);
  $('tauntCool').style.transform = `scaleY(${tauntCool / TAUNT_COOL})`;
  $('scanCool').style.transform = `scaleY(${scanCool / (hasUp('scan') ? 8 : 14)})`;

  switch (G.state) {
    case 'menu': updateMenu(dt); return;
    case 'intro': updateIntro(dt); break;
    case 'hide': G.mode === 'party' ? updatePartyHide(dt) : updateHide(dt); break;
    case 'seek': G.mode === 'party' ? updatePartySeek(dt) : G.mode === 'hide' ? updateSeekHide(dt) : updateSeekSeek(dt); break;
    case 'count': updateCount(dt); break;
    case 'caught': updateCaught(dt); break;
    case 'end': updateEnd(dt); break;
  }
  updateLabels();
}

function playerFocus() {
  if (G.robot) return G.robot.pos.clone().add(new THREE.Vector3(0, 1.95 * SEEKER_SCALE, 0));
  const p = G.player; const h = p.height;
  return p.root.position.clone().add(new THREE.Vector3(0, G.painting ? h * 0.5 : Math.max(0.55, h * 0.75), 0));
}

function updateIntro(dt) {
  G.introT += dt; G.phaseT -= dt;
  const t = clamp(G.introT / 2.4, 0, 1); const e = 1 - Math.pow(1 - t, 3);
  const f = playerFocus();
  const yaw = Math.PI * (1 - e) * 0.9; const pitch = 1.1 * (1 - e) + 0.42 * e; const dist = 11 * (1 - e) + 4.2 * e;
  cam.yaw = yaw; cam.pitch = pitch; cam.want = cam.dist = dist; cam.smooth.copy(f);
  _d.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  camera.position.copy(f).addScaledVector(_d, dist); camera.lookAt(f);
  G.player.update(dt, {});
  for (const b of G.bots) b.cham.update(dt, {});
  for (const s of G.seekers) s.animate(dt);
  if (G.mode === 'party') { updateRemote(dt); if (G.bakeIdx < G.bots.length) G.bots[G.bakeIdx++].hideNow(G); }
  if (G.mode === 'party' ? G.introT >= 2.6 : G.phaseT <= 0) {
    G.state = 'hide'; if (G.mode !== 'party') G.phaseT = G.diff.hide; cam.yaw = 0; cam.pitch = 0.42;
    tip('start', isTouch ? 'Walk to a hiding spot with the stick, then tap Paint.' : 'Walk to a hiding spot with WASD, then press E or the Paint button.', 7);
  }
}

let meterT = 0, lastTick = 0;
function updateHide(dt) {
  G.phaseT -= dt;
  sound.setIntensity(G.phaseT < 15 ? 0.5 - G.phaseT / 30 : 0);
  updatePlayer(dt);
  for (const b of G.bots) b.update(dt, G);
  for (const s of G.seekers) s.update(dt, {});
  updateCamera(dt, playerFocus());
  updateCamoMeter(dt);
  const t = Math.ceil(G.phaseT);
  $('phaseTime').textContent = fmt(G.phaseT);
  $('phaseLabel').parentElement.classList.toggle('hurry', G.phaseT < 10);
  if (G.phaseT < 10 && t !== lastTick) { lastTick = t; sound.play('tick'); }
  if (G.phaseT <= 0) beginSeekPhase();
}

function updateCamoMeter(dt) {
  meterT -= dt;
  if (meterT <= 0) {
    meterT = 0.25;
    // measure the way seekers will see you: eyes shut, holding still
    const face = [G.player.mouth, ...G.player.eyes.map(e => e.pupil)];
    const was = face.map(o => o.visible); face.forEach(o => { o.visible = false; });
    const m = vision.measure(G.player, camera.position.clone());
    face.forEach((o, i) => { o.visible = was[i]; });
    G.camoNow = m.camo;
    setMeter('Camo', m.camo, m.camo < 0.4 ? 'danger' : m.camo < 0.7 ? 'warn' : '');
  }
}

function setMeter(name, v, cls) {
  $('meterName').textContent = name; $('meterVal').textContent = Math.round(v * 100) + '%';
  $('meterFill').style.width = Math.round(v * 100) + '%';
  $('meter').className = 'meter' + (cls ? ' ' + cls : '');
}

const prevStates = new Map();
function updateSeekHide(dt) {
  G.phaseT -= dt; G.stats.seekSurvived += dt;
  sound.setIntensity(G.phaseT < 20 ? 1 - G.phaseT / 20 : 0);
  updatePlayer(dt);
  for (const b of G.bots) b.update(dt, G);
  const ctx = { stage: G.stage, hiders: G.hiders, getVis, onCatch, onSpot, onEscape, rand: G.rand };
  for (const s of G.seekers) {
    s.update(dt, ctx);
    const prev = prevStates.get(s);
    if (s.state === 'investigate' && prev !== 'investigate' && s.target === G.player) sound.play('curious');
    prevStates.set(s, s.state);
  }
  processVision(save.hq ? 2 : 1);
  updateCamera(dt, playerFocus());
  sneakyTick(dt, G.seekers.filter(s => s.state !== 'dock' && s.state !== 'off' && !(s.frozenT > 0)));
  let mx = 0; for (const s of G.seekers) mx = Math.max(mx, s.susp.get(G.player) || 0);
  G.stats.maxSusp = Math.max(G.stats.maxSusp, mx);
  const label = mx > 0.66 ? 'Spotted! Freeze!' : mx > 0.3 ? 'A seeker is curious' : 'Nobody sees you';
  setMeter(label, Math.min(1, mx), mx > 0.66 ? 'danger' : mx > 0.3 ? 'warn' : '');
  $('meterVal').textContent = mx > 0.02 ? Math.round(Math.min(1, mx) * 100) + '%' : '';
  $('phaseTime').textContent = fmt(G.phaseT);
  const t = Math.ceil(G.phaseT);
  $('phaseLabel').parentElement.classList.toggle('hurry', G.phaseT < 10);
  if (G.phaseT < 10 && t !== lastTick) { lastTick = t; sound.play('tick'); }
  if (G.phaseT <= 0) endRound(true);
}

function updateCount(dt) {
  G.phaseT -= dt;
  // bake one bot per frame while the screen is covered
  if (G.bakeIdx < G.bots.length) { const b = G.bots[G.bakeIdx++]; b.hideNow(G); }
  const n = Math.ceil(G.phaseT);
  if (n !== G.countShown && n > 0) {
    G.countShown = n;
    $('count').innerHTML = `<b>${n}</b><p>The hiders are painting themselves. No peeking!</p>`;
    sound.play('tick');
  }
  G.robot.animate(dt);
  updateCamera(dt, playerFocus());
  for (const b of G.bots) b.cham.update(dt, { frozen: true });
  if (G.phaseT <= 0) {
    $('count').classList.remove('show');
    G.state = 'seek'; G.phaseT = G.diff.seekTime;
    $('phaseLabel').textContent = 'Find the hiders';
    $('crosshair').style.display = '';
    announce('Go find them!', isTouch ? 'Tap anything that looks a little off.' : 'Click anything that looks a little off.', 'sun');
    sound.play('go');
    tip('seek', 'They are painted to match the room from one side. Walk around them: from other angles they look wrong.', 7);
  }
}

function updateBots(dt) {
  for (const b of G.bots) {
    if (b.state === 'hidden' || b.state === 'caught' || b.state === 'pending') b.cham.update(dt, { frozen: true });
    else b.update(dt, G);
  }
}
function updateSeekSeek(dt) {
  G.phaseT -= dt;
  updateRobot(dt);
  updateBots(dt);
  sound.setIntensity(G.phaseT < 20 ? 1 - G.phaseT / 20 : 0);
  updateCamera(dt, playerFocus());
  $('phaseTime').textContent = fmt(G.phaseT);
  const t = Math.ceil(G.phaseT);
  $('phaseLabel').parentElement.classList.toggle('hurry', G.phaseT < 10);
  if (G.phaseT < 10 && t !== lastTick) { lastTick = t; sound.play('tick'); }
  if (G.phaseT <= 0) endRound(false);
}

function updateCaught(dt) {
  G.caughtT -= dt; G.stats.seekSurvived += 0;
  for (const s of G.seekers) s.update(dt, { stage: G.stage, hiders: G.hiders, getVis, onCatch, onSpot, onEscape, rand: G.rand });
  G.player.update(dt, {});
  updateCamera(dt, G.player.root.position.clone().add(new THREE.Vector3(0, 0.8, 0)));
  if (G.caughtT <= 0) endRound(false);
}

function updateEnd(dt) {
  if (G.player) { G.player.update(dt, {}); updateCamera(dt, playerFocus()); }
  if (G.robot) { G.robot.animate(dt); updateCamera(dt, playerFocus()); }
  for (const s of G.seekers) s.animate(dt);
  for (const b of G.bots) b.cham.update(dt, { frozen: true });
}

function updateLabels() {
  const used = new Set();
  // seeker alerts
  const ind = $('indicators'); let indHtml = '';
  for (const s of G.seekers) {
    if (s.alert) {
      const key = 's' + s.id; used.add(key);
      const el = label(key, 'bubble ' + (s.alert === '!' ? 'x' : 'q'), s.alert);
      const sp = place(el, s.pos.clone().add(new THREE.Vector3(0, 2.25, 0)));
      // edge arrow when off-screen and it concerns the player
      if (s.target === G.player && (sp.behind || sp.x < 0 || sp.y < 0 || sp.x > innerWidth || sp.y > innerHeight)) {
        let x = sp.x, y = sp.y; if (sp.behind) { x = innerWidth - x; y = innerHeight - y; }
        const cx = innerWidth / 2, cy = innerHeight / 2; const dx = x - cx, dy = y - cy;
        const k = Math.min((innerWidth / 2 - 30) / Math.abs(dx || 1), (innerHeight / 2 - 30) / Math.abs(dy || 1));
        indHtml += `<i class="${s.alert === '!' ? 'x' : 'q'}" style="left:${cx + dx * k}px;top:${cy + dy * k}px">${s.alert}</i>`;
      }
    }
  }
  if (ind.dataset.h !== indHtml) { ind.innerHTML = indHtml; ind.dataset.h = indHtml; }
  // bot name tags while they look for spots
  if (G.mode === 'hide' && (G.state === 'hide' || G.state === 'intro')) {
    for (const b of G.bots) {
      if (b.state === 'hidden') continue;
      const key = 'bot' + b.cham.uid; used.add(key);
      place(label(key, 'tag', `<span>${b.name}</span>`), b.root.position.clone().add(new THREE.Vector3(0, 1.35, 0)));
    }
  }
  if (G.mode === 'seek' && G.state === 'seek') {
    for (const b of G.bots) if (b.running && !b.cham.caught) {
      const key = 'run' + b.cham.uid; used.add(key);
      place(label(key, 'bubble x', '!'), b.root.position.clone().add(new THREE.Vector3(0, 1.4, 0)));
    }
  }
  if (G.mode === 'seek' && G.state === 'end') {
    for (const b of G.bots) if (b.reveal) {
      const key = 'rev' + b.cham.uid; used.add(key);
      place(label(key, 'bubble q', '!'), b.root.position.clone().add(new THREE.Vector3(0, 1.3, 0)));
    }
  }
  if (G.radarT > 0) {
    const ref = G.player ? G.player.root.position : null;
    (G.mode === 'party' ? netSeekers() : G.seekers).forEach((sk, i) => {
      const key = 'rad' + i; used.add(key);
      place(label(key, 'tag radar', `<span>${ref ? Math.round(sk.pos.distanceTo(ref)) + 'm' : '!'}</span>`), sk.pos.clone().add(new THREE.Vector3(0, 2.0, 0)));
    });
  }
  if (G.xrayT > 0 && G.robot) {
    const list = G.mode === 'seek' ? G.bots.map(b => b.cham) : G.hiders.filter(h => h !== G.player);
    for (const h of list) {
      if (h.caught || h.left || h.root.position.distanceTo(G.robot.pos) > 15) continue;
      const key = 'xr' + h.uid; used.add(key);
      place(label(key, 'tag xray', '<span>?</span>'), h.root.position.clone().add(new THREE.Vector3(0, h.height + 0.2, 0)));
    }
  }
  if (G.mode === 'party' && P.round) {
    if (G.role === 'hider') {
      for (const h of G.hiders) if (h.netId && !h.left) {
        const key = 'mate' + h.netId; used.add(key);
        place(label(key, 'tag mate', `<span>${esc(peerName(h.netId))}</span>`), h.root.position.clone().add(new THREE.Vector3(0, h.height + 0.25, 0)));
      }
      if (G.state === 'seek') for (const [id, e] of P.round.ents) if (e.seeker) { const key = 'nsk' + id; used.add(key); place(label(key, 'tag', `<span>${esc(peerName(id))}</span>`), e.seeker.pos.clone().add(new THREE.Vector3(0, 2.0, 0))); }
    } else {
      P.round.pings.forEach((pg, i) => { const key = 'ping' + i; used.add(key); place(label(key, 'bubble x', '!'), pg.pos.clone().add(new THREE.Vector3(0, 1.3, 0))); });
    }
  }
  if (G.player && G.state === 'intro') { used.add('you'); place(label('you', 'tag you', '<span>You</span>'), G.player.root.position.clone().add(new THREE.Vector3(0, 1.35, 0))); }
  for (const k of [...labels.keys()]) if (!used.has(k)) dropLabel(k);
}

// ---------------------------------------------------------------- buttons
function bind(id, fn) { $(id).addEventListener('click', (e) => { sound.init(); fn(e); }); }
document.querySelectorAll('.mode[data-mode]').forEach(b => b.addEventListener('click', () => { sound.init(); sound.play('click'); startRound(b.dataset.mode); }));
bind('btnPaint', () => enterPaint());
bind('btnDone', () => exitPaint());
bind('btnPose', () => cyclePose());
bind('btnJump', () => jump());
bind('btnReady', () => {
  if (G.state !== 'hide') return;
  if (G.mode === 'party') { if (!P.round || P.round.ready.has(myPid)) return; P.paintDirty = false; exitPaint(true); sendPaint(true); P.round.ready.add(myPid); partySend('ready', { id: myPid }); sound.play('pop'); updateReadyBtn(); return; }
  G.phaseT = Math.min(G.phaseT, 0.01);
});
bind('btnScan', () => scan());
bind('btnTaunt', () => taunt());
{
  const b = $('btnSprint');
  const on = (e) => { e.preventDefault(); G.sprintHeld = true; };
  const off = () => { G.sprintHeld = false; };
  b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
  b.addEventListener('contextmenu', e => e.preventDefault());
}
bind('btnSnap', () => snap());
bind('btnUndo', () => undo());
bind('btnPause', () => togglePause(true));
bind('btnResume', () => togglePause(false));
bind('btnRestart', () => { togglePause(false); startRound(G.mode); });
bind('btnQuit', () => { togglePause(false); show('pause', false); if (G.mode === 'party') { leaveRoom(); G.mode = 'hide'; } showMenu(); });
bind('btnAgain', () => startRound(G.mode));
bind('btnNext', () => { loadStage(Math.min(STAGES.length - 1, G.stageIdx + 1)); startRound(G.mode); });
bind('btnMenu', () => { if (G.mode === 'party' && P.room) backToRoom(); else { if (G.mode === 'party') G.mode = 'hide'; showMenu(); } });
bind('btnHow', () => { sound.play('click'); show('how'); });
bind('btnSettings', () => { sound.play('click'); syncToggles(); show('settings'); });
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => { sound.play('click'); b.closest('.screen').classList.remove('show'); }));
document.querySelectorAll('.tool[data-tool]').forEach(b => b.addEventListener('click', () => { sound.play('click'); setTool(b.dataset.tool); }));
// brush size slider (the Huge brush power-up adds one more step)
const BRUSH = [0.03, 0.05, 0.08, 0.12, 0.18, 0.28];
function setBrush(i) { G.brush = BRUSH[i]; $('sizeDot').style.setProperty('--d', (6 + i * 4) + 'px'); }
function updateBrushRange() { const el = $('brushSize'); el.max = hasUp('xl') ? 5 : 4; if (+el.value > +el.max) el.value = el.max; setBrush(+el.value); }
$('brushSize').addEventListener('input', (e) => { setBrush(+e.target.value); sound.play('click'); });

// ---------------------------------------------------------------- coins, names, leaderboard, shop
const esc = (t) => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const VB = '<svg class="vb" viewBox="0 0 24 24" aria-label="Verified"><path d="M12 2l2.4 1.8 3-.2.9 2.9 2.5 1.7-1 2.8 1 2.8-2.5 1.7-.9 2.9-3-.2L12 22l-2.4-1.8-3 .2-.9-2.9-2.5-1.7 1-2.8-1-2.8 2.5-1.7.9-2.9 3 .2z" fill="#3e86f5"/><path d="M8 12.2l2.6 2.6L16.2 9" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function renderCoins() { $('coinCount').textContent = save.coins.toLocaleString(); $('shopCoins').textContent = save.coins.toLocaleString(); }
function refreshName() {
  const me = online.me;
  $('pLv').textContent = levelInfo(save.xp).lv;
  $('pName').textContent = me ? me.name : online.joinFailed ? 'Offline' : 'Joining';
  $('pAv').textContent = (me ? me.name : 'P').trim().charAt(0).toUpperCase();
  $('pVer').classList.toggle('hidden', !(me && me.verified));
  $('btnBoard').style.display = online.boardOk ? '' : 'none';
}
const anyModal = () => ['nameM', 'boardM', 'shopM', 'questM', 'how', 'settings', 'partyM', 'lobby'].some(id => $(id).classList.contains('show'));
function maybeAskName() {
  if (online.me && isDefaultName(online.me.name) && !save.namePrompted && G.state === 'menu' && !anyModal()) { save.namePrompted = true; persist(); openName(true); }
}
onOnline(() => { refreshName(); maybeAskName(); });
function openName(first) {
  show('nameM');
  $('nameH').textContent = first ? 'Pick your name!' : 'Your name';
  const i = $('nameIn'); i.value = online.me && !(first && isDefaultName(online.me.name)) ? online.me.name : '';
  $('nameMsg').textContent = '';
  if (!isTouch) setTimeout(() => { i.focus(); i.select(); }, 60);
  ensureJoined();
}
async function saveName() {
  const inp = $('nameIn'), msg = $('nameMsg'), go = $('nameGo'); const v = cleanName(inp.value);
  const fail = (k) => { msg.textContent = NAME_MSG[k] || NAME_MSG.auth; msg.style.color = '#d6304f'; sound.play('miss'); };
  if (go.disabled) return;
  if (online.me && v === online.me.name) { show('nameM', false); return; }
  const err = nameError(v); if (err) return fail(err);
  go.disabled = true; msg.textContent = 'Checking'; msg.style.color = '';
  const r = await rename(v);
  go.disabled = false;
  if (!r.ok) return fail(r.error);
  sound.play('found'); msg.textContent = 'Saved! You are ' + r.name + ' now.'; msg.style.color = '#1c9a49';
  setTimeout(() => show('nameM', false), 900);
}

let lbTab = 'coins', lbReq = 0;
const LB_TABS = [['coins', 'Coins earned'], ['hide', 'Hide wins'], ['seek', 'Seek wins']];
function openBoard() { show('boardM'); renderBoardTabs(); fillBoard(); }
function renderBoardTabs() { $('lbTabs').innerHTML = LB_TABS.map(([k, n]) => `<button data-t="${k}" class="${k === lbTab ? 'on' : ''}">${n}</button>`).join(''); }
$('lbTabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; lbTab = b.dataset.t; sound.play('click'); renderBoardTabs(); fillBoard(); });
async function fillBoard() {
  const L = $('lbList'), M = $('lbMe'); const req = ++lbReq; const tab = lbTab;
  L.innerHTML = '<li class="lbm">Loading</li>'; M.textContent = '';
  const r = await loadBoard(tab);
  if (req !== lbReq) return;
  if (!r) { L.innerHTML = `<li class="lbm">${NAME_MSG.net}</li>`; return; }
  const rows = r.rows || []; const mine = (x) => online.me && x.id === online.me.id;
  const val = (v) => tab === 'coins' ? Number(v).toLocaleString() + ' coins' : Number(v).toLocaleString() + (Number(v) === 1 ? ' win' : ' wins');
  L.innerHTML = rows.length ? rows.map(x => `<li class="${mine(x) ? 'me' : ''}"><b>${x.rank}</b><span class="nm">${esc(x.name)}${x.verified ? VB : ''}</span><span class="v">${val(x.value)}</span></li>`).join('')
    : '<li class="lbm">Nobody is here yet. Play a round to be the first!</li>';
  if (online.me && r.me && r.me.rank) M.textContent = `You are #${r.me.rank} out of ${Number(r.total).toLocaleString()}`;
  else M.textContent = tab === 'coins' ? 'Finish a round to get on this board!' : tab === 'hide' ? 'Survive a Hide round to get on this board!' : 'Find every hider in Seek to get on this board!';
}

let shopTab = 'hats';
const SHOP_TABS = [['hats', 'Hats'], ['robots', 'Robots'], ['powers', 'Powers'], ['brushes', 'Brushes'], ['power', 'Upgrades']];
function renderQuestBadge() { const n = quests.ready; const b = $('questBadge'); b.textContent = n; b.classList.toggle('on', n > 0); }
function openQuests() { show('questM'); renderQuests(); }
function renderQuests() {
  const L = levelInfo(save.xp);
  $('qLv').textContent = 'Level ' + L.lv;
  $('qXpFill').style.width = (L.into / L.need * 100) + '%';
  $('qXpText').textContent = `${L.into} / ${L.need} XP. Next level gives ${levelReward(L.lv + 1)} coins.`;
  $('qList').innerHTML = quests.list.map((q, i) => `<li class="${q.claimed ? 'claimed' : q.done ? 'done' : ''}"><span class="qt">${esc(q.text)}</span>
    <button data-q="${i}" ${q.done && !q.claimed ? '' : 'disabled'}>${q.claimed ? 'Claimed' : `<span class="coin"></span>${q.reward}`}</button>
    <span class="bar"><i style="width:${Math.round(q.n / q.goal * 100)}%"></i></span><span class="qn">${q.n} / ${q.goal}</span></li>`).join('');
  renderQuestBadge();
}
$('qList').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-q]'); if (!b || b.disabled) return;
  const got = quests.claim(+b.dataset.q);
  if (got) { sound.play('coin'); renderCoins(); renderQuests(); const r = b.getBoundingClientRect(); screenPop(r.left + r.width / 2, r.top, 'float', `+${got} coins`, 1100); }
});

function openShop() { show('shopM'); renderShop(); }
function renderShop() {
  renderCoins();
  $('shopTabs').innerHTML = SHOP_TABS.map(([k, n]) => `<button data-t="${k}" class="${k === shopTab ? 'on' : ''}">${n}</button>`).join('');
  const th = shopThumbs();
  const buy = (price, id) => `<button data-buy="${id}" ${save.coins < price ? 'disabled' : ''}><span class="coin"></span>${price}</button>`;
  let html = '', note = '';
  if (shopTab === 'hats') {
    note = 'Hats can be painted like the rest of you, so they never give you away.';
    if (save.hat) html += '<div class="item"><div class="ic"><svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="7"/></svg></div><b>No hat</b><small>Go bare-headed</small><button class="own" data-hat="">Take off</button></div>';
    for (const [k, h] of Object.entries(HATS)) {
      const own = save.owned.hats.includes(k), on = save.hat === k;
      html += `<div class="item${on ? ' eq' : ''}"><img src="${th.hats[k] || ''}" alt=""><b>${h.label}</b>${own ? `<button class="${on ? 'on' : 'own'}" data-hat="${k}">${on ? 'Wearing' : 'Wear'}</button>` : buy(h.price, 'hat:' + k)}</div>`;
    }
  } else if (shopTab === 'robots') {
    note = 'Your robot color in Seek mode.';
    for (const [k, sk] of Object.entries(SKINS)) {
      const own = save.owned.skins.includes(k), on = save.robot === k;
      html += `<div class="item${on ? ' eq' : ''}"><img src="${th.skins[k] || ''}" alt=""><b>${sk.label}</b>${own ? `<button class="${on ? 'on' : 'own'}" data-skin="${k}">${on ? 'Using' : 'Use'}</button>` : buy(sk.price, 'skin:' + k)}</div>`;
    }
  } else if (shopTab === 'powers') {
    note = 'Powers get used up. Tap one during a round to use it (each power once per round).';
    for (const [k, u] of Object.entries(POWERS)) {
      const n = save.inv[k] || 0; const p3 = Math.round(u.price * 2.5);
      html += `<div class="item power ${u.role}"><div class="ic">${u.icon}<i class="cnt${n ? ' on' : ''}">${n}</i></div><b>${u.label}</b><em class="role">${u.role === 'hide' ? 'Hider' : 'Seeker'}</em><small>${u.desc}</small>
        <div class="buy2"><button data-buy="pow:${k}:1" ${save.coins < u.price ? 'disabled' : ''}><span class="coin"></span>${u.price}</button><button data-buy="pow:${k}:3" ${save.coins < p3 ? 'disabled' : ''}>x3 <span class="coin"></span>${p3}</button></div></div>`;
    }
  } else if (shopTab === 'brushes') {
    note = 'Brush styles paint with your color and the color you used before it. Pick a style in the paint bar.';
    for (const [k, u] of Object.entries(BRUSHES)) {
      const own = save.owned.brushes.includes(k);
      html += `<div class="item"><div class="ic">${u.icon}</div><b>${u.label}</b><small>${u.desc}</small>${own ? '<button class="on" disabled>Owned</button>' : buy(u.price, 'brush:' + k)}</div>`;
    }
  } else {
    note = 'Upgrades last forever once you buy them.';
    for (const [k, u] of Object.entries(POWERUPS)) {
      html += `<div class="item"><div class="ic">${u.icon}</div><b>${u.label}</b><small>${u.desc}</small>${hasUp(k) ? '<button class="on" disabled>Owned</button>' : buy(u.price, 'up:' + k)}</div>`;
    }
  }
  $('shopNote').textContent = note; $('shopGrid').innerHTML = html;
}
$('shopTabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; shopTab = b.dataset.t; sound.play('click'); renderShop(); });
$('shopGrid').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.buy) {
    const [kind, k, qty] = b.dataset.buy.split(':');
    const price = kind === 'hat' ? HATS[k].price : kind === 'skin' ? SKINS[k].price : kind === 'pow' ? (qty === '3' ? Math.round(POWERS[k].price * 2.5) : POWERS[k].price)
      : kind === 'brush' ? BRUSHES[k].price : POWERUPS[k].price;
    if (save.coins < price) return;
    save.coins -= price;
    if (kind === 'hat') { save.owned.hats.push(k); save.hat = k; }
    else if (kind === 'skin') { save.owned.skins.push(k); save.robot = k; }
    else if (kind === 'pow') save.inv[k] = (save.inv[k] || 0) + (qty === '3' ? 3 : 1);
    else if (kind === 'brush') { save.owned.brushes.push(k); save.brushMode = k; }
    else save.owned.up.push(k);
    persist(); sound.play('win'); applyLook(); renderShop(); return;
  }
  if (b.dataset.hat !== undefined) { save.hat = b.dataset.hat || null; persist(); sound.play('pose'); applyLook(); renderShop(); }
  if (b.dataset.skin) { save.robot = b.dataset.skin; persist(); sound.play('pose'); applyLook(); renderShop(); }
});
function applyLook() {
  if (G.showcase) { G.showcase.setHat(save.hat); paintShowcase(); }
  if (G.menuSeeker) G.menuSeeker.setSkin(save.robot);
  updateBrushRange();
}
bind('nameChip', () => { sound.play('click'); openName(false); });
bind('btnBoard', () => { sound.play('click'); openBoard(); });
bind('btnShop', () => { sound.play('click'); openShop(); });
bind('btnQuest', () => { sound.play('click'); openQuests(); });
bind('nameGo', () => saveName());
$('nameIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') saveName(); });
$('colorInput').addEventListener('input', (e) => { setColor(hexToRgb(e.target.value)); if (G.tool === 'dropper') setTool('brush'); });
function syncToggles() {
  document.querySelectorAll('.toggle').forEach(t => t.classList.toggle('on', !!save[t.dataset.toggle]));
}
document.querySelectorAll('.toggle').forEach(t => t.addEventListener('click', () => {
  const k = t.dataset.toggle; save[k] = !save[k]; persist(); syncToggles();
  sound.init();
  if (k === 'sfx') sound.setSfx(save.sfx);
  if (k === 'music') sound.setMusic(save.music);
  if (k === 'hq') applyQuality();
  sound.play('click');
}));
syncToggles();
document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode !== 'party' && ['hide', 'seek', 'intro'].includes(G.state)) togglePause(true); });
// keep the browser from scrolling or zooming the page on touch
document.addEventListener('gesturestart', e => e.preventDefault());

// ---------------------------------------------------------------- loop
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  step(G.paused ? 0 : dt);
}
let viewShift = 0, viewShiftX = 0;
function step(dt) {
  input.update();
  update(dt);
  // while painting, slide the picture up so you stay above the toolbar
  const W = window.innerWidth, H = window.innerHeight;
  let wantX = 0, wantY = 0;
  if (G.painting) {
    // centre the picture in the space the toolbar and pose picker leave free
    const pb = document.querySelector('#paintbar .pb').getBoundingClientRect();
    const po = $('poses').getBoundingClientRect();
    const side = po.bottom < pb.top - 24;   // a grid beside the picture, not a row above the toolbar
    const free = { l: 0, r: side ? po.left - 8 : W, t: 64, b: side ? pb.top : Math.min(pb.top, po.top) - 6 };
    wantX = W / 2 - (free.l + free.r) / 2; wantY = H / 2 - (free.t + free.b) / 2;
  }
  const k = 1 - Math.exp(-Math.max(dt, 1 / 60) * 10);
  viewShift += (wantY - viewShift) * k; viewShiftX += (wantX - viewShiftX) * k;
  if (Math.abs(viewShift) > 0.5 || Math.abs(viewShiftX) > 0.5) camera.setViewOffset(W, H, viewShiftX, viewShift, W, H);
  else if (camera.view && camera.view.enabled) camera.clearViewOffset();
  if (G.shake > 0.01 && !G.painting) {
    camera.position.x += (Math.random() - 0.5) * G.shake * 0.25; camera.position.y += (Math.random() - 0.5) * G.shake * 0.2;
    G.shake *= Math.exp(-Math.max(dt, 1 / 60) * 7);
  }
  if (G.debugCam) { camera.position.copy(G.debugCam.pos); camera.lookAt(G.debugCam.look); }
  renderer.shadowMap.needsUpdate = true;
  updateAtmo(dt);
  if (post && save.hq) post.composer.render(dt); else renderer.render(scene, camera);
}
G.hasPost = () => !!post; G.post = () => post; G.applyQuality = applyQuality; G.save = save;
G.step = step; G.camera = camera; G.cam = cam; G.input = input;
G.start = (mode, idx = 0) => { loadStage(idx); startRound(mode); };
G.showMenu = showMenu;
G.enterPaint = enterPaint; G.snap = snap; G.cyclePose = cyclePose; G.beginSeekPhase = beginSeekPhase; G.boltBot = boltBot; G.taunt = taunt; G.quests = quests; G.endRound = endRound;

// ---------------------------------------------------------------- boot
buildLogo();
setColor(G.color, false);
applyQuality();
renderCoins(); refreshName(); updateBrushRange();
// test runs (?manual) talk to a pretend server, so they never create real players
syncMe(); probeBoard();
const boot = () => {
  loadStage(0);
  showMenu();
  const rc = cleanCode(new URLSearchParams(location.search).get('room'));
  if (rc.length === 4) { $('codeIn').value = rc; openPartyModal(); $('partyMsg').textContent = `Tap Join room to play in room ${rc}.`; }
  if (!location.search.includes('manual')) requestAnimationFrame(frame);
};
if (document.fonts && document.fonts.ready) Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]).then(boot);
else boot();
