// The studio world: cyclorama, light, the first prototype, B1 (team CAD), work-package filaments.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { E, V, WPC, LAYER_NOEDGE, clamp, lerp, out, io, ramp } from './engine.js';
import { protoBuggy, testSheet } from './proto.js';

export const W = {};
const BG = new THREE.Color('#e9edf1');

// ---------------------------------------------------------------- studio
function studio() {
  const s = E.scene; s.background = BG; s.fog = new THREE.Fog(BG, 3200, 9000);
  // infinity cove: floor sweeping up into a back wall
  const prof = []; const R = 2600;
  prof.push([9000, 0]); prof.push([-2400, 0]);
  for (let i = 1; i <= 16; i++) { const a = i / 16 * Math.PI / 2; prof.push([-2400 - Math.sin(a) * R, R - Math.cos(a) * R]); }
  prof.push([-2400 - R, 9000]);
  const pos = [], idx = [], X = 20000;
  prof.forEach(([z, y]) => pos.push(-X, y, z, X, y, z));
  for (let i = 0; i < prof.length - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const cove = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#eef1f4', roughness: 1, side: THREE.DoubleSide }));
  cove.receiveShadow = true; s.add(cove);
  // faint 10 mm / 100 mm technical grid near the subject
  const grid = new THREE.GridHelper(4000, 40, '#cfd6dd', '#dde2e7'); grid.position.y = .4; grid.material.transparent = true; grid.material.opacity = .32;
  grid.layers.set(LAYER_NOEDGE); s.add(grid); W.grid = grid;
  s.add(new THREE.HemisphereLight('#ffffff', '#c6cdd6', .85));
  const key = new THREE.DirectionalLight('#fff8f0', 2.6); key.position.set(-700, 1400, 900); key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096); Object.assign(key.shadow.camera, { left: -700, right: 700, top: 700, bottom: -700, near: 100, far: 4000 });
  key.shadow.bias = -0.0002; key.shadow.normalBias = .6; key.shadow.radius = 5; key.shadow.blurSamples = 16;
  s.add(key, key.target); W.key = key;
  const rim = new THREE.DirectionalLight('#dbe6ff', 1.3); rim.position.set(900, 700, -1200); s.add(rim);
  const fill = new THREE.DirectionalLight('#ffffff', .45); fill.position.set(1200, 300, 800); s.add(fill);
}
export function keyAt(x, z) { W.key.position.set(x - 700, 1400, z + 900); W.key.target.position.set(x, 0, z); }

// ---------------------------------------------------------------- materials for the team CAD
const pet = (c, r = .48) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, clearcoat: .18, clearcoatRoughness: .55 });
const MAT = {
  charcoal: pet('#2c2e33', .52), orange: pet('#e0731f', .44), tpu: new THREE.MeshStandardMaterial({ color: '#141516', roughness: .88 }),
  alu: new THREE.MeshStandardMaterial({ color: '#c4c9cf', roughness: .42, metalness: .6 }), rail: new THREE.MeshStandardMaterial({ color: '#9aa1a8', roughness: .4, metalness: .75 }),
  motor: new THREE.MeshStandardMaterial({ color: '#1d1f23', roughness: .45, metalness: .25 }), pom: new THREE.MeshStandardMaterial({ color: '#efefea', roughness: .45 }),
  steel: new THREE.MeshStandardMaterial({ color: '#b9bec4', roughness: .38, metalness: .8 }), belt: new THREE.MeshStandardMaterial({ color: '#1c1d20', roughness: .8 }),
  pcb: new THREE.MeshStandardMaterial({ color: '#1e6a49', roughness: .5 }), copper: new THREE.MeshStandardMaterial({ color: '#c98a3c', roughness: .3, metalness: .8 }),
};
function matFor(mat, name) {
  if (/Patch_copper/.test(name)) return MAT.copper;
  if (/Patch_PCB/.test(name)) return MAT.pcb;
  if (/charcoal/.test(mat)) return MAT.charcoal; if (/orange/.test(mat)) return MAT.orange; if (/TPU/.test(mat)) return MAT.tpu;
  if (/Alu/.test(mat)) return MAT.alu; if (/Rail_Steel/.test(mat)) return MAT.rail; if (/Black/.test(mat)) return MAT.motor;
  if (/POM/.test(mat)) return MAT.pom; if (/Belt/.test(mat)) return MAT.belt; return MAT.steel;
}
// subsystem of each B1 part: order of assembly and the work package that owns it
const SUB = [
  ['chassis', /B1 Print Chassis/, 2], ['wheels', /Wheels|Tyres/, 3], ['drive', /HW Drive/, 3],
  ['gantry', /HW Gantry|Print Gantry/, 2], ['probe', /Probe Carrier|Probe Fixings|Patch Antenna/, 1],
];
const MOVES_WITH_CARRIAGE = /Carriage_Plate|Carriage_MGN12H|Nut_T8|Probe_Carrier|Patch|SMA|Coax|M3x10_slot|MGN12H_M3x16|NutFlange/;

async function loadB1(url) {
  const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
  const gl = await new Promise((res, rej) => url instanceof ArrayBuffer ? L.parse(url, '', res, rej) : L.load(url, res, null, rej));
  const root = gl.scene, parts = [];
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.isMesh) return;
    const node = o.parent && o.parent !== root && o.parent.name ? o.parent : o;
    const ud = node.userData || {}; o.name = node.name;
    const grp = ud.grp || '', mat = ud.mat || '';
    o.material = matFor(mat, o.name); o.castShadow = o.receiveShadow = true;
    const sub = SUB.find(([, re]) => re.test(grp)); parts.push({ o, sub: sub ? sub[0] : 'chassis', wp: sub ? sub[2] : 2 });
  });
  // flatten into one group, keep world transforms
  const b1 = new THREE.Group(); E.scene.add(b1);
  for (const p of parts) { b1.attach(p.o); }
  // centre on the floor: x/z centred, lowest point at y = 0
  const bb = new THREE.Box3().setFromObject(b1), c = bb.getCenter(V());
  for (const p of parts) { p.o.position.x -= c.x; p.o.position.z -= c.z; p.o.position.y -= bb.min.y; }
  b1.updateMatrixWorld(true);
  for (const p of parts) { p.home = p.o.position.clone(); p.homeQ = p.o.quaternion.clone(); p.ctr = new THREE.Box3().setFromObject(p.o).getCenter(V()); }
  // wheel pivots: hub + tyre per corner rotate about their own axle (x axis)
  const wheels = [];
  for (const corner of ['Rear_L', 'Rear_R', 'Front_L', 'Front_R']) {
    const mem = parts.filter(p => p.o.name.includes(corner) && /Hub|Tyre/.test(p.o.name));
    const bbw = new THREE.Box3(); mem.forEach(p => bbw.union(new THREE.Box3().setFromObject(p.o)));
    const pivot = new THREE.Group(); pivot.position.copy(bbw.getCenter(V())); b1.add(pivot);
    mem.forEach(p => { pivot.attach(p.o); p.pivot = pivot; });
    wheels.push({ pivot, r: (bbw.max.y - bbw.min.y) / 2, corner });
  }
  // carriage: everything that rides the MGN12 carriage
  const carriage = new THREE.Group(); b1.add(carriage);
  parts.filter(p => MOVES_WITH_CARRIAGE.test(p.o.name)).forEach(p => { carriage.attach(p.o); p.onCarriage = true; });
  parts.forEach(p => p.local = p.o.position.clone());
  const size = new THREE.Box3().setFromObject(b1).getSize(V());
  // filament attach points (local to b1)
  const centreOf = (re, top = false) => { const bbx = new THREE.Box3(); parts.filter(p => re.test(p.o.name)).forEach(p => bbx.union(new THREE.Box3().setFromObject(p.o))); if (bbx.isEmpty()) return V(); const c = bbx.getCenter(V()); if (top) c.y = bbx.max.y + 5; return b1.worldToLocal(c); };
  const anchors = {
    1: centreOf(/Patch_PCB/), 2: centreOf(/Side_Plate_L/, true), 3: centreOf(/Stepper_17HS19.*_L/, true),
    4: centreOf(/Wheel_Hub_HTD5M20T_Front_R/), 5: centreOf(/Rear_Electronics_Deck/, true),
  };
  // the stepper model name in the CAD carries a gearbox suffix the build does not use: never shown on screen
  const patchW = new THREE.Box3(); parts.filter(p => /Patch_PCB/.test(p.o.name)).forEach(p => patchW.union(new THREE.Box3().setFromObject(p.o)));
  const patchOnCarriage = carriage.worldToLocal(patchW.getCenter(V()));
  return { root: b1, parts, wheels, carriage, size, anchors, patchOnCarriage };
}
// pose B1 for time-based shots: forward travel (mm along +z), gantry x (mm), per-subsystem assembly progress 0..1
export function poseB1(B, { z = 0, gx = 0, asm = null, fade = 1 } = {}) {
  B.root.position.z = z;
  for (const w of B.wheels) w.pivot.rotation.x = z / w.r;
  B.carriage.position.x = gx;
  for (const p of B.parts) {
    let k = 1; if (asm) k = asm[p.sub] ?? 1;
    const o = p.o;
    if (k >= 1) { o.position.copy(p.local); setOpacity(o, fade); continue; }
    // fly in from outside along the part's radial direction, dropping from above
    const dir = V(p.ctr.x, 0, p.ctr.z); if (dir.lengthSq() < 1) dir.set(0, 0, 1); dir.normalize();
    const kk = out(k), off = dir.multiplyScalar((1 - kk) * 420).add(V(0, (1 - kk) * 520, 0));
    o.position.copy(p.local).add(off);
    setOpacity(o, fade * clamp(k * 2.2));
  }
}
function setOpacity(o, a) {
  const m = o.material; if (a >= .999) { if (o.userData.fadeMat) { o.material = o.userData.baseMat; } o.visible = !o.userData.hidden; o.layers.set(0); return; }
  o.layers.set(a < 1 ? LAYER_NOEDGE : 0); if (a <= .35 || o.userData.hidden) { o.visible = false; return; } o.visible = true;
  if (!o.userData.fadeMat) { o.userData.baseMat = m; o.userData.fadeMat = m.clone(); o.userData.fadeMat.transparent = true; }
  o.material = o.userData.fadeMat; o.material.opacity = a; o.material.depthWrite = a > .5;
}

// ---------------------------------------------------------------- work-package filaments
// a soft cable from a bundle point to its anchor, drawn on with k; a light pulse rides it
export function makeFilament(wp) {
  const col = new THREE.Color(WPC[wp]);
  const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: .35, roughness: .35 });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); mesh.castShadow = true;
  const pulse = new THREE.Mesh(new THREE.SphereGeometry(4.2, 16, 12), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 9 }));
  pulse.layers.set(LAYER_NOEDGE);
  const clip = new THREE.Mesh(new THREE.TorusGeometry(7, 2.2, 10, 28), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: .6, roughness: .3 }));
  clip.castShadow = true;
  const g = new THREE.Group(); g.add(mesh, pulse, clip); E.scene.add(g);
  return {
    g, wp, set(a, b, k, t, pulseK = -1, sag = 260) {
      // a: bundle point, b: anchor (world). Three-point catenary-like sag, slight sway.
      g.visible = k > .001; if (!g.visible) return;
      // tether: lies on the floor from behind, then rises to its anchor
      const back = V(b.x - a.x, 0, b.z - a.z).normalize();
      const p1 = a.clone().lerp(b, .5); p1.y = 1.5; p1.x += Math.sin(t * .4 + wp) * 10;
      const p2 = b.clone().addScaledVector(back, -Math.max(60, sag * .5)); p2.y = 2;
      const p3 = b.clone().addScaledVector(back, -24); p3.y = b.y * .55 + 6;
      const c = new THREE.CatmullRomCurve3([a, p1, p2, p3, b], false, 'centripetal');
      const n = Math.max(2, Math.round(64 * k)), pts = c.getSpacedPoints(64).slice(0, n + 1);
      mesh.geometry.dispose(); mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, 3.4, 10, false);
      clip.visible = k >= .999; clip.position.copy(b); clip.lookAt(E.cam.position);
      pulse.visible = pulseK >= 0 && pulseK <= 1 && k >= .999; if (pulse.visible) pulse.position.copy(c.getPointAt(pulseK));
    }
  };
}

// ---------------------------------------------------------------- build
export async function buildWorld(urls, progress, opt = {}) {
  studio();
  const sheet = testSheet(); E.scene.add(sheet); W.sheet = sheet;
  const bug = protoBuggy(); E.scene.add(bug); W.bug = bug;
  bug.userData.parts = bug.children.map(c => ({ o: c, home: c.position.clone(), rot: c.rotation.clone() }));
  progress && progress(.3);
  if (!opt.noB1) W.B1 = await loadB1(urls.b1); progress && progress(.8);
  W.fil = [];
  // the team's real scan, as a print pinned in space
  const tex = new THREE.TextureLoader().load(urls.scan); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  tex.repeat.set(.47, .9); tex.offset.set(.215, .05);
  const card = new THREE.Mesh(new THREE.PlaneGeometry(230, 216), new THREE.MeshStandardMaterial({ map: tex, roughness: .7 }));
  const back = new THREE.Mesh(new THREE.PlaneGeometry(246, 232), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .8 })); back.position.z = -.6;
  const pin = new THREE.Group(); pin.add(back, card); pin.traverse(o => o.castShadow = true); E.scene.add(pin); W.scanCard = pin; pin.visible = false;
  progress && progress(1);
  return W;
}

// glow: tint the given meshes with an emissive colour while they are being explained (k 0..1)
export function glow(objs, k, color = '#38cff2') {
  for (const o of objs) {
    if (!o.isMesh) continue;
    if (!o.userData.gm) { o.userData.gb = o.material; o.userData.gm = o.material.clone(); }
    if (k <= .001) { if (o.material === o.userData.gm) o.material = o.userData.gb; continue; }
    o.material = o.userData.gm; o.userData.gm.emissive = new THREE.Color(color); o.userData.gm.emissiveIntensity = .75 * k;
  }
}
export const meshesOf = (root, re) => { const a = []; root.traverse(o => { if (o.isMesh && re.test(o.name || o.parent?.name || '')) a.push(o); }); return a; };
