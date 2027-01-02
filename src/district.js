import * as T from 'three/webgpu'
import {uniform} from 'three/tsl'
import {plan,places} from './geo.js'
import {land,tiles,districtExposure} from './land.js'
import {building,cabin,store,workshop,duplex} from './building.js'
import {monument,scenery,collisionScenery,tree,hipRoof,roofBox,roofTank} from './scenery.js'
import {sets,ground as footprint,mast,lighthouse} from './landmark.js'

const palettes={
 stone:[0xe1bb89,0x237169],urban:[0xe0ccae,0xa44737],
 coast:[0xffe6c6,0x286995],ridge:[0xbba287,0x873e2c],
 valley:[0xdcb47d,0x7a4934],port:[0xb2bab1,0x315978]
}
export function district(index,dusk=uniform(0),draw=true,planned=null){
 // Connected maps already hold this exact source plan. Only the local
 // top-level site record is new; render/physics resources are independent.
 const scene=new T.Scene(),site=planned?{...planned}:plan(places[index])
 const {origin,place,clear,ground,landmarks}=site
 const tileset=tiles(ground,draw&&(site.shadingHeight||ground)),mat=draw?land(scene,site,tileset,dusk):null
 const kit=draw?scenery(scene,dusk):collisionScenery(),{solids,doors,box,sign}=kit
 const palette=palettes[place.style],ridge=['ridge','valley'].includes(place.style)
 building(kit,palette)
 for(const m of landmarks){
   const x=m.x-origin.x,z=m.z-origin.z
   monument(kit,m,x,ground(x,z),z)
 }
 let seed=963+index
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const lots=[],plots=[]
 const lane=(x,z)=>Math.abs(x)<14&&z>=8&&z<55||
   site.link&&x*site.link>=-14&&Math.abs(z-36)<14
 for(let i=-11;i<=11;i++)for(let j=-11;j<=11;j++){
   const x=i*21+Math.floor(5*rnd()),z=j*21+Math.floor(5*rnd())
   if(lane(x,z)||Math.hypot(x,z)<23)continue
   const y=ground(x,z)
   if(y+site.base<.5||!clear(x+origin.x,z+origin.z,10))continue
   if(rnd()<(ridge?.51:.15)){
     // A tree lot on level ground inside the play area may hold a small house
     // instead; see below.
     const around=[y,...[[-3,-3],[3,-3],[-3,3],[3,3],[0,z<0?4.4:-4.4]].map(([u,v])=>ground(x+u,z+v))],top=Math.max(...around)
     if(top-Math.min(...around)<.45&&Math.max(Math.abs(x),Math.abs(z))<200)plots.push([x,y,z,top])
     else tree(kit,x,y,z,ridge)
     continue
   }
   lots.push([x,z])
   const [stone,accent]=palette,glass=0x374959
   const floors=2+Math.floor(rnd()*(ridge?2:place.style==='urban'?7:5))
   const h=floors*3.25
   const width=10+Math.floor(rnd()*4),deep=10
   const color=rnd()<.55?stone:0xd1a48a
   box(x,y+h/2-4,z,width,h+8,deep,color,true,-2)
   roofBox(kit,x,y+h,z,width+.46,.37,deep+.48,accent)
   if(ridge){
     hipRoof(kit,x,y+h+1.4,z,width)
   }else{
     roofBox(kit,x+2,y+h+.93,z,3,1.86,3,stone)
     roofTank(kit,x-2,y+h+.96,z,glass)
   }
   const side=z<0?1:-1,close=Math.hypot(x,z)<=120
   kit.windows?.(x,y,z,width,floors,close?side:0)
   if(!close)continue
   for(let f=0;f<floors;f++){
     const cy=y+1.55+f*3.25,cz=z+side*5
     for(let k=-1;k<=1;k++){
       box(x+k*3.2,cy,cz+.09*side,.12,1.96,.15,stone)
     }
     roofBox(kit,x,cy-1.43,cz+side*.59,width,.23,1.45,stone,true)
     if(f>0)roofBox(kit,x,cy-.94,cz+side*1.28,width,.78,.1,accent,true)
   }
 }
 // At most twelve small houses that can be entered, spread evenly over the
 // candidate lots. The rest keep their tree.
 const every=Math.max(1,Math.ceil(plots.length/12))
 // Which kind each one is comes from a sequence of its own, so the lots,
 // trees and plots above keep their course. A kind that needs more level
 // ground than its plot has gives way to the one-room house.
 let turn=(index+1)*0x9e3779b1>>>0,built=0
 const order=[cabin,store,workshop,duplex]
 for(let i=3;i>0;i--){
   turn=Math.imul(1664525,turn)+1013904223>>>0
   const j=Math.floor(turn/4294967296*(i+1));[order[i],order[j]]=[order[j],order[i]]
 }
 // [half width, half depth, how far the steps and the approach reach, floor above the ground]
 const needs=new Map([[store,[3.75,3.25,7,.05]],[workshop,[3.75,3.5,9,.75]],[duplex,[3.25,4.75,8.6,.05]]])
 for(const [n,[x,y,z,top]] of plots.entries()){
   if(n%every!==Math.floor(every/2)){tree(kit,x,y,z,ridge);continue}
   const side=z<0?1:-1,make=order[built++%4],need=needs.get(make)
   if(need){
     const [a,b,reach,up]=need,around=[]
     for(const u of [-a,0,a])for(const v of [-b,0,b])around.push(ground(x+u,z+v))
     const high=Math.max(...around),out=[]
     for(let v=b+.5;v<=reach;v+=.5)for(const u of [-1.5,0,1.5])out.push(ground(x+u,z+side*v))
     // Level under the walls, and an approach that neither drops away from
     // the lowest step nor rises over the kerb.
     if(high-Math.min(...around)<.45&&Math.min(...out)>high-.45&&Math.max(...out)<high+.15){make(kit,palette,x,high+up,z,side);continue}
   }
   cabin(kit,palette,x,top+.05,z,side)
 }
 // Place street furniture outside carriageways, including at curves.
 const furniture=[]
 for(const {a,b,width,type,grade} of site.segments){
   const length=Math.hypot(a.x-b.x,a.z-b.z)
   if(grade||length<9||type===8)continue
   const margin=(width/2+1.72)/length
   const x=(a.x+b.x)/2-origin.x+(b.z-a.z)*margin
   const z=(a.z+b.z)/2-origin.z-(b.x-a.x)*margin
   if(lane(x,z)||Math.hypot(x,z)<16||Math.hypot(x,z)>178||!clear(x+origin.x,z+origin.z,.55))continue
   if(furniture.some(([u,v])=>Math.hypot(x-u,z-v)<14)||lots.some(([u,v])=>Math.hypot(x-u,z-v)<9))continue
   furniture.push([x,z])
   const y=ground(x,z)
   if(furniture.length%3!==0)tree(kit,x,y,z,ridge)
   else{
     box(x,y+2,z,.17,4.8,.17,0x21353f,true)
     box(x,y+4.38,z,.76,.42,.76,0xffcb85,false,1.7)
     box(x,y+4.65,z,.86,.12,.86,0x273841)
   }
 }
 for(const s of [-1,1]){
   tree(kit,s*7.6,0,5.6,ridge)
   box(s*5.65,1.98,7,.13,3.96,.13,0x27353e,true)
   box(s*5.65,4,7,.55,.65,.55,0xffcf83,false,1.9)
   box(s*5.65,4.37,7,.71,.1,.71,0x27353e)
   box(s*6.36,.36,10,2.5,.72,.7,0x844b34,true)
   box(s*6.36,.92,10.29,2.5,.55,.12,0xa4714c)
 }
 sign(place.ar,-5.64,2.91,7.09,3.05,.74,0x19565e)
 // Up to three landmarks of our own, the set that suits the place. They come
 // last and their sites from a sequence of their own, so nothing above
 // moves. Each stands on level ground clear of every road, building, tree
 // and lamp, and well apart from the others.
 let spin=(index+1)*0x85ebca6b>>>0
 const roll=()=>((spin=Math.imul(1664525,spin)+1013904223>>>0)/4294967296)
 const stood=[],standing=solids.filter(b=>!b[7])
 for(const make of sets[place.style]){
   const [u0,u1,v0,v1,before,fall]=footprint.get(make)
   let best=null
   for(let tries=0;tries<400;tries++){
     const x=Math.round((roll()*2-1)*172),z=Math.round((roll()*2-1)*172),side=z<0?1:-1
     const [z0,z1]=side>0?[z+v0,z+v1+before]:[z-v1-before,z-v0],x0=x+u0,x1=x+u1
     const cx=(x0+x1)/2,cz=(z0+z1)/2,hw=(x1-x0)/2,hd=(z1-z0)/2,reach=Math.hypot(hw,hd)
     if(Math.hypot(cx,cz)<46+reach||Math.max(Math.abs(cx)+hw,Math.abs(cz)+hd)>196)continue
     if(lane(cx,cz)||stood.some(([u,v])=>Math.hypot(x-u,z-v)<70))continue
     let high=-Infinity,low=Infinity,foot=Infinity
     for(let i=0;i<=4;i++)for(let j=0;j<=6;j++){
       const at=z0+(z1-z0)*j/6,y=ground(x0+(x1-x0)*i/4,at)
       high=Math.max(high,y);low=Math.min(low,y)
       // The ground at the foot of a stair, and for a stride before it.
       if(before&&(side>0?at>z+v1-1.3:at<z-v1+1.3))foot=Math.min(foot,y)
     }
     if(high-low>=fall||before&&high-foot>=.45||low+site.base<.5||!clear(cx+origin.x,cz+origin.z,reach+1.5))continue
     if(standing.some(b=>Math.abs(b[0]-cx)<b[3]/2+hw+(b.house?9:2.5)&&Math.abs(b[2]-cz)<b[5]/2+hd+(b.house?9:2.5)))continue
     // A mast takes the highest site it is offered and a lighthouse the lowest.
     const rank=make===mast?high:make===lighthouse?-high:0
     if(!best||rank>best.rank)best={x,z,side,y:high+.05,rank}
     if(!rank)break
   }
   if(!best)continue
   // All its textured pieces are drawn together.
   kit.batch='set'+stood.length
   make(kit,palette,best.x,best.y,best.z,best.side)
   kit.batch=''
   stood.push([best.x,best.z])
 }
 kit.finish?.()
 if(mat)mat.aoMap=districtExposure(solids,ground)
 return {scene,site,solids,doors,lots,tiles:tileset,bounds:{x:222,z:222},fall:-450,
   roof:{mat,dusk,solids,wet:{value:0},district:true,base:site.base}}
}
