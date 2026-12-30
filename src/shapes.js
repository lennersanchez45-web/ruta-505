import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function random(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function canvasTexture(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
export const standard = (color, roughness = .8, metalness = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

export const box = (w, h, d, r = 0) => r ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d);
export function cylinder(radius, length, axis = 'y', segments = 14, top = radius) {
  const g = new THREE.CylinderGeometry(top, radius, length, segments);
  return axis === 'x' ? g.rotateZ(Math.PI / 2) : axis === 'z' ? g.rotateX(Math.PI / 2) : g;
}
export function rod(a, b, radius, segments = 8) {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), length = p.distanceTo(q);
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize());
  p.lerp(q, .5);
  return new THREE.CylinderGeometry(radius, radius, length, segments).applyQuaternion(turn).translate(p.x, p.y, p.z);
}

// Skins a row of rounded rectangles along Z: { z, w, t, y0, y1, r } with half widths at base and top.
export function loft(rings, crease = .62) {
  const corner = 4, position = [], uv = [], index = [], outline = [];
  const first = rings[0].z, span = rings.at(-1).z - first;
  for (const { z, w, t = w, y0, y1, r = .1 } of rings) {
    const radius = Math.min(r, (y1 - y0) / 2.02, Math.min(w, t) * .98), loop = [];
    for (const [sx, sy, from] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) {
      const half = sy > 0 ? t : w, y = sy > 0 ? y1 - radius : y0 + radius;
      for (let k = 0; k <= corner; k++) {
        const a = (from + k / corner) * Math.PI / 2;
        loop.push([sx * (half - radius) + Math.cos(a) * radius, y + Math.sin(a) * radius, z]);
      }
    }
    outline.push(loop);
  }
  const n = outline[0].length;
  outline.forEach((loop, i) => {
    for (let j = 0; j <= n; j++) {
      position.push(...loop[j % n]);
      uv.push((rings[i].z - first) / span, j / n);
      if (i && j) {
        const d = i * (n + 1) + j, a = d - n - 2, b = d - n - 1, c = d - 1;
        index.push(a, b, c, b, d, c);
      }
    }
  });
  for (const [loop, flip] of [[outline[0], true], [outline.at(-1), false]]) {
    const base = position.length / 3;
    for (const p of loop) { position.push(...p); uv.push(.5, .5); }
    for (let j = 1; j < n - 1; j++) index.push(base, base + (flip ? j + 1 : j), base + (flip ? j : j + 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return toCreasedNormals(g, crease);
}

// A mudguard: an arc in the YZ plane given width along X.
export function arch(outer, inner, width, from = -.05, to = Math.PI + .05) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outer, from, to, false);
  shape.absarc(0, 0, inner, to, from, true);
  return new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: true, bevelSize: .018, bevelThickness: .018, bevelSegments: 1, curveSegments: 14 })
    .translate(0, 0, -width / 2).rotateY(Math.PI / 2);
}

// Collects parts and joins them into one mesh per material.
export class Kit {
  constructor() { this.parts = new Map(); }
  add(material, geometry, x = 0, y = 0, z = 0, turn = null, tint = null, mirrored = false) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const key of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(key)) g.deleteAttribute(key);
    if (turn) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(turn[0] ?? 0, turn[1] ?? 0, turn[2] ?? 0, 'YXZ')));
    g.translate(x, y, z);
    if (mirrored) {
      for (const { array } of Object.values(g.attributes)) {
        const size = array.length / g.attributes.position.count;
        for (let i = 0; i < array.length; i += size * 3) for (let k = 0; k < size; k++) {
          [array[i + size + k], array[i + size * 2 + k]] = [array[i + size * 2 + k], array[i + size + k]];
        }
        if (size === 3) for (let i = 0; i < array.length; i += 3) array[i] *= -1;
      }
    }
    if (material.vertexColors) {
      const c = new THREE.Color(tint ?? '#ffffff'), count = g.attributes.position.count, colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    if (!this.parts.has(material)) this.parts.set(material, []);
    this.parts.get(material).push(g);
    return this;
  }
  both(material, geometry, x, y, z, turn = null, tint = null) {
    this.add(material, geometry, x, y, z, turn, tint);
    return this.add(material, geometry, x, y, z, turn, tint, true);
  }
  build(group = new THREE.Group(), { shadow = true, skipShadow = [] } = {}) {
    for (const [material, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), material);
      mesh.castShadow = shadow && !material.transparent && !skipShadow.includes(material);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}

const wheelCache = new Map();
// Truck tyre with shoulder lugs, grooves and a dished ten-hole rim, or a plain car wheel.
export function wheelParts(radius, width, heavy) {
  const key = [radius, width, heavy].join();
  if (wheelCache.has(key)) return wheelCache.get(key);
  const half = width / 2, rim = radius * (heavy ? .56 : .63);
  const profile = [[rim, -half * .86], [radius * .74, -half * 1.05], [radius * .92, -half], [radius * .985, -half * .82]];
  const grooves = heavy ? 4 : 2, crown = half * .82;
  for (let i = 0; i < grooves; i++) {
    const x = -crown + crown * 2 * (i + 1) / (grooves + 1), g = width * .022;
    profile.push([radius, x - g * 1.3], [radius * .972, x - g], [radius * .972, x + g], [radius, x + g * 1.3]);
  }
  profile.push([radius * .985, half * .82], [radius * .92, half], [radius * .74, half * 1.05], [rim, half * .86]);
  const tyre = new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), heavy ? 40 : 22).rotateZ(Math.PI / 2);
  const rubber = [tyre.toNonIndexed()];
  if (heavy) for (let i = 0; i < 44; i++) {
    const angle = i / 44 * Math.PI * 2;
    for (const side of [-1, 1]) {
      rubber.push(box(width * .15, radius * .052, radius * .075).translate(side * half * .86, radius * .982, 0).rotateX(angle + side * .035).toNonIndexed());
    }
  }
  const metal = [], dark = [];
  for (const side of [-1, 1]) {
    const dish = new THREE.LatheGeometry([[rim * 1.02, half * .88], [rim * .93, half * .80], [rim * .84, half * .30], [rim * .54, half * .26], [rim * .48, half * .62], [.001, half * .66]]
      .map(p => new THREE.Vector2(...p)), heavy ? 30 : 20).rotateZ(-Math.PI / 2);
    metal.push((side > 0 ? dish : dish.rotateY(Math.PI)).toNonIndexed());
    const holes = heavy ? 10 : 5;
    for (let i = 0; i < holes; i++) {
      const a = i / holes * Math.PI * 2;
      dark.push(cylinder(rim * (heavy ? .105 : .16), .012, 'x', 10).translate(side * half * .315, Math.cos(a) * rim * .70, Math.sin(a) * rim * .70).toNonIndexed());
      metal.push(cylinder(rim * .042, half * .16, 'x', 6).translate(side * half * .36, Math.cos(a + .3) * rim * .56, Math.sin(a + .3) * rim * .56).toNonIndexed());
    }
  }
  const result = { rubber: mergeGeometries(rubber), metal: mergeGeometries(metal), dark: mergeGeometries(dark) };
  wheelCache.set(key, result);
  return result;
}
