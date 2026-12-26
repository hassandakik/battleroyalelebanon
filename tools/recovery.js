// Local-only offline recovery. Never serve a backup directory or put it in dist.
import {createHash,randomUUID} from 'node:crypto'
import {readFileSync,writeFileSync,renameSync,unlinkSync,existsSync,linkSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {DatabaseSync,backup} from 'node:sqlite'
import {pathToFileURL} from 'node:url'

const digest=file=>createHash('sha256').update(file).digest('hex')
export function inspect(file){
 const html=readFileSync(file)
 const build=html.toString().match(/name="build" content="([a-f0-9]{16})"/)?.[1]
 if(!build||html.length>=3.5*1024**2||gzipSync(html).length>=1.2*1024**2||
   !html.includes('Apache License')||!html.includes('The MIT License'))throw Error('Invalid standalone game')
 return {build,sha256:digest(html)}
}
export function stage(source,target,expected){
 const bytes=readFileSync(source)
 if(digest(bytes)!==expected)throw Error('Package checksum mismatch')
 const temp=target+'.'+randomUUID()+'.part'
 writeFileSync(temp,bytes,{flag:'wx',mode:0o600})
 try{
   const verified=inspect(temp)
   if(verified.sha256!==expected)throw Error('Staging checksum mismatch')
   renameSync(temp,target)
   return verified
 }finally{if(existsSync(temp))unlinkSync(temp)}
}
function check(db){
 if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||
   db.prepare('PRAGMA foreign_key_check').get())throw Error('Database integrity failure')
 for(const table of ['players','credits','blocks','flags'])db.prepare('SELECT * FROM '+table+' LIMIT 0').all()
}
export async function snapshot(source,destination){
 if(existsSync(destination))throw Error('Use a new backup path')
 const db=new DatabaseSync(source,{readOnly:true})
 const temp=destination+'.'+randomUUID()+'.part'
 try{
   check(db)
   writeFileSync(temp,'',{flag:'wx',mode:0o600})
   await backup(db,temp)
   const copy=new DatabaseSync(temp,{readOnly:true})
   try{check(copy)}finally{copy.close()}
   const hash=digest(readFileSync(temp))
   linkSync(temp,destination)
   return hash
 }finally{db.close();if(existsSync(temp))unlinkSync(temp)}
}
export function restore(source,destination,expected){
 const bytes=readFileSync(source)
 if(digest(bytes)!==expected)throw Error('Backup checksum mismatch')
 const temp=destination+'.'+randomUUID()+'.part'
 writeFileSync(temp,bytes,{flag:'wx',mode:0o600})
 try{
   const copy=new DatabaseSync(temp,{readOnly:true})
   try{check(copy)}finally{copy.close()}
   linkSync(temp,destination)
 }finally{unlinkSync(temp)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [op,source,target,expected]=process.argv.slice(2)
 if(op==='backup')console.log(await snapshot(source,target))
 else if(op==='restore')restore(source,target,expected)
 else throw Error('Use backup source new-path or restore backup new-path expected-sha256')
}
