import strip from './corridor.json' with {type:'json'}
import {places,plan,geographic} from './geo.js'
import data from './lebanon.json' with {type:'json'}
import {mapCanvas} from './land.js'
const $=id=>document.getElementById(id)
const params=new URLSearchParams(location.search)
export const area=places.findIndex((_,i)=>String(i)===params.get('area'))
export const label=area<0?'Enter training  →':'Explore '+places[area].name+'  →'

function move(i){
  const url=new URL(location.href)
  if(i<0)url.searchParams.delete('area')
  else url.searchParams.set('area',i)
  location.assign(url)
}
export function atlas(){
  const select=$('location')
  // Sidon and Tyre keep their original numbers. Later towns are all southern.
  const groups=['South Lebanon','Beirut, coast and mountains'].map(name=>{
    const group=document.createElement('optgroup');group.label=name;return group
  })
  for(const [i,p] of places.entries())groups[i>16||i===9||i===10?0:1].append(new Option(p.name+'  ·  '+p.ar,i))
  select.append(groups[1],groups[0])
  select.value=String(Math.max(0,area))
  function draw(){
    const site=plan(places[+select.value])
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
  $('source').onclick=()=>{
    const a=document.createElement('a')
    a.download='Lebanon-ODbL.json'
    const db={license:'https://opendatacommons.org/licenses/odbl/1-0/',credit:'© OpenStreetMap contributors via Geofabrik and Overture Maps. Terrain via Mapzen and USGS.',
      format:'ways = [OSM id, class, grade, east, south, ...] decimetres from lon, lat. Class 0..8 motorway trunk primary secondary tertiary residential unclassified living_street pedestrian. heights in metres NW first 19x19 at 32 m.',
      ...data,corridor:strip}
    a.href=URL.createObjectURL(new Blob([JSON.stringify(db)],{type:'application/json'}))
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
  }
  addEventListener('keydown',e=>{if(e.code==='Escape'&&!$('atlas').hidden)show(false)})
  if(area<0)return
  const place=places[area]
  $('destination').textContent=place.name
  $('arabic').textContent=place.ar
  $('hint').textContent='Battle 19 bots across the district, or explore freely · E opens the shop · F takes supplies · Vehicles behind you · T to ride'
  if(area<2)$('hint').textContent+=' · Orange practice route to '+places[1-area].name
  $('start').classList.remove('primary')
  $('course').hidden=false;$('credit').hidden=false;$('device').hidden=true
}
export function navigation(site,sim,active,opened=()=>{}){
  const base=mapCanvas(site,256,true),map=$('radar'),g=map.getContext('2d')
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
  return (p,yaw,zone,marks=[])=>{
    const d=sim.nearby(),state=d?(d.open?'Close':'Open'):''
    if(state!==previous||use.textContent==='Step clear'&&!d){
      use.hidden=!state;use.textContent=state+' · E';previous=state
    }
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
