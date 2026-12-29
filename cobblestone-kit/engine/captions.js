// Captions in the Minecraft font on the see-through black background of the chat box.
// const c = await captions([{ t: 0, end: 2.1, text: 'Every *mob* moves like the real game' }]); c.draw(g, T);
// *word* turns yellow; {c:word} picks a colour code letter (a green, b aqua, c red, d pink, e yellow, 6 gold, 7 grey). With a voice, give words: [{ w, t, end }] instead of text.
import { image, clamp } from './mc.js';
const CODE = { a: '#55FF55', b: '#55FFFF', c: '#FF5555', d: '#FF55FF', e: '#FFFF55', f: '#FFFFFF', 6: '#FFAA00', 7: '#AAAAAA', 9: '#5555FF' }, dark = h => '#' + h.match(/\w\w/g).map(v => Math.floor(parseInt(v, 16) / 4).toString(16).padStart(2, '0')).join('');
export const LOOK = { px: 9, y: .635, box: .45, maxWidth: 104, maxWords: 4, padX: 4, padY: 3 }; // px: screen pixels per font pixel; y: middle of the caption, share of the height; box: opacity
export async function font() { // real letter widths, read from the font picture like the game does
  const im = await image('font/ascii'), c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const D = x.getImageData(0, 0, 128, 128).data, W = {}, tint = {};
  for (let k = 0; k < 256; k++) { let w = 0; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if (D[((k >> 4) * 8 + j) * 512 + ((k & 15) * 8 + i) * 4 + 3] > 0) w = i + 1; W[k] = k === 32 ? 4 : w + 1; }
  const fix = s => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\u2026/g, '...').replace(/[\u2013\u2014]/g, '-'), sheet = col => tint[col] ??= (() => { const q = document.createElement('canvas'); q.width = q.height = 128; const y = q.getContext('2d'); y.drawImage(im, 0, 0); y.globalCompositeOperation = 'source-in'; y.fillStyle = col; y.fillRect(0, 0, 128, 128); return q; })();
  const width = s => [...fix(s)].reduce((t, ch) => t + (W[ch.charCodeAt(0)] ?? 6), 0) - 1;
  return { width, write(g, s, x, y, px, col = '#FFFFFF') { g.imageSmoothingEnabled = false; for (const [c, o] of [[dark(col), 1], [col, 0]]) { let q = x + o * px; for (const ch of fix(s)) { const k = ch.charCodeAt(0); if (k < 256) g.drawImage(sheet(c), (k & 15) * 8, (k >> 4) * 8, 8, 8, q, y + o * px, 8 * px, 8 * px); q += (W[k] ?? 6) * px; } } } };
}
// a highlight may span several words: *normal video* colours both
const spread = s => s.replace(/\{(\w):([^}]+)\}/g, (_, c, t) => t.split(' ').map(w => `{${c}:${w}}`).join(' ')).replace(/\*([^*]+)\*/g, (_, t) => t.split(' ').map(w => `*${w}*`).join(' '));
const words = s => spread(s).trim().split(/\s+/).map(w => { let m; if (m = w.match(/^\{(\w):(.+)\}(\W*)$/)) return { w: m[2] + m[3], c: CODE[m[1]] }; if (m = w.match(/^(\W*)\*(.+)\*(\W*)$/)) return { w: m[1] + m[2] + m[3], c: CODE.e }; return { w }; });
/** Splits lines into short groups that never run off the screen and end at full stops. */
export function group(lines, F, o = LOOK) {
  const out = []; for (const L of lines) { let ws = L.words?.map(q => ({ ...words(q.w)[0], t: q.t, end: q.end })) || words(L.text); if (!L.words) { const n = ws.map(q => q.w.length + 2), s = n.reduce((a, b) => a + b, 0); let k = 0; ws.forEach((q, i) => { q.t = L.t + (L.end - L.t) * k / s; k += n[i]; q.end = L.t + (L.end - L.t) * k / s; }); }
    let cur = []; const flush = () => { if (cur.length) out.push({ t: cur[0].t, end: cur.at(-1).end, ws: cur }); cur = []; }; for (const q of ws) { if (cur.length && (cur.length >= o.maxWords || F.width([...cur, q].map(a => a.w).join(' ')) > o.maxWidth)) flush(); cur.push(q); if (/[.!?:,]$/.test(q.w)) flush(); } flush(); }
  out.forEach((a, i) => { const b = out[i + 1]; if (b && b.t - a.end < .35) a.end = b.t; else a.end += .15; }); return out;
}
export async function captions(lines, o = {}) {
  o = { ...LOOK, ...o }; const F = await font(), G = group(lines, F, o);
  return { groups: G, font: F, draw(g, t) {
    const a = G.find(q => t >= q.t && t < q.end); if (!a) return; const W = g.canvas.width, H = g.canvas.height, px = o.px, s = a.ws.map(q => q.w).join(' '), w = F.width(s) * px, k = clamp((t - a.t) / .09), z = .9 + .1 * (1 - (1 - k) ** 3); // small pop when a new group appears
    g.save(); g.translate(Math.round(W / 2), Math.round(H * o.y)); g.scale(z, z); let x = -Math.round(w / 2); g.fillStyle = `rgba(0,0,0,${o.box})`; g.fillRect(x - o.padX * px, -(4 + o.padY) * px, w + (o.padX * 2) * px, (8 + o.padY * 2 - 1) * px); for (const q of a.ws) { F.write(g, q.w, x, -4 * px, px, q.c); x += (F.width(q.w) + 5) * px; } g.restore();
  } };
}
