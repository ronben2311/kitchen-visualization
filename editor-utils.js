// Pure editor helpers: footprints, wall snapping, overlap checks and
// share-link encoding. All coordinates are plan centimeters
// (x right, z up the sheet), matching apartment.js.

const num = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

// Half-extents of the axis-aligned bounding box of a rotated rectangle.
export function itemFootprint(rec) {
  const halfW = Math.abs(num(rec?.w)) / 2;
  const halfD = Math.abs(num(rec?.d)) / 2;
  const rot = num(rec?.rotY);
  const cos = Math.abs(Math.cos(rot));
  const sin = Math.abs(Math.sin(rot));
  return {
    halfX: halfW * cos + halfD * sin,
    halfZ: halfW * sin + halfD * cos,
  };
}

// Snap an item's AABB edges flush to nearby wall faces. Only axis-aligned
// walls are considered, and only when the item's span along the wall
// overlaps the wall segment. Returns the (possibly unchanged) center.
export function snapToWalls(rec, walls, threshold = 12) {
  const x = num(rec?.x);
  const z = num(rec?.z);
  const { halfX, halfZ } = itemFootprint(rec);
  let bestDx = null;
  let bestDz = null;

  for (const wall of walls || []) {
    const [ax, az] = wall.a;
    const [bx, bz] = wall.b;
    const halfT = num(wall.thickness) / 2;
    if (Math.abs(az - bz) < 0.001 && Math.abs(ax - bx) > 0.001) {
      // Horizontal wall (constant z): snap in z.
      const lo = Math.min(ax, bx);
      const hi = Math.max(ax, bx);
      if (x + halfX < lo || x - halfX > hi) continue;
      for (const face of [az - halfT, az + halfT]) {
        // Item above the face (its bottom edge touches) or below it.
        for (const target of [face + halfZ, face - halfZ]) {
          const dz = target - z;
          if (Math.abs(dz) <= threshold && (bestDz === null || Math.abs(dz) < Math.abs(bestDz))) {
            bestDz = dz;
          }
        }
      }
    } else if (Math.abs(ax - bx) < 0.001 && Math.abs(az - bz) > 0.001) {
      // Vertical wall (constant x): snap in x.
      const lo = Math.min(az, bz);
      const hi = Math.max(az, bz);
      if (z + halfZ < lo || z - halfZ > hi) continue;
      for (const face of [ax - halfT, ax + halfT]) {
        for (const target of [face + halfX, face - halfX]) {
          const dx = target - x;
          if (Math.abs(dx) <= threshold && (bestDx === null || Math.abs(dx) < Math.abs(bestDx))) {
            bestDx = dx;
          }
        }
      }
    }
  }

  const snapped = bestDx !== null || bestDz !== null;
  return {
    x: Math.round((x + (bestDx || 0)) * 10) / 10,
    z: Math.round((z + (bestDz || 0)) * 10) / 10,
    snapped,
  };
}

// Pairs of records whose rotated AABBs overlap in plan and whose vertical
// ranges (elev .. elev+h) also overlap. Touching edges do not count.
export function findOverlaps(records, epsilon = 1) {
  const items = (records || []).map(rec => ({
    rec,
    x: num(rec.x),
    z: num(rec.z),
    ...itemFootprint(rec),
    bottom: num(rec.elev),
    top: num(rec.elev) + Math.abs(num(rec.h)),
  }));
  const pairs = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      if (a.bottom >= b.top - epsilon || b.bottom >= a.top - epsilon) continue;
      const overlapX = a.halfX + b.halfX - Math.abs(a.x - b.x);
      const overlapZ = a.halfZ + b.halfZ - Math.abs(a.z - b.z);
      if (overlapX > epsilon && overlapZ > epsilon) pairs.push([a.rec, b.rec]);
    }
  }
  return pairs;
}

// Base64url of UTF-8 JSON, safe for URL hashes and Hebrew text.
export function encodeShareState(snapshot) {
  const bytes = new TextEncoder().encode(JSON.stringify(snapshot));
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeShareState(str) {
  try {
    if (!str || typeof str !== 'string') return null;
    const base64 = str.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, ch => ch.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}
