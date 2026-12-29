import {buildSync} from 'esbuild'
import {connect,openPage} from './room-server.js'
import {readFileSync,statSync,writeFileSync} from 'node:fs'
export function lobbyPage(build,game='game.html',server=''){
 const script=buildSync({entryPoints:['src/lobby.js'],bundle:true,write:false,format:'esm',target:'es2020',minify:true,legalComments:'none'}).outputFiles[0].text
 return readFileSync('lobby.html','utf8').replaceAll('__BUILD__',build).replaceAll('__GAME__',game)
   .replace('<script type="module" src="/src/lobby.js"></script>','<script type="module">'+connect(script,server,2).replaceAll(/<\/script/gi,'<\\/script')+'</script>')
}
export function installLobby(build,server=''){
 const page=readFileSync('dist/index.html','utf8'),engine=page.match(/<script type="module" crossorigin src="\.\/(assets\/[\w-]+\.js)">/)?.[1]
 if(!engine)throw Error('Engine asset missing')
 const entry=file=>file+' '+statSync('dist/'+file).size
 writeFileSync('dist/game.html',openPage(page,server).replace('</body>','<script type="module" src="./drop-planner.js"></script></body>'))
 writeFileSync('dist/index.html',openPage(lobbyPage(build,'game.html',server),server).replace('<body','<body data-engine="'+entry(engine)+'" data-south="'+entry('south.bin')+'" data-national="'+entry('lebanon.bin')+'"'))
}
