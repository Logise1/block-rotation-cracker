import { renderPersp, loadTex, savePng } from "./synth.mjs";
import * as D from "../js/detect.js";
const texDir = "/workspace/brc";
const tex = { grass: loadTex(texDir + "/tex_grass_block_top.png"), sand: loadTex(texDir + "/tex_sand.png"), dirt: loadTex(texDir + "/tex_dirt.png") };
const lum = (t) => { const l = new Float32Array(256); for (let i = 0; i < 256; i++) l[i] = 0.299 * t[i * 3] + 0.587 * t[i * 3 + 1] + 0.114 * t[i * 3 + 2]; return l; };
const templates = D.buildTemplates(["grass_block_top", "sand", "dirt"].map((n) => ({ name: n, lum: lum(loadTex(texDir + "/tex_" + n + ".png")) })));
const cs = JSON.parse(process.argv[2]);
const { img } = renderPersp({ ...cs, tex });
savePng(img, "tools/out/dbgp2.png");
const out = [];
for (let p = 20; p <= 88; p += 4) { const r = D._rectify(img, cs.fov, p, 700); out.push(p + ":" + (r ? D._gridSharpness(r.img).toExponential(2) : "-")); }
console.log(out.join(" "));
const r = D._rectify(img, cs.fov, cs.pitch, 1500);
const d = D.detect(r.img, templates, { maxWidth: 1500 });
console.log(r.img.width, r.img.height, d.blockPx, d.theta * 180 / Math.PI, d.blocks.length, d.used);
