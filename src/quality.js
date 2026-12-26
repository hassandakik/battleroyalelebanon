export function preset({hardwareConcurrency:cores=4,deviceMemory:ram=8,maxTouchPoints:touch=0}){
  return cores<=4||ram<=4?'Low':touch||cores<8?'Medium':'High'
}
export function adjust(scale,fps,cap){
  if(fps<35)return Math.max(.55,scale-.15)
  if(fps>54)return Math.min(cap,scale+.1)
  return scale
}
export function resolution(w,h,dpr,tier){
  const limit={Low:900000,Medium:1800000,High:3600000}[tier]
  return Math.min(dpr,Math.sqrt(limit/(w*h)),tier==='High'?2:1.4)
}
