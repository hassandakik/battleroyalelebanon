import {atmosphere} from './sky.js'
import * as T from 'three/webgpu'
import {texture,vec2,uniform,positionLocal,positionWorld,cameraPosition,vec3,mix,float,sin,cos,reflect,normalize,dot,pow} from 'three/tsl'

export function coast(scene,base,travels=false,grain){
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
  // South rebases the world by multiples of 256 m. Whole wave cycles
  // per tile keep crests continuous. Bend the fronts with a long swell.
  const unit=2*Math.PI/256
  const ax=travels?17*unit:.42,az=travels?9*unit:.22
  const bx=travels?6*unit:.15,bz=travels?29*unit:.72
  const long=px.mul(3*unit).sub(pz.mul(5*unit)).add(t.mul(.48))
  const a=px.mul(ax).add(pz.mul(az)).add(t.mul(1.3)).add(travels?sin(long).mul(1.8):0)
  const b=pz.mul(bz).sub(px.mul(bx)).sub(t.mul(1.6))
  const swell=storm.mul(.22).add(.16)
  sea.positionNode=p.add(vec3(0,sin(a).add(sin(b).mul(.55)).mul(swell),0))
  const view=normalize(positionWorld.sub(cameraPosition))
  const ripple=sin(positionWorld.z.mul(3.8).add(t.mul(3)).add(sin(positionWorld.x.mul(2)))).mul(.07)
  // Normal from the exact derivatives of the two displacement waves.
  const bend=travels?cos(long).mul(1.8*unit):float(0)
  const slopeX=cos(a).mul(bend.mul(3).add(ax)).sub(cos(b).mul(bx*.55)).mul(swell)
  const slopeZ=cos(a).mul(float(az).sub(bend.mul(5))).add(cos(b).mul(bz*.55)).mul(swell)
  // Two bands of the existing mipmapped street grain break up the
  // repeated wave pattern. World periods divide a 256 m origin shift.
  const wind=travels&&grain?texture(grain,positionWorld.xz.div(vec2(32,16)).add(vec2(t.mul(.014),0))).r.sub(.5):float(0)
  const chop=travels&&grain?texture(grain,positionWorld.zx.div(vec2(8,32)).sub(vec2(t.mul(.055),t.mul(.006)))).r.sub(.5):float(0)
  const normal=travels?normalize(vec3(wind.mul(.41).sub(slopeX),1,chop.mul(.55).sub(slopeZ))):
    normalize(vec3(ripple.sub(slopeX),1,ripple.sub(slopeZ)))
  const ray=reflect(view,normal)
  const fresnel=float(1).sub(dot(view.negate(),normal).clamp()).pow(4).mul(.68).add(.23)
  const deep=vec3(.018,.24,.29).mul(horizon.add(.05))
  let waterColor
  if(base===undefined){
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
    waterColor=mix(surface,horizon.add(.13),foam)
  }else{
    // A moving sun path replaces the rooftop beacon away from training.
    const spec=dot(ray,sun).clamp().pow(180).mul(glare)
    waterColor=mix(deep,sky(ray),fresnel).add(light.mul(spec))
  }
  const haze=uniform(.005)
  const far=positionWorld.sub(cameraPosition).length().mul(haze).pow(2).negate().exp()
  sea.colorNode=mix(horizon,waterColor,far)
  // Avoid allocating the detailed grid until a quality tier uses waves.
  const half=travels?512:310
  let plane
  function waves(){
    // The shaders derive normals and sampling coordinates from position.
    // Write only the indexed positions and preserve the original grid.
    const divisions=192,stride=divisions+1,step=2*half/divisions
    const axis=new Float32Array(stride)
    for(let i=0;i<stride;i++){
      const v=Math.fround(i*step-half)/half
      axis[i]=half*v*(.32+.68*v*v)
    }
    const positions=new Float32Array(stride*stride*3)
    const indices=new Uint16Array(divisions*divisions*6)
    for(let z=0,k=0;z<stride;z++)for(let x=0;x<stride;x++,k+=3){
      positions[k]=axis[x];positions[k+2]=axis[z]
    }
    for(let z=0,k=0;z<divisions;z++)for(let x=0;x<divisions;x++){
      const a=z*stride+x,b=a+stride
      indices[k++]=a;indices[k++]=b;indices[k++]=a+1
      indices[k++]=b;indices[k++]=b+1;indices[k++]=a+1
    }
    const grid=new T.BufferGeometry()
    grid.setAttribute('position',new T.BufferAttribute(positions,3))
    grid.setIndex(new T.BufferAttribute(indices,1))
    return grid
  }
  const cheap=new T.MeshBasicNodeMaterial({fog:false})
  cheap.colorNode=mix(horizon,deep,mix(float(.12),float(.94),far))
  if(travels){
    const wave=wind.add(chop)
    const glitter=wave.smoothstep(.26,.55).mul(glare)
    cheap.colorNode=mix(horizon,deep.mul(wave.mul(.28).add(1)).add(light.mul(glitter).mul(.15)),far)
  }
  const twilight=new T.Color(0xffa66b),blue=new T.Color(0xbbe6fc),dusk=new T.Color(0x495886)
  const midday=new T.Color(0x1764ab),white=new T.Color(0xfff8e0)
  const overcast=new T.Color()
  // Two giant triangles can clip through inland terrain on low quality.
  // Subdivide the flat sheet while retaining the single cheap draw.
  const divisions=travels?16:1
  const simple=new T.PlaneGeometry(half*2,half*2,divisions,divisions).rotateX(-Math.PI/2)
  const water=new T.Mesh(simple,cheap)
  water.name='Sea'
  scene.add(water)
  let priorDay,priorNoon,priorCover
  return (state,camera,tier,descent=0,stormLift=descent)=>{
    const {day,noon,rain,mist,direction,seconds}=state
    daylight.value=day; sphere.position.copy(camera.position)
    const cover=Math.max(rain*.8,mist)
    time.value=seconds;sun.value.copy(direction);storm.value=rain
    // Fixed light and weather reuse the same sky and reflection palette.
    // Direction, wave time and altitude fog still update independently.
    if(day!==priorDay||noon!==priorNoon||cover!==priorCover){
      priorDay=day;priorNoon=noon;priorCover=cover
      glare.value=day*(1-cover)
      overcast.set(0x95a7b5).multiplyScalar(.16+day*.84)
      horizon.value.set(0x25335b).lerp(twilight,day).lerp(blue,noon).lerp(overcast,cover)
      zenith.value.set(0x040920).lerp(dusk,day).lerp(midday,noon).lerp(overcast,cover*.8)
      light.value.set(0xffce80).lerp(white,noon)
      scene.fog.color.copy(horizon.value)
    }
    // The high view looks through less ground haze. Retain the storm's
    // tint and rain, and blend back to the unchanged ground density.
    const groundMist=mist*.032+rain*.006
    scene.fog.density=base===undefined?.005+groundMist:
      T.MathUtils.lerp(.0075,.0045,descent)+
      T.MathUtils.lerp(groundMist,mist*.002+rain*.0009,1-(1-stormLift)**3)
    const low=tier==='Low'
    water.geometry=low?simple:(plane??=waves());water.material=low?cheap:sea
    haze.value=scene.fog.density
    if(travels){
      water.position.x=Math.round(camera.position.x/64)*64
      water.position.z=Math.round(camera.position.z/64)*64
      drift.value.set(water.position.x&255,water.position.z&255)
    }
    water.position.y=(base===undefined?-9:-base-.65)+(low?.12*Math.sin(seconds):0)
  }
}
