import {battlePass} from './pass.js'
import {moderation} from './moderation.js'
import {DatabaseSync} from 'node:sqlite'
import {createPublicKey,verify,randomBytes} from 'node:crypto'

// The server only stores public verification keys. Names are generated, and
// the standings expose aggregate results without room or session identifiers.
export function accounts(file=':memory:',clock=Date.now){
 const db=new DatabaseSync(file)
 db.exec(`
   PRAGMA foreign_keys=ON;
   CREATE TABLE IF NOT EXISTS players(
     id INTEGER PRIMARY KEY, pub TEXT NOT NULL UNIQUE,
     played INTEGER DEFAULT 0, wins INTEGER DEFAULT 0, kills INTEGER DEFAULT 0, xp INTEGER DEFAULT 0);
   CREATE TABLE IF NOT EXISTS credits(
     game TEXT NOT NULL, player INTEGER REFERENCES players(id), PRIMARY KEY(game,player));
   CREATE TABLE IF NOT EXISTS blocks(
     owner INTEGER REFERENCES players(id), target INTEGER REFERENCES players(id), PRIMARY KEY(owner,target));
   CREATE TABLE IF NOT EXISTS friends(
     owner INTEGER REFERENCES players(id), target INTEGER REFERENCES players(id),
     PRIMARY KEY(owner,target), CHECK(owner<>target));
   CREATE TABLE IF NOT EXISTS flags(
     owner INTEGER REFERENCES players(id), target INTEGER REFERENCES players(id),
     room TEXT, created INTEGER, PRIMARY KEY(owner,target,room));
 `)
 const review=moderation(db,clock),pass=battlePass(db,clock)
 const rank=db.prepare('SELECT id,played,wins,kills,xp FROM players WHERE played>0 ORDER BY xp DESC,wins DESC,id LIMIT 10')
 const one=db.prepare('SELECT id,played,wins,kills,xp FROM players WHERE id=?')
 const credit=db.prepare('INSERT OR IGNORE INTO credits VALUES(?,?)')
 const increment=db.prepare('UPDATE players SET played=played+1,wins=wins+?,kills=kills+?,xp=xp+? WHERE id=?')
 const hasFriend=db.prepare('SELECT 1 FROM friends WHERE owner=? AND target=?')
 const addFriend=db.prepare('INSERT OR IGNORE INTO friends VALUES(?,?)')
 const removeFriend=db.prepare('DELETE FROM friends WHERE (owner=? AND target=?) OR (owner=? AND target=?)')
 const friendList=db.prepare(`SELECT f.target AS id, EXISTS(SELECT 1 FROM friends b WHERE b.owner=f.target AND b.target=f.owner) AS accepted
   FROM friends f WHERE f.owner=? ORDER BY accepted DESC,id LIMIT 100`)
 const friendCount=db.prepare('SELECT count(*) AS n FROM friends WHERE owner=?')
 const banned=db.prepare('SELECT 1 FROM blocks WHERE owner=? AND target=?')
 return {
   ...review,
   identify(pub,proof,nonce){
     if(typeof pub!=='string'||!/^[0-9a-f]{130}$/.test(pub)||!pub.startsWith('04')||
        typeof proof!=='string'||!/^[0-9a-f]{128}$/.test(proof))throw Error('Invalid profile proof')
     const raw=Buffer.from(pub,'hex')
     let ok=false
     try{
       const key=createPublicKey({format:'jwk',key:{kty:'EC',crv:'P-256',x:raw.subarray(1,33).toString('base64url'),y:raw.subarray(33).toString('base64url')}})
       ok=verify('sha256',Buffer.from(nonce),{key,dsaEncoding:'ieee-p1363'},Buffer.from(proof,'hex'))
     }catch{}
     if(!ok)throw Error('Invalid profile proof')
     db.prepare('INSERT OR IGNORE INTO players(pub) VALUES(?)').run(pub)
     const id=db.prepare('SELECT id FROM players WHERE pub=?').get(pub).id
     if(review.suspended(id))throw Error('Profile suspended')
     return id
   },
   profile(id){return {self:one.get(id),top:rank.all(),pass:pass.view(id),friends:friendList.all(id).map(row=>({...row}))}},
   equip:pass.equip,
   outfit:pass.outfit,
   blocked:(a,b)=>!!(a&&b&&(banned.get(a,b)||banned.get(b,a))),
   friend(a,b){
     if(a===b||!a||!b||banned.get(a,b)||banned.get(b,a))throw Error('Friend unavailable')
     if(!hasFriend.get(a,b)&&friendCount.get(a).n>=100)throw Error('Friend list full')
     addFriend.run(a,b)
   },
   friendship(a,b){
     const mine=!!hasFriend.get(a,b),theirs=!!hasFriend.get(b,a)
     return {friend:mine&&theirs,ask:theirs&&!mine}
   },
   unfriend:(a,b)=>removeFriend.run(a,b,b,a),
   block(a,b){
     db.exec('BEGIN IMMEDIATE')
     try{
       db.prepare('INSERT OR IGNORE INTO blocks VALUES(?,?)').run(a,b)
       removeFriend.run(a,b,b,a);db.exec('COMMIT')
     }catch(e){db.exec('ROLLBACK');throw e}
   },
   start(room){
     const teams=new Set()
     const signed=new Map()
     for(const p of room.members.values())if(p.account){
       teams.add(p.team);signed.set(p.id,p.account)
     }
     return teams.size>=2?{id:randomBytes(16).toString('hex'),signed}:null
   },
   finish(room){
     const game=room.ranked,s=room.game.state
     if(!game||s.winner===null)return
     // A crashed district worker is not a draw or a completed ranked match.
     if(s.failed===true){room.ranked=null;return}
     const finishedAt=clock()
     db.exec('BEGIN IMMEDIATE')
     try{
       for(const q of s.players){
         const id=game.signed.get(q.id)
         if(!id||q.bot||room.members.get(q.id)?.account!==id)continue
         if(!credit.run(game.id,id).changes)continue
         const win=Number(s.winner===q.team)
         const xp=20+10*q.kills+40*win
         increment.run(win,q.kills,xp,id)
         pass.award(id,q.kills,win,xp,finishedAt)
       }
       db.exec('COMMIT')
       room.ranked=null
     }catch(error){db.exec('ROLLBACK');throw error}
   },
   close:()=>db.close()
 }
}
