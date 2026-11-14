import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Parametric furniture catalog. Every builder receives p = { w, d, h, color, elev }
// in centimetres and returns a THREE.Group with this local convention:
//   origin = floor centre of the footprint, x = width, z = depth (front faces +z), y = up.
// Resizing an item simply rebuilds it with new parameters.

const materialCache = new Map();
export function mat(color, roughness = 0.7, metalness = 0, extra = {}) {
  const key = `${color}|${roughness}|${metalness}|${JSON.stringify(extra)}`;
  if (!materialCache.has(key)) {
    materialCache.set(key, new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }));
  }
  return materialCache.get(key);
}
const shade = (color, amount) => `#${new THREE.Color(color).offsetHSL(0, 0, amount).getHexString()}`;

function add(g, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}
// All helpers take the BOTTOM y (y0), except discZ which takes the centre.
const box = (g, w, h, d, x, y0, z, m) => add(g, new THREE.BoxGeometry(w, h, d), m, x, y0 + h / 2, z);
function soft(g, w, h, d, x, y0, z, m, r = 4) {
  const radius = Math.max(0.2, Math.min(r, w / 2, h / 2, d / 2) - 0.1);
  return add(g, new RoundedBoxGeometry(w, h, d, 3, radius), m, x, y0 + h / 2, z);
}
const cyl = (g, r, h, x, y0, z, m, seg = 24, rBottom = r) =>
  add(g, new THREE.CylinderGeometry(r, rBottom, h, seg), m, x, y0 + h / 2, z);
function discZ(g, r, t, x, yc, z, m, seg = 28) {
  const mesh = add(g, new THREE.CylinderGeometry(r, r, t, seg), m, x, yc, z);
  mesh.rotation.x = Math.PI / 2;
  return mesh;
}
function legs(g, w, d, h, inset, m, r = 2) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, r, h, sx * (w / 2 - inset), 0, sz * (d / 2 - inset), m, 12);
}
function seeded(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

const C = {
  wood: '#b88959', walnut: '#6b4a32', oak: '#c9a77c', white: '#efece4', black: '#1c201e',
  steel: '#a9aeab', brass: '#c49b52', ceramic: '#f4f2ec', linen: '#f3f0e8', carcass: '#ece8df',
};
const M = {
  wood: () => mat(C.wood, 0.6), walnut: () => mat(C.walnut, 0.55), oak: () => mat(C.oak, 0.6),
  white: () => mat(C.white, 0.5), black: () => mat(C.black, 0.45), steel: () => mat(C.steel, 0.3, 0.8),
  brass: () => mat(C.brass, 0.3, 0.8), ceramic: () => mat(C.ceramic, 0.25), linen: () => mat(C.linen, 0.9),
  screen: () => mat('#0d1413', 0.15, 0.3, { emissive: '#0b2a33', emissiveIntensity: 0.6 }),
  glass: () => mat('#a8cfd0', 0.1, 0, { transparent: true, opacity: 0.32, depthWrite: false }),
  mirror: () => mat('#dfe8ea', 0.05, 1),
  glow: color => mat(color, 0.4, 0, { emissive: color, emissiveIntensity: 1.4 }),
};
const SLEEVES = ['#d86b4f', '#e5ad3f', '#2c5e55', '#4a7ca8', '#8e5aa8', '#e7e1d3', '#1f2a2f', '#c9443a', '#6aa36f'];

// ---------- shared sub-builders ----------
function bed(p, pillows) {
  const g = new THREE.Group();
  const { w, d, h } = p;
  box(g, w, 22, d, 0, 8, 0, M.wood());
  legs(g, w, d, 8, 6, mat('#3a3330'), 2.5);
  soft(g, w - 4, 22, d - 6, 0, 30, 2, M.linen(), 5);
  soft(g, w + 4, h, 8, 0, 0, -d / 2 + 4, mat(p.color, 0.85), 3);
  soft(g, w - 2, 5, d * 0.62, 0, 51, d / 2 - 2 - d * 0.31, mat(shade(p.color, 0.12), 0.9), 2);
  const pw = (w - 16) / pillows - 4;
  for (let i = 0; i < pillows; i++) {
    soft(g, pw, 12, 38, -w / 2 + 10 + (pw + 4) * i + pw / 2, 52, -d / 2 + 30, M.white(), 5);
  }
  return g;
}
function chairAt(g, x, z, rotY, color, s = 1) {
  const c = new THREE.Group();
  c.position.set(x, 0, z);
  c.rotation.y = rotY;
  c.scale.setScalar(s);
  g.add(c);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(c, 1.5, 44, sx * 18, 0, sz * 18, M.black(), 10);
  soft(c, 44, 5, 44, 0, 43, 0, mat(color, 0.85), 2);
  soft(c, 42, 38, 4, 0, 50, -20, mat(color, 0.85), 2);
  return c;
}
function blackKeys(g, width, y, zc, len) {
  const whiteW = 2.3;
  const n = Math.floor(width / whiteW);
  for (let i = 0; i < n - 1; i++) {
    if ([0, 1, 3, 4, 5].includes(i % 7)) box(g, 1.3, 1.3, len, -width / 2 + (i + 1) * whiteW, y, zc, M.black());
  }
}
function baseCabinet(g, p, kind = 'drawers', top = true) {
  const { w, d, h } = p;
  const front = mat(p.color, 0.5);
  box(g, w, 10, d - 6, 0, 0, -3, mat('#3d3f3a', 0.8));
  box(g, w, h - 14, d - 2, 0, 10, -1, mat(C.carcass, 0.6));
  if (top) box(g, w, 4, d + 2, 0, h - 4, 1, mat('#ece6da', 0.35));
  const fh = h - 16;
  if (kind === 'drawers') {
    let y = 11;
    for (const part of [0.25, 0.33, 0.42]) {
      const hh = fh * part;
      box(g, w - 1, hh - 1, 2, 0, y, d / 2, front);
      box(g, w * 0.6, 1.2, 1.2, 0, y + hh - 5, d / 2 + 1.6, M.steel());
      y += hh;
    }
  } else {
    const n = Math.max(1, Math.round(w / 60));
    const dw = w / n;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + dw * (i + 0.5);
      box(g, dw - 1, fh, 2, x, 11, d / 2, front);
      box(g, dw - 10, 1.2, 1.2, x, 11 + fh - 5, d / 2 + 1.6, M.steel());
    }
  }
}
function cabinetDoors(g, w, y0, hh, z, color, handleAtTop = false) {
  const n = Math.max(1, Math.round(w / 55));
  const dw = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + dw * (i + 0.5);
    box(g, dw - 1, hh - 1, 2, x, y0, z, mat(color, 0.5));
    const hx = x + (i % 2 === 0 ? dw / 2 - 5 : -dw / 2 + 5);
    box(g, 1.4, Math.min(30, hh * 0.3), 1.4, n === 1 ? x + dw / 2 - 5 : hx,
      handleAtTop ? y0 + 4 : y0 + hh - Math.min(30, hh * 0.3) - 4, z + 1.7, M.steel());
  }
}

// ---------- catalog ----------
export const categories = [
  { id: 'bedroom', name: 'חדר שינה', icon: '🛏️' },
  { id: 'kids', name: 'ילדים', icon: '🧸' },
  { id: 'living', name: 'סלון', icon: '🛋️' },
  { id: 'audio', name: 'מוזיקה וסאונד', icon: '🎸' },
  { id: 'work', name: 'עבודה', icon: '💻' },
  { id: 'dining', name: 'פינת אוכל', icon: '🍽️' },
  { id: 'kitchen', name: 'מטבח', icon: '🍳' },
  { id: 'bath', name: 'אמבטיה וכביסה', icon: '🛁' },
  { id: 'outdoor', name: 'מרפסת', icon: '🌿' },
  { id: 'decor', name: 'עיצוב ותאורה', icon: '🖼️' },
];

const item = (def) => ({ dims: ['w', 'd', 'h'], w: def.size.w, d: def.size.d, h: def.size.h, ...def });

export const catalog = [
  // ===== Bedroom =====
  item({ id: 'bed-double', cat: 'bedroom', icon: '🛏️', name: 'מיטה זוגית (הורים)', color: '#4a7c74',
    size: { w: 160, d: 200, h: 105 }, min: { w: 120, d: 180, h: 60 }, max: { w: 220, d: 220, h: 140 },
    build: p => bed(p, 2) }),
  item({ id: 'bed-single', cat: 'bedroom', icon: '🛏️', name: 'מיטת יחיד / נוער', color: '#d86b4f',
    size: { w: 90, d: 190, h: 85 }, min: { w: 70, d: 160, h: 50 }, max: { w: 140, d: 210, h: 120 },
    build: p => bed(p, 1) }),
  item({ id: 'nightstand', cat: 'bedroom', icon: '🗄️', name: 'שידת לילה + מנורה', color: '#d9c7a8',
    size: { w: 50, d: 40, h: 55 }, min: { w: 30, d: 30, h: 35 }, max: { w: 80, d: 55, h: 75 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      legs(g, w, d, 10, 4, mat('#3a3330'), 1.5);
      box(g, w, h - 10, d, 0, 10, 0, mat(p.color, 0.6));
      const fh = (h - 14) / 2;
      for (let i = 0; i < 2; i++) {
        box(g, w - 4, fh - 2, 1.5, 0, 12 + i * fh, d / 2 + 0.5, mat(shade(p.color, 0.05), 0.55));
        box(g, 12, 1.5, 1.5, 0, 12 + i * fh + fh / 2, d / 2 + 2, M.brass());
      }
      cyl(g, 6, 2, -w / 4, h, -d / 6, M.brass());
      cyl(g, 0.8, 24, -w / 4, h + 2, -d / 6, M.brass(), 8);
      cyl(g, 7, 15, -w / 4, h + 22, -d / 6, mat('#f6e7c8', 0.9, 0, { emissive: '#ffcf86', emissiveIntensity: 0.35 }), 24, 10);
      return g;
    } }),
  item({ id: 'dresser', cat: 'bedroom', icon: '🗄️', name: 'שידה / קומודה', color: '#e5ad3f',
    size: { w: 120, d: 50, h: 85 }, min: { w: 60, d: 35, h: 50 }, max: { w: 220, d: 65, h: 130 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      legs(g, w, d, 10, 5, mat('#3a3330'), 1.8);
      box(g, w, h - 12, d, 0, 10, 0, mat(C.carcass, 0.6));
      box(g, w + 2, 2, d + 2, 0, h - 2, 0, M.wood());
      const cols = w >= 100 ? 2 : 1, rows = Math.max(2, Math.round((h - 14) / 25));
      const fw = (w - 4) / cols, fh = (h - 16) / rows;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const x = -w / 2 + 2 + fw * (c + 0.5);
        box(g, fw - 2, fh - 2, 1.5, x, 12 + r * fh, d / 2 + 0.5, mat(p.color, 0.5));
        box(g, 14, 1.5, 1.5, x, 12 + r * fh + fh * 0.62, d / 2 + 2, M.brass());
      }
      return g;
    } }),
  item({ id: 'wardrobe', cat: 'bedroom', icon: '🚪', name: 'ארון בגדים', color: '#c8b8a0',
    size: { w: 180, d: 60, h: 240 }, min: { w: 50, d: 45, h: 150 }, max: { w: 400, d: 70, h: 270 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      box(g, w, h, d - 2, 0, 0, -1, mat(C.carcass, 0.6));
      box(g, w - 4, 10, 2, 0, 0, d / 2 - 2, mat('#3d3f3a', 0.8));
      cabinetDoors(g, w, 10, h - 12, d / 2 - 1, p.color);
      return g;
    } }),

  // ===== Kids =====
  item({ id: 'bunk-bed', cat: 'kids', icon: '🪜', name: 'מיטת קומותיים', color: '#4a7ca8',
    size: { w: 95, d: 200, h: 165 }, min: { w: 80, d: 180, h: 140 }, max: { w: 140, d: 210, h: 190 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p; const wood = mat(C.oak, 0.6);
      const up = Math.max(90, h - 65);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 6, h, 6, sx * (w / 2 - 3), 0, sz * (d / 2 - 3), wood);
      for (const y of [18, up]) {
        box(g, w, 6, d, 0, y, 0, wood);
        soft(g, w - 8, 16, d - 8, 0, y + 6, 0, M.linen(), 4);
        soft(g, w - 10, 4, d * 0.55, 0, y + 22, d / 2 - d * 0.3, mat(p.color, 0.85), 2);
        soft(g, w - 30, 10, 30, 0, y + 22, -d / 2 + 25, M.white(), 4);
      }
      box(g, 3, 18, d - 6, -w / 2 + 1.5, up + 24, 0, wood);
      box(g, 3, 18, d - 60, w / 2 - 1.5, up + 24, -30, wood);
      for (const z of [d / 2 - 50, d / 2 - 12]) box(g, 4, up + 40, 4, w / 2 + 2, 0, z, wood);
      for (let y = 30; y < up + 30; y += 28) box(g, 4, 3, 38, w / 2 + 2, y, d / 2 - 31, wood);
      return g;
    } }),
  item({ id: 'crib', cat: 'kids', icon: '👶', name: 'מיטת תינוק', color: '#9fd0c4',
    size: { w: 66, d: 126, h: 95 }, min: { w: 60, d: 110, h: 80 }, max: { w: 80, d: 150, h: 110 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p; const wood = mat('#efe8dc', 0.6);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 5, h, 5, sx * (w / 2 - 2.5), 0, sz * (d / 2 - 2.5), wood);
      for (const y of [25, h - 5]) {
        for (const s of [-1, 1]) {
          box(g, w, 5, 3, 0, y, s * (d / 2 - 1.5), wood);
          box(g, 3, 5, d, s * (w / 2 - 1.5), y, 0, wood);
        }
      }
      for (let z = -d / 2 + 9; z < d / 2 - 6; z += 9) for (const s of [-1, 1]) box(g, 2.2, h - 35, 2.2, s * (w / 2 - 1.5), 30, z, wood);
      for (let x = -w / 2 + 9; x < w / 2 - 6; x += 9) for (const s of [-1, 1]) box(g, 2.2, h - 35, 2.2, x, 30, s * (d / 2 - 1.5), wood);
      box(g, w - 6, 3, d - 6, 0, 25, 0, wood);
      soft(g, w - 8, 11, d - 8, 0, 28, 0, mat(p.color, 0.9), 3);
      return g;
    } }),
  item({ id: 'toy-box', cat: 'kids', icon: '🧸', name: 'ארגז צעצועים', color: '#e5ad3f',
    size: { w: 70, d: 40, h: 45 }, min: { w: 40, d: 30, h: 30 }, max: { w: 120, d: 60, h: 70 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      box(g, w, h - 4, d, 0, 0, 0, mat(p.color, 0.6));
      box(g, w + 2, 4, d + 2, 0, h - 4, 0, mat(shade(p.color, -0.08), 0.6));
      const ball = add(g, new THREE.SphereGeometry(8, 20, 14), mat('#d86b4f', 0.5), w / 2 - 12, h + 8, 0);
      ball.castShadow = true;
      box(g, 8, 8, 8, -w / 4, h, 2, mat('#4a7ca8', 0.6));
      box(g, 7, 7, 7, -w / 4 + 6, h + 8, 0, mat('#6aa36f', 0.6));
      return g;
    } }),
  item({ id: 'kids-table', cat: 'kids', icon: '🎨', name: 'שולחן ילדים + 2 כיסאות', color: '#6aa36f',
    size: { w: 70, d: 50, h: 50 }, min: { w: 50, d: 40, h: 40 }, max: { w: 120, d: 80, h: 65 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      box(g, w, 3, d, 0, h - 3, 0, M.white());
      legs(g, w, d, h - 3, 4, mat(p.color, 0.6), 2);
      chairAt(g, 0, d / 2 + 4, Math.PI, '#e5ad3f', 0.6);
      chairAt(g, 0, -d / 2 - 4, 0, '#d86b4f', 0.6);
      return g;
    } }),

  // ===== Living =====
  item({ id: 'sofa', cat: 'living', icon: '🛋️', name: 'ספה ישרה (3 מושבים)', color: '#2c5e55',
    size: { w: 226, d: 94, h: 82 }, min: { w: 120, d: 80, h: 70 }, max: { w: 320, d: 110, h: 100 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      const sofaMat = mat(p.color, 0.75);
      const legMat = M.wood();
      const pMat1 = mat('#d86b4f', 0.85);
      const pMat2 = mat('#e5ad3f', 0.85);

      legs(g, w, d, 12, 18, legMat, 2.2);
      box(g, w - 2, 12, d - 4, 0, 12, 0, sofaMat);
      box(g, w - 2, h - 30, 22, 0, 24, -d / 2 + 11, sofaMat);
      for (const s of [-1, 1]) {
        box(g, 20, 36, d - 6, s * (w / 2 - 10), 24, -1, sofaMat);
      }
      const innerW = w - 42;
      const nSeats = Math.max(1, Math.round(innerW / 60));
      const seatW = innerW / nSeats;
      for (let i = 0; i < nSeats; i++) {
        const cx = -innerW / 2 + seatW * (i + 0.5);
        box(g, seatW - 2, 14, d - 28, cx, 24, 7, sofaMat);
        box(g, seatW - 3, Math.max(20, h - 44), 14, cx, 38, -d / 2 + 27, sofaMat);
      }
      const p1 = box(g, 34, 32, 10, -innerW / 4, 38, -d / 2 + 37, pMat1);
      p1.rotation.set(-0.2, 0.25, -0.15);
      const p2 = box(g, 32, 30, 9, innerW / 4, 38, -d / 2 + 37, pMat2);
      p2.rotation.set(-0.18, -0.22, 0.12);
      return g;
    } }),
  item({ id: 'sofa-corner', cat: 'living', icon: '🛋️', name: 'ספה פינתית (ר׳)', color: '#8e5aa8',
    size: { w: 270, d: 180, h: 82 }, min: { w: 200, d: 150, h: 70 }, max: { w: 360, d: 260, h: 100 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      const fab = mat(p.color, 0.9), fab2 = mat(shade(p.color, -0.05), 0.9);
      const cz = (-d / 2 + 92 + d / 2) / 2;
      soft(g, w, 18, 92, 0, 6, -d / 2 + 46, fab2, 4);
      soft(g, 92, 18, d - 92, w / 2 - 46, 6, cz, fab2, 4);
      soft(g, w, h - 6, 20, 0, 6, -d / 2 + 10, fab2, 6);
      soft(g, 18, 52, 92, -w / 2 + 9, 6, -d / 2 + 46, fab2, 6);
      soft(g, 14, 32, d - 92, w / 2 - 7, 6, cz, fab2, 5);
      const span = w - 18 - 92, n = Math.max(1, Math.round(span / 62)), sw = span / n;
      for (let i = 0; i < n; i++) soft(g, sw - 1, 14, 70, -w / 2 + 18 + sw * (i + 0.5), 24, -d / 2 + 56, fab, 5);
      soft(g, 76, 14, d - 22, w / 2 - 53, 24, -d / 2 + 20 + (d - 22) / 2, fab, 5);
      const bn = Math.max(1, Math.round((w - 22) / 62)), bw = (w - 22) / bn;
      for (let i = 0; i < bn; i++) soft(g, bw - 2, Math.max(20, h - 40), 14, -w / 2 + 18 + bw * (i + 0.5), 38, -d / 2 + 24, fab, 6);
      return g;
    } }),
  item({ id: 'armchair', cat: 'living', icon: '💺', name: 'כורסה מעוצבת', color: '#cf5a3c',
    size: { w: 84, d: 82, h: 78 }, min: { w: 65, d: 65, h: 65 }, max: { w: 110, d: 100, h: 110 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      const chairMat = mat(p.color, 0.72);
      const chairLegMat = M.wood();
      legs(g, w, d, 14, 10, chairLegMat, 1.8);
      box(g, w - 2, 12, d - 4, 0, 14, 0, chairMat);
      box(g, w - 2, h - 28, 18, 0, 26, -d / 2 + 9, chairMat);
      for (const s of [-1, 1]) {
        box(g, 14, 32, d - 6, s * (w / 2 - 7), 26, -1, chairMat);
      }
      box(g, w - 32, 14, d - 24, 0, 26, 7, chairMat);
      box(g, w - 34, 36, 12, 0, 40, -d / 2 + 24, chairMat);
      const cp = box(g, 28, 22, 7, 0, 30, -d / 2 + 34, mat('#f3e5ce', 0.8));
      cp.rotation.x = -0.2;
      return g;
    } }),
  item({ id: 'coffee-table', cat: 'living', icon: '☕', name: 'שולחן סלון מלבני', color: '#b88959',
    size: { w: 110, d: 60, h: 40 }, min: { w: 50, d: 40, h: 25 }, max: { w: 180, d: 110, h: 55 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      soft(g, w, 4, d, 0, h - 4, 0, mat(p.color, 0.45), 1.5);
      legs(g, w, d, h - 4, 5, M.black(), 1.8);
      box(g, w - 10, 2, d - 10, 0, 10, 0, mat(shade(p.color, -0.08), 0.5));
      box(g, 22, 3, 16, -w / 6, h, 0, mat('#4a7ca8', 0.6));
      cyl(g, 7, 6, w / 5, h, -4, M.ceramic(), 20, 5);
      return g;
    } }),
  item({ id: 'coffee-table-round', cat: 'living', icon: '☕', name: 'שולחנות קפה עגולים (זוג)', color: '#b88959',
    size: { w: 90, d: 90, h: 40 }, min: { w: 60, d: 60, h: 30 }, max: { w: 140, d: 140, h: 55 }, lockD: true, dims: ['w', 'h'],
    build: p => {
      const g = new THREE.Group(); const { w, h } = p;
      const r1 = w * 0.45, r2 = w * 0.3;
      cyl(g, r1, 3.5, -w * 0.12, h - 3.5, -w * 0.12, mat(p.color, 0.45), 36);
      for (const a of [0, 2.09, 4.18]) {
        cyl(g, 1.6, h - 3.5, -w * 0.12 + Math.cos(a) * (r1 * 0.7), 0, -w * 0.12 + Math.sin(a) * (r1 * 0.7), M.black(), 10);
      }
      cyl(g, r2, 3, w * 0.22, h * 0.82 - 3, w * 0.22, mat('#d37156', 0.4), 32);
      for (const a of [0.8, 2.89, 4.98]) {
        cyl(g, 1.4, h * 0.82 - 3, w * 0.22 + Math.cos(a) * (r2 * 0.7), 0, w * 0.22 + Math.sin(a) * (r2 * 0.7), M.brass(), 10);
      }
      return g;
    } }),
  item({ id: 'tv-wall', cat: 'living', icon: '🪵', name: 'קיר טלוויזיה עם סרגלי עץ', color: '#b88959',
    size: { w: 200, d: 42, h: 250 }, min: { w: 140, d: 35, h: 180 }, max: { w: 320, d: 60, h: 280 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      box(g, w, h, 2, 0, 5, -d / 2 + 1, mat('#3b2b1d', 0.8));
      const slatCount = Math.max(10, Math.round(w / 5.2));
      const pitch = w / slatCount;
      for (let i = 0; i < slatCount; i++) {
        box(g, 2.4, h - 4, 2.2, -w / 2 + pitch * (i + 0.5), 7, -d / 2 + 3, mat(p.color, 0.65));
      }
      box(g, w * 0.95, 34, 38, 0, 22, -d / 2 + 22, mat('#303d36', 0.45));
      box(g, w * 0.6, 68, 3.8, 0, 100, -d / 2 + 6, M.black());
      return g;
    } }),
  item({ id: 'tv-console', cat: 'living', icon: '📺', name: 'מזנון טלוויזיה', color: '#303d36',
    size: { w: 180, d: 40, h: 45 }, min: { w: 80, d: 30, h: 30 }, max: { w: 300, d: 55, h: 70 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      legs(g, w, d, 12, 6, M.brass(), 1.4);
      box(g, w, h - 12, d, 0, 12, 0, mat(p.color, 0.45));
      const n = Math.max(1, Math.round(w / 60)), dw = (w - 4) / n;
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + 2 + dw * (i + 0.5);
        box(g, dw - 2, h - 16, 1.4, x, 14, d / 2 + 0.7, M.wood());
        box(g, 8, 1.2, 1.2, x, h - 7, d / 2 + 1.8, M.brass());
      }
      return g;
    } }),
  item({ id: 'tv', cat: 'living', icon: '🖥️', name: 'טלוויזיה על הקיר', color: '#1b2120', dims: ['w'], elev: 95,
    size: { w: 123, d: 6, h: 69 }, min: { w: 70, d: 6, h: 40 }, max: { w: 190, d: 6, h: 110 },
    derive: p => ({ h: Math.round(p.w * 9 / 16) }),
    info: p => `${Math.round(Math.hypot(p.w, p.h) / 2.54)}″ אינץ׳`,
    build: p => {
      const g = new THREE.Group(); const { w, h, elev } = p;
      box(g, 30, 20, 3, 0, elev + h / 2 - 10, -1.5, mat('#222', 0.5));
      box(g, w, h, 3, 0, elev, 0.5, mat(p.color, 0.25, 0.6));
      box(g, w - 1.6, h - 1.6, 0.3, 0, elev + 0.8, 2.1, M.screen());
      return g;
    } }),
  item({ id: 'bookshelf', cat: 'living', icon: '📚', name: 'כוננית ספרים', color: '#ede6d8',
    size: { w: 80, d: 30, h: 180 }, min: { w: 40, d: 25, h: 60 }, max: { w: 240, d: 45, h: 250 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p; const wood = mat(p.color, 0.6);
      for (const s of [-1, 1]) box(g, 2, h, d, s * (w / 2 - 1), 0, 0, wood);
      box(g, w, h, 1, 0, 0, -d / 2 + 0.5, mat(shade(p.color, -0.08), 0.6));
      const n = Math.max(2, Math.round(h / 35)), gap = (h - 2) / n;
      const rand = seeded(Math.round(w * 7 + h));
      for (let i = 0; i <= n; i++) box(g, w - 4, 2, d - 2, 0, i * gap, 0, wood);
      for (let i = 0; i < n; i++) {
        let x = -w / 2 + 3;
        const y = i * gap + 2;
        const limit = w / 2 - 3 - (i % 2 ? w * 0.3 : 4);
        while (x < limit) {
          const bw = 2 + rand() * 3, bh = Math.min(gap - 5, 17 + rand() * 9);
          if (x + bw > limit) break;
          box(g, bw, bh, d * 0.72, x + bw / 2, y, 0, mat(SLEEVES[Math.floor(rand() * SLEEVES.length)], 0.7));
          x += bw + 0.3;
        }
      }
      return g;
    } }),

  // ===== Audio & music =====
  item({ id: 'speaker-floor', cat: 'audio', icon: '🔊', name: 'רמקול עומד (רצפתי)', color: '#3b2b20',
    size: { w: 22, d: 30, h: 100 }, min: { w: 16, d: 22, h: 70 }, max: { w: 35, d: 45, h: 130 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      legs(g, w, d, 4, 3, M.steel(), 1.5);
      box(g, w, h - 4, d, 0, 4, 0, mat(p.color, 0.45));
      box(g, w - 0.5, h - 6, 0.6, 0, 5, d / 2 + 0.3, M.black());
      for (const f of [0.28, 0.52]) discZ(g, w * 0.33, 1.2, 0, 4 + h * f, d / 2 + 1, mat('#3a3d3c', 0.6));
      discZ(g, w * 0.12, 1.2, 0, 4 + h * 0.78, d / 2 + 1, M.brass());
      return g;
    } }),
  item({ id: 'speaker-stand', cat: 'audio', icon: '🔈', name: 'רמקול מדף על סטנד', color: '#e9e3d6',
    size: { w: 18, d: 24, h: 100 }, min: { w: 14, d: 18, h: 70 }, max: { w: 30, d: 35, h: 120 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      box(g, w + 6, 2, d + 4, 0, 0, 0, M.black());
      box(g, 5, h - 32, 5, 0, 2, 0, M.black());
      box(g, w, 1.5, d, 0, h - 30, 0, M.black());
      box(g, w, 28, d, 0, h - 28, 0, mat(p.color, 0.5));
      discZ(g, w * 0.34, 1, 0, h - 18, d / 2 + 0.6, mat('#3a3d3c', 0.6));
      discZ(g, w * 0.12, 1, 0, h - 6, d / 2 + 0.6, M.brass());
      return g;
    } }),
  item({ id: 'subwoofer', cat: 'audio', icon: '🔉', name: 'סאב־וופר', color: '#222a27',
    size: { w: 35, d: 35, h: 38 }, min: { w: 25, d: 25, h: 25 }, max: { w: 60, d: 60, h: 60 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      box(g, w, h, d, 0, 0, 0, mat(p.color, 0.5));
      discZ(g, Math.min(w, h) * 0.38, 1.5, 0, h / 2, d / 2 + 0.8, mat('#333f3b', 0.4));
      return g;
    } }),
  item({ id: 'soundbar', cat: 'audio', icon: '🎚️', name: 'סאונד־בר', color: '#1c2321', elev: 0,
    size: { w: 90, d: 10, h: 7 }, min: { w: 50, d: 7, h: 5 }, max: { w: 140, d: 15, h: 12 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h, elev } = p;
      soft(g, w, h, d, 0, elev, 0, mat(p.color, 0.35, 0.4), 2);
      box(g, w - 4, h - 2, 0.3, 0, elev + 1, d / 2 + 0.1, mat('#3a403e', 0.9));
      return g;
    } }),
  item({ id: 'turntable', cat: 'audio', icon: '💿', name: 'פטיפון על מעמד תקליטים', color: '#c9a77c',
    size: { w: 50, d: 40, h: 85 }, min: { w: 46, d: 36, h: 60 }, max: { w: 90, d: 50, h: 110 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p; const standH = h - 13; const wood = mat(p.color, 0.6);
      legs(g, w, d, 12, 4, M.black(), 1.5);
      for (const s of [-1, 1]) box(g, 2, standH - 12, d, s * (w / 2 - 1), 12, 0, wood);
      box(g, w, 2, d, 0, 12, 0, wood);
      box(g, w, 2, d, 0, standH - 2, 0, wood);
      box(g, w, standH - 12, 1, 0, 12, -d / 2 + 0.5, mat(shade(p.color, -0.1), 0.6));
      const rand = seeded(11);
      const n = Math.min(20, Math.floor((w - 8) / 2.2));
      for (let i = 0; i < n; i++) {
        box(g, 0.6, Math.min(31, standH - 18), Math.min(31, d - 4), -w / 2 + 5 + i * 2.2, 14, 0,
          mat(SLEEVES[Math.floor(rand() * SLEEVES.length)], 0.7));
      }
      const pw = Math.min(45, w - 2), pd = Math.min(36, d - 2), pr = Math.min(15, pd / 2 - 2);
      box(g, pw, 10, pd, 0, standH, 0, M.walnut());
      const px = -pw / 2 + pr + 3;
      cyl(g, pr, 2, px, standH + 10, 0, M.steel(), 40);
      cyl(g, pr - 0.3, 0.4, px, standH + 12, 0, M.black(), 40);
      cyl(g, pr * 0.27, 0.5, px, standH + 12.2, 0, mat('#d86b4f', 0.6), 20);
      cyl(g, 2, 3, pw / 2 - 6, standH + 10, -pd / 2 + 8, M.steel(), 16);
      const arm = box(g, 1, 1, pr + 6, pw / 2 - 8, standH + 13, -pd / 2 + 8 + (pr + 6) / 2 - 1, M.steel());
      arm.rotation.y = 0.35;
      return g;
    } }),
  item({ id: 'vinyl-shelf', cat: 'audio', icon: '🎶', name: 'כוננית תקליטים (קוביות)', color: '#f1ede4',
    size: { w: 147, d: 39, h: 77 }, min: { w: 40, d: 35, h: 40 }, max: { w: 220, d: 45, h: 220 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p; const t = 3; const wood = mat(p.color, 0.55);
      const cols = Math.max(1, Math.round(w / 37)), rows = Math.max(1, Math.round(h / 37));
      for (let c = 0; c <= cols; c++) box(g, t, h, d, -w / 2 + t / 2 + c * (w - t) / cols, 0, 0, wood);
      for (let r = 0; r <= rows; r++) box(g, w, t, d, 0, r * (h - t) / rows, 0, wood);
      const cw = (w - t) / cols - t, ch = (h - t) / rows - t;
      const rand = seeded(5);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        if ((r + c) % 3 === 2) continue;
        const x0 = -w / 2 + t + c * (w - t) / cols, y0 = t + r * (h - t) / rows;
        const n = Math.floor(cw / 2.2 * 0.8);
        for (let i = 0; i < n; i++) box(g, 0.6, Math.min(31, ch - 1), Math.min(31, d - 4), x0 + 2 + i * 2.2, y0, 0,
          mat(SLEEVES[Math.floor(rand() * SLEEVES.length)], 0.7));
      }
      return g;
    } }),
  item({ id: 'guitar', cat: 'audio', icon: '🎸', name: 'גיטרה על מעמד', color: '#b5432a',
    size: { w: 40, d: 35, h: 105 }, min: { w: 36, d: 30, h: 80 }, max: { w: 50, d: 45, h: 125 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      box(g, w - 4, 2, 3, 0, 0, d / 2 - 8, M.black());
      for (const s of [-1, 1]) box(g, 3, 2, d - 10, s * (w / 2 - 4), 0, 0, M.black());
      box(g, 2.5, Math.min(70, h * 0.66), 2.5, 0, 0, -d / 2 + 6, M.black());
      box(g, w - 12, 2, 6, 0, 12, d / 2 - 8, M.black());
      const gg = new THREE.Group();
      gg.position.set(0, 12, d / 2 - 10);
      gg.rotation.x = -0.22;
      gg.scale.setScalar((h - 12) / 111);
      g.add(gg);
      const body = mat(p.color, 0.3, 0.1);
      discZ(gg, 18, 9, 0, 19, 0, body, 36);
      discZ(gg, 14, 9, 0, 40, 0, body, 36);
      discZ(gg, 4.5, 0.4, 0, 33, 4.7, M.black(), 24);
      box(gg, 12, 1.5, 1, 0, 21, 4.8, M.walnut());
      box(gg, 5, 45, 2.5, 0, 50, 2, mat('#d9b98c', 0.5));
      box(gg, 7, 16, 2, 0, 95, 1.5, M.walnut());
      box(gg, 3, 72, 0.2, 0, 22, 5.2, M.steel());
      return g;
    } }),
  item({ id: 'guitar-amp', cat: 'audio', icon: '📢', name: 'מגבר גיטרה', color: '#c9b48a',
    size: { w: 50, d: 26, h: 45 }, min: { w: 30, d: 18, h: 25 }, max: { w: 80, d: 40, h: 75 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      soft(g, w, h, d, 0, 0, 0, M.black(), 1.5);
      box(g, w - 4, h * 0.62, 0.5, 0, 3, d / 2 + 0.25, mat(p.color, 0.95));
      box(g, w - 4, 6, 0.5, 0, h - 9, d / 2 + 0.25, mat('#c9b48a', 0.4, 0.6));
      for (let i = 0; i < 6; i++) discZ(g, 1.2, 1.5, -w / 2 + 8 + i * Math.min(5, (w - 16) / 5), h - 6, d / 2 + 1, M.black(), 12);
      box(g, 16, 2, 4, 0, h, 0, M.black());
      return g;
    } }),
  item({ id: 'keyboard', cat: 'audio', icon: '🎹', name: 'אורגן / קלידים על מעמד', color: '#1b1d1c',
    size: { w: 130, d: 38, h: 95 }, min: { w: 70, d: 28, h: 70 }, max: { w: 160, d: 50, h: 110 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      const legH = h - 10, len = Math.hypot(legH, d * 0.8), ang = Math.atan2(d * 0.8, legH);
      for (const x of [-(w / 2 - 20), w / 2 - 20]) for (const s of [-1, 1]) {
        add(g, new THREE.BoxGeometry(3, len, 3), M.black(), x + s * 2, legH / 2, 0).rotation.x = s * ang;
      }
      box(g, w - 40, 3, 3, 0, legH / 2 - 1.5, 0, M.black());
      soft(g, w, 10, d, 0, h - 10, 0, mat(p.color, 0.4), 1.5);
      const kw = w - 14, kd = d * 0.42, kz = d / 2 - 1 - kd / 2;
      box(g, kw, 2, kd, 0, h - 2, kz, M.white());
      blackKeys(g, kw, h, d / 2 - 1 - kd + d * 0.125, d * 0.25);
      box(g, 14, 0.5, 5, 0, h, -d / 2 + 8, M.glow('#5fd3ff'));
      for (let i = 0; i < 6; i++) cyl(g, 1.1, 1.2, -w / 2 + 10 + i * 5, h, -d / 2 + 8, M.steel(), 12);
      return g;
    } }),
  item({ id: 'piano', cat: 'audio', icon: '🎹', name: 'פסנתר עומד', color: '#1a1716',
    size: { w: 150, d: 60, h: 125 }, min: { w: 130, d: 50, h: 105 }, max: { w: 165, d: 70, h: 135 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p; const body = mat(p.color, 0.2, 0.1);
      box(g, w, h, d * 0.55, 0, 0, -d / 2 + d * 0.275, body);
      box(g, w, 12, d, 0, 62, 0, body);
      box(g, w - 16, 2, 14, 0, 74, d / 2 - 8, M.white());
      blackKeys(g, w - 16, 76, d / 2 - 11, 8);
      for (const s of [-1, 1]) box(g, 6, 62, 6, s * (w / 2 - 6), 0, d / 2 - 5, body);
      for (let i = 0; i < 3; i++) box(g, 3, 1.5, 8, -6 + i * 6, 5, -d / 2 + d * 0.55 + 4, M.brass());
      box(g, w * 0.5, 18, 1.5, 0, 82, -d / 2 + d * 0.55 + 1, body);
      return g;
    } }),
  item({ id: 'drums', cat: 'audio', icon: '🥁', name: 'מערכת תופים', color: '#c9443a',
    size: { w: 150, d: 130, h: 130 }, min: { w: 130, d: 110, h: 110 }, max: { w: 190, d: 160, h: 160 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      const shell = mat(p.color, 0.3, 0.2), head = mat('#f2efe6', 0.8), cym = mat('#c9a24a', 0.3, 0.8);
      discZ(g, 26, 40, 0, 27, 10, shell, 32);
      discZ(g, 25.5, 0.6, 0, 27, 30.3, head, 32);
      for (const s of [-1, 1]) {
        const t = cyl(g, 12, 13, s * 16, 56, 2, shell);
        t.rotation.x = -0.3;
      }
      cyl(g, 1, 55, -32, 0, -25, M.steel(), 8);
      cyl(g, 17, 14, -32, 55, -25, shell);
      cyl(g, 16.8, 0.4, -32, 69, -25, head);
      for (let i = 0; i < 3; i++) cyl(g, 1, 15, 42 + Math.cos(i * 2.1) * 15, 0, -22 + Math.sin(i * 2.1) * 15, M.steel(), 8);
      cyl(g, 19, 38, 42, 12, -22, shell);
      cyl(g, 18.8, 0.4, 42, 50, -22, head);
      cyl(g, 1, 88, -w / 2 + 14, 0, -18, M.steel(), 8);
      cyl(g, 17, 0.6, -w / 2 + 14, 87, -18, cym);
      cyl(g, 17, 0.6, -w / 2 + 14, 90, -18, cym);
      cyl(g, 1, h - 6, -45, 0, 32, M.steel(), 8);
      cyl(g, 22, 0.6, -45, h - 6, 32, cym);
      cyl(g, 1, h - 18, w / 2 - 25, 0, 25, M.steel(), 8);
      cyl(g, 25, 0.6, w / 2 - 25, h - 18, 25, cym);
      cyl(g, 1.5, 44, 0, 0, -d / 2 + 16, M.steel(), 8);
      cyl(g, 17, 7, 0, 44, -d / 2 + 16, M.black());
      return g;
    } }),

  // ===== Work =====
  item({ id: 'desk', cat: 'work', icon: '💻', name: 'שולחן עבודה + מחשב', color: '#d9c7a8',
    size: { w: 140, d: 70, h: 75 }, min: { w: 80, d: 50, h: 65 }, max: { w: 240, d: 90, h: 120 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p; const frame = mat('#2a2f2d', 0.4, 0.5);
      box(g, w, 3, d, 0, h - 3, 0, mat(p.color, 0.5));
      for (const s of [-1, 1]) {
        box(g, 4, h - 3, 4, s * (w / 2 - 6), 0, d / 2 - 8, frame);
        box(g, 4, h - 3, 4, s * (w / 2 - 6), 0, -d / 2 + 8, frame);
        box(g, 4, 4, d - 12, s * (w / 2 - 6), 2, 0, frame);
      }
      const mw = Math.min(70, w * 0.45), mh = mw * 0.56;
      box(g, 20, 1.5, 15, 0, h, -d / 2 + 18, frame);
      box(g, 4, 25, 3, 0, h, -d / 2 + 14, frame);
      box(g, mw, mh, 3, 0, h + 14, -d / 2 + 16, M.black());
      box(g, mw - 2, mh - 2, 0.4, 0, h + 15, -d / 2 + 17.7, M.screen());
      box(g, 44, 2, 14, 0, h, d / 2 - 22, mat('#2b2f2e', 0.5));
      box(g, 6, 2.5, 10, 30, h, d / 2 - 22, mat('#2b2f2e', 0.5));
      box(g, 20, 45, Math.min(45, d - 10), w / 2 - 22, 0, 0, M.black());
      box(g, 2, 38, 0.5, w / 2 - 22, 4, Math.min(45, d - 10) / 2 + 0.3, M.glow('#5fd3ff'));
      return g;
    } }),
  item({ id: 'office-chair', cat: 'work', icon: '🪑', name: 'כיסא משרדי / גיימינג', color: '#d95f43',
    size: { w: 60, d: 60, h: 110 }, min: { w: 50, d: 50, h: 90 }, max: { w: 75, d: 75, h: 135 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p; const fab = mat(p.color, 0.85);
      for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * 2 / 5;
        add(g, new THREE.BoxGeometry(w * 0.47, 3, 5), M.black(), Math.cos(a) * w * 0.23, 7, Math.sin(a) * w * 0.23).rotation.y = -a;
        cyl(g, 2.5, 4, Math.cos(a) * w * 0.45, 0, Math.sin(a) * w * 0.45, M.black(), 12);
      }
      cyl(g, 2.5, 36, 0, 6, 0, M.steel(), 12);
      soft(g, w - 10, 9, d - 12, 0, 42, 2, fab, 4);
      soft(g, w - 14, h - 58, 7, 0, 55, -d / 2 + 9, fab, 3).rotation.x = -0.1;
      for (const s of [-1, 1]) {
        box(g, 4, 18, 4, s * (w / 2 - 6), 46, 2, M.black());
        box(g, 6, 2.5, 24, s * (w / 2 - 6), 64, 2, M.black());
      }
      return g;
    } }),

  // ===== Dining =====
  item({ id: 'dining-rect', cat: 'dining', icon: '🍽️', name: 'שולחן אוכל מלבני + כיסאות', color: '#4a7c74',
    size: { w: 180, d: 90, h: 75 }, min: { w: 80, d: 70, h: 70 }, max: { w: 300, d: 120, h: 80 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      box(g, w, 4, d, 0, h - 4, 0, M.wood());
      legs(g, w, d, h - 4, 7, M.wood(), 3);
      const n = Math.max(1, Math.floor(w / 60));
      for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
        chairAt(g, -w / 2 + w / n * (i + 0.5), s * (d / 2 - 2), s > 0 ? Math.PI : 0, i % 2 ? p.color : '#d95f43');
      }
      return g;
    } }),
  item({ id: 'dining-round', cat: 'dining', icon: '⭕', name: 'שולחן אוכל עגול + כיסאות', color: '#2c5e55', lockD: true,
    dims: ['w', 'h'], size: { w: 115, d: 115, h: 75 }, min: { w: 70, d: 70, h: 70 }, max: { w: 160, d: 160, h: 80 },
    build: p => {
      const g = new THREE.Group(); const { w, h } = p;
      cyl(g, w / 2, 3.5, 0, h - 3.5, 0, M.wood(), 48);
      cyl(g, 8, h - 6, 0, 2.5, 0, M.wood(), 20, 12);
      cyl(g, w * 0.24, 2.5, 0, 0, 0, M.black(), 32);
      const n = Math.max(2, Math.floor(Math.PI * w / 65));
      for (let i = 0; i < n; i++) {
        const a = i * Math.PI * 2 / n + Math.PI / 4;
        const r = w / 2 + 2;
        chairAt(g, Math.cos(a) * r, Math.sin(a) * r, -a - Math.PI / 2, i % 2 ? p.color : '#d95f43');
      }
      return g;
    } }),
  item({ id: 'chair', cat: 'dining', icon: '🪑', name: 'כיסא אוכל', color: '#e5ad3f',
    size: { w: 45, d: 48, h: 85 }, min: { w: 38, d: 40, h: 75 }, max: { w: 60, d: 60, h: 100 },
    build: p => {
      const g = new THREE.Group();
      const c = chairAt(g, 0, 0, 0, p.color);
      c.scale.set(p.w / 45, p.h / 88, p.d / 48);
      return g;
    } }),
  item({ id: 'bar-stool', cat: 'dining', icon: '🍸', name: 'כיסא בר', color: '#2c5e55',
    size: { w: 40, d: 40, h: 75 }, min: { w: 32, d: 32, h: 60 }, max: { w: 50, d: 50, h: 85 }, lockD: true, dims: ['w', 'h'],
    build: p => {
      const g = new THREE.Group(); const { w, h } = p;
      cyl(g, w * 0.4, 2, 0, 0, 0, M.steel(), 24);
      cyl(g, 2, h - 6, 0, 2, 0, M.steel(), 12);
      const ring = add(g, new THREE.TorusGeometry(w * 0.32, 0.9, 8, 28), M.steel(), 0, h * 0.4, 0);
      ring.rotation.x = Math.PI / 2;
      soft(g, w, 6, w, 0, h - 6, 0, mat(p.color, 0.8), 3);
      return g;
    } }),

  // ===== Kitchen =====
  item({ id: 'k-base', cat: 'kitchen', icon: '🗃️', name: 'ארון מטבח תחתון (דלתות)', color: '#dcd3c4',
    size: { w: 60, d: 60, h: 90 }, min: { w: 30, d: 50, h: 80 }, max: { w: 240, d: 70, h: 100 },
    build: p => { const g = new THREE.Group(); baseCabinet(g, p, 'doors'); return g; } }),
  item({ id: 'k-base-drawers', cat: 'kitchen', icon: '🗄️', name: 'ארון מטבח תחתון (מגירות)', color: '#dcd3c4',
    size: { w: 75, d: 60, h: 92 }, min: { w: 40, d: 50, h: 80 }, max: { w: 140, d: 70, h: 100 },
    build: p => { const g = new THREE.Group(); baseCabinet(g, p, 'drawers'); return g; } }),
  item({ id: 'k-sink', cat: 'kitchen', icon: '🚰', name: 'יחידת כיור מטבח וברז', color: '#dcd3c4',
    size: { w: 80, d: 60, h: 90 }, min: { w: 50, d: 55, h: 80 }, max: { w: 160, d: 70, h: 100 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      baseCabinet(g, p, 'doors');
      const sw = Math.min(w - 20, 70);
      box(g, sw, 0.6, 42, 0, h, 2, mat('#9aa09a', 0.25, 0.8));
      box(g, sw - 4, 0.7, 38, 0, h, 2, mat('#5d6460', 0.3, 0.7));
      cyl(g, 1.5, 26, 0, h, -d / 2 + 8, M.steel(), 12);
      box(g, 2, 2, 18, 0, h + 24, -d / 2 + 16, M.steel());
      return g;
    } }),
  item({ id: 'k-hob', cat: 'kitchen', icon: '🔥', name: 'יחידת כיריים אינדוקציה', color: '#dcd3c4',
    size: { w: 80, d: 60, h: 90 }, min: { w: 60, d: 55, h: 80 }, max: { w: 120, d: 70, h: 100 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      baseCabinet(g, p, 'drawers');
      box(g, Math.min(58, w - 4), 50, 1, 0, 22, d / 2 + 1.5, mat('#121a18', 0.1, 0.4));
      box(g, Math.min(50, w - 10), 1.5, 2, 0, 66, d / 2 + 2.5, M.steel());
      const hw = Math.min(w - 10, 76);
      box(g, hw, 0.8, 50, 0, h, 0, mat('#151a19', 0.1, 0.4));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const r = add(g, new THREE.TorusGeometry(8, 0.25, 6, 36), mat('#6b7570', 0.5), sx * hw * 0.25, h + 0.9, sz * 12);
        r.rotation.x = Math.PI / 2;
      }
      return g;
    } }),
  item({ id: 'k-wall', cat: 'kitchen', icon: '🗄️', name: 'ארון מטבח עליון תלוי', color: '#dcd3c4', elev: 155,
    size: { w: 75, d: 36, h: 83 }, min: { w: 30, d: 25, h: 35 }, max: { w: 240, d: 45, h: 110 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h, elev } = p;
      box(g, w, h, d - 2, 0, elev, -1, mat(C.carcass, 0.6));
      cabinetDoors(g, w, elev, h, d / 2 - 1, p.color, true);
      box(g, w - 4, 1, 2, 0, elev - 1, d / 2 - 6, M.glow('#fff2cf'));
      return g;
    } }),
  item({ id: 'k-tall', cat: 'kitchen', icon: '🚪', name: 'ארון גבוה / מזווה', color: '#dcd3c4',
    size: { w: 60, d: 60, h: 230 }, min: { w: 30, d: 50, h: 180 }, max: { w: 120, d: 70, h: 260 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      box(g, w, 10, d - 6, 0, 0, -3, mat('#3d3f3a', 0.8));
      box(g, w, h - 10, d - 2, 0, 10, -1, mat(C.carcass, 0.6));
      const low = (h - 11) * 0.58;
      cabinetDoors(g, w, 11, low, d / 2, p.color, true);
      cabinetDoors(g, w, 11 + low, h - 11 - low, d / 2, p.color, true);
      return g;
    } }),
  item({ id: 'k-oven-tower', cat: 'kitchen', icon: '♨️', name: 'עמודת תנור ומיקרוגל בילט-אין', color: '#dcd3c4',
    size: { w: 60, d: 60, h: 230 }, min: { w: 60, d: 55, h: 200 }, max: { w: 70, d: 70, h: 260 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p; const front = mat(p.color, 0.5);
      box(g, w, 10, d - 6, 0, 0, -3, mat('#3d3f3a', 0.8));
      box(g, w, h - 10, d - 2, 0, 10, -1, mat(C.carcass, 0.6));
      box(g, w - 1, 58, 2, 0, 11, d / 2, front);
      box(g, w - 2, 60, 2, 0, 70, d / 2, mat('#121a18', 0.1, 0.4));
      box(g, w - 12, 1.5, 2, 0, 122, d / 2 + 2, M.steel());
      box(g, w - 2, 38, 2, 0, 132, d / 2, mat('#121a18', 0.1, 0.4));
      box(g, w - 1, h - 172, 2, 0, 171, d / 2, front);
      return g;
    } }),
  item({ id: 'k-shelf-wood', cat: 'kitchen', icon: '🪵', name: 'מדף עץ פתוח למטבח', color: '#b88959', elev: 155, dims: ['w', 'd'],
    size: { w: 110, d: 20, h: 20 }, min: { w: 40, d: 15, h: 10 }, max: { w: 220, d: 35, h: 40 },
    build: p => {
      const g = new THREE.Group(); const { w, d, elev } = p;
      box(g, w, 3.5, d, 0, elev, 0, mat(p.color, 0.55));
      for (const [ox, jh] of [[-w * 0.26, 15], [-w * 0.1, 11], [w * 0.08, 16]]) {
        cyl(g, 4.5, jh, ox, elev + 3.5, 0, M.ceramic(), 18, 4.5);
        cyl(g, 4.8, 1.4, ox, elev + 3.5 + jh, 0, mat(p.color, 0.6), 18);
      }
      return g;
    } }),
  item({ id: 'k-coffee-station', cat: 'kitchen', icon: '☕', name: 'מכונת אספרסו על השיש', color: '#242b28', elev: 92,
    size: { w: 32, d: 28, h: 32 }, min: { w: 20, d: 20, h: 22 }, max: { w: 50, d: 45, h: 48 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h, elev } = p;
      soft(g, w * 0.88, h * 0.88, d * 0.9, 0, elev, -1, mat(p.color, 0.35, 0.3), 3);
      box(g, w * 0.65, 8, 3, 0, elev + h * 0.4, d * 0.42, M.steel());
      cyl(g, 4.5, 6, -w * 0.22, elev, d * 0.35, M.ceramic(), 16, 3.5);
      return g;
    } }),
  item({ id: 'k-coffee-base', cat: 'kitchen', icon: '☕', name: 'ארון משטח פינת קפה + חיפוי שיש', color: '#dcd3c4',
    size: { w: 60, d: 65, h: 92 }, min: { w: 45, d: 55, h: 80 }, max: { w: 120, d: 75, h: 100 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      baseCabinet(g, p, 'drawers');
      box(g, w, 75, 3, 0, h, -d / 2 + 1.5, mat('#f1ebdf', 0.32));
      return g;
    } }),
  item({ id: 'k-backsplash', cat: 'kitchen', icon: '🧱', name: 'חיפוי קיר שיש למטבח', color: '#f1ebdf', elev: 92, dims: ['w', 'h'],
    size: { w: 380, d: 3, h: 58 }, min: { w: 60, d: 2, h: 30 }, max: { w: 500, d: 6, h: 120 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h, elev } = p;
      box(g, w, h, d, 0, elev, 0, mat(p.color, 0.32));
      return g;
    } }),
  item({ id: 'k-shelf-plant', cat: 'kitchen', icon: '🌿', name: 'מדף עץ פתוח + עציץ נשפך', color: '#b88959', elev: 192, dims: ['w', 'd'],
    size: { w: 110, d: 20, h: 30 }, min: { w: 50, d: 15, h: 20 }, max: { w: 220, d: 35, h: 50 },
    build: p => {
      const g = new THREE.Group(); const { w, d, elev } = p;
      box(g, w, 3.5, d, 0, elev, 0, mat(p.color, 0.55));
      const px = w * 0.28;
      cyl(g, 6.5, 12, px, elev + 3.5, 0, M.ceramic(), 18, 5);
      const leafMat = mat('#3e6e44', 0.65);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.39;
        const lx = px + Math.cos(a) * 11;
        const lz = Math.sin(a) * 9;
        const ly = elev + 10 + (i % 3) * 4;
        const leaf = add(g, new THREE.SphereGeometry(1, 10, 8), leafMat, lx, ly, lz);
        leaf.scale.set(3, 0.7, 5.5);
        leaf.rotation.set(0.3, a, 0.4);
      }
      return g;
    } }),
  item({ id: 'k-utensils', cat: 'kitchen', icon: '🍴', name: 'קרש חיתוך וכלי ששת על השיש', color: '#b88959', elev: 92,
    size: { w: 54, d: 22, h: 25 }, min: { w: 30, d: 15, h: 18 }, max: { w: 90, d: 35, h: 35 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h, elev } = p;
      box(g, w * 0.55, 1.8, d * 0.9, w * 0.22, elev, 0, mat(p.color, 0.55));
      cyl(g, 7, 16, -w * 0.25, elev, 0, M.ceramic(), 18, 5.5);
      for (let i = 0; i < 4; i++) {
        const spoon = cyl(g, 0.7, 18, -w * 0.25 + (i - 1.5) * 2.5, elev + 8, (i % 2) * 2 - 1, mat(p.color, 0.6), 8);
        spoon.rotation.z = (i - 1.5) * 0.08;
      }
      return g;
    } }),
  item({ id: 'fridge', cat: 'kitchen', icon: '🧊', name: 'מקרר', color: '#bcc4c2',
    size: { w: 90, d: 70, h: 180 }, min: { w: 55, d: 60, h: 140 }, max: { w: 120, d: 80, h: 200 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p; const door = mat(p.color, 0.35, 0.35);
      box(g, w, h, d - 5, 0, 0, -2.5, mat(shade(p.color, -0.08), 0.45, 0.25));
      const split = h * 0.6;
      if (w >= 75) {
        for (const s of [-1, 1]) {
          box(g, w / 2 - 1, h - split - 1, 4, s * w / 4, split, d / 2 - 2, door);
          box(g, 1.2, 40, 2, s * 2.5, split + 20, d / 2 + 1, M.black());
        }
        box(g, w - 1, split - 6, 4, 0, 4, d / 2 - 2, door);
        box(g, w * 0.6, 2, 2, 0, split - 10, d / 2 + 1, M.black());
      } else {
        box(g, w - 1, h - split - 1, 4, 0, split, d / 2 - 2, door);
        box(g, w - 1, split - 6, 4, 0, 4, d / 2 - 2, door);
        box(g, 1.5, 40, 2, w / 2 - 6, split + 10, d / 2 + 1, M.black());
        box(g, 1.5, 30, 2, w / 2 - 6, split - 40, d / 2 + 1, M.black());
      }
      return g;
    } }),
  item({ id: 'dishwasher', cat: 'kitchen', icon: '🍽️', name: 'מדיח כלים (חופשי)', color: '#e8e6e0',
    size: { w: 60, d: 60, h: 85 }, min: { w: 45, d: 55, h: 80 }, max: { w: 60, d: 65, h: 90 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      box(g, w, h, d - 2, 0, 0, -1, mat(p.color, 0.4, 0.2));
      box(g, w - 2, 9, 0.5, 0, h - 10, d / 2, M.black());
      box(g, 6, 2, 0.4, w / 2 - 10, h - 6.5, d / 2 + 0.3, M.glow('#5fd3ff'));
      box(g, w * 0.5, 1.5, 2, 0, h - 16, d / 2 + 1, M.steel());
      return g;
    } }),
  item({ id: 'k-island', cat: 'kitchen', icon: '🏝️', name: 'אי מטבח', color: '#2c5e55',
    size: { w: 180, d: 90, h: 92 }, min: { w: 100, d: 60, h: 85 }, max: { w: 320, d: 130, h: 105 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p; const cd = Math.max(40, d - 30);
      box(g, w - 6, 10, cd - 6, 0, 0, -d / 2 + cd / 2, mat('#3d3f3a', 0.8));
      box(g, w, h - 14, cd, 0, 10, -d / 2 + cd / 2, mat(C.carcass, 0.6));
      box(g, w + 4, 4, d, 0, h - 4, 0, mat('#ece6da', 0.35));
      const n = Math.max(1, Math.round(w / 60)), dw = w / n;
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + dw * (i + 0.5);
        box(g, dw - 1, h - 16, 2, x, 11, -d / 2 - 1, mat(p.color, 0.5));
        box(g, dw - 10, 1.2, 1.2, x, h - 21, -d / 2 - 2.6, M.steel());
      }
      return g;
    } }),
  item({ id: 'k-hood', cat: 'kitchen', icon: '💨', name: 'קולט אדים', color: '#a9aeab', elev: 160,
    size: { w: 90, d: 50, h: 70 }, min: { w: 60, d: 40, h: 40 }, max: { w: 120, d: 60, h: 110 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h, elev } = p; const steel = mat(p.color, 0.3, 0.8);
      box(g, w, 8, d, 0, elev, 0, steel);
      box(g, 30, h - 8, 25, 0, elev + 8, -d / 2 + 12.5, steel);
      return g;
    } }),

  // ===== Bath & laundry =====
  item({ id: 'toilet', cat: 'bath', icon: '🚽', name: 'אסלה', color: '#f4f2ec', dims: ['w', 'd'],
    size: { w: 38, d: 65, h: 78 }, min: { w: 34, d: 50, h: 78 }, max: { w: 45, d: 75, h: 78 },
    build: p => {
      const g = new THREE.Group(); const { w, d } = p; const c = mat(p.color, 0.25);
      soft(g, 22, 14, 30, 0, 0, 2, c, 5);
      soft(g, w, 26, d - 18, 0, 14, 9 - 9, c, 10);
      soft(g, w - 1, 3, d - 22, 0, 40, 0, c, 1.5);
      soft(g, w, 36, 17, 0, 40, -d / 2 + 8.5, c, 4);
      box(g, 6, 1, 3, 0, 76, -d / 2 + 8, M.steel());
      return g;
    } }),
  item({ id: 'vanity', cat: 'bath', icon: '🪞', name: 'ארון אמבטיה + כיור + מראה', color: '#6aa36f',
    size: { w: 80, d: 46, h: 85 }, min: { w: 40, d: 35, h: 75 }, max: { w: 160, d: 55, h: 95 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      box(g, w, 48, d - 2, 0, h - 54, -1, mat(p.color, 0.5));
      box(g, w * 0.4, 1.2, 1.2, 0, h - 14, d / 2 + 0.5, M.steel());
      soft(g, w, 6, d, 0, h - 6, 0, M.ceramic(), 2);
      box(g, w - 20, 0.6, d - 16, 0, h, 2, mat('#d9dcd8', 0.3));
      cyl(g, 1.3, 16, 0, h, -d / 2 + 6, M.steel(), 12);
      box(g, 2, 2, 10, 0, h + 14, -d / 2 + 10, M.steel());
      box(g, w - 6, 70, 2, 0, h + 25, -d / 2 + 1, M.mirror());
      return g;
    } }),
  item({ id: 'shower', cat: 'bath', icon: '🚿', name: 'מקלחון', color: '#f4f2ec',
    size: { w: 90, d: 90, h: 200 }, min: { w: 70, d: 70, h: 180 }, max: { w: 160, d: 120, h: 220 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      box(g, w, 4, d, 0, 0, 0, mat(p.color, 0.3));
      box(g, w, h - 4, 1, 0, 4, d / 2 - 0.5, M.glass());
      box(g, 1, h - 4, d, w / 2 - 0.5, 4, 0, M.glass());
      box(g, w, 2, 2, 0, h - 2, d / 2 - 1, M.steel());
      box(g, 2, 2, d, w / 2 - 1, h - 2, 0, M.steel());
      cyl(g, 1.2, h - 20, -w / 2 + 8, 4, -d / 2 + 5, M.steel(), 10);
      box(g, 1.5, 1.5, 22, 0, h - 20, -d / 2 + 11, M.steel());
      cyl(g, 11, 1, 0, h - 22, -d / 2 + 22, M.steel(), 28);
      return g;
    } }),
  item({ id: 'bathtub', cat: 'bath', icon: '🛁', name: 'אמבטיה', color: '#f4f2ec',
    size: { w: 170, d: 75, h: 58 }, min: { w: 140, d: 65, h: 50 }, max: { w: 190, d: 90, h: 65 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      soft(g, w, h, d, 0, 0, 0, mat(p.color, 0.25), 6);
      soft(g, w - 14, 2, d - 14, 0, h - 1.5, 0, mat('#bcdfe4', 0.1, 0, { transparent: true, opacity: 0.85 }), 6);
      cyl(g, 1.5, 12, -w / 2 + 4, h, 0, M.steel(), 10);
      box(g, 12, 2, 2, -w / 2 + 10, h + 10, 0, M.steel());
      return g;
    } }),
  item({ id: 'washer', cat: 'bath', icon: '🫧', name: 'מכונת כביסה', color: '#f1efe9',
    size: { w: 60, d: 60, h: 85 }, min: { w: 55, d: 45, h: 80 }, max: { w: 65, d: 65, h: 90 },
    build: p => washerBuild(p, true) }),
  item({ id: 'dryer', cat: 'bath', icon: '🌀', name: 'מייבש כביסה', color: '#e3e6e5',
    size: { w: 60, d: 60, h: 85 }, min: { w: 55, d: 45, h: 80 }, max: { w: 65, d: 65, h: 90 },
    build: p => washerBuild(p, false) }),

  // ===== Outdoor =====
  item({ id: 'sunbed', cat: 'outdoor', icon: '🏖️', name: 'מיטת שיזוף / שזלונג', color: '#e5ad3f',
    size: { w: 70, d: 190, h: 40 }, min: { w: 55, d: 150, h: 30 }, max: { w: 90, d: 210, h: 50 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      legs(g, w, d, h - 12, 5, M.oak(), 2.5);
      box(g, w, 6, d, 0, h - 12, 0, M.oak());
      soft(g, w - 6, 6, d - 62, 0, h - 6, 30, mat(p.color, 0.9), 3);
      const back = soft(g, w - 6, 6, 62, 0, h + 8, -d / 2 + 28, mat(p.color, 0.9), 3);
      back.rotation.x = 0.55;
      return g;
    } }),
  item({ id: 'balcony-set', cat: 'outdoor', icon: '☀️', name: 'פינת ישיבה למרפסת', color: '#6aa36f',
    size: { w: 70, d: 70, h: 72 }, min: { w: 50, d: 50, h: 60 }, max: { w: 100, d: 100, h: 78 }, lockD: true, dims: ['w'],
    build: p => {
      const g = new THREE.Group(); const { w, h } = p;
      cyl(g, w / 2, 2.5, 0, h - 2.5, 0, M.white(), 36);
      cyl(g, 2, h - 3, 0, 0, 0, M.black(), 10);
      cyl(g, w * 0.25, 1.5, 0, 0, 0, M.black(), 24);
      chairAt(g, -w / 2 - 12, 0, Math.PI / 2, p.color, 0.95);
      chairAt(g, w / 2 + 12, 0, -Math.PI / 2, '#e5ad3f', 0.95);
      return g;
    } }),
  item({ id: 'planter', cat: 'outdoor', icon: '🌱', name: 'אדנית צמחים', color: '#b85e45',
    size: { w: 100, d: 30, h: 45 }, min: { w: 40, d: 25, h: 25 }, max: { w: 250, d: 60, h: 80 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      box(g, w, h, d, 0, 0, 0, mat(p.color, 0.8));
      box(g, w - 4, 1, d - 4, 0, h - 2, 0, mat('#3d2b1f', 0.95));
      const rand = seeded(Math.round(w));
      const leaf = mat('#3f7a4a', 0.7);
      for (let x = -w / 2 + 10; x < w / 2 - 6; x += 12) {
        const s = 6 + rand() * 6;
        const m = add(g, new THREE.SphereGeometry(s, 12, 8), leaf, x, h + s * 0.7, (rand() - 0.5) * (d - 12));
        m.scale.y = 1.2 + rand();
      }
      return g;
    } }),
  item({ id: 'bbq', cat: 'outdoor', icon: '🍖', name: 'גריל גז', color: '#1f2a2f',
    size: { w: 120, d: 55, h: 110 }, min: { w: 70, d: 45, h: 95 }, max: { w: 170, d: 70, h: 125 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p; const cw = w * 0.56;
      box(g, cw, 75, d, 0, 0, 0, mat(p.color, 0.5));
      for (const s of [-1, 1]) box(g, (w - cw) / 2, 3, d - 10, s * (cw / 2 + (w - cw) / 4), 85, 0, M.steel());
      box(g, cw, 15, d, 0, 75, 0, M.steel());
      const lid = add(g, new THREE.CylinderGeometry(d / 2 - 2, d / 2 - 2, cw, 24, 1, false, 0, Math.PI), M.steel(), 0, 90, 0);
      lid.rotation.z = Math.PI / 2;
      lid.scale.set(1, 1, 1);
      box(g, cw * 0.7, 2, 3, 0, Math.min(h - 6, 90 + d / 2 - 6), d / 2 - 2, M.black());
      for (let i = 0; i < 4; i++) discZ(g, 2, 2, -cw / 2 + cw * (i + 0.5) / 4, 82, d / 2 + 1, M.black(), 12);
      return g;
    } }),

  // ===== Decor & lighting =====
  item({ id: 'rug', cat: 'decor', icon: '🟫', name: 'שטיח', color: '#d86b4f', dims: ['w', 'd'],
    size: { w: 200, d: 300, h: 1 }, min: { w: 60, d: 60, h: 1 }, max: { w: 400, d: 500, h: 1 },
    build: p => {
      const g = new THREE.Group(); const { w, d } = p;
      box(g, w, 1, d, 0, 0, 0, mat(p.color, 0.95));
      box(g, w - 16, 1.2, d - 16, 0, 0, 0, mat(shade(p.color, 0.18), 0.95));
      box(g, w - 34, 1.4, d - 34, 0, 0, 0, mat(p.color, 0.95));
      return g;
    } }),
  item({ id: 'floor-lamp', cat: 'decor', icon: '💡', name: 'מנורת רצפה', color: '#c49b52',
    size: { w: 40, d: 40, h: 165 }, min: { w: 30, d: 30, h: 100 }, max: { w: 60, d: 60, h: 200 }, lockD: true, dims: ['w', 'h'],
    build: p => {
      const g = new THREE.Group(); const { w, h } = p; const metal = mat(p.color, 0.3, 0.8);
      cyl(g, w * 0.38, 2.5, 0, 0, 0, metal, 32);
      cyl(g, 1.2, h - 28, 0, 2, 0, metal, 10);
      cyl(g, w * 0.3, 26, 0, h - 26, 0, mat('#f6e7c8', 0.9, 0, { emissive: '#ffcf86', emissiveIntensity: 0.45 }), 28, w * 0.45);
      return g;
    } }),
  item({ id: 'plant', cat: 'decor', icon: '🪴', name: 'עציץ גדול', color: '#f1ece1',
    size: { w: 50, d: 50, h: 120 }, min: { w: 25, d: 25, h: 40 }, max: { w: 90, d: 90, h: 220 }, lockD: true, dims: ['w', 'h'],
    build: p => {
      const g = new THREE.Group(); const { w, h } = p;
      const potH = Math.max(18, h * 0.3);
      cyl(g, w * 0.34, potH, 0, 0, 0, mat(p.color, 0.5), 28, w * 0.26);
      cyl(g, w * 0.32, 1.5, 0, potH - 2, 0, mat('#3d2b1f', 0.95), 24);
      const rand = seeded(Math.round(h * 3 + w));
      const leaf = mat('#29543e', 0.65);
      for (let i = 0; i < 11; i++) {
        const a = i * 2.39, r = w * (0.15 + rand() * 0.3);
        const y = potH + (h - potH) * (0.25 + rand() * 0.7);
        const stem = cyl(g, 0.4, y - potH, Math.cos(a) * r * 0.4, potH, Math.sin(a) * r * 0.4, mat('#4b6b3d'), 6);
        stem.rotation.z = 0.05;
        const m = add(g, new THREE.SphereGeometry(1, 12, 8), leaf, Math.cos(a) * r, y, Math.sin(a) * r);
        m.scale.set(w * 0.2, 0.8, w * 0.38);
        m.rotation.set(0.4, a, 0.4);
      }
      return g;
    } }),
  item({ id: 'pouf', cat: 'decor', icon: '🟠', name: 'פוף', color: '#e5ad3f',
    size: { w: 50, d: 50, h: 42 }, min: { w: 30, d: 30, h: 30 }, max: { w: 90, d: 90, h: 55 }, lockD: true, dims: ['w', 'h'],
    build: p => {
      const g = new THREE.Group(); const { w, h } = p;
      cyl(g, w / 2, h, 0, 0, 0, mat(p.color, 0.95), 32, w / 2 - 2);
      const t = add(g, new THREE.TorusGeometry(w / 2 - 1, 1, 8, 36), mat(shade(p.color, -0.1), 0.9), 0, h, 0);
      t.rotation.x = Math.PI / 2;
      return g;
    } }),
  item({ id: 'shoe-cabinet', cat: 'decor', icon: '👟', name: 'ארון נעליים / כניסה', color: '#4a7ca8',
    size: { w: 100, d: 35, h: 100 }, min: { w: 50, d: 20, h: 60 }, max: { w: 200, d: 45, h: 140 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      legs(g, w, d, 8, 4, M.black(), 1.4);
      box(g, w, h - 10, d, 0, 8, 0, mat(C.carcass, 0.6));
      box(g, w + 2, 2, d + 2, 0, h - 2, 0, M.wood());
      const rows = Math.max(2, Math.round((h - 10) / 40)), rh = (h - 12) / rows;
      for (let r = 0; r < rows; r++) {
        box(g, w - 2, rh - 1.5, 1.5, 0, 9 + r * rh, d / 2 + 0.5, mat(p.color, 0.5));
        box(g, w * 0.3, 1.2, 1.2, 0, 9 + r * rh + rh - 5, d / 2 + 1.8, M.brass());
      }
      return g;
    } }),
  item({ id: 'wall-shelf', cat: 'decor', icon: '📏', name: 'מדף קיר', color: '#b88959', elev: 150, dims: ['w', 'd'],
    size: { w: 80, d: 22, h: 25 }, min: { w: 30, d: 12, h: 25 }, max: { w: 240, d: 40, h: 25 },
    build: p => {
      const g = new THREE.Group(); const { w, d, elev } = p;
      box(g, w, 3, d, 0, elev, 0, mat(p.color, 0.55));
      cyl(g, 4, 14, -w / 3, elev + 3, 0, mat('#d86b4f', 0.5), 18, 3);
      for (let i = 0; i < 5; i++) box(g, 2.5, 18 + (i % 3) * 2, d * 0.7, w / 6 + i * 3, elev + 3, 0, mat(SLEEVES[i], 0.7));
      return g;
    } }),
  item({ id: 'wall-art', cat: 'decor', icon: '🖼️', name: 'תמונה / ציור על הקיר', color: '#d86b4f', elev: 140, dims: ['w', 'h'],
    size: { w: 80, d: 3, h: 60 }, min: { w: 20, d: 3, h: 20 }, max: { w: 200, d: 3, h: 150 },
    build: p => {
      const g = new THREE.Group(); const { w, h, elev } = p;
      box(g, w, h, 2.5, 0, elev, 0, M.black());
      box(g, w - 4, h - 4, 0.4, 0, elev + 2, 1.4, M.white());
      box(g, w * 0.45, h * 0.55, 0.4, -w * 0.15, elev + h * 0.3, 1.8, mat(p.color, 0.8));
      box(g, w * 0.3, h * 0.35, 0.4, w * 0.22, elev + h * 0.12, 2, mat('#2c5e55', 0.8));
      discZ(g, Math.min(w, h) * 0.13, 0.4, w * 0.2, elev + h * 0.7, 2.2, mat('#e5ad3f', 0.8));
      return g;
    } }),
  item({ id: 'treadmill', cat: 'decor', icon: '🏃', name: 'הליכון', color: '#1c201e',
    size: { w: 80, d: 180, h: 140 }, min: { w: 65, d: 140, h: 120 }, max: { w: 95, d: 210, h: 160 },
    build: p => {
      const g = new THREE.Group(); const { w, d, h } = p;
      box(g, w, 12, d, 0, 0, 0, mat(p.color, 0.5));
      box(g, w - 16, 1, d - 20, 0, 12, 5, mat('#2b2e2d', 0.9));
      for (const s of [-1, 1]) {
        box(g, 4, h - 12, 4, s * (w / 2 - 4), 12, -d / 2 + 15, M.steel());
        box(g, 3, 3, 40, s * (w / 2 - 4), h - 30, -d / 2 + 35, M.steel());
      }
      box(g, w, 8, 26, 0, h - 8, -d / 2 + 18, M.black());
      box(g, 20, 0.5, 12, 0, h, -d / 2 + 18, M.glow('#5fd3ff'));
      return g;
    } }),
];

function washerBuild(p, glassDoor) {
  const g = new THREE.Group(); const { w, d, h } = p;
  box(g, w, h, d - 2, 0, 0, -1, mat(p.color, 0.35, 0.1));
  box(g, w - 2, 10, 0.5, 0, h - 12, d / 2, mat('#d7dad8', 0.4));
  discZ(g, 3, 2, w / 2 - 10, h - 7, d / 2 + 1, M.steel(), 16);
  box(g, 10, 4, 0.4, -w / 2 + 14, h - 9, d / 2 + 0.4, M.glow('#5fd3ff'));
  const ring = add(g, new THREE.TorusGeometry(w * 0.27, 2.2, 10, 36), M.steel(), 0, h * 0.42, d / 2);
  ring.rotation.x = 0;
  discZ(g, w * 0.25, 1, 0, h * 0.42, d / 2 + 0.2, glassDoor ? mat('#3c5560', 0.05, 0.3, { transparent: true, opacity: 0.75 }) : mat('#cfd3d1', 0.4), 32);
  return g;
}

const byId = new Map(catalog.map(def => [def.id, def]));
export const itemById = id => byId.get(id);

export function itemParams(def, rec = {}) {
  const p = {
    w: rec.w ?? def.size.w,
    d: rec.d ?? def.size.d,
    h: rec.h ?? def.size.h,
    color: rec.color ?? def.color,
    elev: rec.elev ?? def.elev ?? 0,
  };
  if (def.lockD) p.d = p.w;
  return def.derive ? { ...p, ...def.derive(p) } : p;
}

export function buildItem(def, rec = {}) {
  const p = itemParams(def, rec);
  const g = def.build({ ...p, elev: 0 });
  g.position.y = p.elev || 0;
  g.name = `furniture-${def.id}`;
  return g;
}
