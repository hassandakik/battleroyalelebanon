import {carriageway} from './road.js'
import * as T from 'three/webgpu'
import {strip} from './district-data.js'
import {plan,places,roads,distance} from './geo.js'
import {district} from './district.js'
import {tileFaces} from './land.js'
import {scenery,collisionScenery,tree,roofBox} from './scenery.js'

const {width,dz,heights}=strip,span=width-512
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
export function routeData(area){
  const east=plan(places[0]),west=plan(places[1])
  const ox=area===1?width:0,oz=area===1?-dz:0,base=(area===1?west:east).base
  const offset=area===1?[width,east.base-base,-dz]:[-width,west.base-base,dz]
  const tAt=x=>clamp((ox-x-256)/span,0,1)
  function ground(x,z){
    x-=ox;z-=oz
    if(x>=-256)return east.ground(x,z)+east.base-base
    if(x<=256-width)return west.ground(x+width,z-dz)+west.base-base
    const t=(-256-x)/span,v=clamp((z-t*dz)/32+8,0,16),u=t*52
    const i=Math.min(51,Math.floor(u)),j=Math.min(15,Math.floor(v)),a=u-i,b=v-j,k=j*53+i
    const y=(heights[k]*(1-a)+heights[k+1]*a)*(1-b)+(heights[k+53]*(1-a)+heights[k+54]*a)*b-base
    if(t<.05)return T.MathUtils.lerp(east.ground(-256,z-dz*t)+east.base-base,y,t*20)
    if(t>.95)return T.MathUtils.lerp(west.ground(256,z-dz*t)+west.base-base,y,(1-t)*20)
    return y
  }
  // Sample the shared edges once. Keep x in double precision for the
  // centre coordinates used by callers before the vertices are narrowed.
  const across=417,down=129
  const heightsGrid=new Float32Array(across*down),xByColumn=new Float64Array(across)
  for(let col=0;col<across;col++){
    const t=col/416,x=ox-256-t*span
    xByColumn[col]=x
    for(let row=0;row<down;row++)
      heightsGrid[row*across+col]=ground(x,oz-256+row*4+t*dz)
  }
  const tiles=[]
  for(let i=0;i<13;i++)for(let j=0;j<4;j++){
    const vertices=new Float32Array(33*33*3),uv=new Float32Array(33*33*2)
    for(let r=0;r<=32;r++)for(let c=0;c<=32;c++){
      const col=i*32+c,row=j*32+r,t=col/416,k=r*33+c
      vertices[k*3]=xByColumn[col]
      vertices[k*3+1]=heightsGrid[row*across+col]
      vertices[k*3+2]=oz-256+row*4+t*dz
      uv[k*2]=1-t
      uv[k*2+1]=1-row/128
    }
    const centerFraction=(i*32+16)/416
    tiles.push({x:xByColumn[i*32+16],z:oz-256+j*128+64+centerFraction*dz,vertices,indices:tileFaces(true),uv})
  }
  return {ox,oz,offset,ground,tiles,segments:roads(strip).segments,
    limit(p){
      p.x=clamp(p.x,ox-width-222,ox+222)
      const z=oz+dz*tAt(p.x)
      p.z=clamp(p.z,z-222,z+222)
      return p
    }}
}
function corridor(level,path){
  const {ox,oz,offset:[dx,dy,dz2],segments}=path
  const draw=!!level.roof.mat,west=district(level.area===1?0:1,level.roof.dusk,draw)
  for(const mesh of [...west.scene.children]){
    mesh.position.add(new T.Vector3(dx,dy,dz2))
    level.scene.add(mesh)
  }
  function move(shape){shape[0]+=dx;shape[1]+=dy;shape[2]+=dz2}
  for(const box of west.solids)move(box)
  for(const door of west.doors)move(door.shape)
  for(const tile of west.tiles){
    for(let k=0;k<tile.vertices.length;k+=3){
      tile.vertices[k]+=dx;tile.vertices[k+1]+=dy;tile.vertices[k+2]+=dz2
    }
    if(tile.mesh){tile.mesh.position.set(0,0,0);tile.mesh.geometry.computeBoundingSphere()}
  }
  level.solids.push(...west.solids);level.doors.push(...west.doors)
  level.tiles.push(...west.tiles)
  level.limit=path.limit
  level.site.route=path
  if(draw){
    const cv=document.createElement('canvas')
    cv.width=3072;cv.height=896
    const g=cv.getContext('2d')
    g.fillStyle='#a59a83';g.fillRect(0,0,cv.width,cv.height)
    const point=p=>[(p.x+width-256)*cv.width/span,(p.z+256+(p.x+256)*dz/span)*cv.height/512]
    g.lineCap='round'
    for(const pass of [0,1,2])for(const s of segments){
      if(pass===2&&s.type>4)continue
      g.strokeStyle=['#d1c5b0','#373b42','#ffd988'][pass]
      g.lineWidth=[s.width+2,s.width,.22][pass]*1.78
      g.setLineDash(pass===2?[6,7]:[])
      g.beginPath();g.moveTo(...point(s.a));g.lineTo(...point(s.b));g.stroke()
    }
    g.setLineDash([])
    for(const [w,c] of [[9,'#c7b79a'],[7.6,'#515359'],[6.9,'#e9ded0'],[6.6,'#41464a']]){
      g.lineWidth=w*1.75;g.strokeStyle=c
      g.beginPath();g.moveTo(0,511);g.lineTo(cv.width,511);g.stroke()
    }
    g.strokeStyle='#ff9c3a';g.setLineDash([6,3]);g.lineWidth=1.3
    g.beginPath();g.moveTo(0,511);g.lineTo(cv.width,511);g.stroke()
    path.map=cv
    const map=new T.CanvasTexture(cv)
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=4
    const material=new T.MeshStandardNodeMaterial({map})
    carriageway(material,0,level.roof.dusk)
    level.roof.routeMats=[material,west.roof.mat]
    for(const t of path.tiles)t.material=material
  }
  level.tiles.push(...path.tiles)
  const kit=draw?scenery(level.scene,level.roof.dusk):collisionScenery()
  for(let u=-272;u>256-width+10;u-=30)for(let v=-219;v<220;v+=32){
    if(Math.abs(v-36+(u+256)*dz/span)<15||segments.some(s=>distance(u,v,s)<s.width/2+10))continue
    const x=u+ox,z=v+oz,y=path.ground(x,z)
    if((u+v)%5===0){tree(kit,x,y,z,false);continue}
    const h=10+Math.abs((u*7+v*11)%15)
    kit.box(x,y+h/2-6,z,12,h+12,11,0xd2af8e,true)
    roofBox(kit,x,y+h,z,13,.45,12,0x704535)
    for(let k=2;k<h;k+=3.4)for(const sign of [-1,1]){
      kit.box(x,y+k,z+sign*5.5,9,1.4,.14,0x425569,false,Math.floor(k+v+u)%3===0 ? .18 : 0)
      roofBox(kit,x,y+k-.83,z+sign*5.95,10,.19,1.1,0xe2dac3,true)
    }
  }
  kit.finish?.();level.solids.push(...kit.solids)
}

// Raw geographic records stay offline. Only nearby physics and drawing resources
// are active. All coordinates remain within 2.5 km of the initial district.
export function prepare(level,area){
  level.area=area
  if(area===0||area===1)corridor(level,routeData(area))
  for(const [id,t] of level.tiles.entries()){
    t.id=area+'/'+id
    t.x=t.vertices[1632];t.z=t.vertices[1634]
    if(t.mesh){
      t.material=t.mesh.material
      level.scene.remove(t.mesh);t.mesh.geometry.dispose();t.mesh=null
    }
  }
  level.streaming=true
  return level
}
export function windowAt(tiles,p){
  return tiles.filter(t=>Math.abs(t.x-p.x)<=305&&Math.abs(t.z-p.z)<=305)
}
// Draws the parts of one level near a point and returns its physics tiles.
export function showcase(scene,level,children=scene.children.slice()){
  const active=new Set(),users=new Map(),props=[]
  for(const obj of children){
    if(!obj.userData.chunk)continue
    const g=obj.geometry
    g.computeBoundingSphere()
    const center=g.boundingSphere.center.clone().add(obj.position)
    const {vertices,indices}=obj.userData.chunk
    const low=indices===g.index.count?g:new T.BufferGeometry()
    if(low!==g){
      for(const [key,a] of Object.entries(g.attributes))
        low.setAttribute(key,new T.BufferAttribute(a.array.subarray(0,vertices*a.itemSize),a.itemSize,a.normalized))
      low.setIndex(new T.BufferAttribute(g.index.array.subarray(0,indices),1))
    }
    scene.remove(obj)
    props.push({obj,center,g,low,live:null})
  }
  function update(p,tier){
    const radius=tier==='Low'?100:140
    const wanted=new Set(windowAt(level.tiles,p))
    for(const t of wanted)if(!active.has(t)){
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.BufferAttribute(t.vertices,3))
      g.setAttribute('uv',new T.BufferAttribute(t.uv,2))
      g.setIndex(new T.BufferAttribute(t.indices,1))
      if(t.normals)g.setAttribute('normal',new T.BufferAttribute(t.normals(),3))
      else g.computeVertexNormals()
      t.mesh=new T.Mesh(g,t.material);t.mesh.receiveShadow=true
      t.mesh.position.set(t.ox||0,t.oy||0,t.oz||0)
      scene.add(t.mesh);active.add(t)
      users.set(t.material,(users.get(t.material)||0)+1)
    }
    for(const t of active)if(!wanted.has(t)){
      scene.remove(t.mesh);t.mesh.geometry.dispose();t.mesh=null;active.delete(t)
      // Free the texture of a district left behind. It uploads again on return.
      // A corridor can still have other tiles resident at this point.
      const remaining=users.get(t.material)-1
      if(remaining)users.set(t.material,remaining)
      else{
        users.delete(t.material)
        // Retire cached samplers too. Reusing a disposed binding on return
        // leaves the renderer with a null texture.
        t.material.dispose()
        t.material.needsUpdate=true
        t.material.map?.dispose()
        t.material.aoMap?.dispose()
      }
    }
    for(const part of props){
      const {obj,center,g,low,live}=part
      const d=Math.hypot(center.x-p.x,center.z-p.z)
      const source=d>295?null:d>radius?low:g
      if(source===part.source)continue
      // A disposed GPU buffer cannot be reused across LOD or residency changes.
      if(live){scene.remove(live);live.geometry.dispose();part.live=null}
      part.source=source
      if(source){
        const geometry=new T.BufferGeometry()
        for(const [key,a] of Object.entries(source.attributes))
          geometry.setAttribute(key,new T.BufferAttribute(a.array,a.itemSize,a.normalized))
        if(source.index)geometry.setIndex(new T.BufferAttribute(source.index.array,1))
        part.live=new T.Mesh(geometry,obj.material)
        part.live.position.copy(obj.position)
        part.live.castShadow=obj.castShadow
        part.live.receiveShadow=obj.receiveShadow
        part.live.userData=obj.userData
        scene.add(part.live)
      }
    }
    return wanted
  }
  // District-owned resources, unlike shared countryside paint or the
  // home district, can be retired completely and recreated from the seed.
  update.dispose=()=>{
    const materials=new Set(level.tiles.map(t=>t.material))
    for(const t of active){scene.remove(t.mesh);t.mesh.geometry.dispose();t.mesh=null}
    for(const part of props){
      if(part.live){scene.remove(part.live);part.live.geometry.dispose()}
      if(part.low!==part.g)part.low.dispose()
    }
    for(const o of children){
      scene.remove(o);o.geometry?.dispose()
      if(o.material)materials.add(o.material)
    }
    for(const m of materials){m.dispose();m.map?.dispose();m.aoMap?.dispose()}
    active.clear();users.clear();props.length=children.length=0
  }
  update.shift=(dx,dz)=>{
    for(const t of active){t.mesh.position.x-=dx;t.mesh.position.z-=dz}
    for(const part of props)for(const p of [part.center,part.obj.position,part.live?.position])if(p){p.x-=dx;p.z-=dz}
    for(const o of children)if(!o.userData.chunk){o.position.x-=dx;o.position.z-=dz}
  }
  return update
}
export function streamer(level,sim){
  const show=showcase(level.scene,level)
  let lastX=Infinity,lastZ=Infinity,lastTier,count=0
  return (p,tier)=>{
    if(lastTier===tier&&Math.hypot(lastX-p.x,lastZ-p.z)<9)return count
    lastTier=tier;lastX=p.x;lastZ=p.z
    const wanted=show(p,tier)
    sim.stream(wanted,p)
    return count=wanted.size
  }
}
