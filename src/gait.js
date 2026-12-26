// Two-link sagittal leg solve. The contact half of each stride moves the
// shoe backwards relative to the pelvis. The return half lifts the toe.
export function legTarget(angle,hipHeight,pace,forward){
  const thigh=.41,shin=.395
  const phase=Math.sin(angle),swing=Math.max(0,Math.cos(angle))
  const travel=phase*.31*pace*forward
  const height=hipHeight-.093-.18*pace*swing*swing
  const length=Math.min(thigh+shin-.00001,Math.hypot(travel,height))
  const bend=Math.acos((length*length-thigh*thigh-shin*shin)/(2*thigh*shin))
  const hip=Math.atan2(travel,height)+Math.atan2(shin*Math.sin(bend),thigh+shin*Math.cos(bend))
  return {hip,knee:-bend,ankle:bend-hip}
}
