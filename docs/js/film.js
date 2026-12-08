// The film, shot by shot (vertical slice: chapters 6 and 7). Every shot is a pure function of its time t.
import * as THREE from 'three';
import { E, V, WPC, clamp, lerp, ramp, ss, io, out, sine, camPath, orbit } from './engine.js';
import { W, poseB1, keyAt } from './world.js';

const SPK = {
  HC: { n: 'WP4 lead', r: 'Team secretary · WP4', c: WPC[4] },
  IM: { n: 'WP2 lead', r: 'Hardware lead · WP2', c: WPC[2] },
};
const img = src => { const i = new Image(); i.src = src; return i; };
const PH = { test: img('media/proto_test.jpg') };
const K = (t, p, q, f = 30) => ({ t, p, q, f });

// ---------------------------------------------------------------- first prototype replay (team test, Oct 2026)
const ROWS = 65, COLS = 90, ROW_T = .4;   // 90 × 65 readings over 180 × 75 mm; 145 s real, replayed at ~5.5×
function protoAt(t) {
  const b = W.bug, u = W.sheet.userData, g = u.tc.getContext('2d');
  const tt = clamp(t, 0, ROWS * ROW_T), row = Math.min(ROWS - 1, Math.floor(tt / ROW_T)), f = (tt - row * ROW_T) / ROW_T;
  const dir = row % 2 ? -1 : 1, sweep = clamp(f / .85), gx = dir * lerp(-90, 90, sine(sweep));
  const stepK = row < ROWS - 1 ? io(ramp(f, .85, 1)) : 0;
  const zs = -37.5 + (row + .5 + stepK) * 75 / ROWS;       // sensor line on the sheet
  b.position.z = zs + 72;                                    // sensor sits 72 mm behind the buggy origin
  const travel = b.position.z - (-37.5 + .5 * 75 / ROWS + 72);
  for (const w of b.userData.wheels) w.rotation.x = travel / 30;     // rolls without slip, r = 30 mm
  const gr = b.userData.gears; gr.at(2).rotation.x = travel / 30; gr.at(1).rotation.x = -travel / 30 * 3; gr.at(0).rotation.x = travel / 30 * 6;
  b.userData.car.position.x = gx;
  // readings painted so far (idempotent: repaint from zero when time runs backwards)
  const n = Math.min(ROWS * COLS, row * COLS + Math.floor(sweep * COLS));
  if (n < (u.painted || 0)) { g.clearRect(0, 0, COLS, ROWS); u.painted = 0; }
  for (let i = u.painted || 0; i < n; i++) {
    const r = Math.floor(i / COLS), ci0 = i % COLS, ci = r % 2 ? COLS - 1 - ci0 : ci0;
    g.fillStyle = u.sample(-90 + (ci + .5) * 2, -37.5 + (r + .5) * 75 / ROWS) ? '#3d46e6' : '#f4b860'; g.fillRect(ci, r, 1, 1);
  }
  if (n !== u.painted) u.tt.needsUpdate = true; u.painted = n;
}
function protoShow(on, fly = 0) {
  W.bug.visible = W.sheet.visible = on || fly > 0;
  for (const p of W.bug.userData.parts) {   // parts lift and fly out for the hand-over to B1
    const d = V(p.home.x, 0, p.home.z).normalize(), k = io(fly);
    p.o.position.copy(p.home).addScaledVector(d, k * 520).add(V(0, k * 700 + Math.sin(p.home.x) * 40 * k, 0));
    p.o.rotation.set(p.rot.x + k * (p.home.z * .01), p.rot.y + k * 1.2, p.rot.z + k * (p.home.x * .008));
  }
  W.bug.traverse(o => { if (o.isMesh) { o.material.transparent = fly > 0; o.material.opacity = 1 - ramp(fly, .35, 1); o.castShadow = fly < .5; } });
  W.bug.visible = on || (fly > 0 && fly < 1); W.sheet.visible = on || fly < .6;
  W.sheet.traverse(o => { if (o.isMesh && o.material) { o.material.transparent = true; o.material.opacity = (o === W.sheet.userData.trail ? .95 : 1) * (1 - ramp(fly, 0, .6)); } });
}
const bugAt = (x, y, z) => () => W.bug.localToWorld(V(x, y, z));

// ---------------------------------------------------------------- B1 helpers
const B = () => W.B1;
const bundle = V(-2600, 1.5, 250);                          // where the six filaments come from
function anchorW(wp) {
  const b = B(); if (wp === 1) return b.carriage.localToWorld(b.patchOnCarriage.clone().add(V(0, 0, 0)));
  if (wp === 6) return null; return b.root.localToWorld(b.anchors[wp].clone());
}
function filaments(t, k, pulse = -1) {   // k: per-WP draw progress {1:..,6:..}
  for (const f of W.fil) {
    const kk = k[f.wp] ?? 0; let a = anchorW(f.wp);
    if (!a) a = B().root.localToWorld(V(-260, 40, -160));   // WP6 hangs loose until R11
    const off = V(0, 0, (f.wp - 3.5) * 80);
    f.set(bundle.clone().add(off), a, kk, t, pulse >= 0 ? (pulse - (f.wp - 1) * .12) : -1, f.wp === 6 ? 120 : 260);
  }
}
function filOff() { for (const f of W.fil) f.g.visible = false; }
// illustrative coverage strip painted under B1's antenna in the line-scan shot
let strip;
function ensureStrip() {
  if (strip) return strip;
  const c = document.createElement('canvas'); c.width = 200; c.height = 10;
  const tx = new THREE.CanvasTexture(c); tx.magFilter = THREE.NearestFilter; tx.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(200, 50), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; E.scene.add(m); strip = { m, c, tx, n: 0 }; return strip;
}

// ---------------------------------------------------------------- chapters
const CH6 = {
  chip: { ...SPK.HC, ch: '06 · First prototype' }, shots: [
    { id: 'c6-photo', dur: 7,
      enter() { W.B1.root.visible = false; filOff(); W.scanCard.visible = false; protoShow(true); keyAt(0, 0); if (strip) strip.m.visible = false; },
      at(t) { protoAt(0); },
      cam: t => camPath([K(0, V(330, 360, 470), V(0, 15, -15), 30), K(7, V(300, 330, 430), V(0, 15, -10), 30)], t),
      text: t => [
        { k: 'photo', img: PH.test, t0: 0, t1: 5.2, fi: .01, fo: 2.2, zoom: .06, cap: 'Team photo · first prototype under test, October 2026' },
        { k: 'title', kick: '06 · The evolution', c: WPC[4], text: 'First prototype', sub: 'A lead-screw gantry over a printed test sheet', t0: 4.4 },
      ],
      notes: 'The team photo dissolves into the rebuilt model. Introduce the first prototype: printed in October to test the scanning pattern before any microwave hardware.' },
    { id: 'c6-scan', dur: 28,
      enter() { protoShow(true); },
      at(t) { protoAt(t); },
      cam: t => camPath([K(0, V(300, 330, 430), V(0, 15, -10), 30), K(14, V(40, 430, 520), V(0, 5, 0), 30), K(28, V(-260, 360, 420), V(0, 10, 0), 30)], t, sine),
      text: t => [
        { k: 'title', kick: '06 · The evolution', c: WPC[4], text: 'First prototype', sub: 'A lead-screw gantry over a printed test sheet', t1: 3 },
        { k: 'callout', at: bugAt(-34, 85, 34), dx: -170, dy: -70, label: 'Drive gearbox', value: 'turns the wheels through a gear train', t0: 2, t1: 8.5, c: WPC[3] },
        { k: 'callout', at: bugAt(70, 62, -72), dx: 160, dy: -80, label: 'Lead-screw gantry', value: 'sweeps across, parallel to the axles', t0: 6.5, t1: 13, c: WPC[2] },
        { k: 'callout', at: () => W.bug.userData.car.localToWorld(V(0, -40, 0)), dx: 170, dy: 60, label: 'IR reflectance sensor', value: 'one reading every 0.025 s', t0: 11, t1: 17, c: WPC[1] },
        { k: 'stat', x: 1420, y: 390, v: '180 × 75', u: 'mm', l: 'Scan area', t0: 16.5, t1: 27.6 },
        { k: 'stat', x: 1420, y: 540, v: 145, u: 's', l: 'Total scan time', count: true, t0: 18, t1: 27.6 },
        { k: 'stat', x: 1420, y: 690, v: 40, u: '/s', l: 'Readings per second', count: true, t0: 19.5, t1: 27.6 },
        { k: 'note', text: 'Rebuilt from the team’s photos · replay at about 5.5× speed', x: 1824, y: 960, align: 'right', size: 16, t0: 1 },
      ],
      notes: 'The wheels drive the buggy forward; the gantry sweeps the sensor across, parallel to the axles. 90 readings per row, 65 rows, 180 × 75 mm in 145 seconds, 40 readings a second. The paint is each reading: orange paper, blue ink.' },
    { id: 'c6-hold', dur: 6, hold: true,
      enter() { protoShow(true); W.scanCard.visible = true; },
      at(t) { protoAt(99); const c = W.scanCard; c.position.set(310, 170 + 18 * io(ramp(t, 0, 1.6)) + Math.sin(t * .8) * 3, -160); c.rotation.set(-.06, -.5, 0); c.scale.setScalar(.45 + .3 * out(ramp(t, 0, 1.6))); },
      cam: t => { const a = -12 + (t * 2.2) % 360; return { p: orbit(V(110, 70, -60), 900, a, 24), q: V(110, 70, -60), f: 30 }; },
      text: t => [
        { k: 'title', kick: '06 · The evolution', c: WPC[4], text: 'Gantry and data pipeline proven', t0: .6 },
        { k: 'callout', at: () => W.scanCard.localToWorld(V(-115, -108, 0)), dx: -150, dy: 70, label: 'Team C-scan', value: 'scan log, 21 Oct 2026', t0: 1.6, c: WPC[4] },
      ],
      notes: 'PROP CUE: turn to the real prototype on the turntable. The scan card is the team’s real C-scan: the cross, the two dots and the star all show. Click to continue.' },
  ]
};

const ASM = (t, a, b) => clamp((t - a) / (b - a));
const CH7 = {
  chip: { ...SPK.IM, ch: '07 · B1 now' }, shots: [
    { id: 'c7-assemble', dur: 14,
      enter() { W.B1.root.visible = true; W.scanCard.visible = false; ensureStrip().m.visible = false; keyAt(0, 0); },
      at(t) {
        protoAt(99); protoShow(false, ramp(t, 0, 3));
        const asm = { chassis: ASM(t, 2, 4.4), wheels: ASM(t, 3.6, 5.8), drive: ASM(t, 4.8, 7), gantry: ASM(t, 6.2, 8.6), probe: ASM(t, 8, 10) };
        poseB1(B(), { z: 0, gx: 0, asm });
        filaments(t, { 2: ramp(t, 4.4, 6), 5: ramp(t, 4.8, 6.4), 4: ramp(t, 5.8, 7.2), 3: ramp(t, 7, 8.4), 1: ramp(t, 10, 11.4), 6: .55 * ramp(t, 10.6, 12.4) });
      },
      cam: t => camPath([K(0, orbit(V(110, 70, -60), 900, -12, 24), V(110, 70, -60), 30), K(4, V(760, 560, 820), V(0, 70, 0), 30), K(14, V(640, 470, 700), V(0, 70, 0), 30)], t),
      text: t => [
        { k: 'callout', at: () => B().root.localToWorld(B().anchors[2].clone()), dx: -200, dy: -90, label: 'Printed chassis', value: 'PETG, Bambu-printed', t0: 4.6, t1: 8, c: WPC[2] },
        { k: 'callout', at: () => B().root.localToWorld(B().anchors[3].clone()), dx: 210, dy: 70, label: 'Belt drive', value: 'stepper to each rear wheel', t0: 7.1, t1: 10.4, c: WPC[3] },
        { k: 'callout', at: () => anchorW(1), dx: 220, dy: -110, label: 'Patch antenna', value: '5 GHz, on the gantry carriage', t0: 10.2, t1: 13.8, c: WPC[1] },
        { k: 'title', kick: '07 · The evolution', c: WPC[2], text: 'B1, the mobile scanning platform', t0: 10.8 },
      ],
      notes: 'The prototype’s parts lift away and B1 assembles in their place: printed chassis, wheels and belt drive, the MGN12 gantry with its lead screw, then the probe carrier. Each work package’s thread clips onto the part it owns. WP6 hangs loose: a flat test needs no adhesion yet.' },
    { id: 'c7-scan', dur: 16,
      enter() { W.B1.root.visible = true; const s = ensureStrip(); s.m.visible = true; },
      at(t) {
        protoShow(false, 1);
        const rows = 10, rt = 1.5, tt = clamp(t - .5, 0, rows * rt), row = Math.min(rows - 1, Math.floor(tt / rt)), f = (tt - row * rt) / rt;
        const dir = row % 2 ? -1 : 1, sw = clamp(f / .8), gx = dir * lerp(-100, 100, sine(sw)), step = row < rows - 1 ? io(ramp(f, .8, 1)) : 0;
        const z = (row + step) * 5; poseB1(B(), { z, gx });
        filaments(t, { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: .55 }, (t * .35) % 1.6);
        // coverage under the antenna (illustrative)
        const s = ensureStrip(), a0 = B().carriage.localToWorld(B().patchOnCarriage.clone()).sub(V(gx, 0, z));
        s.m.position.set(a0.x, .7, a0.z + 25 - 2.5); const g = s.c.getContext('2d');
        const n = Math.min(rows * 200, row * 200 + Math.floor(sw * 200));
        if (n < s.n) { g.clearRect(0, 0, 200, 10); s.n = 0; }
        for (let i = s.n; i < n; i++) { const r = Math.floor(i / 200), c0 = i % 200, c = r % 2 ? 199 - c0 : c0; g.fillStyle = `rgba(10,127,191,${.35 + .2 * Math.sin(c * .21 + r)})`; g.fillRect(c, 9 - r, 1, 1); }
        if (n !== s.n) s.tx.needsUpdate = true; s.n = n;
      },
      cam: t => camPath([K(0, V(640, 470, 700), V(0, 70, 0), 30), K(16, V(430, 240, 560), V(0, 45, 40), 32)], t, sine),
      text: t => [
        { k: 'callout', at: () => anchorW(1), dx: -240, dy: -120, label: 'Gantry', value: '1 mm steps across, ±100 mm', t0: 1.2, t1: 8, c: WPC[2] },
        { k: 'callout', at: () => B().root.localToWorld(B().wheels.at(3).pivot.position.clone()), dx: 200, dy: 90, label: 'Drive', value: '5 mm forward per row', t0: 6, t1: 13, c: WPC[3] },
        { k: 'note', text: 'Illustrative coverage · 1 × 5 mm grid (FR1)', x: 1824, y: 960, align: 'right', size: 16, t0: 1 },
      ],
      notes: 'B1 runs the same pattern as the prototype, on the grid FR1 asks for: 1 mm steps across on the gantry, 5 mm forward per row on the drive. The pulses on the threads are data moving through the chain.' },
    { id: 'c7-hold', dur: 6, hold: true,
      enter() { ensureStrip().m.visible = true; },
      at(t) { poseB1(B(), { z: 45, gx: 100 * Math.sin(t * .6) }); filaments(t, { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: .55 }); },
      cam: t => { const a = 28 + t * 3.2; return { p: orbit(V(0, 60, 40), 980, a, 22), q: V(0, 60, 40), f: 30 }; },
      text: t => [{ k: 'title', kick: '07 · The evolution', c: WPC[2], text: 'B1, printed and assembled', sub: 'The real one is on the turntable', t0: .5 }],
      notes: 'PROP CUE: turn to B1 on the turntable. Click to continue.' },
  ]
};

export const FILM = [CH6, CH7];
