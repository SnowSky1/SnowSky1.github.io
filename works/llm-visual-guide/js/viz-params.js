/* =============================================================================
   viz-params.js — 参数都去哪了 (3Blue1Brown 式 punchline)
   把模型参数按 注意力 / 前馈MLP / 嵌入 三类拆开, 现场按架构超参算占比。
   反直觉结论: MLP 才是参数大头(~⅔), 注意力只占~⅓; 嵌入在小模型很大、大模型<1%。
   ========================================================================== */
(function () {
  'use strict';
  const U = window.U, VIZ = window.VIZ;

  VIZ.register('param-budget', function (root) {
    // 公开的真实架构超参 (d=模型维度, L=层数, V=词表, ctx=上下文)
    const models = {
      'gpt2':  { name: 'GPT-2 (124M)',  d: 768,   L: 12, V: 50257, ctx: 1024 },
      'gpt3':  { name: 'GPT-3 (175B)',  d: 12288, L: 96, V: 50257, ctx: 2048 }
    };
    function calc(m) {
      const d = m.d, L = m.L;
      const attn = 4 * d * d * L;          // Wq,Wk,Wv,Wo 各 d×d
      const mlp = 8 * d * d * L;            // 两层 d×4d，合计 8d²
      const embed = m.V * d + m.ctx * d;    // 词嵌入(权重绑定，算一次) + 位置嵌入
      const total = attn + mlp + embed;
      return { attn: attn, mlp: mlp, embed: embed, total: total };
    }
    const colors = { attn: 'var(--role-query)', mlp: 'var(--role-ffn)', embed: 'var(--role-pos)' };
    function fmt(n) {
      if (n >= 1e9) return (n / 1e9).toFixed(n >= 1e10 ? 0 : 1) + 'B';
      if (n >= 1e6) return (n / 1e6).toFixed(0) + 'M';
      return (n / 1e3).toFixed(0) + 'K';
    }
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:12px">大家常以为“注意力就是模型”。其实<b>在每个 Transformer 层里，前馈 MLP 的参数恒是注意力的 2 倍</b>（8d²·L 对 4d²·L）——忽略嵌入时大约就是 ⅔ 对 ⅓。下面<b>现场算</b>，还能看到一个反直觉对比：嵌入层在 GPT-2 占了三成，到 GPT-3 却 &lt;0.5%。</p>' +
      '<div class="demo-controls"><div class="segmented" data-m>' +
        '<button data-k="gpt2">GPT-2 (124M)</button>' +
        '<button data-k="gpt3" class="active">GPT-3 (175B)</button>' +
      '</div></div>' +
      '<div data-bar style="margin:18px 0"></div>' +
      '<div data-rows class="bars"></div>' +
      '<div class="callout key" data-note style="margin-top:16px"></div>';
    const barEl = root.querySelector('[data-bar]');
    const rowsEl = root.querySelector('[data-rows]');
    const noteEl = root.querySelector('[data-note]');
    let cur = 'gpt3';

    function render() {
      const m = models[cur], p = calc(m);
      const parts = [
        { k: 'mlp', label: '前馈网络 MLP', sub: '8·d²·L', val: p.mlp },
        { k: 'attn', label: '注意力 Attention', sub: '4·d²·L', val: p.attn },
        { k: 'embed', label: '嵌入 Embedding', sub: 'V·d + ctx·d', val: p.embed }
      ];
      // 堆叠条
      barEl.innerHTML = '';
      const track = U.el('div'); track.style.display = 'flex'; track.style.height = '40px'; track.style.borderRadius = '10px'; track.style.overflow = 'hidden'; track.style.boxShadow = 'var(--sh-1)';
      parts.forEach(function (pt) {
        const seg = U.el('div'); const pct = pt.val / p.total * 100;
        seg.style.width = pct + '%'; seg.style.background = colors[pt.k]; seg.style.display = 'grid'; seg.style.placeItems = 'center';
        seg.style.color = '#fff'; seg.style.fontSize = '.78rem'; seg.style.fontWeight = '700'; seg.style.minWidth = pct > 6 ? 'auto' : '0'; seg.style.overflow = 'hidden';
        seg.title = pt.label + ' ' + pct.toFixed(1) + '%';
        seg.textContent = pct > 7 ? (pct.toFixed(0) + '%') : '';
        track.appendChild(seg);
      });
      barEl.appendChild(track);
      // 明细行
      rowsEl.innerHTML = '';
      parts.forEach(function (pt) {
        const pct = pt.val / p.total * 100;
        const row = U.el('div', 'bar-row');
        row.innerHTML = '<div class="blabel" style="text-align:left">' + pt.label + ' <span class="muted mono" style="font-size:.74rem">' + pt.sub + '</span></div>' +
          '<div class="bar-track"><div class="bar-fill" style="width:' + pct + '%;background:' + colors[pt.k] + '"></div></div>' +
          '<div class="bval">' + fmt(pt.val) + ' · ' + pct.toFixed(pct < 1 ? 2 : 0) + '%</div>';
        rowsEl.appendChild(row);
      });
      const embedPct = (p.embed / p.total * 100);
      noteEl.innerHTML = '<span class="lbl">读数</span>' + m.name + '：总计约 <b>' + fmt(p.total) + '</b> 参数。' +
        '<b style="color:var(--role-ffn)">MLP ' + (p.mlp / p.total * 100).toFixed(0) + '%</b> &gt; <b style="color:var(--role-query)">注意力 ' + (p.attn / p.total * 100).toFixed(0) + '%</b> &gt; 嵌入 ' + embedPct.toFixed(embedPct < 1 ? 2 : 0) + '%。' +
        (cur === 'gpt2'
          ? ' 小模型里<b>嵌入占了快三成</b>——因为 5 万词表 × 768 维是笔大开销，而 d 还不大。'
          : ' 到了 GPT-3，d=12288 让每层的 MLP/注意力（∝ d²）暴涨，<b>嵌入被稀释到 &lt;0.5%</b>。所以“模型越大，知识越存在 MLP 里”。');
    }
    root.querySelectorAll('[data-m] button').forEach(function (b) {
      b.addEventListener('click', function () {
        root.querySelectorAll('[data-m] button').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active'); cur = b.dataset.k; render();
      });
    });
    render();
  });
})();
