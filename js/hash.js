// Texture rotation math for Minecraft Java Edition.
// Position hash: Mth.getSeed(x, y, z) (older names: MathHelper.getPositionRandom / getCoordinateRandom).
// Variant pick for a block with 4 equal-weight variants (grass block, dirt, sand...):
//   <= 1.12.2      : Math.abs((int)hash >> 16) % 4        (no Random object)
//   1.13 - 1.21.1  : Random.setSeed(hash >> 16); Math.abs((int)nextLong()) % 4
//   1.21.2 and up  : Random.setSeed(hash >> 16); nextInt(4)
// Reference: https://github.com/19MisterX98/TextureRotations (src/main/java/texture/*, tests in src/test/java).
// Variant i is the blockstate entry with "y": 90*i, so the top texture is turned 90*i degrees clockwise
// when you look straight down with north at the top of the screen.

export const VERSIONS = [
  { id: 2, label: "1.21.2 and newer" },
  { id: 1, label: "1.13 to 1.21.1" },
  { id: 0, label: "1.12.2 and older" },
];

const M64 = (1n << 64n) - 1n;
const M48 = (1n << 48n) - 1n;
const toS64 = (v) => BigInt.asIntN(64, v);

export function rawHash(x, y, z) {
  let l = BigInt(Math.imul(x, 3129871)) ^ (BigInt(z) * 116129781n) ^ BigInt(y);
  l = toS64(l);
  l = toS64((l * l * 42317861n + l * 11n) & M64);
  return l;
}

export function rotationRef(x, y, z, ver) {
  const l = rawHash(x, y, z);
  let v;
  if (ver === 0) {
    v = Number(BigInt.asIntN(32, l)) >> 16;
  } else {
    const s = ((l >> 16n) ^ 0x5DEECE66Dn) & M48;
    if (ver === 1) {
      v = Number(BigInt.asIntN(32, ((s * 0xBB20B4600A69n + 0x40942DE6BAn) & M64) >> 16n));
    } else {
      const s2 = (s * 0x5DEECE66Dn + 11n) & M48;
      return Number(s2 >> 46n);
    }
  }
  return Math.abs(v) % 4;
}
