/** West river. Sky, bridge and quay silhouettes are evaluated along the
 * reflected view ray. Does not require a second scene render. */
export function installRiver(T,scene,assets){
 const group=new T.Group();group.name='West River';scene.add(group);
 const clock={value:0},hour={value:0};
 const water=new T.Mesh(new T.PlaneGeometry(134,1800),new T.ShaderMaterial({
  uniforms:{clock,hour},vertexShader:`
  varying vec3 vPos;
  void main(){vPos=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);}`,
  fragmentShader:`
  uniform float hour,clock; varying vec3 vPos;
  float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
  float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
  void main(){
   vec2 p=vPos.xz;
   float t=clock*.41,day=max(hour,0.),night=max(-hour,0.);
   float a=noise(p*vec2(.34,2.1)+vec2(t,-t))-.5;
   float b=noise(p*vec2(.73,4.6)-vec2(0.,t*1.6))-.5;
   vec3 V=normalize(vPos-cameraPosition);
   vec3 R=normalize(vec3(V.x+a*.079+b*.036,-V.y+a*.084+b*.052,V.z));
   vec3 sunset=mix(vec3(.96,.465,.26),vec3(.11,.18,.33),smoothstep(.0,.48,R.y));
   vec3 sky=mix(sunset,vec3(.34,.59,.79),day);
   sky=mix(sky,vec3(.036,.055,.14),night);
   vec3 deep=mix(vec3(.028,.12,.19),vec3(.006,.026,.057),night);
   vec3 color=mix(deep,sky,.18+.58*pow(1.-abs(V.y),2.));
   float shore=R.x>0.?-175.:-308.;
   float ray=(shore-p.x)/(R.x+.00001),z=p.y+ray*R.z,h=ray*R.y;
   float silhouette=hash(vec2(floor(z/19.4),8.))*39.+8.;
   float building=(1.-smoothstep(silhouette-2.,silhouette+1.,h))*step(0.,h);
   color=mix(color,deep+vec3(.025,.013,.012),building*.65);
   float quay=pow(max(0.,1.-abs(fract(z/11.)-.5)*8.),3.)*(1.-smoothstep(2.,11.,h));
   float glint=step(.84,hash(floor(vec2(z/2.5,h/3.5))))*building;
   color+=vec3(.88,.4,.11)*(quay+.20*glint)*(.5+night*.55-day*.35);
   float bridge=(-63.-p.y)/(R.z+.00001);
   float x=p.x+bridge*R.x,y=bridge*R.y;
   float pier=1.-smoothstep(1.7,2.3,min(abs(x+205.),abs(x+279.)));
   if(bridge>0. && y<48. && x>-313. && x<-170.){
    color=mix(color,vec3(.11,.033,.026),.68*max(pier,1.-smoothstep(1.,1.9,abs(y-11.))));
   }
   float ripple=smoothstep(.22,.37,a+b*.37);
   color+=ripple*vec3(.133,.178,.211)*(1.-.78*night);
   color+=vec3(.97,.64,.34)*(1.-day)*(1.-night)*smoothstep(.91,.995,dot(R,normalize(vec3(-.84,.13,-.555))))*(.18+ripple*.91);
   color=mix(color,sky,smoothstep(220.,650.,distance(vPos,cameraPosition))*.88);
   gl_FragColor=vec4(color,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`
 }));
 water.rotation.x=-Math.PI/2;water.position.set(-242,-.48,0);group.add(water);
 const boxGeo=new T.BoxGeometry(),tube=new T.CylinderGeometry(.5,.5,1,10);
 const brick=0xb04c35,iron=0x304658,ivory=0xd9c7aa,grit=0x71777c,yellow=0xd58d35;
 const mat=new T.MeshStandardMaterial({roughness:.71,envMapIntensity:.35});
 const lit=new T.MeshBasicMaterial({color:0xffe6b2});
 const v=(...a)=>new T.Vector3(...a),up=v(0,1,0),batches=new Map(),tmp=new T.Object3D();
 function item(x,y,z,w,h,d,c,rot,shape=boxGeo){
  const key=c===null?'light':shape===tube?'tubes':'blocks';
  if(!batches.has(key))batches.set(key,{shape,rows:[]});
  tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.rotation.set(0,0,0);
  if(rot)tmp.quaternion.setFromUnitVectors(up,rot);
  tmp.updateMatrix();batches.get(key).rows.push([tmp.matrix.clone(),c??0xffffff]);
 }
 function rod(a,b,s,c){const p=a.clone().lerp(b,.5),delta=b.clone().sub(a);item(...p.toArray(),s,delta.length(),s,c,delta.normalize())}
 function lamp(x,y,z){item(x,y,z,.29,.29,.29,null)}
 // Suspension bridge. The west and east footings sit outside both navigation lanes.
 const span=-63;
 item(-245.3,10.36,span,138.4,1.14,10.7,iron);
 item(-245.3,10.98,span,138.4,.14,9.3,0x444651);
 for(const x of [-279,-205]){
  item(x,.51,span,7.3,2.6,17,grit);
  item(x,2.05,span,6.12,.59,15.2,ivory);
  for(const s of [-1,1]){
   const z=span+s*5.96;
   item(x,24.21,z,2.55,44.01,2.55,brick);
   item(x,46.6,z,3.06,1.17,3.06,ivory);
   item(x,47.41,z,1.76,.53,1.76,brick);
   item(x,47.95,z,.46,.54,.46,null);
   for(const side of [-1,1])item(x+side*1.18,26.06,z+s*1.19,.33,39.75,.41,0xdf784d);
  }
  for(const level of [8,25,34,43])item(x,level,span,2.22,1.2,10.9,brick);
  for(const y of [25,34])for(const s of [-1,1])rod(v(x,y,span+5*s),v(x,y+9,span-5*s),.62,brick);
 }
 for(const s of [-1,1]){
  const z=span+s*5.01;
  item(-245.3,11.67,z,138.4,.23,.26,brick);
  item(-245.3,9.45,z,138.4,.39,.39,brick);
  let prev;
  for(let n=-36;n<=33;n++){
   const x=-242+n*2,u=Math.abs(n)/18.5;
   const h=u<1?17+29*u*u:13+33*Math.pow(2-u,2);
   const p=v(x,h,z);
   if(prev)rod(prev,p,.31,0xb25839);
   if(n%2===0){rod(v(x,11.56,z),p,.115,0x7f4538);lamp(x,h+.1,z)}
   item(x,10.54,z,.15,2.16,.19,brick);
   if(n%4===0){item(x,12.46,z,.101,3.08,.101,iron);lamp(x,14.01,z)}
   prev=p;
  }
 }
 for(const side of [-1]){
  const edge=-242+side*72.4;
  for(let j=0;j<20;j++){
   const x=edge+j*side*1.35;
   item(x,10.38-j*.54,span,1.42,1.04,10.56,iron);
   for(const k of [-1,1])item(x,11.08-j*.54,span+4.91*k,1.42,.51,.28,brick);
  }
 }
 // Rounded slip road to the first quay junction. A single ribbon avoids
 // intersections with the neighbouring buildings and stair-stepped paving.
 const deck=[],uv=[];
 let old;
 for(let j=0;j<=32;j++){
  const u=j/32,theta=Math.min(1,u*2)*Math.PI*.5;
  const x=-176+8*Math.sin(theta),z=span+8*(1-Math.cos(theta))+Math.max(0,u-.5)*26;
  const y=11.05*(1-u),row=[-1,1].map(s=>v(x-s*4.85*Math.sin(theta),y,z+s*4.85*Math.cos(theta)));
  if(old){
   deck.push(...old[0].toArray(),...old[1].toArray(),...row[1].toArray(),...old[0].toArray(),...row[1].toArray(),...row[0].toArray());
   for(let k=0;k<2;k++){
    const lift=v(0,.35,0);
    rod(old[k].clone().add(lift),row[k].clone().add(lift),.63,brick);
    rod(old[k],row[k],.91,iron);
   }
  }
  if(j%8===0&&j<32)item(x,y*.5-.17,z,2.1,y,2.1,grit);
  old=row;
 }
 const apron=new T.BufferGeometry();
 apron.setAttribute('position',new T.Float32BufferAttribute(deck,3));apron.computeVertexNormals();
 group.add(new T.Mesh(apron,new T.MeshStandardMaterial({color:0x444651,side:T.DoubleSide})));
 // Quay, mooring posts, lamps and tactile paving.
 item(-177,-.31,0,6.1,1.22,1300,0x8a7163);
 item(-177,.36,0,6.1,.16,1300,0xb19986);
 item(-180.12,.28,0,.62,.48,1300,ivory);
 item(-355,-.22,0,96,1.36,1300,grit);
 for(let s of [-1,1])item(-178,.04,s*466,43,1,548,0x504956);
 const benches=[],trees=[];
 for(let i=-22;i<=22;i++){
  const z=i*11;
  item(-179.68,2.47,z,.12,4.22,.12,iron);
  item(-179.68,4.76,z,.4,.6,.4,null);
  item(-179.68,5.08,z,.67,.085,.67,iron);
  item(-180.33,.16,z,.54,1.62,.54,0x534139);
  if(i%3===0)benches.push({x:-176.8,z:z+3.7,y:.45,yaw:-Math.PI/2});
  if(i%2!==0&&Math.abs(z-span)>7)trees.push({x:-175.7,y:.45,z,height:5.7,yaw:i});
 }
 assets.instance(group,'bench',benches);assets.instance(group,'pine',trees);
 for(const z of [-131,-98,-34,3,68,126]){
  item(-189,.33,z,19,.58,5.6,0x725440);
  for(let i=0;i<6;i++)for(const s of [-1,1])item(-181-i*3.35,.13,z+s*2.7,.54,2.22,.54,iron,null,tube);
 }
 // Silos, corrugated warehouses and two quayside cranes.
 for(let i=0;i<7;i++){
  const x=-315-i%2*4,z=-142+i*13;
  item(x,5,z,10,10,10,grit,null,tube);
  for(const y of [2,8.5,9.88])item(x,y,z,10.36,.41,10.36,brick,null,tube);
 }
 for(const z of [-161,-115,18,79]){
  const x=-308;
  for(const side of [-1,1])rod(v(x,0,z+side*3.1),v(x,16,z),.89,yellow);
  item(x,17,z,5,3.4,4,yellow);
  item(x+2.55,17.42,z,.17,1.46,3.69,iron);
  item(x,22,z,.83,11,.83,yellow);
  rod(v(x-9,15.4,z),v(x+23,22,z),1.25,yellow);
  rod(v(x,27.5,z),v(x+23,22,z),.19,iron);
  rod(v(x,27.5,z),v(x-9,15.4,z),.19,iron);
  item(x+19,16.75,z,.12,9.11,.12,iron);
  item(x+19,12.2,z,1.06,1.2,.9,yellow);
  lamp(x,27.6,z);
 }
 for(const z of [-122,-100,-86,19,37,97]){
  for(let j=0;j<4;j++)for(let k=0;k<2;k++)item(-188-j*2.67,1.33+k*2.52,z,2.54,2.48,6.1,[iron,brick,0x578078,yellow][(j+k)%4]);
  item(-189,-.11,z,16.9,.88,10.7,grit);
 }
 for(const [key,{shape,rows}] of batches){
  const m=new T.InstancedMesh(shape,key==='light'?lit:mat,rows.length);
  const c=new T.Color();rows.forEach(([pose,k],i)=>{m.setMatrixAt(i,pose);m.setColorAt(i,c.setHex(k))});group.add(m);
 }
 const boats=[];
 function ferry(x,z,s){
  const boat=new T.Group();group.add(boat);
  const hull=new T.Shape();hull.moveTo(-2.04,-6);hull.lineTo(2.04,-6);hull.lineTo(2.18,3.5);hull.quadraticCurveTo(2.03,6,0,7.8);hull.quadraticCurveTo(-2.03,6,-2.18,3.5);hull.closePath();
  const hullGeo=new T.ExtrudeGeometry(hull,{depth:1.55,bevelEnabled:false});hullGeo.rotateX(Math.PI/2);
  const keel=new T.Mesh(hullGeo,new T.MeshStandardMaterial({color:s>0?brick:iron}));keel.position.y=1.09;boat.add(keel);
  const parts=[[0,1.2,-1,4,.27,9.7,ivory],[0,2.1,-.8,3.36,1.68,7.71,ivory],[0,2.34,-.8,3.44,.78,7.85,iron],[0,3,-.8,3.76,.21,8.37,ivory],[0,3.62,.89,2.57,1.08,3.44,iron],[0,4.23,.89,2.91,.16,3.81,ivory],[0,3.8,-2.76,.91,1.61,.91,brick],[0,4.95,0,.12,1.61,.12,iron]];
  for(let j=-3;j<=3;j++)parts.push([0,2.32,j*1.1-.79,3.51,.91,.12,ivory]);
  const m=new T.InstancedMesh(boxGeo,mat,parts.length);
  parts.forEach(([a,b,c,w,h,d,k],n)=>{m.setMatrixAt(n,new T.Matrix4().makeScale(w,h,d).setPosition(a,b,c));m.setColorAt(n,new T.Color(k))});boat.add(m);
  const light=new T.Mesh(boxGeo,lit);light.position.y=5.81;light.scale.setScalar(.29);boat.add(light);
  boat.position.x=x;boat.rotation.y=s>0?0:Math.PI;boats.push({boat,z,s});
 }
 ferry(-217,-47,1);ferry(-252,-107,-1);ferry(-237,79,-1);
 return (time,mode=0,view)=>{
  clock.value=time;hour.value=mode;
  lit.color.setHex(0xffdb94).multiplyScalar(2.14-1.42*mode);
  for(const {boat,s,z} of boats){boat.position.z=((z+s*time*2.79+350)%700+700)%700-350;boat.position.y=-.49+.061*Math.sin(time*1.74+z);boat.rotation.z=.024*Math.sin(time+z)}
 };
}
