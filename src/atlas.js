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
  for(const [i,p] of places.entries())select.add(new Option(p.name+'  ·  '+p.ar,i))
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
    const db={license:'https://opendatacommons.org/licenses/odbl/1-0/',credit:'© OpenStreetMap contributors via Geofabrik. Terrain via Mapzen and USGS.',
      format:'ways = [OSM id, class, grade, east, south, ...] decimetres from lon, lat. Class 0..8 motorway trunk primary secondary tertiary residential unclassified living_street pedestrian. heights in metres NW first 19x19 at 32 m.',
      ...data}
    a.href=URL.createObjectURL(new Blob([JSON.stringify(db)],{type:'application/json'}))
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
  }
  addEventListener('keydown',e=>{if(e.code==='Escape'&&!$('atlas').hidden)show(false)})
  if(area<0)return
  const place=places[area]
  $('destination').textContent=place.name
  $('arabic').textContent=place.ar
  $('hint').textContent='Street exploration · Walk to the shop door and tap Open or press E. Stairs on the right lead to the roof.'
  $('course').hidden=false;$('credit').hidden=false;$('device').hidden=true
}
export function navigation(site,sim,active){
  const base=mapCanvas(site,256,true),map=$('radar'),g=map.getContext('2d')
  const use=$('use')
  const interact=()=>{
    if(active()&&!sim.interact()&&sim.nearby()){use.textContent='Step clear';setTimeout(()=>{previous=null},800)}
  }
  use.onclick=()=>{use.blur();interact()}
  addEventListener('keydown',e=>{if(!e.repeat&&e.code==='KeyE')interact()})
  map.hidden=false;$('address').hidden=false
  let previous
  return (p,yaw)=>{
    const d=sim.nearby(),state=d?(d.open?'Close':'Open'):''
    if(state!==previous||use.textContent==='Step clear'&&!d){
      use.hidden=!state;use.textContent=state+' · E';previous=state
    }
    const [lat,lon]=geographic(site.place,p.x+site.origin.x,p.z+site.origin.z)
    const address=site.place.name+' · '+lat.toFixed(4)+' / '+lon.toFixed(4)
    if($('address').textContent!==address)$('address').textContent=address
    g.drawImage(base,0,0);g.save();g.translate(128+p.x/2,128+p.z/2);g.rotate(-yaw)
    g.fillStyle='#ff7835';g.strokeStyle='#fff';g.lineWidth=3;g.beginPath()
    g.moveTo(0,-15);g.lineTo(10,12);g.lineTo(0,7);g.lineTo(-10,12);g.closePath();g.fill();g.stroke();g.restore()
  }
}
