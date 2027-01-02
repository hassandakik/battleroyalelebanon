// The realistic character pack: its file format, the committed pack, the
// figures built from it, and the promise that the game plays without it.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {dirname,resolve} from 'node:path'
import {Vector3} from 'three/webgpu'
import {castBones,castClips,castVersion,checksum,encodeCast,decodeCast,packNormal} from '../src/cast.js'
import {troupe,looks,ownFigure,faceOf,allowance,pacing} from '../src/figure.js'
import {legTarget} from '../src/gait.js'
import {weaponHands} from '../src/weapon-pose.js'
import {avatars,motions} from '../tools/cast.js'

const n=castBones.length
// A one-triangle figure and four short motions, written the way
// tools/cast.js writes them.
function small(change=h=>h){
 const verts=3,indices=3,raw=new Uint8Array(verts*21+indices*2),view=new DataView(raw.buffer)
 const place=[[0,0,0],[65535,0,0],[0,65535,32768]],map=[[0,0],[65535,0],[0,65535]]
 for(let v=0;v<verts;v++){
   for(let k=0;k<3;k++)view.setUint16(v*6+k*2,place[v][k],true)
   for(let k=0;k<2;k++)view.setUint16(verts*6+v*4+k*2,map[v][k],true)
   // Indices 0, 1, 2 as steps from the one before.
   view.setUint16(verts*10+v*2,v?1:0,true)
 }
 let at=verts*10+indices*2
 for(let v=0;v<verts;v++){const [x,y]=packNormal(0,0,-1);view.setInt8(at+v*2,x);view.setInt8(at+v*2+1,y)}
 at+=verts*2
 raw.set([0,200,255],at);at+=verts
 raw.set([0,0,0,0, 5,4,0,0, 13,12,11,0],at);at+=verts*4
 raw.set([255,0,0,0, 128,127,0,0, 100,100,55,0],at)
 const rest=[],bind=[]
 for(let b=0;b<n;b++){rest.push(0,b?-.1:.9,0);bind.push(0,1-b*.01,0,0,0,0,1)}
 const frames=2,clip=new Int16Array(frames*(3+n*4))
 for(let f=0;f<frames;f++){
   clip.set([0,900+f,0],f*(3+n*4))
   for(let b=0;b<n;b++)clip[f*(3+n*4)+3+b*4+3]=32767
 }
 const stream=gzipSync(new Uint8Array(clip.buffer))
 const header=change({version:castVersion,source:'test',bones:castBones,
   avatars:[{name:'Tiny',verts,indices,box:[-1,0,-1,2,2,2],rest,bind,bands:2,mesh:0,picture:1}],
   clips:castClips.map((name,i)=>({name,frames,fps:30,stride:i?1.5:0,loop:true,data:2}))})
 return encodeCast(header,[gzipSync(raw),Uint8Array.of(82,73,70,70),stream])
}
const refuses=(bytes,why)=>assert.rejects(decodeCast(bytes),e=>e.message.startsWith('Character pack: ')&&(!why||why.test(e.message)))

test('a pack survives the round trip through its file format',async()=>{
 const cast=await decodeCast(small())
 assert.equal(cast.bones.length,22)
 assert.deepEqual(Object.keys(cast.clips),castClips)
 assert.equal(cast.source,'test')
 const [a]=cast.avatars
 assert.equal(a.name,'Tiny');assert.equal(a.verts,3);assert.equal(a.indices,3);assert.equal(a.bands,2)
 assert.deepEqual([...a.index],[0,1,2])
 assert.deepEqual([...a.position].map(v=>+v.toFixed(3)),[-1,0,-1, 1,0,-1, -1,2,0])
 assert.deepEqual([...a.uv],[0,0,1,0,0,1])
 assert.deepEqual([...a.tone],[0,200,255])
 assert.deepEqual([...a.joints],[0,0,0,0,5,4,0,0,13,12,11,0])
 for(let v=0;v<3;v++){
   assert.ok(Math.abs(a.weight[v*4]+a.weight[v*4+1]+a.weight[v*4+2]+a.weight[v*4+3]-1)<1e-6)
   assert.ok(Math.abs(a.normal[v*3+2]+1)<.02&&Math.abs(a.normal[v*3])<.02)
 }
 assert.equal(a.rest.length,n*3);assert.equal(a.bind.length,n*7)
 assert.deepEqual([...a.picture],[82,73,70,70])
 const walk=cast.clips.walk
 assert.equal(walk.frames,2);assert.equal(walk.fps,30);assert.equal(walk.stride,1.5)
 assert.ok(Math.abs(walk.root[4]-.901)<1e-6)
 assert.equal(walk.turn.length,2*n*4);assert.equal(walk.turn[3],1)
 // The same bytes handed over as a plain buffer read the same.
 const again=small(),copy=again.buffer.slice(again.byteOffset,again.byteOffset+again.length)
 assert.equal((await decodeCast(copy)).avatars[0].verts,3)
})

test('normals pack to two bytes and come back within a degree or two',async()=>{
 for(const [x,y,z] of [[0,1,0],[0,-1,0],[1,0,0],[0,0,1],[0,0,-1],[.6,.64,-.48],[-.3,-.2,-.933]]){
   const [u,v]=packNormal(x,y,z)
   assert.ok(Number.isInteger(u)&&Number.isInteger(v)&&Math.abs(u)<=127&&Math.abs(v)<=127)
   let a=u/127,b=v/127
   const c=1-Math.abs(a)-Math.abs(b),t=Math.max(-c,0)
   a+=a>=0?-t:t;b+=b>=0?-t:t
   const l=Math.hypot(a,b,c)
   assert.ok((a*x+b*y+c*z)/l/Math.hypot(x,y,z)>.999)
 }
})

test('a missing, cut-off or altered pack is refused as a whole',async()=>{
 const good=small()
 await refuses(new Uint8Array(0),/too short/)
 await refuses(good.subarray(0,15),/too short/)
 await refuses(good.subarray(0,good.length-8),/damaged|cut off/)
 const magic=good.slice();magic[0]^=1
 await refuses(magic,/not a character pack/)
 const version=good.slice();version[4]=castVersion+1
 await refuses(version,/unknown version/)
 // Any single altered byte after the header is caught by the checksum.
 for(const at of [16,40,good.length>>1,good.length-1]){
   const bad=good.slice();bad[at]^=4
   await refuses(bad,/damaged/)
 }
 // A pack that checks out but promises more than it holds is still refused.
 await refuses(small(h=>({...h,bones:castBones.slice(1)})),/different skeleton/)
 await refuses(small(h=>({...h,avatars:[]})),/empty/)
 await refuses(small(h=>({...h,avatars:[{...h.avatars[0],verts:4}]})),/stream length/)
 await refuses(small(h=>({...h,avatars:[{...h.avatars[0],mesh:7}]})),/range outside/)
 await refuses(small(h=>({...h,avatars:[{...h.avatars[0],rest:[0,0,0]}]})),/avatar Tiny/)
 await refuses(small(h=>({...h,clips:h.clips.slice(0,3)})),/missing motion sprint/)
 await refuses(small(h=>({...h,clips:h.clips.map(c=>({...c,frames:3}))})),/stream length/)
 // A joint or corner outside the figure.
 const outside=(offset,value)=>{
   const verts=3,raw=new Uint8Array(verts*21+6)
   raw[offset]=value
   return encodeCast({bones:castBones,avatars:[{name:'Tiny',verts,indices:3,box:[0,0,0,1,1,1],rest:Array(n*3).fill(0),bind:Array(n*7).fill(0),mesh:0,picture:1}],clips:[]},[gzipSync(raw),Uint8Array.of(1)])
 }
 await refuses(outside(3*10,3),/index/)
 await refuses(outside(3*10+6+6+3,n),/joint/)
 assert.equal(checksum(Uint8Array.of(1,2,3)),checksum(Uint8Array.of(1,2,3)))
 assert.notEqual(checksum(Uint8Array.of(1,2,3)),checksum(Uint8Array.of(1,2,4)))
})

const file=readFileSync('public/cast.bin'),pack=await decodeCast(file)
test('the committed pack is what the converter and the notices say it is',()=>{
 // About 3 MB was the budget for character data.
 assert.ok(file.length<3e6,'character pack too large')
 assert.equal(new DataView(file.buffer,file.byteOffset).getUint32(4,true),castVersion)
 assert.deepEqual(pack.avatars.map(a=>a.name),avatars)
 assert.deepEqual(Object.keys(pack.clips),motions.map(m=>m.name))
 assert.deepEqual(Object.keys(pack.clips),castClips)
 assert.equal(pack.bones.length,22)
 assert.equal(pack.source,'Microsoft Rocketbox Avatar Library (MIT)')
 const notices=readFileSync('NOTICES.txt','utf8')
 assert.ok(notices.includes('Microsoft Rocketbox Avatar Library')&&notices.includes('Copyright (c) 2020 Microsoft'))
 for(const name of avatars)assert.ok(notices.includes(name),name)
 for(const m of motions)assert.ok(notices.includes(m.file.split('/').pop().replace('.max.fbx','')),m.file)
 for(const a of pack.avatars){
   assert.ok(a.verts>3000&&a.verts<14000&&a.indices/3<17000,a.name)
   assert.equal(a.joints.length,a.verts*4)
   let skin=0,cloth=0,band=0
   for(let v=0;v<a.verts;v++){
     const w=a.weight[v*4]+a.weight[v*4+1]+a.weight[v*4+2]+a.weight[v*4+3]
     assert.ok(Math.abs(w-1)<.02,a.name+' weights')
     if(a.tone[v]===0)skin++;else if(a.tone[v]===255)band++;else cloth++
   }
   // Cloth takes the outfit colour, skin never does, both arms carry a band.
   assert.ok(skin>50&&cloth>1500&&band>=64,a.name+' tones')
   assert.ok(a.bands>0&&a.bands%6===0,a.name+' armbands')
   // A WebP picture.
   assert.equal(String.fromCharCode(...a.picture.subarray(0,4)),'RIFF')
   assert.equal(String.fromCharCode(...a.picture.subarray(8,12)),'WEBP')
   // Standing height of an adult, feet on the ground, facing -Z.
   let low=Infinity,high=-Infinity
   for(let v=0;v<a.verts;v++){low=Math.min(low,a.position[v*3+1]);high=Math.max(high,a.position[v*3+1])}
   assert.ok(Math.abs(low)<.03&&high>1.6&&high<1.95,a.name+' height '+low+' '+high)
   // The reference stance: every limb hangs straight down from its joint.
   for(const [b,[name]] of castBones.entries())if(/^(fore|hand|shin|foot)/.test(name))
     assert.ok(Math.hypot(a.rest[b*3],a.rest[b*3+2])<.003&&a.rest[b*3+1]<0,a.name+' '+name)
 }
 const speed=c=>c.stride*c.fps/c.frames
 const {idle,walk,run,sprint}=pack.clips
 assert.equal(idle.stride,0)
 assert.ok(speed(walk)>1&&speed(walk)<2&&speed(run)>2.5&&speed(run)<4&&speed(sprint)>5&&speed(sprint)<7)
 for(const c of Object.values(pack.clips))for(let i=0;i<c.turn.length;i+=4)
   assert.ok(Math.abs(Math.hypot(c.turn[i],c.turn[i+1],c.turn[i+2],c.turn[i+3])-1)<.01,c.name)
})

const all=troupe(pack)
const still=[1/60,0,false,1,0,null,1,false,null]
const states={
 stand:still,aim:[1/60,0,false,1,0,null,1,false,0],up:[1/60,0,false,1,0,null,1,false,.8],down:[1/60,0,false,1,0,null,1,false,-.8],
 walk:[1/60,1.4,false,1,0,null,1,false,0],run:[1/60,3,false,1,0,null,1,false,null],sprint:[1/60,6,false,1,0,null,1,false,0],
 back:[1/60,2.5,false,-1,0,null,1,false,0],strafe:[1/60,2.5,false,0,1,null,1,false,0],
 crouch:[1/60,0,false,1,0,null,1,true,0],creep:[1/60,2,false,1,0,null,1,true,0],heal:[1/60,0,false,1,0,null,1,true,null],
 prone:[1/60,.6,false,1,0,null,1,true,null,false,false,1],knocked:[1/60,0,false,1,0,null,1,true,null,false,false,2],
 fall:[1/60,0,true,1,0,null,9,false,null],chute:[1/60,0,true,1,0,null,9,false,null,false,true],
 slope:[1/60,2,false,1,0,{x:.2,y:.9798,z:0},1,false,0],saddle:[0,0,false,1,0,null,0,true,null,true]
}
const at=(f,name)=>f.model.skeleton.getBoneByName(name).getWorldPosition(new Vector3())
function settle(f,args,steps=90){
 f.reset()
 for(let i=0;i<steps;i++)f.pose(...args)
 f.rig.updateMatrixWorld(true)
}

test('every figure stands in for the built-in soldier in every posture',()=>{
 assert.equal(all.count,avatars.length)
 for(let k=0;k<all.count;k++){
   const f=all.make(k)
   assert.equal(f.model.skeleton.bones.length,22)
   assert.deepEqual(f.model.skeleton.bones.map(b=>b.name),castBones.map(b=>b[0]))
   for(const key of ['rig','pose','model','outfit','reset','hold'])assert.ok(f[key],key)
   // The anchors the game asks the soldier for by name.
   for(const name of ['glove1','spine','boot1','boot-1'])assert.ok(f.model.skeleton.getBoneByName(name),name)
   const height={}
   for(const [name,args] of Object.entries(states)){
     settle(f,args)
     for(const b of f.model.skeleton.bones){
       assert.ok([...b.position.toArray(),...b.quaternion.toArray()].every(Number.isFinite),avatars[k]+' '+name)
       assert.ok(Math.abs(b.quaternion.length()-1)<1e-4,avatars[k]+' '+name)
     }
     height[name]=at(f,'head').y
     if(['fall','chute','saddle','prone','knocked','slope'].includes(name))continue
     // Boots rest where the soldier's do: on the ground at some point of
     // every stride, and never under it.
     let low=Infinity
     for(let i=0;i<60;i++){
       f.pose(...args);f.rig.updateMatrixWorld(true)
       const lower=Math.min(at(f,'boot1').y,at(f,'boot-1').y)
       assert.ok(lower>.093-.004,avatars[k]+' '+name+' boot sinks to '+lower)
       low=Math.min(low,lower)
     }
     assert.ok(low<.093+.03,avatars[k]+' '+name+' boot never lands: '+low)
   }
   // The silhouette tells the posture: upright, lower crouched, flat lying.
   assert.ok(height.stand>1.45&&height.stand<1.7,avatars[k])
   assert.ok(height.crouch<height.stand-.25&&height.crouch>.9,avatars[k])
   assert.ok(height.prone<.5&&height.knocked<.4&&height.knocked<height.prone,avatars[k])
   assert.ok(height.saddle<height.stand-.2,avatars[k])
   f.model.skeleton.dispose()
 }
})

test('hands are at the visible weapon contacts, level or aimed up or down',()=>{
 for(let k=0;k<all.count;k++){
   const f=all.make(k)
   for(const gun of ['carbine','pistol'])for(const state of ['aim','up','down','crouch','sprint']){
     f.hold(gun);settle(f,states[state])
     const grip=f.weapon.getWorldPosition(new Vector3()),chest=at(f,'ribs')
     const label=avatars[k]+' '+gun+' '+state
     const palms=[1,-1].map((s,j)=>{
       const palm=f.model.skeleton.getBoneByName(s>0?'handR':'handL').localToWorld(new Vector3(-s*.028,-.08,0))
       const contact=f.weapon.localToWorld(new Vector3(...weaponHands(gun)[j]))
       assert.ok(palm.distanceTo(contact)<.03,label+' palm '+s+' '+palm.distanceTo(contact))
       return palm
     })
     assert.ok(grip.z<chest.z-(state==='down'?.03:.1),label+' held in front')
     if(gun==='carbine')assert.ok(palms[0].distanceTo(palms[1])>.15,label+' hands apart')
   }
   // Not aiming, the weapon still follows the actual right palm.
   f.hold('carbine');settle(f,states.run)
   const palm=f.model.skeleton.getBoneByName('handR').localToWorld(new Vector3(-.028,-.08,0))
   assert.ok(palm.distanceTo(f.weapon.localToWorld(new Vector3(...weaponHands('carbine')[0])))<1e-6)
   f.model.skeleton.dispose()
 }
})

test('planted feet stay where they are put while the figure travels',()=>{
 for(const k of [0,3,5]){
   const f=all.make(k),spot=new Vector3()
   for(const speed of [1.4,3,5.8]){
     f.reset()
     const dt=1/60,last={}
     let travelled=0,slide=0,planted=0
     for(let i=0;i<60*5;i++){
       f.pose(dt,speed,false,1,0,null,1,false,0);travelled+=speed*dt
       if(i<45)continue
       f.rig.updateMatrixWorld(true)
       for(const side of ['boot1','boot-1']){
         f.model.skeleton.getBoneByName(side).getWorldPosition(spot)
         // Forward is -Z. Where the boot is over the ground it crosses.
         const ground=travelled-spot.z
         if(spot.y<.093+.02){
           if(last[side]!==undefined){slide+=Math.abs(ground-last[side]);planted++}
           last[side]=ground
         }else last[side]=undefined
       }
     }
     // Each boot is down for part of every stride and slips under a fifth
     // of the distance covered while it is.
     assert.ok(planted>20,avatars[k]+' '+speed+' never planted')
     assert.ok(slide/(planted*dt)<speed*.2,avatars[k]+' at '+speed+' slides '+slide/(planted*dt))
   }
   f.model.skeleton.dispose()
 }
})

test('outfits tint cloth and armbands, never skin, and share everything else',()=>{
 const kind=all.kinds[0],cedar=kind.variant('Cedar'),coast=kind.variant('Coast')
 assert.equal(kind.variant('Coast'),coast)
 assert.notEqual(cedar,coast)
 for(const key of ['position','normal','uv','skinIndex','skinWeight'])assert.equal(cedar.attributes[key],coast.attributes[key])
 assert.equal(cedar.index,coast.index)
 const a=cedar.attributes.color.array,b=coast.attributes.color.array,tone=pack.avatars[0].tone
 for(const g of [cedar,coast]){
   assert.equal(g.attributes.color.itemSize,4)
   assert.equal(g.attributes.color.normalized,true)
   assert.equal(g.attributes.color.array.BYTES_PER_ELEMENT,1)
 }
 let skinSame=true,clothDiffers=false,bandDiffers=false
 for(let v=0;v<tone.length;v++){
   assert.equal(a[v*4+3],255);assert.equal(b[v*4+3],255)
   const same=a[v*4]===b[v*4]&&a[v*4+1]===b[v*4+1]&&a[v*4+2]===b[v*4+2]
   if(tone[v]===0){skinSame&&=same&&a[v*4]===255&&a[v*4+1]===255&&a[v*4+2]===255}
   else if(tone[v]===255)bandDiffers||=!same
   else clothDiffers||=!same
 }
 assert.ok(skinSame&&clothDiffers&&bandDiffers)
 // The four Outfit names each pick a figure, and an unknown name is safe.
 assert.deepEqual(Object.keys(looks),['Cedar','Coast','Dune','Orchard'])
 assert.equal(new Set(Object.keys(looks).map(name=>ownFigure(name,all.count))).size,4)
 for(const name of [...Object.keys(looks),'Nothing'])assert.ok(ownFigure(name,1)===0&&ownFigure(name,all.count)<all.count)
 const f=all.make(0)
 f.outfit('Dune');assert.equal(f.model.geometry,kind.variant('Dune'))
 f.outfit('Nothing');assert.ok(f.model.geometry.attributes.color)
 f.model.skeleton.dispose()
})

test('who gets a realistic figure is steady, capped and off on Low',()=>{
 assert.deepEqual(allowance.Low,{most:0,near:0})
 assert.ok(allowance.Medium.most>0&&allowance.Medium.most<allowance.High.most&&allowance.High.most<=12)
 assert.ok(allowance.Medium.near<allowance.High.near&&allowance.High.near<=60)
 const seen=new Set()
 for(let id=0;id<100;id++){
   const face=faceOf(id,6)
   assert.equal(face,faceOf(id,6));assert.equal(face,faceOf(String(id),6))
   assert.ok(face>=0&&face<6);seen.add(face)
 }
 assert.equal(seen.size,6)
})

test('realistic figures are only drawn while the device keeps up',()=>{
 const run=(afford,most,dt,seconds)=>{let n=0;for(let t=0;t<seconds;t+=dt)n=afford(most,dt);return n}
 // A quick device is handed them one at a time after a first calm second,
 // up to the tier's cap.
 let afford=pacing()
 assert.equal(afford(8,0),0)
 assert.equal(run(afford,8,1/60,.9),0)
 assert.equal(run(afford,8,1/60,.3),1)
 assert.equal(run(afford,8,1/60,.5),2)
 assert.equal(run(afford,8,1/60,8),8)
 assert.equal(run(afford,8,1/30,8),8)
 // The tier drops: the count follows at once.
 assert.equal(afford(4,1/60),4)
 assert.equal(afford(0,1/60),0)
 // A slow device never gets one: software rendering, a weak phone on High.
 for(const dt of [1/20,.1,.15,.4]){
   afford=pacing()
   for(let t=0;t<30;t+=dt)assert.equal(afford(8,dt),0,'at '+dt)
 }
 // A device that slows down gives them back one by one, then wants four
 // calm seconds before trying again, so nobody flickers between two looks.
 afford=pacing()
 assert.equal(run(afford,8,1/60,8),8)
 const soon=run(afford,8,1/15,1.2)
 assert.ok(soon>=5&&soon<8,'gives back gradually: '+soon)
 assert.equal(run(afford,8,1/15,10),0)
 assert.equal(run(afford,8,1/60,3.5),0)
 assert.equal(run(afford,8,1/60,1.2),1)
 // Between 22 and 28 frames a second it holds what it has.
 afford=pacing()
 run(afford,8,1/60,3)
 const held=run(afford,8,1/25,3)
 assert.ok(held>=3&&held<8,'held '+held)
 assert.equal(run(afford,8,1/25,20),held)
 // A paused frame changes nothing.
 assert.equal(afford(8,0),held)
})

test('the built-in soldier walks exactly as before',()=>{
 // The leg measurements became arguments; their defaults are the soldier's.
 for(const [angle,hip,pace,forward,side] of [[0,.9,.5,1,0],[1.3,.88,1,1,.4],[4,.7,.2,-1,0],[2.2,.9,0,0,1]]){
   assert.deepEqual(legTarget(angle,hip,pace,forward,side),legTarget(angle,hip,pace,forward,side,.25,0,0,0,.41,.395,.093))
   assert.deepEqual(legTarget(angle,hip,pace,forward,side,.3,.1,.02,.03),legTarget(angle,hip,pace,forward,side,.3,.1,.02,.03,.41,.395,.093))
 }
})

// Loading: a fresh copy of the module per case, with the few browser
// objects it asks for.
async function load(tag,{embedded,fetch,protocol='https:'}){
 const saved={document:globalThis.document,location:globalThis.location,fetch:globalThis.fetch,createImageBitmap:globalThis.createImageBitmap}
 const set=(key,value)=>Object.defineProperty(globalThis,key,{value,configurable:true,writable:true})
 let asked=0
 set('document',{getElementById:id=>id==='cast'&&embedded!==undefined?{textContent:embedded}:null})
 set('location',{protocol})
 set('fetch',async url=>{asked++;assert.equal(url,'cast.bin');return fetch()})
 set('createImageBitmap',async blob=>({width:1024,height:896,type:blob.type}))
 try{
   const module=await import('../src/figure.js?case='+tag)
   assert.equal(module.figures(),null)
   const first=module.summon(),got=await first
   // Asked for once, however often the game looks.
   assert.equal(module.summon(),first)
   assert.equal(module.figures(),got)
   return {got,asked}
 }finally{for(const key in saved)set(key,saved[key])}
}
const answer=bytes=>({ok:true,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length)})

test('the game keeps its built-in soldier when the pack is missing or damaged',async()=>{
 const damaged=Uint8Array.from(file);damaged[damaged.length>>1]^=1
 const cases={
   missing:{fetch:async()=>({ok:false,status:404})},
   offline:{fetch:async()=>{throw new TypeError('Failed to fetch')}},
   page:{fetch:async()=>answer(new TextEncoder().encode('<!doctype html><title>Not found</title>'))},
   damaged:{fetch:async()=>answer(damaged)},
   short:{fetch:async()=>answer(file.subarray(0,file.length>>1))},
   garbled:{embedded:'not base64 at all !!',fetch:async()=>assert.fail('An offline page never asks the network')},
   // A single-file page opened from disk without the pack has nowhere to ask.
   bare:{protocol:'file:',fetch:async()=>assert.fail('A page opened from disk never asks the network')}
 }
 for(const [tag,options] of Object.entries(cases)){
   const {got,asked}=await load(tag,options)
   assert.equal(got,null,tag)
   assert.equal(asked,'embedded' in options||options.protocol==='file:'?0:1,tag)
 }
})

test('the pack loads from the site or from inside an offline page',async()=>{
 const hosted=await load('hosted',{fetch:async()=>answer(file)})
 assert.equal(hosted.asked,1)
 assert.equal(hosted.got.count,avatars.length)
 assert.ok(hosted.got.kinds.every(k=>k.map))
 hosted.got.dispose()
 // preview.js writes the pack in lines of text at the end of the page.
 const text=Buffer.from(file).toString('base64').match(/.{1,4096}/g).join('\n')
 const inside=await load('inside',{embedded:text,protocol:'file:',fetch:async()=>assert.fail('An offline page never asks the network')})
 assert.equal(inside.asked,0)
 assert.equal(inside.got.count,avatars.length)
 inside.got.dispose()
})

// Follow static imports from a file.
function reach(entry){
 const seen=new Set(),todo=[resolve(entry)]
 while(todo.length){
   const path=todo.pop()
   if(seen.has(path))continue
   seen.add(path)
   for(const [,target] of readFileSync(path,'utf8').matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.{1,2}\/[^'"]+)['"]/g)){
     const next=resolve(dirname(path),target)
     if(next.endsWith('.js'))todo.push(next)
   }
 }
 return [...seen]
}
test('the room server and the match rules never load character art',async()=>{
 const art=['figure.js','cast.js'].map(f=>resolve('src',f))
 const entries=[...readdirSync('server').filter(f=>f.endsWith('.js')).map(f=>'server/'+f),'src/royale.js','src/physics.js','src/drill.js','src/arsenal.js','src/arena.js']
 for(const entry of entries){
   const files=reach(entry)
   assert.ok(files.length>0)
   for(const f of files){
     assert.ok(!art.includes(f),entry+' reaches '+f)
     assert.ok(!/cast\.bin/.test(readFileSync(f,'utf8')),f+' names the character pack')
   }
 }
 // Only the two views that draw people ask for figures.
 const users=readdirSync('src').filter(f=>f!=='figure.js'&&/from '\.\/figure\.js'/.test(readFileSync('src/'+f,'utf8')))
 assert.deepEqual(users.sort(),['main.js','theatre.js'])
 // The sizes that decide hits and sight stay in shared code, untouched by
 // whichever figure is drawn.
 const {eyes,feet,chests}=await import('../src/drill.js')
 assert.ok(eyes&&feet&&chests)
 assert.ok(!/drill\.js|royale\.js|physics\.js/.test(readFileSync('src/figure.js','utf8')))
})
