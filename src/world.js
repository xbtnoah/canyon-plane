// The world is one function: a distance d along the flight gives the centre line, the width of the canyon and the rock.
// It exists twice, in GLSL (to draw it) and in JS (to crash into it). The hash is integer maths, so both give the same rock.
export const CY = 1500;      // length of one canyon + one stretch of clouds
export const ZE = 1070;      // where the last crack opens above the clouds
export const SLOTS = [330, 560, 780];
const f = Math.fround, fl = Math.floor;
const hash = (x, y, z) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h & 0xffff) / 65535; };
const mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
export { mix, sm };
const vn = (x, y, z) => { const i = fl(x), j = fl(y), k = fl(z); let a = x - i, b = y - j, c = z - k; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c); return mix(mix(mix(hash(i, j, k), hash(i + 1, j, k), a), mix(hash(i, j + 1, k), hash(i + 1, j + 1, k), a), b), mix(mix(hash(i, j, k + 1), hash(i + 1, j, k + 1), a), mix(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), a), b), c); };
const fbm = (x, y, z) => { let s = 0, a = .5; for (let i = 0; i < 4; i++) { s += a * vn(x, y, z); x = x * 2.03 + 11.7; y = y * 2.03 + 5.3; z = z * 2.03 + 3.1; a *= .5; } return s; };
const mod = (a, b) => a - b * fl(a / b);
export const local = d => [mod(d, CY), fl(d / CY)];
const slotOff = (i, c) => (hash(i, c, 77) - .5) * 11;
export const slotAt = d => { const [q, c] = local(d); let m = sm(1034, 1056, q), o = 0; SLOTS.forEach((s, i) => { const k = 1 - sm(7, 27, Math.abs(q - s)); m = Math.max(m, k); o += k * slotOff(i, c); }); return [m, o]; };
export const cx = d => { const [q, c] = local(d); const e = sm(60, 260, q) * (1 - sm(600, 860, q)); return e * (Math.sin(q * .0125 + c * 1.7) * 27 + Math.sin(q * .029 + c * 2.3) * 7); };
export const wallC = d => cx(d) + slotAt(d)[1];
export const half = d => { const [q, c] = local(d), m = slotAt(d)[0]; return mix(20 + 4 * Math.sin(q * .021 + c * 3.1) + 2 * Math.sin(q * .057), 3.1, m); };
export const wallX = (side, h, d) => { const m = slotAt(d)[0], A = mix(11, .7, m), n = fbm(side * 37 + 5, h * .034, d * .043), t = mod(h * .052 + n * 1.5, 1); const D = A * (1.9 * n - .75 + .5 * t * (1 - sm(.8, 1, t))); return wallC(d) + side * (half(d) + h * .11 * (1 - m) - D); };
export const floorY = (x, d) => { const w = half(d), t = Math.abs(x - wallC(d)) / w; const n = fbm(x * .042 + 9, 3.5, d * .042), r = 1 - Math.abs(2 * vn(x * .085, 7.5, d * .06) - 1); return 11 * (n - .5) + 2.6 * r - 3 + 7 * t ** 4 * (1 - slotAt(d)[0]); };

export const glsl = /* glsl */`
const float CY=${CY}.;
float hs(ivec3 p){uint h=uint(p.x)*374761393u+uint(p.y)*668265263u+uint(p.z)*1440662683u;h=(h^(h>>13))*1274126177u;h^=h>>16;return float(h&0xffffu)/65535.;}
float vn3(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);ivec3 k=ivec3(i);
  return mix(mix(mix(hs(k),hs(k+ivec3(1,0,0)),f.x),mix(hs(k+ivec3(0,1,0)),hs(k+ivec3(1,1,0)),f.x),f.y),mix(mix(hs(k+ivec3(0,0,1)),hs(k+ivec3(1,0,1)),f.x),mix(hs(k+ivec3(0,1,1)),hs(k+ivec3(1,1,1)),f.x),f.y),f.z);}
float fbm3(vec3 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn3(p);p=p*2.03+vec3(11.7,5.3,3.1);a*=.5;}return s;}
vec2 slotAt(float q,float c){float m=smoothstep(1034.,1056.,q),o=0.,k;
  ${SLOTS.map((s, i) => `k=1.-smoothstep(7.,27.,abs(q-${s}.));m=max(m,k);o+=k*(hs(ivec3(${i},int(c),77))-.5)*11.;`).join('\n  ')}
  return vec2(m,o);}
float cxf(float q,float c){float e=smoothstep(60.,260.,q)*(1.-smoothstep(600.,860.,q));return e*(sin(q*.0125+c*1.7)*27.+sin(q*.029+c*2.3)*7.);}
// s in -1..1 walks across the canyon: rim, wall, floor, wall, rim
vec3 surf(float s,float d){
  float c=floor(d/CY),q=d-c*CY;vec2 sl=slotAt(q,c);float m=sl.x,C=cxf(q,c)+sl.y;
  float w=mix(20.+4.*sin(q*.021+c*3.1)+2.*sin(q*.057),3.1,m);float a=abs(s),sd=s<0.?-1.:1.;
  if(a<.26){float t=a/.26*1.25;float x=C+sd*t*w;float n=fbm3(vec3(x*.042+9.,3.5,d*.042)),r=1.-abs(2.*vn3(vec3(x*.085,7.5,d*.06))-1.);
    return vec3(x,11.*(n-.5)+2.6*r-3.+7.*t*t*t*t*(1.-m),-d);}
  float k=min((a-.26)/.62,1.);float h=-7.+125.*pow(k,1.45);
  float A=mix(11.,.7,m),n=fbm3(vec3(sd*37.+5.,h*.034,d*.043)),t=fract(h*.052+n*1.5);
  float D=A*(1.9*n-.75+.5*t*(1.-smoothstep(.8,1.,t)));float x=C+sd*(w+h*.11*(1.-m)-D);
  float o=max(a-.88,0.)/.12;return vec3(x+sd*o*130.,h+o*38.*n,-d);}
`;
