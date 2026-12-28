// Copy the live accounts database safely, or check a copy.
//   node tools/backup-accounts.js DATABASE FOLDER [KEEP]
//   node tools/backup-accounts.js --check FILE
import {DatabaseSync,backup} from 'node:sqlite'
import {existsSync,mkdirSync,readdirSync,realpathSync,renameSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
const shape=/^accounts-\d{8}T\d{9}Z\.sqlite$/
export function check(file){
 const db=new DatabaseSync(file,{readOnly:true})
 try{
   if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Damaged database')
   return db.prepare('SELECT count(*) n FROM players').get().n
 }finally{db.close()}
}
export async function save(source,folder,keep=14,now=new Date()){
 if(!existsSync(source))throw Error('No accounts database yet')
 if(!Number.isInteger(keep)||keep<1)throw Error('Keep at least one backup')
 mkdirSync(folder,{recursive:true,mode:0o700})
 const file=join(folder,'accounts-'+now.toISOString().replace(/[-:.]/g,'')+'.sqlite'),part=file+'.part'
 rmSync(part,{force:true})
 const db=new DatabaseSync(source,{readOnly:true})
 try{await backup(db,part)}finally{db.close()}
 // Old copies go only after the new one has proved readable.
 let players
 try{players=check(part)}catch(error){rmSync(part,{force:true});throw error}
 renameSync(part,file)
 for(const old of readdirSync(folder).filter(f=>shape.test(f)).sort().slice(0,-keep))rmSync(join(folder,old))
 return {file,players}
}
// The installed copy is reached through a link, so compare real paths.
if(process.argv[1]&&import.meta.url===pathToFileURL(realpathSync(process.argv[1])).href){
 const [a,b,keep]=process.argv.slice(2)
 if(a==='--check')console.log(check(b)+' players')
 else{const r=await save(a,b,keep?Number(keep):undefined);console.log(r.file+' · '+r.players+' players')}
}
