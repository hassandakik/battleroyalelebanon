// Validate national coverage without equating a raster path to a playable road.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {decode} from '../src/region.js'
import assert from 'node:assert/strict'
function memory(){
 global.gc()
 const {heapUsed,arrayBuffers}=process.memoryUsage()
 return heapUsed+arrayBuffers
}
const bytes=readFileSync('public/lebanon.bin')
const before=memory(),start=performance.now(),data=decode(gunzipSync(bytes),true)
const retained=memory()-before
console.log({loadMs:performance.now()-start,retained,compressed:bytes.length})
const {nx,nz,cell}=data.head
const point=({x,z})=>Math.floor(z/cell)*nx+Math.floor(x/cell)
const queue=new Uint32Array(nx*nz),seen=new Uint8Array(nx*nz)
let tail=0,peak=0,low=Infinity
function visit(k){
 if(seen[k])return
 const x=(k%nx+.5)*cell,z=(Math.floor(k/nx)+.5)*cell
 if(!data.inside(x,z))return
 const h=data.height(x,z)
 assert.ok(Number.isFinite(h))
 peak=Math.max(peak,h);low=Math.min(low,h)
 seen[k]=1;queue[tail++]=k
}
visit(point(data.spots[8]))
for(let head=0;head<tail;head++){
 const k=queue[head]
 if(k%nx)visit(k-1)
 if(k%nx<nx-1)visit(k+1)
 if(k>=nx)visit(k-nx)
 if(k<nx*(nz-1))visit(k+nx)
}
const missing=data.spots.filter(t=>!seen[point(t)]).map(t=>t.place.name)
console.log({areaKm2:tail*cell**2/1e6,cells:tail,low,peak,missing})
assert.deepEqual(missing,[])
assert.ok(tail*cell**2>1e10)
let steep=0,n=0,segments=0
for(const [type,...p] of data.ways)for(let i=0;i+3<p.length;i+=2){
 segments++
 if(type>=4)continue
 const d=Math.hypot(p[i+2]-p[i],p[i+3]-p[i+1])
 if(d<8)continue
 n++
 if(Math.abs(data.height(p[i],p[i+1])-data.height(p[i+2],p[i+3]))/d>.55)steep++
}
console.log({segments,mainRoadSamples:n,steep,ratio:steep/n})
assert.ok(n>0&&steep/n<.01)
