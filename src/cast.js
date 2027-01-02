// The character pack: realistic rigged figures in one compact file.
// tools/cast.js writes it from the source avatars; the game reads it after
// the first screen. Nothing here touches the renderer, so Node can test the
// whole format. The room server never loads it: figures are display only.
//
// Layout: 'BRLC', version, header length, checksum of all that follows,
// a JSON header, then byte ranges the header points at. Mesh and motion
// ranges are gzip streams; pictures are stored as they are.
import {unpack} from './unpack.js'

export const castVersion=1
// One skeleton for every figure. Fingers, face and toes' children are baked
// into the hand, head and foot when the pack is made.
export const castBones=[
 ['pelvis',-1],['spine',0],['chest',1],['ribs',2],['neck',3],['head',4],
 ['collarL',3],['armL',6],['foreL',7],['handL',8],
 ['collarR',3],['armR',10],['foreR',11],['handR',12],
 ['thighL',0],['shinL',14],['footL',15],['toeL',16],
 ['thighR',0],['shinR',18],['footR',19],['toeR',20]
]
// The motions every pack must carry; the rest of a pose is worked out.
export const castClips=['idle','walk','run','sprint']
const magic=0x434c5242 // 'BRLC'
export function checksum(bytes){
 let h=0x811c9dc5
 for(let i=0;i<bytes.length;i++)h=Math.imul(h^bytes[i],16777619)
 return h>>>0
}
const pad=n=>n+3&~3

// header: plain data. parts: Uint8Array ranges named by header entries as
// [index] placeholders; they become [offset,length] pairs in the file.
export function encodeCast(header,parts){
 const ranges=[]
 let at=0
 for(const p of parts){ranges.push([at,p.length]);at=pad(at+p.length)}
 const json=new TextEncoder().encode(JSON.stringify({...header,ranges}))
 const body=new Uint8Array(pad(json.length)+at)
 body.fill(32,json.length,pad(json.length))
 body.set(json)
 for(const [i,p] of parts.entries())body.set(p,pad(json.length)+ranges[i][0])
 const out=new Uint8Array(16+body.length),view=new DataView(out.buffer)
 view.setUint32(0,magic,true);view.setUint32(4,castVersion,true)
 view.setUint32(8,json.length,true);view.setUint32(12,checksum(body),true)
 out.set(body,16)
 return out
}

const fail=why=>{throw Error('Character pack: '+why)}
// Every length is checked before it is trusted: a cut-off or altered file
// is refused as a whole and the game keeps its built-in figures.
export async function decodeCast(input){
 const bytes=input instanceof Uint8Array?input:new Uint8Array(input)
 if(bytes.length<16)fail('too short')
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 if(view.getUint32(0,true)!==magic)fail('not a character pack')
 if(view.getUint32(4,true)!==castVersion)fail('unknown version')
 const length=view.getUint32(8,true),body=bytes.subarray(16)
 if(length>body.length)fail('header cut off')
 if(view.getUint32(12,true)!==checksum(body))fail('damaged')
 let header
 try{header=JSON.parse(new TextDecoder().decode(body.subarray(0,length)))}catch{fail('unreadable header')}
 const data=body.subarray(pad(length))
 const range=i=>{
   const r=header.ranges?.[i]
   if(!r||!(r[0]>=0)||!(r[1]>=0)||r[0]+r[1]>data.length)fail('range outside the file')
   return data.subarray(r[0],r[0]+r[1])
 }
 const inflate=async(i,size)=>{
   const raw=new Uint8Array(await unpack(range(i)))
   if(raw.length!==size)fail('stream length')
   return raw
 }
 const n=castBones.length
 if(!Array.isArray(header.avatars)||!header.avatars.length||!Array.isArray(header.clips))fail('empty')
 if(JSON.stringify(header.bones)!==JSON.stringify(castBones))fail('different skeleton')
 const avatars=[]
 for(const a of header.avatars){
   const {verts,indices}=a
   if(!(verts>0&&verts<65536&&indices>0&&indices%3===0)||a.rest?.length!==n*3||a.bind?.length!==n*7||a.box?.length!==6)fail('avatar '+a.name)
   const raw=await inflate(a.mesh,verts*21+indices*2)
   // Sixteen-bit streams come first so they stay aligned.
   const copy=(Type,at,count)=>new Type(raw.buffer.slice(raw.byteOffset+at,raw.byteOffset+at+count*Type.BYTES_PER_ELEMENT))
   const place=copy(Uint16Array,0,verts*3),map=copy(Uint16Array,verts*6,verts*2),index=copy(Uint16Array,verts*10,indices)
   let at=verts*10+indices*2
   const lean=copy(Int8Array,at,verts*2);at+=verts*2
   const tone=copy(Uint8Array,at,verts);at+=verts
   const joints=copy(Uint8Array,at,verts*4);at+=verts*4
   const shares=copy(Uint8Array,at,verts*4)
   // Each index is stored as its step from the one before.
   for(let i=0,last=0;i<indices;i++){
     last=index[i]=last+index[i]&65535
     if(last>=verts)fail('index')
   }
   for(let i=0;i<joints.length;i++)if(joints[i]>=n)fail('joint')
   const position=new Float32Array(verts*3),normal=new Float32Array(verts*3),uv=new Float32Array(verts*2),weight=new Float32Array(verts*4)
   for(let i=0;i<verts;i++){
     for(let k=0;k<3;k++)position[i*3+k]=a.box[k]+place[i*3+k]/65535*a.box[3+k]
     uv[i*2]=map[i*2]/65535;uv[i*2+1]=map[i*2+1]/65535
     // Octahedral normal.
     let x=lean[i*2]/127,y=lean[i*2+1]/127
     const z=1-Math.abs(x)-Math.abs(y),t=Math.max(-z,0)
     x+=x>=0?-t:t;y+=y>=0?-t:t
     const l=Math.hypot(x,y,z)||1
     normal[i*3]=x/l;normal[i*3+1]=y/l;normal[i*3+2]=z/l
     for(let k=0;k<4;k++)weight[i*4+k]=shares[i*4+k]/255
   }
   avatars.push({name:a.name,verts,indices,position,normal,uv,tone,joints:new Uint16Array(joints),weight,index,
     rest:Float32Array.from(a.rest),bind:Float32Array.from(a.bind),picture:range(a.picture).slice(),bands:a.bands||0})
 }
 const clips={}
 for(const c of header.clips){
   if(!(c.frames>0&&c.frames<4096&&c.fps>0))fail('clip '+c.name)
   const raw=await inflate(c.data,c.frames*(3+n*4)*2)
   const values=new Int16Array(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length))
   // Per frame: the pelvis in millimetres, then one rotation per bone.
   const root=new Float32Array(c.frames*3),turn=new Float32Array(c.frames*n*4)
   for(let f=0;f<c.frames;f++){
     const o=f*(3+n*4)
     for(let k=0;k<3;k++)root[f*3+k]=values[o+k]/1000
     for(let k=0;k<n*4;k++)turn[f*n*4+k]=values[o+3+k]/32767
   }
   clips[c.name]={name:c.name,frames:c.frames,fps:c.fps,stride:c.stride||0,loop:c.loop!==false,root,turn}
 }
 for(const name of castClips)if(!(clips[name]?.stride>=0)||name!=='idle'&&!(clips[name].stride>0))fail('missing motion '+name)
 return {bones:castBones,avatars,clips,source:header.source||''}
}

// Octahedral packing of a unit normal into two signed bytes.
export function packNormal(x,y,z){
 const s=Math.abs(x)+Math.abs(y)+Math.abs(z)||1
 let u=x/s,v=y/s
 if(z<0){const a=u,b=v;u=(1-Math.abs(b))*(a>=0?1:-1);v=(1-Math.abs(a))*(b>=0?1:-1)}
 return [Math.max(-127,Math.min(127,Math.round(u*127))),Math.max(-127,Math.min(127,Math.round(v*127)))]
}
