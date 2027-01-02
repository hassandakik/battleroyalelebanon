// What a browser adds to a district match for Free for all and Team
// deathmatch: the clock, the points and the place on the HUD, the scoreboard,
// the result with its final table, and a light shell around whoever is still
// protected. It reads `state.bout`, which the rules write offline and a room
// snapshot restores online, and decides nothing.
import * as T from 'three/webgpu'
import {modes,table,sides} from './skirmish.js'
const $=id=>document.getElementById(id)
const clock=ticks=>{const s=Math.max(0,Math.ceil(ticks/20));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
const points=n=>n+(n===1?' pt':' pts')
// The table as text: everybody by points, or both sides with their members.
// `self` is marked. Columns: place, name, points, times out and damage dealt.
export function board(state,self,place,final=false){
 const P=state.bout,{players}=state,list=table(P,players),title=modes[P.mode].title.toUpperCase()
 const head=title+' · '+place+' · '+(final?'final':P.phase==='ready'?'starting':P.phase==='extra'?'extra time '+clock(P.clock):clock(P.clock)+' left')
 const row=(n,i)=>{
   const p=players[n]
   return (p===self?'▸':' ')+String(i+1).padStart(2)+'  '+(p.id+(p.hp>0||final?'':' ✕')).padEnd(13).slice(0,13)+String(P.points[n]).padStart(4)+String(p.deaths||0).padStart(5)+String(p.dealt||0).padStart(6)
 }
 const columns='  #  Player        Pts  Out   Dmg'
 if(!P.team)return [head,columns,...list.map(row)].join('\n')
 const {score,first}=sides(P,players),rows=[head,columns]
 for(const team of [first,1-first]){
   rows.push((team===self.team?'▸ Your side':'  Other side').padEnd(18)+String(score[team]).padStart(4))
   rows.push(...list.filter(n=>players[n].team===team).map(row))
 }
 return rows.join('\n')
}
export function skirmishView({root,state,me,mine,input,link,place}){
 const own=new T.Group();root.add(own)
 const P=()=>state.bout
 // A pale shell around each protected player in view. Four are enough.
 const shell=new T.SphereGeometry(1,16,10),glow=new T.MeshBasicMaterial({color:0x8fe9ff,transparent:true,opacity:.2,depthWrite:false})
 const shells=Array.from({length:4},()=>{const m=new T.Mesh(shell,glow);m.visible=false;m.scale.set(.75,1.05,.75);own.add(m);return m})
 $('opening').classList.add('rounds');$('scores').classList.add('compact')
 const banner=text=>{const el=$('opening');if(text&&el.textContent!==text)el.textContent=text;el.classList.toggle('on',!!text)}
 let frames=0,standing,extraAt=-1
 const waiting=self=>self.hp<=0&&P().back[self.n]>state.t?Math.ceil((P().back[self.n]-state.t)/20):0
 const foe=self=>state.players[P().by?P().by[self.n]:P().watch]
 return {
   // The announcer calls this mode's start, last minute and end.
   timed:true,
   // While waiting to come back, the camera stays with whoever made the elimination.
   watch(self){const q=foe(self);return q&&q!==self&&q.hp>0&&!q.hidden?q:null},
   // Cases that can be taken from, on the radar.
   marks:()=>state.loot.map(c=>({x:c.x,z:c.z,color:'#ffe14d',r:4})),
   draw(camera,self){
     const p=P(),t=state.t
     frames++
     // A room put this player at a spawn point: face the middle of the area, as offline.
     const up=self.hp>0
     if(link&&up&&!standing)input.face(Math.atan2(self.x-state.zone.x,self.z-state.zone.z))
     standing=up
     let n=0
     for(const q of state.players){
       if(n===shells.length)break
       if(q===self||!q.shown||q.hp<=0||!(p.guard[q.n]>t))continue
       const at=q.view||q
       shells[n].position.set(at.x,at.y+1,at.z);shells[n++].visible=true
     }
     for(;n<shells.length;n++)shells[n].visible=false
     if(p.phase==='extra'&&extraAt<0)extraAt=frames
     if(state.winner!==null)banner('')
     else if(p.phase==='ready')banner(modes[p.mode].title+'\n'+(p.team?'Two sides · most points wins':'Every player alone · most points wins'))
     else if(p.phase==='extra'&&frames-extraAt<200)banner('Level on points\nThe next point wins')
     else banner('')
   },
   // The two lines over the squad's health: the clock, your points and place, and the leader.
   status(mate,self){
     const p=P(),t=state.t,{players}=state,list=table(p,players),rank=list.indexOf(self.n)+1,got=p.points[self.n]
     const time=p.phase==='ready'?'Starts in '+Math.max(1,Math.ceil(p.clock/20)):(p.phase==='extra'?'Extra ':'')+clock(p.clock)
     if(link&&$('roomError').dataset.offline)return 'Reconnecting…\n'+time
     let top,line
     if(p.team){
       const {score}=sides(p,players)
       top=time+' · '+score[self.team]+' – '+score[1-self.team]+(score[self.team]===score[1-self.team]?' level':score[self.team]>score[1-self.team]?' ahead':' behind')
       line='You '+points(got)+' · #'+rank+' of '+players.length
     }else{
       const lead=players[list[0]],next=players[list[1]]
       top=time+' · '+points(got)+' · #'+rank+' of '+players.length
       line=lead!==self?'Leader '+lead.id+' '+p.points[lead.n]:next?'You lead · '+next.id+' '+p.points[next.n]:'You lead'
     }
     const wait=waiting(self),by=foe(self),safe=self.hp>0&&p.guard[self.n]>t?Math.ceil((p.guard[self.n]-t)/20):0
     if(wait)line='Back in '+wait+' s'+(by&&by!==self?' · by '+by.id:'')
     else if(safe)line='Protected '+safe+' s · firing ends it'
     else if(!mate&&this.outside(self))line='Outside the area · turn back'
     else if(p.phase==='extra')line='Next point wins'
     return top+'\n'+line
   },
   outside:at=>(P().phase==='live'||P().phase==='extra')&&Math.hypot(at.x-state.zone.x,at.z-state.zone.z)>state.zone.r,
   scores:self=>board(state,self,place),
   // The end: where this player finished, and the final table.
   result(self){
     if(state.winner===null)return null
     const p=P(),{players}=state,won=state.winner===self.team,list=table(p,players),rank=p.team?won?1:2:state.places[self.team]||list.indexOf(self.n)+1
     const {score}=p.team?sides(p,players):{},got=points(p.points[self.n]),top=players[list[0]]
     const title=won?'Victory':p.team?'Defeat':'Finished #'+rank+' of '+players.length
     const text=modes[p.mode].title+' in '+place+' · '+(p.team?score[self.team]+' – '+score[1-self.team]+' · you '+got:got+(won?'':' · '+top.id+' won with '+p.points[top.n]))
     // The district record counts places in a battle royale only.
     return {won,place:0,kills:self.kills,title,text,table:title+' · '+(p.team?score[self.team]+' – '+score[1-self.team]:got)+'\n'+board(state,self,place,true)}
   },
   close(){
     banner('');$('opening').classList.remove('rounds');$('scores').classList.remove('compact')
     root.remove(own);shell.dispose();glow.dispose()
   }
 }
}
