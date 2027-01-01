// Draws the installed-app icons: the cedar mark over the digits 961.
// No image library: plain pixels, four-by-four supersampling and zlib.
// Run `node tools/icons.js` to rewrite the PNG files in public/.
import {deflateSync,crc32} from 'node:zlib'
import {writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
const cedar=[[24,0],[9,16],[18,16],[4,27],[16,27],[0,38],[21,38],[21,47],[27,47],[27,38],[48,38],[32,27],[44,27],[30,16],[39,16]]
const digits=['111101111001111','111100111101111','010110010010111'] // 9, 6 and 1 on a 3 by 5 grid
const ground=[20,38,46],tree=[247,164,84],ink=[244,242,233]
// Which colour covers the point (u,v) of a unit square: 1 tree, 2 digit, 0 ground.
function mark(u,v){
 const x=(u-.27)/.46*48,y=(v-.13)/.46*48
 if(x>=0&&x<=48&&y>=0&&y<=47){
   let inside=false
   for(let i=0,j=cedar.length-1;i<cedar.length;j=i++){
     const [ax,ay]=cedar[i],[bx,by]=cedar[j]
     if(ay>y!==by>y&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside
   }
   if(inside)return 1
 }
 const col=Math.floor((u-.28)/.04),row=Math.floor((v-.645)/.04)
 return col>=0&&col<11&&row>=0&&row<5&&col%4<3&&digits[col>>2][row*3+col%4]==='1'?2:0
}
// `scale` shrinks the drawing toward the centre for the maskable safe zone;
// `radius` rounds the corners of the ordinary icon and leaves them clear.
export function render(size,{scale=1,radius=0}={}){
 const out=Buffer.alloc(size*size*4),r=radius*size
 for(let py=0;py<size;py++)for(let px=0;px<size;px++){
   const sum=[0,0,0]
   let solid=0
   for(let s=0;s<16;s++){
     const x=px+(s%4+.5)/4,y=py+((s>>2)+.5)/4
     const dx=Math.max(r-x,x-(size-r),0),dy=Math.max(r-y,y-(size-r),0)
     if(dx*dx+dy*dy>r*r)continue
     const kind=mark(.5+(x/size-.5)/scale,.5+(y/size-.5)/scale),c=kind===1?tree:kind===2?ink:ground
     solid++;sum[0]+=c[0];sum[1]+=c[1];sum[2]+=c[2]
   }
   const at=(py*size+px)*4
   if(solid)for(let i=0;i<3;i++)out[at+i]=Math.round(sum[i]/solid)
   out[at+3]=Math.round(solid*255/16)
 }
 return out
}
function chunk(type,data){
 const body=Buffer.concat([Buffer.from(type),data]),out=Buffer.alloc(body.length+8)
 out.writeUInt32BE(data.length);body.copy(out,4);out.writeUInt32BE(crc32(body),body.length+4)
 return out
}
export function png(size,rgba){
 const head=Buffer.alloc(13),rows=Buffer.alloc(size*(size*4+1))
 head.writeUInt32BE(size,0);head.writeUInt32BE(size,4);head.set([8,6,0,0,0],8)
 for(let y=0;y<size;y++)rgba.copy(rows,y*(size*4+1)+1,y*size*4,(y+1)*size*4)
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',head),chunk('IDAT',deflateSync(rows,{level:9})),chunk('IEND',Buffer.alloc(0))])
}
export const icons={
 'icon-192.png':[192,{radius:.18}],
 'icon-512.png':[512,{radius:.18}],
 'icon-maskable-512.png':[512,{scale:.72}],
 'apple-touch-icon.png':[180,{}]
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
 for(const [name,[size,shape]] of Object.entries(icons)){
   const file=png(size,render(size,shape))
   writeFileSync(new URL('../public/'+name,import.meta.url),file)
   console.log(name,file.length,'bytes')
 }
