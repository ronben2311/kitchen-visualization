export const kitchenLayouts = {
  classic: {
    name: 'הסידור הקיים',
    description: 'כיריים בקיר האחורי, כיור ליד החלון',
    excluded: [],
    units: {},
  },
  'open-shelves': {
    name: 'מדפים פתוחים',
    description: 'הכיור והכיריים נשארים במקומם',
    excluded: ['k-upper-1', 'k-upper-2', 'k-upper-3', 'k-upper-5'],
    units: {
      'k-open-shelf-low': { x: 60, z: 18, rotY: 0, w: 90, elev: 155 },
      'k-open-shelf-high': { x: 160, z: 18, rotY: 0, w: 90, elev: 155 },
    },
  },
};

export function createKitchenLayout(layoutId, defaults, currentUnits = []) {
  const layout = kitchenLayouts[layoutId] || kitchenLayouts.classic;
  const currentByUid = new Map(currentUnits.map(unit => [unit.uid, unit]));
  const excluded = new Set(layout.excluded);

  return defaults
    .filter(unit => !excluded.has(unit.uid))
    .map(unit => {
      const current = currentByUid.get(unit.uid);
      return {
        ...unit,
        ...current,
        x: unit.x,
        z: unit.z,
        rotY: unit.rotY,
        elev: unit.elev,
        ...layout.units[unit.uid],
        uid: unit.uid,
      };
    });
}
