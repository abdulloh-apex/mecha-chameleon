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
export const HAT_COLORS = { cap: '#e94f4f', beanie: '#3e86f5', party: '#ffc93c', tophat: '#2a2733', bunny: '#ffb3c7', crown: '#ffc93c',
  cowboy: '#a86b3c', chef: '#ffffff', viking: '#9aa3ad', wizard: '#6f45c4', pirate: '#1d1a33', halo: '#ffe14d', headphones: '#e94f4f',
  cat: '#ff9ec4', flowers: '#ff7fb0', propeller: '#3e86f5', antlers: '#8a5a33', astro: '#d6f3ff' };

const svg = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;
// Powers are used up: buy them, then tap them during a round (once each per round).
export const POWERS = {
  decoy: { role: 'hide', label: 'Decoy', price: 60, desc: 'Leave a copy of yourself, painted and posed just like you. Seekers check it first.', icon: svg('<circle cx="8" cy="5" r="2.5"/><path d="M5 9h6v6H9.5v6h-3v-6H5z"/><circle cx="17" cy="5" r="2.5" opacity=".45"/><path d="M14 9h6v6h-1.5v6h-3v-6H14z" opacity=".45"/>') },
  smoke: { role: 'hide', label: 'Smoke bomb', price: 50, desc: 'Puff! Seekers lose track of you and you are hidden for 3 seconds to get away.', icon: svg('<circle cx="8" cy="14" r="5"/><circle cx="15" cy="11" r="6"/><circle cx="17" cy="17" r="4"/>') },
  freeze: { role: 'hide', label: 'Freeze ray', price: 70, desc: 'Seekers near you freeze for a few seconds.', icon: svg('<path d="M11 2h2v20h-2zM2 11h20v2H2zM4.9 6.3l1.4-1.4 12.8 12.8-1.4 1.4zM17.7 4.9l1.4 1.4L6.3 19.1l-1.4-1.4z"/>') },
  ghost: { role: 'hide', label: 'Ghost', price: 80, desc: 'For 8 seconds you fade out and can move without being noticed.', icon: svg('<path d="M12 2a7 7 0 0 0-7 7v13l2.5-2 2.5 2 2-2 2 2 2.5-2 2.5 2V9a7 7 0 0 0-7-7zm-2.5 6.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm5 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z"/>') },
  radar: { role: 'hide', label: 'Radar', price: 40, desc: 'See where every seeker is, even through walls, for 15 seconds.', icon: svg('<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 0 1 7 7h-2a5 5 0 0 0-5-5zm0 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"/>') },
  xray: { role: 'seek', label: 'X-ray', price: 70, desc: 'Hiders near you light up through walls for 2 seconds.', icon: svg('<path d="M12 5C6 5 2 12 2 12s4 7 10 7 10-7 10-7-4-7-10-7zm0 3.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z"/>') },
  speed: { role: 'seek', label: 'Rocket boots', price: 40, desc: 'Run super fast for 10 seconds without getting tired.', icon: svg('<path d="M13 2L4 14h6l-2 8 10-13h-6z"/>') },
  heart: { role: 'seek', label: 'Extra heart', price: 50, desc: 'One more heart, so you can miss one more time.', icon: svg('<path d="M12 21s-8-5.3-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.7-8 11-8 11z"/>') },
  clock: { role: 'seek', label: 'Extra time', price: 60, desc: 'Add 20 seconds to the clock.', icon: svg('<path d="M12 3a9 9 0 1 0 .01 0zm1 4v5.2l3.6 2.1-1 1.7L11 13.3V7z"/>') },
  splash: { role: 'seek', label: 'Splash shot', price: 80, desc: 'Your next shot tags every hider close to where it lands.', icon: svg('<circle cx="12" cy="12" r="4"/><circle cx="4" cy="6" r="2"/><circle cx="20" cy="7" r="2.2"/><circle cx="5" cy="18" r="1.8"/><circle cx="19" cy="18" r="2"/>') },
};

// Brush styles paint two colors at once: the color you have and the one you had before.
export const BRUSHES = {
  spray: { label: 'Spray brush', price: 120, desc: 'Speckled paint, great for carpets, wood and stone.', icon: svg('<circle cx="5" cy="6" r="1.5"/><circle cx="11" cy="4" r="1.2"/><circle cx="17" cy="7" r="1.6"/><circle cx="7" cy="12" r="1.3"/><circle cx="14" cy="12" r="1.8"/><circle cx="20" cy="13" r="1.1"/><circle cx="5" cy="18" r="1.6"/><circle cx="12" cy="19" r="1.2"/><circle cx="18" cy="19" r="1.5"/>') },
  stripes: { label: 'Stripe brush', price: 150, desc: 'Paints stripes in your two last colors. Brush size changes the stripe size.', icon: svg('<path d="M3 3h4v18H3zM10 3h4v18h-4zM17 3h4v18h-4z"/>') },
  checker: { label: 'Checker brush', price: 200, desc: 'Paints a checkerboard in your two last colors, for tiled floors and walls.', icon: svg('<path d="M3 3h6v6H3zM15 3h6v6h-6zM9 9h6v6H9zM3 15h6v6H3zM15 15h6v6h-6z"/>') },
  dots: { label: 'Dot brush', price: 150, desc: 'Paints polka dots in your two last colors.', icon: svg('<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="12" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/>') },
};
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
    cam.position.set(0.42, 1.38, 1.55); cam.lookAt(0, 1.2, 0);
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
