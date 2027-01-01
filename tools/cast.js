// Builds public/cast.bin, the realistic character pack, from a checkout of
// the Microsoft Rocketbox Avatar Library (MIT, see NOTICES.txt).
//   node tools/cast.js <path to the library checkout> [output file]
// Run by hand when the chosen avatars or motions change; its output is
// committed and `npm run build` never runs it. Needs no network: it reads
// the FBX meshes and TGA pictures named below, keeps 22 bones, bakes the
// fingers into a grip, thins each mesh to about 8,000 triangles (TRIANGLES
// changes that), packs one picture per figure and a few motions.
// Pictures are encoded by the Chromium that Playwright (a development
// dependency) already installs, so no image library is added.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {pathToFileURL} from 'node:url'
import {castBones,encodeCast,packNormal} from '../src/cast.js'

// Exactly what ships. NOTICES.txt names the same files.
export const avatars=['Military_Male_01','Military_Male_03','Military_Male_04','Military_Female_01','Military_Male_02','Military_Male_05']
export const motions=[
 {name:'idle',file:'all_animations_max_motextr_static/m_idle_neutral_01.max.fbx',fps:15,from:0,seconds:8},
 {name:'walk',file:'all_animations_max_motextr_xy/m_walk_neutral.max.fbx',cycle:32},
 {name:'run',file:'all_animations_max_motextr_xy/m_run_neutral.max.fbx',cycle:24},
 {name:'sprint',file:'all_animations_max_motextr_xy/m_run_fast_01.max.fbx',cycle:20}
]
const source={pelvis:'Bip01_Pelvis',spine:'Bip01_Spine',chest:'Bip01_Spine1',ribs:'Bip01_Spine2',neck:'Bip01_Neck',head:'Bip01_Head',
 collarL:'Bip01_L_Clavicle',armL:'Bip01_L_UpperArm',foreL:'Bip01_L_Forearm',handL:'Bip01_L_Hand',
 collarR:'Bip01_R_Clavicle',armR:'Bip01_R_UpperArm',foreR:'Bip01_R_Forearm',handR:'Bip01_R_Hand',
 thighL:'Bip01_L_Thigh',shinL:'Bip01_L_Calf',footL:'Bip01_L_Foot',toeL:'Bip01_L_Toe0',
 thighR:'Bip01_R_Thigh',shinR:'Bip01_R_Calf',footR:'Bip01_R_Foot',toeR:'Bip01_R_Toe0'}
const names=castBones.map(b=>b[0]),parents=castBones.map(b=>b[1]),slot=n=>names.indexOf(n)
// The limb a bone points along; the reference stance hangs these straight down.
const along={armL:'foreL',foreL:'handL',armR:'foreR',foreR:'handR',thighL:'shinL',shinL:'footL',thighR:'shinR',shinR:'footR'}
const follows={handL:'foreL',handR:'foreR'}

let T,FBXLoader
async function three(){
 if(T)return
 // The FBX reader only wants these names to exist; it draws nothing.
 globalThis.self??=globalThis;globalThis.window??=globalThis
 globalThis.document??={createElementNS:()=>({style:{},addEventListener(){},removeEventListener(){}}),createElement:()=>({style:{},getContext:()=>null})}
 T=await import('three');({FBXLoader}=await import('three/addons/loaders/FBXLoader.js'))
}
function scene(path){
 const file=readFileSync(path),warn=console.warn
 console.warn=()=>{}
 try{
   const root=new FBXLoader().parse(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'')
   root.updateMatrixWorld(true)
   return root
 }finally{console.warn=warn}
}
// Library space is centimetres, +Y up, facing +Z. The game is metres,
// +Y up, facing -Z: a half turn about Y.
const place=v=>v.set(-v.x*.01,v.y*.01,-v.z*.01)
const half=()=>new T.Quaternion(0,1,0,0)
function joints(root){
 const P=[],W=[]
 for(const n of names){
   const b=root.getObjectByName(source[n])
   if(!b)throw Error('Missing bone '+source[n])
   P.push(place(new T.Vector3().setFromMatrixPosition(b.matrixWorld)))
   W.push(half().multiply(new T.Quaternion().setFromRotationMatrix(new T.Matrix4().extractRotation(b.matrixWorld))))
 }
 return {P,W}
}
// World turn from the bind stance to the reference stance, per bone. The
// reference stance hangs the limbs straight down with every hinge across the
// body, so a turn about X bends an elbow or a knee. The first figure defines
// it; the others take the same original bone directions, which keeps one
// set of motions right for every figure.
function reference({P,W},ref){
 if(ref)return W.map((w,i)=>ref[i].clone().multiply(w.clone().invert()))
 const down=new T.Vector3(0,-1,0),up=new T.Vector3(0,1,0)
 const A=names.map(()=>new T.Quaternion())
 for(const [n,child] of Object.entries(along)){
   const i=slot(n),a=A[i].setFromUnitVectors(P[slot(child)].clone().sub(P[i]).normalize(),down)
   // The original hinge is the bone's own Z axis.
   const hinge=new T.Vector3(0,0,1).applyQuaternion(a.clone().multiply(W[i]))
   const twist=hinge.x>0?Math.atan2(hinge.z,hinge.x):Math.atan2(-hinge.z,-hinge.x)
   a.premultiply(new T.Quaternion().setFromAxisAngle(up,twist))
 }
 for(const [n,from] of Object.entries(follows))A[slot(n)].copy(A[slot(from)])
 // Feet keep flat and point ahead once the shin's toe-out is taken up.
 for(const side of ['L','R']){
   const shin=slot('shin'+side),hinge=new T.Vector3(0,0,1).applyQuaternion(W[shin])
   const twist=new T.Quaternion().setFromAxisAngle(up,hinge.x>0?Math.atan2(hinge.z,hinge.x):Math.atan2(-hinge.z,-hinge.x))
   A[slot('foot'+side)].copy(twist);A[slot('toe'+side)].copy(twist)
 }
 return A
}

function tga(path){
 const b=readFileSync(path),w=b.readUInt16LE(12),h=b.readUInt16LE(14),bpp=b[16]>>3
 if(b[2]!==2||b[1]||(bpp!==3&&bpp!==4))throw Error('Unsupported TGA '+path)
 const top=!!(b[17]&32),start=18+b[0],out=new Uint8Array(w*h*3)
 for(let y=0;y<h;y++){
   const row=start+(top?y:h-1-y)*w*bpp
   for(let x=0;x<w;x++){const s=row+x*bpp,d=(y*w+x)*3;out[d]=b[s+2];out[d+1]=b[s+1];out[d+2]=b[s]}
 }
 return {w,h,data:out}
}
// The uniform pictures carry a small national flag on one sleeve. Find it
// (the one place with both strong red and strong blue close together) and
// cover it with plain cloth copied from beside it, so the figures belong to
// no army. Returns the rectangles covered.
function unmark(src){
 const {w,h,data}=src,cell=16,cw=Math.ceil(w/cell),ch=Math.ceil(h/cell),red=new Uint16Array(cw*ch),blue=new Uint16Array(cw*ch)
 const isRed=(r,g,b)=>r>90&&r>g*1.6&&r>b*1.4,isBlue=(r,g,b)=>b>60&&b>r*1.5&&b>g*1.2
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const s=(y*w+x)*3,r=data[s],g=data[s+1],b=data[s+2],c=(y>>4)*cw+(x>>4)
   if(isRed(r,g,b))red[c]++
   else if(isBlue(r,g,b))blue[c]++
 }
 const seen=new Uint8Array(cw*ch),covered=[]
 for(let start=0;start<cw*ch;start++){
   if(seen[start]||red[start]+blue[start]<26)continue
   let reds=0,blues=0,x0=cw,x1=0,y0=ch,y1=0
   const todo=[start];seen[start]=1
   while(todo.length){
     const c=todo.pop(),cx=c%cw,cy=(c-cx)/cw
     reds+=red[c];blues+=blue[c];x0=Math.min(x0,cx);x1=Math.max(x1,cx);y0=Math.min(y0,cy);y1=Math.max(y1,cy)
     for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
       const nx=cx+dx,ny=cy+dy,n=ny*cw+nx
       if(nx<0||ny<0||nx>=cw||ny>=ch||seen[n]||red[n]+blue[n]<26)continue
       seen[n]=1;todo.push(n)
     }
   }
   if(reds<400||blues<400)continue
   const X=Math.max(0,x0*cell-10),Y=Math.max(0,y0*cell-10),W=Math.min(w,(x1+1)*cell+10)-X,H=Math.min(h,(y1+1)*cell+10)-Y
   // Cloth to copy: the nearest neighbouring rectangle that is all cloth.
   const clean=(ox,oy)=>{
     if(ox<0||oy<0||ox+W>w||oy+H>h)return false
     let bad=0
     for(let y=0;y<H;y+=2)for(let x=0;x<W;x+=2){
       const q=((oy+y)*w+ox+x)*3,r=data[q],g=data[q+1],b=data[q+2]
       if(r+g+b<60||isRed(r,g,b)||isBlue(r,g,b))bad++
     }
     return bad<W*H/4*.01
   }
   let from
   for(let k=1;k<5&&!from;k++)for(const [dx,dy] of [[0,-1],[-1,0],[1,0],[0,1]]){
     const ox=X+dx*(W+6)*k,oy=Y+dy*(H+6)*k
     if(clean(ox,oy)){from=[ox,oy];break}
   }
   if(!from)throw Error('No plain cloth beside a flag')
   const patch=new Uint8Array(W*H*3)
   for(let y=0;y<H;y++)patch.set(data.subarray(((from[1]+y)*w+from[0])*3,((from[1]+y)*w+from[0]+W)*3),y*W*3)
   for(let y=0;y<H;y++)for(let x=0;x<W;x++){
     const edge=Math.min(1,Math.min(x,y,W-1-x,H-1-y)/8),d=((Y+y)*w+X+x)*3,q=(y*W+x)*3
     for(let i=0;i<3;i++)data[d+i]=data[d+i]*(1-edge)+patch[q+i]*edge
   }
   covered.push([X,Y,W,H])
 }
 return covered
}
// The library exports only its finest mesh. Thin it to about `most`
// triangles by folding one corner onto a neighbour at a time, whichever
// changes the surface least (the summed squared distance to the faces it
// leaves). Corners on a picture seam, an open border or the line between
// skin and cloth stay; the face, the hands and the joints that bend give
// way last. Every corner that remains keeps its own picture place, normal
// and skin weights, so nothing is blended.
function thin(corners,most,delicate){
 if(corners.length/3<=most)return corners
 const wedges=[],wedgeOf=new Map(),places=new Map(),tris=[]
 for(const c of corners){
   const key=[...c.p.map(v=>v.toFixed(5)),...c.uv.map(v=>v.toFixed(5)),...c.n.map(v=>v.toFixed(3)),c.tone,c.joints,c.weights].join()
   let w=wedgeOf.get(key)
   if(w===undefined){
     w=wedges.length;wedgeOf.set(key,w)
     const spot=c.p.map(v=>v.toFixed(5)).join()
     if(!places.has(spot))places.set(spot,places.size)
     wedges.push({...c,place:places.get(spot),tris:new Set(),q:new Float64Array(10)})
   }
   tris.push(w)
 }
 const count=tris.length/3,alive=new Uint8Array(count).fill(1),perPlace=new Uint16Array(places.size)
 for(const w of wedges)perPlace[w.place]++
 const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
 const facing=(a,b,c)=>cross(sub(b,a),sub(c,a))
 // Each face adds its plane to its corners: the error measure.
 const pairs=new Map(),pair=(a,b)=>a<b?a*65536+b:b*65536+a
 for(let t=0;t<count;t++){
   const [a,b,c]=[tris[t*3],tris[t*3+1],tris[t*3+2]]
   for(const w of [a,b,c])wedges[w].tris.add(t)
   const n=facing(wedges[a].p,wedges[b].p,wedges[c].p),area=Math.hypot(...n)
   if(area>0){
     const [x,y,z]=n.map(v=>v/area),d=-dot([x,y,z],wedges[a].p),k=[x*x,x*y,x*z,x*d,y*y,y*z,y*d,z*z,z*d,d*d]
     for(const w of [a,b,c])for(let i=0;i<10;i++)wedges[w].q[i]+=k[i]*area
   }
   for(const [u,v] of [[a,b],[b,c],[c,a]]){const e=pair(wedges[u].place,wedges[v].place);pairs.set(e,(pairs.get(e)||0)+1)}
 }
 // A corner may go if its place has one picture corner and sits inside
 // the surface: every edge around it between exactly two faces.
 const fixed=new Uint8Array(wedges.length),open=new Uint8Array(places.size)
 for(const [e,times] of pairs)if(times!==2)open[Math.floor(e/65536)]=open[e%65536]=1
 for(const [i,w] of wedges.entries())if(open[w.place]||perPlace[w.place]!==1)fixed[i]=1
 const error=(q,[x,y,z])=>q[0]*x*x+2*q[1]*x*y+2*q[2]*x*z+2*q[3]*x+q[4]*y*y+2*q[5]*y*z+2*q[6]*y+q[7]*z*z+2*q[8]*z+q[9]
 const ring=w=>{
   const around=new Set()
   for(const t of wedges[w].tris)for(let k=0;k<3;k++)if(tris[t*3+k]!==w)around.add(tris[t*3+k])
   return around
 }
 function best(a){
   const A=wedges[a]
   if(fixed[a]||!A.tris.size)return null
   let found=null
   const near=ring(a),nearPlaces=new Set([...near].map(w=>wedges[w].place))
   for(const b of near){
     const B=wedges[b]
     if(B.tone!==A.tone)continue
     // The two places may share exactly the two corners opposite the edge.
     const others=new Set([...ring(b)].map(w=>wedges[w].place).filter(x=>nearPlaces.has(x)))
     if(others.size!==2)continue
     // No remaining face may turn over or collapse to a sliver.
     let sound=true
     for(const t of A.tris){
       const c=[tris[t*3],tris[t*3+1],tris[t*3+2]]
       if(c.includes(b))continue
       const before=facing(...c.map(w=>wedges[w].p)),after=facing(...c.map(w=>wedges[w===a?b:w].p))
       const size=Math.hypot(...before)*Math.hypot(...after)
       if(!(size>0)||dot(before,after)/size<.5||Math.hypot(...after)<Math.hypot(...before)*.08){sound=false;break}
     }
     if(!sound)continue
     let apart=0
     for(let k=0;k<4;k++){
       const j=B.joints.indexOf(A.joints[k])
       apart+=Math.abs(A.weights[k]-(j<0?0:B.weights[j]))
     }
     const sum=new Float64Array(10)
     for(let i=0;i<10;i++)sum[i]=A.q[i]+B.q[i]
     const span=Math.hypot(...sub(A.p,B.p))
     // Distance to the faces, a little for the length folded, more where
     // the skin follows two bones differently or the part is delicate.
     const cost=(Math.max(0,error(sum,B.p))+1e-7*span*span)*(1+6*apart/255)*delicate(A)
     if(!found||cost<found.cost)found={a,b,cost}
   }
   return found
 }
 // A heap of the cheapest fold for each corner, refreshed as they change.
 const heap=[],stamp=new Uint32Array(wedges.length)
 const push=item=>{
   if(!item)return
   item.stamp=stamp[item.a]
   let i=heap.length;heap.push(item)
   while(i>0){const up=i-1>>1;if(heap[up].cost<=heap[i].cost)break;[heap[up],heap[i]]=[heap[i],heap[up]];i=up}
 }
 const pop=()=>{
   const top=heap[0],last=heap.pop()
   if(heap.length){
     heap[0]=last
     for(let i=0;;){
       let low=i
       for(const k of [i*2+1,i*2+2])if(k<heap.length&&heap[k].cost<heap[low].cost)low=k
       if(low===i)break
       ;[heap[low],heap[i]]=[heap[i],heap[low]];i=low
     }
   }
   return top
 }
 for(let a=0;a<wedges.length;a++)push(best(a))
 let left=count
 while(left>most&&heap.length){
   const item=pop()
   if(item.stamp!==stamp[item.a])continue
   // What was true when it was queued may not be now.
   const now=best(item.a)
   if(!now)continue
   if(now.b!==item.b||now.cost>item.cost*1.0001){stamp[item.a]++;push(now);continue}
   const {a,b}=item,A=wedges[a],B=wedges[b],touched=ring(a)
   for(const t of A.tris){
     const at=t*3+[tris[t*3],tris[t*3+1],tris[t*3+2]].indexOf(a)
     if([tris[t*3],tris[t*3+1],tris[t*3+2]].includes(b)){
       alive[t]=0;left--
       for(let k=0;k<3;k++)wedges[tris[t*3+k]].tris.delete(t)
     }else{tris[at]=b;B.tris.add(t)}
   }
   A.tris.clear()
   for(let i=0;i<10;i++)B.q[i]+=A.q[i]
   for(const w of touched){
     for(const x of [w,...ring(w)]){stamp[x]++;push(best(x))}
   }
 }
 const out=[]
 for(let t=0;t<count;t++)if(alive[t])for(let k=0;k<3;k++)out.push(wedges[tris[t*3+k]])
 return out
}
// Area average from a picture into a rectangle of the atlas.
function blit(atlas,W,src,x0,y0,w,h,plain){
 const fx=src.w/w,fy=src.h/h
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   let r=0,g=0,b=0,n=0
   const sy0=Math.floor(y*fy),sy1=Math.max(sy0+1,Math.floor((y+1)*fy)),sx0=Math.floor(x*fx),sx1=Math.max(sx0+1,Math.floor((x+1)*fx))
   for(let sy=sy0;sy<sy1;sy++)for(let sx=sx0;sx<sx1;sx++){const s=(sy*src.w+sx)*3;r+=src.data[s];g+=src.data[s+1];b+=src.data[s+2];n++}
   const d=((y0+y)*W+x0+x)*4
   r/=n;g/=n;b/=n
   // Whatever strong red or blue is left on a uniform (a pen, a badge)
   // goes to the cloth's own grey; skin is warmer than either test.
   if(plain&&(b>r*1.12&&b>g*1.06||r>g*1.8&&r>b*1.5)){const grey=.3*r+.55*g+.15*b;r=g=b=grey}
   atlas[d]=r;atlas[d+1]=g;atlas[d+2]=b;atlas[d+3]=255
 }
}
const rects={body:[0,0,512,512],head:[512,0,512,512],equipment:[0,512,512,256],helmet:[512,512,384,384],other:[896,512,128,128]}
const role=material=>['body','head','equipment','helmet'].find(r=>material.endsWith('_'+r))||'other'

async function avatar(root,name,dir,encode,quality,ref,most){
 let mesh
 root.traverse(o=>{if(o.isSkinnedMesh)mesh=o})
 const g=mesh.geometry,bones=mesh.skeleton.bones,materials=[].concat(mesh.material)
 const rig=joints(root),A=reference(rig,ref)
 // Close the fingers before they are merged into the hand.
 const world=b=>new T.Vector3().setFromMatrixPosition(b.matrixWorld)
 for(const side of ['L','R']){
   const bone=n=>root.getObjectByName('Bip01_'+side+'_'+n),hand=world(bone('Hand'))
   const u=world(bone('Finger1')).sub(hand),v=world(bone('Finger4')).sub(hand)
   const palm=u.clone().cross(v).normalize()
   if(palm.dot(world(bone('Finger02')).sub(hand))<0)palm.negate()
   const curl=(b,toward,angle)=>{
     b.updateWorldMatrix(true,true)
     const child=b.children.find(c=>c.isBone),d=(child?world(child).sub(world(b)):new T.Vector3(1,0,0).transformDirection(b.matrixWorld)).normalize()
     const axis=d.clone().cross(toward).normalize(),turn=new T.Quaternion().setFromAxisAngle(axis,angle)
     const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().extractRotation(b.matrixWorld))
     const up=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().extractRotation(b.parent.matrixWorld))
     b.quaternion.copy(up.invert().multiply(turn.multiply(q)))
     b.updateWorldMatrix(false,true)
   }
   for(const f of [1,2,3,4]){curl(bone('Finger'+f),palm,.55+.06*f);curl(bone('Finger'+f+'1'),palm,.95);curl(bone('Finger'+f+'2'),palm,.6)}
   const across=world(bone('Finger1')).sub(world(bone('Finger0'))).normalize().multiplyScalar(.5).add(palm).normalize()
   curl(bone('Finger0'),across,.25);curl(bone('Finger01'),across,.3);curl(bone('Finger02'),across,.35)
 }
 root.updateMatrixWorld(true)
 const skin=bones.map((b,i)=>new T.Matrix4().multiplyMatrices(b.matrixWorld,mesh.skeleton.boneInverses[i]))
 const kept=bones.map(b=>{
   for(let o=b;o;o=o.parent){const k=names.find(n=>source[n]===o.name);if(k)return slot(k)}
   return 0
 })
 // The atlas.
 const used=[...new Set(g.groups.map(x=>x.materialIndex))].map(i=>materials[i].name)
 const W=1024,H=used.length>2?896:512,atlas=new Uint8Array(W*H*4)
 const files=readdirSync(dir+'/Textures'),pictures=[],rect={}
 for(const m of used){
   const file=files.find(f=>f.startsWith(m+'_color')&&f.endsWith('.tga'))
   if(!file)throw Error('No colour picture for '+m)
   rect[m]=rects[role(m)];pictures.push(file)
   const picture=tga(dir+'/Textures/'+file),body=role(m)==='body'
   if(body)console.log(name,'flags covered:',JSON.stringify(unmark(picture)))
   blit(atlas,W,picture,...rect[m],body)
 }
 // Corners in game space, bind stance, with the fingers closed.
 const position=g.attributes.position,normal=g.attributes.normal,uv=g.attributes.uv,si=g.attributes.skinIndex,sw=g.attributes.skinWeight
 const corners=[],p=new T.Vector3(),n=new T.Vector3(),acc=new T.Vector3(),nacc=new T.Vector3(),tmp=new T.Vector3(),turn=new T.Matrix3()
 const bind=mesh.bindMatrix,bindTurn=new T.Matrix3().setFromMatrix4(bind)
 for(const group of g.groups){
   const [x0,y0,w,h]=rect[materials[group.materialIndex].name]
   for(let i=group.start;i<group.start+group.count;i++){
     p.fromBufferAttribute(position,i).applyMatrix4(bind);n.fromBufferAttribute(normal,i).applyMatrix3(bindTurn)
     acc.set(0,0,0);nacc.set(0,0,0)
     const share=new Map()
     let total=0
     for(let k=0;k<4;k++){
       const weight=sw.getComponent(i,k),b=si.getComponent(i,k)
       if(weight<=0)continue
       total+=weight
       acc.addScaledVector(tmp.copy(p).applyMatrix4(skin[b]),weight)
       nacc.addScaledVector(tmp.copy(n).applyMatrix3(turn.setFromMatrix4(skin[b])),weight)
       share.set(kept[b],(share.get(kept[b])||0)+weight)
     }
     place(acc.divideScalar(total));nacc.normalize();nacc.set(-nacc.x,nacc.y,-nacc.z)
     const top=[...share].sort((a,b)=>b[1]-a[1]).slice(0,4),sum=top.reduce((s,x)=>s+x[1],0)
     const bytes=top.map(x=>Math.round(x[1]/sum*255))
     bytes[0]+=255-bytes.reduce((s,x)=>s+x,0)
     const u=Math.min(1,Math.max(0,uv.getX(i))),v=Math.min(1,Math.max(0,uv.getY(i)))
     const px=x0+u*w,py=y0+(1-v)*h
     corners.push({p:acc.toArray(),n:nacc.toArray(),uv:[px/W,py/H],px,py,tone:0,
       joints:[0,1,2,3].map(k=>top[k]?.[0]??0),weights:[0,1,2,3].map(k=>bytes[k]??0)})
   }
 }
 // Cloth takes the outfit colour; skin keeps its own. Judge by the picture.
 for(const c of corners){
   let r=0,gr=0,b=0,k=0
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
     const x=Math.min(W-1,Math.max(0,Math.round(c.px)+dx)),y=Math.min(H-1,Math.max(0,Math.round(c.py)+dy)),s=(y*W+x)*4
     r+=atlas[s];gr+=atlas[s+1];b+=atlas[s+2];k++
   }
   r/=k;gr/=k;b/=k
   c.tone=r>gr&&gr>b&&(r-b)/r>.22&&r>50?0:200
 }
 // One normal where faces meet at the same place in the picture: the
 // source splits them for creases too fine to matter at this size, and
 // every split is another corner to skin.
 const meet=new Map()
 for(const c of corners){
   const key=[...c.p.map(v=>v.toFixed(5)),...c.uv.map(v=>v.toFixed(5)),c.tone,c.joints,c.weights].join()
   let m=meet.get(key)
   if(!m)meet.set(key,m={sum:[0,0,0],all:[]})
   for(let k=0;k<3;k++)m.sum[k]+=c.n[k]
   m.all.push(c)
 }
 for(const m of meet.values()){
   const l=Math.hypot(...m.sum)
   // Leave a true fold (faces more than a right angle apart) as it is.
   if(l<m.all.length*.7)continue
   const shared=m.sum.map(v=>v/l)
   for(const c of m.all)c.n=shared
 }
 // The face and hands keep their detail longest.
 const fine=new Set([slot('head'),slot('neck'),slot('handL'),slot('handR')])
 const before=corners.length/3
 const thinned=thin(corners,most,c=>fine.has(c.joints[0])?(c.tone===0?12:4):1)
 if(thinned!==corners){corners.length=0;for(const c of thinned)corners.push(c)}
 // A spare white patch of the atlas for the team armbands.
 const spare=used.length>2?[960,704]:freePatch(corners,W,H)
 for(let y=-6;y<=6;y++)for(let x=-6;x<=6;x++){const d=((spare[1]+y)*W+spare[0]+x)*4;atlas[d]=atlas[d+1]=atlas[d+2]=atlas[d+3]=255}
 let bands=0
 for(const side of ['L','R']){
   const a=rig.P[slot('arm'+side)],e=rig.P[slot('fore'+side)],axis=e.clone().sub(a),length=axis.length()
   axis.normalize()
   const ref=new T.Vector3(0,0,1).cross(axis).normalize(),other=axis.clone().cross(ref)
   const centre=length*.6,halfWidth=.026,near=[]
   for(const c of corners){
     const j=c.joints.indexOf(slot('arm'+side))
     if(j<0||c.weights[j]<180)continue
     tmp.fromArray(c.p).sub(a)
     if(Math.abs(tmp.dot(axis)-centre)<halfWidth+.035)near.push([tmp.dot(ref),tmp.dot(other)])
   }
   if(near.length<6)throw Error('No sleeve found for the armband of '+name)
   // A sleeve is close to round: a circle about the middle of what was
   // found, wide enough for all but stray pocket corners.
   const cx=near.reduce((t,v)=>t+v[0],0)/near.length,cy=near.reduce((t,v)=>t+v[1],0)/near.length
   const spans=near.map(v=>Math.hypot(v[0]-cx,v[1]-cy)).sort((x,y)=>x-y),middle=spans[spans.length>>1]
   const radius=Math.min(middle*1.25,spans.at(-1))
   const ring=(t,k,lift)=>{
     const ang=k/16*2*Math.PI
     const radial=ref.clone().multiplyScalar(Math.cos(ang)).addScaledVector(other,Math.sin(ang))
     return {p:a.clone().addScaledVector(axis,t).addScaledVector(ref,cx).addScaledVector(other,cy).addScaledVector(radial,radius+lift).toArray(),n:radial.toArray(),uv:[spare[0]/W,spare[1]/H],tone:255,
       joints:[slot('arm'+side),0,0,0],weights:[255,0,0,0]}
   }
   const rows=[[centre-halfWidth,.001],[centre-halfWidth+.006,.007],[centre+halfWidth-.006,.007],[centre+halfWidth,.001]]
   for(let r=0;r<3;r++)for(let k=0;k<16;k++){
     const q=[ring(rows[r][0],k,rows[r][1]),ring(rows[r][0],k+1,rows[r][1]),ring(rows[r+1][0],k,rows[r+1][1]),ring(rows[r+1][0],k+1,rows[r+1][1])]
     // Wind so the face looks outward.
     const face=new T.Vector3().fromArray(q[1].p).sub(tmp.fromArray(q[0].p)).cross(new T.Vector3().fromArray(q[2].p).sub(tmp)).dot(new T.Vector3().fromArray(q[0].n))
     const order=face>0?[0,1,2,1,3,2]:[0,2,1,1,2,3]
     for(const i of order)corners.push(q[i])
     bands+=6
   }
 }
 // Quantise, then merge equal corners. Places and picture corners keep
 // the top twelve of the sixteen bits stored (half a millimetre, a quarter
 // of a picture dot): the four left at zero pack away to nothing.
 const grid=v=>Math.min(65520,Math.round(v*65535/16)*16)
 const min=[1e9,1e9,1e9],max=[-1e9,-1e9,-1e9]
 for(const c of corners)for(let k=0;k<3;k++){min[k]=Math.min(min[k],c.p[k]);max[k]=Math.max(max[k],c.p[k])}
 const box=[...min,...max.map((v,k)=>v-min[k])]
 const seen=new Map(),verts=[],index=[]
 for(const c of corners){
   const q=[...c.p.map((v,k)=>grid((v-box[k])/box[3+k])),...c.uv.map(grid),...packNormal(...c.n),c.tone,...c.joints,...c.weights]
   const key=q.join()
   let i=seen.get(key)
   if(i===undefined){i=verts.length;seen.set(key,i);verts.push(q)}
   index.push(i)
 }
 if(verts.length>65535)throw Error('Too many vertices in '+name)
 const nv=verts.length,raw=new Uint8Array(nv*21+index.length*2),view=new DataView(raw.buffer)
 for(const [i,q] of verts.entries()){
   for(let k=0;k<3;k++)view.setUint16(i*6+k*2,q[k],true)
   for(let k=0;k<2;k++)view.setUint16(nv*6+i*4+k*2,q[3+k],true)
 }
 // Corners are numbered in the order faces first use them, so each
 // index is stored as its step from the one before: mostly small.
 for(const [i,v] of index.entries())view.setUint16(nv*10+i*2,v-(i?index[i-1]:0)&65535,true)
 let at=nv*10+index.length*2
 for(const [i,q] of verts.entries()){view.setInt8(at+i*2,q[5]);view.setInt8(at+i*2+1,q[6])}
 at+=nv*2
 for(const [i,q] of verts.entries())raw[at+i]=q[7]
 at+=nv
 for(const [i,q] of verts.entries())for(let k=0;k<4;k++){raw[at+i*4+k]=q[8+k];raw[at+nv*4+i*4+k]=q[12+k]}
 // Rest offsets in the reference stance and the bind transform of each bone.
 const rest=[],bindPose=[]
 for(const [i] of names.entries()){
   const up=parents[i],offset=up<0?rig.P[i].clone():rig.P[i].clone().sub(rig.P[up]).applyQuaternion(A[up])
   rest.push(...offset.toArray().map(v=>+v.toFixed(5)))
   const q=A[i].clone().invert()
   bindPose.push(...rig.P[i].toArray().map(v=>+v.toFixed(5)),...q.toArray().map(v=>+v.toFixed(6)))
 }
 const picture=await encode(atlas,W,H,quality)
 return {header:{name,verts:nv,indices:index.length,box:box.map(v=>+v.toFixed(5)),rest,bind:bindPose,bands,pictures},mesh:gzipSync(raw,{level:9}),picture,rig,A,
   stats:{source:before,triangles:index.length/3,verts:nv,mesh:raw.length,picture:picture.length,atlas:W+'x'+H}}
}
function freePatch(corners,W,H){
 // Mark what the triangles cover, coarsely, and take a clear cell.
 const cell=16,cw=W/cell,ch=H/cell,busy=new Uint8Array(cw*ch)
 for(let i=0;i<corners.length;i+=3){
   const xs=[0,1,2].map(k=>corners[i+k].px),ys=[0,1,2].map(k=>corners[i+k].py)
   const x0=Math.max(0,Math.floor((Math.min(...xs)-2)/cell)),x1=Math.min(cw-1,Math.floor((Math.max(...xs)+2)/cell))
   const y0=Math.max(0,Math.floor((Math.min(...ys)-2)/cell)),y1=Math.min(ch-1,Math.floor((Math.max(...ys)+2)/cell))
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)busy[y*cw+x]=1
 }
 for(let y=0;y<ch;y++)for(let x=0;x<cw;x++)if(!busy[y*cw+x])return [x*cell+8,y*cell+8]
 throw Error('No spare patch in the atlas')
}

// A motion, expressed as turns away from the reference stance.
function motion(root,spec,ref){
 const clip=root.animations[0],mixer=new T.AnimationMixer(root)
 mixer.clipAction(clip).play()
 const pose=t=>{
   mixer.setTime(Math.min(t,clip.duration-1e-5));root.updateMatrixWorld(true)
   return joints(root)
 }
 const travel=root.getObjectByName('Bip01'),start=pose(0),origin=place(new T.Vector3().setFromMatrixPosition(travel.matrixWorld))
 const end=pose(clip.duration),advance=place(new T.Vector3().setFromMatrixPosition(travel.matrixWorld)).sub(origin)
 const stride=spec.cycle?-advance.z:0,period=clip.duration
 let frames,fps,time
 if(spec.cycle){
   // Start the cycle where the right foot passes under the hip going back.
   const rel=t=>{const j=pose(t);return j.P[slot('footR')].z-j.P[slot('pelvis')].z}
   let t0=0
   for(let k=0;k<400;k++){
     const a=k/400*period,b=(k+1)/400*period
     if(rel(a)<0&&rel(b%period)>=0){t0=a;break}
   }
   frames=spec.cycle;fps=frames/period
   time=f=>(t0+f/frames*period)%period
 }else{
   fps=spec.fps;frames=Math.round(spec.seconds*fps)
   time=f=>spec.from+f/fps
 }
 const sampled=[]
 for(let f=0;f<frames;f++){
   const t=time(f),j=pose(t)
   const Q=j.W.map((w,i)=>w.multiply(ref[i].clone().invert()))
   const local=Q.map((q,i)=>parents[i]<0?q.clone():Q[parents[i]].clone().invert().multiply(q))
   const root=j.P[0].clone()
   // Take the steady advance out; keep the sway inside the step.
   if(spec.cycle){root.z+=stride*t/period;root.x-=advance.x*t/period}
   sampled.push({root,local})
 }
 if(spec.cycle){
   const mean=sampled.reduce((s,x)=>s+x.root.z,0)/frames,side=sampled.reduce((s,x)=>s+x.root.x,0)/frames
   for(const s of sampled){s.root.z-=mean;s.root.x-=side}
 }else{
   // Ease the end of an idle back into its start so it loops unseen.
   const blend=Math.round(fps)
   for(let k=0;k<blend;k++){
     const s=sampled[frames-blend+k],w=(k+1)/(blend+1),e=sampled[0]
     s.root.lerp(e.root,w)
     for(const [i,q] of s.local.entries())q.slerp(e.local[i],w)
   }
   for(const s of sampled){s.root.x-=sampled[0].root.x;s.root.z-=sampled[0].root.z}
 }
 const values=new Int16Array(frames*(3+names.length*4))
 let previous
 for(const [f,s] of sampled.entries()){
   const o=f*(3+names.length*4)
   for(const [k,v] of s.root.toArray().entries())values[o+k]=Math.round(v*1000)
   for(const [i,q] of s.local.entries()){
     // Keep each bone on one side of the sphere so blending takes the short way.
     if(previous&&previous[i].dot(q)<0)q.set(-q.x,-q.y,-q.z,-q.w)
     else if(!previous&&q.w<0)q.set(-q.x,-q.y,-q.z,-q.w)
     for(const [k,v] of q.toArray().entries())values[o+3+i*4+k]=Math.round(v*32767)
   }
   previous=s.local
 }
 return {header:{name:spec.name,frames,fps:+fps.toFixed(4),stride:+stride.toFixed(4),loop:true},data:gzipSync(new Uint8Array(values.buffer),{level:9})}
}

export async function build(library,encode,{quality=.8,triangles=8000}={}){
 await three()
 const parts=[],header={bones:castBones,avatars:[],clips:[],source:'Microsoft Rocketbox Avatar Library (MIT)'}
 const report=[]
 let ref
 for(const name of avatars){
   const dir=library+'/Assets/Avatars/Professions/'+name
   const a=await avatar(scene(dir+'/Export/'+name+'.fbx'),name,dir,encode,quality,ref,triangles)
   // Motions are read against the first figure's reference stance.
   ref??=a.rig.W.map((w,i)=>a.A[i].clone().multiply(w))
   // Every limb must hang straight in the reference stance.
   const lean=Math.max(...Object.values(along).map(n=>Math.hypot(a.header.rest[slot(n)*3],a.header.rest[slot(n)*3+2])))
   if(lean>.002)throw Error('Crooked reference stance in '+name)
   parts.push(a.mesh,a.picture)
   header.avatars.push({...a.header,mesh:parts.length-2,picture:parts.length-1})
   report.push({name,...a.stats,packed:a.mesh.length})
 }
 for(const spec of motions){
   const m=motion(scene(library+'/Assets/Animations/'+spec.file),spec,ref)
   parts.push(m.data)
   header.clips.push({...m.header,data:parts.length-1})
   report.push({clip:spec.name,frames:m.header.frames,fps:m.header.fps,stride:m.header.stride,packed:m.data.length})
 }
 return {bytes:encodeCast(header,parts),report}
}

// WebP through a headless Chromium canvas.
export async function encoder(){
 const {chromium}=await import('playwright')
 const browser=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{}),args:['--no-sandbox']})
 const page=await browser.newPage()
 const encode=async(rgba,w,h,quality)=>Buffer.from(await page.evaluate(async({data,w,h,quality})=>{
   const bytes=Uint8ClampedArray.from(atob(data),c=>c.charCodeAt(0))
   const canvas=new OffscreenCanvas(w,h)
   canvas.getContext('2d').putImageData(new ImageData(bytes,w,h),0,0)
   const blob=await canvas.convertToBlob({type:'image/webp',quality})
   let text=''
   for(const b of new Uint8Array(await blob.arrayBuffer()))text+=String.fromCharCode(b)
   return btoa(text)
 },{data:Buffer.from(rgba).toString('base64'),w,h,quality}),'base64')
 return {encode,version:browser.version(),close:()=>browser.close()}
}

if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const [library,out='public/cast.bin']=process.argv.slice(2)
 if(!library){console.error('Usage: node tools/cast.js <Rocketbox checkout> [output]');process.exit(1)}
 const e=await encoder()
 try{
   const {bytes,report}=await build(library,e.encode,{quality:+(process.env.QUALITY||.8),triangles:+(process.env.TRIANGLES||8000)})
   writeFileSync(out,bytes)
   console.table(report)
   console.log(out,bytes.length,'bytes, Chromium',e.version)
 }finally{await e.close()}
}
