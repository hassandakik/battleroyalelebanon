import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
const hash=createHash('sha256')
for(const file of ['NOTICES.txt','index.html','style.css','package-lock.json','preview.js','vite.config.js','public/south.bin',...readdirSync('src').sort().map(f=>'src/'+f)]){
  hash.update(file).update(readFileSync(file))
}
const build=hash.digest('hex').slice(0,16)
// Rapier compat ships an uncompressed base64 copy of its WASM. Replace
// only the pinned initializer argument, leaving every physics byte intact.
function packPhysics(){
  let packed=false
  return {
    name:'pack-physics',apply:'build',enforce:'pre',
    buildStart(){packed=false},
    transform(code,id){
      if(!id.endsWith('/@dimforge/rapier3d-compat/rapier.mjs'))return
      const wasm=readFileSync('node_modules/@dimforge/rapier3d-compat/rapier_wasm3d_bg.wasm')
      const argument='Lg.toByteArray("'+wasm.toString('base64')+'").buffer'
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
export default {
  base:'./',
  plugins:[packPhysics(),{name:'build-id',transformIndexHtml:html=>html.replace('__BUILD__',build)}]
}
