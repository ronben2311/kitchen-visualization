import test from 'node:test';
import assert from 'node:assert/strict';
import {
  apartment, rooms, walls, wallLength, wallPieces, pointOnWall,
  planToWorld, planToSvg, apartmentPlanSvg,
} from './apartment.js';
import { layout } from './layout.js';
import { categories, catalog, itemById, buildItem } from './furniture-library.js';

const byRoom = id => rooms.find(room => room.id === id);
const byWall = id => walls.find(wall => wall.id === id);
const bounds = polygon => {
  const xs = polygon.map(([x]) => x);
  const zs = polygon.map(([, z]) => z);
  return [Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)];
};

function pointInPolygon(x, z, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, zi] = polygon[i], [xj, zj] = polygon[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

test('2D and 3D share the drawing handedness and locations', () => {
  assert.deepEqual(planToSvg(380, 133), [380, -133]);
  assert.deepEqual(planToWorld(380, 133, 105), [380, 105, -133]);
  assert.ok(byRoom('bedroom-3').label[0] < byRoom('bedroom-1').label[0]);
  assert.ok(byRoom('balcony').label[1] > byRoom('living').label[1]);
  const kitchenWindow = byWall('kitchen-window-wall');
  const opening = kitchenWindow.openings.find(item => item.id === 'kitchen-window');
  const center = pointOnWall(kitchenWindow, opening.at + opening.width / 2);
  assert.ok(center[0] > layout.hob.x);
  assert.equal(opening.at, layout.window.z);
  assert.equal(opening.width, layout.window.width);
});

test('standard bedroom and kitchen windows are 125 cm width and 150 cm height', () => {
  const standardWindows = [
    { wallId: 'living-balcony', windowId: 'bedroom-3-window' },
    { wallId: 'bedroom-2-north', windowId: 'bedroom-2-window' },
    { wallId: 'east-exterior', windowId: 'bedroom-1-window' },
    { wallId: 'east-exterior', windowId: 'primary-east-window' },
    { wallId: 'safe-east', windowId: 'safe-window' },
    { wallId: 'kitchen-window-wall', windowId: 'kitchen-window' },
  ];
  for (const { wallId, windowId } of standardWindows) {
    const w = byWall(wallId);
    const win = w.openings.find(o => o.id === windowId);
    assert.ok(win, `Window ${windowId} must exist`);
    assert.equal(win.width, 125, `${windowId} width`);
    assert.equal(win.height, 150, `${windowId} height`);
  }
  const primaryNorth = byWall('primary-north').openings.find(o => o.id === 'primary-north-window');
  assert.equal(primaryNorth.width, 200);
  assert.equal(primaryNorth.height, 230);
  const salonSlider = byWall('living-balcony').openings.find(o => o.id === 'balcony-slider');
  assert.equal(salonSlider.width, 300);
});

test('traced rooms and balcony retain the stated dimensions', () => {
  const expected = {
    'bedroom-3': [280, 330],
    'guest-bath': [175, 185],
    'bedroom-2': [275, 340],
    'ensuite': [175, 203],
    'bedroom-1': [340, 270],
    'safe-room': [306, 295],
    'bathroom': [235, 185],
    'utility': [225, 140],
    'balcony': [670, 280],
  };
  for (const [id, dimensions] of Object.entries(expected)) {
    assert.deepEqual(bounds(byRoom(id).polygon), dimensions, id);
  }
  assert.equal(byRoom('service').measured, false);
  assert.match(byRoom('service').dimensions, /≈/);
  assert.equal(apartment.height, 270);
  assert.ok(apartment.assumptions.some(text => text.includes('הנחות')));
});

test('balcony and exterior recess have distinct floor coverage', () => {
  assert.ok(pointInPolygon(-143, 1090, apartment.balcony));
  assert.equal(pointInPolygon(300, 1090, apartment.balcony), false);
  assert.equal(pointInPolygon(300, 1090, apartment.outline), false);
  assert.equal(pointInPolygon(533, 70, apartment.utility), true);
});

test('all wall openings and generated pieces fit their host walls', () => {
  const ids = new Set();
  for (const wall of walls) {
    assert.ok(wallLength(wall) > 0, wall.id);
    assert.ok(wall.thickness > 0 && wall.height > 0, wall.id);
    let end = 0;
    for (const opening of [...wall.openings].sort((a, b) => a.at - b.at)) {
      assert.equal(ids.has(opening.id), false, opening.id);
      ids.add(opening.id);
      assert.ok(opening.at >= end, opening.id);
      assert.ok(opening.at + opening.width <= wallLength(wall), opening.id);
      assert.ok(opening.sill >= 0 && opening.sill + opening.height <= wall.height, opening.id);
      assert.ok(opening.width > 0 && opening.height > 0, opening.id);
      end = opening.at + opening.width;
    }
    for (const piece of wallPieces(wall)) {
      assert.ok(piece.from >= 0 && piece.to <= wallLength(wall), wall.id);
      assert.ok(piece.bottom >= 0 && piece.top <= wall.height, wall.id);
    }
  }
  assert.ok(ids.has('balcony-slider'));
  assert.ok(ids.has('entry-door'));
  assert.ok(ids.has('kitchen-window'));
});

test('doors connect living space to each interior room and the balcony', () => {
  const step = 5;
  const minX = -510, maxX = 1010, minZ = -30, maxZ = 1260;
  const cols = Math.floor((maxX - minX) / step) + 1;
  const rows = Math.floor((maxZ - minZ) / step) + 1;
  const walkable = new Uint8Array(cols * rows);
  const floors = [apartment.outline, ...rooms.filter(room => room.polygon).map(room => room.polygon)];
  const wallData = walls.map(wall => {
    const length = wallLength(wall);
    return {
      wall, length,
      dx: (wall.b[0] - wall.a[0]) / length,
      dz: (wall.b[1] - wall.a[1]) / length,
    };
  });
  for (let row = 0; row < rows; row++) {
    const z = minZ + row * step;
    for (let col = 0; col < cols; col++) {
      const x = minX + col * step;
      if (!floors.some(polygon => pointInPolygon(x, z, polygon))) continue;
      const blocked = wallData.some(({ wall, length, dx, dz }) => {
        const px = x - wall.a[0], pz = z - wall.a[1];
        const along = px * dx + pz * dz;
        const perpendicular = Math.abs(px * dz - pz * dx);
        if (along < 0 || along > length || perpendicular >= wall.thickness / 2) return false;
        return !wall.openings.some(opening => opening.type === 'door' &&
          along > opening.at && along < opening.at + opening.width);
      });
      if (!blocked) walkable[row * cols + col] = 1;
    }
  }
  const index = (x, z) => Math.round((z - minZ) / step) * cols + Math.round((x - minX) / step);
  const start = index(190, 440);
  assert.equal(walkable[start], 1, 'starting point in dining area');
  const visited = new Uint8Array(walkable.length);
  const queue = new Int32Array(walkable.length);
  let head = 0, tail = 0;
  queue[tail++] = start;
  visited[start] = 1;
  while (head < tail) {
    const current = queue[head++];
    const row = Math.floor(current / cols), col = current % cols;
    for (const [dc, dr] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const nextCol = col + dc, nextRow = row + dr;
      if (nextCol < 0 || nextCol >= cols || nextRow < 0 || nextRow >= rows) continue;
      const next = nextRow * cols + nextCol;
      if (walkable[next] && !visited[next]) {
        visited[next] = 1;
        queue[tail++] = next;
      }
    }
  }
  for (const id of ['kitchen', 'living', 'bedroom-3', 'guest-bath', 'bedroom-2',
    'primary', 'ensuite', 'bedroom-1', 'safe-room', 'bathroom', 'service', 'balcony']) {
    const [x, z] = byRoom(id).label;
    assert.equal(visited[index(x, z)], 1, `${id} must be accessible`);
  }
});

test('whole-apartment plan labels all areas but furniture only in the kitchen by default', () => {
  const svg = apartmentPlanSvg();
  for (const room of rooms) assert.ok(svg.includes(`data-room="${room.id}"`), room.id);
  assert.equal((svg.match(/data-furniture=/g) ?? []).length, 1);
  assert.match(svg, /data-furniture="kitchen"/);
  assert.match(svg, /data-appliance="induction"/);
  assert.match(svg, /data-opening="kitchen-window"/);
  assert.doesNotMatch(apartmentPlanSvg({ furnished: false }), /data-furniture=/);
  assert.doesNotMatch(apartmentPlanSvg({ dimensions: false }), /class="room-dimension"/);
  assert.doesNotMatch(apartmentPlanSvg({ dimensions: false }), /data-room=/);
});

test('living room and dining room can be rendered with selectable presets and speakers', () => {
  const svgLiving = apartmentPlanSvg({ livingFurnished: true, diningFurnished: true, livingLayout: 'east-sofa', speakers: 'stereo' });
  assert.match(svgLiving, /data-furniture="living"/);
  assert.match(svgLiving, /data-furniture="dining"/);
  assert.match(svgLiving, /data-appliance="tv-55"/);
  assert.match(svgLiving, /data-speakers="stereo"/);
  assert.match(svgLiving, /data-layout="east-sofa"/);

  const svgWest = apartmentPlanSvg({ livingFurnished: true, livingLayout: 'west-sofa', speakers: 'surround' });
  assert.match(svgWest, /data-layout="west-sofa"/);
  assert.match(svgWest, /data-speakers="surround"/);

  const svgSoundbar = apartmentPlanSvg({ livingFurnished: true, speakers: 'soundbar' });
  assert.match(svgSoundbar, /data-speakers="soundbar"/);

  const svgPlaced = apartmentPlanSvg({
    placedItems: [
      { uid: 'item-1', type: 'double-bed', name: 'מיטה זוגית (הורים)', w: 180, d: 210, h: 95, x: 802, z: 723, rotY: 0, color: '#2e6f68' },
      { uid: 'item-2', type: 'turntable-stand', name: 'פטיפון ושידת תקליטים', w: 90, d: 42, h: 82, x: 50, z: 700, rotY: 0.5, color: '#b58858' },
    ],
  });
  assert.match(svgPlaced, /data-placed-type="double-bed"/);
  assert.match(svgPlaced, /data-placed-type="turntable-stand"/);
});

test('furniture library builds all 42+ parametric items and supports dynamic resizing', () => {
  assert.ok(categories.length >= 10);
  assert.ok(catalog.length >= 40);
  const requiredIds = [
    'bed-double', 'bed-single', 'dresser', 'speaker-floor',
    'turntable', 'guitar', 'keyboard', 'desk',
    'k-base', 'k-sink', 'k-hob', 'fridge',
  ];
  for (const id of requiredIds) {
    assert.ok(itemById(id), `Catalog must include ${id}`);
  }
  for (const def of catalog) {
    const defaultGroup = buildItem(def, {});
    assert.ok(defaultGroup.children.length > 0, `${def.id} default build has meshes`);
    const resizedGroup = buildItem(def, {
      w: def.w + 30,
      d: def.d + 20,
      h: def.h + 15,
      elev: (def.elev || 0) + 10,
      color: '#d96b52',
    });
    assert.ok(resizedGroup.children.length > 0, `${def.id} resized build has meshes`);
  }
});
