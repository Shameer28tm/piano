// Webcam hand tracking with MediaPipe.
// The video is processed on this device and is never uploaded or stored.
{
  const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0';
  const MODELS = ['models/hand_landmarker.task', 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task']; // our copy, then Google's
  const OPTIONS = { runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: .5, minHandPresenceConfidence: .5, minTrackingConfidence: .5 };
  let worker = null, local = null, loading = null; // local: main-thread tracker for browsers without worker support

  // Downloads the model with progress; about 8 MB the first time, then cached by the browser.
  let model = null;
  const getModel = async () => {
    for (const url of [...MODELS, MODELS[0]]) if (!model) try { model = await download(url); } catch (e) { console.warn('Model download failed:', url, e); }
    if (!model) throw new Error('No hand tracking model');
  };
  const download = async url => {
    const r = await fetch(url), total = +r.headers.get('content-length') || 7.8e6, parts = [];
    if (!r.ok) throw new Error('Model ' + r.status);
    let got = 0;
    for (const reader = r.body.getReader(); ;) {
      const { done, value } = await reader.read(); if (done) break;
      parts.push(value); got += value.length; window.Hands.progress = Math.min(1, got / total);
    }
    return new Uint8Array(await new Blob(parts).arrayBuffer());
  };
  const startWorker = () => new Promise((ok, no) => {
    const w = new Worker('js/hands-worker.js'), fail = e => { w.terminate(); no(e); };
    w.onerror = () => fail(new Error('Worker did not start'));
    w.onmessage = ({ data }) => { if (data.ready) { w.onerror = null; w.onmessage = e => receive(e.data); worker = w; ok(); } else fail(new Error(data.error)); };
    w.postMessage({ lib: LIB, model, options: OPTIONS });
  });
  const startLocal = async () => {
    const { FilesetResolver, HandLandmarker } = await import(`${LIB}/vision_bundle.mjs`);
    const files = await FilesetResolver.forVisionTasks(`${LIB}/wasm`);
    const make = delegate => HandLandmarker.createFromOptions(files, { ...OPTIONS, baseOptions: { modelAssetBuffer: model, delegate } });
    try { local = await make('GPU'); } catch { local = await make('CPU'); }
  };
  const loadModel = () => loading ??= getModel().then(startWorker).catch(e => { console.warn('Tracking on the main thread:', e); return startLocal(); }).catch(e => { loading = null; throw e; });

  // The tracker needs several camera frames per answer. Meanwhile, the points it found are followed
  // from frame to frame, so every camera frame gives up-to-date fingers.
  const FOLLOW = [0, 4, 8, 9, 12, 16, 20], KEEP = 14;
  const grab = Flow.makeGrabber();
  let stream = null, last = -1, busy = false, sent = 0, frames = [], hands = [], fresh = false, run = 0;

  const follow = (hand, from, to) => hand.map((p, i) => (FOLLOW.includes(i) && Flow.step(from, to, p.x, p.y)) || p);
  const receive = ({ hands: found, t, run: of }) => {
    busy = false;
    if (!stream || of !== run) return;
    const i = frames.findIndex(f => f.t === t);
    if (i < 0) return;
    hands = found;
    for (let j = i; j < frames.length - 1; j++) hands = hands.map(h => follow(h, frames[j].image, frames[j + 1].image)); // catch up with the present
    fresh = true;
  };
  const detect = (video, t) => {
    if (busy || t === sent) return;
    sent = t; const of = run;
    if (worker) {
      busy = true;
      createImageBitmap(video).then(frame => worker.postMessage({ frame, t, run: of }, [frame])).catch(() => { busy = false; });
    } else if (local) receive({ hands: local.detectForVideo(video, t).landmarks, t, run: of });
  };

  window.Hands = {
    progress: 0, preload: () => loadModel().catch(() => {}), time: 0, // time: when the hands returned by read() were seen, in seconds
    async start(video) {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60, min: 24 } } })
        .catch(e => { if (e.name !== 'OverconstrainedError') throw e; return navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user' } }); });
      try { video.srcObject = stream; await video.play(); await loadModel(); } catch (e) { this.stop(video); throw e; }
      last = -1; frames = []; hands = []; fresh = false; busy = false; run++;
    },
    stop(video) { stream?.getTracks().forEach(t => t.stop()); stream = null; frames = []; hands = []; video.srcObject = null; },
    // Call on every screen refresh. Returns the hands when there is something new, otherwise null.
    read(video, W, H) {
      if (!stream || video.readyState < 2) return null;
      if (video.currentTime !== last && performance.now() - (frames.at(-1)?.t ?? 0) > 24) {
        last = video.currentTime;
        const frame = { t: performance.now(), image: grab(video) }, before = frames.at(-1);
        if (before) hands = hands.map(h => follow(h, before.image, frame.image));
        frames.push(frame); if (frames.length > KEEP) frames.shift();
        fresh = true; detect(video, frame.t);
      }
      if (!fresh) return null;
      fresh = false; this.time = frames.at(-1).t / 1000;
      const s = Math.max(W / video.videoWidth, H / video.videoHeight), w = video.videoWidth * s, h = video.videoHeight * s;
      return hands.map(l => l.map(p => ({ x: ((1 - p.x) * w - (w - W) / 2) / W, y: (p.y * h - (h - H) / 2) / H }))); // same crop as object-fit: cover
    }
  };
}
