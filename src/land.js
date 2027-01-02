import {carriageway} from './road.js'
import * as T from 'three/webgpu'
import {uv,vec2,vec3} from 'three/tsl'
const size=512
const segments=32,tileStride=segments+1,gridStride=4*segments+1
const normalFaces=new Uint32Array(segments*segments*6)
const reverseFaces=new Uint32Array(normalFaces.length)
for(let row=0,offset=0;row<segments;row++)for(let col=0;col<segments;col++){
  const k=row*tileStride+col
  normalFaces.set([k,k+tileStride,k+1,k+tileStride,k+tileStride+1,k+1],offset)
  reverseFaces.set([k,k+1,k+tileStride,k+tileStride,k+1,k+tileStride+1],offset)
  offset+=6
}
export const tileFaces=(reverse=false)=>(reverse?reverseFaces:normalFaces).slice()
export function terrainNormal(out,k,x,z){
  const inv=1/Math.sqrt(x*x+64+z*z)
  out[k]=x*inv;out[k+1]=8*inv;out[k+2]=z*inv
}
export function tiles(ground,shading){
  // All sixteen tiles share the same lattice, including the seam vertices.
  const heights=new Float32Array(gridStride*gridStride)
  for(let row=0;row<gridStride;row++)for(let col=0;col<gridStride;col++)
    heights[row*gridStride+col]=ground(col*4-256,row*4-256)
  // One extra sample beyond each edge makes the 4 m gradient identical
  // on every mesh that covers this lattice, including the countryside.
  const padded=gridStride+2
  const field=shading&&new Float32Array(padded*padded)
  if(field)for(let row=0;row<padded;row++)for(let col=0;col<padded;col++)
    field[row*padded+col]=shading((col-1)*4-256,(row-1)*4-256)
  const parts=[]
  for(let j=0;j<4;j++)for(let i=0;i<4;i++){
    const vertices=new Float32Array(tileStride*tileStride*3),uv=new Float32Array(tileStride*tileStride*2)
    const normals=field&&(()=>{
      const out=new Float32Array(vertices.length)
      for(let row=0,k=0;row<tileStride;row++)for(let col=0;col<tileStride;col++,k+=3){
        const m=(j*segments+row+1)*padded+i*segments+col+1
        terrainNormal(out,k,field[m-1]-field[m+1],field[m-padded]-field[m+padded])
      }
      return out
    })
    for(let row=0;row<tileStride;row++){
      const gz=j*segments+row,z=gz*4-256
      for(let col=0;col<tileStride;col++){
        const gx=i*segments+col,k=row*tileStride+col
        vertices[k*3]=gx*4-256
        vertices[k*3+1]=heights[gz*gridStride+gx]
        vertices[k*3+2]=z
        uv[k*2]=gx*4/size
        uv[k*2+1]=1-gz*4/size
      }
    }
    parts.push({vertices,uv,indices:tileFaces(),normals})
  }
  return parts
}
// Snow lies on the connected maps above about 1,800 m, its edge wandering
// sixty metres up and down the slopes. No town square reaches that high.
export const snowLine=1800
export const snowy=(x,z,h)=>h>snowLine+60*Math.sin(x*.011+Math.cos(z*.013))
export function terrainTint(x,z,h){
  // Shaded hollows keep the snow a little blue.
  if(snowy(x,z,h))return Math.sin(x*.09-z*.07)+Math.sin(h*.21)>1.1?0xd3dbe6:0xe4e9ef
  const t=Math.max(0,Math.min(1,h/900))
  const patch=Math.sin(x*.042+Math.cos(z*.055))+Math.cos(z*.031+x*.019)+Math.sin(h*.32)
  const green=Math.max(0,Math.min(1,(patch+.6)*.48))
  const k=4*Math.sin(x*.13-z*.15)+Math.max(0,1-h/8)*22
  return h<-.43?0xc4e1d8:h<-.04?0xab906d:h<.4?(patch>.2?0xc4ab80:0xb69b72):
    Math.round(187-46*t-34*green+k)<<16|Math.round(169-26*t-10*green+k)<<8|Math.round(137-46*t-30*green+k)
}
function blendBorder(g,tint){
  // Keep town centres distinct and meet the shared countryside palette at
  // the outer edge. Paint roads and detail over this transparent strip.
  const canvas=document.createElement('canvas'),span=64
  canvas.width=canvas.height=span+1
  const ctx=canvas.getContext('2d'),image=ctx.createImageData(span+1,span+1)
  const {data}=image
  for(let row=0,k=0;row<=span;row++)for(let col=0;col<=span;col++,k+=4){
    const x=col*8-256,z=row*8-256,d=Math.max(Math.abs(x),Math.abs(z))
    if(d<=224)continue
    const color=tint(x,z),t=(d-224)/32
    data[k]=color>>16;data[k+1]=color>>8&255;data[k+2]=color&255;data[k+3]=Math.round(255*t*t*(3-2*t))
  }
  ctx.putImageData(image,0,0)
  g.drawImage(canvas,.5,.5,span,span,-256,-256,size,size)
}
export function paintConnectedRoads(g,data,ids){
  const roads=Array.from(ids,data.segment)
  g.lineCap='round'
  g.setLineDash([])
  // Lay every verge first so crossings stay open. Markings use the
  // same texture and therefore add no scene meshes or draw calls.
  for(let pass=0;pass<2;pass++)for(const {a,b,type,width} of roads){
    g.lineWidth=pass?width:width+2
    g.strokeStyle=pass?(type===8?'#a69780':'#353a3d'):'#d5c6af'
    g.beginPath();g.moveTo(a.x,a.z);g.lineTo(b.x,b.z);g.stroke()
  }
  // A sub-texel stroke vanishes unevenly on the 2 px/m countryside
  // raster. Give the edge guides and arterial paint a wider footprint
  // while keeping their actual world-space phase and alignment.
  g.strokeStyle='#a39f92';g.lineWidth=.30
  g.beginPath()
  for(const {a,b,type,width} of roads)if(type<=2){
    const x=b.x-a.x,z=b.z-a.z,k=(width/2-.65)/(Math.hypot(x,z)||1)
    g.moveTo(a.x-z*k,a.z+x*k);g.lineTo(b.x-z*k,b.z+x*k)
    g.moveTo(a.x+z*k,a.z-x*k);g.lineTo(b.x+z*k,b.z-x*k)
  }
  g.stroke()
  g.lineCap='butt';g.strokeStyle='#ffdd97';g.setLineDash([3,4])
  for(let k=0;k<roads.length;k++){
    const {a,b,type}=roads[k]
    if(type>4)continue
    // Major roads get the broader, high-visibility center paint;
    // secondary streets retain the narrower original marking.
    g.lineWidth=type<=2?.46:.32
    g.lineDashOffset=data.dashOffset(ids[k])
    g.beginPath();g.moveTo(a.x,a.z);g.lineTo(b.x,b.z);g.stroke()
  }
  g.lineDashOffset=0
  g.setLineDash([])
}
export function mapCanvas(site,n=1536,atlas=false,pin=true){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=n
  const g=canvas.getContext('2d')
  g.scale(n/size,n/size);g.translate(256,256)
  const {place,origin,ground,segments}=site
  g.fillStyle=atlas?'#233d42':({ridge:'#86865a',valley:'#af975d',port:'#938e83'}[place.style]||'#b0a28c')
  g.fillRect(-256,-256,size,size)
  if(atlas){
    for(let x=-256;x<256;x+=4)for(let z=-256;z<256;z+=4){
      const h=ground(x,z),s=ground(x+6,z+6)-h
      g.fillStyle='hsl(179 22% '+Math.min(55,Math.max(10,24+h*.13+s*3))+'%)'
      g.fillRect(x,z,4.25,4.25)
    }
  }else{
    if(site.borderTint)blendBorder(g,site.borderTint)
    let seed=73
    const rand=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296)
    for(let i=0;i<50000;i++){
      g.fillStyle=i%2?'#fff4d51a':'#32150512'
      g.fillRect(rand()*512-256,rand()*512-256,rand()*2,.6)
    }
    g.fillStyle='#ccbca8';g.fillRect(-8,-11,16,24)
    g.fillStyle='#a79d8c'
    for(let i=-8;i<9;i++)g.fillRect(i,3,.075,10)
  }
  if(site.paintRoads&&!atlas){
    g.save()
    site.paintRoads(g)
    g.restore()
  }
  g.translate(-origin.x,-origin.z)
  g.lineCap='round'
  if(!site.paintRoads||atlas){
    for(let pass=0;pass<3;pass++)for(const {a,b,width,type,grade} of segments){
      if(grade<0&&!atlas||pass===2&&type>4)continue
      g.lineWidth=[width+2,width,.21][pass]
      g.strokeStyle=atlas?(type<3?'#f9b76b':'#cdddda'):['#d5c6af',type===8?'#a69780':'#323639','#ffdd97'][pass]
      g.setLineDash(grade<0?[2,4]:pass===2?[3,4]:[])
      g.beginPath();g.moveTo(a.x,a.z);g.lineTo(b.x,b.z);g.stroke()
    }
  }
  if(site.link){
    g.save();g.translate(origin.x,origin.z)
    if(!atlas){
      g.setLineDash([])
      for(const [width,color] of [[9,'#c7b79a'],[7.6,'#515359'],[6.9,'#e9ded0'],[6.6,'#41464a']]){
        g.strokeStyle=color;g.lineWidth=width
        g.beginPath();g.moveTo(0,17);g.lineTo(0,36);g.lineTo(site.link*256,36);g.stroke()
      }
    }
    g.strokeStyle=atlas?'#ff762c':'#ff9c3a'
    g.lineWidth=atlas?4:.45;g.setLineDash(atlas?[]:[3,2])
    g.beginPath();g.moveTo(0,17);g.lineTo(0,36);g.lineTo(site.link*256,36);g.stroke()
    g.restore()
  }
  if(atlas){
    g.translate(origin.x,origin.z);g.setLineDash([])
    g.fillStyle='#ff662e';g.beginPath();g.arc(0,8,10,0,Math.PI*2);g.fill()
    g.fillStyle='white'
    if(pin){g.beginPath();g.arc(0,8,4,0,7);g.fill()}
    for(const m of site.landmarks)g.fillRect(m.x-origin.x-6,m.z-origin.z-6,12,12)
  }
  return canvas
}
export const groundWetExposure=new WeakMap()
export function terrainColorTexture(canvas,connected=false){
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  // Connected arterials are often viewed at grazing angles in vehicles.
  // Keep the same sampler for town and countryside, including recycled
  // tiles (WebGPU creates the sampler when it first allocates the map).
  // More along-road detail, without another map or render pass.
  map.anisotropy=connected?8:4
  return map
}
export function land(scene,site,geometry,dusk){
  const map=terrainColorTexture(mapCanvas(site),!!site.paintRoads)
  const mat=new T.MeshStandardNodeMaterial({map,roughness:.96})
  // Local map coordinates keep the two storefront pools aligned even
  // when a district is translated to the opposite end of the route.
  const local=uv().sub(.5).mul(vec2(size,-size))
  // Ease rain in just outside the shop walls. The terrain under the
  // shop doubles as its floor, so use UVs to follow the building on travel.
  groundWetExposure.set(mat,local.x.abs().sub(5.8)
    .max(local.y.sub(2.84)).max(local.y.negate().sub(8.8)).smoothstep(0,.24))
  const offset=vec2(local.x.abs().sub(5.65),local.y.sub(7))
  const falloff=offset.dot(offset).div(21).oneMinus().clamp()
  mat.emissiveNode=vec3(.29,.14,.036).mul(falloff.mul(falloff)).mul(dusk)
  if(site.link)carriageway(mat,site.link,dusk)
  for(const entry of geometry){
    const {vertices,indices,uv,normals}=entry
    const mesh=new T.BufferGeometry()
    mesh.setAttribute('position',new T.BufferAttribute(vertices,3))
    mesh.setAttribute('uv',new T.BufferAttribute(uv,2))
    mesh.setIndex(new T.BufferAttribute(indices,1))
    mesh.setAttribute('normal',new T.BufferAttribute(normals(),3))
    const tile=new T.Mesh(mesh,mat)
    entry.mesh=tile;tile.receiveShadow=true;scene.add(tile)
  }
  return mat
}

// Single-channel ground masks use the same UVs as the terrain colour maps.
export function groundExposureTexture(width){
  const map=new T.DataTexture(new Uint8Array(width*width),width,width,T.RedFormat)
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  return map
}

export function bakeGroundExposure(map,solids,ground,west,south,metres){
  const {data:values,width,height}=map.image
  const step=metres/width
  values.fill(255)
  const columns=new Float64Array(width)
  const footprint=new Uint8Array(width)
  for(const [x,y,z,w,h,d,,roof] of solids){
    if(roof)continue
    const floor=ground(x,z),rise=y+h/2-floor
    if(y-h/2>floor+.12||rise<=.08)continue
    const reach=Math.min(4.5,.8+Math.sqrt(rise))
    const strength=Math.min(.85,rise*.38)*Math.min(1,Math.max(w,d)/1.5)
    const cx=(x-west)/step,cy=(south-z)/step
    const rx=(w/2+reach)/step,ry=(d/2+reach)/step
    const left=Math.max(0,Math.floor(cx-rx)),right=Math.min(width,cx+rx)
    const top=Math.max(0,Math.floor(cy-ry)),bottom=Math.min(height,cy+ry)
    if(left>=right||top>=bottom)continue
    for(let i=left;i<right;i++){
      const dx=Math.max(0,Math.abs(i+.5-cx)*step-w/2)
      columns[i]=dx*dx
      const fall=Math.max(0,1-Math.sqrt(columns[i])/reach)
      footprint[i]=Math.round(255*(1-strength*fall*fall))
    }
    for(let j=top;j<bottom;j++){
      const dz=Math.max(0,Math.abs(j+.5-cy)*step-d/2)
      const row=j*width,depth=dz*dz
      // Rows through the footprint differ only along the two x edges.
      if(!dz){
        for(let i=left;i<right;i++)values[row+i]=Math.min(values[row+i],footprint[i])
        continue
      }
      for(let i=left;i<right;i++){
        const fall=Math.max(0,1-Math.sqrt(columns[i]+depth)/reach)
        const index=row+i
        values[index]=Math.min(values[index],Math.round(255*(1-strength*fall*fall)))
      }
    }
  }
  map.needsUpdate=true
  return map
}

export function districtExposure(solids,ground){
  return bakeGroundExposure(groundExposureTexture(size),solids,ground,-size/2,size/2,size)
}
