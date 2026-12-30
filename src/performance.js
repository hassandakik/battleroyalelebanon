// Bounded capture. No profiling data leaves the browser.
export function samples(capacity=18000){
  const times=new Float32Array(capacity)
  let n=0,cursor=0
  return {
    add(ms){
      if(!Number.isFinite(ms)||ms<=0)return
      times[cursor]=ms;cursor=(cursor+1)%capacity;n=Math.min(capacity,n+1)
    },
    clear(){n=cursor=0},
    report(){
      if(!n)return null
      const values=times.slice(0,n).sort()
      const elapsed=values.reduce((total,v)=>total+v,0)
      const round=v=>Number(v.toFixed(2))
      const pct=p=>round(values[Math.ceil(n*p)-1])
      return {frames:n,seconds:round(elapsed/1000),fps:round(n*1000/elapsed),
        medianMs:pct(.5),p95Ms:pct(.95),p99Ms:pct(.99),maxMs:pct(1),
        stallsOver100ms:values.reduce((count,ms)=>count+Number(ms>100),0)}
    }
  }
}

// Count the tail without sorting or retaining frame timings. More than
// floor(frames/20) intervals over a limit means the nearest-rank p95 failed it.
export function frameWindow(){
  let start,previous,frames,slow,late
  function reset(now){start=previous=now;frames=slow=late=0}
  return {reset,sample(now){
    if(previous===undefined){reset(now);return}
    const interval=now-previous
    if(interval<=0)return
    previous=now;frames++
    if(interval>40)slow++
    if(interval>20)late++
    const elapsed=now-start
    if(elapsed<1500)return
    const slack=Math.floor(frames/20)
    const rate={fps:Math.round(frames*1000/elapsed),pressure:slow>slack,steady:late<=slack}
    reset(now)
    return rate
  }}
}

// Require sustained headroom before restoring expensive scene features.
export function budget(ceiling){
  const levels=['Low','Medium','High']
  let index=levels.indexOf(ceiling),scale=1,headroom=0
  return (fps,{pressure=false,steady=true}={})=>{
    if(fps<30||pressure){
      headroom=0
      if(index>0)index--
      scale=Math.max(.55,scale-(fps<19?.2:.1))
    }else if(fps>=55&&steady){
      if(++headroom>=3){
        if(scale<1)scale=Math.min(1,scale+.1)
        else if(index<levels.indexOf(ceiling))index++
        headroom=0
      }
    }else headroom=0
    return {tier:levels[index],scale}
  }
}
