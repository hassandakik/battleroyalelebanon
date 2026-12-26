import {existsSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {accounts} from '../server/accounts.js'
const [action='list',id]=process.argv.slice(2)
const path=join(homedir(),'.brl','rooftop.sqlite')
if(!existsSync(path))throw Error('No local room database')
const db=accounts(path)
try{
 if(action!=='list')db.decide(id,action)
 console.table(db.cases().map(({caseId,owner,target,reason,status,created,until})=>({
   caseId,reporter:owner,subject:target,reason,status,received:new Date(created).toISOString(),
   until:until?new Date(until).toISOString():''
 })))
}finally{db.close()}
