/** Street kit. Unit axes run left–right, up and out from each facade.
 * Every lot occupies a contiguous span in each instance buffer; cutaways
 * invalidate only those spans. No draw call per pane, sign or building. */
export const typologies = [
 // typology, mineral trim, window pitch, floor, glass fraction, crown, street sign
 ['Cast iron loft',0xc87c60,3.55,3.7,.68,'escape','ATELIER'],
 ['International',0x85aec2,2.4,3.8,.91,'spine','FORUM'],
 ['Brownstone',0xb96750,3.1,3.5,.51,'escape','BAKERY'],
 ['Garden flats',0xcdb89e,3.8,3.6,.68,'garden','BLOOM'],
 ['Seam factory',0xb1856b,4.6,4.4,.74,'flue','PRINT CO.'],
 ['Streamline',0x9dcac8,4.1,3.3,.93,'deck','RECORDS'],
 ['Deco hotel',0xe8c389,2.55,4,.55,'spire','HOTEL'],
 ['Copper mansard',0x71948d,3.5,3.9,.50,'dormer','BOOKS'],
 ['Warehouse',0x986552,4.15,4.55,.79,'tank','ROASTERS'],
 ['Broadcast',0x697f99,3.25,4.25,.78,'aerial','RADIO'],
 ['Open loggia',0xe6b48a,4.5,3.45,.82,'deck','ESPRESSO'],
 ['Merchant house',0xbd8b69,2.8,3.37,.56,'dormer','NOODLES'],
 ['SoHo studio',0xa36364,4,4,.74,'tank','GALLERY'],
 ['Atrium office',0x699ea1,2.5,3.5,.9,'garden','MARKET'],
 ['Exchange',0xc09c6e,2.95,4.3,.60,'spire','CENTRAL']
];
function labels(T){
 const canvas=document.createElement('canvas');canvas.width=768;canvas.height=1920;
 const c=canvas.getContext('2d');
 typologies.forEach(([,,,,,,name],i)=>{
  c.fillStyle=['#203843','#874738','#204b49','#382a39'][i%4];
  c.fillRect(0,i*128,768,128);
  c.fillStyle='#ffdda5';c.fillRect(12,i*128+9,744,4);c.fillRect(12,i*128+115,744,4);
  c.font='bold 73px Georgia';c.textAlign='center';c.textBaseline='middle';
  c.fillText(name.split('').join(' '),384,i*128+67,685);
 });
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 return map;
}
export function installArchitecture(T, scene, lots, assets, places){
 const stone=new T.MeshStandardMaterial({roughness:.79,metalness:.08,envMapIntensity:.35});
 const daylight={value:0},glass=new T.MeshBasicMaterial({toneMapped:true});
 // Filter mullions in screen space and keep their apparent width stable
 // between the street camera and the distant skyline.
 glass.onBeforeCompile=s=>{
  s.uniforms.cityHour=daylight;
  s.vertexShader='varying vec2 paneUV;varying vec3 paneWorld;\n'+s.vertexShader.replace('#include <project_vertex>',`
   paneUV=uv;paneWorld=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
   #include <project_vertex>`);
  s.fragmentShader='uniform float cityHour;varying vec2 paneUV;varying vec3 paneWorld;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    vec2 p=paneUV,fw=max(fwidth(p),vec2(.001));
    vec2 dist=min(p,1.-p);
    vec2 frame=smoothstep(vec2(.026)-fw*.5,vec2(.026)+fw*.5,dist);
    float crossbar=smoothstep(.016-fw.y*.55,.016+fw.y*.55,abs(p.y-.7));
    float mullion=smoothstep(.014-fw.x*.55,.014+fw.x*.55,abs(p.x-.5));
    float edge=mix(1.,frame.x*frame.y*mullion*crossbar,1.-smoothstep(.06,.32,max(fw.x,fw.y)));
    vec3 base=outgoingLight;
    float inside=step(base.b,base.r*.77);
    float night=max(-cityHour,0.),day=max(cityHour,0.);
    vec3 V=normalize(paneWorld-cameraPosition);
    float band=sin(dot(paneWorld,vec3(.27,.24,.25))+1.68*V.x);
    vec3 reflectSky=mix(vec3(.073,.129,.19),vec3(.33,.19,.15),smoothstep(.35,.68,band));
    reflectSky=mix(reflectSky,vec3(.16,.33,.41),day)*(.20+.80*p.y);
    vec3 sky=(base*.43+reflectSky*(.32+.31*day))*(1.-.77*night);
    float slat=1.-.33*(1.-smoothstep(.02,.04+fw.y,abs(p.y-.84)));
    vec3 room=base*(.53+.35*p.y+night*.61-day*.52)*slat;
    vec3 glow=mix(sky,room,inside);
    outgoingLight=mix(vec3(.013,.023,.042),glow,.21+.79*edge);
    #include <opaque_fragment>`);
 };
 const signs=new T.MeshBasicMaterial({map:labels(T)});
 const cube=new T.BoxGeometry(),tile=new T.PlaneGeometry(),post=new T.CylinderGeometry(.5,.5,1,10);
 const batches=new Map(),records=[],trees=[],cars=[],tanks=[],benches=[];
 const bulb=new T.MeshBasicMaterial({color:0xffe6a3});
 const leaves=new T.IcosahedronGeometry(.52,1);
 const foliage=new T.MeshStandardMaterial({roughness:1,flatShading:true});
 const lamp=(x,y,z,w,h,d)=>add('lighting',cube,bulb,x,y,z,w,h,d,0xffffff);
 const bush=(x,y,z,w,h,d,k)=>add('shrub',leaves,foliage,x,y,z,w,h,d,k);
 const pose=new T.Object3D(),color=new T.Color(),hide=new T.Matrix4().makeScale(0,0,0);
 const pi=Math.PI,ink=0x253346,bronze=0xad7451,gold=0xf2bc74,ivory=0xf3ddbb;
 const cold=[0x243b53,0x344c65,0x47647e,0x3e5b72,0x395064,0x314453,0x233145];
 const hot=[0xfeca82,0xdb8455,0xf2c085,0xffdb9b,0xffaf73];
 let record, cx,cz,sin,cos;
 function orient(p,a){cx=p.x;cz=p.z;sin=Math.sin(a);cos=Math.cos(a);pose.rotation.set(0,a,0,'YXZ')}
 function add(key,shape,mat,x,y,z,w,h,d,col,ang=0,slope=0){
  if(!batches.has(key))batches.set(key,{shape,mat,poses:[],colors:[]});
  const b=batches.get(key);
  if(!record.spans.has(b))record.spans.set(b,[b.poses.length,0]);
  record.spans.get(b)[1]++;
  pose.position.set(cx+x*cos+z*sin,y,cz+z*cos-x*sin);
  pose.scale.set(w,h,d);pose.rotation.z=ang;pose.rotation.x=slope;pose.updateMatrix();
  b.poses.push(pose.matrix.clone());b.colors.push(col);
 }
 const box=(x,y,z,w,h,d,k,a=0,s=0)=>add('trim',cube,stone,x,y,z,w,h,d,k,a,s);
 const pane=(x,y,z,w,h,k)=>add('glass',tile,glass,x,y,z,w,h,1,k);
 const pipe=(x,y,z,w,h,k)=>add('pipe',post,stone,x,y,z,w,h,w,k);
 function shop(i,span,radius){
  const front=radius+.12,accent=[0xa54435,0x275953,0x255069,0xcd7438][i%4];
  const w=Math.min(span-1.6,13),bay=w/5;
  box(0,2.25,front,w+.48,4.1,.19,ink);
  for(let n=-2;n<=2;n++){
   const x=n*bay;
   pane(x,1.81,front+.102,bay-.14,2.97,n===0?0x2a4656:0x9a6751);
   box(x,2.78,front+.15,bay,.115,.12,bronze);
   if(n===0){box(x+.64,1.36,front+.2,.08,.54,.11,ivory);continue}
   pane(x,2.98,front+.18,bay-.14,.26,hot[i%5]);
   box(x,.84,front+.21,bay,.15,.4,bronze);
   for(let j=-1;j<2;j++)box(x+j*.52,1.12,front+.16,.39,.45+.12*Math.sin(j+i),.29,[0x658583,0xd99051,0x99624d][j+1]);
  }
  for(let n=0;n<16;n++)box(w*((n+.5)/16-.5),3.37,front+.76,w/16,.11,1.45,n%2?ivory:accent,0,.26);
  add('signs',batches.get('signs')?.shape??tile.clone(),signs,0,4.22,front+.14,6.6,1.11,1,0xffffff);
  (batches.get('signs').rows??=[]).push(i);
  lamp(0,3.05,front+.61,w-.4,.077,.068);
  if(i%3===1&&radius<11){
   for(const x of [-4,4]){
    pipe(x,.54,front+2,.13,.81,ink);pipe(x,.98,front+2,1.36,.1,bronze);
    for(const j of [-1,1]){
     box(x+j,.57,front+2,.56,.11,.58,accent);box(x+j*1.23,.7,front+2,.09,.96,.53,accent);
     for(const a of [-1,1])box(x+j,.34,front+2+a*.21,.41,.42,.055,ink);
    }
   }
  }
 }
 function balcony(x,y,r,width,stair){
  box(x,y,r+.67,width,.17,1.35,stair?ink:ivory);
  box(x,y+1.04,r+1.28,width,.085,.075,ink);
  for(let j=-2;j<=2;j++)box(x+width*.24*j,y+.5,r+1.28,.071,1,.075,ink);
  for(let side of [-1,1])box(x+side*width*.48,y+1.04,r+.65,.072,.076,1.26,ink);
 }
 function facade(p,i,w,r,low,top,face){
  const [name,trim,pitch,floor,ratio,roof]=typologies[i];
  const main=!!p.facing, count=Math.max(1,Math.round((w-.6)/pitch)),dx=(w-.6)/count;
  const levels=Math.round((top-low)/floor),dy=(top-low)/Math.max(levels,1);
  if(levels<=0||w<3)return;
  const width=dx*ratio,height=dy*(ratio>.8?.77:.61);
  const residential=['deck','garden','escape'].includes(roof);
  for(let n=0;n<levels;n++){
   const y=low+dy*(n+.51),k=low+n*dy;
   if(n>0&&(n%3===0||ratio>.8))box(0,k+.085,r+.068,w-.05,.17,.22,trim);
   for(let j=0;j<count;j++){
    const x=(j-(count-1)*.5)*dx;
    const seed=(p.col*203+p.row*157+face*179+n*71+j*53+j*n*13+i*11)%131;
    const lit=seed<17||(seed<26&&roof==='garden');
    const shade=lit?hot[seed%5]:cold[(seed+j+n)%7];
    pane(x,y,r+.071,width,height,shade);
    if(seed===70&&!main)box(x,y-height*.3,r+.22,1.05,.62,.56,0xa7a499);
   }
   if(!main&&residential&&face===0&&n>=1&&w>9&&low<10){
    const escape=roof==='escape',x=-w*.22;
    if(escape||n%2===1){
     balcony(x,k+.12,r,4.2,escape);
     if(escape&&n>1){
      const sign=n%2?1:-1;
      box(x,k+.14-dy/2,r+.8,Math.hypot(3,dy),.12,.84,ink,sign*Math.atan2(dy,3));
      box(x,k+1.02-dy/2,r+1.17,Math.hypot(3,dy),.08,.08,ink,sign*Math.atan2(dy,3));
     }
    }
   }
  }
  for(let j=0;j<=count;j++){
   const x=(j-count*.5)*dx, edge=j===0||j===count;
   if(edge||main||ratio>.76||j%2===0)box(x,(low+top)*.5,r+.125,edge?.34:.156,top-low-.64,.27,trim);
  }
  box(0,top-.159,r+.13,w+.23,.32,.54,trim);
  box(0,top-.463,r+.04,w+.16,.16,.22,ink);
 }
 function roofKit(p,i,roof,h,r,w,d){
  const x=-w*.265,z=-d*.19;
  const W=w*(.18+r*.34),H=1+r*3,D=d*.32,X=w*.09;
  box(X,h+H+.15,0,W+.4,.31,D+.4,0x40536a);
  box(X,h+H+.32,0,W-.16,.07,D-.16,0x657785);
  const units=Math.max(1,Math.floor(W/2.5));
  for(let n=0;n<units;n++){
   const offset=(n-(units-1)*.5)*2.37;
   box(X+offset,h+H+.68,.48,1.96,.6,2.4,0x82948b);
   pipe(X+offset,h+H+1.01,.5,1.48,.14,ink);
   pipe(X+offset,h+H+1.09,.5,.34,.11,0x72838a);
   box(X+offset,h+H*.47,D*.5+.068,1.77,H*.67,.15,0x324054);
   for(let j=1;j<=3;j++)box(X+offset,h+H*(.15+j*.168),D*.5+.174,1.68,.082,.14,0x69818c);
  }
  for(let j=0;j<2;j++){
   box(X+(j?-.31:.31)*W,h+.17,-d*.259,.23,.29,d*.199,0x566570);
   box(X,h+.16,-d*.352,W*.68,.24,.22,bronze);
  }
  box(x,h+.56,z,2.28,1.16,2.22,0x5d7180);
  for(let j=-2;j<=2;j++)box(x,h+.66+j*.143,z+1.13,1.87,.065,.09,ink);
  pipe(x,h+1.2,z,1.42,.16,ink);
  if(roof==='tank'){
   record.tank=tanks.length;tanks.push({x:p.x+x,y:h,z:p.z+d*.18,height:6.4});
  }else if(roof==='flue'){
   for(let j of [-1,1]){
    pipe(x,h+4.1,1.94+j*1.2,1.4,8.2,0xa05843);pipe(x,h+7.61,1.94+j*1.2,1.51,.64,ivory);
   }
  }else if(roof==='garden'||roof==='deck'){
   for(let j=-1;j<=1;j++){
    box(j*w*.22,h+.45,d*.31,2.48,.9,1.18,bronze);
    box(j*w*.22,h+1.19,d*.31,2.4,.86+.18*j,1.1,0x427361);
   }
   for(let j=-2;j<=2;j++)box(w*.27,h+2.94,d*.25+j*.62,3.6,.14,.35,bronze);
   for(const j of [-1,1])for(const k of [-1,1])box(w*.27+j*1.62,h+1.47,d*.25+k*1.21,.13,2.94,.13,ink);
  }else if(roof==='dormer'){
   for(const j of [-1,1])box(0,h+1.21,j*d*.315,w*.79,.28,d*.30,0x476170,0,j*.63);
  }else if(roof==='spire'||roof==='aerial'||roof==='spine'){
   const base=h+1+r*3;
   pipe(w*.09,base+3,0,.22,6,ink);
   for(let j=0;j<3;j++)box(w*.09,base+4+j*.65,0,2-j*.46,.1,.12,gold);
  }
 }
 function planter(x,z,w,d){
  box(x,.49,z,w,.73,d,0x9b8168);
  box(x,.83,z,w+.14,.14,d+.1,0xc0ad8e);
  box(x,.928,z,w-.19,.06,d-.19,0x3e382c);
  for(let j=0;j<4;j++)bush(x+(j-1.5)*w*.22,1.21+.08*Math.sin(j),z+Math.cos(j)*.14,w*.375,.87+.19*Math.sin(x+j),d*.9,[0x417456,0x618959,0x3c664c,0x7d9957][j]);
 }
 function doorway(p,span,radius,trim){
  // Align with the existing door opening, sill centers and automatic leaves.
  box(0,4.78,radius+.08,span-.59,.33,.32,trim);
  box(0,8.96,radius+.105,span-.68,.29,.49,trim);
  for(const s of [-1,1]){
   for(const f of [.169,.339]){
    const x=(f-.5)*span*s;
    for(let n=0;n<2;n++){
     const y=[1.4,6.45][n];
     box(x,y-.07,radius+.135,span*.111,.18,.36,trim);
     box(x,y+2.22,radius+.115,span*.112,.17,.3,trim);
     for(const j of [-1,1])box(x+j*span*.051,y+1.07,radius+.076,.111,2.14,.197,bronze);
    }
   }
   const x=s*span*.25;
   box(x,2.39,radius+.075,.48,4.53,.39,trim);
   for(let h of [.46,.73,3.98,4.18])box(x,h,radius+.12,.66,.145,.49,ivory);
   box(x,2.64,radius+.275,.31,1.64,.225,ink);
   lamp(x,2.65,radius+.414,.206,1.36,.097);
   planter(s*span*.335,radius+.87,4.35,1.19);
   for(let j=0;j<3;j++)box(s*(3.52+.45*j),5.24,radius+.23,.22,1.2-.22*j,.49,trim);
  }
  for(let j=-4;j<=4;j++)lamp(j*.73,5.01,radius+1.27,.33,.09,.19);
  if(p.id==='hq'){
   for(let j=-6;j<=6;j++){
    const h=(7-Math.abs(j))*.323;
    box(j*.37,5.49+h*.5,radius+.44,.32,h,.4,gold);
   }
  }
 }
 const ids={hq:6,moex:1,grants:13,dev:0};
 let serial=0;
 for(const p of lots){
  record={plot:p,spans:new Map(),visible:true};records.push(record);
  const main=!!p.facing,i=main?ids[p.id]:(serial++*7+3)%15;
  const {height:h,width:w,depth:d}=p;
  const r=((p.row*7+p.col*17)%11)/10,mid=h*(.74+.21*r);
  const tiers=main?p.tiers:[{w,d,top:mid},{w:w*.8,d:d*.8,top:h}];
  const [name,trim,,,,roof]=typologies[i];p.architecture=name;
  for(let face=0;face<4;face++){
   orient(p,face*pi/2);
   const radius=(face%2?w:d)*.5,span=face%2?d:w;
   if(!main&&(face===0||face===2))shop(i,span,radius);
   if(main){
    const front=(p.facing===1?0:2)===face;
    for(const side of [-1,1]){
     box(side*(span/2-.28),7.4,radius+.18,.42,14.4,.43,trim);
     if(front)box(side*2.83,2.6,radius+.28,.5,5,.64,trim);
    }
    if(front){
     doorway(p,span,radius,trim);
     box(0,5.25,radius+.85,7.36,.41,1.84,trim);
     box(0,5.03,radius+1.69,6.85,.09,.24,gold);
    }
   }
   let low=main?.16:4.96;
   for(const [j,t] of tiers.entries()){
    if(!main||j>0)facade(p,i,face%2?t.d:t.w,(face%2?t.w:t.d)/2,low,t.top,face);
    low=t.top;
   }
   if(main&&p.id==='hq')for(let j=-1;j<=1;j++)box(j*1.05,126.6,2.32,.21,10-Math.abs(j)*2,.36,gold);
   if(main&&p.id==='moex')for(let j=-1;j<=1;j++)box(j*3.1,68.9,4.5,.21,2.5-Math.abs(j),.25,trim);
  }
  orient(p,0);
  if(!main){
   roofKit(p,i,roof,h,r,w,d);
   if(i%2===0)trees.push({x:p.x+12.6,z:p.z-8,height:5.7+i%3,yaw:r*pi});
   if(i%3===0)cars.push({x:p.x-5,y:-.09,z:p.z+17.25,yaw:pi/2,height:1.55});
  }
 }
 // Permanent streetscape, independent of building cutaways.
 record={spans:new Map()};orient({x:0,z:0},0);
 const parasol=new T.CylinderGeometry(.11,1.62,.65,12);
 function cafe(x,z){
  // Compact counter, open terrace and two umbrella tables.
  box(x,1.7,z,9.3,3.18,4.2,0xa97051);
  box(x,3.42,z,10.05,.32,5.09,0x283944);
  box(x,3.56,z,9.87,.11,4.88,0x54776e);
  for(let n=-5;n<=5;n++)box(x+n*.82,1.62,z+2.16,.144,2.97,.2,0x71442b);
  for(let n=-2;n<=2;n++)pane(x+n*1.6,2.01,z+2.29,1.5,1.64,0xd18c52);
  box(x,1.19,z+2.5,8.4,.15,.71,0xe6b580);
  for(let n=-7;n<=7;n++)box(x+n*.628,3,z+2.73,.63,.1,1.35,n%2?0xa64634:ivory,0,.24);
  add('signs',tile,signs,x,4.02,z+2.28,5.51,.94,1,0xffffff);batches.get('signs').rows.push(10);
  box(x,4.02,z+2.20,5.66,1.09,.12,ink);
  lamp(x,2.77,z+2.5,8,.09,.13);
  for(const s of [-1,1]){
   const X=x+s*3.1,Z=z+6.6;
   pipe(X,1.43,Z,.092,2.61,bronze);
   pipe(X,.96,Z,1.8,.14,0xc08d57);
   add('umbrellas',parasol,stone,X,2.96,Z,1,1,1,s===1?0xad4639:0xe4b45e);
   for(const j of [-1,1]){
    box(X+j*1.17,.62,Z,.76,.14,.7,bronze);
    box(X+j*1.49,.92,Z,.11,.73,.68,bronze);
    for(let k of [-1,1])box(X+j*1.17,.36,Z+k*.28,.62,.49,.079,ink);
   }
   planter(x+s*5.6,z+2,1.72,2.1);
  }
 }
 cafe(63,-66);
 cafe(61,-24);
 for(const [x,z] of [[-63,-63],[21,-63],[-21,63],[63,21],[63,63],[-63,63]]){
  for(const s of [-1,1]){
   const X=x+7*s,Z=z-6*s;
   box(X,.19,Z,10.25,.126,10.51,0x547458);
   box(X,.27,Z,10,.11,10.3,0x678253);
   for(let k=-1;k<=1;k++){
    const u=X+k*3.12,v=Z+2.12*Math.sin(k*3.42+x);
    pipe(u,2.11,v,.37,4.09,0x705543);
    for(let j=0;j<3;j++)bush(u+Math.cos(j*2.1)*1.01,4.5+.64*j,v+Math.sin(j*2.1)*1.21,4.01,3.83,3.64,[0x3a684c,0x658449,0x9a8f4c,0xa65333][Math.abs(k+j+x)%4]);
   }
   benches.push({x:X,y:.14,z:Z+s*6,yaw:s===1?0:pi});
   planter(X+s*2.2,Z+4.23*s,3.91,.96);
  }
 }
 // Small shade trees and bollards flank the four crossings, leaving clear
 // sightlines along the working agents' routes on x/z=±6.67.
 for(let sign of [-1,1])for(let side of [-1,1]){
  for(let n of [10.4,31.25]){
   if(n===10.4&&side===1&&sign===-1)continue;
   const x=n*sign,z=side*7.7;
   pipe(x,1.73,z,.22,3.18,0x664332);
   pipe(x,.18,z,1.33,.1,0x57534c);
   for(let j=0;j<3;j++)bush(x+.56*Math.sin(j*2),3.12+j*.57,z+.49*Math.cos(j*2),2.1+.4*j,2.05,2.19,[0x425d44,0x567543,0x839044][j]);
  }
  for(let n=0;n<5;n++){
   const x=sign*(15.83+n*2.62),z=side*6.28;
   pipe(x,.53,z,.18,.85,0x384555);pipe(x,.84,z,.195,.089,ivory);
  }
 }
 for(const axis of [-42,0,42])for(const offset of [-61,-24,24,61]){
  pipe(axis,-.09,offset,.91,.048,0x373f4a);
  for(let j=-2;j<=2;j++)box(axis,-.057,offset+j*.116,.61,.018,.054,ink);
 }
 if(benches.length)assets.instance(scene,'bench',benches);
 const tankGroup=tanks.length?assets.instance(scene,'water-tower',tanks):null;
 if(trees.length)assets.instance(scene,'tree',trees);
 if(cars.length)assets.instance(scene,'sedan',cars);
 for(const [key,b] of batches){
  if(key==='signs'){
   b.shape.setAttribute('shopRow',new T.InstancedBufferAttribute(new Float32Array(b.rows),1));
   b.mat.onBeforeCompile=s=>{
    s.vertexShader='attribute float shopRow;\n'+s.vertexShader.replace('#include <uv_vertex>',`
     #include <uv_vertex>
     vMapUv.y=(14.-shopRow+.02+.96*vMapUv.y)/15.;`);
   };
  }
  const mesh=b.mesh=new T.InstancedMesh(b.shape,b.mat,b.poses.length);
  mesh.name='City kit • '+key;
  for(let i=0;i<b.poses.length;i++){mesh.setMatrixAt(i,b.poses[i]);mesh.setColorAt(i,color.setHex(b.colors[i]));}
  mesh.receiveShadow=b.mat===stone;mesh.frustumCulled=false;
  scene.add(mesh);
 }
 const lightControl=document.getElementById('light');
 function update(hour){
  if(!Number.isFinite(hour))hour=({night:-1,day:1,dawn:.36,dusk:0}[lightControl?.value]??0);
  hour=Math.max(-1,Math.min(hour,1));
  daylight.value=hour;
  const night=1-(hour+1)*.5;
  bulb.color.setHex(0xffda87).multiplyScalar(.5+2.3*night);
  signs.color.setScalar(.78+.46*night);
  for(const entry of records){
   const p=entry.plot,visible=p.facing?p.shell.visible:p.rendered!==false;
   if(visible===entry.visible)continue;
   entry.visible=visible;
   if(entry.tank!==undefined)tankGroup.show(entry.tank,visible);
   for(const [b,[start,count]] of entry.spans){
    for(let i=start;i<start+count;i++)b.mesh.setMatrixAt(i,visible?b.poses[i]:hide);
    const attr=b.mesh.instanceMatrix;
    attr.addUpdateRange(start*16,count*16);attr.needsUpdate=true;
   }
  }
 }
 update();return update;
}
