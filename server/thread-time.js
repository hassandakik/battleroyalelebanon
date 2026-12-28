// Older supported Node versions may lack per-thread CPU accounting.
// Leave it unknown; never substitute whole-process CPU or wall time.
export function threadTime(){
 const cpu=process.threadCpuUsage?.()
 return cpu?(cpu.user+cpu.system)/1000:null
}
export const cpuSince=(start,end=threadTime())=>start===null||end===null?null:end-start
