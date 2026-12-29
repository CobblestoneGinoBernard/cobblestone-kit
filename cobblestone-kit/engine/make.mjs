// One finished video on this PC: node engine/make.mjs <scene> <short|wide|360> out.mp4   (same steps as make.sh)
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { root, work, python } from './pc.mjs';
const [, , S, F, out] = process.argv, set = { short: [60, 4], wide: [60, 4], 360: [60, 3] }[F]; if (!S || !out || !set) { console.log('node engine/make.mjs <scene> <short|wide|360> out.mp4'); process.exit(1); }
if (process.env.PREVIEW) set[0] /= 4; // PREVIEW=1 node engine/make.mjs ...: a quarter of the picture at 15 frames a second
const O = path.resolve(out), T = fs.mkdtempSync(path.join(work, 'mk')), keep = path.join(work, `${S}-${F}${process.env.PREVIEW ? '-preview' : ''}-picture.mp4`), a = path.join(T, 'a.mp4'), b = path.join(T, 'b.mp4'), run = (c, args, o = {}) => execFileSync(c, args, { cwd: root, stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1e8, ...o }).toString();
try { fs.mkdirSync(path.dirname(O), { recursive: true });
  const P = process.env.PICTURE; if (P) { fs.copyFileSync(P, a); fs.copyFileSync(P + '.json', a + '.json'); } else console.log(run('node', ['engine/render.mjs', S, 'video', String(set[0]), a, process.env.WORKERS || String(set[1])], { env: { ...process.env, FORMAT: F } }).trim());
  try { finish(); } catch (e) { fs.renameSync(a, keep); fs.renameSync(a + '.json', keep + '.json'); console.log(`The picture is ready and kept, only the last steps failed. Fix them and run again with PICTURE=${keep} in front.`); throw e; } // never render twice
} finally { fs.rmSync(T, { recursive: true, force: true }); }
function finish() { run(python(), ['engine/mix.py', a, b]);
  if (F === '360') { const o = { cwd: path.join(root, 'tools') }; run(python(), ['spatialmedia', '-i', b, O], o); if (!run(python(), ['spatialmedia', O], o).includes('ProjectionType = equirectangular')) throw new Error('360 label missing'); console.log('360 label: ok'); } else fs.copyFileSync(b, O);
  console.log(run('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,width,height,r_frame_rate,duration', '-of', 'csv=p=0', O]).trim()); }
