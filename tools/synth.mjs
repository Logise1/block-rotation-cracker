// Renders a fake straight-down screenshot of a block field with real texture rotations, for testing.
import fs from "node:fs";
import { PNG } from "pngjs";
import { rotationRef } from "../js/hash.js";

export function loadTex(path) {
  const png = PNG.sync.read(fs.readFileSync(path));
  const rgb = new Float32Array(256 * 3);
  for (let i = 0; i < 256; i++) { rgb[i * 3] = png.data[i * 4]; rgb[i * 3 + 1] = png.data[i * 4 + 1]; rgb[i * 3 + 2] = png.data[i * 4 + 2]; }
  return rgb;
}

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// p: {W,H, blockPx, theta, o, x, y, z, ver, seed, tex:{grass,sand,dirt}, sandPatch, noise, occluders}
export function render(p) {
  const { W, H, blockPx: S, theta, o, ver } = p;
  const R = rng(p.seed || 1);
  const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const er0 = dirs[o % 4], ed0 = dirs[(o + 1) % 4];
  const c = Math.cos(theta), s = Math.sin(theta);
  // screen offset (a,b) in blocks -> rotated by theta
  const P0 = [p.x + 0.3 + R() * 0.4, p.z + 0.3 + R() * 0.4];
  const toWorld = (px, py) => {
    const a0 = (px - W / 2) / S, b0 = (py - H / 2) / S;
    const a = a0 * c - b0 * s, b = a0 * s + b0 * c;
    return [P0[0] + a * er0[0] + b * ed0[0], P0[1] + a * er0[1] + b * ed0[1]];
  };
  const tint = [0.55, 0.78, 0.34];
  const occ = [];
  for (let i = 0; i < (p.occluders || 0); i++) occ.push([R() * W, R() * H, 30 + R() * 90, 30 + R() * 90]);
  const data = new Uint8Array(W * H * 4);
  const cache = new Map();
  const variant = (bx, bz) => { const k = bx + "," + bz; let v = cache.get(k); if (v === undefined) { v = rotationRef(bx, p.y, bz, ver); cache.set(k, v); } return v; };
  const ss = [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]];
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    let r = 0, g = 0, b = 0;
    for (const [sx, sy] of ss) {
      const [wx, wz] = toWorld(px + sx, py + sy);
      const bx = Math.floor(wx), bz = Math.floor(wz);
      let col = (wx - bx) * 16, row = (wz - bz) * 16;
      const v = variant(bx, bz);
      for (let k = 0; k < v; k++) { const t = col; col = row; row = 16 - t; }
      const ci = Math.min(15, Math.floor(col)), ri = Math.min(15, Math.floor(row));
      const isSand = p.sandPatch && Math.hypot(bx - p.x - p.sandPatch[0], bz - p.z - p.sandPatch[1]) < p.sandPatch[2];
      const tex = isSand ? p.tex.sand : p.tex.grass;
      const q = (ri * 16 + ci) * 3;
      // slight per-block light variation and a soft vignette like a real screenshot
      const light = 0.92 + 0.08 * Math.cos(bx * 1.7 + bz * 0.9);
      const tt = isSand ? [1, 1, 1] : tint;
      r += tex[q] * tt[0] * light; g += tex[q + 1] * tt[1] * light; b += tex[q + 2] * tt[2] * light;
    }
    r /= 4; g /= 4; b /= 4;
    for (const [ox, oy, ow, oh] of occ) if (px > ox && px < ox + ow && py > oy && py < oy + oh) { r = 90; g = 60; b = 30; }
    const n = (R() - 0.5) * 2 * (p.noise || 0);
    const i = (py * W + px) * 4;
    data[i] = Math.max(0, Math.min(255, r + n)); data[i + 1] = Math.max(0, Math.min(255, g + n)); data[i + 2] = Math.max(0, Math.min(255, b + n)); data[i + 3] = 255;
  }
  const truthAt = (px, py) => { const [wx, wz] = toWorld(px, py); return { x: Math.floor(wx), z: Math.floor(wz) }; };
  return { img: { width: W, height: H, data }, truthAt };
}

export function savePng(img, path) {
  const png = new PNG({ width: img.width, height: img.height });
  png.data = Buffer.from(img.data);
  fs.writeFileSync(path, PNG.sync.write(png));
}
