import * as THREE from 'three';
import { initEngine, loadFilm, start, goShot, P } from './engine.js';
import { buildWorld, W } from './world.js';
import { FILM } from './shots.js';
import { buildWP6, wp6Chapter, wp6Leave } from './wp6.js';
const HOSTED = { b1: 'ca969ff34c5925d8ed16985f436369f8', r11: '438da66a18487ce8fa50562f5cbc33f4' };
const local = /^(localhost|127\.)/.test(location.hostname);
const url = k => window.__blob && window.__blob[k] ? window.__blob[k] : local || !HOSTED[k] || window.__ownFiles ? `models/${k}.glb` : `/_blob/${HOSTED[k]}`;
// which part of the film: ?ch=wp6 (or <html data-ch="wp6">) loads only WP6; ?ch=all (default) loads chapters 6–7 and WP6
const b64buf = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
const CH = new URLSearchParams(location.search).get('ch') || document.documentElement.dataset.ch || 'all';
(async () => {
  initEngine();
  const bar = document.querySelector('#loader i'), btn = document.querySelector('#loader button');
  await document.fonts.ready;
  await Promise.all(['400', '500', '700'].map(w => document.fonts.load(`${w} 40px Poppins`).catch(() => {})));
  const film = [];
  if (CH === 'all') {
    await buildWorld({ b1: url('b1'), scan: 'media/proto_scan.jpg' }, p => bar.style.width = p * 60 + '%');
    for (const ch of FILM) { ch.enter = wp6Leave; film.push(ch); }
  } else {
    let b1src = url('b1');
    if (window.__r11js) { const m = await import('../models/b1.glb.js'); b1src = b64buf(m.default); }
    await buildWorld({ b1: b1src, scan: 'media/proto_scan.jpg' }, null);
  }
  // published build: the R11 model ships as a base64 module (the host does not serve .glb)
  let r11src = url('r11');
  if (window.__r11js) { const m = await import('../models/r11.glb.js'); const b = atob(m.default); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); r11src = u.buffer; }
  await buildWP6(r11src, p => bar.style.width = (CH === 'all' ? 60 + p * 40 : p * 100) + '%');
  film.push(wp6Chapter());
  loadFilm(film); window.__W = W; window.__T = THREE; window.__P = P;
  start(); btn.classList.add('ok'); window.__ready = true;
  const go = () => { document.getElementById('loader').style.display = 'none'; const id = location.hash.slice(1); const i = P.shots.findIndex(s => s.id === id); goShot(i < 0 ? 0 : i); };
  btn.onclick = e => { e.stopPropagation(); go(); };
  if (window.__auto) go();
})();
