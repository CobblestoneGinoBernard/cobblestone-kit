// Makes the thumbnails of one video: node thumbnails/make.mjs <video> [1,2,3] [out folder]   (from cobblestone-kit/)
// thumbnails/<video>.js exports init() and shots = { 1: async () => canvas, ... }. The pictures go to ../thumbnails/<video>/<n>.jpg, 1920 x 1080 and under 2 MB.
// REF=origin/<branch> in front: read the engine files from another branch, for a video that is still being made there. Nothing is changed on that branch.
import http from 'http'; import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import puppeteer from 'puppeteer-core'; import { chrome, root } from '../engine/pc.mjs';
const [, , name, which, dir] = process.argv, REF = process.env.REF, out = path.resolve(dir || path.join(root, '../thumbnails', name)), type = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
const read = p => { if (REF && /^\/engine\/[\w-]+\.js$/.test(p)) try { return execFileSync('git', ['show', `${REF}:cobblestone-kit${p}`], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1e8 }); } catch { /* not on that branch: use ours */ } return fs.readFileSync(path.join(root, p)); };
const srv = http.createServer((q, r) => { const p = path.posix.normalize(decodeURIComponent(q.url.split('?')[0])); let d = null; try { d = read(p); } catch { } r.writeHead(d ? 200 : 404, { 'content-type': type[path.extname(p)] || 'application/octet-stream' }); r.end(d); }).listen(0);
const br = await puppeteer.launch({ executablePath: chrome(), protocolTimeout: 9e5, args: ['--no-sandbox', '--use-gl=angle', `--use-angle=${process.env.GPU}`, ...(process.env.GPU === 'swiftshader' ? ['--enable-unsafe-swiftshader'] : []), '--ignore-gpu-blocklist'] });
let bad = 0; try {
  const p = await br.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.stack || e.message)); p.on('console', m => /error|warn/.test(m.type()) && console.log(m.text().slice(0, 900)));
  await p.goto(`http://localhost:${srv.address().port}/thumbnails/page.html?s=${name}&f=wide`); await p.waitForFunction('window.ready', { timeout: 6e5 }); const e = await p.evaluate('window.err'); if (e) throw new Error(e); fs.mkdirSync(out, { recursive: true });
  for (const k of which ? which.split(',') : await p.evaluate('Object.keys(m.shots)')) {
    const s = await p.evaluate(async k => { const c = await m.shots[k](); let q = .95, u; do { u = c.toDataURL('image/jpeg', q); q -= .04; } while (u.length * .75 > 1.95e6 && q > .5); return u.slice(23); }, k), b = Buffer.from(s, 'base64'); fs.writeFileSync(`${out}/${k}.jpg`, b); console.log(`${out}/${k}.jpg`, Math.round(b.length / 1024) + ' KB'); }
} catch (e) { console.log(e.message); bad = 1; } await br.close(); srv.close(); process.exit(bad);
