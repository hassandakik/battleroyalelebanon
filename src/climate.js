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
    const east=Math.cos(angle),side=Math.abs(east)
    // Match the coastal arc outside noon while easing the change in
    // north-south motion where the sun crosses its highest point.
    const turn=Math.min(1,side/.2)
    direction.set(-.38*east,altitude,-.93*side*turn*(2-turn)-.09).normalize()
    return {seconds,hour,rain,mist,direction,day:T.MathUtils.smoothstep(altitude,-.18,.15),
      noon:T.MathUtils.smoothstep(altitude,.1,.75)}
  }
}
// Heights in the rain volume are cached locally at 25 cm resolution.
// Include roof overhangs so drops never continue under an awning.
export function coverMap(solids,cx=0,cz=0,base=-10,data=new Float32Array(256*256)){
  const n=256
  let columns
  data.fill(base)
  function paint(x,y,z,w,h,d,kind=1){
    const x0=Math.max(0,Math.floor((x-cx-w/2+32)*4)),x1=Math.min(n,Math.ceil((x-cx+w/2+32)*4))
    if(x1<=x0)return
    const z0=Math.max(0,Math.floor((z-cz-d/2+32)*4)),z1=Math.min(n,Math.ceil((z-cz+d/2+32)*4))
    if(z1<=z0)return
    if(kind===1){
      const top=y+h/2
      for(let j=z0;j<z1;j++)for(let i=j*n+x0,end=j*n+x1;i<end;i++)data[i]=Math.max(data[i],top)
      return
    }
    columns??=new Float64Array(n)
    for(let i=x0;i<x1;i++)columns[i]=Math.max(0,Math.abs(cx-32+(i+.5)/4-x)-.125)*2/w
    for(let j=z0;j<z1;j++){
      const dz=Math.max(0,Math.abs(cz-32+(j+.5)/4-z)-.125)*2/d
      const row=j*n
      for(let i=x0;i<x1;i++){
        const dx=columns[i]
        // Keep the conservative cell envelope for tanks and sloped roofs.
        if(kind===2&&dx*dx+dz*dz>1)continue
        const edge=kind===0?Math.max(dx,dz):0
        data[row+i]=Math.max(data[row+i],y+h*(.5-Math.min(1,edge)))
      }
    }
  }
  for(const [x,y,z,w,h,d,,roof] of solids){
    if(!roof)paint(x,y,z,w,h,d)
    else if(Math.abs(x-cx)<32+w/2&&Math.abs(z-cz)<32+d/2)
      for(const [u,v,t,a,b,c,kind=0] of roof)paint(x+u,y+v,z+t,a,b,c,kind)
  }
  return (x,z)=>Math.abs(x-cx)>=32||Math.abs(z-cz)>=32?base:data[Math.floor((z-cz+32)*4)*n+Math.floor((x-cx+32)*4)]
}
export function rainfall(scene,solids=[],district=false,origin){
  let ox=0,oz=0,cover,data,phases,revision,lastTime,lastX,lastY,lastZ,lastTier
  // DynamicDrawUsage forces Three to upload on every render, even paused.
  const points=new T.BufferAttribute(new Float32Array(1200*6),3).setUsage(T.StreamDrawUsage)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',points)
  const rain=new T.LineSegments(geo,new T.LineBasicMaterial({transparent:true,depthWrite:false,color:0xd4e8ff}))
  rain.name="Rain"
  rain.frustumCulled=false
  scene.add(rain)
  return (camera,state,tier,current)=>{
    rain.visible=state.rain>.01
    if(!rain.visible)return
    // Seed once rather than spacing particles on correlated diagonal lines.
    // The nested quality prefixes use the same drops, at the same phase.
    if(!phases){
      phases=new Float32Array(3600)
      let seed=731
      for(let i=0;i<phases.length;i++){
        seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5
        phases[i]=(seed>>>0)/4294967296
      }
    }
    // Follow the camera volume, but keep individual drops in world space.
    const {x:cx,y:cy,z:cz}=camera.position
    // Streamed roofs or an origin change can invalidate cover without
    // moving the camera in local coordinates. Reuse the 256 KiB raster.
    const changed=!cover||revision!==current||district&&(Math.abs(cx-ox)>16||Math.abs(cz-oz)>16)
    if(changed){
      if(district){ox=Math.round(cx);oz=Math.round(cz)}
      cover=coverMap(solids,ox,oz,district?-Infinity:-10,data??=new Float32Array(256*256))
      revision=current
    }
    rain.material.opacity=.42*state.rain
    if(!changed&&lastTime===state.seconds&&lastX===cx&&lastY===cy&&lastZ===cz&&lastTier===tier)return
    lastTime=state.seconds;lastX=cx;lastY=cy;lastZ=cz;lastTier=tier
    const wrap=(v,n)=>v-n*Math.floor(v/n)
    const count={Low:240,Medium:640,High:1200}[tier]
    let visible=0
    // The absolute horizontal phase survives floating-origin shifts.
    const wind=state.seconds*2-cx-(origin?.x??0),fall=state.seconds*17+cy,depth=cz+(origin?.z??0)
    for(let i=0;i<count*3;i+=3){
      const x=cx+wrap(phases[i]*28+wind,28)-14,z=cz+wrap(phases[i+2]*28-depth,28)-14
      const y=cy+10-wrap(fall+phases[i+1]*20,20)
      const floor=Math.max(cover(x,z),cover(x+.05,z))
      if(y<=floor)continue
      points.setXYZ(visible++,x,y,z);points.setXYZ(visible++,x+.05,Math.max(floor,y-.44),z)
    }
    geo.setDrawRange(0,visible)
    points.clearUpdateRanges()
    if(visible){points.addUpdateRange(0,visible*3);points.needsUpdate=true}
  }
}
