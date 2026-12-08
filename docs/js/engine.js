// Film engine: 16:9 letterboxed renderer with a post stack (GTAO, edge lines, selective bloom, AgX, SMAA),
// a deterministic shot player (every shot is a function of its own time), holds, and a 2D typography overlay
// drawn each frame from projected 3D anchors.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const E = { W: 1920, H: 1080 };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ramp = (t, a, b) => clamp((t - a) / (b - a));                 // 0..1 between a and b
export const io = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;  // camera ease
export const out = k => 1 - Math.pow(1 - k, 4);                             // type ease
export const sine = k => -(Math.cos(Math.PI * k) - 1) / 2;
export const ss = (t, a, b) => io(ramp(t, a, b));
export const WPC = [null, '#0a7fbf', '#d27612', '#6650c8', '#138a5c', '#c8336f', '#d9482b'];
export const INK = '#121820', MUTE = '#5d6875';
export const LAYER_NOEDGE = 1;

// ---------------------------------------------------------------- renderer + post
export function initEngine() {
  const cv = document.getElementById('gl'), ov = document.getElementById('ov');
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.__capture });
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.05; r.outputColorSpace = THREE.SRGBColorSpace;
  E.r = r; E.cv = cv; E.ov = ov; E.ctx = ov.getContext('2d');
  E.scene = new THREE.Scene();
  E.cam = new THREE.PerspectiveCamera(30, 16 / 9, 5, 60000); E.cam.layers.enable(LAYER_NOEDGE);
  E.target = V();
  const pm = new THREE.PMREMGenerator(r); E.scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; E.scene.environmentIntensity = .55;
  // normal + depth prepass for edge lines
  E.nrm = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  E.nrm.depthTexture = new THREE.DepthTexture(4, 4); E.nrm.depthTexture.type = THREE.UnsignedIntType;
  E.nrmMat = new THREE.MeshNormalMaterial();
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const c = new EffectComposer(r, rt); E.comp = c;
  c.addPass(new RenderPass(E.scene, E.cam));
  E.gtao = new GTAOPass(E.scene, E.cam, 4, 4); E.gtao.blendIntensity = .85;
  E.gtao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.4, thickness: 1, scale: 1, samples: 16 });
  E.gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
  E.gtao.overrideVisibility = function () {
    const sc = this.scene, cache = this._visibilityCache;
    sc.traverse(o => { cache.set(o, o.visible); if (o.isPoints || o.isLine || (o.isMesh && (o.material.transparent || !o.layers.isEnabled(0)))) o.visible = false; });
  };
  c.addPass(E.gtao);
  E.edge = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, tNormal: { value: E.nrm.texture }, tDepth: { value: E.nrm.depthTexture }, res: { value: new THREE.Vector2(4, 4) }, near: { value: 5 }, far: { value: 60000 }, strength: { value: .75 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D tDiffuse, tNormal, tDepth; uniform vec2 res; uniform float near, far, strength; varying vec2 vUv;
      float lin(float d){ float z = d*2.-1.; return (2.*near*far)/(far+near-z*(far-near)); }
      void main(){
        vec4 c = texture2D(tDiffuse, vUv); float d0 = texture2D(tDepth, vUv).x;
        vec3 n0 = texture2D(tNormal, vUv).xyz*2.-1.; float z0 = lin(d0); vec2 px = 1./res; float en = 0., ed = 0.;
        for (int i = 0; i < 4; i++) {
          vec2 o = i==0 ? vec2(px.x,0.) : i==1 ? vec2(-px.x,0.) : i==2 ? vec2(0.,px.y) : vec2(0.,-px.y);
          vec3 n = texture2D(tNormal, vUv+o).xyz*2.-1.; float z = lin(texture2D(tDepth, vUv+o).x);
          en += 1. - clamp(dot(n0, n), 0., 1.); ed += abs(z - z0) / max(z0, 1e-3);
        }
        float e = clamp(smoothstep(.25, .9, en) + smoothstep(.012, .05, ed), 0., 1.);
        if (d0 >= .99999) e = 0.;
        gl_FragColor = vec4(mix(c.rgb, c.rgb*.28, e*strength), c.a);
      }`
  });
  c.addPass(E.edge);
  // edges read the GTAO pass's own normal/depth buffer (same frame, same visibility rules), so no separate prepass can go stale
  E.edge.uniforms.tNormal.value = E.gtao.normalRenderTarget.texture; E.edge.uniforms.tDepth.value = E.gtao.normalRenderTarget.depthTexture;
  E.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .5, .45, 2.4); c.addPass(E.bloom);
  c.addPass(new OutputPass());
  E.smaa = new SMAAPass(4, 4); c.addPass(E.smaa);
  addEventListener('resize', resize); resize();
}
export function resize() {
  const w = innerWidth, h = innerHeight, s = Math.min(w / E.W, h / E.H);
  const bw = Math.round(E.W * s), bh = Math.round(E.H * s), x = (w - bw) / 2, y = (h - bh) / 2;
  const dpr = Math.min(devicePixelRatio, 2);
  for (const el of [E.cv, E.ov]) Object.assign(el.style, { left: x + 'px', top: y + 'px', width: bw + 'px', height: bh + 'px' });
  E.r.setPixelRatio(dpr); E.r.setSize(bw, bh, false); E.comp.setPixelRatio(dpr); E.comp.setSize(bw, bh);
  const pw = Math.round(bw * dpr), ph = Math.round(bh * dpr);
  E.edge.uniforms.res.value.set(pw, ph);
  E.ov.width = pw; E.ov.height = ph; E.s = pw / E.W;
  E.cam.aspect = 16 / 9; E.cam.updateProjectionMatrix();
}
function render() {
  const cam = E.cam; cam.lookAt(E.target); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  E.edge.uniforms.near.value = cam.near; E.edge.uniforms.far.value = cam.far;
  E.comp.render();
}

// ---------------------------------------------------------------- camera
// a camera key is [position, target, fov]; shots return the pose for their time
export function setCam(p, t, fov) { E.cam.position.copy(p); E.target.copy(t); if (fov) E.cam.fov = fov; }
export function camPath(keys, t, ease = io) {   // keys: [{t, p, q, f}] times in seconds
  if (t <= keys[0].t) return keys[0]; const L = keys.at(-1); if (t >= L.t) return L;
  let i = 0; while (keys.at(i + 1).t < t) i++; const a = keys.at(i), b = keys.at(i + 1), k = ease((t - a.t) / (b.t - a.t));
  return { p: a.p.clone().lerp(b.p, k), q: a.q.clone().lerp(b.q, k), f: lerp(a.f, b.f, k) };
}
export const orbit = (c, r, az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return V(c.x + r * Math.cos(e) * Math.sin(a), c.y + r * Math.sin(e), c.z + r * Math.cos(e) * Math.cos(a)); };
export function frameAt(c, d, az, el, f = 30, sx = .5, sy = .5) {
  const p = orbit(c, d, az, el), dir = c.clone().sub(p).normalize(), right = dir.clone().cross(V(0, 1, 0)).normalize(), up = right.clone().cross(dir);
  const ty = Math.tan(f * Math.PI / 360) * d, tx = ty * 16 / 9;
  const q = c.clone().addScaledVector(right, -(sx - .5) * 2 * tx).addScaledVector(up, (sy - .5) * 2 * ty);
  return { p, q, f };
}
export function project(p) { const v = p.clone().project(E.cam); if (v.z > 1) return null; return { x: (v.x + 1) / 2 * E.W, y: (1 - v.y) / 2 * E.H }; }

// ---------------------------------------------------------------- typography overlay
const FONT = "'Inter','Segoe UI',system-ui,sans-serif";
function font(px, w = 500) { return `${w} ${px}px ${E.family || FONT}`; }
function alphaFor(t, a, b, fi = .5, fo = .4) { if (t < a) return 0; const i = out(ramp(t, a, a + fi)); const o = b == null ? 1 : 1 - ramp(t, b - fo, b); return i * o; }
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function fmtNum(v, dec) { return v.toLocaleString('en-GB', { minimumFractionDigits: dec, maximumFractionDigits: dec }); }
// items: {k:'title'|'callout'|'stat'|'note'|'kick', ...} with t0/t1 in shot time
export function drawOverlay(items, t, chip) {
  const g = E.ctx, s = E.s; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, E.ov.width, E.ov.height); g.setTransform(s, 0, 0, s, 0, 0);
  g.textBaseline = 'alphabetic';
  let titleY = 0;
  for (const it of items) {
    const a = alphaFor(t, it.t0 ?? 0, it.t1, it.fi ?? .6, it.fo ?? .45); if (a <= 0.001) continue;
    g.globalAlpha = a; const rise = (1 - out(ramp(t, it.t0 ?? 0, (it.t0 ?? 0) + .7))) * 10;
    if (it.k === 'title') {
      const x = it.x ?? 96, y = (it.y ?? 120) + rise;
      if (it.kick) { g.font = font(17, 700); g.fillStyle = it.c || WPC[1]; g.letterSpacing = '2px'; g.fillText(it.kick.toUpperCase(), x, y - 62); g.letterSpacing = '0px'; }
      g.font = font(it.size || 50, 620); g.fillStyle = INK; g.fillText(it.text, x, y);
      if (it.sub) { g.font = font(24, 450); g.fillStyle = MUTE; g.fillText(it.sub, x, y + 40); }
      titleY = y;
    } else if (it.k === 'box') {   // title box
      const x = it.x ?? 40, y = (it.y ?? 40) + rise; g.font = font(it.size || 46, 700); const w1 = g.measureText(it.text).width;
      g.font = font(23, 500); const w2 = it.sub ? g.measureText(it.sub).width : 0; const w = Math.max(w1, w2) + 56, h = it.sub ? 112 : 80;
      g.fillStyle = 'rgba(18,24,32,.93)'; roundRect(g, x, y, w, h, 10); g.fill();
      if (it.c) { g.fillStyle = it.c; g.fillRect(x, y + 14, 5, h - 28); }
      g.fillStyle = '#ffffff'; g.font = font(it.size || 46, 700); g.fillText(it.text, x + 28, y + 56);
      if (it.sub) { g.fillStyle = '#b9c4cf'; g.font = font(23, 500); g.fillText(it.sub, x + 28, y + 92); }
    } else if (it.k === 'pill') {
      g.font = font(19, 500); const w = g.measureText(it.text).width + 32, x = it.x ?? 40, y = it.y ?? 1000;
      g.fillStyle = 'rgba(18,24,32,.88)'; roundRect(g, it.align === 'right' ? x - w : x, y, w, 38, 6); g.fill();
      g.fillStyle = '#e6ebf0'; g.fillText(it.text, (it.align === 'right' ? x - w : x) + 16, y + 26);
    } else if (it.k === 'hud' || it.k === 'panel') {
      const x = it.x, y = it.y + rise, w = it.w, h = it.h, dark = it.k === 'hud';
      g.fillStyle = dark ? 'rgba(18,24,32,.93)' : 'rgba(255,255,255,.97)'; roundRect(g, x, y, w, h, 10); g.fill();
      if (!dark) { g.strokeStyle = 'rgba(18,24,32,.12)'; g.lineWidth = 1.5; g.stroke(); }
      g.save(); g.translate(x, y); try { it.draw(g, t, w, h, font); } catch (e) { console.error(e); } g.restore();
    } else if (it.k === 'callout') {
      const p = typeof it.at === 'function' ? it.at() : it.at; const q = p && project(p); if (!q) continue;
      g.font = font(27, 650); const w1c = g.measureText(it.label).width; g.font = font(20, 500); const w2c = it.value ? g.measureText(it.value).width : 0;
      const cw = Math.max(w1c, w2c) + 36, chh = it.value ? 80 : 52;
      let lx, ly, cbx, cby;
      if (it.bx != null) { cbx = it.align === 'r' ? it.bx - cw : it.bx; cby = it.by; ly = cby + chh / 2; lx = q.x < cbx ? cbx : q.x > cbx + cw ? cbx + cw : cbx + cw / 2; if (lx === cbx + cw / 2) ly = q.y < cby ? cby : cby + chh; }
      else { lx = q.x + (it.dx || 0); ly = q.y + (it.dy || 0); }
      const draw = out(ramp(t, it.t0 ?? 0, (it.t0 ?? 0) + .45));
      g.strokeStyle = 'rgba(18,24,32,.85)'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(lerp(q.x, lx, draw), lerp(q.y, ly, draw)); g.stroke();
      g.fillStyle = INK; g.beginPath(); g.arc(q.x, q.y, 7, 0, 7); g.fill(); g.fillStyle = it.c || '#38cff2'; g.beginPath(); g.arc(q.x, q.y, 4, 0, 7); g.fill();
      if (draw < .7) continue;
      const w = cw, h = chh, right = it.bx != null ? false : (it.dx || 0) < 0;
      const bx = it.bx != null ? cbx : right ? lx - w : lx, by = it.bx != null ? cby : ly - h / 2;
      g.fillStyle = 'rgba(18,24,32,.93)'; roundRect(g, bx, by, w, h, 8); g.fill();
      if (it.c) { g.fillStyle = it.c; g.fillRect(bx, by + 10, 5, h - 20); }
      g.fillStyle = '#ffffff'; g.font = font(27, 650); g.fillText(it.label, bx + 18, by + 36);
      if (it.value) { g.fillStyle = '#b9c4cf'; g.font = font(20, 500); g.fillText(it.value, bx + 18, by + 64); }
    } else if (it.k === 'stat') {
      const x = it.x, y = it.y + rise; const k = it.count ? out(ramp(t, it.t0 ?? 0, (it.t0 ?? 0) + 1.6)) : 1;
      const val = typeof it.v === 'number' ? fmtNum(it.v * k, it.dec || 0) : it.v;
      g.font = font(it.size || 68, 650); g.fillStyle = INK; g.fillText(val, x, y); const w = g.measureText(val).width;
      if (it.u) { g.font = font((it.size || 68) * .44, 600); g.fillStyle = MUTE; g.fillText(it.u, x + w + 8, y); }
      if (it.l) { g.font = font(20, 500); g.fillStyle = MUTE; g.fillText(it.l, x, y + 32); }
    } else if (it.k === 'photo') {
      const im = it.img; if (!im.complete || !im.naturalWidth) continue;
      const x = it.x ?? 0, y = it.y ?? 0, w = it.w ?? E.W, h = it.h ?? E.H, ir = im.naturalWidth / im.naturalHeight, r = w / h;
      let sw = it.sw ?? im.naturalWidth, sh = it.sh ?? im.naturalHeight, sx = it.sx ?? 0, sy = it.sy ?? 0;
      if (it.sw) {} else if (ir > r) { sw = sh * r; sx = (im.naturalWidth - sw) * (it.fx ?? .5); } else { sh = sw / r; sy = (im.naturalHeight - sh) * (it.fy ?? .5); }
      const z = 1 + (it.zoom || 0) * ramp(t, it.t0 ?? 0, it.t1 ?? 8); const cx = x + w / 2, cy = y + h / 2;
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.drawImage(im, sx, sy, sw, sh, cx - w * z / 2, cy - h * z / 2, w * z, h * z); g.restore();
      if (it.cap) { g.font = font(17, 500); g.fillStyle = '#fff'; g.globalAlpha = a * .9; g.fillText(it.cap, x + 24, y + h - 24); }
    } else if (it.k === 'draw') {   // free drawing in frame coordinates (section modules)
      g.save(); try { it.draw(g, t, a, font); } catch (e) { console.error(e); } g.restore();
    } else if (it.k === 'note') {
      g.font = font(it.size || 18, it.w || 500); g.fillStyle = it.c || MUTE; g.textAlign = it.align || 'left'; g.fillText(it.text, it.x, it.y + rise); g.textAlign = 'left';
    }
  }
  g.globalAlpha = 1;
  if (chip && !document.body.classList.contains('clean')) {   // pacing: progress line while a shot plays; pulsing chip on a hold
    if (chip.hold) { const p = .55 + .45 * Math.sin(t * 3.2); g.globalAlpha = p; g.fillStyle = 'rgba(18,24,32,.9)'; roundRect(g, 1800, 1018, 80, 40, 20); g.fill();
      g.fillStyle = '#fff'; g.font = font(22, 700); g.fillText('›', 1834, 1046); g.globalAlpha = 1; }
    else { g.fillStyle = 'rgba(18,24,32,.18)'; g.fillRect(0, 1075, E.W, 5); g.fillStyle = chip.c || 'rgba(18,24,32,.55)'; g.fillRect(0, 1075, E.W * clamp(chip.k), 5); }
  }
}

// ---------------------------------------------------------------- player
export const P = { shots: [], i: 0, t: 0, paused: false };
export function loadFilm(chapters) {
  P.shots = []; chapters.forEach((ch, ci) => ch.shots.forEach((s, si) => P.shots.push({ ...s, ch, ci, si })));
}
export function goShot(i, t = 0) {
  i = clamp(i, 0, P.shots.length - 1); const pv = P.shots.at(P.i); if (pv && pv.leave && pv !== P.shots.at(i)) { try { pv.leave(); } catch (e) { console.error(e); } }
  const s = P.shots.at(i); P.i = i; P.t = t;
  if (P.ch !== s.ch) { P.ch = s.ch; E.family = s.ch.family || null; try { s.ch.enter && s.ch.enter(); } catch (e) { console.error(e); } }
  try { s.enter && s.enter(t); } catch (e) { console.error(e); }
  location.hash = s.id; notes();
}
export function next() { const s = P.shots.at(P.i); if (P.t < s.dur) { P.t = s.dur; } else goShot(P.i + 1); }
export function prev() { if (P.t > 1.2) goShot(P.i); else goShot(P.i - 1); }
function step(dt) {
  if (P.paused) dt = 0;
  const s = P.shots.at(P.i); if (!s) return;
  P.t += dt;
  if (!s.hold && P.t >= s.dur && P.i < P.shots.length - 1) { const over = P.t - s.dur; goShot(P.i + 1, over); return step(0); }
  const t = P.t;
  try { s.at && s.at(t, dt); } catch (e) { console.error(e); }
  const c = s.cam && s.cam(t); if (c) setCam(c.p, c.q, c.f);
  let items = []; try { items = s.text ? s.text(t) : []; } catch (e) { console.error(e); }
  for (const f of E.ticks || []) f(t, dt);
  render();
  drawOverlay(items, t, { hold: s.hold && t >= s.dur, k: t / s.dur, c: s.ch.accent });
  window.__boxes = E.boxes; E.boxes = [];
}
export function renderFrame() { render(); }
export function onTick(f) { (E.ticks ||= []).push(f); }
export function start() {
  let last = performance.now();
  const loop = now => { requestAnimationFrame(loop); if (window.__capture) return; let dt = Math.min((now - last) / 1000, 1 / 15); last = now; if (window.__dt) dt = window.__dt; step(dt); };
  requestAnimationFrame(loop);
  window.__go = (id, t = 0) => { const i = P.shots.findIndex(s => s.id === id); goShot(i < 0 ? 0 : i, t); };
  window.__step = dt => step(dt);
}
function notes() {
  const el = document.getElementById('notes'), s = P.shots.at(P.i); if (!el || !s) return;
  el.innerHTML = `<b>${s.ch.chip?.n || ''}</b> · ${s.id} ${s.hold ? '· HOLD (click to continue)' : ''}<br>${s.notes || ''}`;
}
addEventListener('keydown', e => {
  if (!P.shots.length) return; const k = e.key;
  if (['ArrowRight', ' ', 'PageDown', 'Enter'].includes(k)) { e.preventDefault(); next(); }
  else if (['ArrowLeft', 'PageUp'].includes(k)) { e.preventDefault(); prev(); }
  else if (k === 'n' || k === 'N') document.getElementById('notes').classList.toggle('on');
  else if (k === 'f' || k === 'F') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  else if (k === 'p' || k === 'P') P.paused = !P.paused;
  else if (k === 'h' || k === 'H') document.body.classList.toggle('clean');
  else if (k === 'b' || k === 'B') document.body.classList.toggle('black');
});
addEventListener('click', e => { if (P.shots.length && !e.target.closest('#notes,#loader')) next(); });
