import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// A pressure shell with an inset camera, ceramic cheek plates and vented
// motor housings. The bright iris and warning arcs share a second batch.
function shell(){
  const parts=[]
  const graphite=0x1b2c39,alloy=0x6e8592,ceramic=0xeed9b1,amber=0xff6928
  function add(g,color){
    const c=new T.Color(color),colors=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<colors.length;i+=3)c.toArray(colors,i)
    g.setAttribute('color',new T.BufferAttribute(colors,3))
    parts.push(g)
  }
  function panel(x,y,z,w,h,d,tilt,color){
    add(new T.BoxGeometry(w,h,d).rotateZ(tilt).translate(x,y,z),color)
  }
  function lens(radius,depth,z,color){
    add(new T.CylinderGeometry(radius,radius*1.08,depth,16).rotateX(Math.PI/2).translate(0,0,z),color)
  }
  add(new T.SphereGeometry(.62,12,8).scale(1,.96,.94),graphite)
  lens(.365,.17,.48,alloy)
  lens(.33,.15,.52,graphite)
  lens(.225,.04,.603,0x051725)
  for(const s of [-1,1]){
    panel(s*.53,0,0,.23,.46,.45,0,alloy)
    panel(s*.54,0,.245,.18,.41,.08,0,graphite)
    for(let j=-1;j<=1;j++)panel(s*.54,j*.105,.291,.12,.034,.02,0,amber)
    for(const y of [-1,1]){
      panel(s*.345,y*.37,.185,.26,.235,.33,-s*y*.74,ceramic)
      panel(s*.341,y*.367,.356,.06,.222,.02,-s*y*.74,amber)
    }
    panel(0,s*.526,.11,.32,.135,.29,0,alloy)
    panel(0,s*.533,.267,.18,.055,.035,0,graphite)
  }
  return mergeGeometries(parts)
}
function signals(){
  const parts=[new T.CircleGeometry(.123,16).translate(0,0,.631),
    new T.RingGeometry(.164,.19,20).translate(0,0,.628)]
  for(let i=0;i<4;i++){
    const turn=i*Math.PI/2
    parts.push(new T.RingGeometry(.72,.79,9,1,turn+.096,Math.PI/2-.192))
    parts.push(new T.PlaneGeometry(.12,.052).translate(.73,0,0).rotateZ(turn))
  }
  return mergeGeometries(parts)
}
export function sentries(scene,targets){
  const hull=new T.InstancedMesh(shell(),new T.MeshStandardMaterial({vertexColors:true,metalness:.32,roughness:.45}),targets.length)
  const lights=new T.InstancedMesh(signals(),new T.MeshBasicMaterial({side:T.DoubleSide}),targets.length)
  hull.name='Sentry housings';lights.name='Sentry signals'
  hull.castShadow=hull.receiveShadow=true
  // The visible prefix changes when a target is removed or respawns.
  // Keep a fixed conservative bound including the expanded warning arcs.
  const bounds=new T.Sphere().setFromPoints(targets.map(t=>t.root.position))
  bounds.radius+=1.2
  for(const mesh of [hull,lights]){
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.boundingSphere=bounds.clone()
    mesh.visible=false
    scene.add(mesh)
  }
  const tint=new T.Color(),eye=new T.Vector3()
  return (enabled,player)=>{
    let n=0
    eye.set(player.x,player.y+.45,player.z)
    for(const t of targets){
      const {root,halo,timer}=t
      root.visible=enabled&&t.hp>0
      if(!root.visible)continue
      // Track the player rather than rotating in place when the camera turns.
      root.lookAt(eye)
      const charging=timer>0&&timer<=30
      const radius=charging?1+.45*timer/30:1
      halo.scale.set(radius,radius,1)
      root.updateMatrixWorld()
      hull.setMatrixAt(n,root.matrixWorld)
      lights.setMatrixAt(n,halo.matrixWorld)
      lights.setColorAt(n,tint.set(charging?0xff3925:timer?0xffcb52:0xff9146))
      n++
    }
    for(const mesh of [hull,lights]){
      mesh.count=n;mesh.visible=n>0
      if(n)mesh.instanceMatrix.needsUpdate=true
    }
    if(n)lights.instanceColor.needsUpdate=true
  }
}
