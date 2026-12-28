import {compress} from 'lzma1'
import {gunzipSync} from 'node:zlib'
import {buildSync} from 'esbuild'
import {checksum,expand} from './south-stream.js'
import {packTokens,restoreTokens} from './south-tokens.js'

export const moduleTag='<script type="module">'
export function separate(html){
 const start=html.indexOf(moduleTag)+moduleTag.length
 const end=html.indexOf('</script>',start)
 if(start<moduleTag.length||end<start)throw Error('Missing game module')
 // Substitute the two complete inflate calls. Pass their exact byte
 // results as module arguments instead of inflating a second time.
 const parts=[]
 const body=html.slice(start,end).replace(/\b[\w$]+\([\w$]+\("(H4sI[\w+/=]{50000,})"\)\)/g,(_,payload)=>{
   const raw=gunzipSync(Buffer.from(payload,'base64'))
   const name=raw.readUInt32LE()===0x6d736100?'brlPhysics':'brlDistricts'
   parts.push({name,raw})
   return name
 })
 if(parts.length!==2||new Set(parts.map(p=>p.name)).size!==2||/H4sI[\w+/=]{50000,}/.test(body))
   throw Error('Review the Vite physics and district initializers')
 parts.sort((a,b)=>a.name<b.name?-1:1)
 const module=Buffer.from('export default async function(brlDistricts,brlPhysics){\n'+body+'\n}')
 return {start,end,raw:[...parts.map(p=>p.raw),module]}
}
export function loader(){
 return buildSync({entryPoints:['tools/south-boot.js'],bundle:true,write:false,minify:true,
   format:'esm',target:'es2022',legalComments:'none'}).outputFiles[0].text
}

export async function packSouth(html){
 const {start,end,raw}=separate(html)
 const manifest=[],streams=[]
 for(const [i,source] of raw.entries()){
   const data=i===2?Buffer.from(packTokens(source)):source
   if(i===2&&!source.equals(restoreTokens(data)))throw Error('Offline module mismatch')
   const lc=[2,4,3][i]
   const packed=compress(data,{level:9,lc,pb:0,lp:0,dictSize:2097152,niceLen:[128,273,128][i]})
   const entry=[lc,data.length,checksum(packed),checksum(data)]
   const encoded=Buffer.from(packed).toString('base64')
   if(!data.equals(await expand(encoded,entry)))throw Error('Offline stream mismatch')
   streams.push(encoded)
   manifest.push(entry)
 }
 const tag=`<script type="text/plain" id="engine" data-parts="${JSON.stringify(manifest)}">${streams.join('.')}</script>`
 return html.slice(0,start-moduleTag.length)+tag+moduleTag+loader()+html.slice(end)
}
