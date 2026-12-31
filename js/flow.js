// Follows points from one camera frame to the next by matching small image patches
// (pyramidal Lucas-Kanade). It bridges the gap until the slower hand tracker answers.
{
  const WIDTH = 256, LEVELS = 3, R = 5;

  // A frame is a stack of greyscale images, each half the size of the one before.
  const makeGrabber = () => {
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
    return source => {
      const sw = source.videoWidth || source.width, sh = source.videoHeight || source.height, w = WIDTH, h = Math.round(WIDTH * sh / sw / 4) * 4;
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      g.drawImage(source, 0, 0, w, h);
      const px = g.getImageData(0, 0, w, h).data, base = new Float32Array(w * h);
      for (let i = 0, j = 0; i < base.length; i++, j += 4) base[i] = px[j] * .3 + px[j + 1] * .59 + px[j + 2] * .11;
      const out = [{ d: base, w, h }];
      for (let l = 1; l < LEVELS; l++) {
        const p = out[l - 1], W = p.w >> 1, H = p.h >> 1, d = new Float32Array(W * H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = 2 * y * p.w + 2 * x; d[y * W + x] = (p.d[i] + p.d[i + 1] + p.d[i + p.w] + p.d[i + p.w + 1]) / 4; }
        out.push({ d, w: W, h: H });
      }
      return out;
    };
  };

  const at = (m, x, y) => {
    x = Math.max(0, Math.min(m.w - 1.001, x)); y = Math.max(0, Math.min(m.h - 1.001, y));
    const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * m.w + i;
    return (m.d[k] * (1 - u) + m.d[k + 1] * u) * (1 - v) + (m.d[k + m.w] * (1 - u) + m.d[k + m.w + 1] * u) * v;
  };
  const N = (2 * R + 1) ** 2, I = new Float32Array(N), GX = new Float32Array(N), GY = new Float32Array(N);

  // x and y run 0..1 across the frame. Returns the new place, or null when the match is poor.
  const step = (a, b, x, y) => {
    let dx = 0, dy = 0, off = 0;
    for (let l = LEVELS - 1; l >= 0; l--) {
      const A = a[l], B = b[l], px = x * A.w - .5, py = y * A.h - .5;
      let xx = 0, xy = 0, yy = 0, n = 0;
      dx *= 2; dy *= 2;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++, n++) {
        const gx = (at(A, px + i + 1, py + j) - at(A, px + i - 1, py + j)) / 2, gy = (at(A, px + i, py + j + 1) - at(A, px + i, py + j - 1)) / 2;
        I[n] = at(A, px + i, py + j); GX[n] = gx; GY[n] = gy; xx += gx * gx; xy += gx * gy; yy += gy * gy;
      }
      xx += 40; yy += 40; // keeps flat patches from running away
      const det = xx * yy - xy * xy;
      for (let k = 0; k < 8; k++) {
        let ex = 0, ey = 0; off = 0; n = 0;
        for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++, n++) { const e = I[n] - at(B, px + i + dx, py + j + dy); ex += e * GX[n]; ey += e * GY[n]; off += Math.abs(e); }
        const mx = (yy * ex - xy * ey) / det, my = (xx * ey - xy * ex) / det;
        dx += mx; dy += my;
        if (Math.abs(mx) + Math.abs(my) < .03) break;
      }
    }
    if (off / N > 22 || Math.hypot(dx, dy) > 40) return null;
    return { x: x + dx / a[0].w, y: y + dy / a[0].h };
  };
  window.Flow = { makeGrabber, step };
}
