// Verify all packaged runtime files before accepting local room connections.
// Keep the manifest digest separately when moving a copy to another computer.
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync,writeFileSync,lstatSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {inspect} from './recovery.js'

export function inventory(root){
 const list={}
 function collect(entry){
   const path=join(root,entry),stat=lstatSync(path)
   if(stat.isSymbolicLink())throw Error('Unexpected symlink '+entry)
   if(stat.isDirectory()){
     for(const file of readdirSync(path).sort())collect(entry+'/'+file)
   }else if(stat.isFile())list[entry]=hash(readFileSync(path))
   else throw Error('Unexpected file type '+entry)
 }
 for(const entry of ['dist','public','server','src','package.json','package-lock.json','node_modules','NOTICES.txt'])collect(entry)
 const pages=['Training','South'].map(name=>inspect(join(root,'dist','Lebanon-'+name+'.html')))
 if(pages[0].build!==pages[1].build)throw Error('Different standalone builds')
 if(!list['public/lebanon.bin']||!list['public/south.bin'])throw Error('Missing map')
 return {build:pages[0].build,files:list}
}
function hash(bytes){return createHash('sha256').update(bytes).digest('hex')}
export function verify(root,trusted){
 const manifest=readFileSync(join(root,'inventory.json'))
 if(hash(manifest)!==trusted)throw Error('Untrusted manifest')
 const expected=JSON.parse(manifest),current=inventory(root)
 if(JSON.stringify(expected)!==JSON.stringify(current))throw Error('Local game files changed')
 return current.build
}
import {pathToFileURL} from 'node:url'
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [op,folder,trusted]=process.argv.slice(2)
 const root=resolve(folder)
 if(op==='create'){
   const data=JSON.stringify(inventory(root),null,2)+'\n'
   writeFileSync(join(root,'inventory.json'),data,{flag:'wx'})
   console.log(hash(data))
 }else if(op==='verify')console.log('Verified local game',verify(root,trusted))
 else throw Error('Use create DIRECTORY or verify DIRECTORY TRUSTED_SHA256')
}
