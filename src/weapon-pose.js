// Display-only contact points in the original game models' coordinates.
// Both the detailed and instanced meshes use -Z forward. These anchors
// are independent of projectile rays, reach, damage and authority.
import {guns} from './arsenal.js'

const long=[[.012,-.104,.085],[-.024,-.045,-.205]]
const side=[[.012,-.067,-.06],[-.047,-.067,-.112]]
export const weaponHands=id=>guns[id]?.side?side:long
export function weaponOrigin(out,chest,armLength,pitch,hands){
  const sidearm=hands===side,far=(sidearm?.32:.25)*armLength/.557
  const c=Math.cos(pitch),sn=Math.sin(pitch)
  return out.set(sidearm?.07:.145,chest.y+.105-.05*c+(sidearm?far:far*.5)*sn,chest.z-.02-.05*sn-far*c-(sidearm?0:.22*(1-c)))
}

// A third-person model has one true pose, not a camera-relative offset
// on one render path and a world-Y offset on another.
export function placeWeapon(root,anchor){
  anchor.getWorldPosition(root.position)
  anchor.getWorldQuaternion(root.quaternion)
}
