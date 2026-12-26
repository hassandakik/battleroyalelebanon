import * as T from 'three/webgpu'

// Profiles are measured down from the hip or shoulder in metres.
// Each ring describes height, half-width, half-depth and front/back offset.
const trouser=[
 [.064,.058,.078,0],[.01,.093,.119,0],[-.096,.101,.116,-.007],
 [-.19,.096,.108,-.005],[-.25,.088,.099,0],[-.28,.092,.099,0],
 [-.306,.082,.094,-.005],[-.357,.078,.084,-.006],[-.41,.074,.081,0],
 [-.46,.074,.075,.004],[-.49,.083,.081,.008],[-.51,.076,.082,.012],
 [-.56,.08,.092,.019],[-.608,.076,.087,.017],[-.69,.062,.071,.012],
 [-.712,.067,.074,.012],[-.742,.06,.062,.006],[-.76,.058,.06,0]
]
const sleeve=[
 [.065,.034,.049,0],[.045,.067,.076,0],[.006,.084,.092,.002],
 [-.054,.082,.087,0],[-.114,.074,.082,0],[-.15,.076,.081,0],
 [-.189,.067,.073,-.004],[-.22,.071,.074,-.004],[-.26,.059,.065,0],
 [-.302,.056,.06,.002],[-.34,.06,.063,0],[-.38,.064,.068,-.003],
 [-.423,.058,.06,0],[-.467,.054,.054,0],[-.51,.043,.045,0],
 [-.535,.045,.048,0],[-.55,.043,.043,0]
]
const jacket=[
 [.493,.092,.094,0],[.46,.152,.107,0],[.435,.226,.119,0],[.39,.234,.14,-.002],
 [.295,.224,.147,-.008],[.205,.201,.139,0],[.157,.182,.129,0],
 [.135,.19,.131,0],[.115,.181,.128,0],[.065,.173,.126,0],[.04,.182,.13,0],
 [-.03,.175,.128,0],[-.067,.152,.118,0]
]
const hood=[
 [.125,.045,.061,0],[.094,.094,.11,0],[.055,.109,.122,-.005],
 [.01,.107,.123,-.01],[-.04,.099,.119,-.014],[-.09,.088,.105,-.022],
 [-.123,.069,.083,-.027],[-.137,.05,.063,-.022]
]
const shell=[
 [.165,.029,.037,0],[.157,.073,.084,0],[.13,.107,.125,0],
 [.089,.133,.147,.003],[.04,.141,.157,.002],[.022,.144,.16,0],
 [.012,.136,.155,.006]
]
const boot=[
 [.133,.064,.069,.01],[.098,.069,.075,.011],[.074,.065,.074,.009],
 [.027,.073,.088,.003],[.007,.077,.11,-.023],[-.026,.082,.146,-.053],
 [-.051,.084,.151,-.054],[-.073,.083,.152,-.055]
]
export function tailoring({joint,piece,hips,spine,head,fabric,vest,boots,trim,khaki}){
  piece(spine,0,0,0,0,0,0,fabric,jacket)
  piece(head,0,0,0,0,0,0,boots,hood)
  piece(head,0,0,0,0,0,0,fabric,shell)
  for(const side of [-1,1]){
    piece(spine,side*.09,.217,-.174,.158,.166,.077,khaki,true)
    for(let i=0;i<3;i++)piece(spine,side*(.04+i*.05),.225,-.217,.014,.15,.014,boots,true)
    piece(hips,side*.114,.055,-.138,.068,.065,.034,khaki,true)
    piece(head,side*.088,.077,-.098,.039,.041,.045,vest,true)
  }
  piece(head,0,.068,-.147,.066,.059,.019,boots,true)
  piece(head,0,.068,-.16,.042,.032,.009,khaki,true)
  piece(head,0,-.065,-.114,.075,.049,.034,vest,true)
  piece(spine,0,.333,.294,.139,.08,.009,boots,true)
  piece(spine,0,.333,.3,.126,.067,.007,0xf2e9d7,true)
  for(const s of [-1,1])piece(spine,0,.333+s*.026,.305,.126,.014,.004,0xb51f29,true)
  for(let i=0;i<4;i++)piece(spine,0,.348-i*.008,.308,.009+.012*i,.009,.005,0x14633c,true)
  piece(spine,0,.317,.308,.007,.011,.005,0x14633c,true)
  return [-1,1].map(s=>{
    const leg=joint('thigh'+s,hips,s*.105,0,0)
    const knee=joint('knee'+s,leg,0,-.41,0)
    const foot=joint('boot'+s,knee,0,-.395,0)
    piece(leg,0,0,0,0,0,0,fabric,trouser,knee)
    piece(leg,s*.078,-.205,0,.066,.17,.165,khaki,true)
    piece(leg,s*.115,-.145,0,.016,.048,.171,vest,true)
    piece(knee,0,-.018,-.068,.15,.17,.09,vest)
    piece(knee,0,-.112,.01,.17,.043,.183,boots)
    piece(foot,0,0,0,0,0,0,boots,boot)
    piece(foot,0,-.077,-.05,.159,.032,.292,0x131b21,true)
    for(let i=0;i<4;i++)piece(foot,0,.08-.023*i,-.069-i*.013,.095,.009,.012,khaki,true)
    const arm=joint('shoulder'+s,spine,s*.244,.414,0)
    const elbow=joint('elbow'+s,arm,0,-.302,0)
    const hand=joint('glove'+s,elbow,0,-.27,0)
    piece(arm,0,0,0,0,0,0,fabric,sleeve,elbow)
    piece(arm,s*.066,-.108,0,.032,.119,.103,vest,true)
    piece(arm,s*.083,-.107,0,.008,.03,.091,s===1?trim:khaki,true)
    piece(elbow,0,-.221,0,.108,.055,.113,boots)
    piece(hand,0,-.024,0,.105,.138,.114,boots)
    piece(hand,-s*.046,-.028,-.032,.039,.077,.046,boots)
    for(let i=0;i<4;i++)piece(hand,0,-.084,.034-.023*i,.066,.062,.024,vest)
    return {s,leg,knee,foot,arm,elbow}
  })
}

export function garment(profile,segments=16){
  const points=[],indices=[],uv=[]
  const rings=[[profile[0][0],0,0,0],...profile,[profile.at(-1)[0],0,0,0]]
  for(const [r,[y,w,d,z]] of rings.entries()){
    for(let i=0;i<segments;i++){
      const theta=i*2*Math.PI/segments
      points.push(Math.cos(theta)*w,y,Math.sin(theta)*d+z)
      uv.push(i/segments,r/(rings.length-1))
      if(!r)continue
      const a=(r-1)*segments+i,b=(r-1)*segments+(i+1)%segments
      indices.push(a,b,a+segments,b,b+segments,a+segments)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices);g.computeVertexNormals()
  return g
}
