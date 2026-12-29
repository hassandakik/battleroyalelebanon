import {readFileSync} from 'node:fs'
// The public address of the room server, or '' while online rooms are closed.
// It is written into the hosted pages at build time only; the offline pages
// and the room server's own pages keep relative addresses.
export function roomServer(value=process.env.BRL_ROOM_SERVER||JSON.parse(readFileSync('online.json','utf8')).server){
 if(!value)return ''
 if(!value.startsWith('https://')||new URL(value).origin!==value)throw Error('online.json needs a plain https address or null')
 return value
}
const paths=/(["'`])(\/(?:match|lobby-status|featured))\1/g
export function connect(code,server,expected){
 let found=0
 const result=code.replace(paths,(_,quote,path)=>{found++;return quote+server+path+quote})
 if(found!==expected)throw Error('Expected '+expected+' room addresses, found '+found)
 return server?result:code
}
export const disconnect=(code,server)=>server?code.replaceAll(server+'/','/'):code
export const openPage=(html,server)=>server?html.replace('name="rooms" content="off"','name="rooms" content="on"'):html
