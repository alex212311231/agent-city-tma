import * as T from 'three';
import {sweep} from './city-navigation.mjs';
const V=(...v)=>new T.Vector3(...v);
const presets={
 roof:[[1,91,76],[-21,91,-21],62],
 river:[[-226,31,43],[-157,20,-90],58],
 rail:[[1,15,101],[-10,10,84],62],
 cafe:[[70,2.4,-52],[63,2,-66],55],
 square:[[0,3.8,36],[-11,14,-28],68],
 free:[[0,27,64],[0,20,-9],62]
};
const shots=[
 [[91,94,126],[33,86,125],[-17,56,-17],51],
 [[0,31,115],[0,17,28],[-3,24,-58],68],
 [[39,4.5,0],[-13,4.5,0],[-76,5,0],64],
 [[-211,25,81],[-214,34,-18],[-135,18,-108],56],
 [[5,15,100],[-5,19,100],[0,9,84],61],
 [[-14,8,15],[-19,7,17],[-21,6.6,22],59,'dev'],
 [[-47,111,20],[-56,103,-13],[24,45,6],54],
];
export function director(canvas,obstacles,agents,rooms,onSelect,homes){
 const lens=new T.PerspectiveCamera(54,1,.085,3000), ray=new T.Raycaster(),angles=new T.Euler(0,0,0,'YXZ');
 let mode='orbit',timeline=0,start=null,drag=null,keys=new Set(),velocity=V(),filmOffice=null,lastCut=-1;
 const hint=document.querySelector('#hint'),fly=document.querySelector('#fly'),cinema=document.querySelector('#cinema');
 function set(m){
  keys.clear();mode=m;timeline=0;lastCut=-1;filmOffice=null;velocity.set(0,0,0);
  hint.hidden=m!=='free';hint.textContent='WASD · Q / E высота · мышь — обзор · Esc назад';
  fly.setAttribute('aria-pressed',m==='free');cinema.setAttribute('aria-pressed',m==='film');
  if(presets[m]){
   const [pos,at,fov]=presets[m];lens.position.fromArray(pos);lens.lookAt(...at);lens.fov=fov;angles.setFromQuaternion(lens.quaternion,'YXZ');
  }
 }
 window.addEventListener('keydown',e=>{if(mode==='free'&&!document.querySelector('dialog[open]'))keys.add(e.code)});
 window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>keys.clear());
 canvas.addEventListener('pointerdown',e=>{start=[e.clientX,e.clientY];drag=start;if(presets[mode])canvas.setPointerCapture(e.pointerId)});
 canvas.addEventListener('pointermove',e=>{if(!drag||!presets[mode])return;angles.y-=(e.clientX-drag[0])*.004;angles.x=T.MathUtils.clamp(angles.x-(e.clientY-drag[1])*.004,-1.47,1.47);drag=[e.clientX,e.clientY]});
 canvas.addEventListener('pointercancel',()=>{drag=start=null});
 canvas.addEventListener('pointerup',e=>{
  drag=null;if(!start||Math.hypot(start[0]-e.clientX,start[1]-e.clientY)>5||!lastView)return;
  const r=canvas.getBoundingClientRect();ray.setFromCamera({x:(e.clientX-r.left)*2/r.width-1,y:1-(e.clientY-r.top)*2/r.height},lastView);
  const hits=[];
  for(const a of agents)if(a.wrapper.visible){
   const b=new T.Box3().setFromCenterAndSize(a.wrapper.position.clone().add(V(0,.91,0)),V(.98,1.95,.98));
   const p=ray.ray.intersectBox(b,V());if(p)hits.push({d:p.distanceTo(ray.ray.origin),agent:a.profile.id})
  }
  for(const room of rooms)if(room.shell.visible){const h=ray.intersectObject(room.shell,false)[0];if(h)hits.push({d:h.distance,id:room.id})}
  for(const h of homes.values()){const p=ray.ray.intersectBox(h.bounds,V());if(p)hits.push({d:p.distanceTo(ray.ray.origin),agent:h.profileId})}
  const hit=hits.sort((a,b)=>a.d-b.d)[0];if(!hit)return;
  if(hit.agent)window.dispatchEvent(new CustomEvent('city-person',{detail:hit.agent}));
  else{set('orbit');onSelect(hit.id)}
 });
 canvas.addEventListener('wheel',e=>{if(presets[mode])lens.fov=T.MathUtils.clamp(lens.fov+e.deltaY*.03,22,82)},{passive:true});
 let lastView;
 function step(dt){
  timeline+=dt;filmOffice=mode==='film'?shots[Math.floor(timeline/9)%shots.length][4]:null;return filmOffice;
 }
 function view(base,dt,follow,place,level,walking){
  if(walking)return lastView=base;
  lens.aspect=base.aspect;
  if(mode==='film'){
   const k=Math.floor(timeline/9)%shots.length,[from,to,at,fov]=shots[k],t=(timeline%9)/9;
   const u=t*t*(3-2*t);
   lens.position.lerpVectors(V(...from),V(...to),u);lens.lookAt(...at);lens.fov=fov-6*u;
   lastCut=k;
  }else if(presets[mode]){
   lens.quaternion.setFromEuler(angles);
   if(mode==='free'){
    const n=k=>+keys.has('Key'+k);
    const v=V(n('D')-n('A'),0,n('S')-n('W')).applyQuaternion(lens.quaternion);v.y+=n('E')-n('Q');
    velocity.lerp(v.normalize().multiplyScalar(keys.has('ShiftLeft')?42:16),1-Math.exp(-dt*7));
    const dst=lens.position.clone().addScaledVector(velocity,dt);dst.y=T.MathUtils.clamp(dst.y,1.5,245);dst.clamp(V(-290,1.5,-310),V(295,245,310));
    lens.position.copy(sweep(T,lens.position,dst,obstacles,.78));
   }
  }else if(follow&&follow.wrapper.visible){
   const at=follow.wrapper.position.clone().add(V(0,follow.route?1.32:1.04,0));
   let offset=follow.route?V(3.1,2.35,4.7):V(follow.profile.id==='tester'?-1.48:1.7,.67,1.55).applyAxisAngle(V(0,1,0),follow.wrapper.rotation.y);
   const free=follow.route?sweep(T,at,at.clone().add(offset),obstacles,.14):at.clone().add(offset);
   if(lens.position.distanceTo(free)>8)lens.position.copy(free);else lens.position.lerp(free,1-Math.exp(-dt*6));
   lens.lookAt(at);lens.fov=lens.aspect<1?63:48;
  }else if(place?.office){
   const y=[.18,5.12,10.06][level??place.office.floor],face=place.facing;
   const pos=V(place.x+8.6,y+9.3,place.z+13.2*face);
   if(lens.position.distanceTo(pos)>12)lens.position.copy(pos);else lens.position.lerp(pos,1-Math.exp(-dt*6));
   lens.lookAt(place.x,y+1.5,place.z);lens.fov=lens.aspect<1?88:58
  }else return lastView=base;
  lens.updateProjectionMatrix();lens.updateMatrixWorld();return lastView=lens;
 }
 return {set,step,view,get active(){return mode!=='orbit'},get mode(){return mode},get filmOffice(){return filmOffice}}
}
