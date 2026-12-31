import * as T from 'three/webgpu'
import {materialAO,texture,vertexColor,uniform,uv,vec2,vec3,mix,fwidth,cameraPosition,positionWorld,normalWorld,float,Fn,If} from 'three/tsl'
import {groundWetExposure} from './land.js'

// The seed and periodic noise parameters replace downloaded textures.
// Store one byte of height and pack albedo + roughness in two channels.
function tile(data,n,format){
  const tex=new T.DataTexture(data,n,n,format)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.generateMipmaps=true
  tex.needsUpdate=true
  return tex
}
export function aggregate(n=1024,heightOnly=false){
  const packed=heightOnly?null:new Uint8Array(n*n*2),height=new Uint8Array(n*n)
  let seed=2106
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const noise=new Float32Array(n*n)
  const first=new Int32Array(n),next=new Int32Array(n),weight=new Float64Array(n)
  for(let size=4;size<=n;size*=2){
    // The finest octave lands exactly on texels. Round the seeded
    // samples as the Float32 grid would before adding them in place.
    if(size===n){
      for(let i=0;i<noise.length;i++)noise[i]+=Math.fround(random())-.5
      break
    }
    const grid=new Float32Array(size*size)
    for(let i=0;i<grid.length;i++)grid[i]=random()
    // Each octave samples the same wrapped coordinates on both axes.
    for(let i=0;i<n;i++){
      const u=i*size/n,x=Math.floor(u)
      first[i]=x;next[i]=x+1===size?0:x+1;weight[i]=u-x
    }
    for(let row=0;row<n;row++){
      const top=first[row]*size,bottom=next[row]*size,b=weight[row],offset=row*n
      for(let col=0;col<n;col++){
        const x=first[col],right=next[col],a=weight[col]
        const upper=grid[top+x]*(1-a)+grid[top+right]*a
        const lower=grid[bottom+x]*(1-a)+grid[bottom+right]*a
        noise[offset+col]+=upper*(1-b)+lower*b-.5
      }
    }
  }
  for(let i=0;i<noise.length;i++){
    const v=T.MathUtils.clamp(noise[i]*.24+.5,0,1)
    if(packed){
      packed[i*2]=95+159*v
      packed[i*2+1]=245-90*v
    }
    height[i]=v*185+random()*70
  }
  return {packed:packed&&tile(packed,n,T.RGFormat),bump:tile(height,n,T.RedFormat)}
}

// Bake ambient exposure from the height and distance of local occluders.
// Row 0 corresponds to +Z on the upper face of BoxGeometry.
export function exposure(boxes,n=512){
  const data=new Uint8Array(n*n).fill(255)
  const columns=new Float64Array(n),footprint=new Float64Array(n)
  for(const [x,y,z,w,h,d] of boxes){
    if(y+h/2<=0||y-h/2>.05)continue
    const radius=Math.min(2,h)
    const cx=(x/36+.5)*n,cy=(.5-z/44)*n
    const rx=(w/2+radius)*n/36,ry=(d/2+radius)*n/44
    const left=Math.max(0,Math.floor(cx-rx)),right=Math.min(n,cx+rx)
    const top=Math.max(0,Math.floor(cy-ry)),bottom=Math.min(n,cy+ry)
    if(left>=right||top>=bottom)continue
    // Straight edges reuse a one-axis falloff. Corners still use both.
    const shadeAt=distance=>1-.83*Math.max(0,1-distance/radius)**3
    for(let i=left;i<right;i++){
      const dx=Math.max(0,Math.abs(i+.5-cx)*36/n-w/2)
      columns[i]=dx
      footprint[i]=shadeAt(Math.hypot(dx,0))
    }
    for(let j=top;j<bottom;j++){
      const row=j*n,dz=Math.max(0,Math.abs(j+.5-cy)*44/n-d/2)
      if(!dz){
        for(let i=left;i<right;i++)data[row+i]*=footprint[i]
        continue
      }
      const middle=shadeAt(Math.hypot(0,dz))
      for(let i=left;i<right;i++){
        const dx=columns[i]
        data[row+i]*=dx?shadeAt(Math.hypot(dx,dz)):middle
      }
    }
  }
  return tile(data,n,T.RedFormat)
}
// One deck-space mask for the recessed amber guide lights. The two rows
// share positions with the lenses in world.js. No extra shadow passes.
export const beacons=Array.from({length:26},(_,i)=>[i<13?-2.15:2.15,(i%13-6)*3])
export function guideLight(n=128){
  const data=new Uint8Array(n*n)
  for(const [x,z] of beacons){
    const cx=(x/36+.5)*n,cy=(.5-z/44)*n
    for(let y=Math.max(0,Math.floor(cy-n/22));y<Math.min(n,cy+n/22);y++)
      for(let i=Math.max(0,Math.floor(cx-n/18));i<Math.min(n,cx+n/18);i++){
        const d2=((i+.5-cx)*36/n)**2+((y+.5-cy)*44/n)**2
        const falloff=Math.max(0,1-d2/4)**2/(1+2*d2)
        data[y*n+i]=Math.min(255,data[y*n+i]+Math.round(255*falloff))
      }
  }
  const tex=tile(data,n,T.RedFormat)
  tex.wrapS=tex.wrapT=T.ClampToEdgeWrapping
  return tex
}
// Integrate a narrow strip over the projected pixel width. Subpixel
// expansion joints and lane paint should fade, not blink as the camera pans.
function deckColor(grain){
  const metres=uv(1).sub(.5).mul(vec2(36,44))
  const width=fwidth(metres).max(.0001)
  const strip=(offset,pixel,half)=>{
    const r=pixel.mul(.5)
    return offset.add(r).min(half).sub(offset.sub(r).max(-half)).div(pixel).clamp()
  }
  const cell=metres.div(4).add(.5).fract().sub(.5).mul(4)
  const seams=strip(cell.x,width.x,.012).max(strip(cell.y,width.y,.012))
  const slab=vertexColor().rgb.mul(grain).mul(seams.mul(.72).oneMinus())
  const lane=strip(metres.x.abs().sub(2.4),width.x,.04).mul(strip(metres.y,width.y,19.5))
  return mix(slab,vec3(1,.70,.27).mul(grain.mul(.38).add(.62)),lane)
}
// Two sole positions drive soft occlusion on the deck shader, including
// on Low with directional shadows disabled. Height fades it on takeoff.
function bootContact(){
  const enabled=uniform(0)
  const feet=[-1,1].map(side=>({name:'boot'+side,point:uniform(new T.Vector3(0,-10,0))}))
  function shade({point}){
    const delta=positionWorld.sub(point)
    const r=delta.mul(vec3(2.7,4,2.7))
    return r.dot(r).oneMinus().clamp().pow(2).mul(.72)
  }
  const contact=()=>shade(feet[0]).max(shade(feet[1]))
  // In first person or with ambient occlusion off, skip both sole
  // calculations in the ground shader. The flag is uniform for the draw.
  const mask=Fn(()=>{
    const ao=float(1).toVar()
    If(enabled.greaterThan(0),()=>ao.assign(contact().oneMinus()))
    return ao
  })()
  const update=avatar=>{
    enabled.value=avatar?.rig.visible?1:0
    if(!enabled.value)return
    for(const {point,name} of feet){
      const v=point.value
      const bone=avatar.model.skeleton.getBoneByName(name)
      bone.localToWorld(v.set(0,-.093,-.055))
    }
  }
  update.bindGround=mat=>{mat.aoNode=mat.aoMap?materialAO.mul(mask):mask}
  update.bindScenery=mat=>{
    // The same soles can darken a tread or landing without marking risers.
    mat.aoNode=Fn(()=>{
      const ao=float(1).toVar()
      If(enabled.greaterThan(0).and(normalWorld.y.greaterThan(.5)),()=>ao.assign(contact().oneMinus()))
      return ao
    })()
  }
  return update
}

const districtContacts=new WeakMap()
export function districtContact(dusk){
  if(!districtContacts.has(dusk))districtContacts.set(dusk,bootContact())
  return districtContacts.get(dusk)
}

// Shared by every streamed tile. Both periods divide a 256 m origin
// shift, keeping the grain and wet patches fixed across recentering.
export function streetSurface(roof){
  const {bump}=aggregate(256,true)
  // Keep sideways grain visible when long, thin pixel footprints cross a
  // street or shoreline at a shallow angle. Retain the same R8 mip chain.
  bump.anisotropy=4
  const wet=roof.wet=uniform(0),contact=roof.contact=roof.dusk?districtContact(roof.dusk):bootContact()
  const fine=texture(bump,positionWorld.xz.div(8)).r
  const broad=texture(bump,positionWorld.zx.div(32)).r
  const depressions=broad.mul(.68).add(fine.mul(.32)).smoothstep(.35,.66)
  const grazing=cameraPosition.sub(positionWorld).normalize().y.abs().oneMinus()
  // Puddles reflect less skylight after dark. Keep a dim reflection and
  // leave the pavement's separate amber guide lights at their full strength.
  const skyLight=roof.dusk?.mul(.75).oneMinus()??1
  roof.shade=mat=>{
    const exposure=groundWetExposure.get(mat)
    const rain=exposure?wet.mul(exposure):wet
    const pools=depressions.mul(rain)
    const variation=fine.sub(.5).mul(.42).add(1).mul(pools.mul(.37).oneMinus())
    const rough=fine.mul(.18).add(.82).mul(rain.mul(.4).oneMinus()).mul(pools.mul(.78).oneMinus())
    const sheen=vec3(.14,.2,.27).mul(pools).mul(grazing.pow(3)).mul(skyLight)
    contact.bindGround(mat)
    mat.colorNode=(mat.colorNode||texture(mat.map).rgb).mul(variation)
    mat.roughnessNode=rough
    mat.emissiveNode=mat.emissiveNode?mat.emissiveNode.add(sheen):sheen
  }
  if(roof.mat?.map)roof.shade(roof.mat)
  for(const mat of roof.routeMats||[])roof.shade(mat)
  for(const mat of roof.grounds||[])roof.shade(mat)
  return bump
}
export function finishRoof(geometry,solids){
  const {packed,bump}=aggregate()
  const ao=exposure(solids)
  ao.wrapS=ao.wrapT=T.ClampToEdgeWrapping
  ao.channel=1
  geometry.setAttribute('uv1',geometry.attributes.uv.clone())
  for(const tex of [packed,bump])tex.repeat.set(9,11)
  const mat=new T.MeshStandardNodeMaterial({bumpMap:bump,bumpScale:.025,roughnessMap:packed,aoMap:ao})
  const wet=uniform(0)
  const grain=texture(packed)
  // Sample the same aggregate across several slabs so water collects
  // unevenly instead of repeating every four metres.
  const basin=texture(packed,uv(1).mul(vec2(1.45,1.85)).add(vec2(.27,.63))).r
  const pools=mix(grain.r,basin,.68).smoothstep(.57,.76).oneMinus()
  const puddles=pools.mul(wet)
  // Preserve fine grain on dry concrete under broader weathering stains.
  const albedo=grain.r.mul(basin.mul(.86).add(.414))
  mat.colorNode=deckColor(albedo).mul(puddles.mul(.48).oneMinus())
  mat.roughnessNode=grain.g.mul(puddles.mul(.85).oneMinus()).mul(wet.mul(.4).oneMinus()).max(.08)
  const guides=guideLight(),night=uniform(0)
  const spill=texture(guides,uv(1)).r.mul(night).mul(grain.r).mul(wet.mul(.4).add(1))
  // A grazing sky sheen on shallow water, fading with daylight.
  const grazing=cameraPosition.sub(positionWorld).normalize().y.abs().oneMinus()
  const sheen=grazing.pow(3).mul(puddles).mul(night.mul(.94).oneMinus())
  mat.emissiveNode=vec3(.37,.135,.024).mul(spill).add(vec3(.14,.22,.31).mul(sheen))
  const contact=bootContact()
  contact.bindGround(mat)
  return {mat,packed,bump,ao,wet,solids,guides,night,contact}
}
