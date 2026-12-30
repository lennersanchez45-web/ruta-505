import { alignments } from './survey.js';

export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const mix = (a, b, t) => a + (b - a) * t;
export function smooth(x, min, max) {
  const t = clamp((x - min) / (max - min), 0, 1);
  return t * t * (3 - 2 * t);
}

// Elevation in metres from Open-Meteo's DEM. `road` is evenly spaced along the
// alignment; `sides` holds [left, right] at 260 m from it, at every other road sample.
const elevation = {
  granada: {
    road: [79,88,94,104,109,127,131,133,149,161,181,190,207,249,260,266,268,279,280,295,289,288,283,278,271,268,272,277,288,302,301,314,323,326,335,341,346,348,352,359,376,403,422,443,462,479,507,508,517],
    sides: [77,82,92,94,103,112,122,138,153,151,174,180,247,216,349,294,284,303,292,285,297,289,282,282,273,276,264,273,290,292,294,309,309,324,333,339,336,353,351,357,372,385,417,420,472,446,488,504,511,528],
  },
  esteli: {
    road: [910,898,889,869,861,856,856,852,842,847,805,770,731,732,647,638,649,674,641,658,630,609,628,612,600,598,621,618,617,633,597,581,592,597,621,599,592,577,577,572,560,561,556,558,545,561,558,574,552],
    sides: [933,912,912,879,866,856,858,857,864,845,823,774,815,682,684,633,752,614,678,611,694,628,676,604,667,596,672,595,688,575,703,571,612,567,695,565,609,564,595,579,562,551,567,547,564,545,606,544,558,548],
  },
  matagalpa: {
    road: [834,882,880,901,923,952,964,1013,1070,1103,1151,1190,1228,1269,1281,1264,1285,1276,1215,1174,1151,1128,1133,1091,1050,1037,964],
    sides: [822,816,949,843,887,933,952,1022,1024,1095,1212,1114,1374,1134,1406,1204,1414,1274,1312,1204,1172,1086,1098,1055,1025,997,927,975],
  },
};

const configs = {
  apoyo: {
    survey: 'granada', title: 'Granada–Catarina', from: 'Granada', to: 'Catarina', mass: 32500, biome: 'tropical',
    landmark: { name: 'Mombacho', at: [-85.968, 11.826], height: 1344 },
    sectors: [
      ['Salida de Granada', -85.9659, 11.9204], ['Llano de Granada', -85.9784, 11.9094], ['Faldas del Mombacho', -85.9954, 11.8905],
      ['Bajada al empalme', -86.0070, 11.8652], ['Empalme de Nandaime', -86.0196, 11.8532], ['Recta a Diriomo', -86.0285, 11.8573],
      ['Diriomo', -86.0467, 11.8778], ['Diriá', -86.0550, 11.8816], ['Meseta de los Pueblos', -86.0604, 11.8906],
      ['San Juan de Oriente', -86.0701, 11.9048], ['Catarina', -86.0734, 11.9086],
    ],
    towns: [[-85.9659, 11.9204, 520, 1], [-86.0204, 11.8525, 180, .55], [-86.0500, 11.8797, 720, 1], [-86.0566, 11.8832, 430, .9],
      [-86.0634, 11.8946, 220, .45], [-86.0734, 11.9086, 1250, 1]],
    churches: [[-86.0505, 11.8799], [-86.0573, 11.8841], [-86.0726, 11.9068]], lagoon: 1700,
  },
  cucamonga: {
    survey: 'esteli', title: 'Estelí–Condega por La Cucamonga', from: 'Estelí', to: 'Condega', mass: 38000, biome: 'dry',
    sectors: [
      ['Salida norte de Estelí', -86.3780, 13.2308], ['Panamericana · UCATSE', -86.3731, 13.2475], ['La Cucamonga · km 167', -86.3669, 13.2492],
      ['Curvas del km 168', -86.3544, 13.2526], ['Barranco · km 169', -86.3541, 13.2605], ['Ladera · km 170', -86.3560, 13.2695],
      ['Pie de la cuesta · km 171', -86.3509, 13.2772], ['Valle del río Estelí', -86.3464, 13.2891], ['Curvas del valle', -86.3488, 13.3059],
      ['Lomas de Condega', -86.3637, 13.3194], ['Llano de Condega', -86.3738, 13.3332], ['Condega', -86.3964, 13.3479],
    ],
    towns: [[-86.3780, 13.2308, 460, .75], [-86.3727, 13.2453, 160, .5], [-86.3457, 13.2863, 260, .35], [-86.3550, 13.3141, 230, .4],
      [-86.3757, 13.3333, 240, .4], [-86.3990, 13.3554, 1100, 1]],
    churches: [[-86.3986, 13.3545]],
  },
  matagalpa: {
    survey: 'matagalpa', title: 'Matagalpa–Selva Negra', from: 'Matagalpa', to: 'Ruta a Jinotega', mass: 27500, biome: 'cloud',
    sectors: [
      ['Matagalpa', -85.9202, 12.9435], ['Subida del café', -85.9199, 12.9606], ['Curvas del cafetal', -85.9205, 12.9742],
      ['Bosque nuboso', -85.9213, 12.9850], ['Alto de Selva Negra', -85.9209, 12.9938], ['Carretera vieja a Jinotega', -85.9268, 12.9955],
      ['Fincas de flores', -85.9354, 12.9951], ['Beneficio de café', -85.9476, 12.9989],
    ],
    towns: [[-85.9202, 12.9435, 420, .9], [-85.9196, 12.9593, 150, .35], [-85.9220, 12.9776, 170, .4], [-85.9222, 12.9942, 190, .4],
      [-85.9355, 12.9951, 220, .5], [-85.9490, 12.9994, 330, .55]],
    churches: [],
  },
};

const STEP = 4;
function gaussian(values, sigma) {
  const reach = Math.ceil(sigma * 2.6), weights = [];
  for (let i = -reach; i <= reach; i++) weights.push(Math.exp(-.5 * (i / sigma) ** 2));
  const total = weights.reduce((a, b) => a + b, 0);
  return values.map((_, i) => {
    let sum = 0;
    for (let k = -reach; k <= reach; k++) sum += weights[k + reach] * values[clamp(i + k, 0, values.length - 1)];
    return sum / total;
  });
}
function sampleAt(values, position) {
  const p = clamp(position, 0, values.length - 1.0001), i = Math.floor(p);
  return mix(values[i], values[i + 1], p - i);
}

function build(id) {
  const config = configs[id], points = alignments[config.survey], heights = elevation[config.survey];
  const metresX = 111320 * Math.cos(points[0][1] * Math.PI / 180), metresY = 110950;
  const flat = points.map(([lon, lat]) => [lon * metresX, lat * metresY]);
  const lengths = [0];
  for (let i = 1; i < flat.length; i++) lengths[i] = lengths[i - 1] + Math.hypot(flat[i][0] - flat[i - 1][0], flat[i][1] - flat[i - 1][1]);
  const total = lengths.at(-1), count = Math.floor(total / STEP);

  let heading = [], cursor = 1, turns = 0, last;
  for (let i = 0; i <= count; i++) {
    while (cursor < flat.length - 1 && lengths[cursor] < i * STEP) cursor++;
    let angle = Math.atan2(flat[cursor][0] - flat[cursor - 1][0], flat[cursor][1] - flat[cursor - 1][1]);
    if (last !== undefined) {
      if (angle + turns - last > Math.PI) turns -= Math.PI * 2;
      if (angle + turns - last < -Math.PI) turns += Math.PI * 2;
    }
    last = angle + turns;
    heading.push(last);
  }
  heading = gaussian(heading, 5);
  // Minor geometry repair keeps the sampled corners within a semitrailer's turning circle.
  for (let pass = 0; pass < 260; pass++) {
    let changed = false;
    const next = heading.slice();
    for (let i = 1; i < heading.length - 1; i++) {
      if (Math.abs(heading[i + 1] - heading[i - 1]) <= STEP * 2 / 42) continue;
      changed = true;
      for (let k = Math.max(1, i - 3); k <= Math.min(heading.length - 2, i + 3); k++) next[k] = (heading[k - 1] + heading[k] * 2 + heading[k + 1]) / 4;
    }
    heading = next;
    if (!changed) break;
  }
  // The world unfolds slow changes of bearing; local curves and road length stay real.
  const drift = gaussian(heading, 105);
  const local = heading.map((value, i) => { const d = value - drift[i]; return .98 * Math.tanh(d / .98); });

  const easts = [flat[0][0]], norths = [flat[0][1]], stations = [0], offsets = [0];
  for (let i = 1; i <= count; i++) {
    easts[i] = easts[i - 1] + Math.sin(heading[i]) * STEP;
    norths[i] = norths[i - 1] + Math.cos(heading[i]) * STEP;
    stations[i] = stations[i - 1] + Math.cos(local[i]) * STEP;
    offsets[i] = offsets[i - 1] + Math.sin(local[i]) * STEP;
  }
  const base = Math.min(...heights.road) - 14;
  let profile = Array.from({ length: count + 1 }, (_, i) => sampleAt(heights.road, i / count * (heights.road.length - 1)) - base);
  profile = gaussian(profile, 70);
  for (let i = 1; i <= count; i++) profile[i] = clamp(profile[i], profile[i - 1] - STEP * .083, profile[i - 1] + STEP * .083);
  profile = gaussian(profile, 12);

  // Everything the game asks for per frame is a table per metre of world station.
  const size = Math.floor(stations.at(-1));
  const table = { center: new Float64Array(size + 2), grade: new Float64Array(size + 2), arc: new Float64Array(size + 2), turn: new Float64Array(size + 2) };
  cursor = 1;
  for (let s = 0; s <= size + 1; s++) {
    while (cursor < count && stations[cursor] < s) cursor++;
    const t = (s - stations[cursor - 1]) / (stations[cursor] - stations[cursor - 1]);
    table.center[s] = mix(offsets[cursor - 1], offsets[cursor], t);
    table.grade[s] = mix(profile[cursor - 1], profile[cursor], t);
    table.arc[s] = (cursor - 1 + t) * STEP;
    table.turn[s] = mix(drift[cursor - 1], drift[cursor], t);
  }
  for (const key of ['center', 'grade']) table[key] = Float64Array.from(gaussian(Array.from(table[key]), 2.4));
  const lookup = (values, s) => {
    if (s <= 0) return values[0] + s * (values[4] - values[0]) / 4;
    if (s >= size) return values[size] + (s - size) * (values[size] - values[size - 4]) / 4;
    const i = Math.floor(s), t = s - i, a = values[Math.max(0, i - 1)], b = values[i], c = values[i + 1], d = values[Math.min(size + 1, i + 2)];
    return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  };
  const center = s => lookup(table.center, s), grade = s => lookup(table.grade, s);
  const direction = s => center(s + .5) - center(s - .5), gradient = s => grade(s + .5) - grade(s - .5);
  const headingAt = s => Math.atan(direction(s));
  const stationOf = ([lon, lat]) => {
    const x = lon * metresX, y = lat * metresY;
    let best = 0, distance = Infinity;
    for (let i = 0; i <= count; i += 2) {
      const d = (easts[i] - x) ** 2 + (norths[i] - y) ** 2;
      if (d < distance) { distance = d; best = i; }
    }
    return stations[best];
  };
  const finish = size - 95;
  const sectors = config.sectors.map(([name, lon, lat]) => ({ name, start: Math.round(stationOf([lon, lat])) }));
  sectors[0].start = 0;
  const towns = config.towns.map(([lon, lat, reach, density]) => ({ s: stationOf([lon, lat]), reach, density }));
  const town = s => towns.reduce((most, t) => Math.max(most, t.density * (1 - smooth(Math.abs(s - t.s), t.reach - 60, t.reach + 40))), 0);
  const churches = config.churches.map(stationOf);
  const bumps = [];
  for (const t of towns) {
    if (t.density < .4) continue;
    for (let s = t.s - t.reach + 150; s < t.s + t.reach - 80; s += 310) if (s > 190 && s < finish - 120) bumps.push(Math.round(s));
  }
  const sideCount = heights.sides.length / 2;
  const side = (s, right) => {
    const p = clamp(lookup(table.arc, s) / total * (heights.road.length - 1) / 2, 0, sideCount - 1.001), i = Math.floor(p);
    const edge = mix(heights.sides[i * 2 + right], heights.sides[i * 2 + 2 + right], smooth(p - i, 0, 1)) - base;
    return clamp(edge - grade(s), -150, 170);
  };
  // Station and signed distance measured square to the road, from a world point.
  const locate = (x, z) => {
    let s = -z, d = 0;
    for (let i = 0; i < 3; i++) {
      const h = headingAt(s), dx = x - center(s), ds = -z - s;
      d = dx * Math.cos(h) - ds * Math.sin(h);
      s += clamp((dx * Math.sin(h) + ds * Math.cos(h)) * Math.cos(h), -30, 30);
    }
    return { s, d };
  };
  const place = (s, d) => {
    const h = headingAt(s);
    return { x: center(s) + d * Math.cos(h), z: -s + d * Math.sin(h), h };
  };
  const lagoon = config.lagoon ? finish - config.lagoon : Infinity;
  const rugged = config.biome === 'tropical' ? .55 : 1;
  const landHeight = (x, s) => {
    const h = headingAt(s), lateral = x - center(s), d = lateral * Math.cos(h), distance = Math.abs(d);
    const station = s + clamp(lateral * Math.sin(h) * Math.cos(h), -24, 24);
    const settled = town(station), depot = d > 0 ? smooth(station, finish - 66, finish - 32) * (1 - smooth(station, finish + 17, finish + 51)) : 0;
    const shoulder = 7.4 + 15 * settled + 16 * depot;
    const rise = side(station, d > 0 ? 1 : 0);
    const away = Math.max(0, distance - shoulder);
    let relief = rise * (Math.min(1, away / 255) * .72 + .28 * smooth(away, 0, 46));
    const wave = 3.1 * Math.sin(x * .031 + s * .043) + 2.3 * Math.cos(x * .057 - s * .028) + .7 * Math.sin(x * .19 + s * .15);
    relief += wave * smooth(away, 2, 45) * rugged;
    relief += smooth(away, 170, 520) * (34 + 46 * Math.sin(s / 210 + x / 190) + 26 * Math.cos(s / 97 - x / 130)) * rugged;
    if (d > 0 && lagoon < Infinity) {
      const basin = smooth(station, lagoon, lagoon + 260) * (1 - smooth(station, finish - 420, finish - 190));
      relief = mix(relief, -4 - 92 * smooth(distance, 24, 190), basin * smooth(distance, 13, 40));
    }
    return grade(station) - .15 - .02 * Math.min(distance, 7) + relief;
  };
  const curvature = s => (headingAt(s + 4) - headingAt(s - 4)) * Math.cos(headingAt(s)) / 8;
  const advisory = s => {
    let sharpest = 0;
    for (let k = -6; k <= 24; k += 6) sharpest = Math.max(sharpest, Math.abs(curvature(s + k)));
    return Math.min(24, Math.sqrt(1.9 / Math.max(.002, sharpest)));
  };
  const distanceAt = s => lookup(table.arc, clamp(s, 0, finish)) - table.arc[0];
  return {
    id, title: config.title, from: config.from, to: config.to, mass: config.mass, biome: config.biome, landmark: config.landmark,
    finish, length: finish + 80, depotEntrance: finish - 48, depotRetry: finish + 29, totalDistance: distanceAt(finish),
    center, grade, direction, gradient, heading: headingAt, curvature, advisory, place, locate, landHeight, town, towns, churches, bumps, sectors,
    lagoonStart: lagoon, distanceAt,
    hasGuardRail: (s, right = true) => s > 60 && s < finish - 80 && town(s) < .25 && side(s, right ? 1 : 0) < -17,
    sectorAt: s => (sectors.findLast(sector => s >= sector.start) ?? sectors[0]).name,
    // Bearing correction from the unfolded world to true north.
    turnAt: s => lookup(table.turn, clamp(s, 0, size)),
    landmarkFrom: s => {
      if (!config.landmark) return null;
      const i = clamp(Math.round(lookup(table.arc, clamp(s, 0, size)) / STEP), 0, count);
      const dx = config.landmark.at[0] * metresX - easts[i], dy = config.landmark.at[1] * metresY - norths[i];
      return { bearing: Math.atan2(dx, dy), distance: Math.hypot(dx, dy), rise: config.landmark.height - base - grade(s) };
    },
  };
}

const built = new Map();
export const routeIds = Object.keys(configs);
export function routeFor(id) {
  const key = configs[id] ? id : 'apoyo';
  if (!built.has(key)) built.set(key, build(key));
  return built.get(key);
}

// Vertical road texture for the suspension: coarse asphalt, patches and town speed bumps.
export function surfaceHeight(route, s, d) {
  const loose = Math.abs(d) > 4.6 && s < route.depotEntrance;
  let height = .0042 * Math.sin(s * .71 + d) + .0028 * Math.sin(s * 1.9 - d * 2) + (loose ? .021 * Math.sin(s * 1.37 + d * 3) + .013 * Math.sin(s * 3.1) : 0);
  const cell = Math.floor(s / 47), chance = Math.sin(cell * 91.7) * 4371.3, pick = chance - Math.floor(chance);
  if (pick > .62) {
    const along = s - (cell * 47 + 23.5), across = d - (pick - .81) * 24;
    height -= .032 * Math.exp(-((along / .75) ** 2) - (across / 1.1) ** 2);
  }
  for (const bump of route.bumps) {
    const gap = Math.abs(s - bump);
    if (gap < 1.3 && Math.abs(d) < 4.7) height += .085 * Math.cos(gap / 1.3 * Math.PI / 2) ** 2;
  }
  return height;
}
