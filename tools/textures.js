// Rebuilds public/skins.bin, the photo textures of the landmarks and the
// snow, from a fixed list of Poly Haven textures (https://polyhaven.com, CC0).
//   node tools/textures.js <folder for the downloads> [output]
// Each colour map is fetched once as the 1k JPEG, checked against the MD5
// recorded here, box-filtered in linear light to its size in the pack, and
// divided by twice its own mean colour, so that a texel of the pack times two
// times the mean gives the photo back. The game multiplies by the colour a
// piece is painted with; where that is the mean recorded here the photo
// comes back as it was taken. WebP is encoded through a headless Chromium
// canvas, the way tools/cast.js encodes its pictures.
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {encodeSkins} from '../src/skin-pack.js'

// name in the game, Poly Haven asset id, author, pixels a side in the pack,
// WebP quality, the side of one repeat on a wall in metres, MD5 of the source.
export const sources=[
 {name:'blocks',id:'sandstone_blocks_05',author:'Rob Tuytel',size:512,quality:.62,metres:3,md5:'2c3651fdf1071d7b60d82f0e86953968'},
 {name:'ashlar',id:'sandstone_blocks_08',author:'Rob Tuytel',size:512,quality:.7,metres:3,md5:'9b74a03abb0ff86619c4b6bf21f4fbf3'},
 {name:'stone',id:'worn_rock_natural_01',author:'Rob Tuytel, Dimitrios Savva',size:512,quality:.5,metres:2,md5:'f410522eec19eb12e2b96ad4386b8493'},
 {name:'rock',id:'marble_cliff_03',author:'Amal Kumar',size:512,quality:.6,metres:6,md5:'b9ed9b691903facfabace192214cc764'},
 {name:'snow',id:'snow_02',author:'Rob Tuytel',size:512,quality:.6,metres:4,md5:'fc54766c6b36ff298699115a619d440b'},
 {name:'plaster',id:'white_stucco',author:'Amal Kumar',size:256,quality:.6,metres:2,md5:'34b66656dbf2a90eec29306deb1a20d0'},
 {name:'concrete',id:'concrete_wall_009',author:'Charlotte Baglioni',size:512,quality:.6,metres:3,md5:'183930f83ca9b70797b1226833d64bf3'},
 {name:'metal',id:'metal_plate_02',author:'Rob Tuytel',size:256,quality:.6,metres:2,md5:'531b7e067dc537e0b3c7962175e04ffd'},
 {name:'bark',id:'bark_brown_02',author:'Rob Tuytel',size:256,quality:.3,metres:1,md5:'6669cca520594bdca19f94084984ab72'},
 {name:'rubble',id:'medieval_blocks_05',author:'Rob Tuytel',size:512,quality:.5,metres:2,md5:'7fc360bf68834292488994c0b67a4fcc'}
]
const agent={'User-Agent':'texture-fetch/1.0'}
const md5=bytes=>createHash('md5').update(bytes).digest('hex')
async function download(id,folder){
 const path=join(folder,id+'_diff_1k.jpg')
 if(existsSync(path))return readFileSync(path)
 const files=await fetch('https://api.polyhaven.com/files/'+id,{headers:agent})
 if(!files.ok)throw Error('No file list for '+id+': '+files.status)
 const list=await files.json(),url=(list.Diffuse||list.diff||list.Color)?.['1k']?.jpg?.url
 if(!url||new URL(url).hostname!=='dl.polyhaven.org')throw Error('No 1k colour map for '+id)
 const answer=await fetch(url,{headers:agent})
 if(!answer.ok)throw Error('No download for '+id+': '+answer.status)
 const bytes=Buffer.from(await answer.arrayBuffer())
 writeFileSync(path,bytes)
 return bytes
}
// Runs in the page: decode, reduce, take the mean out, encode.
async function reduce({data,size,quality}){
 const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
 const image=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}),{colorSpaceConversion:'none'})
 const w=image.width,k=w/size
 if(image.height!==w||!Number.isInteger(k))throw Error('Source is '+w+' × '+image.height)
 const source=new OffscreenCanvas(w,w),g=source.getContext('2d')
 g.drawImage(image,0,0)
 const from=g.getImageData(0,0,w,w).data
 const linear=new Float64Array(256),back=v=>Math.round(255*(v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055))
 for(let i=0;i<256;i++){const c=i/255;linear[i]=c<=.04045?c/12.92:((c+.055)/1.055)**2.4}
 const light=new Float64Array(size*size*3),mean=[0,0,0]
 for(let y=0;y<size;y++)for(let x=0;x<size;x++)for(let c=0;c<3;c++){
   let sum=0
   for(let v=0;v<k;v++)for(let u=0;u<k;u++)sum+=linear[from[((y*k+v)*w+x*k+u)*4+c]]
   mean[c]+=light[(y*size+x)*3+c]=sum/(k*k)
 }
 for(let c=0;c<3;c++)mean[c]/=size*size
 const out=new ImageData(size,size)
 for(let i=0;i<size*size;i++){
   for(let c=0;c<3;c++)out.data[i*4+c]=back(Math.min(1,light[i*3+c]/(2*mean[c])))
   out.data[i*4+3]=255
 }
 const canvas=new OffscreenCanvas(size,size)
 canvas.getContext('2d').putImageData(out,0,0)
 const blob=await canvas.convertToBlob({type:'image/webp',quality})
 let text=''
 for(const b of new Uint8Array(await blob.arrayBuffer()))text+=String.fromCharCode(b)
 return {webp:btoa(text),mean:mean.map(back)}
}
export async function build(folder,list=sources){
 mkdirSync(folder,{recursive:true})
 const {chromium}=await import('playwright')
 const browser=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{}),args:['--no-sandbox']})
 try{
   const page=await browser.newPage(),skins=[],report=[]
   for(const s of list){
     const bytes=await download(s.id,folder),sum=md5(bytes)
     if(s.md5&&sum!==s.md5)throw Error(s.id+' has changed: MD5 '+sum)
     const {webp,mean}=await page.evaluate(reduce,{data:bytes.toString('base64'),size:s.size,quality:s.quality})
     const picture=Buffer.from(webp,'base64'),flat=mean[0]<<16|mean[1]<<8|mean[2]
     skins.push({name:s.name,id:s.id,size:s.size,metres:s.metres,flat,picture})
     report.push({name:s.name,id:s.id,pixels:s.size,bytes:picture.length,flat:'0x'+flat.toString(16).padStart(6,'0'),md5:sum})
   }
   return {bytes:encodeSkins(skins),report,version:browser.version()}
 }finally{await browser.close()}
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const [folder,out='public/skins.bin']=process.argv.slice(2)
 if(!folder){console.error('Usage: node tools/textures.js <folder for the downloads> [output]');process.exit(1)}
 const {bytes,report,version}=await build(folder)
 writeFileSync(out,bytes)
 console.table(report)
 console.log(out,bytes.length,'bytes, Chromium',version)
}
