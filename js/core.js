// ALM-APP core: state, i18n helper, CDN library loaders, utilities.
// Everything processes locally in the browser. No file ever leaves the device.
export const VERSION = '1.3.1';
export const state = {
  lang: localStorage.getItem('alm-lang') || 'bn',
  theme: localStorage.getItem('alm-theme') || 'system',
};
export const L = (bn, en) => (state.lang === 'bn' ? bn : en);
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function fmtBytes(n) {
  if (n == null || isNaN(n)) return '—';
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
  return (n / 1048576).toFixed(2) + ' MB';
}

// Central error -> friendly text. NEVER returns "[object Event]"/"[object Object]".
// Browsers reject with raw Events in several places (Image.onerror, worker
// onerror, script load), which used to surface as "⚠️ [object Event]".
export function errText(e) {
  const generic = () => L('একটি সমস্যা হয়েছে — আবার চেষ্টা করুন। ইন্টারনেট সংযোগ ও ফাইলটি ঠিক আছে কি না দেখুন।',
                           'Something went wrong — please try again. Check your internet connection and the file.');
  if (e == null) return generic();
  if (typeof e === 'string') return e.trim() || generic();
  if (typeof e === 'number' || typeof e === 'boolean') return generic();
  const name = e.name || '';
  if (name === 'AbortError' || name === 'TimeoutError')
    return L('কাজটি বাতিল হয়েছে বা সময় শেষ হয়ে গেছে — আবার চেষ্টা করুন।',
             'The task was cancelled or timed out — please try again.');
  if (name === 'PasswordException' || /password/i.test(e.message || ''))
    return L('PDF-টি পাসওয়ার্ড-সুরক্ষিত — আগে Unlock টুল দিয়ে খুলে নিন।',
             'This PDF is password-protected — unlock it first with the Unlock tool.');
  if (name === 'InvalidPDFException' || /invalid pdf/i.test(e.message || ''))
    return L('PDF ফাইলটি পড়া যায়নি — ফাইলটি নষ্ট হতে পারে, অথবা এটি আসলে PDF নয়। অন্য PDF দিয়ে চেষ্টা করুন।',
             'Could not read this PDF — it may be damaged, or not really a PDF. Try another PDF.');
  if (e instanceof Error && e.message && !/^\[object /.test(e.message)) return e.message;
  // ErrorEvent / Event (worker, image, script load failures)
  if (typeof Event !== 'undefined' && e instanceof Event) {
    if (e.message) return String(e.message);
    if (e.type === 'error')
      return L('লাইব্রেরি বা ওয়ার্কার লোড করা যায়নি — ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।',
               'A library or worker could not load — check your internet connection and try again.');
    return generic();
  }
  if (e.reason != null && e.reason !== e) return errText(e.reason);
  if (typeof e.message === 'string' && e.message.trim() && !/^\[object /.test(e.message)) return e.message;
  if (e.status) return L(`সার্ভারে সমস্যা হয়েছে (${e.status}) — আবার চেষ্টা করুন।`,
                          `Server error (${e.status}) — please try again.`);
  if (e.type === 'error')
    return L('লাইব্রেরি বা ওয়ার্কার লোড করা যায়নি — ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।',
             'A library or worker could not load — check your internet connection and try again.');
  return generic();
}
export const isCancelErr = e => !!e && (e.name === 'AbortError' ||
  /বাতিল করা হয়েছে|Cancelled\./.test(e.message || ''));

export const baseName = name => name.replace(/\.[^.]+$/, '') || 'file';
export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
export function toast(msg, type = '') {
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
  const d = document.createElement('div'); d.className = 'toast ' + type; d.textContent = typeof msg === 'string' ? msg : errText(msg);
  box.appendChild(d); setTimeout(() => d.classList.add('show'), 10);
  setTimeout(() => { d.classList.remove('show'); setTimeout(() => d.remove(), 350); }, 4200);
}
// ---- pinned CDN libraries, lazy-loaded per tool ----
const CDN = {
  pdfjs: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.2.67/build/pdf.min.mjs',
  pdfjsWorker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.2.67/build/pdf.worker.min.mjs',
  pdflib: 'https://cdn.jsdelivr.net/npm/@cantoo/pdf-lib@2.11.1/dist/pdf-lib.min.js',
  fontkit: 'https://cdn.jsdelivr.net/npm/@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js',
  jszip: 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',
  xlsx: 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  tesseract: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.0/dist/tesseract.min.js',
  utif: 'https://cdn.jsdelivr.net/npm/utif@3.1.0/UTIF.js',
};
const cache = {};
function loadScript(url) {
  if (!cache[url]) cache[url] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = url; s.crossOrigin = 'anonymous';
    const fail = () => { delete cache[url]; s.remove();
      rej(new Error(L('লাইব্রেরি লোড করা যায়নি — ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।',
                      'Could not load library — check your internet connection and try again.'))); };
    const timer = setTimeout(fail, 45000);
    s.onload = () => { clearTimeout(timer); res(); };
    s.onerror = () => { clearTimeout(timer); fail(); };
    document.head.appendChild(s);
  });
  return cache[url];
}
export async function getPdfJs() {
  if (!cache.pdfjs) {
    cache.pdfjs = (async () => {
      try {
        const m = await import(/* @vite-ignore */ CDN.pdfjs);
        m.GlobalWorkerOptions.workerSrc = CDN.pdfjsWorker; return m;
      } catch (e1) {
        // one retry with a cache-busted URL (stale/corrupt cached module)
        const m = await import(/* @vite-ignore */ CDN.pdfjs + '?retry=1');
        m.GlobalWorkerOptions.workerSrc = CDN.pdfjsWorker; return m;
      }
    })().catch(e => { delete cache.pdfjs;
      throw new Error(L('PDF লাইব্রেরি লোড করা যায়নি — ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।',
                        'Could not load the PDF library — check your internet connection and try again.')); });
  }
  return cache.pdfjs;
}
// Open a PDF with pdf.js: retry once (fresh bytes; cache-busted worker URL on
// worker-looking failures), then a friendly named error. Never an Event.
export async function openPdfJs(file, {password, onLog} = {}) {
  const pdfjs = await getPdfJs();
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const data = await file.arrayBuffer();
      const doc = await pdfjs.getDocument(password ? {data, password} : {data}).promise;
      return {pdfjs, doc};
    } catch (e) {
      lastErr = e;
      if (e && (e.name === 'PasswordException' || e.name === 'InvalidPDFException')) break;
      if (attempt === 0) {
        if (onLog) onLog(L('PDF খুলতে সমস্যা হয়েছে — আবার চেষ্টা হচ্ছে…',
                           'Trouble opening the PDF — retrying…'));
        // worker may be a stale cached copy: force a fresh worker download
        try { pdfjs.GlobalWorkerOptions.workerSrc = CDN.pdfjsWorker + '?retry=1'; } catch {}
        await sleep(600);
      }
    }
  }
  const err = new Error(errText(lastErr));
  err.code = 'PDF_OPEN_FAILED'; err.cause = lastErr;
  throw err;
}
export async function getPdfLib() { await loadScript(CDN.pdflib); return window.PDFLib; }
export async function getFontkit() {
  // @pdf-lib/fontkit UMD expects a global regeneratorRuntime
  if (!window.regeneratorRuntime) await loadScript('https://cdn.jsdelivr.net/npm/regenerator-runtime@0.14.1/runtime.min.js');
  await loadScript(CDN.fontkit); return window.fontkit;
}
export async function getJSZip() { await loadScript(CDN.jszip); return window.JSZip; }
export async function getXLSX() { await loadScript(CDN.xlsx); return window.XLSX; }
export async function getTesseract() { await loadScript(CDN.tesseract); return window.Tesseract; }
export async function getUTIF() { await loadScript(CDN.utif); return window.UTIF; }

// Extract embedded Bornomala font bytes (for Bangla text inside PDFs).
let bornomalaBytes = null;
export async function getBornomalaBytes() {
  if (bornomalaBytes) return bornomalaBytes;
  const css = await (await fetch('css/fonts.css')).text();
  const m = css.match(/Bornomala[^}]*base64,([A-Za-z0-9+/=]+)/);
  if (!m) throw new Error('Bornomala font not found');
  const bin = atob(m[1]); const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  bornomalaBytes = bytes; return bytes;
}
export const hasBangla = s => /[\u0980-\u09FF]/.test(s || '');

// "1,3,5-8" -> [0,2,4,5,6,7]; empty/'all' -> all pages
export function parsePages(str, total) {
  str = String(str || '').trim();
  if (!str || /^(all|সব)$/i.test(str)) return Array.from({length: total}, (_, i) => i);
  const out = new Set();
  for (const part of str.split(/[,\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)\s*[-–]\s*(\d+)$/);
    if (m) { const a = +m[1], b = +m[2]; for (let i = Math.min(a, b); i <= Math.max(a, b); i++) if (i >= 1 && i <= total) out.add(i - 1); }
    else if (/^\d+$/.test(part)) { const i = +part; if (i >= 1 && i <= total) out.add(i - 1); }
    else throw new Error(L(`পৃষ্ঠা নম্বর বোঝা যায়নি: "${part}" — যেমন লিখুন 1,3,5-8`, `Invalid page range: "${part}" — write like 1,3,5-8`));
  }
  if (!out.size) throw new Error(L('কোনো বৈধ পৃষ্ঠা পাওয়া যায়নি।', 'No valid pages selected.'));
  return [...out].sort((a, b) => a - b);
}
export const canvasToBlob = (canvas, type = 'image/jpeg', q = 0.92) =>
  new Promise((res, rej) => canvas.toBlob(b => b ? res(b) : rej(new Error(L('ছবি তৈরি করা যায়নি (এই ফরম্যাট হয়তো ব্রাউজারে সমর্থিত নয়)।', 'Could not encode image (format may be unsupported in this browser).'))), type, q));
export function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
export async function loadImageFile(file) {
  // TIFF needs UTIF decode
  if (/tiff?$/i.test(file.type) || /\.tiff?$/i.test(file.name)) {
    const UTIF = await getUTIF();
    const buf = await file.arrayBuffer();
    const ifds = UTIF.decode(buf); UTIF.decodeImage(buf, ifds[0]);
    const rgba = UTIF.toRGBA8(ifds[0]);
    const c = makeCanvas(ifds[0].width, ifds[0].height);
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba), ifds[0].width, ifds[0].height), 0, 0);
    return {source: c, width: c.width, height: c.height};
  }
  try {
    const bmp = await createImageBitmap(file);
    return {source: bmp, width: bmp.width, height: bmp.height};
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error(L('ছবিটি পড়া যায়নি — ফরম্যাটটি সমর্থিত নয় বা ফাইলটি নষ্ট। JPG/PNG দিয়ে চেষ্টা করুন।', 'Could not read this image — unsupported format or damaged file. Try JPG/PNG.'))); i.src = url; });
      return {source: img, width: img.naturalWidth, height: img.naturalHeight};
    } finally { /* keep url alive while img used; revoked by GC of page */ }
  }
}
export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return {r: 0, g: 0, b: 0};
  const n = parseInt(m[1], 16); return {r: (n >> 16 & 255) / 255, g: (n >> 8 & 255) / 255, b: (n & 255) / 255};
}
export const sleep = ms => new Promise(r => setTimeout(r, ms));
// Yield to UI so progress bars paint on phones
export const tick = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
