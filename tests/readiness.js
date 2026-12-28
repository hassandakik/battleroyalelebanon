import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=p=>readFileSync(p,'utf8')
const rows=[...read('ROADMAP.md').matchAll(/^- \[([ x])\] (\d\d) /gm)]
assert.deepEqual(rows.map(r=>Number(r[2])),Array.from({length:30},(_,i)=>i+1))
const gates=JSON.parse(read('acceptance.json'))
let verified=0
for(const [,mark,id] of rows){
  const record=gates[id]
  assert.equal(mark==='x',record?.state==='verified','Roadmap disagrees for '+id)
  if(!record)continue
  assert.ok(['prototype','implemented','verified'].includes(record.state))
  if(mark==='x'){
    const report=read(record.evidence)
    assert.ok(report.includes('Phase '+id)&&report.includes(record.build)&&record.build.length===16,
      'Phase '+id+' evidence does not identify its phase and build: '+record.evidence)
    assert.ok(record.checks.length>0,'Phase '+id+' has no acceptance checks')
    for(const check of record.checks)assert.ok(report.includes(check),'Phase '+id+' evidence is missing: '+check)
    verified++
  }
}
console.log(verified+' of 30 phases have documented production verification')
if(process.argv.includes('--release'))assert.equal(verified,30,'Release is blocked')
if(process.argv.includes('--release'))await import('./production-package.js')
