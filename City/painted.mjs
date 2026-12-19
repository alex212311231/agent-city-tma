import * as T from 'three';

// Pigments are supplied in sRGB and blended in linear light.
const palette={
 stone:['#1d293b','#a15a4b','#ffb04e',130],
 crown:['#74376c','#f59048','#ffe393',130],
 steel:['#142738','#45657a','#ff9585',68],
 brick:['#392b36','#a24d3c','#ff884b',57],
 grants:['#1c2035','#465375','#ff8073',64],
 tower:['#132e45','#468197','#ee7878',72],
 apartment:['#3d2c3a','#a24735','#ff9255',72],
 residential:['#19293b','#42577a','#f88189',71],
 far:['#273453','#965362','#ff966f',110],
};
export const sunDir=new T.Vector3(-.84,.13,-.555).normalize();
export const weatherClock={value:new T.Vector3()};
export const timeMode={value:0};
export function pigment(key,hero=false){
 const [lo,mid,hi,height]=palette[key];
 const mat=new T.MeshStandardMaterial({color:0xffffff,roughness:.99,metalness:0,envMapIntensity:0,side:T.DoubleSide});
 mat.customProgramCacheKey=()=> 'paint-v2';
 mat.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{ink:{value:new T.Color(lo)},plum:{value:new T.Color(mid)},ochre:{value:new T.Color(hi)},peak:{value:height},hero:{value:Number(hero)},hour:timeMode});
  s.vertexShader='varying vec3 locationWS;\n'+s.vertexShader.replace('#include <project_vertex>',`
   vec4 paintCoord=vec4(transformed,1.);
   #ifdef USE_INSTANCING
    paintCoord=instanceMatrix*paintCoord;
   #endif
   locationWS=(modelMatrix*paintCoord).xyz;
   #include <project_vertex>`);
  s.fragmentShader='varying vec3 locationWS;uniform vec3 ink,plum,ochre;uniform float peak,hero,hour;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 N=inverseTransformDirection(normal,viewMatrix);
   float altitude=clamp(locationWS.y/peak,0.,1.);
   float sideLight=dot(N,normalize(vec3(-.84,.13,-.555)));
   float face=dot(N,vec3(.39,.55,-.49));
   float glow=smoothstep(.35,1.12,altitude+.1*face);
   vec3 base=mix(ink,plum,smoothstep(.0,1.24,altitude));
   base*=.79+.52*face+.16*hero;
   float lightFace=smoothstep(.05,.4,sideLight);
   float sunlit=clamp(dot(reflectedLight.directDiffuse,vec3(1.,.53,.1)),0.,1.);
   float warmth=glow*(.062+.39*lightFace+.13*face)+.28*sunlit;
   vec3 paint=mix(base,ochre,clamp(warmth,0.,.94));
   if(hero>.5 && abs(N.y)<.2){
    float axis=abs(N.x)>.5?locationWS.z:locationWS.x;
    float rib=abs(fract((axis-21.)/2.1+.5)-.5);
    float stripe=1.-smoothstep(.032,.032+max(.012,fwidth(axis)*.48),rib);
    paint+=stripe*mix(plum,ochre,altitude)*(.06+.31*glow);
   }
   paint=mix(paint,ochre*.70,max(N.y,0.)*(.54+.31*sunlit));
   paint=mix(paint,paint*vec3(.22,.39,.61),max(0.,-hour));
   paint=mix(paint,paint*1.36+vec3(.049,.065,.12),max(hour,0.));
   if(hero<.5 && abs(N.y)<.2){
    vec2 grid=vec2((abs(N.x)>.5?locationWS.z:locationWS.x)*.36,locationWS.y*.29);
    vec2 cell=fract(grid);
    float pane=smoothstep(.115,.19,cell.x)*(1.-smoothstep(.78,.86,cell.x))*smoothstep(.14,.28,cell.y)*(1.-smoothstep(.71,.81,cell.y));
    float rnd=fract(sin(dot(floor(grid),vec2(23.132,78.77)))*4332.2);
    float visible=1.-smoothstep(185.,500.,length(vViewPosition));
    paint=mix(paint,paint*vec3(.53,.69,.79),pane*visible);
    paint+=vec3(.54,.235,.058)*step(.97+.17*hour,rnd)*visible*pane;
   }
   float dots=step(.73,cos(gl_FragCoord.x*1.55)*cos(gl_FragCoord.y*1.55));
   float edgeFade=1.-smoothstep(80.,275.,length(vViewPosition));
   paint*=1.-dots*.12*edgeFade;
   float brush=sin(locationWS.y*2.+sin(locationWS.x*1.7)+sin(locationWS.z*1.21));
   paint*=.98+.022*brush;
   outgoingLight=paint;
   #include <opaque_fragment>`);
 };
 return mat;
}

export function paintSky(){
 const sphere=new T.Mesh(new T.SphereGeometry(930,64,40),new T.ShaderMaterial({
  uniforms:{atmos:weatherClock,hour:timeMode,lightDir:{value:sunDir}},
  side:T.BackSide,depthWrite:false,
  vertexShader:'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`
  varying vec3 ray;
  uniform vec3 lightDir,atmos;
  uniform float hour;
  float hash(vec2 p){vec3 p3=fract(p.xyx*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
  float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
  float brush(vec2 p){return noise(p)*.54+noise(p*2.08)*.26+noise(p*4.3)*.14+noise(p*9.1)*.06;}
  void main(){
   vec3 n=normalize(ray);
   float y=max(n.y,0.);
   float d=distance(n,lightDir);
   float halo=exp(-d*3.);
   vec3 low=vec3(1.0,.40,.245);
   vec3 c=mix(low,vec3(1.14,.47,.16),smoothstep(.0,.046,y));
   c=mix(c,vec3(.83,.23,.21),smoothstep(.035,.157,y));
   c=mix(c,vec3(.14,.125,.27),smoothstep(.11,.293,y));
   c=mix(c,vec3(.027,.104,.196),smoothstep(.21,.56,y));
   c=mix(c,vec3(.012,.036,.13),smoothstep(.54,.96,y));
   vec2 p=vec2(n.x*3.1+n.z*2.+atmos.x*.018,y*19.+n.z*.88);
   p.y+=.36*noise(vec2(n.z*5.,n.x*4.));
   float cloud=brush(p)+.1*noise(p*vec2(2.,5.));
   float veil=smoothstep(.055,.175,y)*(1.-smoothstep(.28,.65,y));
   float rim=smoothstep(.51,.58,cloud)-smoothstep(.58,.65,cloud);
   c=mix(c,vec3(.19,.105,.17)+vec3(.31,.039,.008)*halo,veil*smoothstep(.54,.72,cloud)*.76);
   c+=vec3(.67,.15,.045)*rim*veil*(.22+halo);
   c+=vec3(.74,.26,.055)*halo*halo+vec3(.49,.29,.085)*exp(-d*16.);
   c+=vec3(2.1,1.75,.84)*(1.-smoothstep(.049,.0505,d));
   c=mix(c,mix(vec3(.83,.74,.72),vec3(.08,.27,.87),smoothstep(.0,.57,y)),max(hour,0.));
   vec3 night=mix(vec3(.072,.048,.155),vec3(.003,.005,.034),smoothstep(0.,.36,y));
   night+=smoothstep(.998,1.,hash(floor(n.xy*1250.)))*smoothstep(.05,.24,y)*.62;
   c=mix(c,night,max(-hour,0.));
   c=mix(c,c*vec3(1.,.72,1.26)+vec3(.09,.008,.066),atmos.z*(1.-abs(hour)));
   c=mix(c,mix(vec3(.48,.53,.64),vec3(.085,.124,.2),smoothstep(.0,.44,y))*mix(.56,1.3,cloud)*(1.-max(0.,-hour)*.82),atmos.y);
   c*=.989+.022*hash(gl_FragCoord.xy);
   gl_FragColor=vec4(c,1.);
  }`
 }));
 sphere.renderOrder=-5;
 return sphere;
}

// Leave the foreground in shade and build up the sunset haze in successive planes.
// This chunk is shared by the road, structures, vehicles and emissive paths.
export function setAerialPerspective(){
 const original=T.ShaderChunk.fog_fragment;
 const mixFog='gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );';
 if(!original.includes(mixFog))return;
 T.ShaderChunk.fog_fragment=original.replace(mixFog,`
 #ifdef FOG_EXP2
 if(fogColor.r>.93){
   float dist=max(0.,vFogDepth-113.);
   float depth=dist*fogDensity;
   float haze=1.-exp(-depth*depth);
   vec3 tint=mix(vec3(.155,.135,.24),fogColor,smoothstep(.22,1.52,depth));
   gl_FragColor.rgb=mix(gl_FragColor.rgb,tint,haze);
 }else{
   ${mixFog}
 }
 #else
 ${mixFog}
 #endif`);
}


