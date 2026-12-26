import * as T from 'three/webgpu'
import {texture,vertexColor,uniform,uv,vec2,vec3,mix,fwidth} from 'three/tsl'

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
export function aggregate(n=1024){
  const packed=new Uint8Array(n*n*2),height=new Uint8Array(n*n)
  let seed=2106
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const noise=new Float32Array(n*n)
  for(let size=4;size<=n;size*=2){
    const grid=Float32Array.from({length:size*size},random)
    const at=(x,y)=>grid[(y%size)*size+x%size]
    for(let i=0;i<noise.length;i++){
      const u=i%n*size/n,v=Math.floor(i/n)*size/n
      const x=Math.floor(u),y=Math.floor(v),a=u-x,b=v-y
      noise[i]+=((at(x,y)*(1-a)+at(x+1,y)*a)*(1-b)+(at(x,y+1)*(1-a)+at(x+1,y+1)*a)*b-.5)
    }
  }
  for(let i=0;i<noise.length;i++){
    const v=T.MathUtils.clamp(noise[i]*.24+.5,0,1)
    packed[i*2]=95+159*v
    packed[i*2+1]=245-90*v
    height[i]=v*185+random()*70
  }
  return {packed:tile(packed,n,T.RGFormat),bump:tile(height,n,T.RedFormat)}
}

// Bake ambient exposure from the height and distance of local occluders.
// Row 0 corresponds to +Z on the upper face of BoxGeometry.
export function exposure(boxes,n=512){
  const data=new Uint8Array(n*n).fill(255)
  for(const [x,y,z,w,h,d] of boxes){
    if(y+h/2<=0||y-h/2>.05)continue
    const radius=Math.min(2,h)
    const cx=(x/36+.5)*n,cy=(.5-z/44)*n
    const rx=(w/2+radius)*n/36,ry=(d/2+radius)*n/44
    for(let j=Math.max(0,Math.floor(cy-ry));j<Math.min(n,cy+ry);j++)
      for(let i=Math.max(0,Math.floor(cx-rx));i<Math.min(n,cx+rx);i++){
        const distance=Math.hypot(Math.max(0,Math.abs(i+.5-cx)*36/n-w/2),Math.max(0,Math.abs(j+.5-cy)*44/n-d/2))
        data[j*n+i]*=1-.83*Math.max(0,1-distance/radius)**3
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
  const puddles=grain.r.smoothstep(.35,.74).oneMinus().mul(wet)
  mat.colorNode=deckColor(grain.r).mul(puddles.mul(.48).oneMinus())
  mat.roughnessNode=grain.g.mul(puddles.mul(.85).oneMinus()).mul(wet.mul(.4).oneMinus()).max(.08)
  const guides=guideLight(),night=uniform(0)
  const spill=texture(guides,uv(1)).r.mul(night).mul(grain.r).mul(wet.mul(.4).add(1))
  mat.emissiveNode=vec3(.37,.135,.024).mul(spill)
  return {mat,packed,bump,ao,wet,solids,guides,night}
}
