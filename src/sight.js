import {cures} from './loadout.js'
// Preserve small on-screen corrections at the centre of the perspective view.
export const normalFov=70,opticFov=35,scopeFov=17.5,dotFov=50,longFov=11.7
// Later sights: the holographic sight, the 3× scope and the 8× scope.
export const holoFov=42,midFov=23.5,farFov=8.8
// The view a sight of this power gives.
export const zoomFov=z=>z>6?farFov:z>4?longFov:z>3?scopeFov:z>2?midFov:z>=2?opticFov:z>1.5?holoFov:z>1?dotFov:normalFov
const half=fov=>Math.tan(fov*Math.PI/360)
export const lookScale=(fov,base=normalFov)=>fov===base?1:half(fov)/half(base)
// How fast the view turns: the player's look speed, and through a sight
// their chosen share of it, over the narrowing the sight already gives.
export const lookSpeed=(speed,sighted,fov,base=normalFov)=>fov===base?speed:speed*(Number.isFinite(sighted)?sighted:100)/100*lookScale(fov,base)
// The chosen field of view, with the optic and the scope keeping the same
// magnification over it that they have over the standard one.
const degrees=t=>Math.atan(t)*360/Math.PI
export function lenses(base=normalFov){
  base=Math.max(60,Math.min(100,+base||normalFov))
  const k=half(base)/half(normalFov),same=base===normalFov,of=fov=>same?fov:degrees(half(fov)*k)
  const lens={normal:base,optic:of(opticFov),scope:of(scopeFov),dot:of(dotFov),long:of(longFov),holo:of(holoFov),mid:of(midFov),far:of(farFov)}
  // The view a sight of this power gives over the chosen field of view.
  lens.at=z=>z>6?lens.far:z>4?lens.long:z>3?lens.scope:z>2?lens.mid:z>=2?lens.optic:z>1.5?lens.holo:z>1?lens.dot:lens.normal
  return lens
}

export function drawSight(el,combat,scoped){
  const {reload,heal}=combat.state
  el.classList.toggle('scoped',scoped)
  el.classList.toggle('hit',combat.hit>0)
  el.classList.toggle('blocked',combat.blocked>0&&!combat.hit)
  const task=reload?'reload':heal?'heal':''
  if(el.dataset.task!==task)el.dataset.task=task
  if(task){
    const total=task==='reload'?combat.state.loads?.()||combat.state.gun().reload:(cures[combat.state.cure]||cures[1]).ticks
    const remaining=String(combat.state[task]/total)
    const elapsed=el.querySelector('.elapsed')
    if(elapsed.getAttribute('stroke-dashoffset')!==remaining)elapsed.setAttribute('stroke-dashoffset',remaining)
  }
}
