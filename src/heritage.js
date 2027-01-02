// Real Lebanese monuments and natural features on the connected maps, each
// modelled here from general knowledge of the place and stood at its real
// position, or as near to it as the roads and towns of the map data leave
// room. The shapes are our own simplifications, not surveys.
// Every one is built around (x,z) in one of four quarter turns, with its
// floor at y. Local u runs along the front and v out of it: turn 0 faces
// south (+z), 1 east, 2 north, 3 west. Solids are made here so the room
// server, bots and browsers agree; only a drawing kit is given any paint.
import * as T from 'three/webgpu'
import {solidPart,solidRound} from './scenery.js'
import {layerOf as L,spans,flats} from './skin-pack.js'

const gold=0xdcc492,pale=0xdacdb4,grey=0xbfb29c,dark=0x3a3129,white=0xeeebe4,sand=0xd2bd98,rough=0xc4a987,cliff=0xb59a78
function tools(kit,x,y,z,turn,ground){
 const c=[1,0,-1,0][turn],s=[0,1,0,-1][turn],odd=turn&1,angle=turn*Math.PI/2,paint=!!kit.skin
 const at=(u,v)=>[x+u*c+v*s,z-u*s+v*c]
 // The ground under a local point, measured from the floor.
 const soil=(u,v)=>{const [px,pz]=at(u,v);return ground(px,pz)-y}
 // A shape made in the local frame, turned and set down with its origin at (u,v), h over the floor.
 const put=(g,u,v,h,layer,color,turns=0)=>{const [px,pz]=at(u,v);kit.skin(g.rotateY(angle),px,y+h,pz,color,layer,turns)}
 // solid: 0 drawn only, 1 part of the shared mesh collider, 2 a box of its own. A layer under 0 is not drawn.
 function block(u,v,w,d,h,base,layer,color,solid=1){
   const [px,pz]=at(u,v),W=odd?d:w,D=odd?w:d,py=y+base+h/2
   if(paint&&layer>=0)kit.skin(new T.BoxGeometry(W,h,D),px,py,pz,color,layer)
   if(solid===2){kit.solids.push([px,py,pz,W,h,D]);return kit.solids.at(-1)}
   if(solid)solidPart(kit,px,py,pz,W,h,D)
 }
 function drum(u,v,r,top,h,base,layer,color,solid=1,sides=16){
   const [px,pz]=at(u,v),py=y+base+h/2
   if(paint&&layer>=0)kit.skin(new T.CylinderGeometry(top,r,h,sides),px,py,pz,color,layer,Math.max(1,Math.round(2*Math.PI*Math.max(r,top)/spans[layer])))
   if(solid)solidRound(kit,px,py,pz,r+top,h)
 }
 // A fluted shaft on a moulded base under a spreading capital and a square abacus.
 function column(u,v,r,h,base,color,broken=0){
   const tall=broken||h
   const [cx,cz]=at(u,v)
   solidRound(kit,cx,y+base+tall/2,cz,2*r,tall)
   if(!paint)return
   block(u,v,2.7*r,2.7*r,.4*r,base,L.stone,color,0)
   drum(u,v,1.3*r,1.12*r,.32*r,base+.4*r,L.stone,color,0)
   const foot=.72*r,head=broken?0:1.25*r,run=tall-foot-head,n=24,points=[],turnsOf=[],faces=[]
   for(let ring=0;ring<2;ring++)for(let i=0;i<=n;i++){
     const a=i/n*2*Math.PI,rr=(ring?.87:1)*r*(i%2?.9:1)
     points.push(rr*Math.sin(a),ring?run/2:-run/2,rr*Math.cos(a));turnsOf.push(i/n,ring)
   }
   for(let i=0;i<n;i++)faces.push(i+n+1,i,i+n+2,i,i+1,i+n+2)
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setAttribute('uv',new T.Float32BufferAttribute(turnsOf,2))
   g.setIndex(faces);g.computeVertexNormals()
   put(g,u,v,base+foot+run/2,L.stone,color,3)
   if(broken){drum(u,v,.87*r,.8*r,.12,base+tall-.12,L.stone,color,0);return}
   drum(u,v,.9*r,1.3*r,.95*r,base+h-head,L.stone,color,0)
   block(u,v,2.75*r,2.75*r,.3*r,base+h-.3*r,L.stone,color,0)
 }
 // Merlons along a wall top from (u0,v0) to (u1,v1), which differ in one coordinate only.
 function merlons(u0,v0,u1,v1,base,thick,layer,color,size=1){
   const along=Math.abs(u1-u0)>Math.abs(v1-v0),length=along?u1-u0:v1-v0,n=Math.max(1,Math.round(Math.abs(length)/(1.7*size)))
   for(let k=0;k<n;k++){
     const t=(k+.5)/n,u=along?u0+length*t:u0,v=along?v0:v0+length*t
     block(u,v,along?size:thick,along?thick:size,.9*size,base,layer,color)
   }
 }
 // A straight curtain wall with its battlements, F deep below the floor.
 function wall(u0,v0,u1,v1,h,thick,layer,color,F){
   const along=Math.abs(u1-u0)>Math.abs(v1-v0)
   block((u0+u1)/2,(v0+v1)/2,along?Math.abs(u1-u0):thick,along?thick:Math.abs(v1-v0),h+F,-F,layer,color)
   merlons(u0,v0,u1,v1,h,thick,layer,color)
 }
 function tower(u,v,w,d,h,layer,color,F){
   block(u,v,w,d,h+F,-F,layer,color)
   block(u,v,w+.6,d+.6,.5,h-.5,layer,color,0)
   const a=w/2+.05,b=d/2+.05
   merlons(u-a,v-b,u+a,v-b,h,.5,layer,color);merlons(u-a,v+b,u+a,v+b,h,.5,layer,color)
   merlons(u-a,v-b+1,u-a,v+b-1,h,.5,layer,color);merlons(u+a,v-b+1,u+a,v+b-1,h,.5,layer,color)
 }
 function turret(u,v,r,h,layer,color,F){
   drum(u,v,r,r*.96,h+F,-F,layer,color)
   drum(u,v,r*.96,r+.35,.7,h-.7,layer,color,0)
   for(let k=0;k<8;k++){const a=k*Math.PI/4+.39;block(u+r*Math.cos(a),v+r*Math.sin(a),.9,.9,.9,h,layer,color)}
 }
 // A wall w wide and h tall, t thick, pierced by an arched way `open` wide
 // whose crown is `crown` over the floor. The wall runs along u.
 function portal(u,v,w,h,t,open,crown,layer,color,F,pointed=false){
   const r=open/2,spring=crown-(pointed?1.25*r:r),side=(w-open)/2
   for(const k of [-1,1])block(u+k*(r+side/2),v,side,t,h+F,-F,-1,color)
   block(u,v,open,t,h-crown+.3,crown-.3,-1,color)
   for(const k of [-1,1])block(u+k*r*.8,v,r*.4,t,crown-spring-.3,spring+.3,-1,color)
   if(!paint)return
   const face=new T.Shape()
   face.moveTo(-w/2,-F);face.lineTo(-r,-F);face.lineTo(-r,spring)
   if(pointed){face.quadraticCurveTo(-r,spring+.8*r,0,crown);face.quadraticCurveTo(r,spring+.8*r,r,spring)}
   else face.absarc(0,spring,r,Math.PI,0,true)
   face.lineTo(r,-F);face.lineTo(w/2,-F);face.lineTo(w/2,h);face.lineTo(-w/2,h);face.closePath()
   put(new T.ExtrudeGeometry(face,{depth:t,bevelEnabled:false,curveSegments:10}).translate(0,0,-t/2),u,v,0,layer,color)
 }
 // Steps .2 high and .4 deep going down from `top` at v0 toward +v (or -v
 // with dir -1) until they meet the ground. Returns where the foot is.
 // Inside a paved court they stop at `floor` instead.
 function flight(u,v0,width,top,layer,color,F,dir=1,most=70,along=false,floor=null){
   let k=1
   for(;k<=most;k++){
     const v=v0+dir*.4*(k-.5),tread=top-.2*k,h=tread+F
     if(h<=.2)break
     const [a,b]=along?[v,u]:[u,v]
     block(a,b,along?.4:width,along?width:.4,h,-F,layer,color)
     if(tread<=(floor??soil(a,b))+.12)break
   }
   return v0+dir*(.4*k+1.1)
 }
 // Low walls either side of a flight, stepping down with it.
 function cheeks(u,v0,foot,half,top,layer,color,F){
   const length=foot-1.1-v0,n=Math.max(1,Math.ceil(length/2.4))
   for(let k=0;k<n;k++){
     const a=v0+length*k/n,b=v0+length*(k+1)/n
     for(const side of [-1,1])block(u+side*half,(a+b)/2,.8,b-a,top-.5*(a-v0)+.7+F,-F,layer,color)
   }
 }
 // What the first solid records, as the generic landmarks do: the ground
 // covered, the case at the top and the way a walker takes to it.
 function mark(solid,kind,[u0,u1,v0,v1],perch,way){
   const [ax,az]=at(u0,v0),[bx,bz]=at(u1,v1)
   solid.mark={kind,rect:[Math.min(ax,bx)-solid[0],Math.max(ax,bx)-solid[0],Math.min(az,bz)-solid[2],Math.max(az,bz)-solid[2]]}
   if(perch){
     const [px,pz]=at(perch[0],perch[1])
     solid.mark.perch=[px-solid[0],y+perch[2]-solid[1],pz-solid[2]]
     solid.mark.way=way.map(([u,v])=>{const [wx,wz]=at(u,v);return [wx-solid[0],wz-solid[2]]})
   }
 }
 return {at,soil,put,block,drum,column,merlons,wall,tower,turret,portal,flight,cheeks,mark,paint,kit,y}
}
// A weathered crag: rings of uneven radius stacked from `low` to `high` and
// closed top and bottom, faceted so each face takes the cliff photo flat.
function crag(rx,rz,low,high,seed,taper=.55,rings=9,sides=18){
 const ring=[],wave=(a,k)=>Math.sin(a*3+seed+k*.9)*.11+Math.sin(a*7+seed*2.3+k*1.7)*.06+Math.sin(a*2-seed+k*.4)*.08
 for(let k=0;k<=rings;k++){
   const t=k/rings,grow=1-taper*t*t+.1*Math.sin(t*5+seed),row=[]
   for(let i=0;i<sides;i++){
     const a=i/sides*2*Math.PI,r=grow*(1+wave(a,k))
     row.push([rx*r*Math.cos(a),low+(high-low)*t+(k===rings?.5*Math.sin(a*2+seed):0),rz*r*Math.sin(a)])
   }
   ring.push(row)
 }
 const points=[]
 const tri=(a,b,c)=>points.push(...a,...b,...c)
 for(let k=0;k<rings;k++)for(let i=0;i<sides;i++){
   const j=(i+1)%sides,a=ring[k][i],b=ring[k][j],c=ring[k+1][i],d=ring[k+1][j]
   tri(a,c,b);tri(b,c,d)
 }
 const top=[0,high+.4,0],bottom=[0,low,0]
 for(let i=0;i<sides;i++){const j=(i+1)%sides;tri(top,ring[rings][j],ring[rings][i]);tri(bottom,ring[0][i],ring[0][j])}
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(points,3))
 g.computeVertexNormals()
 return g
}
// One level tier of an old cedar: an uneven plate of needles, dark below,
// white with snow above where the grove stands in it.
function bough(r,phase,snow){
 const points=[],colors=[],faces=[],top=new T.Color(snow?0xeef2f6:0x4f7a4a),under=new T.Color(0x1c3f35),rim=new T.Color(snow?0xc9d6cf:0x35603f),n=9
 const add=(p,c)=>{points.push(...p);colors.push(c.r,c.g,c.b)}
 add([0,.55,0],top);add([0,-.3,0],under)
 for(let i=0;i<n;i++){
   const a=i/n*2*Math.PI+phase,rr=r*(.8+.2*Math.sin(3*a+phase*5)),p=[rr*Math.cos(a),-.12+.1*Math.sin(2*a),rr*Math.sin(a)]
   add(p,rim);add(p,under)
 }
 for(let i=0;i<n;i++){const j=(i+1)%n;faces.push(0,2+2*j,2+2*i,1,3+2*i,3+2*j)}
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 g.setIndex(faces);g.computeVertexNormals();g.userData.crown=true
 return g
}

// The six standing columns of the Temple of Jupiter at Baalbek, under their
// entablature on the podium, with a stair up its south side.
function jupiter(t,F){
 const {block,column,flight,cheeks,mark}=t,top=4
 const base=block(0,-1,31,10,top+F,-F,L.blocks,gold,2)
 block(0,-1,31.8,10.8,.5,-.1,L.ashlar,gold,0)
 for(let k=0;k<6;k++)column(-12+4.8*k,-3,1.1,18,top,gold)
 block(0,-3,27,2.7,1.5,top+18,L.ashlar,gold);block(0,-3,26.6,2.4,1.5,top+19.5,L.stone,gold)
 block(0,-3,28,3.5,.9,top+21,L.ashlar,gold)
 for(let k=0;k<13;k++)block(-12+2*k,-3,.7,3.7,.45,top+20.55,L.stone,gold,0)
 // Fallen drums and a cornice block lie on the terrace and beside it.
 block(9,1.5,3.2,1.6,1.2,top,L.ashlar,gold);block(-17.5,-2,2.4,2.2,1.4,0,L.stone,gold)
 const foot=flight(0,4,9,top,L.ashlar,gold,F)
 cheeks(0,4,foot,4.9,top,L.blocks,gold,F)
 mark(base,'jupiter',[-17,17,-7,foot-.6],[0,1.5,top],[[0,foot],[0,3.6],[0,1.5]])
}
// The Temple of Bacchus: a tall cella inside a ring of columns on a platform.
function bacchus(t,F){
 const {block,column,portal,flight,cheeks,mark}=t,top=2.6,h=13,hw=9,hd=16
 const base=block(0,0,2*hw+3,2*hd+3,top+F,-F,L.blocks,gold,2)
 block(0,0,2*hw+3.8,2*hd+3.8,.45,-.1,L.ashlar,gold,0)
 // The cella: three walls, and the great doorway in the fourth.
 const cw=6.2,cd=12.5,wall=h+2.6
 block(-cw,-1,1.5,2*cd,wall,top,L.blocks,gold);block(cw,-1,1.5,2*cd,wall,top,L.blocks,gold)
 block(0,-1-cd+.75,2*cw+1.5,1.5,wall,top,L.blocks,gold)
 portal(0,-1+cd-.75,2*cw+1.5,wall,1.5,4.6,9.5,L.blocks,gold,-top)
 for(const k of [-1,1])for(let i=0;i<4;i++)block(k*(cw-.9),-10+6.2*i,.5,1.6,7,top+1,L.stone,gold,0)
 // The peristyle. Three columns of the south flank have fallen.
 const spots=[]
 for(let i=0;i<6;i++){spots.push([-hw+3.6*i,hd]);spots.push([-hw+3.6*i,-hd])}
 for(let i=1;i<9;i++){spots.push([-hw,-hd+32*i/9]);spots.push([hw,-hd+32*i/9])}
 for(const [n,[u,v]] of spots.entries())column(u,v,.85,h,top,gold,u===hw&&n>20&&n<28?2.4+n%3:0)
 const beam=(u,v,w,d)=>{block(u,v,w,d,1.2,top+h,L.ashlar,gold);block(u,v,w+(w>d?0:.7),d+(w>d?.7:0),.8,top+h+1.2,L.stone,gold)}
 beam(0,hd,2*hw+2.2,2.2);beam(0,-hd,2*hw+2.2,2.2);beam(-hw,0,2.2,2*hd-2.2);beam(hw,-hd/2-2,2.2,hd-6)
 const foot=flight(0,hd+1.5,11,top,L.ashlar,gold,F)
 cheeks(0,hd+1.5,foot,5.9,top,L.blocks,gold,F)
 mark(base,'bacchus',[-hw-2.2,hw+2.2,-hd-2.2,foot-.6],[0,-8,top],[[0,foot],[0,hd+1],[0,-8]])
}
// The Pigeon Rocks off Raouche: a great stack pierced by a sea arch, and a
// lesser one beside it. The floor is the waterline.
function pigeon(t,F){
 const {block,put,mark,paint}=t,rock=cliff,h=31
 const first=block(-9.5,0,8,13,17+F,-F,-1,rock,2)
 block(9.5,0,8,13,17+F,-F,-1,rock,2);block(0,0,26,13,h-13,13,-1,rock,2)
 block(-32,7,9,8,15+F,-F,-1,rock,2);block(-32,7,5,4.5,7,15,-1,rock,2)
 mark(first,'pigeon',[-40,16,-9,14])
 if(!paint)return
 put(crag(5.6,8.6,-F,15,1.3,.12,6),-9.5,0,0,L.rock,rock);put(crag(5.6,8.6,-F,15,4.1,.12,6),9.5,0,0,L.rock,rock)
 put(crag(16.5,8.8,11.5,h,2.2,.3,7,22),0,0,0,L.rock,rock)
 put(crag(6.6,5.6,-F,23,5.7,.75,8,14),-32,7,0,L.rock,rock)
 // Scrub on the flat top.
 put(new T.CylinderGeometry(9,11.5,.5,14),0,0,h+.3,L.stone,0x6e7f4d,1)
}
// The Cedars of God above Bsharri: old flat-topped cedars inside a low dry
// stone wall with a way in on two sides.
function cedars(t,F,{snow}){
 const {block,drum,mark,at,soil,kit,y,paint}=t,hw=24,stone=rough
 // The wall follows the ground in four metre lengths, open at the two gates.
 const first=block(-hw,-hw,1.2,1.2,4.6,soil(-hw,-hw)-3,L.rubble,stone,2)
 for(let k=0;k<12;k++){
   const a=-hw+4*k+2
   for(const side of [-hw,hw]){
     block(side,a,1,4.2,4.3,soil(side,a)-3,L.rubble,stone)
     if(Math.abs(a)>3)block(a,side,4.2,1,4.3,soil(a,side)-3,L.rubble,stone)
   }
 }
 for(const v of [-hw,hw])for(const k of [-1,1])block(k*4.4,v,1.4,1.4,5.4,soil(k*4.4,v)-3,L.rubble,stone)
 let seed=961
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 for(let i=0;i<4;i++)for(let j=0;j<4;j++){
   const u=-16.5+11*i+(rnd()-.5)*4,v=-16.5+11*j+(rnd()-.5)*4,tall=11+rnd()*7,r=.5+rnd()*.35,spread=4.6+rnd()*2.4
   if(Math.abs(u)<4&&Math.abs(v)>14)continue
   const g=soil(u,v)
   drum(u,v,r*1.25,r*.7,tall+1.5,g-1.5,L.bark,flats.bark,1,10)
   if(!paint)continue
   const [px,pz]=at(u,v)
   // No more draws from the sequence here: the server, which draws nothing, must place the same trunks.
   for(let k=0;k<5;k++)kit.add(bough(spread*(1-.17*k),i*1.7+j*2.9+k*1.3,snow).scale(1,1+.25*k,1),px,y+g+tall*(.4+.15*k),pz)
 }
 mark(first,'cedars',[-hw-1,hw+1,-hw-1,hw+1])
}
// A walled castle. Every one shares this plan and differs in what it is told:
// a curtain with battlements, square or round towers, an arched gate in the
// front wall reached by steps, and a keep whose terrace is climbed by a stair.
function castle(t,F,kind,{hw,hd,h=8,thick=1.6,layer=L.blocks,color=sand,towers=[],gate={u:0,open:3.4,crown:4.6},keep,ruin=0,lane=hd-thick-1.2,extra}){
 const {block,wall,tower,turret,portal,flight,mark,merlons}=t
 const gw=gate.w||8,gh=h+2.5
 // The front wall either side of the gatehouse, the gatehouse itself, then the other three.
 const first=block(gate.u-gw/2-(gate.u-gw/2+hw)/2,hd,gate.u-gw/2+hw,thick,h+F,-F,layer,color,2)
 merlons(-hw,hd,gate.u-gw/2,hd,h,thick,layer,color)
 wall(gate.u+gw/2,hd,hw,hd,h,thick,layer,color,F)
 portal(gate.u,hd,gw,gh,thick+1.2,gate.open,gate.crown,layer,color,F,gate.pointed)
 merlons(gate.u-gw/2,hd+.6,gate.u+gw/2,hd+.6,gh,.6,layer,color)
 wall(-hw,-hd,hw,-hd,h-ruin,thick,layer,color,F)
 wall(-hw,-hd,-hw,hd,h,thick,layer,color,F);wall(hw,-hd,hw,hd,h-ruin/2,thick,layer,color,F)
 for(const [u,v,size,tall,round] of towers)(round?turret(u,v,size,tall,layer,color,F):tower(u,v,size,size,tall,layer,color,F))
 // The court is paved up to the floor, and the gate passage with it.
 block(0,0,2*hw-thick,2*hd-thick,F+.02,-F,L.ashlar,pale)
 block(gate.u,hd+.1,gw,thick+1,F+.02,-F,L.ashlar,pale)
 const foot=gate.foot??flight(gate.u,hd+thick/2+.6,gate.open-.2,0,layer,color,F)
 let perch,way
 if(keep){
   const {u,v,w,d,terrace,tall}=keep
   block(u,v,w,d,terrace+F,-F,layer,color)
   if(tall){
     tower(u,v-d/2+d*.3,w*.62,d*.6,terrace+tall,layer,color,F)
     block(u,v-d/2+d*.6+.05,1.3,.12,2.2,terrace,L.metal,dark,0)
   }
   // A parapet round the terrace, open where the stair lands.
   const a=w/2-.25,b=d/2-.25,side=u+w/2+.75
   block(u,v+b,w,.5,1,terrace,layer,color);block(u-a,v,.5,d,1,terrace,layer,color)
   block(u+a,v-1.1,.5,d-2.2,1,terrace,layer,color)
   // The stair climbs along the east face to a landing at the front corner.
   block(side,v+d/2-1.1,1.5,2.2,terrace+F,-F,layer,color)
   const end=flight(side,v+d/2-2.2,1.5,terrace,layer,color,F,-1,80,false,.02)
   // A wall along its open side. The walker goes round the end of it.
   block(side+.85,(v+d/2+end+1.1)/2,.2,v+d/2-end-1.1,terrace+1+F,-F,layer,color)
   perch=[u+w/2-1.4,v+d/2-1.2,terrace]
   // In at the gate, along the lane inside the front wall, round the end of the stair wall and up.
   way=[[gate.u,foot],[gate.u,lane],[side+2.2,lane],[side+2.2,end],[side,end],[side,v+d/2-1.1],perch]
 }
 extra?.(t,F)
 mark(first,kind,[-hw-5,hw+5,-hd-5,foot-.6],perch,way)
}
const corners=(hw,hd,size,tall,round)=>[[-hw,-hd],[hw,-hd],[-hw,hd],[hw,hd]].map(([u,v])=>[u,v,size,tall,round])
// The Crusader castle of Byblos: a square curtain with corner towers round a massive keep.
const byblos=(t,F)=>castle(t,F,'byblos',{hw:21,hd:19,h:8,towers:[...corners(21,19,7.5,11),[0,-19,7,10.5]],gate:{u:-8,open:3.4,crown:4.8,pointed:true},
 keep:{u:3,v:-2,w:15,d:15,terrace:6.4,tall:7.5}})
// Tibnin castle (Toron): a wide ward on its hilltop ringed by round towers.
const tibnin=(t,F)=>castle(t,F,'tibnin',{hw:25,hd:19,h:8.5,layer:L.rubble,color:rough,towers:[...corners(25,19,4.2,11.5,true),[-8,-19,3.6,10.5,true],[9,-19,3.6,10.5,true],[-25,0,3.6,10.5,true],[25,0,3.6,10.5,true]],
 gate:{u:6,open:3.6,crown:5,w:9},keep:{u:-11,v:-6,w:12,d:13,terrace:5.2}})
// The Citadel of Raymond de Saint-Gilles over Tripoli: a long wall of many square towers.
const tripoli=(t,F)=>castle(t,F,'tripoli',{hw:34,hd:17,h:10,towers:[...corners(34,17,8,13),[-17,-17,7,12.5],[0,-17,7,12.5],[17,-17,7,12.5],[-20,17,6.5,12.5],[20,17,6.5,12.5],[-34,0,7,12.5],[34,0,7,12.5]],
 gate:{u:0,open:3.8,crown:5.4,w:11,pointed:true},lane:11.8,keep:{u:18,v:-4,w:16,d:14,terrace:6.8,tall:6}})
// Beaufort (Qalaat al-Shaqif): a narrow ruin along its ridge over the Litani,
// broken walls of uneven height on a skirt of living rock.
const beaufort=(t,F)=>castle(t,F,'beaufort',{hw:29,hd:12,h:9,ruin:3.5,layer:L.rubble,color:rough,towers:[[-29,-12,8,13],[29,12,7,8],[29,-12,7,6.5],[-1,-12,6.5,11],[14,-12,6.5,7.5]],
 gate:{u:14,open:3.2,crown:4.6,pointed:true},keep:{u:-17,v:1,w:14,d:13,terrace:6,tall:6.5},
 extra({put,paint},F){if(paint)for(const k of [-1,1])put(crag(19,15.5,-F,-.4,3.1+k,.3,5,16),k*15,0,0,L.rock,cliff)}})
// The Sea Castle of Sidon on its islet, joined to the shore by a causeway of
// arches. The floor is two metres over the water; `reach` is how far the
// causeway runs out of the gate to the land.
function sidon(t,F,{reach=60}){
 const from=13.8+1.4
 castle(t,F,'sidon',{hw:20,hd:13,h:7,towers:[[-20,-13,9,12.5],[20,13,4.6,10,true],[20,-13,6,8.5],[-20,13,6,8.5]],gate:{u:4,open:3.4,crown:4.6,pointed:true,foot:from+reach+2},
  keep:{u:-9,v:-3,w:12,d:12,terrace:5.2},
  extra({block,drum,put,flight,paint},F){
    // The islet, a small domed mosque in the ward, and the causeway.
    block(0,0,47,33,F-.3,-F,L.rock,cliff)
    block(9,-5,7,7,4.4,0,L.plaster,white);drum(9,-5,3,3,.5,4.4,L.plaster,white,0)
    if(paint)put(new T.SphereGeometry(2.9,14,8,0,Math.PI*2,0,Math.PI/2),9,-5,4.9,L.plaster,white,1)
    const span=7
    block(4,(from+reach-.8)/2,4.6,from+reach+.8,.7,-.7,L.blocks,sand)
    flight(4,from+reach,4.6,0,L.blocks,sand,F)
    for(const k of [-1,1])block(4+k*2.5,from+reach/2,.4,reach,.9,0,L.blocks,sand)
    for(let v=from+span/2;v<from+reach;v+=span){
      block(4,v,4.8,1.6,F-.7,-F,L.blocks,sand)
      if(paint&&v+span<from+reach+1){
        const face=new T.Shape(),r=span/2-.8
        face.moveTo(-span/2,-2.6);face.lineTo(-r,-2.6);face.absarc(0,-2.6,r,Math.PI,0,true);face.lineTo(span/2,-2.6);face.lineTo(span/2,0);face.lineTo(-span/2,0);face.closePath()
        put(new T.ExtrudeGeometry(face,{depth:4.6,bevelEnabled:false,curveSegments:8}).translate(0,0,-2.3).rotateY(Math.PI/2),4,v+span/2,-.7,L.blocks,sand)
      }
    }
  }})
}
// Tyre, Al-Bass: the monumental arch over the Roman road and its colonnades.
function tyre(t,F){
 const {block,column,portal,flight,mark}=t,h=15
 const first=block(-6.6,0,4.6,4,h+F,-F,-1,gold,2)
 portal(0,0,17.8,h,4,8.6,11.2,L.blocks,pale,F)
 for(const k of [-1,1]){
   block(k*6.6,0,5.4,4.8,.9,4.2,L.stone,pale,0);block(k*6.6,0,5.4,4.8,.9,10.6,L.stone,pale,0)
   block(k*6.6,2.1,1.9,.3,2.8,5.6,L.stone,dark,0);block(k*6.6,-2.1,1.9,.3,2.8,5.6,L.stone,dark,0)
 }
 block(0,0,18.8,4.9,1,h,L.stone,pale);block(0,0,17.2,3.6,1.6,h+1,L.ashlar,pale)
 // The paved road, with steps down at each end where the ground falls away, and a colonnade either side, some columns broken short.
 block(0,0,8,62,F+.04,-F,L.ashlar,grey)
 const south=flight(0,31,8,.04,L.ashlar,grey,F),north=flight(0,-31,8,.04,L.ashlar,grey,F,-1)
 for(const k of [-1,1])for(let i=0;i<14;i++){
   const v=-29+i*4.3+(i>6?3:0)
   column(k*6.2,v,.55,7.6,0,pale,(i*7+(k>0?3:0))%5===0?1.8+i%3:0)
 }
 for(const k of [-1,1])for(const [v,d] of [[-20.4,13.5],[17.6,9.2]]){block(k*6.2,v,1.5,d,.8,7.6,L.ashlar,pale);block(k*6.2,v,1.8,d+.3,.5,8.4,L.stone,pale,0)}
 mark(first,'tyre',[-9.6,9.6,north+.6,south-.6])
}
// Our Lady of Lebanon at Harissa: a white statue with open arms on a stone
// cone, climbed by a stair that winds round it.
function harissa(t,F){
 const {block,drum,put,flight,mark,paint}=t,h=18,r0=9.2,r1=3.1,rad=q=>r0+(r1-r0)*q/h
 const first=block(0,0,4,4,h+F,-F,-1,white,2)
 for(let k=0;k<9;k++)drum(0,0,rad(2*k+1)-.2,rad(2*k+1)-.2,2+(k?0:F),2*k-(k?0:F),-1,white)
 if(paint)put(new T.CylinderGeometry(r1,r0+.1,h+F,28).translate(0,(h-F)/2,0),0,0,0,L.blocks,pale,19)
 drum(0,0,r1+.5,r1+.5,.5,h-.5,L.blocks,pale,0,20)
 // The stair: it leaves the ground on the front and winds up two and a half turns.
 const steps=h/.2,way=[]
 let a=Math.PI/2
 for(let k=0;k<steps;k++){
   const top=.2*(k+1),r=rad(top)+.95
   a+=.78/r
   const u=r*Math.cos(a),v=r*Math.sin(a)
   block(u,v,2.3,2.3,k?2.2:top+F,k?top-2.2:-F,L.blocks,pale)
   if(k%2===0)way.push([u,v])
 }
 // A few steps down the front where the ground falls away from the floor.
 const start=[way[0][0],flight(way[0][0],way[0][1]+1.15,2.3,.2,L.blocks,pale,F)]
 // The case waits on the cone top, between the last step and the statue.
 const end=way.at(-1),perch=[end[0]*.6,end[1]*.6,h]
 mark(first,'harissa',[-r0-3.4,r0+3.4,-r0-3.4,r0+3.4],perch,[start,...way,perch])
 // The statue: a plinth, the robed figure, open arms and a crown.
 drum(0,0,1.5,1.3,1.6,h,L.plaster,white,1,12)
 drum(0,0,1.05,.5,5,h+1.6,L.plaster,white,1,12)
 if(!paint)return
 put(new T.SphereGeometry(.62,12,9),0,0,h+7.4,L.plaster,white,1)
 drum(0,0,.75,.55,1.2,h+6,L.plaster,white,0,10)
 for(const k of [-1,1])put(new T.BoxGeometry(2.1,.34,.4).rotateZ(-k*.55).translate(k*1.15,0,.25),0,0,h+5.7,L.plaster,white)
 put(new T.CylinderGeometry(.5,.42,.32,10),0,0,h+8.05,L.metal,0xb08c3a,1)
}
// Mseilha fort on its lone rock by the Nahr el-Jaouz: two blocks of thick
// wall crowning a crag, with a stair cut up the rock face.
function mseilha(t,F){
 const {block,put,merlons,flight,mark,paint}=t,top=10,stone=rough
 const first=block(0,0,33,9,top+F,-F,-1,stone,2)
 if(paint)put(crag(18.5,5.4,-F,top,7.7,.13,7,20),0,0,0,L.rock,cliff)
 // The lower ward and the taller tower beside it.
 block(6,0,15,8.4,6.5,top,L.rubble,stone);block(-7.5,-.4,11,7.6,10,top,L.rubble,stone)
 merlons(-1,4.2,13.5,4.2,top+6.5,.6,L.rubble,stone);merlons(-1,-4.2,13.5,-4.2,top+6.5,.6,L.rubble,stone);merlons(13.5,-3.4,13.5,3.4,top+6.5,.6,L.rubble,stone)
 merlons(-13,3.4,-2,3.4,top+10,.6,L.rubble,stone);merlons(-13,-4.2,-2,-4.2,top+10,.6,L.rubble,stone);merlons(-13,-3.4,-13,2.6,top+10,.6,L.rubble,stone)
 for(const u of [1,6,11])block(u,4.25,.35,.12,1.3,top+3,L.metal,dark,0)
 block(-7.5,3.45,1.2,.12,2.1,top,L.metal,dark,0)
 // The stair runs along the front of the rock to a ledge before the door.
 block(-7.5,6.1,5,3.4,top+F,-F,L.rubble,stone)
 const end=flight(6.1,-5,3.4,top,L.rubble,stone,F,1,80,true)
 mark(first,'mseilha',[-20,Math.max(20,end+1),-9,9.4],[-7.5,6.2,top],[[end,6.1],[-5.4,6.1],[-7.5,6.2]])
}
// Name, position and footprint of each. `room` is [u0,u1,v0,v1] of the
// ground it needs, the approach included; `fall` how much that ground may
// vary; `turns` the ways it may face, the first being how it really stands.
export const heritage=[
 {id:'jupiter',name:'Temple of Jupiter · Baalbek',ar:'معبد جوبيتر · بعلبك',lat:34.00694,lon:36.20389,room:[-18,18,-8,20],fall:3,turns:[0],make:jupiter},
 {id:'bacchus',name:'Temple of Bacchus · Baalbek',ar:'معبد باخوس · بعلبك',lat:34.00611,lon:36.20444,room:[-12,12,-19,32],fall:3,turns:[1],make:bacchus},
 {id:'pigeon',name:'Pigeon Rocks · Raouche',ar:'صخرة الروشة',lat:33.89,lon:35.47,room:[-41,17,-10,15],sea:1.2,turns:[0,2],make:pigeon},
 {id:'cedars',name:'Cedars of God · Bsharri',ar:'أرز الرب · بشرّي',lat:34.2436,lon:36.0486,room:[-26,26,-26,26],fall:14,turns:[0,1,2,3],make:cedars},
 {id:'byblos',name:'Byblos Castle',ar:'قلعة جبيل',lat:34.1194,lon:35.6464,room:[-27,27,-25,32],fall:8,turns:[0,1,2,3],make:byblos},
 {id:'sidon',name:'Sidon Sea Castle',ar:'قلعة صيدا البحرية',lat:33.5672,lon:35.3711,room:[-24,24,-17,17],sea:.8,causeway:150,turns:[0,1,2,3],make:sidon},
 {id:'beaufort',name:'Beaufort Castle · Qalaat al-Shaqif',ar:'قلعة الشقيف',lat:33.3244,lon:35.5322,room:[-35,35,-18,26],fall:22,turns:[0,2,1,3],make:beaufort},
 {id:'tyre',name:'Tyre · Al-Bass Arch',ar:'صور · قوس النصر في البص',lat:33.2686,lon:35.2094,room:[-10,10,-40,40],fall:3,turns:[0,1],make:tyre},
 {id:'tibnin',name:'Tibnin Castle · Toron',ar:'قلعة تبنين',lat:33.1956,lon:35.4092,room:[-31,31,-25,32],fall:14,turns:[0,1,2,3],make:tibnin},
 {id:'harissa',name:'Our Lady of Lebanon · Harissa',ar:'سيدة لبنان · حريصا',lat:33.9817,lon:35.6514,room:[-13,13,-13,22],fall:4,turns:[3,0,2,1],make:harissa},
 {id:'mseilha',name:'Mseilha Fort',ar:'قلعة المسيلحة',lat:34.2739,lon:35.6903,room:[-21,30,-10,10],fall:5,turns:[0,2,1,3],make:mseilha},
 {id:'tripoli',name:'Citadel of Tripoli',ar:'قلعة طرابلس',lat:34.4336,lon:35.8442,room:[-40,40,-23,30],fall:12,turns:[0,1,2,3],make:tripoli}
]
// The world rectangle a footprint covers once turned.
export function span(x,z,turn,[u0,u1,v0,v1]){
 const c=[1,0,-1,0][turn],s=[0,1,0,-1][turn],xs=[u0*c+v0*s,u1*c+v1*s],zs=[-u0*s+v0*c,-u1*s+v1*c]
 return {x0:x+Math.min(...xs),x1:x+Math.max(...xs),z0:z+Math.min(...zs),z1:z+Math.max(...zs)}
}
// Where each stands on one decoded map: the nearest place to its true
// position, searched outward in eight metre steps, whose ground is land (or
// open water for the two in the sea), clear of every road and of the towns,
// which keep their own squares. The same answer on the server and in every
// browser, since it is worked from the map alone.
export function survey(data,list=heritage){
 const {north,west,mx,mz,nx,nz,cell}=data.head,found=[]
 const wet=(x,z)=>!data.inside(x,z)&&(data.height(x,z)<=.001||data.offshore(x,z))
 function roads(r,margin){
   for(let i=Math.floor((r.x0-margin-12)/256);i<=Math.floor((r.x1+margin+12)/256);i++)
   for(let j=Math.floor((r.z0-margin-12)/256);j<=Math.floor((r.z1+margin+12)/256);j++)for(const id of data.roadIds(i,j)){
     const {a,b,width}=data.segment(id),pad=width/2+margin,n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/2))
     if(Math.max(a.x,b.x)<r.x0-pad||Math.min(a.x,b.x)>r.x1+pad||Math.max(a.z,b.z)<r.z0-pad||Math.min(a.z,b.z)>r.z1+pad)continue
     for(let k=0;k<=n;k++){
       const x=a.x+(b.x-a.x)*k/n,z=a.z+(b.z-a.z)*k/n
       if(x>r.x0-pad&&x<r.x1+pad&&z>r.z0-pad&&z<r.z1+pad)return true
     }
   }
   return false
 }
 function fits(def,x,z,turn){
   const r=span(x,z,turn,def.room)
   if(r.x0<300||r.z0<300||r.x1>(nx-1)*cell-300||r.z1>(nz-1)*cell-300)return null
   if(data.spots.some(t=>r.x1>t.x-296&&r.x0<t.x+296&&r.z1>t.z-296&&r.z0<t.z+296))return null
   if(found.some(f=>r.x1>f.rect.x0-30&&r.x0<f.rect.x1+30&&r.z1>f.rect.z0-30&&r.z0<f.rect.z1+30))return null
   let high=-Infinity,low=Infinity
   for(let i=0;i<=6;i++)for(let j=0;j<=6;j++){
     const px=r.x0+(r.x1-r.x0)*i/6,pz=r.z0+(r.z1-r.z0)*j/6
     if(def.sea){if(!wet(px,pz)||data.depth(px,pz)<def.sea)return null;continue}
     if(!data.inside(px,pz)||data.offshore(px,pz))return null
     const h=data.height(px,pz)
     if(h<1.5)return null
     high=Math.max(high,h);low=Math.min(low,h)
   }
   if(!def.sea&&high-low>def.fall)return null
   if(roads(r,def.sea?0:3))return null
   const site={x,z,turn,rect:r,drop:0}
   if(!def.sea){
     // How far the ground before the front lies under the highest ground.
     const c=[1,0,-1,0][turn],s=[0,1,0,-1][turn],[u0,u1,,v1]=def.room
     for(const q of [.25,.5,.75]){
       const u=u0+(u1-u0)*q
       site.drop=Math.max(site.drop,high-data.height(x+u*c+v1*s,z-u*s+v1*c))
     }
     if(site.drop>(def.drop??4))return null
   }
   if(def.causeway){
     // The causeway leaves the gate for the nearest shore straight ahead.
     const c=[1,0,-1,0][turn],s=[0,1,0,-1][turn],out=def.room[3]
     let reach=0
     for(let d=4;d<=def.causeway&&!reach;d+=4)if(data.inside(x+(4*c+(out+d)*s),z+(-4*s+(out+d)*c))&&data.height(x+(4*c+(out+d)*s),z+(-4*s+(out+d)*c))>=.8)reach=d+8
     if(!reach)return null
     site.reach=reach
     const way=span(x,z,turn,[1,7,out-4,out+reach])
     if(roads(way,0))return null
     site.rect={x0:Math.min(r.x0,way.x0),x1:Math.max(r.x1,way.x1),z0:Math.min(r.z0,way.z0),z1:Math.max(r.z1,way.z1)}
     site.deck=[r,way]
   }
   return site
 }
 for(const def of list){
   const x0=8*Math.round((def.lon-west)*mx/8),z0=8*Math.round((north-def.lat)*mz/8)
   if(x0<400||z0<400||x0>(nx-1)*cell-400||z0>(nz-1)*cell-400)continue
   let best=null,first=0
   search:for(let ring=0;ring<=50;ring++)for(let i=-ring;i<=ring;i++)for(let j=-ring;j<=ring;j++){
     if(Math.max(Math.abs(i),Math.abs(j))!==ring)continue
     // Of the ways it can face there, the shortest causeway or the least
     // drop before the front, and otherwise the first listed.
     for(const turn of def.turns){
       const site=fits(def,x0+8*i,z0+8*j,turn)
       if(site&&(!best||(site.reach||0)<(best.reach||0)||site.drop<best.drop-.5)){if(!best)first=ring;best=site}
     }
     // A sea castle looks ten rings further for a shorter causeway.
     if(best&&(!def.causeway||best.reach<=48||ring>first+10))break search
   }
   if(best)found.push({...best,id:def.id,name:def.name,ar:def.ar,def,moved:Math.round(Math.hypot(best.x-x0,best.z-z0))})
 }
 return found
}
// Builds one where the survey put it. `ground` gives the height of the drawn
// ground at a point of the kit's own frame, `water` the height of still
// water there, and `snowline` whether the place lies in the snow.
export function raise(kit,site,dx,dz,ground,water,snow=false){
 const {def,turn}=site,x=site.x+dx,z=site.z+dz,[u0,u1,v0,v1]=def.room,t0=tools(kit,x,0,z,turn,ground)
 let high=-Infinity,low=Infinity
 for(let i=0;i<=8;i++)for(let j=0;j<=8;j++){
   const [px,pz]=t0.at(u0+(u1-u0)*i/8,v0+(v1-v0)*j/8),g=ground(px,pz)
   high=Math.max(high,g);low=Math.min(low,g)
 }
 // In the sea the floor is the waterline, or two metres over it for a
 // castle; on land it is the highest ground underfoot.
 const y=def.sea?water+(def.causeway?2:0):high+.15,F=Math.min(45,y-low+1.5)
 kit.batch=def.id
 def.make(tools(kit,x,y,z,turn,ground),F,{snow,reach:site.reach})
 kit.batch=''
}
