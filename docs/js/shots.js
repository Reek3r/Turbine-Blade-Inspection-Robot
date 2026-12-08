// The film, shot by shot (vertical slice: chapters 6 and 7), in the grammar of the team's own films:
// one idea per shot, cuts between shots, a locked or slowly pushing camera framed on the mechanism,
// the subject glowing while it is explained, labels tied to parts, a live data panel synced to the action.
import * as THREE from 'three';
import { E, V, WPC, clamp, lerp, ramp, io, out, sine, camPath, frameAt, project } from './engine.js';
import { W, poseB1, keyAt, glow, meshesOf } from './world.js';
import { SCAN_Z0 } from './proto.js';

const img = src => { const i = new Image(); i.src = src; return i; };
const PH = { test: img('media/proto_test.jpg'), cscan: img('media/proto_cscan.png'), sheet: img('media/proto_sheet_r.jpg') };
const CYAN = '#38cff2', HUDT = '#9fb0c0';
const fmt = (v, d = 1) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(d);
const pillNote = (text, t0 = .4) => ({ k: 'pill', text, x: 40, y: 1004, t0 });
const box = (text, sub, c, t0 = .2) => ({ k: 'box', text, sub, c, t0 });
// screen direction of a world axis: +1 if world +x runs to the right on screen at point p
const xSign = p => { const a = project(p), b = project(p.clone().add(V(10, 0, 0))); return a && b && b.x < a.x ? -1 : 1; };

// ---------------------------------------------------------------- WP "lego" panel: blocks per stage, joined by the data chain
const STAGES = {
  proto: ['Optical sensor stands in', 'Teal chassis, lead-screw gantry', 'Gear-train drive', 'Row and column count', 'Readings plotted as a C-scan', 'Not needed yet'],
  b1: ['5 GHz patch antenna', 'PETG chassis, MGN12 gantry', 'Stepper belt drive', 'Encoders + optical flow (chosen)', 'Pi 5 + Arduino R4', 'Not needed on a flat test'],
};
const CHAIN = [1, 5, 4, 3, 2, 6];
function wrap(g, text, w) { const o = []; let line = ''; for (const word of text.split(' ')) { const t2 = line ? line + ' ' + word : word; if (g.measureText(t2).width > w && line) { o.push(line); line = word; } else line = t2; } if (line) o.push(line); return o; }
function wpPanel(cols, chainAt) {
  return {
    k: 'panel', x: 1196, y: 176, w: 684, h: 820, t0: 0, draw(g, t, w, h, font) {
      g.fillStyle = '#121820'; g.font = font(28, 700); g.fillText('Work packages', 28, 50);
      g.fillStyle = '#5d6875'; g.font = font(19, 500); g.fillText('A block for each package, a column for each stage', 28, 80);
      const x0 = 96, cw = (w - x0 - 20) / 2, y0 = 120, rh = 96;
      cols.forEach((c, j) => { const k = out(ramp(t, c.at - .3, c.at + .2)); g.globalAlpha *= k; g.fillStyle = '#5d6875'; g.font = font(17, 700); g.fillText(c.name.toUpperCase(), x0 + j * cw + 6, y0); g.globalAlpha /= k || 1; });
      for (let r = 0; r < 6; r++) {
        const wp = r + 1, y = y0 + 14 + r * rh;
        g.fillStyle = WPC[wp]; g.font = font(23, 750); g.fillText('WP' + wp, 28, y + 50);
        cols.forEach((c, j) => {
          const k = out(ramp(t, c.at + r * .16, c.at + r * .16 + .45)); if (k <= 0) return;
          const bx = x0 + j * cw + 6, by = y + 8 - (1 - k) * 34, bw = cw - 14, bh = rh - 14, dim = c.text.at(r).startsWith('Not needed');
          const a0 = g.globalAlpha; g.globalAlpha = a0 * k;
          g.fillStyle = dim ? '#f1f3f5' : WPC[wp] + '22'; g.beginPath(); g.roundRect(bx, by, bw, bh, 8); g.fill();
          g.fillStyle = dim ? '#c3cad2' : WPC[wp]; g.fillRect(bx, by + 8, 5, bh - 16);
          g.fillStyle = dim ? '#8a949e' : '#121820'; g.font = font(19, 560); const ls = wrap(g, c.text.at(r), bw - 30).slice(0, 2);
          ls.forEach((l, i) => g.fillText(l, bx + 18, by + bh / 2 + 7 - (ls.length - 1) * 12 + i * 24));
          if (j > 0) { g.fillStyle = WPC[wp]; g.beginPath(); g.moveTo(bx - 12, by + bh / 2 - 7); g.lineTo(bx - 3, by + bh / 2); g.lineTo(bx - 12, by + bh / 2 + 7); g.fill(); }
          g.globalAlpha = a0;
        });
      }
      // the chain the data flows through, built chip by chip
      const cy = h - 64; g.fillStyle = '#5d6875'; g.font = font(17, 700); g.fillText('DATA FLOWS', 28, cy - 14);
      let x = 28;
      CHAIN.forEach((wp, i) => {
        const k = out(ramp(t, chainAt + i * .22, chainAt + i * .22 + .35)); if (k <= 0) return;
        const a0 = g.globalAlpha; g.globalAlpha = a0 * k;
        g.fillStyle = WPC[wp]; g.beginPath(); g.roundRect(x, cy, 76, 40, 20); g.fill();
        g.fillStyle = '#fff'; g.font = font(19, 700); g.fillText('WP' + wp, x + 16, cy + 27);
        if (i < CHAIN.length - 1) { g.strokeStyle = '#8a949e'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x + 82, cy + 20); g.lineTo(x + 100, cy + 20); g.stroke();
          g.fillStyle = '#8a949e'; g.beginPath(); g.moveTo(x + 100, cy + 14); g.lineTo(x + 107, cy + 20); g.lineTo(x + 100, cy + 26); g.fill(); }
        g.globalAlpha = a0; x += 108;
      });
    }
  };
}

// ---------------------------------------------------------------- first prototype: geometry of the real scan
// 90 readings across 75 mm (0.83 mm apart) by the gantry, 65 rows along 180 mm (2.77 mm apart) by the wheels
const ROWS = 65, COLS = 90, ACROSS = 75, FWD = 180, DX = ACROSS / COLS, DZ = FWD / ROWS, SENSOR_Z = -72, SWEEP = ACROSS / 2 - DX / 2;
const ZB0 = SCAN_Z0 + DZ / 2 - SENSOR_Z;        // buggy z when the sensor is over row 0
function protoPose({ z = 0, gx = 0 }) {
  const b = W.bug; b.position.z = z;
  for (const w of b.userData.wheels) w.rotation.x = z / 30;
  const gr = b.userData.gears; gr.at(2).rotation.x = z / 30; gr.at(1).rotation.x = -z / 30 * 3; gr.at(0).rotation.x = z / 30 * 6;
  b.userData.car.position.x = gx;
}
function protoScan(t, ROW_T) {                    // pure function of t: pose + painted readings
  const u = W.sheet.userData, g = u.tc.getContext('2d');
  const tt = clamp(t, 0, ROWS * ROW_T), row = Math.min(ROWS - 1, Math.floor(tt / ROW_T)), f = tt >= ROWS * ROW_T ? 1 : (tt - row * ROW_T) / ROW_T;
  const dir = row % 2 ? -1 : 1, sw = clamp(f / .8), gx = dir * lerp(-SWEEP, SWEEP, sine(sw)), st = row < ROWS - 1 ? io(ramp(f, .8, 1)) : 0;
  protoPose({ z: ZB0 + (row + st) * DZ, gx });
  // a reading is painted once the sensor has passed over its cell
  let inRow = 0; for (let c = 0; c < COLS; c++) { const xc = -SWEEP + c * DX; if (dir * (xc - gx) <= 1e-6) inRow++; }
  const n = row * COLS + inRow;
  if (n < (u.painted || 0)) { g.clearRect(0, 0, COLS, ROWS); u.painted = 0; }
  for (let i = u.painted || 0; i < n; i++) {
    const r = Math.floor(i / COLS), c0 = i % COLS, c = r % 2 ? COLS - 1 - c0 : c0;
    g.fillStyle = u.sample(-SWEEP + c * DX, SCAN_Z0 + (r + .5) * DZ) ? '#3d46e6' : '#f4b860'; g.fillRect(c, r, 1, 1);
  }
  if (n !== u.painted) u.tt.needsUpdate = true; u.painted = n;
  return { row, n, gx };
}
function protoShow(on, fly = 0) {
  for (const p of W.bug.userData.parts) {
    const d = V(p.home.x, 0, p.home.z).normalize(), k = io(fly);
    p.o.position.copy(p.home).addScaledVector(d, k * 140).add(V(0, k * 260, 0));
    p.o.rotation.set(p.rot.x + k * p.home.z * .003, p.rot.y + k * .3, p.rot.z + k * p.home.x * .002);
  }
  W.bug.traverse(o => { if (o.isMesh) { const a = 1 - ramp(fly, .25, .65); o.material.transparent = a < 1; o.material.opacity = a; o.castShadow = a > .5; o.visible = a > .35; o.layers.set(a < 1 ? 1 : 0); } });
  W.bug.visible = on || (fly > 0 && fly < 1);
  W.sheet.visible = on || fly < .6;
  W.sheet.traverse(o => { if (o.isMesh) { const a = 1 - ramp(fly, 0, .6); o.material.transparent = true; o.material.opacity = (o === W.sheet.userData.trail ? .95 : 1) * a; o.layers.set(a < 1 ? 1 : 0); } });
}
const protoOnly = () => { B().root.visible = false; if (dots) dots.count = 0; protoShow(true); };
const bugW = (x, y, z) => () => W.bug.localToWorld(V(x, y, z));
const sensorW = () => W.bug.userData.car.localToWorld(V(0, -40, 0));
const bugGantry = () => [W.bug.userData.screw, ...W.bug.userData.rods, W.bug.userData.cb];
const bugDrive = () => [W.bug.userData.gb, ...W.bug.userData.gears];

// live position bar: end plates, sweep zone, carriage marker (mirrors to match the camera)
function posHud({ x = 1300, y = 820, title, gx, sweep, plates, note, sign = 1 }) {
  return { k: 'hud', x, y, w: 580, h: 196, draw(g, tt, w, h, font) {
    g.fillStyle = '#fff'; g.font = font(26, 700); g.fillText(title, 24, 44);
    g.fillStyle = CYAN; g.font = font(26, 700); g.textAlign = 'right'; g.fillText(`${fmt(gx)} mm`, w - 24, 44); g.textAlign = 'left';
    const L = 40, R = w - 40, m = v => lerp(L, R, (sign * v / plates + 1) / 2), yb = 100;
    g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(L, yb - 3, R - L, 6);
    g.fillStyle = 'rgba(56,207,242,.3)'; const a = m(-sweep), b = m(sweep); g.fillRect(Math.min(a, b), yb - 9, Math.abs(b - a), 18);
    g.fillStyle = '#7d8a98'; g.fillRect(L - 12, yb - 22, 12, 44); g.fillRect(R, yb - 22, 12, 44);
    g.fillStyle = CYAN; g.beginPath(); g.arc(m(gx), yb, 11, 0, 7); g.fill();
    g.fillStyle = HUDT; g.font = font(18, 500); g.fillText('end plate', L - 12, yb + 46); g.textAlign = 'right'; g.fillText('end plate', R + 12, yb + 46); g.textAlign = 'left';
    g.fillStyle = '#e6ebf0'; g.font = font(19, 500); g.fillText(note, 24, h - 22);
  } };
}
function scanHud(row) {   // the readings as they arrive, drawn as the team plots them: forward runs up the page
  return { k: 'hud', x: 1470, y: 196, w: 410, h: 760, draw(g, tt, w, h, font) {
    g.fillStyle = '#fff'; g.font = font(27, 700); g.fillText('C-scan', 26, 46);
    g.fillStyle = HUDT; g.font = font(21, 500); g.textAlign = 'right'; g.fillText(`Row ${row + 1} / ${ROWS}`, w - 26, 46); g.textAlign = 'left';
    const iw = 210, ih = iw * FWD / ACROSS, ix = 70, iy = 80;
    g.save(); g.imageSmoothingEnabled = false; g.translate(ix + iw, iy + ih); g.scale(-1, -1); g.drawImage(W.sheet.userData.tc, 0, 0, iw, ih); g.restore();
    g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1.5; g.strokeRect(ix, iy, iw, ih);
    g.fillStyle = HUDT; g.font = font(18, 500); g.fillText('75 mm across', ix, iy + ih + 30);
    g.save(); g.translate(ix - 16, iy + ih); g.rotate(-Math.PI / 2); g.fillText('180 mm forward  →', 0, 0); g.restore();
    const ly = h - 78; g.fillStyle = '#f4b860'; g.fillRect(26, ly, 18, 18); g.fillStyle = '#e6ebf0'; g.font = font(19, 500); g.fillText('paper', 52, ly + 16);
    g.fillStyle = '#3d46e6'; g.fillRect(150, ly, 18, 18); g.fillStyle = '#e6ebf0'; g.fillText('ink', 176, ly + 16);
    g.fillStyle = HUDT; g.font = font(18, 500); g.fillText('40 readings a second', 26, h - 24);
  } };
}

// ---------------------------------------------------------------- B1 helpers (CAD: front is −z, gantry along x)
const B = () => W.B1;
const FRONT = -1;
function b1Hide(re) { for (const p of B().parts) { const h = !!(re && re.test(p.o.name)); p.o.userData.hidden = h; p.o.visible = !h; } }
const b1M = re => B().parts.filter(p => re.test(p.o.name)).map(p => p.o);
const partC = re => () => { const bb = new THREE.Box3(); b1M(re).forEach(o => bb.union(new THREE.Box3().setFromObject(o))); return bb.getCenter(V()); };
const antenna = () => B().carriage.localToWorld(B().patchOnCarriage.clone());
const carrierTop = () => B().carriage.localToWorld(B().patchOnCarriage.clone().add(V(0, 120, 10)));
const GANTRY = /Carriage_MGN12H|Nut_T8|Tr8|Rail_MGN12x/;
const DRIVE_L = /(Stepper_17HS19|Belt_HTD|Wheel_Hub_HTD5M20T_(Front|Rear)|Tyre_TPU_80_(Front|Rear))[^R]*_L/;
const NEAR_SIDE = /Side_Plate_L|Spacer_2p5_\w+_L|_Front_L|_Rear_L|Belt_HTD_500-5M-9_L/;
let dots;
function ensureDots() {
  if (dots) return dots;
  const m = new THREE.InstancedMesh(new THREE.CircleGeometry(3.6, 24), new THREE.MeshBasicMaterial({ color: '#0b8fd4' }), 400);
  m.rotation.x = -Math.PI / 2; m.count = 0; m.frustumCulled = false; m.layers.set(1); E.scene.add(m); dots = m; return m;
}
const ROWS_B = 8, COLS_B = 21, ROWT_B = 1.45, STEP_B = 25, SW_B = 100;   // illustrative: 25 mm rows, 10 mm between dots
function b1Scan(t, extra = 0) {
  const tt = clamp(t, 0, ROWS_B * ROWT_B), done = tt >= ROWS_B * ROWT_B, row = Math.min(ROWS_B - 1, Math.floor(tt / ROWT_B)), f = done ? 1 : (tt - row * ROWT_B) / ROWT_B;
  const dir = row % 2 ? -1 : 1, sw = clamp(f / .8), gx = dir * lerp(-SW_B, SW_B, sine(sw)), st = row < ROWS_B - 1 ? io(ramp(f, .8, 1)) : 0;
  const z = FRONT * ((row + st) * STEP_B + extra); poseB1(B(), { z, gx });
  const a0 = antenna().sub(V(gx, 0, z));            // antenna position at gx = 0, z = 0
  let inRow = 0; for (let c = 0; c < COLS_B; c++) { const xc = -SW_B + c * 10; if (dir * (xc - gx) <= 1e-6) inRow++; }
  const n = row * COLS_B + inRow, d = ensureDots(), M = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / COLS_B), c0 = i % COLS_B, c = r % 2 ? COLS_B - 1 - c0 : c0;
    M.makeTranslation(a0.x - SW_B + c * 10, -(a0.z + FRONT * r * STEP_B), 1.2); d.setMatrixAt(i, M);
  }
  d.count = n; d.instanceMatrix.needsUpdate = true;
  return { row, n, gx };
}
function b1Hud(row, n) {
  return { k: 'hud', x: 1340, y: 600, w: 540, h: 370, draw(g, tt, w, h, font) {
    g.fillStyle = '#fff'; g.font = font(27, 700); g.fillText(`Line ${row + 1} / ${ROWS_B}`, 26, 46);
    g.fillStyle = HUDT; g.font = font(21, 500); g.textAlign = 'right'; g.fillText(`${n} readings`, w - 26, 46); g.textAlign = 'left';
    const gx = 50, gy = 84, sx = (w - 100) / (COLS_B - 1), sy = (h - 150) / (ROWS_B - 1);
    for (let r = 0; r < ROWS_B; r++) for (let c = 0; c < COLS_B; c++) {
      const i = r * COLS_B + (r % 2 ? COLS_B - 1 - c : c), on = i < n;
      g.fillStyle = on ? '#2aa8ea' : 'rgba(255,255,255,.2)'; g.beginPath(); g.arc(gx + c * sx, gy + (ROWS_B - 1 - r) * sy, on ? 5.5 : 3, 0, 7); g.fill();
    }
    g.fillStyle = HUDT; g.font = font(18, 500); g.fillText('Each dot = one reading · forward ↑', 26, h - 24);
  } };
}
const b1Reset = () => { W.bug.visible = false; W.sheet.visible = false; B().root.visible = true; b1Hide(null); poseB1(B(), {}); if (dots) dots.count = 0; };

// ---------------------------------------------------------------- chapters
const CH6 = { shots: [
  { id: 'c6-photo', dur: 5,
    enter() { B().root.visible = false; W.scanCard.visible = false; protoShow(true); keyAt(0, 0); if (dots) dots.count = 0; protoScan(0, .25); },
    cam: () => ({ p: V(420, 360, 520), q: V(0, 20, -10), f: 30 }),
    text: () => [
      { k: 'photo', img: PH.test, t0: -1, fi: .01, fo: .01, zoom: .06, t1: 5 },
      box('First prototype', 'October 2026 · a sensor on wheels scans a printed sheet', WPC[2], 1),
      pillNote('Team photo · first prototype under test'),
    ], notes: 'The first prototype, printed in October to prove the scanning pattern before the microwave hardware arrived.' },
  { id: 'c6-est', dur: 6,
    enter() { protoOnly(); protoScan(0, .25); },
    cam: t => { const c = V(0, 30, ZB0 - 40); const a = frameAt(c, 800, 148, 34, 30, .44, .56), b = frameAt(c, 730, 152, 33, 30, .44, .56); return { p: a.p.lerp(b.p, sine(t / 6)), q: a.q.lerp(b.q, sine(t / 6)), f: 30 }; },
    text: () => [
      box('First prototype', 'A lead-screw gantry on four wheels, over a printed sheet', WPC[2]),
      { k: 'callout', at: sensorW, bx: 1240, by: 300, label: 'Optical sensor', value: 'Stand-in for the microwave probe', c: WPC[1], t0: 1.4 },
      { k: 'callout', at: () => V(-62, .5, SCAN_Z0 - 30), bx: 260, by: 820, label: 'Printed test sheet', value: 'Star, dots and a cross in black ink', c: WPC[4], t0: 2.4 },
    ], notes: 'Establish the whole buggy on the test sheet: star, dots and cross drawn in black ink.' },
  { id: 'c6-gantry', dur: 8,
    enter() { protoOnly(); protoScan(0, .25); },
    at(t) { this._gx = SWEEP * Math.sin(t * Math.PI / 2.5); protoPose({ z: ZB0, gx: this._gx }); glow(bugGantry(), out(ramp(t, .3, 1.2)) * .7); },
    leave() { glow(bugGantry(), 0); },
    cam: t => { const c = V(0, 50, ZB0 - 72); const a = frameAt(c, 640, 200, 30, 30, .45, .46), b = frameAt(c, 590, 197, 29, 30, .45, .46); return { p: a.p.lerp(b.p, sine(t / 8)), q: a.q.lerp(b.q, sine(t / 8)), f: 30 }; },
    text() { const gx = this._gx || 0; return [
      box('The gantry sweeps across', 'A lead screw drives the sensor carriage along two rods', WPC[2]),
      { k: 'callout', at: () => W.bug.userData.car.localToWorld(V(0, 10, 0)), bx: 160, by: 240 + 0, label: 'Sensor carriage', value: 'WP2 · moves parallel to the axles', c: WPC[2], t0: 1.2 },
      posHud({ title: 'Carriage position', gx, sweep: SWEEP, plates: 112, note: '75 mm sweep · a reading every 0.83 mm', sign: xSign(W.bug.localToWorld(V(0, 56, -72))), t0: .8 }),
    ]; }, notes: 'Across the strip the lead screw turns and the carriage runs along the rods, carrying the optical sensor 75 mm from side to side, well inside the end plates.' },
  { id: 'c6-drive', dur: 8,
    enter() { protoOnly(); protoScan(0, .25); },
    at(t) { this._d = 40 * sine(ramp(t, .8, 7)); protoPose({ z: ZB0 + this._d, gx: -SWEEP }); glow(bugDrive(), out(ramp(t, .3, 1.2)) * .7); },
    leave() { glow(bugDrive(), 0); },
    cam: t => { const z = ZB0 + 40 * ramp(t, 0, 8); const c = V(-60, 35, z + 5); return frameAt(c, 640, -62, 12, 30, .44, .55); },
    text() { const d = this._d || 0; return [
      box('The wheels carry it forward', 'A geared motor turns the front axle; the buggy rolls on', WPC[3]),
      { k: 'callout', at: bugW(-63, 50, 54), bx: 360, by: 300, label: 'Gear-train drive', value: 'WP3 · motor to front axle', c: WPC[3], t0: 1.2 },
      { k: 'hud', x: 1300, y: 760, w: 580, h: 196, t0: .8, draw(g, tt, w, h, font) {
        g.fillStyle = '#fff'; g.font = font(26, 700); g.fillText('Forward travel', 24, 44);
        g.fillStyle = CYAN; g.textAlign = 'right'; g.fillText(`${d.toFixed(1)} mm`, w - 24, 44); g.textAlign = 'left';
        const rows = Math.floor(d / DZ + 1e-6); g.fillStyle = '#e6ebf0'; g.font = font(21, 500); g.fillText(`= ${rows} row${rows === 1 ? '' : 's'} of 2.77 mm`, 24, 92);
        for (let i = 0; i < 15; i++) { g.fillStyle = i < rows ? CYAN : 'rgba(255,255,255,.18)'; g.fillRect(24 + i * 35, 116, 28, 18); }
        g.fillStyle = HUDT; g.font = font(18, 500); g.fillText('One row per gantry sweep', 24, h - 22);
      } },
    ]; }, notes: 'Forward motion comes from the motor and gear train on the front axle. The buggy rolls, without sliding, 2.77 mm per row.' },
  { id: 'c6-raster', dur: 18,
    enter() { protoOnly(); },
    at(t) { this._r = protoScan(t, .25); },
    cam: t => { const k = clamp(t / 16.25), z = ZB0 + SENSOR_Z + FWD * k; return frameAt(V(0, 30, z + 15 - 60 * k), 820, 180, 50, 30, .40, .54); },
    text() { const r = this._r || { row: 0 }; return [
      box('Sweep a row, step forward, sweep back', 'The sensor colours a square for every reading', WPC[4]),
      scanHud(r.row),
      pillNote('Rebuilt from the team’s photos · replay about 9× real speed'),
    ]; }, notes: 'The whole scan, sped up. Each square is one reading: orange where the sensor sees paper, blue where it sees ink. 145 seconds in real life, 40 readings a second.' },
  { id: 'c6-result', dur: 6, hold: true,
    enter() { protoOnly(); protoScan(99, .25); },
    cam: () => ({ p: V(420, 380, 520), q: V(0, 25, 0), f: 30 }),
    text: () => [
      { k: 'panel', x: 0, y: 0, w: 1920, h: 1080, t0: -1, fi: .01, draw(g, t, w, h, font) {
        g.fillStyle = '#eef1f4'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#121820'; g.font = font(50, 700); g.fillText('The shapes come through', 80, 112);
        g.fillStyle = '#5d6875'; g.font = font(24, 500); g.fillText('The team’s C-scan from the scan log of 21 Oct 2026, beside the sheet it scanned', 80, 156);
        const k1 = out(ramp(t, .2, .9)), k2 = out(ramp(t, .6, 1.3));
        const im = PH.cscan, ix = 80, iy = 200, ih = 780, iw = ih * 760 / 800;
        g.globalAlpha = k1; g.fillStyle = '#fff'; g.fillRect(ix - 10, iy - 10, iw + 20, ih + 20); if (im.naturalWidth) g.drawImage(im, ix, iy, iw, ih);
        g.fillStyle = '#5d6875'; g.font = font(19, 500); g.fillText('Team C-scan · plot view flattened', ix, iy + ih + 44);
        const sh = PH.sheet, sx = ix + iw + 60, sw = 400, shh = sw * 420 / 395;
        g.globalAlpha = k2; if (sh.naturalWidth) g.drawImage(sh, sx, iy, sw, shh);
        g.fillStyle = '#5d6875'; g.fillText('The sheet, turned to match', sx, iy + shh + 34);
        const st = [['75 × 180 mm', 'scanned'], ['145 s', 'to scan it'], ['40 /s', 'readings a second'], ['0.83 × 2.77 mm', 'per reading · target 1 × 5 mm']];
        st.forEach(([v, l], i) => { const k = out(ramp(t, 1 + i * .25, 1.6 + i * .25)); g.globalAlpha = k; const y = 260 + i * 180 + (1 - k) * 12;
          g.fillStyle = '#121820'; g.font = font(54, 700); g.fillText(v, 1370, y); g.fillStyle = '#5d6875'; g.font = font(22, 500); g.fillText(l, 1370, y + 38); });
        g.globalAlpha = 1;
      } },
    ], notes: 'PROP CUE: turn to the real prototype. Left: the team’s real C-scan. The star, the two dots and the cross all come through. Click to continue.' },
  { id: 'c6-wp', dur: 5, hold: true,
    enter() { protoOnly(); protoScan(99, .25); },
    cam: t => { const c = V(0, 40, ZB0 + FWD - 30); return frameAt(c, 1050 - t * 6, 145, 30, 30, .32, .55); },
    text: () => [
      box('Every package starts here', 'What the first prototype gave each work package', WPC[2]),
      wpPanel([{ name: 'Prototype', at: .5, text: STAGES.proto }], 1.8),
    ], notes: 'The first column of the work-package blocks: what the prototype proved or stood in for in each package. WP6 is not needed on a flat sheet. Click to continue.' },
] };

const CH7 = { shots: [
  { id: 'c7-assemble', dur: 11,
    enter() { b1Reset(); W.scanCard.visible = false; keyAt(0, 0); },
    at(t) {
      protoScan(99, .25); W.bug.position.z = 30; protoShow(t < 3.2, ramp(t, .3, 3.2));
      poseB1(B(), { asm: { chassis: ramp(t, 1.7, 3.7), wheels: ramp(t, 3.0, 4.8), drive: ramp(t, 4.3, 6.0), gantry: ramp(t, 5.6, 7.6), probe: ramp(t, 7.0, 8.7) } });
    },
    cam: t => { const c = V(0, 70, 20); const a = frameAt(c, 950, 215, 30, 30, .45, .56), b = frameAt(c, 840, 220, 28, 30, .45, .56); return { p: a.p.lerp(b.p, sine(t / 11)), q: a.q.lerp(b.q, sine(t / 11)), f: 30 }; },
    text: () => [
      { k: 'callout', at: partC(/Side_Plate_L/), bx: 220, by: 300, label: 'Printed chassis', value: 'WP2 · PETG plates and decks', c: WPC[2], t0: 3.6, t1: 6.6 },
      { k: 'callout', at: partC(/Belt_HTD_500-5M-9_L/), bx: 220, by: 760, label: 'Belt drive', value: 'WP3 · a stepper per side', c: WPC[3], t0: 5.2, t1: 8.2 },
      { k: 'callout', at: carrierTop, bx: 1680, by: 300, align: 'r', label: 'Probe carriage', value: 'WP1 · 5 GHz patch antenna underneath', c: WPC[1], t0: 8.4 },
      { k: 'box', text: 'B1, the mobile scanning platform', sub: 'Printed and assembled · the real one is on the turntable', c: WPC[2], t0: 2.2 },
    ], notes: 'The prototype’s parts lift away and B1 assembles in their place: chassis, wheels and belt drive, gantry, then the probe carrier with the patch antenna.' },
  { id: 'c7-gantry', dur: 8,
    enter() { b1Reset(); },
    at(t) { this._gx = SW_B * Math.sin(t * Math.PI / 2.5); poseB1(B(), { gx: this._gx }); glow(b1M(GANTRY), out(ramp(t, .3, 1.2)) * .32); },
    leave() { glow(b1M(GANTRY), 0); },
    cam: t => { const c = V(0, 105, 40); const a = frameAt(c, 930, 196, 30, 30, .45, .48), b = frameAt(c, 860, 192, 29, 30, .45, .48); return { p: a.p.lerp(b.p, sine(t / 8)), q: a.q.lerp(b.q, sine(t / 8)), f: 30 }; },
    text() { const gx = this._gx || 0; return [
      box('The gantry sweeps across', 'A lead screw on an MGN12 rail carries the probe', WPC[2]),
      { k: 'callout', at: carrierTop, bx: 1770, by: 260, align: 'r', label: 'Probe carriage', value: 'WP2 · parallel to the axles', c: WPC[2], t0: 1.2 },
      { k: 'callout', at: partC(/Motor_Mount_NEMA14/), bx: 150, by: 300, label: 'Gantry stepper', value: 'Turns the lead screw', c: WPC[2], t0: 2.2 },
      posHud({ title: 'Carriage position', gx, sweep: SW_B, plates: 150, note: '±100 mm sweep, inside the side plates', sign: xSign(V(0, 100, 40)) }),
    ]; }, notes: 'The gantry is a 2040 extrusion with an MGN12 rail. A small stepper turns the lead screw and moves the probe carriage across, ±100 mm at the scan edge.' },
  { id: 'c7-drive', dur: 8,
    enter() { b1Reset(); b1Hide(/Side_Plate_L|Spacer_2p5_\w+_L/); },
    at(t) { this._z = 70 * sine(ramp(t, .8, 7)); poseB1(B(), { z: FRONT * this._z }); glow(b1M(DRIVE_L), out(ramp(t, .3, 1.2)) * .3); },
    leave() { glow(b1M(DRIVE_L), 0); b1Hide(null); },
    cam: t => { const z = FRONT * 70 * ramp(t, 0, 8); return frameAt(V(-130, 60, z + 5), 640, -118, 14, 30, .47, .56); },
    text() { const d = this._z || 0, deg = d / 40 * 180 / Math.PI; return [
      box('The belt drive', 'Each stepper turns a rear wheel; a timing belt turns the front one', WPC[3]),
      { k: 'callout', at: () => partC(/Stepper_17HS19\S*_L/)().add(V(0, 0, 0)), bx: 1250, by: 230, label: 'Stepper and gearbox', value: 'WP3 · drives the rear wheel', c: WPC[3], t0: 1.2 },
      { k: 'callout', at: () => partC(/Belt_HTD_500-5M-9_L/)().add(V(-4, 18, -30)), bx: 150, by: 250, label: 'HTD timing belt', value: 'Front wheel turns with the rear', c: WPC[3], t0: 2.2 },
      { k: 'hud', x: 1300, y: 740, w: 580, h: 210, t0: .8, draw(g, tt, w, h, font) {
        g.fillStyle = '#fff'; g.font = font(26, 700); g.fillText('Forward travel', 24, 44);
        g.fillStyle = CYAN; g.textAlign = 'right'; g.fillText(`${d.toFixed(1)} mm`, w - 24, 44); g.textAlign = 'left';
        g.fillStyle = '#e6ebf0'; g.font = font(21, 500); g.fillText(`Wheels turned ${deg.toFixed(0)}°`, 24, 92);
        g.fillStyle = HUDT; g.font = font(19, 500); g.fillText('80 mm tyres: one turn = 251 mm forward', 24, 140); g.fillText('No slip: the distance follows the wheel angle', 24, 172);
      } },
      pillNote('Near side plate hidden for clarity'),
    ]; }, notes: 'Forward motion: each side has a stepper and gearbox on the rear wheel, and an HTD timing belt turns the front wheel with it, so B1 rolls a set distance per row.' },
  { id: 'c7-scan', dur: 12.4,
    enter() { b1Reset(); b1Hide(/Front_Platform|Spacer_2p5|Side_Plate_L|Rear_Electronics_Deck|Rear_Subframe|Motor_Retainer_Strap/); },
    at(t) { this._r = b1Scan(t); },
    leave() { b1Hide(null); },
    cam: t => { const z = FRONT * clamp(t / 11.6) * (ROWS_B - 1) * STEP_B; return frameAt(V(0, 30, z + 30), 880, 232, 38, 30, .42, .58); },
    text() { const r = this._r || { row: 0, n: 0 }; return [
      box('Sweep a line, step forward, sweep back', 'A reading at the antenna for every dot', WPC[1]),
      { k: 'callout', at: antenna, bx: 150, by: 820, label: 'Patch antenna', value: 'WP1 · 5 GHz, on the carriage', c: WPC[1], t0: 1 },
      b1Hud(r.row, r.n), pillNote('Illustrative spacing (FR1 grid: 1 × 5 mm) · decks and near side plate hidden for clarity'),
    ]; }, notes: 'The same pattern as the prototype, on B1, seen from low at the front so the readings under the robot show. FR1 asks for a 1 × 5 mm grid; the dots here are spaced out so they can be seen.' },
  { id: 'c7-map', dur: 5,
    enter() { b1Reset(); },
    at(t) { this._r = b1Scan(99, 420 * sine(ramp(t, .3, 4.2))); },
    cam: t => frameAt(V(0, 0, -150), 900 - t * 10, 25, 52, 30, .42, .58),
    text() { const r = this._r || { row: 0, n: 0 }; return [
      box('Every reading keeps its place', 'Line by line, the readings build the map', WPC[4]),
      b1Hud(r.row, r.n), pillNote('Illustrative spacing (FR1 grid: 1 × 5 mm)'),
    ]; }, notes: 'B1 rolls on and leaves the grid of readings behind. Each dot is a reading tied to where the antenna was; together they make the C-scan.' },
  { id: 'c7-hold', dur: 6, hold: true,
    enter() { b1Reset(); },
    cam: t => frameAt(V(0, 70, 0), 1080 - t * 6, 215, 28, 30, .31, .55),
    text: () => [
      box('Each package moved on with B1', 'The real B1 is on the turntable', WPC[2]),
      wpPanel([{ name: 'Prototype', at: -9, text: STAGES.proto }, { name: 'B1 now', at: .5, text: STAGES.b1 }], 1.9),
    ], notes: 'PROP CUE: turn to B1 on the turntable. The panel shows each work package moving on from the prototype to B1, and the order data flows through them. Click to continue.' },
] };

export const FILM = [CH6, CH7];
