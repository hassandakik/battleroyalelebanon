import {walls,sites} from './round.js'

// The overhead camera and map share +Z down. A player's forward vector
// is (sin(yaw), cos(yaw)), so turn the south-facing marker by -yaw.
export function mapPainter(canvas){
 const g=canvas.getContext('2d')
 const scale=canvas.width/140*3.6
 let lastState,lastTick,lastPing,lastPlayer,background
 const outline='#041521'
 // The roof bounds, grid and cover never move. Bake them on the first draw.
 function bake(){
   const layer=document.createElement('canvas')
   layer.width=canvas.width;layer.height=canvas.height
   const base=layer.getContext('2d')
   base.translate(layer.width/2,layer.height/2);base.scale(scale,scale)
   base.fillStyle='#102738';base.fillRect(-18,-22,36,44)
   base.lineWidth=.18;base.strokeStyle='#244152'
   base.beginPath()
   for(let i=-16;i<=16;i+=8){
     base.moveTo(i,-22);base.lineTo(i,22)
     base.moveTo(-18,i);base.lineTo(18,i)
   }
   base.stroke()
   base.fillStyle='#8295a3'
   for(const [x,z,w,d] of walls)base.fillRect(x-w,z-d,w*2,d*2)
   return layer
 }
 function dot(p,color,size){
   g.beginPath();g.arc(p.x,p.z,size,0,2*Math.PI)
   g.fillStyle=color;g.fill();g.stroke()
 }
 return (state,me,ping)=>{
   // The offline state mutates in place, network snapshots are replaced.
   if(state===lastState&&state.t===lastTick&&ping===lastPing&&lastPlayer===me)return
   lastState=state;lastTick=state.t;lastPing=ping;lastPlayer=me
   g.clearRect(0,0,canvas.width,canvas.height)
   g.drawImage(background??=bake(),0,0)
   g.save();g.translate(canvas.width/2,canvas.height/2);g.scale(scale,scale)
   if(state.mode==='Royale'){
     const r=state.radius
     g.save()
     g.beginPath();g.rect(-18,-22,36,44);g.clip()
     g.beginPath();g.rect(-18,-22,36,44);g.moveTo(r,0);g.arc(0,0,r,0,2*Math.PI)
     g.fillStyle='rgba(255,69,44,.34)';g.fill('evenodd')
     g.beginPath();g.arc(0,0,r,0,2*Math.PI)
     g.strokeStyle='#56ddff';g.lineWidth=.55;g.stroke()
     const distance=Math.hypot(me.x,me.z)
     if(me.hp&&distance>r){
       const to=Math.max(0,r-1)/distance
       g.setLineDash([.85,.6]);g.strokeStyle='#fff5bc'
       g.beginPath();g.moveTo(me.x,me.z);g.lineTo(me.x*to,me.z*to);g.stroke()
     }
     g.restore()
   }
   if(state.objective){
     const {x,z,radius}=state.objective
     g.beginPath();g.arc(x,z,radius,0,2*Math.PI);g.lineWidth=.5;g.strokeStyle='#f2bf65';g.stroke()
   }
   const sabotage=state.sabotage
   if(sabotage){
     // Both sites stay marked. The square is the charge, red once planted.
     const c=sabotage.charge
     g.lineWidth=.5;g.font='700 4px Arial';g.textAlign='center';g.textBaseline='middle'
     for(const [i,q] of sites.entries()){
       g.strokeStyle=g.fillStyle=c.site===i&&state.t%10<5?'#ff5a3c':'#f2bf65'
       g.beginPath();g.arc(q.x,q.z,q.radius,0,2*Math.PI);g.stroke()
       g.fillText('AB'[i],q.x,q.z-4.8)
     }
     g.strokeStyle=c.planted?'#ff5a3c':'#ffd34d'
     g.strokeRect(c.x-1.5,c.z-1.5,3,3)
   }
   g.strokeStyle=outline;g.lineWidth=.26
   for(const p of state.players){
     if(!p.hp||p===me)continue
     if(p.team!==me.team){dot(p,'#ff805d',.82);continue}
     g.beginPath();g.moveTo(p.x,p.z-1.3);g.lineTo(p.x+1.3,p.z)
     g.lineTo(p.x,p.z+1.3);g.lineTo(p.x-1.3,p.z);g.closePath()
     g.fillStyle='#43ffda';g.fill();g.stroke()
   }
   if(ping){
     g.beginPath();g.arc(ping.x,ping.z,2.4+.35*Math.sin(state.t*.4),0,2*Math.PI)
     g.lineWidth=.64;g.strokeStyle='#ffdb61';g.stroke()
   }
   if(me.hp){
     g.translate(me.x,me.z);g.rotate(-me.yaw)
     g.beginPath();g.moveTo(0,2.25);g.lineTo(1.54,-1.56)
     g.lineTo(0,-.95);g.lineTo(-1.54,-1.56);g.closePath()
     g.lineWidth=.4;g.strokeStyle=outline;g.fillStyle='#fff';g.fill();g.stroke()
   }
   g.restore()
 }
}
