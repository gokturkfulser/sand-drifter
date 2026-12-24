import * as THREE from './vendor/three/three.module.min.js';
import { mergeGeometries, mergeVertices } from './vendor/three/utils/BufferGeometryUtils.js';

const $ = id => document.getElementById(id);
const { Track, BEAT, BAR, BARS, DROPS, has } = window.Kumkiran;
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;   // no camera shake, no white flashes
const hyp = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c);   // Math.hypot is many times slower
const V3 = THREE.Vector3, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
await new Promise(r => setTimeout(r, 40));   // let the title paint before the heavy modelling
const opts = new URLSearchParams(location.search);   // dev helpers: ?auto  ?bar=76

/* ───────────────────────── renderer ───────────────────────── */
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' }); }
catch (e) { $('err').hidden = false; $('err').textContent = 'Bu tarayıcıda WebGL açılamadı. Donanım hızlandırmayı açıp tekrar dene.'; throw e; }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.3, 5000);

/* ───────────────────────── shared world uniforms ───────────────────────── */
const U = {
  uTime: { value: 0 }, uTaut: { value: 0 }, uBeat: { value: 0 }, uKick: { value: 0 }, uSun: { value: new V3(0, .15, -1).normalize() },
  uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() },
  uFog: { value: .002 }, uEcl: { value: 0 }, uStar: { value: 0 }, uLight: { value: 1 }, uStorm: { value: 0 },
  uHead: { value: new V3() }, uDir: { value: new V3(0, 0, -1) }, uBeam: { value: 0 },
  uShock: { value: new THREE.Vector4(0, 0, 0, -99) }, uTrail: { value: null }, uC: { value: new THREE.Vector2() }, uMnd: { value: new V3(0, 0, 0) },
  uNz: { value: null }, uFb: { value: null }, uWA: { value: null }, uWN: { value: null }, uSG: { value: null }, uSR: { value: null }, uDT: { value: null },
};
{ const d = new Uint8Array(256 * 256), q = rng(4711); for (let i = 0; i < d.length; i++) d[i] = q() * 256; const t = U.uNz.value = new THREE.DataTexture(d, 256, 256, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; }
// bar, zenith, horizon, sun colour, seam glow, fog, sun height, eclipse, stars, light, storm, beam
const KEYS = [
  [0,   [.07,.17,.36], [.80,.36,.15], [1.0,.58,.26], [1.0,.36,.07], .0013, .150, 0, 0, 1.0, .1, 0],
  [16,  [.07,.10,.29], [.86,.26,.09], [1.0,.46,.16], [1.0,.30,.05], .0015, .135, 0, 0, 1.0, .2, .1],
  [32,  [.07,.035,.12], [.66,.14,.05],  [1.0,.32,.10], [1.0,.22,.05], .0024, .125, 0, .1, .8, .8, .5],
  [39.7,[.08,.03,.06], [.46,.065,.03], [1.0,.22,.07], [1.0,.14,.035], .0036, .130, 0, .1, .6, 1., .9],
  [40.3,[.12,.02,.05], [.86,.095,.035],[1.0,.25,.07], [1.0,.17,.04], .0016, .140, 0, .2, 1.1, .35, .7],
  [44,  [.035,.13,.21], [.88,.34,.20], [1.0,.52,.26], [1.0,.26,.07], .0013, .135, 0, .15, 1.1, .1, .5],
  [56,  [.03,.11,.22], [.80,.22,.16], [1.0,.44,.24], [1.0,.20,.10], .0015, .150, 0, .3, 1.0, .2, .7],
  [62,  [.05,.035,.15], [.66,.12,.12],  [1.0,.34,.18], [1.0,.14,.12], .0024, .165, .1, .4, .85, .3, .9],
  [72,  [.02,.02,.07], [.13,.03,.09],  [1.0,.55,.42], [.75,.12,.60], .0022, .180, .93, .9, .32, .15, 1.2],
  [75.8,[.008,.01,.04],[.07,.035,.10], [1.0,.75,.70], [.5,.25,.9],   .0026, .180, 1, 1, .14, .1, 1.4],
  [76.3,[.008,.012,.055], [.105,.022,.12],  [.85,.80,1.0], [.34,.22,1.0], .0014, .245, 1, 1, .30, .1, 1.3],
  [98,  [.012,.012,.06],[.20,.035,.10],  [1.0,.82,.80], [.85,.20,.55], .0015, .240, 1, 1, .34, .2, 1.2],
  [104, [.45,.40,.42], [1.6,1.05,.75], [1.0,.85,.65], [1.0,.55,.25], .0030, .225, .2, 0, 1.3, .3, .2],
];
let sunH = .15;
function setMood(bar, k = 1) {   // k: how much of the way to go this frame
  let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= bar) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = clamp((bar - a[0]) / (b[0] - a[0]));
  applyMood(a, b, t, k, bar >= 76);
}
function applyMood(a, b, t, k, halo) {
  ['uZen', 'uHor', 'uSunC', 'uGlow'].forEach((k_, j) => { const v = U[k_].value, q = c => lerp(a[j + 1][c], b[j + 1][c], t); v.setRGB(lerp(v.r, q(0), k), lerp(v.g, q(1), k), lerp(v.b, q(2), k)); });
  const n = (j, v) => lerp(v, lerp(a[j], b[j], t), k);
  U.uFog.value = n(5, U.uFog.value); sunH = halo ? .355 : n(6, sunH > .3 ? .15 : sunH); U.uEcl.value = n(7, U.uEcl.value); U.uStar.value = n(8, U.uStar.value); U.uLight.value = n(9, U.uLight.value); U.uStorm.value = n(10, U.uStorm.value); U.uBeam.value = n(11, U.uBeam.value);
    // at the second drop the black sun jumps, under the flash, to behind the giant's head
  U.uSun.value.set(.06, sunH, -1).normalize();
}
// the rave walks through all of these, in this order, once per song: [name, sky, horizon, sun, glow, fog, height, eclipse, stars, light, storm, beam]
const SKIES = [
  ['altın', [.07,.17,.36], [.80,.36,.15], [1.0,.62,.26], [1.0,.42,.08], .0012, .150, 0, 0, 1.0, .1, 0],
  ['kızıl', [.10,.02,.05], [.84,.085,.03], [1.0,.17,.05], [1.0,.13,.03], .0015, .140, 0, .2, 1.1, .2, .5],
  ['pembe', [.12,.05,.30], [.86,.16,.36], [1.0,.30,.55], [1.0,.14,.46], .0013, .145, 0, .3, 1.0, .1, .4],
  ['yeşil', [.01,.09,.12], [.10,.52,.32], [.42,1.0,.50], [.10,1.0,.42], .0014, .140, 0, .4, .9, .1, .6],
  ['mavi', [.015,.04,.20], [.07,.27,.66], [.34,.68,1.0], [.08,.45,1.0], .0013, .150, 0, .8, .85, .1, .7],
  ['mor tutulma', [.008,.012,.055], [.12,.022,.16], [.85,.80,1.0], [.40,.18,1.0], .0013, .245, 1, 1, .32, .1, 1.3],
  ['mor', [.05,.02,.20], [.40,.10,.66], [.74,.40,1.0], [.58,.16,1.0], .0014, .145, 0, .7, .9, .1, .7],
  ['turkuaz', [.02,.13,.22], [.88,.36,.22], [.50,.96,.92], [.08,.85,.80], .0013, .140, 0, .2, 1.0, .1, .4],
  ['kızıl tutulma', [.02,.006,.012], [.20,.022,.02], [1.0,.72,.55], [1.0,.10,.05], .0014, .245, 1, 1, .34, .1, 1.3],
  ['beyaz şafak', [.20,.27,.40], [.96,.70,.56], [1.0,.90,.74], [1.0,.62,.30], .0014, .150, 0, 0, 1.15, .1, .1],
];


const G_COMMON = /* glsl */`
uniform float uTime,uBeat,uKick,uFog,uEcl,uStar,uLight,uStorm,uBeam; uniform vec3 uSun,uZen,uHor,uSunC,uGlow,uHead,uDir; uniform vec4 uShock; uniform vec2 uC; uniform sampler2D uNz,uFb;
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=p-i;return texture2D(uNz,(i+.5+f*f*(3.-2.*f))*.00390625).r;}
float fbm(vec2 p){return texture2D(uFb,p*.015625).r;}
vec3 atmos(vec3 d){
  float y=max(d.y,0.); vec3 c=mix(uHor,uZen,1.-exp(-y*4.2));
  float s=max(dot(d,uSun),0.); float e=1.-uEcl*.86;
  c+=uSunC*(pow(s,6.)*.13+pow(s,40.)*.32+pow(s,260.)*.75)*uLight*e;
  c+=uGlow*uKick*.05*exp(-y*6.)*(.4+uEcl);
  return c;
}
vec3 fogged(vec3 c,vec3 wp){
  vec3 v=wp-cameraPosition; float d=length(v); v/=d;
  float low=exp(-max(wp.y-4.,0.)*.022);
  float f=1.-exp(-pow(d*uFog*.80*(.55+.75*low),1.35));
  return mix(c,atmos(vec3(v.x,max(v.y,0.),v.z)),f);
}`;
const G_DUNE = /* glsl */`
uniform vec3 uMnd;
float zone(float u,float a,float b){return smoothstep(a-70.,a+70.,u)*(1.-smoothstep(b-70.,b+70.,u));}
float road(float z){float u=-z;return smoothstep(40.,500.,u)*(1.-.9*smoothstep(7200.,7600.,u))*(70.*sin(u*.0041)+34.*sin(u*.0097))+zone(u,2250.,3400.)*28.*sin(u*.021)+zone(u,5900.,7300.)*18.*sin(u*.018);}
float rdg(float a){float s=sin(a);float r=1.-sqrt(s*s+.004);return r*r;}
float dune(vec2 p){
  float wx=p.x+20.*sin(p.y*.011+1.3)+8.*sin(p.y*.029+p.x*.009), wz=p.y+22.*sin(p.x*.0085+.4);
  float a=rdg(wz*.0118+.7*sin(wx*.006))*(.62+.38*sin(wx*.0091+2.))*17.;
  float b=rdg((wx*.6+wz*.8)*.033+.5*sin(wz*.013))*(.6+.4*sin(wx*.017-wz*.006))*5.;
  float h=a+b+1.1*sin(wx*.045+1.)*sin(wz*.039), u=-p.y;
  h*=1.-.95*(1.-smoothstep(-1050.,-900.,u))*(1.-smoothstep(26.,120.,abs(p.x)));
  if(u>1150.){ float d=abs(p.x-road(p.y)), cn=zone(u,2250.,3400.), wr=zone(u,4550.,5900.);
    h*=1.-.96*zone(u,3400.,4550.); h*=1.-.72*cn*(1.-smoothstep(24.,64.,d)); h*=1.-.78*wr*(1.-smoothstep(40.,110.,d)); h*=1.-.45*zone(u,5900.,7300.); h*=1.-.75*smoothstep(7230.,7370.,u)*(1.-smoothstep(40.,130.,d));
    float wo=80.*(1.-cn); h+=cn*smoothstep(24.+wo,43.+wo,d)*(30.+9.*sin(u*.013+p.x*.01)+4.*sin(p.x*.07+u*.05));
    if(wr>0.){ float k=mod(u-4700.,300.); h+=wr*(k<150.&&u<5890.?1.:0.)*(10.*pow(clamp(k/38.,0.,1.),1.5)*(1.-smoothstep(38.,40.5,k))*(1.-smoothstep(24.,40.,d))-20.*smoothstep(40.,43.,k)*(1.-smoothstep(80.,87.,k))*(1.-smoothstep(150.,260.,d))); } }
  vec2 mq=p-uMnd.xy; return h+uMnd.z*exp(-dot(mq,mq)*.018);
}`;
// the ride, in metres from the start: dunes, bones, canyon, salt mirror, wrecks and chasms, black forest, last avenue
const ZB = [0, 1250, 2250, 3400, 4550, 5900, 7300, 1e9], ZN = ['KUMUL DENİZİ', 'KEMİK GEÇİDİ', 'KIZIL KANYON', 'TUZ AYNASI', 'ENKAZ', 'KARA ORMAN', 'SON GEÇİT'];
const zone = (u, i) => smooth(ZB[i] - 70, ZB[i] + 70, u) * (1 - smooth(ZB[i + 1] - 70, ZB[i + 1] + 70, u)), zoneAt = u => { let i = 0; while (i < 6 && u >= ZB[i + 1]) i++; return i; };
const pit = u => ((u - 4700) % 300 + 300) % 300;
function road(z) { const u = -z; return smooth(40, 500, u) * (1 - .9 * smooth(7200, 7600, u)) * (70 * Math.sin(u * .0041) + 34 * Math.sin(u * .0097)) + zone(u, 2) * 28 * Math.sin(u * .021) + zone(u, 5) * 18 * Math.sin(u * .018); }
const rdg = a => { const s = Math.sin(a), r = 1 - Math.sqrt(s * s + .004); return r * r; };
function dune(x, z) {
  const wx = x + 20 * Math.sin(z * .011 + 1.3) + 8 * Math.sin(z * .029 + x * .009), wz = z + 22 * Math.sin(x * .0085 + .4);
  let h = rdg(wz * .0118 + .7 * Math.sin(wx * .006)) * (.62 + .38 * Math.sin(wx * .0091 + 2)) * 17
    + rdg((wx * .6 + wz * .8) * .033 + .5 * Math.sin(wz * .013)) * (.6 + .4 * Math.sin(wx * .017 - wz * .006)) * 5
    + 1.1 * Math.sin(wx * .045 + 1) * Math.sin(wz * .039);
  const u = -z; if (u < -900) h *= 1 - .95 * (1 - smooth(-1050, -900, u)) * (1 - smooth(26, 120, Math.abs(x)));
  if (u > 1150) {
    const d = Math.abs(x - road(z)), cn = zone(u, 2), wr = zone(u, 4);
    h *= 1 - .96 * zone(u, 3); h *= 1 - .72 * cn * (1 - smooth(24, 64, d)); h *= 1 - .78 * wr * (1 - smooth(40, 110, d)); h *= 1 - .45 * zone(u, 5); h *= 1 - .75 * smooth(7230, 7370, u) * (1 - smooth(40, 130, d));
    const wo = 80 * (1 - cn); h += cn * smooth(24 + wo, 43 + wo, d) * (30 + 9 * Math.sin(u * .013 + x * .01) + 4 * Math.sin(x * .07 + u * .05));
    if (wr > 0) { const k = pit(u); if (k < 150 && u < 5890) h += wr * (10 * Math.pow(clamp(k / 38), 1.5) * (1 - smooth(38, 40.5, k)) * (1 - smooth(24, 40, d)) - 20 * smooth(40, 43, k) * (1 - smooth(80, 87, k)) * (1 - smooth(150, 260, d))); }
  } return h;
}

/* Surfaces are painted once, at load, into textures with mipmaps. That costs nothing per frame, stays sharp up close and does not shimmer far away. */
const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
function bake(w, h, body, out, format = THREE.RGBAFormat) {
  const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: aniso, format });
  const m = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', depthTest: false, fragmentShader: `varying vec2 u;
  float hs(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  float pn(vec2 p,vec2 e){p=mod(p,e);vec2 i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);vec2 j=mod(i+1.,e);return mix(mix(hs(i),hs(vec2(j.x,i.y)),f.x),mix(hs(vec2(i.x,j.y)),hs(j),f.x),f.y);}
  float pf(vec2 v,vec2 e){float a=.5,q=0.;for(int i=0;i<5;i++){q+=a*pn(v*e+float(i)*7.,e);e*=2.;a*=.5;}return q/.97;}
  vec4 cells(vec2 v,vec2 e){vec2 p=v*e,i=floor(p),f=p-i,id=i;float a=9.,b=9.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 o=vec2(float(x),float(y)),k=mod(i+o,e);vec2 d=o+.5+(vec2(hs(k),hs(k+31.7))-.5)*.72-f;float l=length(d);if(l<a){b=a;a=l;id=k;}else b=min(b,l);}return vec4(a,b-a,id);}
  ${body}
  void main(){ ${out} }` });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), sc = new THREE.Scene(); q.frustumCulled = false; sc.add(q); renderer.setRenderTarget(rt); renderer.render(sc, new THREE.Camera()); renderer.setRenderTarget(null); m.dispose(); return rt.texture;
}
U.uFb.value = bake(2048, 2048, '', 'vec2 v=u*64.;gl_FragColor=vec4(pn(v,vec2(64.))*.5+pn(v*2.+7.,vec2(128.))*.27+pn(v*4.+3.,vec2(256.))*.15+pn(v*8.,vec2(512.))*.08);', THREE.RedFormat);   // four octaves of cloud in one read
{ // the worm: across = once around the body (18.2 m), along = four rings (7.8 m)
  const W = `
  float hW(vec2 v,out float cr,out float tone,out float wear){
    float f=fract(v.y*4.), ring=floor(v.y*4.);
    vec2 wv=v+vec2(pf(v+.3,vec2(6.,5.))-.5,pf(v+.7,vec2(6.,5.))-.5)*vec2(.018,.030);
    vec4 c=cells(wv,vec2(44.,14.)); float edge=smoothstep(.02,.20,c.y), rr=hs(c.zw+5.);
    vec4 c2=cells(wv+.013,vec2(150.,60.)); float e2=smoothstep(.0,.26,c2.y);
    float dome=1.-c.x*c.x*1.1, tilt=(rr-.5)*.05;
    float str=pf(v,vec2(90.,6.)), str2=pf(v+.4,vec2(210.,14.)), big=pf(v+.2,vec2(8.,6.));
    float lip=pow(f,2.6), gap=smoothstep(0.,.055,f)*smoothstep(1.,.972,f);
    float sc=pn(v*vec2(70.,9.)+pf(v,vec2(9.,9.))*3.,vec2(70.,9.)); sc=smoothstep(.80,.90,sc);
    cr=1.-edge*gap*mix(.75,1.,e2); tone=rr*.55+big*.6+(hs(vec2(ring,3.))-.5)*.10; wear=clamp(dome*edge*smoothstep(.45,.75,big+rr*.25)+sc*.8+smoothstep(.80,.97,f)*.75,0.,1.)*gap;
    return edge*(.070+dome*.075+tilt)+e2*.016+str*.050+str2*.018+big*.10+lip*.10+gap*.13-sc*.030;
  }`;
  U.uWN.value = bake(2048, 1024, W, `float cr,tn,we,x; vec2 e=vec2(1./2048.,1./1024.); float a=hW(u,cr,tn,we); float b=hW(u+vec2(e.x,0.),x,x,x), c=hW(u+vec2(0.,e.y),x,x,x);
    vec2 g=vec2((b-a)/(e.x*18.2),(c-a)/(e.y*7.8)); gl_FragColor=vec4(clamp(g*.25+.5,0.,1.),clamp(.44+cr*.45-we*.12+.20*(pf(u,vec2(60.,30.))-.5),0.,1.),1.-cr*.85);`);
  U.uWA.value = bake(2048, 1024, W, `float cr,tn,we; hW(u,cr,tn,we); vec3 c=mix(vec3(.050,.028,.018),vec3(.165,.085,.045),clamp(tn,0.,1.)); c=mix(c,vec3(.36,.22,.12),we*.55); c*=1.-cr*.62; c*=.8+.45*pf(u+.1,vec2(120.,50.)); gl_FragColor=vec4(sqrt(c),1.);`);
  // sand: grains and small combs in a 5 m tile, wind ripples in a 24 m tile. slopes in xy, tone in z, height in w
  const S = (h, m, amp) => [`float hS(vec2 v){${h}}`, `vec2 e=vec2(1./1024.);float a=hS(u);vec2 g=vec2(hS(u+vec2(e.x,0.))-a,hS(u+vec2(0.,e.y))-a)*${amp.toFixed(4)}*1024./${m.toFixed(1)};gl_FragColor=vec4(clamp(g*.5+.5,0.,1.),pf(u+.37,vec2(23.,23.)),a);`];
  U.uSG.value = bake(1024, 1024, ...S('return pf(v,vec2(14.,14.))*.55+pf(v+.5,vec2(90.,90.))*.30+pn(v*300.,vec2(300.))*.12;', 5, .16));
  U.uSR.value = bake(1024, 1024, ...S('float w=pf(v,vec2(4.,4.))*1.5+pf(v+.5,vec2(11.,11.))*.42; float q=fract(dot(v,vec2(11.,29.))+w*1.6); float s=q<.68?smoothstep(0.,.68,q):1.-smoothstep(.68,1.,q); return s*(.55+.6*pf(v+.2,vec2(5.,5.)));', 24, .115));
  // hide, bone, cloth: one small tile
  U.uDT.value = bake(512, 512, ...S('vec4 c=cells(v,vec2(34.));float k=pn(v*vec2(120.,7.),vec2(120.,7.));return smoothstep(0.,.3,c.y)*.30+pf(v,vec2(12.))*.7-smoothstep(.80,.9,k)*.35;', 1, .012));
}

const G_BUMP = /* glsl */`
uniform sampler2D uWA,uWN,uDT;
// slopes across and along the surface, read from a painted texture
vec3 detN(vec3 n,vec3 vp,vec2 uv,vec2 sl){vec3 a=dFdx(vp),b=dFdy(vp);vec2 s=dFdx(uv),t=dFdy(uv);vec3 p=cross(b,n),q=cross(n,a);vec3 T=p*s.x+q*t.x,B=p*s.y+q*t.y;float l=max(dot(T,T),1e-20),m=max(dot(B,B),1e-20);return normalize(n-T*inversesqrt(l)*sl.x-B*inversesqrt(m)*sl.y);}
vec2 det(vec2 p){return (texture2D(uDT,p).xy-.5)*2.;}
vec3 bumpN(vec3 n,vec3 vp,float h){vec3 dx=dFdx(vp),dy=dFdy(vp),r1=cross(dy,n),r2=cross(n,dx);float dt=dot(dx,r1);vec3 g=sign(dt)*(dFdx(h)*r1+dFdy(h)*r2);float ad=abs(dt);g*=min(1.,.75*ad/max(length(g),1e-9));g*=smoothstep(.16,.01,length(dx)+length(dy));return normalize(ad*n-g+1e-9);}
vec2 tri(vec3 p){vec3 a=abs(cross(dFdx(p),dFdy(p)));return a.x>max(a.y,a.z)?p.zy:a.y>a.z?p.xz:p.xy;}`;
// Standard materials join the same air: shared fog, sun-side rim, optional extra chunks.
function air(mat, o = {}) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + (o.vHead ? G_COMMON : '') + '\nvarying vec3 vWP;' + (o.vHead || ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vBody || ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 q=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          q=instanceMatrix*q;
        #endif
        vWP=(modelMatrix*q).xyz; }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + G_COMMON + G_BUMP + '\nvarying vec3 vWP;' + (o.fHead || ''))
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + (o.fRough || ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (o.fNormal || ''))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (o.fColor || ''))
      .replace('#include <opaque_fragment>', `
        { vec3 V=normalize(cameraPosition-vWP); vec3 Nw=(vec4(mix(nonPerturbedNormal,normal,.15),0.)*viewMatrix).xyz; Nw/=max(length(Nw),1e-4);
          float back=pow(max(dot(-V,uSun),0.),3.); float fr=pow(clamp(1.-dot(Nw,V),0.,1.),3.);
          outgoingLight+=uSunC*fr*fr*(back*1.5+.05)*uLight*(1.-uEcl*.55)*${(o.rim ?? 1).toFixed(2)};
          ${o.fLight || ''}
          outgoingLight=clamp(fogged(outgoingLight,vWP),0.,40.); }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => o.key || 'air';
  return mat;
}

/* ───────────────────────── light ───────────────────────── */
const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .12;
Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 1, far: 420 });
const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
scene.add(sun, sun.target, hemi);

/* ───────────────────────── sky ───────────────────────── */
const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), new THREE.ShaderMaterial({
  uniforms: U, side: THREE.BackSide, depthWrite: false,
  vertexShader: `varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: G_COMMON + /* glsl */`
  varying vec3 d;
  void main(){
    vec3 v=normalize(d); vec3 c=atmos(v); if(v.y<-.035){gl_FragColor=vec4(c,1.);return;}   // under the horizon the sand covers it
    const float R=.115;
    vec3 rt=normalize(cross(uSun,vec3(0,1,0))), up=cross(rt,uSun);
    vec2 q=vec2(dot(v,rt),dot(v,up))/R; float fr=step(0.,dot(v,uSun)); float r=length(q)+(1.-fr)*99.;
    // stars and a dust lane
    vec2 sp=vec2(atan(v.x,-v.z),asin(clamp(v.y,-1.,1.)))*62.; vec2 id=floor(sp),f=fract(sp)-.5;
    float hs=h21(id); vec2 o=(vec2(h21(id+3.1),h21(id+8.7))-.5)*.7;
    float st=smoothstep(.12,.0,length(f-o))*step(.80,hs)*(.4+.6*sin(uTime*2.+hs*90.)*.5+.5)*(hs*3.-2.2);
    if(uStar>.01){ float band=exp(-pow((v.x*.75+v.y*.62-.18)*3.1,2.));
    vec3 night=vec3(.95,.95,1.)*st*2.4+mix(vec3(.10,.05,.22),vec3(.35,.12,.24),fbm(sp*.09))*band*pow(fbm(sp*.13+4.),2.)*1.5;
    c+=night*uStar*smoothstep(.02,.3,v.y)*smoothstep(1.1,2.6,r); }
    // high streaks of dust
    vec2 cp=v.xz/(v.y+.09); float cl=fbm(cp*vec2(.5,1.5)+vec2(uTime*.006,0.)); cl=smoothstep(.46,.82,cl)*smoothstep(.0,.16,v.y)*smoothstep(.95,.3,v.y);
    float near=pow(max(dot(v,uSun),0.),4.);
    c=mix(c,uHor*.75+uSunC*near*.9*uLight,cl*.55*(1.-uEcl*.55));
    // the sun, then the thing that eats it
    float moon=length(q-vec2(-3.6,1.7)*(1.-uEcl)); float disc=smoothstep(1.,.965,r); float shade=smoothstep(1.04,1.015,moon);
    vec3 S=uSunC*(3.4+1.4*smoothstep(1.,.2,r))*uLight*(1.-.0*uEcl);
    S=mix(S,uSunC*2.2,uEcl);
    c=mix(c,S,disc*(1.-shade));
    float a=atan(q.y,q.x), rr=max(r-1.,0.);
    float ray=.55+.6*fbm(vec2(a*2.6+3.,r*.35-uTime*.05))+.5*pow(vn(vec2(a*7.,uTime*.12)),3.);
    float full=smoothstep(.8,1.,uEcl);
    vec3 cor=mix(vec3(1.),uSunC,.35)*(exp(-rr*20.)*3.0+exp(-rr*3.2)*.50*ray*ray+exp(-rr*1.0)*.09*ray)*(1.+uKick*.7);
    cor+=uGlow*exp(-rr*1.1)*.5*(.35+uKick);
    // rings leave the black sun on every kick
    float wv=fract(uBeat); cor+=uGlow*exp(-pow((r-1.-wv*4.5)*4.,2.))*(1.-wv)*.55*step(.01,uKick+.02);
    c+=cor*full*(1.-smoothstep(1.02,.985,r));
    c=mix(c,vec3(.0015,.001,.004),full*smoothstep(1.02,.99,r));
    gl_FragColor=vec4(clamp(c,0.,40.),1.);
  }`,
}));
sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

/* ───────────────────────── the giant on the horizon ───────────────────────── */
const lady = window.Colossus(THREE, U, G_COMMON, scene, renderer, has); let ladyUp = 0, ladyT = -1;
// build shaders ahead of time, for the very kind of picture they will be drawn into: otherwise the first sight of a thing stalls the ride
async function warmUp(o) { const t = renderer.getRenderTarget();  renderer.setRenderTarget(comp.renderTarget1); let q; try { q = renderer.compileAsync(o, camera, scene); } catch { } renderer.setRenderTarget(t); if (!warmUp.p) warmUp.p = Promise.all(comp.warm()); try { await Promise.race([Promise.all([q, warmUp.p]), new Promise(r => setTimeout(r, 6000))]); } catch { } }
async function raise(q) { lady.build(q); lady.ready = false; await warmUp(lady.G); lady.ready = true; }
function dance(dt, t, bar) {
  const menu = !rave.on && (mode === 'title' || mode === 'select' || mode === 'end'), quiet = menu, b = quiet && amb ? Math.max(0, (actx.currentTime - (actx.outputLatency || actx.baseLatency || 0) - amb.t0) / BAR) : bar;
  // she climbs out of the sand over the first four bars, one push on every beat
  const q = clamp(bar / 4) * 16, f = Math.floor(q), up = menu || rave.on ? 1 : mode === 'intro' ? 0 : bar < 4 ? (f + 1 - Math.exp(-(q - f) * 4)) / 16 : 1; const now = performance.now() / 1000; if (lady.ready && ladyT < 0) ladyT = now; ladyUp = Math.min(up, smooth(0, 4, now - ladyT));
  lady.update(dt, t, b + .018 / BAR, {   // drawn one frame ahead, because the screen shows it a frame later
    quiet, camera, from: ladyUp, show: lady.ready && mode !== 'intro' && mode !== 'select' || dev.lady, feel: dev.feel || (rave.on ? rave.feel : null), halo: rave.on ? SKIES[rave.sky][7] > .5 : undefined, tall: rave.on || dev.tall ? 1 : menu ? .35 : .25 });
}

/* ───────────────────────── trail: a scrolling height print of everything that crossed the sand ───────────────────────── */
const TR = 320, TN = 1024;
const rt = () => new THREE.WebGLRenderTarget(TN, TN, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, generateMipmaps: false });
let trA = rt(), trB = rt();
const trailMat = new THREE.ShaderMaterial({
  uniforms: { t: { value: null }, c0: { value: new THREE.Vector2() }, c1: { value: new THREE.Vector2() }, seg: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, dt: { value: 0 } },
  vertexShader: `varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader: /* glsl */`
  uniform sampler2D t; uniform vec2 c0,c1; uniform vec4 seg[6]; uniform float dt; varying vec2 u;
  const float S=${TR.toFixed(1)};
  vec2 wpos(vec2 c){vec2 p=u*S; return p+S*floor((c-p)/S+.5);}
  void main(){
    vec2 p=wpos(c1), q=wpos(c0); vec2 v=texture2D(t,u).rg; if(distance(p,q)>1.) v=vec2(0.);
    v*=exp(-dt*vec2(.055,.5));
    float dmin=99.,w=0.;
    for(int i=0;i<5;i++){vec2 a=seg[i].xy,b=seg[i+1].xy; vec2 pa=p-a,ba=b-a; float h=clamp(dot(pa,ba)/max(dot(ba,ba),.001),0.,1.); float d=length(pa-ba*h)-(1.-mix(seg[i].z,seg[i+1].z,h))*30.; if(d<dmin){dmin=d;w=mix(seg[i].w,seg[i+1].w,h);}}
    float g=smoothstep(4.6,1.2,dmin); float m=exp(-pow((dmin-5.4)/1.5,2.));
    float depth=mix(v.r,-1.,g); depth=max(depth,m*.62-g*2.) ; v.r=dmin<9.?mix(v.r,depth,max(g,m)):v.r; v.g=max(v.g,max(g,m*.7)*w);
    gl_FragColor=vec4(clamp(v,-1.5,1.5),0.,1.);
  }`,
});
const fsScene = new THREE.Scene(), fsCam = new THREE.Camera(); fsScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), trailMat));

/* ───────────────────────── sand ───────────────────────── */
const TER = matchMedia('(pointer:coarse)').matches ? 200 : 264;
const tg = new THREE.BufferGeometry(); {
  const n = TER + 1, p = new Float32Array(n * n * 3), ix = new Uint32Array(TER * TER * 6);
  const w = t => 118 * t + 1500 * Math.pow(Math.abs(t), 4.2) * Math.sign(t);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++) { p[k++] = w(i / TER * 2 - 1); p[k++] = 0; p[k++] = w(j / TER * 2 - 1); }
  for (let j = 0, k = 0; j < TER; j++) for (let i = 0; i < TER; i++) { const a = j * n + i, b = a + n; ix[k++] = a; ix[k++] = b; ix[k++] = a + 1; ix[k++] = a + 1; ix[k++] = b; ix[k++] = b + 1; }
  tg.setAttribute('position', new THREE.BufferAttribute(p, 3)); tg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(p.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); tg.setIndex(new THREE.BufferAttribute(ix, 1));
}
const sandMat = new THREE.ShaderMaterial({
  lights: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...U },
  vertexShader: `#include <common>
  #include <shadowmap_pars_vertex>
  ` + G_COMMON + G_DUNE + /* glsl */`
  uniform sampler2D uTrail; varying vec3 vW; varying float vSh; varying vec2 vG;
  void main(){
    vec3 p=vec3(position.x+uC.x,0.,position.z+uC.y);
    float h=dune(p.xz); vec2 dc=abs(p.xz-uC); float k=smoothstep(155.,135.,max(dc.x,dc.y));
    p.y=h+texture2D(uTrail,p.xz/${TR.toFixed(1)}).r*k*1.15;
    vG=vec2(dune(p.xz+vec2(.6,0.))-h,dune(p.xz+vec2(0.,.6))-h)/.6;
    // dune self-shadow: walk toward the sun
    float sh=1.; for(int i=1;i<13;i++){float t=float(i*i)*1.25+2.; vec3 q=vec3(p.x,h+.3,p.z)+uSun*t; sh=min(sh,.5+(q.y-dune(q.xz))/(t*.045+.35));}
    vSh=smoothstep(0.,1.,sh);
    vW=p; vec4 worldPosition=vec4(p,1.); vec3 transformedNormal=normalMatrix*vec3(0,1,0);
    #include <shadowmap_vertex>
    gl_Position=projectionMatrix*viewMatrix*worldPosition;
  }`,
  fragmentShader: `#include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  ` + G_COMMON + G_DUNE + /* glsl */`
  uniform sampler2D uTrail,uSG,uSR; varying vec3 vW; varying float vSh; varying vec2 vG;
  float tr(vec2 p){return texture2D(uTrail,p/${TR.toFixed(1)}).r;}
  void main(){
    vec2 p=vW.xz; vec3 V=cameraPosition-vW; float d=length(V); V/=d;
    vec2 dg=abs(p-uC); vec2 g=vG; if(max(dg.x,dg.y)>105.){ float e=.35+d*.004; float h0=dune(p); g=vec2(dune(p+vec2(e,0.))-h0,dune(p+vec2(0.,e))-h0)/e; }   // close by the mesh is fine enough to carry the slope
    float zu=-p.y, salt=zone(zu,3400.,4550.), rock=smoothstep(.62,1.15,length(g))*(zone(zu,2250.,3400.)+zone(zu,4550.,5900.)); float crk=0.;
    vec2 dc=abs(p-uC); float k=smoothstep(155.,135.,max(dc.x,dc.y)); vec2 trv=texture2D(uTrail,p/${TR.toFixed(1)}).rg*k;
    const float te=.45; vec2 tgv=vec2(tr(p+vec2(te,0.))-tr(p-vec2(te,0.)),tr(p+vec2(0.,te))-tr(p-vec2(0.,te)))/(2.*te)*k;
    g+=tgv*1.5;
    // wind ripples
    float rf=smoothstep(210.,60.,d)*(1.-smoothstep(.15,.6,abs(trv.r)))*(1.-salt)*(1.-rock);
    vec4 rp=texture2D(uSR,p/24.), gr=texture2D(uSG,p/5.); float rk=rf*(.35+.75*smoothstep(.25,.75,vn(p*.045)));
    g+=(rp.xy-.5)*2.*rk; g+=(gr.xy-.5)*2.*(.34+abs(trv.r)*1.3)*smoothstep(120.,20.,d);
    float band=0.; if(rock>.01){ float yy=vW.y+fbm(p*.045)*7.; band=fbm(vec2(yy*.75,p.x*.02+p.y*.02)); float lg=vn(vec2(yy*2.6,(p.x+p.y)*.05)); g*=1.+rock*(lg-.5)*1.5; g+=rock*(vec2(fbm(vec2(p.x+p.y,vW.y)*.55),fbm(vec2(p.x-p.y,vW.y)*.55+9.))-.5)*2.2; }
    if(salt>.01&&d<260.){ vec2 cp2=p*.16+vn(p*.3)*.5,ci=floor(cp2),cf=fract(cp2); float m1=9.,m2=9.; for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 o=vec2(float(i),float(j));vec2 q=o+vec2(h21(ci+o),h21(ci+o+17.))-cf;float dd=length(q);if(dd<m1){m2=m1;m1=dd;}else m2=min(m2,dd);} crk=smoothstep(.09,.01,m2-m1)*salt*smoothstep(260.,60.,d); g+=(vec2(vn(p*2.3),vn(p*2.3+5.))-.5)*.10*salt; }
    vec3 N=normalize(vec3(-g.x,1.,-g.y));
    float sh=vSh*mix(1.,getShadowMask(),1.-smoothstep(50.,62.,distance(p,uC)));
    float nl=max(dot(N,uSun),0.);
    vec3 alb=mix(vec3(.56,.26,.105),vec3(.76,.43,.20),vn(p*.02)*.55+gr.z*.45+.05); alb*=1.+rk*(rp.w-.45)*.55; alb*=.86+.28*gr.w; alb=mix(alb,mix(vec3(.17,.062,.036),vec3(.50,.20,.095),smoothstep(.25,.7,band)),clamp(rock,0.,1.)); alb=mix(alb,vec3(.66,.52,.43)*(.75+.4*vn(p*.4)),salt*.9); alb*=1.-crk*.55; alb*=1.-.22*smoothstep(0.,-1.,trv.r);
    vec3 L=uSunC*uLight*(1.-uEcl*.35);
    vec3 c=alb*L*sh*(nl*3.3+pow(nl,.5)*.16);
    c+=alb*(uZen*(1.0+.5*N.y)+uHor*(.34+.22*max(dot(N.xz,normalize(uSun.xz)),0.)));
    // light carried through the crest, and the long road of glare under the sun
    vec3 H=normalize(uSun+V); float fz=pow(clamp(1.-dot(N,V),0.,1.),4.);
    c+=L*sh*pow(max(dot(N,H),0.),26.)*(.10+fz*2.0)*vec3(1.,.72,.45);
    float bk=pow(max(dot(-V,uSun),0.),6.); c+=L*bk*fz*.45*sh*alb;
    if(salt>.01){ vec3 rv=reflect(-V,normalize(vec3(-g.x*.35,1.,-g.y*.35))); c=mix(c,atmos(normalize(vec3(rv.x,abs(rv.y)+.01,rv.z)))*1.05,salt*(.10+.72*fz)*(1.-crk)); }
    if(zone(zu,4550.,5900.)>.5&&vW.y<-3.) c+=uGlow*smoothstep(-3.,-17.,vW.y)*(.22+uKick*.7)*(.4+.8*fbm(p*.2+uTime*.1));
    // grains that catch the sun
    if(d<70.){ vec2 cp=p*9.; vec2 id=floor(cp); float r=h21(id); vec3 gn=normalize(N+(vec3(h21(id+1.7),h21(id+4.3),h21(id+9.1))-.5)*1.3);
      float gl=pow(max(dot(gn,H),0.),90.)*step(.55,r)*smoothstep(.45,.1,length(fract(cp)-.5)); c+=(L*sh*13.+uGlow*uKick*uEcl*3.)*gl*smoothstep(70.,15.,d); }
    // sand snakes blown along the ground
    float bl=fbm(vec2(p.x*.05+uTime*.9,p.y*.022-uTime*.25)+vn(p*.03)*2.); bl=smoothstep(.5,.85,bl)*(.18+uStorm*.55); c=mix(c,atmos(normalize(vec3(-V.x,.03,-V.z)))*.8,bl*.6);
    // bass standing-waves around the worm
    float hd=distance(p,uHead.xz); float cy=pow(.5+.5*sin(hd*1.5-uBeat*6.2832),14.)*exp(-hd*.045)*uKick; c+=uGlow*cy*(.14+uEcl*.40);
    c+=uGlow*trv.g*(.10+uEcl*.7)*(.35+uKick)*smoothstep(-.1,-.9,trv.r);
    // shockwave
    float sa=uTime-uShock.w; float sr=distance(p,uShock.xy)-sa*95.; c+=uGlow*exp(-pow(sr/(2.+sa*5.),2.))*exp(-sa*2.4)*uShock.z*2.4;
    // head beam
    vec3 hv=vW-uHead; float hl=length(hv); float cone=smoothstep(.80,.97,dot(hv/hl,uDir)); c+=alb*mix(uGlow,vec3(1.),.35)*cone*uBeam*(1.+uKick*.8)*30./(18.+hl)*max(dot(N,-hv/hl)+.35,0.)*smoothstep(230.,40.,hl);
    gl_FragColor=vec4(clamp(fogged(c,vW),0.,40.),1.);
  }`,
});

const sand = new THREE.Mesh(tg, sandMat); sand.frustumCulled = false; sand.receiveShadow = true; scene.add(sand);

/* ───────────────────────── worm ───────────────────────── */
const SEG = 1.95;
const wormMat = air(new THREE.MeshStandardMaterial({ roughness: .58, metalness: .18, color: 0x1d120e }), {
  key: 'worm', rim: 1.25,
  vHead: 'attribute vec3 aW; varying vec3 vA;', vBody: 'vA=aW;',
  fHead: 'varying vec3 vA;',
  fColor: /* glsl */`
    float seg=vA.x/${SEG}; float f=fract(seg), phi=vA.y; vec2 wu=vec2(phi*.15915494,seg*.25); vec4 wa=texture2D(uWA,wu), wn=texture2D(uWN,wu);
    float n1=fbm(vec2(phi*1.6,vA.x*.19)), n2=vn(vec2(phi*26.,vA.x*7.)); float ins=1.-vA.z;
    diffuseColor.rgb=mix(vec3(.020,.010,.008),wa.rgb*wa.rgb*(.55+.95*n1),ins);
    float dust=smoothstep(.40,.85,n1+.30*cos(phi)-.15+(1.-wn.w)*.35); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.175,.08),dust*.42*ins);
  `, fNormal: 'normal=detN(normal,-vViewPosition,wu,(wn.xy-.5)*4.*ins*.95);', fRough: 'roughnessFactor=clamp(wn.z+dust*.25,.22,1.);',
  fLight: /* glsl */`
    outgoingLight*=mix(1.,wn.w,.75*ins);
    float crack=smoothstep(.10,.0,min(f,1.-f)+.05*n2)*(1.-vA.z);
    float run=pow(1.-fract(uBeat-vA.x*.016),5.);
    float side=smoothstep(.35,1.0,abs(sin(phi)));
    outgoingLight+=uGlow*crack*(.25+run*3.2+uKick*.7)*(.35+side)*(.42+uEcl*1.0);
    float vein=smoothstep(.055,.0,abs(vn(vec2(phi*4.+3.,vA.x*.55))-.5))*side*(1.-vA.z); outgoingLight+=uGlow*vein*(.05+run*.9)*(.5+uEcl);
    // throat: rings like a speaker cone
    float th=vA.z; float rg=pow(.5+.5*sin(vA.x*5.2+uBeat*6.2832),6.); outgoingLight+=uGlow*th*(rg*(.8+uKick*4.)+.25+uKick*.5);
  `,
});
const boneMat = air(new THREE.MeshStandardMaterial({ color: 0x8d7458, roughness: .5, metalness: .05 }), { key: 'bone', rim: 1.1,
  vHead: 'varying vec2 vUu;varying vec3 vO;', vBody: 'vUu=uv;vO=position;', fHead: 'varying vec2 vUu;varying vec3 vO;',
  fColor: `vec2 bp=tri(vO); float b1=fbm(bp*1.3),b2=vn(vec2(vUu.y*46.,vUu.x*9.)),b3=pow(.5+.5*sin(vUu.x*150.+b1*9.),4.); float hB=b1*.12+b2*.035-b3*.03; diffuseColor.rgb*=.42+b1*.9+b2*.25-b3*.25; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.028,.02),smoothstep(.35,0.,vUu.x)*.55);`,
  fNormal: 'normal=detN(normal,-vViewPosition,bp*.5,det(bp*.5)*.8);', fRough: 'roughnessFactor=clamp(.32+b1*.6,.2,1.);' });

/* sculpted parts carry colour, roughness, metalness and glow per vertex; the shader adds weave, scratches and dust */
const sculpted = (key, K, H) => air(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), { key, rim: key === 'skull' ? 1.1 : 1.35,
  vHead: 'attribute vec3 aProp;varying vec3 vPr;varying vec3 vO;', vBody: 'vPr=aProp;vO=position;', fHead: 'varying vec3 vPr;varying vec3 vO;',
  fColor: `vec2 tp=tri(vO)*${K.toFixed(3)}; float cl=smoothstep(.85,.95,vPr.x), g1=fbm(tp*34.), g2=fbm(tp*9.+4.), sc=smoothstep(.70,.76,vn(tp*vec2(230.,21.)))*(1.-cl)*step(.04,vPr.y);
    float ff=1.-smoothstep(.6,2.2,(fwidth(tp.x)+fwidth(tp.y))*420.); float wv=sin(tp.x*420.)*sin(tp.y*420.)*ff*cl;
    float hB=(g1*mix(.006,.012,cl)+g2*.012+wv*.0011-sc*.004)*${H.toFixed(3)};
    diffuseColor.rgb*=mix(.55+g1*.75+g2*.35,.74+g1*.32+g2*.2,cl)+wv*.16; diffuseColor.rgb+=sc*vec3(.16,.13,.10)*(.3+vPr.y);
    float du=smoothstep(.42,.85,g2+.35*g1-.1)*(1.-vPr.z)*smoothstep(.10,.30,vPr.x); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.19,.09),du*mix(.32,.17,cl));`,
  fRough: 'roughnessFactor=clamp(vPr.x*(.8+g1*.5)+du*.25-sc*.1,.12,1.); metalnessFactor=vPr.y*(1.-du*.7);',
  fNormal: 'normal=detN(normal,-vViewPosition,tp*3.2,det(tp*3.2)*mix(.45,.75,cl));', fLight: 'outgoingLight+=uGlow*vPr.z*(1.1+uKick*4.5);' });
const riderMat = sculpted('sculpt', 1, 2.15), skullMat = sculpted('skull', .075, 12);
// the same vertices with far fewer triangles: snap to a grid, drop what collapses
function lighter(g, cells) {
  g.computeBoundingBox(); const b = g.boundingBox, h = (b.max.y - b.min.y) / cells, P = g.attributes.position.array, I = g.index.array, map = new Map(), rep = new Uint32Array(P.length / 3), out = [];
  for (let i = 0; i < rep.length; i++) { const k = Math.floor((P[i * 3] - b.min.x) / h) + 512 * (Math.floor((P[i * 3 + 1] - b.min.y) / h) + 512 * Math.floor((P[i * 3 + 2] - b.min.z) / h)); let q = map.get(k); if (q === undefined) map.set(k, q = i); rep[i] = q; }
  for (let i = 0; i < I.length; i += 3) { const x = rep[I[i]], y = rep[I[i + 1]], z = rep[I[i + 2]]; if (x !== y && y !== z && x !== z) out.push(x, y, z); }
  const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(out); return q;
}
const toGeo = m => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(m.col, 3)); g.setAttribute('aProp', new THREE.BufferAttribute(m.prop, 3)); g.setIndex(new THREE.BufferAttribute(m.idx, 1)); return g; };
const skullGeo = toGeo(window.Sculpt.skull());

class Worm {
  constructor({ len = 84, R = 2.9, cols = matchMedia('(pointer:coarse)').matches ? 56 : 84, sub = matchMedia('(pointer:coarse)').matches ? 7 : 9, scale = 1 } = {}) {
    this.scale = scale; this.len = len; this.NL = 2.4; this.n = Math.ceil(len / this.NL) + 2; this.p = new Float32Array(this.n * 3); this.roll = 0; this.breath = 0; this.open = 0; this.jaws = [];
    const prof = []; // [arc from nose, radius, inside?]
    for (let i = 0; i <= 9; i++) { const t = i / 9; prof.push([6.5 * (1 - t), lerp(.25, 2.05, Math.pow(t, .7)) + .10 * Math.sin(i * Math.PI), 1]); }
    prof.push([-.45, 2.25, .6], [-.7, 2.5, .15], [-.35, 2.78, 0], [.5, 2.95, 0]);
    for (let s = 1; s <= len; s += SEG / sub) prof.push([s, R * (.98 + .13 * smooth(4, 16, s)) * Math.pow(clamp((len - s) / (len * .72)), .62) + .04, 0]);
    this.rows = prof.length; this.cols = cols + 1; this.prof = prof;
    const N = this.rows * this.cols, loc = this.loc = new Float32Array(N * 3), aW = new Float32Array(N * 3), ix = [];
    for (let i = 0, k = 0; i < this.rows; i++) for (let j = 0; j <= cols; j++, k += 3) {
      const [s, r0, ins] = prof[i], th = (j % cols) / cols * Math.PI * 2, phi = Math.atan2(Math.cos(th), Math.sin(th)); // phi: 0 = top of the back
      let r = r0; const f = (s / SEG) % 1;
      if (!ins && s > .6) {
        const tail = clamp((len - s) / 30);
        r *= 1 + (.13 * f * f - .03) * (.4 + .6 * tail);
        r *= 1 - .055 * smooth(.25, 0, Math.abs(Math.sin(phi * 4.5)));
        const sp = Math.exp(-Math.pow((Math.abs(phi) - 1.05) / .13, 2)), sp2 = Math.exp(-Math.pow((Math.abs(phi) - .62) / .09, 2));
        r += (sp * 1.25 + sp2 * .5 * smooth(11, 16, s)) * Math.pow(f, 1.8) * tail * smooth(2.5, 7, s);
      }
      if (ins < .5 && s < 3) r *= 1 + .10 * Math.pow(Math.abs(Math.cos(phi * 2)), 3) * smooth(3, 0, s);   // four-cornered lip
      loc[k] = Math.cos(th) * r * 1.07; loc[k + 1] = Math.sin(th) * r * (Math.sin(th) > 0 ? .93 : 1); loc[k + 2] = -s;
      aW[k] = s; aW[k + 1] = phi; aW[k + 2] = ins;
    }
    for (let i = 0; i < this.rows - 1; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j, b = a + cols + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = this.g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(loc.slice(), 3)); g.setAttribute('aW', new THREE.BufferAttribute(aW, 3)); g.setIndex(ix); g.computeVertexNormals();
    const nn = this.ln = g.attributes.normal.array.slice();
    for (let i = 0; i < this.rows; i++) { const a = i * (cols + 1) * 3, b = a + cols * 3; for (let c = 0; c < 3; c++) nn[a + c] = nn[b + c] = (nn[a + c] + nn[b + c]) / 2; }
    g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    this.obj = new THREE.Group(); const m = new THREE.Mesh(g, wormMat); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = scale === 1; this.obj.add(m);
    this.head = new THREE.Group(); this.head.matrixAutoUpdate = false; this.obj.add(this.head); this.buildHead();
  }
  buildHead() {
    const horn = (pts, r, rad = 9) => {
      const c = new THREE.CatmullRomCurve3(pts.map(p => new V3(...p))), n = 26, g = new THREE.TubeGeometry(c, n, 1, rad, false), P = g.attributes.position, v = new V3(), o = new V3();
      for (let i = 0; i <= n; i++) { c.getPointAt(i / n, o); const k = r * Math.pow(1 - i / n, .75) * (1 + .07 * Math.sin(i * 2.4)) + .015; for (let j = 0; j <= rad; j++) { const q = i * (rad + 1) + j; v.fromBufferAttribute(P, q).sub(o).multiplyScalar(k).add(o); P.setXYZ(q, v.x, v.y, v.z); } }
      g.computeVertexNormals(); return g;
    };
    for (const s of [1, -1]) {
      for (const [g, x, y] of [[horn([[0, 0, 0], [s * .6, -.5, 1.4], [s * .3, -.6, 2.8], [s * -.8, -.2, 3.6]], .46), 2.1, -1.6], [horn([[0, 0, 0], [s * .3, .1, .9], [s * .1, -.3, 1.8], [s * -.5, -1.0, 2.3]], .32), 1.6, 1.5]]) {
        const j = new THREE.Mesh(g, boneMat); j.castShadow = true; j.position.set(s * x, y, -1); this.head.add(j); this.jaws.push([j, s, Math.sign(y), x, y]); }
    }
    const sk = new THREE.Mesh(skullGeo, skullMat); sk.castShadow = true; sk.receiveShadow = this.scale === 1; this.head.add(sk); this.sk = sk;
    const eg = []; for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const e = new THREE.SphereGeometry(.23 - i * .02, 12, 8); e.scale(.8, .62, 1.25); const a = .42 + i * .26; e.translate(s * Math.sin(a) * 3.36, Math.cos(a) * 3.12, -1.2 - i * .75); eg.push(e); }
    this.head.add(new THREE.Mesh(mergeGeometries(eg), glowMat));
  }
  // centre-line at arc length s (world units before scale)
  at(s, o) {
    const x = s / this.NL, i = clamp(Math.floor(x), 0, this.n - 2), t = x - i, p = this.p, n = this.n;
    const a = Math.max(0, i - 1) * 3, b = i * 3, c = (i + 1) * 3, d = Math.min(n - 1, i + 2) * 3;
    for (let k = 0; k < 3; k++) {
      const p1 = p[b + k], p2 = p[c + k], p0 = i === 0 ? 2 * p1 - p2 : p[a + k], p3 = p[d + k];
      const u = i === 0 && t < 0 ? 0 : t, ex = i === 0 && t < 0 ? t : 0, m1 = (p2 - p0) / 2, m2 = (p3 - p1) / 2, u2 = u * u, u3 = u2 * u;
      o[k] = (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * m2 + ex * m1;
      o[k + 3] = -((6 * u2 - 6 * u) * p1 + (3 * u2 - 4 * u + 1) * m1 + (-6 * u2 + 6 * u) * p2 + (3 * u2 - 2 * u) * m2);
    }
    return o;
  }
  frame(s, roll, o) { // → c(0-2) side(3-5) up(6-8) fwd(9-11)
    const q = this.at(s, this._q || (this._q = new Float64Array(6))); let [cx, cy, cz, tx, ty, tz] = q; const l = hyp(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
    let sx = tz, sz = -tx; const k = hyp(sx, sz) || 1; sx /= k; sz /= k; // up × fwd
    let ux = ty * sz, uy = tz * sx - tx * sz, uz = -ty * sx;
    const cr = Math.cos(roll), sr = Math.sin(roll);
    o[0] = cx; o[1] = cy; o[2] = cz; o[3] = sx * cr + ux * sr; o[4] = uy * sr; o[5] = sz * cr + uz * sr;
    o[6] = ux * cr - sx * sr; o[7] = uy * cr; o[8] = uz * cr - sz * sr; o[9] = tx; o[10] = ty; o[11] = tz; return o;
  }
  update() {
    const P = this.g.attributes.position.array, Nn = this.g.attributes.normal.array, L = this.loc, M = this.ln, f = this._f || (this._f = new Float64Array(12)), S = this.scale;
    for (let i = 0, k = 0; i < this.rows; i++) {
      const s = this.prof[i][0]; this.frame(s, this.roll * Math.exp(-Math.max(0, s) / 26), f);
      const br = (1 + this.open * .55 * smooth(3.5, -.7, s)) * (1 + this.breath * .035 * Math.sin(s * .55 - this.phase));
      for (let j = 0; j < this.cols; j++, k += 3) {
        const x = L[k] * S * br, y = L[k + 1] * S * br, a = M[k], b = M[k + 1], c = M[k + 2];
        P[k] = f[0] + f[3] * x + f[6] * y; P[k + 1] = f[1] + f[4] * x + f[7] * y; P[k + 2] = f[2] + f[5] * x + f[8] * y;
        Nn[k] = f[3] * a + f[6] * b + f[9] * c; Nn[k + 1] = f[4] * a + f[7] * b + f[10] * c; Nn[k + 2] = f[5] * a + f[8] * b + f[11] * c;
      }
    }
    this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true;
    const op = 1 + this.open * .5; this.sk.scale.set(op, op, 1); for (const [j, a, b, x, y] of this.jaws) { j.position.x = a * x * op * (1 + this.open * .25); j.position.y = y * op * (1 + this.open * .25); j.rotation.y = a * this.open * .62; j.rotation.x = -b * this.open * .5; j.scale.setScalar(1 + this.open * .35); }
    this.frame(0, this.roll, f);
    this.head.matrix.set(f[3] * S, f[6] * S, f[9] * S, f[0], f[4] * S, f[7] * S, f[10] * S, f[1], f[5] * S, f[8] * S, f[11] * S, f[2], 0, 0, 0, 1); this.head.matrixWorldNeedsUpdate = true;
  }
}
const glowMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: `varying vec3 w;void main(){vec4 q=vec4(position,1.);
  #ifdef USE_INSTANCING
  q=instanceMatrix*q;
  #endif
  q=modelMatrix*q;w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}`, fragmentShader: G_COMMON + `varying vec3 w;void main(){gl_FragColor=vec4(clamp(fogged(uGlow*(1.6+uKick*5.),w),0.,40.),1.);}` });

const worm = new Worm(); scene.add(worm.obj);
/* sparse bristles: stiff hairs rooted in the plate seams, combed back by the wind */
const hairs = (() => {
  const g = new THREE.CylinderGeometry(.12, 1, 1, 4, 6, true).translate(0, .5, 0), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i); P.setXYZ(i, P.getX(i) * (1 - y * .35), y, P.getZ(i)); }
  // bend in the shader, so that thickness and length can be scaled apart
  const mat = air(new THREE.MeshStandardMaterial({ color: 0x2a160c, roughness: .6 }), { key: 'hair', rim: 2.6, vHead: 'attribute vec2 aH;varying float vH;', vBody: 'vH=position.y; float hs=sin(uTime*(7.+aH.x*5.)+aH.x*40.)*.05+sin(uTime*17.+aH.x*90.)*.02; transformed.z-=(.22+aH.x*.35+hs)*position.y*position.y*aH.y; transformed.y*=1.-.12*position.y;', fHead: 'varying float vH;', fColor: 'diffuseColor.rgb=mix(diffuseColor.rgb*.5,vec3(.60,.36,.17),vH*vH);' });
  const rnd = rng(77), L = []; for (let k = 2; k < 34; k++) for (let i = 0; i < 9; i++) {
    const s = k * SEG - .12, side = rnd() < .5 ? 1 : -1, phi = side * (.12 + Math.pow(rnd(), .8) * 1.45); if (rnd() < .22 || (s > 7.6 && s < 11.4 && Math.abs(phi) < .75)) continue;
    const tail = clamp((84 - s) / 60), n = rnd() < .35 ? 3 : 1; for (let q = 0; q < n; q++) L.push({ s: s + (rnd() - .5) * .25, phi: phi + (rnd() - .5) * .07 * n, len: (.95 + rnd() * rnd() * 1.9) * (.45 + .55 * tail), w: .030 + rnd() * .022, tilt: (rnd() - .5) * .5, R: 0 });
  }
  L.sort((a, b) => a.s - b.s);
  for (const h of L) { let i = worm.prof.findIndex(q => q[0] >= h.s && !q[2] && q[0] > .6); if (i < 0) i = worm.rows - 1; const th = Math.atan2(Math.cos(h.phi), Math.sin(h.phi)), j = Math.round((th < 0 ? th + Math.PI * 2 : th) / (Math.PI * 2) * (worm.cols - 1)), k = (i * worm.cols + j) * 3; h.R = Math.max(h.s < 7 ? 3.3 : 0, hyp(worm.loc[k], worm.loc[k + 1])) - .1; }
  const m = new THREE.InstancedMesh(g, mat, L.length); m.frustumCulled = false; m.receiveShadow = true; g.setAttribute('aH', new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap(h => [rnd(), h.len / h.w])), 2)); worm.obj.add(m);
  const f = new Float64Array(12), o = new V3(), z = new V3(), x = new V3(), M = new THREE.Matrix4();
  return { m, n: L.length, update() {
    for (let i = 0; i < L.length; i++) {
      const h = L[i], S = worm.scale; worm.frame(h.s, worm.roll * Math.exp(-h.s / 26), f); const a = Math.sin(h.phi), b = Math.cos(h.phi), a2 = Math.sin(h.phi + h.tilt), b2 = Math.cos(h.phi + h.tilt);
      o.set(f[3] * a2 + f[6] * b2, f[4] * a2 + f[7] * b2, f[5] * a2 + f[8] * b2); z.set(f[9], f[10], f[11]); o.addScaledVector(z, -.35).normalize(); x.crossVectors(o, z).normalize(); z.crossVectors(x, o); const r = h.R * S;
      M.makeBasis(x.multiplyScalar(h.w * S), o.multiplyScalar(h.len * S), z.multiplyScalar(h.w * S)).setPosition(f[0] + (f[3] * a * 1.05 + f[6] * b * .95) * r, f[1] + (f[4] * a * 1.05 + f[7] * b * .95) * r, f[2] + (f[5] * a * 1.05 + f[8] * b * .95) * r); m.setMatrixAt(i, M);
    } m.instanceMatrix.needsUpdate = true; } };
})();
// the old one: rises across the sun on the drops
const giant = new Worm({ len: 84, sub: 4, cols: 40, scale: 5.2 }); giant.NL = 2.4; giant.obj.visible = false; scene.add(giant.obj);

/* ───────────────────────── rider ───────────────────────── */
const steelMat = air(new THREE.MeshStandardMaterial({ color: 0x9a7a58, roughness: .34, metalness: .92 }), { key: 'steel', rim: 1.2, vHead: 'varying vec3 vO;', vBody: 'vO=position;', fHead: 'varying vec3 vO;', fColor: 'vec2 sp2=tri(vO); float s1=fbm(sp2*22.),s2=vn(sp2*vec2(160.,18.)); float hB=s1*.006+s2*.0015; diffuseColor.rgb*=.5+s1;', fNormal: 'normal=bumpN(normal,-vViewPosition,hB);', fRough: 'roughnessFactor=clamp(.2+s1*.5+s2*.12,.1,1.);' });
const wrapMat = air(new THREE.MeshStandardMaterial({ color: 0x2a140b, roughness: .7 }), { rim: 1.2 });
const cloth = air(new THREE.MeshStandardMaterial({ color: 0xb79f7e, roughness: .95 }), { rim: 1.5 });
const dark = air(new THREE.MeshStandardMaterial({ color: 0x2b1d17, roughness: .8 }), { rim: 1.4 });
const rider = new THREE.Group(), J = {}; {
  // one skinned mesh over the joint hierarchy
  const joint = (n, p, x, y, z) => { const o = new THREE.Group(); o.position.set(x, y, z); p.add(o); J[n] = o; return o; };
  const root = joint('root', rider, 0, 0, 0), hips = joint('hips', root, 0, .94, 0), sp = joint('spine', hips, 0, .08, 0), rest = { hips: [0, 0, 0], spine: [0, .08, 0], head: [0, .57, 0] };
  joint('head', sp, 0, .49, 0);
  for (const [s, x] of [['L', 1], ['R', -1]]) {
    joint('el' + s, joint('sh' + s, sp, x * .205, .395, 0), 0, -.3, 0); joint('kn' + s, joint('hip' + s, hips, x * .1, -.01, 0), 0, -.44, 0);
    rest['sh' + s] = [x * .205, .475, 0]; rest['el' + s] = [x * .205, .175, 0]; rest['hip' + s] = [x * .1, -.01, 0]; rest['kn' + s] = [x * .1, -.45, 0];
  }
  const names = Object.keys(rest), part = (m, at, a, b, w, c, wc) => {  // blend from joint a to b by w(y); c takes a share at the root
    const g = toGeo(m), n = m.pos.length / 3, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const y = m.pos[i * 3 + 1], q = w(y), h = c ? wc(y) : 0; si.set([names.indexOf(a), names.indexOf(b), names.indexOf(c || a), 0], i * 4); sw.set([(1 - q) * (1 - h), q * (1 - h), h, 0], i * 4); }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g.translate(...at);
  };
  J.build = (q, fem) => {
    const w = fem ? .182 : .205, hw = fem ? .094 : .1, at = {}; for (const n of names) at[n] = [...rest[n]]; for (const [s, x] of [['L', 1], ['R', -1]]) { at['sh' + s][0] = at['el' + s][0] = x * w; at['hip' + s][0] = at['kn' + s][0] = x * hw; }
    const gs = [part(q.torso, [0, 0, 0], 'hips', 'spine', y => smooth(.03, .19, y)), part(q.head, at.head, 'spine', 'head', y => smooth(-.07, .03, y))];
    for (const s of ['L', 'R']) { gs.push(part(q['arm' + s], at['sh' + s], 'sh' + s, 'el' + s, y => smooth(-.24, -.36, y), 'spine', y => .4 * smooth(-.02, .06, y))); gs.push(part(q['leg' + s], at['hip' + s], 'hip' + s, 'kn' + s, y => smooth(-.37, -.51, y), 'hips', y => .4 * smooth(-.08, .05, y))); }
    const body = new THREE.SkinnedMesh(mergeGeometries(gs), riderMat); body.castShadow = body.receiveShadow = true; body.frustumCulled = false; body.visible = false; scene.add(body); body.lods = [body.geometry, lighter(body.geometry, 150)];
    body.bind(new THREE.Skeleton(names.map(n => J[n]), names.map(n => new THREE.Matrix4().makeTranslation(-at[n][0], -at[n][1], -at[n][2]))), new THREE.Matrix4());
    return { body, w, hw };
  };
  rider.scale.setScalar(2.15); rider.matrixAutoUpdate = false; scene.add(rider);
}
function scarfMat() { return scarfMat.m || (scarfMat.m = sheet('scarf', 0x7d0f07, '', 'outgoingLight=min(outgoingLight,vec3(.55,.06,.04))+vec3(.55,.018,.008)*(back*back*.55*uLight+uEcl*.16)*(.45+c1);')); }


// joint angles in degrees: [x,y,z]; r = root rotation, y = root lift
const D = Math.PI / 180;
const POSES = {   // both hands on the ropes, facing forward
  ride:  { r: [-10, 0, 0], y: -.10, hips: [4, 0, 0], spine: [12, 0, 0], head: [-6, 0, 0], shL: [-62, 0, 16], elL: [-22, 0, 0], shR: [-62, 0, -16], elR: [-22, 0, 0], hipL: [-32, 0, 21], knL: [44, 0, 0], hipR: [-26, 0, -21], knR: [42, 0, 0] },
  fast:  { r: [6, 0, 0], y: -.30, hips: [16, 0, 0], spine: [30, 0, 0], head: [-38, 0, 0], shL: [-84, 0, 18], elL: [-34, 0, 0], shR: [-84, 0, -18], elR: [-34, 0, 0], hipL: [-82, 0, 22], knL: [92, 0, 0], hipR: [-62, 0, -24], knR: [90, 0, 0] },
  // full lean to the left: hanging off the right rope, free hand skimming the sand
  lean:  { r: [-4, 10, -56], y: 0, hips: [0, 0, -3], spine: [4, -10, -6], head: [-8, 10, 38], shL: [30, 0, 62], elL: [-8, 0, 0], shR: [-84, 0, -46], elR: [-5, 0, 0], hipL: [-58, 0, 16], knL: [78, 0, 0], hipR: [-10, 0, -10], knR: [12, 0, 0] },
  dive:  { r: [8, 0, 0], y: -.52, hips: [28, 0, 0], spine: [48, 0, 0], head: [-58, 0, 0], shL: [-92, 0, 20], elL: [-30, 0, 0], shR: [-92, 0, -20], elR: [-30, 0, 0], hipL: [-118, 0, 24], knL: [128, 0, 0], hipR: [-112, 0, -24], knR: [128, 0, 0] },
  air:   { r: [-24, 0, 0], y: .05, hips: [-4, 0, 0], spine: [-10, 0, 0], head: [8, 0, 0], shL: [-104, 0, 26], elL: [-8, 0, 0], shR: [-104, 0, -26], elR: [-8, 0, 0], hipL: [-54, 0, 20], knL: [62, 0, 0], hipR: [-22, 0, -20], knR: [44, 0, 0] },
  p0:    { r: [-44, 0, 0], y: 0, hips: [6, 0, 0], spine: [-6, 0, 0], head: [26, 0, 0], shL: [-74, 0, 14], elL: [-3, 0, 0], shR: [-74, 0, -14], elR: [-3, 0, 0], hipL: [-14, 0, 18], knL: [14, 0, 0], hipR: [-8, 0, -18], knR: [12, 0, 0] },
  p3:    { r: [8, 0, 0], y: -.46, hips: [22, 0, 0], spine: [40, 0, 0], head: [-54, 0, 0], shL: [-74, 0, 34], elL: [-58, 0, 0], shR: [-74, 0, -34], elR: [-58, 0, 0], hipL: [-108, 0, 26], knL: [120, 0, 0], hipR: [-102, 0, -26], knR: [118, 0, 0] },
  // opening scene
  stand: { r: [0, 0, 0], y: 0, hips: [0, 0, 0], spine: [2, 0, 0], head: [6, 0, 0], shL: [6, 0, 36], elL: [-10, 0, 0], shR: [6, 0, -36], elR: [-10, 0, 0], hipL: [0, 0, 9], knL: [2, 0, 0], hipR: [0, 0, -9], knR: [2, 0, 0] },
  strike:{ r: [-4, 0, 0], y: 0, hips: [0, 0, 0], spine: [-6, 0, 0], head: [-8, 0, 0], shL: [-128, 0, -4], elL: [-34, 0, -22], shR: [-128, 0, 4], elR: [-34, 0, 22], hipL: [0, 0, 11], knL: [2, 0, 0], hipR: [0, 0, -11], knR: [2, 0, 0] },
  brace: { r: [-16, 26, 0], y: -.16, hips: [0, 0, 0], spine: [-10, 0, 0], head: [-26, 0, 0], shL: [-20, 0, 62], elL: [-30, 0, 0], shR: [42, 0, -58], elR: [-34, 0, 0], hipL: [-44, 0, 16], knL: [52, 0, 0], hipR: [14, 0, -18], knR: [36, 0, 0] },
  windup:{ r: [-10, -40, 0], y: -.18, hips: [0, 0, 0], spine: [-14, -24, 0], head: [-20, 30, 0], shL: [-70, 0, 40], elL: [-10, 0, 0], shR: [70, 0, -80], elR: [-60, 0, 0], hipL: [-46, 0, 18], knL: [48, 0, 0], hipR: [20, 0, -20], knR: [44, 0, 0] },
  cast:  { r: [16, 24, 0], y: -.10, hips: [6, 0, 0], spine: [16, 22, 0], head: [-34, -20, 0], shL: [-140, 0, 16], elL: [-4, 0, 0], shR: [-146, 0, -14], elR: [-4, 0, 0], hipL: [-50, 0, 14], knL: [50, 0, 0], hipR: [28, 0, -14], knR: [16, 0, 0] },
  // the turn, seen turning to the right: the left arm rises, goes over, comes down outside
  turnA: { r: [-2, 0, 5], y: -.04, hips: [0, 0, 0], spine: [2, -14, 6], head: [4, -12, 6], shL: [-128, 0, -14], elL: [-62, 0, 0], shR: [14, 0, -30], elR: [-16, 0, 0], hipL: [-8, 0, 6], knL: [14, 0, 0], hipR: [2, 0, -6], knR: [8, 0, 0] },
  turnB: { r: [0, 0, -5], y: -.05, hips: [0, 0, 0], spine: [-4, -10, -7], head: [10, -16, -6], shL: [-172, 0, 10], elL: [-66, 0, -14], shR: [10, 0, -52], elR: [-8, 0, 0], hipL: [-20, 0, -8], knL: [16, 0, 0], hipR: [22, 0, 8], knR: [30, 0, 0] },
  turnC: { r: [-6, 0, 4], y: -.10, hips: [2, 0, 0], spine: [8, 6, 5], head: [-4, 4, 4], shL: [-24, 0, 88], elL: [-14, 0, 0], shR: [6, 0, -48], elR: [-10, 0, 0], hipL: [-16, 0, -7], knL: [12, 0, 0], hipR: [12, 0, 7], knR: [20, 0, 0] },
  fly:   { r: [58, 0, 0], y: .1, hips: [-6, 0, 0], spine: [-14, 0, 0], head: [-40, 0, 0], shL: [-158, 0, 14], elL: [-4, 0, 0], shR: [-158, 0, -14], elR: [-4, 0, 0], hipL: [6, 0, 12], knL: [34, 0, 0], hipR: [26, 0, -8], knR: [18, 0, 0] },
};
for (const n of ['turnA', 'turnB', 'turnC']) { const T = POSES[n], M = POSES[n + 'm'] = { y: T.y }; const S = { shL: 'shR', shR: 'shL', elL: 'elR', elR: 'elL', hipL: 'hipR', hipR: 'hipL', knL: 'knR', knR: 'knL' }; for (const k in T) if (k !== 'y') { const q = T[S[k] || k]; M[k] = [q[0], -q[1], -q[2]]; } }
const cur = {}; for (const k in POSES.ride) cur[k] = k === 'y' ? 0 : [0, 0, 0];
const riderBase = { p: new V3(), up: new V3(0, 1, 0), f: new V3(0, 0, -1), s: new V3() };
const SW = { shL: 'shR', shR: 'shL', elL: 'elR', elR: 'elL', hipL: 'hipR', hipR: 'hipL', knL: 'knR', knR: 'knL' };
function poseRider(name, lean, dt, k = 13) {   // lean: -1 right … +1 left, mixed over the base pose
  const T = POSES[name], B = POSES.lean, a = 1 - Math.exp(-k * dt), w = Math.min(1, Math.abs(lean)), mir = lean < 0;
  for (const j in cur) {
    if (j === 'y') { cur.y = lerp(cur.y, lerp(T.y, B.y, w), a); continue; }
    const b = B[mir ? SW[j] || j : j]; for (let i = 0; i < 3; i++) cur[j][i] = lerp(cur[j][i], lerp(T[j][i], mir && i ? -b[i] : b[i], w), a);
    if (j !== 'r') J[j].rotation.set(cur[j][0] * D, cur[j][1] * D, cur[j][2] * D);
  }
  J.root.rotation.set(cur.r[0] * D, cur.r[1] * D + (run.turn || 0), cur.r[2] * D, 'YXZ'); J.root.position.y = cur.y;
}

/* tuning forks on ropes: struck to call the worm, sunk into its plates to steer it */
const forks = [1, -1].map(sd => {
  const g = new THREE.Group(), add = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; g.add(o); };
  const grip = []; for (let i = 0; i <= 44; i++) { const y = -.44 + i * .0125; grip.push(new THREE.Vector2(.021 + .0045 * Math.abs(Math.sin(i * 1.05)) + (i < 3 || i > 41 ? .008 : 0), y)); } add(new THREE.LatheGeometry(grip, 14), wrapMat);
  add(new THREE.TorusGeometry(.036, .009, 8, 18).translate(0, -.485, 0), steelMat); add(new THREE.LatheGeometry([[.0, .10], [.034, .105], [.026, .14], [.036, .165], [.018, .20], [0, .2]].map(p => new THREE.Vector2(...p)), 14), steelMat);
  // the two tines: one forged bar, squared off and tapering
  const c = new THREE.CatmullRomCurve3([[-.075, .80], [-.078, .62], [-.084, .44], [-.082, .32], [-.05, .235], [0, .205], [.05, .235], [.082, .32], [.084, .44], [.078, .62], [.075, .80]].map(p => new V3(p[0], p[1], 0))), tg2 = new THREE.TubeGeometry(c, 60, .019, 8), P = tg2.attributes.position, o = new V3(), v = new V3();
  for (let i = 0; i <= 60; i++) { c.getPointAt(i / 60, o); const e = Math.abs(i / 30 - 1), k = 1.35 - e * .55; for (let j = 0; j <= 8; j++) { v.fromBufferAttribute(P, i * 9 + j).sub(o); const m = .019 / Math.max(Math.abs(v.x) + Math.abs(v.y), Math.abs(v.z), 1e-5) * .95; v.multiplyScalar(lerp(1, m, .7) * k).add(o); P.setXYZ(i * 9 + j, v.x, v.y, v.z); } } tg2.computeVertexNormals(); add(tg2, steelMat);
  for (const x of [-.075, .075]) { add(new THREE.CylinderGeometry(.0125, .015, .05, 8).translate(x, .81, 0), glowMat); for (const y of [.5, .56, .62]) add(new THREE.TorusGeometry(.021, .005, 6, 12).rotateX(Math.PI / 2).translate(x * 1.05, y, 0), glowMat); }
  g.matrixAutoUpdate = false; scene.add(g);
  const n = 18, geo = new THREE.BufferGeometry(), ix = [], uv = new Float32Array(n * 4); for (let i = 0; i < n; i++) { uv[i * 4] = uv[i * 4 + 2] = i / (n - 1); uv[i * 4 + 3] = 1; if (i < n - 1) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(ix);
  const rope = new THREE.Mesh(geo, ropeMat()); rope.frustumCulled = false; scene.add(rope);
  return { sd, g, rope, n, hand: new V3(), at: new V3(), out: new V3(), tip: new V3(), fly: 1, ten: 0 };
});
function ropeMat() { return ropeMat.m || (ropeMat.m = new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide,
  vertexShader: `varying vec2 u;varying vec3 w;void main(){u=uv;w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
  fragmentShader: G_COMMON + `uniform float uTaut;varying vec2 u;varying vec3 w;void main(){float tw=.6+.4*sin(u.x*170.+u.y*5.);float e=sin(u.y*3.1416);vec3 c=vec3(.10,.05,.028)*tw*(.4+e)*(uHor+uSunC*uLight*.8);
    c+=uGlow*(pow(1.-fract(uBeat+u.x*1.2),7.)*2.2+uTaut*(.5+.5*sin(u.x*60.-uTime*40.))*1.3)*e;gl_FragColor=vec4(clamp(fogged(c,w),0.,40.),1.);}` })); }
function strand(f, a, b, sag, hum, t) { const P = f.rope.geometry.attributes.position, d = new V3().copy(b).sub(a).normalize(), p = new V3(), c = new V3(); for (let i = 0; i < f.n; i++) { const u = i / (f.n - 1); p.lerpVectors(a, b, u); p.y += -sag * 4 * u * (1 - u) + hum * Math.sin(u * 23 + t * 70); c.copy(camera.position).sub(p).cross(d).normalize().multiplyScalar(.05 + .0018 * p.distanceTo(camera.position)); P.setXYZ(i * 2, p.x + c.x, p.y + c.y, p.z + c.z); P.setXYZ(i * 2 + 1, p.x - c.x, p.y - c.y, p.z - c.z); } P.needsUpdate = true; }
const YA = new V3(0, 1, 0), FA = new V3(), FB = new V3(), FC = new V3();
function updateForks(dt, lean, t) {
  U.uTaut.value = run.taut || 0;
  for (const f of forks) {
    const el = J[f.sd > 0 ? 'elL' : 'elR']; f.hand.set(0, -.325, 0).applyMatrix4(el.matrixWorld);
    worm.frame(3.6, worm.roll * .9, fr); const a = .72 * f.sd, sa = Math.sin(a), ca = Math.cos(a), S = worm.scale;
    f.out.set(fr[3] * sa + fr[6] * ca, fr[4] * sa + fr[7] * ca, fr[5] * sa + fr[8] * ca); f.at.set(fr[0], fr[1], fr[2]).addScaledVector(f.out, 3.15 * S);
    if (f.fly <= 0) { f.g.matrix.copy(el.matrixWorld).multiply(M4.makeRotationX(Math.PI).setPosition(0, -.325, 0)); f.rope.visible = false; }
    else {
      FA.lerpVectors(f.hand, f.at, f.fly); FA.y += Math.sin(f.fly * Math.PI) * 2.5; FB.copy(f.out).negate(); if (run.taut > .02 && f.fly >= 1) { FC.copy(f.at).sub(f.hand).normalize(); FB.lerp(FC, .30 * run.taut).normalize(); } if (f.fly < 1) FB.copy(f.at).sub(f.hand).normalize();
      M4.compose(FA, Q.setFromUnitVectors(YA, FB), S3.setScalar(1.75)); f.g.matrix.copy(M4); f.tip.set(0, -.5, 0).applyMatrix4(M4); f.rope.visible = true;
      // the outer rope takes the weight, the inner one goes slack
      f.ten = damp(f.ten, Math.max(clamp(.45 - lean * f.sd * .9), run.taut || 0), 10, dt); const P = f.rope.geometry.attributes.position, len = f.tip.distanceTo(f.hand), tw = run.twang ?? 9, sag = (1 - f.ten) * Math.min(1.5, len * .16) + (tw < 1.6 ? Math.sin(tw * 26) * Math.exp(-tw * 3.6) * .55 : 0), ta = run.taut || 0, hum = f.ten * .05 * U.uKick.value + ta * .022, thin = 1 - .38 * ta; f.rope.userData.ta = ta;
      if (f.sd === (run.pull || 1) && run.hook && !I.on) { // this hand holds the swing rope instead
        const p = run.hook, k = smooth(0, .22, run.hookT); FA.set(p.x, p.y, p.z); FC.lerpVectors(f.hand, FA, k); strand(f, f.hand, FC, (1 - clamp(run.swing * 6)) * 3 * k, .02 * U.uKick.value, t); f.rope.visible = true; FB.copy(FA).sub(f.hand).normalize(); f.g.matrix.compose(FC, Q.setFromUnitVectors(YA, FB), S3.setScalar(2.2)); f.g.matrixWorldNeedsUpdate = true; continue; }
      FB.copy(f.tip).sub(f.hand).normalize();
      for (let i = 0; i < f.n; i++) { const u = i / (f.n - 1), b = 4 * u * (1 - u); FA.lerpVectors(f.hand, f.tip, u); FA.y += -sag * b + hum * Math.sin(u * 19 + t * 70) + (f.fly < 1 ? Math.sin(u * 14 - t * 22) * .5 * b : 0);
        if (ta > .02) { // it lies round the body instead of through it
          FC.copy(FA).sub(riderBase.p); const h = FC.dot(riderBase.up); if (h > .2 && h < 4.0) { FC.addScaledVector(riderBase.up, -h); const l = FC.length() || 1e-3, w = .62 * Math.sin(Math.PI * Math.min(1, u * 1.15)); if (l < w) FA.addScaledVector(FC, (w - l) / l * ta); } }
        FC.copy(camera.position).sub(FA).cross(FB).normalize().multiplyScalar((.042 + .0016 * FA.distanceTo(camera.position)) * thin); P.setXYZ(i * 2, FA.x + FC.x, FA.y + FC.y, FA.z + FC.z); P.setXYZ(i * 2 + 1, FA.x - FC.x, FA.y - FC.y, FA.z - FC.z); }
      P.needsUpdate = true;
    }
    f.g.matrixWorldNeedsUpdate = true;
  }
}

/* cloth: a verlet sheet pinned to a joint, simulated around the rider so speed never tears it */
const RS = 2.15;
class Cloth {
  constructor(cols, rows, rest, mat, { stiff = 6, flap = 1, drag = 2.2 } = {}) {
    const n = this.n = cols * rows; Object.assign(this, { cols, rows, stiff, flap, drag }); this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 3); this.rest = new Float32Array(n * 3); this.c = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) this.rest.set(rest(i / (cols - 1), j / (rows - 1)), (j * cols + i) * 3);
    const link = (a, b, k) => { const R = this.rest; this.c.push([a * 3, b * 3, hyp(R[a * 3] - R[b * 3], R[a * 3 + 1] - R[b * 3 + 1], R[a * 3 + 2] - R[b * 3 + 2]), k]); };
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * cols + i; if (j) link(a - cols, a, 1); if (i && j) { link(a - 1, a, .8); link(a - cols - 1, a, .35); link(a - 1, a - cols, .35); } if (j > 1) link(a - 2 * cols, a, .12); }
    { const m = this.c.length, c = this.c, w = cols * 3; this.cA = Int32Array.from(c, q => q[0]); this.cB = Int32Array.from(c, q => q[1]); this.cL = Float32Array.from(c, q => q[2]); this.cK = Float32Array.from(c, q => q[3]); this.cP = Float32Array.from(c, q => q[0] < w ? 0 : q[1] < w ? 1 : .5); this.cQ = Float32Array.from(c, q => q[0] < w ? 1 : .5); this.c = null; }
    const g = this.g = new THREE.BufferGeometry(), ix = [], uv = new Float32Array(n * 2); for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * cols + i; uv[a * 2] = i / (cols - 1); uv[a * 2 + 1] = j / (rows - 1); if (i && j) ix.push(a - cols - 1, a - 1, a - cols, a - cols, a - 1, a); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix);
    this.m = new THREE.Mesh(g, mat); this.m.frustumCulled = false; this.m.castShadow = this.m.receiveShadow = true; scene.add(this.m); this.fresh = true;
  }
  step(joint, wind, dt, t, col, hit) {   // everything in rider units, axes of the world, origin at the joint
    const m = joint.matrixWorld.elements, P = this.p, Qv = this.q, R = this.rest, N = this.n, C = this.cols, ox = m[12], oy = m[13], oz = m[14], k = 1 / RS, H = Math.min(dt, .034) / 2;
    const pin = a => { const x = R[a], y = R[a + 1], z = R[a + 2]; P[a] = (m[0] * x + m[4] * y + m[8] * z) * k; P[a + 1] = (m[1] * x + m[5] * y + m[9] * z) * k; P[a + 2] = (m[2] * x + m[6] * y + m[10] * z) * k; };
    if (this.fresh) { for (let i = 0; i < N; i++) pin(i * 3); Qv.set(P); this.fresh = false; }
    const wl = hyp(wind.x, wind.y, wind.z), sx = wind.z / (wl || 1), sz = -wind.x / (wl || 1), dg = this.drag, { cA, cB, cL, cK, cP, cQ } = this, nc = cA.length, damping = Math.exp(-(1.2 + dg) * H);
    for (let s = 0; s < 2; s++) {
      for (let i = C; i < N; i++) {
        const a = i * 3, u = i % C / C, w = (i / C | 0) / this.rows, gu = 1 + .45 * Math.sin(t * 9.1 - w * 7 + u * 5) , fl = (Math.sin(t * 17 - w * 11 + u * 6) + .6 * Math.sin(t * 27 - w * 17 - u * 9)) * wl * .42 * this.flap * w, up = Math.sin(t * 13 - w * 9 + u * 8) * wl * .22 * this.flap * w;
        const vx = P[a] - Qv[a], vy = P[a + 1] - Qv[a + 1], vz = P[a + 2] - Qv[a + 2], e = damping; Qv[a] = P[a]; Qv[a + 1] = P[a + 1]; Qv[a + 2] = P[a + 2];
        P[a] += vx * e + (wind.x * gu + sx * fl) * dg * H * H; P[a + 1] += vy * e + ((wind.y + up) * dg - 9) * H * H; P[a + 2] += vz * e + (wind.z * gu + sz * fl) * dg * H * H;
      }
      for (let i = 0; i < C; i++) { pin(i * 3); Qv[i * 3] = P[i * 3]; Qv[i * 3 + 1] = P[i * 3 + 1]; Qv[i * 3 + 2] = P[i * 3 + 2]; }
      for (let q = 0; q < this.stiff; q++) {
        for (let c = 0; c < nc; c++) { const a = cA[c], b = cB[c], l = cL[c], K = cK[c], dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6; if (K < .2 && d > l * .8) continue; const f = (d - l) / d * K, pa = f * cP[c], pb = f * cQ[c]; P[a] += dx * pa; P[a + 1] += dy * pa; P[a + 2] += dz * pa; P[b] -= dx * pb; P[b + 1] -= dy * pb; P[b + 2] -= dz * pb; }
        if (q % 2) for (let i = C; i < N; i++) { const a = i * 3; for (const c of col) { // capsules
          const x = P[a] - (c[0] - ox) * k, y = P[a + 1] - (c[1] - oy) * k, z = P[a + 2] - (c[2] - oz) * k, ex = (c[3] - c[0]) * k, ey = (c[4] - c[1]) * k, ez = (c[5] - c[2]) * k, h = clamp((x * ex + y * ey + z * ez) / (ex * ex + ey * ey + ez * ez + 1e-6)), nx = x - ex * h, ny = y - ey * h, nz = z - ez * h, d = hyp(nx, ny, nz) || 1e-5; if (d < c[6]) { const f = c[6] / d - 1; P[a] += nx * f; P[a + 1] += ny * f; P[a + 2] += nz * f; } } }
      }
    }
    const G = this.g.attributes.position.array; for (let i = 0; i < N * 3; i += 3) { G[i] = ox + P[i] * RS; G[i + 1] = oy + P[i + 1] * RS; G[i + 2] = oz + P[i + 2] * RS; }
    const Nn = this.g.attributes.normal.array; for (let j = 0, i3 = 0; j < this.rows; j++) for (let i = 0; i < C; i++, i3 += 3) { const l = i ? i3 - 3 : i3, r = i < C - 1 ? i3 + 3 : i3, u = j ? i3 - C * 3 : i3, d = j < this.rows - 1 ? i3 + C * 3 : i3, ax = P[r] - P[l], ay = P[r + 1] - P[l + 1], az = P[r + 2] - P[l + 2], bx = P[d] - P[u], by = P[d + 1] - P[u + 1], bz = P[d + 2] - P[u + 2]; let x = by * az - bz * ay, y = bz * ax - bx * az, z = bx * ay - by * ax; const q = hyp(x, y, z) || 1; Nn[i3] = x / q; Nn[i3 + 1] = y / q; Nn[i3 + 2] = z / q; }
    this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true;
  }
}
const sheet = (key, color, extra, light) => air(new THREE.MeshStandardMaterial({ color, roughness: .95, side: THREE.DoubleSide }), { key, rim: .9, vHead: 'varying vec2 vUu;', vBody: 'vUu=uv;', fHead: 'varying vec2 vUu;',
  fColor: `vec2 cu=vUu*CU; float c1=fbm(cu*7.),wf=1.-smoothstep(.6,2.,(fwidth(cu.x)+fwidth(cu.y))*150.),wv=sin(cu.x*150.)*sin(cu.y*150.)*wf; float hB=c1*.05+wv*.0025; diffuseColor.rgb*=.6+c1*.8+wv*.2; if(vUu.y>.90+.10*smoothstep(.2,.8,fbm(vec2(vUu.x*26.,3.)))+.02*vn(vec2(vUu.x*240.,1.)))discard;` .replace('CU', key.startsWith('coat') ? 'vec2(5.,2.)' : 'vec2(.6,8.)') + extra,
  fNormal: 'normal=bumpN(normal,-vViewPosition,hB);', fLight: light });
const coat = new Cloth(35, 15, (u, v) => { const a = .42 + u * (Math.PI * 2 - .84), r = .168 + v * .20; return [Math.sin(a) * r, .035 - v * .88, Math.cos(a) * r * .84 - v * .04]; },
  sheet('coat', 0x1c1a1e, `if(!gl_FrontFacing) diffuseColor.rgb=vec3(.30,.014,.008)*(.6+c1); else { float hem=smoothstep(.86,.875,vUu.y)*smoothstep(.93,.915,vUu.y)+smoothstep(.03,.022,min(vUu.x,1.-vUu.x)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.20,.11),clamp(hem,0.,1.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.17,.085),smoothstep(.4,1.,vUu.y)*smoothstep(.4,.7,c1)*.6); }`, 'outgoingLight+=diffuseColor.rgb*uSunC*back*uLight*.55*(1.-uEcl*.6);'), { stiff: 7, drag: 2.0, flap: .7 });
/* who rides: robot or bedouin, man or woman. Bodies are sculpted once, in a worker, and kept. */
const LOOK = {
  robot: { legR: .118, coat: coat.m.material, scarf: scarfMat() },
  bedeviE: { legR: .138, coat: sheet('coatE', 0x3d2010, `float st=smoothstep(.40,.44,abs(fract(vUu.x*8.+.5)-.5)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.37,.26)*(.6+c1),st); if(!gl_FrontFacing) diffuseColor.rgb=vec3(.34,.26,.17)*(.6+c1*.8); float hem=smoothstep(.80,.805,vUu.y)*smoothstep(.835,.83,vUu.y)+smoothstep(.028,.022,min(vUu.x,1.-vUu.x)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.36,.10),clamp(hem,0.,1.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.19,.09),smoothstep(.45,1.,vUu.y)*smoothstep(.4,.7,c1)*.5);`, 'outgoingLight+=diffuseColor.rgb*uSunC*back*uLight*.8*(1.-uEcl*.6);'),
    scarf: sheet('scarfE', 0xa08663, `vec2 ck=sin(vUu*vec2(18.,190.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.40,.03,.02)*(.6+c1*.8),smoothstep(.05,.2,ck.x*ck.y));`, 'outgoingLight+=diffuseColor.rgb*uSunC*back*uLight*.8*(1.-uEcl*.6);') },
  bedeviK: { legR: .112, coat: sheet('coatW', 0xa08a68, `vec2 e=vec2(vUu.x*60.,(vUu.y-.77)*60./2.9); float zz=abs(abs(fract(e.x)-.5)*2.-fract(e.y)); float band=smoothstep(.77,.773,vUu.y)*smoothstep(.832,.829,vUu.y)*smoothstep(.22,.15,zz); float ln=smoothstep(.034,.028,min(vUu.x,1.-vUu.x))+smoothstep(.0045,.003,abs(vUu.y-.765))+smoothstep(.0045,.003,abs(vUu.y-.838))+smoothstep(.0030,.0018,abs(abs(vUu.x-.5)-.25)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.085,.035)*(.7+c1*.6),clamp(ln+band,0.,1.)); if(!gl_FrontFacing) diffuseColor.rgb*=.62; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.19,.09),smoothstep(.4,1.,vUu.y)*smoothstep(.4,.7,c1)*.55);`, 'outgoingLight+=diffuseColor.rgb*uSunC*back*uLight*.8*(1.-uEcl*.6);'),
    scarf: sheet('scarfW', 0x6e2a14, `float ed=smoothstep(.12,.08,min(vUu.x,1.-vUu.x)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.46,.32),ed);`, 'outgoingLight+=diffuseColor.rgb*uSunC*back*uLight*.8*(1.-uEcl*.6);') },
  bocekE: { legR: .11, bare: true, coat: coat.m.material, scarf: scarfMat() },
};
const cast = {}, waiting = {}; let who = { kind: 'robot', fem: false }, legR = .118;
try { const w = JSON.parse(localStorage.getItem('sanddrifter.rider')); if (w && ['robot', 'bedevi', 'bocek'].includes(w.kind)) who = { kind: w.kind, fem: !!w.fem && w.kind !== 'bocek' }; } catch { }
if (opts.has('who')) who = { kind: { r: 'robot', b: 'bedevi', h: 'bocek' }[opts.get('who')[0]] || 'robot', fem: opts.get('who').endsWith('k') };   // ?who=rk, re, bk, be, h
const ALL = [['robot', false], ['robot', true], ['bedevi', false], ['bedevi', true], ['bocek', false]], sculptAll = () => ALL.forEach(([kind, fem]) => sculptRider({ kind, fem }));
const idOf = w => w.kind + (w.fem ? 'K' : 'E'), slow4 = (kind, fem) => { const q = window.Sculpt.rider(kind, fem); return { torso: q.torso, head: q.head, armL: q.arm(1), armR: q.arm(-1), legL: q.leg(1), legR: q.leg(-1) }; };
let shaper = null, busy = false; const line = [], nextRider = () => { if (!busy && shaper && line.length) { const w = line.shift(); busy = true; shaper.postMessage([w.kind, w.fem]); if (waiting[idOf(w)]) setTimeout(waiting[idOf(w)].local, 25000); } };   // one at a time, the wanted one first
try { shaper = new Worker('sculpt.js'); shaper.onmessage = e => { if (e.data.kind === 'dev') raise(e.data.out); else waiting[idOf(e.data)]?.done(e.data.out); busy = false; nextRider(); }; shaper.onerror = () => { shaper = null; if (!lady.ready) raise(window.Sculpt.colossus()); for (const k in waiting) waiting[k].local(); }; } catch { shaper = null; }
const sculptRider = (w, now) => { const id = idOf(w); if (waiting[id]) { const i = line.findIndex(q => idOf(q) === id); if (now && i > 0) line.unshift(line.splice(i, 1)[0]); return waiting[id].p; } const o = waiting[id] = {}; o.p = new Promise(res => { let ok = 0; o.done = q => { if (!ok) { ok = 1; res(cast[id] = J.build(q, w.fem)); } }; o.local = () => { if (!ok) o.done(slow4(w.kind, w.fem)); }; }); if (shaper) { now ? line.unshift(w) : line.push(w); nextRider(); } else o.local(); return o.p; };
async function dress(w) {   // put this rider on the joints
  who = w; const c = await sculptRider(w, true); if (who !== w) return false;
  const l = LOOK[w.kind === 'robot' ? 'robot' : idOf(w)]; for (const k in cast) cast[k].body.visible = cast[k] === c; J.body = c.body; legR = l.legR;
  J.shL.position.x = c.w; J.shR.position.x = -c.w; J.hipL.position.x = c.hw; J.hipR.position.x = -c.hw; coat.m.material = l.coat; for (const f of scarfs) { f.m.material = l.scarf; f.m.visible = !l.bare; } coat.m.visible = !l.bare; return true;
}
const scarfs = [[.15, 2.1, 34, .05], [.09, 1.5, 26, -.07]].map(([w, len, rows, x]) => new Cloth(5, rows, (u, v) => [x + (u - .5) * w * (1 - v * .25), .47 - .02 * v, -.12 - v * len], scarfMat(), { stiff: 9, drag: 2.6, flap: 2.1 }));

/* ───────────────────────── dust ───────────────────────── */
const PN = 11000, dust = (() => {
  const g = new THREE.BufferGeometry(), mk = (n, s) => { const a = new THREE.BufferAttribute(new Float32Array(PN * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
  const p = mk('position', 3), v = mk('aV', 3), t = mk('aT', 4); for (let i = 0; i < PN; i++) t.setXYZW(i, -99, 1, 1, 0);
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: Object.assign({ uPx: { value: 1 } }, U), transparent: true, depthWrite: false,
    vertexShader: G_COMMON + /* glsl */`attribute vec3 aV; attribute vec4 aT; uniform float uPx; varying vec4 vC; varying float vK; varying vec2 vR;
    void main(){ float a=uTime-aT.x, u=a/aT.y, W=min(aT.w,1.); vK=W; if(u<0.||u>1.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;}
      float dr=mix(2.2,.35,W); vec3 p=position+aV*(1.-exp(-dr*a))/dr; p.y+=mix(.5*a,-11.*a*a,W); p.x+=uStorm*a*mix(2.,.5,W);
      vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; float s=aT.z*mix(.8+2.6*sqrt(u),1.,W);
      gl_PointSize=min(s*uPx/-mv.z,uPx*.55);
      vec3 V=normalize(p-cameraPosition); float b=pow(max(dot(V,uSun),0.),7.);
      vec3 c=mix(vec3(.62,.38,.2)*(uHor*.75+uZen*.8+uSunC*uLight*.32),uSunC*uLight*(1.15-uEcl*.7),b*.75)+uGlow*uKick*.10*uEcl; c*=mix(.8,1.65,fract(aT.x*91.7+aT.z*13.3)); c+=uSunC*b*W*1.6*uLight;
      float al=mix(.52*(1.-u)*smoothstep(0.,.10,u)*mix(1.,.35,smoothstep(13.,3.,abs(dot(p.xz-uHead.xz,vec2(uDir.z,-uDir.x))))*step(-14.,dot(p-uHead,uDir))),.85*(1.-u*u),W)*smoothstep(2.5,9.,-mv.z);
      if(aT.w>1.5) c=vec3(.25,1.1,4.2)*(1.6-u); vC=vec4(fogged(c,p),al); float an=aT.x*37.+a*.35; vR=vec2(cos(an),sin(an)); }`,
    fragmentShader: G_COMMON + /* glsl */`varying vec4 vC; varying float vK; varying vec2 vR; void main(){ vec2 q=gl_PointCoord-.5; float r=length(q)*2.; if(r>1.)discard; q=mat2(vR.x,vR.y,-vR.y,vR.x)*q;
      float a=mix(pow(1.-r,1.3)*(.25+1.25*fbm(q*4.5+vR*3.)),smoothstep(1.,.2,r),vK); gl_FragColor=vec4(clamp(vC.rgb,0.,40.),clamp(vC.a*a,0.,1.)); }`,
  })); m.frustumCulled = false; m.renderOrder = 5; scene.add(m);
  let i = 0, dirty = false;
  return {
    m, emit(x, y, z, vx, vy, vz, life, size, grain) { p.setXYZ(i, x, y, z); v.setXYZ(i, vx, vy, vz); t.setXYZW(i, U.uTime.value, life, size, grain); i = (i + 1) % PN; dirty = true; },
    flush() { if (dirty) { p.needsUpdate = v.needsUpdate = t.needsUpdate = true; dirty = false; } },
  };
})();
const R = Math.random, rs = () => R() * 2 - 1;
function burst(x, z, n, pow, size = 3) {
  const y = dune(x, z); for (let i = 0; i < n; i++) { const a = R() * 6.283, s = pow * (.3 + R()), g = i % 3 ? 1 : 0; dust.emit(x + Math.cos(a) * 2.5, y + .3, z + Math.sin(a) * 2.5, Math.cos(a) * s + run.vx * .35, pow * (.35 + R() * .9), Math.sin(a) * s + run.vz * .35, g ? .8 + R() * .7 : 1.4 + R() * 1.6, g ? .10 + R() * .16 : size * (.7 + R()), g); }
}

/* ───────────────────────── the course: sound towers, crowds, bones ───────────────────────── */
const course = [], lane = []; {
  const r = rng(140); let u = 175, side = 1; const add = (u, type, half, off) => { const z = -u; lane.push([u, off]); course.push({ u, z, x: road(z) + off, type, half, yaw: 0 }); side = -side; };
  while (u < 15600) {
    const k = zoneAt(u); if (k === 4) { for (let n = 0; n < 4; n++) add(4700 + n * 300 + 60, 'air', 14, 0); u = 6010; continue; }
    if (k === 0) { add(u, 'tower', 17, side * (12 + r() * 20)); u += 205 + r() * 30; } else if (k === 1) { add(u, 'bone', 17, side * (8 + r() * 16)); u += 195; } else if (k === 2) { add(u, 'hang', 22, 0); u += 225; }
    else if (k === 3) { add(u, 'ring', 14, side * (26 + r() * 30)); u += 235; } else if (k === 5) { add(u, 'mono', 13, side * (8 + r() * 14)); u += 165; } else { add(u, 'tower', 17, 0); u += 190; }
    if (zoneAt(u) !== k) u = Math.max(u, ZB[k + 1] + 110);
  }
}
function laneX(z) { const u = -z; let i = 0, b = lane.length - 1; if (u <= 0) return road(z); while (i < b) { const m = i + b >> 1; if (lane[m][0] < u) i = m + 1; else b = m; } const B = lane[i], A = i ? lane[i - 1] : [0, 0]; return road(z) + lerp(A[1], B[1], smooth(A[0] + 10, B[0] - 25, u)); }
course.forEach(g => { g.yaw = Math.atan2(laneX(g.z - 8) - laneX(g.z + 8), -16); });
const GATES = course.length;
const HALF = 17, POOL = 6;
const DET = (k, h, tint = '') => ({ vHead: 'varying vec3 vO;', vBody: 'vO=position;', fHead: 'varying vec3 vO;', fColor: `vec2 tq=tri(vO)*${k.toFixed(3)}; float d1=fbm(tq),d2=fbm(tq*6.3+2.),d3=vn(tq*vec2(31.,3.)); float hB=(d1*.6+d2*.25+d3*.06)*${h.toFixed(3)}; diffuseColor.rgb*=.5+d1*.7+d2*.5; ${tint}`, fNormal: 'normal=bumpN(normal,-vViewPosition,hB);', fRough: 'roughnessFactor=clamp(roughnessFactor*(.6+d2*.8),.15,1.);' });
const towerMat = air(new THREE.MeshStandardMaterial({ color: 0x1d1815, roughness: .6, metalness: .45 }), { key: 'tower', rim: 1.1, ...DET(.55, .10, 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.16,.08),smoothstep(6.,-1.,vO.y)*smoothstep(.3,.6,d1)*.7+smoothstep(.62,.8,d2)*.25);') });
const hullMat = air(new THREE.MeshStandardMaterial({ color: 0x35231a, roughness: .75, metalness: .55 }), { key: 'hull', rim: .9, ...DET(.16, .5, 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.26,.085,.03),smoothstep(.45,.75,d2)*.7);') });
const obsMat = air(new THREE.MeshStandardMaterial({ color: 0x0b0a0e, roughness: .22, metalness: .35 }), { key: 'obs', rim: 1.6, ...DET(3., .05), fLight: 'float sm=smoothstep(.03,.0,abs(fract(vO.y*3.+.15*sin(vO.x*7.))-.5))*step(.35,vn(vec2(vO.y*3.,floor(vO.x*2.+vO.z*3.)))); float pr=pow(1.-fract(uBeat*.5-vO.y*1.4),4.); outgoingLight+=uGlow*(sm*(.25+pr*3.)+smoothstep(.94,1.,abs(vO.x)+.02*d2)*0.);' });
const coneMat = air(new THREE.MeshStandardMaterial({ color: 0x0c0a09, roughness: .35, side: THREE.DoubleSide }), {
  key: 'cone', vHead: 'varying vec2 vL;', vBody: 'vL=uv; transformed+=normal*0.; ', fHead: 'varying vec2 vL;',
  fLight: 'float rg=pow(.5+.5*sin(vL.y*22.-uBeat*6.2832),5.); outgoingLight+=uGlow*(rg*(.12+uKick*2.4)+smoothstep(.9,1.,vL.y)*(.4+uKick*1.6));',
});
const beamMat = new THREE.ShaderMaterial({
  uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: `varying vec2 u;varying vec3 w;attribute float aI;varying float vI;void main(){u=uv;vI=aI;vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}`,
  fragmentShader: G_COMMON + `varying vec2 u;varying vec3 w;varying float vI;void main(){float x=abs(u.x-.5)*2.;float c=exp(-x*x*26.)+exp(-x*x*5.)*.22;float d=distance(w,cameraPosition);
    gl_FragColor=vec4(clamp(uGlow*c*pow(clamp(1.-u.y,0.,1.),1.4)*vI*(.35+uKick*1.3)*exp(-d*uFog*.55)*smoothstep(6.,30.,d),0.,20.),1.);}`,
});
// people: built limb by limb with the arms held out, so the shader can bend shoulders, elbows, hips and knees. aP = part (0 body, 1 leg, 2 arm), stuff (0 skin, 1 their own colour, 2 fixed, 3 light, 4 light stick)
function dancerOf(v, fine) {
  const P = [], N = [], C = [], A = [], ix = [], col = new THREE.Color();
  const tube = (R, part, kind, hex, ax = 'y', n = 8) => {   // R: rings [x, y, z, r1, r2], first to last along the axis
    n = fine ? n : Math.max(4, n >> 1); if (!fine && R.length > 4) R = R.filter((_, i) => i % 2 === 0 || i === R.length - 1); col.set(hex); const b = P.length / 3, m = R.length;
    R.forEach((r, k) => { const a = R[Math.max(0, k - 1)], c = R[Math.min(m - 1, k + 1)], al = ax === 'y' ? c[1] - a[1] : c[0] - a[0], sl = -((c[3] + c[4]) - (a[3] + a[4])) / 2 / (al || 1e-3); for (let i = 0; i < n; i++) { const t = i / n * 6.2832, x = Math.cos(t), y = Math.sin(t); let q; if (ax === 'y') { P.push(r[0] + x * r[3], r[1], r[2] + y * r[4]); q = [x / (r[3] + .01), sl / ((r[3] + r[4]) / 2 + .01), y / (r[4] + .01)]; } else { P.push(r[0], r[1] + x * r[3], r[2] + y * r[4]); q = [sl / ((r[3] + r[4]) / 2 + .01), x / (r[3] + .01), y / (r[4] + .01)]; } const l = Math.hypot(...q) || 1; N.push(q[0] / l, q[1] / l, q[2] / l); C.push(col.r, col.g, col.b); A.push(part, kind); } });
    const up = (ax === 'y' ? R[m - 1][1] > R[0][1] : R[m - 1][0] < R[0][0]); for (let k = 0; k < m - 1; k++) for (let i = 0; i < n; i++) { const a = b + k * n + i, c = b + k * n + (i + 1) % n; up ? ix.push(a, a + n, c, c, a + n, c + n) : ix.push(a, c, a + n, c, c + n, a + n); }
  };
  const pants = ['#1b1a22', '#ffffff', '#23201d'][v], boots = '#17120f', flare = [.075, .115, .065][v];
  for (const s of [1, -1]) {
    tube([[s * .085, .95, 0, .098, .105], [s * .09, .78, .005, .088, .098], [s * .092, .62, .01, .073, .083], [s * .094, .48, .014, .062, .068], [s * .096, .34, 0, .062, .068], [s * .098, .20, -.006, flare * .85, flare * .9], [s * .10, .09, -.004, flare, flare * 1.05]], 1, v === 1 ? 1 : 2, pants);
    tube([[s * .10, .13, -.005, .046, .052], [s * .10, .07, .02, .050, .095], [s * .10, .03, .035, .053, .118], [s * .10, .0, .035, .050, .115], [s * .10, -.01, .035, .0, .0]], 1, 2, boots);
    if (v !== 1) tube([[s * .094, .40, .008, .072, .078], [s * .094, .375, .006, .073, .079]], 1, 3, '#ffffff');
    // arm, held straight out
    const skin = v === 2 ? 1 : 0, sl = '#ffffff'; tube([[s * .13, 1.41, 0, .058, .062], [s * .20, 1.42, 0, .060, .062], [s * .30, 1.42, 0, .047, .049], [s * .42, 1.42, 0, .037, .039], [s * .47, 1.42, 0, .036, .038], [s * .56, 1.42, 0, .038, .039], [s * .70, 1.42, 0, .025, .027]], 2, skin, skin ? sl : '#ffffff', 'x', 7);
    tube([[s * .69, 1.42, 0, .022, .026], [s * .74, 1.42, 0, .040, .030], [s * .80, 1.42, .005, .038, .026], [s * .845, 1.42, .01, .010, .010]], 2, 0, '#ffffff', 'x', 6);
    tube([[s * .645, 1.42, 0, .037, .038], [s * .675, 1.42, 0, .036, .037]], 2, 3, '#ffffff', 'x', 7);
    if (s > 0) tube([[.775, 1.30, .02, .013, .013], [.775, 1.86, .02, .013, .013]], 2, 4, '#ffffff', 'y', 6);
    if (v === 0) tube([[s * .13, 1.43, 0, .068, .078], [s * .22, 1.43, 0, .072, .074], [s * .275, 1.42, 0, .060, .062]], 2, 1, '#ffffff', 'x', 7);
  }
  tube([[0, 1.40, -.005, .056, .058], [0, 1.52, .005, .048, .052]], 0, 0, '#ffffff');
  const face = [[0, 1.485, .030, .020, .025], [0, 1.52, .022, .058, .070], [0, 1.58, .012, .076, .092], [0, 1.66, .002, .083, .100], [0, 1.73, -.006, .074, .088], [0, 1.775, -.010, .040, .050], [0, 1.79, -.01, .001, .001]]; tube(face, 0, 0, '#ffffff', 'y', 10);
  if (v === 0) {   // sleeveless coat, open wrap round the head, goggles
    tube([[0, .60, -.015, .185, .165], [0, .80, -.01, .165, .150], [0, .97, 0, .138, .118], [0, 1.12, 0, .150, .118], [0, 1.28, 0, .178, .128], [0, 1.39, -.005, .165, .108], [0, 1.45, -.005, .075, .070]], 0, 1, '#ffffff', 'y', 12);
    tube([[0, .965, 0, .152, .132], [0, 1.02, 0, .150, .130]], 0, 2, '#2a1a10', 'y', 12); tube([[0, 1.40, .005, .115, .110], [0, 1.45, .012, .108, .108], [0, 1.50, .012, .075, .085]], 0, 2, '#c9b28c', 'y', 9);
    tube([[0, 1.665, -.004, .092, .110], [0, 1.71, -.008, .108, .125], [0, 1.76, -.012, .104, .120], [0, 1.81, -.014, .070, .085], [0, 1.835, -.014, .001, .001]], 0, 2, '#d8c39c', 'y', 9);
  } else if (v === 1) {   // short top, wide trousers, long hair
    tube([[0, .90, 0, .150, .125], [0, .97, 0, .134, .112], [0, 1.02, 0, .118, .100]], 0, 1, '#ffffff', 'y', 11); tube([[0, 1.00, 0, .116, .098], [0, 1.10, 0, .108, .088], [0, 1.20, 0, .122, .098]], 0, 0, '#ffffff', 'y', 11);
    tube([[0, 1.17, .004, .128, .110], [0, 1.27, .014, .142, .130], [0, 1.36, 0, .150, .098], [0, 1.43, -.005, .075, .064]], 0, 2, '#15131a', 'y', 11); tube([[0, 1.165, .004, .130, .112], [0, 1.185, .005, .132, .114]], 0, 3, '#ffffff', 'y', 11);
    tube([[0, 1.10, -.105, .040, .018], [0, 1.22, -.105, .085, .035], [0, 1.38, -.085, .105, .055], [0, 1.52, -.040, .102, .085], [0, 1.64, -.022, .100, .102], [0, 1.74, -.016, .092, .100], [0, 1.80, -.014, .055, .062], [0, 1.815, -.014, .001, .001]], 0, 2, '#241410', 'y', 9);
  } else {   // hooded cape with a lit hem
    tube([[0, .74, -.01, .255, .225], [0, .90, -.01, .215, .190], [0, 1.10, 0, .185, .160], [0, 1.28, 0, .190, .145], [0, 1.40, -.005, .172, .120], [0, 1.47, 0, .090, .088]], 0, 1, '#ffffff', 'y', 12); tube([[0, .725, -.01, .260, .230], [0, .755, -.01, .258, .228]], 0, 3, '#ffffff', 'y', 12);
    tube([[0, 1.42, .0, .120, .115], [0, 1.52, -.020, .108, .108], [0, 1.64, -.030, .108, .108], [0, 1.75, -.034, .100, .106], [0, 1.83, -.050, .058, .070], [0, 1.87, -.075, .001, .001]], 0, 1, '#ffffff', 'y', 10);
  }
  if (v !== 2) tube([[0, 1.655, .012, .089, .103], [0, 1.695, .010, .090, .104]], 0, 2, '#0d0c10', 'y', 10); if (fine || v === 2) for (const s of [1, -1]) tube([[s * .035, 1.655, .095, .024, .020], [s * .035, 1.695, .093, .024, .020]], 0, 3, '#ffffff', 'y', 6);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(A, 2)); g.setIndex(ix); return g;
}
const dancerGeo = [0, 1, 2].map(v => [dancerOf(v, true), dancerOf(v, false)]);
const dancerLods = (v, h) => { const a = new THREE.InstancedBufferAttribute(h, 1); return dancerGeo[v].map(g => { const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setAttribute('aH', a); q.setIndex(g.index); return q; }); };
const CLOTHES = [0xe8dcc2, 0xd9772b, 0xb3202e, 0x2a6f7d, 0x7a2f8f, 0xe0b13a, 0x2b2a35, 0x9c4a22, 0xd84b7a, 0x3f7a4a].map(h => new THREE.Color(h));
const DANCE_HEAD = 'attribute float aH; attribute vec2 aP; void turn(inout vec2 v,float a){ float c=cos(a),s=sin(a); v=vec2(v.x*c-v.y*s,v.x*s+v.y*c); }', DANCE = /* glsl */`
    vec3 dn=normal; { vec3 q=position; float h1=fract(aH*7.31),h2=fract(aH*13.7),h3=fract(aH*29.3), b=uBeat+(aH-.5)*.14, sd=q.x<0.?-1.:1.;
      float s=sin(b*3.14159), c2=.5+.5*cos(b*6.28318), s4=sin(b*1.5708+h2*6.283), alt=.5+.5*sd*s, en=.7+.45*h3;
      float drop=.05,sway=0.,twist=0.,lean=0.,A=-1.15,Fs=0.,B=.15,Fe=.5,lift=0.,hop=0.,k=h2>.5?1.:-1.;
      if(h1<.24){ if(sd==k){ A=1.02+.22*c2; B=.15+.75*(1.-c2); Fe=.15; } else { A=-.95; Fe=1.2+.3*c2; B=.35; Fs=.25*s; } drop=.04+.10*c2; sway=.07*s; lean=-.10*k+.05*s; twist=.18*s; }
      else if(h1<.44){ A=1.05+.22*s*sd; B=.22+.20*s*sd; Fe=.12; sway=.12*s; lean=-.16*s; drop=.04+.05*c2; }
      else if(h1<.62){ A=-1.05; Fs=.85*s*sd; Fe=1.45; B=.1; lift=alt*alt*.95; hop=.07*(1.-c2); twist=-.28*s; drop=.05; }
      else if(h1<.82){ A=-.62+.25*s4*sd; Fe=1.55; B=.35+.35*c2; twist=.55*s; sway=.10*s4; lean=.12*s4; drop=.05+.12*c2; Fs=.35; }
      else { hop=.32*(1.-c2)*en; A=1.12-.2*c2; B=.30*c2; Fe=.1; drop=.13*c2; lean=.05*s; }
      q*=1.;
      if(aP.x>1.5){ // elbow, then shoulder
        if(aP.y>3.5&&h3<.45) { q=vec3(.775,1.42,.02); }
        q.x*=sd; dn.x*=sd; q-=vec3(.19,1.42,0.); float w=smoothstep(.23,.33,q.x); q.x-=.28; turn(q.xy,B*w); turn(dn.xy,B*w); turn(q.xz,Fe*w); turn(dn.xz,Fe*w); q.x+=.28; turn(q.xy,A); turn(dn.xy,A); vec2 z=vec2(q.z,q.y); turn(z,Fs); q.zy=z; z=vec2(dn.z,dn.y); turn(z,Fs); dn.zy=z; q+=vec3(.19,1.42,0.); q.x*=sd; dn.x*=sd; }
      else if(aP.x>.5){ float th=acos(1.-drop/.88), a=th+lift*.95, kn=2.*th+lift*1.75, w=smoothstep(.54,.42,q.y); vec2 z=vec2(q.z,q.y-.48),m=vec2(dn.z,dn.y); turn(z,-kn*w); turn(m,-kn*w); z.y+=.48-.92; float u=smoothstep(.98,.84,q.y); turn(z,a*u); turn(m,a*u); q.zy=z+vec2(0.,.92); dn.zy=m; q.x-=sway*.8*(1.-u*smoothstep(.92,.05,q.y)); q.x+=sway*.8; }
      float up=aP.x>1.5?1.:aP.x>.5?0.:smoothstep(.90,1.22,q.y); turn(q.xz,twist*up); turn(dn.xz,twist*up); q.y-=.95; turn(q.xy,lean*up); turn(dn.xy,lean*up); q.y+=.95;
      if(aP.x<.5){ float hd=smoothstep(1.46,1.56,q.y); q.z+=hd*(.045*c2-.01); q.y-=hd*.012*c2; float sk=smoothstep(1.,.6,q.y); q.x-=sk*sway*.7; q.z-=sk*.05*s4; }
      if(aP.x<.5||aP.x>1.5) q.x+=sway; q.y+=hop-drop; transformed=q; }
    { vec3 o=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz; vec2 aw=o.xz-uHead.xz; float l=length(aw); float k=smoothstep(17.,5.,l); vec2 pu=aw/max(l,.1)*k*9.; float sc=length(instanceMatrix[0].xyz); mat3 im=mat3(modelMatrix)*mat3(instanceMatrix); transformed+=(vec3(pu.x,k*(1.-k)*9.,pu.y)*im)/(sc*sc); }`;
const dancerMat = air(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }), {
  key: 'dancer', rim: 1.7, vHead: DANCE_HEAD + ' varying float vGl;', fHead: 'varying float vGl;',
  vBody: DANCE + `vNormal=normalize(normalMatrix*(mat3(instanceMatrix)*dn)); { float t=fract(aH*41.7); vGl=0.; if(aP.y<.5) vColor=color*mix(vec3(.62,.36,.22),vec3(.20,.10,.06),t); else if(aP.y>1.5) vColor=color; if(aP.y>2.5){ vColor=vec3(.05); vGl=aP.y>3.5?2.2:1.; } }`,
  fLight: 'outgoingLight+=vGl*(uGlow*(.45+uKick*2.4)+vec3(.10));',
});
const dancerShade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); dancerShade.onBeforeCompile = q => { Object.assign(q.uniforms, U); q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\n' + G_COMMON + DANCE_HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + DANCE); };
const dancersOf = (v, n) => { const lods = dancerLods(v, new Float32Array(n).map(R)), m = new THREE.InstancedMesh(lods[1], dancerMat, n); m.lods = lods; m.frustumCulled = false; m.customDepthMaterial = dancerShade; const c = new THREE.Color(); for (let i = 0; i < n; i++) m.setColorAt(i, c.copy(CLOTHES[R() * CLOTHES.length | 0]).multiplyScalar(.7 + R() * .4)); return m; };
const beamGeo = (() => { // two pillars and a fan of lasers per tower, as crossed quads
  const gs = [], q = (x, y, z, len, w, rx, rz, I) => { for (const t of [0, Math.PI / 2]) { const g = new THREE.PlaneGeometry(w, len).translate(0, len / 2, 0).rotateY(t).rotateX(rx).rotateZ(rz).translate(x, y, z); g.setAttribute('aI', new THREE.BufferAttribute(new Float32Array(4).fill(I), 1)); gs.push(g); } };
  for (const s of [1, -1]) { q(s * HALF, 13, 0, 330, 3.2, 0, 0, 1); }
  return mergeGeometries(gs);
})();
const laserGeo = (() => { const gs = []; for (const s of [1, -1]) for (let i = 0; i < 7; i++) { const g = new THREE.PlaneGeometry(.55, 190).translate(0, 95, 0).rotateZ(-s * (.35 + i * .17)).rotateX(-.25 + i * .05).translate(s * HALF, 14, 0); g.setAttribute('aI', new THREE.BufferAttribute(new Float32Array(4).fill(1.5), 1)); gs.push(g); } return mergeGeometries(gs); })();
const towerGeo = (() => {
  const b = [], c = []; const r = rng(7);
  for (const s of [1, -1]) {
    for (let k = 0; k < 5; k++) { const w = 6.4 - k * .35; b.push(new THREE.BoxGeometry(w, 2.75, 4).translate(s * HALF + (r() - .5) * .5, k * 2.8 + .2, 0)); for (const o of [-1, 1]) for (const f of [1, -1]) c.push(new THREE.LatheGeometry([[.12, .16], [.35, .1], [.5, -.12], [.95, .1], [1.12, .2], [1.2, .24]].map(p => new THREE.Vector2(...p)), 22).rotateX(Math.PI / 2).scale(1, 1, f).translate(s * HALF + o * 1.45, k * 2.8 + .25, 2.02 * f)); }
    b.push(new THREE.BoxGeometry(8.5, 1.2, 6).translate(s * HALF, -1.3, 0)); for (const o of [-1, 1]) b.push(new THREE.CylinderGeometry(.09, .13, 22, 6).translate(s * (HALF + 4.3 * o), 8, -1.5));
  }
  // scaffold, braces, big horns on top, wing stacks turned to the road
  const bar = (x0, y0, z0, x1, y1, z1, w = .09) => { const A = new V3(x0, y0, z0), B = new V3(x1, y1, z1), l = A.distanceTo(B), g = new THREE.CylinderGeometry(w, w, l, 5); g.applyMatrix4(new THREE.Matrix4().compose(A.clone().lerp(B, .5), new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), B.sub(A).normalize()), new V3(1, 1, 1))); b.push(g); };
  for (const s of [1, -1]) {
    const X = s * HALF; for (const o of [-1, 1]) for (const zz of [-2.5, 2.5]) { bar(X + o * 3.9, -1, zz, X + o * 3.9, 17.5, zz, .13); for (let k = 0; k < 6; k++) { bar(X + o * 3.9, k * 3, zz, X + o * 3.9, k * 3 + 3, -zz, .06); if (o > 0) bar(X - 3.9, k * 3 + (k % 2) * 3, zz, X + 3.9, k * 3 + 3 - (k % 2) * 3, zz, .05); } }
    for (let k = 0; k <= 6; k++) for (const zz of [-2.5, 2.5]) bar(X - 3.9, k * 3 - .5, zz, X + 3.9, k * 3 - .5, zz, .08);
    for (const f of [1, -1]) c.push(new THREE.LatheGeometry([[.3, -1.6], [.42, -.8], [.8, 0], [1.5, .7], [2.3, 1.1], [2.45, 1.15]].map(p => new THREE.Vector2(...p)), 26).rotateX(Math.PI / 2).scale(1, .62, f).translate(X, 15.7, 1.4 * f));
    for (let k = 0; k < 3; k++) { const w = new THREE.BoxGeometry(3, 2.4, 2.6).rotateY(-s * .5).translate(X + s * 6.9, k * 2.5 + .3, 1.2); b.push(w); c.push(new THREE.LatheGeometry([[.1, .1], [.4, -.05], [.95, .12], [1.02, .18]].map(p => new THREE.Vector2(...p)), 20).rotateX(Math.PI / 2).translate(0, 0, 1.31).rotateY(-s * .5).translate(X + s * 6.9, k * 2.5 + .3, 1.2)); }
  }
  for (const zz of [-1.5, 1.5]) for (let i = 0; i < 16; i++) { const f = i => { const t = i / 16 * 2 - 1; return [t * (HALF - 1), 17.5 - 3.6 * (1 - t * t), zz]; }; bar(...f(i), ...f(i + 1), .045); const p = f(i + .5), fl = new THREE.BufferGeometry(); fl.setAttribute('position', new THREE.Float32BufferAttribute([p[0] - .5, p[1], zz, p[0] + .5, p[1], zz, p[0] + .1 * (i % 3 - 1), p[1] - 1.5 - .4 * (i % 2), zz + .3, p[0] + .5, p[1], zz, p[0] - .5, p[1], zz, p[0] + .1 * (i % 3 - 1), p[1] - 1.5 - .4 * (i % 2), zz + .3], 3)); fl.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2)); fl.setIndex([0, 1, 2, 3, 4, 5]); fl.computeVertexNormals(); b.push(fl); }
  return [mergeGeometries(b), mergeGeometries(c)];
})();
// the other gates
const coneOf = (r, x, y, z, f = 1) => new THREE.LatheGeometry([[.1, .13], [.3, .08], [.42, -.1], [.8, .08], [.95, .17], [1, .2]].map(p => new THREE.Vector2(p[0] * r, p[1] * r)), 24).rotateX(Math.PI / 2).scale(1, 1, f).translate(x, y, z);
const tusk = (pts, w, n = 40, rad = 12) => { const c = new THREE.CatmullRomCurve3(pts.map(p => new V3(...p))), g = new THREE.TubeGeometry(c, n, 1, rad, false), P = g.attributes.position, o = new V3(), v = new V3(); for (let i = 0; i <= n; i++) { c.getPointAt(i / n, o); const k = w * Math.pow(1 - i / (n + .4), .6) * (1 + .05 * Math.sin(i * 1.7)); for (let j = 0; j <= rad; j++) { const q = i * (rad + 1) + j; v.fromBufferAttribute(P, q).sub(o).multiplyScalar(k).add(o); P.setXYZ(q, v.x, v.y, v.z); } } g.computeVertexNormals(); return g; };
const GATE = {
  bone: (() => { const g = []; for (const s of [1, -1]) { g.push(tusk([[s * 17, -4, 0], [s * 22, 8, -1], [s * 19, 21, 0], [s * 8, 29, 2], [s * -3, 29, 5]], 2.3)); g.push(tusk([[s * 21, -3, 7], [s * 28, 7, 8], [s * 27, 17, 10], [s * 20, 24, 13]], 1.5)); g.push(tusk([[s * 20, -3, -8], [s * 26, 6, -9], [s * 25, 14, -12], [s * 19, 20, -15]], 1.3)); } return [mergeGeometries(g), boneMat]; })(),
  hang: (() => { const b = [], c = []; for (const s of [1, -1]) { b.push(tusk([[s * 46, 40, 0], [s * 26, 27, 0], [s * 5, 22, 0]], .22, 12, 6), tusk([[s * 46, 34, 5], [s * 24, 22, 3], [s * 6, 17, 0]], .16, 12, 6)); }
    for (let i = -2; i <= 2; i++) for (let k = 0; k < 3 - Math.abs(i) * .7; k++) { b.push(new THREE.BoxGeometry(3.7, 3.3, 3).translate(i * 3.9, 20.5 - k * 3.5 + Math.abs(i) * .7, 0).toNonIndexed()); for (const f of [1, -1]) c.push(coneOf(1.45, i * 3.9, 20.5 - k * 3.5 + Math.abs(i) * .7, 1.52 * f, f)); } return [mergeGeometries(b.map(g => g.index ? g.toNonIndexed() : g)), towerMat, mergeGeometries(c), coneMat]; })(),
  ring: (() => { const b = [], c = []; b.push(new THREE.TorusGeometry(15.4, .5, 8, 80), new THREE.TorusGeometry(17.6, .35, 8, 80).translate(0, 0, -1.4), new THREE.TorusGeometry(17.6, .35, 8, 80).translate(0, 0, 1.4)); for (let i = 0; i < 48; i++) { const a = i / 48 * 6.2832, g = new THREE.BoxGeometry(2.6, .22, .22).rotateY((i % 2 ? 1 : -1) * .55).translate(16.5, 0, 0).rotateZ(a); b.push(g); if (i % 4 === 0) { for (const f of [1, -1]) c.push(coneOf(1.25, 16.6, 0, .9 * f, f).rotateZ(a + .06)); b.push(new THREE.BoxGeometry(2.9, 2.9, 1.7).translate(16.6, 0, 0).rotateZ(a + .06)); } } return [mergeGeometries(b), towerMat, mergeGeometries(c), coneMat, new THREE.TorusGeometry(14.75, .16, 8, 96), glowMat]; })(),
  mono: (() => { const g = []; for (const s of [1, -1]) { const m = new THREE.CylinderGeometry(.55, 1, 1, 4, 12).rotateY(Math.PI / 4).scale(3.4, 1, 2.2); m.translate(0, .5, 0); g.push(m.scale(1, 1, 1).translate(s * 15 / 1, 0, 0)); } const q = mergeGeometries(g); return [q, obsMat]; })(),
};
const ribGeo = (() => { // the skeleton of something that never made it to the party
  const gs = []; for (let i = 0; i < 9; i++) for (const s of [1, -1]) {
    const k = Math.sin((i + 1.2) / 10.5 * Math.PI), H = 9 + 14 * k, W = 11 + 8 * k, c = new THREE.CatmullRomCurve3(Array.from({ length: 11 }, (_, q) => { const a = -.32 + q / 10 * 1.72, y = Math.sin(a) * H; return new V3(s * Math.cos(a) * W * 1.1, y, i * 9 - 36 + y * .22); }));
    const g = new THREE.TubeGeometry(c, 26, 1, 8, false), P = g.attributes.position, o = new V3(), v = new V3();
    for (let a = 0; a <= 26; a++) { c.getPointAt(a / 26, o); const q = 1.05 * Math.pow(1 - a / 26.5, .55) * (1 + .06 * Math.sin(a * 1.9 + i)); for (let j = 0; j <= 8; j++) { v.fromBufferAttribute(P, a * 9 + j).sub(o).multiplyScalar(q).add(o); P.setXYZ(a * 9 + j, v.x, v.y, v.z); } } g.computeVertexNormals(); gs.push(g);
  } return mergeGeometries(gs);
})();
const lightIx = new Map(), lighterOf = (g, src, cells) => { const k = src.uuid + cells; if (!lightIx.has(k)) lightIx.set(k, lighter(src, cells).index); const q = new THREE.BufferGeometry(); for (const a in g.attributes) q.setAttribute(a, g.attributes[a]); q.setIndex(lightIx.get(k)); return q; };
const CROWD = 90, sets = Array.from({ length: POOL }, () => {
  const g = new THREE.Group(), t = new THREE.Mesh(towerGeo[0], towerMat), c = new THREE.Mesh(towerGeo[1], coneMat), b = new THREE.Mesh(beamGeo, beamMat), l = new THREE.Mesh(laserGeo, beamMat);
  t.castShadow = c.castShadow = true; const kinds = { tower: [t, c] }; for (const k in GATE) { kinds[k] = []; for (let i = 0; i < GATE[k].length; i += 2) { const m = new THREE.Mesh(GATE[k][i], GATE[k][i + 1]); m.castShadow = true; m.visible = false; if (k === 'mono') m.scale.y = 34; g.add(m); kinds[k].push(m); } } b.frustumCulled = l.frustumCulled = false; b.renderOrder = l.renderOrder = 6;
  const d = new THREE.Group(); d.parts = [0, 1, 2].map(v => { const m = dancersOf(v, CROWD / 3); m.castShadow = true; d.add(m); return m; });
  g.add(t, c, b, l); scene.add(g, d); return { g, d, l, b, kinds, i: -1 };
});
const mkRock = det => { let g = new THREE.IcosahedronGeometry(1, det); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-3); const P = g.attributes.position, v = new V3(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const n = 1 + .22 * Math.sin(v.x * 5 + v.y * 3) * Math.sin(v.z * 4.3 + 1) + .13 * Math.sin(v.y * 13 + v.x * 4) - .16 * Math.pow(Math.abs(Math.sin(v.x * 3.1 + v.z * 5.2 + Math.sin(v.y * 2.4))), 6) + .05 * Math.sin(v.y * 31 + v.z * 3); const w = 1 - .45 * clamp(v.y); P.setXYZ(i, v.x * n * w, v.y * n, v.z * n * w); } g.computeVertexNormals(); return g; }, rockGeo = mkRock(9);
const ROCKS = 170, rockMat = air(new THREE.MeshStandardMaterial({ color: 0x4a2c1d, roughness: .95 }), { key: 'rock', rim: .7, ...DET(2.6, .55, 'float st=fbm(vec2(vO.y*9.+d1*2.,1.)); hB+=st*.5; diffuseColor.rgb*=.6+st*.9;') }), rockPos = [];
const slabGeo = new THREE.CylinderGeometry(.62, 1, 1, 4, 10).rotateY(Math.PI / 4).translate(0, .5, 0), rocks = new THREE.InstancedMesh(rockGeo, rockMat, ROCKS), slabs = new THREE.InstancedMesh(slabGeo, obsMat, ROCKS), rocksFar = new THREE.InstancedMesh(mkRock(4), rockMat, ROCKS);   // detail only where it can be seen
for (const m of [rocks, slabs, rocksFar]) { m.frustumCulled = false; m.castShadow = m !== rocksFar; scene.add(m); }
{ // stone needles stand clear of the racing line; in the black forest the slabs crowd it
  const r = rng(33); for (let i = 0; i < 880; i++) { const u = 40 + r() * 16000, k = zoneAt(u), z = -u; if (k === 2 || k === 3 || k === 5) continue; const sd = r() < .5 ? -1 : 1, o = sd * ((k === 4 ? 70 : k === 6 ? 60 : 40) + r() * r() * 420), s = 2.5 + r() * 5 + (Math.abs(o) > 150 ? r() * 16 : 0); if (k === 4 && pit(u) > 20 && pit(u) < 110) continue; rockPos.push({ x: laneX(z) + o, z, s, h: s * (1.2 + r() * 2.6), a: r() * 6, t: (r() - .5) * .4, k: 0 }); }
  for (let i = 0; i < 300; i++) { const u = 5970 + r() * 1300, z = -u, sd = r() < .5 ? -1 : 1, o = sd * (15 + Math.pow(r(), 1.7) * 150); if (course.some(g => Math.abs(g.u - u) < 26 && Math.abs(o) < 34)) continue; const s = 1.6 + r() * 2.6; rockPos.push({ x: laneX(z) + o, z, s, h: 14 + r() * 34, a: r() * 6, t: (r() - .5) * .16, k: 1 }); }
  rockPos.sort((a, b) => b.z - a.z);
}
// hook posts: on the inside of the bends, so a taut rope is the racing line
const posts = []; { const put = (u, sd, off) => { const z = -u, x = road(z) + sd * off; posts.push({ x, z, y: dune(x, z) + 20, u }); };
  for (let u = 2330; u < 3370; u += .5) if (Math.cos(u * .021) * Math.cos((u + .5) * .021) <= 0) put(u, -Math.sign(Math.sin(u * .021)), 47);
  for (let i = 1; i < GATES - 1; i++) { const g = course[i], a = course[i - 1], b = course[i + 1], t = wrapA(Math.atan2(b.x - g.x, b.z - g.z) - Math.atan2(g.x - a.x, g.z - a.z)); if (g.type === 'hang' || g.type === 'air' || Math.abs(t) < .13) continue; const sd = t > 0 ? 1 : -1, x = g.x - Math.cos(g.yaw) * -sd * 44, z = g.z - Math.sin(g.yaw) * sd * 44; posts.push({ x, z: z - 12, y: dune(x, z - 12) + 20, u: g.u }); }
  posts.sort((a, b) => b.z - a.z); }
const postGeo = mergeGeometries([tusk([[0, -4, 0], [.9, 5, 0], [.5, 13, 0], [-1.6, 20, 0], [-4, 23, 0]], 1.15, 34, 10), tusk([[0, 9, 0], [1.6, 12, 0], [2.0, 15.5, 0]], .4, 14, 8), new THREE.TorusGeometry(1.7, .26, 8, 28).rotateY(Math.PI / 2).translate(0, 20, 0)]), postM = new THREE.InstancedMesh(postGeo, boneMat, posts.length), postG = new THREE.InstancedMesh(mergeGeometries([new THREE.TorusGeometry(1.28, .14, 8, 28).rotateY(Math.PI / 2), new THREE.CylinderGeometry(.05, .05, 60, 5).translate(0, 34, 0)]), glowMat, posts.length);
{ const m = new THREE.Matrix4(), q = new THREE.Quaternion(); posts.forEach((p, i) => { q.setFromAxisAngle(new V3(0, 1, 0), Math.atan2(-(road(p.z) - p.x), 0) + Math.PI / 2 + Math.PI / 2); postM.setMatrixAt(i, m.compose(new V3(p.x, p.y - 20, p.z), q, new V3(1, 1, 1))); postG.setMatrixAt(i, m.compose(new V3(p.x, p.y, p.z), q, new V3(1, 1, 1))); }); postM.castShadow = true; postM.frustumCulled = postG.frustumCulled = false; scene.add(postM, postG); }
// scenery that belongs to one place: rib tunnels, broken ring-ships
const props = []; {
  const add = (g, m, x, z, dy, ry, rx, rz, sc) => { const o = new THREE.Mesh(g, m); o.position.set(x, dune(x, z) + dy, z); o.rotation.set(rx, ry, rz, 'YXZ'); o.scale.setScalar(sc); o.castShadow = true; o.visible = false; scene.add(o); props.push(o); }, r = rng(51);
  for (let i = 0; i < GATES - 1; i++) { const a = course[i], b = course[i + 1], n = a.type === 'bone' ? 1 : a.type === 'tower' && a.u < 1250 && i % 4 === 2 ? 1 : 0; for (let k = 0; k < n; k++) { const z = (a.z + b.z) / 2; add(ribGeo, boneMat, laneX(z), z, -1.5, Math.atan2(laneX(z - 10) - laneX(z + 10), -20), 0, 0, 1.12); } if (a.type === 'bone') for (const s of [1, -1]) { const z = a.z - 40 - r() * 90; add(ribGeo, boneMat, laneX(z) + s * (75 + r() * 90), z, -5, r() * 6, .2, .5 * s, .8 + r() * 1.3); } }
  const wreck = (() => { const g = [], R0_ = 26; for (let k = 0; k < 7; k++) { const a0 = r() * 6, len = 2.4 + r() * 3.2; g.push(new THREE.TorusGeometry(R0_ - Math.abs(k - 3) * 1.6, 1.0, 8, 60, len).rotateZ(a0).translate(0, 0, (k - 3) * 11)); } for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, k0 = r() * 4 | 0, n = 1 + (r() * 3 | 0); g.push(new THREE.BoxGeometry(.8, .8, n * 11).translate(24.4, 0, (k0 - 3) * 11 + n * 5.5).rotateZ(a)); if (r() < .72) { const q = new THREE.CylinderGeometry(24.6, 24.6, 10.6, 4, 1, true, 0, .235).rotateX(Math.PI / 2).rotateZ(a).translate(0, 0, ((r() * 6 | 0) - 2.5) * 11); g.push(q); } } g.push(new THREE.CylinderGeometry(3.2, 3.2, 70, 14).rotateX(Math.PI / 2)); for (let i = 0; i < 9; i++) g.push(new THREE.CylinderGeometry(.5, .8, 22, 6).translate(0, 13, 0).rotateZ(i * .698).translate(0, 0, (i % 3 - 1) * 22)); return mergeGeometries(g); })();
  for (let u = 4450; u < 5950; u += 118) { const s = r() < .5 ? 1 : -1, z = -u; add(wreck, hullMat, road(z) + s * (72 + r() * 95), z, -4 - r() * 12, r() * 3.1, (r() - .5) * .5, r() * 6, .8 + r() * .9); }
}
hullMat.side = THREE.DoubleSide;
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S3 = new V3(), P3 = new V3();
let rockAt = -1; const near = [];
const STAGE = 95; course[STAGE] = { x: 0, z: 121, yaw: Math.PI, type: 'tower', half: 17 };   // the opening party, borrowed from the spare set
function placeWorld(gi, z, stage) {
  if (rave.on) return;
  const list = stage ? [STAGE] : []; for (let i = Math.max(0, gi - 1); i < Math.min(GATES, gi + POOL - 1); i++) list.push(i);
  for (const i of list) {
    const s = sets[i % POOL]; if (s.i === i) continue; s.i = i; const c = course[i], y = dune(c.x, c.z), r = rng(i * 77 + 5), ya = c.yaw + Math.PI;
    const H2 = c.half, gy = c.type === 'tower' ? Math.min(dune(c.x + HALF * Math.cos(ya), c.z - HALF * Math.sin(ya)), dune(c.x - HALF * Math.cos(ya), c.z + HALF * Math.sin(ya))) + .8 : c.type === 'ring' ? y + 9.5 : c.type === 'air' ? 15 + dune(c.x, c.z + 62) : y - (c.type === 'mono' ? 3 : 0);
    s.g.position.set(c.x, gy, c.z); s.g.rotation.y = ya; for (const k in s.kinds) for (const m of s.kinds[k]) m.visible = k === (c.type === 'air' ? 'ring' : c.type); s.b.visible = c.type === 'tower' || c.type === 'bone' || c.type === 'mono'; s.b.scale.x = c.type === 'mono' ? 15 / 17 : c.type === 'bone' ? 1.15 : 1; s.party = c.type === 'tower';
    s.d.visible = s.crowd = c.type === 'tower' || c.type === 'ring' || c.type === 'bone'; s.x = c.x; s.z = c.z;
    for (let k = 0; k < CROWD; k++) {
      const sd = k % 2 ? 1 : -1, ox = sd * (H2 - 5 + (c.type === 'bone' ? 9 : 0) + Math.pow(r(), .7) * 26), oz = 5 + r() * 26, x = c.x + ox * Math.cos(ya) + oz * Math.sin(ya), zz = c.z - ox * Math.sin(ya) + oz * Math.cos(ya);
      E.set(0, ya + Math.PI + (r() - .5) * 1.4, 0); s.d.parts[k % 3].setMatrixAt(k / 3 | 0, M4.compose(P3.set(x, dune(x, zz) - .05, zz), Q.setFromEuler(E), S3.setScalar(1.35 + r() * .4)));
    } s.d.parts.forEach(m => m.instanceMatrix.needsUpdate = true);
  }
  let a = 0; while (a < rockPos.length - 2 && rockPos[a].z > z + 90) a++;
  if (a !== rockAt) { rockAt = a; near.length = 0; let n0 = 0, n1 = 0, n2 = 0; for (let k = a; k < rockPos.length && rockPos[k].z > z - 1300; k++) { const o = rockPos[k], far = !o.k && hyp(o.x - run.x, o.z - z) > 150 + o.s * 6, m = o.k ? slabs : far ? rocksFar : rocks, i = o.k ? n1 : far ? n2 : n0; if (i >= ROCKS) continue; if (o.k) n1++; else if (far) n2++; else n0++; if (o.z > z - 160) near.push(o); E.set(o.t, o.a, o.t * .7); m.setMatrixAt(i, M4.compose(P3.set(o.x, dune(o.x, o.z) + (o.k ? -3 : o.h * .15), o.z), Q.setFromEuler(E), S3.set(o.s, o.h, o.s))); }
    rocks.count = n0; slabs.count = n1; rocksFar.count = n2; rocks.instanceMatrix.needsUpdate = slabs.instanceMatrix.needsUpdate = rocksFar.instanceMatrix.needsUpdate = true; for (const o of props) o.visible = o.position.z < z + 130 && o.position.z > z - 1150; }
}

// what is far is drawn light, what is behind is not drawn, and only what is close throws a shadow
function detail() {
  for (const k in cast) { const b = cast[k].body; if (b?.lods) b.geometry = b.lods[mode === 'select' || mode === 'title' || tier < 0 ? 0 : 1]; }
  if (mode === 'select') return; const fx = camera.matrixWorld.elements[8], fz = camera.matrixWorld.elements[10];
  if (rave.on) return;
  for (const s of sets) { if (s.i < 0) continue; const dx = s.x - camera.position.x, dz = s.z - camera.position.z, d = hyp(dx, dz), back = dx * fx + dz * fz > 48, close = hyp(s.x - run.x, s.z - run.z) < 120;
    s.d.visible = s.crowd && !back && d < 620; s.g.visible = !back || d < 70; const l = d < 60 && !tier ? 0 : 1; for (const m of s.d.parts) { m.geometry = m.lods[l]; m.castShadow = close && tier < 2; } if (s.close !== close) { s.close = close; for (const k in s.kinds) for (const m of s.kinds[k]) m.castShadow = close; } }
  for (const o of props) if (o.visible) o.castShadow = hyp(o.position.x - run.x, o.position.z - run.z) < 150;
}

/* the rave: one straight avenue of flat sand, people dancing along both sides of it, nothing else */
const AV = { n: 14, len: 34, per: matchMedia('(pointer:coarse)').matches ? 20 : 34, slots: null, was: false };
function avenue() {
  if (rave.on !== AV.was) { AV.was = rave.on; const v = !rave.on; for (const o of [rocks, slabs, rocksFar, postM, postG]) o.visible = v; if (rave.on) { for (const o of props) o.visible = false; for (const q of sets) q.g.visible = q.d.visible = false; } else { for (const q of sets) { q.g.visible = true; q.i = -1; } rockAt = -1; for (const c of AV.slots || []) for (const m of c.m) m.visible = false; } }
  if (!rave.on) return;
  if (!AV.slots) AV.slots = Array.from({ length: AV.n }, () => ({ at: null, m: [0, 1, 2].map(v => { const m = dancersOf(v, AV.per); m.receiveShadow = false; scene.add(m); return m; }) }));
  const c0 = Math.floor((-run.z - 52) / AV.len); for (let c = c0; c < c0 + AV.n; c++) {
    const s = AV.slots[((c % AV.n) + AV.n) % AV.n], zm = -(c + .5) * AV.len; if (s.at !== c) { s.at = c; const r = rng(c * 131 + 9);
      for (const m of s.m) { for (let i = 0; i < AV.per; i++) { const sd = i % 2 ? 1 : -1, x = sd * (21.5 + Math.pow(r(), 2.1) * 58), z = zm + (r() - .5) * AV.len, toLane = Math.atan2(-x, -10); E.set(0, r() < .5 ? toLane + (r() - .5) * .9 : Math.PI + (r() - .5) * 1.2, 0); m.setMatrixAt(i, M4.compose(P3.set(x, dune(x, z) - .05, z), Q.setFromEuler(E), S3.setScalar(1.35 + r() * .45))); } m.instanceMatrix.needsUpdate = true; } }
    const d = Math.abs(zm - camera.position.z), ahead = camera.position.z - zm > -20; for (const m of s.m) { m.visible = ahead; m.geometry = m.lods[d < 52 && !tier ? 0 : 1]; m.castShadow = Math.abs(zm - run.z) < 62 && tier < 2; }
  }
}

/* ───────────────────────── post ───────────────────────── */
// Drawn at the inner size with multisampling, then: glow (small textures), one pass that grades, and one that enlarges to the true size of the screen and sharpens.
const FS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const comp = (() => {
  const cam0 = new THREE.Camera(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), sc = new THREE.Scene(); quad.frustumCulled = false; sc.add(quad);
  const mk = (type, o = {}) => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false, ...o }), H = THREE.HalfFloatType, N = 5;
  const main = mk(H, { depthBuffer: true, samples: 4 }), dn = Array.from({ length: N }, () => mk(H)), up = Array.from({ length: N - 1 }, () => mk(H)), glare = mk(H), ldr = mk(THREE.UnsignedByteType);
  const pass = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: FS, depthTest: false, depthWrite: false, fragmentShader: 'varying vec2 u;\n' + f });
  const T = () => ({ value: null }), P = () => ({ value: new THREE.Vector2() });
  // what is bright; a bad pixel is dropped here, before it can spread
  const first = pass({ t: T(), p: P() }, `uniform sampler2D t;uniform vec2 p;vec3 S(vec2 o){vec3 c=texture2D(t,u+o*p).rgb;bvec3 k=lessThan(abs(c),vec3(1e4));c=k.x&&k.y&&k.z?clamp(c,0.,12.):vec3(0.);float l=dot(c,vec3(.2126,.7152,.0722));return c*smoothstep(1.15,1.35,l);}
    void main(){gl_FragColor=vec4((S(vec2(-.5,-.5))+S(vec2(.5,-.5))+S(vec2(-.5,.5))+S(vec2(.5,.5)))*.25,1.);}`);
  const down = pass({ t: T(), p: P() }, `uniform sampler2D t;uniform vec2 p;void main(){vec3 c=texture2D(t,u).rgb*4.;c+=texture2D(t,u+p).rgb+texture2D(t,u-p).rgb+texture2D(t,u+vec2(p.x,-p.y)).rgb+texture2D(t,u-vec2(p.x,-p.y)).rgb;gl_FragColor=vec4(c/8.,1.);}`);
  const rise = pass({ t: T(), b: T(), p: P(), w: { value: 1 }, wb: { value: 1 } }, `uniform sampler2D t,b;uniform vec2 p;uniform float w,wb;void main(){vec3 c=texture2D(b,u+vec2(-p.x*2.,0.)).rgb+texture2D(b,u+vec2(p.x*2.,0.)).rgb+texture2D(b,u+vec2(0.,p.y*2.)).rgb+texture2D(b,u-vec2(0.,p.y*2.)).rgb;c+=2.*(texture2D(b,u+p).rgb+texture2D(b,u-p).rgb+texture2D(b,u+vec2(p.x,-p.y)).rgb+texture2D(b,u-vec2(p.x,-p.y)).rgb);gl_FragColor=vec4(texture2D(t,u).rgb*w+c/12.*wb,1.);}`);
  const rays = pass({ t: T(), sp: { value: new THREE.Vector3() }, k: { value: 0 } }, `uniform sampler2D t;uniform vec3 sp;uniform float k;void main(){vec2 d=(sp.xy-u)/18.,p=u+d*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));float w=1.;vec3 g=vec3(0.);for(int i=0;i<18;i++){g+=min(max(texture2D(t,clamp(p,.001,.999)).rgb-.8,0.),vec3(3.))*w;w*=.925;p+=d;}gl_FragColor=vec4(g*.667,1.);}`);
  const sharp = pass({ t: T(), n: P(), t0: { value: 0 }, am: { value: .5 } }, `uniform sampler2D t;uniform vec2 n;uniform float t0,am;
    float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    void main(){
      // Catmull-Rom enlargement
      vec2 s=u*n,c=floor(s-.5)+.5,f=s-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,p0=(c-1.)/n,p3=(c+2.)/n,p1=(c+w2/w)/n;
      vec3 o=texture2D(t,vec2(p1.x,p0.y)).rgb*(w.x*w0.y)+texture2D(t,vec2(p0.x,p1.y)).rgb*(w0.x*w.y)+texture2D(t,p1).rgb*(w.x*w.y)+texture2D(t,vec2(p3.x,p1.y)).rgb*(w3.x*w.y)+texture2D(t,vec2(p1.x,p3.y)).rgb*(w.x*w3.y); o/=w.x*w0.y+w0.x*w.y+w.x*w.y+w3.x*w.y+w.x*w3.y;
      // sharpen by what the neighbours allow, so that edges get no halo
      vec2 e=1./n; vec3 a=texture2D(t,u+vec2(0.,e.y)).rgb,b=texture2D(t,u-vec2(0.,e.y)).rgb,d=texture2D(t,u+vec2(e.x,0.)).rgb,g=texture2D(t,u-vec2(e.x,0.)).rgb;
      vec3 lo=min(o,min(min(a,b),min(d,g))),hi=max(o,max(max(a,b),max(d,g))); vec3 k=sqrt(clamp(min(lo,1.-hi)/max(hi,1e-3),0.,1.)); o+=(o*4.-a-b-d-g)*k*am*.25; o=clamp(o,lo-.03,hi+.03);
      // glowing outlines are too bright for multisampling to soften: smooth along the edge, only where there is one
      const vec3 Y=vec3(.35,.5,.15); vec3 dh=hi-lo; if(max(dh.r,max(dh.g,dh.b))>.13){
        float nw=dot(texture2D(t,u+vec2(-e.x,e.y)).rgb,Y),ne=dot(texture2D(t,u+e).rgb,Y),sw=dot(texture2D(t,u-e).rgb,Y),se=dot(texture2D(t,u+vec2(e.x,-e.y)).rgb,Y),m=dot(o,Y);
        vec2 q=vec2((sw+se)-(nw+ne),(ne+se)-(nw+sw));
        float rd=max((nw+ne+sw+se)*.03125,.0078),k2=1./(min(abs(q.x),abs(q.y))+rd); q=clamp(q*k2,-6.,6.)*e;
        vec3 A=.5*(texture2D(t,u-q*.1667).rgb+texture2D(t,u+q*.1667).rgb),B2=A*.5+.25*(texture2D(t,u-q*.5).rgb+texture2D(t,u+q*.5).rgb); float lb=dot(B2,Y),l0=min(m,min(min(nw,ne),min(sw,se))),l1=max(m,max(max(nw,ne),max(sw,se)));
        o=mix(o,lb<l0||lb>l1?A:B2,smoothstep(.13,.24,max(dh.r,max(dh.g,dh.b)))*.9); }
      o+=(h(gl_FragCoord.xy+fract(t0)*97.)-.5)*.012; gl_FragColor=vec4(o,1.); }`);
  const run_ = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(sc, cam0); };
  const o = { renderTarget1: main, fin: null, strength: .3, W: 1, H: 1, samples(n) { if (main.samples !== n) { main.samples = n; main.dispose(); } }, warm() { return [first, down, rise, rays, sharp, o.fin].map(m => { quad.material = m; return renderer.compileAsync(sc, cam0); }); },
    size(w, h, coarse) { w = Math.max(8, Math.round(w)); h = Math.max(8, Math.round(h)); o.W = w; o.H = h; main.setSize(w, h); ldr.setSize(w, h); let a = w / 2, b = h / 2; for (let i = 0; i < N; i++) { const x = Math.max(2, Math.round(a)), y = Math.max(2, Math.round(b)); dn[i].setSize(x, y); up[i]?.setSize(x, y); a /= 2; b /= 2; } glare.setSize(Math.round(w / 4), Math.round(h / 4)); },
    render() {
      renderer.setRenderTarget(main); renderer.render(scene, camera); const f = o.fin.uniforms;
      first.uniforms.t.value = main.texture; first.uniforms.p.value.set(1 / o.W, 1 / o.H); run_(first, dn[0]);
      for (let i = 1; i < N; i++) { down.uniforms.t.value = dn[i - 1].texture; down.uniforms.p.value.set(1 / dn[i - 1].width, 1 / dn[i - 1].height); run_(down, dn[i]); }
      const W = [.44, .52, .60, .68, .76]; let b = dn[N - 1]; for (let i = N - 2; i >= 0; i--) { const q = rise.uniforms; q.t.value = dn[i].texture; q.b.value = b.texture; q.p.value.set(.5 / b.width, .5 / b.height); q.w.value = W[i]; q.wb.value = i === N - 2 ? W[N - 1] : 1; run_(rise, up[i]); b = up[i]; }
      if (f.sp.value.z > 0) { rays.uniforms.t.value = dn[1].texture; rays.uniforms.sp.value.copy(f.sp.value); run_(rays, glare); }
      f.tDiffuse.value = main.texture; f.tB.value = up[0].texture; f.tG.value = glare.texture; f.bs.value = o.strength; run_(o.fin, ldr);
      sharp.uniforms.am.value = .5 * smooth(.45, 1, o.W / renderer.domElement.width); sharp.uniforms.t.value = ldr.texture; sharp.uniforms.n.value.set(o.W, o.H); sharp.uniforms.t0.value = f.t.value; run_(sharp, null);
    } };
  return o;
})(), bloom = comp;
const fin = comp.fin = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: FS,
  uniforms: { tDiffuse: { value: null }, tB: { value: null }, tG: { value: null }, bs: { value: .3 }, sp: { value: new THREE.Vector3() }, t: { value: 0 }, k: { value: 0 }, warp: { value: 0 }, white: { value: 0 }, asp: { value: 1 }, ecl: { value: 0 }, sc: { value: new THREE.Color() }, sat: { value: 1 }, gl: { value: 1 }, nos: { value: 0 } },
  fragmentShader: /* glsl */`uniform sampler2D tDiffuse,tB,tG; uniform vec3 sp,sc; uniform float t,k,warp,white,asp,ecl,sat,gl,nos,bs; varying vec2 u;
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  vec3 S(vec2 p){vec3 c=texture2D(tDiffuse,p).rgb;bvec3 o=lessThan(abs(c),vec3(1e4));return o.x&&o.y&&o.z?max(c,0.):vec3(0.);}
  vec3 aces(vec3 x){x*=.80;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
  void main(){
    vec2 q=u-.5; float r=dot(q,q); vec2 v=u;
    float hz=smoothstep(.16,.0,abs(u.y-sp.y+.05)); v+=vec2(sin(u.y*210.+t*5.),cos(u.x*120.+t*4.))*.00035*hz*(1.-ecl);
    v=.5+(v-.5)*(1.-k*.008);
    vec2 ca=q*r*(.0022+warp*.012+k*.004); vec3 c=S(v); c.r=S(v+ca).r; c.b=S(v-ca).b;
    float wm=smoothstep(.16,.42,r)*min(1.,warp*1.4); if(wm>.01){vec3 b=c;float jt=h(u*517.+fract(t)*7.);for(int i=0;i<5;i++)b+=S(v-q*r*warp*.022*(float(i)+jt));c=mix(c,b/6.,wm*.8);}
    c+=texture2D(tB,v).rgb*bs;
    if(sp.z>0.)c+=texture2D(tG,v).rgb*sc*.046*sp.z*gl*(1.+k*.5);
    if(nos>.01){ vec2 w=q*vec2(asp,1.); float an=atan(w.y,w.x), l=length(w); float a1=h(vec2(floor(an*70.),floor(t*22.))), a2=h(vec2(floor(an*31.)+9.,floor(t*17.))); float s=(smoothstep(.80,1.,a1)+.6*smoothstep(.86,1.,a2))*smoothstep(.34,.95,l+.1*a2); c+=vec3(.10,.42,1.5)*(s*.60+smoothstep(.45,1.1,l)*.15)*nos; }
    c=mix(c,vec3(1.5,1.35,1.15),white);
    c=aces(c); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,sat); c=mix(c,c*c*(3.-2.*c),.55); c+=vec3(.008,.003,.012)*(1.-l);
    c*=1.-r*.80; c=pow(max(c,0.),vec3(1./2.2));
    gl_FragColor=vec4(c,1.);
  }` });
// Quality is a ladder: [pixel ratio, tier]. A governor walks it so that the frame rate stays put.
// tier 0: all; 1: lighter shadows; 2: fewer samples, small shadow map drawn every other frame. The edges are always multisampled.
const LADDER = [[2, 0], [1.75, 0], [1.5, 0], [1.25, 0], [1.1, 0], [1, 0], [.9, 1], [.8, 1], [.7, 1], [.7, 2], [.6, 2], [.5, 2]].filter(([p]) => p <= Math.max(1, devicePixelRatio) + .01);
const NATIVE = () => Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.8e6 / (innerWidth * innerHeight)));   // the canvas itself always has the pixels of the screen
let low = false; try { low = localStorage.getItem('sanddrifter.gfx') === 'low'; } catch { }
const L1 = LADDER.findIndex(q => q[0] === 1), LOW = LADDER.findIndex(q => q[0] === .8); let start = L1, lv = low ? LOW : L1, px = 1, tier = -1;
function quality(n = low ? Math.max(lv, LOW) : lv) {
  lv = clamp(n, 0, LADDER.length - 1); const [p, t] = LADDER[lv]; px = Math.min(p, NATIVE());
  if (t !== tier) { tier = t; comp.samples([4, 4, 2][t]); const m = [2048, 1536, 1024][t]; if (sun.shadow.mapSize.x !== m) { sun.shadow.mapSize.set(m, m); sun.shadow.map?.dispose(); sun.shadow.map = null; } }
  document.querySelectorAll('.gfx').forEach(b => b.textContent = 'Grafik: ' + (low ? 'Hafif' : 'Otomatik'));
}
function size() {
  const w = innerWidth, h = innerHeight; const nat = NATIVE(); if (size.w !== w || size.h !== h || size.n !== nat) { size.w = w; size.h = h; size.n = nat; renderer.setPixelRatio(nat); renderer.setSize(w, h, false); } comp.size(w * px, h * px);
  camera.aspect = w / h; camera.updateProjectionMatrix(); fin.uniforms.asp.value = w / h; dust.m.material.uniforms.uPx.value = h * px * .85;
}
addEventListener('resize', size); quality(); size();

/* ───────────────────────── ride state ───────────────────────── */
const run = {};
function reset() {
  Object.assign(run, { x: 0, z: 0, y: dune(0, 0), yaw: Math.PI, vx: 0, vz: -26, vy: 0, bank: 0, air: false, airT: 0, dive: 0, charge: 0, drift: 0, slip: 0, boost: 0, speed: 26, dist: 0, gate: 0, passed: 0, score: 0, combo: 0, best: 0, pose: -1, poseT: 0, last: -1, lean: 0, leanV: 0, snap: 0, rear: 0, wob: 0, shake: 0, hitT: 0, driftS: 0, flips: 0, lastBeat: -1, amp: .34, nos: 0, nosOn: false, nosT: 0, hook: null, cand: null, L: 0, swing: 0, hookT: 0, mute: 0, zone: 0, orbs: 0, orbRun: 0, fell: 0, waveT: 99, last: 0, hint: '', hintT: 0, seen: {} }); for (const o of orbs) { o.x = o.hx; o.y = o.hy; o.z = o.hz; o.m = 0; } orbAt = 0; orbGot.fill(0);
  lift.fill(0); liftD = 0;
  for (let i = 0; i < worm.n; i++) { worm.p[i * 3] = 0; worm.p[i * 3 + 2] = i * worm.NL; worm.p[i * 3 + 1] = dune(0, i * worm.NL); } prev.set(worm.p);
  sets.forEach(s => s.i = -1); rockAt = -1; cam.p.set(0, 12, 30); cam.yaw = Math.PI; placeWorld(0, 0);
}
function warp(u) { const z = -u, x = laneX(z); run.x = x; run.z = z; run.y = dune(x, z); while (run.gate < GATES - 1 && course[run.gate].z > z) run.gate++; for (let i = 0; i < worm.n; i++) { worm.p[i * 3] = laneX(z + i * worm.NL); worm.p[i * 3 + 2] = z + i * worm.NL; } prev.set(worm.p); run.yaw = Math.atan2(laneX(z - 5) - x, -5); run.vx = Math.sin(run.yaw) * 45; run.vz = Math.cos(run.yaw) * 45; cam.yaw = run.yaw; run.zone = zoneAt(u); placeWorld(run.gate, z); }
const lift = new Float32Array(512), LS = .5; let liftD = 0; const prev = new Float32Array(worm.n * 3);
const liftAt = s => { const x = Math.max(0, s) / LS, i = Math.floor(x), t = x - i; const g = k => lift[((Math.floor(liftD / LS) - k) % 512 + 512) % 512]; return lerp(g(i), g(i + 1), t); };
const cam = { p: new V3(0, 12, 30), yaw: Math.PI, look: new V3(), fov: 62, roll: 0 };

const coarse = matchMedia('(pointer:coarse)').matches; const keys = {}, touch = { x: 0, on: false };
let mode = 'title', auto = true, track = null, actx = null, muted = false, clock0 = performance.now(), titleT = 0;

const dev = { bar: null, hold: false };
/* ───────────────────────── rave: your songs, her dance, the worm drives itself ───────────────────────── */
// a new place under a flash of light: the course starts again there
function sceneTo(u) { const r = run; r.gate = 0; r.hook = r.cand = null; r.vy = 0; r.air = false; r.airT = 0; r.dive = r.charge = r.slip = r.st = 0; r.hitT = 0; lift.fill(0); for (const o of orbs) { o.x = o.hx; o.y = o.hy; o.z = o.hz; o.m = 0; } orbAt = 0; orbGot.fill(0); rockAt = -1; warp(u); cam.p.y = r.y + 12; cam.look.y = r.y + 4; for (let i = 0; i < worm.n; i++) worm.p[i * 3 + 1] = dune(worm.p[i * 3], worm.p[i * 3 + 2]) + 1; coat.fresh = true; scarfs.forEach(f => f.fresh = true); }
class Player {   // plays a decoded file; answers to the same calls as the built-in track, and ignores those meant for it alone
  constructor(ctx, buf, gain) { this.ctx = ctx; this.buf = buf; this.volume = ctx.createGain(); this.lev = ctx.createGain(); this.lev.gain.value = gain; this.lev.connect(this.volume); this.volume.connect(ctx.destination); this.t0 = 0; this.src = null; }
  start(at, off = 0) { this.stop(); const s = this.src = this.ctx.createBufferSource(); s.buffer = this.buf; s.connect(this.lev); s.start(at, off); this.t0 = at - off; }
  stop() { if (this.src) { try { this.src.stop(); } catch { } this.src.disconnect(); this.src = null; } }
  end(sec) { const t = this.ctx.currentTime; this.volume.gain.cancelScheduledValues(t); this.volume.gain.setTargetAtTime(0, t, sec / 3); setTimeout(() => { this.stop(); this.volume.disconnect(); }, sec * 1400 + 100); }
}
for (const k of ['pump', 'ride', 'pose', 'gate', 'orb', 'hook', 'whip', 'thump', 'wave', 'roar', 'fork']) Player.prototype[k] = () => { };
const rave = (() => {
  const OWN = { id: 'own', name: 'Sand Drifter (oyunun şarkısı)', state: 'ready', own: true }, list = [OWN], secs = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, hash = t => { let h = 7; for (const c of t) h = h * 31 + c.charCodeAt(0) | 0; return h >>> 0; };
  const o = { on: false, guest: false, paused: false, feel: null, list, cur: null, want: OWN, white: 0, sky: 0, moodK: 1, plan: [], barRate: .5, shot: 0, cut: 0 }; let ear = null, busy = null, an = null, buf = null, bufOf = null, si = -1, bi = 0, idle = 0, seq = 0, lastB = -9, eco = 0;
  /* the shelf: songs stay in this browser, on this computer */
  const db = new Promise(res => { try { const q = indexedDB.open('sanddrifter', 1); q.onupgradeneeded = () => q.result.createObjectStore('songs', { keyPath: 'id' }); q.onsuccess = () => res(q.result); q.onerror = q.onblocked = () => res(null); } catch { res(null); } });
  const shelf = async (m, f) => { const d = await db; if (!d) return null; return new Promise(res => { try { const q = f(d.transaction('songs', m).objectStore('songs')); q.onsuccess = () => res(q.result); q.onerror = () => res(null); } catch { res(null); } }); };
  shelf('readonly', s => s.getAll()).then(a => { for (const q of (a || []).sort((x, y) => x.at - y.at)) if (!list.some(e => e.id === q.id)) list.push({ ...q, state: q.an?.v === 1 ? 'ready' : 'wait' }); draw(); });
  const lib = () => { if (ear === null) try { ear = new Worker('rave.js'); ear.onerror = () => { ear = false; if (busy) { const b = busy; busy = null; b.res(window.KumEar.analyse(b.copy, b.sr)); } }; ear.onmessage = e => { if (!busy) return; if (e.data.r || e.data.err) { const b = busy; busy = null; e.data.r ? b.res(e.data.r) : b.rej(e.data.err); } }; } catch { ear = false; } return ear; };
  const listen = b => new Promise((res, rej) => {   // half the sample rate, one channel: plenty for a pair of ears
    const L = b.getChannelData(0), Q = b.numberOfChannels > 1 ? b.getChannelData(1) : L, k = Math.max(1, Math.round(b.sampleRate / 22050)), n = Math.floor(b.length / k), x = new Float32Array(n); for (let i = 0, j = 0; i < n; i++) { let v = 0; for (let q = 0; q < k; q++, j++) v += L[j] + Q[j]; x[i] = v / (2 * k); } const sr = b.sampleRate / k;
    if (lib()) { busy = { res, rej, sr, copy: x }; ear.postMessage({ x, sr }); } else setTimeout(() => { try { res(window.KumEar.analyse(x, sr)); } catch (e) { rej(e); } }, 30); });
  const open = async s => { if (bufOf === s) return buf; const b = await audio().decodeAudioData(await s.blob.arrayBuffer()); return b; };
  let line = Promise.resolve(); const prep = s => s.job ||= line = line.then(async () => {
    if (s.gone) return; s.state = 'work'; draw(); try { const b = await open(s); if (b.duration > 1300) throw 'long'; if (b.duration < 5) throw 'short'; if (!s.an || s.an.v !== 1) { s.an = await listen(b); s.an.v = 1; shelf('readwrite', q => q.put({ id: s.id, at: s.at, name: s.name, blob: s.blob, an: s.an })); } s.state = 'ready'; if (o.want === s && !o.on || !buf) { buf = b; bufOf = s; } } catch (e) { s.state = e === 'long' ? 'long' : 'bad'; } s.job = null; draw(); });
  function add(files) { if (!audio()) return; let first = null; for (const f of files) { if (!/^audio\/|^video\/mp4/.test(f.type) && !/\.(mp3|wav|m4a|aac|ogg|opus|flac|aif+)$/i.test(f.name)) continue; const s = { id: f.name + f.size, at: Date.now() + list.length, name: f.name.replace(/\.[^.]+$/, '').replace(/_/g, ' '), blob: f, state: 'wait' }; const was = list.find(q => q.id === s.id); if (was) { first ||= was; continue; } if (f.size > 26e7) s.state = 'long'; list.push(s); first ||= s; if (s.state === 'wait') prep(s); } if (first && !o.on) o.want = first; draw(); $('songs').lastElementChild?.scrollIntoView({ block: 'nearest' }); }
  const META = { wait: 'sırada', work: 'dinliyor…', bad: 'açılamadı', long: 'çok uzun' };
  function draw() {
    const ol = $('songs'); if (!ol) return; const at = ol.scrollTop; ol.textContent = ''; for (const s of list) { const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('span'), m = document.createElement('span'); b.className = 's' + ((o.on ? o.cur : o.want) === s ? ' on' : ''); n.textContent = s.name; m.textContent = s.own ? '140 vuruş, 2:58' : s.state === 'ready' && s.an ? `${Math.round(s.an.bpm)} vuruş, ${secs(s.an.dur)}` : META[s.state] || ''; b.append(n, m); b.onclick = () => { o.want = s; draw(); play(s); }; li.append(b);
      if (!s.own) { const x = document.createElement('button'); x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', s.name + ' şarkısını listeden çıkar'); x.onclick = () => { s.gone = true; list.splice(list.indexOf(s), 1); shelf('readwrite', q => q.delete(s.id)); if (o.want === s) o.want = OWN; if (bufOf === s && o.cur !== s) buf = bufOf = null; draw(); }; li.append(x); } ol.append(li); } ol.scrollTop = at;
    $('rgo').textContent = o.on ? 'Dansa dön' : 'Başlat';
  }
  function show(on) { $('rave').hidden = !on; $('rbar').hidden = on || !o.on; $('title').hidden = on || o.on; if (on) draw(); wake(); }
  const wake = () => { idle = performance.now(); $('rbar').className = ''; };
  async function play(s) {
    if (!s || !audio()) return; const me = ++seq; if (s.state === 'bad' || s.state === 'long') return; o.want = s; let b = null;
    if (!s.own) { $('rgo').disabled = true; $('rgo').textContent = 'Hazırlanıyor'; $('rname').textContent = s.name + ', hazırlanıyor'; try { while (s.state !== 'ready') { if (s.state === 'bad' || s.state === 'long') throw 0; await prep(s); } b = await open(s); } catch { s.state = s.state === 'long' ? 'long' : 'bad'; b = null; } if (me !== seq) return; $('rgo').disabled = false; draw(); if (!b) { if (o.on) next(1); return; } }
    if (amb) { amb.end(1.2); amb = null; } if (track) { track.end(.5); track = null; } actx.resume(); o.paused = false; face(); const fresh = !o.on; o.on = true; o.guest = !s.own; o.cur = s; an = s.an || null; if (b) { buf = b; bufOf = s; }
    if (s.own) { lady.learn(null); track = new Track(actx, actx.destination); track.volume.gain.value = muted ? 0 : .85; track.start(actx.currentTime + .12, 0); o.feel = null; }
    else { track = new Player(actx, buf, Math.min(1.5, .17 / (an.rms || .17), 1.05 / (an.peak || 1))); track.volume.gain.value = muted ? 0 : .85; track.start(actx.currentTime + .12, 0); track.ms = 1; lady.learn(an.secs.map(q => ({ b: q.b * 4, n: q.n * 4, k: q.k, e: q.e, drop: q.drop })), hash(s.id) % 9973);  }
    o.plan = skies(); si = -1; bi = 0; lastB = -9; o.sky = 0; o.moodK = 1; U.uShock.value.w = -99; if (fresh) { reset(); shown = 0; sceneTo(-9000); GL.live = false; o.white = 1; titleT = 0; } mode = 'rave'; auto = true; I.on = false; I.m = 1; worm.obj.visible = true; for (const id of ['title', 'end', 'pause', 'select', 'hud', 'bars']) $(id).hidden = true; document.body.classList.remove('playing'); if (fresh) show(false); else { draw(); wake(); } $('rname').textContent = s.name; tick0(); if (fresh) document.activeElement?.blur();
  }
  const tick0 = () => { feel(0); gov.reset(); };
  const next = d => { const i = list.indexOf(o.cur), n = list.length; for (let k = 1; k <= n; k++) { const s = list[((i + d * k) % n + n) % n]; if (s.state !== 'bad' && s.state !== 'long') { play(s); return; } } };
  const face = () => { $('rplay').firstElementChild.firstElementChild.setAttribute('d', o.paused ? 'M7 4.500v15L19.500 12z' : 'M7 5h3.600v14H7zM13.400 5H17v14h-3.600z'); $('rplay').setAttribute('aria-label', o.paused ? 'Çal' : 'Duraklat'); };
  const toggle = () => { o.paused = !o.paused; o.paused ? actx.suspend() : actx.resume(); face(); wake(); };
  function leave() { if (!o.on) return show(false); seq++; if (o.paused) { o.paused = false; actx.resume(); face(); } if (track) { track.end(1); track = null; } hiss(false); o.off(); mode = 'title'; auto = true; titleT = 0; clock0 = performance.now(); reset(); $('rave').hidden = $('rbar').hidden = true; $('title').hidden = false; calm(1.5); $('raveB').focus({ focusVisible: false }); }
  o.off = () => { seq++; if (o.paused) { o.paused = false; face(); } o.on = o.guest = false; o.feel = o.cur = null; an = null; $('rave').hidden = $('rbar').hidden = true; lady.learn(null); };
  /* the clock */
  const now = () => Math.max(0, actx.currentTime - (actx.outputLatency || actx.baseLatency || 0) - track.t0), dur = () => o.cur?.own ? BARS * BAR : an?.dur || 1;
  function seek(t) { if (!track) return; t = clamp(t, 0, dur() - .5); if (o.cur.own) { track.volume.disconnect(); track = new Track(actx, actx.destination); track.volume.gain.value = muted ? 0 : .85; track.start(actx.currentTime + .08, Math.floor(t / BAR)); } else track.start(actx.currentTime + .06, t); si = -1; lastB = -9; for (const k of ['kick', 'clap', 'hat']) o['i' + k] = 0; }
  const beatAt = t => { const B = an.beats, n = B.length; let lo = 0, hi = n - 1; if (t <= B[0]) return (t - B[0]) / (B[1] - B[0]); while (lo < hi) { const m = (lo + hi + 1) >> 1; if (B[m] <= t) lo = m; else hi = m - 1; } return lo + (lo < n - 1 ? (t - B[lo]) / (B[lo + 1] - B[lo]) : (t - B[lo]) / (B[lo] - B[lo - 1])); };
  o.bar = () => (beatAt(now()) - an.off) / 4;
  const age = (h, t, k) => { const a = h.t; let i = o['i' + k] || 0; if (i >= a.length || a[i] > t) i = 0; while (i < a.length - 1 && a[i + 1] <= t) i++; o['i' + k] = i; return a.length && a[i] <= t ? [t - a[i], h.v[i]] : [9, 0]; };
  /* what the song is doing right now, for the world and for the dancer */
  function feel(dt) {
    if (!o.guest || !track) { o.feel = null; return; } const t = now() + .016, bar = (beatAt(t) - an.off) / 4, S = an.secs; let i = 0; while (i < S.length - 1 && S[i + 1].b <= bar) i++; const s = S[i], nx = S[i + 1], b4 = 240 / an.bpm, [ka, kv] = age(an.kick, t, 'kick'), [ca, cv] = age(an.clap, t, 'clap'), [ha, hv] = age(an.hat, t, 'hat'), f = Math.min(an.mid.length - 1, t * 100 | 0), md = (an.mid[f] || 0) / 255, ld = (an.loud[f] || 0) / 255, build = s.k === 'build' ? clamp((bar - s.b) / s.n) : 0; let burst = 0; for (const q of S) if (q.drop && bar >= q.b) burst = Math.max(burst, Math.exp(-(bar - q.b) * 1.6));
    eco = lerp(eco, clamp((md - .28) * 1.5) * (1 - .5 * Math.min(1, kv * Math.exp(-ka * 12))), dt ? 1 - Math.exp(-dt * 22) : 1);
    o.feel = { B: bar * 4, bar, kick: ka < b4 / 4 * 1.3 && kv > .25, kp: Math.min(1, kv) * Math.exp(-ka * 9.5), cp: Math.min(1, cv) * Math.exp(-ca * 7.5), hat: Math.min(1, hv) * Math.exp(-ha * 13) * .8, arp: s.e > .72 && !build, dar: s.k === 'groove', build: build * .9, hush: !!(nx?.drop && s.k === 'build' && bar > nx.b - .22 && bar < nx.b), burst, halo: SKIES[o.sky][7] > .5, mouth: eco, e: s.e, loud: ld, i, s };
  }
  // every sky gets an equal share of the song; the change is moved to a new part of the song if one begins nearby, otherwise to a bar line
  function skies() {
    const D = dur(), n = SKIES.length, sl = D / n, T = b => o.cur.own ? b * BAR : an.beats[Math.min(an.beats.length - 1, Math.max(0, an.off + b * 4))], parts = (o.cur.own ? [8, 16, 24, 32, 40, 48, 56, 64, 72, 76, 84, 92, 100] : an.secs.map(q => q.b)).map(T), bars = Array.from({ length: Math.floor(o.cur.own ? BARS : an.bars) }, (_, i) => T(i)), near_ = (L, t) => L.reduce((a, q) => Math.abs(q - t) < Math.abs(a - t) ? q : a, 1e9), at = [0]; o.barRate = 1 / (o.cur.own ? BAR : 240 / an.bpm);
    for (let i = 1; i < n; i++) { const t = i * sl, p = near_(parts, t), q = Math.abs(p - t) < sl * .3 ? p : near_(bars, t); at.push(Math.max(at[i - 1] + sl * .3, q)); } return at;
  }
  o.step = (dt, bar) => {
    feel(dt); const F = o.feel; if (now() > dur() - .06 || !track) { next(1); return; }
    const t = now(); let k = 0; while (k < o.plan.length - 1 && o.plan[k + 1] <= t) k++;
    if (k !== o.sky) { const halo = q => SKIES[q][7] > .5, jump = halo(k) !== halo(o.sky); o.sky = k; o.fade = t; if (jump) { o.moodK = 1; o.white = Math.max(o.white, .8); } else o.moodK = 0; if (jump && run.z < 4000) sceneTo(-9000); } else o.moodK = 1 - Math.exp(-dt * 1.8);
    if (run.z < 1500) { sceneTo(-9000); o.white = Math.max(o.white, .7); }
    const drop = F ? F.i !== si && F.s.drop && si >= 0 : DROPS.some(d => lastB < d && bar >= d && lastB > -5); if (F && F.i !== si) { si = F.i; o.shot = (si * 5 + 1) % SHOT.length; o.cut = Math.floor(bar); } if (drop) { run.boost = 1.2; run.shake = .8; GL.hop = CALM ? 0 : 1; shock(run.x, run.z, 2.4); o.white = Math.max(o.white, .30); }
    if (Math.floor(bar) !== Math.floor(lastB)) { const n = Math.floor(bar); if (n - o.cut >= (F && F.e > .74 ? 4 : 8) || n < o.cut) { o.cut = n; o.shot = (o.shot + 1 + (n >> 2) % 3) % SHOT.length; } } lastB = bar;
  };
  /* the camera keeps her in the frame whatever the worm does */
  const SHOT = [{ d: 15, h: 3.6, s: 0, y: 0, p: .17, f: 62 }, { d: 27, h: 6, s: 7, y: .13, p: .14, f: 55 }, { d: 11.5, h: 3, s: -3, y: -.10, p: .19, f: 70 }, { d: 27, h: 4.6, s: 0, y: 0, p: .19, f: 48 }, { d: 38, h: 9, s: -9, y: -.09, p: .13, f: 50 }, { d: 18, h: 3.8, s: 5, y: .15, p: .17, f: 60 }];
  o.view = (dt, t, bar) => {
    const q = SHOT[o.shot], por = camera.aspect < 1, b = riderBase.p, sy = Math.atan2(U.uSun.value.x, U.uSun.value.z), y = sy + q.y * (por ? .3 : 1) + .05 * Math.sin(t * .23), sway = Math.sin(t * .31) * 1.6, s = (q.s + sway) * (por ? .4 : 1), d = q.d * (por ? 1.25 : 1), P = cam.p;
    P.x = b.x - Math.sin(y) * d + Math.cos(sy) * s; P.z = b.z - Math.cos(y) * d - Math.sin(sy) * s; let h = Math.max(b.y + q.h, dune(P.x, P.z) + 3); for (let i = 2; i < worm.n; i += 2) { const l = hyp(worm.p[i * 3] - P.x, worm.p[i * 3 + 2] - P.z); if (l < 9) h = Math.max(h, worm.p[i * 3 + 1] + 6 * smooth(9, 3, l) - 30 * smooth(3, 12, l)); } for (const r of near) if (hyp(r.x - P.x, r.z - P.z) < r.s * 1.5 + 2) h = Math.max(h, dune(r.x, r.z) + r.h * 1.1);
    P.y = o.lastShot !== o.shot || Math.abs(P.y - h) > 14 ? h : damp(P.y, h, 7, dt); if (P.y < dune(P.x, P.z) + 2) P.y = dune(P.x, P.z) + 2; if (o.lastShot !== o.shot) { o.lastShot = o.shot; cam.fov = q.f + (por ? 18 : 0); }
    cam.look.set(P.x + Math.sin(y) * 100, P.y + Math.tan(q.p) * 100, P.z + Math.cos(y) * 100); cam.roll = damp(cam.roll, .02 * Math.sin(t * .4), 3, dt); return q.f + (por ? 18 : 0) + (run.nos || 0) * 6;
  };
  let shownAt = -1; o.hud = () => { const n = performance.now(); if (n - idle > 3200 && !$('rbar').className && !o.paused) $('rbar').className = 'idle'; if (n - shownAt > 250 && !o.drag) { shownAt = n; $('rseek').value = now() / dur() * 1000; } };
  o.key = e => { if (e.target.tagName === 'INPUT' && e.target.type === 'range' && e.code.startsWith('Arrow')) return true; const c = e.code; if (['Space', 'KeyP', 'KeyK'].includes(c)) { if (e.target.tagName === 'BUTTON' && c === 'Space') return true; e.preventDefault(); if (!e.repeat) toggle(); } else if (c === 'ArrowRight' || c === 'KeyN') { e.preventDefault(); if (!e.repeat) next(1); } else if (c === 'ArrowLeft') { e.preventDefault(); if (!e.repeat) next(-1); } else if (c === 'KeyL') show($('rave').hidden); else if (c === 'Escape') { if (!$('rave').hidden) show(false); else leave(); } else return false; wake(); return true; };
  o.wire = () => {
    $('raveB').onclick = $('raveB2').onclick = () => { if (mode === 'end') { mode = 'title'; titleT = 0; clock0 = performance.now(); $('end').hidden = true; } audio(); show(true); $('rgo').focus({ focusVisible: false }); }; $('rback').onclick = () => show(false); $('rgo').onclick = () => o.on ? show(false) : play(o.want); $('files').onchange = e => { add(e.target.files); e.target.value = ''; }; $('rplay').onclick = toggle; $('rnext').onclick = () => next(1); $('rprev').onclick = () => now() > 4 ? seek(0) : next(-1); $('rlist').onclick = () => show(true); $('rexit').onclick = leave;
    $('rseek').oninput = () => { o.drag = true; wake(); }; $('rseek').onchange = e => { o.drag = false; seek(e.target.value / 1000 * dur()); }; for (const ev of ['pointermove', 'pointerdown']) addEventListener(ev, () => { if (o.on) wake(); });
    const has_ = e => [...(e.dataTransfer?.types || [])].includes('Files'); addEventListener('dragover', e => { if (!has_(e)) return; e.preventDefault(); if (mode === 'title' || o.on) $('rave').classList.add('drop'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) $('rave').classList.remove('drop'); }); addEventListener('drop', e => { if (!has_(e)) return; e.preventDefault(); $('rave').classList.remove('drop'); if (mode === 'title' || o.on) { show(true); add(e.dataTransfer.files); } }); draw();
  };
  Object.assign(o, { add, play, seek, next, show, leave, now, get an() { return an; } }); return o;
})();

function songBar() {
  if (dev.bar !== null) return dev.bar;
  if (rave.guest) return rave.bar();
  if (mode === 'title' || mode === 'select') return 5 + (performance.now() - clock0) / 1000 / BAR % 8;
  if (track) { const b = (actx.currentTime - (actx.outputLatency || actx.baseLatency || 0) - track.t0) / BAR; return mode === 'intro' ? b : Math.max(0, b); }
  return (performance.now() - clock0) / 1000 / BAR;
}
const NAMES = ['ASIL', 'SOLA YAT', 'SAĞA YAT', 'ÇÖK'];
let popA = null; function pop(t, hot) { const e = $('pop'); e.textContent = t;  popA?.cancel(); popA = e.animate([{ opacity: 0, fontStretch: '60%' }, { opacity: 1, fontStretch: '150%', offset: .18 }, { opacity: 1, fontStretch: '140%', offset: .6 }, { opacity: 0, fontStretch: '140%' }], { duration: 850, easing: 'cubic-bezier(.2,.9,.2,1)' }); }
function flash(t) { const e = $('flash'); e.textContent = t; e.style.fontSize = Math.min(23, 86 / t.length) + 'vw'; e.animate([{ opacity: 1, fontStretch: '50%' }, { opacity: .9, fontStretch: '150%', offset: .4 }, { opacity: 0, fontStretch: '150%' }], { duration: 1100, easing: 'cubic-bezier(.1,.9,.2,1)' }); }
const mult = () => 1 + Math.min(8, Math.floor(run.combo / 3));
const shock = (x, z, k) => U.uShock.value.set(x, z, k, U.uTime.value);
function breakCombo(txt) { if (run.combo > 2 && txt) pop(txt); run.combo = 0; run.wob = 1; }

function doPose(i) {
  if (mode !== 'play' && !auto) return; const b = songBar() * 4, off = Math.abs(b - Math.round(b)) * BEAT, good = off < .115;
  if (good && Math.round(b) === run.lastBeat) return;   // one pose per beat
  run.pose = i; run.poseT = BEAT * 1.75;
  if (good) {
    run.lastBeat = Math.round(b); const same = run.last === i; run.combo += same ? .5 : 1; run.amp = Math.min(1, run.amp + (same ? .03 : .07)); run.best = Math.max(run.best, mult());
    run.score += (same ? 60 : 150) * mult() * (run.air ? 2 : 1); run.boost = Math.min(1.4, run.boost + (i === 0 ? .75 : .4)); shock(run.x, run.z, .8);
    if (mode === 'play') { pop(NAMES[i] + (run.air ? ' HAVADA' : ''), off < .05); track?.pose(i, true); }
  } else { if (mode === 'play') { pop('KAÇTI'); track?.pose(i, false); } breakCombo(); }
  run.last = i;
  if (good && (i === 1 || i === 2)) run.snap = i === 1 ? 1 : -1;   // an on-beat lean is also a sharp turn
}

/* autopilot: title screen and dev runs */
// rave: nothing to hit and nothing to steer for. the line is drawn, not driven: wide drifts, left and right, changing sides on a bar line; the body is laid along that line and swings out behind
const GL = { ph: 0, w: 0, amp: 0, last: -9, hop: 0, live: false };
function glide(dt, bar) {
  const r = run, e = rave.feel?.e ?? .8, rate = rave.barRate || .5, per = e > .62 ? 1 : 2, b = bar * 4;
  if (!GL.live) { GL.live = true; GL.ph = 0; GL.w = Math.PI * rate / per; GL.last = bar; GL.amp = 0; GL.hop = 0; GL.z = r.z; }
  GL.w = damp(GL.w, Math.PI * rate / per, 1.2, dt); GL.amp = damp(GL.amp, .72 + .28 * e, .8, dt); r.boost = Math.max(0, r.boost - dt * .5);
  const off = wrapA((GL.ph - Math.PI * bar / per) * 2) / 2; GL.ph += (GL.w - clamp(off * 1.1, -.5, .5) * GL.w * .8) * dt;   // eased onto the bar line
  const V = 36 + 7 * e + r.boost * 7, X = 7.6 * GL.amp, n0 = Math.floor(bar), z0 = r.z; r.z -= V * dt; const k = GL.w / V;
  const at = q => X * Math.sin(q), dir = q => Math.atan2(X * k * Math.cos(q), 1), hold = q => { const s = Math.sin(q); return s / Math.sqrt(.30 + .70 * s * s); };   // hold: goes to full lock early and stays there
  const D = (.62 + .20 * e) * GL.amp, x0 = r.x; r.x = damp(r.x, at(GL.ph), 14, dt); const slip = D * hold(GL.ph);
  r.y = dune(r.x, r.z); if (GL.hop > 0) { GL.hop = Math.max(0, GL.hop - dt * rate); const u = 1 - GL.hop; r.y += 34 * u * (1 - u); if (!GL.hop) { burst(r.x, r.z, 170, 15, 4); shock(r.x, r.z, 1.6); r.shake = .8; } }   // a leap that takes exactly one bar
  r.air = GL.hop > 0; r.airT = r.air ? 1 - GL.hop : 0; r.vx = (r.x - x0) / Math.max(dt, .004); r.vz = -V; r.vy = 0; r.speed = V;
  const yaw = Math.PI - dir(GL.ph) + slip; r.yaw += wrapA(yaw - r.yaw) * (1 - Math.exp(-16 * dt)); r.slip = clamp(slip * 1.0, -.9, .9); r.st = clamp(-Math.cos(GL.ph) * .5, -1, 1);
  const g = dune(r.x, r.z), d0 = Math.floor(liftD / LS); liftD += V * dt; const lv = r.y - g; for (let q = d0; q <= Math.floor(liftD / LS); q++) lift[(q % 512 + 512) % 512] = lv;
  const p = worm.p, L = worm.NL; p[0] = r.x; p[2] = r.z; for (let i = 1, a = 3; i < worm.n; i++, a += 3) { const s = i * L, q = GL.ph - s * k, th = -dir(q) + D * hold(GL.ph - s * k * 1.9) * Math.exp(-s / 19) + (s > 30 ? (s - 30) * .006 * Math.sin(GL.ph * 2 - s * .11) : 0); const j = 1 - Math.exp(-(26 - Math.min(18, i * .8)) * dt), tx = p[a - 3] + Math.sin(th) * L, tz = p[a - 1] + Math.cos(th) * L; let dx = lerp(p[a] + r.vx * dt * .2, tx, j) - p[a - 3], dz = lerp(p[a + 2] - V * dt, tz, j) - p[a - 1]; const l = hyp(dx, dz) || 1; p[a] = p[a - 3] + dx / l * L; p[a + 2] = p[a - 1] + dz / l * L; }
  prev.set(p);
  if (n0 !== Math.floor(GL.last)) { if (n0 % 4 === 2) startSpin(slip > 0 ? 1 : -1); else if (R() < .55) doPose(slip > 0 ? 1 : 2); } GL.last = bar;
  r.drift = damp(r.drift, r.air ? 0 : smooth(.12, .5, Math.abs(slip)), 8, dt); r.amp = 1; r.hook = r.cand = null; r.dive = r.charge = r.snap = 0;
  if (r.poseT > 0) { r.poseT -= dt; if (r.poseT <= 0) r.pose = -1; }
  r.shake = CALM ? 0 : Math.max(0, r.shake - dt * 1.8); r.bank = damp(r.bank, r.slip * .36, 5, dt); r.wob = 0; leanStep(dt); r.rear = damp(r.rear, r.pose === 0 ? 1 : 0, 7, dt);
  r.hitT = 0; r.waveT += dt; r.mute = Math.max(0, r.mute - dt); placeWorld(r.gate, r.z); r.zone = zoneAt(-r.z);
}
// the turn: one arm goes over the head, the rider goes round under it, legs crossing, the other arm out low; three beats, and home on the beat
function startSpin(d) { const r = run; if (r.spin || r.hook || r.dive > .2) return; r.spin = { t: 0, d, T: 3 * (rave.on ? 1 / (4 * (rave.barRate || .5)) : BEAT) }; r.pose = -1; r.poseT = 0; }
function spinStep(dt) { const r = run, s = r.spin; r.taut = damp(r.taut || 0, s ? 1 : 0, s ? 9 : 5, dt); r.twang = s ? 0 : (r.twang ?? 9) + dt; if (!s) return; s.t += dt / s.T; if (s.t >= 1) { r.spin = null; r.turn = 0; r.twang = 0; if (mode === 'play') { pop('360°', true); r.combo += 1; r.score += 400 * mult(); } return; } const u = smooth(.16, .84, s.t); r.turn = -s.d * u * 2 * Math.PI; }
function leanStep(dt) { const r = run, lt = r.spin ? 0 : r.pose === 1 ? 1 : r.pose === 2 ? -1 : r.pose >= 0 ? 0 : r.hook && r.pull ? r.pull * .95 : clamp(r.st * .58 - r.slip * .62, -1, 1); for (let q = 0; q < 3; q++) { r.leanV += ((lt - r.lean) * 95 - r.leanV * 13) * dt / 3; r.lean += r.leanV * dt / 3; } }   // springy: overshoots, then settles
function pilot(dt, bar) {
  const g = course[run.gate], tz = run.z - 42 - run.speed * .22, want = Math.atan2(laneX(tz) - run.x, tz - run.z), e = wrapA(want - Math.atan2(run.vx, run.vz)), eh = wrapA(want - run.yaw);
  const b = bar * 4, near = hyp(g.x - run.x, g.z - run.z);
  if (Math.floor(b / 2) !== pilot.b && b % 1 < .1) { pilot.b = Math.floor(b / 2); if (R() < .6) doPose(eh > .1 ? 1 : eh < -.1 ? 2 : R() < .5 ? 0 : 3); }
  if (near > 120 && near < 150 && g.type !== 'air' && R() < .1) pilot.dive = .7; pilot.dive = (pilot.dive || 0) - dt;
  const hk = run.hook ? run.swing < 1.6 && (Math.abs(e) > .1 || run.swing < .3) : !!run.cand && Math.abs(e) > (zoneAt(-run.z) === 2 ? .12 : .4); const nos = rave.on ? rave.go > 0 : run.nosOn ? run.amp > .02 : run.amp > .92 && run.speed > 20;
  return { nos, hk, st: clamp((Math.abs(e) > .16 ? eh + e * .6 : e * 2.5) * 2, -1, 1), w: 1, dive: pilot.dive > 0, dr: Math.abs(e) > .3 };
}

function sim(dt, bar) {
  if (rave.on) { spinStep(dt); return glide(dt, bar); } GL.live = false; spinStep(dt);
  const r = run; let st, w, dive, dr, hk, nos;
  if (r.gate === 0 && bar < 1) r.spinAt = -9; if (auto) ({ st, w, dive, dr, hk, nos } = pilot(dt, bar));
  else { st = (keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0) - touch.x; w = keys.KeyW || touch.on ? 1 : 0; dive = keys.KeyS; dr = keys.Space; hk = keys.KeyE; nos = keys.ShiftLeft || keys.ShiftRight || keys.KeyQ; }
  hooks(dt, hk); nitro(nos, dt);
  st = clamp(st, -1, 1); r.st = damp(r.st || 0, st, 9, dt);
  const n = Math.max(1, Math.ceil(dt * 100)), h = dt / n;
  for (let q = 0; q < n; q++) {
    const fx = Math.sin(r.yaw), fz = Math.cos(r.yaw), sx = fz, sz = -fx;
    let vf = r.vx * fx + r.vz * fz, vs = r.vx * sx + r.vz * sz;
    r.boost = Math.max(0, r.boost - h * .55);
    const top = (w || r.nosOn ? 47 : 31) * (rave.on ? .80 : 1) + r.boost * (rave.on ? 11 : 17) + (r.nos || 0) * 27 + (r.dive > .5 ? 3 : 0);
    vf += (top - vf) * (vf > top ? .9 : 1.0 + 2 * (r.nos || 0)) * h * (r.air ? .25 : 1);
    r.yaw += r.st * (dr ? 2.0 : 1.12) * (r.air ? .7 : 1) * h + r.snap * 1.5 * h; r.snap *= Math.exp(-3.5 * h);
    const grip = r.air ? .15 : dr ? rave.on ? .62 : .85 : 3.6, loss = Math.abs(vs); vs *= Math.exp(-grip * h); vf = Math.sign(vf) * Math.sqrt(vf * vf + (loss * loss - vs * vs) * (dr ? .8 : .92));  // grip turns sideways energy into forward speed, never more than there was
    r.vx = fx * vf + sx * vs; r.vz = fz * vf + sz * vs; r.x += r.vx * h; r.z += r.vz * h; r.slip = Math.atan2(vs, Math.max(4, vf)); r.speed = hyp(r.vx, r.vz);
    if (r.hook) { const o = r.hook, dx = r.x - o.x, dz = r.z - o.z, d = hyp(dx, dz) || 1; r.L = Math.min(r.L, Math.max(26, d)); if (d > r.L) { const nx = dx / d, nz = dz / d, vr = r.vx * nx + r.vz * nz; r.x = o.x + nx * r.L; r.z = o.z + nz * r.L; if (vr > 0) { const sp = r.speed, tx = r.vx - nx * vr, tz = r.vz - nz * vr, l = hyp(tx, tz) || 1, a0 = Math.atan2(r.vx, r.vz); r.vx = tx / l * sp * (1 + .10 * h); r.vz = tz / l * sp * (1 + .10 * h); const da = wrapA(Math.atan2(r.vx, r.vz) - a0); r.swing += Math.abs(da); r.pull = Math.sign(da); r.yaw += wrapA(Math.atan2(r.vx, r.vz) + da * 6 - r.yaw) * Math.min(1, 5 * h); r.boost = Math.min(1.3, r.boost + h * .75); } } }
    const cz = zone(-r.z, 2); if (cz > .02) { const c = road(r.z), sl = (road(r.z - 1) - road(r.z + 1)) / -2, q = hyp(1, sl), off = (r.x - c) / q, W = 23.5 + 80 * (1 - cz); if (Math.abs(off) > W) { const sd = Math.sign(off), nx = sd / q, nz = -sd * sl / q, vn_ = r.vx * nx + r.vz * nz; r.x -= nx * (Math.abs(off) - W); r.z -= nz * (Math.abs(off) - W); if (vn_ > 0) { r.vx -= nx * vn_ * 1.15; r.vz -= nz * vn_ * 1.15; r.yaw += wrapA(Math.atan2(r.vx, r.vz) - r.yaw) * .25; if (vn_ > 17 && r.hitT <= 0) { r.hitT = .6; r.shake = 1.1; r.boost *= .4; breakCombo('DUVAR'); track?.thump(.7); burst(r.x + nx * 3, r.z + nz * 3, 90, 12, 4); } } } }
    // vertical: dunes throw you
    if (rave.on) { r.x = clamp(r.x, -15, 15); r.vx *= Math.abs(r.x) > 14.9 ? .9 : 1; r.y = dune(r.x, r.z); r.vy = 0; r.air = false; r.airT = 0; }
    const g = dune(r.x, r.z), gv = (g - dune(r.x - r.vx * h, r.z - r.vz * h)) / h;
    r.y += r.vy * h; r.vy -= 30 * h;
    if (r.y <= g + (r.air ? 0 : .22)) {
      if (r.air && r.airT > .35) { land(); } r.air = false; r.airT = 0; r.y = g; r.vy = Math.min(22, gv) * (dive ? 0 : 1); if (g < -8 && zone(-r.z, 4) > .5) { r.vy = 27; r.y += .6; r.air = true; r.airT = -9; r.vx *= .62; r.vz *= .62; r.shake = 1.3; r.boost = 0; breakCombo('UÇURUM'); track?.thump(1); burst(r.x, r.z, 220, 24, 5); }
    } else { r.air = true; r.airT += h; }
    if (dive && !r.air && !(zone(-r.z, 3) > .5 && r.dive > .4)) { r.dive = Math.min(1, r.dive + h * 5); r.charge = Math.min(1, r.charge + h * 1.15); }
    else { if (r.charge > .18 && !r.air) { r.vy = Math.max(r.vy, 0) + 9 + r.charge * 15; r.y += .3; r.air = true; r.boost = Math.min(1.4, r.boost + r.charge * .5); burst(r.x, r.z, 160, 13 + r.charge * 9, 4); shock(r.x, r.z, 1); r.shake = 1; track?.thump(.7); } r.charge = 0; r.dive = Math.max(0, r.dive - h * 6); }
    // record how high the head was here; the body follows the same arc
    const d0 = Math.floor(liftD / LS); liftD += r.speed * h; const lv = r.y - g - r.dive * 2.35; for (let k = d0; k <= Math.floor(liftD / LS); k++) lift[(k % 512 + 512) % 512] = lv;
    // body: pulled by the head, thrown outward by its own mass
    const p = worm.p, L = worm.NL; p[0] = r.x; p[2] = r.z;
    for (let i = 1, a = 3; i < worm.n; i++, a += 3) {
      const ox = p[a], oz = p[a + 2]; let dx = p[a - 3] - ox, dz = p[a - 1] - oz, l = hyp(dx, dz) || 1; dx /= l; dz /= l;
      let ux = (ox - prev[a]) , uz = (oz - prev[a + 2]); const al = ux * dx + uz * dz, k = Math.exp(-2.1 * h); ux = (ux - dx * al) * k; uz = (uz - dz * al) * k; prev[a] = ox; prev[a + 2] = oz;
      let nx = ox + ux, nz = oz + uz;
      if (i > 1) { let bx = p[a - 3] - p[a - 6], bz = p[a - 1] - p[a - 4]; const bl = hyp(bx, bz) || 1; nx += (p[a - 3] + bx / bl * L - nx) * 3.5 * h; nz += (p[a - 1] + bz / bl * L - nz) * 3.5 * h; }
      dx = nx - p[a - 3]; dz = nz - p[a - 1]; l = hyp(dx, dz) || 1; p[a] = p[a - 3] + dx / l * L; p[a + 2] = p[a - 1] + dz / l * L;
    }
  }
  const slipA = Math.abs(r.slip), dk = !r.air && dr && r.speed > 20 ? smooth(.12, .5, slipA) : 0; r.drift = damp(r.drift, dk, 8, dt);
  if (dk > .15) { r.driftS += dt; if (r.driftS > .8 && !r.spin && r.pose < 0 && (r.spinAt ?? -9) < bar - 2 && bar * 4 % 1 < .12) { r.spinAt = bar; startSpin(r.slip > 0 ? 1 : -1); } r.amp = Math.min(1, r.amp + dk * dt * .13); r.score += dk * r.speed * dt * 5 * mult(); r.boost = Math.min(1.2, r.boost + dk * dt * .3); }
  else if (r.driftS > 0 && !dr) { if (r.driftS > .9) { r.combo += Math.min(3, r.driftS); r.score += r.driftS * 120 * mult(); r.boost = Math.min(1.4, r.boost + .5); if (mode === 'play') pop('DRIFT ' + r.driftS.toFixed(1) + ' sn', r.driftS > 2); } r.driftS = 0; }
  if (r.poseT > 0) { r.poseT -= dt; if (r.poseT <= 0) r.pose = -1; }
  r.wob = Math.max(0, r.wob - dt * 1.4); r.shake = CALM ? 0 : Math.max(0, r.shake - dt * 1.8); r.bank = damp(r.bank, -r.st * .24 + clamp(r.slip, -1, 1) * .34, 6, dt);
  leanStep(dt);
  r.rear = damp(r.rear, r.pose === 0 ? 1 : 0, 7, dt);

  // gates
  const g = course[r.gate], c = Math.cos(g.yaw), s = Math.sin(g.yaw), rx = r.x - g.x, rz = r.z - g.z, along = rx * s + rz * c, across = rx * c - rz * s;
  if (!rave.on && along > 0 && !(r.gate === GATES - 1 && r.last)) { if (r.gate === GATES - 1) r.last = 1;
    if (Math.abs(across) < g.half - 1 && (g.type !== 'air' || r.air)) { r.passed++; r.amp = Math.min(1, r.amp + .08); r.combo += 1; r.score += 300 * mult(); r.boost = Math.min(1.4, r.boost + .6); shock(g.x, g.z, 1.6); r.shake = Math.max(r.shake, .4); if (mode === 'play') { pop({ tower: 'KULE', bone: 'KEMİK KAPI', hang: 'ASMA KULE', ring: 'HALKA', air: 'HAVADA HALKA', mono: 'KARA KAPI' }[g.type]); track?.gate(r.passed); } }
    else if (mode === 'play') breakCombo('KAPI KAÇTI');
    r.gate = Math.min(GATES - 1, r.gate + 1); placeWorld(r.gate, r.z);
  }
  if (r.hitT > 0) r.hitT -= dt; else {
    let hx, hz, rad = 0; for (const o of near) { if (hyp(o.x - r.x, o.z - r.z) < o.s * .85 + 2.6 && r.y - dune(o.x, o.z) < o.h * .8) { hx = o.x; hz = o.z; rad = 1; } }
    if (Math.abs(along) < 4 && Math.abs(Math.abs(across) - g.half - 1) < 4 && g.type !== 'hang' && !(g.type === 'air')) { hx = g.x + Math.sign(across) * (g.half + 1) * c; hz = g.z - Math.sign(across) * (g.half + 1) * s; rad = 1; }
    if (rad) { const dx = r.x - hx, dz = r.z - hz, l = hyp(dx, dz) || 1; const nx = dx / l, nz = dz / l; let tx = -nz, tz = nx; if (tx * r.vx + tz * r.vz < 0) { tx = -tx; tz = -tz; }
      const v = Math.max(20, r.speed * .62); r.vx = tx * v + nx * 9; r.vz = tz * v + nz * 9; r.yaw += wrapA(Math.atan2(r.vx, r.vz) - r.yaw) * .8; r.boost *= .3; r.hitT = .5; r.shake = 1.3; breakCombo('ÇARPTIN'); burst(r.x, r.z, 130, 14, 4); track?.thump(.8); }
  }
  placeWorld(r.gate, r.z); r.mute = Math.max(0, r.mute - dt); r.hintT -= dt; r.waveT += dt; const zi = zoneAt(-r.z); if (zi !== r.zone) { r.zone = zi; if (mode === 'play') flash(ZN[zi]); }
  if (!rave.on) orbStep(dt); if (r.amp > .5 && -r.z > 420) hint('wave', coarse ? 'NOS düğmesini basılı tut: uç' : 'SHIFT basılı: NOS yak, uç');
}
const hint = (k, t) => { if (run.seen[k] || auto) return; run.seen[k] = 1; run.hint = t; run.hintT = 4.5; };

/* ── the rope: throw a fork at a post, hang on, come out faster ── */
function hooks(dt, want) {
  const r = run, fx = Math.sin(r.yaw), fz = Math.cos(r.yaw); let best = null, bd = 1e9;
  for (const p of posts) { if (p.z > r.z + 60) continue; if (p.z < r.z - 130) break; const dx = p.x - r.x, dz = p.z - r.z, d = hyp(dx, dz), f = (dx * fx + dz * fz) / d; if (d > 112 || d < 20 || f < -.1) continue; const k = d * (1.6 - f); if (k < bd) { bd = k; best = p; } }
  r.cand = best; if (best) hint('hook', coarse ? 'Halat düğmesini basılı tut: direğe asılıp savrul' : 'E basılı: direğe halat at, savrul');
  if (r.hook) {
    r.hookT += dt; const p = r.hook, back = ((p.x - r.x) * fx + (p.z - r.z) * fz);
    if (!want || r.swing > 3.6 || (back < -95)) { if (r.swing > .35) { const deg = Math.round(r.swing * 57.3); r.score += deg * 8 * mult(); r.combo += Math.min(3, 1 + r.swing); r.amp = Math.min(1, r.amp + r.swing * .12); r.boost = Math.min(1.4, r.boost + r.swing * .5); if (mode === 'play') { pop('SAVRUL ' + deg + '°', deg > 80); track?.whip(); } shock(r.x, r.z, 1); } r.hook = null; r.pull = 0; r.lock = want; }
  } else if (want && best && !r.lock) { r.hook = best; r.L = hyp(best.x - r.x, best.z - r.z); r.swing = 0; r.hookT = 0; r.pull = 0; track?.hook(); }
  if (!want) r.lock = false;
}
/* ── nitrous ── tubes along the line fill the tank, holding the key burns it */
let jet = null;
function hiss(on) {   // the roar of the burn, on whatever song is playing
  if (!actx) return; const t = actx.currentTime; if (!jet) { const b = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate), d = b.getChannelData(0); let q = 0; for (let i = 0; i < d.length; i++) { q = q * .6 + (R() * 2 - 1) * .4; d[i] = q; } const n = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain(); n.buffer = b; n.loop = true; f.type = 'bandpass'; f.Q.value = .8; f.frequency.value = 500; g.gain.value = 0; n.connect(f).connect(g).connect(actx.destination); n.start(); jet = { f, g }; }
  jet.g.gain.cancelScheduledValues(t); jet.f.frequency.cancelScheduledValues(t); jet.g.gain.setTargetAtTime(on && !muted ? .20 : 0, t, on ? .03 : .12); jet.f.frequency.setTargetAtTime(on ? 1900 : 320, t, on ? .25 : .15);
}
function nitro(want, dt) {
  const r = run, on = want && r.amp > (r.nosOn ? .001 : .05) && !I.on; if (want && !on && !r.nosOn && r.amp <= .05 && mode === 'play' && !r.dry) { pop('NOS BOŞ'); r.dry = 1; } if (!want) r.dry = 0;
  if (on && !r.nosOn) { r.waveT = 0; r.shake = Math.max(r.shake, .8); shock(r.x, r.z, 2.4); waveM.position.set(r.x, r.y + 1, r.z); track?.wave?.(); hiss(true); r.boost = Math.max(r.boost, .9);
    for (let i = 0; i < 160; i++) { const a = R() * 6.283, v = 20 + R() * 30, x = r.x + Math.cos(a) * 6, z = r.z + Math.sin(a) * 6; dust.emit(x, dune(x, z) + .3, z, Math.cos(a) * v + r.vx * .8, 3 + R() * 12, Math.sin(a) * v + r.vz * .8, i % 3 ? .7 + R() * .6 : 1.4 + R(), i % 3 ? .14 + R() * .16 : 3 + R() * 4, i % 3 ? 2 : 0); } }
  if (!on && r.nosOn) hiss(false);
  r.nosOn = on; r.nos = damp(r.nos || 0, on ? 1 : 0, on ? 9 : 3.5, dt);
  if (on) { r.amp = Math.max(0, r.amp - dt * .28); r.boost = Math.max(r.boost, 1.1); r.shake = Math.max(r.shake, .28); r.score += dt * r.speed * 2 * mult(); r.nosT = (r.nosT || 0) + dt;
    for (let i = 0; i < 3; i++) if (R() < dt * 60) { const sd = R() < .5 ? 1 : -1; T1.copy(riderBase.p).addScaledVector(riderBase.s, sd * 2.1).addScaledVector(riderBase.f, -4 - R() * 3); dust.emit(T1.x, T1.y - .4, T1.z, r.vx * .5 + rs() * 4, rs() * 3 + 1, r.vz * .5 + rs() * 4, .35 + R() * .4, .10 + R() * .14, 2); } }
}
const waveM = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ uniforms: Object.assign({ uA: { value: 0 } }, U), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  vertexShader: `varying vec3 n,w;void main(){n=normal;vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}`, fragmentShader: G_COMMON + `varying vec3 n,w;uniform float uA;void main(){float f=1.-abs(dot(normalize(n),normalize(cameraPosition-w)));float g=pow(f,3.)*(.6+.4*sin(w.y*2.2-uTime*40.));gl_FragColor=vec4(clamp((uGlow*1.8+.55)*g*uA,0.,12.),1.);}` })); waveM.frustumCulled = false; waveM.renderOrder = 7; scene.add(waveM);
/* ── the tubes: a cage of dark metal around a column of blue fire ── */
const orbs = []; for (let i = 0; i < GATES - 1; i++) { const a = course[i], b = course[i + 1], from = a.u + 34, to = b.u - 24; if (i % 4 === 3 && a.type !== 'air') continue; const wv = i % 3 === 1 ? 9 : 0; for (let u = from, k = 0; u < to; u += 9.5, k++) { const z = -u, q = pit(u), arc = b.type === 'air' && q > 34 && q < 104, x = laneX(z) + wv * Math.sin((u - from) / (to - from) * Math.PI * 2), tt = (q - 38) / 58; orbs.push({ x, z, y: arc ? Math.max(0, dune(x, -(u - q + 36))) + 1.5 + 19 * tt - 15 * tt * tt : dune(x, z) + 2.2, arc }); } }
orbs.sort((a, b) => b.z - a.z); for (const o of orbs) { o.hx = o.x; o.hy = o.y; o.hz = o.z; o.m = 0; } const orbGot = new Uint8Array(orbs.length); let orbAt = 0; const OM = 110;
orbs.forEach((o, i) => { const n = orbs[i + 1]; o.big = !n || o.hz - n.hz > 20; });   // the last of every line is a full bottle
const TUBE = `attribute float aP; varying vec3 vO,vN,vW; varying float vP;`, tubeGeo = (() => { const g = [], put = (q, p) => { q = q.index ? q.toNonIndexed() : q; q.deleteAttribute('uv'); q.setAttribute('aP', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count).fill(p), 1)); g.push(q); };
  put(new THREE.CylinderGeometry(.27, .27, 1.30, 14, 1, true), 0); for (const s of [1, -1]) { put(new THREE.LatheGeometry([[0, .30], [.16, .30], [.18, .22], [.33, .16], [.36, .06], [.36, -.10], [.27, -.12]].map(q => new THREE.Vector2(q[0], q[1])), 14).scale(1, s, 1).translate(0, s * .72, 0), 1); put(new THREE.TorusGeometry(.37, .035, 5, 18).rotateX(Math.PI / 2).translate(0, s * .36, 0), 1); }
  put(new THREE.CylinderGeometry(.07, .10, .22, 8).translate(0, 1.10, 0), 1); put(new THREE.BoxGeometry(.34, .06, .08).translate(.08, 1.18, 0), 1); for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + .4; put(new THREE.CylinderGeometry(.028, .028, 1.3, 5).translate(Math.cos(a) * .36, 0, Math.sin(a) * .36), 1); } return mergeGeometries(g); })();
const tubeMat = lev => new THREE.ShaderMaterial({ uniforms: Object.assign({ uLev: { value: lev } }, U), side: THREE.DoubleSide,
  vertexShader: TUBE + `void main(){ vO=position; vP=aP; mat4 m=modelMatrix;
  #ifdef USE_INSTANCING
  m=m*instanceMatrix;
  #endif
  vec4 q=m*vec4(position,1.); vW=q.xyz; vN=normalize(mat3(m)*normal); gl_Position=projectionMatrix*viewMatrix*q; }`,
  fragmentShader: G_COMMON + `varying vec3 vO,vN,vW; varying float vP; uniform float uLev; void main(){ vec3 V=normalize(cameraPosition-vW), N=normalize(vN); if(dot(N,V)<0.) N=-N; float f=1.-max(dot(N,V),0.); vec3 c;
    if(vP<.5){ float a=atan(vO.z,vO.x), n=fbm(vec2(a*1.3+vO.y*2.,vO.y*3.-uTime*3.2)), l=smoothstep(.02,-.02,vO.y-(uLev*1.3-.65)); float arc=pow(1.-abs(fbm(vec2(a*.8+uTime*1.7,vO.y*2.2-uTime*2.4))*2.-1.),12.); c=mix(vec3(.02,.04,.09),vec3(.06,.42,1.7)*(.7+1.9*n)+vec3(.8,1.6,2.6)*arc*1.6,l)*(1.+uKick*.7)+vec3(.2,.5,1.)*f*f*.6; }
    else { vec3 L=uSunC*uLight; float k=max(dot(N,uSun),0.); c=vec3(.05,.052,.06)*(uHor+uZen+L*k*2.2)+L*pow(max(dot(N,normalize(uSun+V)),0.),40.)*1.4+mix(uHor,vec3(.15,.5,1.5),.6)*f*f*.55+vec3(.05,.3,1.1)*smoothstep(.8,.3,abs(vO.y))*.25; }
    gl_FragColor=vec4(clamp(fogged(c,vW),0.,30.),1.); }` });
// what you pick up: a storm of sand shut in a glass ball, inside two steel rings turning against each other. aP: 0 glass, 1 steel, 2 brass, 3 light; aT: which ring it rides on
const coreGeo = (() => {
  const P = [], put = (g, part, ring, flat) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); if (flat) g.computeVertexNormals(); const n = g.attributes.position.count; g.setAttribute('aP', new THREE.BufferAttribute(new Float32Array(n * 2).map((_, i) => i % 2 ? ring : part), 2)); P.push(g); };
  const lathe = (q, n) => new THREE.LatheGeometry(q.map(p => new THREE.Vector2(p[0], p[1])), n);
  [[.60, 1], [.77, 2]].forEach(([r, k]) => { const lay = g => k === 1 ? g.rotateZ(Math.PI / 2) : g.rotateX(Math.PI / 2);
    put(lay(lathe([[r, -.062], [r + .050, -.040], [r + .050, .040], [r, .062], [r - .012, 0], [r, -.062]], 40)), 1, k); put(lay(lathe([[r + .054, -.017], [r + .054, .017]], 40)), 3, k); put(lay(lathe([[r - .016, .012], [r - .016, -.012]], 40)), 3, k);
    for (let i = 0; i < 4; i++) put(lay(new THREE.CylinderGeometry(.046, .046, .155, 6).translate(r + .022, 0, 0).rotateY(i / 4 * 6.2832 + .785)), 2, k, true); });
  for (const e of [1, -1]) { put(lathe([[.20, .455], [.17, .53], [.075, .555], [.055, .60], [0, .60]].map(p => [p[0], p[1] * e]), 14), 2, 0); put(lathe([[.205, .450], [.215, .435]].map(p => [p[0], p[1] * e]), 18), 3, 0); }
  put(new THREE.SphereGeometry(.50, 22, 14), 0, 0); return mergeGeometries(P); })();
const coreMat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, side: THREE.DoubleSide,
  vertexShader: `uniform float uTime,uKick; attribute vec2 aP; varying vec3 vO,vN,vW,vC; varying float vP,vS,vD; vec2 tn(vec2 v,float a){ float c=cos(a),s=sin(a); return vec2(v.x*c-v.y*s,v.x*s+v.y*c); }
  void main(){ vP=aP.x; mat4 m=modelMatrix*instanceMatrix; vS=fract(m[3].x*.37+m[3].z*.11); vec3 p=position,n=normal; float t=uTime+vS*20.; if(aP.y>.5&&aP.y<1.5){ p.yz=tn(p.yz,t*1.9); n.yz=tn(n.yz,t*1.9); } else if(aP.y>1.5){ p.xy=tn(p.xy,.5-t*1.3); n.xy=tn(n.xy,.5-t*1.3); p.yz=tn(p.yz,.35); n.yz=tn(n.yz,.35); } if(aP.y>.5) p*=1.+uKick*.05;
    vO=p; vec4 q=m*vec4(p,1.); vW=q.xyz; vC=(cameraPosition-m[3].xyz)*mat3(m)/dot(m[0].xyz,m[0].xyz); vN=normalize(mat3(m)*n); vec4 v=viewMatrix*q; vD=-v.z; gl_Position=projectionMatrix*v; }`,
  fragmentShader: G_COMMON + `varying vec3 vO,vN,vW,vC; varying float vP,vS,vD; vec2 ro(vec2 v,float a){ float c=cos(a),s=sin(a); return vec2(v.x*c-v.y*s,v.x*s+v.y*c); }
  void main(){ vec3 N=normalize(vN),V=normalize(cameraPosition-vW); if(dot(N,V)<0.) { if(vP<.5) discard; N=-N; } float f=1.-max(dot(N,V),0.),dl=max(dot(N,uSun),0.),T=uTime+vS*20.,a=1.; vec3 L=uSunC*uLight,amb=(uHor+uZen)*.75+.10,gold=vec3(1.35,.66,.20),blue=vec3(.10,.50,1.9),c,rf=reflect(-V,N),env=mix(vec3(.42,.17,.06)*(amb+L*.35),mix(uHor,uZen,clamp(rf.y,0.,1.)),smoothstep(-.12,.12,rf.y)); float sp=max(dot(N,normalize(uSun+V)),0.);
    if(vP<.5){ vec3 p=vO*2.,d=normalize(vO-vC); float len=max(-2.*dot(p,d),.05),ns=vD<26.?16.:7.,st=len/ns,al=0.,j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5); vec3 cc=vec3(0.);
      for(int i=0;i<16;i++){ if(float(i)>=ns||al>.97) break; vec3 q=p+d*st*(float(i)+j); float r=length(q.xz),y=q.y*.5+.5,R=.08+.60*pow(clamp(y,0.,1.),1.2); vec2 w=ro(q.xz,T*4.5-q.y*4.-r*2.5); float n=vn(w*5.+q.y*2.6)*.65+vn(w*13.-q.y*5.)*.45,k=1.-exp(-(exp(-pow((r-R)/(.07+.12*y),2.))*smoothstep(.40,.70,n)*5.2+exp(-pow((q.y+.84)/.12,2.))*2.4)*st*5.);
        cc+=(1.-al)*(gold*(.16+1.1*smoothstep(.42,.80,n))*(amb*.6+L*(.12+.6*clamp(dot(normalize(vec3(q.x,.25,q.z)),uSun)*.5+.5,0.,1.)))+blue*exp(-r*r*22.)*(.35+uKick))*k+(1.-al)*blue*exp(-r*r*80.)*(1.2+uKick*3.)*st*2.2; al+=(1.-al)*k; }
      float g=pow(sp,90.)*2.4+pow(max(dot(N,normalize(vec3(.3,1.,.2)+V)),0.),40.)*.55; c=cc+vec3(.012,.030,.065)*(1.-al)+env*(.04+.55*f*f*f)+blue*f*f*f*(.45+uKick*.9)+(L+.2)*g; a=clamp(al+.42+f*f+g,0.,1.); }
    else if(vP<2.5){ vec3 b=vP<1.5?vec3(.13,.125,.145):vec3(.80,.50,.20); c=b*(env*1.7+L*dl*1.6+.05)+mix(b,vec3(1.),.25)*L*pow(sp,48.)*3.+env*f*f*f*.6; }
    else c=blue*(1.1+uKick*3.)+vec3(.25,.50,.70)*(.35+uKick);
    gl_FragColor=vec4(clamp(fogged(c,vW),0.,30.),a); }` });
const orbM = new THREE.InstancedMesh(coreGeo, coreMat, OM); orbM.renderOrder = 5; orbM.frustumCulled = false; scene.add(orbM);
// around each tube: a soft light and a few loose sparks, always facing us
const haloM = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `varying vec2 q; varying float vS,vD; void main(){ q=uv-.5; vec3 o=instanceMatrix[3].xyz; float s=length(instanceMatrix[0].xyz); vS=fract(o.x*.37+o.z*.11); vec4 v=viewMatrix*vec4(o,1.); vD=-v.z; v.xy+=q*s*4.6; gl_Position=projectionMatrix*v; }`,
  fragmentShader: G_COMMON + `varying vec2 q; varying float vS,vD; void main(){ float r=length(q)*2.; if(r>1.) discard; float g=exp(-r*r*7.)*.42; 
    vec3 c=vec3(.10,.42,1.5)*g*(.6+uKick*1.2); gl_FragColor=vec4(clamp(c*(1.-r)*1.6*exp(-vD*uFog*.7)*smoothstep(2.,7.,vD),0.,8.),1.); }` }), OM); haloM.frustumCulled = false; haloM.renderOrder = 6; haloM.instanceMatrix = orbM.instanceMatrix; scene.add(haloM);
// two bottles strapped to the saddle show what is left; their nozzles burn when the key is held
const kit = new THREE.Group(), kitMat = tubeMat(.3), flameMat = new THREE.ShaderMaterial({ uniforms: Object.assign({ uN: { value: 0 } }, U), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  vertexShader: `varying vec2 q; varying float vD; void main(){ q=uv; vec4 v=modelViewMatrix*vec4(position,1.); vD=-v.z; gl_Position=projectionMatrix*v; }`, fragmentShader: G_COMMON + `varying vec2 q; varying float vD; uniform float uN; void main(){ float x=abs(q.x-.5)*2., y=1.-q.y; float n=fbm(vec2(q.x*5.,y*3.-uTime*14.)); float w=mix(.55,.16,y)*(1.+.5*(n-.5)); float b=exp(-pow(x/w,2.)*2.2), core=exp(-pow(x/(w*.38),2.)*2.)*smoothstep(.75,.0,y); float dia=pow(.5+.5*cos(y*34.-uTime*9.),3.)*core; float f=b*smoothstep(1.,.25+.5*n,y)*smoothstep(0.,.03,y);
    vec3 c=mix(vec3(.05,.30,1.9),vec3(.45,.10,1.5),smoothstep(.3,1.,y))*f*2.6+vec3(1.4,2.4,3.4)*(core*1.2+dia*1.4); gl_FragColor=vec4(clamp(c*uN*smoothstep(1.5,5.,vD),0.,16.),1.); }` });
kit.matrixAutoUpdate = false; for (const s of [1, -1]) { const b = new THREE.Mesh(tubeGeo, kitMat); b.position.set(s * 1.95, -.62, .2); b.rotation.x = -Math.PI / 2; b.scale.set(.95, 1.15, .95); kit.add(b); for (const a of [0, Math.PI / 2]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1).translate(0, -.5, 0).rotateX(Math.PI / 2).rotateZ(a), flameMat); f.position.set(s * 1.95, -.62, -1.3); f.renderOrder = 7; f.name = 'flame'; f.frustumCulled = false; kit.add(f); } } scene.add(kit);
function kitView() {
  kit.visible = !rave.on && (!I.on || I.m >= 1); if (!kit.visible) return; kit.matrix.copy(M4.makeBasis(riderBase.s, riderBase.up, riderBase.f).setPosition(riderBase.p.x, riderBase.p.y, riderBase.p.z)); kit.matrixWorldNeedsUpdate = true; kitMat.uniforms.uLev.value = damp(kitMat.uniforms.uLev.value, run.amp, 10, .016);
  const n = run.nos || 0; flameMat.uniforms.uN.value = n; for (const f of kit.children) if (f.name) { f.visible = n > .02; f.scale.set(.8 + n * .5, .8 + n * .5, n * (5.2 + R() * 1.6)); }
}
function orbStep(dt) {
  const r = run; while (orbAt < orbs.length && orbs[orbAt].z > r.z + 25) orbAt++; while (orbAt > 0 && orbs[orbAt - 1].z < r.z + 25) orbAt--; let n = 0;
  for (let i = orbAt; i < orbs.length && n < OM && orbs[i].z > r.z - 620; i++) {
    if (orbGot[i]) continue; const o = orbs[i]; if (!o.m && (r.waveT < 1 && hyp(o.x - r.x, o.z - r.z) < 30 + r.waveT * 60 || r.nosOn && hyp(o.x - r.x, o.z - r.z) < 46)) o.m = 1; if (o.m) { const q = 1 - Math.exp(-7 * dt); o.x += (r.x - o.x) * q; o.y += (r.y + 1.5 - o.y) * q; o.z += (r.z - o.z) * q; } const d = hyp(o.x - r.x, o.z - r.z); if (d < 6.2 && Math.abs(o.y - r.y - 1.5) < 7) { orbGot[i] = 1; r.orbs++; r.orbRun = r.orbT > 0 ? r.orbRun + 1 : 0; r.orbT = .9; r.score += 25 * mult(); r.amp = Math.min(1, r.amp + (o.big ? .10 : .020)); r.boost = Math.min(1.2, r.boost + .035); if (mode === 'play') track?.orb(r.orbRun); for (let k = 0; k < (o.big ? 34 : 12); k++) dust.emit(o.x, o.y, o.z, r.vx * .85 + rs() * 13, rs() * 11 + 2, r.vz * .85 + rs() * 13, .35 + R() * .4, .10 + R() * .13, k % 3 ? 1 : 2); continue; }
    const pu = (o.big ? 1.75 : 1.02) * (1 + U.uKick.value * .16); E.set(Math.sin(T * 1.3 + i) * .14, T * .4 + i * .5, .12 + Math.cos(T * 1.1 + i * 1.7) * .14, 'YXZ'); E.order = 'XYZ'; orbM.setMatrixAt(n++, M4.compose(P3.set(o.x, o.y + (o.big ? .9 : .25) + Math.sin(T * 2.4 + i * .6) * .3, o.z), Q.setFromEuler(E), S3.setScalar(pu)));
  } r.orbT = (r.orbT || 0) - dt; orbM.count = haloM.count = n; orbM.instanceMatrix.needsUpdate = true;
}
function land() {
  const r = run, k = clamp(r.airT / 1.6); burst(r.x, r.z, 90 + k * 200, 8 + k * 11, 3.6); shock(r.x, r.z, .6 + k); r.shake = Math.max(r.shake, .4 + k * .8); track?.thump(.35 + k * .4);
  if (r.airT > .8) { r.score += Math.round(r.airT * 200) * mult(); r.combo += 1; r.boost = Math.min(1.4, r.boost + .35); if (mode === 'play') pop('UÇUŞ ' + r.airT.toFixed(1) + ' sn'); }
}

const fr = new Float64Array(12), T1 = new V3(), T2 = new V3(), T3 = new V3(), neck = new V3(), carry = new V3();
function shape(dt, t, bar) {
  const r = run, p = worm.p;
  if (!I.on) for (let i = 0, a = 0; i < worm.n; i++, a += 3) { // sit the spine into the sand, with a slow swimming wave
    const s = i * worm.NL, rv = rave.on, tail = rv ? 1.5 : clamp((worm.len - s) / 40), wave = rv ? (1 + Math.sin(s * .17 - t * 3.4)) * .4 * smooth(12, 34, s) : Math.sin(s * .17 - t * 3.4) * 1.05 * smooth(12, 34, s);
    const y = dune(p[a], p[a + 2]) + liftAt(s) + .95 * tail - .7 * (1 - tail) + wave + r.rear * 3.2 * Math.exp(-s * s / 60); p[a + 1] = i === 0 ? y + .5 : y;
  }
  if (!I.on) for (let k = 0; k < 2; k++) for (let i = 1, a = 4; i < worm.n - 1; i++, a += 3) p[a] = p[a] * .5 + (p[a - 3] + p[a + 3]) * .25;
  worm.open = I.on ? I.open : damp(worm.open, r.rear * .7, 6, dt); worm.scale = I.on ? I.scale : 1; worm.roll = r.bank + Math.sin(t * 31) * .07 * r.wob; worm.breath = .6 + U.uKick.value; worm.phase = t * 6; worm.update(); if (worm.obj.visible) hairs.update();
  worm.frame(9.2, worm.roll * .7, fr); // the saddle plate
  const top = 2.86; T1.set(fr[0] + fr[6] * top, fr[1] + fr[7] * top, fr[2] + fr[8] * top);
  riderBase.up.lerp(T2.set(fr[6], fr[7] + .9, fr[8]).normalize(), 1 - Math.exp(-10 * dt)).normalize(); riderBase.f.set(fr[9], fr[10], fr[11]); riderBase.s.crossVectors(riderBase.up, riderBase.f).normalize(); riderBase.f.crossVectors(riderBase.s, riderBase.up); riderBase.p.copy(T1);
  const L = r.lean; if (I.on && I.m < 1) {
    const m = I.m * I.m * (3 - 2 * I.m); riderBase.up.lerpVectors(YA, riderBase.up, m).normalize(); T2.set(Math.sin(I.face), 0, Math.cos(I.face)); riderBase.f.lerpVectors(T2, riderBase.f, m).normalize();
    riderBase.s.crossVectors(riderBase.up, riderBase.f).normalize(); riderBase.f.crossVectors(riderBase.s, riderBase.up); T1.lerpVectors(I.pos, T1, m); T1.y += Math.sin(m * Math.PI) * 5; riderBase.p.copy(T1);
  } else { const o = clamp(L, -1.1, 1.1); T1.addScaledVector(riderBase.s, o * 1.15).addScaledVector(riderBase.up, -o * o * .22); }   // step out over the flank
  M4.makeBasis(riderBase.s, riderBase.up, riderBase.f).setPosition(T1.x, T1.y, T1.z); rider.matrix.copy(M4).scale(S3.setScalar(2.15)); rider.matrixWorldNeedsUpdate = true;
  let nm = 'ride'; if (I.on && I.m < 1) nm = I.pose; else if (r.spin) nm = 'turn' + (r.spin.t < .24 ? 'A' : r.spin.t < .72 ? 'B' : 'C') + (r.spin.d > 0 ? '' : 'm'); else if (r.pose === 0 || r.pose === 3) nm = 'p' + r.pose; else if (r.dive > .3) nm = 'dive'; else if (r.air && r.airT > .2) nm = 'air'; else if (r.boost > .45 || (!auto && keys.KeyW)) nm = 'fast';
  poseRider(nm, I.on && I.m < 1 ? 0 : L, dt, I.on ? 11 : 15);
  const kb = U.uKick.value; J.hips.position.y = .94 - (r.pose < 0 ? kb * .05 : 0);
  rider.updateMatrixWorld(true); const ws = Math.max(.2, I.on ? (I.m > 0 ? .7 : .28) : 1); carry.set(-r.vx, 0, -r.vz).multiplyScalar(.155 * ws); if (I.on && I.m <= 0) carry.set(-2.3 - Math.sin(t * 1.3) * .7, .2, 1.5 + I.open * 8); carry.y += r.air ? -r.vy * .1 : 1.2; if (r.air) carry.y += 1.5;
  const cp = []; for (const s of ['L', 'R']) { const h = J['hip' + s].matrixWorld.elements, k = J['kn' + s].matrixWorld.elements; T2.set(0, -.44, 0).applyMatrix4(J['kn' + s].matrixWorld); cp.push([h[12], h[13], h[14], k[12], k[13], k[14], legR], [k[12], k[13], k[14], T2.x, T2.y, T2.z, .092]); }
  if (!(I.on && I.m < 1)) { worm.frame(9.2, 0, fr); cp.push([fr[0] - fr[9] * 9, fr[1] - fr[10] * 9, fr[2] - fr[11] * 9, fr[0] + fr[9] * 6, fr[1] + fr[10] * 6, fr[2] + fr[11] * 6, 2.92 / RS]); }
  coat.step(J.hips, carry, dt, t, cp); const sm = J.spine.matrixWorld.elements; T2.set(0, .36, 0).applyMatrix4(J.spine.matrixWorld); T3.set(0, 0, 0).applyMatrix4(J.spine.matrixWorld); const sc = [[T3.x, T3.y, T3.z, T2.x, T2.y, T2.z, .15]]; scarfs[0].step(J.spine, carry, dt, t, sc); scarfs[1].step(J.spine, carry, dt, t + 4, sc); updateForks(dt, L, t);
  if (!I.on) U.uMnd.value.set(p[0] + Math.sin(r.yaw) * 2, p[2] + Math.cos(r.yaw) * 2, r.dive * 2.6);
  U.uHead.value.set(p[0], p[1] + .6, p[2]); worm.frame(0, 0, fr); U.uDir.value.set(fr[9], fr[10] - .10, fr[11]).normalize();

  // dust
  const sp = r.speed / 45, fx = fr[9], fz = fr[11], sx = fz, sz = -fx; if (I.on) { dust.flush(); return; } if (!r.air) {
    const n = Math.round((zone(-r.z, 3) > .5 ? .35 : 1) * dt * (330 + 900 * r.drift + 420 * r.dive) * sp + R() * .9);
    for (let i = 0; i < n; i++) {
      const sd = r.drift > .3 && R() < .75 ? Math.sign(r.slip) : R() < .5 ? 1 : -1, b = 1 + R() * 10, k = 1 + r.drift * 1.3, x = r.x + sx * sd * 3.1 - fx * b, z = r.z + sz * sd * 3.1 - fz * b, y = dune(x, z), gr = R() < .6 ? 1 : 0;
      dust.emit(x, y + .2, z, sx * sd * (4 + R() * 9) * k + r.vx * (gr ? .62 : .95), (2.5 + R() * 6.5) * k * (gr ? 1.25 : .55), sz * sd * (4 + R() * 9) * k + r.vz * (gr ? .62 : .95), gr ? .55 + R() * .8 : 1.1 + R() * 1.5, gr ? .10 + R() * .22 : 2.6 + R() * 3.6 + r.drift * 2.6, gr);
    }
  }
  // a hand and a fork dragged through the sand on hard leans
  const al = Math.abs(r.lean); if (al > .55 && !r.air) { const sd = Math.sign(r.lean), n2 = dt * 260 * al * sp; for (let i = 0; i < n2; i++) { const b = 8 + R() * 3, x = r.x + sx * sd * (4.6 + R()) - fx * b, z = r.z + sz * sd * (4.6 + R()) - fz * b, gr = R() < .7 ? 1 : 0; dust.emit(x, dune(x, z) + .2, z, sx * sd * (2 + R() * 6) + r.vx * .75, 4 + R() * 8, sz * sd * (2 + R() * 6) + r.vz * .75, gr ? .6 + R() * .7 : 1.2 + R(), gr ? .08 + R() * .12 : 1.6 + R() * 2, gr); } }
  // sand pouring off the plates whenever the body leaves the ground
  for (let k = 0; k < 7; k++) { const i = 1 + (R() * 26 | 0), a = i * 3; if (p[a + 1] - dune(p[a], p[a + 2]) > 2.6) pour(p, a, sx, sz, r.vx * .55, r.vz * .55, 1); }
  // wind tearing the tops off the dunes
  for (let k = 0; k < 9; k++) { const a = R() * 6.283, d = 14 + R() * 130, x = r.x + Math.cos(a) * d + r.vx * .8, z = r.z + Math.sin(a) * d + r.vz * .8, h = dune(x, z), cr = 2 * h - dune(x + 5, z + 5) - dune(x - 5, z - 5); if (cr > .9) for (let q = 0; q < 2; q++) dust.emit(x + rs() * 2, h + .4, z + rs() * 2, 9 + R() * 8, 1 + R() * 1.6, 3 + R() * 3, 1.6 + R() * 1.6, 2.5 + R() * 4, 0); }
  if (R() < dt * 90) { const i = 5 + (R() * (worm.n - 8) | 0), a = i * 3, sd = R() < .5 ? 1 : -1; if (liftAt(i * worm.NL) < 1) dust.emit(p[a] + sx * sd * 2.8, dune(p[a], p[a + 2]) + .3, p[a + 2] + sz * sd * 2.8, sx * sd * 5 + r.vx * .1, 1.5, sz * sd * 5 + r.vz * .1, 2, 2.4 + R() * 2, 0); }
  if (zone(-r.z, 3) < .5 && R() < dt * 26) { const a = R() * 6.283, d = 25 + R() * 90, x = r.x + Math.cos(a) * d + r.vx, z = r.z + Math.sin(a) * d + r.vz; dust.emit(x, dune(x, z) + 1, z, 7, .6, 2, 3, 7 + R() * 9, 0); }
  dust.flush();
}

function pour(p, a, sx, sz, vx, vz, S) { const sd = R() < .5 ? 1 : -1, w = 2.7 * S, gr = R() < .72 ? 1 : 0; dust.emit(p[a] + sx * sd * w + rs(), p[a + 1] - .4 * S + rs(), p[a + 2] + sz * sd * w + rs(), vx + sx * sd * 2, -1, vz + sz * sd * 2, gr ? .9 + R() * .5 : 1.3 + R(), gr ? .10 + R() * .2 : 1.6 * S + R() * 2 * S, gr); }

/* ───────────────────────── opening: the call, the leap, the catch ───────────────────────── */
const IB = 8, TAU = [[0, 0], [2.4, .9], [3.2, 1.5], [4.4, 2.1], [6.1, 3.0], [8.5, 5.15], [10.3, 7.36], [IB * BAR, 6 * BAR]], tau = t => { let i = 0; while (i < TAU.length - 2 && TAU[i + 1][0] <= t) i++; const [a, b] = TAU[i], [c, d] = TAU[i + 1]; return lerp(b, d, clamp((t - a) / (c - a))) + Math.max(0, t - IB * BAR); };
const R0 = 125, LEN = 6 * BAR, LW = 47, LH = 21, CUT = [3.0, 5.35, 7.35];
const I = { on: false, m: 1, open: 0, scale: 1, pose: 'stand', face: 0, pos: new V3(), fired: {}, t: 0, rt: 0 };
const HK = [[0, 190], [2.9, 53], [4.5, 25], [5.4, 3], [6.6, -25], [7.5, -48], [8.3, -66], [LEN, -R0]];
function headZ(t) { let i = 0; while (i < HK.length - 2 && HK[i + 1][0] <= t) i++; const a = HK[i], b = HK[i + 1], sl = k => k <= 0 ? -47 : k >= HK.length - 1 ? -30 : (HK[k + 1][1] - HK[k - 1][1]) / (HK[k + 1][0] - HK[k - 1][0]), h = b[0] - a[0], u = clamp((t - a[0]) / h), u2 = u * u, u3 = u2 * u; return R0 + (2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * h * sl(i) + (3 * u2 - 2 * u3) * b[1] + (u3 - u2) * h * sl(i + 1); }
function pathY(z) { const u = Math.abs((z - R0) / LW), arc = dune(0, R0) - 3 + LH * (1 - Math.pow(u, 2.5)), g = dune(0, z); return z < R0 ? Math.max(arc, g + .95) : Math.max(arc, g - 11); }
function introStep(dt, t) {
  I.t = t; const p = worm.p, r = run, hz = headZ(t); I.scale = t < CUT[2] ? 1.75 : 1; const once = (k, at, f) => { if (t >= at && !I.fired[k]) { I.fired[k] = 1; f(); } };
  for (let i = 0, z = hz; i < worm.n; i++) { p[i * 3] = Math.sin(z * .05) * .8 * smooth(0, 20, z); p[i * 3 + 1] = pathY(z); p[i * 3 + 2] = z; const sl = (pathY(z + .6) - pathY(z)) / .6; z += worm.NL / Math.sqrt(1 + Math.min(9, sl * sl)); }
  for (let k = 0; k < 3; k++) for (let i = 1, a = 4; i < worm.n - 1; i++, a += 3) p[a] = p[a] * .5 + (p[a - 3] + p[a + 3]) * .25;
  I.pos.set(0, dune(0, R0), R0); I.m = clamp((t - 6.55) / 1.45); I.open = smooth(2.9, 3.9, t) * smooth(6.6, 5.6, t);
  I.face = Math.PI * smooth(5.25, 5.85, t); I.pose = t < 1.25 ? 'stand' : t < 1.95 ? 'strike' : t < 3.1 ? 'stand' : t < 5.3 ? 'brace' : t < 5.75 ? 'windup' : t < 6.55 ? 'cast' : 'fly';
  forks[1].fly = smooth(5.75, 6.25, t); forks[0].fly = smooth(5.9, 6.4, t);
  const under = p[1] < dune(0, hz) - 2, m = I.m; r.x = 0; r.z = lerp(R0, hz, m); r.y = dune(0, r.z); r.vx = 0; r.vz = -30; r.yaw = Math.PI; r.speed = 30; r.air = false; r.slip = r.lean = r.st = 0;
  U.uMnd.value.set(0, hz, under ? 5.5 * smooth(R0 + 185, R0 + 110, hz) : 0); U.uStorm.value = Math.max(U.uStorm.value, .75 * (1 - m)); U.uFog.value *= 1 + .7 * (1 - m); U.uKick.value = Math.max(U.uKick.value, I.open * (.45 + .4 * Math.sin(t * 40)));
  r.shake = Math.max(r.shake, .42 * smooth(1.8, 3, t) * smooth(6.4, 5, t));
  if (t < 2.6) { const ph = I.rt / BEAT % 1, hit = Math.exp(-ph * 7); U.uKick.value = Math.max(U.uKick.value, hit * .5 * smooth(.2, 1.4, t)); if (ph < .2) for (let k = 0; k < dt * 1500 * smooth(0, .8, t); k++) { const a = R() * 6.283, q = .8 + R() * 9, x = Math.cos(a) * q, z = R0 + Math.sin(a) * q; dust.emit(x, dune(x, z) + .05, z, rs() * .7, 1.4 + R() * 3.4, rs() * .7, .5 + R() * .4, .035 + R() * .05, 1); } const n = Math.floor(I.rt / (BEAT * 2)); if (n !== I.fired.hb && t > .1) { I.fired.hb = n; track?.thump(.16 + .1 * t); r.shake = Math.max(r.shake, .16 + t * .07); } }
  once('fork', 1.5, () => { track?.fork(); shock(0, R0, 1.5); burst(0, R0, 50, 5, 1.6); });
  once('roar', 3.02, () => { track?.roar(); r.shake = 1.1; const ez = R0 + 45; for (let k = 0; k < 900; k++) { const a = R() * 6.283, q = 3 + R() * 7, s = 4 + R() * 15, gr = R() < .6 ? 1 : 0; dust.emit(Math.cos(a) * q, dune(0, ez) + .5, ez + Math.sin(a) * q, Math.cos(a) * s, 10 + R() * 30, Math.sin(a) * s - 6, gr ? 1.6 + R() * 1.3 : 2.2 + R() * 2.4, gr ? .16 + R() * .3 : 5 + R() * 9, gr); } });
  once('whip', 5.75, () => track?.whip()); once('bite', 6.3, () => { track?.thump(.4); r.shake = .6; });
  once('down', 7.42, () => { track?.thump(1); r.shake = 1.2; const lz = R0 - LW; for (let q = 0; q < 3; q++) burst(rs() * 3, lz - q * 5, 240, 17, 6); shock(0, lz, 1.6); });
  once('seat', 8.0, () => { track?.thump(.4); r.shake = .5; flash('SAND DRIFTER'); });
  // approach: a moving ridge that smokes; flight: curtains of sand off the body
  if (under && t > .3) for (let k = 0; k < dt * 420; k++) { const x = rs() * 6, z = hz + rs() * 7; dust.emit(x, dune(x, z) + 3, z, rs() * 9, 3 + R() * 9, -12 + rs() * 6, 1.4 + R() * 1.4, R() < .5 ? .15 : 4 + R() * 4, R() < .5 ? 1 : 0); }
  if (t > 3) for (let k = 0; k < dt * 1000; k++) { const a = (R() * 30 | 0) * 3; if (p[a + 1] > dune(0, p[a + 2]) + 1.5) pour(p, a, 1, 0, 0, -9, I.scale); }
  if (t > 7.4) for (let k = 0; k < dt * 420; k++) { const sd = R() < .5 ? 1 : -1, z = hz + 2 + R() * 14; dust.emit(sd * 3.2, dune(sd * 3, z) + .3, z, sd * (4 + R() * 12), 3 + R() * 9, -12, .8 + R() * 1.4, R() < .6 ? .14 : 3 + R() * 4, R() < .6 ? 1 : 0); }
  if (t >= LEN) endIntro();
}
/* choosing a rider: alone on a dune, before anything has been called */
const SB = 2.25; let spin = 0, spinV = 0;
function selectStep(dt) {
  const r = run; for (let i = 0; i < worm.n; i++) { worm.p[i * 3] = 0; worm.p[i * 3 + 1] = -400; worm.p[i * 3 + 2] = R0 + 60 + i * worm.NL; }
  I.pos.set(0, dune(0, R0), R0); I.m = 0; I.open = 0; I.scale = 1; I.pose = 'stand'; r.x = 0; r.z = R0; r.y = I.pos.y; r.vx = 0; r.vz = -8; r.speed = 0; r.slip = r.lean = 0; U.uMnd.value.set(0, 0, 0);
  if (!touch.sel) { spinV *= Math.exp(-3 * dt); spin += spinV * dt; } I.face = SB + .32 + spin + Math.sin(T * .5) * .10;
  for (let k = 0; k < dt * 60; k++) { const x = rs() * 16, z = R0 + rs() * 16; dust.emit(x, dune(x, z) + .1, z, -5 - R() * 5, .4 + R(), 2, 1 + R(), R() < .6 ? .06 : 1.6 + R() * 2, R() < .6 ? 1 : 0); }
}
function openSelect() {
  if (amb || actx) calm(); reset(); for (const q of sets) { q.g.visible = q.d.visible = q.b.visible = false; q.i = -1; } mode = 'select'; auto = true; I.on = true; I.m = 0; I.fired = {}; spin = spinV = 0; worm.obj.visible = false; giant.obj.visible = false; forks.forEach(f => f.fly = 0); run.z = R0;
  for (const k in cur) if (k !== 'y') cur[k] = [...POSES.stand[k]]; coat.fresh = true; scarfs.forEach(f => f.fresh = true);
  $('title').hidden = $('end').hidden = $('hud').hidden = true; $('select').hidden = false; $('ride').focus({ focusVisible: false }); sculptAll();
}
const SAY = { robotE: 'Zırhlı, sırtında hoparlörü, yüzünde maskesi.', robotK: 'Aynı zırh, ince gövde, sırtına inen örgülü kablo.', bedeviE: 'Kırmızı kefiye, deve tüyü aba, belinde hançer.', bedeviK: 'Dikişli çöl tulumu, krem başlık, yarım maske, belinde su matarası.', bocekE: 'Patlak göz, iki diş, fazladan bir çift kol. Çölü de atlatır.' };
async function choose() {
  const w = { kind: document.querySelector('[name=kind]:checked').value, fem: document.querySelector('[name=sex]:checked').value === 'K' }; if (w.kind === 'bocek') w.fem = false; $('sexes').classList.toggle('off', w.kind === 'bocek'); document.querySelectorAll('[name=sex]').forEach(i => i.disabled = w.kind === 'bocek'); $('who').textContent = SAY[idOf(w)];
  try { localStorage.setItem('sanddrifter.rider', JSON.stringify(w)); } catch { }
  $('ride').disabled = !cast[idOf(w)]; if ($('ride').disabled) $('ride').textContent = 'Hazırlanıyor'; if (await dress(w)) { $('ride').disabled = false; $('ride').textContent = 'Yola çık'; if (mode === 'select') { coat.fresh = true; scarfs.forEach(f => f.fresh = true); burst(0, R0, 60, 4, 1.4); } }
}
function endIntro() {
  const r = run; I.on = false; I.m = 1; forks.forEach(f => f.fly = 1); mode = 'play'; $('bars').hidden = true; $('hud').hidden = false; document.body.classList.add('playing'); lastBar = 0;
  Object.assign(r, { x: 0, z: 0, vx: 0, vz: -31, vy: 0, y: dune(0, 0), yaw: Math.PI, speed: 31, air: false }); liftD = 0;
  for (let k = 0; k < 256; k++) lift[(512 - k) % 512] = clamp(pathY(k * LS) - dune(0, k * LS) - .95, 0, 12);
  for (let i = 0; i < worm.n; i++) { worm.p[i * 3] = 0; worm.p[i * 3 + 2] = i * worm.NL; } prev.set(worm.p); placeWorld(0, 0);
}
function skipIntro() { if (mode !== 'intro' || I.rt < .4) return; endIntro(); worm.p.forEach((_, i) => { if (i % 3 === 1) worm.p[i] = dune(0, worm.p[i + 1]) + 1; }); lift.fill(0); cam.p.y = 14; if (track) { track.chant.vca.gain.cancelScheduledValues(0); track.kickLP.frequency.cancelScheduledValues(0); track.start(actx.currentTime + .08, 0); } else clock0 = performance.now(); }
function introView(t, q) {
  const h = dune(0, R0), L = cam.look; let f; const e3 = (a, b) => { const u = clamp((q - a) / (b - a)); return u * u * (3 - 2 * u); };
  if (q < 2.4) { const u = e3(-.6, 2.7); cam.p.set(lerp(1.9, .9, u), 0, R0 + lerp(2.5, 4.1, u)); cam.p.y = dune(cam.p.x, cam.p.z) + lerp(.32, 2.1, u); L.set(lerp(-.2, .1, u), h + lerp(.55, 2.75, u), R0); f = lerp(46, 40, u); cam.roll = lerp(.09, 0, u); }     // boots, trembling sand, up to the mask
  else if (q < 4.4) { const u = e3(2.2, 4.6); cam.p.set(1.7 - u * 1.4, 0, R0 + 9.2 - u * 1.9); cam.p.y = Math.max(h + .9, dune(cam.p.x, cam.p.z) + .7); L.set(-.35 + u * .3, h + 3.45, R0); f = 41 - u * 4; cam.roll = -.03; }                          // the strike against the sun
  else if (q < 6.1) { const u = (q - 4.4) / 1.7; cam.p.set(26 - u * 7, 0, R0 + 128 - u * 14); cam.p.y = dune(cam.p.x, cam.p.z) + 21 - u * 3; L.set(0, h + 5, R0 + 12); f = 34 - u * 4; cam.roll = -.03; }                                          // from far: something swims at the party
  else if (t < CUT[1]) { const u = (t - CUT[0]) / (CUT[1] - CUT[0]); cam.p.set(-3.0 + u * 1.2, 0, R0 - 8.6 + u * 1.6); cam.p.y = Math.max(h + 1.3, dune(cam.p.x, cam.p.z) + .9); L.set(0, lerp(h + 5.5, h + 13.5, smooth(0, 1, u)), R0 + 34 - u * 12); f = 50 + u * 15; cam.roll = .06 * u; }
  else { const u = clamp((t - CUT[1]) / (CUT[2] - CUT[1])), e = u * u * (3 - 2 * u); cam.p.set(8.5 - e * 3, 0, R0 + 5 + e * 4); cam.p.y = Math.max(h + 1.1, dune(cam.p.x, cam.p.z) + .8); L.set(lerp(-1, 0, e), lerp(h + 9, h + 7.5, e), lerp(R0 + 2, R0 - 34, e)); f = 74 - e * 16; cam.roll = -.18 * (1 - e); }
  return f;
}

// the old one crosses the sun for eight beats after each drop
const GI0 = [[40, 1], [48, -1], [76, -1], [84, 1], [92, -1]]; let giKey = -1; const gi = {};
function showGiant(bar) {
  const GI = GI0, k = GI.findIndex(([b]) => bar >= b && bar < b + 3.2 && mode === 'play'); giant.obj.visible = k >= 0; if (k < 0) { giKey = -1; return; }
  if (giKey !== k) { giKey = k; const a = Math.atan2(run.vx, run.vz); gi.x = run.x + Math.sin(a) * 330 + run.vx * 1.2; gi.z = run.z + Math.cos(a) * 330 + run.vz * 1.2; gi.d = GI[k][1]; gi.hit = 0; }
  const u = (bar - GI[k][0]) * BAR, S = giant.scale, V = 150, W = 150, H = 105;
  for (let i = 0; i < giant.n; i++) { const s = u * V - i * giant.NL * S * .98, x = s - W, y = H * (1 - x * x / (W * W)); giant.p[i * 3] = gi.x + gi.d * x; giant.p[i * 3 + 1] = Math.max(y, -90) - 8; giant.p[i * 3 + 2] = gi.z + x * .22; }
  giant.breath = 0; giant.phase = 0; giant.roll = 0; giant.update();
  for (const [e, x] of [[1, -W], [2, W]]) { const s = u * V - W - x; if (s > -10 && s < 300) for (let i = 0; i < 3; i++) { const px_ = gi.x + gi.d * x + rs() * 22, pz = gi.z + x * .22 + rs() * 22; dust.emit(px_, dune(px_, pz), pz, rs() * 26, 14 + R() * 30, rs() * 26, 2.5 + R() * 2, 22 + R() * 26, 0); } if (s > 0 && gi.hit < e) { gi.hit = e; run.shake = Math.max(run.shake, 1.1); shock(gi.x + gi.d * x, gi.z, 2); } }
}

function view(dt, t, bar) {
  const r = run; let fov;
  if (dev.see) { cam.p.set(r.x, dune(r.x, r.z) + 14, r.z); T3.copy(U.uSun.value); cam.look.set(cam.p.x + T3.x * 100, cam.p.y + dev.see[1], cam.p.z + T3.z * 100); fov = cam.fov = dev.see[0]; cam.roll = 0; }
  else if (mode === 'intro' && I.t < CUT[2]) { fov = cam.fov = introView(I.t, I.rt); I.cut = 0; }
  else if (mode === 'select') {
    const por = innerWidth < innerHeight * 1.05, d = por ? 10.5 : 9.2, h = dune(0, R0), sx = Math.sin(SB), sz = Math.cos(SB); cam.p.set(sx * d, 0, R0 + sz * d); cam.p.y = Math.max(h + 1.7, dune(cam.p.x, cam.p.z) + 1);
    const o = por ? 0 : -1.75; cam.look.set(sz * o, h + (por ? .9 : 2.05), R0 - sx * o); fov = cam.fov = por ? 40 : 31; cam.roll = 0;
    if (dev.close) { cam.look.set(0, h + 3.45, R0); fov = cam.fov = 8; }   // dev: look at the face
  }
  else if (mode === 'title' || mode === 'end') {
    titleT += dt; const a = (innerWidth < innerHeight ? 2.95 : 2.55) + Math.sin(titleT * .11) * .12, d = 17 + Math.sin(titleT * .17) * 3, por = innerWidth < innerHeight; // ahead of the worm, looking back or across
    const yaw = Math.atan2(r.vx, r.vz) - a; T1.set(r.x + Math.sin(yaw) * (por ? 19 : d), 0, r.z + Math.cos(yaw) * (por ? 19 : d)); T1.y = Math.max(dune(T1.x, T1.z) + 3, r.y + (por ? 9 : 6.5)); for (let i = 0; i < 24; i++) { const q = hyp(worm.p[i * 3] - T1.x, worm.p[i * 3 + 2] - T1.z); T1.y = Math.max(T1.y, worm.p[i * 3 + 1] + 6.5 * smooth(9, 4, q)); }   // never inside the creature
   
    cam.p.x = T1.x; cam.p.z = T1.z; cam.p.y = titleT < .1 ? T1.y : damp(cam.p.y, T1.y, 6, dt); cam.p.y = Math.max(cam.p.y, dune(T1.x, T1.z) + 1.6);
    T2.set(worm.p[9], 0, worm.p[11]); cam.look.set(T2.x, damp(cam.look.y || r.y, r.y + (por ? -1 : 1.2), 6, dt), T2.z); { const q = Math.atan2(cam.look.x - cam.p.x, cam.look.z - cam.p.z), l = hyp(cam.look.x - cam.p.x, cam.look.z - cam.p.z), sa = Math.atan2(U.uSun.value.x, U.uSun.value.z), e = q + wrapA(sa + (por ? 0 : .27) - q) * (por ? 1 : .85); cam.look.set(cam.p.x + Math.sin(e) * l, cam.p.y + l * (por ? -.10 : .10), cam.p.z + Math.cos(e) * l); }   // the giant dances to the right of the words
    fov = por ? 74 : 56; cam.roll = 0;
  } else if (rave.on) fov = rave.view(dt, t, bar);
  else {
    if (mode === 'intro' && !I.cut) { I.cut = 1; cam.yaw = Math.PI; cam.p.y = riderBase.p.y + 3; cam.look.y = riderBase.p.y + 4; }
    const va = Math.atan2(r.vx, r.vz), want = va + wrapA(r.yaw - va) * .35; cam.yaw += wrapA(want - cam.yaw) * (1 - Math.exp(-5.2 * dt));
    const por = camera.aspect < 1, d = (por ? 13 : 9.4) + r.boost * 2.2 + (r.air ? 3 : 0), b = riderBase.p, sx = Math.cos(cam.yaw), sz = -Math.sin(cam.yaw), lat = r.slip * 3.2 - r.lean * 1.5;
    T1.set(b.x - Math.sin(cam.yaw) * d - sx * lat, b.y + 3.05 - r.dive * .5 + (r.air ? .3 : 0), b.z - Math.cos(cam.yaw) * d - sz * lat); { const cz = zone(-T1.z, 2); if (cz > .02) { const c = road(T1.z), w = 19 + 80 * (1 - cz); T1.x = clamp(T1.x, c - w, c + w); } } T1.y = Math.max(T1.y, dune(T1.x, T1.z) + 2.6);
    for (let i = 3; i < 16; i++) { const a = i * 3, q = hyp(worm.p[a] - T1.x, worm.p[a + 2] - T1.z); T1.y = Math.max(T1.y, worm.p[a + 1] + 5.2 * smooth(9, 3, q) - 30 * smooth(3, 12, q)); }  // stay above the back
    for (const o of near) { const q = o.s * 1.05 + 2.2, dx = T1.x - o.x, dz = T1.z - o.z, l = hyp(dx, dz) || 1; if (l < q && T1.y < dune(o.x, o.z) + o.h) { T1.x = o.x + dx / l * q; T1.z = o.z + dz / l * q; } }
    const k = 1 - Math.exp(-16 * dt); cam.p.x = T1.x; cam.p.z = T1.z; { if (zone(-r.z, 2) > .5) T1.y = Math.max(T1.y, dune(T1.x, T1.z) + 2); } cam.p.y = lerp(cam.p.y, T1.y, k); if (cam.p.y < T1.y - 1.2) cam.p.y = T1.y - 1.2; if (cam.p.y - T1.y > 9) cam.p.y = T1.y + 9 * Math.sign(cam.p.y - T1.y);
    cam.look.set(b.x + Math.sin(cam.yaw) * 22, lerp(cam.look.y || b.y, b.y + 4.3, 1 - Math.exp(-9 * dt)), b.z + Math.cos(cam.yaw) * 22);
    fov = (por ? 78 : 60) + r.boost * 13 + (r.nos || 0) * 9 + clamp((r.speed - 30) / 40) * 8; cam.roll = damp(cam.roll, -r.slip * .13 + r.lean * .06, 5, dt);
  }
  const sh = r.shake * r.shake * .55 + U.uKick.value * .035 * (mode === 'play' ? 1 : 0); camera.position.copy(cam.p).add(T2.set(rs(), rs(), rs()).multiplyScalar(sh));
  camera.lookAt(cam.look); camera.rotateZ(cam.roll); cam.fov = damp(cam.fov, fov, 5, dt); camera.fov = cam.fov - U.uKick.value * 1.1; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
}

const pm = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(sky.geometry, sky.material)); let shTick = 0;
// reflections for every mood are baked before the ride; baking one mid-song cost a visible hitch
const ENVB = [2, 20, 34, 42, 58, 68, 74, 88, 103.5], envs = []; function bakeEnv() { const k = U.uKick.value, sv = U.uSun.value.clone(); U.uKick.value = .2; for (const b of ENVB) { setMood(b); envs.push(pm.fromScene(envScene, 0, 1, 5000).texture); } for (const q of SKIES) { applyMood(q, q, 0, 1, q[7] > .5); U.uSun.value.set(.06, sunH, -1).normalize(); envs.push(pm.fromScene(envScene, 0, 1, 5000).texture); } U.uKick.value = k; U.uSun.value.copy(sv); pm.dispose(); }
function envUpdate(bar) { if (!envs.length) bakeEnv(); let k = 0; if (rave.on) { k = ENVB.length + rave.sky; if (scene.environment !== envs[k]) scene.environment = envs[k]; return; } for (let i = 1; i < ENVB.length; i++) if (Math.abs(ENVB[i] - bar) < Math.abs(ENVB[k] - bar)) k = i; if (scene.environment !== envs[k]) scene.environment = envs[k]; }
function world(t, bar) {
  U.uTime.value = t; U.uBeat.value = bar * 4; const G_ = rave.guest ? rave.feel : null, kon = mode === 'title' || mode === 'end' || has.kick(Math.floor(bar)); const ph = bar * 4 % 1; U.uKick.value = G_ ? G_.kp : kon ? Math.exp(-ph * 4.6) : .12 * Math.exp(-ph * 3); if (G_) U.uBeat.value = G_.B;
  if (!envs.length) bakeEnv(); if (rave.on) { const q = SKIES[rave.sky]; applyMood(q, q, 0, rave.moodK, q[7] > .5); } else setMood(bar); const s = U.uSun.value; sun.color.copy(U.uSunC.value); sun.intensity = 4.4 * U.uLight.value * (1 - U.uEcl.value * .3); sun.target.position.set(run.x, run.y, run.z); sun.position.copy(sun.target.position).addScaledVector(s, 210); { shTick ^= 1; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = tier < 2 || !!shTick; }
  hemi.color.copy(U.uZen.value).lerp(U.uHor.value, .35); hemi.groundColor.copy(U.uHor.value).multiplyScalar(.42); hemi.intensity = .75; scene.environmentIntensity = .55 + U.uEcl.value * .8; envUpdate(bar);
  const N = 118 * 2 / TER * 1; U.uC.value.set(Math.round(run.x / N) * N, Math.round(run.z / N) * N); sky.position.copy(camera.position);
  // lasers sleep until the drop
  const lz = (bar >= 40 && bar < 64) || (bar >= 76 && bar < 102); for (const q of sets) { q.l.visible = lz && q.party; q.l.rotation.x = Math.sin(t * .9 + q.i) * .35 - .1; q.l.rotation.z = Math.round(bar * 4) % 2 ? .05 : -.05; }
}
function waveView() { const a = run.waveT; waveM.visible = a < 1.1 && !I.on; if (waveM.visible) { waveM.scale.setScalar(4 + a * 130); waveM.material.uniforms.uA.value = 1.8 * Math.exp(-a * 3.8); } orbM.visible = haloM.visible = !I.on && !rave.on; kitView(); avenue(); }
function trail(dt) {
  const u = trailMat.uniforms; u.c0.value.copy(u.c1.value); u.c1.value.copy(U.uC.value); u.dt.value = dt;
  for (let i = 0; i < 6; i++) { const s = i * 2.6 + .5, a = Math.round(s / worm.NL) * 3; u.seg.value[i].set(worm.p[a], worm.p[a + 2], (I.on ? Math.abs(worm.p[a + 1] - dune(worm.p[a], worm.p[a + 2])) > 3 : liftAt(s) > 1.6) ? 0 : 1, .45 + run.drift); }
  u.t.value = trA.texture; fsScene.children[0].material = trailMat; renderer.setRenderTarget(trB); renderer.render(fsScene, fsCam); renderer.setRenderTarget(null); [trA, trB] = [trB, trA]; U.uTrail.value = trA.texture;
}

/* ───────────────────────── HUD ───────────────────────── */
const TIPS = [[.3, 3.4, 'W ile hızlan, A ve D ile dön'], [3.8, 7.4, 'BOŞLUK basılıyken dön: drift'], [7.8, 11.4, 'S ile kuma dal, bırakınca havaya fırla'], [11.8, 16, 'Halka kapanınca ← veya →: vuruşta yat, keskin dön']];
const TIPS_T = [[.3, 3.4, 'Sol tarafı sürükleyerek dön'], [3.8, 7.4, 'Drift düğmesini basılı tutup dön'], [7.8, 11.4, 'Dal, bırakınca havaya fırla'], [11.8, 16, 'Halka kapanınca Sola ya da Sağa bas']];
let shown = 0, lastTip = '';
function hud(bar, dt) {
  shown = damp(shown, run.score, 12, dt); $('score').textContent = Math.round(shown).toLocaleString('tr-TR'); const m = mult(); $('mult').textContent = m > 1 ? '×' + m : ''; $('gates').textContent = run.passed + ' kapı';
  $('song').firstElementChild.style.transform = `scaleX(${clamp(bar / BARS)})`;
  const g = course[run.gate], a = wrapA(Math.atan2(g.x - run.x, g.z - run.z) - cam.yaw), lim = Math.min(innerWidth * .42, 520); $('arrow').style.transform = `translate(${clamp(-a * innerWidth * .75, -lim, lim)}px,0) rotate(${clamp(-a * 90, -90, 90)}deg)`; $('arrow').style.opacity = Math.abs(a) < .1 ? .35 : 1;
  const ph = bar * 4 % 1; $('ring').setAttribute('r', 11 + 24 * (1 - ph)); $('ring').style.opacity = .25 + ph * .75; $('core').setAttribute('r', 10 + 4 * Math.exp(-ph * 6));
  [...$('arr').children].forEach((e, i) => e.setAttribute('fill', run.pose === [0, 1, 2, 3][i] ? '#ff5a1f' : '#f6e9d6'));
  const tip = (matchMedia('(pointer:coarse)').matches ? TIPS_T : TIPS).find(q => bar >= q[0] && bar < q[1])?.[2] || (run.hintT > 0 ? run.hint : ''); $('amp').lastElementChild.style.setProperty('--f', clamp(run.amp) * 100 + '%'); $('amp').className = run.nosOn ? 'burn' : run.amp >= .5 ? 'full' : '';
  const hp = run.hook || run.cand, hk = $('hk'); if (hp && !coarse) { T1.set(hp.x, hp.y, hp.z).project(camera); hk.style.opacity = T1.z < 1 && Math.abs(T1.x) < 1.1 ? run.hook ? 1 : .85 : 0; hk.style.transform = `translate(${(T1.x * .5 + .5) * innerWidth}px,${clamp(-T1.y * .5 + .5, .12, .8) * innerHeight}px)`; hk.className = run.hook ? 'on' : ''; } else hk.style.opacity = 0;
  if (tip !== lastTip) { lastTip = tip; if (tip) $('tip').textContent = tip; $('tip').style.opacity = tip ? 1 : 0; }
}

/* ───────────────────────── flow ───────────────────────── */
let lastBar = 0;
/* menu music: browsers only allow sound after a click or a key, so it starts at the first one */
let amb = null; const AMB = .55;
const audio = () => { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); } catch { actx = null; } } if (actx?.state === 'suspended') actx.resume(); return actx; };
function calm(sec = 2.5) { if (rave.on) return; if (!audio()) return; if (!amb) amb = new Track(actx, actx.destination).ambient(actx.currentTime + .1); amb.fade(muted ? 0 : AMB, sec); }
function mute() { muted = !muted; if (track) { track.volume.gain.cancelScheduledValues(0); track.volume.gain.value = muted ? 0 : .85; } if (run.nosOn) hiss(true); amb?.fade(muted ? 0 : AMB, .3); }
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { if (!amb && (mode === 'title' || mode === 'select' || mode === 'end')) calm(); });
async function begin(scene1) {
  rave.off();
  const intro = scene1 === true && !opts.has('bar'), bar = intro ? -IB : +(opts.get('bar') || 0);
  audio(); if (amb) { amb.end(1.6); amb = null; }
  if (track) { track.volume.disconnect(); track = null; }
  clock0 = performance.now() - bar * BAR * 1000;
  if (actx) { actx.resume(); const t = new Track(actx, actx.destination); t.volume.gain.value = muted ? 0 : .85; t.start(actx.currentTime + .12, bar); track = t; }
  for (const q of sets) if (!q.g.visible) { q.g.visible = true; q.i = -1; } reset(); if (opts.has('u')) warp(+opts.get('u')); shown = 0; lastBar = bar; auto = opts.has('auto'); mode = intro ? 'intro' : 'play'; I.on = intro; I.fired = {}; I.t = 0; I.m = intro ? 0 : 1; forks.forEach(f => f.fly = intro ? 0 : 1); if (!intro) document.body.classList.add('playing');
  if (intro) { placeWorld(0, 0, true); run.z = R0; for (const k in cur) if (k !== 'y') cur[k] = [...POSES.stand[k]]; }
  $('title').hidden = $('end').hidden = $('pause').hidden = $('select').hidden = true; worm.obj.visible = true; $('hud').hidden = intro; $('bars').hidden = !intro; document.activeElement?.blur();
}
function finish() {
  mode = 'end'; auto = true; calm(1); if (track) { clock0 = performance.now() - songBar() * BAR * 1000; track.end(5); track = null; } $('hud').hidden = true; $('end').hidden = false; document.body.classList.remove('playing');
  let best = 0; try { best = +localStorage.getItem('kumkiran.best') || 0; localStorage.setItem('kumkiran.best', Math.max(best, Math.round(run.score))); } catch { }
  $('total').textContent = Math.round(run.score).toLocaleString('tr-TR'); $('stats').textContent = `${run.passed} kapı, ${run.orbs} NOS tüpü, en yüksek çarpan ×${run.best || 1}. ` + (run.score > best ? 'Yeni rekorun.' : `Rekorun ${best.toLocaleString('tr-TR')}.`); $('again').focus();
}
function pause(on) { if (on && mode === 'play') { mode = 'pause'; actx?.suspend(); $('pause').hidden = false; $('resume').focus(); } else if (!on && mode === 'pause') { mode = 'play'; actx?.resume(); $('pause').hidden = true; document.activeElement?.blur(); } }
$('go').onclick = openSelect; rave.wire(); $('ride').onclick = () => begin(true); $('swap').onclick = openSelect; document.querySelectorAll('#select input').forEach(i => { i.checked = i.value === (i.name === 'kind' ? who.kind : who.fem ? 'K' : 'E'); i.onchange = choose; }); $('who').textContent = SAY[idOf(who)]; if (who.kind === 'bocek') choose(); $('bars').ownerDocument.addEventListener('pointerdown', e => { if (e.target === $('c')) skipIntro(); }); $('again').onclick = () => begin(); $('resume').onclick = () => pause(false);
document.querySelectorAll('.gfx').forEach(b => b.onclick = () => {
  low = !low; try { localStorage.setItem('sanddrifter.gfx', low ? 'low' : 'high'); } catch { }
  quality(low ? undefined : start); size(); gov.reset(); if (mode === 'pause') comp.render(0);   // the loop is stopped while paused, so redraw once
});
const ARW = { ArrowUp: 0, ArrowLeft: 1, ArrowRight: 2, ArrowDown: 3 };
addEventListener('keydown', e => {
  if (mode === 'rave') { if (rave.key(e)) return; }
  if (mode === 'intro') { e.preventDefault(); if (!e.repeat) { if (e.code === 'KeyM') mute(); else skipIntro(); } if (e.code === 'KeyW') keys.KeyW = true; return; }
  if (mode === 'play') { if (e.code in ARW || e.code === 'Space') e.preventDefault(); if (e.repeat) return; keys[e.code] = true; if (e.code in ARW && !auto) doPose(ARW[e.code]); }
  if (e.repeat) return; if (e.code === 'KeyP' || e.code === 'Escape') pause(mode === 'play');
  if (e.code === 'KeyM') mute(); if (e.code === 'KeyF') { meter = !meter; $('fps').hidden = !meter; }
});
addEventListener('keyup', e => { keys[e.code] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; }); document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(true); if (mode !== 'pause' && !rave.guest) actx?.suspend(); } else if (mode !== 'pause' && !rave.paused) actx?.resume(); });
$('c').addEventListener('pointerdown', e => { if (mode === 'play' && e.pointerType !== 'mouse') { touch.on = true; touch.x0 = e.clientX; $('c').setPointerCapture(e.pointerId); } });
$('c').addEventListener('pointerdown', e => { if (mode === 'select') { touch.sel = 1; touch.x0 = e.clientX; $('c').setPointerCapture(e.pointerId); } });
$('c').addEventListener('pointermove', e => { if (touch.sel) { const q = (e.clientX - touch.x0) * .009; spin += q; spinV = q * 40; touch.x0 = e.clientX; } if (touch.on) touch.x = clamp((e.clientX - touch.x0) / 60, -1, 1); });
for (const ev of ['pointerup', 'pointercancel']) $('c').addEventListener(ev, () => { touch.on = false; touch.sel = 0; touch.x = 0; });
document.querySelectorAll('#touch button').forEach(b => { b.addEventListener('pointerdown', e => { e.preventDefault(); if (b.dataset.p) doPose(+b.dataset.p); else keys[b.dataset.k] = true; }); for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => { if (b.dataset.k) keys[b.dataset.k] = false; }); });

/* ───────────────────────── loop ───────────────────────── */
let last = performance.now(), T = 0; const stats = { ms: 16, cpu: 0, hz: 60, gpu: 0, miss: 0 };
// The screen sets the pace: 60 Hz gives 60, 120 gives 60, 144 gives 72. Never a rate that does not divide evenly, because that stutters.
const gov = (() => {
  const gl = renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), free = [], wait = []; let q = null, iv = [], t0 = 0, n = 0, bad = 0, gpu = 0, gn = 0, calmFor = 0, held = 0, lastDrop = -1e9, js = 0, stuck = 0, more = 0, known = 0, top = 0, rose = -1e9;
  const o = {
    div: 1, step: 1000 / 60, reset() { n = bad = gpu = gn = calmFor = js = 0; t0 = 0; held = performance.now() + 700; },
    beat(raw) {   // every screen refresh: learn its rate
      if (raw > 2 && raw < 60) { iv.push(raw); if (iv.length === 90) { const s = iv.slice().sort((a, b) => a - b), m = s[30], hz = Math.max(known, [60, 72, 75, 90, 100, 120, 144, 165, 180, 240, 360].reduce((a, b) => Math.abs(1000 / b - m) < Math.abs(1000 / a - m) ? b : a)); iv = iv.slice(45); if (m < 18.5) { stats.hz = known = hz; o.div = Math.max(1, Math.floor(hz / 60)) + more; if (hz / o.div < 40) { more = 0; o.div = Math.max(1, Math.floor(hz / 60)); } o.step = 1000 / hz * o.div; } } } },
    open() { if (!ext || q || wait.length > 6) return; q = free.pop() || gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); },
    close() { if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); wait.push(q); q = null; } while (wait.length && gl.getQueryParameter(wait[0], gl.QUERY_RESULT_AVAILABLE)) { const w = wait.shift(); if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) { gpu += gl.getQueryParameter(w, gl.QUERY_RESULT) / 1e6; gn++; } free.push(w); } },
    judge(now, raw, cpu) {   // half-second windows
      if (now < held || document.hidden || raw > 250) { t0 = 0; return; } if (!t0) { t0 = now; n = bad = gpu = gn = js = 0; } n++; js += cpu; if (raw > o.step * 1.4) bad++; if (now - t0 < 550) return;
      const g = gn > 3 ? gpu / gn : 0, miss = bad / n, slowJs = js / n > o.step * .8; stats.gpu = g; stats.miss = miss; t0 = 0; if (opts.has('hq')) return;
      const over = !slowJs && (g > o.step * .92 || g > o.step * .76 && miss > .03 || miss > .14), busy = mode === 'play' || mode === 'rave' || mode === 'intro';
      if (over && now - rose < 6000) top = lv + 1; if (over && lv < LADDER.length - 1) { let k = lv + 1; if (g) while (k < LADDER.length - 1 && g * (LADDER[k][0] / LADDER[lv][0]) ** 2 * (LADDER[k][1] > LADDER[lv][1] ? .85 : 1) > o.step * .70) k++; else if (miss > .5) k++; quality(k); size(); calmFor = 0; lastDrop = now; held = now + 450; stuck = 0; }
      else if (over && miss > .3 && stats.hz / (o.div + 1) >= 40) { if (++stuck > 3) { more++; stuck = 0; o.div++; o.step = 1000 / stats.hz * o.div; held = now + 700; } }   // nothing left to give: a slower but even rate, never under 40
      else if (!g && miss < .02 && !low && lv > top && !slowJs && now - lastDrop > (busy ? 30000 : 6000)) { if (++calmFor > (busy ? 14 : 5)) { quality(lv - 1); size(); calmFor = 0; held = now + 450; rose = now; } }   // no clock on the card: try one step, and remember if it was too much
      else if (g && miss < .03 && !low && lv > top && now - lastDrop > (busy ? 25000 : 5000) && g * (LADDER[lv - 1][0] / px) ** 2 * (LADDER[lv - 1][1] < tier ? 1.25 : 1) < o.step * .58) { if (++calmFor > (busy ? 12 : 3)) { quality(lv - 1); size(); calmFor = 0; held = now + 450; } } else calmFor = 0;
    } }; return o;
})();
let turn = 0, lastV = last, meter = opts.has('fps');
function frame(now) {
  requestAnimationFrame(frame); const v = now - lastV; lastV = now; gov.beat(v); turn += Math.max(1, Math.round(v / (1000 / stats.hz))); if (turn < gov.div) return; turn = 0;
  const raw = now - last; last = now; if (mode === 'pause' || dev.hold) return; const k = Math.round(raw / gov.step), dt = clamp(k >= 1 && k <= 3 && Math.abs(raw - k * gov.step) < gov.step * .3 ? k * gov.step : raw, 1, 50) / 1000;   // even steps, so motion does not shiver with the timer
  const c0 = performance.now(); gov.open(); tick(dt); gov.close(); const cpu = performance.now() - c0; stats.cpu = lerp(stats.cpu, cpu, .05); stats.ms = lerp(stats.ms, raw, .05); gov.judge(now, raw, cpu);
  if (meter && (frame.n = (frame.n || 0) + 1) % 20 === 0) $('fps').textContent = `${Math.round(1000 / stats.ms)} fps · ekran ${stats.hz} Hz · GPU ${stats.gpu ? stats.gpu.toFixed(1) : '?'} ms · CPU ${stats.cpu.toFixed(1)} ms · kalite ${LADDER.length - lv}/${LADDER.length}`;
}
function tick(dt) {
  T += dt; const bar = songBar(); if (track && mode !== 'pause' && !rave.paused) { track.pump(); if (!rave.on) track.ride(clamp(run.speed / 60), run.drift, Math.max(run.dive, clamp(run.mute))); }
  if (amb && actx.state === 'running') amb.pump(.5); if (mode === 'play' && bar >= 101.5 && track && !amb) calm(3);   // the song hands over to the quiet music, so the ending never falls silent
  if (mode === 'rave') rave.step(dt, bar);
  if (mode === 'title' && -run.z > 7100) sceneTo(80);
  if (mode === 'play') { for (const d of DROPS) if (lastBar < d && bar >= d) { flash(d === 40 ? 'SAND' : 'DRIFTER'); run.boost = 1.4; run.shake = 1.2; shock(run.x, run.z, 2.4); } if (bar >= BARS) finish(); }
  lastBar = bar; world(T, mode === 'end' ? 18 + T % 8 : rave.on ? bar : Math.min(bar, BARS)); if (mode === 'select') selectStep(dt); else if (I.on) introStep(dt, tau(I.rt = (bar + IB) * BAR)); else sim(dt, bar); shape(dt, T, bar); showGiant(bar); view(dt, T, bar); dance(dt, T, bar); detail(); waveView(); trail(dt);
  const f = fin.uniforms; T3.copy(U.uSun.value).multiplyScalar(1000).add(camera.position).project(camera); const vis = T3.z < 1 ? smooth(1.5, .9, Math.max(Math.abs(T3.x), Math.abs(T3.y))) : 0;
  f.sp.value.set(T3.x * .5 + .5, T3.y * .5 + .5, vis * (1 - U.uEcl.value * .55)); f.sc.value.copy(U.uSunC.value); f.t.value = T % 61; f.k.value = mode === 'play' || mode === 'rave' ? U.uKick.value : 0; f.ecl.value = U.uEcl.value; f.warp.value = damp(f.warp.value, (mode === 'play' || mode === 'rave') && !I.on ? run.boost * (mode === 'rave' ? .22 : .55) + (run.air ? .1 : 0) : 0, 6, dt);
  f.white.value = CALM ? 0 : Math.max(mode === 'play' ? smooth(102, 104, bar) * .85 : f.white.value * Math.exp(-dt * (rave.on ? 6 : 1.6)), mode === 'play' ? DROPS.reduce((a, d) => Math.max(a, bar >= d ? Math.exp(-(bar - d) * 9) * .8 : 0), 0) : 0, rave.white); rave.white *= Math.exp(-Math.min(.5, (performance.now() - (tick.at || 0)) / 1000) * 5.5); tick.at = performance.now(); f.sat.value = 1.14; f.nos.value = (run.nos || 0) * (rave.on ? .4 : .8); f.gl.value = lady.G.visible ? .30 : 1; bloom.strength = .32 + U.uKick.value * .16 + U.uEcl.value * .02;
  comp.render(dt); if (mode === 'play') hud(bar, dt); if (mode === 'rave') rave.hud(); if (mode === 'title') $('logo').style.fontStretch = 118 + 32 * U.uKick.value + '%';
}
await dress(who); if (shaper) { line.unshift({ kind: 'dev', fem: false }); nextRider(); } else setTimeout(() => raise(window.Sculpt.colossus()), 900); window.KumVoice?.warm();
sand.renderOrder = 1;   // what stands on the sand is drawn first, so the sand under it is not painted twice
reset(); Object.assign(window, { __g: { lady, openSelect, dress, cast, hairs, run, dev, cam, I, forks, U, renderer, stats, camera, tick, begin, keys, get mode() { return mode; }, get px() { return px; }, get track() { return track; }, bar: songBar, THREE, scene, comp, bloom, dust, sets, worm, giant, sand, sky, rocks, course, posts, laneX, road, dune, rave, zoneAt, orbs, reset, gov, quality, get lv() { return lv; }, get tier() { return tier; } } });
if (!envs.length) bakeEnv(); envUpdate(20); await warmUp(scene);   // no shader is built during the ride
// time a few real pictures on this very card, so that the ride starts at the right level instead of finding it by stuttering
if (!opts.has('hq')) { const gl = renderer.getContext(), b = new Uint8Array(4), one = () => { const t = performance.now(); tick(1e-4); renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); return performance.now() - t; }, m0 = lv; quality(L1); size(); const t0 = performance.now(); let best = 1e9; for (let i = 0; i < 14 && (i < 5 || performance.now() - t0 < 700); i++) { const q = one(); if (i > 1) best = Math.min(best, q); if (i > 1 && performance.now() - t0 > 5000) break; }   // the first pictures still carry loading work
  start = LADDER.length - 1; for (let i = 0; i < LADDER.length; i++) if (best * (.25 + .75 * (Math.min(LADDER[i][0], NATIVE()) / Math.min(1, NATIVE())) ** 2) * [1.2, 1.1, .95][LADDER[i][1]] < 11) { start = i; break; } stats.probe = best; lv = m0; quality(low ? undefined : start); size(); }
requestAnimationFrame(n => { last = lastV = n; gov.reset(); frame(n); $('go').disabled = false; document.querySelectorAll('.gfx').forEach(b => b.disabled = false); $('go').textContent = 'Sür'; $('raveB').disabled = false; sculptAll(); if (matchMedia('(pointer:fine)').matches) $('go').focus({ focusVisible: false }); });
