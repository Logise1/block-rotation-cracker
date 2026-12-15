import { renderPersp, loadTex } from "./synth.mjs";
const tex = { grass: loadTex("/workspace/brc/tex_grass_block_top.png"), sand: loadTex("/workspace/brc/tex_sand.png") };
const p = JSON.parse(process.argv[2]); const { truthAt } = renderPersp({ ...p, W: p.W, H: p.H, tex });
console.log(JSON.stringify(truthAt(+process.argv[3], +process.argv[4])));