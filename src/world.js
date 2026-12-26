import {cover} from './round.js'
import {harbor} from './harbor.js'
import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

import {finishRoof,beacons} from './surfaces.js'
export function city(){
  const scene=new T.Scene(), solids=[],parts=[]
  let seed=961
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  function shape(g,x,y,z,color){
    const c=new T.Color(color),n=g.attributes.position.count,colors=new Float32Array(n*3)
    for(let i=0;i<n;i++) c.toArray(colors,i*3)
    g.setAttribute('color',new T.BufferAttribute(colors,3))
    parts.push(g.translate(x,y,z))
  }
  function box(x,y,z,w,h,d,c,solid=false){
    shape(new T.BoxGeometry(w,h,d),x,y,z,c)
    if(solid)solids.push([x,y,z,w,h,d])
  }
  const stone=0xc8aa91,ink=0x334352,paint=0xff7034
  // Roof surface, parapets and route markers
  box(0,-.5,0,36,1,44,0x947f78,true)
  const deck=parts.pop()
  for(let i=-16;i<=16;i+=4)box(i,.002,0,.024,.004,44,ink)
  for(let i=-20;i<=20;i+=4)box(0,.002,i,36,.004,.024,ink)
  for(const s of [-1,1]){
    solids.push([17.8*s,.74,0,.4,1.48,44],[0,.74,21.8*s,36,1.48,.4])
    box(17.8*s,.55,0,.4,1.1,44,stone)
    box(0,.55,21.8*s,36,1.1,.4,stone)
    box(17.8*s,1.44,0,.085,.085,44,ink)
    box(0,1.44,21.8*s,36,.085,.085,ink)
    for(let i=-20;i<=20;i+=4){
      box(17.8*s,1.27,i,.075,.34,.075,ink)
      if(Math.abs(i)<18)box(i,1.27,21.8*s,.075,.34,.075,ink)
    }
    box(2.4*s,.006,0,.08,.01,39,0xffda8d)
    for(let i=-18;i<=18;i+=3)box(s*2.15,.01,i,.45,.01,.12,paint)
  }
  for(const [x,z,h] of cover){
    box(x,h/2,z,3,h,2,ink,true)
    for(let i=-1;i<=1;i++)box(x+i,h/2,z, .09,h+.04,2.06,0x63727a)
    box(x,h-.16,z,3.04,.16,2.04,paint)
  }
  for(const s of [-1,1]){
    box(s*13,2,5,6,4,8,stone,true)
    box(s*13,4,5,6.3,.24,8.3,ink,true)
    box(s*13,1.4,.98,1.8,2.8,.05,ink)
    shape(new T.CylinderGeometry(1.35,1.35,2,16),s*13,5.1,5,ink)
    box(s*13,6.18,5,1,.15,1,ink)
    for(let i=0;i<6;i++)box(s*13,2+i*.15,9.1,3,.06,.15,ink)
  }
  // Coastal skyline, distant ridges and lit apartment balconies
  const roof=finishRoof(deck,solids)
  const floor=new T.Mesh(deck,roof.mat)
  floor.receiveShadow=true
  const props=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,metalness:.18,roughness:.61}))
  props.castShadow=props.receiveShadow=true
  scene.add(floor,props)
  parts.splice(0).forEach(g=>g.dispose())
  for(const [x,z] of beacons)box(x,.023,z,.32,.02,.083,0xffcd72)
  for(const [x,z,h] of cover){
    for(const side of [-1,1])for(const end of [-1,1]){
      box(x+side*1.31,h-.155,z+end*1.029,.28,.064,.034,0xffbb61)
      box(x+side*1.529,h-.155,z+end*.86,.034,.064,.28,0xffbb61)
    }
  }
  const lamps=new T.Mesh(mergeGeometries(parts),new T.MeshBasicMaterial({vertexColors:true}))
  lamps.name='Recessed lane and cover lights'
  roof.lamps=lamps
  scene.add(lamps)
  parts.splice(0).forEach(g=>g.dispose())
  box(0,-10,0,36,18,44,ink)
  harbor(scene)
  for(let i=0;i<48;i++){
    const a=i*.131
    if(Math.cos(a)>.6||Math.cos(a)<-.62)continue
    shape(new T.ConeGeometry(58,42+rand()*64,7),210*Math.sin(a),-12,210*Math.cos(a),0x505978)
  }
  const detail=[]
  for(let i=0;i<170;i++){
    const a=i*2.4,r=38+rand()*115,x=Math.sin(a)*r,z=Math.cos(a)*r
    if(z<-18&&x>-15&&x<-z*1.06)continue
    const top=rand()**3*39-7,w=6+rand()*5
    box(x,(top-20)/2,z,w,top+20,8,[0xab8074,0xd4ae8e,0x576176,0x82747b][i%4])
    box(x,top+.24,z,w+.5,.48,8.5,ink)
    if(i%3===0)box(x,top+1,z,2,2,3,ink)
    const start=parts.length
    for(let y=top-2;y>-6;y-=3){
      const side=z<0?1:-1
      box(x,y,z+4*side,w*.81,1.45,.1,rand()<.18?0xffb364:ink)
      box(x,y-.85,z+4*side,w+.2,.2,1.7,stone)
      box(x-Math.sign(x)*w/2,y,z,.12,1.3,6,ink)
    }
    if(r>69)detail.push(...parts.splice(start))
  }
  const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshLambertMaterial({vertexColors:true}))
  const farDetails=new T.Mesh(mergeGeometries(detail),mesh.material)
  farDetails.name='Far balconies'
  scene.add(mesh,farDetails)
  detail.forEach(g=>g.dispose())
  parts.forEach(g=>g.dispose())
  return {scene,solids,roof,bounds:{x:17.265,z:21.265}}
}
