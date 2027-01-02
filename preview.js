import {packSouth} from './tools/south-pack.js'
import {gunzipSync} from 'node:zlib'
import {encodeMap} from './src/map-codec.js'
import {readFileSync,writeFileSync} from 'node:fs'
const read=path=>readFileSync(path,'utf8')
const html=read('dist/game.html')
 .replace('<script type="module" src="./drop-planner.js"></script>','')
 .replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/,(_,src)=>
   '<script type="module">'+read('dist/'+src).replaceAll(/<\/script/gi,'<\\/script')+'</script>')
 .replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/,(_,src)=>'<style>'+read('dist/'+src)+'</style>')
 .replace('</body>',()=>'<pre hidden>'+read('NOTICES.txt').replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre></body>')
 // The photo textures of the landmarks and the snow come before them, in
 // lines as well: the game asks for them once the first screen is up.
 .replace('</body>',()=>'<script type="text/plain" id="skins">'+readFileSync('public/skins.bin').toString('base64').match(/.{1,4096}/g).join('\n')+'</script></body>')
 // The realistic characters ride at the very end of the page, after
 // everything the first screen needs. The game reads them once it is up.
 // In lines, so that no stretch of it can be taken for a packed payload.
 .replace('</body>',()=>'<script type="text/plain" id="cast">'+readFileSync('public/cast.bin').toString('base64').match(/.{1,4096}/g).join('\n')+'</script></body>')
writeFileSync('dist/Lebanon-Training.html',html)
// The connected map ships as a second standalone page with its data inside.
const region=encodeMap(gunzipSync(readFileSync('public/south.bin')))
const south=html.replace('<title>LAST 961 | Battle Royale Lebanon</title>','<title>LAST 961 | South Lebanon</title>')
 .replace('<script type="module">',()=>'<script type="text/plain" id="region">'+Buffer.from(region).toString('base64')+'</script><script type="module">')
writeFileSync('dist/Lebanon-South.html',await packSouth(south))

// Match the root lobby's entry links to the standalone pages. They carry
// the engine themselves, so the lobby has nothing to download ahead.
// The app manifest, icons and service worker belong to the static site only.
writeFileSync('dist/index.html',read('dist/index.html').replace('href="game.html"','href="Lebanon-Training.html"').replace(/<body data-engine[^>]*>/,'<body>')
 .replace(/<link rel="manifest".*apple-touch-icon\.png">\n?/,''))
