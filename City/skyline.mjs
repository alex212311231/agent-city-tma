import {paintSky,pigment} from './painted.mjs';
import * as T from 'three';
export function horizon(scene,orbit){
 let seed=127,rand=()=>((seed=seed*16807%2147483647)/2147483647);
 const V=(...a)=>new T.Vector3(...a), group=new T.Group();scene.add(group);
 const sky=paintSky();scene.add(sky);
 const towers=new T.InstancedMesh(new T.BoxGeometry(),pigment('far'),970),m=new T.Matrix4();let count=0;
 for(let a=-21;a<=21;a++)for(let b=-21;b<=21;b++){
 if(Math.max(Math.abs(a),Math.abs(b))<8||rand()<.49)continue;
 let x=a*28+rand()*6,z=b*28+rand()*6,h=18+rand()**3*124,w=10+rand()*14;
 if(count>=970||Math.abs(x+240)<85)continue;
 towers.setMatrixAt(count,m.makeScale(w,h,w).setPosition(x,h/2-2,z));towers.setColorAt(count++,new T.Color().setScalar(.24+rand()*.65))}
 towers.count=count;towers.instanceMatrix.needsUpdate=true;group.add(towers);
 orbit.autoRotateSpeed=.32;
 let tour=true;const btn=document.querySelector('#tour');function rotate(v){tour=v;btn.textContent=v?'Ⅱ　Облёт':'▶　Облёт';btn.setAttribute('aria-pressed',String(v))}
 btn.onclick=()=>{rotate(!tour);window.dispatchEvent(new Event('restart-orbit'))};orbit.addEventListener('start',()=>rotate(false));
 return (t,view,free,day,walk)=>{
 sky.position.copy(view.position);orbit.autoRotate=tour&&free;
 };
}
