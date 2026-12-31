// Air String: pinch to make a string, cross it with a fingertip to pluck it.
{
  const SCALES = { mohanam: [0, 2, 4, 7, 9], hamsadhwani: [0, 2, 4, 7, 11], major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
  const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const HOLD = .18, GAP = .11; // seconds: ride out tracking dropouts; shortest time between plucks
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // Short string = high note. rel is string length over the stage's shorter side.
  const pitch = (rel, scale) => {
    const s = SCALES[scale], n = s.length * 2 + 1, i = Math.round((1 - clamp((rel - .2) / 1.1, 0, 1)) * (n - 1));
    return 48 + 12 * Math.floor(i / s.length) + s[i % s.length]; // C3 to C5
  };
  const smooth = rel => (1 - clamp((rel - .2) / 1.1, 0, 1)) * 24;

  // Pure logic in pixels. feed(hands, t, W, H) calls pluck({ rel, v, at, x, y }).
  const makeAir = pluck => {
    let hands = [], serial = 0, tips = new Map(), lastPluck = -9;
    const air = {
      a: null, b: null, rel: 0,
      feed(found, t, W, H) {
        const S = Math.min(W, H), free = new Set(hands);
        for (const f of found) {
          const p = f.map(q => ({ x: q.x * W, y: q.y * H })), size = Math.max(1, dist(p[0], p[9]));
          let hand = null, best = S * .5;
          for (const h of free) { const d = dist(h.p[9], p[9]); if (d < best) { best = d; hand = h; } }
          if (hand) free.delete(hand); else hands.push(hand = { id: serial++, pinch: false });
          const gap = dist(p[4], p[8]) / size;
          hand.pinch = gap < (hand.pinch ? .48 : .32); // easier to keep than to start
          hand.p = p; hand.seen = t;
          hand.grip = { x: (p[4].x + p[8].x) / 2, y: (p[4].y + p[8].y) / 2 };
        }
        hands = hands.filter(h => t - h.seen < HOLD);
        const pin = hands.filter(h => h.pinch).slice(0, 2);
        const was = air.a && { a: air.a, b: air.b, key: air.key };
        if (!pin.length) { air.a = air.b = null; air.key = ''; tips.clear(); return; }
        // One pinching hand hangs its string from the top, so the other hand is free to pluck.
        const ends = pin.length === 2 ? pin.sort((x, y) => x.grip.x - y.grip.x).map(h => h.grip) : [{ x: W / 2, y: H * .06 }, pin[0].grip];
        air.a = ends[0]; air.b = ends[1]; air.key = pin.map(h => h.id).join(); air.rel = dist(...ends) / S;
        const pts = [];
        for (const h of hands) for (const k of h.pinch ? [16, 20] : [8, 12, 16, 20]) if (h.seen === t) pts.push([`${h.id}-${k}`, h.p[k]]);
        air.touch(pts, t, S, was?.key === air.key);
      },
      // Detects points crossing the string from one side to the other.
      touch(pts, t, S, steady = true) {
        const { a, b } = air, L = dist(a, b), next = new Map();
        for (const [id, p] of pts) {
          const ux = (b.x - a.x) / (L || 1), uy = (b.y - a.y) / (L || 1);
          const side = ((p.x - a.x) * uy - (p.y - a.y) * ux) / S, along = ((p.x - a.x) * ux + (p.y - a.y) * uy) / (L || 1);
          const old = steady ? tips.get(id) : null, far = Math.abs(side) > .012;
          let from = old?.from ?? 0;
          if (old && far && from && Math.sign(side) !== from && along > .03 && along < .97 && L > S * .12) {
            const v = clamp(.35 + Math.abs(side - old.side) / Math.max(.008, t - old.t) * .16, .35, 1);
            if (t - lastPluck > GAP) { lastPluck = t; pluck({ rel: L / S, v, at: along, x: p.x, y: p.y }); }
          }
          if (far) from = Math.sign(side);
          next.set(id, { side, from, t });
        }
        tips = next;
      },
      hands: () => hands
    };
    return air;
  };
  window.Air = { makeAir, pitch };

  if (typeof document !== 'undefined') {
    const $ = id => document.getElementById(id), video = $('video'), cv = $('stage'), g = cv.getContext('2d');
    const now = () => performance.now() / 1000, say = t => { $('status').textContent = t; };
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W = 0, H = 0, on = false, wave = null, voices = [], sparks = [], pointer = null, note = '';
    const size = () => { const r = devicePixelRatio || 1; W = innerWidth; H = innerHeight; cv.width = W * r; cv.height = H * r; g.setTransform(r, 0, 0, r, 0, 0); };
    addEventListener('resize', size); size();

    const pluck = ({ rel, v, at, x, y }) => {
      const m = pitch(rel, $('scale').value), voice = Sound.start($('sound').value, m, v), t = now();
      voices.push({ voice, base: smooth(rel), t }); if (voices.length > 8) voices.shift().voice.stop();
      wave = { t, v, at }; note = NAMES[m % 12] + (Math.floor(m / 12) - 1);
      if (!calm) for (let i = 0; i < 12 + 22 * v; i++) { const q = Math.random() * 6.3, s = 40 + Math.random() * 260 * v; sparks.push({ x, y, vx: Math.cos(q) * s, vy: Math.sin(q) * s, t }); }
    };
    const air = makeAir(pluck);

    const line = (a, b, t) => {
      const L = dist(a, b), nx = -(b.y - a.y) / (L || 1), ny = (b.x - a.x) / (L || 1), age = wave ? t - wave.t : 9;
      const amp = age < 2.5 ? Math.min(60, L * .09) * wave.v * Math.exp(-age * 2.4) : 0;
      g.beginPath();
      for (let i = 0; i <= 60; i++) {
        const s = i / 60, y = amp * (Math.sin(Math.PI * s) * Math.cos(age * 46) + .45 * Math.sin(2 * Math.PI * s) * Math.cos(age * 83)) + (calm ? 0 : Math.sin(Math.PI * s) * Math.sin(t * 1.7 + s * 5) * 3);
        g.lineTo(a.x + (b.x - a.x) * s + nx * y, a.y + (b.y - a.y) * s + ny * y);
      }
      const hot = Math.exp(-age * 2);
      g.lineCap = 'round'; g.globalCompositeOperation = 'lighter';
      for (const [w, c] of [[34 + 20 * hot, '#b8f01c14'], [16 + 10 * hot, '#b8f01c30'], [6, '#b8f01cb0'], [2, '#fbffe8']]) { g.lineWidth = w; g.strokeStyle = c; g.stroke(); }
      g.globalCompositeOperation = 'source-over';
      for (const p of [a, b]) { g.beginPath(); g.arc(p.x, p.y, 7, 0, 7); g.fillStyle = '#fbffe8'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#b8f01c'; g.stroke(); }
      if (age < 1.6) { g.globalAlpha = 1 - age / 1.6; g.fillStyle = '#fbffe8'; g.font = '600 34px Unbounded, system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(note, (a.x + b.x) / 2 + nx * 70, clamp((a.y + b.y) / 2 + ny * 70, 90, H - 90)); g.globalAlpha = 1; }
    };
    const LINKS = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]];
    const frame = () => {
      const t = now(); g.clearRect(0, 0, W, H);
      if (on) {
        const seen = Hands.read(video, W, H); if (seen) air.feed(seen, t, W, H);
        g.lineWidth = 1.5; g.strokeStyle = '#b8f01c80'; g.fillStyle = '#e9ffb0';
        for (const h of air.hands()) {
          for (const l of LINKS) { g.beginPath(); l.forEach(i => g.lineTo(h.p[i].x, h.p[i].y)); g.stroke(); }
          for (const p of h.p) { g.beginPath(); g.arc(p.x, p.y, 3, 0, 7); g.fill(); }
        }
        const n = air.hands().length;
        say(air.a ? '' : n ? 'Touch thumb and index finger together to make a string.' : 'Show your hands to the camera.');
      } else { // before the camera starts, a resting string you can play with the mouse or a finger
        air.a = { x: W * .1, y: H * .3 }; air.b = { x: W * .9, y: H * .24 }; air.rel = dist(air.a, air.b) / Math.min(W, H);
        if (pointer) air.touch([['mouse', pointer]], t, Math.min(W, H));
      }
      voices = voices.filter(v => t - v.t < 5);
      if (on && air.a) for (const v of voices) if (t - v.t < 2.5) v.voice.bend(clamp((smooth(air.rel) - v.base) * .5, -2, 2)); // stretch to bend
      if (air.a) line(air.a, air.b, t);
      sparks = sparks.filter(s => t - s.t < .9);
      for (const s of sparks) { const e = t - s.t; g.globalAlpha = 1 - e / .9; g.fillStyle = '#d6ff5c'; g.beginPath(); g.arc(s.x + s.vx * e, s.y + s.vy * e + 90 * e * e, 2.4, 0, 7); g.fill(); }
      g.globalAlpha = 1;
      requestAnimationFrame(frame);
    };

    for (const type of ['pointermove', 'pointerdown']) cv.addEventListener(type, e => { pointer = { x: e.clientX, y: e.clientY }; });
    for (const type of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(type, Sound.wake);
    $('go').onclick = async () => {
      if (on) { on = false; Hands.stop(video); video.hidden = true; $('intro').hidden = false; $('go').textContent = 'Try it with your camera'; say(''); return; }
      if (!navigator.mediaDevices?.getUserMedia) { say('This browser or page cannot use a camera.'); return; }
      $('go').disabled = true; say('Starting the camera. Allow it if your browser asks…');
      try {
        await Hands.start(video); on = true; air.a = null; video.hidden = false; $('intro').hidden = true; $('go').textContent = 'Stop camera';
      } catch (e) {
        console.warn(e);
        say(e.name === 'NotAllowedError' ? 'Camera access was blocked. Allow it in your browser’s site settings, then try again.' : e.name === 'NotFoundError' ? 'No camera was found.' : e.name === 'NotReadableError' ? 'Another app is using the camera.' : 'Hand tracking did not load. Check your connection and try again.');
      }
      $('go').disabled = false;
    };
    requestAnimationFrame(frame);
    Sound.load(() => {});
  }
}
