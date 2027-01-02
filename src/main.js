import {effects} from './effects.js'
import {battle} from './battle.js'
import {deploy,hosted} from './deploy.js'
import {journal} from './practice.js'
import {actions} from './actions.js'
import {prepare} from './stream.js'
import {district} from './district.js'
import {area,atlas,navigation,label,provide} from './atlas.js'
import {connected,national,country,fetchRegion} from './region.js'
import {deviceTest,route} from './device-test.js'
import {display,observeDisplay} from './display.js'
import {budget,frameWindow,samples} from './performance.js'
import {preferences} from './preferences.js'
import {sideways} from './turn.js'
import {lockMouse,reportFailure,reloadWebGL} from './recovery.js'
import {compressHeight} from "./compress.js"
import {actor,chase} from './actor.js'
import {summon,figures,ownFigure} from './figure.js'
import {fetchSkins,wear} from './skin.js'
import {environment} from './lighting.js'
import {WebGPURenderer,PerspectiveCamera,Vector3,Mesh,CylinderGeometry,MeshBasicMaterial,DoubleSide} from 'three/webgpu'
import {city} from './world.js'
import {ready,step,advance} from './physics.js'
import {clientSimulation} from './client-physics.js'
import {lookSpeed,normalFov,lenses} from './sight.js'
import {finale} from './finale.js'
import {music} from './music.js'
import {controls,plainEscape} from './input.js'
import {launchIntent,roomCode} from './lobby-routes.js'
import {preset} from './quality.js'
import {dropView,dropMist,posture,feet,eyes} from './drill.js'
import {astride} from './motor.js'
import {arranger} from './arrange.js'
import {mode as roundsMode,title as roundsTitle} from './sabotage3d.js'
import {bigMap} from './bigmap.js'
import {extent,toggle,lookReach,sight,markerColor} from './marker.js'
import {touchCheck} from './touchfix.js'
import {follows} from './stick.js'
import {modes as bouts} from './skirmish.js'
// Put moved touch buttons in their saved places before anything is shown.
const touchLayout=arranger()

const $=id=>document.getElementById(id)
const capture=samples()
const frameRate=frameWindow()
const fieldAudio=effects(document.getElementById('fieldVolume'),document.getElementById('fieldReadout'))
let navigate,game,battles,online
const book=area<0?null:journal()
function record(data){
  const s=data.modes.District
  $('districtRecord').hidden=!s.rounds
  $('districtRecord').textContent='Level '+(1+Math.floor(data.xp/200))+' · '+s.rounds+' played · '+s.wins+' won · Best '+s.best+(s.best===1?' kill':' kills')+(s.place?' · Best place #'+s.place:'')
}
book?.read().then(record)
atlas()
let test,runTick=0,scripted,fit,compression,report,adapt,failed=false,started=false,loader='graphics'
// Menu and match music, silent until its slider is raised.
const tunes=music($('musicVolume'),$('musicReadout'),()=>failed||test?null:playing||battles?.active()?'match':'menu')
preferences(configure)
// A constant offset in what the screen reports for a touch, found by the
// touch check in the settings. Zero on a normal screen.
const touchFix=touchCheck({open:$('touchCheck'),reset:$('touchFixReset'),note:$('touchFixNote'),fields:[$('touchFixX'),$('touchFixY')]})
// Phones are turned sideways on the first tap, or asked to be in the menu.
const turning=sideways(window,{wanted:()=>$('turnScreen').value==='Landscape',note:$('turn'),text:$('turnText'),go:$('turnGo')})
function showSettings(visible){
  $('home').hidden=visible;$('settings').hidden=!visible
  $('panel').scrollTop=0
  $(visible?'quality':'open').focus()
}
$('device').onclick=()=>{
  $('home').hidden=true;$('checks').hidden=false;$('quick').focus()
}
$('cancel').onclick=()=>{
  $('checks').hidden=true;$('home').hidden=false;$('device').focus()
}
function runTest(long){
  $('checks').hidden=true;$('home').hidden=false
  sim.reset();avatar.reset();input.clear(true);runTick=0
  light.reset()
  test=deviceTest(performance.now(),long)
  dress();avatar.reset()
  $('mobile').hidden=true
  $('testStatus').hidden=false
  enter()
}
$('quick').onclick=()=>runTest(false)
$('long').onclick=()=>runTest(true)
$('open').onclick=()=>showSettings(true)
$('back').onclick=()=>showSettings(false)
$('export').onclick=()=>{
  const data=report
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  a.download='brl-performance.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1500)
}
let avatar,follow,light,renderer,sim,input,scene,playing=false,paused=false,tier,backend,scale=1,submitted=false
// The built-in soldier, and a realistic figure once the character pack is in.
let soldier,figure=null,worn=-1,solids
const camera=new PerspectiveCamera(normalFov,1,.05,650)
const coarsePointer=matchMedia('(pointer:coarse)')
function touch(){return $('mode').value==='Touch'||$('mode').value==='Auto'&&coarsePointer.matches}
function showControls(){
  $('mobile').hidden=!!test||!touch()
  $('info').textContent=[backend,tier,touch()?'Touch':'Keyboard + mouse'].join('  /  ')
}
// This game owns its animation loop. Retain the completed frame's counters
// until the next submission so the device test can sample them between frames.
function submitFrame(){
  // A pause can run before resize has restored a drawable viewport.
  if(innerWidth<=0||innerHeight<=0)return
  renderer.info.reset()
  renderer.render(scene,camera)
  submitted=true
}
function resources(){
  const memory=renderer.info.memory
  return {tier,scale,width:renderer.domElement.width,height:renderer.domElement.height,
    geometries:memory.geometries,textures:memory.textures,draws:renderer.info.render.drawCalls,
    triangles:renderer.info.render.triangles}
}
function suspend(){
  if(playing)menu()
  battles?.pause()
}
function resize(){
  try{
    if(!fit(tier,scale)){suspend();return false}
    if(!playing&&!battles?.active()&&!battles?.redraw())render()
    return true
  }catch(error){fail(error);return false}
}
// Settings that only restyle the page, applied before the engine is ready too.
function comfort(){
  const root=document.documentElement.style
  root.setProperty('--touch-alpha',String(+$('touchOpacity').value/100))
  root.setProperty('--free-left',+$('edgeLeft').value+'px');root.setProperty('--free-right',+$('edgeRight').value+'px')
  $('fovReadout').textContent=$('fov').value+'°'
  $('aimSpeedReadout').textContent=$('aimSpeed').value+'%'
  touchFix.paint()
  tunes.refresh()
  $('radar').setAttribute('aria-label',$('radar').getAttribute('aria-label').replace(/^District map, [^.]+\./,'District map, '+($('radarTurn').checked?'your heading up':'north up')+'.'))
  touchLayout.apply()
  turning.refresh()
}
function configure(){
  $('fieldReadout').textContent=+$('fieldVolume').value?$('fieldVolume').value+'%':'Off'
  comfort()
  if(!started||failed)return
  tier=$('quality').value==='Auto'?preset(navigator):$('quality').value
  adapt=budget(tier)
  frameRate.reset()
  scale=1
  dress()
  showControls()
  $('metrics').hidden=!$('stats').checked
  resize()
}
// The player's own body in the third-person view: in the districts a
// realistic figure above Low quality, the built-in soldier otherwise, in
// scripted tests and on the Rooftop, where everyone else is built-in too.
// The Outfit setting picks the figure and its colours.
function dress(){
  const cast=figures(),want=cast&&!test&&tier!=='Low'&&area>=0?ownFigure($('outfit').value,cast.count):-1
  if(want!==worn){
    if(figure){scene.remove(figure.rig);figure.model.skeleton.dispose();figure=null}
    if(want>=0){figure=cast.make(want,solids);figure.rig.visible=false;scene.add(figure.rig)}
    worn=want
  }
  const next=figure||soldier
  if(next!==avatar){avatar.rig.visible=false;avatar=next;avatar.reset()}
  avatar.outfit($('outfit').value)
  clothe()
}
// Photo textures on the landmarks and the snow above Low quality, once the
// first screen is up. Without the pack everything keeps its plain paint.
let greeted=false
function clothe(){
  const photos=greeted&&!test&&tier!=='Low'
  if(wear(photos)||!photos)return
  fetchSkins().then(ok=>{
    if(!ok||failed||test||tier==='Low'||!wear(true)||playing||paused||battles?.active())return
    try{render()}catch(error){fail(error)}
  })
}
function marks(mate){
  const fight=game.fight(),list=fight?fight.mates().filter(m=>m!==mate).map(m=>({x:m.x,z:m.z,color:'#41ffe2'})):[],ping=online?.ping()
  for(const d of fight?.state.drops||[])list.push({x:d.x,z:d.z,color:'#ff5a3c',r:9})
  for(const s of fight?.state.shops||[])list.push({x:s.x,z:s.z,color:'#4dff88',r:6})
  for(const s of fight?.state.pumps||[])list.push({x:s.x,z:s.z,color:'#ffb347',r:6})
  for(const m of fight?.marks()||[])list.push(m)
  if(ping)list.push({x:ping.x,z:ping.z,color:'#ffe14d',r:10})
  return list
}
// The big map and the squad marker, on every map that has a radar. One spot
// for the whole squad: bots walk to it offline, a room passes it on with
// its pings.
let chart=null
function squadMap(level,fieldInput){
  const site=level.site,half=extent(!!site.region),origin=()=>site.region?site.where():site.origin
  // Kept in map coordinates, so it stays put when the ground of a connected
  // map is moved under the player.
  let pin=null,scope=null,told=0,prime=false,shown=''
  const beam=new Mesh(new CylinderGeometry(.18,.18,700,8,1,true),new MeshBasicMaterial({color:markerColor,transparent:true,opacity:.42,depthWrite:false,side:DoubleSide,fog:false}))
  beam.visible=false;beam.frustumCulled=false;level.scene.add(beam)
  const tag=$('markerTag'),point=new Vector3()
  const local=()=>{if(!pin)return null;const o=origin();return {x:pin.x-o.x,z:pin.z-o.z}}
  const allowed=()=>playing&&!test&&!failed&&$('pack').hidden&&!touchLayout.active()
  // A battle is fought around its start; free travel is charted around the player.
  const middle=()=>{if(level.fixed||!site.region)return {x:0,z:0};const p=sim.position();return {x:Math.round(p.x),z:Math.round(p.z)}}
  // Place it at a spot of the map, or take it away with null. False when
  // refused: the fallen do not mark for the squad.
  function set(spot){
    const fight=game.fight(),o=origin(),p=sim.position()
    if(fight&&!(fight.me()?.hp>0))return false
    pin=spot&&{x:spot.x+o.x,z:spot.z+o.z}
    const far=spot&&Math.round(Math.hypot(spot.x-p.x,spot.z-p.z))+' m',squad=!!fight?.mates().length
    const shared=fight?.link?!!online?.mark(spot):(fight?.spot(spot),true)
    game.notify(!squad?(spot?'Marker set · '+far:'Marker removed'):spot&&!shared?'Marker set for you only · switch on Squad pings in the room to share it':spot?'Squad marker set · '+far:'Squad marker removed')
    return true
  }
  // The middle mouse button, or a long press on the radar: mark what is in
  // view. Looking at the marker again takes it away.
  function look(){
    if(!allowed()||!fieldInput())return
    const at=sight(camera.position,camera.getWorldDirection(point),600,sim.ray,site.ground)
    if(!at)return game.notify('Look at the ground or a wall to mark it')
    if(set(toggle(local(),at,lookReach(at.d),half,middle()))===false)game.notify('Only the living can mark for the squad')
  }
  const map=bigMap({site,input,view:renderer.domElement,allowed,middle,origin,pin:local,set,fix:touchFix.read,spot:look,seated:()=>!!game.driving(),
    relock(){if(playing&&!test&&!touch()&&$('pack').hidden&&!document.pointerLockElement){input.prepareLock();lockMouse(renderer.domElement)}}})
  game.charting(map.toggle,look)
  return {
    map,prime(on){prime=on},
    // Once a frame: the marker where the radar and the map draw it.
    update(){
      const fight=game.fight(),news=online?.squad()
      // It belongs to one match, or to one spell of free travel.
      if(fight!==scope){scope=fight;pin=null}
      if(news&&news.n!==told){
        told=news.n
        if(fight?.link){const o=origin();pin=news.at&&{x:news.at.x+o.x,z:news.at.z+o.z}}
      }
      return local()
    },
    // In the world: a thin beacon, and how far it is.
    show(at,spot){
      // It keeps its width on the screen far away, and steps aside when reached.
      const d=spot?Math.hypot(spot.x-at.x,spot.z-at.z):20,wide=Math.max(1,d*.02)
      beam.visible=!!spot&&d>6||prime
      beam.position.set(spot?spot.x:at.x,at.y,spot?spot.z:at.z-20);beam.scale.set(wide,1,wide)
      let text=''
      if(spot&&playing&&!map.opened()){
        camera.updateMatrixWorld()
        point.set(spot.x,at.y+1.2,spot.z).project(camera)
        if(point.z<1&&Math.abs(point.x)<.96&&Math.abs(point.y)<.9)text='translate('+Math.round((point.x+1)*innerWidth/2)+'px,'+Math.round((1-point.y)*innerHeight/2)+'px) translate(-50%,-130%)'
      }
      if(tag.hidden!==!text)tag.hidden=!text
      if(text){
        const label='◆ '+Math.round(d)+' m'
        if(tag.textContent!==label)tag.textContent=label
        if(shown!==text)tag.style.transform=shown=text
      }
    }
  }
}
function render(dt=0,speed=0){
  let position,descent=0,stormLift=0
  avatar.rig.visible=false
  if(playing||paused){
    const p=sim.position()
    camera.position.set(p.x,p.y+eyes[posture(sim)],p.z)
    let chuteView=0
    if(test)camera.rotation.set(scripted.pitch,scripted.yaw,0,'YXZ')
    else{
      const fight=game.fight(),height=fight?.clearance(p)??0
      if(fight?.falling&&fight.flags.chute&&$('viewMode').value==='Third person')chuteView=Math.min(1,height/9)
      descent=dropView(height)
      // The camera levels before landing; weather must still reveal nearby roofs.
      stormLift=dropMist(height)
      input.orient(camera,descent)
      if(chuteView)camera.rotation.x=Math.max(-1.45+1.05*chuteView,camera.rotation.x)
    }
    if(!test)camera.rotation.x+=game.combat.state.kick
    const support=sim.support()
    position=p
    avatar.rig.position.set(p.x,support?.height??p.y-feet[posture(sim)],p.z)
    avatar.rig.rotation.set(0,camera.rotation.y,0)
    const lying=!game.driving()&&(sim.prone()||game.combat.state.down&&!game.combat.state.eliminated)
    avatar.hold?.(game.combat.state.held(),['grip','angled'].includes(game.combat.state.fitted('grip')))
    avatar.pose(dt,speed,!sim.grounded(),forward,side,lying?null:support?.normal,sim.clearance(),sim.crouched(),test||game.combat.state.down||sim.vaulting()||game.fight()?.falling?null:camera.rotation.x,false,!!game.fight()?.flags.chute,!lying?0:game.combat.state.down?2:1)
    avatar.rig.visible=!game.driving()&&(!!test||$('viewMode').value==='Third person'&&!game.combat.state.aim)&&follow(camera,dt,chuteView)
    if(astride(game.driving())){
      const bike=game.driving()
      avatar.rig.visible=true
      const ridePose=bike.model.rider(avatar.rig)
      avatar.pose(0,0,false,1,0,null,0,true,null,true,false,0,ridePose)
    }
  }else{
    if(area>=0){camera.position.set(9,5.4,16);camera.lookAt(-3,3,0)}
    else {camera.position.set(-3,5,13);camera.rotation.set(-.13,.045,0,'YXZ')}
  }
  online?.draw()
  const mate=game?.draw((playing||paused)&&!test,avatar.rig.visible?avatar.weapon:null,dt,avatar.rig,avatar.sling)
  game?.cars?.view(camera.position,camera)
  const match=game?.fight()?.state
  if(navigate&&position){
    const at=mate?.view||position,list=marks(mate),spot=chart?.update(),plane=match?.t<match?.plane?.until?match.plane:null
    if(spot)list.push({x:spot.x,z:spot.z,color:markerColor,r:9,marker:true})
    navigate(at,camera,match?.zone,list,!!mate,plane,match?.t)
    chart?.map.draw(at,camera.rotation.y,match?.zone,list,plane,Math.atan(1/camera.projectionMatrix.elements[0]),touchLayout.insets())
    chart?.show({x:at.x,y:position.y,z:at.z},spot)
  }
  const climate=light(dt,camera,tier,test?(test.weather==='Changing'?'Cycle':'Noon'):$('period').value,test?.weather||$('weather').value,$('ao').value==='On',$('shadows').value==='On',descent,avatar,stormLift)
  if(playing&&!test){
    const fight=game.fight()
    const flight=mate?{boarded:mate.boarded,falling:mate.air,chute:mate.chute}:fight&&{boarded:fight.boarded,falling:fight.falling,chute:fight.flags.chute}
    fieldAudio.explore(dt,speed,sim.grounded(),game.combat,game.driving(),climate.rain,camera,match,flight,game.fight()?.me())
  }
  submitFrame()
}
let forward=1,side=0,previousSpeed=0,last=0,acc=0
function frame(now){
  try{draw(now)}catch(error){fail(error)}
}
function tick(lastStep){
  if(!test){game.tick(lastStep);return}
  scripted=route(runTick++)
  if(scripted.restart){sim.reset();avatar.reset()}
  sim.tick(0,scripted.z,scripted.jump)
}
function draw(now){
  if(!playing)return
  if(test){
    const status=test.next(now,resources)
    if(status==='finished'){menu(false,true);return}
    if(status==='next'){runTick=0;acc=0;light.reset();last=now;scripted=route(0);sim.reset();avatar.reset();previousSpeed=0}
    $('testStatus').textContent=status
  }
  const elapsed=Math.max(0,now-last)
  capture.add(elapsed)
  const dt=Math.min(.15,elapsed/1000),before=sim.position()
  last=now
  const {ticks,remaining}=advance(acc,dt,tick)
  acc=remaining
  const after=sim.position()

  if(ticks){
    const dx=after.x-before.x,dz=after.z-before.z,d=Math.hypot(dx,dz)
    previousSpeed=Math.min(8,d/(step*ticks))
    if(d>.0001){
      if(!test)input.orient(camera)
      const yaw=test?scripted.yaw:camera.rotation.y
      forward=-(dx*Math.sin(yaw)+dz*Math.cos(yaw))/d
      side=(dx*Math.cos(yaw)-dz*Math.sin(yaw))/d
    }
  }
  const result=!test&&game.result()
  if(result){
    const fight=game.fight(),linked=!!fight.link
    if(recorded!==fight){
      recorded=fight
      if(!linked)book.finish({mode:'District',winner:result.won?0:1,place:result.place,players:[{id:'You',team:0,kills:result.kills}]}).then(record)
    }
    // Offline, the winning elimination plays out slowly before the result. The
    // match is already over: only the picture is held back.
    if(ending.hold(fight,result,now,$('slowFinish').value==='On',calm.matches)){
      $('hud').classList.add('finale')
      render(dt*ending.rate(now),previousSpeed)
      loop=requestAnimationFrame(frame)
      return
    }
    menu(false)
    if(linked){online.finished(result.title+' · '+result.text);finalTable(result.table,true);return}
    $('summary').textContent=result.title+' · '+result.text;$('summary').hidden=false
    finalTable(result.table)
    $('royale').textContent=result.table?'Rematch →':'Play again →';$('royale').focus()
    if(result.table)$('finalTable').scrollIntoView({block:'start'})
    return
  }
  if(!test&&game.combat.state.eliminated&&!game.fighting()){menu();return}
  render(dt,previousSpeed)
  const rate=frameRate.sample(now)
  if(rate){
    const {fps}=rate
    const stats=backend+' · '+tier+' · '+fps+' FPS · '+Math.round(scale*100)+'%'
    $('metrics').textContent=area>=0?fps+' FPS':stats
    $('metrics').title=stats
    if($('quality').value==='Auto'){
      const next=adapt(fps,rate)
      if(next.scale!==scale||next.tier!==tier){
        tier=next.tier;scale=next.scale;dress()
        if(!resize())return
      }
    }
  }
  loop=requestAnimationFrame(frame)
}
let loop,seed=Date.now()>>>0,recorded=null
const ending=finale(),calm=matchMedia('(prefers-reduced-motion: reduce)')
// Sabotage 3D, Free for all and Team deathmatch are chosen beside the squad size, on the 27 districts.
const rounds=()=>area<connected&&($('royaleMode').value===roundsMode||bouts[$('royaleMode').value])?$('royaleMode').value:''
// The final table of a match on points: under the result offline, under the headline of a room.
function finalTable(text,room){
  const el=$('finalTable')
  el.hidden=!text
  if(!text)return
  el.textContent=text
  // A room shows it under its headline. Offline it stands over the button that starts the rematch.
  if(room)$('headline').after(el);else $('royale').before(el)
}
function royale(){
  input.clear(true);sim.reset();avatar.reset();previousSpeed=0;capture.clear()
  game.begin({skill:$('royaleSkill').selectedIndex,size:+$('royaleSquad').value,seed:seed++,mode:rounds(),minutes:+$('royaleClock').value,...(level.count>=100?{count:+$('royaleCrowd').value}:{})})
  enter()
}
// The first match would freeze for about a second while its shaders compile.
// Draw the flight and a drop with company behind the menu, then undo it.
function rehearse(){
  if(playing||paused||failed||game.fighting())return
  try{
    game.begin({skill:0,size:1,seed,rehearsal:true})
    paused=true;render()
    const fight=game.fight(),p=sim.position()
    for(const [i,q] of fight.state.players.entries())if(i<9)Object.assign(q,{boarded:false,air:i%2>0,chute:i%2>0,x:p.x+6*Math.sin(i),y:p.y-1,z:p.z+6*Math.cos(i),shot:{x:p.x,y:p.y,z:p.z,t:0}})
    // The marker's beacon is drawn once too, so that the first one costs nothing.
    fight.boarded=false;fight.flags.chute=true;chart?.prime(true);render();chart?.prime(false)
    paused=false;input.clear(true);sim.reset();avatar.reset();game.reset();render()
  }catch(error){fail(error)}
}
// A round started by the room, or a return to one after a pause.
function join(link,resume){
  if(playing&&test)menu()
  if(resume&&game.fight()?.link===link){enter();return}
  if(playing){cancelAnimationFrame(loop);playing=false}
  input.clear(true);sim.reset();avatar.reset();previousSpeed=0;capture.clear()
  game.begin({link});$('start').disabled=false
  enter()
}
function enter(){
  if(playing||failed)return
  capture.clear()
  if(!test)fieldAudio.start(-1)
  playing=true;paused=false
  $('panel').hidden=true;$('hud').hidden=false
  renderer.domElement.focus({preventScroll:true})
  if(test)scripted=route(0)
  if(!test&&!touch()){input.prepareLock();lockMouse(renderer.domElement)}
  last=performance.now();acc=0;frameRate.reset(last)
  loop=requestAnimationFrame(frame)
}
// The room keeps advancing while the pause menu has stopped the render loop.
function pausedUpdate(){
  if(!paused||!game.fight()?.link)return
  const result=game.result()
  if(result){
    menu(false)
    online.finished(result.title+' · '+result.text);finalTable(result.table,true)
    return
  }
  const mate=game.fight().spectate(),label=mate?'Watch '+mate.id:'Return to battle'
  if($('continue').textContent!==label)$('continue').textContent=label
}
function menu(pause=true,complete=false){
  const session=test
  chart?.map.close()
  if(session){
    test=null;pause=false;light.reset();dress()
    $('testStatus').hidden=true
    $('mobile').hidden=!touch()
  }
  finalTable()
  $('online').hidden=pause||!online
  $('battle').hidden=pause||area>=0
  $('royale').hidden=$('royaleOptions').hidden=pause||area<0
  $('reset').textContent=pause&&game.fighting()?'Restart battle':'Restart course'
  $('device').hidden=pause||area>=0;$('explore').hidden=pause;$('south').hidden=pause||area>=connected;$('course').hidden=pause||area<0
  cancelAnimationFrame(loop)
  fieldAudio.pause()
  playing=false;paused=pause
  if(document.pointerLockElement)document.exitPointerLock()
  game.clear();input.clear(!pause)
  if(!pause){sim.reset();previousSpeed=0;avatar.reset();game.reset()}
  $('panel').hidden=false;$('hud').hidden=true;$('hud').classList.remove('finale')
  $('reset').hidden=$('exit').hidden=!pause
  const stats=capture.report()
  $('export').hidden=$('summary').hidden=!pause||!stats
  if(pause&&stats)report={...stats,backend,tier,scale,width:renderer.domElement.width,
    height:renderer.domElement.height,period:$('period').value,weather:$('weather').value,
    camera:$('viewMode').value,build:document.querySelector('meta[name=build]')?.content||'dev'}
  if(pause&&stats)$('summary').textContent=stats.fps+' FPS · p95 '+stats.p95Ms+' ms · '+stats.seconds+' s · '+tier
  if(session){
    report={complete,backend,build:document.querySelector('meta[name=build]').content,
      browser:navigator.userAgent,screen:[innerWidth,innerHeight],devicePixelRatio,
      preset:$('quality').value,ao:$('ao').value,shadows:$('shadows').value,compression,results:session.results,resources:session.resources}
    $('summary').hidden=$('export').hidden=false
    $('summary').textContent=complete?session.results.map(r=>r.weather+' '+r.fps+' FPS · p95 '+r.p95Ms+' ms').join(' / '):'Test interrupted. Results are partial.'
  }
  if(pause&&game.fight()?.link){online.paused();pausedUpdate();return}
  const dead=game.combat.state.eliminated&&!game.fighting()
  $('start').disabled=dead
  $('start').textContent=dead?'Eliminated · Restart below':pause?'Resume':label
  $(dead?'reset':'start').focus()
  try{render()}catch(error){fail(error)}
}
function fail(error,deviceLost=false){
  if(failed)return
  fieldAudio.pause()
  failed=true
  battles?.shutdown();online?.shutdown()
  $('battle').hidden=$('royale').hidden=$('royaleOptions').hidden=true
  $('lobby').hidden=$('online').hidden=$('continue').hidden=true
  if(document.pointerLockElement)document.exitPointerLock()
  $('home').hidden=false;$('settings').hidden=true
  $('checks').hidden=$('device').hidden=$('atlas').hidden=$('explore').hidden=true
  $('open').hidden=$('export').hidden=$('summary').hidden=true
  playing=false;game?.clear();cancelAnimationFrame(loop)
  $('panel').hidden=false;$('hud').hidden=true
  $('reset').hidden=$('exit').hidden=true
  $('start').disabled=false;$('start').textContent='Reload'
  $('start').onclick=()=>location.reload()
  $('mainLobby').hidden=location.protocol==='file:'
  $('mainLobby').onclick=()=>location.assign('./')
  // The optional web module inserts the tactical map after startup.
  document.querySelector('#tacticalPlanner[open]')?.close()
  chart?.map.close()
  const graphics=loader==='graphics'
  const canFallback=graphics&&!!navigator.gpu&&backend!=='WebGL 2'&&location.hash!=='#webgl'
  reportFailure(error,graphics,canFallback)
  $('start').focus()
  // A first submission can fail even after WebGPU initialization worked.
  if(canFallback&&backend==='WebGPU'&&(deviceLost||!submitted))reloadWebGL()
  if(loader==='map'){
    $('info').textContent=area>=national?'Lebanon map unavailable. Reload or return to rooftop training.':'South Lebanon map unavailable. Reload or return to rooftop training.'
    $('course').hidden=false
  }
}
// Let the menu paint before synchronous scene work. A hidden tab may
// suspend animation frames, so keep a timer as a fallback.
function loadingStage(text){
  $('start').textContent=text
  return new Promise(resolve=>{
    const frame=requestAnimationFrame(()=>setTimeout(resolve,0))
    setTimeout(()=>{cancelAnimationFrame(frame);resolve()},80)
  })
}
async function boot(){
  loader='course'
  await ready
  performance.mark('brl-physics')
  $('start').textContent='Building skyline…'
  let level
  if(area>=connected){
    $('start').textContent=area>=national?'Unpacking Lebanon…':'Unpacking South Lebanon…'
    loader='map'
    const data=await fetchRegion(p=>{$('start').textContent='Unpacking South Lebanon… '+p+'%'},area>=national)
    loader='course'
    performance.mark('brl-indexed')
    await loadingStage('Building terrain…')
    provide(data);level=country(data,area-(area>=national?national:connected))
    performance.mark('brl-town')
    $('royale').textContent='Big battle · 100 players →'
    // The large maps can also hold a hundred and fifty, offline.
    $('royaleCrowdLabel').hidden=false
    $('royaleCrowd').onchange=()=>{$('royale').textContent='Big battle · '+$('royaleCrowd').value+' players →'}
  }else level=area<0?city():prepare(district(area),area)
  scene=level.scene
  solids=level.solids
  avatar=soldier=actor(solids);scene.add(avatar.rig)
  sim=clientSimulation(level.solids,level.bounds,level)
  follow=chase([],sim.cameraSweep)
  const canControl=()=>playing&&!game?.fight()?.link?.offline
  const fieldInput=()=>canControl()&&$('pack').hidden&&!touchLayout.active()
  if(level.site)navigate=navigation(level.site,sim,()=>fieldInput()&&!game?.driving()&&!game?.combat.state.eliminated,()=>game.opened())
  loader='graphics'
  const initial=$('quality').value==='Auto'?preset(navigator):$('quality').value
  tier=initial
  const forceWebGL=!navigator.gpu||location.hash==='#webgl'
  const make=forceWebGL=>{const r=new WebGPURenderer({antialias:initial==='High',forceWebGL});r.shadowMap.enabled=true;return r}
  renderer=make(forceWebGL)
  // A device can already be lost when the backend finishes initializing.
  let startupLoss
  renderer.onDeviceLost=e=>{startupLoss=e}
  try{
    await renderer.init()
    if(startupLoss&&renderer.backend.isWebGPUBackend)throw startupLoss
  }catch(error){
    if(forceWebGL)throw error
    try{renderer.dispose()}catch{}
    backend='WebGL 2'
    renderer=make(true);await renderer.init()
  }
  renderer.info.autoReset=false
  performance.mark('brl-renderer')
  backend=renderer.backend.isWebGPUBackend?'WebGPU':'WebGL 2'
  light=environment(scene,level.roof,renderer.coordinateSystem)
  if(area<0&&backend==="WebGPU"&&renderer.hasFeature("texture-compression-bc"))compressHeight(level.roof)
  renderer.onDeviceLost=e=>{
    console.warn(e.message)
    fail(e,true)
  }
  fit=display(renderer,camera)
  compression=area>=0?"Atlas":level.roof.bump.isCompressedTexture?'BC4':'R8'
  renderer.domElement.tabIndex=-1
  renderer.domElement.setAttribute('aria-label','Game view')
  $('view').appendChild(renderer.domElement)
  input=controls(renderer.domElement,fieldInput,()=>lookSpeed(+$('speed').value,+$('aimSpeed').value,camera.fov,lenses($('fov').value).normal),()=>$('invertLook').checked,{
    keyLook:()=>$('keyLook').checked,follow:()=>follows($('stickMode').value),fix:touchFix.read,edges:touchLayout.insets,
    // The pad that comes to the thumb keeps clear of every button and of the radar.
    boxes:()=>[...touchLayout.around('stick'),...($('radar').hidden?[]:[$('radar').getBoundingClientRect()])]})
  game=actions(level,sim,input,camera,()=>canControl()&&!test,touch,()=>tier)
  if(level.site)chart=squadMap(level,fieldInput)
  $('battle').hidden=area>=0
  if(area<0){
    battles=battle(scene,camera,(dt,rate)=>{
      if(rate&&$('quality').value==='Auto'){
        const next=adapt(rate.fps,rate)
        if(next.tier!==tier||next.scale!==scale){
          tier=next.tier;scale=next.scale
          fit(tier,scale)
        }
      }
      const weather=light(dt,camera,tier,$('period').value,$('weather').value,$('ao').value==='On',$('shadows').value==='On')
      submitFrame()
      return weather
    },configure,touch,fail)
    $('battle').disabled=false
  }
  performance.mark('brl-scene')
  if(area>=connected)await loadingStage('Drawing skyline…')
  if(failed)return
  started=true;configure()
  performance.mark('brl-submitted')
  if(failed)return
  let escape=false
  observeDisplay(()=>{
    // The release of a held key may be delivered to the next window.
    escape=false
    suspend()
  },()=>{
    if(!failed)resize()
  })
  coarsePointer.addEventListener('change',()=>{
    if(failed||$('mode').value!=='Auto')return
    showControls()
    input.clear();game.release();battles?.pointerChanged()
    if(coarsePointer.matches&&document.pointerLockElement===renderer.domElement)document.exitPointerLock()
  })
  $('device').disabled=false;$('explore').disabled=false
  $('start').disabled=false;$('start').textContent=label
  // The first screen is up: now fetch the realistic characters. The
  // Rooftop never draws them, so it never asks.
  if(area>=0)summon().then(()=>{if(started&&!failed)dress()})
  if(area>=0){greeted=true;clothe()}
  $('start').onclick=enter
  $('royale').hidden=$('royaleOptions').hidden=area<0
  $('royale').disabled=false;$('royale').onclick=royale
  const battleLabel=$('royale').textContent,battleHint=$('hint').textContent
  $('royaleMode').parentElement.hidden=area>=connected
  const asked=new URLSearchParams(location.search).get('mode')
  if(asked===roundsMode||bouts[asked])$('royaleMode').value=asked
  ;($('royaleMode').onchange=$('royaleClock').onchange=()=>{
    const timed=bouts[rounds()]
    $('royale').textContent=timed?timed.title+' · '+$('royaleClock').value+' min →':rounds()?roundsTitle+' · 5 v 5 →':battleLabel
    $('royaleSquad').disabled=!!rounds()
    $('royaleClockLabel').hidden=!timed
    $('hint').textContent=timed?'Most points when the clock ends · You come back after every fall · F takes supplies from the cases · O shows the table':battleHint
  })()
  $('reset').onclick=()=>{if(game.fighting()){$('start').disabled=false;return royale()}
    input.clear(true);sim.reset();game.reset();$('start').disabled=false;previousSpeed=0;capture.clear();avatar.reset();enter()}
  $('exit').onclick=()=>menu(false)
  if(area>=0&&hosted())online=deploy(area,{begin:join,pausedUpdate,playing:()=>playing,stop(){finalTable();if(game.fight()?.link||playing)menu(false)},release(){input.clear();game.clear()},notify:text=>game.notify(text)})
  $('mainLobby').hidden=location.protocol==='file:'
  $('mainLobby').onclick=()=>location.assign('./')
  const intent=launchIntent(location.search,area)
  if(intent){
    $('format').value=intent.mode
    $('squad').value=$('royaleSquad').value=String(intent.size)
    $('skill').selectedIndex=$('royaleSkill').selectedIndex=intent.skill
    if(area<0)$('format').onchange()
    try{
      $('invite').value=roomCode(sessionStorage.getItem('brl.invite.1')||'')
      sessionStorage.removeItem('brl.invite.1')
    }catch{}
    if($('lobby').hidden){
      if(area<0&&intent.menu!=='explore')$('battle').click()
      else if(area>=0&&intent.menu==='online'&&online)$('online').click()
      else if(area>=0&&intent.menu==='bots')$('royale').focus()
    }
  }
  $('pause').onclick=()=>menu()
  if(area>=0)setTimeout(rehearse,60)
  // Safari can keep the Escape press to itself while the mouse is locked and
  // send only the release. A press the game did see is already handled.
  addEventListener('keydown',e=>{if(e.code==='Escape')escape=true},true)
  addEventListener('keyup',e=>{
    if(e.code!=='Escape')return
    const releaseOnly=!escape
    escape=false
    if(!releaseOnly||e.defaultPrevented||!plainEscape(e))return
    if(!playing)battles?.pause()
    else if(!chart?.map.close(true)&&!game.closeInventory())menu()
  })
  addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.repeat||!plainEscape(e))return
    if(playing)menu()
    else if(!$('settings').hidden)showSettings(false)
    else if(!$('checks').hidden)$('cancel').click()
  })
  document.addEventListener('pointerlockchange',()=>{
    // Escape on the big map frees the mouse too: that closes the map and is no pause.
    const inventory=game.inventoryUnlock()||!!chart?.map.released()
    if(document.pointerLockElement===renderer.domElement){
      // A delayed grant can arrive after the state that requested it ended.
      if(!playing||test||touch()||$('pack').open)document.exitPointerLock()
      return
    }
    if(!document.pointerLockElement&&!inventory&&playing&&!test)menu()
  })
}
// The saved comfort settings and music apply while the engine is still loading.
comfort()
boot().catch(fail)
