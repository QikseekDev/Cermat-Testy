/* Psaní rukou pro Cermat-Testy
   - rozpoznávání čísel/výrazů: ink-on (CoMER, ONNX, běží v prohlížeči), model se stáhne až při prvním použití
   - výběr a)–F) / ANO–NE: stačí cokoli nakreslit na políčko (X, kroužek, čárka…), vybere se políčko, kam jsi kreslil nejvíc
   - postup řešení: volné psaní perem, ukládá se jako tahy */
(function () {
  'use strict';
  var W = window;
  var HERE = new URL('./', location.href).href;
  var INK_URL = HERE + 'vendor/ink-on/core.js';
  var ORT_DIST = HERE + 'vendor/ort/';
  var MODEL = HERE + 'models/comer/';
  var KEY = 'cm_hw';
  var S = { on: false, yn: 'x', mode: 'number', delay: 1000, palm: true };
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  var save = function () { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  var on = function () { return !!S.on; };

  var seenPen = false;
  document.addEventListener('pointerdown', function (e) { if (e.pointerType === 'pen') seenPen = true; }, true);
  var rejectTouch = function (e) { return e.pointerType === 'touch' && S.palm && seenPen; };
  var inkColor = function () {
    try { return getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#111'; } catch (e) { return '#111'; }
  };

  /* ---------- CSS ---------- */
  var css = [
    '.hwgrid{position:relative}',
    '.hwov{position:absolute;left:0;top:0;width:100%;height:100%;touch-action:none;cursor:crosshair}',
    '.ag.hwc td.cell.sel::after{content:none}',
    '.ag.hwc td.cell.sel{background:radial-gradient(circle at center,transparent 0 15px,var(--blue) 15px 17.5px,transparent 18px)}',
    '.hwpad{display:flex;flex-direction:column;gap:6px;margin:2px 0}',
    '.hwpad.hide{display:none}',
    '.hwcv{width:100%;height:auto;display:block;touch-action:none;cursor:crosshair;background:var(--card);border:2px dashed var(--border);border-radius:8px}',
    '.hwbar{display:flex;flex-wrap:wrap;align-items:center;gap:6px}',
    '.hwbar .hwst{flex:1;min-width:120px;font-size:12px;color:var(--muted)}',
    '.hwbar button{padding:6px 10px;font-size:13px}',
    '.hwbar button.on{background:var(--blue);color:#fff;border-color:var(--blue)}',
    '#hwBtn.hwon{color:var(--blue);border-color:var(--blue)}',
    '.hwmask{position:fixed;inset:0;z-index:200;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px}',
    '.hwdlg{background:var(--card);color:var(--text);border-radius:12px;max-width:460px;width:100%;max-height:90vh;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:12px;border:1px solid var(--border)}',
    '.hwdlg h2{margin:0;font-size:18px}',
    '.hwdlg .hwrow{display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:700}',
    '.hwdlg .hwrow small{font-weight:400;color:var(--muted)}',
    '.hwdlg input[type=range]{width:100%}'
  ].join('\n');
  (function () { var s = document.createElement('style'); s.textContent = css; (document.head || document.documentElement).appendChild(s); })();

  /* ---------- LaTeX -> prostý zápis ---------- */
  var SUP = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  var wrapIf = function (a) { return /[+\-×·:=\/<>±]/.test(a) ? '(' + a + ')' : a; };
  function latexToPlain(l) {
    var s = String(l || '').trim();
    var rep = [[/\\times/g, '×'], [/\\cdot/g, '·'], [/\\div/g, ':'], [/\\pm/g, '±'], [/\\(?:leq|le)(?![a-zA-Z])/g, '≤'],
      [/\\(?:geq|ge)(?![a-zA-Z])/g, '≥'], [/\\neq/g, '≠'], [/\\pi(?![a-zA-Z])/g, 'π'], [/\\circ/g, '°'], [/\\%/g, '%'], [/\\(?:ldots|cdots)/g, '…']];
    rep.forEach(function (r) { s = s.replace(r[0], r[1]); });
    var GR = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', theta: 'θ', lambda: 'λ', mu: 'μ', sigma: 'σ', phi: 'φ', omega: 'ω' };
    s = s.replace(/\\(alpha|beta|gamma|delta|theta|lambda|mu|sigma|phi|omega)(?![a-zA-Z])/g, function (m, a) { return GR[a]; });
    s = s.replace(/\\(?!frac|sqrt)([a-zA-Z]+)\s*/g, '$1 ');
    s = s.replace(/\s+/g, '');
    var b = '\\{([^{}]*)\\}', prev, n = 0;
    do {
      prev = s;
      s = s.replace(new RegExp('\\\\frac' + b + b, 'g'), function (m, a, c) { return wrapIf(a) + '/' + wrapIf(c); });
      s = s.replace(new RegExp('\\\\sqrt' + b, 'g'), function (m, a) { return '√' + wrapIf(a); });
      s = s.replace(new RegExp('\\^' + b, 'g'), function (m, a) { return a.length === 1 && SUP[a] ? SUP[a] : '^' + (a.length > 1 ? '(' + a + ')' : a); });
      s = s.replace(new RegExp('_' + b, 'g'), function (m, a) { return '_' + a; });
    } while (s !== prev && ++n < 20);
    s = s.replace(/\^(\d)(?![\d])/g, function (m, d) { return SUP[d] || m; });
    s = s.replace(/[{}]/g, '');
    return s;
  }

  /* ---------- engine (ink-on) ---------- */
  /* velké soubory jsou v repu rozdělené na kousky (.p0, .p1, …); tady se při stažení slepí zpátky */
  var PARTS = {};
  PARTS[MODEL + 'decoder_int8.onnx'] = [2, 'application/octet-stream'];
  PARTS[ORT_DIST + 'ort-wasm-simd-threaded.wasm'] = [5, 'application/wasm'];
  var realFetch = W.fetch.bind(W);
  W.fetch = function (u, o) {
    var url = typeof u === 'string' ? u : (u && u.url);
    var p = url && PARTS[url];
    if (!p) return realFetch(u, o);
    return (async function () {
      var bufs = [];
      for (var i = 0; i < p[0]; i++) {
        var r = await realFetch(url + '.p' + i);
        if (!r.ok) throw new Error('chybí část ' + i);
        bufs.push(await r.arrayBuffer());
      }
      return new Response(new Blob(bufs), { status: 200, headers: { 'Content-Type': p[1] } });
    })();
  };
  var TIPS = ['Chystám tabuli…', 'Brousím tužku…', 'Ladím pero…', 'Rozcvičuju mozek…', 'Připravuju se luštit tvůj rukopis…', 'Ještě chvilku, pak už píšeš…'];
  var EP = null, chain = Promise.resolve();
  var statusCb = [];
  var say = function (m) { statusCb.forEach(function (f) { try { f(m); } catch (e) {} }); };
  function engine() {
    if (!EP) EP = (async function () {
      var tipI = 0, iv = setInterval(function () { say(TIPS[++tipI % TIPS.length]); }, 1800);
      say(TIPS[0]);
      try {
      var ort = await import('onnxruntime-web');
      ort.env.wasm.wasmPaths = ORT_DIST;
      var core = await import(INK_URL);
      if (!self.crossOriginIsolated) ort.env.wasm.numThreads = 1;
      var vocab = await core.loadVocab(MODEL + 'vocab.json');
      var mem = navigator.deviceMemory || 4;
      var eng = new core.InferenceEngine({ encoderUrl: MODEL + 'encoder_int8.onnx', decoderUrl: MODEL + 'decoder_int8.onnx', beamWidth: mem <= 2 ? 1 : 2, executionProvider: 'wasm' });
      await eng.init();
      say('Hotovo, můžeš psát.');
      return { core: core, vocab: vocab, eng: eng };
      } finally { clearInterval(iv); }
    })().catch(function (e) { EP = null; say('Psaní rukou se teď nepodařilo připravit. Zkus to později, nebo piš klávesnicí.'); throw e; });
    return EP;
  }
  /* tahy [[x,y],…] -> formát ink-on, zvětšeno/zmenšeno na výšku ~110 px (jako trénovací data) */
  function toInk(strokes) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    strokes.forEach(function (s) { s.forEach(function (p) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }); });
    var h = y1 - y0, w = x1 - x0;
    var k = Math.min(3, Math.max(0.2, 110 / Math.max(h, w * 0.25, 1)));
    return strokes.map(function (s) { return { points: s.map(function (p) { return { x: (p[0] - x0) * k, y: (p[1] - y0) * k }; }), lineWidth: 3 }; });
  }
  async function recognize(strokes, mode) {
    var E = await engine();
    var st = toInk(strokes);
    if (!E.core.isStrokeMeaningful(st)) return '';
    var m = mode || (S.mode === 'number' ? 'number' : 'auto');
    var run = async function () { var r = await E.eng.recognize(E.core.preprocessStrokes(st), E.vocab, m); return r.latex || ''; };
    var p = chain.then(run, run);
    chain = p.catch(function () {});
    return latexToPlain(await p);
  }

  /* ---------- plátno na psaní ---------- */
  function strokeLine(g, s) {
    if (!s.length) return;
    g.beginPath(); g.moveTo(s[0][0], s[0][1]);
    if (s.length === 1) g.lineTo(s[0][0] + 0.1, s[0][1]);
    else if (s.length === 2) g.lineTo(s[1][0], s[1][1]);
    else {
      for (var i = 1; i < s.length - 1; i++) g.quadraticCurveTo(s[i][0], s[i][1], (s[i][0] + s[i + 1][0]) / 2, (s[i][1] + s[i + 1][1]) / 2);
      g.lineTo(s[s.length - 1][0], s[s.length - 1][1]);
    }
    g.stroke();
  }
  function makePad(o) {
    var c = document.createElement('canvas'); c.className = 'hwcv'; c.width = o.W; c.height = o.H;
    var g = c.getContext('2d'), strokes = [], cur = null, erase = false;
    var pos = function (e) { var r = c.getBoundingClientRect(); return [Math.round((e.clientX - r.left) * c.width / r.width), Math.round((e.clientY - r.top) * c.height / r.height)]; };
    function draw() {
      g.clearRect(0, 0, c.width, c.height);
      if (o.ruled) { g.strokeStyle = 'rgba(120,140,150,.28)'; g.lineWidth = 1; for (var y = 80; y < c.height; y += 80) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(c.width, y + 0.5); g.stroke(); } }
      g.strokeStyle = g.fillStyle = inkColor(); g.lineWidth = o.lw || 4; g.lineCap = g.lineJoin = 'round';
      strokes.forEach(function (s) { strokeLine(g, s); });
      if (cur) strokeLine(g, cur);
    }
    var eraseAt = function (p) {
      var n = strokes.length;
      strokes = strokes.filter(function (s) { return !s.some(function (q) { return Math.abs(q[0] - p[0]) < 22 && Math.abs(q[1] - p[1]) < 22; }); });
      return strokes.length !== n;
    };
    var pad = {
      c: c,
      strokes: function () { return strokes.slice(); },
      setStrokes: function (a) { strokes = (a || []).slice(); draw(); },
      undo: function () { strokes.pop(); draw(); },
      clear: function () { strokes = []; draw(); },
      setEraser: function (v) { erase = !!v; },
      height: function () { return c.height; },
      setHeight: function (h) { c.height = h; draw(); },
      draw: draw
    };
    var changed = false;
    c.addEventListener('pointerdown', function (e) {
      if (rejectTouch(e)) return;
      e.preventDefault(); c.setPointerCapture(e.pointerId);
      var p = pos(e); changed = false;
      if (erase) { cur = null; pad._er = true; if (eraseAt(p)) { changed = true; draw(); } return; }
      cur = [p]; draw();
    });
    c.addEventListener('pointermove', function (e) {
      if (erase && pad._er) { if (eraseAt(pos(e))) { changed = true; draw(); } return; }
      if (!cur) return;
      var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      if (!evs.length) evs = [e];
      evs.forEach(function (ev) { cur.push(pos(ev)); });
      draw();
    });
    var end = function () {
      if (erase && pad._er) { pad._er = false; if (changed && o.onEnd) o.onEnd(); return; }
      if (!cur) return;
      strokes.push(cur); cur = null; draw();
      if (o.onEnd) o.onEnd();
    };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    draw();
    return pad;
  }
  var btn = function (label, a, cls) { return '<button type="button" class="ghost ' + (cls || '') + '" data-a="' + a + '">' + label + '</button>'; };

  /* ---------- textová pole: číslo / výraz ---------- */
  function attachField(inp, opt) {
    if (!on() || !inp || inp.dataset.hw) return;
    inp.dataset.hw = '1'; opt = opt || {};
    var wrap = document.createElement('div'); wrap.className = 'hwpad' + (opt.popover ? ' hide' : '');
    wrap.innerHTML = '<div class="hwbar"><span class="hwst">Piš rukou do rámečku</span>' + btn('Zpět', 'undo') + btn('Smazat', 'clear') + (opt.popover ? btn('Hotovo', 'done') : btn('⌨ Klávesnice', 'kb')) + '</div>';
    var timer = null, myTok = 0, busy = false;
    var st = wrap.querySelector('.hwst');
    var pad = makePad({ W: 1000, H: 240, onEnd: arm });
    wrap.insertBefore(pad.c, wrap.firstChild);
    var anchor = opt.after || inp.closest('label') || inp;
    anchor.parentNode.insertBefore(wrap, anchor.nextSibling);
    inp.setAttribute('inputmode', 'none');
    var put = function (v) { if (inp.type === 'number') v = String(v).replace(',', '.').replace(/[^\d.\-]/g, ''); inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); };
    function arm() { clearTimeout(timer); timer = setTimeout(run, S.delay); }
    async function run() {
      var strokes = pad.strokes(), tok = ++myTok;
      if (!strokes.length) { put(''); st.textContent = 'Piš rukou do rámečku'; return; }
      st.textContent = 'Luštím…'; busy = true;
      try {
        var t = await recognize(strokes, opt.mode);
        if (tok !== myTok) return;
        if (t) { put(t); st.textContent = 'Rozpoznáno: ' + t + ' (oprav klávesnicí, když je to špatně)'; }
        else st.textContent = 'Nepoznal jsem to. Zkus psát větší, nebo použij klávesnici.';
      } catch (e) { st.textContent = 'Rozpoznávání teď nejde. Použij klávesnici (⌨).'; }
      finally { if (tok === myTok) busy = false; }
    }
    statusCb.push(function (m) { if (busy) st.textContent = m; });
    wrap.addEventListener('click', function (e) {
      var a = e.target && e.target.dataset && e.target.dataset.a; if (!a) return;
      if (a === 'undo') { pad.undo(); arm(); }
      else if (a === 'clear') { pad.clear(); myTok++; put(''); st.textContent = 'Piš rukou do rámečku'; }
      else if (a === 'done') wrap.classList.add('hide');
      else if (a === 'kb') {
        var off = !wrap.classList.contains('kbmode');
        wrap.classList.toggle('kbmode', off); pad.c.style.display = off ? 'none' : '';
        inp.setAttribute('inputmode', off ? 'text' : 'none'); e.target.textContent = off ? '✍ Psát rukou' : '⌨ Klávesnice';
        if (off) inp.focus();
      }
    });
    if (opt.popover) {
      var open = function () { wrap.classList.remove('hide'); };
      inp.addEventListener('focus', open); inp.addEventListener('click', open);
    }
  }

  /* ---------- postup řešení: volné psaní ---------- */
  function attachInk(ta, i, ctx) {
    if (!on() || !ta || ta.dataset.hw) return;
    ta.dataset.hw = '1';
    var get = ctx && ctx.ink && ctx.ink.get, set = ctx && ctx.ink && ctx.ink.set;
    var wrap = document.createElement('div'); wrap.className = 'hwpad';
    wrap.innerHTML = '<div class="hwbar"><span class="hwst">Piš postup perem nebo prstem</span>' + btn('Pero', 'pen', 'on') + btn('Guma', 'er') + btn('Zpět', 'undo') + btn('Smazat', 'clear') + btn('+ řádky', 'more') + btn('⌨ Klávesnice', 'kb') + '</div>';
    var prev = get ? get(i) : null;
    var pad = makePad({ W: 1000, H: prev && prev.H ? prev.H : 400, ruled: true, onEnd: persist });
    if (prev && prev.s) pad.setStrokes(prev.s);
    wrap.insertBefore(pad.c, wrap.firstChild);
    var lab = ta.closest('label') || ta;
    lab.parentNode.insertBefore(wrap, lab.nextSibling);
    ta.style.display = 'none';
    function persist() { if (set) { var s = pad.strokes(); set(i, s.length ? { s: s, H: pad.height() } : ''); } }
    wrap.addEventListener('click', function (e) {
      var a = e.target && e.target.dataset && e.target.dataset.a; if (!a) return;
      var bar = wrap.querySelector('.hwbar');
      if (a === 'pen' || a === 'er') {
        pad.setEraser(a === 'er');
        bar.querySelector('[data-a=pen]').classList.toggle('on', a === 'pen'); bar.querySelector('[data-a=er]').classList.toggle('on', a === 'er');
      }
      else if (a === 'undo') { pad.undo(); persist(); }
      else if (a === 'clear') { if (!pad.strokes().length || confirm('Smazat celý postup?')) { pad.clear(); persist(); } }
      else if (a === 'more') { pad.setHeight(Math.min(2400, pad.height() + 240)); persist(); }
      else if (a === 'kb') {
        var kb = ta.style.display === 'none';
        ta.style.display = kb ? '' : 'none'; pad.c.style.display = kb ? 'none' : '';
        e.target.textContent = kb ? '✍ Psát rukou' : '⌨ Klávesnice';
        if (kb) ta.focus();
      }
    });
  }
  function renderInk(h) {
    if (!h || !h.s || !h.s.length) return '';
    var c = document.createElement('canvas'); c.width = 1000; c.height = h.H || 400;
    var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = '#111'; g.lineWidth = 4; g.lineCap = g.lineJoin = 'round';
    h.s.forEach(function (s) { strokeLine(g, s); });
    return c.toDataURL('image/jpeg', 0.8);
  }

  /* ---------- výběr a)–F), ANO/NE, DOBŘE/ŠPATNĚ ---------- */
  /* vybere políčko, do kterého padlo nejvíc bodů tahů; když žádný, nejbližší střed (rect = {l,t,r,b}) */
  function pickCell(strokes, rects) {
    var best = 0, bi = -1;
    rects.forEach(function (r, i) {
      var n = 0;
      strokes.forEach(function (s) { s.forEach(function (p) { if (p[0] >= r.l && p[0] <= r.r && p[1] >= r.t && p[1] <= r.b) n++; }); });
      if (n > best) { best = n; bi = i; }
    });
    if (bi >= 0) return bi;
    var sx = 0, sy = 0, k = 0;
    strokes.forEach(function (s) { s.forEach(function (p) { sx += p[0]; sy += p[1]; k++; }); });
    if (!k) return -1;
    sx /= k; sy /= k;
    var bd = 1e12;
    rects.forEach(function (r, i) { var d = Math.pow((r.l + r.r) / 2 - sx, 2) + Math.pow((r.t + r.b) / 2 - sy, 2); if (d < bd) { bd = d; bi = i; } });
    return bi;
  }
  function enhanceChoice(table) {
    if (!on() || table.dataset.hw) return;
    var cells = [].slice.call(table.querySelectorAll('td.cell'));
    if (!cells.length) return;
    table.dataset.hw = '1';
    var isMc = !!table.querySelector('.mcrow');
    if (isMc) cells.forEach(function (c) { if (!c.textContent) c.textContent = c.dataset.l; });
    if (isMc || S.yn === 'circle') table.classList.add('hwc');
    var box = document.createElement('div'); box.className = 'hwgrid';
    table.parentNode.insertBefore(box, table); box.appendChild(table);
    var cv = document.createElement('canvas'); cv.className = 'hwov'; box.appendChild(cv);
    var g = cv.getContext('2d'), strokes = [], cur = null, timer = null;
    var size = function () { var w = box.clientWidth, h = box.clientHeight; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } };
    var pos = function (e) { var r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    var draw = function () { g.clearRect(0, 0, cv.width, cv.height); g.strokeStyle = '#1cb0f6'; g.lineWidth = 3; g.lineCap = g.lineJoin = 'round'; strokes.forEach(function (s) { strokeLine(g, s); }); if (cur) strokeLine(g, cur); };
    var rects = function () {
      var o = box.getBoundingClientRect(), rows = table.querySelectorAll('tr').length - 1;
      return cells.map(function (c, i) {
        var r = c.getBoundingClientRect(), rc = { l: r.left - o.left, t: r.top - o.top, r: r.right - o.left, b: r.bottom - o.top };
        if (rows === 1) rc.t = 0;   /* jedna řada: počítá se i značka přes písmeno v záhlaví */
        return rc;
      });
    };
    var settle = function () {
      var all = strokes; strokes = [];
      var len = 0; all.forEach(function (s) { for (var i = 1; i < s.length; i++) len += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); });
      var rc = rects(), k = pickCell(all, rc);
      if (k >= 0) {
        var c = cells[k];
        if (len < 12) c.click();                               /* klepnutí = klasické přepnutí */
        else if (!c.classList.contains('sel')) c.click();      /* nakreslená značka jen vybírá */
      }
      setTimeout(draw, 350);
    };
    cv.addEventListener('pointerdown', function (e) {
      if (rejectTouch(e)) return;
      e.preventDefault(); cv.setPointerCapture(e.pointerId); size(); clearTimeout(timer);
      cur = [pos(e)]; draw();
    });
    cv.addEventListener('pointermove', function (e) { if (!cur) return; cur.push(pos(e)); draw(); });
    var end = function () { if (!cur) return; strokes.push(cur); cur = null; draw(); clearTimeout(timer); timer = setTimeout(settle, 400); };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  }

  function enhance(root, ctx) {
    if (!on() || !root) return;
    root.querySelectorAll('.ag').forEach(enhanceChoice);
    root.querySelectorAll('input.ansVal').forEach(function (i) { attachField(i, {}); });
    root.querySelectorAll('textarea.ansSteps').forEach(function (t, i) { attachInk(t, i, ctx); });
  }

  /* ---------- nastavení ---------- */
  function openSettings() {
    var m = document.createElement('div'); m.className = 'hwmask';
    m.innerHTML = '<div class="hwdlg"><h2>✍ Psaní rukou</h2>'
      + '<label class="chk"><input type="checkbox" id="hwOn"> Psát rukou (pero / prst)</label>'
      + '<div class="hwrow">Ano/Ne a DOBŘE/ŠPATNĚ: jak se vybraná odpověď zobrazí<div class="seg" id="hwYn"><button type="button" data-v="x">Křížek (X)</button><button type="button" data-v="circle">Kroužek</button></div>'
      + '<small>Na políčko stačí nakreslit cokoli (X, kroužek, čárku). Vybere se to, kam jsi kreslil nejvíc. Možnosti a)–F) se zobrazí zakroužkované. Klepnutí funguje dál.</small></div>'
      + '<div class="hwrow">Co se píše do polí s odpovědí<div class="seg" id="hwMode"><button type="button" data-v="number">Čísla a zlomky</button><button type="button" data-v="auto">Vše (písmena, výrazy)</button></div>'
      + '<small>Čísla jsou přesnější. Rozumí matematickému zápisu, české slovo nepozná.</small></div>'
      + '<div class="hwrow"><span>Prodleva před rozpoznáním: <b id="hwDv"></b> s</span><input type="range" id="hwDelay" min="500" max="2500" step="100"></div>'
      + '<label class="chk"><input type="checkbox" id="hwPalm"> Ignorovat dlaň (dotyk), když píšu perem</label>'
      + '<div class="muted" id="hwStat" style="font-size:12px"></div>'
      + '<div class="row"><button type="button" class="ghost" id="hwLoad">Připravit psaní teď</button><button type="button" id="hwClose">Hotovo</button></div></div>';
    document.body.appendChild(m);
    var q = function (s) { return m.querySelector(s); };
    q('#hwOn').checked = S.on; q('#hwPalm').checked = S.palm; q('#hwDelay').value = S.delay; q('#hwDv').textContent = (S.delay / 1000).toFixed(1);
    var seg = function (id, key) {
      var el = q(id), sync = function () { el.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === S[key]); }); };
      sync(); el.querySelectorAll('button').forEach(function (b) { b.onclick = function () { S[key] = b.dataset.v; save(); sync(); }; });
    };
    seg('#hwYn', 'yn'); seg('#hwMode', 'mode');
    var stat = function (t) { var e = q('#hwStat'); if (e) e.textContent = t; };
    statusCb.push(stat);
    var wasOn = S.on;
    q('#hwOn').onchange = function (e) { S.on = e.target.checked; save(); if (S.on) engine().catch(function () {}); };
    q('#hwPalm').onchange = function (e) { S.palm = e.target.checked; save(); };
    q('#hwDelay').oninput = function (e) { S.delay = +e.target.value; q('#hwDv').textContent = (S.delay / 1000).toFixed(1); save(); };
    q('#hwLoad').onclick = function () { engine().catch(function () {}); };
    var close = function () {
      m.remove(); mountBtn();
      if (HW.onToggle) HW.onToggle(S.on, wasOn);
    };
    q('#hwClose').onclick = close;
    m.addEventListener('click', function (e) { if (e.target === m) close(); });
  }
  function mountBtn() {
    var top = document.querySelector('.top'); if (!top) return;
    var b = document.getElementById('hwBtn');
    if (!b) { b = document.createElement('button'); b.id = 'hwBtn'; b.type = 'button'; b.className = 'ghost'; b.title = 'Nastavení psaní rukou'; b.onclick = openSettings; top.insertBefore(b, document.getElementById('theme') || null); }
    b.textContent = '✍ Rukou: ' + (S.on ? 'zap' : 'vyp'); b.classList.toggle('hwon', S.on);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountBtn); else mountBtn();

  var HW = W.HW = {
    on: on, enhance: enhance, attachField: attachField, recognize: recognize, preload: engine,
    openSettings: openSettings, renderInk: renderInk, onToggle: null,
    _t: { latexToPlain: latexToPlain, pickCell: pickCell, toInk: toInk }
  };
  if (S.on) setTimeout(function () { engine().catch(function () {}); }, 1500);
})();
