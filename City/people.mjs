// Background commuters are deliberately separate from actor profiles and live data.
const wrap=u=>((u+168)%336+336)%336-168;
function progress(t,begin,end) {
  const x=Math.min(1,Math.max(0,(t-begin)/(end-begin))),r=.18;
  return (x<r?x*x/(2*r):x>1-r?1-r-(1-x)*(1-x)/(2*r):x-r/2)/(1-r);
}
function bicycle(T){
 const root=new T.Group();
 root.userData.spokes=[];const tire=new T.MeshStandardMaterial({color:0x151623}),chrome=new T.MeshStandardMaterial({color:0xb5b3a5,metalness:.5}),coat=new T.MeshStandardMaterial({color:0x18b6ab});
 const V=(y,z,x=0)=>new T.Vector3(x,y,z);
 function line(a,b,mat,r=.021){
   const dir=b.clone().sub(a),bar=new T.Mesh(new T.CylinderGeometry(r,r,dir.length(),6),mat);
   bar.position.lerpVectors(a,b,.5);bar.quaternion.setFromUnitVectors(V(1,0),dir.normalize());root.add(bar);
 }
 for(const s of [-1,1]){
   const wheel=new T.Mesh(new T.TorusGeometry(.335,.027,6,24),tire);
   wheel.position.set(0,.35,s*.56);wheel.rotation.y=Math.PI/2;root.add(wheel);
   const spokes=[];
   for(let i=0;i<8;i++){const a=i*Math.PI/4;spokes.push(0,0,0,0,.33*Math.sin(a),.33*Math.cos(a));}
   const mesh=new T.BufferGeometry();mesh.setAttribute('position',new T.Float32BufferAttribute(spokes,3));
   const wire=new T.LineSegments(mesh,new T.LineBasicMaterial({color:0xbacacc})); wire.position.copy(wheel.position);root.add(wire);root.userData.spokes.push(wire);
 }
 const A=V(.35,-.56),B=V(.34,.05),C=V(.78,-.083),D=V(.81,.42);
 for(const [a,b] of [[A,B],[A,C],[B,C],[C,D],[B,D]])line(a,b,coat);
 line(V(.35,.56),V(1.055,.384),chrome);line(V(1.055,.384,-.26),V(1.055,.384,.26),tire,.022);
 line(C,V(.88,-.10),chrome);line(V(.89,-.22),V(.89,-.01),tire,.048);
 return root;
}

function trafficLights(T,scene){
 const metal=new T.MeshStandardMaterial({color:0x283345,roughness:.5});
 const green=new T.MeshBasicMaterial({color:new T.Color(0x43fda5).multiplyScalar(3.2)});
 const red=new T.MeshBasicMaterial({color:new T.Color(0xff3527).multiplyScalar(3.6)});
 const black=new T.MeshBasicMaterial({color:0x180d1a});
 const lamps=[];
 const poles=[],housings=[],heads=[[],[]];
 for(const x of [-42,0,42])for(const z of [-42,0,42])for(const sign of [-1,1]){
   const X=x+sign*7.95,Z=z+sign*7.95;
   poles.push([X,1.96,Z]);
   for(let axis=0;axis<2;axis++){
     const a=axis?X-sign*.54:X,b=axis?Z:Z-sign*.54;
     housings.push([a,3.54,b]);
     heads[axis].push([a-(axis?0:sign*.18),3.54,b-(axis?sign*.18:0)]);
   }
 }
 function batch(geom,paint,positions){
   const mesh=new T.InstancedMesh(geom,paint,positions.length);
   const m=new T.Matrix4();positions.forEach((v,i)=>mesh.setMatrixAt(i,m.makeTranslation(...v)));
   scene.add(mesh);return mesh;
 }
 batch(new T.CylinderGeometry(.051,.093,3.67,7),metal,poles);
 batch(new T.BoxGeometry(.37,.84,.37),metal,housings);
 for(const group of heads)lamps.push([-.20,.20].map(y=>batch(new T.SphereGeometry(.129,8,6),black,group.map(([x,h,z])=>[x,h+y,z]))));
 return phase=>lamps.forEach(([g,r],axis)=>{
    const go=phase>=axis*9&&phase<axis*9+8;
    g.material=go?green:black;r.material=go?black:red;
 });
}

// Bake articulated car bodies into three reusable static meshes for background traffic.
function carFleet(T,assets,scene,kind,count){
 const fleet=new T.Group();fleet.name='traffic-'+kind;scene.add(fleet);
 const matrices=Array.from({length:count},()=>new T.Matrix4());
 let batch;
 const original=assets.place(new T.Group(),kind,{width:1.9,height:kind==='suv'?1.68:1.53,depth:4.65,onReady(model){
   const p=[],n=[],c=[],pos=new T.Vector3(),normal=new T.Vector3(),nm=new T.Matrix3();
   model.updateWorldMatrix(true,true);
   model.traverse(o=>{
     if(!o.isMesh)return;
     const geo=o.geometry,{position,normal:ns}=geo.attributes;
     const name=o.material.name||'';
     const color=/glass/.test(name)?new T.Color(0x415678):/light_rear|lamp_red/.test(name)?new T.Color(2,.07,.02):o.material.color;
     nm.getNormalMatrix(o.matrixWorld);
     for(let j=0;j<(geo.index?.count||position.count);j++){
       const i=geo.index?geo.index.getX(j):j;
       pos.fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld);
       normal.fromBufferAttribute(ns,i).applyNormalMatrix(nm);
       p.push(pos.x,pos.y,pos.z);n.push(normal.x,normal.y,normal.z);c.push(color.r,color.g,color.b);
     }
   });
   const geo=new T.BufferGeometry();
   for(const [name,data] of [['position',p],['normal',n],['color',c]])geo.setAttribute(name,new T.Float32BufferAttribute(data,3));
   batch=new T.InstancedMesh(geo,new T.MeshStandardMaterial({vertexColors:true,metalness:.22,roughness:.38}),count);
   batch.frustumCulled=false;fleet.add(batch);
 }});
 return (i,x,y,z,yaw)=>{
   const m=matrices[i];m.makeRotationY(yaw).setPosition(x,y,z);
   if(batch){batch.setMatrixAt(i,m);if(i===count-1)batch.instanceMatrix.needsUpdate=true;}
 };
}

export function commuters(T,scene,nav,assets){
 const lights=trafficLights(T,scene);
 const routes=[[],[],[]],people=[];
 let index=0;
 for(let axis=0;axis<2;axis++)for(const road of [-84,-42,0,42,84])for(const sign of [-1,1]){
   const side=road+sign*(axis?-1.8:1.8);
   for(let j=0;j<3;j++){
     const block=(((road/42+axis*2+sign*2)+j*3)%8+8)%8;
     routes[(index++)%3].push({side,axis,sign,block});
   }
 }
 const fleets=['sedan','taxi','suv'].map((k,i)=>carFleet(T,assets,scene,k,routes[i].length));
 function resident(group,place){
   const root=new T.Group();scene.add(root);root.name='resident-'+people.length;
   const body=new T.Group();root.add(body);
   const n=people.length;
   const rig=assets.character(body,5+n,1.63+(n*7%11)*.021);
   people.push({root,body,rig,group,place,n,owed:0});return root;
 }
 for(const street of [-42,0,42])for(const sign of [-1,1])for(let j=-1;j<=1;j++){
   resident('cross',{street,sign,block:j*2+(sign===1?0:1),axis:street!==0&&j!==0?1:0});
 }
 for(const [x,z] of [[-16.7,-7.66],[27,7.82],[15.4,-7.86],[-28,7.80],[-58,7.99],[63,-62.12]]){
   for(const sign of [-1,1])resident('chat',{x:x+sign*.77,z,sign});
 }
 for(const X of [59.9,66.1])for(const sign of [-1,1])resident('cafe',{x:X+sign*1.17,z:-59.4,sign,y:.14});
 for(const [x,z] of [[-21,-21],[21,-21],[21,21],[-21,21]]){
   const h=x<0?(z<0?14.76:16):z<0?17:18;
   resident('terrace',{x:x+(x<0?(z<0?12.17:11.36):11.44),z:z+4,y:h,sign:Math.sign(x)});
 }
 for(const sign of [-1,1]){
   const bike=resident('bike',{street:sign===1?0:42,sign});
   const frame=bicycle(T);bike.add(frame);bike.userData.spokes=frame.userData.spokes;
 }
 let time=0;
 return function update(_,dt,motion,view,actors=[]){
   if(motion)time+=dt;
   const t=time%30,round=Math.floor(time/30);
   const roll=[round+progress(t,0,8),round+progress(t,9,17)];
   lights(t);
   for(let k=0;k<routes.length;k++){
     const list=routes[k];
     for(let i=0;i<list.length;i++){
       const {side,axis,sign,block}=list[i];
       const u=wrap(sign*(42*(block+roll[axis])-11.2));
       fleets[k](i,axis?side:u,nav.roadHeight,axis?u:side,axis?(sign>0?0:Math.PI):sign*Math.PI/2);
     }
   }
   for(const a of people){
     const {root,rig,group,place:q,n}=a;
     let mode='idle',speed=1.5,x=q.x,z=q.z,y=q.y,yaw=0;
     if(group==='cross'){
       const lane=q.street+q.sign*6.84;
       const start=q.axis?19.65:17.65,before=Math.min(1,t/16.8),crossing=Math.min(1,Math.max(0,(t-start)/9.76));
       const u=wrap(q.sign*(42*(round+q.block)+7.66+26.68*before+15.32*crossing));
       x=q.axis?lane:u;z=q.axis?u:lane;
       yaw=q.axis?(q.sign>0?0:Math.PI):q.sign*Math.PI/2;
       mode=t<16.8||t>=start&&t<start+9.76?'walk':'idle';speed=1.57;
     }else if(group==='bike'){
       x=wrap(q.sign*(42*roll[0]-12.2));z=q.street+q.sign*3.86;
       yaw=q.sign*Math.PI/2;mode=t<8?'cycle':'cycle-stop';y=nav.roadHeight;
       for(const rim of root.userData.spokes)rim.rotation.x=roll[0]*42/.35;
     }else if(group==='cafe'){
       yaw=-q.sign*Math.PI/2;mode='rest-seated';
     }else if(group==='chat'){
       yaw=-q.sign*Math.PI/2;mode=((time+n*3)%7)<3?'talk':'idle';
     }else{
       yaw=q.sign*Math.PI/2;mode=(time+n)%17<6?'phone':'rest';
     }
     root.position.set(x,y??nav.streetHeight(x,z),z);root.rotation.y=yaw;
     const dist=view?view.position.distanceTo(root.position):50;
     root.visible=dist<155;
     if(!root.visible)continue;
     a.owed+=motion?dt:0;
     if(a.owed<(dist>68?.125:dist>35?.066:.025)&&a.did)continue;
     a.did=true;rig.update(a.owed,mode,speed,motion?time:0);a.owed=0;
   }
 };
}


