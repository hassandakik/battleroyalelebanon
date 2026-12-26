import {atmosphere} from './sky.js'
import * as T from 'three/webgpu'
import {uniform,positionLocal,positionWorld,cameraPosition,vec3,mix,float,sin,cos,reflect,normalize,dot,pow} from 'three/tsl'

export function coast(scene){
  const time=uniform(0),sun=uniform(new T.Vector3()),zenith=uniform(new T.Color()),horizon=uniform(new T.Color())
  const light=uniform(new T.Color()),storm=uniform(0),glare=uniform(1)
  const daylight=uniform(1)
  const clouds=atmosphere(time,storm,daylight,horizon)
  function sky(dir){
    const elevation=dir.y.max(0)
    const base=mix(horizon,zenith,elevation.mul(1.55).clamp().pow(.72))
    const facing=dot(dir,sun).clamp()
    const halo=pow(facing,14).mul(.3).add(pow(facing,160).mul(.35))
    const disc=facing.smoothstep(.99915,.99935).mul(2)
    return clouds(dir,base.add(light.mul(halo.add(disc)).mul(glare)))
  }
  const dome=new T.MeshBasicNodeMaterial({side:T.BackSide,fog:false,depthWrite:false})
  dome.colorNode=sky(normalize(positionWorld.sub(cameraPosition)))
  const sphere=new T.Mesh(new T.SphereGeometry(520,48,24),dome)
  sphere.renderOrder=100
  scene.add(sphere)
  const sea=new T.MeshBasicNodeMaterial({fog:false})
  const t=time
  const p=positionLocal
  const a=p.x.mul(.42).add(p.z.mul(.22)).add(t.mul(1.3))
  const b=p.z.mul(.72).sub(p.x.mul(.15)).sub(t.mul(1.6))
  const swell=storm.mul(.22).add(.16)
  sea.positionNode=p.add(vec3(0,sin(a).add(sin(b).mul(.55)).mul(swell),0))
  const view=normalize(positionWorld.sub(cameraPosition))
  const ripple=sin(positionWorld.z.mul(3.8).add(t.mul(3)).add(sin(positionWorld.x.mul(2)))).mul(.07)
  const normal=normalize(vec3(cos(a).mul(-.078).add(ripple),1,cos(b).mul(.09).add(ripple)))
  const ray=reflect(view,normal)
  const fresnel=float(1).sub(dot(view.negate(),normal).clamp()).pow(4).mul(.68).add(.23)
  const deep=vec3(.018,.24,.29).mul(horizon.add(.05))
  // Distances to the three training harbour walls in world metres.
  const wx=positionWorld.x,wz=positionWorld.z
  const shore=wx.add(9).abs().min(wz.add(27).abs()).min(wx.add(wz.add(27).mul(1.059)).sub(20).abs().mul(.687))
  const breakLine=shore.add(sin(wx.add(t)).mul(.23)).add(sin(wz.mul(1.6).add(t)).mul(.24))
  const foam=breakLine.smoothstep(.3,2.7).oneMinus().mul(ripple.mul(3).add(.47))
  const glint=dot(ray,normalize(vec3(32,10,-37).sub(positionWorld))).clamp().pow(650)
  const surface=mix(deep,sky(ray),fresnel).add(glint.mul(vec3(1,.46,.1)))
  sea.colorNode=mix(surface,horizon.add(.13),foam)
  const plane=new T.PlaneGeometry(620,620,192,192).rotateX(-Math.PI/2)
  const water=new T.Mesh(plane,sea)
  water.position.y=-9
  scene.add(water)
  const cheap=new T.MeshBasicMaterial()
  const twilight=new T.Color(0xffa66b),blue=new T.Color(0xbbe6fc),dusk=new T.Color(0x495886)
  const midday=new T.Color(0x1764ab),white=new T.Color(0xfff8e0),teal=new T.Color(0x65b9c6)
  const overcast=new T.Color()
  const simple=new T.PlaneGeometry(620,620).rotateX(-Math.PI/2)
  return (state,camera,tier)=>{
    const {day,noon,rain,mist,direction,seconds}=state
    daylight.value=day; sphere.position.copy(camera.position)
    const cover=Math.max(rain*.8,mist)
    time.value=seconds;sun.value.copy(direction);storm.value=rain;glare.value=day*(1-cover)
    overcast.set(0x95a7b5).multiplyScalar(.16+day*.84)
    horizon.value.set(0x25335b).lerp(twilight,day).lerp(blue,noon).lerp(overcast,cover)
    zenith.value.set(0x040920).lerp(dusk,day).lerp(midday,noon).lerp(overcast,cover*.8)
    light.value.set(0xffce80).lerp(white,noon)
    scene.fog.color.copy(horizon.value)
    scene.fog.density=.005+mist*.032+rain*.006
    const low=tier==='Low'
    water.geometry=low?simple:plane;water.material=low?cheap:sea
    cheap.color.copy(horizon.value).multiply(teal)
    water.position.y=-9+(low?.12*Math.sin(seconds):0)
  }
}
