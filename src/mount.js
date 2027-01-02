import {Matrix4,Quaternion,Vector3} from 'three/webgpu'

const d=new Vector3(),pole=new Vector3(),joint=new Vector3(),end=new Vector3()
const first=new Vector3(),second=new Vector3(),x=new Vector3(),y=new Vector3(),z=new Vector3()
const basis=new Matrix4()
const turns=[new Quaternion(),new Quaternion()]

// Two segment IK in the rider's chassis frame. Choose a bend pole to
// keep knees outside the frame or elbows down, and return absolute
// rotations for bones whose rest direction is negative Y.
export function mountBend(start,target,a,b,px,py,pz,arm=false){
 const length=Math.min((a+b)*.995,Math.max(.08,d.subVectors(target,start).length()))
 d.normalize()
 const along=(a*a-b*b+length*length)/(2*length)
 const height=Math.sqrt(Math.max(1e-6,a*a-along*along))
 pole.set(px,py,pz).addScaledVector(d,-(px*d.x+py*d.y+pz*d.z))
 if(pole.lengthSq()<1e-8){
   pole.set(0,1,0)
   if(Math.abs(d.y)>.9)pole.set(1,0,0)
   pole.addScaledVector(d,-pole.dot(d))
 }
 pole.normalize()
 joint.copy(start).addScaledVector(d,along).addScaledVector(pole,height)
 end.copy(start).addScaledVector(d,length)
 first.subVectors(joint,start).normalize();second.subVectors(end,joint).normalize()
 if(arm)x.crossVectors(first,second);else x.crossVectors(second,first)
 x.normalize()
 y.copy(first).negate();z.crossVectors(x,y)
 turns[0].setFromRotationMatrix(basis.makeBasis(x,y,z))
 y.copy(second).negate();z.crossVectors(x,y)
 turns[1].setFromRotationMatrix(basis.makeBasis(x,y,z))
 return turns
}
