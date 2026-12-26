import {WebGPURenderer,PerspectiveCamera} from 'three/webgpu'
import {city} from './world.js'
import {ready,simulation,step} from './physics.js'
import {controls} from './input.js'
import {preset,adjust,resolution} from './quality.js'

const $=id=>document.getElementById(id)
const options=['quality','mode','speed','stats']
const key='brl.preferences.1'
let saved={}
try{saved=JSON.parse(localStorage.getItem(key))||{}}catch{}
for(const id of options){
  const field=$(id)
  if(id==='stats')field.checked=saved.stats===true
  else if(saved[id]!=null){
    field.value=saved[id]
    if(!field.value)field.selectedIndex=0
  }
  field.onchange=()=>{
    saved[id]=id==='stats'?field.checked:field.value
    try{localStorage.setItem(key,JSON.stringify(saved))}catch{}
    configure()
  }
}
$('open').onclick=()=>{$('home').hidden=true;$('settings').hidden=false}
$('back').onclick=()=>{$('home').hidden=false;$('settings').hidden=true}
let renderer,sim,input,scene,playing=false,paused=false,tier,backend,scale=1
const camera=new PerspectiveCamera(70,1,.05,650)
function touch(){return $('mode').value==='Touch'||$('mode').value==='Auto'&&matchMedia('(pointer:coarse)').matches}
function resize(){
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
  renderer.setPixelRatio(scale*resolution(innerWidth,innerHeight,devicePixelRatio,tier))
  renderer.setSize(innerWidth,innerHeight,false)
  if(!playing)render()
}
function configure(){
  if(!renderer||!scene)return
  tier=$('quality').value==='Auto'?preset(navigator):$('quality').value
  scale=1
  $('mobile').hidden=!touch();$('metrics').hidden=!$('stats').checked
  $('info').textContent=[backend,tier,touch()?'Touch':'Keyboard + mouse'].join('  /  ')
  resize()
}
function render(){
  if(playing||paused){
    const p=sim.position()
    camera.position.set(p.x,p.y+.68,p.z)
    input.orient(camera)
  }else{
    camera.position.set(-3,5,13);camera.rotation.set(-.13,.045,0,'YXZ')
  }
  renderer.render(scene,camera)
}
let last=0,acc=0,frames=0,since=0
function frame(now){
  if(!playing)return
  acc+=Math.min(.1,(now-last)/1000);last=now
  while(acc>=step){input.update(sim);acc-=step}
  render();frames++
  if(now-since>=1500){
    const fps=Math.round(frames*1000/(now-since))
    frames=0;since=now
    $('metrics').textContent=backend+' · '+fps+' FPS · '+Math.round(scale*100)+'%'
    const next=adjust(scale,fps,1)
    if($('quality').value==='Auto'&&next!==scale){scale=next;resize()}
  }
  loop=requestAnimationFrame(frame)
}
let loop
function enter(){
  if(playing)return
  playing=true;paused=false
  $('panel').hidden=true;$('hud').hidden=false
  if(!touch())renderer.domElement.requestPointerLock?.()?.catch(()=>{})
  last=since=performance.now();frames=acc=0
  loop=requestAnimationFrame(frame)
}
function menu(pause=true){
  cancelAnimationFrame(loop)
  playing=false;paused=pause
  if(document.pointerLockElement)document.exitPointerLock()
  input.clear(!pause)
  if(!pause)sim.reset()
  $('panel').hidden=false;$('hud').hidden=true
  $('reset').hidden=$('exit').hidden=!pause
  $('start').textContent=pause?'Resume':'Enter training  →'
  render()
}
function fail(){
  playing=false;cancelAnimationFrame(loop)
  $('panel').hidden=false;$('hud').hidden=true
  $('reset').hidden=$('exit').hidden=true
  $('start').disabled=false;$('start').textContent='Reload'
  $('start').onclick=()=>location.reload()
  $('info').textContent='Graphics unavailable. Enable WebGL 2 or WebGPU and reload.'
}
async function boot(){
  await ready
  $('start').textContent='Building skyline…'
  const level=city();scene=level.scene
  sim=simulation(level.solids)
  renderer=new WebGPURenderer({antialias:true,forceWebGL:!navigator.gpu||location.hash==="#webgl"})
  await renderer.init()
  backend=renderer.backend.isWebGPUBackend?'WebGPU':'WebGL 2'
  renderer.onDeviceLost=e=>{
    console.warn(e.message)
    if(backend==="WebGPU"&&location.hash!=="#webgl"){location.hash="webgl";location.reload()}
    else fail()
  }
  $('view').appendChild(renderer.domElement)
  input=controls(renderer.domElement,()=>playing,()=>+$('speed').value)
  configure()
  addEventListener('resize',configure)
  $('start').disabled=false;$('start').textContent='Enter training  →'
  $('start').onclick=enter
  $('reset').onclick=()=>{input.clear(true);sim.reset();enter()}
  $('exit').onclick=()=>menu(false)
  $('pause').onclick=()=>menu()
  addEventListener('keydown',e=>{if(playing&&e.code==='Escape')menu()})
  addEventListener('blur',()=>{if(playing)menu()})
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)menu()})
  document.addEventListener('pointerlockchange',()=>{if(playing&&!document.pointerLockElement)menu()})
}
boot().catch(e=>{console.error(e);fail()})
