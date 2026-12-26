import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Training scenery only. The mouth of the bay matches the buildings
// excluded by the skyline generator; the seawall extends below wave troughs.
export function harbor(scene){
  const coast=new T.Shape()
  const outline=[[-190,-190],[190,-190],[190,180],[182,180],[20,27],[-9,27],[-9,180],[-190,180]]
  for(const [i,[x,z]] of outline.entries())if(i)coast.lineTo(x,z);else coast.moveTo(x,z)
  coast.closePath()
  const land=new T.ExtrudeGeometry(coast,{depth:6,bevelEnabled:false}).rotateX(-Math.PI/2).translate(0,-12,0)
  scene.add(new T.Mesh(land,new T.MeshLambertMaterial({color:0x756861})))
  const lit=[],dark=[]
  for(let i=0;i<3;i++){
    const [x,z]=outline[3+i],[u,v]=outline[4+i]
    const l=Math.hypot(x-u,v-z),a=Math.atan2(v-z,u-x)
    dark.push(new T.BoxGeometry(l,.8,1.8).rotateY(a).translate((x+u)/2,-5.75,-(z+v)/2))
    for(let d=0;d<l;d+=10){
      const cx=x+d*Math.cos(a),cz=-z-d*Math.sin(a)
      dark.push(new T.CylinderGeometry(.08,.12,3,6).translate(cx,-4,cz))
      lit.push(new T.SphereGeometry(.22,6,5).translate(cx,-2.43,cz))
    }
  }
  // A striped harbour beacon, visible over the parapet.
  const tower=new T.Group()
  tower.position.set(32,-6,-37)
  dark.push(new T.CylinderGeometry(3.35,4.25,5,24).translate(32,-8.5,-37))
  for(let i=0;i<5;i++){
    const band=new T.Mesh(new T.CylinderGeometry(2.2-i*.22,2.42-i*.22,3,16),
      new T.MeshLambertMaterial({color:i%2?0xb6472c:0xffebca}))
    band.position.y=1.5+i*3;tower.add(band)
  }
  scene.add(tower)
  dark.push(new T.CylinderGeometry(2.3,2.3,.32,16).translate(32,9,-37),
    new T.ConeGeometry(1.9,1.3,16).translate(32,11.75,-37))
  lit.push(new T.CylinderGeometry(1.18,1.18,2,16).translate(32,10,-37))
  scene.add(new T.Mesh(mergeGeometries(dark),new T.MeshLambertMaterial({color:0x344155})))
  scene.add(new T.Mesh(mergeGeometries(lit),new T.MeshBasicMaterial({color:0xffca71})))
}
