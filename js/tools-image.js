// ALM-APP image tools. Everything is processed locally on canvas —
// no image ever leaves the device. Honest limits are stated in each tool.
import {L, $, $$, esc, fmtBytes, baseName, download, toast, getJSZip, getUTIF,
        canvasToBlob, makeCanvas, loadImageFile, hexToRgb, tick, errText, state} from './core.js?v=140';
import {encodePro, compressSmart, compressMaxQuality, downscaleCanvas, sharpen, blobToCanvas} from './codecs.js?v=140';

// ---------------------------------------------------------------- helpers
const svg = inner =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const ICONS = {
  compress: svg('<path d="M8 3v5H3M16 3v5h5M8 21v-5H3M16 21v-5h5"/><path d="M3 8l5-5M21 8l-5-5M3 16l5 5M21 16l-5 5"/>'),
  resize:   svg('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>'),
  editor:   svg('<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>'),
  info:     svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="8" r="0.5" fill="currentColor"/>'),
  convert:  svg('<path d="M17 3l4 4-4 4"/><path d="M21 7H8a4 4 0 0 0-4 4"/><path d="M7 21l-4-4 4-4"/><path d="M3 17h13a4 4 0 0 0 4-4"/>'),
  batch:    svg('<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>'),
  passport: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2.2"/><path d="M5.5 17c.7-1.8 2-2.6 3.5-2.6s2.8.8 3.5 2.6"/><path d="M15.5 9.5h3M15.5 13h3"/>'),
};
const ACCEPT = 'image/*,.tif,.tiff';
const MIME = {jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
              bmp: 'image/bmp', avif: 'image/avif', tiff: 'image/tiff'};
const EXT = {jpg: 'jpg', png: 'png', webp: 'webp', bmp: 'bmp', avif: 'avif', tiff: 'tiff'};

const val = (ctx, id) => { const v = ctx.opt ? ctx.opt(id) : undefined;
  return v !== undefined && v !== null ? v : ($('#' + id, ctx.root)?.value ?? ''); };
const num = (ctx, id, def) => { const v = ctx.num ? ctx.num(id, def) : parseFloat(val(ctx, id));
  return isFinite(v) ? v : def; };
const chk = (ctx, id) => ctx.checked ? !!ctx.checked(id) : !!$('#' + id, ctx.root)?.checked;
const rad = (ctx, name, def) => (ctx.radio ? ctx.radio(name) : null) ||
  $(`input[name="${name}"]:checked`, ctx.root)?.value || def;

function wireRangeOutputs(root) {
  $$('.range-row input[type="range"]', root).forEach(inp => {
    if (inp.dataset.wired) return; inp.dataset.wired = '1';
    const out = $('#' + inp.id + '-out', root);
    const upd = () => { if (out) out.textContent = inp.value + (inp.dataset.suffix || ''); };
    inp.addEventListener('input', upd); upd();
  });
}
const rangeField = (id, label, min, max, value, suffix = '') =>
  `<div class="field"><label for="${id}">${label}</label>
     <div class="range-row"><input type="range" id="${id}" min="${min}" max="${max}" value="${value}" data-suffix="${suffix}">
     <output id="${id}-out">${value}${suffix}</output></div></div>`;
const formatField = (id, label, formats, def = 'jpg') =>
  `<div class="field"><label for="${id}">${label}</label><select id="${id}">${
    formats.map(f => `<option value="${f}"${f === def ? ' selected' : ''}>${f.toUpperCase()}</option>`).join('')
  }</select></div>`;
const colorField = (id, label, def = '#ffffff') =>
  `<div class="field"><label for="${id}">${label}</label><input type="color" id="${id}" value="${def}"></div>`;
const checkField = (id, label, checked = false) =>
  `<label class="check"><input type="checkbox" id="${id}"${checked ? ' checked' : ''}><span>${label}</span></label>`;

function requireFile(ctx) {
  const f = ctx.files && ctx.files[0];
  if (!f) throw new Error(L('আগে একটি ছবি বেছে নিন।', 'Please choose an image first.'));
  return f;
}
function checkCancelled(ctx) {
  if (ctx.cancelled && ctx.cancelled())
    throw new Error(L('বাতিল করা হয়েছে।', 'Cancelled.'));
}
function warnHuge(ctx, w, h) {
  const mp = w * h / 1e6;
  if (mp > 50) ctx.log(L(`⚠ ছবিটি অনেক বড় (${mp.toFixed(0)} MP) — প্রসেস হতে সময় লাগতে পারে, প্রিভিউ ছোট করে দেখানো হচ্ছে।`,
                         `⚠ Very large image (${mp.toFixed(0)} MP) — processing may take a while; previews are downscaled.`));
  return mp;
}
// Draw source into a fresh canvas at w×h; bg (hex) flattens transparency.
function drawCanvas(source, w, h, bg = null) {
  const c = makeCanvas(w, h), x = c.getContext('2d');
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); }
  x.drawImage(source, 0, 0, c.width, c.height);
  return c;
}
// Does the image actually use transparency? Sampled on a tiny copy.
function hasTransparency(source, w, h) {
  try {
    const s = Math.min(1, 128 / Math.max(w, h));
    const c = drawCanvas(source, Math.max(1, w * s), Math.max(1, h * s));
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let transparent = 0, total = d.length / 4;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 250) transparent++;
    return transparent / total > 0.005;
  } catch { return false; }
}
function previewImg(blob, alt = '') {
  const img = document.createElement('img');
  const url = URL.createObjectURL(blob);
  img.src = url; img.alt = alt;
  img.style.cssText = 'max-width:100%;height:auto;border-radius:10px;display:block';
  img.onload = () => URL.revokeObjectURL(url);
  return img;
}
const gcd = (a, b) => b ? gcd(b, a % b) : a;
function ratioText(w, h) {
  const g = gcd(Math.round(w), Math.round(h)) || 1;
  const rw = Math.round(w) / g, rh = Math.round(h) / g;
  return (rw <= 32 && rh <= 32) ? `${rw}:${rh}` : `${(w / h).toFixed(2)}:1`;
}
const dimsText = (w, h) => `${Math.round(w)}×${Math.round(h)} px`;

// Manual 24-bit BMP encoder (browsers cannot encode BMP via canvas).
function encodeBMP(canvas) {
  const w = canvas.width, h = canvas.height;
  const data = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const rowBytes = Math.ceil(w * 3 / 4) * 4;
  const fileSize = 54 + rowBytes * h;
  const buf = new ArrayBuffer(fileSize), v = new DataView(buf), u8 = new Uint8Array(buf);
  u8[0] = 0x42; u8[1] = 0x4D;                       // 'BM'
  v.setUint32(2, fileSize, true); v.setUint32(10, 54, true);
  v.setUint32(14, 40, true); v.setInt32(18, w, true); v.setInt32(22, h, true);
  v.setUint16(26, 1, true); v.setUint16(28, 24, true);
  v.setUint32(34, rowBytes * h, true);
  v.setInt32(38, 2835, true); v.setInt32(42, 2835, true);   // ~72 DPI
  for (let y = 0; y < h; y++) {                     // BMP rows are bottom-up, BGR
    const srcRow = (h - 1 - y) * w * 4, dstRow = 54 + y * rowBytes;
    for (let x = 0; x < w; x++) {
      const s = srcRow + x * 4, d = dstRow + x * 3;
      u8[d] = data[s + 2]; u8[d + 1] = data[s + 1]; u8[d + 2] = data[s];
    }
  }
  return new Blob([buf], {type: 'image/bmp'});
}
// Encode a canvas in any supported format; honest errors for AVIF/TIFF.
async function encodeCanvas(canvas, format, quality = 0.9, bg = '#ffffff') {
  if (format === 'bmp') return encodeBMP(drawCanvas(canvas, canvas.width, canvas.height, bg));
  if (format === 'tiff') {
    const UTIF = await getUTIF().catch(() => null);
    if (!UTIF || typeof UTIF.encodeImage !== 'function')
      throw new Error(L('TIFF তৈরি করার লাইব্রেরি পাওয়া যায়নি — ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।',
                        'TIFF encoder library unavailable — check your internet connection and try again.'));
    const rgba = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    const buf = UTIF.encodeImage(new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength),
                                 canvas.width, canvas.height);
    return new Blob([buf], {type: 'image/tiff'});
  }
  const {blob} = await encodePro(canvas, format, quality, {bg, effort: 2});
  return blob;
}
function uniqueName(name, used) {
  if (!used.has(name)) { used.add(name); return name; }
  const base = baseName(name), ext = name.slice(base.length);
  let i = 2; while (used.has(`${base}-${i}${ext}`)) i++;
  const n = `${base}-${i}${ext}`; used.add(n); return n;
}

// ------------------------------------------------- target-size compression
// v1.3.0 pro engine: MozJPEG/WebP/AVIF WASM encoders + SSIM-scored search
// (see js/codecs.js). Kept signature for batch + single tools.
async function compressToTarget({source, width, height, targetBytes, formatChoice = 'auto',
                                 bg = '#ffffff', mode = 'target', onProgress, cancelled, log}) {
  const alpha = hasTransparency(source, width, height);
  return compressSmart({source, width, height, targetBytes, formatChoice, bg,
                        alpha, mode, onProgress, cancelled, log});
}

// Before/after compare slider (top image clipped by a range input).
function comparePreview(beforeBlob, afterBlob) {
  const wrap = document.createElement('div');
  const stage = document.createElement('div');
  stage.style.cssText = 'position:relative;line-height:0;border-radius:10px;overflow:hidden';
  const after = previewImg(afterBlob, L('পরে', 'After'));
  const before = previewImg(beforeBlob, L('আগে', 'Before'));
  before.style.cssText += ';position:absolute;inset:0;width:100%;height:100%;object-fit:cover;clip-path:inset(0 50% 0 0)';
  const tag = (text, side) => {
    const s = document.createElement('span'); s.textContent = text;
    s.style.cssText = `position:absolute;top:8px;${side}:8px;background:rgba(0,0,0,.55);color:#fff;` +
      'padding:2px 8px;border-radius:99px;font-size:12px;line-height:1.4;pointer-events:none';
    return s;
  };
  stage.append(after, before, tag(L('আগে', 'Before'), 'left'), tag(L('পরে', 'After'), 'right'));
  const slider = document.createElement('input');
  slider.type = 'range'; slider.min = 0; slider.max = 100; slider.value = 50;
  slider.style.cssText = 'width:100%;margin-top:8px';
  slider.setAttribute('aria-label', L('আগে/পরে তুলনা', 'Before/after comparison'));
  slider.addEventListener('input', () => {
    before.style.clipPath = `inset(0 ${100 - slider.value}% 0 0)`;
  });
  wrap.append(stage, slider);
  return wrap;
}

// 100% zoom centre-crop comparison (original top, result bottom).
async function zoomCropPreview(beforeBlob, afterBlob) {
  const [b, a] = [await blobToCanvas(beforeBlob), await blobToCanvas(afterBlob)];
  const crop = (c, label) => {
    const s = Math.min(360, c.width, c.height);
    const out = makeCanvas(s, s), x = out.getContext('2d');
    x.drawImage(c, (c.width - s) / 2, (c.height - s) / 2, s, s, 0, 0, s, s);
    out.style.cssText = 'width:100%;max-width:360px;border-radius:10px;display:block';
    const fig = document.createElement('figure'); fig.style.margin = '0';
    const cap = document.createElement('figcaption'); cap.className = 'hint';
    cap.textContent = label; fig.append(out, cap); return fig;
  };
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:10px';
  wrap.append(crop(b, L('মূল ছবি — 100% জুম', 'Original — 100% zoom')),
              crop(a, L('নতুন ছবি — 100% জুম', 'New image — 100% zoom')));
  return wrap;
}

// ==================================================================== tools
const imageCompress = {
  id: 'image-compress', cat: 'compress', icon: ICONS.compress,
  title: {bn: 'ছবি কমপ্রেস (টার্গেট সাইজ)', en: 'Compress Image (Target Size)'},
  desc: {bn: 'নির্দিষ্ট KB-এর মধ্যে ছবি ছোট করুন — মান যতটা সম্ভব ভালো রেখে।',
         en: 'Shrink an image to a target KB while keeping the best possible quality.'},
  accept: ACCEPT, multiple: false,
  options: () => `
    <div class="field"><label>${L('পদ্ধতি', 'Mode')}</label>
      <div class="seg">
        <label><input type="radio" name="ic-mode" value="target" checked><span>${L('টার্গেট সাইজ', 'Target size')}</span></label>
        <label><input type="radio" name="ic-mode" value="best"><span>${L('সেরা মান (ধীর)', 'Best quality (slower)')}</span></label>
        <label><input type="radio" name="ic-mode" value="balanced"><span>${L('দ্রুত', 'Fast')}</span></label>
        <label><input type="radio" name="ic-mode" value="max"><span>${L('সর্বোচ্চ মান', 'Maximum quality')}</span></label>
        <label><input type="radio" name="ic-mode" value="manual"><span>${L('ম্যানুয়াল মান', 'Manual quality')}</span></label>
      </div></div>
    <div id="ic-target-wrap">
      <div class="field"><label>${L('টার্গেট সাইজ বেছে নিন', 'Pick a target size')}</label>
        <div class="chips">${[20,30,50,100,150,200,250,300,500].map(k =>
          `<button type="button" data-val="${k}" data-target="ic-target">${k} KB</button>`).join('')}
          <button type="button" data-val="1024" data-target="ic-target">1 MB</button>
          <button type="button" data-val="2048" data-target="ic-target">2 MB</button>
        </div></div>
      <div class="field"><label for="ic-target">${L('অথবা নিজে লিখুন (KB)', 'Or type your own (KB)')}</label>
        <input type="number" id="ic-target" min="5" max="51200" value="100"></div>
    </div>
    <div id="ic-manual-wrap" hidden>
      ${rangeField('ic-quality', L('মান (Quality)', 'Quality'), 5, 100, 82, '%')}
    </div>
    <div class="row2">
      <div class="field"><label for="ic-format">${L('আউটপুট ফরম্যাট', 'Output format')}</label>
        <select id="ic-format">
          <option value="auto" selected>${L('সেরা কোয়ালিটি (Auto)', 'Best quality (Auto)')}</option>
          <option value="avif">AVIF (${L('সবচেয়ে ছোট, সেরা মান', 'smallest, best quality')})</option>
          <option value="webp">WEBP</option><option value="jpg">JPG (MozJPEG)</option><option value="png">PNG</option>
        </select></div>
      ${colorField('ic-bg', L('স্বচ্ছ অংশের পেছনের রং (JPG-তে)', 'Background for transparency (JPG)'))}
    </div>
    <p class="hint" id="ic-orig"></p>
    <p class="hint">${L('প্রো ইঞ্জিন: MozJPEG, WebP ও AVIF এনকোডার দিয়ে অনেকগুলো বিকল্প তৈরি করে মান (SSIM) মেপে সেরাটি বেছে নেওয়া হয় — একই KB-তে আগের চেয়ে অনেক পরিষ্কার ছবি। সৎ কথা: 5 MB ছবি 100 KB করলে (৫০ গুণ ছোট) কিছু তথ্য হারাবেই, কোনো অ্যাপই তা ফেরত আনতে পারে না; লক্ষ্য হলো ওই সাইজে চোখে সবচেয়ে ভালো মান।',
                        'Pro engine: MozJPEG, WebP and AVIF encoders generate many candidates and the best is picked by measured quality (SSIM) — far cleaner at the same KB. Honest note: shrinking 5 MB to 100 KB (50x) must lose some information; no app can avoid that. The goal is the best perceived quality at that size.')}</p>`,
  init(root, ctx) {
    wireRangeOutputs(root);
    const sync = () => {
      const mode = $('input[name="ic-mode"]:checked', root)?.value || 'target';
      const tw = $('#ic-target-wrap', root), mw = $('#ic-manual-wrap', root);
      if (tw) tw.hidden = !['target', 'best', 'balanced'].includes(mode);
      if (mw) mw.hidden = mode !== 'manual';
    };
    $$('input[name="ic-mode"]', root).forEach(r => {
      if (r.dataset.wired) return; r.dataset.wired = '1';
      r.addEventListener('change', sync);
    });
    sync();
    const f = ctx && ctx.files && ctx.files[0], note = $('#ic-orig', root);
    if (note) note.textContent = f
      ? L(`মূল ছবি: ${f.name} — ${fmtBytes(f.size)}`, `Original: ${f.name} — ${fmtBytes(f.size)}`) : '';
  },
  async run(ctx) {
    const file = requireFile(ctx);
    const {source, width, height} = await loadImageFile(file);
    warnHuge(ctx, width, height);
    const mode = rad(ctx, 'ic-mode', 'target');
    const formatChoice = val(ctx, 'ic-format') || 'auto';
    const bg = val(ctx, 'ic-bg') || '#ffffff';
    let result, keptOriginal = false;

    if (mode === 'manual') {
      const q = Math.min(100, Math.max(5, num(ctx, 'ic-quality', 82))) / 100;
      let format = formatChoice;
      if (format === 'auto') format = hasTransparency(source, width, height) ? 'webp' : 'jpg';
      ctx.progress(40, L('কমপ্রেস করা হচ্ছে…', 'Compressing…'));
      const canvas = downscaleCanvas(source, width, height, format === 'jpg' ? bg : null);
      const {blob, engine} = format === 'png'
        ? {blob: await canvasToBlob(canvas, 'image/png'), engine: 'PNG'}
        : await encodePro(canvas, format, q, {bg, effort: 2});
      result = {blob, width, height, quality: format === 'png' ? null : q, format, engine, reached: true};
    } else if (mode === 'max') {
      ctx.progress(15, L('সর্বোচ্চ মানে তৈরি হচ্ছে…', 'Encoding at maximum quality…'));
      result = await compressMaxQuality({source, width, height, formatChoice, bg,
        alpha: hasTransparency(source, width, height), cancelled: ctx.cancelled,
        log: m => ctx.log(m)});
    } else {
      const targetKB = num(ctx, 'ic-target', 100);
      if (!(targetKB >= 5)) throw new Error(L('টার্গেট সাইজ কমপক্ষে 5 KB দিন।', 'Target size must be at least 5 KB.'));
      const targetBytes = Math.round(targetKB * 1024);
      if (file.size <= targetBytes) {
        // Already small enough: light re-encode, keep whichever is smaller,
        // and offer the untouched original as a second download.
        ctx.log(L(`মূল ছবিই টার্গেটের মধ্যে আছে (${fmtBytes(file.size)} ≤ ${fmtBytes(targetBytes)})। হালকা রি-এনকোড করে দেখা হচ্ছে — মূল ফাইলটিও ডাউনলোডে দেওয়া হয়েছে।`,
                  `The original is already within target (${fmtBytes(file.size)} ≤ ${fmtBytes(targetBytes)}). Trying a light re-encode — the untouched original is also offered for download.`));
        let format = formatChoice;
        if (format === 'auto') format = hasTransparency(source, width, height) ? 'webp' : 'jpg';
        const canvas = downscaleCanvas(source, width, height, format === 'jpg' ? bg : null);
        const {blob, engine} = format === 'png'
          ? {blob: await canvasToBlob(canvas, 'image/png'), engine: 'PNG'}
          : await encodePro(canvas, format, 0.92, {bg, effort: 2});
        if (blob.size < file.size) {
          result = {blob, width, height, quality: format === 'png' ? null : 0.92, format, engine, reached: true};
          ctx.addDownload(file, file.name, L('মূল ফাইল (অপরিবর্তিত)', 'Original file (unchanged)'));
        } else {
          result = {blob: file, width, height, quality: null,
                    format: (file.name.split('.').pop() || 'jpg').toLowerCase(), reached: true};
          keptOriginal = true;
        }
      } else {
        ctx.progress(5, L('ছবি বিশ্লেষণ করা হচ্ছে…', 'Analysing image…'));
        result = await compressToTarget({
          source, width, height, targetBytes, formatChoice, bg, mode,
          cancelled: ctx.cancelled, log: m => ctx.log(m),
          onProgress: p => ctx.progress(5 + p * 85,
            L('সেরা মান খোঁজা হচ্ছে…', 'Searching for best quality…')),
        });
        if (!result.reached)
          ctx.log(L(`⚠ ${fmtBytes(targetBytes)} টার্গেটে পৌঁছানো যায়নি — সবচেয়ে ছোট সম্ভাব্য সাইজ ${fmtBytes(result.blob.size)} দেওয়া হলো। আরও ছোট চাইলে আগে ছবির আকার (Resize) কমান।`,
                    `⚠ Could not reach the ${fmtBytes(targetBytes)} target — smallest achievable is ${fmtBytes(result.blob.size)}. For smaller, resize the image first.`));
      }
    }
    checkCancelled(ctx);
    ctx.progress(95, L('প্রিভিউ তৈরি হচ্ছে…', 'Building preview…'));
    const ext = EXT[result.format] || result.format;
    const name = keptOriginal ? file.name : `${baseName(file.name)}-compressed.${ext}`;
    ctx.addDownload(result.blob, name);
    ctx.addPreview(comparePreview(file, result.blob));
    try { ctx.addPreview(await zoomCropPreview(file, result.blob)); } catch { /* optional */ }
    const saved = file.size ? (1 - result.blob.size / file.size) * 100 : 0;
    ctx.addStat(`<b>${L('মূল', 'Original')}:</b> ${fmtBytes(file.size)} · ${dimsText(width, height)}<br>
      <b>${L('নতুন', 'New')}:</b> ${fmtBytes(result.blob.size)} · ${dimsText(result.width, result.height)} · ${ext.toUpperCase()}${
        result.quality != null ? ` · ${L('মান', 'quality')} ${Math.round(result.quality * 100)}%` : ''}${
        result.engine ? ` · ${esc(result.engine)}` : ''}${
        result.ssim != null ? `<br><b>${L('মান বজায় (SSIM)', 'Quality kept (SSIM)')}:</b> ${(result.ssim * 100).toFixed(1)}%` : ''}<br>
      <b>${L('সাশ্রয়', 'Saved')}:</b> ${saved >= 0 ? saved.toFixed(1) + '%' : '— (' + L('আগের চেয়ে বড়', 'larger than original') + ')'}`);
    ctx.progress(100, L('সম্পন্ন', 'Done'));
  },
};

// ------------------------------------------------------------------ resize
const imageResize = {
  id: 'image-resize', cat: 'image', icon: ICONS.resize,
  title: {bn: 'ছবির আকার বদলান (Resize)', en: 'Resize Image'},
  desc: {bn: 'পিক্সেল, শতাংশ বা সেমি/ইঞ্চিতে ছবির মাপ বদলান।',
         en: 'Change image dimensions in pixels, percent, cm or inches.'},
  accept: ACCEPT, multiple: false,
  options: () => `
    <div class="row2">
      <div class="field"><label for="ir-unit">${L('একক', 'Unit')}</label>
        <select id="ir-unit">
          <option value="px" selected>px (${L('পিক্সেল', 'pixels')})</option>
          <option value="%">% (${L('শতাংশ', 'percent')})</option>
          <option value="cm">cm</option><option value="mm">mm</option>
          <option value="inch">inch</option>
        </select></div>
      <div class="field"><label for="ir-dpi">DPI (${L('ছাপার জন্য', 'for print')})</label>
        <input type="number" id="ir-dpi" min="36" max="1200" value="300"></div>
    </div>
    <div class="row2">
      <div class="field"><label for="ir-w">${L('প্রস্থ (Width)', 'Width')}</label>
        <input type="number" id="ir-w" min="0" step="any" placeholder="—"></div>
      <div class="field"><label for="ir-h">${L('উচ্চতা (Height)', 'Height')}</label>
        <input type="number" id="ir-h" min="0" step="any" placeholder="—"></div>
    </div>
    ${checkField('ir-lock', L('অনুপাত ঠিক রাখুন (Aspect ratio lock)', 'Lock aspect ratio'), true)}
    ${checkField('ir-fit', L('বক্সের মধ্যে ফিট করুন (দেওয়া মাপের ভিতরে সবচেয়ে বড়)', 'Fit within box (largest size inside given bounds)'))}
    <div class="row2">
      ${formatField('ir-format', L('ফরম্যাট', 'Format'), ['jpg', 'webp', 'avif', 'png'])}
      ${colorField('ir-bg', L('স্বচ্ছ অংশের পেছনের রং (JPG-তে)', 'Background for transparency (JPG)'))}
    </div>
    ${rangeField('ir-quality', L('মান (Quality, JPG/WEBP)', 'Quality (JPG/WEBP)'), 5, 100, 90, '%')}
    <p class="hint" id="ir-orig"></p>
    <p class="hint">${L('ছবি বড় করলে মান কিছুটা কমতে পারে — পিক্সেল তৈরি করা যায় না। cm/mm/inch-এর জন্য DPI অনুযায়ী পিক্সেল হিসাব হয়।',
                        'Enlarging cannot create detail, so quality may drop. Physical units are converted to pixels using the DPI.')}</p>`,
  async init(root, ctx) {
    wireRangeOutputs(root);
    const wIn = $('#ir-w', root), hIn = $('#ir-h', root), unitSel = $('#ir-unit', root);
    const toPx = (v, unit, orig) => {
      const dpi = parseFloat($('#ir-dpi', root)?.value) || 300;
      return unit === 'px' ? v : unit === '%' ? orig * v / 100
        : unit === 'cm' ? v / 2.54 * dpi : unit === 'mm' ? v / 25.4 * dpi : v * dpi;
    };
    const fromPx = (px, unit, orig) => {
      const dpi = parseFloat($('#ir-dpi', root)?.value) || 300;
      const v = unit === 'px' ? px : unit === '%' ? px / orig * 100
        : unit === 'cm' ? px / dpi * 2.54 : unit === 'mm' ? px / dpi * 25.4 : px / dpi;
      return Math.round(v * 100) / 100;
    };
    if (!wIn.dataset.wired) {
      wIn.dataset.wired = '1';
      const sync = changed => {
        if (!$('#ir-lock', root)?.checked) return;
        const ow = +root.dataset.irOw, oh = +root.dataset.irOh;
        if (!ow || !oh) return;
        const unit = unitSel.value;
        if (changed === 'w' && wIn.value) {
          const px = toPx(parseFloat(wIn.value), unit, ow);
          hIn.value = fromPx(px * oh / ow, unit, oh);
        } else if (changed === 'h' && hIn.value) {
          const px = toPx(parseFloat(hIn.value), unit, oh);
          wIn.value = fromPx(px * ow / oh, unit, ow);
        }
      };
      wIn.addEventListener('input', () => sync('w'));
      hIn.addEventListener('input', () => sync('h'));
      unitSel.addEventListener('change', () => {
        const ow = +root.dataset.irOw, oh = +root.dataset.irOh;
        const old = root.dataset.irUnit || 'px', unit = unitSel.value;
        if (ow && wIn.value) wIn.value = fromPx(toPx(parseFloat(wIn.value), old, ow), unit, ow);
        if (oh && hIn.value) hIn.value = fromPx(toPx(parseFloat(hIn.value), old, oh), unit, oh);
        root.dataset.irUnit = unit;
      });
    }
    const f = ctx && ctx.files && ctx.files[0];
    if (!f) return;
    const key = f.name + ':' + f.size;
    if (root.dataset.irKey === key) return;
    root.dataset.irKey = key;
    try {
      const {width, height} = await loadImageFile(f);
      root.dataset.irOw = width; root.dataset.irOh = height;
      const unit = unitSel.value; root.dataset.irUnit = unit;
      wIn.value = fromPx(width, unit, width);
      hIn.value = fromPx(height, unit, height);
      const note = $('#ir-orig', root);
      if (note) note.textContent = L(`মূল মাপ: ${dimsText(width, height)} (${ratioText(width, height)})`,
                                     `Original size: ${dimsText(width, height)} (${ratioText(width, height)})`);
    } catch { /* run() will surface the error */ }
  },
  async run(ctx) {
    const file = requireFile(ctx);
    const {source, width, height} = await loadImageFile(file);
    warnHuge(ctx, width, height);
    const unit = val(ctx, 'ir-unit') || 'px';
    const dpi = Math.min(1200, Math.max(36, num(ctx, 'ir-dpi', 300)));
    const toPx = (v, orig) => unit === 'px' ? v : unit === '%' ? orig * v / 100
      : unit === 'cm' ? v / 2.54 * dpi : unit === 'mm' ? v / 25.4 * dpi : v * dpi;
    let tw = num(ctx, 'ir-w', 0), th = num(ctx, 'ir-h', 0);
    if (!(tw > 0) && !(th > 0))
      throw new Error(L('প্রস্থ বা উচ্চতা — অন্তত একটি মাপ দিন।', 'Enter at least a width or a height.'));
    let boxW = tw > 0 ? toPx(tw, width) : null;
    let boxH = th > 0 ? toPx(th, height) : null;
    let outW, outH;
    if (chk(ctx, 'ir-fit')) {
      const s = Math.min(boxW ? boxW / width : Infinity, boxH ? boxH / height : Infinity);
      outW = width * s; outH = height * s;
    } else {
      if (!boxW) boxW = boxH * width / height;
      if (!boxH) boxH = boxW * height / width;
      outW = boxW; outH = boxH;
    }
    outW = Math.round(outW); outH = Math.round(outH);
    if (outW < 1 || outH < 1 || outW > 20000 || outH > 20000 || outW * outH > 120e6)
      throw new Error(L('চাওয়া মাপটি অনেক বড় বা অবৈধ (সর্বোচ্চ 20000 px প্রতি পাশ, 120 MP)।',
                        'Requested size is too large or invalid (max 20000 px per side, 120 MP).'));
    const format = val(ctx, 'ir-format') || 'jpg';
    const q = Math.min(100, Math.max(5, num(ctx, 'ir-quality', 90))) / 100;
    ctx.progress(50, L('আকার বদলানো হচ্ছে…', 'Resizing…'));
    const canvas = drawCanvas(source, outW, outH, format === 'jpg' ? (val(ctx, 'ir-bg') || '#ffffff') : null);
    const blob = (await encodePro(canvas, format, q, {effort: 2})).blob;
    checkCancelled(ctx);
    ctx.addDownload(blob, `${baseName(file.name)}-${outW}x${outH}.${EXT[format]}`);
    ctx.addPreview(previewImg(blob));
    ctx.addStat(`<b>${L('মূল', 'Original')}:</b> ${dimsText(width, height)} · ${fmtBytes(file.size)}<br>
      <b>${L('নতুন', 'New')}:</b> ${dimsText(outW, outH)} · ${fmtBytes(blob.size)} · ${format.toUpperCase()}`);
    ctx.progress(100, L('সম্পন্ন', 'Done'));
  },
};

// ------------------------------------------------------------------ editor
function filterString(root) {
  const g = id => parseFloat($('#' + id, root)?.value);
  const parts = [`brightness(${g('ie-bright') || 100}%)`, `contrast(${g('ie-contrast') || 100}%)`,
                 `saturate(${g('ie-sat') || 100}%)`];
  if ($('#ie-gray', root)?.checked) parts.push('grayscale(1)');
  return parts.join(' ');
}
// Rotate/flip (+fine angle, filters) the source into a new canvas.
function transformedCanvas(source, sw, sh, st, {maxDim = 0, filter = '', bg = null} = {}) {
  const radA = (st.rot90 * 90 + st.angle) * Math.PI / 180;
  const cos = Math.abs(Math.cos(radA)), sin = Math.abs(Math.sin(radA));
  let bw = sw * cos + sh * sin, bh = sw * sin + sh * cos;
  const s = maxDim ? Math.min(1, maxDim / Math.max(bw, bh)) : 1;
  bw = Math.max(1, Math.round(bw * s)); bh = Math.max(1, Math.round(bh * s));
  const c = makeCanvas(bw, bh), x = c.getContext('2d');
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, bw, bh); }
  x.translate(bw / 2, bh / 2);
  x.rotate(radA);
  x.scale((st.flipH ? -1 : 1) * s, (st.flipV ? -1 : 1) * s);
  if (filter) { try { x.filter = filter; } catch { /* older browser: ignore */ } }
  x.drawImage(source, -sw / 2, -sh / 2, sw, sh);
  return c;
}
function applyThreshold(canvas, level) {
  const x = canvas.getContext('2d');
  const img = x.getImageData(0, 0, canvas.width, canvas.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const v = lum >= level ? 255 : 0;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  x.putImageData(img, 0, 0);
  return canvas;
}

const imageEditor = {
  id: 'image-editor', cat: 'image', icon: ICONS.editor,
  title: {bn: 'ছবি এডিটর', en: 'Image Editor'},
  desc: {bn: 'ক্রপ, ঘোরানো, ফিল্টার, বর্ডার ও ওয়াটারমার্ক — সব এক জায়গায়।',
         en: 'Crop, rotate, filters, border and watermark — all in one place.'},
  accept: ACCEPT, multiple: false,
  options: () => `
    <div id="ie-stage" class="hint">${L('ছবি বেছে নিলে এখানে লাইভ প্রিভিউ আসবে। ক্রপ বক্স টেনে সরান, কোণা টেনে ছোট-বড় করুন।',
                                        'Choose an image to see a live preview here. Drag the crop box to move it, drag its corners to resize.')}</div>
    <div class="field"><label>${L('ক্রপ অনুপাত', 'Crop aspect')}</label>
      <div class="seg">
        ${[['free', L('ফ্রি', 'Free')], ['1:1', '1:1'], ['4:3', '4:3'], ['3:4', '3:4'],
           ['16:9', '16:9'], ['9:16', '9:16']].map(([v, t], i) =>
          `<label><input type="radio" name="ie-aspect" value="${v}"${i === 0 ? ' checked' : ''}><span>${t}</span></label>`).join('')}
      </div></div>
    <div class="field"><label>${L('ঘোরানো ও উল্টানো', 'Rotate & flip')}</label>
      <div class="chips">
        <button type="button" id="ie-rot-l">⟲ 90°</button>
        <button type="button" id="ie-rot-r">⟳ 90°</button>
        <button type="button" id="ie-flip-h">${L('⇋ আড়াআড়ি উল্টান', '⇋ Flip horizontal')}</button>
        <button type="button" id="ie-flip-v">${L('⇅ লম্বালম্বি উল্টান', '⇅ Flip vertical')}</button>
        <button type="button" id="ie-crop-reset">${L('ক্রপ রিসেট', 'Reset crop')}</button>
      </div></div>
    ${rangeField('ie-angle', L('সূক্ষ্ম কোণ (ডিগ্রি)', 'Fine angle (degrees)'), -45, 45, 0, '°')}
    <div class="row2">
      ${rangeField('ie-bright', L('উজ্জ্বলতা', 'Brightness'), 30, 200, 100, '%')}
      ${rangeField('ie-contrast', L('কনট্রাস্ট', 'Contrast'), 30, 200, 100, '%')}
    </div>
    <div class="row2">
      ${rangeField('ie-sat', L('রঙের গাঢ়ত্ব', 'Saturation'), 0, 250, 100, '%')}
      ${rangeField('ie-threshold', L('সাদা-কালো থ্রেশহোল্ড', 'B&W threshold'), 0, 255, 128)}
    </div>
    ${checkField('ie-gray', L('গ্রেস্কেল (সাদা-কালো ছায়া)', 'Grayscale'))}
    ${checkField('ie-bw', L('খাঁটি সাদা-কালো (থ্রেশহোল্ড চালু)', 'Pure black & white (threshold on)'))}
    <div class="row2">
      ${colorField('ie-bg', L('পেছনের রং', 'Background colour'))}
      ${checkField('ie-bg-on', L('পেছনের রং দিয়ে ভরুন', 'Fill background'), true)}
    </div>
    <div class="row2">
      <div class="field"><label for="ie-border">${L('বর্ডার প্রস্থ (px)', 'Border width (px)')}</label>
        <input type="number" id="ie-border" min="0" max="500" value="0"></div>
      ${colorField('ie-border-color', L('বর্ডারের রং', 'Border colour'), '#0f766e')}
    </div>
    <div class="field"><label for="ie-pad">${L('চারপাশে ফাঁকা জায়গা / Padding (px)', 'Padding around image (px)')}</label>
      <input type="number" id="ie-pad" min="0" max="1000" value="0"></div>
    <div class="row2">
      <div class="field"><label for="ie-wm">${L('ওয়াটারমার্ক লেখা (ঐচ্ছিক)', 'Watermark text (optional)')}</label>
        <input type="text" id="ie-wm" placeholder="${L('যেমন: © আমার নাম', 'e.g. © My Name')}"></div>
      <div class="field"><label for="ie-wm-pos">${L('ওয়াটারমার্কের জায়গা', 'Watermark position')}</label>
        <select id="ie-wm-pos">
          <option value="br" selected>${L('নিচে ডানে', 'Bottom right')}</option>
          <option value="bl">${L('নিচে বামে', 'Bottom left')}</option>
          <option value="tr">${L('উপরে ডানে', 'Top right')}</option>
          <option value="tl">${L('উপরে বামে', 'Top left')}</option>
          <option value="center">${L('মাঝখানে', 'Center')}</option>
        </select></div>
    </div>
    ${rangeField('ie-wm-opacity', L('ওয়াটারমার্ক অস্বচ্ছতা', 'Watermark opacity'), 5, 100, 60, '%')}
    <div class="row2">
      ${formatField('ie-format', L('ফরম্যাট', 'Format'), ['jpg', 'png', 'webp'])}
      ${rangeField('ie-quality', L('মান (Quality)', 'Quality'), 5, 100, 92, '%')}
    </div>
    <p class="hint">${L('প্রিভিউতে ক্রপ ও ফিল্টার লাইভ দেখা যায়; বর্ডার, প্যাডিং ও ওয়াটারমার্ক সেভ করার সময় পূর্ণ রেজোলিউশনে বসে। ক্যানভাসে নতুন করে সেভ হওয়ায় ছবির EXIF/লোকেশন মেটাডেটা মুছে যায়।',
                        'Crop and filters preview live; border, padding and watermark are applied at full resolution when you save. Re-encoding on canvas strips EXIF/location metadata.')}</p>`,
  async init(root, ctx) {
    wireRangeOutputs(root);
    if (!root._ie) root._ie = {key: '', rot90: 0, flipH: false, flipV: false,
                                crop: {x: 0, y: 0, w: 1, h: 1}, tw: 1, th: 1};
    const st = root._ie;
    const aspectVal = () => {
      const v = $('input[name="ie-aspect"]:checked', root)?.value || 'free';
      if (v === 'free') return null;
      const [a, b] = v.split(':').map(Number); return a / b;
    };
    const fitCropToAspect = () => {
      const A = aspectVal();
      if (!A) { st.crop = {x: 0.04, y: 0.04, w: 0.92, h: 0.92}; return; }
      let wf = 0.92, hf = wf * st.tw / (st.th * A);
      if (hf > 0.92) { hf = 0.92; wf = hf * st.th * A / st.tw; }
      st.crop = {x: (1 - wf) / 2, y: (1 - hf) / 2, w: wf, h: hf};
    };
    const updateOverlay = () => {
      const ov = $('#ie-crop', root); if (!ov) return;
      const c = st.crop;
      ov.style.left = c.x * 100 + '%'; ov.style.top = c.y * 100 + '%';
      ov.style.width = c.w * 100 + '%'; ov.style.height = c.h * 100 + '%';
      const lbl = $('#ie-crop-size', root);
      if (lbl) lbl.textContent = dimsText(c.w * st.tw, c.h * st.th);
    };
    let rafPending = false;
    const redraw = () => {
      if (!st.source) return;
      if (rafPending) return; rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        st.angle = parseFloat($('#ie-angle', root)?.value) || 0;
        const bgOn = $('#ie-bg-on', root)?.checked;
        const canvas = transformedCanvas(st.source, st.width, st.height, st,
          {maxDim: 900, filter: filterString(root),
           bg: bgOn ? ($('#ie-bg', root)?.value || '#ffffff') : null});
        // Full-res transformed dims (for crop maths / labels)
        const radA = (st.rot90 * 90 + st.angle) * Math.PI / 180;
        st.tw = Math.max(1, Math.round(st.width * Math.abs(Math.cos(radA)) + st.height * Math.abs(Math.sin(radA))));
        st.th = Math.max(1, Math.round(st.width * Math.abs(Math.sin(radA)) + st.height * Math.abs(Math.cos(radA))));
        if ($('#ie-bw', root)?.checked)
          applyThreshold(canvas, parseFloat($('#ie-threshold', root)?.value) || 128);
        canvas.style.cssText = 'width:100%;height:auto;display:block';
        const stage = $('#ie-stage', root); if (!stage) return;
        stage.className = ''; stage.innerHTML = '';
        const wrap = document.createElement('div');
        wrap.style.cssText = 'position:relative;width:100%;line-height:0;border-radius:10px;overflow:hidden;' +
          'background:repeating-conic-gradient(#d4d4d8 0 25%,#ffffff 0 50%) 0 0/16px 16px';
        const ov = document.createElement('div');
        ov.id = 'ie-crop';
        ov.style.cssText = 'position:absolute;border:2px solid #fff;box-sizing:border-box;cursor:move;' +
          'box-shadow:0 0 0 9999px rgba(0,0,0,.45);touch-action:none';
        const lbl = document.createElement('span'); lbl.id = 'ie-crop-size';
        lbl.style.cssText = 'position:absolute;top:4px;left:4px;background:rgba(0,0,0,.55);color:#fff;' +
          'padding:1px 7px;border-radius:99px;font-size:11px;line-height:1.5;pointer-events:none';
        ov.appendChild(lbl);
        ['nw', 'ne', 'sw', 'se'].forEach(hpos => {
          const hd = document.createElement('div'); hd.dataset.h = hpos;
          hd.style.cssText = 'position:absolute;width:20px;height:20px;border-radius:50%;background:#fff;' +
            'border:2px solid #0f766e;transform:translate(-50%,-50%);touch-action:none;cursor:' +
            (hpos === 'nw' || hpos === 'se' ? 'nwse-resize' : 'nesw-resize') + ';' +
            (hpos.includes('n') ? 'top:0;' : 'top:100%;') + (hpos.includes('w') ? 'left:0' : 'left:100%');
          ov.appendChild(hd);
        });
        const wm = document.createElement('div'); wm.id = 'ie-wm-preview';
        wm.style.cssText = 'position:absolute;color:#fff;font-weight:700;pointer-events:none;' +
          'text-shadow:0 1px 4px rgba(0,0,0,.7);font-size:clamp(12px,3.5vw,22px);line-height:1.2';
        wrap.append(canvas, ov, wm);
        stage.appendChild(wrap);
        updateOverlay(); updateWmPreview();
        // --- crop dragging (move + corner resize) ---
        ov.addEventListener('pointerdown', e => {
          e.preventDefault();
          const rect = wrap.getBoundingClientRect();
          const handle = e.target.dataset ? e.target.dataset.h : null;
          const start = {px: e.clientX, py: e.clientY, crop: {...st.crop}};
          ov.setPointerCapture(e.pointerId);
          const move = ev => {
            const dx = (ev.clientX - start.px) / rect.width;
            const dy = (ev.clientY - start.py) / rect.height;
            const A = aspectVal(); let c = {...start.crop};
            if (!handle) {
              c.x = Math.min(1 - c.w, Math.max(0, c.x + dx));
              c.y = Math.min(1 - c.h, Math.max(0, c.y + dy));
            } else {
              if (handle.includes('e')) c.w = start.crop.w + dx;
              if (handle.includes('s')) c.h = start.crop.h + dy;
              if (handle.includes('w')) { c.x = start.crop.x + dx; c.w = start.crop.w - dx; }
              if (handle.includes('n')) { c.y = start.crop.y + dy; c.h = start.crop.h - dy; }
              if (A) c.h = c.w * st.tw / (st.th * A);
              c.w = Math.max(0.04, c.w); c.h = Math.max(0.04, c.h);
              c.x = Math.min(Math.max(0, c.x), 1 - 0.04);
              c.y = Math.min(Math.max(0, c.y), 1 - 0.04);
              if (c.x + c.w > 1) c.w = 1 - c.x;
              if (c.y + c.h > 1) c.h = 1 - c.y;
            }
            st.crop = c; updateOverlay();
          };
          const up = () => {
            ov.removeEventListener('pointermove', move);
            ov.removeEventListener('pointerup', up);
            ov.removeEventListener('pointercancel', up);
          };
          ov.addEventListener('pointermove', move);
          ov.addEventListener('pointerup', up);
          ov.addEventListener('pointercancel', up);
        });
      });
    };
    const updateWmPreview = () => {
      const wm = $('#ie-wm-preview', root); if (!wm) return;
      const text = $('#ie-wm', root)?.value || '';
      const pos = $('#ie-wm-pos', root)?.value || 'br';
      wm.textContent = text;
      wm.style.opacity = (parseFloat($('#ie-wm-opacity', root)?.value) || 60) / 100;
      wm.style.top = wm.style.bottom = wm.style.left = wm.style.right = 'auto';
      wm.style.transform = '';
      if (pos === 'br') { wm.style.bottom = '10px'; wm.style.right = '12px'; }
      else if (pos === 'bl') { wm.style.bottom = '10px'; wm.style.left = '12px'; }
      else if (pos === 'tr') { wm.style.top = '10px'; wm.style.right = '12px'; }
      else if (pos === 'tl') { wm.style.top = '10px'; wm.style.left = '12px'; }
      else { wm.style.top = '50%'; wm.style.left = '50%'; wm.style.transform = 'translate(-50%,-50%)'; }
    };
    const wire = (sel, ev, fn) => $$(sel, root).forEach(el => {
      if (el.dataset.wired2) return; el.dataset.wired2 = '1';
      el.addEventListener(ev, fn);
    });
    wire('#ie-rot-l', 'click', () => { st.rot90 = (st.rot90 + 3) % 4; fitCropToAspect(); redraw(); });
    wire('#ie-rot-r', 'click', () => { st.rot90 = (st.rot90 + 1) % 4; fitCropToAspect(); redraw(); });
    wire('#ie-flip-h', 'click', () => { st.flipH = !st.flipH; redraw(); });
    wire('#ie-flip-v', 'click', () => { st.flipV = !st.flipV; redraw(); });
    wire('#ie-crop-reset', 'click', () => { fitCropToAspect(); updateOverlay(); });
    wire('input[name="ie-aspect"]', 'change', () => { fitCropToAspect(); updateOverlay(); });
    ['ie-angle', 'ie-bright', 'ie-contrast', 'ie-sat', 'ie-threshold'].forEach(id =>
      wire('#' + id, 'input', redraw));
    ['ie-gray', 'ie-bw', 'ie-bg-on'].forEach(id => wire('#' + id, 'change', redraw));
    wire('#ie-bg', 'input', redraw);
    ['ie-wm', 'ie-wm-pos', 'ie-wm-opacity'].forEach(id => {
      wire('#' + id, 'input', updateWmPreview);
      wire('#' + id, 'change', updateWmPreview);
    });
    const f = ctx && ctx.files && ctx.files[0];
    if (!f) return;
    const key = f.name + ':' + f.size + ':' + f.lastModified;
    if (st.key === key && st.source) { redraw(); return; }
    st.key = key;
    try {
      const img = await loadImageFile(f);
      if (st.key !== key) return;                 // a newer file superseded us
      st.source = img.source; st.width = img.width; st.height = img.height;
      st.rot90 = 0; st.flipH = st.flipV = false;
      const ang = $('#ie-angle', root); if (ang) { ang.value = 0; ang.dispatchEvent(new Event('input')); }
      st.tw = img.width; st.th = img.height;
      st.crop = {x: 0, y: 0, w: 1, h: 1};
      if (aspectVal()) fitCropToAspect();
      if (img.width * img.height > 50e6)
        toast(L('ছবিটি 50 MP-এর বেশি — প্রিভিউ ছোট করা হয়েছে।', 'Image is over 50 MP — preview downscaled.'));
      redraw();
    } catch { /* run() will surface the error */ }
  },
  async run(ctx) {
    const file = requireFile(ctx);
    const key = file.name + ':' + file.size + ':' + file.lastModified;
    const cached = ctx.root._ie;
    const st = cached && cached.source && cached.key === key
      ? cached : {rot90: 0, flipH: false, flipV: false, crop: {x: 0, y: 0, w: 1, h: 1}};
    const {source, width, height} = st.source && st.width
      ? st : await loadImageFile(file);
    warnHuge(ctx, width, height);
    st.angle = Math.min(45, Math.max(-45, num(ctx, 'ie-angle', 0)));
    const format = val(ctx, 'ie-format') || 'jpg';
    const bg = val(ctx, 'ie-bg') || '#ffffff';
    const bgOn = chk(ctx, 'ie-bg-on');
    ctx.progress(20, L('ঘোরানো ও ফিল্টার প্রয়োগ হচ্ছে…', 'Applying rotation & filters…'));
    // 1) rotate / flip / filters (full resolution)
    const full = transformedCanvas(source, width, height, st,
      {filter: filterString(ctx.root), bg: (bgOn || format === 'jpg') ? bg : null});
    await tick(); checkCancelled(ctx);
    // 2) crop
    const c = st.crop || {x: 0, y: 0, w: 1, h: 1};
    const cx = Math.round(c.x * full.width), cy = Math.round(c.y * full.height);
    const cw = Math.max(1, Math.min(full.width - cx, Math.round(c.w * full.width)));
    const ch = Math.max(1, Math.min(full.height - cy, Math.round(c.h * full.height)));
    let cropped = makeCanvas(cw, ch);
    cropped.getContext('2d').drawImage(full, cx, cy, cw, ch, 0, 0, cw, ch);
    // 3) pure B&W threshold
    if (chk(ctx, 'ie-bw')) {
      ctx.progress(45, L('সাদা-কালো করা হচ্ছে…', 'Applying black & white…'));
      cropped = applyThreshold(cropped, Math.min(255, Math.max(0, num(ctx, 'ie-threshold', 128))));
      await tick(); checkCancelled(ctx);
    }
    // 4) background / border / padding
    const border = Math.min(500, Math.max(0, Math.round(num(ctx, 'ie-border', 0))));
    const pad = Math.min(1000, Math.max(0, Math.round(num(ctx, 'ie-pad', 0))));
    const outW = cw + 2 * (border + pad), outH = ch + 2 * (border + pad);
    if (outW * outH > 150e6)
      throw new Error(L('আউটপুট অনেক বড় হয়ে যাচ্ছে — বর্ডার/প্যাডিং কমান বা ছবি ছোট করুন।',
                        'Output would be too large — reduce border/padding or use a smaller image.'));
    const out = makeCanvas(outW, outH), x = out.getContext('2d');
    if (border > 0) { x.fillStyle = val(ctx, 'ie-border-color') || '#0f766e'; x.fillRect(0, 0, outW, outH); }
    if (pad > 0 || format === 'jpg') {
      x.fillStyle = bg; x.fillRect(border, border, outW - 2 * border, outH - 2 * border);
    }
    x.drawImage(cropped, border + pad, border + pad);
    // 5) watermark
    const wmText = (val(ctx, 'ie-wm') || '').trim();
    if (wmText) {
      const size = Math.max(16, Math.round(outW * 0.035));
      x.font = `700 ${size}px sans-serif`;
      x.globalAlpha = Math.min(100, Math.max(5, num(ctx, 'ie-wm-opacity', 60))) / 100;
      const tw = x.measureText(wmText).width, m = Math.round(outW * 0.03);
      const pos = val(ctx, 'ie-wm-pos') || 'br';
      let wx = outW - tw - m, wy = outH - m;
      if (pos === 'bl') { wx = m; wy = outH - m; }
      else if (pos === 'tr') { wx = outW - tw - m; wy = m + size; }
      else if (pos === 'tl') { wx = m; wy = m + size; }
      else if (pos === 'center') { wx = (outW - tw) / 2; wy = outH / 2 + size / 3; }
      x.lineWidth = Math.max(2, size / 10);
      x.strokeStyle = 'rgba(0,0,0,.55)'; x.strokeText(wmText, wx, wy);
      x.fillStyle = '#fff'; x.fillText(wmText, wx, wy);
      x.globalAlpha = 1;
    }
    ctx.progress(80, L('সেভ করা হচ্ছে…', 'Encoding…'));
    const q = Math.min(100, Math.max(5, num(ctx, 'ie-quality', 92))) / 100;
    const blob = format === 'png' ? await canvasToBlob(out, 'image/png') : (await encodePro(out, format, q, {effort: 2})).blob;
    checkCancelled(ctx);
    ctx.addDownload(blob, `${baseName(file.name)}-edited.${EXT[format]}`);
    ctx.addPreview(previewImg(blob));
    ctx.addStat(`<b>${L('মূল', 'Original')}:</b> ${dimsText(width, height)} · ${fmtBytes(file.size)}<br>
      <b>${L('সম্পাদিত', 'Edited')}:</b> ${dimsText(outW, outH)} · ${fmtBytes(blob.size)} · ${format.toUpperCase()}<br>
      ${L('EXIF/লোকেশন মেটাডেটা মুছে গেছে।', 'EXIF/location metadata has been stripped.')}`);
    ctx.progress(100, L('সম্পন্ন', 'Done'));
  },
};

// ------------------------------------------------------------- image info
// Minimal TIFF/EXIF IFD parser (JPEG APP1, TIFF files, WebP EXIF chunk).
function parseTIFF(buf, base) {
  const v = new DataView(buf);
  if (base + 8 > buf.byteLength) return null;
  const order = v.getUint16(base);
  const little = order === 0x4949;
  if (!little && order !== 0x4D4D) return null;
  const u16 = o => v.getUint16(o, little), u32 = o => v.getUint32(o, little);
  if (u16(base + 2) !== 42) return null;
  const TYPE_SIZE = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8};
  const readIFD = rel => {
    const tags = new Map(), start = base + rel;
    if (rel <= 0 || start + 2 > buf.byteLength) return tags;
    const count = Math.min(u16(start), 256);
    for (let i = 0; i < count; i++) {
      const e = start + 2 + i * 12;
      if (e + 12 > buf.byteLength) break;
      const tag = u16(e), type = u16(e + 2), n = u32(e + 4);
      const size = (TYPE_SIZE[type] || 1) * n;
      const at = size <= 4 ? e + 8 : base + u32(e + 8);
      if (at < 0 || at + size > buf.byteLength || n > 10000) continue;
      let value;
      try {
        if (type === 2) {
          value = new TextDecoder('utf-8', {fatal: false})
            .decode(new Uint8Array(buf, at, n)).replace(/\0.*$/, '').trim();
        } else {
          value = [];
          for (let k = 0; k < n; k++) {
            const o = at + k * TYPE_SIZE[type];
            if (type === 1 || type === 7) value.push(v.getUint8(o));
            else if (type === 3) value.push(u16(o));
            else if (type === 4) value.push(u32(o));
            else if (type === 9) value.push(v.getInt32(o, little));
            else if (type === 5) { const d = u32(o + 4); value.push(d ? u32(o) / d : 0); }
            else if (type === 10) { const d = v.getInt32(o + 4, little);
              value.push(d ? v.getInt32(o, little) / d : 0); }
          }
          if (n === 1) value = value[0];
        }
      } catch { continue; }
      tags.set(tag, value);
    }
    return tags;
  };
  const ifd0 = readIFD(u32(base + 4));
  const exifPtr = ifd0.get(0x8769);
  const exif = typeof exifPtr === 'number' ? readIFD(exifPtr) : new Map();
  return {ifd0, exif};
}
async function extractMetadata(file) {
  const buf = await file.arrayBuffer();
  const v = new DataView(buf), u8 = new Uint8Array(buf);
  const meta = {exif: null, pngText: {}, dpi: null, bitDepth: null, colorType: null};
  const ascii = (o, n) => String.fromCharCode(...u8.slice(o, o + n));
  try {
    if (v.getUint16(0) === 0xFFD8) {                       // JPEG
      let o = 2;
      while (o + 4 <= buf.byteLength) {
        if (u8[o] !== 0xFF) break;
        const marker = u8[o + 1];
        if (marker === 0xDA) break;                        // start of scan
        const len = v.getUint16(o + 2);
        if (marker === 0xE1 && ascii(o + 4, 4) === 'Exif')
          meta.exif = parseTIFF(buf, o + 10);
        if (marker === 0xE0 && ascii(o + 4, 4) === 'JFIF' && len >= 12) {
          const unit = u8[o + 11], xd = v.getUint16(o + 12);
          if (unit === 1 && xd) meta.dpi = xd;
          else if (unit === 2 && xd) meta.dpi = Math.round(xd * 2.54);
        }
        o += 2 + len;
      }
    } else if (ascii(1, 3) === 'PNG') {                    // PNG
      let o = 8;
      while (o + 12 <= buf.byteLength) {
        const len = v.getUint32(o), type = ascii(o + 4, 4), d = o + 8;
        if (type === 'IHDR') { meta.bitDepth = u8[d + 8]; meta.colorType = u8[d + 9]; }
        else if (type === 'pHYs' && u8[d + 8] === 1)
          meta.dpi = Math.round(v.getUint32(d) * 0.0254);
        else if (type === 'tEXt') {
          const raw = new TextDecoder('latin1').decode(u8.slice(d, d + len));
          const z = raw.indexOf('\0');
          if (z > 0) meta.pngText[raw.slice(0, z)] = raw.slice(z + 1);
        }
        if (type === 'IEND') break;
        o += 12 + len;
      }
    } else if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') {
      let o = 12;
      while (o + 8 <= buf.byteLength) {
        const type = ascii(o, 4), len = v.getUint32(o + 4, true);
        if (type === 'EXIF') meta.exif = parseTIFF(buf, o + 8);
        o += 8 + len + (len % 2);
      }
    } else if ((v.getUint16(0) === 0x4949 || v.getUint16(0) === 0x4D4D)) {  // TIFF
      meta.exif = parseTIFF(buf, 0);
    }
  } catch { /* metadata is best-effort; basic info still shown */ }
  return meta;
}

const imageInfo = {
  id: 'image-info', cat: 'advanced', icon: ICONS.info,
  title: {bn: 'ছবির তথ্য ও EXIF', en: 'Image Info & EXIF'},
  desc: {bn: 'মাপ, সাইজ, ক্যামেরা ও EXIF তথ্য দেখুন।', en: 'See dimensions, size, camera and EXIF details.'},
  accept: ACCEPT, multiple: false,
  options: () => `
    <p class="hint">${L('ছবি বেছে নিয়ে চালান — মাপ, ফাইল সাইজ, অনুপাত এবং থাকলে ক্যামেরা/EXIF তথ্য দেখানো হবে। সোশ্যাল মিডিয়া থেকে ডাউনলোড করা ছবিতে সাধারণত EXIF থাকে না (মুছে দেওয়া হয়)।',
                        'Choose an image and run — dimensions, file size, aspect ratio and, when present, camera/EXIF data are shown. Images from social media usually have EXIF stripped.')}</p>`,
  async run(ctx) {
    const file = requireFile(ctx);
    const {source, width, height} = await loadImageFile(file);
    ctx.progress(40, L('তথ্য পড়া হচ্ছে…', 'Reading metadata…'));
    const meta = await extractMetadata(file);
    const rows = [];
    const add = (bn, en, value) => {
      if (value !== undefined && value !== null && value !== '')
        rows.push([L(bn, en), String(value)]);
    };
    add('ফাইলের নাম', 'File name', file.name);
    add('ফরম্যাট', 'Format', (file.type || file.name.split('.').pop() || '—').toUpperCase().replace('IMAGE/', ''));
    add('ফাইল সাইজ', 'File size', fmtBytes(file.size));
    add('মাপ', 'Dimensions', dimsText(width, height));
    add('মেগাপিক্সেল', 'Megapixels', (width * height / 1e6).toFixed(2) + ' MP');
    add('অনুপাত', 'Aspect ratio', ratioText(width, height));
    add('স্বচ্ছতা (Alpha)', 'Transparency', hasTransparency(source, width, height)
      ? L('আছে', 'Yes') : L('নেই', 'No'));
    if (meta.dpi) add('রেজোলিউশন (DPI)', 'Resolution (DPI)', meta.dpi);
    if (meta.bitDepth) add('বিট ডেপথ', 'Bit depth', meta.bitDepth + '-bit');
    if (meta.colorType !== null && meta.colorType !== undefined) {
      const ct = {0: L('গ্রেস্কেল', 'Grayscale'), 2: 'RGB', 3: L('প্যালেট', 'Palette'),
                  4: L('গ্রেস্কেল+Alpha', 'Grayscale+Alpha'), 6: 'RGBA'}[meta.colorType];
      add('কালার টাইপ', 'Colour type', ct);
    }
    if (file.lastModified)
      add('ফাইল পরিবর্তনের তারিখ', 'File modified', new Date(file.lastModified).toLocaleString());

    let hasExif = false;
    if (meta.exif) {
      const {ifd0, exif} = meta.exif;
      const get = tag => exif.has(tag) ? exif.get(tag) : ifd0.get(tag);
      const before = rows.length;
      const make = get(0x010F), model = get(0x0110);
      add('ক্যামেরা', 'Camera', [make, model].filter(Boolean).join(' ') || null);
      add('লেন্স', 'Lens', get(0xA434));
      add('সফটওয়্যার', 'Software', get(0x0131));
      add('তোলার তারিখ ও সময়', 'Date & time taken', get(0x9003) || get(0x0132));
      const ori = get(0x0112);
      if (ori) add('ওরিয়েন্টেশন', 'Orientation',
        ({1: L('স্বাভাবিক (0°)', 'Normal (0°)'), 3: '180°', 6: L('90° ঘড়ির কাঁটার দিকে', '90° clockwise'),
          8: L('90° ঘড়ির কাঁটার বিপরীতে', '90° counter-clockwise')}[ori]) || ori);
      const exp = get(0x829A);
      if (exp) add('এক্সপোজার', 'Exposure',
        exp < 1 ? `1/${Math.round(1 / exp)} s` : exp.toFixed(1) + ' s');
      const fn = get(0x829D);
      if (fn) add('অ্যাপারচার', 'Aperture', 'f/' + (+fn).toFixed(1));
      add('ISO', 'ISO', get(0x8827));
      const focal = get(0x920A);
      if (focal) add('ফোকাল লেংথ', 'Focal length', Math.round(focal) + ' mm');
      const flash = get(0x9209);
      if (flash !== undefined) add('ফ্ল্যাশ', 'Flash',
        (flash & 1) ? L('জ্বলেছিল', 'Fired') : L('জ্বলেনি', 'Did not fire'));
      const xres = get(0x011A);
      if (xres && !meta.dpi) add('রেজোলিউশন', 'Resolution', Math.round(xres) + ' dpi');
      hasExif = rows.length > before;
    }
    Object.entries(meta.pngText).slice(0, 10)
      .forEach(([k, v]) => add(k, k, String(v).slice(0, 200)));

    const thumbScale = Math.min(1, 800 / Math.max(width, height));
    const thumb = drawCanvas(source, width * thumbScale, height * thumbScale);
    ctx.addPreview(previewImg(await canvasToBlob(thumb, 'image/png')));
    ctx.addStat(`<table style="width:100%;border-collapse:collapse">${
      rows.map(([k, v]) => `<tr><td style="padding:5px 8px 5px 0;vertical-align:top;white-space:nowrap"><b>${esc(k)}</b></td>
        <td style="padding:5px 0;word-break:break-word">${esc(v)}</td></tr>`).join('')
    }</table>`);
    if (!hasExif && !Object.keys(meta.pngText).length)
      ctx.log(L('এই ছবিতে কোনো EXIF/ক্যামেরা তথ্য পাওয়া যায়নি — স্ক্রিনশট বা সোশ্যাল মিডিয়ার ছবিতে এমনটাই স্বাভাবিক।',
                'No EXIF/camera data found in this image — normal for screenshots and social-media images.'));
    ctx.progress(100, L('সম্পন্ন', 'Done'));
  },
};

// ----------------------------------------------------------------- convert
const imageConvert = {
  id: 'image-convert', cat: 'convert', icon: ICONS.convert,
  title: {bn: 'ছবির ফরম্যাট বদলান', en: 'Convert Image Format'},
  desc: {bn: 'JPG, PNG, WEBP, BMP, AVIF বা TIFF-তে রূপান্তর করুন।',
         en: 'Convert between JPG, PNG, WEBP, BMP, AVIF and TIFF.'},
  accept: ACCEPT, multiple: true,
  options: () => `
    <div class="row2">
      ${formatField('icv-format', L('যে ফরম্যাটে বদলাবেন', 'Convert to'),
                    ['jpg', 'png', 'webp', 'bmp', 'avif', 'tiff'])}
      ${colorField('icv-bg', L('স্বচ্ছ অংশের পেছনের রং (JPG/BMP)', 'Background for transparency (JPG/BMP)'))}
    </div>
    <div id="icv-quality-row">
      ${rangeField('icv-quality', L('মান (Quality, JPG/WEBP/AVIF)', 'Quality (JPG/WEBP/AVIF)'), 5, 100, 92, '%')}
    </div>
    <p class="hint">${L('একাধিক ছবি দিলে আলাদা ডাউনলোডের পাশাপাশি ZIP-ও পাবেন। AVIF সব ব্রাউজারে তৈরি করা যায় না — না পারলে জানিয়ে দেওয়া হবে। BMP ও TIFF কমপ্রেস ছাড়া সেভ হয়, তাই ফাইল বড় হতে পারে।',
                        'With multiple images you get individual downloads plus a ZIP. AVIF encoding is not supported by every browser — you will be told if it fails. BMP and TIFF are saved uncompressed, so files can be large.')}</p>`,
  init(root) {
    wireRangeOutputs(root);
    const sel = $('#icv-format', root), row = $('#icv-quality-row', root);
    const sync = () => { if (row) row.hidden = ['png', 'bmp', 'tiff'].includes(sel.value); };
    if (sel && !sel.dataset.wired) { sel.dataset.wired = '1'; sel.addEventListener('change', sync); }
    sync();
  },
  async run(ctx) {
    if (!ctx.files || !ctx.files.length)
      throw new Error(L('আগে অন্তত একটি ছবি বেছে নিন।', 'Please choose at least one image first.'));
    const format = val(ctx, 'icv-format') || 'jpg';
    const q = Math.min(100, Math.max(5, num(ctx, 'icv-quality', 92))) / 100;
    const bg = val(ctx, 'icv-bg') || '#ffffff';
    const used = new Set(), outputs = [];
    let totalIn = 0, totalOut = 0;
    for (let i = 0; i < ctx.files.length; i++) {
      checkCancelled(ctx);
      const file = ctx.files[i];
      ctx.progress(i / ctx.files.length * 90,
        L(`রূপান্তর হচ্ছে ${i + 1}/${ctx.files.length}: ${file.name}`,
          `Converting ${i + 1}/${ctx.files.length}: ${file.name}`));
      const {source, width, height} = await loadImageFile(file);
      warnHuge(ctx, width, height);
      const canvas = drawCanvas(source, width, height);
      const blob = await encodeCanvas(canvas, format, q, bg);
      const name = uniqueName(`${baseName(file.name)}.${EXT[format]}`, used);
      outputs.push({blob, name});
      totalIn += file.size; totalOut += blob.size;
      ctx.addDownload(blob, name);
      if (outputs.length <= 6) ctx.addPreview(previewImg(blob, name));
      ctx.log(`${file.name} → ${name} (${fmtBytes(file.size)} → ${fmtBytes(blob.size)})`);
      await tick();
    }
    if (outputs.length > 1) {
      ctx.progress(94, L('ZIP তৈরি হচ্ছে…', 'Building ZIP…'));
      const JSZip = await getJSZip();
      const zip = new JSZip();
      outputs.forEach(o => zip.file(o.name, o.blob));
      ctx.addDownload(await zip.generateAsync({type: 'blob'}),
        `converted-${format}.zip`, L('সবগুলো ZIP-এ', 'All as ZIP'));
    }
    ctx.addStat(`<b>${outputs.length}</b> ${L('টি ছবি', 'image(s)')} → ${format.toUpperCase()}<br>
      <b>${L('মোট সাইজ', 'Total size')}:</b> ${fmtBytes(totalIn)} → ${fmtBytes(totalOut)}`);
    ctx.progress(100, L('সম্পন্ন', 'Done'));
  },
};

// ------------------------------------------------------------------- batch
const batchImage = {
  id: 'batch-image', cat: 'batch', icon: ICONS.batch,
  title: {bn: 'ব্যাচ প্রসেসিং (অনেক ছবি একসাথে)', en: 'Batch Processing (Many Images)'},
  desc: {bn: 'অনেক ছবি একসাথে কমপ্রেস, রিসাইজ বা ফরম্যাট বদলান।',
         en: 'Compress, resize or convert many images at once.'},
  accept: ACCEPT, multiple: true,
  options: () => `
    <div class="field"><label for="b-op">${L('কাজ বেছে নিন', 'Operation')}</label>
      <select id="b-op">
        <option value="compress" selected>${L('টার্গেট সাইজে কমপ্রেস', 'Compress to target size')}</option>
        <option value="resize">${L('সর্বোচ্চ মাপে রিসাইজ', 'Resize to max dimension')}</option>
        <option value="convert">${L('ফরম্যাট বদলান', 'Convert format')}</option>
      </select></div>
    <div id="b-sec-compress">
      <div class="field"><label>${L('প্রতিটি ছবির টার্গেট সাইজ', 'Target size per image')}</label>
        <div class="chips">${[50, 100, 200, 300, 500].map(k =>
          `<button type="button" data-val="${k}" data-target="b-target">${k} KB</button>`).join('')}
          <button type="button" data-val="1024" data-target="b-target">1 MB</button></div></div>
      <div class="field"><label for="b-target">${L('টার্গেট (KB)', 'Target (KB)')}</label>
        <input type="number" id="b-target" min="5" max="51200" value="200"></div>
    </div>
    <div id="b-sec-resize" hidden>
      <div class="field"><label for="b-maxdim">${L('সর্বোচ্চ পাশ (px) — ছোট ছবি বড় করা হবে না', 'Max dimension (px) — smaller images are not enlarged')}</label>
        <input type="number" id="b-maxdim" min="16" max="20000" value="1600"></div>
    </div>
    <div id="b-sec-format" hidden>
      <div class="row2">
        ${formatField('b-format', L('আউটপুট ফরম্যাট', 'Output format'), ['jpg', 'webp', 'avif', 'png'])}
        ${colorField('b-bg', L('স্বচ্ছ অংশের পেছনের রং (JPG)', 'Background for transparency (JPG)'))}
      </div>
      ${rangeField('b-quality', L('মান (Quality)', 'Quality'), 5, 100, 88, '%')}
    </div>
    <p class="hint">${L('সব ছবি একে একে প্রসেস হবে; শেষে আলাদা ডাউনলোডের পাশাপাশি একটি ZIP পাবেন। কোনো ছবিতে সমস্যা হলে সেটি বাদ দিয়ে বাকিগুলো চলবে।',
                        'Images are processed one by one; you get individual downloads plus one ZIP. If an image fails it is skipped and the rest continue.')}</p>`,
  init(root) {
    wireRangeOutputs(root);
    const sel = $('#b-op', root);
    const sync = () => {
      const op = sel.value;
      const show = (id, on) => { const el = $('#' + id, root); if (el) el.hidden = !on; };
      show('b-sec-compress', op === 'compress');
      show('b-sec-resize', op === 'resize');
      show('b-sec-format', op !== 'compress');
    };
    if (sel && !sel.dataset.wired) { sel.dataset.wired = '1'; sel.addEventListener('change', sync); }
    sync();
  },
  async run(ctx) {
    if (!ctx.files || !ctx.files.length)
      throw new Error(L('আগে অন্তত একটি ছবি বেছে নিন।', 'Please choose at least one image first.'));
    const op = val(ctx, 'b-op') || 'compress';
    const targetBytes = Math.round(Math.max(5, num(ctx, 'b-target', 200)) * 1024);
    const maxDim = Math.min(20000, Math.max(16, num(ctx, 'b-maxdim', 1600)));
    const format = val(ctx, 'b-format') || 'jpg';
    const q = Math.min(100, Math.max(5, num(ctx, 'b-quality', 88))) / 100;
    const bg = val(ctx, 'b-bg') || '#ffffff';
    const used = new Set(), outputs = [];
    let totalIn = 0, totalOut = 0, failed = 0;
    for (let i = 0; i < ctx.files.length; i++) {
      checkCancelled(ctx);
      const file = ctx.files[i];
      ctx.progress(i / ctx.files.length * 92,
        L(`প্রসেস হচ্ছে ${i + 1}/${ctx.files.length}: ${file.name}`,
          `Processing ${i + 1}/${ctx.files.length}: ${file.name}`));
      try {
        const {source, width, height} = await loadImageFile(file);
        let blob, outW = width, outH = height, ext;
        if (op === 'compress') {
          if (file.size <= targetBytes) {
            blob = file; ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
            ctx.log(`${file.name}: ${fmtBytes(file.size)} — ${L('ইতিমধ্যে টার্গেটের মধ্যে, অপরিবর্তিত রাখা হলো', 'already within target, kept unchanged')}`);
          } else {
            const r = await compressToTarget({source, width, height, targetBytes,
              formatChoice: 'auto', bg, cancelled: ctx.cancelled});
            blob = r.blob; outW = r.width; outH = r.height; ext = EXT[r.format];
            if (!r.reached) ctx.log(`⚠ ${file.name}: ${L('টার্গেটে পৌঁছানো যায়নি, সবচেয়ে ছোট', 'target not reached, smallest is')} ${fmtBytes(blob.size)}`);
          }
        } else if (op === 'resize') {
          const s = Math.min(1, maxDim / Math.max(width, height));
          outW = Math.max(1, Math.round(width * s)); outH = Math.max(1, Math.round(height * s));
          blob = (await encodePro(downscaleCanvas(source, outW, outH, format === 'jpg' ? bg : null), format, q, {bg, effort: 1})).blob;
          ext = EXT[format];
        } else {
          blob = (await encodePro(downscaleCanvas(source, width, height, format === 'jpg' ? bg : null), format, q, {bg, effort: 1})).blob;
          ext = EXT[format];
        }
        const name = uniqueName(`${baseName(file.name)}.${ext}`, used);
        outputs.push({blob, name});
        totalIn += file.size; totalOut += blob.size;
        ctx.addDownload(blob, name);
        if (outputs.length === 1) ctx.addPreview(previewImg(blob, name));
        ctx.log(`${file.name} (${fmtBytes(file.size)}, ${dimsText(width, height)}) → ` +
                `${name} (${fmtBytes(blob.size)}, ${dimsText(outW, outH)})`);
      } catch (err) {
        if (ctx.cancelled && ctx.cancelled()) throw err;
        failed++;
        ctx.log(`✗ ${file.name}: ${errText(err)}`);
      }
      await tick();
    }
    if (!outputs.length)
      throw new Error(L('কোনো ছবিই প্রসেস করা যায়নি।', 'No image could be processed.'));
    if (outputs.length > 1) {
      ctx.progress(96, L('ZIP তৈরি হচ্ছে…', 'Building ZIP…'));
      const JSZip = await getJSZip();
      const zip = new JSZip();
      outputs.forEach(o => zip.file(o.name, o.blob));
      ctx.addDownload(await zip.generateAsync({type: 'blob'}),
        'batch-images.zip', L('সবগুলো ZIP-এ', 'All as ZIP'));
    }
    const saved = totalIn ? (1 - totalOut / totalIn) * 100 : 0;
    ctx.addStat(`<b>${outputs.length}</b> ${L('টি ছবি সম্পন্ন', 'image(s) done')}${
      failed ? ` · <b>${failed}</b> ${L('টি ব্যর্থ', 'failed')}` : ''}<br>
      <b>${L('মোট সাইজ', 'Total size')}:</b> ${fmtBytes(totalIn)} → ${fmtBytes(totalOut)}${
      saved > 0 ? ` (${saved.toFixed(1)}% ${L('সাশ্রয়', 'saved')})` : ''}`);
    ctx.progress(100, L('সম্পন্ন', 'Done'));
  },
};

// ----------------------------------------------------------- passport photo
const passportPhoto = {
  id: 'passport-photo', cat: 'image', icon: ICONS.passport,
  title: {bn: 'পাসপোর্ট / স্ট্যাম্প ছবি', en: 'Passport / Stamp Photo'},
  desc: {bn: '35×45 mm পাসপোর্ট ছবি ও ছাপার শিট তৈরি করুন (300 DPI)।',
         en: 'Make 35×45 mm passport photos and a printable sheet (300 DPI).'},
  accept: ACCEPT, multiple: false,
  options: () => `
    <div class="field"><label>${L('ছবির মাপ', 'Photo size')}</label>
      <div class="seg">
        <label><input type="radio" name="pp-preset" value="passport" checked><span>${L('পাসপোর্ট 35×45 mm', 'Passport 35×45 mm')}</span></label>
        <label><input type="radio" name="pp-preset" value="stamp"><span>${L('স্ট্যাম্প 25×35 mm', 'Stamp 25×35 mm')}</span></label>
        <label><input type="radio" name="pp-preset" value="custom"><span>${L('কাস্টম', 'Custom')}</span></label>
      </div></div>
    <div class="row2" id="pp-custom" hidden>
      <div class="field"><label for="pp-w">${L('প্রস্থ (mm)', 'Width (mm)')}</label>
        <input type="number" id="pp-w" min="10" max="200" value="35"></div>
      <div class="field"><label for="pp-h">${L('উচ্চতা (mm)', 'Height (mm)')}</label>
        <input type="number" id="pp-h" min="10" max="200" value="45"></div>
    </div>
    <div class="row2">
      <div class="field"><label for="pp-sheet">${L('ছাপার শিট', 'Print sheet')}</label>
        <select id="pp-sheet">
          <option value="4x6" selected>4×6 inch (${L('ফটো পেপার', 'photo paper')})</option>
          <option value="a4">A4</option>
          <option value="single">${L('শুধু এক কপি', 'Single copy only')}</option>
        </select></div>
      <div class="field"><label for="pp-copies">${L('কপির সংখ্যা (0 = শিট ভরে)', 'Copies (0 = fill sheet)')}</label>
        <input type="number" id="pp-copies" min="0" max="100" value="0"></div>
    </div>
    <div class="row2">
      ${colorField('pp-bg', L('পেছনের রং (ফাঁকা জায়গায়)', 'Background colour (empty areas)'))}
      ${rangeField('pp-quality', L('মান (Quality)', 'Quality'), 50, 100, 95, '%')}
    </div>
    <p class="hint">${L('ছবির মাঝখান থেকে ক্রপ করা হয়, তাই মুখ মাঝখানে রাখুন — দরকার হলে আগে এডিটর দিয়ে ক্রপ করে নিন। এখানে AI দিয়ে ব্যাকগ্রাউন্ড বদলানো হয় না; পেছনের রং শুধু ফাঁকা/স্বচ্ছ জায়গায় বসে। আউটপুট 300 DPI JPG।',
                        'The photo is centre-cropped, so keep the face centred — crop first in the Editor if needed. There is no AI background removal; the background colour only fills empty/transparent areas. Output is 300 DPI JPG.')}</p>`,
  init(root) {
    wireRangeOutputs(root);
    const sync = () => {
      const preset = $('input[name="pp-preset"]:checked', root)?.value || 'passport';
      const custom = $('#pp-custom', root);
      if (custom) custom.hidden = preset !== 'custom';
      const copies = $('#pp-copies', root);
      if (copies) copies.disabled = $('#pp-sheet', root)?.value === 'single';
    };
    $$('input[name="pp-preset"]', root).forEach(r => {
      if (r.dataset.wired) return; r.dataset.wired = '1';
      r.addEventListener('change', sync);
    });
    const sheet = $('#pp-sheet', root);
    if (sheet && !sheet.dataset.wired) { sheet.dataset.wired = '1'; sheet.addEventListener('change', sync); }
    sync();
  },
  async run(ctx) {
    const file = requireFile(ctx);
    const {source, width, height} = await loadImageFile(file);
    warnHuge(ctx, width, height);
    const preset = rad(ctx, 'pp-preset', 'passport');
    let mmW = 35, mmH = 45;
    if (preset === 'stamp') { mmW = 25; mmH = 35; }
    else if (preset === 'custom') {
      mmW = Math.min(200, Math.max(10, num(ctx, 'pp-w', 35)));
      mmH = Math.min(200, Math.max(10, num(ctx, 'pp-h', 45)));
    }
    const DPI = 300, px = mm => Math.round(mm / 25.4 * DPI);
    const pw = px(mmW), ph = px(mmH);
    const bg = val(ctx, 'pp-bg') || '#ffffff';
    const q = Math.min(100, Math.max(50, num(ctx, 'pp-quality', 95))) / 100;
    // Centre-crop source to the photo aspect, then resize to exact pixels.
    const targetRatio = pw / ph, srcRatio = width / height;
    let sw = width, sh = height, sx = 0, sy = 0;
    if (srcRatio > targetRatio) { sw = Math.round(height * targetRatio); sx = Math.round((width - sw) / 2); }
    else { sh = Math.round(width / targetRatio); sy = Math.round((height - sh) / 2); }
    const single = makeCanvas(pw, ph), sxCtx = single.getContext('2d');
    sxCtx.imageSmoothingEnabled = true; sxCtx.imageSmoothingQuality = 'high';
    sxCtx.fillStyle = bg; sxCtx.fillRect(0, 0, pw, ph);
    sxCtx.drawImage(source, sx, sy, sw, sh, 0, 0, pw, ph);
    ctx.progress(40, L('ছবি তৈরি হচ্ছে…', 'Building photo…'));
    const singleBlob = (await encodePro(single, 'jpg', q, {effort: 2})).blob;
    ctx.addDownload(singleBlob, `passport-${mmW}x${mmH}mm.jpg`,
      L('এক কপি ছবি', 'Single photo'));

    const sheetKind = val(ctx, 'pp-sheet') || '4x6';
    let copies = 1;
    if (sheetKind !== 'single') {
      const sheetW = sheetKind === 'a4' ? px(210) : 4 * DPI;
      const sheetH = sheetKind === 'a4' ? px(297) : 6 * DPI;
      const margin = px(3), gap = px(2);
      const cols = Math.max(1, Math.floor((sheetW - 2 * margin + gap) / (pw + gap)));
      const rows = Math.max(1, Math.floor((sheetH - 2 * margin + gap) / (ph + gap)));
      const maxCopies = cols * rows;
      const wanted = Math.round(num(ctx, 'pp-copies', 0));
      copies = wanted > 0 ? Math.min(wanted, maxCopies) : maxCopies;
      if (wanted > maxCopies)
        ctx.log(L(`এই শিটে সর্বোচ্চ ${maxCopies} কপি ধরে — ততগুলোই দেওয়া হলো।`,
                  `This sheet fits at most ${maxCopies} copies — that many were made.`));
      const sheet = makeCanvas(sheetW, sheetH), x = sheet.getContext('2d');
      x.fillStyle = bg; x.fillRect(0, 0, sheetW, sheetH);
      // Centre the grid on the sheet.
      const usedCols = Math.min(cols, copies), usedRows = Math.ceil(copies / cols);
      const gridW = usedCols * pw + (usedCols - 1) * gap;
      const gridH = usedRows * ph + (usedRows - 1) * gap;
      const ox = Math.round((sheetW - gridW) / 2), oy = Math.round((sheetH - gridH) / 2);
      for (let i = 0; i < copies; i++) {
        checkCancelled(ctx);
        const cxp = ox + (i % cols) * (pw + gap), cyp = oy + Math.floor(i / cols) * (ph + gap);
        x.drawImage(single, cxp, cyp);
        x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 1;
        x.strokeRect(cxp + 0.5, cyp + 0.5, pw - 1, ph - 1);   // cutting guide
      }
      ctx.progress(80, L('শিট তৈরি হচ্ছে…', 'Building sheet…'));
      const sheetBlob = (await encodePro(sheet, 'jpg', q, {effort: 2})).blob;
      ctx.addDownload(sheetBlob,
        `passport-sheet-${sheetKind === 'a4' ? 'A4' : '4x6'}-${copies}copies.jpg`,
        L('ছাপার শিট', 'Print sheet'));
      ctx.addPreview(previewImg(sheetBlob));
      ctx.addStat(`<b>${L('প্রতিটি ছবি', 'Each photo')}:</b> ${mmW}×${mmH} mm · ${dimsText(pw, ph)} · 300 DPI<br>
        <b>${L('শিট', 'Sheet')}:</b> ${sheetKind === 'a4' ? 'A4' : '4×6 inch'} · ${dimsText(sheetW, sheetH)} · ${copies} ${L('কপি', 'copies')}`);
    } else {
      ctx.addPreview(previewImg(singleBlob));
      ctx.addStat(`<b>${L('ছবি', 'Photo')}:</b> ${mmW}×${mmH} mm · ${dimsText(pw, ph)} · 300 DPI · ${fmtBytes(singleBlob.size)}`);
    }
    ctx.progress(100, L('সম্পন্ন', 'Done'));
  },
};

export const IMAGE_TOOLS = [
  imageCompress, imageResize, imageEditor, imageInfo,
  imageConvert, batchImage, passportPhoto,
];
