// Node and Vite development read the source maps. The production build
// supplies equivalent values from the compressed district archive.
import data from './lebanon.json' with {type:'json'}
import strip from './corridor.json' with {type:'json'}
export {data,strip}
