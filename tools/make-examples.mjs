// Makes the two example screenshots in examples/ (synthetic, with known answers listed in the README).
import { render, loadTex, savePng } from "./synth.mjs";
const texDir = process.env.TEXDIR || "/workspace/brc";
const tex = { grass: loadTex(texDir + "/tex_grass_block_top.png"), sand: loadTex(texDir + "/tex_sand.png"), dirt: loadTex(texDir + "/tex_dirt.png") };
const ex = [
  { file: "grass", W: 1600, H: 900, blockPx: 115, theta: 0.21, o: 2, x: 1873, y: 64, z: -2406, ver: 2, noise: 4, seed: 11 },
  { file: "sand-and-grass", W: 1600, H: 900, blockPx: 105, theta: -0.35, o: 1, x: -3120, y: 63, z: 845, ver: 2, noise: 5, seed: 12, sandPatch: [-2, 1, 3.5], occluders: 2 },
];
for (const e of ex) {
  const { img, truthAt } = render({ ...e, tex });
  savePng(img, "tools/out/" + e.file + ".png");
  const t = truthAt(e.W / 2, e.H / 2);
  console.log(e.file, "center block", t.x, e.y, t.z, "top faces", ["north", "east", "south", "west"][e.o]);
}
