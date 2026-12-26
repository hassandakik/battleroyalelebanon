// Contact travel cancels world movement. During recovery the shoe
// lifts and advances to the next strike with eased horizontal motion.
export function legTarget(angle,hipHeight,pace,forward,side=0,metresPerRad=.25){
  const thigh=.41,shin=.395
  const phase=angle%(2*Math.PI)-Math.PI
  const reach=.275*pace*(1-.68*Math.abs(side))
  const contact=reach/metresPerRad
  const t=Math.max(0,(Math.abs(phase)-contact)/(Math.PI-contact))
  const distance=t===0?-phase*metresPerRad:-Math.sign(phase)*reach*Math.cos(t*Math.PI/2)
  const lift=.19*pace*Math.sin(t*Math.PI/2)
  const travel=distance*forward,lateral=distance*side
  const vertical=hipHeight-.093-lift
  const height=Math.hypot(vertical,lateral)
  const roll=Math.atan2(lateral,vertical)
  const length=Math.min(thigh+shin-.00001,Math.hypot(travel,height))
  const bend=Math.acos((length*length-thigh*thigh-shin*shin)/(2*thigh*shin))
  const hip=Math.atan2(travel,height)+Math.atan2(shin*Math.sin(bend),thigh+shin*Math.cos(bend))
  return {roll,hip,knee:-bend,ankle:bend-hip}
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
