import * as T from 'three/webgpu'
export const hours={Dawn:6.6,Noon:12,Sunset:17.25,Night:23}
const conditions={Clear:[0,0],Rain:[1,.28],Fog:[0,1]}
export function climate(){
  const direction=new T.Vector3()
  let lastWeather
  let hour=hours.Sunset,rain=0,mist=0,seconds=0
  return (dt,period,weather)=>{
    seconds+=dt
    if(period==='Cycle')hour=(hour+dt/10)%24
    else hour=hours[period]
    const target=conditions[weather==='Changing'?['Clear','Rain','Fog','Clear'][Math.floor(seconds/30)%4]:weather]
    const k=dt===0&&weather!==lastWeather?1:1-Math.exp(-dt*.65)
    lastWeather=weather
    rain+=(target[0]-rain)*k;mist+=(target[1]-mist)*k
    const angle=(hour-6)*Math.PI/12
    const altitude=Math.sin(angle)
    direction.set(-.38*Math.cos(angle),altitude,-.93*Math.abs(Math.cos(angle))-.09).normalize()
    return {seconds,hour,rain,mist,direction,day:T.MathUtils.smoothstep(altitude,-.18,.15),
      noon:T.MathUtils.smoothstep(altitude,.1,.75)}
  }
}
// Heights in the rain volume are cached once at 25 cm resolution.
// Include roof overhangs so drops never continue under an awning.
export function coverMap(solids){
  const n=256,data=new Float32Array(n*n).fill(-10)
  for(const [x,y,z,w,h,d] of solids){
    const x0=Math.max(0,Math.floor((x-w/2+32)*4)),x1=Math.min(n,Math.ceil((x+w/2+32)*4))
    const z0=Math.max(0,Math.floor((z-d/2+32)*4)),z1=Math.min(n,Math.ceil((z+d/2+32)*4))
    for(let j=z0;j<z1;j++)for(let i=x0;i<x1;i++)data[j*n+i]=Math.max(data[j*n+i],y+h/2)
  }
  return (x,z)=>Math.abs(x)>=32||Math.abs(z)>=32?-10:data[Math.floor((z+32)*4)*n+Math.floor((x+32)*4)]
}
export function rainfall(scene,solids=[]){
  const cover=coverMap(solids)
  const points=new T.BufferAttribute(new Float32Array(1200*6),3)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',points)
  const rain=new T.LineSegments(geo,new T.LineBasicMaterial({transparent:true,depthWrite:false,color:0xd4e8ff}))
  rain.name="Rain"
  rain.frustumCulled=false
  scene.add(rain)
  return (camera,state,tier)=>{
    rain.visible=state.rain>.01
    if(!rain.visible)return
    // Follow the camera volume, but keep individual drops in world space.
    const {x:cx,y:cy,z:cz}=camera.position
    const wrap=(v,n)=>v-n*Math.floor(v/n)
    rain.material.opacity=.42*state.rain
    const count={Low:240,Medium:640,High:1200}[tier]
    let visible=0
    for(let i=0;i<count;i++){
      const x=cx+wrap(i*7.1331+state.seconds*2-cx,28)-14,z=cz+wrap(i*15.4421-cz,28)-14
      const y=cy+10-wrap(state.seconds*17+i*5.717+cy,20)
      const floor=Math.max(cover(x,z),cover(x+.05,z))
      if(y<=floor)continue
      points.setXYZ(visible++,x,y,z);points.setXYZ(visible++,x+.05,Math.max(floor,y-.44),z)
    }
    geo.setDrawRange(0,visible)
    points.needsUpdate=true
  }
}
