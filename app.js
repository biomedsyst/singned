import * as pdfjsLib from './libs/pdf.min.mjs';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('./libs/pdf.worker.min.mjs', import.meta.url).href;
const STD_FONTS = new URL('./libs/standard_fonts/', import.meta.url).href;
const { PDFDocument, StandardFonts, rgb, degrees } = window.PDFLib;

/* ───────── utilidades ───────── */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toHex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
// SHA-256 nativo (HTTPS/localhost) com fallback em JS puro para contextos sem crypto.subtle
function sha256js(data) {
  const K = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
  const H = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  const len = data.length, total = ((len + 9 + 63) >> 6) << 6;
  const buf = new Uint8Array(total); buf.set(data); buf[len] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(total - 8, Math.floor(len / 0x20000000)); dv.setUint32(total - 4, (len << 3) >>> 0);
  const w = new Uint32Array(64), rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < total; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i-15], 7) ^ rotr(w[i-15], 18) ^ (w[i-15] >>> 3), s1 = rotr(w[i-2], 17) ^ rotr(w[i-2], 19) ^ (w[i-2] >>> 10);
      w[i] = (w[i-16] + s0 + w[i-7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  return [...H].map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
const sha256 = async bytes => globalThis.crypto?.subtle ? toHex(await crypto.subtle.digest('SHA-256', bytes)) : sha256js(bytes);
const toBlob = (cv, type = 'image/png', q) => new Promise(r => cv.toBlob(r, type, q));
const isPdf = b => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;
const fmtDate = d => new Date(d).toLocaleString('pt-BR', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZoneName: 'short'
}).replace(',', '');
const fmtSize = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const newId = () => {
  const h = toHex((globalThis.crypto || window.msCrypto).getRandomValues(new Uint8Array(4))).toUpperCase();
  return h.slice(0, 4) + '-' + h.slice(4);
};
// Helvetica (WinAnsi) não aceita todos os caracteres
const clean = s => String(s).replace(/[  ]/g, ' ').replace(/[^\x20-\x7E\xA1-\xFF]/g, '?');

let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3000);
}
function busy(on, msg = 'Processando…') { $('#busy').hidden = !on; $('#busyMsg').textContent = msg; }

/* ───────── armazenamento local (IndexedDB) ───────── */
const DB = (() => {
  let dbp;
  const open = () => dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open('assinador', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('kv');
      r.result.createObjectStore('history', { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const tx = async (store, mode, fn) => {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode);
      const req = fn(t.objectStore(store));
      t.oncomplete = () => res(req && req.result);
      t.onerror = t.onabort = () => rej(t.error);
    });
  };
  return {
    get: k => tx('kv', 'readonly', s => s.get(k)),
    set: (k, v) => tx('kv', 'readwrite', s => s.put(v, k)),
    del: k => tx('kv', 'readwrite', s => s.delete(k)),
    hist: {
      all: () => tx('history', 'readonly', s => s.getAll()),
      get: id => tx('history', 'readonly', s => s.get(id)),
      put: v => tx('history', 'readwrite', s => s.put(v)),
      del: id => tx('history', 'readwrite', s => s.delete(id)),
    }
  };
})();

/* ───────── navegação ───────── */
function showTab(name) {
  $$('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + name));
  $$('.bottom button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  if (name === 'hist') renderHistory();
  if (name === 'sign') { refreshSignState(); renderPage(); }
  if (name === 'sig') padSetup();
  window.scrollTo(0, 0);
}
$$('.bottom button').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
$$('[data-goto]').forEach(b => b.addEventListener('click', () => showTab(b.dataset.goto)));

/* ───────── assinatura principal ───────── */
let SIG = null; // { name, extra, blob, url, w, h }

async function loadSig() {
  const r = await DB.get('signature');
  if (SIG?.url) URL.revokeObjectURL(SIG.url);
  SIG = r ? { ...r, url: URL.createObjectURL(r.blob) } : null;
  renderSigCurrent();
  refreshSignState();
}

function renderSigCurrent() {
  const el = $('#sigCurrent');
  if (!SIG) {
    el.innerHTML = '<span class="hint">Nenhuma assinatura cadastrada.</span>';
    return;
  }
  el.innerHTML = `<div class="thumb"><img alt="Assinatura" src="${SIG.url}"></div>
    <div class="meta"><b>${esc(SIG.name)}</b>${esc(SIG.extra || '')}<br>
    <button id="sigRemove" class="ghost small danger" style="margin-top:8px">Remover</button></div>`;
  $('#sigRemove').onclick = async () => {
    if (!confirm('Remover a assinatura cadastrada?')) return;
    await DB.del('signature'); await loadSig(); toast('Assinatura removida');
  };
  if (!$('#sigName').value) $('#sigName').value = SIG.name;
  if (!$('#sigExtra').value) $('#sigExtra').value = SIG.extra || '';
}

/* pad de desenho */
const pad = { cv: $('#pad'), ctx: null, strokes: [], cur: null, color: '#111111', width: 3.5, mode: 'draw' };

function padSetup() {
  const cv = pad.cv, w = cv.clientWidth, h = cv.clientHeight;
  if (!w) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  if (cv.width === Math.round(w * dpr) && cv.height === Math.round(h * dpr) && pad.ctx) return;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  pad.ctx = cv.getContext('2d');
  pad.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  padRedraw();
}
function drawStroke(ctx, s) {
  ctx.strokeStyle = s.color; ctx.fillStyle = s.color; ctx.lineWidth = s.width;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const p = s.pts;
  if (p.length === 1) { ctx.beginPath(); ctx.arc(p[0][0], p[0][1], s.width / 2, 0, Math.PI * 2); ctx.fill(); return; }
  ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]);
  for (let i = 1; i < p.length - 1; i++) {
    ctx.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
  }
  const l = p[p.length - 1]; ctx.lineTo(l[0], l[1]); ctx.stroke();
}
function padRedraw() {
  if (!pad.ctx) return;
  pad.ctx.clearRect(0, 0, pad.cv.clientWidth, pad.cv.clientHeight);
  pad.strokes.forEach(s => drawStroke(pad.ctx, s));
}
pad.cv.addEventListener('pointerdown', e => {
  padSetup(); if (!pad.ctx) return;
  e.preventDefault(); pad.cv.setPointerCapture(e.pointerId);
  const r = pad.cv.getBoundingClientRect();
  pad.cur = { color: pad.color, width: pad.width, pts: [[e.clientX - r.left, e.clientY - r.top]] };
  pad.strokes.push(pad.cur); padRedraw();
});
pad.cv.addEventListener('pointermove', e => {
  if (!pad.cur) return;
  const r = pad.cv.getBoundingClientRect();
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  (evs.length ? evs : [e]).forEach(ev => pad.cur.pts.push([ev.clientX - r.left, ev.clientY - r.top]));
  padRedraw();
});
['pointerup', 'pointercancel'].forEach(t => pad.cv.addEventListener(t, () => { pad.cur = null; }));
$('#padUndo').onclick = () => { pad.strokes.pop(); padRedraw(); };
$('#padClear').onclick = () => { pad.strokes = []; padRedraw(); };
$('#penW').oninput = e => { pad.width = +e.target.value; };

$$('.swatch').forEach(b => b.addEventListener('click', () => {
  $$('.swatch').forEach(x => x.classList.toggle('on', x === b));
  pad.color = b.dataset.color; applyThreshold();
}));

$('#modeDraw').onclick = () => setMode('draw');
$('#modeImport').onclick = () => setMode('import');
function setMode(m) {
  pad.mode = m;
  $('#modeDraw').classList.toggle('on', m === 'draw');
  $('#modeImport').classList.toggle('on', m === 'import');
  $('#panelDraw').hidden = m !== 'draw';
  $('#panelImport').hidden = m !== 'import';
  if (m === 'draw') padSetup();
}

/* importar imagem de assinatura */
const imp = { src: null }; // ImageData original
$('#fileSig').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const bmp = await createImageBitmap(f);
    const sc = Math.min(1, 1100 / bmp.width);
    const cv = document.createElement('canvas');
    cv.width = Math.round(bmp.width * sc); cv.height = Math.round(bmp.height * sc);
    const ctx = cv.getContext('2d'); ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
    imp.src = ctx.getImageData(0, 0, cv.width, cv.height);
    applyThreshold();
  } catch { toast('Não foi possível abrir essa imagem'); }
});
$('#impThr').oninput = applyThreshold;
function applyThreshold() {
  if (!imp.src) return;
  const t = +$('#impThr').value, hi = t, lo = Math.max(0, t - 70);
  const [r, g, b] = hexToRgb(pad.color);
  const out = new ImageData(new Uint8ClampedArray(imp.src.data), imp.src.width, imp.src.height);
  const d = out.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const a = lum >= hi ? 0 : lum <= lo ? 255 : 255 * (hi - lum) / (hi - lo);
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = Math.round(a * (d[i + 3] / 255));
  }
  const cv = $('#impCanvas');
  cv.width = out.width; cv.height = out.height;
  cv.getContext('2d').putImageData(out, 0, 0);
}
const hexToRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

function trimCanvas(src, margin = 8) {
  const { width: w, height: h } = src;
  const d = src.getContext('2d').getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return null;
  x0 = Math.max(0, x0 - margin); y0 = Math.max(0, y0 - margin);
  x1 = Math.min(w - 1, x1 + margin); y1 = Math.min(h - 1, y1 + margin);
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext('2d').drawImage(src, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

$('#saveSig').onclick = async () => {
  const name = $('#sigName').value.trim(), extra = $('#sigExtra').value.trim();
  if (!name) return toast('Informe seu nome completo');
  let src = null;
  if (pad.mode === 'draw' && pad.strokes.length) src = pad.cv;
  else if (pad.mode === 'import' && imp.src) src = $('#impCanvas');
  let blob, w, h;
  if (src) {
    const t = trimCanvas(src);
    if (!t) return toast('A assinatura está vazia');
    blob = await toBlob(t); w = t.width; h = t.height;
  } else if (SIG) { blob = SIG.blob; w = SIG.w; h = SIG.h; }  // só atualiza nome/complemento
  else return toast(pad.mode === 'draw' ? 'Desenhe sua assinatura' : 'Escolha uma imagem');
  await DB.set('signature', { name, extra, blob, w, h, createdAt: new Date().toISOString() });
  pad.strokes = []; padRedraw(); imp.src = null;
  await loadSig();
  toast('Assinatura salva neste dispositivo');
};

/* ───────── documento + visualização ───────── */
const S = {
  doc: null, bytes: null, origHash: '', fileName: '', pageNum: 1, numPages: 0,
  pageInfo: {}, placements: [], selecting: false, renderTask: null
};
let renderToken = 0;

$('#fileDoc').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (f) await openDoc(f);
});
$('#btnChange').onclick = () => { if (!S.placements.length || confirm('Descartar as áreas marcadas e trocar o documento?')) resetDoc(); };

async function imageToPdf(file) {
  const bmp = await createImageBitmap(file);
  const sc = Math.min(1, 3000 / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas');
  cv.width = Math.round(bmp.width * sc); cv.height = Math.round(bmp.height * sc);
  const ctx = cv.getContext('2d');
  const png = file.type === 'image/png';
  if (!png) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); }
  ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
  const blob = await toBlob(cv, png ? 'image/png' : 'image/jpeg', 0.92);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const pdf = await PDFDocument.create();
  const img = png ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
  const W = 595.28, H = img.height * (W / img.width);
  pdf.addPage([W, H]).drawImage(img, { x: 0, y: 0, width: W, height: H });
  return pdf.save();
}

async function openDoc(file) {
  busy(true, 'Abrindo documento…');
  try {
    const raw = new Uint8Array(await file.arrayBuffer());
    const origHash = await sha256(raw);
    const bytes = isPdf(raw) ? raw : await imageToPdf(file);
    const doc = await pdfjsLib.getDocument({ data: bytes.slice(), standardFontDataUrl: STD_FONTS, isEvalSupported: false }).promise;
    S.doc?.destroy();
    Object.assign(S, {
      doc, bytes, origHash, fileName: file.name, pageNum: 1, numPages: doc.numPages,
      pageInfo: {}, placements: [], selecting: false
    });
    $('#docName').textContent = file.name;
    $('#pick').hidden = true; $('#viewer').hidden = false;
    updateSelBtn();
    await renderPage();
  } catch (err) {
    console.error(err);
    toast(err?.name === 'PasswordException' ? 'PDF protegido por senha. Remova a proteção antes.' : 'Não foi possível abrir: ' + (err?.message || err).toString().slice(0, 90));
  } finally { busy(false); }
}

function resetDoc() {
  S.doc?.destroy();
  Object.assign(S, { doc: null, bytes: null, placements: [], selecting: false, pageInfo: {} });
  $('#viewer').hidden = true; $('#pick').hidden = false;
  refreshSignState();
}

async function getInfo(n) {
  if (S.pageInfo[n]) return S.pageInfo[n];
  const page = await S.doc.getPage(n);
  const vp = page.getViewport({ scale: 1 });
  return S.pageInfo[n] = { view: page.view, rotate: ((page.rotate % 360) + 360) % 360, dw: vp.width, dh: vp.height };
}

async function renderPage() {
  if (!S.doc || $('#viewer').hidden) return;
  const stage = $('#stage'), w = stage.clientWidth;
  if (!w) return;
  const token = ++renderToken;
  const page = await S.doc.getPage(S.pageNum);
  await getInfo(S.pageNum);
  const base = page.getViewport({ scale: 1 });
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const vp = page.getViewport({ scale: (w / base.width) * dpr });
  const off = document.createElement('canvas');
  off.width = Math.floor(vp.width); off.height = Math.floor(vp.height);
  S.renderTask?.cancel();
  const task = page.render({ canvasContext: off.getContext('2d'), viewport: vp });
  S.renderTask = task;
  try { await task.promise; } catch (e) { if (e?.name === 'RenderingCancelledException') return; throw e; }
  if (token !== renderToken) return;
  const cv = $('#pageCanvas');
  cv.width = off.width; cv.height = off.height;
  cv.getContext('2d').drawImage(off, 0, 0);
  $('#pageLabel').textContent = `${S.pageNum} / ${S.numPages}`;
  $('#prev').disabled = S.pageNum <= 1; $('#next').disabled = S.pageNum >= S.numPages;
  renderOverlay();
}
$('#prev').onclick = () => { S.pageNum--; renderPage(); };
$('#next').onclick = () => { S.pageNum++; renderPage(); };
let rsT; window.addEventListener('resize', () => { clearTimeout(rsT); rsT = setTimeout(() => { renderPage(); padSetup(); }, 200); });

/* ───────── áreas de assinatura ───────── */
function updateSelBtn() {
  const b = $('#btnSelect');
  b.classList.toggle('on', S.selecting);
  b.textContent = S.selecting ? 'Arraste na página…' : '✍ Marcar área';
}
$('#btnSelect').onclick = () => { S.selecting = !S.selecting; updateSelBtn(); renderOverlay(); };

const place = (el, p) => {
  el.style.left = p.x * 100 + '%'; el.style.top = p.y * 100 + '%';
  el.style.width = p.w * 100 + '%'; el.style.height = p.h * 100 + '%';
};

function renderOverlay() {
  const ov = $('#overlay');
  ov.innerHTML = '';
  ov.classList.toggle('selecting', S.selecting);
  S.placements.filter(p => p.page === S.pageNum).forEach(p => ov.appendChild(makeBox(p)));
  updateSummary();
}

function makeBox(p) {
  const stamp = $('#optStamp').checked;
  const el = document.createElement('div');
  el.className = 'box';
  place(el, p);
  el.innerHTML = `<div class="sigprev ${stamp ? '' : 'full'}">${SIG ? `<img alt="" src="${SIG.url}">` : ''}</div>
    ${stamp ? '<div class="stampprev">carimbo de validação</div>' : ''}
    <button class="del" aria-label="Remover área">×</button><span class="handle"></span>`;
  el.addEventListener('pointerdown', e => {
    if (e.target.closest('.del')) return;
    e.preventDefault(); e.stopPropagation();
    const resize = e.target.classList.contains('handle');
    const r = $('#stage').getBoundingClientRect();
    const sx = e.clientX, sy = e.clientY, o = { ...p };
    el.setPointerCapture(e.pointerId);
    const mv = ev => {
      const dx = (ev.clientX - sx) / r.width, dy = (ev.clientY - sy) / r.height;
      if (resize) { p.w = clamp(o.w + dx, 0.05, 1 - p.x); p.h = clamp(o.h + dy, 0.025, 1 - p.y); }
      else { p.x = clamp(o.x + dx, 0, 1 - p.w); p.y = clamp(o.y + dy, 0, 1 - p.h); }
      place(el, p);
    };
    const up = () => ['pointermove', 'pointerup', 'pointercancel'].forEach((t, i) => el.removeEventListener(t, [mv, up, up][i]));
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  });
  $('.del', el).addEventListener('click', ev => {
    ev.stopPropagation();
    S.placements = S.placements.filter(x => x !== p); renderOverlay();
  });
  return el;
}

$('#overlay').addEventListener('pointerdown', e => {
  const ov = $('#overlay');
  if (!S.selecting || e.target !== ov) return;
  e.preventDefault();
  const r = ov.getBoundingClientRect();
  const x0 = clamp((e.clientX - r.left) / r.width, 0, 1), y0 = clamp((e.clientY - r.top) / r.height, 0, 1);
  const ghost = document.createElement('div'); ghost.className = 'box ghost'; ov.appendChild(ghost);
  ov.setPointerCapture(e.pointerId);
  let cur = { x: x0, y: y0, w: 0, h: 0 };
  const mv = ev => {
    const x1 = clamp((ev.clientX - r.left) / r.width, 0, 1), y1 = clamp((ev.clientY - r.top) / r.height, 0, 1);
    cur = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
    place(ghost, cur);
  };
  const up = () => {
    ov.removeEventListener('pointermove', mv); ov.removeEventListener('pointerup', up); ov.removeEventListener('pointercancel', up);
    ghost.remove();
    let { x, y, w, h } = cur;
    if (w < 0.04 || h < 0.02) { // toque simples: cria área padrão
      const info = S.pageInfo[S.pageNum];
      w = 0.4; h = Math.min(0.4 * info.dw * 0.42 / info.dh, 0.5);
      x = clamp(x0 - w / 2, 0, 1 - w); y = clamp(y0 - h / 2, 0, 1 - h);
    }
    S.placements.push({ id: uid(), page: S.pageNum, x, y, w, h });
    S.selecting = false; updateSelBtn(); renderOverlay();
  };
  ov.addEventListener('pointermove', mv); ov.addEventListener('pointerup', up); ov.addEventListener('pointercancel', up);
});

$('#btnClear').onclick = () => { S.placements = []; renderOverlay(); };
$('#btnRepeat').onclick = () => {
  const base = S.placements.filter(p => p.page === S.pageNum);
  if (!base.length) return toast('Marque uma área nesta página primeiro');
  let n = 0;
  for (let pg = 1; pg <= S.numPages; pg++) {
    if (pg === S.pageNum) continue;
    S.placements = S.placements.filter(p => p.page !== pg);
    base.forEach(b => S.placements.push({ ...b, id: uid(), page: pg })); n++;
  }
  renderOverlay(); toast(n ? `Área replicada em ${n} página(s)` : 'O documento tem só uma página');
};
$('#optStamp').onchange = renderOverlay;

function updateSummary() {
  const n = S.placements.length, pgs = new Set(S.placements.map(p => p.page)).size;
  $('#summary').textContent = n ? `${n} área(s) em ${pgs} página(s)` : 'Nenhuma área marcada';
  $('#btnClear').disabled = !n; $('#btnRepeat').disabled = !n;
  $('#btnSign').disabled = !(n && SIG);
  $('#hint').textContent = S.selecting
    ? 'Arraste sobre a página para desenhar a área (ou toque para criar uma área padrão).'
    : 'Toque em “Marcar área” e arraste onde a assinatura deve ficar. Mova ou redimensione pelo canto.';
}
function refreshSignState() {
  $('#noSig').hidden = !!SIG;
  if (S.doc) updateSummary();
}

/* ───────── assinar ───────── */
function wrapText(text, font, fs, maxW) {
  const lines = []; let cur = '';
  const wd = s => font.widthOfTextAtSize(s, fs);
  for (let w of text.split(' ')) {
    while (wd(w) > maxW && w.length > 1) {
      let k = w.length - 1; while (k > 1 && wd(w.slice(0, k)) > maxW) k--;
      if (cur) { lines.push(cur); cur = ''; }
      lines.push(w.slice(0, k)); w = w.slice(k);
    }
    const t = cur ? cur + ' ' + w : w;
    if (wd(t) <= maxW) cur = t; else { if (cur) lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}
function fitText(text, font, maxW, maxH, maxFs = 8, minFs = 3) {
  for (let fs = maxFs; fs >= minFs; fs -= 0.25) {
    const lines = wrapText(text, font, fs, maxW), lh = fs * 1.2;
    if (lines.length * lh <= maxH) return { fs, lines, lh };
  }
  return { fs: minFs, lines: wrapText(text, font, minFs, maxW), lh: minFs * 1.2 };
}

function drawPlacement(page, info, p, img, font, stampText, stampOn) {
  const [x0, y0, x1, y1] = info.view, R = info.rotate, { dw, dh } = info;
  // coordenadas exibidas (origem no topo-esquerdo, y para baixo) → espaço do PDF (origem embaixo-esquerda)
  const toUser = (u, v) => R === 90 ? [x0 + v, y0 + u] : R === 180 ? [x1 - u, y0 + v] : R === 270 ? [x1 - v, y1 - u] : [x0 + u, y1 - v];
  const U = p.x * dw, V = p.y * dh, W = p.w * dw, H = p.h * dh;
  const sigH = stampOn ? H * 0.58 : H;
  const sc = Math.min(W / img.width, sigH / img.height), iw = img.width * sc, ih = img.height * sc;
  const [ix, iy] = toUser(U + (W - iw) / 2, V + (sigH - ih) / 2 + ih);
  page.drawImage(img, { x: ix, y: iy, width: iw, height: ih, rotate: degrees(R) });
  if (!stampOn) return;
  const ty = V + sigH, gap = 1.5;
  const [lx1, ly1] = toUser(U, ty), [lx2, ly2] = toUser(U + W, ty);
  page.drawLine({ start: { x: lx1, y: ly1 }, end: { x: lx2, y: ly2 }, thickness: 0.5, color: rgb(0.5, 0.5, 0.5) });
  const { fs, lines, lh } = fitText(stampText, font, W - 2 * gap, H - sigH - gap);
  lines.forEach((ln, i) => {
    const [tx, tyy] = toUser(U + gap, ty + gap + fs * 0.8 + i * lh);
    page.drawText(ln, { x: tx, y: tyy, size: fs, font, color: rgb(0.18, 0.18, 0.18), rotate: degrees(R) });
  });
}

$('#btnSign').onclick = async () => {
  if (!S.doc || !SIG || !S.placements.length) return;
  busy(true, 'Assinando…');
  try {
    const stampOn = $('#optStamp').checked, now = new Date(), sid = newId();
    const pdf = await PDFDocument.load(S.bytes, { updateMetadata: false });
    const img = await pdf.embedPng(new Uint8Array(await SIG.blob.arrayBuffer()));
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const stampText = clean(`Assinado eletronicamente por ${SIG.name}${SIG.extra ? ' (' + SIG.extra + ')' : ''} em ${fmtDate(now)}. ID ${sid}. SHA-256: ${S.origHash.slice(0, 12)}...`);
    for (const p of S.placements) drawPlacement(pdf.getPage(p.page - 1), await getInfo(p.page), p, img, font, stampText, stampOn);

    const kw = pdf.getKeywords();
    pdf.setKeywords([kw, `AssinaturaID:${sid}`, `OriginalSHA256:${S.origHash}`].filter(Boolean));
    pdf.setProducer('Assinador PWA'); pdf.setModificationDate(now);

    const out = await pdf.save();
    const signedHash = await sha256(out);
    const base = S.fileName.replace(/\.[^.]+$/, '');
    const rec = {
      id: sid, fileName: S.fileName, outName: `${base}_assinado.pdf`, signedAt: now.toISOString(),
      signerName: SIG.name, extra: SIG.extra || '', originalHash: S.origHash, signedHash,
      areas: S.placements.length, pages: new Set(S.placements.map(p => p.page)).size, size: out.length,
      blob: new Blob([out], { type: 'application/pdf' })
    };
    let saved = true;
    try { await DB.hist.put(rec); navigator.storage?.persist?.(); } catch (e) { console.error(e); saved = false; }
    busy(false);
    showResultDialog(rec, saved);
  } catch (err) {
    busy(false); console.error(err);
    toast(/encrypt/i.test(String(err)) ? 'PDF protegido: não é possível assinar' : 'Erro ao assinar o documento');
  }
};

/* ───────── download / compartilhar ───────── */
function downloadBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 15000);
}
async function shareBlob(blob, name) {
  const file = new File([blob], name, { type: 'application/pdf' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); } catch { /* cancelado */ } }
  else toast('Compartilhamento não suportado neste navegador');
}

function showResultDialog(rec, saved) {
  const dlg = $('#dlg'), canShare = !!navigator.canShare;
  $('#dlgBody').innerHTML = `
    <h3>✅ Documento assinado</h3>
    <p class="hint" style="margin-top:0">${saved ? 'Salvo na memória deste dispositivo. Nada foi enviado pela internet.' : '⚠️ Não foi possível salvar no histórico (sem espaço?). Baixe o arquivo agora.'}</p>
    <dl class="kv">
      <dt>ID</dt><dd class="mono">${esc(rec.id)}</dd>
      <dt>Assinante</dt><dd>${esc(rec.signerName)}</dd>
      <dt>Data/hora</dt><dd>${esc(fmtDate(rec.signedAt))}</dd>
      <dt>SHA-256</dt><dd class="mono">${esc(rec.signedHash)}</dd>
    </dl>
    <div class="btns">
      <button class="primary" id="dlDown">Baixar PDF assinado</button>
      ${canShare ? '<button class="ghost" id="dlShare">Compartilhar…</button>' : ''}
      <button class="ghost" id="dlDone">Concluir</button>
    </div>`;
  $('#dlDown').onclick = () => downloadBlob(rec.blob, rec.outName);
  if (canShare) $('#dlShare').onclick = () => shareBlob(rec.blob, rec.outName);
  $('#dlDone').onclick = () => { dlg.close(); resetDoc(); };
  dlg.addEventListener('cancel', () => resetDoc(), { once: true });
  dlg.showModal();
}

/* ───────── histórico ───────── */
async function renderHistory() {
  const all = (await DB.hist.all()).sort((a, b) => b.signedAt.localeCompare(a.signedAt));
  const list = $('#histList');
  let info = `${all.length} documento(s) guardado(s) neste dispositivo.`;
  try { const e = await navigator.storage?.estimate?.(); if (e?.usage != null) info += ` Uso de armazenamento: ${fmtSize(e.usage)}.`; } catch { /* ignore */ }
  $('#histInfo').textContent = info;
  if (!all.length) { list.innerHTML = '<p class="hint">Nada por aqui ainda.</p>'; return; }
  list.innerHTML = all.map(r => `
    <div class="hitem" data-id="${esc(r.id)}">
      <div class="t">${esc(r.outName)}</div>
      <div class="m">${esc(fmtDate(r.signedAt))} · ${esc(r.signerName)} · ID ${esc(r.id)} · ${fmtSize(r.size)}</div>
      <div class="acts">
        <button class="ghost small" data-a="dl">Baixar</button>
        ${navigator.canShare ? '<button class="ghost small" data-a="sh">Compartilhar</button>' : ''}
        <button class="ghost small danger" data-a="rm">Excluir</button>
      </div>
    </div>`).join('');
  $$('.hitem button', list).forEach(b => b.onclick = async () => {
    const id = b.closest('.hitem').dataset.id, r = await DB.hist.get(id);
    if (!r) return;
    if (b.dataset.a === 'dl') downloadBlob(r.blob, r.outName);
    else if (b.dataset.a === 'sh') shareBlob(r.blob, r.outName);
    else if (confirm('Excluir este documento e o registro de validação deste dispositivo?')) { await DB.hist.del(id); renderHistory(); }
  });
}

/* ───────── validação ───────── */
$('#fileVal').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  busy(true, 'Calculando hash…');
  try { await validateFile(f); } catch (err) { console.error(err); toast('Erro ao validar o arquivo'); } finally { busy(false); }
});

async function validateFile(file) {
  const raw = new Uint8Array(await file.arrayBuffer());
  const hash = await sha256(raw);
  const all = await DB.hist.all();
  const bySigned = all.find(r => r.signedHash === hash);
  const byOrig = all.find(r => r.originalHash === hash);
  let ids = [];
  if (isPdf(raw)) {
    try {
      const d = await PDFDocument.load(raw, { updateMetadata: false, ignoreEncryption: true });
      ids = [...(d.getKeywords() || '').matchAll(/AssinaturaID:([0-9A-F]{4}-[0-9A-F]{4})/g)].map(m => m[1]);
    } catch { /* sem metadados */ }
  }
  const det = r => `<dl class="kv">
      <dt>Assinante</dt><dd>${esc(r.signerName)}${r.extra ? ' — ' + esc(r.extra) : ''}</dd>
      <dt>Data/hora</dt><dd>${esc(fmtDate(r.signedAt))}</dd>
      <dt>ID</dt><dd class="mono">${esc(r.id)}</dd>
      <dt>Arquivo</dt><dd>${esc(r.fileName)}</dd>
      <dt>SHA-256 assinado</dt><dd class="mono">${esc(r.signedHash)}</dd>
      <dt>SHA-256 original</dt><dd class="mono">${esc(r.originalHash)}</dd></dl>`;
  let cls, title, text, extra = '';
  if (bySigned) {
    cls = 'ok'; title = '✅ Documento íntegro e autêntico';
    text = 'O arquivo é idêntico ao que foi assinado e registrado neste dispositivo.'; extra = det(bySigned);
  } else if (byOrig) {
    cls = 'info'; title = 'ℹ️ Este é o documento original (sem assinatura)';
    text = 'O hash corresponde ao arquivo de origem de uma assinatura registrada aqui.'; extra = det(byOrig);
  } else if (ids.length) {
    const rec = all.find(r => ids.includes(r.id));
    cls = 'warn';
    if (rec) { title = '⚠️ Documento alterado após a assinatura'; text = `O arquivo traz a marca de assinatura ${rec.id}, mas o conteúdo difere do que foi registrado.`; extra = det(rec); }
    else { title = '⚠️ Não é possível validar neste dispositivo'; text = `O arquivo traz a marca de assinatura ${ids.join(', ')}, mas não há registro dela aqui (foi assinado em outro dispositivo ou o registro foi apagado).`; }
  } else {
    cls = 'bad'; title = '❌ Nenhum registro de assinatura encontrado';
    text = 'O arquivo não corresponde a nenhum documento assinado neste dispositivo.';
  }
  $('#valResult').innerHTML = `<div class="res ${cls}"><h3>${title}</h3><div>${esc(text)}</div>${extra}
    <dl class="kv"><dt>Arquivo analisado</dt><dd>${esc(file.name)}</dd><dt>SHA-256</dt><dd class="mono">${esc(hash)}</dd></dl></div>`;
  $('#valResult').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

/* ───────── PWA ───────── */
let deferred;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('#btnInstall').hidden = false; });
$('#btnInstall').onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('#btnInstall').hidden = true; };
window.addEventListener('appinstalled', () => { $('#btnInstall').hidden = true; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(console.error);

/* ───────── aviso: sem HTTPS não instala como app ───────── */
if (!window.isSecureContext) {
  const n = document.createElement('div');
  n.className = 'notice warn';
  n.innerHTML = '⚠️ Esta página não está em <b>HTTPS</b>, por isso o navegador não oferece instalar como aplicativo e o modo offline fica desligado. Publique no GitHub Pages (https://) e abra por lá.';
  $('main').prepend(n);
}

/* ───────── início ───────── */
setMode('draw');
loadSig().then(() => { if (!SIG) showTab('sig'); });
