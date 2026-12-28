import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { layout as L, clearances, planSvg } from './layout.js?v=7';
import { apartment, rooms, walls, apartmentPlanSvg, planToWorld, livingRoom } from './apartment.js?v=8';
import { createApartment } from './apartment-3d.js?v=7';
import { createLivingRoom } from './living.js?v=7';
import { categories, catalog, itemById, buildItem } from './furniture-library.js?v=7';
import { kitchenLayouts, createKitchenLayout } from './kitchen-layouts.js';
import { snapToWalls, findOverlaps, encodeShareState, decodeShareState } from './editor-utils.js?v=7';

const $ = selector => document.querySelector(selector);
const host = $('#scene');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#eeece3');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
// Cap pixel ratio by viewport area: a 4K window at 1.5x is ~12M pixels/frame.
function idlePixelRatio() {
  const area = innerWidth * innerHeight;
  const cap = area > 3500000 ? 1.25 : 1.5;
  return Math.min(devicePixelRatio || 1, cap);
}
renderer.setPixelRatio(idlePixelRatio());
renderer.shadowMap.enabled = false;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.localClippingEnabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
host.append(renderer.domElement);
try {
  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  const perfLabel = document.querySelector('label[title*="ביצועים"]') || document.getElementById('perf-mode')?.closest('label');
  if (perfLabel) perfLabel.title = 'GPU: ' + gpu;
  window.__softwareGL = /swiftshader|software|llvmpipe/i.test(String(gpu));
  console.info('GPU:', gpu, 'DPR:', devicePixelRatio, 'viewport:', innerWidth + 'x' + innerHeight);
} catch {}
renderer.domElement.setAttribute('aria-label', 'מודל הדירה והמרפסת; ריהוט במטבח בלבד');

const perspectiveCamera = new THREE.PerspectiveCamera(38, 1, 1, 15000);
const topCamera = new THREE.OrthographicCamera(-900, 900, 900, -900, 1, 15000);
let camera = perspectiveCamera;
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.35;
controls.minDistance = 100;
controls.maxDistance = 10000;
controls.maxPolarAngle = Math.PI / 2 - 0.025;
controls.autoRotateSpeed = 0.65;

let needsRender = true;
let renderUntil = 0;
function requestRender(updateShadows = false, settleMs = 450) {
  if (updateShadows) renderer.shadowMap.needsUpdate = true;
  needsRender = true;
  renderUntil = Math.max(renderUntil, performance.now() + settleMs);
}
controls.addEventListener('change', () => requestRender(false, 450));

// Adaptive interaction quality: while orbiting/dragging, render at lower
// resolution without shadow-map refreshes or labels; restore full quality
// on release. Furniture stays visible (unlike hiding it), just cheaper.
let interacting = false;
let labelsWereVisible = true;
function setInteractionQuality(active) {
  if (active === interacting) return;
  interacting = active;
  const labels = typeof home !== 'undefined' ? home.root.getObjectByName('room-labels') : null;
  if (active) {
    renderer.setPixelRatio(Math.min(1, idlePixelRatio()));
    if (typeof sunlight !== 'undefined') sunlight.castShadow = false;
    if (labels) { labelsWereVisible = labels.visible; labels.visible = false; }
  } else {
    renderer.setPixelRatio(state.perfMode ? 0.75 : idlePixelRatio());
    if (typeof sunlight !== 'undefined') sunlight.castShadow = false;
    if (labels) labels.visible = labelsWereVisible && state.dimensions && !state.perfMode;
    requestRender(true, 250);
  }
  resize();
}
controls.addEventListener('start', () => setInteractionQuality(true));
controls.addEventListener('end', () => setInteractionQuality(false));
const palettes = {
  colorful: { front: '#2c5e55', wood: '#b88959', stone: '#f1ebdf', name: 'צבעוני וחם · טרקוטה, טורקיז וחרדל' },
  sand: { front: '#ddd4c5', wood: '#b58c63', stone: '#f1ebdf', name: 'חול ואלון' },
  light: { front: '#f0eee5', wood: '#ccaa7e', stone: '#f7f6ef', name: 'לבן ופשתן' },
  dark: { front: '#4c594a', wood: '#866042', stone: '#d7d0c1', name: 'זית ואגוז' },
};
const DEFAULT_FLOOR_COLOR = '#e5e6e4';
const DEFAULT_KITCHEN_LAYOUT = 'open-shelves';

let savedPrefs = {};
try {
  savedPrefs = JSON.parse(localStorage.getItem('apartment-prefs-v1') || '{}') || {};
} catch {}
const previousKitchenLayout = savedPrefs.kitchenLayout;
const needsKitchenLayoutMigration = ['sink-back', 'single-run', 'coffee-corner'].includes(previousKitchenLayout);

const state = {
  view: 'perspective',
  scope: 'apartment',
  palette: savedPrefs.palette || 'colorful',
  dimensions: savedPrefs.dimensions ?? true,
  cutaway: savedPrefs.cutaway ?? true,
  furnished: savedPrefs.furnished ?? true,
  livingFurnished: savedPrefs.livingFurnished ?? true,
  diningFurnished: savedPrefs.diningFurnished ?? true,
  kitchenLayout: needsKitchenLayoutMigration
    ? DEFAULT_KITCHEN_LAYOUT
    : savedPrefs.kitchenLayout || (localStorage.getItem('kitchen-units-v1') ? 'custom' : DEFAULT_KITCHEN_LAYOUT),
  livingLayout: savedPrefs.livingLayout || 'west-sofa',
  speakers: savedPrefs.speakers || 'stereo',
  dragMode: false,
  transformMode: 'translate',
  bgColor: savedPrefs.bgColor || localStorage.getItem('viewer-bg') || '#1c211e',
  cutawayHeight: savedPrefs.cutawayHeight ?? 115,
  wallColor: savedPrefs.wallColor || '#deded2',
  floorColor: savedPrefs.floorColor || DEFAULT_FLOOR_COLOR,
  tvSize: savedPrefs.tvSize || 55,
  diningDiameter: savedPrefs.diningDiameter || 115,
  diningChairs: savedPrefs.diningChairs || 4,
  diningColor: savedPrefs.diningColor || null,
  diningHeight: savedPrefs.diningHeight || 75,
  interiorWarmth: savedPrefs.interiorWarmth ?? 100,
  sunlightIntensity: savedPrefs.sunlightIntensity ?? 2.3,
  hiddenLivingItems: savedPrefs.hiddenLivingItems || [],
  autoSnap: savedPrefs.autoSnap ?? false,
  perfMode: savedPrefs.perfMode ?? false,
};
const customFurniturePositions = {};
try {
  const savedLivingPos = JSON.parse(localStorage.getItem('living-positions-v1') || '{}');
  if (savedLivingPos && typeof savedLivingPos === 'object') {
    Object.assign(customFurniturePositions, savedLivingPos);
  }
} catch {}

let flashStatusTimer = null;
function markAutosaved(customMsg, flash = false) {
  const el = document.querySelector('#autosave-status');
  if (!el) return;
  const now = new Date();
  const timeStr = now.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  el.textContent = customMsg || `נשמר אוטומטית בדפדפן ✓ (${timeStr})`;
  if (flash || customMsg) {
    el.classList.add('flash-ok');
    if (flashStatusTimer) clearTimeout(flashStatusTimer);
    flashStatusTimer = setTimeout(() => el.classList.remove('flash-ok'), 2200);
  }
}

function savePreferences() {
  try {
    localStorage.setItem('apartment-prefs-v1', JSON.stringify({
      palette: state.palette,
      dimensions: state.dimensions,
      cutaway: state.cutaway,
      furnished: state.furnished,
      livingFurnished: state.livingFurnished,
      diningFurnished: state.diningFurnished,
      kitchenLayout: state.kitchenLayout,
      livingLayout: state.livingLayout,
      speakers: state.speakers,
      bgColor: state.bgColor,
      cutawayHeight: state.cutawayHeight,
      wallColor: state.wallColor,
      floorColor: state.floorColor,
      tvSize: state.tvSize,
      diningDiameter: state.diningDiameter,
      diningChairs: state.diningChairs,
      diningColor: state.diningColor,
      diningHeight: state.diningHeight,
      interiorWarmth: state.interiorWarmth,
      sunlightIntensity: state.sunlightIntensity,
      hiddenLivingItems: state.hiddenLivingItems,
      autoSnap: state.autoSnap,
      perfMode: state.perfMode,
    }));
  } catch {}
  markAutosaved();
}

function saveLivingPositions() {
  try {
    localStorage.setItem('living-positions-v1', JSON.stringify(customFurniturePositions));
  } catch {}
  markAutosaved();
}

let fitScale = 1;
const kitchen = new THREE.Group();
kitchen.scale.z = -1;
scene.add(kitchen);
const kitchenShell = new THREE.Group();
const kitchenFurniture = new THREE.Group();
kitchenFurniture.name = 'kitchen-furniture';
kitchen.add(kitchenShell, kitchenFurniture);
const home = createApartment({
  cutawayHeight: state.cutawayHeight,
  wallColor: state.wallColor,
  floorColor: state.floorColor,
});
scene.add(home.root);

let living = createLivingRoom({
  palette: state.palette,
  tvSize: state.tvSize,
  diningDiameter: state.diningDiameter,
  diningChairs: state.diningChairs,
  diningColor: state.diningColor,
  diningHeight: state.diningHeight,
  interiorWarmth: state.interiorWarmth / 100,
  hiddenItems: state.hiddenLivingItems,
});
scene.add(living.root);
living.applyPreset(state.livingLayout, customFurniturePositions);
living.setSpeakers(state.speakers);
living.setDiningVisible(state.diningFurnished);

const placedRoot = new THREE.Group();
placedRoot.name = 'placed-furniture-root';
placedRoot.scale.z = -1;
scene.add(placedRoot);

let placedItems = [];
try {
  const saved = JSON.parse(localStorage.getItem('placed-furniture-v1') || '[]');
  if (Array.isArray(saved)) placedItems = saved;
} catch {}
const placedMeshes = new Map();

function savePlacedItems() {
  try {
    localStorage.setItem('placed-furniture-v1', JSON.stringify(placedItems));
  } catch {}
  updatePlacedCounter();
  markAutosaved();
  updateOverlapWarning();
}

function updatePlacedCounter() {
  const countEl = document.querySelector('#placed-count-label');
  const clearBtn = document.querySelector('#clear-added-btn');
  if (countEl) countEl.textContent = `${placedItems.length} פריטים נוספו מהספרייה`;
  if (clearBtn) clearBtn.hidden = placedItems.length === 0;
}

const kitchenMeshes = new Map();
let kitchenUnits = [];

function saveKitchenUnits() {
  try {
    localStorage.setItem('kitchen-units-v1', JSON.stringify(kitchenUnits));
  } catch {}
  markAutosaved();
}

// --- Undo/redo history for furniture state ---
const historyStack = [];
const redoStack = [];
let applyingHistory = false;
function furnitureState() {
  return JSON.parse(JSON.stringify({
    placedItems,
    kitchenUnits,
    livingPositions: customFurniturePositions,
  }));
}
function pushHistory() {
  if (applyingHistory) return;
  historyStack.push(furnitureState());
  if (historyStack.length > 50) historyStack.shift();
  redoStack.length = 0;
  syncHistoryButtons();
}
function syncHistoryButtons() {
  const undoBtn = document.querySelector('#undo-btn');
  const redoBtn = document.querySelector('#redo-btn');
  if (undoBtn) undoBtn.disabled = historyStack.length === 0;
  if (redoBtn) redoBtn.disabled = redoStack.length === 0;
}
function applyFurnitureState(snap) {
  applyingHistory = true;
  try {
    selectFurnitureObject(null);
    for (const mesh of placedMeshes.values()) placedRoot.remove(mesh);
    placedMeshes.clear();
    placedItems = (snap.placedItems || []).map(i => ({ ...i }));
    for (const rec of placedItems) spawnPlacedMesh(rec);
    savePlacedItems();
    for (const mesh of kitchenMeshes.values()) kitchenFurniture.remove(mesh);
    kitchenMeshes.clear();
    kitchenUnits = (snap.kitchenUnits || []).map(u => ({ ...u }));
    for (const rec of kitchenUnits) spawnKitchenUnitMesh(rec);
    saveKitchenUnits();
    for (const k in customFurniturePositions) delete customFurniturePositions[k];
    Object.assign(customFurniturePositions, snap.livingPositions || {});
    saveLivingPositions();
    rebuildLiving();
    refreshPlan();
    updateOverlapWarning();
  } finally {
    applyingHistory = false;
  }
}
function undoFurniture() {
  if (!historyStack.length) return;
  redoStack.push(furnitureState());
  applyFurnitureState(historyStack.pop());
  syncHistoryButtons();
  markAutosaved('בוטלה פעולת הריהוט האחרונה ↩');
}
function redoFurniture() {
  if (!redoStack.length) return;
  historyStack.push(furnitureState());
  applyFurnitureState(redoStack.pop());
  syncHistoryButtons();
  markAutosaved('הפעולה שוחזרה ↪');
}

function updateOverlapWarning() {
  const el = document.querySelector('#overlap-warning');
  if (!el) return;
  const pairs = findOverlaps([...placedItems, ...kitchenUnits]);
  if (!pairs.length) {
    el.hidden = true;
    el.textContent = '';
    return;
  }
  const names = pairs.slice(0, 3).map(([a, b]) => `${a.name || 'פריט'} ↔ ${b.name || 'פריט'}`);
  el.textContent = `⚠️ חפיפה בין פריטים: ${names.join(' · ')}${pairs.length > 3 ? ` ועוד ${pairs.length - 3}` : ''}`;
  el.hidden = false;
}

function syncKitchenLayoutButtons() {
  document.querySelectorAll('[data-kitchen-layout]').forEach(button => {
    const active = button.dataset.kitchenLayout === state.kitchenLayout;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function findEditableRecord(uid) {
  const placed = placedItems.find(it => it.uid === uid);
  if (placed) return { rec: placed, isKitchen: false };
  const kUnit = kitchenUnits.find(it => it.uid === uid);
  if (kUnit) return { rec: kUnit, isKitchen: true };
  return null;
}

function spawnPlacedMesh(rec) {
  const def = itemById(rec.type);
  if (!def) return null;
  const old = placedMeshes.get(rec.uid);
  if (old) placedRoot.remove(old);
  const group = buildItem(def, rec);
  group.rotation.order = 'YXZ';
  group.position.set(Number(rec.x) || 0, Number(rec.elev) || 0, Number(rec.z) || 0);
  group.rotation.y = Number(rec.rotY) || 0;
  group.userData = {
    isFurniture: true,
    isCustomItem: true,
    isKitchenUnit: false,
    uid: rec.uid,
    id: rec.uid,
    type: rec.type,
    name: rec.name || def.name,
  };
  placedRoot.add(group);
  placedMeshes.set(rec.uid, group);
  return group;
}

for (const rec of placedItems) {
  spawnPlacedMesh(rec);
}
updatePlacedCounter();

const transformControls = new TransformControls(camera, renderer.domElement);
transformControls.size = 0.85;
transformControls.setTranslationSnap(5);
transformControls.setRotationSnap(THREE.MathUtils.degToRad(15));
transformControls.showX = true;
transformControls.showY = true;
transformControls.showZ = true;
const transformHelper = typeof transformControls.getHelper === 'function' ? transformControls.getHelper() : transformControls;
scene.add(transformHelper);
transformHelper.visible = false;

function syncPositionInputs(rec) {
  const xEl = document.querySelector('#item-x');
  const zEl = document.querySelector('#item-z');
  const rotEl = document.querySelector('#item-rot');
  if (xEl && document.activeElement !== xEl) xEl.value = String(Math.round(rec.x));
  if (zEl && document.activeElement !== zEl) zEl.value = String(Math.round(rec.z));
  if (rotEl && document.activeElement !== rotEl) {
    rotEl.value = String(Math.round(THREE.MathUtils.radToDeg(rec.rotY || 0)));
  }
}

function snapSelectedToWall() {
  const obj = transformControls.object;
  if (!obj?.userData?.isCustomItem) return false;
  const found = findEditableRecord(obj.userData.uid);
  if (!found) return false;
  const { rec, isKitchen } = found;
  const result = snapToWalls(rec, walls);
  if (!result.snapped) return false;
  rec.x = result.x;
  rec.z = result.z;
  obj.position.x = rec.x;
  obj.position.z = rec.z;
  if (isKitchen) saveKitchenUnits(); else savePlacedItems();
  syncPositionInputs(rec);
  refreshPlan();
  return true;
}

function syncInspectorForTarget(target) {
  const inspector = document.querySelector('#item-inspector');
  if (!inspector) return;
  if (!target) {
    inspector.hidden = true;
    return;
  }
  const isCustom = Boolean(target.userData?.isCustomItem);
  const isDining = target.userData?.id === 'dining';
  const found = isCustom ? findEditableRecord(target.userData.uid) : null;
  const rec = found ? found.rec : null;

  inspector.hidden = false;
  const titleEl = document.querySelector('#inspector-title');
  const dupBtn = document.querySelector('#duplicate-item-btn');
  const dimGrid = document.querySelector('.dim-grid');
  const colorRow = document.querySelector('.inspector-color-row');
  const chairsRow = document.querySelector('#inspector-chairs-row');
  const chairsSelect = document.querySelector('#item-chairs-select');
  const wEl = document.querySelector('#item-w');
  const dEl = document.querySelector('#item-d');
  const hEl = document.querySelector('#item-h');
  const elevEl = document.querySelector('#item-elev');
  const colorEl = document.querySelector('#item-color');
  const posGrid = document.querySelector('.pos-grid');
  const autoSnapRow = document.querySelector('.auto-snap-row');
  const wLabel = wEl?.parentElement?.querySelector('span');
  const dLabel = dEl?.parentElement?.querySelector('span');

  if (isDining) {
    if (titleEl) titleEl.textContent = 'עריכת פינת אוכל עגולה';
    if (dupBtn) dupBtn.hidden = false;
    if (posGrid) posGrid.style.display = 'none';
    if (autoSnapRow) autoSnapRow.style.display = 'none';
    if (dimGrid) dimGrid.style.display = 'grid';
    if (colorRow) colorRow.style.display = 'flex';
    if (chairsRow) chairsRow.hidden = false;
    if (chairsSelect) chairsSelect.value = String(state.diningChairs || 4);
    if (wLabel) wLabel.textContent = 'קוטר שולחן (ס״מ)';
    if (dLabel) dLabel.textContent = 'קוטר שולחן (ס״מ)';
    if (wEl) wEl.value = String(state.diningDiameter || 115);
    if (dEl) {
      dEl.value = String(state.diningDiameter || 115);
      dEl.disabled = true;
    }
    if (hEl) hEl.value = String(state.diningHeight || 75);
    if (elevEl) elevEl.value = String(customFurniturePositions.dining?.y || 0);
    if (colorEl) {
      try { colorEl.value = '#' + new THREE.Color(state.diningColor || palettes[state.palette]?.front || '#2c5e55').getHexString(); } catch {}
    }
    return;
  }

  // Restore regular labels and states
  if (wLabel) wLabel.textContent = 'רוחב (ס״מ)';
  if (dLabel) dLabel.textContent = 'אורך/עומק (ס״מ)';
  if (dEl) dEl.disabled = false;
  if (chairsRow) chairsRow.hidden = true;

  if (isCustom && rec) {
    if (titleEl) titleEl.textContent = `עריכת: ${rec.name}`;
    if (dupBtn) dupBtn.hidden = false;
    if (posGrid) posGrid.style.display = 'grid';
    if (autoSnapRow) autoSnapRow.style.display = 'flex';
    syncPositionInputs(rec);
    if (dimGrid) dimGrid.style.display = 'grid';
    if (colorRow) colorRow.style.display = 'flex';
    if (wEl) wEl.value = String(rec.w);
    if (dEl) dEl.value = String(rec.d);
    if (hEl) hEl.value = String(rec.h);
    if (elevEl) elevEl.value = String(rec.elev || 0);
    const fallbackColor = palettes[state.palette]?.front || '#dcd3c4';
    if (colorEl) {
      try { colorEl.value = '#' + new THREE.Color(rec.color || fallbackColor).getHexString(); } catch {}
    }
  } else {
    // Default living item
    const hebrewName = ({
      sofa: 'ספה ישרה (ברירת מחדל)',
      armchair: 'כורסה מעוצבת (ברירת מחדל)',
      coffeeTable: 'שולחנות קפה (ברירת מחדל)',
      tvWall: 'קיר טלוויזיה ומזנון (ברירת מחדל)',
      rug: 'שטיח סלון (ברירת מחדל)',
      lamp: 'מנורת רצפה (ברירת מחדל)',
      plant: 'עציץ טרופי (ברירת מחדל)',
    }[target.userData?.id] || 'פריט סלון');
    if (titleEl) titleEl.textContent = `${hebrewName} (ניתן להזיז או למחוק)`;
    if (dupBtn) dupBtn.hidden = true;
    if (posGrid) posGrid.style.display = 'none';
    if (autoSnapRow) autoSnapRow.style.display = 'none';
    if (dimGrid) dimGrid.style.display = 'none';
    if (colorRow) colorRow.style.display = 'none';
  }
}

function selectFurnitureObject(target) {
  if (!target) {
    transformControls.detach();
    transformHelper.visible = false;
    syncInspectorForTarget(null);
    const labelEl = document.querySelector('#selected-furniture-name');
    if (labelEl) labelEl.textContent = 'לחץ על רהיט או ארון מטבח במודל';
    requestRender(false, 150);
    return;
  }
  transformControls.attach(target);
  transformHelper.visible = true;
  const nameHebrew = target.userData?.isCustomItem
    ? target.userData.name
    : ({
        sofa: 'ספה ישרה (3 מושבים)',
        armchair: 'כורסה מעוצבת',
        coffeeTable: 'שולחנות קפה עגולים',
        tvWall: 'קיר טלוויזיה ומזנון 55″',
        rug: 'שטיח סלון צבעוני',
        lamp: 'מנורת רצפה',
        plant: 'עציץ טרופי',
        dining: 'פינת אוכל עגולה',
      }[target.userData.id] ?? target.name);
  const labelEl = document.querySelector('#selected-furniture-name');
  if (labelEl) labelEl.textContent = nameHebrew;
  syncInspectorForTarget(target);
  requestRender(false, 150);
}

function syncObjectTransformToRecord(obj) {
  if (!obj) return;
  obj.rotation.order = 'YXZ';
  obj.rotation.x = 0;
  obj.rotation.z = 0;
  if (obj.userData?.isCustomItem) {
    obj.position.y = Math.max(0, Math.round(obj.position.y));
    const found = findEditableRecord(obj.userData.uid);
    if (found) {
      const { rec, isKitchen } = found;
      rec.x = Math.round(obj.position.x);
      rec.z = Math.round(obj.position.z);
      rec.elev = Math.round(obj.position.y);
      rec.rotY = obj.rotation.y;
      const elevEl = document.querySelector('#item-elev');
      if (elevEl) elevEl.value = String(rec.elev);
      syncPositionInputs(rec);
      if (isKitchen) {
        if (state.kitchenLayout !== 'custom') {
          state.kitchenLayout = 'custom';
          syncKitchenLayoutButtons();
          savePreferences();
        }
        saveKitchenUnits();
      } else savePlacedItems();
      refreshPlan();
    }
    return;
  }
  const id = obj.userData?.id;
  if (id) {
    customFurniturePositions[id] = {
      x: Math.round(obj.position.x * 10) / 10,
      y: Math.round(obj.position.y * 10) / 10,
      z: Math.round(obj.position.z * 10) / 10,
      rotY: obj.rotation.y,
    };
    if (id === 'dining') {
      const elevEl = document.querySelector('#item-elev');
      if (elevEl) elevEl.value = String(Math.round(obj.position.y));
    }
    saveLivingPositions();
    refreshPlan();
  }
}

transformControls.addEventListener('dragging-changed', event => {
  controls.enabled = !event.value;
  setInteractionQuality(event.value);
  if (event.value) {
    pushHistory();
  } else if (transformControls.object) {
    syncObjectTransformToRecord(transformControls.object);
    if (state.autoSnap) snapSelectedToWall();
    updateOverlapWarning();
    requestRender(true, 300);
  }
});

transformControls.addEventListener('change', () => {
  requestRender(false, 200);
});

transformControls.addEventListener('objectChange', () => {
  if (transformControls.object) {
    syncObjectTransformToRecord(transformControls.object);
  }
  // No shadow-map refresh mid-drag; it refreshes once on release.
  requestRender(false, 250);
});

const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

renderer.domElement.addEventListener('pointerdown', event => {
  if (!state.dragMode || state.view === 'plan' || event.button !== 0) return;
  if (transformControls.dragging || transformControls.axis) return;
  const rect = renderer.domElement.getBoundingClientRect();
  mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(mouse, camera);
  const candidates = [
    ...(living.root.visible ? living.interactables : []),
    ...(kitchenFurniture.visible ? kitchenFurniture.children : []),
    ...placedRoot.children,
  ];
  const hits = raycaster.intersectObjects(candidates, true);
  if (hits.length > 0) {
    let target = hits[0].object;
    while (
      target.parent &&
      target.parent !== living.root &&
      target.parent !== kitchenFurniture &&
      target.parent !== placedRoot &&
      !target.userData?.isFurniture
    ) {
      target = target.parent;
    }
    if (target.userData?.isFurniture) {
      selectFurnitureObject(target);
    }
  } else if (!transformControls.axis) {
    selectFurnitureObject(null);
  }
});

const woodMaterials = [];
const cabinetMaterials = [];
const stoneMaterials = [];

function noiseTexture(kind) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(256, 512);
  let seed = 37;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 256; x++) {
      const index = (y * 256 + x) * 4;
      const grain = kind === 'wood'
        ? Math.sin(x * 0.62 + Math.sin(y * 0.018) * 1.7) * 6 +
          Math.sin(x * 0.17 + Math.sin(y * 0.006) * 2) * 5
        : Math.sin(x * 0.023 + y * 0.035 + Math.sin(y * 0.013)) * 3;
      const value = 227 + grain + rand() * 12;
      image.data[index] = value;
      image.data[index + 1] = value;
      image.data[index + 2] = value;
      image.data[index + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}
const grain = noiseTexture('wood');
const stoneTexture = noiseTexture('stone');
const material = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.65, ...options });
const wood = material('#b99168', { map: grain, roughness: 0.62 });
woodMaterials.push(wood);
const front = material('#dcd3c4');
cabinetMaterials.push(front);
const stone = material('#f1ebdf', { map: stoneTexture, roughness: 0.32 });
stoneMaterials.push(stone);
const wallMat = material('#ece9df', { roughness: 0.95 });
const floorMat = material(state.floorColor, { map: stoneTexture, roughness: 0.82 });
const toe = material('#4a4a40', { roughness: 0.8 });
const dark = material('#242b28', { roughness: 0.34, metalness: 0.25 });
const glass = material('#121d1b', { roughness: 0.08, metalness: 0.45 });
const metal = material('#9b9b87', { roughness: 0.24, metalness: 0.85 });
const sinkMat = material('#898f89', { roughness: 0.26, metalness: 0.65 });
const ceramic = material('#e4e1d4', { roughness: 0.45 });
const lightStrip = material('#fff2cf', { emissive: '#ffe3a6', emissiveIntensity: 2 });

function box(w, h, d, x, y, z, mat, parent = kitchenFurniture) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function cylinder(top, bottom, height, x, y, z, mat, parent = kitchenFurniture) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, 32), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function pipe(points, radius, mat, parent = kitchenFurniture) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, radius, 10, false), mat);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

scene.add(new THREE.HemisphereLight('#fff9e9', '#a3aa96', 1.6));
const sunlight = new THREE.DirectionalLight('#fff0d4', state.sunlightIntensity ?? 2.3);
sunlight.position.set(1100, 2100, 400);
sunlight.target.position.set(230, 0, -550);
sunlight.castShadow = false;
sunlight.shadow.mapSize.set(1024, 1024);
Object.assign(sunlight.shadow.camera, { left: -1250, right: 1250, top: 1250, bottom: -1250, near: 1, far: 5000 });
sunlight.shadow.bias = -0.0006;
sunlight.shadow.normalBias = 0.8;
scene.add(sunlight, sunlight.target);
const fill = new THREE.DirectionalLight('#f4f6ff', 1.1);
fill.position.set(-600, 900, -1400);
scene.add(fill);

box(404, 12, 588, 190, -7, 280, material('#c8c6bb'), kitchenShell);
box(380, 2, 568, 190, 0, 284, floorMat, kitchenShell);
const grout = material('#c9c5ba');
for (let x = 80; x < 380; x += 80) {
  const gLine = box(0.24, 0.05, 568, x, 1.03, 284, grout, kitchenShell);
  gLine.castShadow = false;
}
for (let z = 80; z < 568; z += 80) {
  const gLine = box(380, 0.05, 0.24, 190, 1.03, z, grout, kitchenShell);
  gLine.castShadow = false;
}
const backWall = new THREE.Group();
kitchenShell.add(backWall);
box(404, L.ceiling, 10, 190, L.ceiling / 2, -5, wallMat, backWall);
const leftWall = new THREE.Group();
kitchenShell.add(leftWall);
box(10, L.ceiling, 333, -5, L.ceiling / 2, 166.5, wallMat, leftWall);
const rightWall = new THREE.Group();
kitchenShell.add(rightWall);
const { sill, height: windowHeight, z: windowStart, width: windowWidth } = L.window;
box(10, L.ceiling, windowStart, 385, 135, windowStart / 2, wallMat, rightWall);
box(10, L.ceiling, 568 - windowStart - windowWidth, 385, 135,
  (568 + windowStart + windowWidth) / 2, wallMat, rightWall);
box(10, sill, windowWidth, 385, sill / 2, windowStart + windowWidth / 2, wallMat, rightWall);
box(10, L.ceiling - sill - windowHeight, windowWidth, 385,
  (L.ceiling + sill + windowHeight) / 2, windowStart + windowWidth / 2, wallMat, rightWall);

const windowGroup = new THREE.Group();
kitchenShell.add(windowGroup);
const windowMat = material('#52645d', { metalness: 0.5, roughness: 0.3 });
const glazing = new THREE.MeshBasicMaterial({ color: '#bfd8d7', transparent: true, opacity: 0.33, side: THREE.DoubleSide, depthWrite: false });
box(1, windowHeight, windowWidth, 384, sill + windowHeight / 2, windowStart + windowWidth / 2, glazing, windowGroup);
for (const z of [windowStart, windowStart + windowWidth / 2, windowStart + windowWidth]) {
  box(6, windowHeight + 4, 2.5, 381, sill + windowHeight / 2, z, windowMat, windowGroup);
}
for (const y of [sill, sill + windowHeight]) {
  box(6, 2.5, windowWidth + 4, 381, y, windowStart + windowWidth / 2, windowMat, windowGroup);
}
box(10, 2, windowWidth + 6, 379, sill - 1, windowStart + windowWidth / 2, stone, windowGroup);

const taskLight = new THREE.PointLight('#ffebbe', 13000, 240, 2);
taskLight.position.set(220, 143, 38);
kitchen.add(taskLight);

const hob = new THREE.Group();
hob.name = 'induction-original-position';
hob.position.set(L.hob.x, 92.4, L.hob.z);
kitchen.add(hob);

const fridgeBodyMat = material('#9ba3a1', { roughness: 0.48, metalness: 0.25 });
const fridgeDoorMat = material('#bcc4c2', { roughness: 0.38, metalness: 0.35 });
const leafMat = material('#5a7550');
const ringMat = new THREE.MeshBasicMaterial({ color: '#89958c' });
const displayMat = material('#95b0a5', { emissive: '#36594a', emissiveIntensity: 0.7 });

const defaultKitchenUnits = [
  // Back wall base units (facing +z, rotY = 0)
  { uid: 'k-back-left', kind: 'k-base-door', name: 'ארון מטבח תחתון שמאלי (פינה)', x: 32.5, z: 30, rotY: 0, w: 65, d: 60, h: 92, elev: 0, color: null },
  { uid: 'k-back-drawers-1', kind: 'k-base-drawers', name: 'יחידת מגירות מטבח (שמאל)', x: 102.5, z: 30, rotY: 0, w: 75, d: 60, h: 92, elev: 0, color: null },
  { uid: 'k-back-drawers-2', kind: 'k-base-drawers', name: 'יחידת מגירות מטבח (מרכז)', x: 175, z: 30, rotY: 0, w: 70, d: 60, h: 92, elev: 0, color: null },
  { uid: 'k-back-hob', kind: 'k-hob-unit', name: 'יחידת כיריים אינדוקציה ומגירות', x: 265, z: 30, rotY: 0, w: 110, d: 60, h: 92, elev: 0, color: null },
  { uid: 'k-back-right', kind: 'k-base-door', name: 'ארון מטבח תחתון ימני (פינה)', x: 350, z: 30, rotY: 0, w: 60, d: 60, h: 92, elev: 0, color: null },
  { uid: 'k-back-backsplash', kind: 'k-backsplash', name: 'חיפוי קיר שיש אחורי', x: 190, z: 1, rotY: 0, w: 380, d: 2, h: 58, elev: 92, color: null },
  { uid: 'k-counter-utensils', kind: 'k-counter-decor', name: 'קרש חיתוך וכלי ששת על השיש', x: 110, z: 21, rotY: 0, w: 54, d: 22, h: 25, elev: 92, color: null },

  // Back wall upper cabinets (facing +z, rotY = 0, elev = 155)
  { uid: 'k-upper-1', kind: 'k-upper', name: 'ארון מטבח עליון 1 (שמאל)', x: 32.5, z: 18, rotY: 0, w: 65, d: 36, h: 83, elev: 155, color: null },
  { uid: 'k-upper-2', kind: 'k-upper', name: 'ארון מטבח עליון 2', x: 102.5, z: 18, rotY: 0, w: 75, d: 36, h: 83, elev: 155, color: null },
  { uid: 'k-upper-3', kind: 'k-upper', name: 'ארון מטבח עליון 3 (מרכז)', x: 175, z: 18, rotY: 0, w: 70, d: 36, h: 83, elev: 155, color: null },
  { uid: 'k-upper-4', kind: 'k-upper-hood', name: 'ארון מטבח עליון 4 (מעל כיריים + קולט)', x: 255, z: 18, rotY: 0, w: 90, d: 36, h: 83, elev: 155, color: null },
  { uid: 'k-upper-5', kind: 'k-upper', name: 'ארון מטבח עליון 5 (ימין)', x: 340, z: 18, rotY: 0, w: 80, d: 36, h: 83, elev: 155, color: null },

  // Left wall: coffee station, oven tower, fridge & tall pantry (facing +x, rotY = Math.PI / 2)
  { uid: 'k-coffee-base', kind: 'k-coffee-base', name: 'ארון תחתון ומשטח פינת קפה', x: 32.5, z: 95, rotY: Math.PI / 2, w: 60, d: 65, h: 92, elev: 0, color: null },
  { uid: 'k-coffee-machine', kind: 'k-coffee-machine', name: 'מכונת קפה וכוס אספרסו', x: 40, z: 95, rotY: Math.PI / 2, w: 28, d: 26, h: 29, elev: 92, color: null },
  { uid: 'k-coffee-upper', kind: 'k-upper', name: 'ארון עליון מעל מכונת הקפה', x: 32.5, z: 95, rotY: Math.PI / 2, w: 60, d: 65, h: 73, elev: 167, color: null },
  { uid: 'k-oven-tower', kind: 'k-oven-tower', name: 'ארון גבוה + תנור ומיקרוגל בילט-אין', x: 32.5, z: 155, rotY: Math.PI / 2, w: 60, d: 65, h: 240, elev: 0, color: null },
  { uid: 'k-fridge', kind: 'k-fridge', name: 'מקרר 4 דלתות (נירוסטה/גרפיט)', x: 36, z: 235, rotY: Math.PI / 2, w: 92, d: 70, h: 182, elev: 0, color: null },
  { uid: 'k-fridge-upper', kind: 'k-fridge-upper', name: 'ארון עליון מעל המקרר ודפנות נישה', x: 32.5, z: 235, rotY: Math.PI / 2, w: 100, d: 65, h: 52, elev: 188, color: null },
  { uid: 'k-tall-pantry', kind: 'k-tall-pantry', name: 'ארון מזווה גבוה צר (30 ס״מ)', x: 32.5, z: 300, rotY: Math.PI / 2, w: 30, d: 65, h: 240, elev: 0, color: null },

  // Right wall: drawers, sink, dishwasher & open wood shelves (facing -x, rotY = -Math.PI / 2)
  { uid: 'k-right-drawers', kind: 'k-base-drawers', name: 'יחידת מגירות ימין (ליד הפינה)', x: 350, z: 92.5, rotY: -Math.PI / 2, w: 65, d: 60, h: 92, elev: 0, color: null },
  { uid: 'k-sink-unit', kind: 'k-sink-unit', name: 'יחידת כיור וברז מטבח', x: 350, z: 165, rotY: -Math.PI / 2, w: 80, d: 60, h: 92, elev: 0, color: null },
  { uid: 'k-dishwasher', kind: 'k-dishwasher', name: 'מדיח כלים אינטגרלי + משטח', x: 350, z: 235, rotY: -Math.PI / 2, w: 60, d: 60, h: 92, elev: 0, color: null },
  { uid: 'k-open-shelf-low', kind: 'k-shelf-jars', name: 'מדף עץ פתוח תחתון + צנצנות', x: 369, z: 205, rotY: -Math.PI / 2, w: 110, d: 20, h: 22, elev: 155, color: null },
  { uid: 'k-open-shelf-high', kind: 'k-shelf-plant', name: 'מדף עץ פתוח עליון + עציץ נשפך', x: 369, z: 205, rotY: -Math.PI / 2, w: 110, d: 20, h: 30, elev: 192, color: null },
];

function buildDrawersStack(g, w, d, cabH, doorMat) {
  box(w - 0.7, cabH, d - 3, 0, 10 + cabH / 2, -1, doorMat, g);
  box(w - 1, 10, d - 8, 0, 5, -3, toe, g);
  let y = 11;
  for (const ratio of [0.31, 0.33, 0.36]) {
    const dh = (cabH - 2) * ratio;
    box(w - 1, dh - 1, 2, 0, y + dh / 2, d / 2, doorMat, g);
    box(w - 3, 1.2, 0.5, 0, y + dh - 2, d / 2 + 1.1, toe, g);
    y += dh;
  }
}

function buildKitchenUnit(rec) {
  const g = new THREE.Group();
  const w = Number(rec.w) || 60;
  const d = Number(rec.d) || 60;
  const h = Number(rec.h) || 90;
  const doorMat = rec.color ? material(rec.color) : front;
  const shelfWoodMat = rec.color ? material(rec.color, { map: grain, roughness: 0.62 }) : wood;
  const cabH = Math.max(20, h - 15);

  switch (rec.kind) {
    case 'k-base-door': {
      box(w - 0.5, cabH, d - 2, 0, 10 + cabH / 2, -1, doorMat, g);
      box(w - 1, 10, d - 8, 0, 5, -3, toe, g);
      box(w, 3, d + 2, 0, h - 1.5, 0, stone, g);
      break;
    }
    case 'k-base-drawers': {
      buildDrawersStack(g, w, d, cabH, doorMat);
      box(w, 3, d + 2, 0, h - 1.5, 0, stone, g);
      break;
    }
    case 'k-coffee-base': {
      buildDrawersStack(g, w, d, cabH, doorMat);
      box(w, 3, d + 1, 0, h - 1.5, 0, stone, g);
      box(w, 75, 3, 0, h + 37.5, -d / 2 + 1.5, stone, g);
      break;
    }
    case 'k-hob-unit': {
      buildDrawersStack(g, w, d, cabH, doorMat);
      box(w, 3, d + 2, 0, h - 1.5, 0, stone, g);
      const hobG = new THREE.Group();
      const hobW = Math.min(L.hob.w, w - 8);
      const hobD = Math.min(L.hob.d, d - 6);
      hobG.position.set(w >= 105 ? -15 : 0, h + 0.4, 0);
      g.add(hobG);
      box(hobW, 0.8, hobD, 0, 0, 0, glass, hobG);
      for (const [rx, rz, radius] of [[-22, -13, 9], [22, -13, 8], [-22, 12, 10], [22, 12, 9]]) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.14, radius, 48), ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(rx * (hobW / 80), 0.43, rz * (hobD / 52));
        hobG.add(ring);
      }
      for (let i = 0; i < 5; i++) box(2, 0.04, 0.3, -6 + i * 3, 0.45, hobD / 2 - 3, ringMat, hobG);
      break;
    }
    case 'k-upper': {
      box(w - 0.8, h, d - 2, 0, h / 2, -1, doorMat, g);
      box(w - 1, h - 1, 2, 0, h / 2, d / 2 - 1, doorMat, g);
      box(w - 4, 1.2, 1.8, 0, 0.6, d / 2 - 6, lightStrip, g);
      break;
    }
    case 'k-upper-hood': {
      box(w - 0.8, h, d - 2, 0, h / 2, -1, doorMat, g);
      box(w - 1, h - 1, 2, 0, h / 2, d / 2 - 1, doorMat, g);
      box(Math.min(80, w - 6), 2, Math.min(27, d - 6), 0, -1, 1, metal, g);
      box(w - 4, 1.2, 1.8, 0, 0.6, d / 2 - 6, lightStrip, g);
      break;
    }
    case 'k-coffee-machine': {
      const customMat = rec.color ? material(rec.color, { roughness: 0.35, metalness: 0.25 }) : dark;
      box(w * 0.9, h, d * 0.95, 0, h / 2, -2, customMat, g);
      box(19 * (w / 28), 10, 3, 0, h * 0.36, d * 0.35, metal, g);
      cylinder(5, 4, 7, -w * 0.25, 3.5, d * 0.35, ceramic, g);
      break;
    }
    case 'k-oven-tower': {
      box(w - 0.5, h - 11, d - 1, 0, 10 + (h - 11) / 2, -0.5, doorMat, g);
      box(w - 1, 10, d - 7, 0, 5, -3.5, toe, g);
      const scaleY = h / 240;
      for (const [yc, height, isOven] of [[40, 58, false], [111, 60, true], [166, 44, true], [216, 46, false]]) {
        const yPos = yc * scaleY;
        const hSeg = height * scaleY;
        box(w - 1, hSeg - 1, 2, 0, yPos, d / 2, isOven ? dark : doorMat, g);
        if (isOven) {
          box(Math.max(20, w - 12), Math.max(10, hSeg - 15), 0.9, 0, yPos - 3, d / 2 + 1.2, glass, g);
          box(Math.max(18, w - 15), 1.7, 2.5, 0, yPos + hSeg / 2 - 10, d / 2 + 3, metal, g);
          box(8, 2, 0.3, 0, yPos + hSeg / 2 - 4, d / 2 + 1.5, displayMat, g);
        }
      }
      break;
    }
    case 'k-fridge': {
      const bodyM = rec.color ? material(rec.color, { roughness: 0.45, metalness: 0.25 }) : fridgeBodyMat;
      const doorM = rec.color ? material(rec.color, { roughness: 0.35, metalness: 0.35 }) : fridgeDoorMat;
      box(w, h - 4, d - 4, 0, 4 + (h - 4) / 2, -2, bodyM, g);
      box(w - 4, 4, d - 10, 0, 2, -3, dark, g);
      const upperH = (h - 12) * 0.6;
      const lowerH = (h - 12) * 0.4;
      const halfW = w / 2 - 1.2;
      for (const sx of [-1, 1]) {
        box(halfW, upperH, 4, sx * (w / 4), h - upperH / 2 - 2, d / 2 - 2, doorM, g);
        box(halfW, lowerH, 4, sx * (w / 4), 6 + lowerH / 2, d / 2 - 2, doorM, g);
      }
      const splitY = 8 + lowerH;
      box(w - 0.5, 2.5, 1.5, 0, splitY, d / 2 + 0.5, dark, g);
      box(1.2, upperH - 6, 1.2, 0, h - upperH / 2 - 2, d / 2 + 0.8, dark, g);
      box(1.2, lowerH - 6, 1.2, 0, 6 + lowerH / 2, d / 2 + 0.8, dark, g);
      box(12, 22, 0.8, w / 4, h - upperH * 0.55, d / 2 + 1.5, dark, g);
      box(6, 2, 0.4, w / 4, h - upperH * 0.48, d / 2 + 1.8, displayMat, g);
      break;
    }
    case 'k-fridge-upper': {
      box(w - 3.6, h, d - 1, 0, h / 2, -0.5, doorMat, g);
      box(w - 4.6, h - 1, 2, 0, h / 2, d / 2, doorMat, g);
      box(w - 4.6, 1.2, 0.5, 0, 2, d / 2 + 1.1, toe, g);
      box(1.8, 240, d, -w / 2 + 0.9, 120 - (rec.elev || 188), 0, doorMat, g);
      box(1.8, 240, d, w / 2 - 0.9, 120 - (rec.elev || 188), 0, doorMat, g);
      break;
    }
    case 'k-tall-pantry': {
      box(w - 0.5, h - 11, d - 1, 0, 10 + (h - 11) / 2, -0.5, doorMat, g);
      box(w - 1, 10, d - 7, 0, 5, -3.5, toe, g);
      box(w - 1, h - 12, 2, 0, 10 + (h - 12) / 2, d / 2, doorMat, g);
      box(1.2, Math.min(75, h * 0.35), 2.4, w / 2 - 4, h * 0.52, d / 2 + 2, metal, g);
      break;
    }
    case 'k-sink-unit': {
      buildDrawersStack(g, w, d, cabH, doorMat);
      const sinkW = Math.min(65, w - 12);
      const sinkD = Math.min(43, d - 14);
      const sideW = Math.max(4, (w - sinkW) / 2);
      box(sideW, 3, d + 2, -w / 2 + sideW / 2, h - 1.5, 0, stone, g);
      box(sideW, 3, d + 2, w / 2 - sideW / 2, h - 1.5, 0, stone, g);
      box(sinkW, 3, 8.5, 0, h - 1.5, -d / 2 + 4.25, stone, g);
      box(sinkW, 3, 8.5, 0, h - 1.5, d / 2 - 4.25, stone, g);
      box(sinkW, 1, sinkD, 0, h - 3.5, 0, sinkMat, g);
      box(sinkW, 3, 1, 0, h - 1.5, -sinkD / 2, sinkMat, g);
      box(sinkW, 3, 1, 0, h - 1.5, sinkD / 2, sinkMat, g);
      box(1, 3, sinkD, -sinkW / 2, h - 1.5, 0, sinkMat, g);
      box(1, 3, sinkD, sinkW / 2, h - 1.5, 0, sinkMat, g);
      cylinder(3.1, 3.1, 0.25, 0, h - 2.85, 0, dark, g);
      pipe([
        [0, h, -d / 2 + 6],
        [0, h + 26, -d / 2 + 6],
        [0, h + 37, -d / 2 + 12],
        [0, h + 37, -d / 2 + 24],
        [0, h + 27, -d / 2 + 30],
      ], 1.25, metal, g);
      cylinder(3.6, 3.6, 1.5, 0, h + 1, -d / 2 + 6, metal, g);
      box(7, 5, 1, 5, h + 5, -d / 2 + 6, metal, g);
      break;
    }
    case 'k-dishwasher': {
      box(w - 0.7, cabH, d - 3, 0, 10 + cabH / 2, -1, doorMat, g);
      box(w - 1, 10, d - 8, 0, 5, -3, toe, g);
      box(w - 1, cabH - 1, 2, 0, 10 + cabH / 2, d / 2, doorMat, g);
      box(w * 0.8, 1.2, 0.8, 0, h - 9, d / 2 + 1.3, toe, g);
      box(w, 3, d + 2, 0, h - 1.5, 0, stone, g);
      break;
    }
    case 'k-shelf-jars': {
      box(w, 3, d, 0, 1.5, 0, shelfWoodMat, g);
      for (const [offsetX, jarH] of [[-w * 0.26, 16], [-w * 0.1, 12], [w * 0.06, 18]]) {
        cylinder(5, 5, jarH, offsetX, 3 + jarH / 2, 0, ceramic, g);
        cylinder(5.4, 5.4, 1.5, offsetX, 3.8 + jarH, 0, shelfWoodMat, g);
      }
      break;
    }
    case 'k-shelf-plant': {
      box(w, 3, d, 0, 1.5, 0, shelfWoodMat, g);
      const px = w * 0.3;
      cylinder(8, 6, 13, px, 9.5, 0, ceramic, g);
      for (let i = 0; i < 11; i++) {
        const a = i * 2.4;
        const tip = [px + Math.cos(a) * 13, 21 + (i % 4) * 5, Math.sin(a) * 13];
        pipe([[px, 14, 0], [px + Math.cos(a) * 6.5, 19, Math.sin(a) * 6.5], tip], 0.22, leafMat, g);
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), leafMat);
        leaf.position.set(...tip);
        leaf.scale.set(3, 0.7, 6);
        leaf.rotation.set(i * 0.1, a, 0.5);
        g.add(leaf);
      }
      break;
    }
    case 'k-backsplash': {
      box(w, h, d, 0, h / 2, 0, stone, g);
      break;
    }
    case 'k-counter-decor': {
      box(Math.min(31, w * 0.58), 1.5, Math.min(22, d), w * 0.25, 0.75, 2, shelfWoodMat, g);
      cylinder(9, 6.5, 17, -w * 0.3, 8.5, -2, ceramic, g);
      cylinder(5, 7, 22, -w * 0.02, 11, -3, material('#9b9a7b'), g);
      for (const [dx, dz] of [[-3, -2], [1, 0], [4, -1]]) {
        const spoon = cylinder(0.7, 0.7, 19, -w * 0.3 + dx, 18, -2 + dz, shelfWoodMat, g);
        spoon.rotation.z = dx * 0.045;
      }
      break;
    }
    default: {
      box(w, h, d, 0, h / 2, 0, doorMat, g);
    }
  }
  return g;
}

function spawnKitchenUnitMesh(rec) {
  const old = kitchenMeshes.get(rec.uid);
  if (old) kitchenFurniture.remove(old);
  const group = buildKitchenUnit(rec);
  group.position.set(Number(rec.x) || 0, Number(rec.elev) || 0, Number(rec.z) || 0);
  group.rotation.y = Number(rec.rotY) || 0;
  group.userData = {
    isFurniture: true,
    isCustomItem: true,
    isKitchenUnit: true,
    uid: rec.uid,
    id: rec.uid,
    type: rec.kind,
    name: rec.name,
  };
  kitchenFurniture.add(group);
  kitchenMeshes.set(rec.uid, group);
  return group;
}

function initKitchenUnits(forceDefault = false, unitsOverride = null) {
  for (const mesh of kitchenMeshes.values()) kitchenFurniture.remove(mesh);
  kitchenMeshes.clear();
  let loaded = unitsOverride;
  if (!forceDefault && !loaded) {
    try {
      const raw = JSON.parse(localStorage.getItem('kitchen-units-v1') || 'null');
      if (Array.isArray(raw) && raw.length > 0) loaded = raw;
    } catch {}
  }
  const initialUnits = loaded || createKitchenLayout(state.kitchenLayout, defaultKitchenUnits);
  kitchenUnits = initialUnits.map(u => ({ ...u }));
  for (const rec of kitchenUnits) {
    spawnKitchenUnitMesh(rec);
  }
}

initKitchenUnits();
if (needsKitchenLayoutMigration) {
  const legacyPresetWidths = previousKitchenLayout === 'single-run'
    ? { 'k-back-drawers-1': 75, 'k-back-hob': 110, 'k-upper-3': 70, 'k-upper-5': 80 }
    : { 'k-upper-3': 70 };
  const migratedUnits = createKitchenLayout(DEFAULT_KITCHEN_LAYOUT, defaultKitchenUnits, kitchenUnits)
    .map(unit => unit.w === ({ 'k-back-drawers-1': 70, 'k-back-hob': 90, 'k-upper-3': 80, 'k-upper-5': 60 }[unit.uid])
      ? { ...unit, w: legacyPresetWidths[unit.uid] || unit.w }
      : unit);
  initKitchenUnits(false, migratedUnits);
  saveKitchenUnits();
  savePreferences();
}

const dimensions = new THREE.Group();
kitchen.add(dimensions);
function dimension(a, b, label, position) {
  const lineMat = new THREE.LineBasicMaterial({ color: '#63785e' });
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(...a), new THREE.Vector3(...b),
  ]), lineMat);
  dimensions.add(line);
  for (const p of [a, b]) {
    dimensions.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(p[0] - 3, p[1], p[2] - 3),
      new THREE.Vector3(p[0] + 3, p[1], p[2] + 3),
    ]), lineMat));
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#faf9f2ed';
  ctx.beginPath();
  ctx.roundRect(1, 1, 254, 78, 14);
  ctx.fill();
  ctx.fillStyle = '#51664b';
  ctx.font = '30px Arial';
  ctx.textAlign = 'center';
  ctx.fillText(label, 128, 50);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false }));
  sprite.position.set(...position);
  sprite.scale.set(66, 20.6, 1);
  dimensions.add(sprite);
}
dimension([0, 3, 348], [380, 3, 348], '380 cm', [190, 8, 358]);
dimension([-25, 3, 0], [-25, 3, 333], '333 cm', [-32, 8, 175]);
dimension([65, 4, 279], [320, 4, 279], '255 cm', [192.5, 8, 279]);

function refreshPlan() {
  if (state.view === 'plan') {
    $('#plan').innerHTML = currentPlan();
  }
  requestRender(true, 250);
}
function currentPlan() {
  return state.scope === 'apartment'
    ? apartmentPlanSvg({
        palette: state.palette,
        dimensions: state.dimensions,
        furnished: state.furnished,
        livingFurnished: state.livingFurnished,
        diningFurnished: state.diningFurnished,
        livingLayout: state.livingLayout,
        speakers: state.speakers,
        customPositions: customFurniturePositions,
        placedItems,
        hiddenLivingItems: state.hiddenLivingItems,
        diningDiameter: state.diningDiameter,
        diningChairs: state.diningChairs,
        diningColor: state.diningColor,
      })
    : planSvg({ palette: state.palette, dimensions: state.dimensions, furnished: state.furnished });
}
function rebuildLiving() {
  const selectedObj = transformControls.object;
  const selectedId = selectedObj?.userData?.id;
  const isCustomSelected = selectedObj?.userData?.isCustomItem;
  if (!isCustomSelected) transformControls.detach();
  scene.remove(living.root);
  living = createLivingRoom({
    palette: state.palette,
    tvSize: state.tvSize,
    diningDiameter: state.diningDiameter,
    diningChairs: state.diningChairs,
    diningColor: state.diningColor,
    diningHeight: state.diningHeight,
    interiorWarmth: state.interiorWarmth / 100,
    hiddenItems: state.hiddenLivingItems,
  });
  scene.add(living.root);
  living.applyPreset(state.livingLayout, customFurniturePositions);
  living.setSpeakers(state.speakers);
  living.setDiningVisible(state.diningFurnished);
  living.root.visible = state.scope === 'apartment' && state.livingFurnished;
  if (!isCustomSelected && selectedId && living.items[selectedId] && state.dragMode) {
    transformControls.attach(living.items[selectedId]);
    transformHelper.visible = true;
  }
}
function updateScope() {
  const isApartment = state.scope === 'apartment';
  home.root.visible = isApartment;
  kitchenShell.visible = !isApartment;
  kitchenFurniture.visible = state.furnished;
  if (living) {
    living.root.visible = isApartment && state.livingFurnished;
    living.setDiningVisible(state.diningFurnished);
  }
  transformHelper.visible = state.dragMode && Boolean(transformControls.object);
  home.setCutaway(state.cutaway || state.view === 'top');
  home.setLabels(state.dimensions && !state.perfMode);
  sunlight.castShadow = false;
  $('#cutaway').disabled = !isApartment || state.view === 'top';
  $('#room-focus').value = isApartment ? $('#room-focus').value : 'kitchen';
  document.querySelectorAll('[data-scope]').forEach(button => {
    const active = button.dataset.scope === state.scope;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  requestRender(true, 200);
}
function setPalette(key) {
  state.palette = key;
  const palette = palettes[key] ?? palettes.colorful;
  woodMaterials.forEach(m => m.color.set(palette.wood));
  cabinetMaterials.forEach(m => m.color.set(palette.front));
  stoneMaterials.forEach(m => m.color.set(palette.stone));
  $('#palette-name').textContent = palette.name;
  document.querySelectorAll('[data-palette]').forEach(button => {
    const active = button.dataset.palette === key;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  savePreferences();
  rebuildLiving();
  refreshPlan();
  requestRender(true, 200);
}
function setView(view) {
  controls.enableDamping = false;
  controls.update();
  controls.enableDamping = true;
  state.view = view;
  controls.autoRotate = false;
  $('#rotate').setAttribute('aria-pressed', 'false');
  document.querySelectorAll('[data-view]').forEach(button => {
    const active = button.dataset.view === view;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  const isPlan = view === 'plan';
  const isTop = view === 'top';
  camera = isTop ? topCamera : perspectiveCamera;
  controls.object = camera;
  transformControls.camera = camera;
  controls.enableRotate = !isTop;
  controls.mouseButtons.LEFT = isTop ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
  if (view === 'interior') state.scope = 'kitchen';
  updateScope();
  host.hidden = isPlan;
  $('#plan').hidden = !isPlan;
  $('.orientation').hidden = isPlan;
  for (const id of ['#zoom-in', '#zoom-out']) $(id).disabled = isPlan;
  $('#rotate').disabled = isPlan || isTop;
  $('#hint').textContent = isPlan
    ? 'אותו כיוון כמו השרטוט המקורי · מידות בסנטימטרים · רונן ב.'
    : isTop ? 'מבט־על ללא שיקוף · גרירה להזזה · גלילה לקירוב · רונן ב.'
      : 'גרירה לסיבוב · גלילה לקירוב · החץ מצביע למעלה בשרטוט · רונן ב.';
  $('#view-description').textContent = state.scope === 'apartment'
    ? 'כל הדירה והמרפסת · ריהוט במטבח בלבד'
    : 'מטבח ללא אי · חלון במיקומו בשרטוט';
  const isApartment = state.scope === 'apartment';
  const target = isApartment ? [240, 0, -615] : [190, view === 'interior' ? 130 : 78, -138];
  controls.target.set(...target);
  if (isTop) {
    camera.zoom = 1;
    camera.position.set(target[0], 4000, target[2] + 0.01);
  } else if (view === 'interior') {
    camera.position.set(197, 167, -650);
    fitScale = Math.max(1, 1.2 / perspectiveCamera.aspect);
    camera.position.sub(controls.target).multiplyScalar(fitScale).add(controls.target);
  } else {
    if (isApartment) camera.position.set(350, 1950, 900);
    else camera.position.set(665, 520, -800);
    fitScale = Math.max(1, 0.95 / perspectiveCamera.aspect);
    camera.position.sub(controls.target).multiplyScalar(fitScale).add(controls.target);
  }
  camera.lookAt(controls.target);
  controls.update();
  resize();
  refreshPlan();
}
document.querySelectorAll('[data-scope]').forEach(button => {
  button.addEventListener('click', () => {
    state.scope = button.dataset.scope;
    $('#room-focus').value = state.scope === 'apartment' ? '' : 'kitchen';
    setView(state.view === 'interior' ? 'perspective' : state.view);
  });
});
for (const room of rooms) {
  const option = document.createElement('option');
  option.value = room.id;
  option.textContent = room.name;
  $('#room-focus').append(option);
}
$('#room-focus').addEventListener('change', event => {
  const room = rooms.find(item => item.id === event.target.value);
  if (!room) {
    state.scope = 'apartment';
    setView('perspective');
    return;
  }
  if (room.id === 'kitchen') {
    state.scope = 'kitchen';
    setView('interior');
    return;
  }
  if (room.id === 'living') {
    state.scope = 'apartment';
    controls.target.set(22, 60, -750);
    camera.position.set(22, 280, -380);
    camera.lookAt(controls.target);
    controls.update();
    $('#view-description').textContent = 'סלון מעוצב (420 × 585 ס״מ) · ספה ל-3, כורסה ומזנון 55″';
    updateScope();
    return;
  }
  if (room.id === 'dining') {
    state.scope = 'apartment';
    controls.target.set(195, 65, -405);
    camera.position.set(195, 270, -160);
    camera.lookAt(controls.target);
    controls.update();
    $('#view-description').textContent = 'פינת אוכל עגולה (Ø 115 ס״מ)';
    updateScope();
    return;
  }
  state.scope = 'apartment';
  setView('perspective');
  controls.target.set(...planToWorld(room.label[0], room.label[1]));
  camera.position.copy(controls.target).add(new THREE.Vector3(180, 640, 480));
  camera.lookAt(controls.target);
  controls.update();
  $('#view-description').textContent = `${room.name} · ללא ריהוט`;
});
document.querySelectorAll('[data-palette]').forEach(button => {
  button.addEventListener('click', () => setPalette(button.dataset.palette));
});
document.querySelectorAll('[data-preset]').forEach(btn => {
  btn.addEventListener('click', () => {
    state.livingLayout = btn.dataset.preset;
    document.querySelectorAll('[data-preset]').forEach(b => {
      const active = b.dataset.preset === state.livingLayout;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    savePreferences();
    living.applyPreset(state.livingLayout, customFurniturePositions);
    refreshPlan();
  });
});
const spkSelect = document.querySelector('#speakers-select');
if (spkSelect) {
  spkSelect.addEventListener('change', event => {
    state.speakers = event.target.value;
    savePreferences();
    living.setSpeakers(state.speakers);
    refreshPlan();
  });
}
function setDragMode(enabled) {
  state.dragMode = enabled;
  const toggleBtn = document.querySelector('#toggle-move-btn');
  const viewerBtn = document.querySelector('#viewer-move-btn');
  const guideBanner = document.querySelector('#move-guide-banner');
  const statusBox = document.querySelector('#drag-status');
  const btnLabel = document.querySelector('#move-btn-label');

  if (toggleBtn) {
    toggleBtn.setAttribute('aria-pressed', String(enabled));
    if (btnLabel) btnLabel.textContent = enabled ? 'כיבוי עריכה ✕' : 'הפעל עריכת רהיטים';
  }
  if (viewerBtn) {
    viewerBtn.setAttribute('aria-pressed', String(enabled));
  }
  if (guideBanner) {
    guideBanner.hidden = !enabled;
  }
  if (statusBox) {
    statusBox.hidden = !enabled;
  }
  if (!enabled) {
    selectFurnitureObject(null);
  }
}

function setTransformMode(mode) {
  state.transformMode = mode;
  if (mode === 'rotate') {
    transformControls.setMode('rotate');
    transformControls.showX = false;
    transformControls.showY = true;
    transformControls.showZ = false;
    transformControls.size = 1.0;
  } else {
    transformControls.setMode('translate');
    transformControls.showX = true;
    transformControls.showY = true;
    transformControls.showZ = true;
    transformControls.size = 0.85;
  }
  document.querySelectorAll('#mode-translate-btn, #banner-translate-btn').forEach(btn => {
    btn.classList.toggle('active', mode === 'translate');
    btn.setAttribute('aria-pressed', String(mode === 'translate'));
  });
  document.querySelectorAll('#mode-rotate-btn, #banner-rotate-btn').forEach(btn => {
    btn.classList.toggle('active', mode === 'rotate');
    btn.setAttribute('aria-pressed', String(mode === 'rotate'));
  });
  const bannerText = document.querySelector('#banner-text');
  if (bannerText) {
    bannerText.textContent = mode === 'rotate'
      ? 'מצב סיבוב: גרור את העיגול או השתמש בכפתור הסיבוב'
      : 'מצב הזזה: גרור את החיצים כדי להזיז את הרהיט או הארון';
  }
  requestRender(false, 150);
}

function rotateSelectedObject(deltaDeg) {
  if (!transformControls.object) return;
  pushHistory();
  const obj = transformControls.object;
  const rad = THREE.MathUtils.degToRad(deltaDeg);
  obj.rotation.y = (obj.rotation.y + rad) % (Math.PI * 2);
  obj.rotation.x = 0;
  obj.rotation.z = 0;
  if (obj.userData?.isCustomItem) {
    const found = findEditableRecord(obj.userData.uid);
    if (found) {
      found.rec.rotY = obj.rotation.y;
      if (found.isKitchen) saveKitchenUnits();
      else savePlacedItems();
      syncPositionInputs(found.rec);
      updateOverlapWarning();
      refreshPlan();
    }
    return;
  }
  const id = obj.userData?.id;
  if (id) {
    customFurniturePositions[id] = {
      x: obj.position.x,
      z: obj.position.z,
      rotY: obj.rotation.y,
    };
    saveLivingPositions();
    refreshPlan();
  }
}

function setBackgroundColor(color) {
  state.bgColor = color;
  try { localStorage.setItem('viewer-bg', color); } catch {}
  savePreferences();
  scene.background = new THREE.Color(color);
  requestRender(false, 150);

  const c = new THREE.Color(color);
  const luminance = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const isDark = luminance < 0.45;

  const viewer = document.querySelector('.viewer');
  if (viewer) {
    viewer.classList.toggle('dark-theme', isDark);
    if (isDark) {
      const lighter = '#' + new THREE.Color(color).offsetHSL(0, 0, 0.04).getHexString();
      viewer.style.background = `radial-gradient(ellipse at 50% 45%, ${lighter}, ${color})`;
    } else {
      viewer.style.background = `radial-gradient(ellipse at 50% 45%, #f6f3ec, ${color})`;
    }
  }

  const themeBtn = document.querySelector('#theme-toggle');
  if (themeBtn) {
    themeBtn.textContent = isDark ? '🌙 רקע כהה' : '☀️ רקע בהיר';
    themeBtn.setAttribute('aria-pressed', String(isDark));
  }

  document.querySelectorAll('.bg-choice').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.bg?.toLowerCase() === color.toLowerCase());
  });
  const picker = document.querySelector('#bg-color-picker');
  if (picker && picker.value.toLowerCase() !== color.toLowerCase()) {
    try { picker.value = '#' + new THREE.Color(color).getHexString(); } catch {}
  }
}

const toggleMoveBtn = document.querySelector('#toggle-move-btn');
if (toggleMoveBtn) {
  toggleMoveBtn.addEventListener('click', () => setDragMode(!state.dragMode));
}
const viewerMoveBtn = document.querySelector('#viewer-move-btn');
if (viewerMoveBtn) {
  viewerMoveBtn.addEventListener('click', () => setDragMode(!state.dragMode));
}
const closeGuideBtn = document.querySelector('#close-move-guide');
if (closeGuideBtn) {
  closeGuideBtn.addEventListener('click', () => setDragMode(false));
}

// Mode switches (translate vs rotate)
document.querySelectorAll('#mode-translate-btn, #banner-translate-btn').forEach(btn => {
  btn.addEventListener('click', () => setTransformMode('translate'));
});
document.querySelectorAll('#mode-rotate-btn, #banner-rotate-btn').forEach(btn => {
  btn.addEventListener('click', () => setTransformMode('rotate'));
});

// Quick rotate buttons
const rotLeft = document.querySelector('#rotate-left-btn');
if (rotLeft) rotLeft.addEventListener('click', () => rotateSelectedObject(-45));
const rotRight = document.querySelector('#rotate-right-btn');
if (rotRight) rotRight.addEventListener('click', () => rotateSelectedObject(45));
const rot90 = document.querySelector('#rotate-90-btn');
if (rot90) rot90.addEventListener('click', () => rotateSelectedObject(90));
const bannerQuickRot = document.querySelector('#banner-rotate-quick');
if (bannerQuickRot) bannerQuickRot.addEventListener('click', () => rotateSelectedObject(45));

// Theme & background controls
const themeToggleBtn = document.querySelector('#theme-toggle');
if (themeToggleBtn) {
  themeToggleBtn.addEventListener('click', () => {
    const isCurrentlyDark = document.querySelector('.viewer')?.classList.contains('dark-theme');
    setBackgroundColor(isCurrentlyDark ? '#eeece3' : '#1c211e');
  });
}
document.querySelectorAll('.bg-choice').forEach(btn => {
  btn.addEventListener('click', () => {
    if (btn.dataset.bg) setBackgroundColor(btn.dataset.bg);
  });
});
const bgPicker = document.querySelector('#bg-color-picker');
if (bgPicker) {
  bgPicker.addEventListener('input', event => {
    setBackgroundColor(event.target.value);
  });
}

// --- Tuning & Customization Controls ---
const tuneCutawayInput = document.querySelector('#tune-cutaway-height');
const tuneCutawayVal = document.querySelector('#tune-cutaway-val');
if (tuneCutawayInput) {
  tuneCutawayInput.addEventListener('input', event => {
    const val = Number(event.target.value) || 115;
    state.cutawayHeight = val;
    if (tuneCutawayVal) tuneCutawayVal.textContent = String(val);
    home.setCutawayHeight(val);
    savePreferences();
  });
}

const tuneSunlightInput = document.querySelector('#tune-sunlight');
const tuneSunlightVal = document.querySelector('#tune-sunlight-val');
if (tuneSunlightInput) {
  tuneSunlightInput.addEventListener('input', event => {
    const val = Number(event.target.value) || 2.3;
    state.sunlightIntensity = val;
    if (tuneSunlightVal) tuneSunlightVal.textContent = Number(val).toFixed(1);
    sunlight.intensity = val;
    savePreferences();
  });
}

const tuneWarmthInput = document.querySelector('#tune-warmth');
const tuneWarmthVal = document.querySelector('#tune-warmth-val');
if (tuneWarmthInput) {
  tuneWarmthInput.addEventListener('input', event => {
    const val = Number(event.target.value) ?? 100;
    state.interiorWarmth = val;
    if (tuneWarmthVal) tuneWarmthVal.textContent = `${val}%`;
    rebuildLiving();
    savePreferences();
  });
}

const tuneTvSelect = document.querySelector('#tune-tv-size');
if (tuneTvSelect) {
  tuneTvSelect.addEventListener('change', event => {
    state.tvSize = Number(event.target.value) || 55;
    rebuildLiving();
    savePreferences();
  });
}

const tuneDiningDiam = document.querySelector('#tune-dining-diam');
const tuneDiningVal = document.querySelector('#tune-dining-val');
if (tuneDiningDiam) {
  tuneDiningDiam.addEventListener('input', event => {
    const val = Number(event.target.value) || 115;
    state.diningDiameter = val;
    if (tuneDiningVal) tuneDiningVal.textContent = String(val);
    rebuildLiving();
    savePreferences();
  });
}

const tuneChairsSelect = document.querySelector('#tune-dining-chairs');
if (tuneChairsSelect) {
  tuneChairsSelect.addEventListener('change', event => {
    state.diningChairs = Number(event.target.value) || 4;
    rebuildLiving();
    savePreferences();
  });
}

function setWallColor(color) {
  state.wallColor = color;
  home.setWallColor(color);
  const wallInput = document.querySelector('#tune-wall-color');
  if (wallInput) wallInput.value = color;
  savePreferences();
}

const tuneWallColorInput = document.querySelector('#tune-wall-color');
if (tuneWallColorInput) {
  tuneWallColorInput.addEventListener('input', event => setWallColor(event.target.value));
}
document.querySelectorAll('[data-wall-color]').forEach(btn => {
  btn.addEventListener('click', () => setWallColor(btn.dataset.wallColor));
});

function setFloorColor(color) {
  state.floorColor = color;
  home.setFloorColor(color);
  floorMat.color.set(color);
  const floorInput = document.querySelector('#tune-floor-color');
  if (floorInput) floorInput.value = color;
  savePreferences();
}

const tuneFloorColorInput = document.querySelector('#tune-floor-color');
if (tuneFloorColorInput) {
  tuneFloorColorInput.addEventListener('input', event => setFloorColor(event.target.value));
}
document.querySelectorAll('[data-floor-color]').forEach(btn => {
  btn.addEventListener('click', () => setFloorColor(btn.dataset.floorColor));
});

function applyKitchenLayout(layoutId) {
  const layout = kitchenLayouts[layoutId];
  if (!layout || layoutId === state.kitchenLayout) return;
  const message = `לעבור ל"${layout.name}"?\n\nהפעולה תחליף את סידור יחידות המטבח הנוכחי. שמירות קודמות לא יימחקו.`;
  if (!window.confirm(message)) {
    syncKitchenLayoutButtons();
    return;
  }

  selectFurnitureObject(null);
  const nextUnits = createKitchenLayout(layoutId, defaultKitchenUnits, kitchenUnits);
  state.kitchenLayout = layoutId;
  initKitchenUnits(false, nextUnits);
  saveKitchenUnits();
  savePreferences();
  syncKitchenLayoutButtons();
  updateScope();
  refreshPlan();
  markAutosaved(`סידור המטבח הוחל: ${layout.name} ✓`);
}

document.querySelectorAll('[data-kitchen-layout]').forEach(button => {
  button.addEventListener('click', () => applyKitchenLayout(button.dataset.kitchenLayout));
});

const resetPosBtn = document.querySelector('#reset-positions-btn');
if (resetPosBtn) {
  resetPosBtn.addEventListener('click', () => {
    for (const k in customFurniturePositions) delete customFurniturePositions[k];
    saveLivingPositions();
    try { localStorage.removeItem('kitchen-units-v1'); } catch {}
    state.hiddenLivingItems = [];
    state.kitchenLayout = DEFAULT_KITCHEN_LAYOUT;
    savePreferences();
    selectFurnitureObject(null);
    initKitchenUnits(true);
    syncKitchenLayoutButtons();
    rebuildLiving();
    refreshPlan();
    markAutosaved('אופס למיקום המקורי וכל הרהיטים הוחזרו ✓');
  });
}

// --- Furniture Library & Parametric Resize Inspector ---
let activeLibraryCat = 'all';
let librarySearchQuery = '';

function getPlacementCoordinates() {
  const roomSelect = document.querySelector('#library-target-room');
  const roomId = roomSelect?.value || 'auto';
  const roomCenters = {
    living: [22, 742],
    'bedroom-1': [802, 723],
    'safe-room': [-335, 340],
    'bedroom-3': [-338, 753],
    kitchen: [190, 210],
    dining: [195, 420],
    balcony: [-143, 1090],
    bath: [35, 135],
    utility: [-172, 95],
  };
  let base = [22, 742];
  if (roomId !== 'auto' && roomCenters[roomId]) {
    base = [...roomCenters[roomId]];
  } else {
    const focusedRoom = document.querySelector('#room-focus')?.value;
    if (focusedRoom && roomCenters[focusedRoom]) {
      base = [...roomCenters[focusedRoom]];
    } else if (state.scope === 'kitchen') {
      base = [190, 210];
    } else {
      base = [
        THREE.MathUtils.clamp(Math.round(controls.target.x), -450, 950),
        THREE.MathUtils.clamp(Math.round(-controls.target.z), 50, 1180),
      ];
    }
  }
  const nearbyCount = placedItems.filter(it => Math.hypot(it.x - base[0], it.z - base[1]) < 120).length;
  const offsetAngle = nearbyCount * 1.15;
  const offsetRadius = nearbyCount === 0 ? 0 : Math.min(110, 28 + nearbyCount * 16);
  return {
    x: Math.round(base[0] + Math.cos(offsetAngle) * offsetRadius),
    z: Math.round(base[1] + Math.sin(offsetAngle) * offsetRadius),
    roomId,
  };
}

function addLibraryItem(defId) {
  // If user is adding an item that corresponds to a hidden default living item, unhide it if matching!
  const defaultLivingMap = {
    'sofa': 'sofa',
    'armchair': 'armchair',
    'coffee-table-round': 'coffeeTable',
    'tv-wall': 'tvWall',
    'rug': 'rug',
    'floor-lamp': 'lamp',
    'plant': 'plant',
    'dining-round': 'dining',
  };
  const livingDefaultKey = defaultLivingMap[defId];
  if (livingDefaultKey && state.hiddenLivingItems.includes(livingDefaultKey)) {
    state.hiddenLivingItems = state.hiddenLivingItems.filter(id => id !== livingDefaultKey);
    savePreferences();
    rebuildLiving();
    refreshPlan();
    setDragMode(true);
    if (living.items[livingDefaultKey]) {
      selectFurnitureObject(living.items[livingDefaultKey]);
    }
    markAutosaved('פריט ברירת המחדל הוחזר למקומו ✓');
    return null;
  }

  const def = itemById(defId);
  if (!def) return null;
  const { x, z, roomId } = getPlacementCoordinates();
  const rec = {
    uid: `item-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    type: def.id,
    name: def.name,
    w: def.w,
    d: def.d,
    h: def.h,
    elev: def.elev || 0,
    color: def.color,
    x,
    z,
    rotY: 0,
  };
  pushHistory();
  placedItems.push(rec);
  const mesh = spawnPlacedMesh(rec);
  savePlacedItems();

  if (state.scope === 'kitchen' && roomId !== 'kitchen' && roomId !== 'auto') {
    state.scope = 'apartment';
    updateScope();
  }
  if (state.view === 'plan') {
    refreshPlan();
  }
  setDragMode(true);
  if (mesh) selectFurnitureObject(mesh);

  if (roomId !== 'auto' && state.view !== 'plan') {
    controls.target.set(x, 45, -z);
    if (!camera.isOrthographicCamera) {
      camera.position.set(x + 170, 480, -z + 390);
    }
    camera.lookAt(controls.target);
    controls.update();
  }
  refreshPlan();
  return rec;
}

let inspectorEditPushed = false;
function updateSelectedCustomItem(patch) {
  const obj = transformControls.object;
  if (!obj || !obj.userData?.isCustomItem) return;
  if (!inspectorEditPushed) {
    pushHistory();
    inspectorEditPushed = true;
    setTimeout(() => { inspectorEditPushed = false; }, 1200);
  }
  const found = findEditableRecord(obj.userData.uid);
  if (!found) return;
  const { rec, isKitchen } = found;
  const def = isKitchen ? null : itemById(rec.type);
  if (patch.w !== undefined) rec.w = THREE.MathUtils.clamp(Number(patch.w) || rec.w, 12, 600);
  if (patch.d !== undefined) rec.d = THREE.MathUtils.clamp(Number(patch.d) || rec.d, 2, 600);
  if (patch.h !== undefined) rec.h = THREE.MathUtils.clamp(Number(patch.h) || rec.h, 2, 320);
  if (patch.elev !== undefined) rec.elev = THREE.MathUtils.clamp(Number(patch.elev) || 0, 0, 260);
  if (patch.color !== undefined) rec.color = patch.color;
  if (def?.lockD && patch.w !== undefined) {
    rec.d = rec.w;
    const dEl = document.querySelector('#item-d');
    if (dEl) dEl.value = String(rec.d);
  }
  if (def?.derive && patch.w !== undefined) {
    Object.assign(rec, def.derive(rec));
    const hEl = document.querySelector('#item-h');
    if (hEl) hEl.value = String(rec.h);
  }

  const newGroup = isKitchen ? spawnKitchenUnitMesh(rec) : spawnPlacedMesh(rec);
  if (newGroup) {
    transformControls.attach(newGroup);
    transformHelper.visible = true;
  }
  if (isKitchen) {
    state.kitchenLayout = 'custom';
    syncKitchenLayoutButtons();
    savePreferences();
    saveKitchenUnits();
  } else savePlacedItems();
  refreshPlan();
}

for (const [inputId, key] of [
  ['#item-w', 'w'],
  ['#item-d', 'd'],
  ['#item-h', 'h'],
  ['#item-elev', 'elev'],
]) {
  const el = document.querySelector(inputId);
  if (el) {
    el.addEventListener('input', event => {
      const val = Number(event.target.value);
      if (!Number.isFinite(val)) return;

      const obj = transformControls.object;
      if (obj?.userData?.id === 'dining') {
        if (key === 'w' || key === 'd') {
          const dVal = THREE.MathUtils.clamp(val, 60, 240);
          state.diningDiameter = dVal;
          const dEl = document.querySelector('#item-d');
          if (dEl) dEl.value = String(dVal);
          const tuneDiam = document.querySelector('#tune-dining-diam');
          const tuneDiamVal = document.querySelector('#tune-dining-val');
          if (tuneDiam) tuneDiam.value = String(dVal);
          if (tuneDiamVal) tuneDiamVal.textContent = String(dVal);
        } else if (key === 'h') {
          state.diningHeight = THREE.MathUtils.clamp(val, 40, 110);
        } else if (key === 'elev') {
          customFurniturePositions.dining = customFurniturePositions.dining || { x: 195, y: 0, z: 405, rotY: 0 };
          customFurniturePositions.dining.y = THREE.MathUtils.clamp(val, 0, 240);
          saveLivingPositions();
        }
        savePreferences();
        rebuildLiving();
        refreshPlan();
        return;
      }

      if (val >= (key === 'elev' ? 0 : 2)) {
        updateSelectedCustomItem({ [key]: val });
      }
    });
  }
}

const itemChairsSelect = document.querySelector('#item-chairs-select');
if (itemChairsSelect) {
  itemChairsSelect.addEventListener('change', event => {
    const val = Number(event.target.value) || 4;
    state.diningChairs = val;
    const tuneChairs = document.querySelector('#tune-dining-chairs');
    if (tuneChairs) tuneChairs.value = String(val);
    savePreferences();
    rebuildLiving();
    refreshPlan();
  });
}

const itemColorInput = document.querySelector('#item-color');
if (itemColorInput) {
  itemColorInput.addEventListener('input', event => {
    const obj = transformControls.object;
    if (obj?.userData?.id === 'dining') {
      state.diningColor = event.target.value;
      savePreferences();
      rebuildLiving();
      refreshPlan();
      return;
    }
    updateSelectedCustomItem({ color: event.target.value });
  });
}
document.querySelectorAll('[data-item-color]').forEach(btn => {
  btn.addEventListener('click', () => {
    const col = btn.dataset.itemColor;
    if (col) {
      if (itemColorInput) itemColorInput.value = col;
      const obj = transformControls.object;
      if (obj?.userData?.id === 'dining') {
        state.diningColor = col;
        savePreferences();
        rebuildLiving();
        refreshPlan();
        return;
      }
      updateSelectedCustomItem({ color: col });
    }
  });
});

const dupBtn = document.querySelector('#duplicate-item-btn');
if (dupBtn) {
  dupBtn.addEventListener('click', () => {
    const obj = transformControls.object;
    if (!obj) return;

    if (obj.userData?.id === 'dining') {
      const copy = {
        uid: `item-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        type: 'dining-round',
        name: 'פינת אוכל עגולה (נוספת)',
        w: state.diningDiameter || 115,
        d: state.diningDiameter || 115,
        h: state.diningHeight || 75,
        elev: customFurniturePositions.dining?.y || 0,
        color: state.diningColor || palettes[state.palette]?.front || '#2c5e55',
        x: (customFurniturePositions.dining?.x ?? 195) + 35,
        z: (customFurniturePositions.dining?.z ?? 405) + 35,
        rotY: customFurniturePositions.dining?.rotY ?? 0,
      };
      pushHistory();
      placedItems.push(copy);
      const mesh = spawnPlacedMesh(copy);
      savePlacedItems();
      if (mesh) selectFurnitureObject(mesh);
      refreshPlan();
      markAutosaved('שוכפלה פינת אוכל נוספת ✓');
      return;
    }

    if (!obj.userData?.isCustomItem) return;
    const found = findEditableRecord(obj.userData.uid);
    if (!found) return;
    const { rec, isKitchen } = found;
    const copy = {
      ...rec,
      uid: `${isKitchen ? 'k-copy' : 'item'}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      x: rec.x + 35,
      z: rec.z + 25,
    };
    pushHistory();
    if (isKitchen) {
      kitchenUnits.push(copy);
      const mesh = spawnKitchenUnitMesh(copy);
      state.kitchenLayout = 'custom';
      syncKitchenLayoutButtons();
      savePreferences();
      saveKitchenUnits();
      if (mesh) selectFurnitureObject(mesh);
    } else {
      placedItems.push(copy);
      const mesh = spawnPlacedMesh(copy);
      savePlacedItems();
      if (mesh) selectFurnitureObject(mesh);
    }
    refreshPlan();
  });
}

function deleteSelectedFurnitureItem() {
  const obj = transformControls.object;
  if (!obj) return;
  pushHistory();

  if (obj.userData?.isCustomItem) {
    const uid = obj.userData.uid;
    const found = findEditableRecord(uid);
    if (!found) return;
    if (found.isKitchen) {
      kitchenUnits = kitchenUnits.filter(it => it.uid !== uid);
      const mesh = kitchenMeshes.get(uid);
      if (mesh) {
        kitchenFurniture.remove(mesh);
        kitchenMeshes.delete(uid);
      }
      state.kitchenLayout = 'custom';
      syncKitchenLayoutButtons();
      savePreferences();
      saveKitchenUnits();
    } else {
      placedItems = placedItems.filter(it => it.uid !== uid);
      const mesh = placedMeshes.get(uid);
      if (mesh) {
        placedRoot.remove(mesh);
        placedMeshes.delete(uid);
      }
      savePlacedItems();
    }
    selectFurnitureObject(null);
    refreshPlan();
    markAutosaved('פריט הוסר מהעיצוב ✓');
    return;
  }

  const livingId = obj.userData?.id;
  if (livingId) {
    if (!state.hiddenLivingItems.includes(livingId)) {
      state.hiddenLivingItems.push(livingId);
      savePreferences();
      selectFurnitureObject(null);
      rebuildLiving();
      refreshPlan();
      markAutosaved('פריט ברירת המחדל הוסר (ניתן להחזיר מהספרייה) ✓');
    }
  }
}

const delBtn = document.querySelector('#delete-item-btn');
if (delBtn) delBtn.addEventListener('click', deleteSelectedFurnitureItem);

// Numeric position + rotation inputs (plan coordinates, cm / degrees)
for (const [inputId, key] of [['#item-x', 'x'], ['#item-z', 'z'], ['#item-rot', 'rot']]) {
  const el = document.querySelector(inputId);
  if (!el) continue;
  el.addEventListener('change', event => {
    const val = Number(event.target.value);
    if (!Number.isFinite(val)) return;
    const obj = transformControls.object;
    if (!obj?.userData?.isCustomItem) return;
    const found = findEditableRecord(obj.userData.uid);
    if (!found) return;
    pushHistory();
    const { rec, isKitchen } = found;
    if (key === 'rot') {
      rec.rotY = THREE.MathUtils.degToRad(val);
      obj.rotation.y = rec.rotY;
    } else {
      rec[key] = Math.round(val);
      obj.position[key] = rec[key];
    }
    if (isKitchen) {
      state.kitchenLayout = 'custom';
      syncKitchenLayoutButtons();
      savePreferences();
      saveKitchenUnits();
    } else savePlacedItems();
    updateOverlapWarning();
    refreshPlan();
    requestRender(true, 200);
  });
}

const snapBtn = document.querySelector('#snap-item-btn');
if (snapBtn) {
  snapBtn.addEventListener('click', () => {
    pushHistory();
    if (snapSelectedToWall()) markAutosaved('הפריט הוצמד לקיר 🧲');
    else {
      historyStack.pop();
      syncHistoryButtons();
      markAutosaved('אין קיר קרוב מספיק להצמדה', true);
    }
  });
}
const autoSnapEl = document.querySelector('#auto-snap');
if (autoSnapEl) {
  autoSnapEl.checked = Boolean(state.autoSnap);
  autoSnapEl.addEventListener('change', event => {
    state.autoSnap = event.target.checked;
    savePreferences();
  });
}

const undoBtn = document.querySelector('#undo-btn');
if (undoBtn) undoBtn.addEventListener('click', undoFurniture);
const redoBtn = document.querySelector('#redo-btn');
if (redoBtn) redoBtn.addEventListener('click', redoFurniture);
syncHistoryButtons();
updateOverlapWarning();

window.addEventListener('keydown', event => {
  const activeTag = document.activeElement?.tagName;
  const typing = activeTag === 'INPUT' || activeTag === 'SELECT' || activeTag === 'TEXTAREA';
  if ((event.ctrlKey || event.metaKey) && !typing) {
    const key = event.key.toLowerCase();
    if (key === 'z' && !event.shiftKey) { event.preventDefault(); undoFurniture(); return; }
    if ((key === 'z' && event.shiftKey) || key === 'y') { event.preventDefault(); redoFurniture(); return; }
  }
  if (!typing && state.dragMode && transformControls.object?.userData?.isCustomItem
      && event.key.startsWith('Arrow')) {
    event.preventDefault();
    const step = event.shiftKey ? 10 : 1;
    const obj = transformControls.object;
    const found = findEditableRecord(obj.userData.uid);
    if (!found) return;
    if (!inspectorEditPushed) {
      pushHistory();
      inspectorEditPushed = true;
      setTimeout(() => { inspectorEditPushed = false; }, 1200);
    }
    const { rec, isKitchen } = found;
    if (event.key === 'ArrowLeft') rec.x -= step;
    if (event.key === 'ArrowRight') rec.x += step;
    if (event.key === 'ArrowUp') rec.z += step;
    if (event.key === 'ArrowDown') rec.z -= step;
    obj.position.x = rec.x;
    obj.position.z = rec.z;
    if (isKitchen) saveKitchenUnits(); else savePlacedItems();
    syncPositionInputs(rec);
    updateOverlapWarning();
    refreshPlan();
    return;
  }
  if (event.key === 'Delete' && state.dragMode && transformControls.object) {
    const activeTag = document.activeElement?.tagName;
    if (activeTag !== 'INPUT' && activeTag !== 'SELECT' && activeTag !== 'TEXTAREA') {
      deleteSelectedFurnitureItem();
    }
  }
});

const clearAddedBtn = document.querySelector('#clear-added-btn');
if (clearAddedBtn) {
  clearAddedBtn.addEventListener('click', () => {
    pushHistory();
    selectFurnitureObject(null);
    for (const mesh of placedMeshes.values()) placedRoot.remove(mesh);
    placedMeshes.clear();
    placedItems = [];
    savePlacedItems();
    refreshPlan();
  });
}

function renderLibraryCategories() {
  const container = document.querySelector('#library-categories');
  if (!container) return;
  const allTab = [{ id: 'all', name: 'הכל', icon: '✨' }, ...categories];
  container.innerHTML = allTab.map(cat => `
    <button type="button" class="cat-tab${cat.id === activeLibraryCat ? ' active' : ''}" data-cat="${cat.id}" role="tab" aria-selected="${cat.id === activeLibraryCat}">
      <span>${cat.icon}</span><span>${cat.name}</span>
    </button>
  `).join('');
  container.querySelectorAll('.cat-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      activeLibraryCat = btn.dataset.cat;
      renderLibraryCategories();
      renderLibraryGrid();
    });
  });
}

function renderLibraryGrid() {
  const grid = document.querySelector('#library-grid');
  if (!grid) return;
  const q = librarySearchQuery.trim().toLowerCase();
  const filtered = catalog.filter(item => {
    const matchCat = activeLibraryCat === 'all' || item.cat === activeLibraryCat;
    const matchQ = !q || item.name.toLowerCase().includes(q) || item.id.toLowerCase().includes(q);
    return matchCat && matchQ;
  });
  if (filtered.length === 0) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:14px;font-size:11px;color:#7a8476">לא נמצאו פריטים תואמים</div>`;
    return;
  }
  grid.innerHTML = filtered.map(item => `
    <button type="button" class="library-item-btn" data-add-item="${item.id}" title="הוסף ${item.name} (${item.w}×${item.d}×${item.h} ס״מ)">
      <div class="library-item-top">
        <span class="library-item-icon">${item.icon || '🪑'}</span>
        <span class="library-item-add">+ הוסף</span>
      </div>
      <span class="library-item-name">${item.name}</span>
      <span class="library-item-dims">${item.w} × ${item.d} × ${item.h} cm</span>
    </button>
  `).join('');
  grid.querySelectorAll('[data-add-item]').forEach(btn => {
    btn.addEventListener('click', () => addLibraryItem(btn.dataset.addItem));
  });
}

const searchInput = document.querySelector('#library-search');
if (searchInput) {
  searchInput.addEventListener('input', event => {
    librarySearchQuery = event.target.value;
    renderLibraryGrid();
  });
}
renderLibraryCategories();
renderLibraryGrid();

// --- Client Storage: Named Save Slots, Backup Export/Import & Full Reset ---
function syncControlsWithState() {
  const dimEl = document.querySelector('#dimensions');
  if (dimEl) dimEl.checked = Boolean(state.dimensions);
  const cutEl = document.querySelector('#cutaway');
  if (cutEl) cutEl.checked = Boolean(state.cutaway);
  const furnEl = document.querySelector('#furnished');
  if (furnEl) furnEl.checked = Boolean(state.furnished);
  const livEl = document.querySelector('#living-furnished');
  if (livEl) livEl.checked = Boolean(state.livingFurnished);
  const dinEl = document.querySelector('#dining-furnished');
  if (dinEl) dinEl.checked = Boolean(state.diningFurnished);
  const spkEl = document.querySelector('#speakers-select');
  if (spkEl) spkEl.value = state.speakers;
  syncKitchenLayoutButtons();
  document.querySelectorAll('[data-preset]').forEach(b => {
    const active = b.dataset.preset === state.livingLayout;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
  });

  const cutH = document.querySelector('#tune-cutaway-height');
  if (cutH) cutH.value = String(state.cutawayHeight ?? 115);
  const cutHVal = document.querySelector('#tune-cutaway-val');
  if (cutHVal) cutHVal.textContent = String(state.cutawayHeight ?? 115);

  const sunIn = document.querySelector('#tune-sunlight');
  if (sunIn) sunIn.value = String(state.sunlightIntensity ?? 2.3);
  const sunInVal = document.querySelector('#tune-sunlight-val');
  if (sunInVal) sunInVal.textContent = Number(state.sunlightIntensity ?? 2.3).toFixed(1);

  const warmIn = document.querySelector('#tune-warmth');
  if (warmIn) warmIn.value = String(state.interiorWarmth ?? 100);
  const warmInVal = document.querySelector('#tune-warmth-val');
  if (warmInVal) warmInVal.textContent = `${state.interiorWarmth ?? 100}%`;

  const tvIn = document.querySelector('#tune-tv-size');
  if (tvIn) tvIn.value = String(state.tvSize ?? 55);

  const dinD = document.querySelector('#tune-dining-diam');
  if (dinD) dinD.value = String(state.diningDiameter ?? 115);
  const dinDVal = document.querySelector('#tune-dining-val');
  if (dinDVal) dinDVal.textContent = String(state.diningDiameter ?? 115);

  const dinCh = document.querySelector('#tune-dining-chairs');
  if (dinCh) dinCh.value = String(state.diningChairs ?? 4);

  const wallCol = document.querySelector('#tune-wall-color');
  if (wallCol && state.wallColor) wallCol.value = state.wallColor;

  const floorCol = document.querySelector('#tune-floor-color');
  if (floorCol && state.floorColor) floorCol.value = state.floorColor;

  const perfCheckbox = document.querySelector('#perf-mode');
  if (perfCheckbox) perfCheckbox.checked = Boolean(state.perfMode);
  const snapCheckbox = document.querySelector('#auto-snap');
  if (snapCheckbox) snapCheckbox.checked = Boolean(state.autoSnap);
}

function syncSceneToRecords() {
  if (living && living.items) {
    for (const [id, group] of Object.entries(living.items)) {
      if (!group || id === 'speakers') continue;
      group.rotation.order = 'YXZ';
      customFurniturePositions[id] = {
        x: Math.round(group.position.x * 10) / 10,
        y: Math.round(group.position.y * 10) / 10,
        z: Math.round(group.position.z * 10) / 10,
        rotY: group.rotation.y,
      };
    }
  }
  for (const rec of kitchenUnits) {
    const mesh = kitchenMeshes.get(rec.uid);
    if (mesh) {
      mesh.rotation.order = 'YXZ';
      rec.x = Math.round(mesh.position.x);
      rec.z = Math.round(mesh.position.z);
      rec.elev = Math.round(mesh.position.y);
      rec.rotY = mesh.rotation.y;
    }
  }
  for (const rec of placedItems) {
    const mesh = placedMeshes.get(rec.uid);
    if (mesh) {
      mesh.rotation.order = 'YXZ';
      rec.x = Math.round(mesh.position.x);
      rec.z = Math.round(mesh.position.z);
      rec.elev = Math.round(mesh.position.y);
      rec.rotY = mesh.rotation.y;
    }
  }
}

function getWorkspaceSnapshot() {
  syncSceneToRecords();
  return {
    version: 1,
    savedAt: new Date().toISOString(),
    prefs: {
      palette: state.palette,
      dimensions: state.dimensions,
      cutaway: state.cutaway,
      furnished: state.furnished,
      livingFurnished: state.livingFurnished,
      diningFurnished: state.diningFurnished,
      kitchenLayout: state.kitchenLayout,
      livingLayout: state.livingLayout,
      speakers: state.speakers,
      bgColor: state.bgColor,
      scope: state.scope,
      view: state.view,
      cutawayHeight: state.cutawayHeight,
      wallColor: state.wallColor,
      floorColor: state.floorColor,
      tvSize: state.tvSize,
      diningDiameter: state.diningDiameter,
      diningChairs: state.diningChairs,
      diningColor: state.diningColor,
      diningHeight: state.diningHeight,
      interiorWarmth: state.interiorWarmth,
      sunlightIntensity: state.sunlightIntensity,
      hiddenLivingItems: state.hiddenLivingItems,
      autoSnap: state.autoSnap,
      perfMode: state.perfMode,
    },
    livingPositions: { ...customFurniturePositions },
    kitchenUnits: kitchenUnits.map(u => ({ ...u })),
    placedItems: placedItems.map(i => ({ ...i })),
  };
}

function applyWorkspaceSnapshot(snap, msg = 'העיצוב השמור נטען בהצלחה! ✓') {
  if (!snap || typeof snap !== 'object') return;
  selectFurnitureObject(null);
  if (snap.prefs && typeof snap.prefs === 'object') {
    if (snap.prefs.palette) state.palette = snap.prefs.palette;
    if (snap.prefs.dimensions !== undefined) state.dimensions = Boolean(snap.prefs.dimensions);
    if (snap.prefs.cutaway !== undefined) state.cutaway = Boolean(snap.prefs.cutaway);
    if (snap.prefs.furnished !== undefined) state.furnished = Boolean(snap.prefs.furnished);
    if (snap.prefs.livingFurnished !== undefined) state.livingFurnished = Boolean(snap.prefs.livingFurnished);
    if (snap.prefs.diningFurnished !== undefined) state.diningFurnished = Boolean(snap.prefs.diningFurnished);
    state.kitchenLayout = snap.prefs.kitchenLayout || (Array.isArray(snap.kitchenUnits) ? 'custom' : state.kitchenLayout);
    if (snap.prefs.livingLayout) state.livingLayout = snap.prefs.livingLayout;
    if (snap.prefs.speakers) state.speakers = snap.prefs.speakers;
    if (snap.prefs.bgColor) setBackgroundColor(snap.prefs.bgColor);
    if (snap.prefs.scope) state.scope = snap.prefs.scope;
    if (snap.prefs.cutawayHeight !== undefined) {
      state.cutawayHeight = Number(snap.prefs.cutawayHeight);
      home.setCutawayHeight(state.cutawayHeight);
    }
    if (snap.prefs.wallColor) {
      state.wallColor = snap.prefs.wallColor;
      home.setWallColor(state.wallColor);
    }
    if (snap.prefs.floorColor) {
      state.floorColor = snap.prefs.floorColor;
      home.setFloorColor(state.floorColor);
    }
    if (snap.prefs.tvSize) state.tvSize = Number(snap.prefs.tvSize);
    if (snap.prefs.diningDiameter) state.diningDiameter = Number(snap.prefs.diningDiameter);
    if (snap.prefs.diningChairs) state.diningChairs = Number(snap.prefs.diningChairs);
    if (snap.prefs.diningColor) state.diningColor = snap.prefs.diningColor;
    if (snap.prefs.diningHeight) state.diningHeight = Number(snap.prefs.diningHeight);
    if (snap.prefs.interiorWarmth !== undefined) state.interiorWarmth = Number(snap.prefs.interiorWarmth);
    if (snap.prefs.sunlightIntensity !== undefined) {
      state.sunlightIntensity = Number(snap.prefs.sunlightIntensity);
      sunlight.intensity = state.sunlightIntensity;
    }
    if (snap.prefs.autoSnap !== undefined) state.autoSnap = Boolean(snap.prefs.autoSnap);
    if (snap.prefs.perfMode !== undefined) state.perfMode = Boolean(snap.prefs.perfMode);
    if (Array.isArray(snap.prefs.hiddenLivingItems)) {
      state.hiddenLivingItems = [...snap.prefs.hiddenLivingItems];
    } else {
      state.hiddenLivingItems = [];
    }
  }
  for (const k in customFurniturePositions) delete customFurniturePositions[k];
  if (snap.livingPositions && typeof snap.livingPositions === 'object') {
    Object.assign(customFurniturePositions, snap.livingPositions);
  }
  saveLivingPositions();

  if (Array.isArray(snap.kitchenUnits)) {
    for (const mesh of kitchenMeshes.values()) kitchenFurniture.remove(mesh);
    kitchenMeshes.clear();
    kitchenUnits = snap.kitchenUnits.map(u => ({ ...u }));
    for (const rec of kitchenUnits) spawnKitchenUnitMesh(rec);
    saveKitchenUnits();
  }

  if (Array.isArray(snap.placedItems)) {
    for (const mesh of placedMeshes.values()) placedRoot.remove(mesh);
    placedMeshes.clear();
    placedItems = snap.placedItems.map(i => ({ ...i }));
    for (const rec of placedItems) spawnPlacedMesh(rec);
    savePlacedItems();
  }

  syncControlsWithState();
  setPalette(state.palette);
  updateScope();
  refreshPlan();
  markAutosaved(msg, true);
}

// Anonymous cloud save (no login): a random device id stored locally,
// designs sync to a Cloudflare Worker + KV under that id.
const CLOUD_API = 'https://olga-designs.ronen009.workers.dev';
function cloudId() {
  let id = localStorage.getItem('apartment-cloud-id-v1');
  if (!id) {
    id = (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now() + '-' + Math.random().toString(36).slice(2));
    try { localStorage.setItem('apartment-cloud-id-v1', id); } catch {}
  }
  return id;
}
async function cloudSave(snap) {
  const res = await fetch(`${CLOUD_API}/?id=${encodeURIComponent(cloudId())}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(snap),
  });
  if (!res.ok) throw new Error('cloud save failed');
}
async function cloudLoad() {
  const res = await fetch(`${CLOUD_API}/?id=${encodeURIComponent(cloudId())}`);
  if (!res.ok) return null;
  return res.json();
}

const quickSaveBtn = document.querySelector('#quick-save-btn');
if (quickSaveBtn) {
  quickSaveBtn.addEventListener('click', () => {
    const snap = getWorkspaceSnapshot();
    try {
      localStorage.setItem('apartment-manual-save-v1', JSON.stringify(snap));
    } catch {}
    savePreferences();
    saveLivingPositions();
    saveKitchenUnits();
    savePlacedItems();
    markAutosaved('העיצוב נשמר בדפדפן, מעלה לענן…', true);
    cloudSave(snap)
      .then(() => markAutosaved('העיצוב נשמר בענן ✓', true))
      .catch(() => markAutosaved('נשמר בדפדפן בלבד (אין חיבור לענן)', true));
  });
}

const quickLoadBtn = document.querySelector('#quick-load-btn');
if (quickLoadBtn) {
  quickLoadBtn.addEventListener('click', async () => {
    try {
      const cloud = await cloudLoad().catch(() => null);
      if (cloud && typeof cloud === 'object') {
        applyWorkspaceSnapshot(cloud, 'העיצוב נטען מהענן ✓');
        return;
      }
      const manualRaw = JSON.parse(localStorage.getItem('apartment-manual-save-v1') || 'null');
      if (manualRaw && typeof manualRaw === 'object') {
        applyWorkspaceSnapshot(manualRaw, 'השמירה האחרונה נטענה בהצלחה! ✓');
        return;
      }
      const slots = loadSavedSlots();
      if (slots.length > 0 && slots[0]?.data) {
        applyWorkspaceSnapshot(slots[0].data, `נטענה גרסה: ${slots[0].name} ✓`);
        return;
      }
      markAutosaved('אין עדיין שמירה ידנית — לחץ על "💾 שמור עיצוב" תחילה', true);
    } catch {
      markAutosaved('שגיאה בטעינת השמירה ✕', true);
    }
  });
}

function loadSavedSlots() {
  try {
    const raw = JSON.parse(localStorage.getItem('apartment-saved-slots-v1') || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveSlotsList(slots) {
  try {
    localStorage.setItem('apartment-saved-slots-v1', JSON.stringify(slots));
  } catch {}
}

function renderSavedSlots() {
  const listEl = document.querySelector('#saved-slots-list');
  if (!listEl) return;
  const slots = loadSavedSlots();
  if (slots.length === 0) {
    listEl.innerHTML = `<div style="font-size:10px;color:#7a8476;text-align:center;padding:4px 0">אין עדיין גרסאות שמורות בשם — כל שינוי נשמר אוטומטית</div>`;
    return;
  }
  listEl.innerHTML = slots.map(slot => `
    <div class="saved-slot-item" data-slot-id="${slot.id}">
      <div class="saved-slot-info">
        <b>${slot.name}</b>
        <small>${slot.dateLabel || ''}</small>
      </div>
      <div class="saved-slot-btns">
        <button type="button" class="tiny-btn" data-load-slot="${slot.id}" title="טען גרסה זו">טען</button>
        <button type="button" class="tiny-btn danger-btn" data-del-slot="${slot.id}" title="מחק גרסה זו">✕</button>
      </div>
    </div>
  `).join('');

  listEl.querySelectorAll('[data-load-slot]').forEach(btn => {
    btn.addEventListener('click', () => {
      const slot = loadSavedSlots().find(s => s.id === btn.dataset.loadSlot);
      if (slot?.data) applyWorkspaceSnapshot(slot.data, `נטענה גרסה: ${slot.name} ✓`);
    });
  });
  listEl.querySelectorAll('[data-del-slot]').forEach(btn => {
    btn.addEventListener('click', () => {
      const next = loadSavedSlots().filter(s => s.id !== btn.dataset.delSlot);
      saveSlotsList(next);
      renderSavedSlots();

const shareBtn = document.querySelector('#share-link-btn');
if (shareBtn) {
  shareBtn.addEventListener('click', async () => {
    const encoded = encodeShareState(getWorkspaceSnapshot());
    if (encoded.length > 60000) {
      markAutosaved('העיצוב גדול מדי לקישור שיתוף — השתמש בשמירה לקובץ', true);
      return;
    }
    const url = `${location.origin}${location.pathname}#design=${encoded}`;
    try {
      await navigator.clipboard.writeText(url);
      markAutosaved('קישור השיתוף הועתק 🔗', true);
    } catch {
      location.hash = `design=${encoded}`;
      markAutosaved('הקישור נמצא בשורת הכתובת — העתק אותו ידנית', true);
    }
  });
}

const perfEl = document.querySelector('#perf-mode');
function applyPerfMode() {
  renderer.setPixelRatio(state.perfMode ? 1 : idlePixelRatio());
  sunlight.castShadow = false;
  home.setLabels(state.dimensions && !state.perfMode);
  resize();
  requestRender(true, 250);
}
if (perfEl) {
  perfEl.checked = Boolean(state.perfMode);
  perfEl.addEventListener('change', event => {
    state.perfMode = event.target.checked;
    savePreferences();
    applyPerfMode();
  });
}
    });
  });
}

const saveSlotBtn = document.querySelector('#save-slot-btn');
const slotNameInput = document.querySelector('#slot-name-input');
if (saveSlotBtn) {
  saveSlotBtn.addEventListener('click', () => {
    const slots = loadSavedSlots();
    const rawName = slotNameInput?.value.trim() || `עיצוב שמור #${slots.length + 1}`;
    const now = new Date();
    const dateLabel = `${now.toLocaleDateString('he-IL')} · ${now.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}`;
    slots.unshift({
      id: `slot-${Date.now()}`,
      name: rawName,
      dateLabel,
      data: getWorkspaceSnapshot(),
    });
    saveSlotsList(slots.slice(0, 20));
    if (slotNameInput) slotNameInput.value = '';
    renderSavedSlots();
    markAutosaved(`נשמרה גרסה: "${rawName}" ✓`);
  });
}
if (slotNameInput) {
  slotNameInput.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      saveSlotBtn?.click();
    }
  });
}

const backupExportBtn = document.querySelector('#backup-export-btn');
if (backupExportBtn) {
  backupExportBtn.addEventListener('click', () => {
    const snap = getWorkspaceSnapshot();
    download(
      new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' }),
      `my-apartment-design-${new Date().toISOString().slice(0, 10)}.json`,
    );
    markAutosaved('קובץ הגיבוי הורד למחשב ✓');
  });
}

const backupImportInput = document.querySelector('#backup-import-input');
const backupImportBtn = document.querySelector('#backup-import-btn');
if (backupImportBtn && backupImportInput) {
  backupImportBtn.addEventListener('click', () => backupImportInput.click());
}
if (backupImportInput) {
  backupImportInput.addEventListener('change', async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const snap = parsed.data || parsed;
      try { localStorage.setItem('apartment-manual-save-v1', JSON.stringify(snap)); } catch {}
      applyWorkspaceSnapshot(snap, 'העיצוב נטען מהקובץ בהצלחה ✓');
    } catch (err) {
      console.error('Failed to import design backup:', err);
      markAutosaved('שגיאה בטעינת הקובץ ✕', true);
    } finally {
      backupImportInput.value = '';
    }
  });
}

const resetAllStorageBtn = document.querySelector('#reset-all-storage-btn');
if (resetAllStorageBtn) {
  resetAllStorageBtn.addEventListener('click', () => {
    selectFurnitureObject(null);
    for (const k in customFurniturePositions) delete customFurniturePositions[k];
    saveLivingPositions();
    for (const mesh of placedMeshes.values()) placedRoot.remove(mesh);
    placedMeshes.clear();
    placedItems = [];
    savePlacedItems();
    try { localStorage.removeItem('kitchen-units-v1'); } catch {}
    state.palette = 'colorful';
    state.kitchenLayout = DEFAULT_KITCHEN_LAYOUT;
    state.livingLayout = 'west-sofa';
    state.speakers = 'stereo';
    state.furnished = true;
    state.livingFurnished = true;
    state.diningFurnished = true;
    state.cutawayHeight = 115;
    home.setCutawayHeight(115);
    state.wallColor = '#deded2';
    home.setWallColor('#deded2');
    state.floorColor = DEFAULT_FLOOR_COLOR;
    home.setFloorColor(DEFAULT_FLOOR_COLOR);
    floorMat.color.set(DEFAULT_FLOOR_COLOR);
    state.tvSize = 55;
    state.diningDiameter = 115;
    state.diningChairs = 4;
    state.diningColor = null;
    state.diningHeight = 75;
    state.interiorWarmth = 100;
    state.sunlightIntensity = 2.3;
    sunlight.intensity = 2.3;
    state.hiddenLivingItems = [];
    initKitchenUnits(true);
    syncControlsWithState();
    setPalette('colorful');
    updateScope();
    refreshPlan();
    markAutosaved('כל הדירה והמטבח אופסו לברירת מחדל ✓');
  });
}

renderSavedSlots();

document.querySelectorAll('[data-view]').forEach(button => {
  button.addEventListener('click', () => {
    setView(button.dataset.view);
    $('#room-focus').value = state.scope === 'kitchen' ? 'kitchen' : '';
  });
});
$('#dimensions').addEventListener('change', event => {
  state.dimensions = event.target.checked;
  savePreferences();
  updateScope();
  refreshPlan();
});
$('#cutaway').addEventListener('change', event => {
  state.cutaway = event.target.checked;
  savePreferences();
  updateScope();
});
$('#furnished').addEventListener('change', event => {
  state.furnished = event.target.checked;
  savePreferences();
  updateScope();
  refreshPlan();
});
const livingCheck = document.querySelector('#living-furnished');
if (livingCheck) {
  livingCheck.addEventListener('change', event => {
    state.livingFurnished = event.target.checked;
    savePreferences();
    updateScope();
    refreshPlan();
  });
}
const diningCheck = document.querySelector('#dining-furnished');
if (diningCheck) {
  diningCheck.addEventListener('change', event => {
    state.diningFurnished = event.target.checked;
    savePreferences();
    updateScope();
    refreshPlan();
  });
}
$('#reset').addEventListener('click', () => {
  $('#room-focus').value = state.scope === 'apartment' ? '' : 'kitchen';
  setView('perspective');
});
$('#rotate').addEventListener('click', () => {
  controls.autoRotate = !controls.autoRotate;
  $('#rotate').setAttribute('aria-pressed', String(controls.autoRotate));
});
for (const [id, factor] of [['#zoom-in', 0.85], ['#zoom-out', 1.18]]) {
  $(id).addEventListener('click', () => {
    if (camera.isOrthographicCamera) {
      camera.zoom = THREE.MathUtils.clamp(camera.zoom / factor, 0.5, 8);
      camera.updateProjectionMatrix();
      return;
    }
    const offset = camera.position.clone().sub(controls.target);
    offset.setLength(THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance));
    camera.position.copy(controls.target).add(offset);
    controls.update();
  });
}
function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
$('#export').addEventListener('click', () => {
  if (state.view === 'plan') {
    download(new Blob([currentPlan()], { type: 'image/svg+xml' }), `${state.scope}-plan.svg`);
    return;
  }
  renderer.render(scene, camera);
  renderer.domElement.toBlob(blob => {
    if (blob) download(blob, `${state.scope}-${state.palette}.png`);
    else {
      console.error('Kitchen snapshot encoding returned no image.');
      $('#error').hidden = false;
      $('#error').textContent = 'שמירת התמונה נכשלה. נסה שוב או שמור את תוכנית המידות.';
    }
  });
});
$('#export-data').addEventListener('click', () => {
  const snap = getWorkspaceSnapshot();
  download(new Blob([JSON.stringify({
    format: 'apartment-drawing-model-v1',
    units: 'cm',
    coordinates: 'x right and z up on drawing; world [x,y,z]=[drawing.x,height,-drawing.z]',
    apartment, rooms, walls, kitchen: L,
    ...snap,
  }, null, 2)], { type: 'application/json' }), 'apartment-model.json');
});
$('#export-model').addEventListener('click', async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const root = new THREE.Group();
    root.name = 'apartment-in-metres';
    root.scale.setScalar(0.01);
    const structure = home.root.clone(true);
    structure.visible = true;
    structure.getObjectByName('room-labels').removeFromParent();
    structure.getObjectByName('walls-cutaway').removeFromParent();
    structure.getObjectByName('walls-full').visible = true;
    root.add(structure);
    if (state.furnished) {
      const furnitureRoot = new THREE.Group();
      furnitureRoot.name = 'kitchen-in-drawing-coordinates';
      furnitureRoot.scale.z = -1;
      const furniture = kitchenFurniture.clone(true);
      furniture.visible = true;
      furnitureRoot.add(furniture);
      root.add(furnitureRoot);
    }
    if (state.livingFurnished && living) {
      const livingFurniture = living.root.clone(true);
      livingFurniture.visible = true;
      root.add(livingFurniture);
    }
    if (placedRoot.children.length > 0) {
      const customPlaced = placedRoot.clone(true);
      customPlaced.visible = true;
      root.add(customPlaced);
    }
    const result = await new GLTFExporter().parseAsync(root, { binary: true, onlyVisible: false });
    if (!(result instanceof ArrayBuffer)) throw new Error('GLB exporter returned an unexpected result');
    download(new Blob([result], { type: 'model/gltf-binary' }), 'apartment-model.glb');
    $('#error').hidden = true;
  } catch (error) {
    console.error('Unable to export the apartment model:', error);
    $('#error').hidden = false;
    $('#error').textContent = 'שמירת מודל התלת־ממד נכשלה. אפשר לנסות שוב; פרטים מופיעים במסוף הדפדפן.';
  } finally {
    button.disabled = false;
  }
});
renderer.domElement.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  $('#error').hidden = false;
  $('#error').textContent = 'תצוגת התלת־ממד הופסקה. אפשר להמשיך בתוכנית המידות או לרענן את הדף.';
});
renderer.domElement.addEventListener('webglcontextrestored', () => { $('#error').hidden = true; });

function resize() {
  const { width, height } = host.getBoundingClientRect();
  if (width < 1 || height < 1) return;
  perspectiveCamera.aspect = width / height;
  const extent = state.scope === 'apartment' ? 850 : 360;
  const aspect = width / height;
  topCamera.left = -extent * Math.max(1, aspect);
  topCamera.right = -topCamera.left;
  topCamera.top = extent * Math.max(1, 1 / aspect);
  topCamera.bottom = -topCamera.top;
  if (state.view === 'perspective' || state.view === 'interior') {
    const targetAspect = state.view === 'interior' ? 1.2 : 0.95;
    const nextFitScale = Math.max(1, targetAspect / perspectiveCamera.aspect);
    camera.position.sub(controls.target).multiplyScalar(nextFitScale / fitScale).add(controls.target);
    fitScale = nextFitScale;
  }
  perspectiveCamera.updateProjectionMatrix();
  topCamera.updateProjectionMatrix();
  renderer.setSize(width, height);
  requestRender(false, 150);
}
new ResizeObserver(resize).observe(host);
syncControlsWithState();
setPalette(state.palette);
setBackgroundColor(state.bgColor);
setTransformMode('translate');
setView('perspective');
resize();
if (state.perfMode) applyPerfMode();
requestRender(true, 300);
renderer.render(scene, camera);
$('#loading').hidden = true;

if (location.hash.startsWith('#design=')) {
  const shared = decodeShareState(location.hash.slice('#design='.length));
  if (shared) {
    applyWorkspaceSnapshot(shared, 'העיצוב נטען מקישור השיתוף 🔗');
  } else {
    markAutosaved('קישור השיתוף לא תקין ✕', true);
  }
  history.replaceState(null, '', location.pathname + location.search);
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && state.view !== 'plan') requestRender(true, 200);
});

const arrowVecA = new THREE.Vector3();
const arrowVecB = new THREE.Vector3();
const arrowOffset = new THREE.Vector3(0, 0, -100);
let previous = performance.now();
renderer.setAnimationLoop(now => {
  const delta = Math.min((now - previous) / 1000, 0.1);
  previous = now;
  if (state.view === 'plan' || document.hidden) return;
  if (!needsRender && now > renderUntil && !controls.autoRotate) return;
  needsRender = false;
  controls.update(delta);
  // Remove exterior-facing walls for an architectural cutaway while orbiting.
  rightWall.visible = camera.position.x < 380;
  leftWall.visible = camera.position.x > 0;
  backWall.visible = camera.position.z < 0;
  dimensions.visible = state.dimensions && !state.perfMode && !interacting && state.scope === 'kitchen';
  const arrowStart = arrowVecA.copy(controls.target).project(camera);
  const arrowEnd = arrowVecB.copy(controls.target).add(arrowOffset).project(camera);
  const angle = Math.atan2((arrowEnd.x - arrowStart.x) * perspectiveCamera.aspect, arrowEnd.y - arrowStart.y);
  $('#orientation-arrow').style.transform = `rotate(${angle}rad)`;
  renderer.render(scene, camera);
});

export function getState() {
  const project = (x, z, height = 0) => {
    const projected = new THREE.Vector3(...planToWorld(x, z, height)).project(camera);
    return { x: projected.x, y: projected.y };
  };
  return {
    ...state,
    layout: L,
    clearances: clearances(),
    hobPosition: hob.position.toArray(),
    hobWorldPosition: hob.getWorldPosition(new THREE.Vector3()).toArray(),
    expectedHobWorldPosition: planToWorld(L.hob.x, L.hob.z, 92.4),
    structure: home.stats,
    structureVisibility: {
      full: home.root.getObjectByName('walls-full').visible,
      cutaway: home.root.getObjectByName('walls-cutaway').visible,
      labels: home.root.getObjectByName('room-labels').visible,
      kitchen: kitchenFurniture.visible,
    },
    cameraType: camera.type,
    cameraPosition: camera.position.toArray(),
    cameraTarget: controls.target.toArray(),
    cameraZoom: camera.zoom,
    projections: {
      window: project(400.5, L.window.z + L.window.width / 2, 100),
      hob: project(L.hob.x, L.hob.z, 92.4),
      balcony: project(-143, 1090),
      bedroom3: project(-338, 753),
      bedroom1: project(802, 723),
    },
    autoRotate: controls.autoRotate,
    cameraDistance: camera.position.distanceTo(controls.target),
    sceneObjects: scene.children.length,
    triangles: renderer.info.render.triangles,
  };
}

const cloudCodeBtn = document.querySelector('#cloud-code-btn');
if (cloudCodeBtn) {
  cloudCodeBtn.addEventListener('click', () => {
    const current = cloudId();
    const entered = prompt('קוד השחזור שלך (שמור אותו). כדי לשחזר בטלפון אחר, הדבק כאן קוד קיים:', current);
    if (entered && entered.trim() && entered.trim() !== current) {
      try { localStorage.setItem('apartment-cloud-id-v1', entered.trim()); } catch {}
      markAutosaved('הקוד עודכן — לחץ "טען שמירה" כדי למשוך את העיצוב מהענן', true);
    }
  });
}
