import {plainEscape,shortcut} from './input.js'
import {districtRadar} from './district-radar.js'
import {strip,data} from './district-data.js'
import {places,plan,geographic} from './geo.js'
import {connected,national,known,placeOf,towns} from './region.js'
import {mapCanvas,snowy} from './land.js'
import {prompt} from './lift.js'
const $=id=>document.getElementById(id)
const params=new URLSearchParams(location.search)
// The South Lebanon page opens the connected map, Sidon first.
const south=!!document.getElementById('region')
const asked=params.has('area')?Number(params.get('area')):NaN
export const area=south?known(asked)&&asked>=connected?asked:connected:known(asked)?asked:-1
export const label=area<0?'Enter training  →':'Explore '+(area<connected?placeOf(area).name:area>=national?'Lebanon':'South Lebanon')+'  →'
// The hosted page carries every map. Cloudflare Pages serves game.html as /game.
const carries=path=>/\/game(\.html)?$/.test(path)
// Address of another area. The connected map has its own page.
export function address(i){
  const url=new URL(location.href)
  const bundled=carries(url.pathname)||import.meta.env?.DEV===true
  if(!bundled&&i>=national&&south)url.pathname=url.pathname.replace(/[^/]*$/,'Lebanon-Training.html')
  if(!bundled&&i>=connected&&i<national&&!south)url.pathname=url.pathname.replace(/[^/]*$/,'Lebanon-South.html')
  if(!bundled&&i<connected&&south)url.pathname=url.pathname.replace(/[^/]*$/,'Lebanon-Training.html')
  for(const k of ['menu','mode','size','skill'])url.searchParams.delete(k)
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
  if(location.protocol!=='file:'){
    const all=document.createElement('optgroup')
    all.label='All Lebanon · connected map'
    for(const [i,p] of places.entries())all.append(new Option(p.name+' · Lebanon',national+i))
    select.append(all)
  }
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
  if(!south&&area>=connected&&area<national&&import.meta.env?.PROD&&!carries(location.pathname))location.replace(address(area))
  $('source').onclick=()=>{
    const a=document.createElement('a')
    if(source){
      const {head,heights,ways}=source
      a.download=area>=national?'Lebanon-ODbL.json':'South-Lebanon-ODbL.json'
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
  addEventListener('keydown',e=>{if(!e.repeat&&plainEscape(e)&&!$('atlas').hidden)show(false)})
  if(area<0)return
  const place=placeOf(area)
  $('destination').textContent=area<connected?place.name:(area>=national?'Lebanon · ':'South Lebanon · ')+place.name
  $('arabic').textContent=area<connected?place.ar:area>=national?'لبنان':'جنوب لبنان'
  $('hint').textContent='Battle 19 bots across the district, or explore freely · E opens the shop · F takes supplies · Vehicles behind you · T to ride'
  if(area>=connected)$('hint').textContent='One connected map from Sidon to Naqoura and Hasbaya at real size · Battle 99 bots over 2 km, or drive between twelve towns · Vehicles in every town · T to ride'
  if(area>=national)$('hint').textContent='Explore all 27 districts by road · T to ride · Battle 99 bots within 2 km of your start'
  if(area<2)$('hint').textContent+=' · Orange practice route to '+places[1-area].name
  $('start').classList.remove('primary')
  $('course').hidden=false;$('credit').hidden=false;$('device').hidden=true
}
export function navigation(site,sim,active,opened=()=>{}){
  const base=site.region?null:mapCanvas(site,256,true,false),map=$('radar'),g=map.getContext('2d')
  const route=site.route
  const other=route&&mapCanvas(plan(places[area===0?1:0]),256,true,false)
  const use=$('use')
  const interact=()=>{
    if(!active()||!sim.nearby())return
    if(sim.interact())opened()
    else{use.textContent='Step clear';setTimeout(()=>{previous=null},800)}
  }
  use.onclick=()=>{use.blur();interact()}
  addEventListener('keydown',e=>{if(!e.repeat&&e.code==='KeyE'&&!shortcut(e))interact()})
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
      c.fillStyle=h<.4?'#1d4a63':!r.inside(u,v)?'#14181c':snowy(u,v,h)?'hsl(205 30% '+Math.min(94,Math.max(70,84+s))+'%)':'hsl(170 22% '+Math.min(58,Math.max(10,24+h*.02+s))+'%)'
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
    // Each monument on the chart: a gold lozenge ringed dark, 56 m across.
    for(const m of r.sites||[]){
      if(Math.abs(m.x-x)>1060||Math.abs(m.z-z)>1060)continue
      c.beginPath();c.moveTo(m.x,m.z-28);c.lineTo(m.x+28,m.z);c.lineTo(m.x,m.z+28);c.lineTo(m.x-28,m.z);c.closePath()
      c.fillStyle='#ffd24a';c.fill();c.strokeStyle='#2a1c08';c.lineWidth=7;c.stroke()
    }
  }
  // With the map turned to the player's heading, the chart turns about them too.
  const spin=yaw=>{g.translate(128,128);g.rotate(yaw);g.translate(-128,-128)}
  function regional(p,yaw,zone,marks,halfView,plane,o,turned){
    const x=p.x+o.x,z=p.z+o.z
    if(!mid||Math.hypot(x-mid.x,z-mid.z)>380)chart(x,z)
    const {mx,mz,north,west}=site.region.head,town=site.nearest(p)
    const way=['E','SE','S','SW','W','NW','N','NE'][(Math.round(Math.atan2(town.dz,town.dx)/(Math.PI/4))+8)%8]
    // At a monument its own name leads, in English and Arabic.
    const here=site.monument?.(p),named=here?here.name+' · \u2068'+here.ar+'\u2069':town.d<300?town.place.name:town.place.name+' '+(town.d/1000).toFixed(1)+' km '+way
    const address=named+' · '+(north-z/mz).toFixed(4)+' / '+(west+x/mx).toFixed(4)
    if($('address').textContent!==address)$('address').textContent=address
    g.clearRect(0,0,256,256)
    if(turned){g.save();spin(yaw)}
    g.drawImage(wide,(mid.x-x)/4-128,(mid.z-z)/4-128)
    if(turned)g.restore()
    districtRadar(g,p,yaw,zone,marks,4,halfView,plane,turned)
  }
  const samePoint=(a,b)=>a?!!b&&a.x===b.x&&a.z===b.z:!b
  const sameCircle=(a,b)=>samePoint(a,b)&&a?.r===b?.r
  let last
  return (p,camera,zone,marks=[],watching=false,plane,t)=>{
    const pin=window.brlPlan?.(base,site,p,zone,marks,plane,t)
    if(pin)marks.push(pin)
    const yaw=camera.rotation.y,halfView=Math.atan(1/camera.projectionMatrix.elements[0]),turned=!!$('radarTurn')?.checked
    const d=!watching&&sim.nearby(),state=d?(d.lift?prompt(d,sim.aboard()):d.open?'Close':'Open'):''
    const hint=state&&state+($('mobile').hidden?' · E':'')
    if(hint!==previous||use.textContent==='Step clear'&&!d){
      use.hidden=!state;use.textContent=hint||'';previous=hint
    }
    const origin=site.region?site.where():site.origin
    // The planner and doors update even when the displayed radar is unchanged.
    // Ignore sub-centimetre jitter only in exploration, outside a match.
    const quiet=!zone&&!plane&&!marks.length
    if(last&&last.ox===origin.x&&last.oz===origin.z&&last.yaw===yaw&&last.halfView===halfView&&last.turned===turned&&
      (quiet?Math.abs(last.x-p.x)<.01&&Math.abs(last.z-p.z)<.01:samePoint(p,last))&&
      sameCircle(zone,last.zone)&&sameCircle(zone?.to,last.zone?.to)&&
      samePoint(plane?.start,last.start)&&samePoint(plane?.end,last.end)&&
      marks.length===last.marks.length&&marks.every((m,i)=>sameCircle(m,last.marks[i])&&m.color===last.marks[i].color))return
    // Match snapshots and the connected origin can both mutate in place.
    last={x:p.x,z:p.z,ox:origin.x,oz:origin.z,yaw,halfView,turned,
      zone:zone&&{...zone,to:zone.to&&{...zone.to}},start:plane&&{...plane.start},end:plane&&{...plane.end},
      marks:marks.map(m=>({...m}))}
    if(site.region)return regional(p,yaw,zone,marks,halfView,plane,origin,turned)
    const [lat,lon]=geographic(site.place,p.x+site.origin.x,p.z+site.origin.z)
    const west=route&&p.x-route.ox<-strip.width+256
    const region=route?(west?'Hamra':p.x-route.ox< -256?'Beirut': 'Downtown'):site.place.name
    const sight=site.landmarks.find(m=>Math.hypot(m.x-p.x-site.origin.x,m.z-p.z-site.origin.z)<m.r+30)
    const address=(sight?.ar?sight.name+' · \u2068'+sight.ar+'\u2069':region)+' · '+lat.toFixed(4)+' / '+lon.toFixed(4)
    if($('address').textContent!==address)$('address').textContent=address
    g.save()
    g.fillStyle='#172e32';g.fillRect(0,0,256,256)
    if(turned)spin(yaw)
    if(route){
      const x=route.ox-p.x,z=route.oz-p.z
      g.translate(x/2,z/2)
      g.drawImage(area===0?base:other,0,0)
      g.drawImage(area===0?other:base,-strip.width/2,strip.dz/2)
      g.translate(-strip.width/2+256,strip.dz/2)
      g.transform(1,-strip.dz/(strip.width-512),0,1,0,0)
      g.drawImage(route.map,0,0,(strip.width-512)/2,256)
    }else g.drawImage(base,-p.x/2,-p.z/2)
    g.restore()
    districtRadar(g,p,yaw,zone,marks,2,halfView,plane,turned)
  }
}
