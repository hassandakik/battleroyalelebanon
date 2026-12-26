import * as T from 'three/webgpu'
import {texture,vertexColor,uniform} from 'three/tsl'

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
  mat.colorNode=vertexColor().rgb.mul(grain.r).mul(puddles.mul(.48).oneMinus())
  mat.roughnessNode=grain.g.mul(puddles.mul(.85).oneMinus()).mul(wet.mul(.4).oneMinus()).max(.08)
  return {mat,packed,bump,ao,wet,solids}
}
