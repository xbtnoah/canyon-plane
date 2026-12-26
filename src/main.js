import * as THREE from 'three';
import { glsl, CY, ZE, SLOTS, local, slotAt, cx, wallC, half, wallX, floorY, mix, sm } from './world.js';
import { Sound } from './sound.js';

const Q = new URLSearchParams(location.search), STILL = Q.has('still');
const TOUCH = matchMedia('(pointer:coarse)').matches, LOW = Q.has('low') || TOUCH || innerWidth < 700;
const V3 = THREE.Vector3, V2 = THREE.Vector2, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), $ = q => document.querySelector(q);
const col = (h, k = 1) => new THREE.Color(h).multiplyScalar(k);

// ───────────── two moods, one per canyon: gold (like the Opus video) and ice (like the Astra one)
const MOOD = [
  { fog: col('#8a6a62', .62), amb: col('#8484bb', .95), sun: col('#ffbd80', 2.9), rock: col('#85756c', 1.0), snow: col('#efe6e4', 1), hi: col('#ffc58a', 1.4), lo: col('#ffb274', 1.0), top: col('#8da3bd', .75), cA: col('#fff0d2', 1.25), cB: col('#c98f63', .75) },
  { fog: col('#5d7990', .5), amb: col('#7fa3c4', 1.0), sun: col('#cfdcea', 1.1), rock: col('#64747f', 1.15), snow: col('#d8e8f4', 1), hi: col('#ffb04e', 1.7), lo: col('#ff7a35', 1.05), top: col('#5c6684', .7), cA: col('#ffb27a', 1.3), cB: col('#6b4a56', .62) },
];
const U = { uT: { value: 0 }, uD: { value: 0 }, uFog: { value: col('#000') }, uAmb: { value: col('#000') }, uSun: { value: col('#000') }, uRock: { value: col('#000') }, uSnow: { value: col('#000') }, uHi: { value: col('#000') }, uLo: { value: col('#000') }, uTop: { value: col('#000') }, uCA: { value: col('#000') }, uCB: { value: col('#000') }, uL: { value: new V3(.66, .44, -.62).normalize() }, uGlow: { value: 0 }, uSky: { value: 0 }, uN: { value: null }, uV: { value: 46 } };
const setMood = (a, b, k) => { for (const [u, n] of [['uFog', 'fog'], ['uAmb', 'amb'], ['uSun', 'sun'], ['uRock', 'rock'], ['uSnow', 'snow'], ['uHi', 'hi'], ['uLo', 'lo'], ['uTop', 'top'], ['uCA', 'cA'], ['uCB', 'cB']]) U[u].value.copy(MOOD[a][n]).lerp(MOOD[b][n], k); };

// ───────────── tiling 3D noise, used for rock detail and clouds
{
  const N = 64, d = new Uint8Array(N ** 3); let s = 9; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const lat = p => { const L = new Float32Array(p ** 3).map(rnd); return (x, y, z) => { x *= p; y *= p; z *= p; const i = x | 0, j = y | 0, k = z | 0; let a = x - i, b = y - j, c = z - k; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c); const g = (u, v, w) => L[((w % p) * p + (v % p)) * p + (u % p)]; return mix(mix(mix(g(i, j, k), g(i + 1, j, k), a), mix(g(i, j + 1, k), g(i + 1, j + 1, k), a), b), mix(mix(g(i, j, k + 1), g(i + 1, j, k + 1), a), mix(g(i, j + 1, k + 1), g(i + 1, j + 1, k + 1), a), b), c); }; };
  const A = lat(5), B = lat(11), C = lat(23); let q = 0; for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i / N, y = j / N, z = k / N; d[q++] = 255 * (A(x, y, z) * .54 + B(x, y, z) * .3 + C(x, y, z) * .16); }
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RedFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; U.uN.value = t;
}
const common = /* glsl */`precision highp float;precision highp int;precision highp sampler3D;
uniform float uT,uD,uGlow,uSky,uV;uniform vec3 uFog,uAmb,uSun,uRock,uSnow,uHi,uLo,uTop,uCA,uCB,uL;uniform sampler3D uN;
const float ZE=${ZE}.;
float n3(vec3 p){return texture(uN,p).r;}
vec3 fogc(vec3 rd){return uFog+uLo*pow(max(dot(rd,vec3(0.,.02,-1.)),0.),14.)*.35*uGlow;}
vec3 fog(vec3 c,vec3 p){vec3 v=p-cameraPosition;float d=length(v);return mix(c,fogc(v/d),1.-exp(-pow(d*.0042,1.35)));}`;
const mat = (vs, fs, u = {}, o = {}) => new THREE.ShaderMaterial({ vertexShader: common + vs, fragmentShader: common + fs, uniforms: { ...U, ...u }, side: THREE.DoubleSide, ...o });

const canvas = $('canvas'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: STILL, powerPreference: 'high-performance' });
renderer.autoClear = false; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(58, 1, .3, 2500);

// ───────────── canyon: two grids that slide along with the plane, near one fine, far one coarse
const STEP = 5; const land = [];
{
  const mk = (from, to, dz, across) => {
    const rows = Math.round((to - from) / dz) + 1, P = [], I = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < across; i++) { const u = i / (across - 1) * 2 - 1; P.push(u, from + j * dz, dz); }
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < across - 1; i++) { const a = j * across + i, b = a + across; I.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
    const m = new THREE.Mesh(g, landMat); m.frustumCulled = false; scene.add(m); land.push(m);
  };
  const landMat = mat(glsl + `uniform float uBase;varying vec3 vp,vN;varying float vm;
  void main(){float s=position.x,d=uBase+position.y;float e=.006,g=max(position.z*.6,.8);
    vec3 p=surf(s,d);vec3 a=surf(s+e,d)-surf(s-e,d),b=surf(s,d+g)-surf(s,d-g);vec3 n=normalize(cross(a,b));if(n.y<0.)n=-n;
    float c=floor(d/CY);float vq=d-c*CY;vm=slotAt(vq,c).x;vec3 ce=vec3(cxf(vq,c),30.,-d);if(abs(s)>.27&&dot(n.xz,(ce-p).xz)<0.)n.xz=-n.xz;
    vN=n;vp=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`, `
  varying vec3 vp,vN;varying float vm;uniform float uCyc;
  void main(){
    float cy=floor(-vp.z/${CY}.),vq=-vp.z-cy*${CY}.;if(vq>ZE||vq<14.||cy!=uCyc)discard;
    vec3 n=normalize(vN);float dist=length(vp-cameraPosition);
    vec3 q=vp*vec3(.021,.013,.021),r=vp*vec3(.085,.06,.085);float e=.012;
    float a0=n3(q),b0=n3(r);vec3 ga=vec3(n3(q+vec3(e,0,0))-a0,n3(q+vec3(0,e,0))-a0,n3(q+vec3(0,0,e))-a0)/e,gb=vec3(n3(r+vec3(e,0,0))-b0,n3(r+vec3(0,e,0))-b0,n3(r+vec3(0,0,e))-b0)/e;
    float nearK=exp(-dist*.011);float steep=1.-smoothstep(.35,.8,n.y);
    vec3 nn=normalize(n-ga*.17*(.3+.7*steep)-gb*.20*(.25+.75*nearK)*(.15+.85*steep));
    float fine=n3(vp*.31);
    float snow=smoothstep(.24,.46,nn.y*.8+.2*n.y+(b0-.5)*.8+(a0-.5)*.75+(fine-.5)*.9+(n3(vp*1.1)-.5)*.35*nearK);
    float str=.72+.55*n3(vec3(vp.x*.01,vp.y*.075,vp.z*.01))+.35*(fine-.5);
    vec3 rock=uRock*str*mix(.55,1.35,b0);vec3 sn=uSnow*(.86+.28*(a0-.5)+.10*(fine-.5));
    vec3 alb=mix(rock,sn,snow);
    float ao=mix(.42,1.,smoothstep(-6.,40.,vp.y))*mix(1.,.55,vm);float cav=clamp(.55+1.1*(a0-.28),.4,1.15);
    float lit=smoothstep(16.,38.,vp.y+(n3(vec3(vp.z*.004,.3,vp.x*.004))-.5)*70.-vm*30.);
    float dark=mix(1.,.42,smoothstep(700.,1010.,vq));
    vec3 c=alb*uAmb*(.55+.45*nn.y)*ao*cav*dark;
    c+=alb*uSun*max(dot(nn,uL),0.)*lit*mix(1.,.25,smoothstep(720.,960.,vq))*cav;
    c+=alb*uSun*.10*(1.-lit)*cav*dark;                                       // light bounced off the sunny side
    float toEnd=max(ZE-vq,0.);c+=alb*uHi*max(-nn.z*.8+.25,0.)*uGlow*(1.1*exp(-toEnd*.022)+.05*exp(-toEnd*.004));
    c+=uSun*.10*snow*pow(max(1.-dot(nn,normalize(cameraPosition-vp)),0.),4.)*lit;
    gl_FragColor=vec4(fog(c,vp),1.);}`, { uBase: { value: 0 }, uCyc: { value: 0 } });
  mk(-20, 150, LOW ? 1.6667 : 1.25, LOW ? 150 : 230); mk(145, 560, 5, LOW ? 120 : 170);
  land.mat = landMat;
}

// ───────────── sky, with a ring of far peaks standing in the clouds
{
  const m = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 32), mat(`varying vec3 vd;void main(){vd=position;vec4 p=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);gl_Position=p.xyww;}`, `varying vec3 vd;
  void main(){vec3 d=normalize(vd);float el=d.y;float s=max(dot(d,normalize(vec3(.06,.10,-1.))),0.);
    vec3 c=mix(uLo,uTop,smoothstep(-.02,.42,el));c=mix(c,uHi,exp(-abs(el-.02)*9.)*.55*(.3+.7*s*s));c+=uHi*(pow(s,9.)*.5+pow(s,90.)*1.6+pow(s,2500.)*22.);
    float w=n3(vec3(d.x/(el+.18)*.12,d.z/(el+.18)*.3,.4))*smoothstep(.04,.2,el);c=mix(c,uCA,smoothstep(.52,.72,w)*.45);
    float az=atan(d.x,-d.z);float g1=1.-abs(2.*n3(vec3(az*.55,.2,.7))-1.),g2=1.-abs(2.*n3(vec3(az*1.7,.6,.1))-1.);float r=-.05+.13*g1*g1+.05*g2*g1+.018*(n3(vec3(az*7.,.1,.3))-.5);
    if(el<r&&uSky>.01){float f=n3(vec3(az*4.,el*9.,.2));vec3 mc=mix(uRock*uAmb*.45,uSnow*uAmb*.75+uSun*.05,smoothstep(.44,.60,f+(el/r-.5)*.35));c=mix(c,mix(mc,mix(uLo,uTop,.45)*.85,.42+.4*pow(s,12.)),uSky);}
    vec3 in_=fogc(d);float up=smoothstep(.10,.55,el);vec3 cany=mix(in_,mix(uFog*1.5,uTop*1.1,up),up);
    cany=mix(cany,c*1.7+uHi*.7,uGlow);gl_FragColor=vec4(mix(cany,c,uSky),1.);}`, {}, { depthWrite: false })); m.frustumCulled = false; m.renderOrder = -1; scene.add(m);
}

// ───────────── the plane
const plane = new THREE.Group(), body = new THREE.Group(); plane.add(body); scene.add(plane);
const skin = mat(`attribute vec4 color;varying vec4 vc;varying vec3 vp,vN;void main(){vec4 p=modelMatrix*vec4(position,1.);vp=p.xyz;vN=mat3(modelMatrix)*normal;vc=color;gl_Position=projectionMatrix*viewMatrix*p;}`, `varying vec4 vc;varying vec3 vp,vN;uniform float uLit;
  void main(){vec3 n=normalize(vN),v=normalize(cameraPosition-vp);if(dot(n,v)<0.)n=-n;vec3 r=reflect(-v,n);
    vec3 sky=mix(uFog*.7,mix(uLo,uTop,.5),smoothstep(-.1,.7,r.y))+uHi*(.35+uGlow*.8)*pow(max(dot(r,normalize(vec3(.06,.15,-1.))),0.),6.);
    float f=.04+.96*pow(1.-max(dot(n,v),0.),5.);vec3 c=vc.rgb*(uAmb*(.85+.4*n.y)+uSun*.34*uLit*max(dot(n,uL),0.)+uHi*.25*uGlow*max(-n.z,0.));
    c+=sky*mix(f*.22,.55+.4*f,vc.a);gl_FragColor=vec4(c,1.);}`, { uLit: { value: 1 } });
{
  const P = [], N = [], C = [], RED = '#c1000c', WH = '#f3f1ec', DK = '#16181c', GL = '#0b1a24';
  const add = (g, c, a = 0, fn) => { const q = g.index ? g.toNonIndexed() : g; if (fn) { const p = q.attributes.position, v = new V3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); } } q.computeVertexNormals(); const k = new THREE.Color(c), p = q.attributes.position; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(q.attributes.normal.getX(i), q.attributes.normal.getY(i), q.attributes.normal.getZ(i)); C.push(k.r, k.g, k.b, a); } };
  const smooth = (g, c, a, fn) => { const p = g.attributes.position, v = new V3(); if (fn) for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); const q = g.toNonIndexed(), k = new THREE.Color(c); P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); for (let i = 0; i < q.attributes.position.count; i++) C.push(k.r, k.g, k.b, a); };
  // fuselage: nose at -z
  const prof = [[.02, -3.05], [.24, -3.0], [.34, -2.75], [.56, -2.6], [.62, -2.1], [.64, -1.2], [.62, 0], [.5, 1.3], [.33, 2.5], [.17, 3.5], [.05, 3.9]];
  smooth(new THREE.LatheGeometry(prof.map(([r, z]) => new V2(r, z)), 24).rotateX(Math.PI / 2), RED, 0, v => { v.y *= 1.12; });
  smooth(new THREE.LatheGeometry([[.02, -3.12], [.2, -3.03], [.27, -2.8], [.27, -2.7]].map(([r, z]) => new V2(r, z)), 18).rotateX(Math.PI / 2), WH, 0);
  smooth(new THREE.SphereGeometry(1, 22, 14), GL, 1, v => { v.set(v.x * .4, v.y * .56 + .52, v.z * 1.25 - .15); });
  for (const z of [-.75, .25]) add(new THREE.TorusGeometry(.5, .025, 5, 20, Math.PI), RED, 0, v => { v.set(v.x * .78, v.y * 1.02 + .55, z); });
  // aerofoil slabs: span along x, chord tapers, stripes near the tip
  const foil = (span, c0, c1, th, y, z, sweep, dih, vert) => { for (const s of vert ? [1] : [-1, 1]) { const cuts = vert ? [[0, .72, RED], [.72, .8, WH], [.8, 1, RED]] : [[0, .74, RED], [.74, .79, WH], [.79, .83, RED], [.83, .88, WH], [.88, 1, RED]]; for (const [a, b, c] of cuts) add(new THREE.BoxGeometry(1, 1, 1, 1, 1, 8), c, 0, v => { const k = a + (b - a) * (v.x + .5), t = v.z + .5, ch = (c0 + (c1 - c0) * k) * (k > .97 ? .8 : 1); const h = th * (1 - .55 * k) * 2.6 * Math.sqrt(t + .004) * (1 - t) * 1.6 + .012; const X = k * span, Y = Math.sign(v.y) * h, Z = z + sweep * k + (t - .32) * ch; vert ? v.set(Y, y + X, Z) : v.set(s * X, y + Y + dih * X, Z); }); } };
  foil(4.6, 1.55, .95, .13, -.18, -.55, .12, .045); foil(1.85, .95, .6, .06, .18, 3.1, .15, 0); foil(1.55, 1.15, .6, .06, .2, 3.05, .45, 0, true);
  for (const s of [-1, 1]) { add(new THREE.BoxGeometry(.09, .95, .2), RED, 0, v => { v.set(s * (.95 + v.y * -.35) + v.x, v.y - .85, v.z - 1.05); }); smooth(new THREE.SphereGeometry(1, 14, 10), RED, 0, v => { v.set(v.x * .15 + s * 1.12, v.y * .26 - 1.32, v.z * .5 - 1.05); }); smooth(new THREE.CylinderGeometry(.2, .2, .13, 14).rotateZ(Math.PI / 2), DK, 0, v => { v.x += s * 1.12; v.y -= 1.45; v.z -= 1.08; }); }
  add(new THREE.BoxGeometry(.05, .35, .05), DK, 0, v => { v.y -= .32; v.z += 3.5; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); body.add(new THREE.Mesh(g, skin));
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.25, 40), mat(`varying vec2 vu;void main(){vu=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, `varying vec2 vu;void main(){float r=length(vu)/1.25,a=atan(vu.y,vu.x);float b=pow(.5+.5*cos(a*2.+uT*47.),7.)+.35;gl_FragColor=vec4(mix(uAmb,uHi,.4)*.5,b*.32*smoothstep(1.,.93,r)*smoothstep(.15,.3,r));}`, {}, { transparent: true, depthWrite: false })); disc.position.z = -2.92; body.add(disc);
}
// wreck pieces + snow puff
const SH = 90, shards = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .12, .7).toNonIndexed(), mat(`varying vec3 vp;varying float vk;void main(){vec4 p=instanceMatrix*vec4(position,1.);vk=float(gl_InstanceID%3);vp=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`, `varying vec3 vp;varying float vk;void main(){vec3 n=normalize(cross(dFdx(vp),dFdy(vp)));vec3 c=vk<.5?uSnow:vec3(.65,.02,.03);gl_FragColor=vec4(fog(c*(uAmb*1.1+uSun*.4*max(dot(n,uL),0.)),vp),1.);}`), SH); shards.frustumCulled = false; shards.visible = false; scene.add(shards);
const sh = [...Array(SH)].map(() => ({ p: new V3(), v: new V3(), r: new V3(), w: new V3(), s: 1 }));

// wing-tip vapour
const TR = 46, trails = [-1, 1].map(s => { const g = new THREE.BufferGeometry(), p = new Float32Array(TR * 6), k = new Float32Array(TR * 2), I = []; for (let i = 0; i < TR; i++) { k[i * 2] = k[i * 2 + 1] = i / (TR - 1); if (i < TR - 1) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('k', new THREE.BufferAttribute(k, 1)); g.setIndex(I); const m = new THREE.Mesh(g, mat(`attribute float k;varying float vk,vz;void main(){vk=k;vz=length(position-cameraPosition);gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`, `varying float vk,vz;uniform float uA;void main(){gl_FragColor=vec4(uSnow*(uAmb+uHi*.25),uA*(1.-vk)*smoothstep(0.,.06,vk)*.34*smoothstep(3.,14.,vz));}`, { uA: { value: 0 } }, { transparent: true, depthWrite: false })); m.frustumCulled = false; scene.add(m); return { s, m, h: [] }; });

// snow in the air
{
  const n = LOW ? 700 : 1500, a = new Float32Array(n * 3).map(Math.random), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, -1, 1, 0, 1, 0, 0, 1, 1, 0], 3)); g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 3)); g.instanceCount = n;
  const m = new THREE.Mesh(g, mat(`attribute vec3 a;varying float vf;void main(){vec3 B=vec3(60.,44.,90.);vec3 o=cameraPosition+vec3(0.,0.,-42.);vec3 p=a*B+vec3(uT*2.,-uT*3.,0.)*(.6+a.x);p=o+mod(p-o,B)-B*.5;float w=.012+.018*a.y;vec3 r=normalize(cross(vec3(0,0,1),p-cameraPosition));vec3 q=p+r*position.x*w+vec3(0,0,-1)*position.y*uV*.022;vf=(1.-uSky)*smoothstep(46.,25.,length(p.xy-o.xy)+abs(p.z-o.z)*.3)*smoothstep(1.5,8.,length(p-cameraPosition));gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);}`, `varying float vf;void main(){gl_FragColor=vec4(uSnow*(uAmb*1.3+uSun*.12),vf*.55);}`, {}, { transparent: true, depthWrite: false })); m.frustumCulled = false; scene.add(m);
}

// ───────────── post
const HF = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
const RT = o => new THREE.WebGLRenderTarget(2, 2, { ...HF, ...o }), rt = { a: RT({ depthBuffer: true, samples: LOW ? 2 : 4 }), v: RT(), c: RT(), b: [0, 1, 2].map(() => [RT(), RT()]) }; rt.a.depthTexture = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType);
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsQ = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), fsS = new THREE.Scene(); fsQ.frustumCulled = false; fsS.add(fsQ);
const pass = (m, t) => { fsQ.material = m; renderer.setRenderTarget(t); renderer.render(fsS, fsCam); }, S2 = () => ({ value: null }), uv2 = () => ({ value: new V2() });
const fm = (fs, u) => mat(`varying vec2 uv_;void main(){uv_=uv;gl_Position=vec4(position.xy,0.,1.);}`, `varying vec2 uv_;` + fs, u, { depthTest: false, depthWrite: false });
const PX = { uIP: { value: new THREE.Matrix4() }, uIV: { value: new THREE.Matrix4() }, uCam: { value: new V3() }, uDp: { value: rt.a.depthTexture }, uFr: { value: 0 }, uE: { value: 0 } };
// cloud sea, ray-marched. Starts right behind the crack.
const mCl = fm(`uniform mat4 uIP,uIV;uniform vec3 uCam;uniform sampler2D uDp;uniform float uFr,uE;
  float den(vec3 p,float lod){vec3 q=p+vec3(0.,0.,uT*3.);float a=n3(q*vec3(.0021,.0032,.0021)),b=n3(q*.0083+.3);float top=-34.+74.*(a-.22)*1.3;float d=(top-p.y)*.05+(b-.5)*2.3;if(lod>.5)d+=(n3(q*.034)-.5)*.85;return clamp(d,0.,1.);}
  void main(){
    if(uSky<.004){gl_FragColor=vec4(0,0,0,1);return;}
    float z=texture2D(uDp,uv_).r;vec4 h=uIP*vec4(uv_*2.-1.,z*2.-1.,1.);h/=h.w;float far=z>=1.?1e5:length(h.xyz);vec3 rd=normalize((uIV*vec4(h.xyz,0.)).xyz),ro=uCam;
    float T0=12.;float t0=ro.y>T0?(rd.y<0.?(T0-ro.y)/rd.y:1e9):0.;float t1=min(min(far,1500.),rd.y<0.?(-75.-ro.y)/rd.y:(ro.y>T0?-1.:(T0-ro.y)/max(rd.y,.001)));
    if(t0>=t1){gl_FragColor=vec4(0,0,0,1);return;}
    float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uFr*.618);float t=t0;vec3 c=vec3(0.);float A=1.;vec3 L=normalize(vec3(.06,.22,-1.));
    float s=dot(rd,normalize(vec3(.06,.10,-1.)));float ph=.35+1.1*pow(max(s,0.),5.);
    for(int i=0;i<${LOW ? 42 : 64};i++){float ds=1.6+t*.030;vec3 p=ro+rd*(t+ds*jit);if(t>t1)break;
      float d=den(p,1.)*smoothstep(uE-14.,uE-70.,p.z);
      if(d>.01){float sh=den(p+L*11.,0.)*.6+den(p+L*30.,0.)*.8;float li=exp(-sh*1.5);vec3 k=mix(uCB,uCA,li)*(.55+ph*li*.9)+uTop*.16*smoothstep(-40.,5.,p.y);
        k=mix(k,uLo*1.02,1.-exp(-t*.0017));float al=1.-exp(-d*ds*.16);c+=A*al*k;A*=1.-al;if(A<.015)break;}
      t+=ds;}
    gl_FragColor=vec4(c*uSky,mix(1.,A,uSky));}`, PX);
const mCo = fm(`uniform sampler2D uA,uB;uniform vec2 uP;void main(){vec4 v=(texture2D(uB,uv_+uP*vec2(.75,.25))+texture2D(uB,uv_+uP*vec2(-.25,.75))+texture2D(uB,uv_+uP*vec2(-.75,-.25))+texture2D(uB,uv_+uP*vec2(.25,-.75)))*.25;gl_FragColor=vec4(texture2D(uA,uv_).rgb*v.a+v.rgb,1.);}`, { uA: S2(), uB: S2(), uP: uv2() });
const mBr = fm(`uniform sampler2D uA;uniform vec2 uP;uniform float uTh;void main(){vec3 c=vec3(0.);for(int x=0;x<2;x++)for(int y=0;y<2;y++)c+=min(texture2D(uA,uv_+(vec2(x,y)-.5)*uP*2.).rgb,vec3(8.));c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(uTh>0.?c*smoothstep(uTh,uTh+.9,l):c,1.);}`, { uA: S2(), uP: uv2(), uTh: { value: 1 } });
const mBl = fm(`uniform sampler2D uA;uniform vec2 uP;void main(){vec3 c=texture2D(uA,uv_).rgb*.2;float s=.2;for(int i=1;i<6;i++){float w=.2*exp(-float(i*i)*.11);c+=w*(texture2D(uA,uv_+uP*float(i)).rgb+texture2D(uA,uv_-uP*float(i)).rgb);s+=2.*w;}gl_FragColor=vec4(c/s,1.);}`, { uA: S2(), uP: uv2() });
const mOut = fm(`uniform sampler2D uA,uB0,uB1,uB2;uniform vec2 uC;uniform float uBlur,uWh,uAsp;
  vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  void main(){vec2 v=uv_-uC;float r=length(v*vec2(uAsp,1.));float k=uBlur*smoothstep(.22,.95,r);float j=h(gl_FragCoord.xy+fract(uT)*61.);vec3 c=vec3(0.);for(int i=0;i<8;i++)c+=texture2D(uA,uv_-v*k*(float(i)+j)/8.).rgb;c*=.125;
    c+=texture2D(uB0,uv_).rgb*.28+texture2D(uB1,uv_).rgb*.32+texture2D(uB2,uv_).rgb*.38;
    vec3 w=mix(uCA*.95,uLo,.25)*(.82+.3*n3(vec3(uv_*.35,uT*.09)));c=mix(c,w,uWh);
    c=pow(aces(c*1.02),vec3(1./2.2));float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.08);vec2 q=uv_-.5;c*=1.-dot(q,q)*.7;c+=(j-.5)*.022;gl_FragColor=vec4(c,1.);}`, { uA: S2(), uB0: S2(), uB1: S2(), uB2: S2(), uC: { value: new V2(.5, .5) }, uBlur: { value: 0 }, uWh: { value: 0 }, uAsp: { value: 1 } });
let W = 0, Hh = 0, scale = 1;
function resize() { const pr = Math.min(devicePixelRatio, LOW ? 1.25 : 1.5) * scale; W = Math.round(innerWidth * pr); Hh = Math.round(innerHeight * pr); renderer.setPixelRatio(1); renderer.setSize(W, Hh, false); cam.aspect = W / Hh; rt.a.setSize(W, Hh); rt.c.setSize(W, Hh); rt.v.setSize(W >> 1, Hh >> 1); rt.b.forEach((b, i) => b.forEach(t => t.setSize(Math.max(2, W >> (2 + i)), Math.max(2, Hh >> (2 + i))))); mOut.uniforms.uAsp.value = W / Hh; }
addEventListener('resize', resize); resize();
function render() {
  renderer.setRenderTarget(rt.a); renderer.clear(); renderer.render(scene, cam);
  PX.uIP.value.copy(cam.projectionMatrixInverse); PX.uIV.value.copy(cam.matrixWorld); PX.uCam.value.copy(cam.position); pass(mCl, rt.v);
  mCo.uniforms.uA.value = rt.a.texture; mCo.uniforms.uB.value = rt.v.texture; mCo.uniforms.uP.value.set(2 / W, 2 / Hh); pass(mCo, rt.c);
  let s = rt.c; rt.b.forEach(([a, b], i) => { mBr.uniforms.uA.value = s.texture; mBr.uniforms.uP.value.set(1 / s.width, 1 / s.height); mBr.uniforms.uTh.value = i ? 0 : 1; pass(mBr, a); mBl.uniforms.uA.value = a.texture; mBl.uniforms.uP.value.set(1 / a.width, 0); pass(mBl, b); mBl.uniforms.uA.value = b.texture; mBl.uniforms.uP.value.set(0, 1 / a.height); pass(mBl, a); s = a; });
  mOut.uniforms.uA.value = rt.c.texture; ['uB0', 'uB1', 'uB2'].forEach((k, i) => mOut.uniforms[k].value = rt.b[i][0].texture); pass(mOut, null);
}

// ───────────── flight
const sound = new Sound();
const F = { d: 70, ox: 0, y: 22, vx: 0, vy: 0, roll: 0, v: 44, tx: 0, ty: 22, hold: false, side: 1, auto: true, dead: 0, start: 70, gaps: 0, wh: 0, best: 0, camx: 0, camy: 26, cr: 0, shake: 0, safe: 0 };
try { F.best = +localStorage.canyonBest || 0; } catch { }
const keys = new Set(); let idle = 0;
const nextGap = d => { const [q, c] = local(d); for (const s of [...SLOTS, 1062]) if (s + 9 > q) return c * CY + s; return (c + 1) * CY + SLOTS[0]; };

function hits() { // wing tips, half wings, belly, nose
  const [q] = local(F.d); if (q > ZE - 3 || q < 40) return false; const c = Math.cos(F.roll), s = Math.sin(F.roll), X = cx(F.d) + F.ox;
  for (const k of [-4.1, -2.2, 0, 2.2, 4.1]) { const x = X + c * k, y = F.y - s * k; if (y < floorY(x, F.d) + .3) return true; if (x > wallX(1, y, F.d) - .35 || x < wallX(-1, y, F.d) + .35) return true; } return false;
}
function crash() {
  F.dead = .001; F.shake = 1; sound.crash(); body.visible = false; shards.visible = true; const p = plane.position;
  for (const o of sh) { o.p.copy(p).add(new V3().randomDirection().multiplyScalar(1.5)); o.v.randomDirection().multiplyScalar(6 + Math.random() * 20); o.v.z -= F.v * .35; o.v.y += 5; o.r.set(Math.random() * 6, Math.random() * 6, 0); o.w.randomDirection().multiplyScalar(9); o.s = .15 + Math.random() * .75; }
  const m = Math.round(F.d - F.start); if (!F.auto && m > F.best) { F.best = m; try { localStorage.canyonBest = m; } catch { } }
  $('#over').textContent = F.auto ? '' : `${m} m` + (F.gaps ? `, ${F.gaps} gap${F.gaps > 1 ? 's' : ''}` : ''); document.body.classList.toggle('dead', !F.auto);
}
function respawn() { const [q, c] = local(F.d); const at = Math.round(nextGap(F.d - 25)); F.tries = F.at === at ? (F.tries || 0) + 1 : 1; F.at = at; let s = [70, ...SLOTS.map(x => x + 45), 900].filter(x => x < q - 20).pop() || 70; if (F.tries > 1 && Math.abs(at - c * CY - q) < 40 && q < 900) { s = SLOTS.map(x => x + 45).find(x => x > q) || 900; F.tries = 0; } F.d = c * CY + s; F.start = F.d; F.gaps = 0; Object.assign(F, { ox: 0, y: 24, vx: 0, vy: 0, roll: 0, tx: 0, ty: 24, v: 44, dead: 0, wh: 1, safe: 1.2, hold: false }); body.visible = true; shards.visible = false; trails.forEach(t => t.h.length = 0); document.body.classList.remove('dead'); }

function step(dt) {
  U.uT.value += dt; const [q, c] = local(F.d), sky = q > ZE;
  if (F.dead) { F.dead += dt; F.v *= Math.exp(-dt * 3.2); if (F.dead > 1.9) respawn(); }
  else {
    F.v += (44 + Math.min(c * 3, 24) + (sky ? 10 : 0) - F.v) * dt * .7; F.safe -= dt;
    const g = nextGap(F.d), far = g - F.d, near = far < 30 && far > -12;
    if (F.auto) { const s = slotAt(F.d + 26); const e = F.d + 22, mid = (wallX(1, F.y, e) + wallX(-1, F.y, e)) / 2 - cx(e); F.tx = sky ? Math.sin(U.uT.value * .5) * 16 : mid + Math.sin(F.d * .022) * 3 * (1 - s[0]); F.ty = sky ? 27 + Math.sin(U.uT.value * .8) * 7 : mix(18 + Math.sin(F.d * .017) * 6, 22, s[0]); F.hold = near; }
    else { const k = 34 * dt, L = keys.has('arrowleft') || keys.has('a'), R = keys.has('arrowright') || keys.has('d'), Up = keys.has('arrowup') || keys.has('w'), Dn = keys.has('arrowdown') || keys.has('s'); if (L) F.tx -= k; if (R) F.tx += k; if (Up) F.ty += k; if (Dn) F.ty -= k; }
    const lim = sky ? 46 : 26; F.tx = clamp(F.tx, -lim, lim); F.ty = clamp(F.ty, sky ? 16 : 2, sky ? 48 : 52);
    // a gentle hand: close to a gap the plane leans towards its middle, unless you are steering well away from it
    let gx = F.tx; if (!F.auto && !sky && far < 62 && far > -12) { const mid = wallC(g) - cx(g), e = F.d + 5, here = (wallX(1, F.y, e) + wallX(-1, F.y, e)) / 2 - cx(e), t = far < 24 ? here : mid; gx = mix(F.tx, t, (1 - sm(22, 62, far)) * .9 * (1 - sm(9, 15, Math.abs(F.tx - mid)))); }
    const ax = clamp((gx - F.ox) * 2.6, -30, 30), ay = clamp((F.ty - F.y) * 2.4, -24, 24); F.vx += (ax - F.vx) * Math.min(1, dt * 4.2); F.vy += (ay - F.vy) * Math.min(1, dt * 4.2);
    F.d += F.v * dt; F.ox += F.vx * dt; F.y += F.vy * dt;
    const slope = (cx(F.d + 6) - cx(F.d - 6)) / 12, curve = (cx(F.d + 14) - 2 * cx(F.d) + cx(F.d - 14)) / 196;
    if (F.hold && !F.was) F.side = (F.vx + curve * 2000) < 0 ? -1 : 1; F.was = F.hold;
    const want = F.hold ? F.side * Math.PI / 2 : clamp(F.vx * .034 + curve * 95, -1.05, 1.05); F.roll += (want - F.roll) * Math.min(1, dt * (F.hold ? 9 : 5.5));
    const yaw = Math.atan(slope + F.vx / F.v * .8); plane.position.set(cx(F.d) + F.ox, F.y, -F.d); body.rotation.set(0, 0, 0); plane.rotation.set(clamp(F.vy / F.v, -.5, .5) * .8, -yaw, 0, 'YXZ'); body.rotation.z = -F.roll;
    plane.updateMatrixWorld(true);
    if (far < -9.5 && F.lastGap !== g) { F.lastGap = g; }
    for (const s of [...SLOTS, 1062]) { const G = c * CY + s; if (F.d > G + 8 && F.done !== G && F.d < G + 30) { F.done = G; if (!F.auto) { F.gaps++; say(s === 1062 ? 'Out!' : 'Clean!'); } sound.whoosh(); F.shake = .35; } }
    if (F.safe <= 0 && !F.auto && hits()) crash();
  }
  const p = plane.position, [q2, c2] = local(F.d);
  if (shards.visible) { const M = new THREE.Matrix4(), e = new THREE.Euler(), Qn = new THREE.Quaternion(), S = new V3(); sh.forEach((o, i) => { o.v.y -= 16 * dt; o.v.multiplyScalar(Math.exp(-dt * .8)); o.p.addScaledVector(o.v, dt); o.r.addScaledVector(o.w, dt); M.compose(o.p, Qn.setFromEuler(e.set(o.r.x, o.r.y, o.r.z)), S.setScalar(o.s)); shards.setMatrixAt(i, M); }); shards.instanceMatrix.needsUpdate = true; }
  // vapour
  const pull = clamp(Math.abs(F.roll) * 1.1 - .35, 0, 1); for (const t of trails) { const u = t.m.material.uniforms.uA; u.value += ((F.dead ? 0 : Math.max(pull, q2 > ZE ? .55 : .12)) - u.value) * Math.min(1, dt * 4); const w = body.localToWorld(new V3(t.s * 4.55, .02, .35)), up = new V3(0, 1, 0); if (!F.dead) t.h.unshift(w); if (t.h.length > TR) t.h.length = TR; const a = t.m.geometry.attributes.position; for (let i = 0; i < TR; i++) { const v = t.h[Math.min(i, t.h.length - 1)] || w, r = .03 + i * .0022, vx = new V3().subVectors(cam.position, v).cross(new V3(0, 0, 1)).normalize().multiplyScalar(r); a.setXYZ(i * 2, v.x - vx.x, v.y - vx.y, v.z); a.setXYZ(i * 2 + 1, v.x + vx.x, v.y + vx.y, v.z); } a.needsUpdate = true; }
  // camera
  const m = slotAt(F.d)[0], cd = F.d - (W < Hh ? 15.5 : 12.5), k = Math.min(1, dt * 5.5); F.camx += (F.ox * mix(.78, 1, m) - F.camx) * k; F.camy += (F.y + mix(3.1, 1.6, m) - F.camy) * k; const cm = slotAt(cd)[0], cxo = mix(F.camx, clamp(F.camx, slotAt(cd)[1] - 1, slotAt(cd)[1] + 1), sm(.75, 1, cm) * (q2 < ZE + 14 ? 1 : 0));
  F.shake *= Math.exp(-dt * 3); const sk = F.shake * .5 + (q2 < ZE ? .02 : .008); cam.position.set(cx(cd) + cxo + (Math.random() - .5) * sk, F.camy + (Math.random() - .5) * sk, -cd);
  const ld = F.d + 34, look = new V3(mix(cx(ld), cx(F.d), .25) + F.ox * .72 + (cxo - F.camx), F.y + mix(1.2, .6, m) + F.vy * .06, -ld); cam.up.set(0, 1, 0); cam.lookAt(look); F.cr += (F.roll * .16 - F.cr) * Math.min(1, dt * 3); cam.rotateZ(-F.cr); cam.fov = (W < Hh ? 74 : 56) + (F.v - 44) * .35; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  // world state
  const base = Math.floor(F.d / STEP) * STEP; land.mat.uniforms.uBase.value = base; land.mat.uniforms.uCyc.value = q2 > ZE + 60 ? -9 : c2; U.uD.value = F.d; U.uV.value = F.v; const s = q2 > ZE - 90; PX.uE.value = -(c2 * CY + ZE);
  U.uGlow.value = q2 < ZE ? sm(640, 800, q2) : 1; U.uSky.value = q2 > ZE - 60 ? 1 - sm(CY - 40, CY, q2) : 0; if (q2 < 40) U.uSky.value = 0;
  const fade = Math.max(sm(CY - 75, CY - 12, q2), 1 - sm(20, 95, q2)); F.wh = Math.max(0, F.wh - dt * 1.6); mOut.uniforms.uWh.value = Math.max(F.first ? 0 : 0, fade, F.wh); const M0 = ((c2 % 2) + 2) % 2, k2 = q2 > CY - 20 ? 1 : 0; setMood(M0, 1 - M0, k2); skin.uniforms.uLit.value = q2 > ZE ? 1.5 : mix(.55, 1.2, sm(20, 45, F.y)) * (1 - .75 * sm(720, 1000, q2));
  mOut.uniforms.uBlur.value = (q2 < ZE ? .042 : .016) * F.v / 46 * (F.dead ? .3 : 1); const vp = new V3(cx(ld), F.y, -ld - 200).project(cam); mOut.uniforms.uC.value.set(clamp(vp.x * .5 + .5, .3, .7), clamp(vp.y * .5 + .5, .35, .65)); PX.uFr.value = (PX.uFr.value + 1) % 64;
  sound.update({ v: F.v / 46, roll: Math.abs(F.roll), wall: q2 < ZE ? 1 : 0, dead: !!F.dead });
  // hud
  if (!F.auto) $('#dist').textContent = Math.max(0, Math.round(F.d - F.start)) + ' m'; const far = nextGap(F.d) - F.d; document.body.classList.toggle('gap', !F.auto && !F.dead && far > 8 && far < 100 && !F.hold);
}
let sayT; function say(t) { const e = $('#say'); e.textContent = t; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); }

// ───────────── input
const take = () => { sound.start(); idle = 0; if (F.auto) { F.auto = false; F.start = F.d; F.gaps = 0; F.tx = F.ox; F.ty = F.y; F.safe = 1; F.hold = false; document.body.classList.add('fly'); $('#best').textContent = F.best ? 'Best ' + F.best + ' m' : ''; } };
const ptr = new Map(); const point = e => { const r = local(F.d)[0] > ZE ? 46 : 24; F.tx = (e.clientX / innerWidth * 2 - 1) * r * 1.15; F.ty = mix(50, 2, clamp(e.clientY / innerHeight * 1.15 - .07, 0, 1)); };
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => { const was = F.auto; take(); if (e.pointerType === 'mouse') { if (!was) F.hold = true; } else { ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size > 1) F.hold = true; } });
canvas.addEventListener('pointermove', e => { if (F.auto) return; if (e.pointerType === 'mouse') return point(e); const o = ptr.get(e.pointerId); if (!o) return; if ([...ptr.keys()][0] === e.pointerId) { const k = 62 / Math.min(innerWidth, innerHeight); F.tx += (e.clientX - o[0]) * k; F.ty -= (e.clientY - o[1]) * k; } ptr.set(e.pointerId, [e.clientX, e.clientY]); });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { ptr.delete(e.pointerId); if (e.pointerType === 'mouse' || ptr.size < 2) F.hold = keys.has(' ') || rollBtn; });
let rollBtn = false; const rb = $('#roll'); rb.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); take(); rollBtn = F.hold = true; rb.setPointerCapture(e.pointerId); }); for (const n of ['pointerup', 'pointercancel']) rb.addEventListener(n, () => { rollBtn = false; F.hold = false; });
addEventListener('keydown', e => { if ($('#gate').open) return; const k = e.key.toLowerCase(); if (k === ' ' || k.startsWith('arrow') || 'wasd'.includes(k)) { if (e.target.tagName === 'BUTTON' && k === ' ') e.target.blur(); e.preventDefault(); take(); keys.add(k); if (k === ' ') F.hold = true; } if (k === 'm') $('#snd').click(); if (k === 'h') $('#hide').click(); });
addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys.delete(k); if (k === ' ') F.hold = false; }); addEventListener('blur', () => { keys.clear(); F.hold = false; });
$('#snd').onclick = () => { sound.start(); sound.toggle(); $('#snd').textContent = sound.muted ? 'Sound off' : 'Sound on'; $('#snd').classList.toggle('on', !sound.muted); };
$('#auto').onclick = () => { F.auto = true; document.body.classList.remove('fly', 'dead', 'gap'); sound.start(); }; $('#hide').onclick = () => document.body.classList.toggle('clean');
$('#rec').onclick = () => { const b = $('#rec'); if (b.dataset.on) return; if (!window.MediaRecorder || !canvas.captureStream) { b.textContent = 'Not supported here'; return; } sound.start(); b.dataset.on = 1; const s = canvas.captureStream(30), a = sound.stream(); if (a) a.getAudioTracks().forEach(t => s.addTrack(t)); const type = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)), r = new MediaRecorder(s, { mimeType: type, videoBitsPerSecond: 16e6 }), c = []; r.ondataavailable = e => c.push(e.data); r.onstop = () => { const l = document.createElement('a'); l.href = URL.createObjectURL(new Blob(c, { type })); l.download = 'my-flight.' + (type.includes('mp4') ? 'mp4' : 'webm'); l.click(); b.textContent = 'Record 15 s'; delete b.dataset.on; }; r.start(); let n = 15; b.textContent = n; const iv = setInterval(() => { b.textContent = --n; if (n <= 0) { clearInterval(iv); r.stop(); } }, 1000); };

// ───────────── "get the code" panel. The follow is on trust, the post link is checked by its address. Nothing is sent anywhere.
{
  const REPO = 'https://github.com/xbtnoah/canyon-plane', POST = /^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/(?:xbtnoah|i(?:\/web)?)\/status\/\d{10,}/i;
  let done = {}; try { done = JSON.parse(localStorage.canyonGate || '{}'); } catch { }
  const f = $('#s1'), p = $('#s2'), msg = $('#msg'), repo = $('#repo'); f.href = 'https://x.com/intent/follow?screen_name=xbtnoah'; if (done.post) p.value = done.post;
  const sync = () => { const v = p.value.trim(), ok = POST.test(v); if (done.follow) { f.classList.add('done'); f.textContent = '✓ X opened'; } p.classList.toggle('ok', ok); msg.textContent = !v ? '' : !ok ? 'That is not a link to a post by @xbtnoah. In X, tap Share, then Copy link.' : done.follow ? 'Got it. The repo is open.' : 'Got it. Now step 1.'; done.post = ok ? v : ''; try { localStorage.canyonGate = JSON.stringify(done); } catch { } const go = ok && done.follow; repo.setAttribute('aria-disabled', !go); if (go) repo.href = REPO; else repo.removeAttribute('href'); };
  f.addEventListener('click', () => { done.follow = 1; setTimeout(sync, 900); }); p.addEventListener('input', sync); sync();
  $('#gh').onclick = () => { F.auto = true; document.body.classList.remove('fly', 'dead', 'gap'); $('#gate').showModal(); }; $('#shut').onclick = () => $('#gate').close(); $('#gate').onclick = e => { if (e.target.id === 'gate') e.target.close(); };
}

window.T = { F, U, step, render, take, hits, crash, wallX, floorY, half, wallC, slotAt, cx, CY, ZE, SLOTS, surfTest: glsl };
if (!STILL) { let last = performance.now(), slow = 16, cut = 0; const loop = n => { requestAnimationFrame(loop); const dt = clamp((n - last) / 1000, 0, .045); slow = mix(slow, Math.min(n - last, 200), .04); last = n; step(dt); render(); if (slow > 32 && U.uT.value > 3 + cut * 3 && cut < 4) { cut++; scale *= .8; resize(); slow = 20; } }; requestAnimationFrame(loop); }
document.body.classList.add('ready');
