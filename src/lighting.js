import * as T from 'three/webgpu'
import {climate,rainfall} from './climate.js'
import {coast} from './coast.js'
export function environment(scene,roof){
  const sky=coast(scene),rain=rainfall(scene),advance=climate()
  const fill=new T.HemisphereLight(0xffeddf,0x9084ac,1.6)
  const sun=new T.DirectionalLight(0xffce92,2.5)
  scene.add(fill,sun)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-30,right:30,bottom:-30,top:30,near:.5,far:145})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(1024,1024)
  sun.shadow.normalBias=.036;sun.shadow.bias=-.00022
  scene.fog=new T.FogExp2()
  return (dt,camera,tier,period,weather,occlude)=>{
    const s=advance(dt,period,weather)
    const {day,noon,rain:wet,mist,direction}=s
    sky(s,camera,tier);rain(camera,s,tier)
    fill.color.set(0x849bd2).lerp(new T.Color(0xffe9d6),day)
    fill.intensity=.54+day*1.09
    sun.color.set(0xffbc76).lerp(new T.Color(0xfffaf3),noon)
    sun.intensity=day*(2.9+noon)* (1-.7*wet-.84*mist)
    sun.position.copy(direction).multiplyScalar(70)
    sun.shadow.autoUpdate=tier!=="Low"
    sun.shadow.intensity=tier==='Low'?0:.84
    roof.mat.aoMapIntensity=occlude?1:0
    roof.mat.roughness=1-.75*wet
    return s
  }
}
