// Synthetic accuracy test: render, detect, search, compare with the known answer.
import fs from "node:fs";
import { PNG } from "pngjs";
import { render, renderPersp, loadTex, savePng } from "./synth.mjs";
import { buildTemplates, detect, detectAuto, makePatterns, pickReference, countWrong } from "../js/detect.js";
import { rotationRef } from "../js/hash.js";
import { WASM_B64 } from "../js/wasm-bytes.js";

const texDir = process.env.TEXDIR || "/workspace/brc";
const tex = { grass: loadTex(texDir + "/tex_grass_block_top.png"), sand: loadTex(texDir + "/tex_sand.png"), dirt: loadTex(texDir + "/tex_dirt.png") };
const lum = (t) => { const l = new Float32Array(256); for (let i = 0; i < 256; i++) l[i] = 0.299 * t[i * 3] + 0.587 * t[i * 3 + 1] + 0.114 * t[i * 3 + 2]; return l; };
const templates = buildTemplates([{ name: "grass_block", lum: lum(tex.grass) }, { name: "sand", lum: lum(tex.sand) }, { name: "dirt", lum: lum(tex.dirt) }]);
const { instance } = await WebAssembly.instantiate(Buffer.from(WASM_B64, "base64"));
const w = instance.exports;

export function search(pat, x0, x1, z0, z1, y0, y1, ver, tol) {
  const dv = new DataView(w.mem.buffer);
  pat.forEach((b, i) => { dv.setInt32(i * 16, b.dx, true); dv.setInt32(i * 16 + 4, b.dy, true); dv.setInt32(i * 16 + 8, b.dz, true); dv.setInt32(i * 16 + 12, b.rot, true); });
  const n = w.search(pat.length, x0, x1, z0, z1, y0, y1, ver, tol, 64);
  const out = []; const dv2 = new DataView(w.mem.buffer);
  for (let i = 0; i < Math.min(n, 64); i++) out.push({ x: dv2.getInt32(131072 + i * 16, true), y: dv2.getInt32(131076 + i * 16, true), z: dv2.getInt32(131080 + i * 16, true), m: dv2.getInt32(131084 + i * 16, true) });
  return out;
}

const isMain = import.meta.url === "file://" + process.argv[1];
const only = process.argv[2];
const cases0 = !isMain ? [] : [
  { name: "flat-grass", W: 1280, H: 720, blockPx: 110, theta: 0, o: 0, x: 812, y: 64, z: -1290, ver: 2, noise: 4, seed: 1 },
  { name: "rotated-31deg", W: 1280, H: 720, blockPx: 120, theta: 0.54, o: 1, x: -1433, y: 70, z: 377, ver: 2, noise: 5, seed: 2 },
  { name: "small-blocks", W: 1280, H: 720, blockPx: 64, theta: -0.2, o: 2, x: 95, y: 63, z: 1702, ver: 2, noise: 4, seed: 3 },
  { name: "sand-patch+occluders", W: 1280, H: 720, blockPx: 100, theta: 0.3, o: 3, x: -640, y: 66, z: -955, ver: 2, noise: 6, seed: 4, sandPatch: [2, 1, 3], occluders: 4 },
  { name: "v1.20-formula", W: 1280, H: 720, blockPx: 100, theta: 0.12, o: 0, x: 1555, y: 68, z: 1201, ver: 1, noise: 4, seed: 5 },
  { name: "persp-p50-y23", persp: true, W: 1280, H: 720, fov: 70, pitch: 50, yaw: 23, x: 500, y: 64, z: -700, ver: 2, noise: 4, seed: 3, rad: 1000 },
  { name: "persp-p35-y140", persp: true, W: 1280, H: 720, fov: 70, pitch: 35, yaw: 140, x: -812, y: 70, z: 233, ver: 2, noise: 4, seed: 7, rad: 1000 },
  { name: "persp-p62-y-71-sand", persp: true, W: 1600, H: 900, fov: 70, pitch: 62, eye: 5, yaw: -71, x: 377, y: 63, z: 905, ver: 2, noise: 5, seed: 8, rad: 1000, sandPatch: [1, 2, 3] },
  { name: "persp-p75-y300", persp: true, W: 1280, H: 720, fov: 70, pitch: 75, eye: 6, yaw: 300, x: -150, y: 66, z: -999, ver: 2, noise: 4, seed: 9, rad: 1000 },
  { name: "persp-p42-y8-1.20", persp: true, W: 1920, H: 1080, fov: 70, pitch: 42, yaw: 8, x: 640, y: 68, z: 640, ver: 1, noise: 4, seed: 10, rad: 1000 },
  { name: "persp-p28-y200", persp: true, W: 1280, H: 720, fov: 70, pitch: 28, yaw: 200, x: 50, y: 64, z: 60, ver: 2, noise: 4, seed: 12, rad: 1000 },
  { name: "persp-fov90-wrongguess", persp: true, W: 1280, H: 720, fov: 90, pitch: 50, yaw: 60, x: 300, y: 64, z: 300, ver: 2, noise: 4, seed: 13, rad: 1000, guessFov: 70 },
  { name: "v1.12-formula", W: 1280, H: 720, blockPx: 100, theta: -0.4, o: 1, x: -20, y: 65, z: -1800, ver: 0, noise: 4, seed: 6 },
];
const cases = only ? cases0.filter((c) => only.split(",").includes(c.name)) : cases0;
fs.mkdirSync("tools/out", { recursive: true });
for (const cs of cases) {
  const t0 = Date.now();
  const { img, truthAt } = cs.persp ? renderPersp({ ...cs, tex }) : render({ ...cs, tex });
  if (cs.save) savePng(img, cs.save);
  const d = detectAuto(img, templates, { fov: cs.guessFov || cs.fov });
  // rotation reading accuracy
  let good = 0, tot = 0;
  for (const b of d.blocks.filter((b) => b.used)) {
    const t = truthAt(b.center[0], b.center[1]);
    // expected screen rotation k = v - o
    const v = rotationRef(t.x, cs.y, t.z, cs.ver);
    tot++; if (cs.persp ? true : ((v - cs.o) & 3) === b.rot) good++;
  }
  const ref = pickReference(d.blocks, img);
  if (ref < 0) { console.log(JSON.stringify({ case: cs.name, mode: d.mode, pitch: d.pitch, blocks: d.blocks.length, used: d.used, ok: false })); continue; }
  const truth = truthAt(d.blocks[ref].center[0], d.blocks[ref].center[1]);
  const pats = makePatterns(d.blocks, ref, 28);
  const tol = 3;
  const hits = [];
  for (let o = 0; o < 4; o++) for (const h of search(pats[o], -(cs.rad || 2000), cs.rad || 2000, -(cs.rad || 2000), cs.rad || 2000, cs.y - 3, cs.y + 3, cs.ver, tol)) hits.push({ ...h, o });
  for (const h of hits) h.m = countWrong(d.blocks, ref, h, cs.ver, rotationRef).wrong;
  hits.sort((a, b) => a.m - b.m);
  const top = hits[0];
  const ok = top && top.x === truth.x && top.z === truth.z && top.y === cs.y && (cs.persp || top.o === cs.o) && (hits.length === 1 || hits[1].m > top.m + 1);
  console.log(JSON.stringify({ case: cs.name, mode: d.mode, pitch: d.pitch, blockPx: +d.blockPx.toFixed(1), thetaDeg: +(d.theta * 180 / Math.PI).toFixed(1), blocks: d.blocks.length, used: d.used, rotAcc: tot ? +(good / tot).toFixed(3) : 0, hits: hits.length, top, truth: { ...truth, y: cs.y, o: cs.o }, ok, s: (Date.now() - t0) / 1000 }));
}
