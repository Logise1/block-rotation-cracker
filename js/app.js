import { VERSIONS, rotationRef } from "./hash.js";
import { makePatterns, pickReference, countWrong } from "./detect.js";

// Vanilla textures are not stored in this repo. They are fetched at runtime from a public mirror of the game assets.
const TEX_BASE = "https://cdn.jsdelivr.net/gh/InventivetalentDev/minecraft-assets@1.21.4/assets/minecraft/textures/block/";
const TEXTURES = [["grass_block", "grass_block_top"], ["sand", "sand"], ["dirt", "dirt"]];
const FACING = ["north", "east", "south", "west"];

const $ = (id) => document.getElementById(id);
const els = { drop: $("drop"), file: $("file"), work: $("work"), view: $("view"), status: $("status"), run: $("run"), bar: $("bar"), results: $("results"), estimate: $("estimate") };
for (const v of VERSIONS) { const o = document.createElement("option"); o.value = v.id; o.textContent = v.label; $("ver").append(o); }

let texCache = null;
let state = null; // { bitmap, img, det, refIdx }

function setStatus(t, err) { els.status.textContent = t; els.status.classList.toggle("err", !!err); }

async function loadTextures() {
  if (texCache) return texCache;
  texCache = await Promise.all(TEXTURES.map(async ([name, file]) => {
    const im = new Image(); im.crossOrigin = "anonymous"; im.src = TEX_BASE + file + ".png";
    await im.decode();
    const c = new OffscreenCanvas(16, 16), x = c.getContext("2d");
    x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, 16, 16).data, lum = new Float32Array(256);
    for (let i = 0; i < 256; i++) lum[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    return { name, lum };
  }));
  return texCache;
}

async function openImage(blob) {
  els.work.hidden = false;
  els.results.innerHTML = "";
  els.run.disabled = true;
  setStatus("Loading image...");
  const bitmap = await createImageBitmap(blob);
  const c = new OffscreenCanvas(bitmap.width, bitmap.height), x = c.getContext("2d");
  x.drawImage(bitmap, 0, 0);
  const id = x.getImageData(0, 0, bitmap.width, bitmap.height);
  state = { bitmap, img: { width: id.width, height: id.height, data: id.data }, det: null };
  draw();
  setStatus("Detecting block grid...");
  let textures;
  try { textures = await loadTextures(); } catch { setStatus("Could not load the vanilla textures. Check your connection.", true); return; }
  const w = new Worker(new URL("./detect-worker.js", import.meta.url), { type: "module" });
  w.postMessage({ img: state.img, textures, fov: +$("fov").value || 70 });
  w.onmessage = (e) => {
    w.terminate();
    if (!e.data.ok) { setStatus("Detection failed: " + e.data.error, true); return; }
    state.det = e.data.res;
    state.refIdx = pickReference(state.det.blocks, state.img);
    draw();
    afterDetect();
  };
}

function afterDetect() {
  const d = state.det;
  const n = d.blocks.filter((b) => b.used).length;
  if (n < 12) {
    setStatus("Only " + n + " readable block tops found (" + d.blocks.length + " cells). Use a screenshot looking straight down at grass, sand or dirt, from closer up.", true);
    els.run.disabled = n < 8;
  } else {
    setStatus(n + " block tops read (" + (d.mode === "perspective" ? "perspective, pitch about " + Math.round(d.pitch) + "°" : "top-down") + "). Ready to search.");
    els.run.disabled = false;
  }
  updateEstimate();
}

function draw() {
  const cv = els.view, { bitmap } = state;
  cv.width = bitmap.width; cv.height = bitmap.height;
  const x = cv.getContext("2d");
  x.drawImage(bitmap, 0, 0);
  if (!state.det) return;
  const lw = Math.max(1.5, bitmap.width / 700);
  state.det.blocks.forEach((b, i) => {
    const col = i === state.refIdx ? "#4da3ff" : b.used ? "#7bd88f" : "#ff6b6b";
    x.beginPath(); b.corners.forEach(([px, py], k) => (k ? x.lineTo(px, py) : x.moveTo(px, py))); x.closePath();
    x.lineWidth = lw; x.strokeStyle = col; x.globalAlpha = b.used ? 0.9 : 0.5; x.stroke();
    x.globalAlpha = 1;
    if (!b.used) return;
    // arrow from the centre toward where the texture's top edge points
    const [c0, c1, , c3] = b.corners;
    const up = [c0[0] - c3[0], c0[1] - c3[1]], rt = [c1[0] - c0[0], c1[1] - c0[1]];
    const dirs = [up, rt, [-up[0], -up[1]], [-rt[0], -rt[1]]];
    const d = dirs[b.rot];
    const [cx, cy] = b.center, L = 0.3;
    x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + d[0] * L, cy + d[1] * L);
    x.lineWidth = lw * 1.6; x.strokeStyle = col; x.stroke();
    x.beginPath(); x.arc(cx + d[0] * L, cy + d[1] * L, lw * 2.2, 0, 7); x.fillStyle = col; x.fill();
  });
}

function blockAt(px, py) {
  const inside = (p, q) => { let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; const c = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); if (c !== 0) { if (s && Math.sign(c) !== s) return false; s = Math.sign(c); } } return true; };
  return state.det.blocks.findIndex((b) => inside([px, py], b.corners));
}
function canvasPos(e) { const r = els.view.getBoundingClientRect(); return [(e.clientX - r.left) * els.view.width / r.width, (e.clientY - r.top) * els.view.height / r.height]; }
els.view.addEventListener("click", (e) => {
  if (!state?.det) return;
  const i = blockAt(...canvasPos(e)); if (i < 0) return;
  const b = state.det.blocks[i];
  if (b.used) b.rot = (b.rot + 1) & 3; else b.used = true;
  state.refIdx = pickReference(state.det.blocks, state.img); draw(); afterDetect();
});
els.view.addEventListener("contextmenu", (e) => {
  if (!state?.det) return; e.preventDefault();
  const i = blockAt(...canvasPos(e)); if (i < 0) return;
  state.det.blocks[i].used = !state.det.blocks[i].used;
  state.refIdx = pickReference(state.det.blocks, state.img); draw(); afterDetect();
});

function params() {
  const cx = +$("cx").value || 0, cz = +$("cz").value || 0, rad = Math.max(1, +$("rad").value || 5000);
  let y0 = +$("y0").value, y1 = +$("y1").value; if (y1 < y0) [y0, y1] = [y1, y0];
  const n = state?.det ? state.det.blocks.filter((b) => b.used).length : 0;
  const tolIn = $("tol").value.trim();
  const tol = tolIn === "" ? (n >= 28 ? 3 : Math.max(0, Math.floor(n * 0.1))) : Math.max(0, +tolIn);
  return { ver: +$("ver").value, x0: cx - rad, x1: cx + rad, z0: cz - rad, z1: cz + rad, y0, y1, tol, n };
}
function updateEstimate() {
  const p = params();
  const work = (p.x1 - p.x0 + 1) * (p.z1 - p.z0 + 1) * (p.y1 - p.y0 + 1) * 4;
  const cores = navigator.hardwareConcurrency || 4;
  const secs = work / (12e6 * cores);
  els.estimate.textContent = "About " + (secs < 60 ? Math.ceil(secs) + " s" : Math.ceil(secs / 60) + " min") + " on " + cores + " threads. Bigger radius or Y range means longer.";
}
for (const id of ["cx", "cz", "rad", "y0", "y1", "tol", "ver"]) $(id).addEventListener("input", updateEstimate);

let running = null;
els.run.addEventListener("click", () => {
  if (running) { running.cancel(); return; }
  const p = params();
  if (state.refIdx < 0) return;
  const pats = makePatterns(state.det.blocks, state.refIdx, 28);
  const jobs = [];
  const zStep = Math.max(1, Math.ceil((p.z1 - p.z0 + 1) / 48));
  for (let o = 0; o < 4; o++) for (let z = p.z0; z <= p.z1; z += zStep)
    jobs.push({ o, pattern: pats[o], x0: p.x0, x1: p.x1, z0: z, z1: Math.min(p.z1, z + zStep - 1), y0: p.y0, y1: p.y1, ver: p.ver, tol: p.tol });
  const cores = Math.min(navigator.hardwareConcurrency || 4, 16);
  const workers = Array.from({ length: cores }, () => new Worker(new URL("./search-worker.js", import.meta.url), { type: "module" }));
  const hits = []; let done = 0, next = 0, cancelled = false; let overflow = false;
  const t0 = performance.now();
  els.run.textContent = "Cancel"; document.querySelector(".progress").hidden = false; els.bar.style.width = "0";
  setStatus("Searching with the " + Math.min(28, p.n) + " clearest blocks, up to " + p.tol + " allowed wrong...");
  const finish = () => {
    workers.forEach((w) => w.terminate()); running = null;
    els.run.textContent = "Find coordinates"; document.querySelector(".progress").hidden = true;
    const secs = ((performance.now() - t0) / 1000).toFixed(1);
    if (cancelled) { setStatus("Cancelled after " + secs + " s."); return; }
    showResults(hits, p, secs, overflow);
  };
  running = { cancel() { cancelled = true; finish(); } };
  workers.forEach((w) => {
    const feed = () => { if (cancelled) return; if (next >= jobs.length) return; const j = jobs[next++]; w.postMessage({ id: next - 1, ...j }); };
    w.onmessage = (e) => {
      const j = jobs[e.data.id];
      for (const h of e.data.hits) hits.push({ ...h, o: j.o });
      if (e.data.total > e.data.hits.length) overflow = true;
      done++; els.bar.style.width = (100 * done / jobs.length).toFixed(1) + "%";
      if (done === jobs.length) finish(); else feed();
    };
    feed();
  });
});

function showResults(hits, p, secs, overflow) {
  // the search used the 28 most confident blocks; rank by all of them
  for (const h of hits) h.m = countWrong(state.det.blocks, state.refIdx, h, p.ver, rotationRef).wrong;
  hits.sort((a, b) => a.m - b.m);
  els.results.innerHTML = "";
  if (!hits.length) {
    setStatus("No match in " + secs + " s. Try another version, a bigger radius or Y range, or fix the red/wrong blocks.");
    return;
  }
  const best = hits[0].m;
  const clear = hits.length === 1 || hits[1].m > best + 1;
  setStatus(hits.length + " match" + (hits.length > 1 ? "es" : "") + " in " + secs + " s." + (clear ? "" : " Several candidates, so treat them as guesses.") + (overflow ? " Too many matches, the pattern is too small." : ""));
  for (const h of hits.slice(0, 20)) {
    const div = document.createElement("div"); div.className = "res";
    div.innerHTML = '<div><div class="xyz"></div><div class="meta"></div></div><button>Copy /tp</button>';
    div.querySelector(".xyz").textContent = h.x + " " + h.y + " " + h.z;
    div.querySelector(".meta").textContent = "blue block, " + h.m + " of " + p.n + " wrong, top of image faces " + FACING[h.o];
    div.querySelector("button").onclick = () => navigator.clipboard.writeText("/tp @s " + h.x + " " + (h.y + 1) + " " + h.z);
    els.results.append(div);
  }
}

// input handling
els.drop.addEventListener("dragover", (e) => { e.preventDefault(); els.drop.classList.add("over"); });
els.drop.addEventListener("dragleave", () => els.drop.classList.remove("over"));
els.drop.addEventListener("drop", (e) => { e.preventDefault(); els.drop.classList.remove("over"); const f = e.dataTransfer.files[0]; if (f) openImage(f); });
$("pick").addEventListener("click", () => els.file.click());
els.file.addEventListener("change", () => { const f = els.file.files[0]; if (f) openImage(f); });
window.addEventListener("paste", (e) => { const f = [...e.clipboardData.files][0]; if (f) openImage(f); });
document.querySelectorAll("[data-ex]").forEach((b) => b.addEventListener("click", async () => {
  const r = await fetch(b.dataset.ex); openImage(await r.blob());
}));
