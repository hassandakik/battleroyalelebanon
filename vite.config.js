import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
const hash=createHash('sha256')
for(const file of ['index.html','style.css','package-lock.json','preview.js','vite.config.js','public/south.bin',...readdirSync('src').sort().map(f=>'src/'+f)]){
  hash.update(file).update(readFileSync(file))
}
const build=hash.digest('hex').slice(0,16)
export default {
  base:'./',
  plugins:[{name:'build-id',transformIndexHtml:html=>html.replace('__BUILD__',build)}]
}
