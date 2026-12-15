# Block Rotation Cracker

Find where a Minecraft Java screenshot was taken from the rotation of block textures. Drop the image in, it finds the block grid, reads which way each grass, sand or dirt top is turned, and brute forces the position. No typing rotations by hand.

Live: https://logise1.github.io/block-rotation-cracker/

## How it works

1. Finds the angle and size of the texture pixel grid from image edges, then lines it up block by block against the vanilla textures.
2. Reads the rotation (0, 90, 180, 270) of every block top it can.
3. Checks every position in the search area in Web Workers (WebAssembly), for all 4 directions the screenshot could face, allowing a few wrong readings.
4. Shows the candidates and draws what it detected on the image. You can click a block to fix its rotation, or right click to ignore it.

## Versions

The rotation math changed twice, so pick the right one:

| Version | Rotation |
| --- | --- |
| 1.21.2 and newer | `Random(getSeed(x,y,z) >> 16).nextInt(4)` |
| 1.13 to 1.21.1 | `abs((int) Random(getSeed >> 16).nextLong()) % 4` |
| 1.12.2 and older | `abs((int) getSeed >> 16) % 4` |

Formulas and test values come from [19MisterX98/TextureRotations](https://github.com/19MisterX98/TextureRotations). `tools/test-hash.mjs` checks this project against its test vectors.

## Limits

- The screenshot has to look straight down (or very close to it). Angled views with perspective are not supported yet.
- Vanilla textures from 1.14 and newer, no resource packs, no shaders. Sodium changes the random, so it will not match.
- It assumes all the visible blocks are at the same height.
- The default search is 5000 blocks around 0,0 and Y 62 to 72. Bigger areas take much longer. If you know roughly where it is, set the center.
- You need around 20 or more readable blocks for a single clear answer.

## Testing so far

- Math: matches all test vectors from TextureRotations for 1.13 to 1.21.1 and 1.21.2+.
- Synthetic straight-down renders with known coordinates (grass, sand patch, objects covering blocks, rotated camera, small blocks, JPEG quality 60, blur, half size, fake F3 text): 12 of 12 found the exact block, Y and facing, every rotation read correctly.
- Real screenshots: not verified yet. I did not find a public straight-down screenshot with known coordinates to test against. If you have one with F3 open, it would help.

## Textures

Mojang textures are not in this repo. The page downloads grass_block_top, sand and dirt at runtime from a public mirror of the game assets (InventivetalentDev/minecraft-assets on jsDelivr).

## Dev

```
npm install
node tools/build-wasm.mjs     # rebuild js/wasm-bytes.js from tools/search.wat
node tools/test-hash.mjs      # check the math
node tools/run-tests.mjs      # synthetic screenshots with known answers
```

The test scripts expect the three textures as PNGs in TEXDIR.
