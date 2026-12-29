// Four engines. The only things that differ are the lists below:
// where each cylinder sits (z, bank angle) and when it fires (degrees of crank, 0-720).
const mk=(order,bankOf,pinOf,step,extra)=>({order:order.join('-'),cyl:order.map((n,i)=>({n,fire:i*step,bank:bankOf(n),pin:pinOf(n)})),...extra});
export const ENGINES=[
 {order:'1-2 (uneven: 315° then 405°)',cyl:[{n:1,fire:0,bank:22.5,pin:0},{n:2,fire:315,bank:-22.5,pin:0}],idle:850,max:5600,pipe:.0105,bright:.32,inertia:1.0,pins:1},
 mk([1,3,4,2],n=>0,n=>n-1,180,{idle:950,max:7800,pipe:.0078,bright:.5,inertia:1.25,pins:4}),
 mk([1,8,4,3,6,5,7,2],n=>n%2?45:-45,n=>(n-1)>>1,90,{idle:750,max:6600,pipe:.0098,bright:.42,inertia:1.0,pins:4}),
 mk([1,7,5,11,3,9,6,12,2,8,4,10],n=>n<7?-30:30,n=>(n-1)%6,60,{idle:1000,max:8800,pipe:.0056,bright:.62,inertia:1.2,pins:6}),
];
// Sound: every cylinder releases a pressure pulse when its exhaust valve opens.
// Pulses run down that bank's pipe (a delay line that reflects), then out to your ears.
export class EngineSound{
 constructor(sr,e){this.sr=sr;this.rpm=0;this.throttle=0;this.thr=0;this.ph=0;this.N=8192;this.seed=7;this.rl=new Float32Array(16384);this.rr=new Float32Array(16384);this.w=0;this.set(e)}
 rnd(){this.seed=(this.seed*1664525+1013904223)>>>0;return this.seed/2147483648-1}
 set(e){this.e=e;const banks=[...new Set(e.cyl.map(c=>c.bank))];
  this.p=banks.map((b,i)=>({d:new Float32Array(this.N),lp:0,x1:0,dc:0,len:Math.round(e.pipe*this.sr*(1+i*.07)),lp2:0,b1:0,b2:0,out:0}));
  this.c=e.cyl.map((c,i)=>({fire:c.fire,b:banks.indexOf(c.bank),a:1,del:Math.round(this.sr*(.0002+.0011*((c.pin*37%11)/11))),prev:0}));
  this.rpm=Math.min(this.rpm,e.idle);this.cut=0;this.pop=0;this.lpL=this.lpR=0;this.nz=0;this.g=3.3/Math.sqrt(e.cyl.length/2)}
 render(L,R,n){const e=this.e,sr=this.sr,dt=1/sr,M=this.N-1;
  for(let i=0;i<n;i++){
   this.thr+=(this.throttle-this.thr)*dt*18;
   const k=this.rpm/e.max;
   if(this.rpm>e.max)this.cut=.045*sr;           // rev limiter: skip ignition for 45 ms
   const lit=this.cut>0?0:1;if(this.cut>0)this.cut--;
   const target=e.idle+(e.max*1.12-e.idle)*this.thr*lit;
   this.rpm+=(target-this.rpm)*dt*(target>this.rpm?1.25:1.7)*e.inertia;
   this.ph+=this.rpm*6*dt;if(this.ph>=720)this.ph-=720;
   const load=(.26+.74*this.thr)*(lit?1:.25),noise=this.rnd();this.nz+=(noise-this.nz)*.35;
   for(const p of this.p)p.in=0;
   for(const c of this.c){let a=this.ph-c.fire;if(a<0)a+=720;
    if(a<c.prev)c.a=1+.10*this.rnd()+(this.thr<.3?.10*this.rnd():0);  // no two bangs are equal
    c.prev=a;const x=a-130;
    if(x>0&&x<250){const s=(1-Math.exp(-x/5))*Math.exp(-x/(26+22*k))+.10*Math.sin(Math.PI*x/250);
     const p=this.p[c.b],v=s*c.a*load*(1+.42*this.nz*(.1+k*.6));p.d[(this.w+c.del)&M]+=v}}
   if(this.thr<.2&&k>.45&&this.rnd()>1-.00016*k)this.pop=1;       // overrun pops
   this.pop*=.9965;
   const out=[0,0];
   for(let j=0;j<this.p.length;j++){const p=this.p[j];
    const v=p.d[this.w&M]+(this.pop>.02?this.pop*this.nz*1.3:0);p.d[this.w&M]=0;
    const r=p.d2||(p.d2=new Float32Array(this.N));
    const back=r[(this.w-p.len)&M];p.lp+=(back-p.lp)*(.30+.35*k);
    const y=v-.62*p.lp;r[this.w&M]=y;                          // open pipe end: reflects upside down
    p.dc+=(y-p.dc)*.0035;const q=y-p.dc;                       // the ear hears changes, not pressure
    const edge=q-p.x1;p.x1=q;
    // muffler body: one low resonance
    const f=2*Math.sin(Math.PI*(88+70*k)/sr);p.b1+=f*p.b2;const h=q-p.b1-.55*p.b2;p.b2+=f*h;
    out[j]=q*.62+p.b2*.55+edge*(1.2+2.6*k)*e.bright}
   this.w=(this.w+1)&0x3fffffff;
   let l=this.p.length>1?out[0]*.78+out[1]*.42:out[0],r=this.p.length>1?out[1]*.78+out[0]*.42:out[0];
   const hiss=noise*.005*(.3+k)*(.3+this.thr);l+=hiss;r+=hiss;
   const cf=.16+.5*(.35*this.thr+.65*k)*(.5+e.bright);this.lpL+=(l-this.lpL)*cf;this.lpR+=(r-this.lpR)*cf;
   const g=this.g*(.62+.5*k);l=Math.tanh(this.lpL*g);r=Math.tanh(this.lpR*g);
   // small garage echo
   const w=this.w&16383,A=this.rl,B=this.rr,t=(ms)=>(w-Math.round(ms*sr/1000))&16383;
   const el=A[t(23)]*.5+B[t(41)]*.36+A[t(67)]*.2,er=B[t(29)]*.5+A[t(47)]*.36+B[t(73)]*.2;
   A[w]=l*.5+er*.42;B[w]=r*.5+el*.42;
   const on=Math.min(1,this.rpm/400);L[i]=(l*.72+el*.3)*on*.8;R[i]=(r*.72+er*.3)*on*.8}}
}
import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
const D=Math.PI/180,CR=.36,ROD=1.3,BORE=.43,DECK=1.98;
export class Scene3D{
 constructor(cv,opt={}){this.opt=opt;const r=this.r=new T.WebGLRenderer({canvas:cv,antialias:true,preserveDrawingBuffer:!!opt.rec});r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.05;
  const s=this.s=new T.Scene();s.background=new T.Color('#0b0c0f');s.fog=new T.Fog('#0b0c0f',15,34);
  s.environment=new T.PMREMGenerator(r).fromScene(new RoomEnvironment(),.03).texture;s.environmentIntensity=.5;
  this.cam=new T.PerspectiveCamera(30,1,.1,60);
  const k=new T.DirectionalLight('#fff1dd',2.6);k.position.set(5,8,6);const b=new T.DirectionalLight('#8fb0ff',1.0);b.position.set(-6,3,-5);s.add(k,b);
  this.fl=[0,1,2,3].map(()=>{const l=new T.PointLight('#ff7a26',0,3.2,1.6);s.add(l);return l});
  const m=(c,ro,me,x={})=>new T.MeshStandardMaterial({color:c,roughness:ro,metalness:me,...x});
  this.m={steel:m('#c9ccd2',.24,1),dark:m('#565b66',.38,1),piston:m('#e2e4e8',.3,.95),ring:m('#23252a',.5,.8),brass:m('#d49a4a',.28,1),red:m('#c4261a',.38,.35),
   glass:new T.MeshStandardMaterial({color:'#a9c4e6',roughness:.08,metalness:.1,transparent:true,opacity:.07,side:T.DoubleSide,depthWrite:false}),
   head:m('#8d939e',.3,.9,{transparent:true,opacity:.1,depthWrite:false})};
  const fl=new T.Mesh(new T.CircleGeometry(14,64),m('#0c0d10',.95,0));fl.rotation.x=-Math.PI/2;fl.position.y=-1.35;s.add(fl);
  this.comp=new EffectComposer(r,new T.WebGLRenderTarget(8,8,{type:T.HalfFloatType,samples:4}));this.comp.addPass(new RenderPass(s,this.cam));this.bloom=new UnrealBloomPass(new T.Vector2(8,8),.32,.45,1.0);this.comp.addPass(this.bloom);this.comp.addPass(new OutputPass());}
 resize(w,h,d){this.r.setPixelRatio(d);this.r.setSize(w,h,false);this.comp.setPixelRatio(d);this.comp.setSize(w,h);this.cam.aspect=w/h;this.cam.updateProjectionMatrix()}
 setEngine(i){const e=this.e=ENGINES[i],M=this.m;if(this.g){this.s.remove(this.g);this.g.traverse(o=>{o.geometry&&o.geometry.dispose();if(o.userData.own)o.material.dispose()})}
  const G=this.g=new T.Group();this.s.add(G);const V=e.cyl.some(c=>c.bank),sp=1.12,len=e.pins*sp,z0=-(e.pins-1)*sp/2;this.len=len;
  const add=(p,geo,mat,x=0,y=0,z=0,rx=0,rz=0)=>{const o=new T.Mesh(geo,mat);o.position.set(x,y,z);o.rotation.set(rx,0,rz);p.add(o);return o};
  const cy=(a,b,h,s=40,open=false)=>new T.CylinderGeometry(a,b,h,s,1,open);
  // crankshaft
  const K=this.crank=new T.Group();G.add(K);
  const webS=new T.Shape();webS.absarc(0,CR,.2,0,Math.PI,false);webS.lineTo(-.27,-.02);webS.absarc(0,0,.62,Math.PI*1.08,Math.PI*1.92,false);webS.lineTo(.27,-.02);
  const web=new T.ExtrudeGeometry(webS,{depth:.12,bevelEnabled:true,bevelSize:.018,bevelThickness:.018,bevelSegments:2,curveSegments:28});
  for(let j=0;j<e.pins;j++){const c=e.cyl.find(c=>c.pin==j),ph=c.bank-c.fire,g=new T.Group();g.position.z=z0+j*sp;g.rotation.z=-ph*D;K.add(g);
   add(g,cy(.15,.15,.6),M.steel,0,CR,0,Math.PI/2);add(g,web,M.dark,0,0,-.4);add(g,web,M.dark,0,0,.28);}
  for(let j=0;j<=e.pins;j++)add(K,cy(.17,.17,.36),M.steel,0,0,z0-sp/2+j*sp,Math.PI/2);
  const fz=-len/2-.3;add(K,cy(.86,.86,.14,64),M.dark,0,0,fz,Math.PI/2);add(K,cy(.6,.6,.16,48),M.steel,0,0,fz,Math.PI/2);
  for(let a=0;a<48;a++){const t=a/48*Math.PI*2;add(K,new T.BoxGeometry(.05,.07,.13),M.steel,Math.cos(t)*.88,Math.sin(t)*.88,fz,0,t+Math.PI/2)}
  for(let a=0;a<8;a++){const t=a/8*Math.PI*2;add(K,cy(.045,.045,.2,12),M.brass,Math.cos(t)*.42,Math.sin(t)*.42,fz,Math.PI/2)}
  const pz=len/2+.22;add(K,cy(.42,.42,.16,48),M.red,0,0,pz,Math.PI/2);add(K,cy(.16,.16,.22,24),M.steel,0,0,pz,Math.PI/2);
  for(let a=0;a<5;a++){const t=a/5*Math.PI*2;add(K,cy(.075,.075,.175,16),M.ring,Math.cos(t)*.27,Math.sin(t)*.27,pz,Math.PI/2)}
  // cylinders
  const lobe=new T.Shape();lobe.absarc(0,0,.1,Math.PI,0,false);lobe.absarc(0,.13,.045,0,Math.PI,false);const lobeG=new T.ExtrudeGeometry(lobe,{depth:.12,bevelEnabled:false,curveSegments:16});
  const spring=(()=>{const pts=[];for(let a=0;a<=90;a++){const t=a/90;pts.push(new T.Vector3(Math.cos(t*31)*.075,t*.26,Math.sin(t*31)*.075))}return new T.TubeGeometry(new T.CatmullRomCurve3(pts),110,.013,6)})();
  this.c=e.cyl.map(c=>{const off=V?(c.bank>0?.12:-.12):0,g=new T.Group();g.position.z=z0+c.pin*sp+off;g.rotation.z=-c.bank*D;G.add(g);
   add(g,cy(BORE+.03,BORE+.03,1.0,48,true),M.glass,0,DECK-.5,0).renderOrder=3;
   const rg=new T.TorusGeometry(BORE+.03,.022,10,56);add(g,rg,M.steel,0,DECK,0,Math.PI/2);add(g,rg,M.steel,0,DECK-1,0,Math.PI/2);
   const P=new T.Group();g.add(P);add(P,cy(BORE-.012,BORE-.012,.26,48),M.piston,0,.09,0);for(const y of [.17,.11,.05])add(P,cy(BORE-.004,BORE-.004,.018,48),M.ring,0,y,0);
   add(P,cy(BORE-.03,BORE-.03,.16,48,true),M.piston,0,-.1,0);add(P,cy(.075,.075,.62,20),M.brass,0,-.06,0,Math.PI/2);
   const Rr=new T.Group();g.add(Rr);add(Rr,new T.BoxGeometry(.15,ROD-.25,.07),M.steel,0,ROD/2,0);add(Rr,new T.BoxGeometry(.085,ROD-.34,.1),M.dark,0,ROD/2,0);add(Rr,cy(.225,.225,.19,36),M.steel,0,0,0,Math.PI/2);add(Rr,cy(.125,.125,.17,28),M.steel,0,ROD,0,Math.PI/2);
   for(const x of [-.19,.19])add(Rr,cy(.035,.035,.2,12),M.brass,x,-.02,0);
   const fm=new T.MeshBasicMaterial({color:'#ff8a30',transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false});const F=add(g,cy(BORE-.02,BORE-.02,1,40),fm,0,DECK,0);F.userData.own=1;F.renderOrder=4;
   const out=c.bank<0?-1:1,val=[-1,1].map(s=>{const v=new T.Group();v.position.set(s*.19,DECK,0);v.rotation.z=-s*.13;g.add(v);const mv=new T.Group();v.add(mv);add(mv,cy(.045,.165,.05,28),s==out?M.brass:M.steel,0,-.005,0);add(mv,cy(.024,.024,.62,12),M.steel,0,.31,0);add(mv,cy(.095,.095,.03,24),M.dark,0,.6,0);const sg=add(v,spring,M.red,0,.31,0);
     const cam=new T.Group();cam.position.set(0,.86,0);v.add(cam);add(cam,lobeG,M.steel,0,0,-.06);add(v,cy(.06,.06,sp*.98,20),M.dark,0,.86,0,Math.PI/2);return{mv,sg,cam,ex:s==out}});
   // header pipe with its own heat
   const hm=new T.MeshStandardMaterial({color:'#6a5a4c',roughness:.34,metalness:1,emissive:'#ff3c08',emissiveIntensity:0});
   const zc=(z)=>z,dz=(-(z0+c.pin*sp)*.35),pts=[[.33*out,DECK+.12,0],[.72*out,DECK+.16,0],[1.02*out,DECK-.12,dz*.1],[1.1*out,DECK-.75,dz*.5],[1.12*out,DECK-1.3,dz]].map(p=>new T.Vector3(...p));
   const pipe=add(g,new T.TubeGeometry(new T.CatmullRomCurve3(pts),44,.115,16),hm);pipe.userData.own=1;
   return{...c,g,P,Rr,F,fm,val,hm,heat:0}});
  // collectors + ghost heads
  const banks=[...new Set(e.cyl.map(c=>c.bank))];for(const b of banks){const g=new T.Group();g.rotation.z=-b*D;G.add(g);const o=b<0?-1:1;
   const L=Math.max(.9,len*.72);const q=add(g,new T.CapsuleGeometry(.2,L,8,24),M.steel,1.13*o,DECK-1.38,V&&e.pins==1?0:-.1,Math.PI/2);
   const h=add(g,new T.BoxGeometry(.98,.3,len-.06),M.head,0,DECK+.17,V?(b>0?.12:-.12):0);h.renderOrder=2}
  this.V=V;this.dist={1:10.4,4:12.9,6:16.4}[e.pins]*(V?1:.92);G.position.y=e.pins==1?-.38:V?0:-.05;}
 draw(th,k,thr,yaw,dt){const flash=[];this.crank.rotation.z=-th*D;
  for(const c of this.c){const a=((th-c.fire)%720+720)%720,s=a*D,y=CR*Math.cos(s)+Math.sqrt(ROD*ROD-(CR*Math.sin(s))**2);c.P.position.y=y;
   c.Rr.position.set(CR*Math.sin(s),CR*Math.cos(s),0);c.Rr.rotation.z=Math.atan2(CR*Math.sin(s),y-CR*Math.cos(s));
   const top=y+.22,h=Math.max(.02,DECK-top);const f=k>.02?Math.exp(-a/70)*(.35+.65*Math.max(k,thr)):0;c.f=f;c.F.scale.y=h;c.F.position.y=top+h/2;c.fm.opacity=Math.min(.9,f);c.fm.color.setRGB(1.5+1.2*f,.45+.6*f,.08+.2*f);
   if(f>.05)flash.push([f,c]);
   for(const v of c.val){const o=v.ex?a-130:a-345,l=o>0&&o<240?Math.sin(Math.PI*o/240):0;v.mv.position.y=-.13*l;v.sg.scale.y=1-.4*l;v.cam.rotation.z=Math.PI+(o-120)*D/2;}
   const blow=a>130&&a<400?Math.exp(-(a-130)/90):0;c.heat+=((k*k*1.1)-c.heat)*Math.min(1,dt*1.6);c.hm.emissiveIntensity=c.heat*1.1+blow*(.15+1.5*k*k);}
  flash.sort((a,b)=>b[0]-a[0]);this.fl.forEach((l,i)=>{const x=flash[i];if(x){const p=new T.Vector3(0,DECK-.15,0);x[1].g.localToWorld(p);l.position.copy(p);l.intensity=x[0]*3.2}else l.intensity=0});
  const asp=this.cam.aspect,d=this.dist*Math.max(1,.70/asp)*(this.opt.zoom||1);this.s.fog.near=d;this.s.fog.far=d+19;const sh=(1-Math.min(1,.25+k))*0+k*k*.012;
  this.cam.position.set(Math.sin(yaw)*d+Math.sin(th*.31)*sh,2.6+d*.16+Math.sin(th*.47)*sh,Math.cos(yaw)*d);this.cam.lookAt(0,(this.opt.look??.78),0);this.comp.render(dt)}
}
