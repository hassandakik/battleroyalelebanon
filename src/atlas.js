import strip from './corridor.json' with {type:'json'}
import {places,plan,geographic} from './geo.js'
import {connected,known,placeOf,towns} from './region.js'
import data from './lebanon.json' with {type:'json'}
import {mapCanvas} from './land.js'
const $=id=>document.getElementById(id)
const params=new URLSearchParams(location.search)
// The South Lebanon page opens the connected map, Sidon first.
const south=!!document.getElementById('region')
const asked=params.has('area')?Number(params.get('area')):NaN
export const area=south?known(asked)&&asked>=connected?asked:connected:known(asked)?asked:-1
export const label=area<0?'Enter training  →':'Explore '+(area<connected?placeOf(area).name:'South Lebanon')+'  →'
// Address of another area. The connected map has its own page.
export function address(i){
  const url=new URL(location.href)
  if(i>=connected&&!south)url.pathname=url.pathname.replace(/[^/]*$/,'Lebanon-South.html')
  if(i<connected&&south)url.pathname=url.pathname.replace(/[^/]*$/,'Lebanon-Training.html')
  if(i<0)url.searchParams.delete('area')
  else url.searchParams.set('area',i)
  return url
}

function move(i){
  location.assign(address(i))
}
let source=null
export const provide=data=>{source=data}
export function atlas(){
  const select=$('location')
  // Sidon and Tyre keep their original numbers. Later towns are all southern.
  const groups=['South Lebanon','Beirut, coast and mountains'].map(name=>{
    const group=document.createElement('optgroup');group.label=name;return group
  })
  for(const [i,p] of places.entries())groups[i>16||i===9||i===10?0:1].append(new Option(p.name+'  ·  '+p.ar,i))
  const map=document.createElement('optgroup');map.label='South Lebanon connected map · start in'
  for(const [i,t] of towns.entries())map.append(new Option(places[t].name+'  ·  connected',connected+i))
  select.append(groups[1],groups[0],map)
  select.value=String(Math.max(0,area))
  function draw(){
    const site=plan(placeOf(+select.value))
    $('map').replaceChildren(mapCanvas(site,512,true))
    $('coords').textContent=site.place.lat.toFixed(4)+'° N   '+site.place.lon.toFixed(4)+'° E   /   '+Math.round(site.base)+' m'
  }
  select.onchange=draw
  function show(open){
    $('credit').hidden=!open&&area<0;$('atlas').hidden=!open;$('home').hidden=open
    if(open)draw()
    $('panel').scrollTop=0
    ;(open?select:$('explore')).focus()
  }
  $('explore').onclick=()=>show(true)
  $('return').onclick=()=>show(false)
  $('travel').onclick=()=>+select.value===area?show(false):move(+select.value)
  $('course').onclick=()=>move(-1)
  $('south').hidden=area>=connected;$('south').onclick=()=>move(connected)
  // The built game keeps this map in its own file.
  if(!south&&area>=connected&&import.meta.env?.PROD)location.replace(address(area))
  $('source').onclick=()=>{
    const a=document.createElement('a')
    if(source){
      const {head,heights,ways}=source
      a.download='South-Lebanon-ODbL.json'
      a.href=URL.createObjectURL(new Blob([JSON.stringify({license:'https://opendatacommons.org/licenses/odbl/1-0/',...head,
        format:'metres east and south of west, north. ways = [class, x, z, ...]. heights row by row from the north west.',heights:Array.from(heights),roads:ways})],{type:'application/json'}))
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);return
    }
    a.download='Lebanon-ODbL.json'
    const db={license:'https://opendatacommons.org/licenses/odbl/1-0/',credit:'© OpenStreetMap contributors via Geofabrik and Overture Maps. Terrain via Mapzen and USGS.',
      format:'ways = [OSM id, class, grade, east, south, ...] decimetres from lon, lat. Class 0..8 motorway trunk primary secondary tertiary residential unclassified living_street pedestrian. heights in metres NW first 19x19 at 32 m.',
      ...data,corridor:strip}
    a.href=URL.createObjectURL(new Blob([JSON.stringify(db)],{type:'application/json'}))
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
  }
  addEventListener('keydown',e=>{if(e.code==='Escape'&&!$('atlas').hidden)show(false)})
  if(area<0)return
  const place=placeOf(area)
  $('destination').textContent=area<connected?place.name:'South Lebanon · '+place.name
  $('arabic').textContent=area<connected?place.ar:'جنوب لبنان'
  $('hint').textContent='Battle 19 bots across the district, or explore freely · E opens the shop · F takes supplies · Vehicles behind you · T to ride'
  if(area>=connected)$('hint').textContent='One connected map from Sidon to Naqoura and Hasbaya at real size · Battle 39 bots over 2 km, or drive between twelve towns · Vehicles in every town · T to ride'
  if(area<2)$('hint').textContent+=' · Orange practice route to '+places[1-area].name
  $('start').classList.remove('primary')
  $('course').hidden=false;$('credit').hidden=false;$('device').hidden=true
}
export function navigation(site,sim,active,opened=()=>{}){
  const base=site.region?null:mapCanvas(site,256,true),map=$('radar'),g=map.getContext('2d')
  const route=site.route
  const other=route&&mapCanvas(plan(places[area===0?1:0]),256,true)
  const use=$('use')
  const interact=()=>{
    if(!active()||!sim.nearby())return
    if(sim.interact())opened()
    else{use.textContent='Step clear';setTimeout(()=>{previous=null},800)}
  }
  use.onclick=()=>{use.blur();interact()}
  addEventListener('keydown',e=>{if(!e.repeat&&e.code==='KeyE')interact()})
  map.hidden=false;$('address').hidden=false
  let previous
  // Radar for the connected map: 1 km across, redrawn as the player travels.
  const wide=document.createElement('canvas');wide.width=wide.height=512
  let mid=null
  function chart(x,z){
    mid={x,z}
    const c=wide.getContext('2d'),r=site.region,left=x-1024,top=z-1024
    c.setTransform(1,0,0,1,0,0)
    for(let i=0;i<64;i++)for(let j=0;j<64;j++){
      const u=left+i*32+16,v=top+j*32+16,h=r.height(u,v),s=r.height(u+32,v+32)-h
      c.fillStyle=h<.4?'#1d4a63':r.inside(u,v)?'hsl(170 22% '+Math.min(58,Math.max(10,24+h*.02+s))+'%)':'#14181c'
      c.fillRect(i*8,j*8,8,8)
    }
    c.setTransform(.25,0,0,.25,-left/4,-top/4);c.lineCap='round'
    const seen=new Set()
    for(let i=Math.floor(left/256);i<=Math.floor((left+2048)/256);i++)for(let j=Math.floor(top/256);j<=Math.floor((top+2048)/256);j++)
      for(const id of r.roadIds(i,j))if(!seen.has(id)){
        seen.add(id)
        const s=r.segment(id)
        c.strokeStyle=s.type<3?'#f9b76b':'#cdddda';c.lineWidth=s.type<3?14:s.type<5?9:5
        c.beginPath();c.moveTo(s.a.x,s.a.z);c.lineTo(s.b.x,s.b.z);c.stroke()
      }
  }
  function regional(p,yaw,zone,marks){
    const o=site.where(),x=p.x+o.x,z=p.z+o.z
    if(!mid||Math.hypot(x-mid.x,z-mid.z)>380)chart(x,z)
    const {mx,mz,north,west}=site.region.head,town=site.nearest(p)
    const way=['E','SE','S','SW','W','NW','N','NE'][(Math.round(Math.atan2(town.dz,town.dx)/(Math.PI/4))+8)%8]
    const address=(town.d<300?town.place.name:town.place.name+' '+(town.d/1000).toFixed(1)+' km '+way)+' · '+(north-z/mz).toFixed(4)+' / '+(west+x/mx).toFixed(4)
    if($('address').textContent!==address)$('address').textContent=address
    g.clearRect(0,0,256,256);g.drawImage(wide,(mid.x-x)/4-128,(mid.z-z)/4-128)
    const at=(c,edge)=>{
      let u=(c.x-p.x)/4,v=(c.z-p.z)/4
      const d=Math.hypot(u,v)
      if(edge&&d>112){u*=112/d;v*=112/d}
      return [128+u,128+v]
    }
    if(zone){
      const ring=(c,color,width)=>{g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.arc(...at(c),Math.max(1,c.r/4),0,7);g.stroke()}
      ring(zone,'#35d3ff',6);if(zone.to){ring(zone.to,'#ffffff',3);g.fillStyle='#fff';g.beginPath();g.arc(...at(zone.to,true),5,0,7);g.fill()}
    }
    for(const m of marks){g.fillStyle=m.color;g.strokeStyle='#06212b';g.lineWidth=3;g.beginPath();g.arc(...at(m,true),m.r||7,0,7);g.fill();g.stroke()}
    g.save();g.translate(128,128);g.rotate(-yaw);g.fillStyle='#ff7835';g.strokeStyle='#fff';g.lineWidth=3;g.beginPath()
    g.moveTo(0,-15);g.lineTo(10,12);g.lineTo(0,7);g.lineTo(-10,12);g.closePath();g.fill();g.stroke();g.restore()
  }
  return (p,yaw,zone,marks=[],watching=false)=>{
    const d=!watching&&sim.nearby(),state=d?(d.open?'Close':'Open'):''
    if(state!==previous||use.textContent==='Step clear'&&!d){
      use.hidden=!state;use.textContent=state+' · E';previous=state
    }
    if(site.region)return regional(p,yaw,zone,marks)
    const [lat,lon]=geographic(site.place,p.x+site.origin.x,p.z+site.origin.z)
    const west=route&&p.x-route.ox<-strip.width+256
    const region=route?(west?'Hamra':p.x-route.ox< -256?'Beirut': 'Downtown'):site.place.name
    const address=region+' · '+lat.toFixed(4)+' / '+lon.toFixed(4)
    if($('address').textContent!==address)$('address').textContent=address
    g.save()
    if(route){
      const x=route.ox-p.x,z=route.oz-p.z
      g.fillStyle='#172e32';g.fillRect(0,0,256,256)
      g.translate(x/2,z/2)
      g.drawImage(area===0?base:other,0,0)
      g.drawImage(area===0?other:base,-strip.width/2,strip.dz/2)
      g.translate(-strip.width/2+256,strip.dz/2)
      g.transform(1,-strip.dz/(strip.width-512),0,1,0,0)
      g.drawImage(route.map,0,0,(strip.width-512)/2,256)
    }else g.drawImage(base,0,0)
    g.restore()
    if(zone){
      const ring=(c,color,width)=>{
        g.strokeStyle=color;g.lineWidth=width;g.beginPath()
        g.arc(128+(c.x-(route?p.x:0))/2,128+(c.z-(route?p.z:0))/2,Math.max(1,c.r/2),0,Math.PI*2);g.stroke()
      }
      ring(zone,'#35d3ff',6);if(zone.to)ring(zone.to,'#ffffff',3)
    }
    for(const m of marks){
      g.fillStyle=m.color;g.strokeStyle='#06212b';g.lineWidth=3;g.beginPath()
      g.arc(128+(m.x-(route?p.x:0))/2,128+(m.z-(route?p.z:0))/2,m.r||7,0,Math.PI*2);g.fill();g.stroke()
    }
    g.save();g.translate(128+(route?0:p.x/2),128+(route?0:p.z/2));g.rotate(-yaw)
    g.fillStyle='#ff7835';g.strokeStyle='#fff';g.lineWidth=3;g.beginPath()
    g.moveTo(0,-15);g.lineTo(10,12);g.lineTo(0,7);g.lineTo(-10,12);g.closePath();g.fill();g.stroke();g.restore()
  }
}
