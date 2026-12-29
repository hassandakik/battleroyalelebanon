import * as T from 'three/webgpu'
import {texture,vec2,vec3,mix,dot,normalize} from 'three/tsl'

// Seamless, deterministic cloud density. Compute the octaves once, then
// advect two samples over the sky and its reflection using the same clock.
export function cloudField(n=256){
  let seed=517
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const values=new Float32Array(n*n)
  const first=new Int32Array(n),next=new Int32Array(n),fade=new Float64Array(n)
  let weight=1,total=0
  for(let size=4;size<=n;size*=2){
    total+=weight
    // At full resolution each texel has one sample. Keep the rounding
    // of the octave grid without writing and then reading it.
    if(size===n){
      for(let i=0;i<values.length;i++)values[i]+=weight*Math.fround(random())
      break
    }
    const grid=new Float32Array(size*size)
    for(let i=0;i<grid.length;i++)grid[i]=random()
    // The square tile uses identical sample coordinates on both axes.
    for(let i=0;i<n;i++){
      const u=i*size/n,x=Math.floor(u)
      first[i]=x;next[i]=(x+1)%size
      fade[i]=T.MathUtils.smoothstep(u-x,0,1)
    }
    for(let j=0;j<n;j++){
      const top=first[j]*size,bottom=next[j]*size,b=fade[j],row=j*n
      for(let i=0;i<n;i++){
        const x=first[i],right=next[i],a=fade[i]
        const low=grid[top+x]*(1-a)+grid[top+right]*a
        const high=grid[bottom+x]*(1-a)+grid[bottom+right]*a
        values[row+i]+=weight*((1-b)*low+b*high)
      }
    }
    weight*=.62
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
