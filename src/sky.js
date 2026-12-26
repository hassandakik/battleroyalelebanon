import * as T from 'three/webgpu'
import {texture,vec2,vec3,mix,dot,normalize} from 'three/tsl'

// Seamless, deterministic cloud density. Compute the octaves once, then
// advect two samples over the sky and its reflection using the same clock.
export function cloudField(n=256){
  let seed=517
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const values=new Float32Array(n*n)
  let weight=1,total=0
  for(let size=4;size<=n;size*=2){
    const grid=Float32Array.from({length:size*size},random)
    const value=(x,y)=>grid[(y%size)*size+x%size]
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const u=i*size/n,v=j*size/n,x=Math.floor(u),y=Math.floor(v)
      const a=T.MathUtils.smoothstep(u-x,0,1),b=T.MathUtils.smoothstep(v-y,0,1)
      const low=value(x,y)*(1-a)+value(x+1,y)*a
      const high=value(x,y+1)*(1-a)+value(x+1,y+1)*a
      values[j*n+i]+=weight*((1-b)*low+b*high)
    }
    total+=weight;weight*=.62
  }
  const map=new T.DataTexture(Uint8Array.from(values,x=>255*x/total),n,n,T.RedFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
  map.generateMipmaps=true;map.needsUpdate=true
  return map
}

export function atmosphere(time,storm,daylight,horizon){
  const noise=cloudField()
  const moon=normalize(vec3(.21,.4,-1))
  return (dir,base)=>{
    const h=dir.y.max(.025)
    const uv=dir.xz.div(h.add(.035)).mul(vec2(.058,.12))
    const wind=vec2(time.mul(.003),time.mul(.0007))
    const density=texture(noise,uv.add(wind)).r.mul(.73)
      .add(texture(noise,uv.mul(2.6).add(wind.mul(1.33))).r.mul(.27))
    const alpha=density.add(storm.mul(.22)).smoothstep(.51,.71)
      .mul(h.smoothstep(.025,.15)).mul(.79)
    const glow=dot(dir,moon).clamp()
    const night=glow.smoothstep(.99965,.9998).add(glow.pow(48).mul(.25))
      .mul(daylight.oneMinus()).mul(vec3(.65,.8,1))
    const clouds=horizon.mul(.62).add(density.pow(3).mul(daylight).mul(.97))
    return mix(base.add(night),clouds,alpha)
  }
}
