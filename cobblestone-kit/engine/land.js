// Night, torch light, caves, water and lava. LitWorld is World plus the game's block light, day cycle, flowing liquids and any block by name.
import * as THREE from 'three';
import { World, bake, json, image, TINT, PLANT, SOLID, ENV, R, clamp, lerp, hash, rng, shadeN, texture, sky as daySky } from './mc.js';

/* ---- light colours: the game's own lightmap formula ---- */
const V = (x, y, z) => new THREE.Vector3(x, y, z), hex = h => new THREE.Color(h), DAY = { sky: '#78A7FF', fog: '#C0D8FF' };
export const LM = { sf: { value: 1 }, bf: { value: 1.4 }, sc: { value: V(1, 1, 1) }, bt: { value: V(1, 216 / 255, 140 / 255) }, am: { value: 10 / 255 }, gm: { value: 1 } }; // gm: the Brightness slider, 1 = "Bright"
const CURVE = v => v / (4 - 3 * v);
export function lightColor(block, sky) {
  const b = CURVE(clamp(block / 15)) * LM.bf.value, s = CURVE(clamp(sky / 15)) * LM.sf.value, k = .9 * (2 * clamp(block / 15) - 1) ** 2, c = [0, 1, 2].map(i => clamp(LM.am.value + LM.sc.value.getComponent(i) * s + lerp(LM.bt.value.getComponent(i), 1, k) * b)), m = Math.max(...c); return c.map(v => lerp(v, v * (1 - (1 - m) ** 4) / m, LM.gm.value));
}
const VS = `attribute vec2 lm; attribute vec4 color; varying vec2 vu,vl; varying vec4 vc; varying float d; uniform float round; void main(){ vu=uv; vl=lm; vc=color; vec4 p=modelViewMatrix*vec4(position,1.); d=round>.5?length(p.xyz):-p.z; gl_Position=projectionMatrix*p; }`;
const FS = `uniform sampler2D map; uniform float sf,bf,am,gm,fn,ff,cut; uniform vec3 sc,bt,fc; varying vec2 vu,vl; varying vec4 vc; varying float d;
 float cv(float v){ return v/(4.-3.*v); }
 void main(){ vec4 t=texture2D(map,vu); if(t.a<cut) discard; float k=2.*vl.x-1.; vec3 c=clamp(vec3(am)+sc*cv(vl.y)*sf+mix(bt,vec3(1.),.9*k*k)*cv(vl.x)*bf,0.,1.); float m=max(c.r,max(c.g,c.b)),q=1.-m; c=mix(c,c*(1.-q*q*q*q)/m,gm); gl_FragColor=vec4(mix(t.rgb*vc.rgb*c,fc,smoothstep(fn,ff,d)),t.a*vc.a); if(cut>.2) gl_FragColor.a=1.; }`;
export const FOG = { round: { value: 0 }, /* 1: fog by true distance, needed in 360 so the six views join without seams */  fn: { value: ENV.near }, ff: { value: ENV.far }, fc: { value: ENV.fog } };
const mats = {}, litMat = (map, o = {}) => new THREE.ShaderMaterial({ uniforms: { map: { value: map }, cut: { value: o.water ? 0 : .5 }, ...LM, ...FOG }, vertexShader: VS, fragmentShader: FS, side: o.double ? THREE.DoubleSide : THREE.FrontSide, transparent: !!o.water, depthWrite: !o.water });

/* ---- blocks by name, e.g. "wall_torch[facing=west]", "oak_log[axis=x]" ---- */
const EMIT = { torch: 14, wall_torch: 14, lantern: 15, glowstone: 15, sea_lantern: 15, shroomlight: 15, jack_o_lantern: 15, campfire: 15, fire: 15, magma_block: 3, glow_lichen: 7, redstone_torch: 7, soul_torch: 10, soul_wall_torch: 10, soul_lantern: 10, end_rod: 14, crying_obsidian: 10, amethyst_cluster: 5, lava: 15 };
['fern', 'tall_grass', 'dead_bush', 'red_mushroom', 'brown_mushroom', 'allium', 'red_tulip', 'orange_tulip', 'white_tulip', 'pink_tulip', 'lily_of_the_valley'].forEach(n => PLANT.add(n)); Object.assign(TINT, { fern: '#91BD59', tall_grass: '#91BD59', vine: '#77AB2F', lily_pad: '#208030' });
const parse = n => { const [, b, p] = n.match(/^([a-z_0-9]+)(?:\[(.*)\])?/); return { base: b, props: Object.fromEntries((p || '').split(',').filter(Boolean).map(s => s.split('='))) }; };
const FIRST = ['false', 'y', 'lower', 'none', 'north', '0', 'bottom', 'floor', 'straight', 'single'];
async function resolve(n) {
  const { base, props } = parse(n); let s; try { s = await json('blockstates/' + base); } catch { return [await bake('block/' + base)]; }
  const one = v => bake(v.model.replace('minecraft:', ''), v.x || 0, v.y || 0);
  if (s.multipart) { const ok = w => !w || (w.OR ? w.OR.some(ok) : w.AND ? w.AND.every(ok) : Object.entries(w).every(([k, v]) => v.split('|').includes(props[k] ?? 'false'))), q = []; for (const m of s.multipart) if (ok(m.when)) { const b = await one([m.apply].flat()[0]); q.push(...b); q.ao = b.ao; } return [q]; }
  const keys = Object.keys(s.variants).map(k => { const o = Object.fromEntries(k.split(',').filter(Boolean).map(a => a.split('='))); return [k, Object.entries(props).every(([a, v]) => o[a] === undefined || o[a] === v) ? Object.entries(o).reduce((t, [a, v]) => t + (props[a] ? 9 : FIRST.includes(v) ? 1 : 0), 0) : -1]; }).sort((a, b) => b[1] - a[1]);
  return Promise.all([s.variants[keys[0][0]]].flat().map(one));
}
/* ---- liquids: "water" is a source, "water@7".."water@1" flows, "water@8" falls ---- */
const LIQ = { water: { delay: 5, drop: 1, find: 4, col: [63 / 255, 118 / 255, 228 / 255], ft: [2, 1] }, lava: { delay: 30, drop: 2, find: 2, col: [1, 1, 1], ft: [2, 3] } }, fluidOf = n => { const [k, a] = n.split('@'); return LIQ[k] ? { kind: k, src: a === undefined, amt: a === undefined ? 8 : +a, fall: a === '8' } : null; };
const SIDE = [[0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]], UP = [0, 1, 0], DOWN = [0, -1, 0];

export class LitWorld extends World {
  constructor(...a) { super(...a); this.bl = new Uint8Array(this.l.length); this.info = []; this.log = []; this.ptr = 0; }
  id(n) { let k = this.names.indexOf(n); if (k < 0) k = this.names.push(n) - 1; return k; }
  of(k) { return this.info[k] ??= (() => { const n = this.names[k], { base } = n.includes('@') ? { base: n } : parse(n), f = fluidOf(n), q = this.baked[n]?.[0], full = !f && (q ? !!q.full : SOLID.has(base)), clear = /leaves|glass|ice$|slime|spawner/.test(base) && base !== 'packed_ice'; return { n, base, f, solid: full, opaque: full && !clear, clear, plant: PLANT.has(base), cost: full && !clear ? 15 : clear && /leaves/.test(base) || f ? 1 : 0, emit: EMIT[f ? f.kind : base] || 0 }; })(); }
  at(x, y, z) { const i = this.i(x, y, z); return i < 0 ? this.out(x, y, z) : this.of(this.b[i]); }
  out(x, y, z) { return y < this.oy ? this.of(this.id('stone')) : this.of(0); }
  solid(x, y, z) { return this.at(x, y, z).solid; }
  opaque(x, y, z) { return this.at(x, y, z).opaque; }
  /** Sky light and block light, spread the way the game does it. */
  light() {
    const { sx, sy, sz, b, l, bl } = this, inf = this.names.map((_, k) => this.of(k)), cost = inf.map(i => i.cost), st = [1, -1, sx, -sx, sx * sz, -sx * sz];
    const flood = (l, q) => { for (let h = 0; h < q.length; h++) { const i = q[h], v = l[i]; if (v < 2) continue; const x = i % sx, z = (i / sx | 0) % sz; for (let k = 0; k < 6; k++) { if ((k === 0 && x === sx - 1) || (k === 1 && !x) || (k === 2 && z === sz - 1) || (k === 3 && !z)) continue; const j = i + st[k]; if (j < 0 || j >= l.length) continue; const c = Math.max(1, cost[b[j]]); if (v - c > l[j]) { l[j] = v - c; q.push(j); } } } };
    l.fill(0); bl.fill(0); const q = [], e = []; for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) { let v = 15; for (let y = sy - 1; y >= 0 && v; y--) { const i = (y * sz + z) * sx + x; v = Math.max(0, v - cost[b[i]]); if (v) { l[i] = v; q.push(i); } } }
    flood(l, q); for (let i = 0; i < b.length; i++) { const v = inf[b[i]].emit; if (v) { bl[i] = v; e.push(i); } } e.sort((a, c) => bl[c] - bl[a]); flood(bl, e);
  }
  lv(x, y, z) { const i = this.i(x, y, z); return i < 0 ? [0, y < this.oy ? 0 : 15] : [this.bl[i], this.l[i]]; }
  /** Light colour at a point, eased between blocks so nothing flickers when a mob walks. Put it on a player or mob with lit(). */
  color(p) { const f = p.map(v => Math.floor(v - .5)), s = [0, 0]; let n = 0; for (let i = 0; i < 8; i++) { const c = [i & 1, i >> 1 & 1, i >> 2], q = f.map((v, k) => v + c[k]); if (this.opaque(...q)) continue; const w = c.reduce((t, v, k) => t * (v ? p[k] - .5 - f[k] : 1 - p[k] + .5 + f[k]), 1) + 1e-6, a = this.lv(...q); s[0] += a[0] * w; s[1] += a[1] * w; n += w; } return n ? lightColor(s[0] / n, s[1] / n) : lightColor(...this.lv(...p.map(Math.floor))); }
  bright() { return 1; }
  lit(root, p) { const c = this.color(p); root.traverse(o => [o.material].flat().forEach(m => m?.uniforms?.lc?.value.set(...c))); return c; }
  async prepare(extra = []) {
    extra.forEach(n => this.id(n)); for (const n of this.names) if (n !== 'air' && !fluidOf(n) && !this.baked[n]) { this.baked[n] = await resolve(n); const { base } = parse(n), double = PLANT.has(base) || !this.baked[n][0].full; for (const q of this.baked[n].flat()) mats[q.tex + (double ? '|2' : '')] ??= litMat(await texture(q.tex, true), { double }); this.baked[n].double = double; }
    if (!mats['water|s']) for (const k in LIQ) for (const [j, s] of ['still', 'flow'].entries()) { const im = await image(`block/${k}_${s}`), w = im.width, n = im.height / w, fr = []; for (let i = 0; i < n; i++) { const c = document.createElement('canvas'); c.width = c.height = w; c.getContext('2d').drawImage(im, 0, -i * w); const t = new THREE.Texture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.anisotropy = 4; t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; fr.push(t); } const m = mats[k + '|' + s[0]] = litMat(fr[0], { water: k === 'water', double: true }); m.userData = { fr, ft: LIQ[k].ft[j], pong: k === 'lava' && s === 'still' }; if (k === 'lava') m.uniforms.cut = { value: .5 }; }
    this.info = [];
  }
  /** Moving water and lava textures, and the slight flicker of torch light. */
  animate(t) { const k = t * 20; for (const n of ['water|s', 'water|f', 'lava|s', 'lava|f']) { const m = mats[n], u = m.userData, L = u.fr.length; let i = Math.floor(k / u.ft); if (u.pong) { i %= 2 * L - 2; if (i >= L) i = 2 * L - 2 - i; } else i %= L; m.uniforms.map.value = u.fr[i]; } LM.bf.value = 1.4 + .025 * Math.sin(k * .83) * Math.sin(k * .31 + 1); }
  height(x, y, z, k) { const a = this.at(x, y, z); if (a.f?.kind === k) return this.at(x, y + 1, z).f?.kind === k ? 1 : a.f.amt / 9; return a.solid ? -1 : 0; }
  flow(x, y, z, f) { let a = 0, b = 0; const own = f.amt / 9; for (const [i, , j] of SIDE) { const q = this.at(x + i, y, z + j); if (q.f && q.f.kind !== f.kind) continue; let h = q.f ? q.f.amt / 9 : 0, d = 0; if (!h) { if (!q.solid) { const u = this.at(x + i, y - 1, z + j); if (u.f?.kind === f.kind) d = own - (u.f.amt / 9 - 8 / 9); } } else d = own - h; a += i * d; b += j * d; } return [a, b]; }
  liquid(x, y, z, f, push) {
    const k = f.kind, L = LIQ[k], same = (i, j, l) => this.at(i, j, l).f?.kind === k, a = this.lv(x, y, z), b = this.lv(x, y + 1, z), lm = [Math.max(a[0], b[0]) / 15, Math.max(a[1], b[1]) / 15], up = !same(x, y + 1, z), put = (m, p, u, s) => push(k + '|' + m, p, u, Array(4).fill([...L.col.map(c => c * s), 1]), Array(4).fill(lm));
    let own = this.height(x, y, z, k), H = [1, 1, 1, 1]; if (own < 1) { const h = SIDE.map(([i, , j]) => this.height(x + i, y, z + j, k)), avg = (p, q, i, j) => { if (p >= 1 || q >= 1) return 1; let s = 0, n = 0; const add = v => { if (v >= .8) { s += v * 10; n += 10; } else if (v >= 0) { s += v; n++; } }; if (p > 0 || q > 0) { const c = this.height(x + i, y, z + j, k); if (c >= 1) return 1; add(c); } add(own); add(q); add(p); return s / n; }; H = [avg(h[0], h[2], -1, -1), avg(h[1], h[2], -1, 1), avg(h[1], h[3], 1, 1), avg(h[0], h[3], 1, -1)]; } // NW SW SE NE
    if (up && !(Math.min(...H) >= 1 && this.opaque(x, y + 1, z))) { const h = H.map(v => v - .001), [i, j] = this.flow(x, y, z, f), P = [[x, y + h[0], z], [x, y + h[1], z + 1], [x + 1, y + h[2], z + 1], [x + 1, y + h[3], z]]; if (!i && !j) put('s', P, [[0, 0], [0, 1], [1, 1], [1, 0]], 1); else { const g = Math.atan2(j, i) - Math.PI / 2, s = Math.sin(g) * .25, c = Math.cos(g) * .25; put('f', P, [[.5 - c - s, .5 - c + s], [.5 - c + s, .5 + c + s], [.5 + c + s, .5 + c - s], [.5 + c - s, .5 - c - s]], 1); } }
    if (!same(x, y - 1, z) && !this.opaque(x, y - 1, z)) put('s', [[x, y + .001, z + 1], [x, y + .001, z], [x + 1, y + .001, z], [x + 1, y + .001, z + 1]], [[0, 0], [0, 1], [1, 1], [1, 0]], .5);
    for (const [d, a, b, p, q, s] of [[0, H[0], H[3], [x, z + .001], [x + 1, z + .001], .8], [1, H[2], H[1], [x + 1, z + .999], [x, z + .999], .8], [2, H[1], H[0], [x + .001, z + 1], [x + .001, z], .6], [3, H[3], H[2], [x + .999, z], [x + .999, z + 1], .6]]) { const [i, , j] = SIDE[d]; if (same(x + i, y, z + j) || this.opaque(x + i, y, z + j)) continue; put('f', [[p[0], y + a, p[1]], [p[0], y, p[1]], [q[0], y, q[1]], [q[0], y + b, q[1]]], [[0, (1 - a) / 2], [0, .5], [.5, .5], [.5, (1 - b) / 2]], s); }
  }
  mesh(cx, cz, S = 22) {
    const key = cx + ',' + cz, old = this.chunks.get(key); if (old) { this.group.remove(old); old.children.forEach(m => m.geometry.dispose()); }
    const G = {}, g = new THREE.Group(), tint = {}; for (const k in TINT) { const c = hex(TINT[k]); tint[k] = [c.r, c.g, c.b]; }
    const push = (tex, p, uv, col, lm) => { const a = G[tex] ??= { p: [], u: [], c: [], l: [], i: [] }, b = a.p.length / 3; for (let k = 0; k < 4; k++) { a.p.push(...p[k]); a.u.push(...uv[k]); a.c.push(...col[k]); a.l.push(...lm[k]); } const lum = col.map((c, i) => c[1] * (.2 + lm[i][0] + lm[i][1])); lum[0] + lum[2] > lum[1] + lum[3] ? a.i.push(b, b + 1, b + 2, b, b + 2, b + 3) : a.i.push(b + 1, b + 2, b + 3, b + 1, b + 3, b); };
    for (let z = this.oz + cz * S; z < Math.min(this.oz + this.sz, this.oz + cz * S + S); z++) for (let x = this.ox + cx * S; x < Math.min(this.ox + this.sx, this.ox + cx * S + S); x++) for (let y = this.oy; y < this.oy + this.sy; y++) {
      const I = this.at(x, y, z), n = I.n; if (n === 'air') continue; if (I.f) { this.liquid(x, y, z, I.f, push); continue; }
      const set = this.baked[n], quads = set[Math.floor(hash(x, y, z) * set.length)], plant = I.plant, dx = plant ? (hash(x, 0, z, 1) - .5) * .5 : 0, dz = plant ? (hash(x, 0, z, 2) - .5) * .5 : 0, tc = tint[I.base], tail = set.double ? '|2' : '';
      for (const q of quads) {
        const c = q.cull; if (c) { const a = this.at(x + c[0], y + c[1], z + c[2]); if (a.opaque || (a.clear && a.n === n && !/leaves/.test(n))) continue; }
        const sh = q.flat || plant ? 1 : shadeN(q.n), lm = [], cols = q.p.map(v => {
          let ao = 1, l; if (plant || !quads.ao || !c) { l = this.lv(x, y, z); if (I.solid) { const u = this.lv(x + (c?.[0] || 0), y + (c?.[1] || 0), z + (c?.[2] || 0)); l = [Math.max(l[0], u[0]), Math.max(l[1], u[1])]; } } else {
            const ax = Math.abs(c[0]) > .5 ? 0 : Math.abs(c[1]) > .5 ? 1 : 2, o = [0, 1, 2].filter(k => k !== ax), P = [x + c[0], y + c[1], z + c[2]], d = o.map(k => v[k] > .5 ? 1 : -1), at = (i, j) => { const w = [...P]; w[o[0]] += i; w[o[1]] += j; return w; };
            const a1 = at(d[0], 0), a2 = at(0, d[1]), s1 = this.solid(...a1), s2 = this.solid(...a2), a3 = s1 && s2 ? a1 : at(d[0], d[1]), s3 = this.solid(...a3); ao = (1 + (s1 ? .2 : 1) + (s2 ? .2 : 1) + (s3 ? .2 : 1)) / 4; const b0 = this.lv(...P); l = [...b0]; for (const [w, s] of [[a1, s1], [a2, s2], [a3, s3]]) { const k = s && this.opaque(...w) ? b0 : this.lv(...w); l[0] += k[0]; l[1] += k[1]; } l = [l[0] / 4, l[1] / 4];
          }
          lm.push([l[0] / 15, l[1] / 15]); const b = ao * sh; return tc && q.tint ? [b * tc[0], b * tc[1], b * tc[2], 1] : [b, b, b, 1];
        });
        push(q.tex + tail, q.p.map(v => [v[0] + x + dx, v[1] + y, v[2] + z + dz]), q.uv, cols, lm);
      }
    }
    for (const t in G) { const a = G[t], b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(a.p, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(a.u, 2)); b.setAttribute('color', new THREE.Float32BufferAttribute(a.c, 4)); b.setAttribute('lm', new THREE.Float32BufferAttribute(a.l, 2)); b.setIndex(a.i); const m = new THREE.Mesh(b, mats[t]); if (t.endsWith('overlay')) { m.renderOrder = 1; Object.assign(mats[t], { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); } if (t.startsWith('water|')) m.renderOrder = 3; g.add(m); }
    this.chunks.set(key, g); this.group.add(g);
  }
  /** Plays block changes and flowing liquids in advance, 20 ticks a second. acts: [{ t, x, y, z, n }]. Afterwards goto(t) shows any moment. */
  plan(acts, ticks) {
    const Q = new Map(), at = (t, x, y, z) => { let s = Q.get(t); if (!s) Q.set(t, s = new Map()); s.set(x + ',' + y + ',' + z, [x, y, z]); }; let now = 0; const start = this.b.slice();
    const f = (x, y, z) => this.at(x, y, z).f, open = (x, y, z) => { const a = this.at(x, y, z); return !a.solid && !(a.f && a.f.src); }, solidFloor = (x, y, z) => this.solid(x, y, z);
    const put = (x, y, z, n) => { const i = this.i(x, y, z); if (i < 0) return; const from = this.b[i], to = this.id(n); if (from === to) return; this.b[i] = to; this.log.push({ t: now, i, from, to, x, z }); for (const [a, b, c] of [[0, 0, 0], ...SIDE, UP, DOWN]) { const q = f(x + a, y + b, z + c); if (q) at(now + LIQ[q.kind].delay, x + a, y + b, z + c); } for (const [a, b, c] of [[0, 0, 0], ...SIDE, DOWN]) react(x + a, y + b, z + c); };
    const react = (x, y, z) => { const q = f(x, y, z); if (q?.kind !== 'lava') return; if ([...SIDE, UP].some(([a, b, c]) => f(x + a, y + b, z + c)?.kind === 'water')) { put(x, y, z, q.src ? 'obsidian' : 'cobblestone'); (this.fizz ??= []).push({ t: now / 20, p: [x, y, z] }); } };
    const fresh = (x, y, z, k) => { let m = 0, src = 0; for (const [a, , c] of SIDE) { const q = f(x + a, y, z + c); if (q?.kind === k) { m = Math.max(m, q.amt); src += q.src; } } if (k === 'water' && src > 1 && (this.solid(x, y - 1, z) || f(x, y - 1, z)?.src)) return k; if (f(x, y + 1, z)?.kind === k) return k + '@8'; m -= LIQ[k].drop; return m > 0 ? k + '@' + m : 'air'; };
    const hole = (x, y, z, k) => !solidFloor(x, y - 1, z), dist = (x, y, z, k, n, no) => { let m = 1000; for (const [a, , c] of SIDE) { if (a === no[0] && c === no[2]) continue; if (!open(x + a, y, z + c)) continue; if (hole(x + a, y, z + c, k)) return n; if (n < LIQ[k].find) m = Math.min(m, dist(x + a, y, z + c, k, n + 1, [-a, 0, -c])); } return m; };
    const into = (x, y, z, n, k) => { const q = f(x, y, z), o = fluidOf(n); if (!o || !open(x, y, z)) return; if (q && q.kind !== k) { if (k === 'lava') { put(x, y, z, 'stone'); (this.fizz ??= []).push({ t: now / 20, p: [x, y, z] }); } return; } if (!q) put(x, y, z, n); };
    const step = (x, y, z) => {
      let q = f(x, y, z); if (!q) return; const k = q.kind; if (!q.src) { const n = fresh(x, y, z, k), i = this.i(x, y, z); if (n !== this.names[this.b[i]]) { put(x, y, z, n); q = f(x, y, z); if (!q) return; } }
      if (open(x, y - 1, z) && f(x, y - 1, z)?.kind !== k) { into(x, y - 1, z, k + '@8', k); if (SIDE.filter(([a, , c]) => { const s = f(x + a, y, z + c); return s?.kind === k && s.src; }).length < 3) return; } else if (!q.src && !this.solid(x, y - 1, z)) return;
      const amt = q.fall ? 7 : q.amt - LIQ[k].drop; if (amt <= 0) return; let m = 1000, go = []; for (const s of SIDE) { const p = [x + s[0], y, z + s[2]]; if (!open(...p)) continue; const d = hole(...p, k) ? 0 : dist(...p, k, 1, [-s[0], 0, -s[2]]); if (d < m) go = []; if (d <= m) { m = d; go.push(p); } } for (const p of go) into(...p, fresh(...p, k), k);
    };
    acts = acts.map(a => ({ ...a, k: Math.round(a.t * 20) })).sort((a, b) => a.k - b.k); for (now = 0; now <= ticks; now++) { while (acts.length && acts[0].k <= now) { const a = acts.shift(); put(a.x, a.y, a.z, a.n); } const s = Q.get(now); if (s) for (const p of s.values()) step(...p); }
    this.b.set(start); this.ptr = 0; return this.log;
  }
  goto(t, S = 22) { const k = Math.floor(t * 20 + 1e-6), hit = []; while (this.ptr < this.log.length && this.log[this.ptr].t <= k) { const e = this.log[this.ptr++]; this.b[e.i] = e.to; hit.push(e); } while (this.ptr && this.log[this.ptr - 1].t > k) { const e = this.log[--this.ptr]; this.b[e.i] = e.from; hit.push(e); } if (!hit.length) return; this.light(); const s = new Set(), r = hit.some(e => this.of(e.from).emit || this.of(e.to).emit) ? 15 : 1; for (const e of hit) for (const a of [-r, 0, r]) for (const b of [-r, 0, r]) s.add(Math.floor((clamp(e.x + a, this.ox, this.ox + this.sx - 1) - this.ox) / S) + ',' + Math.floor((clamp(e.z + b, this.oz, this.oz + this.sz - 1) - this.oz) / S)); s.forEach(q => this.mesh(...q.split(',').map(Number), S)); }
}

/* ---- day cycle: sky, sun, moon, stars, clouds. Ticks: 1000 morning, 6000 noon, 12500 sunset, 18000 midnight, 23500 sunrise ---- */
const key = (k, t) => { const n = k.length; for (let i = 0; i < n; i++) { const a = k[i], b = k[(i + 1) % n], d = (b[0] - a[0] + 24000) % 24000, e = (t - a[0] + 24000) % 24000; if (e < d || (!e && !d)) { const f = e / d; return Array.isArray(a[1]) ? a[1].map((v, j) => lerp(v, b[1][j], f)) : lerp(a[1], b[1], f); } } return k[0][1]; }, rgb = h => h.match(/\w\w/g).map(v => parseInt(v, 16) / 255);
const HALF = [133, 11867, 13670, 22330], band = (h, d, n) => h.map((t, i) => [t, i < 2 ? d : n]), K = { fog: band(HALF, [1, 1, 1], rgb('0f0f16')), sky: band(HALF, [1, 1, 1], [0, 0, 0]), cloud: band(HALF, [1, 1, 1], rgb('191926')), sc: band([730, 11270, 13140, 22860], [1, 1, 1], rgb('7a7aff')), sf: band([730, 11270, 13140, 22860], 1, .24), star: [[92, .037], [627, 0], [11373, 0], [11732, .016], [11959, .044], [12399, .143], [12729, .258], [13228, .5], [22772, .5], [23032, .364], [23356, .225], [23758, .101]],
  glow: ['71 5fefa333', '310 29f5ba33', '565 06fbd433', '730 00ffe533', '11270 00ffe533', '11397 04fcd833', '11522 0ff9cb33', '11690 29f5ba33', '11929 5fefa333', '12243 b1e78733', '12358 cce47e33', '12512 e9e07233', '12613 f6dd6b33', '12732 feda6333', '12841 fed75c33', '13035 ecd25133', '13252 c1cc4733', '13775 36be3733', '13888 1fbb3533', '14039 09b73333', '14192 00b33333', '21807 00b23333', '21961 09b73333', '22112 1fbb3533', '22225 36be3733', '22748 c1cc4733', '22965 ecd25133', '23159 fed75c33', '23272 feda6333', '23488 e9e07233', '23642 cce47e33', '23757 b1e78733'].map(s => s.split(' ')).map(([t, c]) => [+t, rgb(c)]) };
const bez = x => { let u = x; const f = (a, b, u) => 3 * a * u * (1 - u) ** 2 + 3 * b * u * u * (1 - u) + u ** 3; for (let i = 0; i < 12; i++) { const d = (f(.362, .638, u + 1e-4) - f(.362, .638, u)) / 1e-4; u = clamp(u - (f(.362, .638, u) - x) / d); } return f(.241, .759, u); };
export async function skyCycle(scene) {
  const hold = new THREE.Group(), base = await daySky(hold, V(0, 1, 0)), [dome, sun, clouds] = hold.children; scene.add(dome, sun, clouds); sun.scale.setScalar(2); // 60 wide at 100 away in the game, 200 here
  const mt = await texture('environment/celestial/moon/full_moon'), moon = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshBasicMaterial({ map: mt, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: true, fog: false })); moon.renderOrder = -9; sun.material.depthTest = true;
  const r = rng(10842), p = [], ix = []; for (let i = 0; i < 1500; i++) { const v = V(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1), s = (.15 + r() * .1) * 2, a = r() * Math.PI * 2, d = v.lengthSq(); if (d > 1 || d < .01) continue; v.normalize(); const e = V(0, 1, 0).cross(v).normalize(), f = v.clone().cross(e), b = p.length / 3; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const X = (x * Math.cos(a) - y * Math.sin(a)) * s, Y = (x * Math.sin(a) + y * Math.cos(a)) * s; p.push(v.x * 200 + e.x * X + f.x * Y, v.y * 200 + e.y * X + f.y * Y, v.z * 200 + e.z * X + f.z * Y); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); sg.setIndex(ix); const stars = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: true, fog: false, side: THREE.DoubleSide })); stars.renderOrder = -9.5; stars.frustumCulled = false; scene.add(moon, stars);
  // the coloured half disc around a rising or setting sun
  // the sunset glow: the game's fan of 16 triangles, cut into small pieces; each piece knows its middle (mid), so pieces beside or behind a view are left out. Without that they show up as loose orange triangles in 360.
  const fp = [], fc = [], fm = [], N = 32, M = 4, rim = i => { const a = i / 16 * Math.PI * 2; return [Math.sin(a) * 240, Math.cos(a) * 240, -Math.cos(a) * 80]; }, at = (i, q) => { const u = Math.floor(i / M), e = rim(u), h = rim(u + 1), k = i / M - u; return [0, 1, 2].map(n => { const v = e[n] + (h[n] - e[n]) * k, c = n === 1 ? 200 : 0; return c + (v - c) * q; }); };
  for (let i = 0; i < 16 * M; i++) for (let r = 0; r < N; r++) for (const T of [[[i, r], [i, r + 1], [i + 1, r + 1]], [[i, r], [i + 1, r + 1], [i + 1, r]]]) { if (!r && T[2][1] === r) continue; const v = T.map(([a, b]) => at(a, b / N)), c = [0, 1, 2].map(n => (v[0][n] + v[1][n] + v[2][n]) / 3); v.forEach((p, n) => { fp.push(...p); fc.push(1, 1, 1, 1 - T[n][1] / N); fm.push(...c); }); }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setAttribute('color', new THREE.Float32BufferAttribute(fc, 4)); fg.setAttribute('mid', new THREE.Float32BufferAttribute(fm, 3)); const fan = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, depthTest: true, fog: false, side: THREE.DoubleSide })); fan.material.onBeforeCompile = q => { q.vertexShader = 'attribute vec3 mid;\n' + q.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n gl_Position.z = gl_Position.w * .9995; if ((projectionMatrix * modelViewMatrix * vec4(mid, 1.)).w < 30.) gl_Position = vec4(0., 0., 2., 1.);'); }; /* always behind the land, also right under the viewer */ fan.renderOrder = -9.8; fan.frustumCulled = false; scene.add(fan);
  const S = hex(DAY.sky), F = hex(DAY.fog), last = {}; const f = (cam, t, tick) => {
    tick = ((tick % 24000) + 24000) % 24000; const a = bez(((tick - 6000 + 24000) % 24000) / 24000) * Math.PI * 2, k = n => key(K[n], tick), sk = k('sky'), fo = k('fog'), gl = k('glow'), W = cam.getWorldDirection(V()), toward = gl[0] > 0 ? clamp((Math.sin(a) > 0 ? -1 : 1) * W.x) * gl[0] : 0; // alpha first: aarrggbb
    ENV.sky.setRGB(S.r * sk[0], S.g * sk[1], S.b * sk[2]); ENV.fog.setRGB(F.r * fo[0], F.g * fo[1], F.b * fo[2]).lerp(new THREE.Color(gl[1], gl[2], gl[3]), toward); LM.sf.value = k('sf'); LM.sc.value.set(...k('sc')); const st = k('star');
    base(cam, t); const dir = V(-Math.sin(a), Math.cos(a), 0); for (const [o, d] of [[sun, dir], [moon, dir.clone().negate()]]) { o.position.copy(cam.position).addScaledVector(d, 200); o.up.set(0, 0, 1); o.lookAt(cam.position); } stars.position.copy(cam.position); stars.rotation.z = a; stars.material.color.setScalar(st * 1); stars.visible = st > .001; clouds.material.color.setRGB(...k('cloud'));
    fan.visible = gl[0] > .001; fan.position.copy(cam.position); fan.rotation.set(0, 0, 0); fan.matrixAutoUpdate = false; fan.matrix.makeTranslation(...cam.position.toArray()).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).multiply(new THREE.Matrix4().makeRotationZ((Math.sin(a) > 0 ? 90 : -90) * R)).multiply(new THREE.Matrix4().makeScale(1, 1, Math.max(.001, gl[0]))); fan.material.color.setRGB(gl[1], gl[2], gl[3]); fan.material.opacity = gl[0];
  }; f.moon = moon; f.sun = sun; return f;
}
/** What the camera sees with its head in water or lava. Call every frame before drawing; returns 'water', 'lava' or null. */
export function eyeIn(w, cam) { const p = cam.position.toArray(), b = p.map(Math.floor), q = w.at(...b).f, k = q && p[1] - b[1] < w.height(...b, q.kind) ? q.kind : null; if (k === 'water') { const c = lightColor(...w.lv(...b)), m = Math.max(...c); ENV.fog.setRGB(.06 * m + .01, .17 * m + .01, .42 * m + .05); FOG.fn.value = -8; FOG.ff.value = 44; } else if (k === 'lava') { ENV.fog.setRGB(.6, .1, 0); FOG.fn.value = .25; FOG.ff.value = 1; } else { FOG.fn.value = ENV.near; FOG.ff.value = ENV.far; } return k; }

/* ---- small living things in the scenery ---- */
const FLOOR = { torch: [.5, .7, .5] }, OFF = { west: [.77, .92, .5], east: [.23, .92, .5], north: [.5, .92, .77], south: [.5, .92, .23] };
/** Flames and smoke on torches, sparks and smoke on lava. list: [{ x, y, z, n, from? }] (from: second it was placed) */
export function embers(parts, list, t0, t1, tag = {}, seed = 9) {
  const r = rng(seed); for (const o of list) for (let t = Math.max(t0, o.from ?? t0); t < Math.min(t1, o.to ?? t1); t += .05) {
    if (o.n.startsWith('lava')) { if (r() < .012) { const life = 16 / (r() * .8 + .2), v = [(r() - .5) * .1, .2 + r() * .1, (r() - .5) * .1]; parts.add({ ...tag, t, life: Math.min(life, 40), p: [o.x + r(), o.y + .95, o.z + r()], v, g: .75, drag: .999, tex: ['particle/lava'], size: .16 + r() * .2, shrink: 1 }); } continue; }
    if (r() > .14) continue; const f = o.n.match(/facing=(\w+)/)?.[1], k = f ? OFF[f] : FLOOR.torch, p = [o.x + k[0], o.y + k[1], o.z + k[2]]; parts.add({ ...tag, t, life: Math.min(40, 8 / (r() * .8 + .2) + 4), p, v: [0, 0, 0], g: 0, tex: ['particle/flame'], size: .2 + r() * .14, shrink: 1 }); const c = Math.floor(r() * 70).toString(16).padStart(2, '0'); parts.add({ ...tag, t, life: Math.min(34, 8 / (r() * .8 + .2)), p, v: [(r() - .5) * .01, .012, (r() - .5) * .01], g: -.1, drag: .96, tex: [7, 6, 5, 4, 3, 2, 1, 0].map(i => 'particle/generic_' + i), size: .13 + r() * .1, color: '#' + c + c + c });
  }
}
/** The material of a block picture by its name, such as 'block/campfire_fire|2', so a scene can animate it. */
export const matOf = k => mats[k];
