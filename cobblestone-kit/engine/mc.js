// Real-Minecraft renderer: reads block models, blockstates and textures straight from the game files.
import * as THREE from 'three';
THREE.ColorManagement.enabled = false;
const A = '/x/assets/minecraft/';
export const R = Math.PI / 180, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
export const wrap = d => ((d + 180) % 360 + 360) % 360 - 180;
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const hash = (x, y, z, k = 0) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(k, 974711); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const short = s => s.replace('minecraft:', '');

/* ---- assets ---- */
const jc = {}, ic = {};
export const json = p => jc[p] ??= fetch(A + p + '.json').then(r => r.json());
export const image = p => ic[p] ??= new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('missing texture ' + p)); i.src = p.startsWith('/') ? p : A + 'textures/' + p + '.png'; });
/** Use a picture made in code under a texture name, such as a coloured potion. */
export const provide = (p, i) => { ic[p] = Promise.resolve(i); };
/** Smaller versions of see-through textures for distance, made the way the game's texture settings ask for: the share of filled pixels
 *  stays the same at every size, and leaves ("dark_cutout") let their gaps darken them, so far trees look full and dark instead of thin. */
function cutoutMips(im, dark) {
  let n = im.width, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); let d = new Uint8Array(x.getImageData(0, 0, n, n).data), full = 0; for (let i = 3; i < d.length; i += 4) full += d[i] > 127; if (full === n * n) return null;
  const share = full / (n * n), out = [{ data: d, width: n, height: n }], L = v => (v / 255) ** 2.2; let f = Float32Array.from(d, (v, i) => i % 4 === 3 ? (v > 127 ? 1 : 0) : L(v));
  while (n > 1) { const m = n / 2, g = new Float32Array(m * m * 4); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const o = (j * m + i) * 4; let a = 0; for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const q = ((j * 2 + v) * n + i * 2 + u) * 4, w = f[q + 3]; a += w; for (let k = 0; k < 3; k++) g[o + k] += f[q + k] * (w || 1e-4); } for (let k = 0; k < 3; k++) g[o + k] /= Math.max(a, 4e-4) * (dark && a ? 1 + (1 - a / 4) * .8 : 1); g[o + 3] = a / 4; }
    n = m; f = g; const al = [...Array(n * n).keys()].map(i => g[i * 4 + 3]).sort((a, b) => b - a), cut = Math.max(1e-3, al[clamp(Math.round(share * n * n) - 1, 0, n * n - 1)]); d = new Uint8Array(n * n * 4); for (let i = 0; i < d.length; i++) d[i] = i % 4 === 3 ? clamp(g[i] / cut * .55) * 255 : Math.round(clamp(g[i]) ** (1 / 2.2) * 255); out.push({ data: d, width: n, height: n }); }
  const t = new THREE.DataTexture(out[0].data, out[0].width, out[0].height, THREE.RGBAFormat); t.mipmaps = out; t.generateMipmaps = false; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.anisotropy = 4; t.flipY = false; t.needsUpdate = true; return t;
}
export async function texture(p, mip = false) {
  let i = await image(p); if (p.startsWith('block/') && i.height > i.width) { const c = document.createElement('canvas'); c.width = c.height = i.width; c.getContext('2d').drawImage(i, 0, 0); i = c; }
  if (mip) { const c = cutoutMips(i, p.endsWith('_leaves')); if (c) return c; }
  const t = new THREE.Texture(i); t.magFilter = THREE.NearestFilter; t.minFilter = mip ? THREE.NearestMipmapLinearFilter : THREE.NearestFilter; t.generateMipmaps = mip; if (mip) t.anisotropy = 4; t.flipY = false; t.needsUpdate = true; return t;
}
async function model(name) { // resolves the parent chain
  let m = await json('models/' + short(name)), out = { textures: {}, display: {}, ...m }; out.textures = { ...m.textures }; out.display = { ...m.display };
  while (m.parent && !m.parent.includes('builtin') && m.parent !== 'item/generated' && m.parent !== 'minecraft:item/generated') { m = await json('models/' + short(m.parent)); out.elements ??= m.elements; if (out.ambientocclusion === undefined) out.ambientocclusion = m.ambientocclusion; out.textures = { ...m.textures, ...out.textures }; out.display = { ...m.display, ...out.display }; }
  return out;
}
const DIR = { down: [0, -1, 0], up: [0, 1, 0], north: [0, 0, -1], south: [0, 0, 1], west: [-1, 0, 0], east: [1, 0, 0] };
// corners in order: top-left, bottom-left, bottom-right, top-right as seen from outside
const CORN = { up: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], down: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]], north: [[1, 1, 0], [1, 0, 0], [0, 0, 0], [0, 1, 0]], south: [[0, 1, 1], [0, 0, 1], [1, 0, 1], [1, 1, 1]], west: [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]], east: [[1, 1, 1], [1, 0, 1], [1, 0, 0], [1, 1, 0]] };
const defUV = (f, a, b) => ({ up: [a[0], a[2], b[0], b[2]], down: [a[0], 16 - b[2], b[0], 16 - a[2]], north: [16 - b[0], 16 - b[1], 16 - a[0], 16 - a[1]], south: [a[0], 16 - b[1], b[0], 16 - a[1]], west: [a[2], 16 - b[1], b[2], 16 - a[1]], east: [16 - b[2], 16 - b[1], 16 - a[2], 16 - a[1]] })[f];
const v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
export async function bake(name, rx = 0, ry = 0) { // -> quads {p[4][3], uv[4][2], tex, tint, n, cull}
  const m = await model(name), quads = [], res = t => { t = typeof t === 'object' ? t.sprite : t; while (t.startsWith('#')) { t = m.textures[t.slice(1)]; t = typeof t === 'object' ? t.sprite : t; } return short(t); };
  const rot = new THREE.Matrix4().makeRotationY(-ry * R).multiply(new THREE.Matrix4().makeRotationX(-rx * R)), turn = v => { v4.set(...v).applyMatrix4(rot); return [v4.x, v4.y, v4.z].map(k => Math.round(k * 1e5) / 1e5); };
  for (const e of m.elements || []) for (const f in e.faces) {
    const q = e.faces[f], uv = q.uv || defUV(f, e.from, e.to); let p = CORN[f].map(c => c.map((k, i) => (k ? e.to[i] : e.from[i]) / 16)), n = DIR[f];
    if (e.rotation) { const o = e.rotation.origin.map(k => k / 16), ax = e.rotation.axis || 'y', a = (e.rotation.angle ?? 0) * R, M = ax === 'x' ? new THREE.Matrix4().makeRotationX(a) : ax === 'y' ? new THREE.Matrix4().makeRotationY(a) : new THREE.Matrix4().makeRotationZ(a), s = e.rotation.rescale ? 1 / Math.cos(a) : 1; p = p.map(c => { v3.set(c[0] - o[0], c[1] - o[1], c[2] - o[2]).applyMatrix4(M); const k = [v3.x, v3.y, v3.z]; return k.map((v, i) => 'xyz'[i] === ax ? v + o[i] : v * s + o[i]); }); v3.set(...n).applyMatrix4(M); n = [v3.x, v3.y, v3.z]; }
    let u = [[uv[0], uv[1]], [uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]]].map(k => [k[0] / 16, k[1] / 16]); for (let i = 0; i < (q.rotation || 0) / 90; i++) u = [u[1], u[2], u[3], u[0]];
    if (rx || ry) { p = p.map(c => turn([c[0] - .5, c[1] - .5, c[2] - .5]).map(k => k + .5)); n = turn(n); }
    quads.push({ p, uv: u, tex: res(q.texture), tint: q.tintindex !== undefined, n, cull: q.cullface ? (rx || ry ? turn(DIR[q.cullface]) : DIR[q.cullface]) : null, flat: e.shade === false || !!e.shade_direction_override });
  }
  quads.full = (m.elements || []).some(e => e.from.every(v => v === 0) && e.to.every(v => v === 16)); quads.ao = m.ambientocclusion !== false; quads.display = m.display; return quads;
}
export const shadeN = n => Math.abs(n[1]) > .7 ? (n[1] > 0 ? 1 : .5) : Math.abs(n[2]) > .7 ? .8 : .6;

/* ---- materials ---- */
export const ENV = { sky: new THREE.Color('#78A7FF'), fog: new THREE.Color('#C0D8FF'), near: 62, far: 86 };
const worldMats = {};
async function worldMat(tex, kind) { return worldMats[tex] ??= new THREE.MeshBasicMaterial({ map: await texture(tex, true), vertexColors: true, alphaTest: kind === 'water' ? 0 : .5, transparent: kind === 'water', opacity: 1, side: kind === 'plant' || kind === 'water' ? THREE.DoubleSide : THREE.FrontSide, depthWrite: kind !== 'water' }); }
const entMats = [];
export function entityMat(map, o = {}) { // vanilla two-light entity shading
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: map }, light: { value: 1 }, lc: { value: new THREE.Vector3(1, 1, 1) }, glow: { value: o.glow ? 1 : 0 }, over: { value: new THREE.Vector4(1, 0, 0, 0) }, fc: { value: ENV.fog }, fn: { value: ENV.near }, ff: { value: ENV.far }, vc: { value: o.vertex ? 1 : 0 }, vr: { value: new THREE.Matrix3() } },
    vertexShader: `attribute vec3 col; varying vec2 vu; varying float s; varying float d; varying vec3 c; uniform mat3 vr; void main(){ vu=uv; c=col; vec3 n=normalize(vr*mat3(modelMatrix)*normal); vec3 a=normalize(vec3(.2,1.,-.7)), b=normalize(vec3(-.2,1.,.7)); s=min(1.,.4+.6*(max(0.,dot(n,a))+max(0.,dot(n,b)))); vec4 p=modelViewMatrix*vec4(position,1.); d=length(p.xyz); gl_Position=projectionMatrix*p; }`,
    fragmentShader: `uniform sampler2D map; uniform float light,fn,ff,vc,glow; uniform vec3 lc; uniform vec4 over; uniform vec3 fc; varying vec2 vu; varying float s,d; varying vec3 c; void main(){ vec4 t=vc>.5?vec4(c,1.):texture2D(map,vu); if(t.a<.1) discard; vec3 k=glow>.5?t.rgb:t.rgb*s*light; k=mix(k,over.rgb,over.a); if(glow<.5) k*=lc; k=mix(k,fc,smoothstep(fn,ff,d)); gl_FragColor=vec4(k,1.); }` });
  entMats.push(m); return m;
}

/* ---- world ---- */
export const SOLID = new Set(['grass_block', 'dirt', 'stone', 'oak_log', 'birch_log', 'oak_leaves', 'birch_leaves', 'oak_planks', 'sand', 'cobblestone', 'iron_ore', 'coal_ore', 'andesite']);
export const TINT = { grass_block: '#91BD59', short_grass: '#91BD59', tall_grass_bottom: '#91BD59', tall_grass_top: '#91BD59', oak_leaves: '#77AB2F', birch_leaves: '#80A755' }, PLANT = new Set(['short_grass', 'tall_grass_bottom', 'tall_grass_top', 'dandelion', 'poppy', 'cornflower', 'oxeye_daisy', 'azure_bluet']);
export class World {
  constructor(sx, sy, sz, ox, oy, oz) { Object.assign(this, { sx, sy, sz, ox, oy, oz }); this.b = new Uint8Array(sx * sy * sz); this.l = new Uint8Array(sx * sy * sz).fill(15); this.names = ['air']; this.group = new THREE.Group(); this.chunks = new Map(); this.baked = {}; }
  i(x, y, z) { x -= this.ox; y -= this.oy; z -= this.oz; return x < 0 || y < 0 || z < 0 || x >= this.sx || y >= this.sy || z >= this.sz ? -1 : (y * this.sz + z) * this.sx + x; }
  get(x, y, z) { const i = this.i(x, y, z); return i < 0 ? (y < 0 ? 'stone' : 'air') : this.names[this.b[i]]; }
  set(x, y, z, n) { const i = this.i(x, y, z); if (i < 0) return; let k = this.names.indexOf(n); if (k < 0) k = this.names.push(n) - 1; this.b[i] = k; }
  solid(x, y, z) { return SOLID.has(this.get(x, y, z)); }
  opaque(x, y, z) { const n = this.get(x, y, z); return SOLID.has(n) && !n.endsWith('leaves'); }
  light() { // sky light flood fill, like the game
    const { sx, sy, sz, b, l, names } = this, cost = names.map(n => n === 'air' || PLANT.has(n) ? 0 : n.endsWith('leaves') || n === 'water' ? 1 : 15); l.fill(0); let q = [];
    for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) { let v = 15; for (let y = sy - 1; y >= 0; y--) { const i = (y * sz + z) * sx + x; v = Math.max(0, v - cost[b[i]]); if (!v) break; l[i] = v; q.push(i); } }
    const st = [1, -1, sx, -sx, sx * sz, -sx * sz]; for (let h = 0; h < q.length; h++) { const i = q[h], v = l[i]; if (v < 2) continue; const x = i % sx; for (let k = 0; k < 6; k++) { if ((k === 0 && x === sx - 1) || (k === 1 && !x)) continue; const j = i + st[k]; if (j < 0 || j >= l.length) continue; const c = Math.max(1, cost[b[j]]); if (v - c > l[j]) { l[j] = v - c; q.push(j); } } }
  }
  bright(x, y, z) { const i = this.i(x, y, z), f = (i < 0 ? 15 : this.l[i]) / 15, b = f / (4 - 3 * f); return lerp(b, 1 - (1 - b) ** 4, .5) * .96 + .04; }
  async prepare() { for (const n of this.names) if (n !== 'air' && n !== 'water' && !this.baked[n]) { this.baked[n] = n === 'grass_block' ? await Promise.all([0, 90, 180, 270].map(r => bake('block/' + n, 0, r))) : [await bake('block/' + n)]; for (const q of this.baked[n].flat()) await worldMat(q.tex, PLANT.has(n) ? 'plant' : ''); } this.water = await worldMat('block/water_still', 'water'); }
  mesh(cx, cz, S = 22) {
    const key = cx + ',' + cz, old = this.chunks.get(key); if (old) { this.group.remove(old); old.children.forEach(m => m.geometry.dispose()); }
    const G = {}, g = new THREE.Group(), tint = {}; for (const k in TINT) { const c = new THREE.Color(TINT[k]); tint[k] = [c.r, c.g, c.b]; }
    const push = (tex, p, uv, col) => { const a = G[tex] ??= { p: [], u: [], c: [], i: [] }, b = a.p.length / 3; for (let k = 0; k < 4; k++) { a.p.push(...p[k]); a.u.push(...uv[k]); a.c.push(...col[k]); } const lum = col.map(c => c[1]); lum[0] + lum[2] > lum[1] + lum[3] ? a.i.push(b, b + 1, b + 2, b, b + 2, b + 3) : a.i.push(b + 1, b + 2, b + 3, b + 1, b + 3, b); };
    for (let z = this.oz + cz * S; z < Math.min(this.oz + this.sz, this.oz + cz * S + S); z++) for (let x = this.ox + cx * S; x < Math.min(this.ox + this.sx, this.ox + cx * S + S); x++) for (let y = this.oy; y < this.oy + this.sy; y++) {
      const n = this.get(x, y, z); if (n === 'air') continue;
      if (n === 'water') { if (this.get(x, y + 1, z) === 'air') { const h = y + 8 / 9, c = [.247 * 1, .463, .894, .72]; push('water', [[x, h, z], [x, h, z + 1], [x + 1, h, z + 1], [x + 1, h, z]], [[0, 0], [0, 1], [1, 1], [1, 0]], [c, c, c, c]); } continue; }
      const set = this.baked[n], quads = set[Math.floor(hash(x, y, z) * set.length)], plant = PLANT.has(n), dx = plant ? (hash(x, 0, z, 1) - .5) * .5 : 0, dz = plant ? (hash(x, 0, z, 2) - .5) * .5 : 0, tc = tint[n];
      for (const q of quads) {
        const c = q.cull; if (c) { const a = this.get(x + c[0], y + c[1], z + c[2]); if (SOLID.has(a) && !(a.endsWith('leaves'))) continue; /* leaves never hide each other's faces: that is what fills a tree up */ }
        const sh = q.flat || plant ? 1 : shadeN(q.n), cols = q.p.map(v => {
          let b; if (plant || !quads.ao || !c) b = this.bright(x, y, z); else {
            const ax = Math.abs(c[0]) > .5 ? 0 : Math.abs(c[1]) > .5 ? 1 : 2, o = [0, 1, 2].filter(k => k !== ax), P = [x + c[0], y + c[1], z + c[2]], d = o.map(k => v[k] > .5 ? 1 : -1), at = (i, j) => { const w = [...P]; w[o[0]] += i; w[o[1]] += j; return w; };
            const a1 = at(d[0], 0), a2 = at(0, d[1]), s1 = this.solid(...a1), s2 = this.solid(...a2), a3 = s1 && s2 ? a1 : at(d[0], d[1]), s3 = this.solid(...a3), ao = (1 + (s1 ? .2 : 1) + (s2 ? .2 : 1) + (s3 ? .2 : 1)) / 4, b0 = this.bright(...P), bl = [[a1, s1], [a2, s2], [a3, s3]].reduce((t, [w, s]) => t + (s && this.opaque(...w) ? b0 : this.bright(...w)), b0) / 4; b = ao * bl;
          }
          b *= sh; return tc && q.tint ? [b * tc[0], b * tc[1], b * tc[2]] : [b, b, b];
        });
        push(q.tex, q.p.map(v => [v[0] + x + dx, v[1] + y, v[2] + z + dz]), q.uv, cols);
      }
    }
    for (const t in G) { const a = G[t], b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(a.p, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(a.u, 2)); b.setAttribute('color', new THREE.Float32BufferAttribute(a.c, t === 'water' ? 4 : 3)); b.setIndex(a.i); const m = new THREE.Mesh(b, t === 'water' ? this.water : worldMats[t]); if (t.endsWith('overlay')) m.renderOrder = 1; if (t === 'water') m.renderOrder = 3; g.add(m); }
    if (worldMats['block/grass_block_side_overlay']) Object.assign(worldMats['block/grass_block_side_overlay'], { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    this.chunks.set(key, g); this.group.add(g);
  }
  build(S = 22) { for (let c = 0; c * S < this.sx; c++) for (let d = 0; d * S < this.sz; d++) this.mesh(c, d, S); }
  touch(x, z, S = 22) { const s = new Set(); for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) s.add(Math.floor((x + a - this.ox) / S) + ',' + Math.floor((z + b - this.oz) / S)); s.forEach(k => this.mesh(...k.split(',').map(Number), S)); }
}
export function tree(w, x, y, z, r, kind = 'oak') {
  const h = kind === 'oak' ? 4 + Math.floor(r() * 3) : 5 + Math.floor(r() * 3), L = kind + '_leaves', put = (a, b, c) => w.get(a, b, c) === 'air' && w.set(a, b, c, L);
  for (let dy = h - 3; dy <= h; dy++) { const k = dy - h, rad = 1 - Math.trunc(k / 2); for (let a = -rad; a <= rad; a++) for (let c = -rad; c <= rad; c++) if (Math.abs(a) !== rad || Math.abs(c) !== rad || (r() > .5 && k !== 0)) put(x + a, y + dy, z + c); }
  for (let i = 0; i < h; i++) w.set(x, y + i, z, kind + '_log'); w.set(x, y - 1, z, 'dirt');
}

/* ---- sky ---- */
export async function sky(scene, sunDir) {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { a: { value: ENV.sky }, b: { value: ENV.fog } }, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform vec3 a,b; varying vec3 d; void main(){ gl_FragColor=vec4(mix(b,a,smoothstep(-.02,.42,normalize(d).y)),1.); }' })); dome.renderOrder = -10; dome.frustumCulled = false;
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ map: await texture('environment/celestial/sun'), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, fog: false })); sun.position.copy(sunDir).multiplyScalar(200); sun.lookAt(0, 0, 0); sun.renderOrder = -9;
  const im = await image('environment/clouds'), c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const D = x.getImageData(0, 0, 256, 256).data, on = (i, j) => D[(((j & 255) * 256) + (i & 255)) * 4 + 3] > 10, p = [], col = [], idx = [], N = 26;
  const cl = new THREE.Color(), quad = (v, s, dist) => { const b = p.length / 3; v.forEach(k => p.push(...k)); cl.setRGB(s, s, s).lerp(ENV.sky, .18).lerp(ENV.fog, clamp((dist - 130) / 170)); for (let i = 0; i < 4; i++) col.push(cl.r, cl.g, cl.b); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  for (let i = -N; i < N; i++) for (let j = -N; j < N; j++) { if (!on(i + 40, j + 90)) continue; const a = i * 12, b = j * 12, y = 95, h = 4, d = Math.hypot(a, b); quad([[a, y, b], [a + 12, y, b], [a + 12, y, b + 12], [a, y, b + 12]], .7, d); if (!on(i + 41, j + 90)) quad([[a + 12, y, b], [a + 12, y + h, b], [a + 12, y + h, b + 12], [a + 12, y, b + 12]], .9, d); if (!on(i + 39, j + 90)) quad([[a, y, b], [a, y + h, b], [a, y + h, b + 12], [a, y, b + 12]], .9, d); if (!on(i + 40, j + 91)) quad([[a, y, b + 12], [a, y + h, b + 12], [a + 12, y + h, b + 12], [a + 12, y, b + 12]], .8, d); if (!on(i + 40, j + 89)) quad([[a, y, b], [a, y + h, b], [a + 12, y + h, b], [a + 12, y, b]], .8, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); const clouds = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false })); clouds.renderOrder = -5; clouds.frustumCulled = false;
  scene.add(dome, sun, clouds); const sp = sun.position.clone(); return (cam, t) => { dome.position.copy(cam.position); sun.position.copy(cam.position).add(sp); clouds.position.x = -t * .6; };
}

/* ---- entities, in the game's own model space (y down, pixels) ---- */
function cube(g, x, y, z, w, h, d, u, v, inf, TW, TH, mir) {
  const X = mir ? [x + w + inf, x - inf] : [x - inf, x + w + inf], Y = [y - inf, y + h + inf], Z = [z - inf, z + d + inf];
  const F = [ // corners tl,bl,br,tr ; uv rect ; normal
    [[[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], u + d, v + d, w, h, [0, 0, -1]], [[[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]], u + 2 * d + w, v + d, w, h, [0, 0, 1]],
    [[[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]], u, v + d, d, h, [-1, 0, 0]], [[[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], u + d + w, v + d, d, h, [1, 0, 0]],
    [[[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]], u + d, v, w, d, [0, -1, 0]], [[[0, 1, 1], [0, 1, 0], [1, 1, 0], [1, 1, 1]], u + d + w, v, w, d, [0, 1, 0]]];
  for (const [c, a, b, fw, fh, n] of F) { const s = g.p.length / 3; c.forEach(k => { g.p.push(X[k[0]] / 16, Y[k[1]] / 16, Z[k[2]] / 16); g.n.push(mir ? -n[0] : n[0], n[1], n[2]); }); g.u.push(a / TW, b / TH, a / TW, (b + fh) / TH, (a + fw) / TW, (b + fh) / TH, (a + fw) / TW, b / TH); g.i.push(s, s + 1, s + 2, s, s + 2, s + 3); }
}
export function part(root, mat, piv, boxes, TW = 64, TH = 64) { const g = { p: [], n: [], u: [], i: [] }; for (const b of boxes) cube(g, ...b.slice(0, 8), b[8] || 0, TW, TH, b[9]); const o = new THREE.Group(), q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2)); q.setAttribute('col', new THREE.Float32BufferAttribute(new Array(g.p.length).fill(1), 3)); q.setIndex(g.i); o.add(new THREE.Mesh(q, mat)); o.position.set(piv[0] / 16, piv[1] / 16, piv[2] / 16); o.rotation.order = 'ZYX'; o.userData.y = piv[1]; root.add(o); return o; }
export class Entity {
  constructor(map, scale) { this.mat = entityMat(map); this.root = new THREE.Group(); this.flip = new THREE.Group(); this.death = new THREE.Group(); this.m = new THREE.Group(); this.root.add(this.death); this.death.add(this.flip); this.flip.add(this.m); this.flip.scale.set(-scale, -scale, scale); this.m.position.y = -1.501; this.scale = scale; }
  place(p, yaw, light, hurt) { this.root.position.set(...p); this.root.rotation.y = (180 - yaw) * R; this.mat.uniforms.light.value = light; this.mat.uniforms.over.value.set(1, 0, 0, hurt ? .3 : 0); }
}
export class Player extends Entity {
  constructor(map) { super(map, .9375); const P = (p, ...b) => part(this.m, this.mat, p, b); this.head = P([0, 0, 0], [-4, -8, -4, 8, 8, 8, 0, 0, 0], [-4, -8, -4, 8, 8, 8, 32, 0, .5]); this.body = P([0, 0, 0], [-4, 0, -2, 8, 12, 4, 16, 16, 0], [-4, 0, -2, 8, 12, 4, 16, 32, .25]); this.ra = P([-5, 2, 0], [-3, -2, -2, 4, 12, 4, 40, 16, 0], [-3, -2, -2, 4, 12, 4, 40, 32, .25]); this.la = P([5, 2, 0], [-1, -2, -2, 4, 12, 4, 32, 48, 0], [-1, -2, -2, 4, 12, 4, 48, 48, .25]); this.rl = P([-1.9, 12, 0], [-2, 0, -2, 4, 12, 4, 0, 16, 0], [-2, 0, -2, 4, 12, 4, 0, 32, .25]); this.ll = P([1.9, 12, 0], [-2, 0, -2, 4, 12, 4, 16, 48, 0], [-2, 0, -2, 4, 12, 4, 0, 48, .25]); this.hand = new THREE.Group(); this.hand.matrixAutoUpdate = false; this.ra.add(this.hand); }
  hold(mesh, disp) { this.hand.clear(); if (!mesh) return; const M = new THREE.Matrix4().makeRotationX(-Math.PI / 2).multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(new THREE.Matrix4().makeTranslation(1 / 16, .125, -.625)).multiply(display(disp.thirdperson_righthand)); this.hand.matrix.copy(M); this.hand.add(mesh); this.held = true; }
  // same formulas the game uses for walking, swinging and breathing
  pose({ pos, speed, age, headYaw, bodyYaw, pitch, swing, crouch }) {
    const h = wrap(headYaw - bodyYaw) * R, k = pos * .6662; this.head.rotation.set(pitch * R, h, 0); this.body.rotation.set(0, 0, 0); for (const l of [this.ra, this.la, this.rl, this.ll]) l.rotation.set(0, 0, 0);
    this.ra.position.set(-5 / 16, 2 / 16, 0); this.la.position.set(5 / 16, 2 / 16, 0); this.ra.rotation.x = Math.cos(k + Math.PI) * speed; this.la.rotation.x = Math.cos(k) * speed; this.rl.rotation.x = Math.cos(k) * 1.4 * speed; this.ll.rotation.x = Math.cos(k + Math.PI) * 1.4 * speed;
    if (this.held) this.ra.rotation.x = this.ra.rotation.x * .5 - Math.PI / 10;
    if (swing > 0) { const b = Math.sin(Math.sqrt(swing) * Math.PI * 2) * .2; this.body.rotation.y = b; this.ra.position.z = Math.sin(b) * 5 / 16; this.ra.position.x = -Math.cos(b) * 5 / 16; this.la.position.z = -Math.sin(b) * 5 / 16; this.la.position.x = Math.cos(b) * 5 / 16; this.ra.rotation.y += b; this.la.rotation.y += b; this.la.rotation.x += b; const f = Math.sin((1 - (1 - swing) ** 4) * Math.PI), g = Math.sin(swing * Math.PI) * -(this.head.rotation.x - .7) * .75; this.ra.rotation.x -= f * 1.2 + g; this.ra.rotation.y += b * 2; this.ra.rotation.z += Math.sin(swing * Math.PI) * -.4; }
    const z = Math.cos(age * .09) * .05 + .05, x = Math.sin(age * .067) * .05; this.ra.rotation.z += z; this.la.rotation.z -= z; this.ra.rotation.x += x; this.la.rotation.x -= x;
  }
}
export class Creeper extends Entity {
  constructor(map) { super(map, 1); const P = (p, b) => part(this.m, this.mat, p, [b], 64, 32); this.head = P([0, 6, 0], [-4, -8, -4, 8, 8, 8, 0, 0, 0]); this.body = P([0, 6, 0], [-4, 0, -2, 8, 12, 4, 16, 16, 0]); const L = [-2, 0, -2, 4, 6, 4, 0, 16, 0]; this.legs = [[-2, 18, 4], [2, 18, 4], [-2, 18, -4], [2, 18, -4]].map(p => P(p, L)); }
  pose({ pos, speed, headYaw, bodyYaw, pitch, swell = 0, death = 0 }) { this.head.rotation.set(pitch * R, wrap(headYaw - bodyYaw) * R, 0); const k = pos * .6662; this.legs.forEach((l, i) => l.rotation.x = Math.cos(k + (i === 1 || i === 2 ? Math.PI : 0)) * 1.4 * speed); const g = swell, f = 1 + Math.sin(g * 100) * g * .01, q = g ** 4, a = (1 + q * .4) * f, b = (1 + q * .1) / f; this.flip.scale.set(-a, -b, a); if (Math.floor(g * 10) % 2 && !death) this.mat.uniforms.over.value.set(1, 1, 1, clamp(g, .5, 1) * .75); this.death.rotation.z = death > 0 ? Math.min(1, Math.sqrt(Math.max(0, death - 1) / 20 * 1.6)) * 90 * R : 0; }
}

/* ---- items ---- */
export function display(d) { const M = new THREE.Matrix4(); if (!d) return M.makeTranslation(-.5, -.5, -.5); const [a, b, c] = d.rotation || [0, 0, 0], t = d.translation || [0, 0, 0], s = d.scale || [1, 1, 1]; return M.makeTranslation(t[0] / 16, t[1] / 16, t[2] / 16).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(a * R, b * R, c * R, 'XYZ'))).scale(new THREE.Vector3(...s)).multiply(new THREE.Matrix4().makeTranslation(-.5, -.5, -.5)); }
export async function flatItem(name) { // extrudes the item texture by one pixel, as the game does
  const im = await image(name === 'torch' || name.startsWith('block/') ? 'block/' + name.replace('block/', '') : 'item/' + name), c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 16, 16, 0, 0, 16, 16); const D = x.getImageData(0, 0, 16, 16).data, on = (i, j) => i >= 0 && j >= 0 && i < 16 && j < 16 && D[(j * 16 + i) * 4 + 3] > 25, g = { p: [], n: [], c: [], i: [] };
  const q = (v, n, k) => { const s = g.p.length / 3; v.forEach(a => { g.p.push(a[0] / 16, a[1] / 16, a[2] / 16); g.n.push(...n); g.c.push(...k); }); g.i.push(s, s + 1, s + 2, s, s + 2, s + 3); };
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { if (!on(i, j)) continue; const o = (j * 16 + i) * 4, k = [D[o] / 255, D[o + 1] / 255, D[o + 2] / 255], a = i, b = i + 1, t = 16 - j, u = 15 - j, f = 8.5, e = 7.5; q([[a, t, f], [a, u, f], [b, u, f], [b, t, f]], [0, 0, 1], k); q([[b, t, e], [b, u, e], [a, u, e], [a, t, e]], [0, 0, -1], k); if (!on(i - 1, j)) q([[a, t, e], [a, u, e], [a, u, f], [a, t, f]], [-1, 0, 0], k); if (!on(i + 1, j)) q([[b, t, f], [b, u, f], [b, u, e], [b, t, e]], [1, 0, 0], k); if (!on(i, j - 1)) q([[a, t, e], [a, t, f], [b, t, f], [b, t, e]], [0, 1, 0], k); if (!on(i, j + 1)) q([[a, u, f], [a, u, e], [b, u, e], [b, u, f]], [0, -1, 0], k); }
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); b.setAttribute('col', new THREE.Float32BufferAttribute(g.c, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(g.p.length / 3 * 2).fill(0), 2)); b.setIndex(g.i); const m = new THREE.Mesh(b, entityMat(null, { vertex: true })); m.userData.display = { ...(await json('models/item/generated')).display, ...(await model('item/' + name.replace('block/', ''))).display }; return m;
}
export const GEN = { ground: { rotation: [0, 0, 0], translation: [0, 2, 0], scale: [.5, .5, .5] } };
export async function blockItem(name) { const q = await bake('block/' + name), g = new THREE.Group(), by = {}; for (const k of q) (by[k.tex] ??= []).push(k); for (const t in by) { const p = [], n = [], u = [], i = []; by[t].forEach(k => { const s = p.length / 3; k.p.forEach((v, j) => { p.push(...v); n.push(...k.n); u.push(...k.uv[j]); }); i.push(s, s + 1, s + 2, s, s + 2, s + 3); }); const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); b.setAttribute('col', new THREE.Float32BufferAttribute(new Array(p.length).fill(1), 3)); b.setIndex(i); g.add(new THREE.Mesh(b, entityMat(await texture(t)))); } g.userData.display = q.display; return g; }

/* ---- physics: the game's 20-ticks-a-second movement ---- */
export class Body {
  constructor(w, p, yaw, o = {}) { Object.assign(this, { w, p: [...p], v: [0, 0, 0], yaw, pitch: 0, body: yaw, ground: true, anim: 0, spd: 0, hw: .3, h: 1.8, speed: .1, swing: 0, bob: 0, dist: 0, lagY: yaw, lagX: 0, equip: 1, fovm: 1 }, o); this.log = []; this.steps = 0; this.events = []; }
  hit(p) { const { hw, h, w } = this, e = 1e-6; for (let x = Math.floor(p[0] - hw + e); x <= Math.floor(p[0] + hw - e); x++) for (let y = Math.floor(p[1] + e); y <= Math.floor(p[1] + h - e); y++) for (let z = Math.floor(p[2] - hw + e); z <= Math.floor(p[2] + hw - e); z++) if (w.solid(x, y, z)) return [x, y, z]; return null; }
  tick(i, t) { // i: {f, s, jump, sprint, crouch, attack}
    const o = [...this.p], v = this.v, y = this.yaw * R, sp = this.speed * (i.sprint ? 1.3 : 1);
    this.jd = i.jump ? Math.max(0, (this.jd || 0) - 1) : 0; if (i.jump && this.ground && !this.jd) { this.jd = 10; v[1] = .42; if (i.sprint) { v[0] -= Math.sin(y) * .2; v[2] += Math.cos(y) * .2; } }
    let f = (i.f || 0) * .98, s = (i.s || 0) * .98; if (i.crouch) { f *= .3; s *= .3; } const m = Math.max(1, Math.hypot(f, s)), fr = this.ground ? .6 * .91 : .91, ac = this.ground ? sp : (i.sprint ? .026 : .02); f = f / m * ac; s = s / m * ac;
    v[0] += s * Math.cos(y) - f * Math.sin(y); v[2] += f * Math.cos(y) + s * Math.sin(y); this.wall = false;
    for (const a of [1, 0, 2]) { const q = [...this.p]; q[a] += v[a]; const h = this.hit(q); if (h) { if (a === 1) { if (v[1] < 0) { if (!this.ground && this.fall > .8) this.events.push([t, 'land']); this.p[1] = h[1] + 1; this.landed = true; } v[1] = 0; } else { this.wall = true; const r = this.hw; this.p[a] = v[a] > 0 ? h[a] - r : h[a] + 1 + r; v[a] = 0; } } else { this.p[a] = q[a]; if (a === 1) this.landed = false; } }
    this.ground = this.landed; this.fall = this.ground ? 0 : Math.max(0, (this.fall || 0) - Math.min(0, v[1])); v[1] = (v[1] - .08) * .98; v[0] *= fr; v[2] *= fr;
    const d = Math.hypot(this.p[0] - o[0], this.p[2] - o[2]); this.spd += (Math.min(d * 4, 1) - this.spd) * .4; this.anim += this.spd; this.dist += d * .6; this.bob += ((this.ground ? Math.min(.1, d) : 0) - this.bob) * .4; if (this.ground && this.dist > this.steps + 1) { this.steps = Math.floor(this.dist); this.events.push([t, 'step']); }
    if (d > .05) { const mv = Math.atan2(-(this.p[0] - o[0]), this.p[2] - o[2]) / R; let k = wrap(mv - this.yaw); if (Math.abs(k) > 95) k = wrap(k + 180); this.body += wrap(this.yaw + k - this.body) * .3; } if (this.swing) this.body += wrap(this.yaw - this.body) * .3; const hb = wrap(this.yaw - this.body); if (Math.abs(hb) > 50) this.body += hb - Math.sign(hb) * 50;
    if (i.mine) { if (!this.digging || this.swing >= 3) { this.swing = 0; this.digging = true; } else this.swing++; } /* holding the button restarts the swing halfway: every 4 ticks */ else if (i.attack) this.swing = 1; else if (this.digging && !this.swing) this.swing = 1; else if (this.swing) this.swing = this.swing >= 6 ? 0 : this.swing + 1; if (!i.mine && this.swing) this.digging = false;
    this.lagX += (this.pitch - this.lagX) * .5; this.lagY += wrap(this.yaw - this.lagY) * .5; if (i.used) this.equip = 0; else this.equip += clamp(1 - this.equip, 0, .4); const fm = i.sprint ? 1.15 : 1; this.fovm += (fm - this.fovm) * .5;
    this.save();
  }
  save() { this.log.push({ p: [...this.p], yaw: this.yaw, pitch: this.pitch, body: this.body, anim: this.anim, spd: this.spd, swing: this.swing / 6, bob: this.bob, dist: this.dist, ground: this.ground, lagX: this.lagX, lagY: this.lagY, equip: this.equip, fovm: this.fovm }); }
  at(t) { const k = clamp(t * 20, 0, this.log.length - 1.001), i = Math.floor(k), f = k - i, a = this.log[i], b = this.log[i + 1], L = n => lerp(a[n], b[n], f), D = n => a[n] + wrap(b[n] - a[n]) * f; return { p: a.p.map((v, j) => lerp(v, b.p[j], f)), yaw: D('yaw'), pitch: L('pitch'), body: D('body'), anim: L('anim'), spd: L('spd'), swing: b.swing < a.swing ? lerp(a.swing, 1, f) % 1 : L('swing'), bob: L('bob'), dist: L('dist'), lagX: L('lagX'), lagY: D('lagY'), equip: L('equip'), fovm: L('fovm'), ground: a.ground, age: t * 20 }; }
}
/** Mouse-like aim: quick move, slight overshoot, small correction. keys: [[t, yaw, pitch, duration]] */
export function mouse(keys, t, seed = 1) { let [, y, p] = keys[0], n = 0; for (let i = 1; i < keys.length; i++) { const [a, ny, np, d = .22] = keys[i]; if (t < a) break; const k = clamp((t - a) / d), e = k ** 3 * (10 - 15 * k + 6 * k * k), o = t > a + d * .6 ? Math.sin(clamp((t - a - d * .6) / .22) * Math.PI) * .035 : 0; y += wrap(ny - y) * (e + o); p += (np - p) * (e + o * .8); if (t < a + d) n = Math.sin(k * Math.PI); } return [y + n * Math.sin(t * 31 + seed) * .35, p + n * Math.sin(t * 27 + seed * 2) * .3]; }

/* ---- particles ---- */
export class Particles {
  constructor(scene) { this.scene = scene; this.list = []; this.geo = new THREE.PlaneGeometry(1, 1); { const u = this.geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, 1 - u.getY(i)); } this.pool = []; }
  add(o) { this.list.push(o); } // {t, life(ticks), p, v, g, drag, tex:[], size, color, uv, floor}
  async load() { this.tx = {}; for (const o of this.list) for (const n of o.tex) this.tx[n] ??= await texture(n); }
  draw(t, cam) {
    this.pool.forEach(m => m.visible = false); let k = 0;
    for (const o of this.list) { const a = (t - o.t) * 20; if (a < 0 || a >= o.life) continue; const n = Math.floor(a), f = a - n; let p = [...o.p], v = [...o.v], q = p; for (let i = 0; i <= n; i++) { p = q; v[1] -= .04 * (o.g || 0); q = p.map((c, j) => c + v[j]); if (o.floor !== undefined && q[1] < o.floor) { q[1] = o.floor; v = [v[0] * .7, 0, v[2] * .7]; } v = v.map(c => c * (o.drag ?? .98)); }
      let m = this.pool[k]; if (!m) { m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ transparent: true, alphaTest: .05, depthWrite: false })); this.scene.add(m); this.pool.push(m); } k++; m.visible = true;
      const tx = this.tx[o.tex[Math.min(o.tex.length - 1, Math.floor(a / o.life * o.tex.length))]]; if (o.uv) { const c = o.clone ??= Object.assign(tx.clone(), { needsUpdate: true }); c.repeat.set(.25, .25); c.offset.set(...o.uv); m.material.map = c; } else m.material.map = tx; m.material.color.set(o.color || '#fff'); m.position.set(...p.map((c, j) => lerp(c, q[j], f))); m.quaternion.copy(cam.quaternion); if (this.round) m.lookAt(cam.position); /* 360: face the viewer from every side */ const s = o.size * (o.shrink ? 1 - a / o.life * .5 : 1); m.scale.set(s, s, s); m.renderOrder = 5; }
  }
}
export async function blob(scene, r) { const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: await texture('misc/shadow'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.renderOrder = 2; scene.add(m); return (w, p, show = true) => { let y = Math.floor(p[1] + .01); while (y > p[1] - 5 && !w.solid(Math.floor(p[0]), y - 1, Math.floor(p[2]))) y--; m.visible = show; m.position.set(p[0], y + .012, p[2]); m.material.opacity = clamp((1 - (p[1] - y) / 2) * .5); }; }

/* ---- first person: same transforms the game applies to the camera and the hand ---- */
export class FirstPerson {
  constructor(skin, aspect, portrait) { this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(70, aspect, .02, 10); this.root = new THREE.Group(); this.root.matrixAutoUpdate = false; this.scene.add(this.root); this.items = {}; this.dx = portrait ? -.27 : 0; const g = new THREE.Group(); this.armMat = entityMat(skin); this.arm = part(g, this.armMat, [-5, 2, 0], [[-3, -2, -2, 4, 12, 4, 40, 16, 0], [-3, -2, -2, 4, 12, 4, 40, 32, .25]]); this.items.hand = g; this.root.add(g); }
  /** shift: extra move to the left, so long tools stay visible in a vertical frame. turn: degrees that make up for it, so flat items show the same side as on a wide screen. */
  add(name, mesh, shift = 0, turn = 0) { (this.shift ??= {})[name] = this.dx ? shift : 0; (this.turn ??= {})[name] = this.dx ? turn : 0; const g = new THREE.Group(); g.matrixAutoUpdate = false; g.matrix.copy(display(mesh.userData.display.firstperson_righthand)); g.add(mesh); const o = new THREE.Group(); o.add(g); this.items[name] = o; this.root.add(o); }
  bobMatrix(a) { const f = -a.dist * Math.PI, b = a.bob; return new THREE.Matrix4().makeTranslation(Math.sin(f) * b * .5, -Math.abs(Math.cos(f) * b), 0).multiply(new THREE.Matrix4().makeRotationZ(Math.sin(f) * b * 3 * R)).multiply(new THREE.Matrix4().makeRotationX(Math.abs(Math.cos(f - .2) * b) * 5 * R)); }
  camera(cam, a, fov = 70) { const V = this.bobMatrix(a).multiply(new THREE.Matrix4().makeRotationX(a.pitch * R)).multiply(new THREE.Matrix4().makeRotationY(-(180 - a.yaw) * R)).multiply(new THREE.Matrix4().makeTranslation(-a.p[0], -a.p[1] - 1.62, -a.p[2])); const C = V.clone().invert(); C.decompose(cam.position, cam.quaternion, cam.scale); cam.fov = fov * a.fovm; cam.updateProjectionMatrix(); }
  pose(a, name, light = 1) {
    for (const k in this.items) this.items[k].visible = k === name; const X = this.bobMatrix(a), T = (x, y, z) => X.multiply(new THREE.Matrix4().makeTranslation(x, y, z)), Q = (ax, d) => X.multiply(new THREE.Matrix4()['makeRotation' + ax](d * R)), w = a.swing, q = Math.sqrt(w), S = v => Math.sin(v * Math.PI), e = 1 - a.equip;
    Q('X', (a.pitch - a.lagX) * .1); Q('Y', wrap(a.yaw - a.lagY) * .1);
    if (name === 'hand') { T(this.dx - .3 * S(q) + .64, .4 * S(q * 2) - .6 - e * .6, -.4 * S(w) - .72); Q('Y', 45); Q('Y', S(q) * 70); Q('Z', S(w * w) * -20); T(-1, 3.6, 3.5); Q('Z', 120); Q('X', 200); Q('Y', -135); T(5.6, 0, 0); this.armMat.uniforms.light.value = light; }
    else { T(-.4 * S(q) * (this.shift[name] ? 0 : this.dx ? .5 : 1), .2 * S(q * 2), -.2 * S(w)); T(.56 + this.dx + this.shift[name], -.52 - e * .6, -.72); if (this.turn[name]) Q('Y', this.turn[name]); Q('Y', 45 + S(w * w) * -20); Q('Z', S(q) * -20); Q('X', S(q) * -80); Q('Y', -45); this.items[name].traverse(o => o.material?.uniforms && (o.material.uniforms.light.value = light)); }
    this.root.matrix.copy(X); this.root.matrixWorldNeedsUpdate = true; const vr = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationY((180 - a.yaw) * R).multiply(new THREE.Matrix4().makeRotationX(-a.pitch * R))); this.items[name].traverse(o => { if (o.isMesh) [o.material].flat().forEach(m => m.uniforms?.vr.value.copy(vr)); });
  }
  render(gl) { gl.clearDepth(); gl.render(this.scene, this.cam); }
}

/* ---- block breaking ---- */
export async function cracks(scene) { const tx = await Promise.all([...Array(10).keys()].map(i => texture('block/destroy_stage_' + i))); const m = new THREE.Mesh(new THREE.BoxGeometry(1.002, 1.002, 1.002), new THREE.MeshBasicMaterial({ map: tx[0], alphaTest: .1, transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); m.renderOrder = 4; scene.add(m); return (b, k) => { m.visible = !!b && k > 0; if (m.visible) { m.position.set(b[0] + .5, b[1] + .5, b[2] + .5); m.material.map = tx[Math.min(9, Math.floor(k * 10))]; } }; }
/** An item falling out of a broken block or mob, 20 ticks a second. */
export function dropPath(w, p, seed, n = 80, on) { const r = rng(seed), o = [[...p]], v = [r() * .2 - .1, .2, r() * .2 - .1]; let q = [...p]; for (let i = 0; i < n; i++) { on?.(i); v[1] -= .04; for (const a of [0, 1, 2]) { const t = [...q]; t[a] += v[a]; const h = [0, 0, 0]; if (a !== 1) h[a] = Math.sign(v[a]) * .2; if (w.solid(Math.floor(t[0] + h[0]), Math.floor(t[1]), Math.floor(t[2] + h[2]))) { if (a === 1 && v[1] < 0) q[1] = Math.floor(t[1]) + 1; v[a] = 0; } else q = t; } const g = v[1] === 0 ? .6 * .98 : .98; v[0] *= g; v[2] *= g; v[1] *= .98; o.push([...q]); } return t => { const k = clamp(t * 20, 0, n - .01), i = Math.floor(k); return o[i].map((c, j) => lerp(c, o[i + 1][j], k - i)); }; }

/** What the crosshair points at: { b: block, n: face normal, at: point } or null. Water and plants are looked through. */
export function look(w, cam, reach = 4.5) { const d = new THREE.Vector3(); cam.updateMatrixWorld(); cam.getWorldDirection(d); const o = cam.position.toArray(), v = d.toArray(), c = o.map(Math.floor), st = v.map(Math.sign), dt = v.map(q => Math.abs(1 / q)), mx = v.map((q, i) => q > 0 ? (c[i] + 1 - o[i]) / q : q < 0 ? (c[i] - o[i]) / q : Infinity); for (;;) { const i = mx.indexOf(Math.min(...mx)), k = mx[i]; if (k > reach) return null; c[i] += st[i]; mx[i] += dt[i]; if (w.solid(...c)) return { b: c, n: [0, 1, 2].map(j => j === i ? -st[i] : 0), at: o.map((q, j) => q + v[j] * k) }; } }
/** Where a player is drawn when we watch from outside. Drawing the raw 20-tick positions looks jerky: the sprint-jump push lands in one tick
 *  and take-off and landing are abrupt. In real footage of another player (youtube FKACmMjOkYE, tracked at 40 fps) the height moves halfway
 *  to its true value every tick, and the forward push is spread out. Both are reproduced here; the height is read one tick ahead to stay in time with the sounds. */
export function seen(o, t, k = .35) { const L = o.log; if (o.softN !== L.length) { let y = L[0].p[1]; o.soft = L.map(q => y += (q.p[1] - y) * .5); o.softN = L.length; } const a = o.at(t), g = [0, 0]; let s = 0; for (let i = -10; i <= 10; i++) { const w = Math.exp(-((i / 5) ** 2)), p = o.at(Math.max(0, t + i / 10 * k)).p; g[0] += p[0] * w; g[1] += p[2] * w; s += w; } const u = clamp(t * 20 + 1, 0, L.length - 1.001), i = Math.floor(u); return { ...a, p: [g[0] / s, lerp(o.soft[i], o.soft[i + 1], u - i), g[1] / s] }; }
