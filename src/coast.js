import {atmosphere} from './sky.js'
import * as T from 'three/webgpu'
import {uniform,positionLocal,positionWorld,cameraPosition,vec3,mix,float,sin,cos,reflect,normalize,dot,pow} from 'three/tsl'

export function coast(scene,base,travels=false){
  const drift=uniform(new T.Vector2())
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
  const px=p.x.add(drift.x),pz=p.z.add(drift.y)
  const a=px.mul(.42).add(pz.mul(.22)).add(t.mul(1.3))
  const b=pz.mul(.72).sub(px.mul(.15)).sub(t.mul(1.6))
  const swell=storm.mul(.22).add(.16)
  sea.positionNode=p.add(vec3(0,sin(a).add(sin(b).mul(.55)).mul(swell),0))
  const view=normalize(positionWorld.sub(cameraPosition))
  const ripple=sin(positionWorld.z.mul(3.8).add(t.mul(3)).add(sin(positionWorld.x.mul(2)))).mul(.07)
  // Normal from the exact derivatives of the two displacement waves.
  const slopeX=cos(a).mul(.42).sub(cos(b).mul(.0825)).mul(swell)
  const slopeZ=cos(a).mul(.22).add(cos(b).mul(.396)).mul(swell)
  const normal=normalize(vec3(ripple.sub(slopeX),1,ripple.sub(slopeZ)))
  const ray=reflect(view,normal)
  const fresnel=float(1).sub(dot(view.negate(),normal).clamp()).pow(4).mul(.68).add(.23)
  const deep=vec3(.018,.24,.29).mul(horizon.add(.05))
  // Distances to the three training harbour walls in world metres.
  const wx=positionWorld.x,wz=positionWorld.z
  const shore=wx.add(9).abs().min(wz.add(27).abs()).min(wx.add(wz.add(27).mul(1.059)).sub(20).abs().mul(.687))
  const breakLine=shore.add(sin(wx.add(t)).mul(.23)).add(sin(wz.mul(1.6).add(t)).mul(.24))
  const foam=breakLine.smoothstep(.3,2.7).oneMinus().mul(ripple.mul(3).add(.47))
  // Intersect the reflected ray with the beacon at its world coordinates.
  const dz=float(-37).sub(wz)
  const distance=dz.div(ray.z.abs().max(.001)).abs()
  const reflected=positionWorld.add(ray.mul(distance))
  const by=reflected.y
  const bx=reflected.x.sub(32).abs()
  const toward=dz.mul(ray.z).smoothstep(0,.15)
  const band=by.add(6).div(3).floor().mod(2)
  const paint=mix(vec3(.92,.81,.65),vec3(.54,.09,.032),band)
  const radius=float(2.42).sub(by.add(6).mul(.073))
  const body=bx.sub(radius).smoothstep(-.08,.08).oneMinus().mul(by.smoothstep(-6.1,-6)).mul(by.smoothstep(9,9.15).oneMinus())
  const lamp=bx.smoothstep(1.15,1.22).oneMinus().mul(by.smoothstep(9,9.2)).mul(by.smoothstep(10.9,11.1).oneMinus())
  const glint=dot(ray,normalize(vec3(32,10,-37).sub(positionWorld))).clamp().pow(650)
  const image=mix(sky(ray),paint.mul(daylight.mul(.72).add(.06)),body.mul(toward))
  const surface=mix(deep,image,fresnel).add(glint.add(lamp.mul(toward)).mul(vec3(1,.46,.1)))
  const haze=uniform(.005)
  const far=positionWorld.sub(cameraPosition).length().mul(haze).pow(2).negate().exp()
  sea.colorNode=mix(horizon,mix(surface,horizon.add(.13),foam),far)
  const plane=new T.PlaneGeometry(620,620,192,192).rotateX(-Math.PI/2)
  // More vertices near the shore. Distant waves fade into atmospheric haze.
  const pos=plane.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)/310,z=pos.getZ(i)/310
    pos.setXYZ(i,310*x*(.32+.68*x*x),0,310*z*(.32+.68*z*z))
  }
  const water=new T.Mesh(plane,sea)
  water.name='Sea'
  water.position.y=-9
  scene.add(water)
  const cheap=new T.MeshBasicNodeMaterial({fog:false})
  cheap.colorNode=mix(horizon,deep,mix(float(.12),float(.94),far))
  const twilight=new T.Color(0xffa66b),blue=new T.Color(0xbbe6fc),dusk=new T.Color(0x495886)
  const midday=new T.Color(0x1764ab),white=new T.Color(0xfff8e0)
  const overcast=new T.Color()
  // Two giant triangles can clip through inland terrain on low quality.
  // Subdivide the flat sheet while retaining the single cheap draw.
  const divisions=travels?8:1
  const simple=new T.PlaneGeometry(620,620,divisions,divisions).rotateX(-Math.PI/2)
  return (state,camera,tier,descent=0)=>{
    const {day,noon,rain,mist,direction,seconds}=state
    daylight.value=day; sphere.position.copy(camera.position)
    const cover=Math.max(rain*.8,mist)
    time.value=seconds;sun.value.copy(direction);storm.value=rain;glare.value=day*(1-cover)
    overcast.set(0x95a7b5).multiplyScalar(.16+day*.84)
    horizon.value.set(0x25335b).lerp(twilight,day).lerp(blue,noon).lerp(overcast,cover)
    zenith.value.set(0x040920).lerp(dusk,day).lerp(midday,noon).lerp(overcast,cover*.8)
    light.value.set(0xffce80).lerp(white,noon)
    scene.fog.color.copy(horizon.value)
    // Keep the sea and land in the same haze during a clear drop.
    const lift=.003*descent*(1-Math.max(mist,rain))
    scene.fog.density=(base===undefined?.005:.0075-lift)+mist*.032+rain*.006
    const low=tier==='Low'
    water.geometry=low?simple:plane;water.material=low?cheap:sea
    haze.value=scene.fog.density
    if(travels){water.position.x=drift.value.x=Math.round(camera.position.x/64)*64;water.position.z=drift.value.y=Math.round(camera.position.z/64)*64}
    water.position.y=(base===undefined?-9:-base-.65)+(low?.12*Math.sin(seconds):0)
  }
}
