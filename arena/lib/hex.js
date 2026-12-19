// The hex map: 37 tiles of radius 3, axial coordinates (q, r).
import { REGIONS } from "./questions/index.js";

export const RADIUS = 3;
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

export const distance = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
export const ring = (t) => distance(t, { q: 0, r: 0 });
export const neighbors = (t) => DIRS.map(([dq, dr]) => ({ q: t.q + dq, r: t.r + dr })).filter((n) => ring(n) <= RADIUS);
export const isAdjacent = (a, b) => distance(a, b) === 1;

const NAMES = [
  "The Crown",
  "Ember Ridge", "Glass Harbor", "Saffron Gate", "Iron Ford", "Lantern Hill", "Cobalt Reach",
  "Willow Bend", "Copper Mesa", "Silent Dunes", "Amber Hollow", "Frost Pass", "Jade Terrace",
  "Salt Marsh", "Thunder Steppe", "Oak Crossing", "Mirror Lake", "Falcon Rock", "Cedar Vale",
  "Ash Plains", "Coral Cove", "Golden Steps", "Raven Wood", "Opal Springs", "Storm Point",
  "Moss Bridge", "Dragon Spine", "Pearl Shore", "Hollow Peak", "Velvet Fields", "North Beacon",
  "Starfall Bay", "Granite Watch", "Sunken Market", "Wind Mill Rise", "Quiet Orchard", "Last Light",
];

function pixelAngle(t) {
  const x = Math.sqrt(3) * (t.q + t.r / 2);
  const y = -1.5 * t.r;
  let deg = (Math.atan2(y, x) * 180) / Math.PI;
  if (deg < 0) deg += 360;
  return deg;
}

// Every tile with its kind, subject and region. Same result on every call.
export function layout() {
  const tiles = [];
  for (let q = -RADIUS; q <= RADIUS; q += 1) {
    for (let r = -RADIUS; r <= RADIUS; r += 1) {
      if (ring({ q, r }) <= RADIUS) tiles.push({ q, r });
    }
  }
  const center = tiles.find((t) => t.q === 0 && t.r === 0);
  center.kind = "capital";
  center.subject = "mixed";
  center.region = "capital";
  const sectors = REGIONS.map(() => []);
  for (const t of tiles) {
    if (t === center) continue;
    // Tiles on a sector edge (30° + k·60°) all go to the same side, so each sector gets 6.
    const s = Math.floor(((pixelAngle(t) + 30 - 0.001 + 360) % 360) / 60);
    t.angle = pixelAngle(t);
    sectors[s].push(t);
  }
  sectors.forEach((list, s) => {
    const region = REGIONS[s];
    list.sort((a, b) => ring(a) - ring(b) || a.angle - b.angle);
    // The fort is the ring-2 tile on the sector's middle line.
    const fort = list.find((t) => ring(t) === 2 && Math.abs(((t.angle - s * 60 + 540) % 360) - 180) < 1);
    list.forEach((t, i) => {
      t.region = region.id;
      t.kind = t === fort ? "fort" : "plain";
      t.subject = region.subjects[i % 2];
    });
  });
  const ordered = tiles.sort((a, b) => ring(a) - ring(b) || (a.angle ?? 0) - (b.angle ?? 0));
  return ordered.map((t, i) => ({ q: t.q, r: t.r, kind: t.kind, subject: t.subject, region: t.region, name: NAMES[i] }));
}

export const POINTS_PER_MINUTE = { capital: 5, fort: 2, plain: 1 };
export const START_DEFENSE = { capital: 450, fort: 300, plain: 0 };
