import test from 'node:test'
import assert from 'node:assert/strict'
import {themes,due,hertz,music} from '../src/music.js'

test('both themes are well-formed loops of original note data',()=>{
 assert.deepEqual(Object.keys(themes),['menu','match'])
 for(const [name,theme] of Object.entries(themes)){
   assert.ok(theme.bpm>=40&&theme.bpm<=140&&theme.beats%4===0,name)
   let count=0
   for(const part of theme.parts){
     assert.ok(['pluck','bass','pad','dum','tak'].includes(part.voice),name+' '+part.voice)
     assert.ok(part.gain>0&&part.gain<=.3,'no part can clip on its own')
     for(const [beat,pitch,length] of part.notes){
       count++
       assert.ok(beat>=0&&beat<theme.beats&&length>0&&beat+length<=theme.beats+1e-9,name+' note inside the loop '+[beat,pitch,length])
       if(part.voice!=='dum'&&part.voice!=='tak')assert.ok(Number.isInteger(pitch)&&pitch>=36&&pitch<=76,name+' pitch '+pitch)
     }
   }
   assert.equal(due(theme,0,theme.beats*60/theme.bpm).length,count)
 }
 // The menu tune keeps to one seven-note scale on D; the match bed is slower and sparser.
 const scale=new Set([2,3,6,7,9,10,0])
 for(const part of themes.menu.parts)if(part.voice==='pluck')for(const [,pitch] of part.notes)assert.ok(scale.has(pitch%12),'pitch '+pitch)
 const perSecond=t=>due(t,0,t.beats*60/t.bpm).length/(t.beats*60/t.bpm)
 assert.ok(themes.match.bpm<themes.menu.bpm&&perSecond(themes.match)<perSecond(themes.menu)/4)
 assert.ok(themes.match.parts.every(p=>p.voice!=='tak'))
 assert.ok(Math.abs(hertz(69)-440)<1e-9&&Math.abs(hertz(57)-220)<1e-9)
})
test('a loop is scheduled window by window with every note played exactly once',()=>{
 for(const theme of Object.values(themes)){
   const loop=theme.beats*60/theme.bpm,whole=due(theme,0,loop*3)
   assert.equal(whole.length,due(theme,0,loop).length*3)
   for(let i=1;i<whole.length;i++)assert.ok(whole[i].at>=whole[i-1].at)
   // Uneven windows, as a timer would make them.
   const pieces=[]
   let from=0,seed=7
   while(from<loop*3){
     seed=(Math.imul(seed,1664525)+1013904223)>>>0
     const to=Math.min(loop*3,from+.05+seed/4294967296*.7)
     pieces.push(...due(theme,from,to));from=to
   }
   assert.deepEqual(pieces.map(n=>[n.at,n.voice,n.pitch]).sort((a,b)=>a[0]-b[0]||(a[1]+a[2]<b[1]+b[2]?-1:1)),whole.map(n=>[n.at,n.voice,n.pitch]).sort((a,b)=>a[0]-b[0]||(a[1]+a[2]<b[1]+b[2]?-1:1)))
   // The second loop repeats the first.
   const first=due(theme,0,loop),second=due(theme,loop,loop*2)
   assert.deepEqual(second.map(n=>[Math.round((n.at-loop)*1e6),n.pitch]),first.map(n=>[Math.round(n.at*1e6),n.pitch]))
   assert.deepEqual(due(theme,5,5),[]);assert.deepEqual(due(theme,5,4),[])
 }
})
// A stand-in audio context that records what is created and when it sounds.
function studio(){
 const made=[],param=()=>({value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(v){this.target=v}})
 const node=kind=>{const n={kind,gain:param(),frequency:param(),connect(to){n.to=to;return to},disconnect(){n.gone=true},start(t){n.at=t},stop(){}};made.push(n);return n}
 let contexts=0
 class Context{
   constructor(){contexts++;this.currentTime=10;this.sampleRate=8000;this.state='running';this.destination={kind:'out'}}
   createGain(){return node('gain')}
   createOscillator(){return node('osc')}
   createBufferSource(){return node('noise')}
   createBiquadFilter(){return node('filter')}
   createBuffer(c,n){return {getChannelData:()=>new Float32Array(n)}}
   resume(){this.state='running';return Promise.resolve()}
 }
 return {Context,made,contexts:()=>contexts}
}
test('music is silent and costs nothing until its slider is raised, then follows the scene',()=>{
 const s=studio(),slider={value:'0'},readout={textContent:''},timers=[],page={hidden:false}
 let scene='menu',context
 const Context=class extends s.Context{constructor(){super();context=this}}
 const m=music(slider,readout,()=>scene,{Context,every:fn=>{timers.push(fn);return timers.length},cancel:id=>{timers[id-1]=null},page,listen(){}})
 m.refresh()
 assert.equal(readout.textContent,'Off');assert.equal(s.contexts(),0);assert.equal(timers.length,0);assert.equal(m.playing,null)
 slider.value='40';slider.oninput()
 assert.equal(readout.textContent,'40%');assert.equal(s.contexts(),1);assert.equal(timers.filter(Boolean).length,1)
 assert.equal(m.playing,'menu')
 const sounded=()=>s.made.filter(n=>n.at!==undefined).length
 const first=sounded()
 assert.ok(first>0,'the first notes are scheduled at once')
 // Nothing is scheduled twice while the clock stands still; more follows as it runs.
 m.tick();assert.equal(sounded(),first)
 context.currentTime+=2;m.tick()
 assert.ok(sounded()>first)
 assert.ok(s.made.filter(n=>n.at!==undefined).every(n=>n.at>=10),'never in the past')
 // Into a match: the menu theme fades and the calmer bed starts from its first bar.
 scene='match';m.tick()
 assert.equal(m.playing,'match')
 // A hidden page, the device test (no scene) and a zero slider are all silent.
 page.hidden=true;m.tick();assert.equal(m.playing,null)
 page.hidden=false;m.tick();assert.equal(m.playing,'match')
 scene=null;m.tick();assert.equal(m.playing,null)
 scene='menu';m.tick();assert.equal(m.playing,'menu')
 const before=sounded()
 slider.value='0';m.refresh()
 assert.equal(readout.textContent,'Off');assert.equal(m.playing,null);assert.equal(timers.filter(Boolean).length,0)
 context.currentTime+=5;m.tick();assert.equal(sounded(),before,'nothing more is scheduled once muted')
 assert.equal(s.contexts(),1,'one context for the life of the page')
})
test('music without Web Audio turns itself off quietly',()=>{
 const slider={value:'50'},readout={textContent:''}
 const m=music(slider,readout,()=>'menu',{Context:undefined,every(){throw Error('no timer')},cancel(){},page:{},listen(){}})
 m.refresh()
 assert.equal(slider.value,0);assert.equal(readout.textContent,'Sound unavailable');assert.equal(m.playing,null)
})
