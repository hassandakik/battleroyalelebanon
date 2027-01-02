import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import * as T from 'three/webgpu'
import {actor,chase} from '../src/actor.js'
import {climate} from '../src/climate.js'
import {coast} from '../src/coast.js'
import {aggregate,exposure} from '../src/surfaces.js'
import {bc4} from '../src/compress.js'
test('roof occlusion follows obstacles and fades into open areas',()=>{
 const tex=exposure([[0,1,0,2,2,2]],128)
 const sample=x=>tex.image.data[64*128+x]
 assert.ok(sample(64)<sample(69)&&sample(69)<sample(80))
 assert.equal(sample(80),255)
})
test('tile maps are deterministic with mips and bounded allocation',()=>{
 const a=aggregate(),b=aggregate(16)
 assert.deepEqual(b.bump.image.data,aggregate(16).bump.image.data)
 const heightOnly=aggregate(16,true)
 assert.equal(heightOnly.packed,null)
 assert.deepEqual(heightOnly.bump.image.data,b.bump.image.data)
 const bytes=a.packed.image.data.length+a.bump.image.data.length+exposure([]).image.data.length
 assert.ok(bytes*4/3<4.5*1024**2)
 assert.ok(a.bump.generateMipmaps&&a.packed.generateMipmaps)
})
test('wrapped roof and street grain preserve the reference texels',()=>{
 const cases=[
   [1024,false,'1ee5ac8487b9dc543d2e4702dccdd3654c861abc096127322e5d71c2aec794c2'],
   [63,false,'b7765751a588f3e0d0a6c62a4d05a9dd5c083636a56d1c200ed2acaa7d2b2ab2'],
   [256,true,'c73f6325a5a590f7bdc3d1975cd42231331f86316ff1b5992174ace5e9ff64e0']
 ]
 for(const [size,heightOnly,expected] of cases){
   const {packed,bump}=aggregate(size,heightOnly),hash=createHash('sha256')
   if(packed)hash.update(packed.image.data)
   assert.equal(hash.update(bump.image.data).digest('hex'),expected)
   packed?.dispose();bump.dispose()
 }
})
test('BC4 complete mip chain, index values and resource sizes',()=>{
 const flat=new Uint8Array(16).fill(70)
 const chain=bc4(flat,4)
 assert.deepEqual(chain.map(m=>m.width),[4,2,1])
 for(const {data} of chain)assert.deepEqual([...data],[70,70,0,0,0,0,0,0])
 const ramp=bc4(Uint8Array.from({length:16},(_,i)=>i*17),4)[0].data
 assert.equal(ramp[0],255);assert.equal(ramp[1],0)
 assert.equal(ramp[2]&7,1);assert.equal(ramp[7]>>5,0)
 const {bump}=aggregate(1024,true)
 const roof=bc4(bump.image.data,bump.image.width),hash=createHash('sha256')
 assert.equal(roof.reduce((sum,m)=>sum+m.data.length,0),699064)
 for(const mip of roof)hash.update(mip.data)
 assert.equal(hash.digest('hex'),'9a1eec88177f2f388981360505af3e9d79afb5b8636ae1779e129267616fab34')
 bump.dispose()
})
test('hour cycle wraps and precipitation eases in and out',()=>{
 const tick=climate()
 assert.equal(tick(0,'Night','Clear').day,0)
 assert.equal(tick(10,'Cycle','Clear').hour,0)
 assert.equal(tick(120,'Cycle','Clear').noon,1)
 const wet=tick(.2,'Dawn','Rain')
 assert.ok(wet.rain>0&&wet.rain<1)
 const fog=tick(8,'Sunset','Fog')
 assert.ok(fog.rain<.01&&fog.mist>.98&&fog.direction.z<0)
})
test('changing weather automatically transitions through rain and fog',()=>{
 const tick=climate()
 assert.ok(tick(31,'Cycle','Changing').rain>.9)
 assert.ok(tick(30,'Cycle','Changing').mist>.9)
 assert.ok(tick(30,'Cycle','Changing').mist<.01)
})
test('a fixed solar hour reuses the sun direction while precipitation keeps changing',t=>{
 const tick=climate(),start=tick(0,'Dawn','Clear')
 const direction=start.direction.clone(),normalize=T.Vector3.prototype.normalize
 let normalizations=0
 T.Vector3.prototype.normalize=function(){normalizations++;return normalize.call(this)}
 t.after(()=>{T.Vector3.prototype.normalize=normalize})
 for(let i=0;i<120;i++){
   const next=tick(1/60,'Dawn','Rain')
   assert.deepEqual(next.direction.toArray(),direction.toArray())
   assert.equal(next.day,start.day)
   assert.equal(next.noon,start.noon)
   assert.ok(next.rain>0)
 }
 assert.equal(normalizations,0,'fixed hour should not recalculate the solar vector')
 const cycle=tick(10,'Cycle','Fog')
 assert.ok(cycle.direction.distanceTo(direction)>.1)
 assert.equal(normalizations,1)
 tick(0,'Cycle','Fog')
 assert.equal(normalizations,1)
 assert.deepEqual(tick(0,'Dawn','Clear').direction.toArray(),direction.toArray())
 assert.equal(normalizations,2)
})
test('the cycling sun crosses noon without a sharp north-south turn',()=>{
 const tick=climate()
 tick(0,'Dawn','Clear')
 const before=tick(53.5,'Cycle','Clear').direction.z
 const noon=tick(.5,'Cycle','Clear').direction.z
 const after=tick(.5,'Cycle','Clear').direction.z
 assert.ok(Math.abs(before+after-2*noon)<.006,`sun direction: ${before}, ${noon}, ${after}`)
 assert.ok(before<noon&&after<noon,'the sun must bend back toward the coast')
})
test('steady sky palettes are reused while changes and descent fog still apply',t=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera()
 scene.fog=new T.FogExp2()
 const draw=coast(scene,20)
 const advance=climate(),blend=T.Color.prototype.lerp
 let blends=0
 T.Color.prototype.lerp=function(...args){blends++;return blend.apply(this,args)}
 t.after(()=>{T.Color.prototype.lerp=blend})
 draw(advance(0,'Noon','Clear'),camera,'Low')
 const color=scene.fog.color.clone(),density=scene.fog.density
 const sea=scene.getObjectByName('Sea'),height=sea.position.y
 blends=0
 for(let i=0;i<120;i++)draw(advance(1/60,'Noon','Clear'),camera,'Low',.5)
 assert.equal(blends,0,'fixed weather should not recompute the sky palette')
 assert.ok(scene.fog.color.equals(color))
 assert.ok(scene.fog.density<density&&sea.position.y!==height)
 draw(advance(0,'Noon','Rain'),camera,'Low')
 assert.ok(blends>0&&!scene.fog.color.equals(color)&&scene.fog.density>density)
 const rain=scene.fog.color.clone()
 draw(advance(.5,'Noon','Fog'),camera,'Low')
 assert.ok(!scene.fog.color.equals(rain),'weather blends should refresh the palette')
 draw(advance(0,'Night','Clear'),camera,'Low')
 assert.ok(!scene.fog.color.equals(color))
 draw(advance(0,'Noon','Clear'),camera,'Low')
 assert.ok(scene.fog.color.equals(color))
 assert.equal(scene.fog.density,density)
})
test('opposed steps blend into jump, then return to idle',()=>{
 const {pose,model}=actor()
 const bone=name=>model.skeleton.getBoneByName(name).rotation.x
 // Sample front foot strike after the initial acceleration.
 pose((3*Math.PI-.86)/19,6,false)
 // Test planted foot positions, since the knee solve distributes flexion.
 const foot=s=>model.skeleton.getBoneByName('boot'+s).getWorldPosition(new T.Vector3())
 assert.ok(foot(1).z<-.24&&foot(-1).z>.1)
 assert.ok(Math.abs(foot(1).y-.093)<.004&&foot(-1).y>.16)
 pose(.3,0,true)
 assert.ok(bone('knee1')<-.8)
 pose(1,0,false)
 assert.ok(Math.abs(foot(1).z)<.001&&Math.abs(foot(-1).z)<.001)
 assert.ok(Math.abs(foot(1).y-.093)<.001&&Math.abs(foot(-1).y-.093)<.001)
 assert.ok(model.geometry.attributes.skinWeight.count===model.geometry.attributes.position.count)
})
test('camera shortens at obstacles, hides model if trapped',()=>{
 const camera=new T.PerspectiveCamera()
 assert.ok(chase([[0,0,2,4,4,.3]])(camera))
 assert.ok(camera.position.z<2)
 camera.position.set(0,0,0)
 assert.equal(chase([[0,0,.6,4,4,.2]])(camera),false)
})
test('outfit swaps preserve weights and restore the original palette',()=>{
 const {model,outfit}=actor()
 const {color,skinWeight}=model.geometry.attributes
 const initial=color.array.slice(),weights=skinWeight.array.slice()
 for(const option of ['Dune','Coast']){
   outfit(option);assert.ok(color.array.some((v,i)=>initial[i]!==v))
 }
 outfit('Cedar')
 assert.deepEqual(initial,color.array);assert.deepEqual(weights,skinWeight.array)
})
test('first cursor warp before pointerlockchange is ignored, deliberate motion remains',async t=>{
 const {controls}=await import('../src/input.js')
 const canvas={},events={},camera=new T.PerspectiveCamera()
 const documentStub={pointerLockElement:canvas,querySelector:id=>id==="#trigger"?new EventTarget():({style:{},firstElementChild:{style:{}}})}
 globalThis.document=documentStub
 globalThis.addEventListener=(key,fn)=>events[key]=fn
 t.after(()=>{delete globalThis.document;delete globalThis.addEventListener})
 const input=controls(canvas,()=>true,()=>5)
 input.prepareLock()
 events.mousemove({movementX:-220,movementY:-391})
 input.orient(camera)
 assert.equal(Math.abs(camera.rotation.x),0)
 events.mousemove({movementX:6,movementY:4})
 input.orient(camera)
 assert.ok(camera.rotation.x<0&&camera.rotation.y<0)
})
test('shore meets the moving sea and quality switching reuses geometry',async()=>{
 const {city}=await import('../src/world.js')
 const {environment}=await import('../src/lighting.js')
 const {scene,roof}=city()
 const tick=environment(scene,roof)
 const camera=new T.PerspectiveCamera()
 tick(0,camera,'High','Sunset','Clear',true)
 const ocean=scene.getObjectByName('Sea')
 const land=scene.children.find(obj=>obj.geometry?.type==='ExtrudeGeometry')
 const sun=scene.children.find(obj=>obj.isDirectionalLight)
 const waves=ocean.geometry
 assert.ok(ocean.material.positionNode&&ocean.material.colorNode)
 assert.ok(sun.shadow.autoUpdate&&sun.castShadow)
 assert.equal(roof.mat.aoMapIntensity,1)
 land.geometry.computeBoundingBox()
 assert.ok(land.geometry.boundingBox.min.y<-10&&land.geometry.boundingBox.max.y>-8)
 tick(1,camera,'Low','Noon','Rain',false)
 assert.equal(ocean.geometry.attributes.position.count,4)
 assert.equal(sun.shadow.autoUpdate,false)
 assert.equal(roof.mat.aoMapIntensity,0)
 assert.ok(roof.mat.roughness<1)
 tick(1,camera,'Medium','Sunset','Clear',true)
 assert.equal(ocean.geometry,waves)
 assert.equal(sun.shadow.autoUpdate,true)
})

test('night guides follow the lane and dim at sunrise without new lights or shadow maps',async()=>{
 const {city}=await import('../src/world.js')
 const {environment}=await import('../src/lighting.js')
 const {scene,roof}=city()
 const advance=environment(scene,roof),camera=new T.PerspectiveCamera()
 const {width:n,data}=roof.guides.image
 const sample=(x,z)=>data[Math.floor((.5-z/44)*n)*n+Math.floor((x/36+.5)*n)]
 assert.equal(data.byteLength,16384)
 assert.equal(sample(0,0),0)
 for(const x of [-2.15,2.15])for(let z=-18;z<=18;z+=3)assert.ok(sample(x,z)>180)
 const textures=[roof.guides,roof.packed,roof.bump,roof.ao]
 assert.ok(textures.reduce((sum,t)=>sum+t.image.data.byteLength*4/3,0)<4.5*1024**2)
 advance(0,camera,'Low','Night','Fog',true)
 const intensity=roof.lamps.material.color.r
 assert.equal(roof.night.value,1)
 assert.equal(scene.children.filter(o=>o.isLight).length,2)
 advance(0,camera,'High','Noon','Clear',false)
 assert.equal(roof.night.value,0)
 assert.ok(roof.lamps.material.color.r<intensity)
})

test('the shadow camera uses the backend clip space before its first light pass',async()=>{
 const {environment}=await import('../src/lighting.js')
 for(const system of [T.WebGPUCoordinateSystem,T.WebGLCoordinateSystem]){
   const scene=new T.Scene()
   environment(scene,{solids:[]},system)
   const camera=scene.children.find(o=>o.isDirectionalLight).shadow.camera
   const project=z=>new T.Vector3(0,0,-z).applyMatrix4(camera.projectionMatrix).z
   assert.equal(camera.coordinateSystem,system)
   assert.ok(Math.abs(project(camera.near)-(system===T.WebGPUCoordinateSystem?0:-1))<1e-6)
   assert.ok(Math.abs(project(camera.far)-1)<1e-6)
 }
})

test('district shadows track the camera in light-space texels without sliding over fixed geometry',async()=>{
 const {environment}=await import('../src/lighting.js')
 const scene=new T.Scene(),camera=new T.PerspectiveCamera()
 const tick=environment(scene,{district:true,solids:[],mat:{},wet:{}})
 const sun=scene.children.find(o=>o.isDirectionalLight)
 const point=new T.Vector3(2,1,-6)
 for(const period of ['Dawn','Noon','Sunset','Night']){
   let prev,peak=0,fraction=0
   for(let i=0;i<=200;i++){
     camera.position.set(i*.01,1.6+i*.003,-i*.007)
     tick(0,camera,'High',period,'Clear',true)
     sun.updateMatrixWorld();sun.target.updateMatrixWorld()
     sun.shadow.updateMatrices(sun)
     const p=point.clone().project(sun.shadow.camera).multiplyScalar(512)
     if(prev)for(const delta of [p.x-prev.x,p.y-prev.y]){
       peak=Math.max(peak,Math.abs(delta))
       fraction=Math.max(fraction,Math.abs(delta-Math.round(delta)))
     }
     prev=p
   }
   console.log('Shadow texels',period,{peak,fraction})
   assert.ok(peak>.99&&peak<1.001&&fraction<1e-5)
   assert.ok(camera.position.distanceTo(sun.target.position)<.06)
 }
})

test('fixed hours reuse the district shadow basis while the camera and sun can still move',async t=>{
 const {environment}=await import('../src/lighting.js')
 const scene=new T.Scene(),camera=new T.PerspectiveCamera()
 const tick=environment(scene,{district:true,solids:[],mat:{},wet:{}})
 const sun=scene.children.find(o=>o.isDirectionalLight)
 const fill=scene.children.find(o=>o.isHemisphereLight)
 // Count basis work alone. The shadow renderer and culling are tested separately.
 sun.shadow.needsUpdate=false
 const locate=(dt,period,weather)=>tick(dt,camera,'Low',period,weather,true,false)
 locate(0,'Dawn','Clear')
 const first=sun.target.position.clone(),offset=sun.position.clone().sub(first)
 const daylight=sun.color.clone(),skylight=fill.color.clone(),brightness=sun.intensity
 const cross=T.Vector3.prototype.crossVectors
 const lerp=T.Color.prototype.lerp
 let pairs=0,blends=0
 T.Vector3.prototype.crossVectors=function(a,b){pairs++;return cross.call(this,a,b)}
 T.Color.prototype.lerp=function(color,weight){
   if(this===sun.color||this===fill.color)blends++
   return lerp.call(this,color,weight)
 }
 t.after(()=>{T.Vector3.prototype.crossVectors=cross;T.Color.prototype.lerp=lerp})
 for(let i=1;i<=120;i++){
   camera.position.set(i*.1,2,i*-.05)
   locate(1/60,'Dawn','Fog')
 }
 assert.equal(pairs,0,'the same light angle should reuse the basis')
 assert.equal(blends,0,'fixed daylight should reuse direct and diffuse light colors')
 assert.ok(sun.color.equals(daylight)&&fill.color.equals(skylight))
 assert.ok(sun.intensity<brightness,'fog should still dim the direct light')
 assert.ok(sun.target.position.distanceTo(first)>10)
 assert.ok(sun.position.clone().sub(sun.target.position).distanceTo(offset)<1e-10)
 assert.ok(camera.position.distanceTo(sun.target.position)<.06)
 locate(3,'Cycle','Clear')
 assert.equal(pairs,2)
 assert.equal(blends,3)
 assert.ok(!sun.color.equals(daylight))
 assert.ok(sun.position.clone().sub(sun.target.position).distanceTo(offset)>.1)
 locate(0,'Cycle','Clear')
 assert.equal(pairs,2)
 assert.equal(blends,3)
 locate(0,'Dawn','Clear')
 assert.equal(pairs,4)
 assert.equal(blends,6)
 assert.ok(sun.color.equals(daylight)&&fill.color.equals(skylight))
 assert.ok(sun.position.clone().sub(sun.target.position).distanceTo(offset)<1e-10)
})

test('free fall reveals the landing area in clear and storm weather and restores district haze by touchdown',async()=>{
 const {environment}=await import('../src/lighting.js')
 const scene=new T.Scene(),camera=new T.PerspectiveCamera()
 const tick=environment(scene,{district:true,base:20,solids:[],mat:{},wet:{}})
 function density(drop,weather='Clear'){
   tick(0,camera,'Low','Noon',weather,true,false,drop)
   return scene.fog.density
 }
 const normal=density(0),air=density(1)
 assert.equal(normal,.0075)
 assert.ok(Math.exp(-((air*200)**2))>.4)
 assert.ok(Math.abs(density(.5)-(normal+air)/2)<1e-8)
 assert.equal(density(0),normal)
 const rain=density(0,'Rain'),fog=density(0,'Fog')
 assert.ok(Math.abs(rain-.02246)<1e-8)
 assert.ok(Math.abs(fog-.0395)<1e-8)
 const rainAir=density(1,'Rain'),fogAir=density(1,'Fog')
 assert.ok(air<rainAir&&rainAir<fogAir&&fogAir<fog,'weather ordering')
 assert.ok(Math.exp(-((rainAir*200)**2))>.15,'rainy landing terrain lost')
 assert.ok(Math.exp(-((fogAir*160)**2))>.10,'foggy landing terrain lost')
 assert.ok(Math.exp(-((density(.5,'Rain')*110)**2))>.25,'rainy approach terrain lost')
 assert.ok(Math.exp(-((density(.5,'Fog')*110)**2))>.10,'foggy approach terrain lost')
 for(const [weather,ground,airborne] of [['Rain',rain,rainAir],['Fog',fog,fogAir]]){
   let previous=ground
   for(let i=0;i<=100;i++){
     const next=density(i/100,weather)
     assert.ok(next<=previous+1e-8&&next>=airborne-1e-8&&previous-next<.001)
     previous=next
   }
   assert.equal(density(0,weather),ground)
 }
})

test('apartment glazing covers four sides at both detail levels without adding walls or batches',async()=>{
 const {scenery}=await import('../src/scenery.js')
 for(const front of [0,1,-1]){
   const scene=new T.Scene(),kit=scenery(scene)
   kit.box(0,6.5,0,12,13,10,0xffffff,true)
   kit.windows(0,0,0,12,4,front)
   kit.finish()
   assert.equal(kit.solids.length,1)
   assert.equal(scene.children.length,1)
   const mesh=scene.children[0],g=mesh.geometry,{position,normal,glow}=g.attributes
   assert.equal(mesh.userData.chunk.indices,g.index.count)
   const perFloor=front?7:6
   assert.equal(position.count,24+4*4*perFloor)
   assert.equal(g.index.count,36+4*6*perFloor)
   const sides=new Set(),lit=new Set(),shades=new Map()
   for(let i=36;i<g.index.count;i+=3){
     const [a,b,c]=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(position,g.index.getX(i+j)))
     const n=new T.Vector3().fromBufferAttribute(normal,g.index.getX(i))
     assert.ok(b.sub(a).cross(c.sub(a)).normalize().dot(n)>.999)
     assert.ok(a.dot(n)>(n.x?6:5))
     sides.add(n.toArray().join())
     const vertex=g.index.getX(i),key=n.toArray().join()
     if(!shades.has(key))shades.set(key,g.attributes.color.getX(vertex))
     lit.add(glow.getX(g.index.getX(i))>0)
   }
   assert.equal(sides.size,4);assert.equal(lit.size,2)
   assert.ok(shades.get('0,0,1')>shades.get('0,0,-1'))
   assert.ok([...shades.values()].every(v=>Number.isFinite(v)&&v>0&&v<1))
   g.dispose();mesh.material.dispose()
 }
})

test('storm visibility follows the parachute height after the camera has levelled',async()=>{
 const {environment}=await import('../src/lighting.js')
 const {dropView,dropMist}=await import('../src/drill.js')
 const scene=new T.Scene(),camera=new T.PerspectiveCamera()
 const tick=environment(scene,{district:true,base:20,solids:[],mat:{},wet:{}})
 const density=(height,weather)=>{
   tick(0,camera,'Low','Noon',weather,true,false,dropView(height),null,dropMist(height))
   return scene.fog.density
 }
 for(const [weather,ground,min] of [['Rain',.02246,.75],['Fog',.0395,.6]]){
   assert.ok(Math.abs(density(0,weather)-ground)<1e-8)
   const chute=density(25,weather)
   console.log('25m chute',weather,chute,Math.exp(-((chute*50)**2)))
   assert.ok(Math.exp(-((chute*50)**2))>min,'nearby landing path masked by '+weather)
   let previous=density(0,weather)
   for(let h=1;h<=165;h++){
     const next=density(h,weather)
     assert.ok(next<=previous+1e-8&&previous-next<.002)
     previous=next
   }
   assert.ok(Math.abs(density(0,weather)-ground)<1e-8)
 }
 for(let h=0;h<=165;h++)assert.ok(Math.abs(density(h,'Clear')-(.0075-.003*dropView(h)))<1e-8)
})

test('connected arterial guides share world-space dash phase without repainting minor roads',async()=>{
 const {paintConnectedRoads}=await import('../src/land.js')
 const roads=[
   {a:{x:10,z:13},b:{x:50,z:13},type:2,width:9},
   {a:{x:50,z:13},b:{x:65,z:24},type:3,width:7},
   {a:{x:65,z:24},b:{x:70,z:27},type:8,width:4}
 ]
 const strokes=[],offsets=[2.25,6.75,0]
 const g={
   lineDashOffset:0,
   setLineDash(dash){this.dash=dash.slice()},
   beginPath(){this.path=[]},
   moveTo(x,z){this.path.push(['M',x,z])},
   lineTo(x,z){this.path.push(['L',x,z])},
   stroke(){strokes.push({width:this.lineWidth,style:this.strokeStyle,cap:this.lineCap,dash:this.dash.slice(),offset:this.lineDashOffset,path:this.path.slice()})}
 }
 paintConnectedRoads(g,{segment:i=>roads[i],dashOffset:i=>offsets[i]},[0,1,2])
 const edges=strokes.filter(s=>s.style==='#a39f92')
 assert.equal(edges.length,1)
 assert.ok(edges[0].width>.22&&edges[0].width<.4)
 assert.deepEqual(edges[0].path,[['M',10,16.85],['L',50,16.85],['M',10,9.15],['L',50,9.15]])
 const dashes=strokes.filter(s=>s.style==='#ffdd97')
 assert.equal(dashes.length,2,'no centre paint on the dirt track')
 assert.ok(dashes[0].width>dashes[1].width&&dashes[0].width<=.5)
 assert.equal(dashes[1].width,.32)
 assert.deepEqual(dashes.map(s=>s.offset),offsets.slice(0,2))
 for(const s of dashes){assert.equal(s.cap,'butt');assert.deepEqual(s.dash,[3,4])}
 assert.deepEqual(g.dash,[]);assert.equal(g.lineDashOffset,0)
})

test('connected town and recycled terrain maps share the same mip sampler',async()=>{
 const {terrainColorTexture}=await import('../src/land.js')
 const canvas={width:512,height:512}
 const connected=terrainColorTexture(canvas,true),local=terrainColorTexture(canvas)
 for(const map of [connected,local]){
   assert.equal(map.image,canvas)
   assert.equal(map.colorSpace,T.SRGBColorSpace)
   assert.equal(map.minFilter,T.LinearMipmapLinearFilter)
   assert.equal(map.magFilter,T.LinearFilter)
   assert.equal(map.generateMipmaps,true)
 }
 assert.equal(connected.anisotropy,8)
 assert.equal(local.anisotropy,4)
})
