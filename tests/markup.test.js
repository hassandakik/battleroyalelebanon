import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
// A second id="outfit" once shadowed the settings control and stopped every
// fresh browser at boot. getElementById silently returns the first match.
for(const page of ['index.html','lobby.html'])test(page+' has unique element ids and resolvable script lookups',()=>{
 const html=readFileSync(new URL('../'+page,import.meta.url),'utf8')
 const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1])
 assert.deepEqual(ids.filter((id,i)=>ids.indexOf(id)!==i),[])
 const source=readFileSync(new URL('../src/'+(page==='index.html'?'main':'lobby')+'.js',import.meta.url),'utf8')
 const used=new Set([...source.matchAll(/\$\('([A-Za-z]+)'\)/g)].map(m=>m[1]))
 assert.deepEqual([...used].filter(id=>!ids.includes(id)),[])
})
test('the operator outfit setting offers every selectable outfit before scripts run',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
 const select=html.match(/<select id="outfit">(.*?)<\/select>/)[1]
 assert.deepEqual([...select.matchAll(/<option>([^<]+)/g)].map(m=>m[1]),['Cedar','Coast','Dune'])
})
