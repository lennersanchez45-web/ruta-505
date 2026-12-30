import * as THREE from 'three';
import { Kit, arch, box, canvasTexture, cylinder, loft, random, rod, standard, wheelParts } from './shapes.js';

const paint = standard('#ffffff', .34, .16, { vertexColors: true }), matte = standard('#ffffff', .86, 0, { vertexColors: true });
const metal = standard('#c6cdd1', .24, .88), glass = standard('#1b2b33', .10, .55), rubber = standard('#242527', .92);
const headlamp = standard('#f8f4e2', .16, .1, { emissive: '#fff1cc', emissiveIntensity: .7 });
const tailLamp = standard('#a5231a', .34, 0, { emissive: '#ff2010', emissiveIntensity: .2 });
const amber = standard('#eda02e', .4, 0, { emissive: '#ee8a18', emissiveIntensity: .5 });
export const trafficMaterials = [paint, metal, glass];

const dark = '#25282a';
function lettering(text, background, colour, w = 512, h = 96) {
  return standard('#ffffff', .6, 0, { map: canvasTexture(w, h, c => {
    c.fillStyle = background; c.fillRect(0, 0, w, h);
    c.fillStyle = colour; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `900 ${h * .62 | 0}px Georgia`; c.fillText(text, w / 2, h * .54, w * .94);
  }) });
}
function plate(kit, y, z) { kit.add(matte, box(.34, .13, .012), 0, y, z, null, '#e8e7dc'); }

function car(kit, colour, pickup) {
  const L = pickup ? 2.62 : 2.18, w = pickup ? .93 : .87, lift = pickup ? .17 : 0;
  const belt = pickup ? 1.02 : .91, roof = pickup ? 1.76 : 1.44;
  const line = pickup
    ? [[-L, .50, .80, .80], [-L + .16, .42, .98, .90], [-L + 1.15, .40, 1.05, w], [-.6, .40, 1.05, w], [.92, .40, 1.05, w], [L - .06, .44, 1.05, .91], [L, .52, 1.0, .88]]
    : [[-L, .36, .62, .74], [-L + .14, .26, .76, .83], [-L + .95, .24, .90, w], [-.3, .24, .95, w], [1.0, .24, .96, w], [L - .18, .28, .93, .84], [L, .40, .82, .77]];
  kit.add(paint, loft(line.map(([z, y0, y1, half]) => ({ z, w: half, t: half * .95, y0, y1, r: .13 }))), 0, 0, 0, null, colour);
  const cab = pickup ? [[-1.28, belt, .80], [-.62, roof, .68], [.55, roof, .68], [.86, belt + .02, .77]] : [[-1.12, belt, .74], [-.34, roof, .60], [.62, roof - .01, .60], [1.34, belt + .02, .70]];
  kit.add(glass, loft(cab.map(([z, top, half]) => ({ z, w: w * .90, t: half, y0: belt - .10, y1: top + .005, r: .06 })), .3));
  kit.add(paint, loft([{ z: cab[1][0] - .04, w: .70, t: .63 + (pickup ? .06 : 0), y0: roof - .035, y1: roof + .022, r: .028 }, { z: cab[2][0] + .04, w: .70, t: .63 + (pickup ? .06 : 0), y0: roof - .035, y1: roof + .022, r: .028 }]), 0, 0, 0, null, colour);
  const topX = pickup ? .69 : .61, baseX = w * .895;
  kit.both(paint, rod([baseX, belt - .02, cab[0][0] + .04], [topX, roof, cab[1][0]], .026), 0, 0, 0, null, colour);
  kit.both(paint, rod([baseX, belt - .02, cab[3][0] - .02], [topX, roof, cab[2][0]], pickup ? .05 : .04), 0, 0, 0, null, colour);
  kit.both(matte, rod([baseX + .008, belt - .02, .10], [topX + .012, roof - .02, .10], .028), 0, 0, 0, null, dark);
  for (const z of [-.98, .10, pickup ? .88 : 1.02]) kit.both(matte, box(.006, .46, .012), w + .001, belt - .30, z, null, '#1d1f20');
  for (const z of [-.10, .74]) kit.both(metal, box(.022, .025, .15, .008), w + .008, belt - .11, z);
  kit.both(paint, box(.14, .12, .19, .04), w + .07, belt + .06, cab[0][0] + .30, null, colour);
  const front = -L;
  kit.add(matte, box(w * 1.05, .16, .05, .02), 0, .60 + lift, front - .002, null, dark).add(matte, box(w * 1.55, .15, .08, .03), 0, .40 + lift * .8, front + .02, null, dark);
  kit.add(metal, box(w * .96, .018, .05), 0, .62 + lift, front - .01).both(headlamp, box(.30, .115, .13, .04), w * .70, .66 + lift * 1.2, front + .045);
  kit.both(tailLamp, pickup ? box(.11, .28, .06, .02) : box(.30, .12, .09, .03), w * (pickup ? .92 : .74), .74 + lift, L - .02);
  plate(kit, .52 + lift, L + .012); plate(kit, .44 + lift, front - .035);
  if (pickup) {
    kit.add(matte, box(1.48, .012, 1.52), 0, 1.057, 1.72, null, '#1b1d1e').both(paint, box(.10, .12, 1.62, .03), .84, 1.09, 1.74, null, colour).add(paint, box(1.62, .12, .07, .03), 0, 1.09, L - .05, null, colour);
    kit.both(metal, rod([.78, 1.1, .98], [.70, 1.72, .98], .027), 0, 0, 0).add(metal, rod([-.70, 1.72, .98], [.70, 1.72, .98], .027)).add(metal, box(1.75, .13, .10, .03), 0, .50, L + .05);
    for (const [x, y, z, c] of [[-.38, 1.20, 1.45, '#c3ab78'], [.32, 1.19, 1.42, '#b89b66'], [-.05, 1.22, 2.0, '#5d7d3d'], [.45, 1.19, 2.05, '#b89b66']]) kit.add(matte, box(.55, .28, .42, .11), x, y, z, [0, x], c);
  }
  const radius = pickup ? .375 : .315, axles = pickup ? [-1.62, 1.55] : [-1.36, 1.30];
  for (const z of axles) kit.both(matte, arch(radius + .085, radius - .02, .30, -.18, Math.PI + .18), w - .16, radius, z, null, '#17191a');
  return { length: L * 2, width: w * 2 + .1, mass: pickup ? 2300 : 1250, wheels: axles.map(z => [z, w - .13, radius, pickup ? .25 : .20, false]) };
}

function bus(kit, scheme) {
  const { base, band, skirt, name, sign } = scheme;
  kit.add(paint, loft([{ z: -2.45, w: 1.19, t: 1.13, y0: .72, y1: 2.96, r: .32 }, { z: -2.3, w: 1.22, t: 1.16, y0: .68, y1: 3.02, r: .34 }, { z: 5.0, w: 1.22, t: 1.16, y0: .68, y1: 3.02, r: .34 }, { z: 5.12, w: 1.18, t: 1.12, y0: .74, y1: 2.95, r: .32 }]), 0, 0, 0, null, base);
  kit.add(paint, loft([{ z: -4.05, w: .72, t: .64, y0: .74, y1: 1.52, r: .16 }, { z: -3.86, w: .80, t: .72, y0: .70, y1: 1.66, r: .2 }, { z: -2.4, w: .98, t: .90, y0: .70, y1: 1.84, r: .22 }]), 0, 0, 0, null, base);
  kit.both(paint, arch(.72, .56, .44, -.3, Math.PI + .1), .98, .50, -3.18, null, skirt);
  kit.both(paint, box(.018, .34, 7.3), 1.222, 1.48, 1.33, null, band).both(paint, box(.018, .22, 7.3), 1.222, .84, 1.33, null, skirt);
  for (const y of [1.28, 1.68, 1.0]) kit.both(matte, box(.035, .045, 7.35, .01), 1.225, y, 1.33, null, '#1b1c1d');
  for (let i = 0; i < 9; i++) {
    const z = -1.42 + i * .735;
    kit.both(glass, box(.02, .66, .60, .008), 1.222, 2.13, z).both(metal, box(.026, .02, .61), 1.224, 2.18, z);
  }
  kit.add(glass, box(.02, 1.55, .62, .008), 1.224, 1.66, -2.02).both(glass, box(1.02, .74, .025, .01), .55, 2.20, -2.47).add(matte, box(.05, .80, .035), 0, 2.2, -2.475, null, dark);
  kit.both(glass, box(.70, .52, .02, .01), .60, 2.24, 5.135).add(paint, box(.74, 1.9, .03, .01), 0, 1.72, 5.13, null, band).add(glass, box(.52, .56, .02, .008), 0, 2.24, 5.152);
  kit.add(metal, box(.92, .62, .05, .03), 0, 1.16, -4.07);
  for (let y = .92; y < 1.44; y += .075) kit.add(matte, box(.82, .026, .02), 0, y, -4.10, null, dark);
  kit.both(metal, cylinder(.125, .06, 'z', 18), .62, 1.13, -4.02).both(headlamp, cylinder(.10, .03, 'z', 18), .62, 1.13, -4.06).both(amber, cylinder(.05, .03, 'z', 12), .62, 1.34, -4.0);
  kit.add(matte, box(2.28, .24, .13, .03), 0, .60, -4.20, null, '#1b1c1d').add(matte, box(2.36, .24, .12, .03), 0, .62, 5.22, null, '#1b1c1d');
  kit.both(tailLamp, cylinder(.095, .04, 'z', 16), .98, 1.44, 5.14).both(amber, cylinder(.08, .04, 'z', 16), .98, 1.70, 5.13).both(tailLamp, cylinder(.055, .03, 'z', 12), .86, 2.80, 5.08);
  for (const x of [-.36, 0, .36]) kit.add(amber, box(.10, .05, .05, .015), x, 2.98, -2.40);
  // Roof rack, ladder, bundles, sacks and baskets.
  for (const y of [3.12, 3.32]) kit.both(metal, rod([.95, y, -1.2], [.95, y, 4.7], .02), 0, 0, 0).add(metal, rod([-.95, y, 4.7], [.95, y, 4.7], .02)).add(metal, rod([-.95, y, -1.2], [.95, y, -1.2], .02));
  for (let z = -1.2; z < 4.8; z += .98) kit.both(metal, rod([.95, 2.95, z], [.95, 3.32, z], .016), 0, 0, 0).add(metal, rod([-.95, 3.08, z], [.95, 3.08, z], .013));
  for (const x of [.70, 1.0]) kit.add(metal, rod([x, .9, 5.22], [x, 3.3, 5.0], .016));
  for (let i = 0; i < 7; i++) kit.add(metal, rod([.70, 1.05 + i * .32, 5.21 - i * .029], [1.0, 1.05 + i * .32, 5.21 - i * .029], .012));
  const rand = random(name.length * 97), goods = ['#c7ad79', '#48729a', '#b7763f', '#6f8b45', '#d5c79f', '#a4433b'];
  for (let i = 0; i < 13; i++) kit.add(matte, box(.5 + rand() * .35, .28 + rand() * .22, .45 + rand() * .3, .09), rand() * 1.2 - .6, 3.28 + rand() * .06, -.7 + i * .41, [0, rand() * .7], goods[i % 6]);
  kit.both(metal, rod([.96, 1.76, -2.65], [1.36, 2.25, -2.86], .014), 0, 0, 0).both(matte, box(.17, .38, .05, .02), 1.38, 2.28, -2.86, null, dark);
  kit.add(lettering(sign, '#101820', '#ffe27a'), box(1.36, .24, .03), 0, 2.76, -2.47).add(lettering(name, band, '#fff6dd'), box(1.9, .20, .012), 0, 2.50, -2.492);
  for (const side of [-1, 1]) kit.add(lettering(name, band, '#fff6dd', 1024, 96), new THREE.PlaneGeometry(3.4, .30), side * 1.234, 1.48, 1.5, [0, side * Math.PI / 2]);
  plate(kit, .88, 5.165);
  return { length: 9.45, width: 2.5, mass: 9800, wheels: [[-3.18, 1.02, .50, .26, true], [3.05, 1.02, .50, .26, true, true]] };
}

function lorryCab(kit, colour, z0, w = 1.16) {
  // Flat-nosed medium cab.
  const at = z => z0 + z;
  kit.add(paint, loft([{ z: at(0), w: w * .95, y0: .72, y1: 1.62, r: .12 }, { z: at(.12), w, y0: .62, y1: 1.72, r: .12 }, { z: at(1.72), w, y0: .62, y1: 1.74, r: .1 }]), 0, 0, 0, null, colour);
  kit.add(glass, loft([{ z: at(.09), w: w * .95, t: w * .93, y0: 1.60, y1: 1.72, r: .03 }, { z: at(.34), w: w * .97, t: w * .87, y0: 1.60, y1: 2.50, r: .08 }, { z: at(1.66), w: w * .97, t: w * .87, y0: 1.60, y1: 2.50, r: .08 }], .3));
  kit.add(paint, loft([{ z: at(.24), w: w * .90, y0: 2.44, y1: 2.60, r: .07 }, { z: at(1.72), w: w * .92, y0: 2.44, y1: 2.66, r: .08 }]), 0, 0, 0, null, colour);
  kit.both(paint, rod([w * .95, 1.66, at(.10)], [w * .87, 2.5, at(.34)], .045), 0, 0, 0, null, colour).both(paint, box(.07, .92, .34, .02), w * .93, 2.05, at(1.52), null, colour);
  kit.add(matte, box(w * 1.3, .34, .04, .02), 0, 1.20, at(-.01), null, dark).add(matte, box(w * 2.02, .27, .16, .04), 0, .60, at(.02), null, '#d9d9d2').both(headlamp, box(.30, .17, .05, .03), w * .74, .92, at(.02));
  for (let i = 0; i < 3; i++) kit.add(metal, box(w * 1.24, .02, .02), 0, 1.10 + i * .1, at(-.035));
  kit.both(matte, box(.012, 1.0, .014), w + .002, 1.18, at(1.35), null, '#1b1c1d').both(matte, box(.13, .40, .06, .02), w + .22, 2.02, at(.18), null, dark).both(matte, rod([w * .95, 2.2, at(.3)], [w + .2, 2.2, at(.18)], .014), 0, 0, 0, null, dark);
  for (const x of [-.6, 0, .6]) kit.add(amber, box(.12, .05, .07, .02), x, 2.63, at(.34));
}
function rearLights(kit, z, y = .82) {
  kit.both(tailLamp, box(.24, .12, .04, .015), .84, y, z).both(amber, box(.12, .12, .04, .015), .63, y, z).add(matte, box(2.1, .12, .08), 0, y - .22, z - .02, null, dark);
  plate(kit, y, z + .02);
}
function lorry(kit, colour, load) {
  lorryCab(kit, colour, -3.75);
  kit.both(matte, box(.09, .22, 6.6), .40, .72, .1, null, dark);
  if (load === 'baranda') {
    // Stake-sided farm lorry: timber rails, sacks and green produce.
    kit.add(matte, box(2.34, .12, 5.5), 0, 1.02, .98, null, '#7b5935');
    for (let y = 1.25; y < 2.5; y += .27) {
      kit.both(matte, box(.04, .15, 5.45), 1.14, y, .98, null, y % .5 < .27 ? '#9b7040' : '#875f36');
      for (const z of [-1.74, 3.70]) kit.add(matte, box(2.3, .15, .04), 0, y, z, null, '#8f683b');
    }
    for (let z = -1.7; z < 3.8; z += .9) kit.both(matte, box(.055, 1.55, .08), 1.17, 1.8, z, null, '#5e4327');
    const rand = random(74);
    for (let i = 0; i < 38; i++) kit.add(matte, box(.68, .30, .50, .11), (i % 3 - 1) * .70 + rand() * .1, 1.25 + Math.floor(i / 18) * .30 + rand() * .06, -1.4 + (Math.floor(i / 3) % 6) * .92 + rand() * .2, [0, rand() * .5], ['#cbb27f', '#bda06a', '#d3c094', '#6d8f41'][i % 4]);
  } else {
    kit.add(paint, box(2.36, 2.36, 5.6, .06), 0, 2.24, 1.05, null, '#e6e5dc');
    for (let z = -1.6; z < 3.8; z += .54) kit.both(metal, box(.02, 2.2, .035), 1.18, 2.24, z);
    kit.add(metal, box(2.30, 2.24, .02), 0, 2.24, 3.86).add(matte, box(.025, 2.2, .03), 0, 2.24, 3.875, null, dark);
    for (const side of [-1, 1]) kit.add(lettering('LÁCTEOS EL NORTE', '#e6e5dc', '#27598c', 1024, 128), new THREE.PlaneGeometry(4.4, .56), side * 1.196, 2.5, 1.05, [0, side * Math.PI / 2]);
  }
  rearLights(kit, 3.88);
  return { length: 7.7, width: 2.45, mass: 11500, wheels: [[-2.75, 1.0, .46, .24, true], [2.25, 1.0, .46, .24, true, true]] };
}
function hauler(kit, colour) {
  lorryCab(kit, colour, -3.05, 1.2);
  kit.add(paint, loft([{ z: -1.36, w: 1.16, y0: .8, y1: 2.70, r: .12 }, { z: -.72, w: 1.16, y0: .8, y1: 3.0, r: .14 }]), 0, 0, 0, null, colour).add(paint, loft([{ z: -2.72, w: .98, y0: 2.62, y1: 2.7, r: .03 }, { z: -.76, w: 1.1, y0: 2.62, y1: 3.5, r: .15 }]), 0, 0, 0, null, colour);
  kit.both(matte, box(.09, .24, 5.4), .42, .84, -.25, null, dark).both(metal, cylinder(.29, 1.0, 'z', 20), .92, .70, -.35).both(metal, cylinder(.07, 2.4, 'y', 14), 1.05, 2.0, -.58);
  kit.add(matte, cylinder(.5, .08, 'y', 22), 0, 1.05, 1.35, null, dark);
  return { length: 5.4, width: 2.5, mass: 27000, wheels: [[-2.15, 1.05, .51, .28, true], [.86, 1.04, .51, .28, true, true], [2.08, 1.04, .51, .28, true, true]] };
}
function trailerBody(kit) {
  // Drawn from the kingpin backwards.
  kit.add(paint, box(2.46, 2.72, 11.4, .05), 0, 2.56, 4.75, null, '#dfe2e0');
  for (let z = -.8; z < 10.4; z += .62) kit.both(metal, box(.018, 2.56, .04), 1.235, 2.56, z);
  kit.both(matte, box(.04, .11, 11.3), 1.23, 1.24, 4.75, null, '#a93a31').both(matte, box(.1, .26, 10.8), .46, 1.02, 4.9, null, dark).both(matte, box(.05, .55, 3.0), 1.15, .82, 4.2, null, '#c9cdcb');
  kit.add(metal, box(2.38, 2.6, .02), 0, 2.56, 10.46);
  for (const x of [-.55, .55]) kit.add(metal, rod([x, 1.3, 10.49], [x, 3.8, 10.49], .018));
  for (const side of [-1, 1]) kit.add(lettering('TRANSPORTES DEL PACÍFICO', '#dfe2e0', '#8b2b2b', 1024, 128), new THREE.PlaneGeometry(7.4, .86), side * 1.25, 2.9, 4.8, [0, side * Math.PI / 2]);
  rearLights(kit, 10.50, .98);
  return [[7.75, 1.05, .51, .28, true, true], [9.02, 1.05, .51, .28, true, true]];
}
function rider(kit, z, shirt, helmet) {
  kit.add(matte, loft([{ z: -.12, w: .16, t: .20, y0: 0, y1: .56, r: .09 }, { z: .10, w: .16, t: .20, y0: 0, y1: .54, r: .09 }]), 0, .80, z, [-.18], shirt);
  kit.add(paint, new THREE.SphereGeometry(.145, 14, 10), 0, 1.55, z - .12, null, helmet).add(glass, new THREE.SphereGeometry(.128, 12, 8), 0, 1.55, z - .15);
  kit.both(matte, rod([.21, 1.28, z - .05], [.30, 1.02, z - .36], .05), 0, 0, 0, null, shirt).both(matte, rod([.12, .84, z], [.19, .72, z - .40], .075), 0, 0, 0, null, '#2c3c55').both(matte, rod([.19, .72, z - .40], [.17, .34, z - .20], .06), 0, 0, 0, null, '#2c3c55');
}
function motorbike(kit, colour) {
  kit.add(paint, box(.24, .20, .46, .08), 0, .80, -.14, null, colour).add(matte, box(.24, .09, .66, .04), 0, .80, .42, null, '#1a1b1c').add(metal, box(.24, .28, .34, .05), 0, .44, .06);
  kit.both(metal, rod([.09, .30, -.68], [.10, .98, -.42], .022), 0, 0, 0).add(metal, rod([-.33, 1.02, -.38], [.33, 1.02, -.38], .016)).add(metal, cylinder(.035, .7, 'z', 10), .16, .34, .48);
  kit.add(headlamp, cylinder(.075, .06, 'z', 14), 0, .90, -.54).add(tailLamp, box(.15, .07, .05, .02), 0, .78, .80).add(matte, box(.13, .02, .48), 0, .67, -.66, null, dark);
  rider(kit, .26, '#b8503b', '#e9e6dc');
  return { length: 2.05, width: .75, mass: 230, wheels: [[-.68, 0, .30, .09, false], [.64, 0, .30, .11, false]] };
}
function mototaxi(kit, colour) {
  // Three-wheel "caponera" with canvas roof.
  kit.add(paint, loft([{ z: -1.36, w: .16, y0: .42, y1: .86, r: .09 }, { z: -.95, w: .42, y0: .32, y1: 1.02, r: .13 }, { z: -.72, w: .54, y0: .30, y1: 1.06, r: .1 }]), 0, 0, 0, null, colour);
  kit.add(paint, box(1.22, .10, 1.95, .03), 0, .34, .28, null, colour).both(paint, box(.05, .46, .95, .02), .60, .60, .74, null, colour).add(paint, box(1.22, .62, .06, .02), 0, .66, 1.24, null, colour);
  kit.add(matte, loft([{ z: -.80, w: .54, y0: 1.66, y1: 1.72, r: .02 }, { z: -.3, w: .62, y0: 1.70, y1: 1.80, r: .04 }, { z: 1.30, w: .62, y0: 1.68, y1: 1.79, r: .04 }]), 0, 0, 0, null, '#22292d').add(matte, box(1.18, .72, .03), 0, 1.34, 1.27, null, '#22292d');
  kit.both(metal, rod([.52, 1.02, -.78], [.54, 1.70, -.62], .02), 0, 0, 0).both(metal, rod([.60, .40, .24], [.60, 1.70, .24], .02), 0, 0, 0).both(metal, rod([.60, .8, 1.22], [.60, 1.70, 1.22], .02), 0, 0, 0);
  kit.add(glass, box(.98, .62, .016), 0, 1.36, -.72, [.22]).add(headlamp, cylinder(.09, .05, 'z', 16), 0, .84, -1.36).both(tailLamp, box(.12, .16, .03, .01), .50, .62, 1.28).add(matte, box(1.05, .16, .42, .05), 0, .66, .82, null, '#7d2f2b');
  rider(kit, .0, '#d8cf9d', '#3d3029');
  return { length: 2.75, width: 1.3, mass: 420, wheels: [[-1.05, 0, .22, .10, false], [.80, .52, .22, .12, false]] };
}

const builders = {
  'sedán': kit => car(kit, '#b9c0c2', false), 'sedán rojo': kit => car(kit, '#8f2f2b', false), 'taxi': kit => car(kit, '#e8e6da', false),
  'camioneta': kit => car(kit, '#5c6b70', true), 'camioneta blanca': kit => car(kit, '#e7e6df', true),
  'bus amarillo': kit => bus(kit, { base: '#e2a11f', band: '#234f93', skirt: '#a92f28', name: 'DIOS ES AMOR', sign: 'RUTEADO' }),
  'bus azul': kit => bus(kit, { base: '#eceade', band: '#1f61a8', skirt: '#1f61a8', name: 'LA BENDICIÓN', sign: 'EXPRESO' }),
  'bus rojo': kit => bus(kit, { base: '#b32f2a', band: '#f0b72e', skirt: '#1f5f45', name: 'EL VIAJERO', sign: 'RUTEADO' }),
  'camión de baranda': kit => lorry(kit, '#2d6a93', 'baranda'), 'camión de reparto': kit => lorry(kit, '#e5e4dc', 'furgón'),
  'rastra': kit => hauler(kit, '#a83a2e'), 'moto': kit => motorbike(kit, '#b02e28'), 'mototaxi': kit => mototaxi(kit, '#c43a2f'),
};
export const trafficTypes = Object.keys(builders);

function placeWheels(group, wheels, list) {
  for (const [z, x, radius, width, heavy, dual] of list) {
    const parts = wheelParts(radius, width, heavy);
    for (const side of x ? [-1, 1] : [0]) {
      const rotor = new THREE.Group();
      rotor.position.set(side * x, radius, z);
      group.add(rotor); wheels.push({ rotor, radius });
      for (const [geometry, material] of [[parts.rubber, rubber], [parts.metal, metal]]) {
        const m = new THREE.Mesh(geometry, material);
        m.castShadow = geometry === parts.rubber; m.receiveShadow = true;
        rotor.add(m);
        if (dual && geometry === parts.rubber) { const inner = m.clone(); inner.position.x = -side * (width + .04); rotor.add(inner); }
      }
    }
  }
}
const blob = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
export function createVehicle(scene, type) {
  blob.map ??= canvasTexture(64, 64, c => {
    const g = c.createRadialGradient(32, 32, 4, 32, 32, 31);
    g.addColorStop(0, '#0c1108a8'); g.addColorStop(.55, '#0c110870'); g.addColorStop(1, '#0c110800');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  });
  const body = new THREE.Group(), kit = new Kit(), wheels = [], tail = tailLamp.clone();
  const spec = builders[type](kit);
  kit.build(body, { skipShadow: [glass, metal, headlamp, tailLamp, amber] });
  placeWheels(body, wheels, spec.wheels);
  let trailer = null, length = spec.length;
  if (type === 'rastra') {
    trailer = new THREE.Group();
    const back = new Kit(), axles = trailerBody(back);
    back.build(trailer, { skipShadow: [metal, tailLamp, amber] });
    placeWheels(trailer, wheels, axles);
    trailer.userData = { hitch: 1.35, base: 8.4 };
    scene.add(trailer);
    length = 15.2;
  }
  for (const group of trailer ? [body, trailer] : [body]) {
    group.traverse(o => { if (o.material === tailLamp) o.material = tail; });
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(spec.width + 1.1, (group === trailer ? 12.6 : spec.length) + 1.2).rotateX(-Math.PI / 2), blob);
    pad.position.set(0, .03, group === trailer ? 4.8 : 0); pad.renderOrder = 1;
    group.add(pad);
  }
  scene.add(body);
  // Distances ahead of and behind the drawing origin, along the lane.
  const nose = type === 'rastra' ? 3.1 : length / 2, rear = length - nose;
  return { type, body, trailer, wheels, tail, length, nose, rear, width: spec.width, mass: spec.mass, heavy: spec.mass > 9000 };
}
