// Runs hand tracking off the main thread, so drawing and sound stay smooth.
let landmarker = null, last = 0;
onmessage = async ({ data }) => {
  if (data.lib) {
    try {
      const { FilesetResolver, HandLandmarker } = await import(`${data.lib}/vision_bundle.mjs`);
      const files = await FilesetResolver.forVisionTasks(`${data.lib}/wasm`);
      const make = delegate => HandLandmarker.createFromOptions(files, { ...data.options, baseOptions: { modelAssetBuffer: data.model, delegate } });
      try { landmarker = await make('GPU'); } catch { landmarker = await make('CPU'); }
      const warm = new OffscreenCanvas(64, 64); warm.getContext('2d').fillRect(0, 0, 64, 64);
      landmarker.detectForVideo(warm, last = 1); // the first run is slow, so do it before playing starts
      postMessage({ ready: true });
    } catch (e) { postMessage({ error: String(e) }); }
    return;
  }
  let hands = [];
  try { hands = landmarker.detectForVideo(data.frame, last = Math.max(last + 1, data.t)).landmarks; } catch (e) { console.warn(e); }
  data.frame.close();
  postMessage({ hands, t: data.t, run: data.run });
};
