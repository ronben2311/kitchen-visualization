import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  itemFootprint,
  snapToWalls,
  findOverlaps,
  encodeShareState,
  decodeShareState,
} from './editor-utils.js';
import { walls } from './apartment.js';

test('itemFootprint: unrotated and 90°-rotated', () => {
  assert.deepEqual(itemFootprint({ w: 100, d: 60, rotY: 0 }), { halfX: 50, halfZ: 30 });
  const rotated = itemFootprint({ w: 100, d: 60, rotY: Math.PI / 2 });
  assert.ok(Math.abs(rotated.halfX - 30) < 1e-9);
  assert.ok(Math.abs(rotated.halfZ - 50) < 1e-9);
});

test('snapToWalls: wardrobe flush to mamad south wall face', () => {
  // safe-south wall centerline z=254.5, thickness 27 -> inner face z=268.
  // A 300x66 wardrobe centered x=803 near the wall should snap z to 268+33=301.
  const rec = { x: 803, z: 308, w: 300, d: 66, rotY: 0 };
  const result = snapToWalls(rec, walls);
  assert.equal(result.snapped, true);
  assert.equal(result.z, 301);
});

test('snapToWalls: no snap when far from every wall', () => {
  const rec = { x: 22, z: 742, w: 80, d: 80, rotY: 0 };
  const result = snapToWalls(rec, walls, 5);
  assert.equal(result.snapped, false);
  assert.equal(result.x, 22);
  assert.equal(result.z, 742);
});

test('snapToWalls: ignores walls whose span does not overlap the item', () => {
  const fakeWalls = [{ a: [0, 100], b: [50, 100], thickness: 10 }];
  const rec = { x: 500, z: 140, w: 60, d: 60, rotY: 0 };
  assert.equal(snapToWalls(rec, fakeWalls).snapped, false);
});

test('findOverlaps: detects plan overlap, ignores vertical separation', () => {
  const a = { uid: 'a', x: 0, z: 0, w: 100, d: 60, h: 90, elev: 0 };
  const b = { uid: 'b', x: 60, z: 0, w: 100, d: 60, h: 90, elev: 0 };
  const upper = { uid: 'c', x: 0, z: 0, w: 100, d: 36, h: 80, elev: 155 };
  const touching = { uid: 'd', x: 100, z: 0, w: 100, d: 60, h: 90, elev: 0 };
  const pairs = findOverlaps([a, b, upper, touching]);
  assert.deepEqual(pairs.map(([p, q]) => [p.uid, q.uid]), [['a', 'b'], ['b', 'd']]);
});

test('share state round-trips Hebrew and rejects garbage', () => {
  const snap = { prefs: { palette: 'colorful' }, placedItems: [{ name: 'ארון הזזה', x: 803 }] };
  const encoded = encodeShareState(snap);
  assert.match(encoded, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(decodeShareState(encoded), snap);
  assert.equal(decodeShareState('!!!not-base64!!!'), null);
  assert.equal(decodeShareState(''), null);
  assert.equal(decodeShareState(null), null);
});
