import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// The harbour service loop sits six metres below the playable roof.
export function quay(){
 const parts=[]
 function put(g,x,y,z,tint){
   if(g.index)g=g.toNonIndexed()
   const c=new T.Color(tint),n=g.attributes.position.count
   const color=new T.BufferAttribute(new Float32Array(n*3),3)
   for(let i=0;i<n;i++)color.setXYZ(i,c.r,c.g,c.b)
   parts.push(g.setAttribute('color',color).translate(x,y,z))
 }
 const box=(x,y,z,w,h,d,c)=>put(new T.BoxGeometry(w,h,d),x,y,z,c)
 const stone=0xb4aa99,road=0x343c46,paint=0xfbe3a6,steel=0x344a59
 box(0,-5.95,0,55,.12,53,stone)
 box(0,-5.86,0,52,.08,51,road)
 box(0,-5.77,0,39,.16,45.5,stone)
 for(const side of [-1,1]){
   const x=side*22.8
   for(let z=-21;z<=21;z+=4)box(x,-5.8,z,.14,.03,2,paint)
   for(let z=-16;z<=18;z+=8){
     const v=x+side*1.8
     box(v,-5.36,z,1.7,.8,3.8,[0xc55536,0x2c576f,0xe2d3a8][(z+16)/8%3])
     box(v,-4.82,z,1.52,.4,2.15,steel)
     box(v,-4.58,z,1.42,.1,1.44,stone)
     for(const i of [-1,1])box(v+i*.56,-5.25,z+1.92,.44,.18,.06,0xffc967)
   }
   for(let z=-20;z<=20;z+=5){
     box(side*18.9,-5.1,z,.19,1.5,.19,0x645341)
     put(new T.IcosahedronGeometry(.85,1),side*18.9,-4,z,0x437358)
   }
   for(let i=0;i<7;i++)box(side*(19.9+i*.89),-5.79,21,.43,.025,2.2,paint)
   for(let i=-3;i<=3;i++){
     const z=i*8,x=side*30
     const h=1.3+((i+3)*3+(side+1))%5
     box(x,-6+h/2,z,5,h,6,0xcaaf89)
     box(x,-6+h,z,5.2,.23,6.2,0xd7c2ac)
     box(x,-5.45+h,z,2.1,1,1.7,steel)
     for(const d of [-1,1])box(x,-5+h,z+d*2,4,.2,1.33,0x345269)
   }
 }
 const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshLambertMaterial({vertexColors:true}))
 parts.forEach(p=>p.dispose())
 return mesh
}
