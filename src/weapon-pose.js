// Display-only contact points in the original game models' coordinates.
// Both the detailed and instanced meshes use -Z forward. These anchors
// are independent of projectile rays, reach, damage and authority.
import {guns} from './arsenal.js'
import {Object3D,Matrix4,Vector3} from 'three/webgpu'

const long=[[.052,-.104,.085],[-.064,-.06,-.235]]
const side=[[.03,-.067,-.06],[-.047,-.067,-.112]]
const foregrip=[long[0],[-.04,-.1,-.29]]
export const weaponHands=(id,grip=false)=>guns[id]?.side?side:grip?foregrip:long
export function weaponOrigin(out,chest,armLength,pitch,hands,headX=chest.x,support=null,reach=0){
  const sidearm=hands===side,scale=armLength/.557,far=(sidearm?.32:.25)*scale
  const c=Math.cos(pitch),sn=Math.sin(pitch)
  // At steep aim the stock swings past the neck, especially when
  // the body leans into a strafe. Keep it outside the head line when
  // aiming down, and lower the raised receiver when aiming up.
  const down=Math.max(0,-sn),up=Math.max(0,sn)
  const lateral=sidearm?(.075+.10*up+.18*down)*scale:(.275+.04*Math.abs(sn)+.05*down)*scale+Math.max(0,headX-chest.x)*down
  out.set(
    chest.x+lateral,
    chest.y+.105-.05*c+(sidearm?far:far*.5)*sn-(sidearm?0:.06*up),
    chest.z-.02-.05*sn-far*c-(sidearm?.19*down:.22*(1-c)-.035*up)
  )
  // Keep the support palm inside its real arm reach. Prefer moving the
  // receiver in the pitch plane over moving it laterally into the body.
  if(support){
    const [x,y,z]=hands[1],py=y*c-z*sn,pz=z*c+y*sn
    const limit=reach*.975,dx=out.x+x-support.x
    const a=out.y+py-support.y,b=out.z+pz-support.z
    const across=Math.min(limit-.035,Math.abs(dx))
    if(across<Math.abs(dx))out.x=support.x-x+Math.sign(dx)*across
    const inPlane=Math.sqrt(limit*limit-across*across),d=Math.hypot(a,b)
    if(d>inPlane){
      out.y=support.y-py+a*inPlane/d
      out.z=support.z-pz+b*inPlane/d
    }
  }
  return out
}

// Prone operators rest on the elbows but keep both palms on the weapon.
// A downward camera angle cannot push the displayed muzzle through the
// support plane; this clamp affects the mesh, never the shot direction.
export const pronePitch=pitch=>Math.max(-.12,Math.min(.42,pitch??0))
export const proneBlendPitch=(pitch,weight)=>(pitch??0)+(pronePitch(pitch)-(pitch??0))*weight

export function proneWeaponOrigin(out,left,right,reach,pitch,hands){
  const sidearm=hands===side,c=Math.cos(pitch),sn=Math.sin(pitch)
  const x=(left.x+right.x)*.5+(sidearm?.15:.30)
  const y=Math.max(.26,(left.y+right.y)*.5-.035)
  const z=(left.z+right.z)*.5-(sidearm?.36:.34)
  out.set(x,y,z)
  // Fit the support palm inside the actual left-arm sphere. Where the
  // hand extends down the rifle, draw the receiver back rather than
  // disconnecting the supporting glove.
  const [hx,hy,hz]=hands[1],py=hy*c-hz*sn,pz=hz*c+hy*sn
  const limit=reach*.975,dx=out.x+hx-left.x,dy=out.y+py-left.y
  const across=Math.hypot(dx,dy)
  const fit=Math.min(across,limit-.035)
  if(across>fit){out.x=left.x-hx+dx*fit/across;out.y=left.y-py+dy*fit/across}
  const maxZ=Math.sqrt(limit*limit-fit*fit)
  out.z=Math.max(out.z,left.z-pz-maxZ)
  return out
}

// Blend both feasible origins in the same pitch frame during the stance
// transition. The support-palm reach sphere is convex.
const proneTarget=new Vector3()
export function transitioningWeapon(out,chest,armLength,pitch,hands,headX,left,right,reach,weight){
  proneWeaponOrigin(proneTarget,left,right,reach,pitch,hands)
  if(weight>=1)return out.copy(proneTarget)
  weaponOrigin(out,chest,armLength,pitch,hands,headX,left,reach)
  return out.lerp(proneTarget,weight)
}
export function proneWeaponPole(out,s,pitch,weight){
  weaponPole(out,s,pitch)
  out.x+=(s*(s>0?.9:1.5)-out.x)*weight
  out.y+=(-1.6-out.y)*weight
  out.z+=(.28-out.z)*weight
  return out
}

// Favor an elbow bend away from the weapon in its own pitch frame,
// with a small downward bias so the elbows do not flare at raised aim.
export function weaponPole(out,s,pitch){
  const c=Math.cos(pitch),sn=Math.sin(pitch),z=s>0?.8:.2
  return out.set(s*(s>0?.8:1.25),-c-z*sn-.4-(s>0?.7*Math.max(0,c):0),-sn+z*c)
}

// A third-person model has one true pose, not a camera-relative offset
// on one render path and a world-Y offset on another.
export function placeWeapon(root,anchor){
  anchor.getWorldPosition(root.position)
  anchor.getWorldQuaternion(root.quaternion)
}

// A sling sits on the animated torso, not on a yaw-only world offset.
// Weapon -Z points diagonally down the back; its narrow X axis points
// outward, keeping the grip and magazine alongside the pack, not in it.
export function backMount(bone,y,depth){
  const anchor=new Object3D(),angle=.42,c=Math.cos(angle),s=Math.sin(angle)
  anchor.name='Back sling surface'
  anchor.position.set(0,y,depth)
  anchor.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(
    new Vector3(0,0,1),new Vector3(c,s,0),new Vector3(-s,c,0)
  ))
  bone.add(anchor)
  return anchor
}
