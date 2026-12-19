import * as T from 'three';
import {timeMode,sunDir,weatherClock} from './painted.mjs';
export function climate(scene,sun,ambient,road,streetGlow,rooms){
 const ctrl=document.getElementById('weather');
 const rainPos=new Float32Array(1800*6),rainGeo=new T.BufferGeometry(),verts=new T.BufferAttribute(rainPos,3);rainGeo.setAttribute('position',verts);
 const rain=new T.LineSegments(rainGeo,new T.LineBasicMaterial({color:0xc2dcff,transparent:true,opacity:.31,depthWrite:false}));
 rain.frustumCulled=false;scene.add(rain);
 const flock=new T.BufferGeometry(),wing=new T.BufferAttribute(new Float32Array(19*18),3);flock.setAttribute('position',wing);
 const birds=new T.Mesh(flock,new T.MeshBasicMaterial({side:T.DoubleSide,color:0x151d27}));birds.frustumCulled=false;scene.add(birds);
 const steamGeo=new T.BufferGeometry(),puff=new T.BufferAttribute(new Float32Array(45*3),3);steamGeo.setAttribute('position',puff);
 const steam=new T.Points(steamGeo,new T.PointsMaterial({transparent:true,opacity:.078,size:1.55,depthWrite:false,color:0xffe6c6}));
 steam.frustumCulled=false;scene.add(steam);
 const winter=new T.Color(0x263957),gold=new T.Color(0xffad83),rose=new T.Color(0xff93ad),blue=new T.Color(0xaccbd9),grey=new T.Color(0x98a6ba);
 let elapsed=0,cycleTime=0,last='',lastShadow=-1,flash=0;
 const tints=[new T.Color(0x9ca8ff),new T.Color(0xffb762),new T.Color(0xfff1de)];
 const skyDir=sunDir.clone();
 let nextEvent=22+Math.random()*32;
 return function tick(dt,cam,requested,indoor,renderer){
  elapsed+=dt;const t=elapsed;
  if(requested==='cycle')cycleTime+=dt;else cycleTime=0;
  let day=requested==='cycle'?-Math.sin(cycleTime*Math.PI/120):({day:1,dawn:0,dusk:0,night:-1}[requested]??0);
  let sunrise=requested==='dawn'||requested==='cycle'&&Math.cos(cycleTime*Math.PI/120)<0;
  const weather=ctrl.value,wet=weather==='rain',overcast=wet?.91:weather==='cloud'?.69:weather==='snow'?.44:0;
  timeMode.value=day;weatherClock.value.set(t,overcast,sunrise?1:0);
  const event=requested+'-'+weather;
  if(event!==last||requested==='cycle'){
   const light=Math.max(0,day),dark=Math.max(0,-day);
   ambient.intensity=1.09+light*.94-dark*.63;
   sun.intensity=(3.55+light*.42-dark*3.13)*(1-overcast*.87);
   sun.color.copy(tints[1]).lerp(day>0?tints[2]:tints[0],Math.abs(day));
   sunDir.copy(skyDir);sunDir.x*=sunrise?-1:1;sunDir.y=.13+.87*light;sunDir.normalize();
   sun.position.copy(sunDir).multiplyScalar(260);sun.position.y=Math.max(58,sun.position.y);
   scene.fog.color.copy(sunrise?rose:gold).lerp(day<0?winter:blue,Math.abs(day)).lerp(grey,overcast*.6);
   scene.fog.density=.00274-.00082*light+(weather==='mist'?.0023:overcast*.0011);
   scene.environmentIntensity=(.29+light*.47-dark*.11)*(wet?1.55:1);
   streetGlow.opacity=.36+dark*.44-light*.26;
   road.roughness=wet?.125:.8;road.metalness=wet?.58:.1;
   if(last!==event||t-lastShadow>1.5){renderer.shadowMap.needsUpdate=true;lastShadow=t}
   last=event;
  }
  if(t>nextEvent){nextEvent=t+35+Math.random()*56;if(wet)flash=.27}
  if(flash>0){ambient.intensity+=flash;flash=Math.max(0,flash-dt*1.1)}
  rain.visible=wet&&!indoor;
  if(rain.visible){
   for(let i=0;i<1800;i++){
    const y=cam.position.y+26-((i*3.13+t*20)%40);
    const x=cam.position.x+i*23.731%60-30+.12*(y-cam.position.y);
    const z=cam.position.z+i*18.179%60-30;
    verts.setXYZ(i*2,x,y,z);verts.setXYZ(i*2+1,x+.056,y+.45,z);
   }verts.needsUpdate=true
  }
  for(let i=0;i<19;i++){
   let x=Math.sin(t*.096)*79+Math.sin(7.7*i)*5+1.9*i,z=Math.cos(t*.096)*84+i*1.46;
   let y=87+Math.sin(t*.37+i)*3+.29*i,w=Math.sin(t*7+i*2.7)*.53;
   for(let j=0;j<2;j++){let s=j?1:-1,k=i*6+j*3;wing.setXYZ(k,x-.42,y,z);wing.setXYZ(k+1,x+.32,y+.07,z);wing.setXYZ(k+2,x-.46,y+w,z+1.03*s)}
  }wing.needsUpdate=true;
  const vent=rooms[2];for(let i=0;i<45;i++){let f=(i*.39+t*.19)%1;puff.setXYZ(i,vent.x+4+f*f*3+Math.sin(i)*f,vent.height+f*7,vent.z-2+Math.cos(i)*f)}puff.needsUpdate=true;
 }
}
