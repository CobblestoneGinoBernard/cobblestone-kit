// A plains village around the viewer: houses with doors, paths, a farm, trees and hills on every side. Used by the 360 stories.
import * as M from './mc.js'; import { LitWorld } from './land.js'; const { clamp, lerp } = M;
const NAME = { '0,1': 'south', '0,-1': 'north', '1,0': 'east', '-1,0': 'west' }, opp = { south: 'north', north: 'south', east: 'west', west: 'east' };
/** House: front door at [x, z], looking out along n ([0, 1] is south). Odd width w and depth d. Returns { door, inside, outside }. */
export function house(w, x, z, n, W = 7, D = 7, o = {}) {
  const r = [-n[1], n[0]], P = (a, b) => [x + r[0] * a - n[0] * b, z + r[1] * a - n[1] * b], put = (a, y, b, k) => { const [i, j] = P(a, b); w.set(i, y, j, k); }, out = NAME[n.join()], inn = opp[out], h = (W - 1) / 2, side = NAME[r.join()], along = out === 'south' || out === 'north' ? 'east=true,west=true' : 'north=true,south=true', across = out === 'south' || out === 'north' ? 'north=true,south=true' : 'east=true,west=true', ax = out === 'south' || out === 'north' ? 'x' : 'z';
  const wall = o.wall || 'oak_planks', roof = o.roof || 'oak_stairs', H = 4;
  for (let a = -h; a <= h; a++) for (let b = 0; b < D; b++) { put(a, -1, b, 'cobblestone'); const edge = Math.abs(a) === h || !b || b === D - 1, corner = Math.abs(a) === h && (!b || b === D - 1); for (let y = 0; y < H; y++) put(a, y, b, !edge ? 'air' : corner ? 'oak_log' : y === 0 ? 'cobblestone' : wall); }
  for (const a of [-(h - 1), h - 1]) { put(a, 1, 0, `glass_pane[${along}]`); put(a, 1, D - 1, `glass_pane[${along}]`); } for (const s of [-1, 1]) for (const b of [Math.floor(D / 2), Math.floor(D / 2) + (D > 6 ? 1 : 0)]) put(s * h, 1, b, `glass_pane[${across}]`);
  put(0, 0, 0, `oak_door[facing=${inn},half=lower,hinge=left,open=false]`); put(0, 1, 0, `oak_door[facing=${inn},half=upper,hinge=left,open=false]`);
  const m = (D - 1) / 2; for (let a = -h - 1; a <= h + 1; a++) { for (let i = 0; i <= m; i++) { put(a, H - 1 + i, i - 1, `${roof}[facing=${inn}]`); put(a, H - 1 + i, D - i, `${roof}[facing=${out}]`); } put(a, H + m, m, `${roof.replace('stairs', 'slab')}[type=bottom]`); }
  for (const s of [-h, h]) for (let i = 1; i <= m; i++) for (let b = i; b <= D - 1 - i; b++) put(s, H - 1 + i, b, wall);
  put(1, 2, -1, `wall_torch[facing=${out}]`); put(0, 2, D - 2, `wall_torch[facing=${out}]`); put(-(h - 1), 2, 1, `wall_torch[facing=${inn}]`); put(h - 1, 0, D - 2, 'crafting_table'); put(-(h - 1), 0, D - 2, 'bookshelf'); put(0, -1, -1, 'dirt_path');
  return { door: [x, 0, z], face: inn, inside: P(o.in || 1, 3).map(v => v + .5), window: P(h - 1, 1).map(v => v + .5), outside: P(0, -1.6).map(v => v + .5), torches: [[...P(1, -1), out]].map(([a, b, f]) => ({ x: a, y: 2, z: b, n: `wall_torch[facing=${f}]` })) };
}
export const doorAct = (h, t, open) => ['lower', 'upper'].map((half, i) => ({ t, x: h.door[0], y: i, z: h.door[2], n: `oak_door[facing=${h.face},half=${half},hinge=left,open=${open}]` }));
export function buildVillage() {
  const w = new LitWorld(144, 48, 144, -72, -12, -72), r = M.rng(77), n = (x, z) => Math.sin(x * .06 + 2) * 1.8 + Math.cos(z * .07 + 1) * 1.7 + Math.sin((x - z) * .045) * 2, H = {}, d = (x, z) => Math.max(Math.abs(x) - 20, Math.abs(z) - 18, 0);
  for (let x = -72; x < 72; x++) for (let z = -72; z < 72; z++) { const k = clamp(d(x, z) / 16), h = Math.round(lerp(0, n(x, z) + 1.4 + clamp((Math.hypot(x, z) - 38) / 26) * 6, k * k * (3 - 2 * k))); H[x + ',' + z] = h; for (let y = -12; y < h; y++) w.set(x, y, z, y < h - 4 ? 'stone' : y < h - 1 ? 'dirt' : 'grass_block'); }
  const path = (x0, z0, x1, z1) => { for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) if (r() < .93) w.set(x, -1, z, 'dirt_path'); };
  path(-1, -8, 1, 8); path(-10, -3, 10, -1); path(8, 7, 10, 8); path(1, 6, 9, 8);
  const h = { home: house(w, 0, -9, [0, 1]), east: house(w, 11, -2, [-1, 0], 7, 7), west: house(w, -11, -2, [1, 0], 7, 7, { wall: 'stripped_oak_log' }), south: house(w, 9, 9, [0, -1], 7, 7) };
  for (let x = -9; x <= -2; x++) for (let z = 8; z <= 15; z++) { const e = x === -9 || x === -2 || z === 8 || z === 15; if (e) { w.set(x, -1, z, 'oak_log'); continue; } if (x === -5 || x === -6 ? x === -5 : false) { w.set(x, -1, z, 'water'); w.set(x, -2, z, 'dirt'); } else { w.set(x, -1, z, 'farmland[moisture=7]'); w.set(x, 0, z, `wheat[age=${r() < .7 ? 7 : 5}]`); } }
  for (const [x, y, z] of [[-10, 0, 7], [-11, 0, 7], [-10, 0, 6], [-10, 1, 7], [5, 0, -8], [6, 0, -8], [5, 1, -8]]) w.set(x, y, z, 'hay_block'); w.set(-1, 0, 8, 'composter'); w.set(4, 0, 5, 'pumpkin');
  const posts = [[-3, -5], [4, -4], [-4, 4], [4, 3], [-8, 5]].map(([x, z]) => { w.set(x, 0, z, 'oak_fence'); w.set(x, 1, z, 'oak_fence'); w.set(x, 2, z, 'torch'); return { x, y: 2, z, n: 'torch' }; }); for (const k in h) posts.push(...h[k].torches);
  for (const [x, z, k] of [[-14, 5, 'oak'], [-6, -10, 'oak'], [7, -11, 'birch'], [15, 5, 'oak'], [2, 14, 'birch'], [-17, -12, 'oak'], [18, -10, 'oak'], [-13, 14, 'oak']]) M.tree(w, x, H[x + ',' + z], z, r, k);
  for (let i = 0; i < 1300; i++) { const x = Math.floor(r() * 138 - 69), z = Math.floor(r() * 138 - 69), y = H[x + ',' + z], q = Math.hypot(x, z); if (d(x, z) < 3 || w.get(x, y, z) !== 'air' || w.get(x, y - 1, z) !== 'grass_block') continue; if (r() < (q > 40 ? .38 : .07)) M.tree(w, x, y, z, r, r() < .2 ? 'birch' : 'oak'); }
  for (let x = -60; x < 60; x++) for (let z = -60; z < 60; z++) { const y = H[x + ',' + z]; if (w.get(x, y, z) !== 'air' || w.get(x, y - 1, z) !== 'grass_block') continue; const near = Math.hypot(x, z) < 6, c = Math.sin(x * .5) * Math.cos(z * .43) + r() - (near ? .7 : .1); if (c > .7 && r() < .4) w.set(x, y, z, 'short_grass'); else if (r() < .03) w.set(x, y, z, ['dandelion', 'poppy', 'cornflower', 'oxeye_daisy', 'poppy'][Math.floor(r() * 5)]); }
  return { world: w, houses: h, posts };
}
/** Paths and farmland are one pixel lower than a full block. Here they are full, so everybody walks on them without stumbling. */
export function level(w) { for (const n of w.names) if (/^(dirt_path|farmland)/.test(n) && w.baked[n]) for (const q of w.baked[n]) { q.full = true; for (const f of q) { f.p.forEach(v => { if (v[1] > .9) v[1] = 1; }); if (f.n[1] > .7) f.cull = [0, 1, 0]; } } w.info = []; }
