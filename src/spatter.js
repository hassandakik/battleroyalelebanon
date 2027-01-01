// Where a fresh shot met a body, so a small puff can be drawn there. Worked
// out from the shots everybody can see, so it is the same offline and in a
// room. `seen` remembers each shooter's last shot; `skip` is never a victim.
const chest=q=>q.prone?.25:q.duck?.7:1.1
export function bodyHits(players,seen,skip=null){
 const puffs=[]
 for(const p of players){
   const s=p.shot
   if(!s||p.hidden||seen.get(p.id)===s.t)continue
   seen.set(p.id,s.t)
   if(s.hit===false||puffs.length>=4)continue
   for(const q of players){
     if(q===p||q.hidden||q.air||q.boarded||q.team===p.team)continue
     const d=Math.hypot(q.x-s.x,q.z-s.z),up=s.y-q.y
     // A bot aims at the chest, its target may take a step before the tick
     // ends, and a miss always passes at least 0.4 m above. A person's shot
     // ends on the figure itself, or far behind it.
     if(p.bot?d<.5&&Math.abs(up-chest(q))<.25:d<.55&&up>-.1&&up<1.95){
       if(q!==skip)puffs.push({x:s.x,y:s.y,z:s.z})
       break
     }
   }
 }
 return puffs
}
