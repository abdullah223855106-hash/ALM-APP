// ALM-APP PDF tools. All processing is local in the browser.
import {L,$,$$,esc,fmtBytes,baseName,download,toast,getPdfJs,getPdfLib,getFontkit,getJSZip,getXLSX,getTesseract,getBornomalaBytes,hasBangla,parsePages,canvasToBlob,makeCanvas,loadImageFile,hexToRgb,tick,errText,openPdfJs,state} from './core.js?v=131';
import {encodePro} from './codecs.js?v=131';
import {convertPdfToWord, convertImagesToWord, countAiKeys, getActiveAiProviders} from './pdf2word.js?v=131';

/* ---------- icons ---------- */
const svg=inner=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const I={
 image:svg('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.6"/><path d="M21 16l-5-5-9 9"/>'),
 images:svg('<rect x="3" y="7" width="14" height="14" rx="2"/><path d="M7 7V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-2"/><circle cx="8" cy="12" r="1.4"/><path d="M17 18l-4-4-6 6"/>'),
 merge:svg('<path d="M8 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h2"/><path d="M16 3h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-2"/><path d="M12 8v8M9 13l3 3 3-3"/>'),
 split:svg('<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M8 7.5L20 19M8 16.5L20 5"/>'),
 organize:svg('<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>'),
 rotate:svg('<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/>'),
 crop:svg('<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M2 6h14a2 2 0 0 1 2 2v14"/>'),
 hash:svg('<path d="M9 3L7 21M17 3l-2 18M4 8h17M3 16h17"/>'),
 watermark:svg('<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>'),
 text:svg('<path d="M5 5V3h14v2M12 3v18M9 21h6"/>'),
 stamp:svg('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="1.6"/><path d="M21 15l-5-5-9 9"/>'),
 signature:svg('<path d="M3 20c4-1 5-12 7-12s1 8 3 8 3-6 5-6"/><path d="M3 21h18"/>'),
 grayscale:svg('<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none"/>'),
 flatten:svg('<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>'),
 metadata:svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'),
 compare:svg('<rect x="3" y="4" width="7" height="16" rx="1"/><rect x="14" y="4" width="7" height="16" rx="1"/><path d="M6 9h1M17 9h1M6 13h1M17 13h1"/>'),
 lock:svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
 unlock:svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.8-1.3"/>'),
 repair:svg('<path d="M14.7 6.3a4.5 4.5 0 0 0-6 6L3 18l3 3 5.7-5.7a4.5 4.5 0 0 0 6-6L14 13l-3-3 3.7-3.7z"/>'),
 txt:svg('<path d="M6 2h8l5 5v15H6z"/><path d="M14 2v5h5M9 13h6M9 17h6"/>'),
 html:svg('<path d="M8 6l-6 6 6 6M16 6l6 6-6 6"/>'),
 word:svg('<path d="M6 2h8l5 5v15H6z"/><path d="M14 2v5h5"/><path d="M8.5 12l1.5 6 2-5 2 5 1.5-6"/>'),
 excel:svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16M15 4v16"/>'),
 ocr:svg('<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M4 12h16M8 9h8M8 15h5"/>'),
 compress:svg('<path d="M12 3v10M7 9l5 5 5-5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>'),
 batch:svg('<rect x="3" y="8" width="13" height="13" rx="2"/><path d="M7 8V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-3"/>'),
};

/* ---------- option HTML helpers ---------- */
const fld=(label,inner,hint='')=>`<div class="field"><label>${label}</label>${inner}${hint?`<div class="hint">${hint}</div>`:''}</div>`;
const hintP=t=>`<p class="hint">${t}</p>`;
const txt=(id,ph='',val='',type='text')=>`<input id="${id}" type="${type}" placeholder="${esc(ph)}" value="${esc(val)}">`;
const numIn=(id,val,min,max,step=1)=>`<input id="${id}" type="number" value="${val}" min="${min}" max="${max}" step="${step}">`;
const sel=(id,opts)=>`<select id="${id}">${opts.map(([v,t,s])=>`<option value="${v}"${s?' selected':''}>${t}</option>`).join('')}</select>`;
const checkBox=(id,label,checked=false)=>`<label class="check"><input id="${id}" type="checkbox"${checked?' checked':''}><span>${label}</span></label>`;
const seg=(name,items)=>`<div class="seg">${items.map(([v,t,c])=>`<label><input type="radio" name="${name}" value="${v}"${c?' checked':''}><span>${t}</span></label>`).join('')}</div>`;
const rangeField=(L,id,label,min,max,val,unit='')=>fld(`${label} <span class="hint">(${min}–${max}${unit})</span>`,
 `<div style="display:flex;gap:10px;align-items:center"><input id="${id}" type="range" min="${min}" max="${max}" value="${val}" data-sync="${id}-num" style="flex:1"><input id="${id}-num" type="number" min="${min}" max="${max}" value="${val}" data-sync="${id}" style="width:84px"></div>`);
const pagesFld=(L,id,extra='')=>fld(L('পৃষ্ঠা (খালি = সব)','Pages (empty = all)'),txt(id,'1,3,5-8'),extra);
const posOpts=(L,custom=false)=>[['center',L('মাঝখানে','Center'),1],['top-left',L('উপরে বামে','Top left')],['top-center',L('উপরে মাঝে','Top center')],['top-right',L('উপরে ডানে','Top right')],['bottom-left',L('নিচে বামে','Bottom left')],['bottom-center',L('নিচে মাঝে','Bottom center')],['bottom-right',L('নিচে ডানে','Bottom right')],...(custom?[['custom',L('নিজের মতো (X/Y %)','Custom (X/Y %)')]]:[])];
function initSync(root){$$('input[data-sync]',root).forEach(el=>{if(el.dataset.syncBound)return;el.dataset.syncBound='1';
 el.addEventListener('input',()=>{const t=document.getElementById(el.dataset.sync);if(t)t.value=el.value;});});}

/* ---------- run helpers ---------- */
const cancelErr=()=>new Error(L('বাতিল করা হয়েছে।','Cancelled.'));
const check=ctx=>{if(ctx&&ctx.cancelled&&ctx.cancelled())throw cancelErr();};
function need(ctx,min=1,msg){if(!ctx.files||ctx.files.length<min)throw new Error(msg||L('আগে ফাইল বেছে নিন।','Please choose a file first.'));}
function warnLarge(ctx,file,pages){if(!ctx||!ctx.log)return;
 if(file&&file.size>100*1024*1024)ctx.log(L('সতর্কতা: ফাইল ১০০MB-এর বড় — সময় লাগতে পারে।','Warning: file is over 100MB — this may take a while.'));
 if(pages>500)ctx.log(L(`সতর্কতা: ${pages} পৃষ্ঠা — সময় ও মেমরি বেশি লাগতে পারে।`,`Warning: ${pages} pages — may need more time and memory.`));}
const pdfBlob=bytes=>new Blob([bytes],{type:'application/pdf'});
async function pdfLibDoc(file,opts={}){const PDFLib=await getPdfLib();const bytes=await file.arrayBuffer();
 const doc=await PDFLib.PDFDocument.load(bytes,{ignoreEncryption:true,...opts});return{PDFLib,doc,bytes};}
async function pdfJsDoc(file,password,ctx){return openPdfJs(file,{password,onLog:ctx&&ctx.log?m=>ctx.log(m):null});}
async function saveBlob(doc,opts){return pdfBlob(await doc.save(opts));}
function stat(ctx,orig,final,label){const pct=orig>0?Math.round((1-final/orig)*100):0;
 ctx.addStat(`<b>${esc(label||L('আকার','Size'))}:</b> ${fmtBytes(orig)} → ${fmtBytes(final)}${pct>0?` <b>(${pct}% ${L('কমেছে','smaller')})</b>`:pct<0?` (${-pct}% ${L('বেড়েছে','larger')})`:''}`);}
const col=(PDFLib,hex)=>{const c=hexToRgb(hex||'#000000');return PDFLib.rgb(c.r,c.g,c.b);};
async function embedFont(doc,PDFLib,text,bold=false,ctx=null){
 if(hasBangla(text)){try{doc.registerFontkit(await getFontkit());
   return await doc.embedFont(await getBornomalaBytes(),{subset:false} /* fontkit subsetting crashes on Bornomala ('pos'); full embed works */);}
  catch(e){if(ctx)ctx.log(L('বাংলা ফন্ট বসানো যায়নি, বিকল্প ফন্ট ব্যবহার হচ্ছে — বাংলা লেখা ঠিকমতো নাও দেখাতে পারে।','Could not embed Bangla font; fallback used — Bangla text may not render correctly.'));}}
 return doc.embedFont(bold?PDFLib.StandardFonts.HelveticaBold:PDFLib.StandardFonts.Helvetica);}
function posXY(pos,pw,ph,w,h,margin=36){const m=margin;
 const map={'center':[(pw-w)/2,(ph-h)/2],'top-left':[m,ph-h-m],'top-center':[(pw-w)/2,ph-h-m],'top-right':[pw-w-m,ph-h-m],
 'bottom-left':[m,m],'bottom-center':[(pw-w)/2,m],'bottom-right':[pw-w-m,m]};return map[pos]||map.center;}
function grayCanvas(canvas){const g=canvas.getContext('2d');const img=g.getImageData(0,0,canvas.width,canvas.height);const d=img.data;
 for(let i=0;i<d.length;i+=4){const v=(d[i]*0.299+d[i+1]*0.587+d[i+2]*0.114)|0;d[i]=d[i+1]=d[i+2]=v;}g.putImageData(img,0,0);return canvas;}
async function renderPage(doc,idx,{dpi=150,scale=null,bg='#ffffff',grayscale=false,targetW=null}={}){
 const page=await doc.getPage(idx+1);const base=page.getViewport({scale:1});
 const s=targetW?targetW/base.width:(scale||dpi/72);const vp=page.getViewport({scale:s});
 const canvas=makeCanvas(vp.width,vp.height);const g=canvas.getContext('2d');
 g.fillStyle=bg;g.fillRect(0,0,canvas.width,canvas.height);
 await page.render({canvasContext:g,viewport:vp,background:bg}).promise;
 if(grayscale)grayCanvas(canvas);if(page.cleanup)page.cleanup();
 return{canvas,pageW:base.width,pageH:base.height};}
async function buildFromCanvases(PDFLib,canvases,sizes,quality,meta=null){
 const doc=await PDFLib.PDFDocument.create();
 for(let i=0;i<canvases.length;i++){const{blob}=await encodePro(canvases[i],'jpg',quality,{effort:2,pdfSafe:true});
  const img=await doc.embedJpg(await blob.arrayBuffer());
  const page=doc.addPage([sizes[i][0],sizes[i][1]]);page.drawImage(img,{x:0,y:0,width:sizes[i][0],height:sizes[i][1]});}
 if(meta){if(meta.strip){doc.setTitle('');doc.setAuthor('');doc.setSubject('');doc.setKeywords([]);doc.setCreator('');doc.setProducer('ALM-APP');}
  else{if(meta.title)doc.setTitle(meta.title);if(meta.author)doc.setAuthor(meta.author);}}
 return saveBlob(doc,{useObjectStreams:true});}
async function renderRebuild(ctx,file,{dpi=200,quality=0.9,grayscale=false,bg='#ffffff',password=null,strip=false}={}){
 const{doc}=await pdfJsDoc(file,password);const PDFLib=await getPdfLib();const total=doc.numPages;warnLarge(ctx,file,total);
 let meta={strip};if(!strip){try{const{doc:src}=await pdfLibDoc(file);meta.title=src.getTitle()||'';meta.author=src.getAuthor()||'';}catch(e){}}
 const canvases=[],sizes=[];
 for(let i=0;i<total;i++){check(ctx);const r=await renderPage(doc,i,{dpi,bg,grayscale});
  canvases.push(r.canvas);sizes.push([r.pageW,r.pageH]);
  ctx.progress(Math.round((i+1)/total*85),L(`পৃষ্ঠা ${i+1}/${total}`,`Page ${i+1}/${total}`));await tick();}
 const blob=await buildFromCanvases(PDFLib,canvases,sizes,quality,meta);canvases.length=0;
 ctx.progress(100,L('শেষ','Done'));return blob;}
async function makeZip(ctx,entries){const JSZip=await getJSZip();const zip=new JSZip();const used=new Set();
 for(const e of entries){let name=e.name,n=2;while(used.has(name)){name=e.name.replace(/(\.[^.]+)$/,` (${n++})$1`);}used.add(name);zip.file(name,e.data);}
 return zip.generateAsync({type:'blob',compression:'STORE'},m=>ctx.progress(Math.round(m.percent),L('ZIP তৈরি হচ্ছে…','Creating ZIP…')));}
const fileKey=f=>f?`${f.name}|${f.size}|${f.lastModified}`:'';
async function copyToNew(PDFLib,src,indices){const doc=await PDFLib.PDFDocument.create();
 const pages=await doc.copyPages(src,indices);pages.forEach(p=>doc.addPage(p));return doc;}

/* text extraction: items -> lines with cells */
function itemsToLines(items){const norm=items.filter(it=>it.str&&it.str.trim()).map(it=>{
  const size=Math.hypot(it.transform[2],it.transform[3])||it.height||10;
  return{str:it.str,x:it.transform[4],y:it.transform[5],w:it.width||0,size};});
 norm.sort((a,b)=>b.y-a.y||a.x-b.x);const lines=[];
 for(const it of norm){let line=lines.find(l=>Math.abs(l.y-it.y)<=Math.max(2,it.size*0.6));
  if(!line){line={y:it.y,items:[],size:it.size};lines.push(line);}
  line.items.push(it);line.size=Math.max(line.size,it.size);}
 lines.sort((a,b)=>b.y-a.y);
 return lines.map(l=>{l.items.sort((a,b)=>a.x-b.x);let text='';const cells=[];let cell='';
  l.items.forEach((it,i)=>{if(i>0){const prev=l.items[i-1];const gap=it.x-(prev.x+prev.w);
    if(gap>Math.max(24,it.size*2.2)){cells.push(cell.trim());cell='';}
    else if(gap>it.size*0.22&&!text.endsWith(' ')&&!it.str.startsWith(' ')){text+=' ';cell+=' ';}}
   text+=it.str;cell+=it.str;});
  cells.push(cell.trim());
  return{text:text.replace(/\s+/g,' ').trim(),size:l.size,cells:cells.filter(c=>c!==''),y:l.y};})
  .filter(l=>l.text);}
async function extractText(ctx,file,password=null){const{doc}=await pdfJsDoc(file,password);const total=doc.numPages;warnLarge(ctx,file,total);
 const pages=[];
 for(let i=0;i<total;i++){check(ctx);const page=await doc.getPage(i+1);
  const tc=await page.getTextContent();const lines=itemsToLines(tc.items);
  pages.push({lines,text:lines.map(l=>l.text).join('\n')});
  ctx.progress(Math.round((i+1)/total*90),L(`পৃষ্ঠা ${i+1}/${total}`,`Page ${i+1}/${total}`));await tick();}
 return{pages,total};}
function textPreview(ctx,text,downloadName){const wrap=document.createElement('div');
 const ta=document.createElement('textarea');ta.readOnly=true;ta.value=text;ta.rows=14;
 ta.style.cssText='width:100%;box-sizing:border-box;font:inherit;padding:10px;border-radius:10px';
 const btn=document.createElement('button');btn.type='button';btn.textContent=L('লেখা কপি করুন','Copy text');
 btn.style.cssText='margin-top:8px;padding:8px 14px;border-radius:8px;cursor:pointer;font:inherit';
 btn.onclick=async()=>{try{await navigator.clipboard.writeText(text);toast(L('কপি হয়েছে।','Copied.'));}
  catch(e){ta.select();document.execCommand&&document.execCommand('copy');toast(L('কপি হয়েছে।','Copied.'));}};
 wrap.appendChild(ta);wrap.appendChild(btn);ctx.addPreview(wrap);}

/* reorder list (images-to-pdf / merge) */
function makeOrder(){return{order:[],excluded:new Set()};}
function syncOrder(st,files){const set=new Set(files||[]);
 st.order=st.order.filter(f=>set.has(f)&&!st.excluded.has(f));
 for(const f of files||[])if(!st.order.includes(f)&&!st.excluded.has(f))st.order.push(f);
 return st.order;}
function renderOrder(root,boxId,st,ctx,thumbs){
 const box=document.getElementById(boxId);if(!box)return;syncOrder(st,ctx.files||[]);
 if(!st.order.length){box.innerHTML=hintP(L('ফাইল বেছে নিলে এখানে ক্রম সাজানো যাবে।','Choose files to arrange their order here.'));return;}
 box.innerHTML=st.order.map((f,i)=>`<div style="display:flex;align-items:center;gap:8px;padding:6px 8px;border:1px solid var(--border,#ddd);border-radius:10px;margin:6px 0">
  ${thumbs&&f.type.startsWith('image/')?`<img data-thumb="${i}" alt="" style="width:44px;height:44px;object-fit:cover;border-radius:6px">`:''}
  <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><b>${i+1}.</b> ${esc(f.name)} <span class="hint">${fmtBytes(f.size)}</span></span>
  <button type="button" data-act="up" data-i="${i}" aria-label="Up" style="padding:6px 10px;border-radius:8px;cursor:pointer">↑</button>
  <button type="button" data-act="down" data-i="${i}" aria-label="Down" style="padding:6px 10px;border-radius:8px;cursor:pointer">↓</button>
  <button type="button" data-act="del" data-i="${i}" aria-label="Remove" style="padding:6px 10px;border-radius:8px;cursor:pointer">✕</button></div>`).join('');
 $$('img[data-thumb]',box).forEach(img=>{const f=st.order[+img.dataset.thumb];if(!f)return;
  const url=URL.createObjectURL(f);img.onload=()=>URL.revokeObjectURL(url);img.src=url;});
 $$('button[data-act]',box).forEach(b=>b.onclick=()=>{const i=+b.dataset.i;
  if(b.dataset.act==='up'&&i>0)[st.order[i-1],st.order[i]]=[st.order[i],st.order[i-1]];
  if(b.dataset.act==='down'&&i<st.order.length-1)[st.order[i+1],st.order[i]]=[st.order[i],st.order[i+1]];
  if(b.dataset.act==='del'){st.excluded.add(st.order[i]);st.order.splice(i,1);}
  renderOrder(root,boxId,st,ctx,thumbs);});}
const imgOrder=makeOrder(),mergeOrder=makeOrder();

/* ================= pdf-to-image ================= */
const pdfToImage={id:'pdf-to-image',cat:'pdf',icon:I.image,
 title:{bn:'PDF থেকে ছবি',en:'PDF to Image'},
 desc:{bn:'প্রতিটি পৃষ্ঠাকে JPG/PNG/WEBP ছবি বানান',en:'Turn each page into a JPG/PNG/WEBP image'},
 accept:'application/pdf,.pdf',multiple:false,
 options:L=>`
  <div class="row2">${fld(L('ফরম্যাট','Format'),sel('p2i-fmt',[['jpg','JPG (MozJPEG)',1],['png','PNG'],['webp','WEBP'],['avif','AVIF']]))}
  ${fld(L('পেছনের রঙ','Background'),`<input id="p2i-bg" type="color" value="#ffffff">`)}</div>
  ${pagesFld(L,'p2i-pages')}
  ${rangeField(L,'p2i-dpi','DPI',72,600,200)}
  ${rangeField(L,'p2i-q',L('মান (JPG/WEBP)','Quality (JPG/WEBP)'),10,100,92,'%')}
  ${hintP(L('বেশি DPI = বড় ও পরিষ্কার ছবি, তবে ফাইলও বড় হবে।','Higher DPI = larger, sharper images and bigger files.'))}`,
 init(root){initSync(root);},
 async run(ctx){need(ctx);const file=ctx.files[0];const fmt=ctx.opt('p2i-fmt')||'jpg';
  const mime=fmt==='png'?'image/png':fmt==='webp'?'image/webp':'image/jpeg';
  const dpi=Math.min(600,Math.max(72,ctx.num('p2i-dpi',200)));const q=ctx.num('p2i-q',92)/100;
  const{doc}=await pdfJsDoc(file);const total=doc.numPages;warnLarge(ctx,file,total);
  const idx=parsePages(ctx.opt('p2i-pages'),total);const entries=[];const previews=[];
  for(let k=0;k<idx.length;k++){check(ctx);
   const{canvas}=await renderPage(doc,idx[k],{dpi,bg:ctx.opt('p2i-bg')||'#ffffff'});
   const blob=fmt==='png'?await canvasToBlob(canvas,'image/png')
    :(await encodePro(canvas,fmt,q,{bg:ctx.opt('p2i-bg')||'#ffffff',effort:2})).blob;
   const name=`${baseName(file.name)}-page-${idx[k]+1}.${fmt}`;
   entries.push({name,data:blob});
   if(previews.length<48)previews.push({name,url:URL.createObjectURL(blob)});
   ctx.progress(Math.round((k+1)/idx.length*90),L(`পৃষ্ঠা ${idx[k]+1}/${total}`,`Page ${idx[k]+1}/${total}`));await tick();}
  if(previews.length){const grid=document.createElement('div');
   grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:10px';
   grid.innerHTML=previews.map(p=>`<figure style="margin:0"><img src="${p.url}" alt="${esc(p.name)}" style="width:100%;border-radius:8px;border:1px solid var(--border,#ddd)"><figcaption class="hint" style="word-break:break-all">${esc(p.name)}</figcaption></figure>`).join('');
   ctx.addPreview(grid);
   if(idx.length>previews.length)ctx.log(L(`প্রিভিউতে প্রথম ${previews.length}টি দেখানো হয়েছে; সব ছবি ZIP-এ আছে।`,`Preview shows first ${previews.length}; all images are in the ZIP.`));}
  if(entries.length<=100)entries.forEach(e=>ctx.addDownload(e.data,e.name));
  else ctx.log(L('১০০টির বেশি ছবি — আলাদা ডাউনলোডের বদলে ZIP দেওয়া হলো।','Over 100 images — ZIP provided instead of individual downloads.'));
  if(entries.length>1)ctx.addDownload(await makeZip(ctx,entries),`${baseName(file.name)}-images.zip`,L('সব ছবি (ZIP)','All images (ZIP)'));
  stat(ctx,file.size,entries.reduce((s,e)=>s+e.data.size,0),L('মোট ছবির আকার','Total image size'));}};

/* ================= images-to-pdf ================= */
const PAGE_SIZES={A4:[595.28,841.89],A3:[841.89,1190.55],A5:[420.94,595.28],Letter:[612,792],Legal:[612,1008]};
async function embedImageFile(doc,PDFLib,file){
 const{source,width,height}=await loadImageFile(file);
 const maxDim=2400,scale=Math.min(1,maxDim/Math.max(width,height));
 const canvas=makeCanvas(width*scale,height*scale);
 canvas.getContext('2d').drawImage(source,0,0,canvas.width,canvas.height);
 const isPng=/png|webp|gif/i.test(file.type)||/\.(png|webp|gif)$/i.test(file.name);
 const blob=isPng?await canvasToBlob(canvas,'image/png')
  :(await encodePro(canvas,'jpg',embedImageFile.quality||0.92,{effort:2,pdfSafe:true})).blob;
 const img=isPng?await doc.embedPng(await blob.arrayBuffer()):await doc.embedJpg(await blob.arrayBuffer());
 return{img,width,height};}
const imagesToPdf={id:'images-to-pdf',cat:'pdf',icon:I.images,
 title:{bn:'ছবি থেকে PDF',en:'Images to PDF'},
 desc:{bn:'একাধিক ছবি সাজিয়ে একটি PDF বানান',en:'Combine images into one PDF'},
 accept:'image/*',multiple:true,
 options:L=>`
  <div id="imgpdf-list"></div>
  <div class="row2">${fld(L('পৃষ্ঠার আকার','Page size'),sel('imgpdf-size',[['A4','A4',1],['A3','A3'],['A5','A5'],['Letter','Letter'],['Legal','Legal'],['custom',L('নিজের মতো (mm)','Custom (mm)')]]))}
  ${fld(L('প্রতি পৃষ্ঠায় ছবি','Images per page'),sel('imgpdf-per',[['1','1',1],['2','2'],['4','4'],['6','6'],['9','9']]))}</div>
  <div class="row2">${fld(L('কাস্টম প্রস্থ (mm)','Custom width (mm)'),numIn('imgpdf-cw',210,30,1000))}
  ${fld(L('কাস্টম উচ্চতা (mm)','Custom height (mm)'),numIn('imgpdf-ch',297,30,1000))}</div>
  ${fld(L('দিক','Orientation'),seg('imgpdf-orient',[['auto',L('স্বয়ংক্রিয়','Auto'),1],['portrait',L('লম্বা','Portrait')],['landscape',L('চওড়া','Landscape')]]))}
  ${fld(L('ছবি বসানো','Image fit'),seg('imgpdf-fit',[['fit',L('পুরো ছবি (Fit)','Fit whole image'),1],['fill',L('ভরাট (Fill/Crop)','Fill (crop)')]]))}
  <div class="row2">${fld(L('মার্জিন (mm)','Margin (mm)'),numIn('imgpdf-margin',10,0,60))}
  ${fld(L('পেছনের রঙ','Background'),`<input id="imgpdf-bg" type="color" value="#ffffff">`)}</div>
  <div class="row2">${fld(L('উপরের লেখা (Header)','Header text'),txt('imgpdf-header'))}
  ${fld(L('নিচের লেখা (Footer)','Footer text'),txt('imgpdf-footer'))}</div>
  ${rangeField(L,'imgpdf-q',L('ছবির মান (MozJPEG)','Image quality (MozJPEG)'),40,100,92,'%')}
  ${checkBox('imgpdf-pageno',L('পৃষ্ঠা নম্বর যোগ করুন','Add page numbers'))}`,
 init(root,ctx){initSync(root);renderOrder(root,'imgpdf-list',imgOrder,ctx,true);},
 async run(ctx){embedImageFile.quality=Math.min(100,Math.max(40,ctx.num('imgpdf-q',92)))/100;need(ctx);const files=syncOrder(imgOrder,ctx.files);
  if(!files.length)throw new Error(L('কোনো ছবি বেছে নেওয়া হয়নি।','No images selected.'));
  const PDFLib=await getPdfLib();const doc=await PDFLib.PDFDocument.create();
  const per=+ctx.opt('imgpdf-per')||1;const orient=ctx.radio('imgpdf-orient')||'auto';
  const fitMode=ctx.radio('imgpdf-fit')||'fit';const margin=ctx.num('imgpdf-margin',10)*72/25.4;
  const sizeKey=ctx.opt('imgpdf-size')||'A4';
  let base=sizeKey==='custom'?[ctx.num('imgpdf-cw',210)*72/25.4,ctx.num('imgpdf-ch',297)*72/25.4]:PAGE_SIZES[sizeKey];
  const header=(ctx.opt('imgpdf-header')||'').trim(),footer=(ctx.opt('imgpdf-footer')||'').trim();
  const font=await embedFont(doc,PDFLib,header+footer,false,ctx);
  const numFont=await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  const embedded=[];
  for(let i=0;i<files.length;i++){check(ctx);embedded.push(await embedImageFile(doc,PDFLib,files[i]));
   ctx.progress(Math.round((i+1)/files.length*60),L(`ছবি ${i+1}/${files.length}`,`Image ${i+1}/${files.length}`));await tick();}
  const groups=[];for(let i=0;i<embedded.length;i+=per)groups.push(embedded.slice(i,i+per));
  groups.forEach((group,gi)=>{let[pw,ph]=base;
   if(orient==='landscape'&&pw<ph)[pw,ph]=[ph,pw];
   if(orient==='portrait'&&pw>ph)[pw,ph]=[ph,pw];
   if(orient==='auto'&&per===1&&group[0].width>group[0].height&&pw<ph)[pw,ph]=[ph,pw];
   const page=doc.addPage([pw,ph]);const bgc=hexToRgb(ctx.opt('imgpdf-bg')||'#ffffff');
   page.drawRectangle({x:0,y:0,width:pw,height:ph,color:PDFLib.rgb(bgc.r,bgc.g,bgc.b)});
   const cols=per===1?1:per===2?(pw>ph?2:1):per===4?2:per===6?(pw>ph?3:2):3;
   const rows=Math.ceil(per/cols);const gap=8;
   const cw=(pw-margin*2-gap*(cols-1))/cols,ch=(ph-margin*2-gap*(rows-1))/rows;
   group.forEach((e,i)=>{const cx=margin+(i%cols)*(cw+gap);
    const cy=ph-margin-(Math.floor(i/cols)+1)*ch-Math.floor(i/cols)*gap;
    const s=fitMode==='fill'?Math.max(cw/e.width,ch/e.height):Math.min(cw/e.width,ch/e.height);
    const w=e.width*s,h=e.height*s,x=cx+(cw-w)/2,y=cy+(ch-h)/2;
    if(fitMode==='fill'&&PDFLib.pushGraphicsState&&page.pushOperators){
     page.pushOperators(PDFLib.pushGraphicsState(),PDFLib.moveTo(cx,cy),PDFLib.lineTo(cx+cw,cy),
      PDFLib.lineTo(cx+cw,cy+ch),PDFLib.lineTo(cx,cy+ch),PDFLib.closePath(),PDFLib.clip(),PDFLib.endPath());
     page.drawImage(e.img,{x,y,width:w,height:h});
     page.pushOperators(PDFLib.popGraphicsState());}
    else page.drawImage(e.img,{x,y,width:w,height:h});});
   if(header)page.drawText(header,{x:(pw-font.widthOfTextAtSize(header,11))/2,y:ph-22,size:11,font,color:col(PDFLib,'#333333')});
   if(footer)page.drawText(footer,{x:(pw-font.widthOfTextAtSize(footer,11))/2,y:14,size:11,font,color:col(PDFLib,'#333333')});
   if(ctx.checked('imgpdf-pageno')){const t=`${gi+1} / ${groups.length}`;
    page.drawText(t,{x:(pw-numFont.widthOfTextAtSize(t,10))/2,y:footer?28:14,size:10,font:numFont,color:col(PDFLib,'#555555')});}});
  const blob=await saveBlob(doc,{useObjectStreams:true});
  ctx.addDownload(blob,`${baseName(files[0].name)}-images.pdf`);
  stat(ctx,files.reduce((s,f)=>s+f.size,0),blob.size);ctx.progress(100,L('শেষ','Done'));}};

/* ================= merge ================= */
const mergeTool={id:'merge',cat:'pdf',icon:I.merge,
 title:{bn:'PDF মার্জ',en:'Merge PDF'},
 desc:{bn:'একাধিক PDF একসাথে জোড়া দিন',en:'Join multiple PDFs into one'},
 accept:'application/pdf,.pdf',multiple:true,
 options:L=>`<div id="merge-list"></div>${hintP(L('↑ ↓ দিয়ে ক্রম বদলান, ✕ দিয়ে বাদ দিন।','Use ↑ ↓ to reorder, ✕ to remove.'))}`,
 init(root,ctx){renderOrder(root,'merge-list',mergeOrder,ctx,false);},
 async run(ctx){need(ctx,1);const files=syncOrder(mergeOrder,ctx.files);
  if(!files.length)throw new Error(L('কোনো PDF বেছে নেওয়া হয়নি।','No PDFs selected.'));
  const PDFLib=await getPdfLib();const out=await PDFLib.PDFDocument.create();let pages=0;
  for(let i=0;i<files.length;i++){check(ctx);
   try{const{doc}=await pdfLibDoc(files[i]);const copied=await out.copyPages(doc,doc.getPageIndices());
    copied.forEach(p=>out.addPage(p));pages+=copied.length;}
   catch(e){throw new Error(L(`"${files[i].name}" পড়া যায়নি — ফাইলটি নষ্ট বা পাসওয়ার্ড-সুরক্ষিত হতে পারে।`,`Could not read "${files[i].name}" — it may be damaged or password-protected.`));}
   ctx.progress(Math.round((i+1)/files.length*90),files[i].name);await tick();}
  const blob=await saveBlob(out,{useObjectStreams:true});
  ctx.addDownload(blob,'merged.pdf');stat(ctx,files.reduce((s,f)=>s+f.size,0),blob.size);
  ctx.log(L(`মোট ${pages} পৃষ্ঠা, ${files.length}টি ফাইল।`,`${pages} pages from ${files.length} files.`));}};

/* ================= split ================= */
const splitTool={id:'split',cat:'pdf',icon:I.split,
 title:{bn:'PDF ভাগ করুন',en:'Split PDF'},
 desc:{bn:'রেঞ্জ অনুযায়ী বা প্রতি পৃষ্ঠা আলাদা করুন',en:'Split by ranges or into single pages'},
 accept:'application/pdf,.pdf',multiple:false,
 options:L=>`
  ${fld(L('ভাগের ধরন','Split mode'),seg('split-mode',[['ranges',L('রেঞ্জ অনুযায়ী','By ranges'),1],['every',L('প্রতি N পৃষ্ঠা','Every N pages')],['each',L('প্রতি পৃষ্ঠা আলাদা','Each page separate')]]))}
  ${fld(L('রেঞ্জ (প্রতিটি রেঞ্জ = একটি PDF)','Ranges (each range = one PDF)'),txt('split-ranges','1-3,4-6'),
    L('একসাথে কয়েকটি অংশ এক ফাইলে চাইলে সেমিকোলন দিন: 1-3,5;6-8','Use semicolons to group parts into one file: 1-3,5;6-8'))}
  ${fld('N',numIn('split-n',2,1,1000))}`,
 async run(ctx){need(ctx);const file=ctx.files[0];const{PDFLib,doc}=await pdfLibDoc(file);
  const total=doc.getPageCount();warnLarge(ctx,file,total);
  const mode=ctx.radio('split-mode')||'ranges';let groups=[];
  if(mode==='each')groups=Array.from({length:total},(_,i)=>[i]);
  else if(mode==='every'){const n=Math.max(1,ctx.num('split-n',2));
   for(let i=0;i<total;i+=n)groups.push(Array.from({length:Math.min(n,total-i)},(_,k)=>i+k));}
  else{const raw=(ctx.opt('split-ranges')||'').trim();
   if(!raw)throw new Error(L('রেঞ্জ লিখুন, যেমন 1-3,4-6','Enter ranges, e.g. 1-3,4-6'));
   const parts=raw.includes(';')?raw.split(';'):raw.split(',');
   groups=parts.map(p=>parsePages(p.trim(),total));}
  const entries=[];
  for(let i=0;i<groups.length;i++){check(ctx);const out=await copyToNew(PDFLib,doc,groups[i]);
   const label=groups[i].length===1?`page-${groups[i][0]+1}`:`pages-${groups[i][0]+1}-${groups[i][groups[i].length-1]+1}`;
   entries.push({name:`${baseName(file.name)}-${label}.pdf`,data:await saveBlob(out,{useObjectStreams:true})});
   ctx.progress(Math.round((i+1)/groups.length*80),`${i+1}/${groups.length}`);await tick();}
  if(entries.length===1)ctx.addDownload(entries[0].data,entries[0].name);
  else{entries.slice(0,50).forEach(e=>ctx.addDownload(e.data,e.name));
   ctx.addDownload(await makeZip(ctx,entries),`${baseName(file.name)}-split.zip`,L('সব অংশ (ZIP)','All parts (ZIP)'));}
  ctx.log(L(`${groups.length}টি ফাইল তৈরি হয়েছে।`,`Created ${groups.length} file(s).`));}};

/* ================= organize ================= */
const org={key:'',file:null,pages:[],selected:new Set(),token:0};
function renderOrg(root){
 const box=document.getElementById('org-grid');if(!box)return;
 if(!org.pages.length){box.innerHTML=hintP(L('PDF বেছে নিলে পৃষ্ঠাগুলো এখানে দেখাবে।','Choose a PDF and its pages will appear here.'));return;}
 box.innerHTML=`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:10px">`+
  org.pages.map((p,i)=>`<div data-orgpage="${p.uid}" role="button" tabindex="0" style="cursor:pointer;text-align:center;padding:6px;border-radius:10px;border:2px solid ${org.selected.has(p.uid)?'var(--accent,#0a7)':'var(--border,#ddd)'};background:${org.selected.has(p.uid)?'rgba(0,150,120,.10)':'transparent'}">
   ${p.thumb?`<img src="${p.thumb}" alt="" style="width:100%;border-radius:6px">`:'<div style="height:110px"></div>'}
   <div class="hint">${L('পৃষ্ঠা','Page')} ${p.orig+1} · #${i+1}</div></div>`).join('')+'</div>';
 $$('[data-orgpage]',box).forEach(el=>el.onclick=()=>{const uid=+el.dataset.orgpage;
  org.selected.has(uid)?org.selected.delete(uid):org.selected.add(uid);renderOrg(root);});}
async function orgSave(ctx,onlySelected,direct){
 if(!org.file||!org.pages.length)throw new Error(L('আগে PDF বেছে নিন।','Choose a PDF first.'));
 const chosen=onlySelected?org.pages.filter(p=>org.selected.has(p.uid)):org.pages;
 if(!chosen.length)throw new Error(L('আগে পৃষ্ঠা বেছে নিন (ক্লিক করুন)।','Select pages first (click them).'));
 const{PDFLib,doc}=await pdfLibDoc(org.file);
 const out=await copyToNew(PDFLib,doc,chosen.map(p=>p.orig));
 const blob=await saveBlob(out,{useObjectStreams:true});
 const name=`${baseName(org.file.name)}-${onlySelected?'extracted':'organized'}.pdf`;
 if(direct){download(blob,name);toast(L('ডাউনলোড শুরু হয়েছে।','Download started.'));}
 else{ctx.addDownload(blob,name);stat(ctx,org.file.size,blob.size);}
 return blob;}
const organizeTool={id:'organize',cat:'pdf',icon:I.organize,
 title:{bn:'পৃষ্ঠা সাজান',en:'Organize Pages'},
 desc:{bn:'পৃষ্ঠা সরান, কপি, মুছুন বা আলাদা করুন',en:'Reorder, duplicate, delete or extract pages'},
 accept:'application/pdf,.pdf',multiple:false,
 options:L=>`
  <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px">
   ${[['left','← '+L('বামে','Left')],['right',L('ডানে','Right')+' →'],['dup',L('কপি','Duplicate')],['del',L('মুছুন','Delete')],
      ['all',L('সব বেছে নিন','Select all')],['none',L('বাছাই বাদ','Clear selection')],
      ['extract',L('বেছে নেওয়া আলাদা করুন','Extract selected')],['save',L('নতুন ক্রমে সেভ','Save new order')]]
     .map(([a,t])=>`<button type="button" data-org="${a}" style="padding:7px 12px;border-radius:8px;cursor:pointer;font:inherit">${t}</button>`).join('')}
  </div><div id="org-grid"></div>
  ${hintP(L('পৃষ্ঠায় ক্লিক করে বেছে নিন, তারপর বোতাম ব্যবহার করুন। শেষে “চালান” চাপলেও নতুন ক্রম সেভ হবে।','Click pages to select them, then use the buttons. Pressing Run also saves the new order.'))}`,
 async init(root,ctx){
  $$('button[data-org]',root).forEach(b=>{if(b.dataset.bound)return;b.dataset.bound='1';
   b.onclick=async()=>{const act=b.dataset.org;const selIdx=org.pages.map((p,i)=>org.selected.has(p.uid)?i:-1).filter(i=>i>=0);
    try{
     if(act==='all')org.pages.forEach(p=>org.selected.add(p.uid));
     else if(act==='none')org.selected.clear();
     else if(act==='del'){if(!selIdx.length)throw new Error(L('আগে পৃষ্ঠা বেছে নিন।','Select pages first.'));
      org.pages=org.pages.filter(p=>!org.selected.has(p.uid));org.selected.clear();}
     else if(act==='dup'){if(!selIdx.length)throw new Error(L('আগে পৃষ্ঠা বেছে নিন।','Select pages first.'));
      [...selIdx].reverse().forEach(i=>org.pages.splice(i+1,0,{uid:Date.now()+Math.random(),orig:org.pages[i].orig,thumb:org.pages[i].thumb}));}
     else if(act==='left'||act==='right'){if(!selIdx.length)throw new Error(L('আগে পৃষ্ঠা বেছে নিন।','Select pages first.'));
      const order=act==='left'?selIdx:[...selIdx].reverse();
      order.forEach(i=>{const j=act==='left'?i-1:i+1;
       if(j>=0&&j<org.pages.length&&!org.selected.has(org.pages[j].uid))
        [org.pages[i],org.pages[j]]=[org.pages[j],org.pages[i]];});}
     else if(act==='extract'){await orgSave(ctx,true,true);return;}
     else if(act==='save'){await orgSave(ctx,false,true);return;}
     renderOrg(root);
    }catch(e){toast(errText(e),'err');}};});
  const file=(ctx.files||[])[0];
  if(!file){org.key='';org.file=null;org.pages=[];org.selected.clear();renderOrg(root);return;}
  if(fileKey(file)===org.key){renderOrg(root);return;}
  org.key=fileKey(file);org.file=file;org.pages=[];org.selected.clear();
  const token=++org.token;const box=document.getElementById('org-grid');
  if(box)box.innerHTML=hintP(L('পৃষ্ঠা লোড হচ্ছে…','Loading pages…'));
  try{const{doc}=await pdfJsDoc(file);warnLarge(ctx,file,doc.numPages);
   for(let i=0;i<doc.numPages;i++){if(token!==org.token)return;
    const{canvas}=await renderPage(doc,i,{targetW:150});
    org.pages.push({uid:i+1,orig:i,thumb:canvas.toDataURL('image/jpeg',0.72)});
    if(i%12===11){renderOrg(root);await tick();}}
   renderOrg(root);
  }catch(e){if(box)box.innerHTML=hintP(L('এই PDF পড়া যায়নি — নষ্ট বা পাসওয়ার্ড-সুরক্ষিত হতে পারে।','Could not read this PDF — it may be damaged or password-protected.'));}},
 async run(ctx){need(ctx);
  if(!org.pages.length||fileKey(ctx.files[0])!==org.key)
   throw new Error(L('পৃষ্ঠা এখনো লোড হয়নি — একটু অপেক্ষা করে আবার চেষ্টা করুন।','Pages are not loaded yet — wait a moment and try again.'));
  await orgSave(ctx,false,false);ctx.progress(100,L('শেষ','Done'));}};

/* ================= rotate / crop / page numbers ================= */
const rotateTool={id:'rotate',cat:'pdf',icon:I.rotate,
 title:{bn:'পৃষ্ঠা ঘোরান',en:'Rotate Pages'},
 desc:{bn:'বেছে নেওয়া পৃষ্ঠা ৯০/১৮০/২৭০° ঘোরান',en:'Rotate selected pages by 90/180/270°'},
 accept:'application/pdf,.pdf',multiple:false,
 options:L=>`${pagesFld(L,'rot-pages')}
  ${fld(L('কোণ','Angle'),seg('rot-angle',[['90','90°',1],['180','180°'],['270','270°']]))}`,
 async run(ctx){need(ctx);const file=ctx.files[0];const{PDFLib,doc}=await pdfLibDoc(file);
  const total=doc.getPageCount();warnLarge(ctx,file,total);
  const angle=+ctx.radio('rot-angle')||90;
  parsePages(ctx.opt('rot-pages'),total).forEach(i=>{const p=doc.getPage(i);
   p.setRotation(PDFLib.degrees(((p.getRotation().angle+angle)%360+360)%360));});
  const blob=await saveBlob(doc,{useObjectStreams:true});
  ctx.addDownload(blob,`${baseName(file.name)}-rotated.pdf`);stat(ctx,file.size,blob.size);}};

const cropTool={id:'crop',cat:'pdf',icon:I.crop,
 title:{bn:'পৃষ্ঠা কাটুন (Crop)',en:'Crop Pages'},
 desc:{bn:'চারদিক থেকে মার্জিন কেটে ছোট করুন',en:'Trim margins from each side'},
 accept:'application/pdf,.pdf',multiple:false,
 options:L=>`${pagesFld(L,'crop-pages')}
  ${fld(L('একক','Unit'),seg('crop-unit',[['pct','%',1],['mm','mm']]))}
  <div class="row2">${fld(L('বাম','Left'),numIn('crop-l',5,0,45,0.5))}${fld(L('ডান','Right'),numIn('crop-r',5,0,45,0.5))}</div>
  <div class="row2">${fld(L('উপর','Top'),numIn('crop-t',5,0,45,0.5))}${fld(L('নিচ','Bottom'),numIn('crop-b',5,0,45,0.5))}</div>
  ${hintP(L('Crop শুধু দেখার অংশ ছোট করে; লুকানো অংশ ফাইলে থেকে যেতে পারে।','Crop only shrinks the visible area; hidden content may remain in the file.'))}`,
 async run(ctx){need(ctx);const file=ctx.files[0];const{doc}=await pdfLibDoc(file);
  const total=doc.getPageCount();const unit=ctx.radio('crop-unit')||'pct';
  const conv=(v,dim)=>unit==='mm'?v*72/25.4:v/100*dim;
  parsePages(ctx.opt('crop-pages'),total).forEach(i=>{const p=doc.getPage(i);
   const box=p.getCropBox?p.getCropBox():{x:0,y:0,width:p.getWidth(),height:p.getHeight()};
   const l=conv(ctx.num('crop-l',0),box.width),r=conv(ctx.num('crop-r',0),box.width);
   const t=conv(ctx.num('crop-t',0),box.height),b=conv(ctx.num('crop-b',0),box.height);
   const w=box.width-l-r,h=box.height-t-b;
   if(w<20||h<20)throw new Error(L('বেশি কাটা হয়ে গেছে — পৃষ্ঠা প্রায় শেষ। মার্জিন কমান।','Crop is too large — almost nothing would remain. Reduce the margins.'));
   p.setCropBox(box.x+l,box.y+b,w,h);});
  const blob=await saveBlob(doc,{useObjectStreams:true});
  ctx.addDownload(blob,`${baseName(file.name)}-cropped.pdf`);stat(ctx,file.size,blob.size);}};

const pageNumbersTool={id:'page-numbers',cat:'pdf',icon:I.hash,
 title:{bn:'পৃষ্ঠা নম্বর',en:'Page Numbers'},
 desc:{bn:'প্রতিটি পৃষ্ঠায় নম্বর বসান',en:'Stamp numbers on every page'},
 accept:'application/pdf,.pdf',multiple:false,
 options:L=>`
  <div class="row2">${fld(L('অবস্থান','Position'),sel('pn-pos',posOpts(L).filter(([v])=>v!=='center').map(([v,t])=>[v,t,v==='bottom-center'])))}
  ${fld(L('ধরন','Format'),sel('pn-fmt',[['plain','1',1],['page','Page 1'],['of','1 / N']]))}</div>
  <div class="row2">${fld(L('শুরুর নম্বর','Start number'),numIn('pn-start',1,0,100000))}
  ${fld(L('লেখার আকার','Font size'),numIn('pn-size',11,6,72))}</div>
  ${checkBox('pn-skip',L('প্রথম পৃষ্ঠায় নম্বর দেবেন না','Skip first page'))}`,
 async run(ctx){need(ctx);const file=ctx.files[0];const{PDFLib,doc}=await pdfLibDoc(file);
  const total=doc.getPageCount();warnLarge(ctx,file,total);
  const font=await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  const size=ctx.num('pn-size',11),start=ctx.num('pn-start',1),fmt=ctx.opt('pn-fmt')||'plain';
  const pos=ctx.opt('pn-pos')||'bottom-center';
  doc.getPages().forEach((p,i)=>{if(i===0&&ctx.checked('pn-skip'))return;
   const n=start+i;const text=fmt==='page'?`Page ${n}`:fmt==='of'?`${n} / ${start+total-1}`:`${n}`;
   const w=font.widthOfTextAtSize(text,size);
   const[x,y]=posXY(pos,p.getWidth(),p.getHeight(),w,size,28);
   p.drawText(text,{x,y,size,font,color:col(PDFLib,'#333333')});});
  const blob=await saveBlob(doc,{useObjectStreams:true});
  ctx.addDownload(blob,`${baseName(file.name)}-numbered.pdf`);stat(ctx,file.size,blob.size);}};

/* ================= watermark / add text / add image / signature ================= */
const watermarkTool={id:'watermark',cat:'pdf',icon:I.watermark,
 title:{bn:'ওয়াটারমার্ক',en:'Watermark'},
 desc:{bn:'পৃষ্ঠায় হালকা লেখার ছাপ দিন',en:'Add a faint text stamp to pages'},
 accept:'application/pdf,.pdf',multiple:false,
 options:L=>`
  ${fld(L('লেখা','Text'),txt('wm-text',L('যেমন: গোপনীয় / DRAFT','e.g. CONFIDENTIAL / DRAFT')))}
  ${pagesFld(L,'wm-pages')}
  ${fld(L('ধরন','Layout'),seg('wm-mode',[['single',L('একটি (মাঝে)','Single (center)'),1],['tiled',L('সারা পৃষ্ঠায় ছড়ানো','Tiled')]]))}
  ${rangeField(L,'wm-opacity',L('হালকা-গাঢ় (Opacity)','Opacity'),5,100,25,'%')}
  ${rangeField(L,'wm-size',L('লেখার আকার','Font size'),12,160,60)}
  <div class="row2">${fld(L('ঘূর্ণন (ডিগ্রি)','Rotation (degrees)'),numIn('wm-rot',45,-180,180))}
  ${fld(L('রঙ','Color'),`<input id="wm-color" type="color" value="#888888">`)}</div>
  ${hintP(L('বাংলা লেখায় Bornomala ফন্ট ব্যবহার হবে; জটিল যুক্তাক্ষর নিখুঁত নাও হতে পারে।','Bangla text uses the Bornomala font; complex conjuncts may render imperfectly.'))}`,
 init(root){initSync(root);},
 async run(ctx){need(ctx);const file=ctx.files[0];const text=(ctx.opt('wm-text')||'').trim();
  if(!text)throw new Error(L('ওয়াটারমার্কের লেখা লিখুন।','Enter the watermark text.'));
  const{PDFLib,doc}=await pdfLibDoc(file);const total=doc.getPageCount();warnLarge(ctx,file,total);
  const font=await embedFont(doc,PDFLib,text,true,ctx);
  const size=ctx.num('wm-size',60),opacity=ctx.num('wm-opacity',25)/100;
  const rot=ctx.num('wm-rot',45),color=col(PDFLib,ctx.opt('wm-color')||'#888888');
  const tw=font.widthOfTextAtSize(text,size);
  parsePages(ctx.opt('wm-pages'),total).forEach(i=>{const p=doc.getPage(i);
   const pw=p.getWidth(),ph=p.getHeight();
   const draw=(x,y)=>p.drawText(text,{x,y,size,font,color,opacity,rotate:PDFLib.degrees(rot)});
   if((ctx.radio('wm-mode')||'single')==='tiled'){
    const stepX=tw+90,stepY=Math.max(140,size*2.6);let row=0;
    for(let y=-60;y<ph+60;y+=stepY,row++)
     for(let x=-tw;x<pw+60;x+=stepX)draw(x+(row%2?stepX/2:0),y);}
   else draw((pw-tw)/2,(ph-size)/2);});
  const blob=await saveBlob(doc,{useObjectStreams:true});
  ctx.addDownload(blob,`${baseName(file.name)}-watermarked.pdf`);stat(ctx,file.size,blob.size);}};

const addTextTool={id:'add-text',cat:'pdf',icon:I.text,
 title:{bn:'লেখা যোগ করুন',en:'Add Text'},
 desc:{bn:'PDF-এর পৃষ্ঠায় লেখা বসান',en:'Place text on PDF pages'},
 accept:'application/pdf,.pdf',multiple:false,
 options:L=>`
  ${fld(L('লেখা','Text'),`<textarea id="at-text" rows="3" placeholder="${esc(L('এখানে লিখুন…','Type here…'))}"></textarea>`)}
  ${pagesFld(L,'at-pages')}
  ${fld(L('অবস্থান','Position'),sel('at-pos',posOpts(L,true)))}
  ${rangeField(L,'at-x','X %',0,100,50,'%')}
  ${rangeField(L,'at-y',L('Y % (উপর থেকে)','Y % (from top)'),0,100,50,'%')}
  <div class="row2">${fld(L('লেখার আকার','Font size'),numIn('at-size',18,6,200))}
  ${fld(L('রঙ','Color'),`<input id="at-color" type="color" value="#111111">`)}</div>
  ${checkBox('at-bold',L('মোটা লেখা (Bold)','Bold'))}
  ${hintP(L('অবস্থান “নিজের মতো” বেছে নিলে X/Y স্লাইডার কাজ করবে। বাংলা লেখায় Bornomala ফন্ট ব্যবহার হবে।','Choose “Custom” position to use the X/Y sliders. Bangla text uses the Bornomala font.'))}`,
 init(root){initSync(root);},
 async run(ctx){need(ctx);const file=ctx.files[0];const text=(ctx.opt('at-text')||'').trim();
  if(!text)throw new Error(L('লেখা লিখুন।','Enter some text.'));
  const{PDFLib,doc}=await pdfLibDoc(file);const total=doc.getPageCount();
  const font=await embedFont(doc,PDFLib,text,ctx.checked('at-bold'),ctx);
  const size=ctx.num('at-size',18),color=col(PDFLib,ctx.opt('at-color')||'#111111');
  const lines=text.split(/\r?\n/);const lineH=size*1.35;
  parsePages(ctx.opt('at-pages'),total).forEach(i=>{const p=doc.getPage(i);
   const pw=p.getWidth(),ph=p.getHeight();
   const blockW=Math.max(...lines.map(s=>font.widthOfTextAtSize(s,size)));
   const blockH=lineH*lines.length;let x,yTop;
   if((ctx.opt('at-pos')||'center')==='custom'){x=ctx.num('at-x',50)/100*pw-blockW/2;
    yTop=ph-ctx.num('at-y',50)/100*ph+blockH/2;}
   else{const[bx,by]=posXY(ctx.opt('at-pos'),pw,ph,blockW,blockH,36);x=bx;yTop=by+blockH;}
   lines.forEach((s,k)=>p.drawText(s,{x,y:yTop-(k+1)*lineH+size*0.35,size,font,color}));});
  const blob=await saveBlob(doc,{useObjectStreams:true});
  ctx.addDownload(blob,`${baseName(file.name)}-text.pdf`);stat(ctx,file.size,blob.size);}};

const stampState={file:null};
const addImageTool={id:'add-image',cat:'pdf',icon:I.stamp,
 title:{bn:'ছবি বসান',en:'Add Image'},
 desc:{bn:'লোগো/সিলের ছবি পৃষ্ঠায় বসান',en:'Stamp a logo or seal image on pages'},
 accept:'application/pdf,.pdf',multiple:false,
 options:L=>`
  ${fld(L('বসানোর ছবি','Stamp image'),`<input id="stamp-file" type="file" accept="image/*"><div class="hint" id="stamp-name"></div>`)}
  ${pagesFld(L,'stamp-pages')}
  ${fld(L('অবস্থান','Position'),sel('stamp-pos',posOpts(L)))}
  ${rangeField(L,'stamp-width',L('প্রস্থ (পৃষ্ঠার %)','Width (% of page)'),5,100,30,'%')}
  ${rangeField(L,'stamp-opacity',L('হালকা-গাঢ় (Opacity)','Opacity'),5,100,100,'%')}`,
 init(root){initSync(root);const inp=$('#stamp-file',root);const name=$('#stamp-name',root);
  if(name&&stampState.file)name.textContent=stampState.file.name;
  if(inp&&!inp.dataset.bound){inp.dataset.bound='1';
   inp.addEventListener('change',()=>{stampState.file=inp.files[0]||null;
    const n=document.getElementById('stamp-name');if(n)n.textContent=stampState.file?stampState.file.name:'';});}},
 async run(ctx){need(ctx);const file=ctx.files[0];
  const inp=document.getElementById('stamp-file');
  const stamp=(inp&&inp.files&&inp.files[0])||stampState.file;
  if(!stamp)throw new Error(L('বসানোর ছবিটি বেছে নিন।','Choose the stamp image.'));
  const{PDFLib,doc}=await pdfLibDoc(file);const total=doc.getPageCount();
  const{source,width,height}=await loadImageFile(stamp);
  const canvas=makeCanvas(width,height);canvas.getContext('2d').drawImage(source,0,0);
  const png=await canvasToBlob(canvas,'image/png');
  const img=await doc.embedPng(await png.arrayBuffer());
  const wPct=ctx.num('stamp-width',30)/100,opacity=ctx.num('stamp-opacity',100)/100;
  parsePages(ctx.opt('stamp-pages'),total).forEach(i=>{const p=doc.getPage(i);
   const w=p.getWidth()*wPct,h=w*height/width;
   const[x,y]=posXY(ctx.opt('stamp-pos')||'center',p.getWidth(),p.getHeight(),w,h,36);
   p.drawImage(img,{x,y,width:w,height:h,opacity});});
  const blob=await saveBlob(doc,{useObjectStreams:true});
  ctx.addDownload(blob,`${baseName(file.name)}-image.pdf`);stat(ctx,file.size,blob.size);}};

const sigState={dataUrl:'',upload:null};
function trimCanvas(canvas){const g=canvas.getContext('2d');
 const{data}=g.getImageData(0,0,canvas.width,canvas.height);
 let minX=canvas.width,minY=canvas.height,maxX=-1,maxY=-1;
 for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++)
  if(data[(y*canvas.width+x)*4+3]>8){if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;}
 if(maxX<0)return null;
 const out=makeCanvas(maxX-minX+1,maxY-minY+1);
 out.getContext('2d').drawImage(canvas,minX,minY,out.width,out.height,0,0,out.width,out.height);
 return out;}
const signatureTool={id:'signature',cat:'pdf',icon:I.signature,
 title:{bn:'স্বাক্ষর বসান',en:'Sign PDF'},
 desc:{bn:'এঁকে বা ছবি তুলে স্বাক্ষর বসান',en:'Draw or upload a signature and place it'},
 accept:'application/pdf,.pdf',multiple:false,
 options:L=>`
  ${fld(L('এখানে স্বাক্ষর আঁকুন','Draw your signature'),
   `<canvas id="sig-pad" width="640" height="240" style="width:100%;height:150px;background:#fff;border:1.5px dashed var(--border,#bbb);border-radius:12px;touch-action:none;cursor:crosshair"></canvas>
    <div style="display:flex;gap:8px;margin-top:8px"><button type="button" id="sig-clear" style="padding:7px 14px;border-radius:8px;cursor:pointer;font:inherit">${L('মুছে ফেলুন','Clear')}</button></div>`)}
  ${fld(L('অথবা স্বাক্ষরের ছবি তুলুন','Or upload a signature image'),
   `<input id="sig-upload" type="file" accept="image/*"><div class="hint" id="sig-upload-name"></div>`)}
  <div class="row2">${fld(L('কলমের রঙ','Pen color'),`<input id="sig-color" type="color" value="#1a237e">`)}
  ${fld(L('কলমের মোটা','Pen width'),numIn('sig-width',3,1,12))}</div>
  ${pagesFld(L,'sig-pages')}
  ${fld(L('অবস্থান','Position'),sel('sig-pos',posOpts(L).map(([v,t])=>[v,t,v==='bottom-right'])))}
  ${rangeField(L,'sig-size',L('প্রস্থ (পৃষ্ঠার %)','Width (% of page)'),10,90,35,'%')}`,
 init(root){initSync(root);const pad=$('#sig-pad',root);
  if(pad&&!pad.dataset.bound){pad.dataset.bound='1';const g=pad.getContext('2d');
   g.lineCap='round';g.lineJoin='round';
   if(sigState.dataUrl){const img=new Image();img.onload=()=>g.drawImage(img,0,0);img.src=sigState.dataUrl;}
   let drawing=false,last=null;
   const pos=e=>{const r=pad.getBoundingClientRect();
    return[(e.clientX-r.left)*pad.width/r.width,(e.clientY-r.top)*pad.height/r.height];};
   pad.addEventListener('pointerdown',e=>{drawing=true;last=pos(e);pad.setPointerCapture(e.pointerId);});
   pad.addEventListener('pointermove',e=>{if(!drawing)return;const p=pos(e);
    const colorEl=document.getElementById('sig-color'),wEl=document.getElementById('sig-width');
    g.strokeStyle=colorEl?colorEl.value:'#1a237e';g.lineWidth=(wEl?+wEl.value:3)*2;
    g.beginPath();g.moveTo(last[0],last[1]);g.lineTo(p[0],p[1]);g.stroke();last=p;});
   const end=()=>{if(drawing){drawing=false;sigState.dataUrl=pad.toDataURL('image/png');}};
   pad.addEventListener('pointerup',end);pad.addEventListener('pointercancel',end);}
  const clear=$('#sig-clear',root);
  if(clear&&!clear.dataset.bound){clear.dataset.bound='1';
   clear.onclick=()=>{const p=document.getElementById('sig-pad');
    if(p)p.getContext('2d').clearRect(0,0,p.width,p.height);
    sigState.dataUrl='';sigState.upload=null;
    const n=document.getElementById('sig-upload-name');if(n)n.textContent='';
    const u=document.getElementById('sig-upload');if(u)u.value='';};}
  const up=$('#sig-upload',root);const name=$('#sig-upload-name',root);
  if(name&&sigState.upload)name.textContent=sigState.upload.name;
  if(up&&!up.dataset.bound){up.dataset.bound='1';
   up.addEventListener('change',()=>{sigState.upload=up.files[0]||null;
    const n=document.getElementById('sig-upload-name');
    if(n)n.textContent=sigState.upload?sigState.upload.name:'';});}},
 async run(ctx){need(ctx);const file=ctx.files[0];
  let sigCanvas=null;
  const upEl=document.getElementById('sig-upload');
  const upload=(upEl&&upEl.files&&upEl.files[0])||sigState.upload;
  if(upload){const{source,width,height}=await loadImageFile(upload);
   const c=makeCanvas(width,height);c.getContext('2d').drawImage(source,0,0);
   sigCanvas=trimCanvas(c)||c;}
  else{const pad=document.getElementById('sig-pad');
   if(pad)sigCanvas=trimCanvas(pad);
   if(!sigCanvas&&sigState.dataUrl){const img=await new Promise((res,rej)=>{
     const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error(L('স্বাক্ষরের ছবিটি পড়া যায়নি।','Could not read the signature image.')));i.src=sigState.dataUrl;});
    const c=makeCanvas(img.naturalWidth,img.naturalHeight);
    c.getContext('2d').drawImage(img,0,0);sigCanvas=trimCanvas(c);}}
  if(!sigCanvas)throw new Error(L('আগে স্বাক্ষর আঁকুন বা ছবি তুলুন।','Draw a signature or upload an image first.'));
  const{PDFLib,doc}=await pdfLibDoc(file);const total=doc.getPageCount();
  const png=await canvasToBlob(sigCanvas,'image/png');
  const img=await doc.embedPng(await png.arrayBuffer());
  const wPct=ctx.num('sig-size',35)/100;
  parsePages(ctx.opt('sig-pages'),total).forEach(i=>{const p=doc.getPage(i);
   const w=p.getWidth()*wPct,h=w*sigCanvas.height/sigCanvas.width;
   const[x,y]=posXY(ctx.opt('sig-pos')||'bottom-right',p.getWidth(),p.getHeight(),w,h,36);
   p.drawImage(img,{x,y,width:w,height:h});});
  const blob=await saveBlob(doc,{useObjectStreams:true});
  ctx.addDownload(blob,`${baseName(file.name)}-signed.pdf`);stat(ctx,file.size,blob.size);}};

/* ================= grayscale / flatten / metadata ================= */
const grayscaleTool={id:'grayscale',cat:'pdf',icon:I.grayscale,
 title:{bn:'সাদা-কালো করুন',en:'Grayscale PDF'},
 desc:{bn:'রঙিন PDF সাদা-কালো করুন (ছাপার জন্য)',en:'Convert a colour PDF to grayscale'},
 accept:'application/pdf,.pdf',multiple:false,
 options:L=>`${fld('DPI',sel('gray-dpi',[['120','120'],['150','150'],['200','200',1],['300','300']]))}
  ${hintP(L('সৎ কথা: পৃষ্ঠা ছবি হিসেবে নতুন করে তৈরি হয়, তাই লেখা আর সিলেক্ট/সার্চ করা যাবে না।','Honest note: pages are rebuilt as images, so text will no longer be selectable/searchable.'))}`,
 async run(ctx){need(ctx);const file=ctx.files[0];
  const blob=await renderRebuild(ctx,file,{dpi:+ctx.opt('gray-dpi')||200,quality:0.88,grayscale:true});
  ctx.addDownload(blob,`${baseName(file.name)}-grayscale.pdf`);stat(ctx,file.size,blob.size);}};

const flattenTool={id:'flatten',cat:'pdf',icon:I.flatten,
 title:{bn:'ফর্ম ফ্ল্যাটেন',en:'Flatten PDF'},
 desc:{bn:'ফর্মের ঘর ও মন্তব্য স্থায়ী করে দিন',en:'Make form fields and annotations permanent'},
 accept:'application/pdf,.pdf',multiple:false,
 options:L=>`${checkBox('flat-render',L('ফর্ম না থাকলে ছবি হিসেবে নতুন করে তৈরি করুন','If there is no form, rebuild pages as images'))}
  ${hintP(L('ফর্ম থাকলে ঘরের লেখা পৃষ্ঠায় স্থায়ী হয়ে যাবে। ছবি হিসেবে তৈরি করলে লেখা সিলেক্ট করা যাবে না।','Form values become permanent page content. Rebuilding as images makes text unselectable.'))}`,
 async run(ctx){need(ctx);const file=ctx.files[0];const{PDFLib,doc}=await pdfLibDoc(file);
  let fields=0;try{fields=doc.getForm().getFields().length;}catch(e){}
  if(fields>0){try{doc.getForm().flatten();}catch(e){
    throw new Error(L('এই ফর্মটি ফ্ল্যাটেন করা যায়নি।','This form could not be flattened.'));}}
  let annots=0;
  doc.getPages().forEach(p=>{try{if(p.node.get(PDFLib.PDFName.of('Annots'))){
    p.node.delete(PDFLib.PDFName.of('Annots'));annots++;}}catch(e){}});
  if(fields===0&&annots===0&&ctx.checked('flat-render')){
   ctx.log(L('ফর্ম/মন্তব্য পাওয়া যায়নি — ছবি হিসেবে নতুন করে তৈরি হচ্ছে।','No form/annotations found — rebuilding pages as images.'));
   const blob=await renderRebuild(ctx,file,{dpi:200,quality:0.9});
   ctx.addDownload(blob,`${baseName(file.name)}-flattened.pdf`);stat(ctx,file.size,blob.size);return;}
  if(fields===0)ctx.log(L('কোনো ফর্মের ঘর পাওয়া যায়নি; শুধু মন্তব্য সরানো হয়েছে (যদি থাকে)।','No form fields found; only annotations were removed (if any).'));
  else ctx.log(L(`${fields}টি ফর্মের ঘর ফ্ল্যাটেন করা হয়েছে।`,`Flattened ${fields} form field(s).`));
  const blob=await saveBlob(doc,{useObjectStreams:true});
  ctx.addDownload(blob,`${baseName(file.name)}-flattened.pdf`);stat(ctx,file.size,blob.size);}};

const metaState={key:'',values:null};
const metadataTool={id:'metadata',cat:'pdf',icon:I.metadata,
 title:{bn:'মেটাডেটা',en:'Metadata'},
 desc:{bn:'শিরোনাম, লেখক ইত্যাদি দেখুন ও বদলান',en:'View and edit title, author and more'},
 accept:'application/pdf,.pdf',multiple:false,
 options:L=>`<div id="meta-info" class="hint" style="margin-bottom:10px"></div>
  ${fld(L('শিরোনাম','Title'),txt('meta-title'))}
  ${fld(L('লেখক','Author'),txt('meta-author'))}
  ${fld(L('বিষয়','Subject'),txt('meta-subject'))}
  ${fld(L('কীওয়ার্ড (কমা দিয়ে)','Keywords (comma separated)'),txt('meta-keywords'))}
  <div class="row2">${fld(L('তৈরিকারী (Creator)','Creator'),txt('meta-creator'))}
  ${fld(L('প্রযোজক (Producer)','Producer'),txt('meta-producer'))}</div>`,
 async init(root,ctx){const file=(ctx.files||[])[0];const info=$('#meta-info',root);
  if(!file){if(info)info.textContent=L('PDF বেছে নিলে তথ্য এখানে দেখাবে।','Choose a PDF to see its metadata.');return;}
  const fill=v=>{const set=(id,val)=>{const el=document.getElementById(id);if(el)el.value=val||'';};
   set('meta-title',v.title);set('meta-author',v.author);set('meta-subject',v.subject);
   set('meta-keywords',v.keywords);set('meta-creator',v.creator);set('meta-producer',v.producer);
   if(info)info.innerHTML=v.info;};
  if(fileKey(file)===metaState.key&&metaState.values){
   const t=document.getElementById('meta-title');
   if(t&&!t.value&&!document.getElementById('meta-author').value)fill(metaState.values);
   else if(info)info.innerHTML=metaState.values.info;
   return;}
  try{const{doc}=await pdfLibDoc(file);
   const safe=fn=>{try{return fn()||'';}catch(e){return '';}};
   const date=fn=>{try{const d=fn();return d?d.toLocaleString():'—';}catch(e){return '—';}};
   const v={title:safe(()=>doc.getTitle()),author:safe(()=>doc.getAuthor()),
    subject:safe(()=>doc.getSubject()),keywords:safe(()=>doc.getKeywords()),
    creator:safe(()=>doc.getCreator()),producer:safe(()=>doc.getProducer()),
    info:`${L('পৃষ্ঠা','Pages')}: <b>${doc.getPageCount()}</b> · ${L('আকার','Size')}: <b>${fmtBytes(file.size)}</b><br>`+
     `${L('তৈরি','Created')}: ${esc(date(()=>doc.getCreationDate()))} · ${L('বদলানো','Modified')}: ${esc(date(()=>doc.getModificationDate()))}`};
   metaState.key=fileKey(file);metaState.values=v;fill(v);
  }catch(e){if(info)info.textContent=L('এই PDF-এর মেটাডেটা পড়া যায়নি।','Could not read this PDF metadata.');}},
 async run(ctx){need(ctx);const file=ctx.files[0];const{doc}=await pdfLibDoc(file);
  doc.setTitle(ctx.opt('meta-title')||'');doc.setAuthor(ctx.opt('meta-author')||'');
  doc.setSubject(ctx.opt('meta-subject')||'');
  doc.setKeywords((ctx.opt('meta-keywords')||'').split(',').map(s=>s.trim()).filter(Boolean));
  doc.setCreator(ctx.opt('meta-creator')||'');doc.setProducer(ctx.opt('meta-producer')||'');
  doc.setModificationDate(new Date());
  const blob=await saveBlob(doc,{useObjectStreams:true});
  ctx.addDownload(blob,`${baseName(file.name)}-metadata.pdf`);stat(ctx,file.size,blob.size);}};

/* ================= compare / protect / unlock / repair ================= */
let cmpToken=0;
async function renderComparePreview(root,ctx){
 const box=document.getElementById('cmp-preview');if(!box)return;
 const files=ctx.files||[];
 if(files.length<2){box.innerHTML=hintP(L('দুটি PDF বেছে নিলে পাশাপাশি প্রিভিউ দেখাবে।','Choose two PDFs for a side-by-side preview.'));return;}
 const token=++cmpToken;const pageEl=document.getElementById('cmp-page');
 const pageNo=Math.max(1,pageEl?+pageEl.value||1:1);
 box.innerHTML=hintP(L('প্রিভিউ লোড হচ্ছে…','Loading preview…'));
 try{const imgs=[];
  for(const f of files.slice(0,2)){const{doc}=await pdfJsDoc(f);
   const idx=Math.min(pageNo,doc.numPages)-1;
   const{canvas}=await renderPage(doc,idx,{targetW:340});
   imgs.push({name:f.name,src:canvas.toDataURL('image/jpeg',0.75),page:idx+1,total:doc.numPages});}
  if(token!==cmpToken)return;
  box.innerHTML=`<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">`+imgs.map(im=>
   `<figure style="margin:0"><img src="${im.src}" alt="" style="width:100%;border-radius:8px;border:1px solid var(--border,#ddd)">
    <figcaption class="hint" style="word-break:break-all">${esc(im.name)} · ${L('পৃষ্ঠা','Page')} ${im.page}/${im.total}</figcaption></figure>`).join('')+'</div>';
 }catch(e){if(token===cmpToken)box.innerHTML=hintP(L('প্রিভিউ দেখানো যায়নি।','Could not show preview.'));}}
const compareTool={id:'compare',cat:'pdf',icon:I.compare,
 title:{bn:'দুটি PDF তুলনা',en:'Compare PDFs'},
 desc:{bn:'পৃষ্ঠা, আকার ও লেখার পার্থক্য দেখুন',en:'Compare pages, size and text differences'},
 accept:'application/pdf,.pdf',multiple:true,
 options:L=>`${fld(L('তুলনার পৃষ্ঠা নম্বর','Page to compare'),numIn('cmp-page',1,1,100000))}
  <div id="cmp-preview"></div>
  ${hintP(L('ঠিক দুটি PDF বেছে নিন। লেখার পার্থক্য লাইন ধরে গোনা হয়।','Choose exactly two PDFs. Text differences are counted line by line.'))}`,
 init(root,ctx){const inp=$('#cmp-page',root);
  if(inp&&!inp.dataset.bound){inp.dataset.bound='1';
   inp.addEventListener('change',()=>renderComparePreview(root,ctx));}
  renderComparePreview(root,ctx);},
 async run(ctx){need(ctx,2,L('তুলনার জন্য দুটি PDF বেছে নিন।','Choose two PDFs to compare.'));
  const files=ctx.files.slice(0,2);if(ctx.files.length>2)ctx.log(L('প্রথম দুটি ফাইল তুলনা করা হচ্ছে।','Comparing the first two files.'));
  const infos=[];
  for(const f of files){let meta={};
   try{const{doc}=await pdfLibDoc(f);const safe=fn=>{try{return fn()||'—';}catch(e){return '—';}};
    meta={pages:doc.getPageCount(),title:safe(()=>doc.getTitle()),author:safe(()=>doc.getAuthor())};}
   catch(e){meta={pages:'?',title:'—',author:'—'};}
   infos.push({file:f,...meta});}
  const row=(label,a,b)=>`<tr><td style="padding:6px;border-bottom:1px solid var(--border,#ddd)"><b>${label}</b></td>
   <td style="padding:6px;border-bottom:1px solid var(--border,#ddd);word-break:break-all">${esc(a)}</td>
   <td style="padding:6px;border-bottom:1px solid var(--border,#ddd);word-break:break-all">${esc(b)}</td></tr>`;
  ctx.addPreview(`<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:14px">
   <tr><th style="text-align:left;padding:6px"></th><th style="text-align:left;padding:6px">${esc(files[0].name)}</th><th style="text-align:left;padding:6px">${esc(files[1].name)}</th></tr>
   ${row(L('পৃষ্ঠা','Pages'),infos[0].pages,infos[1].pages)}
   ${row(L('আকার','Size'),fmtBytes(files[0].size),fmtBytes(files[1].size))}
   ${row(L('শিরোনাম','Title'),infos[0].title,infos[1].title)}
   ${row(L('লেখক','Author'),infos[0].author,infos[1].author)}</table></div>`);
  const texts=[];
  for(const f of files)texts.push(await extractText(ctx,f));
  const maxPages=Math.max(texts[0].total,texts[1].total);let totAdd=0,totRem=0;const rows=[];
  const countLines=t=>{const m=new Map();(t?t.split('\n'):[]).forEach(s=>{s=s.trim();if(s)m.set(s,(m.get(s)||0)+1);});return m;};
  for(let i=0;i<maxPages;i++){const a=countLines(texts[0].pages[i]&&texts[0].pages[i].text);
   const b=countLines(texts[1].pages[i]&&texts[1].pages[i].text);
   let add=0,rem=0;
   b.forEach((n,s)=>{add+=Math.max(0,n-(a.get(s)||0));});
   a.forEach((n,s)=>{rem+=Math.max(0,n-(b.get(s)||0));});
   totAdd+=add;totRem+=rem;
   if(add||rem)rows.push(`<tr><td style="padding:5px;border-bottom:1px solid var(--border,#ddd)">${L('পৃষ্ঠা','Page')} ${i+1}</td>
    <td style="padding:5px;border-bottom:1px solid var(--border,#ddd)">+${add} ${L('লাইন','lines')}</td>
    <td style="padding:5px;border-bottom:1px solid var(--border,#ddd)">−${rem} ${L('লাইন','lines')}</td></tr>`);}
  ctx.addPreview(rows.length
   ?`<p><b>${L('লেখার পার্থক্য','Text differences')}:</b> +${totAdd} / −${totRem} ${L('লাইন','lines')}</p>
     <div style="overflow-x:auto;max-height:300px;overflow-y:auto"><table style="width:100%;border-collapse:collapse;font-size:14px">${rows.join('')}</table></div>`
   :`<p><b>${L('লেখায় কোনো পার্থক্য পাওয়া যায়নি।','No text differences found.')}</b></p>`);
  const pageNo=Math.max(1,ctx.num('cmp-page',1));const imgs=[];
  for(const f of files){const{doc}=await pdfJsDoc(f);
   const idx=Math.min(pageNo,doc.numPages)-1;
   const{canvas}=await renderPage(doc,idx,{targetW:520});
   imgs.push({name:f.name,src:canvas.toDataURL('image/jpeg',0.8),page:idx+1});}
  ctx.addPreview(`<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">`+imgs.map(im=>
   `<figure style="margin:0"><img src="${im.src}" alt="" style="width:100%;border-radius:8px;border:1px solid var(--border,#ddd)">
    <figcaption class="hint" style="word-break:break-all">${esc(im.name)} · ${L('পৃষ্ঠা','Page')} ${im.page}</figcaption></figure>`).join('')+'</div>');
  ctx.progress(100,L('শেষ','Done'));}};

const bytesHasEncrypt=async blob=>{const t=new TextDecoder('latin1').decode(await blob.arrayBuffer());
 return t.includes('/Encrypt');};
const protectTool={id:'protect',cat:'pdf',icon:I.lock,
 title:{bn:'পাসওয়ার্ড দিন',en:'Protect PDF'},
 desc:{bn:'পাসওয়ার্ড ও অনুমতি দিয়ে সুরক্ষিত করুন',en:'Encrypt with a password and permissions'},
 accept:'application/pdf,.pdf',multiple:false,
 options:L=>`
  ${fld(L('খোলার পাসওয়ার্ড','Open password'),txt('prot-user','','','password'))}
  ${fld(L('মালিকের পাসওয়ার্ড (ঐচ্ছিক)','Owner password (optional)'),txt('prot-owner','','','password'),
    L('খালি রাখলে খোলার পাসওয়ার্ডই মালিকের পাসওয়ার্ড হবে।','If empty, the open password is also the owner password.'))}
  ${checkBox('prot-print',L('ছাপানো যাবে','Allow printing'),true)}
  ${checkBox('prot-copy',L('লেখা কপি করা যাবে','Allow copying text'),true)}
  ${checkBox('prot-modify',L('বদলানো যাবে','Allow modifying'))}
  ${hintP(L('পাসওয়ার্ড ভুলে গেলে ফাইল আর খোলা যাবে না — সাবধানে রাখুন।','If you forget the password the file cannot be opened — keep it safe.'))}`,
 async run(ctx){need(ctx);const file=ctx.files[0];
  const user=ctx.opt('prot-user')||'';const owner=(ctx.opt('prot-owner')||'')||user;
  if(!user)throw new Error(L('খোলার পাসওয়ার্ড লিখুন।','Enter an open password.'));
  const{doc}=await pdfLibDoc(file);
  if(typeof doc.encrypt!=='function')
   throw new Error(L('এই ব্রাউজারে এনক্রিপশন লাইব্রেরি পাওয়া যায়নি, তাই পাসওয়ার্ড দেওয়া যাচ্ছে না।','Encryption library unavailable in this browser, so the PDF cannot be protected.'));
  doc.encrypt({userPassword:user,ownerPassword:owner,permissions:{
   printing:ctx.checked('prot-print')?'highResolution':false,
   modifying:ctx.checked('prot-modify'),copying:ctx.checked('prot-copy'),
   annotating:false,fillingForms:false,contentAccessibility:true,documentAssembly:false}});
  const blob=await saveBlob(doc);
  if(!(await bytesHasEncrypt(blob)))
   throw new Error(L('এনক্রিপশন সফল হয়নি — ফাইলটি সুরক্ষিত হয়নি।','Encryption did not take effect — the file is not protected.'));
  ctx.addDownload(blob,`${baseName(file.name)}-protected.pdf`);stat(ctx,file.size,blob.size);
  ctx.log(L('AES-256 এনক্রিপশন দিয়ে সুরক্ষিত করা হয়েছে।','Protected with AES-256 encryption.'));}};

const unlockTool={id:'unlock',cat:'pdf',icon:I.unlock,
 title:{bn:'পাসওয়ার্ড খুলুন',en:'Unlock PDF'},
 desc:{bn:'জানা পাসওয়ার্ড দিয়ে সুরক্ষা তুলে দিন',en:'Remove protection with the known password'},
 accept:'application/pdf,.pdf',multiple:false,
 options:L=>`${fld(L('PDF-এর পাসওয়ার্ড','PDF password'),txt('unlock-pass','','','password'))}
  ${hintP(L('শুধু নিজের বা অনুমতি পাওয়া ফাইলের পাসওয়ার্ড খুলুন। সরাসরি খোলা না গেলে পৃষ্ঠা ছবি হিসেবে তৈরি হবে এবং লেখার স্তর থাকবে না।','Only unlock files you own or may access. If direct unlocking fails, pages are rebuilt as images and the text layer is lost.'))}`,
 async run(ctx){need(ctx);const file=ctx.files[0];const pass=ctx.opt('unlock-pass')||'';
  let blob=null;
  try{const PDFLib=await getPdfLib();const bytes=await file.arrayBuffer();
   const doc=await PDFLib.PDFDocument.load(bytes,{password:pass,ignoreEncryption:false});
   const saved=await saveBlob(doc,{useObjectStreams:true});
   if(!(await bytesHasEncrypt(saved)))blob=saved;
   else ctx.log(L('সরাসরি খোলা যায়নি — ছবি হিসেবে নতুন করে তৈরি হচ্ছে।','Direct unlock did not remove encryption — rebuilding as images.'));
  }catch(e){ctx.log(L('সরাসরি খোলা যায়নি — বিকল্প পদ্ধতি চেষ্টা হচ্ছে।','Direct unlock failed — trying the fallback method.'));}
  if(!blob){try{blob=await renderRebuild(ctx,file,{dpi:200,quality:0.9,password:pass});}
   catch(e){throw new Error(L('পাসওয়ার্ড ভুল হতে পারে, অথবা ফাইলটি নষ্ট।','The password may be wrong, or the file is damaged.'));}
   ctx.log(L('পৃষ্ঠা ছবি হিসেবে তৈরি হয়েছে; লেখা সিলেক্ট/সার্চ করা যাবে না।','Pages were rebuilt as images; text is not selectable/searchable.'));}
  ctx.addDownload(blob,`${baseName(file.name)}-unlocked.pdf`);stat(ctx,file.size,blob.size);}};

const repairTool={id:'repair',cat:'pdf',icon:I.repair,
 title:{bn:'PDF মেরামত',en:'Repair PDF'},
 desc:{bn:'নষ্ট PDF থেকে পৃষ্ঠা উদ্ধার করুন',en:'Recover pages from a damaged PDF'},
 accept:'application/pdf,.pdf',multiple:false,
 options:L=>hintP(L('পড়া যায় এমন পৃষ্ঠাগুলো নতুন ফাইলে কপি করা হয়। মারাত্মকভাবে নষ্ট ফাইলের সব পৃষ্ঠা ফিরে নাও আসতে পারে।','Readable pages are copied into a fresh file. Severely damaged files may not recover every page.')),
 async run(ctx){need(ctx);const file=ctx.files[0];
  let recovered=0,failed=0,total=0,blob=null;
  try{const{PDFLib,doc}=await pdfLibDoc(file);total=doc.getPageCount();warnLarge(ctx,file,total);
   const out=await PDFLib.PDFDocument.create();
   for(let i=0;i<total;i++){check(ctx);
    try{const[page]=await out.copyPages(doc,[i]);out.addPage(page);recovered++;}
    catch(e){failed++;}
    ctx.progress(Math.round((i+1)/Math.max(1,total)*90),`${i+1}/${total}`);await tick();}
   if(recovered)blob=await saveBlob(out,{useObjectStreams:true});
  }catch(e){ctx.log(L('সরাসরি পড়া যায়নি — ছবি হিসেবে উদ্ধারের চেষ্টা হচ্ছে।','Direct reading failed — trying image-based recovery.'));}
  if(!blob){try{blob=await renderRebuild(ctx,file,{dpi:200,quality:0.9});
    const{doc}=await pdfJsDoc(file);total=doc.numPages;recovered=total;failed=0;
    ctx.log(L('পৃষ্ঠা ছবি হিসেবে উদ্ধার হয়েছে; লেখার স্তর নেই।','Pages recovered as images; no text layer.'));}
   catch(e){throw new Error(L('এই ফাইলটি উদ্ধার করা যায়নি — খুব বেশি নষ্ট হতে পারে।','This file could not be recovered — it may be too badly damaged.'));}}
  ctx.addDownload(blob,`${baseName(file.name)}-repaired.pdf`);stat(ctx,file.size,blob.size);
  ctx.addStat(`<b>${L('উদ্ধার হয়েছে','Recovered')}:</b> ${recovered}/${total||recovered} ${L('পৃষ্ঠা','pages')}${failed?` · ${failed} ${L('পৃষ্ঠা বাদ গেছে','page(s) skipped')}`:''}`);}};

/* ================= convert: text / html / word / excel / ocr ================= */
const pdfToTextTool={id:'pdf-to-text',cat:'convert',icon:I.txt,
 title:{bn:'PDF থেকে লেখা',en:'PDF to Text'},
 desc:{bn:'সব লেখা .txt ফাইলে বের করুন',en:'Extract all text to a .txt file'},
 accept:'application/pdf,.pdf',multiple:false,
 options:L=>hintP(L('স্ক্যান করা ছবির PDF-এ লেখা থাকে না — সেক্ষেত্রে OCR টুল ব্যবহার করুন।','Scanned-image PDFs contain no text — use the OCR tool for those.')),
 async run(ctx){need(ctx);const file=ctx.files[0];
  const{pages,total}=await extractText(ctx,file);
  const text=pages.map((p,i)=>`--- ${L('পৃষ্ঠা','Page')} ${i+1} ---\n${p.text}`).join('\n\n');
  if(!pages.some(p=>p.text.trim()))
   ctx.log(L('কোনো লেখা পাওয়া যায়নি — এটি স্ক্যান করা PDF হতে পারে, OCR চেষ্টা করুন।','No text found — this may be a scanned PDF; try OCR.'));
  textPreview(ctx,text);
  ctx.addDownload(new Blob([text],{type:'text/plain;charset=utf-8'}),`${baseName(file.name)}.txt`);
  ctx.log(L(`${total} পৃষ্ঠা থেকে লেখা বের করা হয়েছে।`,`Extracted text from ${total} page(s).`));
  ctx.progress(100,L('শেষ','Done'));}};

const pdfToHtmlTool={id:'pdf-to-html',cat:'convert',icon:I.html,
 title:{bn:'PDF থেকে HTML',en:'PDF to HTML'},
 desc:{bn:'ওয়েবপেজ (.html) হিসেবে সেভ করুন',en:'Save as a web page (.html)'},
 accept:'application/pdf,.pdf',multiple:false,
 options:L=>hintP(L('লাইন অনুযায়ী অনুচ্ছেদ তৈরি হয়; আসল সাজসজ্জা হুবহু থাকবে না।','Paragraphs are built line by line; original layout is approximated.')),
 async run(ctx){need(ctx);const file=ctx.files[0];
  const{pages}=await extractText(ctx,file);
  const body=pages.map((p,i)=>`<section><h2>${L('পৃষ্ঠা','Page')} ${i+1}</h2>`+
   p.lines.map(l=>{const size=Math.round(Math.min(32,Math.max(11,l.size)));
    const tag=l.size>=17?'h3':'p';
    return `<${tag} style="font-size:${size}px">${esc(l.text)}</${tag}>`;}).join('\n')+'</section>').join('\n');
  const html=`<!DOCTYPE html>\n<html lang="${state.lang==='bn'?'bn':'en'}"><head><meta charset="utf-8">`+
   `<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(baseName(file.name))}</title>`+
   `<style>body{font-family:system-ui,sans-serif;max-width:800px;margin:24px auto;padding:0 16px;line-height:1.6}`+
   `section{border-bottom:1px solid #ddd;padding:16px 0}h2{color:#666;font-size:15px}</style></head><body>${body}</body></html>`;
  ctx.addPreview(`<pre style="white-space:pre-wrap;word-break:break-word;max-height:260px;overflow:auto;font-size:12px">${esc(html.slice(0,3000))}${html.length>3000?'…':''}</pre>`);
  ctx.addDownload(new Blob([html],{type:'text/html;charset=utf-8'}),`${baseName(file.name)}.html`);
  ctx.progress(100,L('শেষ','Done'));}};

const wordModeOpts=(L,prefix)=>`
  ${fld(L('রূপান্তরের ধরন','Conversion mode'),seg(prefix+'-mode',[
    ['local',L('Pro Local (ফ্রি, প্রাইভেট)','Pro Local (free, private)'),1],
    ['ai',L('AI (Gemini/Groq/OpenRouter)','AI (Gemini/Groq/OpenRouter)')],
    ['ocr',L('OCR জোর করে','Force OCR')]]))}
  <div id="${prefix}-ai-note" class="hint" hidden></div>`;
function wordModeInit(prefix){
 return (root)=>{
  const note=document.getElementById(prefix+'-ai-note');
  const update=()=>{
   const mode=document.querySelector(`input[name="${prefix}-mode"]:checked`)?.value||'local';
   if(!note)return;
   if(mode!=='ai'){note.hidden=true;note.innerHTML='';return;}
   note.hidden=false;
   const provs=getActiveAiProviders();
   const n=countAiKeys();
   note.innerHTML=n
    ? L(`✅ ${provs.map(p=>p.name).join(' → ')} — মোট ${n}টি key সেভ করা আছে। একটির কোটা শেষ হলে নিজে থেকেই পরের key/provider চলবে। AI মোডে পৃষ্ঠার ছবি ওই provider-এর সার্ভারে যাবে।`,
        `✅ ${provs.map(p=>p.name).join(' → ')} — ${n} key(s) saved. When one quota ends, the next key/provider is used automatically. In AI mode page images go to that provider's server.`)
    : L(`AI মোডের জন্য ফ্রি API key লাগবে — <a href="#/settings">Settings-এ key বসান</a> (Gemini, Groq, OpenRouter — যতগুলো দেবেন, একটি শেষ হলে আরেকটি চলবে)। key শুধু আপনার ফোনেই থাকবে। অথবা Pro Local মোড ব্যবহার করুন — key ছাড়াই চলবে।`,
        `AI mode needs a free API key — <a href="#/settings">add keys in Settings</a> (Gemini, Groq, OpenRouter — add several and failover is automatic). Keys stay only on your phone. Or use Pro Local mode — no key needed.`);
  };
  document.querySelectorAll(`input[name="${prefix}-mode"]`).forEach(r=>r.addEventListener('change',update));
  update();
 };
}
function wordReport(ctx,r,unit){
 const rep=r.report,st=r.stats;
 if(rep.diag)ctx.log('ℹ️ '+rep.diag);
 ctx.addStat(`<b>${L('রিপোর্ট','Report')}:</b> ${rep.pages} ${unit} · ${st.paragraphs} ${L('অনুচ্ছেদ','paragraphs')} · `+
  `${st.headings} ${L('শিরোনাম','headings')} · ${st.tables} ${L('টেবিল','tables')} · ${st.images} ${L('ছবি','images')}`+
  (rep.aiPages?` · ${rep.aiPages} ${L('AI পৃষ্ঠা','AI pages')}${rep.aiProviders&&Object.keys(rep.aiProviders).length?' ('+Object.entries(rep.aiProviders).map(([k,v])=>k+': '+v).join(', ')+')':''}`:'')+
  (rep.ocrPages.length?` · OCR: ${rep.ocrPages.join(', ')}`:'')+
  (rep.fallbackPages.length?` · ${L('লোকালে ফিরেছে','local fallback')}: ${rep.fallbackPages.join(', ')}`:''));
 if(r.previewText.trim())textPreview(ctx,r.previewText.slice(0,30000));
}
const pdfToWordTool={id:'pdf-to-word',cat:'convert',icon:I.word,
 title:{bn:'PDF থেকে Word',en:'PDF to Word'},
 desc:{bn:'লেআউটসহ Word — শিরোনাম, টেবিল, ছবি, বাংলা; বড় ফাইলও চলবে',en:'Layout-aware Word — headings, tables, images, Bangla; big files OK'},
 accept:'application/pdf,.pdf',multiple:false,
 options:L=>`
  ${wordModeOpts(L,'pw')}
  ${pagesFld(L,'pw-pages',L('বড় ফাইলে অংশে অংশে করলে ফোনে হালকা হবে।','For big files, converting in parts is lighter on the phone.'))}
  ${checkBox('pw-breaks',L('প্রতি PDF পৃষ্ঠায় Word-এ পৃষ্ঠা ভাঙুন','Page break between PDF pages'),true)}
  ${checkBox('pw-images',L('PDF-এর ছবি Word-এ রাখুন','Keep PDF images in Word'),true)}
  ${hintP(L('Pro Local: শিরোনাম, বোল্ড, লিস্ট, টেবিল, ছবি ও কলাম চিনে সাজানো হয়; স্ক্যান করা পৃষ্ঠায় নিজে থেকেই OCR (বাংলা+ইংরেজি) চলবে। সব কাজ ফোনেই হয়, ফাইল কোথাও যায় না। AI মোড: সবচেয়ে ভালো মান; Gemini/Groq/OpenRouter-এর key দিলে একটির কোটা শেষ হলে আরেকটি নিজে চলবে, তবে পৃষ্ঠার ছবি ওই provider-এ যাবে এবং ইন্টারনেট লাগবে। জটিল ম্যাগাজিন-লেআউট হুবহু নাও মিলতে পারে।',
   'Pro Local detects headings, bold, lists, tables, images and columns; scanned pages auto-OCR (Bangla+English). Everything stays on your phone. AI mode gives the best quality; add Gemini/Groq/OpenRouter keys for automatic failover, but page images go to that provider and internet is needed. Complex magazine layouts are approximate.'))}`,
 init:wordModeInit('pw'),
 async run(ctx){need(ctx);const file=ctx.files[0];
  const mode=ctx.radio('pw-mode')||'local';
  let r;
  try{
   r=await convertPdfToWord(ctx,file,{mode,pageRange:ctx.opt('pw-pages'),
    pageBreaks:ctx.checked('pw-breaks'),includeImages:ctx.checked('pw-images')});
  }catch(e){
   if(e.code==='NO_KEY')throw new Error(L('AI মোডের জন্য আগে Settings-এ ফ্রি API key বসান (Gemini/Groq/OpenRouter), অথবা Pro Local মোড বেছে নিন — key ছাড়াই চলবে।',
    'For AI mode, add a free API key in Settings first (Gemini/Groq/OpenRouter), or choose Pro Local mode — no key needed.'));
   throw e;
  }
  ctx.addDownload(r.blob,`${baseName(file.name)}.docx`);stat(ctx,file.size,r.blob.size);
  wordReport(ctx,r,L('পৃষ্ঠা','pages'));
  ctx.progress(100,L('শেষ','Done'));}};

const imageToWordTool={id:'image-to-word',cat:'convert',icon:I.word,
 title:{bn:'ছবি থেকে Word',en:'Image to Word'},
 desc:{bn:'JPG/PNG ছবি থেকে সম্পাদনাযোগ্য Word — OCR বা AI',en:'Editable Word from JPG/PNG images — OCR or AI'},
 accept:'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp',multiple:true,
 options:L=>`
  ${wordModeOpts(L,'iw')}
  ${checkBox('iw-embed',L('আসল ছবিটাও Word-এ রাখুন','Also embed the original image'))}
  ${checkBox('iw-breaks',L('প্রতি ছবিতে পৃষ্ঠা ভাঙুন','Page break between images'),true)}
  ${hintP(L('একসঙ্গে অনেক ছবি দেওয়া যাবে — প্রতি ছবি এক পৃষ্ঠা হবে। Pro Local মোডে OCR (বাংলা+ইংরেজি) দিয়ে লেখা তোলা হয়; AI মোডে (Gemini/Groq/OpenRouter) টেবিলসহ সবচেয়ে ভালো মান পাওয়া যায়, তবে ছবি ওই provider-এ যাবে।',
   'Add many images at once — each becomes a page. Pro Local uses OCR (Bangla+English); AI mode (Gemini/Groq/OpenRouter) gives the best quality including tables, but images go to that provider.'))}`,
 init:wordModeInit('iw'),
 async run(ctx){need(ctx);
  const mode=ctx.radio('iw-mode')==='ocr'?'local':(ctx.radio('iw-mode')||'local');
  let r;
  try{
   r=await convertImagesToWord(ctx,ctx.files,{mode,
    pageBreaks:ctx.checked('iw-breaks'),embedOriginal:ctx.checked('iw-embed')});
  }catch(e){
   if(e.code==='NO_KEY')throw new Error(L('AI মোডের জন্য আগে Settings-এ ফ্রি API key বসান (Gemini/Groq/OpenRouter), অথবা Pro Local মোড বেছে নিন — key ছাড়াই চলবে।',
    'For AI mode, add a free API key in Settings first (Gemini/Groq/OpenRouter), or choose Pro Local mode — no key needed.'));
   throw e;
  }
  const name=ctx.files.length===1?`${baseName(ctx.files[0].name)}.docx`:'ALM-APP-images-to-word.docx';
  ctx.addDownload(r.blob,name);
  wordReport(ctx,r,L('ছবি','images'));
  ctx.progress(100,L('শেষ','Done'));}};

const pdfToExcelTool={id:'pdf-to-excel',cat:'convert',icon:I.excel,
 title:{bn:'PDF থেকে Excel',en:'PDF to Excel'},
 desc:{bn:'টেবিলের লেখা .xlsx শিটে তুলুন',en:'Extract table text into an .xlsx sheet'},
 accept:'application/pdf,.pdf',multiple:false,
 options:L=>hintP(L('বড় ফাঁক দেখে কলাম আলাদা করা হয়; জটিল টেবিলে কিছু ঘর মিলে যেতে পারে।','Columns are split at large gaps; complex tables may merge some cells.')),
 async run(ctx){need(ctx);const file=ctx.files[0];
  const{pages}=await extractText(ctx,file);const XLSX=await getXLSX();
  const wb=XLSX.utils.book_new();
  const pageRows=pages.map(p=>p.lines.map(l=>l.cells.length?l.cells:[l.text]));
  if(pages.length<=30){pageRows.forEach((rows,i)=>{
    XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows.length?rows:[['']]),`Page ${i+1}`);});}
  else{const rows=[];pageRows.forEach((r,i)=>{rows.push([`--- Page ${i+1} ---`],...r,[]);});
   XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'PDF');}
  const out=XLSX.write(wb,{bookType:'xlsx',type:'array'});
  const blob=new Blob([out],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const previewRows=(pageRows[0]||[]).slice(0,12);
  if(previewRows.length)ctx.addPreview(`<div style="overflow-x:auto"><table style="border-collapse:collapse;font-size:13px">`+
   previewRows.map(r=>'<tr>'+r.map(c=>`<td style="border:1px solid var(--border,#ddd);padding:5px 8px">${esc(c)}</td>`).join('')+'</tr>').join('')+
   `</table></div><p class="hint">${L('প্রথম পৃষ্ঠার শুরুটা দেখানো হয়েছে।','Showing the start of page 1.')}</p>`);
  ctx.addDownload(blob,`${baseName(file.name)}.xlsx`);stat(ctx,file.size,blob.size);
  ctx.progress(100,L('শেষ','Done'));}};

const ocrTool={id:'ocr',cat:'convert',icon:I.ocr,
 title:{bn:'OCR — ছবি থেকে লেখা',en:'OCR — Image to Text'},
 desc:{bn:'স্ক্যান/ছবি থেকে বাংলা ও ইংরেজি লেখা তুলুন',en:'Read Bangla and English text from scans'},
 accept:'application/pdf,.pdf,image/*',multiple:true,
 options:L=>`
  <div class="row2">${fld(L('ভাষা','Language'),sel('ocr-lang',[['eng+ben',L('বাংলা + ইংরেজি','Bangla + English'),1],['ben',L('শুধু বাংলা','Bangla only')],['eng',L('শুধু ইংরেজি','English only')]]))}
  ${fld(L('PDF-এর DPI','PDF DPI'),sel('ocr-dpi',[['200','200'],['300','300',1],['400','400']]))}</div>
  ${hintP(L('প্রথমবার ভাষার ডেটা (কয়েক MB) ইন্টারনেট থেকে নামবে; পরে ব্রাউজারে জমা থাকতে পারে। পরিষ্কার, সোজা স্ক্যানে ফল ভালো হয়।','First run downloads language data (a few MB) over the internet; it may then stay cached. Clear, straight scans work best.'))}`,
 async run(ctx){need(ctx);const Tesseract=await getTesseract();
  const lang=ctx.opt('ocr-lang')||'eng+ben';const dpi=+ctx.opt('ocr-dpi')||300;
  const jobs=[];
  for(const f of ctx.files){
   if(/pdf/i.test(f.type)||/\.pdf$/i.test(f.name)){const{doc}=await pdfJsDoc(f);
    warnLarge(ctx,f,doc.numPages);
    for(let i=0;i<doc.numPages;i++)jobs.push({file:f,doc,page:i,label:`${f.name} · ${L('পৃষ্ঠা','Page')} ${i+1}`});}
   else jobs.push({file:f,label:f.name});}
  if(!jobs.length)throw new Error(L('কোনো ফাইল পাওয়া যায়নি।','No files found.'));
  const parts=[];
  for(let j=0;j<jobs.length;j++){check(ctx);const job=jobs[j];
   let image=job.file;
   if(job.doc){const{canvas}=await renderPage(job.doc,job.page,{dpi});image=canvas;}
   const base=j/jobs.length*100,span=100/jobs.length;
   const{data}=await Tesseract.recognize(image,lang,{logger:m=>{
    if(m&&typeof m.progress==='number')
     ctx.progress(Math.round(base+m.progress*span),`${job.label} — ${m.status||''}`);}});
   parts.push(`--- ${job.label} ---\n${(data.text||'').trim()}`);
   ctx.progress(Math.round((j+1)/jobs.length*100),job.label);await tick();}
  const text=parts.join('\n\n');
  textPreview(ctx,text);
  ctx.addDownload(new Blob([text],{type:'text/plain;charset=utf-8'}),
   `${baseName(ctx.files[0].name)}-ocr.txt`);
  ctx.progress(100,L('শেষ','Done'));}};

/* ================= compress ================= */
const PRESETS={extreme:{dpi:90,q:0.5},high:{dpi:120,q:0.65},balanced:{dpi:150,q:0.75},
 standard:{dpi:200,q:0.85}};
async function losslessSave(file,strip){
 const{doc}=await pdfLibDoc(file);
 if(strip){doc.setTitle('');doc.setAuthor('');doc.setSubject('');doc.setKeywords([]);
  doc.setCreator('');doc.setProducer('ALM-APP');}
 return saveBlob(doc,{useObjectStreams:true});}
async function pageKinds(jsDoc,total){
 // Classify pages: text/vector pages keep their vector form (crisp text,
 // selectable); image/scan pages get MozJPEG re-encoding.
 const kinds=[];
 for(let i=0;i<total;i++){
  try{
   const page=await jsDoc.getPage(i+1);
   const tc=await page.getTextContent();
   const chars=tc.items.reduce((s,it)=>s+(it.str?it.str.trim().length:0),0);
   let images=0;
   try{const ops=await page.getOperatorList();
    const OPS=jsDoc._pdfInfo?null:null;
    for(const fn of ops.fnArray){if(fn===85||fn===86||fn===87)images++;} // paintImageXObject etc.
   }catch(e){}
   kinds.push(chars>350&&images<=2?'text':'image');
   if(page.cleanup)page.cleanup();
  }catch(e){kinds.push('image');}
 }
 return kinds;}
function isGrayish(canvas){
 try{const c=makeCanvas(64,Math.max(8,Math.round(64*canvas.height/canvas.width)));
  const x=c.getContext('2d');x.drawImage(canvas,0,0,c.width,c.height);
  const d=x.getImageData(0,0,c.width,c.height).data;let sat=0,n=0;
  for(let i=0;i<d.length;i+=16){const mx=Math.max(d[i],d[i+1],d[i+2]),mn=Math.min(d[i],d[i+1],d[i+2]);
   sat+=(mx-mn)/255;n++;}
  return n&&sat/n<0.035;}catch(e){return false;}}
async function compressCore(ctx,file,{dpi,quality,targetBytes=0,strip=false,losslessOnly=false,onProg=null}={}){
 const prog=(p,label)=>{if(onProg)onProg(p,label);else ctx.progress(p,label);};
 let lossless=null,meta={strip};
 try{const{doc}=await pdfLibDoc(file);
  if(!strip){meta.title=doc.getTitle()||'';meta.author=doc.getAuthor()||'';}}catch(e){}
 try{lossless=await losslessSave(file,strip);}catch(e){
  ctx.log(L('সরাসরি পুনঃসেভ করা যায়নি (এনক্রিপ্ট করা হতে পারে)।','Direct re-save failed (the file may be encrypted).'));}
 if(losslessOnly){if(!lossless)throw new Error(L('এই ফাইলটি পুনঃসেভ করা যায়নি।','This file could not be re-saved.'));
  return{blob:lossless,method:'lossless',targetMet:!targetBytes||lossless.size<=targetBytes,
   strategy:L('মান না কমিয়ে পুনঃসেভ (লসলেস)','Lossless re-save')};}
 if(targetBytes&&lossless&&lossless.size<=targetBytes)
  return{blob:lossless,method:'lossless',targetMet:true,
   strategy:L('মান না কমিয়ে পুনঃসেভেই টার্গেট হয়েছে','Target reached losslessly')};
 const PDFLib=await getPdfLib();const{doc:jsDoc}=await pdfJsDoc(file);
 const total=jsDoc.numPages;warnLarge(ctx,file,total);
 const kinds=await pageKinds(jsDoc,total);
 const textPages=kinds.filter(k=>k==='text').length;
 // Hybrid assembly: copied vector text pages + MozJPEG image pages.
 async function buildHybrid(canvases,sizes,q,useText){
  const doc=await PDFLib.PDFDocument.create();
  let src=null;
  if(useText&&textPages){try{src=(await pdfLibDoc(file)).doc;}catch(e){src=null;}}
  const copied={};
  if(src){const idx=kinds.map((k,i)=>k==='text'?i:-1).filter(i=>i>=0);
   try{const pages=await doc.copyPages(src,idx);idx.forEach((pi,j)=>copied[pi]=pages[j]);}
   catch(e){for(const k in copied)delete copied[k];}}
  for(let i=0;i<total;i++){
   if(copied[i]){doc.addPage(copied[i]);continue;}
   const{blob}=await encodePro(canvases[i],'jpg',q,{effort:2,pdfSafe:true});
   const img=await doc.embedJpg(await blob.arrayBuffer());
   const page=doc.addPage([sizes[i][0],sizes[i][1]]);
   page.drawImage(img,{x:0,y:0,width:sizes[i][0],height:sizes[i][1]});}
  if(meta.strip){doc.setTitle('');doc.setAuthor('');doc.setSubject('');doc.setKeywords([]);
   doc.setCreator('');doc.setProducer('ALM-APP');}
  else{if(meta.title)doc.setTitle(meta.title);if(meta.author)doc.setAuthor(meta.author);}
  return saveBlob(doc,{useObjectStreams:true});}
 async function renderAll(curDpi){
  const canvases=[],sizes=[];
  for(let i=0;i<total;i++){check(ctx);
   const r=await renderPage(jsDoc,i,{dpi:curDpi});
   if(kinds[i]==='image'&&isGrayish(r.canvas))grayCanvas(r.canvas);
   canvases.push(r.canvas);sizes.push([r.pageW,r.pageH]);
   prog(Math.round((i+1)/total*40),L(`পৃষ্ঠা ${i+1}/${total} (${curDpi} DPI)`,`Page ${i+1}/${total} (${curDpi} DPI)`));
   await tick();}
  return{canvases,sizes};}
 let curDpi=dpi,best=null,bestUnder=null;
 const evaluate=async(canvases,sizes,q,useText)=>{
  const blob=await buildHybrid(canvases,sizes,q,useText);
  const cand={blob,method:'render',dpi:curDpi,q,useText:useText&&textPages>0};
  if(!best||blob.size<best.blob.size)best=cand;
  if(targetBytes&&blob.size<=targetBytes&&(!bestUnder||blob.size>bestUnder.blob.size))bestUnder=cand;
  return cand;};
 for(let level=0;level<6;level++){check(ctx);
  const{canvases,sizes}=await renderAll(curDpi);
  if(!targetBytes){await evaluate(canvases,sizes,quality,true);canvases.length=0;break;}
  // Try hybrid first; if copied text pages alone bust the budget, render all.
  let useText=textPages>0;
  let first=await evaluate(canvases,sizes,0.92,useText);
  if(useText&&first.blob.size>targetBytes*1.6){
   const alt=await evaluate(canvases,sizes,0.92,false);
   if(alt.blob.size<first.blob.size){first=alt;useText=false;}}
  prog(70,L('আকার মেলানো হচ্ছে…','Fitting target size…'));
  if(first.blob.size>targetBytes){
   let lo=0.2,hi=0.92;
   for(let it=0;it<5;it++){check(ctx);
    const q=(lo+hi)/2;const cand=await evaluate(canvases,sizes,q,useText);
    if(cand.blob.size<=targetBytes)lo=q;else hi=q;
    prog(70+it*5,L('আকার মেলানো হচ্ছে…','Fitting target size…'));await tick();}}
  canvases.length=0;
  if(bestUnder){
   if(first.blob.size<=targetBytes&&curDpi<300&&level<2){
    curDpi=Math.min(300,Math.round(curDpi*1.3));continue;}
   break;}
  if(curDpi<=50)break;
  curDpi=Math.max(50,Math.round(curDpi*0.75));}
 let chosen;
 if(targetBytes&&bestUnder)chosen=bestUnder;
 else if(best&&lossless)chosen=best.blob.size<lossless.size?best:{blob:lossless,method:'lossless'};
 else chosen=best||(lossless?{blob:lossless,method:'lossless'}:null);
 if(!chosen)throw new Error(L('কমপ্রেস করা যায়নি।','Compression failed.'));
 const strategy=chosen.method==='lossless'
  ?L('মান না কমিয়ে পুনঃসেভ (লসলেস)','Lossless re-save')
  :chosen.useText
   ?L(`হাইব্রিড: ${textPages}টি লেখার পৃষ্ঠা ভেক্টরই রাখা হয়েছে (লেখা সিলেক্ট করা যাবে), বাকি পৃষ্ঠা MozJPEG ${chosen.dpi} DPI`,
      `Hybrid: ${textPages} text page(s) kept as vector (selectable), other pages MozJPEG at ${chosen.dpi} DPI`)
   :L(`সব পৃষ্ঠা MozJPEG ছবি হিসেবে ${chosen.dpi} DPI, মান ${Math.round((chosen.q||quality)*100)}%`,
      `All pages as MozJPEG images at ${chosen.dpi} DPI, quality ${Math.round((chosen.q||quality)*100)}%`);
 return{blob:chosen.blob,method:chosen.method,dpi:chosen.dpi,q:chosen.q,strategy,
  targetMet:!targetBytes||chosen.blob.size<=targetBytes};}
const pdfCompressTool={id:'pdf-compress',cat:'compress',icon:I.compress,
 title:{bn:'PDF কমপ্রেস',en:'Compress PDF'},
 desc:{bn:'নির্দিষ্ট আকারে (KB/MB) ছোট করুন',en:'Shrink to a target size (KB/MB)'},
 accept:'application/pdf,.pdf',multiple:false,
 options:L=>`
  ${fld(L('প্রিসেট','Preset'),seg('pc-preset',[
   ['extreme',L('সবচেয়ে ছোট','Extreme')],['high',L('বেশি','High')],
   ['balanced',L('মাঝারি','Balanced'),1],['standard',L('মানসম্মত','Standard')],
   ['lossless',L('মান না কমিয়ে','Lossless')],['custom',L('নিজের মতো','Custom')]]))}
  ${checkBox('pc-use-target',L('নির্দিষ্ট আকারে নামান (Target size)','Compress to a target size'))}
  <div class="chips">${[100,200,500,1024,2048,5120].map(kb=>
   `<button type="button" data-val="${kb}" data-target="pc-target-kb">${kb>=1024?(kb/1024)+' MB':kb+' KB'}</button>`).join('')}</div>
  ${fld(L('টার্গেট আকার (KB)','Target size (KB)'),numIn('pc-target-kb',500,10,102400))}
  ${rangeField(L,'pc-dpi',L('Custom DPI','Custom DPI'),50,400,150)}
  ${rangeField(L,'pc-q',L('Custom মান','Custom quality'),20,98,75,'%')}
  ${checkBox('pc-strip',L('মেটাডেটা মুছে ফেলুন','Strip metadata'))}
  ${hintP(L('প্রো ইঞ্জিন: লেখার পৃষ্ঠা ভেক্টরই থাকে (লেখা সিলেক্ট করা যায়), ছবি/স্ক্যান পৃষ্ঠা MozJPEG দিয়ে তৈরি হয়। খুব ছোট টার্গেটে সব পৃষ্ঠাই ছবি হতে পারে। টার্গেটে পৌঁছানো না গেলে সবচেয়ে ছোট ফলটাই দেওয়া হবে এবং জানানো হবে।','Honest note: shrinking may rebuild pages as images, making text unselectable. If the target cannot be reached, the smallest result is given and you are told.'))}`,
 init(root){initSync(root);},
 async run(ctx){need(ctx);const file=ctx.files[0];
  const preset=ctx.radio('pc-preset')||'balanced';
  const useTarget=ctx.checked('pc-use-target');
  const targetBytes=useTarget?Math.max(10,ctx.num('pc-target-kb',500))*1024:0;
  let dpi=150,quality=0.75;
  if(preset==='custom'){dpi=ctx.num('pc-dpi',150);quality=ctx.num('pc-q',75)/100;}
  else if(PRESETS[preset]){dpi=PRESETS[preset].dpi;quality=PRESETS[preset].q;}
  const result=await compressCore(ctx,file,{dpi,quality,targetBytes,
   strip:ctx.checked('pc-strip'),losslessOnly:preset==='lossless'});
  ctx.addDownload(result.blob,`${baseName(file.name)}-compressed.pdf`);
  stat(ctx,file.size,result.blob.size);
  if(result.method==='lossless')
   ctx.log(L('মান না কমিয়ে পুনঃসেভ করেই এই আকার পাওয়া গেছে।','This size was reached by re-saving without quality loss.'));
  else ctx.log(result.strategy||L(`পৃষ্ঠা ${result.dpi} DPI এ তৈরি।`,`Pages rendered at ${result.dpi} DPI.`));
  if(targetBytes&&!result.targetMet)
   ctx.log(L(`টার্গেট ${fmtBytes(targetBytes)}-এ পৌঁছানো যায়নি — সবচেয়ে ছোট পাওয়া গেছে ${fmtBytes(result.blob.size)}।`,
    `Target ${fmtBytes(targetBytes)} could not be reached — smallest achieved is ${fmtBytes(result.blob.size)}.`));
  else if(targetBytes)
   ctx.log(L(`টার্গেট ${fmtBytes(targetBytes)}-এর মধ্যে হয়েছে।`,`Within the ${fmtBytes(targetBytes)} target.`));
  ctx.progress(100,L('শেষ','Done'));}};

/* ================= batch ================= */
const batchPdfTool={id:'batch-pdf',cat:'batch',icon:I.batch,
 title:{bn:'ব্যাচ PDF',en:'Batch PDF'},
 desc:{bn:'একসাথে অনেক PDF মার্জ/কমপ্রেস/ভাগ',en:'Merge, compress or split many PDFs at once'},
 accept:'application/pdf,.pdf',multiple:true,
 options:L=>`${fld(L('কাজ','Operation'),sel('batch-op',[
   ['merge',L('সব একসাথে মার্জ','Merge all into one'),1],
   ['compress',L('প্রতিটি কমপ্রেস (মাঝারি)','Compress each (Balanced)')],
   ['split',L('প্রতিটি পৃষ্ঠা আলাদা (ZIP)','Split every page (ZIP)')]]))}
  ${hintP(L('ফলাফল ZIP হিসেবে দেওয়া হবে (মার্জ ছাড়া)।','Results come as a ZIP (except merge).'))}`,
 async run(ctx){need(ctx);const files=ctx.files;const op=ctx.opt('batch-op')||'merge';
  const PDFLib=await getPdfLib();
  if(op==='merge'){const out=await PDFLib.PDFDocument.create();
   for(let i=0;i<files.length;i++){check(ctx);
    try{const{doc}=await pdfLibDoc(files[i]);
     (await out.copyPages(doc,doc.getPageIndices())).forEach(p=>out.addPage(p));}
    catch(e){throw new Error(L(`"${files[i].name}" পড়া যায়নি।`,`Could not read "${files[i].name}".`));}
    ctx.progress(Math.round((i+1)/files.length*90),files[i].name);await tick();}
   const blob=await saveBlob(out,{useObjectStreams:true});
   ctx.addDownload(blob,'merged.pdf');stat(ctx,files.reduce((s,f)=>s+f.size,0),blob.size);return;}
  const entries=[];let origTotal=0,outTotal=0;
  for(let i=0;i<files.length;i++){check(ctx);const f=files[i];origTotal+=f.size;
   const base=i/files.length*90,span=90/files.length;
   if(op==='compress'){
    const r=await compressCore(ctx,f,{dpi:150,quality:0.75,
     onProg:(p,label)=>ctx.progress(Math.round(base+p/100*span),`${f.name} — ${label}`)});
    entries.push({name:`${baseName(f.name)}-compressed.pdf`,data:r.blob});outTotal+=r.blob.size;
    ctx.log(`${f.name}: ${fmtBytes(f.size)} → ${fmtBytes(r.blob.size)}`);}
   else{const{doc}=await pdfLibDoc(f);const total=doc.getPageCount();
    for(let p=0;p<total;p++){check(ctx);
     const out=await copyToNew(PDFLib,doc,[p]);
     const blob=await saveBlob(out,{useObjectStreams:true});
     entries.push({name:`${baseName(f.name)}/${baseName(f.name)}-page-${p+1}.pdf`,data:blob});
     outTotal+=blob.size;}
    ctx.progress(Math.round(base+span),f.name);await tick();}}
  const zip=await makeZip(ctx,entries);
  ctx.addDownload(zip,op==='compress'?'compressed-pdfs.zip':'split-pdfs.zip');
  stat(ctx,origTotal,outTotal,L('মোট আকার (ZIP ছাড়া)','Total size (before ZIP)'));
  ctx.log(L(`${entries.length}টি ফাইল ZIP-এ দেওয়া হয়েছে।`,`${entries.length} file(s) in the ZIP.`));
  ctx.progress(100,L('শেষ','Done'));}};

export const PDF_TOOLS=[
 pdfToImage,imagesToPdf,mergeTool,splitTool,organizeTool,rotateTool,cropTool,
 pageNumbersTool,watermarkTool,addTextTool,addImageTool,signatureTool,
 grayscaleTool,flattenTool,metadataTool,compareTool,protectTool,unlockTool,repairTool,
 pdfToTextTool,pdfToHtmlTool,pdfToWordTool,imageToWordTool,pdfToExcelTool,ocrTool,
 pdfCompressTool,batchPdfTool,
];
