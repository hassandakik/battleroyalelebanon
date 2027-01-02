import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {guns as arsenal} from './arsenal.js'
// An inexpensive octagonal edge profile for the original prop meshes.
// Faces have their own normals: bevels catch the sun without adding draws.
function chamferBox(w,h,d,e){
  const a=w/2,b=h/2,c=d/2
  const rim=[[-a+e,-b],[a-e,-b],[a,-b+e],[a,b-e],[a-e,b],[-a+e,b],[-a,b-e],[-a,-b+e]]
  const points=[],uv=[],indices=[]
  function face(corners){
    const start=points.length/3
    for(const [i,p] of corners.entries()){points.push(...p);uv.push(i===0||i===3?0:1,i<2?0:1)}
    for(let i=1;i<corners.length-1;i++)indices.push(start,start+i,start+i+1)
  }
  const ends=(i,z)=>[...rim[i],z]
  face(rim.map((_,i)=>ends(i,c)));face(rim.map((_,i)=>ends(7-i,-c)))
  for(let i=0;i<8;i++){
    const j=(i+1)%8
    face([ends(i,-c),ends(j,-c),ends(j,c),ends(i,c)])
  }
  const mesh=new T.BufferGeometry()
  mesh.setIndex(indices);mesh.setAttribute('position',new T.Float32BufferAttribute(points,3));mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  mesh.computeVertexNormals()
  return mesh
}
function builder(){
  const parts=[]
  // prow narrows the front face of a box to that share of its width.
  function part(x,y,z,w,h,d,color,tilt=0,cylinder=false,prow=0,bevel=0){
    const g=cylinder?new T.CylinderGeometry(h/2,h/2,w,16).rotateZ(Math.PI/2):bevel?chamferBox(w,h,d,bevel):new T.BoxGeometry(w,h,d)
    if(prow){
      const p=g.attributes.position
      for(let i=0;i<p.count;i++)if(p.getZ(i)<0)p.setX(i,p.getX(i)*prow)
      g.computeVertexNormals()
    }
    const c=new T.Color(color),array=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<array.length;i+=3)c.toArray(array,i)
    g.setAttribute('color',new T.BufferAttribute(array,3))
    parts.push(g.rotateX(tilt).translate(x,y,z))
  }
  function finish(){
    const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,metalness:.21,roughness:.62}))
    mesh.castShadow=mesh.receiveShadow=true
    parts.forEach(g=>g.dispose())
    return mesh
  }
  return {part,finish}
}
const rubber=0x151c23,steel=0x687785,glass=0x25455b,ivory=0xffe6ad
// Visible saddle/bench and foot support surfaces, in chassis metres. The
// same footrest centres drive the rendered geometry and seated pose.
const mounts={
  Bike:{seat:[.972,.16],feet:[.32,.49,.06],grip:[.31,1.11,-.5]},
  Quad:{seat:[1,.2],feet:[.39,.575,.1],grip:[.4,1.2,-.46]},
  Boat:{seat:[.87,1.25],feet:[.42,.46,.76],grip:[.12,1.05,.6]}
}
// An open launch with a covered foredeck, two thwarts and an outboard.
// The keel is at the origin and still water stands a quarter metre up.
function boatTemplate(){
  const {part,finish}=builder(),hull=0xf2efe6,stripe=0x1f7f86,cap=0xb5432f,wood=0xa4714c
  part(0,.21,.8,2,.42,4,hull)
  part(0,.21,-2,2,.42,1.6,hull,0,false,.08)
  part(0,.6,-2,2.06,.38,1.6,hull,0,false,.08)
  part(0,.8,-1.94,1.9,.04,1.44,wood,0,false,.08)
  part(0,.84,-2.5,.1,.1,.16,ivory)
  part(0,.44,.8,1.84,.04,3.96,0xcfc6b2)
  part(0,.6,2.76,2.06,.38,.09,hull)
  for(const s of [-1,1]){
    part(s*.98,.6,.8,.1,.38,4,hull)
    part(s*1.035,.5,.8,.02,.12,4,stripe)
    part(s*.98,.81,.8,.15,.05,4.04,cap)
    for(const z of [0,1.9])part(s*1.08,.5,z,.1,.32,.16,0xf08a2c)
    part(s*.6,.63,1.25,.08,.34,.3,hull)
    part(s*.6,.55,-.35,.08,.2,.3,hull)
  }
  part(0,.815,2.78,2.1,.05,.12,cap)
  part(0,mounts.Boat.seat[0]-.03,mounts.Boat.seat[1],1.86,.06,.38,wood)
  part(0,.67,-.35,1.86,.06,.38,wood)
  // A small helm ahead of the rear thwart.
  part(0,.72,.42,.62,.56,.32,hull)
  part(0,1.02,.42,.66,.05,.36,cap)
  part(0,1.16,.3,.6,.26,.04,glass,-.32)
  part(0,1.05,.6,.3,.05,.3,rubber,1.1,true)
  part(0,.3,2.79,.5,.1,.04,0xf93725)
  const root=new T.Group(),motor=builder()
  root.add(finish())
  motor.part(0,.66,.02,.26,.34,.12,steel)
  motor.part(0,1.02,.2,.36,.4,.5,0x1c2a33)
  motor.part(0,1.09,.2,.37,.06,.42,ivory)
  motor.part(0,.42,.22,.1,.86,.13,steel)
  motor.part(0,.03,.26,.3,.07,.34,steel)
  const engine=motor.finish()
  engine.position.set(0,0,2.84);root.add(engine)
  return root
}
// A small four-seat helicopter on skids: a glazed cabin, an engine cowl
// behind it, a slim tail boom, a two-blade rotor with a short balance bar
// and a tail rotor. The skids stand on the origin.
function helicopterTemplate(){
  const {part,finish}=builder(),paint=0x2f5d7c,belly=0xe9e2cf,tip=0xf08a2c
  for(const s of [-1,1]){
    part(s*.92,.05,-.55,.1,.1,3.5,steel)
    part(s*.92,.14,-2.36,.1,.1,.34,steel,.5)
    for(const z of [-1.55,.35])part(s*.8,.34,z,.07,.52,.07,steel)
    part(s*.86,1.02,-.9,.03,.12,3,belly)
    part(s*.79,1.66,-.2,.06,.58,.1,paint)
  }
  for(const z of [-1.55,.35])part(0,.58,z,1.66,.07,.09,steel)
  part(0,.98,-.8,1.7,.76,3.2,paint)
  part(0,.92,-2.78,1.64,.64,.8,paint,0,false,.42)
  part(0,1.66,-1.1,1.56,.6,1.9,glass)
  part(0,1.5,-2.32,1.5,.1,.86,glass,-.96)
  part(0,1.99,-.75,1.62,.09,2.6,paint)
  part(0,1.56,.72,1.42,.78,1.16,paint)
  part(0,2.06,.5,.5,.1,.7,steel)
  part(0,2.26,-.5,.15,.42,.15,steel)
  part(0,1.52,2.12,.3,.3,1.76,paint)
  part(0,1.52,3.06,.24,.24,.16,tip)
  part(0,2.04,2.84,.07,.9,.44,paint,.32)
  part(0,2.44,2.98,.08,.12,.3,tip,.32)
  part(0,1.58,2.5,1.1,.05,.34,paint)
  part(0,1.16,2.96,.05,.42,.07,steel,-.5)
  part(0,.92,-3.18,.24,.14,.04,ivory)
  part(0,1.68,2.99,.1,.1,.04,0xf93725)
  const root=new T.Group(),blades=builder(),tail=builder()
  root.add(finish())
  blades.part(0,0,0,6.6,.04,.24,rubber)
  blades.part(0,.06,0,.12,.03,1.3,steel)
  blades.part(0,.02,0,.34,.14,.34,steel)
  const main=blades.finish()
  main.position.set(0,2.5,-.5);root.add(main)
  tail.part(0,0,0,.04,1,.12,rubber)
  tail.part(-.03,0,0,.1,.14,.14,steel)
  const rear=tail.finish()
  rear.position.set(.22,2.02,2.86);root.add(rear)
  return root
}
// A light two-seat plane on three wheels: a glazed cabin under a high wing,
// a cowl with a two-blade propeller, and a tail with a swept fin. The wheels
// stand on the origin and the propeller is the one part that turns.
function planeTemplate(){
  const {part,finish}=builder(),paint=0xf2efe6,trim=0xc8372d,dark=0x2b3f52
  // Undercarriage.
  for(const s of [-1,1]){
    part(s*1.08,.25,-.45,.16,.5,0,rubber,0,true)
    part(s*.66,.5,-.45,.08,.5,.12,steel)
    part(s*.585,1.02,.1,.02,.13,3.5,trim)
    part(s*4.28,2,-.55,.44,.13,1.47,trim)
    part(s*1.22,1.42,2.86,.5,.09,.77,trim)
  }
  part(0,.3,-.45,2.2,.07,.12,steel)
  part(0,.2,-2.2,.12,.4,0,rubber,0,true)
  part(0,.5,-2.2,.06,.5,.08,steel)
  // Cowl, cabin and the body narrowing to the tail.
  part(0,1.02,-2.55,1.02,.8,1.3,paint,0,false,.55)
  part(0,1.1,-.8,1.15,1,2.3,paint)
  part(0,1.16,1.05,.92,.8,1.5,paint)
  part(0,1.26,2.5,.5,.5,1.5,paint)
  part(0,1.02,-3.24,.3,.3,.14,steel)
  part(0,.72,-2.6,.6,.12,.9,dark)
  // Glass all round the seats.
  part(0,1.68,-.55,1.17,.42,1.5,glass)
  part(0,1.6,-1.55,1.08,.08,.72,glass,-.95)
  // The wing above the cabin, the tailplane and the fin.
  part(0,2,-.55,8.2,.12,1.45,paint)
  part(0,1.93,-.55,1.2,.1,1.5,paint)
  part(0,1.42,2.86,2,.08,.75,paint)
  part(0,1.88,2.78,.09,.9,.8,paint,.3)
  part(0,2.27,2.98,.1,.16,.5,trim,.3)
  part(0,1.3,3.26,.1,.1,.04,0xf93725)
  const root=new T.Group(),blades=builder()
  root.add(finish())
  blades.part(0,0,0,.15,1.9,.05,rubber)
  blades.part(0,0,.02,.26,.26,.12,steel)
  const prop=blades.finish()
  prop.position.set(0,1.02,-3.32);root.add(prop)
  return root
}
function motorTemplate(v){
  if(v.float)return boatTemplate()
  if(v.wing)return planeTemplate()
  if(v.fly)return helicopterTemplate()
  const {w,l,kind}=v,truck=kind==='Truck',bike=kind==='Bike',pickup=kind==='Pickup',quad=kind==='Quad'
  // A car's body: 0 the saloon, 1 a hatchback, 2 a sport utility, 3 a van.
  const style=kind==='Car'&&v.body||0,hatch=style===1,suv=style===2,van=style===3
  const paint=bike?0xe4aa3c:truck?0x47746d:pickup?0xd8d2c2:quad?0x4f8a3c:hatch?0x2d6da3:suv?0x44525c:van?0xe7e2d4:0xc5482d
  const {part,finish}=builder()
  if(quad){
    // A quad bike: a short frame between four fat tyres, a nose fairing
    // with one lamp, wide handlebars, a long saddle and a rack at each end.
    part(0,.46,0,.5,.2,1.5,steel)
    part(0,.62,.06,.46,.3,.62,rubber)
    part(0,.86,-.36,.6,.3,.7,paint,.14)
    part(0,.94,.36,.44,.14,.84,rubber,-.05)
    part(0,.8,.8,.82,.12,.4,paint)
    part(0,.74,.98,.5,.1,.05,rubber)
    part(0,1.0,-.84,.28,.17,.1,ivory)
    part(0,.96,-.86,.62,.04,.3,steel)
    part(0,.92,.85,.74,.04,.34,steel)
    part(0,1.2,-.46,.82,.06,.07,steel)
    part(0,.52,-.98,.7,.09,.07,steel)
    for(const s of [-1,1]){
      part(s*.45,.78,-.66,.34,.06,.66,paint,.1)
      part(s*.45,.78,.64,.34,.06,.7,paint,-.1)
      part(s*.16,1.0,-.58,.05,.46,.05,steel,.38)
      part(s*.4,1.2,-.46,.12,.09,.09,rubber)
      part(s*mounts.Quad.feet[0],mounts.Quad.feet[1]-.025,mounts.Quad.feet[2],.26,.05,.5,steel)
      part(s*.45,.75,1.01,.2,.1,.04,0xf93725)
    }
  }else if(bike){
    part(0,.61,0,.37,.36,1.2,steel)
    part(0,.82,-.24,.53,.37,.57,paint,.18)
    part(0,.91,.32,.46,.16,.82,rubber,-.12)
    part(0,.85,.74,.4,.17,.1,rubber)
    part(0,.86,.79,.31,.1,.045,0xf93725)
    part(0,.71,.8,.19,.12,.03,ivory,.25)
    part(0,1.11,-.5,.74,.065,.1,steel)
    part(0,.98,-.67,.27,.21,.1,ivory)
    for(const s of [-1,1]){
      part(.14*s,.69,-.59,.06,.77,.06,steel,.28)
      part(.16*s,.46,.35,.08,.08,.94,rubber,.2)
      part(s*mounts.Bike.feet[0],mounts.Bike.feet[1]-.025,mounts.Bike.feet[2],.23,.05,.18,rubber)
      part(s*.245,.435,.06,.15,.065,.08,steel)
      part(.24*s,.52,.6,.09,.12,.57,steel,-.18)
    }
  }else{
    const c=truck?-1.82:pickup?-.62:hatch?.4:suv?.28:0
    part(0,.46,0,w*.86,.28,l*.98,rubber)
    part(0,.76,truck?c:0,w,.57,truck?2:l*.95,paint)
    if(hatch){
      // A long cabin that ends in a steep tailgate under a small spoiler.
      part(0,1.21,c,w*.88,.48,2.5,glass)
      part(0,1.48,c+.04,w*.94,.13,2.52,paint)
      part(0,1.2,c-1.37,1.61,.12,.7,glass,-.75)
      part(0,1.2,c+1.3,1.61,.1,.56,glass,1.2)
      part(0,1.51,c+1.36,w*.9,.05,.3,paint)
      part(0,1.43,c+1.37,.48,.05,.06,0xf93725)
      for(const s of [-1,1])part(s*w*.43,1.23,c+.62,.1,.55,.1,paint)
    }else if(suv){
      // A tall body on black sills, with roof rails and a bar before the grille.
      part(0,1.12,0,w,.2,l*.93,paint)
      part(0,.58,0,w*1.01,.18,l*.86,rubber)
      part(0,1.43,c,w*.88,.44,2.76,glass)
      part(0,1.68,c,w*.94,.1,2.82,paint)
      part(0,1.42,c-1.46,1.61,.1,.6,glass,-.95)
      part(0,.74,-1.97,w*.72,.32,.06,steel)
      part(0,1.5,c+1.4,.5,.05,.05,0xf93725)
      for(const s of [-1,1]){
        part(s*w*.4,1.76,c,.05,.06,2.3,steel)
        part(s*w*.43,1.44,c+.55,.1,.48,.1,paint)
        part(s*w*.46,.86,-1.3,.06,.1,.78,rubber)
        part(s*w*.46,.86,1.3,.06,.1,.78,rubber)
      }
    }else if(van){
      // A short bonnet, a glazed cab and a closed box with two rear doors.
      part(0,1.12,0,w,.2,l*.93,paint)
      part(0,1.5,-.9,w*.88,.58,.92,glass)
      part(0,1.5,.72,w*.97,.6,2.34,paint)
      part(0,1.84,.27,w*.97,.1,3.3,paint)
      part(0,1.48,-1.52,1.62,.1,.74,glass,-1)
      part(0,1.3,1.9,.04,1.08,.03,rubber)
      for(const s of [-1,1]){
        part(s*.42,1.55,1.89,.56,.32,.03,glass)
        part(s*w*.487,1.42,.72,.02,.2,2.3,0x2f8f55)
        part(s*w*.49,1.1,.7,.02,.04,1.9,steel)
        part(s*.12,1.08,1.91,.05,.14,.03,steel)
      }
    }else{
      part(0,truck?1.56:1.21,c,w*.88,truck?1.01:.48,truck?1.72:pickup?1.5:2.17,glass)
      part(0,truck?2.12:1.48,c,w*.94,.13,truck?1.83:pickup?1.58:2.22,paint)
    }
    if(truck){
      part(0,1.66,1,w,2.16,3.75,0xdcc9a4)
      for(let i=0;i<10;i++)part(0,1.66,-.77+i*.38,w+.03,2.1,.05,steel)
      part(0,1.66,2.88,.05,2.1,.04,rubber)
      part(0,2.69,2.88,w,.1,.04,steel)
      for(const s of [-1,1]){
        part(s*1.12,1.66,2.88,.09,2.1,.05,steel)
        part(s*.56,1.01,2.88,1.02,.19,.04,paint)
        part(s*.26,1.75,2.91,.05,1.89,.05,steel)
        part(s*.38,1.33,2.94,.31,.065,.04,rubber)
        for(const y of [1.2,2.3])part(s*1.02,y,2.92,.25,.08,.05,rubber)
        part(s*1.13,2.74,1,.07,.04,3.75,steel)
      }
    }else if(pickup){
      // A cab up front and an open bed with a roll bar behind it.
      part(0,1.2,c-.86,1.66,.12,.7,glass,-.75)
      part(0,1.25,c+.78,1.66,.44,.07,glass)
      for(const s of [-1,1])part(s*w*.47,1.16,1.33,.09,.26,2.1,paint)
      part(0,1.16,2.36,w,.26,.09,paint)
      part(0,1.06,1.33,w*.86,.05,2.05,rubber)
      part(0,1.5,.36,w*.9,.07,.09,steel)
      for(const s of [-1,1])part(s*w*.43,1.28,.36,.08,.48,.09,steel)
    }else if(!style){
      part(0,1.2,-1.22,1.61,.12,.7,glass,-.75)
      part(0,1.2,1.2,1.61,.12,.67,glass,.75)
      part(0,1.07,1.84,w*.9,.055,.14,paint)
      part(0,1.44,1.12,.48,.05,.06,0xf93725)
    }
    const rear=truck?2.88:pickup?2.41:1.91
    part(0,.49,rear-.04,w*.99,.18,.15,rubber)
    part(0,.7,rear,.58,.22,.06,steel)
    part(0,.7,rear+.04,.47,.14,.03,ivory)
    for(const s of [-1,1]){
      part(s*w*.43,suv?1.44:van?1.5:1.23,van?-.44:hatch?c-.3:c,.1,suv?.48:van?.6:.55,.13,paint)
      part(s*w*.36,.78,-l*.478,.33,.18,.1,ivory)
      part(s*w*.36,.75,rear,.46,.23,.05,rubber)
      part(s*w*.36,.75,rear+.035,.38,.15,.04,0xf93725)
      part(s*w*.29,.75,rear+.06,.08,.12,.02,ivory)
      part(s*w*.52,suv?1.3:van?1.34:1.14,suv?c-1.02:van?-1.12:hatch?c-.86:c-.7,.19,.14,.17,paint)
      part(s*w*.5,.71,truck?c:0,.035,.085,truck?1.94:pickup?4.4:3.55,ivory)
    }
    for(let i=0;i<4;i++)part(0,.54+i*.08,-l*.48,w*.46,.045,.09,rubber)
  }
  const root=new T.Group(),track=w*.46,axle=l*(bike?.33:.324),tyre=quad?.62:.71
  root.add(finish())
  const tire=builder()
  tire.part(0,0,0,bike?.18:.29,tyre,tyre,rubber,0,true)
  tire.part(0,0,0,bike?.19:.31,quad?.3:.42,quad?.3:.42,steel,0,true)
  tire.part(0,0,0,bike?.21:.33,.09,quad?.27:.37,ivory)
  const sample=tire.finish()
  for(const side of bike?[0]:[-1,1])for(const end of [-1,1]){
    const wheel=sample.clone()
    wheel.position.set(side*track,tyre/2,end*axle)
    root.add(wheel)
  }
  return root
}
export function motorModel(v,ground,cache){
  // Fleet-owned immutable templates; each cloned mesh keeps independent
  // suspension, steering and wheel rotation without duplicating buffers.
  const key=v.kind+(v.body||'')
  if(cache&&!cache.has(key))cache.set(key,motorTemplate(v))
  const root=cache?cache.get(key).clone():motorTemplate(v),wheels=root.children.slice(1)
  // These local transforms belong to draw(). Three still updates the
  // world transforms when a vehicle or its parent moves.
  for(const part of [root,...root.children]){
    part.matrixAutoUpdate=false
    part.updateMatrix()
  }
  const bike=v.kind==='Bike',hull=!!v.float,air=!!v.fly,track=v.w*.46,axle=v.l*(bike?.33:.324)
  // How fast the rotors turn, from rest to full, and where it last stood.
  const seatY=hull?.14:v.kind==='Quad'?.34:.28,seatZ=hull?1.12:v.kind==='Quad'?.12:0
  // Actual contacts in the seated rig frame, not simulation coordinates.
  const mount=mounts[v.kind]||mounts.Bike
  const relative=([x,y,z])=>[x,y-seatY,z-seatZ]
  const riderPose={grip:relative(mount.grip),feet:relative(mount.feet),seat:[mount.seat[0]-seatY,mount.seat[1]-seatZ]}
  let spin=0,lastX,lastY,lastZ
  // Fit a plane through the axle samples, independent of speed and network
  // updates. Cache stationary cars. Never move the authoritative chassis.
  let x,y,z,yaw,pitch,roll=0,dx=0,dz=0,lift=0
  // The physics and land meshes share the same four-metre triangles.
  function road(x,z){
    const i=Math.floor(x/4)*4,j=Math.floor(z/4)*4,a=(x-i)/4,b=(z-j)/4
    const u=ground(i+4,j),w=ground(i,j+4)
    return a+b<=1?ground(i,j)*(1-a-b)+u*a+w*b:
      ground(i+4,j+4)*(a+b-1)+u*(1-b)+w*(1-a)
  }
  function align(){
    x=v.x;y=v.y;z=v.z;yaw=v.yaw
    const c=Math.cos(yaw),s=Math.sin(yaw)
    const height=(u,a)=>road(x+c*u+s*a,z-s*u+c*a)
    const left=height(-track,-axle),right=height(track,-axle)
    const back=height(-track,axle),far=height(track,axle)
    const forward=(left+right-back-far)/(4*axle),side=(right+far-left-back)/(4*track)
    // Ignore missing terrain, cliffs and roads on a different level.
    lift=(left+right+back+far)/4-y
    if(!(Math.hypot(forward,side)<=1&&Math.abs(lift)<.6)){
      pitch=undefined;roll=dx=dz=lift=0
      return
    }
    pitch=Math.atan(forward)
    roll=bike?0:Math.atan(side*Math.cos(pitch))
    dx=side*c-forward*s;dz=-side*s-forward*c
  }
  return {root,rise:(u,a)=>dx*u+dz*a,rider(rig){
    rig.position.set(0,seatY,seatZ).applyQuaternion(root.quaternion).add(root.position)
    rig.quaternion.copy(root.quaternion)
    return riderPose
  },draw(){
    // A hull lies level on the water and only turns its outboard.
    if(ground&&!hull&&!air&&(x!==v.x||y!==v.y||z!==v.z||yaw!==v.yaw))align()
    const height=v.y+lift,tilt=pitch??v.slope,lean=roll+v.bank
    const {position,rotation}=root
    if(position.x!==v.x||position.y!==height||position.z!==v.z||
       rotation.x!==tilt||rotation.y!==v.yaw||rotation.z!==lean){
      position.set(v.x,height,v.z);rotation.set(tilt,v.yaw,lean,'YXZ')
      root.updateMatrix()
    }
    if(air){
      // The rotors turn for a pilot and for as long as it is moving, and
      // run down once it stands empty on the ground.
      const live=!!v.crew?.[0]||lastX!==undefined&&(lastX!==v.x||lastY!==v.y||lastZ!==v.z)
      lastX=v.x;lastY=v.y;lastZ=v.z
      spin+=((live?1:0)-spin)*(live?.04:.012)
      if(spin<.002)spin=0
      if(spin&&v.wing){
        // A propeller turns about the nose, faster with the plane's speed.
        wheels[0].rotation.z+=spin*(.9+Math.min(.4,Math.abs(v.speed)/120))
        wheels[0].updateMatrix()
      }else if(spin){
        wheels[0].rotation.y+=spin*.83;wheels[1].rotation.x+=spin*1.07
        wheels[0].updateMatrix();wheels[1].updateMatrix()
      }
    }else if(hull){
      const outboard=wheels[0]
      if(outboard.rotation.y!==v.steer){outboard.rotation.y=v.steer;outboard.updateMatrix()}
    }else for(const wheel of wheels){
      const turn=wheel.position.z<0?-v.steer:0
      if(wheel.rotation.x!==v.wheel||wheel.rotation.y!==turn){
        wheel.rotation.set(v.wheel,turn,0,'YXZ')
        wheel.updateMatrix()
      }
    }
  }}
}
// Receiver colour and what each weapon adds to the shared carbine frame.
const frames={carbine:0x375760,smg:0x2b3138,shotgun:0x5b4630,dmr:0x4a4334,sniper:0x3d4a35,lmg:0x2e3a2c}
// A suppressor or a flash hider at the muzzle of the first-person weapon.
function muzzleParts(root,reach){
  const can=new T.Mesh(new T.BoxGeometry(.05,.05,.19),new T.MeshStandardMaterial({color:0x14181b,roughness:.6}))
  const hider=new T.Mesh(new T.BoxGeometry(.04,.04,.07),new T.MeshStandardMaterial({color:0x2a2f33,roughness:.5,metalness:.6}))
  can.position.set(0,.024,-reach-.095);hider.position.set(0,.024,-reach-.035)
  can.visible=hider.visible=false;root.add(can,hider)
  return {can,hider}
}
// The later fittings of the first-person weapon, each its own small mesh that
// is shown while it is the one in use: a holographic sight, a scope tube for a
// weapon without glass, a shade on the glass of a long rifle, two more grips,
// a quick magazine's band, two stocks, a compensator and a choke. `mag` is
// where the magazine ends and `butt` where the stock does; a sidearm has
// neither grip, stock nor tube.
function fittings(root,{reach,mag,butt,long=0,side=false}){
  const piece=build=>{const b=builder();build(b.part);const m=b.finish();m.visible=false;root.add(m);return m}
  const none=()=>{const o=new T.Object3D();o.visible=false;root.add(o);return o}
  const brass=0x8a6a3a,pale=0xb4b8aa,band=0xd9822b,bright=0x9aa3ab
  const eye=side?.1:.13
  // Four thin walls round the line of sight, `r` from it and `d` long.
  const hollow=(part,y,z,r,d,color)=>{for(const s of [-1,1]){part(s*r,y,z,.006,2*r+.006,d,color);part(0,y+s*r,z,2*r+.006,.006,d,color)}}
  return {
    // An open window: the crosshair is seen through it, so nothing crosses
    // its middle. `eye` is the height of that middle over the weapon.
    eye,
    holo:piece(part=>{
      const z=side?-.13:.024
      part(0,eye-.042,z,.074,.016,.1,rubber)
      for(const s of [-1,1])part(.034*s,eye,z+.006,.008,.07,.06,rubber)
      part(0,eye+.039,z+.006,.076,.008,.06,rubber);part(0,eye-.055,z-.034,.05,.014,.04,steel)
    }),
    // A scope is a hollow tube between two rings, for the same reason.
    tube:side?none():piece(part=>{
      hollow(part,.125,-.03,.023,.3,rubber)
      for(const end of [-1,1])hollow(part,.125,-.03+end*.15,.029,.03,steel)
      part(0,.09,-.03,.03,.024,.08,rubber);part(.036,.135,-.03,.014,.02,.03,steel)
    }),
    shade:long?piece(part=>{hollow(part,.125,-.03-long/2-.07,.03,.11,rubber);part(0,.168,-.03,.03,.02,.05,steel)}):none(),
    angled:side?none():piece(part=>part(0,-.082,-.3,.05,.05,.15,rubber,.5)),
    stop:side?none():piece(part=>{part(0,-.066,-.34,.044,.05,.03,rubber);part(0,-.05,-.31,.04,.016,.05,steel)}),
    quick:mag?piece(part=>{part(0,mag[0],mag[1],mag[2]+.008,.026,mag[3]+.008,band);part(0,mag[0]-.02,mag[1]-.004,mag[2]*.5,.02,mag[3]*.6,rubber)}):none(),
    pad:butt?piece(part=>{part(0,-.004,butt+.018,.074,.104,.036,0x5a2f24,-.08);part(0,.05,butt-.06,.05,.018,.1,0x5a2f24)}):none(),
    lite:butt?piece(part=>{part(0,.056,butt-.07,.03,.016,.2,pale);part(0,-.05,butt-.07,.03,.016,.2,pale);part(0,.003,butt+.02,.036,.12,.016,pale)}):none(),
    comp:piece(part=>{
      part(0,.024,-reach-.04,.052,.046,.08,bright)
      for(const z of [-.018,.012])part(0,.05,-reach-.04+z,.03,.008,.012,rubber)
    }),
    choke:piece(part=>{part(0,.024,-reach-.03,.064,.064,.06,brass);part(0,.024,-reach-.064,.07,.07,.012,brass)})
  }
}
export function rifle(overhead=false,id='carbine'){
  const {part,finish}=builder(),spec=arsenal[id],kind=spec?.look||id,frame=spec?.tint??frames[kind]
  const bevel=(x,y,z,w,h,d,color,tilt=0)=>part(x,y,z,w,h,d,color,tilt,false,0,Math.min(w,h)*.18)
  const fitting=overhead?part:bevel
  if(kind==='pistol'){
    // A short slide over a raked grip, held where the rifle's receiver sits.
    const long=id==='revolver'?.05:id==='burst'?.03:0
    bevel(0,.03,-.16-long/2,.038,.05,.21+long,frame??steel)
    part(0,.004,-.13,.036,.03,.13,rubber)
    bevel(0,-.06,-.06,.036,.12,.055,rubber,-.22)
    part(0,.06,-.255-long,.012,.014,.012,ivory)
    // A cylinder, a long magazine or a built-in suppressor tells the sidearms apart.
    if(id==='revolver')part(0,.012,-.1,.056,.056,.07,steel)
    if(id==='burst')part(0,-.15,-.05,.03,.12,.045,steel,-.22)
    if(id==='hush')part(0,.03,-.34,.046,.046,.16,0x14181b)
    const root=finish()
    if(overhead)return {root}
    const optic=new T.Object3D(),grip=new T.Object3D()
    root.add(optic,grip)
    return {root,optic,grip,...muzzleParts(root,.265+long),...fittings(root,{reach:.265+long,mag:id==='revolver'?null:[-.128,-.047,.036,.055],side:true})}
  }
  bevel(0,0,0,.089,.115,.39,frame)
  // Original stylised handle and rounded-looking guard; shared by both
  // display meshes, so the operator has a visible place to hold it.
  fitting(0,-.104,.085,.049,.12,.065,rubber,.16)
  part(0,-.069,.018,.024,.022,.092,steel)
  part(0,-.103,-.021,.024,.055,.019,steel)
  part(0,-.132,.018,.024,.018,.088,steel)
  part(0,.056,-.07,.074,.019,.49,rubber)
  if(kind==='lmg')part(0,-.115,-.1,.14,.13,.16,0x39452f)
  else if(kind==='smg')part(0,-.12,-.12,.05,.23,.06,rubber,-.08)
  else if(kind!=='shotgun')part(0,-.085,-.12,.064,kind==='sniper'?.09:.16,.11,rubber,-.19)
  bevel(0,.005,-.31,.076,.082,.25,kind==='shotgun'?frames.shotgun:steel)
  if(kind==='smg')part(0,.024,-.47,.05,.05,.1,rubber)
  else{
    fitting(0,.024,-.52,.04,.04,.28,rubber)
    bevel(0,.015,-.67,.052,.052,.08,steel)
    if(id==='carbine')part(0,.015,-.695,.054,.054,.025,0xc16b38)
  }
  bevel(0,0,.27,.065,.085,.18,kind==='shotgun'||kind==='sniper'?frames.shotgun:rubber,-.08)
  // Longer barrels, a pump, glass and legs tell the weapons apart at a glance.
  const reach={shotgun:.12,dmr:.16,sniper:.34,lmg:.14}[kind]+(id==='bolt'?.08:0)
  if(reach)fitting(0,.024,-.7-reach/2,kind==='shotgun'?.05:.034,kind==='shotgun'?.05:.034,reach,steel)
  if(kind==='shotgun')part(0,-.03,-.5,.07,.055,.17,frames.shotgun)
  if(id==='auto12')part(0,-.13,-.12,.07,.09,.13,rubber)
  if(id==='battle')part(0,-.13,-.1,.06,.2,.09,rubber,-.12)
  if(kind==='dmr'||kind==='sniper'){
    const long=kind==='sniper'?.36:.26
    bevel(0,.125,-.03,.046,.046,long,rubber)
    for(const end of [-1,1])part(0,.125,-.03+end*long/2,.058,.058,.03,steel)
    part(0,.09,-.03,.03,.04,.08,rubber)
  }
  if(kind==='lmg'||kind==='sniper')for(const side of [-1,1])part(.05*side,-.1,-.6,.012,.2,.012,steel,.3*side)
  if(overhead){
    if(kind!=='dmr'&&kind!=='sniper'){
      for(const s of [-1,1])part(s*.025,.09,.024,.01,.052,.034,steel)
      part(0,.119,.024,.06,.009,.034,rubber)
    }
    part(0,-.039,-.225,.079,.03,.18,rubber)
    for(const s of [-1,1])part(s*.045,.013,.01,.005,.014,.27,steel)
    return {root:finish()}
  }
  part(0,-.039,-.225,.079,.03,.18,rubber)
  for(let i=0;i<6;i++)part(0,0,-.205-.032*i,.082,.092,.014,rubber)
  // Bevel strips, rail lugs and an open reflex housing. Keep all fixed
  // details in the receiver batch and the optional sight in one draw.
  for(const side of [-1,1]){
    part(.045*side,.026,.018,.006,.02,.31,steel)
    part(.048*side,.012,.11,.005,.009,.052,ivory)
  }
  for(let i=0;i<10;i++)part(0,.071,.161-i*.033,.062,.012,.017,steel)
  const root=finish(),sight=builder()
  sight.part(0,-.048,0,.092,.02,.113,rubber)
  for(const s of [-1,1]){
    sight.part(.042*s,0,0,.009,.082,.043,steel)
    sight.part(.042*s,0,.023,.01,.084,.008,rubber)
    sight.part(.042*s,0,.028,.006,.006,.003,ivory)
  }
  sight.part(0,.04,0,.093,.009,.046,rubber)
  sight.part(0,.045,0,.084,.003,.044,steel)
  const optic=sight.finish()
  optic.position.set(0,.13,.024);root.add(optic)
  const grip=new T.Mesh(new T.BoxGeometry(.05,.135,.068),new T.MeshStandardMaterial({color:0x111c26}))
  grip.position.set(0,-.1,-.29);root.add(grip)
  const muzzle=kind==='smg'?.52:.71+(reach||0),glassy=kind==='dmr'||kind==='sniper'
  // Where each weapon's magazine ends: height, depth, width and length.
  const mag=kind==='shotgun'?null:kind==='lmg'?[-.185,-.1,.14,.16]:kind==='smg'?[-.235,-.11,.05,.06]:id==='battle'?[-.23,-.085,.06,.09]:[kind==='sniper'?-.135:-.165,-.1,.064,.11]
  return {root,optic,grip,...muzzleParts(root,muzzle),...fittings(root,{reach:muzzle,mag,butt:.36,long:glassy?(kind==='sniper'?.36:.26):0})}
}
// One opaque instance draw for the overhead match rifles. The operator
// pool already selects visible grounded bodies; keep the same hand pose.
export function rifleBatch(capacity,kind='carbine'){
  const {root}=rifle(true,kind),mesh=new T.InstancedMesh(root.geometry,root.material,capacity)
  mesh.name='Match rifles';mesh.castShadow=mesh.receiveShadow=true
  mesh.frustumCulled=false;mesh.count=0;mesh.visible=false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  root.geometry.computeBoundingBox()
  // The closest side varies with the actual receiver (e.g. the wide
  // machine gun). Keep the same surface gap without a new mesh or draw.
  const offset=new T.Matrix4().makeTranslation(-root.geometry.boundingBox.min.x+.018,0,0),matrix=new T.Matrix4()
  return {mesh,begin(){mesh.count=0},add(anchor){
    if(mesh.count>=capacity)return
    anchor.updateWorldMatrix(true,false)
    mesh.setMatrixAt(mesh.count++,anchor.matrixWorld)
  },stow(anchor,strap=null){
    if(mesh.count>=capacity)return
    anchor.updateWorldMatrix(true,false)
    mesh.setMatrixAt(mesh.count++,matrix.multiplyMatrices(anchor.matrixWorld,offset))
    strap?.add(matrix)
  },end(){
    mesh.visible=mesh.count>0
    if(mesh.count)mesh.instanceMatrix.needsUpdate=true
  },dispose(){mesh.dispose();mesh.geometry.dispose();mesh.material.dispose()}}
}
// A shared pair of woven retention loops connects the stowed receiver to
// the back surface. Never rendered on the weapon in the hands. The inward
// ends sit inside the pack/vest while the outside band crosses the receiver.
export function slingBatch(capacity){
  const {part,finish}=builder(),webbing=0x776b4d
  for(const z of [.125,-.125]){
    for(const y of [-.065,.069])part(-.046,y,z,.204,.014,.038,webbing)
    part(.056,.002,z,.014,.144,.038,webbing)
  }
  const {geometry,material}=finish(),mesh=new T.InstancedMesh(geometry,material,capacity)
  mesh.name='Match sling loops';mesh.castShadow=mesh.receiveShadow=true
  mesh.frustumCulled=false;mesh.count=0;mesh.visible=false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return {mesh,begin(){mesh.count=0},add(matrix){
    if(mesh.count<capacity)mesh.setMatrixAt(mesh.count++,matrix)
  },end(){mesh.visible=mesh.count>0;if(mesh.count)mesh.instanceMatrix.needsUpdate=true},
  dispose(){mesh.dispose();geometry.dispose();material.dispose()}}
}
// Reuse the reserved tracer buffers and transfer only the live vertices.
export function drawTrails(mesh,count){
  mesh.visible=count>0
  const geometry=mesh.geometry
  geometry.setDrawRange(0,count)
  if(!count)return
  for(const key in geometry.attributes){
    const attribute=geometry.attributes[key]
    attribute.clearUpdateRanges()
    attribute.addUpdateRange(0,count*attribute.itemSize)
    attribute.needsUpdate=true
  }
}
// A buy station: counter, posts, striped awning and a lit sign.
export function kiosk(){
  const {part,finish}=builder()
  part(0,.5,0,2.2,1,1,0x6a4a33)
  part(0,1.03,0,2.36,.07,1.14,ivory)
  for(const s of [-1,1])for(const t of [-1,1])part(s*1.05,1.25,t*.46,.08,2.5,.08,steel)
  part(0,-.039,-.225,.079,.03,.18,rubber)
  for(let i=0;i<6;i++)part(-1+i*.4,2.55,0,.4,.08,1.5,i%2?0x2f8f55:ivory)
  part(0,2.25,.72,1.5,.36,.05,0x2f8f55)
  part(0,.5,-.58,1.6,.8,.1,0x39452f)
  return finish()
}
// A petrol station: a flat canopy on two posts over an island with two
// pumps, and a price sign at one end. The canopy runs along local z.
export function forecourt(){
  const {part,finish}=builder(),roof=0xf4efe2,band=0xd9472b,body=0xe9e2cf
  // The slab is sunk into the ground so that a slope does not undercut it.
  part(0,-.32,0,5.2,.8,11,0x8d8f8c)
  part(0,.16,0,1.1,.16,6.4,0xb9b6ab)
  part(0,4.1,0,5.6,.34,11.4,roof)
  part(0,4.1,0,5.66,.16,11.46,band)
  part(0,3.9,0,4.6,.06,10.4,ivory)
  for(const z of [-2.6,2.6]){
    part(0,2.1,z,.28,3.8,.28,steel)
    part(0,.5,z,.5,.6,.5,band)
  }
  for(const z of [-1.1,1.1]){
    part(0,.95,z,.62,1.5,.46,body)
    part(0,1.78,z,.66,.16,.5,band)
    for(const s of [-1,1]){
      part(s*.32,1.32,z,.02,.34,.3,glass)
      part(s*.34,.86,z,.05,.5,.05,rubber)
      part(s*.36,.62,z+.12,.05,.05,.28,rubber)
    }
  }
  // The sign: a post with a lit board above head height.
  part(2.1,2.2,-5.2,.16,4.4,.16,steel)
  part(2.1,4.9,-5.2,1.5,1.1,.2,band)
  part(2.1,4.9,-5.2,1.3,.5,.24,ivory)
  part(2.1,3.9,-5.2,1.5,.7,.2,0x27343d)
  return finish()
}
export function supply(){
  const {part,finish}=builder()
  part(0,.24,0,.86,.48,.64,0x2f5148)
  part(0,.43,0,.91,.11,.69,0xffad37)
  for(const s of [-1,1])part(s*.3,.25,0,.08,.5,.71,rubber)
  part(0,.22,.33,.35,.19,.03,ivory)
  part(0,.22,.35,.13,.05,.01,0xbc3e33)
  part(0,.22,.35,.05,.13,.01,0xbc3e33)
  return finish()
}
