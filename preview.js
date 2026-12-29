import {roomServer,disconnect} from './tools/room-server.js'
import {packSouth} from './tools/south-pack.js'
import {gunzipSync} from 'node:zlib'
import {encodeMap} from './src/map-codec.js'
import {readFileSync,writeFileSync} from 'node:fs'
const server=roomServer()
// The standalone pages never call the public room server.
const read=path=>disconnect(readFileSync(path,'utf8'),server).replace('name="rooms" content="on"','name="rooms" content="off"')
const html=read('dist/game.html')
 .replace('<script type="module" src="./drop-planner.js"></script>','')
 .replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/,(_,src)=>
   '<script type="module">'+read('dist/'+src).replaceAll(/<\/script/gi,'<\\/script')+'</script>')
 .replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/,(_,src)=>'<style>'+read('dist/'+src)+'</style>')
 .replace('</body>',()=>'<pre hidden>'+read('NOTICES.txt').replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre></body>')
writeFileSync('dist/Lebanon-Training.html',html)
// The connected map ships as a second standalone page with its data inside.
const region=encodeMap(gunzipSync(readFileSync('public/south.bin')))
const south=html.replace('<title>LAST 961 | Battle Royale Lebanon</title>','<title>LAST 961 | South Lebanon</title>')
 .replace('<script type="module">',()=>'<script type="text/plain" id="region">'+Buffer.from(region).toString('base64')+'</script><script type="module">')
writeFileSync('dist/Lebanon-South.html',await packSouth(south))

// Match the root lobby's entry links to the standalone pages. They carry
// the engine themselves, so the lobby has nothing to download ahead.
writeFileSync('dist/index.html',read('dist/index.html').replace('href="game.html"','href="Lebanon-Training.html"').replace(/<body data-engine[^>]*>/,'<body>'))
