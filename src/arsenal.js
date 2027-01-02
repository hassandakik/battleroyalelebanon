// Weapons shared by the range, the bots and the room server. Times are 60 Hz
// ticks. Damage holds to `near` metres, then eases to `least` of it at `far`,
// which is also where the shot ends.
export const guns={
 carbine:{name:'Carbine',ammo:'ammo',mag:24,cool:6,reload:102,dmg:34,head:2,near:40,far:110,least:.7,kick:.029,tone:1},
 smg:{name:'SMG',ammo:'ammo',mag:32,cool:4,reload:84,dmg:23,head:1.8,near:14,far:70,least:.5,kick:.016,tone:1.4},
 shotgun:{name:'Shotgun',ammo:'shell',mag:6,cool:46,reload:150,dmg:11,pellets:9,head:1.5,near:7,far:38,least:.12,cone:.035,kick:.09,tone:0.62},
 dmr:{name:'Marksman rifle',ammo:'heavy',mag:12,cool:17,reload:120,dmg:48,head:2.1,near:90,far:230,least:.8,kick:.05,zoom:2,tone:0.8},
 sniper:{name:'Sniper rifle',ammo:'heavy',mag:5,cool:80,reload:170,dmg:92,head:2.6,near:150,far:330,least:.85,kick:.12,zoom:4,tone:0.52},
 lmg:{name:'Machine gun',ammo:'ammo',mag:75,cool:5,reload:230,dmg:29,head:1.8,near:45,far:140,least:.65,kick:.022,tone:0.9},
 // Everyone carries the pistol in its own holster. It is never found or dropped.
 pistol:{name:'Pistol',ammo:'ammo',mag:12,cool:11,reload:66,dmg:26,head:2,near:18,far:60,least:.5,kick:.034,tone:1.25,side:true},
 // Later weapons borrow the shape of an earlier one (`look`) in their own colour.
 assault:{name:'Assault rifle',ammo:'ammo',mag:30,cool:5,reload:110,dmg:31,head:2,near:45,far:130,least:.7,kick:.026,tone:.95,look:'carbine',tint:0x4b4f3a},
 battle:{name:'Battle rifle',ammo:'heavy',mag:20,cool:8,reload:126,dmg:41,head:2,near:60,far:170,least:.75,kick:.044,tone:.78,look:'carbine',tint:0x5a4a32},
 pdw:{name:'Compact SMG',ammo:'light',mag:40,cool:3,reload:90,dmg:18,head:1.7,near:12,far:60,least:.5,kick:.013,tone:1.55,look:'smg',tint:0x47505c},
 auto12:{name:'Auto shotgun',ammo:'shell',mag:8,cool:20,reload:170,dmg:9,pellets:8,head:1.5,near:6,far:32,least:.12,cone:.042,kick:.075,tone:.68,look:'shotgun',tint:0x2f3336},
 scout:{name:'Scout rifle',ammo:'heavy',mag:6,cool:52,reload:140,dmg:72,head:2.4,near:120,far:280,least:.85,kick:.09,zoom:2,tone:.6,look:'dmr',tint:0x6a5b3c},
 bolt:{name:'Heavy sniper',ammo:'magnum',mag:4,cool:100,reload:190,dmg:118,head:2.5,near:180,far:400,least:.9,kick:.14,zoom:4,tone:.44,look:'sniper',tint:0x2c3330},
 // Sidearms found in the field take the pistol's holster.
 revolver:{name:'Revolver',ammo:'magnum',mag:6,cool:26,reload:120,dmg:58,head:2.2,near:22,far:80,least:.55,kick:.07,tone:.7,side:true,look:'pistol',tint:0x6b6f74},
 burst:{name:'Machine pistol',ammo:'light',mag:20,cool:4,reload:78,dmg:17,head:1.8,near:10,far:45,least:.5,kick:.024,tone:1.5,side:true,look:'pistol',tint:0x3b4238},
 hush:{name:'Quiet pistol',ammo:'light',mag:15,cool:10,reload:66,dmg:24,head:2,near:18,far:60,least:.5,kick:.03,tone:1.3,side:true,quiet:true,look:'pistol',tint:0x23272b}
}
// Wire and save order. Zero means an empty slot; append only.
export const order=[null,'carbine','smg','shotgun','dmr','sniper','lmg','pistol','assault','battle','pdw','auto12','scout','bolt','revolver','burst','hush']
// A knife reaches this far in front and does this much.
export const knife={reach:2.3,dmg:55,cool:34}
export const fill={ammo:48,shell:12,heavy:15,light:40,magnum:8}
// What a muzzle device does: a suppressor hides the shot from rivals and a
// flash hider hides its flash and steadies the weapon a little.
// A compensator only takes kick away and a choke narrows a shotgun's pattern:
// neither hides anything. Append only: the index goes out with every shot.
export const muzzles=[null,'silencer','hider','comp','choke']
// Beyond this many metres a bot that is hit cannot tell where from.
export const unheard=[0,40,110,Infinity,Infinity]
// Fittings by the place they take on a weapon. Several of one place may be
// carried; the first listed that suits the weapon in hand is the one in use.
export const slots={sight:['scope8','scope6','scope','scope3','optic','holo','dot'],muzzle:['silencer','choke','hider','comp'],grip:['grip','angled','stop'],mag:['quickext','clip','quick'],stock:['pad','lite']}
// The power of each sight.
export const powers={scope8:8,scope6:6,scope:4,scope3:3,optic:2,holo:1.75,dot:1.5}
// Which weapons a fitting suits. The oldest fittings go on anything.
const boxFed=(g,id)=>!g.pellets&&id!=='revolver',shouldered=g=>!g.side
const suits={scope8:g=>!!g.zoom,scope6:g=>!!g.zoom,scope3:g=>!g.side&&!g.pellets,choke:g=>!!g.pellets,comp:g=>!g.pellets&&!g.quiet,
 angled:shouldered,stop:shouldered,pad:shouldered,lite:shouldered,quick:boxFed,quickext:boxFed}
export const mounts=(item,id)=>suits[item]?!!guns[id]&&suits[item](guns[id],id):true
// A choked shotgun: a narrower pattern that holds together farther out.
const narrow=new Map()
export function choked(g){
 if(!narrow.has(g))narrow.set(g,{...g,cone:g.cone*.7,near:g.near*1.4,far:g.far*1.2})
 return narrow.get(g)
}
// What a fitting is worth to a bot: how much surer its aim and how much
// shorter the wait between its shots.
export const trim={dot:[1.03,1],holo:[1.04,1],optic:[1.05,1],scope3:[1.07,1],scope:[1.08,1],scope6:[1.1,1],scope8:[1.12,1],
 silencer:[1,1],hider:[1.03,1],comp:[1.05,1],choke:[1.08,1],grip:[1.06,1],angled:[1.04,.97],stop:[1.02,.95],
 clip:[1,.96],quick:[1,.93],quickext:[1,.9],pad:[1.05,1],lite:[1.03,1]}
// A helmet takes a little over half of the extra a head shot would add.
export function damage(gun,distance,head=false,helmet=false){
 const {near,far,least}=gun,fade=distance<=near?1:Math.max(least,1-(1-least)*(distance-near)/(far-near))
 const base=gun.pellets?gun.dmg*Math.max(1,Math.round(gun.pellets*fade)):gun.dmg*fade
 return Math.max(1,Math.round(base*(head?helmet?1+(gun.head-1)*.45:gun.head:1)))
}

// The gun a player carries but does not hold, or null.
export const stowed=p=>p.back!==undefined?p.back:p.guns?(p.guns[0]===p.gun?p.guns[1]:p.guns[0])||null:null
