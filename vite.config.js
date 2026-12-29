import {installLobby,lobbyPage} from './tools/lobby-build.js'
import {roomServer,connect} from './tools/room-server.js'
import {original,browserPhysics} from './tools/physics-build.js'
import {encodeDistricts} from './src/district-pack.js'
import {data,strip} from './src/district-data.js'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
const hash=createHash('sha256'),server=roomServer()
for(const file of ['NOTICES.txt','index.html','lobby.html','tools/lobby-build.js','tools/room-server.js','style.css','package-lock.json','preview.js','vite.config.js','tools/physics-build.js','tools/south-boot.js','tools/south-pack.js','tools/south-stream.js','tools/south-tokens.js','public/south.bin','public/lebanon.bin','public/drop-planner.js',...readdirSync('src').sort().map(f=>'src/'+f)]){
  hash.update(file).update(readFileSync(file))
}
if(server)hash.update(server)
const build=hash.digest('hex').slice(0,16)
// Keep large immutable base64 payloads out of the parser and minifier.
// The digest-bearing markers participate in Rollup's chunk hash; only
// substitute the exact expected string after minification. The package
// verifier compares both embedded byte streams with the pinned originals.
function embed(blob){
  const marker='BRL_PAYLOAD_'+createHash('sha256').update(blob).digest('hex')
  return {marker,inject(bundle){
    let occurrences=0
    for(const file of Object.values(bundle))if(file.type==='chunk'){
      const matches=file.code.split(marker)
      occurrences+=matches.length-1
      if(matches.length>1)file.code=matches.join(blob)
    }
    if(occurrences!==1)throw Error('Missing or duplicate embedded game payload')
  }}
}
function packPhysics(){
  let packed=false,payload
  return {
    name:'pack-physics',apply:'build',enforce:'pre',
    async buildStart(){packed=false;payload=embed(gzipSync(await browserPhysics(),{level:9}).toString('base64'))},
    transform(code,id){
      if(!id.endsWith('/@dimforge/rapier3d-compat/rapier.mjs'))return
      const argument='Lg.toByteArray("'+original.toString('base64')+'").buffer'
      const at=code.indexOf(argument)
      if(at<0||code.indexOf(argument,at+1)>=0)this.error('Review the Rapier compat initializer before packaging')
      packed=true
      return 'import {unpack,fromBase64} from "/src/unpack.js";\n'+code.slice(0,at)+
        '{module_or_path:unpack(fromBase64("'+payload.marker+'"))}'+code.slice(at+argument.length)
    },
    buildEnd(error){if(!error&&!packed)this.error('Missing packed Rapier module')},
    generateBundle:{order:'post',handler(_,bundle){payload.inject(bundle)}}
  }
}
function packDistricts(){
  let payload
  return {
    name:'pack-districts',apply:'build',enforce:'pre',
    transform(code,id){
      if(!id.endsWith('/src/district-data.js'))return
      payload=embed(gzipSync(encodeDistricts(data,strip),{level:9}).toString('base64'))
      return `import {fromBase64} from './unpack.js'
        import {gunzipSync} from 'three/addons/libs/fflate.module.js'
        import {decodeDistricts} from './district-pack.js'
        export const [data,strip]=decodeDistricts(gunzipSync(fromBase64("${payload.marker}")))`
    },
    generateBundle:{order:'post',handler(_,bundle){payload.inject(bundle)}}
  }
}
export default {
  base:'./',
  plugins:[{name:'room-server',apply:'build',enforce:'pre',transform(code,id){
    if(id.endsWith('/src/rooms.js')||id.endsWith('/src/deploy.js'))return {code:connect(code,server,1),map:null}
  }},packDistricts(),packPhysics(),{name:'build-id',transformIndexHtml:(html,ctx)=>html.replace('__BUILD__',build).replace('</body>',ctx.server?'<script type="module" src="/drop-planner.js"></script></body>':'</body>'),
    configureServer(server){
      server.middlewares.use((req,res,next)=>{
        if(req.method!=='GET'||!['/','/lobby.html'].includes(req.url))return next()
        res.setHeader('Content-Type','text/html; charset=utf-8')
        res.end(lobbyPage(build,'/index.html'))
      })
    }},{name:'lobby-output',apply:'build',writeBundle(){installLobby(build,server)}}]
}
