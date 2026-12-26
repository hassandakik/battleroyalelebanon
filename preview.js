import {readFileSync,writeFileSync} from 'node:fs'
const read=path=>readFileSync(path,'utf8')
const html=read('dist/index.html')
 .replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/,(_,src)=>
   '<script type="module">'+read('dist/'+src).replaceAll(/<\/script/gi,'<\\/script')+'</script>')
 .replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/,(_,src)=>'<style>'+read('dist/'+src)+'</style>')
 .replace('</body>',()=>'<pre hidden>'+read('NOTICES.txt').replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre></body>')
writeFileSync('dist/Lebanon-Training.html',html)
