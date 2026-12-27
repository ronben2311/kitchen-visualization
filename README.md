# Apartment and kitchen visualization

This local, editable **concept model** reconstructs the supplied drawing: the
apartment, balcony, exterior service enclosure, windows and door openings.
The kitchen is furnished as previously designed; all other rooms and the balcony
are empty. There is no island or dining table.

The original PDF is not included in the project or uploaded. Three.js and all
browser assets are served locally.

## Open or restart

When the local preview is running, open <http://127.0.0.1:4177>. If it has
stopped, run:

```powershell
Set-Location C:\source\repos\kitchen-visualization
npm.cmd start
```

The server binds only to localhost. Dependencies are already installed; if the
project is moved or `node_modules` is removed, run `npm.cmd install` first.
An internet connection is needed for installation, not for viewing.

## Furniture editor and performance

- Select a placed item or kitchen unit to edit dimensions, color, and now
  exact numeric position (plan X/Z in cm) and rotation in degrees.
- **Snap to wall** (🧲 הצמד) flushes the selected item to the nearest wall
  face; the auto-snap toggle does this at the end of every drag. Arrow keys
  nudge the selected item 1 cm (Shift = 10 cm).
- Overlapping items (placed furniture and kitchen units) raise a warning in
  the inspector naming the colliding pair.
- Undo/redo for furniture changes: buttons in the save card, or
  Ctrl/Cmd+Z and Ctrl+Shift+Z / Ctrl+Y (last 50 actions).
- **Share link** (🔗) copies a URL whose `#design=` hash contains the whole
  design; opening it loads that design on any device, no account needed.
- Rendering is on-demand and adaptive: while orbiting or dragging, pixel
  ratio drops, shadow-map refreshes pause, and labels hide; full quality
  returns on release. Pixel ratio is also capped by viewport area. The
  **מצב ביצועים** (performance mode) toggle forces low resolution, no
  shadows, and no labels for weaker Windows machines.

## Views and downloads

- Choose the whole apartment or the kitchen, then select an individual room.
- Orbit and zoom the 3D model; the top 3D and 2D plan match the drawing's
  orientation. The arrow shows the top of the original sheet, **not north**.
- From the living area looking toward the kitchen, the kitchen window is on the
  viewer's left; it is on the drawing's right when viewed from above. This is a
  change of viewpoint, not a reflected floor plan.
- Toggle cutaway walls, labels/dimensions, and kitchen furnishings. The rest of
  the apartment has no furniture or bathroom fixtures.
- Download the current view as PNG, or the 2D plan as SVG.
- Download a full-wall `.glb` model for use in a 3D editor. The kitchen is included
  only when its display checkbox is selected. GLB uses **meters** and retains
  named wall sections and floors; it is a mesh model, not parametric BIM.
- Download `.json` for the underlying room, wall, opening, and kitchen data in
  **centimeters**. Both files are produced locally in the browser.

## Room Dimensions (מידות החללים בס"מ)

| חלל / חדר | מידות (רוחב × אורך בס"מ) | מקור המידה בשרטוט | הערות |
| :--- | :--- | :--- | :--- |
| **מטבח** | **380 × 333** | מסומן בשרטוט | רוחב 380 ס"מ, אורך קיר שמאלי 333 ס"מ (פתוח לחלל המגורים) |
| **מרפסת** | **670 × 280** | מסומן בשרטוט | מרפסת שמש ראשית |
| **חדר מגורים (סלון)** | **420 × 585** | מסומן בשרטוט | חלל מגורים מרכזי |
| **ממ״ד** | **306 × 295** | מסומן בשרטוט | כולל חלון ודלת הדף |
| **חדר שינה הורים** | **325 / 445 × 360** | מסומן בשרטוט | כולל נישה מורחבת |
| **רחצת הורים (Ensuite)** | **175 × 203** | מסומן בשרטוט | חדר רחצה צמוד להורים |
| **חדר שינה 1** | **340 × 270** | מסומן בשרטוט | |
| **חדר שינה 2** | **275 × 340** | מסומן בשרטוט | |
| **חדר שינה 3** | **280 × 330** | מסומן בשרטוט | חדר שינה שמאלי |
| **חדר אמבטיה כללי** | **235 × 185** | מסומן בשרטוט | חדר רחצה מרכזי |
| **חדר רחצה אורחים** | **175 × 185** | מסומן בשרטוט | שירותי/רחצת אורחים משמאל לכניסה |
| **מסתור כביסה** | **225 × 140** | מסומן בשרטוט | פתח שירות חיצוני |
| **אזור שירות** | **235 × ≈95** | משוער גרפית (≈) | מעבר שירות פנימי |
| **דלת כניסה ראשית** | **פתח 100** | מסומן בשרטוט | |
| **מעבר / מסדרון חדרים** | **רוחב 95** | מסומן בשרטוט | |

## Accuracy and assumptions

`apartment.js` contains the shared centimeter-based plan coordinates. Drawing
`x` increases to the right, and drawing `z` increases toward the top of the
sheet. The world transform is `[x, height, -z]`. This mapping is used by the
2D and 3D views, avoiding mirror reversal.

Where present, room labels use dimensions printed on the drawing, including
the 670 × 280 cm main balcony. The kitchen's 380 cm width and 333 cm left wall
length are measured; 333 cm is **not** the depth of an enclosed room.

Room positions are reconciled from dimension chains and a scaled reading of
the drawing. In particular, some wall junctions and door/opening positions, the
service area's approximately 95 cm depth, and the entry to the primary bedroom
are inferred and may not be exact. The area beyond the balcony's right rail
is assumed to be an exterior recess without floor; this assumption needs
confirmation. The laundry enclosure is modeled separately.

Wall height 270 cm, balcony railing height 110 cm, the kitchen window sill
height, and some opening heights are assumptions. The hob and sink centers were
estimated from their plan symbols rather than explicit installation coordinates;
the hob width is a design proposal. The kitchen has no table or island.

**This is not a construction or manufacturing plan.** Check all dimensions,
window and door details, structural constraints, services, ventilation, and
appliance clearances with the architect or kitchen designer before work or
ordering.

## Validation

```powershell
npm.cmd test
npm.cmd run check
```

The tests cover coordinate orientation, named dimensions, wall openings,
connectivity to rooms and balcony, and the absence of furniture outside the
kitchen.
