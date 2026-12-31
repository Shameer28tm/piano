// Camera playing: tracks fingertips with MediaPipe and turns a dip below the line into a key press.
// The video is processed on this device and is never uploaded or stored.
{
  const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
  const TIPS = [8, 12, 16, 20]; // index to little finger; the thumb moves with the others, so it is left out
  const LINE = .6, LIFT = .035, LOST = .15; // stage fractions, stage fractions, seconds

  // Pure tracking logic. feed(hands, t): each hand is 21 {x, y} points in stage fractions, mirrored.
  const makeTracker = ({ keyAt, press, release }) => {
    let hands = [], serial = 0;
    const lift = f => { if (f.key != null) { release(f.key, f.id); f.key = null; } };
    return {
      tips: () => hands.flatMap(h => h.fingers),
      reset() { hands.forEach(h => h.fingers.forEach(lift)); hands = []; },
      feed(found, t) {
        const free = new Set(hands);
        for (const pts of found) {
          // Match to the closest hand from the last frame, so fingers keep their identity.
          let hand = null, best = .3;
          for (const h of free) {
            const d = Math.hypot(h.x - pts[9].x, h.y - pts[9].y);
            if (d < best) { best = d; hand = h; }
          }
          if (hand) free.delete(hand);
          else {
            const n = serial++;
            hand = { fingers: TIPS.map(tip => ({ tip, id: `cam${n}-${tip}`, key: null, armed: false, x: pts[tip].x, y: pts[tip].y, t })) };
            hands.push(hand);
          }
          hand.x = pts[9].x; hand.y = pts[9].y; hand.seen = t;
          const struck = [];
          for (const f of hand.fingers) {
            const p = pts[f.tip], speed = (p.y - f.y) / Math.max(.008, t - f.t);
            f.x += (p.x - f.x) * .7; f.y = p.y; f.t = t;
            if (p.y < LINE - LIFT) { lift(f); f.armed = true; }
            else if (p.y > LINE && f.armed) { f.armed = false; struck.push([f, speed]); }
          }
          if (struck.length === TIPS.length) continue; // the whole hand dropped, which is not playing
          for (const [f, speed] of struck) {
            f.key = keyAt(f.x);
            if (f.key != null) press(f.key, Math.max(.45, Math.min(1, .45 + speed * .18)), f.id);
          }
        }
        hands = hands.filter(h => t - h.seen < LOST || (h.fingers.forEach(lift), false));
      }
    };
  };

  let landmarker = null;
  const loadModel = async () => {
    if (landmarker) return landmarker;
    const { FilesetResolver, HandLandmarker } = await import(`${LIB}/vision_bundle.mjs`);
    const files = await FilesetResolver.forVisionTasks(`${LIB}/wasm`);
    const make = delegate => HandLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numHands: 2,
      minHandDetectionConfidence: .6, minHandPresenceConfidence: .6, minTrackingConfidence: .6
    });
    try { landmarker = await make('GPU'); } catch { landmarker = await make('CPU'); }
    return landmarker;
  };

  let stream = null, last = -1;
  window.Hands = {
    LINE, makeTracker,
    async start(video) {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 } } });
      try { video.srcObject = stream; await video.play(); await loadModel(); } catch (e) { this.stop(video); throw e; }
      last = -1;
    },
    stop(video) { stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; },
    // Returns hands for a new video frame, or null if there is no new frame.
    read(video, W, H) {
      if (!landmarker || !stream || video.readyState < 2 || video.currentTime === last) return null;
      last = video.currentTime;
      const s = Math.max(W / video.videoWidth, H / video.videoHeight), w = video.videoWidth * s, h = video.videoHeight * s;
      return landmarker.detectForVideo(video, performance.now()).landmarks.map(l =>
        l.map(p => ({ x: ((1 - p.x) * w - (w - W) / 2) / W, y: (p.y * h - (h - H) / 2) / H }))); // same crop as object-fit: cover
    }
  };
}
