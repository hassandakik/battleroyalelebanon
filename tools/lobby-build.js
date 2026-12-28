import {buildSync} from 'esbuild'
import {readFileSync,writeFileSync} from 'node:fs'
export function lobbyPage(build,game='game.html'){
 const script=buildSync({entryPoints:['src/lobby.js'],bundle:true,write:false,format:'esm',target:'es2020',minify:true,legalComments:'none'}).outputFiles[0].text
 return readFileSync('lobby.html','utf8').replaceAll('__BUILD__',build).replaceAll('__GAME__',game)
   .replace('<script type="module" src="/src/lobby.js"></script>','<script type="module">'+script.replaceAll(/<\/script/gi,'<\\/script')+'</script>')
}
export function installLobby(build){
 writeFileSync('dist/game.html',readFileSync('dist/index.html','utf8').replace('</body>','<script type="module" src="./drop-planner.js"></script></body>'))
 writeFileSync('dist/index.html',lobbyPage(build))
}
