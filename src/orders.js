// Validation for one browser's movement commands.
import {limits,goods,services,throws} from './loadout.js'
import {calls,callKey} from './calls.js'
const actions=new Set(['reload','heal','plate','take','crouch','prone','vault','ride','seat','recover','door','swap',...throws,'sidearm','knife','slot:0','slot:1','slot:2','reorder','shed:0','shed:1',...Object.keys(limits).map(k=>'drop:'+k),...Object.keys(goods).map(k=>'buy:'+k),'buy:mate',...Object.keys(services).map(k=>'buy:'+k),...calls.map(callKey)])
export function valid(c){
 return !!c&&typeof c==='object'&&Number.isSafeInteger(c.n)&&c.n>0&&[c.a,c.b].every(v=>Number.isFinite(v)&&Math.abs(v)<=1)&&
   Number.isFinite(c.y)&&Math.abs(c.y)<1e4&&Number.isInteger(c.f)&&c.f>=0&&c.f<32&&
   (c.k===undefined||Array.isArray(c.k)&&c.k.length<=6&&c.k.every(k=>actions.has(k)))&&
   (c.d===undefined||Array.isArray(c.d)&&c.d.length===3&&c.d.every(Number.isFinite)&&Math.abs(Math.hypot(...c.d)-1)<.01)
}
export function check(data){
 if(!data||!Array.isArray(data.commands)||data.commands.length>150||!data.commands.every(valid))throw Error('Invalid commands')
}
