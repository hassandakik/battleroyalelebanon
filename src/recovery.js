export function lockMouse(canvas){
  // Embedded browsers may throw synchronously or reject the permission.
  try{canvas.requestPointerLock?.()?.catch(()=>{})}catch{}
}
export function reportFailure(problem,graphics){
  const info=document.getElementById('info')
  console.error(problem)
  info.textContent=graphics?'Graphics stopped. Try WebGL 2 or enable hardware acceleration.':'Training could not load. Reload to try again.'
  const tryGL=document.getElementById('fallback')
  tryGL.hidden=!graphics||location.hash==='#webgl'
  tryGL.onclick=()=>{location.hash='webgl';location.reload()}
}

export function timeout(ms){
 if(AbortSignal.timeout)return AbortSignal.timeout(ms)
 const controller=new AbortController()
 setTimeout(()=>controller.abort(),ms)
 return controller.signal
}
