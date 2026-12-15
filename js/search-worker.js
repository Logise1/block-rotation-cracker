import { WASM_B64 } from "./wasm-bytes.js";

let exp = null;
async function init() {
  if (exp) return exp;
  const bytes = Uint8Array.from(atob(WASM_B64), (c) => c.charCodeAt(0));
  const { instance } = await WebAssembly.instantiate(bytes);
  exp = instance.exports;
  return exp;
}

self.onmessage = async (e) => {
  const { id, pattern, x0, x1, z0, z1, y0, y1, ver, tol } = e.data;
  const w = await init();
  const dv = new DataView(w.mem.buffer);
  pattern.forEach((b, i) => { dv.setInt32(i * 16, b.dx, true); dv.setInt32(i * 16 + 4, b.dy, true); dv.setInt32(i * 16 + 8, b.dz, true); dv.setInt32(i * 16 + 12, b.rot, true); });
  const n = w.search(pattern.length, x0, x1, z0, z1, y0, y1, ver, tol, 200);
  const hits = [];
  const d2 = new DataView(w.mem.buffer);
  for (let i = 0; i < Math.min(n, 200); i++) hits.push({ x: d2.getInt32(131072 + i * 16, true), y: d2.getInt32(131076 + i * 16, true), z: d2.getInt32(131080 + i * 16, true), m: d2.getInt32(131084 + i * 16, true) });
  self.postMessage({ id, hits, total: n });
};
