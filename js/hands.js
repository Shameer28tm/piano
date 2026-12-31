// Webcam hand tracking with MediaPipe.
// The video is processed on this device and is never uploaded or stored.
{
  const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
  const OPTIONS = { runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: .5, minHandPresenceConfidence: .5, minTrackingConfidence: .5 };
  let worker = null, local = null, loading = null; // local: main-thread tracker for browsers without worker support

  // Downloads the model with progress; about 8 MB the first time, then cached by the browser.
  let model = null;
  const getModel = async () => {
    if (model) return model;
    const r = await fetch(MODEL), total = +r.headers.get('content-length') || 7.8e6, parts = [];
    if (!r.ok) throw new Error('Model ' + r.status);
    let got = 0;
    for (const reader = r.body.getReader(); ;) {
      const { done, value } = await reader.read(); if (done) break;
      parts.push(value); got += value.length; window.Hands.progress = Math.min(1, got / total);
    }
    return model = new Uint8Array(await new Blob(parts).arrayBuffer());
  };
  const startWorker = () => new Promise((ok, no) => {
    const w = new Worker('js/hands-worker.js'), fail = e => { w.terminate(); no(e); };
    w.onerror = () => fail(new Error('Worker did not start'));
    w.onmessage = ({ data }) => { if (data.ready) { w.onerror = null; w.onmessage = receive; worker = w; ok(); } else fail(new Error(data.error)); };
    w.postMessage({ lib: LIB, model, options: OPTIONS });
  });
  const startLocal = async () => {
    const { FilesetResolver, HandLandmarker } = await import(`${LIB}/vision_bundle.mjs`);
    const files = await FilesetResolver.forVisionTasks(`${LIB}/wasm`);
    const make = delegate => HandLandmarker.createFromOptions(files, { ...OPTIONS, baseOptions: { modelAssetBuffer: model, delegate } });
    try { local = await make('GPU'); } catch { local = await make('CPU'); }
  };
  const loadModel = () => loading ??= getModel().then(startWorker).catch(e => { console.warn('Tracking on the main thread:', e); return startLocal(); }).catch(e => { loading = null; throw e; });

  let stream = null, last = -1, busy = false, result = null;
  const receive = ({ data }) => { busy = false; result = data; };

  window.Hands = {
    progress: 0, preload: () => loadModel().catch(() => {}), time: 0, // time: when the frame just returned by read() was taken, in seconds
    async start(video) {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
      try { video.srcObject = stream; await video.play(); await loadModel(); } catch (e) { this.stop(video); throw e; }
      last = -1; result = null;
    },
    stop(video) { stream?.getTracks().forEach(t => t.stop()); stream = null; result = null; video.srcObject = null; },
    // Returns the newest tracked hands once, or null when there is nothing new.
    read(video, W, H) {
      if (!stream || video.readyState < 2) return null;
      const t = performance.now();
      if (video.currentTime !== last && !busy) {
        last = video.currentTime;
        if (worker) {
          busy = true;
          createImageBitmap(video).then(frame => worker.postMessage({ frame, t }, [frame])).catch(() => { busy = false; });
        } else if (local) result = { hands: local.detectForVideo(video, t).landmarks, t };
      }
      if (!result) return null;
      const { hands, t: taken } = result; result = null; this.time = taken / 1000;
      const s = Math.max(W / video.videoWidth, H / video.videoHeight), w = video.videoWidth * s, h = video.videoHeight * s;
      return hands.map(l => l.map(p => ({ x: ((1 - p.x) * w - (w - W) / 2) / W, y: (p.y * h - (h - H) / 2) / H }))); // same crop as object-fit: cover
    }
  };
}
