import * as T from 'three/webgpu'

// BC4 uses two endpoints and sixteen 3-bit interpolation indices per block.
export function bc4(source,width){
  const mips=[],block=new Uint8Array(16),indices=[0,2,3,4,5,6,7,1]
  for(let n=width;n>=1;n/=2){
    const data=new Uint8Array(8*Math.ceil(n/4)**2)
    let offset=0
    for(let y=0;y<n;y+=4)for(let x=0;x<n;x+=4){
      let lo=255,hi=0
      // Cache the 4×4 samples for both passes, extending the last two mips.
      for(let row=0;row<4;row++){
        const start=Math.min(n-1,y+row)*n
        for(let col=0;col<4;col++){
          const sample=source[start+Math.min(n-1,x+col)]
          block[row*4+col]=sample
          lo=Math.min(lo,sample);hi=Math.max(hi,sample)
        }
      }
      data[offset++]=hi;data[offset++]=lo
      const span=hi-lo||1
      for(let j=0;j<16;j+=8){
        let bits=0
        for(let i=0;i<8;i++){
          const q=((hi-block[i+j])*7+(span>>1))/span|0
          bits|=indices[q]<<(3*i)
        }
        for(let k=0;k<3;k++)data[offset++]=bits>>(8*k)
      }
    }
    mips.push({data,width:n,height:n})
    if(n===1)break
    const next=new Uint8Array(n*n/4)
    let i=0
    for(let row=0;row<n*n;row+=2*n)for(let p=row;p<row+n;p+=2){
      next[i++]=(source[p]+source[p+1]+source[p+n]+source[p+n+1]+2)>>2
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
