import {streetSurface} from './surfaces.js'
import * as T from 'three/webgpu'
import {PCFShadowFilter,mix} from 'three/tsl'
import {climate,rainfall} from './climate.js'
import {coast} from './coast.js'
import {facadeRain,sceneryRoots} from './scenery.js'
export function environment(scene,roof,coordinateSystem=T.WebGLCoordinateSystem){
  const grain=roof.district?streetSurface(roof):null
  const sky=coast(scene,roof.base,roof.travels,grain),rain=rainfall(scene,roof.solids,roof.district,roof.origin)
  let advance=climate()
  const damp=roof.dusk&&facadeRain(roof.dusk)
  const fill=new T.HemisphereLight(0xffeddf,0x9084ac,1.6)
  const sun=new T.DirectionalLight(0xffce92,2.5)
  scene.add(fill,sun)
  if(roof.district)scene.add(sun.target)
  sun.castShadow=true
  // Three builds the light matrix before its first nested shadow render.
  // Use the active backend depth convention from the very first frame.
  sun.shadow.camera.coordinateSystem=coordinateSystem
  Object.assign(sun.shadow.camera,{left:-30,right:30,bottom:-30,top:30,near:.5,far:145})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(1024,1024)
  // Fade only the outer six metres of the moving district shadow map.
  // A receiver crossing its border should meet full light continuously.
  if(roof.district)sun.shadow.filterNode=params=>{
    const uv=params.shadowCoord.xy
    const edge=uv.min(uv.oneMinus())
    return mix(1,PCFShadowFilter(params),edge.x.min(edge.y).smoothstep(0,.1))
  }
  // Initialize the shadow target once even when starting on Low. Otherwise
  // later shader bindings can retain a disposed depth texture on promotion.
  sun.shadow.needsUpdate=true
  sun.shadow.normalBias=.036;sun.shadow.bias=-.00022
  // Match the shadow camera's orthographic basis. Quantizing world axes
  // instead moves the projection by fractional texels as the player walks.
  const right=new T.Vector3(),up=new T.Vector3(),lightOffset=new T.Vector3(),staticCasters=new WeakMap()
  let lightHour
  const shadowProjection=new T.Matrix4()
  let shadowRevision=0
  const origin=roof.origin, startX=origin?.x??0, startZ=origin?.z??0
  // Chunk spheres overlap the narrow shadow volume even when all their
  // geometry is safely outside it. Keep color/receive passes untouched.
  function shadowBounds(){
    sun.updateWorldMatrix(true,false);sun.target.updateWorldMatrix(true,false)
    sun.shadow.updateMatrices(sun)
    if(!shadowProjection.equals(sun.shadow.matrix)){
      shadowProjection.copy(sun.shadow.matrix);shadowRevision++
    }
    const frustum=sun.shadow.getFrustum()
    // The light update refreshed the scene. Consecutive sibling chunks
    // can also share their parent's current world transform in this pass.
    let parent=scene
    function check(o){
      if(!o.userData.chunk)return
      let entry=staticCasters.get(o)
      if(!o.castShadow&&!entry)return
      const g=o.geometry
      if(!g.boundingBox)g.computeBoundingBox()
      if(o.parent!==parent){parent=o.parent;parent.updateWorldMatrix(true,false)}
      o.updateWorldMatrix(false,false)
      if(!entry){
        entry={g:null,matrix:new T.Matrix4(),box:new T.Box3(),revision:-1}
        staticCasters.set(o,entry)
      }
      const moved=entry.g!==g||!entry.matrix.equals(o.matrixWorld)
      if(moved){
        entry.g=g;entry.matrix.copy(o.matrixWorld)
        entry.box.copy(g.boundingBox).applyMatrix4(o.matrixWorld).expandByScalar(.25)
      }
      // Each chunk tracks its own result so returning chunks refresh even
      // if the light changed while they were hidden or out of the stream.
      if(moved||entry.revision!==shadowRevision){
        o.castShadow=frustum.intersectsBox(entry.box);entry.revision=shadowRevision
      }
    }
    for(const o of scene.children)if(o.visible){
      if(sceneryRoots.has(o))o.traverseVisible(check)
      else check(o)
    }
  }
  function snap(axis,step,dx,dz){
    // A streamed-map rebase translates both the camera and the scenery.
    // Snap in the initial map frame so the shadow texel grid translates too.
    const u=sun.target.position.dot(axis)+dx*axis.x+dz*axis.z
    sun.target.position.addScaledVector(axis,Math.round(u/step)*step-u)
  }
  const distant=scene.getObjectByName('Far balconies')
  const warm=new T.Color(0xffe9d6),white=new T.Color(0xfffaf3)
  const moon=new T.Color(0x8db6ff),moonDirection=new T.Vector3(.21,.4,-1).normalize()
  scene.fog=new T.FogExp2()
  const update=(dt,camera,tier,period,weather,occlude,shadows=true,descent=0,avatar=null,stormLift=descent)=>{
    const s=advance(dt,period,weather)
    const {day,noon,rain:wet,mist,direction,hour}=s
    sky(s,camera,tier,descent,stormLift);rain(camera,s,tier,roof.coverRevision)
    if(distant)distant.visible=tier!=='Low'
    // Cool diffuse skylight keeps foreground silhouettes readable when
    // the moon is obscured. Preserve the same midday illumination.
    fill.intensity=1.02+day*.61+.32*(1-day)*mist
    if(roof.dusk){roof.dusk.value=1-day;damp.value=wet}
    if(roof.night){
      roof.night.value=1-day
      roof.lamps.material.color.setScalar(.4+1.5*(1-day))
    }
    sun.intensity=(day*(2.9+noon)+.78*(1-day))* (1-.7*wet-.84*mist)
    // The camera moves independently of the solar direction. Preserve the
    // light-space basis until the hour changes, even during weather blends.
    const {camera:view,mapSize}=sun.shadow
    if(hour!==lightHour){
      lightHour=hour
      fill.color.set(0x849bd2).lerp(warm,day)
      sun.color.set(0xffbc76).lerp(white,noon).lerp(moon,1-day)
      lightOffset.copy(direction).lerp(moonDirection,1-day).normalize().multiplyScalar(70)
      if(roof.district){
        right.crossVectors(view.up,lightOffset).normalize()
        up.crossVectors(lightOffset,right).normalize()
      }
    }
    sun.position.copy(lightOffset)
    if(roof.district){
      sun.target.position.copy(camera.position)
      const dx=origin?origin.x-startX:0,dz=origin?origin.z-startZ:0
      snap(right,(view.right-view.left)/mapSize.x,dx,dz)
      snap(up,(view.top-view.bottom)/mapSize.y,dx,dz)
      sun.position.add(sun.target.position)
    }
    sun.shadow.autoUpdate=shadows&&tier!=="Low"
    sun.shadow.intensity=!shadows||tier==='Low'?0:.84
    if(roof.district&&(sun.shadow.autoUpdate||sun.shadow.needsUpdate))shadowBounds()
    roof.contact?.(occlude?avatar:null)
    roof.mat.aoMapIntensity=occlude?1:0
    roof.mat.roughness=1-.75*wet
    if(roof.routeMats)for(const mat of roof.routeMats){
      mat.roughness=roof.mat.roughness;mat.aoMapIntensity=occlude?1:0
    }
    roof.wet.value=wet
    return s
  }
  update.reset=()=>{advance=climate()}
  return update
}
