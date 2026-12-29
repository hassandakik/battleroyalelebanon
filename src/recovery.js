export function lockMouse(canvas){
  // Embedded browsers may throw synchronously or reject the permission.
  try{canvas.requestPointerLock?.()?.catch(()=>{})}catch{}
}
export function reloadWebGL(){location.hash='webgl';location.reload()}
export function reportFailure(problem,graphics,canFallback){
  const info=document.getElementById('info')
  console.error(problem)
  info.textContent=graphics
    ? canFallback?'Graphics stopped. Reload or try WebGL 2.':'Graphics stopped. Reload to try again.'
    : 'Training could not load. Reload to try again.'
  const tryGL=document.getElementById('fallback')
  tryGL.hidden=!canFallback
  tryGL.onclick=reloadWebGL
}

export function timeout(ms){
 if(AbortSignal.timeout)return AbortSignal.timeout(ms)
 const controller=new AbortController()
 setTimeout(()=>controller.abort(),ms)
 return controller.signal
}
