import * as T from 'three/webgpu'
import {attribute,float,Fn,fwidth,If,mx_noise_float,positionLocal,uniform,vec3} from 'three/tsl'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {districtContact} from './surfaces.js'
import {skinwork,spans,layerOf} from './skin.js'

// Every town and streamed chunk in a level shares its dusk uniform.
const rainUniforms=new WeakMap()
export function facadeRain(dusk){
 if(!rainUniforms.has(dusk))rainUniforms.set(dusk,uniform(0))
 return rainUniforms.get(dusk)
}

// Painted props with a mask for lamps and windows that light up at dusk.
export function paintwork(dusk){
 const mat=new T.MeshStandardNodeMaterial({vertexColors:true,roughness:.85})
 districtContact(dusk).bindScenery(mat)
 // The existing mask reserves negative values for matte plaster. The
 // merged local positions keep its grain fixed when a region shifts.
 const mask=attribute('glow','float'),p=positionLocal.mul(2.8)
 const width=fwidth(p).length(),plaster=mask.negate().clamp()
 // Only closed exterior shells carry the second negative mask value.
 const damp=mask.negate().sub(1).clamp().mul(facadeRain(dusk))
 const grain=Fn(()=>{
   // Derivatives stay outside the branch for WebGPU uniformity.
   const fade=width.smoothstep(.25,1).oneMinus().toVar()
   const tint=float(0).toVar()
   If(plaster.mul(fade).greaterThan(0),()=>{
     tint.assign(plaster.mul(mx_noise_float(p).mul(.19).mul(fade)))
   })
   return tint
 })()
 mat.colorNode=vec3(grain.add(1).mul(damp.mul(.22).oneMinus()))
 mat.roughnessNode=damp.mul(-.26).add(.85)
 mat.emissiveNode=vec3(1,.52,.18).mul(mask.max(0)).mul(dusk)
 return mat
}
// Scenery has direct chunk meshes, or one streamed terrain group containing
// them. The shadow pass need not descend into rigs, vehicles or other props.
export const sceneryRoots=new WeakSet()
export function scenery(scene,dusk=uniform(0),grain=48,shared=null){
 const chunks=new Map(),solids=[],doors=[],skins=new Map()
 // A piece that carries a photo texture: painted one colour, with the layer
 // of the pack on every vertex. Flat faces are mapped by the metre along
 // whichever two axes they lie in, so neighbouring pieces share their
 // courses; a round side, which arrives with its own turn in `uv`, repeats
 // `turns` times about its axis. All the pieces of one landmark, which
 // names itself in `batch`, are drawn together.
 const kit={batch:''}
 function skin(g,x,y,z,color,layer,turns=0){
   g.translate(x,y,z)
   const p=g.attributes.position,normal=g.attributes.normal,round=g.attributes.uv,n=p.count,m=spans[layer]
   const c=new T.Color(color),colors=new Float32Array(n*3),at=new Float32Array(n*2)
   for(let i=0;i<n;i++){
     c.toArray(colors,i*3)
     const nx=Math.abs(normal.getX(i)),ny=Math.abs(normal.getY(i)),nz=Math.abs(normal.getZ(i))
     if(turns&&ny<.7){at[2*i]=round.getX(i)*turns;at[2*i+1]=p.getY(i)/m}
     else if(ny>=.7){at[2*i]=p.getX(i)/m;at[2*i+1]=p.getZ(i)/m}
     else{at[2*i]=(nx>nz?p.getZ(i):p.getX(i))/m;at[2*i+1]=p.getY(i)/m}
   }
   if(!g.hasAttribute('color'))g.setAttribute('color',new T.BufferAttribute(colors,3))
   g.setAttribute('uv',new T.BufferAttribute(at,2))
   g.setAttribute('skin',new T.BufferAttribute(new Float32Array(n).fill(layer),1))
   if(!g.index)g.setIndex(Array.from({length:n},(_,i)=>i))
   const key=kit.batch||Math.floor(x/192)+','+Math.floor(z/192)
   if(!skins.has(key))skins.set(key,[])
   skins.get(key).push(g)
 }
 function add(g,x,y,z,color,glow=0){
   const n=g.attributes.position.count
   if(!g.hasAttribute('color')){
     const c=new T.Color(color),colors=new Float32Array(n*3)
     for(let i=0;i<n;i++)c.toArray(colors,i*3)
     g.setAttribute('color',new T.BufferAttribute(colors,3))
   }
   // District props use vertex paint and a lamp mask, no UV sampler.
   g.deleteAttribute('uv')
   g.setAttribute('glow',new T.BufferAttribute(glow instanceof Float32Array?glow:new Float32Array(n).fill(glow),1))
   const cell=Math.floor((x+grain/2)/grain)+','+Math.floor((z+grain/2)/grain)
   if(!chunks.has(cell))chunks.set(cell,[])
   chunks.get(cell).push(g.translate(x,y,z))
 }
 function box(x,y,z,w,h,d,color,solid=false,glow=0,sky=null){
   const g=new T.BoxGeometry(w,h,d)
   if(sky!==null){
     const top=new T.Color(sky),bottom=new T.Color(color),p=g.attributes.position
     const colors=new Float32Array(p.count*3)
     for(let i=0;i<p.count;i++)(p.getY(i)>0?top:bottom).toArray(colors,3*i)
     g.setAttribute('color',new T.BufferAttribute(colors,3))
   }
   add(g,x,y,z,color,glow)
   if(solid)solids.push([x,y,z,w,h,d])
 }
 // One indexed set of outward-facing panes per building. Six quads
 // cover all four elevations for the cost of one old strip box per floor.
 function windows(x,y,z,width,floors,front=0){
   const positions=[],normals=[],indices=[],lights=[],colors=[]
   const sky=new T.Color(0x7597a6),sill=new T.Color(0x172f39)
   function pane(nx,nz,distance,offset,cy,w,h,lit){
     const k=lights.length
     for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
       const along=offset+u*w/2
       positions.push(nx*distance+nz*along,cy+v*h/2,nz*distance-nx*along)
       normals.push(nx,0,nz)
       const shade=v>0?sky:sill
       const light=(1+u*.13+nx*.08)*(nz>0?1:nx?.94:.86)
       colors.push(shade.r*light,shade.g*light,shade.b*light)
       lights.push(lit?.22:0)
     }
     indices.push(k,k+1,k+2,k,k+2,k+3)
   }
   for(let f=0;f<floors;f++){
     const cy=1.55+3.25*f,seed=Math.floor(x+2*z)+7*f
     for(const s of [-1,1]){
       if(s===front){
         for(let k=-1;k<=1;k++)pane(0,s,5.08,k*3.2,cy,2.01,1.96,(seed+k*s)%3===0)
       }else{
         for(const k of [-1,1])pane(0,s,5.06,k*width*.226,cy,width*.316,1.45,(seed+k+s)%4===0)
       }
       pane(s,0,width/2+.06,0,cy,5.8,1.45,(seed+s)%5===0)
     }
   }
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
   g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
   g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
   g.setIndex(indices)
   add(g,x,y,z,0x374959,new Float32Array(lights))
 }
 function cone(x,y,z,r,top,h,color){
   add(new T.CylinderGeometry(top,r,h,10),x,y,z,color)
 }
 function sign(label,x,y,z,w,h,color,angle=0){
   const cv=document.createElement('canvas')
   cv.width=512;cv.height=128
   const g=cv.getContext('2d')
   g.fillStyle='#'+color.toString(16).padStart(6,'0');g.fillRect(0,0,512,128)
   g.strokeStyle='#ffe4ad';g.lineWidth=4;g.strokeRect(7,7,498,114)
   g.direction='rtl';g.textAlign='center';g.textBaseline='middle'
   g.fillStyle='#fff3dc';g.font='bold 70px Arial, sans-serif'
   g.fillText(label,256,60,455)
   const map=new T.CanvasTexture(cv)
   map.colorSpace=T.SRGBColorSpace
   const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}))
   mesh.position.set(x,y,z);mesh.rotation.y=angle
   scene.add(mesh)
 }
 function finish(){
   sceneryRoots.add(scene)
   for(const door of doors){
     const [x,y,z,w,h,d]=door.shape
     // A lift deck is painted plate. A door is wood.
     const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color:door.lift?0xd9a32b:0x85462d}))
     mesh.position.set(x,y+(door.lift?.at||0),z);mesh.castShadow=true;scene.add(mesh)
     door.mesh=mesh
   }
   const mat=shared||paintwork(dusk)
   const size=new T.Vector3()
   for(const parts of chunks.values()){
     // Put the silhouette first. Both detail levels share the CPU arrays,
     // but a distant draw only uploads its referenced prefix.
     const mass=[],detail=[]
     let vertices=0,indices=0
     for(const g of parts){
       g.computeBoundingBox()
       g.boundingBox.getSize(size)
       if(g.userData.crown||size.y>2||size.x>3||size.z>3){
         mass.push(g)
         vertices+=g.attributes.position.count
         indices+=g.index.count
       }else detail.push(g)
     }
     const mesh=new T.Mesh(mergeGeometries(mass.concat(detail)),mat)
     mesh.userData.chunk={vertices:vertices||mesh.geometry.attributes.position.count,
       indices:indices||mesh.geometry.index.count}
     mesh.castShadow=mesh.receiveShadow=true
     scene.add(mesh)
     for(const part of parts)part.dispose()
   }
   for(const parts of skins.values()){
     for(const g of parts)for(const name of Object.keys(g.attributes))if(!['position','normal','uv','color','skin'].includes(name))g.deleteAttribute(name)
     const mesh=new T.Mesh(mergeGeometries(parts),skinwork(dusk))
     mesh.userData.chunk={vertices:mesh.geometry.attributes.position.count,indices:mesh.geometry.index.count}
     mesh.userData.skinned=true
     mesh.castShadow=mesh.receiveShadow=true
     scene.add(mesh)
     for(const part of parts)part.dispose()
   }
 }
 return Object.assign(kit,{box,windows,cone,sign,finish,add,skin,solids,doors})
}

// Same ordered physical descriptors, without allocating paint, meshes or
// canvases. Shared by countryside collision and authoritative districts.
export function collisionScenery(){
 const solids=[],doors=[]
 return {solids,doors,box(x,y,z,w,h,d,c,solid){if(solid)solids.push([x,y,z,w,h,d])},cone(){},sign(){}}
}

// Batch nearby roof surfaces and fixtures into a static mesh collider.
// Relative coordinates survive origin shifts; each part retains its shape.
const roofGroups=new WeakMap()
function roofPart(kit,x,y,z,w,h,d,kind=0,facade=false){
 const span=96
 let groups=roofGroups.get(kit)
 if(!groups)roofGroups.set(kit,groups=new Map())
 const cx=Math.floor(x/span)*span+span/2,cz=Math.floor(z/span)*span+span/2,key=cx+','+cz
 let group=groups.get(key)
 if(!group){group=[cx,y,cz,0,0,0,0,[]];groups.set(key,group);kit.solids.push(group)}
 const part=[x-cx,y-group[1],z-cz,w,h,d,kind]
 if(facade)part.push(true)
 group[7].push(part)
 for(let k=0;k<3;k++)group[k+3]=Math.max(group[k+3],Math.abs(part[k])*2+part[k+3])
}
export function hipRoof(kit,x,y,z,width){
 const w=width*.78,d=7.7,h=2.6
 kit.add?.(new T.ConeGeometry(1,h,4).rotateY(Math.PI/4).scale(w,1,d),x,y,z,0x984534)
 roofPart(kit,x,y,z,w*Math.SQRT2,h,d*Math.SQRT2)
}
export function roofBox(kit,x,y,z,w,h,d,color,facade=false){
 kit.box(x,y,z,w,h,d,color)
 roofPart(kit,x,y,z,w,h,d,1,facade)
}
// A box that is only collided with: small buildings and landmarks draw
// their own pieces and add them to the same shared mesh collider.
export function solidPart(kit,x,y,z,w,h,d,facade=true){roofPart(kit,x,y,z,w,h,d,1,facade)}
// The same for an upright ten-sided drum, w across.
export function solidRound(kit,x,y,z,w,h){roofPart(kit,x,y,z,w,h,w,2,true)}
export function roofTank(kit,x,y,z,color){
 kit.cone(x,y,z,1.12,1.12,1.62,color)
 roofPart(kit,x,y,z,2.24,1.62,2.24,2)
}

export function monument(kit,m,x,y,z){
 const {box,cone,add,solids}=kit,sand=0xead6ab,bronze=0x3c4a42,blue=0x265697
 // The main mass in dressed stone where the kit can wear a photo. The solid is the same either way.
 const mass=(px,py,pz,w,h,d)=>{
   if(!kit.skin)return box(px,py,pz,w,h,d,sand,true)
   kit.skin(new T.BoxGeometry(w,h,d),px,py,pz,sand,layerOf.blocks);solids.push([px,py,pz,w,h,d])
 }
 if(m.r===5){
   mass(x,y+4,z,3.8,14,3.8)
   for(const h of [1,8,11,14])box(x,y+h,z,4.7,.42,4.7,bronze)
   box(x,y+12.5,z,4.2,3,4.2,sand,true)
   cone(x,y+15,z,2.9,.28,2,bronze)
   for(const s of [-1,1])for(const t of [-1,1]){
     box(x+1.82*s,y+5,z+1.82*t,.4,10,.4,0xffedc0)
   }
   for(const s of [-1,1]){
     box(x,y+4.6,z+s*1.92,1.16,4.8,.08,bronze)
     for(let j=0;j<9;j++)box(x,y+2.5+.5*j,z+s*2,1.2,.13,.11,sand)
   }
   for(const s of [-1,1]){
     add?.(new T.CylinderGeometry(1.26,1.26,.2,32).rotateX(Math.PI/2),x,y+12.5,z+s*2.15,0xfff5ce)
     for(let k=0;k<12;k++){
       const a=k*Math.PI/6
       box(x+Math.cos(a)*1.05,y+12.5+Math.sin(a)*1.05,z+s*2.26,.12,.12,.06,bronze)
     }
     box(x,y+12.91,z+s*2.28,.09,.85,.05,bronze)
     box(x+.28,y+12.5,z+s*2.28,.65,.09,.05,bronze)
   }
 }else{
   mass(x,y+6,z,27,22,27)
   add?.(new T.SphereGeometry(9.6,24,14),x,y+16,z,blue)
   cone(x,y+27,z,.24,0,4,0xffc163)
   for(const s of [-1,1])for(const t of [-1,1]){
     const a=x+14*s,b=z+14*t
     cone(a,y+16,b,1.7,1,41,sand)
     solids.push([a,y+16,b,3.1,41,3.1])
     cone(a,y+40,b,1.45,0,8,blue)
     for(const h of [21,28,35])cone(a,y+h,b,1.35,1.86,1.2,sand)
     add?.(new T.SphereGeometry(4.1,16,8),x+9*s,y+17,z+9*t,blue)
   }
   for(let i=-2;i<=2;i++)for(const s of [-1,1]){
     box(x+5*i,y+6,z+13.53*s,2.5,10,.1,bronze)
     add?.(new T.CylinderGeometry(1.25,1.25,.14,16).rotateX(Math.PI/2),x+i*5,y+11,z+s*13.53,bronze)
     box(x+5*i,y+6,z+s*13.62,.12,10,.13,sand)
     for(const side of [-1,1])box(x+5*i+side*1.59,y+6,z+s*13.7,.31,12,.52,0xffe6af)
     box(x+13.53*s,y+6,z+5*i,.1,10,2.5,bronze)
   }
 }
}

// Folded, closed leaf with a raised midrib and a drooping tip.
// The same eight faces per frond work close up and on the skyline.
function frond(k){
 const g=new T.BufferGeometry()
 const lift=k%2 ? .22 : 0
 g.setAttribute('position',new T.Float32BufferAttribute([
   0,0,0, 1.2,.36+lift,-.51, 1.18,.69+lift,0,
   1.2,.36+lift,.51, 2.68,-.19+lift,0, 1.18,.25+lift,0
 ],3))
 g.setIndex([0,2,1,0,3,2,1,2,4,2,3,4,0,1,5,0,5,3,1,4,5,5,4,3])
 g.computeVertexNormals()
 g.userData.crown=true
 return g.rotateY(-k*Math.PI*2/7)
}
// A stepped cedar silhouette. Each tier keeps ten uneven tips, a
// shallow top and a shaded underside inside the former 40-face budget.
function cedar(phase,snow){
 const vertices=[],indices=[],colors=[]
 const tip=new T.Color(snow?0xf0f4f7:0x50774b),shade=new T.Color(0x193c34)
 for(let k=0;k<4;k++){
   const start=vertices.length/3,y=2.44+k,spread=2.65-.44*k
   const vertex=(x,h,z,c)=>{vertices.push(x,h,z);colors.push(c.r,c.g,c.b)}
   vertex(0,y+.98,0,tip)
   vertex(0,y-.64,0,shade)
   for(let i=0;i<10;i++){
     const a=i*Math.PI/5+k*.45+phase
     const r=spread*(.87+.13*Math.sin(3*a+phase+k))
     const x=r*Math.cos(a),z=r*Math.sin(a),h=y+.18*Math.sin(4*a+k)
     vertex(x*.49,y+.87,z*.49,tip)
     vertex(x,h,z,i%2?tip:shade)
     vertex(x,h,z,shade)
     const p=start+2+3*i,q=start+2+3*((i+1)%10)
     indices.push(start,q,p,p,q,q+1,p,q+1,p+1,start+1,p+2,q+2)
   }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 g.setIndex(indices)
 g.computeVertexNormals()
 g.userData.crown=true
 return g
}
// `snow` whitens the upper side of a cedar that stands above the snow line.
export function tree({box,add,finish},x,y,z,ridge,snow=false){
 box(x,y+1.65,z,.38,4.3,.38,0x704931,true)
 if(!finish)return // The server only requests collision boxes.
 if(ridge){
   add(cedar(x*.63+z*.37,snow),x,y,z)
 }else{
   for(let k=0;k<7;k++){
     add(frond(k),x,y+3.62,z,k%2?0x658337:0x426437)
   }
 }
}
