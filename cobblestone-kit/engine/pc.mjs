// Where the programs are on this computer (Windows PC, Mac or Linux/cloud). Does not touch the look. Override with CHROME, FFMPEG_DIR, PYTHON or GPU.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
export const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), work = process.env.WORK || path.join(root, 'work'); fs.mkdirSync(work, { recursive: true });
const win = process.platform === 'win32', mac = process.platform === 'darwin';
const first = (what, l) => l.find(p => p && fs.existsSync(p)) || (() => { throw new Error('Not found on this computer: ' + what); })();
const onPath = (...names) => names.flatMap(n => process.env.PATH.split(path.delimiter).map(d => path.join(d, win ? n + '.exe' : n)));
// What draws the picture: the graphics card on Windows and Mac, software in the cloud (which has none)
process.env.GPU ||= win ? 'd3d11' : mac ? 'metal' : 'swiftshader';
export const chrome = () => first('Google Chrome', [process.env.CHROME, ...(win ? ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'] : mac ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'] : ['/opt/pw-browsers/chromium', ...onPath('google-chrome', 'chromium', 'chromium-browser')])]);
const builds = win && fs.existsSync('C:/ffmpeg') ? fs.readdirSync('C:/ffmpeg').map(d => `C:/ffmpeg/${d}/bin`) : [], ff = first('ffmpeg', [...[process.env.FFMPEG_DIR, ...builds].map(d => d && path.join(d, win ? 'ffmpeg.exe' : 'ffmpeg')), ...onPath('ffmpeg')]);
process.env.PATH = path.dirname(ff) + path.delimiter + process.env.PATH; // so 'ffmpeg' works in every script started from here
// Python with numpy: on Windows the one that comes with Blender
const bl = 'C:/Program Files/Blender Foundation', blend = win && fs.existsSync(bl) ? fs.readdirSync(bl).flatMap(d => fs.readdirSync(`${bl}/${d}`).map(v => `${bl}/${d}/${v}/python/bin/python.exe`)) : [];
export const python = () => first('Python with numpy', [process.env.PYTHON, ...blend, ...(win ? [] : onPath('python3'))]);
