{
  const $ = id => document.getElementById(id);
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem('piano.' + k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('piano.' + k, JSON.stringify(v)); return true; } catch { return false; } }
  };
  const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const SARGAM = { 0: 'Sa', 2: 'Re', 4: 'Ga', 5: 'Ma', 7: 'Pa', 9: 'Dha', 11: 'Ni' };
  const isBlack = m => [1, 3, 6, 8, 10].includes(m % 12);
  const name = m => NAMES[m % 12] + (Math.floor(m / 12) - 1);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  // Physical key positions, so it works on any keyboard layout.
  const LOWER = ['KeyZ', 'KeyS', 'KeyX', 'KeyD', 'KeyC', 'KeyV', 'KeyG', 'KeyB', 'KeyH', 'KeyN', 'KeyJ', 'KeyM', 'Comma', 'KeyL', 'Period', 'Semicolon', 'Slash'];
  const UPPER = ['KeyQ', 'Digit2', 'KeyW', 'Digit3', 'KeyE', 'KeyR', 'Digit5', 'KeyT', 'Digit6', 'KeyY', 'Digit7', 'KeyU', 'KeyI', 'Digit9', 'KeyO', 'Digit0', 'KeyP'];
  const CODE = new Map([...LOWER.map((c, i) => [c, i]), ...UPPER.map((c, i) => [c, i + 12])]);
  const cap = c => ({ Comma: ',', Period: '.', Semicolon: ';', Slash: '/' })[c] ?? c.at(-1);

  /* ---------- state ---------- */
  let mode = 'listen', piece = null, playing = false, pos = 0, lastFrame = 0, idx = 0;
  let groups = [], gi = 0, hits = 0, misses = 0, autoOn = new Map();
  let lo = 48, hi = 72, base = 48, geo = new Map();
  let camOn = false, pedalOn = false, rec = null, recs = store.get('recordings', []);
  const held = new Map();     // midi -> { voice, sources, trail, note }
  const sustained = new Map(); // midi -> [{ voice, note }], ringing under the pedal
  const trails = [];          // rising bars in free play
  const keyEls = new Map();
  const now = () => performance.now() / 1000;
  const shift = () => +$('shift').value;
  const say = t => { if ($('status').textContent !== t) $('status').textContent = t; };

  /* ---------- keyboard drawing ---------- */
  const whites = (a, b) => { let n = 0; for (let m = a; m <= b; m++) if (!isBlack(m)) n++; return n; };
  const layout = () => {
    const w = $('keys').clientWidth, size = $('size').value;
    if (size === '88') { lo = 21; hi = 108; }
    else {
      let oct = size === 'auto' ? clamp(Math.floor(w / 7 / 38), 1, 6) : +size;
      lo = base; hi = lo + oct * 12;
      if (camOn && size === 'auto') { // few, wide keys are easier to hit in the air
        const mine = piece?.notes.filter(n => n.mine) ?? [];
        lo = base + 12; hi = lo + (w < 700 ? 12 : 24);
        if (mine.length) {
          const ms = mine.map(n => n.m);
          lo = Math.floor(Math.min(...ms) / 12) * 12; hi = Math.max(lo + 12, Math.ceil(Math.max(...ms) / 12) * 12);
        }
      } else if (piece && size === 'auto') { // keep the piece on the keyboard; when practising, zoom to that hand on small screens
        const mine = w < 800 ? piece.notes.filter(n => n.mine) : [], ms = (mine.length ? mine : piece.notes).map(n => n.m), a = Math.floor(Math.min(...ms) / 12) * 12, b = Math.ceil(Math.max(...ms) / 12) * 12;
        lo = Math.min(lo, a); hi = Math.max(hi, b);
        if (hi - lo > Math.max(oct * 12, b - a)) { lo = a; hi = Math.max(b, a + oct * 12); }
      }
      if (hi > 108) { lo = Math.max(24, lo - (hi - 108)); hi = 108; }
      if (lo < 21) lo = 21;
    }
    const n = whites(lo, hi), ww = 100 / n;
    let i = 0, html = '';
    geo = new Map();
    for (let m = lo; m <= hi; m++) {
      const b = isBlack(m), x = b ? i * ww - ww * .3 : i * ww, wd = b ? ww * .6 : ww;
      if (!b) i++;
      geo.set(m, { x: x / 100, w: wd / 100, b });
      html += `<div class="k ${b ? 'b' : 'w'}" data-m="${m}" style="left:${x}%;width:${wd}%"><span></span></div>`;
    }
    $('keys').innerHTML = html;
    keyEls.clear();
    for (const el of $('keys').children) keyEls.set(+el.dataset.m, el);
    $('keys').classList.toggle('tight', w / n < 20);
    $('range').textContent = `${name(lo)}–${name(hi)}`;
    label(); paintKeys(); fitCanvas();
  };
  const label = () => {
    const kind = $('labels').value, letters = new Map();
    for (const [c, i] of [...CODE].reverse()) letters.set(base + i, cap(c));
    for (const [c, i] of CODE) if (i >= 12 && UPPER.includes(c)) letters.set(base + i, cap(c));
    for (const [m, el] of keyEls) {
      const pc = m % 12;
      el.firstChild.textContent = kind === 'keys' ? letters.get(m) ?? '' : kind === 'abc' ? (isBlack(m) ? '' : pc ? NAMES[pc] : name(m)) : kind === 'sargam' ? SARGAM[pc] ?? '' : '';
    }
  };
  const paintKeys = () => {
    const want = mode === 'practise' && playing && groups[gi] ? groups[gi].left : null;
    for (const [m, el] of keyEls) {
      el.classList.toggle('on', held.has(m) || autoOn.has(m));
      el.classList.toggle('l', autoOn.get(m) === 'l');
      el.classList.toggle('want', !!want?.has(m) && !held.has(m));
    }
  };

  /* ---------- playing ---------- */
  const press = (m, v, source) => {
    if (m < 21 || m > 108) return;
    Sound.wake();
    const was = held.get(m);
    if (was) {
      if (was.sources.has(source)) return;
      was.sources.add(source);
      return;
    }
    // Restriking a string that is ringing under the pedal damps the old sound.
    sustained.get(m)?.forEach(s => endNote(s)); sustained.delete(m);
    const trail = { m, t: now(), end: null }, note = rec ? { t: now() - rec.t0, d: 0, m, v: +v.toFixed(2), h: 'r' } : null;
    if (note) rec.notes.push(note);
    held.set(m, { voice: Sound.start($('sound').value, clamp(m + shift(), 9, 120), v), sources: new Set([source]), trail, note });
    if (!piece) trails.push(trail);
    judge(m); paintKeys();
  };
  const endNote = s => { s.voice.stop(); if (s.note && rec) s.note.d = Math.max(.05, now() - rec.t0 - s.note.t); };
  const release = (m, source) => {
    const h = held.get(m);
    if (!h || !h.sources.delete(source) || h.sources.size) return;
    held.delete(m); h.trail.end = now();
    if (pedalOn) { const a = sustained.get(m) ?? []; a.push(h); sustained.set(m, a); } else endNote(h);
    paintKeys();
  };
  const pedal = on => {
    pedalOn = on; $('pedal').setAttribute('aria-pressed', on);
    if (!on) { for (const a of sustained.values()) a.forEach(endNote); sustained.clear(); }
  };
  const releaseAll = () => {
    for (const [m, h] of [...held]) for (const s of [...h.sources]) release(m, s);
    pointers.clear(); pedal(false);
  };

  // iPhones only unlock audio when a touch ends.
  for (const type of ['pointerup', 'touchend', 'click']) addEventListener(type, Sound.wake);

  /* ---------- pointer, computer keyboard, MIDI ---------- */
  const pointers = new Map();
  const keyAt = e => {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.k');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { m: +el.dataset.m, v: .45 + .5 * clamp((e.clientY - r.top) / r.height, 0, 1) }; // lower on the key is louder
  };
  $('keys').addEventListener('pointerdown', e => {
    if (e.button) return;
    e.preventDefault(); $('keys').releasePointerCapture?.(e.pointerId);
    const k = keyAt(e); if (!k) return;
    pointers.set(e.pointerId, k.m); press(k.m, k.v, 'p' + e.pointerId);
  });
  addEventListener('pointermove', e => { // slide across keys for a glissando
    if (!pointers.has(e.pointerId)) return;
    const k = keyAt(e), old = pointers.get(e.pointerId);
    if (k?.m === old) return;
    if (old !== null) release(old, 'p' + e.pointerId);
    pointers.set(e.pointerId, k?.m ?? null);
    if (k) press(k.m, k.v, 'p' + e.pointerId);
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => {
    const m = pointers.get(e.pointerId);
    if (m != null) release(m, 'p' + e.pointerId);
    pointers.delete(e.pointerId);
  });
  $('keys').addEventListener('contextmenu', e => e.preventDefault());

  const down = new Map();
  addEventListener('keydown', e => {
    const el = e.target;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { panel(false); return; }
    if (el.matches?.('select, input')) return;
    if (e.code === 'Space') {
      if (el.matches?.('button:focus-visible')) return;
      e.preventDefault(); if (!e.repeat) pedal(true); return;
    }
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { e.preventDefault(); octave(e.code === 'ArrowLeft' ? -1 : 1); return; }
    if (!CODE.has(e.code)) return;
    e.preventDefault();
    if (e.repeat || down.has(e.code)) return;
    const m = base + CODE.get(e.code);
    down.set(e.code, m); press(m, .72, e.code);
  });
  addEventListener('keyup', e => {
    if (e.code === 'Space' && !e.target.matches?.('select, input, button:focus-visible')) { e.preventDefault(); pedal(false); }
    if (down.has(e.code)) { release(down.get(e.code), e.code); down.delete(e.code); }
  });
  addEventListener('blur', () => { down.clear(); releaseAll(); });
  // A click leaves no focus behind, so the computer keys go straight to the piano.
  addEventListener('click', e => { if (e.detail) e.target.closest?.('button')?.blur(); });
  addEventListener('change', e => { if (e.target.matches('select')) e.target.blur(); });

  const octave = d => { base = clamp(base + d * 12, 24, 84); layout(); };
  $('down').onclick = () => octave(-1);
  $('up').onclick = () => octave(1);

  if (navigator.requestMIDIAccess) navigator.requestMIDIAccess().then(access => {
    const hook = () => {
      const ins = [...access.inputs.values()];
      ins.forEach(i => { i.onmidimessage = ({ data: [s, a, b] }) => {
        const c = s & 0xf0;
        if (c === 0x90 && b) press(a, .15 + .85 * b / 127, 'midi');
        else if (c === 0x80 || c === 0x90) release(a, 'midi');
        else if (c === 0xb0 && a === 64) pedal(b >= 64);
      }; });
      $('midi').textContent = ins.length ? `MIDI keyboard connected: ${ins.map(i => i.name).join(', ')}.` : 'Plug in a MIDI keyboard to play it here.';
    };
    access.onstatechange = hook; hook();
  }).catch(() => {});

  /* ---------- camera ---------- */
  const video = $('video');
  const camBlack = () => $('camKeys').value === 'all' || (mode === 'practise' && !!piece?.notes.some(n => n.mine && isBlack(n.m)));
  const camKey = x => {
    let white = null;
    for (const [m, k] of geo) if (x >= k.x && x < k.x + k.w) { if (!k.b) white = m; else if (camBlack()) return m; }
    return white;
  };
  const tracker = Hands.makeTracker({ keyAt: camKey, press, release });
  const camera = async on => {
    if (!on) {
      camOn = false; tracker.reset(); Hands.stop(video); video.hidden = true;
      document.body.classList.remove('cam'); $('cam').setAttribute('aria-pressed', false); layout(); say(''); return;
    }
    if (!navigator.mediaDevices?.getUserMedia) { say('This browser or page cannot use a camera.'); return; }
    Sound.wake(); $('cam').disabled = true; say('Starting the camera. Allow it if your browser asks…');
    try {
      await Hands.start(video);
      camOn = true; video.hidden = false; document.body.classList.add('cam'); $('cam').setAttribute('aria-pressed', true); layout();
      say('Hold your fingertips above the line, then dip one finger to play.');
    } catch (e) {
      console.warn(e);
      say(e.name === 'NotAllowedError' ? 'Camera access was blocked. Allow it in your browser’s site settings, then try again.' : e.name === 'NotFoundError' ? 'No camera was found.' : e.name === 'NotReadableError' ? 'Another app is using the camera.' : 'Hand tracking did not load. Check your connection and try again.');
    }
    $('cam').disabled = false;
  };
  $('cam').onclick = () => camera(!camOn);

  /* ---------- pieces, listen and practise ---------- */
  const songs = SONGS.map(parseSong);
  const fillPieces = value => {
    const s = $('piece'); s.replaceChildren();
    s.append(new Option('Free play', 'free'));
    const add = (title, list) => {
      const g = document.createElement('optgroup'); g.label = title;
      list.forEach(([v, t]) => g.append(new Option(t, v))); s.append(g);
    };
    add('Pieces', songs.map(p => [p.id, p.name]));
    if (recs.length) add('My recordings', recs.map(r => [r.id, r.name]));
    s.value = value;
  };
  const choose = id => {
    stop();
    piece = songs.find(p => p.id === id) ?? recs.find(r => r.id === id) ?? null;
    if (!piece) id = 'free';
    const mine = recs.includes(piece);
    $('piece').value = id; store.set('piece', id);
    $('title').textContent = piece?.name ?? 'Free play';
    $('sub').textContent = !piece ? 'Play anything. Your notes rise from the keys.' : mine ? `Your recording, ${Math.floor(Math.round(piece.len) / 60)}:${String(Math.round(piece.len) % 60).padStart(2, '0')}` : `${piece.by}. ${piece.level}.`;
    $('play').hidden = !piece; $('del').hidden = !mine; $('wav').hidden = !mine || !canSave;
    trails.length = 0;
    rewind(); layout(); say('');
  };
  const rewind = () => {
    pos = -1.2; idx = 0; gi = 0; hits = misses = 0; autoOn.clear(); groups = [];
    if (piece) {
      const hand = $('hand').value;
      for (const n of piece.notes) {
        n.done = false;
        n.mine = mode === 'practise' && (hand === 'b' || n.h === hand);
        if (!n.mine) continue;
        const g = groups.at(-1);
        if (g && n.t - g.t < .04) { g.left.add(n.m); g.notes.push(n); } else groups.push({ t: n.t, left: new Set([n.m]), notes: [n] });
      }
    }
    $('restart').hidden = true; paintKeys();
  };
  let auto = [];
  const start = () => {
    if (!piece) return;
    Sound.wake();
    if (mode === 'practise' && !groups.length) { say('This piece has no notes for that hand.'); return; }
    if (pos >= piece.len) rewind();
    playing = true; lastFrame = now(); $('play').textContent = 'Pause'; $('restart').hidden = false;
    say(''); paintKeys();
  };
  const stop = () => {
    playing = false; auto.forEach(a => a.voice.stop()); auto = []; autoOn.clear();
    $('play').textContent = 'Play'; paintKeys();
  };
  const finish = () => {
    stop(); pos = piece.len + .01; $('play').textContent = 'Play again'; $('restart').hidden = true;
    if (mode === 'practise') {
      const pct = Math.round(100 * hits / Math.max(1, hits + misses));
      say(`Finished: ${pct}% accuracy, ${hits} right and ${misses} wrong.`);
    }
  };
  const judge = m => {
    if (mode !== 'practise' || !playing) return;
    const g = groups[gi];
    if (!g) return;
    if (g.left.has(m) && g.t - pos < .45) {
      g.left.delete(m); hits++;
      g.notes.find(n => n.m === m).done = true;
      if (!g.left.size) gi++;
    } else misses++;
    say(`${hits} right, ${misses} wrong`);
  };
  const advance = t => {
    const dt = Math.min(.1, t - lastFrame), speed = +$('speed').value; lastFrame = t;
    pos += dt * speed;
    const g = mode === 'practise' ? groups[gi] : null;
    if (g && pos > g.t) pos = g.t; // wait here for the right key
    const ahead = mode === 'practise' ? 0 : .06; // schedule slightly early for steady timing
    for (; idx < piece.notes.length && piece.notes[idx].t <= pos + ahead * speed; idx++) {
      const n = piece.notes[idx];
      if (n.mine) continue;
      const when = Sound.ctx.currentTime + Math.max(0, (n.t - pos) / speed);
      auto.push({ n, voice: Sound.start($('sound').value, clamp(n.m + shift(), 9, 120), n.v, when) });
    }
    let changed = false;
    auto = auto.filter(a => {
      if (pos >= a.n.t + a.n.d) { a.voice.stop(); if (autoOn.delete(a.n.m)) changed = true; return false; }
      return true;
    });
    for (const a of auto) if (pos >= a.n.t && !autoOn.has(a.n.m)) { autoOn.set(a.n.m, a.n.h); changed = true; }
    if (changed || mode === 'practise') paintKeys();
    if (pos >= piece.len && !groups[gi]) finish();
  };
  $('play').onclick = () => playing ? stop() : start();
  $('restart').onclick = () => { stop(); rewind(); start(); };
  $('piece').onchange = e => choose(e.target.value);
  const setMode = m => {
    stop(); mode = m;
    $('listen').setAttribute('aria-pressed', m === 'listen'); $('practise').setAttribute('aria-pressed', m === 'practise');
    $('handBox').hidden = m !== 'practise';
    if (m === 'practise' && !piece) { choose('twinkle'); }
    rewind(); layout();
    say(m === 'practise' ? 'Press Play, then press the red keys. The piece waits for you.' : '');
  };
  $('listen').onclick = () => setMode('listen');
  $('practise').onclick = () => setMode('practise');
  $('hand').onchange = () => { stop(); rewind(); layout(); };

  /* ---------- recording ---------- */
  const embedded = window.self !== window.top || !!window.claude;
  $('cam').hidden = embedded; // the claude.ai page has no camera access
  let canSave = !embedded, saver = null;
  window.claude?.use?.('downloads').then(d => { if (d) { saver = d; canSave = true; $('wav').hidden = !recs.includes(piece); } }).catch(() => {});
  $('rec').onclick = () => {
    if (!rec) {
      stop(); Sound.wake(); rec = { t0: now(), notes: [] };
      $('rec').textContent = 'Stop recording'; $('rec').setAttribute('aria-pressed', true); say('Recording. Play something.');
      return;
    }
    releaseAll();
    const { notes } = rec; rec = null;
    $('rec').textContent = 'Record'; $('rec').setAttribute('aria-pressed', false);
    if (!notes.length) { say('Nothing was played, so nothing was saved.'); return; }
    const t0 = notes[0].t; notes.forEach(n => { n.t = +(n.t - t0).toFixed(3); n.d = +n.d.toFixed(3); });
    const d = new Date(), id = 'rec' + d.getTime();
    recs.unshift({ id, name: `Recording, ${d.toLocaleDateString([], { day: 'numeric', month: 'short' })} ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`, notes, len: Math.max(...notes.map(n => n.t + n.d)) });
    const kept = saveRecs();
    fillPieces(id); setMode('listen'); choose(id);
    say(kept ? 'Saved in this browser. Press Play to hear it.' : 'This browser blocks storage, so the recording lasts until you close the page.');
  };
  const saveRecs = () => store.set('recordings', recs.map(r => ({ ...r, notes: r.notes.map(({ t, d, m, v, h }) => ({ t, d, m, v, h })) })));
  let armed = 0;
  $('del').onclick = () => {
    if (now() - armed > 4) { armed = now(); $('del').textContent = 'Press again to delete'; setTimeout(() => { $('del').textContent = 'Delete'; }, 4000); return; }
    armed = 0; $('del').textContent = 'Delete';
    recs = recs.filter(r => r !== piece); saveRecs(); fillPieces('free'); choose('free'); say('Recording deleted.');
  };
  $('wav').onclick = async () => {
    const p = piece; say('Making the WAV file…');
    try {
      const data = await Sound.renderWav(p, $('sound').value, shift(), +$('volume').value, +$('reverb').value), filename = `piano-${p.id}.wav`;
      if (saver) await saver.save({ filename, data });
      else {
        const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      }
      say('WAV file ready.');
    } catch { say('The WAV file was not saved.'); }
  };

  /* ---------- metronome ---------- */
  let metro = null, nextBeat = 0, beat = 0;
  $('metro').onclick = () => {
    if (metro) { clearInterval(metro); metro = null; }
    else {
      Sound.wake(); beat = 0; nextBeat = Sound.ctx.currentTime + .1;
      metro = setInterval(() => {
        if (nextBeat < Sound.ctx.currentTime - .2) nextBeat = Sound.ctx.currentTime + .05;
        while (nextBeat < Sound.ctx.currentTime + .12) {
          Sound.click(nextBeat, beat++ % +$('bar').value === 0);
          nextBeat += 60 / clamp(+$('bpm').value || 90, 30, 240);
        }
      }, 25);
    }
    $('metro').setAttribute('aria-pressed', !!metro);
  };
  $('pedal').onclick = () => pedal(!pedalOn);

  /* ---------- settings ---------- */
  const panel = open => { $('panel').hidden = !open; $('more').setAttribute('aria-expanded', open); $('more').textContent = open ? 'Close' : 'Settings'; };
  $('more').onclick = () => panel($('panel').hidden);
  document.addEventListener('pointerdown', e => { if (!$('panel').hidden && !e.target.closest('#panel, #more')) panel(false); });
  for (let i = 12; i >= -12; i--) $('shift').append(new Option(i ? `${i > 0 ? '+' : '−'}${Math.abs(i)} semitone${Math.abs(i) > 1 ? 's' : ''}` : 'Off', i, !i, !i));
  const SAVED = ['sound', 'labels', 'size', 'shift', 'volume', 'reverb', 'bpm', 'bar', 'speed', 'hand', 'camKeys'];
  const prefs = store.get('prefs', {});
  for (const id of SAVED) {
    if (prefs[id] != null) { const old = $(id).value; $(id).value = prefs[id]; if (!$(id).value) $(id).value = old; }
    $(id).addEventListener('input', () => { prefs[id] = $(id).value; store.set('prefs', prefs); });
  }
  $('labels').addEventListener('change', label);
  $('size').addEventListener('change', layout);
  $('volume').addEventListener('input', () => Sound.volume(+$('volume').value));
  $('reverb').addEventListener('input', () => Sound.reverb(+$('reverb').value));
  Sound.volume(+$('volume').value); Sound.reverb(+$('reverb').value);

  /* ---------- falling and rising notes ---------- */
  const cv = $('roll'), g2 = cv.getContext('2d');
  let W = 0, H = 0;
  const fitCanvas = () => {
    const r = window.devicePixelRatio || 1; W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * r; cv.height = H * r; g2.setTransform(r, 0, 0, r, 0, 0);
  };
  const bar = (m, y1, y2, fill, text) => {
    const k = geo.get(m); if (!k || y2 < 0 || y1 > H) return;
    const x = k.x * W + 1, w = Math.max(3, k.w * W - 2), h = Math.max(4, y2 - y1);
    g2.fillStyle = fill; g2.beginPath(); g2.roundRect(x, y1, w, h, Math.min(6, w / 2, h / 2)); g2.fill();
    if (text && w > 24 && h > 20) { g2.fillStyle = '#3a0713'; g2.textAlign = 'center'; g2.fillText(text, x + w / 2, y2 - 7); }
  };
  const draw = t => {
    g2.clearRect(0, 0, W, H);
    g2.font = '600 13px Figtree, system-ui, sans-serif';
    for (const [m, k] of geo) if (m % 12 === 0 || m % 12 === 5) { g2.fillStyle = m % 12 ? '#ffffff0d' : '#ffffff1f'; g2.fillRect(k.x * W, 0, 1, H); }
    const G = camOn ? Hands.LINE * H : H, px = G / 3.2; // notes land on the line in camera mode, // seconds visible
    if (piece) {
      const kind = $('labels').value;
      for (const n of piece.notes) {
        if (n.t - pos > 3.4) break;
        if (n.t + n.d < pos || n.done) continue;
        const text = kind === 'none' ? '' : kind === 'sargam' ? SARGAM[n.m % 12] ?? '' : NAMES[n.m % 12];
        const dim = mode === 'practise' && !n.mine;
        g2.globalAlpha = dim ? .35 : 1;
        bar(n.m, G - (n.t + n.d - pos) * px, G - Math.max(0, n.t - pos) * px, n.h === 'l' ? '#ff9c97' : '#fff6e6', text);
      }
      g2.globalAlpha = 1;
    } else {
      while (trails.length && trails[0].end && (t - trails[0].end) * px > H) trails.shift();
      g2.globalAlpha = camOn ? .45 : 1;
      for (const r of trails) bar(r.m, G - (t - r.t) * px, G - (r.end ? t - r.end : 0) * px, isBlack(r.m) ? '#ff9c97' : '#fff6e6');
      g2.globalAlpha = 1;
    }
  };
  const drawCam = () => {
    const y = Hands.LINE * H, want = mode === 'practise' && playing ? groups[gi]?.left : null;
    g2.font = '700 18px Figtree, system-ui, sans-serif'; g2.textAlign = 'center';
    for (const pass of camBlack() ? [false, true] : [false]) for (const [m, k] of geo) {
      if (k.b !== pass) continue;
      const x = k.x * W, w = k.w * W, h = pass ? (H - y) * .6 : H - y, lit = held.has(m);
      g2.fillStyle = lit ? '#ff9c97' : want?.has(m) ? '#ff5b5be0' : pass ? '#170408d9' : '#fff6e640';
      g2.fillRect(x + 1, y, w - 2, h);
      const text = $('labels').value === 'sargam' ? SARGAM[m % 12] ?? '' : NAMES[m % 12];
      if (w > 26) { g2.fillStyle = lit || want?.has(m) ? '#240308' : '#fff6e6'; g2.fillText(text, x + w / 2, y + h - 12); }
    }
    g2.fillStyle = '#fff6e6'; g2.fillRect(0, y - 2, W, 4);
    for (const f of tracker.tips()) {
      g2.beginPath(); g2.arc(f.x * W, f.y * H, f.key != null ? 13 : 9, 0, 7);
      g2.fillStyle = f.key != null ? '#ff4b3e' : '#fff6e6'; g2.fill(); g2.lineWidth = 3; g2.strokeStyle = '#3a0713'; g2.stroke();
    }
  };
  const frame = () => {
    const t = now();
    if (camOn) { const seen = Hands.read(video, W, H); if (seen) tracker.feed(seen, t); }
    if (playing) advance(t);
    draw(t); if (camOn) drawCam();
    requestAnimationFrame(frame);
  };

  /* ---------- boot ---------- */
  fillPieces('elise');
  choose(store.get('piece', 'elise'));
  const watch = new ResizeObserver(() => { if ($('keys').clientWidth !== watch.w) { watch.w = $('keys').clientWidth; layout(); } else fitCanvas(); });
  watch.observe($('keys')); watch.observe(cv);
  requestAnimationFrame(frame);
  say('Loading piano sound…');
  Sound.load(p => { if (/^Loading/.test($('status').textContent)) say(`Loading piano sound… ${Math.round(p * 100)}%`); })
    .then(n => { if (/^Loading|^$/.test($('status').textContent)) say(n ? '' : 'The piano recordings did not load, so you are hearing the electric piano.'); });
}
