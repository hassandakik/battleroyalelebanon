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
 return {menu,mode:area>=0?'District':['Royale','TDM','FFA','Control','Circuit'].includes(mode)?mode:'Royale',
   size:size>=1&&size<=4&&Number.isInteger(size)?size:1,skill:p.has('skill')&&[0,1,2].includes(skill)?skill:1}
}
