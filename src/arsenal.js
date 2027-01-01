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
 pistol:{name:'Pistol',ammo:'ammo',mag:12,cool:11,reload:66,dmg:26,head:2,near:18,far:60,least:.5,kick:.034,tone:1.25,side:true}
}
// Wire and save order. Zero means an empty slot; append only.
export const order=[null,'carbine','smg','shotgun','dmr','sniper','lmg','pistol']
// A knife reaches this far in front and does this much.
export const knife={reach:2.3,dmg:55,cool:34}
export const fill={ammo:48,shell:12,heavy:15}
// A helmet takes a little over half of the extra a head shot would add.
export function damage(gun,distance,head=false,helmet=false){
 const {near,far,least}=gun,fade=distance<=near?1:Math.max(least,1-(1-least)*(distance-near)/(far-near))
 const base=gun.pellets?gun.dmg*Math.max(1,Math.round(gun.pellets*fade)):gun.dmg*fade
 return Math.max(1,Math.round(base*(head?helmet?1+(gun.head-1)*.45:gun.head:1)))
}

// The gun a player carries but does not hold, or null.
export const stowed=p=>p.back!==undefined?p.back:p.guns?(p.guns[0]===p.gun?p.guns[1]:p.guns[0])||null:null
