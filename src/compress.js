import * as T from 'three/webgpu'

// BC4 uses two endpoints and sixteen 3-bit interpolation indices per block.
export function bc4(source,width){
  const mips=[]
  for(let n=width;n>=1;n/=2){
    const data=new Uint8Array(8*Math.ceil(n/4)**2)
    let offset=0
    for(let y=0;y<n;y+=4)for(let x=0;x<n;x+=4){
      let lo=255,hi=0
      const index=i=>Math.min(n-1,y+(i>>2))*n+Math.min(n-1,x+(i&3))
      for(let i=0;i<16;i++){
        const sample=source[index(i)]
        lo=Math.min(lo,sample);hi=Math.max(hi,sample)
      }
      data[offset++]=hi;data[offset++]=lo
      for(let j=0;j<16;j+=8){
        let bits=0
        for(let i=0;i<8;i++){
          const q=Math.round((hi-source[index(i+j)])*7/(hi-lo||1))
          bits|=(q===0?0:q===7?1:q+1)<<(3*i)
        }
        for(let k=0;k<3;k++)data[offset++]=bits>>(8*k)
      }
    }
    mips.push({data,width:n,height:n})
    if(n===1)break
    const next=new Uint8Array(n*n/4)
    for(let i=0;i<next.length;i++){
      const p=Math.floor(i/(n/2))*2*n+i%(n/2)*2
      next[i]=(source[p]+source[p+1]+source[p+n]+source[p+n+1]+2)>>2
    }
    source=next
  }
  return mips
}
export function compressHeight(roof){
  const {width,data}=roof.bump.image
  const tex=new T.CompressedTexture(bc4(data,width),width,width,T.RED_RGTC1_Format)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.repeat.copy(roof.bump.repeat)
  tex.needsUpdate=true
  roof.bump.dispose()
  roof.mat.bumpMap=roof.bump=tex
}
