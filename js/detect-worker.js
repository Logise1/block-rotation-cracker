import { buildTemplates, detectAuto } from "./detect.js";
self.onmessage = (e) => {
  const { img, textures, fov } = e.data;
  try {
    const res = detectAuto(img, buildTemplates(textures), { fov });
    self.postMessage({ ok: true, res });
  } catch (err) {
    self.postMessage({ ok: false, error: String(err && err.message || err) });
  }
};
