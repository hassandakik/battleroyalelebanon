// Photo textures for the landmarks and the snow. Every textured piece is
// painted with a colour of its own and multiplied by twice the texel under
// it. Until the pack is in, on Low graphics and if it fails to load, that
// texel is half grey everywhere, so the piece shows its paint alone.
import * as T from 'three/webgpu'
import {attribute,texture,uv,positionWorld} from 'three/tsl'
import {decodeSkins,skinNames,spans,layerOf} from './skin-pack.js'
import {fromBase64} from './unpack.js'
import {districtContact} from './surfaces.js'

export {spans,layerOf}
const layers=skinNames.length
function sheet(data,size){
 const map=new T.DataArrayTexture(data,size,size,layers)
 map.colorSpace=T.SRGBColorSpace
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
 map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true
 return map
}
// sRGB 188 is one half in linear light.
const plain=sheet(new Uint8Array(4*layers).fill(188),1)
let photos=null,shown=false,calling
const nodes=[]
function sample(at,layer){
 const node=texture(plain,at).depth(layer)
 node.value=shown&&photos?photos:plain
 nodes.push(node)
 return node.rgb.mul(2)
}
// One material for every textured piece of a level: the layer rides on each
// vertex, rounded here because it arrives interpolated.
const works=new WeakMap()
export function skinwork(dusk){
 let mat=works.get(dusk)
 if(!mat){
   mat=new T.MeshStandardNodeMaterial({vertexColors:true,roughness:.9})
   districtContact(dusk).bindScenery(mat)
   mat.colorNode=sample(uv(),attribute('skin','float').add(.5))
   works.set(dusk,mat)
 }
 return mat
}
// The snow photo over the ground, repeating every four metres: a period
// that divides the 256 m steps by which a connected map moves its origin.
let snow
export const snowGrain=()=>snow??=sample(positionWorld.xz.div(spans[layerOf.snow]),layerOf.snow)
// Shows the photos, or the plain paint. Returns whether photos are showing.
export function wear(on){
 shown=!!on
 const map=shown&&photos?photos:plain
 for(const node of nodes)node.value=map
 return map!==plain
}
export const skinned=()=>!!photos
// Every picture drawn to the largest size in the pack, one layer each.
export async function sheets(skins,draw){
 if(skins.length!==layers||skins.some((s,i)=>s.name!==skinNames[i]))throw Error('Invalid texture pack')
 const size=Math.max(...skins.map(s=>s.size)),data=new Uint8Array(size*size*4*layers)
 for(const [i,s] of skins.entries())data.set(await draw(s,size),i*size*size*4)
 return {data,size}
}
async function pixels(s,size){
 const image=await createImageBitmap(new Blob([s.picture],{type:'image/webp'}),{colorSpaceConversion:'none'})
 if(image.width!==s.size||image.height!==s.size)throw Error('Invalid texture pack')
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=size
 const g=canvas.getContext('2d',{willReadFrequently:true})
 g.drawImage(image,0,0,size,size)
 image.close()
 return g.getImageData(0,0,size,size).data
}
// Fetches the pack once, after the first screen, the way the realistic
// characters are fetched. Resolves to whether it is in; never throws.
export function fetchSkins(){
 return calling??=(async()=>{
   try{
     const inside=document.getElementById('skins')
     if(!inside&&location.protocol==='file:')return false
     let bytes
     if(inside)bytes=fromBase64(inside.textContent.replace(/\s+/g,''))
     else{
       const answer=await fetch('skins.bin')
       if(!answer.ok)return false
       bytes=new Uint8Array(await answer.arrayBuffer())
     }
     const {data,size}=await sheets(decodeSkins(bytes),pixels)
     photos=sheet(data,size)
   }catch{photos=null}
   return !!photos
 })()
}
