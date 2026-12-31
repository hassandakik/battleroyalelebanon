import {cures} from './loadout.js'
// Preserve small on-screen corrections at the centre of the perspective view.
export const normalFov=70,opticFov=35,scopeFov=17.5
const half=fov=>Math.tan(fov*Math.PI/360)
export const lookScale=fov=>fov===normalFov?1:half(fov)/half(normalFov)

export function drawSight(el,combat,scoped){
  const {reload,heal}=combat.state
  el.classList.toggle('scoped',scoped)
  el.classList.toggle('hit',combat.hit>0)
  el.classList.toggle('blocked',combat.blocked>0&&!combat.hit)
  const task=reload?'reload':heal?'heal':''
  if(el.dataset.task!==task)el.dataset.task=task
  if(task){
    const remaining=combat.state[task]/(task==='reload'?combat.state.gun().reload:(cures[combat.state.cure]||cures[1]).ticks)
    el.querySelector('.elapsed').setAttribute('stroke-dashoffset',String(remaining))
  }
}
