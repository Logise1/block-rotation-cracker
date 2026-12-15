// node tools/run-image.mjs img.png '{"ver":2,"cx":0,"cz":0,"rad":2000,"y0":60,"y1":72}'
import fs from "node:fs";
import { PNG } from "pngjs";
import { loadTex } from "./synth.mjs";
import { buildTemplates, detect, detectAuto, makePatterns, pickReference, countWrong } from "../js/detect.js";
import { rotationRef } from "../js/hash.js";
import { search } from "./run-tests.mjs";
const texDir = process.env.TEXDIR || "/workspace/brc";
const lum = (t) => { const l = new Float32Array(256); for (let i = 0; i < 256; i++) l[i] = 0.299 * t[i * 3] + 0.587 * t[i * 3 + 1] + 0.114 * t[i * 3 + 2]; return l; };
const templates = buildTemplates(["grass_block_top", "sand", "dirt"].map((n) => ({ name: n, lum: lum(loadTex(texDir + "/tex_" + n + ".png")) })));
const png = PNG.sync.read(fs.readFileSync(process.argv[2]));
const img = { width: png.width, height: png.height, data: png.data };
const o = JSON.parse(process.argv[3] || "{}");
const d = detectAuto(img, templates, { fov: o.fov });
const ref = pickReference(d.blocks, img);
console.log(JSON.stringify({ mode: d.mode, pitch: d.pitch, blockPx: +d.blockPx.toFixed(1), thetaDeg: +(d.theta * 180 / Math.PI).toFixed(2), cells: d.blocks.length, used: d.used, ref: ref >= 0 ? d.blocks[ref].center.map(Math.round) : null }));
fs.writeFileSync(process.argv[2] + ".det.json", JSON.stringify({ blocks: d.blocks, ref }));
if (o.rad && ref >= 0) {
  const pats = makePatterns(d.blocks, ref, 28);
  const tol = o.tol ?? 3;
  const hits = [];
  const t0 = Date.now();
  for (let k = 0; k < 4; k++) for (const h of search(pats[k], (o.cx || 0) - o.rad, (o.cx || 0) + o.rad, (o.cz || 0) - o.rad, (o.cz || 0) + o.rad, o.y0, o.y1, o.ver ?? 2, tol)) hits.push({ ...h, o: k });
  for (const h of hits) h.m = countWrong(d.blocks, ref, h, o.ver ?? 2, rotationRef).wrong;
  hits.sort((a, b) => a.m - b.m);
  console.log("tol", tol, "secs", (Date.now() - t0) / 1000, "hits", hits.length, JSON.stringify(hits.slice(0, 5)));
}
