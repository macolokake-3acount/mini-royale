// @ts-nocheck
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildPBRTextures } from "./pbrTextures";
import {
  detectSoftwareGl,
  mundoPBR,
  swayPBR,
  createTerrainMaterial,
  createWaterMaterial,
  createSkyMaterial,
  createStormMaterial,
} from "./shaders";
import { AchievementManager } from "./achievements";
import {
  NetClient,
  type NetLootEntry,
  type NetMatchPlayer,
  type NetMatchStartPayload,
  type NetPartyMember,
  type NetPartyState,
} from "./netClient";
import { InputManager, type GamepadLayout, type InputMode, type InputPreference } from "./inputManager";
import { Canvas2DFallback, create2DThumb, detectWebGLSupport } from "./canvas2dFallback";
import {
  addCloudFriend,
  listCloudFriends,
  loadOrCreateCloudProfile,
  removeCloudFriend,
  respondToCloudInvite,
  saveCloudProfileImmediate,
  scheduleCloudSave,
  searchPlayerDirectory,
  sendCloudPartyInvite,
  signInWithGooglePopup,
  signOutAccount,
  subscribeAuth,
  subscribeIncomingInvites,
  type CloudInvite,
  type CloudUserProfile,
  type FriendRecord,
} from "./firebaseClient";

export function startMiniRoyale() {
let disposed=false,rafId=0,net:any=null,ach:any=null;const _ev:Array<[EventTarget,string,any,any]>=[];const on=(t:EventTarget,ev:string,fn:any,opt?:any)=>{t.addEventListener(ev,fn,opt);_ev.push([t,ev,fn,opt])};
const withMapSeed=(seed:number,fn:()=>void)=>{let s=seed>>>0;const prev=Math.random;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296};try{fn()}finally{Math.random=prev}};
const R=480,$=id=>document.getElementById(id),V=(x,y,z)=>new THREE.Vector3(x,y,z);
const TH=2.6,MTN=[[130,85,48,28],[-135,-35,58,32],[5,140,44,28],[70,-135,54,30],[-125,135,40,26],[295,120,48,34],[-305,45,56,36],[35,315,46,34],[-225,-215,60,38],[235,-245,40,30],[-20,-310,50,34],[-150,285,36,28]];
// [x, z, mitad del tamaño de la ciudad, nombre]. La primera es la capital (donde vive Lula)
const CITIES=[[10,-10,62,'Ciudad Lula'],[215,40,38,'Puerto Banana'],[145,185,38,'Villa Zorro'],[-55,232,38,'Pinar Alto'],[-212,115,38,'Costa Neón'],[-228,-85,38,'Fuerte Ígneo'],[-95,-222,38,'Lago Pixel'],[105,-222,38,'Pueblo Chef'],[222,-122,38,'Bahía Cobalto']];
function H(x,z){const d=Math.hypot(x,z)/R;if(d>=1)return -1.5;const t=1-d*d;let m=0;for(const q of MTN){const e=Math.hypot(x-q[0],z-q[1])/q[3];if(e<3){const b=Math.exp(-e*e*1.6);m+=q[2]*b*(.85+.15*Math.sin(x*.21+z*.17))}}let h=14*t*t*(.55+.45*Math.sin(x*.045)*Math.cos(z*.038))+2*Math.sin(x*.2)*Math.sin(z*.17)*t+m*Math.min(1,t*2.2)-1.5;
 for(const c of CITIES){const e=Math.max(Math.abs(x-c[0]),Math.abs(z-c[1]))-c[2];if(e<=0)return TH;if(e<22){const k=e/22;h=TH+(h-TH)*k*k*(3-2*k)}}return h}
const hasWebGL=detectWebGLSupport();
const isSoftwareGl=hasWebGL?detectSoftwareGl():true;
let ren:THREE.WebGLRenderer|null=null;
let c2d:Canvas2DFallback|null=null;
type RenderModePref='auto'|'c3d'|'c2d';
let renderModePref:RenderModePref='auto';
try{const rm=localStorage.getItem('mr_rmode');if(rm==='c3d'||rm==='c2d'||rm==='auto')renderModePref=rm}catch(e){}
if(hasWebGL){
 const tryInit=(opts:THREE.WebGLRendererParameters)=>{
  try{
   const r=new THREE.WebGLRenderer(opts);
   r.shadowMap.enabled=!isSoftwareGl&&opts.antialias!==false;
   r.shadowMap.type=THREE.PCFSoftShadowMap;
   r.outputColorSpace=THREE.SRGBColorSpace;
   r.toneMapping=THREE.ACESFilmicToneMapping;
   r.toneMappingExposure=1.06;
   return r;
  }catch(e){return null}
 };
 ren=tryInit({antialias:!isSoftwareGl,powerPreference:isSoftwareGl?'default':'high-performance'});
 if(!ren)ren=tryInit({antialias:false,powerPreference:'default',stencil:false,precision:'mediump'});
 if(ren)document.body.prepend(ren.domElement);
}
let isCanvas2D=!ren||renderModePref!=='auto';
function ensureCanvas2D(){
 if(!c2d){c2d=new Canvas2DFallback();document.body.prepend(c2d.domElement)}
 return c2d;
}
if(isCanvas2D)ensureCanvas2D();
if(ren)ren.domElement.style.display=isCanvas2D?'none':'block';
if(c2d)c2d.domElement.style.display=isCanvas2D?'block':'none';
const getActiveCanvas=()=>!isCanvas2D&&ren?ren.domElement:(c2d?c2d.domElement:ren!.domElement);
let contextLost=false;
if(ren){
 on(ren.domElement,'webglcontextlost',e=>{e.preventDefault();contextLost=true});
 on(ren.domElement,'webglcontextrestored',()=>{contextLost=false});
}
const LB={x:0,y:260,z:440};const sc=new THREE.Scene();sc.fog=new THREE.Fog(0xaecbf5,120,620);
const cam=new THREE.PerspectiveCamera(70,1,.2,1200);
// IBL procedural para reflejos metálicos, agua y barnices (protegido contra navegadores sin half-float)
let pmrem:THREE.PMREMGenerator|null=null,envRT:THREE.WebGLRenderTarget|null=null;
if(ren){
 try{
  pmrem=new THREE.PMREMGenerator(ren);
  envRT=pmrem.fromScene(new RoomEnvironment(),0.04);
  if(envRT)sc.environment=envRT.texture;
 }catch(e){envRT=null;pmrem=null}
}
// ---------- iluminación: cielo + sol con sombras + luz de contorno atmosférica ----------
const hemi=new THREE.HemisphereLight(0xbbe0ff,0x4d6b2c,0.85);sc.add(hemi);
const sun=new THREE.DirectionalLight(0xfff0d4,1.85);sun.position.set(60,110,35);sun.castShadow=ren?!isSoftwareGl:false;sun.shadow.mapSize.set(2048,2048);
{const s=sun.shadow.camera;s.left=s.bottom=-75;s.right=s.top=75;s.near=1;s.far=420;}sun.shadow.bias=-.0005;sun.shadow.normalBias=.04;sc.add(sun,sun.target);
const SUND=V(60,110,35).normalize();
const rim=new THREE.DirectionalLight(0x88b4ff,0.42);rim.position.set(-SUND.x*100,45,-SUND.z*100);sc.add(rim);
function sunFollow(x,y,z){const q=150/2048*8;x=Math.round(x/q)*q;z=Math.round(z/q)*q;sun.target.position.set(x,y,z);sun.position.set(x+SUND.x*150,y+SUND.y*150,z+SUND.z*150);sun.target.updateMatrixWorld()}
// ruido compartido por los shaders (terreno, hierba, cielo)
const HGLSL=(()=>{const f=v=>v.toFixed(2);return `float Hh(vec2 p){float d=length(p)/${f(R)};if(d>=1.)return -1.5;float q=1.-d*d,m=0.,e;`+MTN.map(([x,z,h,r])=>`e=length(p-vec2(${f(x)},${f(z)}))/${f(r)};if(e<3.)m+=${f(h)}*exp(-e*e*1.6)*(.85+.15*sin(p.x*.21+p.y*.17));`).join('')+`float h=14.*q*q*(.55+.45*sin(p.x*.045)*cos(p.y*.038))+2.*sin(p.x*.2)*sin(p.y*.17)*q+m*min(1.,q*2.2)-1.5;`+CITIES.map(([x,z,r])=>`e=max(abs(p.x-(${f(x)})),abs(p.y-(${f(z)})))-${f(r)};if(e<22.){float k=clamp(e/22.,0.,1.);h=mix(${f(TH)},h,k*k*(3.-2.*k));}`).join('')+`return h;}`})();
const GLN=`float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*vn(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
${HGLSL}
vec3 grassCol(vec2 p){vec3 c=mix(vec3(.22,.48,.10),vec3(.34,.66,.14),smoothstep(.3,.75,vn(p*.045)));return mix(c,vec3(.52,.74,.18),smoothstep(.62,.88,vn(p*.012+7.))*.75);}`;
const k1=new THREE.Color(0x3d2a9e),k2=new THREE.Color(0x6aa0ff),k3=new THREE.Color(0xaecbf5);
const SKU={c1:{value:k1},c2:{value:k2},c3:{value:k3},sd:{value:SUND},t:{value:0}};
const dome=new THREE.Mesh(new THREE.SphereGeometry(250,44,24),createSkyMaterial(SKU,GLN));dome.renderOrder=-1;dome.frustumCulled=false;sc.add(dome);
const LBG=[['Atardecer',0x3d2a9e,0x6aa0ff,0xaecbf5,1.75,0.8,0.45],['Día',0x1a68db,0x5cb8ff,0xd6f0ff,1.9,0.88,0.42],['Noche',0x080a24,0x17215c,0x333c78,0.95,0.48,0.5],['Amanecer',0x6b287c,0xfc8462,0xffcca0,1.7,0.78,0.45]];
function setBg(i){const b=LBG[i]||LBG[0];k1.set(b[1]);k2.set(b[2]);k3.set(b[3]);sc.fog.color.copy(k3);sun.intensity=b[4];hemi.intensity=b[5];rim.intensity=b[6];try{localStorage.setItem('mr_bg',i)}catch(e){}}try{const b=localStorage.getItem('mr_bg');if(b!==null)setBg(+b)}catch(e){}
function daySky(){k1.set(0x1650c4);k2.set(0x3d98ee);k3.set(0xc2e3fb);sc.fog.color.set(0xbfe0f7);hemi.intensity=0.88;sun.intensity=1.9;rim.intensity=0.45}
const TU={uT:{value:0},uPl:{value:V(0,0,0)},uRd:{value:CITIES.map(()=>new THREE.Vector4(1e5,1e5,1e5,1e5))},uTn:{value:CITIES.map(c=>new THREE.Vector3(c[0],c[1],c[2]))},uTile:{value:72}};

// ---------- texturas PBR procedurales (albedo + mapa de normales Sobel + rugosidad) ----------
const MAXA=ren?Math.min(16,ren.capabilities.getMaxAnisotropy()):1;
const rn=(a,b)=>a+Math.random()*(b-a);
const {TX,TXN,TXR}=buildPBRTextures(MAXA);
const TEX_KEY=new Map();Object.keys(TX).forEach(k=>TEX_KEY.set(TX[k],k));
const MAT_PRESETS={metal:{roughness:0.34,metalness:0.82,envMapIntensity:1.35},tablas:{roughness:0.78,metalness:0.04,envMapIntensity:0.65},tela:{roughness:0.88,metalness:0.02,envMapIntensity:0.5},venda:{roughness:0.9,metalness:0.0,envMapIntensity:0.4},corteza:{roughness:0.92,metalness:0.02,envMapIntensity:0.45},roca:{roughness:0.88,metalness:0.04,envMapIntensity:0.55},ladrillo:{roughness:0.85,metalness:0.03,envMapIntensity:0.55},teja:{roughness:0.65,metalness:0.06,envMapIntensity:0.75},espiral:{roughness:0.88,metalness:0.0,envMapIntensity:0.4}};
function mundo(m,t,esc){const k=TEX_KEY.get(t);const ns=(k==='ladrillo'||k==='roca'||k==='corteza')?1.05:0.85;return mundoPBR(m,t,esc,k?TXN[k]:undefined,ns,k?TXR[k]:undefined)}
const lam=(c,t,o={})=>{const k=TEX_KEY.get(t),pre=(k&&MAT_PRESETS[k])||{roughness:0.82,metalness:0.05,envMapIntensity:0.6},opt=Object.assign({color:c,map:t},pre,o);if(k&&TXN[k]&&!opt.normalMap){opt.normalMap=TXN[k];opt.normalScale=new THREE.Vector2(0.85,0.85)}if(k&&TXR[k]&&!opt.roughnessMap)opt.roughnessMap=TXR[k];return new THREE.MeshStandardMaterial(opt)};
const TM={};
const tm=(c,t='metal')=>TM[c+t]||(TM[c+t]=lam(c,TX[t]));
const sway=(m,amp,key)=>swayPBR(m,TU.uT,amp,key);
// ---------- terreno PBR: hierba con humus, caminos de tierra, asfalto urbano, arena húmeda/seca, roca triplanar y nieve ----------
const g=new THREE.PlaneGeometry(900,900,360,360);g.rotateX(-Math.PI/2);
{const pp=g.attributes.position;for(let i=0;i<pp.count;i++)pp.setY(i,H(pp.getX(i),pp.getZ(i)));g.computeVertexNormals()}
const SNW={value:new THREE.Vector3(1e5,1e5,60)};
const tMat=createTerrainMaterial({TX,TXN,TU,SNW,GLN});
const terrain=new THREE.Mesh(g,tMat);terrain.receiveShadow=true;sc.add(terrain);
const sea=new THREE.Mesh(new THREE.PlaneGeometry(2000,2000,96,96).rotateX(-Math.PI/2),createWaterMaterial({TX,TXN,uT:TU.uT,GLN}));sea.position.y=-.2;sea.receiveShadow=true;sc.add(sea);
// montañas y mesetas lejanas (decorado del horizonte, sin colisión)
const mtnGroup=new THREE.Group();sc.add(mtnGroup);
{const mm=new THREE.MeshStandardMaterial({vertexColors:true,fog:false,roughness:0.9,metalness:0.02,envMapIntensity:0.35});mm.onBeforeCompile=s=>{s.uniforms.uHz={value:sc.fog.color};s.vertexShader='varying float vHy;\n'+s.vertexShader.replace('#include <fog_vertex>','#include <fog_vertex>\nvHy=(modelMatrix*vec4(transformed,1.)).y;');s.fragmentShader='uniform vec3 uHz;varying float vHy;\n'+s.fragmentShader.replace('#include <fog_fragment>','gl_FragColor.rgb=mix(gl_FragColor.rgb,uHz,.62-.3*clamp(vHy/90.,0.,1.));')};mm.customProgramCacheKey=()=>'montesPBR';
 for(let i=0;i<16;i++){const a=i/16*6.283+rn(-.15,.15),r=rn(660,800),rb=rn(28,60),h=rn(40,92),mesa=Math.random()<.55,ge=new THREE.CylinderGeometry(mesa?rb*.55:rb*.14,rb,h,28,10);ge.translate(0,h/2,0);const p=ge.attributes.position,cl=new Float32Array(p.count*3),cq=new THREE.Color(),sd_=Math.random()*100;
  for(let j=0;j<p.count;j++){const x=p.getX(j),y=p.getY(j),z=p.getZ(j),an=Math.atan2(z,x),f=1+.18*Math.sin(an*3+sd_)+.1*Math.sin(an*7+sd_*2)+.06*Math.sin(y*.3+an*5);if(Math.hypot(x,z)>.01){p.setX(j,x*f);p.setZ(j,z*f)}
   cq.set(y>h*.9?0x62b23e:y<h*.12?0x6f9e48:0x958a7c).offsetHSL(0,0,Math.sin(y*.45+sd_)*.04+(y/h-.5)*.08);cl.set([cq.r,cq.g,cq.b],j*3)}
  ge.setAttribute('color',new THREE.BufferAttribute(cl,3));ge.computeVertexNormals();const m=new THREE.Mesh(ge,mm);m.position.set(Math.cos(a)*r,-4,Math.sin(a)*r);mtnGroup.add(m)}}
// ---------- árboles: pinos en capas + árboles frondosos de copa redonda (instancing) + colisiones ----------
function blob(r,seed,det=1){const ge=new THREE.IcosahedronGeometry(1,det),p=ge.attributes.position,n=new Float32Array(p.count*3),v=V(0,0,0);for(let i=0;i<p.count;i++){v.set(p.getX(i),p.getY(i),p.getZ(i)).normalize();const f=r*(1+.09*Math.sin(v.x*5+seed)*Math.sin(v.y*4+seed*2)*Math.sin(v.z*5+seed*3));p.setXYZ(i,v.x*f,v.y*f*(v.y<0?.72:1),v.z*f);n.set([v.x,v.y,v.z],i*3)}ge.setAttribute('normal',new THREE.BufferAttribute(n,3));return ge}
function mergeG(parts){const P_=[],N_=[],C_=[],q=new THREE.Color();parts.forEach(([ge,m,cf])=>{const g2=(ge.index?ge.toNonIndexed():ge.clone()).applyMatrix4(m),p=g2.attributes.position,nn=g2.attributes.normal;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);P_.push(x,y,z);N_.push(nn.getX(i),nn.getY(i),nn.getZ(i));cf(q,x,y,z,nn.getY(i));C_.push(q.r,q.g,q.b)}});
 const o=new THREE.BufferGeometry();o.setAttribute('position',new THREE.Float32BufferAttribute(P_,3));o.setAttribute('normal',new THREE.Float32BufferAttribute(N_,3));o.setAttribute('color',new THREE.Float32BufferAttribute(C_,3));o.computeBoundingSphere();return o}
const M4=(x,y,z,s=1,rx=0,rz=0)=>new THREE.Matrix4().compose(V(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,0,rz)),V(s,s,s));
const LD=new THREE.Color(0x2c7420),LL=new THREE.Color(0xb9e34c),leafC=(q,x,y,z,ny)=>q.copy(LD).lerp(LL,Math.max(0,Math.min(1,.42+ny*.38+y*.1)));
const LEAFG=mergeG([[0,0,0,1.55],[1.15,-.35,.35,1.1],[-1.05,-.25,-.45,1.15],[.35,.5,-1.0,1.0],[-.45,.75,.85,1.0],[.1,1.05,.05,1.05],[.95,.45,.9,.85],[-1.0,.4,.65,.8]].map(([x,y,z,r],i)=>[blob(r,i*1.7),M4(x,y,z),leafC]));
const BRK=new THREE.Color(0x5a3a22),BRL=new THREE.Color(0x8a6040),barkC=(q,x,y)=>q.copy(BRK).lerp(BRL,Math.min(1,y/3.5));
const TRUNKG=mergeG([[new THREE.CylinderGeometry(.24,.42,3.8,8).translate(0,1.9,0),M4(0,0,0),barkC],[new THREE.CylinderGeometry(.1,.16,1.7,6).translate(0,.85,0),M4(.1,2.4,0,1,0,-.75),barkC],[new THREE.CylinderGeometry(.09,.15,1.5,6).translate(0,.75,0),M4(-.1,2.7,.05,1,.3,.7),barkC]]);
const enCiudad=(x,z,m=3)=>CITIES.some(c=>Math.max(Math.abs(x-c[0]),Math.abs(z-c[1]))<c[2]+m);
const NT=720,TREES=[],dm=new THREE.Object3D(),cq=new THREE.Color();
const layers=[[new THREE.CylinderGeometry(.28,.42,2.6,7),0x6b4423,1.2],[new THREE.ConeGeometry(2.3,2.3,9),0x23692a,2.6],[new THREE.ConeGeometry(1.85,2.2,9),0x2f7e33,3.9],[new THREE.ConeGeometry(1.3,2.0,9),0x3f923d,5.1],[new THREE.ConeGeometry(.65,1.4,8),0x8fd04a,6.2]]
 .map(([ge,c,y],i)=>{const m=new THREE.InstancedMesh(ge,i?sway(mundo(new THREE.MeshStandardMaterial({color:c,roughness:0.78,metalness:0.02,envMapIntensity:0.55}),TX.hojas,.55),.018,'p'):mundo(new THREE.MeshStandardMaterial({color:c,roughness:0.92,metalness:0.02,envMapIntensity:0.45}),TX.corteza,.8),NT);m.castShadow=m.receiveShadow=true;return{m,y}});
withMapSeed(20260400,()=>{
for(let i=0;i<NT;){const x=(Math.random()-.5)*2*(R-20),z=(Math.random()-.5)*2*(R-20),h=H(x,z);if(h<1.8||h>22||enCiudad(x,z))continue;
 const s=.8+Math.random()*.6,ry=Math.random()*6;TREES.push([x,z,60]);
 layers.forEach(L=>{dm.position.set(x,h+L.y*s,z);dm.scale.set(s,s,s);dm.rotation.y=ry;dm.updateMatrix();L.m.setMatrixAt(i,dm.matrix)});i++}
});
layers.forEach(L=>{L.m.frustumCulled=false;sc.add(L.m)});
const leafMat=sway(mundo(new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.76,metalness:0.02,envMapIntensity:0.55}),TX.hojas,.5),.025,'l');
const NR=850,rtr=new THREE.InstancedMesh(TRUNKG,mundo(new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.92,metalness:0.02,envMapIntensity:0.45}),TX.corteza,.9),NR),rlf=new THREE.InstancedMesh(LEAFG,leafMat,NR);rtr.castShadow=rlf.castShadow=rtr.receiveShadow=rlf.receiveShadow=true;
withMapSeed(20260401,()=>{
// deterministic forest & rock seed
let _ti=0;while(_ti<NR){const x=(Math.random()-.5)*2*(R-20),z=(Math.random()-.5)*2*(R-20),h=H(x,z);if(h<1.8||h>12||enCiudad(x,z))continue;const s=.85+Math.random()*.55,ry=Math.random()*6.28;TREES.push([x,z,60]);dm.rotation.set(0,ry,0);dm.scale.set(s,s,s);dm.position.set(x,h-.2,z);dm.updateMatrix();rtr.setMatrixAt(_ti,dm.matrix);dm.position.set(x,h+4.7*s,z);dm.scale.set(s*1.05,s*.92,s*1.05);dm.updateMatrix();rlf.setMatrixAt(_ti,dm.matrix);rlf.setColorAt(_ti,cq.setRGB(rn(.85,1.08),rn(.9,1.06),rn(.72,1)));_ti++}
});rtr.frustumCulled=rlf.frustumCulled=false;sc.add(rtr,rlf);
// ---------- rocas naturales dispersas con relieve PBR ----------
const NROCK=210,ROCK_MESH=new THREE.InstancedMesh(blob(1,7,1),mundo(new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.86,metalness:0.04,envMapIntensity:0.6}),TX.roca,0.55),NROCK);
ROCK_MESH.castShadow=ROCK_MESH.receiveShadow=true;ROCK_MESH.frustumCulled=false;
const ROCK_COLL=[];let rockN=0;
withMapSeed(20260402,()=>{
for(let t=0;t<2500&&rockN<NROCK;t++){const x=(Math.random()-.5)*2*(R-24),z=(Math.random()-.5)*2*(R-24),h=H(x,z);if(h<2.1||h>26||enCiudad(x,z,5))continue;if(TREES.some(q=>Math.hypot(q[0]-x,q[1]-z)<2.5))continue;const sx=rn(.85,2.2),sy=rn(.55,1.5),sz=rn(.85,2.2);dm.position.set(x,h+sy*.3,z);dm.rotation.set(rn(-.25,.25),rn(0,6.28),rn(-.25,.25));dm.scale.set(sx,sy,sz);dm.updateMatrix();ROCK_MESH.setMatrixAt(rockN,dm.matrix);ROCK_MESH.setColorAt(rockN,cq.setRGB(rn(.62,.92),rn(.60,.88),rn(.56,.84)));ROCK_COLL.push({x,z,hx:sx*.8,hz:sz*.8,bot:h-.5,top:h+sy*.95,nm:1});rockN++}
});
ROCK_MESH.count=rockN;if(ROCK_MESH.instanceColor)ROCK_MESH.instanceColor.needsUpdate=true;sc.add(ROCK_MESH);
// ---------- hierba alta: briznas que acompañan al jugador (posición, altura del terreno y viento en el shader) ----------
const NG=24000,GB=new THREE.InstancedBufferGeometry(),gpo=[],gco=[],gix=[];
for(let b=0;b<3;b++){const a=b*2.09+rn(-.4,.4),ca=Math.cos(a),sa=Math.sin(a),ox=rn(-.18,.18),oz=rn(-.18,.18),w=.065,ln=rn(-.25,.25),h=rn(.8,1.1),o=gpo.length/3;
 [[-w,0],[w,0],[-w*.62,.5],[w*.62,.5],[0,1]].forEach(([u,v])=>{const lz=ln*v*v;gpo.push(ox+ca*u-sa*lz,v*h,oz+sa*u+ca*lz);gco.push(v,v,v)});
 gix.push(o,o+1,o+2,o+1,o+3,o+2,o+2,o+3,o+4,o,o+2,o+1,o+1,o+2,o+3,o+2,o+4,o+3)}
GB.setIndex(gix);GB.setAttribute('position',new THREE.Float32BufferAttribute(gpo,3));GB.setAttribute('color',new THREE.Float32BufferAttribute(gco,3));GB.setAttribute('normal',new THREE.Float32BufferAttribute(gpo.map((_,i)=>i%3==1?1:0),3));
{const gof=new Float32Array(NG*4);for(let i=0;i<NG;i++)gof.set([Math.random()*72,Math.random()*72,Math.random(),Math.random()],i*4);GB.setAttribute('aOff',new THREE.InstancedBufferAttribute(gof,4))}GB.instanceCount=NG;
const gMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.74,metalness:0.02,envMapIntensity:0.45,side:THREE.DoubleSide});
gMat.onBeforeCompile=s=>{Object.assign(s.uniforms,{uT:TU.uT,uPl:TU.uPl,uRd:TU.uRd,uTn:TU.uTn,uTile:TU.uTile});
 s.vertexShader='uniform float uT;uniform float uTile;uniform vec3 uPl;uniform vec4 uRd[9];uniform vec3 uTn[9];attribute vec4 aOff;\n'+GLN+'\n'+s.vertexShader
  .replace('#include <beginnormal_vertex>','vec3 objectNormal=vec3(0.,1.,0.);')
  .replace('#include <begin_vertex>',`vec2 wp=uPl.xz+mod(aOff.xy-uPl.xz+uTile*.5,uTile)-uTile*.5;float gh=Hh(wp);
 float sc_=smoothstep(1.6,2.3,gh)*(1.-smoothstep(8.6,9.4,gh));
 float rd=1e5;for(int i=0;i<9;i++){vec2 a=uRd[i].xy,b=uRd[i].zw,pa=wp-a,ba=b-a;float k=clamp(dot(pa,ba)/max(dot(ba,ba),1.),0.,1.);rd=min(rd,length(pa-ba*k));}
 sc_*=smoothstep(2.6,4.2,rd);for(int i=0;i<9;i++){vec2 q_=abs(wp-uTn[i].xy);sc_*=smoothstep(0.,4.,max(q_.x,q_.y)-uTn[i].z);}
 sc_*=1.-smoothstep(uTile*.3,uTile*.48,length(wp-uPl.xz));
 float pt=vn(wp*.08);sc_*=(.5+.6*aOff.z)*(.7+.5*pt);
 float ro=aOff.w*6.283,cr=cos(ro),sr=sin(ro);vec3 q=position;q.xz=mat2(cr,-sr,sr,cr)*q.xz;q.y*=sc_;q.xz*=step(.01,sc_);
 float ph=uT*2.1+wp.x*.21+wp.y*.17,gu=sin(ph)+.5*sin(ph*2.3+aOff.w*6.),bend=q.y*q.y*.16;q.x+=gu*bend*.5;q.z+=cos(ph*.7)*bend*.3;
 vec3 gc_=grassCol(wp);vColor.rgb=mix(gc_*.42,gc_*1.22+vec3(.07,.06,0.),color.r)*(.88+.2*aOff.z);
 vec3 transformed=vec3(wp.x,gh-.04,wp.y)+q;`)};gMat.customProgramCacheKey=()=>'hierbaPBR';
const grass=new THREE.Mesh(GB,gMat);grass.frustumCulled=false;grass.receiveShadow=true;sc.add(grass);
// ---------- personajes ----------
const GC={},MC={},bx=(w,h,d)=>GC[[w,h,d]]||(GC[[w,h,d]]=new THREE.BoxGeometry(w,h,d)),mt=c=>MC[c]||(MC[c]=new THREE.MeshStandardMaterial({color:c,map:TX.tela,normalMap:TXN.tela,normalScale:new THREE.Vector2(0.7,0.7),roughness:0.78,metalness:0.08,envMapIntensity:0.75}));
function part(g,w,h,d,c,x,y,z){const m=new THREE.Mesh(bx(w,h,d),mt(c));m.position.set(x,y,z);m.castShadow=true;g.add(m);return m}
const SK=[{n:'Banana',s:0xe7c72d,p:0xf4ec87,h:'cap',k:0x382e2c},{n:'Recluta',s:0x52634c,p:0x8a6b43,h:'helmet',k:0xd8a878},{n:'Agente dorado',s:0x293746,p:0xd5a42d,h:'visor',k:0xe0bd9c},{n:'Pescado',s:0x45aaa0,p:0x48d3c5,h:'ears',k:0xe19b55},
 {n:'Felino táctico',s:0x505762,p:0x3366a9,h:'ears',k:0xb98a75},{n:'Zorro neón',s:0xe32642,p:0x263040,h:'mask',k:0xd9aa88},{n:'Chef hamburguesa',s:0xe28328,p:0x7b48dc,h:'crown',k:0xb77a49},{n:'Caballero azul',s:0x16365f,p:0x18355c,h:'cap',k:0xe6ba91},{n:'Ígnea',s:0x343340,p:0xe54e24,h:'helmet',k:0x945a40},
 {n:'Panda samurái',s:0xf4f4f4,p:0x111111,h:'ears',k:0xf4f4f4,shop:1,id:'panda',pr:200},{n:'Rey Midas',s:0xffc400,p:0xfff4a3,h:'crown',k:0xe6ba91,shop:1,id:'midas',pr:400},{n:'Hielo eterno',s:0x7fd8ff,p:0xffffff,h:'helmet',k:0xd9ecf5,shop:1,id:'hielo',pr:250},{n:'Vampiro',s:0x3a0d1e,p:0xd01030,h:'mask',k:0xe8dcdc,shop:1,id:'vampiro',pr:250},
 {n:'Alien verde',s:0x3ddc6e,p:0x1b5e2e,h:'antenna',k:0x7dff9a,shop:1,id:'alien',pr:300},{n:'Druida del bosque',s:0x2e7d32,p:0x8bc34a,h:'leaf',k:0xd8a878,shop:1,id:'druida',pr:200},{n:'Robot cromo',s:0xb8c0cc,p:0x2f80ed,h:'visor',k:0xaab4c2,shop:1,id:'robot',pr:300},{n:'Bruja morada',s:0x5e2a9e,p:0xd36bff,h:'cap',k:0xe0bd9c,shop:1,id:'bruja',pr:250},
 {n:'Piloto naranja',s:0xff7a1a,p:0x222222,h:'helmet',k:0xd8a878,shop:1,id:'piloto',pr:150},{n:'Unicornio',s:0xffb3e6,p:0x9fd8ff,h:'ears',k:0xfff0f6,shop:1,id:'unicornio',pr:350},{n:'Tormenta violeta',s:0x2b0a4f,p:0xc57bff,h:'mask',k:0xcbb6ff,shop:1,id:'tormenta',pr:450},{n:'Dragón carmesí',s:0x8e1010,p:0xffb020,h:'helmet',k:0xd9aa88,shop:1,id:'dragon',pr:400}];
const W=[
 {n:'Rifle',mag:30,cd:.11,dmg:24,pel:1,spr:.012,rt:1.4,rc:.007,auto:1,bd:7,model:0},
 {n:'Escopeta',mag:6,cd:.85,dmg:12,pel:8,spr:.07,rt:2.2,rc:.06,bd:14,model:1},
 {n:'Pistola',mag:12,cd:.28,dmg:22,pel:1,spr:.006,rt:1,rc:.02,bd:9,model:2},
 {n:'Francotirador',mag:1,cd:1.3,dmg:105,pel:1,spr:.0015,hip:.07,rt:2.4,rc:.08,bd:15,model:3},
 {n:'Subfusil',mag:30,cd:.075,dmg:15,pel:1,spr:.03,rt:1.7,rc:.004,auto:1,bd:5,model:4},
 null,null,null,null,null,null,
 {n:'Escopeta Corredera',mag:5,cd:.92,dmg:14,pel:8,spr:.065,rt:1.9,rc:.062,bd:15,model:1,cat:'Escopetas'},
 {n:'Escopeta Táctica',mag:8,cd:.54,dmg:10,pel:8,spr:.075,rt:1.8,rc:.042,auto:1,bd:13,model:1,cat:'Escopetas'},
 {n:'Escopeta Combate',mag:10,cd:.46,dmg:9,pel:8,spr:.045,rt:2.0,rc:.035,auto:1,bd:14,model:1,cat:'Escopetas'},
 {n:'Subfusil Táctico',mag:35,cd:.072,dmg:17,pel:1,spr:.026,rt:1.4,rc:.004,auto:1,bd:6,model:4,cat:'Subfusiles'},
 {n:'Subfusil Silenciado',mag:30,cd:.084,dmg:20,pel:1,spr:.016,rt:1.35,rc:.003,auto:1,bd:6,model:4,cat:'Subfusiles',silenced:1},
 {n:'Subfusil de Tambor',mag:50,cd:.09,dmg:22,pel:1,spr:.032,rt:2.1,rc:.006,auto:1,bd:7,model:4,cat:'Subfusiles'},
 {n:'Fusil Automático',mag:30,cd:.11,dmg:27,pel:1,spr:.011,rt:1.5,rc:.007,auto:1,bd:8,model:0,cat:'Fusiles de asalto'},
 {n:'Fusil de Ráfagas',mag:30,cd:.42,dmg:26,pel:1,spr:.01,rt:1.55,rc:.015,burst:3,bd:8,model:0,cat:'Fusiles de asalto'},
 {n:'Fusil Semiautomático',mag:20,cd:.23,dmg:36,pel:1,spr:.008,rt:1.4,rc:.018,bd:10,model:0,cat:'Fusiles de asalto'},
 {n:'Francotirador Cerrojo',mag:1,cd:1.3,dmg:112,pel:1,spr:.001,hip:.065,rt:2.0,rc:.08,bd:16,model:3,cat:'Francotiradores'},
 {n:'Francotirador de Caza',mag:1,cd:1.0,dmg:95,pel:1,spr:.002,hip:.03,rt:1.45,rc:.055,noScope:1,bd:14,model:3,cat:'Francotiradores'}
],NW=5,PKI=5,TRIAD_GUN_START=11,TRIAD_GUN_END=21;
const isGunType=(t:number)=>t>=0&&(t<NW||(t>=TRIAD_GUN_START&&t<=TRIAD_GUN_END));
const isHealType=(t:number)=>t===5||t===6;
const gunVisualIdx=(t:number)=>{if(t===9)return 8;if(t===10)return 9;if(t===PKI||t===6)return t===6?7:6;if(t===5)return 5;if(t>=TRIAD_GUN_START&&t<=TRIAD_GUN_END)return W[t]?.model??0;return t};
function makePlungerGun(){
 const g=new THREE.Group(),dk=0x3a3d46,ng=0x1c1d22,ac=0x8d939e;
 const B=(w:number,h:number,d:number,col:number,x:number,y:number,z:number,tx='metal',rx=0)=>{const m=part(g,w,h,d,col,x,y,z);m.material=tm(col,tx);if(rx)m.rotation.x=rx;return m};
 B(.09,.11,.42,ac,0,0,-.22);B(.095,.04,.32,0xff8a1f,0,.045,-.22);B(.07,.16,.08,ng,0,-.12,-.08,'metal',-.25);
 const cup=new THREE.Mesh(new THREE.SphereGeometry(.13,10,8,0,6.283,0,1.6),new THREE.MeshStandardMaterial({color:0xd0302a,roughness:0.45,metalness:0.05}));
 cup.rotation.x=-Math.PI/2;cup.position.set(0,0,-.52);g.add(cup);
 const fl=new THREE.Object3D();fl.visible=false;g.add(fl);g.userData.m=fl;g.scale.setScalar(1.2);return g;
}
const PKS=[['Pico de siempre',0x8d939e,0xffd23f,0x9a6234,0],['Pico glacial',0x9fe8ff,0xffffff,0x2a5a8a,200],['Pico dorado',0xffd23f,0xfff3a0,0x3a2a1a,400],['Pico neón',0xb44cff,0x3dff9a,0x1c1d22,500],['Pico de lava',0xff5a1f,0xffd23f,0x2a1a1a,800],['Hacha táctica',0x6b7280,0xe5e7eb,0x3b3b3b,0,'axe'],['Guadaña de plasma',0x39e6ff,0xb44cff,0x2b2f3a,0,'scythe'],['Martillo de choque',0xffb020,0xff3d2e,0x2a2a33,0,'hammer'],['Espada láser',0x45ff9a,0xffffff,0x22242c,0,'sword']];
const MB={},mb=c=>MB[c]||(MB[c]=new THREE.MeshBasicMaterial({color:c})),glow=(m,c)=>{m.material=mb(c);return m};
const BPM=(()=>{let o={};try{o=JSON.parse(localStorage.getItem('mr_bp')||'{}')||{}}catch(e){}return Object.assign({xp:0,cf:[],cp:[],prem:0,unl:[],dq:null,wq:null},o)})();
let bpGain=0,bpT=0,bpInspectPage=-1,bpInspectSlot=0;const BPX=120,BPREM=500,bpSave=()=>{try{localStorage.setItem('mr_bp',JSON.stringify(BPM))}catch(e){}if(typeof triggerCloudSave==='function')triggerCloudSave(false)},bpLvl=()=>Math.min(20,Math.floor(BPM.xp/BPX));
const BPS=[{n:'Recluta Urbano',s:0x3a3f4a,p:0xff7a1a,h:'urban',k:0xd8a878,bp:1,id:'urbano'},{n:'Ninja Cibernético',s:0x14141c,p:0x00e5ff,h:'ninja',k:0xd9aa88,bp:1,id:'ninja'},{n:'Soldado Ártico',s:0xdfe8f2,p:0x5b7d9a,h:'arctic',k:0xe6ba91,bp:1,id:'artico'},{n:'Caballero Dorado',s:0xd9a21b,p:0xfff0a0,h:'knight',k:0xe6ba91,bp:1,id:'caballero'},{n:'Espectro Neón',s:0x2a1a5e,p:0x3dff9a,h:'neon',k:0xb9c6ff,bp:1,id:'espectro'},{n:'Comandante Élite',s:0x1d2d1f,p:0xffd23f,h:'cmd',k:0xd8a878,bp:1,id:'comandante'}];
BPS.forEach(b=>{if(!SK.some(s=>s.id===b.id))SK.push(b)});
const v_=n=>({t:'v',n}),s_k=id=>({t:'s',id}),p_k=i=>({t:'p',i});
const BPR=[[v_(50),v_(100)],[v_(50),s_k('ninja')],[v_(75),v_(100)],[v_(75),v_(150)],[p_k(5),p_k(6)],[v_(100),v_(150)],[v_(100),v_(200)],[v_(125),s_k('espectro')],[v_(125),v_(200)],[s_k('urbano'),p_k(8)],[v_(150),v_(250)],[v_(150),v_(250)],[v_(175),v_(300)],[v_(175),s_k('caballero')],[p_k(7),v_(300)],[v_(200),v_(350)],[v_(200),v_(350)],[v_(250),v_(400)],[v_(250),v_(450)],[s_k('artico'),s_k('comandante')]];
const isBp=(k,i)=>k=='s'?!!SK[i].bp:k=='p'?!!PKS[i][5]:false,bpSi=id=>SK.findIndex(s=>s.id==id);
function shopOwn(){let a=[];try{a=JSON.parse(localStorage.getItem('mr_so')||'[]')}catch(e){}SK.forEach((s,i)=>{if(s.shop)own[i]=a.includes(s.id)?1:0})}
function bpOwn(){SK.forEach((s,i)=>{if(s.bp)own[i]=BPM.unl.includes(s.id)?1:0})}
function bpGrant(r){if(r.t=='v'){P.coins+=r.n;coinsUpd()}else if(r.t=='s'){if(!BPM.unl.includes(r.id))BPM.unl.push(r.id);bpOwn()}else{ownP[r.i]=1}sv()}
function bpClaim(side,i){const L=bpLvl();if(i>L||(side=='p'&&!BPM.prem))return false;const a=side=='p'?BPM.cp:BPM.cf;if(a.includes(i))return false;a.push(i);bpGrant(BPR[i-1][side=='p'?1:0]);bpSave();return true}
const DKEY=()=>{const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()},WKEY=()=>{const d=new Date();d.setDate(d.getDate()-((d.getDay()+6)%7));return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()};
const DQ=[{id:'d1',t:'Elimina a 5 jugadores',k:'kills',n:5,xp:80},{id:'d2',t:'Abre 3 cofres',k:'chests',n:3,xp:60},{id:'d3',t:'Juega 2 partidas',k:'matches',n:2,xp:50}],WQ=[{id:'w1',t:'Elimina a 30 jugadores',k:'kills',n:30,xp:300},{id:'w2',t:'Gana 2 partidas',k:'wins',n:2,xp:350},{id:'w3',t:'Rompe 40 árboles',k:'trees',n:40,xp:200}];
function bpPeriod(){const sn=()=>({kills:MS.kills||0,wins:MS.wins||0,matches:MS.matches||0,chests:MS.chests||0,trees:MS.trees||0});if(!BPM.dq||BPM.dq.k!=DKEY())BPM.dq={k:DKEY(),b:sn(),c:[]};if(!BPM.wq||BPM.wq.k!=WKEY())BPM.wq={k:WKEY(),b:sn(),c:[]}}
function bpQuests(){bpPeriod();const mk=(L,S,wk)=>L.map(q=>{const cu=Math.min(q.n,Math.max(0,(MS[q.k]||0)-(S.b[q.k]||0))),dn=S.c.includes(q.id);return Object.assign({},q,{wk,cu,dn,rd:!dn&&cu>=q.n})});return mk(DQ,BPM.dq,0).concat(mk(WQ,BPM.wq,1))}
function bpQClaim(id){const q=bpQuests().find(x=>x.id==id);if(!q||!q.rd)return;(q.wk?BPM.wq:BPM.dq).c.push(id);bpXP(q.xp,q.wk?'Misión semanal':'Misión diaria');bpSave()}
function bpPending(){const L=bpLvl();let n=0;for(let i=1;i<=L;i++){if(!BPM.cf.includes(i))n++;if(BPM.prem&&!BPM.cp.includes(i))n++}return n+bpQuests().filter(q=>q.rd).length}
function bpBadge(){try{const n=bpPending(),e=$('pbd');if(e){e.textContent=n;e.style.display=n?'inline-block':'none'}}catch(e){}}
function bpXP(n,why){if(!n)return;const L0=bpLvl();BPM.xp=Math.min(20*BPX,BPM.xp+n);bpGain+=n;bpSave();const L1=bpLvl();if(L1>L0)toast('⭐ ¡Pase de Batalla nivel '+L1+'! Reclama tus recompensas en PASE');else if(why)toast('+'+n+' XP del Pase · '+why);bpBadge()}
function bpTick(dt){if(!started||over||PRAC||P.bus)return;bpT+=dt;if(bpT>=10){bpT-=10;bpXP(2)}}
function goTab(t,cat){tab=t;if(cat)lockCat=cat;bpInspectPage=-1;document.querySelectorAll('#nav button').forEach(x=>x.classList.toggle('on',x.dataset.t==t));panel()}
const BP_PAGES=[
 {title:'NINJA CIBERNÉTICO',skinId:'ninja',lvl:2,desc:'Velocidad implacable en la oscuridad neón.',rewardIdx:1,items:[s_k('ninja'),v_(50),v_(100)]},
 {title:'ESPECTRO NEÓN',skinId:'espectro',lvl:8,desc:'Energía pura del pulso cibernético.',rewardIdx:7,items:[s_k('espectro'),v_(125),v_(200)]},
 {title:'RECLUTA URBANO',skinId:'urbano',lvl:10,desc:'Preparado para cualquier despliegue urbano.',rewardIdx:9,items:[s_k('urbano'),p_k(8),v_(150)]},
 {title:'CABALLERO DORADO',skinId:'caballero',lvl:14,desc:'Blindaje de oro puro y honor milenario.',rewardIdx:13,items:[s_k('caballero'),p_k(7),v_(300)]},
 {title:'SOLDADO ÁRTICO',skinId:'artico',lvl:20,desc:'Dominio absoluto de la ventisca helada.',rewardIdx:19,items:[s_k('artico'),v_(250),v_(450)]},
 {title:'COMANDANTE ÉLITE',skinId:'comandante',lvl:20,desc:'Liderazgo supremo en el campo de batalla.',rewardIdx:19,items:[s_k('comandante'),p_k(5),p_k(6)]}
];
function renderPass(pn){
 const L=bpLvl(),xp=BPM.xp-L*BPX,pct=L>=20?100:Math.round(xp/BPX*100),qs=bpQuests();
 const ic_=r=>r.t=='v'?`<div class='bpv'><i class='vb'>V</i><b>${r.n}</b></div>`:r.t=='s'?`<img src='${thumb('s'+bpSi(r.id),()=>skinObj(bpSi(r.id)))}' alt=''>`:`<img src='${gunThumb(PKI,r.i)}' alt=''>`,nm_=r=>r.t=='v'?r.n+' pavos':r.t=='s'?SK[bpSi(r.id)].n:PKS[r.i][0];
 const loc=id=>{for(let i=0;i<20;i++)for(let k2=0;k2<2;k2++){const r=BPR[i][k2];if(r.t=='s'&&r.id==id)return{i:i+1,sd:k2?'p':'f'}}};
 const hs=['urbano','ninja','artico','caballero','espectro','comandante'].map(id=>({id,si:bpSi(id),lc:loc(id),un:BPM.unl.includes(id)}));
 
 if(bpInspectPage>=0&&bpInspectPage<BP_PAGES.length){
  const page=BP_PAGES[bpInspectPage],si=bpSi(page.skinId),item=page.items[bpInspectSlot]||page.items[0];
  const isSkin=item.t=='s',isV=item.t=='v',isP=item.t=='p';
  const itemName=isSkin?SK[si].n:isV?item.n+' pavos':PKS[item.i][0];
  const reqLvl=page.lvl,reqPrem=true,unlocked=isSkin?BPM.unl.includes(page.skinId):false;
  const thumbUrl=isSkin?thumb('s'+si,()=>skinObj(si)):isV?'' : gunThumb(PKI,item.i);
  pn.innerHTML=`<div class='bpd-wrap'>
   <div class='bpd-left'>
    <div class='bpd-bread'>PASE DE BATALLA · PÁGINA ${bpInspectPage+1} DE ${BP_PAGES.length}</div>
    <div class='bpd-cat'>${isSkin?'TRAJE':isP?'HERRAMIENTA DE RECOLECCIÓN':'MONEDA V-BUCKS'}</div>
    <h1 class='bpd-title'>${itemName}</h1>
    <p class='bpd-desc'>${page.desc}</p>
    <div class='bpd-compat'><b>Juegos compatibles:</b> Battle Royale · Arena Tríada · Ciudad Táctica</div>
    <div class='bpd-compat'><b>Incluye estilo:</b> Mini Royale / Fortnite Édition</div>
    <div style='margin-top:24px'><button class='bpd-sec' id='bpdBack'>← VOLVER AL PASE</button></div>
   </div>
   <div class='bpd-stage'>
    <div class='bpd-spot'></div>
    ${isSkin?`<img src='${thumbUrl}' alt='' style='height:78%;object-fit:contain;filter:drop-shadow(0 16px 24px #000a)'>`:isV?`<div style='font-size:64px;font-weight:900;color:#ffe14a'><i class='vb' style='width:42px;height:42px;font-size:26px;line-height:42px'>V</i> ${item.n}</div>`:`<img src='${thumbUrl}' alt='' style='height:62%;object-fit:contain;filter:drop-shadow(0 16px 24px #000a)'>`}
    <div class='bpd-spin-hint'>⟳ Arrastra para girar en 360°</div>
   </div>
   <div class='bpd-right'>
    <div class='bpd-req'>
     ${unlocked?`<span class='ok'>✔ DESBLOQUEADO</span>`:`<span>🔒 SE NECESITA EL PASE DE BATALLA</span><span>🔒 ALCANZA EL NIVEL ${reqLvl}</span>`}
    </div>
    ${!BPM.prem&&!unlocked?`<button class='bpd-btn pri' id='bpdBuy'>HAZTE CON EL PASE DE BATALLA</button>`:unlocked?`<button class='bpd-btn pri' id='bpdEq'>${isSkin?'EQUIPAR TRAJE':'SELECCIONAR'}</button>`:`<button class='bpd-btn pri' id='bpdClm'>RECLAMAR RECOMPENSA</button>`}
    <button class='bpd-btn alt' id='bpdAll'>VER TODAS LAS RECOMPENSAS</button>
   </div>
  </div>
  <div class='bpd-bottom'>
   <div class='bpd-strip-lbl'>ALCANZA EL NIVEL ${reqLvl} · RECOMPENSAS DE LA PÁGINA</div>
   <div class='bpd-tiles'>
    ${page.items.map((it,idx)=>`<div class='bpd-tile${idx===bpInspectSlot?' on':''}' data-tile='${idx}'>${it.t=='v'?`<i class='vb'>V</i><b>${it.n}</b>`:it.t=='s'?`<img src='${thumb('s'+si,()=>skinObj(si))}' alt=''>`:`<img src='${gunThumb(PKI,it.i)}' alt=''>`}<span>${it.t=='v'?it.n+' V':it.t=='s'?SK[si].n:PKS[it.i][0]}</span></div>`).join('')}
   </div>
   <div class='bpd-nav'>
    <button id='bpdPrev'>← PÁGINA ANTERIOR</button>
    <span>PÁGINA ${bpInspectPage+1} / ${BP_PAGES.length}</span>
    <button id='bpdNext'>PÁGINA SIGUIENTE →</button>
    <button id='bpdClose' style='margin-left:auto;background:#24325a'>CERRAR</button>
   </div>
  </div>`;
  $('bpdBack').onclick=()=>{bpInspectPage=-1;renderPass(pn)};
  $('bpdClose').onclick=()=>{bpInspectPage=-1;renderPass(pn)};
  $('bpdAll').onclick=()=>{bpInspectPage=-1;renderPass(pn)};
  const db_=$('bpdBuy');if(db_)db_.onclick=()=>{if(!ADMIN&&P.coins<BPREM){toast('No tienes suficientes PV');return}if(!ADMIN)P.coins-=BPREM;BPM.prem=1;coinsUpd();bpSave();bpBadge();toast('★ Pase Premium desbloqueado');renderPass(pn)};
  const de_=$('bpdEq');if(de_)de_.onclick=()=>{if(isSkin){setSkin(si);toast('¡Atuendo equipado: '+SK[si].n+'!')}else if(isP){P.pk=item.i;setSkin(P.sk);toast('¡Pico equipado!')}};
  const dc_=$('bpdClm');if(dc_)dc_.onclick=()=>{if(bpClaim(loc(page.skinId)?.sd||'p',page.lvl)){toast('¡Recompensa reclamada!');renderPass(pn)}else toast('Requisito no cumplido o ya reclamado')};
  pn.querySelectorAll('[data-tile]').forEach(el=>el.onclick=()=>{bpInspectSlot=+el.dataset.tile;renderPass(pn)});
  $('bpdPrev').onclick=()=>{bpInspectPage=(bpInspectPage-1+BP_PAGES.length)%BP_PAGES.length;bpInspectSlot=0;renderPass(pn)};
  $('bpdNext').onclick=()=>{bpInspectPage=(bpInspectPage+1)%BP_PAGES.length;bpInspectSlot=0;renderPass(pn)};
  return;
 }

 const nx=hs.find(h=>!h.un),pend=bpPending()-qs.filter(q=>q.rd).length;
 pn.innerHTML=`<div class='bpTop'><div class='bpBadge'>★</div><div><h1 class='bpTit'>PASE DE BATALLA</h1><div class='bpSub'>CAPÍTULO 7 · TEMPORADA 3 · CAZATESOROS</div></div><div class='bpLv'><small>NIVEL</small><b>${L}</b></div></div>
 <div class='bpBtns'><button class='bpY' id='bplv'>COMPRAR NIVELES · <i class='vb'>V</i> 100</button>${BPM.prem?`<span class='bpP'>★ PREMIUM ACTIVO</span>`:`<button class='bpG' id='bpbuy'>PREMIUM · <i class='vb'>V</i> ${BPREM}</button>`}${pend?`<button class='bpG' id='bpall'>RECLAMAR TODO (${pend})</button>`:''}<button class='bpG' id='bplock'>TAQUILLA</button></div>
 <div class='bpHint'>${nx?'Elige un conjunto para desbloquear en NV '+nx.lc.i:'¡Todos los conjuntos desbloqueados!'}</div>
 <div class='bpxp'><b>NIVEL ${L} / 20</b><div class='mp2'><i style='width:${pct}%'></i></div><span>${L>=20?'MÁXIMO':xp+' / '+BPX+' XP'}</span></div>
 <div class='bpHero'>${hs.map((h,j)=>`<img class='hh${j}${h.un?'':' lkd'}' src='${thumb('s'+h.si,()=>skinObj(h.si))}' alt='' data-inspect='${j}'>`).join('')}</div>
 <div class='bpSets'>${BP_PAGES.map((p,j)=>`<div class='bpk${BPM.unl.includes(p.skinId)?' dn':''}' data-page='${j}'><img src='${thumb('s'+bpSi(p.skinId),()=>skinObj(bpSi(p.skinId)))}' alt=''><b>${p.title}</b><small>NV ${p.lvl}</small></div>`).join('')}</div>
 <div class='bpqs'><div><h3 class='sc'>DESAFÍOS DIARIOS</h3>${qs.filter(q=>!q.wk).map(q=>`<div class='bpq1${q.rd?' rd':''}${q.dn?' dn':''}'><div><b>${q.t}</b><div class='mp2'><i style='width:${Math.round(q.cu/q.n*100)}%'></i></div><small>${q.cu} / ${q.n}</small></div>${q.dn?'<em>✔</em>':q.rd?`<button data-q='${q.id}'>+${q.xp} XP</button>`:`<span>+${q.xp} XP</span>`}</div>`).join('')}</div><div><h3 class='sc'>DESAFÍOS SEMANALES</h3>${qs.filter(q=>q.wk).map(q=>`<div class='bpq1${q.rd?' rd':''}${q.dn?' dn':''}'><div><b>${q.t}</b><div class='mp2'><i style='width:${Math.round(q.cu/q.n*100)}%'></i></div><small>${q.cu} / ${q.n}</small></div>${q.dn?'<em>✔</em>':q.rd?`<button data-q='${q.id}'>+${q.xp} XP</button>`:`<span>+${q.xp} XP</span>`}</div>`).join('')}</div></div>
 <h3 class='sc'>RECOMPENSAS · Fila superior GRATIS · Fila inferior ★ PREMIUM</h3>
 <div class='bpt'>${[...Array(20)].map((_,j)=>`<div class='bpc'><div class='bph${j==L?' nx':''}'>NV ${j+1}</div>${(()=>{const r=BPR[j][0],dn=BPM.cf.includes(j+1),lk=j+1>L,rd=!dn&&!lk;return `<div class='bpr f${dn?' dn':''}${rd?' rd':''}${lk?' lk':''}' data-bp='f${j+1}'>${ic_(r)}<span>${nm_(r)}</span><small>${dn?'✔ RECL':rd?'RECLAMAR':'NV '+(j+1)}</small></div>`})()}${(()=>{const r=BPR[j][1],dn=BPM.cp.includes(j+1),lk=j+1>L||!BPM.prem,rd=!dn&&!lk;return `<div class='bpr p${dn?' dn':''}${rd?' rd':''}${lk?' lk':''}' data-bp='p${j+1}'>${ic_(r)}<span>${nm_(r)}</span><small>${dn?'✔ RECL':rd?'RECLAMAR':'★ PREM'}</small></div>`})()}</div>`).join('')}</div>`;

 pn.querySelectorAll('[data-inspect]').forEach(el=>el.onclick=()=>{bpInspectPage=+el.dataset.inspect;bpInspectSlot=0;renderPass(pn)});
 pn.querySelectorAll('[data-page]').forEach(el=>el.onclick=()=>{bpInspectPage=+el.dataset.page;bpInspectSlot=0;renderPass(pn)});
 pn.querySelectorAll('[data-bp]').forEach(e=>e.onclick=()=>{const sd=e.dataset.bp[0],i=+e.dataset.bp.slice(1);if(bpClaim(sd,i)){toast('¡Recompensa reclamada!');bpBadge();renderPass(pn)}else if(i>L)toast('Sube al nivel '+i+' para desbloquearlo');else if(sd=='p'&&!BPM.prem)toast('Necesitas el Pase Premium')});
 pn.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{bpQClaim(b.dataset.q);renderPass(pn)});
 const by=$('bpbuy');if(by)by.onclick=()=>{if(!ADMIN&&P.coins<BPREM){toast('No tienes suficientes PV');return}if(!ADMIN)P.coins-=BPREM;BPM.prem=1;coinsUpd();bpSave();bpBadge();toast('★ Pase Premium desbloqueado');renderPass(pn)};
 $('bplv').onclick=()=>{if(L>=20){toast('Ya estás en el nivel máximo');return}if(!ADMIN&&P.coins<100){toast('No tienes suficientes PV');return}if(!ADMIN)P.coins-=100;coinsUpd();BPM.xp=(L+1)*BPX;bpSave();bpBadge();toast('⭐ Nivel '+(L+1)+' comprado');renderPass(pn)};
 const ba=$('bpall');if(ba)ba.onclick=()=>{let c=0;for(let i=1;i<=L;i++){if(bpClaim('f',i))c++;if(bpClaim('p',i))c++}toast(c+' recompensas reclamadas');bpBadge();renderPass(pn)};
 $('bplock').onclick=()=>goTab('lock','skin');
}
(()=>{const st=document.createElement('style');st.textContent=`#pn.pase{top:0;left:0;right:0;bottom:0;border-radius:0;padding:74px max(3vw,28px) 100px;background:radial-gradient(circle at 50% 20%,#ff9438 0%,#e44f14 38%,#851c78 70%,#180f38 100%)!important;overflow:auto}
body.tab-pase #rdy,body.tab-pase .slotp,body.tab-pase #modeDiscovery,body.tab-pase #dz{display:none!important}body.tab-pase::after{display:none!important}
#pbd{display:none;margin-left:6px;background:#ff4a4a;color:#fff;border-radius:10px;padding:1px 7px;font-size:11px;font-style:normal;text-shadow:none}
.bpTop{display:flex;align-items:center;gap:14px}.bpBadge{width:58px;height:58px;border-radius:14px;background:linear-gradient(160deg,#ffe14a,#e08a00);display:flex;align-items:center;justify-content:center;font-size:34px;color:#fff;box-shadow:0 3px 10px #0006}
.bpTit{margin:0;font:900 italic 34px 'Lilita One',system-ui;letter-spacing:1px;text-shadow:0 3px 0 #0a3a8a}.bpSub{font:800 13px system-ui;opacity:.95;letter-spacing:1px;color:#ffe14a}
.bpLv{margin-left:auto;background:rgba(11,61,140,.82);border:2px solid rgba(255,255,255,.35);border-radius:10px;padding:6px 16px;text-align:center}.bpLv small{display:block;font-size:11px;font-weight:800}.bpLv b{font:900 28px system-ui}
.bpBtns{display:flex;gap:10px;flex-wrap:wrap;margin:14px 0 6px;align-items:center}.bpY{border:0;background:#ffe814;color:#111;font:900 15px system-ui;padding:12px 22px;border-radius:4px;cursor:pointer;transform:skewX(-6deg);box-shadow:0 4px 12px rgba(0,0,0,.35)}
.bpG{border:0;background:rgba(255,255,255,.22);color:#fff;font:900 13px system-ui;padding:12px 18px;border-radius:4px;cursor:pointer;transform:skewX(-6deg);backdrop-filter:blur(4px)}.bpY:hover,.bpG:hover{filter:brightness(1.15)}
.bpHint{text-align:right;font:800 13px system-ui;text-shadow:0 1px 3px #000a;margin-top:-34px;color:#ffea75}
.bpHero{display:flex;justify-content:center;align-items:flex-end;height:42vh;min-height:220px;margin:6px 0 -26px;position:relative}
.bpHero::after{content:'';position:absolute;bottom:0;left:0;right:0;height:42px;background:linear-gradient(to top,#180f38,transparent);pointer-events:none}
.bpHero img{height:68%;margin:0 -2.4vw;filter:drop-shadow(0 14px 12px #0008);cursor:pointer;transition:transform .15s}.bpHero img:hover{transform:translateY(-6px) scale(1.04)}.bpHero img.hh1,.bpHero img.hh4{height:82%}.bpHero img.hh2,.bpHero img.hh3{height:100%;z-index:2}.bpHero img.lkd{filter:brightness(.3) contrast(1.2) drop-shadow(0 10px 8px #0006)}
.bpSets{display:flex;gap:8px;overflow-x:auto;padding:6px 2px 12px;justify-content:center}.bpk{flex:none;width:124px;height:144px;background:linear-gradient(180deg,#2a3fb0,#162070);border:3px solid rgba(255,255,255,.3);border-radius:6px;cursor:pointer;display:flex;flex-direction:column;align-items:center;padding:6px;text-align:center;transform:skewX(-4deg)}
.bpk img{width:80px;height:80px;object-fit:contain}.bpk b{font:900 11px system-ui;margin-top:2px;color:#fff}.bpk small{font:800 10px system-ui;margin-top:auto;background:rgba(0,0,0,.5);border-radius:3px;padding:2px 6px;color:#ffe14a}.bpk:hover{border-color:#ffe14a;box-shadow:0 0 16px rgba(255,225,74,.5)}.bpk.dn{opacity:.6}
.bpxp{display:flex;align-items:center;gap:12px;margin:14px 0;font-weight:900}.bpxp .mp2{flex:1;height:16px}.bpxp span{min-width:110px;text-align:right;font-size:13px}.bpP{color:#ffe14a;font-weight:900}
.bpqs{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;margin-top:12px}.bpq1{display:flex;align-items:center;gap:10px;background:linear-gradient(180deg,#34428c,#141a45);border:2px solid rgba(255,255,255,.15);border-radius:10px;padding:8px 12px;margin-bottom:8px}.bpq1>div{flex:1}.bpq1 .mp2{margin:4px 0}.bpq1 small{font-size:11px;opacity:.85}.bpq1.rd{border-color:#ffe14a}.bpq1.dn{opacity:.55}.bpq1 button{border:0;border-radius:8px;padding:8px 10px;font-weight:900;cursor:pointer;background:#ffe14a;color:#222}.bpq1 span{font-weight:900;font-size:12px;opacity:.8}
.bpt{display:flex;gap:10px;overflow-x:auto;padding:6px 2px 14px;margin-top:6px}.bpc{flex:none;width:118px;display:flex;flex-direction:column;gap:8px}.bph{text-align:center;font-weight:900;background:rgba(0,0,0,.45);border-radius:8px;padding:4px;font-size:12px}.bph.nx{background:#ffe14a;color:#222}
.bpr{height:120px;border-radius:10px;border:3px solid #6d86ff;background:linear-gradient(160deg,#3b6cf0,#1a3ec0);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:6px;text-align:center;cursor:pointer;font-size:11px;font-weight:800}.bpr.p{border-color:#ffd23f;background:linear-gradient(160deg,#7b3fe4,#3a1a96)}.bpr img{width:56px;height:56px;object-fit:contain}.bpr small{font-size:9px;font-weight:900}.bpr.lk{filter:saturate(.45) brightness(.8)}.bpr.rd{box-shadow:0 0 14px #ffe14a}.bpr.dn{opacity:.5}.bpv{font-size:20px;display:flex;align-items:center;gap:4px;height:56px}
/* Skin Detail Inspection View */
.bpd-wrap{position:absolute;inset:70px 32px 90px;display:grid;grid-template-columns:320px 1fr 300px;gap:24px;align-items:center;padding:20px}
.bpd-left{display:flex;flex-direction:column;gap:10px;z-index:2}
.bpd-bread{font:900 11px system-ui;letter-spacing:1.5px;color:#7ee8ff}
.bpd-cat{font:900 12px system-ui;letter-spacing:1.2px;color:#ffe14a}
.bpd-title{margin:0;font:900 italic 38px/1.05 'Lilita One',system-ui;letter-spacing:1px;text-shadow:0 3px 10px rgba(0,0,0,.8)}
.bpd-desc{margin:4px 0 10px;font:500 13px/1.45 system-ui;color:#e2ecff}
.bpd-compat{font:700 12px/1.4 system-ui;color:#a8c4ff}
.bpd-sec{border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.1);color:#fff;font:900 12px system-ui;padding:10px 16px;border-radius:6px;cursor:pointer;width:fit-content;transform:skewX(-4deg)}
.bpd-sec:hover{background:rgba(255,255,255,.22)}
.bpd-stage{position:relative;height:100%;display:flex;align-items:center;justify-content:center;overflow:hidden}
.bpd-spot{position:absolute;width:340px;height:340px;border-radius:50%;background:radial-gradient(circle,rgba(255,200,60,.38) 0%,rgba(255,120,20,.12) 60%,transparent 80%);pointer-events:none}
.bpd-spin-hint{position:absolute;bottom:10px;left:50%;transform:translateX(-50%);font:800 11px system-ui;color:#ffffff99;pointer-events:none}
.bpd-right{display:flex;flex-direction:column;gap:12px;z-index:2;align-items:flex-end}
.bpd-req{background:rgba(10,20,50,.75);border:1px solid rgba(255,255,255,.25);border-radius:10px;padding:12px 16px;width:100%;box-sizing:border-box;display:flex;flex-direction:column;gap:4px;font:900 12px system-ui;text-align:right}
.bpd-req span.ok{color:#5aff7a}
.bpd-btn{width:100%;border:0;border-radius:6px;padding:14px 18px;font:900 italic 15px/1 'Lilita One',system-ui;letter-spacing:.8px;cursor:pointer;text-align:center;transform:skewX(-5deg);box-shadow:0 4px 14px rgba(0,0,0,.45)}
.bpd-btn.pri{background:linear-gradient(180deg,#ffe14a,#ffb800);color:#121829}
.bpd-btn.pri:hover{filter:brightness(1.08)}
.bpd-btn.alt{background:rgba(255,255,255,.18);color:#fff;font-size:13px;font-family:system-ui}
.bpd-bottom{position:absolute;left:32px;right:32px;bottom:16px;display:flex;flex-direction:column;gap:8px;background:rgba(6,16,42,.85);border:1px solid rgba(255,255,255,.2);border-radius:12px;padding:12px 18px;backdrop-filter:blur(6px)}
.bpd-strip-lbl{font:900 11px system-ui;letter-spacing:1px;color:#ffe14a}
.bpd-tiles{display:flex;gap:10px;overflow-x:auto;padding-bottom:4px}
.bpd-tile{flex:none;width:96px;height:84px;background:linear-gradient(160deg,#2a3fb0,#141e62);border:2px solid rgba(255,255,255,.22);border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;cursor:pointer;padding:4px;text-align:center;font:800 10px system-ui}
.bpd-tile img{width:46px;height:46px;object-fit:contain}
.bpd-tile.on{border-color:#ffe14a;box-shadow:0 0 12px rgba(255,225,74,.6)}
.bpd-nav{display:flex;align-items:center;gap:14px;font:900 12px system-ui;padding-top:4px;border-top:1px solid rgba(255,255,255,.1)}
.bpd-nav button{border:0;background:rgba(255,255,255,.15);color:#fff;font:900 11px system-ui;padding:6px 12px;border-radius:6px;cursor:pointer}
.bpd-nav button:hover{background:rgba(255,255,255,.28)}
@media(max-width:860px){.bpd-wrap{grid-template-columns:1fr;grid-template-rows:auto auto auto;inset:64px 16px 84px;overflow-y:auto}.bpd-right{align-items:stretch}.bpd-bottom{display:none}}
#veh{display:none;position:fixed;left:50%;bottom:120px;transform:translateX(-50%);width:min(420px,70vw);z-index:5;color:#fff;font:800 13px system-ui;text-shadow:0 1px 3px #000;pointer-events:none}.vbar{height:16px;border-radius:8px;background:#0009;overflow:hidden;margin-top:4px;position:relative}.vbar b{display:block;height:100%}.vbar span{position:absolute;inset:0;text-align:center;line-height:16px;font-size:11px}
#vp{display:none;position:fixed;left:50%;bottom:30%;transform:translateX(-50%);background:#000a;color:#fff;font:800 14px system-ui;padding:8px 16px;border-radius:8px;z-index:5;pointer-events:none}`;document.head.appendChild(st);document.body.insertAdjacentHTML('beforeend',"<div id='veh'></div><div id='vp'></div>")})();

const MF_CORE_GEO=new THREE.SphereGeometry(.12,6,5),MF_FIN_GEO=new THREE.PlaneGeometry(.44,.14),MF_CONE_GEO=new THREE.ConeGeometry(.12,.48,6).rotateX(-Math.PI/2);
const MF_CORE_MAT=new THREE.MeshBasicMaterial({color:0xfff9d0,transparent:true,opacity:.96,blending:THREE.AdditiveBlending,depthWrite:false});
const MF_FIN_MAT=new THREE.MeshBasicMaterial({color:0xff9c24,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
function makeGun(i,c,pk){const g=new THREE.Group(),dk=0x3a3d46,ng=0x1c1d22,md=0x9a6234,ac=0x8d939e;let t;
 const lensMat=TM['__lens']||(TM['__lens']=new THREE.MeshPhysicalMaterial({color:0x4ce0ff,roughness:0.06,metalness:0.1,clearcoat:1,clearcoatRoughness:0.04,envMapIntensity:1.8}));
 const B=(w,h,d,col,x,y,z,tx,rx)=>{const m=part(g,w,h,d,col,x,y,z);m.material=tm(col,tx);if(rx)m.rotation.x=rx;return m};
 const C=(r,l,col,x,y,z,tx)=>{const k_='c'+r+'_'+l,m=new THREE.Mesh(GC[k_]||(GC[k_]=new THREE.CylinderGeometry(r,r,l,10).rotateX(Math.PI/2)),tx==='lens'?lensMat:tm(col,tx));m.position.set(x,y,z);g.add(m);return m};
 if(i==0){B(.1,.12,.46,dk,0,0,-.28);B(.104,.045,.4,c,0,.035,-.28);B(.085,.095,.28,ng,0,0,-.62);[-.54,-.62,-.7].forEach(z=>B(.095,.025,.03,ac,0,0,z));
  C(.022,.22,ac,0,.01,-.86);C(.034,.09,ng,0,.01,-.99);B(.03,.09,.03,ng,0,.085,-.72);B(.05,.03,.26,ng,0,.085,-.28);C(.035,.17,ng,0,.14,-.28);C(.026,.012,0x66e0ff,0,.14,-.19,'lens');
  B(.07,.15,.1,c,0,-.13,-.36,'metal',.15);B(.07,.11,.1,c,0,-.24,-.39,'metal',.35);B(.065,.15,.08,ng,0,-.12,-.1,'metal',-.3);B(.02,.015,.12,ng,0,-.11,-.2);
  B(.06,.06,.18,ac,0,0,.04);B(.085,.16,.16,dk,0,-.03,.18);B(.095,.18,.035,ng,0,-.035,.27);t=-1.1}
 else if(i==1){B(.11,.13,.34,dk,0,0,-.2);B(.115,.05,.26,c,0,0,-.2);C(.035,.72,ac,0,.045,-.73);C(.03,.62,ng,0,-.035,-.68);
  B(.11,.09,.26,md,0,-.04,-.7,'tablas');[-.62,-.7,-.78].forEach(z=>B(.118,.095,.025,0x6b4222,0,-.04,z,'tablas'));
  C(.045,.04,ng,0,.045,-1.08);B(.02,.035,.02,0xffd84a,0,.095,-1.06);B(.08,.1,.14,md,0,-.05,.03,'tablas',.25);B(.095,.17,.24,md,0,-.09,.18,'tablas',.2);B(.105,.19,.035,ng,0,-.115,.3,'metal',.2);B(.02,.015,.13,ng,0,-.1,-.13);
  [-.28,-.2,-.12].forEach(z=>C(.018,.05,0xd8342c,.07,0,z));t=-1.4}
 else if(i==2){B(.075,.075,.36,ac,0,.025,-.2);B(.08,.05,.28,dk,0,-.035,-.18);[-.06,-.09,-.12].forEach(z=>B(.08,.06,.012,ng,0,.025,z));C(.018,.04,ng,0,.025,-.39);
  B(.02,.03,.02,ng,0,.078,-.36);B(.05,.025,.03,ng,0,.075,-.04);B(.065,.19,.085,dk,0,-.13,-.05,'metal',-.25);B(.072,.11,.055,c,0,-.13,-.05,'metal',-.25);B(.075,.025,.095,ng,0,-.23,-.025,'metal',-.25);B(.02,.015,.11,ng,0,-.12,-.15);B(.02,.06,.015,ng,0,-.09,-.2);t=-.4}
 else if(i==3){const gr=0x5d7a3a;B(.1,.13,.6,gr,0,0,-.25);B(.104,.05,.5,c,0,.05,-.25);C(.026,.9,ng,0,.02,-1.0);C(.045,.12,ng,0,.02,-1.48);B(.09,.06,.12,ng,0,.02,-1.4);C(.05,.36,ac,0,.17,-.3);C(.058,.02,0x2aa0ff,0,.17,-.49,'lens');C(.05,.02,0x2aa0ff,0,.17,-.11,'lens');B(.03,.06,.03,ng,0,.11,-.38);B(.03,.06,.03,ng,0,.11,-.2);B(.07,.16,.1,ng,0,-.14,-.12,'metal',-.3);B(.07,.12,.12,ng,0,-.12,-.36);B(.09,.15,.32,gr,0,-.04,.18);B(.1,.2,.04,ng,0,-.06,.35);[-1,1].forEach(q=>{const m=B(.02,.28,.02,ng,q*.06,-.14,-.82);m.rotation.z=q*.35});t=-1.56}
 else if(i==4){B(.1,.14,.42,0x34373e,0,0,-.18);B(.105,.06,.3,c,0,.06,-.2);B(.06,.03,.34,ng,0,.1,-.2);C(.025,.16,ac,0,0,-.46);C(.035,.08,ng,0,0,-.56);B(.07,.15,.08,0x3aa04a,0,-.12,-.05,'metal',-.25);B(.07,.18,.07,ng,0,-.14,-.3);B(.09,.12,.18,0x3aa04a,0,-.02,.12);t=-.62}
 else{const q_=PKS[pk??P.pk??0]||PKS[0],sh=q_[5],GW=(w,h,d,col,x,y,z)=>glow(B(w,h,d,col,x,y,z),col);
 if(sh=='axe'){B(.06,.06,1,q_[3],0,0,-.42,'tablas');B(.075,.075,.2,ng,0,0,-.05,'venda');B(.1,.12,.16,dk,0,0,-.88);B(.04,.34,.26,q_[1],0,.06,-.98);B(.045,.12,.14,q_[2],0,.24,-1.06);B(.05,.1,.14,dk,0,-.12,-.8);t=-1.1}
 else if(sh=='scythe'){B(.05,.05,1.25,q_[3],0,0,-.5,'tablas');B(.07,.07,.2,ng,0,0,-.02,'venda');[[.12,-1.1,0],[.3,-1.12,.22],[.46,-1.18,.5],[.58,-1.3,.85]].forEach(([x,z,r])=>{GW(.2,.035,.09,q_[1],x,0,z).rotation.y=r;GW(.2,.04,.025,q_[2],x,0,z-.05).rotation.y=r});t=-1.3}
 else if(sh=='hammer'){B(.06,.06,1,q_[3],0,0,-.42,'tablas');B(.075,.075,.2,ng,0,0,-.05,'venda');B(.34,.2,.22,q_[1],0,0,-.95);[-1,1].forEach(q=>GW(.06,.24,.26,q_[2],q*.2,0,-.95));GW(.32,.04,.04,q_[2],0,.12,-.95);t=-1.05}
 else if(sh=='sword'){B(.05,.05,.24,q_[3],0,0,-.1,'tablas');B(.26,.04,.06,dk,0,0,-.26);GW(.045,.045,.95,q_[1],0,0,-.78);GW(.02,.02,.95,q_[2],0,0,-.78);t=-1.3}
 else{B(.06,.06,.9,q_[3],0,0,-.4,'tablas');B(.075,.075,.22,ng,0,0,-.07,'venda');B(.17,.13,.16,dk,0,0,-.88);[-1,1].forEach(q=>{const m=B(.3,.075,.095,q_[1],q*.22,0,-.86);m.rotation.y=q*.28;const p=B(.13,.045,.06,0xdfe4ec,q*.4,0,-.78);p.rotation.y=q*.55});B(.18,.145,.04,q_[2],0,0,-.88);t=-1}}
 const m=new THREE.Group();
 const mCore=new THREE.Mesh(MF_CORE_GEO,MF_CORE_MAT);m.add(mCore);
 const mCone=new THREE.Mesh(MF_CONE_GEO,MF_FIN_MAT);mCone.position.z=-.22;m.add(mCone);
 const mF1=new THREE.Mesh(MF_FIN_GEO,MF_FIN_MAT);mF1.rotation.z=Math.PI/4;m.add(mF1);
 const mF2=new THREE.Mesh(MF_FIN_GEO,MF_FIN_MAT);mF2.rotation.z=-Math.PI/4;m.add(mF2);
 const mF3=new THREE.Mesh(MF_FIN_GEO,MF_FIN_MAT);mF3.rotation.y=Math.PI/2;mF3.position.z=-.12;m.add(mF3);
 m.position.z=t;m.visible=false;g.add(m);g.userData.m=m;g.position.z=.1;g.scale.setScalar(1.3);return g}
// objetos de curación y escudo
function makeVenda(){const g=new THREE.Group(),tela=lam(0xf3ead8,TX.venda),fin=lam(0xf3ead8,TX.espiral),banda=mt(0x1fbf8f);
 const rollo=(r,l,x,y,z,acostado)=>{const q=new THREE.Group(),m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,l,18),[tela,fin,fin]),b=new THREE.Mesh(new THREE.CylinderGeometry(r*1.06,r*1.06,l*.24,18,1,true),banda);q.add(m,b);q.position.set(x,y,z);if(acostado)q.rotation.z=Math.PI/2;g.add(q)};
 rollo(.18,.52,0,.18,0,1);rollo(.18,.52,0,-.18,0,1);rollo(.15,.46,0,.5,0,1);part(g,.14,.045,.02,0xffffff,0,.18,.195);part(g,.045,.14,.02,0xffffff,0,.18,.196);return g}
function makePocion(){const g=new THREE.Group(),vidrio=new THREE.MeshPhysicalMaterial({color:0xd5efff,transparent:true,opacity:0.36,roughness:0.06,metalness:0.05,clearcoat:1.0,clearcoatRoughness:0.04,envMapIntensity:1.6,depthWrite:false}),liq=new THREE.MeshStandardMaterial({color:0x1fa8ff,emissive:0x0b5cc8,emissiveIntensity:0.85,roughness:0.15,metalness:0.05});
 const add=(ge,ma,y)=>{const m=new THREE.Mesh(ge,ma);m.position.y=y;g.add(m);return m},cil=(a,b,h)=>new THREE.CylinderGeometry(a,b,h,8);
 add(cil(.2,.24,.36),liq,-.08);add(cil(.25,.28,.5),vidrio,-.04);add(cil(.11,.25,.16),vidrio,.29);add(cil(.11,.11,.14),vidrio,.44);add(cil(.135,.135,.045),mt(0xffd23f),.51);add(cil(.11,.095,.14),lam(0xc58a4c,TX.corteza),.57);
 [[-.1,-.15,.22],[.08,-.02,.2],[.02,-.2,.23],[.12,-.14,.18]].forEach(p=>{const m=add(new THREE.SphereGeometry(.025,6,4),mt(0xdff6ff),p[1]);m.position.x=p[0];m.position.z=p[2]});return g}
function pivot(p,x,y){const q=new THREE.Group();q.position.set(x,y,0);p.add(q);return q}
function makeChar(s,gi){const g=new THREE.Group(),o={g};g.rotation.order='YXZ';
 part(g,.7,.8,.4,s.s,0,1.1,0);part(g,.72,.16,.42,s.p,0,.75,0);
 const hd=pivot(g,0,1.5);o.hd=hd;const hp=(w,h,d,c,x,y,z)=>part(hd,w,h,d,c,x,y-1.5,z);
 hp(.46,.46,.46,s.k,0,1.75,0);
 hp(.11,.11,.02,0xffffff,-.1,1.78,-.236);hp(.11,.11,.02,0xffffff,.1,1.78,-.236);
 hp(.06,.07,.02,0x111111,-.09,1.78,-.245);hp(.06,.07,.02,0x111111,.09,1.78,-.245);
 hp(.1,.025,.02,0x2a1a1a,-.1,1.88,-.238);hp(.1,.025,.02,0x2a1a1a,.1,1.88,-.238);
 if(s.h!='mask')hp(.13,.03,.02,0x6a2f2f,0,1.64,-.238);
 part(g,.5,.55,.22,s.p,0,1.15,.31);
 const a=(w,h,d,c,x,y,z)=>part(hd,w,h,d,c,x,y-1.5,z);
 ({cap(){a(.5,.14,.5,s.p,0,2.02,0);a(.5,.04,.25,s.p,0,1.97,-.35)},ears(){a(.14,.3,.14,s.s,-.14,2.12,0);a(.14,.3,.14,s.s,.14,2.12,0)},helmet(){a(.56,.34,.56,s.s,0,1.97,0);a(.4,.12,.05,s.p,0,1.8,-.25)},
 leaf(){a(.1,.4,.1,s.p,0,2.15,0);a(.3,.08,.2,0x4fd05a,.1,2.3,0)},visor(){a(.5,.14,.05,s.p,0,1.8,-.24)},crown(){a(.5,.12,.5,s.s,0,2.04,0);[-.18,0,.18].forEach(x=>a(.1,.16,.1,s.s,x,2.17,0))},
 mask(){a(.48,.2,.48,0x111111,0,1.64,0);a(.5,.12,.5,s.s,0,2.0,0)},antenna(){a(.05,.35,.05,0x999999,0,2.15,0);a(.12,.12,.12,s.p,0,2.37,0)},
 urban(){a(.5,.14,.5,s.p,0,2.02,0);a(.5,.04,.26,s.p,0,1.97,.36);a(.64,.48,.14,s.s,0,1.82,.33);part(g,.42,.1,.05,s.p,0,.98,-.22)},
 ninja(){a(.5,.1,.5,s.s,0,1.98,0);a(.48,.2,.48,0x101018,0,1.64,0);glow(a(.4,.07,.03,s.p,0,1.8,-.255),s.p);a(.1,.1,.44,s.s,.16,1.95,.4);a(.1,.1,.32,s.s,.2,1.85,.52);glow(part(g,.2,.05,.06,s.p,0,1.28,-.215),s.p)},
 arctic(){const w=0xf4f8fc;a(.6,.14,.6,w,0,2,0);a(.1,.42,.54,w,-.29,1.8,0);a(.1,.42,.54,w,.29,1.8,0);a(.6,.46,.1,w,0,1.8,.28);a(.5,.1,.04,0x14161c,0,1.82,-.255);glow(a(.4,.06,.03,0x55c6ff,0,1.82,-.27),0x55c6ff);part(g,.7,.12,.46,w,0,1.42,0)},
 knight(){const au=0xffc83a;a(.58,.5,.58,au,0,1.8,0);a(.44,.07,.03,0x111111,0,1.82,-.295);a(.04,.4,.03,0x111111,0,1.74,-.295);a(.08,.3,.5,0xd62828,0,2.18,.04);a(.06,.1,.5,au,0,2.06,0);part(g,.3,.12,.3,au,-.46,1.5,0);part(g,.3,.12,.3,au,.46,1.5,0)},
 neon(){glow(a(.56,.05,.56,s.p,0,2.1,0),s.p);glow(a(.4,.1,.03,0xff3df0,0,1.8,-.26),0xff3df0);glow(a(.05,.3,.05,0xff3df0,-.18,2.25,0),0xff3df0);glow(a(.05,.3,.05,0xff3df0,.18,2.25,0),0xff3df0);glow(part(g,.5,.05,.05,s.p,0,1.12,-.205),s.p);glow(part(g,.2,.06,.2,s.p,-.45,1.5,0),s.p);glow(part(g,.2,.06,.2,s.p,.45,1.5,0),s.p)},
 cmd(){const au=0xffd23f;a(.58,.16,.58,s.s,0,2.03,0);a(.52,.04,.3,0x111111,0,1.97,-.38);glow(a(.1,.1,.02,au,0,2.05,-.295),au);part(g,.28,.07,.26,au,-.43,1.5,0);part(g,.28,.07,.26,au,.43,1.5,0);glow(part(g,.08,.1,.02,au,-.15,1.3,-.215),au);glow(part(g,.08,.1,.02,0xd62828,-.03,1.3,-.215),0xd62828);glow(part(g,.08,.1,.02,au,.09,1.3,-.215),au)}})[s.h]();
 const arm=x=>{const q=pivot(g,x,1.45);part(q,.2,.7,.2,s.s,0,-.3,0);part(q,.2,.2,.2,s.k,0,-.7,0);return q};o.aL=arm(-.45);o.aR=arm(.45);
 const leg=x=>{const q=pivot(g,x,.72);part(q,.28,.72,.28,0x2d3140,0,-.36,0);part(q,.3,.12,.36,s.p,0,-.68,-.03);return q};o.lL=leg(-.18);o.lR=leg(.18);
 o.gp=pivot(g,.36,1.22);o.guns=[];for(let i=0;i<6;i++)if(gi<0||gi==i){const gn=makeGun(i,s.p);gn.scale.setScalar(1.12);if(i==5){gn.rotation.z=Math.PI/2;gn.position.set(0,0,.08)}else gn.position.set(0,0,HOLD[i][0]);o.gp.add(gn);o.guns[i]=gn}
 if(gi<0)[makeVenda,makePocion].forEach((mk,j)=>{const it=new THREE.Group(),m=mk();m.scale.setScalar(.42);it.add(m);const fl=new THREE.Object3D();fl.visible=false;it.add(fl);it.userData.m=fl;it.position.set(0,j?0:-.05,HOLD[6+j][0]);it.visible=false;o.gp.add(it);o.guns[6+j]=it});if(gi<0){const hm=makeGun(5,0xffffff,7);hm.scale.setScalar(1.12);hm.rotation.z=Math.PI/2;hm.position.set(0,0,.08);hm.visible=false;o.gp.add(hm);o.guns[8]=hm;const pg=makePlungerGun();pg.position.set(0,0,HOLD[9][0]);pg.visible=false;o.gp.add(pg);o.guns[9]=pg}
 o.sh=new THREE.Mesh(new THREE.CircleGeometry(.6,10).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0,transparent:true,opacity:.2,depthWrite:false}));o.ch=makeChute();g.add(o.ch);sc.add(g,o.sh);return o}
const CG=new THREE.SphereGeometry(2.4,14,7,0,Math.PI*2,0,Math.PI/2),cp_=CG.attributes.position,cc2=new Float32Array(cp_.count*3),q2=new THREE.Color();for(let i=0;i<cp_.count;i++){const a=Math.atan2(cp_.getZ(i),cp_.getX(i));q2.set(Math.floor((a+Math.PI)/(Math.PI/4))%2?0xffffff:0xff5a3c);cc2.set([q2.r,q2.g,q2.b],i*3)}CG.setAttribute('color',new THREE.BufferAttribute(cc2,3));const CGM=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:0.78,metalness:0.03,normalMap:TXN.tela,normalScale:new THREE.Vector2(0.45,0.45)}),CL=new THREE.BufferGeometry().setFromPoints([[2.4,0],[0,2.4],[-2.4,0],[0,-2.4]].flatMap(p=>[V(p[0],3.2,p[1]),V(0,1.7,0)])),CLM=new THREE.LineBasicMaterial({color:0xdddddd});
const GP=[['Clásico',0xff5a3c,0xffffff,0],['Océano',0x2fc4ee,0xffffff,150],['Oro',0xffd23f,0x222222,200],['Neón',0xb44cff,0x3dff9a,250],['Fuego',0xff3030,0xffa020,300]],GG={};function chuteGeo(i){if(GG[i])return GG[i];const g=CG.clone(),p=g.attributes.position,c=new Float32Array(p.count*3),q=new THREE.Color();for(let j=0;j<p.count;j++){const a=Math.atan2(p.getZ(j),p.getX(j));q.set(Math.floor((a+Math.PI)/(Math.PI/4))%2?GP[i][2]:GP[i][1]);c.set([q.r,q.g,q.b],j*3)}g.setAttribute('color',new THREE.BufferAttribute(c,3));return GG[i]=g}
function makeChute(){const g=new THREE.Group(),m=new THREE.Mesh(CG,CGM);m.position.y=3.2;g.add(m,new THREE.LineSegments(CL,CLM));g.visible=false;return g}
let FP=false;function applyView(){const c=P.c;if(c)c.g.children.forEach(ch=>{if(ch!==c.ch)ch.visible=!FP||ch===c.aL||ch===c.aR||ch===c.gp})}
const _projV=V(0,0,0);
function projectWorldToScreen(wx:number,wy:number,wz:number,out= _projV){
 if(isCanvas2D&&c2d){
  const p=c2d.projectToScreen(wx,wy,wz);
  out.set((p.x/Math.max(1,innerWidth))*2-1,-((p.y/Math.max(1,innerHeight))*2-1),p.visible?0:2);
  return out;
 }
 out.set(wx,wy,wz).project(cam);
 return out;
}
const DMG_POOL=Array.from({length:20},()=>{const el=document.createElement('div');el.className='dn';el.style.cssText='display:none;left:0;top:0;will-change:transform,opacity';document.body.appendChild(el);return{el,ttl:0,x:0,y:0}});
let dmgPoolIdx=0;
function dmgNum(p,n,c){
 const v=projectWorldToScreen(p.x,p.y,p.z,_projV);
 if(v.z>1)return;
 const slot=DMG_POOL[dmgPoolIdx];dmgPoolIdx=(dmgPoolIdx+1)%DMG_POOL.length;
 slot.ttl=0.8;
 slot.x=(v.x*.5+.5)*innerWidth+(Math.random()-.5)*40;
 slot.y=(-v.y*.5+.5)*innerHeight;
 slot.el.textContent=String(n);
 slot.el.style.color=c=='gold'?'#ffd23a':c=='blue'?'#46b4ff':'#fff';
 slot.el.style.left=slot.x.toFixed(0)+'px';
 slot.el.style.top=slot.y.toFixed(0)+'px';
 slot.el.style.opacity='1';
 slot.el.style.transform='translate(0px,0px)';
 slot.el.style.display='block';
}
let AC,audioEnabled=false,sfxEnabled=true,windGain,windFilter,noiseBuffer;try{if(localStorage.getItem('mr_sfx')==='0')sfxEnabled=false}catch(e){}function initAudio(){try{if(!AC){const AudioCtx=window.AudioContext||(window as any).webkitAudioContext;AC=new AudioCtx();noiseBuffer=AC.createBuffer(1,AC.sampleRate*2,AC.sampleRate);const data=noiseBuffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;windFilter=AC.createBiquadFilter();windFilter.type='lowpass';windFilter.frequency.value=850;windGain=AC.createGain();windGain.gain.value=0;windFilter.connect(windGain);windGain.connect(AC.destination);const wind=AC.createBufferSource();wind.buffer=noiseBuffer;wind.loop=true;wind.connect(windFilter);wind.start()}if(AC.state==='suspended')AC.resume().catch(()=>{});audioEnabled=true}catch(e){toast('El audio no está disponible en este navegador')}}addEventListener('pointerdown',initAudio,{capture:true});addEventListener('keydown',initAudio,{capture:true});function beep(f,d){if(!audioEnabled||!sfxEnabled)return;try{const AudioCtx=window.AudioContext||(window as any).webkitAudioContext;AC=AC||new AudioCtx();const o=AC.createOscillator(),g=AC.createGain();o.frequency.value=f;o.type='square';g.gain.value=.05;o.connect(g);g.connect(AC.destination);o.onended=()=>{try{o.disconnect();g.disconnect()}catch(e){}};o.start();o.stop(AC.currentTime+d)}catch(e){}}function spatialShot(pos,weapon){if(!audioEnabled||!sfxEnabled||!AC||!noiseBuffer)return;const now=AC.currentTime,p=AC.createPanner();p.panningModel='HRTF';p.distanceModel='inverse';p.refDistance=4;p.maxDistance=180;p.rolloffFactor=1.2;if(p.positionX){p.positionX.value=pos.x;p.positionY.value=pos.y;p.positionZ.value=pos.z}else p.setPosition(pos.x,pos.y,pos.z);p.connect(AC.destination);const src=AC.createBufferSource(),filter=AC.createBiquadFilter(),gain=AC.createGain();src.buffer=noiseBuffer;filter.type='lowpass';filter.frequency.setValueAtTime(weapon===1?1100:2100,now);filter.frequency.exponentialRampToValueAtTime(180,now+.16);gain.gain.setValueAtTime(weapon===1?.38:.24,now);gain.gain.exponentialRampToValueAtTime(.001,now+.19);src.connect(filter);filter.connect(gain);gain.connect(p);src.onended=()=>{try{src.disconnect();filter.disconnect();gain.disconnect();p.disconnect()}catch(e){}};src.start(now);src.stop(now+.2);const osc=AC.createOscillator(),og=AC.createGain();osc.type='triangle';osc.frequency.setValueAtTime(weapon===1?105:72,now);osc.frequency.exponentialRampToValueAtTime(38,now+.12);og.gain.setValueAtTime(.22,now);og.gain.exponentialRampToValueAtTime(.001,now+.13);osc.connect(og);og.connect(p);osc.onended=()=>{try{osc.disconnect();og.disconnect()}catch(e){}};osc.start(now);osc.stop(now+.14)}function updateAudio(){if(!audioEnabled||!AC)return;const l=AC.listener;if(l.positionX){l.positionX.value=P.x;l.positionY.value=P.y;l.positionZ.value=P.z;l.forwardX.value=-Math.sin(P.yaw);l.forwardY.value=Math.sin(P.pitch);l.forwardZ.value=-Math.cos(P.yaw);l.upX.value=0;l.upY.value=1;l.upZ.value=0}else{l.setPosition(P.x,P.y,P.z);l.setOrientation(-Math.sin(P.yaw),Math.sin(P.pitch),-Math.cos(P.yaw),0,1,0)}if(windGain){const height=Math.max(0,P.y-P.gh),speed=Math.hypot(P.vx,P.vz),volume=!sfxEnabled||P.bus||!started?0:!P.g&&height>8?Math.min(.2,(height/180)*(.35+speed/20)):0;windGain.gain.setTargetAtTime(volume,AC.currentTime,.16);windFilter.frequency.setTargetAtTime(500+Math.min(1500,speed*55),AC.currentTime,.2)}}
function hitFx(brk,kill,hs){const m=$('hm');m.style.opacity=1;m.style.color=kill?'#f33':hs?'#ffd23a':'#fff';setTimeout(()=>m.style.opacity=0,90);beep(kill?300:brk?900:hs?1200:700,.06)}
let ADMIN=false;try{ADMIN=localStorage.getItem('mr_admin')==='1'}catch(e){}
function coinsUpd(){$('pv').innerHTML="<i class='vb'>V</i> "+(ADMIN?'∞':P.coins.toLocaleString('es'));try{localStorage.setItem('mr_c2',P.coins)}catch(e){}if(typeof triggerCloudSave==='function')triggerCloudSave(false)}
const gSlotIdx=(i:number)=>i===PKI?5:i===6?6:i===7?7:i===8?8:i===9?9:(i>9?gunVisualIdx(i):i);
function showGun(c,i){const vi=gSlotIdx(i);c.guns.forEach((q,j)=>q&&(q.visible=j==vi))}
// agarre: [posición del arma, mano derecha (y,z), mano izquierda (y,z)] en coordenadas del arma
const HOLD=[[-.45,[-.13,-.12],[-.08,-.38]],[-.52,[-.1,-.02],[-.08,-.42]],[-.5,[-.14,-.05],[-.17,-.05]],[-.55,[-.14,-.12],[-.1,-.4]],[-.4,[-.12,-.05],[-.12,-.3]],null,[-.6,[-.08,0],[-.08,0]],[-.6,[-.1,0],[-.1,0]],null,[-.45,[-.12,-.05],[-.12,-.25]]];
const DOWN_=V(0,-1,0),T_a=V(0,0,0);
function armTo(a,sx,sy,sz,tx,ty,tz){a.position.set(sx,sy,sz);T_a.set(tx-sx,ty-sy,tz-sz);const L=T_a.length();a.quaternion.setFromUnitVectors(DOWN_,T_a.divideScalar(L));a.scale.set(1,Math.max(.8,Math.min(1.5,L/.7)),1)}
function pickPose(c,ph,amp,sw){const t=sw>0?1-sw/.46:-1;let a=.75,g=.95,tw=0,lean=0;const e=u=>u*u*(3-2*u),mix=(p,q,u)=>p+(q-p)*u;
 if(t>=0){if(t<.35){const u=e(t/.35);a=mix(.75,2.75,u);g=mix(.95,2.15,u);tw=mix(0,-.4,u);lean=mix(0,.14,u)}
  else if(t<.55){const u=((t-.35)/.2)**2;a=mix(2.75,.65,u);g=mix(2.15,-.75,u);tw=mix(-.4,.32,u);lean=mix(.14,-.3,u)}
  else{const u=e((t-.55)/.45);a=mix(.65,.75,u);g=mix(-.75,.95,u);tw=mix(.32,0,u);lean=mix(-.3,0,u)}}
 else a+=Math.sin(ph)*amp*.5;
 c.aR.rotation.set(a,0,.06);c.aL.rotation.set(t>=0?a*.85:-Math.sin(ph)*amp,0,t>=0?.55:-.08);
 c.gp.position.set(.45,1.45-.7*Math.cos(a),-.7*Math.sin(a));c.gp.rotation.set(g,0,0);c.g.rotation.y+=tw;c.g.rotation.x+=lean}
function anim(c,ph,amp,aim,pt,rl,kk,cr,sw_){
 const kVal=Math.min(1.8,Math.max(0,kk||0));
 c.g.rotation.order='YXZ';c.g.rotation.x=0;c.g.rotation.z=0;
 c.lL.rotation.x=Math.sin(ph)*amp*1.2;c.lR.rotation.x=-Math.sin(ph)*amp*1.2;c.g.scale.y=1-.25*(+cr||0);c.aL.position.set(-.45,1.45,0);c.aR.position.set(.45,1.45,0);c.aL.scale.set(1,1,1);c.aR.scale.set(1,1,1);c.aL.rotation.set(0,0,0);c.aR.rotation.set(0,0,0);c.gp.position.set(.36,1.22,-.05);c.gp.rotation.set(0,0,0);
 const t=c.guns?c.guns.findIndex(q=>q&&q.visible):-1;
 if(aim&&(t==5||t==8)){pickPose(c,ph,amp,sw_||0);return}
 if(aim&&t>=0&&HOLD[t]){const[off,hr,hl]=HOLD[t],bob=Math.sin(ph*2)*amp*.025,rld=rl>0,kickPitch=kVal*.24,p=(rld?pt-.55+Math.sin(rl*9)*.06:pt)+kickPitch,co=Math.cos(p),si=Math.sin(p),back=kVal*.16,up=kVal*.045;
  c.gp.position.set(.36,1.22+bob+up,-.05+back);c.gp.rotation.set(p,0,kVal*Math.sin(kVal*28)*.045);
  const at=(h,x,a,sx,sy,sz)=>{const ly=h[0]*1.12,lz=h[1]*1.12+off;armTo(a,sx,sy,sz,x,1.22+bob+up+ly*co-lz*si,-.05+back+ly*si+lz*co)};
  at(hr,.4,c.aR,.45,1.45,-.04+kVal*.06);if(t==6||t==7){c.aL.rotation.set(.5+Math.sin(ph)*amp*.3,0,.2)}else if(rld){const w2=Math.sin(rl*9);at([hl[0]-.12-Math.max(0,w2)*.2,hl[1]+.1],.24,c.aL,-.3,1.4,-.18)}else at(hl,.28,c.aL,-.3,1.4,-.18+kVal*.04)}
 else{c.aL.rotation.x=-Math.sin(ph)*amp;c.aR.rotation.x=Math.sin(ph)*amp}}
// ---------- estado ----------
const P={crs:0,land:0,roll:0,tilt:0,yr:0,stp:0,x:0,y:500,z:0,vx:0,vz:0,vy:0,yaw:0,pitch:.2,hp:100,rl:0,cd:0,fl:0,kick:0,xhKick:0,camKick:0,g:false,coy:0,jb:0,gh:0,ph:0,wet:0,sk:0,sh:0,bus:0,use:0,decline:0,wood:0,stone:0,metal:0,cr:0,coins:80,earn:0},A=[0,0,0],k={},builds=[],HB=[],bots=[];let tool=0,buildMode=false,over=false,started=false,T=0,SR=R*1.12;
const SLOT=[null,null,null,null,null];let BP=0;const cur=()=>!buildMode&&tool>0?SLOT[tool-1]:null,curT=()=>{const s=cur();if(!s)return PKI;if(s.t===9)return 8;if(s.t===10)return 9;if(s.t===5||s.t===6)return s.t+1;return gunVisualIdx(s.t)};
function setSkin(i){P.sk=i;if(P.c){sc.remove(P.c.g,P.c.sh)}P.c=makeChar(SK[i],-1);showGun(P.c,started?curT():0);P.c.ch.children[0].geometry=chuteGeo(P.gl||0);try{localStorage.setItem('mr_eq',i);localStorage.setItem('mr_eqn',SK[i].n)}catch(e){}applyView();if(typeof syncLobbyIdentity==='function')syncLobbyIdentity()}
let own=[1,0,0,0,0,0,0,0,0];try{const o=JSON.parse(localStorage.getItem('mr_own')||'null');if(o)own=o}catch(e){}SK.forEach((s_,i)=>{if(!s_.shop)own[i]=1});const hx=c=>'#'+c.toString(16).padStart(6,'0');let tab='play',mode='solo',NBOT=30,PRAC=false;try{const s_=parseInt(localStorage.getItem('mr_nb')||'',10);if(isFinite(s_))NBOT=Math.max(10,Math.min(30,s_))}catch(e){}let lockCat='skin',ownP=[1,0,0,0,0],ownG=[1,0,0,0,0],ownE=[1,0,0,0,0],EQE=[0];try{ownG=JSON.parse(localStorage.getItem('mr_og')||'null')||ownG;ownE=JSON.parse(localStorage.getItem('mr_oe')||'null')||ownE;EQE=JSON.parse(localStorage.getItem('mr_eqe')||'null')||EQE;P.gl=+localStorage.getItem('mr_gl')||0;ownP=JSON.parse(localStorage.getItem('mr_op')||'null')||ownP;P.pk=+localStorage.getItem('mr_pk')||0}catch(e){}if(!ownP[P.pk])P.pk=0;P.gl=P.gl||0;
const EM=[{n:'Baile predet.',p:0},{n:'Floss',p:100},{n:'Take the L',p:200},{n:'Griddy',p:300},{n:'Victoria',p:500}],SKP=[0,150,150,150,150,250,200,200],THC:Record<string,string>={};let TR:any=null,TS:any=null,TC:any=null,TR_ENV:any=null,thumb2DOnly=!ren||renderModePref==='c2d';
const sv=()=>{try{localStorage.setItem('mr_so',JSON.stringify(SK.filter((s_,i)=>s_.shop&&own[i]).map(s_=>s_.id)));localStorage.setItem('mr_own',JSON.stringify(own));localStorage.setItem('mr_og',JSON.stringify(ownG));localStorage.setItem('mr_oe',JSON.stringify(ownE));localStorage.setItem('mr_eqe',JSON.stringify(EQE));localStorage.setItem('mr_gl',P.gl);localStorage.setItem('mr_op',JSON.stringify(ownP));localStorage.setItem('mr_pk',P.pk)}catch(e){}if(typeof triggerCloudSave==='function')triggerCloudSave(false)};
const ICS:Record<string,HTMLStyleElement>={};function ic(key,url){if(!ICS[key]){const st=document.createElement('style');st.textContent=`.ic-${key}{background-image:url("${url}")}`;document.head.appendChild(st);ICS[key]=st}return `<i class='ic ic-${key}'></i>`}
function clearThumbCache(){Object.keys(THC).forEach(k=>delete THC[k]);Object.keys(ICS).forEach(k=>{try{ICS[k]?.remove?.()}catch(e){}delete ICS[k]});if(!started&&tab!=='play')panel()}
function gunThumb(t,pk){return thumb('w'+t+'_'+(pk??''),()=>{const vi=t===PKI?PKI:gunVisualIdx(t);const g=vi===9?makePlungerGun():makeGun(vi,0x5a5f6a,pk),o=new THREE.Group();if(g.userData?.m?.parent)g.userData.m.parent.remove(g.userData.m);g.position.set(0,0,0);g.rotation.set(0,Math.PI/2,t==PKI?-.7:.08);o.add(g);o.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(o),c=b.getCenter(V(0,0,0)),s=b.getSize(V(0,0,0)),k_=1.9/Math.max(s.x,s.y,0.01);o.scale.setScalar(k_);o.position.copy(c).multiplyScalar(-k_);return o},0,5.4)}
function healThumb(t){return thumb('h'+t,()=>{const o=new THREE.Group(),m=t==5?makeVenda():makePocion();m.position.y=t==5?-.17:0;o.add(m);o.scale.setScalar(t==5?1.7:1.9);return o},0,5.4)}
function buildThumb(i){return thumb('b'+i,()=>{const geo=i==0?bx(4,3,.4):i==1?bx(4,.3,4):i==2?bx(4,.3,5):new THREE.ConeGeometry(2.7,2.4,4).rotateY(Math.PI/4);const m=new THREE.Mesh(geo,lam(0x8fc8ff,TX.tablas)),o=new THREE.Group();m.rotation.order='YXZ';m.rotation.y=.6;m.rotation.x=i==0?.1:i==1?.55:i==2?-.6:.22;o.add(m);o.scale.setScalar(.4);return o},0,5.4)}
function thumb2DMeta(key:string):[number,string]{
 if(key.startsWith('b')){const i=+key.slice(1);return[0x8fc8ff,['Pared','Suelo','Rampa','Tejado'][i]||'Pieza']}
 if(key.startsWith('h')){const i=+key.slice(1);return i===5?[0xf3ead8,'Venda']:[0x1fa8ff,'Escudo']}
 if(key.startsWith('w')){
  const[wt,pt]=key.slice(1).split('_');const wi=+wt;
  if(wi===PKI){const p=PKS[+(pt||0)]||PKS[0];return[p[1] as number,String(p[0])]}
  if(wi===9)return[0x66ccff,'Martillo de Thor'];
  if(wi===10)return[0xff8a1f,'Lanzaventosas'];
  return[0x93a8c8,W[wi]?.n||'Arma'];
 }
 if(key.startsWith('s')){const i=+key.slice(1);return[SK[i]?.s??0x3b6cff,SK[i]?.n||'Skin']}
 if(key.startsWith('g')){const i=+key.slice(1).split('_')[0];return[(GP[i]?.[1] as number)??0xff5a3c,String(GP[i]?.[0]||'Ala')]}
 if(key.startsWith('e')){const i=+key.slice(1).split('_')[0];return[SK[P.sk]?.s??0x3b6cff,EM[i]?.n||'Gesto']}
 return[0x8fc8ff,''];
}
function thumb(key,bd,cy=1.1,cz=7.2){
 if(THC[key])return THC[key];
 if(thumb2DOnly){const[c_,lb_]=thumb2DMeta(key);return THC[key]=create2DThumb(key,c_,lb_)}
 if(!TR){
  try{
   TR=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
   TR.setSize(220,280);TR.setPixelRatio(1);TR.outputColorSpace=THREE.SRGBColorSpace;TR.toneMapping=THREE.ACESFilmicToneMapping;TR.toneMappingExposure=1.08;
   TS=new THREE.Scene();try{const tp=new THREE.PMREMGenerator(TR);TR_ENV=tp.fromScene(new RoomEnvironment(),0.04);TS.environment=TR_ENV.texture;tp.dispose()}catch(e){}
   TS.add(new THREE.HemisphereLight(0xffffff,0x6e6288,1.1));
   const l=new THREE.DirectionalLight(0xfff4e0,1.8);l.position.set(2,4,5);
   const lr=new THREE.DirectionalLight(0x88b8ff,0.7);lr.position.set(-3,2,-4);
   TS.add(l,lr);TC=new THREE.PerspectiveCamera(28,220/280,.5,60);
  }catch(e){
   thumb2DOnly=true;TR=null;
   const[c_,lb_]=thumb2DMeta(key);return THC[key]=create2DThumb(key,c_,lb_);
  }
 }
 TC.position.set(0,cy+.15,cz);TC.lookAt(0,cy,0);const o=bd();TS.add(o);TR.render(TS,TC);TS.remove(o);return THC[key]=TR.domElement.toDataURL();
}
function chr(i,gun){const c=makeChar(SK[i],-1);sc.remove(c.g,c.sh);showGun(c,gun);c.ch.visible=false;c.g.rotation.y=Math.PI+.45;return c}
const skinObj=i=>{const c=chr(i,-1);anim(c,0,0,false,0);c.aL.rotation.z=-.12;c.aR.rotation.z=.12;return c.g},gliderObj=i=>{const c=chr(P.sk,-1);c.ch.visible=true;c.ch.children[0].geometry=chuteGeo(i);anim(c,0,0,false,0);return c.g},emoObj=i=>{const c=chr(P.sk,-1);anim(c,0,0,false,0);c.g.position.y=emoPose(c,i,.4);return c.g};
function setGl(i){P.gl=i;P.c.ch.children[0].geometry=chuteGeo(i);if(typeof syncLobbyIdentity==='function')syncLobbyIdentity()}
function act(k,i){const o=k=='s'?own:k=='g'?ownG:k=='p'?ownP:ownE,pr=k=='s'?(SK[i].pr??(SKP[i]||0)):k=='g'?GP[i][3]:k=='p'?PKS[i][4]:EM[i].p;
 if(tab=='shop'){if(o[i]){toast('Ya lo tienes: equípalo en el Vestuario');return}if(!ADMIN&&P.coins<pr){toast('No tienes suficientes PV');return}if(!ADMIN)P.coins-=pr;o[i]=1;coinsUpd();sv();stat('buys');toast('¡Comprado!');renderDance()}
 else{if(k=='s')setSkin(i);else if(k=='g')setGl(i);else if(k=='p'){P.pk=i;setSkin(P.sk)}else{const j=EQE.indexOf(i);if(j>=0&&EMO.id==i){if(EQE.length>1){EQE.splice(j,1);toast('Gesto quitado de la rueda')}stopEmote()}else{if(j<0){if(EQE.length<6)EQE.push(i);else toast('La rueda solo admite 6 gestos')}startEmote(i)}}sv()}
 panel()}
function panel(){document.body.classList.remove('tab-play','tab-lock','tab-shop','tab-mis','tab-pase');document.body.classList.add('tab-'+tab);const pn=$('pn');pn.style.display=tab=='play'?'none':'block';pn.className=tab;$('lkn').style.display=tab=='lock'?'block':'none';if(tab!='lock')stopEmote();if(tab=='play')return;if(tab=='mis'){renderMissions(pn);return}if(tab=='pase'){renderPass(pn);return}const nm=(k,i)=>k=='s'?SK[i].n:k=='g'?GP[i][0]:k=='p'?PKS[i][0]:EM[i].n,pr=(k,i)=>k=='s'?(SK[i].pr??(SKP[i]||0)):k=='g'?GP[i][3]:k=='p'?PKS[i][4]:EM[i].p,ow=(k,i)=>(k=='s'?own:k=='g'?ownG:k=='p'?ownP:ownE)[i],im=(k,i)=>k=='s'?thumb('s'+i,()=>skinObj(i)):k=='g'?thumb('g'+i+'_'+P.sk,()=>gliderObj(i),2.6,12.5):k=='p'?gunThumb(PKI,i):thumb('e'+i+'_'+P.sk,()=>emoObj(i)),items=k=>(k=='s'?SK:k=='g'?GP:k=='p'?PKS:EM).map((_,i)=>i);
if(tab=='shop'){const cd=(k,i)=>{const o=ow(k,i),p=pr(k,i);return `<div class='card${o?' ow':''}' data-k='${k}' data-i='${i}'><img src='${im(k,i)}' alt='${nm(k,i)}'>${o?'':'<em>NUEVO</em>'}<span>${nm(k,i)}</span><small>${o?'EN VESTUARIO':p?`<i class='vb'>V</i> ${p}`:'GRATIS'}</small></div>`};pn.innerHTML=`<h2 class='ti'>TIENDA DE OBJETOS</h2><p class='su'>Cada eliminación te da 5 <i class='vb'>V</i> y la victoria 50 · pulsa un objeto para comprarlo</p><h3 class='sc'>SKINS</h3><div class='grid'>${items('s').filter(i=>!isBp('s',i)).map(i=>cd('s',i)).join('')}</div><h3 class='sc'>PICOS</h3><div class='grid'>${items('p').filter(i=>!isBp('p',i)).map(i=>cd('p',i)).join('')}</div><h3 class='sc'>PARACAÍDAS</h3><div class='grid'>${items('g').map(i=>cd('g',i)).join('')}</div><h3 class='sc'>GESTOS</h3><div class='grid'>${items('e').map(i=>cd('e',i)).join('')}</div>`}
else if(lockCat=='music'){renderMusic(pn)}
else{const K={skin:'s',pickaxe:'p',glider:'g',emote:'e'}[lockCat],sel=i=>K=='s'?P.sk==i:K=='g'?P.gl==i:K=='p'?P.pk==i:EMO.id==i,list=K=='s'?SK.map((_,i)=>i):items(K);
const pods=[['skin','01','PERSONAJES','🎭',SK[P.sk]?.n||'Banana',thumb('s'+P.sk,()=>skinObj(P.sk))],['pickaxe','02','PICOS','⛏',PKS[P.pk]?.[0]||'Pico',gunThumb(PKI,P.pk)],['glider','03','ALAS','🪂',GP[P.gl]?.[0]||'Ala',thumb('g'+P.gl+'_'+P.sk,()=>gliderObj(P.gl),2.6,12.5)],['emote','04','GESTOS','💃',EMO.id>=0?EM[EMO.id].n:'Rueda',thumb('e0_'+P.sk,()=>emoObj(0))],['music','05','MÚSICA','🎵','Pistas',thumb('e1_'+P.sk,()=>emoObj(1))]];
pn.innerHTML=`<div class='lk'><div class='lk-hd'><div><small style='letter-spacing:1px;text-transform:uppercase'>Pasillo de Casilleros Metálicos</small><h2 class='ti' style='margin:2px 0 0'>VESTUARIO</h2></div><span class='lock-ver' id='lockerVersion'>v34.20 · C7S3</span></div>
<p class='su' style='margin:4px 0 12px;font-size:12px'>Haz clic en una taquilla para acercarte y abrir sus puertas con animación 3D:</p>
<div class='lock-hall'><div class='lock-row'>${pods.map(([c,num,tag,ico,curName,pImg])=>`<div class='lock-pod${lockCat==c?' active open':''}' data-lockpod='${c}'><div class='lock-door'><div class='lock-tag'>#${num} ${tag}</div><div class='lock-icon'>${ico}</div><div class='lock-name'>${curName}</div><div class='lock-door-vents'><span></span><span></span><span></span></div><div class='lock-handle'></div></div><div class='lock-inside'><div class='lock-inside-glow'></div><img class='lock-inside-preview' src='${pImg}' alt=''><small style='font:900 10px system-ui;color:#ffe14a;margin-top:4px'>TAQUILLA ABIERTA</small></div></div>`).join('')}</div></div>
<div class='lk-sec'><div style='display:flex;justify-content:space-between;align-items:center'><h3>${ {skin:'PERSONAJES Y ATUENDOS',pickaxe:'PICOS Y HERRAMIENTAS',glider:'ALAS DELTAS Y PARACAÍDAS',emote:'GESTOS Y BAILES'}[lockCat] }</h3><small style='opacity:.8'>Equipado: <b>${lockCat=='pickaxe'?PKS[P.pk][0]:lockCat=='glider'?GP[P.gl][0]:lockCat=='emote'&&EMO.id>=0?EM[EMO.id].n:SK[P.sk].n}</b></small></div>${K=='e'?`<small>Toca un gesto para bailarlo y añadirlo a la rueda (tecla B en partida). Tócalo otra vez mientras suena para quitarlo.</small>`:''}<div class='lg'>${list.filter(i=>ow(K,i)).map(i=>`<div class='tl${sel(i)?' sel':''}' data-k='${K}' data-i='${i}'><img src='${im(K,i)}' alt='${nm(K,i)}'>${K=='e'&&EQE.includes(i)?`<i>${EQE.indexOf(i)+1}</i>`:''}</div>`).join('')}</div><div style='display:flex;gap:10px;flex-wrap:wrap'><button class='mb on' id='sv'>GUARDAR ARSENAL</button> <button class='mb' id='tobp'>⭐ PASE DE BATALLA · NV ${bpLvl()}</button></div></div></div>`;
$('lkn').innerHTML=`<b>${lockCat=='pickaxe'?PKS[P.pk][0]:lockCat=='glider'?GP[P.gl][0]:lockCat=='emote'&&EMO.id>=0?EM[EMO.id].n:SK[P.sk].n}</b><br><small>Atuendo · estilo Mini Royale</small>`}
pn.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>act(b.dataset.k,+b.dataset.i));
pn.querySelectorAll('[data-lockpod]').forEach(b=>b.onclick=()=>{const c=b.dataset.lockpod;if(c){beep(190,.07);setTimeout(()=>beep(380,.11),85);lockCat=c;stopEmote();panel()}});
const s_=$('sv');if(s_)s_.onclick=()=>{sv();toast('Arsenal guardado')};const tb_=$('tobp');if(tb_)tb_.onclick=()=>goTab('pase')}
const MODE_META:Record<string,{title:string;sub:string;tag:string;desc:string}>={
 solo:{title:'SOLITARIO',sub:'COMPLETAR',tag:'BATTLE ROYALE',desc:'Salta del autobús de batalla sobre la isla completa, busca cofres y armas, construye coberturas y sobrevive a la tormenta hasta ser el último en pie.'},
 duo:{title:'DÚOS',sub:'COMPAÑERO IA',tag:'BATTLE ROYALE',desc:'Forma equipo de 2 jugadores con un amigo o compañero IA. Si caes, tu aliado podrá reiniciarte en las furgonetas de la isla.'},
 triad:{title:'ARENA TRÍADA',sub:'3 JUGADORES · FFA · META 20',tag:'NUEVO · COLISEO TÁCTICO',desc:'Combate frenético Todos contra Todos para exactamente 3 jugadores en un coliseo simétrico de 150×150 m. Elige tu arsenal gratis dentro de tu casa-base segura, obtén +100 vida/escudo por baja y alcanza 20 eliminaciones.'},
 city:{title:'CIUDAD TÁCTICA',sub:'CIUDAD LULA · ARSENAL LEGENDARIO · ESCUDO ∞',tag:'NUEVO · COMBATE URBANO',desc:'Solo Ciudad Lula rodeada de campo con límites claros. Empiezas con escopeta, subfusil, fusil y francotirador legendarios más poción de escudo ilimitada, y puedes activar o desactivar la tormenta antes de jugar.'}
};
let pendingMode=mode,cityStormOn=true,modePrivacy:'public'|'private'='public';
function syncPrivateRoomUI(){
 const codeEl=$('modePrivCode'),hintEl=$('modePrivHint');
 if(codeEl)codeEl.textContent=net?.party?.code||'MR-00000';
 if(hintEl){
  const cnt=net?.party?.members?.length||1;
  hintEl.textContent=cnt>1?`${cnt} jugador(es) en tu grupo listos`:'Crea sala o invita a tu amigo';
 }
}
function createModeMapPreviews(){
 const triadImg=$('triadCardImg') as HTMLImageElement|null;
 const cityImg=$('cityCardImg') as HTMLImageElement|null;
 if(triadImg){
  const cv=document.createElement('canvas');cv.width=420;cv.height=240;
  const g=cv.getContext('2d');
  if(g){
   const sky=g.createLinearGradient(0,0,0,240);
   sky.addColorStop(0,'#1e3a8a');sky.addColorStop(0.45,'#3b82f6');sky.addColorStop(1,'#0f172a');
   g.fillStyle=sky;g.fillRect(0,0,420,240);
   g.save();g.translate(210,126);g.scale(1.22,0.72);
   const gr=g.createRadialGradient(0,0,12,0,0,115);
   gr.addColorStop(0,'#53ce41');gr.addColorStop(1,'#2f9623');
   g.fillStyle=gr;g.beginPath();g.arc(0,0,112,0,Math.PI*2);g.fill();
   g.strokeStyle='#bbf7d0';g.lineWidth=4;g.stroke();
   const cols=['#2563eb','#dc2626','#d97706'];
   TRIAD_BASES.forEach((b,idx)=>{
    const bx_=b.cx*1.32,bz_=b.cz*1.32;
    g.save();g.translate(bx_,bz_);g.rotate(Math.atan2(b.fx,b.fz));
    g.fillStyle='rgba(0,0,0,0.28)';g.fillRect(-16,-12,32,26);
    g.fillStyle=cols[idx];g.fillRect(-15,-14,30,24);
    g.fillStyle='#f8fafc';g.fillRect(-13,-12,26,4);
    g.strokeStyle='#ffffff';g.lineWidth=2;g.strokeRect(-15,-14,30,24);
    g.restore();
   });
   g.restore();
   g.fillStyle='rgba(255,255,255,0.9)';g.font='900 13px system-ui';g.textAlign='center';
   g.fillText('CÉSPED + 3 BASES',210,28);
   triadImg.src=cv.toDataURL('image/png');
  }
 }
 if(cityImg){
  const cv=document.createElement('canvas');cv.width=420;cv.height=240;
  const g=cv.getContext('2d');
  if(g){
   g.fillStyle='#3f8e2f';g.fillRect(0,0,420,240);
   const scale=420/(CITY.limit*2.25),cx=CITY.capX,cz=CITY.capZ;
   const f=(wx:number,wz:number):[number,number]=>[210+(wx-cx)*scale,120+(wz-cz)*scale*0.86];
   for(let j=0;j<120;j+=2)for(let i=0;i<210;i+=2){
    const wx=cx+(i*2-210)/scale,wz=cz+(j*2-120)/(scale*0.86),h=H(wx,wz);
    g.fillStyle=h<-0.2?'#255c80':h<1.4?'#d9c888':h<7?'#53aa42':h<14?'#448c36':'#757c70';
    g.fillRect(i*2,j*2,2.5,2.5);
   }
   g.strokeStyle='#d8c394';g.lineWidth=6;
   [[cx-120,cz],[cx+120,cz]].forEach((pt,idx,arr)=>{if(idx===0){g.beginPath();g.moveTo(...f(pt[0],pt[1]));g.lineTo(...f(arr[1][0],arr[1][1]));g.stroke()}});
   const pc=f(cx-62,cz-62),pe=f(cx+62,cz+62);
   g.fillStyle='#949aa6';g.fillRect(pc[0],pc[1],pe[0]-pc[0],pe[1]-pc[1]);
   const pf=f(cx,cz);
   g.fillStyle='#6f86a6';g.beginPath();g.arc(pf[0],pf[1],14,0,Math.PI*2);g.fill();
   g.fillStyle='#45b9ee';g.beginPath();g.arc(pf[0],pf[1],7,0,Math.PI*2);g.fill();
   BL.forEach(b=>{
    if(Math.abs(b.x-cx)>CITY.limit||Math.abs(b.z-cz)>CITY.limit)return;
    const tl=f(b.x-b.hx,b.z-b.hz),br=f(b.x+b.hx,b.z+b.hz);
    g.fillStyle=b.mid?'#475569':'#b4614c';
    g.fillRect(tl[0],tl[1],Math.max(3,br[0]-tl[0]),Math.max(3,br[1]-tl[1]));
   });
   const b0=f(cx-CITY.limit,cz-CITY.limit),b1=f(cx+CITY.limit,cz+CITY.limit);
   g.strokeStyle='#67e8f9';g.lineWidth=3;g.strokeRect(b0[0],b0[1],b1[0]-b0[0],b1[1]-b0[1]);
   cityImg.src=cv.toDataURL('image/png');
  }
 }
}
function syncLobbyModeCard(){
 const t=$('modeTitle'),s=$('modeSub'),m=MODE_META[mode]||MODE_META.solo;
 if(t)t.textContent=m.title;
 const priv=(mode==='triad'||mode==='city')&&modePrivacy==='private';
 if(s)s.textContent=mode==='triad'?(priv?'PRIVADA · SOLO AMIGOS':m.sub):mode==='city'?(priv?`PRIVADA · ${cityStormOn?'CON TORMENTA':'SIN TORMENTA'}`:`${NBOT} BOTS · ${cityStormOn?'CON TORMENTA':'SIN TORMENTA'}`):`${NBOT} BOTS · ${m.sub}`;
}
function syncModeDiscoveryUI(sel:string){
 pendingMode=MODE_META[sel]?sel:'solo';
 const m=MODE_META[pendingMode];
 document.querySelectorAll('#modeGrid .mb[data-m]').forEach(x=>x.classList.toggle('on',(x as HTMLElement).dataset.m===pendingMode));
 if($('modeDetailTag'))$('modeDetailTag').textContent=m.tag;
 if($('modeDetailTitle'))$('modeDetailTitle').textContent=m.title;
 if($('modeDetailDesc'))$('modeDetailDesc').textContent=m.desc;
 const canPriv=pendingMode==='triad'||pendingMode==='city';
 if(!canPriv&&modePrivacy==='private')modePrivacy='public';
 const botsRow=$('modeBotsRow'),triadInfo=$('modeTriadInfo'),cityInfo=$('modeCityInfo'),stormRow=$('modeStormRow'),privRow=$('modePrivacyRow'),privBox=$('modePrivRoomBox');
 if(privRow)privRow.hidden=!canPriv;
 if(privBox)privBox.hidden=!canPriv||modePrivacy!=='private';
 document.querySelectorAll('#modePrivacyRow [data-mode-priv]').forEach(x=>x.classList.toggle('on',(x as HTMLElement).dataset.modePriv===(modePrivacy==='private'?'1':'0')));
 if($('modePrivVal'))$('modePrivVal').textContent=modePrivacy==='private'?'PRIVADA (AMIGOS)':'PÚBLICA';
 syncPrivateRoomUI();
 if(botsRow)botsRow.hidden=pendingMode==='triad'||(canPriv&&modePrivacy==='private');
 if(triadInfo)triadInfo.hidden=pendingMode!=='triad';
 if(cityInfo)cityInfo.hidden=pendingMode!=='city';
 if(stormRow)stormRow.hidden=pendingMode!=='city';
}
const modeDiscovery=$('modeDiscovery'),modeChangeBtn=$('modeChangeBtn'),modeCloseBtn=$('modeClose'),modeAcceptBtn=$('modeAccept'),modeCancelBtn=$('modeCancel');
if(modeChangeBtn&&modeDiscovery)modeChangeBtn.onclick=()=>{syncModeDiscoveryUI(mode);modeDiscovery.hidden=false};
if(modeCloseBtn&&modeDiscovery)modeCloseBtn.onclick=()=>{modeDiscovery.hidden=true};
if(modeCancelBtn&&modeDiscovery)modeCancelBtn.onclick=()=>{modeDiscovery.hidden=true};
if(modeAcceptBtn&&modeDiscovery)modeAcceptBtn.onclick=()=>{mode=pendingMode;syncLobbyModeCard();modeDiscovery.hidden=true;toast(`Modo seleccionado: ${MODE_META[mode].title}${modePrivacy==='private'?' (Privada)':''}`)};
document.querySelectorAll('#nav button').forEach(b=>b.onclick=()=>{tab=b.dataset.t;document.querySelectorAll('#nav button').forEach(x=>x.classList.toggle('on',x==b));if(modeDiscovery)modeDiscovery.hidden=true;panel()});
document.querySelectorAll('#modeGrid .mb[data-m]').forEach(b=>b.onclick=()=>syncModeDiscoveryUI((b as HTMLElement).dataset.m||'solo'));
document.querySelectorAll('#modePrivacyRow [data-mode-priv]').forEach(b=>on(b,'click',()=>{
 modePrivacy=(b as HTMLElement).dataset.modePriv==='1'?'private':'public';
 syncModeDiscoveryUI(pendingMode);
 syncLobbyModeCard();
}));
if($('modePrivCreateBtn'))on($('modePrivCreateBtn')!,'click',async()=>{
 const res=await net.createPrivateRoom(getLocalMemberInfo());
 if(res.ok&&res.party){renderPartySlots(res.party);syncPrivateRoomUI();toast('Sala privada creada: '+res.party.code)}
 else toast(res.error||'No se pudo crear la sala');
});
if($('modePrivInviteBtn'))on($('modePrivInviteBtn')!,'click',()=>{
 if(modeDiscovery)modeDiscovery.hidden=true;
 setPanel('friendsPanel');renderFriendsPanel();
});
document.querySelectorAll('#modeStormRow [data-city-storm]').forEach(b=>on(b,'click',()=>{
 cityStormOn=(b as HTMLElement).dataset.cityStorm!=='0';
 document.querySelectorAll('#modeStormRow [data-city-storm]').forEach(x=>x.classList.toggle('on',x===b));
 if($('cityStormVal'))$('cityStormVal').textContent=cityStormOn?'ACTIVADA':'DESACTIVADA';
 syncLobbyModeCard();
}));
{const nbEl=$('nb') as HTMLInputElement|null;if(nbEl){nbEl.value=String(NBOT);if($('nbv'))$('nbv')!.textContent=String(NBOT);nbEl.oninput=(e:Event)=>{NBOT=Math.max(10,Math.min(30,Math.round(+(e.target as HTMLInputElement).value||30)));nbEl.value=String(NBOT);if($('nbv'))$('nbv')!.textContent=String(NBOT);try{localStorage.setItem('mr_nb',String(NBOT))}catch(err){}syncLobbyModeCard()}}}
syncModeDiscoveryUI(mode);syncLobbyModeCard();$('hp').onclick=()=>{const h=$('help');h.style.display=h.style.display=='none'?'block':'none'};
const helpCloseBtn=$('helpClose');if(helpCloseBtn)helpCloseBtn.onclick=()=>{const h=$('help');if(h)h.style.display='none'};
const INPUT_LABELS:Record<InputMode,string>={keyboard:'⌨️ Teclado',touch:'📱 Táctil',gamepad:'🎮 Mando'};
function syncInputUI(m:InputMode){
 const badge=$('inputBadge');
 if(badge){
  badge.textContent=m==='gamepad'&&inputMgr?.connectedPadName?`🎮 ${inputMgr.connectedPadName.slice(0,18)}`:INPUT_LABELS[m];
 }
 document.querySelectorAll('[data-input-pref]').forEach(el=>{
  el.classList.toggle('on',(el as HTMLElement).dataset.inputPref===inputMgr.preference);
 });
 document.querySelectorAll('[data-pad-layout]').forEach(el=>{
  el.classList.toggle('on',(el as HTMLElement).dataset.padLayout===inputMgr.layout);
 });
}
const inputMgr=new InputManager((m)=>{syncInputUI(m);if(started&&!paused&&!over&&m!=='keyboard'&&document.pointerLockElement){document.exitPointerLock&&document.exitPointerLock()}});
document.querySelectorAll('[data-input-pref]').forEach(b=>on(b,'click',()=>{inputMgr.setPreference(((b as HTMLElement).dataset.inputPref||'auto') as InputPreference);syncInputUI(inputMgr.mode)}));
document.querySelectorAll('[data-pad-layout]').forEach(b=>on(b,'click',()=>{inputMgr.setLayout(((b as HTMLElement).dataset.padLayout||'switch') as GamepadLayout);syncInputUI(inputMgr.mode)}));
syncInputUI(inputMgr.mode);
// --- Sistema de logros, cuentas en la nube (Firebase), amigos y multijugador en tiempo real (Socket.IO) ---
let cloudUser=null,cloudProfile=null,invitesUnsub=null,cloudFriends=[],pendingInvites=[];
let localReady=true,isQueuing=false,activeMatch=null,isMatchHost=false,serverMatchStartedAt=0,serverStormTarget=null;
let matchChests=0,matchBuilds=0,hurtByStormInMatch=false,pendingSelfDmg=0,pendingHealSync=false,lastStateSendAt=0,lastBotsSendAt=0,lootSeq=0,buildSeq=0;
const REMOTES=new Map(),REMOTE_BUILDS=new Map(),LOBBY_AVATARS=[];
function playerId(){if(cloudProfile?.mrId)return cloudProfile.mrId;let id=localStorage.getItem('mr_player_id');if(!id){id='MR-'+String(Math.floor(100000+Math.random()*900000));localStorage.setItem('mr_player_id',id)}return id}
function getLocalPlayerName(){return cloudProfile?.displayName||localStorage.getItem('mr_local_name')||'Jugador'}
function getLocalMemberInfo(){return{uid:cloudUser?.uid||net?.uid||'',mrId:playerId(),name:getLocalPlayerName(),skin:P.sk,pickaxe:P.pk,glider:P.gl,ready:localReady}}
function triggerCloudSave(immediate=false){
 if(!cloudProfile||!cloudUser)return;
 cloudProfile.coins=P.coins;cloudProfile.skin=P.sk;cloudProfile.pickaxe=P.pk;cloudProfile.glider=P.gl;cloudProfile.emote=Math.max(0,EMO.id);
 cloudProfile.ownedSkins=own.map((v,i)=>v?i:-1).filter(i=>i>=0);
 cloudProfile.ownedPickaxes=ownP.map((v,i)=>v?i:-1).filter(i=>i>=0);
 cloudProfile.ownedGliders=ownG.map((v,i)=>v?i:-1).filter(i=>i>=0);
 cloudProfile.ownedEmotes=ownE.map((v,i)=>v?i:-1).filter(i=>i>=0);
 cloudProfile.bpOwned=Boolean(BPM.prem);cloudProfile.bpXp=BPM.xp;
 cloudProfile.bpClaimed=[...BPM.cf.map(i=>'f'+i),...BPM.cp.map(i=>'p'+i)];
 cloudProfile.level=Math.max(1,bpLvl()+1);cloudProfile.xp=BPM.xp;
 cloudProfile.missions=Object.assign({},MS);
 cloudProfile.achievements=ach.getUnlocked();
 cloudProfile.totalKills=MS.kills||0;cloudProfile.totalWins=MS.wins||0;cloudProfile.totalMatches=MS.matches||0;
 if(immediate)void saveCloudProfileImmediate(cloudProfile).catch(()=>{});
 else scheduleCloudSave(cloudProfile);
}
ach=new AchievementManager({
 onReward:(coins)=>{if(!ADMIN){P.coins+=coins;coinsUpd()}},
 onSync:(ids)=>{if(cloudProfile){cloudProfile.achievements=ids;triggerCloudSave(false)}}
});
net=new NetClient({name:getLocalPlayerName(),mrId:playerId()});
function syncLobbyIdentity(){
 if(net){
  net.updatePartyMember({name:getLocalPlayerName(),mrId:playerId(),skin:P.sk,pickaxe:P.pk,glider:P.gl,ready:localReady});
 }
}
function updateReadyButton(){
 const el=$('rdy');if(!el)return;
 el.textContent=localReady?'✔ LISTO':'⏳ NO LISTO';
 el.classList.toggle('not-rdy',!localReady);
}
$('rdy').onclick=()=>{localReady=!localReady;updateReadyButton();net.updatePartyMember({ready:localReady})};
function clearLobbyAvatars(){while(LOBBY_AVATARS.length){const av=LOBBY_AVATARS.pop();if(av?.c){sc.remove(av.c.g,av.c.sh)}}}
function renderPartySlots(party){
 if(!party)return;
 if($('partyRoomCode'))$('partyRoomCode').textContent=party.code;
 if($('leavePartyBtn'))$('leavePartyBtn').style.display=(party.members.length>1||party.isPrivate)?'inline-block':'none';
 if($('roomState'))$('roomState').textContent=`Sala ${party.code} · ${party.members.length}/3 jugadores${party.isPrivate?' (Privada)':''}`;
 syncPrivateRoomUI();
 const others=party.members.filter(m=>m.socketId!==net.socketId).slice(0,2);
 if(others.length>=1)ach.unlock('squad_up');
 ['sl1','sl2'].forEach((id,idx)=>{
  const el=$(id);if(!el)return;
  const m=others[idx];
  if(m){
   el.classList.add('occ');
   el.innerHTML=`<div class="partyTag"><b>${escH(m.name)}</b><small class="${m.ready?'ok':'wt'}">${m.ready?'✔ LISTO':'⏳ ESPERANDO'}</small></div>`;
  }else{
   el.classList.remove('occ');
   el.innerHTML=`+<br>Invitar<br>amigo`;
  }
 });
 clearLobbyAvatars();
 others.forEach((m,idx)=>{
  const s=SK[m.skin]||SK[0];
  const c=makeChar(s,-1);
  showGun(c,0);
  c.ch.visible=false;
  const sideX=idx===0?-1.85:1.85;
  c.g.position.set(LB.x+sideX,LB.y,LB.z+0.45);
  c.sh.position.set(LB.x+sideX,LB.y+0.03,LB.z+0.45);
  LOBBY_AVATARS.push({c,member:m,sideX});
 });
}
net.socket.on('net:hello',(data)=>{if(data?.party)renderPartySlots(data.party)});
net.socket.on('party:state',(p)=>renderPartySlots(p));
net.socket.on('party:invited',(inv)=>{
 if(!inv?.roomCode)return;
 const exist=pendingInvites.find(x=>x.roomCode===inv.roomCode&&x.fromMrId===inv.fromMrId);
 if(!exist)pendingInvites.unshift({inviteId:'sock_'+Date.now(),fromUid:inv.fromUid,fromMrId:inv.fromMrId,fromName:inv.fromName,fromSkin:0,toUid:net.uid,toMrId:playerId(),roomCode:inv.roomCode,status:'pending',isSocketOnly:true});
 renderFriendsPanel();
 toast(`📩 Invitación de ${inv.fromName} (${inv.roomCode}) — Abre Amigos para unirte`);
});
function renderAccountPanel(){
 const st=$('accountState'),gBtn=$('accGoogle'),outBtn=$('accLogout');
 if(!st)return;
 if(cloudUser&&cloudProfile){
  st.innerHTML=`Sesión conectada: <b>${escH(cloudProfile.displayName)}</b><br><small>ID <b>${cloudProfile.mrId}</b> · Nivel ${cloudProfile.level} · Logros ${ach.getUnlocked().length}/12 ✓</small>`;
  if(gBtn)gBtn.style.display='none';
  if(outBtn)outBtn.style.display='inline-block';
  $('accName').value=cloudProfile.displayName;
 }else{
  st.innerHTML=`Modo local/invitado · Nombre: <b>${escH(getLocalPlayerName())}</b><br><small>ID local ${playerId()} · Logros ${ach.getUnlocked().length}/12</small>`;
  if(gBtn)gBtn.style.display='inline-block';
  if(outBtn)outBtn.style.display='none';
  $('accName').value=getLocalPlayerName();
 }
}
function renderFriendsPanel(){
 $('myFriendId').textContent=playerId();
 if(net.party?.code&&$('partyRoomCode'))$('partyRoomCode').textContent=net.party.code;
 const invBox=$('incomingInvites');
 if(invBox){
  invBox.innerHTML=pendingInvites.length?`<div style="margin-top:8px;font-weight:900;font-size:12px;color:#ffe14a">INVITACIONES RECIBIDAS</div>`+pendingInvites.map((inv,idx)=>`<div class="inviteCard"><div><b>${escH(inv.fromName)}</b><span>ID ${escH(inv.fromMrId)} · Sala ${escH(inv.roomCode)}</span></div><div class="invBtns"><button type="button" class="invAcc" data-inva="${idx}">Aceptar</button><button type="button" class="invDec" data-invd="${idx}">No</button></div></div>`).join(''):'';
  invBox.querySelectorAll('[data-inva]').forEach(b=>b.onclick=async()=>{
   const inv=pendingInvites[+b.dataset.inva];if(!inv)return;
   if(!inv.isSocketOnly)await respondToCloudInvite(inv.inviteId,'accepted').catch(()=>{});
   pendingInvites=pendingInvites.filter(x=>x.inviteId!==inv.inviteId);
   const res=await net.joinParty(inv.roomCode,getLocalMemberInfo());
   if(res.ok){toast('Te uniste al grupo de '+inv.fromName);ach.unlock('squad_up')}else toast(res.error||'No se pudo unir a la sala');
   renderFriendsPanel();
  });
  invBox.querySelectorAll('[data-invd]').forEach(b=>b.onclick=async()=>{
   const inv=pendingInvites[+b.dataset.invd];if(!inv)return;
   if(!inv.isSocketOnly)await respondToCloudInvite(inv.inviteId,'declined').catch(()=>{});
   pendingInvites=pendingInvites.filter(x=>x.inviteId!==inv.inviteId);
   renderFriendsPanel();
  });
 }
 const fl=$('friendsList');
 if(fl){
  fl.innerHTML=cloudFriends.length?`<div style="margin-top:8px;font-weight:900;font-size:12px;opacity:.85">TUS AMIGOS</div>`+cloudFriends.map((f,i)=>`<div class="friendRow"><span><b>${escH(f.displayName)}</b><br><small>${escH(f.mrId)}</small></span><div><button type="button" class="uiBtn" data-finv="${i}">Invitar</button><button type="button" class="uiBtn alt" data-fdel="${i}">✕</button></div></div>`).join(''):(cloudUser?'<p class="muted">Aún no tienes amigos guardados. Busca por ID MR-XXXXXX arriba.</p>':'<p class="muted">Inicia sesión con Google en Cuenta para buscar amigos y guardar tu lista.</p>');
  fl.querySelectorAll('[data-finv]').forEach(b=>b.onclick=async()=>{
   const f=cloudFriends[+b.dataset.finv];if(!f||!cloudProfile)return;
   const code=net.party?.code||'MR-00000';
   try{
    await sendCloudPartyInvite(cloudProfile,{mrId:f.mrId,uid:f.uid,displayName:f.displayName,level:1,skin:f.skin},code);
    net.inviteOnlineUser(f.uid,cloudProfile.displayName,cloudProfile.mrId,code);
    toast('Invitación enviada a '+f.displayName);
   }catch(err){toast('Error al enviar invitación')}
  });
  fl.querySelectorAll('[data-fdel]').forEach(b=>b.onclick=async()=>{
   const f=cloudFriends[+b.dataset.fdel];if(!f||!cloudUser)return;
   await removeCloudFriend(cloudUser.uid,f.mrId).catch(()=>{});
   cloudFriends=cloudFriends.filter(x=>x.mrId!==f.mrId);
   renderFriendsPanel();
  });
 }
}
function hidePanels(){['accountPanel','friendsPanel','arsenalPanel','musicPanel','settingsPanel'].forEach(x=>{const e=$(x);if(e)e.style.display='none'})}
function setPanel(id){['accountPanel','friendsPanel','arsenalPanel','musicPanel','settingsPanel'].forEach(x=>{const el=$(x);if(el)el.style.display=x===id?(el.style.display==='block'||el.style.display==='flex'?'none':(x==='settingsPanel'?'flex':'block')):'none'})}
$('sl1').onclick=$('sl2').onclick=()=>{setPanel('friendsPanel');if($('friendsPanel').style.display==='block')renderFriendsPanel()};
$('danceBtn').onclick=()=>{if(started){if(EMO.id>=0)stopEmote();else startEmote(EQE[0]??0)}else{startEmote(EQE[0]??0);toast('¡A bailar en la sala! Pulsa otra vez para parar')}};$('accountBtn').onclick=()=>{setPanel('accountPanel');renderAccountPanel()};
$('accClose').onclick=()=>setPanel('accountPanel');
$('accGoogle').onclick=()=>{signInWithGooglePopup().then(()=>toast('¡Sesión de Google iniciada!')).catch(err=>toast('No se pudo iniciar sesión: '+(err?.message||'revisa las ventanas emergentes')))};
$('accLogout').onclick=()=>{signOutAccount().then(()=>toast('Sesión cerrada')).catch(()=>{})};
$('accSaveName').onclick=async()=>{
 const nm=$('accName').value.trim().replace(/[<>]/g,'');
 if(nm.length<2||nm.length>18){toast('El nombre debe tener entre 2 y 18 caracteres');return}
 if(cloudProfile&&cloudUser){
  cloudProfile.displayName=nm;
  await saveCloudProfileImmediate(cloudProfile).catch(()=>{});
  const token=await cloudUser.getIdToken().catch(()=>undefined);
  net.refreshIdentity({token,name:nm,mrId:cloudProfile.mrId,skin:P.sk});
  renderAccountPanel();toast('Nombre guardado en la nube ✓');
 }else{
  localStorage.setItem('mr_local_name',nm);
  net.refreshIdentity({name:nm,mrId:playerId(),skin:P.sk});
  renderAccountPanel();toast('Nombre actualizado');
 }
};
$('friendsBtn').onclick=()=>{setPanel('friendsPanel');renderFriendsPanel()};
$('friendsClose').onclick=()=>setPanel('friendsPanel');
$('friendSearch').onclick=async()=>{
 const id=$('friendId').value.trim().toUpperCase(),box=$('friendResult');
 if(!/^MR-\d{6}$/.test(id)){box.innerHTML='<p class="muted">Formato de ID no válido. Ejemplo: MR-123456</p>';return}
 if(id===playerId()){box.innerHTML='<p class="muted">Ese es tu propio ID.</p>';return}
 if(!cloudUser||!cloudProfile){box.innerHTML='<p class="muted">Inicia sesión con Google en Cuenta para buscar amigos reales.</p>';return}
 box.innerHTML='<p class="muted">Buscando jugador...</p>';
 try{
  const card=await searchPlayerDirectory(id);
  if(!card){box.innerHTML='<p class="muted">No se encontró ningún jugador con ese ID.</p>';return}
  box.innerHTML=`<div class="friendRow"><span><b>${escH(card.displayName)}</b><br><small>${escH(card.mrId)} · Nivel ${card.level}</small></span><div><button type="button" class="uiBtn" id="sendInvite">Invitar</button><button type="button" class="uiBtn alt" id="addFriendBtn">+ Amigo</button></div></div>`;
  $('addFriendBtn').onclick=async()=>{await addCloudFriend(cloudUser.uid,card).catch(()=>{});cloudFriends=await listCloudFriends(cloudUser.uid).catch(()=>cloudFriends);renderFriendsPanel();toast(card.displayName+' añadido a amigos')};
  $('sendInvite').onclick=async()=>{
   const code=net.party?.code||'MR-00000';
   await sendCloudPartyInvite(cloudProfile,card,code);
   net.inviteOnlineUser(card.uid,cloudProfile.displayName,cloudProfile.mrId,code);
   await addCloudFriend(cloudUser.uid,card).catch(()=>{});
   cloudFriends=await listCloudFriends(cloudUser.uid).catch(()=>cloudFriends);
   renderFriendsPanel();
   toast('Invitación enviada a '+card.displayName);
  };
 }catch{box.innerHTML='<p class="muted">No se pudo buscar en este momento.</p>'}
};
$('serverBtn').onclick=async()=>{
 const res=await net.createPrivateRoom(getLocalMemberInfo());
 if(res.ok&&res.party){renderPartySlots(res.party);setPanel('friendsPanel');renderFriendsPanel();toast('Sala privada creada: '+res.party.code)}
 else toast(res.error||'No se pudo crear la sala');
};
$('joinRoomBtn').onclick=async()=>{
 const code=$('joinRoomCode').value.trim().toUpperCase();
 if(!/^MR-[A-Z0-9]{4,10}$/.test(code)){toast('Código de sala inválido (Ej. MR-AB12C)');return}
 const res=await net.joinParty(code,getLocalMemberInfo());
 if(res.ok&&res.party){renderPartySlots(res.party);renderFriendsPanel();toast('Unido a la sala '+code);ach.unlock('squad_up')}
 else toast(res.error||'No se pudo unir a la sala');
};
$('leavePartyBtn').onclick=()=>{net.leaveParty();toast('Has salido del grupo')};
const authUnsub=subscribeAuth(async(user)=>{
 if(invitesUnsub){invitesUnsub();invitesUnsub=null}
 cloudUser=user;
 if(!user){cloudProfile=null;cloudFriends=[];pendingInvites=pendingInvites.filter(x=>x.isSocketOnly);renderAccountPanel();renderFriendsPanel();net.refreshIdentity({name:getLocalPlayerName(),mrId:playerId(),skin:P.sk});return}
 try{
  const seed={displayName:getLocalPlayerName(),coins:P.coins,skin:P.sk,pickaxe:P.pk,glider:P.gl,emote:Math.max(0,EMO.id),ownedSkins:own.map((v,i)=>v?i:-1).filter(i=>i>=0),ownedPickaxes:ownP.map((v,i)=>v?i:-1).filter(i=>i>=0),ownedGliders:ownG.map((v,i)=>v?i:-1).filter(i=>i>=0),ownedEmotes:ownE.map((v,i)=>v?i:-1).filter(i=>i>=0),bpOwned:Boolean(BPM.prem),bpXp:BPM.xp,bpClaimed:[...BPM.cf.map(i=>'f'+i),...BPM.cp.map(i=>'p'+i)],missions:Object.assign({},MS),achievements:ach.getUnlocked(),totalKills:MS.kills||0,totalWins:MS.wins||0,totalMatches:MS.matches||0};
  const cp=await loadOrCreateCloudProfile(user,seed);
  cloudProfile=cp;
  P.coins=cp.coins;coinsUpd();
  cp.ownedSkins.forEach(i=>{if(i>=0&&i<SK.length)own[i]=1});own[0]=1;
  cp.ownedPickaxes.forEach(i=>{if(i>=0&&i<PKS.length)ownP[i]=1});ownP[0]=1;
  cp.ownedGliders.forEach(i=>{if(i>=0&&i<GP.length)ownG[i]=1});ownG[0]=1;
  cp.ownedEmotes.forEach(i=>{if(i>=0&&i<EM.length)ownE[i]=1});ownE[0]=1;
  BPM.prem=cp.bpOwned?1:0;BPM.xp=Math.max(BPM.xp,cp.bpXp);
  cp.bpClaimed.forEach(c=>{const n=+c.slice(1);if(c[0]==='f'&&!BPM.cf.includes(n))BPM.cf.push(n);if(c[0]==='p'&&!BPM.cp.includes(n))BPM.cp.push(n)});
  bpOwn();shopOwn();bpSave();bpBadge();
  Object.keys(cp.missions||{}).forEach(k=>{MS[k]=Math.max(MS[k]||0,cp.missions[k]||0)});
  msSave();msBadge();ach.mergeCloud(cp.achievements||[]);
  P.pk=ownP[cp.pickaxe]?cp.pickaxe:0;setGl(ownG[cp.glider]?cp.glider:0);setSkin(own[cp.skin]?cp.skin:0);
  renderDance();
  const token=await user.getIdToken();
  net.refreshIdentity({token,name:cp.displayName,mrId:cp.mrId,skin:P.sk});
  cloudFriends=await listCloudFriends(user.uid).catch(()=>[]);
  let firstSnap=true;
  invitesUnsub=subscribeIncomingInvites(user.uid,(cloudInvs)=>{
   pendingInvites=[...cloudInvs,...pendingInvites.filter(x=>x.isSocketOnly)];
   if(!firstSnap&&cloudInvs.length)toast(`📩 Invitación de ${cloudInvs[0].fromName} (${cloudInvs[0].roomCode})`);
   firstSnap=false;
   renderFriendsPanel();
  });
  renderAccountPanel();renderFriendsPanel();
 }catch(err){console.error('Error cargando perfil en la nube:',err)}
});
const roomMenu=$('roomMenu'),roomMenuBtn=$('roomMenuBtn');roomMenuBtn.onclick=()=>{const open=roomMenu.hidden;roomMenu.hidden=!open;roomMenuBtn.setAttribute('aria-expanded',String(open))};roomMenu.querySelectorAll('[data-room-action]').forEach(button=>button.onclick=()=>{roomMenu.hidden=true;roomMenuBtn.setAttribute('aria-expanded','false');$(button.dataset.roomAction).click()});
$('arsenalClose').onclick=()=>setPanel('arsenalPanel');
$('pv').style.cursor='pointer';$('pv').title='Abrir inventario de armas';$('pv').onclick=()=>{renderArsenal();setPanel('arsenalPanel')};
try{const v=localStorage.getItem('mr_c2');P.coins=v===null||!isFinite(+v)?80:+v}catch(e){}coinsUpd();try{JSON.parse(localStorage.getItem('mr_cs')||'[]').forEach(s=>{SK.push(s);own[SK.length-1]=1})}catch(e){}BPS.forEach(b=>SK.push(b));bpOwn();shopOwn();let eq=0;try{eq=+localStorage.getItem('mr_eq')||0;const nn=localStorage.getItem('mr_eqn');if(nn){const j=SK.findIndex(x=>x.n==nn);if(j>=0)eq=j}}catch(e){}setSkin(own[eq]?eq:0);
function cleanupRemotes(){REMOTES.forEach(rp=>{sc.remove(rp.c.g,rp.c.sh);rp.hbs.forEach(h=>{const idx=HB.indexOf(h);if(idx>=0)HB.splice(idx,1)});if(rp.tagEl?.parentNode)rp.tagEl.parentNode.removeChild(rp.tagEl)});REMOTES.clear()}
function isAllyRemote(rp){if(TRIAD.active)return false;const me=activeMatch?.players?.find(p=>p.id===net.socketId);return Boolean(me&&me.teamId>0&&rp.teamId===me.teamId)}
function spawnRemotePlayer(mp:NetMatchPlayer){
 if(mp.id===net.socketId||REMOTES.has(mp.id))return;
 const sk=SK[mp.skin]||SK[0],c=makeChar(sk,-1);
 showGun(c,mp.wi>=0?mp.wi:PKI);c.ch.children[0].geometry=chuteGeo(mp.glider||0);c.ch.visible=false;
 const rp={id:mp.id,name:mp.name||'Jugador',teamId:mp.teamId,baseIdx:mp.baseIdx??0,kills:mp.kills||0,x:mp.x,y:mp.y,z:mp.z,tx:mp.x,ty:mp.y,tz:mp.z,vx:0,vy:0,vz:0,yaw:mp.yaw,tyaw:mp.yaw,pitch:mp.pitch,tpitch:mp.pitch,crouch:mp.crouch||0,gl:mp.gl,bus:mp.bus,hp:mp.hp,maxHp:mp.maxHp||100,sh:mp.sh||0,dead:mp.dead,wi:mp.wi,fl:0,rl:0,emoId:-1,emoT:0,ph:0,c,hbs:[],tagEl:document.createElement('div')};
 [[.8,1.3,.5,.8,0],[.5,.5,.5,1.75,1]].forEach(([w,h,d,y,hd])=>{const hb=new THREE.Mesh(bx(w,h,d),mt(0));hb.visible=false;hb.position.y=y;hb.userData={remote:rp,hd};c.g.add(hb);HB.push(hb);rp.hbs.push(hb)});
 rp.tagEl.className='remoteTag '+(isAllyRemote(rp)?'ally':'foe');rp.tagEl.textContent=rp.name;document.body.appendChild(rp.tagEl);
 REMOTES.set(mp.id,rp);
}

// ===== ARENA TRÍADA (Coliseo simétrico 150x150 m · 3 jugadores FFA · Casas-base con arsenal · Meta 20) =====
const TRIAD_R=74,TRIAD_BASE_DIST=56,TRIAD_GOAL=20,TRIAD_TIME=480;
const TRIAD_COLORS=[0x2563eb,0xdc2626,0xd97706];
const TRIAD_BW=6.2,TRIAD_BD=5.2,TRIAD_BH=4.4,TRIAD_DOOR_W=1.85,TRIAD_DOOR_H=3.3;
const TRIAD_BASES=[0,1,2].map(b=>{
 const a=-Math.PI/2+b*(2*Math.PI/3),cx=Math.cos(a)*TRIAD_BASE_DIST,cz=Math.sin(a)*TRIAD_BASE_DIST;
 const len=Math.hypot(cx,cz)||1,fx=-cx/len,fz=-cz/len,rx=-fz,rz=fx;
 return{idx:b,cx,cz,fx,fz,rx,rz,color:TRIAD_COLORS[b]};
});
const TRIAD={
 active:false,group:null as THREE.Group|null,
 countdown:0,remaining:TRIAD_TIME,ended:false,
 myBase:0,myKills:0,respawnT:0,loadoutOpen:false,selectedSlot:0,
 covers:[] as Array<{x:number;y:number;z:number;hx:number;hy:number;hz:number;col:number}>,
 ramps:[] as Array<{x:number;y:number;z:number;dx:number;dz:number;len:number;w:number;h:number;col:number}>,
 pads:[] as Array<{x:number;y:number;z:number;ring?:THREE.Mesh}>,
};
const CITY={
 active:false,kills:0,respawnT:0,
 capX:CITIES[0][0],capZ:CITIES[0][1],limit:118,stormOn:true,
};
function triadLocalCoords(x:number,z:number,baseIdx:number){
 const b=TRIAD_BASES[((baseIdx%3)+3)%3],dx=x-b.cx,dz=z-b.cz;
 return{lx:dx*b.rx+dz*b.rz,lz:dx*b.fx+dz*b.fz,b};
}
function isInsideTriadBase(x:number,y:number,z:number,baseIdx:number){
 const{lx,lz}=triadLocalCoords(x,z,baseIdx);
 return Math.abs(lx)<=TRIAD_BW-0.3&&Math.abs(lz)<=TRIAD_BD-0.3&&y>=-1&&y<=TRIAD_BH+0.4;
}
function triadHeight(x:number,z:number,fy:number){
 let h=0;
 for(let bi=0;bi<3;bi++){
  const{lx,lz}=triadLocalCoords(x,z,bi);
  if(Math.abs(lx)<=TRIAD_BW+0.2&&Math.abs(lz)<=TRIAD_BD+0.2){
   if(TRIAD_BH<=fy+1.1&&TRIAD_BH>h)h=TRIAD_BH;
   if(0.18<=fy+1.1&&0.18>h)h=0.18;
  }
 }
 for(const c of TRIAD.covers){
  if(Math.abs(x-c.x)<=c.hx&&Math.abs(z-c.z)<=c.hz){
   const top=c.y+c.hy;
   if(top<=fy+1.1&&top>h)h=top;
  }
 }
 for(const r of TRIAD.ramps){
  const dx=x-r.x,dz=z-r.z;
  const u=dx*r.dx+dz*r.dz,v=-dx*r.dz+dz*r.dx;
  if(Math.abs(u)<=r.len/2&&Math.abs(v)<=r.w/2){
   const top=r.y+((u+r.len/2)/r.len)*r.h;
   if(top<=fy+1.15&&top>h)h=top;
  }
 }
 for(const b of builds){
  if(b.t==='w'||b.t==='e_hole')continue;
  const u=(x-b.x)*b.dx+(z-b.z)*b.dz,v=-(x-b.x)*b.dz+(z-b.z)*b.dx;
  if(Math.abs(u)>2||Math.abs(v)>2)continue;
  let top=b.y;
  if(b.t==='r')top=b.y+3*(u+2)/4;
  else if(b.t==='c'){const rd=Math.max(Math.abs(x-b.x),Math.abs(z-b.z));top=b.y+Math.max(0,(1-rd/2)*2.2)}
  if(top<=fy+.95&&top>h)h=top;
 }
 return h;
}
function triadSolidPush(o:{x:number;z:number;vx?:number;vz?:number},y:number,ownBase=-1){
 const rd_=Math.hypot(o.x,o.z);
 if(rd_>TRIAD_R-0.8){const k_=(TRIAD_R-0.8)/rd_;o.x*=k_;o.z*=k_;if(o.vx)o.vx=0;if(o.vz)o.vz=0}
 for(let bi=0;bi<3;bi++){
  const{lx,lz,b}=triadLocalCoords(o.x,o.z,bi);
  if(y>=TRIAD_BH-0.25||y+1.7<0)continue;
  if(bi!==ownBase){
   const px=TRIAD_BW+0.42-Math.abs(lx),pz=TRIAD_BD+0.42-Math.abs(lz);
   if(px>0&&pz>0){
    if(px<pz){const s=Math.sign(lx||1)*px;o.x+=b.rx*s;o.z+=b.rz*s}
    else{const s=Math.sign(lz||1)*pz;o.x+=b.fx*s;o.z+=b.fz*s}
   }
  }else{
   // Dentro o fuera de tu propia casa-base: bloquea paredes laterales y trasera; la puerta frontal (lz ~ TRIAD_BD, |lx| < TRIAD_DOOR_W) queda abierta tras la cuenta atrás
   if(Math.abs(lx)<TRIAD_BW+0.45&&Math.abs(lz)<TRIAD_BD+0.45){
    const pushWall=(wx:number,wz:number,whx:number,whz:number)=>{
     const ox=lx-wx,oz=lz-wz,px=whx+0.38-Math.abs(ox),pz=whz+0.38-Math.abs(oz);
     if(px>0&&pz>0){
      if(px<pz){const s=Math.sign(ox||1)*px;o.x+=b.rx*s;o.z+=b.rz*s}
      else{const s=Math.sign(oz||1)*pz;o.x+=b.fx*s;o.z+=b.fz*s}
     }
    };
    pushWall(-TRIAD_BW+0.2,0,0.22,TRIAD_BD);
    pushWall(TRIAD_BW-0.2,0,0.22,TRIAD_BD);
    pushWall(0,-TRIAD_BD+0.2,TRIAD_BW,0.22);
    const sideW=(TRIAD_BW-TRIAD_DOOR_W)/2;
    pushWall(-TRIAD_DOOR_W-sideW,TRIAD_BD-0.2,sideW,0.22);
    pushWall(TRIAD_DOOR_W+sideW,TRIAD_BD-0.2,sideW,0.22);
    if(TRIAD.countdown>0&&lz>TRIAD_BD-0.65){const cl=TRIAD_BD-0.65-lz;o.x+=b.fx*cl;o.z+=b.fz*cl}
   }
  }
 }
}
function triadRayDist(o:THREE.Vector3,d:THREE.Vector3,mx:number,shooterBase=-1){
 let best=mx;
 const testAABB=(mn:[number,number,number],ma:[number,number,number])=>{
  const oo=[o.x,o.y,o.z],dd=[d.x,d.y,d.z];
  let t0=0,t1=best;
  for(let a_=0;a_<3;a_++){
   if(Math.abs(dd[a_])<1e-6){if(oo[a_]<mn[a_]||oo[a_]>ma[a_])return}
   else{
    let a=(mn[a_]-oo[a_])/dd[a_],b=(ma[a_]-oo[a_])/dd[a_];
    if(a>b){const t=a;a=b;b=t}
    t0=Math.max(t0,a);t1=Math.min(t1,b);
    if(t0>t1)return;
   }
  }
  if(t0>.001&&t0<best)best=t0;
 };
 for(const c of TRIAD.covers)testAABB([c.x-c.hx,c.y-c.hy,c.z-c.hz],[c.x+c.hx,c.y+c.hy,c.z+c.hz]);
 for(let bi=0;bi<3;bi++){
  const b=TRIAD_BASES[bi];
  if(bi===shooterBase)continue;
  testAABB([b.cx-TRIAD_BW,0,b.cz-TRIAD_BD],[b.cx+TRIAD_BW,TRIAD_BH+0.2,b.cz+TRIAD_BD]);
 }
 testAABB([-TRIAD_R-2,0,-TRIAD_R-2],[TRIAD_R+2,16,-TRIAD_R]);
 testAABB([-TRIAD_R-2,0,TRIAD_R],[TRIAD_R+2,16,TRIAD_R+2]);
 testAABB([-TRIAD_R-2,0,-TRIAD_R],[-TRIAD_R,16,TRIAD_R]);
 testAABB([TRIAD_R,0,-TRIAD_R],[TRIAD_R+2,16,TRIAD_R]);
 return best;
}
function buildTriadArena(){
 if(TRIAD.group){TRIAD.group.visible=true;return}
 const g=new THREE.Group();
 TRIAD.group=g;TRIAD.covers=[];TRIAD.ramps=[];TRIAD.pads=[];
 const floorMat=new THREE.MeshStandardMaterial({color:0x3cb430,roughness:0.8,metalness:0.02});
 const gridFloor=new THREE.Mesh(new THREE.CylinderGeometry(76,76,2,64),floorMat);
 gridFloor.position.set(0,-1,0);gridFloor.receiveShadow=true;g.add(gridFloor);
 const outRing=new THREE.Mesh(new THREE.RingGeometry(74.8,76.0,64).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0x86efac,side:THREE.DoubleSide}));
 outRing.position.y=0.03;g.add(outRing);
 const plaqueMat=new THREE.MeshBasicMaterial({color:0xfacc15});
 const plaqueFrameMat=new THREE.MeshBasicMaterial({color:0xd97706});
 const plaqueBarMat=new THREE.MeshBasicMaterial({color:0x22c55e});
 const trimMat=new THREE.MeshStandardMaterial({color:0xf1f5f9,roughness:0.45});
 const houseFloorMat=new THREE.MeshStandardMaterial({color:0xcbd5e1,roughness:0.55});
 const houseCeilMat=new THREE.MeshStandardMaterial({color:0xf8fafc,roughness:0.5});
 TRIAD_BASES.forEach((b)=>{
  // CASA-BASE DE ARSENAL (césped y 3 casas base únicamente, con interior fiel a la referencia)
  const hg=new THREE.Group();
  hg.position.set(b.cx,0,b.cz);
  hg.rotation.y=Math.atan2(b.fx,b.fz);
  const wMat=new THREE.MeshStandardMaterial({color:b.color,roughness:0.52,metalness:0.08});
  const addPart=(w:number,h:number,d:number,mat:THREE.Material,px:number,py:number,pz:number)=>{
   const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
   m.position.set(px,py,pz);m.castShadow=m.receiveShadow=true;hg.add(m);return m;
  };
  addPart(TRIAD_BW*2,0.2,TRIAD_BD*2,houseFloorMat,0,0.1,0);
  addPart(TRIAD_BW*2+0.4,0.28,TRIAD_BD*2+0.4,houseCeilMat,0,TRIAD_BH+0.14,0);
  addPart(TRIAD_BW*2,TRIAD_BH,0.36,wMat,0,TRIAD_BH/2,-TRIAD_BD+0.18);
  addPart(0.36,TRIAD_BH,TRIAD_BD*2,wMat,-TRIAD_BW+0.18,TRIAD_BH/2,0);
  addPart(0.36,TRIAD_BH,TRIAD_BD*2,wMat,TRIAD_BW-0.18,TRIAD_BH/2,0);
  addPart(TRIAD_BW*2-0.4,0.36,0.08,trimMat,0,0.36,-TRIAD_BD+0.39);
  addPart(0.08,0.36,TRIAD_BD*2-0.4,trimMat,-TRIAD_BW+0.39,0.36,0);
  addPart(0.08,0.36,TRIAD_BD*2-0.4,trimMat,TRIAD_BW-0.39,0.36,0);
  const sideW=TRIAD_BW-TRIAD_DOOR_W;
  addPart(sideW,TRIAD_BH,0.36,wMat,-TRIAD_DOOR_W-sideW/2,TRIAD_BH/2,TRIAD_BD-0.18);
  addPart(sideW,TRIAD_BH,0.36,wMat,TRIAD_DOOR_W+sideW/2,TRIAD_BH/2,TRIAD_BD-0.18);
  addPart(TRIAD_DOOR_W*2,TRIAD_BH-TRIAD_DOOR_H,0.36,wMat,0,TRIAD_DOOR_H+(TRIAD_BH-TRIAD_DOOR_H)/2,TRIAD_BD-0.18);
  const doorField=new THREE.Mesh(new THREE.PlaneGeometry(TRIAD_DOOR_W*2,TRIAD_DOOR_H),new THREE.MeshBasicMaterial({color:b.color,transparent:true,opacity:0.12,side:THREE.DoubleSide,depthWrite:false}));
  doorField.position.set(0,TRIAD_DOOR_H/2,TRIAD_BD-0.18);hg.add(doorField);
  addPart(1.1,1.65,0.55,new THREE.MeshStandardMaterial({color:0x1e293b,roughness:0.4,metalness:0.5}),0,0.92,-TRIAD_BD+0.68);
  addPart(0.85,0.6,0.05,new THREE.MeshBasicMaterial({color:0x38bdf8}),0,1.35,-TRIAD_BD+0.97);
  const addWeaponPlaque=(px:number,py:number,pz:number,ry:number,gType:number)=>{
   const pg=new THREE.Group();pg.position.set(px,py,pz);pg.rotation.y=ry;
   const fr=new THREE.Mesh(new THREE.BoxGeometry(1.42,1.42,0.06),plaqueFrameMat);pg.add(fr);
   const bg=new THREE.Mesh(new THREE.BoxGeometry(1.26,1.26,0.08),plaqueMat);pg.add(bg);
   const bar=new THREE.Mesh(new THREE.BoxGeometry(1.18,0.28,0.06),plaqueBarMat);bar.position.set(0,-0.92,0);pg.add(bar);
   const gm=makeGun(gunVisualIdx(gType),0x1e293b);gm.scale.setScalar(0.85);gm.rotation.y=Math.PI/2;gm.position.set(0,0.05,0.14);pg.add(gm);
   hg.add(pg);
  };
  [-3.8,-2.1,2.1,3.8].forEach((px,pi)=>addWeaponPlaque(px,2.2,-TRIAD_BD+0.4,0,[11,14,17,20][pi]));
  [-2.6,-0.8,1.0].forEach((pz,pi)=>addWeaponPlaque(-TRIAD_BW+0.4,2.2,pz,Math.PI/2,[12,16,18][pi]));
  [-2.6,-0.8,1.0].forEach((pz,pi)=>addWeaponPlaque(TRIAD_BW-0.4,2.2,pz,-Math.PI/2,[13,19,21][pi]));
  const cLight=new THREE.Mesh(new THREE.BoxGeometry(2.8,0.08,1.4),new THREE.MeshBasicMaterial({color:0xffffff}));
  cLight.position.set(0,TRIAD_BH-0.02,0);hg.add(cLight);
  g.add(hg);
 });
 sc.add(g);
}
function setBRWorldVisible(vis:boolean){
 [terrain,sea,mtnGroup,grass,ROCK_MESH,BUSH_MESH,BR_PROPS,bm_,rf_,rtr,rlf,cld].forEach(o=>{if(o)o.visible=vis});
 if(ped)ped.visible=true;
 layers.forEach(L=>{if(L.m)L.m.visible=vis});
 M_V.forEach(q=>{if(q.m)q.m.visible=vis});
 CH.forEach(c=>{if(c.g)c.g.visible=vis&&!c.open});
 LOOT.forEach(l=>{if(l.g)l.g.visible=vis&&!l.taken});
 VEH.forEach(v=>{if(v.g)v.g.visible=vis&&!v.dead});
 if(HMR.g)HMR.g.visible=vis&&!HMR.taken;
 if(SN.m?.c?.g)SN.m.c.g.visible=vis&&!SN.m.dead;
 NPCS.forEach((n:any)=>{if(n.c?.g)n.c.g.visible=vis;if(n.mk)n.mk.visible=vis;n.fx?.forEach((o:any)=>{o.visible=vis})});
 MOBI.forEach((o:any)=>{if(o.g)o.g.visible=vis&&!o.taken});
 SPK.forEach((o:any)=>{if(o.g)o.g.visible=vis&&!o.taken});
 SDR.forEach((o:any)=>{if(o.g)o.g.visible=vis&&!o.taken});
 if(!vis){
  npcLbl.forEach((e:any)=>{if(e)e.style.display='none'});
  if(shopEl)shopEl.style.display='none';
  if(gHud)gHud.style.display='none';
  if(SNP.p)SNP.p.visible=false;
 }
}
function applyTriadDefaultLoadout(){
 const def=[17,11,14,10,6];
 for(let i=0;i<5;i++){
  const t=def[i];
  SLOT[i]=t===6?{t:6,r:0,a:2}:t===10?{t:10,r:5,a:1}:{t,r:4,a:W[t].mag};
 }
 tool=1;buildMode=false;P.rl=0;showGun(P.c,curT());
}
function applyCityDefaultLoadout(){
 const def=[11,14,17,20,6];
 for(let i=0;i<5;i++){
  const t=def[i];
  SLOT[i]=t===6?{t:6,r:0,a:3}:{t,r:4,a:W[t].mag};
 }
 tool=1;buildMode=false;P.rl=0;showGun(P.c,curT());
}
function renderTriadLoadout(){
 const bar=$('triadSlotBar'),cat=$('triadWeaponCatalog');if(!bar||!cat)return;
 bar.innerHTML=SLOT.map((s,i)=>{
  const lbl=s?(s.t===10?'Lanzaventosas':s.t===6?'Poción Escudo':s.t===5?'Vendas':W[s.t]?.n||'Arma'):'Vacío';
  return `<button type="button" class="tl-slot${TRIAD.selectedSlot===i?' on':''}" data-tslot="${i}"><small>Hueco ${i+1}</small><b>${lbl}</b></button>`;
 }).join('');
 bar.querySelectorAll('[data-tslot]').forEach(el=>on(el,'click',()=>{TRIAD.selectedSlot=+(el as HTMLElement).dataset.tslot!;renderTriadLoadout()}));
 const cats:[string,number[]][]=[
  ['Escopetas',[11,12,13]],
  ['Subfusiles',[14,15,16]],
  ['Fusiles de asalto',[17,18,19]],
  ['Francotiradores',[20,21]],
  ['Especial y Curas',[10,6,5]],
 ];
 cat.innerHTML=cats.map(([title,ids])=>`<div class="tl-cat"><h4>${title}</h4><div class="tl-grid">${ids.map(t=>{
  const nm=t===10?'Lanzaventosas':t===6?'Poción Escudo':t===5?'Vendas':W[t].n;
  const sub=t===10?'Impulso gancho':t===6?(CITY.active?'Escudo ∞':'+25 Escudo'):t===5?'+25 Salud':`Daño ${W[t].dmg}${W[t].pel>1?'×'+W[t].pel:''}`;
  return `<button type="button" class="tl-wpn" data-twpn="${t}"><b>${nm}</b><small>${sub}</small></button>`;
 }).join('')}</div></div>`).join('');
 cat.querySelectorAll('[data-twpn]').forEach(btn=>on(btn,'click',()=>{
  const t=+(btn as HTMLElement).dataset.twpn!;
  const i=TRIAD.selectedSlot;
  SLOT[i]=t===6?{t:6,r:0,a:2}:t===5?{t:5,r:0,a:5}:t===10?{t:10,r:5,a:1}:{t,r:4,a:W[t].mag};
  if(tool===i+1){P.rl=0;showGun(P.c,curT())}
  TRIAD.selectedSlot=(i+1)%5;
  renderTriadLoadout();
 }));
}
function openTriadLoadout(){
 if((!TRIAD.active&&!CITY.active)||over||paused)return;
 TRIAD.loadoutOpen=true;mdown=false;setAiming(false);
 renderTriadLoadout();
 const p=$('triadLoadoutPanel');if(p)p.hidden=false;
 document.exitPointerLock&&document.exitPointerLock();
}
function closeTriadLoadout(){
 TRIAD.loadoutOpen=false;
 const p=$('triadLoadoutPanel');if(p)p.hidden=true;
 if(started&&!over&&!paused&&inputMgr.mode==='keyboard'){const ac=getActiveCanvas();ac.requestPointerLock&&ac.requestPointerLock()}
}
if($('triadLoadoutClose'))on($('triadLoadoutClose')!,'click',closeTriadLoadout);
if($('triadReplayBtn'))on($('triadReplayBtn')!,'click',goReplay);
if($('triadLobbyBtn'))on($('triadLobbyBtn')!,'click',goLobby);
function updateTriadHud(){
 if(!TRIAD.active&&!CITY.active)return;
 const hud=$('triadHud'),scEl=$('triadScores'),tmEl=$('triadTimer'),bn=$('triadBanner');
 if(CITY.active){
  if(hud)hud.hidden=true;
  if(bn){
   if(CITY.respawnT>0){bn.hidden=false;bn.textContent=`REAPARECIENDO EN CIUDAD LULA… ${CITY.respawnT.toFixed(1)}s`}
   else{bn.hidden=false;bn.textContent=`🏙️ CIUDAD TÁCTICA · Arsenal legendario · Escudo ∞ · ${CITY.stormOn?'Con tormenta':'Sin tormenta'}`}
  }
  return;
 }
 if(hud)hud.hidden=over;
 if(tmEl){const rem=Math.max(0,Math.ceil(TRIAD.remaining)),mm=String(Math.floor(rem/60)).padStart(2,'0'),ss=String(rem%60).padStart(2,'0');tmEl.textContent=`${mm}:${ss}`}
 const myName=getLocalPlayerName()||'Tú';
 const rows=[{name:myName,kills:TRIAD.myKills,me:true,color:'#ffd23f'}];
 REMOTES.forEach(rp=>rows.push({name:rp.name,kills:rp.kills||0,me:false,color:'#'+TRIAD_COLORS[(rp.baseIdx||0)%3].toString(16).padStart(6,'0')}));
 bots.forEach(b=>{if(!b.boss)rows.push({name:b.name,kills:b.kills||0,me:false,color:'#'+TRIAD_COLORS[(b.baseIdx||0)%3].toString(16).padStart(6,'0')})});
 rows.sort((a,b)=>b.kills-a.kills);
 if(scEl)scEl.innerHTML=rows.slice(0,3).map(r=>`<div class="th-chip${r.me?' me':''}"><i style="background:${r.color}"></i><span>${escH(r.name)}</span><b>${r.kills}</b></div>`).join('');
 if(bn){
  if(TRIAD.countdown>0){bn.hidden=false;bn.textContent=`LA ARENA COMIENZA EN ${Math.ceil(TRIAD.countdown)}…`}
  else if(TRIAD.respawnT>0){bn.hidden=false;bn.textContent=`REAPARECIENDO EN TU BASE… ${TRIAD.respawnT.toFixed(1)}s`}
  else if(isInsideTriadBase(P.x,P.y,P.z,TRIAD.myBase)){bn.hidden=false;bn.textContent='🛡 CASA-BASE SEGURA · Pulsa [E] para elegir armas gratis · Sal por la puerta'}
  else bn.hidden=true;
 }
}
function finishTriadOffline(winnerId:string,reason:'kills'|'time'){
 if(TRIAD.ended)return;
 const rows=[{id:net.socketId||'me',name:getLocalPlayerName()||'Tú',kills:TRIAD.myKills,isBot:false}];
 bots.forEach((b,bi)=>{if(!b.boss)rows.push({id:'bot_'+bi,name:b.name,kills:b.kills||0,isBot:true})});
 rows.sort((a,b)=>b.kills-a.kills);
 showTriadEnd({winnerId,winnerName:rows[0]?.name||'Ganador',reason,standings:rows});
}
function showTriadEnd(data:{winnerId:string;winnerName:string;reason:string;standings:Array<{id:string;name:string;kills:number;isBot:boolean}>}){
 if(TRIAD.ended)return;
 TRIAD.ended=true;over=true;mdown=false;setAiming(false);closeTriadLoadout();
 document.exitPointerLock&&document.exitPointerLock();
 const meName=getLocalPlayerName()||'Tú';
 const meWin=data.winnerId===(net.socketId||'me')||(data.standings[0]&&data.standings[0].name===meName&&data.standings[0].kills===TRIAD.myKills);
 if(meWin){P.coins+=50;P.earn+=50;coinsUpd();bpXP(250,'Victoria Arena Tríada');ach.unlock('victory')}
 const el=$('triadEnd'),tt=$('triadEndTitle'),sb=$('triadEndSub'),bd=$('triadEndBoard');
 if(tt)tt.textContent=meWin?'¡VICTORIA EN LA ARENA!':'FIN DE LA ARENA TRÍADA';
 if(sb)sb.textContent=data.reason==='kills'?`${data.winnerName} alcanzó las 20 eliminaciones`:`Tiempo agotado · Ganador: ${data.winnerName}`;
 if(bd)bd.innerHTML=data.standings.map((r,idx)=>`<div class="te-row${idx===0?' top':''}"><span>#${idx+1} ${escH(r.name)}</span><b>${r.kills} bajas</b></div>`).join('');
 if(el)el.hidden=false;
 triggerCloudSave(true);
}
function triadOnBotKill(killer:{isP?:boolean;idx?:number;name?:string},victimName:string,weaponName:string){
 if(!TRIAD.active||TRIAD.ended)return;
 if(killer.isP){
  TRIAD.myKills++;P.hp=maxHp();P.sh=100;
  toast(`⚡ +100 Vida/Escudo (Sifón) · ${TRIAD.myKills}/20`);
  if(activeMatch)net.reportTriadKill({killerId:net.socketId,killerName:getLocalPlayerName()||'Jugador',victimName,weaponName});
  else if(TRIAD.myKills>=TRIAD_GOAL)finishTriadOffline('me','kills');
 }else if(typeof killer.idx==='number'){
  const kb=bots[killer.idx];
  if(kb){kb.kills=(kb.kills||0)+1;kb.hp=100;kb.sh=100}
  if(activeMatch&&isMatchHost)net.reportTriadKill({killerBotIdx:killer.idx,killerName:kb?.name||'Bot',victimName,weaponName});
  else if(!activeMatch&&kb&&kb.kills>=TRIAD_GOAL)finishTriadOffline('bot_'+killer.idx,'kills');
 }
 updateTriadHud();
}
function triadHandleLocalDeath(){
 if(CITY.active){
  if(CITY.respawnT>0)return;
  CITY.respawnT=1.5;P.hp=0;mdown=false;setAiming(false);
  return;
 }
 if(!TRIAD.active||TRIAD.ended||TRIAD.respawnT>0)return;
 TRIAD.respawnT=2.0;P.hp=0;mdown=false;setAiming(false);
}
let queueStartedAt=0,queueLaunchTimer:any=0;
function beginMatch(payload?:NetMatchStartPayload){
 if(started)return;
 isQueuing=false;clearTimeout(queueLaunchTimer);queueLaunchTimer=0;$('go').classList.remove('queuing');$('go').textContent='¡JUGAR!';
 started=true;bpGain=0;bpT=0;matchChests=0;matchBuilds=0;hurtByStormInMatch=false;pendingSelfDmg=0;
 activeMatch=payload||null;net.matchId=payload?.matchId||null;net.hostId=payload?.hostId||'';isMatchHost=!payload||payload.hostId===net.socketId;
 serverMatchStartedAt=payload?.startedAt||Date.now();T=payload?Math.max(0,(Date.now()-serverMatchStartedAt)/1000):0;
 const matchMode=payload?.mode||mode;const isTriad=matchMode==='triad';const isCity=matchMode==='city';
 TRIAD.active=isTriad;TRIAD.ended=false;TRIAD.myKills=0;TRIAD.respawnT=0;TRIAD.loadoutOpen=false;
 CITY.active=isCity;CITY.kills=0;CITY.respawnT=0;CITY.stormOn=payload?.cityStorm??cityStormOn;
 if($('triadLoadoutPanel'))$('triadLoadoutPanel')!.hidden=true;
 if($('triadEnd'))$('triadEnd')!.hidden=true;
 LM.game=false;hidePanels();BIG=false;syncMusic();PRAC=mode=='prac';LK=null;PLACE=0;
 clearLobbyAvatars();
 ['rdy','sl1','sl2'].forEach(i=>$(i).style.display='none');['nav','pn','lobbyPlayCard'].forEach(i=>{const el=$(i);if(el)el.style.display='none'});if($('modeDiscovery'))$('modeDiscovery')!.hidden=true;$('cx').style.display=$('bl').style.display='block';$('hb').style.display='flex';
 daySky();document.body.classList.add('ingame');stopEmote();cam.clearViewOffset();vo=0;
 if(isTriad){
  buildTriadArena();setBRWorldVisible(false);
  sc.fog.near=90;sc.fog.far=320;
  BUS.done=1;BUS.m.visible=false;SR=9999;setVans(false);
  const mePayload=payload?.players?.find(p=>p.id===net.socketId);
  TRIAD.myBase=mePayload?.baseIdx??0;
  const myB=TRIAD_BASES[TRIAD.myBase];
  TRIAD.countdown=Math.max(0,5-T);TRIAD.remaining=Math.max(0,TRIAD_TIME-T);
  const nb=payload?payload.botCount:(modePrivacy==='private'?0:2);
  const spawnSeed=payload?.seed||Math.floor(Math.random()*999999);
  withMapSeed(spawnSeed,()=>spawnTriadBots(nb,TRIAD.myBase));
  cleanupRemotes();
  if(payload?.players){payload.players.forEach(mp=>spawnRemotePlayer(mp));if(REMOTES.size>0)ach.unlock('squad_up')}
  P.bus=0;P.x=myB.cx;P.y=0.2;P.z=myB.cz;P.vx=0;P.vz=0;P.vy=0;P.yaw=Math.atan2(-myB.fx,-myB.fz);P.pitch=0;
  P.hp=100;P.sh=0;P.wood=999;P.stone=999;P.metal=999;
  $('mp').style.display='none';
  applyTriadDefaultLoadout();
  updateTriadHud();
  showLdr('CARGANDO ARENA TRÍADA...','Preparando arena y 3 bases...',320);
  toast('⚔ Arena Tríada: elige tus armas en base [E] antes de salir');
 }else if(isCity){
  if(TRIAD.group)TRIAD.group.visible=false;
  setBRWorldVisible(true);
  if(HMR.g)HMR.g.visible=false;
  if(ped)ped.visible=false;
  if($('triadHud'))$('triadHud')!.hidden=true;
  SR=CITY.stormOn?135:9999;
  BUS.done=1;BUS.m.visible=false;P.bus=0;
  vehSpawn();
  sc.fog.near=90;sc.fog.far=245;
  setVans(false);
  NBOT=Math.max(10,Math.min(30,Math.round(NBOT||30)));
  const nb=payload?payload.botCount:(modePrivacy==='private'?0:NBOT);
  const spawnSeed=payload?.seed||Math.floor(Math.random()*999999);
  withMapSeed(spawnSeed,()=>spawnCityBots(nb));
  cleanupRemotes();
  if(payload?.players){payload.players.forEach(mp=>spawnRemotePlayer(mp));if(REMOTES.size>0)ach.unlock('squad_up')}
  $('mp').style.display='block';
  P.x=CITY.capX+(Math.random()-0.5)*28;P.y=TH+0.2;P.z=CITY.capZ+(Math.random()-0.5)*28;
  P.vx=0;P.vz=0;P.vy=0;P.hp=100;P.sh=0;P.wood=999;P.stone=999;P.metal=999;
  applyCityDefaultLoadout();
  updateTriadHud();
  showLdr('CARGANDO CIUDAD TÁCTICA...','Preparando Ciudad Lula...',320);
  toast('🏙️ Ciudad Táctica: armas legendarias y escudo ilimitado (∞)');
 }else{
  if(TRIAD.group)TRIAD.group.visible=false;
  setBRWorldVisible(true);
  if($('triadHud'))$('triadHud')!.hidden=true;
  if($('triadBanner'))$('triadBanner')!.hidden=true;
  SR=R*1.12;
  BUS.x=-620+BUS.dx*BUS.sp*T;BUS.z=-250+BUS.dz*BUS.sp*T;BUS.done=(T>45||(T>26&&Math.hypot(BUS.x,BUS.z)>R-35))?1:0;BUS.m.visible=!BUS.done;
  vehSpawn();sc.fog.near=110;sc.fog.far=580;
  const myTeam=payload?.players?.find(p=>p.id===net.socketId)?.teamId||0;
  const hasHumanAlly=Boolean(payload?.players?.some(p=>p.id!==net.socketId&&myTeam>0&&p.teamId===myTeam));
  setVans(mode=='duo');
  NBOT=Math.max(10,Math.min(30,Math.round(NBOT||30)));
  const nb=payload?payload.botCount:NBOT;
  const spawnSeed=payload?.seed||Math.floor(Math.random()*999999);
  withMapSeed(spawnSeed,()=>spawnBots(nb,mode=='duo'&&!hasHumanAlly));
  spawnBoss();
  cleanupRemotes();
  if(payload?.players){payload.players.forEach(mp=>spawnRemotePlayer(mp));if(REMOTES.size>0)ach.unlock('squad_up')}
  $('mp').style.display='block';
  if(BUS.done){P.bus=0;P.x=0;P.y=110;P.z=0;P.vx=0;P.vz=0;P.vy=-2}else{P.bus=1}
  showGun(P.c,PKI);
  showLdr('CARGANDO MINI ROYALE...','Preparando salto desde el autobús...',320);
  toast(REMOTES.size>0?`Partida online (${REMOTES.size+1} jugadores reales + ${nb} bots): ¡salta del bus!`:'Empiezas solo con tu pico: salta del bus, corre a un edificio y busca armas');
 }
 P.c.g.rotation.set(0,0,0);if(inputMgr.mode==='keyboard'){const ac=getActiveCanvas();ac.requestPointerLock&&ac.requestPointerLock()}
 if(activeMatch)net.socket.emit('match:syncRequest');
}
$('go').onclick=()=>{
 if(started||isQueuing)return;
 isQueuing=true;
 queueStartedAt=performance.now();
 $('go').classList.add('queuing');
 $('go').textContent='CARGANDO...';
 showLdr(mode==='triad'?'CARGANDO ARENA TRÍADA...':mode==='city'?'CARGANDO CIUDAD TÁCTICA...':'CARGANDO MINI ROYALE...','Cargando partida (3 s)...');
 NBOT=Math.max(10,Math.min(30,Math.round(NBOT||30)));
 const privateFriendMode=(mode==='triad'||mode==='city')&&modePrivacy==='private';
 if(net.connected){
  syncLobbyIdentity();
  net.queueMatch(mode,mode==='triad'?(privateFriendMode?1:3):privateFriendMode?1:Math.min(31,NBOT+1),Boolean(net.party?.isPrivate||privateFriendMode),cityStormOn,privateFriendMode?undefined:NBOT,privateFriendMode);
  return;
 }
 clearTimeout(queueLaunchTimer);
 queueLaunchTimer=setTimeout(()=>{if(!disposed&&!started)beginMatch()},3000);
};
net.socket.on('match:queued',(q)=>{if(isQueuing)showLdr(mode==='triad'?'CARGANDO ARENA TRÍADA...':mode==='city'?'CARGANDO CIUDAD TÁCTICA...':'CARGANDO MINI ROYALE...',`Cargando partida (${q.waitingHumans} en cola)...`)});
net.socket.on('match:queueCancelled',()=>{isQueuing=false;clearTimeout(queueLaunchTimer);queueLaunchTimer=0;$('go').classList.remove('queuing');$('go').textContent='¡JUGAR!';const ldr=$('ldr');if(ldr)ldr.classList.remove('on')});
net.socket.on('match:start',(payload:NetMatchStartPayload)=>{
 if(started)return;
 const elapsed=queueStartedAt?performance.now()-queueStartedAt:3000;
 const remaining=Math.max(0,3000-elapsed);
 if(remaining>30){
  clearTimeout(queueLaunchTimer);
  queueLaunchTimer=setTimeout(()=>{if(!disposed&&!started)beginMatch(payload)},remaining);
 }else{
  beginMatch(payload);
 }
});
net.socket.on('match:hostChanged',(d)=>{if(activeMatch){net.hostId=d.hostId;isMatchHost=d.hostId===net.socketId}});
net.socket.on('match:playerLeft',(d)=>{const rp=REMOTES.get(d.id);if(rp){rp.dead=true;rp.hp=0;sc.remove(rp.c.g,rp.c.sh);rp.hbs.forEach(h=>{const idx=HB.indexOf(h);if(idx>=0)HB.splice(idx,1)});if(rp.tagEl)rp.tagEl.style.display='none'}});
net.socket.on('match:state',(st)=>{
 if(!started||!activeMatch)return;
 if(typeof st.stormRadius==='number')serverStormTarget=st.stormRadius;
 if(typeof st.triadCountdown==='number')TRIAD.countdown=st.triadCountdown;
 if(typeof st.triadRemaining==='number')TRIAD.remaining=st.triadRemaining;
 (st.players||[]).forEach((p)=>{
  if(p.id===net.socketId){
   if(TRIAD.active&&typeof p.kills==='number')TRIAD.myKills=p.kills;
   return;
  }
  let rp=REMOTES.get(p.id);
  if(!rp){spawnRemotePlayer(p);rp=REMOTES.get(p.id)}
  if(!rp)return;
  rp.tx=p.x;rp.ty=p.y;rp.tz=p.z;rp.vx=p.vx;rp.vy=p.vy;rp.vz=p.vz;rp.tyaw=p.yaw;rp.tpitch=p.pitch;
  rp.crouch=p.crouch;rp.gl=p.gl;rp.bus=p.bus;rp.hp=p.hp;rp.maxHp=p.maxHp||100;rp.sh=p.sh;rp.dead=p.dead;
  rp.wi=p.wi;rp.fl=p.fl;rp.rl=p.rl;
  if(typeof p.kills==='number')rp.kills=p.kills;
  if(typeof p.baseIdx==='number')rp.baseIdx=p.baseIdx;
  if(rp.emoId!==p.emoId){rp.emoId=p.emoId;rp.emoT=0}
 });
});
net.socket.on('match:shot',(s)=>{
 if(!started||s.id===net.socketId)return;
 trc(V(s.ox,s.oy,s.oz),V(s.tx,s.ty,s.tz));
 spatialShot(V(s.ox,s.oy,s.oz),s.wi);
 radarPing(s.ox,s.oy,s.oz,'shot',1.4,'rs_'+s.id);
});
net.socket.on('match:damaged',(d)=>{
 if(!started)return;
 if(TRIAD.active&&d.killed&&d.attackerId===net.socketId){
  P.hp=d.attackerHp??maxHp();P.sh=d.attackerSh??100;
  TRIAD.myKills=d.attackerKills??(TRIAD.myKills+1);
  toast(`⚡ +100 Vida/Escudo (Sifón) · ${TRIAD.myKills}/20`);
  updateTriadHud();
 }
 if(d.victimId===net.socketId){
  if(over)return;
  P.hp=d.hp;P.sh=d.sh;
  LK={nm:d.attackerName||'Jugador',b:{name:d.attackerName||'Jugador',hp:100,sh:0,gi:0}};
  $('hit').style.opacity=.65;setTimeout(()=>$('hit').style.opacity=0,150);
  if(d.killed&&!over){if(TRIAD.active||CITY.active)triadHandleLocalDeath();else eliminated()}
  return;
 }
 const rp=REMOTES.get(d.victimId);
 if(rp){
  rp.hp=d.hp;rp.sh=d.sh;rp.dead=d.killed;
  burst(V(d.px,d.py,d.pz),5,d.hadShield?0x46b4ff:0xffe27a,3.5,3,.06,.35,10);
 }
 if(d.attackerId===net.socketId){
  dmgNum(V(d.px,d.py,d.pz),d.dmg,d.hs?'gold':d.hadShield?'blue':'white');
  hitFx(d.shieldBroken,d.killed,d.hs);
  ach.unlock('first_hit');if(d.hs){stat('heads');ach.unlock('headshot')}
 }
});
net.socket.on('match:respawned',(d:any)=>{
 if(!started||(!TRIAD.active&&!CITY.active))return;
 if(d.playerId===net.socketId){
  if(CITY.active){
   CITY.respawnT=0;P.hp=d.hp??maxHp();P.sh=d.sh??50;P.x=d.x??CITY.capX;P.y=d.y??(TH+0.2);P.z=d.z??CITY.capZ;P.vx=P.vz=P.vy=0;
  }else{
   const b=TRIAD_BASES[d.baseIdx??TRIAD.myBase]||TRIAD_BASES[0];
   TRIAD.respawnT=0;P.hp=d.hp??maxHp();P.sh=d.sh??0;P.x=d.x??b.cx;P.y=d.y??0.2;P.z=d.z??b.cz;P.vx=P.vz=P.vy=0;
   P.yaw=Math.atan2(-b.fx,-b.fz);
  }
  updateTriadHud();
  return;
 }
 const rp=REMOTES.get(d.playerId);
 if(rp){
  rp.dead=false;rp.hp=d.hp??100;rp.sh=d.sh??0;rp.x=rp.tx=d.x;rp.y=rp.ty=d.y??0.2;rp.z=rp.tz=d.z;
  if(!rp.c.g.parent)sc.add(rp.c.g,rp.c.sh);
  rp.c.g.visible=rp.c.sh.visible=true;
  rp.hbs.forEach(h=>{if(HB.indexOf(h)<0)HB.push(h)});
  if(rp.tagEl)rp.tagEl.style.display='block';
 }
});
net.socket.on('match:triadEnd',(d:any)=>{if(started&&TRIAD.active)showTriadEnd(d)});
net.socket.on('match:elim',(d)=>{
 if(!started)return;
 const f=document.createElement('div'),kf=$('kf');
 f.innerHTML=`${escH(d.attackerName||'Peligro')} eliminó a <b class='r'>${escH(d.victimName||'Jugador')}</b> · ${escH(d.weaponName||'')}`;
 kf.appendChild(f);setTimeout(()=>f.remove(),5000);while(kf.children.length>5)kf.firstChild.remove();
 if(d.attackerId===net.socketId){
  P.coins+=5;P.earn+=5;coinsUpd();onKill();killFx({name:d.victimName},d.weaponName||'Arma');
  const vr=REMOTES.get(d.victimId);
  if(vr&&Math.hypot(vr.x-P.x,vr.z-P.z)>=55)ach.unlock('sharpshooter');
 }
 const rp=REMOTES.get(d.victimId);
 if(rp){
  rp.dead=true;rp.hp=0;
  rp.hbs.forEach(h=>{const idx=HB.indexOf(h);if(idx>=0)HB.splice(idx,1)});
  sc.remove(rp.c.g,rp.c.sh);
  if(rp.tagEl)rp.tagEl.style.display='none';
 }
});
net.socket.on('map:chestOpened',(d)=>{if(d.by===net.socketId)return;const c=CH[d.chestIdx];if(c&&!c.open)actuallyOpenChest(c,false)});
net.socket.on('map:lootAdded',(entry:NetLootEntry)=>{if(!LOOT.some(l=>l.id===entry.id))mkLoot(entry.x,entry.z,entry.t,entry.y,entry.r,entry.a,entry.id)});
net.socket.on('map:lootPicked',(d)=>{const l=LOOT.find(x=>x.id===d.lootId);if(l&&!l.taken){l.taken=1;l.g.visible=false}});
net.socket.on('map:treeDestroyed',(d)=>destroyTreeAt(d.treeIdx,true));
net.socket.on('map:built',(piece)=>spawnRemoteBuild(piece));
net.socket.on('map:buildDestroyed',(d)=>removeBuildById(d.id));
net.socket.on('map:buildEdited',(d)=>{const b=REMOTE_BUILDS.get(d.id);if(b)applyBuildEditVisual(b,d.editMask)});
net.socket.on('map:buildRepaired',(d)=>{const b=REMOTE_BUILDS.get(d.id);if(b)b.hp=b.maxHp||150});
net.socket.on('match:pinged',(d)=>{if(started&&d)spawnPingMarker(d.x,d.y,d.z,d.kind||'loc',d.label||(d.senderName||'Aliado'))});
net.socket.on('match:botsSync',(arr)=>{
 if(!started||isMatchHost||!Array.isArray(arr))return;
 arr.forEach((sb:any)=>{
  const b=bots[sb[0]];if(!b||b.boss)return;
  b.x=sb[1];b.y=sb[2];b.z=sb[3];b.yaw=sb[4];b.hp=sb[5];b.sh=sb[6];b.dead=sb[7];b.air=sb[8];b.fl=sb[9];
  if(b.dead&&b.hbs.length){b.hbs.forEach(h=>{const idx=HB.indexOf(h);if(idx>=0)HB.splice(idx,1)});b.hbs=[]}
  if(!b.dead&&TRIAD.active&&b.hbs.length===0&&b.origHbs){b.hbs=b.origHbs.slice();b.hbs.forEach(h=>{if(HB.indexOf(h)<0)HB.push(h)});b.c.g.visible=b.c.sh.visible=true}
 });
});
net.socket.on('match:botDamaged',(d)=>{
 if(!started)return;
 const b=bots[d.botIdx];if(!b)return;
 if(isMatchHost&&d.attackerId!==net.socketId&&!b.dead){
  let r=d.dmg;if(b.sh>0){const a=Math.min(b.sh,r);b.sh-=a;r-=a}b.hp-=r;
  if(TRIAD.active&&b.hp<=0&&!b.dead){triadOnBotKill({name:d.attackerName||'Jugador'},b.name,d.weaponName||'Arma')}
 }
 if(d.attackerId===net.socketId){
  ach.unlock('first_hit');if(d.hs){stat('heads');ach.unlock('headshot')}
  if(b.hp-d.dmg<=0&&!b.rw){
   b.rw=1;P.coins+=5;P.earn+=5;coinsUpd();onKill();killFx(b,d.weaponName||'Arma');
   if(Math.hypot(b.x-P.x,b.z-P.z)>=55)ach.unlock('sharpshooter');
   if(TRIAD.active)triadOnBotKill({isP:true},b.name,d.weaponName||'Arma');
  }
 }
});
net.socket.on('match:fullSync',(sync)=>{
 if(!started||!activeMatch)return;
 if(typeof sync.stormRadius==='number')serverStormTarget=sync.stormRadius;
 if(typeof sync.triadCountdown==='number')TRIAD.countdown=sync.triadCountdown;
 if(typeof sync.triadRemaining==='number')TRIAD.remaining=sync.triadRemaining;
 (sync.openedChests||[]).forEach((ci:number)=>{const c=CH[ci];if(c&&!c.open)actuallyOpenChest(c,false)});
 (sync.pickedInitialLoot||[]).forEach((lid:string)=>{const l=LOOT.find(x=>x.id===lid);if(l&&!l.taken){l.taken=1;l.g.visible=false}});
 (sync.groundLoot||[]).forEach((entry:NetLootEntry)=>{if(!LOOT.some(l=>l.id===entry.id))mkLoot(entry.x,entry.z,entry.t,entry.y,entry.r,entry.a,entry.id)});
 (sync.destroyedTrees||[]).forEach((ti:number)=>destroyTreeAt(ti,false));
 (sync.builds||[]).forEach((piece:any)=>spawnRemoteBuild(piece));
 (sync.players||[]).forEach((mp:NetMatchPlayer)=>spawnRemotePlayer(mp));
});
const BN=['Turbo','Nube','Zorro','Chispa','Lince','Cometa','Rayo99','Pixel','Toro','Gato','Bruma','Tifón','Volcán','Kraken','Ninja','Faro','Puma','Mango','Trueno','Cactus'];
function killFx(b,wn){const n=b.name||'Bot',e=$('elim');e.innerHTML=`HAS ELIMINADO A <b>${n}</b>`;e.style.opacity=1;e.style.transform='translate(-50%,0) scale(1.18)';setTimeout(()=>e.style.transform='translate(-50%,0) scale(1)',120);clearTimeout(e._t);e._t=setTimeout(()=>e.style.opacity=0,2200);const f=document.createElement('div'),kf=$('kf');f.innerHTML=`Tú eliminaste a <b class='r'>${n}</b> · ${wn}`;kf.appendChild(f);setTimeout(()=>f.remove(),5000);while(kf.children.length>5)kf.firstChild.remove()}
function spawnTriadBots(nb:number,myBase:number){
 const guns=[11,13,14,15,17,18,19,20];
 for(let i=0;i<nb;i++){
  const baseIdx=(myBase+1+i)%3,b=TRIAD_BASES[baseIdx];
  const gi=guns[Math.floor(Math.random()*guns.length)],c=makeChar(SK[(i+2)%8],gunVisualIdx(gi));
  showGun(c,gi);
  const bot:any={idx:i,name:BN[(i*3+1)%BN.length],c,gi,hp:100,x:b.cx,y:0.2,z:b.cz,vx:0,vz:0,vy:0,yaw:Math.atan2(-b.fx,-b.fz),tx:0,tz:0,cd:1+Math.random(),ph:0,dead:0,fl:0,drop:0,air:0,gx:b.cx,gz:b.cz,team:i+1,sh:0,baseIdx,kills:0,respawnT:0};
  [[.8,1.3,.5,.8,0],[.5,.5,.5,1.75,1]].forEach(([w,h,d,y,hd])=>{const hb=new THREE.Mesh(bx(w,h,d),mt(0));hb.visible=false;hb.position.y=y;hb.userData={bot,hd};c.g.add(hb);HB.push(hb)});
  bot.hbs=HB.slice(-2);bot.origHbs=bot.hbs.slice();bots.push(bot);
 }
}
function spawnCityBots(nb:number){
 const guns=[11,14,17,20,12,15,18,21];
 const lim=CITY.limit-14;
 for(let i=0;i<nb;i++){
  let x=CITY.capX,z=CITY.capZ;
  for(let t=0;t<25;t++){
   const tx=CITY.capX+(Math.random()*2-1)*lim,tz=CITY.capZ+(Math.random()*2-1)*lim;
   if(H(tx,tz)>1.6){x=tx;z=tz;break}
  }
  const gi=guns[Math.floor(Math.random()*guns.length)],c=makeChar(SK[i%8],gunVisualIdx(gi));showGun(c,gi);
  const y=G(x,z,TH+5);
  const bot:any={idx:i,name:BN[i%BN.length]+(i>=BN.length?'_'+i:''),c,gi,hp:100,x,y,z,vx:0,vz:0,vy:0,yaw:Math.random()*6.28,tx:CITY.capX,tz:CITY.capZ,cd:1+Math.random()*1.5,ph:0,dead:0,fl:0,drop:0,air:0,gx:x,gz:z,team:i+1,sh:50};
  [[.8,1.3,.5,.8,0],[.5,.5,.5,1.75,1]].forEach(([w,h,d,yy,hd])=>{const hb=new THREE.Mesh(bx(w,h,d),mt(0));hb.visible=false;hb.position.y=yy;hb.userData={bot,hd};c.g.add(hb);HB.push(hb)});
  bot.hbs=HB.slice(-2);bot.origHbs=bot.hbs.slice();bots.push(bot);
 }
}
function spawnBots(NB,duo){for(let i=0;i<NB;i++){let x,z;do{x=(Math.random()-.5)*2*(R-70);z=(Math.random()-.5)*2*(R-70)}while(H(x,z)<1.8);const gi=[0,0,0,1,1,2,4,4,3][Math.floor(Math.random()*9)],c=makeChar(SK[i%8],gi);showGun(c,gi);
 const bot={idx:i,name:BN[i%BN.length]+(i>=BN.length?'_'+i:''),c,gi,hp:100,x,y:0,z,vx:0,vz:0,vy:0,yaw:0,tx:x,tz:z,cd:1+Math.random()*2,ph:0,dead:0,fl:0,drop:2+Math.random()*14,air:2,gx:x,gz:z,team:(duo&&i==0)?0:i+1,sh:50};
 [[.8,1.3,.5,.8,0],[.5,.5,.5,1.75,1]].forEach(([w,h,d,y,hd])=>{const hb=new THREE.Mesh(bx(w,h,d),mt(0));hb.visible=false;hb.position.y=y;hb.userData={bot,hd};c.g.add(hb);HB.push(hb)});bot.hbs=HB.slice(-2);bots.push(bot)}}
const HEAL={5:{max:5,time:1.6,add:25,key:'hp'},6:{max:3,time:2,add:25,key:'sh'}},esCura=s=>!!s&&isHealType(s.t);
let healT=0,healS=null;
function useHeal(dt){const s=cur();if(!esCura(s)){healT=0;return}const h=HEAL[s.t],lim=h.key=='hp'?maxHp():100;
 if(healS!==s){healS=s;healT=0}
 if(healT<=0){if(!mdown)return;if(P[h.key]>=lim){if(!P.warn){toast(h.key=='hp'?'Ya tienes la vida al máximo':'Ya tienes el escudo al máximo');P.warn=1}return}healT=.001;beep(520,.08)}
 if(!mdown){healT=0;return}
 healT+=dt;P.c.aR.rotation.x+=Math.sin(healT*16)*.12;
 if(healT>=h.time){P[h.key]=Math.min(lim,P[h.key]+h.add);pendingHealSync=true;healT=0;mdown=false;note(784,.15);setTimeout(()=>note(1046,.25),110);if(!TRIAD.active&&!(CITY.active&&s.t===6)&&--s.a<=0){SLOT[tool-1]=null;tool=0;showGun(P.c,PKI)}}}
function giveHeal(t,n=1){const max=HEAL[t].max;for(const s of SLOT)if(s&&s.t==t&&s.a<max){const k_=Math.min(n,max-s.a);s.a+=k_;n-=k_;if(!n)return 0}
 while(n){const i=SLOT.indexOf(null);if(i<0)break;const k_=Math.min(n,max);SLOT[i]={t,r:0,a:k_};n-=k_}return n}
const isMyth=s=>!!s&&s.t==4&&s.r==6,maxHp=()=>isMyth(cur())?150:100;
function jingle(){[523,659,784,1046,784,1046,1318].forEach((f,i)=>setTimeout(()=>note(f,i==6?.6:.16),i*110))}
const BOSSHP=450;let bossMus=null,bossOn=false;
let bossWho='';function bossFight(on,nm){const who=nm||'L';if(on){if(bossOn)return;bossWho=who}else{if(!bossOn||(nm!=='*'&&bossWho!==who))return}bossOn=on;try{syncMusic()}catch(e){}const bb=$('bossbar');bb.hidden=!on;if(on){bb.querySelector('b').textContent=who=='L'?'LULA':'MUÑECO DE NIEVE';bb.querySelector('small').textContent=who=='L'?'Jefa de la ciudad':'Guardián del hielo';chaseStart();toast(who=='L'?'¡LULA te ha visto!':'¡El muñeco de nieve te ha visto!')}else chaseStop()}
function makeDog(){const g=new THREE.Group(),o={g},fur=0xa5642e,dk=0x603819,cr=0xe0c7a0,B=(w,h,d,c,x,y,z,p=g)=>part(p,w,h,d,c,x,y,z);
 B(1.1,.8,1.9,fur,0,1.05,0);B(.9,.3,1.5,cr,0,.72,-.05);B(.8,.75,.75,fur,0,1.6,-1.15);B(.46,.34,.42,cr,0,1.45,-1.66);B(.2,.14,.1,0x1a1a1a,0,1.58,-1.88);B(.14,.06,.06,0xd8342c,0,1.3,-1.86);
 B(.12,.12,.04,0x111111,-.2,1.75,-1.53);B(.12,.12,.04,0x111111,.2,1.75,-1.53);B(.05,.05,.02,0xffffff,-.17,1.78,-1.555);B(.05,.05,.02,0xffffff,.23,1.78,-1.555);
 B(.84,.14,.2,0xd8342c,0,1.32,-.8);B(.16,.18,.06,0xffd23f,0,1.2,-.92);
 [-1,1].forEach(q=>{const e=B(.2,.5,.32,dk,q*.46,1.62,-1.05);e.rotation.z=q*.25});
 const tl=pivot(g,0,1.3);tl.position.z=.92;const tm_=B(.16,.16,.6,dk,0,0,.28,tl);tl.rotation.x=.6;o.tail=tl;
 const leg=(x,z)=>{const q=pivot(g,x,.75);q.position.z=z;B(.28,.75,.28,fur,0,-.37,0,q);B(.32,.12,.36,cr,0,-.72,-.04,q);return q};
 o.fl=leg(-.36,-.7);o.fr=leg(.36,-.7);o.bl=leg(-.36,.7);o.br=leg(.36,.7);
 g.scale.setScalar(2.1);o.sh=new THREE.Mesh(new THREE.CircleGeometry(2.4,14).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0,transparent:true,opacity:.25,depthWrite:false}));o.ch=new THREE.Group();o.guns=[];sc.add(g,o.sh);return o}
function spawnBoss(){const [hx,hz]=CAP,c=makeDog(),b={name:'LULA',boss:1,c,hx,hz,x:hx,z:hz,y:H(hx,hz),vx:0,vz:0,vy:0,yaw:0,tx:hx,tz:hz,hp:BOSSHP,sh:0,team:99,cd:0,bk:2,ph:0,dead:0,air:0,bc:0xa5642e,lg:0};
 [[1.3,.9,2.1,1.05,0,0],[.9,.85,.9,1.6,-1.2,1]].forEach(([w,h,d,y,z,hd])=>{const hb=new THREE.Mesh(bx(w,h,d),mt(0));hb.visible=false;hb.position.set(0,y,z);hb.userData={bot:b,hd};c.g.add(hb);HB.push(hb)});b.hbs=HB.slice(-2);bots.push(b)}
function bossTick(b,dt){const c=b.c;
 if(b.dead){b.dead+=dt;c.g.rotation.z=Math.min(1.5,b.dead*2.5);c.g.position.y=b.y+Math.min(1.4,b.dead*2.5)*.9;if(b.dead>6)c.g.visible=c.sh.visible=false;return}
 if(b.hp<=0){b.dead=.001;MINI.forEach(m_=>{m_.life=0});bossFight(false);stat('boss');ach.unlock('boss_slayer');burst(V(b.x,b.y+2.4,b.z),30,0xffd23f,4,7,.15,1.4,12);b.hbs.forEach(h=>HB.splice(HB.indexOf(h),1));const lx=b.x+2,lz=b.z;dropWorldLoot(lx,lz,4,G(lx,lz,b.y+3),6);toast('¡Has derrotado a LULA! Recoge su Subfusil Mítico');return}
 const dx=P.x-b.x,dz=P.z-b.z,dp=Math.hypot(dx,dz),home=Math.hypot(b.x-b.hx,b.z-b.hz),canSee=!P.bus&&P.hp>0&&Math.abs(P.y-b.y)<9,aggro=canSee&&dp<42&&Math.hypot(P.x-b.hx,P.z-b.hz)<70;
 bossFight(aggro&&!over);$('bbf').style.width=Math.max(0,b.hp/BOSSHP*100)+'%';setH('bbn',`${Math.ceil(Math.max(0,b.hp))} | ${BOSSHP}`);
 b.cd-=dt;b.bk-=dt;let sp=0;
 if(aggro){b.tx=P.x;b.tz=P.z;sp=dp>3.2?7.2:0;b.mk=(b.mk??2.5)-dt;if(b.mk<=0&&!MINI.some(m_=>!m_.dead)){b.mk=15;spawnMinis(b)}
  if(dp<4.2&&Math.abs(P.y-b.y)<3&&b.cd<=0){b.cd=1.1;b.lg=.25;PRAC||hurt(22);beep(140,.12);burst(V(P.x,P.y+1,P.z),8,0xffffff,3,3,.08,.4)}
  if(dp>6&&dp<28&&b.bk<=0){b.bk=3.4;const o=V(b.x,b.y+3,b.z),dd=V(P.x,P.y+1.2,P.z).sub(o),dl=dd.length();beep(90,.3);burst(o,16,0xffe0a0,6,2,.12,.6);if(rayWall(o,dd.clone().normalize(),dl)>=dl){PRAC||hurt(10);toast('¡GUAU! Lula te ha ladrado')}}}
 else{if(home>55||Math.hypot(b.tx-b.x,b.tz-b.z)<2){const a=Math.random()*6.28,r=Math.random()*14;b.tx=b.hx+Math.cos(a)*r;b.tz=b.hz+Math.sin(a)*r}sp=2.4}
 const lx=b.tx-b.x,lz=b.tz-b.z,ld=Math.hypot(lx,lz)||1;b.vx+=(lx/ld*sp-b.vx)*Math.min(1,6*dt);b.vz+=(lz/ld*sp-b.vz)*Math.min(1,6*dt);
 b.x+=b.vx*dt;b.z+=b.vz*dt;trees(b);walls(b,b.y);bld(b,b.y);const g2=G(b.x,b.z,b.y);b.vy-=25*dt;b.y+=b.vy*dt;if(b.y<=g2||(b.y-g2<.8&&b.vy<=0)){b.y=g2;b.vy=0}
 const ty=Math.atan2(-(aggro?dx:lx),-(aggro?dz:lz));let da=((ty-b.yaw+Math.PI*3)%(Math.PI*2))-Math.PI;b.yaw+=da*Math.min(1,6*dt);
 const hs=Math.hypot(b.vx,b.vz);b.ph+=hs*dt*1.4;const sw=Math.sin(b.ph)*Math.min(.7,hs*.1);c.fl.rotation.x=c.br.rotation.x=sw;c.fr.rotation.x=c.bl.rotation.x=-sw;c.tail.rotation.y=Math.sin(T*9)*.5;
 b.lg=Math.max(0,b.lg-dt);c.g.rotation.order='YXZ';c.g.rotation.y=b.yaw;c.g.rotation.x=b.lg>0?.18:0;c.g.position.set(b.x,b.y,b.z);c.sh.position.set(b.x,g2+.05,b.z);c.g.visible=c.sh.visible=Math.hypot(b.x-P.x,b.z-P.z)<200}
const storm=new THREE.Mesh(new THREE.CylinderGeometry(1,1,150,64,1,true),createStormMaterial(TU.uT,GLN,false));storm.position.y=50;sc.add(storm);
const storm2=new THREE.Mesh(new THREE.CylinderGeometry(1,1,170,64,1,true),createStormMaterial(TU.uT,GLN,true));storm2.position.y=60;sc.add(storm2);
const ped=new THREE.Mesh(new THREE.CylinderGeometry(1.3,1.5,.2,24),tm(0x3347c8,'metal'));ped.position.set(LB.x,LB.y-.1,LB.z);ped.receiveShadow=true;sc.add(ped);function setH(id,s){const e=$(id);if(e._s!==s){e._s=s;e.innerHTML=s}}const BUS={x:-620,y:135,z:-250,dx:.92,dz:.38,sp:26,m:new THREE.Group(),done:0},CH=[];(()=>{const b=BUS.m,B=(w,h,d,c,x,y,z)=>part(b,w,h,d,c,x,y,z);B(2.4,1.5,6,0x2c4fe0,0,0,0);B(2.42,.5,4.2,0x9fe8ff,0,.3,-.3);B(2.2,.18,5.6,0x1d3aa8,0,.84,0);B(2.5,.3,6.1,0xf0f4ff,0,-.55,0);B(2.1,.9,.1,0x9fe8ff,0,.2,3.02);[[-1.25,1.9],[1.25,1.9],[-1.25,-1.9],[1.25,-1.9]].forEach(p=>B(.3,.8,.8,0x111111,p[0],-.8,p[1]));[[-.9,-1.3],[.9,-1.3],[-.9,1.3],[.9,1.3]].forEach(p=>B(.07,7,.07,0x3a2a1a,p[0],4.4,p[1]));const sg2=new THREE.SphereGeometry(5.5,18,12),pa=sg2.attributes.position,cl=new Float32Array(pa.count*3),q=new THREE.Color();for(let i=0;i<pa.count;i++){const a=Math.atan2(pa.getZ(i),pa.getX(i));q.set(Math.floor((a+Math.PI)/(Math.PI/6))%2?0xffffff:0x2fc4ee);cl.set([q.r,q.g,q.b],i*3)}sg2.setAttribute('color',new THREE.BufferAttribute(cl,3));const bl=new THREE.Mesh(sg2,new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.65,metalness:0.04,normalMap:TXN.tela}));bl.position.y=11.5;b.add(bl);b.scale.setScalar(1.7);b.position.set(BUS.x,BUS.y,BUS.z);sc.add(b)})();const BG=new THREE.CylinderGeometry(.25,.25,6,6,1,true),BM=new THREE.MeshBasicMaterial({color:0xffd84a,transparent:true,opacity:.3,depthWrite:false});withMapSeed(20260403,()=>{for(let i=0;i<95;){const c_=i<27?CITIES[i%9]:null,x=c_?c_[0]+(Math.floor(Math.random()*3)-1)*(i%9?18:19):(Math.random()-.5)*2*(R-50),z=c_?c_[1]+(Math.random()-.5)*c_[2]*1.7:(Math.random()-.5)*2*(R-50),h=H(x,z);if(h<1.8||h>9)continue;const cg=new THREE.Group();part(cg,1,.55,.65,0xc98a2b,0,.28,0).material=tm(0xc98a2b,'tablas');part(cg,1.04,.12,.7,0x6b7280,0,.1,0).material=tm(0x6b7280,'metal');part(cg,.14,.6,.7,0x6b7280,-.3,.28,0).material=tm(0x6b7280,'metal');part(cg,.14,.6,.7,0x6b7280,.3,.28,0).material=tm(0x6b7280,'metal');part(cg,.12,.16,.04,0xffd84a,0,.5,.36).material=tm(0xffd84a,'metal');const lid=new THREE.Group();lid.position.set(0,.55,-.33);part(lid,1,.2,.65,0xd99a35,0,.1,.33).material=tm(0xd99a35,'tablas');part(lid,.14,.24,.7,0x6b7280,-.3,.1,.33).material=tm(0x6b7280,'metal');part(lid,.14,.24,.7,0x6b7280,.3,.1,.33).material=tm(0x6b7280,'metal');cg.add(lid);const bm2=new THREE.Mesh(BG,BM);bm2.position.y=3;cg.add(bm2);cg.position.set(x,h,z);cg.rotation.y=Math.random()*6.28;sc.add(cg);CH.push({g:cg,lid,bm:bm2,x,z,y:h,open:0});i++}});
function mkChest(x,z,h,ry){const cg=new THREE.Group();part(cg,1,.55,.65,0xc98a2b,0,.28,0).material=tm(0xc98a2b,'tablas');part(cg,1.04,.12,.7,0x6b7280,0,.1,0).material=tm(0x6b7280,'metal');part(cg,.14,.6,.7,0x6b7280,-.3,.28,0).material=tm(0x6b7280,'metal');part(cg,.14,.6,.7,0x6b7280,.3,.28,0).material=tm(0x6b7280,'metal');part(cg,.12,.16,.04,0xffd84a,0,.5,.36).material=tm(0xffd84a,'metal');const lid=new THREE.Group();lid.position.set(0,.55,-.33);part(lid,1,.2,.65,0xd99a35,0,.1,.33).material=tm(0xd99a35,'tablas');part(lid,.14,.24,.7,0x6b7280,-.3,.1,.33).material=tm(0x6b7280,'metal');part(lid,.14,.24,.7,0x6b7280,.3,.1,.33).material=tm(0x6b7280,'metal');cg.add(lid);const bm2=new THREE.Mesh(BG,BM);bm2.position.y=3;cg.add(bm2);cg.position.set(x,h,z);cg.rotation.y=ry;sc.add(cg);CH.push({g:cg,lid,bm:bm2,x,z,y:h,open:0})}
const TRC_MAT_P=new THREE.LineBasicMaterial({color:0xffee66});
const TRC_MAT_B=new THREE.LineBasicMaterial({color:0xff8844});
const TRC_POOL=Array.from({length:32},()=>{
 const posArr=new Float32Array(6);
 const geo=new THREE.BufferGeometry();
 const attr=new THREE.BufferAttribute(posArr,3);
 geo.setAttribute('position',attr);
 const line=new THREE.Line(geo,TRC_MAT_B);
 line.visible=false;line.frustumCulled=false;sc.add(line);
 return{line,geo,posArr,attr,ttl:0,ax:0,ay:0,az:0,bx:0,by:0,bz:0,col:'#ff8844'};
});
let trcIdx=0;
function spawnTracer(ax:number,ay:number,az:number,bx_:number,by_:number,bz_:number,isPlayer=false){
 const t=TRC_POOL[trcIdx];trcIdx=(trcIdx+1)%TRC_POOL.length;
 t.posArr[0]=ax;t.posArr[1]=ay;t.posArr[2]=az;
 t.posArr[3]=bx_;t.posArr[4]=by_;t.posArr[5]=bz_;
 t.attr.needsUpdate=true;
 t.line.material=isPlayer?TRC_MAT_P:TRC_MAT_B;
 t.line.visible=true;
 t.ttl=isPlayer?0.055:0.065;
 t.ax=ax;t.ay=ay;t.az=az;t.bx=bx_;t.by=by_;t.bz=bz_;
 t.col=isPlayer?'#ffee66':'#ff8844';
}
function trc(a,b){spawnTracer(a.x,a.y,a.z,b.x,b.y,b.z,false)}
function toast(t){const e=$('toast');e.textContent=t;e.style.display='block';clearTimeout(e._t);e._t=setTimeout(()=>e.style.display='none',3500)}
const cld=new THREE.InstancedMesh(blob(1,3,2),new THREE.MeshStandardMaterial({color:0xffffff,emissive:0x9bb0d4,emissiveIntensity:0.42,roughness:0.95,metalness:0.0,fog:false}),36*8);for(let i=0;i<36;i++){const cx=(Math.random()-.5)*2*(R-20),cz=(Math.random()-.5)*2*(R-20),cy=165+Math.random()*45,S_=rn(.7,1.4);for(let j=0;j<8;j++){const a=j/8*6.28+rn(-.4,.4),r=j?rn(5,12)*S_:0;dm.position.set(cx+Math.cos(a)*r*1.5,cy+(j?rn(-2,3):3)*S_,cz+Math.sin(a)*r*.8);const s=(j?rn(4.5,8):rn(9,12))*S_;dm.scale.set(s*1.25,s*.75,s);dm.rotation.set(0,rn(0,6),0);dm.updateMatrix();cld.setMatrixAt(i*8+j,dm.matrix)}}cld.frustumCulled=false;sc.add(cld);
const RFC=[0xb5483a,0xc2603f,0x8f3b30,0x5f6b7a,0x3f6a4a,0x7a5a3a,0x4a5f8a,0xa8503a].map(c=>new THREE.Color(c)),BL=[],Z0=new THREE.Matrix4().makeScale(0,0,0),bm_=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),mundo(new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.86,metalness:0.03,envMapIntensity:0.55}),TX.ladrillo,.4),16000),rf_=new THREE.InstancedMesh(new THREE.ConeGeometry(.75,1,4).rotateY(Math.PI/4),mundo(new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.68,metalness:0.06,envMapIntensity:0.78}),TX.teja,.45),700),cols=new THREE.Color(),towns=[],SOL=[],LAND=[],IND=[];let nb_=0,nr_=0;
function wall(px,pz,hx,hz,b0,b1,c){dm.rotation.set(0,0,0);dm.scale.set(hx*2,b1-b0,hz*2);dm.position.set(px,(b0+b1)/2,pz);dm.updateMatrix();bm_.setMatrixAt(nb_,dm.matrix);bm_.setColorAt(nb_,c);nb_++;SOL.push({x:px,z:pz,hx,hz,bot:b0,top:b1})}
const FH=3.8;function block(px,y0,y1,pz,hx,hz,c){dm.rotation.set(0,0,0);dm.scale.set(hx*2,y1-y0,hz*2);dm.position.set(px,(y0+y1)/2,pz);dm.updateMatrix();bm_.setMatrixAt(nb_,dm.matrix);bm_.setColorAt(nb_,c);nb_++}
const M_H=[],M_TW=[];function house2(x,z,w,d,base){const c=new THREE.Color().setHSL(Math.random(),.25+Math.random()*.4,.52+Math.random()*.28),fc=new THREE.Color(0xb08a5a),rc=new THREE.Color(0x4a3a30),hw=w/2,hd=d/2,T_=.5,DW=1.3,WW=1.4,fz=z+hd-T_/2,sw=(hw-DW)/2,sw2=(hw-WW)/2,y0=base-4,f1=base+FH,top=base+2*FH,wt=top-.4;
 block(x,base-4,base,z,hw,hd,new THREE.Color(0x8a6a45));LAND.push({x,z,hx:hw,hz:hd,top:base,st:1.3});
 wall(x,z-hd+T_/2,hw,T_/2,y0,wt,c);wall(x-hw+T_/2,z,T_/2,hd,y0,wt,c);wall(x+hw-T_/2,z,T_/2,hd,y0,wt,c);
 wall(x-DW-sw,fz,sw,T_/2,y0,f1,c);wall(x+DW+sw,fz,sw,T_/2,y0,f1,c);wall(x,fz,DW,T_/2,base+2.8,f1,c);
 wall(x-WW-sw2,fz,sw2,T_/2,f1,wt,c);wall(x+WW+sw2,fz,sw2,T_/2,f1,wt,c);wall(x,fz,WW,T_/2,f1,f1+1,c);wall(x,fz,WW,T_/2,f1+2.5,wt,c);
 const SN=8,run=Math.min(.75,(d-3.4)/8),sx0=x-hw+T_,sxw=1.6,zs=z+hd-T_-1.4,ze=zs-SN*run,scx=sx0+sxw/2,stc=new THREE.Color(0x9a7048);
 for(let k=0;k<SN;k++){const sz=zs-(k+.5)*run,st=base+(k+1)*FH/SN;block(scx,base,st,sz,sxw/2,run/2,stc);LAND.push({x:scx,z:sz,hx:sxw/2+.15,hz:run/2+.02,top:st,st:.95})}
 const slab=(px,pz,hx,hz)=>{if(hx<=0||hz<=0)return;wall(px,pz,hx,hz,f1-.35,f1,fc);SOL[SOL.length-1].nm=1;LAND.push({x:px,z:pz,hx,hz,top:f1,st:.75})};
 const ix0=x-hw+T_,ix1=x+hw-T_,iz0=z-hd+T_,iz1=z+hd-T_,rx0=sx0+sxw;
 slab((rx0+ix1)/2,z,(ix1-rx0)/2,(iz1-iz0)/2);slab(scx,(iz0+ze)/2,sxw/2,(ze-iz0)/2);slab(scx,(zs+iz1)/2,sxw/2,(iz1-zs)/2);
 wall(x,z,hw+.1,hd+.1,wt,top,rc);LAND.push({x,z,hx:hw+.1,hz:hd+.1,top,st:.9});
 dm.rotation.set(0,0,0);const ry_=1.5+Math.random()*1.9;dm.scale.set(w*1.04,ry_,d*1.04);dm.position.set(x,top+ry_/2+.02,z);if(w>11&&nb_<15500){block(x-hw*.45,top-.2,top+ry_+1.4,z-hd*.3,.5,.5,new THREE.Color(0x7a4a3a))}dm.updateMatrix();rf_.setMatrixAt(nr_,dm.matrix),rf_.setColorAt(nr_,RFC[Math.floor(Math.random()*RFC.length)]),nr_++;
 {const cx_=x+hw-T_-.75,cz_=z-hd+T_+.5;mkChest(cx_,cz_,base,0);SOL.push({x:cx_,z:cz_,hx:.6,hz:.42,bot:base,top:base+.7,soft:1})}}
function house(x,z,w,d,ht,base,mid){const c=new THREE.Color().setHSL(Math.random(),.35,.72),rc=new THREE.Color(mid?0x6a6f7a:0x4a3a30),y0=base-4,top=base+ht,wt=top-.4,hw=w/2,hd=d/2,T_=.5,DW=1.3,fz=z+hd-T_/2,sw=(hw-DW)/2;
dm.rotation.set(0,0,0);dm.scale.set(w,4,d);dm.position.set(x,base-2,z);dm.updateMatrix();bm_.setMatrixAt(nb_,dm.matrix);bm_.setColorAt(nb_,new THREE.Color(0x8a6a45));nb_++;LAND.push({x,z,hx:hw,hz:hd,top:base,st:1.3});
wall(x,z-hd+T_/2,hw,T_/2,y0,wt,c);wall(x-hw+T_/2,z,T_/2,hd,y0,wt,c);wall(x+hw-T_/2,z,T_/2,hd,y0,wt,c);
wall(x-DW-sw,fz,sw,T_/2,y0,wt,c);wall(x+DW+sw,fz,sw,T_/2,y0,wt,c);wall(x,fz,DW,T_/2,base+2.8,wt,c);
wall(x,z,hw+.1,hd+.1,wt,top,rc);LAND.push({x,z,hx:hw+.1,hz:hd+.1,top,st:.9});
if(!mid){dm.scale.set(w*1.04,1.8,d*1.04);dm.position.set(x,top+.92,z);dm.updateMatrix();rf_.setMatrixAt(nr_,dm.matrix),rf_.setColorAt(nr_,RFC[Math.floor(Math.random()*RFC.length)]),nr_++}}

withMapSeed(20260404,()=>{
CITIES.forEach(([cx,cz],t)=>{const cap=t==0,N=cap?6:4,S=cap?19:18;towns.push([cx,cz]);
 for(let gx=0;gx<N;gx++)for(let gz=0;gz<N;gz++){if(cap&&(gx==2||gx==3)&&(gz==2||gz==3))continue;if(!cap&&gx==2&&gz==1)continue;
  const tower=cap&&(gx==1||gx==4)&&(gz==1||gz==4),kc_=Math.random(),sz_=kc_<.3?0:kc_<.72?1:2,rw=()=>sz_==0?7.6+Math.random()*1.6:sz_==1?9.4+Math.random()*2.4:11.8+Math.random()*(cap?3:1.9),w=tower?12:rw(),d=tower?12:Math.max(9,rw()*(.85+Math.random()*.3)),x=cx+(gx-(N-1)/2)*S+(tower?(Math.random()-.5):(Math.random()-.5)*Math.max(.6,S-5.2-w)),z=cz+(gz-(N-1)/2)*S+(tower?(Math.random()-.5):(Math.random()-.5)*Math.max(.6,S-5.2-d)),base=TH;
  if(tower){const ht=22+Math.random()*12;house(x,z,w,d,ht,base,1);M_TW.push([x,z,w,d,base]);IND.push([x,z,w,d,base]);BL.push({x,z,hx:w/2,hz:d/2,top:base+ht,mid:1})}
  else{house2(x,z,w,d,base);M_H.push([x,z,w,d,base]);IND.push([x,z,w,d,base]);if(Math.random()<.4)IND.push([x+1.5,z-1,w-5,d-5,base+FH]);BL.push({x,z,hx:w/2,hz:d/2,top:base+2*FH})}}});

// ===== ESTRUCTURAS SUELTAS: casas, castillos, granjas y árbol de navidad =====
const NPCS_SEED=true;void NPCS_SEED;
});
const NPCS=[],XM={ok:0},HMR={g:null,m:null,x:0,z:0,y:0,taken:0},BR_PROPS=new THREE.Group();sc.add(BR_PROPS);
withMapSeed(20260406,()=>{
(()=>{
 const rnd=(a,b)=>a+Math.random()*(b-a),room=()=>nb_<15000&&nr_<660;
 const hh=(x,z,r)=>{let m=-9,n=99;for(const [dx,dz] of [[0,0],[r,0],[-r,0],[0,r],[0,-r],[r,r],[-r,-r],[r,-r],[-r,r]]){const h=H(x+dx,z+dz);m=Math.max(m,h);n=Math.min(n,h)}return [m,n]};
 function spot(r,maxd,hmin,hmax){for(let t=0;t<700;t++){const x=rnd(-R+90,R-90),z=rnd(-R+90,R-90);if(Math.hypot(x,z)>R-80)continue;const [mx,mn]=hh(x,z,r);if(mn<hmin||mx>hmax||mx-mn>maxd)continue;if(CITIES.some(c=>Math.max(Math.abs(x-c[0]),Math.abs(z-c[1]))<c[2]+r+22))continue;if(BL.some(q=>Math.abs(x-q.x)<q.hx+r+3&&Math.abs(z-q.z)<q.hz+r+3))continue;if(t<450&&TREES.some(q=>Math.hypot(q[0]-x,q[1]-z)<r*.7))continue;return [x,z,mx+.03]}return null}
 const reg=(x,z,w,d,base)=>{M_H.push([x,z,w,d,base]);IND.push([x,z,w,d,base]);BL.push({x,z,hx:w/2,hz:d/2,top:base+2*FH})};
 const cone=(x,y,z,sx,sy)=>{dm.rotation.set(0,0,0);dm.scale.set(sx,sy,sx);dm.position.set(x,y,z);dm.updateMatrix();rf_.setMatrixAt(nr_,dm.matrix),rf_.setColorAt(nr_,RFC[Math.floor(Math.random()*RFC.length)]),nr_++};
 // casas sueltas
 for(let i=0;i<12&&room();i++){const w=Math.round(rnd(10,13)),d=Math.round(rnd(8,10)),p=spot(Math.max(w,d)/2+1,1.5,2.4,7);if(!p)continue;const [x,z,base]=p;house2(x,z,w,d,base);reg(x,z,w,d,base);}
 // castillos
 for(let i=0;i<3&&room();i++){const p=spot(21,2.4,2.4,6.5);if(!p)continue;const [x,z,base]=p,S=17,T2=.7,top=base+9,gc=3,col=new THREE.Color(0x9b9ba8),col2=new THREE.Color(0x7d7d8c);
  block(x,base-6,base,z,S+1,S+1,new THREE.Color(0x77777f));LAND.push({x,z,hx:S+1,hz:S+1,top:base,st:1.3});
  wall(x,z-S+T2,S,T2,base-1,top,col);wall(x-S+T2,z,T2,S,base-1,top,col);wall(x+S-T2,z,T2,S,base-1,top,col);
  wall(x-(S+gc)/2,z+S-T2,(S-gc)/2,T2,base-1,top,col);wall(x+(S+gc)/2,z+S-T2,(S-gc)/2,T2,base-1,top,col);wall(x,z+S-T2,gc,T2,base+5.2,top,col);
  for(let k=-S+1.5;k<=S-1.5;k+=2.6){block(x+k,top,top+1.1,z-S+T2,.6,.7,col);if(Math.abs(k)>gc+.6)block(x+k,top,top+1.1,z+S-T2,.6,.7,col);block(x-S+T2,top,top+1.1,z+k,.7,.6,col);block(x+S-T2,top,top+1.1,z+k,.7,.6,col)}
  for(const sx of[-1,1])for(const sz of[-1,1]){const tx=x+sx*S,tz=z+sz*S;wall(tx,tz,3,3,base-1,base+15,col2);cone(tx,base+17.5,tz,6.8,5)}
  house2(x,z-5,12,10,base);reg(x,z-5,12,10,base);BL.push({x,z,hx:S+1,hz:S+1,top:base+15});
  mkChest(x-S+3,z-S+3,base,0);mkChest(x+S-3,z-S+3,base,0);NPCS.push({x:x+7,z:z+10,y:base,s:i+5})}
 // granjas
 for(let i=0;i<4&&room();i++){const p=spot(17,2.2,2.4,6.5);if(!p)continue;const [x,z,base]=p,wood=new THREE.Color(0x8a5a2b);
  block(x,base-3,base-.03,z,16,14,new THREE.Color(0x7a6a3a));LAND.push({x,z,hx:16,hz:14,top:base,st:1.3});
  const bx0=x-6,bz0=z-5;house2(bx0,bz0,13,9,base);reg(bx0,bz0,13,9,base);BL.push({x,z,hx:16,hz:14,top:base+2*FH});
  block(x,base+.4,base+1,z-14,16,.08,wood);block(x-16,base+.4,base+1,z,.08,14,wood);block(x+16,base+.4,base+1,z,.08,14,wood);block(x-9.5,base+.4,base+1,z+14,6.5,.08,wood);block(x+9.5,base+.4,base+1,z+14,6.5,.08,wood);
  for(let k=-16;k<=16;k+=4){block(x+k,base,base+1.3,z-14,.15,.15,wood);if(Math.abs(k)>3)block(x+k,base,base+1.3,z+14,.15,.15,wood)}for(let k=-12;k<=12;k+=4){block(x-16,base,base+1.3,z+k,.15,.15,wood);block(x+16,base,base+1.3,z+k,.15,.15,wood)}
  for(let k=0;k<6;k++)block(x+8.5,base,base+.6,z-10+k*3.6,5.5,.45,new THREE.Color(k%2?0xd8c43a:0x5dbb3a));
  wall(x-12,z+8,2.2,2.2,base-1,base+9,new THREE.Color(0xb8b8c0));cone(x-12,base+10.6,z+8,5.2,3.2);
  for(const [hx_,hz_] of [[-4,8],[-1.5,10.5],[1,8.5]])wall(x+hx_,z+hz_,.9,.9,base,base+1.8,new THREE.Color(0xd9b84a));
  mkChest(x+13,z-11,base,0);NPCS.push({x:bx0,z:z+2.5,y:base,s:i+1})}
 // cráter de meteorito con el martillo
 {const p=spot(11,3,2.2,9)||spot(11,7,1.4,20);if(p){const [x,z,base]=p;BL.push({x,z,hx:20,hz:20,top:base+4});
  const cg=new THREE.Group(),dk=lam(0x2a2420,TX.roca),ash=lam(0x4a3f38,TX.roca),cyl=(a,b,h,y,c)=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(a,b,h,32),c);m.position.y=y;m.receiveShadow=true;cg.add(m)};
  cyl(8.5,9.5,.12,.08,dk);cyl(5.6,6.6,.14,.14,lam(0x1a1512,TX.roca));cyl(2.8,3.6,.16,.2,lam(0x0f0c0a,TX.roca));
  const rg=new THREE.Mesh(new THREE.TorusGeometry(4.2,.12,8,40),new THREE.MeshStandardMaterial({color:0xff6a1f,emissive:0xff4400,emissiveIntensity:1.5,roughness:0.3}));rg.rotation.x=Math.PI/2;rg.position.y=.3;cg.add(rg);
  for(let k=0;k<22;k++){const a=k/22*6.283+rnd(-.1,.1),r=rnd(7.2,9.6),s=rnd(.7,1.6);if(Math.abs(Math.sin(2*a))<.42)continue;const rk=new THREE.Mesh(new THREE.DodecahedronGeometry(s,0),k%3?ash:dk);rk.position.set(Math.cos(a)*r,s*.4,Math.sin(a)*r);rk.rotation.set(rnd(0,3),rnd(0,3),rnd(0,3));rk.scale.y=.7;rk.castShadow=true;cg.add(rk);SOL.push({x:x+Math.cos(a)*r,z:z+Math.sin(a)*r,hx:s*.75,hz:s*.75,bot:base-.5,top:base+s*1.25,nm:1})}
  /* tierra bajo el cráter: terraplén escalonado y macizo (sin hueco) por el que se sube andando */
  [[19,3.2,0x6f5d3f],[16,2.1,0x7b6a47],[13,1.05,0x56702f],[10.5,0,0x3a322c]].forEach(([rr,dn,col])=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(rr,rr+1.3,10,30),lam(col,TX.roca));m.position.y=-dn-5;m.receiveShadow=true;cg.add(m)});
  for(let i=-8;i<=8;i++)for(let j=-8;j<=8;j++){const cx=i*2.5,cz=j*2.5,dd=Math.hypot(cx,cz);if(dd>19)continue;const dn=dd<=10.5?0:dd<=13?1.05:dd<=16?2.1:3.2;LAND.push({x:x+cx,z:z+cz,hx:1.25,hz:1.25,top:base-dn,st:1.45})}
  
  cg.position.set(x,base,z);BR_PROPS.add(cg);
  const hg=new THREE.Group(),hm=makeGun(5,0xffffff,7);hm.scale.setScalar(2.4);hm.position.y=1.5;const bm=new THREE.Mesh(BG,new THREE.MeshBasicMaterial({color:0x66ccff,transparent:true,opacity:.3,depthWrite:false}));bm.position.y=3;bm.scale.set(2.2,3,2.2);hg.add(hm,bm);hg.position.set(x,base,z);sc.add(hg);
  HMR.g=hg;HMR.m=hm;HMR.x=x;HMR.z=z;HMR.y=base}}
 // árbol de navidad + muñeco de nieve
 {let p=spot(14,2.6,2.2,9)||spot(14,4,1.8,14)||spot(14,9,1.2,30);if(!p){let bs=1e9;for(let a=0;a<360;a+=6)for(let r=150;r<=R-110;r+=20){const x=Math.cos(a*Math.PI/180)*r,z=Math.sin(a*Math.PI/180)*r;if(CITIES.some(c=>Math.max(Math.abs(x-c[0]),Math.abs(z-c[1]))<c[2]+36)||BL.some(q=>Math.abs(x-q.x)<q.hx+17&&Math.abs(z-q.z)<q.hz+17))continue;const [mx,mn]=hh(x,z,14);if(mn<1.2)continue;if(mx-mn<bs){bs=mx-mn;p=[x,z,mx+.03]}}}if(p){const [x,z,base]=p;XM.ok=1;XM.x=x;XM.z=z;XM.y=base;BL.push({x,z,hx:14,hz:14,top:base+18});
  const tg=new THREE.Group(),tr=new THREE.Mesh(new THREE.CylinderGeometry(.7,.9,3,8),lam(0x6b4423,TX.corteza));tr.position.y=1.5;tg.add(tr);
  const xmasCones=[lam(0x24903f,TX.hojas),lam(0x1c7a35,TX.hojas)];
  const lv=[];for(let k=0;k<5;k++){const rad=6.2-k*1.15,y0=3+k*2.6,c=new THREE.Mesh(new THREE.ConeGeometry(rad,4.2,12),xmasCones[k%2]);c.position.y=y0+2.1;c.castShadow=true;tg.add(c);lv.push([rad,y0])}
  const star=new THREE.Mesh(new THREE.OctahedronGeometry(.9),new THREE.MeshBasicMaterial({color:0xffe34a}));star.position.y=3+4*2.6+4.6;tg.add(star);
  const cols=[0xff3a3a,0x3a8aff,0xffd23f,0xff7ae0,0x5dff7a];for(let k=0;k<30;k++){const [rad,y0]=lv[k%5],hy=rnd(.3,3.6),r=rad*(1-hy/4.2)*.95,a=rnd(0,6.28),o=new THREE.Mesh(new THREE.SphereGeometry(.28,8,6),new THREE.MeshBasicMaterial({color:cols[k%5]}));o.position.set(Math.cos(a)*r,y0+hy,Math.sin(a)*r);tg.add(o)}
  tg.position.set(x,base,z);BR_PROPS.add(tg);SOL.push({x,z,hx:2,hz:2,bot:base,top:base+17});
  for(let k=0;k<7;k++){const a=k/7*6.28+.3,r=rnd(8,10.5),b=new THREE.Mesh(new THREE.BoxGeometry(1.5,1.2,1.5),lam(cols[k%5],TX.tela));b.position.set(x+Math.cos(a)*r,base+.6,z+Math.sin(a)*r);b.rotation.y=rnd(0,3);b.castShadow=true;BR_PROPS.add(b);const rb=new THREE.Mesh(new THREE.BoxGeometry(1.56,1.26,.22),new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.35,metalness:0.25}));rb.position.copy(b.position);rb.rotation.y=b.rotation.y;BR_PROPS.add(rb)}
  SNW.value.set(x,z,92);
  // aldea nevada: cabañas alrededor
  for(let k=0,n=0;k<40&&n<5&&room();k++){const a=rnd(0,6.28),r=rnd(28,48),cx2=x+Math.cos(a)*r,cz2=z+Math.sin(a)*r,w=Math.round(rnd(8,11)),d=Math.round(rnd(7,9)),[mx,mn]=hh(cx2,cz2,Math.max(w,d)/2+1);if(mn<2.2||mx-mn>1.3||mx>8)continue;if(BL.some(q=>Math.abs(cx2-q.x)<q.hx+w/2+3&&Math.abs(cz2-q.z)<q.hz+d/2+3))continue;house2(cx2,cz2,w,d,mx+.03);reg(cx2,cz2,w,d,mx+.03);n++}
  // pinos nevados
  const spTk=lam(0x5a3a1e,TX.corteza),spLf=lam(0x1c6b34,TX.hojas),spSn=new THREE.MeshStandardMaterial({color:0xf4f8ff,roughness:0.78,metalness:0.02,envMapIntensity:0.55});
  for(let k=0,n=0;k<120&&n<18;k++){const a=rnd(0,6.28),r=rnd(17,58),px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r,ph=H(px,pz);if(ph<2.2||ph>9)continue;if(BL.some(q=>Math.abs(px-q.x)<q.hx+2&&Math.abs(pz-q.z)<q.hz+2))continue;n++;const sc_=rnd(.9,1.5),pg=new THREE.Group(),tk=new THREE.Mesh(new THREE.CylinderGeometry(.3,.4,1.6,6),spTk);tk.position.y=.8;pg.add(tk);
   for(let j=0;j<3;j++){const rd=2.3-j*.55,y0=1.4+j*1.7,g1=new THREE.Mesh(new THREE.ConeGeometry(rd,2.3,8),spLf);g1.position.y=y0+1.1;g1.castShadow=true;pg.add(g1);const w1=new THREE.Mesh(new THREE.ConeGeometry(rd*.82,1.5,8),spSn);w1.position.y=y0+1.65;pg.add(w1)}
   pg.scale.setScalar(sc_);pg.position.set(px,ph,pz);BR_PROPS.add(pg);SOL.push({x:px,z:pz,hx:.5,hz:.5,bot:ph,top:ph+8,soft:1})}
}}
})();
});
const CAP=towns[0]||[0,0];
bm_.count=nb_;rf_.count=nr_;bm_.castShadow=bm_.receiveShadow=rf_.castShadow=rf_.receiveShadow=true;bm_.frustumCulled=rf_.frustumCulled=false;sc.add(bm_,rf_);
// caminos: de la capital a cada ciudad
const ROADS=towns.slice(1).map(t=>[towns[0],t]);ROADS.forEach(([a,b],i)=>TU.uRd.value[i].set(a[0],a[1],b[0],b[1]));
// ===== MOBILIARIO, FAROLAS Y PLAZAS (v5) =====
const M_L=CITIES.map(()=>({W:[],T:[],P:[],G:[]})).concat([{W:[],T:[],P:[],G:[]}]),M_Z=[],M_V=[];let m_ci=0;
const m_rot=(a,b,r)=>r==0?[a,b]:r==1?[-b,a]:r==2?[-a,-b]:[b,-a];
const m_pick=a=>a[Math.random()*a.length|0];
const m_lite=(c,k)=>new THREE.Color(c).multiplyScalar(k).getHex();
function m_box(k,x,y,z,sx,sy,sz,c,ry){M_L[m_ci][k].push([x,y+sy/2,z,sx,sy,sz,c,ry||0])}
function m_solid(x,z,hx,hz,b0,b1){SOL.push({x,z,hx,hz,bot:b0,top:b1,soft:1});M_Z.push([x-hx-.35,x+hx+.35,z-hz-.35,z+hz+.35,b0])}
const m_free=(x,z,y)=>!M_Z.some(q=>Math.abs(q[4]-y)<2&&x>q[0]&&x<q[1]&&z>q[2]&&z<q[3]);
const m_open=(x,z,r)=>!SOL.some(q=>Math.abs(x-q.x)<q.hx+r&&Math.abs(z-q.z)<q.hz+r);
// pieza con orientación: r=0 mira a -z, 1 mira a +x, 2 mira a +z, 3 mira a -x
function m_pc(ox,oy,oz,r){return{
 b(k,lx,ly,lz,sx,sy,sz,c){const p=m_rot(lx,lz,r);m_box(k,ox+p[0],oy+ly,oz+p[1],r%2?sz:sx,sy,r%2?sx:sz,c)},
 s(sx,sz,h){m_solid(ox,oz,(r%2?sz:sx)/2,(r%2?sx:sz)/2,oy,oy+h)}}}

function m_sofa(x,y,z,r,w,c){const q=m_pc(x,y,z,r),cl=m_lite(c,1.14),dk=m_lite(c,.82);
 q.b('T',0,0,0,w,.4,.95,dk);q.b('T',0,.4,.33,w,.62,.28,c);
 [-1,1].forEach(s=>q.b('T',s*(w/2-.11),.4,-.02,.22,.34,.9,dk));
 const n=w>1.6?3:1,cw=(w-.5)/n;
 for(let i=0;i<n;i++){const cx=(i-(n-1)/2)*cw;q.b('T',cx,.4,-.1,cw-.04,.16,.66,cl);q.b('T',cx,.56,.22,cw-.06,.42,.14,cl)}
 if(w>1.6)q.b('T',w/2-.55,.56,-.08,.38,.36,.14,m_pick([0xe8c547,0xd9534f,0x3f8fcf,0xf4f1e8]));
 q.s(w,.95,.95)}
function m_table(x,y,z,r,w,d,h,c){const q=m_pc(x,y,z,r);q.b('W',0,h-.07,0,w,.07,d,c);
 [-1,1].forEach(a=>[-1,1].forEach(b=>q.b('W',a*(w/2-.08),0,b*(d/2-.08),.07,h-.07,.07,m_lite(c,.8))));return q}
function m_coffee(x,y,z,r){const q=m_table(x,y,z,r,1.2,.6,.4,0x8a5a33);q.b('W',0,.1,0,1.05,.03,.45,0x6e4727);
 q.b('P',.25,.4,.05,.3,.05,.22,0x3f6db3);q.b('P',.3,.45,.05,.22,.04,.16,0xd9534f);q.b('P',-.3,.4,-.1,.09,.1,.09,0xf4f1e8)}
function m_tv(x,y,z,r){const q=m_pc(x,y,z,r);q.b('W',0,0,0,1.7,.5,.5,0x6e4727);q.b('P',0,.05,-.255,.02,.4,.01,0x2a1a0c);
 q.b('P',0,.5,0,.5,.05,.2,0x2b2e36);q.b('P',0,.55,0,1.35,.78,.06,0x14161a);q.b('G',0,.6,-.04,1.25,.68,.02,0x2a4f7a);
 q.b('P',-.55,.5,0,.16,.3,.16,0x2b2e36);q.b('P',.55,.5,0,.16,.3,.16,0x2b2e36);q.s(1.7,.5,1.4)}
function m_chair(x,y,z,r,c){const q=m_pc(x,y,z,r);q.b('W',0,.42,0,.46,.06,.46,c);q.b('W',0,.48,.2,.46,.55,.06,c);
 [-1,1].forEach(a=>[-1,1].forEach(b=>q.b('W',a*.2,0,b*.2,.05,.42,.05,m_lite(c,.75))))}
function m_dining(x,y,z){const c=m_pick([0x8a5a33,0xa77b4a,0x6e4727]),q=m_table(x,y,z,0,1.9,.95,.76,c);
 q.b('P',0,.76,0,.14,.2,.14,0xcfe8f5);q.b('P',0,.96,0,.22,.14,.22,m_pick([0xff6f91,0xffd23f,0xb44cff]));
 [-.55,.55].forEach(a=>{q.b('P',a,.76,.28,.3,.02,.3,0xf4f1e8);q.b('P',a,.76,-.28,.3,.02,.3,0xf4f1e8)});
 const cc=m_lite(c,1.05);[-.5,.5].forEach(a=>{m_chair(x+a,y,z-.85,2,cc);m_chair(x+a,y,z+.85,0,cc)});q.s(1.9,.95,.8)}
// cocina a lo largo de una pared (en ejes del mundo; la pared queda en -z)
function m_kitchen(x0,zc,y,items){let x=x0;for(const it of items){const t=it[0],w=it[1],cx=x+w/2;
 if(t=='fr'){m_box('P',cx,y,zc,w,1.9,.8,0xd7dbe0);m_box('P',cx,y+1.22,zc+.41,w,.025,.01,0x8a9099);
  m_box('P',cx-w/2+.12,y+.95,zc+.42,.04,.55,.04,0x555b64);m_box('P',cx-w/2+.12,y+1.35,zc+.42,.04,.35,.04,0x555b64);m_solid(cx,zc,w/2,.4,y,y+1.9)}
 else{const st=t=='st';
  m_box(st?'P':'W',cx,y,zc,w,.9,.62,st?0xdcdde0:0xc59a63);
  m_box('P',cx,y+.9,zc,w+.02,.06,.68,st?0x25282d:0x3b4048);
  if(st){[-1,1].forEach(a=>[-1,1].forEach(b=>m_box('P',cx+a*w*.22,y+.96,zc+b*.14,.18,.02,.18,0x0d0d10)));
   m_box('P',cx,y+.18,zc+.325,w-.12,.5,.03,0x14161a);m_box('P',cx,y+.74,zc+.34,w-.25,.03,.04,0xaab0b8);
   m_box('P',cx,y+1.7,zc-.08,w,.14,.5,0x9aa0a8);m_box('P',cx,y+1.84,zc-.2,.3,.75,.22,0x9aa0a8)}
  else{[-1,1].forEach(a=>m_box('P',cx+a*w*.2,y+.62,zc+.325,.1,.03,.03,0xaab0b8));m_box('P',cx,y+.05,zc+.315,.015,.8,.01,0x8a6a40);
   m_box('W',cx,y+1.5,zc-.16,w-.03,.72,.34,0xb5864f);m_box('P',cx,y+1.55,zc+.012,.015,.62,.01,0x8a6a40);
   if(it[2]=='sink'){m_box('P',cx,y+.955,zc,.62,.02,.42,0x9aa3ad);m_box('P',cx,y+.96,zc-.2,.04,.26,.04,0xb8bdc4);m_box('P',cx,y+1.2,zc-.1,.04,.04,.2,0xb8bdc4)}}
  m_solid(cx,zc,w/2,.34,y,y+.96)}
 x+=w}}
function m_bed(x,y,z,r,c){const q=m_pc(x,y,z,r);q.b('W',0,0,0,2.0,.3,2.15,0x8a5a33);q.b('W',0,0,1.02,2.1,1.0,.12,0x7a4d2a);q.b('W',0,0,-1.07,2.0,.45,.1,0x7a4d2a);
 q.b('T',0,.3,0,1.88,.2,2.0,0xf2efe6);q.b('T',0,.5,-.35,1.9,.1,1.25,c);q.b('T',0,.5,.3,1.9,.12,.2,m_lite(c,1.2));
 [-.5,.5].forEach(a=>q.b('T',a,.5,.72,.75,.14,.42,0xfaf8f2));q.s(2.1,2.2,.8)}
function m_night(x,y,z,r){const q=m_pc(x,y,z,r);q.b('W',0,0,0,.5,.5,.42,0x8a5a33);q.b('P',0,.28,-.215,.4,.02,.01,0x3a2412);q.b('P',0,.3,-.225,.06,.03,.03,0xcfa24a);
 q.b('P',0,.5,0,.14,.04,.14,0x2b2e36);q.b('P',0,.54,0,.04,.2,.04,0x2b2e36);q.b('G',0,.72,0,.26,.2,.26,0xfff0b8);q.s(.5,.42,.5)}
function m_ward(x,y,z,r){const q=m_pc(x,y,z,r);q.b('W',0,0,0,1.7,2.2,.62,0xa77b4a);q.b('P',0,.1,-.315,.02,2.0,.01,0x3a2412);
 [-.12,.12].forEach(a=>q.b('P',a,1.0,-.33,.04,.28,.04,0xcfa24a));q.b('W',0,2.2,0,1.78,.06,.66,0x8a5a33);q.s(1.7,.62,2.26)}
function m_desk(x,y,z,r){const q=m_table(x,y,z,r,1.5,.7,.74,0xd6c3a3);q.b('P',0,.2,.3,1.4,.45,.03,0xb9a584);
 q.b('P',0,.74,.12,.12,.2,.12,0x2b2e36);q.b('P',0,.94,.14,.72,.44,.04,0x16181d);q.b('G',0,.98,.115,.64,.36,.02,0x3f7fc7);
 q.b('P',0,.74,-.12,.44,.02,.15,0x2b2e36);q.b('P',.4,.74,-.1,.06,.025,.1,0x2b2e36);q.b('P',-.6,.74,.1,.09,.11,.09,0xf4f1e8);
 q.b('P',0,0,-.85,.08,.42,.08,0x2b2e36);q.b('P',0,0,-.85,.6,.04,.08,0x2b2e36);q.b('P',0,0,-.85,.08,.04,.6,0x2b2e36);
 q.b('T',0,.42,-.85,.5,.08,.5,0x2f3640);q.b('T',0,.5,-1.07,.5,.55,.07,0x2f3640);q.s(1.5,.7,.8)}
function m_shelf(x,y,z,r,w,h){const q=m_pc(x,y,z,r),c=0x8a5a33;[-1,1].forEach(s=>q.b('W',s*(w/2-.025),0,0,.05,h,.35,c));
 q.b('W',0,0,.16,w,h,.03,m_lite(c,.8));const rows=Math.round(h/.5);
 for(let i=0;i<=rows;i++)q.b('W',0,i*(h-.04)/rows,0,w-.1,.04,.33,c);
 for(let i=0;i<rows;i++){const by=i*(h-.04)/rows+.04;let a=-w/2+.1;
  while(a<w/2-.16){const bw=.06+Math.random()*.05,bh=.24+Math.random()*.14;if(Math.random()<.15){a+=.14;continue}
   q.b('P',a+bw/2,by,0,bw,bh,.22,m_pick([0xc0392b,0x2e86c1,0x27ae60,0xf1c40f,0x8e44ad,0xe67e22,0xecf0f1,0x16a085]));a+=bw+.012}}
 q.s(w,.35,h)}
function m_rug(x,y,z,sx,sz,c1,c2){m_box('T',x,y+.004,z,sx,.025,sz,c1);m_box('T',x,y+.03,z,sx-.35,.012,sz-.35,c2)}
function m_plant(x,y,z,s){s=s||1;m_box('P',x,y,z,.34*s,.3*s,.34*s,0xb5653a);m_box('P',x,y+.3*s,z,.3*s,.04*s,.3*s,0x4a3a2a);m_box('P',x,y+.34*s,z,.05*s,.5*s,.05*s,0x5a8a3a);
 m_box('P',x,y+.7*s,z,.5*s,.4*s,.5*s,0x2f8a3a,.4);m_box('P',x+.06*s,y+1.0*s,z-.04*s,.34*s,.34*s,.34*s,0x47a84a,.9)}
function m_frame(x,y,z,ax,w,h){const c=m_pick([0xe67e22,0x3498db,0x1abc9c,0xe74c3c,0x9b59b6,0xf1c40f]);
 if(ax=='x'){m_box('P',x,y,z,.04,h,w,0x3a2a1a);m_box('P',x,y+.06,z,.05,h-.12,w-.12,c)}
 else{m_box('P',x,y,z,w,h,.04,0x3a2a1a);m_box('P',x,y+.06,z,w-.12,h-.12,.05,c)}}
function m_clamp(x,yt,z){m_box('P',x,yt-.3,z,.02,.3,.02,0x2b2e36);m_box('P',x,yt-.4,z,.5,.1,.5,0xf4f1e8);m_box('G',x,yt-.42,z,.4,.03,.4,0xfff0b8)}
function m_flamp(x,y,z){m_box('P',x,y,z,.28,.04,.28,0x2b2e36);m_box('P',x,y+.04,z,.04,1.5,.04,0x2b2e36);m_box('G',x,y+1.45,z,.34,.3,.34,0xfff0b8)}
function m_curt(x,y,z,c){m_box('T',x,y+.3,z,.32,2.4,.08,c)}
function m_reception(x,y,z,r){const q=m_pc(x,y,z,r);q.b('W',0,0,0,3.4,1.1,.8,0x6b4a2a);q.b('P',0,1.1,0,3.6,.07,1.0,0xe8e8ec);q.b('G',0,.85,-.41,3.0,.05,.02,0xffd23f);
 q.b('P',-.9,1.17,.1,.5,.35,.04,0x16181d);q.b('P',.9,1.17,.1,.5,.35,.04,0x16181d);q.b('P',0,1.17,-.1,.08,.1,.08,0xcfa24a);q.s(3.6,1.0,1.17)}

function m_house(x,z,w,d,base){const hw=w/2,hd=d/2,f1=base+FH,top=base+2*FH,
 bc=m_pick([0x3f6db3,0x8e44ad,0xc0392b,0x27ae60,0xe67e22,0x16a085]),fab=m_pick([0x6b7a8f,0x8a5a5a,0x5f7f66,0x7a6a8f,0x9a8460,0xb86b4b]),fab2=m_pick([0x9a8460,0x5f7f66,0xb86b4b]),
 ix1=x+hw-.5,iz0=z-hd+.5;
 // ---- planta baja: cocina, comedor y salón ----
 m_kitchen(x-hw+2.4,iz0+.33,base,[['fr',.9],['cb',1.5],['st',.8],['cb',1,'sink'],['cb',1.5]]);
 m_dining(x+hw-3.1,base,z-hd+3.6);
 const tz=z+hd-4.5;
 m_tv(ix1-.27,base,tz,3);m_sofa(x+hw-4.6,base,tz,1,2.3,fab);m_coffee(x+hw-3.1,base,tz,1);
 m_rug(x+hw-3.4,base,tz,2.2,3.0,m_lite(fab,.7),m_lite(fab,1.25));
 m_plant(ix1-.5,base,z+hd-1.0,1.1);
 m_rug(x,base,z+hd-1.1,1.6,.9,0x4a3a2a,0x6b5238);
 m_frame(ix1-.03,base+1.6,tz-1.7,'x',.7,.5);m_frame(ix1-.03,base+1.6,tz+1.7,'x',.7,.5);m_frame(x+hw-3.1,base+1.7,iz0+.03,'z',1.1,.7);
 m_clamp(x+hw-3.1,f1-.35,z-hd+3.6);m_clamp(x+hw-3.4,f1-.35,tz);
 // ---- planta alta: dormitorio y despacho ----
 const bx_=x+hw-2.4;
 m_bed(bx_,f1,iz0+1.1,2,bc);m_night(bx_-1.4,f1,iz0+.3,2);m_night(bx_+1.4,f1,iz0+.3,2);
 m_ward(x-hw+3.85,f1,iz0+.34,2);m_shelf(x+.4,f1,iz0+.19,2,1.2,2.0);
 m_frame(bx_,f1+1.55,iz0+.03,'z',1.1,.7);
 m_desk(ix1-.4,f1,z+hd-3.6,3);
 m_rug(x+.8,f1,z+.2,3.0,2.2,m_lite(bc,.7),m_lite(bc,1.25));
 m_sofa(x-2.1,f1,z+hd-1.5,2,1.05,fab2);m_flamp(x-3.05,f1,z+hd-1.1);
 m_plant(ix1-.5,f1,z+hd-1.0,1.1);
 const cc=m_pick([0xc0392b,0x2e86c1,0xf1c40f,0x8e44ad]);m_curt(x-1.55,f1+.0,z+hd-.62,cc);m_curt(x+1.55,f1+.0,z+hd-.62,cc);
 m_clamp(x+hw-3.0,top-.4,z);m_clamp(x-.5,top-.4,z+.5)}
function m_tower(x,z,w,d,base){const hw=w/2,hd=d/2,iz0=z-hd+.5;
 m_reception(x,base,iz0+1.6,2);
 m_sofa(x-hw+1.3,base,z+hd-4.2,1,2.3,0x3f6db3);m_sofa(x+hw-1.3,base,z+hd-4.2,3,2.3,0xc0392b);
 m_coffee(x-hw+3.0,base,z+hd-4.2,1);m_coffee(x+hw-3.0,base,z+hd-4.2,3);
 m_rug(x,base,z+.6,5.2,3.2,0x2f3d5a,0x4a5f88);
 m_plant(x-hw+1.0,base,z+hd-1.0,1.3);m_plant(x+hw-1.0,base,z+hd-1.0,1.3);m_plant(x-hw+1.0,base,iz0+.5,1.3);m_plant(x+hw-1.0,base,iz0+.5,1.3);
 m_flamp(x-hw+1.0,base,z+hd-6.3);m_flamp(x+hw-1.0,base,z+hd-6.3);
 [-3.2,0,3.2].forEach(a=>m_frame(x+a,base+2.2,iz0+.03,'z',1.4,.9))}

// ---- exterior: farolas, plazas ----
function m_lamp(x,y,z,dx,dz){m_box('P',x,y,z,.34,.28,.34,0x2b2e36);m_box('P',x,y+.28,z,.14,4.3,.14,0x3a3f4a);
 m_box('P',x+dx*.45,y+4.45,z+dz*.45,dx?.95:.14,.12,dz?.95:.14,0x3a3f4a);
 const hx=x+dx*.9,hz=z+dz*.9;m_box('P',hx,y+4.3,hz,dx?.55:.4,.12,dz?.55:.4,0x2b2e36);m_box('G',hx,y+4.25,hz,dx?.4:.28,.05,dz?.4:.28,0xfff0b8);
 m_solid(x,z,.17,.17,y,y+4.4)}
function m_fountain(cx,y,cz,s){const Rr=2.9*s,Rc=Rr*.924;
 for(let k=0;k<8;k++){const a=k*Math.PI/4;m_box('P',cx+Math.cos(a)*Rc,y,cz+Math.sin(a)*Rc,Rr*1.12,.6*s,.55*s,0xc9c4b8,-a-Math.PI/2)}
 m_box('P',cx,y,cz,Rr*1.55,.3*s,Rr*1.55,0x8d8a82,0);m_box('P',cx,y,cz,Rr*1.55,.3*s,Rr*1.55,0x8d8a82,Math.PI/4);
 [0,Math.PI/4].forEach(a=>m_box('G',cx,y+.3*s,cz,Rr*1.4,.08*s,Rr*1.4,0x45b9ee,a));
 m_box('P',cx,y+.3*s,cz,1.1*s,.7*s,1.1*s,0xc9c4b8);
 [0,Math.PI/4].forEach(a=>m_box('P',cx,y+.9*s,cz,2.0*s,.22*s,2.0*s,0xd8d3c6,a));
 [0,Math.PI/4].forEach(a=>m_box('G',cx,y+1.1*s,cz,1.7*s,.06*s,1.7*s,0x45b9ee,a));
 m_box('P',cx,y+1.1*s,cz,.45*s,.7*s,.45*s,0xc9c4b8);m_box('P',cx,y+1.75*s,cz,1.0*s,.15*s,1.0*s,0xd8d3c6);
 m_box('G',cx,y+1.9*s,cz,.12*s,.9*s,.12*s,0xbfeaff);
 [[1,1],[-1,1],[1,-1],[-1,-1]].forEach(p=>m_box('G',cx+p[0]*.3*s,y+2.3*s,cz+p[1]*.3*s,.1*s,.1*s,.1*s,0xbfeaff));
 m_solid(cx,cz,Rr*.9,Rr*.9,y,y+1.3*s);BL.push({x:cx,z:cz,hx:Rr,hz:Rr,top:y+2})}
function m_bench(x,y,z,r){const q=m_pc(x,y,z,r);q.b('W',0,.45,0,1.8,.07,.5,0x8a5a33);q.b('W',0,.55,.22,1.8,.45,.07,0x7a4d2a);
 [-1,1].forEach(a=>{q.b('P',a*.8,0,0,.08,.45,.46,0x2b2e36);q.b('P',a*.86,.45,0,.07,.25,.5,0x2b2e36)});q.s(1.8,.55,.95)}
function m_tree(x,y,z,s){const g=m_pick([[0x2f7e33,0x3f923d,0x59b04a],[0x3a8a2a,0x4fa03a,0x76c04a],[0x2a7a40,0x389a50,0x58b868]]);
 m_box('P',x,y,z,1.9*s,.35,1.9*s,0xa09a8c);m_box('P',x,y+.35,z,1.6*s,.06,1.6*s,0x4a3a2a);m_box('W',x,y+.4,z,.34*s,2.0*s,.34*s,0x6b4423);
 m_box('P',x,y+2.2*s,z,2.4*s,.9*s,2.4*s,g[0]);m_box('P',x,y+3.0*s,z,1.9*s,.9*s,1.9*s,g[1],.5);m_box('P',x,y+3.8*s,z,1.2*s,.8*s,1.2*s,g[2],.9);
 m_solid(x,z,.95*s,.95*s,y,y+2.4*s);BL.push({x,z,hx:1.2*s,hz:1.2*s,top:y+4})}
function m_bed2(x,y,z,lx,lz,n){m_box('P',x,y,z,lx,.35,lz,0x8d8577);m_box('P',x,y+.35,z,lx-.15,.05,lz-.15,0x4a3a2a);
 for(let i=0;i<n;i++)m_box('P',x+(Math.random()-.5)*(lx-.4),y+.4,z+(Math.random()-.5)*(lz-.4),.18,.22+Math.random()*.15,.18,m_pick([0xff4f6d,0xffd23f,0xf4f1e8,0xb44cff,0xff8a3d,0x4fc3f7]));
 m_solid(x,z,lx/2,lz/2,y,y+.4)}
function m_statue(x,y,z){m_box('P',x,y,z,1.9,.2,1.9,0xb9b4a6);m_box('P',x,y+.2,z,1.5,.9,1.5,0xcfc9ba);const g=0xd9a21b;
 [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(p=>m_box('P',x+p[0]*.17,y+1.1,z+p[1]*.38,.14,.35,.14,g));
 m_box('P',x,y+1.45,z,.46,.4,1.0,g);m_box('P',x,y+1.65,z-.55,.4,.4,.42,g);m_box('P',x,y+1.68,z-.86,.2,.16,.26,g);m_box('P',x,y+1.72,z-.99,.07,.07,.05,0x14161a);
 [-1,1].forEach(a=>m_box('P',x+a*.17,y+2.0,z-.5,.1,.26,.14,m_lite(g,.8)));m_box('P',x,y+1.8,z+.6,.1,.1,.4,g);
 m_solid(x,z,.95,.95,y,y+2.4);BL.push({x,z,hx:1,hz:1,top:y+3})}
function m_plaza(cx,cz,y,hf,cap){const n=Math.round(hf*2/4),mr=cap?13:7,s=cap?1.15:.62;
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)m_box('P',cx-hf+2+i*4,y,cz-hf+2+j*4,3.94,.06,3.94,(i+j)%2?0xb4b8c0:0xa7acb5);
 [0,Math.PI/4].forEach(a=>m_box('P',cx,y+.06,cz,mr,.03,mr,0xe3d5a6,a));[0,Math.PI/4].forEach(a=>m_box('P',cx,y+.09,cz,mr*.78,.03,mr*.78,0x6f86a6,a));
 m_fountain(cx,y+.12,cz,s);
 if(cap){const rb=12.2;[-4,4].forEach(o=>{m_bench(cx+rb,y+.06,cz+o,3);m_bench(cx-rb,y+.06,cz+o,1);m_bench(cx+o,y+.06,cz-rb,2);m_bench(cx+o,y+.06,cz+rb,0)});
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(p=>m_tree(cx+p[0]*13,y+.06,cz+p[1]*13,1.2));
  [[-8.8,-14.7],[8.8,-14.7],[-8.8,14.7],[8.8,14.7]].forEach(p=>m_bed2(cx+p[0],y+.06,cz+p[1],6,1.1,16));
  [[-14.7,-8.8],[14.7,-8.8],[-14.7,8.8],[14.7,8.8]].forEach(p=>m_bed2(cx+p[0],y+.06,cz+p[1],1.1,6,16));
  m_statue(cx,y+.06,cz-14.6);
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(p=>m_lamp(cx+p[0]*15.6,y+.06,cz+p[1]*15.6,-p[0],0));
  m_lamp(cx+15.6,y+.06,cz,-1,0);m_lamp(cx-15.6,y+.06,cz,1,0);m_lamp(cx,y+.06,cz+15.6,0,-1)}
 else{const rb=4.5;m_bench(cx+rb,y+.06,cz,3);m_bench(cx-rb,y+.06,cz,1);m_bench(cx,y+.06,cz-rb,2);m_bench(cx,y+.06,cz+rb,0);
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(p=>m_tree(cx+p[0]*5.1,y+.06,cz+p[1]*5.1,.55));
  m_lamp(cx+5.8,y+.06,cz-2.2,-1,0);m_lamp(cx-5.8,y+.06,cz+2.2,1,0)}}
function m_streets(ci){const c=CITIES[ci],cx=c[0],cz=c[1],hf=c[2],S=ci==0?19:18,K=Math.floor((hf-1.5)/S);m_ci=ci;
 const inPlaza=(x,z)=>ci==0?Math.abs(x-cx)<17&&Math.abs(z-cz)<17:Math.abs(x-(cx+9))<7&&Math.abs(z-(cz-9))<7;
 for(let k=-K;k<=K;k++)for(let j=-K-1;j<=K;j++){const u=(j+.5)*S;if(Math.abs(u)>hf-4)continue;const sd=((k+j)&1)?1:-1;
  const a=[cx+u,cz+k*S+sd*1.3,0,-sd],b=[cx+k*S+sd*1.3,cz+u,-sd,0];
  [a,b].forEach((p,i)=>{if(inPlaza(p[0],p[1])||!m_open(p[0],p[1],.35))return;m_lamp(p[0],TH,p[1],i?p[2]:0,i?0:p[3])})}}
function m_roads(){m_ci=CITIES.length;ROADS.forEach((rd,ri)=>{const a=rd[0],b=rd[1],dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz),ux=dx/L,uz=dz/L;let al=ri;
 for(let s=70;s<L-45;s+=34){const sd=(al++&1)?1:-1,x=a[0]+ux*s-uz*3.4*sd,z=a[1]+uz*s+ux*3.4*sd,h=H(x,z);
  if(h<1.9||h>11||enCiudad(x,z,0)||TREES.some(t=>Math.hypot(t[0]-x,t[1]-z)<2.5))continue;
  const ax=Math.abs(uz)>Math.abs(ux);m_lamp(x,h,z,ax?Math.sign(uz*sd):0,ax?0:Math.sign(-ux*sd))}})}
// construir todo
M_H.forEach(h=>{m_ci=Math.max(0,CITIES.findIndex(c=>Math.max(Math.abs(h[0]-c[0]),Math.abs(h[1]-c[1]))<c[2]));m_house(h[0],h[1],h[2],h[3],h[4])});
M_TW.forEach(h=>{m_ci=Math.max(0,CITIES.findIndex(c=>Math.max(Math.abs(h[0]-c[0]),Math.abs(h[1]-c[1]))<c[2]));m_tower(h[0],h[1],h[2],h[3],h[4])});
CITIES.forEach((c,i)=>{m_ci=i;if(i==0)m_plaza(c[0],c[1],TH,16,true);else m_plaza(c[0]+9,c[1]-9,TH,6,false);m_streets(i)});
m_roads();
function m_mesh(L,mat){if(!L.length)return null;const m=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),mat,L.length),o=new THREE.Object3D(),c=new THREE.Color();
 L.forEach((q,i)=>{o.position.set(q[0],q[1],q[2]);o.scale.set(q[3],q[4],q[5]);o.rotation.set(0,q[7]||0,0);o.updateMatrix();m.setMatrixAt(i,o.matrix);m.setColorAt(i,c.set(q[6]))});
 m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;m.frustumCulled=false;m.castShadow=false;m.receiveShadow=true;sc.add(m);return m}
{const MAT={W:mundo(new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.76,metalness:0.04,envMapIntensity:0.65}),TX.tablas,.6),T:mundo(new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.9,metalness:0.02,envMapIntensity:0.45}),TX.tela,.9),P:new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.55,metalness:0.15,envMapIntensity:0.8}),G:new THREE.MeshBasicMaterial({color:0xffffff})};
 M_L.forEach((o,i)=>{const c=CITIES[i];['W','T','P','G'].forEach(k=>{const m=m_mesh(o[k],MAT[k]);if(m)M_V.push({m,x:c?c[0]:0,z:c?c[1]:0,r:c?c[2]+200:1e9})})})}
function m_vis(){if(TRIAD.active||(!started&&mode==='triad')){M_V.forEach(q=>{if(q.m)q.m.visible=false});return}if(CITY.active||(!started&&mode==='city')){for(const q of M_V)q.m.visible=q.r<1e8&&Math.hypot(q.x-CITY.capX,q.z-CITY.capZ)<40;return}const px=started?P.x:LB.x,pz=started?P.z:LB.z;for(const q of M_V)q.m.visible=Math.hypot(px-q.x,pz-q.z)<q.r}

// arbustos decorativos (sin colisión) alrededor de los árboles y por la pradera
let BUSH_MESH:THREE.InstancedMesh|null=null;
{const NBU=520,bu=new THREE.InstancedMesh(LEAFG,leafMat,NBU);bu.receiveShadow=true;let n=0;for(let t=0;t<4000&&n<NBU;t++){let x,z;if(Math.random()<.5){const tr=TREES[Math.floor(Math.random()*TREES.length)];x=tr[0]+rn(-4,4);z=tr[1]+rn(-4,4)}else{x=(Math.random()-.5)*2*(R-20);z=(Math.random()-.5)*2*(R-20)}const h=H(x,z);if(h<1.9||h>8.5||enCiudad(x,z,2)||TREES.some(o=>Math.hypot(o[0]-x,o[1]-z)<1.6))continue;const s=rn(.28,.5);dm.rotation.set(0,rn(0,6.3),0);dm.scale.set(s*1.2,s*.8,s*1.2);dm.position.set(x,h+s*.25,z);dm.updateMatrix();bu.setMatrixAt(n,dm.matrix);bu.setColorAt(n,cq.setRGB(rn(1,1.2),rn(1,1.12),rn(.7,1)));n++}bu.count=n;bu.frustumCulled=false;sc.add(bu);BUSH_MESH=bu}
const CE=14,kc=(x,z)=>Math.floor(x/CE)*1000+Math.floor(z/CE);
function rejilla(list,box){const m=new Map();for(const q of list){const[x0,x1,z0,z1]=box(q);for(let i=Math.floor(x0/CE);i<=Math.floor(x1/CE);i++)for(let j=Math.floor(z0/CE);j<=Math.floor(z1/CE);j++){const k_=i*1000+j;let a=m.get(k_);if(!a)m.set(k_,a=[]);a.push(q)}}return m}

const VANS=[];
(function(){
 const tex=f=>{const c=document.createElement('canvas');c.width=c.height=128;f(c.getContext('2d'));return new THREE.CanvasTexture(c)},
 icon=(g,col)=>{g.strokeStyle=col;g.lineWidth=11;g.lineCap='round';g.beginPath();g.arc(64,68,34,-Math.PI/2+.7,-Math.PI/2-.7+Math.PI*2);g.stroke();g.beginPath();g.moveTo(64,22);g.lineTo(64,62);g.stroke()},
 screenT=tex(g=>{const gr=g.createRadialGradient(64,64,6,64,64,90);gr.addColorStop(0,'#c9fbff');gr.addColorStop(1,'#1fa9d6');g.fillStyle=gr;g.fillRect(0,0,128,128);icon(g,'#06344a')}),
 markT=tex(g=>{g.fillStyle='rgba(8,50,72,.55)';g.beginPath();g.arc(64,64,58,0,6.283);g.fill();g.strokeStyle='#7ee8ff';g.lineWidth=6;g.beginPath();g.arc(64,64,58,0,6.283);g.stroke();icon(g,'#bdf6ff')});
 const bodyM=new THREE.MeshPhysicalMaterial({color:0x5f7f9a,roughness:0.28,metalness:0.35,clearcoat:0.9,clearcoatRoughness:0.12,envMapIntensity:1.35}),darkM=new THREE.MeshStandardMaterial({color:0x1f2630,roughness:0.78,metalness:0.12,envMapIntensity:0.6}),glowM=new THREE.MeshBasicMaterial({color:0x6ff0ff}),scrM=new THREE.MeshBasicMaterial({map:screenT});
 const near=(x,z,r)=>BL.some(q=>Math.abs(x-q.x)<q.hx+r&&Math.abs(z-q.z)<q.hz+r)||CITIES.some(c=>Math.max(Math.abs(x-c[0]),Math.abs(z-c[1]))<c[2]-2&&Math.max(Math.abs(x-c[0]),Math.abs(z-c[1]))>-1&&false);
 CITIES.forEach(c=>{
  const [cx,cz,r]=c,o=r+10,cand=[[o,0],[-o,0],[0,o],[0,-o],[o,o],[-o,-o],[o,-o],[-o,o]].map(([a,b])=>[cx+a,cz+b]).filter(([x,z])=>Math.hypot(x,z)<R-70);
  cand.sort((a,b)=>Math.hypot(a[0],a[1])-Math.hypot(b[0],b[1]));
  let pick=null,bs=1e9;
  for(const [x,z] of cand){const hs=[[0,0],[3,0],[-3,0],[0,3],[0,-3]].map(([dx,dz])=>H(x+dx,z+dz)),mx=Math.max(...hs),mn=Math.min(...hs);if(mn<1.8||near(x,z,5))continue;const sc_=mx-mn;if(sc_<bs){bs=sc_;pick=[x,z,hs.reduce((a,b)=>a+b)/5]}}
  if(!pick){const x=cx+o,z=cz;pick=[x,z,Math.max(H(x,z),2)]}
  const [x,z,y]=pick,ang=Math.atan2(cx-x,cz-z),yaw=Math.round(ang/(Math.PI/2))*(Math.PI/2),g=new THREE.Group();
  const add=(geo,m,px,py,pz)=>{const q=new THREE.Mesh(geo,m);q.position.set(px,py,pz);q.castShadow=true;g.add(q);return q};
  add(new THREE.BoxGeometry(2.5,1.8,4.9),bodyM,0,1.5,0);add(new THREE.BoxGeometry(2.3,.5,4.7),darkM,0,.65,0);
  add(new THREE.BoxGeometry(1.7,.16,.9),glowM,0,2.46,0);add(new THREE.BoxGeometry(2.2,.75,.06),darkM,0,1.95,2.47);
  for(const sx of[-1,1])for(const sz of[-1.6,1.6]){const w=add(new THREE.CylinderGeometry(.55,.55,.4,12),darkM,sx*1.3,.55,sz);w.rotation.z=Math.PI/2}
  for(const sx of[-1,1]){const p=new THREE.Mesh(new THREE.PlaneGeometry(2.1,1.25),scrM);p.position.set(sx*1.26,1.5,0);p.rotation.y=sx*Math.PI/2;g.add(p)}
  const bk=new THREE.Mesh(new THREE.PlaneGeometry(1.8,1.2),scrM);bk.position.set(0,1.5,-2.46);bk.rotation.y=Math.PI;g.add(bk);
  const beam=new THREE.Mesh(new THREE.CylinderGeometry(1.5,1.5,80,14,1,true),new THREE.MeshBasicMaterial({color:0x4fe3ff,transparent:true,opacity:.14,depthWrite:false,side:THREE.DoubleSide,fog:false}));beam.position.y=40;g.add(beam);
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:markT,depthTest:false,transparent:true,fog:false}));sp.scale.set(4.4,4.4,1);sp.position.y=8;sp.renderOrder=9;g.add(sp);
  g.position.set(x,y,z);g.rotation.y=yaw;sc.add(g);
  const sw=Math.abs(Math.sin(yaw))>.5,hx=sw?2.5:1.3,hz=sw?1.3:2.5,sol={x,z,hx,hz,bot:y-.4,top:y+2.6,nm:0};SOL.push(sol);
  const ox=Math.sign(cx-x)*0+ (sw?0:3.6), oz=sw?3.6:0;
  VANS.push({x,z,y,g,sol,hx,hz,name:c[3],ox,oz,cx,cz});g.visible=false;
 });
})();
function setVans(on){VANS.forEach(v=>{v.g.visible=on;v.sol.hx=on?v.hx:0;v.sol.hz=on?v.hz:0})}
SOL.push(...ROCK_COLL);
const NADA=[],GS=rejilla(SOL,q=>[q.x-q.hx-.8,q.x+q.hx+.8,q.z-q.hz-.8,q.z+q.hz+.8]),GL=rejilla(LAND,q=>[q.x-q.hx,q.x+q.hx,q.z-q.hz,q.z+q.hz]),GT=rejilla(TREES.filter(t=>t[0]<1e4),t=>[t[0]-1,t[0]+1,t[1]-1,t[1]+1]);setVans(false);
function bld(o,y){for(const q of GS.get(kc(o.x,o.z))||NADA){const mg=q.nm?.02:.4;if(y>q.top-.2||y+1.7<q.bot||Math.abs(o.x-q.x)>q.hx+mg+.1||Math.abs(o.z-q.z)>q.hz+mg+.1)continue;const ox=o.x-q.x,oz=o.z-q.z,px=q.hx+mg-Math.abs(ox),pz=q.hz+mg-Math.abs(oz);if(px>0&&pz>0){if(px<pz){o.x+=Math.sign(ox||1)*px;o.vx=0}else{o.z+=Math.sign(oz||1)*pz;o.vz=0}}}}
function wallHit(x,y,z){for(const q of GS.get(kc(x,z))||NADA)if(Math.abs(x-q.x)<q.hx+.2&&Math.abs(z-q.z)<q.hz+.2&&y>q.bot-.2&&y<q.top+.2)return true;return false}
function rayWall(o,d,mx,ig){let best=mx;const oo=[o.x,o.y,o.z],dd=[d.x,d.y,d.z],ex=o.x+d.x*mx,ez=o.z+d.z*mx,seen=new Set();
 for(let i=Math.floor(Math.min(o.x,ex)/CE);i<=Math.floor(Math.max(o.x,ex)/CE);i++)for(let j=Math.floor(Math.min(o.z,ez)/CE);j<=Math.floor(Math.max(o.z,ez)/CE);j++)for(const q of GS.get(i*1000+j)||NADA){if(seen.has(q))continue;seen.add(q);if(ig&&q.soft)continue;const mn=[q.x-q.hx,q.bot,q.z-q.hz],ma=[q.x+q.hx,q.top,q.z+q.hz];let t0=0,t1=best,ok=true;for(let a_=0;a_<3;a_++){if(Math.abs(dd[a_])<1e-6){if(oo[a_]<mn[a_]||oo[a_]>ma[a_]){ok=false;break}}else{let a=(mn[a_]-oo[a_])/dd[a_],b=(ma[a_]-oo[a_])/dd[a_];if(a>b){const t=a;a=b;b=t}t0=Math.max(t0,a);t1=Math.min(t1,b);if(t0>t1){ok=false;break}}}if(ok&&t0>.001&&t0<best)best=t0}return best}
function inSolid(x,y,z){for(const q of GS.get(kc(x,z))||NADA)if(Math.abs(x-q.x)<q.hx&&Math.abs(z-q.z)<q.hz&&y>q.bot&&y<q.top)return true;return false}
function reachClear(x,y,z){const o=V(P.x,P.y+1.2,P.z),t=V(x,y,z).sub(o),L=t.length();return L<.01||rayWall(o,t.normalize(),L)>=L}
function chestClear(x,y,z){const o=V(P.x,P.y+1.2,P.z),t=V(x,y,z).sub(o),L=t.length();return L<.01||rayWall(o,t.normalize(),L,1)>=L}
function meleeClear(b){return reachClear(b.x,b.y+1.2,b.z)}
const mpc=$('mp'),mx=mpc.getContext('2d');let BIG=false,lastMapDrawAt=0;mpc.addEventListener('click',()=>{BIG=!BIG;drawMap(true)});
let MAPBG=null;
function bakeMap(){const S=600,cv=document.createElement('canvas');cv.width=cv.height=S;const x=cv.getContext('2d'),k_=S/(2*R*1.08),f=(a,b)=>[S/2+a*k_,S/2+b*k_],im=x.createImageData(S,S);
 for(let j=0;j<S;j++)for(let i=0;i<S;i++){const wx=(i-S/2)/k_,wz=(j-S/2)/k_,h=H(wx,wz),sh=Math.max(-45,Math.min(45,(h-H(wx-3,wz-3))*14)),c=h<-.2?[37,92,128]:h<1.4?[226,208,146]:h<7?[112,178,80]:h<14?[88,150,66]:h<30?[138,134,122]:[232,238,245];{let c2=c;if(XM.ok&&h>-.2){const dq=Math.hypot(wx-XM.x,wz-XM.z);if(dq<88+3*Math.sin(Math.atan2(wz-XM.z,wx-XM.x)*5))c2=[236,244,252]}const s2=c2===c?sh:0;im.data.set([c2[0]+s2,c2[1]+s2,c2[2]+s2,255],(j*S+i)*4)}}
 x.putImageData(im,0,0);x.strokeStyle='#d8c394';x.lineWidth=4;x.lineCap='round';ROADS.forEach(([a,b])=>{x.beginPath();x.moveTo(...f(...a));x.lineTo(...f(...b));x.stroke()});
 CITIES.forEach(([cx,cz,h])=>{x.fillStyle='#a6a9b2';x.fillRect(...f(cx-h,cz-h),2*h*k_,2*h*k_)});
 BL.forEach(b=>{x.fillStyle=b.mid?'#4d5366':'#b4614c';x.fillRect(...f(b.x-b.hx,b.z-b.hz),b.hx*2*k_,b.hz*2*k_)});
 x.textAlign='center';x.lineWidth=4;x.strokeStyle='#000c';x.font='900 15px system-ui';CITIES.forEach(([cx,cz,h,n],i)=>{const q=f(cx,cz-h-5);x.fillStyle=i?'#fff':'#ffd23f';x.strokeText(n,...q);x.fillText(n,...q)});if(XM.ok){const q=f(XM.x,XM.z-96);x.fillStyle='#bfe9ff';x.strokeText('❄ Zona nevada',...q);x.fillText('❄ Zona nevada',...q)}return cv}
createModeMapPreviews();
function drawMap(force=false){
 if(!started)return;
 const nowMs=performance.now();
 if(!force&&!BIG&&nowMs-lastMapDrawAt<65)return;
 lastMapDrawAt=nowMs;
 mpc.classList.toggle('big',BIG);const S=600,k_=S/(2*R*1.08),f=(x,z)=>[S/2+x*k_,S/2+z*k_];if(!MAPBG)MAPBG=bakeMap();mx.drawImage(MAPBG,0,0);
 if(!CITY.active){CH.forEach(c=>{if(!c.open||(c.reward&&!c.reward.resolved)){const q=f(c.x,c.z);mx.fillStyle=c.open?'#70e7ff':'#ffd84a';mx.fillRect(q[0]-2,q[1]-2,5,5)}})}
 if(!CITY.active||CITY.stormOn){const sc_=CITY.active?f(CITY.capX,CITY.capZ):[S/2,S/2];mx.strokeStyle='#d27aff';mx.lineWidth=4;mx.beginPath();mx.arc(sc_[0],sc_[1],SR*k_,0,Math.PI*2);mx.stroke()}
 if(CITY.active){const b0=f(CITY.capX-CITY.limit,CITY.capZ-CITY.limit);mx.strokeStyle='#67e8f9';mx.lineWidth=3;mx.strokeRect(b0[0],b0[1],CITY.limit*2*k_,CITY.limit*2*k_)}
 bots.forEach(c=>{if((!c.team||c.boss)&&!c.dead&&!c.air){const q=f(c.x,c.z);mx.fillStyle=c.boss?'#ff3b30':'#4ab6ff';mx.beginPath();mx.arc(q[0],q[1],c.boss?7:4,0,Math.PI*2);mx.fill()}});
 REMOTES.forEach(rp=>{if(!rp.dead&&!rp.bus&&isAllyRemote(rp)){const q=f(rp.x,rp.z);mx.fillStyle='#5cff8a';mx.beginPath();mx.arc(q[0],q[1],5,0,Math.PI*2);mx.fill()}});
 if(mode=='duo')VANS.forEach(v=>{const s=f(v.x,v.z);mx.save();mx.fillStyle='#0b3a52';mx.strokeStyle='#7ee8ff';mx.lineWidth=2.5;mx.beginPath();mx.arc(s[0],s[1],9,0,6.283);mx.fill();mx.stroke();mx.fillStyle='#bdf6ff';mx.font='bold 14px system-ui';mx.textAlign='center';mx.fillText('⟳',s[0],s[1]+5);mx.restore()});
 if(!CITY.active&&HMR.g&&!HMR.taken){const s=f(HMR.x,HMR.z);mx.save();mx.font='bold 20px system-ui';mx.textAlign='center';mx.lineWidth=4;mx.strokeStyle='#000';mx.strokeText('⚡',s[0],s[1]+7);mx.fillStyle='#7cd0ff';mx.fillText('⚡',s[0],s[1]+7);mx.restore()}
 if(!CITY.active&&SN.m&&!SN.m.dead){const s=f(SN.m.x,SN.m.z);mx.fillStyle='#ff2a2a';mx.strokeStyle='#fff';mx.lineWidth=2;mx.beginPath();mx.arc(s[0],s[1],7,0,6.283);mx.fill();mx.stroke()}
 if(!CITY.active){MINI.forEach(m=>{if(m.snow&&!m.dead){const s=f(m.x,m.z);mx.fillStyle='#ff7a6a';mx.beginPath();mx.arc(s[0],s[1],3,0,6.283);mx.fill()}});
 SDR.forEach(d=>{if(d.taken)return;const s=f(d.x,d.z),p=3.5+Math.sin(T*6)*1.2;mx.fillStyle=d.kind=='s'?'#3fe0ff':'#ffb020';mx.strokeStyle='#000';mx.lineWidth=1.5;mx.fillRect(s[0]-p,s[1]-p,p*2,p*2);mx.strokeRect(s[0]-p,s[1]-p,p*2,p*2)})}
 const q=f(P.x,P.z);mx.save();mx.translate(q[0],q[1]);mx.rotate(-P.yaw);mx.fillStyle='#fff';mx.strokeStyle='#15234c';mx.lineWidth=2;mx.beginPath();mx.moveTo(0,-11);mx.lineTo(8,9);mx.lineTo(0,5);mx.lineTo(-8,9);mx.closePath();mx.fill();mx.stroke();mx.restore();
 mx.fillStyle='#fff';mx.font='bold 14px system-ui';mx.fillText('N',S/2,18)}
// ---------- física ----------
// las balas ya no atraviesan colinas: avance por pasos y refinado binario contra la altura del terreno
function rayTerr(o,d,mx){const dl=Math.hypot(d.x,d.y,d.z)||1,dx=d.x/dl,dy=d.y/dl,dz=d.z/dl;if(o.y<H(o.x,o.z))return 0;const st=1.5;for(let t=st;t<=mx+st;t+=st){const u=Math.min(t,mx);if(o.y+dy*u<H(o.x+dx*u,o.z+dz*u)){let a=u-st,b=u;for(let k=0;k<7;k++){const m=(a+b)/2;if(o.y+dy*m<H(o.x+dx*m,o.z+dz*m))b=m;else a=m}return Math.max(0,a)}}return mx}
function rayTrees(o:THREE.Vector3,d:THREE.Vector3,mx:number,rad=0.85){
 const dl=Math.hypot(d.x,d.y,d.z)||1,dx=d.x/dl,dy=d.y/dl,dz=d.z/dl,hSq=dx*dx+dz*dz;
 if(hSq<1e-6)return mx;
 let best=mx;const ex=o.x+dx*mx,ez=o.z+dz*mx,seen=new Set();
 for(let i=Math.floor(Math.min(o.x,ex)/CE)-1;i<=Math.floor(Math.max(o.x,ex)/CE)+1;i++){
  for(let j=Math.floor(Math.min(o.z,ez)/CE)-1;j<=Math.floor(Math.max(o.z,ez)/CE)+1;j++){
   for(const tr of GT.get(i*1000+j)||NADA){
    if(tr[2]<=0||seen.has(tr))continue;seen.add(tr);
    const ox=tr[0]-o.x,oz=tr[1]-o.z,tDist=(ox*dx+oz*dz)/hSq;
    if(tDist<=0.1||tDist>=best)continue;
    const hx=o.x+dx*tDist-tr[0],hz=o.z+dz*tDist-tr[1];
    if(hx*hx+hz*hz>rad*rad)continue;
    const hy=o.y+dy*tDist,ty=H(tr[0],tr[1]);
    if(hy>=ty-0.4&&hy<=ty+6.8)best=tDist;
   }
  }
 }
 return best;
}
const _losRay=new THREE.Raycaster();
function rayBuilds(o:THREE.Vector3,d:THREE.Vector3,mx:number){
 if(!BUILD_MESHES.length)return mx;
 const dl=Math.hypot(d.x,d.y,d.z)||1;
 _losRay.far=mx;_losRay.set(o,dl===1?d:d.clone().divideScalar(dl));
 const hits=_losRay.intersectObjects(BUILD_MESHES,false);
 for(const h of hits){if(h.object.visible&&!h.object.userData?.build?.openDoor)return h.distance}
 return mx;
}
// partículas físicas (gravedad, rebote y rozamiento): polvo, astillas, chispas y salpicaduras
const PN=700,PTL=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.75,metalness:0.08,envMapIntensity:0.6}),PN),PS=[],PZ=new THREE.Matrix4().makeScale(0,0,0);PTL.frustumCulled=false;PTL.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
for(let i=0;i<PN;i++){PS.push({l:0});PTL.setMatrixAt(i,PZ);PTL.setColorAt(i,cq.set(0xffffff))}sc.add(PTL);let PI_=0,PACT=0;
function burst(p,n,col,spd,up,sz,life,grav=16){const c0=new THREE.Color(col);for(let j=0;j<n;j++){const i=PI_;PI_=(PI_+1)%PN;const q=PS[i],a=Math.random()*6.28,r=spd*(.3+Math.random()*.7);Object.assign(q,{l:life*(.6+Math.random()*.7),x:p.x,y:p.y,z:p.z,vx:Math.cos(a)*r,vz:Math.sin(a)*r,vy:up*(.4+Math.random()*.9),s:sz*(.6+Math.random()*.8),g:grav,r:Math.random()*6,w:rn(-9,9)});q.L=q.l;PTL.setColorAt(i,cq.copy(c0).offsetHSL(0,0,rn(-.07,.07)))}PTL.instanceColor.needsUpdate=true;PACT=1}
const _q=new THREE.Quaternion(),_e=new THREE.Euler(),_v=V(0,0,0),_s=V(1,1,1),_m=new THREE.Matrix4();
function stepParts(dt){if(!PACT)return;let any=0;for(let i=0;i<PN;i++){const q=PS[i];if(q.l<=0)continue;q.l-=dt;if(q.l<=0){PTL.setMatrixAt(i,PZ);continue}any=1;q.vy-=q.g*dt;const dr=Math.exp(-1.6*dt);q.vx*=dr;q.vz*=dr;q.x+=q.vx*dt;q.y+=q.vy*dt;q.z+=q.vz*dt;const gy=Math.max(-.2,G(q.x,q.z,q.y+.3))+q.s*.5;if(q.y<gy){q.y=gy;q.vy*=-.35;q.vx*=.55;q.vz*=.55;q.w*=.5}q.r+=q.w*dt;const k=Math.min(1,q.l/q.L*2.2)*q.s;_e.set(q.r,q.r*.7,0);_q.setFromEuler(_e);_v.set(q.x,q.y,q.z);_s.set(k,k,k);_m.compose(_v,_q,_s);PTL.setMatrixAt(i,_m)}PTL.instanceMatrix.needsUpdate=true;PACT=any}
function impact(e,t){if(t=='t'){const h=H(e.x,e.z);burst(e,7,h<-.1?0xdff6ff:h<1.5?0xe8d49a:Math.random()<.5?0x6a5236:0x4f9a2c,2.5,4.5,.09,.8)}else if(t=='w')burst(e,6,0xc8c2b8,2.5,3.5,.08,.7);else burst(e,6,0xc9a063,3,4,.1,.9)}
function landFx(v){const n=Math.min(18,Math.floor(-v/1.6));if(n<3)return;const p=V(P.x,P.y+.1,P.z);P.wet?burst(p,n+4,0xe4f6ff,3.5,6,.1,.7):burst(p,n,0xc9b48a,3.2,1.6,.13,.6,5)}
const bounceOut=t=>{const n=7.5625,d=2.75;return t<1/d?n*t*t:t<2/d?n*(t-=1.5/d)*t+.75:t<2.5/d?n*(t-=2.25/d)*t+.9375:n*(t-=2.625/d)*t+.984375};
function G(x,z,fy){let h=H(x,z);for(const q of GL.get(kc(x,z))||NADA)if(Math.abs(x-q.x)<q.hx&&Math.abs(z-q.z)<q.hz&&q.top<=fy+q.st&&q.top>h)h=q.top;for(const b of builds){if(b.t=='w'||b.t=='e_hole')continue;const u=(x-b.x)*b.dx+(z-b.z)*b.dz,v=-(x-b.x)*b.dz+(z-b.z)*b.dx;if(Math.abs(u)>2||Math.abs(v)>2)continue;let top=b.y;if(b.t=='f')top=b.y;else if(b.t=='r')top=b.y+3*(u+2)/4;else if(b.t=='c'){const rd=Math.max(Math.abs(x-b.x),Math.abs(z-b.z));top=b.y+Math.max(0,(1-rd/2)*2.2)}if(top<=fy+.95&&top>h)h=top}return h}
function walls(o,y){for(const b of builds){if(b.t!='w'||b.openDoor)continue;const hx=b.dx?.2:2,hz=b.dx?2:.2;if(y>b.y+2.8||y+1.7<b.y)continue;const ox=o.x-b.x,oz=o.z-b.z,px=hx+.4-Math.abs(ox),pz=hz+.4-Math.abs(oz);if(px>0&&pz>0){if(px<pz){o.x+=Math.sign(ox||1)*px;o.vx=0}else{o.z+=Math.sign(oz||1)*pz;o.vz=0}}}}
function trees(o){for(const t of GT.get(kc(o.x,o.z))||NADA){if(t[2]<=0)continue;const dx=o.x-t[0],dz=o.z-t[1],d=Math.hypot(dx,dz);if(d<.9&&d>0){o.x=t[0]+dx/d*.9;o.z=t[1]+dz/d*.9}}}
function destroyTreeAt(idx:number,withFx=true){
 const tr=TREES[idx];if(!tr||tr[2]<=0)return;
 tr[2]=0;
 if(idx<NT){layers.forEach(L=>{L.m.setMatrixAt(idx,Z0);L.m.instanceMatrix.needsUpdate=true})}
 else{const ri=idx-NT;if(ri>=0&&ri<NR){rtr.setMatrixAt(ri,Z0);rtr.instanceMatrix.needsUpdate=true;rlf.setMatrixAt(ri,Z0);rlf.instanceMatrix.needsUpdate=true}}
 if(withFx){const ty=H(tr[0],tr[1]);burst(V(tr[0],ty+2.2,tr[1]),12,0x7a5232,3.5,4,.14,1);burst(V(tr[0],ty+4.2,tr[1]),12,0x4fa03a,3,2,.16,1.2,4)}
}
// ---------- botín ----------
const HAVE=[0,0,0],LOOT=[],LN=['Rifle','Escopeta','Pistola','Francotirador','Subfusil','Venda (+25 ❤)','Poción de escudo (+25 🛡)'],RC=[0xb0b4bc,0x4cd04c];
const RARITIES=[['Común','#aeb4bf',1,1,1],['Poco común','#42d65b',1.08,1.05,1.04],['Raro','#45a7ff',1.17,1.12,1.08],['Épico','#bd65ff',1.28,1.2,1.14],['Legendario','#ff9d32',1.4,1.3,1.2],['Exótico','#55e8e8',1.48,1.38,1.28],['Mítico','#ffe34a',1.6,1.5,1.38]];
const weaponCopies=[];let activeRarity=0;
function rollRarity(){const r=Math.random();return r<.38?0:r<.59?1:r<.76?2:r<.88?3:r<.95?4:5}
function rarityColor(r){return RARITIES[r][1]}
function renderArsenal(){const el=$('arsenalList');if(!el)return;el.innerHTML=weaponCopies.length?weaponCopies.map((o,i)=>`<div class="weaponRow"><span><b>${W[o.type].n}</b><br><small class="rarity" style="color:${rarityColor(o.rarity)}">${RARITIES[o.rarity][0]}</small></span><span>Daño ${Math.round(W[o.type].dmg*RARITIES[o.rarity][2])} · x${o.count}</span></div>`).join(''):'<p class="muted">Aún no tienes armas. Encuentra botín o abre cofres.</p>'}

const BM_CACHE=new Map<string,THREE.MeshBasicMaterial>();
const bmCol=(col:number,op=0.3)=>{const k_=col+'_'+op;let m=BM_CACHE.get(k_);if(!m){m=new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:op,depthWrite:false});BM_CACHE.set(k_,m)}return m};
const RING_GEO=new THREE.TorusGeometry(.68,.045,6,24);
const HM_BOLT_GEO=new THREE.CylinderGeometry(.18,.5,70,6);
const HM_BOLT_MAT=new THREE.MeshBasicMaterial({color:0xcfeaff});
function mkLoot(x,z,t,y,rr,qty,lootId){if(t==9){HMR.x=x;HMR.z=z;HMR.y=y===undefined?H(x,z):y;HMR.taken=0;if(HMR.g){HMR.g.visible=true;HMR.g.position.set(x,HMR.y,z)}return}const h=y===undefined?H(x,z):y;if(y===undefined&&(h<1.8||h>9||BL.some(q=>Math.abs(x-q.x)<q.hx+1&&Math.abs(z-q.z)<q.hz+1)))return;const id=lootId||('init_'+LOOT.length);const isG=isGunType(t),rarity=isG?(rr??rollRarity()):0,col=isG?parseInt(rarityColor(rarity).slice(1),16):(Math.random()<.65?0xb0b4bc:0x4cd04c),g=new THREE.Group();let m;if(isG){m=makeGun(gunVisualIdx(t),col);m.scale.setScalar(1.6);m.rotation.y=Math.PI/2}else{m=t===5?makeVenda():makePocion();m.scale.setScalar(1.15)}m.position.y=.9;g.add(m);const bm=new THREE.Mesh(BG,bmCol(col,.3));bm.position.y=3;g.add(bm);g.position.set(x,h,z);sc.add(g);LOOT.push({id,g,m,x,z,y:h,t,rarity,qty,taken:0})}
function dropWorldLoot(x,z,t,y,rr,qty){const id='drop_'+net.socketId+'_'+(++lootSeq);mkLoot(x,z,t,y,rr,qty,id);if(activeMatch&&t!==9){const item=LOOT[LOOT.length-1];if(item)net.dropLoot({id,x,y:item.y,z,t,a:qty||1,r:rr||0})}}
withMapSeed(20260405,()=>{
towns.forEach(([cx,cz])=>{for(let i=0;i<16;i++){const a=Math.random()*6.28,r=8+Math.random()*34;mkLoot(cx+Math.cos(a)*r,cz+Math.sin(a)*r,Math.random()<.6?Math.floor(Math.random()*NW):NW+Math.floor(Math.random()*2))}});
for(let i=0;i<60;i++)mkLoot((Math.random()-.5)*2*(R-50),(Math.random()-.5)*2*(R-50),Math.random()<.5?Math.floor(Math.random()*NW):NW+Math.floor(Math.random()*2));
IND.forEach(([x,z,w,d,b])=>{const n=Math.random()<.7?1:0;for(let i=0;i<n;i++){let lx=0,lz=0;for(let t=0;t<14;t++){lx=x+(Math.random()-.5)*(w-2.4);lz=z+(Math.random()-.5)*(d-2.4);if(m_free(lx,lz,b))break}mkLoot(lx,lz,Math.random()<.7?Math.floor(Math.random()*NW):NW+Math.floor(Math.random()*2),b)}});
});
function giveGun(t,r=0){const found=weaponCopies.find(o=>o.type===t&&o.rarity===r);if(found)found.count++;else weaponCopies.push({type:t,rarity:r,count:1});renderArsenal();
 let i=SLOT.indexOf(null);
 if(i<0){i=tool>0?tool-1:0;const o=SLOT[i];dropWorldLoot(P.x+1.6,P.z+1.6,o.t,P.gh,o.r,isHealType(o.t)?o.a:undefined)}
 SLOT[i]={t,r,a:W[t].mag};
 if(!buildMode&&(tool==0||tool-1==i)){tool=i+1;P.rl=0;showGun(P.c,t)}}
function actuallyTakeLoot(l){if(isGunType(l.t)){l.taken=1;l.g.visible=false;giveGun(l.t,l.rarity||0);toast(`Recogiste ${W[l.t]?.n||LN[l.t]} · ${RARITIES[l.rarity||0][0]}`);return}
 const n=l.qty||1,left=giveHeal(l.t,n);if(left==n){const i=tool>0?tool-1:0,o=SLOT[i];if(o)dropWorldLoot(P.x+1.6,P.z+1.6,o.t,P.gh,o.r,isHealType(o.t)?o.a:undefined);const mx=HEAL[l.t].max,k_=Math.min(n,mx);SLOT[i]={t:l.t,r:0,a:k_};if(k_<n)l.qty=n-k_;else{l.taken=1;l.g.visible=false}if(!buildMode&&(tool==0||tool-1==i)){tool=i+1;P.rl=0;showGun(P.c,curT())}toast('Cambiado por '+LN[l.t]);return}if(left)l.qty=left;else{l.taken=1;l.g.visible=false}toast('Guardado: '+LN[l.t]+' · selecciónalo y mantén el clic para usarlo')}
function takeLoot(l){if(!l||l.taken||l._claiming)return;if(activeMatch&&l.id){l._claiming=true;net.pickupLoot(l.id).then(res=>{l._claiming=false;if(res.ok)actuallyTakeLoot(l);else{l.taken=1;l.g.visible=false}});return}actuallyTakeLoot(l)}
function chestDropSpot(c,dist,angOff){
 const baseAng=(c.g?.rotation?.y||0)+angOff;
 for(const a of [baseAng,c.g?.rotation?.y||0,baseAng+Math.PI,baseAng+Math.PI/2,baseAng-Math.PI/2]){
  const tx=c.x+Math.sin(a)*dist,tz=c.z+Math.cos(a)*dist;
  if(!wallHit(tx,c.y+.6,tz)&&H(tx,tz)>-.35)return[tx,tz];
 }
 return[c.x,c.z];
}
function actuallyOpenChest(c,isLocal=true){
 if(!c||c.open)return;
 c.open=1;c.bm.visible=false;
 burst(V(c.x,c.y+.8,c.z),22,0xffd84a,3.8,6.5,.1,1.25,12);
 if(!isLocal){c.reward={type:0,rarity:0,resolved:true};return}
 stat('chests');matchChests++;if(matchChests>=3)ach.unlock('chest_hunter');
 const type=Math.floor(Math.random()*NW),rarity=rollRarity();
 c.reward={type,rarity,resolved:true};
 P.wood+=30;P.stone+=20;P.metal+=15;
 const [wx,wz]=chestDropSpot(c,1.35,0);
 dropWorldLoot(wx,wz,type,c.y,rarity,1);
 const [hx1,hz1]=chestDropSpot(c,1.5,-.7);
 dropWorldLoot(hx1,hz1,5,c.y,0,2);
 const [hx2,hz2]=chestDropSpot(c,1.5,.7);
 dropWorldLoot(hx2,hz2,6,c.y,0,1);
 note(587,.09);setTimeout(()=>note(880,.15),75);
 toast(`Cofre abierto: soltó ${LN[type]} (${RARITIES[rarity][0]}), escudo, vendas y materiales`);
}
function openChest(c){if(!c||c.open||c._claiming)return;if(activeMatch){const idx=CH.indexOf(c);if(idx<0)return;c._claiming=true;net.openChest(idx).then(res=>{c._claiming=false;if(res.ok)actuallyOpenChest(c,true);else actuallyOpenChest(c,false)});return}actuallyOpenChest(c,true)}
function resolveChest(c,take){if(!c?.reward||c.reward.resolved)return;c.reward.resolved=true;if(c.rewardMesh){c.g.remove(c.rewardMesh);c.rewardMesh=null}if(c.rewardRing){c.g.remove(c.rewardRing);c.rewardRing=null}if(take){const{type,rarity}=c.reward;giveGun(type,rarity);toast(`Recogiste ${LN[type]} · ${RARITIES[rarity][0]} · ${weaponCopies.find(o=>o.type===type&&o.rarity===rarity)?.count||1} copia(s)`)}else toast(`Dejaste ${LN[c.reward.type]} en el cofre.`)}
// ===== MARTILLO DE THOR (máquina de estados: Idle, MeleeCombo, AirSlam, ChargingLightning, Flying) =====
const HM={cd:0,combo:0,comboT:0,slamCd:0,slam:0,charge:0,lcd:0,fly:0,flyCd:0,ready:0,th:null,thCd:0,msgT:0,ring:null,hud:null,hudT:'',wasAim:false,
 CFG:{combo:[24,28,42],arc:.35,reach:5.2,slamDmg:75,slamR:9,slamCd:7,lightDmg:60,lightR:7.5,lightCd:16,flyT:3.2,flyCd:10,flySpeed:26,throwDmg:61,throwCd:3}};
const isHm=()=>{const s=cur();return !!s&&s.t==9&&!buildMode};
function hmFoes(fn){bots.forEach(b=>{if(!b.dead&&!b.air&&b.hp>0&&(b.team||b.boss)&&!b.ride)fn(b,'b')});MINI.forEach(m=>{if(!m.dead&&m.hp>0)fn(m,'m')});if(SN.m&&!SN.m.dead&&SN.m.hp>0)fn(SN.m,'s')}
function hmDmg(b,k,dmg,ox,oz){dmg=Math.round(dmg);ach.unlock('first_hit');if(k=='b'){const d=Math.hypot(b.x-ox,b.z-oz)||1;aoeHit(b,dmg,0,1,ox,oz,d);if(!b.boss&&b.hp<=0&&!b.rw){b.rw=1;P.coins+=5;P.earn+=5;coinsUpd();onKill();killFx(b,'Martillo')}}else{b.hp-=dmg;dmgNum(V(b.x,b.y+(k=='s'?6:1),b.z),dmg,'gold');hitFx(0,b.hp<=0,0)}}
function hmBuilds(x,z,r){for(let i=builds.length-1;i>=0;i--){const b=builds[i];if(Math.hypot(b.x-x,b.z-z)<r){if(b.netId&&activeMatch)net.damageBuild(b.netId,200);if(b.netId)REMOTE_BUILDS.delete(b.netId);sc.remove(b.mesh);const bmIdx=BUILD_MESHES.indexOf(b.mesh);if(bmIdx>=0)BUILD_MESHES.splice(bmIdx,1);builds.splice(i,1);burst(V(b.x,b.y+1,b.z),8,0xc9a063,3,3,.12,.7,10)}}}
function hmPrimary(){if(DRV||P.down||HM.th||HM.fly)return;const C=HM.CFG;
 if(!P.g){if(HM.slamCd<=0&&!HM.slam){const f=dirs().f;P.vy=-30;P.vx=f.x*14;P.vz=f.z*14;HM.slam=1;HM.slamCd=C.slamCd;beep(120,.25);burst(V(P.x,P.y,P.z),14,0x66ccff,5,2,.15,.5,2)}return}
 if(HM.cd>0)return;HM.cd=.5;P.sw=.46;P.cd=.3;HM.combo=HM.comboT>0?(HM.combo+1)%3:0;HM.comboT=1.3;const dmg=C.combo[HM.combo],cb=HM.combo,fx=-Math.sin(P.yaw),fz=-Math.cos(P.yaw);
 setTimeout(()=>{if(over||paused)return;hmFoes((b,k)=>{const dx=b.x-P.x,dz=b.z-P.z,d=Math.hypot(dx,dz);if(d>C.reach||d<.01||Math.abs(b.y-P.y)>3||(dx*fx+dz*fz)/d<C.arc)return;hmDmg(b,k,dmg,P.x,P.z)});
  const q=V(P.x+fx*2.6,P.y+1.2,P.z+fz*2.6);burst(q,14,0x66ccff,5,3,.12,.35,4);burst(q,6,0xffffff,3,2,.1,.3,4);beep(170+cb*45,.08);if(cb==2)thunder(60)},200)}
function hmStrike(){const C=HM.CFG,f=dirs().f,cx=P.x+f.x*14,cz=P.z+f.z*14;HM.lcd=C.lightCd;
 for(let i=0;i<6;i++)setTimeout(()=>{if(over)return;const a=Math.random()*6.28,r=Math.random()*C.lightR*.8,x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r,y=Math.max(H(x,z),-.3),g=new THREE.Mesh(HM_BOLT_GEO,HM_BOLT_MAT);g.position.set(x,y+35,z);sc.add(g);setTimeout(()=>{sc.remove(g)},170);burst(V(x,y+.3,z),14,0x8fd0ff,6,5,.2,.5,8);burst(V(x,y+.3,z),6,0xffffff,3,3,.12,.4,8);thunder(Math.hypot(x-P.x,z-P.z))},i*130);
 setTimeout(()=>{if(over)return;hmFoes((b,k)=>{if(Math.hypot(b.x-cx,b.z-cz)<C.lightR)hmDmg(b,k,C.lightDmg,cx,cz)});hmBuilds(cx,cz,C.lightR)},450)}
function hmThrow(){const f=dirs().f,m=makeGun(5,0xffffff,7);m.scale.setScalar(1.7);sc.add(m);HM.th={m,x:P.x,y:P.y+1.4,z:P.z,dx:f.x,dy:f.y*.3,dz:f.z,t:0,hit:new Set(),back:0};HM.thCd=HM.CFG.throwCd;showGun(P.c,99);beep(260,.1)}
function hmTake(){let i=SLOT.indexOf(null);if(i<0){i=tool>0?tool-1:0;const o=SLOT[i];dropWorldLoot(P.x+1.6,P.z+1.6,o.t,P.gh,o.r,isHealType(o.t)?o.a:undefined)}SLOT[i]={t:9,r:0,a:1};HMR.taken=1;HMR.g.visible=false;tool=i+1;P.rl=0;buildMode=false;showGun(P.c,curT());burst(V(P.x,P.y+1,P.z),30,0x66ccff,6,5,.2,.8,6);beep(600,.2);thunder(20);toast('⚡ ¡Tienes el Martillo de Thor! Clic: golpe · Aire+clic: impacto · Clic dcho (mantener): rayos · 2×Espacio: vuelo · R: lanzar')}
function hmFly(dt){if(!HM.fly)return;if(!isHm()||DRV||P.down||HM.th){HM.fly=0;return}HM.fly-=dt;const f=dirs().f,sp=(k.KeyW?1:.6)*HM.CFG.flySpeed;P.vx=f.x*sp;P.vz=f.z*sp;P.vy=Math.max(-1,f.y*22+4)+25*dt+(k.Space?6:0);P.g=false;if(HM.fly<=0){HM.fly=0;HM.flyCd=HM.CFG.flyCd;P.vy=Math.max(P.vy,-6);toast('Vuelo agotado')}}
addEventListener('keydown',e=>{if(e.repeat||!started||over||paused||!isHm()||DRV)return;
 if(e.code=='Space'){if(P.g||P.coy>0){HM.ready=1;return}if(!HM.fly&&HM.flyCd<=0&&(HM.ready||P.y-P.gh>1.5)){HM.fly=HM.CFG.flyT;HM.ready=0;beep(500,.15);burst(V(P.x,P.y+.5,P.z),20,0x66ccff,6,3,.15,.6,2);toast('⚡ ¡Vuelo del trueno!')}}
 else if(e.code=='KeyR'&&!HM.th&&HM.thCd<=0)hmThrow()});
function hmTick(dt){HM.cd-=dt;HM.comboT-=dt;HM.slamCd-=dt;HM.lcd-=dt;HM.flyCd-=dt;HM.thCd-=dt;HM.msgT-=dt;
 if(HMR.g&&!HMR.taken){const d=Math.hypot(HMR.x-P.x,HMR.z-P.z);HMR.g.visible=d<220;if(HMR.g.visible){HMR.m.rotation.y+=dt*1.2;HMR.m.position.y=1.5+Math.sin(T*2)*.2}if(started&&d<3.6&&Math.abs(P.y-HMR.y)<3&&HM.msgT<=0){HM.msgT=3;toast('🔨 Martillo de Thor — pulsa E para cogerlo')}}
 if(HM.slam&&P.g){HM.slam=0;const C=HM.CFG;hmFoes((b,k)=>{const d=Math.hypot(b.x-P.x,b.z-P.z);if(d<C.slamR&&Math.abs(b.y-P.y)<6){hmDmg(b,k,C.slamDmg*(1-d/C.slamR*.4),P.x,P.z);b.vy=10}});hmBuilds(P.x,P.z,C.slamR);const q=V(P.x,P.y+.3,P.z);burst(q,50,0xcfe8ff,10,8,.3,.9,10);burst(q,24,0x66ccff,7,6,.2,.7,10);beep(70,.4);thunder(30)}
 const on=isHm(),chg=on&&aiming&&HM.lcd<=0&&!HM.th&&P.g;
 if(chg){HM.charge+=dt;if(!HM.ring){HM.ring=new THREE.Mesh(new THREE.RingGeometry(6.2,7.6,40).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0x66ccff,transparent:true,opacity:.7,side:THREE.DoubleSide,depthWrite:false}));sc.add(HM.ring)}const f=dirs().f,x=P.x+f.x*14,z=P.z+f.z*14;HM.ring.visible=true;HM.ring.position.set(x,Math.max(H(x,z),-.3)+.25,z);HM.ring.scale.setScalar(.9+.1*Math.sin(T*14));HM.ring.material.opacity=HM.charge>=.5?.85:.4}
 else{if(HM.ring)HM.ring.visible=false;if(HM.wasAim&&!aiming&&HM.charge>=.5&&on&&HM.lcd<=0)hmStrike();HM.charge=0}
 HM.wasAim=aiming&&on;
 const t=HM.th;if(t){t.t+=dt;if(t.t<.75){t.x+=t.dx*30*dt;t.y+=t.dy*30*dt;t.z+=t.dz*30*dt}else{if(!t.back){t.back=1;t.hit.clear()}const tx=P.x-t.x,ty=P.y+1.3-t.y,tz=P.z-t.z,dd=Math.hypot(tx,ty,tz)||1;t.x+=tx/dd*36*dt;t.y+=ty/dd*36*dt;t.z+=tz/dd*36*dt;if(dd<1.6||t.t>1.8){sc.remove(t.m);HM.th=null;showGun(P.c,curT())}}
  if(HM.th){t.m.position.set(t.x,t.y,t.z);t.m.rotation.x+=dt*18;burst(V(t.x,t.y,t.z),1,0x66ccff,1,1,.1,.2,0);hmFoes((b,k)=>{if(t.hit.has(b))return;if(Math.hypot(b.x-t.x,b.z-t.z)<2.6&&Math.abs(b.y+1-t.y)<3.2){t.hit.add(b);hmDmg(b,k,HM.CFG.throwDmg,t.x,t.z)}})}}
 if(!HM.hud){HM.hud=document.createElement('div');HM.hud.style.cssText='position:fixed;left:50%;bottom:178px;transform:translateX(-50%);z-index:6;pointer-events:none;font:800 13px system-ui,sans-serif;color:#fff;text-shadow:0 0 3px #000,0 0 3px #000;display:none;text-align:center;line-height:1.5';document.body.appendChild(HM.hud)}
 const cdt=v=>v>0?Math.ceil(v)+'s':'✔',txt=on&&started&&!over?`🔨 <b>Martillo de Thor</b><br>💥 Impacto (aire+clic) ${cdt(HM.slamCd)} · ⚡ Rayos (clic dcho) ${cdt(HM.lcd)} · 🕊 Vuelo (2×Espacio) ${HM.fly>0?HM.fly.toFixed(1)+'s':cdt(HM.flyCd)} · 🪃 Lanzar (R) ${cdt(HM.thCd)}`:'';
 if(txt!==HM.hudT){HM.hudT=txt;HM.hud.innerHTML=txt;HM.hud.style.display=txt?'block':'none'}}
function swing(){if(P.cd>0||DRV||P.down||P.spec)return;P.cd=.5;P.sw=.46;setTimeout(golpe,230)}
function golpe(){if(over||paused||tool!=0||buildMode)return;beep(220,.05);if(!TRIAD.active){const tri=TREES.findIndex(t=>t[2]>0&&Math.hypot(t[0]-P.x,t[1]-P.z)<3.5&&Math.abs(P.y-H(t[0],t[1]))<3);if(tri>=0){const tr=TREES[tri];P.wood+=15;stat('trees');hitFx(0,0,0);tr[2]-=20;const q=V(tr[0],H(tr[0],tr[1])+1.4,tr[1]);burst(q,6,0x7a5232,2.5,3,.1,.8);burst(q.clone().setY(q.y+3),6,0x6fbf3a,2,1,.12,1.1,4);if(tr[2]<=0){destroyTreeAt(tri,true);net.destroyTree(tri);ach.unlock('lumberjack')}return}}
 if(!TRIAD.active){const rk=ROCK_COLL.find(r=>Math.hypot(r.x-P.x,r.z-P.z)<Math.max(r.hx,r.hz)+2.4&&Math.abs(P.y-r.bot)<3.5);if(rk){P.stone+=15;hitFx(0,0,0);burst(V(rk.x,rk.top+.2,rk.z),6,0x8b929a,2.6,3,.1,.7);return}}
 {const vh=VEH.find(v=>!v.dead&&Math.hypot(v.x-P.x,v.z-P.z)<4.2&&Math.abs(v.y-P.y)<3.2);if(vh){P.metal+=10;hitFx(0,0,0);burst(V(vh.x,vh.y+.8,vh.z),6,0xb6d0ff,3,3,.08,.5);return}}
 REMOTES.forEach(rp=>{if(rp.dead||isAllyRemote(rp))return;if(Math.hypot(rp.x-P.x,rp.z-P.z)<3&&Math.abs(rp.y-P.y)<2.5){net.sendHit(rp.id,20,false,'Pico',rp.x,rp.y+1.2,rp.z)}});
 bots.forEach(b=>{if(b.team&&!b.dead&&!b.air&&Math.hypot(b.x-P.x,b.z-P.z)<3&&Math.abs(b.y-P.y)<2.5&&meleeClear(b)){ach.unlock('first_hit');if(activeMatch&&!isMatchHost&&!b.boss&&b.idx>=0){dmgNum(V(b.x,b.y+1.5,b.z),20,'white');hitFx(0,b.hp-20<=0,0);net.sendBotHit(b.idx,20,false,'Pico',b.x,b.y+1.2,b.z);return}b.hp-=20;dmgNum(V(b.x,b.y+1.5,b.z),20,'white');hitFx(0,b.hp<=0,0);if(b.hp<=0&&!b.rw){b.rw=1;P.coins+=5;P.earn+=5;coinsUpd();onKill();killFx(b,'Pico');if(TRIAD.active)triadOnBotKill({isP:true},b.name,'Pico');else if(CITY.active)CITY.kills++}b.vx+=(b.x-P.x)*2;b.vz+=(b.z-P.z)*2}});MINI.forEach(m=>{if(!m.dead&&Math.hypot(m.x-P.x,m.z-P.z)<3&&Math.abs(m.y-P.y)<2.5){ach.unlock('first_hit');m.hp-=20;dmgNum(V(m.x,m.y+1,m.z),20,'white');hitFx(0,m.hp<=0,0)}})}
// ---------- pausa, gestos, cuerpos ----------
let paused=false,wheelOpen=false,invOpen=false,editOpen=false,vo=0,EMT=0;const EMO={id:-1,t:0};
let EYV=0;
// Poses de los gestos: movimiento suave (senos con desfases), cadera que gira, cabeza que acompaña y rebote por escala (los pies no se despegan del suelo salvo en los saltos)
function emoPose(c,id,t){const s=Math.sin,co=Math.cos,PI=Math.PI,mx=Math.max;c.gp.visible=false;
 c.aL.rotation.set(0,0,0);c.aR.rotation.set(0,0,0);c.lL.rotation.set(0,0,0);c.lR.rotation.set(0,0,0);c.g.rotation.z=0;
 let b=0,ey=0,dip=0,hx=0,hy=0,hz=0;
 if(id==0){const B=t*12.57,S=B/2;
  dip=(.5-.5*co(B))*.07;ey=s(S)*.4;c.g.rotation.z=s(S)*.06;hx=.14*s(B-.5);hy=-s(S)*.25;hz=s(S)*.06;
  c.aL.rotation.set(.95+.5*s(S+PI),0,-.28-.1*s(B));c.aR.rotation.set(.95+.5*s(S),0,.28+.1*s(B));
  c.lL.rotation.set(.3*s(S),0,-.07);c.lR.rotation.set(-.3*s(S),0,.07)}
 else if(id==1){const q=s(t*11);
  dip=(.5-.5*co(t*22))*.06;ey=-q*.35;c.g.rotation.z=q*.1;hx=.1;hy=q*.3;hz=-q*.1;
  c.aL.rotation.set(.25+.5*q,0,.6+.8*q);c.aR.rotation.set(.25-.5*q,0,-.6+.8*q);
  c.lL.rotation.set(0,0,-.1-.12*q);c.lR.rotation.set(0,0,.1-.12*q)}
 else if(id==2){const S=t*7,q=s(S);
  dip=(.5-.5*co(S*2))*.05;ey=q*.3;c.g.rotation.z=q*.07;hx=-.05;hy=q*.35;hz=q*.12;
  c.aR.rotation.set(PI*.93,0,-.15+s(t*14)*.07);c.aL.rotation.set(PI*.5,0,.35);
  c.lL.rotation.set(mx(0,q)*.45,0,-.08);c.lR.rotation.set(mx(0,-q)*.45,0,.08)}
 else if(id==3){const S=t*8,q=s(S);
  dip=.06+.04*(.5-.5*co(S*2));ey=q*.35;c.g.rotation.z=q*.05;hx=.1;hy=q*.3;
  c.aL.rotation.set(.15,0,-(1.15+.75*q));c.aR.rotation.set(.15,0,1.15-.75*q);
  c.lL.rotation.set(0,0,-(.28+.22*mx(0,q)));c.lR.rotation.set(0,0,.28+.22*mx(0,-q))}
 else{const B=t*10.5,hop=Math.abs(s(B*.5));
  b=hop*.32;dip=(1-hop)*.05;ey=s(t*1.8)*.9;c.g.rotation.z=s(B*.5)*.05;hx=-.12;hz=s(B*.5)*.1;
  c.aL.rotation.set(.2,0,-(2.55+.35*s(B)));c.aR.rotation.set(.2,0,2.55+.35*s(B+PI));
  c.lL.rotation.set(.5*hop,0,-.12-.1*hop);c.lR.rotation.set(-.2*hop,0,.12+.1*hop)}
 if(c.hd)c.hd.rotation.set(hx,hy,hz);
 c.g.scale.y*=1-dip;EYV=ey;return b}
function applyEmote(c){if(EMO.id<0){P.eb=0;EYV=0;c.gp.visible=true;c.g.rotation.z=0;c.lL.rotation.z=c.lR.rotation.z=0;if(c.hd)c.hd.rotation.set(0,0,0);return}P.eb=emoPose(c,EMO.id,EMO.t)}
const EMS=[[262,330,392,330,294,370,440,370],[392,392,523,392,440,440,587,440],[220,0,220,262,0,262,196,0],[330,392,330,262,330,392,440,392],[523,659,784,659,523,659,784,1046]];
function note(f,d){if(!sfxEnabled)return;try{const AudioCtx=window.AudioContext||(window as any).webkitAudioContext;AC=AC||new AudioCtx();const o=AC.createOscillator(),g=AC.createGain();o.frequency.value=f;o.type='triangle';g.gain.setValueAtTime(.05,AC.currentTime);g.gain.exponentialRampToValueAtTime(.001,AC.currentTime+d);o.connect(g);g.connect(AC.destination);o.onended=()=>{try{o.disconnect();g.disconnect()}catch(e){}};o.start();o.stop(AC.currentTime+d)}catch(e){}}
// ================= v2: SONIDO, MÚSICA DE SALA, MISIONES Y MAPA DE LA SALA =================
const MRA=window.MR_AUDIO||{};
// los audios incrustados se convierten a Blob (los data: grandes fallan en algunos navegadores)
for(const k in MRA){const v=MRA[k];if(typeof v=='string'&&v.startsWith('data:')){try{const b=atob(v.slice(v.indexOf(',')+1)),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);MRA[k]=URL.createObjectURL(new Blob([u],{type:'audio/mpeg'}))}catch(e){MRA[k]=null}}}
// --- sonido de los bailes: archivo propio (MR_AUDIO.emoteN o sounds/nombre.mp3); si falta, suena la melodía sintetizada
const EMA=['default','floss','takethel','griddy','victoria'].map((n,i)=>MRA['emote'+i]||'sounds/'+n+'.mp3'),EAU=[],EBAD=[];let EAC=null;
function emoSynth(id){if(EMT)return;let n=0;const S=EMS[id]||EMS[0];EMT=setInterval(()=>{const f=S[n++%8];if(f)note(f,.2)},230)}
function emoteSound(id){const src=EMA[id];if(!src||EBAD[id]){emoSynth(id);return}
 EAU.forEach(x=>{if(x){x.onerror=null;x.pause()}});
 const a=new Audio(src);EAU[id]=a;a.loop=true;a.volume=.85;
 const bad=()=>{if(EBAD[id])return;EBAD[id]=1;if(EMO.id==id){EAC=null;emoSynth(id)}};
 a.onerror=bad;EAC=a;a.play().catch(e=>{if(e&&e.name!=='NotAllowedError'&&e.name!=='AbortError')bad()})}
// --- música de persecución contra Lula (archivo propio; si no hay ninguno, se sintetiza una)
const CHASE=[MRA.chase,'sounds/persecucion.mp3','sounds/batalla.mp3'].filter(Boolean);let CHa=null,CHi=0,CHs=0;
function chaseSynth(){if(CHs)return;let n=0;const L=[110,110,165,110,131,131,196,131,98,98,147,98,123,123,185,123];CHs=setInterval(()=>{const f=L[n++%16];note(f,.15);if(n%2)note(f*2,.07)},165)}
function chasePlay(){if(CHi>=CHASE.length){chaseSynth();return}const a=new Audio(CHASE[CHi]);a.loop=true;a.volume=.6;CHa=a;let bad=false;
 const fail=()=>{if(bad||CHa!==a)return;bad=true;CHi++;chasePlay()};a.onerror=fail;a.play().catch(e=>{if(e&&e.name!=='NotAllowedError'&&e.name!=='AbortError')fail()})}
function chaseStart(){chaseStop();CHi=0;chasePlay()}
function chaseStop(){if(CHa){CHa.onerror=null;CHa.pause();CHa=null}clearInterval(CHs);CHs=0}
function chasePause(p){if(!bossOn)return;if(p){if(CHa)CHa.pause();clearInterval(CHs);CHs=0}else{if(CHa)CHa.play().catch(()=>{});else if(CHi>=CHASE.length)chaseSynth()}}
// --- música de la sala (se elige en la Taquilla > MÚSICA)
const MUSIC=[{id:'none',n:'Sin música',s:'Silencio en la sala',src:null},
 {id:'fortnite',n:'Lobby clásico',s:'Música de sala',src:MRA.fortnite},
 {id:'jiggy',n:'Gettin’ Jiggy Wit It',s:'Will Smith',src:MRA.jiggy}].concat(EM.slice(0,4).map((e,i)=>({id:'e'+i,n:e.n,s:'Música de baile',src:EMA[i]}))).filter(m=>m.id=='none'||m.src);
const LM={a:null,src:null,id:'fortnite',vol:.5,game:false,wait:false};
const escH=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let SAVED_MUSIC=null;
try{const v=localStorage.getItem('mr_music');SAVED_MUSIC=v;if(v&&MUSIC.some(m=>m.id==v))LM.id=v;else if(v&&v[0]=='u'){LM.id=v;LM.wait=true}const q=parseFloat(localStorage.getItem('mr_mvol'));if(q>=0&&q<=1)LM.vol=q}catch(e){}
const musicWanted=()=>{const t=MUSIC.find(m=>m.id==LM.id);return !!(t&&t.src&&!over&&EMO.id<0&&!LM.wait&&(started?LM.game:true))};
function syncMusic(){const t=MUSIC.find(m=>m.id==LM.id);
 if(!musicWanted()){if(LM.a)LM.a.pause();return}
 if(LM.src!==t.src){if(LM.a){LM.a.onerror=null;LM.a.pause()}const a=new Audio(t.src);a.loop=true;a.onerror=()=>{if(LM.a===a)toast(t.user?'No se pudo reproducir «'+t.n+'»: prueba con otro MP3':'No se encontró «'+t.n+'»: falta el archivo de audio')};LM.a=a;LM.src=t.src}
 LM.a.volume=Math.min(1,LM.vol*(bossOn?.3:1));LM.a.play().catch(()=>{})}
function setMusic(id){LM.id=id;LM.wait=false;if(started)LM.game=id!='none';try{localStorage.setItem('mr_music',id)}catch(e){}syncMusic()}
function kickMusic(){if((!started||LM.game)&&(!LM.a||LM.a.paused))syncMusic()}
addEventListener('pointerdown',kickMusic,true);addEventListener('keydown',kickMusic,true);setTimeout(syncMusic,300);
// --- MP3 propios: se guardan en IndexedDB (localStorage se queda corto para audio)
let MDB=null,MEMN=0;
const mdbOpen=()=>MDB?Promise.resolve(MDB):new Promise((ok,ko)=>{try{const r=indexedDB.open('mr_music',1);r.onupgradeneeded=()=>r.result.createObjectStore('t',{keyPath:'id',autoIncrement:true});r.onsuccess=()=>ok(MDB=r.result);r.onerror=()=>ko(r.error)}catch(e){ko(e)}});
const mdbTx=(mode,fn)=>mdbOpen().then(db=>new Promise((ok,ko)=>{const tx=db.transaction('t',mode),rq=fn(tx.objectStore('t'));tx.oncomplete=()=>ok(rq&&rq.result);tx.onerror=tx.onabort=()=>ko(tx.error)}));
function addUserTrack(rec){const url=URL.createObjectURL(rec.blob);MUSIC.push({id:'u'+rec.id,n:rec.name,s:'Tu música',src:url,user:1})}
function loadUserTracks(){return mdbTx('readonly',st=>st.getAll()).then(list=>{(list||[]).sort((a,b)=>a.id-b.id).forEach(addUserTrack)}).catch(()=>{}).then(()=>{LM.wait=false;if(!MUSIC.some(m=>m.id==LM.id))LM.id='fortnite';syncMusic();musicRefresh()})}
setTimeout(()=>{if(LM.wait){LM.wait=false;if(!MUSIC.some(m=>m.id==LM.id))LM.id='fortnite';syncMusic()}},4000);
function delUserTrack(id){const m=MUSIC.find(x=>x.id==id);if(!m||!m.user)return Promise.resolve();const k=+id.slice(1),done=()=>{const i=MUSIC.indexOf(m);if(i>=0)MUSIC.splice(i,1);try{URL.revokeObjectURL(m.src)}catch(e){}if(LM.id==id){if(LM.a){LM.a.onerror=null;LM.a.pause()}LM.a=null;LM.src=null;setMusic('fortnite')}toast('Canción borrada')};
 return k>=0&&!id.startsWith('um')?mdbTx('readwrite',st=>st.delete(k)).catch(()=>{}).then(done):Promise.resolve(done())}
async function addFiles(files){let first=null,n=0;for(const f of files){
  if(!(/^audio\//.test(f.type)||/\.(mp3|ogg|wav|m4a|aac|flac)$/i.test(f.name))){toast('«'+f.name+'» no parece un archivo de audio');continue}
  if(f.size>60*1024*1024){toast('«'+f.name+'» pesa más de 60 MB');continue}
  const rec={name:f.name.replace(/\.[^.]+$/,'').slice(0,40)||'Mi canción',blob:f,added:Date.now()};
  try{const id=await mdbTx('readwrite',st=>st.add(rec));rec.id=id}catch(e){rec.id='m'+(++MEMN);toast('Tu navegador no permite guardarla: sonará solo en esta sesión')}
  const mid=typeof rec.id=='number'?rec.id:rec.id;addUserTrack({id:String(mid).replace(/^m/,'m'),name:rec.name,blob:rec.blob});if(!first)first='u'+mid;n++}
 if(n){toast(n==1?'Canción añadida':n+' canciones añadidas');if(EMO.id>=0)stopEmote(1);setMusic(first)}musicRefresh()}
$('musicFile').onchange=e=>{const fs=[...e.target.files];e.target.value='';if(fs.length)addFiles(fs)};
function railHtml(){return `<div class='rail'>${[['skin','SKIN'],['pickaxe','PICO'],['glider','ALA'],['emote','BAILE'],['music','MÚSICA']].map(([c,e])=>`<b class='${lockCat==c?'on':''}' data-c='${c}'>${e}</b>`).join('')}</div>`}
const volH=e=>{LM.vol=e.target.value/100;if(LM.a)LM.a.volume=Math.min(1,LM.vol*(bossOn?.3:1));['mvol','mvolP'].forEach(i=>{const x=$(i);if(x&&x!==e.target)x.value=e.target.value});try{localStorage.setItem('mr_mvol',LM.vol)}catch(x){}};
function musicRows(){return MUSIC.map(m=>{const on=m.id==LM.id,pl=on&&musicWanted();return `<div class='mrow'><button type='button' class='${on?'sel':''}' data-mu='${m.id}'><span class='mu-i'>${m.id=='none'?'🔇':m.user?'📁':m.id[0]=='e'?'💃':'🎵'}</span><span><b>${escH(m.n)}</b><small>${escH(m.s)}</small></span>${pl?'<em>SONANDO</em>':''}</button>${m.user?`<button type='button' class='mdel' data-del='${m.id}' title='Borrar canción' aria-label='Borrar canción'>🗑</button>`:''}</div>`}).join('')}
function bindMusic(root,refresh){root.querySelectorAll('[data-mu]').forEach(b=>b.onclick=()=>{if(EMO.id>=0)stopEmote(1);setMusic(b.dataset.mu);refresh()});root.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{delUserTrack(b.dataset.del).then(refresh)});root.querySelectorAll('[data-upload]').forEach(b=>b.onclick=()=>$('musicFile').click())}
function renderMusic(pn){const cu=MUSIC.find(m=>m.id==LM.id)||MUSIC[0];
 pn.innerHTML=railHtml()+`<div class='lk'><div class='lk-hd'><small>Arsenal de mi casillero</small><span class='lock-ver' id='lockerVersion'>v34.20 · C7S3</span></div><h2 class='ti'>MÚSICA DE LA SALA</h2><small>Elige qué suena en la sala o sube tus propios MP3 (se guardan en este navegador). Se pausa mientras bailas. Al empezar la partida se apaga: puedes ponerla desde ☰ → Música.</small><div class='mus'>${musicRows()}</div><button type='button' class='mb on' data-upload='1'>＋ SUBIR MI MP3</button><label class='mvol'>🔊 Volumen <input id='mvol' type='range' min='0' max='100' value='${Math.round(LM.vol*100)}'></label></div>`;
 $('lkn').innerHTML=`<b>${escH(cu.n)}</b><br><small>Música de la sala</small>`;
 bindMusic(pn,()=>panel());$('mvol').oninput=volH}
function renderMusicPanel(){const p=$('musicPanel');$('musicList').innerHTML=musicRows();$('mvolP').value=Math.round(LM.vol*100);
 $('musicHint').textContent=started?'Suena mientras juegas. Con Esc pausas y puedes abrir este menú otra vez.':'Esta música suena en la sala. En partida, ábrela desde ☰ → Música.';bindMusic(p,renderMusicPanel)}
function musicRefresh(){if($('musicPanel').style.display==='block')renderMusicPanel();if(!started&&tab=='lock'&&lockCat=='music')panel()}
$('mvolP').oninput=volH;$('musicUp').onclick=()=>$('musicFile').click();$('musicClose').onclick=()=>hidePanels();
$('musicBtn').onclick=()=>{setPanel('musicPanel');if($('musicPanel').style.display==='block')renderMusicPanel()};
$('pm').onclick=()=>$('musicBtn').click();
document.addEventListener('pointerdown',e=>{if(!roomMenu.hidden&&!roomMenu.contains(e.target)&&!roomMenuBtn.contains(e.target)){roomMenu.hidden=true;roomMenuBtn.setAttribute('aria-expanded','false')}},true);
loadUserTracks();
// --- MISIONES
const MS={wins:0,kills:0,boss:0,matches:0,chests:0,trees:0,heads:0,emotes:0,buys:0,duo:0,best:0},MSC={};
try{const d=JSON.parse(localStorage.getItem('mr_mis')||'null');if(d){Object.assign(MS,d.s||{});Object.assign(MSC,d.c||{})}}catch(e){}
const msSave=()=>{try{localStorage.setItem('mr_mis',JSON.stringify({s:MS,c:MSC}))}catch(e){}if(typeof triggerCloudSave==='function')triggerCloudSave(false)};
let misNotebookOpen=true;
const MIS=[
 {id:'boss',i:'🐕',t:'Mata al jefe Lula',d:'Derrota a Lula, la jefa de la ciudad. Se repite con cada Lula derrotada.',k:'boss',n:1,r:30,rep:1},
 {id:'w10',i:'🏆',t:'Gana 10 partidas',d:'Por cada 10 victorias reales recibes XP del Pase. Se repite.',k:'wins',n:10,r:40,rep:1},
 {id:'w1',i:'👑',t:'Primera victoria',d:'Gana tu primera partida para ganar XP.',k:'wins',n:1,r:20},
 {id:'k10',i:'🎯',t:'Elimina a 10 jugadores',d:'Se repite cada 10 eliminaciones.',k:'kills',n:10,r:15,rep:1},
 {id:'k50',i:'💀',t:'Cazador veterano',d:'Elimina a 50 jugadores en total.',k:'kills',n:50,r:50},
 {id:'best5',i:'🔥',t:'Racha de 5',d:'Elimina a 5 jugadores en una sola partida.',k:'best',n:5,r:25},
 {id:'p5',i:'🎮',t:'Juega 5 partidas',d:'Termina 5 partidas (la práctica no cuenta). Se repite.',k:'matches',n:5,r:15,rep:1},
 {id:'c5',i:'📦',t:'Abre 5 cofres',d:'Se repite cada 5 cofres abiertos.',k:'chests',n:5,r:10,rep:1},
 {id:'h10',i:'🎖',t:'Puntería de oro',d:'Acierta 10 disparos a la cabeza. Se repite.',k:'heads',n:10,r:20,rep:1},
 {id:'t30',i:'🌲',t:'Leñador',d:'Golpea 30 veces árboles con el pico. Se repite.',k:'trees',n:30,r:10,rep:1},
 {id:'duo',i:'🤝',t:'Mejor en compañía',d:'Gana una partida en modo Dúos. Se repite.',k:'duo',n:1,r:30,rep:1},
 {id:'e5',i:'💃',t:'Rey del baile',d:'Baila 5 veces en la sala. Se repite.',k:'emotes',n:5,r:10,rep:1},
 {id:'b3',i:'🛍',t:'Comprador',d:'Compra 3 objetos en la tienda.',k:'buys',n:3,r:15}];
function msReady(m){const v=MS[m.k]||0,c=MSC[m.id]||0,t=m.rep?Math.floor(v/m.n):(v>=m.n?1:0);return Math.max(0,t-c)}
function msCur(m){const v=MS[m.k]||0,c=MSC[m.id]||0;return m.rep?Math.max(0,Math.min(m.n,v-c*m.n)):Math.min(v,m.n)}
function msBadge(){const n=MIS.reduce((s,m)=>s+msReady(m),0),e=$('mbd');if(e){e.textContent=n;e.style.display=n?'inline-block':'none'}}
function stat(k,n=1){const b=MIS.map(msReady);MS[k]=(MS[k]||0)+n;msSave();const nw=MIS.filter((m,i)=>msReady(m)>b[i]);msBadge();
 if(nw.length)setTimeout(()=>toast('¡Desafío completado: '+nw[0].t+'! Reclama tu XP en DESAFÍOS'),started?1600:0)}
let mkills=0;function onKill(){mkills++;stat('kills');ach.unlock('first_elim');bpXP(40);if(mkills>(MS.best||0))stat('best',mkills-(MS.best||0))}
const msXP=m=>Math.round(m.r*3);
function msPay(list){let xp=0;list.forEach(m=>{const r=msReady(m);if(r>0){MSC[m.id]=(MSC[m.id]||0)+r;xp+=msXP(m)*r}});if(xp){const L0=bpLvl();bpXP(xp,'Desafío');msSave();sv();msBadge();const L1=bpLvl();toast('+'+xp+' XP del Pase'+(L1>L0?' · ⭐ ¡NIVEL '+L1+'!':' (nivel '+L1+')'))}panel()}
function renderMissions(pn){
 if(!misNotebookOpen){
  pn.innerHTML=`<div class='nb-stage'><div class='nb-closed' id='nbOpenTrigger'><div class='nb-cover-card'><img src='/assets/aistudio/download_03b82a6f.jpg' alt='Cuaderno de Desafíos'><div class='nb-cover-glow'></div></div><button class='nb-open-btn'>📖 ABRIR CUADERNO DE DESAFÍOS</button><small style='color:#cbb6ff;font-weight:700'>Haz clic para desplegar los desafíos y reclamar tu XP</small></div></div>`;
  const op=$('nbOpenTrigger');if(op)op.onclick=()=>{beep(420,.09);setTimeout(()=>beep(620,.12),80);misNotebookOpen=true;panel()};
  return;
 }
 const rows=MIS.map(m=>({m,rd:msReady(m),cl:MSC[m.id]||0,cu:msCur(m)})),dn=r=>!r.m.rep&&r.cl>=1&&!r.rd;
 rows.sort((a,b)=>(dn(a)-dn(b))||((b.rd>0)-(a.rd>0)));
 const txp=rows.reduce((s,r)=>s+r.rd*msXP(r.m),0),nr=rows.reduce((s,r)=>s+r.rd,0),LV=bpLvl(),xpc=BPM.xp-LV*BPX,xpp=LV>=20?100:Math.round(xpc/BPX*100);
 pn.innerHTML=`<div class='nb-stage'><div class='nb-spread'>
  <div class='nb-left-page'>
   <div class='nb-left-cover-thumb'><img src='/assets/aistudio/download_03b82a6f.jpg' alt='Cuaderno mágico'></div>
   <h2 class='ti' style='margin:0;font-size:28px'>DESAFÍOS</h2>
   <p class='su' style='font-size:12px;line-height:1.4;margin:0'>Completa desafíos en la sala y en partida para ganar XP y subir de nivel tu Pase de Batalla. <b>Los pavos son exclusivos del Pase de Batalla.</b></p>
   <div style='margin-top:4px;font-weight:800;font-size:13px'>⭐ PASE · NIVEL ${LV}${LV>=20?' (MÁX)':''} <span style='opacity:.8;font-weight:600'>${LV>=20?'':xpc+' / '+BPX+' XP'}</span><div style='height:8px;border-radius:6px;background:#0007;margin-top:4px;overflow:hidden'><i style='display:block;height:100%;width:${xpp}%;background:linear-gradient(90deg,#ffd23f,#ff9d32)'></i></div></div>
   ${nr?`<button class='uiBtn' id='mqall' style='margin-top:6px'>RECLAMAR TODO · +${txp} XP</button>`:''}
   <button class='nb-close-book' id='nbCloseBtn' style='margin-top:auto'>📖 CERRAR CUADERNO</button>
  </div>
  <div class='nb-right-page'>
   <div class='mg' style='margin-top:0'>${rows.map(r=>{const m=r.m,pc=Math.round(r.cu/m.n*100);return `<div class='mq${r.rd?' rd':''}${dn(r)?' cl':''}'><div class='mi'>${m.i}</div><div class='mb2'><h4>${m.t}</h4><p>${m.d}</p><div class='mp2'><i style='width:${pc}%'></i></div><div class='mn'>${r.cu} / ${m.n}${m.rep&&r.cl?` · reclamada ${r.cl} ${r.cl==1?'vez':'veces'}`:''}</div></div><div class='mr'>${dn(r)?'✔<br><small>COMPLETADA</small>':r.rd?`<button data-q='${m.id}'>RECLAMAR<br><small>+${msXP(m)*r.rd} XP</small></button>`:`<span>+${msXP(m)} XP</span>`}</div></div>`}).join('')}</div>
   ${ach.renderHtml()}
  </div>
 </div></div>`;
 pn.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>msPay([MIS.find(m=>m.id==b.dataset.q)]));
 const all=$('mqall');if(all)all.onclick=()=>msPay(MIS);
 const clBtn=$('nbCloseBtn');if(clBtn)clBtn.onclick=()=>{beep(320,.08);misNotebookOpen=false;panel()};
}
function lobbyMap(){}
msBadge();
function startEmote(id){stopEmote(1);EMO.id=id;EMO.t=0;if(started&&FP){FP=false;applyView();EMO.fp=1}if(!started){stat('emotes');net.updatePartyMember({emote:id})}emoteSound(id);syncMusic();renderDance()}
function stopEmote(q){EMO.id=-1;clearInterval(EMT);EMT=0;if(EAC){EAC.pause();EAC=null}if(EMO.fp){EMO.fp=0;FP=true;applyView()}if(!started)net.updatePartyMember({emote:-1});if(!q)syncMusic();renderDance()}
function renderDance(){const z=$('dz');if(!z)return;z.innerHTML=`<h4>BAILAR EN LA SALA</h4>`+EM.map((e,i)=>`<button type='button' class='${EMO.id==i?'on':ownE[i]?'':'lk'}' data-d='${i}'><span>${e.n}</span><small>${EMO.id==i?'PARAR':ownE[i]?'BAILAR':'V '+e.p}</small></button>`).join('');z.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{const i=+b.dataset.d;if(!ownE[i]){tab='shop';document.querySelectorAll('#nav button').forEach(x=>x.classList.toggle('on',x.dataset.t=='shop'));panel();toast('Compra este baile en la tienda');return}EMO.id==i?stopEmote():startEmote(i)})}
function toggleWheel(){wheelOpen=!wheelOpen;const w=$('ew');w.style.display=wheelOpen?'block':'none';if(!wheelOpen)return;const n=EQE.length;w.innerHTML=EQE.map((id,i)=>{const a=-Math.PI/2+i*2*Math.PI/Math.max(n,3);return `<div style='left:${Math.cos(a)*125}px;top:${Math.sin(a)*125}px'>${i+1}<br>${EM[id].n}</div>`}).join('')+`<div style='left:0;top:0;width:70px;height:36px;opacity:.8'>B cerrar</div>`;w.querySelectorAll('div').forEach((d,i)=>d.onmousedown=e=>{e.stopPropagation();i<n?chooseEmote(i):toggleWheel()})}
function chooseEmote(i){if(i>=EQE.length)return;wheelOpen=false;$('ew').style.display='none';startEmote(EQE[i])}
function pausa(){if(!started||over||paused)return;paused=true;mdown=false;for(const x in k)k[x]=0;$('ps').style.display='flex';chasePause(true);if(EAC)EAC.pause();if(wheelOpen)toggleWheel();if(invOpen)closeInvPanel();if(editOpen)closeEditMode();document.exitPointerLock&&document.exitPointerLock()}
function reanudar(){paused=false;hidePanels();$('ps').style.display='none';chasePause(false);if(EAC&&EMO.id>=0)EAC.play().catch(()=>{});if(inputMgr.mode==='keyboard'){const ac=getActiveCanvas();ac.requestPointerLock&&ac.requestPointerLock()}}
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&inputMgr.mode==='keyboard'&&started&&!over&&!invOpen&&!editOpen&&!wheelOpen&&!TRIAD.loadoutOpen)pausa()});
$('pr').onclick=reanudar;$('pc').onclick=()=>{const h=$('help');h.style.display=h.style.display=='none'?'block':'none'};$('pe').onclick=()=>{showLdr('CARGANDO MINI ROYALE...','Volviendo a la sala...');net.leaveMatch();triggerCloudSave(true);setTimeout(()=>location.reload(),260)};renderDance();
addEventListener('wheel',e=>{if(!started||over||paused||wheelOpen||invOpen||editOpen)return;const dd=e.deltaY>0?1:-1;if(buildMode){BP=(BP+dd+4)%4;return}const L=[0,...SLOT.map((s,i)=>s?i+1:0).filter(i=>i>0)];let i=L.indexOf(tool);i=i<0?0:(i+dd+L.length)%L.length;tool=L[i];P.rl=0;showGun(P.c,curT())},{passive:true});
function sepBodies(){const L=bots.filter(b=>!b.dead&&!b.air&&b.hp>0&&!b.ride);for(let i=0;i<L.length;i++){const a=L[i];let dx=a.x-P.x,dz=a.z-P.z,dd=Math.hypot(dx,dz);if(dd<1&&dd>.01&&Math.abs(a.y-P.y)<2){const f=(1-dd)*.5,ux=dx/dd,uz=dz/dd;a.x+=ux*f;a.z+=uz*f;P.x-=ux*f;P.z-=uz*f}for(let j=i+1;j<L.length;j++){const b=L[j];dx=b.x-a.x;dz=b.z-a.z;dd=Math.hypot(dx,dz);if(dd<.9&&dd>.01&&Math.abs(b.y-a.y)<2){const f=(.9-dd)*.5,ux=dx/dd,uz=dz/dd;a.x-=ux*f;a.z-=uz*f;b.x+=ux*f;b.z+=uz*f}}}}
// ---------- entrada ----------
addEventListener('keydown',e=>{if(/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))return;if(e.code=='KeyB'&&!started){if(tab=='play'&&!e.repeat)document.body.classList.toggle('bailes');return}k[e.code]=1;if(e.code=='Space'&&!e.repeat)P.jb=.12;if(e.code=='KeyR')reload();if(e.code=='KeyE'){if(!e.repeat&&started&&!over&&!paused&&((TRIAD.active&&isInsideTriadBase(P.x,P.y,P.z,TRIAD.myBase))||(CITY.active&&!vehInteract()))){openTriadLoadout();return}if(!e.repeat&&started&&vehInteract())return;P.use=1}if(e.code=='KeyF')P.decline=1;if(e.code=='KeyM'||e.code=='Tab'){e.preventDefault();BIG=!BIG;drawMap(true)}if(e.code=='KeyV'&&!DRV){FP=!FP;applyView()}if(e.code=='Escape'){const sp=$('settingsPanel');if(sp&&sp.style.display==='flex'){sp.style.display='none';return}const mp_=$('mode');if(mp_&&!mp_.hidden){mp_.hidden=true;return}if(TRIAD.loadoutOpen){closeTriadLoadout();return}if(editOpen){closeEditMode();return}if(invOpen){closeInvPanel();return}pausa();return}if(paused)return;if(e.code=='KeyI'&&started&&!over&&!e.repeat){toggleInvPanel();return}if(e.code=='KeyN'&&started&&!over&&!e.repeat){sendPing('loc');return}if(e.code=='KeyB'&&started&&!over)toggleWheel();if(e.code=='KeyG'&&started&&!over&&!DRV){setBuildMode(!buildMode);return}if(e.code=='KeyZ'&&started&&!over&&buildMode&&!e.repeat){cycleMaterial();return}if(e.code=='KeyT'&&started&&!over&&buildMode&&!e.repeat){rotateBuild();return}if(e.code=='KeyU'&&started&&!over&&buildMode&&!e.repeat){repairNearestBuild();return}if(e.code=='KeyH'&&started&&!over&&buildMode&&!e.repeat){openEditMode();return}if(e.code=='KeyQ'||e.code=='Digit0'){setBuildMode(false);tool=0;P.rl=0;showGun(P.c,PKI)}const n=+e.key;if(wheelOpen&&n>=1&&n<=6){chooseEmote(n-1);return}if(!started||over||DRV)return;if(buildMode){if(n>=1&&n<=4)BP=n-1;return}if(n>=1&&n<=5){if(!SLOT[n-1]){toast('Hueco vacío: busca armas en el suelo o en cofres');return}tool=n;P.rl=0;showGun(P.c,curT())}});
addEventListener('keyup',e=>{k[e.code]=0;if(e.code=='Space'&&P.vy>3&&!P.bus)P.vy*=.5});
$('ov').onclick=()=>{showLdr('CARGANDO MINI ROYALE...','Volviendo a la sala...');net.leaveMatch();triggerCloudSave(true);try{sessionStorage.setItem('mr_back','1')}catch(e){}setTimeout(()=>location.reload(),260)};
addEventListener('mousemove',e=>{if(document.pointerLockElement){P.yaw-=e.movementX*.0025;P.pitch=Math.max(-.7,Math.min(1,P.pitch-e.movementY*.0025))}});
let mdown=false,aiming=false;document.addEventListener('contextmenu',e=>e.preventDefault());
function setAiming(on_:boolean){
 aiming=on_;
 const ad=$('aimDot');if(ad)ad.style.display=aiming?'block':'none';
 cam.fov=aiming?((cur()?.t===3||cur()?.t===20)?20:48):70;
 cam.updateProjectionMatrix();
 const ta=$('tAim');if(ta)ta.classList.toggle('on',aiming);
}
addEventListener('mousedown',e=>{
 if(paused||invOpen||editOpen||wheelOpen)return;
 if(inputMgr.mode==='touch')return;
 const el=e.target as HTMLElement|null;
 const ac=getActiveCanvas();
 if(el&&el!==ac&&!document.pointerLockElement)return;
 if(e.button===2){if(started&&!over)setAiming(true);return}
 mdown=true;if(!started||over)return;
 if(buildMode)build();else if(tool==0)swing();else shoot();
});
addEventListener('mouseup',e=>{if(e.button===2)setAiming(false);else mdown=false});
function reload(){const s=cur();if(s&&isGunType(s.t)&&P.rl<=0&&s.a<W[s.t].mag)P.rl=W[s.t].rt}
const _dirF=V(0,0,-1);const _dirsObj={sy:0,cy:1,f:_dirF};
function dirs(){const sy=Math.sin(P.yaw),cy=Math.cos(P.yaw),sp=Math.sin(P.pitch),cp=Math.cos(P.pitch);_dirsObj.sy=sy;_dirsObj.cy=cy;_dirF.set(-sy*cp,sp,-cy*cp);return _dirsObj}

// ---------- Construcción Pro (4 piezas, 3 materiales, fantasma, rotación, reparación y edición 3x3) ----------
const MATS=[
 {k:'wood' as const,n:'Madera',ic:'🪵',hp:150,c:0xc9a063,tx:'tablas'},
 {k:'stone' as const,n:'Piedra',ic:'🪨',hp:300,c:0x8c929a,tx:'roca'},
 {k:'metal' as const,n:'Metal',ic:'🔩',hp:500,c:0x6d7f94,tx:'metal'},
];
let buildMat=0,buildRot=0,buildGhost:THREE.Group|null=null,buildGhostType=-1;
function getMatQty(m=buildMat){return P[MATS[m].k]||0}
function spendMat(cost:number,m=buildMat){const key=MATS[m].k;if((P[key]||0)<cost)return false;P[key]-=cost;return true}
function setBuildMode(on_:boolean){
 if(DRV||P.down||P.spec)on_=false;
 buildMode=on_;P.rl=0;
 document.body.classList.toggle('buildmode',buildMode);
 const tb=$('tBuild');if(tb)tb.classList.toggle('on',buildMode);
 if(!buildMode&&buildGhost)buildGhost.visible=false;
 showGun(P.c,curT());
}
function cycleMaterial(){
 buildMat=(buildMat+1)%MATS.length;
 toast(`Material: ${MATS[buildMat].ic} ${MATS[buildMat].n} (${getMatQty()} disponibles)`);
}
function rotateBuild(){
 buildRot=(buildRot+1)%4;
 toast('Pieza rotada');
}
function computeBuildPlacement(type=BP){
 const d=dirs(),fx=-d.sy,fz=-d.cy,ax=Math.abs(fx)>Math.abs(fz);
 let dx=ax?Math.sign(fx):0,dz=ax?0:Math.sign(fz);
 const rotOff=buildRot*(Math.PI/2);
 const bx_=Math.round((P.x+fx*4)/4)*4,bz=Math.round((P.z+fz*4)/4)*4,base=Math.round(P.y/3)*3;
 let ry=0;
 if(type===0){
  ry=(dx?Math.PI/2:0)+rotOff;
  dx=Math.abs(Math.sin(ry))>.5?1:0;dz=dx?0:1;
 }else if(type===2){
  ry=Math.atan2(dx,dz)+rotOff;
  dx=Math.round(Math.sin(ry));dz=Math.round(Math.cos(ry));
 }else{
  ry=rotOff;
 }
 return{bx_,base,bz,ry,dx,dz};
}
function applyBuildEditVisual(b:any,mask:number){
 b.editMask=mask;
 if(b.mesh)b.mesh.visible=mask!==0;
 const openCnt=Array.from({length:9},(_,i)=>(mask&(1<<i))?0:1).reduce((a,c)=>a+c,0);
 b.openDoor=b.type===0&&openCnt>=2;
 if(!b.mesh)return;
 if(mask===511){b.mesh.scale.set(1,1,1);b.mesh.position.y=b.baseMeshY}
 else if(b.type===0){
  const topOpen=(mask&7)===0,botOpen=(mask&448)===0;
  if(botOpen&&!topOpen){b.mesh.scale.set(1,.5,1);b.mesh.position.y=b.baseMeshY+.75;b.openDoor=true}
  else if(topOpen&&!botOpen){b.mesh.scale.set(1,.5,1);b.mesh.position.y=b.baseMeshY-.75;b.openDoor=false}
  else{b.mesh.scale.set(.52,1,1);b.mesh.position.y=b.baseMeshY}
 }else{
  b.mesh.scale.set(openCnt>=4?.68:.85,1,openCnt>=4?.68:.85);
 }
}
const BUILD_GEOS=[bx(4,3,.4),bx(4,.3,4),bx(4,.3,5),new THREE.ConeGeometry(2.85,2.2,4).rotateY(Math.PI/4)];
const BUILD_MATS=MATS.map((mtCfg,idx)=>mundo(new THREE.MeshStandardMaterial({color:mtCfg.c,roughness:idx===2?0.36:0.78,metalness:idx===2?0.78:0.04,envMapIntensity:idx===2?1.2:0.6}),TX[mtCfg.tx]||TX.tablas,.5));
const BUILD_MESHES:THREE.Mesh[]=[];
function createBuildPiece(type:number,bx_:number,base:number,bz:number,ry:number,dx:number,dz:number,netId:string,matIdx=0,editMask=511){
 if(netId&&REMOTE_BUILDS.has(netId))return null;
 const mtCfg=MATS[matIdx]||MATS[0];
 const b:any={netId,type,mat:matIdx,editMask,x:bx_,z:bz,dx,dz,y:base,hp:mtCfg.hp,maxHp:mtCfg.hp};
 const mat=BUILD_MATS[matIdx]||BUILD_MATS[0];
 let m:THREE.Mesh;
 if(type===0){m=new THREE.Mesh(BUILD_GEOS[0],mat);if(dx||Math.abs(Math.sin(ry))>.5)m.rotation.y=Math.PI/2;m.position.set(bx_,base+1.5,bz);b.t='w';b.baseMeshY=base+1.5}
 else if(type===1){m=new THREE.Mesh(BUILD_GEOS[1],mat);m.rotation.y=ry;m.position.set(bx_,base-.15,bz);b.t='f';b.baseMeshY=base-.15}
 else if(type===2){m=new THREE.Mesh(BUILD_GEOS[2],mat);m.rotation.order='YXZ';m.rotation.y=ry;m.rotation.x=-Math.atan(.75);m.position.set(bx_,base+1.5,bz);b.t='r';b.baseMeshY=base+1.5}
 else{m=new THREE.Mesh(BUILD_GEOS[3],mat);m.rotation.y=ry;m.position.set(bx_,base+1.1,bz);b.t='c';b.baseMeshY=base+1.1}
 m.castShadow=m.receiveShadow=true;m.userData.build=b;sc.add(m);b.mesh=m;
 applyBuildEditVisual(b,editMask);
 builds.push(b);BUILD_MESHES.push(m);
 if(netId)REMOTE_BUILDS.set(netId,b);
 return b;
}
function spawnRemoteBuild(piece:any){
 if(!piece||REMOTE_BUILDS.has(piece.id))return;
 const dx=piece.type===0?(Math.abs(Math.sin(piece.ry))>.5?1:0):piece.type===2?Math.round(Math.sin(piece.ry)):0;
 const dz=piece.type===0?(dx?0:1):piece.type===2?Math.round(Math.cos(piece.ry)):0;
 createBuildPiece(piece.type,piece.x,piece.y,piece.z,piece.ry,dx,dz,piece.id,piece.mat||0,piece.editMask??511);
}
function removeBuildById(id:string){
 const b=REMOTE_BUILDS.get(id);if(!b)return;
 REMOTE_BUILDS.delete(id);
 const idx=builds.indexOf(b);if(idx>=0)builds.splice(idx,1);
 const bmIdx=BUILD_MESHES.indexOf(b.mesh);if(bmIdx>=0)BUILD_MESHES.splice(bmIdx,1);
 sc.remove(b.mesh);
 burst(V(b.x,b.y+1,b.z),8,MATS[b.mat||0].c,3,3,.12,.7,10);
}
const GHOST_MAT=new THREE.MeshBasicMaterial({color:0x6fe8ff,transparent:true,opacity:.38,depthWrite:false});
function updateBuildGhost(){
 if(!started||over||paused||!buildMode||P.bus||DRV){if(buildGhost)buildGhost.visible=false;return}
 if(!buildGhost){
  buildGhost=new THREE.Group();sc.add(buildGhost);
 }
 if(buildGhostType!==BP){
  buildGhostType=BP;
  while(buildGhost.children.length)buildGhost.remove(buildGhost.children[0]);
  const geo=BUILD_GEOS[BP]||BUILD_GEOS[0];
  const gm=new THREE.Mesh(geo,GHOST_MAT);
  buildGhost.add(gm);
 }
 const{bx_,base,bz,ry}=computeBuildPlacement(BP);
 buildGhost.visible=true;
 buildGhost.rotation.order='YXZ';
 GHOST_MAT.color.setHex(getMatQty()>=10?0x6fe8ff:0xff5a5a);
 if(BP===0){buildGhost.rotation.set(0,Math.abs(Math.sin(ry))>.5?Math.PI/2:0,0);buildGhost.position.set(bx_,base+1.5,bz)}
 else if(BP===1){buildGhost.rotation.set(0,ry,0);buildGhost.position.set(bx_,base-.15,bz)}
 else if(BP===2){buildGhost.rotation.set(-Math.atan(.75),ry,0);buildGhost.position.set(bx_,base+1.5,bz)}
 else{buildGhost.rotation.set(0,ry,0);buildGhost.position.set(bx_,base+1.1,bz)}
}
function findLookBuild(){
 if(!builds.length)return null;
 const d=dirs();ray.far=9;ray.set(camT,d.f);
 const hits=ray.intersectObjects(BUILD_MESHES,false);
 if(hits.length&&hits[0].object.userData.build)return hits[0].object.userData.build;
 let best=null,bd=5.5;
 for(const b of builds){const dd=Math.hypot(b.x-P.x,b.z-P.z);if(dd<bd&&Math.abs(b.y-P.y)<3.6){bd=dd;best=b}}
 return best;
}
function repairNearestBuild(){
 const b=findLookBuild();
 if(!b){toast('No hay ninguna construcción cerca para reparar');return}
 if(b.hp>=b.maxHp){toast('Esa estructura ya tiene la vida al máximo');return}
 if(!spendMat(5,b.mat||0)){toast(`Necesitas 5 ${MATS[b.mat||0].ic} para reparar`);return}
 b.hp=b.maxHp;
 burst(V(b.x,b.y+1.2,b.z),8,0x7eff9a,3,3,.1,.6,6);
 toast(`Estructura reparada (${b.hp} HP)`);
 if(activeMatch&&b.netId)net.repairBuild(b.netId);
}
function build(pieceOverride?:number){
 if(builds.length>300)return;
 const type=pieceOverride!==undefined?pieceOverride:BP;
 const tri=TREES.findIndex(t=>t[2]>0&&Math.hypot(t[0]-P.x,t[1]-P.z)<3.5&&Math.abs(P.y-H(t[0],t[1]))<3);
 if(tri>=0){const tt=TREES[tri];if(P.cd<=0){P.wood+=15;P.cd=.3;P.fl=.05;burst(V(tt[0],H(tt[0],tt[1])+1.4,tt[1]),5,0x7a5232,2.5,3,.1,.8)}return}
 if(!spendMat(10,buildMat)){toast(`Sin ${MATS[buildMat].n} (${MATS[buildMat].ic})`);return}
 const{bx_,base,bz,ry,dx,dz}=computeBuildPlacement(type);
 const netId='bld_'+net.socketId+'_'+(++buildSeq);
 createBuildPiece(type,bx_,base,bz,ry,dx,dz,netId,buildMat,511);
 matchBuilds++;if(matchBuilds>=5)ach.unlock('builder');
 if(activeMatch)net.placeBuild({id:netId,type,x:bx_,y:base,z:bz,ry,mat:buildMat,editMask:511});
}

// ---------- Editor 3x3 ----------
let editMask=511,editCursor=4,editTarget:any=null;
function renderEditGrid(){
 const g=$('editGrid');if(!g)return;
 g.querySelectorAll('[data-ec]').forEach(el=>{
  const i=+(el as HTMLElement).dataset.ec!,on=Boolean(editMask&(1<<i));
  el.classList.toggle('off',!on);
  el.classList.toggle('cur',i===editCursor);
  el.textContent=on?'■':'✕';
 });
}
function openEditMode(){
 const b=findLookBuild();
 if(!b){toast('Apunta a una estructura propia para editarla');return}
 editTarget=b;editMask=b.editMask??511;editCursor=4;editOpen=true;mdown=false;
 renderEditGrid();
 const ov=$('editOverlay');if(ov)ov.style.display='block';
 document.exitPointerLock&&document.exitPointerLock();
}
function closeEditMode(){
 editOpen=false;editTarget=null;
 const ov=$('editOverlay');if(ov)ov.style.display='none';
 if(started&&!over&&!paused&&inputMgr.mode==='keyboard'){const ac=getActiveCanvas();ac.requestPointerLock&&ac.requestPointerLock()}
}
function confirmEdit(){
 if(editTarget){
  applyBuildEditVisual(editTarget,editMask);
  if(activeMatch&&editTarget.netId)net.editBuild(editTarget.netId,editMask);
  toast('Estructura editada');
 }
 closeEditMode();
}
function resetEdit(){editMask=511;renderEditGrid()}
{
 const g=$('editGrid');
 if(g)g.querySelectorAll('[data-ec]').forEach(btn=>on(btn,'click',()=>{
  const idx=+(btn as HTMLElement).dataset.ec!;editCursor=idx;editMask^=(1<<idx);renderEditGrid();
 }));
 if($('editConfirm'))on($('editConfirm')!,'click',confirmEdit);
 if($('editReset'))on($('editReset')!,'click',resetEdit);
 if($('editCancel'))on($('editCancel')!,'click',closeEditMode);
}

// ---------- Marcadores 3D (Ping) ----------
const PINGS:{x:number;y:number;z:number;kind:'loc'|'enemy';label:string;ttl:number;mesh:THREE.Group;el:HTMLDivElement}[]=[];
const PING_RING_GEO=new THREE.RingGeometry(.45,.75,24).rotateX(-Math.PI/2);
const PING_BEAM_GEO=new THREE.CylinderGeometry(.07,.07,26,8);
const PING_RING_MAT={loc:new THREE.MeshBasicMaterial({color:0x5ce6ff,side:THREE.DoubleSide,transparent:true,opacity:.9,depthWrite:false}),enemy:new THREE.MeshBasicMaterial({color:0xff4d4d,side:THREE.DoubleSide,transparent:true,opacity:.9,depthWrite:false})};
function spawnPingMarker(x:number,y:number,z:number,kind:'loc'|'enemy',label:string){
 const grp=new THREE.Group(),col=kind==='enemy'?0xff4d4d:0x5ce6ff;
 const ring=new THREE.Mesh(PING_RING_GEO,PING_RING_MAT[kind]);
 const beam=new THREE.Mesh(PING_BEAM_GEO,bmCol(col,.45));
 beam.position.y=13;grp.add(ring,beam);grp.position.set(x,y+.12,z);sc.add(grp);
 const el=document.createElement('div');
 el.className='pingTag'+(kind==='enemy'?' enemy':'');
 el.textContent=(kind==='enemy'?'⚠️ ':'📍 ')+label;
 document.body.appendChild(el);
 PINGS.push({x,y,z,kind,label,ttl:12,mesh:grp,el});
 if(PINGS.length>8){const old=PINGS.shift()!;sc.remove(old.mesh);old.el.remove()}
}
const _rayTargets:THREE.Object3D[]=[];
function getRayTargets(){
 _rayTargets.length=0;
 for(let i=0;i<HB.length;i++)_rayTargets.push(HB[i]);
 for(let i=0;i<BUILD_MESHES.length;i++)_rayTargets.push(BUILD_MESHES[i]);
 return _rayTargets;
}
function sendPing(kind:'loc'|'enemy'='loc'){
 if(!started||over)return;
 const d=dirs();_camOrg.copy(camT);
 ray.far=160;ray.set(_camOrg,d.f);
 const hit=ray.intersectObjects(getRayTargets(),false).find(h=>!(h.object.userData.remote&&isAllyRemote(h.object.userData.remote)));
 const ww=rayWall(_camOrg,d.f,160),tt_=rayTerr(_camOrg,d.f,160),wt=Math.min(ww,tt_);
 const dist=hit&&hit.distance<wt?hit.distance:wt;
 _tmpV.copy(_camOrg).addScaledVector(d.f,Math.min(160,dist));
 const autoEnemy=Boolean(hit&&(hit.object.userData.bot||hit.object.userData.remote));
 const k2:'loc'|'enemy'=(kind==='enemy'||autoEnemy)?'enemy':'loc';
 const lbl=k2==='enemy'?'¡Enemigo!':`${Math.round(dist)} m`;
 spawnPingMarker(_tmpV.x,_tmpV.y,_tmpV.z,k2,lbl);
 beep(k2==='enemy'?960:680,.06);
 if(activeMatch)net.sendPing(_tmpV.x,_tmpV.y,_tmpV.z,k2,lbl);
}
function updatePings(dt:number){
 for(let i=PINGS.length-1;i>=0;i--){
  const p=PINGS[i];p.ttl-=dt;
  if(p.ttl<=0||!started||over){sc.remove(p.mesh);p.el.remove();PINGS.splice(i,1);continue}
  p.mesh.children[0].scale.setScalar(1+Math.sin(T*6)*.18);
  const v=projectWorldToScreen(p.x,p.y+2.2,p.z,_projV);
  if(v.z>1){p.el.style.display='none'}
  else{
   p.el.style.display='block';
   const dist=Math.round(Math.hypot(p.x-P.x,p.z-P.z));
   p.el.textContent=(p.kind==='enemy'?'⚠️ ':'📍 ')+p.label+` (${dist}m)`;
   p.el.style.transform=`translate(${((v.x*.5+.5)*innerWidth).toFixed(0)}px,${((-v.y*.5+.5)*innerHeight).toFixed(0)}px) translate(-50%,-100%)`;
  }
 }
}

// ---------- Panel de Inventario (#invPanel) ----------
let invCursor=0;
function dropSlot(idx:number){
 const o=SLOT[idx];if(!o)return;
 dropWorldLoot(P.x+1.6,P.z+1.6,o.t,P.gh,o.r,isHealType(o.t)?o.a:undefined);
 SLOT[idx]=null;
 if(tool===idx+1){tool=0;P.rl=0;showGun(P.c,PKI)}
 renderInvPanel();
}
function renderInvPanel(){
 const matsEl=$('invMats'),slotsEl=$('invSlots');
 if(matsEl){
  matsEl.innerHTML=MATS.map((m,i)=>`<button type="button" class="inv-mat${buildMat===i?' on':''}" data-imat="${i}"><span>${m.ic} ${m.n}</span><b>${P[m.k]||0}</b></button>`).join('');
  matsEl.querySelectorAll('[data-imat]').forEach(b=>on(b,'click',()=>{buildMat=+(b as HTMLElement).dataset.imat!;renderInvPanel()}));
 }
 if(slotsEl){
  slotsEl.innerHTML=SLOT.map((s,i)=>{
   const sel=invCursor===i,eq=!buildMode&&tool===i+1;
   if(!s)return `<div class="inv-row${sel?' sel':''}" data-is="${i}"><span><b>Hueco ${i+1}</b> · Vacío</span><div class="inv-act"></div></div>`;
   const name=s.t===9?'Martillo de Thor':s.t===10?'Lanzaventosas':isHealType(s.t)?(s.t===6?'Poción de escudo':'Vendas'):`${W[s.t]?.n||'Arma'} (${RARITIES[s.r][0]})`;
   const info=s.t===10?'Cargas: ∞':isHealType(s.t)?(s.t===6&&(CITY.active||TRIAD.active)?'Cargas: ∞':`Cantidad: ${s.a}`):s.t===9?'Arma especial':`Munición: ${s.a}/${W[s.t]?.mag||1}`;
   return `<div class="inv-row${sel?' sel':''}" data-is="${i}"><span><b>${eq?'▶ ':''}${name}</b><br><small style="opacity:.8">${info}</small></span><div class="inv-act"><button type="button" class="uiBtn" data-ieq="${i}">Equipar</button><button type="button" class="uiBtn alt" data-idrop="${i}">Soltar</button></div></div>`;
  }).join('');
  slotsEl.querySelectorAll('[data-ieq]').forEach(b=>on(b,'click',()=>{const i=+(b as HTMLElement).dataset.ieq!;if(SLOT[i]){setBuildMode(false);tool=i+1;P.rl=0;showGun(P.c,curT());closeInvPanel()}}));
  slotsEl.querySelectorAll('[data-idrop]').forEach(b=>on(b,'click',()=>dropSlot(+(b as HTMLElement).dataset.idrop!)));
 }
}
function openInvPanel(){
 if(!started||over||paused)return;
 invOpen=true;invCursor=Math.max(0,tool>0?tool-1:0);mdown=false;renderInvPanel();
 const p=$('invPanel');if(p)p.style.display='block';
 document.exitPointerLock&&document.exitPointerLock();
}
function closeInvPanel(){
 invOpen=false;const p=$('invPanel');if(p)p.style.display='none';
 if(started&&!over&&!paused&&inputMgr.mode==='keyboard'){const ac=getActiveCanvas();ac.requestPointerLock&&ac.requestPointerLock()}
}
function toggleInvPanel(){if(invOpen)closeInvPanel();else openInvPanel()}
if($('invClose'))on($('invClose')!,'click',closeInvPanel);

// ---------- Controles Táctiles (#touchHud) ----------
const TOUCH={joyId:null as number|null,joyX:0,joyY:0,sprint:false,lookId:null as number|null,lookX:0,lookY:0,fireHeld:false,aimHeld:false,crouch:false};
{
 const joy=$('touchJoy'),knob=$('touchKnob');
 const resetJoy=()=>{TOUCH.joyId=null;TOUCH.joyX=0;TOUCH.joyY=0;TOUCH.sprint=false;if(knob)knob.style.transform='translate(0px,0px)'};
 const moveJoy=(cx:number,cy:number)=>{
  if(!joy)return;
  const r=joy.getBoundingClientRect(),ox=r.left+r.width/2,oy=r.top+r.height/2,maxR=r.width*.42;
  let dx=cx-ox,dy=cy-oy,dist=Math.hypot(dx,dy);
  if(dist>maxR){dx=dx/dist*maxR;dy=dy/dist*maxR;dist=maxR}
  TOUCH.joyX=dx/maxR;TOUCH.joyY=dy/maxR;TOUCH.sprint=(dist/maxR)>0.86;
  if(knob)knob.style.transform=`translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px)`;
 };
 if(joy){
  on(joy,'touchstart',(e:TouchEvent)=>{e.preventDefault();e.stopPropagation();const t=e.changedTouches[0];TOUCH.joyId=t.identifier;moveJoy(t.clientX,t.clientY)},{passive:false});
  on(window,'touchmove',(e:TouchEvent)=>{
   for(let i=0;i<e.changedTouches.length;i++){
    const t=e.changedTouches[i];
    if(t.identifier===TOUCH.joyId){moveJoy(t.clientX,t.clientY)}
    else if(t.identifier===TOUCH.lookId&&started&&!over&&!paused){
     const dx=t.clientX-TOUCH.lookX,dy=t.clientY-TOUCH.lookY;
     TOUCH.lookX=t.clientX;TOUCH.lookY=t.clientY;
     P.yaw-=dx*0.0052;P.pitch=Math.max(-.7,Math.min(1,P.pitch-dy*0.0046));
    }
   }
  },{passive:true});
  on(window,'touchend',(e:TouchEvent)=>{
   for(let i=0;i<e.changedTouches.length;i++){
    const t=e.changedTouches[i];
    if(t.identifier===TOUCH.joyId)resetJoy();
    if(t.identifier===TOUCH.lookId)TOUCH.lookId=null;
   }
  });
  on(window,'touchcancel',()=>{resetJoy();TOUCH.lookId=null});
 }
 on(window,'touchstart',(e:TouchEvent)=>{
  if(!started||over||paused||inputMgr.mode!=='touch')return;
  const el=e.target as HTMLElement|null;
  if(el&&(el.closest('#touchHud')||el.closest('#hb')||el.closest('#invPanel')||el.closest('#editOverlay')||el.closest('#ps')||el.closest('#mp')))return;
  if(TOUCH.lookId===null&&e.changedTouches.length){
   const t=e.changedTouches[0];TOUCH.lookId=t.identifier;TOUCH.lookX=t.clientX;TOUCH.lookY=t.clientY;
  }
 },{passive:true});
 const bindTap=(id:string,fn:()=>void)=>{const el=$(id);if(el)on(el,'touchstart',(e:TouchEvent)=>{e.preventDefault();e.stopPropagation();fn()},{passive:false})};
 bindTap('tPause',()=>{if(paused)reanudar();else pausa()});
 bindTap('tBuild',()=>setBuildMode(!buildMode));
 bindTap('tEmote',()=>toggleWheel());
 bindTap('tView',()=>{if(!DRV){FP=!FP;applyView()}});
 bindTap('tInv',()=>toggleInvPanel());
 bindTap('tPing',()=>sendPing('loc'));
 bindTap('tMat',()=>cycleMaterial());
 bindTap('tRot',()=>rotateBuild());
 bindTap('tEdit',()=>openEditMode());
 bindTap('tRep',()=>repairNearestBuild());
 bindTap('tDrop',()=>{if(!buildMode&&tool>0)dropSlot(tool-1)});
 bindTap('tUse',()=>{if(!vehInteract())P.use=1});
 bindTap('tReload',()=>reload());
 bindTap('tCrouch',()=>{TOUCH.crouch=!TOUCH.crouch;const tc=$('tCrouch');if(tc)tc.classList.toggle('on',TOUCH.crouch)});
 const tJump=$('tJump');
 if(tJump){
  on(tJump,'touchstart',(e:TouchEvent)=>{e.preventDefault();e.stopPropagation();k.Space=1;P.jb=.14},{passive:false});
  on(tJump,'touchend',()=>{k.Space=0;if(P.vy>3&&!P.bus)P.vy*=.5});
 }
 const tAim=$('tAim');
 if(tAim)on(tAim,'touchstart',(e:TouchEvent)=>{e.preventDefault();e.stopPropagation();TOUCH.aimHeld=!TOUCH.aimHeld;setAiming(TOUCH.aimHeld)},{passive:false});
 const tFire=$('tFire');
 if(tFire){
  on(tFire,'touchstart',(e:TouchEvent)=>{
   e.preventDefault();e.stopPropagation();TOUCH.fireHeld=true;mdown=true;
   if(!started||over||paused)return;
   if(buildMode)build();else if(tool===0)swing();else shoot();
  },{passive:false});
  on(tFire,'touchend',()=>{TOUCH.fireHeld=false;mdown=false});
  on(tFire,'touchcancel',()=>{TOUCH.fireHeld=false;mdown=false});
 }
 const hbEl=$('hb');
 if(hbEl){
  on(hbEl,'click',(e:MouseEvent)=>{
   if(!started||over||paused)return;
   const slot=(e.target as HTMLElement)?.closest?.('.sl') as HTMLElement|null;
   if(!slot)return;
   const children=[...hbEl.querySelectorAll('.sl')];
   const idx=children.indexOf(slot);
   if(idx<0)return;
   if(buildMode){if(idx<4)BP=idx;return}
   if(idx===0){tool=0;P.rl=0;showGun(P.c,PKI);return}
   if(SLOT[idx-1]){tool=idx;P.rl=0;showGun(P.c,curT())}
  });
 }
}
var LK=null,ALV=30,PLACE=0;
function hurt(n,src){if(P.spec)return;if(TRIAD.active&&(TRIAD.respawnT>0||isInsideTriadBase(P.x,P.y,P.z,TRIAD.myBase)))return;if(CITY.active&&CITY.respawnT>0)return;if(n>0)LK=src?(typeof src=='string'?{nm:src}:{b:src,nm:src.name||'Bot'}):{nm:'un peligro del mapa'};if(src==='La tormenta'&&n>0)hurtByStormInMatch=true;if(DRV&&!DRV.dead&&n>0){vehDmg(DRV,n*.7);n*=.3}$('hit').style.opacity=.6;setTimeout(()=>$('hit').style.opacity=0,150);if(P.sh>0){const a=Math.min(P.sh,n);P.sh-=a;n-=a;if(a>0)pendingHealSync=true}P.hp-=n;if(activeMatch&&src!=='remote'&&n>0)pendingSelfDmg+=n;if(P.hp<=0&&!over){if(activeMatch&&pendingSelfDmg>0){net.sendPlayerState({x:P.x,y:P.y,z:P.z,selfDmg:pendingSelfDmg,selfSh:P.sh});pendingSelfDmg=0}if(TRIAD.active||CITY.active){triadHandleLocalDeath();return}const al_=duoAlly();if(!P.down&&!PRAC&&al_&&!al_.dead&&al_.hp>0)goDown();else eliminated()}}
function end(win){P.spec=0;try{hideSpecHuds()}catch(e){}PLACE=win?1:Math.max(2,ALV+1);try{flashEl.style.opacity=0;tintEl.style.opacity=0}catch(e){}bossFight(false,'*');if(EMO.id>=0)stopEmote(1);if(!PRAC){stat('matches');if(win){stat('wins');ach.unlock('victory');if(mode=='duo')stat('duo')}}if(win){P.coins+=50;P.earn+=50;if(!PRAC)bpXP(250,'Victoria')}coinsUpd();try{localStorage.setItem('mr_profile_progress',JSON.stringify({coins:P.coins,skin:P.sk,owned:own,weaponCopies}))}catch(e){}triggerCloudSave(true);over=true;document.exitPointerLock&&document.exitPointerLock();$('t').textContent=win?'¡VICTORIA REAL!':'ELIMINADO';$('m').textContent=(win?'¡Has ganado la partida! ':'')+'Monedas ganadas: +'+P.earn+(win&&weaponCopies.length?' · Arsenal: '+weaponCopies.map(o=>W[o.type].n+' '+RARITIES[o.rarity][0]+' x'+o.count).join(' / '):'')+' · XP del Pase: +'+bpGain+' · Clic para volver a la sala';if(win)$('ov').style.display='flex';else deathCard(false)}
const ray=new THREE.Raycaster(),muzzleLight=new THREE.PointLight(0xffcf70,0,14,2);sc.add(muzzleLight);let camT=V(0,0,0);
const _camOrg=V(0,0,0),_camHd=V(0,0,0),_rayHo=V(0,0,0),_rayDv=V(0,0,0),_tmpV=V(0,0,0),_tmpV2=V(0,0,0),_gunMp=V(0,0,0),_pelDir=V(0,0,0);
const SHOT_REC=[0.85,1.35,0.72,1.5,0.55];
function shoot(){if(P.spec)return;const s=cur();if(s&&s.t==9){hmPrimary();return}if(s&&s.t==10){fireGrapFromSlot();return}if(DRV||P.down||!s||!isGunType(s.t))return;const wi=s.t,w=W[wi],spr=aiming?w.spr*.6:(w.hip||w.spr);if(P.cd>0||P.rl>0)return;if(s.a<=0)return reload();s.a--;P.cd=w.cd;P.pitch=Math.min(1,P.pitch+w.rc);
 const gun=P.c.guns[gSlotIdx(curT())]||P.c.guns[0],rec=SHOT_REC[w.model??wi]??0.8;
 if(gun?.userData?.m){gun.userData.m.visible=true;gun.userData.m.rotation.z=Math.random()*6.283;gun.userData.m.scale.setScalar((w.model==1||w.model==3?1.55:w.model==2?1.05:1.25)+Math.random()*.55)}
 P.fl=.085;P.kick=Math.min(1.65,P.kick+rec);P.xhKick=Math.min(1.4,P.xhKick+rec*.75);P.camKick=Math.min(2.6,P.camKick+rec*1.35);
 const d=dirs();if(gun?.userData?.m)gun.userData.m.getWorldPosition(_gunMp);else _gunMp.set(P.x+d.cy*.4,P.y+1.5,P.z-d.sy*.4);muzzleLight.position.copy(_gunMp);muzzleLight.intensity=4.2;spatialShot(_gunMp,wi);
 burst(_gunMp,w.model==1?6:3,0xffe082,4.2,1.8,.05,.16,2);
 burst(_gunMp,2,0xd8dde6,1.6,.9,.07,.28,-0.5);
 burst(_tmpV.set(_gunMp.x+d.cy*.22,_gunMp.y-.04,_gunMp.z-d.sy*.22),1,0xffd24a,2.6,2.2,.04,.35,10);
 ray.far=150;const tg=getRayTargets();_camOrg.copy(camT);_rayHo.set(P.x,P.y+1.6,P.z);{_rayDv.copy(_camOrg).sub(_rayHo);const L=_rayDv.length();if(inSolid(_camOrg.x,_camOrg.y,_camOrg.z)||(L>.01&&rayWall(_rayHo,_rayDv.divideScalar(L),L)<L))_camOrg.copy(_rayHo)}
 const inOwnTriadBase=TRIAD.active&&isInsideTriadBase(P.x,P.y,P.z,TRIAD.myBase);
 for(let i=0;i<w.pel;i++){_pelDir.copy(d.f).add(_tmpV.set((Math.random()-.5)*spr,(Math.random()-.5)*spr,(Math.random()-.5)*spr)).normalize();ray.set(_camOrg,_pelDir);
  let hit=ray.intersectObjects(tg,false).find(h=>{const bb=h.object.userData.bot,rr=h.object.userData.remote;if(bb&&!bb.c.g.visible)return false;if(rr&&(rr.dead||!rr.c.g.visible||isAllyRemote(rr)))return false;return _tmpV2.copy(h.point).sub(_rayHo).dot(_pelDir)>0});const ww=TRIAD.active?triadRayDist(_camOrg,_pelDir,150,inOwnTriadBase?TRIAD.myBase:-1):rayWall(_camOrg,_pelDir,150),tt_=TRIAD.active?150:rayTerr(_camOrg,_pelDir,150),rTr_=TRIAD.active?150:rayTrees(_camOrg,_pelDir,150,0.55),wt=Math.min(ww,tt_,rTr_);if(hit&&hit.distance>wt)hit=null;const e=hit?hit.point:_tmpV.copy(_camOrg).addScaledVector(_pelDir,Math.min(150,wt));
  if(!hit&&wt<150)impact(e,tt_<ww?'t':'w');else if(hit&&!hit.object.userData.bot&&!hit.object.userData.remote)impact(e,'b');
  spawnTracer(_gunMp.x,_gunMp.y,_gunMp.z,e.x,e.y,e.z,true);
  if(activeMatch)net.sendShot(_gunMp.x,_gunMp.y,_gunMp.z,e.x,e.y,e.z,wi);
  if(hit&&hit.object.userData.build){if(activeMatch&&hit.object.userData.build.netId)net.damageBuild(hit.object.userData.build.netId,35);continue}
  if(hit&&hit.object.userData.remote){const rp=hit.object.userData.remote,hs_=Boolean(hit.object.userData.hd),dmg=Math.round((isMyth(s)?40:w.dmg*RARITIES[s.r][2])*(hs_?1.8:1));burst(hit.point,5,rp.sh>0?0x46b4ff:0xffe27a,3.5,3,.06,.35,10);net.sendHit(rp.id,dmg,hs_,w.n,hit.point.x,hit.point.y,hit.point.z);continue}
  if(hit&&hit.object.userData.bot&&hit.object.userData.bot.team){const b=hit.object.userData.bot,dmg=Math.round((isMyth(s)?40:w.dmg*RARITIES[s.r][2])*(hit.object.userData.hd?1.8:1)),hs_=hit.object.userData.hd,had=b.sh>0;ach.unlock('first_hit');burst(hit.point,5,had?0x46b4ff:0xffe27a,3.5,3,.06,.35,10);if(activeMatch&&!isMatchHost&&!b.boss&&!b.mini&&!b.sn&&b.idx>=0){dmgNum(hit.point,dmg,hs_?'gold':had?'blue':'white');hitFx(had&&b.sh-dmg<=0,b.hp-dmg<=0,hs_);net.sendBotHit(b.idx,dmg,Boolean(hs_),w.n,hit.point.x,hit.point.y,hit.point.z);continue}let r=dmg;if(b.sh>0){const a=Math.min(b.sh,r);b.sh-=a;r-=a}b.hp-=r;dmgNum(hit.point,dmg,hs_?'gold':had?'blue':'white');hitFx(had&&b.sh<=0,b.hp<=0,hs_);if(hs_){stat('heads');ach.unlock('headshot')}if(b.hp<=0&&!b.rw){b.rw=1;P.coins+=5;P.earn+=5;coinsUpd();onKill();killFx(b,w.n);if(Math.hypot(b.x-P.x,b.z-P.z)>=55)ach.unlock('sharpshooter');if(TRIAD.active)triadOnBotKill({isP:true},b.name,w.n);else if(CITY.active)CITY.kills++}const kb=b.hp<=0?7:3;b.vx+=_pelDir.x*kb;b.vz+=_pelDir.z*kb;b.hit=.08;b.c.g.children[0].material=mt(0xff4040);setTimeout(()=>b.c.g.children[0].material=mt(b.bc??SK[bots.indexOf(b)%8].s),80)}}}
// ===== VEHÍCULOS CONDUCIBLES =====
let DRV=null,PFP=false,lastMouseT=0;const VEH=[];on(window,'mousemove',()=>{lastMouseT=performance.now()});
const VT={
 quad:{n:'Quad todoterreno',seats:2,hp:250,max:21,acc:15,turn:1.9,grip:5.5,len:1.8,wid:1.4,cam:6.5,seat:[[0,.92,.38],[0,.92,.95]]},
 hover:{n:'Aerodeslizador',seats:1,hp:200,max:17,acc:11,turn:1.7,grip:1.6,len:2.4,wid:2.4,cam:7.5,hover:1,seat:[[0,.9,-.05]]},
 sport:{n:'Deportivo rojo',seats:2,hp:280,max:34,acc:20,turn:1.5,grip:6.5,len:3.6,wid:1.8,cam:8.5,enc:1,road:1,seat:[[-.4,.9,.2],[.4,.9,.2]]},
 hyper:{n:'Superdeportivo amarillo',seats:2,hp:240,max:40,acc:24,turn:1.4,grip:6,len:3.8,wid:1.9,cam:8.5,enc:1,road:1,seat:[[-.4,.8,.3],[.4,.8,.3]]},
 suv:{n:'Todoterreno gris',seats:2,hp:380,max:26,acc:15,turn:1.45,grip:5.5,len:3.8,wid:1.9,cam:9.5,enc:1,road:1,seat:[[-.45,1.5,.3],[.45,1.5,.3]]},
 moto:{n:'Moto deportiva negra',seats:1,hp:160,max:32,acc:22,turn:2.1,grip:7,len:2,wid:.6,cam:6,road:1,seat:[[0,.98,.3]]}};
const WG={},wgeo=(r,l)=>WG[r+'_'+l]||(WG[r+'_'+l]=new THREE.CylinderGeometry(r,r,l,14));
const VP_C={},vPaint=c=>VP_C['p'+c]||(VP_C['p'+c]=new THREE.MeshPhysicalMaterial({color:c,roughness:0.22,metalness:0.35,clearcoat:1.0,clearcoatRoughness:0.08,envMapIntensity:1.4}));
const vRubber=c=>VP_C['r'+c]||(VP_C['r'+c]=new THREE.MeshStandardMaterial({color:c,roughness:0.88,metalness:0.04,envMapIntensity:0.45}));
const vAlloy=c=>VP_C['a'+c]||(VP_C['a'+c]=new THREE.MeshStandardMaterial({color:c,roughness:0.24,metalness:0.88,envMapIntensity:1.45}));
const vGlass=c=>VP_C['g'+c]||(VP_C['g'+c]=new THREE.MeshPhysicalMaterial({color:c,roughness:0.06,metalness:0.12,clearcoat:1.0,clearcoatRoughness:0.04,envMapIntensity:1.7}));
const vm=(g,w,h,d,c,x,y,z,gl)=>{const mat=gl===1?mb(c):gl===2?vGlass(c):gl===3?vRubber(c):vPaint(c);const m=new THREE.Mesh(bx(w,h,d),mat);m.position.set(x,y,z);m.castShadow=true;g.add(m);return m};
const VW=(o,r,l,x,y,z,col,front)=>{const p=new THREE.Group();p.position.set(x,y,z);const s=new THREE.Group(),m=new THREE.Mesh(wgeo(r,l),vRubber(col||0x15161a));m.rotation.z=Math.PI/2;m.castShadow=true;s.add(m);const h=new THREE.Mesh(wgeo(r*.55,l+.02),vAlloy(0xb8bcc6));h.rotation.z=Math.PI/2;s.add(h);p.add(s);o.g.add(p);o.wh.push({p,s,r,front:!!front})};
function mkVeh(k){const o={g:new THREE.Group(),wh:[],k},g=o.g;g.rotation.order='YXZ';
 if(k=='quad'){const C=0xd2461e;vm(g,.95,.32,1.8,C,0,.62,.05);vm(g,1.1,.1,.8,C,0,.78,-.85);vm(g,.7,.18,1,0x1c1d22,0,.84,.38,3);vm(g,.6,.14,.55,0x1c1d22,0,.84,.95,3);vm(g,.1,.46,.1,0x222222,0,.92,-.5,3);vm(g,1,.07,.07,0x222222,0,1.15,-.5,3);vm(g,.4,.14,.05,0xfff2b0,0,.78,-1.27,1);vm(g,.9,.06,.45,0x333333,0,1.02,1.25,3);
  [[-.72,-.8],[.72,-.8],[-.72,.85],[.72,.85]].forEach(([x,z],i)=>VW(o,.4,.34,x,.4,z,0x15161a,i<2))}
 else if(k=='hover'){vm(g,2.3,.2,2.8,0x20242c,0,.18,0,3);const b=new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.35,.38,18),vPaint(0x3a6ea5));b.position.y=.5;b.castShadow=true;g.add(b);const sk=new THREE.Mesh(new THREE.CylinderGeometry(1.5,1.5,.2,20),vRubber(0x15161a));sk.position.y=.2;g.add(sk);
  vm(g,.9,.3,1.3,0xe8eef5,0,.78,-.2);vm(g,.8,.22,.06,0x66ccff,0,.95,-.86,1);vm(g,.5,.1,.12,0xff5a1f,0,.7,-1.05,1);const tr=new THREE.Mesh(new THREE.TorusGeometry(.5,.08,8,18),vAlloy(0x2a2f3a));tr.position.set(0,1.15,1.15);g.add(tr);vm(g,.14,.9,.14,0x2a2f3a,0,.8,1.1,3);
  const rt=new THREE.Group();rt.position.set(0,1.15,1.15);[0,1,2].forEach(i=>{vm(rt,.08,.9,.02,0xcfd6e0,0,0,0).rotation.z=i*Math.PI/3});g.add(rt);o.rot=rt}
 else if(k=='sport'){const C=0xd01818,G_=0x1a2a3a;vm(g,1.9,.5,4.2,C,0,.62,0);vm(g,1.8,.28,1.2,C,0,.9,-1.4);vm(g,1.56,.46,1.9,G_,0,1.1,.25,2);vm(g,1.5,.1,1.7,C,0,1.36,.35);vm(g,1.7,.3,.9,C,0,.98,1.6);vm(g,1.5,.05,.9,0x274055,0,1.12,-.55,2).rotation.x=.6;vm(g,1.8,.08,.5,0x111111,0,1.18,2,3);
  [-.62,.62].forEach(x=>{vm(g,.32,.2,.1,0xfff4c8,x,.86,-2.12,1);vm(g,.3,.12,.08,0xff2222,x,.9,2.12,1)});[[-.97,-1.35],[.97,-1.35],[-.97,1.4],[.97,1.4]].forEach(([x,z],i)=>VW(o,.37,.3,x,.37,z,0x15161a,i<2))}
 else if(k=='hyper'){const C=0xf2b705;vm(g,2,.38,4.4,C,0,.55,0);vm(g,1.7,.22,1.7,C,0,.82,-1.3);vm(g,1.5,.4,1.8,0x111820,0,.9,.35,2);vm(g,1.4,.08,1.5,C,0,1.12,.45);vm(g,1.5,.05,1.1,0x1b2a38,0,.98,-.65,2).rotation.x=.42;vm(g,2,.1,.5,0x111111,0,.4,-2.3,3);vm(g,2.1,.07,.6,0x111111,0,1.12,2.2,3);vm(g,.1,.3,.5,0x111111,-.9,1,2.15,3);vm(g,.1,.3,.5,0x111111,.9,1,2.15,3);
  [-.7,.7].forEach(x=>vm(g,.5,.07,.12,0xffffff,x,.78,-2.18,1));vm(g,1,.06,.1,0xff2020,0,.82,2.22,1);vm(g,.12,.18,1,0x111111,-1.02,.55,.1,3);vm(g,.12,.18,1,0x111111,1.02,.55,.1,3);[[-1,-1.45],[1,-1.45],[-1.05,1.45],[1.05,1.45]].forEach(([x,z],i)=>VW(o,.37,i<2?.3:.36,x,.37,z,0x1a1a1f,i<2))}
 else if(k=='suv'){const C=0x6d7168;vm(g,2,1.05,4.3,C,0,1.05,0);vm(g,1.92,.82,2.9,0x20262c,0,1.98,.35,2);vm(g,1.96,.12,2.95,C,0,2.46,.35);vm(g,1.5,.06,2.2,0x111111,0,2.55,.4,3);vm(g,2.1,.2,.2,0x111111,0,.6,-2.2,3);vm(g,2.1,.2,.2,0x111111,0,.6,2.2,3);
  [-1.05,1.05].forEach(x=>[-1.45,1.4].forEach(z=>vm(g,.12,.2,1,0x111111,x,1.2,z,3)));[-.7,.7].forEach(x=>{const m=new THREE.Mesh(wgeo(.18,.1),mb(0xfff4c8));m.rotation.x=Math.PI/2;m.position.set(x,1.35,-2.17);g.add(m)});const sp=new THREE.Mesh(wgeo(.5,.28),vRubber(0x15161a));sp.rotation.x=Math.PI/2;sp.position.set(0,1.45,2.3);g.add(sp);
  [[-1,-1.45],[1,-1.45],[-1,1.4],[1,1.4]].forEach(([x,z],i)=>VW(o,.5,.4,x,.5,z,0x15161a,i<2))}
 else if(k=='moto'){const C=0x15161a,A=0xb6e800;vm(g,.34,.3,.7,C,0,.95,-.15);vm(g,.4,.46,.45,C,0,.95,-.72);vm(g,.36,.04,.5,A,0,1.19,-.72,1);vm(g,.3,.3,.04,0x274055,0,1.3,-.9,2).rotation.x=-.5;vm(g,.3,.12,.6,0x111111,0,.98,.45,3);vm(g,.26,.2,.5,C,0,1.04,1);vm(g,.3,.4,.5,0x2a2d33,0,.55,-.05,3);vm(g,.12,.14,.9,0x8d939e,.22,.45,.55);vm(g,.7,.05,.05,0x222222,0,1.22,-.55,3);vm(g,.06,.7,.06,0x8d939e,0,.7,-.95);vm(g,.2,.12,.05,0xfff2b0,0,1,-.97,1);
  VW(o,.34,.14,0,.34,-1,0x15161a,1);VW(o,.35,.2,0,.35,.95,0x15161a,0)}
 return o}
const _vehSeatV=new THREE.Vector3();
function vehTilt(v){const T_=VT[v.k],fx=-Math.sin(v.yaw),fz=-Math.cos(v.yaw),rx=Math.cos(v.yaw),rz=-Math.sin(v.yaw),refY=v.y+1.2,h=(x,z)=>Math.max(G(x,z,refY),-.3),L=Math.max(T_.len*.5,1.15),W=Math.max(T_.wid*.5,.9);const fl=h(v.x+fx*L-rx*W,v.z+fz*L-rz*W),fr=h(v.x+fx*L+rx*W,v.z+fz*L+rz*W),bl=h(v.x-fx*L-rx*W,v.z-fz*L-rz*W),br=h(v.x-fx*L+rx*W,v.z-fz*L+rz*W);const maxP=T_.hover?.26:.5,maxR=T_.hover?.22:.42;return[Math.max(-maxP,Math.min(maxP,Math.atan2((fl+fr)*.5-(bl+br)*.5,L*2))),Math.max(-maxR,Math.min(maxR,Math.atan2((fr+br)*.5-(fl+bl)*.5,W*2))),(fl+fr+bl+br)*.25]}
function addVeh(k,x,z,yaw){const T_=VT[k],o=mkVeh(k),v=Object.assign(o,{x,z,y:Math.max(H(x,z),-.3)+(T_.hover?.75:0),yaw:yaw==null?Math.random()*6.28:yaw,vx:0,vz:0,vy:0,hp:T_.hp,pt:0,rl:0,ln:0,tb:100,ic:0,gr:1,dt:0,jl:0}),t=vehTilt(v),m=T_.hover?.5:1;v.pt=t[0]*m;v.rl=t[1]*m;v.g.position.set(x,v.y,z);v.g.rotation.set(v.pt,v.yaw,v.rl);sc.add(v.g);VEH.push(v);return v}
function vehOk(x,z,k){if(Math.hypot(x,z)>R*.88)return false;const h=H(x,z);
 if(VT[k].hover){if(h<.15||h>1.6)return false;for(let a=0;a<8;a++)if(H(x+Math.cos(a*.785)*14,z+Math.sin(a*.785)*14)<-.6)return VEH.every(o=>Math.hypot(o.x-x,o.z-z)>30);return false}
 if(h<1.8||h>9)return false;for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const c=kc(x+i*CE,z+j*CE);if((GS.get(c)||NADA).length||(GT.get(c)||NADA).length)return false}
 if(Math.abs(H(x+2,z)-H(x-2,z))+Math.abs(H(x,z+2)-H(x,z-2))>1.2)return false;return VEH.every(o=>Math.hypot(o.x-x,o.z-z)>30)}
function vehCity(){const kinds=['sport','hyper','suv','moto','quad'];
 const clear=(x,z,rx,rz)=>{for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const q of GS.get(kc(x+i*CE,z+j*CE))||NADA)if(Math.abs(x-q.x)<q.hx+rx&&Math.abs(z-q.z)<q.hz+rz)return false;return true};
 CITIES.forEach((c,ci)=>{const S=ci==0?19:18,K=Math.floor((c[2]-1.5)/S),cand=[];
  for(let k=-K;k<=K;k++)for(let u=-(c[2]-8);u<=c[2]-8;u+=3){cand.push([c[0]+u,c[1]+k*S,0]);cand.push([c[0]+k*S,c[1]+u,1])}
  for(let i=cand.length-1;i>0;i--){const j=Math.random()*(i+1)|0;const t=cand[i];cand[i]=cand[j];cand[j]=t}
  const ks=kinds.slice().sort(()=>Math.random()-.5);let n=0;
  for(const pass of[0,1,2]){const sp=[12,7,4][pass],mg=[0,0,.2][pass];
   for(const[x,z,ax]of cand){if(n>=3)break;const k=ks[n%ks.length],T_=VT[k],ln=T_.len/2+.5-mg,wd=T_.wid/2+.45-mg,h=H(x,z);
    if(h<1.5||h>10||!clear(x,z,ax?wd:ln,ax?ln:wd)||!VEH.every(o=>Math.hypot(o.x-x,o.z-z)>sp))continue;
    addVeh(k,x,z,ax?(Math.random()<.5?0:Math.PI):(Math.random()<.5?Math.PI/2:-Math.PI/2));n++}}})}
function vehSpawn(){vehCity();const plan=[['quad',4],['hover',3],['sport',2],['hyper',1],['suv',2],['moto',2]];
 for(const[k,n]of plan)for(let i=0;i<n;i++){for(let t=0;t<300;t++){let x,z,yaw;if(VT[k].road&&ROADS.length&&t<200){const r=ROADS[Math.random()*ROADS.length|0],u=.1+Math.random()*.8,dx=r[1][0]-r[0][0],dz=r[1][1]-r[0][1],dl=Math.hypot(dx,dz)||1;x=r[0][0]+dx*u+dz/dl*6;z=r[0][1]+dz*u-dx/dl*6;yaw=Math.atan2(-dx,-dz)}else{x=(Math.random()-.5)*620;z=(Math.random()-.5)*620}if(vehOk(x,z,k)){addVeh(k,x,z,yaw);break}}}}
const vehHud=v=>{const T_=VT[v.k],p=Math.max(0,v.hp/T_.hp*100),sp=Math.round(Math.hypot(v.vx,v.vz)*3.6),ctl=inputMgr.mode==='gamepad'?'Stick L / ZR-ZL conducir · L3 turbo · B '+(T_.hover?'saltar':'freno')+' · Y bajar':inputMgr.mode==='touch'?'Joystick conducir · Salto '+(T_.hover?'elevar':'freno')+' · USAR bajar':'WASD conducir · Shift turbo · Espacio '+(T_.hover?'saltar':'freno de mano')+' · E bajar';return `<div style='display:flex;justify-content:space-between'><span>${T_.n}${v.ally?' · 👥 copiloto':''}</span><span>${sp} km/h</span></div><div class='vbar'><b style='width:${p}%;background:linear-gradient(#ffb347,#e8440f)'></b><span>VEHÍCULO ${Math.ceil(v.hp)} | ${T_.hp}</span></div>`+`<div class='vbar'><b style='width:${v.tb}%;background:linear-gradient(${v.tb<5?'#ff9a8f,#f03a1f':'#8fe3ff,#1f86f0'})'></b><span>TURBO</span></div>`+`<div style='text-align:center;font-size:11px;opacity:.85'>${ctl}</div>`};
function vehDmg(v,n){if(v.dead||n<=0)return;v.hp-=n;if(v.hp<=0)vehBoom(v)}
function vehBoom(v){if(v.dead)return;v.dead=1;v.g.visible=false;const p=V(v.x,v.y+1,v.z);burst(p,44,0xff7a22,9,9,.3,1.2,10);burst(p,28,0x2c2c2c,6,7,.4,1.8,2);try{beep(60,.35)}catch(e){}
 const was=DRV===v,al=v.ally;if(was){vehExit(1);hurt(45);toast('¡El vehículo ha explotado!')}if(al){al.ride=null;al.hp-=35;v.ally=null}if(!was&&Math.hypot(P.x-v.x,P.z-v.z)<7)hurt(30);
 for(const b of bots){if(b.dead||b.boss||b.air||b.hp<=0||!b.team)continue;const d=Math.hypot(b.x-v.x,b.z-v.z);if(d<8){ach.unlock('first_hit');const dm=70*(1-d/8);b.hp-=dm;dmgNum(V(b.x,b.y+1.5,b.z),Math.round(dm),'white');if(b.hp<=0&&!b.rw){b.rw=1;P.coins+=5;P.earn+=5;coinsUpd();onKill();killFx(b,'Explosión')}}}}
function vehExit(forced){const v=DRV;if(!v)return;DRV=null;v.occ=0;const rx=Math.cos(v.yaw),rz=-Math.sin(v.yaw),ex=forced?v.x:v.x+rx*2.4,ez=forced?v.z:v.z+rz*2.4;
 P.x=ex;P.z=ez;P.y=Math.max(G(ex,ez,v.y+1),H(ex,ez))+(forced?.5:0);P.vx=v.vx*.5;P.vz=v.vz*.5;P.vy=forced?7:0;P.g=false;P.c.g.rotation.order='XYZ';P.c.g.rotation.set(0,P.yaw,0);FP=PFP;applyView();showGun(P.c,curT());
 if(v.ally){const b=v.ally;b.ride=null;b.x=ex+rx*1.2;b.z=ez+rz*1.2;b.y=P.y;b.vx=b.vz=0;b.vy=forced?4:0;b.c.g.rotation.order='XYZ';b.c.g.rotation.set(0,b.yaw,0);v.ally=null}$('veh').style.display='none'}
function vehInteract(){if(over||paused||P.bus||P.down)return false;
 if(DRV){if(Math.hypot(DRV.vx,DRV.vz)>22){toast('Frena un poco antes de bajar');return true}vehExit();return true}
 let best=null,bd=4.8;for(const v of VEH){if(v.dead)continue;const d=Math.hypot(v.x-P.x,v.z-P.z);if(d<bd&&Math.abs(v.y-P.y)<3.2){bd=d;best=v}}if(!best)return false;
 DRV=best;best.occ=1;PFP=FP;if(FP){FP=false;applyView()}if(EMO.id>=0)stopEmote(1);buildMode=false;tool=0;P.rl=0;healT=0;mdown=false;if(wheelOpen)toggleWheel();showGun(P.c,-1);
 if(mode=='duo'&&VT[best.k].seats>1){const al=bots.find(b=>!b.team&&!b.boss&&!b.dead&&!b.air&&b.hp>0&&Math.hypot(b.x-P.x,b.z-P.z)<40);if(al){al.ride=best;best.ally=al;toast('Tu compañero se sube de copiloto')}}
 return true}
function vehBotRide(b){const v=b.ride,T_=VT[v.k],s=T_.seat[1]||T_.seat[0],cc=b.c;v.g.updateMatrixWorld();_vehSeatV.set(s[0],s[1]-.72,s[2]);v.g.localToWorld(_vehSeatV);b.x=_vehSeatV.x;b.y=_vehSeatV.y;b.z=_vehSeatV.z;b.vx=b.vz=b.vy=0;b.yaw=v.yaw;cc.g.visible=cc.sh.visible=!T_.enc;cc.g.position.set(b.x,b.y,b.z);cc.g.rotation.order='YXZ';cc.g.rotation.set(v.pt,v.yaw,v.rl+v.ln);cc.sh.position.set(b.x,v.y+.04,b.z);cc.lL.rotation.x=cc.lR.rotation.x=1.2;cc.aL.rotation.x=cc.aR.rotation.x=1.05}
function vehPost(dt){const v=DRV,T_=VT[v.k],s=T_.seat[0],cc=P.c;v.g.updateMatrixWorld();_vehSeatV.set(s[0],s[1]-.72,s[2]);v.g.localToWorld(_vehSeatV);P.x=_vehSeatV.x;P.y=_vehSeatV.y;P.z=_vehSeatV.z;P.vx=P.vz=P.vy=0;P.g=true;P.jb=0;P.coy=.12;cc.lL.rotation.x=cc.lR.rotation.x=1.2;cc.aL.rotation.x=cc.aR.rotation.x=1.05}
function vehDrive(v,dt){const T_=VT[v.k],padThrot=(inputMgr.isDown('zr')?1:0)-(inputMgr.isDown('zl')?1:0),f=Math.max(-1,Math.min(1,(k.KeyW?1:0)-(k.KeyS?1:0)-TOUCH.joyY-inputMgr.ly+padThrot)),st=Math.max(-1,Math.min(1,(k.KeyD?1:0)-(k.KeyA?1:0)+TOUCH.joyX+inputMgr.lx)),hb=(k.Space||inputMgr.isDown('b'))?1:0;
 let fx=-Math.sin(v.yaw),fz=-Math.cos(v.yaw),rx=Math.cos(v.yaw),rz=-Math.sin(v.yaw),vF=v.vx*fx+v.vz*fz,vL=v.vx*rx+v.vz*rz,mx=T_.max,tb=0;
 {const w=k.ShiftLeft||k.ShiftRight||TOUCH.sprint||inputMgr.isDown('l3')||inputMgr.sprintLatched;if(w&&v.tb>2&&f>0){tb=1;mx*=1.75;v.tb=Math.max(0,v.tb-dt*30)}else v.tb=Math.min(100,v.tb+dt*(w?5:16))}
 if(f>0)vF+=(vF<0?T_.acc*2.4:T_.acc*Math.max(.12,1-vF/mx)*(tb?1.8:1))*dt;else if(f<0)vF-=(vF>0?T_.acc*2.6:T_.acc*.6*Math.max(.1,1+vF/(T_.max*.35)))*dt;else vF-=Math.sign(vF)*Math.min(Math.abs(vF),(2.5+Math.abs(vF)*.22)*dt);
 if(hb&&!T_.hover)vF*=Math.exp(-1.3*dt);if(vF>mx)vF-=(vF-mx)*2*dt;vF=Math.max(-T_.max*.35,vF);vL*=Math.exp(-(hb&&!T_.hover?T_.grip*.25:T_.grip)*dt);
 const sr=Math.max(-1,Math.min(1,vF/(T_.max*.4))),sg=T_.hover?Math.max(.35,Math.abs(sr))*(vF<-.5?-1:1):sr;v.yaw-=st*T_.turn*sg*(hb&&!T_.hover?1.5:1)*dt;
 fx=-Math.sin(v.yaw);fz=-Math.cos(v.yaw);rx=Math.cos(v.yaw);rz=-Math.sin(v.yaw);v.vx=fx*vF+rx*vL;v.vz=fz*vF+rz*vL;
 if(v.gr&&H(v.x,v.z)>-.3){const e=1.4,gx=(H(v.x+e,v.z)-H(v.x-e,v.z))/(2*e),gz=(H(v.x,v.z+e)-H(v.x,v.z-e))/(2*e),mag=Math.hypot(gx,gz),sl=T_.hover?3.5:(mag>.62?24:7.5);v.vx-=gx*sl*dt;v.vz-=gz*sl*dt}
 let nx=v.x+v.vx*dt,nz=v.z+v.vz*dt;if(CITY.active){const lim=CITY.limit-2;if(nx<CITY.capX-lim){nx=CITY.capX-lim;v.vx=0}else if(nx>CITY.capX+lim){nx=CITY.capX+lim;v.vx=0}if(nz<CITY.capZ-lim){nz=CITY.capZ-lim;v.vz=0}else if(nz>CITY.capZ+lim){nz=CITY.capZ+lim;v.vz=0}}else if(T_.hover){if(Math.hypot(nx,nz)>R+25){v.vx*=-.3;v.vz*=-.3;nx=v.x;nz=v.z}}else if(H(nx,nz)<-1.15){v.vx*=-.25;v.vz*=-.25;nx=v.x;nz=v.z;vehDmg(v,2)}
 v.x=nx;v.z=nz;let hit=0;for(const s of[0,.45,-.45]){const o={x:v.x+fx*T_.len*s,z:v.z+fz*T_.len*s,vx:0,vz:0},ox=o.x,oz=o.z;walls(o,v.y);trees(o);bld(o,v.y);if(o.x!=ox||o.z!=oz){v.x+=o.x-ox;v.z+=o.z-oz;hit=1}}
 if(hit){if(v.ic<=0){const imp=Math.hypot(v.vx,v.vz);if(imp>8){vehDmg(v,(imp-7)*2.4);burst(V(v.x,v.y+.8,v.z),8,0xffd070,4,4,.1,.5);try{beep(120,.12)}catch(e){}v.ic=.3}}v.vx*=Math.exp(-6*dt);v.vz*=Math.exp(-6*dt)}v.ic-=dt;
 if(!T_.hover&&H(v.x,v.z)<-.3){v.vx*=Math.exp(-1.2*dt);v.vz*=Math.exp(-1.2*dt);vehDmg(v,6*dt)}
 const t=vehTilt(v),gy=Math.max(G(v.x,v.z,v.y+.6),-.3),sy=Math.max(gy,(gy+t[2])*.5)+(T_.hover?.75:0);
 if(v.vy>0||v.y>sy+.14){v.gr=0;v.vy-=26*dt;v.y+=v.vy*dt;if(v.y<=sy){const h_=-v.vy;v.y=sy;v.vy=0;v.gr=1;if(h_>13)vehDmg(v,(h_-13)*3);if(h_>6)burst(V(v.x,v.y+.2,v.z),6,0xd2c19a,2.5,2,.12,.5)}}
 else{v.gr=1;v.y+=(sy-v.y)*Math.min(1,dt*(T_.hover?6:22));v.vy=0;if(hb&&T_.hover&&!v.jl){v.vy=7.5;v.jl=1;v.gr=0}}if(!hb)v.jl=0;
 const kk=Math.min(1,dt*(v.gr?9:4)),sm=T_.hover?.5:1;
 const tgtPt=v.gr?t[0]*sm:Math.max(-.36,Math.min(.36,v.vy*.026));
 const tgtRl=v.gr?t[1]*sm:0;
 v.pt+=(tgtPt-v.pt)*kk;v.rl+=(tgtRl-v.rl)*kk;v.ln+=((v.k=='moto'?-st*.5:-st*.07)*Math.min(1,Math.abs(vF)/T_.max)-v.ln)*Math.min(1,dt*6);
 v.g.position.set(v.x,v.y,v.z);v.g.rotation.set(v.pt,v.yaw,v.rl+v.ln);for(const w of v.wh){w.s.rotation.x-=vF*dt/w.r;if(w.front)w.p.rotation.y=-st*.4}
 if(v.rot){v.rot.rotation.z+=dt*(20+Math.abs(vF)*2+(tb?30:0));if(tb&&Math.random()<.6)burst(V(v.x-fx*1.6,v.y+.9,v.z-fz*1.6),1,0x66ccff,2,1,.14,.35,0)}
 if(tb&&!v.rot){const bk=T_.len*.5;burst(V(v.x-fx*bk,v.y+.55,v.z-fz*bk),2,0xff8a1f,3,1.5,.16,.4,0);if(Math.random()<.5)burst(V(v.x-fx*bk,v.y+.55,v.z-fz*bk),1,0xffe27a,2,1,.12,.25,0)}
 v.dt-=dt;if(v.gr&&!T_.hover&&Math.abs(vF)>10&&v.dt<=0){v.dt=.07;burst(V(v.x-fx*1.2+(Math.random()-.5)*1.4*rx,v.y+.1,v.z-fz*1.2+(Math.random()-.5)*1.4*rz),1,0xd2c19a,1,1.4,.12,.5,3)}
 if(v.hp<T_.hp*.3&&Math.random()<dt*10)burst(V(v.x,v.y+1.2,v.z),1,0x555555,.8,2.2,.2,.9,-1);
 const sp_=Math.hypot(v.vx,v.vz);if(sp_>7)for(const b of bots){if(b.dead||b.boss||b.air||b.hp<=0||!b.team||(b.rn||0)>T)continue;if(Math.abs(b.y-v.y)>2.5||Math.hypot(b.x-v.x,b.z-v.z)>2.1)continue;b.rn=T+.5;ach.unlock('first_hit');const dm=Math.round(sp_*4);b.hp-=dm;dmgNum(V(b.x,b.y+1.5,b.z),dm,'white');b.vx+=v.vx*.8;b.vz+=v.vz*.8;b.vy=6;hitFx(0,b.hp<=0,0);if(b.hp<=0&&!b.rw){b.rw=1;P.coins+=5;P.earn+=5;coinsUpd();onKill();killFx(b,'Atropello')}vehDmg(v,3);v.vx*=.93;v.vz*=.93}
 if(performance.now()-lastMouseT>900&&sp_>3){const da=((v.yaw-P.yaw+Math.PI*3)%(Math.PI*2))-Math.PI;P.yaw+=da*Math.min(1,dt*1.8)}}
function vehTick(dt){let best=null,bd=4.8;
 for(const v of VEH){if(v.dead)continue;if(v===DRV){vehDrive(v,dt);continue}
  const d=Math.hypot(v.x-P.x,v.z-P.z);v.g.visible=d<280;if(d<150){const T_=VT[v.k],sy=Math.max(H(v.x,v.z),-.3)+(T_.hover?.75+Math.sin(T*2.2+v.x)*.06:0);v.y+=(sy-v.y)*Math.min(1,dt*8);v.g.position.set(v.x,v.y,v.z);v.g.rotation.set(v.pt,v.yaw,v.rl);if(v.rot)v.rot.rotation.z+=dt*4}
  if(!DRV&&!P.bus&&d<bd&&Math.abs(v.y-P.y)<3.2){bd=d;best=v}}
 const vp=$('vp');if(best){vp.style.display='block';vp.textContent='[E] Subir: '+VT[best.k].n}else vp.style.display='none';
 const hu=$('veh');if(DRV){hu.style.display='block';setH('veh',vehHud(DRV))}else hu.style.display='none'}
bpBadge();
// ===== MINI PERROS DE LULA =====
const MINI=[];
function spawnMinis(b){
 for(let i=0;i<5;i++){
  const c=makeDog();c.g.scale.setScalar(.6);c.sh.scale.setScalar(.28);
  const a=i/5*6.283+Math.random()*.5,r=2.8+Math.random()*1.6,x=b.x+Math.cos(a)*r,z=b.z+Math.sin(a)*r;
  const m={name:'Mini Lula',mini:1,c,x,z,y:G(x,z,b.y+2),vx:Math.cos(a)*6,vz:Math.sin(a)*6,vy:6,yaw:0,hp:15,sh:0,team:98,cd:.4,ph:Math.random()*6,dead:0,air:0,bc:0xa5642e,rw:1,hit:0,life:22};
  [[1.3,.9,2.1,1.05,0,0],[.9,.85,.9,1.6,-1.2,1]].forEach(([w,h,d,y,z2,hd])=>{const hb=new THREE.Mesh(bx(w,h,d),mt(0));hb.visible=false;hb.position.set(0,y,z2);hb.userData={bot:m,hd};c.g.add(hb);HB.push(hb)});
  m.hbs=HB.slice(-2);MINI.push(m);
 }
 burst(V(b.x,b.y+2.4,b.z),22,0xffe0a0,5,4,.14,.7,10);beep(160,.25);toast('¡Lula ha soltado 5 mini perros!')
}
function minisTick(dt){
 for(let i=MINI.length-1;i>=0;i--){const m=MINI[i],c=m.c;
  if(m.dead){m.dead+=dt;c.g.rotation.z=Math.min(1.5,m.dead*5);if(m.dead>1){sc.remove(c.g,c.sh);MINI.splice(i,1)}continue}
  m.life-=dt;
  if(m.hp<=0||m.life<=0){m.dead=.001;m.hbs.forEach(h=>{const j=HB.indexOf(h);if(j>=0)HB.splice(j,1)});burst(V(m.x,m.y+.6,m.z),8,m.snow?0xffffff:0xd9a066,3,4,.1,.6,12);continue}
  if(m.snow){const dx=P.x-m.x,dz=P.z-m.z,dp=Math.hypot(dx,dz)||1,tgt=P.hp>0&&!P.bus&&dp<70;m.cd-=dt;
   const sp=tgt&&dp>13?5.5:tgt&&dp<7?-3:0;m.vx+=((dx/dp)*sp-m.vx)*Math.min(1,6*dt);m.vz+=((dz/dp)*sp-m.vz)*Math.min(1,6*dt);
   m.x+=m.vx*dt;m.z+=m.vz*dt;trees(m);walls(m,m.y);bld(m,m.y);const g2=G(m.x,m.z,m.y);m.vy-=25*dt;m.y+=m.vy*dt;if(m.y<=g2||(m.y-g2<.6&&m.vy<=0)){m.y=g2;m.vy=0}
   if(tgt&&m.cd<=0&&dp<40){m.cd=1.7+Math.random()*.6;sbThrow(m.x,m.y+1.9,m.z,4)}
   c.g.rotation.y=Math.atan2(-dx,-dz);c.g.position.set(m.x,m.y,m.z);c.g.visible=dp<200;continue}
  const dx=P.x-m.x,dz=P.z-m.z,dp=Math.hypot(dx,dz)||1,tgt=P.hp>0&&!P.bus;
  m.cd-=dt;
  const sp=tgt&&dp>1.3?8.5:0;
  m.vx+=((dx/dp)*sp-m.vx)*Math.min(1,8*dt);m.vz+=((dz/dp)*sp-m.vz)*Math.min(1,8*dt);
  m.x+=m.vx*dt;m.z+=m.vz*dt;trees(m);walls(m,m.y);bld(m,m.y);
  const g2=G(m.x,m.z,m.y);m.vy-=25*dt;m.y+=m.vy*dt;if(m.y<=g2||(m.y-g2<.6&&m.vy<=0)){m.y=g2;m.vy=0}
  if(tgt&&dp<1.9&&Math.abs(P.y-m.y)<2.2&&m.cd<=0){m.cd=.7;PRAC||hurt(1);burst(V(P.x,P.y+1,P.z),3,0xffffff,2,2,.06,.3);beep(520,.04)}
  const ty=Math.atan2(-dx,-dz);let da=((ty-m.yaw+Math.PI*3)%(Math.PI*2))-Math.PI;m.yaw+=da*Math.min(1,10*dt);
  const hs=Math.hypot(m.vx,m.vz);m.ph+=hs*dt*2.2;const sw=Math.sin(m.ph)*Math.min(.8,hs*.12);
  c.fl.rotation.x=c.br.rotation.x=sw;c.fr.rotation.x=c.bl.rotation.x=-sw;c.tail.rotation.y=Math.sin(T*14+i)*.6;
  c.g.rotation.order='YXZ';c.g.rotation.y=m.yaw;c.g.position.set(m.x,m.y,m.z);c.sh.position.set(m.x,g2+.05,m.z);
  c.g.visible=c.sh.visible=dp<200;
 }
}

// ===== RADAR RADIAL DE SONIDO (máx. 5 iconos) =====
const RDR={p:new Map(),e:[],el:null,ct:0,RG:{step:8,chest:8,shot:10},CL:{step:'#ffffff',chest:'#ffcf3a',shot:'#ff3a3a'},PR:{shot:0,step:1,chest:2}};
const RICO={step:'<svg viewBox="0 0 24 24" fill="currentColor"><ellipse cx="8" cy="15" rx="3.2" ry="5"/><ellipse cx="16" cy="9" rx="3.2" ry="5"/><circle cx="6" cy="8" r="1.1"/><circle cx="8.5" cy="6.8" r="1.1"/><circle cx="14" cy="18" r="1.1"/><circle cx="16.5" cy="19" r="1.1"/></svg>',
 shot:'<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="7.5" r="4.3"/><path d="M3.5 21c0-5 3.8-8 8.5-8s8.5 3 8.5 8z"/></svg>',
 chest:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 10a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v1.5H3z"/><rect x="3" y="12.5" width="18" height="7.5" rx="1"/><rect x="10.3" y="10.5" width="3.4" height="4.4" rx=".8" fill="#000" fill-opacity=".65"/></svg>'};
(()=>{const st=document.createElement('style');st.textContent='#radar{position:fixed;left:50%;top:50%;width:0;height:0;pointer-events:none;z-index:6;display:none}body.ingame #radar{display:block}.rdi{position:absolute;left:0;top:0;width:38px;height:38px;margin:-19px 0 0 -19px;will-change:transform,opacity}.rdi .rg{position:absolute;inset:0;border-radius:50%;border:3px solid currentColor;background:rgba(8,8,20,.6);box-shadow:0 0 9px currentColor}.rdi .tp{position:absolute;inset:0}.rdi .tp svg{position:absolute;left:50%;top:-13px;margin-left:-7px;width:14px;height:12px;filter:drop-shadow(0 0 2px #000)}.rdi .ic{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}.rdi .ic svg{width:21px;height:21px}.rdi b{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font:900 13px/1 system-ui,sans-serif;text-shadow:0 0 3px #000,0 0 3px #000}';document.head.appendChild(st);const d=document.createElement('div');d.id='radar';document.body.appendChild(d);RDR.el=d})();
function radarPing(x,y,z,t,l,key){l=l||1.1;key=key||(t+Math.random());RDR.p.set(key,{x,y,z,t,l,m:l});if(RDR.p.size>80){const k0=RDR.p.keys().next().value;RDR.p.delete(k0)}}
function radarEl(i){let e=RDR.e[i];if(!e){e=document.createElement('div');e.className='rdi';e.innerHTML='<div class="rg"></div><div class="tp"><svg viewBox="0 0 14 12"><path d="M7 0 14 12 7 9 0 12Z" fill="currentColor"/></svg></div><div class="ic"></div><b></b>';e._tp=e.children[1];e._ic=e.children[2];e._b=e.children[3];e._t='';RDR.el.appendChild(e);RDR.e[i]=e}return e}
const CHSND=MRA.chest?new Audio(MRA.chest):null;if(CHSND){CHSND.loop=true;CHSND.volume=0}
function radarTick(dt){
 const on=started&&!over&&!paused&&!P.bus;
 if(!on){RDR.e.forEach(e=>e.style.display='none');RDR.p.clear();if(CHSND&&!CHSND.paused)CHSND.pause();return}
 for(const b of bots){if(b.boss||!b.team||b.dead||b.air||b.hp<=0||b.ride)continue;
  const hs=Math.hypot(b.vx||0,b.vz||0);if(hs<2.2)continue;
  b._rs=(b._rs??Math.random()*.4)-dt;
  if(b._rs<=0){b._rs=hs>5?.3:.42;if(Math.hypot(b.x-P.x,b.z-P.z)<RDR.RG.step)radarPing(b.x,b.y,b.z,'step',.9,'f'+b.name)}}
 REMOTES.forEach(rp=>{if(rp.dead||rp.bus||isAllyRemote(rp))return;
  const hs=Math.hypot(rp.vx||0,rp.vz||0);if(hs<2.2)return;
  rp._rs=(rp._rs??Math.random()*.35)-dt;
  if(rp._rs<=0){rp._rs=hs>5?.3:.42;if(Math.hypot(rp.x-P.x,rp.z-P.z)<RDR.RG.step)radarPing(rp.x,rp.y,rp.z,'step',.9,'rf'+rp.id)}});
 let nd=1e9;RDR.ct-=dt;const em=RDR.ct<=0;if(em)RDR.ct=.8;
 CH.forEach((c,ci)=>{if(c.open)return;const d=Math.hypot(c.x-P.x,c.z-P.z);if(d<nd)nd=d;if(em&&d<RDR.RG.chest&&d>1.5)radarPing(c.x,c.y+.4,c.z,'chest',1,'c'+ci)});
 if(CHSND){if(nd<RDR.RG.chest&&audioEnabled&&sfxEnabled){CHSND.volume=Math.max(0,Math.min(1,Math.pow(1-nd/RDR.RG.chest,1.4)*.9));if(CHSND.paused)CHSND.play().catch(()=>{})}else if(!CHSND.paused)CHSND.pause()}
 const sy=Math.sin(P.yaw),cy=Math.cos(P.yaw),R=Math.min(innerWidth,innerHeight)*.17,L=[];
 for(const [k,p] of RDR.p){p.l-=dt;if(p.l<=0){RDR.p.delete(k);continue}
  const dx=p.x-P.x,dz=p.z-P.z,d=Math.hypot(dx,dz),rg=RDR.RG[p.t];if(d>=rg)continue;L.push({p,d,rg,dx,dz})}
 L.sort((a,b)=>RDR.PR[a.p.t]-RDR.PR[b.p.t]||a.d-b.d);
 let n=0;
 for(const q of L){if(n>=5)break;const p=q.p,dy=p.y-P.y,k=1-q.d/q.rg,a=Math.atan2(q.dx*cy-q.dz*sy,-q.dx*sy-q.dz*cy),e=radarEl(n++);
  const al=(.25+.75*Math.pow(k,.7))*Math.min(1,p.l/p.m*2),sz=.6+.9*k;
  if(e._t!==p.t){e._t=p.t;e._ic.innerHTML=RICO[p.t]}
  e.style.display='block';e.style.color=RDR.CL[p.t];e.style.opacity=al.toFixed(2);
  e.style.transform='translate('+(Math.sin(a)*R).toFixed(1)+'px,'+(-Math.cos(a)*R).toFixed(1)+'px) scale('+sz.toFixed(2)+')';
  e._tp.style.transform='rotate('+a.toFixed(3)+'rad)';
  e._b.textContent=dy>2.5?'▲':dy<-2.5?'▼':'';e._b.style.margin=dy>0?'-31px 0 0 0':'31px 0 0 0'}
 for(let i=n;i<RDR.e.length;i++)RDR.e[i].style.display='none'
}

// ===== MODO DÚOS: nombre/vida del compañero y revivir =====
const aTag=document.createElement('div');aTag.style.cssText='position:fixed;left:0;top:0;pointer-events:none;z-index:6;display:none;font:800 13px system-ui,sans-serif;color:#fff;text-shadow:0 0 3px #000,0 0 3px #000;text-align:center;will-change:transform';document.body.appendChild(aTag);
const dMsg=document.createElement('div');dMsg.style.cssText='position:fixed;left:50%;top:22%;transform:translateX(-50%);pointer-events:none;z-index:7;display:none;text-align:center;font:900 20px system-ui,sans-serif;color:#ff5a5a;text-shadow:0 0 6px #000,0 0 3px #000';document.body.appendChild(dMsg);

// ===== ELIMINACIÓN, TARJETA DE MUERTE, ESPECTADOR Y FURGONETAS DE REINICIO (DÚOS) =====
var SPEC={rt:0,t:0,v:null},VRV={t:0};
function dHud(id,css){let e=document.getElementById(id);if(!e){e=document.createElement('div');e.id=id;e.style.cssText=css;document.body.appendChild(e)}return e}
function hideSpecHuds(){['specHud','vanHud','dth'].forEach(i=>{const e=document.getElementById(i);if(e)e.style.display='none'})}
function nearVan(x,z,r){let b=null,bd=r;for(const v of VANS){const d=Math.hypot(v.x-x,v.z-z);if(d<bd){bd=d;b=v}}return b}
function allyFell(b){if(mode!='duo'||PRAC||P.spec||P.down||over)return;toast('💀 ¡'+b.name+' ha caído! Llévalo a una furgoneta de reinicio y mantén E (7 s)');try{beep(180,.25)}catch(e){}}
function eliminated(){const al=duoAlly();
 if(mode=='duo'&&!PRAC&&al&&!al.dead&&al.hp>0&&!P.spec){
  P.spec=1;P.down=1;P.hp=1;P.sh=0;P.rv=0;mdown=false;aiming=false;SPEC.rt=0;SPEC.t=0;SPEC.v=null;
  if(DRV)vehExit(1);if(EMO.id>=0)stopEmote(1);if(al.ride){const v_=al.ride;al.ride=null;if(v_.ally===al)v_.ally=null}
  document.exitPointerLock&&document.exitPointerLock();
  deathCard(true)}
 else{P.down=0;end(false)}}
function specFollow(){const al=duoAlly();if(!al)return;P.x=al.x;P.y=al.y;P.z=al.z;P.vx=P.vz=P.vy=0;P.g=true;P.gh=al.y;P.use=0;P.c.g.visible=false;if(P.c.sh)P.c.sh.visible=false}
function respawnP(v,al){P.spec=0;P.down=0;P.hp=50;P.sh=0;P.rv=0;P.x=v.x+v.ox;P.z=v.z+v.oz;P.y=Math.max(H(P.x,P.z),v.y)+.1;P.vx=P.vz=P.vy=0;P.c.g.visible=true;if(P.c.sh)P.c.sh.visible=true;al.rv=null;
 burst(V(P.x,P.y+1,P.z),30,0x7ee8ff,6,5,.16,.9);toast('¡'+al.name+' te ha reiniciado en '+v.name+'!');try{jingle()}catch(e){}hideSpecHuds()}
function reviveAlly(al,v){al.dead=0;al.hp=50;al.sh=0;al.vx=al.vz=al.vy=0;al.x=v.x+v.ox;al.z=v.z+v.oz;al.y=Math.max(H(al.x,al.z),v.y)+.1;al.air=0;al.rv=null;al.stun=0;
 al.c.g.visible=true;if(al.c.sh)al.c.sh.visible=true;al.c.g.rotation.x=0;al.c.g.rotation.z=0;al.c.ch.visible=false;al.hbs.forEach(h=>{if(HB.indexOf(h)<0)HB.push(h)});
 burst(V(al.x,al.y+1,al.z),30,0x7ee8ff,6,5,.16,.9);toast('¡Has reiniciado a '+al.name+'!');try{jingle()}catch(e){}}
function vanTick(dt){const al=duoAlly(),h=dHud('vanHud','position:fixed;left:50%;bottom:150px;transform:translateX(-50%);z-index:7;pointer-events:none;font:800 15px system-ui,sans-serif;color:#fff;text-shadow:0 0 4px #000;text-align:center;display:none');
 if(!started||over||P.down||P.spec||P.bus||DRV||!al||!(al.dead||al.hp<=0)){VRV.t=0;h.style.display='none';return}
 const v=nearVan(P.x,P.z,5.5);if(!v){VRV.t=0;h.style.display='none';return}
 if(k.KeyE)VRV.t+=dt;else VRV.t=Math.max(0,VRV.t-dt*2);
 if(VRV.t>=7){VRV.t=0;h.style.display='none';reviveAlly(al,v);return}
 h.style.display='block';h.innerHTML='<div style="color:#7ee8ff">⟳ FURGONETA DE REINICIO · '+v.name+'</div><div>'+(VRV.t>0?'Reiniciando a '+al.name+'… '+(7-VRV.t).toFixed(1)+' s':'Mantén <b>E</b> para reiniciar a '+al.name+' (7 s)')+'</div><div style="width:230px;height:8px;margin:6px auto 0;background:#0009;border-radius:4px;overflow:hidden"><b style="display:block;height:100%;width:'+Math.min(100,VRV.t/7*100)+'%;background:linear-gradient(#9ff3ff,#1fb6e0)"></b></div>'}
function specTick(dt){const al=duoAlly();
 if(!al||al.dead||al.hp<=0){P.spec=0;P.down=0;P.hp=0;hideSpecHuds();end(false);return}
 SPEC.t-=dt;
 if(SPEC.t<=0||!SPEC.v){SPEC.t=1.5;let best=null,bd=1e12;for(const v of VANS){const out=Math.hypot(v.x,v.z)-(SR-14),d=Math.hypot(v.x-al.x,v.z-al.z)+(out>0?1e6+out*100:0);if(d<bd){bd=d;best=v}}if(best!==SPEC.v)SPEC.rt=0;SPEC.v=best}
 const v=SPEC.v;al.rv=v;const dd=Math.hypot(v.x-al.x,v.z-al.z);
 if(dd<3.8)SPEC.rt+=dt;else SPEC.rt=Math.max(0,SPEC.rt-dt*2);
 if(SPEC.rt>=7){respawnP(v,al);return}
 const h=dHud('specHud','position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:7;pointer-events:none;font:800 15px system-ui,sans-serif;color:#fff;text-shadow:0 0 4px #000;text-align:center;background:#1a0c3acc;border:1px solid #a45bff88;border-radius:12px;padding:10px 20px;min-width:300px');
 h.style.display='block';
 h.innerHTML='<div style="font-size:12px;letter-spacing:2px;color:#cfa8ff">👁 VIENDO A TU COMPAÑERO</div><div style="font-size:20px">'+al.name+'</div><div style="color:#7ee8ff;margin-top:4px">'+(SPEC.rt>0?'⟳ Reiniciándote… '+(7-SPEC.rt).toFixed(1)+' s':'⟳ Va a la furgoneta de '+v.name+' ('+Math.round(dd)+' m)')+'</div><div style="width:100%;height:7px;margin-top:5px;background:#0009;border-radius:4px;overflow:hidden"><b style="display:block;height:100%;width:'+Math.min(100,SPEC.rt/7*100)+'%;background:linear-gradient(#9ff3ff,#1fb6e0)"></b></div><div style="font-size:11px;opacity:.7;margin-top:4px">Esc: menú</div>'}
function goReplay(){showLdr('CARGANDO MINI ROYALE...','Preparando nueva partida...');net.leaveMatch();triggerCloudSave(true);try{sessionStorage.setItem('mr_replay',JSON.stringify({mode,nb:NBOT,storm:cityStormOn}));sessionStorage.setItem('mr_back','1')}catch(e){}setTimeout(()=>location.reload(),260)}
function goLobby(){showLdr('CARGANDO MINI ROYALE...','Volviendo a la sala...');net.leaveMatch();triggerCloudSave(true);try{sessionStorage.setItem('mr_back','1')}catch(e){}setTimeout(()=>location.reload(),260)}
function deathCard(spec){
 if(!document.getElementById('dthCss')){const s=document.createElement('style');s.id='dthCss';s.textContent=`
#dth{position:fixed;inset:0;z-index:60;display:none;flex-direction:column;justify-content:space-between;align-items:center;color:#fff;font-family:system-ui,sans-serif;background:radial-gradient(ellipse at center,rgba(70,30,130,.25) 20%,rgba(30,10,70,.78) 100%);text-shadow:0 2px 6px #000a;animation:dthIn .35s ease-out}
@keyframes dthIn{from{opacity:0;transform:scale(1.04)}to{opacity:1;transform:none}}
#dth .dtop{margin-top:3vh;text-align:center}#dth .dtop small{display:block;font:800 18px system-ui;letter-spacing:6px;color:#e3ceff}
#dth .dtop b{display:block;font:900 clamp(54px,11vw,104px)/1 system-ui;font-style:italic;letter-spacing:2px;color:#fff;text-shadow:0 0 28px #b36bff,0 4px 0 #5b2aa0}
#dth .dtop em{display:block;font:700 16px system-ui;max-width:520px;margin:6px auto 0;color:#ddd}
#dth .dmid{display:flex;flex-direction:column;align-items:center;gap:12px}
#dth canvas{width:min(230px,52vw);height:min(230px,52vw);border-radius:14px;border:2px solid #b98bff;box-shadow:0 0 24px #7b3bd088;background:#0d1b33}
#dth .dcap{font:700 13px system-ui;color:#d9c2ff}
#dth .dbt{display:flex;gap:14px;flex-wrap:wrap;justify-content:center}
#dth button{font:900 17px system-ui;letter-spacing:1px;padding:14px 26px;border-radius:12px;border:0;cursor:pointer;color:#fff;background:#2b2150;box-shadow:inset 0 0 0 2px #b98bff,0 6px 18px #0008;transition:transform .12s,filter .12s}
#dth button:hover{transform:translateY(-2px);filter:brightness(1.2)}#dth button.pri{background:linear-gradient(#ffe45c,#ffb21a);color:#2a1700;box-shadow:0 6px 18px #0008}
#dth .drw{font:600 12px system-ui;color:#cbb8ee}
#dth .dbar{width:100%;display:flex;align-items:center;justify-content:center;gap:clamp(10px,3vw,34px);padding:12px 18px;background:linear-gradient(transparent,rgba(10,4,30,.85));flex-wrap:wrap}
#dth .dhp{width:150px;font:800 12px system-ui}#dth .dhp i{display:block;height:7px;margin-top:3px;background:#0009;border-radius:4px;overflow:hidden}#dth .dhp i b{display:block;height:100%}
#dth .dby{text-align:center}#dth .dby small{display:block;font:800 13px system-ui;letter-spacing:3px;color:#e3ceff}#dth .dby b{font:900 clamp(24px,5vw,40px) system-ui;font-style:italic;letter-spacing:1px}
#dth .dwp{font:800 15px system-ui;text-align:right;min-width:120px}`;document.head.appendChild(s)}
 let e=document.getElementById('dth');if(!e){e=document.createElement('div');e.id='dth';document.body.appendChild(e)}
 const lk=LK||{nm:'un peligro del mapa'},b=lk.b,hp=b?Math.max(1,Math.ceil(b.hp)):0,sh=b?Math.max(0,Math.ceil(b.sh||0)):0,wn=b&&W[b.gi]?W[b.gi].n:(lk.nm=='La tormenta'?'Tormenta':lk.nm=='La caída'?'Caída':'—');
 const al=duoAlly(),showMap=mode=='duo'&&al;
 const top=spec?'<small>TE HAN ELIMINADO</small><b>¡CAÍSTE!</b><em>Tu compañero sigue en pie: irá a una furgoneta de reinicio para revivirte.</em>':'<small>HAS QUEDADO</small><b>#'+PLACE+'</b>';
 const bars=b?'<div class="dhp">LE DEJASTE CON · '+hp+' ❤<i><b style="width:'+Math.min(100,hp)+'%;background:linear-gradient(#8ff06a,#38b52a)"></b></i><i><b style="width:'+Math.min(100,sh*2)+'%;background:linear-gradient(#6fd0ff,#1f86f0)"></b></i></div>':'<div class="dhp"></div>';
 e.innerHTML='<div class="dtop">'+top+'</div><div class="dmid">'+(showMap?'<canvas id="dthMap" width="460" height="460"></canvas><div class="dcap">📍 '+(spec?'Así está tu compañero ('+al.name+')':'Dónde estaba tu compañero ('+al.name+')')+'</div>':'')+
 '<div class="dbt">'+(spec?'<button id="dthSee">👁 VER A MI COMPAÑERO</button>':'')+'<button class="pri" id="dthRe">VOLVER A JUGAR</button><button id="dthLb">IR A LA SALA</button></div>'+(spec?'':'<div class="drw">Monedas +'+P.earn+' · XP del Pase +'+bpGain+'</div>')+'</div>'+
 '<div class="dbar">'+bars+'<div class="dby"><small>ELIMINADO POR</small><b>'+lk.nm+'</b></div><div class="dwp">'+(b?'🔫 ':'')+wn+'</div></div>';
 e.style.display='flex';
 $('dthRe').onclick=goReplay;$('dthLb').onclick=goLobby;
 const see=document.getElementById('dthSee');if(see)see.onclick=()=>{e.style.display='none';if(inputMgr.mode==='keyboard')try{const ac=getActiveCanvas();ac.requestPointerLock&&ac.requestPointerLock()}catch(x){}};
 if(showMap){try{if(!MAPBG)MAPBG=bakeMap();const cv=$('dthMap'),g=cv.getContext('2d'),S=460,k_=S/(2*R*1.08),f=(x,z)=>[S/2+x*k_,S/2+z*k_];g.drawImage(MAPBG,0,0,S,S);
  g.strokeStyle='#d27aff';g.lineWidth=4;g.beginPath();g.arc(S/2,S/2,SR*k_,0,6.283);g.stroke();
  VANS.forEach(v=>{const s=f(v.x,v.z);g.fillStyle='#0b3a52';g.strokeStyle='#7ee8ff';g.lineWidth=3;g.beginPath();g.arc(s[0],s[1],11,0,6.283);g.fill();g.stroke();g.fillStyle='#bdf6ff';g.font='bold 17px system-ui';g.textAlign='center';g.fillText('⟳',s[0],s[1]+6)});
  const d=f(P.x,P.z);g.strokeStyle='#ff4a4a';g.lineWidth=5;g.beginPath();g.moveTo(d[0]-8,d[1]-8);g.lineTo(d[0]+8,d[1]+8);g.moveTo(d[0]+8,d[1]-8);g.lineTo(d[0]-8,d[1]+8);g.stroke();
  const a=f(al.x,al.z);g.fillStyle='#7dff6a';g.strokeStyle='#000';g.lineWidth=3;g.beginPath();g.arc(a[0],a[1],10,0,6.283);g.fill();g.stroke();g.font='900 15px system-ui';g.textAlign='center';g.lineWidth=4;g.strokeStyle='#000';g.strokeText(al.name,a[0],a[1]-16);g.fillStyle='#fff';g.fillText(al.name,a[0],a[1]-16)}catch(x){}}
}
function duoAlly(){return mode=='duo'?bots.find(b=>!b.team&&!b.boss):null}
function goDown(){P.down=1;P.hp=30;P.sh=0;P.rv=0;mdown=false;if(DRV)vehExit(1);if(EMO.id>=0)stopEmote(1);toast('¡Estás tumbado! Tu compañero puede revivirte')}
function allyHud(){const al=duoAlly();if(!al)return'';const hp=Math.max(0,Math.ceil(al.hp)),sh=Math.max(0,Math.ceil(al.sh||0));return `<div style="margin-top:5px;width:150px;font:700 11px system-ui,sans-serif;color:#fff;text-shadow:0 0 3px #000">${al.name}${al.dead||al.hp<=0?' · caído':''} <span style="opacity:.8">${hp} | 100</span><div style="height:6px;margin-top:2px;background:#0009;border-radius:3px;overflow:hidden"><b style="display:block;height:100%;width:${Math.min(100,hp)}%;background:linear-gradient(#8ff06a,#38b52a)"></b></div><div style="height:4px;margin-top:2px;background:#0009;border-radius:3px;overflow:hidden"><b style="display:block;height:100%;width:${Math.min(100,sh*2)}%;background:linear-gradient(#6fd0ff,#1f86f0)"></b></div></div>`}
function duoTick(dt){
 const al=duoAlly();
 if(!al||al.air||al.dead||al.hp<=0||!started||over){aTag.style.display='none'}
 else{const v=projectWorldToScreen(al.x,al.y+2.5,al.z,_projV);if(v.z>1||P.bus){aTag.style.display='none'}else{aTag.style.display='block';aTag.textContent=al.name;aTag.style.transform='translate('+((v.x*.5+.5)*innerWidth).toFixed(0)+'px,'+((-v.y*.5+.5)*innerHeight).toFixed(0)+'px) translate(-50%,-100%)'}}
 if(P.spec){dMsg.style.display='none';specTick(dt);return}
 if(!P.down)vanTick(dt);
 if(!P.down){dMsg.style.display='none';return}
 P.hp-=dt;
 if(!al||al.dead||al.hp<=0){P.down=0;P.hp=0;dMsg.style.display='none';end(false);return}
 if(P.hp<=0){dMsg.style.display='none';eliminated();return}
 if(Math.hypot(al.x-P.x,al.z-P.z)<2.8&&Math.abs(al.y-P.y)<2.5)P.rv+=dt;else P.rv=Math.max(0,P.rv-dt*2);
 if(P.rv>=4){P.down=0;P.rv=0;P.hp=40;dMsg.style.display='none';toast('¡'+al.name+' te ha revivido!');return}
 dMsg.style.display='block';dMsg.innerHTML='ESTÁS TUMBADO · '+Math.ceil(P.hp)+' s'+(P.rv>0?'<br><span style="font-size:14px;color:#8ff06a">Reviviendo… '+Math.round(P.rv/4*100)+'%</span>':'<br><span style="font-size:14px;color:#fff">'+al.name+' viene a revivirte</span>')
}

// ===== TORMENTA: RAYOS Y TINTE MORADO =====
const BOLTS=[],BOLTG=new THREE.CylinderGeometry(1,1,1,5),UPV=new THREE.Vector3(0,1,0);let bolt_t=1,flashA=0,tintA=0;
const flashEl=document.createElement('div');flashEl.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:5;opacity:0;background:radial-gradient(circle,#e3c8ff 0%,#a45bff 55%,#4b1190 100%);mix-blend-mode:screen';document.body.appendChild(flashEl);
const tintEl=document.createElement('div');tintEl.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:4;opacity:0;background:radial-gradient(ellipse at center,rgba(130,50,210,.10) 30%,rgba(90,20,170,.6) 100%)';document.body.appendChild(tintEl);
function thunder(dp){try{if(!AC||AC.state!=='running'||!noiseBuffer||!audioEnabled||!sfxEnabled)return;const t0=AC.currentTime+Math.min(1.6,dp/340),g=AC.createGain(),f=AC.createBiquadFilter(),s=AC.createBufferSource();s.buffer=noiseBuffer;f.type='lowpass';f.frequency.setValueAtTime(900,t0);f.frequency.exponentialRampToValueAtTime(90,t0+1.6);const v=Math.max(.04,.55*(1-dp/420));g.gain.setValueAtTime(.0001,t0);g.gain.exponentialRampToValueAtTime(v,t0+.03);g.gain.exponentialRampToValueAtTime(.0001,t0+1.8);s.connect(f);f.connect(g);g.connect(AC.destination);s.start(t0,Math.random()*.1);s.stop(t0+1.9)}catch(e){}}
function strike(x,z){
 const dp=Math.hypot(x-P.x,z-P.z),pw=1+dp/50,y0=Math.max(H(x,z),-.3),N=14,pts=[],tx=x+(Math.random()-.5)*14,tz=z+(Math.random()-.5)*14;
 pts.push(V(tx,135,tz));
 for(let i=1;i<N;i++){const f=i/N,j=9*(1-f*.6);pts.push(V(tx+(x-tx)*f+(Math.random()-.5)*j,135+(y0-135)*f,tz+(z-tz)*f+(Math.random()-.5)*j))}
 pts.push(V(x,y0,z));
 const grp=new THREE.Group(),mc=new THREE.MeshBasicMaterial({color:0xf3e3ff,transparent:true,opacity:1,fog:false,depthWrite:false,blending:THREE.AdditiveBlending}),mg=new THREE.MeshBasicMaterial({color:0xa24bff,transparent:true,opacity:.5,fog:false,depthWrite:false,blending:THREE.AdditiveBlending});
 for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],d=b.clone().sub(a),L=d.length(),mid=a.clone().add(b).multiplyScalar(.5),dn=d.clone().normalize();
  [[mc,.28],[mg,1.1]].forEach(([m,r])=>{const s=new THREE.Mesh(BOLTG,m);s.position.copy(mid);s.scale.set(r*pw,L,r*pw);s.quaternion.setFromUnitVectors(UPV,dn);grp.add(s)})}
 sc.add(grp);BOLTS.push({g:grp,mc,mg,l:.34,m:.34});
 burst(V(x,y0+.3,z),14,0xc78bff,5,6,.18,.5,10);
 flashA=Math.max(flashA,Math.max(0,1-dp/260)*.5+.1);
 if(dp<5&&!PRAC&&P.hp>0)hurt(12,'Un rayo de la tormenta')
}
function stormFx(dt){
 if(TRIAD.active||(CITY.active&&!CITY.stormOn)){flashA=0;tintA=0;flashEl.style.opacity='0';tintEl.style.opacity='0';return}
 storm.material.opacity=.34+.07*Math.sin(T*1.7);storm2.material.opacity=.2+.06*Math.sin(T*.9+1);
 for(let i=BOLTS.length-1;i>=0;i--){const b=BOLTS[i];b.l-=dt;const f=Math.max(0,b.l/b.m);b.mc.opacity=f*(Math.sin(b.l*90)>-.3?1:.35);b.mg.opacity=.55*f;if(b.l<=0){sc.remove(b.g);b.mc.dispose();b.mg.dispose();BOLTS.splice(i,1)}}
 flashA*=Math.exp(-6*dt);flashEl.style.opacity=flashA<.01?0:flashA.toFixed(3);
 const sx=CITY.active?CITY.capX:0,sz=CITY.active?CITY.capZ:0;
 const out=Math.hypot(P.x-sx,P.z-sz)>SR&&!P.bus;tintA+=((out?1:0)-tintA)*Math.min(1,3*dt);tintEl.style.opacity=tintA<.01?0:tintA.toFixed(3);
 bolt_t-=dt;
 if(bolt_t<=0){bolt_t=.3+Math.random()*.8;const r=Math.random();let x,z;
  if(out&&r<.4){const a=Math.random()*6.28,d=2+Math.random()*32;x=P.x+Math.cos(a)*d;z=P.z+Math.sin(a)*d}
  else if(r<.75){const a=Math.atan2(P.z-sz,P.x-sx)+(Math.random()-.5)*2.4,rr=SR+(Math.random()-.4)*14;x=sx+Math.cos(a)*rr;z=sz+Math.sin(a)*rr}
  else{const a=Math.random()*6.28,rr=SR+10+Math.random()*Math.max(20,(CITY.active?CITY.limit:480)-SR);x=sx+Math.cos(a)*rr;z=sz+Math.sin(a)*rr}
  strike(x,z)}
}

// ===== GRANADAS, COMERCIANTES, SUMINISTROS, MUÑECO DE NIEVE =====
P.gren=0;P.shock=0;P.grap=0;
const GR=[],SPK=[],SDR=[],SNB=[],SN={m:null},MOBI=[];let xi=0,gHud=null,shopEl=null,shopNear=null,shopTxt='',sdT=28,sdN=0;
const GRG=new THREE.SphereGeometry(.2,12,10),GRM={f:tm(0x2f5d2a,'metal'),s:new THREE.MeshBasicMaterial({color:0x3fe0ff})},PRC={venda:20,escudo:30,gren:25,shock:35};
function grHud(){if(!gHud){gHud=document.createElement('div');gHud.style.cssText='position:fixed;left:14px;bottom:176px;z-index:6;pointer-events:none;font:800 14px system-ui,sans-serif;color:#fff;text-shadow:0 0 3px #000,0 0 3px #000;display:none;line-height:1.5';document.body.appendChild(gHud)}gHud.innerHTML=P.grap>0?'🪝 <b>X</b> Lanzaventosas ×'+P.grap:''}
function mkGpk(x,z,t,n,y){const h=y===undefined?H(x,z):y;if(y===undefined&&(h<1.8||h>9||BL.some(q=>Math.abs(x-q.x)<q.hx+1&&Math.abs(z-q.z)<q.hz+1)))return null;const g=new THREE.Group(),col=t=='s'?0x3fe0ff:0xff8a2a,m=new THREE.Mesh(new THREE.SphereGeometry(.38,14,12),tm(t=='s'?0x2aa8c4:0x3f6b34,'metal'));m.position.y=.9;g.add(m);const rg=new THREE.Mesh(new THREE.TorusGeometry(.3,.06,6,14),new THREE.MeshBasicMaterial({color:col}));rg.position.y=1.3;rg.rotation.x=Math.PI/2;g.add(rg);const bm=new THREE.Mesh(BG,new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.3,depthWrite:false}));bm.position.y=3;g.add(bm);g.position.set(x,h,z);sc.add(g);const o={g,m,x,z,y:h,t,n:n||1,taken:0};SPK.push(o);return o}
function throwG(t){return;if(t=='s'?P.shock<=0:P.gren<=0||DRV)return;if(DRV||P.down)return;if(t=='s')P.shock--;else P.gren--;const d=new THREE.Vector3();cam.getWorldDirection(d);const m=new THREE.Mesh(GRG,t=='s'?GRM.s:GRM.f);sc.add(m);GR.push({m,t,x:P.x+d.x*.8,y:P.y+1.5+d.y*.8,z:P.z+d.z*.8,vx:d.x*19+P.vx*.3,vy:d.y*19+4.5,vz:d.z*19+P.vz*.3,f:t=='s'?1.5:2.3});beep(300,.06);grHud()}
function aoeHit(b,dmg,s,k,x,z,d){dmg=Math.round(dmg);let r=dmg;if(b.sh>0){const a=Math.min(b.sh,r);b.sh-=a;r-=a}b.hp-=r;dmgNum(V(b.x,b.y+1.6,b.z),dmg,s?'blue':'gold');hitFx(0,b.hp<=0,0);const dd=d||1;b.vx=(b.vx||0)+(b.x-x)/dd*(s?3:9);b.vz=(b.vz||0)+(b.z-z)/dd*(s?3:9)}
function explode(o){const x=o.x,y=o.y,z=o.z,s=o.t=='s',Rr=s?9:7;
 burst(V(x,y+.3,z),s?30:26,s?0x7ff0ff:0xffa030,9,7,.35,.7,8);burst(V(x,y+.3,z),10,0x444444,3,4,.5,1.1,-1);beep(s?900:90,.3);
 for(const b of bots){if(b.dead||b.air||b.hp<=0||(!b.team&&!b.boss))continue;const d=Math.hypot(b.x-x,b.z-z);if(d>Rr||Math.abs(b.y-y)>Rr*.7)continue;const k=1-d/Rr;ach.unlock('first_hit');if(s&&!b.boss)b.stun=4.2;aoeHit(b,s?18*k+6:95*k+8,s,k,x,z,d);b.vy=s?3:6;
  if(!b.boss&&b.hp<=0&&!b.rw){b.rw=1;P.coins+=5;P.earn+=5;coinsUpd();onKill();killFx(b,s?'Granada de choque':'Granada')}}
 for(const m of MINI){if(m.dead)continue;const d=Math.hypot(m.x-x,m.z-z);if(d<Rr){m.hp-=s?30:120;dmgNum(V(m.x,m.y+1,m.z),s?30:120,'white')}}
 const sn=SN.m;if(sn&&!sn.dead){const d=Math.hypot(sn.x-x,sn.z-z);if(d<Rr+2){const dm=Math.round(s?20:90*(1-d/(Rr+2))+10);sn.hp-=dm;dmgNum(V(sn.x,sn.y+6,sn.z),dm,'gold')}}
 const dp=Math.hypot(P.x-x,P.z-z);if(!s&&dp<Rr&&Math.abs(P.y-y)<Rr*.7&&!PRAC&&P.hp>0)hurt(Math.round(60*(1-dp/Rr)+5)) }
function buy(w){let c=PRC[w];const s=cur();if(w=='up'){if(!s||esCura(s)){toast('Equipa un arma (1-5) para mejorarla');return}if(s.r>=5){toast('Esa arma ya está al máximo');return}c=40*(s.r+1)}
 if(P.wood<c){toast('Te faltan materiales 🪵 (necesitas '+c+')');return}
 P.wood-=c;
 const give=(t,n)=>{const left=giveHeal(t,n);if(left){const i=tool>0?tool-1:0,o=SLOT[i];if(o)dropWorldLoot(P.x+1.6,P.z+1.6,o.t,P.gh,o.r,isHealType(o.t)?o.a:undefined);SLOT[i]={t,r:0,a:Math.min(left,HEAL[t].max)};if(!buildMode&&(tool==0||tool-1==i)){tool=i+1;P.rl=0;showGun(P.c,curT())}}};
 if(w=='venda')give(5,2);else if(w=='escudo')give(6,1);else if(w=='gren'){P.gren++;grHud()}else if(w=='shock'){P.shock++;grHud()}else if(w=='up'){s.r++;toast('Arma mejorada a '+RARITIES[s.r][0])}
 note(784,.12);setTimeout(()=>note(1046,.18),90)}
function mkMobi(x,z,y){const g=new THREE.Group(),bd=new THREE.Mesh(new THREE.BoxGeometry(.28,.34,.9),tm(0x8d939e,'metal'));bd.position.y=1;g.add(bd);const gp=new THREE.Mesh(new THREE.BoxGeometry(.22,.4,.24),tm(0x3b3b44,'metal'));gp.position.set(0,.7,.3);g.add(gp);const cup=new THREE.Mesh(new THREE.SphereGeometry(.26,10,8,0,6.283,0,1.6),new THREE.MeshStandardMaterial({color:0xd0302a,roughness:0.45,metalness:0.05}));cup.rotation.x=-Math.PI/2;cup.position.set(0,1,-.55);g.add(cup);const bm=new THREE.Mesh(BG,new THREE.MeshBasicMaterial({color:0xff7a2a,transparent:true,opacity:.35,depthWrite:false}));bm.position.y=3;g.add(bm);g.position.set(x,y,z);sc.add(g);MOBI.push({g,x,z,y,c:bd,taken:0})}
const GRP={on:0,t:0,tx:0,ty:0,tz:0,rope:null,cup:null};
function fireGrapFromSlot(){
 if(DRV||P.down||P.bus||GRP.on||P.cd>0)return;
 const d=new THREE.Vector3(),o=new THREE.Vector3();cam.getWorldDirection(d);cam.getWorldPosition(o);let hit=null;
 for(let t=1.5;t<=75;t+=.7){
  const x=o.x+d.x*t,y=o.y+d.y*t,z=o.z+d.z*t;
  const gh=TRIAD.active?triadHeight(x,z,y+.6):G(x,z,y+.6);
  let ok=y<=gh+.05;
  if(!ok&&TRIAD.active&&triadRayDist(o,d,t,-1)<t)ok=true;
  if(!ok&&!TRIAD.active)for(const s of SOL){if(Math.abs(x-s.x)<s.hx&&Math.abs(z-s.z)<s.hz&&y>s.bot&&y<s.top){ok=true;break}}
  if(!ok){for(const b of builds){if(Math.abs(x-b.x)<2.2&&Math.abs(z-b.z)<2.2&&y>=b.y&&y<=b.y+3.2){ok=true;break}}}
  if(ok){hit=[x,y,z];break}
 }
 if(!hit){toast('Nada a lo que engancharse (máx. 75 m)');beep(200,.05);return}
 P.cd=.35;GRP.on=1;GRP.t=0;GRP.tx=hit[0];GRP.ty=hit[1];GRP.tz=hit[2];
 if(!GRP.rope){GRP.rope=new THREE.Mesh(new THREE.CylinderGeometry(.04,.04,1,6),new THREE.MeshBasicMaterial({color:0xffd23f}));GRP.cup=new THREE.Mesh(new THREE.SphereGeometry(.22,10,8),new THREE.MeshBasicMaterial({color:0xd0302a}));sc.add(GRP.rope,GRP.cup)}
 GRP.rope.visible=GRP.cup.visible=true;beep(500,.08);
}
function fireGrap(){if(P.grap<=0){toast('Sin cargas de Lanzaventosas');return}if(DRV||P.down||P.bus||GRP.on)return;
 const d=new THREE.Vector3(),o=new THREE.Vector3();cam.getWorldDirection(d);cam.getWorldPosition(o);let hit=null;
 for(let t=1.5;t<=75;t+=.7){const x=o.x+d.x*t,y=o.y+d.y*t,z=o.z+d.z*t;let ok=y<=G(x,z,y+.6)+.05;if(!ok)for(const s of SOL){if(Math.abs(x-s.x)<s.hx&&Math.abs(z-s.z)<s.hz&&y>s.bot&&y<s.top){ok=true;break}}if(ok){hit=[x,y,z];break}}
 if(!hit){toast('Nada a lo que engancharse (máx. 75 m)');beep(200,.05);return}
 P.grap--;GRP.on=1;GRP.t=0;GRP.tx=hit[0];GRP.ty=hit[1];GRP.tz=hit[2];
 if(!GRP.rope){GRP.rope=new THREE.Mesh(new THREE.CylinderGeometry(.04,.04,1,6),new THREE.MeshBasicMaterial({color:0xffd23f}));GRP.cup=new THREE.Mesh(new THREE.SphereGeometry(.22,10,8),new THREE.MeshBasicMaterial({color:0xd0302a}));sc.add(GRP.rope,GRP.cup)}
 GRP.rope.visible=GRP.cup.visible=true;beep(500,.08);grHud()}
function grapTick(dt){if(!GRP.on)return;GRP.t+=dt;const px=P.x,py=P.y+1.3,pz=P.z,dx=GRP.tx-px,dy=GRP.ty-py,dz=GRP.tz-pz,L=Math.hypot(dx,dy,dz)||1;
 if(L<2.6||GRP.t>1.8||P.hp<=0||DRV||P.down){GRP.on=0;GRP.rope.visible=GRP.cup.visible=false;P.vx=dx/L*7;P.vz=dz/L*7;P.vy=Math.max(P.vy,5);return}
 const sp=Math.min(32,12+GRP.t*45);P.x+=dx/L*sp*dt;P.y+=dy/L*sp*dt;P.z+=dz/L*sp*dt;P.vy=0;P.g=false;
 const mx=(px+GRP.tx)/2,my=(py+GRP.ty)/2,mz=(pz+GRP.tz)/2;GRP.rope.position.set(mx,my,mz);GRP.rope.scale.set(1,L,1);GRP.rope.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(dx/L,dy/L,dz/L));GRP.cup.position.set(GRP.tx,GRP.ty,GRP.tz)}
function spawnDrop(){const a=Math.random()*6.28,r=Math.sqrt(Math.random())*Math.max(15,SR*.7),x=Math.cos(a)*r,z=Math.sin(a)*r,gy=H(x,z);if(gy<2||BL.some(q=>Math.abs(x-q.x)<q.hx+2&&Math.abs(z-q.z)<q.hz+2))return false;
 const kind=Math.random()<.5?'s':'w',col=kind=='s'?0x3fe0ff:0xffd23f,g=new THREE.Group(),box=new THREE.Mesh(new THREE.BoxGeometry(1.4,1.1,1.4),lam(kind=='s'?0x2a7aa8:0x9a6b1f,TX.tablas));box.position.y=.55;g.add(box);const band=new THREE.Mesh(new THREE.BoxGeometry(1.46,.22,1.46),new THREE.MeshBasicMaterial({color:col}));band.position.y=.6;g.add(band);
 const ch=new THREE.Mesh(new THREE.SphereGeometry(2.6,16,8,0,6.283,0,1.5),lam(kind=='s'?0x3fe0ff:0xff5a3a,TX.tela,{side:THREE.DoubleSide}));ch.position.y=4.4;g.add(ch);
 const bm=new THREE.Mesh(BG,new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.35,depthWrite:false}));bm.scale.y=14;bm.position.y=40;g.add(bm);
 g.position.set(x,140,z);sc.add(g);SDR.push({g,x,z,y:140,gy,kind,ch,land:0,taken:0,box});toast(kind=='s'?'📦 ¡Cae un suministro de curas! Sigue el rayo cian':'📦 ¡Cae un suministro con un arma legendaria! Sigue el rayo dorado');return true}
const SN_WM=new THREE.MeshStandardMaterial({color:0xf4f8ff,roughness:0.74,metalness:0.02,envMapIntensity:0.65}),SN_BALL=new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.72,metalness:0.02,envMapIntensity:0.6});
const SN_BALL_GEO_LG=new THREE.SphereGeometry(.45,8,8),SN_BALL_GEO_SM=new THREE.SphereGeometry(.3,8,8);
function snInit(){if(!XM.ok)return;const g=new THREE.Group(),wm=SN_WM;
 const b1=new THREE.Mesh(new THREE.SphereGeometry(2.6,20,16),wm);b1.position.y=2.4;b1.castShadow=true;g.add(b1);const b2=new THREE.Mesh(new THREE.SphereGeometry(1.9,18,14),wm);b2.position.y=5.6;b2.castShadow=true;g.add(b2);const hd=new THREE.Mesh(new THREE.SphereGeometry(1.4,18,14),wm);hd.position.y=8.2;hd.castShadow=true;g.add(hd);
 const blk=new THREE.MeshBasicMaterial({color:0x111111}),red=new THREE.MeshBasicMaterial({color:0xff2a2a});
 [-.5,.5].forEach(s=>{const e=new THREE.Mesh(new THREE.SphereGeometry(.22,8,8),red);e.position.set(s,8.45,-1.28);g.add(e);const br=new THREE.Mesh(new THREE.BoxGeometry(.85,.16,.12),blk);br.position.set(s,8.9,-1.3);br.rotation.z=s>0?.5:-.5;g.add(br)});
 const nose=new THREE.Mesh(new THREE.ConeGeometry(.22,1.1,8),new THREE.MeshStandardMaterial({color:0xff8a1f,roughness:0.68}));nose.rotation.x=-Math.PI/2;nose.position.set(0,8.1,-1.75);g.add(nose);
 for(let k=-2;k<=2;k++){const c=new THREE.Mesh(new THREE.SphereGeometry(.14,6,6),blk);c.position.set(k*.3,7.8-.4*(k/2)*(k/2)*1.5,-1.3);g.add(c)}
 const scf=new THREE.Mesh(new THREE.TorusGeometry(1.35,.35,8,16),lam(0xd0302a,TX.tela));scf.rotation.x=Math.PI/2;scf.position.y=6.9;g.add(scf);
 [-1,1].forEach(s=>{const a=new THREE.Mesh(new THREE.CylinderGeometry(.12,.16,3.4,6),lam(0x5a3a1e,TX.corteza));a.position.set(s*3.1,6.3,0);a.rotation.z=s*.9;g.add(a)});
 const x=XM.x+9,z=XM.z+3,y=XM.y;g.position.set(x,y,z);sc.add(g);
 const m={name:'Muñeco de nieve',sn:1,c:{g},x,z,y,hp:450,sh:0,team:97,rw:1,hit:0,vx:0,vz:0,bc:0xf4f8ff,dead:0,cd:2.5,sw:4};
 [[4.8,5.6,4.8,2.8,0],[3.2,3.2,3.2,8,1]].forEach(([w,h,d,yy,hd_])=>{const hb=new THREE.Mesh(bx(w,h,d),mt(0));hb.visible=false;hb.position.y=yy;hb.userData={bot:m,hd:hd_};g.add(hb);HB.push(hb)});m.hbs=HB.slice(-2);SN.m=m}
function snTick(dt){const m=SN.m;if(!m)return;const c=m.c.g,d=Math.hypot(P.x-m.x,P.z-m.z);c.visible=d<230;bossFight(!m.dead&&m.hp>0&&d<75&&P.hp>0&&!P.bus&&!over,'S');if(bossOn&&bossWho=='S'){$('bbf').style.width=Math.max(0,m.hp/450*100)+'%';setH('bbn',Math.ceil(Math.max(0,m.hp))+' | 450')}if(!m.dead&&m.hp>0&&m.hp<=[340,230,115][m.ms||0]){m.ms=(m.ms||0)+1;spawnMiniSnow(m)}
 if(m.dead){m.dead+=dt;c.scale.setScalar(Math.max(.01,1-m.dead*.8));if(m.dead>1.3){sc.remove(c);SN.m=null}return}
 if(m.hp<=0){m.dead=.001;ach.unlock('boss_slayer');MINI.forEach(mm=>{if(mm.snow)mm.life=0});m.hbs.forEach(h=>{const j=HB.indexOf(h);if(j>=0)HB.splice(j,1)});burst(V(m.x,m.y+4,m.z),40,0xffffff,8,6,.4,1.2,10);beep(120,.4);toast('¡Muñeco de nieve derrotado! Ha soltado el Lanzaventosas');mkMobi(m.x,m.z,m.y);return}
 if(d<60&&P.hp>0&&!P.bus){const ty=Math.atan2(-(P.x-m.x),-(P.z-m.z));c.rotation.y+=(((ty-c.rotation.y+Math.PI*3)%(Math.PI*2))-Math.PI)*Math.min(1,4*dt);
  m.cd-=dt;if(m.cd<=0){m.cd=m.hp<225?1.0:1.6;const sx=m.x,sy=m.y+8,sz=m.z,t=Math.max(.4,Math.hypot(P.x-sx,P.z-sz)/24),tx=P.x+P.vx*t*.5,tz=P.z+P.vz*t*.5,ty2=P.y+1.1,mm=new THREE.Mesh(SN_BALL_GEO_LG,SN_BALL);mm.position.set(sx,sy,sz);sc.add(mm);SNB.push({m:mm,x:sx,y:sy,z:sz,vx:(tx-sx)/t,vy:(ty2-sy)/t+7*t,vz:(tz-sz)/t,l:4});beep(260,.05)}
  m.sw-=dt;if(m.sw<=0&&d<7){m.sw=3.5;burst(V(m.x,m.y+.5,m.z),30,0xe8f4ff,9,2,.3,.6,2);if(!PRAC&&P.y-m.y<2.5)hurt(14);beep(100,.2)}}}
function sbThrow(sx,sy,sz,dmg){const t=Math.max(.4,Math.hypot(P.x-sx,P.z-sz)/20),tx=P.x+P.vx*t*.4,tz=P.z+P.vz*t*.4,mm=new THREE.Mesh(SN_BALL_GEO_SM,SN_BALL);mm.position.set(sx,sy,sz);sc.add(mm);SNB.push({m:mm,x:sx,y:sy,z:sz,vx:(tx-sx)/t,vy:(P.y+1.1-sy)/t+7*t,vz:(tz-sz)/t,l:4,d:dmg});beep(300,.04)}
function spawnMiniSnow(b){
 for(let i=0;i<3;i++){const g=new THREE.Group(),wm=SN_WM;
  [[.55,.55],[.4,1.3],[.3,1.85]].forEach(([r,y])=>{const s=new THREE.Mesh(new THREE.SphereGeometry(r,12,10),wm);s.position.y=y;s.castShadow=true;g.add(s)});
  const ns=new THREE.Mesh(new THREE.ConeGeometry(.08,.4,6),new THREE.MeshStandardMaterial({color:0xff8a1f,roughness:0.68}));ns.rotation.x=-Math.PI/2;ns.position.set(0,1.85,-.4);g.add(ns);
  const hat=new THREE.Mesh(new THREE.CylinderGeometry(.22,.28,.32,8),new THREE.MeshStandardMaterial({color:0x222222,roughness:0.85}));hat.position.y=2.2;g.add(hat);
  const a=i/3*6.283+Math.random(),r=3+Math.random()*2,x=b.x+Math.cos(a)*r,z=b.z+Math.sin(a)*r;
  const m={name:'Mini muñeco',mini:1,snow:1,c:{g,sh:new THREE.Object3D()},x,z,y:G(x,z,b.y+2),vx:0,vz:0,vy:5,yaw:0,hp:25,sh:0,team:96,cd:1+Math.random(),ph:Math.random()*6,dead:0,air:0,bc:0xf4f8ff,rw:1,hit:0,life:30};
  [[1.1,2.4,1.1,1.2,0,0]].forEach(([w,h,d,y,z2,hd])=>{const hb=new THREE.Mesh(bx(w,h,d),mt(0));hb.visible=false;hb.position.set(0,y,z2);hb.userData={bot:m,hd};g.add(hb);HB.push(hb)});
  m.hbs=HB.slice(-1);g.position.set(x,m.y,z);sc.add(g);MINI.push(m)}
 burst(V(b.x,b.y+4,b.z),24,0xffffff,6,5,.2,.8,8);beep(200,.2);toast('¡El muñeco de nieve ha soltado 3 mini muñecos!')}
const SNP={p:null,a:null};
function snowFx(dt){if(!XM.ok)return;const d=Math.hypot(P.x-XM.x,P.z-XM.z);if(d>85){if(SNP.p)SNP.p.visible=false;return}
 if(!SNP.p){const n=700,ar=new Float32Array(n*3);for(let i=0;i<n;i++){ar[i*3]=Math.random()*50;ar[i*3+1]=Math.random()*26;ar[i*3+2]=Math.random()*50}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(ar,3));SNP.a=ar;SNP.p=new THREE.Points(g,new THREE.PointsMaterial({color:0xffffff,size:.24,transparent:true,opacity:.9,depthWrite:false}));SNP.p.frustumCulled=false;sc.add(SNP.p)}
 SNP.p.visible=true;const a=SNP.a;for(let i=0;i<a.length;i+=3){a[i+1]-=(2.2+(i%7)*.15)*dt;a[i]+=Math.sin(T*.8+i)*.5*dt;if(a[i+1]<0)a[i+1]+=26}SNP.p.geometry.attributes.position.needsUpdate=true;SNP.p.position.set(P.x-25,P.y-8,P.z-25)}
const NPN=['Pepe','Lola','Don Tomás','Doña Rosa','Chef Paco','Nico','Marta','Beto','Clara','Rafa','Inés','Toni'];let npcLbl=[];
function xInit(){
 {let k=0;CITIES.forEach(c=>{const cx=c[0],cz=c[1],got=[];for(let r=5;r<=16&&got.length<2;r+=2)for(let a=0;a<6.28&&got.length<2;a+=.5){const x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r;if(H(x,z)<1.8)continue;if(SOL.some(s=>Math.abs(x-s.x)<s.hx+.9&&Math.abs(z-s.z)<s.hz+.9))continue;if(BL.some(q=>Math.abs(x-q.x)<q.hx+1&&Math.abs(z-q.z)<q.hz+1))continue;if(got.some(q=>Math.hypot(q[0]-x,q[1]-z)<9))continue;got.push([x,z])}got.forEach(([x,z])=>{NPCS.push({x,z,y:TH,s:k+1,name:NPN[k++%NPN.length]})})})}
 for(let i=0;i<3;i++){const e=document.createElement('div');e.className='npl';e.style.cssText='position:fixed;left:0;top:0;pointer-events:none;z-index:6;text-align:center;display:none;font:800 13px system-ui,sans-serif;color:#fff;text-shadow:0 0 3px #000,0 0 3px #000;will-change:transform';document.body.appendChild(e);npcLbl.push(e)}
 NPCS.forEach(n=>{const c=makeChar(SK[n.s%8],0);showGun(c,-1);n.y=G(n.x,n.z,(n.y||0)+3);c.g.position.set(n.x,n.y,n.z);sc.add(c.g);n.c=c;const mk=new THREE.Mesh(new THREE.OctahedronGeometry(.28),new THREE.MeshBasicMaterial({color:0xffd23f}));mk.position.set(n.x,n.y+2.9,n.z);sc.add(mk);n.mk=mk;{const au=new THREE.Mesh(new THREE.CylinderGeometry(.85,.85,2.5,16,1,true),new THREE.MeshBasicMaterial({color:0x5fe8ff,transparent:true,opacity:.2,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));au.position.set(n.x,n.y+1.25,n.z);sc.add(au);const rg=new THREE.Mesh(new THREE.RingGeometry(.9,1.25,28),new THREE.MeshBasicMaterial({color:0xffd23f,transparent:true,opacity:.7,side:THREE.DoubleSide,depthWrite:false}));rg.rotation.x=-Math.PI/2;rg.position.set(n.x,n.y+.06,n.z);sc.add(rg);const bm=new THREE.Mesh(BG,new THREE.MeshBasicMaterial({color:0xffd23f,transparent:true,opacity:.22,depthWrite:false}));bm.position.set(n.x,n.y+3,n.z);sc.add(bm);n.fx=[au,rg,bm]}SOL.push({x:n.x,z:n.z,hx:.45,hz:.45,bot:n.y,top:n.y+2,soft:1})});
  snInit();
 shopEl=document.createElement('div');shopEl.style.cssText='position:fixed;right:18px;top:36%;z-index:7;pointer-events:none;display:none;background:rgba(10,12,28,.78);border:2px solid #ffd23f;border-radius:12px;padding:10px 14px;font:700 14px/1.55 system-ui,sans-serif;color:#fff;text-shadow:0 0 2px #000;min-width:250px';document.body.appendChild(shopEl);
 addEventListener('keydown',e=>{if(e.repeat||!started||over||paused||P.bus||/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))return;
  if(e.code=='KeyX')fireGrap();
  else if(shopNear&&!DRV&&!P.down){const k=e.code;if(k=='Digit6')buy('venda');else if(k=='Digit7')buy('escudo');else if(k=='KeyY')buy('up')}});
 grHud()}
function xTick(dt){
 grapTick(dt);
 if(TRIAD.active||CITY.active){
  if(gHud)gHud.style.display='none';
  if(shopEl)shopEl.style.display='none';
  npcLbl.forEach((e:any)=>{if(e)e.style.display='none'});
  if(SN.m?.c?.g)SN.m.c.g.visible=false;
  if(SNP.p)SNP.p.visible=false;
  return;
 }
 if(!xi){xi=1;xInit()}
 gHud.style.display=started&&!over&&!P.bus?'block':'none';
 // aturdimiento
 for(const b of bots){if(b.stun>0){b.stun-=dt;b.cd=Math.max(b.cd||0,.4);if(Math.random()<dt*8)burst(V(b.x,b.y+2.1,b.z),1,0x7ff0ff,1,1,.08,.3,0)}}
 // granadas
 for(let i=GR.length-1;i>=0;i--){const o=GR[i];o.f-=dt;o.vy-=22*dt;o.x+=o.vx*dt;o.y+=o.vy*dt;o.z+=o.vz*dt;walls(o,o.y);bld(o,o.y);const gy=G(o.x,o.z,o.y)+.2;if(o.y<gy&&o.vy<0){o.y=gy;o.vy=-o.vy*.4;o.vx*=.7;o.vz*=.7;if(Math.abs(o.vy)<1.2)o.vy=0}o.m.position.set(o.x,o.y,o.z);if(o.t=='s'&&Math.random()<.5)burst(V(o.x,o.y,o.z),1,0x7ff0ff,1,1,.06,.3,0);if(o.f<=0){explode(o);sc.remove(o.m);GR.splice(i,1)}}
 // recogidas de granadas
 for(const o of SPK){if(o.taken)continue;const d=Math.hypot(o.x-P.x,o.z-P.z);o.g.visible=d<150;o.m.rotation.y+=dt*2;if(d<1.7&&Math.abs(o.y-P.y)<2.5&&!P.down&&!P.bus){o.taken=1;o.g.visible=false;if(o.t=='s')P.shock+=o.n;else P.gren+=o.n;grHud();note(660,.1);toast(o.t=='s'?'⚡ Granada de choque (J)':'💣 Granada (H)')}}
 // capa de movilidad
 for(const o of MOBI){if(o.taken)continue;o.c.rotation.y+=dt*2.5;if(Math.hypot(o.x-P.x,o.z-P.z)<2.2&&Math.abs(o.y-P.y)<3){o.taken=1;o.g.visible=false;P.grap=12;grHud();jingle();toast('🪝 ¡Lanzaventosas! Pulsa X para engancharte · 12 cargas')}}
 // suministros
 if(T>10){sdT-=dt;if(sdT<=0&&sdN<5&&spawnDrop()){sdN++;sdT=70}else if(sdT<=0)sdT=3}
 for(const d of SDR){if(d.taken)continue;if(!d.land){d.y-=9*dt;if(d.y<=d.gy){d.y=d.gy;d.land=1;d.ch.visible=false}d.g.position.y=d.y}
  else if(Math.hypot(d.x-P.x,d.z-P.z)<2.4&&Math.abs(P.y-d.gy)<3&&!P.down&&!P.bus){d.taken=1;d.g.visible=false;
   if(d.kind=='s'){giveHeal(6,3);giveHeal(5,2);toast('📦 Suministro: 3 pociones de escudo y 2 vendas')}else{giveGun(Math.floor(Math.random()*NW),4);giveHeal(5,2);toast('📦 Suministro: arma legendaria y vendas')}grHud();jingle()}}
 // bolas de nieve
 for(let i=SNB.length-1;i>=0;i--){const b=SNB[i];b.l-=dt;b.vy-=14*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;b.m.position.set(b.x,b.y,b.z);
  const hit=Math.hypot(b.x-P.x,b.z-P.z)<1.3&&Math.abs(b.y-(P.y+1))<1.6;
  if(hit||b.l<=0||b.y<H(b.x,b.z)){if(hit&&!PRAC&&P.hp>0)hurt(b.d||9,'El muñeco de nieve');burst(V(b.x,b.y,b.z),6,0xffffff,3,2,.12,.4,6);sc.remove(b.m);SNB.splice(i,1)}}
 snTick(dt);grapTick(dt);snowFx(dt);
 // comerciantes
 let near=null,nd=4.2;for(const n of NPCS){const d=Math.hypot(n.x-P.x,n.z-P.z);n.c.g.visible=n.mk.visible=d<140;n.fx.forEach(o=>o.visible=d<140);n.mk.rotation.y+=dt*2;n.mk.position.y=n.y+2.9+Math.sin(T*3)*.08;if(d<16){n.c.g.rotation.y=Math.atan2(-(P.x-n.x),-(P.z-n.z))}if(d<nd&&Math.abs(n.y-P.y)<3){nd=d;near=n}}
 shopNear=near;
 {const cl=NPCS.filter(n=>Math.hypot(n.x-P.x,n.z-P.z)<42).sort((a,b)=>Math.hypot(a.x-P.x,a.z-P.z)-Math.hypot(b.x-P.x,b.z-P.z));npcLbl.forEach((e,i)=>{const n=cl[i];if(!n||!started||over||P.bus){e.style.display='none';return}const v=projectWorldToScreen(n.x,n.y+3.5,n.z,_projV);if(v.z>1){e.style.display='none';return}e.style.display='block';e.innerHTML='<i style="display:block;font-style:normal;background:rgba(10,12,28,.85);border:1px solid #fff6;border-radius:8px;padding:3px 9px;margin-bottom:2px;font-weight:700">¡Tengo ofertas! 🪵</i>🧑‍🌾 '+(n.name||'Comerciante');e.style.transform='translate('+((v.x*.5+.5)*innerWidth).toFixed(0)+'px,'+((-v.y*.5+.5)*innerHeight).toFixed(0)+'px) translate(-50%,-100%)'})}
 let tx='';if(near&&started&&!over&&!DRV&&!P.down&&!P.bus){const s=cur(),up=s&&!esCura(s)&&s.r<5?40*(s.r+1):0;tx='<b style="color:#ffd23f">🧑‍🌾 '+(near.name||'Comerciante')+'</b> · 🪵 '+P.wood+'<br><b>6</b> Vendas ×2 — '+PRC.venda+' 🪵<br><b>7</b> Poción de escudo — '+PRC.escudo+' 🪵<br><b>Y</b> Mejorar arma en mano'+(up?' ('+RARITIES[s.r][0]+' → '+RARITIES[s.r+1][0]+') — '+up+' 🪵':' (equipa un arma)')}
 if(tx!==shopTxt){shopTxt=tx;shopEl.innerHTML=tx;shopEl.style.display=tx?'block':'none'}
}
// ---------- calidad gráfica y bucle (fija sin degradación automática) ----------
const GFX_CFG:{[k:string]:{prMax:number;grass:number;rocks:boolean;shadows:boolean;shadowRes:number;env:number}}={
 ultra:{prMax:Math.min(window.devicePixelRatio||1,1.25),grass:0.85,rocks:true,shadows:!isCanvas2D&&!isSoftwareGl,shadowRes:1024,env:0.95},
 balanced:{prMax:Math.min(window.devicePixelRatio||1,1.0),grass:0.45,rocks:true,shadows:false,shadowRes:512,env:0.8},
 perf:{prMax:0.85,grass:0.2,rocks:false,shadows:false,shadowRes:512,env:0.65}
};
let gfxPreset='balanced',PRMAX=GFX_CFG.balanced.prMax,NG_CAP=NG,last=performance.now(),fr=0,ft=0,pr=GFX_CFG.balanced.prMax,fps=60;
function rs(){
 if(disposed)return;
 if(!isCanvas2D&&ren){
  ren.setPixelRatio(pr);ren.setSize(innerWidth,innerHeight);
 }else if(c2d){
  c2d.resize(innerWidth,innerHeight,Math.min(1.0,pr));
 }
 cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();vo=vo==1?-1:vo;
}
function setRenderMode(pref:string){
 const p=(pref==='c3d'||pref==='c2d')?pref:'auto';
 renderModePref=p;
 isCanvas2D=!ren||renderModePref!=='auto';
 if(isCanvas2D)ensureCanvas2D();
 if(ren)ren.domElement.style.display=isCanvas2D?'none':'block';
 if(c2d)c2d.domElement.style.display=isCanvas2D?'block':'none';
 try{localStorage.setItem('mr_rmode',renderModePref)}catch(e){}
 rs();
}
function setGraphicsQuality(q:string){
 const cfg=GFX_CFG[q]||GFX_CFG.ultra;gfxPreset=GFX_CFG[q]?q:'ultra';
 PRMAX=cfg.prMax;pr=cfg.prMax;
 NG_CAP=Math.round(NG*cfg.grass);GB.instanceCount=NG_CAP;
 ROCK_MESH.visible=cfg.rocks;
 if(ren){
  ren.shadowMap.enabled=cfg.shadows;
  ren.shadowMap.autoUpdate=cfg.shadows;
 }
 sun.castShadow=cfg.shadows;
 if(sun.shadow.mapSize.x!==cfg.shadowRes){
  if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}
  sun.shadow.mapSize.set(cfg.shadowRes,cfg.shadowRes);
 }
 sc.environmentIntensity=cfg.env;
 try{localStorage.setItem('mr_gfx',gfxPreset)}catch(e){}
 rs();
}
let sceneBright=1.0;
try{const b=parseFloat(localStorage.getItem('mr_bright')||'1');if(b>=0.8&&b<=1.2)sceneBright=b}catch(e){}
function setSceneBrightness(v:number){
 sceneBright=v;
 if(ren)ren.toneMappingExposure=1.06*sceneBright;
 try{localStorage.setItem('mr_bright',String(sceneBright))}catch(e){}
}
setSceneBrightness(sceneBright);
setRenderMode(renderModePref);
{let savedGfx='';try{savedGfx=localStorage.getItem('mr_gfx')||''}catch(e){}
 setGraphicsQuality(GFX_CFG[savedGfx]?savedGfx:(isSoftwareGl||isCanvas2D?'perf':'balanced'))}
on(window,'resize',rs);rs();
if(ren&&!isSoftwareGl){try{ren.compile(sc,cam)}catch(e){}}

// ---------- Panel de Ajustes (estilo Fortnite) ----------
type StgTab='video'|'audio'|'input';
interface StgOpt{value:string;label:string}
interface StgRow{key:string;sec:string;label:string;desc:string;get:()=>string;set:(v:string)=>void;opts:StgOpt[]}
const STG_DATA:Record<StgTab,StgRow[]>={
 video:[
  {
   key:'rmode',sec:'PANTALLA Y MOTOR',label:'Motor de renderizado',
   desc:'Elige cómo se dibujan los gráficos. Auto usa WebGL si está disponible; "3D Ligero" ejecuta 3D por software sin WebGL (ideal para Nintendo Switch / Switch 2 o navegadores limitados); "2D Aéreo" ofrece el máximo rendimiento.',
   get:()=>renderModePref,
   set:(v)=>setRenderMode(v),
   opts:[{value:'auto',label:'Auto (WebGL / 3D)'},{value:'c3d',label:'3D Ligero (sin WebGL)'},{value:'c2d',label:'2D Aéreo'}]
  },
  {
   key:'fullscreen',sec:'PANTALLA Y MOTOR',label:'Modo de pantalla',
   desc:'Cambia entre ventana normal y pantalla completa cuando el navegador lo permite.',
   get:()=>document.fullscreenElement?'fs':'win',
   set:(v)=>{
    try{
     if(v==='fs'&&!document.fullscreenElement)document.documentElement.requestFullscreen?.();
     else if(v==='win'&&document.fullscreenElement)document.exitFullscreen?.();
    }catch(e){}
   },
   opts:[{value:'win',label:'Ventana'},{value:'fs',label:'Pantalla completa'}]
  },
  {
   key:'gfx',sec:'GRÁFICOS',label:'Calidad gráfica',
   desc:'Ajusta la resolución fija, densidad de hierba, rocas y sombras en tiempo real. La calidad elegida se mantiene fija durante toda la partida.',
   get:()=>gfxPreset,
   set:(v)=>setGraphicsQuality(v),
   opts:[{value:'perf',label:'Bajo (Rendimiento)'},{value:'balanced',label:'Medio'},{value:'ultra',label:'Ultra'}]
  },
  {
   key:'bright',sec:'GRÁFICOS',label:'Brillo de la isla',
   desc:'Controla la exposición de iluminación de la escena 3D en sala y en partida.',
   get:()=>sceneBright<0.92?'0.85':sceneBright>1.08?'1.15':'1',
   set:(v)=>setSceneBrightness(parseFloat(v)||1),
   opts:[{value:'0.85',label:'85%'},{value:'1',label:'100%'},{value:'1.15',label:'115%'}]
  }
 ],
 audio:[
  {
   key:'mvol',sec:'SONIDO',label:'Volumen de música',
   desc:'Ajusta el volumen de la música de la sala y de tus canciones MP3.',
   get:()=>String(Math.round(LM.vol*5)*20),
   set:(v)=>{
    const pct=Math.max(0,Math.min(100,+v));
    LM.vol=pct/100;
    if(LM.a)LM.a.volume=Math.min(1,LM.vol*(bossOn?.3:1));
    ['mvol','mvolP'].forEach(i=>{const x=$(i) as HTMLInputElement|null;if(x)x.value=String(pct)});
    try{localStorage.setItem('mr_mvol',String(LM.vol))}catch(e){}
   },
   opts:[{value:'0',label:'0%'},{value:'20',label:'20%'},{value:'40',label:'40%'},{value:'60',label:'60%'},{value:'80',label:'80%'},{value:'100',label:'100%'}]
  },
  {
   key:'sfx',sec:'SONIDO',label:'Efectos de sonido',
   desc:'Activa o silencia disparos, impactos, cofres, viento y alertas del mapa.',
   get:()=>sfxEnabled?'1':'0',
   set:(v)=>{sfxEnabled=v!=='0';try{localStorage.setItem('mr_sfx',sfxEnabled?'1':'0')}catch(e){}},
   opts:[{value:'0',label:'Desactivado'},{value:'1',label:'Activado'}]
  }
 ],
 input:[
  {
   key:'inputPref',sec:'DISPOSITIVO',label:'Modo de entrada',
   desc:'Selecciona Auto para detectar automáticamente teclado, táctil o mando en tiempo real, o fuerza el modo que prefieras.',
   get:()=>inputMgr.preference,
   set:(v)=>{inputMgr.setPreference(v as InputPreference);syncInputUI(inputMgr.mode)},
   opts:[{value:'auto',label:'Auto'},{value:'keyboard',label:'Teclado'},{value:'touch',label:'Táctil'},{value:'gamepad',label:'Mando'}]
  },
  {
   key:'padLayout',sec:'DISPOSITIVO',label:'Distribución del mando',
   desc:'Cambia entre botones de Nintendo Switch (B saltar abajo, A construir derecha) o mando estándar (A abajo, B derecha).',
   get:()=>inputMgr.layout,
   set:(v)=>{inputMgr.setLayout(v as GamepadLayout);syncInputUI(inputMgr.mode)},
   opts:[{value:'switch',label:'Switch (B abajo / A der.)'},{value:'xbox',label:'Estándar (A abajo / B der.)'}]
  }
 ]
};
let activeStgTab:StgTab='video',focusedStgKey='rmode';
function renderSettingsPanel(){
 const left=$('stgLeft'),title=$('stgDescTitle'),body=$('stgDescBody'),optsEl=$('stgOptionsList');
 if(!left||!title||!body||!optsEl)return;
 document.querySelectorAll('[data-stg-tab]').forEach(el=>el.classList.toggle('on',(el as HTMLElement).dataset.stgTab===activeStgTab));
 const rows=STG_DATA[activeStgTab];
 if(!rows.some(r=>r.key===focusedStgKey))focusedStgKey=rows[0].key;
 let curSec='',html='';
 for(const r of rows){
  if(r.sec!==curSec){curSec=r.sec;html+=`<div class='stg-sec'>${curSec}</div>`}
  const curVal=r.get();
  const idx=Math.max(0,r.opts.findIndex(o=>o.value===curVal));
  const curOpt=r.opts[idx]||r.opts[0];
  const bars=r.opts.map((o,i)=>`<i class='${i===idx?'on':''}' data-stg-bar='${r.key}:${o.value}'></i>`).join('');
  html+=`<div class='stg-row${r.key===focusedStgKey?' on':''}' data-stg-row='${r.key}'><span class='stg-lbl'>${r.label}</span><div class='stg-ctrl'><div class='stg-step'><button type='button' class='stg-arr' data-stg-step='${r.key}:-1'>‹</button><span class='stg-val'>${curOpt.label}</span><button type='button' class='stg-arr' data-stg-step='${r.key}:1'>›</button></div><div class='stg-bars'>${bars}</div></div></div>`;
 }
 left.innerHTML=html;
 const fRow=rows.find(r=>r.key===focusedStgKey)||rows[0];
 title.textContent=fRow.label;
 body.textContent=fRow.desc;
 const fCur=fRow.get();
 optsEl.innerHTML=fRow.opts.map(o=>`<button type='button' class='stg-opt${o.value===fCur?' on':''}' data-stg-pick='${fRow.key}:${o.value}'>${o.value===fCur?'▸ ':''}${o.label}</button>`).join('');
 left.querySelectorAll('[data-stg-row]').forEach(el=>on(el,'click',()=>{focusedStgKey=(el as HTMLElement).dataset.stgRow||'rmode';renderSettingsPanel()}));
 left.querySelectorAll('[data-stg-step]').forEach(btn=>on(btn,'click',(ev:Event)=>{
  ev.stopPropagation();
  const[key,dir]=(btn as HTMLElement).dataset.stgStep!.split(':');
  const row=rows.find(x=>x.key===key);if(!row)return;
  focusedStgKey=key;
  const idx=Math.max(0,row.opts.findIndex(o=>o.value===row.get()));
  const next=(idx+(+dir)+row.opts.length)%row.opts.length;
  row.set(row.opts[next].value);
  renderSettingsPanel();
 }));
 left.querySelectorAll('[data-stg-bar]').forEach(bar=>on(bar,'click',(ev:Event)=>{
  ev.stopPropagation();
  const[key,val]=(bar as HTMLElement).dataset.stgBar!.split(':');
  const row=rows.find(x=>x.key===key);if(!row)return;
  focusedStgKey=key;row.set(val);renderSettingsPanel();
 }));
 optsEl.querySelectorAll('[data-stg-pick]').forEach(btn=>on(btn,'click',()=>{
  const[key,val]=(btn as HTMLElement).dataset.stgPick!.split(':');
  const row=rows.find(x=>x.key===key);if(!row)return;
  row.set(val);renderSettingsPanel();
 }));
}
function openSettingsPanel(){
 hidePanels();
 const sp=$('settingsPanel');
 if(sp){sp.style.display='flex';renderSettingsPanel()}
}
document.querySelectorAll('[data-stg-tab]').forEach(b=>on(b,'click',()=>{activeStgTab=((b as HTMLElement).dataset.stgTab||'video') as StgTab;renderSettingsPanel()}));
if($('settingsTriggerBtn'))on($('settingsTriggerBtn')!,'click',openSettingsPanel);
if($('psSettings'))on($('psSettings')!,'click',openSettingsPanel);
if($('stgClose'))on($('stgClose')!,'click',()=>{const sp=$('settingsPanel');if(sp)sp.style.display='none'});
if($('stgReset'))on($('stgReset')!,'click',()=>{
 setRenderMode('auto');
 setGraphicsQuality(isSoftwareGl||isCanvas2D?'perf':'balanced');
 setSceneBrightness(1);
 sfxEnabled=true;try{localStorage.setItem('mr_sfx','1')}catch(e){}
 LM.vol=0.5;if(LM.a)LM.a.volume=0.5;try{localStorage.setItem('mr_mvol','0.5')}catch(e){}
 inputMgr.setPreference('auto');inputMgr.setLayout('switch');syncInputUI(inputMgr.mode);
 renderSettingsPanel();toast('Ajustes restaurados');
});
function showLdr(title:string,sub:string,autoHideMs=0){
 const ldr=$('ldr'),bar=$('ldrBar'),txt=$('ldrTxt'),subEl=$('ldrSub');
 if(txt)txt.textContent=title;
 if(subEl)subEl.textContent=sub;
 if(bar)bar.style.width='100%';
 if(ldr){
  ldr.classList.add('on');
  if(autoHideMs>0)setTimeout(()=>ldr.classList.remove('on'),autoHideMs);
 }
}
{const ldr=$('ldr'),bar=$('ldrBar'),txt=$('ldrTxt'),sub=$('ldrSub');if(txt)txt.textContent='¡ISLA LISTA!';if(sub)sub.textContent='Entrando en la sala...';if(bar)bar.style.width='100%';if(ldr)setTimeout(()=>ldr.classList.remove('on'),240)}
let gpCrouch=false,lastNonZeroTool=1,dRightLastT=0,wheelCursor=0;
function hasInteractPrompt(){
 if(CH.some(c=>{const d=Math.hypot(c.x-P.x,c.z-P.z);return d<3.6&&Math.abs(P.y-c.y)<2.8&&(!c.open||(c.reward&&!c.reward.resolved))&&chestClear(c.x,c.y+1.1,c.z)}))return true;
 if(HMR.g&&!HMR.taken&&Math.hypot(HMR.x-P.x,HMR.z-P.z)<3.6&&Math.abs(P.y-HMR.y)<3)return true;
 return LOOT.some(l=>!l.taken&&Math.hypot(l.x-P.x,l.z-P.z)<3&&Math.abs(P.y-l.y)<2.5&&chestClear(l.x,l.y+.9,l.z));
}
function loop(now:number){
 if(disposed)return;
 const scheduleNext=()=>{if(!disposed)rafId=requestAnimationFrame(loop)};
 if(contextLost){scheduleNext();return}
 const rawDt=(now-last)/1000;
 if(rawDt<0.0122&&now>0){scheduleNext();return}
 const dt=Math.min(.05,rawDt);last=now;updateAudio();
 inputMgr.poll(dt);
 if(tool>0)lastNonZeroTool=tool;
 if(!started){
  const tabs=['play','lock','shop','mis','pase'];
  if(inputMgr.justPressed('r')){const idx=tabs.indexOf(tab);goTab(tabs[(idx+1)%tabs.length])}
  if(inputMgr.justPressed('l')){const idx=tabs.indexOf(tab);goTab(tabs[(idx-1+tabs.length)%tabs.length])}
  if(inputMgr.justPressed('y')){$('rdy')?.click()}
  if(inputMgr.justPressed('plus')){$('hp')?.click()}
  if(inputMgr.justPressed('b')){
   const h=$('help'),mp_=$('mode');
   if(h&&h.style.display!=='none'){h.style.display='none'}
   else if(mp_&&!mp_.hidden){mp_.hidden=true}
   else if(['accountPanel','friendsPanel','arsenalPanel','musicPanel','settingsPanel'].some(id=>$(id)&&$(id).style.display!=='none')){hidePanels()}
   else if(tab!=='play'){goTab('play')}
   else if(document.body.classList.contains('bailes')){document.body.classList.remove('bailes')}
  }
  if(inputMgr.justPressed('a')&&tab==='play'){
   const mp_=$('mode');
   const modalOpen=['accountPanel','friendsPanel','arsenalPanel','musicPanel','settingsPanel'].some(id=>$(id)&&$(id).style.display!=='none')||($('help')&&$('help').style.display!=='none')||(mp_&&!mp_.hidden);
   if(!modalOpen)$('go')?.click();
  }
 }else if(over){
  if(inputMgr.justPressed('a')){const re=$('dthRe');if(re)re.click();else $('ov')?.click()}
  if(inputMgr.justPressed('x')){$('dthLb')?.click()}
 }else{
  if(inputMgr.justPressed('plus')){if(paused)reanudar();else pausa()}
  if(inputMgr.justPressed('minus')){BIG=!BIG;drawMap(true)}
  if(paused){
   if(inputMgr.justPressed('b')){const h=$('help');if(h&&h.style.display!=='none')h.style.display='none';else reanudar()}
   if(inputMgr.justPressed('y')){$('pc')?.click()}
   if(inputMgr.justPressed('x')){$('pe')?.click()}
  }else if(editOpen){
   if(inputMgr.justPressed('dUp')){editCursor=(editCursor+6)%9;renderEditGrid()}
   if(inputMgr.justPressed('dDown')){editCursor=(editCursor+3)%9;renderEditGrid()}
   if(inputMgr.justPressed('dLeft')){editCursor=editCursor%3===0?editCursor+2:editCursor-1;renderEditGrid()}
   if(inputMgr.justPressed('dRight')){editCursor=editCursor%3===2?editCursor-2:editCursor+1;renderEditGrid()}
   if(inputMgr.justPressed('zr')){editMask^=(1<<editCursor);renderEditGrid()}
   if(inputMgr.justPressed('a'))confirmEdit();
   if(inputMgr.justPressed('x'))resetEdit();
   if(inputMgr.justPressed('b'))closeEditMode();
  }else if(invOpen){
   if(inputMgr.justPressed('dUp')||inputMgr.justPressed('b'))closeInvPanel();
   if(inputMgr.justPressed('dLeft')||inputMgr.justPressed('l')){invCursor=(invCursor+4)%5;renderInvPanel()}
   if(inputMgr.justPressed('dRight')||inputMgr.justPressed('r')){invCursor=(invCursor+1)%5;renderInvPanel()}
   if(inputMgr.justPressed('y')){cycleMaterial();renderInvPanel()}
   if(inputMgr.justPressed('zr')||inputMgr.justPressed('a')){if(SLOT[invCursor]){setBuildMode(false);tool=invCursor+1;P.rl=0;showGun(P.c,curT());closeInvPanel()}}
   if(inputMgr.justPressed('x'))dropSlot(invCursor);
  }else if(wheelOpen){
   const n=Math.max(1,EQE.length);
   if(inputMgr.justPressed('dDown')||inputMgr.justPressed('b'))toggleWheel();
   if(inputMgr.justPressed('l')||inputMgr.justPressed('dLeft'))wheelCursor=(wheelCursor+n-1)%n;
   if(inputMgr.justPressed('r')||inputMgr.justPressed('dRight'))wheelCursor=(wheelCursor+1)%n;
   if(inputMgr.justPressed('a')||inputMgr.justPressed('zr'))chooseEmote(wheelCursor%n);
  }else{
   if(inputMgr.justPressed('b'))P.jb=.14;
   if(inputMgr.justReleased('b')&&P.vy>3&&!P.bus)P.vy*=.5;
   if(inputMgr.justPressed('x')){
    setBuildMode(false);
    if(tool===0){
     const fallback=SLOT[lastNonZeroTool-1]?lastNonZeroTool:(SLOT.findIndex(Boolean)+1);
     tool=fallback>0?fallback:0;
    }else{lastNonZeroTool=tool;tool=0}
    P.rl=0;showGun(P.c,curT());
   }
   if(inputMgr.justPressed('y')){
    if(!vehInteract()){
     if(hasInteractPrompt())P.use=1;
     else reload();
    }
   }
   if(inputMgr.justPressed('dUp'))toggleInvPanel();
   if(inputMgr.justPressed('dDown')){wheelCursor=0;toggleWheel()}
   if(inputMgr.justPressed('dLeft'))cycleMaterial();
   if(inputMgr.justPressed('dRight')){
    if(dRightLastT>0&&now-dRightLastT<350){dRightLastT=0;sendPing('enemy')}
    else{dRightLastT=now;sendPing('loc')}
   }
   if(!buildMode){
    if(inputMgr.justPressed('a')&&!DRV)setBuildMode(true);
    if(inputMgr.justPressed('r3'))gpCrouch=!gpCrouch;
    if(inputMgr.justPressed('l')||inputMgr.justPressed('r')){
     const L=[0,...SLOT.map((s,i)=>s?i+1:0).filter(i=>i>0)];
     let i=L.indexOf(tool);i=i<0?0:(i+(inputMgr.justPressed('r')?1:-1)+L.length)%L.length;
     tool=L[i];P.rl=0;showGun(P.c,curT());
    }
    if(inputMgr.justPressed('zl'))setAiming(true);
    if(inputMgr.justReleased('zl'))setAiming(false);
    if(inputMgr.justPressed('zr')){mdown=true;if(tool===0)swing();else shoot()}
    if(inputMgr.justReleased('zr'))mdown=false;
   }else{
    if(inputMgr.heldPastOnce('a',360))openEditMode();
    else if(inputMgr.justReleasedTap('a'))setBuildMode(false);
    if(inputMgr.heldPastOnce('r3',360))repairNearestBuild();
    else if(inputMgr.justReleasedTap('r3'))rotateBuild();
    if(inputMgr.justPressed('zr')){BP=0;build(0)}
    if(inputMgr.justPressed('zl')){BP=2;build(2)}
    if(inputMgr.justPressed('r')){BP=1;build(1)}
    if(inputMgr.justPressed('l')){BP=3;build(3)}
   }
  }
 }
 fr++;ft+=dt;if(ft>=1){fps=fr;fr=0;ft=0}
 const cs=cur(),w=cs&&isGunType(cs.t)?W[cs.t]:null,wi=cs?cs.t:-1;
 for(let i=0;i<TRC_POOL.length;i++){const tr=TRC_POOL[i];if(tr.ttl>0){tr.ttl-=dt;if(tr.ttl<=0)tr.line.visible=false}}
 for(let i=0;i<DMG_POOL.length;i++){const dm_=DMG_POOL[i];if(dm_.ttl>0){dm_.ttl-=dt;if(dm_.ttl<=0){dm_.el.style.display='none'}else{const elp=0.8-dm_.ttl;dm_.el.style.opacity=String(Math.max(0,dm_.ttl/0.8));dm_.el.style.transform='translate(0px,'+(-elp*36).toFixed(1)+'px)'}}}
 if(EMO.id>=0)EMO.t+=dt;if(started&&!over&&!paused){T+=dt;
  if(TRIAD.active){
   P.wood=999;P.stone=999;P.metal=999;
   if(TRIAD.respawnT>0)TRIAD.respawnT=Math.max(0,TRIAD.respawnT-dt);
   if(TRIAD.countdown>0){TRIAD.countdown=Math.max(0,TRIAD.countdown-dt)}else{TRIAD.remaining=Math.max(0,TRIAD.remaining-dt);if(TRIAD.remaining<=0&&!TRIAD.ended)finishTriadOffline('me','time')}
   updateTriadHud();
  }else if(CITY.active){
   P.wood=999;P.stone=999;P.metal=999;
   if(CITY.respawnT>0)CITY.respawnT=Math.max(0,CITY.respawnT-dt);
   updateTriadHud();
  }
  if(!TRIAD.active)vehTick(dt);bpTick(dt);if(!TRIAD.active&&!CITY.active){minisTick(dt);hmTick(dt);duoTick(dt)}radarTick(dt);stormFx(dt);xTick(dt);updateBuildGhost();updatePings(dt);
  if(!BUS.done){BUS.x+=BUS.dx*BUS.sp*dt;BUS.z+=BUS.dz*BUS.sp*dt;BUS.m.position.set(BUS.x,BUS.y+Math.sin(T*2)*.3,BUS.z);BUS.m.rotation.y=Math.atan2(BUS.dx,BUS.dz);if(T>45||(T>26&&Math.hypot(BUS.x,BUS.z)>R-35)){BUS.done=1;BUS.m.visible=false}}
  const busBn=$('busBanner');
  if(P.bus){
   P.x=BUS.x;P.y=BUS.y+2;P.z=BUS.z;P.vx=BUS.dx*BUS.sp;P.vz=BUS.dz*BUS.sp;P.vy=0;P.g=false;P.gh=0;
   const doorsOpen=T>=3.5;
   if(!doorsOpen)P.jb=0;
   if(busBn){
    busBn.hidden=false;
    if(!doorsOpen){
     busBn.classList.remove('open');
     busBn.innerHTML=`🚌 LAS PUERTAS SE ABRIRÁN EN <b class="bus-cnt">${Math.max(1,Math.ceil(3.5-T))}s</b>`;
    }else{
     busBn.classList.add('open');
     const aB=BUS.sp*BUS.sp,bB=2*(BUS.x*BUS.dx+BUS.z*BUS.dz)*BUS.sp,cB=BUS.x*BUS.x+BUS.z*BUS.z-(R-55)*(R-55);
     const exitT=cB>0?0:(-bB+Math.sqrt(Math.max(0,bB*bB-4*aB*cB)))/(2*aB);
     const remFly=Math.min(Math.max(0,45-T),Math.max(Math.max(0,26-T),exitT));
     const jKey=inputMgr.mode==='gamepad'?'B':inputMgr.mode==='touch'?'SALTO':'ESPACIO';
     busBn.innerHTML=`🪂 ¡ÚLTIMA PARADA! SALTO EN <b class="bus-cnt">${Math.max(1,Math.ceil(remFly))}s</b> <small>Pulsa ${jKey}</small>`;
    }
   }
   if((doorsOpen&&P.jb>0)||BUS.done||(T>26&&Math.hypot(BUS.x,BUS.z)>R-55)){const auto=!P.jb;P.bus=0;P.jb=0;P.y=BUS.y+2;P.vx*=.35;P.vz*=.35;P.vy=-2;P.coy=-1;if(busBn)busBn.hidden=true;if(auto)toast('🚌 ¡Fin del recorrido! Has saltado del autobús')}
  }else if(busBn&&!busBn.hidden){busBn.hidden=true}
  if(k.ArrowLeft)P.yaw+=2*dt;if(k.ArrowRight)P.yaw-=2*dt;if(k.ArrowUp)P.pitch=Math.min(1,P.pitch+dt);if(k.ArrowDown)P.pitch=Math.max(-.7,P.pitch-dt);
  if(inputMgr.rx||inputMgr.ry){const rxs=Math.sign(inputMgr.rx)*Math.pow(Math.abs(inputMgr.rx),1.35),rys=Math.sign(inputMgr.ry)*Math.pow(Math.abs(inputMgr.ry),1.35);P.yaw-=rxs*2.7*dt;P.pitch=Math.max(-.7,Math.min(1,P.pitch-rys*2.15*dt))}
  const sy=Math.sin(P.yaw),cy=Math.cos(P.yaw),fw=Math.max(-1,Math.min(1,(k.KeyW?1:0)-(k.KeyS?1:0)-TOUCH.joyY-inputMgr.ly)),st=Math.max(-1,Math.min(1,(k.KeyD?1:0)-(k.KeyA?1:0)+TOUCH.joyX+inputMgr.lx)),hgt=P.y-P.gh,air=!P.g;
  let ix=-sy*fw+cy*st,iz=-cy*fw-sy*st;const l=Math.hypot(ix,iz);if(l>1){ix/=l;iz/=l}
  const gl=air&&P.coy<=0&&(k.Space||inputMgr.isDown('b')||(P.vy<-15&&hgt<40))&&P.vy<0&&hgt>5;P.c.ch.visible=gl&&!P.bus&&!DRV;
  if((gl||hgt>15)&&!fw&&!st){ix=-sy;iz=-cy}
  const sprintOn=Boolean(k.ShiftLeft||k.ShiftRight||TOUCH.sprint||(inputMgr.sprintLatched&&fw>0.15));
  P.cr=(k.KeyC||k.ControlLeft||TOUCH.crouch||gpCrouch)?1:0;P.crs+=(P.cr-P.crs)*Math.min(1,12*dt);let sp=(P.down?1.6:P.cr?4:sprintOn?11:8)*(P.mob?1.2:1);if(P.wet)sp*=.5;
  if(!TRIAD.active&&!air&&(ix||iz)&&Math.abs(P.y-H(P.x,P.z))<.3){const e_=.6,gx=(H(P.x+e_,P.z)-H(P.x-e_,P.z))/(2*e_),gz=(H(P.x,P.z+e_)-H(P.x,P.z-e_))/(2*e_);sp*=1-Math.max(-.12,Math.min(.3,(gx*ix+gz*iz)*.55))}
  if(air)sp=gl?16:hgt>15?14:7;
  const mv=ix||iz,ac=Math.min(1,(air?(hgt>15?5:mv?3.5:.9):P.wet?8:mv?20:13)*dt);P.vx+=(ix*sp-P.vx)*ac;P.vz+=(iz*sp-P.vz)*ac;
  if((TRIAD.active&&TRIAD.respawnT>0)||(CITY.active&&CITY.respawnT>0)){P.vx=0;P.vz=0}
  hmFly(dt);P.x+=P.vx*dt;P.z+=P.vz*dt;
  if(TRIAD.active){
   walls(P,P.y);triadSolidPush(P,P.y,TRIAD.myBase);
  }else{
   walls(P,P.y);trees(P);bld(P,P.y);
   if(CITY.active){
    if(P.x<CITY.capX-CITY.limit){P.x=CITY.capX-CITY.limit;P.vx=0}else if(P.x>CITY.capX+CITY.limit){P.x=CITY.capX+CITY.limit;P.vx=0}
    if(P.z<CITY.capZ-CITY.limit){P.z=CITY.capZ-CITY.limit;P.vz=0}else if(P.z>CITY.capZ+CITY.limit){P.z=CITY.capZ+CITY.limit;P.vz=0}
   }
  }
  P.coy=P.g?.12:P.coy-dt;P.jb-=dt;if(P.g)P.dj=0;if(P.jb>0&&P.coy>0&&!DRV){P.vy=9.5;P.jb=0;P.coy=0;P.g=false}else if(P.jb>0&&P.mob&&!P.dj&&!P.g&&P.coy<=0&&!DRV&&!P.down){P.vy=10.5;P.jb=0;P.dj=1;burst(V(P.x,P.y+.2,P.z),10,0xff5a3a,3,1,.12,.5,0)}
  P.vy-=(P.vy<0?34:25)*dt;P.vy=gl?Math.max(P.vy,-5):Math.max(P.vy,P.mob&&!P.down?-12:-38);const pvy=P.vy;P.y+=P.vy*dt;
  let gh=TRIAD.active?triadHeight(P.x,P.z,P.y):G(P.x,P.z,P.y);P.wet=!TRIAD.active&&gh<-.3;if(!TRIAD.active)gh=Math.max(gh,-.3);P.gh=gh;
  const snap=P.g&&pvy<=0&&P.y>gh&&P.y-gh<.55;
  if(P.y<=gh||snap){if(!P.g){P.land=Math.min(1,Math.max(0,-pvy-4)/26);landFx(pvy)}if(!P.g&&pvy<-10){P.vx*=.55;P.vz*=.55}if(!TRIAD.active&&!P.g&&pvy<-20&&!P.wet&&!HM.slam)hurt((-pvy-20)*2.2,'La caída');P.y=gh;P.vy=0;P.g=true}else P.g=false;
  P.cd-=dt;if(P.rl>0){P.rl-=dt;if(P.rl<=0){if(cs)cs.a=w.mag;P.rl=0}}if(mdown&&w&&w.auto&&!buildMode)shoot();
  P.kick*=Math.exp(-16*dt);P.xhKick*=Math.exp(-18*dt);P.camKick*=Math.exp(-14*dt);
  {const baseFov=aiming?((cur()?.t===3||cur()?.t===20)?20:48):70,tgtFov=baseFov+P.camKick;if(Math.abs(cam.fov-tgtFov)>.02){cam.fov=tgtFov;cam.updateProjectionMatrix()}const cxEl=$('cx');if(cxEl)cxEl.style.setProperty('--xh-s',(1+P.xhKick*.38).toFixed(3))}
  if(P.fl>0){P.fl-=dt;muzzleLight.intensity=Math.max(0,P.fl/.085*4.2);const curGun=P.c.guns[gSlotIdx(curT())];if(curGun&&curGun.userData?.m?.visible){curGun.userData.m.rotation.z+=dt*24;curGun.userData.m.scale.setScalar(.85+(P.fl/.085)*.85)}if(P.fl<=0){P.c.guns.forEach(q=>q&&(q.userData.m.visible=false));muzzleLight.intensity=0}}
  const skydive=air&&hgt>15&&!gl&&!P.bus&&!DRV;
  const hs=Math.hypot(P.vx,P.vz);P.ph+=hs*dt*1.6;P.sw=Math.max(0,(P.sw||0)-dt);anim(P.c,P.ph,air?.5:Math.min(.9,hs*.12),!skydive,P.pitch,P.rl,Math.max(P.kick,P.fl/.06),P.crs,P.sw);if(mdown&&tool==0&&!buildMode)swing();useHeal(dt);if(EMO.id>=0&&(hs>1.5||mdown||P.jb>0))stopEmote();applyEmote(P.c);
  if(EMO.id<0){P.c.gp.visible=!skydive;if(skydive){P.c.aL.rotation.set(-0.35,0,-1.05);P.c.aR.rotation.set(-0.35,0,1.05);P.c.lL.rotation.set(0.28,0,-0.25);P.c.lR.rotation.set(-0.18,0,0.25)}}
  P.stp-=dt;if(P.g&&hs>(P.wet?3:9.5)&&P.stp<=0){P.stp=P.wet?.2:.26;P.wet?burst(V(P.x,P.y+.1,P.z),3,0xe4f6ff,1.5,3,.08,.5):burst(V(P.x-P.vx*.04,P.y+.08,P.z-P.vz*.04),2,0xd2c19a,1,1.4,.1,.5,4)}
  {let dy=P.yaw-(P.pyaw??P.yaw);P.pyaw=P.yaw;P.yr+=((dt>0?dy/dt:0)-P.yr)*Math.min(1,5*dt)}
  if(EMO.id<0&&!FP){const lat=P.vx*cy-P.vz*sy;let tz=-lat*.02,tx=0;if(P.bus){tz=0}else if(skydive){tx=-.82}else if(gl){tx=-.28;tz+=Math.max(-.5,Math.min(.5,P.yr*.18))}
   P.roll+=(tz-P.roll)*Math.min(1,6*dt);P.tilt+=(tx-P.tilt)*Math.min(1,(tx?3.5:8)*dt);P.c.g.rotation.z=P.roll;P.c.g.rotation.x+=P.tilt;P.c.g.scale.y*=1-P.land*.18}
  P.land*=Math.exp(-7*dt);if(DRV)vehPost(dt);if(P.spec)specFollow();
  if(TRIAD.active||(CITY.active&&!CITY.stormOn))SR=9999;else if(CITY.active)SR=T<15?135:Math.max(14,135-(T-15)*(121/140));else SR=T<60?420:Math.max(15,420-(T-60)*(405/320));
  if(activeMatch&&serverStormTarget!==null)SR=serverStormTarget;
  const sx_=CITY.active?CITY.capX:0,sz_=CITY.active?CITY.capZ:0;
  const out=SR<4000&&Math.hypot(P.x-sx_,P.z-sz_)>SR;if(out&&!P.bus)hurt(3*dt,'La tormenta');else if(!out&&hurtByStormInMatch&&!P.bus&&Math.hypot(P.x-sx_,P.z-sz_)<SR-2){hurtByStormInMatch=false;ach.unlock('storm_runner')}
  {const my=isMyth(cur());if(my&&!P.myth){jingle();toast('Subfusil Mítico de Lula: +50 de vida máxima')}if(my&&P.hp>0&&P.hp<150){P.hp=Math.min(150,P.hp+5*dt);pendingHealSync=true}if(!my&&P.hp>100)P.hp=100;P.myth=my}
  let alive=0;
  bots.forEach((b,i)=>{const c=b.c;if(b.boss){bossTick(b,dt);return}
   if(activeMatch&&!isMatchHost){
    if(b.dead){c.ch.visible=false;c.g.visible=c.sh.visible=false;return}
    if(b.air===2){c.g.position.set(0,-500,0);c.sh.position.set(0,-500,0);b.team&&alive++;return}
    b.team&&alive++;
    c.ch.visible=b.air===1;
    c.g.position.set(b.x,b.y,b.z);c.g.rotation.y=b.yaw;c.sh.position.set(b.x,b.y+.04,b.z);
    c.g.visible=c.sh.visible=Math.hypot(b.x-P.x,b.z-P.z)<140;
    const bg_=c.guns[gSlotIdx(b.gi)];if(bg_?.userData?.m){bg_.userData.m.visible=b.fl>0;if(b.fl>0){bg_.userData.m.rotation.z+=dt*22;bg_.userData.m.scale.setScalar(1.2+(b.fl/.06)*.6)}}
    anim(c,T*4,b.air?.5:.35,true,0,0,(b.fl||0)/.05);
    if(b.fl>0)b.fl=Math.max(0,b.fl-dt);
    return;
   }
   if(b.ride){if(b.hp>0&&!b.dead){vehBotRide(b);return}b.ride=null}if(b.air==2){if(T<b.drop){c.g.position.set(0,-500,0);c.sh.position.set(0,-500,0);b.team&&alive++;return}b.air=1;c.ch.visible=true;b.x=BUS.x+(Math.random()-.5)*6;b.z=BUS.z+(Math.random()-.5)*6;b.y=BUS.y-2}
   if(b.dead){b.dead+=dt;c.ch.visible=false;const dr=Math.exp(-3*dt);b.vx*=dr;b.vz*=dr;b.x+=b.vx*dt;b.z+=b.vz*dt;if(TRIAD.active){walls(b,b.y);triadSolidPush(b,b.y,b.baseIdx)}else{bld(b,b.y);trees(b)}{const g4=TRIAD.active?triadHeight(b.x,b.z,b.y):G(b.x,b.z,b.y);b.vy=(b.vy||0)-25*dt;b.y+=b.vy*dt;if(b.y<=g4){b.y=g4;b.vy=0}}c.g.position.set(b.x,b.y,b.z);c.sh.position.set(b.x,b.y+.04,b.z);c.g.rotation.z=0;c.g.rotation.x=-1.5*bounceOut(Math.min(1,b.dead*2.2));if(TRIAD.active&&b.dead>2.0){const base=TRIAD_BASES[(b.baseIdx??0)%3];b.dead=0;b.hp=100;b.sh=0;b.rw=0;b.x=base.cx;b.y=0.2;b.z=base.cz;b.vx=b.vz=b.vy=0;b.yaw=Math.atan2(-base.fx,-base.fz);b.hbs=b.origHbs?b.origHbs.slice():[];b.hbs.forEach(h=>{if(HB.indexOf(h)<0)HB.push(h)});c.g.rotation.set(0,b.yaw,0);c.g.visible=c.sh.visible=true}else if(CITY.active&&b.dead>1.5){b.dead=0;b.hp=100;b.sh=50;b.rw=0;b.x=CITY.capX+(Math.random()-.5)*36;b.z=CITY.capZ+(Math.random()-.5)*36;b.y=G(b.x,b.z,TH+5);b.vx=b.vz=b.vy=0;b.hbs=b.origHbs?b.origHbs.slice():[];b.hbs.forEach(h=>{if(HB.indexOf(h)<0)HB.push(h)});c.g.rotation.set(0,b.yaw,0);c.g.visible=c.sh.visible=true}else if(!TRIAD.active&&!CITY.active&&b.dead>4)c.g.visible=c.sh.visible=false;return}
   if(!TRIAD.active&&SR<4000&&Math.hypot(b.x-sx_,b.z-sz_)>SR)b.hp-=3*dt;
   if(b.hp<=0){b.dead=.001;b.vy=3;if(!b.team&&!b.boss)allyFell(b);burst(V(b.x,b.y+1.2,b.z),14,SK[i%8].s,3,5,.13,1);b.hbs.forEach(h=>HB.splice(HB.indexOf(h),1));return}b.team&&alive++;if(b.air==1){const ddx=b.gx-b.x,ddz=b.gz-b.z,dd=Math.hypot(ddx,ddz)||1,sp2=Math.min(14,dd*2+2),g3=G(b.x,b.z,b.y);b.x+=ddx/dd*sp2*dt;b.z+=ddz/dd*sp2*dt;b.y-=9*dt;if(b.y<=g3){b.y=g3;b.air=0;b.vy=0;c.ch.visible=false}b.yaw=Math.atan2(-ddx,-ddz);b.ph+=dt*3;anim(c,b.ph,.5,true,0);c.g.position.set(b.x,b.y,b.z);c.g.rotation.y=b.yaw;c.sh.position.set(b.x,g3+.04,b.z);c.g.visible=c.sh.visible=Math.hypot(b.x-P.x,b.y-P.y,b.z-P.z)<160;return}
   let tg:any=b.team?(P.spec?duoAlly():{x:P.x,y:P.y,z:P.z,isP:1,baseIdx:TRIAD.myBase}):{x:P.x,y:P.y,z:P.z,isP:1,fr:1},dx=tg.x-b.x,dz=tg.z-b.z,d=Math.hypot(dx,dz);bots.forEach(o=>{if(o!==b&&!o.boss&&!o.dead&&!o.air&&o.hp>0&&o.team!=b.team&&!(P.down&&!b.team)){const ex=o.x-b.x,ez=o.z-b.z,e=Math.hypot(ex,ez);if(e<(tg.fr?60:d)){tg=o;dx=ex;dz=ez;d=e}}});b.cd-=dt;let lx=b.tx-b.x,lz=b.tz-b.z;
   const canBotFight=TRIAD.active?TRIAD.countdown<=0:(CITY.active?T>1.5:T>8);
   const botInSafeBase=TRIAD.active&&isInsideTriadBase(b.x,b.y,b.z,b.baseIdx??0);
   const tgInSafeBase=TRIAD.active&&isInsideTriadBase(tg.x,tg.y,tg.z,tg.baseIdx??TRIAD.myBase);
   const outOfStorm=!TRIAD.active&&SR<4000&&Math.hypot(b.x-sx_,b.z-sz_)>SR-6;
   const outOfCity=CITY.active&&(Math.abs(b.x-CITY.capX)>CITY.limit-8||Math.abs(b.z-CITY.capZ)>CITY.limit-8);
   const tgOutOfStorm=!TRIAD.active&&SR<4000&&Math.hypot(tg.x-sx_,tg.z-sz_)>SR-2;
   let hasLOS=false;
   if(outOfStorm||outOfCity){
    const safeR=CITY.active?Math.min(SR-18,CITY.limit-22):Math.max(12,SR-22);
    const a_=Math.atan2(b.z-sz_,b.x-sx_)+(Math.random()-.5)*.35;
    b.tx=sx_+Math.cos(a_)*Math.max(0,safeR*0.6);b.tz=sz_+Math.sin(a_)*Math.max(0,safeR*0.6);
    lx=b.tx-b.x;lz=b.tz-b.z;
   }else if((d<(TRIAD.active?95:55)&&!tgOutOfStorm)||tg.fr){
    b.tx=tg.x;b.tz=tg.z;lx=dx;lz=dz;
    if(d<50&&!tg.fr&&!botInSafeBase&&!tgInSafeBase){
     const bs=V(b.x,b.y+1.4,b.z),bd_=V(tg.x,tg.y+1.2,tg.z).sub(bs),bl_=bd_.length();
     if(bl_>0.05){
      const bdN=bd_.clone().normalize();
      const rWall=TRIAD.active?triadRayDist(bs,bdN,bl_,b.baseIdx??-1):rayWall(bs,bdN,bl_);
      const rTerr=TRIAD.active?bl_:rayTerr(bs,bdN,bl_);
      const rTree=TRIAD.active?bl_:rayTrees(bs,bdN,bl_,1.25);
      const rBld=rayBuilds(bs,bdN,bl_);
      hasLOS=Math.min(rWall,rTerr,rTree,rBld)>=bl_-0.35;
     }
     if(hasLOS&&b.cd<=0&&canBotFight){
      b.cd=.7+Math.random()*1.2;b.fl=.075;
      b.team&&radarPing(b.x,b.y+1.2,b.z,'shot',1.4,'s'+b.name);
      const bg_=c.guns[gSlotIdx(b.gi)];
      if(bg_?.userData?.m){bg_.userData.m.visible=true;bg_.userData.m.rotation.z=Math.random()*6.283;bg_.userData.m.scale.setScalar(1.25)}
      const ok=Math.random()<.5-d/200,j=ok?0:1;
      trc(V(b.x,b.y+1.4,b.z),V(tg.x+j*(Math.random()-.5)*3,tg.y+1.2+j*(Math.random()-.5)*2,tg.z+j*(Math.random()-.5)*3));
      if(ok){const dm_=W[b.gi].bd*(b.gi==1&&d>20?0:1);if(tg.isP){PRAC||hurt(dm_,b)}else{tg.hp-=dm_*3;if(TRIAD.active&&tg.hp<=0&&!tg.rw){tg.rw=1;triadOnBotKill({idx:i},tg.name,W[b.gi]?.n||'Arma')}}}
     }
    }
   }else if(Math.hypot(lx,lz)<3||(TRIAD.active?Math.hypot(b.x,b.z)>58:CITY.active?(Math.abs(b.x-CITY.capX)>CITY.limit-8||Math.abs(b.z-CITY.capZ)>CITY.limit-8):Math.hypot(b.x,b.z)>SR-10)){
    const a=Math.random()*6.28;
    if(TRIAD.active){const r=Math.random()*46;b.tx=Math.cos(a)*r;b.tz=Math.sin(a)*r}
    else if(CITY.active){b.tx=CITY.capX+(Math.random()*2-1)*(CITY.limit-16);b.tz=CITY.capZ+(Math.random()*2-1)*(CITY.limit-16)}
    else{const r=Math.random()*Math.min(SR-15,340);b.tx=sx_+Math.cos(a)*r;b.tz=sz_+Math.sin(a)*r}
   }
   if(!b.team&&b.rv&&P.spec){b.tx=b.rv.x;b.tz=b.rv.z;lx=b.tx-b.x;lz=b.tz-b.z}
   const td=Math.hypot(b.tx-b.x,b.tz-b.z)||1;let s=(TRIAD.active&&TRIAD.countdown>0)||b.stun>0?0:(outOfStorm||outOfCity)?8.2:(!b.team&&b.rv&&P.spec)?(td<2.4?0:7.5):P.down&&!b.team?(d<1.8?0:8):d<14&&hasLOS?0:4.5,vx=(b.tx-b.x)/td*s,vz=(b.tz-b.z)/td*s;if(!outOfStorm&&!outOfCity&&d<50&&!(TRIAD.active&&TRIAD.countdown>0)){const q=Math.sin(T*.8+i*2)*3;vx+=-dz/(d||1)*q;vz+=dx/(d||1)*q}
   b.vx+=(vx-b.vx)*Math.min(1,8*dt);b.vz+=(vz-b.vz)*Math.min(1,8*dt);
   const nx=b.x+b.vx*dt,nz=b.z+b.vz*dt;
   if(TRIAD.active){b.x=nx;b.z=nz;walls(b,b.y);triadSolidPush(b,b.y,b.baseIdx??-1)}
   else{if(H(nx,nz)>.2){b.x=nx;b.z=nz}trees(b);walls(b,b.y);bld(b,b.y);if(CITY.active){const clim=CITY.limit-4;b.x=Math.max(CITY.capX-clim,Math.min(CITY.capX+clim,b.x));b.z=Math.max(CITY.capZ-clim,Math.min(CITY.capZ+clim,b.z))}}
   const g2=TRIAD.active?triadHeight(b.x,b.z,b.y):G(b.x,b.z,b.y);b.vy-=25*dt;b.y+=b.vy*dt;if(b.y<=g2||(b.y-g2<.6&&b.vy<=0)){b.y=g2;b.vy=0}
   const ty=Math.atan2(-lx,-lz);let da=((ty-b.yaw+Math.PI*3)%(Math.PI*2))-Math.PI;b.yaw+=da*Math.min(1,8*dt);
   const hs=Math.hypot(b.vx,b.vz);b.ph+=hs*dt*1.6;anim(c,b.ph,Math.min(.8,hs*.12),true,d<55?Math.atan2(tg.y-b.y,d):0,0,b.fl/.05);
   if(b.fl>0){b.fl-=dt;if(b.fl<=0&&c.guns[gSlotIdx(b.gi)]?.userData?.m)c.guns[gSlotIdx(b.gi)].userData.m.visible=false}
   c.g.position.set(b.x,b.y,b.z);c.g.rotation.y=b.yaw;c.sh.position.set(b.x,b.y+.04,b.z);c.g.visible=c.sh.visible=d<(TRIAD.active?180:110)});
  if(activeMatch&&isMatchHost&&now-lastBotsSendAt>=80){
   lastBotsSendAt=now;
   const bPayload=bots.filter(b=>!b.boss).map(b=>[b.idx,+b.x.toFixed(2),+b.y.toFixed(2),+b.z.toFixed(2),+b.yaw.toFixed(2),Math.round(b.hp),Math.round(b.sh||0),b.dead?1:0,b.air,+(b.fl||0).toFixed(2)]);
   if(bPayload.length)net.sendBotSync(bPayload);
  }
  let aliveEnemyHumans=0;
  REMOTES.forEach(rp=>{
   if(rp.dead){if(rp.tagEl)rp.tagEl.style.display='none';return}
   if(!isAllyRemote(rp))aliveEnemyHumans++;
   const kLerp=Math.min(1,14*dt);
   rp.x+=(rp.tx-rp.x)*kLerp;rp.y+=(rp.ty-rp.y)*kLerp;rp.z+=(rp.tz-rp.z)*kLerp;
   let da=((rp.tyaw-rp.yaw+Math.PI*3)%(Math.PI*2))-Math.PI;
   rp.yaw+=da*kLerp;rp.pitch+=(rp.tpitch-rp.pitch)*kLerp;
   const rc=rp.c;
   rc.g.visible=rc.sh.visible=!rp.bus;
   rc.ch.visible=Boolean(rp.gl&&!rp.bus);
   const hs_=Math.hypot(rp.vx,rp.vz);
   rp.ph+=hs_*dt*1.6;
   const rWi=rp.wi>=0?rp.wi:PKI;
   showGun(rc,rWi);
   const rg_=rc.guns[gSlotIdx(rWi)];if(rg_?.userData?.m){rg_.userData.m.visible=rp.fl>0;if(rp.fl>0){rg_.userData.m.rotation.z+=dt*22;rg_.userData.m.scale.setScalar(1.2+(rp.fl/.06)*.6)}}
   if(rp.fl>0)rp.fl=Math.max(0,rp.fl-dt);
   if(rp.emoId>=0){
    rp.emoT+=dt;
    const eb=emoPose(rc,rp.emoId,rp.emoT);
    rc.g.position.set(rp.x,rp.y+eb,rp.z);
    rc.g.rotation.y=rp.yaw+Math.PI;
   }else{
    anim(rc,rp.ph,Math.min(.9,hs_*.12),true,rp.pitch,rp.rl,rp.fl/.05,rp.crouch,0);
    rc.g.position.set(rp.x,rp.y,rp.z);
    rc.g.rotation.y=rp.yaw;
   }
   rc.sh.position.set(rp.x,Math.max(-.25,H(rp.x,rp.z))+.04,rp.z);
   if(rp.tagEl){
    const dist=Math.hypot(rp.x-P.x,rp.z-P.z);
    if(rp.bus||(!isAllyRemote(rp)&&dist>48)){rp.tagEl.style.display='none'}
    else{
     const v=projectWorldToScreen(rp.x,rp.y+2.5,rp.z,_projV);
     if(v.z>1)rp.tagEl.style.display='none';
     else{
      rp.tagEl.style.display='block';
      rp.tagEl.textContent=rp.name+(isAllyRemote(rp)?` (${Math.max(0,Math.ceil(rp.hp))}❤)`:'');
      rp.tagEl.style.transform=`translate(${((v.x*.5+.5)*innerWidth).toFixed(0)}px,${((-v.y*.5+.5)*innerHeight).toFixed(0)}px) translate(-50%,-100%)`;
     }
    }
   }
  });
  ALV=alive+aliveEnemyHumans;sepBodies();
  const totalSpawned=activeMatch?(activeMatch.botCount+REMOTES.size+1):(NBOT+1);
  if(!PRAC&&!P.spec&&!P.bus&&totalSpawned>=6&&(ALV+1)<=5)ach.unlock('survivor');
  if(!TRIAD.active&&!CITY.active&&alive===0&&aliveEnemyHumans===0&&!over)end(true);
  if(activeMatch&&now-lastStateSendAt>=50){
   lastStateSendAt=now;
   const stPayload:Record<string,unknown>={
    x:+P.x.toFixed(2),y:+P.y.toFixed(2),z:+P.z.toFixed(2),
    vx:+P.vx.toFixed(2),vy:+P.vy.toFixed(2),vz:+P.vz.toFixed(2),
    yaw:+P.yaw.toFixed(3),pitch:+P.pitch.toFixed(3),
    crouch:P.cr,gl:Boolean(P.c.ch.visible),bus:Boolean(P.bus),
    wet:Boolean(P.wet),mob:Boolean(P.mob),down:Boolean(P.down),
    wi:curT(),r:cs?.r||0,fl:+(P.fl||0).toFixed(2),rl:+(P.rl||0).toFixed(2),
    emoId:EMO.id,maxHp:maxHp(),
   };
   if(pendingSelfDmg>0){stPayload.selfDmg=+pendingSelfDmg.toFixed(2);stPayload.selfSh=+P.sh.toFixed(2);pendingSelfDmg=0}
   if(pendingHealSync){stPayload.selfHealHp=+P.hp.toFixed(2);stPayload.selfSh=+P.sh.toFixed(2);pendingHealSync=false}
   net.sendPlayerState(stPayload);
  }
  const jumpBtn=inputMgr.mode==='gamepad'?'B':inputMgr.mode==='touch'?'SALTO':'ESPACIO';
  setH('tl',`<span class='pl'>${TRIAD.active?`⚔ META ${TRIAD_GOAL}`:CITY.active&&!CITY.stormOn?'🏙️ CIUDAD LULA':`🌀 ${Math.round(SR)} m`} &nbsp; 👤 ${ALV+1}</span><span class='pl'>💰 +${P.earn} &nbsp; 🪵 ${P.wood} · 🪨 ${P.stone} · 🔩 ${P.metal}</span><span class='pl'>⭐ PASE NV ${bpLvl()} · +${bpGain} XP</span>`+(out?`<span class='pl w'>⚠ ¡FUERA DE LA ZONA!</span>`:'')+(P.bus?`<span class='pl y'>🚌 Pulsa ${jumpBtn} para saltar</span>`:''));
  setH('bl',(w?`<div class='am'>${P.rl>0?'···':cs.a} <small>| ${w.mag}</small></div>`:'')+`<div class='hr'><i>🛡</i><div class='hbar'><b style='width:${Math.max(0,P.sh)}%;background:linear-gradient(#6fd0ff,#1f86f0)'></b><span>${Math.ceil(Math.max(0,P.sh))} | 100</span></div></div><div class='hr'><i>✚</i><div class='hbar'><b style='width:${Math.max(0,P.hp/maxHp()*100)}%;background:linear-gradient(${P.myth?'#fff27a,#e0a81c':'#8ff06a,#38b52a'})'></b><span>${Math.ceil(Math.max(0,P.hp))} | ${maxHp()}</span></div></div>`+allyHud());
  $('scope').style.display=aiming&&(wi===3||wi===20)?'block':'none';
 const padKeys=['ZR','R','ZL','L'];
 setH('hb',buildMode?['Pared','Suelo','Rampa','Tejado'].map((n,j)=>`<div class='sl bd${BP==j?' on':''}' title='${n}'>${ic('b'+j,buildThumb(j))}<b>${inputMgr.mode==='gamepad'?padKeys[j]:j+1}</b><em>10 ${MATS[buildMat].ic}</em></div>`).join(''):`<div class='sl pk${tool==0?' on':''}' title='${PKS[P.pk][0]}'>${ic('p'+P.pk,gunThumb(PKI,P.pk))}<b>${inputMgr.mode==='gamepad'?'X':'Q'}</b></div>`+SLOT.map((s,j)=>{if(!s)return `<div class='sl em'><b>${j+1}</b></div>`;if(s.t==9)return `<div class='sl${j==tool-1?' on':''}' title='Martillo de Thor' style='background:linear-gradient(160deg,#7cc8ffe0,#2a4a9a90 70%,#0b1430b0);display:flex;align-items:center;justify-content:center'><span style='font-size:30px'>🔨</span><b>${j+1}</b></div>`;if(s.t===10)return `<div class='sl${j==tool-1?' on':''}' title='Lanzaventosas' style='background:linear-gradient(160deg,#ff8a1fe0,#9a4a0a90 70%,#0b1430b0)'>${ic('w10',gunThumb(10))}<b>${j+1}</b><em>∞</em><i class='r' style='background:#ff8a1f'></i></div>`;if(isHealType(s.t))return `<div class='sl cura${j==tool-1?' on':''}' title='${s.t===6?'Poción de escudo':'Vendas'}'>${ic('h'+s.t,healThumb(s.t))}<b>${j+1}</b><em>${s.t===6&&(CITY.active||TRIAD.active)?'∞':'x'+s.a}</em></div>`;const rc=rarityColor(s.r),wp=W[s.t];return `<div class='sl${j==tool-1?' on':''}' title='${wp?.n||'Arma'}' style='background:linear-gradient(160deg,${rc}f0,${rc}70 70%,#0b1430b0)'>${ic('w'+s.t,wp?.img||gunThumb(s.t))}<b>${j+1}</b><em>${s.a}</em><i class='r' style='background:${rc}'></i></div>`}).join(''));
 setH('br',buildMode?`<span class='mat-bar'>${MATS[buildMat].ic} ${MATS[buildMat].n} (${getMatQty()})</span> · ${inputMgr.mode==='gamepad'?'◀ Mat · R3 Rotar/Reparar · Mantener A Editar':'[Z] Mat · [T] Rotar · [H] Editar · [U] Reparar'}`:(w&&P.rl>0?'Recargando…':w?`${RARITIES[cs.r][0]} · Daño ${isMyth(cs)?40:Math.round(w.dmg*RARITIES[cs.r][2])} · DPS ${Math.round((isMyth(cs)?40:w.dmg*RARITIES[cs.r][2])/w.cd)}`:''));
 let near=null;if(!TRIAD.active){CH.forEach(c=>{const d=Math.hypot(c.x-P.x,c.z-P.z);c.g.visible=d<120;if(c.open&&c.lid.rotation.x>-1.9)c.lid.rotation.x-=4*dt;if(c.open&&c.rewardMesh&&!c.reward.resolved){c.rewardMesh.position.y=1.55+Math.sin(T*3+c.x)*.15;c.rewardMesh.rotation.y+=dt*.9;if(c.rewardRing)c.rewardRing.rotation.z+=dt*.7}if(d<3.6&&Math.abs(P.y-c.y)<2.8&&(!c.open||(c.reward&&!c.reward.resolved))&&(!near||d<near.d)&&chestClear(c.x,c.y+1.1,c.z)){near=c;c.d=d}})}else{CH.forEach(c=>{if(c.g)c.g.visible=false})}let nl=null;if(!TRIAD.active){LOOT.forEach(l=>{if(l.taken)return;const d=Math.hypot(l.x-P.x,l.z-P.z);l.g.visible=d<90;if(d<90){l.m.rotation.y+=dt*1.5;l.m.position.y=.9+Math.sin(T*3+l.x)*.12}if(d<3&&Math.abs(P.y-l.y)<2.5&&(!nl||d<nl.d)&&chestClear(l.x,l.y+.9,l.z)){nl=l;l.d=d}})}else{LOOT.forEach(l=>{if(l.g)l.g.visible=false})}if(P.use){if(near){if(near.open)resolveChest(near,true);else openChest(near)}else if(HMR.g&&!HMR.taken&&Math.hypot(HMR.x-P.x,HMR.z-P.z)<3.6&&Math.abs(P.y-HMR.y)<3)hmTake();else if(nl)takeLoot(nl)}if(P.decline&&near?.open)resolveChest(near,false);P.use=0;P.decline=0;const useKey=inputMgr.mode==='gamepad'?'[Y]':inputMgr.mode==='touch'?'[USAR]':'[E]';setH('cx',"<i class='xh'></i>"+(healT>0?`<small class='pp'>Curando… ${Math.round(healT/HEAL[cs.t].time*100)}%</small>`:'')+(TRIAD.active&&isInsideTriadBase(P.x,P.y,P.z,TRIAD.myBase)?`<small class='pp'>${useKey} Elegir armas</small>`:near&&!near.open?`<small class='pp'>${useKey} Abrir cofre</small>`:near?.reward&&!near.reward.resolved?`<small class='pp'>${useKey} Coger ${LN[near.reward.type]} · [F] Dejar</small>`:nl?`<small class='pp'>${useKey} Recoger ${LN[nl.t]}</small>`:CITY.active?`<small class='pp'>${useKey} Arsenal libre</small>`:''));drawMap()}
 $('tr').textContent=fps+' FPS · res '+Math.round(pr*100)+'% · '+(isCanvas2D?(renderModePref==='c2d'?'2D':'3D*'):gfxPreset==='ultra'?'ULTRA':gfxPreset==='balanced'?'MEDIO':'BAJO');
 const isTriadLobby=!started&&mode==='triad',isCityLobby=!started&&mode==='city';
 const curLB=isTriadLobby?{x:0,y:5.5,z:64}:isCityLobby?{x:CITY.capX+28,y:TH+14.5,z:CITY.capZ+52}:LB;
 if(!isCanvas2D){
  m_vis();TU.uT.value=SKU.t.value=now/1000;TU.uPl.value.set(P.x,P.y,P.z);stepParts(paused||over?0:dt);sunFollow(started?P.x:curLB.x,started?P.gh:curLB.y,started?P.z:curLB.z);TX.agua.offset.set(now/40000%1,now/65000%1);const showStorm=started&&!TRIAD.active&&(!CITY.active||CITY.stormOn);storm.position.set(CITY.active?CITY.capX:0,50,CITY.active?CITY.capZ:0);storm2.position.set(CITY.active?CITY.capX:0,60,CITY.active?CITY.capZ:0);storm.scale.set(SR,1,SR);storm.visible=showStorm;storm2.scale.set(SR+1.2,1,SR+1.2);storm2.visible=showStorm;cld.position.x=Math.sin(now/20000)*30;
 }
 const c=P.c;if(!started){
  const busBn=$('busBanner');if(busBn&&!busBn.hidden)busBn.hidden=true;
  if(isTriadLobby){
   buildTriadArena();
   if(TRIAD.group)TRIAD.group.visible=true;
   setBRWorldVisible(false);
   storm.visible=storm2.visible=false;
  }else{
   if(TRIAD.group)TRIAD.group.visible=false;
   setBRWorldVisible(true);
   if(isCityLobby){
    CH.forEach(ch=>{if(ch.g)ch.g.visible=false});
    LOOT.forEach(l=>{if(l.g)l.g.visible=false});
    if(HMR.g)HMR.g.visible=false;
    if(SN.m?.c?.g)SN.m.c.g.visible=false;
    NPCS.forEach((n:any)=>{if(n.c?.g)n.c.g.visible=false;if(n.mk)n.mk.visible=false;n.fx?.forEach((o:any)=>{o.visible=false})});
    MOBI.forEach((o:any)=>{if(o.g)o.g.visible=false});
    SPK.forEach((o:any)=>{if(o.g)o.g.visible=false});
    SDR.forEach((o:any)=>{if(o.g)o.g.visible=false});
   }
   storm.visible=storm2.visible=false;
  }
  if(ped)ped.position.set(curLB.x,curLB.y-.1,curLB.z);
  if(!isCanvas2D){
   sc.fog.near=isTriadLobby?110:isCityLobby?140:420;sc.fog.far=isTriadLobby?420:isCityLobby?420:3200;
   c.g.position.set(curLB.x,curLB.y,curLB.z);
   c.g.rotation.y=Math.PI+.5+Math.sin(now/1500)*.4;
   c.sh.position.set(curLB.x,curLB.y+.03,curLB.z);
   showGun(c,tab=='lock'&&lockCat=='pickaxe'?PKI:0);
   anim(c,0,0,true,0);applyEmote(c);c.g.rotation.y+=EYV;c.g.position.y=curLB.y+P.eb;
   LOBBY_AVATARS.forEach(av=>{
    const ac=av.c,m=av.member;
    ac.g.visible=tab=='play';if(ac.sh)ac.sh.visible=tab=='play';if(tab!='play')return;
    ac.g.rotation.y=Math.PI+.45+(av.sideX<0?.15:-.15);
    showGun(ac,0);anim(ac,0,0,true,0);
    if(m.emote>=0){
     const et=Math.max(0,(Date.now()-(m.emoteT||Date.now()))/1000),eb=emoPose(ac,m.emote,et);
     ac.g.position.set(curLB.x+av.sideX,curLB.y+eb,curLB.z+0.45);
    }else{
     ac.g.position.set(curLB.x+av.sideX,curLB.y,curLB.z+0.45);
    }
    if(ac.sh)ac.sh.position.set(curLB.x+av.sideX,curLB.y+0.03,curLB.z+0.45);
   });
   const gp_=tab=='lock'&&lockCat=='glider';c.ch.visible=gp_;
   if(isTriadLobby&&tab==='play'){
    cam.position.set(curLB.x+1.35,curLB.y+2.45,curLB.z+5.6);
    cam.lookAt(0,curLB.y+0.9,curLB.z-8);
   }else if(isCityLobby&&tab==='play'){
    cam.position.set(curLB.x+1.5,curLB.y+2.7,curLB.z+5.8);
    cam.lookAt(CITY.capX-2,TH+4.5,CITY.capZ-4);
   }else{
    cam.position.set(curLB.x+1.4,curLB.y+(gp_?3:2.9),curLB.z+(gp_?9.5:5.6));
    cam.lookAt(curLB.x,curLB.y+(gp_?2.6:.3),curLB.z);
   }
   const vw=tab=='lock'?1:0;
   if(vw!=vo){vo=vw;vw?cam.setViewOffset(innerWidth,innerHeight,-innerWidth*.2,0,innerWidth,innerHeight):cam.clearViewOffset()}
   dome.position.copy(cam.position);
   ren!.render(sc,cam);
  }else if(c2d){
   c2d.renderLobby({
    width:innerWidth,height:innerHeight,pr:Math.min(1.0,pr),now,tab,lockCat,
    skyTop:isTriadLobby?'#2563eb':('#'+k1.getHexString()),
    skyMid:isTriadLobby?'#60a5fa':('#'+k2.getHexString()),
    skyHoriz:isTriadLobby?'#bae6fd':('#'+k3.getHexString()),
    skin:SK[P.sk]||SK[0],emoteId:EMO.id,emoteT:EMO.t,
    mode:isTriadLobby?'triad':isCityLobby?'city':'br',
    partyAvatars:LOBBY_AVATARS.map(av=>({sideX:av.sideX,skin:SK[av.member.skin]||SK[0],emote:av.member.emote,emoteT:av.member.emoteT||Date.now()}))
   });
  }
  scheduleNext();return;
 }
 if(!isCanvas2D){
  c.g.visible=c.sh.visible=!P.bus&&!(DRV&&VT[DRV.k].enc);P.fa=(P.fa||0)+((EMO.id>=0&&!FP?Math.PI:0)-(P.fa||0))*Math.min(1,9*dt);
  if(DRV){c.g.position.set(P.x,P.y,P.z);c.g.rotation.order='YXZ';c.g.rotation.set(DRV.pt,DRV.yaw,DRV.rl+DRV.ln)}
  else{c.g.rotation.order='XYZ';c.g.position.set(P.x,P.y+(P.eb||0),P.z);c.g.rotation.y=P.yaw+P.fa+EYV;if(P.down)c.g.rotation.x=-1.45}
  c.sh.position.set(P.x,P.gh+.04,P.z);
  const d=dirs();
  if(DRV)_camHd.set(P.x+d.cy*.4,P.y+(VT[DRV.k].enc?1.7:1.9),P.z-d.sy*.4);
  else if(FP)_camHd.set(P.x,P.y+1.65-.35*P.crs-P.land*.25,P.z);
  else _camHd.set(P.x+d.cy*.95,P.y+1.74-.4*P.crs-P.land*.35,P.z-d.sy*.95);
  camT.copy(_camHd).addScaledVector(d.f,FP?.25:-(DRV?VT[DRV.k].cam:3.9));camT.y=Math.max(camT.y,(TRIAD.active?triadHeight(camT.x,camT.z,camT.y):H(camT.x,camT.z))+.6);
  {_rayDv.copy(camT).sub(_camHd);const L=_rayDv.length(),mg=FP?.34:.46;if(L>.001){_rayDv.divideScalar(L);let m=rayWall(_camHd,_rayDv,L+mg,1);if(BUILD_MESHES.length){ray.far=L+mg;ray.set(_camHd,_rayDv);const bh=ray.intersectObjects(BUILD_MESHES,false)[0];if(bh)m=Math.min(m,bh.distance)}if(m<L+mg)camT.copy(_camHd).addScaledVector(_rayDv,Math.max(FP?0:.12,m-mg))}}
  {const ncl=FP?.08:.2;if(cam.near!==ncl){cam.near=ncl;cam.updateProjectionMatrix()}}
  FP?cam.position.copy(camT):cam.position.lerp(camT,1-Math.exp(-25*dt));
  if(!FP){_rayDv.copy(cam.position).sub(_camHd);const L2=_rayDv.length();if(L2>.001){_rayDv.divideScalar(L2);const m2=rayWall(_camHd,_rayDv,L2+.46,1);if(m2<L2+.46)cam.position.copy(_camHd).addScaledVector(_rayDv,Math.max(.12,m2-.46))}}
  _tmpV.copy(_camHd).addScaledVector(d.f,30);cam.lookAt(_tmpV);dome.position.copy(cam.position);
  ren!.render(sc,cam);
 }else if(c2d){
  if(!MAPBG)MAPBG=bakeMap();
  const bpPlace=buildMode?computeBuildPlacement(BP):null;
  const remList:any[]=[];
  REMOTES.forEach(rp=>remList.push({x:rp.x,y:rp.y,z:rp.z,yaw:rp.yaw,dead:Boolean(rp.dead),bus:Boolean(rp.bus),ally:isAllyRemote(rp),gl:Boolean(rp.gl),cr:rp.crouch||0,fl:rp.fl||0,skinColor:(SK[rp.skin]||SK[0]).s}));
  const curSkin=SK[P.sk]||SK[0];
  c2d.renderMatch({
   width:innerWidth,height:innerHeight,pr:Math.min(1.0,pr),now,T,mode3D:renderModePref!=='c2d',fov:cam.fov,
   skyTop:'#'+k1.getHexString(),skyMid:'#'+k2.getHexString(),skyHoriz:'#'+k3.getHexString(),
   mapR:R,mapBg:MAPBG,heightAt:TRIAD.active?(x:number,z:number)=>triadHeight(x,z,0):H,
   buildings:TRIAD.active?[]:BL,cities:(TRIAD.active?[]:CITY.active?[CITIES[0]]:CITIES) as any,snowZone:TRIAD.active||CITY.active?{ok:0}:XM as any,
   player:{x:P.x,y:P.y,z:P.z,yaw:P.yaw,pitch:P.pitch,fp:FP,bus:P.bus,down:P.down,spec:P.spec,cr:P.cr,fl:P.fl,gliding:Boolean(P.c?.ch?.visible),hp:P.hp,skinColor:curSkin.s,pantsColor:curSkin.p,ph:P.ph,tool,kick:P.kick,eb:P.eb||0,driveKind:DRV?DRV.k:null},
   aiming,buildMode,
   buildPreview:bpPlace?{type:BP,x:bpPlace.bx_,y:bpPlace.base,z:bpPlace.bz,ry:bpPlace.ry,canAfford:getMatQty()>=10}:null,
   stormR:SR,flashAlpha:flashA,tintAlpha:tintA,
   trees:TRIAD.active?[]:TREES,rocks:TRIAD.active?[]:ROCK_COLL,builds,chests:TRIAD.active?[]:CH,loot:TRIAD.active?[]:LOOT,vehicles:TRIAD.active?[]:VEH,bots,minis:TRIAD.active||CITY.active?[]:MINI,
   snowman:TRIAD.active||CITY.active?null:SN.m,remotes:remList,drops:TRIAD.active||CITY.active?[]:SDR,hammer:TRIAD.active||CITY.active?null:(HMR.g?HMR:null),pings:PINGS,tracers:TRC_POOL,bus:BUS,
   triad:TRIAD.active?{active:true,bases:TRIAD_BASES,covers:[],ramps:[],pads:[],countdown:TRIAD.countdown}:undefined,
   city:CITY.active?{active:true,cx:CITY.capX,cz:CITY.capZ,limit:CITY.limit,stormOn:CITY.stormOn}:undefined
  });
 }
 scheduleNext()}
try{const rp=sessionStorage.getItem('mr_replay');if(rp){sessionStorage.removeItem('mr_replay');const o=JSON.parse(rp);if(o&&o.mode){mode=o.mode;NBOT=Math.max(10,Math.min(30,Math.round(+o.nb||NBOT)));if(typeof o.storm==='boolean'){cityStormOn=o.storm;document.querySelectorAll('#modeStormRow [data-city-storm]').forEach(x=>x.classList.toggle('on',(x as HTMLElement).dataset.cityStorm===(cityStormOn?'1':'0')));if($('cityStormVal'))$('cityStormVal').textContent=cityStormOn?'ACTIVADA':'DESACTIVADA'}const nb=$('nb') as HTMLInputElement|null;if(nb){nb.value=String(NBOT);if($('nbv'))$('nbv')!.textContent=String(NBOT)}syncModeDiscoveryUI(mode);syncLobbyModeCard();setTimeout(()=>{if(!started)$('go').click()},3300)}}}catch(e){}
rafId=requestAnimationFrame(loop);
return ()=>{disposed=true;cancelAnimationFrame(rafId);clearTimeout(queueLaunchTimer);clearInterval(EMT);clearInterval(CHs);_ev.forEach(([t,ev,fn,opt])=>t.removeEventListener(ev,fn,opt));try{inputMgr.dispose();authUnsub();if(invitesUnsub)invitesUnsub();clearLobbyAvatars();cleanupRemotes();net.dispose();ach.dispose()}catch(e){};try{PINGS.forEach(p=>{sc.remove(p.mesh);p.el.remove()});PINGS.length=0;TRC_POOL.forEach(t=>{sc.remove(t.line);t.geo.dispose()});TRC_MAT_P.dispose();TRC_MAT_B.dispose();DMG_POOL.forEach(d=>{if(d.el.parentNode)d.el.parentNode.removeChild(d.el)});BM_CACHE.forEach(m=>m.dispose());BM_CACHE.clear();BUILD_GEOS.forEach(g=>g.dispose());BUILD_MATS.forEach(m=>m.dispose());RING_GEO.dispose();HM_BOLT_GEO.dispose();HM_BOLT_MAT.dispose();PING_RING_GEO.dispose();PING_BEAM_GEO.dispose();PING_RING_MAT.loc.dispose();PING_RING_MAT.enemy.dispose();GHOST_MAT.dispose();SN_BALL_GEO_LG.dispose();SN_BALL_GEO_SM.dispose();MF_CORE_GEO.dispose();MF_FIN_GEO.dispose();MF_CONE_GEO.dispose();MF_CORE_MAT.dispose();MF_FIN_MAT.dispose();if(buildGhost)sc.remove(buildGhost);if(envRT)envRT.dispose();if(pmrem)pmrem.dispose();if(TR_ENV)TR_ENV.dispose();if(ren){ren.dispose();ren.domElement.remove()}if(c2d)c2d.dispose();if(TR)TR.dispose()}catch(e){};['radar','veh','vp','specHud','vanHud','dth'].forEach(id=>{const el=$(id);if(el)el.remove()});[aTag,dMsg,flashEl,tintEl,HM.hud,gHud,shopEl,...npcLbl].forEach(el=>{if(el&&el.parentNode)el.parentNode.removeChild(el)})};
}
