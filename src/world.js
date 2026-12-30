import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, canvasTexture, cylinder, random, standard } from './shapes.js';
import { clamp, mix, smooth, surfaceHeight } from './routes.js';

const CHUNK = 120, ROAD_EDGE = 4.65;

function grit(seed, base, warmth) {
  const rand = random(seed), n = 256;
  const texture = canvasTexture(n, n, ctx => {
    const data = ctx.createImageData(n, n), bytes = data.data;
    for (let i = 0; i < n * n; i++) {
      const v = base + 24 * (rand() - .5) + (rand() < .13 ? rand() * 26 - 12 : 0);
      bytes.set([v, v - warmth * .5, v - warmth, 255], i * 4);
    }
    ctx.putImageData(data, 0, 0);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
function ribs(kind) {
  const rand = random(kind === 'tile' ? 91 : 47);
  const texture = canvasTexture(256, 512, (c, w, h) => {
    const count = kind === 'tile' ? 30 : 34, pitch = h / count;
    for (let i = 0; i < count; i++) {
      const g = c.createLinearGradient(0, i * pitch, 0, (i + 1) * pitch);
      for (const [stop, v] of kind === 'tile' ? [[0, 82], [.3, 205], [.55, 235], [.85, 140], [1, 70]] : [[0, 150], [.4, 240], [.7, 215], [1, 145]]) g.addColorStop(stop, `rgb(${v},${v},${v})`);
      c.fillStyle = g; c.fillRect(0, i * pitch, w, pitch + 1);
      if (kind === 'tile') for (let x = (i % 2) * 10; x < w; x += 21) { c.fillStyle = `rgba(${40 + rand() * 70},30,20,.45)`; c.fillRect(x, i * pitch, 2.4, pitch); c.fillStyle = `rgba(${rand() * 255},${rand() * 120},60,.12)`; c.fillRect(x, i * pitch, 21, pitch); }
    }
    for (let i = 0; i < 900; i++) { c.fillStyle = ['#6b45221c', '#2c2b2518', '#ffffff18'][i % 3]; c.fillRect(rand() * w, rand() * h, 4 + rand() * 60, 1 + rand() * 5); }
  });
  return texture;
}
function fan(leaves, reach, breadth, base, lift, seed, segments = 12) {
  const pos = [], colors = [], inds = [], rand = random(seed), shade = new THREE.Color();
  for (let f = 0; f < leaves; f++) {
    const angle = f * 2.39996, long = reach * (.78 + rand() * .4), raise = lift * (.7 + rand() * .7);
    const point = (t, side = 0) => {
      const radial = long * t;
      return [Math.cos(angle) * radial - Math.sin(angle) * side, base + raise * Math.sin(t * 2.7) - t * t * lift * 1.2 - Math.abs(side) * .5, Math.sin(angle) * radial + Math.cos(angle) * side];
    };
    for (let i = 0; i < segments; i++) {
      const t = .06 + i * .9 / segments, w = breadth * Math.pow(Math.sin(Math.PI * Math.min(.97, t + .05)), .7) * (.8 + .3 * rand());
      for (const side of [-1, 1]) {
        const v = pos.length / 3;
        pos.push(...point(t), ...point(t + .72 / segments), ...point(t + 1.35 / segments, side * w));
        inds.push(v, v + 1, v + 2);
        shade.setHSL(.225 + rand() * .06, .46 + rand() * .14, .24 + rand() * .17);
        for (let n = 0; n < 3; n++) colors.push(shade.r, shade.g, shade.b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(inds);
  g.computeVertexNormals();
  return g;
}

export function createScenery() {
  const time = { value: 0 };
  const asphalt = standard('#a3a8b1', .82, 0, { map: grit(17, 99, 2) });
  asphalt.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 roadUV;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nroadUV = uv;');
    shader.fragmentShader = `varying vec2 roadUV;
      float patchNoise(vec2 p) { return fract(sin(dot(floor(p), vec2(41.3, 289.1))) * 9173.7); }
      ` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float across = roadUV.x * 4.5, along = roadUV.y * 4.5, roadSide = abs(across);
      vec2 lanes = (vec2(roadSide) - vec2(1.35, 3.10)) * 2.0;
      float rut = max(exp(-lanes.x * lanes.x), exp(-lanes.y * lanes.y));
      float oil = exp(-pow((roadSide - 2.25) * 2.4, 2.));
      float wear = .06 * sin(along * .17 + across * 1.3) + .035 * sin(along * 1.6 + across * 5.) * cos(along * 3. - across * 7.);
      vec2 cell = vec2(across / 2.3, along / 7.);
      float repair = step(.945, patchNoise(cell)) * smoothstep(0., .05, fract(cell.x)) * smoothstep(1., .95, fract(cell.x)) * smoothstep(0., .02, fract(cell.y));
      float crack = smoothstep(.030, .0, abs(across - 1.1 * sin(along * .21) - .28 * sin(along * 1.7) - .1 * sin(along * 6.1))) * smoothstep(.35, .8, sin(along * .043));
      diffuseColor.rgb *= 1. + wear - rut * .15 - oil * .09 - repair * .34 - crack * .46;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.35,.29,.21), smoothstep(4.05, 4.75, roadSide + .22 * sin(along * .9)) * .55);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor -= .14 * rut + .1 * oil;');
  };
  const ground = standard('#dedac1', 1, 0, { map: grit(37, 158, 13), vertexColors: true });
  const leaves = standard('#ffffff', .92, 0, { side: THREE.DoubleSide, alphaTest: .42, map: canvasTexture(192, 192, (ctx, w, h) => {
    const rand = random(119);
    for (let i = 0; i < 1900; i++) {
      const a = rand() * 6.28, r = Math.sqrt(rand()) * (.75 + .15 * Math.cos(a * 5));
      ctx.fillStyle = ['#5f7446', '#728755', '#425636', '#8a9a5e', '#546b42'][i % 5];
      ctx.beginPath(); ctx.ellipse(w * (.5 + Math.cos(a) * r * .52), h * (.5 + Math.sin(a) * r * .46), 1.2 + rand() * 3.9, .6 + rand() * 2.3, a, 0, 7); ctx.fill();
    }
  }) });
  // Crowns are lit as rounded volumes: every card uses the crown's own outward normal.
  leaves.onBeforeCompile = shader => {
    shader.uniforms.uTime = time;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      float gust = sin(uTime * 1.2 + instanceMatrix[3].x * .13 + instanceMatrix[3].z * .09);
      transformed.xz += vec2(.035, .022) * gust * (position.y + 1.);
      #endif`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  const rand = random(12);
  const plaster = canvasTexture(256, 256, (c, w, h) => {
    const wash = c.createLinearGradient(0, 0, 0, h);
    for (const [stop, colour] of [[0, '#cfcbc0'], [.08, '#f1efea'], [.8, '#f4f2ec'], [1, '#b9b09a']]) wash.addColorStop(stop, colour);
    c.fillStyle = wash; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) { c.fillStyle = i % 3 ? '#48453c10' : '#fffefa40'; const size = .3 + rand() * 2; c.fillRect(rand() * w, rand() * h, size, size); }
    for (let x = 0; x < w; x += 2) { c.fillStyle = '#46524212'; c.fillRect(x, 0, 1, 4 + rand() ** 2 * 60); }
  });
  const bark = canvasTexture(144, 256, (ctx, w, h) => {
    ctx.fillStyle = '#867c6b'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1100; i++) {
      ctx.strokeStyle = ['#c0b499', '#5a5146', '#9b9680', '#6d6456'][i % 4]; ctx.globalAlpha = .16 + rand() * .46; ctx.lineWidth = 1 + rand() * 4;
      const x = rand() * w, y = rand() * h;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + rand() * 3 - 1.5, y + 5 + rand() * 52); ctx.stroke();
    }
  });
  const crown = mergeGeometries([
    new THREE.PlaneGeometry(2, 1.8).rotateY(.26), new THREE.PlaneGeometry(2, 1.8).rotateY(1.90), new THREE.PlaneGeometry(2, 1.8).rotateX(-.95).rotateY(.61),
    new THREE.PlaneGeometry(1.7, 1.5).rotateX(.7).rotateY(2.5),
  ]);
  const p = crown.attributes.position, up = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { up.set(p.getX(i), p.getY(i) * 1.1 + .72, p.getZ(i)).normalize(); crown.attributes.normal.setXYZ(i, up.x, up.y, up.z); }
  const blades = [];
  for (let n = 0; n < 11; n++) {
    const k = n * 2.4, h = .16 + rand() * .42, a = .10 + rand() * .23, x = rand() * .16 - .08, z = rand() * .16 - .08;
    blades.push(x - .024, 0, z, x + .024, 0, z, x + Math.cos(k) * a, h, z + Math.sin(k) * a);
  }
  const tuft = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(blades, 3));
  tuft.setAttribute('normal', new THREE.Float32BufferAttribute(blades.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  const trunk = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0], [.1, 1.35, 0], [.3, 2.7, 0], [.32, 4.05, .06], [.12, 5.65, .08]].map(v => new THREE.Vector3(...v))), 10, .146, 7);
  const beam = mergeGeometries([[.085, .30], [0, 0], [-.085, -.30]].map(([y, tilt]) => box(.022, .10, 1).rotateZ(tilt).translate(Math.abs(y) * .35, y, 0)));
  const cube = box(1, 1, 1), plastered = standard('#ffffff', .93, 0, { map: plaster });
  const water = standard('#2f7f8c', .16, .12);
  water.onBeforeCompile = shader => {
    shader.uniforms.uTime = time;
    shader.vertexShader = 'varying vec2 vWater;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWater = position.xy;');
    shader.fragmentShader = 'uniform float uTime; varying vec2 vWater;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float chop = sin(vWater.x * .9 + vWater.y * 2.1 + uTime * 1.6 + sin(vWater.x * .33)), swell = sin(vWater.x * .21 - vWater.y * .83 - uTime * .8);
      diffuseColor.rgb *= 1. + .10 * swell;
      diffuseColor.rgb += pow(max(0., .65 * chop + .35 * swell), 5.) * vec3(.10,.13,.12);`);
  };
  return {
    time, asphalt, ground, leaves, water, cube,
    gravel: standard('#a3947a', .97, 0, { map: grit(122, 163, 34) }), walk: standard('#b9b5aa', .92, 0, { map: grit(58, 178, 8) }),
    white: standard('#ebe9dd', .72), yellow: standard('#e2a93a', .72), hazard: standard('#ffffff', .75, 0, { vertexColors: true }),
    kinds: {
      plaster: [cube, plastered, true], block: [cube, standard('#ffffff', .95), true], dark: [cube, standard('#ffffff', .62), false], tile: [cube, standard('#ffffff', .88, 0, { map: ribs('tile') }), true],
      tin: [cube, standard('#ffffff', .46, .42, { map: ribs('tin') }), true], pane: [cube, standard('#273840', .12, .55), false], metal: [cube, standard('#ffffff', .5, .5), true],
      cone: [new THREE.ConeGeometry(.5, 1, 4).rotateY(Math.PI / 4), standard('#ffffff', .85), true], drum: [cylinder(.5, 1, 'y', 16), standard('#ffffff', .6, .1), true],
pole: [cylinder(.15, 1, 'y', 9, .10), standard('#b9b6aa', .85), true], rail: [beam, standard('#c3c9c9', .42, .55, { side: THREE.DoubleSide }), true],
      wood: [cylinder(1, 1, 'y', 8, .5).translate(0, .5, 0), standard('#f0e8da', .92, 0, { map: bark }), true], crown: [crown, leaves, true],
      trunk: [trunk, standard('#978a6b', .9), true], palm: [fan(12, 2.9, .5, 5.65, 1.25, 91), standard('#ffffff', .8, 0, { side: THREE.DoubleSide, vertexColors: true }), true],
      banana: [fan(9, 2.0, .46, 1.7, 1.35, 33, 7), standard('#ffffff', .7, 0, { side: THREE.DoubleSide, vertexColors: true }), true],
      tuft: [tuft, standard('#ffffff', .95, 0, { side: THREE.DoubleSide }), false], rock: [new THREE.DodecahedronGeometry(1), standard('#ffffff', .95), true],
    },
    wire: new THREE.LineBasicMaterial({ color: '#343d43', transparent: true, opacity: .7 }),
    boards: new Map(),
  };
}

function board(kit, title, subtitle, colour, ink = '#f7f2df', ratio = 3.2) {
  const key = [title, subtitle, colour].join('|');
  if (!kit.boards.has(key)) kit.boards.set(key, standard('#ffffff', .6, .05, { map: canvasTexture(640, Math.round(640 / ratio), (c, w, h) => {
    c.fillStyle = colour; c.fillRect(0, 0, w, h);
    c.strokeStyle = ink; c.lineWidth = 6; c.strokeRect(11, 11, w - 22, h - 22);
    c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `bold ${h * (subtitle ? .36 : .46) | 0}px sans-serif`; c.fillText(title, w / 2, h * (subtitle ? .38 : .53), w - 60);
    if (subtitle) { c.font = `bold ${h * .18 | 0}px sans-serif`; c.fillText(subtitle, w / 2, h * .74, w - 60); }
  }) }));
  return kit.boards.get(key);
}

const biomes = {
  tropical: { trees: 48, green: '#7f9a4e', dry: '#ad9156', shade: '#4d7040', rock: '#7c7868', foliage: ['#c4d2a4', '#e8e2b6', '#a9bd98', '#d0d8a2', '#dee3aa'], tufts: ['#86a05a', '#b0a05c', '#5a7535'] },
  dry: { trees: 44, green: '#94975a', dry: '#b99a62', shade: '#6a7647', rock: '#9b8c76', foliage: ['#c2c795', '#ddd3a0', '#a6b58a', '#c9c78d'], tufts: ['#a69c5a', '#bfa863', '#84904b'] },
  cloud: { trees: 86, green: '#5f8a45', dry: '#94834f', shade: '#355f38', rock: '#6d6d5e', foliage: ['#a7c08f', '#c6d5a1', '#8fae86', '#b3cb98'], tufts: ['#6a934a', '#7d9c50', '#4b7336'] },
};
const facades = ['#dba53c', '#bd5c3f', '#5fa79f', '#d18f80', '#5d8bb4', '#eee7d5', '#86a96e', '#c9786b', '#e3c987', '#8f6fa0'];
const lands = [0, 3, 5.6, 7.6, 9.6, 12, 15, 19, 24, 30, 38, 48, 60, 76, 96, 122, 154, 194, 244, 304, 374, 454, 540];
const bands = [...lands.slice(1).reverse().map(v => -v), ...lands];

export function createWorld(parent, route, kit) {
  const root = new THREE.Group(), biome = biomes[route.biome];
  parent.add(root);
  const { place, grade, landHeight, finish } = route, chunks = new Map();
  const depotStart = finish - 48;

  function mesh(group, geometry, material, shadow = false) {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = shadow; m.receiveShadow = true;
    group.add(m);
    return m;
  }
  // A strip laid square to the road. Each column is [offset, lift].
  function ribbon(group, material, from, to, step, columns, { tile = 4.5, lift = () => 0, paint = null } = {}) {
    if (to <= from) return null;
    const rows = Math.max(1, Math.ceil((to - from) / step)), width = columns.length, xyz = [], uv = [], index = [], colors = [];
    for (let i = 0; i <= rows; i++) {
      const s = mix(from, to, i / rows), h = route.heading(s), cos = Math.cos(h), sin = Math.sin(h), cx = route.center(s), y = grade(s), arc = route.distanceAt(s) + Math.min(0, s) + Math.max(0, s - finish);
      for (let j = 0; j < width; j++) {
        const [d, up] = columns[j];
        xyz.push(cx + d * cos, y - .018 * Math.min(Math.abs(d), 8) + up + lift(s, d), -s + d * sin);
        uv.push(d / tile, arc / tile);
        if (paint) colors.push(...paint(s, d, j));
        if (i && j) { const k = i * width + j; index.push(k - width - 1, k - width, k - 1, k - width, k, k - 1); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (paint) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    const strips = group.userData.strips ??= new Map();
    if (!strips.has(material)) strips.set(material, []);
    strips.get(material).push(g);
    return g;
  }

  function terrain(group, from) {
    const rows = 24, width = bands.length, xyz = [], uv = [], colors = [], index = [];
    const green = new THREE.Color(biome.green), dry = new THREE.Color(biome.dry), shade = new THREE.Color(biome.shade), rock = new THREE.Color(biome.rock), c = new THREE.Color();
    for (let i = 0; i <= rows; i++) {
      const s = from + i / rows * CHUNK, center = route.center(s), cos = Math.cos(route.heading(s)), settled = route.town(s);
      const heights = bands.map(b => landHeight(center + b, s));
      for (let j = 0; j < width; j++) {
        const x = center + bands[j], y = heights[j], near = Math.abs(bands[j]) * cos;
        const steep = Math.abs(heights[Math.min(width - 1, j + 1)] - heights[Math.max(0, j - 1)]) / (bands[Math.min(width - 1, j + 1)] - bands[Math.max(0, j - 1)]);
        const field = .5 + .22 * Math.sin(x * .047 + s * .022) + .24 * Math.sin(x * .021 - s * .033) + .09 * Math.sin(s * .19 + x * .15);
        c.copy(green).lerp(shade, clamp(field, 0, 1)).lerp(dry, (.78 + settled * .15) * (1 - smooth(near, 8, 15 + settled * 12)));
        c.lerp(rock, smooth(steep, .5, 1.15) * (route.biome === 'cloud' ? .45 : .82));
        colors.push(c.r, c.g, c.b);
        xyz.push(x, y, -s);
        uv.push(x / 5.8, s / 5.8);
        if (i && j) { const k = i * width + j; index.push(k - width - 1, k - width, k - 1, k - width, k, k - 1); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    mesh(group, g, kit.ground);
  }

  function road(group, from, to) {
    ribbon(group, kit.asphalt, from, to, 2, [[-ROAD_EDGE, 0], [-2.6, 0], [0, 0], [2.6, 0], [ROAD_EDGE, 0]]);
    ribbon(group, kit.gravel, from, to, 3, [[-7.2, -.02], [-5.6, .04], [-4.5, -.012]], { tile: 3 });
    ribbon(group, kit.gravel, from, to, 3, [[4.5, -.012], [5.6, .04], [7.2, -.02]], { tile: 3 });
    for (const d of [-4.22, 4.22]) ribbon(group, kit.white, from, to, 3, [[d - .06, .016], [d + .06, .016]]);
    ribbon(group, kit.yellow, from, to, 3, [[-.20, .018], [-.09, .018]]);
    const middle = (from + to) / 2;
    if (route.advisory(middle) < 17 || route.town(middle) > .5) ribbon(group, kit.yellow, from, to, 3, [[.09, .018], [.20, .018]]);
    else for (let s = from; s < to; s += 12) ribbon(group, kit.yellow, s, s + 4.5, 2.3, [[.09, .018], [.20, .018]]);
    if (route.town(middle) > .72 && middle < depotStart - 40) for (const side of [-1, 1]) {
      const outer = [[7.05, .01], [7.08, .19], [9.1, .20], [9.6, .05]].map(([d, y]) => [side * d, y + .08]);
      ribbon(group, kit.walk, from, to, 4, side > 0 ? outer : outer.reverse(), { tile: 2.4 });
    }
    for (const b of route.bumps) if (b >= from && b < to) {
      const stripe = (s, d) => Math.floor((d + 5) / .92) % 2 ? [.86, .60, .10] : [.09, .09, .09];
      const columns = [];
      for (let i = 0; i < 10; i++) columns.push([-4.6 + i * .92, .012], [-4.6 + (i + 1) * .92 - .001, .012]);
      ribbon(group, kit.hazard, b - 1.3, b + 1.3, .26, columns, { lift: s => .085 * Math.cos(Math.min(1, Math.abs(s - b) / 1.3) * Math.PI / 2) ** 2, paint: (s, d, j) => stripe(s, columns[j - j % 2][0] + .1) });
    }
    if (to > depotStart && from < finish + 32) {
      const a = Math.max(from, depotStart), b = Math.min(to, finish + 32);
      ribbon(group, kit.gravel, a, b, 2, [[4.6, .02], [9, .05], [19, .06], [25, .04]], { tile: 3 });
      const start = Math.max(from, finish - 11), end = Math.min(to, finish + 11);
      if (end > start) {
        kit.bay ??= standard('#3f7d69', .8);
        ribbon(group, kit.bay, start, end, 1.5, [[4.8, .085], [8.4, .085]]);
        for (const d of [4.85, 8.25]) ribbon(group, kit.yellow, start, end, 1.5, [[d, .10], [d + .12, .10]]);
        for (const s of [finish - 11, finish + 10.8]) if (s >= from && s < to) ribbon(group, kit.yellow, s, s + .16, .16, [[4.85, .10], [8.37, .10]]);
      }
    }
  }

  function populate(group, from, to) {
    const rand = random(Math.round(from) * 31 + route.finish), items = {}, wires = [];
    const pick = list => list[Math.floor(rand() * list.length)];
    const put = (kind, x, y, z, sx, sy, sz, { ry = 0, rx = 0, rz = 0, color = null } = {}) => (items[kind] ??= []).push([x, y, z, sx, sy, sz, rx, ry, rz, color]);
    const signs = [];
    const settled = s => route.town(s);
    // Works in road axes: u along the road, y up, out away from the kerb.
    const site = (s, side, front) => {
      const p = place(s, side * front), cos = Math.cos(p.h), sin = Math.sin(p.h), y = landHeight(p.x, -p.z);
      const at = (u, out) => [p.x + side * out * cos + u * sin, p.z + side * out * sin - u * cos];
      return {
        y, h: p.h, at,
        block(kind, u, v, out, along, tall, deep, color, tilt = 0) { const [x, z] = at(u, out); put(kind, x, y + v, z, deep, tall, along, { ry: -p.h, rz: tilt * side, color }); },
        sign(material, u, v, out, w, t) { const [x, z] = at(u, out); signs.push({ material, x, y: y + v, z, ry: -p.h - side * Math.PI / 2, w, t }); },
        plant(kind, u, out, sx, sy, sz, color) { const [x, z] = at(u, out); put(kind, x, y + (kind === 'crown' ? sy * .75 : 0), z, sx, sy, sz, { ry: rand() * 6.28, color }); },
      };
    };
    const window = (b, u, out, frame = '#eee4cb', w = 1.1, t = 1.15, v = 1.72) => {
      b.block('plaster', u, v, out - .04, w + .22, t + .22, .12, frame); b.block('pane', u, v, out - .09, w, t, .06);
      for (let k = -2; k <= 2; k++) b.block('dark', u + k * w * .2, v, out - .16, .028, t, .03, '#2c2722');
      b.block('plaster', u, v - t / 2 - .12, out - .16, w + .34, .09, .3, frame);
    };
    const gable = (b, w, depth, h, out, metal, colour) => {
      const pitch = metal ? .24 : .40, half = depth / 2 + .5;
      for (const dir of [-1, 1]) b.block(metal ? 'tin' : 'tile', 0, h + Math.tan(pitch) * half * .5, out + depth / 2 + dir * half * .5, w + .5, .11, half / Math.cos(pitch) + .1, colour, -dir * pitch);
      b.block(metal ? 'metal' : 'dark', 0, h + Math.tan(pitch) * half + .03, out + depth / 2, w + .52, .12, .28, metal ? '#8d979b' : '#8c4a31');
      for (const e of [-1, 1]) for (let k = 0; k < 3; k++) b.block('plaster', e * (w / 2 - .09), h + .14 + k * Math.tan(pitch) * half * .28, out + depth / 2, .16, Math.tan(pitch) * half * .30, depth * (1 - (k + .5) / 3.1), '#d8d2c2');
    };
    function colonial(s, side, w) {
      const b = site(s, side, 9.6), h = 3.5 + rand() * .5, colour = pick(facades), base = pick(['#7a4a38', '#6b6a66', '#365a6e', '#9a5a3a']), depth = 8.5;
      b.block('plaster', 0, h / 2 - .2, depth / 2, w, h + .4, depth, colour);
      b.block('plaster', 0, .42, -.02, w + .02, .86, .07, base); b.block('plaster', 0, h - .06, -.08, w + .1, .17, .24, '#f0e8d4');
      const bays = Math.max(2, Math.floor(w / 2.7));
      for (let i = 0; i < bays; i++) {
        const u = -w / 2 + (i + .5) * w / bays;
        if (i === (bays >> 1)) {
          b.block('plaster', u, 1.32, -.03, 1.52, 2.75, .12, '#eee4cb');
          for (const k of [-.31, .31]) b.block('dark', u + k, 1.24, -.10, .58, 2.42, .07, '#5a3420');
          b.block('dark', u, 1.24, -.13, .03, 2.42, .05, '#2d1b11');
        } else window(b, u, 0, '#eee4cb', 1.05, 1.62, 1.72);
      }
      gable(b, w, depth, h, 0, rand() < .22, rand() < .22 ? '#a9aeb0' : pick(['#b0603f', '#a35638', '#bd7350']));
      if (rand() < .30) b.sign(board(kit, pick(['PULPERÍA', 'COMEDOR', 'FARMACIA', 'ARTESANÍAS', 'FERRETERÍA', 'PANADERÍA']), null, pick(['#24568a', '#8c2f2b', '#1f6448', '#c17a24']), '#fff5d8', 4.6), -w * .2, h - .62, -.16, 2.7, .6);
    }
    function cottage(s, side, w, front) {
      const b = site(s, side, front), h = 2.7 + rand() * .3, colour = pick(facades), depth = 6.4, metal = rand() < .72;
      b.block('block', 0, -.6, depth / 2 - .7, w + .7, 1.5, depth + 2.2, '#a19a8b');
      b.block('plaster', 0, h / 2 + .1, depth / 2, w, h, depth, colour); b.block('plaster', 0, .48, -.01, w + .02, .55, .05, '#8d6a52');
      b.block('dark', w * .04, 1.22, -.04, .98, 2.12, .09, pick(['#5c3a22', '#37577a', '#e5e0d0']));
      window(b, -w * .30, 0); window(b, w * .33, 0);
      gable(b, w, depth, h + .1, 0, metal, metal ? pick(['#b9c0c2', '#a86f52', '#8d9ca2', '#c8c2b2']) : '#ad5f40');
      if (rand() < .66) {
        b.block(metal ? 'tin' : 'tile', 0, h - .06, -1.05, w + .4, .08, 2.3, metal ? '#aab2b4' : '#ad5f40', .15);
        for (const k of [-.46, 0, .46]) b.block('plaster', k * w, h / 2 - .02, -1.95, .16, h - .1, .16, '#e6dcc4');
        if (rand() < .5) b.block('dark', -w * .26, .55, -1.2, 1.2, .1, .45, '#7d5230');
      }
      if (front > 11.5 && rand() < .7) for (let u = -w / 2 - 1; u <= w / 2 + 1; u += .8) if (Math.abs(u) > .9) { b.block('metal', u, .62, 1.6 - front + 7.6, .05, 1.25, .05, '#55605f'); b.block('metal', u, 1.05, 1.6 - front + 7.6, .8, .04, .04, '#55605f'); b.block('block', u, .12, 1.6 - front + 7.6, .8, .5, .16, '#a9a597'); }
      const roll = rand();
      if (roll < .28) {
        b.sign(board(kit, pick(['PULPERÍA', 'COMEDOR', 'VULCANIZACIÓN', 'FRITANGA', 'TALLER']), null, pick(['#b03a2e', '#24568a', '#1f6448', '#c98728']), '#fff5d8', 4.2), 0, h + .32, -1.98, 2.8, .66);
      } else if (roll < .42) { b.block('drum', w * .3, h + 1.7, depth * .6, 1.2, 1.3, 1.2, '#20262a'); }
      if (rand() < .55) b.plant('banana', w / 2 + 1.6, 2 + rand() * 3, 1.1, 1.1 + rand() * .5, 1.1);
      for (let i = 0; i < 4; i++) b.plant('crown', (rand() - .5) * w * 1.3, -1.6 - rand(), .55, .5, .55, pick(['#d8a0a4', '#e7c95d', '#b4d08a', '#d7785e']));
    }
    function stand(s, side) {
      const b = site(s, side, 8.6), flowers = route.biome === 'cloud';
      for (const u of [-1.9, 1.9]) for (const out of [0, 2.2]) b.block('dark', u, 1.15, out, .09, 2.4, .09, '#74553a');
      b.block('tin', 0, 2.42, 1.1, 4.5, .07, 3.1, '#a5735b', .12); b.block('dark', 0, .78, .5, 3.9, .09, 1.1, '#8b6841'); b.block('dark', 0, .4, 0, 3.8, .7, .05, '#6d8f7a');
      for (let i = 0; i < 26; i++) b.block(flowers ? 'cone' : 'drum', -1.75 + (i % 9) * .43, .93 + rand() * .06, .15 + Math.floor(i / 9) * .32, .24, .26, .24, pick(flowers ? ['#e25f8b', '#f3d34c', '#e8e4ee', '#cf3d3d', '#a65fc4'] : ['#e8a32c', '#c33d2f', '#6da33c', '#f0cf4a']));
      b.sign(board(kit, flowers ? 'FLORES Y VERDURAS' : 'FRUTAS', null, '#22694c', '#fff5d8', 4.6), 0, 2.18, -.42, 2.6, .5);
    }
    function nursery(s, side) {
      const b = site(s, side, 8.8);
      for (const u of [-5, 0, 5]) for (const out of [1, 7]) b.block('dark', u, 1.4, out, .1, 2.8, .1, '#4c4a3e');
      b.block('metal', 0, 2.85, 4, 11, .03, 7, '#2e4236');
      for (let i = 0; i < 54; i++) {
        const u = -5 + (i % 12) * .92, out = .2 + Math.floor(i / 12) * 1.4, size = .35 + rand() * .45;
        b.block('drum', u, .17, out, .34, .36, .34, '#9d5136');
        const [x, z] = b.at(u, out); put('crown', x, b.y + .34 + size * .7, z, size * .7, size, size * .7, { ry: rand() * 6, color: pick(['#c7d99b', '#d98a9e', '#ecd35f', '#b7cf93', '#e2714f']) });
      }
      b.sign(board(kit, 'VIVERO', 'PLANTAS Y FLORES', '#1f6a45', '#fff5d8', 3.6), 0, 2.4, .7, 3.4, .92);
    }
    function church(s) {
      const b = site(s, -1, 15);
      b.block('plaster', 0, 3.3, 11, 10.6, 8.2, 20, '#f0ead9'); gable(b, 10.6, 20, 7.4, 1, false, '#a65638');
      b.block('plaster', 0, 4.6, 0, 11.4, 10.6, 1.4, '#f4efe0'); b.block('cone', 0, 11.4, 0, 6, 3.2, 1.6, '#f0ead9');
      for (const u of [-6.3, 6.3]) {
        b.block('plaster', u, 5.6, .6, 3.5, 12.6, 3.5, '#f4efe0'); b.block('plaster', u, 11.9, .6, 3.9, .35, 3.9, '#c9a24a');
        b.block('dark', u, 10.2, -1.18, 1.1, 1.9, .1, '#3d3a34'); b.block('cone', u, 13.8, .6, 3.8, 3.4, 3.8, '#a6472f'); b.block('metal', u, 16.0, .6, .1, 1.3, .1, '#d8c27a'); b.block('metal', u, 16.2, .6, .6, .1, .1, '#d8c27a');
      }
      b.block('dark', 0, 1.9, -.74, 2.3, 4.2, .12, '#5a3420'); b.block('plaster', 0, 4.25, -.78, 3.1, .3, .4, '#c9a24a');
      for (const u of [-3.4, 3.4]) b.block('plaster', u, 3.7, -.85, .55, 8.4, .45, '#e4dac0');
      b.block('pane', 0, 6.6, -.74, 1.9, 1.9, .12); for (let i = 0; i < 4; i++) b.block('block', 0, .05 + i * .16, -3.6 + i * .5, 6 - i * .5, .2, 3.4 - i * .8, '#b8b0a0');
    }
    function station(s) {
      const b = site(s, -1, 9.5);
      b.block('block', 0, -.05, 7, 25, .22, 15, '#a8a69d'); b.block('metal', 0, 4.9, 5, 14, .75, 7.2, '#e9e8e0'); b.block('metal', 0, 4.9, 1.37, 14.04, .32, .06, '#c23b30');
      for (const u of [-4.5, 4.5]) { b.block('metal', u, 2.3, 5, .4, 4.6, .4, '#d6d7d2'); b.block('block', u, .14, 5, 3.3, .24, 1.1, '#cac7ba'); for (const k of [-.8, .8]) { b.block('metal', u + k, 1.0, 5, .72, 1.6, .5, '#cf4336'); b.block('pane', u + k, 1.42, 4.73, .5, .4, .04); } }
      b.block('plaster', 0, 1.7, 13, 12, 3.6, 5, '#ece6d6'); for (const u of [-3.6, 0, 3.6]) b.block('pane', u, 1.5, 10.46, 2.8, 2.2, .08);
      b.sign(board(kit, 'GASOLINERA', 'DIÉSEL · AIRE · AGUA', '#b5352b'), -9.4, 5.1, .4, 3.6, 1.12); b.block('metal', -9.4, 2.4, .55, .2, 5, .2, '#858d8c');
    }
    function warehouse() {
      const b = site(finish + 4, 1, 14.5);
      b.block('plaster', 0, 3.0, 6, 24, 6.4, 12, '#d8cfb6'); gable(b, 24, 12, 6.2, 0, true, '#9fb0ab');
      for (const u of [-7.4, 0, 7.4]) { b.block('metal', u, 2.35, -.06, 4.4, 4.3, .12, '#5e7f77'); for (let k = 0; k < 7; k++) b.block('metal', u, .5 + k * .6, -.14, 4.4, .035, .05, '#3f5d56'); b.block('block', u, .45, -.7, 4.2, .95, 1.1, '#a6a294'); }
      b.sign(board(kit, 'BENEFICIO DE CAFÉ', route.to.toUpperCase(), '#3b4f3a', '#f4ead0', 5), 0, 5.35, -.2, 8.5, 1.7);
      for (let i = 0; i < 24; i++) b.block('block', -10.6 + (i % 6) * .85, .35 + Math.floor(i / 12) * .42, -2.4 - Math.floor(i / 6) % 2 * .7, .8, .38, .62, pick(['#c9b07c', '#bda26c', '#d4c08e']));
    }

    const occupied = [];
    const free = (s, side) => !occupied.some(([a, b, k]) => k === side && s > a && s < b);
    for (const c of route.churches) if (c >= from && c < to) church(c);
    for (const c of route.churches) occupied.push([c - 13, c + 13, -1]);
    const fuel = route.towns[0].s + route.towns[0].reach - 170;
    if (fuel >= from && fuel < to) station(fuel);
    occupied.push([fuel - 17, fuel + 17, -1], [depotStart - 12, finish + 60, 1]);
    if (finish + 4 >= from && finish + 4 < to) warehouse();
    for (const side of [-1, 1]) {
      let s = from + 2 + rand() * 4;
      while (s < to - 3) {
        const density = settled(s), w = 7 + rand() * 5;
        const middle = s + w / 2;
        if (density < .28 || middle < -100 || middle > finish + 70 || !free(middle, side) || !free(s + w, side) || s + w > to) { s += 5; continue; }
        if (rand() > density * .94 + .02) { s += 6 + rand() * 9; continue; }
        const roll = rand();
        if (route.id === 'apoyo' && middle > route.lagoonStart + 300 && roll < .26 && s + 11 < to) { nursery(s + 5.5, side); s += 13; continue; }
        if (roll < (route.biome === 'cloud' ? .24 : .09)) { stand(s + 2.5, side); s += 7; continue; }
        if (density > .84 && roll < .80) { colonial(middle, side, w); s += w + (rand() < .6 ? .15 : 2.4); } else { cottage(middle, side, w * .82, 11 + rand() * 5); s += w + 1.5 + rand() * 4; }
      }
    }
    for (const b of route.bumps) {
      const s = b - 22;
      if (s >= from && s < to) {
        const c = site(s, 1, 7.4);
        c.block('metal', 0, 1.1, 0, .07, 2.4, .07, '#8d9695');
        const p = place(s, 7.4); signs.push({ material: board(kit, 'REDUCTOR', '20 m', '#e0a42a', '#20211e', 1.5), x: p.x, y: c.y + 2.3, z: p.z, ry: -p.h, w: 1.05, t: .70, back: true });
      }
      const stop = b + 34;
      if (stop >= from && stop < to) {
        const c = site(stop, 1, 8.1);
        for (const u of [-1.7, 1.7]) c.block('metal', u, 1.2, 1.3, .1, 2.5, .1, '#5d6d72');
        c.block('tin', 0, 2.5, .7, 4.2, .07, 2.1, '#5b88a8', .08); c.block('dark', 0, .5, 1.1, 3.2, .09, .45, '#80603d'); c.block('block', 0, 1.1, 1.45, 3.5, .7, .06, '#d9d0b8');
        c.sign(board(kit, 'PARADA', null, '#235a8c', '#ffffff', 4), 0, 2.2, -.2, 1.6, .4);
      }
    }
    // Overhead traffic boards read squarely by an approaching driver.
    const roadSign = (s, title, subtitle, colour, w = 3.4, ink, ratio) => {
      if (s < from || s >= to || s < 12) return;
      const d = 7.0 + w / 2, p = place(s, d), y = landHeight(p.x, -p.z), t = w / (ratio ?? 3.2);
      for (const k of w > 1.6 ? [-.38, .38] : [0]) { const q = place(s, d + k * w); put('metal', q.x, y + 1.15, q.z, .09, 2.9, .09, { ry: -p.h, color: '#8d9695' }); }
      signs.push({ material: board(kit, title, subtitle, colour, ink, ratio), x: p.x, y: y + 2.35 + t / 2, z: p.z, ry: -p.h, w, t, back: true });
    };
    for (const [i, sector] of route.sectors.entries()) roadSign(sector.start + (i ? 6 : 40), sector.name.toUpperCase(), i === 0 ? `${route.to.toUpperCase()}  ${(route.totalDistance / 1000).toFixed(0)} km` : `${route.to.toUpperCase()}  ${Math.max(1, Math.round((route.totalDistance - route.distanceAt(sector.start)) / 1000))} km`, '#20563f', 4.0);
    roadSign(depotStart - 46, 'BENEFICIO DE CAFÉ', 'ENTRADA A LA DERECHA →', '#6d4525', 4.2);
    for (let s = Math.ceil(from / 20) * 20; s < to; s += 20) {
      if (route.advisory(s + 70) < 10.5 && route.advisory(s + 50) >= 10.5 && settled(s) < .7) {
        roadSign(s, route.curvature(s + 82) > 0 ? 'CURVA ↱' : '↰ CURVA', `${Math.max(20, Math.round(route.advisory(s + 82) * 3.6 / 10) * 10)} km/h`, '#e0a42a', 1.5, '#20211e', 1.4);
      }
    }
    if (route.id === 'cucamonga') {
      for (let km = 167; km <= 171; km++) roadSign(route.sectors[2].start + 60 + (km - 167) * 960, 'KM ' + km, 'PANAMERICANA NORTE', '#2c5443', 2.3);
      roadSign(route.sectors[2].start - 60, 'PENDIENTE FUERTE', 'USE FRENO DE MOTOR', '#e0a42a', 3.4, '#20211e');
    }

    // Guardrails follow the real drops of the hillside.
    for (const side of [-1, 1]) for (let s = from; s < to; s += 4) {
      if (!route.hasGuardRail(s, side > 0) || !route.hasGuardRail(s + 4, side > 0)) continue;
      const a = place(s, side * 5.3), b = place(s + 4, side * 5.3), y = grade(s), y2 = grade(s + 4), long = Math.hypot(b.x - a.x, b.z - a.z);
      put('metal', a.x + side * .08, y + .24, a.z, .11, .95, .11, { ry: -a.h, color: '#a9b0af' });
      put('rail', (a.x + b.x) / 2, (y + y2) / 2 + .58, (a.z + b.z) / 2, side, 1, Math.hypot(long, y2 - y) + .1, { ry: -Math.atan2(b.x - a.x, a.z - b.z), rx: Math.atan2(y2 - y, long) });
      if (Math.round(s / 4) % 3 === 0) put('dark', a.x - side * .07, y + .62, a.z, .03, .10, .08, { ry: -a.h, color: '#ff9f36' });
    }
    // Power lines beside towns, wire fences beside farms.
    let last = null;
    for (let s = Math.floor(from / 40) * 40; s <= to; s += 40) {
      const live = settled(s) > .2 || Math.sin(s * .0021 + route.finish) > -.25;
      if (!live || s < -100 || s > finish + 60) { last = null; continue; }
      const p = place(s, -8.75), y = landHeight(p.x, -p.z);
      if (s >= from && s < to) {
        put('pole', p.x, y + 4.0, p.z, 1, 8.6, 1); put('block', p.x, y + 7.75, p.z, 2.1, .11, .12, { ry: -p.h, color: '#77756a' });
        for (const o of [-.9, 0, .9]) put('dark', p.x + o * Math.cos(p.h), y + 7.9, p.z + o * Math.sin(p.h), .08, .2, .08, { color: '#6a3a2c' });
        if (settled(s) > .4 && Math.round(s / 40) % 3 === 0) put('drum', p.x + .4, y + 6.6, p.z, .55, .95, .55, { color: '#aeb4b2' });
      }
      if (last) for (const o of [-.9, 0, .9]) for (let i = 0; i < 8; i++) for (const f of [i / 8, (i + 1) / 8]) wires.push(mix(last.x, p.x, f) + o * Math.cos(p.h), mix(last.y, y, f) + 8.0 - 3.2 * f * (1 - f), mix(last.z, p.z, f) + o * Math.sin(p.h));
      last = { x: p.x, y, z: p.z };
    }
    for (const side of [-1, 1]) for (let s = from; s < to; s += 3.4) {
      const ok = q => settled(q) < .22 && !route.hasGuardRail(q, side > 0) && (Math.floor(q / 240) * 7 + side) % 3 !== 0 && q < depotStart - 20;
      if (!ok(s)) continue;
      const p = place(s, side * 8.3), y = landHeight(p.x, -p.z);
      put('block', p.x, y + .55, p.z, .10, 1.25, .10, { rz: Math.sin(s * 3) * .08, color: '#83715a' });
      if (!ok(s + 3.4) || s + 3.4 > to) continue;
      const q = place(s + 3.4, side * 8.3), y2 = landHeight(q.x, -q.z);
      for (const v of [.45, .78, 1.08]) wires.push(p.x, y + v, p.z, q.x, y2 + v, q.z);
    }

    const blocked = (s, d) => settled(s) > .25 && Math.abs(d) < 24 || s > depotStart - 30 && s < finish + 50 && d > 0 && d < 42 || s > route.lagoonStart + 80 && s < finish - 260 && d > 0 && d < 260;
    const tree = (s, d) => {
      const p = place(s, d), x = p.x, z = p.z, y = landHeight(x, -z), near = Math.abs(d) < 34, style = rand();
      if (route.biome === 'tropical' && style < .13) { const k = .75 + rand() * .75; for (const kind of ['trunk', 'palm']) put(kind, x, y, z, k, k, k, { ry: rand() * 6 }); return; }
      if (route.biome !== 'dry' && style < .24) { const k = .9 + rand() * .8; put('wood', x, y, z, .15 * k, 1.75 * k, .15 * k, { color: '#a7b27c' }); put('banana', x, y, z, k, k, k, { ry: rand() * 6 }); return; }
      const pine = route.biome === 'dry' ? style > .68 : route.biome === 'cloud' ? style > .66 : false;
      const h = pine ? 9 + rand() * 9 : 4.5 + rand() ** 1.6 * (route.biome === 'cloud' ? 13 : 10), girth = .10 + h * .017, turn = rand() * 6.28;
      put('wood', x, y - .3, z, girth, h * (pine ? 1.02 : .82), girth, { ry: turn, color: pine ? '#a8866d' : '#ffffff' });
      if (pine) {
        const tiers = near ? 7 : 4;
        for (let i = 0; i < tiers; i++) {
          const t = i / (tiers - 1), k = h * mix(.21, .07, t);
          put('crown', x + Math.cos(turn + i * 2) * k * .2, y + h * mix(.40, 1.0, t), z + Math.sin(turn + i * 2) * k * .2, k, k * .72, k, { ry: turn + i * 1.3, color: ['#7f9f74', '#8dab78', '#6f9068'][i % 3] });
        }
        return;
      }
      const spread = h * (.30 + rand() * .13), count = near ? 8 : 4, base = pick(biome.foliage);
      for (let n = 0; n < count; n++) {
        const a = turn + n * 2.4 + rand() * .4, r = n ? spread * (.42 + rand() * .5) : 0, top = h * (n ? .70 + rand() * .30 : 1.0), k = spread * (near ? .82 : 1.05) * (.8 + rand() * .5);
        const dx = r * Math.cos(a), dz = r * Math.sin(a);
        put('crown', x + dx, y + top, z + dz, k * 1.25, k * .86, k * 1.2, { ry: a, rz: (rand() - .5) * .3, color: n % 3 ? base : pick(biome.foliage) });
        if (!near || !n) continue;
        const start = top * (.48 + rand() * .15), long = Math.hypot(r, top - start);
        put('wood', x, y + start, z, girth * .42, long, girth * .42, { ry: Math.PI / 2 - a, rx: Math.atan2(r, top - start) });
      }
    };
    for (let i = 0; i < biome.trees; i++) {
      const s = from + rand() * CHUNK, d = (rand() < .5 ? -1 : 1) * (10.5 + rand() ** 1.9 * 190);
      if (!blocked(s, d)) tree(s, d);
    }
    if (settled(from + 60) > .4) for (let i = 0; i < 7; i++) { const s = from + rand() * CHUNK, d = (rand() < .5 ? -1 : 1) * (24 + rand() * 12); if (!(s > route.lagoonStart && d > 0)) tree(s, d); }
    if (route.biome === 'cloud') for (let row = 0; row < 7; row++) for (let i = 0; i < 26; i++) {
      const s = from + i * 4.6 + rand(), d = (Math.floor(from / CHUNK) % 2 ? -1 : 1) * (12.5 + row * 3.4);
      if (blocked(s, d)) continue;
      const p = place(s, d); put('crown', p.x, landHeight(p.x, -p.z) + .62, p.z, .85, .85, .85, { ry: rand() * 6, color: pick(['#6f9a5c', '#7fa866', '#c2604a', '#6c9458']) });
    }
    const surfaceTufts = 250;
    for (let i = 0; i < surfaceTufts; i++) {
      const s = from + rand() * CHUNK, d = (rand() > .5 ? 1 : -1) * (6.7 + rand() ** 2 * 19);
      if (settled(s) > .6 && Math.abs(d) < 23 || s > depotStart && d > 0 && d < 26) continue;
      const p = place(s, d), y = landHeight(p.x, -p.z), k = .55 + rand() * 1.15;
      put('tuft', p.x, y, p.z, k, k, k, { ry: rand() * 6.28, color: pick(biome.tufts) });
      if (i % 21 === 0) put('rock', p.x, y, p.z, .2 + rand() * .6, .12 + rand() * .34, .2 + rand() * .6, { ry: rand() * 6, color: biome.rock });
      if (i % 17 === 0 && Math.abs(d) > 9) put('crown', p.x, y + .45, p.z, .8, .6, .8, { ry: rand() * 6, color: pick(biome.foliage) });
    }

    const helper = new THREE.Object3D(), tint = new THREE.Color();
    for (const [kind, list] of Object.entries(items)) {
      const [geometry, material, shadow] = kit.kinds[kind], batch = new THREE.InstancedMesh(geometry, material, list.length);
      list.forEach(([x, y, z, sx, sy, sz, rx, ry, rz, color], i) => {
        helper.position.set(x, y, z); helper.rotation.set(rx, ry, rz, 'YXZ'); helper.scale.set(sx, sy, sz); helper.updateMatrix();
        batch.setMatrixAt(i, helper.matrix);
        batch.setColorAt(i, tint.set(color ?? '#ffffff'));
      });
      batch.castShadow = shadow; batch.receiveShadow = true;
      batch.computeBoundingSphere();
      group.add(batch);
    }
    for (const { material, x, y, z, ry, w, t, back } of signs) {
      const m = new THREE.Mesh(kit.cube, material);
      m.position.set(x, y, z); m.rotation.y = ry; m.scale.set(w, t, .05);
      m.castShadow = !!back; m.receiveShadow = true;
      group.add(m);
    }
    if (wires.length) group.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)), kit.wire));
  }

  let lake = null;
  if (route.lagoonStart < Infinity) {
    const middle = finish - 900, p = place(middle, 300);
    lake = new THREE.Mesh(new THREE.PlaneGeometry(620, 2300), kit.water);
    lake.rotation.x = -Math.PI / 2;
    lake.position.set(p.x + 30, grade(middle) - 78, p.z);
    root.add(lake);
  }

  function build(index) {
    const from = index * CHUNK, to = from + CHUNK, group = new THREE.Group();
    terrain(group, from);
    road(group, from, to);
    for (const [material, strips] of group.userData.strips) {
      mesh(group, mergeGeometries(strips), material);
      for (const strip of strips) strip.dispose();
    }
    group.userData = {};
    populate(group, from, to);
    root.add(group);
    chunks.set(index, group);
  }
  function discard(index) {
    const group = chunks.get(index);
    root.remove(group);
    group.traverse(o => {
      if (o.isInstancedMesh) o.dispose();
      else if (o.geometry && o.geometry !== kit.cube) o.geometry.dispose();
    });
    chunks.delete(index);
  }
  return {
    // Builds the nearest missing stretches first; `budget` limits work in one frame.
    update(s, budget = 1) {
      const here = Math.floor(s / CHUNK), first = here - 3, last = Math.min(here + 8, Math.ceil((finish + 420) / CHUNK));
      for (const index of chunks.keys()) if (index < first - 1 || index > last + 1) discard(index);
      const wanted = [0, 1, 2, -1, 3, 4, -2, 5, 6, -3, 7, 8];
      for (const offset of wanted) {
        const index = here + offset;
        if (budget <= 0) return;
        if (index > last || chunks.has(index)) continue;
        build(index);
        budget--;
      }
    },
    dispose() {
      for (const index of [...chunks.keys()]) discard(index);
      lake?.geometry.dispose();
      parent.remove(root);
    },
    get chunks() { return chunks.size; },
  };
}
export { surfaceHeight };
