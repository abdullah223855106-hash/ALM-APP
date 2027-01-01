// ALM-APP shell: router, dashboard, tool-page framework, settings/about, PWA.
import {L, $, $$, esc, fmtBytes, download, toast, errText, state, VERSION} from './core.js?v=140';
import {PDF_TOOLS} from './tools-pdf.js?v=140';
import {IMAGE_TOOLS} from './tools-image.js?v=140';
import {OWNER, OWNER_PHOTO, APP_LOGO} from './branding.js?v=140';
import {AI_PROVIDERS, getAiProviderConfig, saveAiProviderConfig, checkProviderModels} from './pdf2word.js?v=140';

const ICONS = {
  home:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z"/></svg>',
  pdf:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v5h5"/></svg>',
  image:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M3 17l5-4 4 3 4-4 5 5"/></svg>',
  compress:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/><path d="M4 4l6 6M20 4l-6 6M4 20l6-6M20 20l-6-6"/></svg>',
  convert:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 8h13l-3-3M20 16H7l3 3"/></svg>',
  batch:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="8" width="13" height="13" rx="2"/><path d="M8 8V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-3"/></svg>',
  advanced:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l1.8 4.6L18 9l-4.2 1.4L12 15l-1.8-4.6L6 9l4.2-1.4z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/></svg>',
  settings:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/></svg>',
  about:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
};
export const CATS = [
  {id:'pdf', icon:'pdf', tint:'tint-rose', title:{bn:'PDF টুলস',en:'PDF Tools'}, desc:{bn:'মার্জ, স্প্লিট, পৃষ্ঠা সাজানো, ওয়াটারমার্ক, সিগনেচারসহ সব PDF কাজ',en:'Merge, split, organize, watermark, sign and more'}},
  {id:'image', icon:'image', tint:'tint-blue', title:{bn:'ছবির টুলস',en:'Image Tools'}, desc:{bn:'রিসাইজ, এডিট, পাসপোর্ট ছবি — ফোনের জন্য অপ্টিমাইজড',en:'Resize, edit, passport photo — phone optimized'}},
  {id:'compress', icon:'compress', tint:'tint-amber', title:{bn:'কম্প্রেশন',en:'Compression'}, desc:{bn:'টার্গেট সাইজ অনুযায়ী PDF ও ছবি ছোট করুন (100 KB, 200 KB…)',en:'Shrink PDF & images to an exact target size'}},
  {id:'convert', icon:'convert', tint:'tint-violet', title:{bn:'ফাইল কনভার্টার',en:'File Converter'}, desc:{bn:'PDF ↔ Word, Excel, Text, HTML, ছবি ও OCR',en:'PDF to Word, Excel, Text, HTML, images & OCR'}},
  {id:'batch', icon:'batch', tint:'tint-green', title:{bn:'ব্যাচ প্রসেসিং',en:'Batch Processing'}, desc:{bn:'একসঙ্গে অনেক ফাইল প্রসেস করে ZIP ডাউনলোড',en:'Process many files at once, download as ZIP'}},
  {id:'advanced', icon:'advanced', tint:'tint-teal', title:{bn:'অ্যাডভান্সড টুলস',en:'Advanced Tools'}, desc:{bn:'মেটাডেটা, তুলনা, পাসওয়ার্ড, রিপেয়ার ও ফাইল তথ্য',en:'Metadata, compare, password, repair, file info'}},
];
const TINTS = ['tint-teal','tint-blue','tint-amber','tint-rose','tint-violet','tint-green'];
const ADVANCED_IDS = new Set(['metadata', 'compare', 'protect', 'unlock', 'repair']);
const ALL_TOOLS = [...PDF_TOOLS, ...IMAGE_TOOLS].map((t, i) => ({
  ...t, cat: ADVANCED_IDS.has(t.id) ? 'advanced' : t.cat, tint: t.tint || TINTS[i % TINTS.length],
}));
const toolById = id => ALL_TOOLS.find(t => t.id === id);
const title = t => state.lang === 'bn' ? t.title.bn : t.title.en;
const desc = t => state.lang === 'bn' ? t.desc.bn : t.desc.en;

/* ---------- theme / language ---------- */
function applyTheme() {
  const dark = state.theme === 'dark' || (state.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('#theme-btn').textContent = dark ? '☀️' : '🌙';
  document.querySelector('meta[name=theme-color]').content = dark ? '#0a1a19' : '#063b3a';
}
function applyLang() {
  document.documentElement.lang = state.lang;
  $('#lang-btn').textContent = state.lang === 'bn' ? 'EN' : 'বাংলা';
  $('#brand-sub').textContent = L('PDF ও ছবির স্টুডিও', 'PDF & Image Studio');
  $('#privacy-pill-text').innerHTML = L('নিরাপদ ও সুরক্ষিত<br><small>সব প্রসেসিং আপনার ব্রাউজারেই</small>',
    'Safe &amp; private<br><small>All processing in your browser</small>');
  const inst = document.querySelector('[data-i18n-install]'); if (inst) inst.textContent = L('ইনস্টল', 'Install');
  $('#footer').innerHTML = `ALM-APP v${VERSION} • ${L('তৈরি করেছেন', 'Made by')} <b>${OWNER.name}</b> • ` +
    `<a href="tel:${OWNER.phoneIntl}">${OWNER.phone}</a> • <a href="mailto:${OWNER.email}">${OWNER.email}</a><br>` +
    L('সব প্রসেসিং আপনার ব্রাউজারেই — কোনো ফাইল সার্ভারে যায় না।', 'All processing happens in your browser — no file is uploaded.');
  const sp = $('#owner-photo-side'); if (sp && !sp.src) sp.src = OWNER_PHOTO;
  const ol = $('#owner-label'); if (ol) ol.textContent = L('অ্যাপের মালিক ও ডেভেলপার', 'App owner & developer');
}

/* ---------- navigation ---------- */
function renderNav(route) {
  const item = (href, icon, label, active) =>
    `<a class="nav-item ${active ? 'active' : ''}" href="${href}">${ICONS[icon]}<span>${label}</span></a>`;
  let html = `<div class="nav-section">${L('প্রধান মেনু', 'Main menu')}</div>`;
  html += item('#/', 'home', L('ড্যাশবোর্ড', 'Dashboard'), route === 'home');
  html += `<div class="nav-section">${L('টুলস', 'Tools')}</div>`;
  for (const c of CATS) html += item(`#/cat/${c.id}`, c.icon, state.lang === 'bn' ? c.title.bn : c.title.en, route === 'cat:' + c.id);
  html += `<div class="nav-section">${L('অ্যাপ', 'App')}</div>`;
  html += item('#/settings', 'settings', L('সেটিংস', 'Settings'), route === 'settings');
  html += item('#/about', 'about', L('ALM-APP সম্পর্কে', 'About ALM-APP'), route === 'about');
  $('#side-nav').innerHTML = html;
  const bn = [['#/', 'home', L('হোম', 'Home'), route === 'home'],
    ['#/cat/pdf', 'pdf', 'PDF', route === 'cat:pdf'],
    ['#/cat/image', 'image', L('ছবি', 'Image'), route === 'cat:image'],
    ['#/cat/compress', 'compress', L('কম্প্রেস', 'Compress'), route === 'cat:compress'],
    ['#/settings', 'settings', L('সেটিংস', 'Settings'), route === 'settings']];
  $('#bottom-nav').innerHTML = bn.map(([h, i, l, a]) => `<a href="${h}" class="${a ? 'active' : ''}">${ICONS[i]}<span>${l}</span></a>`).join('');
}
function closeDrawer() { $('#sidebar').classList.remove('open'); $('#scrim').hidden = true; }

/* ---------- dashboard ---------- */
let deferredInstall = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; $('#install-btn').hidden = false; render(); });
async function doInstall() {
  if (!deferredInstall) { toast(L('ব্রাউজার মেনু থেকে “Install app / হোম স্ক্রিনে যোগ করুন” বেছে নিন।', 'Use the browser menu: “Install app / Add to Home screen”.')); return; }
  deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; $('#install-btn').hidden = true; render();
}
function toolCard(t) {
  return `<a class="tool-card" href="#/tool/${t.id}" data-search="${esc((t.title.bn + ' ' + t.title.en + ' ' + t.desc.bn + ' ' + t.desc.en).toLowerCase())}">
    <span class="tile ${t.tint}">${t.icon}</span><h3>${esc(title(t))}</h3><p>${esc(desc(t))}</p>
    <span class="go">${L('খুলুন', 'Open')} →</span></a>`;
}
function dashboardHTML(catFilter = null) {
  const cats = catFilter ? CATS.filter(c => c.id === catFilter) : CATS;
  let h = '';
  if (!catFilter) {
    h += `<a class="owner-hero" href="#/about">
      <img class="owner-hero-photo" src="${OWNER_PHOTO}" alt="${OWNER.name}">
      <span class="grow"><small>${L('আসসালামু আলাইকুম, আমি', 'Assalamu alaikum, I am')}</small>
      <strong>${OWNER.name}</strong>
      <span class="owner-hero-contact">${L('অ্যাপের মালিক ও ডেভেলপার', 'App owner & developer')} • 📞 ${OWNER.phone}</span></span>
      <img class="owner-hero-logo" src="${APP_LOGO}" alt=""></a>`;
    h += `<div class="hero">
      <h1>${L('PDF ও ছবির প্রিমিয়াম স্টুডিও', 'Premium PDF & Image Studio')}</h1>
      <p>${L(`${ALL_TOOLS.length}টি টুল — সব প্রসেসিং আপনার ব্রাউজারেই হয়। কোনো ফাইল সার্ভারে আপলোড হয় না, লগইন লাগে না, সম্পূর্ণ ফ্রি।`,
        `${ALL_TOOLS.length} tools — everything runs in your browser. No uploads, no login, completely free.`)}</p></div>
      <div class="search-wrap"><span class="sicon">🔍</span>
      <input id="tool-search" type="search" placeholder="${L('টুল খুঁজুন… যেমন: মার্জ, কম্প্রেস, ওয়াটারমার্ক', 'Search tools… e.g. merge, compress, watermark')}" aria-label="Search tools"></div>
      <div class="stat-row">
        <div class="stat-card"><span class="tile tint-teal">${ICONS.advanced}</span><small>${L('মোট টুল', 'Total tools')}</small><strong>${ALL_TOOLS.length}</strong></div>
        <div class="stat-card"><span class="tile tint-rose">${ICONS.pdf}</span><small>${L('PDF টুল', 'PDF tools')}</small><strong>${ALL_TOOLS.filter(t => t.cat === 'pdf' || t.cat === 'convert').length}</strong></div>
        <div class="stat-card"><span class="tile tint-blue">${ICONS.image}</span><small>${L('ছবির টুল', 'Image tools')}</small><strong>${ALL_TOOLS.filter(t => ['image','compress','batch'].includes(t.cat) && /image|passport|editor|resize/.test(t.id)).length}</strong></div>
        <div class="stat-card"><span class="tile tint-amber">${ICONS.compress}</span><small>${L('প্রাইভেসি', 'Privacy')}</small><strong>100%</strong></div>
      </div>`;
  }
  for (const c of cats) {
    const tools = ALL_TOOLS.filter(t => t.cat === c.id);
    if (!tools.length) continue;
    h += `<div class="section-head"><h2>${state.lang === 'bn' ? c.title.bn : c.title.en}</h2><p>${state.lang === 'bn' ? c.desc.bn : c.desc.en}</p></div>
      <div class="tool-grid">${tools.map(toolCard).join('')}</div>`;
  }
  h += `<p id="no-result" class="hint" hidden>${L('কোনো টুল পাওয়া যায়নি। অন্য শব্দ দিয়ে খুঁজুন।', 'No tool found. Try another word.')}</p>`;
  return h;
}

/* ---------- tool page framework ---------- */
function toolPage(t) {
  $('#crumb').innerHTML = `ALM-APP / <b>${esc(title(t))}</b>`;
  const view = $('#view');
  view.innerHTML = `
    <div class="tool-head"><span class="tile ${t.tint}">${t.icon}</span>
      <div><h1>${esc(title(t))}</h1><p>${esc(desc(t))}</p></div></div>
    <div class="card">
      <div class="dropzone" id="dz" role="button" tabindex="0" aria-label="${L('ফাইল বেছে নিন', 'Choose file')}">
        <div class="dz-icon">📁</div>
        <b>${t.multiple ? L('ফাইলগুলো এখানে টেনে আনুন বা ট্যাপ করে বেছে নিন', 'Drag files here or tap to choose') : L('ফাইলটি এখানে টেনে আনুন বা ট্যাপ করে বেছে নিন', 'Drag the file here or tap to choose')}</b>
        <small>${L('ফাইল আপনার ডিভাইসেই থাকে — কোথাও আপলোড হয় না।', 'Your file stays on your device — never uploaded.')}</small>
      </div>
      <input type="file" id="file-input" accept="${t.accept || ''}" ${t.multiple ? 'multiple' : ''} hidden>
      <div class="file-list" id="file-list"></div>
    </div>
    <div class="card" id="options-card"><div id="options">${t.options ? t.options(L) : ''}</div>
      <div class="run-row">
        <button class="btn" id="run-btn">▶ ${L('প্রসেস করুন', 'Process')}</button>
        <button class="btn btn-danger" id="cancel-btn" hidden>${L('বাতিল', 'Cancel')}</button>
        <button class="btn btn-ghost" id="reset-btn">${L('আরেকটি ফাইল', 'Another file')}</button>
      </div>
      <div class="progress-wrap" id="progress-wrap" hidden>
        <div class="progress-bar"><i id="progress-fill"></i></div>
        <div class="progress-label" id="progress-label"></div>
      </div>
      <div id="msg"></div>
    </div>
    <div class="card" id="result-card" hidden><h2 class="result-title"><span class="success-check" aria-hidden="true">✓</span>${L('ফলাফল', 'Result')}</h2><div id="result"></div></div>`;

  const dz = $('#dz'), input = $('#file-input'), listEl = $('#file-list');
  let files = [], cancelled = false, running = false;
  const ctx = {
    get files() { return files; },
    root: $('#options'), out: $('#result'), L,
    progress(pct, label) {
      $('#progress-wrap').hidden = false;
      $('#progress-fill').style.width = Math.max(0, Math.min(100, pct)) + '%';
      if (label) $('#progress-label').textContent = label;
    },
    log(msg) { const d = document.createElement('div'); d.className = 'log-box'; d.textContent = msg; $('#result').appendChild(d); $('#result-card').hidden = false; },
    addStat(html) { const d = document.createElement('div'); d.className = 'stat-line'; d.innerHTML = html; $('#result').appendChild(d); $('#result-card').hidden = false; },
    addPreview(node) {
      const wrap = document.createElement('div');
      if (typeof node === 'string') wrap.innerHTML = node; else wrap.appendChild(node);
      $('#result').appendChild(wrap); $('#result-card').hidden = false; return wrap;
    },
    addDownload(blob, name, label) {
      $('#result-card').hidden = false;
      const card = document.createElement('div'); card.className = 'download-card';
      card.innerHTML = `<span class="dl-icon" aria-hidden="true">📄</span><div class="grow"><div class="dname">${esc(name)}</div>
        <small>${fmtBytes(blob.size)}${label ? ' • ' + esc(label) : ''}</small></div>`;
      const btn = document.createElement('button'); btn.className = 'btn btn-sm';
      btn.textContent = '⬇ ' + L('ডাউনলোড', 'Download');
      btn.onclick = () => download(blob, name);
      card.appendChild(btn); $('#result').appendChild(card);
      return card;
    },
    cancelled: () => cancelled,
    opt: id => { const e = document.getElementById(id); return e ? e.value : ''; },
    num: (id, def = 0) => { const v = parseFloat(ctx.opt(id)); return isNaN(v) ? def : v; },
    checked: id => { const e = document.getElementById(id); return !!(e && e.checked); },
    radio: name => { const e = document.querySelector(`input[name="${name}"]:checked`); return e ? e.value : ''; },
  };
  // chips wiring
  $$('.chips button[data-target]', view).forEach(b => b.onclick = () => {
    const target = document.getElementById(b.dataset.target);
    if (target) { target.value = b.dataset.val; target.dispatchEvent(new Event('input', {bubbles: true})); target.dispatchEvent(new Event('change', {bubbles: true})); }
    $$('.chips button', b.parentElement).forEach(x => x.style.borderColor = '');
    b.style.borderColor = 'var(--teal-500)';
  });
  function renderFiles() {
    listEl.innerHTML = '';
    files.forEach((f, i) => {
      const d = document.createElement('div'); d.className = 'file-item';
      const isImg = f.type.startsWith('image/');
      d.innerHTML = `${isImg ? `<img class="thumb" alt="">` : '<span class="file-icon" aria-hidden="true">📄</span>'}
        <span class="fname">${esc(f.name)}</span><span class="fmeta">${fmtBytes(f.size)}</span>`;
      if (isImg) { const img = d.querySelector('img'); img.src = URL.createObjectURL(f); img.onload = () => URL.revokeObjectURL(img.src); }
      const rm = document.createElement('button'); rm.className = 'mini-btn'; rm.textContent = '✕'; rm.title = L('সরান', 'Remove');
      rm.onclick = () => { files.splice(i, 1); renderFiles(); if (t.init) safeInit(); };
      d.appendChild(rm); listEl.appendChild(d);
    });
  }
  function safeInit() { try { t.init && t.init(ctx.root, ctx); } catch (e) { console.error(e); } }
  function setFiles(newFiles) {
    const arr = [...newFiles];
    if (!arr.length) return;
    files = t.multiple ? [...files, ...arr] : [arr[0]];
    renderFiles(); safeInit();
    $('#msg').innerHTML = '';
  }
  dz.onclick = () => input.click();
  dz.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } };
  input.onchange = () => { setFiles(input.files); input.value = ''; };
  ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('drag'); }));
  dz.addEventListener('drop', e => setFiles(e.dataTransfer.files));
  $('#reset-btn').onclick = () => { files = []; renderFiles(); $('#result').innerHTML = ''; $('#result-card').hidden = true; $('#msg').innerHTML = ''; $('#progress-wrap').hidden = true; safeInit(); window.scrollTo({top: 0, behavior: 'smooth'}); };
  $('#cancel-btn').onclick = () => { cancelled = true; };
  $('#run-btn').onclick = async () => {
    if (running) return;
    if (!files.length) { toast(L('আগে একটি ফাইল বেছে নিন।', 'Please choose a file first.'), 'error'); dz.scrollIntoView({behavior: 'smooth'}); return; }
    running = true; cancelled = false;
    $('#run-btn').disabled = true; $('#cancel-btn').hidden = false;
    $('#result').innerHTML = ''; $('#result-card').hidden = true; $('#msg').innerHTML = '';
    ctx.progress(2, L('শুরু হচ্ছে…', 'Starting…'));
    try {
      await t.run(ctx);
      ctx.progress(100, L('সম্পন্ন হয়েছে ✅', 'Done ✅'));
      toast(L('সম্পন্ন হয়েছে — ফলাফল ডাউনলোড করুন।', 'Done — download your result.'));
    } catch (e) {
      console.error(e);
      $('#progress-wrap').hidden = true;
      $('#msg').innerHTML = `<div class="error-box">⚠️ ${esc(errText(e))}</div>`;
    } finally {
      running = false; $('#run-btn').disabled = false; $('#cancel-btn').hidden = true;
    }
  };
  safeInit();
}

/* ---------- settings / about ---------- */
function settingsPage() {
  $('#crumb').innerHTML = `ALM-APP / <b>${L('সেটিংস', 'Settings')}</b>`;
  const defQ = localStorage.getItem('alm-def-quality') || '85';
  const defDpi = localStorage.getItem('alm-def-dpi') || '150';
  $('#view').innerHTML = `<div class="tool-head"><span class="tile tint-teal">${ICONS.settings}</span>
    <div><h1>${L('সেটিংস', 'Settings')}</h1><p>${L('ভাষা, থিম ও ডিফল্ট মান — সব এই ডিভাইসেই সংরক্ষিত থাকে।', 'Language, theme and defaults — stored only on this device.')}</p></div></div>
  <div class="card">
    <label class="field"><span>${L('ভাষা / Language', 'Language / ভাষা')}</span>
      <select id="set-lang"><option value="bn" ${state.lang === 'bn' ? 'selected' : ''}>বাংলা</option>
      <option value="en" ${state.lang === 'en' ? 'selected' : ''}>English</option></select></label>
    <label class="field"><span>${L('থিম', 'Theme')}</span>
      <select id="set-theme">
        <option value="system" ${state.theme === 'system' ? 'selected' : ''}>${L('সিস্টেম অনুযায়ী', 'System')}</option>
        <option value="light" ${state.theme === 'light' ? 'selected' : ''}>${L('লাইট', 'Light')}</option>
        <option value="dark" ${state.theme === 'dark' ? 'selected' : ''}>${L('ডার্ক', 'Dark')}</option>
      </select></label>
    <div class="row2">
      <label class="field"><span>${L('ডিফল্ট ছবির কোয়ালিটি (%)', 'Default image quality (%)')}</span>
        <input type="number" id="set-q" min="10" max="100" value="${defQ}"></label>
      <label class="field"><span>${L('ডিফল্ট PDF DPI', 'Default PDF DPI')}</span>
        <input type="number" id="set-dpi" min="72" max="600" value="${defDpi}"></label>
    </div>
    <div class="run-row">
      <button class="btn" id="set-save">${L('সংরক্ষণ করুন', 'Save')}</button>
      <button class="btn btn-ghost" id="set-install">⬇ ${L('অ্যাপ ইনস্টল করুন', 'Install app')}</button>
    </div>
  </div>
  <div class="card"><h2 style="font-size:1.1rem;margin-bottom:8px">🤖 ${L('AI API (ঐচ্ছিক) — একাধিক provider', 'AI API (optional) — multiple providers')}</h2>
    <p class="hint">${L('PDF/ছবি থেকে Word-এর AI মোডের জন্য। যতগুলো provider-এর key দেবেন, একটির ফ্রি কোটা শেষ হলে নিজে থেকেই পরের key/provider চলবে (Gemini → Groq → OpenRouter → Custom)। key অ্যাপের কোডে নেই — শুধু এই ফোনের ব্রাউজারেই (localStorage) থাকে। তবে AI মোডে পৃষ্ঠার ছবি ওই provider-এর সার্ভারে যাবে এবং ফ্রি টিয়ারে তারা তা দেখতে পারে — গোপন নথিতে Pro Local মোড ব্যবহার করুন।',
      'For AI mode in PDF/Image to Word. Add keys for several providers: when one free quota ends, the next key/provider is used automatically (Gemini → Groq → OpenRouter → Custom). Keys are not in the app code — they stay only in this phone\'s browser (localStorage). But in AI mode page images go to that provider\'s server and on free tiers they may view them — use Pro Local for private documents.')}</p>
    <div id="ai-providers"></div>
    <div class="run-row">
      <button class="btn" id="ai-save-all">${L('সব AI সেটিংস সেভ করুন', 'Save all AI settings')}</button>
    </div>
    <div id="ai-status" class="hint" style="margin-top:8px"></div>
  </div>
  <div class="card"><h2 style="font-size:1.1rem;margin-bottom:8px">${L('স্টোরেজ ও ক্যাশ', 'Storage & cache')}</h2>
    <div id="storage-info" class="hint">${L('তথ্য আনা হচ্ছে…', 'Loading…')}</div>
    <button class="btn btn-danger" id="clear-cache">${L('ক্যাশ পরিষ্কার করুন', 'Clear cache')}</button>
    <p class="hint">${L('ক্যাশ পরিষ্কার করলে অফলাইন কপি মুছে যাবে; আপনার ফাইল বা সেটিংস মুছবে না। পরের বার ইন্টারনেট লাগতে পারে।',
      'Clearing cache removes the offline copy only; your files/settings stay. Internet may be needed next time.')}</p>
  </div>
  <div class="card"><table class="kv">
    <tr><th>${L('সংস্করণ', 'Version')}</th><td>ALM-APP v${VERSION}</td></tr>
    <tr><th>${L('প্রাইভেসি', 'Privacy')}</th><td>${L('কোনো সার্ভার, লগইন বা ট্র্যাকিং নেই। সব প্রসেসিং ব্রাউজারে।', 'No server, login or tracking. All processing in-browser.')}</td></tr>
  </table></div>`;
  $('#set-save').onclick = () => {
    state.lang = $('#set-lang').value; localStorage.setItem('alm-lang', state.lang);
    state.theme = $('#set-theme').value; localStorage.setItem('alm-theme', state.theme);
    localStorage.setItem('alm-def-quality', $('#set-q').value);
    localStorage.setItem('alm-def-dpi', $('#set-dpi').value);
    applyTheme(); applyLang(); render();
    toast(L('সেটিংস সংরক্ষিত হয়েছে।', 'Settings saved.'));
  };
  $('#set-install').onclick = doInstall;
  const aiStatus = $('#ai-status');
  const aiSay = (msg) => { aiStatus.textContent = msg; };
  const provBox = $('#ai-providers');
  provBox.innerHTML = AI_PROVIDERS.map(meta => {
    const c = getAiProviderConfig(meta.id);
    const steps = state.lang === 'bn' ? meta.keySteps.bn : meta.keySteps.en;
    return `<div class="card" style="margin:12px 0;padding:14px" data-prov="${meta.id}">
      <label class="check"><input type="checkbox" class="ai-enabled" ${c.enabled ? 'checked' : ''}>
        <span><b>${meta.name}</b>${c.keys.length ? ` — ✅ ${c.keys.length} ${L('টি key সেভ আছে', 'key(s) saved')}` : ''}</span></label>
      <p class="hint">${meta.keyUrl ? `<a href="${meta.keyUrl}" target="_blank" rel="noopener">${meta.keyUrl.replace('https://', '')}</a> — ` : ''}${steps}</p>
      ${meta.id === 'custom' ? `<label class="field"><span>Base URL</span>
        <input type="text" class="ai-base" autocomplete="off" autocapitalize="off" spellcheck="false"
          placeholder="https://api.example.com/v1" value="${esc(c.baseUrl)}"></label>` : ''}
      <label class="field"><span>${L('API key (এক লাইনে একটি, সর্বোচ্চ ৫টি)', 'API keys (one per line, max 5)')}</span>
        <textarea class="ai-keys" rows="2" autocomplete="off" autocapitalize="off" spellcheck="false"
          placeholder="${L('এখানে key বসান…', 'Paste keys here…')}" style="-webkit-text-security:disc">${esc(c.keys.join('\n'))}</textarea></label>
      <label class="field"><span>${L('মডেলের নাম (auto লিখলে নিজে বেছে নেবে)', 'Model name (write auto to auto-select)')}</span>
        <input type="text" class="ai-model" autocomplete="off" autocapitalize="off" spellcheck="false"
          value="${esc(c.model)}" placeholder="auto"></label>
      <div class="run-row">
        <button class="btn btn-ghost btn-sm ai-show">${L('দেখুন/লুকান', 'Show/hide')}</button>
        <button class="btn btn-ghost btn-sm ai-check">${L('key ও মডেল পরীক্ষা', 'Check key & models')}</button>
        <button class="btn btn-danger btn-sm ai-delete">${L('key মুছুন', 'Delete keys')}</button>
      </div>
      <div class="hint ai-prov-status" style="margin-top:6px"></div>
    </div>`;
  }).join('');
  const readProv = (box) => ({
    keys: box.querySelector('.ai-keys').value.split('\n'),
    model: box.querySelector('.ai-model').value,
    baseUrl: box.querySelector('.ai-base')?.value || '',
    enabled: box.querySelector('.ai-enabled').checked,
  });
  $$('#ai-providers [data-prov]').forEach(box => {
    const id = box.dataset.prov;
    const st = box.querySelector('.ai-prov-status');
    box.querySelector('.ai-show').onclick = () => {
      const ta = box.querySelector('.ai-keys');
      ta.style.webkitTextSecurity = ta.style.webkitTextSecurity === 'none' ? 'disc' : 'none';
    };
    box.querySelector('.ai-delete').onclick = () => {
      box.querySelector('.ai-keys').value = '';
      const v = readProv(box); saveAiProviderConfig(id, {...v, keys: []});
      st.textContent = L('এই provider-এর key মুছে ফেলা হয়েছে।', 'Keys deleted for this provider.');
    };
    box.querySelector('.ai-check').onclick = async () => {
      const v = readProv(box);
      const key = v.keys.map(k => k.trim()).filter(Boolean)[0];
      if (!key) { st.textContent = L('আগে key বসান।', 'Paste a key first.'); return; }
      st.textContent = L('পরীক্ষা চলছে…', 'Checking…');
      try {
        const models = await checkProviderModels(id, key, v.baseUrl);
        const cur = v.model.trim();
        st.textContent = L(`✅ key ঠিক আছে। মডেল (${models.length}টি): ${models.slice(0, 10).join(', ')}${models.length > 10 ? '…' : ''}${cur && models.length && !models.includes(cur) ? ` ⚠ বর্তমান মডেল "${cur}" তালিকায় নেই।` : ''}`,
          `✅ Key works. Models (${models.length}): ${models.slice(0, 10).join(', ')}${models.length > 10 ? '…' : ''}${cur && models.length && !models.includes(cur) ? ` ⚠ Current model "${cur}" is not in the list.` : ''}`);
      } catch (e) { st.textContent = '⚠️ ' + errText(e); }
    };
  });
  $('#ai-save-all').onclick = () => {
    let total = 0;
    $$('#ai-providers [data-prov]').forEach(box => {
      const saved = saveAiProviderConfig(box.dataset.prov, readProv(box));
      box.querySelector('.ai-keys').value = saved.keys.join('\n');
      if (saved.enabled) total += saved.keys.length;
    });
    aiSay(total
      ? L(`✅ মোট ${total}টি key সেভ হয়েছে — শুধু এই ফোনে। একটি শেষ হলে আরেকটি নিজে চলবে।`,
          `✅ ${total} key(s) saved — only on this phone. Failover is automatic.`)
      : L('কোনো key সেভ হয়নি।', 'No keys saved.'));
    toast(L('AI সেটিংস সেভ হয়েছে।', 'AI settings saved.'));
  };
  $('#clear-cache').onclick = async () => {
    if ('caches' in window) { for (const k of await caches.keys()) await caches.delete(k); }
    if (navigator.serviceWorker) { const regs = await navigator.serviceWorker.getRegistrations(); for (const r of regs) await r.unregister(); }
    toast(L('ক্যাশ পরিষ্কার হয়েছে। পেজ রিলোড করুন।', 'Cache cleared. Please reload.'));
  };
  (async () => {
    let txt = '';
    try {
      if (navigator.storage?.estimate) {
        const e = await navigator.storage.estimate();
        txt = `${L('ব্যবহৃত', 'Used')}: ${fmtBytes(e.usage || 0)} • ${L('মোট কোটা', 'Quota')}: ${fmtBytes(e.quota || 0)}`;
      }
    } catch {}
    const el = $('#storage-info'); if (el) el.textContent = txt || L('স্টোরেজ তথ্য পাওয়া যায়নি।', 'Storage info unavailable.');
  })();
}
function aboutPage() {
  $('#crumb').innerHTML = `ALM-APP / <b>${L('সম্পর্কে', 'About')}</b>`;
  $('#view').innerHTML = `<div class="tool-head"><span class="tile tint-amber">${ICONS.about}</span>
    <div><h1>ALM-APP</h1><p>${L('প্রিমিয়াম, প্রাইভেসি-কেন্দ্রিক PDF ও ছবি প্রসেসিং স্টুডিও।', 'A premium, privacy-focused PDF & image processing studio.')}</p></div></div>
  <div class="card owner-about">
    <img class="owner-about-photo" src="${OWNER_PHOTO}" alt="${OWNER.name}">
    <div class="grow">
      <small class="owner-role">${L('অ্যাপের মালিক ও ডেভেলপার', 'App owner & developer')}</small>
      <h2>${OWNER.name}</h2>
      <p class="owner-contact-big">📞 <a href="tel:${OWNER.phoneIntl}">${OWNER.phone}</a><br>
      ✉️ <a href="mailto:${OWNER.email}">${OWNER.email}</a></p>
      <div class="run-row">
        <a class="btn btn-sm" href="tel:${OWNER.phoneIntl}">📞 ${L('কল করুন', 'Call')}</a>
        <a class="btn btn-sm btn-ghost" href="https://wa.me/${OWNER.whatsapp}" target="_blank" rel="noopener">💬 WhatsApp</a>
        <a class="btn btn-sm btn-ghost" href="mailto:${OWNER.email}">✉️ ${L('ইমেইল', 'Email')}</a>
      </div>
    </div>
    <img class="owner-about-logo" src="${APP_LOGO}" alt="ALM-APP logo">
  </div>
  <div class="card">
    <h2 style="font-size:1.15rem;margin-bottom:8px">🛡 ${L('প্রাইভেসি প্রতিশ্রুতি', 'Privacy promise')}</h2>
    <p>${L('কোনো ডেটাবেস, সার্ভার, লগইন বা পেইড API নেই। আপনার PDF ও ছবি কখনোই ডিভাইস ছেড়ে যায় না — সব কাজ ব্রাউজারের ভেতরে হয়। প্রথমবার কোনো টুল খুললে শুধু সেই টুলের ওপেন-সোর্স লাইব্রেরি ডাউনলোড হয়, আপনার ফাইল নয়।',
      'No database, server, login or paid API. Your PDFs and images never leave your device — everything runs inside the browser. Opening a tool first time only downloads that tool’s open-source library, never your file.')}</p>
    <h2 style="font-size:1.15rem;margin:18px 0 8px">🧰 ${L('কী কী আছে', 'What’s inside')}</h2>
    <p>${L(`${ALL_TOOLS.length}টি টুল: PDF কনভার্ট/মার্জ/স্প্লিট/সাজানো/ওয়াটারমার্ক/সিগনেচার/পাসওয়ার্ড, টার্গেট-সাইজ PDF ও ছবি কম্প্রেশন, রিসাইজ, এডিটর, ব্যাচ প্রসেসিং, OCR (বাংলা+English) আরও অনেক কিছু। ফোনে ইনস্টল করা যায় (PWA) এবং অফলাইনে ড্যাশবোর্ড খোলে।`,
      `${ALL_TOOLS.length} tools: PDF convert/merge/split/organize/watermark/sign/password, target-size PDF & image compression, resize, editor, batch processing, OCR (Bangla+English) and more. Installable as a PWA; dashboard opens offline.`)}</p>
    <h2 style="font-size:1.15rem;margin:18px 0 8px">⚠️ ${L('সৎ সীমাবদ্ধতা', 'Honest limits')}</h2>
    <ul>
      <li>${L('PDF/ছবি→Word লেআউট চিনে সাজায় (শিরোনাম, টেবিল, ছবি); জটিল ম্যাগাজিন-লেআউট ও হাতের লেখা হুবহু নাও মিলতে পারে। AI মোডে নিজের ফ্রি key লাগে (Gemini/Groq/OpenRouter) এবং ছবি ওই provider-এ যায়।', 'PDF/Image→Word is layout-aware (headings, tables, images); complex magazine layouts and handwriting are approximate. AI mode needs your own free key (Gemini/Groq/OpenRouter) and sends images to that provider.')}</li>
      <li>${L('গ্রেস্কেল/কম্প্রেস-রিবিল্ডে পৃষ্ঠা ছবি হয়ে যায়, টেক্সট সিলেক্ট করা যায় না।', 'Grayscale/compress-rebuild turns pages into images; text is not selectable.')}</li>
      <li>${L('AVIF/TIFF সাপোর্ট ব্রাউজারের ওপর নির্ভর করে; না থাকলে অ্যাপ স্পষ্ট জানাবে।', 'AVIF/TIFF depends on the browser; the app says so clearly if unsupported.')}</li>
      <li>${L('OCR-এর প্রথম ব্যবহারে ভাষার ডেটা ডাউনলোড হয় (ইন্টারনেট লাগে)।', 'OCR downloads language data on first use (internet needed).')}</li>
      <li>${L('খুব বড় ফাইলে ফোনের মেমোরি সীমা হতে পারে।', 'Very large files may hit phone memory limits.')}</li>
    </ul>
    <h2 style="font-size:1.15rem;margin:18px 0 8px">📚 ${L('ওপেন-সোর্স লাইব্রেরি', 'Open-source libraries')}</h2>
    <p>PDF.js (Apache-2.0), @cantoo/pdf-lib + @pdf-lib/fontkit (MIT), JSZip (MIT), SheetJS (Apache-2.0), Tesseract.js (Apache-2.0), UTIF.js (MIT). ${L('ফন্ট: Bornomala (বাংলা) ও Inter (English)।', 'Fonts: Bornomala (Bangla) and Inter (English).')}</p>
    <table class="kv"><tr><th>${L('সংস্করণ', 'Version')}</th><td>v${VERSION}</td></tr>
    <tr><th>${L('ওয়েবসাইট', 'Website')}</th><td>abdullah223855106-hash.github.io/ALM-APP</td></tr></table>
  </div>`;
}

/* ---------- router ---------- */
function render() {
  applyLang();
  const hash = location.hash || '#/';
  const [, kind, arg] = hash.split('/');
  closeDrawer();
  if (kind === 'tool' && toolById(arg)) { renderNav('tool'); toolPage(toolById(arg)); }
  else if (kind === 'cat' && CATS.some(c => c.id === arg)) {
    renderNav('cat:' + arg);
    const c = CATS.find(x => x.id === arg);
    $('#crumb').innerHTML = `ALM-APP / <b>${state.lang === 'bn' ? c.title.bn : c.title.en}</b>`;
    $('#view').innerHTML = `<div class="hero"><h1>${state.lang === 'bn' ? c.title.bn : c.title.en}</h1>
      <p>${state.lang === 'bn' ? c.desc.bn : c.desc.en}</p></div>` + dashboardHTML(arg);
  }
  else if (kind === 'settings') { renderNav('settings'); settingsPage(); }
  else if (kind === 'about') { renderNav('about'); aboutPage(); }
  else {
    renderNav('home'); $('#crumb').innerHTML = 'ALM-APP / <b>' + L('ড্যাশবোর্ড', 'Dashboard') + '</b>';
    $('#view').innerHTML = dashboardHTML(null);
    const bi = $('#banner-install'); if (bi) bi.onclick = doInstall;
    const search = $('#tool-search');
    if (search) search.oninput = () => {
      const q = search.value.trim().toLowerCase(); let visible = 0;
      $$('.tool-card').forEach(card => {
        const show = !q || card.dataset.search.includes(q);
        card.style.display = show ? '' : 'none'; if (show) visible++;
      });
      $$('.section-head').forEach(h => {
        const grid = h.nextElementSibling;
        h.style.display = [...grid.children].some(c => c.style.display !== 'none') ? '' : 'none';
        grid.style.display = h.style.display;
      });
      $('#no-result').hidden = visible > 0;
    };
  }
  window.scrollTo(0, 0);
  const v = $('#view'); v.classList.remove('view-enter'); void v.offsetWidth; v.classList.add('view-enter');
}
addEventListener('hashchange', render);
$('#menu-btn').onclick = () => { $('#sidebar').classList.add('open'); $('#scrim').hidden = false; };
$('#scrim').onclick = closeDrawer;
$('#lang-btn').onclick = () => {
  state.lang = state.lang === 'bn' ? 'en' : 'bn';
  localStorage.setItem('alm-lang', state.lang); render();
};
$('#theme-btn').onclick = () => {
  const dark = document.documentElement.dataset.theme === 'dark';
  state.theme = dark ? 'light' : 'dark';
  localStorage.setItem('alm-theme', state.theme); applyTheme();
};
$('#install-btn').onclick = doInstall;
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (state.theme === 'system') applyTheme(); });
applyTheme(); render();
setTimeout(() => { const s = $('#splash'); if (s) { s.classList.add('gone'); setTimeout(() => s.remove(), 450); } }, 650);

/* ---------- service worker ---------- */
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('sw.js');
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        nw && nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            toast(L('নতুন সংস্করণ এসেছে — পেজ রিলোড করুন।', 'New version available — please reload.'));
          }
        });
      });
    } catch (e) { console.warn('SW registration failed', e); }
  });
}
