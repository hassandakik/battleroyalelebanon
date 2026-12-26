import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

export function city(){
  const scene=new T.Scene(), solids=[],parts=[]
  let seed=961
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  function shape(g,x,y,z,color){
    const c=new T.Color(color),n=g.attributes.position.count,colors=new Float32Array(n*3)
    for(let i=0;i<n;i++) c.toArray(colors,i*3)
    g.setAttribute('color',new T.BufferAttribute(colors,3))
    parts.push(g.translate(x,y,z))
  }
  function box(x,y,z,w,h,d,c,solid=false){
    shape(new T.BoxGeometry(w,h,d),x,y,z,c)
    if(solid)solids.push([x,y,z,w,h,d])
  }
  const stone=0xc8aa91,ink=0x334352,paint=0xff7034
  // Roof surface, parapets and route markers
  box(0,-.5,0,36,1,44,0x947f78,true)
  for(let i=-16;i<=16;i+=4)box(i,.002,0,.024,.004,44,ink)
  for(let i=-20;i<=20;i+=4)box(0,.002,i,36,.004,.024,ink)
  for(const s of [-1,1]){
    box(17.8*s,.55,0,.4,1.1,44,stone,true)
    box(0,.55,21.8*s,36,1.1,.4,stone,true)
    box(2.4*s,.006,0,.08,.01,39,0xffda8d)
    for(let i=-18;i<=18;i+=3)box(s*2.15,.01,i,.45,.01,.12,paint)
  }
  for(const [x,z,h] of [[-5,0,2],[5,-6,2.4],[7,5,1.3],[-8,-12,3],[0,-9,.8],[-1,15,1]]){
    box(x,h/2,z,3,h,2,ink,true)
    for(let i=-1;i<=1;i++)box(x+i,h/2,z, .09,h+.04,2.06,0x63727a)
    box(x,h-.16,z,3.04,.16,2.04,paint)
  }
  for(const s of [-1,1]){
    box(s*13,2,5,6,4,8,stone,true)
    box(s*13,4,5,6.3,.24,8.3,ink,true)
    box(s*13,1.4,.98,1.8,2.8,.05,ink)
    shape(new T.CylinderGeometry(1.35,1.35,2,16),s*13,5.1,5,ink)
    box(s*13,6.18,5,1,.15,1,ink)
    for(let i=0;i<6;i++)box(s*13,2+i*.15,9.1,3,.06,.15,ink)
  }
  // Coastal skyline, distant ridges and lit apartment balconies
  box(0,-19,0,700,.4,700,0x397587)
  for(let i=0;i<48;i++){
    const a=i*.131
    if(Math.cos(a)>.6)continue
    shape(new T.ConeGeometry(58,42+rand()*64,7),210*Math.sin(a),-12,210*Math.cos(a),0x505978)
  }
  for(let i=0;i<170;i++){
    const a=i*2.4,r=38+rand()*115,x=Math.sin(a)*r,z=Math.cos(a)*r
    if(z<-30&&x>2&&x<60)continue
    const top=rand()**3*39-7,w=6+rand()*5
    box(x,(top-20)/2,z,w,top+20,8,[0xab8074,0xd4ae8e,0x576176,0x82747b][i%4])
    box(x,top+.24,z,w+.5,.48,8.5,ink)
    if(i%3===0)box(x,top+1,z,2,2,3,ink)
    for(let y=top-2;y>-12;y-=3){
      const side=z<0?1:-1
      box(x,y,z+4*side,w*.81,1.45,.1,rand()<.18?0xffb364:ink)
      box(x,y-.85,z+4*side,w+.2,.2,1.7,stone)
      box(x-Math.sign(x)*w/2,y,z,.12,1.3,6,ink)
    }
  }
  const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshLambertMaterial({vertexColors:true}))
  scene.add(mesh)
  parts.forEach(g=>g.dispose())
  scene.fog=new T.FogExp2(0xe69b83,.009)
  scene.add(new T.HemisphereLight(0xffeddf,0x9084ac,1.6))
  const sun=new T.DirectionalLight(0xffce92,2.5)
  sun.position.set(38,23,-80);scene.add(sun)
  const sky=document.createElement('canvas');sky.width=2048;sky.height=1024
  const ctx=sky.getContext('2d'),gradient=ctx.createLinearGradient(0,220,0,560)
  ;['#182d50','#45688e','#cc8591','#ffc581','#f39862'].forEach((c,i)=>gradient.addColorStop(i/4,c))
  ctx.fillStyle=gradient;ctx.fillRect(0,0,2048,1024)
  ctx.shadowColor='#ff9a35';ctx.shadowBlur=48;ctx.fillStyle='#fff4bc'
  ctx.beginPath();ctx.arc(1410,463,22,0,Math.PI*2);ctx.fill()
  const texture=new T.CanvasTexture(sky);texture.colorSpace=T.SRGBColorSpace
  scene.add(new T.Mesh(new T.SphereGeometry(500,64,32),new T.MeshBasicMaterial({map:texture,side:T.BackSide,fog:false})))
  return {scene,solids}
}
