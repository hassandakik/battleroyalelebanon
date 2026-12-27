import * as T from 'three/webgpu'
import {attribute,uniform,vec3} from 'three/tsl'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Painted props with a mask for lamps and windows that light up at dusk.
export function paintwork(dusk){
 const mat=new T.MeshStandardNodeMaterial({vertexColors:true,roughness:.85})
 mat.emissiveNode=vec3(1,.52,.18).mul(attribute('glow','float')).mul(dusk)
 return mat
}
export function scenery(scene,dusk=uniform(0),grain=48,shared=null){
 const chunks=new Map(),solids=[],doors=[]
 function add(g,x,y,z,color,glow=0){
   const c=new T.Color(color),n=g.attributes.position.count,colors=new Float32Array(n*3)
   for(let i=0;i<n;i++)c.toArray(colors,i*3)
   // District props use vertex paint and a lamp mask, no UV sampler.
   g.deleteAttribute('uv')
   g.setAttribute('glow',new T.BufferAttribute(glow instanceof Float32Array?glow:new Float32Array(n).fill(glow),1))
   g.setAttribute('color',new T.BufferAttribute(colors,3))
   const cell=Math.floor((x+grain/2)/grain)+','+Math.floor((z+grain/2)/grain)
   if(!chunks.has(cell))chunks.set(cell,[])
   chunks.get(cell).push(g.translate(x,y,z))
 }
 function box(x,y,z,w,h,d,color,solid=false,glow=0){
   add(new T.BoxGeometry(w,h,d),x,y,z,color,glow)
   if(solid)solids.push([x,y,z,w,h,d])
 }
 // One indexed set of outward-facing panes per building. Six quads
 // cover all four elevations for the cost of one old strip box per floor.
 function windows(x,y,z,width,floors,front=0){
   const positions=[],normals=[],indices=[],lights=[]
   function pane(nx,nz,distance,offset,cy,w,h,lit){
     const k=lights.length
     for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
       const along=offset+u*w/2
       positions.push(nx*distance+nz*along,cy+v*h/2,nz*distance-nx*along)
       normals.push(nx,0,nz)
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
   for(const door of doors){
     const [x,y,z,w,h,d]=door.shape
     const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color:0x85462d}))
     mesh.position.set(x,y,z);mesh.castShadow=true;scene.add(mesh)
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
 }
 return {box,windows,cone,sign,finish,add,solids,doors}
}

export function monument({box,cone,add,solids},m,x,y,z){
 const sand=0xead6ab,bronze=0x3c4a42,blue=0x265697
 if(m.r===5){
   box(x,y+4,z,3.8,14,3.8,sand,true)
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
     add(new T.CylinderGeometry(1.26,1.26,.2,32).rotateX(Math.PI/2),x,y+12.5,z+s*2.15,0xfff5ce)
     for(let k=0;k<12;k++){
       const a=k*Math.PI/6
       box(x+Math.cos(a)*1.05,y+12.5+Math.sin(a)*1.05,z+s*2.26,.12,.12,.06,bronze)
     }
     box(x,y+12.91,z+s*2.28,.09,.85,.05,bronze)
     box(x+.28,y+12.5,z+s*2.28,.65,.09,.05,bronze)
   }
 }else{
   box(x,y+6,z,27,22,27,sand,true)
   add(new T.SphereGeometry(9.6,24,14),x,y+16,z,blue)
   cone(x,y+27,z,.24,0,4,0xffc163)
   for(const s of [-1,1])for(const t of [-1,1]){
     const a=x+14*s,b=z+14*t
     cone(a,y+16,b,1.7,1,41,sand)
     solids.push([a,y+16,b,3.1,41,3.1])
     cone(a,y+40,b,1.45,0,8,blue)
     for(const h of [21,28,35])cone(a,y+h,b,1.35,1.86,1.2,sand)
     add(new T.SphereGeometry(4.1,16,8),x+9*s,y+17,z+9*t,blue)
   }
   for(let i=-2;i<=2;i++)for(const s of [-1,1]){
     box(x+5*i,y+6,z+13.53*s,2.5,10,.1,bronze)
     add(new T.CylinderGeometry(1.25,1.25,.14,16).rotateX(Math.PI/2),x+i*5,y+11,z+s*13.53,bronze)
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
export function tree({box,cone,add},x,y,z,ridge){
 box(x,y+1.65,z,.38,4.3,.38,0x704931,true)
 if(ridge){
   for(let k=0;k<4;k++)cone(x,y+2.6+1.06*k,z,2.65-.46*k,.2,1.55,k%2?0x274e3e:0x396349)
 }else{
   for(let k=0;k<7;k++){
     add(frond(k),x,y+3.62,z,k%2?0x658337:0x426437)
   }
 }
}
