// Ranked play. One rating per profile and season, moved only by the result
// of a battle royale match this room server ran itself. The rule, in words:
// a squad's finishing place is turned into a score from 0 (first out) to 1
// (last standing), and that score is compared with what the squad's average
// rating promised against the average rating of the other squads. Nine
// tenths of the score is placement; up to five eliminations make up the rest.
// New profiles move fast and settle as they play.
import {randomBytes} from 'node:crypto'
import {dayMs,seasonDays,epoch} from './pass.js'
export const RATING_START=1000
// Every bot counts as an opponent of this rating, whatever its difficulty.
export const BOT_RATING=900
// A match is rated only when this many squads each hold a signed-in person.
export const RATED_MIN_SQUADS=3
// The most a single match can move a rating, for a new and a settled profile.
export const K_START=40,K_MIN=16,K_STEP=1
// Eliminations: a tenth of the score, and no more than five count.
export const KILL_SHARE=.1,KILL_CAP=5
export const LEADERS=20
// Ranked rooms always use Regular bots, so nobody picks an easier field.
export const LADDER_SKILL=1
export const tiers=[[0,'Shore'],[900,'Foothill'],[1050,'Ridge'],[1200,'Highland'],[1350,'Summit'],[1500,'Qurnat']]
export const tier=(rating,games=1)=>games>0?tiers.findLast(([from])=>rating>=from)[1]:'Unplaced'
export const factor=games=>Math.max(K_MIN,K_START-K_STEP*Math.max(0,games))
// The share of the result a squad of rating own is expected to take from field.
export const expected=(own,field)=>1/(1+10**((field-own)/400))
// place 1 is the last squad standing; squads counts every squad that started.
export function score(place,squads,kills=0){
 const last=Math.max(2,squads),at=Math.min(last,Math.max(1,place))
 return (1-KILL_SHARE)*(last-at)/(last-1)+KILL_SHARE*Math.min(KILL_CAP,Math.max(0,kills))/KILL_CAP
}
export const change=({games,own,field,place,squads,kills})=>Math.round(factor(games)*(score(place,squads,kills)-expected(own,field)))||0
// averages: the mean rating of each squad that holds a person. Every other
// squad is made of bots.
export function fieldOf(team,averages,squads){
 let sum=0,known=0
 for(const [other,average] of averages)if(other!==team){sum+=average;known++}
 const others=Math.max(1,squads-1)
 return (sum+Math.max(0,others-known)*BOT_RATING)/others
}
const seasonAt=time=>Math.max(0,Math.floor((Math.floor(time/dayMs)-epoch)/seasonDays))
const name=id=>'Cedar '+id
export function ratings(db,clock){
 // New tables only: a ledger written before ranked play opens unchanged, and
 // an older server can still read one that has them.
 db.exec(`
   CREATE TABLE IF NOT EXISTS ratings(
     player INTEGER NOT NULL REFERENCES players(id), season INTEGER NOT NULL,
     rating INTEGER NOT NULL, games INTEGER NOT NULL DEFAULT 0, last INTEGER NOT NULL DEFAULT 0,
     peak INTEGER NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(player,season));
   CREATE INDEX IF NOT EXISTS ratings_order ON ratings(season,rating DESC,games DESC,player);
   CREATE TABLE IF NOT EXISTS rated_results(
     game TEXT NOT NULL, player INTEGER NOT NULL REFERENCES players(id), season INTEGER NOT NULL,
     place INTEGER NOT NULL, squads INTEGER NOT NULL, kills INTEGER NOT NULL, change INTEGER NOT NULL,
     at INTEGER NOT NULL, PRIMARY KEY(game,player));
   CREATE INDEX IF NOT EXISTS rated_results_date ON rated_results(at);
 `)
 const row=db.prepare('SELECT rating,games,last,peak FROM ratings WHERE player=? AND season=?')
 const earlier=db.prepare('SELECT rating FROM ratings WHERE player=? AND season<? ORDER BY season DESC LIMIT 1')
 const write=db.prepare('INSERT OR REPLACE INTO ratings(player,season,rating,games,last,peak,updated) VALUES(?,?,?,?,?,?,?)')
 const record=db.prepare('INSERT OR IGNORE INTO rated_results VALUES(?,?,?,?,?,?,?,?)')
 const leaders=db.prepare('SELECT player,rating,games FROM ratings WHERE season=? AND games>0 ORDER BY rating DESC,games DESC,player LIMIT ?')
 const ahead=db.prepare('SELECT count(*) AS n FROM ratings WHERE season=? AND games>0 AND (rating>? OR rating=? AND (games>? OR games=? AND player<?))')
 const old=db.prepare('DELETE FROM rated_results WHERE at<=?')
 // A new season starts halfway between the last rating and the starting one.
 function standing(id,season){
   const now=row.get(id,season)
   if(now)return now
   const before=earlier.get(id,season)
   const rating=before?RATING_START+Math.round((before.rating-RATING_START)/2):RATING_START
   return {rating,games:0,last:0,peak:rating}
 }
 const ends=season=>(epoch+(season+1)*seasonDays)*dayMs
 function view(id,season=seasonAt(clock())){
   const s=standing(id,season)
   return {season,ends:ends(season),rating:s.rating,games:s.games,last:s.last,peak:s.peak,tier:tier(s.rating,s.games)}
 }
 return {
   view,
   // Decide once, when the match starts, whether it counts and against whom.
   // count is the number of people and bots in the match.
   begin(room,count){
     if(room.ladder!==true||room.public!==true||room.mode!=='District'||room.plant)return null
     const season=seasonAt(clock()),people=new Map(),squads=new Map()
     for(const p of room.members.values()){
       if(!p.account||!Number.isInteger(p.team))return null
       const s=standing(p.account,season)
       people.set(p.id,{account:p.account,team:p.team,rating:s.rating,games:s.games})
       squads.set(p.team,[...(squads.get(p.team)||[]),s.rating])
     }
     // Where a trusted proxy names each visitor's network, squads that share
     // one count once: three profiles on one connection are not three rivals.
     // Without such a proxy (a loopback or home server) nothing is known.
     const root=new Map([...squads.keys()].map(team=>[team,team])),seen=new Map()
     const find=team=>{while(root.get(team)!==team)team=root.get(team);return team}
     for(const p of room.members.values()){
       if(p.source==null)continue
       if(seen.has(p.source))root.set(find(seen.get(p.source)),find(p.team))
       else seen.set(p.source,p.team)
     }
     if(new Set([...squads.keys()].map(find)).size<RATED_MIN_SQUADS)return null
     const total=Math.ceil(count/room.size),averages=new Map()
     // Bots fill the seats a squad has left.
     for(const [team,list] of squads)averages.set(team,(list.reduce((a,b)=>a+b,0)+Math.max(0,room.size-list.length)*BOT_RATING)/Math.max(room.size,list.length))
     for(const e of people.values()){e.own=averages.get(e.team);e.field=fieldOf(e.team,averages,total)}
     return {id:randomBytes(16).toString('hex'),season,squads:total,people}
   },
   // One person's result, at most once per match. Returns what changed.
   settle(game,entry,{place,kills}){
     const at=clock()
     const spot=Math.min(game.squads,Math.max(1,Math.floor(place)||game.squads)),hits=Math.max(0,Math.floor(kills)||0)
     const delta=change({games:entry.games,own:entry.own,field:entry.field,place:spot,squads:game.squads,kills:hits})
     db.exec('BEGIN IMMEDIATE')
     try{
       if(!record.run(game.id,entry.account,game.season,spot,game.squads,hits,delta,at).changes){db.exec('COMMIT');return null}
       const now=standing(entry.account,game.season),rating=Math.max(0,now.rating+delta)
       write.run(entry.account,game.season,rating,now.games+1,delta,Math.max(now.peak,rating),at)
       db.exec('COMMIT')
       return {change:delta,rating,tier:tier(rating),place:spot,squads:game.squads}
     }catch(error){db.exec('ROLLBACK');throw error}
   },
   // The top of this season and the asker's own place. Display names only.
   // cached lets the caller reuse rows it was given a moment ago.
   leaderboard(id=null,cached=null){
     const season=seasonAt(clock())
     const top=cached||leaders.all(season,LEADERS).map((r,i)=>({place:i+1,name:name(r.player),rating:r.rating,tier:tier(r.rating,r.games),games:r.games}))
     let self=null
     if(id){
       const s=view(id,season)
       self={name:name(id),rating:s.rating,tier:s.tier,games:s.games,last:s.last,place:s.games?ahead.get(season,s.rating,s.rating,s.games,s.games,id).n+1:null}
     }
     return {season,ends:ends(season),top,self,rule:{squads:RATED_MIN_SQUADS,bots:BOT_RATING,start:RATING_START}}
   },
   // Match records are only needed to settle once; ratings themselves stay.
   prune(){old.run(clock()-90*dayMs)}
 }
}
