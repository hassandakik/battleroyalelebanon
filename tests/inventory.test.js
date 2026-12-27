import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {inventory,verify} from '../tools/inventory.js'
test('release inventory detects changed maps, extra modules, and a replaced manifest',t=>{
 const root=mkdtempSync(join(tmpdir(),'brl-inventory-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const put=(name,text)=>writeFileSync(join(root,name),text)
 for(const dir of ['dist','server','src','node_modules','public'])mkdirSync(join(root,dir))
 for(const file of ['package.json','package-lock.json','NOTICES.txt','public/south.bin','public/lebanon.bin'])put(file,'original')
 for(const mode of ['Training','South'])put('dist/Lebanon-'+mode+'.html','<meta name="build" content="abcdef0123456789">Apache License The MIT License')
 const manifest=JSON.stringify(inventory(root))
 const digest=createHash('sha256').update(manifest).digest('hex')
 put('inventory.json',manifest)
 assert.equal(verify(root,digest),'abcdef0123456789')
 put('public/lebanon.bin','corrupt')
 assert.throws(()=>verify(root,digest),/changed/)
 put('public/lebanon.bin','original')
 put('node_modules/extra.js','')
 assert.throws(()=>verify(root,digest),/changed/)
 put('inventory.json',JSON.stringify(inventory(root)))
 assert.throws(()=>verify(root,digest),/Untrusted/)
})
