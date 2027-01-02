import {buildSync} from 'esbuild'
import {readFileSync,statSync,writeFileSync} from 'node:fs'
const bundle=(entry,options)=>buildSync({entryPoints:[entry],bundle:true,write:false,target:'es2020',minify:true,legalComments:'none',...options}).outputFiles[0].text
export function lobbyPage(build,game='game.html'){
 const script=bundle('src/lobby.js',{format:'esm'})
 return readFileSync('lobby.html','utf8').replaceAll('__BUILD__',build).replaceAll('__GAME__',game)
   .replace('<script type="module" src="/src/lobby.js"></script>','<script type="module">'+script.replaceAll(/<\/script/gi,'<\\/script')+'</script>')
}
// The service worker carries the build id, so every deployment installs a
// new worker with a new cache. It must sit at the site root to cover it.
export const workerScript=build=>bundle('src/sw.js',{format:'iife',define:{__BUILD__:JSON.stringify(build)}})
export const installScript=()=>bundle('src/install.js',{format:'esm'})
// The lobby's online extras. Only a room server's page ever imports them.
export const onlineScript=()=>bundle('src/lobby-online.js',{format:'esm'})
export function installLobby(build){
 const page=readFileSync('dist/index.html','utf8'),engine=page.match(/<script type="module" crossorigin src="\.\/(assets\/[\w-]+\.js)">/)?.[1]
 if(!engine)throw Error('Engine asset missing')
 const entry=file=>file+' '+statSync('dist/'+file).size
 writeFileSync('dist/game.html',page.replace('</body>','<script type="module" src="./drop-planner.js"></script></body>'))
 writeFileSync('dist/index.html',lobbyPage(build).replace('<body','<body data-engine="'+entry(engine)+'" data-south="'+entry('south.bin')+'" data-national="'+entry('lebanon.bin')+'"'))
 writeFileSync('dist/sw.js',workerScript(build));writeFileSync('dist/install.js',installScript())
 writeFileSync('dist/lobby-online.js',onlineScript())
}
