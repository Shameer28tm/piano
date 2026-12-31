// Air String. Bring both pinched hands together and pull apart to make a string, let go to leave it in the air,
// then cross it with a fingertip to pluck it.
{
  const SCALES = { mohanam: [0, 2, 4, 7, 9], hamsadhwani: [0, 2, 4, 7, 11], major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], all: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };
  const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const TIPS = [4, 8, 12, 16, 20];
  const LOW = 45, HIGH = 79, SHORT = .15, LONG = 1.4; // midi range; string length over the stage's shorter side
  const LOST = .3;    // seconds a hand may vanish before it counts as gone
  const REST = .35;   // seconds without plucks after a string is made, while the hands open
  const AGAIN = .1;   // shortest time between plucks of one string by the same finger
  const SWEEP = .3;   // other fingers of a hand following the first across a string count as the same pluck
  const CLOSE = 1.3;  // hands count as together when the pinches are this near, in palm lengths
  const ARMED = .9;   // seconds after touching in which pulling apart makes a string
  const AHEAD = .75;  // how much of the camera delay to make up by following a fast finger's motion
  const REACH = .08;  // how close a pinch must be to the end of a string to take hold of it
  const EDGE = .012;  // a tip must clear a string by this much, so a resting finger stays silent
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const label = m => NAMES[m % 12] + (Math.floor(m / 12) - 1);

  const pitch = (rel, scale) => {
    const want = HIGH - clamp((rel - SHORT) / (LONG - SHORT), 0, 1) * (HIGH - LOW), s = SCALES[scale];
    let best = LOW;
    for (let m = LOW; m <= HIGH; m++) if (s.includes(m % 12) && (!s.includes(best % 12) || Math.abs(m - want) < Math.abs(best - want))) best = m;
    return best;
  };

  // Pure logic. Positions are in units of the stage's shorter side, so motion is even in x and y.
  const makeAir = ({ scale, onPluck, onMake = () => {} }) => {
    let hands = [], serial = 0, tips = new Map(), quiet = -9, together = -9;
    const air = {
      strings: [], draft: null, grab: null,
      hands: () => hands,
      add(a, b, m) {
        const s = { id: serial++, a, b, m, last: new Map() };
        air.strings.push(s); return s;
      },
      armed: t => t - together < ARMED,
      // t is when the camera saw the hands; now is the present, a little later.
      feed(found, t, now = t) {
        const free = new Set(hands);
        for (const p of found) {
          let hand = null, best = .45;
          for (const h of free) { const d = dist(h.p[9], p[9]); if (d < best) { best = d; hand = h; } }
          if (hand) free.delete(hand); else hands.push(hand = { id: serial++, pinch: false, grips: [] });
          const size = Math.max(.01, dist(p[0], p[9])), gap = dist(p[4], p[8]) / size;
          hand.pinch = gap < (hand.pinch ? .38 : .28); // easier to keep than to start; tuned on real hands
          if (hand.p && t > hand.seen) {
            const dt = Math.max(.02, t - hand.seen);
            hand.v = TIPS.map((k, i) => { const o = hand.v?.[i] ?? { x: 0, y: 0 }; return { x: o.x * .35 + (p[k].x - hand.p[k].x) / dt * .65, y: o.y * .35 + (p[k].y - hand.p[k].y) / dt * .65 }; });
          }
          hand.p = p; hand.seen = t; hand.size = size;
          hand.mid = { x: (p[4].x + p[8].x) / 2, y: (p[4].y + p[8].y) / 2 };
          if (hand.pinch) { hand.grips.push({ t, x: (p[4].x + p[8].x) / 2, y: (p[4].y + p[8].y) / 2 }); if (hand.grips.length > 12) hand.grips.shift(); }
        }
        hands = hands.filter(h => t - h.seen < LOST);

        if (hands.length === 2) {
          const [h, k] = hands;
          if (dist(h.mid, k.mid) < CLOSE * (h.size + k.size) / 2) together = t;
        }
        const pin = hands.filter(h => h.pinch), d = air.draft;
        if (d) {
          if (d.hands.every(h => hands.includes(h) && h.pinch)) [d.a, d.b] = d.hands.map(h => h.grips.at(-1));
          else {
            // Opening the fingers moves them, so use where they were just before letting go.
            const [a, b] = d.hands.map(h => h.grips.findLast(g => t - g.t > .09) ?? h.grips[0]), rel = dist(a, b);
            air.draft = null; d.hands.forEach(h => { h.grips = []; });
            if (rel >= SHORT && t - d.t > .2) {
              const s = air.add({ x: a.x, y: a.y }, { x: b.x, y: b.y }, pitch(rel, scale()));
              quiet = t + REST; onMake(s);
            }
            together = -9; // the next string needs the hands together again
          }
        } else if (pin.length === 2 && t > quiet && air.armed(t)) {
          if (air.grab) { Object.assign(air.grab.s, air.grab.old); air.grab = null; } // the second hand pinched too: this is a new string
          pin.sort((x, y) => x.p[9].x - y.p[9].x);
          pin.forEach(h => { h.grips = h.grips.slice(-1); });
          air.draft = { hands: pin, t, a: pin[0].grips[0], b: pin[1].grips[0] };
        }
        // One pinching hand near the end of a string takes hold of it and retunes it.
        const q = air.grab;
        if (q) {
          const g = q.hand.grips.at(-1);
          if (hands.includes(q.hand) && q.hand.pinch) {
            if (q.moved || dist(g, q.from) > .03) { q.moved = true; q.s[q.end] = { x: g.x, y: g.y }; q.s.m = pitch(dist(q.s.a, q.s.b), scale()); }
          } else {
            const back = q.hand.grips.findLast(g => t - g.t > .09);
            if (q.moved) { if (back) q.s[q.end] = { x: back.x, y: back.y }; q.s.m = pitch(dist(q.s.a, q.s.b), scale()); quiet = t + REST; onMake(q.s); }
            q.hand.grips = []; air.grab = null;
          }
        } else if (!air.draft && t > quiet && pin.length === 1 && pin[0].grips.length === 1) {
          const g = pin[0].grips[0]; let best = REACH;
          for (const s of air.strings) for (const end of ['a', 'b']) {
            const d = dist(s[end], g);
            if (d < best) { best = d; air.grab = { s, end, hand: pin[0], from: g, moved: false, old: { a: s.a, b: s.b, m: s.m } }; }
          }
        }
        for (const h of hands) if (!h.pinch && !air.draft && air.grab?.hand !== h) h.grips = [];
        air.glide(now);
      },
      // Checks the fingertips against the strings, moved on to where fast ones are by now.
      glide(now) {
        if (air.draft || air.armed(now)) { tips.clear(); return; }
        const pts = [];
        for (const h of hands) {
          const late = now - h.seen;
          if (h === air.grab?.hand || late > .2) continue;
          TIPS.forEach((k, i) => {
            const v = h.v?.[i], fast = v ? clamp((Math.hypot(v.x, v.y) - .35) / .5, 0, 1) : 0, go = fast * AHEAD * Math.min(late, .13);
            pts.push([`${h.id}-${k}`, { x: h.p[k].x + (v?.x ?? 0) * go, y: h.p[k].y + (v?.y ?? 0) * go }, h.id]);
          });
        }
        air.touch(pts, now);
      },
      // Finds tips that moved from one side of a string to the other.
      touch(pts, t) {
        const next = new Map();
        for (const [id, p, who] of pts) for (const s of air.strings) {
          const L = dist(s.a, s.b) || 1e-6, ux = (s.b.x - s.a.x) / L, uy = (s.b.y - s.a.y) / L;
          const side = (p.x - s.a.x) * uy - (p.y - s.a.y) * ux, along = ((p.x - s.a.x) * ux + (p.y - s.a.y) * uy) / L;
          const key = `${id}/${s.id}`, old = tips.get(key), far = Math.abs(side) > EDGE;
          let from = old?.from ?? 0;
          if (far) {
            if (old && from && Math.sign(side) !== from) {
              const f = Math.sign(old.side) === Math.sign(side) ? 1 : Math.abs(old.side) / (Math.abs(old.side) + Math.abs(side));
              const at = old.along + (along - old.along) * f; // where it crossed, even if the finger was fast
              const dir = Math.sign(side), was = s.last.get(who), gone = was ? t - was.t : 9;
              const same = gone < AGAIN || (was && was.id !== id && was.dir === dir && gone < SWEEP);
              if (at > -.03 && at < 1.03 && t > quiet && !same) {
                s.last.set(who, { t, id, dir });
                onPluck({ s, v: clamp(.45 + Math.abs(side - old.side) / Math.max(.016, t - old.t) * .16, .45, 1), at: clamp(at, 0, 1), dir });
              }
            }
            from = Math.sign(side);
          }
          next.set(key, { side, along, from, t });
        }
        tips = next;
      }
    };
    return air;
  };
  window.Air = { makeAir, pitch, label };

  if (typeof document !== 'undefined') {
    const $ = id => document.getElementById(id), video = $('video'), cv = $('stage'), g = cv.getContext('2d');
    const now = () => performance.now() / 1000, say = t => { if ($('status').textContent !== t) $('status').textContent = t; };
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W = 0, H = 0, S = 1, on = false, sparks = [], rings = [], mouse = null, drag = null, plucks = 0;
    const waves = new Map(); // string id -> { t, v, at, dir, voice }

    // In song mode every pluck plays the next note of the song, whichever string it is.
    let step = 0, auto = null, ringing = [], shown = null;
    const song = () => Songs.find(x => x.id === $('song').value);
    const ring = (m, v) => { const voice = Sound.start($('sound').value, m, v); ringing.push(voice); if (ringing.length > 14) ringing.shift().stop(); return voice; };
    const next = v => {
      const { steps } = song(), n = steps[step % steps.length];
      step = step % steps.length + 1; if (step === steps.length) setTimeout(party, 700); ring(n.m, v); n.bass.forEach(m => ring(m, v * .7));
      shown = { t: now(), text: `${label(n.m)}  ${step} / ${steps.length}` };
    };
    // The end of a song sets off bells and fireworks.
    let bursts = [], cheer = -9;
    const party = () => {
      cheer = now(); Sound.celebrate();
      if (!calm) for (let i = 0; i < 7; i++) bursts.push({ t: now() + i * .32, x: W * (.14 + .72 * Math.random()), y: H * (.14 + .36 * Math.random()), hue: 170 + 165 * Math.random(), n: 26 });
    };
    const drawParty = t => {
      bursts = bursts.filter(b => t - b.t < 1.5);
      for (const b of bursts) {
        const e = t - b.t; if (e < 0) continue;
        g.globalAlpha = 1 - e / 1.5; g.strokeStyle = `hsl(${b.hue} 95% 68%)`; g.lineWidth = 2.5; g.lineCap = 'round';
        for (let i = 0; i < b.n; i++) { const q = i / b.n * 6.283, far = S * .26 * (1 - Math.exp(-3 * e)), near = far * .82, fall = 60 * e * e; g.beginPath(); g.moveTo(b.x + Math.cos(q) * near, b.y + Math.sin(q) * near + fall); g.lineTo(b.x + Math.cos(q) * far, b.y + Math.sin(q) * far + fall); g.stroke(); }
      }
      if (t - cheer < 3.5) { g.globalAlpha = Math.min(1, 3.5 - t + cheer); g.fillStyle = '#fdfff4'; g.textAlign = 'center'; g.font = `600 ${Math.min(64, W / 11)}px Unbounded, system-ui, sans-serif`; g.fillText('Happy New Year', W / 2, H * .45); }
      g.globalAlpha = 1;
    };
    const play = (s, v, at = .3, dir = 1, own = false) => {
      if (own || !song()) { waves.get(s.id)?.voice?.stop(); waves.set(s.id, { t: now(), v, at, dir, voice: ring(s.m, v) }); }
      else { if (!shown || now() - shown.t > .12) next(v); waves.set(s.id, { t: now(), v, at, dir }); } // a strum counts as one note
      const x = (s.a.x + (s.b.x - s.a.x) * at) * S, y = (s.a.y + (s.b.y - s.a.y) * at) * S;
      rings.push({ x, y, t: now(), v, c: tint(s) });
      if (!calm) for (let i = 0; i < 4 + 6 * v; i++) { const q = Math.random() * 6.3, k = 40 + Math.random() * 240 * v; sparks.push({ x, y, vx: Math.cos(q) * k, vy: Math.sin(q) * k, t: now() }); }
    };
    const air = makeAir({ scale: () => $('scale').value, onPluck: ({ s, v, at, dir }) => { plucks++; play(s, v, at, dir); }, onMake: s => play(s, .6, .5, 1, true) });

    const drop = () => { air.strings = []; air.grab = null; for (const w of waves.values()) w.voice?.stop(); waves.clear(); };
    const size = () => {
      const r = Math.min(1.5, devicePixelRatio || 1), w = W / S, h = H / S;
      W = innerWidth; H = innerHeight; S = Math.min(W, H); cv.width = W * r; cv.height = H * r; g.setTransform(r, 0, 0, r, 0, 0);
      if (w && h) for (const s of air.strings) for (const p of [s.a, s.b]) { p.x *= W / S / w; p.y *= H / S / h; }
    };
    addEventListener('resize', size); size();

    // Colour follows length, so it shifts while a string is pulled or retuned: short aqua, then blue, violet and pink.
    const tint = s => `hsl(${170 + 165 * clamp((dist(s.a, s.b) - SHORT) / (LONG - SHORT) * 1.25, 0, 1)} 95% 64%)`;
    const px = p => ({ x: p.x * S, y: p.y * S });
    const drawString = (s, t, draft) => {
      const a = px(s.a), b = px(s.b), L = dist(a, b) || 1, nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L, w = waves.get(s.id), age = w ? t - w.t : 9;
      const amp = age < 2.5 ? Math.min(26, 5 + L * .05) * w.v * Math.exp(-age * 2.6) : 0, c = tint(s), hot = Math.exp(-age * 3);
      g.beginPath();
      for (let i = 0; i <= 48; i++) {
        const k = i / 48, y = amp * (Math.sin(Math.PI * k) * Math.cos(age * 48) * -(w?.dir ?? 1) + .5 * Math.sin(2 * Math.PI * k) * Math.cos(age * 91));
        g.lineTo(a.x + (b.x - a.x) * k + nx * y, a.y + (b.y - a.y) * k + ny * y);
      }
      g.lineCap = g.lineJoin = 'round'; g.strokeStyle = c;
      for (const [lw, o] of [[20 + 16 * hot, .1 + .12 * hot], [9 + 6 * hot, .25 + .2 * hot], [4, .9]]) { g.lineWidth = lw; g.globalAlpha = o; g.stroke(); }
      g.globalAlpha = 1; g.lineWidth = 1.6; g.strokeStyle = '#fdfff4'; g.stroke();
      for (const p of [a, b]) { g.beginPath(); g.arc(p.x, p.y, draft ? 9 : 5, 0, 7); g.fillStyle = '#fdfff4'; g.fill(); g.lineWidth = 2; g.strokeStyle = c; g.stroke(); }
      g.fillStyle = '#fdfff4'; g.textAlign = draft ? 'center' : 'left'; g.font = `600 ${draft ? 30 : 14}px Unbounded, system-ui, sans-serif`;
      if (draft) g.fillText(label(s.m), (a.x + b.x) / 2, Math.max(40, (a.y + b.y) / 2 - 24)); else g.fillText(label(s.m), Math.min(a.x, b.x) + 6, (a.x < b.x ? a.y : b.y) - 11);
    };
    // One dot per hand: at the index fingertip, or between the fingers while pinching.
    const drawHands = t => {
      const near = air.armed(t) && !air.draft;
      for (const h of air.hands()) {
        const to = px(h.pinch ? h.mid : h.p[8]), d = h.dot ??= { ...to };
        d.x += (to.x - d.x) * .6; d.y += (to.y - d.y) * .6;
        g.globalAlpha = .28; g.fillStyle = near || h.pinch ? '#b8f01c' : '#fdfff4';
        g.beginPath(); g.arc(d.x, d.y, near ? 24 : 15, 0, 7); g.fill();
        g.globalAlpha = 1; g.beginPath(); g.arc(d.x, d.y, 7, 0, 7); g.fill();
      }
    };
    const hint = t => {
      const n = air.hands().length, k = air.strings.length;
      if (air.draft) return 'Pull apart, then open your fingers to leave the string there.';
      if (!n) return 'Show both hands to the camera.';
      if (air.armed(t)) return 'Now keep pinching and pull apart.';
      if (!k) return 'Pinch thumb and index finger on both hands, bring the hands together, then pull apart.';
      if (air.grab?.moved) return 'Move to retune the string, then open your fingers.';
      return plucks < 4 ? (song() ? `Pluck it again and again to play ${song().name}.` : 'Pluck it with a fingertip, or bring pinched hands together to make another.') : '';
    };
    let drawn = 0;
    const frame = () => {
      requestAnimationFrame(frame);
      const t = now();
      if (on) {
        const seen = Hands.read(video, W, H);
        if (seen) air.feed(seen.map(h => h.map(p => ({ x: p.x * W / S, y: p.y * H / S }))), Hands.time, t); else air.glide(t);
        if (t - drawn < .03) return; // 30 drawings a second leave the graphics chip free for tracking
        say(hint(t));
      } else if (mouse && !drag) air.touch([['mouse', mouse, 'mouse']], t);
      $('intro').hidden = on || !!auto || air.strings.length > 0 || t - cheer < 4;
      drawn = t; g.clearRect(0, 0, W, H);
      for (const s of air.strings) if (s !== air.grab?.s) drawString(s, t);
      if (air.grab) drawString(air.grab.s, t, true);
      const d = drag && dist(drag.a, drag.b) > .05 ? drag : air.draft;
      if (d) drawString({ id: -1, a: d.a, b: d.b, m: pitch(dist(d.a, d.b), $('scale').value) }, t, true);
      if (on) drawHands(t);
      drawParty(t);
      if (shown && t - shown.t < 1.6) { g.globalAlpha = Math.min(1, (1.6 - t + shown.t) * 2); g.fillStyle = '#fdfff4'; g.textAlign = 'center'; g.font = '600 22px Unbounded, system-ui, sans-serif'; g.fillText(shown.text, W / 2, H - (W < 800 ? 176 : 92)); g.globalAlpha = 1; }
      rings = rings.filter(r => t - r.t < .6);
      for (const r of rings) { const e = (t - r.t) / .6; g.globalAlpha = 1 - e; g.lineWidth = 2; g.strokeStyle = r.c; g.beginPath(); g.arc(r.x, r.y, 8 + 46 * r.v * Math.sqrt(e), 0, 7); g.stroke(); }
      sparks = sparks.filter(s => t - s.t < .8);
      for (const s of sparks) { const e = t - s.t; g.globalAlpha = 1 - e / .8; g.fillStyle = '#efffc0'; g.beginPath(); g.arc(s.x + s.vx * e, s.y + s.vy * e + 90 * e * e, 2, 0, 7); g.fill(); }
      g.globalAlpha = 1;
    };

    // Mouse or touch: move across a string to pluck it, drag to draw a new one, tap one to play it.
    const at = e => ({ x: e.clientX / S, y: e.clientY / S });
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); mouse = null; drag = { a: at(e), b: at(e) }; });
    cv.addEventListener('pointermove', e => { if (drag) drag.b = at(e); else mouse = at(e); });
    cv.addEventListener('pointercancel', () => { drag = null; });
    cv.addEventListener('pointerleave', () => { mouse = null; });
    cv.addEventListener('pointerup', () => {
      if (!drag) return;
      const { a, b } = drag, rel = dist(a, b); drag = null;
      if (rel >= SHORT) { play(air.add(a, b, pitch(rel, $('scale').value)), .6, .5, 1, true); return; }
      let hit = null, best = .05;
      for (const s of air.strings) {
        const L = dist(s.a, s.b), k = clamp(((a.x - s.a.x) * (s.b.x - s.a.x) + (a.y - s.a.y) * (s.b.y - s.a.y)) / (L * L), 0, 1);
        const gap = Math.hypot(a.x - s.a.x - (s.b.x - s.a.x) * k, a.y - s.a.y - (s.b.y - s.a.y) * k);
        if (gap < best) { best = gap; hit = [s, k]; }
      }
      if (hit) play(hit[0], .75, hit[1]);
    });
    for (const type of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(type, Sound.wake);
    $('undo').onclick = () => { air.grab = null; const s = air.strings.pop(); if (s) { waves.get(s.id)?.voice?.stop(); waves.delete(s.id); } };
    $('clear').onclick = drop;
    // Plays the whole song by itself, shaking the strings that are there.
    const halt = () => { clearTimeout(auto); auto = null; $('auto').textContent = 'Play song'; };
    const run = () => {
      const { steps } = song(), i = step % steps.length, wait = steps[i + 1] ? steps[i + 1].t - steps[i].t : 0, all = air.strings;
      if (all.length) play(all[i % all.length], .7, .3 + .4 * Math.random()); else next(.7);
      if (wait) auto = setTimeout(run, wait * 1000); else halt();
    };
    $('auto').onclick = () => { if (auto) halt(); else { Sound.wake(); step = 0; $('auto').textContent = 'Stop song'; run(); } };
    const pick = () => { halt(); step = 0; shown = null; $('auto').hidden = !song(); $('scale').hidden = !!song(); };
    for (const s of Songs) $('song').append(new Option(s.name, s.id));
    $('song').value = 'syne'; $('song').onchange = pick; pick();

    $('go').onclick = async () => {
      if (on) { on = false; air.feed([], now() + 9); air.draft = air.grab = null; Hands.stop(video); video.hidden = true; $('go').textContent = 'Try it with your camera'; say(''); return; }
      if (!navigator.mediaDevices?.getUserMedia) { say('This browser or page cannot use a camera.'); return; }
      $('go').disabled = true; say('Starting the camera. Allow it if your browser asks…');
      const wait = setInterval(() => { if (video.srcObject) say(Hands.progress < 1 ? `Loading hand tracking, first time only… ${Math.round(Hands.progress * 100)}%` : 'Getting hand tracking ready…'); }, 200);
      try {
        await Hands.start(video); clearInterval(wait); on = true; plucks = 0; mouse = null;
        video.hidden = false; $('go').textContent = 'Stop camera';
      } catch (e) {
        clearInterval(wait); console.warn(e);
        say(e.name === 'NotAllowedError' ? 'Camera access was blocked. Allow it in your browser’s site settings, then try again.' : e.name === 'NotFoundError' ? 'No camera was found.' : e.name === 'NotReadableError' ? 'Another app is using the camera.' : 'Hand tracking did not load. Check your connection and try again.');
      }
      $('go').disabled = false;
    };
    window.Air.live = air; // handy for checking state from the console
    requestAnimationFrame(frame);
    Sound.load().then(Hands.preload); // sounds first, then the tracker, so the camera starts quickly
  }
}
