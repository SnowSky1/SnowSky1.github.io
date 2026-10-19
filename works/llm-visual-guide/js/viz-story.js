/* =============================================================================
   viz-story.js — 贯穿式视觉叙事
   同一组 token 在 Transformer 主舞台、真实残差流与首屏悬念中保持身份连续。
   所有场景状态由离散 step 派生，可逆、可键盘访问；不靠累积 timer 推进教学。
   ========================================================================== */
(function () {
  'use strict';
  const VIZ = window.VIZ, U = window.U;
  const NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs) { const e = document.createElementNS(NS, tag); if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }
  const TOKENS = [
    { key: 'main-0', index: 0, text: '我', id: 11, hue: 210 },
    { key: 'main-1', index: 1, text: '爱', id: 27, hue: 272 },
    { key: 'main-2', index: 2, text: '学习', id: 46, hue: 338 }
  ];
  const STORY = [
    { id: 'input', title: '一句话进入', kicker: '01 · INPUT', text: '先保持原样：我 / 爱 / 学习。接下来每一步，仍是这三个 token。', module: '输入', status: '输入句子“我 爱 学习”。三个 token 的身份将在全程保持不变。' },
    { id: 'tokens', title: '切成 token', kicker: '02 · TOKENIZE', text: '文字变成离散编号；编号只负责查表，本身没有语义。', module: '分词', status: '句子被切成三个 token，并得到 token ID 11、27、46。' },
    { id: 'embed', title: '查表成向量', kicker: '03 · EMBED', text: '每个 ID 从同一张 embedding 表取出一行，成为可计算的向量。', module: 'Embedding', status: '每个 token ID 查表得到一个向量，进入残差主干。' },
    { id: 'position', title: '写入位置', kicker: '04 · POSITION', text: '位置信息加到向量上，让模型区分“我爱学习”和“学习爱我”。', module: 'Position', status: '位置向量被加进三个 token 的表示。' },
    { id: 'attention', title: '彼此交换信息', kicker: '05 · ATTENTION', text: 'X 投影成 Q/K/V；每个 token 按相关性混合其他 token 的 Value。', module: 'Q · K · V', status: '注意力建立 token 间的加权联系，产生上下文增量。' },
    { id: 'resid1', title: '第一次写回', kicker: '06 · ADD', text: 'Attention 只提交一份 Δ；原表示沿旁路保留，两者在残差流汇合。', module: 'Residual + Δattn', status: '原残差流与注意力增量相加，形成第一次上下文化表示。' },
    { id: 'ffn', title: '逐 token 加工', kicker: '07 · FFN + ADD', text: 'FFN 对每个 token 独立展开、激活、压缩，再把 Δ 写回主干。', module: 'FFN · Residual', status: 'FFN 为每个 token 产生独立增量，并通过第二次残差连接写回。' },
    { id: 'logits', title: '投回整个词表', kicker: '08 · LOGITS', text: '最终归一化后乘词表矩阵，每个候选 token 得到一个 logit。', module: 'Norm · Unembed', status: '最终表示被投影成词表 logits，候选词开始竞争。' },
    { id: 'loop', title: '选一个，再来一轮', kicker: '09 · GENERATE', text: 'Softmax 把 logits 变成概率；胜出的 token 接回输入，生成循环闭合。', module: 'Softmax · Loop', status: 'Softmax 选择下一个 token“很”，并把它接回输入，开始下一轮。' }
  ];

  VIZ.register('transformer-story', function (root) {
    root.innerHTML =
      '<div class="story-track" data-track>' +
        '<figure class="story-stage" data-stage aria-labelledby="story-title">' +
          '<div class="story-stage-head"><div><div class="story-kicker" data-kicker></div><h3 id="story-title" data-title></h3></div><div class="story-count" data-count></div></div>' +
          '<div class="story-canvas" data-canvas></div>' +
          '<figcaption class="story-caption" data-caption></figcaption>' +
          '<p class="sr-only" aria-live="polite" data-status></p>' +
          '<div class="story-mobile-nav"><button class="btn btn-ghost" data-prev>← 上一站</button><button class="btn btn-primary" data-next>下一站 →</button></div>' +
        '</figure>' +
        '<div class="story-beats" data-beats></div>' +
      '</div>';
    const stage = root.querySelector('[data-stage]'), canvas = root.querySelector('[data-canvas]');
    const beats = root.querySelector('[data-beats]'), title = root.querySelector('[data-title]');
    const kicker = root.querySelector('[data-kicker]'), count = root.querySelector('[data-count]');
    const caption = root.querySelector('[data-caption]'), status = root.querySelector('[data-status]');
    let active = 0;

    STORY.forEach(function (s, i) {
      const b = U.el('button', 'story-beat');
      b.type = 'button'; b.dataset.step = i;
      b.innerHTML = '<span class="story-beat-num">' + String(i + 1).padStart(2, '0') + '</span><span><b>' + s.title + '</b><small>' + s.text + '</small></span>';
      b.addEventListener('click', function () { setStep(i, true); }); beats.appendChild(b);
    });

    const scene = buildStoryScene(canvas);
    function setStep(index, scrollBeat) {
      active = U.clamp(index, 0, STORY.length - 1); const s = STORY[active];
      root.dataset.storyStep = s.id; scene.render(active);
      kicker.textContent = s.kicker; title.textContent = s.title; count.textContent = (active + 1) + ' / ' + STORY.length;
      caption.innerHTML = '<b>' + s.module + '</b><span>' + s.text + '</span>'; status.textContent = s.status;
      beats.querySelectorAll('.story-beat').forEach(function (b, i) { const on = i === active; b.classList.toggle('active', on); if (on) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
      root.querySelector('[data-prev]').disabled = active === 0; root.querySelector('[data-next]').disabled = active === STORY.length - 1;
      if (scrollBeat && window.innerWidth > 760) beats.children[active].scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    }
    root.querySelector('[data-prev]').addEventListener('click', function () { setStep(active - 1, false); });
    root.querySelector('[data-next]').addEventListener('click', function () { setStep(active + 1, false); });
    stage.tabIndex = 0;
    stage.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); setStep(active + 1, false); } if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); setStep(active - 1, false); } });
    if ('IntersectionObserver' in window && window.innerWidth > 760) {
      const io = new IntersectionObserver(function (entries) { entries.forEach(function (e) { if (e.isIntersecting) setStep(+e.target.dataset.step, false); }); }, { threshold: 0.62, rootMargin: '-18% 0px -18% 0px' });
      beats.querySelectorAll('.story-beat').forEach(function (b) { io.observe(b); });
    }
    setStep(0, false);
  });

  VIZ.register('hero-predict', function (root) {
    const options = [
      { word: '巴黎', p: 82 }, { word: '伦敦', p: 11 }, { word: '罗马', p: 7 }
    ];
    let picked = null, revealed = false, timer = null;
    root.innerHTML = '<div class="hero-predict-card"><div class="hero-prompt"><span>法国的首都是</span><b data-blank>___</b></div><div class="hero-candidates" data-candidates></div><div class="hero-logits" data-logits></div><p class="hero-predict-note" data-note>先选一个答案。模型内部真正竞争的是词表里每个 token 的 logit。</p><span class="hero-sim-label">概念示意概率 · 非真实大模型输出</span></div>';
    const candidates = root.querySelector('[data-candidates]');
    options.forEach(function (o, i) { const b = U.el('button', 'hero-choice'); b.textContent = o.word; b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', function () { picked = i; reveal(); }); candidates.appendChild(b); });
    const logits = root.querySelector('[data-logits]');
    options.forEach(function (o) { const row = U.el('div', 'hero-logit-row'); row.innerHTML = '<span>' + o.word + '</span><i><em style="--target:' + o.p + '%"></em></i><b>' + o.p + '%</b>'; logits.appendChild(row); });
    function reveal() {
      if (revealed) return; revealed = true; if (timer) clearTimeout(timer); root.classList.add('revealed');
      root.querySelector('[data-blank]').textContent = '巴黎';
      candidates.querySelectorAll('button').forEach(function (b, i) { b.setAttribute('aria-pressed', picked === i ? 'true' : 'false'); b.classList.toggle('picked', picked === i); b.classList.toggle('winner', i === 0); });
      root.querySelector('[data-note]').innerHTML = picked === null ? '<b>巴黎</b>胜出。向下追踪：这个概率是怎样被一层层算出来的？' : (picked === 0 ? '你猜中了。现在向下追踪：<b>82%</b> 是怎样被一层层算出来的？' : '你选了“' + options[picked].word + '”，但 <b>巴黎</b> 的概率最高。向下看看为什么。');
    }
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) timer = setTimeout(reveal, 1900);
    else reveal();
  });

  VIZ.register('residual-journey', function (root) {
    const STEPS = [
      ['原表示进入主干', 'resid₀ = token embedding + position embedding。它会沿主路一直存在。'],
      ['Attention 提交 Δ', '子层不接管主路，只计算一份“从上下文取回什么”的增量。'],
      ['第一次残差汇合', 'resid₁ = resid₀ + Δattn。旧信号保留，新上下文被加写。'],
      ['FFN 提交 Δ', '每个 token 独立加工当前表示，产生第二份增量 Δmlp。'],
      ['第二次残差汇合', 'resid₂ = resid₁ + Δmlp。它继续流向下一层，而不是被当前层截断。']
    ];
    root.innerHTML = '<div class="resid-controls"><div class="segmented" data-steps role="group" aria-label="残差流步骤"></div><label class="chip"><span>层</span><select data-layer aria-label="选择 Transformer 层"><option value="0">1</option><option value="1">2</option><option value="2">3</option></select></label></div>' +
      '<div class="resid-loading" data-loading>正在加载真实模型权重与 activation…</div>' +
      '<div class="resid-stage" data-stage hidden><div class="resid-copy"><span class="resid-kicker" data-kicker></span><h4 data-title></h4><p data-text></p><div class="resid-metrics"><span>‖主流‖ <b data-mainnorm></b></span><span>‖Δ‖ <b data-delta></b></span></div></div><div class="resid-lanes" data-lanes></div><div class="resid-strip-wrap"><div class="resid-strip-label">焦点 token「C」· 真实 48 维残差</div><div class="resid-strip" data-strip role="img"></div></div><div class="resid-compare"><span class="resid-overwrite">若直接覆盖：旧信号消失</span><span class="resid-add">残差相加：旧信号 + 新增量</span></div></div>' +
      '<p class="sr-only" aria-live="polite" data-status></p>';
    const stepWrap = root.querySelector('[data-steps]'); let step = 0, layer = 0, result = null;
    STEPS.forEach(function (x, i) { const b = U.el('button'); b.textContent = i + 1; b.dataset.i = i; b.setAttribute('aria-label', x[0]); b.addEventListener('click', function () { step = i; render(); }); stepWrap.appendChild(b); });
    root.querySelector('[data-layer]').addEventListener('change', function (e) { layer = +e.target.value; render(); });
    function norm(v) { let q = 0; for (let i = 0; i < v.length; i++) q += v[i] * v[i]; return Math.sqrt(q); }
    function render() {
      if (!result) return; const L = result.trace.layers[layer], focal = 2;
      const states = [L.residBefore[focal], L.residBefore[focal], L.residPostAttn[focal], L.residPostAttn[focal], L.residPostMlp[focal]];
      const deltas = [new Float32Array(48), L.attnOut[focal], L.attnOut[focal], L.mlpOut[focal], L.mlpOut[focal]];
      const state = states[step], delta = deltas[step], info = STEPS[step]; root.dataset.residStep = step;
      root.querySelector('[data-kicker]').textContent = 'LAYER ' + (layer + 1) + ' · STEP ' + (step + 1);
      root.querySelector('[data-title]').textContent = info[0]; root.querySelector('[data-text]').textContent = info[1];
      root.querySelector('[data-mainnorm]').textContent = norm(state).toFixed(3); root.querySelector('[data-delta]').textContent = norm(delta).toFixed(3);
      root.querySelector('[data-status]').textContent = '第 ' + (step + 1) + ' 步：' + info[0] + '。主流范数 ' + norm(state).toFixed(3) + '，增量范数 ' + norm(delta).toFixed(3) + '。';
      stepWrap.querySelectorAll('button').forEach(function (b, i) { const on = i === step; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      const lanes = root.querySelector('[data-lanes]');
      lanes.innerHTML = '<div class="resid-main"><span>C 的原表示</span><i></i><b class="resid-merge">＋</b><i></i><span>继续去下一层</span></div><div class="resid-delta ' + (step === 1 || step === 2 ? 'attn-delta' : step >= 3 ? 'mlp-delta' : '') + '"><span>' + (step < 3 ? 'Attention Δ' : 'FFN Δ') + '</span><i></i></div>';
      lanes.className = 'resid-lanes step-' + step;
      const max = Math.max.apply(null, Array.from(state).map(Math.abs)) || 1;
      const strip = root.querySelector('[data-strip]'); strip.innerHTML = '';
      Array.from(state).forEach(function (v, i) { const cell = U.el('span'); cell.style.background = U.heatDiverge(U.clamp(v / max, -1, 1)); cell.title = '维度 ' + (i + 1) + ': ' + v.toFixed(4); strip.appendChild(cell); });
      strip.setAttribute('aria-label', '焦点 token C 的 48 维真实残差向量。最大绝对值 ' + max.toFixed(3));
    }
    if (!window.NanoGPT) { root.querySelector('[data-loading]').textContent = '真实模型引擎不可用。'; return; }
    NanoGPT.load(function (ok) {
      if (!ok) { root.querySelector('[data-loading]').innerHTML = '权重加载失败。<button class="btn btn-ghost btn-sm" data-retry>重试</button>'; root.querySelector('[data-retry]').addEventListener('click', function () { location.reload(); }); return; }
      result = NanoGPT.forward([2, 1, 0, 1, 2, 0], { trace: true }); root.querySelector('[data-loading]').hidden = true; root.querySelector('[data-stage]').hidden = false; render();
    });
  });

  function buildStoryScene(host) {
    const W = 860, H = 470;
    const s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'story-svg', role: 'img', 'aria-label': 'Transformer 从输入到下一个 token 的连续通路' });
    host.appendChild(s);
    const defs = svg('defs');
    const marker = svg('marker', { id: 'story-arrow', markerWidth: 10, markerHeight: 10, refX: 8, refY: 4, orient: 'auto' }); marker.appendChild(svg('path', { d: 'M0,0 L8,4 L0,8 Z', fill: 'var(--c-text-4)' })); defs.appendChild(marker); s.appendChild(defs);
    const lane = svg('path', { d: 'M80 245 H780', class: 'story-main-lane' }); s.appendChild(lane);
    const modules = [
      ['embed', 190, 'Embedding'], ['position', 305, '+ Pos'], ['attention', 430, 'Attention'], ['ffn', 560, 'FFN'], ['logits', 690, 'Logits']
    ];
    const moduleEls = {};
    modules.forEach(function (m) { const g = svg('g', { class: 'story-module', 'data-module': m[0], transform: 'translate(' + m[1] + ' 190)' }); const r = svg('rect', { x: -45, y: -28, width: 90, height: 56, rx: 16 }); const t = svg('text', { x: 0, y: 5, 'text-anchor': 'middle' }); t.textContent = m[2]; g.appendChild(r); g.appendChild(t); s.appendChild(g); moduleEls[m[0]] = g; });
    const tokenEls = [];
    TOKENS.forEach(function (tok, i) { const g = svg('g', { class: 'story-token', 'data-token-key': tok.key }); const c = svg('circle', { r: 24 }); c.style.setProperty('--token-h', tok.hue); const t = svg('text', { 'text-anchor': 'middle', y: 5 }); t.textContent = tok.text; const id = svg('text', { 'text-anchor': 'middle', y: 43, class: 'story-token-id' }); id.textContent = '#' + tok.id; g.appendChild(c); g.appendChild(t); g.appendChild(id); s.appendChild(g); tokenEls.push(g); });
    const attn = svg('g', { class: 'story-attn' });
    [[0, 1], [1, 2], [2, 0]].forEach(function (p, i) { const y1 = 118 + p[0] * 52, y2 = 118 + p[1] * 52; attn.appendChild(svg('path', { d: 'M385 ' + y1 + ' C430 ' + (y1 - 50) + ' 470 ' + (y2 - 50) + ' 505 ' + y2, class: 'story-attn-link weight-' + i })); }); s.appendChild(attn);
    const residual = svg('path', { d: 'M375 285 C420 350 500 350 540 285', class: 'story-residual', 'marker-end': 'url(#story-arrow)' }); s.appendChild(residual);
    const output = svg('g', { class: 'story-output', transform: 'translate(770 110)' });
    ['很 62%', '好 21%', '。 9%'].forEach(function (v, i) { const g = svg('g', { transform: 'translate(0 ' + i * 42 + ')' }); const bg = svg('rect', { x: -2, y: -15, width: i === 0 ? 68 : (i === 1 ? 35 : 18), height: 22, rx: 6 }); const tx = svg('text', { x: 76, y: 2 }); tx.textContent = v; g.appendChild(bg); g.appendChild(tx); output.appendChild(g); }); s.appendChild(output);
    const loop = svg('path', { d: 'M790 270 C825 355 780 410 665 405 H110 C55 405 40 345 72 300', class: 'story-loop', 'marker-end': 'url(#story-arrow)' }); s.appendChild(loop);
    const layerLabel = svg('text', { x: 80, y: 330, class: 'story-layer-label' }); layerLabel.textContent = 'residual stream · 表示一路保留，只被逐层加写'; s.appendChild(layerLabel);

    function render(step) {
      s.dataset.step = step;
      const xSets = [[145, 95, 45], [150, 105, 60], [190, 190, 190], [305, 305, 305], [420, 420, 420], [500, 500, 500], [575, 575, 575], [690, 690, 690], [745, 745, 745]];
      tokenEls.forEach(function (g, i) { const x = xSets[step][i], y = step < 2 ? 170 + i * 74 : 118 + i * 52; g.setAttribute('transform', 'translate(' + x + ' ' + y + ')'); });
      Object.keys(moduleEls).forEach(function (k) { const thresholds = { embed: 2, position: 3, attention: 4, ffn: 6, logits: 7 }; moduleEls[k].classList.toggle('active', step === thresholds[k] || (k === 'attention' && step === 5)); moduleEls[k].classList.toggle('passed', step > thresholds[k]); });
      attn.classList.toggle('active', step === 4); residual.classList.toggle('active', step === 5 || step === 6); output.classList.toggle('active', step >= 7); loop.classList.toggle('active', step === 8); layerLabel.classList.toggle('active', step >= 5);
      tokenEls.forEach(function (g) { g.classList.toggle('vector', step >= 2); g.classList.toggle('positioned', step >= 3); g.classList.toggle('contextual', step >= 5); });
    }
    return { render: render };
  }
})();
