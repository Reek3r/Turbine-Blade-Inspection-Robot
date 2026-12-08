// First prototype (rebuilt from the team's photos) and the printed test sheet.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (color, rough = .6, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
const box = (w, h, d, m, r = 0) => new THREE.Mesh(r ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d), m);
const cyl = (rt, rb, h, m, seg = 32) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
const shadow = o => { o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; };
// ---------------- first prototype (from the team's photos) ----------------
const TEAL = () => std('#14a894', .42, 0);
function gearGeom(r, n, h, th) {
  const sh = new THREE.Shape(); const N = n * 4;
  for (let i = 0; i <= N; i++) {
    const a = i / N * Math.PI * 2, q = i % 4, rr = (q === 1 || q === 2) ? r + h : r;
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr; i ? sh.lineTo(x, y) : sh.moveTo(x, y);
  }
  const hole = new THREE.Path(); hole.absarc(0, 0, 2.2, 0, Math.PI * 2, true); sh.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(sh, { depth: th, bevelEnabled: false, curveSegments: 4 }); g.translate(0, 0, -th / 2); return g;
}
function foamTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) { const v = 60 + Math.random() * 140 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 3, 2 + Math.random() * 3); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 1); return t;
}
function screwTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#9aa1a8'; g.fillRect(0, 0, 64, 256);
  for (let y = -64; y < 320; y += 16) { g.strokeStyle = '#6d747c'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, y); g.lineTo(64, y + 16); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 6); return t;
}
function wheel() {
  const g = new THREE.Group();
  const foam = foamTexture();
  const tyre = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 17, 48, 1, true), std('#141516', .95, 0, { bumpMap: foam, bumpScale: 2.2 }));
  const side = new THREE.Mesh(new THREE.RingGeometry(23, 30, 48), std('#18191a', .95, 0, { bumpMap: foam, bumpScale: 1.5 }));
  const side2 = side.clone(); side.position.y = 8.5; side.rotation.x = -Math.PI / 2; side2.position.y = -8.5; side2.rotation.x = Math.PI / 2;
  const hub = cyl(23.5, 23.5, 15, std('#8c939b', .5, .1), 40);
  const cap = cyl(6, 6, 18, std('#7b828a', .5, .2), 16);
  g.add(tyre, side, side2, hub, cap); g.rotation.z = Math.PI / 2; // axle along x
  const w = new THREE.Group(); w.add(g); return w;
}
export function protoBuggy() {
  const b = new THREE.Group(); const teal = TEAL(), grey = std('#9aa1a8', .45, .3), white = std('#f1f1ee', .55);
  const R = 30, AX_F = 62, AX_R = -78; // wheel radius, front/rear axle z (travel along +z)
  // front deck plate carrying the drive gearbox
  const deck = box(214, 4, 118, teal, 1.2); deck.position.set(0, R + 6, 18); b.add(deck);
  // rear open frame holding the lead-screw gantry: side rails along z, rear bar, gantry end plates
  for (const sx of [-1, 1]) {
    const rail = box(10, 12, 150, teal, 1.5); rail.position.set(sx * 102, R + 6, -42); b.add(rail);
    const plate = box(8, 34, 52, teal, 1.5); plate.position.set(sx * 112, R + 23, -72); b.add(plate);
  }
  const rear = box(214, 12, 12, teal, 1.5); rear.position.set(0, R + 6, -114); b.add(rear);
  const mid = box(214, 10, 10, teal, 1.5); mid.position.set(0, R + 6, -40); b.add(mid);
  // gantry: lead screw + two guide rods across x (parallel to the axles)
  const screw = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 220, 24), std('#9aa1a8', .4, .4, { map: screwTexture() })); screw.rotation.z = Math.PI / 2; screw.position.set(0, R + 26, -72);
  const r1 = cyl(2.6, 2.6, 220, grey, 12); r1.rotation.z = Math.PI / 2; r1.position.set(0, R + 26, -56);
  const r2 = r1.clone(); r2.position.z = -88; b.add(screw, r1, r2);
  // carriage with the IR reflectance sensor looking down
  const car = new THREE.Group(); car.position.set(0, R + 26, -72);
  const cb = box(24, 20, 44, std('#8e959d', .5, .15), 2); car.add(cb);
  const stem = box(10, 34, 10, std('#8e959d', .5, .15)); stem.position.y = -24; car.add(stem);
  const pcb = box(16, 2, 12, std('#1b1d20', .6)); pcb.position.y = -42; car.add(pcb);
  const spot = new THREE.Mesh(new THREE.CircleGeometry(4, 20), new THREE.MeshBasicMaterial({ color: '#ff3b3b', transparent: true, opacity: .85 }));
  spot.rotation.x = -Math.PI / 2; spot.position.y = -R - 26 + 1.2; car.add(spot);
  b.add(car); b.userData.car = car; b.userData.screw = screw; b.userData.rods = [r1, r2]; b.userData.cb = cb;
  // drive: white gearbox (the team's motor housing), gear train to the front axle
  const gb = box(52, 46, 60, white, 3); gb.position.set(-34, R + 31, 34); b.add(gb); b.userData.gb = gb;
  const tape = box(40, 30, 2, std('#ffffff', .8)); tape.position.set(-30, R + 38, 64.5); b.add(tape);
  const gO = new THREE.Mesh(gearGeom(13, 18, 2.2, 4), std('#f06a1c', .5)); gO.rotation.y = Math.PI / 2; gO.position.set(-62, R + 20, 54); gO.userData.name = 'gear';
  const gR = new THREE.Mesh(gearGeom(9, 14, 2, 4), std('#d6302e', .5)); gR.rotation.y = Math.PI / 2; gR.position.set(-62, R + 30, 40);
  const gG = new THREE.Mesh(gearGeom(27, 36, 2.6, 5), std('#7d848c', .5, .15)); gG.rotation.y = Math.PI / 2; gG.position.set(-118, R, AX_F);
  b.add(gO, gR, gG); b.userData.gears = [gO, gR, gG];
  // axles and wheels
  const wheels = [];
  for (const z of [AX_F, AX_R]) {
    const ax = cyl(3, 3, 300, grey, 12); ax.rotation.z = Math.PI / 2; ax.position.set(0, R, z); b.add(ax);
    for (const sx of [-1, 1]) { const w = wheel(); w.position.set(sx * 140, R, z); b.add(w); wheels.push(w); }
  }
  b.userData.wheels = wheels;
  return shadow(b);
}
// the test sheet: lined paper with star, dots, cross and triangle, as in the team's photo
export const SCAN_Z0 = -102;   // first scanned row (sheet-local z, mm): just before the star tip
export function testSheet() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1448; const g = c.getContext('2d');
  g.fillStyle = '#fbfbf8'; g.fillRect(0, 0, 1024, 1448);
  g.strokeStyle = '#b9cbe0'; g.lineWidth = 2; for (let y = 120; y < 1448; y += 48) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
  g.strokeStyle = '#e8a0a8'; g.beginPath(); g.moveTo(110, 0); g.lineTo(110, 1448); g.stroke();
  g.fillStyle = '#26282b';
  const star = (cx, cy, R, r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r : R; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.closePath(); g.fill(); };
  star(512, 400, 160, 70);
  for (const x of [400, 640]) { g.beginPath(); g.arc(x, 600, 26, 0, 7); g.fill(); }
  g.fillRect(452, 690, 120, 340); g.fillRect(352, 790, 320, 120);
  for (const x of [330, 512, 690]) { g.beginPath(); g.arc(x, 1120, 26, 0, 7); g.fill(); }
  g.beginPath(); g.moveTo(512, 1220); g.lineTo(590, 1330); g.lineTo(434, 1330); g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(210, 297), std('#ffffff', .9, 0, { map: t }));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true; m.userData.canvas = c;
  // scan trail: one cell per reading (90 across x 75 mm, 65 forward x 180 mm), coloured like the team's plot
  const tc = document.createElement('canvas'); tc.width = 90; tc.height = 65;
  const tt = new THREE.CanvasTexture(tc); tt.magFilter = THREE.NearestFilter; tt.colorSpace = THREE.SRGBColorSpace;
  const trail = new THREE.Mesh(new THREE.PlaneGeometry(75, 180), new THREE.MeshBasicMaterial({ map: tt, transparent: true, opacity: .95, depthWrite: false }));
  trail.rotation.x = -Math.PI / 2; trail.position.set(0, 1.0, SCAN_Z0 + 90);
  m.position.y = .4;  // paper sits on the floor (no z-fighting)
  const edge = new THREE.Mesh(new THREE.PlaneGeometry(214, 301), new THREE.MeshBasicMaterial({ color: '#c9d0d8' })); edge.rotation.x = -Math.PI / 2; edge.position.y = .2;
  const grp = new THREE.Group(); grp.add(edge, m, trail);
  const ctx = c.getContext('2d'), img = ctx.getImageData(0, 0, 1024, 1448).data;
  // ink at a world point (sheet-local mm, x across, z forward): 1 = ink, 0 = paper. Sheet top (star) faces -z.
  const sample = (X, Z) => { const cx = Math.round((X + 105) / 210 * 1023), cy = Math.round((Z + 148.5) / 297 * 1447);
    if (cx < 0 || cy < 0 || cx > 1023 || cy > 1447) return 0; return img[(cy * 1024 + cx) * 4] < 120 ? 1 : 0; };
  grp.userData = { sheet: m, trail, tc, tt, src: c, sample };
  return grp;
}

