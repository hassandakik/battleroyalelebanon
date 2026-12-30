import * as T from 'three/webgpu'

// BC4 uses two endpoints and sixteen 3-bit interpolation indices per block.
export function bc4(source,width){
  const mips=[],block=new Uint8Array(16),indices=[0,2,3,4,5,6,7,1]
  // Rounding the reciprocal up preserves the original integer quotient. The
  // numerator is at most 1912, so the error is below 1/255, the smallest gap
  // between a non-integral quotient and the next integer.
  const inverse=new Uint32Array(256)
  for(let span=1;span<256;span++)inverse[span]=Math.ceil(1048576/span)
  for(let n=width;n>=1;n/=2){
    const data=new Uint8Array(8*Math.ceil(n/4)**2)
    const edge=n-1
    let offset=0
    for(let y=0;y<n;y+=4)for(let x=0;x<n;x+=4){
      let lo=255,hi=0
      // Cache the 4×4 samples for both passes, extending the last two mips.
      const a=Math.min(edge,x+1),b=Math.min(edge,x+2),c=Math.min(edge,x+3)
      for(let row=0,i=0;row<4;row++,i+=4){
        const start=Math.min(edge,y+row)*n
        const p=source[start+x],q=source[start+a],r=source[start+b],s=source[start+c]
        block[i]=p;block[i+1]=q;block[i+2]=r;block[i+3]=s
        lo=Math.min(lo,p,q,r,s);hi=Math.max(hi,p,q,r,s)
      }
      data[offset++]=hi;data[offset++]=lo
      const span=hi-lo||1,reciprocal=inverse[span],half=span>>1
      for(let j=0;j<16;j+=8){
        let bits=0
        for(let i=0;i<8;i++){
          const q=((hi-block[i+j])*7+half)*reciprocal>>>20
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
