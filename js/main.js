import * as THREE from 'three';
import { Stage, sampleHit } from './stage.js';
import { STAGES } from './maps.js';
import { Figure, POSES, POSE_ORDER, HATS, noise3, poseThumbnails } from './figure.js';
import { Vision } from './camo.js';
import { Seeker, SKINS, SEEKER_SCALE } from './seekers.js';
import { online, onOnline, ensureJoined, syncMe, probeBoard, isDefaultName, rename, NAME_MSG, cleanName, nameError, submitRound, loadBoard } from './online.js';
import { POWERUPS, HAT_COLORS, shopThumbs } from './shop.js';
import { BotHider, BOT_NAMES } from './bots.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { FX } from './fx.js';
import { rng, rgbToHex, hexToRgb } from './textures.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const isTouch = matchMedia('(pointer: coarse)').matches;

// ---------------------------------------------------------------- save data
const SAVE_KEY = 'crownChameleon.v1';
let saved = {};
try { saved = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); } catch { saved = {}; }
const save = Object.assign({ stars: {}, sfx: true, music: true, hq: !isTouch, tips: {}, recent: [], coins: 0, hat: null, robot: 'navy', owned: { hats: [], skins: ['navy'], up: [] }, namePrompted: false }, saved);
save.owned = Object.assign({ hats: [], skins: ['navy'], up: [] }, save.owned);
const hasUp = (k) => save.owned.up.includes(k);
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ } };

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
  const size = save.hq ? 2048 : 1024;
  if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  resize();
}
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.fov = w / h < 1 ? 68 : 55; camera.updateProjectionMatrix();
}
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
  phaseT: 0, painting: false, tool: 'brush', brush: 0.1, color: [87, 212, 104],
  undo: [], snaps: 2, paused: false, clock: 0, stats: {}, showcase: null, menuSeeker: null,
  vision, fx, rand: rng(Date.now() & 0xffff),
};
window.__game = G;
const PRESETS = ['#ffffff', '#1d1a33', '#e94f4f', '#ff8a2b', '#ffc93c', '#57d468', '#23b5a5', '#3e86f5', '#9a6cf0', '#ff7fb0', '#c98e55', '#8a8a8a'];


G.hideFromCapture = () => {
  const list = [fx.group];
  if (G.player) list.push(G.player.root);
  if (G.robot) list.push(G.robot.root);
  for (const b of G.bots) list.push(b.root);
  for (const s of G.seekers) list.push(s.root);
  if (G.showcase) list.push(G.showcase.root);
  if (G.menuSeeker) list.push(G.menuSeeker.root);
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
}

function clearEntities() {
  const kill = (root) => { if (root && root.parent) root.parent.remove(root); };
  if (G.player) { kill(G.player.root); G.player.dispose(); }
  if (G.robot) kill(G.robot.root);
  for (const b of G.bots) { kill(b.root); b.cham.dispose(); }
  for (const s of G.seekers) kill(s.root);
  if (G.showcase) { kill(G.showcase.root); G.showcase.dispose(); }
  if (G.menuSeeker) kill(G.menuSeeker.root);
  G.player = G.robot = G.showcase = G.menuSeeker = null;
  G.bots = []; G.seekers = []; G.hiders = [];
  vision.hideList = [fx.group];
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
  if (G.mode === 'seek') {
    const found = G.bots.filter(b => b.cham.caught).length;
    const c = document.createElement('div'); c.className = 'count'; c.textContent = `Found ${found}/${G.bots.length}`; el.appendChild(c);
    return;
  }
  for (const h of G.hiders) {
    const d = document.createElement('div'); d.className = 'hider' + (h === G.player ? ' you' : '') + (h.caught ? ' out' : '');
    d.style.background = rgbToHex(h.averageColor()); d.title = h.name; el.appendChild(d);
  }
}

// ---------------------------------------------------------------- vision scheduling
const visCache = new Map(); const visQueue = new Map();
function getVis(seeker, hider, eye) {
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
      <b>${s.name}${s.big ? '<em class="big">Big</em>' : ''}</b><small>${s.blurb}</small>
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
  for (const id of ['hud', 'paintbar', 'results', 'pause', 'loading']) show(id, false);
  $('count').classList.remove('show');
  $('announce').innerHTML = '';
  loadStage(G.stageIdx);
  setupShowcase();
  renderStages();
  show('menu');
  renderCoins(); setTimeout(maybeAskName, 400);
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
  for (const id of ['nameM', 'boardM', 'shopM']) show(id, false);
  sound.init();
  G.mode = mode; G.paused = false;
  show('menu', false); show('results', false); show('pause', false);
  clearEntities();
  const st = G.stage; const def = st.def; const D = { ...def.diff };
  if (hasUp('time')) D.hide += 10;
  G.diff = D; G.rand = rng((Date.now() ^ (G.stageIdx * 7919)) & 0xffffff);
  G.stats = { maxSusp: 0, camoAtSeek: 0, seekSurvived: 0, misses: 0, found: 0, botsCaught: 0 };
  G.undo = []; G.snaps = hasUp('snap') ? 3 : 2; G.painting = false; G.tool = 'brush';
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
  $('meter').style.display = mode === 'hide' ? '' : 'none';
  $('crosshair').style.display = 'none';
  $('btnReady').disabled = false; $('btnPaint').disabled = false;
  $('phaseLabel').parentElement.classList.remove('hurry');
  setActions(true);
}

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(G.rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function setActions(on) { $('actions').style.display = on ? '' : 'none'; }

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
  const sp = 3.7;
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
  if (G.mode !== 'hide' || G.state !== 'hide' || !G.player || G.painting) return;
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
  document.body.classList.remove('painting');
  if (G.state === 'hide' || G.state === 'seek') setActions(true);
  cam.want = 4.2; cam.min = 1.4;
  if (!silent) sound.play('click');
}
function setTool(t) {
  G.tool = t;
  document.querySelectorAll('.tool[data-tool]').forEach(b => b.classList.toggle('sel', b.dataset.tool === t));
}
function setColor(rgb, addRecent = true) {
  G.color = rgb.map(Math.round);
  const hex = rgbToHex(G.color);
  $('currentColor').style.setProperty('--c', hex);
  $('colorInput').value = hex;
  if (addRecent) {
    save.recent = [hex, ...save.recent.filter(h => h !== hex)].slice(0, 8); persist();
  }
  renderColors();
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
function undo() { const s = G.undo.pop(); if (s) { G.player.restore(s); sound.play('click'); } }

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
  if (!strokeLast) { p.dab(point, r, G.color, 1); strokeLast = point.clone(); }
  else {
    const d = strokeLast.distanceTo(point); const step = r * 0.3; const n = Math.max(1, Math.ceil(d / step));
    if (d > r * 6) { strokeLast.copy(point); }
    for (let i = 1; i <= n; i++) p.dab(_v.lerpVectors(strokeLast, point, i / n), r, G.color, 1);
    strokeLast.copy(point);
  }
  p.flush();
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
  sound.play('dropper');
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
  p.applyColors(cols, 0.9);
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
      if (hit) { pushUndo(); G.player.fillGroup(hit.object.userData.part, G.color); G.player.flush(); sound.play('splat'); fx.burstAt(hit.point, G.color, 14); renderHiders(); }
    }
    return;
  }
  if (G.mode === 'seek' && G.state === 'seek') tagAt(x, y);
});
input.on('key', (k, e) => {
  sound.init();
  if (k === 'escape') { if (G.painting) exitPaint(); else if (G.state === 'hide' || G.state === 'seek' || G.state === 'intro') togglePause(); return; }
  if (G.paused) return;
  if (G.mode === 'hide') {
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
  r.vel.x += (_move.x * 4.4 - r.vel.x) * acc; r.vel.z += (_move.z * 4.4 - r.vel.z) * acc;
  r.pos.x += r.vel.x * dt; r.pos.z += r.vel.z * dt;
  G.stage.resolve(r.pos, 0.48 * SEEKER_SCALE, 1.8 * SEEKER_SCALE, 0.62);
  if (_move.lengthSq() > 0.01) r.turnTo(Math.atan2(_move.x, _move.z), dt, 9);
  r.pitch = clamp(r.vel.length() * 0.04, 0, 0.18);
  r.animate(dt);
}

function tagAt(x, y) {
  if (G.clock - (G.lastTag || 0) < 0.35) return;
  G.lastTag = G.clock;
  const live = G.bots.filter(b => !b.cham.caught);
  const objs = [...G.stage.pickables]; for (const b of live) objs.push(...b.cham.meshes);
  const hit = rayFrom(x, y).intersectObjects(objs, false)[0];
  if (!hit) return;
  const cham = hit.object.userData.chameleon;
  const dist = hit.point.distanceTo(G.robot.pos.clone().setY(1));
  if (cham && cham.bot) {
    if (dist > 11) { screenPop(x, y - 30, 'float', 'Get closer', 1000); return; }
    found(cham.bot, hit.point);
    screenPop(x, y, 'ripple', '', 600);
  } else {
    G.phaseT -= 3; G.stats.misses++;
    sound.play('miss'); screenPop(x, y, 'ripple miss', '', 600); screenPop(x, y - 30, 'float', '-3s', 1000);
  }
}

function found(bot, point) {
  const c = bot.cham; c.caught = true; bot.state = 'caught';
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
  h.caught = true; h.eyesClosed = false;
  const center = h.root.position.clone().add(new THREE.Vector3(0, 0.45, 0));
  fx.beam(seeker.eye, center, '#ff3b5c', 0.7);
  fx.bubble(h.root);
  sound.play('caught');
  if (h === G.player) {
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
function onSpot(seeker, h) { if (h === G.player) { sound.play('spotted'); if (navigator.vibrate) navigator.vibrate(120); } }

// ---------------------------------------------------------------- phases
function beginSeekPhase() {
  const D = G.diff;
  exitPaint(true);
  for (const b of G.bots) { b.finishNow(G); dropLabel('bot' + b.cham.uid); }
  for (const s of G.seekers) s.activate();
  G.state = 'seek'; G.phaseT = D.seek;
  $('phaseLabel').textContent = 'Seekers are searching';
  $('btnReady').style.display = 'none'; $('btnPaint').disabled = true; $('btnPaint').style.display = 'none';
  announce('Ready or not!', 'Hold still. Seekers notice anything that moves.', 'seek');
  sound.play('go'); sound.music('seek');
  G.stats.camoAtSeek = G.camoNow || 0;
  tip('freeze', 'Freeze! Moving or changing pose while a seeker looks your way gets you spotted fast.', 6);
  renderHiders();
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
  } else {
    const total = G.bots.length; const f = S.found; const left = Math.max(0, G.phaseT);
    if (f >= Math.ceil(total / 2)) n = 1;
    if (f === total) n = 2 + (left >= G.diff.seekTime * 0.4 ? 1 : 0);
    $('resTitle').textContent = f === total ? 'You found them all!' : 'Time is up';
    $('resSub').textContent = f === total ? 'Nothing gets past your eye.' : 'The rest are marked in the room. Can you see how they hid?';
    list.push(['Hiders found', `${f} of ${total}`]);
    list.push(['Time left', fmt(left)]);
    list.push(['Wrong taps', String(S.misses)]);
    if (f < total) for (const b of G.bots) if (!b.cham.caught) b.reveal = true;
  }
  if (n > (save.stars[key] || 0)) { save.stars[key] = n; persist(); }
  // coins
  let coins = 10 + n * 10;
  if (G.mode === 'hide') coins += (!G.player.caught ? 30 : 0) + Math.floor(S.seekSurvived / 4);
  else coins += S.found * 6 + (S.found === G.bots.length ? 20 : 0);
  if (st.big) coins = Math.round(coins * 1.3);
  coins = Math.min(200, coins);
  save.coins += coins; persist(); renderCoins();
  $('resCoins').innerHTML = `<span class="coin"></span>+${coins} coins`;
  $('resRank').textContent = '';
  const won = G.mode === 'hide' ? !G.player.caught : S.found === G.bots.length;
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
  G.paused = on; show('pause', on); input.cancelAll();
  if (on) sound.play('click');
}

// ---------------------------------------------------------------- update
function update(dt) {
  G.clock += dt;
  fx.update(dt);
  if (tipTimer > 0) { tipTimer -= dt; if (tipTimer <= 0) $('tip').classList.remove('show'); }
  if (scanCool > 0) scanCool = Math.max(0, scanCool - dt);
  $('scanCool').style.transform = `scaleY(${scanCool / (hasUp('scan') ? 8 : 14)})`;

  switch (G.state) {
    case 'menu': updateMenu(dt); return;
    case 'intro': updateIntro(dt); break;
    case 'hide': updateHide(dt); break;
    case 'seek': G.mode === 'hide' ? updateSeekHide(dt) : updateSeekSeek(dt); break;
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
  if (G.phaseT <= 0) {
    G.state = 'hide'; G.phaseT = G.diff.hide; cam.yaw = 0; cam.pitch = 0.42;
    tip('start', isTouch ? 'Walk to a hiding spot with the stick, then tap Paint.' : 'Walk to a hiding spot with WASD, then press E or the Paint button.', 7);
  }
}

let meterT = 0, lastTick = 0;
function updateHide(dt) {
  G.phaseT -= dt;
  updatePlayer(dt);
  for (const b of G.bots) b.update(dt, G);
  for (const s of G.seekers) s.update(dt, {});
  updateCamera(dt, playerFocus());
  // camo meter from the camera's point of view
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
  const t = Math.ceil(G.phaseT);
  $('phaseTime').textContent = fmt(G.phaseT);
  $('phaseLabel').parentElement.classList.toggle('hurry', G.phaseT < 10);
  if (G.phaseT < 10 && t !== lastTick) { lastTick = t; sound.play('tick'); }
  if (G.phaseT <= 0) beginSeekPhase();
}

function setMeter(name, v, cls) {
  $('meterName').textContent = name; $('meterVal').textContent = Math.round(v * 100) + '%';
  $('meterFill').style.width = Math.round(v * 100) + '%';
  $('meter').className = 'meter' + (cls ? ' ' + cls : '');
}

const prevStates = new Map();
function updateSeekHide(dt) {
  G.phaseT -= dt; G.stats.seekSurvived += dt;
  updatePlayer(dt);
  for (const b of G.bots) b.update(dt, G);
  const ctx = { stage: G.stage, hiders: G.hiders, getVis, onCatch, onSpot, rand: G.rand };
  for (const s of G.seekers) {
    s.update(dt, ctx);
    const prev = prevStates.get(s);
    if (s.state === 'investigate' && prev !== 'investigate' && s.target === G.player) sound.play('curious');
    prevStates.set(s, s.state);
  }
  processVision(save.hq ? 2 : 1);
  updateCamera(dt, playerFocus());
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

function updateSeekSeek(dt) {
  G.phaseT -= dt;
  updateRobot(dt);
  for (const b of G.bots) b.cham.update(dt, { frozen: true });
  updateCamera(dt, playerFocus());
  $('phaseTime').textContent = fmt(G.phaseT);
  const t = Math.ceil(G.phaseT);
  $('phaseLabel').parentElement.classList.toggle('hurry', G.phaseT < 10);
  if (G.phaseT < 10 && t !== lastTick) { lastTick = t; sound.play('tick'); }
  if (G.phaseT <= 0) endRound(false);
}

function updateCaught(dt) {
  G.caughtT -= dt; G.stats.seekSurvived += 0;
  for (const s of G.seekers) s.update(dt, { stage: G.stage, hiders: G.hiders, getVis, onCatch, onSpot, rand: G.rand });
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
  if (G.mode === 'seek' && G.state === 'end') {
    for (const b of G.bots) if (b.reveal) {
      const key = 'rev' + b.cham.uid; used.add(key);
      place(label(key, 'bubble q', '!'), b.root.position.clone().add(new THREE.Vector3(0, 1.3, 0)));
    }
  }
  if (G.player && G.state === 'intro') { used.add('you'); place(label('you', 'tag you', '<span>You</span>'), G.player.root.position.clone().add(new THREE.Vector3(0, 1.35, 0))); }
  for (const k of [...labels.keys()]) if (!used.has(k)) dropLabel(k);
}

// ---------------------------------------------------------------- buttons
function bind(id, fn) { $(id).addEventListener('click', (e) => { sound.init(); fn(e); }); }
document.querySelectorAll('.mode').forEach(b => b.addEventListener('click', () => { sound.init(); sound.play('click'); startRound(b.dataset.mode); }));
bind('btnPaint', () => enterPaint());
bind('btnDone', () => exitPaint());
bind('btnPose', () => cyclePose());
bind('btnJump', () => jump());
bind('btnReady', () => { if (G.state === 'hide') { G.phaseT = Math.min(G.phaseT, 0.01); } });
bind('btnScan', () => scan());
bind('btnSnap', () => snap());
bind('btnUndo', () => undo());
bind('btnPause', () => togglePause(true));
bind('btnResume', () => togglePause(false));
bind('btnRestart', () => { togglePause(false); startRound(G.mode); });
bind('btnQuit', () => { togglePause(false); showMenu(); });
bind('btnAgain', () => startRound(G.mode));
bind('btnNext', () => { loadStage(Math.min(STAGES.length - 1, G.stageIdx + 1)); startRound(G.mode); });
bind('btnMenu', () => showMenu());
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
  $('pName').textContent = me ? me.name : online.joinFailed ? 'Offline' : 'Joining';
  $('pAv').textContent = (me ? me.name : 'P').trim().charAt(0).toUpperCase();
  $('pVer').classList.toggle('hidden', !(me && me.verified));
  $('btnBoard').style.display = online.boardOk ? '' : 'none';
}
const anyModal = () => ['nameM', 'boardM', 'shopM', 'how', 'settings'].some(id => $(id).classList.contains('show'));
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
const SHOP_TABS = [['hats', 'Hats'], ['robots', 'Robot colors'], ['power', 'Power-ups']];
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
  } else {
    note = 'Power-ups last forever once you buy them.';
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
    const [kind, k] = b.dataset.buy.split(':');
    const price = kind === 'hat' ? HATS[k].price : kind === 'skin' ? SKINS[k].price : POWERUPS[k].price;
    if (save.coins < price) return;
    save.coins -= price;
    if (kind === 'hat') { save.owned.hats.push(k); save.hat = k; }
    else if (kind === 'skin') { save.owned.skins.push(k); save.robot = k; }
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
document.addEventListener('visibilitychange', () => { if (document.hidden && ['hide', 'seek', 'intro'].includes(G.state)) togglePause(true); });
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
  if (G.debugCam) { camera.position.copy(G.debugCam.pos); camera.lookAt(G.debugCam.look); }
  renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
}
G.step = step; G.camera = camera; G.cam = cam; G.input = input;
G.start = (mode, idx = 0) => { loadStage(idx); startRound(mode); };
G.showMenu = showMenu;
G.enterPaint = enterPaint; G.snap = snap; G.cyclePose = cyclePose; G.beginSeekPhase = beginSeekPhase;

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
  if (!location.search.includes('manual')) requestAnimationFrame(frame);
};
if (document.fonts && document.fonts.ready) Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]).then(boot);
else boot();
