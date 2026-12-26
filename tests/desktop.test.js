import test from 'node:test'
import assert from 'node:assert/strict'
import {checkGPU} from '../tools/desktop.js'

test('desktop prescreen rejects software, missing and disabled GPU evidence',()=>{
 const gpu={devices:[{vendorId:0x8086,deviceId:1}],featureStatus:{webgl:'enabled',webgpu:'enabled'},auxAttributes:{glRenderer:'ANGLE (Intel, test fixture)'}}
 for(const backend of ['WebGPU','WebGL 2']){
   assert.equal(checkGPU(gpu,backend),gpu.auxAttributes.glRenderer)
   for(const patch of [{devices:[]},{devices:[{vendorId:0x1414,deviceId:1}]},{featureStatus:{}},
     ...['','SwiftShader Device','llvmpipe','Microsoft Basic Render Driver','VMware'].map(glRenderer=>({auxAttributes:{glRenderer}}))]){
     assert.throws(()=>checkGPU({...gpu,...patch},backend),/unconfirmed/)
   }
 }
 gpu.featureStatus.webgl2='disabled'
 assert.throws(()=>checkGPU(gpu,'WebGL 2'))
 gpu.featureStatus.webgpu='unavailable_software'
 assert.throws(()=>checkGPU(gpu,'WebGPU'))
})
