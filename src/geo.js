import data from './lebanon.json' with {type:'json'}
export const {places,checks}=data
export const widths=[11,10,9,8,7,5.5,5,4,3.5]
export const extent=288
export function local(place,lat,lon){
  return [(lon-place.lon)*111320*Math.cos(place.lat*Math.PI/180),(place.lat-lat)*110920]
}
export function geographic(place,x,z){
  return [place.lat-z/110920,place.lon+x/(111320*Math.cos(place.lat*Math.PI/180))]
}
export function roads(place){
  const graph=new Map(),segments=[]
  const node=(x,z,grade)=>{
    const key=x+','+z+','+grade
    if(!graph.has(key))graph.set(key,{x:x/10,z:z/10,grade,next:new Set()})
    return graph.get(key)
  }
  for(const [id,type,grade,...points] of place.ways){
    let a=node(points[0],points[1],grade)
    for(let i=2;i<points.length;i+=2){
      const b=node(points[i],points[i+1],grade)
      if(a!==b){
        a.next.add(b);b.next.add(a)
        segments.push({a,b,id,type,grade,width:widths[type]})
      }
      a=b
    }
  }
  return {graph,segments}
}
export function distance(x,z,{a,b}){
  const dx=b.x-a.x,dz=b.z-a.z
  const t=Math.min(1,Math.max(0,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)))
  return Math.hypot(x-a.x-t*dx,z-a.z-t*dz)
}
export const marks=[
 {name:'Nejmeh clock',lat:33.89668425,lon:35.5045628,r:5},
 {name:'Mohammad Al-Amin',lat:33.89525192,lon:35.50601323,r:23}
]
export function plan(place){
  const {graph,segments}=roads(place)
  const landmarks=place===places[0]?marks.map(m=>{
    const [x,z]=local(place,m.lat,m.lon)
    return {...m,x,z}
  }):[]
  const clear=(x,z,r)=>landmarks.every(m=>Math.hypot(m.x-x,m.z-z)>m.r+r)
    &&segments.every(s=>distance(x,z,s)>r+s.width/2)
  let origin,score=Infinity
  for(let z=-120;z<=120;z+=6)for(let x=-120;x<=120;x+=6){
    const d=Math.hypot(x,z)
    if(d>=score||!clear(x,z-3,12)||!clear(x,z+8,3))continue
    const nearest=Math.min(...segments.map(s=>distance(x,z+10,s)))
    const cost=d+2*nearest
    if(cost<score){score=cost;origin={x,z}}
  }
  if(!origin)throw Error('No clear site for '+place.name)
  const h=place.heights
  // Smooth isolated rooftop returns. Preserve the original grid in the atlas.
  const raw=h.map((y,i)=>{
    if(i<19||i>=342||i%19===0||i%19===18)return y
    return (4*y+h[i+1]+h[i-1]+h[i+19]+h[i-19])/8
  })
  const height=(x,z)=>{
    const u=Math.min(18,Math.max(0,(x+288)/32)),v=Math.min(18,Math.max(0,(z+288)/32))
    const i=Math.min(17,Math.floor(u)),j=Math.min(17,Math.floor(v))
    const a=u-i,b=v-j,k=i+j*19
    return (raw[k]*(1-a)+raw[k+1]*a)*(1-b)+(raw[k+19]*(1-a)+raw[k+20]*a)*b
  }
  const base=height(origin.x,origin.z)
  // Flatten the interior lot and feather into the measured relief.
  const ground=(x,z)=>{
    const t=Math.min(1,Math.max(0,(Math.hypot(x,z)-18)/45))
    return (height(x+origin.x,z+origin.z)-base)*t*t*(3-2*t)
  }
  return {place,landmarks,clear,origin,base,ground,segments,graph,link:place===places[0]?-1:place===places[1]?1:0}
}
