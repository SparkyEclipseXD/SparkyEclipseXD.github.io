{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const step = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const seeded = s => () => (s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6D2B79F5 | 0, ((s ^ s >>> 14) >>> 0) / 2 ** 32);

/* ---------- flat vector clouds: one silhouette, plus itself shifted and clipped for the shaded side ---------- */
let uid = 0;
const SHAPES = {
  bank: { box: [640, 460], c: [[60,210,205],[270,285,115],[395,345,88],[500,398,60],[575,432,38]], p: 'M0 210L270 285L400 345L500 398L640 460H-160V210Z', s: [-70, 120] },
  wisp: { box: [640, 290], c: [[500,120,112],[606,150,120],[385,165,66],[312,198,42],[245,222,28]], p: 'M0 288Q150 236 245 210L385 150L640 110V214Q330 226 0 288Z', s: [60, 74] },
  puff: { box: [700, 130], c: [[350,72,68],[262,92,44],[436,92,46],[160,108,26],[560,108,26]], p: 'M0 130Q90 116 160 100L350 60L560 100Q620 118 700 130Z', s: [6, 52] },
};
function cloud(kind, css, depth, flip, far) {
  const { box, c, p, s } = SHAPES[kind], id = 'k' + uid++;
  const body = `<path d="${p}"/>` + c.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('');
  return `<svg viewBox="0 0 ${box}" data-depth="${depth}" class="${far ? 'far' : ''}" style="${css}"><g ${flip ? `transform="translate(${box[0]} 0) scale(-1 1)"` : ''}><clipPath id="${id}">${body}</clipPath><g class="a">${body}</g><g clip-path="url(#${id})"><g class="b" transform="translate(${s})">${body}</g></g></g></svg>`;
}
$('.back').innerHTML =
  cloud('puff', 'width:44vw;left:24vw;bottom:15vh', 8, 0, 1) +
  cloud('wisp', 'width:max(30vw,250px);left:-7vw;top:11vh', 14, 1, 1) +
  cloud('wisp', 'width:max(24vw,190px);right:-5vw;top:-7vh', 12, 0, 1);
$('.front').innerHTML =
  cloud('bank', 'width:max(27vw,230px);left:-5vw;bottom:-5vh', 34, 0) +
  cloud('bank', 'width:max(33vw,270px);right:-6vw;bottom:-4vh', 44, 1);
$('footer .clouds').innerHTML =
  cloud('wisp', 'width:max(34vw,240px);right:-2vw;top:34%', 0, 0, 1) + cloud('puff', 'width:max(30vw,220px);left:6vw;top:40%', 0, 0, 1);

/* billowing divider between bands; colours listed back to front */
for (const el of $$('[data-puff]')) {
  const cols = el.dataset.puff.split(',');
  el.innerHTML = `<svg viewBox="0 0 1440 200" preserveAspectRatio="none">` + cols.map((col, i) => {
    const r = seeded(91 + i * 37 + cols.length), y = 200 - (cols.length - 1 - i) * (110 / cols.length) - 40;
    let d = '', x = -60;
    while (x < 1500) { const q = 46 + r() * 64; d += `<ellipse cx="${x}" cy="${y + 34}" rx="${q}" ry="${q * .85}"/>`; x += q * 1.25; }
    return `<g fill="${col}">${d}<rect y="${y + 30}" width="1440" height="200"/></g>`;
  }).join('') + '</svg>';
}

/* stars and corona */
{
  const r = seeded(7);
  for (const el of $$('.stars')) {
    let g = '';
    for (let i = 0; i < 130; i++) g += `<circle cx="${(r() * 100).toFixed(2)}%" cy="${(r() ** 1.4 * 100).toFixed(2)}%" r="${(.5 + r() ** 5 * 2).toFixed(2)}" opacity="${(.3 + r() * .7).toFixed(2)}"/>`;
    el.innerHTML = `<svg width="100%" height="100%" fill="#d9f6ff" aria-hidden="true">${g}</svg>`;
  }
  let rays = '';
  for (let i = 0; i < 84; i++) {
    const a = i / 84 * 360 + r() * 4, len = 128 + r() ** 2.4 * 150 + 34 * Math.abs(Math.cos(a / 57.3)), w = 5 + r() * 9;
    rays += `<path transform="rotate(${a.toFixed(1)})" d="M-${w.toFixed(1)}-92Q-1-${(len * .7).toFixed(0)} 0-${len.toFixed(0)}Q1-${(len * .7).toFixed(0)} ${w.toFixed(1)}-92Z"/>`;
  }
  $('.corona').innerHTML = `<defs><radialGradient id="cg" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="280"><stop offset=".34" stop-color="#fff"/><stop offset=".5" stop-color="#9df4ff" stop-opacity=".6"/><stop offset="1" stop-color="#22a6ff" stop-opacity="0"/></radialGradient></defs><g fill="url(#cg)" opacity=".75">${rays}</g>`;
}

/* ---------- block models ---------- */
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
class Model {
  constructor(seed) { this.m = new Map(); this.r = seeded(seed); this.loose = []; }
  // glow: 0 = lit normally, 0..1 = self-lit, 2 = window that switches on at night
  set(x, y, z, c, glow = 0, stud = 0) { this.m.set(x + ',' + y + ',' + z, { x, y, z, c, glow, stud }); return this; }
  box(x0, y0, z0, w, h, d, c, stud) {
    for (let x = x0; x < x0 + w; x++) for (let y = y0; y < y0 + h; y++) for (let z = z0; z < z0 + d; z++) this.set(x, y, z, c, 0, stud && y === y0 + h - 1);
    return this;
  }
  isle(R, D, { top = '#38a9ff', rim = '#0f7dff', rock = '#0560f2' } = {}) {
    const w = [0, 1, 2].map(() => this.r() * 6.3), col = {};
    for (let x = -R - 2; x <= R + 2; x++) for (let z = -R - 2; z <= R + 2; z++) {
      const a = Math.atan2(z, x), edge = R + Math.sin(a * 3 + w[0]) * .9 + Math.sin(a * 5 + w[1]) * .6, q = Math.hypot(x, z) / edge;
      if (q > 1) continue;
      // clumped spikes, so the underside hangs in chunks instead of a smooth cone
      const key = (x >> 1) + ',' + (z >> 1), n = col[key] ??= this.r();
      const deep = Math.max(2, Math.round((1 - q) ** .85 * D * (.72 + n * .5) + n * 2.6));
      for (let y = 0; y > -deep; y--) this.set(x, y, z, y === 0 ? top : y === -1 ? rim : rock, 0, y === 0);
    }
    return this;
  }
  tower(x, z, w, h, c = '#0d6bff') {
    this.box(x, 1, z, w, h, w, c, 1);
    for (let y = 3; y < h; y += 3) for (let i = 1; i < w - 1; i += 2) {
      if (this.r() < .8) this.set(x + i, y, z + w - 1, '#4db8ff', 2);
      if (this.r() < .8) this.set(x + w - 1, y, z + i, '#4db8ff', 2);
      if (this.r() < .8) this.set(x + i, y, z, '#4db8ff', 2);
      if (this.r() < .8) this.set(x, y, z + i, '#4db8ff', 2);
    }
    return this;
  }
  // loose blocks that drift upwards forever
  rise(n, spread, y, height, c, size = .5) {
    for (let i = 0; i < n; i++) { const a = this.r() * 6.3, q = this.r() ** .5 * spread; this.loose.push([Math.cos(a) * q, y, Math.sin(a) * q, ...hex(c), .8, this.r(), height, size * (.5 + this.r())]); }
    return this;
  }
  data() {
    const cubes = [], studs = [], cubeMask = [], studMask = [], has = (x, y, z) => this.m.has(x + ',' + y + ',' + z);
    for (const { x, y, z, c, glow, stud } of this.m.values()) {
      if (has(x+1,y,z) && has(x-1,y,z) && has(x,y+1,z) && has(x,y-1,z) && has(x,y,z+1) && has(x,y,z-1)) continue;
      const rnd = this.r(), row = [x, y, z, ...hex(c), glow, rnd, 0, 1];
      cubes.push(...row);
      // one bit per neighbour, so the shader can darken the corners where blocks meet
      let mask = 0;
      for (let i = 0; i < 27; i++) if (has(x + i % 3 - 1, y + (i / 3 | 0) % 3 - 1, z + (i / 9 | 0) - 1)) mask |= 1 << i;
      cubeMask.push(mask);
      if (stud && !has(x, y + 1, z)) { studs.push(...row); studMask.push(1 << 27); }
    }
    for (const l of this.loose) { cubes.push(...l); cubeMask.push(0); }
    return [[cubes, cubeMask], [studs, studMask]].map(([a, m]) => [new Float32Array(a), new Uint32Array(m)]);
  }
}

const castle = new Model(5).isle(10, 15).tower(-3, -3, 6, 13).tower(-8, 0, 4, 6, '#0a78ff').tower(4, 1, 4, 8, '#0a78ff').tower(1, 5, 3, 3, '#1c8bff');
castle.box(-3, 14, -3, 2, 1, 2, '#1c8bff', 1).box(1, 14, -3, 2, 1, 2, '#1c8bff', 1).box(-3, 14, 1, 2, 1, 2, '#1c8bff', 1).box(1, 14, 1, 2, 1, 2, '#1c8bff', 1);
const outpost = new Model(12).isle(6, 9).tower(-2, -2, 4, 7).tower(2, 1, 3, 3, '#0a78ff');

const rapture = new Model(23).isle(9, 11, { top: '#2f8dff', rim: '#1467f0', rock: '#0c47c9' }).box(-4, 1, -2, 9, 1, 5, '#1b74ff', 1);
for (let i = -7; i <= 7; i++) for (let j = -1; j <= 1; j++) for (let z = -1; z <= 1; z++) {
  rapture.set(i + j, 11 + i, z, '#eefdff', .6); rapture.set(i + j, 11 - i, z, '#22e6ff', .5);
}
rapture.rise(60, 8, 1, 24, '#7ceeff', .55);

const clover = new Model(31);
for (let x = -10; x <= 10; x++) for (let z = -7; z <= 7; z++) {
  const a = Math.abs(x);
  clover.set(x, a > 1 ? 1 : 0, z, '#0d3fb8');
  if (a <= 9 && Math.abs(z) <= 6) {
    const h = a === 0 ? 1 : a < 2 ? 2 : a < 7 ? 3 : 2;                       // pages swell either side of the spine
    for (let y = 1; y <= h; y++) clover.set(x, y, z, a === 0 ? '#8fc6f0' : '#eaf8ff', .1);
    if (a > 1 && a < 9 && Math.abs(z) < 6 && z % 2 && (a + z * 3) % 7) clover.set(x, h, z, '#6fb4ee', .1);
  }
}
for (const sx of [-1, 1]) for (const sz of [-1, 1]) clover.box(sx * 10, 1, sz > 0 ? 6 : -7, 1, 2, 2, '#ffb42e');
for (let x = -9; x <= 9; x++) for (let y = -9; y <= 9; y++) {
  const a = Math.abs(x), b = Math.abs(y), leaf = Math.hypot(a - 5.6, b - 2.9) < 2.75 || Math.hypot(a - 2.9, b - 5.6) < 2.75 || (a + b < 7.500 && a > 0 && b > 0);
  if (leaf || a + b < 2) for (let z = 0; z < 2; z++) clover.set(x, y + 16, z, Math.abs(a - b) < 1 && a < 5 ? '#8dffc0' : '#27d873', .42);
}
for (const [x, y] of [[0,-2],[0,-3],[0,-4],[0,-5],[0,-6],[1,-7],[1,-8],[2,-9],[2,-10]]) for (let z = 0; z < 2; z++) clover.set(x, y + 16, z, '#17a857', .3);
clover.rise(54, 8, 3, 20, '#6dffab', .5);

const cup = new Model(44);
for (let x = -9; x <= 9; x++) for (let z = -9; z <= 9; z++) {
  const q = Math.hypot(x, z);
  if (q < 9.300) cup.set(x, 0, z, q > 8 ? '#0a8be0' : '#0074bd');
  for (let y = 1; y <= 9; y++) { const R = y < 2 ? 4.3 : y < 4 ? 5.4 : 6.3; if (q < R && (q > R - 1.5 || y < 2)) cup.set(x, y, z, y === 9 ? '#4bb7f5' : '#0a86d6'); }
  if (q < 4.900) cup.set(x, 8, z, '#5a2c1a');
}
for (const [x, y] of [[7,8],[8,8],[9,7],[9,6],[9,5],[8,4],[7,4],[6,4]]) cup.box(x, y, -1, 1, 1, 2, '#0a86d6');
cup.rise(46, 3.600, 9, 15, '#ea2d2e', 1.15);

// the Luau logo: a slab with raised pixels on both faces
const slab = new Model(52).box(-11, -11, -1, 23, 23, 3, '#0094ff');
const pixels = ['1..............', '1..1.1.111.1.1.', '1..1.1...1.1.1.', '1..1.1.111.1.1.', '1..1.1.1.1.1.1.', '111.11.111..11.'];
const raise = (x, y) => { slab.set(x, y, 2, '#ffffff', .45); slab.set(-x, y, -2, '#ffffff', .45); };
pixels.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '1') raise(i - 8, -3 - j); }));
for (let x = 4; x < 9; x++) for (let y = 4; y < 9; y++) raise(x, y);

/* ---------- tiny WebGL2 block renderer ---------- */
// Same vertex shader twice: once from the camera, once from the light for the shadow map.
const VS = light => `#version 300 es
${light ? '#define LIGHT' : ''}
layout(location=0)in vec3 v;layout(location=1)in vec3 n;layout(location=2)in vec3 p;layout(location=3)in vec3 c;layout(location=4)in vec4 q;layout(location=5)in uint m;
uniform mat3 R;uniform vec2 C,res;uniform float S,B,t,Z,mid;out vec3 vc,vn,vl,vs;out vec2 uv;out float vg;flat out vec4 vA;
const vec3 L=normalize(vec3(.62,.72,.3)),Lx=normalize(cross(vec3(0,1,0),L)),Ly=cross(L,Lx);
int has(ivec3 d){d+=1;return int(m>>uint(d.x+d.y*3+d.z*9)&1u);}
float ao(ivec3 N,ivec3 U,ivec3 W){int a=has(N+U),b=has(N+W);return a+b==2?0.:float(3-a-b-has(N+U+W))/3.;}
void main(){vec3 o=p;float s=q.w,r=q.y;
 if(q.z>0.){float f=fract(t*.09*(.6+r)+r*7.);o.y+=f*q.z;s*=sin(f*3.1416);}
 float b=clamp(B*1.7-r*.7,0.,1.);b*=b;
 vec3 d=normalize(p+vec3(sin(r*91.),cos(r*57.)+.3,sin(r*33.)));o+=d*b*(8.+r*26.);
 float a=b*(r*9.+3.);mat3 T=mat3(cos(a),sin(a),0,-sin(a),cos(a),0,0,0,1);
 vec3 w=R*(o+T*v*s*(1.-b*.75));vn=R*T*n;
 vec3 lw=w-R*vec3(0,mid,0);
#ifdef LIGHT
 gl_Position=vec4(dot(lw,Lx)/25.,dot(lw,Ly)/25.,-dot(lw,L)/50.,1.);
#else
 lw+=vn*.22;vs=vec3(dot(lw,Lx)/25.,dot(lw,Ly)/25.,-dot(lw,L)/50.)*.5+.5;
 float k=1./(1.-w.z*.007);
 gl_Position=vec4((C+w.xy*S*k)/res*2.-1.,-w.z*.008+Z,1.);
 ivec3 N=ivec3(round(n)),U=N.x!=0?ivec3(0,1,0):ivec3(1,0,0),W=N.z!=0?ivec3(0,1,0):ivec3(0,0,1);
 vA=vec4(1);
 if((m>>27u)>0u)vA=vec4(v.y<.6?.35:1.);
 else if(m>0u)vA=mix(vec4(ao(N,-U,-W),ao(N,U,-W),ao(N,-U,W),ao(N,U,W)),vec4(1),min(b*6.,1.));
 uv=vec2(dot(v,vec3(U)),dot(v,vec3(W)))+.5;
 vc=c;vl=v;vg=q.x;
#endif
}`;
const FS = `#version 300 es
precision highp float;precision highp sampler2DShadow;in vec3 vc,vn,vl,vs;in vec2 uv;in float vg;flat in vec4 vA;uniform float N,F,H;uniform vec3 fog;uniform sampler2DShadow map;out vec4 o;
void main(){vec3 n=normalize(vn);float d=dot(n,normalize(vec3(.62,.72,.3)))*.5+.5;
 float sh=1.;
 if(H>0.&&all(greaterThan(vs,vec3(0)))&&all(lessThan(vs,vec3(1)))){sh=0.;
  for(int i=0;i<4;i++)sh+=texture(map,vec3(vs.xy+(vec2(i&1,i>>1)-.5)*.0022,vs.z-.0012))*.25;}
 d=mix(min(d,d*.3+.17),d,mix(sh,1.,N*.6));
 vec3 lit=mix(vc*vec3(.36,.5,.8),min(vc*1.12+vec3(.05,.09,.06),1.),smoothstep(.12,.95,d));
 float ao=mix(mix(vA.x,vA.y,uv.x),mix(vA.z,vA.w,uv.x),uv.y);ao=mix(.5,1.,ao);
 vec3 a=abs(vl);float e=max(min(a.x,a.y),max(min(a.y,a.z),min(a.x,a.z)));lit*=1.+.09*smoothstep(.43,.47,e)*(1.-smoothstep(.06,.11,fwidth(vl.x)+fwidth(vl.y)+fwidth(vl.z)-fwidth(e)*.5));
 lit*=ao;
 vec3 dark=lit*vec3(.2,.32,.62)+vec3(.02,.2,.34)*max(n.y,0.)*max(n.y,0.)*ao;
 vec3 col=mix(lit,dark,N);
 if(vg>1.5)col=mix(lit,vec3(.78,.98,1.),N);else col=mix(col,vc,vg);
 o=vec4(mix(col,fog,F),1.);}`;
const SHADOW_FS = `#version 300 es
precision lowp float;void main(){}`;
const SHADOW = 1024;
const CUBE = [], STUD = [];
for (const ax of [0, 1, 2]) for (const s of [-1, 1]) for (const [a, b] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]) {
  const v = [0, 0, 0], n = [0, 0, 0]; v[ax] = s * .5; v[(ax + 1) % 3] = a * .5; v[(ax + 2) % 3] = b * .5; n[ax] = s; CUBE.push(...v, ...n);
}
for (let i = 0; i < 12; i++) {
  const P = j => [Math.cos(j / 12 * 6.2832), Math.sin(j / 12 * 6.2832)], [a, b] = P(i), [c, d] = P(i + 1), r = .3, y0 = .5, y1 = .72;
  for (const [x, y, z] of [[a,y0,b],[c,y0,d],[c,y1,d],[a,y0,b],[c,y1,d],[a,y1,b]]) STUD.push(x * r, y, z * r, x, 0, z);
  for (const [x, z] of [[0,0],[a,b],[c,d]]) STUD.push(x * r, y1, z * r, 0, 1, 0);
}

const stages = [];
class Stage {
  constructor(canvas, items, night = 0) {
    Object.assign(this, { canvas, items, night, on: false, w: 0 });
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
    if (!gl) return;
    const link = (vs, fs, names) => {
      const pr = gl.createProgram();
      for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(pr, s); }
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(pr) || pr); return; }
      return { pr, u: Object.fromEntries(names.map(k => [k, gl.getUniformLocation(pr, k)])) };
    };
    this.cam = link(VS(0), FS, ['R', 'C', 'res', 'S', 'B', 't', 'Z', 'N', 'F', 'H', 'fog', 'mid']);
    this.sun = link(VS(1), SHADOW_FS, ['R', 'B', 't', 'mid']);
    if (!this.cam || !this.sun) { this.gl = null; return; }
    gl.enable(gl.DEPTH_TEST);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW);
    const tex = gl.getParameter(gl.TEXTURE_BINDING_2D);
    for (const [k, v] of [['MIN_FILTER', gl.LINEAR], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE], ['COMPARE_MODE', gl.COMPARE_REF_TO_TEXTURE]]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], v);
    this.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0); gl.drawBuffers([gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const buf = d => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); return b; };
    const geo = [CUBE, STUD].map(g => [buf(new Float32Array(g)), g.length / 6]), seen = new Map();
    const at = (l, size, stride, off, div) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(l, div); };
    for (const it of items) {
      if (!seen.has(it.model)) { const d = it.model.data(); seen.set(it.model, d.map(([arr, mask], i) => {
        const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, geo[i][0]); at(0, 3, 6, 0, 0); at(1, 3, 6, 3, 0);
        buf(arr); at(2, 3, 10, 0, 1); at(3, 3, 10, 3, 1); at(4, 4, 10, 6, 1);
        buf(mask); gl.enableVertexAttribArray(5); gl.vertexAttribIPointer(5, 1, gl.UNSIGNED_INT, 0, 0); gl.vertexAttribDivisor(5, 1);
        return [vao, geo[i][1], arr.length / 10];
      })); }
      Object.assign(it, { parts: seen.get(it.model), b: still ? 0 : 1, born: 0, hit: 0, vel: 0, spin: it.spin ?? 0, tilt: it.tilt ?? .3, fog: it.fog ?? 0 });
    }
    stages.push(this);
    new ResizeObserver(() => { this.size(); this.draw(performance.now() / 1000); }).observe(canvas);
    new IntersectionObserver(e => { this.on = e.at(-1).isIntersecting; }, { rootMargin: '-8% 0px' }).observe(canvas);
  }
  size() { const d = Math.min(devicePixelRatio || 1, 2); this.w = this.canvas.clientWidth; this.h = this.canvas.clientHeight; this.canvas.width = this.w * d; this.canvas.height = this.h * d; }
  draw(t, dt = 0) {
    const { gl, cam, sun } = this, u = cam.u; if (!this.w) return;
    if (still) t = 3;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(cam.pr);
    gl.uniform2f(u.res, this.w, this.h); gl.uniform1f(u.t, t); gl.uniform1f(u.N, this.night);
    const n = this.night; gl.uniform3f(u.fog, .02 + .02 * n, .68 - .46 * n, 1 - .38 * n);
    for (const it of this.items) {
      if (!still) {
        it.born ||= t;
        it.b = 1 - step(0, 1.9, t - it.born - (it.wait ?? 0));
        if (it.hit) { const k = (t - it.hit) / 1.5; if (k < 1) it.b = Math.max(it.b, .62 * Math.sin(Math.PI * k ** .45)); else it.hit = 0; }
        if (!it.held) { it.vel *= .94 ** (dt * 60); it.rot += (it.spin + it.vel) * dt; }
      }
      const [x, y, S] = it.at(this.w, this.h), py = this.h - y + (still ? 0 : Math.sin(t * .8 + (it.wait ?? 0) * 9) * S * .5);
      const rot = it.sway && !still ? it.rot + Math.sin(t * .45) * it.sway : it.rot;
      const c = Math.cos(rot), s = Math.sin(rot), C = Math.cos(it.tilt), T = Math.sin(it.tilt);
      it.px = [x, y, S * 13];
      const A = [c, s * T, -s * C], B = [0, C, T], cr = Math.cos(it.roll ?? 0), sr = Math.sin(it.roll ?? 0), mid = it.mid ?? 0;
      const R = [...A.map((a, i) => a * cr + B[i] * sr), ...A.map((a, i) => B[i] * cr - a * sr), s, -c * T, c * C];
      const blocks = () => { for (const [vao, verts, count] of it.parts) if (count) { gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, verts, count); } };
      if (!it.fog) {
        gl.useProgram(sun.pr); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, SHADOW, SHADOW); gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.uniformMatrix3fv(sun.u.R, false, R); gl.uniform1f(sun.u.B, it.b); gl.uniform1f(sun.u.t, t); gl.uniform1f(sun.u.mid, mid); blocks();
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.useProgram(cam.pr);
      }
      gl.uniformMatrix3fv(u.R, false, R); gl.uniform1f(u.H, it.fog ? 0 : 1); gl.uniform1f(u.mid, mid);
      gl.uniform2f(u.C, x + (it.par ?? 0) * mouse.x, py); gl.uniform1f(u.S, S); gl.uniform1f(u.B, it.b); gl.uniform1f(u.Z, it.fog * .5); gl.uniform1f(u.F, it.fog);
      blocks();
    }
  }
  // drag spins, tap blows it apart and it rebuilds itself
  play(it, zone = this.canvas) {
    if (!this.gl) return;
    const over = e => { if (e.target.closest?.('a')) return false; const r = this.canvas.getBoundingClientRect(), [x, y, R] = it.px ?? [0, 0, 0]; return Math.hypot(e.clientX - r.left - x, e.clientY - r.top - y) < R; };
    let sx = 0, lx = 0, lt = 0;
    zone.style.touchAction = 'pan-y';
    zone.addEventListener('pointerdown', e => { if (e.button || !over(e)) return; it.held = true; sx = lx = e.clientX; lt = e.timeStamp; it.vel = 0; if (e.pointerType === 'mouse') e.preventDefault(); });
    addEventListener('pointermove', e => {
      if (it.held) { const dx = (e.clientX - lx) * .011; it.rot += dx; it.vel = clamp(dx / Math.max(.008, (e.timeStamp - lt) / 1000), -9, 9); lx = e.clientX; lt = e.timeStamp; if (still) this.draw(0); }
      else if (e.pointerType === 'mouse' && zone.contains(e.target)) zone.style.cursor = over(e) ? 'grab' : '';
      if (it.held) zone.style.cursor = 'grabbing';
    });
    addEventListener('pointerup', e => { if (!it.held) return; it.held = false; zone.style.cursor = 'grab'; if (Math.abs(e.clientX - sx) < 5 && !still) it.hit = performance.now() / 1000; });
    addEventListener('pointercancel', () => { it.held = false; });
  }
}
const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouse.tx = e.clientX / innerWidth - .5; mouse.ty = e.clientY / innerHeight - .5; } });

const phone = w => w <= 760;
const main = { model: castle, rot: .62, spin: .09, tilt: .26, par: -26, at: (w, h) => phone(w) ? [w * .6, h * .73, Math.min(w * .019, h * .0105)] : [Math.min(w * .79, w / 2 + 520), h * .6, Math.min(w * .0145, h * .0215)] };
const hero = new Stage($('#isles'), [
  { model: outpost, rot: 2, spin: -.06, fog: .62, wait: .5, par: -8, at: (w, h) => phone(w) ? [w * .15, h * .6, w * .007] : [w * .545, h * .2, w * .0042] },
  { model: outpost, rot: .4, spin: .07, fog: .42, wait: .35, par: -14, at: (w, h) => phone(w) ? [w * .2, h * .77, w * .011] : [w * .56, h * .76, w * .0062] },
  main,
]);
hero.play(main, $('.stick'));
const big = (model, o) => ({ model, rot: 0, tilt: .3, sway: .5, ...o });
for (const [id, model, k, cy, night, extra] of [['#rapture', rapture, .029, .62, .12, { mid: 4 }], ['#clover', clover, .031, .74, .08, { tilt: .5, sway: .4, mid: 11 }],
  ['#luau', slab, .0226, .5, 0, { rot: .2, tilt: .12, sway: .34, roll: -.262 }], ['#cup', cup, .031, .77, 0, { tilt: .45, sway: .35, mid: 9 }]]) {
  const it = big(model, { ...extra, at: (w, h) => [w / 2, h * cy, Math.min(w * .034, h * k)] }), s = new Stage($(id), [it], night);
  s.play(it);
  if (id === '#luau' && s.gl) $('.hype').classList.add('solid');
}

/* ---------- scroll drives the eclipse ---------- */
const heroEl = $('.hero'), layers = $$('.stick .clouds svg').map(el => [el, +el.dataset.depth]);
let last = -1;
function scroll() {
  const p = still ? 0 : clamp(scrollY / Math.max(1, heroEl.offsetHeight - innerHeight));
  if (p === last) return; last = p;
  const n = step(.28, .8, p), set = (k, v) => heroEl.style.setProperty(k, v.toFixed(3));
  set('--n', n); heroEl.classList.toggle('dark', n > .3); set('--c', step(.68, .82, p)); set('--m', 1 - step(-.35, .78, p) * 1);
  set('--f', step(.68, .78, p) * (1 - .55 * step(.8, 1, p)));
  hero.night = n;
}
let then = 0;
function frame(ms) {
  const t = ms / 1000, dt = Math.min(.05, t - then); then = t;
  mouse.x += (mouse.tx - mouse.x) * .06; mouse.y += (mouse.ty - mouse.y) * .06;
  scroll();
  if (hero.on || !hero.gl) for (const [el, d] of layers) el.style.transform = `translate3d(${(-mouse.x * d + Math.sin(t * .13 + d) * d * .35).toFixed(2)}px,${(-mouse.y * d * .5 + last * d * 1.2).toFixed(2)}px,0)`;
  for (const s of stages) if (s.on) s.draw(t, dt);
  requestAnimationFrame(frame);
}
scroll();
if (!still) requestAnimationFrame(frame);

const ink = new IntersectionObserver(e => { if (e[0].isIntersecting) { $('.hype').classList.add('draw'); ink.disconnect(); } }, { threshold: .3 });
ink.observe($('.hype'));
}
