// What a browser adds to a district match for Sabotage 3D: the sites and the
// charge in the world, the round on the HUD, the scoreboard, the result and
// whether Use is held. It reads `state.plant`, which the rules write offline
// and a room snapshot restores online, and decides nothing.
import * as T from 'three/webgpu'
import {rules,title,usable,leash,purse} from './sabotage3d.js'
import {gamepad,shortcut} from './input.js'
import {covers} from './indoors.js'
import {goods} from './loadout.js'
import {guns} from './arsenal.js'
const $=id=>document.getElementById(id)
const amber=0xffc857,gold=0xffd34d,red=0xff5a3c
const why={eliminated:['Rivals eliminated','Team eliminated'],detonated:['Charge detonated','Charge detonated'],defused:['Charge defused','Charge defused'],time:['Time ran out','Time ran out']}
const clock=ticks=>{const s=Math.max(0,Math.ceil(ticks/20));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
export function sabotageView({root,state,me,mine,input,notify,link,place}){
 const own=new T.Group();root.add(own)
 const flatMaterial=(color,opacity,extra={})=>new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,side:T.DoubleSide,...extra})
 function letter(text){
   const cv=document.createElement('canvas');cv.width=cv.height=64
   const g=cv.getContext('2d')
   g.fillStyle='#06212bcc';g.beginPath();g.arc(32,32,30,0,Math.PI*2);g.fill()
   g.font='700 46px Arial';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#ffe2a8';g.fillText(text,32,35)
   const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({map:new T.CanvasTexture(cv),transparent:true,depthWrite:false,depthTest:false}))
   mesh.renderOrder=6;own.add(mesh);return mesh
 }
 // Each site: a ring on the ground, a beam that shows over the roofs and a
 // letter that is read through walls.
 let sites=null
 function build(P){
   sites=P.sites.map((s,i)=>{
     const ring=new T.Mesh(new T.RingGeometry(Math.max(.2,s.r-.22),s.r,40).rotateX(-Math.PI/2),flatMaterial(amber,.9))
     ring.position.set(s.x,s.y+.07,s.z)
     const beam=new T.Mesh(new T.CylinderGeometry(.3,.3,36,10,1,true),flatMaterial(amber,.2))
     beam.position.set(s.x,s.y+18,s.z)
     own.add(ring,beam)
     return {ring,beam,sign:letter('AB'[i]),s}
   })
 }
 const zoneRing=new T.Mesh(new T.RingGeometry(rules.spawn-.18,rules.spawn,48).rotateX(-Math.PI/2),flatMaterial(0x4dff88,.7))
 const pack=new T.Mesh(new T.BoxGeometry(.5,.26,.34),new T.MeshStandardMaterial({color:0x2a3138,roughness:.8}))
 const lamp=new T.Mesh(new T.SphereGeometry(.07,10,8),new T.MeshBasicMaterial({color:red}))
 lamp.position.set(.12,.17,0);pack.add(lamp)
 const pin=new T.Mesh(new T.ConeGeometry(.2,.42,4).rotateX(Math.PI),new T.MeshBasicMaterial({color:gold,depthTest:false,transparent:true}))
 pin.renderOrder=6
 own.add(zoneRing,pack,pin)
 // Use is F, the Loot button or the controller's Take button, while it is held.
 const button=document.querySelector('#footActions [data-do="take"]'),label=button.textContent
 const wares=$('shopList').lastElementChild,shopLabel=$('shop').querySelector('.packLabel'),shopText=shopLabel.textContent
 wares.hidden=true;shopLabel.textContent='Buy time · your end only'
 // Nor are the self-revive kit, the scan and the called crate sold here.
 const barred=[...$('shopList').querySelectorAll('[data-roundless]')]
 for(const b of barred)b.hidden=true
 $('opening').classList.add('rounds')
 // Weapons come first in the list while the clock runs.
 const shelf=[...$('shopList').children].filter(el=>el.dataset.arms!==undefined||guns[goods[el.dataset.ware]?.[0]])
 for(const b of shelf)b.style.order=-1
 const fingers=new Set()
 let key=false
 const down=e=>{if(e.code==='KeyF'&&!shortcut(e))key=true},up=e=>{if(e.code==='KeyF')key=false}
 const press=e=>fingers.add(e.pointerId),lift=e=>fingers.delete(e.pointerId),idle=()=>{key=false;fingers.clear()}
 addEventListener('keydown',down);addEventListener('keyup',up);addEventListener('blur',idle)
 addEventListener('pointerup',lift);addEventListener('pointercancel',lift)
 button.addEventListener('pointerdown',press)
 const held=()=>key||fingers.size>0||!!gamepad()?.buttons[5]?.pressed
 const P=()=>state.plant
 const mobile=()=>!$('mobile').hidden
 const role=self=>self.team===P().attackers
 const alive=team=>state.players.reduce((n,p)=>n+(p.team===team&&p.hp>0),0)
 const money=p=>P().cash?Math.max(0,P().cash[p.n]??0):purse(p)
 let seen={round:0,phase:'',carrier:undefined,planted:false},bannerUntil=0,frames=0,busyUntil=0
 // The words stay while the banner fades.
 const banner=text=>{const el=$('opening');if(text&&el.textContent!==text)el.textContent=text;el.classList.toggle('on',!!text)}
 // News from one state to the next, whoever worked it out.
 function follow(self){
   const p=P(),c=p.charge,attack=role(self)
   if(p.round!==seen.round||p.phase==='buy'&&seen.phase!=='buy'){
     bannerUntil=frames+210
     // A room put this player at their end. Face the ground between the sites.
     if(link&&self.hp>0){const home=p.spawns[attack?0:1];input.face(Math.atan2(home.x-state.zone.x,home.z-state.zone.z))}
   }
   if(p.phase==='planted'&&!seen.planted)notify('Charge planted at '+'AB'[c.site]+' · '+Math.round(rules.fuse/20)+' s')
   else if(attack&&!c.planted&&(p.phase==='live'||p.phase==='buy')&&c.carrier!==seen.carrier){
     if(c.carrier===mine)notify('You carry the charge · plant it at A or B')
     else if(c.carrier)notify(c.carrier+' carries the charge'+(p.want>=0&&p.phase==='live'?' · site '+'AB'[p.want]:''))
     else if(seen.carrier!==undefined)notify('The charge is down · walk over it')
   }
   seen={round:p.round,phase:p.phase,carrier:c.carrier,planted:c.planted}
 }
 return {
   // Keep the player at their end during buy time (a room does the same), and say whether Use is held.
   hold(ok,sim){
     const self=me()
     if(link&&self?.hp>0){
       const q=sim.position(),at=leash(P(),self,q)
       if(at)sim.teleport({x:at.x,y:q.y,z:at.z})
     }
     return ok&&held()
   },
   // Use is planting or defusing, or just did: it is not asking for a supply case.
   busy:()=>frames<busyUntil,
   marks(){
     const p=P(),c=p.charge,blink=state.t%10<5
     const list=p.sites.map((s,i)=>({x:s.x,z:s.z,color:c.planted&&c.site===i&&blink?'#ff5a3c':'#ffc857',r:9,text:'AB'[i]}))
     if(!c.hidden&&!c.planted&&c.carrier!==mine)list.push({x:c.x,z:c.z,color:'#ffe14d',r:5})
     return list
   },
   draw(camera,self){
     const p=P(),c=p.charge
     frames++
     if(!sites)build(p)
     follow(self)
     for(const [i,{ring,beam,sign,s}] of sites.entries()){
       const hot=c.planted&&c.site===i&&state.t%(p.clock<200?4:10)<2,d=Math.hypot(camera.position.x-s.x,camera.position.z-s.z)
       ring.material.color.setHex(hot?red:amber);beam.material.color.setHex(hot?red:amber)
       // Small and faint from inside the site, large from across the district.
       sign.position.set(s.x,s.y+(!covers(s)?4.2:d<12&&camera.position.y<s.y+3?2.5:9.5),s.z);sign.quaternion.copy(camera.quaternion);sign.scale.setScalar(.45+d*.04)
       sign.material.opacity=Math.min(1,Math.max(.35,d/14))
     }
     const home=p.spawns[role(self)?0:1]
     zoneRing.visible=p.phase==='buy'
     if(zoneRing.visible)zoneRing.position.set(home.x,(self.view?.y??self.y)+.08,home.z)
     const carrier=c.carrier&&c.carrier!==mine&&state.players.find(q=>q.id===c.carrier),lies=!c.hidden&&!c.carrier
     pack.visible=lies
     if(lies){pack.position.set(c.x,c.y+.13,c.z);lamp.visible=!c.planted||state.t%(p.clock<200?4:10)<2}
     const at=carrier?carrier.view||carrier:lies?c:null
     pin.visible=!!at&&(p.phase==='live'||p.phase==='planted'||p.phase==='buy')
     if(pin.visible){
       const d=Math.hypot(camera.position.x-at.x,camera.position.z-at.z)
       pin.position.set(at.x,at.y+(carrier?2.75:1.1)+d*.012,at.z);pin.scale.setScalar(1+d*.05);pin.rotation.y=frames*.05
       pin.material.color.setHex(c.planted?red:gold)
     }
     // The banner: the round that begins, then the round that ended.
     const ours=p.score[self.team],theirs=p.score[1-self.team],attack=role(self)
     if(state.winner!==null)banner('')
     else if(p.phase==='over'&&p.last)banner((p.last.team===self.team?'Round won':'Round lost')+'\n'+why[p.last.how][+(p.last.team!==self.team)]+' · '+ours+' – '+theirs)
     else if(p.phase==='buy'&&frames<bannerUntil)banner('Round '+p.round+' · '+(attack?'Attack':'Defend')+'\n'+(p.round===rules.swap+1?'Sides swapped · ':'')+(attack?'Plant the charge at A or B':'Keep the charge from A and B'))
     else banner('')
     // What Use would do here, and how far along it is.
     const can=self.hp>0?usable(p,self):'',word=can==='plant'?'Plant':can==='defuse'?'Defuse':p.phase==='buy'?'Buy':label
     if(button.textContent!==word)button.textContent=word
     if(can||p.by===mine)busyUntil=frames+60
     const by=p.by&&state.players.find(q=>q.id===p.by),share=Math.min(99,Math.round(100*p.progress/(c.planted?rules.defuse:rules.plant)))
     if(by&&by.team===self.team&&p.progress>0)notify((by.id===mine?c.planted?'Defusing':'Planting':by.id+(c.planted?' is defusing':' is planting'))+' · '+share+'%')
     else if(can)notify((mobile()?'Hold '+word:'Hold F')+' · '+(can==='plant'?'plant the charge':'defuse the charge'))
   },
   // The two lines over the squad's health.
   status(mate,self){
     const p=P(),c=p.charge,attack=role(self),ours=alive(self.team),theirs=alive(1-self.team)
     const top=link&&$('roomError').dataset.offline?'Reconnecting…':(attack?'Attack':'Defend')+' · '+p.score[self.team]+' – '+p.score[1-self.team]+' · Round '+p.round
     const charge=c.planted?'Charge at '+'AB'[c.site]:!attack?'Hold A and B':c.carrier===mine?'You carry the charge':c.carrier?c.carrier+' carries':'Charge is down'
     const line=p.phase==='buy'?'Buy '+clock(p.clock)+' · $'+money(self):p.phase==='over'?(p.last.team===self.team?'Round won':'Round lost')+' · $'+money(self):
       (p.phase==='planted'?'Fuse ':'')+clock(p.clock)+' · '+ours+' v '+theirs+' · '+charge
     return top+'\n'+(mate?'Watching '+mate.id+' · ':'')+line
   },
   outside:at=>(P().phase==='live'||P().phase==='planted')&&Math.hypot(at.x-state.zone.x,at.z-state.zone.z)>state.zone.r,
   // Both teams with eliminations, and what one's own team has to spend.
   scores(self){
     const p=P(),rows=[title.toUpperCase()+' · Round '+p.round+' · first to '+rules.wins]
     for(const team of [self.team,1-self.team]){
       const mineTeam=team===self.team
       rows.push('',(mineTeam?'▸ Your team':'  Rivals').padEnd(14)+(team===p.attackers?'Attack':'Defend').padEnd(9)+String(p.score[team]).padStart(2)+'   '+alive(team)+' alive')
       for(const q of state.players)if(q.team===team)rows.push('   '+q.id.slice(0,12).padEnd(13)+String(q.kills).padStart(2)+(q.kills===1?' kill ':' kills')+(mineTeam?('$'+money(q)).padStart(7):'')+(q.hp>0?'':'  ✕')+(mineTeam&&p.charge.carrier===q.id?'  ◆':''))
     }
     return rows.join('\n')
   },
   result(self){
     if(state.winner===null)return null
     const p=P(),won=state.winner===self.team,kills=self.kills+(self.kills===1?' kill':' kills')
     return {won,place:0,kills:self.kills,title:won?'Victory':'Defeat',text:title+' in '+place+' · '+p.score[self.team]+' – '+p.score[1-self.team]+' · '+kills}
   },
   close(){
     removeEventListener('keydown',down);removeEventListener('keyup',up);removeEventListener('blur',idle)
     removeEventListener('pointerup',lift);removeEventListener('pointercancel',lift)
     button.removeEventListener('pointerdown',press)
     button.textContent=label;wares.hidden=false;for(const b of barred)b.hidden=false;shopLabel.textContent=shopText;banner('');$('opening').classList.remove('rounds')
     for(const b of shelf)b.style.order=''
     root.remove(own)
     own.traverse(m=>{m.geometry?.dispose();m.material?.map?.dispose();m.material?.dispose()})
   }
 }
}
