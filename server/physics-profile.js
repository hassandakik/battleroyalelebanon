// Local diagnostic only. Wrap each public operation in a single measured
// boundary; internal calls stay on the original simulation object, so no
// nested timing or changes to the physics receiver/return values.
const groups={
 stream:'stream',doors:'doors',tick:'walk',teleport:'teleport',
 free:'free',ray:'ray',landing:'landing',position:'pose',
 crouch:'actions',vault:'actions',interact:'actions',reset:'actions',
 support:'actions',dismount:'actions'
}
const blank=()=>Object.fromEntries([...new Set([...Object.values(groups),'vehicles'])].map(k=>[k,{calls:0,ms:0}]))
export function physicsProfile(){
 let current=blank()
 const wrap=(fn,receiver,category)=>function(...args){
   const start=performance.now()
   try{return fn.apply(receiver,args)}
   finally{const bucket=current[category];bucket.calls++;bucket.ms+=performance.now()-start}
 }
 return {
   simulation(sim){
     const out={...sim}
     for(const [name,group] of Object.entries(groups))out[name]=wrap(sim[name],sim,group)
     out.vehicle=(...args)=>wrap(sim.vehicle(...args),undefined,'vehicles')
     return out
   },
   reset(){current=blank()},
   take(){const result=current;current=blank();return result}
 }
}
