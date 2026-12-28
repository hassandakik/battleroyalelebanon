// Radial dead zone: subtract its radius instead of jumping from zero to
// full displacement at its edge. Shared by both touch control systems.
export function stickVector(x,z,travel){
 const length=Math.hypot(x,z),dead=Math.min(5,travel/4)
 if(length<=dead)return [0,0]
 const gain=Math.min(1,(length-dead)/(travel-dead))/length
 return [x*gain,z*gain]
}
export function stickSprint(a,b,was){return Math.hypot(a,b)>(was?.82:.94)}
