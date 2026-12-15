import { buildTemplates, detect } from "./detect.js";
self.onmessage = (e) => {
  const { img, textures } = e.data;
  try {
    const res = detect(img, buildTemplates(textures));
    self.postMessage({ ok: true, res });
  } catch (err) {
    self.postMessage({ ok: false, error: String(err && err.message || err) });
  }
};
