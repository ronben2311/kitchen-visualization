import * as THREE from 'three';
import { apartment, rooms, walls, wallPieces, wallLength, pointOnWall, livingRoom, planToWorld } from './apartment.js';

export function createApartment({ cutawayHeight = 115, wallColor = '#deded2', floorColor = '#e9e5d9' } = {}) {
  // Children retain drawing coordinates; this single conversion is shared
  // with the kitchen group and agrees with planToWorld in apartment.js.
  const root = new THREE.Group();
  root.name = 'unfurnished-apartment-shell';
  root.scale.z = -1;
  const structure = new THREE.Group();
  const fullWalls = new THREE.Group();
  const cutWalls = new THREE.Group();
  const labels = new THREE.Group();
  structure.name = 'walls-and-openings';
  fullWalls.name = 'walls-full';
  cutWalls.name = 'walls-cutaway';
  labels.name = 'room-labels';
  cutWalls.visible = false;
  structure.add(fullWalls, cutWalls);
  root.add(structure, labels);
  const material = color => new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
  const floor = material(floorColor);
  const outdoor = material('#becaaa');
  const wet = material('#c9d6ce');
  const roomFloor = material(floorColor);
  const plaster = material(wallColor);
  const cutSurface = material('#84927f');
  const frame = material('#718579');
  const rail = material('#abb39f');
  const glass = new THREE.MeshStandardMaterial({
    color: '#a6cccc', roughness: 0.3, transparent: true, opacity: 0.3,
    side: THREE.DoubleSide, depthWrite: false,
  });
  function slab(polygon, mat, y, name) {
    const shape = new THREE.Shape();
    polygon.forEach(([x, z], i) => i ? shape.lineTo(x, -z) : shape.moveTo(x, -z));
    shape.closePath();
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
    mesh.name = name;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  }
  slab(apartment.outline, floor, -0.2, 'apartment-floor');
  for (const room of rooms.filter(r => r.polygon)) {
    slab(room.polygon, room.outdoor ? outdoor : room.wet ? wet : roomFloor, 0, `floor-${room.id}`);
  }
  function wallBox(parent, w, from, to, bottom, top, depth, mat) {
    const center = pointOnWall(w, (from + to) / 2);
    const surface = parent === cutWalls && mat === plaster
      ? [mat, mat, cutSurface, mat, mat, mat]
      : mat;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(to - from, top - bottom, depth), surface);
    mesh.position.set(center[0], (bottom + top) / 2, center[1]);
    mesh.name = `wall-${w.id}`;
    mesh.rotation.y = -Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
  }
  function buildCutWalls(height) {
    while (cutWalls.children.length > 0) {
      const child = cutWalls.children[0];
      cutWalls.remove(child);
      if (child.geometry) child.geometry.dispose();
    }
    for (const w of walls) {
      for (const p of wallPieces(w)) {
        const mat = w.height < 130 ? rail : plaster;
        const cutTop = Math.min(p.top, height);
        if (p.bottom < cutTop) {
          wallBox(cutWalls, w, p.from, p.to, p.bottom, cutTop, w.thickness, mat);
        }
      }
      for (const o of w.openings) {
        if (o.type === 'door' && o.id !== 'balcony-slider') continue;
        const top = o.sill + o.height;
        const cutTop = Math.min(top, height);
        if (o.sill < cutTop) {
          wallBox(cutWalls, w, o.at, o.at + o.width, o.sill, cutTop, 1.2, glass);
          for (const from of [o.at, o.at + o.width / 2 - 1.2, o.at + o.width - 2.4]) {
            wallBox(cutWalls, w, from, from + 2.4, o.sill, cutTop, 5, frame);
          }
          for (const bottom of [o.sill, top - 2.4]) {
            if (bottom < cutTop) {
              wallBox(cutWalls, w, o.at, o.at + o.width, bottom, Math.min(bottom + 2.4, cutTop), 5, frame);
            }
          }
        }
      }
    }
  }

  for (const w of walls) {
    for (const p of wallPieces(w)) {
      wallBox(fullWalls, w, p.from, p.to, p.bottom, p.top, w.thickness, w.height < 130 ? rail : plaster);
    }
    for (const o of w.openings) {
      if (o.type === 'door' && o.id !== 'balcony-slider') continue;
      const top = o.sill + o.height;
      wallBox(fullWalls, w, o.at, o.at + o.width, o.sill, top, 1.2, glass);
      for (const from of [o.at, o.at + o.width / 2 - 1.2, o.at + o.width - 2.4]) {
        wallBox(fullWalls, w, from, from + 2.4, o.sill, top, 5, frame);
      }
      for (const bottom of [o.sill, top - 2.4]) {
        wallBox(fullWalls, w, o.at, o.at + o.width, bottom, bottom + 2.4, 5, frame);
      }
    }
  }
  buildCutWalls(cutawayHeight);
  function roomLabel(room) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f9f8f2f2';
    ctx.beginPath();
    ctx.roundRect(0, 0, 512, 160, 16);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#243c2b';
    ctx.font = 'bold 52px Arial';
    ctx.fillText(room.name, 256, 64, 490);
    ctx.fillStyle = '#536b4c';
    ctx.font = '40px Arial';
    ctx.direction = /[\u0590-\u05ff]/.test(room.dimensions) ? 'rtl' : 'ltr';
    ctx.fillText(room.dimensions, 256, 128, 490);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false }));
    sprite.position.set(room.label[0], 10, room.label[1]);
    sprite.scale.set(room.id === 'hall' ? 85 : 175, room.id === 'hall' ? 26.5 : 54.7, 1);
    labels.add(sprite);
  }
  rooms.forEach(roomLabel);

  function windowLabel(w, o) {
    const center = pointOnWall(w, o.at + o.width / 2);
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 112;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1b342dee';
    ctx.beginPath();
    ctx.roundRect(0, 0, 384, 112, 16);
    ctx.fill();
    ctx.strokeStyle = '#5ee0b4';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#7fe5c8';
    ctx.font = 'bold 32px Arial';
    let title = 'חלון';
    if (o.id === 'balcony-slider') title = 'ויטרינת סלון';
    else if (o.id === 'kitchen-window') title = 'חלון מטבח';
    else if (o.id === 'primary-north-window') title = 'חלון הורים';
    else if (o.id === 'safe-window') title = 'חלון ממ״ד';
    ctx.fillText(title, 192, 42);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px Arial';
    ctx.fillText(`${o.width} × ${o.height} ס״מ`, 192, 94);

    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false }));
    const topY = Math.min(apartment.height + 20, o.sill + o.height + 22);
    sprite.position.set(center[0], topY, center[1]);
    sprite.scale.set(70, 20.4, 1);
    labels.add(sprite);
  }

  for (const w of walls) {
    for (const o of w.openings) {
      if (o.type === 'window' || o.id === 'balcony-slider') {
        windowLabel(w, o);
      }
    }
  }
  return {
    root,
    setCutaway(enabled) {
      fullWalls.visible = !enabled;
      cutWalls.visible = enabled;
    },
    setCutawayHeight(h) {
      buildCutWalls(h);
    },
    setWallColor(c) {
      plaster.color.set(c);
    },
    setFloorColor(c) {
      floor.color.set(c);
      roomFloor.color.set(c);
    },
    setLabels(visible) { labels.visible = visible; },
    stats: {
      rooms: rooms.length,
      walls: walls.length,
      openings: walls.reduce((n, w) => n + w.openings.length, 0),
      furnishedRooms: [],
      wallLengths: Object.fromEntries(walls.map(w => [w.id, wallLength(w)])),
    },
  };
}
