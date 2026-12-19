import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const path = name => new URL('public/assets/' + name, import.meta.url).href;
const figures = ['walker', 'hiker', 'regular'];

async function loadAsset(name, read){
  const url=new URL(path(name));
  try {
    return await read(url.href);
  } catch(error) {
    const status=error.response?.status;
    const temporary=status===408||status===429||status>=500||error instanceof TypeError||error instanceof Event;
    if(!temporary)throw error;
    await new Promise(resolve=>setTimeout(resolve,250));
    url.searchParams.set('retry','1');
    return read(url.href);
  }
}

export function createAssets(renderer, scene) {
  const basis = new KTX2Loader().setTranscoderPath(path('')).setWorkerLimit(2).detectSupport(renderer);
  const models = new GLTFLoader().setKTX2Loader(basis).setMeshoptDecoder(MeshoptDecoder);
  const images = new THREE.ImageLoader();
  const pending = new Map();
  const environmentAssets=[];
  const report = (name, error) => console.error('Не удалось загрузить ресурс города ' + name, error);
  function load(name) {
    if (!pending.has(name)) {
      const resource = loadAsset(name+'.glb',url=>models.loadAsync(url)).then(model => {
        const bundledLights=[];
        model.scene.traverse(node=>{if(node.isLight)bundledLights.push(node);});
        for(const light of bundledLights)light.removeFromParent();
        const bounds = new THREE.Box3().setFromObject(model.scene, true);
        const size = bounds.getSize(new THREE.Vector3());
        if (![size.x,size.y,size.z].every(value=>value>0&&Number.isFinite(value))) {
          throw new Error('Некорректные размеры модели');
        }
        return {...model,bounds,size};
      });
      pending.set(name, resource);
    }
    return pending.get(name);
  }

  function texture(name, repeat, colorSpace = THREE.NoColorSpace) {
    const map=new THREE.Texture();
    environmentAssets.push(loadAsset(name,url=>images.loadAsync(url)).then(image=>{
      map.image=image;
      map.needsUpdate=true;
    }).catch(()=>{
      const pixel=document.createElement('canvas');
      pixel.width=pixel.height=1;
      const ctx=pixel.getContext('2d');
      ctx.fillStyle=name==='asphalt-nor_gl.jpg'?'#8080ff':name==='asphalt-rough.jpg'?'#ccc':'#fff';
      ctx.fillRect(0,0,1,1);
      map.image=pixel;
      map.needsUpdate=true;
      console.warn('Текстура города заменена однотонным материалом: '+name);
    }));
    map.colorSpace = colorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(repeat, repeat);
    map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return map;
  }

  const themed = {
    asphalt: new THREE.MeshStandardMaterial({
      color: 0x677484, roughness: .48, metalness: .11, envMapIntensity: 1.1,
      map: texture('asphalt-diff.jpg', 81, THREE.SRGBColorSpace),
      normalMap: texture('asphalt-nor_gl.jpg', 81),
      normalScale: new THREE.Vector2(.42, .42),
      roughnessMap: texture('asphalt-rough.jpg', 81),
    }),
    wood: new THREE.MeshStandardMaterial({
      color: 0xc69e78, roughness: .66, map: texture('wood.jpg', 3, THREE.SRGBColorSpace),
    }),
    concrete: new THREE.MeshStandardMaterial({
      color: 0xc9d0d9, roughness: .87, map: texture('concrete.jpg', 1, THREE.SRGBColorSpace),
    }),
  };

  const hdrLoader=new HDRLoader();
  environmentAssets.push(loadAsset('urban-dusk.hdr',url=>hdrLoader.loadAsync(url)).then(hdr => {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = hdr;
    scene.environmentRotation.y = .72;
  }).catch(()=>console.warn('Город использует резервное освещение. HDRI недоступна.')));

  function place(parent, name, { x = 0, y = 0, z = 0, yaw = 0, height, width, depth, onReady } = {}) {
    const group = new THREE.Group();
    group.name = name;
    group.position.set(x,y,z);
    group.rotation.y = yaw;
    parent.add(group);
    void load(name).then(({ scene: original, bounds, size }) => {
      const object = original.clone();
      const scale = height ? height / size.y : 1;
      object.scale.set(width ? width / size.x : scale, scale, depth ? depth / size.z : scale);
      const center = bounds.getCenter(new THREE.Vector3());
      object.position.set(-center.x, -bounds.min.y, -center.z).multiply(object.scale);
      group.add(object);
      if(onReady){
        object.updateWorldMatrix(true,false);
        onReady(object,bounds.clone().applyMatrix4(object.matrixWorld));
      }
    }).catch(error => report(name, error));
    return group;
  }

  function instance(parent, name, placements, finish = material => material) {
    const visible = placements.map(() => true);
    const transforms = [];
    const meshes = [];
    const hidden = new THREE.Matrix4().makeScale(0,0,0);
    const matrix = new THREE.Matrix4();
    function show(index,value) {
      visible[index]=value;
      for(const {batch,source} of meshes) {
        batch.setMatrixAt(index,value?matrix.multiplyMatrices(transforms[index],source):hidden);
        batch.instanceMatrix.needsUpdate=true;
      }
    }
    void load(name).then(({scene: model, bounds, size}) => {
      const center=bounds.getCenter(new THREE.Vector3());
      const steer=new THREE.Object3D();
      const foot=new THREE.Vector3(-center.x,-bounds.min.y,-center.z);
      const offset=new THREE.Matrix4().makeTranslation(foot.x,foot.y,foot.z);
      for(const {x,y=.15,z,yaw=0,width,height,depth} of placements){
        steer.position.set(x,y,z);
        steer.rotation.y=yaw;
        const scale=height?height/size.y:1;
        steer.scale.set(width?width/size.x:scale,scale,depth?depth/size.z:scale);
        steer.updateMatrix();
        transforms.push(steer.matrix.clone().multiply(offset));
      }
      model.traverse(source=>{
        if(!source.isMesh)return;
        const material=Array.isArray(source.material)?source.material.map(finish):finish(source.material);
        const batch=new THREE.InstancedMesh(source.geometry,material,placements.length);
        for(const [index,transform] of transforms.entries()) {
          batch.setMatrixAt(index,visible[index]?matrix.multiplyMatrices(transform,source.matrixWorld):hidden);
        }
        batch.frustumCulled=false;
        parent.add(batch);
        meshes.push({batch,source:source.matrixWorld});
      });
    }).catch(error=>report(name,error));
    return {show};
  }

  const toLocal = new THREE.Quaternion();
  const turn = new THREE.Quaternion();
  const direction = new THREE.Vector3();
  const current = new THREE.Vector3();
  const neutral = new THREE.Quaternion();
  const up = new THREE.Vector3(0,1,0);
  function aim(root, bone, x, y, z, weight = 1) {
    bone.parent.getWorldQuaternion(toLocal).invert();
    root.getWorldQuaternion(turn);
    direction.set(x,y,z).normalize().applyQuaternion(turn).applyQuaternion(toLocal);
    current.copy(up).applyQuaternion(bone.quaternion);
    turn.setFromUnitVectors(current, direction).slerp(neutral, 1 - weight);
    bone.quaternion.premultiply(turn);
  }

  function character(root, variation, height = 1.75) {
    const name = figures[variation % figures.length];
    let rig, mixer, bones, active, walk, idle;
    const hands = new THREE.Group();
    const wrist = new THREE.Vector3();
    let poseBlend = 0;
    root.add(hands);
    void load(name).then(({ scene: model, animations, bounds, size }) => {
      rig = cloneSkeleton(model);
      const scale = height / size.y;
      rig.scale.setScalar(scale);
      const footOffset = -bounds.min.y * scale;
      rig.userData.footOffset = footOffset;
      rig.position.y = footOffset;
      root.add(rig);
      mixer = new THREE.AnimationMixer(rig);
      const clip = name => mixer.clipAction(THREE.AnimationClip.findByName(animations, name));
      idle = clip('idle').play();
      walk = clip('walk');
      look=clip('look_around');wave=clip('wave');active=idle;
      bones = {};
      for (const part of ['hips','upperarm','forearm','hand','thigh','calf','foot','toe']) {
        for (const side of (part === 'hips' ? [''] : ['_L','_R'])) {
          const key = part + side;
          bones[key] = rig.getObjectByName(key);
        }
      }
      if (variation % 3) idle.time = (variation * .83) % idle.getClip().duration;
      bones.head=rig.getObjectByName('head');personalStyle();hands.visible = true;
    }).catch(error => report(name, error));
    hands.visible = false;

    const tint=[0x31a697,0xf5753d,0x9661cf,0x568bde,0xd5a040,0xc94b71,0x59ada8,0xc06c41,0x575485,0x405e56,0x92566d];
    let lastMode='',phase=0,look,wave,phone,letter;
    function personalStyle(){
      rig.traverse(mesh=>{
        if(!mesh.isSkinnedMesh)return;
        const material=mesh.material.clone();
        material.side=THREE.FrontSide;
        material.roughness=.92;
        material.envMapIntensity=.48;
        material.customProgramCacheKey=()=>'agent-clothes-v1';
        material.onBeforeCompile=s=>{
          s.uniforms.coatTint={value:new THREE.Color(tint[variation%tint.length])};
          s.vertexShader='varying float coatWeight;\n'+s.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            coatWeight=smoothstep(-.13,.14,position.y)*(1.-smoothstep(.50,.66,position.y));
          `);
          s.fragmentShader='uniform vec3 coatTint;varying float coatWeight;\n'+s.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            float clothLuma=dot(diffuseColor.rgb,vec3(.3,.57,.13));
            diffuseColor.rgb=mix(diffuseColor.rgb,coatTint*(.21+clothLuma*2.),coatWeight*.84);
          `).replace('#include <opaque_fragment>',`
            outgoingLight+=diffuseColor.rgb*.24;
            #include <opaque_fragment>
          `);
        };
        mesh.material=material;
        mesh.frustumCulled=false;
      });
      // Work accessories are parented directly to the existing GLTF head bone.
      if(variation<5){
        const shell=new THREE.MeshStandardMaterial({color:0x17223b,roughness:.36,metalness:.28});
        const trim=new THREE.MeshStandardMaterial({color:tint[variation],emissive:tint[variation],emissiveIntensity:.31,metalness:.18});
        const V=(...a)=>new THREE.Vector3(...a);
        const add=(geo,mat,x=0,y=0,z=0)=>{
          const item=new THREE.Mesh(geo,mat);item.position.set(x,y,z);bones.head.add(item);return item;
        };
        const pipe=(pts,r,mat)=>add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),20,r,7,false),mat);
        if(variation===0||variation===1){
          pipe([V(-.098,.018,0),V(-.099,.104,0),V(-.071,.16,0),V(0,.19,0),V(.071,.16,0),V(.099,.104,0),V(.098,.018,0)],.011,shell);
          for(const d of [-1,1]){
            for(const [distance,r,mat] of [[.094,.05,shell],[.107,.041,trim],[.113,.032,shell]]){
              add(new THREE.CylinderGeometry(r,r,.012,24),mat,d*distance,.023,.002).rotation.z=Math.PI/2;
            }
          }
          if(variation===1)pipe([V(-.10,.01,.025),V(-.093,-.012,.076),V(-.035,-.028,.105)],.0046,shell);
        }
        if(variation===3||variation===4){
          const lens=new THREE.MeshStandardMaterial({color:0x18324b,transparent:true,opacity:variation===4?.85:.19,roughness:.1,metalness:.58});
          for(const d of [-1,1]){
            const rim=add(new THREE.TorusGeometry(.030,.0035,8,26),shell,d*.038,.047,.097);rim.scale.y=.81;
            const pane=add(new THREE.CircleGeometry(.030,24),lens,d*.038,.047,.096);pane.scale.y=.81;
            pipe([V(d*.067,.052,.095),V(d*.084,.05,.077),V(d*.088,.039,-.002)],.0036,shell);
          }
          pipe([V(-.009,.05,.098),V(0,.054,.099),V(.009,.05,.098)],.0037,trim);
        }
      }

      const prop=(w,h,d,col,emissive)=>{
        const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color:col,emissive}));
        mesh.visible=false;
        root.add(mesh);return mesh;
      };
      phone=prop(.079,.154,.014,0x15344a,0x124155);
      letter=prop(.224,.014,.283,0xefd9af,0x493721);
      letter.rotation.x=-.19;
    }
    function update(dt, mode, travelSpeed = 1.45, time = 0, activity='') {
      if (!rig) return;
      if(mode==='idle'&&activity==='read_files')mode='phone';
      if(mode==='gesture'&&activity==='error')mode='error';
      if(mode==='idle'&&activity==='planning')mode='board';
      if(mode==='idle'&&activity==='completed')mode='celebrate';
      if(mode==='idle'&&activity==='waiting_approval')mode='phone';
      if(mode!==lastMode){phase=0;lastMode=mode;}
      phase+=dt;
      const weight=dt?THREE.MathUtils.smoothstep(phase,0,.24):1;
      const moving=['walk','carry-walk','run','door'].includes(mode);
      const next=moving?walk:mode==='celebrate'?wave:mode==='rest'?look:idle;
      if(active!==next){
        next.reset().setEffectiveWeight(1).fadeIn(.18).play();
        active.fadeOut(.18);
        active=next;
      }
      if(moving)walk.timeScale=THREE.MathUtils.clamp(travelSpeed/1.45,.56,2.4);
      mixer.update(dt);
      const working=mode==='typing'||mode==='rest-seated',cycling=mode==='cycle'||mode==='cycle-stop';
      poseBlend=dt?THREE.MathUtils.damp(poseBlend,Number(working),9,dt):Number(working);
      const stride=mode==='cycle-stop'?0:time*5.7+variation,beat=Math.sin(time*3+variation);
      rig.position.y=rig.userData.footOffset-.38*poseBlend-(cycling?.105:0);
      if(poseBlend>.002||cycling){
        const blend=cycling?1:poseBlend;
        for(const side of ['_L','_R']){
          const sign=side==='_L'?1:-1;
          const pedal=cycling?sign*Math.sin(stride):0;
          aim(root,bones['thigh'+side],.10*sign,cycling?-.81+pedal*.48:-.12,1,blend);
          aim(root,bones['calf'+side],0,-1,cycling?-.31+sign*Math.cos(stride)*.35:-.1,blend);
          aim(root,bones['foot'+side],0,-.1,1,blend);
          aim(root,bones['upperarm'+side],.12*sign,-.82,cycling?.87:mode==='typing'?.78:.40,blend);
          aim(root,bones['forearm'+side],.17*sign,cycling?-.27:mode==='typing'?.035:-.08,1,blend);
          aim(root,bones['hand'+side],0,cycling?-.33:-.05+.12*Math.sin(time*20+sign),1,blend);
        }
      }
      phone.visible=false;letter.visible=false;
      let arm,fore;
      switch(mode){
        case 'gesture':case 'talk': arm=[-.16,-1,.30];fore=[.12,.39+.26*beat,1];break;
        case 'carry':case 'carry-walk':arm=[-.06,-1,.30];fore=[.16,.28,1];break;
        case 'handoff':arm=[-.07,-.32,1];fore=[.16,.08,1];break;
        case 'board':arm=[-.45,.2,1];fore=[-.28,.71+beat*.38,1];break;
        case 'phone':arm=[-.15,-1,.52];fore=[.55,1,.56];break;
        case 'door':arm=[-.24,-.56,.84];fore=[-.09,.06,1];break;
        case 'error':arm=[-.69,.04,1];fore=[.88,1,-.38];break;
      }
      if(arm){
        aim(root,bones.upperarm_R,...arm,weight);
        aim(root,bones.forearm_R,...fore,weight);
        if(mode==='phone'||mode.startsWith('carry')||mode==='handoff'){
          bones.hand_R.getWorldPosition(wrist);hands.position.copy(root.worldToLocal(wrist));
          const item=mode==='phone'?phone:letter;
          item.visible=weight>.45;item.position.copy(hands.position);item.position.z+=.065;
          if(item===phone){item.rotation.x=-.44;item.position.y+=.072;}
        }
      }
      if(mode==='run'||(moving&&travelSpeed>2.6)){
        for(const side of ['_L','_R']){
          const forward=side==='_L'?1:-1;
          aim(root,bones['forearm'+side],0,.15+forward*.42*Math.sin(walk.time*6),1,weight*.78);
        }
      }
      if(mode==='talk')bones.head.rotation.x+=.062*Math.sin(time*4);
      if(mode==='phone'||mode==='error')bones.head.rotation.x+=.23*weight;
    }
    return { hands, update };
  }

  function ready(){
    return Promise.allSettled([...pending.values(),...environmentAssets]);
  }
  return { place, character, instance, ready, materials: themed };
}

export function createPipeline(renderer, scene) {
  const composer = new EffectComposer(renderer);
  const world = new RenderPass(scene, new THREE.PerspectiveCamera());
  composer.addPass(world);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(1,1), .44, .54, 1.58));
  composer.addPass(new OutputPass());
  // SMAA expects tone-mapped sRGB colors and writes them without another output transform.
  composer.addPass(new SMAAPass());
  return {
    effects(value){composer.passes[1].enabled=value;composer.passes[3].enabled=value;},
    resize(width, height) { composer.setSize(width, height); },
    prepare(camera) {
      const previous=renderer.getRenderTarget();
      renderer.setRenderTarget(composer.readBuffer);
      try { return renderer.compileAsync(scene,camera); }
      finally { renderer.setRenderTarget(previous); }
    },
    render(camera) {
      world.camera = camera;
      composer.render();
    },
  };
}





