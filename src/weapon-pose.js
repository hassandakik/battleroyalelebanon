// Display-only contact points in the original game models' coordinates.
// Both the detailed and instanced meshes use -Z forward. These anchors
// are independent of projectile rays, reach, damage and authority.
import {guns} from './arsenal.js'
import {Object3D,Matrix4,Vector3} from 'three/webgpu'

const long=[[.012,-.104,.085],[-.024,-.045,-.205]]
const side=[[.012,-.067,-.06],[-.047,-.067,-.112]]
export const weaponHands=id=>guns[id]?.side?side:long
export function weaponOrigin(out,chest,armLength,pitch,hands,headX=chest.x){
  const sidearm=hands===side,scale=armLength/.557,far=(sidearm?.32:.25)*scale
  const c=Math.cos(pitch),sn=Math.sin(pitch)
  // At steep aim the stock swings past the neck, especially when
  // the body leans into a strafe. Keep it outside the head line when
  // aiming down, and lower the raised receiver when aiming up.
  const down=Math.max(0,-sn),up=Math.max(0,sn)
  const lateral=sidearm?.07*scale:(.145+.065*Math.abs(sn)+.018*down)*scale+Math.max(0,headX-chest.x)*down
  return out.set(
    chest.x+lateral,
    chest.y+.105-.05*c+(sidearm?far:far*.5)*sn-(sidearm?0:.06*up),
    chest.z-.02-.05*sn-far*c-(sidearm?0:.22*(1-c))
  )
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
