import {installLobby,lobbyPage} from './tools/lobby-build.js'
import {original,browserPhysics} from './tools/physics-build.js'
import {encodeDistricts} from './src/district-pack.js'
import {data,strip} from './src/district-data.js'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
const hash=createHash('sha256')
for(const file of ['NOTICES.txt','index.html','lobby.html','tools/lobby-build.js','style.css','package-lock.json','preview.js','vite.config.js','tools/physics-build.js','tools/south-boot.js','tools/south-pack.js','tools/south-stream.js','tools/south-tokens.js','public/south.bin','public/lebanon.bin','public/drop-planner.js',...readdirSync('src').sort().map(f=>'src/'+f)]){
  hash.update(file).update(readFileSync(file))
}
const build=hash.digest('hex').slice(0,16)
// Rapier compat ships an uncompressed base64 copy of its WASM. Replace
// only the pinned initializer argument with the verified browser subset.
function packPhysics(){
  let packed=false
  return {
    name:'pack-physics',apply:'build',enforce:'pre',
    buildStart(){packed=false},
    async transform(code,id){
      if(!id.endsWith('/@dimforge/rapier3d-compat/rapier.mjs'))return
      const wasm=await browserPhysics()
      const argument='Lg.toByteArray("'+original.toString('base64')+'").buffer'
      const at=code.indexOf(argument)
      if(at<0||code.indexOf(argument,at+1)>=0)this.error('Review the Rapier compat initializer before packaging')
      const data=gzipSync(wasm,{level:9}).toString('base64')
      packed=true
      return 'import {unpack,fromBase64} from "/src/unpack.js";\n'+code.slice(0,at)+
        '{module_or_path:unpack(fromBase64("'+data+'"))}'+code.slice(at+argument.length)
    },
    buildEnd(error){if(!error&&!packed)this.error('Missing packed Rapier module')}
  }
}
function packDistricts(){
  return {
    name:'pack-districts',apply:'build',enforce:'pre',
    transform(code,id){
      if(!id.endsWith('/src/district-data.js'))return
      const bytes=gzipSync(encodeDistricts(data,strip),{level:9}).toString('base64')
      return `import {fromBase64} from './unpack.js'
        import {gunzipSync} from 'three/addons/libs/fflate.module.js'
        import {decodeDistricts} from './district-pack.js'
        export const [data,strip]=decodeDistricts(gunzipSync(fromBase64("${bytes}")))`
    }
  }
}
export default {
  base:'./',
  plugins:[packDistricts(),packPhysics(),{name:'build-id',transformIndexHtml:(html,ctx)=>html.replace('__BUILD__',build).replace('</body>',ctx.server?'<script type="module" src="/drop-planner.js"></script></body>':'</body>'),
    configureServer(server){
      server.middlewares.use((req,res,next)=>{
        if(req.method!=='GET'||!['/','/lobby.html'].includes(req.url))return next()
        res.setHeader('Content-Type','text/html; charset=utf-8')
        res.end(lobbyPage(build,'/index.html'))
      })
    }},{name:'lobby-output',apply:'build',closeBundle(){installLobby(build)}}]
}
