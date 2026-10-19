/* =============================================================================
   viz-extra.js — 衍生技术篇 (跨平台调研后新增的内容, 全部离线纯原生)
   tokbytes   字节视图 + "数不清 strawberry 里的 r" 失败案例
   attn-variants  MHA / MQA / GQA / MLA 省 KV 缓存对比
   rope       旋转位置编码 RoPE (相对位置 = 夹角)
   rag        检索增强生成 RAG (余弦近邻检索 → 拼进 prompt)
   icl        上下文学习: zero-shot / few-shot / 思维链 CoT
   lora       LoRA 低秩微调 (冻结 W + 低秩补丁 B·A)
   quant      量化 FP16 / INT8 / INT4(NF4)
   ngram      N-gram 组合爆炸 (为何要"学习"而非查表)
   ========================================================================== */
(function () {
  'use strict';
  var U = window.U, VIZ = window.VIZ;
  var SVGNS = 'http://www.w3.org/2000/svg';
  function svg(t, a) { var e = document.createElementNS(SVGNS, t); if (a) for (var k in a) e.setAttribute(k, a[k]); return e; }

  /* ============================ 字节视图 + strawberry 失败案例 ============================ */
  VIZ.register('tokbytes', function (root) {
    var splits = { 'strawberry': ['str', 'aw', 'berry'], 'blueberry': ['blue', 'berry'],
      'unbelievable': ['un', 'bel', 'iev', 'able'], 'tokenization': ['token', 'ization'],
      '9.11': ['9', '.', '11'], '9.9': ['9', '.', '9'] };
    function chunk(w) {
      if (splits[w.toLowerCase()]) return splits[w.toLowerCase()];
      // CJK 按字; 其余每 3~4 字符一块
      if (/[一-鿿]/.test(w)) return Array.from(w);
      var out = [], i = 0; while (i < w.length) { out.push(w.slice(i, i + 4)); i += 4; } return out.length ? out : [w];
    }
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:12px">模型并不是逐<b>字母</b>看文字，而是看<b>整块 token 的整数 ID</b>。这解释了一个著名"翻车":它数不清 strawberry 里有几个 r。输入一个词试试。</p>' +
      '<div class="demo-controls">' +
        '<input class="text-input" data-w value="strawberry" style="width:200px" spellcheck="false">' +
        '<div class="segmented" data-ex><button data-v="strawberry" class="active">strawberry</button><button data-v="9.11">9.11</button><button data-v="草莓">草莓</button></div>' +
      '</div>' +
      '<div data-out style="margin-top:6px"></div>';
    var inEl = root.querySelector('[data-w]'), out = root.querySelector('[data-out]');
    function render() {
      var w = inEl.value || 'strawberry';
      var toks = chunk(w);
      var enc = new TextEncoder();
      var html = '<div style="font-size:.8rem;color:var(--c-text-3);margin:10px 0 6px">① 切成 token（模型眼里的最小单位）：</div><div class="tok-stream">';
      toks.forEach(function (t, i) {
        var bytes = enc.encode(t);
        html += '<div class="tok colored" style="--h:' + ((i * 67) % 360) + '"><span class="txt">' + t.replace(/ /g, '␣') + '</span><span class="id">id≈' + ((t.charCodeAt(0) * 131 + t.length * 7) % 50257) + '</span></div>';
      });
      html += '</div>';
      // 字节
      var enc2 = new TextEncoder(); var total = enc2.encode(w).length;
      html += '<div style="font-size:.8rem;color:var(--c-text-3);margin:16px 0 6px">② 再往下看：每个字符的 UTF-8 字节（英文 1 字节 / 汉字 3 字节 / emoji 4 字节）—— 共 ' + total + ' 字节：</div><div class="tok-stream">';
      Array.from(w).forEach(function (ch) {
        var b = enc2.encode(ch);
        html += '<div class="tok" style="padding:5px 8px"><span class="txt">' + (ch === ' ' ? '␣' : ch) + '</span><span class="id">' + Array.from(b).join(' ') + '</span></div>';
      });
      html += '</div>';
      // strawberry 失败案例
      var rCount = (w.match(/r/gi) || []).length;
      if (rCount > 0) {
        html += '<div class="callout warn" style="margin-top:16px"><span class="lbl">🍓 为什么它数不清字母</span>' +
          '你一眼看到 <b>' + w + '</b> 里有 <b>' + rCount + '</b> 个 "r"。但模型看到的只是上面那 <b>' + toks.length + '</b> 个整数 ID（如 "' + toks.join('"、"') + '"）——单个字母被"焊死"在 token 里，它根本数不到。这正是"分词"虽不起眼却深刻影响能力的例子（类似地，9.11 vs 9.9 会被当成"版本号"比大小）。</div>';
      }
      out.innerHTML = html;
    }
    root.querySelectorAll('[data-ex] button').forEach(function (b) {
      b.addEventListener('click', function () { root.querySelectorAll('[data-ex] button').forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active'); inEl.value = b.dataset.v; render(); });
    });
    inEl.addEventListener('input', render); render();
  });

  /* ============================ MHA / MQA / GQA / MLA ============================ */
  VIZ.register('attn-variants', function (root) {
    var nQ = 8, g = 2;
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:12px">多头注意力很费显存：每个 query 头都要缓存一份 Key/Value。省显存的关键就是<b>让多个 query 头共享 KV</b>。看四种方案怎么权衡（KV 缓存 ∝ KV 头数 × 序列长）。</p>' +
      '<div class="demo-controls"><div class="slider-row" style="min-width:220px"><label>GQA 分组数 g <span class="val" data-vg>2</span></label><input type="range" min="1" max="8" value="2" data-g></div></div>' +
      '<div data-grid style="display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-top:8px"></div>' +
      '<div class="callout" style="margin-top:14px" data-note></div>';
    var grid = root.querySelector('[data-grid]');
    function variants() {
      return [
        { n: 'MHA', kv: nQ, desc: '每个 query 头独享 KV', tag: '原始' },
        { n: 'MQA', kv: 1, desc: '所有 query 头共享 1 组 KV', tag: '最省但损表达' },
        { n: 'GQA', kv: g, desc: g + ' 组（Llama/Qwen 默认）', tag: '折中' },
        { n: 'MLA', kv: 0.6, desc: '低秩潜向量（DeepSeek）', tag: '极致+保表达' }
      ];
    }
    function render() {
      grid.innerHTML = '';
      var vs = variants(), W = 150, H = 150;
      vs.forEach(function (v) {
        var card = U.el('div'); card.style.textAlign = 'center';
        card.innerHTML = '<div style="font-weight:700">' + v.n + '</div><div class="muted" style="font-size:.72rem;min-height:2.4em">' + v.desc + '</div>';
        var s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, style: 'width:100%;max-width:160px' });
        // query heads top
        var kvHeads = Math.max(1, Math.round(v.kv));
        for (var i = 0; i < nQ; i++) {
          var qx = 14 + i * (W - 28) / (nQ - 1);
          var grp = (v.n === 'MHA') ? i : (v.n === 'MQA' || v.n === 'MLA') ? 0 : Math.floor(i / (nQ / kvHeads));
          var kx = (v.n === 'MLA') ? W / 2 : 14 + (grp + 0.5) * (W - 28) / kvHeads;
          s.appendChild(svg('line', { x1: qx, y1: 26, x2: kx, y2: H - 30, stroke: 'var(--c-border-strong)', 'stroke-width': 1, opacity: 0.6 }));
          s.appendChild(svg('circle', { cx: qx, cy: 22, r: 5, fill: 'var(--role-query)' }));
        }
        if (v.n === 'MLA') {
          s.appendChild(svg('rect', { x: W / 2 - 16, y: H - 36, width: 32, height: 12, rx: 4, fill: 'var(--role-key)' }));
        } else {
          for (var k = 0; k < kvHeads; k++) {
            var kx2 = 14 + (k + 0.5) * (W - 28) / kvHeads;
            s.appendChild(svg('circle', { cx: kx2, cy: H - 30, r: 6, fill: 'var(--role-key)' }));
          }
        }
        card.appendChild(s);
        var cacheRel = (v.n === 'MLA') ? 0.6 : kvHeads;
        var bar = U.el('div'); bar.style.margin = '6px auto 0'; bar.style.height = '8px'; bar.style.borderRadius = '4px';
        bar.style.width = Math.max(6, cacheRel / nQ * 100) + '%'; bar.style.background = 'var(--role-attn)';
        var wrap = U.el('div'); wrap.style.background = 'var(--c-bg-sunken-2)'; wrap.style.borderRadius = '4px'; wrap.style.height = '8px'; wrap.style.marginTop = '6px'; wrap.appendChild(bar);
        card.appendChild(wrap);
        card.appendChild(U.el('div', 'muted')).innerHTML = 'KV≈' + (v.n === 'MLA' ? '0.6' : kvHeads) + ' 头';
        card.lastChild.style.fontSize = '.7rem';
        grid.appendChild(card);
      });
      root.querySelector('[data-note]').innerHTML = '<span class="lbl">一条省显存的演化线</span>MHA→MQA 把 KV 头从 ' + nQ + ' 砍到 1（省到极致但损失表达力）；<b>GQA</b> 取中间（' + g + ' 组，是 Llama/Qwen 的默认）；<b>MLA</b>（DeepSeek）换思路——把 KV 压成低秩潜向量，既省又基本不丢表达力。MHA、MQA 其实都是 GQA 的特例（g=' + nQ + ' 与 g=1）。';
    }
    root.querySelector('[data-g]').addEventListener('input', function (e) { g = +e.target.value; root.querySelector('[data-vg]').textContent = g; render(); });
    render();
  });

  /* ============================ RoPE 旋转位置编码 ============================ */
  VIZ.register('rope', function (root) {
    var p1 = 1, p2 = 4, theta = 0.55;
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:12px">RoPE（旋转位置编码）不把位置"加"到向量上，而是<b>按位置把向量旋转一个角度</b>。妙处：两个词的注意力点积只取决于它们的<b>相对距离</b>（夹角差），于是天然外推到更长序列。拖动两个 token 的位置看夹角与点积。</p>' +
      '<div style="display:flex;gap:24px;flex-wrap:wrap;align-items:center">' +
        '<div class="scatter-wrap" style="flex:1;min-width:280px" data-svg></div>' +
        '<div style="min-width:200px">' +
          '<div class="slider-row"><label>token A 位置 <span class="val" data-v1>1</span></label><input type="range" min="0" max="12" value="1" data-p1></div>' +
          '<div class="slider-row" style="margin-top:10px"><label>token B 位置 <span class="val" data-v2>4</span></label><input type="range" min="0" max="12" value="4" data-p2></div>' +
          '<div data-readout style="margin-top:14px"></div></div></div>';
    var wrap = root.querySelector('[data-svg]'); var readout = root.querySelector('[data-readout]');
    var W = 300, H = 300, cx = W / 2, cy = H / 2, R = 110;
    function render() {
      wrap.innerHTML = '';
      var s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'scatter-svg' }); wrap.appendChild(s);
      s.appendChild(svg('circle', { cx: cx, cy: cy, r: R, fill: 'none', stroke: 'var(--c-border)', 'stroke-width': 1 }));
      s.appendChild(svg('line', { x1: cx - R - 10, y1: cy, x2: cx + R + 10, y2: cy, stroke: 'var(--c-hairline)', 'stroke-width': 1 }));
      s.appendChild(svg('line', { x1: cx, y1: cy - R - 10, x2: cx, y2: cy + R + 10, stroke: 'var(--c-hairline)', 'stroke-width': 1 }));
      function arrow(ang, col, lab) {
        var x = cx + R * Math.cos(-ang), y = cy + R * Math.sin(-ang);
        s.appendChild(svg('line', { x1: cx, y1: cy, x2: x, y2: y, stroke: col, 'stroke-width': 3 }));
        s.appendChild(svg('circle', { cx: x, cy: y, r: 6, fill: col }));
        var t = svg('text', { x: x + 8 * Math.cos(-ang), y: y + 8 * Math.sin(-ang), 'text-anchor': 'middle', style: 'font-size:12px;font-weight:700;fill:' + col }); t.textContent = lab; s.appendChild(t);
      }
      var a1 = p1 * theta, a2 = p2 * theta;
      arrow(a1, 'var(--role-query)', 'A'); arrow(a2, 'var(--role-key)', 'B');
      var dAng = (p2 - p1) * theta, dot = Math.cos(dAng);
      readout.innerHTML = '<div style="font-size:.8rem;color:var(--c-text-3)">相对距离 |B−A| = <b>' + Math.abs(p2 - p1) + '</b></div>' +
        '<div style="font-size:.8rem;color:var(--c-text-3);margin-top:4px">夹角 = ' + (Math.abs(dAng) * 180 / Math.PI).toFixed(0) + '°</div>' +
        '<div style="font-size:1.8rem;font-weight:800;font-family:var(--font-mono);margin-top:6px;color:var(--c-accent-text)">点积≈' + dot.toFixed(3) + '</div>' +
        '<p class="muted" style="font-size:.78rem;margin-top:6px">关键：把 A、B 一起平移（同加一个位置），夹角不变、点积不变——模型只在乎<b>相对</b>位置。</p>';
    }
    root.querySelector('[data-p1]').addEventListener('input', function (e) { p1 = +e.target.value; root.querySelector('[data-v1]').textContent = p1; render(); });
    root.querySelector('[data-p2]').addEventListener('input', function (e) { p2 = +e.target.value; root.querySelector('[data-v2]').textContent = p2; render(); });
    render();
  });

  /* ============================ RAG 检索增强生成 ============================ */
  VIZ.register('rag', function (root) {
    // 极简: 每个文档/问题用手挑的 4 维"主题向量"(体育/科技/美食/历史)
    var docs = [
      { t: '猫是一种常见的家养宠物，喜欢抓老鼠。', v: [0, 0, 0.2, 0.1, 0.9] },
      { t: 'Transformer 通过自注意力处理序列，是大模型的基础。', v: [0, 1, 0, 0, 0] },
      { t: '红烧肉要先焯水，再用冰糖炒糖色。', v: [0, 0, 1, 0, 0.1] },
      { t: '故宫始建于明朝永乐年间，是世界最大的木结构宫殿群。', v: [0, 0, 0, 1, 0] },
      { t: '马拉松全程 42.195 公里，起源于古希腊。', v: [1, 0, 0, 0.2, 0] },
      { t: 'DeepSeek 用 MoE 把总参数做大、激活参数做小。', v: [0, 1, 0, 0, 0] }
    ];
    var qs = [
      { q: '大模型为什么用自注意力？', v: [0, 1, 0, 0, 0], a: '因为自注意力让每个词都能直接关注序列里其他词……（基于检索到的 Transformer/DeepSeek 文档作答）' },
      { q: '红烧肉怎么做？', v: [0, 0, 1, 0, 0.1], a: '先焯水去腥，再用冰糖炒出糖色……（基于检索到的菜谱文档作答）' },
      { q: '故宫是什么时候建的？', v: [0, 0, 0, 1, 0], a: '故宫始建于明朝永乐年间……（基于检索到的历史文档作答）' }
    ];
    var qi = 0;
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:12px"><b>RAG</b> 不改一个权重：把问题变成向量，去"外接记忆库"按<b>余弦相似度</b>（第一程学过）找最相关的几条，拼进 prompt 再让模型作答。这缓解了"知识过时/张口就编（幻觉）"。选个问题看检索过程：</p>' +
      '<div class="demo-controls"><div class="segmented" data-q></div></div>' +
      '<div style="display:grid;grid-template-columns:1fr;gap:8px;margin-top:8px" data-docs></div>' +
      '<div class="callout key" style="margin-top:14px" data-ans></div>';
    var seg = root.querySelector('[data-q]'); var docsEl = root.querySelector('[data-docs]'); var ansEl = root.querySelector('[data-ans]');
    qs.forEach(function (q, i) { var b = U.el('button'); b.textContent = q.q; if (i === 0) b.classList.add('active'); b.dataset.i = i; seg.appendChild(b); });
    function render() {
      var q = qs[qi];
      var scored = docs.map(function (d, i) { return { i: i, t: d.t, s: U.cosine(q.v, d.v) }; }).sort(function (a, b) { return b.s - a.s; });
      var topk = 2;
      docsEl.innerHTML = '';
      scored.forEach(function (d, rank) {
        var hit = rank < topk;
        var row = U.el('div'); row.style.display = 'flex'; row.style.alignItems = 'center'; row.style.gap = '10px';
        row.style.padding = '8px 12px'; row.style.borderRadius = 'var(--r-md)';
        row.style.background = hit ? 'var(--c-accent-soft)' : 'var(--c-bg-sunken)';
        row.style.border = '1px solid ' + (hit ? 'var(--c-accent)' : 'var(--c-border)');
        row.style.opacity = hit ? '1' : '0.6';
        row.innerHTML = '<span class="mono" style="font-size:.78rem;color:var(--c-accent-text);min-width:60px">cos ' + d.s.toFixed(2) + '</span>' +
          '<span style="flex:1;font-size:.88rem">' + d.t + '</span>' + (hit ? '<span class="chip" style="background:var(--c-accent);color:#fff">命中 top-' + topk + '</span>' : '');
        docsEl.appendChild(row);
      });
      var picked = scored.slice(0, topk).map(function (d) { return '「' + d.t + '」'; }).join('');
      ansEl.innerHTML = '<span class="lbl">拼进 prompt → 基于证据作答</span><div style="font-size:.85rem;margin-bottom:6px"><b>Prompt =</b> 参考资料：' + picked + ' 问题：' + q.q + '</div><div style="font-size:.92rem">💬 ' + q.a + '</div>';
    }
    seg.querySelectorAll('button').forEach(function (b) { b.addEventListener('click', function () { seg.querySelectorAll('button').forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active'); qi = +b.dataset.i; render(); }); });
    render();
  });

  /* ============================ 上下文学习: zero/few-shot/CoT ============================ */
  VIZ.register('icl', function (root) {
    var modes = {
      zero: { name: 'Zero-shot（直接问）', prompt: '问：一个笼子里有 3 只兔和 2 只鸡，一共几只脚？', answer: '答：10 只。', ok: false, note: '没有示范、不让它思考——容易脱口说错。' },
      few: { name: 'Few-shot（给几个例子）', prompt: '例：2 兔 1 鸡→10 脚。例：1 兔 3 鸡→10 脚。\n问：3 兔 2 鸡→？', answer: '答：16 只。', ok: true, note: '给了同类例子，模型照葫芦画瓢，对了。' },
      cot: { name: 'Chain-of-Thought（让它一步步想）', prompt: '问：3 只兔、2 只鸡一共几只脚？请一步步思考。', answer: '兔有 4 脚：3×4=12。鸡有 2 脚：2×2=4。合计 12+4=16。答：16 只。', ok: true, note: 'CoT 之所以有效：自回归生成时，模型把"中间步骤"也当成后续可依赖的 token——等于给了它"草稿纸"。' }
    };
    var cur = 'zero', timer = null;
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:12px">同一道题，<b>不改任何权重</b>，只改 prompt 里"写什么"，输出就不同——这就是<b>上下文学习</b>。点三种模式对比：</p>' +
      '<div class="demo-controls"><div class="segmented" data-m><button data-k="zero" class="active">Zero-shot</button><button data-k="few">Few-shot</button><button data-k="cot">思维链 CoT</button></div></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:8px">' +
        '<div><div style="font-size:.78rem;color:var(--c-text-3);margin-bottom:6px">输入 Prompt</div><pre data-prompt style="white-space:pre-wrap;min-height:90px"></pre></div>' +
        '<div><div style="font-size:.78rem;color:var(--c-text-3);margin-bottom:6px">模型输出（逐 token）</div><pre data-ans style="white-space:pre-wrap;min-height:90px"></pre></div>' +
      '</div><div class="callout" style="margin-top:12px" data-note></div>';
    var pEl = root.querySelector('[data-prompt]'), aEl = root.querySelector('[data-ans]'), nEl = root.querySelector('[data-note]');
    function render() {
      var m = modes[cur]; pEl.textContent = m.prompt;
      nEl.innerHTML = '<span class="lbl">' + (m.ok ? '✅ ' : '⚠️ ') + m.name + '</span>' + m.note;
      // typewriter
      if (timer) clearInterval(timer);
      aEl.textContent = ''; aEl.style.color = m.ok ? 'var(--role-value)' : 'var(--role-logit)';
      var i = 0; timer = setInterval(function () { aEl.textContent = m.answer.slice(0, ++i); if (i >= m.answer.length) clearInterval(timer); }, 28);
    }
    root.querySelectorAll('[data-m] button').forEach(function (b) { b.addEventListener('click', function () { root.querySelectorAll('[data-m] button').forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active'); cur = b.dataset.k; render(); }); });
    render();
  });

  /* ============================ LoRA 低秩微调 ============================ */
  VIZ.register('lora', function (root) {
    var d = 24, k = 24, r = 4;
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:12px"><b>LoRA</b>：微调时<b>冻结</b>原始大权重 W，只额外学一个"低秩补丁" ΔW = B·A（B 是 d×r、A 是 r×k，r 很小）。于是只需训练极少参数，几 MB 就能换一个新技能、还能热插拔。拖动秩 r 看可训练参数占比。</p>' +
      '<div class="demo-controls"><div class="slider-row" style="min-width:240px"><label>低秩 r <span class="val" data-vr>4</span></label><input type="range" min="1" max="16" value="4" data-r></div></div>' +
      '<div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap;margin-top:8px" data-diagram></div>' +
      '<div class="callout key" style="margin-top:14px" data-stat></div>';
    var dia = root.querySelector('[data-diagram]');
    function box(w, h, fill, label, sub) {
      var c = U.el('div'); c.style.textAlign = 'center';
      var b = U.el('div'); b.style.width = w + 'px'; b.style.height = h + 'px'; b.style.background = fill; b.style.borderRadius = '8px'; b.style.border = '1px solid var(--c-border)'; b.style.display = 'grid'; b.style.placeItems = 'center'; b.style.color = '#fff'; b.style.fontWeight = '700'; b.style.fontSize = '.8rem'; b.textContent = label;
      c.appendChild(b); if (sub) { var s = U.el('div', 'muted'); s.style.fontSize = '.7rem'; s.style.marginTop = '4px'; s.textContent = sub; c.appendChild(s); }
      return c;
    }
    function render() {
      dia.innerHTML = '';
      var sc = 4;
      dia.appendChild(box(k * sc, d * sc, 'var(--system-gray)', 'W 冻结', d + '×' + k));
      var plus = U.el('div'); plus.textContent = '+'; plus.style.fontSize = '1.6rem'; plus.style.color = 'var(--c-text-3)'; dia.appendChild(plus);
      dia.appendChild(box(r * sc, d * sc, 'var(--role-value)', 'B', d + '×' + r));
      var dot = U.el('div'); dot.textContent = '·'; dot.style.fontSize = '1.6rem'; dot.style.color = 'var(--c-text-3)'; dia.appendChild(dot);
      dia.appendChild(box(k * sc, r * sc, 'var(--role-query)', 'A', r + '×' + k));
      var full = d * k, low = r * (d + k), pct = (low / full * 100);
      root.querySelector('[data-stat]').innerHTML = '<span class="lbl">可训练参数对比</span>全量微调要动 <b>' + full.toLocaleString() + '</b> 个参数；LoRA 只训 B、A 共 <b>' + low.toLocaleString() + '</b> 个 = <b style="color:var(--role-value)">' + pct.toFixed(1) + '%</b>。' +
        '<div class="bar-track" style="margin-top:8px;height:18px"><div class="bar-fill" style="width:' + Math.max(2, pct) + '%;background:var(--role-value)"></div></div>' +
        '<span class="muted" style="font-size:.78rem">真实模型里 d、k 是几千，r 常取 8~64，占比常 <1%。这就是"个人也能微调大模型"的原因（QLoRA = LoRA + 量化）。</span>';
    }
    root.querySelector('[data-r]').addEventListener('input', function (e) { r = +e.target.value; root.querySelector('[data-vr]').textContent = r; render(); });
    render();
  });

  /* ============================ 量化 FP16/INT8/INT4 ============================ */
  VIZ.register('quant', function (root) {
    var vals = [-0.92, -0.41, -0.08, 0.15, 0.33, 0.57, 0.78, 0.95];
    var bits = 8;
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:12px"><b>量化</b>：把权重从 16 位浮点"吸附"到更少的离散档位（INT8 有 256 档、INT4 只有 16 档），体积缩到 1/2~1/4。代价是每个数有一点"吸附误差"。这就是 7B 模型能塞进消费级显卡的原因。</p>' +
      '<div class="demo-controls"><div class="segmented" data-b><button data-v="16" class="active">FP16（基准）</button><button data-v="8">INT8</button><button data-v="4">INT4</button></div></div>' +
      '<div data-line style="margin-top:10px"></div>' +
      '<div class="callout" style="margin-top:12px" data-stat></div>';
    var lineEl = root.querySelector('[data-line]');
    function render() {
      var levels = bits >= 16 ? 0 : Math.pow(2, bits);
      function q(v) { if (!levels) return v; var step = 2 / (levels - 1); return Math.round((v + 1) / step) * step - 1; }
      var W = 560, H = 120, pad = 30;
      lineEl.innerHTML = '';
      var s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, style: 'width:100%' }); lineEl.appendChild(s);
      s.appendChild(svg('line', { x1: pad, y1: H / 2, x2: W - pad, y2: H / 2, stroke: 'var(--c-border-strong)', 'stroke-width': 1 }));
      function px(v) { return pad + (v + 1) / 2 * (W - 2 * pad); }
      // grid levels
      if (levels && levels <= 64) { for (var i = 0; i < levels; i++) { var gv = -1 + i * 2 / (levels - 1); s.appendChild(svg('line', { x1: px(gv), y1: H / 2 - 6, x2: px(gv), y2: H / 2 + 6, stroke: 'var(--c-border)', 'stroke-width': 1 })); } }
      var totErr = 0;
      vals.forEach(function (v) {
        var qv = q(v); totErr += Math.abs(v - qv);
        s.appendChild(svg('circle', { cx: px(v), cy: H / 2 - 22, r: 4, fill: 'none', stroke: 'var(--c-text-3)', 'stroke-width': 1.5 })); // original
        if (levels) { s.appendChild(svg('line', { x1: px(v), y1: H / 2 - 22, x2: px(qv), y2: H / 2 + 22, stroke: 'var(--role-logit)', 'stroke-width': 1, opacity: 0.5 })); }
        s.appendChild(svg('circle', { cx: px(levels ? qv : v), cy: H / 2 + 22, r: 5, fill: 'var(--role-attn)' })); // quantized
      });
      s.appendChild(svg('text', { x: pad, y: 16, style: 'font-size:11px;fill:var(--c-text-3)' })).textContent = '○ 原始 FP16';
      s.appendChild(svg('text', { x: pad, y: H - 6, style: 'font-size:11px;fill:var(--c-text-3)' })).textContent = '● 量化后（吸附到档位）';
      var bytes = bits >= 16 ? 2 : bits / 8;
      root.querySelector('[data-stat]').innerHTML = '<span class="lbl">' + (bits >= 16 ? 'FP16 基准' : 'INT' + bits) + '</span>' +
        '每个权重占 <b>' + bytes + ' 字节</b>（相对 FP16 = <b>' + (bytes / 2 * 100) + '%</b> 体积）。' + (levels ? '总吸附误差 ≈ <b>' + totErr.toFixed(3) + '</b>（档位越少误差越大）。' : '基准，无量化误差。') +
        '<span class="muted" style="font-size:.78rem"> 4-bit(NF4) 让 7B 模型从 ~14GB 缩到 ~4GB。与 DeepSeek 的 FP8 训练同源思想。</span>';
    }
    root.querySelectorAll('[data-b] button').forEach(function (b) { b.addEventListener('click', function () { root.querySelectorAll('[data-b] button').forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active'); bits = +b.dataset.v; render(); }); });
    render();
  });

  /* ============================ N-gram 组合爆炸 ============================ */
  VIZ.register('ngram', function (root) {
    var V = 40000, n = 2;
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:12px">最朴素的"预测下一个词"是查表：统计每个 n 元组后面跟什么。但词表一大，组合数<b>指数爆炸</b>，根本存不下——这正是必须用神经网络<b>学习</b>、而非查表的根本原因。</p>' +
      '<div class="demo-controls"><div class="slider-row" style="min-width:240px"><label>看几元组 (n) <span class="val" data-vn>2</span></label><input type="range" min="1" max="5" value="2" data-n></div></div>' +
      '<div data-out></div>';
    var out = root.querySelector('[data-out]');
    function fmt(x) { if (x < 1e4) return x.toLocaleString(); var u = ['', '万', '亿', '万亿', '亿亿']; var i = 0; while (x >= 1e4 && i < 4) { x /= 1e4; i++; } return x.toExponential(2) + ' ≈ ' + x.toFixed(1) + ' ' + u[i]; }
    function render() {
      var combos = Math.pow(V, n);
      // 与"存得下"对比: 假设每条 1 字节, 全球存储 ~ 1e23 字节(示意)
      var pct = Math.min(100, Math.log10(combos) / Math.log10(1e23) * 100);
      out.innerHTML = '<div class="kpi" style="margin:10px 0"><div class="item" style="text-align:left"><div class="big">' + V.toLocaleString() + '<sup style="font-size:.5em">' + n + '</sup></div><div class="cap">' + n + ' 元组的组合数</div></div>' +
        '<div class="item" style="text-align:left"><div class="big">≈ ' + fmt(combos) + '</div><div class="cap">需要存的条目数</div></div></div>' +
        '<div class="bar-track" style="height:20px"><div class="bar-fill logit" style="width:' + pct.toFixed(1) + '%"></div></div>' +
        '<p class="muted" style="font-size:.8rem;margin-top:8px">词表 V=4 万：2 元组就有 16 亿、3 元组 60 万亿、4 元组 2.6×10¹⁸……' + (n >= 3 ? '<b style="color:var(--role-logit)">早已远超任何硬盘能存的量级。</b>' : '') + ' 所以模型不"背表"，而是把规律<b>压进有限的参数</b>里去"算"。</p>';
    }
    root.querySelector('[data-n]').addEventListener('input', function (e) { n = +e.target.value; root.querySelector('[data-vn]').textContent = n; render(); });
    render();
  });

})();
