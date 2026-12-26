// Accessible only to the machine operator with filesystem access. No HTTP
// administrative endpoints. Preserve reports from the original schema.
const day=86400000
export function moderation(db,clock=Date.now){
 db.exec('BEGIN IMMEDIATE')
 try{
   const fields=db.prepare('PRAGMA table_info(flags)').all()
   if(!fields.some(f=>f.name==='status'))db.exec(`
     ALTER TABLE flags ADD COLUMN status TEXT NOT NULL DEFAULT 'pending';
     ALTER TABLE flags ADD COLUMN decided INTEGER;
     ALTER TABLE flags ADD COLUMN until INTEGER;
     ALTER TABLE flags ADD COLUMN caseId TEXT;
     UPDATE flags SET caseId=lower(hex(randomblob(12)));
   `)
   if(!fields.some(f=>f.name==='reason'))db.exec("ALTER TABLE flags ADD COLUMN reason TEXT NOT NULL DEFAULT 'Player conduct'")
   db.exec(`
     CREATE UNIQUE INDEX IF NOT EXISTS by_case ON flags(caseId);
     CREATE INDEX IF NOT EXISTS by_target ON flags(target,status,until);
     CREATE INDEX IF NOT EXISTS by_date ON flags(created);
   `)
   db.exec('COMMIT')
 }catch(e){db.exec('ROLLBACK');throw e}
 const suspended=db.prepare("SELECT 1 FROM flags WHERE target=? AND status='suspended' AND until>? LIMIT 1")
 const flag=db.prepare("INSERT OR IGNORE INTO flags(owner,target,room,created,caseId,reason) VALUES(?,?,?,?,lower(hex(randomblob(12))),?)")
 const purge=db.prepare('DELETE FROM flags WHERE created<=? AND coalesce(until,0)<=?')
 const pending=db.prepare('SELECT caseId,owner,target,reason,created,status,until,decided FROM flags ORDER BY created DESC,caseId')
 const decide=db.prepare("UPDATE flags SET status=?,decided=?,until=? WHERE caseId=? AND status=?")
 function prune(){const now=clock();purge.run(now-30*day,now)}
 prune()
 return {
   prune,flag:(a,b,room,reason='Player conduct')=>flag.run(a,b,room,clock(),reason),
   suspended:id=>!!suspended.get(id,clock()),
   cases(){prune();return pending.all()},
   decide(id,action){
     prune()
     const status={dismiss:'dismissed',suspend:'suspended',restore:'restored'}
     if(!Object.hasOwn(status,action)||!/^[a-f0-9]{24}$/.test(id))throw Error('Invalid review')
     const now=clock()
     if(!decide.run(status[action],now,action==='suspend'?now+day:null,id,action==='restore'?'suspended':'pending').changes)
       throw Error('Unknown case or decision already made')
   }
 }
}
