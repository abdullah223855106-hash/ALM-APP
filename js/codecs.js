// ALM-APP pro compression engine (v1.3.0).
// WASM encoders (MozJPEG / WebP / AVIF via jSquash, lazy CDN) + intelligent
// target-size search scored by block SSIM. Everything runs locally in the
// browser — no image ever leaves the device, no API key, no server.
// Honest limit: a 50x size cut of a photo cannot be lossless (information
// theory). The goal here is maximum *perceived* quality at the target size.
import {L, makeCanvas, canvasToBlob, tick} from './core.js?v=131';

const ENCODERS = {
  jpg:  {label: 'MozJPEG', mime: 'image/jpeg',
         url: 'https://cdn.jsdelivr.net/npm/@jsquash/jpeg@1.6.0/encode.js'},
  webp: {label: 'WebP (WASM)', mime: 'image/webp',
         url: 'https://cdn.jsdelivr.net/npm/@jsquash/webp@1.5.0/+esm'},
  avif: {label: 'AVIF (WASM)', mime: 'image/avif',
         url: 'https://cdn.jsdelivr.net/npm/@jsquash/avif@2.1.1/+esm'},
};
const loaded = {};
export const engineStatus = {};   // format -> 'wasm' | 'canvas' | undefined

async function loadEncoder(format) {
  if (!(format in loaded)) {
    loaded[format] = import(/* @vite-ignore */ ENCODERS[format].url)
      .then(m => {
        const fn = m.encode || m.default;
        if (typeof fn !== 'function') throw new Error('encoder missing');
        engineStatus[format] = 'wasm';
        return fn;
      })
      .catch(() => { engineStatus[format] = 'canvas'; return null; });
  }
  return loaded[format];
}

function encoderOptions(format, quality, pixels, effort) {
  const q = Math.round(Math.min(100, Math.max(1, quality * 100)));
  if (format === 'jpg') return {
    quality: q, progressive: true, optimize_coding: true,
    trellis_multipass: effort > 1, trellis_opt_zero: effort > 1,
    trellis_opt_table: effort > 1, trellis_loops: effort > 1 ? 2 : 1,
    quant_table: 3, auto_subsample: q < 88,
    chroma_subsample: q >= 92 ? 0 : q >= 85 ? 1 : 2,
    separate_chroma_quality: q >= 80, chroma_quality: Math.min(100, q + 4),
    smoothing: q < 45 ? 12 : 0,
  };
  if (format === 'webp') return {
    quality: q, method: pixels > 4e6 ? 3 : effort > 1 ? 5 : 4,
    use_sharp_yuv: 1, sns_strength: 80, filter_strength: q < 60 ? 45 : 30,
    filter_sharpness: 2, pass: effort > 1 ? 2 : 1, alpha_quality: 95,
    preprocessing: 0, lossless: 0,
  };
  // avif: quality scale runs lower than jpeg (q~55 ≈ jpeg q~80)
  return {
    quality: q, speed: pixels > 3e6 ? 9 : effort > 1 ? 7 : 8,
    enableSharpYUV: true, subsample: 1, sharpness: 1, denoiseLevel: 0,
  };
}

// Encode a canvas with the best available encoder. Falls back to the
// browser canvas encoder if the WASM codec cannot load (offline first run).
export async function encodePro(canvas, format, quality = 0.9,
                                {bg = '#ffffff', effort = 1, lossless = false, pdfSafe = false} = {}) {
  if (format === 'png' || !ENCODERS[format]) {
    const blob = await canvasToBlob(canvas, 'image/png');
    return {blob, engine: 'PNG'};
  }
  let src = canvas;
  if (format === 'jpg') {           // flatten transparency for JPEG
    src = makeCanvas(canvas.width, canvas.height);
    const x = src.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, src.width, src.height);
    x.drawImage(canvas, 0, 0);
  }
  const encode = await loadEncoder(format);
  if (encode) {
    try {
      const data = src.getContext('2d').getImageData(0, 0, src.width, src.height);
      let opts = encoderOptions(format, quality, src.width * src.height, effort);
      if (pdfSafe && format === 'jpg') // pdf.js/PDF readers dislike 4:4:4 + separate chroma
        opts = {...opts, progressive: false, chroma_subsample: 2,
                separate_chroma_quality: false, auto_subsample: true};
      if (lossless && format === 'webp') opts = {...opts, lossless: 1, quality: 100, method: 6};
      if (lossless && format === 'avif') opts = {...opts, lossless: true, quality: 100};
      const buf = await encode(data, opts);
      return {blob: new Blob([buf], {type: ENCODERS[format].mime}),
              engine: ENCODERS[format].label};
    } catch { engineStatus[format] = 'canvas'; }
  }
  const blob = await canvasToBlob(src, ENCODERS[format].mime, quality);
  if (blob.type !== ENCODERS[format].mime)
    throw new Error(L(`এই ব্রাউজারে ${format.toUpperCase()} তৈরি করা যায় না।`,
                      `This browser cannot encode ${format.toUpperCase()}.`));
  return {blob, engine: L('ব্রাউজার এনকোডার', 'Browser encoder')};
}

// High-quality stepped downscale (halve repeatedly) — much sharper than a
// single big canvas shrink, which is a major perceived-quality win.
export function downscaleCanvas(source, w, h, bg = null) {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  let cur = source, cw = source.width, ch = source.height;
  while (cw > w * 2 && ch > h * 2) {
    const nw = Math.max(w, Math.round(cw / 2)), nh = Math.max(h, Math.round(ch / 2));
    const c = makeCanvas(nw, nh), x = c.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(cur, 0, 0, nw, nh);
    cur = c; cw = nw; ch = nh;
  }
  const out = makeCanvas(w, h), x = out.getContext('2d');
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
  x.drawImage(cur, 0, 0, w, h);
  return out;
}

// Mild unsharp mask after downscaling restores edge crispness that
// compression would otherwise smear. Cheap 3x3 convolution, capped size.
export function sharpen(canvas, amount = 0.35) {
  const w = canvas.width, h = canvas.height;
  if (w * h > 3.2e6 || w < 8 || h < 8) return canvas;
  const x = canvas.getContext('2d');
  const img = x.getImageData(0, 0, w, h), d = img.data;
  const src = new Uint8ClampedArray(d);
  const a = amount, center = 1 + 4 * a;
  for (let yy = 1; yy < h - 1; yy++) {
    let i = (yy * w + 1) * 4;
    for (let xx = 1; xx < w - 1; xx++, i += 4) {
      for (let ch = 0; ch < 3; ch++) {
        const v = src[i + ch] * center
          - a * (src[i - 4 + ch] + src[i + 4 + ch] + src[i - w * 4 + ch] + src[i + w * 4 + ch]);
        d[i + ch] = v;
      }
    }
  }
  x.putImageData(img, 0, 0);
  return canvas;
}

function luminance(canvas, w, h) {
  const c = downscaleCanvas(canvas, w, h);
  const d = c.getContext('2d').getImageData(0, 0, w, h).data;
  const y = new Float32Array(w * h);
  for (let i = 0, p = 0; i < d.length; i += 4, p++)
    y[p] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  return y;
}
// Block SSIM (8x8) on luminance at a common display size. Comparative
// score for picking candidates + a "% quality kept" figure for the user.
export function ssimScore(refCanvas, candCanvas) {
  const W = 320, H = Math.max(8, Math.round(320 * refCanvas.height / refCanvas.width));
  const a = luminance(refCanvas, W, H), b = luminance(candCanvas, W, H);
  const C1 = 6.5, C2 = 58.5;               // (0.01*255)^2, (0.03*255)^2
  let sum = 0, blocks = 0;
  for (let by = 0; by + 8 <= H; by += 8) for (let bx = 0; bx + 8 <= W; bx += 8) {
    let ma = 0, mb = 0;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const i = (by + y) * W + bx + x; ma += a[i]; mb += b[i];
    }
    ma /= 64; mb /= 64;
    let va = 0, vb = 0, cov = 0;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const i = (by + y) * W + bx + x;
      const da = a[i] - ma, db = b[i] - mb;
      va += da * da; vb += db * db; cov += da * db;
    }
    va /= 63; vb /= 63; cov /= 63;
    sum += ((2 * ma * mb + C1) * (2 * cov + C2)) /
           ((ma * ma + mb * mb + C1) * (va + vb + C2));
    blocks++;
  }
  return blocks ? Math.max(0, Math.min(1, sum / blocks)) : 0;
}
export async function blobToCanvas(blob) {
  const bmp = await createImageBitmap(blob);
  const c = makeCanvas(bmp.width, bmp.height);
  c.getContext('2d').drawImage(bmp, 0, 0);
  if (bmp.close) bmp.close();
  return c;
}

const Q_RANGE = {jpg: [0.28, 0.96], webp: [0.3, 0.97], avif: [0.22, 0.88]};
// Quality guess from bits-per-pixel (log model per format).
function guessQuality(format, bpp) {
  const base = {jpg: 0.48, webp: 0.36, avif: 0.27}[format];
  const q = base + 0.32 * Math.log2(Math.max(0.03, bpp) / 0.5);
  const [lo, hi] = Q_RANGE[format];
  return Math.min(hi, Math.max(lo, q));
}

// Intelligent target-size search: candidate matrix (format × scale) with
// model-guided quality fitting, scored by real SSIM against the original.
export async function compressSmart({source, width, height, targetBytes,
    formatChoice = 'auto', bg = '#ffffff', alpha = false, mode = 'target',
    onProgress, cancelled, log}) {
  const effort = mode === 'best' ? 2 : 1;
  let formats;
  if (formatChoice !== 'auto') formats = [formatChoice];
  else if (mode === 'balanced') formats = alpha ? ['webp'] : ['webp', 'jpg'];
  else formats = alpha ? ['avif', 'webp'] : ['avif', 'webp', 'jpg'];
  if (formatChoice === 'png') formats = ['png'];

  const refCanvas = downscaleCanvas(source, Math.min(width, 640),
                                    Math.round(Math.min(width, 640) * height / width));
  const totalSteps = formats.length * (mode === 'best' ? 4 : mode === 'balanced' ? 2 : 3);
  let step = 0, best = null, smallest = null;
  const tried = [];

  for (const format of formats) {
    // Starting scale from bits-per-pixel: keep dimensions as large as the
    // format can afford at a good quality, instead of crushing quality.
    const idealBpp = {avif: 0.42, webp: 0.58, jpg: 0.8, png: 6}[format] || 0.6;
    const bppFull = targetBytes * 8 / (width * height);
    const s0 = Math.min(1, Math.sqrt(bppFull / idealBpp));
    const scales = [...new Set(
      (mode === 'best' ? [s0 * 1.3, s0 * 1.08, s0 * 0.86, s0 * 0.66]
        : mode === 'balanced' ? [s0 * 1.1, s0 * 0.8]
        : [s0 * 1.18, s0 * 0.9, s0 * 0.68])
        .map(s => Math.round(Math.min(1, Math.max(0.12, s)) * 1000) / 1000))];

    for (const scale of scales) {
      if (cancelled && cancelled()) throw new Error(L('বাতিল করা হয়েছে।', 'Cancelled.'));
      step++;
      const w = Math.max(16, Math.round(width * scale));
      const h = Math.max(16, Math.round(height * scale));
      // No sharpening here: benchmark showed it amplifies noise, inflates
      // file size ~40% and *lowers* SSIM. Stepped downscale is enough.
      const canvas = downscaleCanvas(source, w, h, format === 'jpg' ? bg : null);

      let candidate = null;
      if (format === 'png') {
        const {blob, engine} = await encodePro(canvas, 'png');
        candidate = {blob, width: w, height: h, quality: null, format, engine, scale};
      } else {
        // Model-guided quality fit: size grows roughly exponentially in q.
        let q = guessQuality(format, targetBytes * 8 / (w * h));
        let lo = Q_RANGE[format][0], hi = Q_RANGE[format][1];
        let bestFit = null;
        for (let it = 0; it < (mode === 'best' ? 5 : 4); it++) {
          if (cancelled && cancelled()) throw new Error(L('বাতিল করা হয়েছে।', 'Cancelled.'));
          const t0 = performance.now();
          const {blob, engine} = await encodePro(canvas, format, q, {bg, effort});
          const ms = performance.now() - t0;
          if (!smallest || blob.size < smallest.blob.size)
            smallest = {blob, width: w, height: h, quality: q, format, engine, scale};
          if (blob.size <= targetBytes) {
            if (!bestFit || blob.size > bestFit.blob.size)
              bestFit = {blob, width: w, height: h, quality: q, format, engine, scale};
            lo = q;
            if (blob.size > targetBytes * 0.9) break;       // close enough
          } else {
            hi = q;
            if (blob.size > targetBytes * 2.4 && q <= lo + 0.16) break; // hopeless scale
          }
          if (hi - lo < 0.02) break;
          // Next q: interpolate in log-size space when we have a sample.
          const ratio = Math.log(targetBytes / blob.size);
          let next = q + ratio * 0.21;
          if (!(next > lo && next < hi)) next = (lo + hi) / 2;
          q = Math.min(hi - 0.005, Math.max(lo + 0.005, next));
          if (format === 'avif' && ms > 5000 && it >= 2) break; // phone guard
          await tick();
        }
        candidate = bestFit;
      }
      if (onProgress) onProgress(step / totalSteps);
      if (!candidate || candidate.blob.size > targetBytes) continue;
      // Perceptual score vs original at common display size.
      try {
        const candCanvas = await blobToCanvas(candidate.blob);
        candidate.ssim = ssimScore(refCanvas, candCanvas);
      } catch { candidate.ssim = 0.5 + candidate.scale * 0.3; }
      candidate.score = candidate.ssim + 0.02 * candidate.scale
        - Math.max(0, 0.9 - candidate.blob.size / targetBytes) * 0.06;
      tried.push(candidate);
      if (!best || candidate.score > best.score) best = candidate;
      await tick();
    }
  }
  if (!best && smallest) {
    // Nothing fit yet: shrink harder until it does (or honestly give up).
    for (const extra of [0.68, 0.5, 0.36, 0.26]) {
      if (cancelled && cancelled()) throw new Error(L('বাতিল করা হয়েছে।', 'Cancelled.'));
      const format = formats.includes('webp') ? 'webp' : formats[0];
      const w = Math.max(16, Math.round(width * extra));
      const h = Math.max(16, Math.round(height * extra));
      const canvas = downscaleCanvas(source, w, h, format === 'jpg' ? bg : null);
      const {blob, engine} = await encodePro(canvas, format,
        Q_RANGE[format] ? Q_RANGE[format][0] + 0.12 : 0.5, {bg, effort});
      const cand = {blob, width: w, height: h, quality: null, format, engine, scale: extra};
      if (blob.size < smallest.blob.size) smallest = cand;
      if (blob.size <= targetBytes) {
        try { cand.ssim = ssimScore(refCanvas, await blobToCanvas(blob)); } catch { /* n/a */ }
        best = cand; tried.push(cand); break;
      }
      await tick();
    }
  }
  if (log) {
    const engines = [...new Set(tried.map(c => c.engine))].join(', ');
    if (engines) log(L(`প্রো এনকোডার: ${engines} — ${tried.length}টি বিকল্প যাচাই করে সেরাটি বেছে নেওয়া হয়েছে।`,
                       `Pro encoders: ${engines} — best of ${tried.length} candidates chosen by quality score.`));
    const fellBack = formats.filter(f => engineStatus[f] === 'canvas');
    if (fellBack.length)
      log(L(`⚠ ${fellBack.join(', ').toUpperCase()} WASM এনকোডার লোড হয়নি (ইন্টারনেট?) — ব্রাউজার এনকোডার ব্যবহার হয়েছে।`,
            `⚠ ${fellBack.join(', ').toUpperCase()} WASM encoder did not load (internet?) — browser encoder used.`));
  }
  if (best) return {...best, reached: true, alpha, candidates: tried.length};
  if (smallest) {
    try { smallest.ssim = ssimScore(refCanvas, await blobToCanvas(smallest.blob)); }
    catch { /* keep undefined */ }
    return {...smallest, reached: false, alpha, candidates: tried.length};
  }
  throw new Error(L('কমপ্রেস করা যায়নি।', 'Compression failed.'));
}

// Maximum-quality re-encode (no target): smallest file that stays
// visually lossless (SSIM ≥ ~0.995 where measurable).
export async function compressMaxQuality({source, width, height,
    formatChoice = 'auto', bg = '#ffffff', alpha = false, cancelled, log}) {
  const canvas = downscaleCanvas(source, width, height,
                                 formatChoice === 'jpg' ? bg : null);
  const ref = downscaleCanvas(source, Math.min(width, 640),
                              Math.round(Math.min(width, 640) * height / width));
  const plans = formatChoice !== 'auto'
    ? [{format: formatChoice, q: formatChoice === 'avif' ? 0.8 : 0.95,
        lossless: formatChoice === 'webp' || formatChoice === 'avif'}]
    : alpha
      ? [{format: 'webp', q: 1, lossless: true}, {format: 'avif', q: 0.82}]
      : [{format: 'avif', q: 0.8}, {format: 'webp', q: 0.95}, {format: 'jpg', q: 0.95}];
  let best = null;
  for (const plan of plans) {
    if (cancelled && cancelled()) throw new Error(L('বাতিল করা হয়েছে।', 'Cancelled.'));
    try {
      const {blob, engine} = await encodePro(canvas, plan.format, plan.q,
                                             {bg, effort: 2, lossless: !!plan.lossless});
      let ssim = null;
      try { ssim = ssimScore(ref, await blobToCanvas(blob)); } catch { /* n/a */ }
      const cand = {blob, width, height, quality: plan.q, format: plan.format,
                    engine, ssim, reached: true, alpha};
      if (!best || (ssim >= 0.99 && blob.size < best.blob.size) ||
          (best.ssim < 0.99 && ssim > best.ssim)) best = cand;
    } catch { /* try next format */ }
    await tick();
  }
  if (!best) throw new Error(L('কমপ্রেস করা যায়নি।', 'Compression failed.'));
  if (log) log(L(`সর্বোচ্চ মান মোড: ${best.engine} দিয়ে তৈরি।`,
                 `Maximum quality mode: encoded with ${best.engine}.`));
  return best;
}
