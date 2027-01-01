import {actionTicks} from './loadout.js'
// Preserve small on-screen corrections at the centre of the perspective view.
export const normalFov=70,opticFov=35
const ratio=Math.tan(opticFov*Math.PI/360)/Math.tan(normalFov*Math.PI/360)
export const lookScale=fov=>fov===opticFov?ratio:1

export function drawSight(el,combat,scoped){
  const {reload,heal}=combat.state
  el.classList.toggle('scoped',scoped)
  el.classList.toggle('hit',combat.hit>0)
  el.classList.toggle('blocked',combat.blocked>0&&!combat.hit)
  const task=reload?'reload':heal?'heal':''
  if(el.dataset.task!==task)el.dataset.task=task
  if(task){
    const remaining=String(combat.state[task]/actionTicks[task])
    const elapsed=el.querySelector('.elapsed')
    if(elapsed.getAttribute('stroke-dashoffset')!==remaining)elapsed.setAttribute('stroke-dashoffset',remaining)
  }
}
