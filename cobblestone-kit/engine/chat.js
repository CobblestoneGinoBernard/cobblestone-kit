// Text for 360: whole lines in the Minecraft font on the see-through black box of the chat, the look of captions.js, but lines stay together and may be two rows ("\n").
// lines: [{ t, end, text }]. {a:green} and *yellow* colour words, like in captions.js. Whoever talks has a coloured name in front: {b:<Steve>}. Above.show() hangs a line above the head of the one who says it.
import * as THREE from 'three'; import { font, LOOK } from './captions.js'; import { clamp } from './mc.js';
const C = { a: '#55FF55', b: '#55FFFF', c: '#FF5555', d: '#FF55FF', e: '#FFFF55', f: '#FFFFFF', 6: '#FFAA00', 7: '#AAAAAA' };
const parse = s => { const o = []; s.replace(/\{(\w):([^}]+)\}|\*([^*]+)\*|([^{*]+)/g, (_, c, a, y, p) => { o.push(a ? [a, C[c]] : y ? [y, C.e] : [p, C.f]); return ''; }); return o; };
export async function chat(lines, o = {}) {
  const F = await font(), L = lines.map(l => ({ ...l, rows: l.text.split('\n').map(parse) })), w = r => r.reduce((t, [s]) => t + F.width(s) + 1, 0) - 1;
  for (const l of L) for (const r of l.rows) if (w(r) > 200) throw new Error('Too long for one line: ' + r.map(q => q[0]).join(''));
  return { lines: L, now: T => L.find(q => T >= q.t && T < q.end), draw(g, T) { const l = L.find(q => T >= q.t && T < q.end); if (!l) return; const W = g.canvas.width, H = g.canvas.height, wide = Math.max(...l.rows.map(w)), px = Math.min(l.rows.length > 1 ? 5 : 6, Math.floor(W / (wide + 9))), k = clamp((T - l.t) / .09), z = .9 + .1 * (1 - (1 - k) ** 3), h = l.rows.length * 10 - 3; g.save(); g.translate(W / 2, H / 2); g.scale(z, z); g.fillStyle = `rgba(0,0,0,${LOOK.box})`; const x0 = -Math.round(wide * px / 2), y0 = -Math.round(h * px / 2); g.fillRect(x0 - LOOK.padX * px, y0 - LOOK.padY * px, (wide + LOOK.padX * 2) * px, (h + LOOK.padY * 2) * px); l.rows.forEach((r, i) => { let x = -Math.round(w(r) * px / 2); for (const [s, c] of r) { F.write(g, s, x, y0 + i * 10 * px, px, c); x += (F.width(s) + 1) * px; } }); g.restore(); } };
}
/** A line above somebody's head. It always faces the viewer and looks equally big from near and far, so it can be read everywhere. */
export class Above {
  constructor(scene, cap) { this.cap = cap; this.cv = document.createElement('canvas'); this.cv.width = 1024; this.cv.height = 128; this.g = this.cv.getContext('2d'); this.tx = new THREE.CanvasTexture(this.cv); this.tx.generateMipmaps = false; this.tx.minFilter = THREE.LinearFilter; this.tx.premultiplyAlpha = true;
    this.m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1 / 8), new THREE.MeshBasicMaterial({ map: this.tx, transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false, fog: false })); this.m.renderOrder = 999; this.m.frustumCulled = false; this.m.visible = false; scene.add(this.m); }
  hide() { this.m.visible = false; }
  /** top: the top of the head [x, y, z]; eye: where the viewer's eyes are */
  show(T, top, eye) { this.g.clearRect(0, 0, 1024, 128); this.cap.draw(this.g, T); this.tx.needsUpdate = true; const far = Math.hypot(top[0] - eye[0], top[2] - eye[2]), up = Math.atan2(top[1] - eye[1], far) + .085, c = 1 / Math.cos(up), d = far * c; this.m.visible = true; this.m.position.set(top[0], eye[1] + Math.tan(up) * far, top[2]); this.m.scale.setScalar(2 * Math.tan(31 * Math.PI / 180) * d); this.m.lookAt(...eye); }
}
