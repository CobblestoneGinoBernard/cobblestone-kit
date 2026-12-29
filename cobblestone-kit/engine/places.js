// The places of the old dog's life (360): a dark spruce forest, a beach at sunset, and a log cabin in the woods, seen from inside, from the front and with the back to it.
// In every one of them the viewer stands on block (0, 0, 0) and looks north. Each world carries its own grass colour in w.tint: call paint(w) before it is drawn.
import * as M from './mc.js'; import { LitWorld, matOf } from './land.js'; const { clamp, lerp, TINT, PLANT } = M;
['large_fern', 'sweet_berry_bush', 'poppy', 'lilac'].forEach(n => PLANT.add(n));
const TAIGA = { grass_block: '#86B783', short_grass: '#86B783', fern: '#86B783', large_fern: '#86B783', spruce_leaves: '#619961', birch_leaves: '#80A755', oak_leaves: '#68A464' }, WOODS = { ...TAIGA, grass_block: '#79C05A', short_grass: '#79C05A', fern: '#79C05A', large_fern: '#79C05A', oak_leaves: '#59AE30' };
export const paint = w => Object.assign(TINT, w.tint);

/** Spruce: a tall trunk with rings of leaves that get wider and jump back in, like the game's own. */
export function spruce(w, x, y, z, r, tall = 0) {
  const h = 7 + Math.floor(r() * 4) + tall, bare = 1 + Math.floor(r() * 2) + (tall >> 1), max = 2 + Math.floor(r() * 2); let rad = Math.floor(r() * 2), lim = 1, low = 0;
  for (let q = h; q >= bare; q--) { for (let i = -rad; i <= rad; i++) for (let j = -rad; j <= rad; j++) if ((Math.abs(i) !== rad || Math.abs(j) !== rad || rad <= 0) && w.get(x + i, y + q, z + j) === 'air') w.set(x + i, y + q, z + j, 'spruce_leaves'); if (rad >= lim) { rad = low; low = 1; if (lim < max) lim++; } else rad++; }
  for (let i = 0; i < h - 1; i++) w.set(x, y + i, z, 'spruce_log'); w.set(x, y - 1, z, 'dirt');
}
/** Ground with gentle hills; flat(x, z) is 0 where it must be level and grows to 1. */
export function ground(size, high, flat, top, seed) { const w = new LitWorld(size, high, size, -size / 2, -8, -size / 2), H = {}, r = M.rng(seed), n = size / 2; for (let x = -n; x < n; x++) for (let z = -n; z < n; z++) { const k = clamp(flat(x, z)), y = Math.round(k * k * (3 - 2 * k) * (2.2 + Math.sin(x * .13 + seed) * 1.8 + Math.cos(z * .11 + seed) * 1.8 + Math.sin((x + z) * .21) * .8)); H[x + ',' + z] = y; for (let q = -8; q < y; q++) w.set(x, q, z, q < y - 3 ? 'stone' : q < y - 1 ? 'dirt' : top(x, z, r)); } return { w, r, at: (x, z) => H[x + ',' + z] ?? 0, H }; }
export function wood({ w, r, at }, n, gap, free, half, tall, mix = 0) { const T = []; for (let i = 0; i < n; i++) { const x = Math.floor((r() * 2 - 1) * half), z = Math.floor((r() * 2 - 1) * half), y = at(x, z); if (free(x, z) || y < 0 || !/grass_block|podzol|dirt/.test(w.get(x, y - 1, z)) || T.some(t => Math.hypot(t[0] - x, t[1] - z) < gap)) continue; T.push([x, z]); r() < mix ? M.tree(w, x, y, z, r, r() < .5 ? 'birch' : 'oak') : spruce(w, x, y, z, r, Math.floor(r() * tall)); } return T; }
export function grow({ w, r, at }, half, free, list) { for (let x = -half; x < half; x++) for (let z = -half; z < half; z++) { const y = at(x, z); if (free(x, z) || w.get(x, y, z) !== 'air' || !/grass_block|podzol/.test(w.get(x, y - 1, z))) continue; let q = r(); for (const [n, p] of list) if ((q -= p) < 0) { w.set(x, y, z, n); break; } } }

/** A dark, thick spruce forest with one small open spot. */
export function buildForest() {
  const lane = (x, z) => Math.abs(x - 1 - Math.sin(z * .3) * 1.2) < 1.8 && z < 1 && z > -19, g = ground(96, 40, (x, z) => (Math.hypot(x, z * .75) - 6) / 14 * (lane(x, z) ? .0 : 1), (x, z, r) => Math.sin(x * .4) * Math.cos(z * .35) + r() * .8 > .55 ? 'podzol' : 'grass_block', 31), { w, r, at } = g; w.tint = TAIGA;
  for (const [x, z, k] of [[-4, -5, 1], [6, -3, 1], [-6, 4, 2], [5, 6, 1], [10, -11, 2]]) for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) for (let q = -1; q <= k; q++) if (Math.hypot(i, j, q) < k + .3 + r() * .3) w.set(x + i, at(x, z) + q, z + j, r() < .6 ? 'mossy_cobblestone' : 'cobblestone');
  for (let i = 0; i < 5; i++) w.set(-8 + i, at(-8 + i, -9), -9, 'spruce_log[axis=x]'); // a fallen trunk
  for (const [x, z] of [[-5, -8], [6, -8], [-6, -1], [4, 4], [-2, 6], [7, 1], [-8, -5], [5, -12], [-4, -13], [7, -15], [-3, -18], [4, -18]]) if (w.get(x, at(x, z), z) === 'air') spruce(w, x, at(x, z), z, r, 7);
  wood(g, 1300, 3.4, (x, z) => Math.hypot(x, z) < 8 || Math.abs(x - 1) < 5 && z < 0 && z > -21, 46, 8); grow(g, 44, (x, z) => Math.hypot(x, z + .5) < 3.3 || Math.abs(x - .3) < 3 && z >= 0 && z < 6 || Math.abs(x - 1) < 2 && z < 0 && z > -20, [['fern', .2], ['short_grass', .07], ['sweet_berry_bush[age=3]', .012], ['brown_mushroom', .012]]); return w;
}
/** A quiet beach; the sea is to the north, a wood behind it. */
export function buildBeach() {
  const shore = x => -5 + Math.round(Math.sin(x * .16) * 1.6), g = ground(144, 36, (x, z) => z < 3 ? 0 : (z - 3) / 16, (x, z) => z > 7 + Math.sin(x * .3) * 2 ? 'grass_block' : 'sand', 12), { w, r, at } = g; w.tint = WOODS;
  for (let x = -72; x < 72; x++) for (let z = -72; z < 72; z++) { const d = shore(x) - z; if (d <= 0) continue; const isle = Math.min(Math.hypot(x + 34, z + 38) / 13, Math.hypot(x - 42, z + 30) / 15, Math.hypot(x + 60, z + 8) / 14, Math.hypot(x - 62, z + 2) / 14); if (isle < 1) { const y = Math.round((1 - isle) * 9 + Math.sin(x * .7) * .7); for (let q = -3; q < y; q++) w.set(x, q, z, q === y - 1 && y > 1 ? 'grass_block' : y < 2 ? 'sand' : 'dirt'); g.H[x + ',' + z] = Math.max(0, y); continue; } g.H[x + ',' + z] = -9; const deep = Math.min(4, 1 + Math.floor(d / 3)); for (let q = -deep; q < 0; q++) w.set(x, q, z, 'water'); for (let q = -8; q < -deep; q++) w.set(x, q, z, 'sand'); }
  wood(g, 900, 4, (x, z) => z > -20 && z < 13 && Math.abs(x) < 50, 66, 3, .5); grow(g, 66, () => false, [['short_grass', .22], ['poppy', .01], ['oxeye_daisy', .015]]);
  for (const [x, z] of [[-6, -4], [-7, -4], [9, -3], [-12, -3]]) if (w.get(x, -1, z) === 'sand') for (let q = 0; q < 2; q++) w.set(x, q, z, 'sugar_cane'); return w;
}

/** The cabin. a: to the right when you look at the front door, b: how deep into the house. turned: seen from inside or with the back to it. */
function cabin(w, ox, oz, turned, bed) {
  const P = (a, b) => turned ? [ox - a, oz + b] : [ox + a, oz - b], D = turned ? { into: 'south', out: 'north', right: 'west', left: 'east' } : { into: 'north', out: 'south', right: 'east', left: 'west' }, put = (a, y, b, n) => { const [x, z] = P(a, b); w.set(x, y, z, n); }, pane = { front: 'glass_pane[east=true,west=true]', side: 'glass_pane[north=true,south=true]' }, h = 5, L = 9;
  for (let a = -h; a <= h; a++) for (let b = 0; b < L; b++) { const side = Math.abs(a) === h, front = !b || b === L - 1; put(a, -1, b, side || front ? 'cobblestone' : 'spruce_planks'); for (let y = 0; y < 4; y++) put(a, y, b, side && front ? 'spruce_log' : side || front ? y === 0 ? 'cobblestone' : 'stripped_spruce_log[axis=' + (side ? 'z' : 'x') + ']' : 'air'); if (!side && !front) put(a, 4, b, 'spruce_planks'); }
  for (const a of [-2, -3]) for (let y = 0; y < 3; y++) put(a, y, 0, pane.front); for (const a of [-2, 0, 2]) for (const y of [1, 2]) put(a, y, L - 1, pane.front); for (const s of [-h, h]) for (const b of [4, 5]) put(s, 1, b, pane.side);
  for (const [y, half] of [[0, 'lower'], [1, 'upper']]) put(0, y, 0, `spruce_door[facing=${D.into},half=${half},hinge=left,open=false]`);
  for (let a = -h - 1; a <= h + 1; a++) { for (let i = 0; i < 5; i++) { put(a, 3 + i, i - 1, `dark_oak_stairs[facing=${D.into}]`); put(a, 3 + i, L - i, `dark_oak_stairs[facing=${D.out}]`); if (Math.abs(a) === h && i) for (let b = i; b < L - i; b++) put(a, 3 + i, b, 'stripped_spruce_log[axis=z]'); } put(a, 8, 4, 'dark_oak_slab[type=bottom]'); }
  // the fireplace, with its chimney
  for (const a of [2, 4]) for (let y = 0; y < 3; y++) put(a, y, 1, 'cobblestone'); for (const a of [2, 3, 4]) put(a, 3, 1, 'cobblestone'); put(3, 2, 1, 'cobblestone'); for (let y = 0; y < 4; y++) put(3, y, 0, 'cobblestone'); for (let y = 4; y < 10; y++) put(3, y, 1, 'cobblestone'); put(3, 0, 1, `campfire[facing=${D.into},lit=true]`);
  // his things: a bed, your rug, books, a workbench
  put(-2, 0, 2, `red_bed[facing=${D.into},part=foot]`); put(-2, 0, 3, `red_bed[facing=${D.into},part=head]`); if (bed) for (const [b, part] of [[2, 'foot'], [3, 'head']]) put(-3, 0, b, `straw_bed[facing=${D.into},part=${part}]`); for (let a = -1; a <= 1; a++) for (let b = 4; b <= 7; b++) put(a, 0, b, a || b === 7 ? 'white_carpet' : 'red_carpet');
  for (const y of [0, 1, 2]) put(-4, y, 1, 'bookshelf'); put(-4, 0, 2, 'barrel'); put(-4, 1, 2, 'potted_poppy'); put(4, 0, 6, 'crafting_table'); put(4, 0, 7, 'furnace[facing=' + D.right.replace(/east|west/, m => m === 'east' ? 'west' : 'east') + ']'); put(-4, 0, 6, 'barrel'); put(-4, 0, 7, 'bookshelf'); put(-4, 1, 7, 'bookshelf'); put(0, 3, 4, 'lantern[hanging=true]');
  put(1, 2, -1, `wall_torch[facing=${D.out}]`); put(1, 0, -1, 'potted_oxeye_daisy'); for (let b = -1; b > -17; b--) for (let a = 0; a <= (b < -2 ? 1 : 0); a++) if ((a + b * 7) % 5) put(Math.round(a + Math.sin(b * .35) * .9), -1, b, 'dirt_path');
  const posts = [-5, 5].map(a => { const [x, z] = P(a, -7); w.set(x, 0, z, 'torch'); return { x, y: 0, z, n: 'torch' }; });
  return { posts, door: P(0, 0), torch: P(1, -1), out: D.out, into: D.into, bed: P(-2, 2), dogBed: P(-3, 2), pupBed: P(-1, 2) };
}
/** view: 'inside' (on your rug, looking at the door), 'front' (outside, looking at the house), 'guard' (outside, the door right behind you). */
export function buildHome(view) {
  const [ox, oz, turned] = { inside: [0, -6, true], front: [2, -5, false], guard: [0, 3, true] }[view], mz = oz + (turned ? 4 : -4), fz = turned ? -1 : 1, yard = (x, z) => Math.max(Math.abs(x - ox) - 8, Math.abs(z - (mz + fz * 5)) - 11), g = ground(112, 40, (x, z) => yard(x, z) / 12, () => 'grass_block', 7), { w, r, at } = g; w.tint = WOODS; const px = ox + 8, pz = mz + fz * 11;
  for (let x = px - 4; x <= px + 4; x++) for (let z = pz - 3; z <= pz + 3; z++) { const e = ((x - px) / 4) ** 2 + ((z - pz) / 3) ** 2; if (e < 1) { for (let q = 0; q < 6; q++) w.set(x, q, z, 'air'); w.set(x, -1, z, 'water'); w.set(x, -2, z, 'sand'); g.H[x + ',' + z] = -9; if (r() < .16) w.set(x, 0, z, 'lily_pad'); } }
  const h = cabin(w, ox, oz, turned, view !== 'inside'), free = (x, z) => yard(x, z) < 2 || Math.abs(x - ox) < 3 && (z - mz) * fz > 0 && (z - mz) * fz < 24; wood(g, 1300, 3.4, free, 54, 5, .3);
  for (const [a, b] of [[-9, -4], [9, 2], [-8, 9]]) { const x = turned ? ox - a : ox + a, z = turned ? oz + b : oz - b; M.tree(w, x, 0, z, r, 'birch'); }
  grow(g, 54, (x, z) => Math.abs(x - ox) < 6 && Math.abs(z - mz) < 5.5 || Math.hypot(x, z) < 1.8 || view === 'front' && Math.abs(x - .5) < 3.6 && z < 5 && z > -6 || view === 'guard' && Math.abs(x - .5) < 5 && z < 3 && z > -9, [['short_grass', .13], ['poppy', .018], ['oxeye_daisy', .02], ['cornflower', .016], ['fern', .02]]); w.home = h; return w;
}
/** The straw bed of a dog: two blocks. spot: home.dogBed or home.pupBed, foot first. */
export const bedAct = (w, t, [x, z]) => [['foot', 0], ['head', w.home.into === 'south' ? 1 : -1]].map(([part, d]) => ({ t, x, y: 0, z: z + d, n: `straw_bed[facing=${w.home.into},part=${part}]` }));
/** Glass panes have a front and a back of their own, so each side is only drawn from the outside, like in the game. Call after prepare(). */
export const glass = () => { for (const k of ['block/glass|2', 'block/glass_pane_top|2']) { const m = matOf(k); if (m) m.side = 0; } };
export const doorAct = (w, t, open) => ['lower', 'upper'].map((half, i) => ({ t, x: w.home.door[0], y: i, z: w.home.door[1], n: `spruce_door[facing=${w.home.into},half=${half},hinge=left,open=${open}]` }));
/** The fire in the fireplace moves like in the game: 2 ticks a picture for the flames, and slowly glowing logs. */
export async function fires() { const make = async n => { const im = await M.image('block/' + n), k = im.height / im.width; return Promise.all([...Array(k).keys()].map(async i => { const c = document.createElement('canvas'); c.width = c.height = 16; c.getContext('2d').drawImage(im, 0, -i * 16); M.provide(`made/${n}_${i}`, c); return M.texture(`made/${n}_${i}`, true); })); }, A = [['block/campfire_fire', await make('campfire_fire'), 2], ['block/campfire_log_lit', await make('campfire_log_lit'), 10]]; return t => { for (const [k, fr, n] of A) { const m = matOf(k + '|2'); if (m) m.uniforms.map.value = fr[Math.floor(t * 20 / n) % fr.length]; } }; }
