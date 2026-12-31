// Sound engine: sampled grand piano plus three synthesised instruments.
{
  const AC = window.AudioContext || window.webkitAudioContext;
  const STEP = { C: 0, Ds: 3, Fs: 6, A: 9 };
  const FILES = [];
  for (let o = 0; o <= 8; o++) for (const n of ['C', 'Ds', 'Fs', 'A']) {
    const m = STEP[n] + 12 * (o + 1);
    if (m >= 21 && m <= 108) FILES.push({ file: n + o, m });
  }
  const ctx = new AC({ latencyHint: 'interactive' });
  const buffers = new Map();
  const freq = m => 440 * 2 ** ((m - 69) / 12);

  // Volume -> reverb mix -> limiter. Built per context so WAV export uses the same chain.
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

  const load = async onProgress => {
    const local = location.protocol === 'file:';
    if (local) try { await offline(); } catch { return 0; }
    // Middle of the keyboard first, so it is playable soonest.
    const queue = [...FILES].sort((a, b) => Math.abs(a.m - 63) - Math.abs(b.m - 63));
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
        onProgress(++done / FILES.length);
      }
    };
    await Promise.all(Array.from({ length: 5 }, worker));
    return buffers.size;
  };

  const nearest = m => {
    let best = null;
    for (const k of buffers.keys()) if (best === null || Math.abs(k - m) < Math.abs(best - m)) best = k;
    return best;
  };

  const SYNTH = {
    electric: { rel: .12, make(c, m, v, t, out) {
      const f = freq(m), car = c.createOscillator(), mod = c.createOscillator(), idx = c.createGain();
      car.frequency.value = f; mod.frequency.value = f * 14 > 9000 ? f * 3 : f * 14;
      idx.gain.setValueAtTime(f * 1.4 * v, t); idx.gain.exponentialRampToValueAtTime(f * .02, t + .5);
      out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(.42 * v, t + .004);
      out.gain.setTargetAtTime(0, t + .01, 2.4 * 2 ** ((60 - m) / 30));
      mod.connect(idx).connect(car.frequency); car.connect(out);
      return [car, mod];
    } },
    organ: { rel: .03, make(c, m, v, t, out) {
      out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(.1, t + .012);
      return [[.5, .7], [1, 1], [1.5, .5], [2, .6], [3, .3], [4, .25]].map(([h, a]) => {
        const o = c.createOscillator(), g = c.createGain();
        o.frequency.value = freq(m) * h; g.gain.value = a; o.connect(g).connect(out); return o;
      });
    } },
    strings: { rel: .28, make(c, m, v, t, out) {
      const lp = c.createBiquadFilter();
      lp.frequency.value = Math.min(9000, freq(m) * 3 + 500 + 1500 * v); lp.connect(out);
      out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(.13 * (v + .3), t + .16);
      return [-9, 0, 8].map(d => {
        const o = c.createOscillator();
        o.type = 'sawtooth'; o.frequency.value = freq(m); o.detune.value = d; o.connect(lp); return o;
      });
    } }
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

  // Starts a note and returns { stop(when), bend(semitones) }.
  const voice = (c, dest, sound, m, v, when) => {
    const t = Math.max(when, c.currentTime), out = c.createGain(), end = c.createGain();
    out.connect(end).connect(dest);
    let nodes, rel, rate = 0;
    const near = sound === 'grand' ? nearest(m) : null;
    if (sound === 'veena') {
      const src = c.createBufferSource();
      src.buffer = pluckBuffer(m); rate = 1; out.gain.value = 1.1 * v; src.connect(out);
      nodes = [src]; rel = .25;
    } else if (near !== null) {
      const src = c.createBufferSource(), lp = c.createBiquadFilter();
      src.buffer = buffers.get(near); src.playbackRate.value = rate = 2 ** ((m - near) / 12);
      lp.frequency.value = Math.min(18000, 900 + 17000 * v ** 1.6); // softer touch, darker tone
      out.gain.value = 1.3 * v ** 1.5;
      src.connect(lp).connect(out);
      nodes = [src]; rel = m >= 89 ? 1.2 : .11; // the top strings of a piano have no dampers
    } else {
      const s = SYNTH[sound] ?? SYNTH.electric;
      nodes = s.make(c, m, v, t, out); rel = s.rel;
    }
    nodes.forEach(n => n.start(t));
    nodes[0].onended = () => end.disconnect();
    const tune = nodes.map(n => n.detune?.value ?? 0);
    return { bend(semis) {
      if (rate) nodes[0].playbackRate.setTargetAtTime(rate * 2 ** (semis / 12), c.currentTime, .03);
      else nodes.forEach((n, i) => n.detune.setTargetAtTime(tune[i] + semis * 100, c.currentTime, .03));
    }, stop(at = c.currentTime) {
      const e = Math.max(at, t + .03, c.currentTime);
      end.gain.setTargetAtTime(0, e, rel);
      nodes.forEach(n => { try { n.stop(e + rel * 8); } catch { /* already ended */ } });
    } };
  };

  const click = (when, strong) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = strong ? 1600 : 1050;
    g.gain.setValueAtTime(.3, when); g.gain.exponentialRampToValueAtTime(.001, when + .05);
    o.connect(g).connect(ctx.destination); o.start(when); o.stop(when + .06);
  };

  // Renders notes to a 16-bit stereo WAV.
  const renderWav = async (piece, sound, shift, volume, reverb) => {
    const rate = 44100, c = new OfflineAudioContext(2, Math.ceil((piece.len + 2.5) * rate), rate), out = chain(c, volume, reverb);
    for (const n of piece.notes) voice(c, out.input, sound, n.m + shift, n.v, n.t).stop(n.t + n.d);
    const buf = await c.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1);
    const dv = new DataView(new ArrayBuffer(44 + buf.length * 4));
    const str = (o, s) => [...s].forEach((ch, i) => dv.setUint8(o + i, ch.charCodeAt(0)));
    str(0, 'RIFF'); dv.setUint32(4, 36 + buf.length * 4, true); str(8, 'WAVEfmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true);
    dv.setUint32(24, rate, true); dv.setUint32(28, rate * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true);
    str(36, 'data'); dv.setUint32(40, buf.length * 4, true);
    const s16 = x => Math.max(-1, Math.min(1, x)) * 32767;
    for (let i = 0; i < buf.length; i++) { dv.setInt16(44 + i * 4, s16(L[i]), true); dv.setInt16(46 + i * 4, s16(R[i]), true); }
    return new Blob([dv], { type: 'audio/wav' });
  };

  window.Sound = {
    ctx, load, click, renderWav,
    wake: () => { if (ctx.state !== 'running') ctx.resume().catch(() => {}); },
    start: (sound, m, v, when = 0) => voice(ctx, main.input, sound, m, v, when),
    volume: x => main.input.gain.setTargetAtTime(x, ctx.currentTime, .02),
    reverb: x => main.wet.gain.setTargetAtTime(x, ctx.currentTime, .02)
  };
}
