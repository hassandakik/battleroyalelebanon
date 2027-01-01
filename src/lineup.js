// Every vehicle that stands ready when a match begins, in the order the wire
// carries them, and the petrol stations, shared by the browser and the room
// server. Road parking runs on the match's own sequence `random` and takes
// its kinds in parking order. Boats and helicopters follow, then the petrol
// stations are sited, then quad bikes and, on the large maps, light planes,
// each on a sequence of its own, so whatever is added later leaves everything
// before it where it was.
import {kinds,bodies} from './motor.js'
import {parking} from './parking.js'
import {moorings} from './mooring.js'
import {helipads} from './helipad.js'
import {stations} from './fuel.js'
import {quadStands} from './quad.js'
import {airstrips} from './airstrip.js'
// Which body each parked car wears: a scramble of the match seed and the
// place of the spot in the parking order. It draws on no sequence at all, so
// the parking itself and everything set out after it keep theirs.
export function coachwork(roads,seed){
 for(const [i,p] of roads.entries()){
   if(kinds[i%kinds.length]!=='Car')continue
   let h=(seed^0x43a9f1c7)+Math.imul(i+1,0x9e3779b1)>>>0
   h=Math.imul(h^h>>>16,0x85ebca6b);h=Math.imul(h^h>>>13,0xc2b2ae35);h=(h^h>>>16)>>>0
   if(h%bodies.length)p.body=h%bodies.length
 }
 return roads
}
export function lineup(level,grid,seed,random){
 const spots=[...coachwork(parking(level.site,grid,random,level.vehicles||6),seed),...moorings(level,grid,seed)]
 spots.push(...helipads(level,grid,seed,spots))
 const pumps=stations(level,grid,seed,spots)
 spots.push(...quadStands(level,grid,seed,[...spots,...pumps]))
 spots.push(...airstrips(level,grid,seed,[...spots,...pumps]))
 return {spots,pumps}
}
