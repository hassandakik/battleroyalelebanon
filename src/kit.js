import * as T from 'three/webgpu'

// Retain indexed vertices and UVs so equipment joins the single skin draw.
export function padded(w,h,d){
  const radius=Math.min(.024,Math.min(w,h,d)*.36)
  const g=new T.BoxGeometry(w,h,d,4,4,4)
  const {position:p,normal:n}=g.attributes
  const inner=new T.Vector3(w/2-radius,h/2-radius,d/2-radius)
  const min=inner.clone().negate(),v=new T.Vector3(),center=new T.Vector3()
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i)
    center.copy(v).clamp(min,inner)
    v.sub(center).normalize()
    n.setXYZ(i,v.x,v.y,v.z)
    center.addScaledVector(v,radius)
    p.setXYZ(i,center.x,center.y,center.z)
  }
  return g
}

// Wrap the lens and its rubber surround around the balaclava.
export function visor(head,piece,boots,vest,trim){
  for(const s of [-1,1]){
    piece(head,s*.107,-.007,-.047,.03,.044,.129,boots,true)
    piece(head,s*.106,.064,-.085,.045,.028,.082,vest,true)
    piece(head,s*.145,.006,.006,.024,.094,.097,boots)
    piece(head,s*.151,.005,.008,.019,.073,.084,vest)
    piece(head,s*.16,.01,.009,.006,.012,.045,trim,true)
    piece(head,s*.05,-.017,-.123,.129,.085,.069,boots)
    piece(head,s*.05,-.016,-.13,.116,.065,.068,0x25435b)
    piece(head,s*.05,-.008,-.137,.109,.044,.058,0x4586a0)
    piece(head,s*.055,.001,-.159,.061,.006,.009,0xa1dbdb)
    piece(head,s*.038,-.081,-.131,.039,.052,.023,vest)
    for(let i=0;i<3;i++)piece(head,s*.038,-.07-i*.01,-.143,.024,.004,.006,boots,true)
  }
  piece(head,0,-.018,-.143,.024,.051,.029,boots)
  piece(head,0,-.079,-.122,.072,.097,.058,vest)
}
