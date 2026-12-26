import {budget,samples} from './performance.js'
import {preferences} from './preferences.js'
import {lockMouse,reportFailure} from './recovery.js'
import {compressHeight} from "./compress.js"
import {actor,chase} from './actor.js'
import {environment} from './lighting.js'
import {WebGPURenderer,PerspectiveCamera} from 'three/webgpu'
import {city} from './world.js'
import {ready,simulation,step,advance} from './physics.js'
import {controls} from './input.js'
import {preset,resolution} from './quality.js'

const $=id=>document.getElementById(id)
const capture=samples()
let report,adapt,failed=false,started=false,loader='graphics'
preferences(configure)
function showSettings(visible){
  $('home').hidden=visible;$('settings').hidden=!visible
  $('panel').scrollTop=0
  $(visible?'quality':'open').focus()
}
$('open').onclick=()=>showSettings(true)
$('back').onclick=()=>showSettings(false)
$('export').onclick=()=>{
  const data=report
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  a.download='brl-performance.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1500)
}
let avatar,follow,light,renderer,sim,input,scene,playing=false,paused=false,tier,backend,scale=1
const camera=new PerspectiveCamera(70,1,.05,650)
function touch(){return $('mode').value==='Touch'||$('mode').value==='Auto'&&matchMedia('(pointer:coarse)').matches}
function resize(){
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
  renderer.setPixelRatio(scale*resolution(innerWidth,innerHeight,devicePixelRatio,tier))
  renderer.setSize(innerWidth,innerHeight,false)
  if(!playing){try{render()}catch(error){fail(error)}}
}
function configure(){
  if(!started||failed)return
  tier=$('quality').value==='Auto'?preset(navigator):$('quality').value
  adapt=budget(tier)
  scale=1
  avatar.outfit($('outfit').value)
  $('mobile').hidden=!touch();$('metrics').hidden=!$('stats').checked
  $('info').textContent=[backend,tier,touch()?'Touch':'Keyboard + mouse'].join('  /  ')
  resize()
}
function render(dt=0,speed=0){
  avatar.rig.visible=false
  if(playing||paused){
    const p=sim.position()
    camera.position.set(p.x,p.y+.68,p.z)
    input.orient(camera)
    avatar.rig.position.set(p.x,p.y-.885,p.z)
    avatar.rig.rotation.y=camera.rotation.y
    avatar.pose(dt,speed,!sim.grounded(),forward,side)
    avatar.rig.visible=$('viewMode').value==='Third person'&&follow(camera)
  }else{
    camera.position.set(-3,5,13);camera.rotation.set(-.13,.045,0,'YXZ')
  }
  light(dt,camera,tier,$('period').value,$('weather').value,$('ao').value==='On')
  renderer.render(scene,camera)
}
let forward=1,side=0,previousSpeed=0,last=0,acc=0,frames=0,since=0
function frame(now){
  try{draw(now)}catch(error){fail(error)}
}
function draw(now){
  if(!playing)return
  const elapsed=Math.max(0,now-last)
  capture.add(elapsed)
  const dt=Math.min(.15,elapsed/1000),before=sim.position()
  last=now
  const {ticks,remaining}=advance(acc,dt,()=>input.update(sim))
  acc=remaining
  const after=sim.position()

  if(ticks){
    const dx=after.x-before.x,dz=after.z-before.z,d=Math.hypot(dx,dz)
    previousSpeed=d/(step*ticks)
    if(d>.0001){
      input.orient(camera)
      const yaw=camera.rotation.y
      forward=-(dx*Math.sin(yaw)+dz*Math.cos(yaw))/d
      side=(dx*Math.cos(yaw)-dz*Math.sin(yaw))/d
    }
  }
  render(dt,previousSpeed);frames++
  if(now-since>=1500){
    const fps=Math.round(frames*1000/(now-since))
    frames=0;since=now
    $('metrics').textContent=backend+' · '+tier+' · '+fps+' FPS · '+Math.round(scale*100)+'%'
    const next=adapt(fps)
    if($('quality').value==='Auto'&&(next.scale!==scale||next.tier!==tier)){
      tier=next.tier;scale=next.scale;resize()
    }
  }
  loop=requestAnimationFrame(frame)
}
let loop
function enter(){
  if(playing||failed)return
  capture.clear()
  playing=true;paused=false
  $('panel').hidden=true;$('hud').hidden=false
  if(!touch()){input.prepareLock();lockMouse(renderer.domElement)}
  last=since=performance.now();frames=acc=0
  loop=requestAnimationFrame(frame)
}
function menu(pause=true){
  cancelAnimationFrame(loop)
  playing=false;paused=pause
  if(document.pointerLockElement)document.exitPointerLock()
  input.clear(!pause)
  if(!pause){sim.reset();previousSpeed=0;avatar.reset()}
  $('panel').hidden=false;$('hud').hidden=true
  $('reset').hidden=$('exit').hidden=!pause
  const stats=capture.report()
  $('export').hidden=$('summary').hidden=!pause||!stats
  if(pause&&stats)report={...stats,backend,tier,scale,width:renderer.domElement.width,
    height:renderer.domElement.height,period:$('period').value,weather:$('weather').value,
    camera:$('viewMode').value,build:document.querySelector('meta[name=build]')?.content||'dev'}
  if(pause&&stats)$('summary').textContent=stats.fps+' FPS · p95 '+stats.p95Ms+' ms · '+stats.seconds+' s · '+tier
  $('start').focus()
  $('start').textContent=pause?'Resume':'Enter training  →'
  render()
}
function fail(error){
  if(failed)return
  failed=true
  if(document.pointerLockElement)document.exitPointerLock()
  $('home').hidden=false;$('settings').hidden=true
  $('open').hidden=$('export').hidden=$('summary').hidden=true
  playing=false;cancelAnimationFrame(loop)
  $('panel').hidden=false;$('hud').hidden=true
  $('reset').hidden=$('exit').hidden=true
  $('start').disabled=false;$('start').textContent='Reload'
  $('start').onclick=()=>location.reload()
  reportFailure(error,loader==='graphics')
}
async function boot(){
  loader='course'
  await ready
  $('start').textContent='Building skyline…'
  const level=city();scene=level.scene
  avatar=actor();scene.add(avatar.rig);follow=chase(level.solids);light=environment(scene,level.roof)
  sim=simulation(level.solids,level.bounds)
  loader='graphics'
  const initial=$('quality').value==='Auto'?preset(navigator):$('quality').value
  renderer=new WebGPURenderer({antialias:initial==='High',forceWebGL:!navigator.gpu||location.hash==="#webgl"})
  renderer.shadowMap.enabled=true
  await renderer.init()
  backend=renderer.backend.isWebGPUBackend?'WebGPU':'WebGL 2'
  if(backend==="WebGPU"&&renderer.hasFeature("texture-compression-bc"))compressHeight(level.roof)
  renderer.onDeviceLost=e=>{
    console.warn(e.message)
    if(backend==="WebGPU"&&location.hash!=="#webgl"){location.hash="webgl";location.reload()}
    else fail(e)
  }
  $('view').appendChild(renderer.domElement)
  input=controls(renderer.domElement,()=>playing,()=>+$('speed').value)
  started=true;configure()
  if(failed)return
  addEventListener('resize',configure)
  $('start').disabled=false;$('start').textContent='Enter training  →'
  $('start').onclick=enter
  $('reset').onclick=()=>{input.clear(true);sim.reset();previousSpeed=0;capture.clear();avatar.reset();enter()}
  $('exit').onclick=()=>menu(false)
  $('pause').onclick=()=>menu()
  addEventListener('keydown',e=>{if(e.code==='Escape'){if(playing)menu();else if(!$('settings').hidden)showSettings(false)}})
  addEventListener('blur',()=>{if(playing)menu()})
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)menu()})
  document.addEventListener('pointerlockchange',()=>{if(playing&&!document.pointerLockElement)menu()})
}
boot().catch(fail)
