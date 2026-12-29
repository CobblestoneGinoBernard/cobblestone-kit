// The three kinds of video: short (1080x1920), wide (1920x1080, a normal YouTube video) and 360 (all around the viewer).
// const stage = new Stage(); ... stage.draw(scene, cam, { fp, cross, say: g => cap.draw(g, T) }) returns the finished frame.
import * as THREE from 'three'; import { image } from './mc.js'; import { FOG } from './land.js';
export const FORMATS = {
  short: { W: 1080, H: 1920, fov: 58, portrait: true, captions: { px: 9, y: .635, maxWidth: 104, maxWords: 4 } },
  wide: { W: 1920, H: 1080, fov: 50, portrait: false, captions: { px: 7, y: .84, maxWidth: 190, maxWords: 7 } },
  360: { W: 5760, H: 2880, face: 1920, fov: 90, portrait: false, captions: { px: 6, y: .5, maxWidth: 150, maxWords: 5 } } };
if (new URLSearchParams(location.search).get('q')) Object.assign(FORMATS[360], { W: 2880, H: 1440, face: 960 }); // PREVIEW=1: a quick look, never for YouTube
export const NAME = new URLSearchParams(location.search).get('f') || 'short', F = { name: NAME, round: NAME === '360', ...FORMATS[NAME] };
const SAY = { w: 1024, h: 128, tilt: -13, deg: 62, turns: [0, 120, 240] }; // 360: the caption hangs a little below the horizon and repeats three times around, so it's readable wherever you look
export class Stage {
  constructor() {
    this.gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); this.gl.outputColorSpace = THREE.LinearSRGBColorSpace; this.gl.setPixelRatio(1); this.gl.setSize(F.W, F.H, false); this.gl.autoClear = false; FOG.round.value = F.round ? 1 : 0;
    this.cv = document.createElement('canvas'); this.cv.width = F.round ? SAY.w : F.W; this.cv.height = F.round ? SAY.h : F.H; this.g = this.cv.getContext('2d'); if (!F.round) return;
    // six square views, a hair wider than 90 degrees so they overlap and join without lines
    const wide = 1 + 4 / F.face; this.wide = wide; this.faces = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(d => { const c = new THREE.PerspectiveCamera(Math.atan(wide) * 360 / Math.PI, 1, .05, 700); c.up.set(0, d[1] ? 0 : 1, d[1] ? 1 : 0); return { d, c, rt: new THREE.WebGLRenderTarget(F.face, F.face, { samples: 4, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }) }; }); this.tx = new THREE.CanvasTexture(this.cv); this.tx.generateMipmaps = false; this.tx.minFilter = THREE.LinearFilter;
    const k = Math.tan(SAY.deg / 2 * Math.PI / 180); this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { m: { value: this.faces.map(f => f.rt.texture) }, e: { value: 1 / wide }, c: { value: this.tx }, yaw: { value: 0 }, k: { value: new THREE.Vector2(k, k * SAY.h / SAY.w) }, hide: { value: 0 }, tilt: { value: SAY.tilt * Math.PI / 180 }, turn: { value: SAY.turns.map(a => a * Math.PI / 180) } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `uniform sampler2D m[6]; uniform sampler2D c; uniform float e; uniform float yaw,tilt,hide; uniform vec2 k; uniform float turn[3]; varying vec2 v;
        vec3 see(vec3 d){ vec3 q=abs(d); if(q.x>=q.y&&q.x>=q.z){ vec2 u=vec2(d.x>0.?d.z:-d.z,d.y)/q.x*e*.5+.5; return d.x>0.?texture2D(m[0],u).rgb:texture2D(m[1],u).rgb; } if(q.y>=q.z){ vec2 u=vec2(d.y>0.?d.x:-d.x,d.z)/q.y*e*.5+.5; return d.y>0.?texture2D(m[2],u).rgb:texture2D(m[3],u).rgb; } vec2 u=vec2(d.z>0.?-d.x:d.x,d.y)/q.z*e*.5+.5; return d.z>0.?texture2D(m[4],u).rgb:texture2D(m[5],u).rgb; }
        void main(){ float a=(v.x-.5)*6.28318530718, b=(v.y-.5)*3.14159265359; float y=yaw+a; gl_FragColor=vec4(see(vec3(sin(y)*cos(b),sin(b),-cos(y)*cos(b))),1.);
        for(int i=0;i<3;i++){ if(i==0&&hide>.5) continue; float q=a-turn[i]; vec3 d=vec3(sin(q)*cos(b),sin(b),cos(q)*cos(b)); float s=sin(tilt),o=cos(tilt); d=vec3(d.x,d.y*o-d.z*s,d.z*o+d.y*s); if(d.z<.1) continue; vec2 u=d.xy/d.z/k; if(abs(u.x)<1.&&abs(u.y)<1.){ vec4 t=texture2D(c,u*.5+.5); gl_FragColor.rgb=mix(gl_FragColor.rgb,t.rgb/max(t.a,.001),t.a); } } }` });
    this.tx.premultiplyAlpha = true; this.quad = new THREE.Scene(); this.quad.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat)); this.quad.children[0].frustumCulled = false; this.flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  async load() { this.cross = await image('gui/sprites/hud/crosshair'); }
  /** Camera for a flat video: like a normal one. For 360: only the place and the direction of the middle count, the horizon stays level. */
  camera(cam, at, look, fov) { cam.position.set(...at); cam.fov = fov || F.fov; cam.aspect = F.W / F.H; cam.up.set(0, 1, 0); cam.lookAt(look[0], F.round ? at[1] : look[1], look[2]); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }
  draw(scene, cam, { fp, cross, say, side, clear = 0 } = {}) {
    const { gl, g } = this; gl.setClearColor(clear); if (F.round) {
      const d = cam.getWorldDirection(new THREE.Vector3()); this.mat.uniforms.yaw.value = Math.atan2(d.x, -d.z); for (const f of this.faces) { f.c.position.copy(cam.position); f.c.lookAt(cam.position.x + f.d[0], cam.position.y + f.d[1], cam.position.z + f.d[2]); gl.setRenderTarget(f.rt); gl.clear(); gl.render(scene, f.c); } gl.setRenderTarget(null); this.mat.uniforms.hide.value = side ? 1 : 0; /* side: no caption in the middle, because the line hangs above whoever says it */ g.clearRect(0, 0, SAY.w, SAY.h); say?.(g); this.tx.needsUpdate = true; gl.clear(); gl.render(this.quad, this.flat); return gl.domElement; }
    gl.clear(); gl.render(scene, cam); if (fp) fp.render(gl); g.drawImage(gl.domElement, 0, 0); if (cross) { const n = F.portrait ? 60 : 45; g.save(); g.imageSmoothingEnabled = false; g.globalCompositeOperation = 'difference'; g.drawImage(this.cross, F.W / 2 - n / 2, F.H / 2 - n / 2, n, n); g.restore(); } say?.(g); return this.cv;
  }
}
