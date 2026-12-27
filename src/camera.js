// Retract immediately to respect the lens sweep. Only smooth the outward
// return, and never inherit a different subject's obstruction.
export function cameraDistance(){
  let subject,distance
  return (target,limit,dt)=>{
    limit=Math.max(0,limit)
    if(subject===target&&dt!==undefined&&distance<limit){
      const gap=(limit-distance)*Math.exp(-12*dt)
      if(gap>.001)limit-=gap
    }
    subject=target
    return distance=limit
  }
}
