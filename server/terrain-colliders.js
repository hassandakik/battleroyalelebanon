import * as R from '@dimforge/rapier3d-compat'

// A match shares immutable terrain across its private Rapier worlds.
// Rapier 0.19 clones the native shared shape when it builds a collider
// and frees the input wrapper. Borrow that wrapper until eviction.
export function terrainColliders(limit=16){
 const entries=new Map()
 function dispose({desc,free}){
   delete desc.shape.intoRaw
   free()
 }
 return {
   descriptor(tile){
     const entry=entries.get(tile)
     if(entry){
       entries.delete(tile);entries.set(tile,entry)
       return entry.desc
     }
     const desc=R.ColliderDesc.trimesh(tile.vertices,tile.indices,R.TriMeshFlags.FIX_INTERNAL_EDGES)
       .setTranslation(tile.ox||0,tile.oy||0,tile.oz||0)
     const raw=desc.shape.intoRaw(),free=raw.free.bind(raw)
     raw.free=()=>{}
     desc.shape.intoRaw=()=>raw
     if(entries.size===limit){
       const oldest=entries.keys().next().value
       dispose(entries.get(oldest));entries.delete(oldest)
     }
     entries.set(tile,{desc,free})
     return desc
   },
   close(){
     for(const entry of entries.values())dispose(entry)
     entries.clear()
   }
 }
}
