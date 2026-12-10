// Canvas-made textures for the stages. Every texture keeps its pixels so the
// dropper tool can read the exact color under the player's finger.
import * as THREE from 'three';

export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hexToRgb(hex) {
  const n = typeof hex === 'number' ? hex : parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgbToHex([r, g, b]) {
  return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

function makeCanvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function grain(ctx, w, h, amount = 6, seed = 7) {
  if (!amount) return;
  const img = ctx.getImageData(0, 0, w, h); const d = img.data; const r = rng(seed);
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amount;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

function finish(c, { repeat = true } = {}) {
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.userData.w = c.width;
  tex.userData.h = c.height;
  tex.userData.pixels = ctx.getImageData(0, 0, c.width, c.height).data;
  return tex;
}

const _uv = new THREE.Vector2();
// Read the sRGB color of a texture at a uv (geometry uv, before wrapping).
export function sampleTexture(tex, uv, out) {
  _uv.copy(uv);
  tex.updateMatrix();
  tex.transformUv(_uv);
  const { w, h, pixels } = tex.userData;
  if (!pixels) { out[0] = out[1] = out[2] = 255; return out; }
  const x = Math.min(w - 1, Math.max(0, Math.floor(_uv.x * w)));
  const y = Math.min(h - 1, Math.max(0, Math.floor(_uv.y * h)));
  const i = (y * w + x) * 4;
  out[0] = pixels[i]; out[1] = pixels[i + 1]; out[2] = pixels[i + 2];
  return out;
}

// Draws fn at the 9 wrapped offsets so shapes tile seamlessly.
function wrapDraw(size, fn) {
  for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) fn(ox * size, oy * size);
}

export function solid(color, size = 64, g = 5) {
  const c = makeCanvas(size); const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = color; x.fillRect(0, 0, size, size);
  grain(x, size, size, g);
  return finish(c);
}

export function stripes(colors, { dir = 'v', size = 256, g = 5, widths = null } = {}) {
  const c = makeCanvas(size); const x = c.getContext('2d', { willReadFrequently: true });
  const total = widths ? widths.reduce((a, b) => a + b, 0) : colors.length;
  if (dir === 'd') {
    // diagonal bands; period divides the canvas so it tiles
    const p = size / colors.length / 2;
    let k = 0;
    for (let s = -size * 2; s < size * 3; s += p, k++) {
      x.fillStyle = colors[((k % colors.length) + colors.length) % colors.length];
      x.beginPath();
      x.moveTo(s, 0); x.lineTo(s + p, 0); x.lineTo(s + p - size, size); x.lineTo(s - size, size);
      x.closePath(); x.fill();
    }
  } else {
    let pos = 0;
    colors.forEach((col, i) => {
      const w = (widths ? widths[i] : 1) / total * size;
      x.fillStyle = col;
      if (dir === 'v') x.fillRect(Math.floor(pos), 0, Math.ceil(w) + 1, size);
      else x.fillRect(0, Math.floor(pos), size, Math.ceil(w) + 1);
      pos += w;
    });
  }
  grain(x, size, size, g);
  return finish(c);
}

export function checker(a, b, { n = 2, size = 256, g = 5 } = {}) {
  const c = makeCanvas(size); const x = c.getContext('2d', { willReadFrequently: true });
  const s = size / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    x.fillStyle = (i + j) % 2 ? b : a;
    x.fillRect(i * s, j * s, s, s);
  }
  grain(x, size, size, g);
  return finish(c);
}

export function dots(bg, fg, { n = 3, r = 0.16, size = 256, g = 5, offset = true } = {}) {
  const c = makeCanvas(size); const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = bg; x.fillRect(0, 0, size, size);
  const s = size / n; const fgs = Array.isArray(fg) ? fg : [fg];
  let k = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const cx = i * s + s / 2 + (offset && j % 2 ? s / 2 : 0);
    const cy = j * s + s / 2;
    x.fillStyle = fgs[k++ % fgs.length];
    wrapDraw(size, (ox, oy) => { x.beginPath(); x.arc(cx + ox, cy + oy, s * r * 2, 0, Math.PI * 2); x.fill(); });
  }
  grain(x, size, size, g);
  return finish(c);
}

export function bricks(brick, mortar, { rows = 4, cols = 2, size = 256, g = 8, vary = 14, seed = 3 } = {}) {
  const c = makeCanvas(size); const x = c.getContext('2d', { willReadFrequently: true }); const r = rng(seed);
  x.fillStyle = mortar; x.fillRect(0, 0, size, size);
  const bh = size / rows, bw = size / cols, m = 5;
  const base = hexToRgb(brick);
  for (let j = 0; j < rows; j++) {
    const off = j % 2 ? bw / 2 : 0;
    for (let i = -1; i <= cols; i++) {
      const v = (r() - 0.5) * vary;
      x.fillStyle = rgbToHex(base.map(ch => ch + v));
      const bx = i * bw + off;
      x.beginPath();
      x.roundRect(bx + m / 2, j * bh + m / 2, bw - m, bh - m, 4);
      x.fill();
    }
  }
  grain(x, size, size, g);
  return finish(c);
}

export function planks(colors, { n = 4, size = 256, g = 6, seed = 5 } = {}) {
  const c = makeCanvas(size); const x = c.getContext('2d', { willReadFrequently: true }); const r = rng(seed);
  const h = size / n;
  for (let j = 0; j < n; j++) {
    x.fillStyle = colors[j % colors.length];
    x.fillRect(0, j * h, size, h);
    // soft grain lines
    x.strokeStyle = 'rgba(90,50,20,0.10)'; x.lineWidth = 2;
    for (let k = 0; k < 4; k++) {
      const yy = j * h + h * (0.2 + r() * 0.6);
      x.beginPath(); x.moveTo(0, yy);
      for (let xx = 0; xx <= size; xx += 32) x.lineTo(xx, yy + Math.sin(xx / 40 + k) * 2);
      x.stroke();
    }
    x.fillStyle = 'rgba(70,40,15,0.35)';
    x.fillRect(0, j * h, size, 2);
    const seam = Math.floor(r() * size);
    x.fillRect(seam, j * h, 2, h);
  }
  grain(x, size, size, g);
  return finish(c);
}

export function splatter(bg, colors, { count = 26, size = 256, g = 5, seed = 9, scale = 1 } = {}) {
  const c = makeCanvas(size); const x = c.getContext('2d', { willReadFrequently: true }); const r = rng(seed);
  x.fillStyle = bg; x.fillRect(0, 0, size, size);
  for (let i = 0; i < count; i++) {
    const cx = r() * size, cy = r() * size;
    const rad = (4 + r() * 16) * scale;
    x.fillStyle = colors[Math.floor(r() * colors.length)];
    const drops = 3 + Math.floor(r() * 6);
    const pts = [];
    for (let k = 0; k < drops; k++) pts.push([cx + (r() - 0.5) * rad * 3, cy + (r() - 0.5) * rad * 3, rad * (0.15 + r() * 0.35)]);
    wrapDraw(size, (ox, oy) => {
      x.beginPath(); x.arc(cx + ox, cy + oy, rad, 0, Math.PI * 2); x.fill();
      for (const [px, py, pr] of pts) { x.beginPath(); x.arc(px + ox, py + oy, pr, 0, Math.PI * 2); x.fill(); }
    });
  }
  grain(x, size, size, g);
  return finish(c);
}

export function chevron(a, b, { n = 4, size = 256, g = 5 } = {}) {
  const c = makeCanvas(size); const x = c.getContext('2d', { willReadFrequently: true });
  const img = x.createImageData(size, size); const d = img.data;
  const A = hexToRgb(a), B = hexToRgb(b); const p = size / n;
  for (let yy = 0; yy < size; yy++) for (let xx = 0; xx < size; xx++) {
    const v = yy + Math.abs((xx % p) - p / 2);
    const col = Math.floor(v / (p / 2)) % 2 ? B : A;
    const i = (yy * size + xx) * 4;
    d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  grain(x, size, size, g);
  return finish(c);
}

export function waves(colors, { n = 2, amp = 10, size = 256, g = 5 } = {}) {
  const c = makeCanvas(size); const x = c.getContext('2d', { willReadFrequently: true });
  const img = x.createImageData(size, size); const d = img.data;
  const cols = colors.map(hexToRgb); const bw = size / cols.length / n;
  for (let yy = 0; yy < size; yy++) for (let xx = 0; xx < size; xx++) {
    const v = yy + Math.sin(xx / size * Math.PI * 2 * 2) * amp;
    const col = cols[((Math.floor(v / bw) % cols.length) + cols.length) % cols.length];
    const i = (yy * size + xx) * 4;
    d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  grain(x, size, size, g);
  return finish(c);
}

export function tiles(colors, grout, { n = 4, size = 256, g = 5, seed = 4, gap = 6, radius = 6 } = {}) {
  const c = makeCanvas(size); const x = c.getContext('2d', { willReadFrequently: true }); const r = rng(seed);
  x.fillStyle = grout; x.fillRect(0, 0, size, size);
  const s = size / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    x.fillStyle = colors[Math.floor(r() * colors.length)];
    x.beginPath(); x.roundRect(i * s + gap / 2, j * s + gap / 2, s - gap, s - gap, radius); x.fill();
  }
  grain(x, size, size, g);
  return finish(c);
}

export function confetti(bg, colors, { count = 60, size = 256, g = 4, seed = 11 } = {}) {
  const c = makeCanvas(size); const x = c.getContext('2d', { willReadFrequently: true }); const r = rng(seed);
  x.fillStyle = bg; x.fillRect(0, 0, size, size);
  for (let i = 0; i < count; i++) {
    const cx = r() * size, cy = r() * size, a = r() * Math.PI, w = 6 + r() * 8, h = 3 + r() * 3;
    x.fillStyle = colors[Math.floor(r() * colors.length)];
    wrapDraw(size, (ox, oy) => {
      x.save(); x.translate(cx + ox, cy + oy); x.rotate(a); x.beginPath(); x.roundRect(-w / 2, -h / 2, w, h, 2); x.fill(); x.restore();
    });
  }
  grain(x, size, size, g);
  return finish(c);
}

export function books(colors, { size = 256, g = 5, seed = 21, back = '#3a2a22' } = {}) {
  const c = makeCanvas(size); const x = c.getContext('2d', { willReadFrequently: true }); const r = rng(seed);
  x.fillStyle = back; x.fillRect(0, 0, size, size);
  let pos = 0;
  while (pos < size) {
    let w = 14 + Math.floor(r() * 18);
    if (pos + w > size) w = size - pos;
    const h = size * (0.7 + r() * 0.3);
    const col = colors[Math.floor(r() * colors.length)];
    x.fillStyle = col;
    x.fillRect(pos + 1, size - h, w - 2, h);
    x.fillStyle = 'rgba(255,255,255,0.55)';
    x.fillRect(pos + 3, size - h + h * 0.18, w - 6, 3);
    x.fillRect(pos + 3, size - h + h * 0.78, w - 6, 3);
    pos += w;
  }
  grain(x, size, size, g);
  return finish(c);
}

export function art(palette, { seed = 1, size = 256, bg = null } = {}) {
  const c = makeCanvas(size); const x = c.getContext('2d', { willReadFrequently: true }); const r = rng(seed);
  x.fillStyle = bg || palette[0]; x.fillRect(0, 0, size, size);
  const pick = () => palette[1 + Math.floor(r() * (palette.length - 1))];
  for (let i = 0; i < 7; i++) {
    x.fillStyle = pick();
    const t = r(); const cx = r() * size, cy = r() * size, s = 30 + r() * 90;
    x.beginPath();
    if (t < 0.4) x.arc(cx, cy, s / 2, 0, Math.PI * 2);
    else if (t < 0.7) { x.moveTo(cx, cy - s / 2); x.lineTo(cx + s / 2, cy + s / 2); x.lineTo(cx - s / 2, cy + s / 2); x.closePath(); }
    else x.roundRect(cx - s / 2, cy - s / 3, s, s * 0.66, 10);
    x.fill();
  }
  x.strokeStyle = pick(); x.lineWidth = 10; x.lineCap = 'round';
  x.beginPath(); x.moveTo(20, size * 0.8);
  for (let xx = 20; xx < size - 20; xx += 20) x.lineTo(xx, size * 0.8 + Math.sin(xx / 18) * 14);
  x.stroke();
  grain(x, size, size, 5, seed);
  return finish(c, { repeat: false });
}

export function spiral(colors, { size = 256, arms = 6, g = 4 } = {}) {
  const c = makeCanvas(size); const x = c.getContext('2d', { willReadFrequently: true });
  const img = x.createImageData(size, size); const d = img.data;
  const cols = colors.map(hexToRgb); const h = size / 2;
  for (let yy = 0; yy < size; yy++) for (let xx = 0; xx < size; xx++) {
    const dx = xx - h, dy = yy - h; const rr = Math.sqrt(dx * dx + dy * dy) / h; const a = Math.atan2(dy, dx);
    const v = (a / (Math.PI * 2) * arms + rr * 3);
    const col = cols[((Math.floor(v) % cols.length) + cols.length) % cols.length];
    const i = (yy * size + xx) * 4;
    d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  grain(x, size, size, g);
  return finish(c, { repeat: false });
}

export function pegboard(bg, hole, { n = 8, size = 256, g = 5 } = {}) {
  return dots(bg, hole, { n, r: 0.06, size, g, offset: false });
}

// Soft round sprite for particles and blob shadows
export function softDot(size = 64) {
  const c = makeCanvas(size); const x = c.getContext('2d', { willReadFrequently: true });
  const grd = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.55, 'rgba(255,255,255,0.9)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = grd; x.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  return t;
}
