// Scene-only Node tests need canvas storage, without depending on a rasterizer.
const noop=()=>{}
export function canvasStub(){
 return {getContext:()=>new Proxy({
   createImageData:(width,height)=>({data:new Uint8ClampedArray(width*height*4)})
 },{get:(context,key)=>context[key]??noop})}
}
