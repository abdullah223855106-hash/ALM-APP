// ALM-APP PDF/Image -> Word engine (v1.3.0)
// Mode 1 (Pro Local): layout-aware extraction with pdf.js + OCR fallback,
//   entirely in the browser. Mode 2 (AI): user's OWN Gemini API key(s),
//   stored only in localStorage on this device — never in code or logs.
import {L, esc, baseName, getPdfJs, getJSZip, getTesseract, parsePages,
        canvasToBlob, makeCanvas, loadImageFile, tick, sleep, hasBangla, errText, openPdfJs, fmtBytes} from './core.js?v=140';
import {encodePro} from './codecs.js?v=140';

/* ================= AI providers (device-only keys) =================
   Keys live ONLY in localStorage on this device — never in code or logs.
   Failover order: Gemini -> Groq -> OpenRouter -> Custom (user can disable). */
const AI_LS = 'alm-ai-providers';
export const AI_PROVIDERS = [
  {id: 'gemini', kind: 'gemini', name: 'Google Gemini',
   defaultModel: 'gemini-2.5-flash', keyUrl: 'https://aistudio.google.com/apikey',
   keySteps: {bn: 'aistudio.google.com/apikey → Google দিয়ে sign in → Get API key → Create API key → কপি করুন',
              en: 'aistudio.google.com/apikey → sign in with Google → Get API key → Create API key → copy'}},
  {id: 'groq', kind: 'openai', name: 'Groq',
   baseUrl: 'https://api.groq.com/openai/v1',
   // meta-llama/llama-4-scout was retired on Groq (Jul 2026); qwen3.8-27b is the
   // current multimodal model per Groq docs. Editable if it changes again.
   defaultModel: 'qwen/qwen3.8-27b', keyUrl: 'https://console.groq.com/keys',
   keySteps: {bn: 'console.groq.com/keys → sign in → Create API Key → কপি করুন',
              en: 'console.groq.com/keys → sign in → Create API Key → copy'}},
  {id: 'openrouter', kind: 'openai', name: 'OpenRouter',
   baseUrl: 'https://openrouter.ai/api/v1',
   defaultModel: 'qwen/qwen2.5-vl-32b-instruct:free', keyUrl: 'https://openrouter.ai/keys',
   keySteps: {bn: 'openrouter.ai/keys → sign in → Create Key → কপি করুন (ফ্রি মডেলের নামে :free থাকে)',
              en: 'openrouter.ai/keys → sign in → Create Key → copy (free models end with :free)'}},
  {id: 'custom', kind: 'openai', name: 'Custom (OpenAI-compatible)',
   baseUrl: '', defaultModel: '', keyUrl: '',
   keySteps: {bn: 'যেকোনো OpenAI-compatible ফ্রি API-এর base URL, মডেল ও key বসান (যেমন https://api.example.com/v1)',
              en: 'Enter base URL, model and keys for any OpenAI-compatible free API (e.g. https://api.example.com/v1)'}},
];
function loadAiConfig() {
  let cfg = {};
  try { cfg = JSON.parse(localStorage.getItem(AI_LS) || '{}') || {}; } catch { cfg = {}; }
  // migrate legacy single-provider Gemini storage
  if (!cfg.gemini) {
    try {
      const oldKeys = JSON.parse(localStorage.getItem('alm-gemini-keys') || '[]');
      const oldModel = localStorage.getItem('alm-gemini-model') || '';
      if (Array.isArray(oldKeys) && oldKeys.length)
        cfg.gemini = {keys: oldKeys, model: oldModel || undefined, enabled: true};
    } catch {}
  }
  return cfg;
}
export function getAiProviderConfig(id) {
  const meta = AI_PROVIDERS.find(p => p.id === id);
  const c = loadAiConfig()[id] || {};
  return {
    id, kind: meta.kind, name: meta.name,
    keys: Array.isArray(c.keys) ? c.keys.filter(k => typeof k === 'string' && k.trim()).slice(0, 5) : [],
    model: (c.model == null || c.model === '' ? (meta.defaultModel || 'auto') : String(c.model)).trim() || 'auto',
    baseUrl: (c.baseUrl || meta.baseUrl || '').trim().replace(/\/+$/, ''),
    enabled: c.enabled !== false,
  };
}
export function saveAiProviderConfig(id, {keys, model, baseUrl, enabled} = {}) {
  const cfg = loadAiConfig();
  const clean = [...new Set((keys || []).map(k => String(k).trim()).filter(Boolean))].slice(0, 5);
  cfg[id] = {keys: clean, model: String(model || '').trim(),
             baseUrl: String(baseUrl || '').trim(), enabled: enabled !== false};
  localStorage.setItem(AI_LS, JSON.stringify(cfg));
  return getAiProviderConfig(id);
}
export function getActiveAiProviders() {
  return AI_PROVIDERS.map(p => getAiProviderConfig(p.id))
    .filter(p => p.enabled && p.keys.length && (p.kind === 'gemini' || p.baseUrl));
}
export function countAiKeys() {
  return getActiveAiProviders().reduce((s, p) => s + p.keys.length, 0);
}
// Back-compat helpers
export const DEFAULT_MODEL = 'gemini-2.5-flash';
export function getGeminiKeys() { return getAiProviderConfig('gemini').keys; }
export function getGeminiModel() { return getAiProviderConfig('gemini').model; }

function aiHttpError(providerName, status) {
  if (status === 400) return L(`${providerName}: অনুরোধ গ্রহণ হয়নি (400) — মডেলের নাম ঠিক আছে কি না দেখুন।`, `${providerName}: request rejected (400) — check the model name.`);
  if (status === 401 || status === 403) return L(`${providerName}: API key ঠিক নয় বা অনুমতি নেই।`, `${providerName}: API key invalid or not permitted.`);
  if (status === 404) return L(`${providerName}: মডেল পাওয়া যায়নি — Settings-এ মডেলের নাম বদলান।`, `${providerName}: model not found — change the model name in Settings.`);
  if (status === 402) return L(`${providerName}: ফ্রি প্ল্যান চালু নেই / বিলিং লাগবে (402)।`, `${providerName}: free plan not active / billing required (402).`);
  if (status === 429) return L(`${providerName}: ফ্রি কোটা শেষ বা বেশি অনুরোধ (429)।`, `${providerName}: free quota exhausted or rate limited (429).`);
  return L(`${providerName}: সার্ভারে সমস্যা (${status})।`, `${providerName}: server error (${status}).`);
}
export async function checkProviderModels(id, key, baseUrl) {
  const meta = AI_PROVIDERS.find(p => p.id === id);
  try { return await checkProviderModelsInner(meta, id, key, baseUrl); }
  catch (e) {
    if (e instanceof TypeError || (typeof Event !== 'undefined' && e instanceof Event))
      throw new Error(L(`${meta.name}: ইন্টারনেট সংযোগ পাওয়া যায়নি — সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।`,
                        `${meta.name}: no internet connection — check and try again.`));
    throw new Error(errText(e));
  }
}
async function checkProviderModelsInner(meta, id, key, baseUrl) {
  if (meta.kind === 'gemini') {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models',
      {headers: {'x-goog-api-key': key}});
    if (!res.ok) throw new Error(aiHttpError(meta.name, res.status));
    const data = await res.json();
    return (data.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map(m => String(m.name || '').replace(/^models\//, '')).filter(Boolean);
  }
  const base = String(baseUrl || meta.baseUrl || '').replace(/\/+$/, '');
  if (!base) throw new Error(L('আগে base URL বসান।', 'Enter the base URL first.'));
  const res = await fetch(base + '/models', {headers: {'Authorization': 'Bearer ' + key}});
  if (!res.ok) throw new Error(aiHttpError(meta.name, res.status));
  const data = await res.json();
  return (data.data || []).map(m => m.id).filter(Boolean);
}
export async function checkGeminiModels(key) { return checkProviderModels('gemini', key); }

const AI_PROMPT = `You are a precise document transcription engine. Transcribe the attached document page image EXACTLY as written.
Rules:
- Preserve the original language exactly (Bangla stays Bangla, English stays English, mixed stays mixed). Never translate.
- Output ONLY structured Markdown. No commentary, no explanations, no code fences around the whole output.
- Use # for the main title, ## for section headings, ### for sub-headings.
- Use **bold** and *italic* where the original is bold/italic.
- Tables MUST be GitHub-flavoured Markdown tables with a header separator row. Keep every cell's text.
- Lists: use "- " for bullets and "1. " for numbered lists, preserving numbering.
- Keep paragraph breaks. Join lines that belong to the same paragraph.
- For figures/photos/diagrams that contain no text, write a short line: [ছবি: brief description]
- Do not invent, summarise, correct or omit any text. If a word is unreadable, write [অস্পষ্ট].`;

async function blobToBase64(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000)
    bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return btoa(bin);
}
async function callProviderOnce(prov, key, imageBlob, b64) {
  let res;
  if (prov.kind === 'gemini') {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(prov.model)}:generateContent`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', 'x-goog-api-key': key},
      body: JSON.stringify({
        contents: [{parts: [{text: AI_PROMPT},
          {inline_data: {mime_type: imageBlob.type || 'image/jpeg', data: b64}}]}],
        generationConfig: {temperature: 0.1, maxOutputTokens: 8192},
      }),
    });
    if (!res.ok) { const e = new Error(aiHttpError(prov.name, res.status)); e.status = res.status; e.retryAfter = res.headers?.get?.('retry-after'); throw e; }
    const data = await res.json().catch(() => null);
    return (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
  }
  res = await fetch(prov.baseUrl + '/chat/completions', {
    method: 'POST',
    headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key},
    body: JSON.stringify({
      model: prov.model, temperature: 0.1, max_tokens: 8192,
      messages: [{role: 'user', content: [
        {type: 'text', text: AI_PROMPT},
        {type: 'image_url', image_url: {url: `data:${imageBlob.type || 'image/jpeg'};base64,${b64}`}},
      ]}],
    }),
  });
  if (!res.ok) { const e = new Error(aiHttpError(prov.name, res.status)); e.status = res.status; e.retryAfter = res.headers?.get?.('retry-after'); throw e; }
  const data = await res.json().catch(() => null);
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) return content.map(c => c.text || '').join('').trim();
  return '';
}


/* ---- AI run health memory: bad providers/keys are not retried every page,
   identical warnings are shown once, models auto-discover on 404. ---- */
const aiRun = {badProviders: new Map(), badKeys: new Set(), warned: new Set(),
               discovered: new Map(), rateLimited: false, summary: []};
export function beginAiRun() {
  aiRun.badProviders.clear(); aiRun.badKeys.clear(); aiRun.warned.clear();
  aiRun.discovered.clear(); aiRun.rateLimited = false; aiRun.summary = [];
}
export function aiRunSummary() {
  return [...aiRun.badProviders.entries()].map(([id, reason]) => {
    const meta = AI_PROVIDERS.find(p => p.id === id);
    return {id, name: meta ? meta.name : id, reason};
  });
}
function aiWarn(onLog, key, msg) {
  if (aiRun.warned.has(key)) return;
  aiRun.warned.add(key);
  if (onLog) onLog(msg);
}
const VISION_RE = /(vl|vision|pixtral|llama-4|gemini|gpt-4o|claude|qwen[\d.]*-?vl|mistral-(small|medium|large)|ministral|internvl|glm-4v|kimi-vl|molmo)/i;
function pickVisionModel(prov, models) {
  // models: [{id, methods?, modalities?}]
  const bad = /(embed|tts|audio|image-gen|imagen|veo|live|robotics|computer-use|aqa|rerank|moderation|whisper|guard)/i;
  let list = models.filter(m => m.id && !bad.test(m.id));
  if (prov.kind === 'gemini') {
    list = list.filter(m => !m.methods || m.methods.includes('generateContent'));
    const score = id => {
      let s = 0;
      if (/flash/.test(id)) s += 100;
      if (/flash-lite/.test(id)) s -= 18;
      if (/preview|exp/.test(id)) s -= 12;
      if (/pro/.test(id)) s += 25;
      const v = id.match(/gemini-(\d+(?:\.\d+)?)/);
      if (v) s += parseFloat(v[1]) * 4;
      return s;
    };
    list.sort((a, b) => score(b.id) - score(a.id));
    return list.length ? list[0].id : '';
  }
  const score = m => {
    let s = 0;
    if (/:free$/.test(m.id)) s += 60;
    if (m.modalities && m.modalities.includes('image')) s += 80;
    if (VISION_RE.test(m.id)) s += 40;
    if (/qwen/.test(m.id)) s += 8;
    if (/gemini|flash/.test(m.id)) s += 10;
    return s;
  };
  list = list.filter(m => (m.modalities && m.modalities.includes('image')) || VISION_RE.test(m.id));
  list.sort((a, b) => score(b) - score(a));
  return list.length ? list[0].id : '';
}
async function fetchProviderModels(prov, key) {
  if (prov.kind === 'gemini') {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models',
      {headers: {'x-goog-api-key': key}});
    if (!res.ok) { const e = new Error(aiHttpError(prov.name, res.status)); e.status = res.status; throw e; }
    const data = await res.json();
    return (data.models || []).map(m => ({
      id: String(m.name || '').replace(/^models\//, ''),
      methods: m.supportedGenerationMethods || [],
    })).filter(m => m.id);
  }
  const res = await fetch(prov.baseUrl + '/models', {headers: {'Authorization': 'Bearer ' + key}});
  if (!res.ok) { const e = new Error(aiHttpError(prov.name, res.status)); e.status = res.status; throw e; }
  const data = await res.json();
  return (data.data || []).map(m => ({
    id: m.id,
    modalities: m.architecture?.input_modalities || m.input_modalities || null,
  })).filter(m => m.id);
}
/* Discover best vision model for this key, save it, log once in Bangla. */
async function discoverModel(prov, key, onLog) {
  if (aiRun.discovered.has(prov.id)) return aiRun.discovered.get(prov.id);
  const models = await fetchProviderModels(prov, key);
  const picked = pickVisionModel(prov, models);
  if (!picked) throw Object.assign(new Error(
    L(`${prov.name}: ছবি-বোঝা (vision) মডেল পাওয়া যায়নি।`, `${prov.name}: no vision model found.`)), {status: 404});
  aiRun.discovered.set(prov.id, picked);
  prov.model = picked;
  const cur = getAiProviderConfig(prov.id);
  saveAiProviderConfig(prov.id, {keys: cur.keys, model: picked, baseUrl: cur.baseUrl, enabled: cur.enabled});
  aiWarn(onLog, 'model-' + prov.id, L(
    `ℹ️ ${prov.name}: মডেল নিজে বেছে নেওয়া হয়েছে — ${picked} (Settings-এ সেভ হয়েছে)।`,
    `ℹ️ ${prov.name}: model auto-selected — ${picked} (saved in Settings).`));
  return picked;
}
const isModelError = e => e && (e.status === 404 ||
  (e.status === 400 && /model/i.test(errText(e))));

// One image -> Markdown with automatic failover + health memory:
// provider order -> each key -> next provider. Logs provider used (never keys).
export async function aiTranscribe(imageBlob, {cancelled, onLog, label = ''} = {}) {
  const providers = getActiveAiProviders();
  if (!providers.length)
    throw new Error(L('কোনো AI provider-এর key দেওয়া নেই।', 'No AI provider key provided.'));
  const b64 = await blobToBase64(imageBlob);
  const failures = [];
  for (const prov of providers) {
    if (aiRun.badProviders.has(prov.id)) continue;
    for (let ki = 0; ki < prov.keys.length; ki++) {
      const keyId = prov.id + ':' + ki;
      if (aiRun.badKeys.has(keyId)) continue;
      if (cancelled && cancelled()) throw new Error(L('বাতিল করা হয়েছে।', 'Cancelled.'));
      let retried429 = false, repairedModel = false;
      for (;;) {
        try {
          if (!prov.model || /^auto$/i.test(prov.model))
            await discoverModel(prov, prov.keys[ki], onLog);
          const markdown = await callProviderOnce(prov, prov.keys[ki], imageBlob, b64);
          if (!markdown) throw Object.assign(new Error(
            L(`${prov.name}: কোনো লেখা ফেরত আসেনি।`, `${prov.name}: returned no text.`)), {status: 502});
          if (onLog) onLog(L(`${label ? label + ' — ' : ''}AI সফল: ${prov.name} (${prov.model})`,
                             `${label ? label + ' — ' : ''}AI succeeded: ${prov.name} (${prov.model})`));
          if (aiRun.rateLimited) await sleep(700); // pace pages after any 429
          return {markdown, provider: prov.id, providerName: prov.name, model: prov.model, keyIndex: ki};
        } catch (e) {
          if (cancelled && cancelled()) throw e;
          const status = e && e.status;
          // Model not found -> auto-discover a working vision model, retry page.
          if (isModelError(e) && !repairedModel) {
            repairedModel = true;
            try {
              aiRun.discovered.delete(prov.id);
              await discoverModel(prov, prov.keys[ki], onLog);
              continue;
            } catch (de) {
              aiRun.badProviders.set(prov.id, errText(de));
              aiWarn(onLog, 'badprov-' + prov.id, L(
                `⚠ ${prov.name} এই রানে বাদ দেওয়া হলো: ${errText(de)}`,
                `⚠ ${prov.name} skipped for this run: ${errText(de)}`));
              failures.push(`${prov.name}: ${errText(de)}`);
              break;
            }
          }
          if (status === 402) {
            aiRun.badProviders.set(prov.id, L('ফ্রি প্ল্যান চালু নেই / বিলিং লাগবে (402)', 'free plan not active / billing required (402)'));
            aiWarn(onLog, '402-' + prov.id, L(
              `⚠ ${prov.name}: ফ্রি প্ল্যান চালু নেই (402) — ওই সাইটে ফ্রি প্ল্যান চালু করুন, নাহলে Settings-এ এই provider বন্ধ করে দিন। এই রানে আর চেষ্টা করা হবে না।`,
              `⚠ ${prov.name}: free plan not active (402) — activate the free plan there or disable this provider in Settings. Skipping it for this run.`));
            failures.push(`${prov.name}: 402`);
            break;
          }
          if (status === 401 || status === 403) {
            aiRun.badKeys.add(keyId);
            aiWarn(onLog, 'badkey-' + keyId, L(
              `⚠ ${prov.name}: একটি key ঠিক নয় — এই রানে সেটি বাদ।`,
              `⚠ ${prov.name}: one key is invalid — skipped for this run.`));
            failures.push(`${prov.name}: key invalid`);
            break;
          }
          if (status === 429 && !retried429) {
            retried429 = true;
            aiRun.rateLimited = true;
            const ra = parseFloat((e && e.retryAfter) || '');
            const wait = Math.min(25000, Math.max(1500, (isNaN(ra) ? 4 : ra) * 1000));
            aiWarn(onLog, '429wait-' + prov.id, L(
              `⏳ ${prov.name}: রেট লিমিট (429) — ${Math.round(wait / 1000)} সেকেন্ড অপেক্ষা করে আবার চেষ্টা হচ্ছে…`,
              `⏳ ${prov.name}: rate limited (429) — waiting ${Math.round(wait / 1000)}s and retrying…`));
            await sleep(wait);
            if (cancelled && cancelled()) throw new Error(L('বাতিল করা হয়েছে।', 'Cancelled.'));
            continue;
          }
          const isNet = e instanceof TypeError ||
            (typeof Event !== 'undefined' && e instanceof Event);
          const msg = isNet
            ? L(`${prov.name}: ইন্টারনেট সংযোগ পাওয়া যায়নি।`, `${prov.name}: no internet connection.`)
            : errText(e);
          failures.push(msg);
          aiWarn(onLog, 'fail-' + prov.id + '-' + (status || msg), `⚠ ${msg} ` + L(
            'পরের provider/key চেষ্টা হচ্ছে…', 'trying next provider/key…'));
          if (status === 429) aiRun.rateLimited = true;
          await sleep(600);
          break;
        }
      }
      if (aiRun.badProviders.has(prov.id)) break;
    }
  }
  const skipped = aiRunSummary().map(s => `${s.name}: ${s.reason}`).join(' | ');
  const err = new Error(L(
    `সব AI provider/key ব্যর্থ হয়েছে${skipped ? ' (' + skipped + ')' : ''} — লোকাল পদ্ধতিতে করা হচ্ছে।`,
    `All AI providers/keys failed${skipped ? ' (' + skipped + ')' : ''} — falling back to local extraction.`));
  err.code = 'AI_ALL_FAILED';
  throw err;
}
// Back-compat name
export const geminiTranscribe = aiTranscribe;

/* ================= Markdown -> blocks ================= */
// Block: {type:'h1'|'h2'|'h3'|'p'|'list'|'table'|'image', runs:[{text,bold,italic,size,color}],
//         align, ordered, items:[[runs]...], rows:[[[runs]...]...], image:{blob,w,h}, spaceBefore}
export function parseInline(text) {
  const runs = [];
  const re = /(\*\*[^*]+\*\*|__[^_]+__|(?<!\*)\*[^*\n]+\*(?!\*)|_[^_\n]+_|`[^`]+`)/g;
  let last = 0, m;
  const push = (t, bold, italic) => { if (t) runs.push({text: t, bold: !!bold, italic: !!italic}); };
  while ((m = re.exec(text))) {
    push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith('**') || tok.startsWith('__')) push(tok.slice(2, -2), true);
    else if (tok.startsWith('`')) push(tok.slice(1, -1));
    else push(tok.slice(1, -1), false, true);
    last = m.index + tok.length;
  }
  push(text.slice(last));
  return runs.length ? runs : [{text: ''}];
}
const plainRuns = t => [{text: t}];
export function markdownToBlocks(md) {
  const blocks = [];
  const lines = String(md || '').replace(/\r/g, '').split('\n');
  let i = 0, para = [];
  const flushPara = () => {
    if (para.length) {
      const text = para.join(' ').replace(/\s+/g, ' ').trim();
      if (text) blocks.push({type: 'p', runs: parseInline(text)});
      para = [];
    }
  };
  const isTableRow = s => /^\s*\|.*\|\s*$/.test(s);
  const splitRow = s => s.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
  while (i < lines.length) {
    const line = lines[i];
    const t = line.trim();
    if (/^```/.test(t)) { // code fence: keep as plain paragraphs
      flushPara(); i++;
      while (i < lines.length && !/^```/.test(lines[i].trim())) {
        if (lines[i].trim()) blocks.push({type: 'p', runs: plainRuns(lines[i].trim())});
        i++;
      }
      i++; continue;
    }
    if (isTableRow(line) && i + 1 < lines.length && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1]) && lines[i + 1].includes('-')) {
      flushPara();
      const rows = [splitRow(line).map(c => parseInline(c))];
      i += 2;
      while (i < lines.length && isTableRow(lines[i])) { rows.push(splitRow(lines[i]).map(c => parseInline(c))); i++; }
      const cols = Math.max(...rows.map(r => r.length));
      rows.forEach(r => { while (r.length < cols) r.push(plainRuns('')); });
      blocks.push({type: 'table', rows, header: true});
      continue;
    }
    const h = t.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      flushPara();
      const lvl = Math.min(3, h[1].length);
      blocks.push({type: 'h' + lvl, runs: parseInline(h[2].replace(/\*\*/g, ''))});
      i++; continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) { flushPara(); i++; continue; }
    const ul = t.match(/^[-*•]\s+(.*)$/);
    const ol = t.match(/^(\d+|[০-৯]+)[.)]\s+(.*)$/);
    if (ul || ol) {
      flushPara();
      const ordered = !!ol;
      const items = [];
      while (i < lines.length) {
        const lt = lines[i].trim();
        const m2 = ordered ? lt.match(/^(\d+|[০-৯]+)[.)]\s+(.*)$/) : lt.match(/^[-*•]\s+(.*)$/);
        if (!m2) break;
        items.push(parseInline(ordered ? m2[2] : m2[1]));
        i++;
      }
      blocks.push({type: 'list', ordered, items});
      continue;
    }
    if (/^>\s?/.test(t)) { para.push(t.replace(/^>\s?/, '')); i++; continue; }
    if (!t) { flushPara(); i++; continue; }
    para.push(t); i++;
  }
  flushPara();
  return blocks;
}
export function blocksToText(blocks) {
  return blocks.map(b => {
    if (b.type === 'table') return b.rows.map(r => r.map(c => c.map(x => x.text).join('')).join(' | ')).join('\n');
    if (b.type === 'list') return b.items.map(it => '• ' + it.map(x => x.text).join('')).join('\n');
    if (b.type === 'image') return '[ছবি]';
    return (b.runs || []).map(x => x.text).join('');
  }).join('\n');
}

/* ================= DOCX builder ================= */
const xe = esc;
function runXml(r, defSize) {
  const size = Math.round(Math.max(14, Math.min(72, (r.size || defSize || 11) * 2)));
  const bangla = hasBangla(r.text);
  return `<w:r><w:rPr>` +
    `<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Bornomala" w:eastAsia="Calibri"/>` +
    (r.bold ? '<w:b/><w:bCs/>' : '') + (r.italic ? '<w:i/><w:iCs/>' : '') +
    (r.color ? `<w:color w:val="${r.color}"/>` : '') +
    `<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>` +
    (bangla ? '<w:lang w:val="bn-BD" w:bidi="bn-BD"/>' : '') +
    `</w:rPr><w:t xml:space="preserve">${xe(r.text)}</w:t></w:r>`;
}
const runsXml = (runs, defSize) => (runs || []).map(r => runXml(r, defSize)).join('');
function paraXml(b, imgRels) {
  const jc = b.align && b.align !== 'left' ? `<w:jc w:val="${b.align === 'justify' ? 'both' : b.align}"/>` : '';
  const spacing = `<w:spacing w:after="120" w:line="300" w:lineRule="auto"${b.spaceBefore ? ` w:before="${b.spaceBefore}"` : ''}/>`;
  if (b.type === 'image') {
    const rel = imgRels.get(b.image);
    const cx = Math.round(b.image.w * 9525), cy = Math.round(b.image.h * 9525); // pt -> EMU
    return `<w:p><w:pPr><w:jc w:val="center"/>${spacing}</w:pPr><w:r><w:drawing>` +
      `<wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0">` +
      `<wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${rel.id}" name="Picture ${rel.id}"/>` +
      `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
      `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${rel.id}" name="image${rel.id}"/><pic:cNvPicPr/></pic:nvPicPr>` +
      `<pic:blipFill><a:blip r:embed="${rel.rid}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
      `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
      `</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  }
  if (b.type === 'list') {
    const numId = b.ordered ? 2 : 1;
    return b.items.map(it =>
      `<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="${numId}"/></w:numPr>${spacing}</w:pPr>${runsXml(it, b.size)}</w:p>`).join('');
  }
  if (b.type === 'table') {
    const cols = Math.max(...b.rows.map(r => r.length), 1);
    const gridW = Math.floor(9000 / cols);
    const borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
      .map(s => `<w:${s} w:val="single" w:sz="6" w:space="0" w:color="8AA8A0"/>`).join('');
    const rowsXml = b.rows.map((row, ri) =>
      `<w:tr>${row.map(cell =>
        `<w:tc><w:tcPr><w:tcW w:w="${gridW}" w:type="dxa"/>` +
        (ri === 0 && b.header ? '<w:shd w:val="clear" w:fill="D9F2EC"/>' : '') +
        `<w:tcMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tcMar></w:tcPr>` +
        `<w:p><w:pPr><w:spacing w:after="40" w:line="276" w:lineRule="auto"/></w:pPr>` +
        runsXml(ri === 0 && b.header ? cell.map(r => ({...r, bold: true})) : cell, b.size) +
        `</w:p></w:tc>`).join('')}</w:tr>`).join('');
    return `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${borders}</w:tblBorders>` +
      `<w:tblLook w:val="04A0"/></w:tblPr><w:tblGrid>${Array(cols).fill(`<w:gridCol w:w="${gridW}"/>`).join('')}</w:tblGrid>${rowsXml}</w:tbl>` +
      `<w:p><w:pPr><w:spacing w:after="60"/></w:pPr></w:p>`;
  }
  const style = b.type === 'h1' ? 'Heading1' : b.type === 'h2' ? 'Heading2' : b.type === 'h3' ? 'Heading3' : null;
  const defSize = b.size || (b.type === 'h1' ? 18 : b.type === 'h2' ? 15 : b.type === 'h3' ? 13 : 11);
  return `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${jc}${spacing}</w:pPr>${runsXml(b.runs, defSize)}</w:p>`;
}

// pages: [{blocks, pageW, pageH, margin}] in PDF points. Returns Blob.
export async function buildDocx(pages, {title = 'ALM-APP', pageBreaks = true} = {}) {
  const JSZip = await getJSZip();
  const zip = new JSZip();
  const imgRels = new Map(); let imgSeq = 0;
  const media = [];
  for (const pg of pages) for (const b of pg.blocks) {
    if (b.type === 'image' && b.image?.blob && !imgRels.has(b.image)) {
      imgSeq++;
      const ext = /png/i.test(b.image.blob.type) ? 'png' : 'jpg';
      const rel = {id: imgSeq, rid: 'rIdImg' + imgSeq, path: `word/media/image${imgSeq}.${ext}`};
      imgRels.set(b.image, rel);
      media.push({path: rel.path, blob: b.image.blob});
    }
  }
  const first = pages[0] || {};
  const pgW = Math.round((first.pageW || 595) * 20), pgH = Math.round((first.pageH || 842) * 20);
  const mar = Math.round(Math.max(36, Math.min(90, first.margin || 56)) * 20);
  let body = '';
  pages.forEach((pg, pi) => {
    if (pi > 0 && pageBreaks) body += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    body += pg.blocks.map(b => paraXml(b, imgRels)).join('');
    if (!pg.blocks.length) body += '<w:p/>';
  });
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ` +
    `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${body}` +
    `<w:sectPr><w:pgSz w:w="${pgW}" w:h="${pgH}"/><w:pgMar w:top="${mar}" w:right="${mar}" w:bottom="${mar}" w:left="${mar}" w:header="720" w:footer="720"/></w:sectPr>` +
    `</w:body></w:document>`;
  const headingStyle = (id, name, sz, color, before) =>
    `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>` +
    `<w:pPr><w:keepNext/><w:spacing w:before="${before}" w:after="120"/></w:pPr>` +
    `<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Bornomala"/><w:b/><w:bCs/>` +
    `<w:color w:val="${color}"/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr></w:style>`;
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
    `<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Bornomala" w:eastAsia="Calibri"/>` +
    `<w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US" w:bidi="bn-BD"/></w:rPr></w:rPrDefault></w:docDefaults>` +
    `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/>` +
    `<w:pPr><w:spacing w:after="120" w:line="300" w:lineRule="auto"/></w:pPr>` +
    `<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Bornomala"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:style>` +
    headingStyle('Heading1', 'heading 1', 36, '063B3A', 280) +
    headingStyle('Heading2', 'heading 2', 30, '0B6B57', 240) +
    headingStyle('Heading3', 'heading 3', 26, '0B6B57', 200) +
    `<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/>` +
    `<w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:style></w:styles>`;
  const lvl = (fmt, txt) => `<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${txt}"/>` +
    `<w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr>` +
    `<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Bornomala"/></w:rPr></w:lvl>`;
  const numberingXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
    `<w:abstractNum w:abstractNumId="0">${lvl('bullet', '•')}</w:abstractNum>` +
    `<w:abstractNum w:abstractNumId="1">${lvl('decimal', '%1.')}</w:abstractNum>` +
    `<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>` +
    `<w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num></w:numbering>`;
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/>` +
    `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
    `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>` +
    `<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>` +
    `<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>` +
    `<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
    `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>` +
    `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`;
  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `<Relationship Id="rIdNumbering" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>` +
    [...imgRels.values()].map(r =>
      `<Relationship Id="${r.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${r.path.replace('word/', '')}"/>`).join('') +
    `</Relationships>`;
  const now = new Date().toISOString();
  const coreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ` +
    `xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ` +
    `xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` +
    `<dc:title>${xe(title)}</dc:title><dc:creator>Abdullah Al Muafy</dc:creator>` +
    `<cp:lastModifiedBy>Abdullah Al Muafy</cp:lastModifiedBy>` +
    `<dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created>` +
    `<dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`;
  const appXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">` +
    `<Application>ALM-APP</Application><Company>Abdullah Al Muafy</Company></Properties>`;
  zip.file('[Content_Types].xml', contentTypes);
  zip.file('_rels/.rels', rels);
  zip.file('word/document.xml', documentXml);
  zip.file('word/styles.xml', stylesXml);
  zip.file('word/numbering.xml', numberingXml);
  zip.file('word/_rels/document.xml.rels', docRels);
  zip.file('docProps/core.xml', coreXml);
  zip.file('docProps/app.xml', appXml);
  for (const m of media) zip.file(m.path, m.blob);
  return zip.generateAsync({type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    compression: 'DEFLATE', compressionOptions: {level: 6}});
}
export function docxStats(pages) {
  const s = {paragraphs: 0, headings: 0, tables: 0, images: 0, lists: 0};
  for (const pg of pages) for (const b of pg.blocks) {
    if (b.type === 'table') s.tables++;
    else if (b.type === 'image') s.images++;
    else if (b.type === 'list') { s.lists++; s.paragraphs += b.items.length; }
    else if (b.type.startsWith('h')) { s.headings++; s.paragraphs++; }
    else s.paragraphs++;
  }
  return s;
}

/* ================= layout-aware local extraction ================= */
const median = arr => arr.length ? [...arr].sort((a, b) => a - b)[Math.floor(arr.length / 2)] : 11;
const fontFlags = name => ({
  bold: /bold|black|heavy|semibold|demi/i.test(name || ''),
  italic: /italic|oblique/i.test(name || ''),
});
function itemsToRichLines(items, styles) {
  const norm = [];
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    const size = Math.hypot(it.transform[2], it.transform[3]) || it.height || 11;
    const fam = (styles && styles[it.fontName]?.fontFamily) || '';
    const flags = fontFlags(it.fontName + ' ' + fam);
    norm.push({str: it.str, x: it.transform[4], y: it.transform[5],
               w: it.width || 0, size, ...flags});
  }
  norm.sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const it of norm) {
    let line = lines.find(l => Math.abs(l.y - it.y) <= Math.max(2, it.size * 0.55));
    if (!line) { line = {y: it.y, items: [], size: it.size}; lines.push(line); }
    line.items.push(it); line.size = Math.max(line.size, it.size);
  }
  lines.sort((a, b) => b.y - a.y);
  return lines.map(l => {
    l.items.sort((a, b) => a.x - b.x);
    const runs = [];
    l.items.forEach((it, idx) => {
      let text = it.str;
      if (idx > 0) {
        const prev = l.items[idx - 1];
        const gap = it.x - (prev.x + prev.w);
        if (gap > it.size * 0.22 && !runs.length || (gap > it.size * 0.22 && !/ $/.test(runs[runs.length - 1]?.text || '') && !/^ /.test(text)))
          text = ' ' + text;
        if (gap > Math.max(28, it.size * 2.6)) text = '   ' + text.trimStart();
      }
      const last = runs[runs.length - 1];
      if (last && last.bold === it.bold && last.italic === it.italic &&
          Math.abs((last.size || 0) - it.size) < 0.6) last.text += text;
      else runs.push({text, bold: it.bold, italic: it.italic, size: it.size});
    });
    runs.forEach(r => { r.text = r.text.replace(/[ \t]+/g, m => m.length >= 3 ? '   ' : ' '); });
    const text = runs.map(r => r.text).join('').trim();
    return {y: l.y, size: l.size, runs, text,
            x0: Math.min(...l.items.map(i => i.x)),
            x1: Math.max(...l.items.map(i => i.x + i.w)),
            bold: l.items.every(i => i.bold)};
  }).filter(l => l.text);
}

// --- operator-list geometry: ruled lines (tables) + image placements ---
function matMul(m, n) { // apply n then m
  return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
          m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
          m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
}
const matPt = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
async function pageGeometry(pdfjs, page) {
  const segs = [], images = [];
  try {
    const ops = await page.getOperatorList();
    const OPS = pdfjs.OPS;
    let ctm = [1, 0, 0, 1, 0, 0]; const stack = [];
    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i], args = ops.argsArray[i];
      if (fn === OPS.save) stack.push([...ctm]);
      else if (fn === OPS.restore) ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
      else if (fn === OPS.transform) ctm = matMul(ctm, args);
      else if (fn === OPS.constructPath) {
        const pathOps = args[0] || [], coords = args[1] || [];
        let ci = 0, cur = null, start = null;
        for (const po of pathOps) {
          if (po === OPS.moveTo) { cur = matPt(ctm, coords[ci], coords[ci + 1]); ci += 2; start = cur; }
          else if (po === OPS.lineTo) {
            const nxt = matPt(ctm, coords[ci], coords[ci + 1]); ci += 2;
            if (cur) segs.push({x0: cur[0], y0: cur[1], x1: nxt[0], y1: nxt[1]});
            cur = nxt;
          } else if (po === OPS.curveTo) { ci += 6; cur = matPt(ctm, coords[ci - 2], coords[ci - 1]); }
          else if (po === OPS.curveTo2 || po === OPS.curveTo3) { ci += 4; cur = matPt(ctm, coords[ci - 2], coords[ci - 1]); }
          else if (po === OPS.closePath) {
            if (cur && start) segs.push({x0: cur[0], y0: cur[1], x1: start[0], y1: start[1]});
            cur = start;
          } else if (po === OPS.rectangle) {
            const [x, y, w, h] = [coords[ci], coords[ci + 1], coords[ci + 2], coords[ci + 3]]; ci += 4;
            const p1 = matPt(ctm, x, y), p2 = matPt(ctm, x + w, y + h);
            const rx0 = Math.min(p1[0], p2[0]), rx1 = Math.max(p1[0], p2[0]);
            const ry0 = Math.min(p1[1], p2[1]), ry1 = Math.max(p1[1], p2[1]);
            segs.push({x0: rx0, y0: ry0, x1: rx1, y1: ry0}, {x0: rx0, y0: ry1, x1: rx1, y1: ry1},
                      {x0: rx0, y0: ry0, x1: rx0, y1: ry1}, {x0: rx1, y0: ry0, x1: rx1, y1: ry1});
          }
        }
      } else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject ||
                 fn === OPS.paintImageXObjectRepeat) {
        const pts = [matPt(ctm, 0, 0), matPt(ctm, 1, 0), matPt(ctm, 0, 1), matPt(ctm, 1, 1)];
        const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
        const box = {x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys)};
        if (box.x1 - box.x0 > 24 && box.y1 - box.y0 > 24) images.push(box);
      }
    }
  } catch (e) { /* geometry is best-effort */ }
  return {segs, images};
}
function clusterVals(vals, tol = 3) {
  const out = [];
  for (const v of [...vals].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.v - v) <= tol) { last.v = (last.v * last.n + v) / (last.n + 1); last.n++; }
    else out.push({v, n: 1});
  }
  return out;
}
// Detect one ruled table; returns {rows:[[[runs]]], y, usedLines:Set} or null
function detectTable(segs, lines) {
  const hSegs = segs.filter(s => Math.abs(s.y0 - s.y1) < 1.5 && Math.abs(s.x1 - s.x0) > 40);
  const vSegs = segs.filter(s => Math.abs(s.x0 - s.x1) < 1.5 && Math.abs(s.y1 - s.y0) > 14);
  if (hSegs.length < 2 || vSegs.length < 2) return null;
  const ys = clusterVals(hSegs.map(s => s.y0)).map(c => c.v).sort((a, b) => b - a);
  const xs = clusterVals(vSegs.map(s => s.x0)).map(c => c.v).sort((a, b) => a - b);
  if (ys.length < 2 || xs.length < 2) return null;
  // grid must overlap: horizontal lines span the x range, vertical span y range
  const xSpan = [xs[0], xs[xs.length - 1]], ySpan = [ys[ys.length - 1], ys[0]];
  const hOk = hSegs.filter(s => Math.min(s.x0, s.x1) <= xSpan[0] + 4 && Math.max(s.x0, s.x1) >= xSpan[1] - 4).length;
  const vOk = vSegs.filter(s => Math.min(s.y0, s.y1) <= ySpan[0] + 4 && Math.max(s.y0, s.y1) >= ySpan[1] - 4).length;
  if (hOk < 2 || vOk < 2) return null;
  const used = new Set();
  const rows = [];
  for (let r = 0; r < ys.length - 1; r++) {
    const row = [];
    for (let c = 0; c < xs.length - 1; c++) {
      const cellLines = lines.filter(l => {
        const cy = l.y + l.size * 0.35, cx = (l.x0 + l.x1) / 2;
        return cy < ys[r] + 2 && cy > ys[r + 1] - 2 && cx >= xs[c] - 2 && cx <= xs[c + 1] + 2;
      });
      cellLines.forEach(l => used.add(l));
      row.push(cellLines.length
        ? cellLines.flatMap((l, li) => li ? [{text: ' '}, ...l.runs] : l.runs)
        : plainRuns(''));
    }
    rows.push(row);
  }
  const filled = rows.flat().filter(cell => cell.map(r => r.text).join('').trim()).length;
  if (!used.size || filled < 2) return null;
  return {rows, y: ys[0], used, header: true};
}

function linesToBlocks(lines, pageW, bodySize) {
  const blocks = [];
  const leftMargin = Math.min(...lines.map(l => l.x0), pageW * 0.2);
  const rightEdge = Math.max(...lines.map(l => l.x1), pageW * 0.8);
  const alignOf = l => {
    const lg = l.x0 - leftMargin, rg = rightEdge - l.x1;
    if (lg > 36 && rg > 36 && Math.abs(lg - rg) < 28) return 'center';
    if (lg > 60 && rg < 18) return 'right';
    return 'left';
  };
  let cur = null;
  const flush = () => { if (cur) { blocks.push(cur); cur = null; } };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const listM = l.text.match(/^([•·▪◦*\-–]|\d+[.)]|[০-৯]+[.)])\s+(.*)$/);
    const ratio = l.size / bodySize;
    const isHeading = ratio >= 1.32 || (l.bold && ratio >= 1.14 && l.text.length < 110);
    if (isHeading && !listM) {
      flush();
      const lvl = ratio >= 1.7 ? 1 : ratio >= 1.42 ? 2 : 3;
      blocks.push({type: 'h' + lvl, runs: l.runs.map(r => ({...r, bold: true})),
                   align: alignOf(l), size: Math.round(l.size), y: l.y});
      continue;
    }
    if (listM) {
      flush();
      const ordered = /\d|[০-৯]/.test(listM[1]);
      const items = [];
      let j = i;
      while (j < lines.length) {
        const m2 = lines[j].text.match(/^([•·▪◦*\-–]|\d+[.)]|[০-৯]+[.)])\s+(.*)$/);
        if (!m2 || (/\d|[০-৯]/.test(m2[1])) !== ordered) break;
        // strip marker from runs
        const runs = lines[j].runs.map(r => ({...r}));
        let strip = lines[j].text.length - m2[2].length;
        while (strip > 0 && runs.length) {
          if (runs[0].text.length <= strip) { strip -= runs[0].text.length; runs.shift(); }
          else { runs[0].text = runs[0].text.slice(strip); strip = 0; }
        }
        items.push(runs.length ? runs : plainRuns(m2[2]));
        j++;
      }
      blocks.push({type: 'list', ordered, items, size: Math.round(bodySize), y: l.y});
      i = j - 1;
      continue;
    }
    const prev = lines[i - 1];
    const gap = prev ? prev.y - l.y : 999;
    const newPara = !cur || gap > bodySize * 1.9 ||
      (l.x0 > leftMargin + 18 && gap > bodySize * 1.35);
    if (newPara) {
      flush();
      cur = {type: 'p', runs: [...l.runs], align: alignOf(l),
             size: Math.round(Math.max(9, Math.min(14, l.size))), y: l.y};
    } else {
      const lastRun = cur.runs[cur.runs.length - 1];
      if (lastRun && !/[\s\-]$/.test(lastRun.text) && !/^\s/.test(l.runs[0]?.text || ''))
        cur.runs.push({text: ' '});
      cur.runs.push(...l.runs);
    }
  }
  flush();
  // justify long full-width paragraphs
  for (const b of blocks)
    if (b.type === 'p' && b.align === 'left' &&
        b.runs.map(r => r.text).join('').length > 220) b.align = 'justify';
  return blocks;
}

async function renderPageCanvas(page, dpi) {
  const base = page.getViewport({scale: 1});
  let scale = dpi / 72;
  if (dpi <= 120 && base.width * scale > 1400) scale = 1400 / base.width; // AI token saver
  const vp = page.getViewport({scale});
  const canvas = makeCanvas(vp.width, vp.height);
  const g = canvas.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({canvasContext: g, viewport: vp, background: '#ffffff'}).promise;
  return {canvas, pageW: base.width, pageH: base.height, scale};
}
// Render trying lower DPIs before giving up (phone memory / worker hiccups).
async function renderWithFallback(page, dpis, onLog, label = '') {
  let lastErr = null;
  for (const dpi of dpis) {
    try { return await renderPageCanvas(page, dpi); }
    catch (e) {
      lastErr = e;
      if (onLog && dpi !== dpis[dpis.length - 1])
        onLog(L(`${label ? label + ': ' : ''}পৃষ্ঠা রেন্ডার হয়নি (${errText(e)}) — কম DPI-তে আবার চেষ্টা হচ্ছে…`,
                `${label ? label + ': ' : ''}page render failed (${errText(e)}) — retrying at lower DPI…`));
      await sleep(300);
    }
  }
  const err = new Error(L(`পৃষ্ঠাটি রেন্ডার করা যায়নি (${errText(lastErr)})।`,
                          `Could not render this page (${errText(lastErr)}).`));
  err.code = 'RENDER_FAILED'; err.cause = lastErr;
  throw err;
}
async function canvasJpeg(canvas, q = 0.88) {
  try { const {blob} = await encodePro(canvas, 'jpg', q, {effort: 1}); return blob; }
  catch { return canvasToBlob(canvas, 'image/jpeg', q); }
}
async function cropImageBlob(page, box, pageH, dpi = 200) {
  const {canvas, scale} = await renderPageCanvas(page, dpi);
  const x = Math.max(0, box.x0 * scale), y = Math.max(0, (pageH - box.y1) * scale);
  const w = Math.min(canvas.width - x, (box.x1 - box.x0) * scale);
  const h = Math.min(canvas.height - y, (box.y1 - box.y0) * scale);
  if (w < 8 || h < 8) return null;
  const out = makeCanvas(w, h);
  out.getContext('2d').drawImage(canvas, x, y, w, h, 0, 0, w, h);
  canvas.width = canvas.height = 0;
  return canvasJpeg(out, 0.9);
}

/* OCR blocks from a canvas (Tesseract ben+eng) */
export async function ocrCanvasBlocks(canvas, {lang = 'eng+ben', onProgress} = {}) {
  let data;
  try {
    const Tesseract = await getTesseract();
    ({data} = await Tesseract.recognize(canvas, lang, {
      logger: m => { if (onProgress && typeof m.progress === 'number') onProgress(m.progress, m.status); },
    }));
  } catch (e) {
    // Tesseract worker failures can reject with a raw Event on phones
    const err = new Error(L(`OCR চলেনি (${errText(e)}) — প্রথমবার OCR-এ ইন্টারনেট লাগে, সংযোগ পরীক্ষা করুন।`,
                            `OCR failed (${errText(e)}) — first OCR use needs internet; check your connection.`));
    err.code = 'OCR_FAILED'; err.cause = e;
    throw err;
  }
  const ocrLines = (data.lines || []).filter(l => l.text && l.text.trim());
  if (ocrLines.length >= 2) {
    const heights = ocrLines.map(l => (l.bbox.y1 - l.bbox.y0) || 12);
    const med = median(heights);
    const blocks = [];
    let para = [];
    const flush = () => {
      if (para.length) {
        blocks.push({type: 'p', runs: plainRuns(para.join(' ').replace(/\s+/g, ' ').trim())});
        para = [];
      }
    };
    ocrLines.forEach((l, idx) => {
      const text = l.text.trim();
      const hgt = heights[idx];
      const listM = text.match(/^([•·▪◦*\-–]|\d+[.)]|[০-৯]+[.)])\s+(.*)$/);
      if (hgt >= med * 1.45 && text.length < 110) {
        flush();
        blocks.push({type: hgt >= med * 1.9 ? 'h1' : 'h2', runs: [{text, bold: true}]});
      } else if (listM) {
        flush();
        blocks.push({type: 'list', ordered: /\d|[০-৯]/.test(listM[1]),
                     items: [plainRuns(listM[2])]});
      } else {
        const prev = ocrLines[idx - 1];
        if (prev && (l.bbox.y0 - prev.bbox.y1) > med * 1.1) flush();
        para.push(text);
      }
    });
    flush();
    // merge consecutive single-item lists
    const merged = [];
    for (const b of blocks) {
      const last = merged[merged.length - 1];
      if (b.type === 'list' && last?.type === 'list' && last.ordered === b.ordered) last.items.push(...b.items);
      else merged.push(b);
    }
    return merged;
  }
  return String(data.text || '').split(/\n\s*\n/)
    .map(t => t.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean)
    .map(t => ({type: 'p', runs: plainRuns(t)}));
}

/* Local extraction of one PDF page -> blocks */
export async function extractPdfPageBlocks(pdfjs, page, {includeImages = true, forceOcr = false, onOcrProgress, onLog, label = ''} = {}) {
  const vp = page.getViewport({scale: 1});
  const pageW = vp.width, pageH = vp.height;
  const tc = await page.getTextContent();
  const lines = itemsToRichLines(tc.items, tc.styles);
  const chars = lines.reduce((s, l) => s + l.text.length, 0);
  const geo = await pageGeometry(pdfjs, page);
  const stats = {ocr: false, tables: 0, images: 0};
  if (forceOcr || chars < 24) {
    let blocks = [];
    try {
      const {canvas} = await renderWithFallback(page, [300, 200, 150], onLog, label);
      try { blocks = await ocrCanvasBlocks(canvas, {onProgress: onOcrProgress}); }
      finally { canvas.width = canvas.height = 0; }
      stats.ocr = true;
    } catch (e) {
      // One bad page must not kill the whole conversion.
      stats.ocrFailed = true;
      if (onLog) onLog(L(`${label ? label + ': ' : ''}${errText(e)} এই পৃষ্ঠায় বিকল্প পদ্ধতি ব্যবহার হচ্ছে।`,
                         `${label ? label + ': ' : ''}${errText(e)} Using a fallback for this page.`));
      if (lines.length) {
        blocks = linesToBlocks(lines, pageW, median(lines.map(l => l.size)) || 11);
      } else {
        blocks = [{type: 'p', runs: plainRuns(L(
          '[এই পৃষ্ঠাটি স্ক্যান করা — OCR চলেনি বলে লেখা তোলা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন, অথবা AI মোড ব্যবহার করুন।]',
          '[This page is a scan — OCR failed, so no text could be read. Check your internet and retry, or use AI mode.]'))}];
      }
    }
    return {blocks, pageW, pageH, margin: 56, stats};
  }
  const bodySize = median(lines.map(l => l.size)) || 11;
  // tables first: pull table lines out of the flow
  const table = detectTable(geo.segs, lines);
  const flowLines = table ? lines.filter(l => !table.used.has(l)) : lines;
  // column detection: two x-clusters with a clear gutter
  let ordered = flowLines;
  const mid = pageW / 2;
  const leftCol = flowLines.filter(l => l.x1 < mid + 6 && l.x0 < mid - 30);
  const rightCol = flowLines.filter(l => l.x0 > mid - 6);
  const spanning = flowLines.filter(l => !leftCol.includes(l) && !rightCol.includes(l));
  if (leftCol.length >= 5 && rightCol.length >= 5 && spanning.length <= 3) {
    ordered = [...spanning.filter(l => l.y > Math.max(...leftCol.map(x => x.y))),
               ...leftCol, ...rightCol,
               ...spanning.filter(l => l.y <= Math.max(...leftCol.map(x => x.y)))];
  }
  let blocks = linesToBlocks(ordered, pageW, bodySize);
  const positioned = blocks.map(b => ({b, y: b.y ?? 0}));
  if (table) {
    stats.tables = 1;
    positioned.push({b: {type: 'table', rows: table.rows, header: true,
                         size: Math.round(Math.max(9, Math.min(12, bodySize)))}, y: table.y});
  }
  if (includeImages) {
    for (const box of geo.images.slice(0, 12)) {
      const cover = ((box.x1 - box.x0) * (box.y1 - box.y0)) / (pageW * pageH);
      if (cover > 0.88) continue; // full-page scan background; text already extracted
      try {
        const blob = await cropImageBlob(page, box, pageH);
        if (!blob) continue;
        const maxW = pageW - 100;
        const w = Math.min(box.x1 - box.x0, maxW);
        const h = w * (box.y1 - box.y0) / Math.max(1, box.x1 - box.x0);
        positioned.push({b: {type: 'image', image: {blob, w, h}}, y: box.y1});
        stats.images++;
      } catch (e) { /* image extraction is best-effort */ }
    }
  }
  positioned.sort((a, b) => b.y - a.y);
  blocks = positioned.map(p => p.b);
  const margin = lines.length
    ? Math.max(36, Math.min(90, Math.min(...lines.map(l => l.x0))))
    : 56;
  return {blocks, pageW, pageH, margin, stats};
}

/* ================= orchestration: PDF -> Word ================= */
const cancelCheck = ctx => { if (ctx?.cancelled?.()) throw new Error(L('বাতিল করা হয়েছে।', 'Cancelled.')); };
async function runPool(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  const runners = Array.from({length: Math.min(limit, items.length)}, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await worker(items[i], i);
    }
  });
  await Promise.all(runners);
  return results;
}

export async function convertPdfToWord(ctx, file, opts = {}) {
  const {mode = 'local', pageRange = '', pageBreaks = true, includeImages = true} = opts;
  const modeName = mode === 'ai' ? 'AI' : mode === 'ocr' ? 'OCR' : 'Pro Local';
  ctx?.log?.(L(`শুরু: PDF → Word · মোড ${modeName} · ফাইল ${file.name} (${fmtBytes(file.size)})`,
               `Start: PDF → Word · mode ${modeName} · file ${file.name} (${fmtBytes(file.size)})`));
  const {pdfjs, doc} = await openPdfJs(file, {onLog: m => ctx?.log?.(m)});
  const total = doc.numPages;
  ctx?.log?.(L(`PDF খুলেছে: মোট ${total} পৃষ্ঠা।`, `PDF opened: ${total} page(s).`));
  const indices = parsePages(pageRange, total);
  if (mode === 'ai' && !getActiveAiProviders().length) {
    const err = new Error(L('AI মোডের জন্য আগে Settings-এ যেকোনো একটি AI key বসান (Gemini/Groq/OpenRouter)।', 'Add at least one AI key in Settings first for AI mode (Gemini/Groq/OpenRouter).'));
    err.code = 'NO_KEY';
    throw err;
  }
  if (mode === 'ai') beginAiRun();
  const pages = new Array(indices.length);
  const report = {pages: indices.length, totalPages: total, ocrPages: [], aiPages: 0,
                  fallbackPages: [], tables: 0, images: 0, aiProviders: {}, mode,
                  diag: L(`মোড ${modeName} · মোট ${total} পৃষ্ঠা, রূপান্তর ${indices.length} পৃষ্ঠা`,
                          `Mode ${modeName} · ${total} page(s) total, converting ${indices.length}`)};
  let done = 0;
  const progress = label => ctx?.progress?.(Math.round(done / indices.length * 92), label);
  const doPage = async (pageIdx, slot) => {
    cancelCheck(ctx);
    const page = await doc.getPage(pageIdx + 1);
    const label = L(`পৃষ্ঠা ${pageIdx + 1}/${total}`, `Page ${pageIdx + 1}/${total}`);
    try {
      if (mode === 'ai') {
        try {
          const {canvas, pageW, pageH} = await renderWithFallback(page, [120, 100, 84], m => ctx?.log?.(m), label);
          let blob;
          try { blob = await canvasJpeg(canvas, 0.82); }
          finally { canvas.width = canvas.height = 0; }
          const {markdown, providerName} = await aiTranscribe(blob, {
            cancelled: ctx?.cancelled, onLog: m => ctx?.log?.(m), label,
          });
          report.aiProviders[providerName] = (report.aiProviders[providerName] || 0) + 1;
          const blocks = markdownToBlocks(markdown);
          if (!blocks.length) throw new Error('empty-ai');
          pages[slot] = {blocks, pageW, pageH, margin: 56};
          report.aiPages++;
          return;
        } catch (e) {
          if (ctx?.cancelled?.()) throw e;
          report.fallbackPages.push(pageIdx + 1);
          ctx?.log?.(L(`পৃষ্ঠা ${pageIdx + 1}: AI দিয়ে হয়নি (${errText(e)}) — লোকাল পদ্ধতিতে করা হচ্ছে।`,
                        `Page ${pageIdx + 1}: AI failed (${errText(e)}) — using local extraction.`));
          // fall through to local
        }
      }
      const r = await extractPdfPageBlocks(pdfjs, page, {
        includeImages, forceOcr: mode === 'ocr', onLog: m => ctx?.log?.(m), label,
        onOcrProgress: (p, st) => ctx?.progress?.(
          Math.round((done + p) / indices.length * 92), `${label} OCR ${st || ''}`),
      });
      pages[slot] = {blocks: r.blocks, pageW: r.pageW, pageH: r.pageH, margin: r.margin};
      if (r.stats.ocr) report.ocrPages.push(pageIdx + 1);
      if (r.stats.ocrFailed && !report.fallbackPages.includes(pageIdx + 1))
        report.fallbackPages.push(pageIdx + 1);
      report.tables += r.stats.tables;
      report.images += r.stats.images;
    } catch (e) {
      if (ctx?.cancelled?.()) throw e;
      // A single bad page becomes a note page; the rest still converts.
      report.fallbackPages.push(pageIdx + 1);
      ctx?.log?.(L(`পৃষ্ঠা ${pageIdx + 1} করা যায়নি (${errText(e)}) — বাকি পৃষ্ঠাগুলো চলছে।`,
                    `Page ${pageIdx + 1} failed (${errText(e)}) — continuing with the rest.`));
      const vp = page.getViewport({scale: 1});
      pages[slot] = {blocks: [{type: 'p', runs: plainRuns(L(
        `[পৃষ্ঠা ${pageIdx + 1} রূপান্তর করা যায়নি: ${errText(e)}]`,
        `[Page ${pageIdx + 1} could not be converted: ${errText(e)}]`))}],
        pageW: vp.width, pageH: vp.height, margin: 56};
    } finally {
      done++; progress(label);
      if (page.cleanup) page.cleanup();
      await tick();
    }
  };
  if (mode === 'ai') await runPool(indices, 1, doPage);
  else for (let s = 0; s < indices.length; s++) await doPage(indices[s], s);
  if (mode === 'ai') {
    report.aiSkipped = aiRunSummary();
    const byProv = Object.entries(report.aiProviders).map(([n, c]) => `${n} ${c}`).join(', ');
    ctx?.log?.(L(`ℹ️ AI সারসংক্ষেপ: ${report.aiPages} পৃষ্ঠা AI দিয়ে${byProv ? ' (' + byProv + ')' : ''}` +
      (report.aiSkipped.length ? ` · বাদ: ${report.aiSkipped.map(s => s.name + ' — ' + s.reason).join('; ')}` : ''),
      `ℹ️ AI summary: ${report.aiPages} page(s) via AI${byProv ? ' (' + byProv + ')' : ''}` +
      (report.aiSkipped.length ? ` · skipped: ${report.aiSkipped.map(s => s.name + ' — ' + s.reason).join('; ')}` : '')));
  }
  ctx?.progress?.(96, L('Word ফাইল তৈরি হচ্ছে…', 'Building Word file…'));
  const blob = await buildDocx(pages, {title: baseName(file.name), pageBreaks});
  const stats = docxStats(pages);
  report.tables = Math.max(report.tables, stats.tables);
  report.images = Math.max(report.images, stats.images);
  return {blob, report, stats, previewText: pages.map(p => blocksToText(p.blocks)).join('\n\n')};
}

/* ================= orchestration: Images -> Word ================= */
export async function convertImagesToWord(ctx, files, opts = {}) {
  const {mode = 'local', pageBreaks = true, embedOriginal = false} = opts;
  if (mode === 'ai' && !getActiveAiProviders().length) {
    const err = new Error(L('AI মোডের জন্য আগে Settings-এ যেকোনো একটি AI key বসান (Gemini/Groq/OpenRouter)।', 'Add at least one AI key in Settings first for AI mode (Gemini/Groq/OpenRouter).'));
    err.code = 'NO_KEY';
    throw err;
  }
  const modeName = mode === 'ai' ? 'AI' : 'Pro Local (OCR)';
  ctx?.log?.(L(`শুরু: ছবি → Word · মোড ${modeName} · ${files.length}টি ছবি`,
               `Start: Image → Word · mode ${modeName} · ${files.length} image(s)`));
  if (mode === 'ai') beginAiRun();
  const pages = new Array(files.length);
  const report = {pages: files.length, ocrPages: [], aiPages: 0, fallbackPages: [], tables: 0, images: 0, aiProviders: {}, mode,
                  diag: L(`মোড ${modeName} · ${files.length}টি ছবি`, `Mode ${modeName} · ${files.length} image(s)`)};
  let done = 0;
  const doImage = async (file, slot) => {
    cancelCheck(ctx);
    const label = `${file.name} (${slot + 1}/${files.length})`;
    let source, width, height;
    try { ({source, width, height} = await loadImageFile(file)); }
    catch (e) {
      report.fallbackPages.push(slot + 1);
      ctx?.log?.(L(`ছবি ${slot + 1} (${file.name}): ${errText(e)}`,
                    `Image ${slot + 1} (${file.name}): ${errText(e)}`));
      pages[slot] = {blocks: [{type: 'p', runs: plainRuns(L(
        `[${file.name} ছবিটি পড়া যায়নি: ${errText(e)}]`,
        `[Could not read image ${file.name}: ${errText(e)}]`))}],
        pageW: 595, pageH: 842, margin: 50};
      done++; ctx?.progress?.(Math.round(done / files.length * 92), label);
      return;
    }
    // A4-ish page, image aspect preserved for embed sizing
    const pageW = 595, pageH = 842;
    const blocks = [];
    const embedBlock = async () => {
      const maxW = pageW - 100;
      const scale = Math.min(1, 1600 / Math.max(width, height));
      const c = makeCanvas(width * scale, height * scale);
      c.getContext('2d').drawImage(source, 0, 0, c.width, c.height);
      const blob = await canvasJpeg(c, 0.88);
      c.width = c.height = 0;
      const w = Math.min(maxW, width * 0.75);
      return {type: 'image', image: {blob, w, h: w * height / Math.max(1, width)}};
    };
    try {
      if (mode === 'ai') {
        try {
          const scale = Math.min(1, 1400 / Math.max(width, height));
          const c = makeCanvas(width * scale, height * scale);
          const g = c.getContext('2d');
          g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
          g.drawImage(source, 0, 0, c.width, c.height);
          let blob;
          try { blob = await canvasJpeg(c, 0.82); }
          finally { c.width = c.height = 0; }
          const {markdown, providerName} = await aiTranscribe(blob, {
            cancelled: ctx?.cancelled, onLog: m => ctx?.log?.(m), label,
          });
          report.aiProviders[providerName] = (report.aiProviders[providerName] || 0) + 1;
          const aiBlocks = markdownToBlocks(markdown);
          if (!aiBlocks.length) throw new Error('empty-ai');
          blocks.push(...aiBlocks);
          report.aiPages++;
        } catch (e) {
          if (ctx?.cancelled?.()) throw e;
          report.fallbackPages.push(slot + 1);
          ctx?.log?.(L(`ছবি ${slot + 1}: AI দিয়ে হয়নি (${errText(e)}) — OCR দিয়ে করা হচ্ছে।`,
                        `Image ${slot + 1}: AI failed (${errText(e)}) — using OCR.`));
        }
      }
      if (!blocks.length) {
        // OCR: upscale small images for accuracy
        const scale = Math.min(3, Math.max(1, 1800 / Math.max(width, height)));
        const c = makeCanvas(width * scale, height * scale);
        const g = c.getContext('2d');
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(source, 0, 0, c.width, c.height);
        try {
          const ocrBlocks = await ocrCanvasBlocks(c, {
            onProgress: (p, st) => ctx?.progress?.(
              Math.round((done + p) / files.length * 92), `${label} OCR ${st || ''}`),
          });
          blocks.push(...ocrBlocks);
          report.ocrPages.push(slot + 1);
        } catch (e) {
          if (ctx?.cancelled?.()) throw e;
          report.fallbackPages.push(slot + 1);
          ctx?.log?.(L(`ছবি ${slot + 1}: ${errText(e)}`,
                        `Image ${slot + 1}: ${errText(e)}`));
          blocks.push({type: 'p', runs: plainRuns(L(
            '[এই ছবি থেকে লেখা তোলা যায়নি — OCR চলেনি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন, অথবা AI মোড ব্যবহার করুন।]',
            '[No text could be read from this image — OCR failed. Check your internet and retry, or use AI mode.]'))});
        } finally { c.width = c.height = 0; }
      }
      if (embedOriginal) {
        blocks.push(await embedBlock());
        report.images++;
      }
      if (!blocks.length)
        blocks.push({type: 'p', runs: plainRuns(L('[কোনো লেখা পাওয়া যায়নি]', '[No text found]'))});
      pages[slot] = {blocks, pageW, pageH, margin: 50};
    } finally {
      done++;
      ctx?.progress?.(Math.round(done / files.length * 92), label);
      await tick();
    }
  };
  if (mode === 'ai') await runPool(files, 1, doImage);
  else for (let s = 0; s < files.length; s++) await doImage(files[s], s);
  if (mode === 'ai') {
    report.aiSkipped = aiRunSummary();
    const byProv = Object.entries(report.aiProviders).map(([n, c]) => `${n} ${c}`).join(', ');
    ctx?.log?.(L(`ℹ️ AI সারসংক্ষেপ: ${report.aiPages} ছবি AI দিয়ে${byProv ? ' (' + byProv + ')' : ''}` +
      (report.aiSkipped.length ? ` · বাদ: ${report.aiSkipped.map(s => s.name + ' — ' + s.reason).join('; ')}` : ''),
      `ℹ️ AI summary: ${report.aiPages} image(s) via AI${byProv ? ' (' + byProv + ')' : ''}` +
      (report.aiSkipped.length ? ` · skipped: ${report.aiSkipped.map(s => s.name + ' — ' + s.reason).join('; ')}` : '')));
  }
  ctx?.progress?.(96, L('Word ফাইল তৈরি হচ্ছে…', 'Building Word file…'));
  const title = files.length === 1 ? baseName(files[0].name) : 'ALM-APP Images to Word';
  const blob = await buildDocx(pages, {title, pageBreaks});
  const stats = docxStats(pages);
  report.tables = stats.tables;
  report.images = Math.max(report.images, stats.images);
  return {blob, report, stats, previewText: pages.map(p => blocksToText(p.blocks)).join('\n\n')};
}
