// Shop items and their preview pictures.
import * as THREE from 'three';
import { Figure, HATS } from './figure.js';
import { Seeker, SKINS } from './seekers.js';
import { hexToRgb } from './textures.js';

export const POWERUPS = {
  snap: { label: 'Extra snap', desc: 'Take 3 snaps each round instead of 2.', price: 200, icon: '<svg viewBox="0 0 24 24"><path d="M9 4l-1.5 2H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-3.5L15 4zm3 4.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9z"/></svg>' },
  xl: { label: 'Huge brush', desc: 'Adds an extra-large brush size for fast painting.', price: 100, icon: '<svg viewBox="0 0 24 24"><path d="M19.5 3.5c1 1-6.3 9.2-7.8 10.7l-2-2C11.2 10.7 18.5 2.5 19.5 3.5zM8.6 13.3l2 2c-.4 2.6-2.6 4.6-6.6 4.2 1.3-1.1 1-2.6 1.7-4 .6-1.3 1.6-2 2.9-2.2z"/></svg>' },
  quiet: { label: 'Quiet feet', desc: 'Seekers notice you moving a lot less.', price: 350, icon: '<svg viewBox="0 0 24 24"><ellipse cx="8" cy="15" rx="3.5" ry="5"/><ellipse cx="16" cy="9" rx="3.5" ry="5"/></svg>' },
  time: { label: 'Head start', desc: 'Get 10 more seconds to hide and paint.', price: 250, icon: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 .01 0zm1 4v5.2l3.6 2.1-1 1.7L11 13.3V7z"/></svg>' },
  scan: { label: 'Quick scan', desc: 'In Seek mode, Scan recharges in 8 seconds instead of 14.', price: 250, icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 3a9 9 0 0 1 9 9h-2.5A6.5 6.5 0 0 0 12 5.5zM3 12a9 9 0 0 0 9 9v-2.5A6.5 6.5 0 0 1 5.5 12z"/></svg>' },
};
export const HAT_COLORS = { cap: '#e94f4f', beanie: '#3e86f5', party: '#ffc93c', tophat: '#2a2733', bunny: '#ffb3c7', crown: '#ffc93c' };
export { HATS, SKINS };

let thumbs = null;
// Pictures are drawn once with a small separate renderer, then reused.
export function shopThumbs() {
  if (thumbs) return thumbs;
  thumbs = { hats: {}, skins: {} };
  const size = 160;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  let r;
  try { r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true }); }
  catch { return thumbs; }
  r.setPixelRatio(1); r.setSize(size, size, false);
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NeutralToneMapping; r.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#b9b2a6', 2.2));
  const d = new THREE.DirectionalLight('#ffffff', 2.2); d.position.set(2, 3, 4); scene.add(d);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  const fig = new Figure({ name: 'thumb' }); scene.add(fig.root); fig.root.rotation.y = 0.35;
  fig.update(1, { frozen: true });
  for (const name of Object.keys(HATS)) {
    fig.setHat(name);
    for (const p of fig.parts) if (p.region === 'hat') fig.fillPart(p, hexToRgb(HAT_COLORS[name]));
    fig.flush(); fig.root.updateMatrixWorld(true);
    cam.position.set(0.35, 1.32, 1.25); cam.lookAt(0, 1.16, 0);
    r.render(scene, cam); thumbs.hats[name] = canvas.toDataURL();
  }
  scene.remove(fig.root); fig.dispose();
  const s = new Seeker({ controlled: true }); s.setEye('calm'); s.yaw = 0.45; s.animate(0); scene.add(s.root);
  for (const name of Object.keys(SKINS)) {
    s.setSkin(name); s.root.updateMatrixWorld(true);
    cam.position.set(0.7, 1.35, 2.7); cam.lookAt(0, 0.95, 0);
    r.render(scene, cam); thumbs.skins[name] = canvas.toDataURL();
  }
  r.dispose(); if (r.forceContextLoss) r.forceContextLoss();
  return thumbs;
}
