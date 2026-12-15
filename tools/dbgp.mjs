import fs from "node:fs";
import { PNG } from "pngjs";
import { loadTex } from "./synth.mjs";
import * as D from "../js/detect.js";
const texDir = "/workspace/brc";
const lum = (t) => { const l = new Float32Array(256); for (let i = 0; i < 256; i++) l[i] = 0.299 * t[i * 3] + 0.587 * t[i * 3 + 1] + 0.114 * t[i * 3 + 2]; return l; };
const templates = D.buildTemplates(["grass_block_top", "sand", "dirt"].map((n) => ({ name: n, lum: lum(loadTex(texDir + "/tex_" + n + ".png")) })));
const png = PNG.sync.read(fs.readFileSync(process.argv[2]));
const img = { width: png.width, height: png.height, data: png.data };
for (const pitch of [30, 40, 46, 50, 54, 60, 70]) {
  const r = D._rectify(img, 70, pitch, 1500);
  const s = D._gridSharpness(D._rectify(img, 70, pitch, 700).img);
  let info = "";
  if (pitch === 50) { const o = new PNG({ width: r.img.width, height: r.img.height }); o.data = Buffer.from(r.img.data); fs.writeFileSync("tools/out/rect50.png", PNG.sync.write(o)); const d = D.detect(r.img, templates, { maxWidth: 1500 }); info = JSON.stringify({ bp: d.blockPx, th: d.theta, cells: d.blocks.length, used: d.used }); }
  console.log(pitch, r.img.width, r.img.height, s.toExponential(3), info);
}