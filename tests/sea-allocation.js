// Measure typed geometry buffers only. Neither GPU memory nor total heap.
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {coast} from '../src/coast.js'
import {aggregate} from '../src/surfaces.js'
import {climate} from '../src/climate.js'

const scene=new T.Scene(),camera=new T.PerspectiveCamera()
scene.fog=new T.FogExp2()
const advance=climate()
const draw=coast(scene,20,true,aggregate(256).bump)
const sea=scene.getObjectByName('Sea')
const bytes=g=>Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,g.index.array.byteLength)
const initial=sea.geometry
const tick=tier=>draw(advance(.016,'Noon','Clear'),camera,tier)
tick('Low')
const cheap=sea.geometry
tick('High')
const detailed=sea.geometry
console.log({initial:bytes(initial),low:bytes(cheap),waves:bytes(detailed)})
assert.ok(initial===cheap,'The detailed sea grid was created before High or Medium was requested')
assert.ok(bytes(cheap)<=12320&&bytes(detailed)<=1634336)
for(let i=0;i<30;i++){
 camera.position.set(40*i,25,-40*i)
 tick('Low')
 assert.ok(sea.geometry===cheap)
 assert.ok(Math.abs(sea.position.x-camera.position.x)<=32&&Math.abs(sea.position.z-camera.position.z)<=32)
 tick(i%2?'Medium':'High')
 assert.ok(sea.geometry===detailed)
}
