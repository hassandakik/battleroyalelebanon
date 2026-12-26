// Exercise the real match UI with an early elimination in a test-only Vite build.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const gpu=process.env.GPU==='1'
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{
 name:'spectator-fixture',
 transform(code,id){
   if(id.endsWith('/src/main.js'))return code+'\nwindow.getGame=()=>game;seed=123'
 }
}]})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:[
 '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
]})
try{
 const errors=[]
 const p=await browser.newPage({viewport:{width:390,height:760},hasTouch:true})
 p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({period:'Noon',quality:'Low',mode:'Touch'})))
 await p.goto(server.resolvedUrls.local[0]+'?area=0')
 await p.waitForSelector('#royale:enabled',{timeout:60000})
 await p.selectOption('#royaleSquad','4')
 await p.tap('#royale')
 await p.waitForSelector('#matchStatus:visible')
 const ids=await p.evaluate(()=>{
   const game=getGame(),fight=game.fight()
   fight.me().hp=0
   Object.assign(game.combat.state,{eliminated:true,hp:0})
   return fight.mates().map(m=>m.id)
 })
 assert.equal(ids.length,3)
 async function check(id){
   await p.waitForFunction(id=>document.querySelector('#matchStatus').textContent.includes('Watching '+id+' ·'),id)
   const state=await p.evaluate(async()=>{
     const {geographic,places,plan}=await import('/src/geo.js')
     const site=plan(places[0]),q=getGame().fight().spectate().view
     return {address:document.querySelector('#address').textContent,
       expected:geographic(site.place,q.x+site.origin.x,q.z+site.origin.z).map(v=>v.toFixed(4)).join(' / ')}
   })
   assert.ok(state.address.endsWith(state.expected),JSON.stringify(state))
   for(const id of ['trigger','reticle','stick','jump','use','vitals'])assert.equal(await p.isVisible('#'+id),false,id)
 }
 await check(ids[0])
 await p.tap('#watchNext')
 await check(ids[1])
 await p.keyboard.press('y')
 await check(ids[2])
 await p.screenshot({path:'/tmp/watch'+gpu+'.png'})
 await p.evaluate(()=>{
   const f=getGame().fight()
   f.mates().slice(1).forEach(m=>m.hp=0)
 })
 await check(ids[0])
 assert.ok(await p.isHidden('#watchNext'))
 await p.tap('#pause')
 await p.tap('#reset')
 await p.waitForSelector('#trigger:visible')
 assert.ok(await p.isVisible('#stick'))
 assert.ok(await p.isHidden('#watchNext'))
 assert.deepEqual(errors,[])
 console.log('Spectator radar, touch and keyboard switching, survivor selection and restart passed',gpu)
}finally{await browser.close();await server.close()}
