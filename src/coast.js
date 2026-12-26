import * as T from 'three/webgpu'
import {uniform,positionLocal,positionWorld,cameraPosition,vec3,mix,float,sin,cos,reflect,normalize,dot,pow} from 'three/tsl'

export function coast(scene){
  const time=uniform(0),sun=uniform(new T.Vector3()),zenith=uniform(new T.Color()),horizon=uniform(new T.Color())
  const light=uniform(new T.Color()),storm=uniform(0),glare=uniform(1)
  function sky(dir){
    const elevation=dir.y.max(0)
    const base=mix(horizon,zenith,elevation.mul(1.55).clamp().pow(.72))
    const facing=dot(dir,sun).clamp()
    const halo=pow(facing,14).mul(.3).add(pow(facing,160).mul(.35))
    const disc=facing.smoothstep(.99915,.99935).mul(2)
    return base.add(light.mul(halo.add(disc)).mul(glare))
  }
  const dome=new T.MeshBasicNodeMaterial({side:T.BackSide,fog:false,depthWrite:false})
  dome.colorNode=sky(normalize(positionWorld.sub(cameraPosition)))
  const sphere=new T.Mesh(new T.SphereGeometry(520,48,24),dome)
  sphere.renderOrder=-100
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
  sea.colorNode=mix(deep,sky(ray),fresnel)
  const plane=new T.PlaneGeometry(620,620,192,192).rotateX(-Math.PI/2)
  const water=new T.Mesh(plane,sea)
  water.position.y=-9
  scene.add(water)
  const cheap=new T.MeshBasicMaterial()
  const simple=new T.PlaneGeometry(620,620).rotateX(-Math.PI/2)
  return (state,camera,tier)=>{
    const {day,noon,rain,mist,direction,seconds}=state
    sphere.position.copy(camera.position)
    const cover=Math.max(rain*.8,mist)
    time.value=seconds;sun.value.copy(direction);storm.value=rain;glare.value=day*(1-cover)
    const overcast=new T.Color(0x95a7b5).multiplyScalar(.16+day*.84)
    horizon.value.set(0x25335b).lerp(new T.Color(0xffa66b),day).lerp(new T.Color(0xbbe6fc),noon).lerp(overcast,cover)
    zenith.value.set(0x040920).lerp(new T.Color(0x495886),day).lerp(new T.Color(0x1764ab),noon).lerp(overcast,cover*.8)
    light.value.set(0xffce80).lerp(new T.Color(0xfff8e0),noon)
    scene.fog.color.copy(horizon.value)
    scene.fog.density=.005+mist*.032+rain*.006
    const low=tier==='Low'
    water.geometry=low?simple:plane;water.material=low?cheap:sea
    cheap.color.copy(horizon.value).multiply(new T.Color(0x65b9c6))
    water.position.y=-9+(low?.12*Math.sin(seconds):0)
  }
}
