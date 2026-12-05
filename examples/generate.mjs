// Generates the example maps in this folder. They stand in for designers' artwork and follow the
// naming convention in docs/svg-convention.md. Run: node examples/generate.mjs

import { writeFileSync } from 'node:fs';

const W = 1600, H = 1000;
const C = { bg: '#f4f1ea', wall: '#2b2d42', hall: '#ffffff', booth: '#dfe7fd', boothB: '#e3f2df', text: '#2b2d42', amen: '#ffd9a8', core: '#cfd2d8' };
const out = (name, body) => writeFileSync(new URL(name, import.meta.url), `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Helvetica, Arial, sans-serif">
<rect width="${W}" height="${H}" fill="${C.bg}"/>
${body}
</svg>
`);
const label = (x, y, t, size = 18, weight = 600) => `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${C.text}" text-anchor="middle" dominant-baseline="middle">${t}</text>`;

// ---- Level 1: the permanent building ----
const halls = `
<g id="building">
  <rect x="60" y="80" width="1480" height="840" rx="16" fill="${C.hall}" stroke="${C.wall}" stroke-width="6"/>
  <line x1="800" y1="80" x2="800" y2="380" stroke="${C.wall}" stroke-width="4"/>
  <line x1="800" y1="620" x2="800" y2="920" stroke="${C.wall}" stroke-width="4"/>
  ${label(430, 120, 'HALL A', 26, 700)}${label(1170, 120, 'HALL B', 26, 700)}
</g>`;
const permanent = `
<g id="permanent">
  <rect id="hall-A" x="66" y="86" width="728" height="828" fill="none"/>
  <rect id="hall-B" x="806" y="86" width="728" height="828" fill="none"/>
  <rect id="entrance-main" x="740" y="900" width="120" height="40" fill="#2a9d8f"/>${label(800, 960, 'Main entrance', 16)}
  <rect id="entrance-east" x="1520" y="440" width="40" height="120" fill="#2a9d8f"/>
  <rect id="restroom-W1" x="90" y="820" width="90" height="70" fill="${C.amen}"/>${label(135, 855, 'WC', 16)}
  <rect id="restroom-M1" x="190" y="820" width="90" height="70" fill="${C.amen}"/>${label(235, 855, 'WC', 16)}
  <rect id="elevator-E1" x="760" y="420" width="80" height="70" fill="${C.core}"/>${label(800, 455, 'Lift', 14)}
  <rect id="stairs-S1" x="760" y="510" width="80" height="70" fill="${C.core}"/>${label(800, 545, 'Stairs', 14)}
  <rect id="info-desk" x="700" y="780" width="200" height="60" rx="30" fill="#bde0fe"/>${label(800, 810, 'Info', 16)}
  <path id="food-cafe" d="M1320 800 h200 v100 h-320 v-40 h120 z" fill="${C.amen}"/>${label(1400, 860, 'Café', 18)}
</g>`;

out('venue-level-1.svg', halls + permanent);

// ---- Level 1 for one event: booths drawn on top ----
function booths({ drop = [], add = [], shift = {} } = {}) {
  const items = [];
  const grid = (prefix, start, x0, y0, color) => {
    let n = start;
    for (let row = 0; row < 2; row++) for (let col = 0; col < 5; col++) {
      const code = `${prefix}${n++}`;
      if (drop.includes(code)) continue;
      const [dx, dy] = shift[code] ?? [0, 0];
      items.push({ code, x: x0 + col * 130 + dx, y: y0 + row * 170 + dy, w: 110, h: 110, color });
    }
  };
  grid('A', 101, 110, 220, C.booth);
  grid('B', 201, 860, 220, C.boothB);
  for (const a of add) items.push({ ...a, color: C.booth });
  // Booth A101–A110 use the "booth-" prefix; hall B's booths sit in a layer called "areas".
  const a = items.filter(i => i.code.startsWith('A')).map(i =>
    `<rect id="booth-${i.code}" x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" rx="6" fill="${i.color}" stroke="${C.wall}" stroke-width="2"/>${label(i.x + i.w / 2, i.y + i.h / 2, i.code)}`);
  const b = items.filter(i => i.code.startsWith('B')).map(i =>
    `<rect id="${i.code}" x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" rx="6" fill="${i.color}" stroke="${C.wall}" stroke-width="2"/>`);
  const bLabels = items.filter(i => i.code.startsWith('B')).map(i => label(i.x + i.w / 2, i.y + i.h / 2, i.code));
  // An L-shaped lounge, to show labels land inside odd shapes.
  const lounge = `<path id="lounge-partner" d="M110 600 h300 v80 h-180 v140 h-120 z" fill="#f1c0e8" stroke="${C.wall}" stroke-width="2"/>${label(260, 640, 'Partner lounge', 16)}`;
  return `<g id="booths">${a.join('')}${lounge}</g><g id="areas">${b.join('')}</g>${bLabels.join('')}`;
}

out('event-level-1.svg', halls + permanent + booths());
// The same map after a late change: A105 moved, B203 dropped (it had a sponsor), A111 added.
out('event-level-1-revised.svg', halls + permanent + booths({
  drop: ['B203'], shift: { A105: [0, 30] },
  add: [{ code: 'A111', x: 500, y: 600, w: 110, h: 110 }],
}));

// ---- Level 2: meeting rooms ----
const rooms = [];
for (let i = 0; i < 6; i++) {
  const x = 100 + (i % 3) * 460, y = i < 3 ? 120 : 600, code = 200 + i + 1;
  rooms.push(`<rect id="room-${code}" x="${x}" y="${y}" width="420" height="280" fill="${C.hall}" stroke="${C.wall}" stroke-width="4"/>${label(x + 210, y + 140, `Room ${code}`, 24, 700)}`);
}
out('venue-level-2.svg', `
<rect x="60" y="80" width="1480" height="840" rx="16" fill="#eceae4" stroke="${C.wall}" stroke-width="6"/>
${rooms.join('\n')}
<rect id="elevator-E1" x="760" y="420" width="80" height="70" fill="${C.core}"/>${label(800, 455, 'Lift', 14)}
<rect id="stairs-S1" x="760" y="510" width="80" height="70" fill="${C.core}"/>${label(800, 545, 'Stairs', 14)}
<rect id="restroom-W2" x="1380" y="440" width="120" height="120" fill="${C.amen}"/>${label(1440, 500, 'WC', 16)}`);

console.log('Wrote example maps.');
