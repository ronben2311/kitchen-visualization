import test from 'node:test';
import assert from 'node:assert/strict';
import { layout, clearances, overlaps, planSvg } from './layout.js';

test('drawing dimensions and original hob/sink locations remain fixed', () => {
  assert.equal(layout.width, 380);
  assert.equal(layout.leftWall, 333);
  assert.equal(layout.openDepth, 568);
  assert.deepEqual(layout.hob, { x: 258, z: 30, w: 80, d: 52 });
  assert.equal(layout.sink.z, 165);
  assert.equal(layout.window.width, 125);
  assert.equal(layout.window.height, 150);
  assert.ok(layout.hob.x - layout.hob.w / 2 >= 65);
  assert.ok(layout.hob.x + layout.hob.w / 2 <= 320);
  assert.ok(layout.hob.z + layout.hob.d / 2 <= 60);
});

test('cabinet runs do not overlap', () => {
  const footprints = [layout.back, layout.left, layout.right];
  for (let i = 0; i < footprints.length; i++) {
    for (let j = i + 1; j < footprints.length; j++) {
      assert.equal(overlaps(footprints[i], footprints[j]), false, `${i} overlaps ${j}`);
    }
  }
});

test('center stays open with no island or table', () => {
  assert.equal(Object.hasOwn(layout, 'island'), false);
  assert.equal(Object.hasOwn(layout, 'table'), false);
  assert.deepEqual(clearances(), {
    betweenRuns: 255,
    clearDepth: 273,
  });
});

test('all plan palettes support dimensions and leave the center open', () => {
  for (const palette of ['sand', 'light', 'dark']) {
    const svg = planSvg({ palette });
    assert.match(svg, /viewBox="-56 -28 510 666"/);
    assert.doesNotMatch(svg, /אי הכנה/);
    assert.match(svg, /class="dimension"/);
  }
  const svg = planSvg({ dimensions: false });
  assert.doesNotMatch(svg, /אי הכנה/);
  assert.doesNotMatch(svg, /class="dimension"/);
});
