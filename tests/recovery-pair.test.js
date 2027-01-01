import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync,readdirSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {stagePair} from '../tools/recovery.js'

// Small fixtures exercise filesystem transactions only. Real builds must
// pass production-package.js independently and boot in the rollback drill.
test('paired recovery rejects partial, mixed, reversed or over-budget archives without touching the current pair',t=>{
 const dir=mkdtempSync(join(tmpdir(),'brl-pair-')),src=join(dir,'in'),dest=join(dir,'versions')
 t.after(()=>rmSync(dir,{force:true,recursive:true}))
 mkdirSync(src);mkdirSync(dest)
 const page=id=>'<meta name="build" content="'+id+'">Apache License The MIT License'
 const region='<script type="text/plain" id="region">AAAA</script>'
 const a=page('abcdef0123456789'),b=page('9876543210abcdef')
 const sha=s=>createHash('sha256').update(s).digest('hex')
 const put=(training,south)=>{
   writeFileSync(join(src,'Lebanon-Training.html'),training)
   writeFileSync(join(src,'Lebanon-South.html'),south)
   return [sha(training),sha(south)]
 }
 const first=put(a,a+region)
 const deployed=stagePair(src,dest,...first)
 assert.equal(deployed,join(dest,'abcdef0123456789'))
 assert.throws(()=>stagePair(src,dest,...first),/exists/)
 put(b,b+region)
 assert.throws(()=>stagePair(src,dest,sha(b),first[1]),/checksum/)
 for(const [left,right,reason] of [[b,a+region,/build/],[b+region,b,/role/],[b,b,/role/],[b,b+region+' '.repeat(4194304),/Invalid/]]){
   assert.throws(()=>stagePair(src,dest,...put(left,right)),reason)
 }
 assert.deepEqual(readdirSync(dest),['abcdef0123456789'])
 assert.equal(readFileSync(join(deployed,'Lebanon-Training.html'),'utf8'),a)
 assert.equal(readFileSync(join(deployed,'Lebanon-South.html'),'utf8'),a+region)
 const second=put(b,b+region),map=Buffer.from('national test map')
 assert.throws(()=>stagePair(src,dest,...second,sha(map)),/ENOENT/)
 writeFileSync(join(src,'lebanon.bin'),map)
 assert.throws(()=>stagePair(src,dest,...second,sha('wrong')),/National map checksum/)
 assert.deepEqual(readdirSync(dest),['abcdef0123456789'])
 const next=stagePair(src,dest,...second,sha(map))
 assert.deepEqual(readFileSync(join(next,'lebanon.bin')),map)
 assert.equal(readFileSync(join(next,'Lebanon-South.html'),'utf8'),b+region)
 assert.equal(readdirSync(dest).length,2)
})
