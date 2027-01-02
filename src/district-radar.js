// The district camera looks down -Z at yaw zero. The player (or watched
// survivor) stays at the centre of the circular viewport, even at corners.
const turn=Math.PI*2
let compass
function compassPaths(){
  const rim=new Path2D(),north=new Path2D(),cardinal=new Path2D(),minor=new Path2D()
  rim.arc(0,0,125,0,turn)
  for(let i=0;i<16;i++){
    const a=i*turn/16,u=Math.sin(a),v=-Math.cos(a),r=i%4?118:110
    const tick=!i?north:i%4?minor:cardinal
    tick.moveTo(126*u,126*v);tick.lineTo(r*u,r*v)
  }
  return {rim,north,cardinal,minor}
}
export function districtRadar(g,p,yaw,zone,marks,scale,halfView=Math.PI/6,plane,turned=false){
  g.save()
  g.translate(128,128)
  const x=c=>(c.x-p.x)/scale,z=c=>(c.z-p.z)/scale
  function ring(c){
    g.moveTo(x(c)+c.r/scale,z(c))
    g.arc(x(c),z(c),c.r/scale,0,turn)
  }
  // North stays fixed, unless the map turns with the player: then the view
  // points up and the compass, the rings and every mark turn about the centre.
  // The sector reflects the horizontal lens angle, even when the optic or an
  // aspect change modifies the projection.
  const forward=turned?-Math.PI/2:-Math.PI/2-yaw
  g.save()
  g.beginPath();g.moveTo(0,0);g.arc(0,0,86,forward-halfView,forward+halfView)
  g.closePath()
  g.fillStyle='rgba(255,193,105,.24)';g.fill()
  g.strokeStyle='#ffe3ab99';g.lineWidth=2;g.stroke()
  // Disjoint ticks share paths by style. Draw the rim first so every
  // tick still blends over it and over the moving map.
  const {rim,north,cardinal,minor}=compass??=compassPaths()
  if(turned)g.rotate(yaw)
  g.lineWidth=4;g.strokeStyle='#112a35';g.stroke(rim)
  g.lineWidth=2;g.strokeStyle='#fff9';g.stroke(minor)
  g.lineWidth=5;g.stroke(cardinal)
  g.strokeStyle='#ff862e';g.stroke(north)
  g.font='bold 24px sans-serif';g.textAlign='center'
  g.lineWidth=6;g.strokeStyle='#102332';g.fillStyle='#fff'
  // The letter stays upright wherever north has turned to.
  const nx=turned?95*Math.sin(yaw):0,ny=turned?8-95*Math.cos(yaw):-87
  if(turned)g.rotate(-yaw)
  g.strokeText('N',nx,ny);g.fillText('N',nx,ny)
  g.restore()
  if(turned)g.rotate(yaw)
  if(zone){
    g.beginPath();g.rect(-128,-128,256,256);ring(zone)
    g.fillStyle='rgba(188,31,42,.35)';g.fill('evenodd')
    g.beginPath();ring(zone)
    g.strokeStyle='#35d3ff';g.lineWidth=5;g.stroke()
    if(zone.to){
      g.beginPath();ring(zone.to)
      g.strokeStyle='#ffffff';g.lineWidth=3;g.setLineDash([9,5]);g.stroke();g.setLineDash([])
    }
    // Give the nearest safe heading even when the whole ring is offscreen.
    const outside=c=>Math.hypot(c.x-p.x,c.z-p.z)>c.r
    const target=outside(zone)?zone:zone.to&&outside(zone.to)?zone.to:null
    if(target){
      const d=Math.hypot(x(target),z(target))
      const far=Math.min(105,Math.max(40,d-target.r/scale+15))
      g.save();g.rotate(Math.atan2(z(target),x(target)))
      g.beginPath();g.moveTo(19,0);g.lineTo(far,0)
      g.moveTo(far-11,-9);g.lineTo(far,0);g.lineTo(far-11,9)
      g.lineJoin='round';g.lineCap='round'
      g.lineWidth=9;g.strokeStyle='#102332';g.stroke()
      g.lineWidth=5;g.strokeStyle=target===zone?'#35d3ff':'#ffffff';g.stroke()
      g.restore()
    }
  }
  if(plane){
    g.save();g.beginPath();g.arc(0,0,122,0,turn);g.clip()
    g.beginPath();g.moveTo(x(plane.start),z(plane.start));g.lineTo(x(plane.end),z(plane.end))
    g.lineWidth=4;g.strokeStyle='#ffd080';g.setLineDash([11,6]);g.stroke();g.restore()
  }
  for(const m of marks){
    const u=x(m),v=z(m),d=Math.hypot(u,v)
    g.fillStyle=m.color;g.strokeStyle='#06212b';g.lineWidth=3
    g.save();g.beginPath()
    if(d>111){
      g.rotate(Math.atan2(v,u))
      g.moveTo(121,0);g.lineTo(102,10);g.lineTo(106,0);g.lineTo(102,-10);g.closePath()
    }else g.arc(u,v,m.r||7,0,turn)
    g.fill();g.stroke();g.restore()
    // A lettered mark, such as a Sabotage 3D site.
    if(m.text&&d<=111){g.fillStyle='#06212b';g.font='700 12px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(m.text,u,v+.5)}
  }
  g.rotate(-yaw);g.fillStyle='#ff7835';g.strokeStyle='#fff';g.lineWidth=3;g.beginPath()
  g.moveTo(0,-15);g.lineTo(10,12);g.lineTo(0,7);g.lineTo(-10,12);g.closePath();g.fill();g.stroke()
  g.restore()
}
