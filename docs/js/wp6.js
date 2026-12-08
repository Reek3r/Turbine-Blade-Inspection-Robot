// WP6 · Adhesion and Retention Feasibility (deck v3 p37–39, annotated p39).
// Light theme, Poppins. Colour meaning: blue = air / vacuum, orange = force / pressure, WP6 red = ownership, amber = warning.
// World: R11 (team CAD, models/r11.glb), a curved GFRP blade section (R 1.5 m) that runs from flat to vertical,
// and the front vacuum shield alone on a GFRP coupon, cut away. Every beat holds until a click.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { E, V, clamp, lerp, ramp, io, out, sine, frameAt, project, LAYER_NOEDGE, renderFrame, P } from './engine.js';
import { W, keyAt, glow } from './world.js';

export const C = { wp6: '#d9482b', air: '#2a7de1', airD: '#1c5fb3', force: '#ee8418', amber: '#e0a100', ink: '#121820', mute: '#5d6875', green: '#23935e', line: '#c9d1da' };
const FAM = "Poppins, 'Segoe UI', system-ui, sans-serif";
const F = (px, w = 500) => `${w} ${px}px ${FAM}`;
const WPC = [null, '#0a7fbf', '#d27612', '#6650c8', '#138a5c', '#c8336f', '#d9482b'];

// ================================================================ text with layout records (for the automatic checks)
let REC = true, RO = [0, 0];
function rec(s, x, y, w, h, size, role) { if (REC) (E.boxes ||= []).push({ s, x: x + RO[0], y: y + RO[1], w, h, size, role }); }
function T(g, s, x, y, o = {}) {
  const size = o.size || 28, w = o.w || 500; g.font = F(size, w); g.textAlign = o.align || 'left'; g.fillStyle = o.c || C.ink;
  const m = g.measureText(s).width, x0 = o.align === 'right' ? x - m : o.align === 'center' ? x - m / 2 : x;
  if (o.halo) { g.lineWidth = o.halo; g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineJoin = 'round'; g.strokeText(s, x, y); }
  g.fillText(s, x, y); g.textAlign = 'left';
  if (g.globalAlpha > .4 && o.role !== 'none') rec(s, x0, y - size * .78, m, size * 1.02, size, o.role || 'text');
  return m;
}
const tw = (g, s, size, w = 500) => { g.font = F(size, w); return g.measureText(s).width; };
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function card(g, x, y, w, h, o = {}) {
  g.save(); g.shadowColor = 'rgba(18,24,32,.10)'; g.shadowBlur = 24; g.shadowOffsetY = 6;
  g.fillStyle = o.fill || '#ffffff'; rr(g, x, y, w, h, o.r ?? 16); g.fill(); g.restore();
  if (o.stroke !== false) { g.strokeStyle = o.stroke || 'rgba(18,24,32,.10)'; g.lineWidth = 1.5; rr(g, x, y, w, h, o.r ?? 16); g.stroke(); }
  rec('[card]', x, y, w, h, 0, 'panel');
}
function arrowHead(g, x, y, ang, s) { g.beginPath(); g.moveTo(x, y); g.lineTo(x - s * Math.cos(ang - .45), y - s * Math.sin(ang - .45)); g.lineTo(x - s * Math.cos(ang + .45), y - s * Math.sin(ang + .45)); g.closePath(); g.fill(); }
// straight arrow a→b drawn to fraction k
function arrow(g, ax, ay, bx, by, k, col, wd = 7, head = 24) {
  if (k <= 0) return; const ex = lerp(ax, bx, k), ey = lerp(ay, by, k), ang = Math.atan2(by - ay, bx - ax);
  const hx = ex - Math.cos(ang) * head * .6, hy = ey - Math.sin(ang) * head * .6;
  g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = wd + 5; g.beginPath(); g.moveTo(ax, ay); g.lineTo(hx, hy); g.stroke();
  g.strokeStyle = col; g.lineWidth = wd; g.beginPath(); g.moveTo(ax, ay); g.lineTo(hx, hy); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.85)'; arrowHead(g, ex + Math.cos(ang) * 3, ey + Math.sin(ang) * 3, ang, head + 7); g.fillStyle = col; arrowHead(g, ex, ey, ang, head);
}
// flowing stream along a screen polyline (dashes move with time), drawn to fraction k
function stream(g, pts, k, t, col, wd = 6) {
  if (k <= 0 || pts.some(p => !p)) return;
  const L = []; let tot = 0; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); L.push(d); tot += d; }
  const want = tot * clamp(k); const path = [pts[0]]; let acc = 0;
  for (let i = 1; i < pts.length; i++) { if (acc + L[i - 1] >= want) { const f = (want - acc) / L[i - 1]; path.push({ x: lerp(pts[i - 1].x, pts[i].x, f), y: lerp(pts[i - 1].y, pts[i].y, f) }); break; } path.push(pts[i]); acc += L[i - 1]; }
  const line = () => { g.beginPath(); g.moveTo(path[0].x, path[0].y); for (const p of path.slice(1)) g.lineTo(p.x, p.y); };
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = wd + 5; line(); g.stroke();
  g.strokeStyle = col; g.globalAlpha *= .35; g.lineWidth = wd; line(); g.stroke(); g.globalAlpha /= .35;
  g.setLineDash([16, 13]); g.lineDashOffset = -t * 46; g.strokeStyle = col; g.lineWidth = wd; line(); g.stroke(); g.setLineDash([]);
  const a = path.at(-2) || path[0], b = path.at(-1); const ang = Math.atan2(b.y - a.y, b.x - a.x);
  if (path.length > 1 && Math.hypot(b.x - a.x, b.y - a.y) > .5) { g.fillStyle = 'rgba(255,255,255,.9)'; arrowHead(g, b.x + Math.cos(ang) * 3, b.y + Math.sin(ang) * 3, ang, 25); g.fillStyle = col; arrowHead(g, b.x, b.y, ang, 19); }
}
// label with a leader line onto a part: box at (bx, by) (top-left, or right edge when align 'r'), anchor q (screen)
function label(g, q, text, bx, by, o = {}) {
  if (!q) return; const size = o.size || 30, k = o.k ?? 1; if (k <= 0) return;
  const w = tw(g, text, size, o.w || 600) + 28, h = size + 22; const x = o.align === 'r' ? bx - w : bx, y = by;
  // leader from the nearest box edge to the anchor
  const lx = clamp(q.x, x, x + w), ly = q.y < y ? y : q.y > y + h ? y + h : y + h / 2; const lx2 = (q.y >= y && q.y <= y + h) ? (q.x < x ? x : x + w) : lx;
  const d = out(clamp(k * 1.6));
  if (!o.noLeader) {
    g.strokeStyle = o.lc || 'rgba(18,24,32,.78)'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(lerp(q.x, lx2, d), lerp(q.y, ly, d)); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(q.x, q.y, 8, 0, 7); g.fill(); g.fillStyle = o.c || C.ink; g.beginPath(); g.arc(q.x, q.y, 4.5, 0, 7); g.fill();
  }
  const a0 = g.globalAlpha; g.globalAlpha = a0 * out(ramp(k, .35, 1));
  g.fillStyle = 'rgba(255,255,255,.9)'; rr(g, x, y, w, h, 10); g.fill();
  if (o.bar) { g.fillStyle = o.bar; g.fillRect(x, y + 9, 5, h - 18); }
  T(g, text, x + 14, y + h / 2 + size * .36, { size, w: o.w || 600, c: o.c || C.ink, role: 'label' });
  g.globalAlpha = a0; return { x, y, w, h };
}
function pill(g, text, x, y, o = {}) {
  const size = o.size || 24, w = tw(g, text, size, 500) + 36, h = size + 20, x0 = o.align === 'r' ? x - w : x;
  g.fillStyle = o.fill || 'rgba(18,24,32,.80)'; rr(g, x0, y, w, h, h / 2); g.fill();
  T(g, text, x0 + 18, y + h / 2 + size * .36, { size, c: o.c || '#eef2f5', role: 'pill' });
  return w;
}

// ================================================================ section title bar (deck style: WP pill + title), beat heading under it
function titleBar(g, head, a = 1, sub) {
  const x = 48, y = 30, h = 84; const title = 'Adhesion and Retention Feasibility';
  const w = 150 + tw(g, title, 38, 700) + 40;
  g.fillStyle = 'rgba(255,255,255,.94)'; rr(g, x, y, w, h, h / 2); g.fill(); g.strokeStyle = 'rgba(18,24,32,.18)'; g.lineWidth = 2; rr(g, x, y, w, h, h / 2); g.stroke();
  g.strokeStyle = C.wp6; g.lineWidth = 3.5; rr(g, x + 12, y + 12, 112, h - 24, (h - 24) / 2); g.stroke();
  T(g, 'WP6', x + 68, y + 55, { size: 30, w: 700, c: C.wp6, align: 'center', role: 'title' });
  T(g, title, x + 146, y + 56, { size: 38, w: 700, role: 'title' });
  rec('[titlebar]', x, y, w, h, 0, 'panel');
  if (head) { const ga = g.globalAlpha; g.globalAlpha = ga * a; T(g, head, 56, 176, { size: 44, w: 700, c: '#2b323b', role: 'head' }); if (sub) T(g, sub, 58, 218, { size: 28, w: 500, c: C.mute, role: 'sub' }); g.globalAlpha = ga; }
}

// ================================================================ timeline board (the spine, simplified): six lanes, today line, bubbles
const LANES = [
  [1, 'Microwave sensing', [2026, 10, 26], [2027, 3, 5]], [2, 'Platform, stand-off', [2026, 9, 28], [2027, 3, 5]],
  [3, 'Traversal, motor control', [2026, 10, 12], [2027, 2, 26]], [4, 'Positioning, mapping', [2026, 10, 12], [2027, 3, 19]],
  [5, 'Acquisition and data', [2026, 12, 7], [2027, 3, 5]], [6, 'Adhesion, retention', [2026, 10, 12], [2027, 5, 7]],
];
const D0 = Date.UTC(2026, 8, 1), DAY = 864e5, BX0 = 520, BX1 = 1848, BDAYS = (Date.UTC(2027, 6, 1) - D0) / DAY;
const bx = ([y, m, d]) => BX0 + (Date.UTC(y, m - 1, d) - D0) / DAY / BDAYS * (BX1 - BX0);
const LY0 = 330, LH = 86, laneY = i => LY0 + i * LH + LH / 2;
const TODAY = bx([2026, 12, 4]);
export const BUB = { x: TODAY, y: laneY(5) };
const TASKS = [['6.4', [2027, 2, 12], -1], ['6.5', [2027, 3, 5], 1], ['M4', [2027, 3, 19], -1, 'm'], ['6.6', [2027, 3, 26], 1], ['6.7', [2027, 5, 7], -1]];
function board(g, t, o) {   // o: { fill 0..1 (WP6 lane progress to today), tasks 0..1, status 0..1, pulse }
  g.fillStyle = '#eef1f4'; g.fillRect(0, 0, 1920, 1080);
  T(g, 'Work packages on the timeline', 56, 190, { size: 40, w: 700, c: '#2b323b', role: 'head' });
  T(g, 'Grant Pack dates · September 2026 to June 2027', 58, 232, { size: 26, c: C.mute, role: 'sub' });
  const months = ['Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
  for (let i = 0; i <= 10; i++) { const y = 2026 + Math.floor((8 + i) / 12), m = (8 + i) % 12 + 1; const x = bx([y, m, 1]);
    g.strokeStyle = '#d6dce3'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, LY0 - 18); g.lineTo(x, LY0 + 6 * LH); g.stroke();
    if (i < 10) { const x2 = bx([2026 + Math.floor((9 + i) / 12), (9 + i) % 12 + 1, 1]); T(g, months[i], (x + x2) / 2, LY0 - 30, { size: 24, w: 500, c: C.mute, align: 'center', role: 'tick' }); } }
  LANES.forEach(([wp, name, a, b], i) => {
    const y = laneY(i), lit = wp === 6, al = lit ? 1 : .38, ga = g.globalAlpha; g.globalAlpha = ga * al;
    g.fillStyle = WPC[wp]; rr(g, 56, y - 20, 82, 40, 20); g.fill(); T(g, 'WP' + wp, 97, y + 10, { size: 24, w: 700, c: '#fff', align: 'center', role: 'chip' });
    T(g, name, 152, y + 10, { size: 26, w: lit ? 700 : 500, c: C.ink, role: 'lane' });
    const x0 = bx(a), x1 = bx(b); g.fillStyle = WPC[wp] + '30'; rr(g, x0, y - 17, x1 - x0, 34, 17); g.fill(); g.strokeStyle = WPC[wp]; g.lineWidth = 2.5; rr(g, x0, y - 17, x1 - x0, 34, 17); g.stroke();
    if (lit && o.fill > 0) { const xe = lerp(x0, TODAY, out(o.fill)); g.save(); rr(g, x0, y - 17, x1 - x0, 34, 17); g.clip(); g.fillStyle = WPC[6]; g.fillRect(x0, y - 17, xe - x0, 34); g.restore(); }
    g.globalAlpha = ga;
  });
  // WP6 tasks on its lane
  if (o.tasks > 0) TASKS.forEach(([n, d, side, kind], j) => {
    const k = out(ramp(o.tasks, j * .14, j * .14 + .4)); if (k <= 0) return; const x = bx(d), y = laneY(5), ga = g.globalAlpha; g.globalAlpha = ga * k;
    g.fillStyle = '#fff'; g.strokeStyle = kind ? C.amber : C.wp6; g.lineWidth = 4;
    if (kind) { g.beginPath(); g.moveTo(x, y - 13); g.lineTo(x + 13, y); g.lineTo(x, y + 13); g.lineTo(x - 13, y); g.closePath(); g.fill(); g.stroke(); }
    else { g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill(); g.stroke(); }
    T(g, n, x, side < 0 ? y - 26 : y + 46, { size: 24, w: 700, c: kind ? '#8a6400' : C.wp6, align: 'center', role: 'tick' }); g.globalAlpha = ga;
  });
  // today line + bubbles
  g.strokeStyle = C.ink; g.lineWidth = 3; g.beginPath(); g.moveTo(TODAY, LY0 - 8); g.lineTo(TODAY, LY0 + 6 * LH + 4); g.stroke();
  pill(g, 'Today · 4 Dec', TODAY - 4, LY0 - 104, { size: 24, fill: C.ink });
  LANES.forEach(([wp], i) => {
    const y = laneY(i), lit = wp === 6, r = lit ? 32 : 24, ga = g.globalAlpha; g.globalAlpha = ga * (lit ? 1 : .5);
    if (lit && o.pulse) { const p = (t * .9) % 1; g.strokeStyle = C.wp6; g.globalAlpha = ga * (1 - p) * .6; g.lineWidth = 3; g.beginPath(); g.arc(TODAY, y, r + 6 + p * 26, 0, 7); g.stroke(); g.globalAlpha = ga; }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(TODAY, y, r, 0, 7); g.fill(); g.strokeStyle = WPC[wp]; g.lineWidth = lit ? 6 : 4.5; g.stroke();
    if (!(lit && o.open > 0)) T(g, String(wp), TODAY, y + (lit ? 10 : 8), { size: lit ? 28 : 24, w: 700, c: WPC[wp], align: 'center', role: 'chip' }); g.globalAlpha = ga;
  });
  if (o.status > 0) { const ga = g.globalAlpha; g.globalAlpha = ga * out(o.status);
    pill(g, 'Shields sized · bench pull test 12 Feb next', TODAY - 46, laneY(5) + 60, { size: 26, fill: C.wp6, align: 'r' }); g.globalAlpha = ga; }
}
// board zoomed about the WP6 bubble; the bubble opens as an iris onto the 3D world. k: 0 board … 1 world
let bcv = null;
function boardZoom(g, t, k, o) {
  if (k >= 1) return; const s = E.s, cw = E.ov.width, ch = E.ov.height;
  if (!bcv || bcv.width !== cw || bcv.height !== ch) { bcv = document.createElement('canvas'); bcv.width = cw; bcv.height = ch; }
  const b = bcv.getContext('2d'); b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(0, 0, cw, ch);
  const kk = io(k), sc = Math.pow(44, kk), px = lerp(BUB.x, 960, kk), py = lerp(BUB.y, 540, kk);
  b.setTransform(s * sc, 0, 0, s * sc, s * (px - BUB.x * sc), s * (py - BUB.y * sc));
  const hole = ramp(k, .18, .55);
  REC = k <= 0; board(b, t, { ...o, open: hole }); REC = true;
  // the bubble's inside fades to the world: punch a hole that grows with the bubble
  if (hole > 0) { b.globalCompositeOperation = 'destination-out'; b.globalAlpha = hole; b.beginPath(); b.arc(BUB.x, BUB.y, 26, 0, 7); b.fill(); b.globalAlpha = 1; b.globalCompositeOperation = 'source-over';
    b.strokeStyle = C.wp6; b.lineWidth = 6; b.beginPath(); b.arc(BUB.x, BUB.y, 32, 0, 7); b.stroke(); }
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(bcv, 0, 0); g.restore();
}

// ================================================================ the WP6 world
const X = {};   // world handles
const pet = (c, r = .5) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, clearcoat: .16, clearcoatRoughness: .6 });
const std = (c, r = .5, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
const M = {
  red: pet('#9b4532', .5), charcoal: pet('#2f3236', .55), tpu: std('#1c1d20', .86), epdm: std('#2b2d30', .95), uhmw: std('#ecece7', .5),
  alu: std('#c6cbd1', .36, .62), steel: std('#b8bdc3', .36, .8), rail: std('#9aa1a8', .4, .75), belt: std('#1c1d20', .8), black: std('#202226', .45, .2),
  pom: std('#efefea', .45), pcb: std('#2c6b4c', .5), driver: pet('#5f9a4c', .5), ref: pet('#c3c9d0', .6),
};
function matFor(mat, name) {
  if (/Blower_driver/.test(name)) return M.driver; if (/REF_/.test(name) && /REF_red/.test(mat)) return M.ref;
  if (/Standpipe/.test(name)) return M.charcoal; if (/Blower_Cradle/.test(name)) return M.red;
  if (/teal|PETG_orange|Signal_Orange/i.test(mat)) return M.red; if (/charcoal/i.test(mat)) return M.charcoal;
  if (/TPU/.test(mat)) return M.tpu; if (/EPDM/.test(mat)) return M.epdm; if (/UHMW/.test(mat)) return M.uhmw;
  if (/Blower_Al|Aluminium|Alu_/.test(mat)) return M.alu; if (/Rail/.test(mat)) return M.rail; if (/Belt/i.test(mat)) return M.belt;
  if (/Black/.test(mat)) return M.black; if (/POM/.test(mat)) return M.pom; if (/PCB/.test(mat)) return M.pcb; return M.steel;
}
// laminate texture for cut GFRP edges: gelcoat, biax skin plies, thick UD spar-cap plies
function laminateTex() {
  const c = document.createElement('canvas'); c.width = 8; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#eef0f1'; g.fillRect(0, 0, 8, 14);
  let y = 14; let i = 0;
  while (y < 512) { const thick = y < 70 ? 9 : 22; g.fillStyle = i % 2 ? '#c5cfbf' : '#d3dbcd'; if (y > 70) g.fillStyle = i % 2 ? '#b9c5b1' : '#c9d2c0'; g.fillRect(0, y, 8, thick); g.fillStyle = 'rgba(90,100,80,.25)'; g.fillRect(0, y + thick - 1, 8, 1); y += thick; i++; }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; return t;
}
const GEL = new THREE.MeshPhysicalMaterial({ color: '#dfe3e6', roughness: .42, clearcoat: .45, clearcoatRoughness: .35 });
let LAM = null;
// curved blade section: flat run-in, arc R to vertical, vertical run-out. Surface path s → point (z, y) and inward normal.
const BL = { R: 1500, flat: 950, up: 760, wid: 980, th: 34 };
BL.arc = Math.PI / 2 * BL.R; BL.len = BL.flat + BL.arc + BL.up;
function bladeAt(s) {   // returns {p: Vector3 (surface), n: Vector3 (free-side normal)}, x = 0
  const y0 = BL.th;
  if (s <= BL.flat) return { p: V(0, y0, BL.flat - s), n: V(0, 1, 0) };
  if (s <= BL.flat + BL.arc) { const a = (s - BL.flat) / BL.R; return { p: V(0, y0 + BL.R * (1 - Math.cos(a)), -BL.R * Math.sin(a)), n: V(0, Math.cos(a), Math.sin(a)) }; }
  return { p: V(0, y0 + BL.R + (s - BL.flat - BL.arc), -BL.R), n: V(0, 0, 1) };
}
function bladeMesh() {
  const N = 160, ss = []; for (let i = 0; i <= N; i++) { const u = i / N; ss.push(u < .2 ? u / .2 * BL.flat : u < .85 ? BL.flat + (u - .2) / .65 * BL.arc : BL.flat + BL.arc + (u - .85) / .15 * BL.up); }
  const top = [], topN = [], topI = [], cap = [], capUV = [], capI = [];
  const hw = BL.wid / 2;
  // top + bottom surfaces
  const add = (arr, v) => arr.push(v.x, v.y, v.z);
  ss.forEach((s, i) => { const { p, n } = bladeAt(s); const q = p.clone().addScaledVector(n, -BL.th);
    add(top, V(-hw, p.y, p.z)); add(top, V(hw, p.y, p.z)); add(topN, n); add(topN, n);
    add(top, V(-hw, q.y, q.z)); add(top, V(hw, q.y, q.z)); add(topN, n.clone().negate()); add(topN, n.clone().negate()); });
  for (let i = 0; i < N; i++) { const a = i * 4, b = a + 4; topI.push(a, a + 1, b, a + 1, b + 1, b); topI.push(a + 2, b + 2, a + 3, a + 3, b + 2, b + 3); }
  // ends (flat start and vertical top)
  const g1 = new THREE.BufferGeometry(); g1.setAttribute('position', new THREE.Float32BufferAttribute(top, 3)); g1.setAttribute('normal', new THREE.Float32BufferAttribute(topN, 3)); g1.setIndex(topI);
  // side caps with laminate (u along path, v through thickness), both sides; drawn double-sided
  const K = 6;
  for (const side of [-1, 1]) {
    const base = cap.length / 3;
    ss.forEach((s, i) => { const { p, n } = bladeAt(s); for (let k = 0; k <= K; k++) { const q = p.clone().addScaledVector(n, -BL.th * k / K); cap.push(side * hw, q.y, q.z); capUV.push(s / 1000, 1 - k / K); } });
    for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) { const a = base + i * (K + 1) + k, b = a + K + 1; capI.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  for (const i of [0, N]) { const { p, n } = bladeAt(ss[i]); const b0 = cap.length / 3; const q = p.clone().addScaledVector(n, -BL.th);
    cap.push(-hw, p.y, p.z, hw, p.y, p.z, -hw, q.y, q.z, hw, q.y, q.z); capUV.push(0, 1, 1, 1, 0, 0, 1, 0); capI.push(b0, b0 + 2, b0 + 1, b0 + 1, b0 + 2, b0 + 3); }
  const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(cap, 3)); g2.setAttribute('uv', new THREE.Float32BufferAttribute(capUV, 2)); g2.setIndex(capI); g2.computeVertexNormals();
  const lam = new THREE.MeshStandardMaterial({ map: LAM, roughness: .7, side: THREE.DoubleSide });
  const gel = GEL.clone(); gel.side = THREE.DoubleSide;
  const grp = new THREE.Group();
  const m1 = new THREE.Mesh(g1, gel), m2 = new THREE.Mesh(g2, lam);
  for (const m of [m1, m2]) { m.castShadow = m.receiveShadow = true; grp.add(m); }
  return grp;
}
function coupon(w, d, h) {   // flat GFRP test plate, laminate on its edges
  const lam = new THREE.MeshStandardMaterial({ map: LAM, roughness: .7 }); const tex = LAM.clone(); tex.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [lam, lam, GEL, GEL, lam, lam]); m.position.y = h / 2; m.castShadow = m.receiveShadow = true; return m;
}

// ---- triangle clipping for the cut-away (CPU, so AO and edges see the real cut geometry)
function clipPoly(poly, f) {   // keep f(p) <= 0
  const outp = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a.p), fb = f(b.p);
    if (fa <= 0) outp.push(a);
    if ((fa <= 0) !== (fb <= 0)) { const k = fa / (fa - fb); outp.push({ p: a.p.clone().lerp(b.p, k), n: a.n.clone().lerp(b.n, k).normalize() }); }
  }
  return outp;
}
function cutGeometry(mesh, toLocal, cut, keep) {   // cut {x, z}; keep=true: everything except the (x>cx, z>cz) quadrant
  const geo = mesh.geometry, pos = geo.attributes.position, nor = geo.attributes.normal, idx = geo.index;
  const mw = mesh.matrixWorld.clone().premultiply(toLocal), nm = new THREE.Matrix3().getNormalMatrix(mw);
  const vtx = i => ({ p: V(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mw), n: nor ? V(nor.getX(i), nor.getY(i), nor.getZ(i)).applyMatrix3(nm).normalize() : V(0, 1, 0) });
  const P = [], Nn = [];
  const fx = p => p.x - cut.x, fz = p => p.z - cut.z;
  const emit = poly => { for (let i = 1; i + 1 < poly.length; i++) for (const v of [poly[0], poly[i], poly[i + 1]]) { P.push(v.p.x, v.p.y, v.p.z); Nn.push(v.n.x, v.n.y, v.n.z); } };
  const n = idx ? idx.count : pos.count;
  for (let i = 0; i < n; i += 3) {
    const tri = [0, 1, 2].map(j => vtx(idx ? idx.getX(i + j) : i + j));
    if (keep) { emit(clipPoly(tri, fx)); emit(clipPoly(clipPoly(tri, p => -fx(p)), fz)); }
    else emit(clipPoly(clipPoly(tri, p => -fx(p)), p => -fz(p)));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); return g;
}
// section caps: back faces seen through the cut are drawn flat in a lighter tone of the part
function capMat(base) {
  const m = base.clone(); m.side = THREE.DoubleSide; const cap = new THREE.Color(base.color).lerp(new THREE.Color('#ffffff'), .38);
  m.onBeforeCompile = sh => { sh.uniforms.capCol = { value: cap }; sh.fragmentShader = 'uniform vec3 capCol;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n if (!gl_FrontFacing) gl_FragColor = vec4(capCol * .92, gl_FragColor.a);'); };
  m.customProgramCacheKey = () => 'cap' + cap.getHexString(); return m;
}

export async function buildWP6(url, progress) {
  LAM = laminateTex();
  const root = new THREE.Group(); root.visible = false; E.scene.add(root); X.root = root;
  // blade
  X.blade = bladeMesh(); root.add(X.blade);
  // R11
  const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
  const gl = await new Promise((res, rej) => url instanceof ArrayBuffer ? L.parse(url, '', res, rej) : L.load(url, res, null, rej)); progress && progress(.7);
  gl.scene.updateMatrixWorld(true);
  const meshes = []; gl.scene.traverse(o => { if (o.isMesh) meshes.push(o); });
  const r11 = new THREE.Group(); root.add(r11); X.r11 = r11; X.parts = [];
  for (const o of meshes) {
    const node = o.parent && o.parent.name ? o.parent : o; o.name = node.name;
    if (/^(Cube|Plane)/.test(o.name)) continue;   // stray helpers in the CAD scene
    o.userData.matName = o.material && o.material.name || ''; o.material = matFor(o.userData.matName, o.name); o.castShadow = o.receiveShadow = true;
    X.parts.push(o);
  }
  const bb = new THREE.Box3(); X.parts.forEach(o => bb.expandByObject(o)); const c = bb.getCenter(V());
  const shift = new THREE.Matrix4().makeTranslation(-c.x, -bb.min.y, -c.z); X.shift = shift;
  for (const o of X.parts) { r11.attach(o); o.position.applyMatrix4(shift); }
  X.L = bb.max.z - bb.min.z; X.H = bb.max.y - bb.min.y; X.zc = c.z;
  X.padF = X.parts.filter(o => /VAC_F_/.test(o.name)); X.padR = X.parts.filter(o => /VAC_R_/.test(o.name));
  // exhibit: the front shield alone, cut away, on a GFRP coupon. Local frame: pad centre, y = 0 on the coupon.
  const padC = new THREE.Box3(); X.parts.filter(o => /VAC_F_P_Skirt/.test(o.name)).forEach(o => padC.expandByObject(o));
  const pc = padC.getCenter(V()); // in the original CAD frame (r11 attached later, so use the gltf world)
  const blow = new THREE.Box3(); X.parts.filter(o => /VAC_F_E_Blower/.test(o.name)).forEach(o => blow.expandByObject(o)); const bc = blow.getCenter(V());
  r11.updateMatrixWorld(true);
  // pad frame relative to the robot root (after the shift): r11 is at origin here
  const padBox = new THREE.Box3(); X.padF.forEach(o => padBox.expandByObject(o)); X.padBox = padBox;
  const skirt = new THREE.Box3(); X.padF.filter(o => /Skirt|Lip|Slider/.test(o.name)).forEach(o => skirt.expandByObject(o));
  const pcen = skirt.getCenter(V()); X.padCtr = V(pcen.x, padBox.min.y, pcen.z);
  const blc = new THREE.Box3(); X.padF.filter(o => /Blower_WS/.test(o.name)).forEach(o => blc.expandByObject(o)); X.blowerTop = V(blc.getCenter(V()).x, blc.max.y, blc.getCenter(V()).z);
  const toLocal = new THREE.Matrix4().makeTranslation(-X.padCtr.x, -X.padCtr.y, -X.padCtr.z);
  const cut = { x: 0, z: blc.getCenter(V()).z - X.padCtr.z };  X.cut = cut;
  X.skirtHalf = V((skirt.max.x - skirt.min.x) / 2, 0, (skirt.max.z - skirt.min.z) / 2); X.skirtTop = skirt.max.y - padBox.min.y;
  const ex = new THREE.Group(); root.add(ex); X.ex = ex;
  const exPad = new THREE.Group(); ex.add(exPad); const CH = 16; exPad.position.y = CH; X.exPad = exPad;
  X.coupon = coupon(620, 420, CH); ex.add(X.coupon);
  const chunk = new THREE.Group(); exPad.add(chunk); X.chunk = chunk; X.chunkMats = [];
  for (const o of X.padF) {
    const capM = capMat(o.material);
    const k = new THREE.Mesh(cutGeometry(o, toLocal, cut, true), capM); k.castShadow = k.receiveShadow = true; k.name = o.name; exPad.add(k);
    const rg = cutGeometry(o, toLocal, cut, false); if (rg.attributes.position.count) { const fm = capMat(o.material); fm.transparent = true; const r = new THREE.Mesh(rg, fm); r.name = o.name; r.castShadow = true; chunk.add(r); X.chunkMats.push(fm); }
  }
  // the low-pressure air inside the shield (−ΔP), cut the same way
  const hx = X.skirtHalf.x - 14, hz = X.skirtHalf.z - 14, top = X.skirtTop - 4;
  const box = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, top - 3, hz * 2, 1, 1, 1)); box.position.y = 3 + (top - 3) / 2; box.updateMatrixWorld(true);
  X.dpMat = new THREE.MeshStandardMaterial({ color: '#5aa3ff', emissive: '#2f7de1', emissiveIntensity: 1.2, transparent: true, opacity: .0, depthWrite: false, side: THREE.DoubleSide, roughness: .4 });
  const dp = new THREE.Mesh(cutGeometry(box, new THREE.Matrix4(), cut, true), X.dpMat); dp.layers.set(LAYER_NOEDGE); dp.renderOrder = 2; exPad.add(dp); X.dp = dp;
  // the exhibit pad sits on the blade's flat run exactly where R11's front pad will be, so R11 can build around it
  placeR11(S_FLAT()); X.rFlat = X.r11.position.clone();
  ex.position.copy(X.rFlat).add(X.padCtr).sub(V(0, CH, 0)); X.coupon.visible = false;
  X.parts.forEach(o => { o.userData.home = o.position.clone(); });
  if (W.B1) { const b = W.B1.root.clone(true); root.add(b); b.position.copy(bladeAt(230).p); b.rotation.set(0, 0, 0); b.updateMatrixWorld(true); X.b1 = b;
    X.b1Box = new THREE.Box3().setFromObject(b); }
  progress && progress(1);
  return X;
}

// ---- poses
const S_FLAT = () => BL.flat - X.L / 2 - 260, S_TOP = () => BL.flat + BL.arc + X.L / 2 + 90;
function placeR11(sc) {   // robot centred at path length sc, chord between its two ends touching the surface
  const r = bladeAt(sc - X.L / 2).p, f = bladeAt(sc + X.L / 2).p, d = f.clone().sub(r).normalize();
  const a = Math.atan2(d.y, -d.z); const m = r.clone().add(f).multiplyScalar(.5);
  X.r11.position.copy(m); X.r11.rotation.set(a, 0, 0); X.r11.updateMatrixWorld(true); return a;
}
const R = (x, y, z) => X.r11.localToWorld(V(x, y, z));
const EXL = (x, y, z) => X.exPad.localToWorld(V(x, y, z));
function partsShow(re, on) { X.parts.forEach(o => { if (re.test(o.name)) o.visible = on; }); }
function setChunk(k) {   // cut-away chunk: 0 in place … 1 lifted away and gone
  X.chunk.visible = k < .999; const lift = out(k); X.chunk.position.set(lift * 160, lift * 220, lift * 120);
  const a = 1 - ramp(k, .25, .9); X.chunkMats.forEach(m => { m.opacity = a; m.transparent = k > 0; m.depthWrite = k <= 0; });
  X.chunk.traverse(o => { if (o.isMesh) o.layers.set(k > 0 ? LAYER_NOEDGE : 0); });
}
function world(o) {   // which objects are in the frame
  X.root.visible = true; X.blade.visible = true; X.r11.visible = !!o.r11; X.ex.visible = !!o.ex; if (X.b1) X.b1.visible = !!o.b1;
}
function chEnter() {
  for (const k of ['bug', 'sheet', 'scanCard']) if (W[k]) W[k].visible = false; if (W.B1) W.B1.root.visible = false; if (W.grid) W.grid.visible = false;
  E.scene.background = new THREE.Color('#e9edf1'); E.scene.fog = new THREE.Fog('#e9edf1', 5200, 14000);
  const sc = W.key.shadow.camera; Object.assign(sc, { left: -1300, right: 1300, top: 1300, bottom: -1300, far: 6000 }); sc.updateProjectionMatrix(); W.key.shadow.bias = -0.0003; W.key.shadow.normalBias = .9;
  E.nrmMat.side = THREE.DoubleSide; E.gtao.normalMaterial.side = THREE.DoubleSide;
  E.r.toneMappingExposure = 1.08;
}
export function wp6Leave() {   // used by the other chapters' enter hooks
  if (X.root) X.root.visible = false; if (W.grid) W.grid.visible = true;
  const sc = W.key.shadow.camera; Object.assign(sc, { left: -700, right: 700, top: 700, bottom: -700, far: 4000 }); sc.updateProjectionMatrix(); W.key.shadow.bias = -0.0002; W.key.shadow.normalBias = .6;
  E.nrmMat.side = THREE.FrontSide; E.gtao.normalMaterial.side = THREE.FrontSide;
  E.r.toneMappingExposure = 1.05;
}
const lightBlade = () => { W.key.position.set(-900, 3200, 2400); W.key.target.position.set(0, 700, -700); W.key.target.updateMatrixWorld(); };
const lightEx = () => { const p = X.ex.position; W.key.position.set(p.x - 900, 2000, p.z + 1300); W.key.target.position.copy(p); W.key.target.updateMatrixWorld(); };
const padGlow = (k, col) => glow([...X.padF, ...X.padR].filter(o => /Skirt|Lip_EPDM|Slider/.test(o.name)), k, col);

// ---- cameras
const camClimb = (t, sc) => { const p = bladeAt(sc).p; const c = V(0, p.y + 40, p.z + 120); return frameAt(c, 2350, 62, 9, 30, .5, .5); };
const camVert = () => { const b = bladeAt(S_TOP()); return frameAt(b.p.clone().addScaledVector(b.n, 150), 1650, 72, 4, 30, .33, .5); };
const camEx = (k = 0) => frameAt(EXL(10, 70, 0), lerp(1080, 1020, k), 38, 30, 30, .40, .60);
const camFinal = () => { placeR11(S_TOP()); return frameAt(R(0, 90, 0).add(V(0, -330, 0)), 2750, 70, 8, 30, .5, .56); };

// ---- live anchors on the exhibit (pad-local)
const AN = () => {
  const hx = X.skirtHalf.x, hz = X.skirtHalf.z, cz = X.cut.z, top = 65;
  return {
    lid: [-105, top, 30], lidR: [60, top, -48], blower: [-34, 112, cz - 22], skirt: [-70, 24, hz + 2], leak: [hx + 6, 3, cz + 40], dp: [-6, 22, cz + 46], out: [0, 210, cz], press: [95, top + 125, -55],
    outP: [[[0, 36, cz], [0, 80, cz], [0, 140, cz], [0, 220, cz]], [[-10, 120, cz], [-30, 175, cz - 10], [-58, 228, cz - 20]], [[10, 120, cz], [34, 172, cz + 10], [70, 222, cz + 24]]],
    leakP: [[[hx + 70, 2, cz + 46], [hx + 4, 2, cz + 46], [hx - 30, 7, cz + 40], [40, 16, cz + 20], [8, 22, cz + 6]], [[105, 2, hz + 55], [105, 2, hz + 4], [92, 8, hz - 30], [40, 18, cz + 30], [8, 24, cz + 8]]],
    pressP: [[[95, top + 130, -55], [95, top + 6, -55]], [[150, top + 130, -30], [150, top + 6, -30]]],
  };
};
const Pex = a => project(EXL(...a));
// cut-away labels + air streams, drawn through a mapping (live projection, or the snapshot's inset)
function cutawayLayer(g, t, map, st, lay) {   // st: {parts, air, leak, dp, press, eq}; lay: label boxes
  const A = AN();
  const ga = g.globalAlpha;
  if (st.air > 0) A.outP.forEach((pts, i) => stream(g, pts.map(map), out(ramp(st.air, i * .12, .8 + i * .1)), t, C.air));
  if (st.leak > 0) A.leakP.forEach((pts, i) => stream(g, pts.map(map), out(ramp(st.leak, i * .15, .85 + i * .1)), t + i * .3, C.air));
  if (st.press > 0) A.pressP.forEach((pts, i) => { const a = map(pts[0]), b = map(pts[1]); if (a && b) { const k = out(ramp(st.press, i * .12, .7 + i * .12)); const bob = Math.sin(t * 3 + i) * 3; arrow(g, a.x, a.y - 30 + bob, b.x, b.y + bob, k, C.force, 8, 26); } });
  if (st.dp > 0) { const q = map(A.dp); g.globalAlpha = ga * out(st.dp); if (q) { const p = lay.dp; T(g, '−ΔP', p[0], p[1], { size: p[2] || 64, w: 700, c: C.airD, halo: 10, role: 'label' }); } g.globalAlpha = ga; }
  if (st.parts > 0) {
    label(g, map(lay.lidR ? A.lidR : A.lid), 'Shield lid and walls', lay.lid[0], lay.lid[1], { k: ramp(st.parts, 0, .5), align: lay.lid[2] });
    label(g, map(A.blower), 'Blower', lay.blower[0], lay.blower[1], { k: ramp(st.parts, .2, .7), align: lay.blower[2] });
    label(g, map(A.skirt), 'Brush-strip skirt seal', lay.skirt[0], lay.skirt[1], { k: ramp(st.parts, .4, .9), align: lay.skirt[2] });
  }
  if (st.air > 0) label(g, map(A.out), 'Air out', lay.out[0], lay.out[1], { k: ramp(st.air, .3, .9), c: C.airD, noLeader: true, align: lay.out[2] });
  if (st.leak > 0) label(g, map(A.leak), 'Leak in under the skirt', lay.leak[0], lay.leak[1], { k: ramp(st.leak, .3, .9), c: C.airD, lc: C.air, align: lay.leak[2] });
  if (st.press > 0) label(g, map(A.press), 'Air pressure pushes on', lay.press[0], lay.press[1], { k: ramp(st.press, .3, .9), c: '#b75f08', noLeader: true, align: lay.press[2] });
}
// label boxes: [bx, by, {align}] — live frame (exhibit left of centre) and inset card
const LAY_LIVE = { press: [1250, 300, 'r'], blower: [70, 330], lid: [70, 430], skirt: [70, 860], out: [600, 250], leak: [940, 900], dp: [640, 760, 60] };

// ================================================================ the graph: required pressure drop vs shield area (F = ΔP × A)
const FN = 274.68 / 2;                 // N per shield (137.34)
const need = A => FN / (A / 1e4) / 1000;   // kPa for area A (cm²)
const A_MIN = FN / 6500 * 1e4, A_HALF = FN / 3250 * 1e4;   // 211.3, 422.6
function graph(g, t, x, y, w, h, st, big) {
  // st: { axes, curve (draw 0..1), dotA, dot (alpha), lim (drop 0..1), lock1, half (0..1), lock2, shade, warn }
  const fs = big ? 26 : 24, pl = x + (big ? 120 : 64), pr = x + w - (big ? 40 : 26), pt = y + (big ? 44 : 30), pb = y + h - (big ? 78 : 76); const ls = big ? 28 : 24, lrole = big ? 'label' : 'chart';
  const X_ = A => lerp(pl, pr, (A - 100) / 600), Y_ = p => lerp(pb, pt, p / 10);
  const ga = g.globalAlpha; g.globalAlpha = ga * out(st.axes);
  g.strokeStyle = C.line; g.lineWidth = 1.5;
  for (let p = 0; p <= 10; p += 2) { const yy = Y_(p); g.beginPath(); g.moveTo(pl, yy); g.lineTo(pr, yy); g.stroke(); T(g, String(p), pl - 16, yy + fs * .35, { size: fs, c: C.mute, align: 'right', role: 'tick' }); }
  for (let A = 100; A <= 700; A += 100) { const xx = X_(A); g.beginPath(); g.moveTo(xx, pb); g.lineTo(xx, pb + 8); g.stroke(); T(g, String(A), xx, pb + fs + 12, { size: fs, c: C.mute, align: 'center', role: 'tick' }); }
  T(g, 'kPa', pl - 16, pt - fs + 2, { size: fs, w: 700, c: C.mute, align: 'right', role: 'tick' });
  T(g, 'shield area each (cm²)', pr, pb + fs * 2 + (big ? 22 : 16), { size: fs, w: 500, c: C.mute, align: 'right', role: 'tick' });
  g.strokeStyle = '#7d8894'; g.lineWidth = 2; g.beginPath(); g.moveTo(pl, pt - 6); g.lineTo(pl, pb); g.lineTo(pr, pb); g.stroke();
  g.globalAlpha = ga;
  const lim = 6.5 * (1 - .5 * out(clamp(st.half || 0)));   // the blower line, halving
  // workable region: above the curve, below the blower's 6.5 kPa, right of the minimum
  if (st.shade > 0) { g.globalAlpha = ga * .18 * out(st.shade); g.fillStyle = C.green; g.beginPath(); g.moveTo(X_(A_MIN), Y_(6.5));
    for (let A = A_MIN; A <= 700; A += 4) g.lineTo(X_(A), Y_(need(A))); g.lineTo(X_(700), Y_(6.5)); g.closePath(); g.fill(); g.globalAlpha = ga;
    g.globalAlpha = ga * out(st.shade); T(g, 'workable', X_(big ? 600 : 520), Y_(big ? 5.0 : 5.1), { size: ls + 2, w: 700, c: C.green, align: 'center', role: lrole }); g.globalAlpha = ga; }
  // curve ΔP = F / A, drawn to st.curve
  if (st.curve > 0) {
    const Aend = lerp(137.4, 700, clamp(st.curve));
    g.save(); g.beginPath(); g.rect(pl, pt - 4, pr - pl, pb - pt + 4); g.clip();
    g.lineWidth = big ? 5 : 4; g.lineCap = 'round';
    const seg = (a0, a1, col, dash) => { if (a1 <= a0) return; g.strokeStyle = col; g.setLineDash(dash || []); g.beginPath(); for (let A = a0; A <= a1 + .01; A += 2) { const xx = X_(Math.min(A, a1)), yy = Y_(need(Math.min(A, a1))); A === a0 ? g.moveTo(xx, yy) : g.lineTo(xx, yy); } g.stroke(); g.setLineDash([]); };
    const w1 = clamp(st.warn || 0);
    if (w1 > 0) { seg(137.4, Math.min(Aend, A_MIN), C.amber, [10, 8]); seg(A_MIN, Aend, C.air); } else seg(137.4, Aend, C.air);
    g.restore();
    if (w1 > 0 && st.curve >= 1) { g.globalAlpha = ga * out(w1); T(g, 'more than the blower gives', X_(236), Y_(9.2), { size: ls, w: 500, c: '#8a6400', role: lrole }); g.globalAlpha = ga; }
  }
  // blower limit line(s)
  if (st.lim > 0) {
    const yy = lerp(pt - 60, Y_(6.5), out(st.lim)); g.globalAlpha = ga * clamp(st.lim * 3);
    g.strokeStyle = C.force; g.lineWidth = 3.5; g.setLineDash(st.half > 0 ? [12, 9] : []); g.beginPath(); g.moveTo(pl, yy); g.lineTo(pr, yy); g.stroke(); g.setLineDash([]);
    T(g, 'WS7040 max 6.5 kPa', pr - 6, yy - 12, { size: ls, w: 700, c: '#b75f08', align: 'right', role: lrole });
    g.globalAlpha = ga;
    if (st.half > 0) { const y2 = Y_(lim); g.strokeStyle = C.force; g.lineWidth = 3.5; g.beginPath(); g.moveTo(pl, y2); g.lineTo(pr, y2); g.stroke();
      g.globalAlpha = ga * out(ramp(st.half, .6, 1)); T(g, big ? 'half pressure 3.25 kPa' : 'half pressure', pr - 6, y2 - 12, { size: ls, w: 700, c: '#b75f08', align: 'right', role: lrole }); g.globalAlpha = ga; }
  }
  // locked points
  const lockPt = (A, p, k, col, txt, sub, place) => {
    if (k <= 0) return; const xx = X_(A), yy = Y_(p); g.globalAlpha = ga * out(k);
    g.strokeStyle = col; g.lineWidth = 2; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx, pb); g.stroke(); g.setLineDash([]);
    g.fillStyle = col; g.beginPath(); g.arc(xx, yy, big ? 11 : 9, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
    const [lx, ly, al] = place(xx, yy); T(g, txt, lx, ly, { size: big ? 30 : 24, w: 700, c: col, align: al, halo: 8, role: lrole }); if (sub) T(g, sub, lx, ly + (big ? 38 : 28), { size: ls, w: 500, c: C.mute, align: al, halo: 8, role: lrole });
    g.globalAlpha = ga;
  };
  lockPt(A_MIN, 6.5, st.lock1 || 0, C.airD, '211 cm² minimum', null, (xx, yy) => [xx + 18, Y_(big ? 8.0 : 8.3), 'left']);
  lockPt(A_HALF, 3.25, st.lock2 || 0, C.green, '423 cm² at half pressure', 'margin for skirt leakage', (xx, yy) => big ? [xx + 18, Y_(1.3), 'left'] : [xx - 14, Y_(1.95), 'right']);
  // the moving dot
  if (st.dot > 0 && st.dotA) { const A = st.dotA, xx = X_(A), yy = Y_(Math.min(need(A), 10.4)); g.globalAlpha = ga * st.dot;
    g.strokeStyle = 'rgba(42,125,225,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(pl, yy); g.lineTo(xx, yy); g.lineTo(xx, pb); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(xx, yy, 15, 0, 7); g.fill(); g.fillStyle = C.air; g.beginPath(); g.arc(xx, yy, 10, 0, 7); g.fill(); g.globalAlpha = ga; }
  return { X_, Y_ };
}
// to-scale square footprint of one shield: side √A cm; deeper blue = bigger pressure drop
function footprint(g, cx, cy, A, k, ghost, pxcm) {
  const s = Math.sqrt(A) * pxcm, x = cx - s / 2, y = cy - s / 2, dp = need(A), ga = g.globalAlpha;
  if (ghost) { const s2 = Math.sqrt(ghost) * pxcm; g.strokeStyle = C.airD; g.lineWidth = 2.5; g.setLineDash([9, 7]); g.strokeRect(cx - s2 / 2, cy - s2 / 2, s2, s2); g.setLineDash([]); }
  g.fillStyle = `rgba(42,125,225,${.10 + .55 * clamp(dp / 10)})`; g.fillRect(x, y, s, s);
  g.strokeStyle = C.airD; g.lineWidth = 3; g.strokeRect(x, y, s, s);
  // atmospheric pressure presses evenly: a light dot grid, denser when the pressure drop is bigger
  const n = Math.max(3, Math.round(3 + dp * 1.1)), st = s / n; g.fillStyle = 'rgba(255,255,255,.7)';
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.beginPath(); g.arc(x + st * (i + .5), y + st * (j + .5), 2.6, 0, 7); g.fill(); }
  g.globalAlpha = ga;
  return { x, y, s };
}

// ================================================================ final-hold furniture
const TESTS = [
  ['6.4 · 12 FEB', 'Bench pull test', ['pass: ≥ 137 N per shield']],
  ['6.5 · 5 MAR', 'Fans on vs off', ['pass: S11 and stand-off', 'unchanged']],
  ['M4 · 19 MAR', 'Go / no-go', ['if short: cut mass or angle (T7)'], 'dark'],
  ['6.6–6.7 · MAR–MAY', 'Incline holds', ['report max angle and power']],
];
function testCards(g, t, k, y0 = 848) {
  const n = 4, gap = 44, x0 = 48, w = (1872 - x0 - gap * (n - 1)) / n, h = 160;
  TESTS.forEach(([d, h1, sub, dark], i) => {
    const kk = out(ramp(k, i * .16, i * .16 + .45)); if (kk <= 0) return; const x = x0 + i * (w + gap), y = y0 + (1 - kk) * 40, ga = g.globalAlpha; g.globalAlpha = ga * kk;
    card(g, x, y, w, h, { fill: dark ? '#2a3038' : 'rgba(255,255,255,.97)', r: 18, stroke: dark ? false : 'rgba(217,72,43,.45)' });
    T(g, d, x + 24, y + 38, { size: 24, w: 700, c: dark ? '#f0b429' : C.wp6, role: 'card' });
    T(g, h1, x + 24, y + 80, { size: 32, w: 700, c: dark ? '#fff' : C.ink, role: 'card' });
    sub.forEach((s, j) => T(g, s, x + 24, y + 116 + j * 30, { size: 24, w: 500, c: dark ? '#c9d1da' : '#3d4651', role: 'card' }));
    if (i < n - 1) { g.fillStyle = '#8a949e'; const ax = x + w + 8, ay = y + h / 2; g.fillRect(ax, ay - 2, gap - 22, 4); arrowHead(g, ax + gap - 12, ay, 0, 14); }
    g.globalAlpha = ga;
  });
}
function forcePanel(g, t, x, y, w) {   // p38 in the final hold: the suction-force sum and why vacuum
  const h = 270; card(g, x, y, w, h);
  T(g, 'Required suction force at 90°', x + 26, y + 42, { size: 26, w: 700, c: '#2b323b', role: 'panel' });
  T(g, '274.68 N', x + w - 26, y + 46, { size: 40, w: 700, c: C.ink, align: 'right', role: 'panel' });
  T(g, '7 kg platform × 2 safety factor ÷ μ 0.5 friction', x + 26, y + 80, { size: 24, c: '#3d4651', role: 'panel' });
  T(g, 'illustrative assumptions', x + 26, y + 110, { size: 24, c: '#8a6400', role: 'panel' });
  g.strokeStyle = C.line; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + 26, y + 128); g.lineTo(x + w - 26, y + 128); g.stroke();
  T(g, 'Why vacuum (6.1)', x + 26, y + 162, { size: 24, w: 700, c: '#2b323b', role: 'panel' });
  WHY.forEach(([a, b2, ok], i) => { const yy = y + 194 + i * 29; T(g, a, x + 26, yy, { size: 24, w: 700, c: ok ? C.green : '#8a6400', role: 'panel' }); T(g, b2, x + 162, yy, { size: 24, c: '#3d4651', role: 'panel' }); });
}
const WHY = [['Magnets', 'GFRP is not magnetic', 0], ['Adhesives', 'leave residue, fail on wet or dusty blades', 0], ['Vacuum', 'holds on smooth GFRP, no contact damage', 1]];

// ================================================================ snapshot of the cut-away (for the final composition)
const SNAP = { cv: null, pts: null };
function takeSnap() {
  world({ ex: 1 }); lightEx(); setChunk(1); X.dpMat.opacity = .4; padGlow(0);
  const c = camEx(1); E.cam.position.copy(c.p); E.target.copy(c.q); E.cam.fov = c.f; renderFrame();
  const ce = project(EXL(10, 60, 0)); INSET.cx = ce.x + 40; INSET.cy = ce.y - 20;
  const cv = SNAP.cv || document.createElement('canvas'); cv.width = E.cv.width; cv.height = E.cv.height; cv.getContext('2d').drawImage(E.cv, 0, 0); SNAP.cv = cv;
  const A = AN(), pts = {}; const pr = a => project(EXL(...a));
  for (const k of ['lid', 'lidR', 'blower', 'skirt', 'leak', 'dp', 'out', 'press']) pts[k] = pr(A[k]);
  pts.outP = A.outP.map(l => l.map(pr)); pts.leakP = A.leakP.map(l => l.map(pr)); pts.pressP = A.pressP.map(l => l.map(pr));
  SNAP.pts = pts;
}
// inset geometry: crop (frame px) → card
const INSET = { x: 48, y: 140, w: 690, h: 696, cx: 960, cy: 540, cw: 1120 };
function insetMap(k) {   // k 0: full frame, 1: in the card. returns {map, rect}
  const ch = INSET.cw * INSET.h / INSET.w, cx0 = INSET.cx - INSET.cw / 2, cy0 = INSET.cy - ch / 2;
  const sc1 = INSET.w / INSET.cw; const kk = io(k);
  // interpolate the crop window from the full frame to the crop, and the target from the full frame to the card
  const src = { x: lerp(0, cx0, kk), y: lerp(0, cy0, kk), w: lerp(1920, INSET.cw, kk), h: lerp(1080, ch, kk) };
  const dst = { x: lerp(0, INSET.x, kk), y: lerp(0, INSET.y, kk), w: lerp(1920, INSET.w, kk), h: lerp(1080, INSET.h, kk) };
  const map = p => p && { x: dst.x + (p.x - src.x) / src.w * dst.w, y: dst.y + (p.y - src.y) / src.h * dst.h };
  return { src, dst, map, sc1 };
}
function drawInset(g, k, t) {
  if (!SNAP.cv) return null; const { src, dst, map } = insetMap(k); const s = SNAP.cv.width / 1920;
  g.save(); if (k > 0) { g.shadowColor = 'rgba(18,24,32,.16)'; g.shadowBlur = 30 * k; g.shadowOffsetY = 8 * k; } g.fillStyle = '#e9edf1'; rr(g, dst.x, dst.y, dst.w, dst.h, 18 * k); g.fill(); g.restore();
  g.save(); rr(g, dst.x, dst.y, dst.w, dst.h, 18 * k); g.clip(); g.drawImage(SNAP.cv, src.x * s, src.y * s, src.w * s, src.h * s, dst.x, dst.y, dst.w, dst.h); g.restore();
  if (k > .98) { g.strokeStyle = 'rgba(18,24,32,.14)'; g.lineWidth = 1.5; rr(g, dst.x, dst.y, dst.w, dst.h, 18); g.stroke(); rec('[inset]', dst.x, dst.y, dst.w, dst.h, 0, 'panel'); }
  return map;
}
const LAY_INSET = { blower: [66, 300], lid: [724, 560, 'r'], lidR: true, skirt: [66, 700], out: [400, 158], press: [724, 236, 'r'], leak: [730, 640, 'r'], dp: [244, 656, 52] };
function insetLayer(g, t, k, a, lay) {   // cut-away labels and streams on the inset card
  const map0 = insetMap(k).map; const P0 = SNAP.pts; if (!P0) return;
  const st = { parts: 1, air: 1, leak: 1, dp: 1, press: 1 };
  const ga = g.globalAlpha; g.globalAlpha = ga * a;
  // map pad-local anchors via the snapshot's projected points
  const idx = new Map(); const A = AN();
  const keyOf = arr => JSON.stringify(arr);
  for (const k2 of ['lid', 'lidR', 'blower', 'skirt', 'leak', 'dp', 'out', 'press']) idx.set(keyOf(A[k2]), P0[k2]);
  A.outP.forEach((l, i) => l.forEach((p, j) => idx.set(keyOf(p), P0.outP[i][j]))); A.leakP.forEach((l, i) => l.forEach((p, j) => idx.set(keyOf(p), P0.leakP[i][j]))); A.pressP.forEach((l, i) => l.forEach((p, j) => idx.set(keyOf(p), P0.pressP[i][j])));
  const map = a3 => map0(idx.get(keyOf(a3)));
  cutawayLayer(g, t, map, st, lay);
  g.globalAlpha = ga;
}

// ================================================================ shots
const drawItem = (f, t0 = 0) => ({ k: 'draw', t0, fi: .01, draw: f });
const ss01 = (t, a, b) => sine(ramp(t, a, b));
const angleOf = sc => { const r = bladeAt(sc - X.L / 2).p, f = bladeAt(sc + X.L / 2).p; return Math.atan2(f.y - r.y, -(f.z - r.z)) * 180 / Math.PI; };
const camLerp = (a, b, k) => ({ p: a.p.clone().lerp(b.p, k), q: a.q.clone().lerp(b.q, k), f: lerp(a.f, b.f, k) });
const fade = (g, k, f) => { if (k <= 0) return; const ga = g.globalAlpha; g.globalAlpha = ga * k; f(); g.globalAlpha = ga; };
const NOTES = {
  board: 'Work package 6 asks whether the platform can hold on to a real blade. It runs from October to May, alongside the other five packages.',
  gap: 'B1, the platform on the table, scans flat panels. A blade is curved, and on the way round it turns vertical. To scan it, the platform has to hold on at every angle up to ninety degrees.',
  force: 'At ninety degrees only friction holds the platform up. With our illustrative assumptions, a 7 kilogram platform, a safety factor of 2 and a friction coefficient of 0.5, the required suction force is 274.68 newtons.',
  why: 'Magnets won\'t work, because GFRP isn\'t magnetic. Adhesives leave residue and fail on wet or dusty blades. Vacuum holds on smooth GFRP with no contact damage.',
  min: 'Two shields share 274.68 newtons, so each holds 137. Force is pressure drop times area, so a bigger shield needs less pressure drop. The WS7040 blower is rated to 6.5 kilopascals, so the smallest shield that works is 211 square centimetres.',
  half: 'Air leaks in under the skirt, so we size for half the rated pressure. At 3.25 kilopascals each shield needs 423 square centimetres. That is the size we chose.',
  lid: 'That area becomes the shield. A lid and walls, a blower on top, and a brush-strip skirt seal round the edge.',
  air: 'The blower pulls air out, and some leaks back in under the skirt. The pressure inside drops, and the air outside pushes the shield onto the blade. Holding force is that pressure drop times the shield area.',
  build: 'The shields are WP6\'s part of R11. R11 takes what B1 proved on the flat, the chassis, tracks, gantry and probe, and adds two active-airflow vacuum pads.',
  climb: 'With the pads, R11 can follow the blade round the curve and hold on at ninety degrees.',
  final: 'Next we prove it. A bench pull test on 12 February needs at least 137 newtons per shield. On 5 March we run the fans on and off, and S11 and stand-off must not change. At M4 on 19 March we decide go or no-go, and if it falls short we cut mass or angle. From March to May the incline tests report the maximum angle and power. After R11, the next step is deployment on real turbines.',
  back: 'So the shields are sized, and the bench pull test on 12 February comes next.',
};
const HEAD = { gap: 'Holding on a vertical curved blade', force: 'Friction holds it up at 90°', why: 'Why vacuum (6.1)', shield: 'Sizing the vacuum shields', build: 'R11 builds on B1', climb: 'R11 on a curved blade', final: 'Proving it, then the next step' };
const REF = {
  ws: 'WS7040 6.5 kPa is the manufacturer\'s rating, not yet verified on our bench',
  load: 'Load case uses illustrative assumptions, not measured values',
  gp: 'Test plan, dates and risk T7 from the project Grant Pack',
};
function refs(g, list, k = 1) { fade(g, k, () => { T(g, 'Ref.', 48, 1056, { size: 24, w: 700, c: C.mute, role: 'ref' }); T(g, list.join('  ·  '), 104, 1056, { size: 24, c: C.mute, role: 'ref' }); }); }

// -- B1 on the flat, the blade rising behind it
const sB1 = 230;
const camB1 = () => frameAt(bladeAt(sB1 + 260).p.clone().add(V(0, 90, 0)), 2300, 58, 12, 30, .5, .58);
const camWall = () => { const b = bladeAt(BL.flat + BL.arc + 330); return frameAt(b.p.clone().add(V(0, 0, 60)), 2600, 64, 6, 30, .5, .5); };
// -- exhibit pad: top view → three-quarter view (orbit parameters interpolated, so the move is a clean swing)
const EXC = () => EXL(0, 40, 0);
const exCam = k => { const c = EXL(lerp(0, 10, k), lerp(40, 70, k), 0); return frameAt(c, lerp(1120, 1020, k), lerp(0, 38, k), lerp(88, 30, k), 30, lerp(.5, .40, k), lerp(.5, .60, k)); };
// -- R11 assembling on the flat, then climbing
const camBuild = () => frameAt(X.rFlat.clone().add(V(0, 120, 0)), 2050, 40, 22, 30, .5, .55);
const camClimbAt = sc => { const p = bladeAt(sc).p; return frameAt(V(0, p.y + 60, p.z + 160), 2500, 60, 10, 30, .5, .52); };
const camEnd = () => { const b = bladeAt(S_TOP()); return frameAt(b.p.clone().addScaledVector(b.n, 160).add(V(0, -40, 0)), 1800, 66, 6, 30, .30, .55); };

// R11 bricks: what B1 already proved, then the WP6 pads
const BRICKS = [
  ['chassis', o => !/Track|Bogie|Roller|Tread|Idler|Belt|Pulley_HTD5M_20T|Drive_Axle|Gantry|Rail|Carriage|Extrusion|Scan_|Nut_T8|NEMA14|Bearing_608_Xend|Probe|Float|Foot|OpticalFlow|VAC_/.test(o.name)],
  ['tracks', o => /Track|Bogie|Roller|Tread|Idler|Belt|Pulley_HTD5M_20T|Drive_Axle/.test(o.name) && !/VAC_/.test(o.name)],
  ['gantry', o => /Gantry|Rail|Carriage|Extrusion|Scan_|Nut_T8|NEMA14|Bearing_608_Xend/.test(o.name) && !/Probe|VAC_/.test(o.name)],
  ['probe', o => /Probe|Float|Foot|OpticalFlow/.test(o.name) && !/VAC_/.test(o.name)],
  ['pads', o => /VAC_R_/.test(o.name)],
];
const BT0 = 1.0, BDT = .75, BDUR = .8, DROP = 520;
function buildPose(t) {   // t: shot time; everything in place when t is large
  const frontPadOn = t >= BT0 + BRICKS.length * BDT + BDUR;
  BRICKS.forEach(([, f], i) => { const k = ramp(t, BT0 + i * BDT, BT0 + i * BDT + BDUR); X.parts.forEach(o => { if (!f(o)) return; o.visible = k > 0; o.position.copy(o.userData.home); o.position.y += (1 - out(k)) * DROP; }); });
  X.padF.forEach(o => { o.position.copy(o.userData.home); o.visible = frontPadOn; });
  X.ex.visible = !frontPadOn;
}
function partsHome() { X.parts.forEach(o => { o.position.copy(o.userData.home); o.visible = true; }); }

// 2D free-body diagram: a platform on a vertical wall
function fbd(g, t, k) {
  const x = 48, y = 236, w = 1100, h = 760; card(g, x, y, w, h);
  const wx = 470, top = y + 70, bot = y + h - 60;
  g.fillStyle = '#e4e8ec'; g.fillRect(wx - 70, top, 70, bot - top); g.strokeStyle = '#9aa3ad'; g.lineWidth = 3; g.beginPath(); g.moveTo(wx, top); g.lineTo(wx, bot); g.stroke();
  g.save(); g.beginPath(); g.rect(wx - 70, top, 70, bot - top); g.clip(); g.strokeStyle = '#c3cad2'; g.lineWidth = 2; for (let yy = top - 70; yy < bot; yy += 26) { g.beginPath(); g.moveTo(wx - 70, yy + 70); g.lineTo(wx, yy); g.stroke(); } g.restore();
  T(g, 'Blade surface at 90°', wx - 84, top + 30, { size: 28, w: 500, c: C.mute, align: 'right', role: 'label' });
  const bx = wx + 8, by = y + 300, bw = 210, bh = 170, cx = bx + bw / 2, cy = by + bh / 2;
  g.fillStyle = '#3a3f45'; rr(g, bx, by, bw, bh, 14); g.fill(); g.fillStyle = C.wp6; g.fillRect(bx, by + 20, 10, bh - 40);
  T(g, 'Platform', cx + 4, cy - 6, { size: 28, w: 700, c: '#fff', align: 'center', role: 'label' }); T(g, '7 kg', cx + 4, cy + 30, { size: 28, w: 500, c: '#e6e9ec', align: 'center', role: 'label' });
  const s = 1.25, wN = lerp(68.67, 137.34, out(clamp(k.w2)));
  if (k.w1 > 0) { arrow(g, cx, by + bh - 10, cx, by + bh - 10 + wN * s, out(clamp(k.w1)), C.force, 9, 28);
    fade(g, out(ramp(k.w1, .5, 1)), () => T(g, k.w2 > 0 ? 'Weight × 2 = 137.34 N' : 'Weight 68.67 N', cx + 26, by + bh + 64, { size: 30, w: 700, c: '#b75f08', role: 'label' })); }
  if (k.fr > 0) { arrow(g, wx - 30, by + bh + 20, wx - 30, by + bh + 20 - 137.34 * s, out(clamp(k.fr)), C.force, 9, 28);
    fade(g, out(ramp(k.fr, .5, 1)), () => T(g, 'Friction 137.34 N', wx - 84, by + 180, { size: 30, w: 700, c: '#b75f08', align: 'right', role: 'label' })); }
  if (k.su > 0) { const L = 274.68 * s * .55; arrow(g, bx + bw + 40 + L, cy, bx + bw + 40, cy, out(clamp(k.su)), C.force, 9, 28);
    fade(g, out(ramp(k.su, .5, 1)), () => { T(g, 'Suction 274.68 N', bx + bw + 40, cy - 34, { size: 30, w: 700, c: '#b75f08', role: 'label' }); T(g, 'both shields together', bx + bw + 40, cy + 54, { size: 28, w: 500, c: C.mute, role: 'label' }); }); }
}
function sumPanel(g, t, x, y, w) {
  card(g, x, y, w, 760);
  const row = (t0, lab, val, yy) => fade(g, out(ramp(t, t0, t0 + .5)), () => { T(g, lab, x + 32, yy, { size: 28, w: 500, c: C.mute, role: 'panel' }); T(g, val, x + 32, yy + 50, { size: 38, w: 700, c: C.ink, role: 'panel' }); });
  row(.3, 'Platform', '7 kg × 9.81 = 68.67 N', y + 70);
  row(1.7, 'Safety factor', '× 2 = 137.34 N', y + 196);
  row(3.0, 'Friction coefficient', '÷ μ 0.5 = 274.68 N', y + 322);
  fade(g, out(ramp(t, 4.0, 4.6)), () => {
    g.strokeStyle = C.line; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 32, y + 440); g.lineTo(x + w - 32, y + 440); g.stroke();
    T(g, 'Required suction force at 90°', x + 32, y + 500, { size: 30, w: 700, c: '#2b323b', role: 'panel' });
    T(g, '274.68 N', x + 32, y + 600, { size: 84, w: 700, c: C.ink, role: 'panel' });
    g.fillStyle = C.force; g.fillRect(x + 34, y + 626, tw(g, '274.68 N', 84, 700), 6); });
}
const RP = { x: 1196, y: 236, w: 676, h: 760 };
function whyPanel(g, tt, k0 = 1) {
  const x = RP.x, w = RP.w; card(g, x, RP.y, w, 170);
  T(g, 'Required suction force at 90°', x + 32, RP.y + 56, { size: 28, w: 700, c: '#2b323b', role: 'panel' }); T(g, '274.68 N', x + 32, RP.y + 128, { size: 52, w: 700, role: 'panel' });
  WHY.forEach(([a, b, ok], i) => { const k = out(ramp(tt, .5 + i * 1.1, 1.1 + i * 1.1)) * k0; if (k <= 0) return; const y = RP.y + 196 + i * 190;
    fade(g, k, () => {
      card(g, x + (1 - k) * 30, y, w, 170, { stroke: ok ? 'rgba(35,147,94,.5)' : 'rgba(224,161,0,.45)' });
      g.fillStyle = ok ? C.green : C.amber; g.beginPath(); g.arc(x + 52, y + 54, 20, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath();
      if (ok) { g.moveTo(x + 42, y + 54); g.lineTo(x + 50, y + 62); g.lineTo(x + 63, y + 45); } else { g.moveTo(x + 44, y + 46); g.lineTo(x + 60, y + 62); g.moveTo(x + 60, y + 46); g.lineTo(x + 44, y + 62); } g.stroke();
      T(g, a, x + 88, y + 66, { size: 34, w: 700, role: 'panel' });
      const words = b.split(' '); let l1 = '', l2 = ''; for (const wd of words) { if (!l2 && tw(g, l1 + ' ' + wd, 28) < w - 120) l1 = (l1 ? l1 + ' ' : '') + wd; else l2 = (l2 ? l2 + ' ' : '') + wd; }
      T(g, l1, x + 88, y + 108, { size: 28, c: '#3d4651', role: 'panel' }); if (l2) T(g, l2, x + 88, y + 144, { size: 28, c: '#3d4651', role: 'panel' }); }); });
}

// graph card: grows out of the right-hand panel, then the footprint leaves it to become the shield
const GX = 48, GY = 140, GW = 1824, GH = 864;
const plot = { x: GX + 40, y: GY + 150, w: 1090, h: 690 };
const RX = GX + 1200, fpC = { x: GX + 1500, y: GY + 395 }, PXCM = 17;
function graphCard(g, tt, st, A, ghost, lines, o = {}) {
  card(g, GX, GY, GW, GH);
  T(g, 'Pressure drop each shield must hold', GX + 40, GY + 62, { size: 36, w: 700, c: '#2b323b', role: 'panel' });
  T(g, 'two shields share 274.68 N, so 137 N each', GX + 40, GY + 104, { size: 28, c: C.mute, role: 'panel' });
  graph(g, tt, plot.x, plot.y, plot.w, plot.h, st, true);
  g.strokeStyle = C.line; g.lineWidth = 1.5; g.beginPath(); g.moveTo(RX - 36, GY + 40); g.lineTo(RX - 36, GY + GH - 40); g.stroke();
  T(g, 'One shield, to scale', RX, GY + 62, { size: 30, w: 700, c: '#2b323b', role: 'panel' });
  T(g, 'same 137 N on every size', RX, GY + 104, { size: 26, c: C.mute, role: 'panel' });
  if (A && !o.noFoot) { footprint(g, fpC.x, fpC.y, A, 1, ghost, PXCM);
    T(g, `A = ${Math.round(A)} cm²`, fpC.x, fpC.y - 4, { size: 34, w: 700, c: C.airD, align: 'center', halo: 8, role: 'panel' });
    T(g, `ΔP = ${need(A).toFixed(2)} kPa`, fpC.x, fpC.y + 36, { size: 28, w: 500, c: C.airD, align: 'center', halo: 8, role: 'panel' }); }
  if (A) { const sb = GY + 652; g.fillStyle = C.ink; g.fillRect(RX, sb, 10 * PXCM, 5); g.fillRect(RX, sb - 8, 3, 21); g.fillRect(RX + 10 * PXCM - 3, sb - 8, 3, 21); T(g, '10 cm', RX + 10 * PXCM + 16, sb + 10, { size: 24, c: C.mute, role: 'tick' }); }
  lines.forEach(([s1, s2, k, col], i) => fade(g, out(k), () => { const y = GY + 728 + i * 82; T(g, s1, RX, y, { size: 34, w: 700, c: col || C.ink, role: 'panel' }); T(g, s2, RX, y + 34, { size: 24, c: C.mute, role: 'panel' }); }));
}
const ST_HALF = { axes: 1, curve: 1, dot: 0, lim: 1, warn: 1, lock1: 1, half: 1, lock2: 1, shade: 1 };
const LINES2 = k => [['137.34 N ÷ 6.5 kPa = 211 cm²', 'smallest shield the blower can hold', 1, C.airD], ['137.34 N ÷ 3.25 kPa = 423 cm²', 'chosen size, still holds at half pressure', k, C.green]];
// the 423 cm² footprint: square → shield-shaped rectangle → the shield's outline seen from above
function skirtQuad() { const hx = X.skirtHalf.x, hz = X.skirtHalf.z, y = X.skirtTop; return [[-hx, y, -hz], [hx, y, -hz], [hx, y, hz], [-hx, y, hz]].map(a => project(EXL(...a))); }
function morphOutline(g, k1, k2) {   // k1: square→rectangle in the card, k2: card→3D outline
  const A = A_HALF, sq = Math.sqrt(A) * PXCM, ar = X.skirtHalf.x / X.skirtHalf.z, rw = Math.sqrt(A * ar) * PXCM, rh = Math.sqrt(A / ar) * PXCM;
  const w = lerp(sq, rw, k1), h = lerp(sq, rh, k1), c = fpC;
  const r = [{ x: c.x - w / 2, y: c.y - h / 2 }, { x: c.x + w / 2, y: c.y - h / 2 }, { x: c.x + w / 2, y: c.y + h / 2 }, { x: c.x - w / 2, y: c.y + h / 2 }];
  const q = skirtQuad(); const pts = r.map((p, i) => q[i] ? { x: lerp(p.x, q[i].x, k2), y: lerp(p.y, q[i].y, k2) } : p);
  g.fillStyle = `rgba(42,125,225,${.30 * (1 - k2) + .10})`; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.closePath(); g.fill();
  g.strokeStyle = C.airD; g.lineWidth = 4; g.stroke();
  const m = pts.reduce((a, p) => ({ x: a.x + p.x / 4, y: a.y + p.y / 4 }), { x: 0, y: 0 });
  return m;
}
// thumbnails of B1 and R11 for the evolution strip, rendered once from the live models
const THUMB = {};
function thumb(key, setup, cam) {
  if (THUMB[key]) return; setup(); E.cam.position.copy(cam.p); E.target.copy(cam.q); E.cam.fov = cam.f; renderFrame();
  const s = E.cv.width / 1920, cv = document.createElement('canvas'); cv.width = 640 * s; cv.height = 480 * s;
  cv.getContext('2d').drawImage(E.cv, 640 * s, 300 * s, 640 * s, 480 * s, 0, 0, cv.width, cv.height); THUMB[key] = cv;
}
function drone(g, x, y, s) {   // simple quadcopter, top view
  g.strokeStyle = '#4a525c'; g.lineWidth = 6 * s; g.beginPath(); g.moveTo(x - 60 * s, y - 60 * s); g.lineTo(x + 60 * s, y + 60 * s); g.moveTo(x + 60 * s, y - 60 * s); g.lineTo(x - 60 * s, y + 60 * s); g.stroke();
  for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.lineWidth = 3 * s; g.beginPath(); g.arc(x + dx * 60 * s, y + dy * 60 * s, 34 * s, 0, 7); g.stroke(); }
  g.fillStyle = '#4a525c'; rr(g, x - 26 * s, y - 20 * s, 52 * s, 40 * s, 8 * s); g.fill();
}
function evolution(g, tt, k) {
  const x = 1220, w = 652, rows = [
    ['b1', 'B1 · now', 'scans flat panels', 1],
    ['r11', 'R11 · Feb–Mar', 'adds two vacuum pads to hold on curved blades', 1],
    ['drone', 'Turbine deployment', 'future work, after the project', .55],
  ];
  rows.forEach(([key, h1, sub, al], i) => {
    const kk = out(ramp(k, i * .22, i * .22 + .45)); if (kk <= 0) return; const y = 150 + i * 226;
    fade(g, kk * al, () => {
      card(g, x, y, w, 196, { stroke: key === 'r11' ? 'rgba(217,72,43,.55)' : undefined });
      if (THUMB[key]) { g.save(); rr(g, x + 14, y + 14, 224, 168, 12); g.clip(); g.drawImage(THUMB[key], x + 14, y + 14, 224, 168); g.restore(); }
      else if (key === 'drone') { g.fillStyle = '#eef1f4'; rr(g, x + 14, y + 14, 224, 168, 12); g.fill(); drone(g, x + 126, y + 98, .8); }
      T(g, h1, x + 262, y + 70, { size: 32, w: 700, c: key === 'r11' ? C.wp6 : C.ink, role: 'card' });
      const words = sub.split(' '); let l1 = '', l2 = ''; for (const wd of words) { if (!l2 && tw(g, l1 + ' ' + wd, 26) < w - 300) l1 = (l1 ? l1 + ' ' : '') + wd; else l2 = (l2 ? l2 + ' ' : '') + wd; }
      T(g, l1, x + 262, y + 112, { size: 26, c: '#3d4651', role: 'card' }); if (l2) T(g, l2, x + 262, y + 146, { size: 26, c: '#3d4651', role: 'card' });
    });
    if (i < 2 && kk > .5) { g.fillStyle = '#8a949e'; const ax = x + 126, ay = y + 200; g.fillRect(ax - 2, ay, 4, 14); arrowHead(g, ax, ay + 24, Math.PI / 2, 12); }
  });
}

function shots() {
  const S = [];
  const blade = () => { world({ b1: 1 }); lightBlade(); padGlow(0); partsHome(); X.dpMat.opacity = 0; };
  // 1 · board
  S.push({ id: 'wp6-board', dur: 2.4, hold: true, notes: NOTES.board, enter: blade, cam: () => camB1(),
    text: t => [drawItem((g, tt) => { boardZoom(g, tt, 0, { pulse: true, fill: 0 }); fade(g, out(ramp(tt, .2, 1)), () => titleBar(g)); })] });
  // 2 · into the bubble: B1 on the flat, the camera cranes up the curve to the vertical face
  S.push({ id: 'wp6-gap', dur: 6.0, hold: true, notes: NOTES.gap, enter: blade,
    cam: t => camLerp(camB1(), camWall(), ss01(t, 2.6, 5.8)),
    text: t => [drawItem((g, tt) => {
      titleBar(g, HEAD.gap, out(ramp(tt, 1.2, 1.8)));
      if (X.b1Box) { const c = X.b1Box.getCenter(V()); const q = project(V(c.x, X.b1Box.max.y, c.z)); const k = ramp(tt, 1.5, 2.2) * (1 - ramp(tt, 2.6, 3.2)); if (k > 0) label(g, q, 'B1 · scans flat panels', 1180, 560, { k }); }
      const kw = ramp(tt, 5.0, 5.8); if (kw > 0) { const q = project(bladeAt(BL.flat + BL.arc + 380).p.clone().add(V(-260, 0, 0))); label(g, q, 'Surface turns vertical', 1180, 420, { k: kw }); }
      fade(g, out(ramp(tt, 1.6, 2.2)), () => pill(g, 'Curved GFRP blade section, R 1.5 m · illustrative', 48, 990));
      boardZoom(g, tt, ramp(tt, 0, 1.5), { pulse: false, fill: 0 });
    })] });
  // 3 · forces at 90°, drawn as a free-body diagram over the wall
  S.push({ id: 'wp6-force', dur: 5.0, hold: true, notes: NOTES.force, enter: blade, cam: () => camWall(),
    text: t => [drawItem((g, tt) => {
      titleBar(g, HEAD.force, 1);
      fade(g, out(ramp(tt, 0, .5)), () => { fbd(g, tt, { w1: ramp(tt, .4, 1.0), w2: ramp(tt, 1.8, 2.4), fr: ramp(tt, 2.6, 3.2), su: ramp(tt, 3.1, 3.7) }); sumPanel(g, tt, RP.x, RP.y, RP.w); });
      refs(g, [REF.load]);
    })] });
  // 4 · why vacuum
  S.push({ id: 'wp6-why', dur: 4.4, hold: true, notes: NOTES.why, enter: blade, cam: () => camWall(),
    text: t => [drawItem((g, tt) => {
      titleBar(g, HEAD.why, 1); fbd(g, 9, { w1: 1, w2: 1, fr: 1, su: 1 }); whyPanel(g, tt); refs(g, [REF.load]);
    })] });
  // 5 · the graph grows out of the right-hand panel; minimum area at the blower's rating
  S.push({ id: 'wp6-min', dur: 7.0, hold: true, notes: NOTES.min, enter: blade, cam: () => camWall(),
    text: t => [drawItem((g, tt) => {
      titleBar(g, null);
      const kc = io(ramp(tt, 0, .8));
      if (kc < 1) { fade(g, 1 - kc, () => { fbd(g, 9, { w1: 1, w2: 1, fr: 1, su: 1 }); whyPanel(g, 9); });
        card(g, lerp(RP.x, GX, kc), lerp(RP.y, GY, kc), lerp(RP.w, GW, kc), lerp(RP.h, GH, kc)); return; }
      const t2 = tt - .6, sweep = ramp(t2, .8, 2.8), back = ramp(t2, 3.7, 5.0);
      const A = back > 0 ? lerp(700, A_MIN, sine(back)) : lerp(137.4, 700, sine(sweep));
      const st = { axes: ramp(t2, 0, .6), curve: sine(sweep), dotA: A, dot: ramp(t2, .8, 1.0), lim: ramp(t2, 2.9, 3.6), warn: ramp(t2, 4.4, 5.0), lock1: ramp(t2, 5.0, 5.5) };
      graphCard(g, t2, st, t2 > .8 ? A : null, null, [['137.34 N ÷ 6.5 kPa = 211 cm²', 'smallest shield the blower can hold', ramp(t2, 5.2, 5.8), C.airD]]);
      refs(g, [REF.ws], ramp(t2, 2.9, 3.6));
    })] });
  // 6 · half pressure → 423 cm²
  S.push({ id: 'wp6-half', dur: 5.4, hold: true, notes: NOTES.half, enter: blade, cam: () => camWall(),
    text: t => [drawItem((g, tt) => {
      titleBar(g, null);
      const mv = ramp(tt, 1.6, 3.6), A = lerp(A_MIN, A_HALF, sine(mv));
      const st = { axes: 1, curve: 1, dotA: A, dot: 1 - ramp(tt, 3.6, 3.9), lim: 1, warn: 1, lock1: 1, half: ramp(tt, .3, 1.5), lock2: ramp(tt, 3.6, 4.1), shade: ramp(tt, 4.3, 5.2) };
      graphCard(g, tt, st, A, A_MIN, LINES2(ramp(tt, 3.7, 4.3))); refs(g, [REF.ws]);
    })] });
  // 7 · the 423 cm² footprint becomes the shield: square → rectangle → the shield outline from above → three-quarter cut-away
  S.push({ id: 'wp6-lid', dur: 7.0, hold: true, notes: NOTES.lid,
    enter() { world({ ex: 1 }); lightEx(); padGlow(0); setChunk(0); X.dpMat.opacity = 0; },
    at(t) { setChunk(ramp(t, 4.6, 5.8)); },
    cam: t => exCam(ss01(t, 3.0, 5.4)),
    text: t => [drawItem((g, tt) => {
      const k1 = io(ramp(tt, .2, 1.2)), k2 = io(ramp(tt, 1.2, 2.4)), kc = 1 - ramp(tt, 2.0, 2.6);
      if (kc > 0) fade(g, kc, () => graphCard(g, 9, ST_HALF, A_HALF, null, LINES2(1), { noFoot: true }));
      const ko = 1 - ramp(tt, 3.0, 3.8);
      if (ko > 0) fade(g, ko, () => { const m = morphOutline(g, k1, k2); T(g, '423 cm²', m.x, m.y + 12, { size: 36, w: 700, c: C.airD, align: 'center', halo: 9, role: 'label' }); });
      titleBar(g, HEAD.shield, ramp(tt, 2.2, 2.8));
      if (tt > 5.0) cutawayLayer(g, tt, Pex, { parts: ramp(tt, 5.0, 6.6) }, LAY_LIVE);
      fade(g, ramp(tt, 5.0, 5.6), () => pill(g, 'One shield shown alone, cut away', 48, 990));
    })] });
  // 8 · air and pressure
  S.push({ id: 'wp6-air', dur: 5.6, hold: true, notes: NOTES.air,
    enter() { world({ ex: 1 }); lightEx(); setChunk(1); padGlow(0); },
    at(t) { X.dpMat.opacity = .42 * out(ramp(t, 2.2, 3.2)); X.dpMat.emissiveIntensity = 1.1 + .25 * Math.sin(t * 3); },
    cam: () => exCam(1),
    text: t => [drawItem((g, tt) => {
      titleBar(g, HEAD.shield, 1);
      cutawayLayer(g, tt, Pex, { parts: 1, air: ramp(tt, .3, 1.8), leak: ramp(tt, 1.3, 2.8), dp: ramp(tt, 2.4, 3.2), press: ramp(tt, 3.2, 4.4) }, LAY_LIVE);
      fade(g, out(ramp(tt, 4.4, 5.1)), () => { card(g, 1296, 640, 576, 216); T(g, 'F = ΔP × A', 1328, 730, { size: 64, w: 700, role: 'panel' }); T(g, 'holding force = pressure drop', 1328, 784, { size: 28, c: '#3d4651', role: 'panel' }); T(g, '× shield area', 1328, 822, { size: 28, c: '#3d4651', role: 'panel' }); });
      pill(g, 'One shield shown alone, cut away', 48, 990);
    })] });
  // 9 · the shield closes up and R11 builds round it, brick by brick
  S.push({ id: 'wp6-build', dur: 6.4, hold: true, notes: NOTES.build,
    enter() { world({ ex: 1, r11: 1 }); lightBlade(); padGlow(0); placeR11(S_FLAT()); },
    at(t) { setChunk(1 - ramp(t, 0, .8)); X.dpMat.opacity = .42 * (1 - ramp(t, 0, .5)); buildPose(t); },
    leave() { partsHome(); },
    cam: t => camLerp(exCam(1), camBuild(), ss01(t, .2, 2.0)),
    text: t => [drawItem((g, tt) => {
      titleBar(g, HEAD.build, 1, 'B1 proved the chassis, tracks, gantry and probe on the flat');
      const kp = ramp(tt, BT0 + 4 * BDT + BDUR * .6, BT0 + 4 * BDT + BDUR + .6);
      if (kp > 0) { const a = project(R(0, 128, X.blowerTop.z)), b = project(R(0, 128, -X.blowerTop.z));
        const lb = label(g, a, 'Active-airflow vacuum pads ×2', 1180, 760, { k: kp, bar: C.wp6 });
        if (lb && b && kp > .4) { g.strokeStyle = 'rgba(18,24,32,.78)'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(lb.x, lb.y + lb.h / 2); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(b.x, b.y, 8, 0, 7); g.fill(); g.fillStyle = C.ink; g.beginPath(); g.arc(b.x, b.y, 4.5, 0, 7); g.fill(); }
        fade(g, ramp(kp, .5, 1), () => pill(g, 'WP6 brick', 1180, 860, { fill: C.wp6 })); }
    })] });
  // 10 · R11 follows the curve up to vertical
  S.push({ id: 'wp6-climb', dur: 5.4, hold: true, notes: NOTES.climb,
    enter() { world({ r11: 1 }); lightBlade(); partsHome(); padGlow(0); },
    at(t) { placeR11(lerp(S_FLAT(), S_TOP(), sine(ramp(t, .4, 4.6)))); padGlow(.7 * out(ramp(t, 4.4, 5.0)), C.wp6); },
    cam: t => { const k = ss01(t, .2, 5.0); return k < .5 ? camLerp(camBuild(), camClimbAt(lerp(S_FLAT(), S_TOP(), .5)), k * 2) : camLerp(camClimbAt(lerp(S_FLAT(), S_TOP(), .5)), camEnd(), k * 2 - 1); },
    text: t => [drawItem((g, tt) => {
      titleBar(g, HEAD.climb, 1);
      const ang = clamp(angleOf(lerp(S_FLAT(), S_TOP(), sine(ramp(tt, .4, 4.6)))), 0, 90);
      card(g, 1530, 150, 330, 112);
      T(g, 'Surface angle', 1556, 196, { size: 26, c: C.mute, role: 'panel' }); T(g, `${Math.round(ang)}°`, 1556, 246, { size: 44, w: 700, role: 'panel' });
      const a0 = 1760, ay = 222; g.strokeStyle = C.line; g.lineWidth = 3; g.beginPath(); g.moveTo(a0, ay); g.lineTo(a0 + 70, ay); g.stroke(); g.strokeStyle = C.ink; g.beginPath(); g.moveTo(a0, ay); g.lineTo(a0 + 70 * Math.cos(ang * Math.PI / 180), ay - 70 * Math.sin(ang * Math.PI / 180)); g.stroke();
      pill(g, 'Curved GFRP blade section, R 1.5 m · illustrative', 48, 990);
    })] });
  // 11 · the tests, and where R11 sits in the evolution
  S.push({ id: 'wp6-final', dur: 4.6, hold: true, notes: NOTES.final,
    enter() {
      thumb('b1', () => { world({ b1: 1 }); lightBlade(); }, frameAt(X.b1Box.getCenter(V()).add(V(0, 40, 0)), 1500, 40, 24, 30, .5, .5));
      thumb('r11', () => { world({ r11: 1 }); lightBlade(); partsHome(); placeR11(S_FLAT()); }, frameAt(X.rFlat.clone().add(V(0, 120, 0)), 1550, 40, 24, 30, .5, .5));
      world({ r11: 1 }); lightBlade(); partsHome(); placeR11(S_TOP()); padGlow(.7, C.wp6);
    },
    cam: () => camEnd(),
    text: t => [drawItem((g, tt) => {
      titleBar(g, HEAD.final, 1);
      evolution(g, tt, ramp(tt, .2, 1.8));
      testCards(g, tt, ramp(tt, 1.6, 3.4));
      refs(g, [REF.ws, REF.gp], ramp(tt, 3.2, 3.8));
    })] });
  // 12 · back to the board
  S.push({ id: 'wp6-back', dur: 3.2, hold: true, notes: NOTES.back,
    enter() { world({ r11: 1 }); lightBlade(); partsHome(); placeR11(S_TOP()); padGlow(0); },
    cam: () => camEnd(),
    text: t => [drawItem((g, tt) => { boardZoom(g, tt, 1 - ramp(tt, 0, 1.3), { fill: ramp(tt, 1.3, 2.1), tasks: ramp(tt, 1.6, 2.8), status: ramp(tt, 2.6, 3.1), pulse: false }); titleBar(g); })] });
  return S;
}
export const DBG = { X, AN: () => AN(), Pex: a => Pex(a), SNAP, EXL: (...a) => EXL(...a), insetMap: k => insetMap(k) };
export function wp6Chapter() {
  window.__wp6 = DBG;
  return { family: FAM, accent: C.wp6, enter: chEnter, chip: { n: 'WP6' }, shots: shots() };
}
