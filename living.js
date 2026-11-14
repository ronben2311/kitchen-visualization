import * as THREE from 'three';
import { livingRoom, planToWorld } from './apartment.js';

export function createLivingRoom({
  palette = 'colorful',
  tvSize = 55,
  diningDiameter = 115,
  diningChairs = 4,
  diningColor = null,
  diningTableColor = null,
  diningHeight = 75,
  interiorWarmth = 1.0,
  hiddenItems = [],
} = {}) {
  const root = new THREE.Group();
  root.name = 'living-and-dining-room';
  root.scale.z = -1; // Match apartment drawing coordinate mapping

  // Reusable materials
  const mat = (color, roughness = 0.7, metalness = 0.1, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

  const colors = {
    colorful: {
      sofa: '#2c5e55',       // Deep teal / forest green
      cushion1: '#d86b4f',   // Terracotta
      cushion2: '#e5ad3f',   // Warm mustard ochre
      armchair: '#cf5a3c',   // Vibrant terracotta
      chairCushion: '#f3e5ce',
      wood: '#b88959',       // Natural oak
      slats: '#a27246',      // Warm wood slats
      console: '#303d36',    // Deep slate green
      rugBase: '#ece5d8',    // Textured warm beige
      rugPattern1: '#df9253',
      rugPattern2: '#4a8277',
      rugPattern3: '#cb5c47',
      coffeeTop1: '#bc8f60',
      coffeeTop2: '#d37156',
      diningTop: '#b88959',
      diningChair1: '#2c5e55',
      diningChair2: '#cf5a3c',
      lampShade: '#f4ede2',
      metalBlack: '#1e2422',
      metalBrass: '#c49b52',
    },
    sand: {
      sofa: '#436960',
      cushion1: '#c97753',
      cushion2: '#cca268',
      armchair: '#b85e45',
      chairCushion: '#ebe3d3',
      wood: '#b58c63',
      slats: '#a77c53',
      console: '#38433d',
      rugBase: '#ebe5d8',
      rugPattern1: '#cf8f60',
      rugPattern2: '#5b857a',
      rugPattern3: '#bf634d',
      coffeeTop1: '#b58c63',
      coffeeTop2: '#bf6750',
      diningTop: '#b58c63',
      diningChair1: '#436960',
      diningChair2: '#b85e45',
      lampShade: '#f4ede2',
      metalBlack: '#1e2422',
      metalBrass: '#c49b52',
    },
    light: {
      sofa: '#567f78',
      cushion1: '#d68367',
      cushion2: '#dab579',
      armchair: '#cc7156',
      chairCushion: '#f4ede2',
      wood: '#c7a378',
      slats: '#b89467',
      console: '#4d5952',
      rugBase: '#f4f0e6',
      rugPattern1: '#d89b6e',
      rugPattern2: '#6ba297',
      rugPattern3: '#d3735b',
      coffeeTop1: '#c7a378',
      coffeeTop2: '#c9785f',
      diningTop: '#c7a378',
      diningChair1: '#567f78',
      diningChair2: '#cc7156',
      lampShade: '#faf7f2',
      metalBlack: '#282d2c',
      metalBrass: '#d4ad65',
    },
    dark: {
      sofa: '#20403a',
      cushion1: '#b55339',
      cushion2: '#b88937',
      armchair: '#9c3e25',
      chairCushion: '#ded5c5',
      wood: '#886243',
      slats: '#775235',
      console: '#1c2421',
      rugBase: '#dad2c3',
      rugPattern1: '#ab673b',
      rugPattern2: '#35635b',
      rugPattern3: '#994432',
      coffeeTop1: '#886243',
      coffeeTop2: '#9c4530',
      diningTop: '#886243',
      diningChair1: '#20403a',
      diningChair2: '#9c3e25',
      lampShade: '#e5ded1',
      metalBlack: '#141716',
      metalBrass: '#a8813f',
    },
  };

  const c = colors[palette] ?? colors.colorful;

  // Trackable interactive furniture groups
  const interactables = [];

  function registerItem(group, name, id) {
    group.name = name;
    group.rotation.order = 'YXZ';
    group.userData = { isFurniture: true, id };
    if (hiddenItems.includes(id)) {
      group.visible = false;
    } else {
      interactables.push(group);
    }
    return group;
  }

  function box(w, h, d, x, y, z, material, parent = root) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function cylinder(top, bottom, height, x, y, z, material, parent = root) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, 32), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // --- 1. Straight 3-Seater Sofa ---
  const sofaGroup = new THREE.Group();
  registerItem(sofaGroup, 'sofa-3-seater', 'sofa');
  const sofaMat = mat(c.sofa, 0.75);
  const sofaWoodLegMat = mat(c.wood, 0.6);
  const pillowMat1 = mat(c.cushion1, 0.85);
  const pillowMat2 = mat(c.cushion2, 0.85);

  // Plinth/legs
  for (const [lx, lz] of [[-95, -34], [95, -34], [-95, 34], [95, 34]]) {
    cylinder(2.4, 1.6, 12, lx, 6, lz, sofaWoodLegMat, sofaGroup);
  }
  // Base frame
  box(224, 12, 90, 0, 18, 0, sofaMat, sofaGroup);
  // Backrest
  box(224, 52, 22, 0, 50, -34, sofaMat, sofaGroup);
  // Armrests
  box(20, 36, 88, -102, 42, -1, sofaMat, sofaGroup);
  box(20, 36, 88, 102, 42, -1, sofaMat, sofaGroup);
  // 3 Seat cushions (individual & comfortable)
  const seatWidth = (184 - 4) / 3;
  for (let i = 0; i < 3; i++) {
    const cx = -92 + seatWidth / 2 + i * (seatWidth + 2);
    box(seatWidth - 1, 14, 66, cx, 31, 8, sofaMat, sofaGroup);
    // Back cushion
    box(seatWidth - 2, 38, 14, cx, 55, -20, sofaMat, sofaGroup);
  }
  // Accent throw pillows
  const p1 = box(34, 32, 10, -56, 42, -10, pillowMat1, sofaGroup);
  p1.rotation.set(-0.2, 0.25, -0.15);
  const p2 = box(32, 30, 9, 58, 42, -10, pillowMat2, sofaGroup);
  p2.rotation.set(-0.18, -0.22, 0.12);

  // --- 2. Armchair ---
  const armchairGroup = new THREE.Group();
  registerItem(armchairGroup, 'armchair', 'armchair');
  const chairMat = mat(c.armchair, 0.72);
  const chairLegMat = mat(c.wood, 0.55);
  for (const [lx, lz] of [[-32, -28], [32, -28], [-32, 28], [32, 28]]) {
    cylinder(2.2, 1.4, 14, lx, 7, lz, chairLegMat, armchairGroup);
  }
  box(82, 12, 78, 0, 20, 0, chairMat, armchairGroup);
  box(82, 50, 18, 0, 51, -30, chairMat, armchairGroup);
  box(14, 32, 76, -34, 40, -1, chairMat, armchairGroup);
  box(14, 32, 76, 34, 40, -1, chairMat, armchairGroup);
  box(52, 14, 58, 0, 33, 7, chairMat, armchairGroup);
  box(50, 36, 12, 0, 56, -17, chairMat, armchairGroup);
  const cp = box(28, 22, 7, 0, 41, -7, mat(c.chairCushion, 0.8), armchairGroup);
  cp.rotation.x = -0.2;

  // --- 3. Coffee Tables (Nested Pair) ---
  const coffeeGroup = new THREE.Group();
  registerItem(coffeeGroup, 'coffee-tables', 'coffeeTable');
  // Main table: warm oak round table
  cylinder(42, 42, 3.5, -12, 39, -12, mat(c.coffeeTop1, 0.45), coffeeGroup);
  for (const angle of [0, 2.09, 4.18]) {
    const lx = -12 + Math.cos(angle) * 28;
    const lz = -12 + Math.sin(angle) * 28;
    cylinder(1.6, 1.2, 37, lx, 18.5, lz, mat(c.metalBlack, 0.35, 0.6), coffeeGroup);
  }
  // Secondary nested table: vibrant round table slightly lower
  cylinder(27, 27, 3, 24, 33, 24, mat(c.coffeeTop2, 0.4), coffeeGroup);
  for (const angle of [0.8, 2.89, 4.98]) {
    const lx = 24 + Math.cos(angle) * 18;
    const lz = 24 + Math.sin(angle) * 18;
    cylinder(1.5, 1.1, 31.5, lx, 15.75, lz, mat(c.metalBrass, 0.3, 0.7), coffeeGroup);
  }
  // Decorative books and ceramic bowl on coffee table
  box(18, 2.5, 24, -14, 42, -10, mat(c.wood, 0.5), coffeeGroup);
  cylinder(7, 5, 4.5, -4, 43, -16, mat('#ded9cc', 0.3), coffeeGroup);

  // --- 4. Large Area Rug (Contemporary Colorful Design) ---
  const rugGroup = new THREE.Group();
  registerItem(rugGroup, 'area-rug', 'rug');
  // Canvas texture for the artistic rug
  const rugCanvas = document.createElement('canvas');
  rugCanvas.width = 512;
  rugCanvas.height = 618;
  const rctx = rugCanvas.getContext('2d');
  rctx.fillStyle = c.rugBase;
  rctx.fillRect(0, 0, 512, 618);
  // Organic color blocks
  rctx.fillStyle = c.rugPattern1;
  rctx.beginPath();
  rctx.ellipse(160, 180, 130, 110, 0.4, 0, Math.PI * 2);
  rctx.fill();
  rctx.fillStyle = c.rugPattern2;
  rctx.beginPath();
  rctx.roundRect(240, 260, 210, 240, 40);
  rctx.fill();
  rctx.fillStyle = c.rugPattern3;
  rctx.beginPath();
  rctx.ellipse(190, 450, 110, 95, -0.3, 0, Math.PI * 2);
  rctx.fill();
  // Fine lines / border
  rctx.strokeStyle = '#c4b8a2';
  rctx.lineWidth = 6;
  rctx.strokeRect(18, 18, 476, 582);

  const rugTexture = new THREE.CanvasTexture(rugCanvas);
  rugTexture.colorSpace = THREE.SRGBColorSpace;
  const rugMat = new THREE.MeshStandardMaterial({
    map: rugTexture,
    roughness: 0.92,
  });
  box(240, 1.2, 290, 0, 0.6, 0, rugMat, rugGroup);

  // --- 5. TV Wall (Slats + Floating Console + 55" TV) ---
  const tvWallGroup = new THREE.Group();
  registerItem(tvWallGroup, 'tv-wall-unit', 'tvWall');
  const slatMat = mat(c.slats, 0.65);
  const consoleMat = mat(c.console, 0.45);
  const tvScreenMat = mat('#111615', 0.1, 0.35);
  const tvBezelMat = mat('#1b2120', 0.25, 0.7);

  // Wall acoustic wood slats backing panel (200 cm wide, 260 cm high)
  const slatsWidth = 200;
  const slatsHeight = 250;
  box(slatsWidth, slatsHeight, 1.8, 0, slatsHeight / 2 + 5, -2, mat('#3b2b1d', 0.8), tvWallGroup);
  // Individual vertical wood slats
  const slatCount = 38;
  const slatPitch = slatsWidth / slatCount;
  for (let i = 0; i < slatCount; i++) {
    const sx = -slatsWidth / 2 + slatPitch * (i + 0.5);
    box(2.4, slatsHeight - 4, 2.2, sx, slatsHeight / 2 + 5, 0.2, slatMat, tvWallGroup);
  }

  // Floating media console
  box(190, 34, 38, 0, 39, 18, consoleMat, tvWallGroup);
  // Console fluted/paneled fronts
  for (let i = 0; i < 3; i++) {
    const fx = -60 + i * 60;
    box(58, 31, 1.4, fx, 39, 37.6, mat(c.wood, 0.5), tvWallGroup);
    // Subtle brass finger pull
    box(8, 1.2, 1.2, fx, 51, 38.6, mat(c.metalBrass, 0.3, 0.8), tvWallGroup);
  }
  // Console decor: small ceramic vase & decorative object
  cylinder(4.5, 3.2, 16, -72, 64, 18, mat('#ded4c5', 0.3), tvWallGroup);
  cylinder(2.8, 2.8, 11, -62, 61.5, 22, mat('#b4664f', 0.4), tvWallGroup);

  // Parametric TV Screen (diagonal: 50", 55", 65", 75", 85")
  const tvDiagonalInches = Number(tvSize) || 55;
  const tvRatio = 16 / 9;
  const diagCm = tvDiagonalInches * 2.54;
  const tvH = Math.round(diagCm / Math.sqrt(tvRatio * tvRatio + 1));
  const tvW = Math.round(tvH * tvRatio);

  const tvGroup = new THREE.Group();
  tvGroup.name = `tv-${tvDiagonalInches}-inch`;
  tvWallGroup.add(tvGroup);
  box(tvW, tvH, 3.8, 0, 122, 6, tvBezelMat, tvGroup);
  box(tvW - 2.6, tvH - 2.6, 0.4, 0, 122, 8, tvScreenMat, tvGroup);
  // Wall mount bracket behind TV
  box(36, 26, 4, 0, 122, 2, mat('#222', 0.5), tvGroup);

  // --- 6. Speakers System (Switchable: stereo / soundbar / surround / none) ---
  const speakersGroup = new THREE.Group();
  speakersGroup.name = 'speakers-system';
  tvWallGroup.add(speakersGroup);

  // Option A: Stereo Bookshelf Speakers (on Console)
  const stereoGroup = new THREE.Group();
  stereoGroup.name = 'speakers-stereo';
  speakersGroup.add(stereoGroup);
  for (const sx of [-82, 82]) {
    const spk = new THREE.Group();
    spk.position.set(sx, 70, 18);
    stereoGroup.add(spk);
    box(16, 26, 20, 0, 0, 0, mat('#2b3330', 0.4, 0.2), spk);
    // Woofer & Tweeter
    cylinder(5.5, 5.5, 0.6, 0, -3, 10.3, mat(c.metalBrass, 0.35, 0.6), spk);
    cylinder(2.4, 2.4, 0.6, 0, 6.5, 10.3, mat('#d99b38', 0.25, 0.8), spk);
  }
  // Subwoofer beside console
  box(28, 34, 32, 114, 17, 18, mat('#222a27', 0.5), stereoGroup);
  cylinder(10, 10, 0.8, 114, 17, 34.4, mat('#333f3b', 0.3), stereoGroup);

  // Option B: Slim Soundbar (Under TV)
  const soundbarGroup = new THREE.Group();
  soundbarGroup.name = 'speakers-soundbar';
  soundbarGroup.visible = false;
  speakersGroup.add(soundbarGroup);
  box(96, 6.5, 9.5, 0, 84, 9, mat('#1c2321', 0.3, 0.5), soundbarGroup);
  // Subwoofer beside console
  box(26, 32, 30, 114, 16, 18, mat('#222a27', 0.5), soundbarGroup);

  // Option C: 4 Ceiling / High-Wall Surround Speakers
  const surroundGroup = new THREE.Group();
  surroundGroup.name = 'speakers-surround';
  surroundGroup.visible = false;
  root.add(surroundGroup); // Added directly to root since they are at apartment bounds
  for (const pt of livingRoom.surroundPoints) {
    const sg = new THREE.Group();
    sg.position.set(pt.x, pt.y, pt.z);
    surroundGroup.add(sg);
    // Compact angled satellite speaker
    box(14, 18, 12, 0, 0, 0, mat('#232a28', 0.4), sg);
    cylinder(4.5, 4.5, 0.5, 0, 0, 6.2, mat(c.metalBrass, 0.3, 0.7), sg);
    // Wall mount arm
    cylinder(1.2, 1.2, 6, 0, 0, -6, mat(c.metalBlack, 0.4), sg);
  }

  // --- 7. Floor Lamp & Large Indoor Plant ---
  const lampGroup = new THREE.Group();
  registerItem(lampGroup, 'floor-lamp', 'lamp');
  cylinder(19, 19, 2.5, 0, 1.25, 0, mat(c.metalBrass, 0.3, 0.8), lampGroup);
  cylinder(1.5, 1.5, 142, 0, 72, 0, mat(c.metalBrass, 0.3, 0.8), lampGroup);
  // Elegant conical fabric shade
  cylinder(16, 23, 28, 0, 142, 0, mat(c.lampShade, 0.9, 0, { side: THREE.DoubleSide }), lampGroup);
  const lampLight = new THREE.PointLight('#fff3d6', 4500, 280, 2);
  lampLight.position.set(0, 140, 0);
  lampGroup.add(lampLight);

  const plantGroup = new THREE.Group();
  registerItem(plantGroup, 'potted-plant', 'plant');
  // Ceramic planter pot
  cylinder(17, 13, 38, 0, 19, 0, mat('#f1ece1', 0.5), plantGroup);
  cylinder(13.5, 13.5, 2, 0, 36, 0, mat('#3d2b1f', 0.9), plantGroup);
  // Lush tropical leaves (Monstera style)
  const leafMat = mat('#29543e', 0.65);
  for (let i = 0; i < 9; i++) {
    const angle = i * (Math.PI * 2 / 9) + 0.3;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), leafMat);
    const rad = 14 + (i % 3) * 6;
    leaf.position.set(Math.cos(angle) * rad, 52 + (i % 4) * 8, Math.sin(angle) * rad);
    leaf.scale.set(11, 0.8, 22);
    leaf.rotation.set(0.35 + (i % 3) * 0.1, angle, 0.45);
    plantGroup.add(leaf);
  }

  // --- 8. Sheer Balcony Curtains (Along North Slider) ---
  const curtainGroup = new THREE.Group();
  curtainGroup.name = 'balcony-curtains';
  root.add(curtainGroup);
  const curtainMat = new THREE.MeshStandardMaterial({
    color: '#faf6ee',
    roughness: 0.85,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  // Curtain rod along balcony slider (x: -160 to 210, z: 928, y: 262)
  cylinder(1.4, 1.4, 360, 25, 262, 928, mat(c.metalBlack, 0.3, 0.7), curtainGroup);
  curtainGroup.children[curtainGroup.children.length - 1].rotation.z = Math.PI / 2;
  // Draped side curtains
  box(36, 256, 12, -145, 130, 928, curtainMat, curtainGroup);
  box(36, 256, 12, 195, 130, 928, curtainMat, curtainGroup);

  // --- 9. Round Dining Table & Modern Chairs (near kitchen entrance) ---
  const diningGroup = new THREE.Group();
  registerItem(diningGroup, 'dining-area', 'dining');
  root.add(diningGroup);

  const dt = livingRoom.diningTable;
  diningGroup.position.set(dt.x, 0, dt.z);

  const tableDiameter = Number(diningDiameter) || dt.diameter;
  const numChairs = Number(diningChairs) || 4;
  const chairDist = tableDiameter / 2 + 10;
  const tableTopH = Number(diningHeight) || 75;
  const tableMat = diningTableColor ? mat(diningTableColor, 0.5) : mat(c.diningTop, 0.5);
  const chairColor1 = diningColor || c.diningChair1;
  const chairColor2 = diningColor ? shade(diningColor, 0.15) : c.diningChair2;

  // Round Table
  const tableGroup = new THREE.Group();
  diningGroup.add(tableGroup);
  // Table top: Ø tableDiameter cm, thickness 3.5 cm, height tableTopH cm
  cylinder(tableDiameter / 2, tableDiameter / 2, 3.5, 0, tableTopH - 1.75, 0, tableMat, tableGroup);
  // Pedestal base
  cylinder(8, 12, tableTopH - 5, 0, (tableTopH - 5) / 2 + 2.5, 0, mat(c.wood, 0.55), tableGroup);
  cylinder(Math.min(35, tableDiameter * 0.28), Math.min(35, tableDiameter * 0.28), 2.5, 0, 1.25, 0, mat(c.metalBlack, 0.35, 0.6), tableGroup);
  // Centerpiece bowl
  cylinder(12, 8, 5, 0, tableTopH + 2.5, 0, mat('#f1ede2', 0.35), tableGroup);
  cylinder(4, 4, 3, 0, tableTopH + 3, 0, mat(c.cushion2, 0.5), tableGroup);

  // Modern Chairs around the table
  for (let i = 0; i < numChairs; i++) {
    const angle = (i * Math.PI * 2) / numChairs + Math.PI / numChairs;
    const chair = new THREE.Group();
    chair.position.set(Math.cos(angle) * chairDist, 0, Math.sin(angle) * chairDist);
    chair.rotation.y = -angle + Math.PI / 2;
    tableGroup.add(chair);

    const chairFabric = mat(i % 2 === 0 ? chairColor1 : chairColor2, 0.8);
    // Legs
    for (const [lx, lz] of [[-17, -17], [17, -17], [-17, 17], [17, 17]]) {
      cylinder(1.4, 0.9, 44, lx, 22, lz, mat(c.metalBlack, 0.4), chair);
    }
    // Round curved seat
    cylinder(21, 20, 5, 0, 46.5, 0, chairFabric, chair);
    // Curved backrest
    const backrest = new THREE.Mesh(new THREE.CylinderGeometry(21, 21, 24, 24, 1, true, -Math.PI / 2.2, Math.PI / 1.1), chairFabric);
    backrest.position.set(0, 68, -4);
    chair.add(backrest);
  }

  // Ceiling pendant lamp over dining table
  cylinder(18, 22, 18, 0, 195, 0, mat(c.metalBrass, 0.3, 0.8, { side: THREE.DoubleSide }), diningGroup);
  cylinder(0.4, 0.4, 75, 0, 232.5, 0, mat(c.metalBlack, 0.4), diningGroup);
  const diningLight = new THREE.PointLight('#fff2cf', 3600, 220, 2);
  diningLight.position.set(0, 190, 0);
  diningGroup.add(diningLight);

  const initialWarmth = Number(interiorWarmth) >= 0 ? Number(interiorWarmth) : 1.0;
  lampLight.intensity = 4500 * initialWarmth;
  diningLight.intensity = 3600 * initialWarmth;
  lampLight.visible = initialWarmth > 0;
  diningLight.visible = initialWarmth > 0;

  // Add living items to root
  root.add(rugGroup, sofaGroup, armchairGroup, coffeeGroup, tvWallGroup, lampGroup, plantGroup);

  // Position living items according to preset
  function applyPreset(presetKey, customPositions = {}) {
    const preset = livingRoom.presets[presetKey] ?? livingRoom.presets['east-sofa'];
    const p = (key, fallback) => customPositions[key] ?? fallback;

    const setTransform = (group, cfg) => {
      if (!group || !cfg) return;
      group.position.set(cfg.x, cfg.y ?? 0, cfg.z);
      group.rotation.y = cfg.rotY ?? 0;
    };

    setTransform(sofaGroup, p('sofa', preset.sofa));
    setTransform(tvWallGroup, p('tvWall', preset.tvWall));
    setTransform(armchairGroup, p('armchair', preset.armchair));
    setTransform(coffeeGroup, p('coffeeTable', preset.coffeeTable));
    setTransform(rugGroup, p('rug', preset.rug));
    setTransform(lampGroup, p('lamp', preset.lamp));
    setTransform(plantGroup, p('plant', preset.plant));
    setTransform(diningGroup, p('dining', { x: dt.x, y: 0, z: dt.z, rotY: 0 }));
  }

  function setSpeakers(mode) {
    stereoGroup.visible = mode === 'stereo';
    soundbarGroup.visible = mode === 'soundbar';
    surroundGroup.visible = mode === 'surround';
  }

  function setDiningVisible(visible) {
    diningGroup.visible = visible && !hiddenItems.includes('dining');
  }

  return {
    root,
    interactables,
    applyPreset,
    setSpeakers,
    setDiningVisible,
    items: {
      sofa: sofaGroup,
      armchair: armchairGroup,
      coffeeTable: coffeeGroup,
      tvWall: tvWallGroup,
      rug: rugGroup,
      lamp: lampGroup,
      plant: plantGroup,
      dining: diningGroup,
      speakers: speakersGroup,
    },
  };
}

