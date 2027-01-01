import {cures} from './loadout.js'
// Preserve small on-screen corrections at the centre of the perspective view.
export const normalFov=70,opticFov=35,scopeFov=17.5
const half=fov=>Math.tan(fov*Math.PI/360)
export const lookScale=(fov,base=normalFov)=>fov===base?1:half(fov)/half(base)
// The chosen field of view, with the optic and the scope keeping the same
// magnification over it that they have over the standard one.
const degrees=t=>Math.atan(t)*360/Math.PI
export function lenses(base=normalFov){
  base=Math.max(60,Math.min(100,+base||normalFov))
  if(base===normalFov)return {normal:normalFov,optic:opticFov,scope:scopeFov}
  const k=half(base)/half(normalFov)
  return {normal:base,optic:degrees(half(opticFov)*k),scope:degrees(half(scopeFov)*k)}
}

export function drawSight(el,combat,scoped){
  const {reload,heal}=combat.state
  el.classList.toggle('scoped',scoped)
  el.classList.toggle('hit',combat.hit>0)
  el.classList.toggle('blocked',combat.blocked>0&&!combat.hit)
  const task=reload?'reload':heal?'heal':''
  if(el.dataset.task!==task)el.dataset.task=task
  if(task){
    const total=task==='reload'?combat.state.gun().reload:(cures[combat.state.cure]||cures[1]).ticks
    const remaining=String(combat.state[task]/total)
    const elapsed=el.querySelector('.elapsed')
    if(elapsed.getAttribute('stroke-dashoffset')!==remaining)elapsed.setAttribute('stroke-dashoffset',remaining)
  }
}
