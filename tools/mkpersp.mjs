import { renderPersp, loadTex, savePng } from "./synth.mjs";
const texDir = process.env.TEXDIR || "/workspace/brc";
const tex = { grass: loadTex(texDir + "/tex_grass_block_top.png"), sand: loadTex(texDir + "/tex_sand.png"), dirt: loadTex(texDir + "/tex_dirt.png") };
const p = JSON.parse(process.argv[2]);
const { img, truthAt } = renderPersp({ ...p, tex });
savePng(img, process.argv[3]);
console.log(JSON.stringify(truthAt(p.W / 2, p.H * 0.75)));