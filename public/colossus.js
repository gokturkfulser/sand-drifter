/* SAND DRIFTER — the giant behind the dunes. She does one thing: move to the music.
   Every pose is a key on the song's own clock and is reached exactly on its beat. */
window.Colossus = function (THREE, U, G_COMMON, scene, renderer, has) {
  const hyp = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c), V3 = THREE.Vector3, Q4 = THREE.Quaternion, M4 = THREE.Matrix4, S = 690, CAM = new V3(0, .19, 1.3), { sin, cos, exp, abs, min, max, PI, floor } = Math;
  const cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
  const G = new THREE.Group(); G.scale.setScalar(S); G.visible = false; scene.add(G);

  /* ── bones ── */
  const bones = [], mk = (p, x, y, z) => { const b = new THREE.Bone(); b.position.set(x, y, z); p?.add(b); bones.push(b); return b; };
  const hips = mk(null, 0, 0, 0), chest = mk(hips, 0, .18, 0), neck = mk(chest, 0, .29, -.015), head = mk(neck, 0, .09, .010); G.add(hips);
  const SH = [.160, .400, -.008], UP = .285, FO = .245, FING = window.Sculpt.FING, arms = [1, -1].map(s => {
    const up = mk(chest, SH[0] * s, SH[1] - .18, SH[2]), fo = mk(up, 0, -UP, 0), ha = mk(fo, 0, -FO, 0);
    const f = FING.map(F => { let p = ha, o = [0, 0, 0]; return [0, 1, 2].map(i => { const q = F[i]; p = mk(p, (q[0] - o[0]) * s, q[1] - o[1], q[2] - o[2]); o = q; return p; }); });
    return { s, up, fo, ha, f, id: bones.indexOf(up) };
  });

  /* ── uniforms and material ── */
  const u = Object.assign({ uS: { value: new THREE.Vector4(0, 0, 0, 1) }, uCam: { value: new V3() }, uMouth: { value: 0 }, uLid: { value: 1 }, uGaze: { value: new THREE.Vector2() }, uPulse: { value: 0 }, uClap: { value: 0 }, uSweep: { value: 0 }, uFire: { value: 0 }, uHalo: { value: 0 }, uOpen: { value: 0 } }, U);
  const LIGHT = /* glsl */`
    uniform vec4 uS; uniform float uPulse,uClap,uSweep,uFire,uHalo;
    // uS: the sun as a ball in the scene (world position, distance). Whatever is behind it is hidden by it.
    float sunR(vec3 v){ vec3 rt=normalize(cross(uSun,vec3(0,1,0))), up=cross(rt,uSun); return length(vec2(dot(v,rt),dot(v,up)))/.115; }
    vec3 shade(vec3 alb,vec3 N,vec3 wp,float ro,float me,float sss){
      vec3 v=normalize(wp-cameraPosition), V=-v; float L0=uLight;
      vec3 kd=normalize(vec3(-.55,.62,.62)); float k=dot(N,kd); float dif=smoothstep(-.35,1.,k); dif*=dif;
      vec3 warm=mix(uSunC,vec3(1.,.80,.62),.55), key=warm*(.80*L0*(1.-uEcl*.55)+.09);
      vec3 sky=mix(uHor*1.05,uZen*1.5+uHor*.25,N.y*.5+.5);
      vec3 ls=uS.xyz-wp; float d=length(ls)/690.; ls=normalize(ls); float w=dot(N,ls); float sl=max(w*.75+.25,0.)/(.18+d*d*9.); vec3 sc=mix(uSunC*uLight*1.05,uGlow*.9,uEcl)*(1.+uPulse*.45);
      vec3 c=alb*(key*dif*1.25+sky*.42+sc*sl*.30);
      vec3 H=normalize(kd+V); float sp=pow(max(dot(N,H),0.),mix(90.,10.,ro))*mix(1.3,.10,ro); vec3 H2=normalize(ls+V); sp+=pow(max(dot(N,H2),0.),mix(60.,9.,ro))*mix(.7,.06,ro)/(.4+d*3.);
      vec3 f0=mix(vec3(.55),alb*2.2,me); c+=f0*sp*key*mix(1.4,.55,sss); if(me>.5){ vec3 R=reflect(v,N); c+=alb*(mix(uHor,uZen,smoothstep(-.2,.7,R.y))*1.1+uSunC*uLight*pow(max(dot(R,uSun),0.),6.)*2.5); }
      float fr=pow(1.-max(dot(N,V),0.),3.); c+=mix(uSunC,alb*2.,step(.4,alb.b-alb.r))*fr*uLight*(.38+sss*.25)*(1.-uEcl*.5)+uGlow*fr*uEcl*(.9+uPulse*1.3);
      c+=sss*vec3(1.,.22,.08)*uSunC*uLight*(1.-uEcl)*fr*.8/(.3+d*4.);
      return c; }
    vec3 finish(vec3 c,vec3 wp){
      vec3 v=wp-cameraPosition; float t=length(v); v/=t; float r=sunR(v), be=step(uS.w,t);
      if(be>.5&&r<.985) discard;
      c+=mix(uSunC*uLight*1.35,uGlow*.8*(.4+uPulse),uEcl)*exp(-max(r-1.,0.)*5.)*be*.8;
      float el=v.y, hz=clamp(.10+uFog*42.+.62*exp(-max(el-.015,0.)*13.),0.,.94);
      return clamp(mix(c,atmos(vec3(v.x,max(v.y,0.),v.z)),hz),0.,30.); }`;
  const mat = new THREE.ShaderMaterial({
    uniforms: u, vertexShader: /* glsl */`
    #include <common>
    #include <skinning_pars_vertex>
    attribute vec3 aL,aC,aK; attribute float aP; varying vec3 vL,vC,vN,vW; varying vec2 vK; varying float vP; flat varying float vI;
    void main(){ vL=aL; vC=aC; vK=aK.xy; vI=aK.z; vP=aP; vec3 objectNormal=normal, transformed=position;
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <skinning_vertex>
      vN=normalize(mat3(modelMatrix)*objectNormal); vec4 w=modelMatrix*vec4(transformed,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: G_COMMON + LIGHT + /* glsl */`
    const vec3 ICE=vec3(.16,.52,1.55); uniform float uMouth,uLid; uniform vec2 uGaze; varying vec3 vL,vC,vN,vW; varying vec2 vK; varying float vP; flat varying float vI;
    float ln(float d,float w){ float a=fwidth(d)+1e-6; return 1.-smoothstep(w-a,w+a,abs(d)); }
    float dk(float d,float r){ float a=fwidth(d)+1e-6; return 1.-smoothstep(r-a,r+a,d); }
    float medal(vec2 p,float s){ float r=length(p)/s,a=atan(p.y,p.x); float m=ln(r-1.,.045)+ln(r-.80,.03)+dk(r,.16)+ln(r-(.52+.16*cos(a*8.)),.045)+dk(length(vec2(r-1.18,sin(a*8.)*.16)),.055)+ln(r-.28,.03); return min(m,1.); }
    void main(){
      float id=floor(vI+.5), ax=abs(vL.x), lg=0.;
      // lamps are drawn here rather than sculpted, so their edges stay round
      if(vP<.5) lg=step(length(vec2(vL.x,vL.y-.345)),.0125)*step(0.,vL.z); else if(vP>1.5&&vP<2.5) lg=vP>2.1?step(length(vec2(vL.x/.0115,(vL.y+.455)/.0170)),1.)*step(.018,abs(vL.z)):step(.5,id)*step(id,5.5)*step(4.5,id); else if(vP>2.5) lg=vP>3.1?step(length(vL.xy-vec2(.001,-.056)),.0125):step(length(vL.xy-vec2(.001,-.056)),.0062)*step(vL.z,-.012);
      if(vP<.5||vP>1.5) id=lg>.5?5.:id==5.?2.:id; vec3 N=normalize(vN), alb=vC, em=vec3(0.); float ro=vK.x, me=vK.y, sss=0., gl=0.;
      if(id==1.){ sss=1.; float g=fbm(vL.xy*90.+vL.z*70.); alb*=.90+.20*g;
        if(vP>.5&&vP<1.5&&vL.z>.03){ vec3 p=vL; p.y=vL.y;
          alb=mix(alb,alb*vec3(1.22,.74,.66),.35*exp(-pow(length(vec2(ax-.043,p.y-.130))/.015,2.))); alb*=1.-.38*smoothstep(.019,.0,abs(p.y-.1665))*smoothstep(.034,.018,abs(ax-.034));   // cheeks, smoked lids
          // brows: a tapered arc
          float bx=(ax-.0125)/.0385, by=.1822+.0082*sin(clamp(bx,0.,1.)*2.35)-.0008*bx; float bw=.0029*(1.-bx*.72)*smoothstep(-.03,.10,bx); if(bx>-.05&&bx<1.05) alb=mix(alb,vec3(.022,.014,.024),dk(abs(p.y-by),max(bw,.0001))*step(.0002,bw)*(.82+.18*vn(vec2(ax*2600.,p.y*500.))));
          // eyes: almond opening, kohl, iris, catch light
          vec2 e=vec2(ax-.0322,p.y-.1594-(ax-.0322)*.14)/1.07; float un=e.x/.0158, ar=max(1.-un*un,0.); float yu=.0078*pow(ar,.62)*uLid-.0030*(1.-uLid), yl=-.0040*pow(ar,.75);
          float dU=e.y-yu, dL=yl-e.y, din=max(dU,dL); float inx=step(abs(un),1.);
          float kohl=inx*(1.-smoothstep(.0010,.0021,abs(dU)))+inx*(1.-smoothstep(.0004,.0012,abs(dL)))*.8; vec2 wg=e-vec2(.0150,.0010); float wing=step(0.,wg.x)*step(wg.x,.0095)*(1.-smoothstep(.0,.0009,abs(wg.y-wg.x*.42)-.0013*(1.-wg.x/.0095)));
          if(inx>.5&&din<0.){ vec2 q=vec2(e.x*sign(vL.x),e.y-.0008)-uGaze; float r=length(q)/.0082, a=atan(q.y,q.x); vec3 w=vec3(.80,.74,.68)*(.62+.38*smoothstep(0.,.0045,-dU)); vec3 ir=mix(vec3(.25,.62,1.),vec3(.03,.12,.55),smoothstep(.45,1.,r))*(.72+.5*vn(vec2(a*9.,r*3.))); ir=mix(ir,vec3(.004),1.-smoothstep(.36,.42,r)); alb=mix(w,ir,1.-smoothstep(.92,1.02,r)); ro=.08; sss=.2;
            em+=vec3(1.4,1.2,1.)*(dk(length(q-vec2(-.0024,.0026)),.00125)+.35*dk(length(q-vec2(.0024,-.0026)),.0007)); em+=ICE*(1.-smoothstep(.80,1.05,r))*smoothstep(.34,.48,r)*(.55+uPulse*.35+uFire*(2.4+uPulse*2.2)); }
          alb=mix(alb,vec3(.008,.005,.006),clamp(kohl+wing,0.,1.)); ro=mix(ro,.35,clamp(kohl+wing,0.,1.));
          float t=0.; for(int i=0;i<3;i++){float f=float(i); t+=dk(length(vec2(ax-.0455-f*.0042,p.y-.1440-f*.0040)),.0011-f*.0002);}
          gl=clamp(t,0.,1.); }
        alb=mix(alb,ICE*.5,gl*.8); }
      else if(id==0.){ float wv=sin(vL.x*2600.)*sin(vL.y*2600.), w=fbm(vL.xy*38.+vL.z*30.); alb*=.70+.75*w; N=normalize(N+.05*wv*vec3(1,0,1)*smoothstep(.0006,.0002,fwidth(vL.y))); }
      else if(id==6.){ float w=fbm(vL.xy*55.+vL.z*48.); alb*=.70+.70*w; ro=clamp(ro+(w-.5)*.5,.2,.9); if(vP<.5&&vL.z>0.){ float sm=ln(ax-.050-(vL.y-.10)*.12,.0010)*step(vL.y,.20)+ln(ax-.094+(vL.y-.10)*.1,.0010)*step(vL.y,.20); alb*=1.-.7*clamp(sm,0.,1.); } }
      else if(id==2.){ float w=fbm(vL.xy*70.+vL.z*50.); alb*=.62+.70*w; ro+=.18*(w-.4);                                               // engraved steel: rings and running lines
        if(vP>1.5&&vP<2.5){ vec2 c=vec2(atan(vL.x,vL.z)*1.91,(vL.y+.42)*26.), f=fract(c)-.5; float d=length(f), k=max(ln(d-.36,.040),max(ln(d-.20,.030),ln(abs(f.x)-abs(f.y),.03)*step(.40,d))); gl=k*step(vL.y,-.335)*step(-.505,vL.y); }
        if(vP>.5&&vP<1.5){ float t=.1385-ax*.55-ax*ax*5.-vL.y; gl=max(ln(t-.0075,.0007),ln(ax-.0100,.0006)*step(.108,vL.y)*step(.0075,t)); }
        if(vP<.5&&vL.x<-.1) gl=ln(fract(length(vL.yz-vec2(.36,0.))*44.)-.5,.05)*.8;
        if(vP>2.5&&vL.y>-.09) gl=ln(length(vL.xy-vec2(.001,-.056))-.0225,.0008);
        alb*=1.-gl*.75; }
      else if(id==3.){ float cr=mix((ax+vL.y*.16+vL.z*.2)*1.,atan(vL.x+.012,vL.y-.06)*.10,smoothstep(.170,.215,vL.y))+sign(vL.x)*3.; float s=vn(vec2(cr*2100.,vL.y*16.))*.6+vn(vec2(cr*620.,vL.y*9.))*.4; alb*=.40+1.15*s; alb=mix(alb,alb*1.35+vec3(.0,.06,.10),smoothstep(.55,.85,s)*.8); }
      vec3 c=shade(alb,N,vW,ro,me,sss);
      // light runs through the drawings with the music: every kick, and a sweep from the heart to the fingertips
      float along=vP<.5?.1:vP<1.5?.25:vP<2.5?.25-vL.y*.8:.72-vL.y*1.5; float sw=exp(-pow((along-uSweep*1.3)*6.,2.));
      vec3 gc=mix(ICE,uGlow,.45*uEcl); if(id==1.) c+=alb*ICE*.16*uEcl; if(id==3.) c+=alb*(.34+.30*uPulse+.5*uEcl); if(id==5.){ float hd=step(.5,vP)*step(vP,1.5)*step(ax,.02); c=gc*mix(.45+uPulse*2.2+uClap*1.6+sw*1.2+uFire*1.2,.12+uMouth*4.2,hd); }
      c+=gc*gl*(.10+uPulse*(.55+1.6*uEcl)+sw*(1.0+1.4*uEcl)+uClap*(vP>1.5?1.5:.2))*(.55+uFire*.9);
      gl_FragColor=vec4(finish(c+em,vW),1.); }`,
  });

  /* ── sheer cloth: hangs from the arms and flies from the head ── */
  const sheets = [], sheet = (n, m, col, edge, a, order, kind = 0) => {
    const g = new THREE.BufferGeometry(), P = new Float32Array(n * m * 3), X = new Float32Array(n * m * 3), uv = [], ix = []; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) uv.push(i / (n - 1), j / (m - 1)); for (let j = 0; j < m - 1; j++) for (let i = 0; i < n - 1; i++) { const k = j * n + i; ix.push(k, k + 1, k + n, k + 1, k + n + 1, k + n); }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    const q = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: Object.assign({ col: { value: new THREE.Color(...col) }, edge: { value: new THREE.Color(...edge) }, al: { value: a }, kd: { value: kind } }, u), side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false,
      vertexShader: `varying vec2 q; varying vec3 vW; void main(){ q=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: G_COMMON + LIGHT + /* glsl */`uniform vec3 col,edge; uniform float al,kd; varying vec2 q; varying vec3 vW;
        void main(){ vec3 v=normalize(vW-cameraPosition), N=normalize(cross(dFdx(vW),dFdy(vW))); if(dot(N,v)>0.) N=-N; float g=1.-abs(dot(N,v)); vec3 c; float a;
          if(kd<.5){ float w=fbm(q*vec2(9.,14.)), tear=fbm(q*vec2(7.,4.)+3.7); vec3 al2=col*(.65+.9*w); c=shade(al2,N,vW,.95,0.,0.); float back=pow(max(dot(v,uSun),0.),8.); c+=al2*uSunC*uLight*back*1.6*(1.-uEcl);   // torn towards the hem
            float lim=.99-.34*tear*(1.+.9*sin(q.x*41.+sin(q.x*17.)*2.)*.5); a=al*(1.-smoothstep(lim-.012,lim,q.y))*(1.-smoothstep(.655,.675,fbm(q*vec2(13.,9.)+9.))*smoothstep(.35,.6,q.y)); c+=uGlow*uEcl*uPulse*.25*smoothstep(lim-.05,lim,q.y); }
          else { float s=vn(vec2(q.x*70.,q.y*2.5)), s2=vn(vec2(q.x*23.+4.,q.y*3.)); vec3 h=mix(col*.35,col*1.35+vec3(0.,.06,.10),s); c=shade(h,N,vW,.4,0.,.3)+h*(.34+.30*uPulse+.5*uEcl); float tip=.55+.45*s2; a=al*smoothstep(.25,.50,s+.45*(1.-q.y))*(1.-smoothstep(tip-.12,tip,q.y))*smoothstep(0.,.08,q.x)*smoothstep(1.,.92,q.x); }
          gl_FragColor=vec4(finish(c,vW),a); }`,
    })); q.frustumCulled = false; q.renderOrder = order; G.add(q); const o = { n, m, P, X, g, q, fresh: true }; sheets.push(o); return o;
  };
  const TORN = [.112, .086, .050], BLUE = [.008, .130, .86], veil = sheet(34, 18, TORN, TORN, 1, -8.95), hairL = sheet(20, 16, BLUE, BLUE, 1, -8.8, 1), hairR = sheet(20, 16, BLUE, BLUE, 1, -8.7, 1), wingL = sheet(24, 12, TORN, TORN, .97, -8.6), wingR = sheet(24, 12, TORN, TORN, .97, -8.5);
  function hang(o, top, drop, dt, t, wind, ph) {   // each row follows the one above, later and later
    const { n, m, P } = o; for (let i = 0; i < n; i++) { const a = i / (n - 1), T = top(a), L = drop(a) / (m - 1); P[i * 3] = T.x; P[i * 3 + 1] = T.y; P[i * 3 + 2] = T.z;
      for (let j = 1; j < m; j++) { const k = (j * n + i) * 3, h = k - n * 3, r = j / (m - 1), w1 = sin(t * 1.9 - r * 4.2 + a * 5 + ph), w2 = sin(t * 3.1 - r * 6 + a * 11 + ph * 2);
        let tx = wind.x * r + w1 * .16 * r + (T.fx || 0), ty = -1, tz = wind.z + w2 * .13 * r + cos(a * 26 + ph) * .26 + (T.fz || 0); const l = hyp(tx, ty, tz); tx = P[h] + tx / l * L; ty = P[h + 1] + ty / l * L; tz = P[h + 2] + tz / l * L; const f = o.fresh ? 1 : 1 - exp(-dt * mix(26, 11, r)); P[k] += (tx - P[k]) * f; P[k + 1] += (ty - P[k + 1]) * f; P[k + 2] += (tz - P[k + 2]) * f;
        const dx = P[k] - P[h], dy = P[k + 1] - P[h + 1], dz = P[k + 2] - P[h + 2], d = hyp(dx, dy, dz) || 1, q = L / d; if (d > L) { P[k] = P[h] + dx * q; P[k + 1] = P[h + 1] + dy * q; P[k + 2] = P[h + 2] + dz * q; } } }
    o.fresh = false; o.g.attributes.position.needsUpdate = true;
  }

  /* ── skin ── */
  let body = null;
  function build(q) {
    const cat = { position: [], normal: [], aL: [], aC: [], aK: [], aP: [], skinIndex: [], skinWeight: [] }, idx = []; let base = 0; const put = (m, off, part, s, wf) => {
      const n = m.pos.length / 3; for (let i = 0; i < n; i++) { const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2]; cat.position.push(x * s + off[0], y + off[1], z + off[2]); cat.normal.push(m.nor[i * 3] * s, m.nor[i * 3 + 1], m.nor[i * 3 + 2]); cat.aL.push(x, y, z); cat.aC.push(m.col[i * 3], m.col[i * 3 + 1], m.col[i * 3 + 2]); cat.aK.push(m.prop[i * 3], m.prop[i * 3 + 1], m.prop[i * 3 + 2]); cat.aP.push(part);
        const w = wf(x, y, z).filter(e => e[1] > .001).sort((a, b) => b[1] - a[1]).slice(0, 4); while (w.length < 4) w.push([0, 0]); const sum = w.reduce((a, e) => a + e[1], 0); for (const e of w) { cat.skinIndex.push(e[0]); cat.skinWeight.push(e[1] / sum); } }
      for (let i = 0; i < m.idx.length; i += 3) s > 0 ? idx.push(m.idx[i] + base, m.idx[i + 1] + base, m.idx[i + 2] + base) : idx.push(m.idx[i] + base, m.idx[i + 2] + base, m.idx[i + 1] + base); base += n; };
    put(q.torso, [0, 0, 0], 0, 1, (x, y) => { const c = ss(.04, .26, y), k = ss(.44, .52, y), h = ss(.53, .60, y), a = ss(.085, .175, abs(x)) * ss(.30, .37, y) * .55 * (1 - k); return [[0, 1 - c], [1, c * (1 - k) * (1 - a)], [2, k * (1 - h)], [3, k * h], [x > 0 ? arms[0].id : arms[1].id, c * a]]; });
    put(q.head, [0, .56, -.005], 1, 1, (x, y, z) => { const h = ss(-.10, .05, y); return [[3, h], [2, 1 - h]]; });
    for (const A of arms) { const o = [SH[0] * A.s, SH[1], SH[2]], b = A.id;
      put(A.s > 0 ? q.armL : q.armR, o, A.s > 0 ? 2 : 2.2, A.s, (x, y) => { const c = ss(.03, -.05, y), e = ss(-UP + .035, -UP - .035, y), w = ss(-UP - FO + .022, -UP - FO - .012, y); return [[1, (1 - c) * .5], [b, (1 - e) * (.5 + .5 * c)], [b + 1, e * (1 - w)], [b + 2, e * w]]; });
      put(A.s > 0 ? q.handL : q.handR, [o[0], o[1] - UP - FO, o[2]], A.s > 0 ? 3 : 3.2, A.s, (x, y, z) => { let bi = 0, bd = 9, bt = 0; FING.forEach((F, i) => { for (let k = 0; k < 3; k++) { const a = F[k], c = F[k + 1], dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2], l2 = dx * dx + dy * dy + dz * dz, t = cl(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / l2), d = hyp(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t); if (d < bd) { bd = d; bi = i; } } });
        const F = FING[bi], sd = k => { const a = F[k], c = F[k + 1], l = hyp(c[0] - a[0], c[1] - a[1], c[2] - a[2]); return ((x - a[0]) * (c[0] - a[0]) + (y - a[1]) * (c[1] - a[1]) + (z - a[2]) * (c[2] - a[2])) / l; }; const r = bi === 4 ? .012 : .0085, a0 = ss(-r, r, sd(0)), a1 = ss(-.0065, .0065, sd(1)), a2 = ss(-.0055, .0055, sd(2)), B = b + 3 + bi * 3; const w = ss(.022, -.012, y); return [[b + 1, (1 - a0) * (1 - w)], [b + 2, (1 - a0) * w], [B, a0 * (1 - a1)], [B + 1, a0 * a1 * (1 - a2)], [B + 2, a0 * a1 * a2]]; }); }
    const g = new THREE.BufferGeometry(); for (const k in cat) { const n = { aP: 1, skinIndex: 4, skinWeight: 4 }[k] || 3; g.setAttribute(k, k === 'skinIndex' ? new THREE.Uint16BufferAttribute(cat[k], 4) : new THREE.Float32BufferAttribute(cat[k], n)); } g.setIndex(idx);
    hips.updateMatrixWorld(true); const sk = new THREE.Skeleton(bones, bones.map(b => { const m = new M4(); let c = b; m.identity(); const chain = []; while (c && c !== G) { chain.push(c); c = c.parent; } for (const e of chain.reverse()) m.multiply(new M4().makeTranslation(e.position.x, e.position.y, e.position.z)); return m.invert(); }));
    body = new THREE.SkinnedMesh(g, mat); body.frustumCulled = false; body.renderOrder = -9; body.bindMode = 'detached'; body.bindMatrixInverse.identity(); G.add(body); body.skeleton = sk; body.bindMatrix.identity();
    // bones live in world space through G; undo G here so that modelMatrix applies once
    body.onBeforeRender = () => { }; const last = wingR.q; last.onAfterRender = r => { const gl = r.getContext(); gl.clear(gl.DEPTH_BUFFER_BIT); };   // she is as far as the sky: everything else draws over her
    sk.update = () => { const m = new M4(), inv = new M4().copy(G.matrixWorld).invert(); for (let i = 0; i < bones.length; i++) { m.multiplyMatrices(inv, bones[i].matrixWorld).multiply(sk.boneInverses[i]); m.toArray(sk.boneMatrices, i * 16); } if (sk.boneTexture) sk.boneTexture.needsUpdate = true; };
    api.ready = true;
  }

  /* ── poses ── targets for her left (+x) and right hand; sn = where the sun is in her space */
  const C = { open: [.05, .04, .06, .10, .08], soft: [.10, .20, .30, .38, .15], mudra: [.16, .62, .26, .10, .62], cup: [.34, .32, .34, .40, .25], reach: [.03, .16, .28, .40, .12], claw: [.62, .60, .62, .66, .45], fist: [1, 1, 1, 1, .9], fan: [0, 0, 0, 0, 0] };
  const H = (x, y, z, F, P, c = 'soft', sp = .3, pole = [.8, -.75, -.25]) => [x, y, z, ...F, ...P, ...C[c], sp, ...pole], flip = h => { const q = h.slice(); for (const i of [0, 3, 6, 15]) q[i] = -q[i]; return q; };
  const E = (o = {}) => [o.p ?? .16, o.y ?? 0, o.r ?? 0, o.lean ?? 0, o.tw ?? 0, o.side ?? 0, o.up ?? 0, o.fw ?? 0, o.lid ?? .80, o.smile ?? 0];
  const two = (h, e) => [...h, ...flip(h), ...E(e)], LR = (l, r, e) => [...l, ...flip(r), ...E(e)];   // the right hand is written as if it were the left
  const swap = f => s => { const v = f(s), L = v.slice(0, 18), R = v.slice(18, 36), e = v.slice(36); e[1] *= -1; e[2] *= -1; e[4] *= -1; e[5] *= -1; return [...flip(R), ...flip(L), ...e]; };
  const POSE = {
    sleep: s => two(H(.09, .30, .16, [-.75, .55, .25], [-.2, -.2, -1], 'soft', .1), { p: .62, lid: 0, lean: .10 }),
    cradle: s => two(H(.135, s.y - .150, s.z - .03, [.22, .93, .22], [-.93, .25, .1], 'cup', .35), { p: .34, lid: .72 }),
    under: s => two(H(.085, s.y - .175, s.z - .11, [-.18, .20, .95], [-.05, .97, -.2], 'cup', .3), { p: .40, lid: .55 }),
    lift: s => two(H(.235, .40, .30, [.42, .42, .80], [-.12, .90, -.42], 'soft', .5), { p: .02, lid: .85, lean: -.05 }),
    wide: s => two(H(.455, .455, .06, [.80, .58, .15], [-.10, -.05, 1], 'open', .8), { p: .06, lean: -.08 }),
    vee: s => two(H(.300, .650, .06, [.34, .92, .12], [-.15, -.05, 1], 'open', .6, [.95, -.4, -.2]), { p: -.02, lean: -.07 }),
    push: s => two(H(.165, .400, .50, [.16, .97, .10], [-.05, -.08, 1], 'fan', .9, [.9, -.6, 0]), { p: .20, lean: .10, fw: .03 }),
    pray: s => two(H(.024, .455, .20, [-.02, .99, .10], [-1, 0, .05], 'open', 0, [1, -.35, 0]), { p: .26, lid: .35 }),
    cover: s => LR(H(.135, s.y - .02, s.z + .115, [-.97, .22, .02], [.05, .05, -1], 'soft', .3), H(.135, s.y + .045, s.z + .150, [-.97, .10, .02], [.05, .05, -1], 'soft', .3), { p: .46, lid: .12, lean: .06 }),
    grip: s => two(H(.130, s.y - .055, s.z + .075, [-.50, .62, .55], [-.80, -.05, -.55], 'claw', .5), { p: .52, lid: 0, lean: .10, up: -.02 }),
    reachR: s => LR(H(.085, .345, .125, [-.92, .35, .05], [.05, .05, -1], 'soft', .2), H(.150, .285, .66, [-.14, .70, .70], [-.10, -.70, .70], 'reach', .75, [.9, -.5, 0]), { p: .24, y: .06, r: .06, lean: .20, tw: .30, fw: .11, smile: .5 }),
    reach2: s => two(H(.185, .290, .64, [-.16, .66, .73], [-.14, -.72, .68], 'reach', .75, [.9, -.5, 0]), { p: .22, lean: .20, fw: .12, smile: .3 }),
    diagL: s => LR(H(.335, .640, .06, [.40, .90, .15], [-.25, -.1, .96], 'mudra', .5, [.95, -.4, -.2]), H(.350, .235, .17, [.80, -.05, .55], [-.15, .93, .30], 'soft', .4), { p: .10, y: .22, r: -.12, side: .10, tw: .14 }),
    frameL: s => LR(H(.115, .815, .05, [-.80, .52, .12], [-.1, -.55, .80], 'mudra', .4, [1, -.1, -.1]), H(.135, .505, .150, [-.93, .28, .10], [-.10, -.95, .1], 'mudra', .4, [.9, -.7, 0]), { p: .10, y: -.16, r: .14, side: -.05, smile: .5 }),
    veilL: s => LR(H(.120, .578, .165, [-.98, .16, .05], [0, .05, -1], 'open', .15, [.9, -.6, .1]), H(.330, .300, .17, [.62, -.35, .68], [-.2, .90, .35], 'soft', .4), { p: .14, y: -.10, r: -.05, lid: .92 }),
    profL: s => LR(H(.430, .500, .07, [.70, .70, .10], [-.55, .15, .82], 'mudra', .5), H(.030, .455, .260, [-.22, .96, .15], [-.90, -.1, .40], 'mudra', .4, [.95, -.4, 0]), { p: .08, y: .32, tw: .22, side: .05 }),
    lowL: s => LR(H(.255, .260, .32, [.45, -.05, .90], [-.1, .97, .1], 'soft', .5), H(.085, .345, .125, [-.92, .35, .05], [.05, .05, -1], 'soft', .2), { p: .30, y: .12, r: -.10, lid: .7, smile: .4 }),
    halo: s => two(H(.285, .620, .10, [-.10, .97, .15], [-.75, .10, .62], 'soft', .5, [.95, -.45, -.1]), { p: .02, lean: -.04 }),
    god: s => two(H(.375, .330, .22, [.55, .42, .72], [-.15, .55, .82], 'open', .8), { p: .10, lean: -.03 }),
  };
  for (const [a, b] of [['diagL', 'diagR'], ['frameL', 'frameR'], ['veilL', 'veilR'], ['profL', 'profR'], ['lowL', 'lowR'], ['reachR', 'reachL']]) POSE[b] = swap(POSE[a]);

  /* ── the dance ── [first bar, beats per pose, beats of travel, poses…]; travel ends on the beat */
  const SCORE = [
    [0, 16, 4, 'sleep'], [4, 4, 1.6, 'cradle', 'lift', 'cradle', 'under'],
    [8, 2, 1, 'diagL', 'diagR', 'frameL', 'frameR', 'profL', 'profR', 'veilL', 'wide'],
    [12, 4, 1.6, 'lift', 'reachR', 'lowL', 'reachL'],
    [16, 2, .9, 'frameL', 'profR', 'frameR', 'profL', 'diagL', 'lowR', 'diagR', 'pray'],
    [20, 4, 1.6, 'lift', 'veilR', 'reachR', 'wide'],
    [24, 2, .8, 'profL', 'veilL', 'profR', 'veilR', 'diagL', 'diagR', 'pray', 'wide'],
    [28, 1, .55, 'diagL', 'frameL', 'diagR', 'frameR', 'pray', 'push', 'pray', 'wide', 'profL', 'profR', 'frameL', 'frameR', 'pray', 'vee', 'pray', 'push'],
    [32, 8, 5, 'under', 'lift'], [34, 8, 4, 'vee', 'reach2'],
    [36, 4, 3, 'cradle', 'pray', 'cover', 'grip'],
    [40, 2, .22, 'wide'], [40.5, 2, .7, 'reach2', 'pray', 'push'], [42, 1, .55, 'diagL', 'diagR', 'frameL', 'frameR', 'pray', 'push', 'pray', 'wide'],
    [44, 2, .8, 'profL', 'frameL', 'profR', 'frameR'], [46, 4, 1.5, 'reachR', 'veilL'],
    [48, 1, .55, 'profL', 'diagL', 'profR', 'diagR', 'pray', 'wide', 'pray', 'vee', 'frameL', 'veilL', 'frameR', 'veilR', 'pray', 'push', 'pray', 'reach2'],
    [52, 2, .85, 'wide', 'pray', 'reachL', 'lowR', 'reachR', 'lowL', 'pray', 'push'],
    [56, 4, 1.6, 'vee', 'wide', 'reachR', 'lift'],
    [60, 1, .55, 'diagL', 'frameL', 'diagR', 'frameR', 'pray', 'push', 'pray', 'wide', 'profL', 'veilL', 'profR', 'veilR', 'pray', 'vee', 'pray', 'push'],
    [64, 8, 5, 'cradle', 'lift', 'reach2', 'under'], [70, 4, 2.6, 'vee', 'wide'], [72, 4, 3, 'cradle', 'pray', 'cover', 'grip'],
    [76, 4, .22, 'god'], [77, 2, .7, 'halo', 'push'], [78, 1, .55, 'pray', 'god', 'pray', 'vee', 'diagL', 'diagR', 'pray', 'push'],
    [80, 2, .8, 'diagL', 'diagR', 'frameL', 'frameR'], [82, 4, 1.5, 'reachR', 'halo'],
    [84, 1, .55, 'profL', 'frameL', 'profR', 'frameR', 'pray', 'wide', 'pray', 'god', 'diagL', 'veilL', 'diagR', 'veilR', 'pray', 'vee', 'pray', 'push'],
    [88, 2, .85, 'god', 'pray', 'reachL', 'halo', 'reachR', 'halo', 'pray', 'push', 'wide', 'pray', 'profL', 'profR', 'frameL', 'frameR', 'pray', 'vee'],
    [96, 1, .5, 'diagL', 'diagR', 'pray', 'push', 'frameL', 'frameR', 'pray', 'wide', 'profL', 'profR', 'pray', 'push', 'pray', 'vee', 'pray', 'god'],
    [100, 4, 3, 'halo', 'lift'], [102, 8, 5, 'reach2'],
  ], QUIET = [[0, 8, 6, 'cradle', 'lift', 'lowL', 'lowR', 'vee', 'pray', 'reachR', 'under', 'profL', 'profR', 'lift', 'cradle', 'reach2', 'veilL', 'wide', 'pray']];
  const expand = (T, end) => { const K = []; T.forEach(([b0, n, mv, ...p], i) => { const e = (T[i + 1]?.[0] ?? end) * 4; for (let b = b0 * 4, k = 0; b < e - .01; b += n, k++) K.push({ b, mv, p: p[k % p.length] }); }); return K; };
  const SONG = expand(SCORE, 104), CALM = expand(QUIET, 32);
  function at(K, b, s, land = 0) {   // pose at beat b: still, then a move that lands on the next key with a small overshoot
    let i = 0, hi = K.length - 1; while (i < hi) { const m = (i + hi + 1) >> 1; if (K[m].b <= b) i = m; else hi = m - 1; }
    const a = POSE[K[i].p](s), n = K[i + 1], since = b - K[i].b, o = a.slice();
    if (since < 2 && i && K[i].mv < 2 && !land) { const p = POSE[K[i - 1].p](s), q = exp(-since * 5.2) * sin(since * 7.5) * .085; for (let k = 0; k < o.length; k++) o[k] += (a[k] - p[k]) * q; }
    if (n) { let t = cl((b - n.b + n.mv) / n.mv); if (t > 0) { const slow = n.mv > 1.8; t = slow ? t * t * t * (t * (6 * t - 15) + 10) : t * t * (1.6 - .6 * t) ; const z = POSE[n.p](s), arc = sin(t * PI) * .035; for (let k = 0; k < o.length; k++) o[k] = mix(o[k], z[k], t); o[1] += arc; o[19] += arc; } } return o;
  }

  /* ── the vocabulary ── each move is a function of the beat, so it can go on for ever and still land on every beat.
     v[0..17] left hand, [18..35] right hand, [36..45] head, trunk and face, then:
     46 hip x, 47 hip z, 48 hip roll, 49 hip yaw, 50 chest x, 51 chest z, 52/53 shoulders, 54 neck x */
  const NV = 55, X0 = { hx: 46, hz: 47, hr: 48, hy: 49, cx: 50, cz: 51, sl: 52, sr: 53, nx: 54 }, full = (v, x = {}) => { while (v.length < NV) v.push(0); for (const k in x) v[X0[k]] = x[k]; return v; };
  const flipAll = v => { const e = v.slice(36, 46); e[1] *= -1; e[2] *= -1; e[4] *= -1; e[5] *= -1; const q = v.slice(46); return [...flip(v.slice(18, 36)), ...flip(v.slice(0, 18)), ...e, -q[0], q[1], -q[2], -q[3], -q[4], q[5], q[7], q[6], -q[8]]; };
  const Wp = (x, k = .60) => x - k * sin(2 * PI * x) / (2 * PI), pulse = (x, k = 4) => exp(-((x % 1 + 1) % 1) * k), snap = (x, w = .42) => { const i = floor(x), f = x - i; return i + (f < 1 - w ? 0 : (t => t * t * (3 - 2 * t))((f - 1 + w) / w)); };
  const lerpV = (a, b, t, arc = 0) => { const o = new Array(NV); for (let i = 0; i < NV; i++) o[i] = a[i] + ((b[i] || 0) - (a[i] || 0)) * t; if (arc) { const q = sin(t * PI) * arc; o[1] += q; o[19] += q; o[2] += q * .6; o[20] += q * .6; } return o; };
  const P0 = (n, s) => full(POSE[n](s)), steps = (list, x, s, w = .5, arc = .03) => { const n = list.length, q = snap(x, w), i = floor(q), g = k => { const e = list[((k % n) + n) % n]; return typeof e === 'string' ? P0(e, s) : full(e(s)); }; const t = q - i, v = t > 0 ? lerpV(g(i), g(i + 1), t, arc) : g(i); if (t === 0) { const f = x - i, a = g(i - 1), b = v, k = exp(-f * 6) * sin(f * 8) * .10; for (let j = 0; j < 46; j++) v[j] = b[j] + (b[j] - a[j]) * k; } return v; };
  const FL = [.10, .20, .30, .38, .15];
  const MOVE = {
    // arms spread, a wave running from one hand through the shoulders to the other
    wave: (x, s) => { const a = PI * Wp(x, .62), arm = d => { const q = a - d; return H(.43, .475 + .095 * sin(q), .11, [.86, .52 * cos(q - .75), .18], [.45 * cos(q - .75), -.86, .25], 'open', .55, [.25, sin(q + 1.15) * .9 - .25, -.35]); };
      return full(LR(arm(0), arm(2.4), { p: .10 + .05 * cos(a), r: .14 * sin(a - 1.2), lean: -.04, side: .05 * sin(a - 1.2) }), { cx: .024 * sin(a - 1.2), hx: -.020 * sin(a - 1.2), sl: .022 * sin(a - .5), sr: .022 * sin(a - 1.9), nx: .012 * sin(a - 1.2) }); },
    // hips draw circles, one hand flowers overhead, the other at the waist
    hips: (x, s) => { const a = PI / 2 * Wp(x), c = cos(a), q = sin(a), w = PI * Wp(x, .3) * .5;
      return full(LR(H(.125 + .035 * q, .800 + .02 * c, .07, [-.55 + .5 * cos(w), .75, .25 + .45 * sin(w)], [-.2 + .5 * sin(w), -.15, .9], 'mudra', .5, [1, -.05, -.1]), H(.315 + .02 * c, .245 + .02 * q, .215, [.70, -.05 + .4 * sin(w + 1), .62], [-.1, .92, .3 + .4 * cos(w + 1)], 'soft', .5, [.7, -.6, -.6]), { p: .12, y: .14 * q, r: -.10 * q, lean: -.03, smile: .5 }), { hx: .060 * q, hz: .034 * c, hr: -.14 * q, hy: .16 * c, cx: -.018 * q, nx: -.010 * q }); },
    // two hands draw a lying eight before her breast, always opposite
    eight: (x, s) => { const a = PI / 2 * Wp(x, .65), h = d => { const q = a + d, c = cos(q), n = sin(q); return H(.175 + .125 * n, .425 + .085 * sin(2 * q), .33 + .08 * c, [.25 * n - .15, .86, .35 + .2 * c], [-.75 * c, .1 + .35 * cos(2 * q), .62], 'soft', .5, [.95, -.55, -.1]); };
      return full(LR(h(0), h(PI), { p: .18 + .05 * cos(2 * a), y: .16 * sin(a), r: .08 * cos(a), tw: .16 * sin(a) }), { cx: .020 * sin(a), hx: -.028 * sin(a), hr: .06 * sin(a), hy: -.10 * sin(a) }); },
    // shoulders shake twice to the beat while she leans from side to side
    shim: (x, s) => { const k = sin(4 * PI * x + .9), a = PI / 2 * Wp(x), l = sin(a), h = d => H(.335 + .02 * k * d, .345 + .06 * l * d, .245, [.78, .02 + .12 * k * d, .60], [-.12, .92, .32], 'open', .7, [.7, -.7, -.5]);
      return full(LR(h(1), h(-1), { p: .02, r: -.18 * l, lean: -.07 - .03 * cos(2 * a), side: .13 * l, smile: .8, tw: .035 * k }), { cx: .008 * k, sl: .030 * k, sr: -.030 * k, hx: -.05 * l, hr: .10 * l, nx: .018 * l }); },
    // both arms high, driven down on every beat
    pump: (x, s) => { const d = pulse(x, 3.6), sd = floor(x) % 2 ? -1 : 1, up = (1 - ((x % 1 + 1) % 1)) , f = floor(x / 4) % 2 ? 'open' : 'fist', h = q => H(.175 + .035 * d, .800 - .150 * d + .02 * q * sd, .11 + .05 * d, [.10, .98, .12 + .35 * d], [-.1, -.1, 1], f, .5, [1, -.25, -.05]);
      return full(LR(h(1), h(-1), { p: .02 + .20 * d, r: .06 * sd * d, lean: -.05 + .06 * d, side: .05 * cos(PI * Wp(x)), smile: .4 }), { hx: .030 * cos(PI * Wp(x)), hr: -.05 * cos(PI * Wp(x)), hz: -.02 * d, sl: -.03 * d + .02, sr: -.03 * d + .02 }); },
    // right angles: the hands build boxes, a new one on every beat
    tut: (x, s) => steps([
      () => LR(H(.075, .640, .235, [-1, .04, 0], [0, -1, .05], 'fan', 0, [1, .1, 0]), H(.075, .440, .235, [-1, .04, 0], [0, 1, .05], 'fan', 0, [1, -.2, 0]), { p: .12 }),
      () => LR(H(.235, .650, .160, [0, 1, 0], [0, 0, 1], 'fan', 0, [.6, -1, 0]), H(-.085, .420, .240, [-1, 0, 0], [0, -1, 0], 'fan', 0, [1, 0, 0]), { p: .12, y: .20 }),
      () => LR(H(.335, .615, .100, [1, .02, 0], [0, 1, 0], 'fan', 0, [.7, -1, 0]), H(.330, .300, .140, [1, .02, 0], [0, -1, 0], 'fan', 0, [.7, -.2, -1]), { p: .08, y: .30, side: .06 }),
      () => two(H(.050, .815, .080, [-.75, .66, 0], [-.4, -.5, .75], 'fan', 0, [1, .1, 0]), { p: .04, lean: -.03 }),
      () => LR(H(.330, .300, .140, [1, .02, 0], [0, -1, 0], 'fan', 0, [.7, -.2, -1]), H(.335, .615, .100, [1, .02, 0], [0, 1, 0], 'fan', 0, [.7, -1, 0]), { p: .08, y: -.30, side: -.06 }),
      () => LR(H(-.085, .420, .240, [-1, 0, 0], [0, -1, 0], 'fan', 0, [1, 0, 0]), H(.235, .650, .160, [0, 1, 0], [0, 0, 1], 'fan', 0, [.6, -1, 0]), { p: .12, y: -.20 }),
      () => two(H(.110, .640, .200, [0, 1, 0], [-1, 0, .1], 'fan', 0, [1, -.5, 0]), { p: .16 }),
      () => two(H(.330, .450, .130, [0, 1, 0], [0, 0, 1], 'fan', 0, [.5, -1, 0]), { p: .10, lean: -.05 })], x, s, .30, .012),
    // portraits, cut on the beat
    vogue: (x, s) => steps(['frameL', 'diagR', 'profL', 'veilR', 'frameR', 'diagL', 'profR', 'pray'], x, s, .46),
    vogue2: (x, s) => steps(['diagL', 'frameL', 'pray', 'wide', 'diagR', 'frameR', 'pray', 'vee'], x, s, .46),
    // open wide on one, clap overhead on two
    clap: (x, s) => { const o = .5 + .5 * cos(PI * Wp(x, .75)), h = H(.016 + .270 * o, .800 - .075 * o, .10, [.10 + .5 * o, .95, .05], [-1 + .55 * o, -.05, .25 + .8 * o], 'open', .2 + .5 * o, [1, -.2, -.05]); return full(two(h, { p: .06 - .06 * o, lean: -.05, r: .05 * sin(PI / 2 * x) }), { hx: .035 * sin(PI / 2 * Wp(x)), hr: -.06 * sin(PI / 2 * Wp(x)), sl: .02 * (1 - o), sr: .02 * (1 - o) }); },
    // wrists joined, turning about each other above the crown
    spiral: (x, s) => { const a = PI / 2 * Wp(x, .4), h = d => { const q = a + d; return H(.020 + .050 * cos(q), .830 + .020 * sin(q * .5), .10 + .05 * sin(q), [.55 * cos(q), .80, .45 * sin(q)], [-.65 * sin(q), .1, .75 * cos(q) + .3], 'mudra', .5, [1, -.12, 0]); };
      return full(LR(h(0), h(PI), { p: .04, r: .10 * sin(a), y: .10 * cos(a), side: .07 * sin(a), lean: -.03 }), { hx: -.055 * sin(a), hz: .02 * cos(a), hr: .12 * sin(a), hy: .12 * cos(a), cx: .02 * sin(a) }); },
    // the hair thrown in circles, hands on her hips
    whip: (x, s) => { const a = PI / 2 * x, c = cos(a), q = sin(a), h = H(.215, .185, .115, [-.65, -.35, .65], [-.75, .05, -.65], 'soft', .5, [1, .1, -.55]); return full(two(h, { p: .16 + .42 * c, r: .36 * q, y: .10 * q, lean: .09 * c, side: .10 * q, lid: .5 }), { cx: .020 * q, hx: -.022 * q, hr: .04 * q, nx: .02 * q, sl: .012 * q, sr: -.012 * q }); },
    // she reaches for us, closes her hand, and draws it to her heart
    pull: (x, s) => steps(['reachR', s => LR(H(.300, .330, .20, [.75, .1, .6], [-.1, .9, .3], 'soft', .5), H(.060, .390, .190, [-.80, .55, .15], [-.2, .1, -1], 'fist', 0, [1, -.5, -.1]), { p: .24, y: -.10, lean: -.06, tw: -.12, lid: .6 }), 'reachL', s => LR(H(.060, .390, .190, [-.80, .55, .15], [-.2, .1, -1], 'fist', 0, [1, -.5, -.1]), H(.300, .330, .20, [.75, .1, .6], [-.1, .9, .3], 'soft', .5), { p: .24, y: .10, lean: -.06, tw: .12, lid: .6 })], x / 2, s, .34, .02),
    // one arm holds the bow, the other draws the string
    bow: (x, s) => { const q = Wp(x / 2, .8), i = floor(q), f = q - i, t = f < .5 ? 0 : (f - .5) * 2, d = .5 - .5 * cos(PI * 2 * f); const v = full(LR(H(.450, .520, .12, [1, .12, .10], [0, -.25, 1], 'mudra', .4, [.3, -1, -.2]), H(-.20 + .43 * d, .490 + .02 * d, .235 - .05 * d, [-.96, .15, .15], [0, -.2, -1], 'claw', .1, [.8, .35, -.45]), { p: .10, y: .30, tw: .22 * d - .05, lean: -.02, side: .05 * d }), { cx: -.02 * d, hx: .03 * d, hy: .12 * d, sr: .012 * d }); return i % 2 ? flipAll(v) : v; },
    // hands rise like water from the sun, open above her and fall down the sides
    fountain: (x, s) => { const f = ((x / 8) % 1 + 1) % 1, up = ss(0, .42, f), dn = ss(.45, .97, f), th = mix(1.45, -.95, dn), a = dn > 0 ? [.40 * cos(th) + .03, .44 + .40 * sin(th), .10 + .10 * dn] : [.055 + .02 * sin(PI * up), mix(.17, .84, up), .27 - .17 * up]; const F = dn > 0 ? [.62 * cos(th - .4) + .1, .75 * sin(th * .8 + .15), .25] : [-.15, .95, .2], Pn = dn > 0 ? [-.15, -.55 * sin(th), .8] : [-.55 + .3 * up, .1, .30 + .6 * up]; const h = H(...a, F, Pn, 'soft', .4 + .3 * dn, [1, -.45, -.15]);
      return full(two(h, { p: mix(.36, -.08, up) + .34 * dn, lean: -.07 * up * (1 - dn), lid: mix(.55, .95, up) }), { cz: .018 * sin(2 * PI * f), sl: .022 * up * (1 - dn), sr: .022 * up * (1 - dn), hz: .02 * sin(2 * PI * f + 1) }); },
    // palms polish the sun, or the halo when it stands behind her
    orbit: (x, s) => { const b = s.z < 0, cy = b ? .60 : s.y + .02, cz = b ? .07 : s.z - .01, R = b ? .30 : .195, a = PI / 2 * Wp(x, .35), h = d => { const th = .25 + 1.05 * sin(a + d); return H(R * cos(th), cy + R * sin(th), cz, [-.65 * sin(th), .85 * cos(th), .35], [-cos(th), -sin(th), b ? .7 : .12], 'cup', .5, [1, -.5, -.3]); };
      return full(LR(h(0), h(PI), { p: b ? .06 : .32, r: .12 * sin(a), side: .06 * sin(a), y: .06 * sin(a) }), { cx: .016 * sin(a), hx: -.035 * sin(a), hr: .07 * sin(a), hz: .015 * cos(a) }); },
    // a wave from the hips through the breast into the head
    ripple: (x, s) => { const a = PI / 2 * Wp(x, .5), r = .5 - .5 * cos(a), h = H(.150 + .03 * sin(a), .235 + .36 * r, .205 - .03 * r, [-.42, .82, .35], [-.85, .05, -.35 + .5 * r], 'soft', .4, [1, -.35, -.35]); return full(two(h, { p: .16 + .24 * sin(a - 1.7), lean: .085 * sin(a - .8), lid: .7, smile: .4 }), { cz: .034 * sin(a - .55), hz: .042 * sin(a + .5), sl: .014 * sin(a - 1.1), sr: .014 * sin(a - 1.1) }); },
    // bent arms, one up one down, changing places on the beat
    lock: (x, s) => { const c = cos(PI * Wp(x, .88)), h = q => H(.330 - .02 * (1 - abs(q)), .455 + .175 * q, .115 + .10 * (1 - q * q), [.02, q * .95, .15 + .8 * (1 - q * q)], [-.05, .1, 1], 'fan', .1, [.62, -.9 + .3 * q, -.35]); return full(LR(h(c), h(-c), { p: .10, y: .12 * c, r: .08 * c, side: .06 * c }), { cx: .016 * c, hx: -.030 * c, hr: .06 * c, sl: .014 * c, sr: -.014 * c }); },
    // arms swept from side to side, fingers trailing
    sweep: (x, s) => { const a = PI / 2 * Wp(x, .45), q = sin(a), l = cos(a), h = d => H(.20 + d * .20 * q, .500 + .10 * abs(q) + .05 * l * d, .26 - .10 * abs(q), [.75 * q * d + .1 - .3 * l * d, .60, .35], [-.35 * d * l, -.35, .85], 'soft', .5, [.85, -.7, -.2]); return full(LR(h(1), h(-1), { p: .12, y: .26 * q, r: -.10 * q, tw: .20 * q, side: .09 * q }), { cx: .020 * q, hx: .050 * q, hr: -.10 * q, hy: .10 * q, nx: .012 * q }); },
    // the gift: from the sun to us and back
    offer: (x, s) => steps(['under', 'reach2', 'cradle', 'lift'], x / 2, s, .60, .02),
    // open and still, breathing out after the drop
    burst: (x, s) => { const v = lerpV(P0(s.z < 0 ? 'god' : 'wide', s), P0('vee', s), ss(1.2, 3.8, x)), k = exp(-max(x, 0) * 1.1); v[39] -= .10 * k; v[36] -= .12 * k; v[44] = 1.1; return v; },
    grip: (x, s) => P0('grip', s), cover: (x, s) => P0('cover', s),
    score: (x, s, b) => full(at(SONG, b, s)),
  };
  // which moves belong to which heat, and whether they are danced at half speed
  const KIND = { calm: ['fountain', 'ripple', 'orbit', 'offer', 'wave', 'hips', 'eight'], groove: ['wave', 'hips', 'eight', 'sweep', 'bow', 'orbit', 'shim', 'pull', 'ripple', 'vogue'], hot: ['tut', 'pump', 'vogue', 'clap', 'spiral', 'lock', 'whip', 'vogue2', 'shim', 'sweep', 'eight'] };
  /* the choreography: eight beats of a move, the same mirrored, eight of another, mirrored; every so often she turns to us */
  function choreograph(secs, seed = 1) {   // secs: { b, n (beats), k, drop }
    let z = seed * 7919 | 0; const R = () => { z = z + 0x6D2B79F5 | 0; let t = Math.imul(z ^ z >>> 15, 1 | z); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, out = [], used = [], bag = {}, put = (b, n, m, mir, sp = 1) => out.push({ b, n, m, mir, sp });
    const pick = k => { let q = bag[k]; if (!q?.length) q = bag[k] = KIND[k].map(m => [R(), m]).sort((a, b) => a[0] - b[0]).map(e => e[1]); let i = q.findIndex(m => !used.includes(m)); if (i < 0) i = 0; const m = q.splice(i, 1)[0]; used.push(m); if (used.length > 3) used.shift(); return m; };
    secs.forEach((S, si) => { let b = S.b; const e = S.b + S.n, next = secs[si + 1];
      if (S.k === 'score') { put(b, S.n, 'score'); return; }
      if (S.k === 'build') { const h = next?.drop ? min(1, S.n / 4) : 0; put(b, S.n - h, 'rise'); if (h) put(e - h, h, 'grip'); return; }
      if (S.drop) { const n = min(4, S.n); put(b, n, 'burst'); b += n; const m = pick(S.k); while (b < e - .01 && (b - S.b) % 8 > .01) { const n = min(4, e - b); put(b, n, m, 0); b += n; } }
      const calm = S.k === 'calm', len = calm ? 8 : S.k === 'hot' ? (S.e > .9 ? 4 : 8) : 8; let k = 0; while (b < e - .01) { const talk = k % 4 === 3, A = talk ? (calm ? 'offer' : 'pull') : pick(S.k); for (let q = 0; q < 2 && b < e - .01; q++) { const n = min(len, e - b); put(b, n, A, q, calm && A !== 'fountain' ? .5 : 1); b += n; } k++; } });
    return out;
  }
  MOVE.rise = (x, s, b, g) => { const u_ = cl(x / g.n), j = pulse(x * (u_ > .75 ? 2 : 1), 3), v = lerpV(P0('under', s), P0(s.z < 0 ? 'halo' : 'vee', s), ss(0, 1, u_ * .92 + .08 * snap(x, .5) / g.n)); v[1] += .02 * j; v[19] += .02 * j; v[39] -= .06 * u_; v[36] = mix(.34, -.10, u_); v[52] = v[53] = .02 * u_; v[46] = .03 * u_ * sin(PI * x); return v; };
  const evalSeg = (g, b, s) => { const v = MOVE[g.m]((b - g.b) * g.sp, s, b, g); return g.mir ? flipAll(v) : v; };
  function dance(SEG, b, s) {
    let i = 0, hi = SEG.length - 1; while (i < hi) { const m = (i + hi + 1) >> 1; if (SEG[m].b <= b) i = m; else hi = m - 1; }
    const g = SEG[i], n = SEG[i + 1]; let v = evalSeg(g, b, s); if (n) { const w = n.m === 'burst' ? .22 : n.m === 'grip' ? .5 : min(g.sp < 1 ? 2.4 : 1.1, g.n * .5), t = (b - n.b + w) / w; if (t > 0) v = lerpV(v, evalSeg(n, b, s), t * t * (3 - 2 * t), .02); } return v;
  }
  const isPull = (SEG, b) => { for (let i = SEG.length - 1; i >= 0; i--) if (SEG[i].b <= b) return SEG[i].m === 'pull' && floor((b - SEG[i].b) / 2) % 2 === 0; return false; };
  // our own song: the authored moments stay, the dance fills the rest
  const BR = (a, b, k, o) => ({ b: a * 4, n: (b - a) * 4, k, e: .8, ...o }), OWN = choreograph([BR(0, 8, 'score'), BR(8, 16, 'groove'), BR(16, 32, 'hot'), BR(32, 36, 'calm'), BR(36, 40, 'score'), BR(40, 48, 'hot', { drop: true }), BR(48, 52, 'hot', { e: 1 }), BR(52, 56, 'groove'), BR(56, 64, 'hot'), BR(64, 72, 'calm'), BR(72, 76, 'score'), BR(76, 84, 'hot', { drop: true }), BR(84, 88, 'hot', { e: 1 }), BR(88, 92, 'groove'), BR(92, 100, 'hot'), BR(100, 104, 'score')], 5), REST = choreograph([BR(0, 32, 'calm')], 3);
  let CH = null;   // choreography for a guest song

  /* ── the singer's mouth ── */
  const VOW = { a: 1, e: .62, i: .34, o: .7, u: .3, l: .22, m: 0, n: .10, h: .35, _: 0 };
  function mouth(bar, cues) { const PH = window.KumVoice?.PH; if (!PH) return 0; for (const [b0, name, g, k] of cues) { if (!g && cues === undefined) continue; const x = (bar - b0) * 4 / k, L = PH[name]; if (x < -.15 || x > L[L.length - 1][0]) continue; let i = 0; while (i < L.length - 1 && L[i + 1][0] <= x) i++; const v = q => VOW[q[2]] * (.45 + .55 * q[3]), n = L[i + 1], t = n ? ss(n[0] - .16, n[0], x) : 0; return max(.03, mix(v(L[i]), n ? v(n) : 0, t)); } return 0; }
  const QCUE = [[4, 'open', 1, 1.6], [12, 'aman', 1, 1.6], [20, 'open', 1, 1.6], [28, 'aman', 1, 1.6]];

  /* ── per frame ── */
  const T1 = new V3(), T2 = new V3(), T3 = new V3(), X = new V3(), Y = new V3(), Z = new V3(), W = new V3(), Mx = new M4(), Qa = new Q4(), Qb = new Q4(), Qc = new Q4(), sun = new V3(), inv = new M4(); let mo = 0, lid = 0, tall = 0; const CAMV = new V3();
  const basis = (q, x, y) => { Z.crossVectors(x, y); Mx.makeBasis(x, y, Z); return q.setFromRotationMatrix(Mx); };
  function arm(A, v, o, b, rip) {
    A.up.position.set(SH[0] * A.s, SH[1] - .18 + (o ? v[53] : v[52]), SH[2]); chest.updateWorldMatrix(true, false); inv.copy(G.matrixWorld).invert(); const S0 = T1.copy(A.up.position).applyMatrix4(chest.matrixWorld).applyMatrix4(inv).clone(), d = T2.set(v[o], v[o + 1], v[o + 2]).sub(S0); let L = d.length(); const R = (UP + FO) * .992; if (L > R) { d.multiplyScalar(R / L); L = R; } if (L < .12) { d.multiplyScalar(.12 / L); L = .12; }
    const w = S0.clone().add(d), n = d.clone().normalize(), ca = cl((UP * UP + L * L - FO * FO) / (2 * UP * L), -1, 1), h = UP * Math.sqrt(1 - ca * ca), pole = T3.set(v[o + 15], v[o + 16], v[o + 17]); pole.addScaledVector(n, -pole.dot(n)).normalize(); const el = S0.clone().addScaledVector(n, UP * ca).addScaledVector(pole, h);
    const ax = new V3().crossVectors(n, pole).normalize(), q0 = chest.getWorldQuaternion(Qa), g = G.quaternion.clone().invert(); q0.premultiply(g).invert();
    Y.copy(S0).sub(el).normalize(); const qu = basis(new Q4(), ax, Y); Y.copy(el).sub(w).normalize(); const qf = basis(new Q4(), ax, Y.clone());
    const F = new V3(v[o + 3], v[o + 4], v[o + 5]).normalize(), P = new V3(v[o + 6], v[o + 7], v[o + 8]); P.addScaledVector(F, -P.dot(F)).normalize(); const y = F.clone().negate(), x = new V3().crossVectors(y, P), qh = new Q4().setFromRotationMatrix(Mx.makeBasis(x, y, P));
    // half of the hand's roll is taken by the forearm
    const rel = qf.clone().invert().multiply(qh), tw = 2 * Math.atan2(rel.y, rel.w), tt = Math.atan2(sin(tw), cos(tw)); qf.multiply(Qb.setFromAxisAngle(W.set(0, 1, 0), tt * .55));
    A.up.quaternion.copy(q0).multiply(qu); A.fo.quaternion.copy(qu).invert().multiply(qf); A.ha.quaternion.copy(qf).invert().multiply(qh);
    const sp = v[o + 14]; A.f.forEach((f, i) => { const c = v[o + 9 + i] + rip[i]; if (i < 4) { f[0].rotation.set(-c * 1.25, 0, A.s * (sp - .25) * [.16, .04, -.06, -.17][i] * 1.4); f[1].rotation.x = -c * 1.55; f[2].rotation.x = -c * .85; } else { f[0].rotation.set(-c * .55, A.s * -c * .5, A.s * (-c * .75 + (sp - .3) * .30)); f[1].rotation.set(-c * .35, 0, A.s * -c * .55); f[2].rotation.set(-c * .3, 0, A.s * -c * .6); } });
    A.S = S0; A.E = el; A.W = w;
  }
  const TEK = [0, 0, 1, .22, 0, .25, 1, 0, 0, .3, .2, .3, 1, .2, .35, .45];
  function update(dt, t, bar, o) {   // o: { quiet, show, camera, from: 0..1 how far she has risen }
    if (!body || !o.show) { G.visible = false; return; }
    const cam = o.camera.position, d = U.uSun.value, F = o.feel, quiet = o.quiet, B = F ? F.B : quiet ? (bar % 32 + 32) % 32 * 4 : cl(bar, 0, 103.99) * 4, br = floor(B / 4), ph = (B % 1 + 1) % 1, s16 = ((floor(B * 4) % 16) + 16) % 16, halo = o.halo ?? (F ? F.halo : !quiet && bar >= 76);
    tall += ((o.tall || 0) - tall) * (1 - exp(-dt * 2)); const CAM = CAMV.set(0, mix(.19, .045, tall), mix(1.3, 1.22, tall));
    // stand on the horizon, facing us, with the sun between her hands (later: behind her head)
    const hz = hyp(d.x, d.z), fx = -d.x / hz, fz = -d.z / hz; G.quaternion.setFromAxisAngle(W.set(0, 1, 0), Math.atan2(fx, fz)); const ds = halo ? 1.72 : .95; sun.set(0, CAM.y + d.y * ds, CAM.z - hz * ds); G.position.copy(CAM).multiplyScalar(-S).applyQuaternion(G.quaternion).add(cam); G.visible = true;
    u.uS.value.set(cam.x + d.x * ds * S, cam.y + d.y * ds * S, cam.z + d.z * ds * S, ds * S);
    const K = F ? CH || REST : quiet ? REST : OWN, v = dance(K, B, sun), vf = dance(K, B - .12, sun), vh = dance(K, B + .08, sun);
    for (const k of [9, 10, 11, 12, 13, 14, 27, 28, 29, 30, 31, 32]) v[k] = vf[k]; for (const k of [36, 37, 38]) v[k] = vh[k];   // fingers a little late, the eyes a little early
    // the groove under the moves, all of it taken from the drums themselves
    const kick = F ? F.kick : !quiet && has.kick(br) && !(br % 8 === 7 && B % 4 >= 3), kp = F ? F.kp : kick ? exp(-ph * 4.2) : quiet ? .35 * exp(-(B % 4) * 1.2) : .10 * exp(-ph * 3), hat = F ? F.hat : !quiet && has.openHat(br) ? exp(-((ph + .5) % 1) * 4.5) : 0, cp = F ? F.cp : !quiet && has.clap(br) ? exp(-((B + 1) % 2 + 0) * 3.4) * ((B + 1) % 2 < 1 ? 1 : 0) : 0, side = floor(B) % 2 ? 1 : -1, sway = sin(B * PI / 2) , sl = sin(B * PI / 4);
    const stab = !F && !quiet && has.stab(br) ? [3, 6, 11].reduce((a, q) => { const x = B % 4 * 4 - q; return x >= 0 && x < 3 ? exp(-x * .9) * (q === 6 ? -1 : 1) : a; }, 0) : 0, arp = F ? F.arp : !quiet && has.arp(br);
    const build_ = F ? F.build : DROP(bar), hush = F ? F.hush : (bar % 1 >= .75 && (br === 39 || br === 75)) && !quiet;   // the silent beat before the drop: she does not move at all
    const g = hush ? 0 : 1;
    hips.position.set(sway * .008 * g + v[41] * .25 + v[46] * 1.3 * g, v[42] - .016 * kp * g + .006 - (1 - o.from) * .80 + (halo ? -.035 : 0), v[43] + (halo ? -.07 : 0) + .010 * hat + v[47] * g); chest.position.set(v[50] * 1.4 * g, .18, v[51] * 1.3 * g);
    hips.rotation.set(0, v[40] * .35 + sl * .03 + v[49] * g, -v[41] * .3 + sway * .015 * g + v[48] * g); chest.rotation.set(v[39] - .035 * kp * g + .02 * sin(t * .9), v[40] * .65 + side * .030 * hat - v[49] * .75 * g, -v[41] * .7 - sway * .025 * g + side * .020 * cp - v[48] * .85 * g);
    neck.position.x = v[54] * g + (stab * .020 + (kick ? side * .006 * exp(-ph * 5) : 0)); neck.rotation.set(v[36] * .35 - v[39] * .6, v[37] * .4 - v[40] * .5, v[38] * .5 + sway * .03 * g); head.rotation.set(v[36] * .65 + .060 * kp * g - .02 * hat, v[37] * .6 - v[40] * .5 + sl * .03, v[38] * .5 + sway * .035 * g + v[41] * .6);
    if (build_ > 0) { const q = build_ * build_ * .006 * g; hips.position.x += sin(t * 61) * q * .5; chest.rotation.z += sin(t * 53) * q * 1.6; }   // trembling through the riser
    G.updateMatrixWorld(true);
    // hands: wrists answer the claps, fingers the darbuka and the arpeggio, long arms ripple while they are wide
    const pulling = isPull(K, B), dar = F ? F.dar : !quiet && has.darbuka(br), rip = k => [0, 1, 2, 3, 4].map(i => { let r = .03 * sin(t * 1.3 + i * .8 + k * 2); if (dar && i < 4) { const e = TEK[s16], x = B * 4 % 1; if (e > .2 && s16 % 4 === (k ? i : 3 - i)) r += .30 * e * exp(-x * 2.2); } if (arp && i < 4) r += .15 * max(0, sin((B * 2 - i * .28 - k * .5) * PI)); if (pulling && kick) r += (i < 4 ? .34 : .2) * exp(-(((ph - i * .05) % 1 + 1) % 1) * 3.2); if (quiet) r += .08 * sin(B * PI / 4 - i * .5); return r * g; });
    for (const [k, off, sg] of [[0, 0, 1], [1, 18, -1]]) { const wide = ss(.22, .42, abs(v[off])); v[off] += sg * .010 * hat * g; v[off + 1] += (wide * .040 * sin(B * PI / 2 + k * PI * .5) - .010 * kp + .012 * cp) * g; v[off + 2] += .012 * kp * g; v[off + 4] += (.24 * cp + wide * .22 * sin(B * PI / 2 - .9 + k * PI * .5)) * g; v[off + 3] += sg * stab * .18; if (build_ > .3) { v[off] += sin(t * 57 + k) * .003 * build_ * g; } arm(arms[k], v, off, B, rip(k)); }
    G.updateMatrixWorld(true);
    // face
    const m = F ? F.mouth : quiet ? mouth(bar % 32, QCUE) : mouth(bar, window.KumVoice?.CUES || []); mo += (m - mo) * (1 - exp(-dt * 26)); u.uMouth.value = mo; const burst = F ? F.burst : quiet ? 0 : DROP.after(bar); let L = v[44]; if (!F && !quiet && bar < 8) L *= ss(7.75, 8, bar); if (m > .4) L *= 1 - .35 * ss(.4, 1, m); const bl = (B % 16) - 13.5; if (bl > 0 && bl < .5) L *= abs(bl / .5 * 2 - 1); L = max(L, burst * 1.25); lid += (L - lid) * (1 - exp(-dt * 22)); u.uLid.value = cl(lid, 0, 1.25);
    const fy = v[37] + v[40] * .2; u.uGaze.value.set(cl(-fy * .010, -.0028, .0028), cl((v[36] - .30) * .006 - .0004, -.0015, .0012));
    u.uPulse.value = kick ? exp(-ph * 4) : quiet ? .30 * exp(-(B % 4) * 1.1) : .12; u.uClap.value = cp; u.uSweep.value = quiet ? (B % 16) / 8 : (B % 4) / 2; u.uFire.value = halo ? 1 : cl(burst + (F ? .3 * F.e : bar > 40 && !quiet ? .10 : 0)); u.uHalo.value = halo ? 1 : 0;
    // cloth
    const wind = { x: .22 * sin(t * .5) + .14 * sway, z: -.35 }; const along = A => a => { const q = a < .5 ? T1.copy(A.S).lerp(A.E, a * 2) : T1.copy(A.E).lerp(A.W, (a - .5) * 1.0); q.y -= .020; q.z -= .030; return q; }, dp = a => .10 + .27 * sin(PI * (.12 + a * .80));
    hang(wingL, along(arms[0]), dp, dt, t, wind, 0); hang(wingR, along(arms[1]), dp, dt, t, wind, 2);
    inv.copy(G.matrixWorld).invert(); const CM = new M4().multiplyMatrices(inv, chest.matrixWorld), HM = new M4().multiplyMatrices(inv, head.matrixWorld);
    hang(veil, a => { const w = (a - .5) * 2, q = T1.set(w * .175, .255 - .045 * w * w, -.070 - .030 * (1 - w * w)).applyMatrix4(CM); q.fx = w * 1.35 + .25 * sin(t * .7); q.fz = -.30; return q; }, a => .74 - .16 * abs(a - .5), dt, t, { x: wind.x, z: -.35 }, 4);
    for (const [o, s, ph] of [[hairL, 1, 1], [hairR, -1, 5]]) hang(o, a => { const q = T1.set(s * (.074 + .020 * sin(a * PI)), .150 - a * .130, .058 - a * .085).applyMatrix4(HM); q.fx = s * (.95 + .5 * a) + .35 * sway; q.fz = .10 - .5 * a; return q; }, a => .40 - .10 * a, dt, t, { x: wind.x * 1.2 + s * .35, z: -.10 }, ph);
  }
  const DROP = b => max(cl((b - 36) / 4) * (b < 40 ? 1 : 0), cl((b - 72) / 4) * (b < 76 ? 1 : 0)); DROP.after = b => max(...[40, 76].map(d => b >= d ? exp(-(b - d) * 1.6) : 0));
  const api = { ready: false, G, u, POSE, SONG, CALM, MOVE, OWN, REST, choreograph, dance, learn: (secs, seed) => { CH = secs ? choreograph(secs, seed) : null; }, get CH() { return CH; }, build, update, sun, arms, bones, reset: () => sheets.forEach(s => s.fresh = true), get body() { return body; } };
  return api;
};
