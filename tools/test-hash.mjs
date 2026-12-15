// Checks the JS reference and the WASM search against the test vectors from 19MisterX98/TextureRotations.
import { rotationRef } from "../js/hash.js";
import { WASM_B64 } from "../js/wasm-bytes.js";
const vectors = {
  1: [[-1,0,-1,0],[0,0,-1,1],[1,0,-1,0],[-2,0,0,2],[-1,0,0,0],[0,0,0,0],[1,0,0,1],[-1,0,1,0],[0,0,1,3],[1,0,1,0]],
  2: [[-1,0,-1,0],[0,0,-1,3],[1,0,-1,3],[-2,0,0,3],[-1,0,0,0],[0,0,0,2],[1,0,0,0],[-1,0,1,3],[0,0,1,1],[1,0,1,0]],
};
let fails = 0;
for (const [ver, list] of Object.entries(vectors)) for (const [x,y,z,want] of list) {
  const got = rotationRef(x,y,z,Number(ver));
  if (got !== want) { fails++; console.log("ref fail", ver, x,y,z, got, want); }
}
const { instance } = await WebAssembly.instantiate(Buffer.from(WASM_B64, "base64"));
const w = instance.exports;
let n = 0;
for (let i = 0; i < 200000; i++) {
  const x = (Math.random()*6e7|0) - 3e7, z = (Math.random()*6e7|0) - 3e7, y = (Math.random()*384|0) - 64, ver = i % 3;
  if (w.rot(x,y,z,ver) !== rotationRef(x,y,z,ver)) { n++; if (n < 5) console.log("wasm mismatch", x,y,z,ver, w.rot(x,y,z,ver), rotationRef(x,y,z,ver)); }
}
console.log("vector fails:", fails, "wasm/ref mismatches:", n);
// speed: random 20-block pattern over 2000x2000, 1 y
const dv = new DataView(w.mem.buffer);
for (let k = 0; k < 20; k++) { dv.setInt32(k*16, k%5, true); dv.setInt32(k*16+4, 0, true); dv.setInt32(k*16+8, (k/5)|0, true); dv.setInt32(k*16+12, rotationRef(1234+k%5, 70, -4321+((k/5)|0), 2), true); }
let t = performance.now();
const c = w.search(20, 0, 1999, -5000, -3001, 70, 70, 2, 1, 100);
console.log("hits", c, "ms per 4M positions", (performance.now()-t).toFixed(0));
const dv2 = new DataView(w.mem.buffer); for (let i=0;i<Math.min(c,5);i++) console.log(dv2.getInt32(131072+i*16,true), dv2.getInt32(131076+i*16,true), dv2.getInt32(131080+i*16,true), dv2.getInt32(131084+i*16,true));
