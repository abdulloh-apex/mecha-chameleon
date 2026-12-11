// The maps. Small single-room maps first, then big multi-room ones.
import * as THREE from 'three';
import * as P from './props.js';
import * as T from './textures.js';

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
export const SMALL_STAGES = [
  {
    id: 'toyroom',
    name: 'Toy Room',
    level: 'Easy',
    blurb: 'Stripes, blocks and a ball pit',
    diff: { bots: 3, seekers: 2, hide: 70, seek: 55, skill: 0.8, seekBots: 4, seekTime: 100, botQ: [0.45, 0.8], seekQ: [0.7, 0.9] },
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
    diff: { bots: 4, seekers: 3, hide: 70, seek: 60, skill: 1.0, seekBots: 5, seekTime: 95, botQ: [0.5, 0.9], seekQ: [0.78, 0.95] },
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
        s.collider(-0.55, 0, -0.05, -0.45, 2.0, 0.05); s.collider(0.45, 0, -0.05, 0.55, 2.0, 0.05);
        s.collider(-0.05, 0, -0.5, 0.05, 1.8, -0.4); s.collider(-0.75, 0.8, 0.05, 0.75, 2.03, 0.15);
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
    diff: { bots: 4, seekers: 3, hide: 65, seek: 65, skill: 1.25, seekBots: 6, seekTime: 90, botQ: [0.6, 0.95], seekQ: [0.85, 1.0] },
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
      s.circle(-11.6, 1.6, 0.42, 0, 2.6);
      // rug
      s.box({ x: 1.0, z: 2.6, w: 5.2, h: 0.03, d: 3.6, tex: T.confetti('#fff6fa', pal, { count: 70 }), tile: 1.6, collide: false, cast: false });
      poster(s, 'n', 7.2, 1.6, 2.2, 1.5, T.art(['#fff6fa', '#e8344e', '#8ee6cf', '#ffe27a'], { seed: 91 }));
      poster(s, 'e', -6.0, 1.4, 2.0, 1.5, T.art(['#ffffff', '#c7a6ff', '#ff9ec4', '#8fd3ff'], { seed: 92 }));
    },
  },
];

// ---------------------------------------------------------------------------
// Big maps: several rooms joined by doorways.
const ext = '#e7e1d6';
function outerWalls(s, h, segs, t = 0.3) {
  // segs: { n: [[x0, x1, side]...], s: [...], w: [[z0, z1, side]...], e: [...] }
  const W = s.W / 2, D = s.D / 2;
  for (const [a, b, side] of segs.n) s.wall(a, -D - t / 2, b, -D - t / 2, { h, t, s: side, cap: ext });
  for (const [a, b, side] of segs.s) s.wall(a, D + t / 2, b, D + t / 2, { h, t, n: side, cap: ext });
  for (const [a, b, side] of segs.w) s.wall(-W - t / 2, a, -W - t / 2, b, { h, t, e: side, cap: ext });
  for (const [a, b, side] of segs.e) s.wall(W + t / 2, a, W + t / 2, b, { h, t, w: side, cap: ext });
}

const HOUSE = {
  id: 'house', name: 'Cozy House', level: 'Medium', big: true,
  blurb: 'Six furnished rooms full of hiding spots',
  swatch: ['#6f9a76', '#7fc8b8', '#d7ccf2', '#9fd3e6', '#ffd1dc'],
  size: [24, 18], wallH: 2.6,
  outside: '#a6d38f', bg: '#bfe3ff',
  light: { sky: '#ffffff', ground: '#cdb89b', hemi: 1.5, sun: 2.0, sunPos: [12, 22, 9] },
  floor: { tile: 2, color: '#d8c3a5', tex: () => null },
  dock: { x: 9.4, z: -1.3 }, spawn: { x: -2.6, z: -2.4 },
  diff: { bots: 6, seekers: 3, hide: 85, seek: 90, skill: 1.0, seekBots: 6, seekTime: 150, botQ: [0.55, 0.9], seekQ: [0.8, 0.96] },
  build(s, T) {
    const H = 2.6;
    const W = {
      living: { tex: s.tex('w-living', () => T.wainscot('#dfe9d6', '#6f9a76')), tile: H },
      kitchen: { tex: s.tex('w-kitchen', () => T.tiles(['#ffffff', '#f4f8f7'], '#cfe3df', { n: 6, radius: 2, gap: 4 })), tile: 1.0 },
      hall: { tex: s.tex('w-hall', () => T.stripes(['#c9a77c', '#bf9a6c'], { dir: 'v' })), tile: 0.5 },
      bed: { tex: s.tex('w-bed', () => T.dots('#d7ccf2', '#ffffff', { n: 4, r: 0.1 })), tile: 0.8 },
      bath: { tex: s.tex('w-bath', () => T.tiles(['#9fd3e6', '#a9dbec'], '#ffffff', { n: 4, radius: 2, gap: 5 })), tile: 0.7 },
      kids: { tex: s.tex('w-kids', () => T.stripes(['#ffd1dc', '#ffffff'], { dir: 'v' })), tile: 0.8 },
    };
    s.floor(-12, -9, -1, 0, s.tex('f-wood', () => T.planks(['#d9b07a', '#cfa36b', '#ddb585', '#d3a873'])), 1.6);
    s.floor(-1, -9, 12, 0, s.tex('f-kit', () => T.checker('#ffffff', '#7fc8b8')), 1.0);
    s.floor(-4, 0, 2, 2.5, s.tex('f-dark', () => T.planks(['#9b6b43', '#8f603a', '#a37450'], { seed: 8 })), 1.6);
    s.floor(-12, 0, -4, 9, s.tex('f-lav', () => T.carpet('#b7a9d8')), 1);
    s.floor(-4, 2.5, 2, 9, s.tex('f-bath', () => T.tiles(['#ffffff'], '#c8d3d8', { n: 6, radius: 1, gap: 3 })), 0.8);
    s.floor(2, 0, 12, 9, s.tex('f-blue', () => T.carpet('#a9d6f5')), 1);
    outerWalls(s, H, {
      n: [[-12.3, -1, W.living], [-1, 12.3, W.kitchen]],
      s: [[-12.3, -4, W.bed], [-4, 2, W.bath], [2, 12.3, W.kids]],
      w: [[-9, 0, W.living], [0, 9, W.bed]],
      e: [[-9, 0, W.kitchen], [0, 9, W.kids]],
    });
    const t = 0.16;
    s.wall(-1, -9, -1, 0, { h: H, t, w: W.living, e: W.kitchen, doors: [{ at: -4.6, w: 2.6 }] });
    s.wall(-12, 0, -4, 0, { h: H, t, n: W.living, s: W.bed, doors: [{ at: -6.6, w: 1.6 }] });
    s.wall(-4, 0, -1, 0, { h: H, t, n: W.living, s: W.hall, doors: [{ at: -2.5, w: 1.6 }] });
    s.wall(-1, 0, 2, 0, { h: H, t, n: W.kitchen, s: W.hall });
    s.wall(2, 0, 12, 0, { h: H, t, n: W.kitchen, s: W.kids, doors: [{ at: 7, w: 1.6 }] });
    s.wall(-4, 0, -4, 2.5, { h: H, t, w: W.bed, e: W.hall, doors: [{ at: 1.25, w: 1.5 }] });
    s.wall(-4, 2.5, -4, 9, { h: H, t, w: W.bed, e: W.bath });
    s.wall(2, 0, 2, 2.5, { h: H, t, w: W.hall, e: W.kids, doors: [{ at: 1.25, w: 1.5 }] });
    s.wall(2, 2.5, 2, 9, { h: H, t, w: W.bath, e: W.kids });
    s.wall(-4, 2.5, 2, 2.5, { h: H, t, n: W.hall, s: W.bath, doors: [{ at: -1, w: 1.6 }] });

    // ----- living room
    P.rug(s, -6.5, -6.2, 0, { w: 3.4, d: 2.4, tex: s.tex('rug-living', () => T.rugOrnate('#c94f4f', '#2d3a6b', '#ffc93c')) });
    P.tv(s, -6.5, -8.78, 0, { w: 1.6 });
    P.sofa(s, -6.5, -4.4, 2, { w: 2.2, color: '#5f7fb8' });
    P.coffeeTable(s, -6.5, -6.3, 0, { w: 1.1, d: 0.55 });
    P.armchair(s, -9.3, -6.5, 1, { color: '#e07a5f' });
    P.armchair(s, -3.7, -6.5, 3, { color: '#e07a5f' });
    P.sideTable(s, -8.1, -4.3); P.sideTable(s, -4.9, -4.3, { lamp: false });
    P.fireplace(s, -11.8, -3.4, 1, { w: 1.5 });
    P.bookshelf(s, -11.81, -7.3, 1, { w: 1.6, h: 1.8 });
    P.piano(s, -10.2, -0.3, 2);
    P.floorLamp(s, -9.6, -4.2);
    P.plant(s, -10.4, -8.5); P.plant(s, -1.6, -8.4, { big: 0.9 });
    P.beanbag(s, -2.1, -1.3, { color: '#ffc93c' });
    P.windowW(s, -9.3, -9, 0, { w: 1.3 }); P.windowW(s, -3.4, -9, 0, { w: 1.3 });
    P.frameArt(s, -4.4, -0.08, 2, { y: 1.1, w: 1.0, h: 0.7, seed: 5 });
    // ----- kitchen and dining
    P.kitchenRun(s, 4.2, -8.75, 0, { len: 6, color: '#ffffff', sink: -1, stove: 1.6 });
    P.fridge(s, 7.9, -8.72, 0);
    P.kitchenRun(s, 10.15, -8.75, 0, { len: 3.6, color: '#ffffff' });
    P.kitchenRun(s, 11.75, -5.5, 3, { len: 4, color: '#ffffff', upper: false });
    P.island(s, 4.5, -5.8, 0, { w: 2.4 });
    P.rug(s, 5, -2.2, 0, { w: 3.2, d: 2.2, tex: s.tex('rug-dining', () => T.stripes(['#ffc93c', '#ffffff', '#7fc8b8'], { dir: 'v' })), tile: 1.2 });
    P.diningSet(s, 5, -2.2, 0, { w: 1.8, d: 0.9, chairColor: '#3e86f5' });
    for (const lx of [4.5, 5.5]) { s.cyl({ x: lx, z: -2.2, y: 1.95, r: 0.01, h: 0.65, color: '#2a2733', collide: false }); s.cone({ x: lx, z: -2.2, y: 1.75, r: 0.2, h: 0.22, color: '#ffc93c' }); }
    P.plant(s, -0.4, -8.4); P.plant(s, 11.4, -0.6, { big: 1 });
    P.windowW(s, 0.4, -9, 0, { w: 0.9 });
    P.trashBin(s, 11.5, -2.7);
    P.frameArt(s, 9.0, -0.08, 2, { y: 1.1, w: 1.2, h: 0.8, seed: 9 });
    // ----- hall
    P.rug(s, -1, 1.25, 0, { w: 4.2, d: 1.1, tex: s.tex('runner', () => T.chevron('#2d3a6b', '#ffffff', { n: 6 })), tile: 1 });
    P.bench(s, 0.9, 2.12, 2, { w: 1.1, color: '#ffffff' });
    s.cyl({ x: -3.5, z: 2.0, r: 0.03, h: 1.6, color: '#2a2733', collide: false }); s.circle(-3.5, 2.0, 0.18, 0, 1.6);
    for (const [cx, cz, c] of [[-3.6, 1.86, '#e94f4f'], [-3.35, 2.02, '#ffc93c'], [-3.65, 2.15, '#3e86f5']]) s.box({ x: cx, z: cz, y: 0.9, w: 0.22, h: 0.6, d: 0.1, color: c, round: 0.04, collide: false });
    // ----- bathroom
    P.bathtub(s, -1.0, 8.6, 2, { l: 1.6 });
    P.toilet(s, -3.62, 5.6, 1);
    P.bathSink(s, 1.72, 4.4, 3);
    P.washer(s, 1.63, 7.6, 3);
    P.towels(s, -3.92, 7.6, 1);
    P.rug(s, -1.0, 7.5, 0, { w: 1.2, d: 0.6, color: '#8ee6cf' });
    P.basket(s, 1.4, 3.1); P.plant(s, -3.4, 3.1, { big: 0.6 });
    s.box({ x: -3.75, z: 4.2, w: 0.4, h: 1.2, d: 0.6, tex: s.tex('cab-#ffffff', () => T.cabinets('#ffffff')), tile: 0.6 });
    // ----- bedroom
    P.bed(s, -8, 7.95, 2, { w: 1.5, l: 1.95, blanket: s.tex('blanket1', () => T.dots('#9a6cf0', '#ffffff', { n: 4, r: 0.12 })), frame: '#ffffff' });
    P.nightstand(s, -9.15, 8.7, 2, { color: '#ffffff' }); P.nightstand(s, -6.85, 8.7, 2, { color: '#ffffff' });
    P.wardrobe(s, -11.72, 3.0, 1, { w: 1.3 });
    P.desk(s, -11.71, 6.3, 1, { w: 1.1 }); P.chair(s, -11.0, 6.3, 3, { color: '#2a2733' });
    P.dresser(s, -4.29, 6.3, 3, { w: 1.0 });
    P.rug(s, -8, 5.4, 0, { w: 2.8, d: 1.8, tex: s.tex('rug-bed', () => T.chevron('#ffffff', '#b7a9d8', { n: 4 })), tile: 1 });
    P.plant(s, -4.6, 8.5); P.beanbag(s, -9.6, 1.0, { color: '#ff7fb0' });
    P.windowW(s, -12, 4.8, 1, { w: 1.0, curtain: '#9a6cf0' });
    P.frameArt(s, -8, 9, 2, { y: 1.35, w: 1.1, h: 0.5, seed: 14 });
    // ----- kids room
    P.bed(s, 11.02, 7.6, 3, { w: 1.0, l: 1.8, blanket: s.tex('blanket2', () => T.stripes(['#3e86f5', '#ffffff'], { dir: 'h' })), frame: '#ffc93c' });
    P.bed(s, 11.02, 4.4, 3, { w: 1.0, l: 1.8, blanket: s.tex('blanket3', () => T.stripes(['#e94f4f', '#ffffff'], { dir: 'h' })), frame: '#45c48b' });
    P.toyChest(s, 7.5, 8.66, 2);
    P.tent(s, 4.3, 7.3, 0, { color: '#ff9ec4' });
    P.blocks(s, 5.6, 2.6, { n: 4 }); P.blocks(s, 8.8, 1.3, { n: 3, seed: 2 });
    P.coffeeTable(s, 7.3, 4.8, 0, { w: 1.0, d: 0.7, h: 0.4, color: '#ffd45c' });
    P.stool(s, 6.5, 4.8, { color: '#3e86f5' }); P.stool(s, 8.1, 4.8, { color: '#e94f4f' });
    P.beanbag(s, 3.1, 3.7, { color: '#9a6cf0' });
    P.bookshelf(s, 2.27, 5.6, 1, { w: 1.4, h: 1.2 });
    P.rug(s, 7.3, 4.4, 0, { w: 3.6, d: 2.6, tex: s.tex('rug-kids', () => T.confetti('#ffffff', ['#e94f4f', '#ffc93c', '#3e86f5', '#45c48b'])), tile: 1.2 });
    P.windowW(s, 9.6, 9, 2, { w: 1.1, curtain: '#ffc93c' });
    P.frameArt(s, 11.92, 1.6, 3, { y: 1.0, w: 0.7, h: 0.7, seed: 21 });
    P.clutter(s, 26, P.CLUTTER.home, 7);
  },
};

const SCHOOL = {
  id: 'school', name: 'School', level: 'Medium', big: true,
  blurb: 'Classroom, library, art room, lab and cafeteria',
  swatch: ['#3e86f5', '#f0b45a', '#45c48b', '#e94f4f', '#f3efe6'],
  size: [36, 26], wallH: 2.8,
  outside: '#9fd18b', bg: '#cde9ff',
  light: { sky: '#ffffff', ground: '#c8c2b5', hemi: 1.55, sun: 2.0, sunPos: [-10, 22, 12] },
  floor: { tile: 2, color: '#e8e4dc', tex: () => null },
  dock: { x: 0, z: 0 }, spawn: { x: -8, z: 0 },
  diff: { bots: 6, seekers: 3, hide: 85, seek: 95, skill: 1.1, seekBots: 7, seekTime: 170, botQ: [0.55, 0.92], seekQ: [0.8, 0.97] },
  build(s, T) {
    const H = 2.8;
    const W = {
      hall: { tex: s.tex('w-hall', () => T.wainscot('#f3efe6', '#3e86f5')), tile: H },
      classA: { tex: s.tex('w-ca', () => T.wainscot('#fff3d6', '#f0b45a')), tile: H },
      lib: { tex: s.tex('w-lib', () => T.stripes(['#9b6b43', '#8f603a'], { dir: 'v' })), tile: 0.6 },
      art: { tex: s.tex('w-art', () => T.bricks('#f4f1ea', '#d3cdc2')), tile: 1.6 },
      sci: { tex: s.tex('w-sci', () => T.tiles(['#bfeee0', '#c8f2e6'], '#ffffff', { n: 4, radius: 2, gap: 5 })), tile: 0.8 },
      caf: { tex: s.tex('w-caf', () => T.wainscot('#ffffff', '#e94f4f')), tile: H },
    };
    const lino = s.tex('f-lino', () => T.speckle('#e8e4dc', ['#3e86f5', '#e94f4f', '#9a9a9a', '#ffc93c']));
    s.floor(-18, -2, 18, 2, lino, 2);
    s.floor(-18, -13, -6, -2, s.tex('f-ca', () => T.speckle('#efe6d2', ['#c9a77c', '#9a9a9a'])), 2);
    s.floor(-6, -13, 6, -2, s.tex('f-lib', () => T.carpet('#6fae7d')), 1);
    s.floor(6, -13, 18, -2, s.tex('f-art', () => T.splatter('#d3cec6', ['#2f5bea', '#ff8a2b', '#f0468f', '#ffe14d', '#23b5a5'], { count: 22, scale: 0.7 })), 2.4);
    s.floor(-18, 2, -4, 13, s.tex('f-sci', () => T.checker('#ffffff', '#d7dde2', { n: 4 })), 2);
    s.floor(-4, 2, 18, 13, s.tex('f-caf', () => T.checker('#ffffff', '#e94f4f', { n: 2 })), 1.6);
    outerWalls(s, H, {
      n: [[-18.3, -6, W.classA], [-6, 6, W.lib], [6, 18.3, W.art]],
      s: [[-18.3, -4, W.sci], [-4, 18.3, W.caf]],
      w: [[-13, -2, W.classA], [-2, 2, W.hall], [2, 13, W.sci]],
      e: [[-13, -2, W.art], [-2, 2, W.hall], [2, 13, W.caf]],
    });
    const t = 0.18;
    s.wall(-18, -2, -6, -2, { h: H, t, n: W.classA, s: W.hall, doors: [{ at: -12, w: 1.6 }] });
    s.wall(-6, -2, 6, -2, { h: H, t, n: W.lib, s: W.hall, doors: [{ at: 0, w: 2.4 }] });
    s.wall(6, -2, 18, -2, { h: H, t, n: W.art, s: W.hall, doors: [{ at: 12, w: 1.6 }] });
    s.wall(-18, 2, -4, 2, { h: H, t, n: W.hall, s: W.sci, doors: [{ at: -11, w: 1.6 }] });
    s.wall(-4, 2, 18, 2, { h: H, t, n: W.hall, s: W.caf, doors: [{ at: 2, w: 2.4 }, { at: 13, w: 1.6 }] });
    s.wall(-6, -13, -6, -2, { h: H, t, w: W.classA, e: W.lib, doors: [{ at: -7.5, w: 1.6 }] });
    s.wall(6, -13, 6, -2, { h: H, t, w: W.lib, e: W.art, doors: [{ at: -7.5, w: 1.6 }] });
    s.wall(-4, 2, -4, 13, { h: H, t, w: W.sci, e: W.caf, doors: [{ at: 7.5, w: 1.6 }] });

    // ----- hallway
    P.lockers(s, -15.4, -1.71, 0, { n: 7 }); P.lockers(s, -7.0, -1.71, 0, { n: 10 });
    P.lockers(s, 6.5, -1.71, 0, { n: 10, color: '#e94f4f' }); P.lockers(s, 15.6, -1.71, 0, { n: 6 });
    P.trophyCase(s, -15.0, 1.67, 2, { w: 1.8 });
    P.bench(s, -7.0, 1.6, 2, { w: 1.6, color: '#3e86f5' });
    P.board(s, -7.0, 1.91, 2, { y: 1.05, w: 2.2, h: 0.9, tex: s.tex('cork', () => T.corkboard()) });
    P.lockers(s, 8.0, 1.71, 2, { n: 8, color: '#45c48b' });
    s.box({ x: 16.9, z: 1.7, w: 0.5, h: 0.7, d: 0.35, color: '#c9d1d8', round: 0.04 });
    P.plant(s, -17.4, 0, { big: 0.9 }); P.plant(s, 17.4, 0, { big: 0.9 });
    P.trashBin(s, 4.5, 1.55, { color: '#3e86f5' });
    // ----- classroom
    P.board(s, -12, -13, 0, { y: 0.8, w: 3.4, h: 1.1, tex: s.tex('chalk', () => T.chalkboard()), frame: '#9b6b43' });
    P.desk(s, -12, -10.9, 0, { w: 1.3, color: '#b98552', legs: '#7a5232' });
    for (const z of [-8.6, -6.6, -4.6]) for (const x of [-15.6, -13.6, -10.4, -8.4]) P.schoolDesk(s, x, z, 0, { seat: ['#e94f4f', '#3e86f5', '#45c48b', '#ffc93c'][Math.abs(Math.round(x + z)) % 4] });
    P.bookshelf(s, -17.81, -8.0, 1, { w: 2.4, h: 1.2 });
    P.globe(s, -7.2, -12.0);
    s.box({ x: -7.2, z: -12.0, w: 0.5, h: 0.5, d: 0.5, color: '#b98552', collide: true });
    P.plant(s, -6.7, -2.8);
    P.windowW(s, -18, -11.4, 1, { w: 1.3, curtain: '#f0b45a' }); P.windowW(s, -18, -4.4, 1, { w: 1.3, curtain: '#f0b45a' });
    P.frameArt(s, -6.09, -10, 3, { y: 1.1, w: 0.9, h: 0.7, seed: 31 }); P.frameArt(s, -6.09, -4.5, 3, { y: 1.1, w: 0.9, h: 0.7, seed: 32 });
    // ----- library
    const books = s.tex('books', () => T.books(['#e94f4f', '#ffb938', '#3e86f5', '#45c48b', '#9a6cf0', '#ff7fb0', '#fdfdfd', '#2d3a6b']));
    for (const x of [-4.2, 0, 4.2]) P.bookshelf(s, x, -12.81, 0, { w: 2.6, h: 2.1, booksTex: books });
    for (const x of [-3, 3]) { P.bookshelf(s, x, -9.31, 0, { w: 3.0, h: 1.6, booksTex: books }); P.bookshelf(s, x, -9.69, 2, { w: 3.0, h: 1.6, booksTex: books }); }
    P.diningSet(s, -2.8, -5.2, 0, { w: 1.6, d: 0.85, chairColor: '#45c48b' });
    P.diningSet(s, 2.8, -5.2, 0, { w: 1.6, d: 0.85, chairColor: '#45c48b' });
    P.beanbag(s, -5.0, -3.0, { color: '#ff7fb0' }); P.beanbag(s, 5.0, -3.0, { color: '#ffc93c' });
    P.globe(s, 0, -3.0); P.plant(s, 5.4, -12.0);
    // ----- art room
    P.easel(s, 9, -10.6, 0, { seed: 41 }); P.easel(s, 11.4, -10.6, 0, { seed: 42 }); P.easel(s, 13.8, -10.6, 0, { seed: 43 });
    const splat = s.tex('t-splat', () => T.splatter('#f6f3ee', ['#2f5bea', '#ff8a2b', '#f0468f', '#ffe14d', '#23b5a5'], { count: 18, seed: 13 }));
    P.coffeeTable(s, 11.5, -6.2, 0, { w: 3.2, d: 1.0, h: 0.52, top: '#ffffff', color: '#7a5232' });
    s.box({ x: 11.5, z: -6.2, y: 0.52, w: 3.2, h: 0.01, d: 1.0, tex: splat, tile: 1.2, collide: false, cast: false });
    for (const [jx, c] of [[10.4, '#2f5bea'], [11.0, '#ff8a2b'], [12.2, '#f0468f'], [12.8, '#ffe14d']]) s.cyl({ x: jx, z: -6.2, y: 0.53, r: 0.08, h: 0.16, color: c, collide: false });
    for (const sx of [10, 11.5, 13]) { P.stool(s, sx, -5.2, { color: '#ffffff' }); P.stool(s, sx, -7.2, { color: '#ffffff' }); }
    P.kitchenRun(s, 17.75, -6.5, 3, { len: 3, upper: false, sink: 0, color: '#ffe14d' });
    P.pedestal(s, 8.0, -3.1, { statue: 'cube', tint: '#ff7fb0' });
    P.bookshelf(s, 17.81, -11.3, 3, { w: 2.2, h: 1.4, booksTex: s.tex('artbooks', () => T.books(['#2f5bea', '#ff8a2b', '#f0468f', '#ffe14d', '#23b5a5', '#ffffff'], { back: '#f6f3ee', seed: 5 })) });
    P.windowW(s, 9.0, -13, 0, { w: 1.2, curtain: null }); P.windowW(s, 14.4, -13, 0, { w: 1.2, curtain: null });
    // ----- science lab
    for (const [x, z] of [[-13.5, 5.2], [-8.5, 5.2], [-13.5, 8.4], [-8.5, 8.4]]) {
      P.coffeeTable(s, x, z, 0, { w: 3.0, d: 0.9, h: 0.55, color: '#dcd7cf', top: '#2a2733' });
      for (const sx of [-1, 0, 1]) P.stool(s, x + sx, z + 0.75, { color: '#3e86f5' });
    }
    s.cyl({ x: -13.0, z: 5.2, y: 0.55, r: 0.06, rTop: 0.03, h: 0.2, color: '#9be2ff', collide: false });
    s.cyl({ x: -8.0, z: 8.4, y: 0.55, r: 0.06, rTop: 0.03, h: 0.2, color: '#b9f0a8', collide: false });
    P.board(s, -11, 13, 2, { y: 0.9, w: 3.0, h: 1.1, tex: s.tex('periodic', () => T.tiles(['#ffc93c', '#9be2ff', '#ffb3c7', '#b9f0a8', '#ffffff'], '#2a2733', { n: 8, radius: 1, gap: 3 })), frame: '#2a2733' });
    P.kitchenRun(s, -17.75, 9.5, 1, { len: 4, upper: false, sink: 0.6, color: '#2a2733' });
    s.box({ x: -6.0, z: 12.55, w: 1.2, h: 0.6, d: 0.5, tex: s.tex('cab-#2a2733', () => T.cabinets('#2a2733')), tile: 0.6, hideTop: false });
    s.box({ x: -6.0, z: 12.55, y: 0.6, w: 1.1, h: 0.55, d: 0.42, tex: s.tex('fishtank', () => T.waves(['#7fd3f0', '#5fbfe6', '#a8e6ff'], { n: 2, amp: 6 })), tile: 0.6, collide: false });
    P.plant(s, -4.7, 2.8);
    // ----- cafeteria
    for (const x of [1.5, 7, 12.5]) for (const z of [6.0, 9.8]) P.cafeteriaTable(s, x, z, 0, { len: 3.0, bench: x === 7 ? '#ffc93c' : '#3e86f5' });
    P.kitchenRun(s, 17.75, 8.0, 3, { len: 5, upper: false, color: '#d9dde2' });
    for (let i = 0; i < 4; i++) s.box({ x: 17.75, z: 6.4 + i * 1.0, y: 0.67, w: 0.35, h: 0.02, d: 0.45, color: ['#e94f4f', '#ffc93c', '#45c48b', '#3e86f5'][i], collide: false, cast: false });
    P.vending(s, -2.6, 12.6, 2, { color: '#e94f4f' }); P.vending(s, -1.7, 12.6, 2, { color: '#3e86f5' });
    P.trashBin(s, 16.5, 12.4); P.trashBin(s, -3.3, 3.0, { color: '#3e86f5' });
    P.plant(s, 17.3, 12.4);
    P.frameArt(s, 6.5, 13, 2, { y: 1.3, w: 2.0, h: 0.8, seed: 51 });
    P.clutter(s, 34, P.CLUTTER.school, 11);
  },
};

const MARKET = {
  id: 'market', name: 'Supermarket', level: 'Hard', big: true,
  blurb: 'Long aisles, freezers, produce and a stockroom',
  swatch: ['#45c48b', '#ffc93c', '#e94f4f', '#3e86f5', '#c99a62'],
  size: [40, 28], wallH: 3.4,
  outside: '#a8cf8f', bg: '#cfeaff',
  light: { sky: '#ffffff', ground: '#cfcac2', hemi: 1.6, sun: 1.9, sunPos: [14, 24, 10] },
  floor: { tile: 2, color: '#dedad3', tex: () => null },
  dock: { x: 16, z: 2.5 }, spawn: { x: -15, z: 6.2 },
  diff: { bots: 7, seekers: 4, hide: 90, seek: 100, skill: 1.15, seekBots: 8, seekTime: 180, botQ: [0.6, 0.94], seekQ: [0.82, 0.98] },
  build(s, T) {
    const H = 3.4;
    const W = {
      sales: { tex: s.tex('w-sales', () => T.wainscot('#f7f7f2', '#45c48b', { frac: 0.3 })), tile: H },
      store: { tex: s.tex('w-store', () => T.solid('#bdb8b0', 64, 10)), tile: 2 },
      office: { tex: s.tex('w-office', () => T.wainscot('#efe6d2', '#9b6b43')), tile: H },
    };
    s.floor(-20, -14, 20, 8, s.tex('f-sales', () => T.checker('#f2f2f2', '#d9dde2')), 2.4);
    s.floor(-20, 8, 13, 14, s.tex('f-store', () => T.speckle('#b8b3ab', ['#8f8a82', '#d0cbc3'])), 2);
    s.floor(13, 8, 20, 14, s.tex('f-office', () => T.carpet('#7f96b2')), 1);
    outerWalls(s, H, {
      n: [[-20.3, 20.3, W.sales]],
      s: [[-20.3, 13, W.store], [13, 20.3, W.office]],
      w: [[-14, 8, W.sales], [8, 14, W.store]],
      e: [[-14, 8, W.sales], [8, 14, W.office]],
    });
    const t = 0.2;
    s.wall(-20, 8, 13, 8, { h: H, t, n: W.sales, s: W.store, doors: [{ at: -12, w: 2.4, h: 2.2 }, { at: 6, w: 2.4, h: 2.2 }] });
    s.wall(13, 8, 20, 8, { h: H, t, n: W.sales, s: W.office, doors: [{ at: 16.5, w: 1.6 }] });
    s.wall(13, 8, 13, 14, { h: H, t, w: W.store, e: W.office, doors: [{ at: 11, w: 1.6 }] });

    // freezers along the back wall
    for (const x of [-12, -6, 0, 6, 12]) P.freezer(s, x, -13.58, 0, { len: 5 });
    // produce along the west wall
    const prods = [['#e94f4f', '#c22f3a'], ['#ff8a2b', '#ffb24a'], ['#45c48b', '#2f9e57'], ['#ffe14d', '#f2c230'], ['#9a6cf0', '#6f45c4'], ['#e94f4f', '#45c48b']];
    [-11, -8.2, -5.4, -2.6, 0.2, 3].forEach((z, i) => P.produceStand(s, -19.62, z, 1, { colors: prods[i], seed: i + 1 }));
    P.produceStand(s, -15.6, -6.5, 0, { colors: prods[2], seed: 9 }); P.produceStand(s, -15.6, -7.2, 2, { colors: prods[3], seed: 10 });
    P.produceStand(s, -15.6, -1.5, 0, { colors: prods[0], seed: 11 }); P.produceStand(s, -15.6, -2.2, 2, { colors: prods[1], seed: 12 });
    // aisles
    [-11, -7, -3, 1, 5, 9].forEach((x, i) => P.storeShelf(s, x, -3.2, 1, { len: 10, seed: i * 3 + 1 }));
    // hanging aisle signs
    [-9, -5, -1, 3, 7].forEach((x, i) => s.box({ x, z: -3.2, y: 2.5, w: 1.6, h: 0.4, d: 0.04, color: ['#e94f4f', '#3e86f5', '#45c48b', '#ffc93c', '#9a6cf0'][i], collide: false }));
    // bakery
    const bread = [['#d9a05b', '#c4884a'], ['#e8c18a', '#d9a05b'], ['#b9773f', '#d9a05b']];
    [-11, -8, -5].forEach((z, i) => P.produceStand(s, 19.62, z, 3, { colors: bread[i], seed: 20 + i }));
    s.box({ x: 15.5, z: -9, w: 1.8, h: 0.6, d: 0.7, color: '#7a5232', hideTop: true });
    s.box({ x: 15.5, z: -9, y: 0.6, w: 1.7, h: 0.4, d: 0.6, color: '#d6f0f7', collide: false });
    s.collider(14.6, 0.6, -9.35, 16.4, 1.0, -8.65);
    // checkouts
    for (const x of [-12, -7, -2, 3]) P.checkout(s, x, 5.2, 0, { color: '#3e86f5' });
    // entrance and promos
    for (let i = 0; i < 4; i++) P.cart(s, 15.2 + i * 0.6, 5.6, 0);
    P.canPyramid(s, 13.2, 0.2, { colors: ['#e94f4f', '#ffffff'] });
    P.canPyramid(s, 16.4, -2.0, { colors: ['#3e86f5', '#ffc93c'] });
    P.boxStack(s, 13.4, -3.4, { n: 3, seed: 4 }); P.boxStack(s, 12.6, -3.2, { n: 2, seed: 5 });
    P.plant(s, 19.2, 7.2, { big: 1 }); P.plant(s, -19.2, 7.2, { big: 1 });
    P.windowW(s, 17, -14, 0, { w: 2.4, h: 1.2, y: 1.2, curtain: null });
    // stockroom
    let seed = 1;
    for (const x of [-18.2, -15.4, -9.4, -6.6, -3.8, 0.8, 3.6, 8.4, 11.2]) for (const z of [9.5, 12.6]) { if ((x === -9.4 && z === 9.5) || (x === 3.6 && z === 9.5)) continue; P.pallet(s, x, z, 0, { seed: seed++, rows: 1 + (seed % 3) }); }
    s.box({ x: -1.6, z: 11.2, w: 0.9, h: 0.8, d: 1.4, color: '#ffc93c', round: 0.06 });
    s.box({ x: -1.6, z: 10.35, w: 0.8, h: 1.8, d: 0.08, color: '#2a2733', collide: false });
    s.box({ x: -1.6, z: 11.3, y: 0.8, w: 0.7, h: 0.6, d: 0.6, color: '#2a2733', collide: false });
    // office
    P.desk(s, 16.5, 13.5, 2, { w: 1.2 }); P.chair(s, 16.5, 12.8, 0, { color: '#2a2733' });
    for (const z of [9.2, 9.8]) s.box({ x: 19.65, z, w: 0.6, h: 1.1, d: 0.55, tex: s.tex('cab-#9aa3ad', () => T.cabinets('#9aa3ad')), tile: 0.55 });
    s.cyl({ x: 14.0, z: 13.5, r: 0.17, h: 0.9, color: '#f4f2ee' }); s.cyl({ x: 14.0, z: 13.5, y: 0.9, r: 0.15, h: 0.4, color: '#9be2ff', collide: false });
    P.plant(s, 19.4, 13.4);
    P.frameArt(s, 19.92, 11.5, 3, { y: 1.1, w: 0.9, h: 0.6, seed: 61 });
    P.clutter(s, 32, P.CLUTTER.market, 13);
  },
};

const MUSEUM = {
  id: 'museum', name: 'Museum', level: 'Hard', big: true,
  blurb: 'Statues, planets, a dinosaur and a gift shop',
  swatch: ['#8e2b3b', '#141a3d', '#f1eee9', '#ffc93c', '#2f5bea'],
  size: [40, 30], wallH: 4.0,
  outside: '#a3cf8c', bg: '#d6ecff',
  light: { sky: '#fffaf0', ground: '#cfc7b8', hemi: 1.55, sun: 2.0, sunPos: [-12, 26, 10] },
  floor: { tile: 2, color: '#e9e4da', tex: () => null },
  dock: { x: 0, z: 10 }, spawn: { x: 0, z: -11.5 },
  diff: { bots: 7, seekers: 4, hide: 90, seek: 100, skill: 1.2, seekBots: 8, seekTime: 180, botQ: [0.6, 0.95], seekQ: [0.84, 0.98] },
  build(s, T) {
    const H = 4.0;
    const W = {
      hall: { tex: s.tex('w-hall', () => T.wainscot('#efe9df', '#cfc6b8', { rail: '#d9a520' })), tile: H },
      classic: { tex: s.tex('w-classic', () => T.wainscot('#8e2b3b', '#5b1a26', { rail: '#d9a520' })), tile: H },
      space: { tex: s.tex('w-space', () => T.dots('#141a3d', ['#ffffff', '#ffe9a8', '#9be2ff'], { n: 6, r: 0.03 })), tile: 1.2 },
      modern: { tex: s.tex('w-modern', () => T.solid('#f7f7f4', 64, 4)), tile: 2 },
      gift: { tex: s.tex('w-gift', () => T.stripes(['#ffe27a', '#ffffff'], { dir: 'v' })), tile: 0.8 },
    };
    s.floor(-7, -15, 7, 15, s.tex('f-marble', () => T.marble('#f1eee9', '#cbc4b8')), 3);
    s.floor(-20, -15, -7, 0, s.tex('f-dwood', () => T.planks(['#7a5232', '#6d4a2c', '#855b38'], { seed: 4 })), 1.6);
    s.floor(-20, 0, -7, 15, s.tex('f-space', () => T.carpet('#1e2550')), 1);
    s.floor(7, -15, 20, 0, s.tex('f-conc', () => T.speckle('#d4d0c8', ['#bcb7ae', '#e4e0d8'])), 2);
    s.floor(7, 0, 20, 15, s.tex('f-gift', () => T.checker('#ffffff', '#ffe27a')), 1.4);
    outerWalls(s, H, {
      n: [[-20.3, -7, W.classic], [-7, 7, W.hall], [7, 20.3, W.modern]],
      s: [[-20.3, -7, W.space], [-7, 7, W.hall], [7, 20.3, W.gift]],
      w: [[-15, 0, W.classic], [0, 15, W.space]],
      e: [[-15, 0, W.modern], [0, 15, W.gift]],
    });
    const t = 0.24, dh = 2.7;
    s.wall(-7, -15, -7, 0, { h: H, t, w: W.classic, e: W.hall, doors: [{ at: -7.5, w: 3, h: dh }], trim: '#d9a520' });
    s.wall(-7, 0, -7, 15, { h: H, t, w: W.space, e: W.hall, doors: [{ at: 7.5, w: 3, h: dh }], trim: '#d9a520' });
    s.wall(7, -15, 7, 0, { h: H, t, w: W.hall, e: W.modern, doors: [{ at: -7.5, w: 3, h: dh }], trim: '#d9a520' });
    s.wall(7, 0, 7, 15, { h: H, t, w: W.hall, e: W.gift, doors: [{ at: 7.5, w: 3, h: dh }], trim: '#d9a520' });
    s.wall(-20, 0, -7, 0, { h: H, t, n: W.classic, s: W.space, doors: [{ at: -13.5, w: 2, h: dh }], trim: '#d9a520' });
    s.wall(7, 0, 20, 0, { h: H, t, n: W.modern, s: W.gift, doors: [{ at: 13.5, w: 2, h: dh }], trim: '#d9a520' });

    // ----- great hall
    for (const x of [-4.6, 4.6]) for (const z of [-12, -3, 3, 12]) P.pillar(s, x, z, { h: H });
    P.dinosaur(s, 0, -0.5, 0);
    P.ropeLine(s, -3.2, -2.3, 3.2, -2.3); P.ropeLine(s, -3.2, 1.3, 3.2, 1.3);
    P.bench(s, 0, 6.2, 0, { w: 1.8 }); P.bench(s, 0, -7.4, 2, { w: 1.8 });
    P.pedestal(s, -2.6, 11.2, { statue: 'bust', w: 0.7, h: 1.0 }); P.pedestal(s, 2.6, 11.2, { statue: 'vase', w: 0.7, h: 1.0 });
    P.pedestal(s, -2.6, -11.4, { statue: 'ring', tint: '#d9a520' }); P.pedestal(s, 2.6, -11.4, { statue: 'bust' });
    s.box({ x: 0, z: 13.9, w: 2.4, h: 0.75, d: 0.6, tex: s.tex('desk-info', () => T.cabinets('#7a5232', { handle: '#d9a520' })), tile: 0.8, hideTop: true });
    P.plant(s, -6.2, 14.2, { big: 1.1 }); P.plant(s, 6.2, 14.2, { big: 1.1 }); P.plant(s, -6.2, -14.2, { big: 1.1 }); P.plant(s, 6.2, -14.2, { big: 1.1 });
    // ----- classical gallery
    const gold = '#d9a520';
    [-18, -14.8, -11.6, -8.6].forEach((x, i) => P.frameArt(s, x, -15, 0, { y: 1.2, w: 1.6, h: 1.2, seed: 70 + i, frame: gold, palette: ['#f2e6cf', '#8e2b3b', '#2d3a6b', '#d9a520', '#5b7a4b'] }));
    [-12, -8, -4].forEach((z, i) => P.frameArt(s, -20, z, 1, { y: 1.2, w: 1.4, h: 1.0, seed: 80 + i, frame: gold, palette: ['#f2e6cf', '#5b1a26', '#3a5a7a', '#d9a520'] }));
    P.pedestal(s, -16, -10, { statue: 'bust' }); P.pedestal(s, -12, -10, { statue: 'vase', tint: '#e8dcc8' });
    P.pedestal(s, -16, -5, { statue: 'vase' }); P.pedestal(s, -12, -5, { statue: 'bust', tint: '#e8dcc8' });
    P.pedestal(s, -9.6, -12.6, { statue: 'bust' });
    P.bench(s, -14, -7.5, 1, { w: 1.6, color: '#5b1a26' });
    P.ropeLine(s, -19.2, -13.6, -8.2, -13.6);
    // ----- space gallery
    P.rocket(s, -17.6, 11.8, { h: 3.4 });
    s.circle(-17.6, 11.8, 0.45, 0, 3.4);
    P.pedestal(s, -14, 4, { statue: 'planet', tint: '#e07a4f' }); P.pedestal(s, -10.5, 4, { statue: 'planet', tint: '#3e86f5' });
    P.pedestal(s, -14, 8.5, { statue: 'planet', tint: '#d9b07a' }); P.pedestal(s, -10.5, 8.5, { statue: 'planet', tint: '#9a6cf0' });
    P.pedestal(s, -9.4, 13.2, { statue: 'none', w: 0.8 }); s.sphere({ x: -9.4, z: 13.2, y: 0.8, r: 0.3, sy: 0.8, color: '#6f6a64', collide: false });
    s.sphere({ x: -13.5, z: 6.5, y: 2.6, r: 0.75, color: '#ffc93c', collide: false });
    P.bench(s, -18.6, 5.5, 1, { w: 1.6, color: '#2d3a6b' });
    P.frameArt(s, -20, 2.5, 1, { y: 1.3, w: 1.6, h: 1.0, seed: 90, palette: ['#141a3d', '#ffffff', '#ffc93c', '#9be2ff', '#e07a4f'] });
    // ----- modern art
    [10, 14, 18].forEach((x, i) => P.frameArt(s, x, -15, 0, { y: 1.1, w: 2.4, h: 1.6, seed: 100 + i, frame: '#ffffff', palette: ['#ffffff', '#2f5bea', '#ff8a2b', '#f0468f', '#ffe14d', '#1d1a33'] }));
    s.box({ x: 13, z: -6.2, w: 3.2, h: 2.2, d: 0.16, tex: s.tex('stripe-wall', () => T.stripes(['#2f5bea', '#ffffff', '#ff8a2b', '#ffffff'], { dir: 'v' })), tile: 1.2 });
    s.box({ x: 9.6, z: -10.5, w: 1.0, h: 1.0, d: 1.0, color: '#ffe14d' });
    s.sphere({ x: 17.5, z: -10.6, r: 0.75, color: '#f0468f' });
    s.torus({ x: 17.2, z: -3.2, R: 0.8, r: 0.18, color: '#2f5bea', flat: false });
    s.collider(16.2, 0, -3.4, 18.2, 2.0, -3.0);
    P.pedestal(s, 10.0, -2.8, { statue: 'cube', tint: '#23b5a5' });
    P.bench(s, 13, -3.2, 0, { w: 1.6, color: '#1d1a33' });
    // ----- gift shop
    P.storeShelf(s, 11, 8.6, 1, { len: 4.4, seed: 30, color: '#ffffff' });
    P.storeShelf(s, 15, 8.6, 1, { len: 4.4, seed: 31, color: '#ffffff' });
    P.checkout(s, 9.6, 13.6, 2, { color: '#ffc93c' });
    for (const [px, pz, c] of [[18.8, 3.0, '#ff9ec4'], [19.1, 3.6, '#9be2ff'], [18.6, 3.7, '#ffe27a'], [19.2, 2.6, '#b9f0a8']]) s.sphere({ x: px, z: pz, r: 0.25, color: c, collide: false });
    s.cyl({ x: 18.9, z: 3.2, r: 0.7, h: 0.35, color: '#7a5232' });
    s.box({ x: 19.75, z: 10.5, w: 0.4, h: 1.5, d: 1.4, tex: s.tex('postcards', () => T.tiles(['#ffffff', '#ffe27a', '#9be2ff', '#ffb3c7', '#b9f0a8'], '#7a5232', { n: 4 })), tile: 0.7 });
    P.plant(s, 19.3, 14.3);
    P.clutter(s, 30, P.CLUTTER.museum, 17);
  },
};

export const STAGES = [...SMALL_STAGES, HOUSE, SCHOOL, MARKET, MUSEUM];
