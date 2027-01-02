// `raw` asks for mouse movement without the system's pointer acceleration.
// A browser that cannot give it locks the pointer the ordinary way instead.
export function lockMouse(canvas,raw=!!globalThis.document?.getElementById?.('rawMouse')?.checked){
  // Embedded browsers may throw synchronously or reject the permission.
  try{
    if(!raw){canvas.requestPointerLock?.()?.catch(()=>{});return}
    canvas.requestPointerLock?.({unadjustedMovement:true})?.catch(e=>{if(e?.name==='NotSupportedError')lockMouse(canvas,false)})
  }catch{if(raw)lockMouse(canvas,false)}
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
