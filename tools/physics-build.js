// Build-only. The server and development renderer keep the complete library.
// Re-evaluate this list when adding physics queries or changing Rapier.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
export const original=readFileSync('node_modules/@dimforge/rapier3d-compat/rapier_wasm3d_bg.wasm')
if(digest(original)!=='c8cf07035996629dbf6156c82fec836ddc1c6cff78cf6afde726c30585da2bfd')
  throw Error('Unexpected Rapier source module')
const keep=/^(__|memory|raw(vector|rotation|integrationparameters|kinematiccharactercontroller|charactercollision|point|ray|shapecasthit|collidershapecasthit))|_(new|step|createCollider|createRigidBody|castRay|castRayAndGetNormal|castShape|intersectionWithShape|rbSetTranslation|rbTranslation|rbSetNextKinematicTranslation|coSetTranslation|coTranslation|coSetRotation|coSetEnabled|coIsEnabled|coSetHalfHeight|cuboid|ball|capsule|trimesh|remove|len|forEachColliderHandle|forEachRigidBodyHandle|forEachJointHandle)$/

export const browserDigest='6ed3ca2adc87da84a7711cb59049f83239eb960c34cd01fcbb18a2d04d61d0dc'

export async function browserPhysics(){
  const {default:binaryen}=await import('binaryen')
  const module=binaryen.readBinary(original)
  try{
    module.setFeatures(binaryen.Features.All)
    const exports=WebAssembly.Module.exports(new WebAssembly.Module(original))
    for(const {name} of exports)if(!keep.test(name))module.removeExport(name)
    module.runPasses(['remove-unused-module-elements','vacuum'])
    const bytes=Buffer.from(module.emitBinary())
    if(!WebAssembly.validate(bytes))throw Error('Invalid physics module')
    if(digest(bytes)!==browserDigest)throw Error('Unexpected reduced Rapier module')
    return bytes
  }finally{module.dispose()}
}
