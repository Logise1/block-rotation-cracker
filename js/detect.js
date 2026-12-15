// Finds the block grid in a straight-down screenshot and reads the texture rotation of each block top.
// Pure JS, works in the browser and in Node. Input: {width, height, data} RGBA.

export function rotateTex(t, k) {
  // rotate a 16x16 Float32Array clockwise k times
  let a = t;
  for (let s = 0; s < (k & 3); s++) {
    const b = new Float32Array(256);
    for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) b[r * 16 + c] = a[(15 - c) * 16 + r];
    a = b;
  }
  return a;
}

function normalize(a) {
  let m = 0; for (const v of a) m += v; m /= a.length;
  let s = 0; const o = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) { o[i] = a[i] - m; s += o[i] * o[i]; }
  s = Math.sqrt(s) || 1;
  for (let i = 0; i < a.length; i++) o[i] /= s;
  return o;
}

// textures: [{name, lum: Float32Array(256)}]
export function buildTemplates(textures) {
  const out = [];
  for (const t of textures) for (let k = 0; k < 4; k++) out.push({ name: t.name, k, v: normalize(rotateTex(t.lum, k)) });
  return out;
}

function toGray(img, maxW) {
  let scale = 1;
  if (img.width > maxW) scale = maxW / img.width;
  const W = Math.round(img.width * scale), H = Math.round(img.height * scale);
  const g = new Float32Array(W * H), rgb = new Float32Array(W * H * 3), valid = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    // box filter when downscaling
    const sx0 = Math.floor(x / scale), sx1 = Math.max(sx0 + 1, Math.floor((x + 1) / scale));
    const sy0 = Math.floor(y / scale), sy1 = Math.max(sy0 + 1, Math.floor((y + 1) / scale));
    let r = 0, gg = 0, b = 0, n = 0, inval = 0;
    for (let yy = sy0; yy < sy1 && yy < img.height; yy++) for (let xx = sx0; xx < sx1 && xx < img.width; xx++) {
      const i = (yy * img.width + xx) * 4; if (img.data[i + 3] === 0) inval = 1; r += img.data[i]; gg += img.data[i + 1]; b += img.data[i + 2]; n++;
    }
    r /= n; gg /= n; b /= n;
    const j = y * W + x;
    rgb[j * 3] = r; rgb[j * 3 + 1] = gg; rgb[j * 3 + 2] = b;
    g[j] = 0.299 * r + 0.587 * gg + 0.114 * b;
    valid[j] = inval ? 0 : 1;
  }
  return { W, H, g, rgb, scale, valid };
}

function dominantAngle(G) {
  const { W, H, g } = G;
  const bins = 360, hist = new Float64Array(bins);
  const mags = [];
  const gx = new Float32Array(W * H), gy = new Float32Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    const a = g[i - W - 1], b = g[i - W], c = g[i - W + 1], d = g[i - 1], f = g[i + 1], h = g[i + W - 1], k = g[i + W], l = g[i + W + 1];
    gx[i] = (c + 2 * f + l) - (a + 2 * d + h);
    gy[i] = (h + 2 * k + l) - (a + 2 * b + c);
  }
  if (G.valid) {
    const v = G.valid;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let bad = false;
      for (let dy = -3; dy <= 3 && !bad; dy++) for (let dx = -3; dx <= 3; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && xx >= 0 && yy < H && xx < W && !v[yy * W + xx]) { bad = true; break; } }
      if (bad) { gx[y * W + x] = 0; gy[y * W + x] = 0; }
    }
  }
  for (let i = 0; i < W * H; i++) {
    const m = Math.hypot(gx[i], gy[i]);
    if (m < 8) continue;
    let ang = Math.atan2(gy[i], gx[i]);
    ang = ((ang % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
    // pixel-art edges at an angle get blurred, so weight by magnitude
    hist[Math.floor(ang / (Math.PI / 2) * bins) % bins] += m;
  }
  // circular smoothing
  const sm = new Float64Array(bins);
  for (let i = 0; i < bins; i++) for (let d = -4; d <= 4; d++) sm[i] += hist[(i + d + bins) % bins] * Math.exp(-d * d / 8);
  const peaks = [];
  for (let i = 0; i < bins; i++) {
    const l = sm[(i - 1 + bins) % bins], c = sm[i], r = sm[(i + 1) % bins];
    if (c >= l && c > r) { const off = (l - r) / (2 * (l - 2 * c + r) || 1); let t = (i + 0.5 + off) / bins * (Math.PI / 2); if (t > Math.PI / 4) t -= Math.PI / 2; peaks.push({ t, v: c }); }
  }
  peaks.sort((a, b) => b.v - a.v);
  return { thetas: peaks.slice(0, 3).map((p) => p.t), gx, gy };
}

function projection(G, gx, gy, theta) {
  const { W, H } = G;
  const cs = Math.cos(theta), sn = Math.sin(theta);
  // u = x cos + y sin ; v = -x sin + y cos
  const corners = [[0, 0], [W, 0], [0, H], [W, H]];
  let umin = Infinity, umax = -Infinity, vmin = Infinity, vmax = -Infinity;
  for (const [x, y] of corners) { const u = x * cs + y * sn, v = -x * sn + y * cs; umin = Math.min(umin, u); umax = Math.max(umax, u); vmin = Math.min(vmin, v); vmax = Math.max(vmax, v); }
  const nu = Math.ceil(umax - umin) + 1, nv = Math.ceil(vmax - vmin) + 1;
  const su = new Float64Array(nu), cu = new Float64Array(nu), sv = new Float64Array(nv), cv = new Float64Array(nv);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    if (G.valid && !G.valid[i]) continue;
    const u = x * cs + y * sn - umin, v = -x * sn + y * cs - vmin;
    const au = Math.abs(gx[i] * cs + gy[i] * sn), av = Math.abs(-gx[i] * sn + gy[i] * cs);
    const iu = Math.round(u), iv = Math.round(v);
    su[iu] += au; cu[iu]++; sv[iv] += av; cv[iv]++;
  }
  for (let i = 0; i < nu; i++) su[i] = cu[i] > 20 ? su[i] / cu[i] : 0;
  for (let i = 0; i < nv; i++) sv[i] = cv[i] > 20 ? sv[i] / cv[i] : 0;
  return { su, sv, umin, vmin };
}

function dft(sig, f) {
  let re = 0, im = 0;
  for (let i = 0; i < sig.length; i++) { const a = 2 * Math.PI * f * i; re += sig[i] * Math.cos(a); im -= sig[i] * Math.sin(a); }
  return { re, im, p: re * re + im * im };
}

function detrend(sig) {
  // subtract moving average (window 31) so slow lighting changes do not dominate
  const n = sig.length, out = new Float64Array(n), w = 15;
  for (let i = 0; i < n; i++) {
    let s = 0, c = 0;
    for (let j = Math.max(0, i - w); j <= Math.min(n - 1, i + w); j++) { s += sig[j]; c++; }
    out[i] = sig[i] === 0 ? 0 : sig[i] - s / c;
  }
  return out;
}

function texelPeriod(sig, pmin, pmax) {
  const d = detrend(sig);
  let best = null;
  const fmin = 1 / pmax, fmax = 1 / pmin;
  const steps = 1500;
  const spec = [];
  for (let s = 0; s <= steps; s++) {
    const f = fmin * Math.pow(fmax / fmin, s / steps);
    const r = dft(d, f);
    spec.push([f, r.p]);
    if (!best || r.p > best.p) best = { f, p: r.p };
  }
  // avoid locking onto the 2nd harmonic
  const half = dft(d, best.f / 2);
  if (best.f / 2 >= fmin && half.p > 0.35 * best.p) best = { f: best.f / 2, p: half.p };
  // refine
  let f = best.f, step = f * 0.004;
  for (let it = 0; it < 30; it++) {
    const a = dft(d, f - step).p, b = dft(d, f).p, c = dft(d, f + step).p;
    if (a > b && a >= c) f -= step; else if (c > b) f += step; else step /= 2;
  }
  const r = dft(d, f);
  return { period: 1 / f, phase: Math.atan2(r.im, r.re), f, d };
}

// Main entry. Returns grid + per-block readings.
export function detect(img, templates, opts = {}) {
  const G = toGray(img, opts.maxWidth || 1400);
  const { thetas, gx, gy } = dominantAngle(G);
  // clip very strong edges (HUD text, block outlines of other things) so they do not drown the texture grid
  const mags = [];
  for (let i = 0; i < gx.length; i += 7) { const m = Math.abs(gx[i]) + Math.abs(gy[i]); if (m > 4) mags.push(m); }
  mags.sort((a, b) => a - b);
  const cap = mags.length ? mags[Math.floor(mags.length * 0.8)] : 1e9;
  for (let i = 0; i < gx.length; i++) { const m = Math.abs(gx[i]) + Math.abs(gy[i]); if (m > cap) { gx[i] *= cap / m; gy[i] *= cap / m; } }
  let best = null;
  for (const t0 of thetas) {
    const r = detectFrom(G, gx, gy, t0, templates, opts);
    if (!best || r.total > best.total) best = r;
  }
  return best;
}

function detectFrom(G, gx, gy, theta0, templates, opts) {
  // joint search: texel frequency from both axes, then fine-tune the angle so texel edges line up over the whole image
  const spec = (P) => { const du = detrend(P.su), dv = detrend(P.sv); return (f) => dft(du, f).p + dft(dv, f).p; };
  let theta = theta0;
  let P = projection(G, gx, gy, theta);
  let pw = spec(P);
  let f = 0, fp = -1;
  const fmin = 1 / 40, fmax = 1 / 2.2;
  for (let s = 0; s <= 1500; s++) { const ff = fmin * Math.pow(fmax / fmin, s / 1500); const v = pw(ff); if (v > fp) { fp = v; f = ff; } }
  // the texel frequency can show up mostly as a harmonic, so prefer the lowest sub-multiple that is still strong
  { const base = f; for (const k of [4, 3, 2]) { const g = base / k; if (g >= fmin && pw(g) > 0.3 * fp) { f = g; break; } } }
  const refineF = (pw, f) => { let step = f * 0.004; for (let it = 0; it < 30; it++) { const a = pw(f - step), b = pw(f), c = pw(f + step); if (a > b && a >= c) f -= step; else if (c > b) f += step; else step /= 2; } return f; };
  f = refineF(pw, f);
  const evalTheta = (t) => { const P2 = projection(G, gx, gy, t); const pw2 = spec(P2); const f2 = refineF(pw2, f); return { t, P: P2, f: f2, v: pw2(f2) }; };
  let best = null;
  for (let k = -16; k <= 16; k++) { const e = evalTheta(theta0 + k * 0.25 * Math.PI / 180); if (!best || e.v > best.v) best = e; }
  for (const [step, span] of [[0.06, 5], [0.015, 5]]) {
    const base = best.t;
    for (let k = -span; k <= span; k++) { if (!k) continue; const e = evalTheta(base + k * step * Math.PI / 180); if (e.v > best.v) best = e; }
  }
  theta = best.t; P = best.P; f = best.f;
  const du = detrend(P.su), dvv = detrend(P.sv);
  const ru = dft(du, f), rv = dft(dvv, f);
  const pu = { period: 1 / f, phase: Math.atan2(ru.im, ru.re) }, pv = { period: 1 / f, phase: Math.atan2(rv.im, rv.re) };
  // texel boundary positions: edges where cos(2 pi f u + phase) peaks -> u = -phase/(2 pi f)
  const ub = -pu.phase / (2 * Math.PI) * pu.period, vb = -pv.phase / (2 * Math.PI) * pv.period;
  const { W, H, rgb, scale } = G;
  const cs = Math.cos(theta), sn = Math.sin(theta);

  function readTexels(periodU, periodV) {
    const nu = Math.floor(P.su.length / periodU) + 2, nv = Math.floor(P.sv.length / periodV) + 2;
    const u0 = ((ub % periodU) + periodU) % periodU - periodU, v0 = ((vb % periodV) + periodV) % periodV - periodV;
    const lum = new Float32Array(nu * nv), ok = new Uint8Array(nu * nv);
    const col = new Float32Array(nu * nv * 3);
    const offs = [-0.22, 0, 0.22];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      let s = 0, n = 0, R = 0, Gc = 0, B = 0;
      for (const oy of offs) for (const ox of offs) {
        const u = u0 + (i + 0.5 + ox) * periodU + P.umin, v = v0 + (j + 0.5 + oy) * periodV + P.vmin;
        const x = u * cs - v * sn, y = u * sn + v * cs;
        const xi = Math.round(x), yi = Math.round(y);
        if (xi < 0 || yi < 0 || xi >= W || yi >= H) continue;
        const q = (yi * W + xi) * 3;
        R += rgb[q]; Gc += rgb[q + 1]; B += rgb[q + 2]; n++;
      }
      if (n === 9) {
        const k = j * nu + i; ok[k] = 1; R /= n; Gc /= n; B /= n;
        lum[k] = 0.299 * R + 0.587 * Gc + 0.114 * B; col[k * 3] = R; col[k * 3 + 1] = Gc; col[k * 3 + 2] = B;
      }
    }
    return { nu, nv, u0, v0, lum, ok, col, periodU, periodV };
  }

  function classify(T) {
    const { nu, nv, lum, ok } = T;
    let best = null;
    const blk = new Float32Array(256);
    for (let oy = 0; oy < 16; oy++) for (let ox = 0; ox < 16; ox++) {
      let total = 0; const blocks = [];
      for (let bj = 0; oy + bj * 16 + 16 <= nv; bj++) for (let bi = 0; ox + bi * 16 + 16 <= nu; bi++) {
        let full = true, m = 0;
        for (let r = 0; r < 16 && full; r++) for (let c = 0; c < 16; c++) {
          const k = (oy + bj * 16 + r) * nu + ox + bi * 16 + c;
          if (!ok[k]) { full = false; break; }
          blk[r * 16 + c] = lum[k]; m += lum[k];
        }
        if (!full) continue;
        m /= 256; let ss = 0;
        for (let q = 0; q < 256; q++) { blk[q] -= m; ss += blk[q] * blk[q]; }
        ss = Math.sqrt(ss);
        if (ss < 1e-3) continue;
        const scores = new Float32Array(templates.length);
        let b1 = -2, bi1 = -1;
        for (let t = 0; t < templates.length; t++) {
          const tv = templates[t].v; let dot = 0;
          for (let q = 0; q < 256; q++) dot += blk[q] * tv[q];
          scores[t] = dot / ss;
          if (scores[t] > b1) { b1 = scores[t]; bi1 = t; }
        }
        // second best rotation of the same texture
        let b2 = -2; const name = templates[bi1].name;
        for (let t = 0; t < templates.length; t++) if (t !== bi1 && templates[t].name === name && scores[t] > b2) b2 = scores[t];
        total += Math.max(0, b1);
        blocks.push({ bi, bj, score: b1, margin: b1 - b2, type: name, rot: templates[bi1].k });
      }
      if (!best || total > best.total) best = { total, ox, oy, blocks };
    }
    return best;
  }

  // refine period a little, keeping the best total score
  let bestRun = null;
  const factors = opts.refine === false ? [1] : [0.998, 1, 1.002];
  for (const fu of factors) {
    const T = readTexels(pu.period * fu, pv.period * fu);
    const c = classify(T);
    if (!bestRun || c.total > bestRun.c.total) bestRun = { T, c, fu };
  }
  const { T, c } = bestRun;
  const minScore = opts.minScore ?? 0.45, minMargin = opts.minMargin ?? 0.12;
  // geometry back to original image pixels
  const toImg = (u, v) => { const x = u * cs - v * sn, y = u * sn + v * cs; return [x / scale, y / scale]; };
  const blocks = c.blocks.map((b) => {
    const tu = T.u0 + (c.ox + b.bi * 16) * T.periodU + P.umin, tv = T.v0 + (c.oy + b.bj * 16) * T.periodV + P.vmin;
    const corners = [toImg(tu, tv), toImg(tu + 16 * T.periodU, tv), toImg(tu + 16 * T.periodU, tv + 16 * T.periodV), toImg(tu, tv + 16 * T.periodV)];
    const center = toImg(tu + 8 * T.periodU, tv + 8 * T.periodV);
    return { ...b, corners, center, used: b.score >= minScore && b.margin >= minMargin };
  });
  return {
    theta, texelPx: [T.periodU / scale, T.periodV / scale], blockPx: 16 * T.periodU / scale,
    blocks, used: blocks.filter((b) => b.used).length, total: c.total,
  };
}

// pattern for the search: positions relative to a reference block, for each of the 4 possible screen orientations.
// o = which way the top of the image points: 0 north, 1 east, 2 south, 3 west.
export function makePatterns(blocks, refIdx, maxBlocks = Infinity) {
  // use the most confident readings for the brute force; the rest are checked afterwards
  const used = blocks.filter((b) => b.used).sort((a, b) => (b.score + b.margin) - (a.score + a.margin)).slice(0, maxBlocks);
  const ref = blocks[refIdx];
  const pats = [];
  for (let o = 0; o < 4; o++) {
    const p = [];
    for (const b of used) {
      let c = b.bi - ref.bi, r = b.bj - ref.bj;
      for (let s = 0; s < o; s++) { const t = c; c = -r; r = t; }
      p.push({ dx: c, dy: 0, dz: r, rot: (b.rot + o) & 3 });
    }
    // put a block with few neighbours first does not matter much; keep order
    pats.push(p);
  }
  return pats;
}

export function pickReference(blocks, img) {
  const cx = img.width / 2, cy = img.height / 2;
  let best = -1, bd = Infinity;
  blocks.forEach((b, i) => { if (!b.used) return; const d = Math.hypot(b.center[0] - cx, b.center[1] - cy); if (d < bd) { bd = d; best = i; } });
  return best;
}

// count how many of all used blocks disagree with a candidate (x, y, z, o)
export function countWrong(blocks, refIdx, hit, ver, rotationFn) {
  const pat = makePatterns(blocks, refIdx)[hit.o];
  let m = 0;
  for (const b of pat) if (rotationFn(hit.x + b.dx, hit.y + b.dy, hit.z + b.dz, ver) !== b.rot) m++;
  return { wrong: m, total: pat.length };
}

// ---------- perspective support ----------
// Minecraft has no camera roll, so the ground plane only depends on pitch and FOV (eye height just scales it).
function groundCam(W, H, fovDeg, pitchDeg) {
  const f = (H / 2) / Math.tan(fovDeg * Math.PI / 360), cx = W / 2, cy = H / 2;
  const ph = pitchDeg * Math.PI / 180, s = Math.sin(ph), c = Math.cos(ph);
  return {
    f,
    toImg(a, b) { const yc = -c + b * s, zc = s + b * c; return zc <= 1e-6 ? null : [cx + f * a / zc, cy - f * yc / zc]; },
    toGround(px, py) {
      const u = (px - cx) / f, v = -(py - cy) / f, dy = -s + v * c;
      if (dy >= -1e-6) return null;
      const t = 1 / -dy; return [t * u, t * (c + v * s)];
    },
    depth(b) { return s + b * c; },
  };
}

// Warp the screenshot into a top-down view of the ground near the camera.
function rectify(img, fov, pitch, maxW, scFixed) {
  const { width: W, height: H, data } = img;
  const cam = groundCam(W, H, fov, pitch);
  const g0 = cam.toGround(W / 2, H - 1);
  if (!g0) return null;
  const z0 = cam.depth(g0[1]);
  // keep ground until blocks get ~2.6x smaller than the nearest ones, and below the horizon
  let bFar = g0[1];
  for (let b = g0[1]; b < g0[1] + 200; b += 0.05) { const p = cam.toImg(0, b); if (!p || p[1] < H * 0.02 || cam.depth(b) > z0 * 5) break; bFar = b; }
  const zf = cam.depth(bFar);
  const aMax = Math.min((W / 2) / cam.f * zf, 3 * (W / 2) / cam.f * z0);
  // output px per ground unit (ground unit = eye height). Eye height is unknown, so callers try a few.
  let sc = scFixed || 130;
  const ow = 2 * aMax * sc, oh = (bFar - g0[1]) * sc;
  const k = Math.min(1, maxW / ow, maxW * 0.75 / oh);
  sc *= k;
  const OW = Math.max(16, Math.round(2 * aMax * sc)), OH = Math.max(16, Math.round((bFar - g0[1]) * sc));
  const out = new Uint8ClampedArray(OW * OH * 4);
  for (let j = 0; j < OH; j++) for (let i = 0; i < OW; i++) {
    const a = -aMax + i / sc, b = bFar - j / sc;
    const p = cam.toImg(a, b);
    const o = (j * OW + i) * 4;
    out[o + 3] = 255;
    if (!p || p[0] < 0 || p[1] < 0 || p[0] > W - 1.001 || p[1] > H - 1.001) { out[o] = out[o + 1] = out[o + 2] = 128; out[o + 3] = 0; continue; }
    const x0 = Math.floor(p[0]), y0 = Math.floor(p[1]), fx = p[0] - x0, fy = p[1] - y0;
    for (let ch = 0; ch < 3; ch++) {
      const q = (y0 * W + x0) * 4 + ch;
      out[o + ch] = (data[q] * (1 - fx) + data[q + 4] * fx) * (1 - fy) + (data[q + W * 4] * (1 - fx) + data[q + W * 4 + 4] * fx) * fy;
    }
  }
  const back = (i, j) => cam.toImg(-aMax + i / sc, bFar - j / sc);
  return { img: { width: OW, height: OH, data: out }, back };
}

// how clean the texel grid looks: share of edge energy at the strongest frequency
function gridSharpness(img) {
  const G = toGray(img, 900);
  const { thetas, gx, gy } = dominantAngle(G);
  let best = 0;
  for (const t of thetas.slice(0, 2)) {
    const P = projection(G, gx, gy, t);
    const du = detrend(P.su), dv = detrend(P.sv);
    let e = 0; for (const v of du) e += v * v; for (const v of dv) e += v * v;
    const n = du.length + dv.length;
    for (let s = 0; s <= 400; s++) { const f = (1 / 30) * Math.pow((1 / 2.2) / (1 / 30), s / 400); const pw = dft(du, f).p + dft(dv, f).p; const v = pw / (n * e + 1e-9); if (v > best) best = v; }
  }
  return best;
}

// Tries a straight-down read and a perspective read, keeps whichever reads more blocks.
export function detectAuto(img, templates, opts = {}) {
  const fov = opts.fov || 70;
  let flat = null;
  try { flat = detect(img, templates, opts); flat.mode = "top-down"; } catch {}
  let bestP = null;
  const scoreAt = (pitch) => { const r = rectify(img, fov, pitch, 700); return r ? gridSharpness(r.img) : 0; };
  for (let pitch = 18; pitch <= 86; pitch += 4) { const s = scoreAt(pitch); if (!bestP || s > bestP.s) bestP = { pitch, s }; }
  for (const step of [2, 1, 0.5]) { const base = bestP.pitch; for (const pitch of [base - step, base + step]) { if (pitch < 10 || pitch > 89.5) continue; const s = scoreAt(pitch); if (s > bestP.s) bestP = { pitch, s }; } }
  let persp = null;
  for (const scTry of [130, 260, 65]) {
  const r = rectify(img, fov, bestP.pitch, 1500, scTry);
  if (r) {
    try {
      const d = detect(r.img, templates, { ...opts, maxWidth: 1500 });
      d.blocks = d.blocks.map((b) => {
        const corners = b.corners.map(([x, y]) => r.back(x, y));
        const center = r.back(b.center[0], b.center[1]);
        return corners.some((c) => !c) || !center ? null : { ...b, corners, center };
      }).filter(Boolean);
      d.used = d.blocks.filter((b) => b.used).length;
      d.mode = "perspective"; d.pitch = bestP.pitch; d.fov = fov;
      if (!persp || d.used > persp.used) persp = d;
    } catch {}
  }
  if (persp && persp.used >= 30) break;
  }
  if (!persp) return flat;
  if (!flat) return persp;
  return persp.used > flat.used ? persp : flat;
}

export const _rectify = rectify, _gridSharpness = gridSharpness;
