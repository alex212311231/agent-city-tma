import * as T from 'three';
export function express(scene){
 const deck=new T.Group(),train=new T.Group(),cube=new T.BoxGeometry(),m=new T.Matrix4(),v=new T.Vector3(),q=new T.Quaternion(),zAxis=new T.Vector3(0,0,1);
 deck.position.z=84;scene.add(deck);deck.add(train);
 const batches=new Map();
 function part(parent,x,y,z,w,h,d,c,rot=0,lit=false){
 const key=parent.id+'-'+lit;
 if(!batches.has(key))batches.set(key,{parent,lit,list:[]});
 m.compose(v.set(x,y,z),q.setFromAxisAngle(zAxis,rot),new T.Vector3(w,h,d));
 batches.get(key).list.push([m.clone(),new T.Color(c).multiplyScalar(lit?1.5:1)]);
 }
 const ink=0x253448,paint=0x46767b,rust=0xa35035,cream=0xecc695;
 const d=(...a)=>part(deck,...a),b=(...a)=>part(train,...a);
 d(0,8.4,0,348,.43,5.3,ink);
 for(let s of [-1,1]){
 d(0,8.04,2.52*s,348,1,.26,paint);d(0,8.66,.84*s,348,.15,.13,0x939b95);
 d(0,9.3,2.6*s,348,.08,.08,cream);
 for(let x=-168;x<170;x+=4)d(x,8.96,2.6*s,.065,.75,.065,paint);
 for(let x=-147;x<160;x+=21){
 if(x%42===0)continue;
 d(x,3.8,5.45*s,.53,7.7,.45,paint);d(x,1,5.45*s,.76,2,.75,ink);
 d(x,6.42,5.45*s,3.95,.36,.33,paint,s*.59);
 d(x,5.96,5.45*s,3.95,.16,.29,rust,-s*.59);
 d(x,7.62,0,1.08,.72,11.4,paint);
 }}
 for(let x=-171;x<174;x+=1.2)d(x,8.62,0,.24,.14,3.17,0x634537);
 d(0,8.84,-4.34,54,.43,4.78,ink);d(0,9.1,-2.16,54,.04,.27,0xffb345);
 d(0,13.2,-4.45,54,.27,4.81,paint);d(0,13,-2.13,54,.15,.11,0xffbc62,0,true);
 for(let x=-24;x<=25;x+=6){d(x,11,-5.7,.19,4.16,.19,ink);d(x,12.7,-4.4,.15,.12,3.89,cream)}
 for(let j=0;j<4;j++){
 const x=(j-1.5)*12.4;
 b(x,10.64,0,12,2.83,2.86,0xd4cab2);b(x,12.16,0,11.8,.29,2.6,0x728588);
 b(x,12.42,0,5.2,.27,1.95,ink);b(x,9.17,0,11,.76,2.06,ink);
 for(let a of [-1,1]){
 b(x+6.03*a,10.86,0,.12,1.38,2.62,ink);
 b(x,11.88,1.45*a,11.98,.28,.1,rust);b(x,9.78,1.45*a,11.98,.39,.09,rust);
 for(let k=-4;k<=4;k++){
 const dx=x+k*1.28;
 if(Math.abs(k)===3)b(dx,10.53,a*1.458,1.2,2.32,.08,0x516272);
 b(dx,10.97,a*1.49,1.11,1.1,.08,ink);
 b(dx,10.98,a*1.55,.97,.94,.045,(j+k+6)%4?0xffc777:0x779699,0,true);
 b(dx,11.06,a*1.58,.04,.95,.048,ink);
 }
 b(x+6.12,10.06,a*.94,.11,.21,.33,0xffddb4,0,true)
 }}
 for(const {parent,lit,list} of batches.values()){
 const mesh=new T.InstancedMesh(cube,lit?new T.MeshBasicMaterial():new T.MeshStandardMaterial({roughness:.65}),list.length);
 list.forEach(([mat,col],i)=>{mesh.setMatrixAt(i,mat);mesh.setColorAt(i,col)});
 mesh.receiveShadow=true;parent.add(mesh)
 }
 let t=13;
 return dt=>{t=(t+dt)%88;let tt=t<44?t:88-t;train.position.x=tt<20?-153*(1-tt/20)**2:tt<24?0:153*((tt-24)/20)**2;}
}
