import test from 'node:test'
import assert from 'node:assert/strict'
import {guns} from '../src/arsenal.js'
import {inspectHeld} from './held-geometry.js'

test('held arsenal and equipped foregrip clear sampled head, clothing and torso vertices',async()=>{
 const result=await inspectHeld({quick:true})
 const {samples,totals,byWeapon}=result
 console.log('Held weapon component clearance (sampled poses)',{samples,totals})
 assert.equal(samples,49280)
 assert.equal(totals.head.poses,0)
 assert.equal(totals.head.hits,0)
 for(const id of Object.keys(guns).filter(id=>!guns[id].side)){
   assert.equal(byWeapon[id+'/body']?.hits||0,0,id+' torso/leg or clothing penetration')
 }
 // Sidearm and arm intersections are still being resolved; this bound
 // prevents losing the torso improvement without calling it art acceptance.
 assert.ok(totals.body.poses<samples*.01,'sidearm/body affected poses '+totals.body.poses)
 assert.ok(totals.body.worst<.02,'body penetration '+totals.body.worst)
 assert.ok(totals.upper.worst<.04,'upper-arm penetration '+totals.upper.worst)
 assert.ok(totals.fore.worst<.045,'forearm penetration '+totals.fore.worst)
})

test('prone arsenal keeps both palms connected and clears sampled body, head and level ground',async()=>{
 const {samples,totals,floor,palms}=await inspectHeld({quick:true,prone:true})
 console.log('Prone geometry (sampled poses)',{samples,totals,floor,palms})
 assert.equal(samples,28160)
 for(const section of ['body','head'])assert.equal(totals[section].hits,0,section+' weapon intersection')
 for(const [section,depth] of Object.entries(floor))assert.equal(depth,0,section+' below support plane')
 assert.ok(palms.right<1e-6,'right palm '+palms.right)
 assert.ok(palms.left<.045,'support palm '+palms.left)
 // Arm intersections are explicitly open for art refinement, not a pass
 // against a weakened production threshold.
})
