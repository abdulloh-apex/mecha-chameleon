// Furniture and props, sized for the 1.2 m tall figures.
// Every function builds in local coordinates: front faces +z.
// Usage: P.sofa(s, x, z, rot, { ...options })
import * as THREE from 'three';
import * as T from './textures.js';

const wood = '#b98552', darkWood = '#7a5232', white = '#f4f2ee', metal = '#9aa3ad', black = '#2a2733';

// ---------- living room ----------
export function sofa(s, x, z, rot, { w = 1.9, d = 0.72, color = '#5f7fb8', cushion = null, pillows = ['#ffc93c', '#ff7f6e'] } = {}) {
  s.at(x, z, rot, () => {
    s.box({ w, h: 0.26, d, color, round: 0.05, collide: false });
    s.box({ z: 0.06, y: 0.26, w: w - 0.34, h: 0.1, d: d - 0.2, color: cushion || color, round: 0.04, collide: false });
    s.box({ z: -d / 2 + 0.11, y: 0.26, w, h: 0.36, d: 0.22, color, round: 0.07, collide: false });
    s.box({ x: -(w / 2 - 0.1), y: 0.26, w: 0.2, h: 0.16, d, color, round: 0.06, collide: false });
    s.box({ x: w / 2 - 0.1, y: 0.26, w: 0.2, h: 0.16, d, color, round: 0.06, collide: false });
    pillows.forEach((c, i) => s.box({ x: (i ? 1 : -1) * (w / 2 - 0.42), z: -d / 2 + 0.3, y: 0.36, w: 0.34, h: 0.28, d: 0.1, color: c, round: 0.05, collide: false, cast: false }));
    s.collider(-w / 2, 0, -d / 2, w / 2, 0.36, d / 2, { hideTop: true });
    s.collider(-w / 2, 0.36, -d / 2, w / 2, 0.62, -d / 2 + 0.22);
  });
}

export function armchair(s, x, z, rot, { color = '#e07a5f' } = {}) { sofa(s, x, z, rot, { w: 0.95, color, pillows: [] }); }

export function coffeeTable(s, x, z, rot, { w = 1.1, d = 0.6, h = 0.3, color = wood, top = null } = {}) {
  s.at(x, z, rot, () => {
    s.box({ y: h - 0.05, w, h: 0.05, d, color: top || color, round: 0.02, collide: false });
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s.box({ x: lx * (w / 2 - 0.06), z: lz * (d / 2 - 0.06), w: 0.05, h: h - 0.05, d: 0.05, color, collide: false });
    s.collider(-w / 2, 0, -d / 2, w / 2, h, d / 2, { hideTop: true });
  });
}

export function rug(s, x, z, rot, { w = 3, d = 2, tex, tile = 0, color = '#ffffff' } = {}) {
  s.at(x, z, rot, () => s.box({ w, h: 0.015, d, tex, tile, color, collide: false, cast: false }));
}

export function tv(s, x, z, rot, { w = 1.5 } = {}) {
  s.at(x, z, rot, () => {
    s.box({ w, h: 0.34, d: 0.42, tex: s.tex('cab-dark', () => T.cabinets('#5b4636', { handle: '#d8c3a5' })), tile: 0.68, hideTop: false });
    s.box({ y: 0.36, z: -0.08, w: w * 0.82, h: 0.5, d: 0.05, color: black, collide: false });
    s.box({ y: 0.39, z: -0.05, w: w * 0.78, h: 0.44, d: 0.01, tex: s.tex('screen', () => T.screen()), tile: 0, collide: false, cast: false });
    s.box({ y: 0.34, z: -0.08, w: 0.2, h: 0.03, d: 0.15, color: black, collide: false });
    s.collider(-w * 0.41, 0.34, -0.12, w * 0.41, 0.86, -0.03);
  });
}

export function bookshelf(s, x, z, rot, { w = 1.6, h = 1.7, d = 0.38, color = wood, booksTex = null } = {}) {
  const books = booksTex || s.tex('books', () => T.books(['#e94f4f', '#ffb938', '#3e86f5', '#45c48b', '#9a6cf0', '#ff7fb0', '#fdfdfd', '#2d3a6b']));
  s.at(x, z, rot, () => {
    const t = 0.05; const rows = Math.max(2, Math.round(h / 0.42)); const rowH = (h - t) / rows;
    s.box({ z: -d / 2 + t / 2, w, h, d: t, color, collide: false });
    s.box({ x: -w / 2 + t / 2, w: t, h, d, color, collide: false });
    s.box({ x: w / 2 - t / 2, w: t, h, d, color, collide: false });
    for (let i = 0; i <= rows; i++) s.box({ y: i * rowH, w, h: t, d, color, collide: false });
    for (let i = 0; i < rows; i++) s.box({ z: 0.01, y: i * rowH + t, w: w - 2 * t - 0.02, h: rowH - t - 0.04, d: d - t - 0.08, tex: books, tile: 1.1, collide: false, cast: false });
    s.collider(-w / 2, 0, -d / 2, w / 2, h, d / 2);
  });
}

export function plant(s, x, z, { pot = '#e07a4f', leaf = '#4cb963', leaf2 = '#2f9e57', big = 0.7 } = {}) {
  s.cyl({ x, z, r: 0.22 * big, rTop: 0.28 * big, h: 0.42 * big, color: pot });
  s.sphere({ x, z, y: 0.32 * big, r: 0.34 * big, color: leaf, collide: false });
  s.sphere({ x: x + 0.2 * big, z: z + 0.12 * big, y: 0.6 * big, r: 0.28 * big, color: leaf2, collide: false });
  s.sphere({ x: x - 0.16 * big, z: z - 0.16 * big, y: 0.72 * big, r: 0.25 * big, color: leaf, collide: false });
}

export function floorLamp(s, x, z, { shade = '#fff1c9', pole = black } = {}) {
  s.cyl({ x, z, r: 0.16, h: 0.03, color: pole, collide: false });
  s.cyl({ x, z, r: 0.02, h: 1.25, color: pole, collide: false });
  s.cyl({ x, z, y: 1.15, r: 0.22, rTop: 0.14, h: 0.26, color: shade, collide: false });
  s.circle(x, z, 0.1, 0, 1.4);
}

export function sideTable(s, x, z, { color = wood, lamp = true } = {}) {
  s.cyl({ x, z, y: 0.42, r: 0.24, h: 0.04, color });
  s.cyl({ x, z, r: 0.04, h: 0.42, color, collide: false });
  if (lamp) { s.cyl({ x, z, y: 0.46, r: 0.06, h: 0.2, color: white, collide: false }); s.cyl({ x, z, y: 0.64, r: 0.15, rTop: 0.1, h: 0.16, color: '#ffe7a3', collide: false }); }
  s.circle(x, z, 0.22, 0, 0.46);
}

export function fireplace(s, x, z, rot, { w = 1.5 } = {}) {
  s.at(x, z, rot, () => {
    s.box({ w, h: 1.0, d: 0.4, tex: s.tex('brick-red', () => T.bricks('#b5543f', '#e3d3c4', { seed: 3 })), tile: 0.8 });
    s.box({ z: 0.17, y: 0.1, w: w * 0.5, h: 0.5, d: 0.08, color: '#1b1820', collide: false, cast: false });
    s.box({ y: 1.0, w: w + 0.2, h: 0.08, d: 0.5, color: darkWood, collide: false });
    s.cyl({ x: -0.15, z: 0.1, y: 0.1, r: 0.05, h: 0.4, axis: 'x', color: '#6b4a2b', collide: false });
    s.cyl({ x: 0.12, z: 0.12, y: 0.1, r: 0.05, h: 0.35, axis: 'x', color: '#7d5733', collide: false });
  });
}

export function piano(s, x, z, rot) {
  s.at(x, z, rot, () => {
    s.box({ w: 1.3, h: 0.95, d: 0.4, color: '#1f1b24', round: 0.03 });
    s.box({ z: 0.27, y: 0.52, w: 1.2, h: 0.05, d: 0.18, color: '#f7f7f7', collide: false });
    s.box({ z: 0.5, w: 0.7, h: 0.34, d: 0.3, color: '#1f1b24', round: 0.03, hideTop: false });
  });
}

// ---------- kitchen and dining ----------
export function kitchenRun(s, x, z, rot, { len = 4, d = 0.5, h = 0.62, color = '#ffffff', top = null, upper = true, sink = null, stove = null } = {}) {
  const cab = s.tex('cab-' + color, () => T.cabinets(color));
  const topTex = top || s.tex('marble', () => T.marble());
  s.at(x, z, rot, () => {
    s.box({ z: -d / 2 + d / 2, w: len, h, d, tex: cab, tile: 0.62, hideTop: true });
    s.box({ y: h, w: len + 0.04, h: 0.05, d: d + 0.04, tex: topTex, tile: 1.2, collide: false });
    if (upper) s.box({ z: -d / 2 + 0.16, y: 1.12, w: len, h: 0.48, d: 0.3, tex: cab, tile: 0.62, collide: true });
    if (sink != null) {
      s.box({ x: sink, y: h + 0.02, w: 0.55, h: 0.035, d: 0.34, color: '#b8c4cc', collide: false, cast: false });
      s.cyl({ x: sink, z: -d / 2 + 0.08, y: h + 0.05, r: 0.025, h: 0.25, color: metal, collide: false });
      s.cyl({ x: sink, z: -d / 2 + 0.16, y: h + 0.27, r: 0.02, h: 0.16, axis: 'z', color: metal, collide: false });
    }
    if (stove != null) {
      s.box({ x: stove, y: h + 0.05, w: 0.6, h: 0.01, d: d - 0.04, color: black, collide: false, cast: false });
      for (const [bx, bz] of [[-0.14, -0.1], [0.14, -0.1], [-0.14, 0.1], [0.14, 0.1]]) s.cyl({ x: stove + bx, z: bz, y: h + 0.06, r: 0.08, h: 0.005, color: '#555', collide: false, cast: false });
      s.box({ x: stove, z: d / 2 + 0.005, y: 0.08, w: 0.58, h: 0.42, d: 0.01, color: '#3a3a40', collide: false, cast: false });
      if (upper) s.box({ x: stove, z: -d / 2 + 0.2, y: 1.0, w: 0.62, h: 0.12, d: 0.36, color: metal, collide: false });
    }
  });
}

export function fridge(s, x, z, rot, { color = '#e9eef2' } = {}) {
  s.at(x, z, rot, () => {
    s.box({ w: 0.62, h: 1.45, d: 0.55, color, round: 0.04 });
    s.box({ z: 0.28, y: 0.95, w: 0.6, h: 0.01, d: 0.01, color: '#b9c2c9', collide: false, cast: false });
    s.box({ x: 0.22, z: 0.29, y: 0.45, w: 0.03, h: 0.35, d: 0.03, color: metal, collide: false, cast: false });
    s.box({ x: 0.22, z: 0.29, y: 1.05, w: 0.03, h: 0.25, d: 0.03, color: metal, collide: false, cast: false });
  });
}

export function chair(s, x, z, rot, { color = wood, seat = null } = {}) {
  s.at(x, z, rot, () => {
    s.box({ y: 0.3, w: 0.38, h: 0.04, d: 0.38, color: seat || color, collide: false });
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s.box({ x: lx * 0.16, z: lz * 0.16, w: 0.035, h: 0.3, d: 0.035, color, collide: false });
    s.box({ z: -0.17, y: 0.34, w: 0.38, h: 0.34, d: 0.035, color, collide: false });
    s.collider(-0.19, 0, -0.19, 0.19, 0.34, 0.19);
    s.collider(-0.19, 0.34, -0.19, 0.19, 0.68, -0.15);
  });
}

export function diningSet(s, x, z, rot, { w = 1.7, d = 0.85, color = wood, chairColor = null, top = null } = {}) {
  s.at(x, z, rot, () => {
    coffeeTable(s, 0, 0, 0, { w, d, h: 0.52, color, top });
    const cc = chairColor || color; const n = Math.max(1, Math.round(w / 0.75));
    for (let i = 0; i < n; i++) {
      const cx = (i - (n - 1) / 2) * (w / n);
      chair(s, cx, -d / 2 - 0.3, 0, { color: cc });
      chair(s, cx, d / 2 + 0.3, 2, { color: cc });
    }
    chair(s, -w / 2 - 0.3, 0, 1, { color: cc });
    chair(s, w / 2 + 0.3, 0, 3, { color: cc });
  });
}

export function stool(s, x, z, { color = '#e94f4f' } = {}) {
  s.cyl({ x, z, y: 0.42, r: 0.15, h: 0.05, color, collide: false });
  s.cyl({ x, z, r: 0.025, h: 0.42, color: metal, collide: false });
  s.cyl({ x, z, r: 0.12, h: 0.02, color: metal, collide: false });
  s.circle(x, z, 0.14, 0, 0.47);
}

export function island(s, x, z, rot, { w = 2.2, d = 0.75, color = '#4f7b8f', stools = '#ffc93c' } = {}) {
  s.at(x, z, rot, () => {
    s.box({ w, h: 0.62, d, tex: s.tex('cab-' + color, () => T.cabinets(color)), tile: 0.62, hideTop: true });
    s.box({ y: 0.62, z: 0.08, w: w + 0.1, h: 0.05, d: d + 0.25, tex: s.tex('marble', () => T.marble()), tile: 1.2, collide: false });
    const n = Math.max(2, Math.round(w / 0.7));
    if (stools) for (let i = 0; i < n; i++) stool(s, (i - (n - 1) / 2) * (w / n), d / 2 + 0.45, { color: stools });
    s.sphere({ x: 0.3, z: 0, y: 0.67, r: 0.16, sy: 0.5, color: '#f2f2f2', collide: false });
    s.sphere({ x: 0.26, z: 0.03, y: 0.72, r: 0.06, color: '#e94f4f', collide: false });
    s.sphere({ x: 0.36, z: -0.03, y: 0.72, r: 0.06, color: '#ffc93c', collide: false });
  });
}

// ---------- bedroom ----------
export function bed(s, x, z, rot, { w = 1.3, l = 1.85, frame = wood, blanket = null, pillow = '#ffffff', sheet = '#ffffff', head = true } = {}) {
  s.at(x, z, rot, () => {
    s.box({ z: 0, w, h: 0.2, d: l, color: frame, round: 0.03, collide: false });
    s.box({ y: 0.2, w: w - 0.06, h: 0.14, d: l - 0.06, color: sheet, round: 0.05, collide: false });
    s.box({ y: 0.33, z: l * 0.17, w: w + 0.02, h: 0.06, d: l * 0.66, tex: blanket, color: blanket ? '#ffffff' : '#7aa7e0', tile: 0.9, collide: false });
    const np = w > 1 ? 2 : 1;
    for (let i = 0; i < np; i++) s.box({ x: np === 1 ? 0 : (i ? 1 : -1) * w * 0.24, z: -l / 2 + 0.22, y: 0.34, w: np === 1 ? w * 0.7 : w * 0.42, h: 0.12, d: 0.3, color: pillow, round: 0.06, collide: false });
    if (head) s.box({ z: -l / 2 + 0.04, w, h: 0.78, d: 0.08, color: frame, round: 0.03 });
    s.collider(-w / 2, 0, -l / 2, w / 2, 0.39, l / 2, { hideTop: true });
  });
}

export function nightstand(s, x, z, rot, { color = wood, lamp = '#ffe7a3' } = {}) {
  s.at(x, z, rot, () => {
    s.box({ w: 0.42, h: 0.4, d: 0.36, tex: s.tex('cab-' + color, () => T.cabinets(color)), tile: 0.84 });
    if (lamp) { s.cyl({ y: 0.4, r: 0.05, h: 0.18, color: white, collide: false }); s.cyl({ y: 0.56, r: 0.13, rTop: 0.09, h: 0.14, color: lamp, collide: false }); }
  });
}

export function wardrobe(s, x, z, rot, { w = 1.1, h = 1.55, d = 0.5, color = '#d8c3a5' } = {}) {
  s.at(x, z, rot, () => {
    s.box({ w, h, d, tex: s.tex('cab-' + color, () => T.cabinets(color)), tile: Math.min(w, 1.2) });
    s.box({ y: h, w: w + 0.06, h: 0.05, d: d + 0.04, color: darkWood, collide: false });
  });
}

export function dresser(s, x, z, rot, { w = 1.0, h = 0.7, d = 0.42, color = '#ffffff', mirror = true } = {}) {
  s.at(x, z, rot, () => {
    s.box({ w, h, d, tex: s.tex('cab-' + color, () => T.cabinets(color)), tile: 0.5, hideTop: true });
    if (mirror) { s.box({ z: -d / 2 + 0.02, y: h + 0.1, w: w * 0.6, h: 0.65, d: 0.03, color: '#d6e6ef', collide: false }); s.box({ z: -d / 2 + 0.005, y: h + 0.07, w: w * 0.64, h: 0.71, d: 0.02, color: darkWood, collide: false }); }
  });
}

export function desk(s, x, z, rot, { w = 1.1, d = 0.55, h = 0.55, color = '#ffffff', legs = metal, computer = true } = {}) {
  s.at(x, z, rot, () => {
    s.box({ y: h - 0.04, w, h: 0.04, d, color, collide: false });
    for (const sx of [-1, 1]) s.box({ x: sx * (w / 2 - 0.03), w: 0.04, h: h - 0.04, d: d - 0.05, color: legs, collide: false });
    s.collider(-w / 2, h - 0.06, -d / 2, w / 2, h, d / 2, { hideTop: true });
    for (const sx of [-1, 1]) s.collider(sx * (w / 2 - 0.03) - 0.02, 0, -d / 2, sx * (w / 2 - 0.03) + 0.02, h, d / 2);
    if (computer) {
      s.box({ z: -0.1, y: h, w: 0.08, h: 0.02, d: 0.12, color: black, collide: false });
      s.box({ z: -0.12, y: h + 0.02, w: 0.04, h: 0.12, d: 0.04, color: black, collide: false });
      s.box({ z: -0.12, y: h + 0.13, w: 0.5, h: 0.3, d: 0.03, color: black, collide: false });
      s.box({ z: -0.1, y: h + 0.15, w: 0.46, h: 0.26, d: 0.005, tex: s.tex('screen', () => T.screen()), tile: 0, collide: false, cast: false });
      s.box({ z: 0.1, y: h, w: 0.36, h: 0.015, d: 0.12, color: '#dddddd', collide: false, cast: false });
    }
  });
}

// ---------- bathroom ----------
export function bathtub(s, x, z, rot, { l = 1.45, w = 0.68, color = '#ffffff' } = {}) {
  s.at(x, z, rot, () => {
    const t = 0.07, h = 0.42;
    s.box({ w: l, h: 0.1, d: w, color, collide: false });
    s.box({ z: -w / 2 + t / 2, y: 0, w: l, h, d: t, color, round: 0.03 });
    s.box({ z: w / 2 - t / 2, y: 0, w: l, h, d: t, color, round: 0.03 });
    s.box({ x: -l / 2 + t / 2, w: t, h, d: w - 2 * t, color, round: 0.03 });
    s.box({ x: l / 2 - t / 2, w: t, h, d: w - 2 * t, color, round: 0.03 });
    s.collider(-l / 2 + t, 0, -w / 2 + t, l / 2 - t, 0.1, w / 2 - t);
    s.cyl({ x: -l / 2 + 0.1, z: 0, y: h, r: 0.02, h: 0.25, color: metal, collide: false });
    s.sphere({ x: 0.3, z: 0.05, y: 0.1, r: 0.06, color: '#ffd23f', collide: false });
  });
}

export function toilet(s, x, z, rot) {
  s.at(x, z, rot, () => {
    s.cyl({ z: 0.05, r: 0.13, rTop: 0.16, h: 0.26, color: white, collide: false });
    s.cyl({ z: 0.06, y: 0.26, r: 0.18, h: 0.04, color: white, collide: false });
    s.box({ z: -0.15, y: 0.26, w: 0.36, h: 0.32, d: 0.14, color: white, round: 0.03, collide: false });
    s.collider(-0.19, 0, -0.22, 0.19, 0.3, 0.24);
    s.collider(-0.19, 0.3, -0.22, 0.19, 0.58, -0.08);
  });
}

export function bathSink(s, x, z, rot, { mirror = true } = {}) {
  s.at(x, z, rot, () => {
    s.cyl({ r: 0.07, h: 0.55, color: white, collide: false });
    s.box({ y: 0.55, w: 0.55, h: 0.12, d: 0.4, color: white, round: 0.04, collide: false });
    s.box({ y: 0.66, w: 0.4, h: 0.01, d: 0.26, color: '#b8c4cc', collide: false, cast: false });
    s.cyl({ z: -0.15, y: 0.67, r: 0.02, h: 0.14, color: metal, collide: false });
    if (mirror) { s.box({ z: -0.2, y: 0.95, w: 0.55, h: 0.6, d: 0.03, color: '#cfe3ee', collide: false }); s.box({ z: -0.215, y: 0.92, w: 0.61, h: 0.66, d: 0.02, color: '#ffffff', collide: false }); }
    s.collider(-0.28, 0, -0.2, 0.28, 0.67, 0.2);
  });
}

export function washer(s, x, z, rot) {
  s.at(x, z, rot, () => {
    s.box({ w: 0.56, h: 0.62, d: 0.5, color: white, round: 0.03 });
    s.cyl({ z: 0.25, y: 0.2, r: 0.17, h: 0.03, axis: 'z', color: '#9fb6c4', collide: false });
  });
}

export function towels(s, x, z, rot, { colors = ['#ff9ec4', '#8ee6cf', '#ffe27a'] } = {}) {
  s.at(x, z, rot, () => {
    s.cyl({ y: 0.95, z: 0.06, r: 0.015, h: colors.length * 0.36, axis: 'x', color: metal, collide: false });
    colors.forEach((c, i) => s.box({ x: (i - (colors.length - 1) / 2) * 0.36, z: 0.07, y: 0.45, w: 0.3, h: 0.5, d: 0.04, color: c, collide: false }));
  });
}

// ---------- kids room ----------
export function tent(s, x, z, rot, { color = '#ff9ec4', stripe = '#ffffff' } = {}) {
  s.at(x, z, rot, () => {
    s.cone({ r: 0.75, h: 1.5, color, seg: 6 });
    s.cone({ y: 1.45, r: 0.07, h: 0.25, color: stripe, seg: 6 });
    s.circle(0, 0, 0.55, 0, 1.4);
  });
}

export function blocks(s, x, z, { n = 4, seed = 1, size = 0.35 } = {}) {
  const cols = ['#e94f4f', '#ffc93c', '#3e86f5', '#45c48b', '#9a6cf0'];
  for (let i = 0; i < n; i++) {
    const yy = i < 2 ? 0 : (i - 1) * size;
    s.box({ x: x + (i % 2) * size * 1.1 - (i >= 2 ? size * 0.5 : 0), z, y: i < 2 ? 0 : size * (i - 1), w: size, h: size, d: size, color: cols[(i + seed) % 5], round: 0.04, hideTop: false });
    void yy;
  }
}

export function toyChest(s, x, z, rot, { color = '#3e86f5' } = {}) {
  s.at(x, z, rot, () => {
    s.box({ w: 0.9, h: 0.48, d: 0.5, tex: s.tex('chest-' + color, () => T.stripes([color, '#ffffff'], { dir: 'h' })), tile: 0.5 });
    s.box({ y: 0.48, w: 0.95, h: 0.07, d: 0.55, color: '#ffc93c', round: 0.03, collide: false });
  });
}

export function beanbag(s, x, z, { color = '#ffc93c' } = {}) { s.sphere({ x, z, r: 0.45, sx: 1.2, sy: 0.6, sz: 1.1, color }); }

// ---------- walls: windows, frames, boards ----------
// A window on the wall face behind (x,z), facing +z locally.
export function windowW(s, x, z, rot, { y = 0.85, w = 1.2, h = 1.0, curtain = '#f4d6a0', frame = '#ffffff', shaft = true } = {}) {
  s.at(x, z, rot, () => {
    s.box({ z: 0.01, y, w, h, d: 0.02, tex: s.tex('sky', () => T.skyWindow()), tile: 0, collide: false, cast: false });
    s.box({ z: 0.03, y: y + h / 2 - 0.02, w, h: 0.04, d: 0.03, color: frame, collide: false, cast: false });
    s.box({ z: 0.03, y: y - 0.02, w, h: 0.04, d: 0.03, color: frame, collide: false, cast: false });
    s.box({ z: 0.03, y: y + h - 0.02, w, h: 0.04, d: 0.03, color: frame, collide: false, cast: false });
    s.box({ x: -w / 2, z: 0.03, y: y - 0.02, w: 0.05, h: h + 0.04, d: 0.03, color: frame, collide: false, cast: false });
    s.box({ x: w / 2, z: 0.03, y: y - 0.02, w: 0.05, h: h + 0.04, d: 0.03, color: frame, collide: false, cast: false });
    s.box({ z: 0.06, y: y - 0.06, w: w + 0.15, h: 0.04, d: 0.12, color: frame, collide: false });
    if (curtain) for (const sx of [-1, 1]) s.box({ x: sx * (w / 2 + 0.12), z: 0.08, y: y - 0.25, w: 0.3, h: h + 0.45, d: 0.06, color: curtain, collide: false });
    if (shaft) s.shaft({ y, w: w * 0.92, h: h * 0.9 });
  });
}

export function frameArt(s, x, z, rot, { y = 1.0, w = 0.8, h = 0.6, seed = 1, palette = null, frame = '#2a2733' } = {}) {
  const pal = palette || ['#fff4d6', '#e94f4f', '#3e86f5', '#ffc93c', '#45c48b'];
  s.at(x, z, rot, () => {
    s.box({ z: 0.015, y: y - 0.04, w: w + 0.08, h: h + 0.08, d: 0.03, color: frame, collide: false, cast: false });
    s.box({ z: 0.035, y, w, h, d: 0.01, tex: s.tex('art' + seed + pal.join(), () => T.art(pal, { seed })), tile: 0, collide: false, cast: false });
  });
}

export function board(s, x, z, rot, { y = 0.7, w = 2.2, h = 0.9, tex, frame = '#c9a57a' } = {}) {
  s.at(x, z, rot, () => {
    s.box({ z: 0.02, y: y - 0.05, w: w + 0.1, h: h + 0.1, d: 0.04, color: frame, collide: false, cast: false });
    s.box({ z: 0.045, y, w, h, d: 0.01, tex, tile: 0, collide: false, cast: false });
  });
}

// ---------- school ----------
export function lockers(s, x, z, rot, { n = 6, color = '#3e86f5', h = 1.45 } = {}) {
  s.at(x, z, rot, () => {
    s.box({ w: n * 0.42, h, d: 0.4, tex: s.tex('locker-' + color, () => T.lockers(color)), tile: 0.84 });
    s.box({ y: h, w: n * 0.42 + 0.02, h: 0.04, d: 0.42, color: '#2a2733', collide: false });
  });
}

export function schoolDesk(s, x, z, rot, { color = '#d8b27c', seat = '#e94f4f' } = {}) {
  s.at(x, z, rot, () => {
    desk(s, 0, 0, 0, { w: 0.62, d: 0.42, h: 0.5, color, legs: metal, computer: false });
    chair(s, 0, 0.42, 2, { color: metal, seat });
  });
}

export function globe(s, x, z, { y = 0 } = {}) {
  s.cyl({ x, z, y, r: 0.1, h: 0.03, color: darkWood, collide: false });
  s.cyl({ x, z, y, r: 0.015, h: 0.2, color: darkWood, collide: false });
  s.sphere({ x, z, y: y + 0.16, r: 0.14, tex: s.tex('globe', () => T.dots('#3e86f5', '#45c48b', { n: 3, r: 0.22 })), collide: false });
}

export function trophyCase(s, x, z, rot, { w = 1.6 } = {}) {
  s.at(x, z, rot, () => {
    s.box({ w, h: 0.5, d: 0.45, color: darkWood });
    s.box({ y: 0.5, w, h: 0.9, d: 0.45, color: '#cfe8f2', collide: false });
    s.box({ y: 1.4, w, h: 0.06, d: 0.47, color: darkWood, collide: false });
    for (let i = 0; i < 4; i++) { const tx = (i - 1.5) * w / 4.5; s.cyl({ x: tx, y: 0.52, r: 0.05, h: 0.18, color: '#d9a520', collide: false }); s.cyl({ x: tx, y: 0.7, r: 0.09, rTop: 0.11, h: 0.12, color: '#ffcf4a', collide: false }); }
    s.collider(-w / 2, 0.5, -0.22, w / 2, 1.46, 0.22);
  });
}

export function cafeteriaTable(s, x, z, rot, { len = 2.4, top = '#ffffff', bench = '#3e86f5' } = {}) {
  s.at(x, z, rot, () => {
    coffeeTable(s, 0, 0, 0, { w: len, d: 0.75, h: 0.5, color: metal, top });
    for (const sz of [-1, 1]) { s.box({ z: sz * 0.62, y: 0.28, w: len, h: 0.05, d: 0.3, color: bench, collide: false }); s.collider(-len / 2, 0, sz * 0.62 - 0.15, len / 2, 0.33, sz * 0.62 + 0.15); }
  });
}

export function vending(s, x, z, rot, { color = '#e94f4f' } = {}) {
  s.at(x, z, rot, () => {
    s.box({ w: 0.75, h: 1.55, d: 0.6, color, round: 0.03 });
    s.box({ x: -0.08, z: 0.305, y: 0.5, w: 0.5, h: 0.9, d: 0.01, tex: s.tex('vend', () => T.products({ seed: 44 })), tile: 0, collide: false, cast: false });
    s.box({ x: 0.28, z: 0.305, y: 0.9, w: 0.1, h: 0.3, d: 0.01, color: '#222', collide: false, cast: false });
  });
}

export function trashBin(s, x, z, { color = '#45c48b' } = {}) { s.cyl({ x, z, r: 0.2, rTop: 0.23, h: 0.55, color }); }

// ---------- supermarket ----------
export function storeShelf(s, x, z, rot, { len = 4, h = 1.45, d = 0.8, seed = 1, color = '#e4e1dc' } = {}) {
  s.at(x, z, rot, () => {
    s.box({ w: len, h, d: 0.06, color, collide: false });
    s.box({ w: len, h: 0.12, d, color: '#cfcac2', collide: false });
    const levels = 4; const lh = (h - 0.12) / levels;
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < levels; i++) {
        const y = 0.12 + i * lh;
        s.box({ z: side * d / 4, y, w: len, h: 0.03, d: d / 2 - 0.03, color, collide: false, cast: false });
        s.box({ z: side * (d / 4 + 0.02), y: y + 0.03, w: len - 0.04, h: lh - 0.07, d: d / 2 - 0.12,
          tex: s.tex('prod' + ((seed + i + side) & 7), () => T.products({ seed: (seed + i + side) & 7 })), tile: 1.0, collide: false, cast: false });
      }
    }
    for (const ex of [-1, 1]) s.box({ x: ex * (len / 2 + 0.02), w: 0.04, h: h + 0.05, d, color: '#cfcac2', collide: false });
    s.collider(-len / 2, 0, -d / 2, len / 2, h, d / 2);
  });
}

export function checkout(s, x, z, rot, { color = '#3e86f5' } = {}) {
  s.at(x, z, rot, () => {
    s.box({ w: 1.7, h: 0.55, d: 0.6, color, round: 0.03, hideTop: true });
    s.box({ x: -0.25, y: 0.55, w: 1.1, h: 0.02, d: 0.45, color: '#2a2733', collide: false, cast: false });
    s.box({ x: 0.6, y: 0.55, w: 0.3, h: 0.25, d: 0.3, color: '#dedede', collide: false });
    s.box({ x: 0.6, y: 0.85, z: -0.05, w: 0.28, h: 0.18, d: 0.03, color: black, collide: false });
    s.box({ x: 0.95, z: 0.6, w: 0.5, h: 1.1, d: 0.35, tex: s.tex('candy', () => T.products({ seed: 91, palette: ['#ff7fb0', '#ffc93c', '#9a6cf0', '#45c48b', '#ff8a2b'] })), tile: 0.5 });
  });
}

export function produceStand(s, x, z, rot, { colors = ['#e94f4f', '#ff8a2b'], w = 1.4, seed = 1 } = {}) {
  s.at(x, z, rot, () => {
    s.box({ w, h: 0.45, d: 0.7, tex: s.tex('crate', () => T.planks(['#c99a62', '#b8874f'], { n: 3, seed: 5 })), tile: 0.7, hideTop: true });
    s.box({ y: 0.45, z: -0.12, w: w - 0.06, h: 0.08, d: 0.42, tex: s.tex('prod-' + colors.join(), () => T.produce(colors, { seed })), tile: 0.5, collide: false });
    s.box({ y: 0.45, z: 0.2, w: w - 0.06, h: 0.04, d: 0.26, tex: s.tex('prod-' + colors.join(), () => T.produce(colors, { seed })), tile: 0.5, collide: false });
  });
}

export function freezer(s, x, z, rot, { len = 3 } = {}) {
  s.at(x, z, rot, () => {
    s.box({ w: len, h: 0.6, d: 0.75, color: '#f2f6f8', round: 0.03, hideTop: true });
    s.box({ y: 0.6, w: len - 0.1, h: 0.02, d: 0.65, tex: s.tex('frozen', () => T.products({ seed: 61, palette: ['#9be2ff', '#ffffff', '#3e86f5', '#ffb3c7', '#b9f0a8'] })), tile: 0.6, collide: false, cast: false });
  });
}

export function boxStack(s, x, z, { n = 3, seed = 1, size = 0.5 } = {}) {
  const r = T.rng(seed); const tex = s.tex('card', () => T.cardboard());
  for (let i = 0; i < n; i++) {
    const sz = size * (0.8 + r() * 0.4);
    s.box({ x: x + (r() - 0.5) * 0.12, z: z + (r() - 0.5) * 0.12, y: i * size * 0.95, w: sz, h: size * 0.95, d: sz, tex, tile: 0, hideTop: i === n - 1 });
  }
}

export function pallet(s, x, z, rot, { seed = 1, rows = 2 } = {}) {
  s.at(x, z, rot, () => {
    s.box({ w: 1.2, h: 0.12, d: 1.0, tex: s.tex('pallet', () => T.planks(['#d6b07a', '#c49d66'], { n: 5, seed: 9 })), tile: 0.6 });
    const r = T.rng(seed); const tex = s.tex('card', () => T.cardboard());
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const hgt = 1 + Math.floor(r() * rows);
      for (let k = 0; k < hgt; k++) s.box({ x: (i - 0.5) * 0.58, z: (j - 0.5) * 0.48, y: 0.12 + k * 0.45, w: 0.56, h: 0.44, d: 0.46, tex, tile: 0, collide: false });
    }
    s.collider(-0.6, 0, -0.5, 0.6, 0.12 + rows * 0.45, 0.5, { hideTop: true });
  });
}

export function canPyramid(s, x, z, { colors = ['#e94f4f', '#ffffff'], levels = 4 } = {}) {
  for (let l = 0; l < levels; l++) {
    const n = levels - l;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      s.cyl({ x: x + (i - (n - 1) / 2) * 0.17, z: z + (j - (n - 1) / 2) * 0.17, y: l * 0.2, r: 0.08, h: 0.2, color: colors[(i + j + l) % colors.length], collide: false, seg: 12 });
    }
  }
  const half = levels * 0.17 / 2;
  s.collider(x - half, 0, z - half, x + half, levels * 0.2, z + half);
}

export function cart(s, x, z, rot) {
  s.at(x, z, rot, () => {
    s.box({ y: 0.3, w: 0.5, h: 0.4, d: 0.75, color: '#c3cbd3', collide: false });
    s.box({ y: 0.32, w: 0.44, h: 0.36, d: 0.69, color: '#8d969f', collide: false });
    s.cyl({ y: 0.72, z: -0.42, r: 0.02, h: 0.5, axis: 'x', color: '#e94f4f', collide: false });
    for (const [wx, wz] of [[-0.2, -0.3], [0.2, -0.3], [-0.2, 0.3], [0.2, 0.3]]) s.cyl({ x: wx, z: wz, r: 0.05, h: 0.04, axis: 'x', color: '#333', collide: false });
    s.collider(-0.25, 0, -0.42, 0.25, 0.72, 0.38);
  });
}

// ---------- museum ----------
export function pillar(s, x, z, { r = 0.32, h = 4, color = '#f1eee9' } = {}) {
  s.box({ x, z, w: r * 2.6, h: 0.2, d: r * 2.6, color, collide: false });
  s.cyl({ x, z, r, h, color, seg: 20 });
  s.box({ x, z, y: h - 0.2, w: r * 2.6, h: 0.2, d: r * 2.6, color, collide: false });
}

export function pedestal(s, x, z, { w = 0.6, h = 0.8, color = '#f4f2ee', statue = 'bust', tint = '#f1eee9' } = {}) {
  s.box({ x, z, w, h, d: w, color, hideTop: statue === 'none' });
  const y = h;
  if (statue === 'bust') { s.cyl({ x, z, y, r: 0.14, rTop: 0.1, h: 0.25, color: tint, collide: false }); s.sphere({ x, z, y: y + 0.22, r: 0.15, color: tint, collide: false }); }
  else if (statue === 'vase') { s.sphere({ x, z, y, r: 0.2, sy: 1.3, color: tint, collide: false }); s.cyl({ x, z, y: y + 0.46, r: 0.08, rTop: 0.12, h: 0.12, color: tint, collide: false }); }
  else if (statue === 'ring') s.torus({ x, z, y, R: 0.25, r: 0.07, color: tint, flat: false, collide: false });
  else if (statue === 'cube') { s.box({ x, z, y, w: 0.35, h: 0.35, d: 0.35, color: tint, collide: false }); s.sphere({ x, z, y: y + 0.35, r: 0.12, color: '#ffc93c', collide: false }); }
  else if (statue === 'planet') { s.sphere({ x, z, y: y + 0.05, r: 0.3, color: tint, collide: false }); s.torus({ x, z, y: y + 0.27, R: 0.45, r: 0.025, color: '#e9d8a6', collide: false }); }
  if (statue !== 'none') s.collider(x - w / 2, h, z - w / 2, x + w / 2, h + 0.6, z + w / 2);
}

export function bench(s, x, z, rot, { w = 1.5, color = darkWood } = {}) {
  s.at(x, z, rot, () => {
    s.box({ y: 0.3, w, h: 0.05, d: 0.4, color, collide: false });
    for (const sx of [-1, 1]) s.box({ x: sx * (w / 2 - 0.1), w: 0.06, h: 0.3, d: 0.36, color: black, collide: false });
    s.collider(-w / 2, 0, -0.2, w / 2, 0.35, 0.2);
  });
}

export function ropeLine(s, x0, z0, x1, z1, { color = '#a31d3a' } = {}) {
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.4));
  for (let i = 0; i <= n; i++) {
    const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n;
    s.cyl({ x, z, r: 0.04, h: 0.6, color: '#d9a520', collide: false, seg: 10 });
    s.cyl({ x, z, r: 0.11, h: 0.03, color: '#d9a520', collide: false, seg: 12 });
    s.circle(x, z, 0.06, 0, 0.6);
  }
  const alongX = Math.abs(z1 - z0) < Math.abs(x1 - x0);
  const len = Math.hypot(x1 - x0, z1 - z0);
  s.cyl({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: 0.48, r: 0.025, h: len, axis: alongX ? 'x' : 'z', color, collide: false });
}

// A big friendly dinosaur skeleton made of simple shapes
export function dinosaur(s, x, z, rot, { bone = '#f1e9d8' } = {}) {
  s.at(x, z, rot, () => {
    s.box({ w: 5.2, h: 0.3, d: 2.0, color: '#3a3446', round: 0.05 });
    // legs
    for (const [lx, lz] of [[-0.9, -0.4], [-0.9, 0.4], [0.7, -0.35], [0.7, 0.35]]) {
      s.cyl({ x: lx, z: lz, y: 0.3, r: 0.07, h: 1.3, color: bone, collide: false });
      s.sphere({ x: lx, z: lz, y: 1.45, r: 0.12, color: bone, collide: false });
      s.circle(lx, lz, 0.1, 0.3, 1.6);
    }
    // spine and ribs
    for (let i = 0; i < 16; i++) {
      const t = i / 15; const px = -2.2 + t * 3.8; const py = 1.6 + Math.sin(t * Math.PI) * 0.35 - (t < 0.25 ? (0.25 - t) * 1.2 : 0);
      s.sphere({ x: px, y: py, r: 0.1 - Math.abs(t - 0.5) * 0.06, color: bone, collide: false });
      if (i > 4 && i < 12) s.torus({ x: px, y: py - 0.55 - 0.42, R: 0.42, r: 0.025, color: bone, flat: false, collide: false, rotY: Math.PI / 2 });
    }
    s.collider(-2.4, 0.3, -0.5, 1.8, 2.3, 0.5);
    // neck and skull
    s.cyl({ x: 1.85, y: 2.0, r: 0.07, h: 0.6, axis: 'x', color: bone, collide: false });
    s.box({ x: 2.4, y: 1.85, w: 0.7, h: 0.38, d: 0.32, color: bone, round: 0.08, collide: false });
    s.box({ x: 2.45, y: 1.7, w: 0.6, h: 0.12, d: 0.28, color: bone, round: 0.04, collide: false });
    s.collider(1.6, 1.6, -0.2, 2.8, 2.3, 0.2);
  });
}

export function easel(s, x, z, rot, { seed = 1, palette = ['#ffffff', '#2f5bea', '#ff8a2b', '#f0468f', '#ffe14d'] } = {}) {
  s.at(x, z, rot, () => {
    const w = '#8a5a3b';
    s.box({ x: -0.4, w: 0.06, h: 1.5, d: 0.06, color: w, collide: false });
    s.box({ x: 0.4, w: 0.06, h: 1.5, d: 0.06, color: w, collide: false });
    s.box({ z: -0.35, w: 0.06, h: 1.35, d: 0.06, color: w, collide: false });
    s.box({ z: 0.05, y: 0.6, w: 1.0, h: 0.05, d: 0.14, color: w, collide: false });
    s.box({ z: 0.08, y: 0.66, w: 1.1, h: 0.85, d: 0.04, tex: s.tex('easel' + seed, () => T.art(palette, { seed })), tile: 0, collide: false });
    s.collider(-0.45, 0, -0.05, -0.35, 1.5, 0.05); s.collider(0.35, 0, -0.05, 0.45, 1.5, 0.05);
    s.collider(-0.55, 0.6, 0.0, 0.55, 1.52, 0.12);
  });
}

export function rocket(s, x, z, { h = 3.0 } = {}) {
  s.cyl({ x, z, r: 0.35, h: h * 0.7, color: '#f4f2ee', seg: 20 });
  s.cone({ x, z, y: h * 0.7, r: 0.35, h: h * 0.3, color: '#e94f4f' });
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; s.box({ x: x + Math.cos(a) * 0.4, z: z + Math.sin(a) * 0.4, w: 0.25, h: 0.6, d: 0.25, color: '#e94f4f', collide: false }); }
  s.cyl({ x, z, y: h * 0.45, r: 0.12, h: 0.04, axis: 'z', color: '#3e86f5', collide: false });
}

export function basket(s, x, z, { color = '#e8d6b5', fill = '#9be2ff' } = {}) {
  s.cyl({ x, z, r: 0.2, rTop: 0.24, h: 0.38, color });
  s.sphere({ x, z, y: 0.22, r: 0.18, sy: 0.6, color: fill, collide: false });
}

// Fill a map with extra small props near walls and furniture, keeping
// doorways, the seekers' start and walkways clear.
export function clutter(s, n, kinds, seed = 1) {
  const r = T.rng(seed); let placed = 0, guard = 0;
  const hw = s.W / 2, hd = s.D / 2;
  while (placed < n && guard++ < n * 80) {
    const x = (r() * 2 - 1) * (hw - 0.6), z = (r() * 2 - 1) * (hd - 0.6);
    if (s.doors.some(d => Math.hypot(d.x - x, d.z - z) < d.w / 2 + 1.1)) continue;
    if (s.def.dock && Math.hypot(s.def.dock.x - x, s.def.dock.z - z) < 2.8) continue;
    if (s.def.spawn && Math.hypot(s.def.spawn.x - x, s.def.spawn.z - z) < 2.2) continue;
    if (!s.isFree(x, z, 0.5, 0, 1.6)) continue;
    let ang = null;
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; if (!s.isFree(x + Math.cos(a) * 0.8, z + Math.sin(a) * 0.8, 0.05, 0.15, 1.0)) { ang = a; break; } }
    if (ang == null) continue;
    // keep a walkway on the open side
    if (!s.isFree(x - Math.cos(ang) * 1.5, z - Math.sin(ang) * 1.5, 0.55, 0, 1.6)) continue;
    // face away from the surface: pick the nearest quarter turn
    const fx = -Math.cos(ang), fz = -Math.sin(ang);
    const rot = Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 1 : 3) : (fz > 0 ? 0 : 2);
    kinds[Math.floor(r() * kinds.length)](s, x, z, rot, r);
    placed++;
  }
  return placed;
}

const C = ['#e94f4f', '#ffc93c', '#3e86f5', '#45c48b', '#9a6cf0', '#ff7fb0', '#ff8a2b', '#23b5a5'];
const pick = (r, a) => a[Math.floor(r() * a.length)];
export const CLUTTER = {
  home: [
    (s, x, z, rot, r) => plant(s, x, z, { big: 0.65 + r() * 0.5, pot: pick(r, ['#e07a4f', '#ffffff', '#2d3a6b', '#ffc93c']) }),
    (s, x, z, rot, r) => boxStack(s, x, z, { n: 1 + Math.floor(r() * 3), seed: Math.floor(r() * 99), size: 0.42 }),
    (s, x, z, rot, r) => basket(s, x, z, { fill: pick(r, C) }),
    (s, x, z, rot, r) => sideTable(s, x, z, { lamp: r() < 0.6 }),
    (s, x, z, rot, r) => floorLamp(s, x, z, { shade: pick(r, ['#fff1c9', '#ffd1dc', '#c9f2e8']) }),
    (s, x, z, rot, r) => beanbag(s, x, z, { color: pick(r, C) }),
    (s, x, z, rot, r) => bookshelf(s, x, z, rot, { w: 0.9, h: 1.0 + r() * 0.5, color: pick(r, ['#ffffff', '#b98552', '#2d3a6b']) }),
    (s, x, z, rot, r) => chair(s, x, z, rot, { color: pick(r, ['#b98552', '#ffffff', '#2a2733']), seat: pick(r, C) }),
    (s, x, z, rot, r) => toyChest(s, x, z, rot, { color: pick(r, C) }),
    (s, x, z, rot, r) => blocks(s, x, z, { n: 2 + Math.floor(r() * 3), seed: Math.floor(r() * 9), size: 0.32 }),
  ],
  school: [
    (s, x, z, rot, r) => plant(s, x, z, { big: 0.8 + r() * 0.4 }),
    (s, x, z, rot, r) => boxStack(s, x, z, { n: 1 + Math.floor(r() * 3), seed: Math.floor(r() * 99), size: 0.45 }),
    (s, x, z, rot, r) => trashBin(s, x, z, { color: pick(r, ['#45c48b', '#3e86f5', '#9aa3ad']) }),
    (s, x, z, rot, r) => chair(s, x, z, rot, { color: '#9aa3ad', seat: pick(r, C) }),
    (s, x, z, rot, r) => bookshelf(s, x, z, rot, { w: 1.0, h: 1.1, color: pick(r, ['#ffffff', '#b98552']) }),
    (s, x, z, rot, r) => basket(s, x, z, { color: '#3e86f5', fill: pick(r, C) }),
    (s, x, z, rot, r) => schoolDesk(s, x, z, rot, { seat: pick(r, C) }),
  ],
  market: [
    (s, x, z, rot, r) => boxStack(s, x, z, { n: 2 + Math.floor(r() * 3), seed: Math.floor(r() * 99), size: 0.5 }),
    (s, x, z, rot, r) => canPyramid(s, x, z, { colors: [pick(r, C), '#ffffff'], levels: 3 + Math.floor(r() * 2) }),
    (s, x, z, rot) => cart(s, x, z, rot),
    (s, x, z, rot, r) => produceStand(s, x, z, rot, { colors: [pick(r, C), pick(r, C)], w: 1.0, seed: Math.floor(r() * 9) }),
    (s, x, z, rot, r) => basket(s, x, z, { color: '#e94f4f', fill: pick(r, C) }),
    (s, x, z, rot, r) => plant(s, x, z, { big: 0.9 }),
  ],
  museum: [
    (s, x, z, rot, r) => pedestal(s, x, z, { statue: pick(r, ['bust', 'vase', 'ring', 'cube']), tint: pick(r, ['#f1eee9', '#e8dcc8', '#d9a520', '#f1eee9']), h: 0.6 + r() * 0.4 }),
    (s, x, z, rot, r) => bench(s, x, z, rot, { w: 1.3 }),
    (s, x, z, rot, r) => plant(s, x, z, { big: 1 + r() * 0.3, pot: '#2a2733' }),
    (s, x, z, rot, r) => pedestal(s, x, z, { statue: 'none', w: 0.55, h: 0.45 + r() * 0.5, color: pick(r, ['#f4f2ee', '#2a2733', '#8e2b3b']) }),
    (s, x, z, rot, r) => boxStack(s, x, z, { n: 1 + Math.floor(r() * 2), seed: Math.floor(r() * 99), size: 0.45 }),
  ],
};

// ---------- props for the huge maps ----------
export function poolTable(s, x, z, rot, { felt = '#2f9e57' } = {}) {
  s.at(x, z, rot, () => {
    for (const [lx, lz] of [[-0.95, -0.45], [0.95, -0.45], [-0.95, 0.45], [0.95, 0.45]]) s.box({ x: lx, z: lz, w: 0.14, h: 0.66, d: 0.14, color: '#5a3820', collide: false });
    s.box({ y: 0.66, w: 2.3, h: 0.14, d: 1.25, color: '#6b4429', hideTop: true });
    s.box({ y: 0.8, w: 2.06, h: 0.02, d: 1.0, color: felt, collide: false });
    s.collider(-1.15, 0, -0.62, 1.15, 0.8, 0.62, { hideTop: true });
    const cols = ['#ffc93c', '#3e86f5', '#e94f4f', '#9a6cf0', '#ff8a2b', '#45c48b', '#1d1a33', '#ffffff'];
    cols.forEach((c, i) => s.sphere({ x: -0.5 + (i % 4) * 0.12 + (i > 3 ? 0.06 : 0), z: (i > 3 ? 0.1 : -0.02), y: 0.81, r: 0.04, color: c, collide: false }));
  });
}

export function arcade(s, x, z, rot, { color = '#9a6cf0' } = {}) {
  s.at(x, z, rot, () => {
    s.box({ w: 0.72, h: 1.75, d: 0.72, color, round: 0.04 });
    s.box({ z: 0.37, y: 1.0, w: 0.56, h: 0.42, d: 0.02, tex: s.tex('arc-screen' + color, () => T.screen({ seed: color.length })), tile: 0, collide: false, cast: false });
    s.box({ z: 0.33, y: 0.82, w: 0.62, h: 0.1, d: 0.22, color: '#1d1a33', collide: false });
    s.sphere({ x: -0.12, z: 0.38, y: 0.9, r: 0.03, color: '#e94f4f', collide: false }); s.sphere({ x: 0.08, z: 0.38, y: 0.9, r: 0.03, color: '#ffc93c', collide: false });
    s.box({ z: 0.37, y: 1.5, w: 0.66, h: 0.16, d: 0.02, color: '#ffe14d', collide: false, cast: false });
  });
}

export function rack(s, x, z, rot, { len = 1.6, colors = ['#e94f4f', '#3e86f5', '#ffc93c', '#45c48b', '#ff7fb0'], seed = 1 } = {}) {
  const r = T.rng(seed);
  s.at(x, z, rot, () => {
    for (const lx of [-len / 2, len / 2]) s.cyl({ x: lx, z: 0, r: 0.025, h: 1.45, color: '#8a8a8a', collide: false });
    s.cyl({ y: 1.4, r: 0.02, h: len, axis: 'x', color: '#8a8a8a', collide: false });
    const n = Math.floor(len / 0.11);
    for (let i = 0; i < n; i++) {
      const c = colors[Math.floor(r() * colors.length)]; const hh = 0.55 + r() * 0.35;
      s.box({ x: -len / 2 + 0.08 + i * (len - 0.16) / Math.max(1, n - 1), y: 1.36 - hh, w: 0.05, h: hh, d: 0.42, color: c, collide: false });
    }
    s.collider(-len / 2 - 0.05, 0, -0.24, len / 2 + 0.05, 1.45, 0.24);
  });
}

// a white shop dummy: it looks a lot like a hider!
export function mannequin(s, x, z, rot, { color = '#f4f2ee', pose = 0 } = {}) {
  s.at(x, z, rot, () => {
    s.cyl({ r: 0.22, h: 0.05, color: '#2a2733', collide: false });
    s.cyl({ r: 0.025, h: 0.5, color: '#8a8a8a', collide: false });
    s.cyl({ y: 0.45, r: 0.09, rTop: 0.1, h: 0.3, color, collide: false });
    s.cyl({ y: 0.7, r: 0.13, rTop: 0.17, h: 0.38, color, collide: false });
    s.sphere({ y: 1.12, r: 0.12, sy: 1.12, color, collide: false });
    for (const sd of [-1, 1]) {
      const up = pose === 1 && sd > 0;
      s.cyl({ x: sd * 0.22, y: up ? 1.0 : 0.62, r: 0.04, h: 0.42, color, collide: false });
    }
    s.circle(0, 0, 0.22, 0, 1.4);
  });
}

export function fountain(s, x, z, { r = 2.2, water = '#7fd3f0' } = {}) {
  s.at(x, z, 0, () => {
    s.cyl({ r, h: 0.5, color: '#e9e4da', seg: 40, hideTop: true });
    s.cyl({ y: 0.5, r: r - 0.18, h: 0.01, color: water, seg: 40, collide: false });
    s.cyl({ y: 0.5, r: 0.28, h: 1.1, color: '#e9e4da', collide: false });
    s.cyl({ y: 1.55, r: 0.9, rTop: 0.95, h: 0.14, color: '#e9e4da', seg: 30, collide: false });
    s.cyl({ y: 1.69, r: 0.8, h: 0.01, color: water, seg: 30, collide: false });
    s.cyl({ y: 1.69, r: 0.12, h: 0.6, color: '#e9e4da', collide: false });
    s.sphere({ y: 2.25, r: 0.2, color: water, collide: false });
  });
}

export function kiosk(s, x, z, rot, { color = '#ff7fb0', top = '#ffffff' } = {}) {
  s.at(x, z, rot, () => {
    s.box({ w: 1.7, h: 1.0, d: 1.0, tex: s.tex('cab-' + color, () => T.cabinets(color)), tile: 0.8, hideTop: true });
    s.box({ y: 1.0, w: 1.8, h: 0.05, d: 1.1, color: top, collide: false });
    for (const [lx, lz] of [[-0.82, -0.47], [0.82, -0.47], [-0.82, 0.47], [0.82, 0.47]]) s.cyl({ x: lx, z: lz, y: 1.05, r: 0.025, h: 1.0, color: '#ffffff', collide: false });
    s.box({ y: 2.05, w: 2.0, h: 0.12, d: 1.3, tex: s.tex('awn-' + color, () => T.stripes([color, '#ffffff'], { dir: 'v' })), tile: 0.5, collide: false });
    for (let i = 0; i < 5; i++) s.box({ x: -0.6 + i * 0.3, y: 1.05, w: 0.18, h: 0.16 + (i % 2) * 0.08, d: 0.18, color: ['#ffc93c', '#3e86f5', '#45c48b', '#e94f4f', '#9a6cf0'][i], collide: false });
  });
}

export function ballBin(s, x, z, { colors = ['#e94f4f', '#ffc93c', '#3e86f5', '#45c48b', '#ff8a2b'], seed = 1 } = {}) {
  const r = T.rng(seed);
  s.box({ x, z, w: 1.0, h: 0.55, d: 0.7, color: '#2a2733', hideTop: true });
  for (let i = 0; i < 9; i++) s.sphere({ x: x - 0.35 + (i % 3) * 0.35 + (r() - 0.5) * 0.06, z: z - 0.2 + Math.floor(i / 3) * 0.2, y: 0.48, r: 0.12, color: colors[Math.floor(r() * colors.length)], collide: false });
}

export function fishTank(s, x, z, rot, { w = 1.5, seed = 1 } = {}) {
  const r = T.rng(seed);
  s.at(x, z, rot, () => {
    s.box({ w, h: 0.75, d: 0.5, tex: s.tex('cab-#2a2733', () => T.cabinets('#2a2733')), tile: 0.6 });
    s.box({ y: 0.75, w, h: 0.62, d: 0.48, color: '#8fd8ee', collide: false });
    s.box({ y: 0.75, w: w - 0.04, h: 0.06, d: 0.44, color: '#e8d6b5', collide: false });
    for (let i = 0; i < 5; i++) s.sphere({ x: -w / 2 + 0.2 + r() * (w - 0.4), z: 0.25, y: 0.9 + r() * 0.35, r: 0.05, sx: 1.6, color: ['#ff8a2b', '#ffc93c', '#e94f4f', '#3e86f5'][i % 4], collide: false });
    s.box({ y: 1.37, w: w + 0.02, h: 0.06, d: 0.5, color: '#2a2733', collide: false });
    s.collider(-w / 2, 0, -0.25, w / 2, 1.4, 0.25);
  });
}

export function popcorn(s, x, z, rot) {
  s.at(x, z, rot, () => {
    s.box({ w: 0.8, h: 0.8, d: 0.6, color: '#e94f4f', round: 0.03 });
    s.box({ y: 0.8, w: 0.7, h: 0.6, d: 0.5, color: '#fff1c9', collide: false });
    s.box({ y: 0.8, w: 0.66, h: 0.25, d: 0.46, color: '#ffe27a', collide: false });
    s.box({ y: 1.4, w: 0.8, h: 0.14, d: 0.6, color: '#e94f4f', collide: false });
    s.collider(-0.4, 0, -0.3, 0.4, 1.54, 0.3);
  });
}

export function receptionDesk(s, x, z, rot, { len = 4, color = '#7a5232' } = {}) {
  s.at(x, z, rot, () => {
    s.box({ w: len, h: 1.05, d: 0.6, tex: s.tex('cab-' + color, () => T.cabinets(color, { handle: '#d9a520' })), tile: 0.9, hideTop: true });
    s.box({ y: 1.05, w: len + 0.1, h: 0.05, d: 0.7, color: '#f1eee9', collide: false });
    s.box({ x: len / 2 - 0.4, y: 1.1, w: 0.4, h: 0.3, d: 0.05, color: '#2a2733', collide: false });
    s.sphere({ x: -len / 2 + 0.3, y: 1.1, r: 0.07, sy: 0.6, color: '#d9a520', collide: false });
  });
}

export function chandelier(s, x, z, { y = 2.6, r = 0.8 } = {}) {
  s.cyl({ x, z, y: y + 0.3, r: 0.015, h: 0.6, color: '#d9a520', collide: false, cast: false });
  s.torus({ x, z, y, R: r, r: 0.03, color: '#d9a520', collide: false });
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; s.sphere({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, y: y + 0.02, r: 0.07, color: '#fff3c4', collide: false }); }
  s.sphere({ x, z, y: y - 0.25, r: 0.18, color: '#fff3c4', collide: false });
}

export function luggage(s, x, z, rot, { seed = 1 } = {}) {
  const r = T.rng(seed); const cols = ['#e94f4f', '#3e86f5', '#2a2733', '#ffc93c', '#45c48b', '#9a6cf0'];
  s.at(x, z, rot, () => {
    s.box({ w: 1.1, h: 0.12, d: 0.6, color: '#d9a520' });
    for (const lx of [-0.5, 0.5]) s.cyl({ x: lx, y: 0.12, r: 0.02, h: 1.3, color: '#d9a520', collide: false });
    s.cyl({ y: 1.42, r: 0.02, h: 1.05, axis: 'x', color: '#d9a520', collide: false });
    let y = 0.12;
    for (let i = 0; i < 3; i++) { const h = 0.22 + r() * 0.2; s.box({ x: (r() - 0.5) * 0.1, y, w: 0.85 - i * 0.1, h, d: 0.5, color: cols[Math.floor(r() * cols.length)], round: 0.04, collide: false }); y += h; }
    s.collider(-0.55, 0, -0.3, 0.55, 1.42, 0.3);
  });
}

export function tvWall(s, x, z, rot, { n = 3 } = {}) {
  s.at(x, z, rot, () => {
    s.box({ z: 0.0, w: n * 1.2 + 0.2, h: 0.7, d: 0.5, tex: s.tex('cab-#2a2733', () => T.cabinets('#2a2733')), tile: 0.6, hideTop: true });
    for (let i = 0; i < n; i++) {
      const lx = -(n - 1) * 0.6 + i * 1.2;
      s.box({ x: lx, z: -0.1, y: 0.75, w: 1.05, h: 0.64, d: 0.06, color: '#1d1a33', collide: false });
      s.box({ x: lx, z: -0.065, y: 0.78, w: 0.97, h: 0.56, d: 0.01, tex: s.tex('tvs' + i, () => T.screen({ seed: 10 + i })), tile: 0, collide: false, cast: false });
    }
  });
}

export function sign(s, x, z, rot, { w = 3, color = '#e94f4f', y = 3.0, tex = null } = {}) {
  s.at(x, z, rot, () => s.box({ z: 0.05, y, w, h: 0.55, d: 0.1, color, tex, tile: 0, collide: false }));
}

export function bunk(s, x, z, rot, { color = '#3e86f5' } = {}) {
  s.at(x, z, rot, () => {
    bed(s, 0, 0, 0, { w: 0.95, l: 1.9, frame: '#ffffff', blanket: null, sheet: color });
    for (const [lx, lz] of [[-0.5, -0.98], [0.5, -0.98], [-0.5, 0.98], [0.5, 0.98]]) s.box({ x: lx, z: lz, w: 0.07, h: 1.75, d: 0.07, color: '#ffffff', collide: false });
    s.box({ y: 1.15, w: 1.0, h: 0.12, d: 2.0, color: '#ffffff', collide: false });
    s.box({ y: 1.27, w: 0.92, h: 0.16, d: 1.9, color, collide: false });
    s.collider(-0.55, 1.15, -1.0, 0.55, 1.45, 1.0, { hideTop: true });
  });
}

export function hotTub(s, x, z, { r = 1.2 } = {}) {
  s.cyl({ x, z, r, h: 0.6, color: '#9aa3ad', seg: 32, hideTop: true });
  s.cyl({ x, z, y: 0.6, r: r - 0.12, h: 0.01, color: '#8fe3f0', seg: 32, collide: false });
}

export function pingPong(s, x, z, rot) {
  s.at(x, z, rot, () => {
    for (const [lx, lz] of [[-1.1, -0.6], [1.1, -0.6], [-1.1, 0.6], [1.1, 0.6]]) s.box({ x: lx, z: lz, w: 0.06, h: 0.72, d: 0.06, color: '#2a2733', collide: false });
    s.box({ y: 0.72, w: 2.5, h: 0.05, d: 1.4, color: '#2f5bea', hideTop: true, collide: false });
    s.box({ y: 0.77, w: 0.02, h: 0.15, d: 1.5, color: '#ffffff', collide: false });
    s.collider(-1.25, 0, -0.7, 1.25, 0.78, 0.7, { hideTop: true });
  });
}
