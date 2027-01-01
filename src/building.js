// metres, front elevation faces south (+z). Shop, apartment and roof share a stairwell.
import {hoist} from './lift.js'
import {solidPart} from './scenery.js'
export function building({box,sign,doors},palette){
 const [stone,accent]=palette
 const wood=0x794f39,iron=0x26363b,cream=0xfce3b5
 const wall=(x,y,z,w,h,d,c=stone)=>box(x,y,z,w,h,d,c,true,c===stone?-1:0)
 const slab=(x,y,z,w,d)=>wall(x,y-.1,z,w,.2,d,cream)
 wall(0,3.2,-8.9,12,6.4,.2)
 wall(-5.9,3.2,-3,.2,6.4,12)
 // The east wall opens onto the goods lift at the apartment floor.
 for(const s of [-1,1])wall(5.9,3.2,-3+s*3.525,.2,6.4,4.95)
 wall(5.9,1.6,-3,.2,3.2,2.1)
 wall(5.9,5.95,-3,.2,.9,2.1)
 // Two 3.2 m flights. Each landing is outside the headroom cutout.
 for(let i=0;i<20;i++){
   const h=.16*(i+1)
   wall(3.8,h/2,.84-.32*i,2,h,.32,cream)
   wall(1.38,3.2+h/2,-5.24+.32*i,2,h,.32,cream)
 }
 slab(-1.7,3.2,-3,8.6,12)
 slab(5.5,3.2,-3,1,12)
 slab(3.8,3.2,-7.2,2.4,3.6)
 slab(3.8,3.2,2,2.4,2)
 slab(-2.9,6.4,-3,6.2,12)
 slab(4.3,6.4,-3,3.4,12)
 slab(1.4,6.4,-7.2,2.4,3.6)
 slab(1.4,6.4,2,2.4,2)
 wall(2.6,2.7,-2.2,.15,5.4,6.4,accent)
 wall(.16,4.7,-1.4,.18,3,8.8)
 wall(.16,4.7,-8.55,.18,3,.7)
 wall(.16,5.97,-7,.18,.46,2.4)
 doors.push({shape:[.16,4.43,-7,.14,2.46,2.4],axis:'z'})
 for(const s of [-1,1]){
   wall(s*3.55,1.5,2.92,4.9,3,.16)
   box(s*3.45,1.52,3.04,3.66,2.05,.09,0x122c36,false,.24,0x89afbb)
   box(s*3.45,2.02,3.12,3.72,.075,.09,cream)
   box(s*3.45,.47,3.21,3.91,.12,.4,stone)
   for(let k=-1;k<=1;k++)box(s*3.45+k*1.5,1.52,3.11,.065,2.1,.08,cream)
 }
 wall(0,2.77,2.92,2.2,.46,.16)
 doors.push({shape:[0,1.27,2.92,2.2,2.54,.14],axis:'x'})
 // Upper balcony reached through the opening on the west half.
 wall(-5.1,4.7,2.9,1.8,3,.2)
 wall(2,4.7,2.9,8,3,.2)
 wall(-3.1,5.99,2.9,2.2,.42,.2)
 slab(-3,3.2,3.95,5.9,2)
 wall(-3,3.77,4.91,5.9,1.14,.085,iron)
 for(const s of [-1,1])wall(-3+s*2.9,3.78,3.94,.09,1.16,2,iron)
 for(let i=0;i<3;i++){
   const x=.2+i*2.25
   box(x,4.66,3.04,1.5,1.86,.12,iron,false,i===1?0:.32,0x7697a5)
   for(const s of [-1,1])box(x+s*.6,4.66,3.13,.35,1.89,.12,accent)
   box(x,3.68,3.11,1.88,.12,.42,cream)
 }
 // The east parapet opens at the goods lift.
 wall(-5.9,6.97,-3,.2,1.14,12)
 wall(0,6.97,-8.9,12,1.14,.2)
 for(const s of [-1,1])wall(5.9,6.97,-3+s*3.55,.2,1.14,4.9)
 wall(0,6.97,2.9,12,1.14,.2)
 wall(-4,7.1,-7,2,1.4,2,iron)
 for(let i=0;i<9;i++){
   const x=1.27+i*.51,c=i%2?cream:accent
   box(x,2.69,3.56,.51,.16,1.28,c)
   box(x,2.52,4.17,.51,.24,.08,c)
 }
 for(const x of [-5.7,-1.26,1.26,5.7]){
   box(x,1.42,3.09,.24,2.84,.24,cream)
   box(x,.24,3.12,.34,.48,.32,iron)
 }
 for(const y of [3.19,6.36])box(0,y,3.05,12.24,.17,.36,cream)
 for(let i=0;i<6;i++)box(-5.4+i*.95,4.39,4.91,.08,.34,.085,iron)
 box(-3,4.56,4.91,5.98,.075,.11,iron)
 for(let i=-4;i<=4;i++)box(i*1.26,2.92,-2.85,.13,.15,11.5,wood)
 for(const z of [-6,-2]){
   box(-1.25,2.8,z,1.76,.08,.35,iron)
   box(-1.25,2.75,z,1.65,.04,.31,0xfff2b8,false,1.1)
 }
 for(let i=0;i<6;i++){
   const x=-4.98+i*.5
   box(x,1.14,-1,.43,.18,.75,[0xb95030,0xdd9c35,0x657743][i%3])
 }
 for(const z of [-6.6,-3.7,.1]){
   box(-5.76,1.59,z,.12,2.3,2.1,iron)
   box(-5.67,1.59,z,.08,2.15,1.94,0x8cb2b4)
   box(-5.62,1.59,z,.06,2.16,.085,cream)
 }
 // Goods lift on the east wall, from the yard to the roof, with a stop at
 // the apartment floor. The deck is open to the yard below, to a doorway in
 // the wall between and to the gap in the parapet above. A capsule against
 // the wall keeps its centre .32 m clear of it; nearer is through the doorway.
 doors.push(hoist(7.1,0,-3,2.16,2.16,6.4,[1.9,0],[-1.9,0],{at:3.2,spot:[-1.7,0],face:[0,-.79,1,3.2,5.5]},['yard','apartment','roof']))
 box(6.03,5.58,-3,.1,.16,2.3,cream)
 box(5.76,4.45,-1.78,.08,.3,.16,0xd9a32b)
 for(const s of [-1,1]){
   wall(8.27,4.4,-3+s*1.17,.12,8.8,.12,iron)
   box(6.07,4.4,-3+s*1.17,.1,8.8,.1,iron)
   box(7.17,8.74,-3+s*1.17,2.32,.12,.12,iron)
   for(const y of [2.9,5.8])box(7.17,y,-3+s*1.17,2.1,.07,.07,iron)
 }
 box(8.27,8.74,-3,.12,.12,2.46,iron)
 box(7.1,8.62,-3,.5,.34,.6,0x33434a)
 box(8.27,1.25,-1.76,.16,.3,.1,0xd9a32b)
 box(-2.7,1.35,-8.78,4.4,1.96,.13,wood)
 sign('أهلاً وسهلاً',-2.7,1.35,-8.69,3.9,1.51,accent)
 for(const x of [2.7,4.9])box(x,1.6,-8.73,.13,3.2,.15,wood)
 sign('دكّان الحي',2.7,3.19,4.24,4.7,.78,accent)
 sign('↑  السطح',3.8,1.9,-8.76,2.65,.7,iron)
 sign('المنزل',.055,5.93,-7,1.6,.33,accent,-Math.PI/2)
 // Shop shelves, counter and goods. Leave the central and stair routes open.
 wall(-3.75,.52,-1,3.2,1.04,1,wood)
 wall(-5.38,1.04,-5.2,.65,2.08,4.6,wood)
 for(let i=0;i<4;i++){
   box(-4.99,.26+.48*i,-5.2,.34,.07,4.6,cream)
   for(let j=0;j<9;j++)box(-4.91,.46+.48*i,-7.21+.5*j,.23,.33,.32,[accent,cream,iron][(j+i)%3])
 }
 // Apartment living and sleeping areas.
 wall(-5.12,3.47,-4.8,1.28,.54,3.12,accent)
 wall(-5.61,3.78,-4.8,.33,1.16,3.12,accent)
 wall(-3.13,3.45,-4.76,1.18,.5,1.9,wood)
 wall(-4.35,4.7,-2,3.2,3,.18)
 wall(-4.46,3.52,-.49,2.4,.64,2.12,cream)
 box(-5.32,3.95,-.49,.53,.26,1.72,0xfff3e2)
 box(-2.94,3.212,-5,3.26,.018,3.56,0x804437)
}
// A one-room house with an open doorway on the side `side` of z. The floor is
// marked so the match can leave a supply case inside.
export function cabin({box,solids},[stone,accent],x,y,z,side){
 // Thin walls are marked too: the grid's sight test treats them as opaque.
 const wall=(u,v,w,d,h=4.8,at=y+.4)=>{box(x+u,at,z+v,w,h,d,stone,true,-1);solids.at(-1).wall=true}
 box(x,y-1,z,5.5,2,5.5,0x8f8474,true)
 // The way in from the ground outside, over the sill, to the case.
 solids.at(-1).house={kind:'cabin',way:[[0,side*5.6],[0,side*2.9],[0,0]]}
 for(const s of [-1,1]){
   wall(s*2.875,0,.25,6)
   wall(s*1.925,side*2.875,2.15,.25)
 }
 wall(0,-side*2.875,6,.25)
 wall(0,side*2.875,1.7,.25,.6,y+2.5)
 box(x,y+2.95,z,6.5,.3,6.5,accent,true)
 solids.at(-1).wall=true
 // A sill under the doorway, then three steps a walker can take.
 box(x,y-1,z+side*2.95,1.7,2,.4,0x8f8474,true)
 for(let k=1;k<=3;k++)box(x,y-1-.16*k,z+side*(2.95+.4*k),1.9,2,.4,0x8f8474,true)
 // A window on each side wall, a shelf and a rug.
 for(const s of [-1,1])box(x+s*3.01,y+1.55,z,.06,1,1.5,0x122c36,false,.24,0x89afbb)
 box(x-2.45,y+.9,z-side*1.2,.5,.08,2.2,0x794f39)
 box(x,y+.012,z,2.6,.02,1.8,accent)
}

// The newer small buildings. Each adds one solid, its floor: walls, steps and
// furniture join the mesh collider that nearby roofs share, which also stops
// sight and shots. `way` runs from the ground outside to the supply case.
const wood=0x794f39,iron=0x26363b,cream=0xfce3b5,footing=0x8f8474
// Four walls w by d around (x,z) with a doorway `gap` wide on the side `side`
// of z, a flat roof, a sill and steps. Returns the floor and a piece maker.
function shell(kit,[stone,accent],x,y,z,side,w,d,gap,tall,steps,rise,paving=footing){
 const {box,solids}=kit,t=.25,D=d/2
 box(x,y-1,z,w-2*t,2,d-2*t,paving,true)
 const floor=solids.at(-1)
 // u runs along x and v toward the doorway. `at` is the height of the centre.
 const piece=(u,v,a,h,c,at,color=stone,glow=0,solid=true)=>{
   box(x+u,at,z+side*v,a,h,c,color,false,glow)
   if(solid)solidPart(kit,x+u,at,z+side*v,a,h,c)
 }
 const h=tall+2,mid=y+tall-h/2
 for(const s of [-1,1]){
   piece(s*(w-t)/2,0,t,h,d,mid,stone,-1)
   piece(s*(w+gap)/4,D-t/2,(w-gap)/2,h,t,mid,stone,-1)
 }
 piece(0,t/2-D,w,h,t,mid,stone,-1)
 piece(0,D-t/2,gap,.6,t,y+tall-.3,stone,-1)
 box(x,y+tall+.15,z,w+.5,.3,d+.5,accent)
 solidPart(kit,x,y+tall+.15,z,w+.5,.3,d+.5,false)
 piece(0,D-.05,gap,2,.4,y-1,footing)
 for(let k=1;k<=steps;k++)piece(0,D-.05+.4*k,gap+.2,2,.4,y-1-rise*k,footing)
 // Where a walker leaves level ground for the steps, and the sill.
 const way=[[0,side*(D+.15+.4*steps+1.3)],[0,side*(D-.05)]]
 return {floor,piece,way,D}
}
// A corner shop: a wide front under an awning, a counter and shelves.
export function store(kit,palette,x,y,z,side){
 const [,accent]=palette,{box}=kit,{floor,piece,way,D}=shell(kit,palette,x,y,z,side,7.5,6.5,3.6,3,3,.16)
 piece(1.9,-.2,.7,1,2.6,y+.5,wood)
 box(x+1.9,y+1.13,z+side*.5,.4,.26,.36,iron)
 piece(-.4,.5-D,4.4,2,.45,y+1,wood)
 piece(-3.25,.3,.45,1.6,2.6,y+.8,wood)
 for(let i=0;i<3;i++)for(let j=0;j<6;j++)box(x-2.25+j*.74,y+.62+.6*i,z+side*(.8-D),.4,.3,.24,[accent,cream,iron][(i+j)%3])
 for(let j=0;j<4;j++)box(x-3,y+.5+.42*(j%2),z+side*(-.6+j*.6),.26,.28,.4,[cream,accent][j%2])
 box(x,y+2.92,z,1.2,.06,.3,0xfff2b8,false,1.1)
 box(x,y+2.72,z+side*(D+.03),7.5,.5,.06,accent)
 for(let i=0;i<7;i++)box(x-1.8+i*.6,y+2.42,z+side*(D+.8),.6,.1,1.6,i%2?cream:accent)
 box(x,y+.012,z,3,.02,2.2,accent)
 floor.house={kind:'shop',way:[...way,[0,0]]}
}
// A workshop on a loading slab. The slab stands higher than any vehicle can
// mount in one step and each stair is more than a wheel climbs, so nothing
// drives through the roll-up opening; a person walks in under the shutter.
export function workshop(kit,palette,x,y,z,side){
 const {box,cone}=kit,rubber=0x22282b,{floor,piece,way,D}=shell(kit,palette,x,y,z,side,7.5,7,3,3,5,.22,0x77797a)
 piece(-.6,.65-D,3.4,.95,.75,y+.475,wood)
 box(x-.6,y+1.75,z+side*(.3-D),2.6,1,.06,iron)
 for(let i=0;i<4;i++)box(x-1.5+i*.6,y+1.75,z+side*(.35-D),.12,.5+.1*(i%2),.05,[0xb95030,0xdd9c35,cream,0x657743][i])
 box(x+.6,y+1.06,z+side*(.7-D),.5,.22,.4,0xb95030)
 piece(2.6,-2.2,.9,.9,.9,y+.45,rubber)
 piece(3.05,.8,.5,1.9,2.2,y+.95,iron)
 for(let i=0;i<3;i++)box(x+3,y+.45+.6*i,z+side*.8,.42,.3,1.8,[0xdd9c35,0x657743,0xb95030][i])
 cone(x-2.8,y+.5,z+side*1.6,.38,.38,1,0x315978)
 solidPart(kit,x-2.8,y+.5,z+side*1.6,.7,1,.7)
 // The shutter is rolled up under its housing, between two guide rails.
 box(x,y+2.62,z+side*(D+.12),3.4,.42,.36,iron)
 for(let i=0;i<3;i++)box(x,y+2.32-.11*i,z+side*(D-.12),3,.09,.05,0x8c9aa0)
 for(const s of [-1,1])box(x+s*1.56,y+1.2,z+side*(D+.02),.1,2.4,.1,iron)
 box(x,y+.006,z+side*(D-.55),3,.012,.3,0xd9a32b)
 box(x,y+2.92,z,1.6,.06,.3,0xfff2b8,false,1.1)
 floor.house={kind:'workshop',way:[...way,[0,0]]}
}
// Two rooms, one behind the other. The inner doorway is off to one side, so
// nobody outside sees or shoots the length of the house. The case is at the back.
export function duplex(kit,palette,x,y,z,side){
 const [,accent]=palette,{box}=kit,tall=2.8,{floor,piece,way}=shell(kit,palette,x,y,z,side,6.5,9.5,1.7,tall,3,.16)
 piece(-1.2,0,3.6,tall,.2,y+tall/2,undefined,-1)
 piece(2.45,0,1.1,tall,.2,y+tall/2,undefined,-1)
 piece(1.25,0,1.3,.6,.2,y+tall-.3,undefined,-1)
 piece(-2,2.3,1.2,.75,.8,y+.375,wood)
 box(x-2,y+.22,z+side*3.2,1.1,.44,.4,wood)
 piece(-1.95,-3.95,2,.5,1,y+.25,accent)
 box(x-2.7,y+.58,z+side*-3.95,.45,.16,.8,0xfff3e2)
 piece(2.45,-4,1,1.9,.9,y+.95,wood)
 for(const s of [-1,1])for(const v of [2.3,-2.3])box(x+s*3.26,y+1.55,z+side*v,.06,1,1.5,0x122c36,false,.24,0x89afbb)
 box(x,y+.012,z+side*2.4,2.4,.02,1.8,accent)
 box(x,y+.012,z+side*-2.3,2,.02,1.6,cream)
 floor.house={kind:'duplex',at:[0,side*-2.3],way:[...way,[1.25,side*1.2],[1.25,side*-1],[0,side*-2.3]]}
}
