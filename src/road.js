import {color,float,mix,texture,uv,vec2} from 'three/tsl'
import strip from './corridor.json' with {type:'json'}

// The road runs west from Downtown. A shared distance from the corner
// keeps the paint in phase across both district edges and both entry points.
export function carriageway(mat,link,dusk){
 const p=uv().sub(.5).mul(vec2(512,-512))
 const run=link===0?uv().x.oneMinus().mul(strip.width-512).add(256)
   :link===1?float(strip.width).sub(p.x):p.x.negate()
 const offset=p.y.sub(36).abs()
 // Filter narrow strokes at their actual pixel footprint. Take derivatives
 // before wrapping the dash pattern so a period boundary never widens it.
 const cross=p.y.fwidth().max(.001),along=run.fwidth().max(.001)
 const band=(distance,r,w=cross)=>{
   const edge=float(r).sub(distance)
   return edge.div(w).add(.5).clamp().min(float(2*r).div(w))
 }
 const dash=run.div(5).fract().sub(.5).abs().mul(5)
 const duty=mix(band(dash,1.5,along),.6,along.smoothstep(1.5,5))
 const center=band(offset,.095).mul(duty)
 const stripe=band(offset.sub(3.34).abs(),.075)
 const stud=band(offset.sub(3.58).abs(),.065).mul(band(dash,.105,along))
 const lanes=offset.sub(1.67).abs().sub(.77).abs()
 const asphalt=mix(color(0x383b41),color(0x48494d),lanes.smoothstep(.06,.48))
 let surface=mix(color(0xc7b79a),color(0x66666a),band(offset,3.83))
 surface=mix(surface,asphalt,band(offset,3.53))
 surface=mix(surface,color(0xf4ecda),stripe)
 surface=mix(surface,color(0xffaa32),center.max(stud))
 // Preserve the painted right-angle approaches in both towns.
 const weight=link?p.x.mul(link).smoothstep(5,10):float(1)
 mat.colorNode=mix(texture(mat.map).rgb,surface,band(offset,4.5).mul(weight))
 const glow=color(0xff9128).mul(stud.mul(2).add(center.mul(.12))).mul(dusk).mul(weight)
 mat.emissiveNode=mat.emissiveNode?mat.emissiveNode.add(glow):glow
}
