// Every vehicle that stands ready when a match begins, in the order the wire
// carries them, and the petrol stations, shared by the browser and the room
// server. Road parking runs on the match's own sequence `random` and takes
// its kinds in parking order. Boats and helicopters follow, then the petrol
// stations are sited, then quad bikes, each on a sequence of its own, so
// whatever is added later leaves everything before it where it was.
import {parking} from './parking.js'
import {moorings} from './mooring.js'
import {helipads} from './helipad.js'
import {stations} from './fuel.js'
import {quadStands} from './quad.js'
export function lineup(level,grid,seed,random){
 const spots=[...parking(level.site,grid,random,level.vehicles||6),...moorings(level,grid,seed)]
 spots.push(...helipads(level,grid,seed,spots))
 const pumps=stations(level,grid,seed,spots)
 spots.push(...quadStands(level,grid,seed,[...spots,...pumps]))
 return {spots,pumps}
}
