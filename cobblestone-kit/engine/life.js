// Everyday behaviour, the way the game does it: mobs that find their way, wander, look around, graze, panic and push each other,
// and a player (Pilot) steered with keys and a mouse. Everything runs in the game's 20 ticks a second on top of Walker and Body.
import * as M from './mc.js'; import { Walker } from './mobs.js';
const { R, wrap, clamp, rng } = M, BLOCKS = /fence|pane|stairs|slab|wall$|chest|barrel|composter|crafting|cauldron|water|lava|leaves|lantern|bed/; // things that are not full cubes but still stop you

/* ---- finding the way ---- */
const free = (w, x, y, z) => { const a = w.at(x, y, z); return !a.solid && !a.f && !(BLOCKS.test(a.base) && !/torch/.test(a.base)); };
export const stand = (w, x, y, z, tall = 2) => w.solid(x, y - 1, z) && free(w, x, y, z) && (tall < 2 || free(w, x, y + 1, z));
const step = (w, x, y, z, tall) => stand(w, x, y, z, tall) ? y : stand(w, x, y + 1, z, tall) ? y + 1 : stand(w, x, y - 1, z, tall) ? y - 1 : stand(w, x, y - 2, z, tall) ? y - 2 : null;
/** Shortest walk from a to b as a list of block middles, or null. Never cuts a corner. */
export function findPath(w, a, b, tall = 2, max = 3000) {
  const s = [Math.floor(a[0]), Math.round(a[1]), Math.floor(a[2])], g = [Math.floor(b[0]), Math.floor(b[1])], K = (x, z) => x + ',' + z, open = [{ x: s[0], y: s[1], z: s[2], c: 0, h: 0 }], best = { [K(s[0], s[2])]: 0 }; let n = 0, near = open[0], nd = 1e9;
  while (open.length && n++ < max) { let k = 0; for (let i = 1; i < open.length; i++) if (open[i].c + open[i].h < open[k].c + open[k].h) k = i; const q = open.splice(k, 1)[0], d = Math.hypot(q.x - g[0], q.z - g[1]); if (d < nd) { nd = d; near = q; } if (!d) break;
    for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const x = q.x + i, z = q.z + j, y = step(w, x, q.y, z, tall); if (y === null) continue; if (i && j && (step(w, q.x + i, q.y, q.z, tall) !== q.y || step(w, q.x, q.y, q.z + j, tall) !== q.y)) continue; const c = q.c + Math.hypot(i, j) + Math.abs(y - q.y); if (c >= (best[K(x, z)] ?? 1e9)) continue; best[K(x, z)] = c; open.push({ x, y, z, c, h: Math.hypot(x - g[0], z - g[1]), from: q }); } }
  const out = []; for (let q = near; q; q = q.from) out.unshift([q.x + .5, q.z + .5]); if (nd < 1) out[out.length - 1] = [b[0], b[1]]; return out;
}
class Route { constructor(w, tall) { this.w = w; this.tall = tall; this.n = 0; }
  next(p, to) { // where to walk right now, on the way to [x, z]
    if (!this.goal || Math.hypot(to[0] - this.goal[0], to[1] - this.goal[1]) > .8 || (this.n++ > 40 && !this.fixed)) { this.goal = [...to]; this.list = findPath(this.w, p, to, this.tall); this.n = 0; this.list.shift(); }
    while (this.list.length > 1 && (Math.hypot(this.list[0][0] - p[0], this.list[0][1] - p[2]) < .45 || this.clear(p, this.list[1]))) this.list.shift(); return this.list[0] && this.list.length > 1 ? this.list[0] : to; }
  clear(p, q) { const d = Math.hypot(q[0] - p[0], q[1] - p[2]), n = Math.ceil(d / .25), y = Math.round(p[1]), s = [-(q[1] - p[2]) / d * .34, (q[0] - p[0]) / d * .34]; for (let i = 0; i <= n; i++) for (const k of [-1, 1]) if (!stand(this.w, Math.floor(p[0] + (q[0] - p[0]) * i / n + s[0] * k), y, Math.floor(p[2] + (q[1] - p[2]) * i / n + s[1] * k), this.tall)) return false; return true; }
}

/* ---- a mob with a mind of its own ---- */
/** new Creature(world, 'cow', [x, y, z], yaw, { seed, range, home, orders }). orders(t, self) may return { to, look, pace, near, attack, ... } to take over, or null to live freely. t is seconds since the start of its scene. */
export class Creature extends Walker {
  constructor(w, kind, p, yaw, o = {}) { super(w, kind, p, yaw, o.body); this.r = rng(o.seed ?? 1); this.o = { range: 6, home: [p[0], p[2]], friends: [], ...o }; this.route = new Route(w, this.h > 1 ? 2 : 1); this.task = {}; }
  think(t) {
    const { r, o, task: k } = this, q = o.orders?.(t, this); if (q) { this.task = {}; if (q.to) q.to = this.route.next(this.p, q.to); return q; }
    const out = {}; if (k.go) { const d = Math.hypot(k.go[0] - this.p[0], k.go[1] - this.p[2]); if (d < .5 || k.left-- < 0) k.go = null; else out.to = this.route.next(this.p, k.go); }
    // the game's own odds: a stroll now and then, a look at someone near, a look around
    else if (!k.eat && r() < (o.stroll ?? 1 / 90)) { for (let i = 0; i < 10; i++) { const x = o.home[0] + (r() * 2 - 1) * o.range, z = o.home[1] + (r() * 2 - 1) * o.range; if (Math.hypot(x - .5, z - .5) > (o.keep ?? 2.2) && stand(this.w, Math.floor(x), Math.round(this.p[1]), Math.floor(z))) { k.go = [Math.floor(x) + .5, Math.floor(z) + .5]; k.left = 160; break; } } }
    else if (this.kind === 'sheep' && !k.eat && r() < 1 / 160 && this.w.get(Math.floor(this.p[0]), Math.round(this.p[1]) - 1, Math.floor(this.p[2])) === 'grass_block') k.eat = 1;
    if (k.eat) { out.eat = k.eat++; if (k.eat > 39) k.eat = 0; return out; }
    if (!(k.look > 0) && r() < .025) { const f = o.friends.map(f => typeof f === 'function' ? f() : [f.p[0], f.p[1] + (f.eye ?? 1.5), f.p[2]]).filter(p => Math.hypot(p[0] - this.p[0], p[2] - this.p[2]) < 7), a = (this.yaw + (r() - .5) * 160) * R; if (f.length && r() < .6) { k.at = f[Math.floor(r() * f.length)]; k.look = 40 + r() * 40; } else { k.at = [this.p[0] - Math.sin(a) * 4, this.p[1] + this.eye, this.p[2] + Math.cos(a) * 4]; k.look = 20 + r() * 20; } }
    if (k.look > 0) { k.look--; if (!k.go) out.look = k.at; } return out;
  }
  live(t) { const q = this.think(t), rel = this.extra.length ? wrap(this.head - this.body) : null; this.go(1, () => q); if (rel === null) return;
    const now = wrap(this.head - this.body), d = clamp(wrap(now - rel), -15, 15), x = this.extra.at(-1); if (Math.abs(wrap(now - rel)) > 15) x.head = this.head = this.body + rel + d; } // head and body turning opposite ways never add up to a jerk
}

/* ---- a player: keys and mouse ---- */
/** orders(t, self) returns { to: [x, z], look: [x, y, z], sprint, jump, crouch, attack }. The mouse moves in quick flicks with a small overshoot and a reaction time,
 *  the keys are W, A, S, D: he never slides sideways without the matching key, and he only sprints forwards. */
export class Pilot extends M.Body {
  constructor(w, p, yaw, orders, seed = 3) { super(w, p, yaw); this.r = rng(seed); this.orders = orders; this.route = new Route(w, 2); this.eye = 1.62; this.wait = 0; this.want = [yaw, 0]; this.crs = []; this.n = 0; }
  live(t) {
    const q = this.orders(t, this) || {}, { r } = this; this.n++; let i = { attack: q.attack, crouch: q.crouch, jump: q.jump }, dir = null; if (q.to) { const d = Math.hypot(q.to[0] - this.p[0], q.to[1] - this.p[2]); if (d > (this.stopped ? .55 : .22)) { const n = this.route.next(this.p, q.to); dir = Math.atan2(-(n[0] - this.p[0]), n[1] - this.p[2]) / R; this.stopped = false; } else this.stopped = true; }
    let ty = this.want[0], tp = this.want[1]; if (q.look) { const dx = q.look[0] - this.p[0], dz = q.look[2] - this.p[2]; ty = Math.atan2(-dx, dz) / R; tp = Math.atan2(this.p[1] + this.eye - q.look[1], Math.hypot(dx, dz)) / R; } else if (dir !== null) { ty = dir; tp = 6; }
    this.want = [ty, tp]; const ey = wrap(ty - this.yaw), ep = tp - this.pitch, e = Math.hypot(ey, ep);
    if (this.fl) { const f = this.fl, k = clamp(++f.i / f.n), s = k ** 3 * (10 - 15 * k + 6 * k * k); this.yaw = f.y + f.dy * s; this.pitch = f.p + f.dp * s; if (k >= 1) { this.fl = null; this.wait = 2 + Math.floor(r() * 4); } }
    else if (this.wait > 0) this.wait--; else if (e > 3) { const m = 1 + (r() - .4) * .09; this.fl = { i: 0, n: Math.max(2, Math.round((.1 + e * .0021) * 20)), y: this.yaw, p: this.pitch, dy: ey * m, dp: ep * m }; }
    else if (r() < .03) this.fl = { i: 0, n: 3, y: this.yaw, p: this.pitch, dy: (r() - .5) * 5, dp: (r() - .5) * 3 }; // a hand is never perfectly still
    this.pitch = clamp(this.pitch, -89, 89); if (dir !== null) { const a = Math.round(wrap(dir - this.yaw) / 45) * 45 * R; i.f = Math.round(Math.cos(a)); i.s = -Math.round(Math.sin(a)); i.sprint = !!q.sprint && i.f > 0 && !i.s; if (this.wall) i.jump = true; }
    this.tick(i, t); this.cr = clamp((this.cr || 0) + (q.crouch ? .5 : -.5)); this.crs.push(this.cr);
  }
  crouched(t) { const k = clamp(t * 20, 0, this.crs.length - 1.001), i = Math.floor(k); return this.crs[i] + (this.crs[i + 1] - this.crs[i]) * (k - i); }
}
/** Sneaking: the game's own bend. Call right after player.pose(). */
export function crouch(pl, k) { const g = v => v * k / 16; pl.head.position.y = g(4.2); pl.body.position.y = g(3.2); pl.body.rotation.x = .5 * k; for (const a of [pl.ra, pl.la]) { a.position.y = 2 / 16 + g(3.2); a.rotation.x += .4 * k; } for (const l of [pl.rl, pl.ll]) { l.position.z = g(4); l.position.y = 12 / 16 + g(.2); } pl.root.position.y -= .125 * k; }

/** Everyone together. still: places nobody can walk through, such as the viewer: [[x, z, half width]]. Bodies push each other aside like in the game. */
export function live(list, ticks, t0 = 0, still = [], each) {
  for (let i = 0; i < ticks; i++) { const t = t0 + i / 20; for (const o of list) o.live(t); each?.(t, i);
    const push = (o, x, z, reach, k) => { const dx = o.p[0] - x, dz = o.p[2] - z, d = Math.max(Math.abs(dx), Math.abs(dz)); if (d >= reach || d < .01) return; const s = Math.sqrt(d), f = Math.min(1, 1 / s) * .05 * k; o.v[0] += dx / s * f; o.v[2] += dz / s * f; };
    for (let a = 0; a < list.length; a++) { const A = list[a]; if (A.ghost) continue; for (const [x, z, h] of still) push(A, x, z, h + A.hw, 1.5); for (let b = a + 1; b < list.length; b++) { const B = list[b]; if (B.ghost || Math.abs(A.p[1] - B.p[1]) > 1.5) continue; const p = [...A.p]; push(A, B.p[0], B.p[2], A.hw + B.hw, A.kind === 'iron_golem' ? 0 : 1); push(B, p[0], p[2], A.hw + B.hw, B.kind === 'iron_golem' ? 0 : 1); } } }
}
