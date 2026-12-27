import { layout } from './layout.js';

// Drawing coordinates: x points right, z points up the sheet, in centimeters.
// The kitchen's inside lower-left corner is (0, 0). Never use drawing z as
// world z: that reflects the plan when viewed from above in a Y-up scene.
export const planToWorld = (x, z, height = 0) => [x, height, -z];
export const planToSvg = (x, z) => [x, -z];
export const rectangle = (x, z, width, depth) => [
  [x, z], [x + width, z], [x + width, z + depth], [x, z + depth],
];
export const apartment = {
  units: 'cm',
  height: 270,
  bounds: { minX: -510, maxX: 1016, minZ: -45, maxZ: 1272 },
  outline: [
    [-490, 368], [-200, 368], [-200, 308], [-25, 308], [-25, -25],
    [666, -25], [666, 241], [996, 241], [996, 1252], [375, 1252],
    [375, 1158], [430, 1158], [430, 950], [-490, 950],
  ],
  balcony: rectangle(-478, 950, 670, 280),
  utility: rectangle(421, 0, 225, 140),
  assumptions: [
    'גובה קירות 270 ס״מ וגובה מעקה 110 ס״מ הם הנחות, לא מידות מהשרטוט.',
    'מידות החדרים הכתובות נשמרו. מיקומי הקירות חוברו באמצעות שרשראות המידות; מפגשים, מגרעות ופרטי מעטפת הושלמו מקריאה בקנה מידה.',
    'אזור השירות בעומק כ־95 ס״מ, מיקום דלת יחידת ההורים ופתח השירות למסתור הוערכו גרפית.',
    'בהיעדר סימון חד־משמעי, הונח שהמגרעת מימין למעקה אינה חלק מרצפת המרפסת; יש לאמת. המסתור נפרד מן המרפסת.',
    'גובה אדן חלון המטבח ופרטי פתיחת הדלתות טעונים אימות. זהו מודל עבודה, לא תוכנית לביצוע.',
  ],
};

export const rooms = [
  { id: 'kitchen', name: 'מטבח', label: [190, 205], dimensions: 'רוחב 380 · קיר 333', measured: true, furnished: true },
  { id: 'dining', name: 'פינת אוכל', label: [190, 440], dimensions: 'עגולה Ø 115', measured: false },
  { id: 'living', name: 'חדר מגורים', label: [22, 750], dimensions: '420 × 585', measured: true },
  { id: 'entry', name: 'כניסה', label: [-105, 412], dimensions: 'פתח 100', measured: true },
  { id: 'bedroom-3', name: 'חדר שינה 3', label: [-338, 753], dimensions: '280 × 330', measured: true, polygon: rectangle(-478, 588, 280, 330) },
  { id: 'guest-bath', name: 'חדר רחצה', label: [-390.5, 485.5], dimensions: '175 × 185', measured: true, polygon: rectangle(-478, 393, 175, 185), wet: true },
  { id: 'bedroom-2', name: 'חדר שינה 2', label: [379.5, 775], dimensions: '275 × 340', measured: true, polygon: rectangle(242, 578, 275, 340) },
  { id: 'primary', name: 'חדר שינה הורים', label: [809.5, 1040], dimensions: '325 / 445 × 360', measured: true,
    polygon: [[527, 773], [622, 773], [622, 868], [972, 868], [972, 1228], [647, 1228], [647, 1015], [462, 1015], [462, 928], [527, 928]] },
  { id: 'ensuite', name: 'רחצת הורים', label: [549.5, 1126.5], dimensions: '175 × 203', measured: true, polygon: rectangle(462, 1025, 175, 203), wet: true },
  { id: 'bedroom-1', name: 'חדר שינה 1', label: [802, 723], dimensions: '340 × 270', measured: true, polygon: rectangle(632, 588, 340, 270) },
  { id: 'safe-room', name: 'ממ״ד', label: [803, 415.5], dimensions: '306 × 295', measured: true, polygon: rectangle(650, 268, 306, 295) },
  { id: 'bathroom', name: 'חדר אמבטיה', label: [507.5, 360.5], dimensions: '235 × 185', measured: true, polygon: rectangle(390, 268, 235, 185), wet: true },
  { id: 'service', name: 'אזור שירות', label: [507.5, 210.5], dimensions: '235 × ≈95', measured: false, polygon: rectangle(390, 163, 235, 95), wet: true },
  { id: 'utility', name: 'מסתור כביסה', label: [533.5, 70], dimensions: '225 × 140', measured: true, polygon: apartment.utility, outdoor: true },
  { id: 'balcony', name: 'מרפסת · ללא ריהוט', label: [-143, 1090], dimensions: '670 × 280', measured: true, polygon: apartment.balcony, outdoor: true },
  { id: 'hall', name: 'מעבר', label: [574.5, 690], dimensions: '95', measured: true },
];

export const livingRoom = {
  width: 420,
  depth: 585,
  wallWestX: -188,
  wallEastX: 232,
  wallNorthZ: 918,
  zStart: 588,
  zEnd: 918,
  center: [22, 750],
  tv55: { diagonalInches: 55, width: 123, height: 71, depth: 4.5, centerY: 122 },
  console: { width: 200, depth: 42, height: 36, bottomY: 22 },
  sofa3Seater: { width: 226, depth: 94, height: 82, seatHeight: 43 },
  armchair: { width: 84, depth: 82, height: 78 },
  rug: { width: 240, depth: 290 },
  coffeeTable: { mainDiameter: 84, sideDiameter: 54, height: 40 },
  diningTable: { x: 270, z: 375, diameter: 115, height: 75, chairs: 4 },
  surroundPoints: [
    { id: 'surround-nw', x: -180, z: 895, y: 245, label: 'נקודת רמקול צפון־מערב' },
    { id: 'surround-sw', x: -180, z: 608, y: 245, label: 'נקודת רמקול דרום־מערב' },
    { id: 'surround-ne', x: 224, z: 895, y: 245, label: 'נקודת רמקול צפון־מזרח' },
    { id: 'surround-se', x: 224, z: 608, y: 245, label: 'נקודת רמקול דרום־מזרח' },
  ],
  presets: {
    'east-sofa': {
      name: 'ספה בצפון · טלוויזיה בדרום',
      sofa: { x: -135, z: 710, rotY: Math.PI / 2 },
      tvWall: { x: 225, z: 745, rotY: -Math.PI / 2 },
      armchair: { x: -15, y: 35, z: 850, rotY: 2.2619467105846507 },
      coffeeTable: { x: 52, z: 750, rotY: 0 },
      rug: { x: -14, z: 750, rotY: Math.PI },
      lamp: { x: 198, z: 886, rotY: -Math.PI * 0.75 },
      plant: { x: -158, z: 888, rotY: 0 },
    },
    'west-sofa': {
      name: 'ספה בדרום · טלוויזיה בצפון',
      sofa: { x: -135, z: 710, rotY: Math.PI / 2 },
      tvWall: { x: 225, z: 745, rotY: -Math.PI / 2 },
      armchair: { x: -15, y: 35, z: 850, rotY: Math.PI * 0.72 },
      coffeeTable: { x: -8, z: 750, rotY: Math.PI },
      rug: { x: -14, z: 750, rotY: Math.PI },
      lamp: { x: -154, z: 886, rotY: Math.PI * 0.75 },
      plant: { x: 202, z: 888, rotY: 0 },
    },
  },
};

const door = (id, at, width, height = 210, measured = true) => ({ id, type: 'door', at, width, height, sill: 0, measured });
const window = (id, at, width, height, sill, measured = true) => ({ id, type: 'window', at, width, height, sill, measured });
const wall = (id, a, b, thickness, openings = [], height = apartment.height) =>
  ({ id, a, b, thickness, openings, height });

// Wall endpoints are centerlines. Openings are offsets from a toward b.
// Coordinates are reconciled from room dimensions; they are not survey points.
export const walls = [
  wall('kitchen-back', [-25, -12.5], [390, -12.5], 25),
  wall('kitchen-left', [-12.5, 0], [-12.5, 333], 25),
  wall('entrance', [-200, 320.5], [0, 320.5], 25, [door('entry-door', 32, 100)]),
  wall('entry-return', [-189, 333], [-189, 460], 22),
  wall('guest-exterior-bottom', [-490, 380.5], [-200, 380.5], 25),
  wall('west-exterior', [-484, 393], [-484, 950], 12),
  wall('guest-east', [-298, 393], [-298, 578], 10, [door('guest-door', 110, 75)]),
  wall('bedroom-3-bottom', [-478, 583], [-198, 583], 10, [door('bedroom-3-door', 190, 85)]),
  wall('bedroom-3-east', [-193, 588], [-193, 918], 10),
  wall('living-balcony', [-490, 934], [242, 934], 32, [
    window('bedroom-3-window', 85, 125, 150, 100),
    door('balcony-slider', 330, 300, 255),
  ]),
  wall('bedroom-2-north', [242, 934], [462, 934], 32, [window('bedroom-2-window', 45, 125, 150, 100)]),
  wall('bedroom-2-north-return', [462, 923], [527, 923], 10),
  wall('bedroom-2-west', [237, 578], [237, 918], 10),
  wall('bedroom-2-south', [232, 570.5], [527, 570.5], 15),
  wall('bedroom-2-east', [522, 578], [522, 918], 10, [door('bedroom-2-door', 70, 85)]),
  wall('primary-entry', [527, 768], [622, 768], 10, [door('primary-door', 5, 85, 210, false)]),
  wall('bedroom-1-west', [627, 588], [627, 868], 10, [door('bedroom-1-door', 5, 85)]),
  wall('bedroom-1-north', [622, 863], [996, 863], 10),
  wall('east-exterior', [984, 563], [984, 1252], 24, [
    window('bedroom-1-window', 145, 125, 150, 100),
    window('primary-east-window', 454, 125, 150, 100),
  ]),
  wall('primary-north', [375, 1240], [996, 1240], 24, [
    window('ensuite-window', 187, 60, 115, 105),
    window('primary-north-window', 337, 200, 230, 20),
  ]),
  wall('primary-west', [446, 950], [446, 1228], 32),
  wall('primary-structural-return', [402.5, 1158], [402.5, 1252], 55),
  wall('ensuite-east', [642, 1015], [642, 1228], 10),
  wall('ensuite-south', [462, 1020], [647, 1020], 10, [door('ensuite-door', 100, 75)]),
  wall('safe-north', [625, 575.5], [996, 575.5], 25),
  wall('safe-east', [976, 268], [976, 563], 40, [window('safe-window', 80, 125, 150, 100)]),
  wall('safe-south', [625, 254.5], [996, 254.5], 27),
  wall('safe-west', [637.5, 268], [637.5, 563], 25, [door('safe-door', 215, 70, 200)]),
  wall('bathroom-north', [380, 458], [625, 458], 10, [door('bathroom-door', 75, 85)]),
  wall('kitchen-service', [385, 140], [385, 463], 10),
  wall('bathroom-service', [390, 263], [625, 263], 10, [door('service-passage', 70, 95)]),
  wall('service-east', [637, 140], [637, 268], 24),
  wall('service-utility', [390, 151.5], [625, 151.5], 23, [window('service-window', 45, 140, 100, 110, false)]),
  wall('kitchen-window-wall', [400.5, 0], [400.5, 140], 41, [
    window('kitchen-window', layout.window.z, layout.window.width, layout.window.height, layout.window.sill),
  ]),
  wall('utility-east', [656, 0], [656, 140], 20),
  wall('utility-bottom', [390, -6], [666, -6], 12),
  wall('balcony-west', [-484, 950], [-484, 1230], 12, [], 110),
  wall('balcony-north', [-490, 1240], [212, 1240], 20, [], 110),
  wall('balcony-east', [202, 950], [202, 1230], 20, [], 110),
];

export function wallLength(w) {
  return Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
}

export function wallPieces(w) {
  const pieces = [];
  let cursor = 0;
  const add = (from, to, bottom, top) => {
    if (to > from && top > bottom) pieces.push({ from, to, bottom, top });
  };
  for (const opening of [...w.openings].sort((a, b) => a.at - b.at)) {
    add(cursor, opening.at, 0, w.height);
    add(opening.at, opening.at + opening.width, 0, opening.sill);
    add(opening.at, opening.at + opening.width, opening.sill + opening.height, w.height);
    cursor = opening.at + opening.width;
  }
  add(cursor, wallLength(w), 0, w.height);
  return pieces;
}

export function pointOnWall(w, distance) {
  const length = wallLength(w);
  return [w.a[0] + (w.b[0] - w.a[0]) * distance / length,
    w.a[1] + (w.b[1] - w.a[1]) * distance / length];
}

export function apartmentPlanSvg({
  dimensions = true,
  palette = 'sand',
  furnished = true,
  livingFurnished = false,
  diningFurnished = false,
  livingLayout = 'east-sofa',
  speakers = 'stereo',
  customPositions = null,
  placedItems = [],
  hiddenLivingItems = [],
  diningDiameter = 115,
  diningChairs = 4,
  diningColor = null,
} = {}) {
  const points = polygon => polygon.map(([x, z]) => `${x},${-z}`).join(' ');
  const strokes = walls.map(w => {
    const segments = wallPieces(w).filter(p => p.bottom === 0 && p.top >= 130);
    const solids = segments.map(p => {
      const a = pointOnWall(w, p.from), b = pointOnWall(w, p.to);
      return `<line x1="${a[0]}" y1="${-a[1]}" x2="${b[0]}" y2="${-b[1]}" stroke-width="${w.thickness}"/>`;
    }).join('');
    const openings = w.openings.map(o => {
      const a = pointOnWall(w, o.at), b = pointOnWall(w, o.at + o.width);
      const isWindow = o.type === 'window' || o.id === 'balcony-slider';
      if (isWindow) return `<line data-opening="${o.id}" x1="${a[0]}" y1="${-a[1]}" x2="${b[0]}" y2="${-b[1]}" stroke="#6faaa9" stroke-width="6"/>`;
      const dx = (b[0] - a[0]), dz = (b[1] - a[1]);
      return `<g data-opening="${o.id}" stroke="#a8a394" stroke-width="1.5" fill="none">
        <path d="M${a[0]},${-a[1]} l${-dz},${-dx}"/>
        <path d="M${b[0]},${-b[1]} A${o.width},${o.width} 0 0 0 ${a[0] - dz},${-a[1] - dx}" stroke-dasharray="4 3"/></g>`;
    }).join('');
    const railing = w.height < 130 ? `<line x1="${w.a[0]}" y1="${-w.a[1]}" x2="${w.b[0]}" y2="${-w.b[1]}" stroke-width="${w.thickness}" stroke="#828b7b"/>` : '';
    return `<g stroke="#515c53">${solids}${openings}${railing}</g>`;
  }).join('');
  const labels = dimensions ? rooms.map(r => {
    const name = r.id === 'dining' && diningFurnished ? 'פינת אוכל עגולה' : r.name;
    const dimText = r.id === 'dining' && diningFurnished ? `Ø ${diningDiameter || 115} ס״מ` : r.dimensions;
    return `<g data-room="${r.id}" transform="translate(${r.label[0]},${-r.label[1]})" text-anchor="middle">
    <text font-size="${r.id === 'hall' ? 15 : 19}">${name}</text>
    <text class="room-dimension" y="27" font-size="16" fill="#73826e" direction="${/[\u0590-\u05ff]/.test(dimText) ? 'rtl' : 'ltr'}">${dimText}</text>
    </g>`;
  }).join('') : '';
  const frontColor = { sand: '#e3ded3', light: '#f0eee5', dark: '#4c594a', colorful: '#d87a56' }[palette] ?? '#e3ded3';
  const sofaColor = { sand: '#4a7c74', light: '#5c8d89', dark: '#3d635b', colorful: '#2e6f68' }[palette] ?? '#4a7c74';
  const chairColor = { sand: '#d1684e', light: '#dc7a61', dark: '#c45b42', colorful: '#d95f43' }[palette] ?? '#d1684e';
  const cabinets = furnished ? `<g data-furniture="kitchen" stroke="#8f8b7b" stroke-width="1.2">
    <rect x="0" y="-60" width="380" height="60" fill="${frontColor}"/>
    <rect x="0" y="-315" width="65" height="250" fill="${frontColor}"/>
    <rect data-appliance="fridge" x="1" y="-285" width="70" height="100" rx="2" fill="#6e7573"/>
    <rect x="320" y="-265" width="60" height="205" fill="${frontColor}"/>
    <rect data-appliance="induction" x="${layout.hob.x - 40}" y="${-layout.hob.z - 26}" width="80" height="52" fill="#26352f"/>
    <rect x="328.5" y="-197.5" width="43" height="65" rx="5" fill="#acb7b0"/>
    </g>` : '';

  const preset = livingRoom.presets[livingLayout] ?? livingRoom.presets['east-sofa'];
  const pos = (key, fallback) => customPositions?.[key] ?? fallback;
  const sofaP = pos('sofa', preset.sofa);
  const tvP = pos('tvWall', preset.tvWall);
  const chairP = pos('armchair', preset.armchair);
  const tableP = pos('coffeeTable', preset.coffeeTable);
  const rugP = pos('rug', preset.rug);
  const diningP = pos('dining', livingRoom.diningTable);
  const deg = rad => (-rad * 180 / Math.PI).toFixed(1);

  const speakersSvg = !livingFurnished || speakers === 'none' ? '' : (() => {
    if (speakers === 'surround') {
      return `<g data-speakers="surround" stroke="#36594a" stroke-width="1.2">
        ${livingRoom.surroundPoints.map(sp => `
          <circle cx="${sp.x}" cy="${-sp.z}" r="9" fill="#e07a5f" stroke="#26352f" stroke-width="1.5"/>
          <line x1="${sp.x}" y1="${-sp.z}" x2="${sofaP.x}" y2="${-sofaP.z}" stroke="#e07a5f" stroke-dasharray="5 5" stroke-width="1.1" opacity="0.65"/>
        `).join('')}
        <rect x="-8" y="-15" width="16" height="30" rx="3" transform="translate(${tvP.x},${-tvP.z}) rotate(${deg(tvP.rotY)})" fill="#2b3330"/>
      </g>`;
    }
    if (speakers === 'soundbar') {
      return `<g data-speakers="soundbar" transform="translate(${tvP.x},${-tvP.z}) rotate(${deg(tvP.rotY)})">
        <rect x="-48" y="-8" width="96" height="10" rx="3" fill="#26302d" stroke="#89958c"/>
        <rect x="112" y="-15" width="30" height="30" rx="4" fill="#323d39" stroke="#89958c"/>
      </g>`;
    }
    return `<g data-speakers="stereo" transform="translate(${tvP.x},${-tvP.z}) rotate(${deg(tvP.rotY)})">
      <rect x="-88" y="-11" width="18" height="22" rx="3" fill="#33413d" stroke="#d99b38" stroke-width="1.5"/>
      <rect x="70" y="-11" width="18" height="22" rx="3" fill="#33413d" stroke="#d99b38" stroke-width="1.5"/>
      <rect x="112" y="-15" width="30" height="30" rx="4" fill="#2b3532" stroke="#7d8a82"/>
    </g>`;
  })();

  const isHidden = id => hiddenLivingItems.includes(id);

  const livingSvg = livingFurnished ? `<g data-furniture="living" data-layout="${livingLayout}">
    ${isHidden('rug') ? '' : `<g transform="translate(${rugP.x},${-rugP.z}) rotate(${deg(rugP.rotY)})">
      <rect x="-120" y="-145" width="240" height="290" rx="8" fill="#efe6d5" stroke="#c8b89e" stroke-width="1.5"/>
      <rect x="-102" y="-125" width="95" height="115" rx="4" fill="#e09f67" opacity="0.35"/>
      <rect x="5" y="-15" width="98" height="125" rx="4" fill="#6b9e94" opacity="0.32"/>
      <circle cx="-25" cy="55" r="48" fill="#d96b52" opacity="0.28"/>
    </g>`}
    ${isHidden('sofa') ? '' : `<g data-item="sofa" transform="translate(${sofaP.x},${-sofaP.z}) rotate(${deg(sofaP.rotY)})" stroke="#2d4742" stroke-width="1.4">
      <rect x="-113" y="-47" width="226" height="94" rx="12" fill="${sofaColor}"/>
      <rect x="-113" y="-47" width="226" height="24" rx="8" fill="#39635c"/>
      <rect x="-113" y="-47" width="22" height="94" rx="8" fill="#39635c"/>
      <rect x="91" y="-47" width="22" height="94" rx="8" fill="#39635c"/>
      <rect x="-86" y="-18" width="26" height="26" rx="6" fill="#d96b52" transform="rotate(-12 -73 -5)"/>
      <rect x="58" y="-18" width="26" height="26" rx="6" fill="#e2af48" transform="rotate(14 71 -5)"/>
    </g>`}
    ${isHidden('armchair') ? '' : `<g data-item="armchair" transform="translate(${chairP.x},${-chairP.z}) rotate(${deg(chairP.rotY)})" stroke="#7d3b2a" stroke-width="1.3">
      <rect x="-42" y="-41" width="84" height="82" rx="16" fill="${chairColor}"/>
      <rect x="-42" y="-41" width="84" height="20" rx="9" fill="#b34e37"/>
      <rect x="-16" y="-14" width="32" height="22" rx="6" fill="#f2dec1"/>
    </g>`}
    ${isHidden('coffeeTable') ? '' : `<g data-item="coffee-table" transform="translate(${tableP.x},${-tableP.z}) rotate(${deg(tableP.rotY)})" stroke="#6d563c" stroke-width="1.2">
      <circle cx="-10" cy="-12" r="42" fill="#c79d6d"/>
      <circle cx="24" cy="24" r="27" fill="#d97b5e"/>
    </g>`}
    ${isHidden('tvWall') ? '' : `<g data-item="tv-wall" transform="translate(${tvP.x},${-tvP.z}) rotate(${deg(tvP.rotY)})" stroke="#5c4938" stroke-width="1.2">
      <rect x="-100" y="-21" width="200" height="42" rx="5" fill="#b98b5e"/>
      <rect x="-61.5" y="-18" width="123" height="6" rx="2" fill="#1e2624" data-appliance="tv-55"/>
    </g>`}
    ${speakersSvg}
  </g>` : '';

  const diningDiam = Number(diningDiameter) || 115;
  const numChairs = Number(diningChairs) || 4;
  const dRadius = diningDiam / 2;
  const chairRadius = dRadius + 8;
  const dRotDeg = deg(diningP.rotY || 0);
  const chairColor1 = diningColor || '#d1684e';
  const chairColor2 = diningColor ? '#4a7c74' : '#4a7c74';

  const diningSvg = diningFurnished && !isHidden('dining') ? `<g data-furniture="dining" transform="translate(${diningP.x},${-diningP.z}) rotate(${dRotDeg})" stroke="#5e4b36" stroke-width="1.3">
    ${Array.from({ length: numChairs }, (_, idx) => {
      const angle = (idx * 360 / numChairs) + (180 / numChairs);
      const rad = angle * Math.PI / 180;
      const cx = Math.cos(rad) * chairRadius, cy = Math.sin(rad) * chairRadius;
      const fill = idx % 2 === 0 ? chairColor1 : chairColor2;
      return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="22" fill="${fill}"/>`;
    }).join('')}
    <circle cx="0" cy="0" r="${dRadius.toFixed(1)}" fill="#c89d6c"/>
    <circle cx="0" cy="0" r="14" fill="#e2af48"/>
  </g>` : '';

  const windowBadgesSvg = dimensions ? walls.flatMap(w => w.openings.filter(o => o.type === 'window' || o.id === 'balcony-slider').map(o => {
    const center = pointOnWall(w, o.at + o.width / 2);
    let title = 'חלון';
    if (o.id === 'balcony-slider') title = 'ויטרינה';
    else if (o.id === 'kitchen-window') title = 'חלון מטבח';
    else if (o.id === 'primary-north-window') title = 'חלון הורים';
    else if (o.id === 'safe-window') title = 'חלון ממ״ד';
    const text = `${title} ${o.width} × ${o.height}`;
    const isHoriz = Math.abs(w.b[1] - w.a[1]) < 0.01;
    let offsetX = 0, offsetY = 0;
    if (isHoriz) {
      offsetY = center[1] > 600 ? -28 : 28;
    } else {
      offsetX = center[0] > 500 ? 48 : -48;
    }
    const svgX = center[0] + offsetX;
    const svgY = -center[1] + offsetY;
    const pillWidth = Math.max(76, text.length * 8.2 + 14);
    return `<g class="window-badge" data-window-id="${o.id}" transform="translate(${svgX.toFixed(1)}, ${svgY.toFixed(1)})" text-anchor="middle">
      <rect x="${(-pillWidth / 2).toFixed(1)}" y="-11" width="${pillWidth.toFixed(1)}" height="22" rx="5" fill="#18362d" stroke="#5ee0b4" stroke-width="1.3"/>
      <text y="4.5" font-size="11.5" font-weight="bold" fill="#ffffff">${text}</text>
    </g>`;
  })).join('') : '';

  const wallDimsSvg = dimensions ? walls.flatMap(w => {
    const horiz = Math.abs(w.b[1] - w.a[1]) < 0.01;
    return wallPieces(w)
      .filter(piece => piece.bottom === 0 && piece.top >= 130 && piece.to - piece.from >= 45)
      .map(piece => {
        const mid = pointOnWall(w, (piece.from + piece.to) / 2);
        const len = Math.round(piece.to - piece.from);
        const rot = horiz ? 0 : -90;
        return `<text class="wall-dimension" data-wall="${w.id}" x="${mid[0].toFixed(1)}" y="${(-mid[1]).toFixed(1)}" transform="rotate(${rot} ${mid[0].toFixed(1)} ${(-mid[1]).toFixed(1)})" text-anchor="middle" dominant-baseline="middle" font-size="13" font-weight="bold" fill="#18362d" stroke="#faf8f3" stroke-width="4" paint-order="stroke">${len}</text>`;
      });
  }).join('') : '';

  const placedSvg = (placedItems || []).map(item => {
    const w = Number(item.w) || 60;
    const d = Number(item.d) || 60;
    const x = Number(item.x) || 0;
    const z = Number(item.z) || 0;
    const rotDeg = deg(Number(item.rotY) || 0);
    const fill = item.color || '#6a8e7f';
    const label = item.name || item.type || '';
    return `<g class="placed-furniture-svg" data-placed-id="${item.uid || ''}" data-placed-type="${item.type || ''}" transform="translate(${x.toFixed(1)},${(-z).toFixed(1)}) rotate(${rotDeg})">
      <rect x="${(-w / 2).toFixed(1)}" y="${(-d / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${d.toFixed(1)}" rx="5" fill="${fill}" fill-opacity="0.82" stroke="#1f332b" stroke-width="1.5"/>
      <line x1="${(-w * 0.3).toFixed(1)}" y1="${(d / 2 - 3).toFixed(1)}" x2="${(w * 0.3).toFixed(1)}" y2="${(d / 2 - 3).toFixed(1)}" stroke="#ffffff" stroke-width="2" opacity="0.75"/>
      ${dimensions ? `<text y="4" font-size="10.5" font-weight="bold" fill="#ffffff" stroke="#1a2822" stroke-width="0.3" text-anchor="middle">${label}</text>` : ''}
    </g>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-575 -1340 1660 1480" role="img"
    aria-label="תוכנית הדירה והמרפסת באותו כיוון כמו השרטוט" font-family="Arial, sans-serif">
    <rect x="-575" y="-1340" width="1660" height="1480" fill="#faf8f3"/>
    <polygon points="${points(apartment.outline)}" fill="#ece8df"/>
    ${rooms.filter(r => r.polygon).map(r => `<polygon points="${points(r.polygon)}" fill="${r.outdoor ? '#e1e6d6' : r.wet ? '#dde5e1' : '#f2efe8'}"/>`).join('')}
    ${cabinets}${diningSvg}${livingSvg}${placedSvg}${strokes}${wallDimsSvg}<g fill="#354739">${labels}</g>${windowBadgesSvg}
    <text x="190" y="-1310" text-anchor="middle" font-size="19" fill="#6f7d67">למעלה בשרטוט · לא סימון צפון</text>
    <text x="250" y="78" text-anchor="middle" font-size="17" fill="#65705f">ס״מ · חדרים ומרפסת ללא ריהוט · ≈ מידה שהוערכה בקנה מידה</text>
    <text x="250" y="110" text-anchor="middle" font-size="16" fill="#8c917e">מידות ופרטי מעטפת טעונים אימות · מודל עבודה, לא תוכנית לביצוע</text>
    </svg>`;
}
