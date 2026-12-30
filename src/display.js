import {resolution} from './quality.js'

// Avoid multiple backing-store allocations while the address bar collapses
// or the device rotates. Rendering is suspended at zero-sized viewports.
export function display(renderer,camera){
  let width=0,height=0,pixelRatio=0
  return (tier,scale)=>{
    const w=innerWidth,h=innerHeight
    if(w<=0||h<=0)return false
    const ratio=scale*resolution(w,h,devicePixelRatio,tier)
    if(width===w&&height===h&&pixelRatio===ratio)return true
    camera.aspect=w/h;camera.updateProjectionMatrix()
    renderer.setDrawingBufferSize(w,h,ratio)
    width=w;height=h;pixelRatio=ratio
    return true
  }
}

export function observeDisplay(pause,restore){
  let pending=0
  const queue=()=>{
    if(pending||document.hidden)return
    pending=requestAnimationFrame(()=>{
      pending=0
      if(!document.hidden)restore()
    })
  }
  function suspend(){
    cancelAnimationFrame(pending);pending=0;pause()
  }
  // Moving between displays can change pixel density at the same CSS size.
  // Follow each new density so subsequent changes also trigger a resize.
  function watchDensity(){
    matchMedia('(resolution: '+devicePixelRatio+'dppx)').addEventListener('change',()=>{
      watchDensity()
      queue()
    },{once:true})
  }
  watchDensity()
  addEventListener('resize',queue)
  addEventListener('pageshow',queue)
  addEventListener('pagehide',suspend)
  addEventListener('blur',suspend)
  document.addEventListener('freeze',suspend)
  document.addEventListener('resume',queue)
  document.addEventListener('visibilitychange',()=>document.hidden?suspend():queue())
}
