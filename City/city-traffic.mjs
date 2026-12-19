import {commuters} from './people.mjs';
export function createVehicle(THREE,assets,kind) {
  const car=assets.place(new THREE.Group(),kind,{
    width:1.98,height:1.61,depth:4.85,
    onReady(model){
      car.userData.wheels=[];
      model.traverse(node=>{
        if(/^wheel_[FR][LR]$/.test(node.name))car.userData.wheels.push(node);
      });
    },
  });
  car.removeFromParent();
  return car;
}

export function streets(THREE,scene,navigation,bounds,assets){return {update:commuters(THREE,scene,navigation,assets)}}
export function createSnow(THREE,scene,offices) {
  const count=4000;
  const field=new Float32Array(count*3);
  const volume=new THREE.Vector3(282,108,282);
  for(let i=0;i<count;i++){
    field[i*3]=(i*119.713)%volume.x;
    field[i*3+1]=(i*137.117)%volume.y;
    field[i*3+2]=(i*192.817)%volume.z;
  }
  const texture=document.createElement('canvas');
  texture.width=texture.height=32;
  const ctx=texture.getContext('2d');
  const fade=ctx.createRadialGradient(16,16,2,16,16,16);
  fade.addColorStop(0,'#fff');
  fade.addColorStop(.34,'#ffffffee');
  fade.addColorStop(1,'#ffffff00');
  ctx.fillStyle=fade;
  ctx.fillRect(0,0,32,32);
  const material=new THREE.PointsMaterial({ color:0xffedcd,size:.42,transparent:true,opacity:.69,depthWrite:false,
    alphaTest:.07,map:new THREE.CanvasTexture(texture)});
  const center={value:new THREE.Vector3()};
  const elapsed={value:0};
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{uSnowCenter:center,uSnowTime:elapsed,uSnowVolume:{value:volume},
      uSnowWalls:{value:offices.map(({bounds})=>new THREE.Vector4(bounds.min.x,bounds.min.z,bounds.max.x,bounds.max.z))},
      uSnowRoofs:{value:offices.map(({ bounds })=>bounds.max.y)}});
    shader.vertexShader='uniform vec3 uSnowCenter; uniform vec3 uSnowVolume; uniform float uSnowTime; uniform vec4 uSnowWalls[4]; uniform float uSnowRoofs[4];\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
      'float speed=1.85+mod(position.x, 2.8); vec3 motion=vec3(uSnowTime*.41, -uSnowTime*speed, 0.0);\n'+
      'vec3 halfBox=uSnowVolume*.5; vec3 transformed=uSnowCenter+mod(position+motion-uSnowCenter+halfBox,uSnowVolume)-halfBox;\n'+
      'for(int i=0;i<4;i++){ vec4 wall=uSnowWalls[i]; if(transformed.y<uSnowRoofs[i] && all(greaterThan(transformed.xz,wall.xy)) && all(lessThan(transformed.xz,wall.zw))) { transformed.y=-500.0; }}');
    shader.vertexShader=shader.vertexShader.replace('#include <logdepthbuf_vertex>','gl_PointSize=min(gl_PointSize, 17.0);\n#include <logdepthbuf_vertex>');
  };
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(field,3));
  const points=new THREE.Points(geometry,material);
  points.name='world-space-snow';
  points.frustumCulled=false;
  scene.add(points);
  return { points,center,elapsed, update(time,camera,enabled){
    points.visible=enabled;
    center.value.copy(camera.position);
    // The origin follows translation only. No orientation or forward vector enters this calculation.
    center.value.y=Math.max(9, camera.position.y*.44);
    elapsed.value=time;
  }};
}


