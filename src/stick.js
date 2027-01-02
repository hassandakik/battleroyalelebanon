import {clearOffset} from './arrange.js'
// Radial dead zone: subtract its radius instead of jumping from zero to
// full displacement at its edge. Shared by both touch control systems.
export function stickVector(x,z,travel){
 const length=Math.hypot(x,z),dead=Math.min(5,travel/4)
 if(length<=dead)return [0,0]
 const gain=Math.min(1,(length-dead)/(travel-dead))/length
 return [x*gain,z*gain]
}
export function stickSprint(a,b,was){return Math.hypot(a,b)>(was?.82:.94)}
// The movement pad either stays where it is or comes to the thumb.
export const stickModes=['Stays in place','Follows the thumb']
export const follows=mode=>mode===stickModes[1]
// "Follows the thumb": how far to move the pad, whose box is `r`, so that its
// middle comes under a thumb at (x,y). It stays in the left half of a screen
// of w by h, inside the safe edges [left,top,right,bottom] and clear of the
// boxes of the other controls. Null when the thumb is on the right half or
// there is no room.
export function thumbPad(r,x,y,w,h,[left,top,,bottom]=[0,0,0,0],occupied=[]){
 if(!(x<w/2))return null
 return clearOffset(r,x-(r.left+r.right)/2,y-(r.top+r.bottom)/2,w,h,[left,top,w/2,bottom],occupied)
}
