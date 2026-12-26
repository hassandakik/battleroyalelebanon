import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {inspect,stage,snapshot,restore} from '../tools/recovery.js'
import {accounts} from '../server/accounts.js'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'

const old=process.argv[2],current='dist/Lebanon-Training.html'
const a=inspect(old),b=inspect(current)
assert.notEqual(a.build,b.build)
const dir=mkdtempSync(join(tmpdir(),'brl-drill-'))
const live=join(dir,'active.html')
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-webgpu','--enable-unsafe-swiftshader']})
try{
 async function boot(file,expected){
   assert.deepEqual(stage(file,live,expected.sha256),expected)
   const page=await browser.newPage({viewport:{width:420,height:480}})
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   await page.goto(pathToFileURL(live).href)
   await page.click('#battle')
   await page.waitForSelector('#solo')
   assert.equal(await page.getAttribute('meta[name=build]','content'),expected.build)
   assert.deepEqual(errors,[])
   console.log('Local boot passed',expected.build)
   await page.close()
 }
 await boot(old,a)
 await boot(current,b)
 const bad=join(dir,'corrupt')
 writeFileSync(bad,readFileSync(old).subarray(0,131072))
 assert.throws(()=>stage(bad,live,a.sha256),/checksum/)
 assert.deepEqual(inspect(live),b)
 await boot(old,a)
 const db=join(dir,'profiles.sqlite'),copy=join(dir,'backup'),out=join(dir,'restored.sqlite')
 accounts(db).close()
 const seed=new DatabaseSync(db)
 seed.exec("INSERT INTO players(pub,xp) VALUES ('fixture',123)")
 seed.close()
 const hash=await snapshot(db,copy)
 assert.throws(()=>restore(bad,out,hash),/checksum/)
 restore(copy,out,hash)
 assert.throws(()=>restore(copy,db,hash),/EEXIST/)
 const restored=new DatabaseSync(out,{readOnly:true})
 assert.equal(restored.prepare('SELECT xp FROM players').get().xp,123)
 restored.close()
 console.log('Damaged archives rejected, DB restored and existing DB preserved')
}finally{await browser.close();rmSync(dir,{recursive:true})}
