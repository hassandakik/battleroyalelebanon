// Actual 27-district lot planning and deterministic clearance probes.
// Times exclude module import; no GPU or physical device claim.
import {createHash} from 'node:crypto'
import {places,plan} from '../src/geo.js'
import {decode} from '../src/region.js'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
const hex=createHash('sha256'),times=[]
let probes=0,segments=0
const start=performance.now()
for(const place of places){
 const t=performance.now(),site=plan(place)
 segments+=site.segments.length
 const rows=[site.origin,site.base]
 for(let z=-280;z<=280;z+=20)for(let x=-280;x<=280;x+=20){
   rows.push(site.ground(x,z),site.clear(x,z,.55),site.clear(x,z,10),site.clear(x,z,12))
   probes+=3
 }
 times.push(performance.now()-t)
 hex.update(JSON.stringify(rows))
}
const planAndClearMs=performance.now()-start
const bytes=gunzipSync(readFileSync(new URL('../public/lebanon.bin',import.meta.url)))
const beforeDecode=performance.now(),data=decode(bytes,true),decodeMs=performance.now()-beforeDecode
hex.update(JSON.stringify(data.spots.map(({id,x,z,site})=>[id,x,z,site.origin,site.base])))
console.log(JSON.stringify({districts:places.length,segments,probes,planAndClearMs:+planAndClearMs.toFixed(3),worstDistrictMs:+Math.max(...times).toFixed(3),decodeMs:+decodeMs.toFixed(3),digest:hex.digest('hex')}))
