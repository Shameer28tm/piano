// Sound engine: a sampled steel-string guitar, plus a synthesised veena-style string.
{
  const AC = window.AudioContext || window.webkitAudioContext;
  const GUITAR = [['E', 4], ['G', 7], ['Bb', 10], ['Db', 1]].flatMap(([n, s]) => [2, 3, 4, 5].map(o => ({ file: `guitar/${n}${o}`, m: s + 12 * (o + 1) }))).filter(f => f.m >= 40);
  const ctx = new AC({ latencyHint: 'interactive' });
  const loaded = { guitar: new Map() };
  const freq = m => 440 * 2 ** ((m - 69) / 12);

  // Volume -> reverb mix -> limiter. 
  const chain = (c, volume, reverb) => {
    const input = c.createGain(), dry = c.createGain(), wet = c.createGain(), conv = c.createConvolver(), lim = c.createDynamicsCompressor();
    const n = Math.floor(c.sampleRate * 2.2), ir = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        lp += ((Math.random() * 2 - 1) - lp) * .35;
        d[i] = lp * (1 - i / n) ** 3;
      }
    }
    conv.buffer = ir;
    lim.threshold.value = -10; lim.ratio.value = 8; lim.attack.value = .003; lim.release.value = .2;
    input.gain.value = volume; wet.gain.value = reverb;
    input.connect(dry).connect(lim);
    input.connect(conv).connect(wet).connect(lim);
    lim.connect(c.destination);
    return { input, wet };
  };
  const main = chain(ctx, .8, .25);

  const trim = (buf, sec) => {
    const len = Math.min(buf.length, Math.floor(sec * buf.sampleRate)), fade = Math.floor(1.5 * buf.sampleRate);
    if (len === buf.length) return buf;
    const out = ctx.createBuffer(buf.numberOfChannels, len, buf.sampleRate);
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const d = out.getChannelData(ch);
      d.set(buf.getChannelData(ch).subarray(0, len));
      for (let i = 0; i < fade; i++) d[len - 1 - i] *= i / fade;
    }
    return out;
  };

  const offline = () => new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'js/samples-offline.js'; s.onload = ok; s.onerror = no;
    document.head.append(s);
  });

  const load = async (onProgress = () => {}) => {
    const files = GUITAR, buffers = loaded.guitar;
    const local = location.protocol === 'file:';
    if (local && !window.OFFLINE_SAMPLES) try { await offline(); } catch { return 0; }
    // Middle notes first, so it is playable soonest.
    const queue = [...files].sort((a, b) => Math.abs(a.m - 63) - Math.abs(b.m - 63));
    let done = 0;
    const worker = async () => {
      for (let f; (f = queue.shift());) {
        try {
          let data;
          if (local) data = Uint8Array.from(atob(window.OFFLINE_SAMPLES[f.file]), c => c.charCodeAt(0)).buffer;
          else {
            const r = await fetch(`samples/${f.file}.mp3`);
            if (!r.ok) throw new Error(r.status);
            data = await r.arrayBuffer();
          }
          buffers.set(f.m, trim(await ctx.decodeAudioData(data), f.m < 60 ? 11 : 7));
        } catch (e) { console.warn('Sample not loaded:', f.file, e); }
        onProgress(++done / files.length);
      }
    };
    await Promise.all(Array.from({ length: 5 }, worker));
    return buffers.size;
  };

  const nearest = (m, bank) => {
    let best = null;
    const buffers = loaded[bank];
    for (const k of buffers.keys()) if (best === null || Math.abs(k - m) < Math.abs(best - m)) best = k;
    return best;
  };

  // Plucked string (Karplus-Strong), voiced towards a veena: bright attack, long buzzing decay.
  const plucked = new Map();
  const pluckBuffer = m => {
    if (plucked.has(m)) return plucked.get(m);
    const sr = 44100, n = sr * 4, period = sr / freq(m) - .5, len = Math.floor(period), buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
    const pick = Math.max(1, Math.floor(len * .13)), noise = Float32Array.from({ length: len }, () => Math.random() * 2 - 1);
    for (let i = 0; i < len; i++) d[i] = (noise[i] - noise[(i + len - pick) % len]) * .5;
    const loss = .001 ** (1 / (freq(m) * (m > 72 ? 2.2 : 3.6))), frac = period - len; // about 3 s to fade out
    for (let i = len + 2; i < n; i++) {
      const a = d[i - len] * (1 - frac) + d[i - len - 1] * frac, b = d[i - len - 1] * (1 - frac) + d[i - len - 2] * frac;
      d[i] = (a + b) * .5 * loss;
    }
    let peak = 0; for (const x of d) peak = Math.max(peak, Math.abs(x));
    for (let i = 0; i < n; i++) d[i] *= .5 / peak * Math.min(1, (n - i) / 8000);
    plucked.set(m, buf); return buf;
  };

  // Starts a note and returns { stop(when) }.
  const voice = (c, dest, sound, m, v, when) => {
    const t = Math.max(when, c.currentTime), out = c.createGain(), end = c.createGain();
    out.connect(end).connect(dest);
    let rel, rate = 1;
    const src = c.createBufferSource();
    const near = loaded[sound] ? nearest(m, sound) : null;
    if (sound === 'veena' || (sound === 'guitar' && near === null)) {
      src.buffer = pluckBuffer(m); out.gain.value = 1.1 * v; src.connect(out); rel = .25;
    } else {
      const lp = c.createBiquadFilter();
      src.buffer = loaded[sound].get(near); src.playbackRate.value = rate = 2 ** ((m - near) / 12);
      lp.frequency.value = Math.min(18000, 900 + 17000 * v ** 1.6); // softer touch, darker tone
      out.gain.value = 1.9 * v ** 1.5;
      src.connect(lp).connect(out);
      rel = .15;
    }
    src.start(t); src.onended = () => end.disconnect();
    return { stop(at = c.currentTime) {
      const e = Math.max(at, t + .03, c.currentTime);
      end.gain.setTargetAtTime(0, e, rel);
      try { src.stop(e + rel * 8); } catch { /* already ended */ }
    } };
  };

  // Bells and fireworks for the end of a song.
  const celebrate = () => {
    const t = ctx.currentTime + .03;
    [77, 81, 84, 89, 84, 89].forEach((m, i) => [1, 2.76, 5.4].forEach((h, j) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), at = t + i * .16;
      o.frequency.value = freq(m) * h; g.gain.setValueAtTime(.13 / (j * 2 + 1), at); g.gain.exponentialRampToValueAtTime(.0001, at + 1.8 / (j + 1));
      o.connect(g).connect(main.input); o.start(at); o.stop(at + 2);
    }));
    const n = ctx.sampleRate, noise = ctx.createBuffer(1, n, n), d = noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (Math.exp(-i / n * 14) + (Math.random() < .004 ? 1.5 : 0) * Math.exp(-i / n * 4));
    for (let i = 0; i < 7; i++) {
      const s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noise; s.playbackRate.value = .6 + Math.random() * .5; lp.frequency.value = 700 + Math.random() * 1800; g.gain.value = .3;
      s.connect(lp).connect(g).connect(main.input); s.start(t + i * .32);
    }
  };

  window.Sound = {
    ctx, load, loaded: loaded.guitar, celebrate,
    wake: () => { if (ctx.state !== 'running') ctx.resume().catch(() => {}); },
    start: (sound, m, v, when = 0) => voice(ctx, main.input, sound, m, v, when),
    volume: x => main.input.gain.setTargetAtTime(x, ctx.currentTime, .02),
    reverb: x => main.wet.gain.setTargetAtTime(x, ctx.currentTime, .02)
  };
}
