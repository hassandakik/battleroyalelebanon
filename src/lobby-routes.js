export function lobbyStatus(data){
 if(data?.version!==1||!['players','waiting','active'].every(k=>Number.isInteger(data[k])&&data[k]>=0&&data[k]<=256)||data.waiting>data.players||data.active>data.players)return null
 return data
}
export const roomCode=value=>/^[a-f0-9]{10}$/.test(value.trim().toLowerCase())?value.trim().toLowerCase():''
export function launchAddress(base,game,{area,mode,size,skill,menu}){
 const url=new URL(game==='Lebanon-Training.html'&&area>=100&&area<112?'Lebanon-South.html':game,base)
 if(area>=0)url.searchParams.set('area',area)
 url.searchParams.set('menu',menu)
 url.searchParams.set('mode',mode)
 url.searchParams.set('size',size)
 url.searchParams.set('skill',skill)
 return url
}

// Ignore malformed and unsupported URL intents; they never contain authority
// or initiate a network request. The game presents the normal configured menu.
export function launchIntent(search,area){
 const p=new URLSearchParams(search),menu=p.get('menu'),mode=p.get('mode'),size=Number(p.get('size')),skill=Number(p.get('skill'))
 if(!['bots','online','explore'].includes(menu))return null
 return {menu,mode:area>=0?'District':['Royale','TDM','FFA','Control','Circuit','Relay'].includes(mode)?mode:'Royale',
   size:size>=1&&size<=4&&Number.isInteger(size)?size:1,skill:p.has('skill')&&[0,1,2].includes(skill)?skill:1}
}

// Keep previous deployment preferences local and normalize stale or edited data.
export function areaScope(area){
 return area===-1?'arena':area>=0&&area<=26?'district':area>=100&&area<=111?'south':area>=200&&area<=226?'national':null
}
export const modes=['Royale','TDM','FFA','Control','Circuit','Relay']
export function deployment(value={}){
 const area=Number.isInteger(value.area)&&areaScope(value.area)?value.area:-1
 const arena=modes.includes(value.arena)?value.arena:'Royale'
 return {area,arena,mode:area===-1?arena:'District',size:[1,2,3,4].includes(value.size)?value.size:1,skill:[0,1,2].includes(value.skill)?value.skill:1}
}
