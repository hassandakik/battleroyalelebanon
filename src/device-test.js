import {samples} from './performance.js'

export const stages=['Clear','Rain','Fog']
export const warmup=10,duration=120
const stageLength=warmup+duration

// Use the same fixed-step movement on each pass. A stalled renderer
// can never earn a pass by reporting simulated time as wall time.
export function route(tick){
  const frame=tick%720
  const forward=frame<360
  return {restart:frame===0,z:forward?-4:4,jump:frame===225||frame===435,
    yaw:Math.PI*(1-Math.cos(frame*Math.PI/360)),pitch:-.11-.18*Math.sin(frame*Math.PI/180)}
}

export function deviceTest(start,extended=false){
  const results=[],resources=[],window=samples(extended?360000:36000)
  let index=0,stageStart=start,previous=null,checkpoint=-1
  const length=extended?1200:duration
  const weathers=extended?['Changing']:stages
  return {
    results,resources,
    get weather(){return weathers[index]},
    get stage(){return index},
    get seconds(){return extended?length+warmup:stageLength*stages.length},
    next(now,measure){
      if(index>=weathers.length)return 'finished'
      // The first RAF can carry a timestamp from before the click handler.
      // Always capture checkpoint zero without advancing the stage clock.
      const elapsed=Math.max(0,now-stageStart)/1000
      const seconds=elapsed-warmup
      if(Math.floor(elapsed/5)!==checkpoint){
        checkpoint=Math.floor(elapsed/5)
        resources.push({weather:weathers[index],at:Math.round(elapsed),...measure()})
      }
      if(seconds>=0){
        window.add(now-(previous??stageStart+warmup*1000))
        previous=now
      }
      if(seconds>=length&&previous!==null){
        const stats=window.report()
        if(stats){
          results.push({weather:weathers[index],...stats})
          if(++index===weathers.length)return 'finished'
          window.clear();previous=null;stageStart=now;checkpoint=-1
          return 'next'
        }
      }
      return weathers[index]+' · '+(seconds<0?'Warm up '+Math.ceil(-seconds):Math.ceil(length-seconds))+' s'
    }
  }
}
