import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readdirSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {roomServer,connect,disconnect,openPage} from '../tools/room-server.js'
import {save,check} from '../tools/backup-accounts.js'
import {accounts} from '../server/accounts.js'
test('online rooms stay closed unless a plain https address is set',()=>{
 assert.equal(roomServer(null),'')
 assert.equal(roomServer('https://rooms.example.com'),'https://rooms.example.com')
 for(const bad of ['http://rooms.example.com','https://rooms.example.com/','https://rooms.example.com/x','https://a:b@rooms.example.com','rooms.example.com'])assert.throws(()=>roomServer(bad),undefined,bad)
})
test('addresses are written in and taken out exactly',()=>{
 const code='fetch("/match");fetch(`/lobby-status`);x("/matches")',server='https://rooms.example.com'
 assert.equal(connect(code,'',2),code)
 const open=connect(code,server,2)
 assert.equal(open,'fetch("https://rooms.example.com/match");fetch(`https://rooms.example.com/lobby-status`);x("/matches")')
 assert.equal(disconnect(open,server),code)
 assert.throws(()=>connect(code,server,3))
 const page='<meta name="rooms" content="off">'
 assert.equal(openPage(page,''),page);assert.match(openPage(page,server),/content="on"/)
})
test('account backups are complete, checked and rotated while the server runs',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'brl-backup-'));t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const live=join(dir,'live.sqlite'),out=join(dir,'out'),ledger=accounts(live)
 t.after(()=>ledger.close())
 await assert.rejects(save(join(dir,'none.sqlite'),out),/No accounts/)
 for(let i=0;i<4;i++)await save(live,out,2,new Date(Date.UTC(2027,0,1+i)))
 assert.deepEqual(readdirSync(out).sort(),['accounts-20270103T000000000Z.sqlite','accounts-20270104T000000000Z.sqlite'])
 assert.equal(check(join(out,'accounts-20270104T000000000Z.sqlite')),0)
 const broken=join(dir,'broken.sqlite');writeFileSync(broken,'not a database at all'.repeat(100))
 assert.throws(()=>check(broken))
 // The server runs the tool through a link to the current release.
 const linked=join(dir,'current');symlinkSync(process.cwd(),linked)
 const run=file=>execFileSync(process.execPath,[join(linked,'tools/backup-accounts.js'),'--check',file],{encoding:'utf8',stdio:'pipe'})
 assert.equal(run(join(out,'accounts-20270104T000000000Z.sqlite')),'0 players\n')
 assert.throws(()=>run(broken))
})
