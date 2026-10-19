/* =============================================================================
   viz-transformer.js — Transformer 篇交互可视化
   1. attn-tiny     3-token / d_k=2 的完整数值算例 (Q·Kᵀ→缩放→softmax→加权和), 含因果掩码
   2. attn-heatmap  真实句子的注意力热图 (悬停 token 看它"看"谁), 多头切换
   3. posenc        正弦位置编码热力图
   4. tblock        单个 Transformer 块的数据流动画 (含张量形状与残差流)
   5. xent          下一个 token 预测 + 交叉熵损失演示 (含梯度方向、自动下降)
   ========================================================================== */
(function () {
  'use strict';
  const U = window.U, VIZ = window.VIZ;
  const SVGNS = 'http://www.w3.org/2000/svg';
  function svg(t, a) { const e = document.createElementNS(SVGNS, t); if (a) for (const k in a) e.setAttribute(k, a[k]); return e; }
  function matmul(A, B) { // A:m×n, B:n×p
    const m = A.length, n = A[0].length, p = B[0].length, C = [];
    for (let i = 0; i < m; i++) { C[i] = []; for (let j = 0; j < p; j++) { let s = 0; for (let k = 0; k < n; k++) s += A[i][k] * B[k][j]; C[i][j] = s; } }
    return C;
  }
  function transpose(A) { return A[0].map(function (_, j) { return A.map(function (r) { return r[j]; }); }); }

  /* renders a small matrix as a colored grid; role in {q,k,v,a,''} */
  function matEl(M, role, fixed) {
    fixed = fixed == null ? 0 : fixed;
    const wrap = U.el('div', 'matrix');
    wrap.appendChild(U.el('div', 'bracket l'));
    const cells = U.el('div', 'cells');
    cells.style.gridTemplateColumns = 'repeat(' + M[0].length + ', auto)';
    M.forEach(function (row) { row.forEach(function (x) {
      const c = U.el('span'); if (role) c.className = 'cell-' + role;
      c.textContent = (typeof x === 'number') ? x.toFixed(fixed) : x; cells.appendChild(c);
    }); });
    wrap.appendChild(cells); wrap.appendChild(U.el('div', 'bracket r'));
    return wrap;
  }

  /* ============================ 1. 注意力微型算例 ============================ */
  VIZ.register('attn-tiny', function (root) {
    const tokens = ['我', '爱', '学习'];
    // 同一个输入 X 经三组可学习权重投影，Q/K/V 不是 token 自带的标签。
    const X = [[1, 0, 1], [0, 1, 1], [1, 1, 0]];
    const WQ = [[1, 0], [0, 1], [0, 0]];
    const WK = [[1, 0], [1, 1], [-1, 1]];
    const WV = [[1, 1], [-1, 1], [0, 1]];
    const Q = matmul(X, WQ), K = matmul(X, WK), V = matmul(X, WV);
    const dk = 2, sq = Math.sqrt(dk);
    let causal = false, step = 0;
    const steps = ['输入表示 X 与投影权重', '⓪ 投影 XW_Q / XW_K / XW_V', '① 算相似度 QKᵀ', '② 缩放 ÷√dₖ', '③ Softmax 归一化', '④ 加权求和 ×V = 输出'];

    root.innerHTML =
      '<div class="demo-controls">' +
        '<div class="stepper"><button class="btn btn-ghost btn-sm" data-prev>‹ 上一步</button>' +
        '<div class="step-dots" data-dots></div>' +
        '<button class="btn btn-primary btn-sm" data-next>下一步 ›</button></div>' +
        '<label class="chip" style="cursor:pointer;gap:8px"><input type="checkbox" data-causal> 因果掩码（解码器）</label>' +
      '</div>' +
      '<div class="step-label" data-steplabel style="font-weight:700;color:var(--c-text);font-size:1.05rem;margin:6px 0 16px"></div>' +
      '<div data-stage style="overflow-x:auto"></div>' +
      '<div class="legend"><span class="item"><span class="sw" style="background:rgba(10,132,255,.3)"></span>Q 查询</span>' +
        '<span class="item"><span class="sw" style="background:rgba(191,90,242,.3)"></span>K 键</span>' +
        '<span class="item"><span class="sw" style="background:rgba(48,184,94,.3)"></span>V 值</span>' +
        '<span class="item"><span class="sw" style="background:rgba(255,159,10,.4)"></span>注意力权重</span></div>';

    const stage = root.querySelector('[data-stage]');
    const stepLabel = root.querySelector('[data-steplabel]');
    const dots = root.querySelector('[data-dots]');
    steps.forEach(function (_, i) { const d = U.el('div', 'sd'); dots.appendChild(d); });

    function compute() {
      const scores = matmul(Q, transpose(K));
      const scaled = scores.map(function (r) { return r.map(function (x) { return x / sq; }); });
      const masked = scaled.map(function (r, i) { return r.map(function (x, j) { return (causal && j > i) ? -1e9 : x; }); });
      const A = masked.map(function (r) { return U.softmax(r); });
      const out = matmul(A, V);
      return { scores: scores, scaled: scaled, A: A, out: out };
    }
    function rowLabels(M, labels, role, fixed) {
      const cont = U.el('div'); cont.style.display = 'flex'; cont.style.alignItems = 'center'; cont.style.gap = '8px';
      const ltab = U.el('div'); ltab.style.display = 'flex'; ltab.style.flexDirection = 'column'; ltab.style.gap = '3px'; ltab.style.fontSize = '.8rem'; ltab.style.color = 'var(--c-text-3)';
      // align spacing approximately with matrix rows via blank
      cont.appendChild(matEl(M, role, fixed));
      return cont;
    }
    function labeledTokens() {
      const c = U.el('div'); c.style.display = 'flex'; c.style.gap = '6px'; c.style.marginBottom = '4px';
      tokens.forEach(function (t) { const s = U.el('span', 'chip'); s.textContent = t; c.appendChild(s); });
      return c;
    }

    function render() {
      const r = compute();
      dots.querySelectorAll('.sd').forEach(function (d, i) { d.classList.toggle('active', i === step); });
      stepLabel.textContent = (step + 1) + ' / ' + steps.length + ' · ' + steps[step];
      stage.innerHTML = '';
      const flex = U.el('div'); flex.style.display = 'flex'; flex.style.flexWrap = 'wrap'; flex.style.gap = '22px'; flex.style.alignItems = 'center';

      function block(title, node, sub) {
        const b = U.el('div'); b.style.textAlign = 'center';
        const h = U.el('div'); h.style.fontSize = '.82rem'; h.style.fontWeight = '650'; h.style.marginBottom = '8px'; h.style.color = 'var(--c-text-2)'; h.innerHTML = title;
        b.appendChild(h); b.appendChild(node);
        if (sub) { const s = U.el('div', 'muted'); s.style.fontSize = '.74rem'; s.style.marginTop = '6px'; s.innerHTML = sub; b.appendChild(s); }
        return b;
      }
      if (step === 0) {
        flex.appendChild(block('输入表示 X <span class="muted">[3×3]</span>', matEl(X, ''), '每行=一个 token 当前携带的 3 维信息'));
        const weights = U.el('div', 'chip'); weights.textContent = 'W_Q · W_K · W_V';
        flex.appendChild(block('三组可学习权重', weights, '三张 [3×2] 矩阵由训练学到，不是人为贴在 token 上的标签'));
      } else if (step === 1) {
        const groups = [
          ['<span class="tag-q">Q = XW_Q</span>', WQ, Q, 'q'],
          ['<span class="tag-k">K = XW_K</span>', WK, K, 'k'],
          ['<span class="tag-v">V = XW_V</span>', WV, V, 'v']
        ];
        groups.forEach(function (g) {
          const line = U.el('div'); line.style.display = 'flex'; line.style.alignItems = 'center'; line.style.gap = '8px';
          line.appendChild(matEl(X, '')); line.appendChild(arrowEl('×')); line.appendChild(matEl(g[1], g[3])); line.appendChild(arrowEl('=')); line.appendChild(matEl(g[2], g[3]));
          flex.appendChild(block(g[0] + ' <span class="muted">[3×3]×[3×2]=[3×2]</span>', line,
            g[3] === 'q' ? '例：q₁ = [1,0,1]·W_Q = [1,0]。同一个 X 被投影成“找什么 / 我是什么 / 携带什么”。' : '所有数字均由左侧矩阵现场相乘得到。'));
        });
      } else if (step === 2) {
        flex.appendChild(block('<span class="tag-q">Q</span>', matEl(Q, 'q')));
        flex.appendChild(arrowEl('×'));
        flex.appendChild(block('<span class="tag-k">Kᵀ</span>', matEl(transpose(K), 'k')));
        flex.appendChild(arrowEl('='));
        flex.appendChild(block('相似度分数 scores', matEl(r.scores, 'a'), '第 i 行第 j 列 = qᵢ·kⱼ，越大越相关'));
      } else if (step === 3) {
        flex.appendChild(block('scores', matEl(r.scores, 'a')));
        flex.appendChild(arrowEl('÷√2'));
        flex.appendChild(block('缩放后 scaled', matEl(r.scaled, 'a', 3), '÷√dₖ 防止数值过大、softmax 饱和'));
      } else if (step === 4) {
        flex.appendChild(block('scaled' + (causal ? '（上三角已掩码为 -∞）' : ''), matEl(r.scaled.map(function (row, i) { return row.map(function (x, j) { return (causal && j > i) ? '-∞' : x; }); }), 'a', 3)));
        flex.appendChild(arrowEl('按行\nsoftmax'));
        flex.appendChild(block('注意力权重 A', heatMat(r.A), '每行和为 1，表示“这个 token 把注意力按比例分给谁”'));
      } else if (step === 5) {
        flex.appendChild(block('注意力权重 A', heatMat(r.A)));
        flex.appendChild(arrowEl('×'));
        flex.appendChild(block('<span class="tag-v">V</span>', matEl(V, 'v')));
        flex.appendChild(arrowEl('='));
        flex.appendChild(block('输出（每个 token 的新表示）', matEl(r.out, '', 3), '= 对所有 Value 按注意力权重加权平均'));
      }
      stage.appendChild(labeledTokens());
      stage.appendChild(flex);
    }
    function arrowEl(txt) { const d = U.el('div'); d.style.fontSize = '1.3rem'; d.style.color = 'var(--c-text-4)'; d.style.whiteSpace = 'pre'; d.style.fontWeight = '700'; d.textContent = txt; return d; }
    function heatMat(M) {
      const wrap = U.el('div', 'matrix'); wrap.appendChild(U.el('div', 'bracket l'));
      const cells = U.el('div', 'cells'); cells.style.gridTemplateColumns = 'repeat(' + M[0].length + ', auto)';
      M.forEach(function (row) { row.forEach(function (x) {
        const c = U.el('span'); c.textContent = x.toFixed(2); c.style.background = U.attnColor(x); c.style.color = x > 0.5 ? 'var(--heat-ink)' : 'var(--c-text-2)'; cells.appendChild(c);
      }); });
      wrap.appendChild(cells); wrap.appendChild(U.el('div', 'bracket r')); return wrap;
    }

    root.querySelector('[data-next]').addEventListener('click', function () { step = Math.min(steps.length - 1, step + 1); render(); });
    root.querySelector('[data-prev]').addEventListener('click', function () { step = Math.max(0, step - 1); render(); });
    root.querySelector('[data-causal]').addEventListener('change', function (e) { causal = e.target.checked; render(); });
    render();
  });

  /* ============================ 2. 注意力热图 (真实句子) ============================ */
  VIZ.register('attn-heatmap', function (root) {
    const tokens = ['小猫', '追', '老鼠', '，', '因为', '它', '很', '饿'];
    const n = tokens.length;
    // 三个"头"的示意注意力模式 (行=query token, 列=被关注的 key token), 仅作教学示意
    function build(pattern) {
      const M = [];
      for (let i = 0; i < n; i++) {
        const row = new Array(n).fill(0);
        for (let j = 0; j <= i; j++) row[j] = pattern(i, j); // 因果: 只看 ≤ i
        const s = row.reduce(function (a, b) { return a + b; }, 0) || 1;
        M.push(row.map(function (x) { return x / s; }));
      }
      return M;
    }
    const heads = {
      '指代消解': build(function (i, j) {
        // "它"(5) 强烈关注 "小猫"(0); 其他 token 主要关注自己
        if (i === 5) return j === 0 ? 6 : (j === 5 ? 2 : j === 2 ? 1.5 : 0.3);
        return j === i ? 3 : 0.4;
      }),
      '相邻位置': build(function (i, j) { return j === i ? 2 : (j === i - 1 ? 3 : 0.3); }),
      '动词—宾语': build(function (i, j) {
        if (i === 1) return j === 2 ? 5 : (j === 0 ? 2 : 0.3); // 追 -> 老鼠/小猫
        if (i === 7) return j === 5 ? 4 : 0.4; // 饿 -> 它
        return j === i ? 2 : 0.4;
      })
    };
    root.innerHTML =
      '<div class="demo-controls"><div class="segmented" data-head></div>' +
        '<span class="chip">悬停任意词 → 看它把注意力分给了谁</span></div>' +
      '<div style="display:flex;gap:24px;flex-wrap:wrap;align-items:flex-start">' +
        '<div class="scatter-wrap" style="flex:1;min-width:320px" data-flow></div>' +
        '<div data-grid style="overflow-x:auto"></div></div>' +
      '<div class="callout" style="margin-top:16px" data-explain></div>';
    const seg = root.querySelector('[data-head]');
    Object.keys(heads).forEach(function (k, i) { const b = U.el('button'); b.textContent = k; if (i === 0) b.classList.add('active'); b.dataset.k = k; seg.appendChild(b); });
    const flowWrap = root.querySelector('[data-flow]');
    const gridWrap = root.querySelector('[data-grid]');
    const explain = root.querySelector('[data-explain]');
    let curHead = '指代消解', hover = 5;

    function render() {
      const M = heads[curHead];
      // 连线图: tokens 排一行, hover 行画弧线到各列
      const W = 460, H = 150, pad = 30, gap = (W - 2 * pad) / (n - 1);
      flowWrap.innerHTML = '';
      const s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'attn-flow-svg' }); flowWrap.appendChild(s);
      function xpos(i) { return pad + i * gap; }
      // 弧线
      if (hover != null) {
        M[hover].forEach(function (w, j) {
          if (w < 0.02) return;
          const x1 = xpos(hover), x2 = xpos(j), midY = H - 60 - Math.abs(hover - j) * 12;
          const path = svg('path', { d: 'M' + x1 + ',' + (H - 40) + ' Q' + ((x1 + x2) / 2) + ',' + midY + ' ' + x2 + ',' + (H - 40), class: 'attn-line', 'stroke-width': 1 + w * 10, 'stroke-opacity': 0.25 + w * 0.7, fill: 'none' });
          s.appendChild(path);
        });
      }
      tokens.forEach(function (t, i) {
        const g = svg('g'); g.style.cursor = 'pointer';
        const isQ = i === hover;
        const c = svg('circle', { cx: xpos(i), cy: H - 40, r: 6, fill: isQ ? 'var(--role-query)' : 'var(--c-text-4)' });
        const tx = svg('text', { x: xpos(i), y: H - 18, 'text-anchor': 'middle', class: 'scatter-label', style: isQ ? 'fill:var(--role-query);font-weight:700' : '' });
        tx.textContent = t;
        g.appendChild(c); g.appendChild(tx);
        g.addEventListener('mouseenter', function () { hover = i; render(); });
        s.appendChild(g);
      });
      // 热图网格
      gridWrap.innerHTML = '';
      const grid = U.el('div'); grid.style.display = 'inline-grid';
      grid.style.gridTemplateColumns = 'auto repeat(' + n + ', 30px)'; grid.style.gap = '3px'; grid.style.alignItems = 'center';
      grid.appendChild(U.el('div'));
      tokens.forEach(function (t) { const h = U.el('div'); h.style.fontSize = '.62rem'; h.style.textAlign = 'center'; h.style.color = 'var(--c-text-4)'; h.textContent = t; grid.appendChild(h); });
      M.forEach(function (row, i) {
        const rl = U.el('div'); rl.style.fontSize = '.7rem'; rl.style.textAlign = 'right'; rl.style.paddingRight = '6px'; rl.style.color = i === hover ? 'var(--role-query)' : 'var(--c-text-3)'; rl.style.fontWeight = i === hover ? '700' : '400'; rl.textContent = tokens[i];
        grid.appendChild(rl);
        row.forEach(function (w, j) {
          const c = U.el('div', 'heat-cell'); c.style.minWidth = '30px'; c.style.background = w < 0.01 ? 'var(--c-bg-sunken-2)' : U.attnColor(w);
          c.style.color = w > 0.5 ? '#5a2b00' : 'transparent'; c.textContent = w.toFixed(1);
          c.style.opacity = (hover == null || i === hover) ? 1 : 0.3;
          c.addEventListener('mouseenter', function () { hover = i; render(); });
          grid.appendChild(c);
        });
      });
      gridWrap.appendChild(grid);
      const top = heads[curHead][hover].map(function (w, j) { return { t: tokens[j], w: w, self: j === hover }; }).sort(function (a, b) { return b.w - a.w; })[0];
      const focusTxt = top.self
        ? '主要关注<b>自己</b>（' + (top.w * 100).toFixed(0) + '%，保留自身信息）'
        : '把最多的注意力（' + (top.w * 100).toFixed(0) + '%）放在了「' + top.t + '」上';
      explain.innerHTML = '<span class="lbl">「' + curHead + '」头：「' + tokens[hover] + '」</span>它' + focusTxt + '。' +
        (curHead === '指代消解' && hover === 5 ? '这正是 Transformer 的威力——代词「它」一步就关联到了 8 个词之前的「小猫」，而不像 RNN 要逐字传递。' : '不同的"头"学会关注不同类型的关系，多个头并行就能同时捕捉指代、语序、动宾等多种结构。');
    }
    seg.querySelectorAll('button').forEach(function (b) {
      b.addEventListener('click', function () { seg.querySelectorAll('button').forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active'); curHead = b.dataset.k; render(); });
    });
    render();
  });

  /* ============================ 3. 正弦位置编码 ============================ */
  VIZ.register('posenc', function (root) {
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:14px">注意力本身"不分先后"，必须额外注入位置。正弦编码给<b>每个位置</b>一个独特的"指纹"：不同维度是不同频率的正弦波，组合起来就能唯一标定位置。每一行就是一个位置的编码向量，加到该位置的词向量上。</p>' +
      '<div class="demo-controls">' +
        '<div class="slider-row"><label>序列长度 <span class="val" data-vl>24</span></label><input type="range" min="6" max="40" value="24" data-len></div>' +
        '<div class="slider-row"><label>编码维度 d <span class="val" data-vd>32</span></label><input type="range" min="8" max="64" step="2" value="32" data-dim></div>' +
      '</div>' +
      '<div data-canvas style="overflow-x:auto"></div>' +
      '<div class="legend"><span class="item"><span class="sw" style="background:#c0392b"></span>+1</span><span class="item"><span class="sw" style="background:#f5f5f7"></span>0</span><span class="item"><span class="sw" style="background:#1a4f8b"></span>−1</span><span class="item">横=维度 i，纵=位置 pos</span></div>';
    const cv = root.querySelector('[data-canvas]');
    function diverge(v) { // -1..1 -> blue..white..red
      v = U.clamp(v, -1, 1);
      if (v >= 0) { const t = v; return 'rgb(' + Math.round(245 - 53 * t) + ',' + Math.round(245 - 188 * t) + ',' + Math.round(245 - 202 * t) + ')'; }
      const t = -v; return 'rgb(' + Math.round(245 - 219 * t) + ',' + Math.round(245 - 166 * t) + ',' + Math.round(245 - 106 * t) + ')';
    }
    function render() {
      const L = +root.querySelector('[data-len]').value, d = +root.querySelector('[data-dim]').value;
      root.querySelector('[data-vl]').textContent = L; root.querySelector('[data-vd]').textContent = d;
      const cellW = Math.max(8, Math.min(18, 560 / d)), cellH = Math.max(8, Math.min(16, 360 / L));
      const c = document.createElement('canvas'); c.width = d * cellW; c.height = L * cellH; c.style.maxWidth = '100%'; c.style.borderRadius = '8px';
      const ctx = c.getContext('2d');
      for (let pos = 0; pos < L; pos++) for (let i = 0; i < d; i++) {
        const denom = Math.pow(10000, 2 * Math.floor(i / 2) / d);
        const val = (i % 2 === 0) ? Math.sin(pos / denom) : Math.cos(pos / denom);
        ctx.fillStyle = diverge(val); ctx.fillRect(i * cellW, pos * cellH, cellW - 0.5, cellH - 0.5);
      }
      cv.innerHTML = ''; cv.appendChild(c);
    }
    root.querySelector('[data-len]').addEventListener('input', render);
    root.querySelector('[data-dim]').addEventListener('input', render);
    render();
  });

  /* ============================ 4. Transformer 块数据流 ============================ */
  VIZ.register('tblock', function (root) {
    const stages = [
      { lbl: 'LayerNorm', cls: 'norm', shape: '[1, 3, 8]', desc: '把每个 token 向量归一化到稳定范围' },
      { lbl: '多头自注意力 Multi-Head Attention', cls: 'attn', shape: '拆 2 头 → [1,2,3,4] → 注意力 3×3 → 拼回 [1,3,8]', desc: 'token 之间互相通信、按相关性融合信息' },
      { lbl: '残差相加 +Residual', cls: 'resid', shape: 'out = 输入 + 注意力输出', desc: '把子层结果加回主干（残差流），梯度有直通路' },
      { lbl: 'LayerNorm', cls: 'norm', shape: '[1, 3, 8]', desc: '再次归一化' },
      { lbl: '前馈网络 FFN', cls: 'ffn', shape: '[1,3,8] → 升维 [1,3,32] → 降回 [1,3,8]', desc: '逐 token 独立做非线性变换，存取知识' },
      { lbl: '残差相加 +Residual', cls: 'resid', shape: 'out = 输入 + FFN 输出', desc: '第二条残差' }
    ];
    let layer = 1;
    root.innerHTML =
      '<div class="demo-controls">' +
        '<button class="btn btn-primary btn-sm" data-play>▶ 播放数据流</button>' +
        '<button class="btn btn-ghost btn-sm" data-add>再叠一层 ✚</button>' +
        '<span class="chip" data-layer></span>' +
        '<span class="chip">输入：我 / 爱 / 学习（d_model=8）</span>' +
      '</div>' +
      '<div style="display:flex;gap:16px;align-items:stretch">' +
        '<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;color:var(--c-text-4);font-size:.72rem;writing-mode:vertical-rl">残差流 residual stream</div>' +
        '<div class="block-stack" data-stack style="flex:1"></div>' +
      '</div>';
    const stack = root.querySelector('[data-stack]');
    const layerChip = root.querySelector('[data-layer]');
    function render(active) {
      stack.innerHTML = '';
      const inp = U.el('div', 'tblock embed'); inp.innerHTML = '<span class="lbl">输入嵌入 + 位置编码</span><span class="sub">[1, 3, 8]</span>'; stack.appendChild(inp);
      stages.forEach(function (s, i) {
        const conn = U.el('div', 'pipe-connector'); stack.appendChild(conn);
        const b = U.el('div', 'tblock ' + s.cls);
        b.innerHTML = '<span class="lbl">' + s.lbl + '</span><span class="sub">' + s.shape + '</span>';
        if (i === active) { b.style.boxShadow = 'var(--sh-glow)'; b.style.borderColor = 'var(--c-accent)'; b.style.transform = 'scale(1.02)';
          const d = U.el('div'); d.style.fontSize = '.8rem'; d.style.color = 'var(--c-text-3)'; d.style.marginTop = '6px'; d.style.flexBasis = '100%'; d.textContent = s.desc; b.appendChild(d); b.style.flexWrap = 'wrap'; }
        stack.appendChild(b);
      });
      const conn = U.el('div', 'pipe-connector'); stack.appendChild(conn);
      const out = U.el('div', 'tblock out'); out.innerHTML = '<span class="lbl">输出（形状不变，可继续叠下一层）</span><span class="sub">[1, 3, 8]</span>'; stack.appendChild(out);
      layerChip.textContent = '已堆叠 ' + layer + ' 层（GPT-3 有 96 层）';
    }
    let timer = null;
    root.querySelector('[data-play]').addEventListener('click', function () {
      if (timer) { clearInterval(timer); timer = null; }
      let i = 0; render(0);
      timer = setInterval(function () { i++; if (i >= stages.length) { clearInterval(timer); timer = null; render(-1); return; } render(i); }, 900);
    });
    root.querySelector('[data-add]').addEventListener('click', function () { if (timer) { clearInterval(timer); timer = null; } layer++; render(-1); });
    render(-1);
  });

  /* ============================ 5. 交叉熵损失演示 ============================ */
  VIZ.register('xent', function (root) {
    const words = ['好', '热', '糟', '桌子'];
    let logits = [2.0, 1.0, 0.1, -1.0], truth = 0, T = 1;
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:6px">上文「今天 天气 真 ___」。拖动每个候选词的 logit，看 softmax→概率→损失的连锁反应。损失 = −log(正确词的概率)，模型越自信答对，损失越小。</p>' +
      '<div style="display:flex;gap:24px;flex-wrap:wrap">' +
        '<div style="flex:1;min-width:260px"><div data-sliders style="display:flex;flex-direction:column;gap:10px"></div>' +
          '<div class="slider-row" style="margin-top:14px"><label>温度 T <span class="val" data-vt>1.0</span></label><input type="range" min="0.2" max="2" step="0.1" value="1" data-temp></div>' +
          '<div style="margin-top:12px;display:flex;align-items:center;gap:8px"><span style="font-size:.85rem;font-weight:600">正确答案：</span><select class="text-input" data-truth style="width:auto;padding:6px 10px"></select></div>' +
          '<button class="btn btn-ghost btn-sm" data-grad style="margin-top:12px">▼ 自动梯度下降 5 步</button></div>' +
        '<div style="flex:1.3;min-width:280px"><div class="bars" data-bars></div>' +
          '<div class="callout key" data-loss style="margin-top:16px"></div></div>' +
      '</div>';
    const slidersEl = root.querySelector('[data-sliders]');
    const barsEl = root.querySelector('[data-bars]');
    const lossEl = root.querySelector('[data-loss]');
    const truthSel = root.querySelector('[data-truth]');
    words.forEach(function (w, i) {
      const row = U.el('div', 'slider-row');
      row.innerHTML = '<label>logit「' + w + '」<span class="val" data-lv="' + i + '">' + logits[i].toFixed(1) + '</span></label><input type="range" min="-3" max="5" step="0.1" value="' + logits[i] + '" data-li="' + i + '">';
      slidersEl.appendChild(row);
      row.querySelector('input').addEventListener('input', function (e) { logits[i] = +e.target.value; row.querySelector('[data-lv]').textContent = logits[i].toFixed(1); render(); });
      const opt = U.el('option'); opt.value = i; opt.textContent = w; truthSel.appendChild(opt);
    });
    function render() {
      const probs = U.softmax(logits, T);
      const maxp = Math.max.apply(null, probs);
      barsEl.innerHTML = '';
      words.forEach(function (w, i) {
        const row = U.el('div', 'bar-row' + (i === truth ? ' picked' : ''));
        row.innerHTML = '<div class="blabel">' + w + (i === truth ? ' ✓' : '') + '</div>' +
          '<div class="bar-track"><div class="bar-fill prob" style="width:' + (probs[i] * 100).toFixed(1) + '%"></div></div>' +
          '<div class="bval">' + (probs[i] * 100).toFixed(1) + '%</div>';
        barsEl.appendChild(row);
      });
      const loss = -Math.log(probs[truth]);
      const ppl = Math.exp(loss);
      const grad = probs.map(function (p, i) { return p - (i === truth ? 1 : 0); }); // ∂L/∂logit
      lossEl.innerHTML = '<span class="lbl">交叉熵损失 Loss = −log(p「' + words[truth] + '」) = −log(' + probs[truth].toFixed(3) + ') = ' + loss.toFixed(3) + '</span>' +
        '<div style="display:flex;gap:18px;flex-wrap:wrap;margin-top:6px"><span>困惑度 perplexity = e^Loss = <b>' + ppl.toFixed(2) + '</b>（≈犹豫于约 ' + ppl.toFixed(1) + ' 个词）</span></div>' +
        '<div style="margin-top:10px;font-size:.85rem">梯度方向（要降低损失，该如何调 logit）：' +
        words.map(function (w, i) { return '<span style="margin-right:10px">' + w + ' <b style="color:' + (grad[i] < 0 ? 'var(--role-value)' : 'var(--role-logit)') + '">' + (grad[i] < 0 ? '↑升' : '↓降') + '</b></span>'; }).join('') +
        '<br><span class="muted" style="font-size:.8rem">规律：正确词的 logit 该升高，其余该降低——梯度恰好等于 (概率 − 目标)。</span></div>';
    }
    root.querySelector('[data-temp]').addEventListener('input', function (e) { T = +e.target.value; root.querySelector('[data-vt]').textContent = T.toFixed(1); render(); });
    truthSel.addEventListener('change', function (e) { truth = +e.target.value; render(); });
    root.querySelector('[data-grad]').addEventListener('click', function () {
      let n = 0; const iv = setInterval(function () {
        const probs = U.softmax(logits, T);
        logits = logits.map(function (z, i) { return z - 0.8 * (probs[i] - (i === truth ? 1 : 0)); });
        words.forEach(function (_, i) { const inp = slidersEl.querySelector('[data-li="' + i + '"]'); inp.value = logits[i]; slidersEl.querySelector('[data-lv="' + i + '"]').textContent = logits[i].toFixed(1); });
        render(); if (++n >= 5) clearInterval(iv);
      }, 350);
    });
    render();
  });

  /* ============================ Transformer 前向通路全景 ============================ */
  VIZ.register('transformer-io', function (root) {
    const d = 8, V = '5万';
    const stages = [
      { i: '📝', t: '输入文本', sh: '「我 爱 学习」', dd: '用户给定一段文字，这里是 3 个词。整段旅程从这里开始。' },
      { i: '✂️', t: '分词 → token id', sh: '[我, 爱, 学习] → [101, 234, 567]', dd: '分词器把文字切成 token，并查出每个 token 的整数编号（id 为示意）。' },
      { i: '🔢', t: '词嵌入查表', sh: '→ 形状 [3, ' + d + ']', dd: '每个 id 在嵌入表里查出一个 ' + d + ' 维向量（真实模型常 512~12288 维）。3 个 token 叠成 3×' + d + ' 的矩阵。' },
      { i: '➕', t: '加位置编码', sh: '[3, ' + d + '] （形状不变）', dd: '叠加位置信息，让模型知道词序。到这里，才算真正"进入 Transformer 的输入"。' },
      { i: '🧱', t: '× N 层 Transformer 块', sh: '[3, ' + d + '] → … → [3, ' + d + ']', dd: '每层 = 层归一化 → 多头自注意力 →+残差→ 层归一化 → 前馈网络 →+残差。注意力让 token 互相通信，FFN 各自计算。形状始终不变，所以能一直往上堆（GPT-3 堆 96 层）。' },
      { i: '⚖️', t: '最终层归一化', sh: '[3, ' + d + ']', dd: '对最后一层输出再做一次归一化，稳住数值。' },
      { i: '🔄', t: '反嵌入（投影回词表）', sh: '[3, ' + d + '] × [' + d + ', ' + V + '] = [3, ' + V + ']', dd: '乘以词表矩阵，把每个位置的 ' + d + ' 维向量投影回"词表大小"维。' },
      { i: '📊', t: '得到 logits', sh: '[3, ' + V + ']', dd: '每个位置都得到一行 logits（词表里每个词的原始分数）。要预测下一个词，只取最后一个位置那一行。' },
      { i: '🎲', t: 'softmax → 下一个词概率', sh: '[' + V + '] → 概率分布', dd: '对最后位置的 logits 做 softmax，得到"下一个词"的概率分布。到这里，一次完整的"输入 → 输出"前向传播就走完了。' }
    ];
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:14px">跟着「我 爱 学习」走一遍<b>完整的前向传播</b>：一串文字如何一步步变成"下一个词的概率"。<b>点任意阶段</b>看它此刻的<b>张量形状</b>与作用。（维度 d=' + d + ' 为示意，真实模型为几百到上万维。）</p>' +
      '<div class="pipeline" data-stages></div>';
    const cont = root.querySelector('[data-stages]');
    stages.forEach(function (s, idx) {
      const el = U.el('div', 'pipe-stage');
      el.innerHTML = '<div class="pnum">' + s.i + '</div><div style="min-width:0"><div class="ptitle">' + (idx + 1) + '. ' + s.t + '</div>' +
        '<div class="pdesc mono" style="color:var(--c-accent-text);white-space:normal">' + s.sh + '</div>' +
        '<div class="pdetail">' + s.dd + '</div></div>';
      el.addEventListener('click', function () {
        const was = el.classList.contains('active');
        cont.querySelectorAll('.pipe-stage').forEach(function (x) { x.classList.remove('active'); });
        if (!was) el.classList.add('active');
      });
      cont.appendChild(el);
      if (idx < stages.length - 1) { cont.appendChild(U.el('div', 'pipe-connector')); }
    });
  });

})();
