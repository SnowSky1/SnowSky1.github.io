/* =============================================================================
   viz-training.js — 训练机制深入演算
   1. backprop  一个 2→2→1 小网络的【前向传播 + 反向传播 + 梯度下降】完整数值演算
   2. losses    损失函数全家桶 (MSE / MAE / Huber / 交叉熵) 可交互曲线
   3. layernorm 层归一化的逐步数值演算
   依赖: window.U, window.VIZ
   ========================================================================== */
(function () {
  'use strict';
  const U = window.U, VIZ = window.VIZ;
  const SVGNS = 'http://www.w3.org/2000/svg';
  function svg(t, a) { const e = document.createElementNS(SVGNS, t); if (a) for (const k in a) e.setAttribute(k, a[k]); return e; }
  function f3(x) { return (Math.round(x * 1000) / 1000).toFixed(3); }
  function f2(x) { return (Math.round(x * 100) / 100).toFixed(2); }

  /* ============================ 1. 前向 + 反向传播 ============================ */
  VIZ.register('backprop', function (root) {
    const INIT = { W1: [[0.1, 0.3], [0.2, 0.1]], b1: [0, 0], W2: [0.5, -0.4], b2: 0.1, x: [1, 2], y: 1 };
    let S, fwd, bwd, phase, step, history, lr, timer;

    function clone(o) { return JSON.parse(JSON.stringify(o)); }
    function relu(z) { return z > 0 ? z : 0; }
    function reluD(z) { return z > 0 ? 1 : 0; }
    function forward(s) {
      const z1 = s.W1[0][0] * s.x[0] + s.W1[0][1] * s.x[1] + s.b1[0];
      const z2 = s.W1[1][0] * s.x[0] + s.W1[1][1] * s.x[1] + s.b1[1];
      const a1 = relu(z1), a2 = relu(z2);
      const zo = s.W2[0] * a1 + s.W2[1] * a2 + s.b2;
      const yhat = zo; // 线性输出 (回归)
      const L = 0.5 * (yhat - s.y) * (yhat - s.y);
      return { z1: z1, z2: z2, a1: a1, a2: a2, zo: zo, yhat: yhat, L: L };
    }
    function backward(s, f) {
      const dyhat = f.yhat - s.y;           // ∂L/∂ŷ  (= ∂L/∂zo, 线性)
      const dzo = dyhat;
      const dW2 = [dzo * f.a1, dzo * f.a2];
      const db2 = dzo;
      const da1 = dzo * s.W2[0], da2 = dzo * s.W2[1];
      const dz1 = da1 * reluD(f.z1), dz2 = da2 * reluD(f.z2);
      const dW1 = [[dz1 * s.x[0], dz1 * s.x[1]], [dz2 * s.x[0], dz2 * s.x[1]]];
      const db1 = [dz1, dz2];
      return { dyhat: dyhat, dzo: dzo, dW2: dW2, db2: db2, da1: da1, da2: da2, dz1: dz1, dz2: dz2, dW1: dW1, db1: db1 };
    }
    function recompute() { fwd = forward(S); bwd = backward(S, fwd); }
    function applyUpdate() {
      const Lb = fwd.L;
      S.W1[0][0] -= lr * bwd.dW1[0][0]; S.W1[0][1] -= lr * bwd.dW1[0][1];
      S.W1[1][0] -= lr * bwd.dW1[1][0]; S.W1[1][1] -= lr * bwd.dW1[1][1];
      S.W2[0] -= lr * bwd.dW2[0]; S.W2[1] -= lr * bwd.dW2[1];
      S.b2 -= lr * bwd.db2; S.b1[0] -= lr * bwd.db1[0]; S.b1[1] -= lr * bwd.db1[1];
      recompute(); step++; history.push(fwd.L);
      return Lb;
    }
    function reset() { S = clone(INIT); phase = 'init'; step = 0; history = []; lr = 0.1; recompute(); history.push(fwd.L); }
    reset();

    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:12px">一个最小的神经网络：2 个输入 → 2 个隐藏神经元（ReLU）→ 1 个输出，用<b>均方误差</b>当损失。' +
      '前馈网络 FFN 本质就是这样一个小网络。下面把<b>每个数、每条梯度</b>都算给你看——点按钮逐阶段走，或直接"自动训练"看损失下降。</p>' +
      '<div class="demo-controls">' +
        '<button class="btn btn-ghost btn-sm" data-p="fwd">① 前向传播</button>' +
        '<button class="btn btn-ghost btn-sm" data-p="loss">② 算损失</button>' +
        '<button class="btn btn-ghost btn-sm" data-p="bwd">③ 反向传播</button>' +
        '<button class="btn btn-primary btn-sm" data-p="upd">④ 更新权重</button>' +
        '<button class="btn btn-ghost btn-sm" data-auto>▶ 自动训练 40 步</button>' +
        '<button class="btn btn-ghost btn-sm" data-reset>重置</button>' +
        '<div class="slider-row" style="min-width:150px"><label>学习率 η <span class="val" data-vlr>0.10</span></label><input type="range" min="0.01" max="0.5" step="0.01" value="0.1" data-lr></div>' +
      '</div>' +
      '<div style="display:flex;gap:20px;flex-wrap:wrap;align-items:flex-start;margin-top:8px">' +
        '<div style="flex:1.2;min-width:300px"><div class="scatter-wrap" data-net></div>' +
          '<div data-loss style="margin-top:8px"></div></div>' +
        '<div style="flex:1;min-width:280px"><div class="callout key" data-panel style="margin:0"></div></div>' +
      '</div>';

    const netWrap = root.querySelector('[data-net]');
    const panel = root.querySelector('[data-panel]');
    const lossWrap = root.querySelector('[data-loss]');

    const POS = { x0: [60, 95], x1: [60, 215], h0: [285, 75], h1: [285, 235], o: [505, 155] };
    const showVals = function () { return phase !== 'init'; };
    const showLoss = function () { return phase === 'loss' || phase === 'bwd' || phase === 'upd'; };
    const showGrad = function () { return phase === 'bwd' || phase === 'upd'; };

    function edge(p1, p2, w, g, gradOn) {
      const g1 = svg('g');
      const ln = svg('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: gradOn ? 'var(--role-logit)' : 'var(--c-border-strong)', 'stroke-width': gradOn ? 2.5 : Math.max(1, Math.min(5, Math.abs(w) * 4)) });
      g1.appendChild(ln);
      const mx = (p1[0] + p2[0]) / 2, my = (p1[1] + p2[1]) / 2;
      const t = svg('text', { x: mx, y: my - 4, 'text-anchor': 'middle', style: 'font-size:11px;font-weight:700;fill:var(--c-text-2)' }); t.textContent = f2(w);
      g1.appendChild(t);
      if (gradOn) {
        const gt = svg('text', { x: mx, y: my + 12, 'text-anchor': 'middle', style: 'font-size:10px;font-weight:700;fill:var(--role-logit)' }); gt.textContent = '∂' + f3(g); g1.appendChild(gt);
      }
      return g1;
    }
    function node(p, name, val, color) {
      const g = svg('g');
      g.appendChild(svg('circle', { cx: p[0], cy: p[1], r: 26, fill: 'var(--c-bg-elev)', stroke: color || 'var(--c-border-strong)', 'stroke-width': 2 }));
      const nm = svg('text', { x: p[0], y: p[1] - 32, 'text-anchor': 'middle', style: 'font-size:12px;font-weight:700;fill:var(--c-text-3)' }); nm.textContent = name; g.appendChild(nm);
      if (val != null) { const v = svg('text', { x: p[0], y: p[1] + 4, 'text-anchor': 'middle', style: 'font-size:12px;font-weight:700;fill:var(--c-text);font-family:var(--font-mono)' }); v.textContent = val; g.appendChild(v); }
      return g;
    }

    function render() {
      // 网络图
      netWrap.innerHTML = '';
      const s = svg('svg', { viewBox: '0 0 560 310', class: 'scatter-svg' });
      const gOn = showGrad();
      s.appendChild(edge(POS.x0, POS.h0, S.W1[0][0], bwd.dW1[0][0], gOn));
      s.appendChild(edge(POS.x1, POS.h0, S.W1[0][1], bwd.dW1[0][1], gOn));
      s.appendChild(edge(POS.x0, POS.h1, S.W1[1][0], bwd.dW1[1][0], gOn));
      s.appendChild(edge(POS.x1, POS.h1, S.W1[1][1], bwd.dW1[1][1], gOn));
      s.appendChild(edge(POS.h0, POS.o, S.W2[0], bwd.dW2[0], gOn));
      s.appendChild(edge(POS.h1, POS.o, S.W2[1], bwd.dW2[1], gOn));
      s.appendChild(node(POS.x0, 'x₁', f2(S.x[0]), 'var(--role-pos)'));
      s.appendChild(node(POS.x1, 'x₂', f2(S.x[1]), 'var(--role-pos)'));
      s.appendChild(node(POS.h0, 'h₁ (ReLU)', showVals() ? f3(fwd.a1) : null, 'var(--role-query)'));
      s.appendChild(node(POS.h1, 'h₂ (ReLU)', showVals() ? f3(fwd.a2) : null, 'var(--role-query)'));
      s.appendChild(node(POS.o, 'ŷ', showVals() ? f3(fwd.yhat) : null, 'var(--role-logit)'));
      if (showVals()) { const ty = svg('text', { x: POS.o[0], y: POS.o[1] + 50, 'text-anchor': 'middle', style: 'font-size:11px;fill:var(--c-text-3)' }); ty.textContent = '目标 y = ' + f2(S.y); s.appendChild(ty); }
      netWrap.appendChild(s);

      // 损失曲线
      if (history.length) {
        const W = 560, H = 60, n = history.length, mx = Math.max.apply(null, history) || 1;
        const ls = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'scatter-svg' });
        let dd = '';
        history.forEach(function (v, i) { const px = n > 1 ? (i / (n - 1)) * W : 0; const py = H - 6 - (v / mx) * (H - 12); dd += (i === 0 ? 'M' : 'L') + px + ',' + py; });
        ls.appendChild(svg('path', { d: dd, fill: 'none', stroke: 'var(--role-prob)', 'stroke-width': 2 }));
        lossWrap.innerHTML = '<div style="font-size:.78rem;color:var(--c-text-3);margin-bottom:2px">损失随训练步下降（' + step + ' 步，当前 L = ' + f3(fwd.L) + '）</div>';
        lossWrap.appendChild(ls);
      }

      // 计算面板
      let html = '';
      if (phase === 'init') {
        html = '<span class="lbl">点"① 前向传播"开始</span>网络当前权重已标在每条连线上。输入 x=[' + f2(S.x[0]) + ', ' + f2(S.x[1]) + ']，目标 y=' + f2(S.y) + '。';
      } else if (phase === 'fwd') {
        html = '<span class="lbl">① 前向传播：从输入算到输出</span>' +
          '<div class="mono" style="font-size:.82rem;line-height:1.9">' +
          'z₁ = ' + f2(S.W1[0][0]) + '·' + f2(S.x[0]) + ' + ' + f2(S.W1[0][1]) + '·' + f2(S.x[1]) + ' = ' + f3(fwd.z1) + ' → ReLU → a₁=<b>' + f3(fwd.a1) + '</b><br>' +
          'z₂ = ' + f2(S.W1[1][0]) + '·' + f2(S.x[0]) + ' + ' + f2(S.W1[1][1]) + '·' + f2(S.x[1]) + ' = ' + f3(fwd.z2) + ' → ReLU → a₂=<b>' + f3(fwd.a2) + '</b><br>' +
          'ŷ = ' + f2(S.W2[0]) + '·' + f3(fwd.a1) + ' + ' + f2(S.W2[1]) + '·' + f3(fwd.a2) + ' + ' + f2(S.b2) + ' = <b>' + f3(fwd.yhat) + '</b></div>';
      } else if (phase === 'loss') {
        html = '<span class="lbl">② 算损失（均方误差）</span>' +
          '<div class="mono" style="font-size:.86rem;line-height:1.9">L = ½(ŷ − y)² = ½(' + f3(fwd.yhat) + ' − ' + f2(S.y) + ')² = <b style="color:var(--role-logit)">' + f3(fwd.L) + '</b></div>' +
          '<p style="font-size:.82rem;margin-top:6px">损失衡量"预测离目标多远"。下一步用反向传播算出：每个权重该往哪调，才能让这个 L 变小。</p>';
      } else if (phase === 'bwd') {
        html = '<span class="lbl">③ 反向传播：链式法则，从损失倒推每个梯度</span>' +
          '<div class="mono" style="font-size:.78rem;line-height:1.85">' +
          '∂L/∂ŷ = ŷ−y = <b>' + f3(bwd.dyhat) + '</b><br>' +
          '<span style="color:var(--c-text-3)">— 输出层权重 —</span><br>' +
          '∂L/∂w₅ = ∂L/∂ŷ · a₁ = ' + f3(bwd.dyhat) + '·' + f3(fwd.a1) + ' = <b>' + f3(bwd.dW2[0]) + '</b><br>' +
          '∂L/∂w₆ = ∂L/∂ŷ · a₂ = <b>' + f3(bwd.dW2[1]) + '</b><br>' +
          '<span style="color:var(--c-text-3)">— 传回隐藏层 (× ReLU′) —</span><br>' +
          '∂L/∂a₁ = ∂L/∂ŷ · w₅ = ' + f3(bwd.dyhat) + '·' + f2(S.W2[0]) + ' = ' + f3(bwd.da1) + ' → ∂L/∂z₁=<b>' + f3(bwd.dz1) + '</b><br>' +
          '∂L/∂w₁ = ∂L/∂z₁ · x₁ = ' + f3(bwd.dz1) + '·' + f2(S.x[0]) + ' = <b>' + f3(bwd.dW1[0][0]) + '</b><br>' +
          '∂L/∂w₂ = ∂L/∂z₁ · x₂ = <b>' + f3(bwd.dW1[0][1]) + '</b> &nbsp; (w₃,w₄ 同理)</div>' +
          '<p style="font-size:.8rem;margin-top:6px;color:var(--c-text-3)">关键：一次反向扫描就把<b>所有</b>梯度算出来——每个梯度都复用了它右边已算好的结果，这就是反向传播的高效之处。</p>';
      } else if (phase === 'upd') {
        html = '<span class="lbl">④ 更新权重：参数 ← 参数 − η · 梯度</span>' +
          '<div class="mono" style="font-size:.8rem;line-height:1.9">' +
          '例：w₅ ← ' + f2(stash.W2_0) + ' − ' + f2(lr) + '·(' + f3(stash.dW2_0) + ') = <b>' + f2(S.W2[0]) + '</b><br>' +
          'w₁ ← ' + f2(stash.W1_00) + ' − ' + f2(lr) + '·(' + f3(stash.dW1_00) + ') = <b>' + f2(S.W1[0][0]) + '</b></div>' +
          '<p style="font-size:.86rem;margin-top:8px">损失 <b>' + f3(stash.Lb) + '</b> → <b style="color:var(--role-prob)">' + f3(fwd.L) + '</b>。' +
          '梯度为正的权重被调小、为负的被调大，朝让损失下降的方向各挪一小步。反复做，就是"训练"。</p>';
      }
      panel.innerHTML = html;
      root.querySelectorAll('[data-p]').forEach(function (b) { b.classList.toggle('btn-primary', b.dataset.p === phase); b.classList.toggle('btn-ghost', b.dataset.p !== phase); });
    }

    let stash = {};
    function goUpdate() {
      stash = { W2_0: S.W2[0], dW2_0: bwd.dW2[0], W1_00: S.W1[0][0], dW1_00: bwd.dW1[0][0] };
      const Lb = applyUpdate(); stash.Lb = Lb; phase = 'upd'; render();
    }
    root.querySelectorAll('[data-p]').forEach(function (b) {
      b.addEventListener('click', function () { if (b.dataset.p === 'upd') goUpdate(); else { phase = b.dataset.p; render(); } });
    });
    root.querySelector('[data-lr]').addEventListener('input', function (e) { lr = +e.target.value; root.querySelector('[data-vlr]').textContent = lr.toFixed(2); });
    root.querySelector('[data-reset]').addEventListener('click', function () { if (timer) { clearInterval(timer); timer = null; } reset(); render(); });
    root.querySelector('[data-auto]').addEventListener('click', function () {
      if (timer) { clearInterval(timer); timer = null; return; }
      let n = 0; timer = setInterval(function () { goUpdate(); if (++n >= 40) { clearInterval(timer); timer = null; } }, 120);
    });
    render();
  });

  /* ============================ 2. 损失函数全家桶 ============================ */
  VIZ.register('losses', function (root) {
    let mode = 'reg', pos = 1.4; // reg: 误差 e; cls: 概率 p
    root.innerHTML =
      '<div class="demo-controls"><div class="segmented" data-mode>' +
        '<button data-m="reg" class="active">回归损失（看误差）</button>' +
        '<button data-m="cls">分类损失（看概率）</button>' +
      '</div><span class="chip" data-tip>拖动竖线试试</span></div>' +
      '<div style="display:flex;gap:20px;flex-wrap:wrap;align-items:flex-start">' +
        '<div style="flex:1.1;min-width:300px"><div class="scatter-wrap" data-chart></div></div>' +
        '<div style="flex:1;min-width:260px"><div data-readout class="bars"></div>' +
          '<div class="callout" data-note style="margin-top:14px"></div></div>' +
      '</div>';
    const chartWrap = root.querySelector('[data-chart]');
    const readout = root.querySelector('[data-readout]');
    const note = root.querySelector('[data-note]');
    const W = 480, H = 320, padL = 46, padB = 36, padT = 14, padR = 14;

    function huber(e, d) { const a = Math.abs(e); return a <= d ? 0.5 * e * e : d * (a - 0.5 * d); }
    function curvesReg() {
      return [
        { name: 'MSE 平方误差', color: 'var(--role-logit)', f: function (e) { return e * e; }, formula: 'L = (ŷ − y)²' },
        { name: 'MAE 绝对误差', color: 'var(--role-query)', f: function (e) { return Math.abs(e); }, formula: 'L = |ŷ − y|' },
        { name: 'Huber (δ=1)', color: 'var(--role-value)', f: function (e) { return huber(e, 1); }, formula: '小误差像 MSE，大误差像 MAE' }
      ];
    }
    function render() {
      const isReg = mode === 'reg';
      const xMin = isReg ? -3 : 0.02, xMax = isReg ? 3 : 1;
      const yMax = isReg ? 5 : 4;
      function X(v) { return padL + (v - xMin) / (xMax - xMin) * (W - padL - padR); }
      function Y(v) { return H - padB - U.clamp(v, 0, yMax) / yMax * (H - padB - padT); }
      const s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'scatter-svg', style: 'touch-action:none' });
      // 轴
      s.appendChild(svg('line', { x1: padL, y1: H - padB, x2: W - padR, y2: H - padB, stroke: 'var(--c-border-strong)' }));
      s.appendChild(svg('line', { x1: padL, y1: padT, x2: padL, y2: H - padB, stroke: 'var(--c-border-strong)' }));
      const xlab = svg('text', { x: (padL + W - padR) / 2, y: H - 6, 'text-anchor': 'middle', style: 'font-size:11px;fill:var(--c-text-3)' });
      xlab.textContent = isReg ? '预测误差  e = ŷ − y' : '模型给"正确答案"的概率 p'; s.appendChild(xlab);
      const ylab = svg('text', { x: 12, y: (padT + H - padB) / 2, 'text-anchor': 'middle', transform: 'rotate(-90 12 ' + ((padT + H - padB) / 2) + ')', style: 'font-size:11px;fill:var(--c-text-3)' }); ylab.textContent = '损失 L'; s.appendChild(ylab);
      // 0 刻度
      if (isReg) { const x0 = X(0); s.appendChild(svg('line', { x1: x0, y1: padT, x2: x0, y2: H - padB, stroke: 'var(--c-hairline)', 'stroke-dasharray': '3 3' })); }

      const curves = isReg ? curvesReg() : [{ name: '交叉熵 Cross-Entropy', color: 'var(--role-logit)', f: function (p) { return -Math.log(p); }, formula: 'L = −log(p_正确)' }];
      curves.forEach(function (c) {
        let dd = ''; const N = 120;
        for (let i = 0; i <= N; i++) { const v = xMin + (i / N) * (xMax - xMin); const yy = c.f(v); const px = X(v), py = Y(yy); dd += (i === 0 ? 'M' : 'L') + px.toFixed(1) + ',' + py.toFixed(1); }
        s.appendChild(svg('path', { d: dd, fill: 'none', stroke: c.color, 'stroke-width': 2.5 }));
      });
      // 当前竖线
      const cx = X(pos);
      s.appendChild(svg('line', { x1: cx, y1: padT, x2: cx, y2: H - padB, stroke: 'var(--c-text)', 'stroke-width': 1.5, 'stroke-dasharray': '4 3' }));
      s.appendChild(svg('circle', { cx: cx, cy: H - padB, r: 7, fill: 'var(--c-text)', style: 'cursor:grab' }));
      chartWrap.innerHTML = ''; chartWrap.appendChild(s);

      // 读数
      readout.innerHTML = '';
      let mxv = 0; curves.forEach(function (c) { mxv = Math.max(mxv, c.f(pos)); }); mxv = mxv || 1;
      curves.forEach(function (c) {
        const v = c.f(pos);
        const row = U.el('div', 'bar-row');
        row.innerHTML = '<div class="blabel" style="text-align:left">' + c.name + '</div><div class="bar-track"><div class="bar-fill" style="width:' + (U.clamp(v / (isReg ? 9 : 5), 0, 1) * 100) + '%;background:' + c.color + '"></div></div><div class="bval">' + f3(v) + '</div>';
        readout.appendChild(row);
      });
      note.innerHTML = isReg
        ? '<span class="lbl">回归：预测一个连续值</span>当前误差 e=' + f2(pos) + '。<b>MSE</b> 把误差平方——大错被狠狠放大，对离群点敏感、但梯度光滑好优化。<b>MAE</b> 线性增长，对离群点更稳健。<b>Huber</b> 取两者之长：小误差像 MSE 光滑，大误差像 MAE 抗噪。'
        : '<span class="lbl">分类：预测"是哪一类"</span>模型给正确答案的概率 p=' + f2(pos) + '，交叉熵损失 = −log(p) = <b>' + f3(-Math.log(pos)) + '</b>。p→1 损失→0；p→0 损失→∞（对"自信地答错"惩罚极重）。<b>大模型预测下一个 token，用的就是交叉熵。</b>';
    }
    function setFromPointer(ev) {
      const s = chartWrap.querySelector('svg'); if (!s) return;
      const rect = s.getBoundingClientRect();
      const sx = (ev.touches ? ev.touches[0].clientX : ev.clientX) - rect.left;
      const isReg = mode === 'reg', xMin = isReg ? -3 : 0.02, xMax = isReg ? 3 : 1;
      const v = xMin + (sx / rect.width * W - padL) / (W - padL - padR) * (xMax - xMin);
      pos = U.clamp(v, xMin, xMax); render();
    }
    let dragging = false;
    chartWrap.addEventListener('pointerdown', function (e) { dragging = true; setFromPointer(e); });
    window.addEventListener('pointermove', function (e) { if (dragging) setFromPointer(e); });
    window.addEventListener('pointerup', function () { dragging = false; });
    root.querySelectorAll('[data-mode] button').forEach(function (b) {
      b.addEventListener('click', function () { root.querySelectorAll('[data-mode] button').forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active'); mode = b.dataset.m; pos = mode === 'reg' ? 1.4 : 0.6; render(); });
    });
    render();
  });

  /* ============================ 3. 层归一化逐步演算 ============================ */
  VIZ.register('layernorm', function (root) {
    let vals = [1, 3, 5, 7], gamma = 2, beta = 1;
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:12px">层归一化对<b>每个 token 向量</b>做：减均值、除标准差，再用可学习的 γ、β 缩放平移。改改下面的数，看它怎么把任意尺度"拉回"稳定范围。</p>' +
      '<div class="demo-controls" data-inputs style="gap:10px"></div>' +
      '<div class="demo-controls"><div class="slider-row" style="min-width:140px"><label>γ (缩放) <span class="val" data-vg>2.0</span></label><input type="range" min="0.2" max="3" step="0.1" value="2" data-g></div>' +
      '<div class="slider-row" style="min-width:140px"><label>β (平移) <span class="val" data-vb>1.0</span></label><input type="range" min="-2" max="3" step="0.1" value="1" data-b></div></div>' +
      '<div class="callout key" data-out style="margin-top:6px"></div>';
    const inWrap = root.querySelector('[data-inputs]');
    vals.forEach(function (v, i) {
      const w = U.el('div', 'slider-row'); w.style.minWidth = '110px';
      w.innerHTML = '<label>x' + (i + 1) + ' <span class="val" data-vx="' + i + '">' + v + '</span></label><input type="range" min="-2" max="10" step="0.5" value="' + v + '" data-x="' + i + '">';
      w.querySelector('input').addEventListener('input', function (e) { vals[i] = +e.target.value; w.querySelector('[data-vx]').textContent = vals[i]; render(); });
      inWrap.appendChild(w);
    });
    function render() {
      const n = vals.length, mean = vals.reduce(function (a, b) { return a + b; }, 0) / n;
      const varr = vals.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / n;
      const std = Math.sqrt(varr + 1e-5);
      const norm = vals.map(function (v) { return (v - mean) / std; });
      const out = norm.map(function (v) { return gamma * v + beta; });
      root.querySelector('[data-out]').innerHTML =
        '<span class="lbl">逐步演算</span>' +
        '<div class="mono" style="font-size:.84rem;line-height:1.9">' +
        '均值 μ = (' + vals.join('+') + ')/' + n + ' = <b>' + f2(mean) + '</b><br>' +
        '方差 σ² = ' + f3(varr) + ' → 标准差 σ = <b>' + f3(std) + '</b><br>' +
        '归一化 x̂ = (x−μ)/σ = [' + norm.map(f2).join(', ') + ']<br>' +
        '输出 y = γ·x̂ + β = [' + out.map(f2).join(', ') + ']</div>' +
        '<p style="font-size:.82rem;margin-top:6px;color:var(--c-text-3)">无论输入多大多小，x̂ 总被拉到均值 0、方差 1 的稳定范围；γ、β 再给模型一点"微调回去"的自由度。</p>';
    }
    root.querySelector('[data-g]').addEventListener('input', function (e) { gamma = +e.target.value; root.querySelector('[data-vg]').textContent = gamma.toFixed(1); render(); });
    root.querySelector('[data-b]').addEventListener('input', function (e) { beta = +e.target.value; root.querySelector('[data-vb]').textContent = beta.toFixed(1); render(); });
    render();
  });

})();
