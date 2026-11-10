// x runs left-to-right along the hob wall; z runs toward the open dining area.
// Plan dimensions are in cm. Appliance centers are scaled from drawing symbols,
// not dimensioned installation coordinates.
export const layout = {
  width: 380,
  leftWall: 333,
  openDepth: 568,
  ceiling: 270,
  baseHeight: 90,
  topHeight: 92,
  back: { x: 0, z: 0, w: 380, d: 60 },
  left: { x: 0, z: 65, w: 65, d: 250 },
  right: { x: 320, z: 60, w: 60, d: 205 },
  hob: { x: 258, z: 30, w: 80, d: 52 },
  sink: { x: 350, z: 165, w: 43, d: 65 },
  window: { z: 7.5, width: 125, height: 150, sill: 95 },
};

export function clearances(model = layout) {
  return {
    betweenRuns: model.right.x - (model.left.x + model.left.w),
    clearDepth: model.leftWall - model.back.d,
  };
}

export function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x &&
    a.z < b.z + b.d && a.z + a.d > b.z;
}

export function planSvg({ dimensions = true, palette = 'sand', furnished = true } = {}) {
  const colors = {
    sand: ['#e5ddd0', '#ad825a', '#f6f1e8'],
    light: ['#f1f0e9', '#c8a276', '#faf9f4'],
    dark: ['#414944', '#896342', '#ded7ca'],
  };
  const [front, wood, stone] = colors[palette] ?? colors.sand;
  const p = layout;
  const y = (z, depth = 0) => p.openDepth - z - depth;
  const rect = (x, z, w, d, fill, extra = '') => `<rect x="${x}" y="${y(z, d)}" width="${w}" height="${d}" fill="${fill}" ${extra}/>`;
  const label = (x, z, text, size = 12) => dimensions ? `<text x="${x}" y="${y(z)}" text-anchor="middle" font-size="${size}">${text}</text>` : '';
  const dim = (x1, z1, x2, z2, text, vertical = false) => {
    const ay = y(z1), by = y(z2);
    return `<g class="dimension" stroke="#537467" fill="#537467" stroke-width="0.9">
      <path d="M${x1},${ay} L${x2},${by}"/>
      <path d="M${x1 - 3},${ay - 3} l6,6 M${x2 - 3},${by - 3} l6,6"/>
      <text stroke="none" x="${(x1 + x2) / 2 + (vertical ? -8 : 0)}" y="${(ay + by) / 2 - 6}" text-anchor="middle" font-size="12"
      ${vertical ? `transform="rotate(-90 ${(x1 + x2) / 2 - 8} ${(ay + by) / 2 - 6})"` : ''}>${text}</text></g>`;
  };
  const dims = dimensions ? [
    dim(0, -27, 380, -27, '380'),
    dim(-30, 0, -30, 333, '333', true),
    dim(412, 0, 412, 568, '568', true),
    dim(65, 287, 320, 287, '255'),
    dim(400, p.window.z, 400, p.window.z + p.window.width, 'חלון 125', true),
  ].join('') : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-56 -28 510 666" role="img" aria-label="תוכנית המטבח בסנטימטרים" font-family="Arial, sans-serif">
  <style>text{fill:#303c35} .cab{stroke:#686457;stroke-width:1} .dimension text{fill:#537467}</style>
  <rect x="-56" y="-28" width="510" height="666" fill="#faf8f3"/>
  ${rect(0, 0, 380, 568, '#f0ece3')}
  <path d="M0,235 L0,568 L380,568 L380,0" stroke="#4e5750" fill="none" stroke-width="6"/>
  <path d="M0,235 L0,0 M0,0 L380,0" stroke="#8e998e" fill="none" stroke-dasharray="5 6"/>
  <g ${furnished ? '' : 'display="none"'} data-furniture="kitchen">
  ${rect(0, 0, 380, 60, stone, 'class="cab"')}
  ${rect(320, 60, 60, 205, stone, 'class="cab"')}
  ${rect(0, 65, 65, 250, front, 'class="cab"')}
  ${rect(1, 185, 70, 100, '#6e7573', 'class="cab" rx="2" data-appliance="fridge"')}
  ${[125, 185, 285].map(z => `<path d="M0,${y(z)} H65" stroke="#686457"/>`).join('')}
  ${label(32.5, 95, 'קפה', 10)}
  ${label(32.5, 155, 'תנורים', 10)}
  ${label(35, 235, 'מקרר 100', 10)}
  ${label(32.5, 300, 'מזווה', 9)}
  ${rect(p.hob.x - 40, p.hob.z - 26, 80, 52, '#242b29', 'rx="2" data-appliance="induction"')}
  ${[[-22, -12], [22, -12], [-22, 12], [22, 12]].map(([x, z]) =>
    `<circle cx="${p.hob.x + x}" cy="${y(p.hob.z + z)}" r="9" fill="none" stroke="#bcc4bf" stroke-width="0.6"/>`).join('')}
  ${rect(328.5, 132.5, 43, 65, '#b5bab4', 'rx="6" stroke="#606b64"')}
  ${rect(320, 205, 60, 60, front, 'class="cab"')}
  ${label(350, 240, 'מדיח', 10)}
  </g>
  <path data-opening="kitchen-window" d="M380,${y(p.window.z)} V${y(p.window.z + p.window.width)}" stroke="#84aeb0" stroke-width="6"/>
  ${label(191, 205, 'מרכז פנוי', 13)}
  ${label(190, 342, 'פתוח לאזור פינת האוכל', 12)}
  ${dims}
  <text x="190" y="625" text-anchor="middle" font-size="11">ס״מ · ללא אי וללא שולחן · לא תוכנית לביצוע</text>
  </svg>`;
}
