import * as THREE from 'three';
import { Kit, arch, box, canvasTexture, cylinder, loft, random, rod, standard, wheelParts } from './shapes.js';

const HITCH = 2.78;

function livery(rear) {
  return canvasTexture(1024, rear ? 1024 : 384, (c, w, h) => {
    const rand = random(rear ? 185 : 337), paint = c.createLinearGradient(0, 0, 0, h);
    for (const [stop, colour] of [[0, '#93343d'], [.3, '#893238'], [.8, '#74272e'], [1, '#572a2b']]) paint.addColorStop(stop, colour);
    c.fillStyle = paint;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 3300; i++) {
      c.fillStyle = ['#190d1018', '#d1847326', '#38131b30', '#dcb19818'][i % 4];
      c.fillRect(rand() * w, rand() * h, .5 + rand() * 3, 1 + rand() * (i % 6 ? 13 : 60));
    }
    for (let i = 0; i < 26; i++) {
      const x = rand() * w, rust = c.createLinearGradient(0, h, 0, h * .55);
      rust.addColorStop(0, '#3b1f1680'); rust.addColorStop(1, '#3b1f1600');
      c.fillStyle = rust; c.fillRect(x, h * .5, 2 + rand() * 9, h * .5);
    }
    c.fillStyle = '#eee7cf';
    if (rear) {
      c.fillStyle = '#2c181a'; c.fillRect(w / 2 - 8, 0, 16, h); c.fillStyle = '#eee7cf';
      c.font = 'bold 47px monospace'; c.fillText('NICU 505278', 567, 135);
      c.font = 'bold 38px monospace'; c.fillText('22G1', 674, 191);
      c.font = 'bold 30px monospace';
      ['MAX GR  30 480 KG', 'TARA     3 940 KG', 'NETO    26 540 KG'].forEach((line, i) => c.fillText(line, 571, 347 + i * 39));
      c.fillStyle = '#d9d7c4'; c.fillRect(66, 313, 270, 112);
      c.fillStyle = '#283e3d'; c.textAlign = 'center'; c.font = 'bold 31px sans-serif';
      c.fillText('CAFÉ DE', 201, 360); c.fillText('NICARAGUA', 201, 399);
    } else {
      c.textAlign = 'center';
      c.font = 'bold 84px Georgia'; c.fillText('CAFÉ DE NICARAGUA', w / 2, 190, w * .82);
      c.font = 'bold 31px sans-serif'; c.fillText('GRANADA  •  ESTELÍ  •  MATAGALPA', w / 2, 243);
      c.font = 'bold 18px monospace'; c.fillText('NICU 505278', w * .89, 45);
    }
  });
}
// Trapezoid ribs like a real container wall, facing +Z, with the livery laid across them.
function corrugated(length, height, pitch = .28, depth = .036) {
  const position = [], uv = [], count = Math.round(length / pitch), step = length / count;
  for (let i = 0; i < count; i++) {
    const x = -length / 2 + i * step;
    const profile = [[0, 0], [.26, 0], [.5, -depth], [.76, -depth], [1, 0]].map(([k, z]) => [x + k * step, z]);
    for (let k = 1; k < profile.length; k++) {
      const [a, za] = profile[k - 1], [b, zb] = profile[k], low = -height / 2, high = height / 2;
      for (const [px, py, pz] of [[a, low, za], [b, low, zb], [b, high, zb], [a, low, za], [b, high, zb], [a, high, za]]) {
        position.push(px, py, pz);
        uv.push(px / length + .5, py / height + .5);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

const DIAL_START = 2.36, DIAL_SWEEP = 4.72;
function dashboardFace() {
  return canvasTexture(1024, 320, (c, w, h) => {
    c.fillStyle = '#17191a'; c.fillRect(0, 0, w, h);
    const dial = (x, y, r, marks, label, red) => {
      const metal = c.createLinearGradient(x - r, y - r, x + r, y + r);
      metal.addColorStop(0, '#d5dadb'); metal.addColorStop(.5, '#6c7375'); metal.addColorStop(1, '#c5cccd');
      c.fillStyle = metal; c.beginPath(); c.arc(x, y, r + 7, 0, 7); c.fill();
      c.fillStyle = '#0d0f10'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
      if (red) { c.strokeStyle = '#c83c2c'; c.lineWidth = 6; c.beginPath(); c.arc(x, y, r - 7, DIAL_START + DIAL_SWEEP * red, DIAL_START + DIAL_SWEEP); c.stroke(); }
      c.textAlign = 'center'; c.textBaseline = 'middle';
      for (let i = 0; i < marks.length * 2 - 1; i++) {
        const a = DIAL_START + DIAL_SWEEP * i / (marks.length * 2 - 2), major = i % 2 === 0;
        c.strokeStyle = '#f2f0dc'; c.lineWidth = major ? 4 : 2;
        c.beginPath(); c.moveTo(x + Math.cos(a) * (r - 4), y + Math.sin(a) * (r - 4));
        c.lineTo(x + Math.cos(a) * (r - (major ? 18 : 11)), y + Math.sin(a) * (r - (major ? 18 : 11))); c.stroke();
        if (major) { c.fillStyle = '#f2f0dc'; c.font = `bold ${r * .19 | 0}px sans-serif`; c.fillText(marks[i / 2], x + Math.cos(a) * (r * .64), y + Math.sin(a) * (r * .64)); }
      }
      c.fillStyle = '#b9c6b8'; c.font = `bold ${r * .16 | 0}px sans-serif`; c.fillText(label, x, y + r * .48);
    };
    dial(338, 160, 132, [0, 20, 40, 60, 80, 100, 120], 'km/h');
    dial(662, 160, 132, [0, 5, 10, 15, 20, 25], 'rpm ×100', .84);
    dial(110, 86, 62, [0, 60, 120], 'AIRE'); dial(110, 236, 62, ['F', '', 'C'], 'FRENOS', .7);
    dial(890, 86, 62, [0, '', 100], 'ACEITE'); dial(890, 236, 62, ['E', '', 'F'], 'DIÉSEL');
    for (const [i, colour] of ['#4fa35d', '#e2a83e', '#4b88c8', '#c84a38'].entries()) { c.fillStyle = colour; c.fillRect(456 + i * 29, 290, 18, 9); }
  });
}

export function createTruck(scene) {
  const tractor = new THREE.Group(), trailer = new THREE.Group();
  scene.add(tractor, trailer);
  const paint = new THREE.MeshPhysicalMaterial({ color: '#1c4a7d', roughness: .30, metalness: .14, clearcoat: 1, clearcoatRoughness: .1 });
  const chrome = standard('#dfe4e8', .16, .96), steel = standard('#aab2b7', .36, .8), frame = standard('#24282a', .62, .35);
  const black = standard('#191b1c', .82), stripe = standard('#f0e8d2', .42, .1), gold = standard('#c5933f', .4, .4);
  const rubber = standard('#26272a', .93), glass = new THREE.MeshPhysicalMaterial({ color: '#16282d', roughness: .06, metalness: .1, transparent: true, opacity: .56, clearcoat: 1 });
  const lens = standard('#f7f4e4', .14, .2, { emissive: '#fff0c6', emissiveIntensity: .5 });
  const amber = standard('#f0a32e', .35, 0, { emissive: '#f08a1c', emissiveIntensity: .75 });
  const brakeLight = standard('#a8261c', .34, 0, { emissive: '#ff2412', emissiveIntensity: .24 });
  const wheels = [], front = [], suspension = [];

  for (const body of [tractor, trailer]) {
    const isTractor = body === tractor;
    const kit = new Kit();
    for (const [index, z] of (isTractor ? [-2.05, 1.93, 3.19] : [6, 7.26]).entries()) {
      const steerAxle = isTractor && index === 0;
      kit.add(frame, cylinder(.075, 2.0, 'x', 10), 0, .53, z);
      if (!steerAxle) kit.add(frame, new THREE.SphereGeometry(.21, 14, 10), 0, .54, z);
      for (const side of [-1, 1]) {
        const pivot = new THREE.Group(), rotor = new THREE.Group();
        pivot.position.set(side * (steerAxle ? 1.04 : 1.09), .535, z);
        body.add(pivot); pivot.add(rotor); wheels.push(rotor);
        suspension.push({ pivot, body, x: pivot.position.x, z });
        if (steerAxle) front.push(pivot);
        const parts = wheelParts(.52, .29, true);
        for (const x of steerAxle ? [0] : [0, -side * .33]) {
          for (const [geometry, material] of [[parts.rubber, rubber], [parts.metal, isTractor ? chrome : steel], [parts.dark, black]]) {
            if (x && geometry !== parts.rubber) continue;
            const m = new THREE.Mesh(geometry, material);
            m.position.x = x; m.castShadow = geometry === parts.rubber; m.receiveShadow = true;
            rotor.add(m);
          }
        }
        // Leaf pack, air bag and brake chamber.
        for (let leaf = 0; leaf < 4; leaf++) kit.add(frame, box(.09, .022, 1.02 - leaf * .19), side * .55, .67 + leaf * .025, z);
        kit.add(black, cylinder(.125, .17, 'y', 14), side * .55, .84, z + .33);
        kit.add(steel, cylinder(.085, .16, 'z', 12), side * .40, .60, z - .24);
      }
    }
    kit.build(body);
  }

  const k = new Kit();
  k.both(frame, box(.09, .27, 7.15), .42, .86, .35);
  for (const z of [-2.9, -1.2, .4, 1.4, 2.5, 3.8]) k.add(frame, box(.84, .17, .09), 0, .86, z);
  k.add(frame, cylinder(.52, .07, 'y', 26), 0, 1.09, HITCH).add(frame, box(1.05, .1, .75), 0, 1.02, HITCH);
  // Long hood with a raised centre, louvres and an upright chrome grille.
  k.add(paint, loft([{ z: -3.23, w: .55, t: .46, y0: .98, y1: 1.76, r: .12 }, { z: -3.05, w: .60, t: .52, y0: .92, y1: 1.86, r: .16 },
    { z: -2.2, w: .74, t: .61, y0: .92, y1: 1.98, r: .20 }, { z: -1.32, w: .92, t: .78, y0: .92, y1: 2.08, r: .22 }]));
  k.add(paint, loft([{ z: -3.18, w: .16, y0: 1.72, y1: 1.79, r: .03 }, { z: -2.2, w: .21, y0: 1.92, y1: 2.03, r: .04 }, { z: -1.34, w: .27, y0: 2.0, y1: 2.12, r: .05 }]));
  k.add(chrome, box(1.02, 1.03, .10, .05), 0, 1.36, -3.27).add(black, box(.88, .88, .04), 0, 1.36, -3.315);
  for (let x = -.40; x <= .41; x += .058) k.add(chrome, box(.018, .87, .03), x, 1.36, -3.338);
  k.add(chrome, box(.90, .035, .036), 0, 1.36, -3.345).add(gold, box(.27, .085, .03, .012), 0, 1.86, -3.20, [-.2]);
  for (let i = 0; i < 6; i++) k.both(black, box(.014, .028, .34), .705 + i * .012, 1.60 - i * .055, -1.9 + i * .02);
  // Bumper, lights and front mudguards.
  k.add(chrome, loft([{ z: -3.52, w: 1.10, y0: .50, y1: .86, r: .07 }, { z: -3.40, w: 1.22, y0: .46, y1: .90, r: .08 }, { z: -3.24, w: 1.23, y0: .46, y1: .90, r: .08 }]));
  k.add(black, box(.62, .13, .02), 0, .68, -3.525).both(lens, cylinder(.065, .03, 'z', 16), .62, .68, -3.525).both(chrome, cylinder(.082, .025, 'z', 16), .62, .68, -3.515);
  k.both(paint, arch(.74, .60, .46, -.34, Math.PI + .12), .985, .55, -2.05);
  k.both(paint, loft([{ z: -3.02, w: .20, y0: .74, y1: 1.06, r: .08 }, { z: -2.62, w: .24, y0: .92, y1: 1.18, r: .10 }]), .92, 0, 0);
  k.both(chrome, box(.36, .30, .20, .05), .84, 1.24, -3.05).both(black, box(.31, .25, .02, .009), .84, 1.24, -3.158);
  for (const dx of [-.075, .075]) k.both(lens, cylinder(.066, .025, 'z', 18), .84 + dx, 1.25, -3.17);
  k.both(amber, box(.10, .055, .16, .02), 1.10, 1.30, -2.42);
  k.both(chrome, cylinder(.18, .62, 'y', 20), 1.02, 1.63, -1.10).both(steel, cylinder(.185, .035, 'y', 20), 1.02, 1.86, -1.10).both(steel, cylinder(.185, .035, 'y', 20), 1.02, 1.42, -1.10);
  // Cab shell: doors, cowl, pillars and roof are separate panels around a real interior.
  k.add(paint, box(2.0, .16, .22, .05), 0, 2.06, -1.32).add(paint, box(1.96, 1.0, .05), 0, 1.5, -1.33);
  k.both(paint, box(.07, 1.10, 1.62, .03), 1.02, 1.52, -.47).both(paint, box(.075, .86, .08, .025), 1.0, 2.48, .30);
  k.both(paint, rod([1.0, 2.08, -1.33], [.95, 2.90, -1.04], .048), 0, 0, 0);
  k.both(paint, rod([.99, 2.08, -.86], [.97, 2.88, -.86], .018), 0, 0, 0);
  k.both(black, box(.075, .012, 1.5), 1.024, 2.02, -.47).both(black, box(.076, 1.02, .012), 1.024, 1.50, .27).both(black, box(.076, 1.02, .012), 1.024, 1.50, -1.17);
  k.both(chrome, box(.03, .045, .19, .012), 1.066, 1.90, .06);
  const roof = [{ z: -1.14, w: .97, t: .93, y0: 2.84, y1: 2.95, r: .04 }, { z: -.72, w: 1.03, t: .97, y0: 2.84, y1: 3.16, r: .11 }, { z: .34, w: 1.05, t: 1.0, y0: 2.84, y1: 3.68, r: .2 }];
  k.add(paint, loft(roof)).add(paint, loft([{ z: .33, w: 1.11, t: 1.02, y0: .98, y1: 3.70, r: .2 }, { z: 1.50, w: 1.12, t: 1.04, y0: .98, y1: 3.80, r: .22 }, { z: 1.60, w: 1.07, t: .98, y0: 1.04, y1: 3.72, r: .2 }]));
  k.add(chrome, loft([{ z: -1.50, w: 1.0, y0: 2.74, y1: 2.77, r: .012 }, { z: -1.10, w: 1.0, y0: 2.86, y1: 2.90, r: .015 }]));
  for (const [x, z, y] of [[-.78, -1.02, 3.01], [-.39, -1.02, 3.03], [0, -1.02, 3.03], [.39, -1.02, 3.03], [.78, -1.02, 3.01]]) k.add(amber, box(.11, .06, .13, .025), x, y, z);
  k.both(stripe, box(.012, .07, 1.58), 1.062, 1.74, -.47).both(gold, box(.012, .026, 1.58), 1.062, 1.66, -.47);
  k.both(stripe, box(.012, .07, 1.12), 1.118, 1.74, .95).both(gold, box(.012, .026, 1.12), 1.118, 1.66, .95);
  k.both(glass, box(.014, .30, .38, .006), 1.09, 2.72, .92);
  // Tanks, steps, stacks, mirrors and rear furniture.
  k.both(chrome, cylinder(.31, 1.42, 'z', 26), .98, .72, .30);
  for (const z of [-.22, .82]) k.both(steel, new THREE.TorusGeometry(.316, .018, 6, 26), .98, .72, z);
  k.both(steel, box(.34, .035, .78, .012), 1.07, .98, -.12).both(steel, box(.30, .035, .56, .012), 1.10, .62, -.86).both(chrome, box(.26, .34, .56, .04), .98, .82, -.86);
  k.both(chrome, cylinder(.082, 2.95, 'y', 18), 1.13, 2.52, 1.74).both(black, cylinder(.066, .012, 'y', 16), 1.13, 4.0, 1.74);
  k.both(steel, cylinder(.125, 1.25, 'y', 18), 1.13, 1.95, 1.74);
  for (const z of [-.95, -.80]) k.both(chrome, rod([1.02, 2.80, z], [1.36, 2.72, z], .014), 0, 0, 0).both(chrome, rod([1.02, 2.16, z], [1.36, 2.24, z], .014), 0, 0, 0);
  k.both(chrome, box(.20, .46, .085, .035), 1.38, 2.52, -.87).both(chrome, box(.18, .15, .08, .035), 1.38, 2.18, -.87);
  k.add(chrome, rod([-.52, 3.32, -.42], [-.52, 3.32, .1], .045), 0, 0, 0).add(chrome, cylinder(.085, .16, 'z', 14, .03), -.52, 3.32, -.48);
  k.add(chrome, rod([-.30, 3.36, -.32], [-.30, 3.36, .1], .04), 0, 0, 0).add(chrome, cylinder(.075, .14, 'z', 14, .03), -.30, 3.36, -.38);
  k.both(black, arch(.67, .64, .60, .12, Math.PI - .5), .93, .55, 1.93).both(black, arch(.67, .64, .60, .5, Math.PI - .12), .93, .55, 3.19);
  k.both(black, box(.58, .58, .022), .93, .60, 3.99).both(brakeLight, cylinder(.055, .03, 'z', 14), .62, .92, 3.98);
  for (const [i, colour] of [black, gold, paint].entries()) k.add(colour, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-.2 + i * .2, 1.7, 1.63], [-.2 + i * .2, 1.25, 1.95], [-.15 + i * .15, 1.3, 2.2]].map(p => new THREE.Vector3(...p))), 12, .014, 6));
  k.build(tractor);
  const windshield = [];
  const pane = new Kit();
  pane.both(glass, box(.90, .84, .016, .006), .46, 2.46, -1.19, [.335]);
  pane.both(glass, box(.012, .74, 1.12, .005), 1.0, 2.46, -.28);
  const panes = pane.build(new THREE.Group(), { shadow: false });
  tractor.add(panes); windshield.push(panes);
  tractor.add(new Kit().add(black, box(.028, .84, .028), 0, 2.46, -1.19, [.335]).build());

  // Interior.
  const cabin = new THREE.Group();
  tractor.add(cabin);
  const vinyl = standard('#4a4038', .74), soft = standard('#8a7963', .86), dark = standard('#1d1f20', .72), wood = standard('#6b4226', .34, .06);
  const cloth = standard('#ffffff', .94, 0, { map: canvasTexture(128, 128, (c, w, h) => {
    c.fillStyle = '#3f4a57'; c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) { c.fillStyle = x % 32 ? '#33404f' : '#7b2f35'; c.fillRect(x, 0, 7, h); }
    for (let y = 0; y < h; y += 2) { c.fillStyle = '#ffffff0b'; c.fillRect(0, y, w, 1); }
  }) });
  const inside = new Kit();
  inside.add(dark, box(1.96, .05, 1.8), 0, 1.16, -.44).add(soft, box(1.9, .05, 1.42), 0, 2.86, -.38);
  inside.add(soft, box(1.98, 1.75, .04), 0, 2.02, .325).add(vinyl, box(.74, 1.5, .05, .02), 0, 2.0, .29);
  inside.both(vinyl, box(.05, .88, 1.5, .02), .965, 1.60, -.47).both(soft, box(.085, .10, .72, .03), .93, 1.88, -.38).both(wood, box(.02, .05, 1.36), .935, 2.0, -.47);
  inside.both(chrome, box(.03, .03, .14, .01), .925, 1.76, -.72).both(dark, cylinder(.085, .015, 'x', 18), .935, 1.44, -.80);
  inside.add(vinyl, loft([{ z: -1.28, w: .95, y0: 1.40, y1: 2.10, r: .05 }, { z: -1.02, w: .95, y0: 1.50, y1: 2.13, r: .07 }, { z: -.90, w: .95, y0: 1.58, y1: 2.06, r: .06 }]));
  inside.add(dark, loft([{ z: -1.12, w: .47, y0: 1.95, y1: 2.18, r: .06 }, { z: -.86, w: .45, y0: 1.80, y1: 2.215, r: .05 }]), -.46, 0, 0);
  inside.add(wood, box(1.02, .30, .02, .008), .42, 1.86, -.893).add(dark, box(.40, .13, .03, .012), .24, 1.92, -.885).add(chrome, box(.36, .012, .035), .24, 1.985, -.885);
  for (let i = 0; i < 7; i++) inside.add(i % 3 ? chrome : amber, box(.024, .05, .03, .008), .02 + i * .062, 1.79, -.875);
  for (const x of [-.86, .56, .82]) for (let i = 0; i < 4; i++) inside.add(dark, box(.17, .013, .03), x, 1.97 - i * .026, -.88);
  inside.add(wood, box(.36, .24, .025, .01), .72, 1.68, -.884).add(chrome, box(.07, .02, .03), .72, 1.77, -.868);
  for (const x of [-.46, .50]) {
    inside.add(dark, box(.40, .26, .42, .05), x, 1.32, -.10).add(cloth, box(.52, .17, .54, .07), x, 1.62, -.12, [.08]);
    inside.add(cloth, box(.50, .72, .16, .07), x, 2.00, .19, [.14]).add(cloth, box(.30, .20, .11, .05), x, 2.46, .245, [.1]);
    inside.both(vinyl, box(.07, .50, .13, .03), x < 0 ? -.71 : .75, 1.98, .15).add(vinyl, box(.065, .06, .34, .025), x + .29, 1.86, -.02);
  }
  inside.both(soft, box(.62, .012, .20, .005), .47, 2.775, -.96, [.35]).add(dark, box(.40, .20, .30, .04), 0, 2.80, -.35);
  for (const [x, w, y] of [[-.62, .08, 1.30], [-.42, .09, 1.29], [-.24, .07, 1.31]]) inside.add(steel, box(w, .13, .02, .008), x, y, -1.03, [-.5]);
  inside.add(dark, loft([{ z: -1.02, w: .08, y0: 1.72, y1: 1.86, r: .05 }, { z: -.70, w: .065, y0: 1.90, y1: 2.02, r: .05 }]), -.46, 0, 0);
  // Blue and white windscreen fringe, a familiar touch in Central American cabs.
  for (let i = 0; i < 46; i++) inside.add(i % 6 < 3 ? standardBlue : standardWhite, new THREE.ConeGeometry(.013, .07, 5), -.90 + i * .04, 2.755 - (i % 2) * .008, -1.07, [Math.PI]);
  inside.build(cabin, { shadow: false });

  const faces = new THREE.Group();
  faces.position.set(-.46, 2.02, -.852);
  faces.rotation.x = -.19;
  cabin.add(faces);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(.80, .25), new THREE.MeshStandardMaterial({ map: dashboardFace(), roughness: .5, emissive: '#ffffff', emissiveIntensity: .28 }));
  face.material.emissiveMap = face.material.map;
  faces.add(face);
  const needleMaterial = standard('#ff6a35', .5, 0, { emissive: '#ff5a22', emissiveIntensity: .7 });
  const needles = {};
  for (const [name, px, py, r] of [['speed', 338, 160, 118], ['rpm', 662, 160, 118], ['air', 110, 86, 52], ['heat', 110, 236, 52], ['oil', 890, 86, 52], ['fuel', 890, 236, 52]]) {
    const pivot = new THREE.Group(), length = r / 1024 * .8;
    pivot.position.set((px / 1024 - .5) * .8, (.5 - py / 320) * .25, .004);
    pivot.add(new THREE.Mesh(box(length * 1.12, r > 60 ? .0042 : .003, .002).translate(length * .44, 0, 0), needleMaterial));
    pivot.add(new THREE.Mesh(cylinder(r > 60 ? .008 : .005, .005, 'z', 12), dark));
    faces.add(pivot);
    needles[name] = value => { pivot.rotation.z = -(DIAL_START + DIAL_SWEEP * Math.max(0, Math.min(1.03, value))); };
  }
  needles.oil(.62); needles.fuel(.78);

  const steering = new THREE.Group(), rim = new Kit();
  steering.position.set(-.46, 2.00, -.62);
  steering.rotation.x = -.58;
  cabin.add(steering);
  rim.add(dark, new THREE.TorusGeometry(.232, .0165, 10, 44)).add(dark, cylinder(.062, .05, 'z', 20), 0, 0, -.012).add(gold, cylinder(.032, .008, 'z', 18), 0, 0, .016);
  for (const a of [0, Math.PI, -Math.PI / 2]) rim.add(steel, box(.18, .028, .012, .005).translate(.135, 0, -.006), 0, 0, 0, [0, 0, a]);
  rim.build(steering, { shadow: false });
  const shifter = new THREE.Group();
  shifter.position.set(.02, 1.18, -.52);
  cabin.add(shifter);
  new Kit().add(black, cylinder(.075, .14, 'y', 14, .03), 0, .06, 0).add(chrome, rod([0, .1, 0], [-.03, .62, .07], .012)).add(dark, new THREE.SphereGeometry(.036, 16, 12), -.03, .65, .073).add(chrome, box(.012, .03, .03, .004), -.066, .62, .073).build(shifter, { shadow: false });
  const charm = new THREE.Group();
  charm.position.set(.03, 2.80, -1.0);
  cabin.add(charm);
  new Kit().add(gold, cylinder(.0025, .15, 'y', 5), 0, -.075, 0).add(gold, box(.012, .072, .009), 0, -.18, 0).add(gold, box(.044, .012, .009), 0, -.168, 0).build(charm, { shadow: false });

  // Container and skeletal chassis.
  const c = new Kit(), wine = standard('#74303a', .62, .28), middle = 4.02, length = 9.28;
  c.both(frame, box(.11, .28, 9.0), .46, .86, middle).add(frame, box(2.3, .12, .14), 0, 1.08, 8.5).add(frame, box(2.3, .12, .14), 0, 1.08, -.45);
  for (let z = .3; z < 8.6; z += .92) c.add(frame, box(2.2, .10, .08), 0, 1.06, z);
  c.add(wine, box(2.40, .14, length), 0, 1.20, middle).add(wine, box(2.42, .10, length), 0, 4.08, middle).add(wine, box(2.36, .03, length - .1), 0, 4.10, middle);
  c.add(wine, corrugated(2.3, 2.86), 0, 2.64, middle - length / 2 + .02, [0, Math.PI]);
  for (let i = 0; i < 32; i++) c.add(wine, box(2.26, .025, .10), 0, 4.128, -.42 + i * .282);
  c.both(wine, box(.10, 2.98, .12), 1.17, 2.65, middle - length / 2 + .06).both(wine, box(.10, 2.98, .12), 1.17, 2.65, middle + length / 2 - .06);
  for (const y of [1.20, 4.08]) for (const z of [middle - length / 2 + .08, middle + length / 2 - .08]) c.both(steel, box(.12, .12, .18, .012), 1.165, y, z);
  for (let i = 0; i < 13; i++) c.both(i % 2 ? stripe : brakeLight, box(.010, .05, .25), 1.21, 1.185, -.2 + .7 * i);
  const back = middle + length / 2;
  for (const x of [-.70, -.17, .17, .70]) {
    c.add(steel, rod([x, 1.30, back + .035], [x, 3.98, back + .035], .017));
    for (const y of [1.45, 2.4, 3.8]) c.add(steel, box(.075, .05, .035), x, y, back + .03);
    c.add(steel, box(.20, .034, .024, .008), x + (x < 0 ? .1 : -.1), 1.95, back + .062);
  }
  for (const y of [1.55, 2.2, 3.1, 3.75]) c.both(wine, box(.14, .09, .05, .012), 1.10, y, back + .02);
  c.both(steel, box(.06, .72, .06), .62, .58, 1.72).both(steel, box(.24, .03, .24), .62, .22, 1.72);
  c.add(chrome, box(2.34, .15, .10, .025), 0, .60, back + .02).add(frame, box(2.30, .20, .05), 0, .92, back + .02);
  for (const [x, lamp] of [[.66, brakeLight], [.82, amber], [.98, brakeLight]]) c.both(lamp, cylinder(.058, .035, 'z', 16), x, .92, back + .055).both(black, cylinder(.068, .02, 'z', 16), x, .92, back + .048);
  c.both(amber, box(.10, .05, .03, .01), 1.05, 4.02, back + .03).both(black, box(.56, .56, .022), .92, .52, 7.98);
  c.both(black, arch(.66, .635, .60, .2, Math.PI - .5), .93, .55, 6).both(black, arch(.66, .635, .60, .5, Math.PI - .2), .93, .55, 7.26);
  c.build(trailer);
  const wall = corrugated(9.08, 2.80), sideMap = livery(false), rearMap = livery(true);
  const decal = (geometry, map, x, y, z, turn) => {
    const m = new THREE.Mesh(geometry, standard('#ffffff', .66, .12, { map }));
    m.position.set(x, y, z); m.rotation.y = turn; m.castShadow = m.receiveShadow = true;
    trailer.add(m);
  };
  for (const side of [-1, 1]) decal(wall, sideMap, side * 1.185, 2.64, middle, side * Math.PI / 2);
  decal(corrugated(2.24, 2.78, .56, .022), rearMap, 0, 2.64, back + .012, 0);
  decal(new THREE.PlaneGeometry(.37, .13), canvasTexture(160, 56, (x, w, h) => {
    x.fillStyle = '#e3e4db'; x.fillRect(0, 0, w, h); x.textAlign = 'center';
    x.fillStyle = '#285e9b'; x.fillRect(0, 0, w, 7); x.fillRect(0, h - 7, w, 7);
    x.fillStyle = '#344350'; x.font = 'bold 11px sans-serif'; x.fillText('NICARAGUA', w / 2, 19);
    x.fillStyle = '#252c2e'; x.font = 'bold 25px monospace'; x.fillText('GR 50528', w / 2, 43);
  }), 0, .92, back + .052, 0);

  const shade = canvasTexture(128, 128, ctx => {
    const g = ctx.createRadialGradient(64, 64, 7, 64, 64, 62);
    g.addColorStop(0, '#0c1108a0'); g.addColorStop(.5, '#0c110878'); g.addColorStop(1, '#0c110800');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  });
  const shadowMaterial = new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const contacts = [[tractor, 3.7, 9.4, .2], [trailer, 3.8, 11.6, middle]].map(([body, w, d, z]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), shadowMaterial);
    m.position.set(0, .03, z); m.renderOrder = 1; body.add(m);
    return m;
  });
  return { tractor, trailer, wheels, front, suspension, windshield, cabin, steering, brakeLight, needles, shifter, charm, contacts };
}
const standardBlue = standard('#2f6fc0', .8), standardWhite = standard('#efeee6', .8);
