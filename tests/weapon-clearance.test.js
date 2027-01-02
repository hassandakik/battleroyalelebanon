import test from 'node:test'
import assert from 'node:assert/strict'
import {inspectWeaponClearance} from './weapon-clearance.js'

test('carbine stock and receiver clear sampled skinned head/neck vertices during aim and motion',async()=>{
 const result=await inspectWeaponClearance({motion:true})
 console.log('Carbine sampled head clearance',result)
 assert.equal(result.samples,7392)
 assert.equal(result.hitPoses,0)
 assert.equal(result.headHits,0)
 assert.ok(result.rightContact<1e-6,'right palm '+result.rightContact)
 assert.ok(result.contact<.045,'left palm '+result.contact)
})
