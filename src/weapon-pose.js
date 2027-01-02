// Display-only contact points in the original game models' coordinates.
// Both the detailed and instanced meshes use -Z forward. These anchors
// are independent of projectile rays, reach, damage and authority.
import {guns} from './arsenal.js'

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
