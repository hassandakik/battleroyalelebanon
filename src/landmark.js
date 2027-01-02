// Landmarks of our own design, one set per kind of place. None copies a
// real monument. Each is built around (x,z) with its base at y, the highest
// ground under it, and faces the side `side` of z. Its first solid is marked
// with the ground it covers, which the bot grid leaves alone, and, where it
// can be climbed, with the spot at the top where a supply case stands and
// the way a walker takes to it from the ground.
import * as T from 'three/webgpu'
import {solidPart} from './scenery.js'
import {layerOf,spans} from './skin-pack.js'
const footing=0x8f8474,iron=0x26363b,cream=0xfce3b5,white=0xf4efe4,red=0xb5392c,water=0x3f86a8,concrete=0xa9a49a
// The photo each paint wears where the texture pack is in: dressed stone for
// the colour of the place, concrete, plate and plaster.
const wears=new Map([[footing,layerOf.concrete],[concrete,layerOf.concrete],[iron,layerOf.metal],[white,layerOf.plaster],[red,layerOf.plaster]])
function maker(kit,x,y,z,side,stone,accent){
 const {box,solids}=kit
 const layer=color=>color===stone?layerOf.blocks:color===accent?layerOf.metal:wears.get(color)
 // A drawn box, in its photo where it has one. Lit panes and lamps stay paint.
 const draw=(px,py,pz,w,h,d,color,glow)=>{
   const l=kit.skin&&!glow?layer(color):undefined
   if(l===undefined)box(px,py,pz,w,h,d,color,false,glow)
   else kit.skin(new T.BoxGeometry(w,h,d),px,py,pz,color,l)
 }
 // A drawn box that joins the mesh collider nearby roofs share.
 const piece=(u,v,w,d,h,at,color,solid=true,glow=0)=>{
   draw(x+u,y+at+h/2,z+side*v,w,h,d,color,glow)
   if(solid)solidPart(kit,x+u,y+at+h/2,z+side*v,w,h,d)
 }
 // A drawn box that is a solid of its own, for the main mass.
 const mass=(u,v,w,d,h,at,color)=>{
   draw(x+u,y+at+h/2,z+side*v,w,h,d,color,0)
   solids.push([x+u,y+at+h/2,z+side*v,w,h,d])
   return solids.at(-1)
 }
 const round=(u,v,r,top,h,at,color)=>{
   const l=kit.skin?layer(color):undefined
   if(l===undefined)kit.cone(x+u,y+at+h/2,z+side*v,r,top,h,color)
   else kit.skin(new T.CylinderGeometry(top,r,h,16),x+u,y+at+h/2,z+side*v,color,l,Math.max(1,Math.round(2*Math.PI*Math.max(r,top)/spans[l])))
 }
 // What the first solid records, all of it measured from its own centre:
 // the ground covered as [west, east, north, south], the case and the way up.
 const mark=(solid,kind,[u0,u1,v0,v1],perch,way)=>{
   const [a,b]=side>0?[v0,v1]:[-v1,-v0]
   solid.mark={kind,rect:[x+u0-solid[0],x+u1-solid[0],z+a-solid[2],z+b-solid[2]],
     ...(perch?{perch:[x+perch[0]-solid[0],y+perch[2]-solid[1],z+side*perch[1]-solid[2]],
       way:way.map(([u,v])=>[x+u-solid[0],z+side*v-solid[2]])}:{})}
 }
 return {piece,mass,round,mark,hidden:(u,v,w,d,h,at)=>solidPart(kit,x+u,y+at+h/2,z+side*v,w,h,d)}
}
// A flight of steps a walker can take, .2 m each, rising toward -v from
// `from`. Three more run on below the base, buried where the ground is high.
function flight({piece},u,from,width,steps,color,open=false){
 for(let k=-2;k<=steps;k++){
   const v=from-.4*(k-.5)
   if(open&&k>2)piece(u,v,width,.4,.2,.2*k-.2,color)
   else piece(u,v,width,.4,.2*k+2.2,-2.2,color)
 }
}

// A squat stone lookout with a terrace, a stair up one side and a clock turret.
export function lookout(kit,[stone,accent],x,y,z,side){
 const m=maker(kit,x,y,z,side,stone,accent),{piece,mass,round}=m,top=4.2
 m.mark(mass(-.7,-.5,5,7,top+2,-2,stone),'lookout',[-3.3,3.3,-4.1,6.9],[.7,1.7,top],[[2.5,7.6],[2.5,-3.3],[1,-3.3],[.7,1.7]])
 // The stair ends on a landing beside the terrace.
 flight(m,2.5,5.6,1.4,21,footing)
 piece(2.5,-3.4,1.4,1.2,top+2.2,-2.2,footing)
 // Parapet, open at the landing.
 piece(-.7,-3.875,5,.25,1,top,stone);piece(-.7,2.875,5,.25,1,top,stone)
 piece(-3.075,-.5,.25,7,1,top,stone);piece(1.675,.1,.25,5.8,1,top,stone)
 piece(2.5,-3.875,1.4,.25,1,top,stone);piece(3.075,-3.4,.25,1.2,1,top,stone)
 for(const u of [-3.075,1.675])for(const v of [-3.875,2.875])piece(u,v,.4,.4,1.25,top,accent,false)
 piece(-.7,-.5,5.3,7.3,.14,top-.5,accent,false)
 // The turret, a face on each side and a pointed cap.
 piece(-1.3,-1.8,2.4,2.4,4.6,top,stone)
 piece(-1.3,-1.8,2.9,2.9,.25,top+4.6,accent,false)
 round(-1.3,-1.8,1.9,0,1.7,top+4.85,accent)
 for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){
   piece(-1.3+a*1.22,-1.8+b*1.22,a?.08:1.5,a?1.5:.08,1.5,top+2.7,cream,false)
   piece(-1.3+a*1.28,-1.8+b*1.28,a?.05:.1,a?.1:.05,.62,top+3.42,iron,false)
   piece(-1.3+a*1.28+b*.2,-1.8+b*1.28+a*.2,a?.05:.46,a?.46:.05,.1,top+3.4,iron,false)
 }
 piece(-1.3,-.56,1,.08,2,top,iron,false)
 piece(.95,3.02,1.1,.06,1.5,1.2,iron,false,.24)
}

// A steel tank on four legs over a deck, with an open stair to the deck.
export function watertower(kit,[stone,accent],x,y,z,side){
 const m=maker(kit,x,y,z,side,stone,accent),{piece,mass,round}=m,top=3.6
 m.mark(mass(0,0,6,6,2,-2,concrete),'watertower',[-3.1,4.2,-3.1,6.9],[-2.1,2.1,top],[[3.45,7.6],[3.45,-2.2],[2.1,-2.2],[2.1,2.1],[-2.1,2.1]])
 for(const a of [-1,1])for(const b of [-1,1])piece(a*2.3,b*2.3,.45,.45,top-.3,0,iron)
 for(const a of [-1,1]){
   piece(a*2.3,0,.12,4.6,.12,1.7,iron,false);piece(0,a*2.3,4.6,.12,.12,1.7,iron,false)
 }
 piece(0,0,5.6,5.6,.3,top-.3,footing)
 // The tank stands in the middle with a walk all round it.
 round(0,0,1.7,1.7,2.6,top,accent);m.hidden(0,0,2.8,2.8,2.6,top)
 for(const h of [.5,1.9])round(0,0,1.75,1.75,.12,top+h,iron)
 round(0,0,1.9,.2,.9,top+2.6,iron)
 piece(0,1.72,.5,.08,.6,top+.5,cream,false)
 // Rails, open at the landing where the stair arrives.
 piece(0,-2.75,5.6,.1,1,top,iron);piece(0,2.75,5.6,.1,1,top,iron)
 piece(-2.75,0,.1,5.6,1,top,iron);piece(2.75,.6,.1,4.4,1,top,iron)
 flight(m,3.45,5.6,1.3,18,iron,true)
 piece(3.45,-2.2,1.3,1.2,.2,top-.2,iron)
 piece(3.45,-2.85,1.3,.1,1,top,iron);piece(4.05,-2.2,.1,1.2,1,top,iron)
 for(const k of [6,10,14,18])piece(3.45,5.6-.4*(k-.5),.14,.14,.2*k+1.4,-1.6,iron)
 for(const a of [-1,1])piece(3.45+a*.55,-2.7,.14,.14,top+1.4,-1.6,iron)
}

// A white tower with two red bands and a lamp room. It is not climbed.
export function lighthouse(kit,[stone,accent],x,y,z,side){
 const m=maker(kit,x,y,z,side,stone,accent),{piece,round}=m,tall=11.2,r=h=>2.3-.8*h/tall
 kit.solids.push([x,y+tall/2-1,z,3.4,tall+2,3.4])
 m.mark(kit.solids.at(-1),'lighthouse',[-2.8,2.8,-2.8,2.8])
 piece(0,0,5.4,5.4,2.24,-2,footing)
 round(0,0,r(0),r(tall),tall,.24,white)
 for(const h of [2.8,7])round(0,0,r(h)+.03,r(h+1.3)+.03,1.3,.24+h,red)
 round(0,0,2,2,.22,tall+.24,iron);round(0,0,1.95,1.95,.07,tall+1.3,iron)
 for(let k=0;k<8;k++){
   const a=k*Math.PI/4
   piece(1.9*Math.cos(a),1.9*Math.sin(a),.07,.07,.9,tall+.44,iron,false)
 }
 piece(0,0,1.5,1.5,1.7,tall+.46,cream,false,1.9)
 for(const a of [-1,1])for(const b of [-1,1])piece(a*.76,b*.76,.1,.1,1.7,tall+.46,iron,false)
 round(0,0,1.35,.1,1.1,tall+2.16,red);piece(0,0,.08,.08,.8,tall+3.2,iron,false)
 // A door toward the middle of the map and two small windows above it.
 piece(0,2.22,1,.16,2,.24,iron,false)
 for(const h of [4.6,8.6])piece(0,r(h)-.02,.4,.1,.7,h,iron,false,.24)
}

// Two stone piers and a stepped arch over a way wide enough to drive through.
export function gateway(kit,[stone,accent],x,y,z,side){
 const m=maker(kit,x,y,z,side,stone,accent),{piece,mass}=m
 m.mark(mass(-2.9,0,1.8,2.4,7,-2,stone),'gateway',[-4.1,4.1,-1.5,1.5])
 mass(2.9,0,1.8,2.4,7,-2,stone)
 piece(0,0,7.6,2.4,1.2,4.2,stone)
 for(const a of [-1,1]){
   piece(a*1.7,0,.6,2.4,.4,3.4,stone);piece(a*1.35,0,1.3,2.4,.4,3.8,stone)
   piece(a*2.9,0,2.1,2.7,2.4,-2,footing,false)
   for(const b of [-1,1])piece(a*2.9,b*1.23,.5,.08,1.6,1.4,accent,false)
 }
 piece(0,0,8.2,2.8,.25,5.4,accent,false)
 for(const u of [-3.4,-1.7,0,1.7,3.4])piece(u,0,.9,2.4,.5,5.65,stone,false)
 for(const b of [-1,1])piece(0,b*1.23,.7,.08,1.1,4.25,accent,false)
}

// A lattice mast on a concrete base with a red lamp, and a hut beside it.
export function mast(kit,[stone,accent],x,y,z,side){
 const m=maker(kit,x,y,z,side,stone,accent),{piece,mass}=m
 m.mark(mass(0,0,2.4,2.4,3,-2,concrete),'mast',[-1.6,3.9,-1.6,1.6])
 m.hidden(0,0,1.5,1.5,21,1)
 for(const [half,from,to] of [[.7,1,9],[.5,9,16],[.3,16,22]]){
   for(const a of [-1,1])for(const b of [-1,1])piece(a*half,b*half,.12,.12,to-from,from,red,false)
   for(let h=from+1;h<=to;h+=2)for(const a of [-1,1]){
     piece(a*half,0,.08,2*half,.08,h,h%4<2?white:red,false);piece(0,a*half,2*half,.08,.08,h,h%4<2?white:red,false)
   }
 }
 piece(0,0,.08,.08,2.6,22,iron,false);piece(0,0,.3,.3,.3,24.6,0xff5a44,false,2)
 for(const [a,h] of [[1,14],[-1,17.5]])piece(a*.75,0,.5,.9,.9,h,white,false)
 piece(2.8,0,2,1.6,4.2,-2,stone);piece(2.8,0,2.3,1.9,.16,2.2,accent,false)
 piece(2.8,.82,.8,.06,1.7,0,iron,false)
}

// A round stone basin with a pillar, an upper bowl and water in both.
export function fountain(kit,[stone,accent],x,y,z,side){
 const m=maker(kit,x,y,z,side,stone,accent),{mass,round}=m
 m.mark(mass(0,0,.8,.8,4.4,-2,stone),'fountain',[-2.8,2.8,-2.8,2.8])
 round(0,0,2.7,2.7,1.6,-1,stone);round(0,0,2.35,2.35,.04,.6,water)
 m.hidden(0,0,5.3,2.2,1.6,-1);m.hidden(0,0,2.2,5.3,1.6,-1);m.hidden(0,0,3.8,3.8,1.6,-1)
 round(0,0,.6,1.2,.4,2.4,stone);round(0,0,1.05,1.05,.04,2.8,water)
 round(0,0,.25,0,.7,2.8,accent)
 round(0,0,.62,.62,.18,.6,accent)
}

// Three for each kind of place, in the order they are tried.
export const sets={
 stone:[lookout,gateway,fountain],urban:[lookout,fountain,watertower],
 coast:[lighthouse,watertower,fountain],port:[lighthouse,watertower,gateway],
 ridge:[mast,lookout,gateway],valley:[watertower,gateway,lookout]
}
// The ground each needs: [west, east, near, far] from its centre, with the
// side it faces at `far`; how far before that the ground must meet the foot
// of its stair; and how much the ground under it may fall away from its base.
// A gateway needs the way through it kept clear on both sides as well.
export const ground=new Map([
 [lookout,[-3.3,3.3,-4.1,6.9,2,1.2]],[watertower,[-3.1,4.2,-3.1,6.9,2,1]],[lighthouse,[-2.8,2.8,-2.8,2.8,0,1.2]],
 [gateway,[-4.1,4.1,-6.5,6.5,0,1]],[mast,[-1.6,3.9,-1.6,1.6,0,1.2]],[fountain,[-2.8,2.8,-2.8,2.8,0,.5]]
])
