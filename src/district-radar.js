// The district camera looks down -Z at yaw zero. The player (or watched
// survivor) stays at the centre of the circular viewport, even at corners.
const turn=Math.PI*2
export function districtRadar(g,p,yaw,zone,marks,scale){
  g.save()
  g.translate(128,128)
  const x=c=>(c.x-p.x)/scale,z=c=>(c.z-p.z)/scale
  function ring(c){
    g.moveTo(x(c)+c.r/scale,z(c))
    g.arc(x(c),z(c),c.r/scale,0,turn)
  }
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
  for(const m of marks){
    const u=x(m),v=z(m),d=Math.hypot(u,v)
    g.fillStyle=m.color;g.strokeStyle='#06212b';g.lineWidth=3
    g.save();g.beginPath()
    if(d>111){
      g.rotate(Math.atan2(v,u))
      g.moveTo(121,0);g.lineTo(102,10);g.lineTo(106,0);g.lineTo(102,-10);g.closePath()
    }else g.arc(u,v,m.r||7,0,turn)
    g.fill();g.stroke();g.restore()
  }
  g.rotate(-yaw);g.fillStyle='#ff7835';g.strokeStyle='#fff';g.lineWidth=3;g.beginPath()
  g.moveTo(0,-15);g.lineTo(10,12);g.lineTo(0,7);g.lineTo(-10,12);g.closePath();g.fill();g.stroke()
  g.restore()
}
