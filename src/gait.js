// Contact travel cancels world movement. During recovery the shoe
// lifts and advances to the next strike with eased horizontal motion.
// The last three describe the leg: the built-in soldier's by default.
export function legTarget(angle,hipHeight,pace,forward,side=0,metresPerRad=.25,rise=0,dx=0,dz=0,thigh=.41,shin=.395,ankleHeight=.093){
  const phase=angle%(2*Math.PI)-Math.PI
  const reach=.275*pace*(1-.68*Math.abs(side))
  const contact=reach/metresPerRad
  const t=Math.max(0,(Math.abs(phase)-contact)/(Math.PI-contact))
  const distance=t===0?-phase*metresPerRad:-Math.sign(phase)*reach*Math.cos(t*Math.PI/2)
  const lift=.19*pace*Math.sin(t*Math.PI/2)
  const travel=distance*forward-dz,lateral=distance*side+dx
  const vertical=hipHeight-ankleHeight-Math.max(lift,rise)
  const height=Math.hypot(vertical,lateral)
  const roll=Math.atan2(lateral,vertical)
  const length=Math.min(thigh+shin-.00001,Math.hypot(travel,height))
  const bend=Math.acos((length*length-thigh*thigh-shin*shin)/(2*thigh*shin))
  const hip=Math.atan2(travel,height)+Math.atan2(shin*Math.sin(bend),thigh+shin*Math.cos(bend))
  return {x:lateral,z:-travel,roll,hip,knee:-bend,ankle:bend-hip}
}

// Orient the lower body in the support plane. Keep the upper body upright
// in world space, including on a cross-slope with the player facing sideways.
export function alignSupport(rig,hips,spine,normal){
  hips.quaternion.identity()
  hips.position.x=hips.position.z=0
  if(!normal||normal.y<.7||normal.y>.99999)return
  const c=Math.cos(rig.rotation.y),s=Math.sin(rig.rotation.y)
  const x=c*normal.x-s*normal.z,z=s*normal.x+c*normal.z
  hips.quaternion.set(z,0,-x,1+normal.y).normalize()
  const q=hips.quaternion
  hips.position.applyQuaternion(q)
  spine.quaternion.premultiply(q.invert())
  q.invert()
}

// The sole extends further in front of the ankle than behind it.
// Use a conservative rotated footprint for the course's axis-aligned steps.
export function bootClearance(solids,rig,x,z){
  const c=Math.cos(rig.rotation.y),s=Math.sin(rig.rotation.y)
  const cx=rig.position.x+c*x+s*(z-.054),cz=rig.position.z-s*x+c*(z-.054)
  const rx=Math.abs(c)*.085+Math.abs(s)*.154,rz=Math.abs(s)*.085+Math.abs(c)*.154
  let rise=0,xShift=0,zShift=0
  const y=rig.position.y
  // Most streamed props are far from either foot. Avoid expanding every
  // descriptor and doing height/second-axis work for a horizontal miss.
  // Keep the live list and original order: a contact may shift the next
  // footprint, and a floating-origin rebase mutates the descriptors.
  for(const b of solids){
    if(b[6]||b[7])continue
    const vx=cx+xShift-b[0],ox=b[3]/2+rx-Math.abs(vx)
    if(ox<=0)continue
    const vz=cz+zShift-b[2],oz=b[5]/2+rz-Math.abs(vz)
    if(oz<=0)continue
    const top=b[1]+b[4]/2-y
    if(top<=0||b[1]-b[4]/2>y+.35)continue
    if(top<=.26)rise=Math.max(rise,top)
    else if(ox<oz)xShift+=Math.sign(vx)*ox
    else zShift+=Math.sign(vz)*oz
  }
  return {rise,dx:c*xShift-s*zShift,dz:s*xShift+c*zShift}
}
