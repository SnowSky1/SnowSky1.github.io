/* =============================================================================
   viz-foundations.js — 基础篇交互可视化
   1. tokenizer        实时分词 (词/子词/字符)
   2. bpe              BPE 合并步进演示
   3. textrep          one-hot / 词袋 / TF-IDF 矩阵 (可编辑文档 + 点击看计算)
   4. cosine           二维余弦相似度 (拖拽向量)
   5. embedmap         2D 词向量地图 (悬停看最近邻)
   6. vecarith         向量运算 国王-男人+女人≈女王 (平行四边形)
   依赖: window.U (app.js), window.VIZ
   ========================================================================== */
(function () {
  'use strict';
  const U = window.U, VIZ = window.VIZ;
  const SVGNS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs) {
    const e = document.createElementNS(SVGNS, tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }
  function strHash(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }

  /* ============================ 1. 分词器 ============================ */
  VIZ.register('tokenizer', function (root) {
    const examples = [
      'Tokenization 把文字变成 token。',
      'strawberry has three r letters',
      '深度学习 deep learning：中文更"费 token"',
      'Data visualization empowers users to'
    ];
    root.innerHTML =
      '<div class="demo-controls">' +
        '<div class="segmented" data-mode>' +
          '<button data-m="bpe" class="active">真实 GPT-2 BPE</button>' +
          '<button data-m="char">按字符</button>' +
        '</div>' +
        '<button class="btn btn-ghost btn-sm" data-ex>换个例子</button>' +
        '<span class="chip" data-count></span>' +
        '<span class="chip" data-badge style="display:none"></span>' +
      '</div>' +
      '<textarea class="text-input" data-in rows="2" spellcheck="false"></textarea>' +
      '<div style="margin-top:18px" class="tok-stream" data-out></div>' +
      '<p class="muted" style="font-size:.84rem;margin-top:14px" data-note></p>';

    const inEl = root.querySelector('[data-in]');
    const outEl = root.querySelector('[data-out]');
    const countEl = root.querySelector('[data-count]');
    const badgeEl = root.querySelector('[data-badge]');
    const noteEl = root.querySelector('[data-note]');
    let mode = 'bpe', exIdx = 0, realReady = false;
    function escapeHtml(s){ return s.replace(/[&<>]/g, function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;'}[c];}); }
    function chars(text){ const a=[]; for (const ch of text){ if(ch!=='\n') a.push(ch); } return a; }

    function addChip(disp, id, hue, byteish) {
      const chip = U.el('div', 'tok' + (byteish ? '' : ' colored'));
      if (!byteish) chip.style.setProperty('--h', hue);
      else { chip.style.opacity = '0.6'; chip.style.fontStyle = 'italic'; }
      chip.innerHTML = '<span class="txt">' + escapeHtml(disp) + '</span>' + (id != null ? '<span class="id">' + id + '</span>' : '');
      outEl.appendChild(chip);
    }
    function render() {
      const text = inEl.value;
      outEl.innerHTML = '';
      const nChars = chars(text).length;
      if (mode === 'char') {
        const cs = chars(text);
        cs.forEach(function (c) { addChip(c === ' ' ? '␣' : c, c.codePointAt(0), (c.codePointAt(0) * 7) % 360, false); });
        countEl.textContent = cs.length + ' 个字符';
        noteEl.innerHTML = '按<b>单个字符</b>切分——最简单，但序列很长、且丢掉了“常见词应整体看待”的规律。现代模型几乎不用，真正用的是右边那个 ▸ <b>子词 BPE</b>。';
        return;
      }
      // 真实 BPE 模式
      if (!realReady) {
        if (window.GPT2BPE) {
          noteEl.innerHTML = '<b>正在加载真实 GPT-2 词表…</b>（约 1.5MB，仅首次；纯本地、不联网）';
          window.GPT2BPE.load(function (ok) { realReady = ok; if (!ok) noteEl.innerHTML = '真实词表加载失败，已回退到字符模式。'; render(); });
        } else { noteEl.textContent = '分词引擎未加载。'; }
        // 占位：先用字符兜底显示
        chars(text).forEach(function (c) { addChip(c === ' ' ? '␣' : c, null, 0, true); });
        countEl.textContent = '…';
        return;
      }
      const toks = window.GPT2BPE.encode(text) || [];
      let byteCount = 0;
      toks.forEach(function (t) {
        let disp = t.piece.replace(/ /g, '␣').replace(/\n/g, '⏎');
        const byteish = /�/.test(t.piece) || disp === '';
        if (byteish) { byteCount++; disp = disp || '·'; }
        addChip(disp, t.id, (t.id != null ? t.id : 0) % 360, byteish);
      });
      countEl.textContent = toks.length + ' 个 token · ' + nChars + ' 个字符';
      badgeEl.style.display = ''; badgeEl.textContent = '✓ 真实 GPT-2 词表 50257';
      const ratio = nChars ? (toks.length / nChars) : 0;
      noteEl.innerHTML = '这是<b>真实的 GPT-2 BPE 分词</b>（词表 50257），下面的数字是<b>真 token ID</b>，不是模拟。' +
        (byteCount > 0 ? ' 灰色斜体块是<b>字节级 token</b>——一个汉字常被拆成 2~3 个字节 token，所以中文比英文更“费 token”（本例 token/字符 ≈ ' + ratio.toFixed(2) + '）。' : '') +
        ' 🍎 试试 <code>strawberry</code>：它被切成几个子词块（本例 <code>st</code>+<code>raw</code>+<code>berry</code>），模型<b>看不见单个字母</b>，这正是它数不清几个 r 的根因。';
    }

    root.querySelectorAll('[data-mode] button').forEach(function (b) {
      b.addEventListener('click', function () {
        root.querySelectorAll('[data-mode] button').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active'); mode = b.dataset.m; render();
      });
    });
    root.querySelector('[data-ex]').addEventListener('click', function () {
      exIdx = (exIdx + 1) % examples.length; inEl.value = examples[exIdx]; render();
    });
    inEl.addEventListener('input', render);
    inEl.value = examples[0];
    render();
  });

  /* ============================ 2. BPE 合并步进 ============================ */
  VIZ.register('bpe', function (root) {
    // 经典 BPE 玩具语料 (词:频次)
    const baseWords = [
      { w: ['l', 'o', 'w', '·'], f: 5 },
      { w: ['l', 'o', 'w', 'e', 'r', '·'], f: 2 },
      { w: ['n', 'e', 'w', 'e', 's', 't', '·'], f: 6 },
      { w: ['w', 'i', 'd', 'e', 's', 't', '·'], f: 3 }
    ];
    let words, merges, step;
    function reset() { words = baseWords.map(function (o) { return { w: o.w.slice(), f: o.f }; }); merges = []; step = 0; }
    reset();

    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:14px">'+
      'BPE（Byte-Pair Encoding，字节对编码）从单个字符出发，<b>反复把"最常一起出现的相邻对"合并成新符号</b>。'+
      '·表示词尾。点"下一步"看它如何长出子词。</p>'+
      '<div class="demo-controls">' +
        '<button class="btn btn-primary btn-sm" data-next>下一步合并 ▸</button>' +
        '<button class="btn btn-ghost btn-sm" data-reset>重置</button>' +
        '<span class="chip" data-msg></span>' +
      '</div>' +
      '<div data-words style="display:flex;flex-direction:column;gap:10px;margin:18px 0"></div>' +
      '<div data-merges style="font-size:.86rem"></div>';

    const wordsEl = root.querySelector('[data-words]');
    const mergesEl = root.querySelector('[data-merges]');
    const msgEl = root.querySelector('[data-msg]');

    function bestPair() {
      const cnt = {};
      words.forEach(function (o) {
        for (let i = 0; i < o.w.length - 1; i++) {
          const key = o.w[i] + ' ' + o.w[i + 1];
          cnt[key] = (cnt[key] || 0) + o.f;
        }
      });
      let best = null, bf = 0;
      for (const k in cnt) if (cnt[k] > bf) { bf = cnt[k]; best = k; }
      return best ? { pair: best.split(' '), f: bf } : null;
    }
    function doMerge() {
      const bp = bestPair();
      if (!bp) { msgEl.textContent = '没有可合并的对了'; return; }
      const merged = bp.pair[0] + bp.pair[1];
      words.forEach(function (o) {
        const nw = [];
        for (let i = 0; i < o.w.length; i++) {
          if (i < o.w.length - 1 && o.w[i] === bp.pair[0] && o.w[i + 1] === bp.pair[1]) { nw.push(merged); i++; }
          else nw.push(o.w[i]);
        }
        o.w = nw;
      });
      merges.push({ pair: bp.pair, merged: merged, f: bp.f });
      step++;
      msgEl.textContent = '第 ' + step + ' 次：合并 "' + bp.pair[0] + '"+"' + bp.pair[1] + '" → "' + merged + '" (出现 ' + bp.f + ' 次)';
      render(merged);
    }
    function render(highlight) {
      wordsEl.innerHTML = '';
      words.forEach(function (o) {
        const row = U.el('div'); row.style.display = 'flex'; row.style.alignItems = 'center'; row.style.gap = '6px';
        const freq = U.el('span', 'chip'); freq.textContent = '×' + o.f; freq.style.minWidth = '44px';
        row.appendChild(freq);
        o.w.forEach(function (sym) {
          const t = U.el('span', 'tok'); t.style.padding = '5px 9px';
          if (sym === highlight && sym.length > 1) { t.style.background = 'var(--c-accent)'; t.style.color = '#fff'; }
          t.innerHTML = '<span class="txt">' + sym + '</span>';
          row.appendChild(t);
        });
        wordsEl.appendChild(row);
      });
      mergesEl.innerHTML = merges.length
        ? '<b>已学到的合并规则：</b> ' + merges.map(function (m) { return '<code>' + m.pair[0] + '+' + m.pair[1] + '→' + m.merged + '</code>'; }).join(' ')
        : '<span class="muted">还没有合并规则。初始状态：每个词都是单字符序列。</span>';
    }
    root.querySelector('[data-next]').addEventListener('click', doMerge);
    root.querySelector('[data-reset]').addEventListener('click', function () { reset(); msgEl.textContent = ''; render(); });
    render();
  });

  /* ============================ 3. one-hot / 词袋 / TF-IDF ============================ */
  VIZ.register('textrep', function (root) {
    const defaultDocs = ['猫 喜欢 吃 鱼', '狗 喜欢 吃 骨头', '猫 和 狗 都 喜欢 玩'];
    root.innerHTML =
      '<div class="demo-controls">' +
        '<div class="segmented" data-view>' +
          '<button data-v="onehot" class="active">One-Hot</button>' +
          '<button data-v="bow">词袋 BoW</button>' +
          '<button data-v="tfidf">TF-IDF</button>' +
        '</div>' +
      '</div>' +
      '<div class="grid" style="grid-template-columns:1fr;gap:14px">' +
        '<div data-docs style="display:flex;flex-direction:column;gap:8px"></div>' +
      '</div>' +
      '<div data-panel style="margin-top:20px"></div>' +
      '<div data-detail class="callout key hide" style="margin-top:16px"></div>';

    const docsEl = root.querySelector('[data-docs]');
    const panel = root.querySelector('[data-panel]');
    const detail = root.querySelector('[data-detail]');
    let view = 'onehot';
    let docs = defaultDocs.slice();

    defaultDocs.forEach(function (d, i) {
      const row = U.el('div'); row.style.display = 'flex'; row.style.gap = '8px'; row.style.alignItems = 'center';
      row.innerHTML = '<span class="chip" style="min-width:46px">文档 ' + (i + 1) + '</span>';
      const inp = U.el('input', 'text-input'); inp.value = d; inp.dataset.i = i; inp.style.flex = '1';
      inp.addEventListener('input', function () { docs[i] = inp.value; compute(); });
      row.appendChild(inp); docsEl.appendChild(row);
    });

    function tok(s) { return s.trim().split(/\s+/).filter(Boolean); }
    function compute() {
      const tokenized = docs.map(tok);
      const vocab = [];
      const seen = {};
      tokenized.forEach(function (ts) { ts.forEach(function (t) { if (!seen[t]) { seen[t] = true; vocab.push(t); } }); });
      const N = docs.length;
      // 词频 tf (原始计数)
      const counts = tokenized.map(function (ts) {
        const c = {}; ts.forEach(function (t) { c[t] = (c[t] || 0) + 1; }); return c;
      });
      // 文档频率 df
      const df = {};
      vocab.forEach(function (v) { df[v] = tokenized.filter(function (ts) { return ts.indexOf(v) >= 0; }).length; });
      render(vocab, counts, df, N, tokenized);
    }

    function cell(val, t, title, onclick) {
      const c = U.el('div', 'heat-cell');
      c.style.background = val === 0 ? 'var(--c-bg-sunken-2)' : U.attnColor(t);
      c.style.color = t > 0.55 ? 'var(--heat-ink)' : 'var(--c-text-2)';
      c.textContent = typeof val === 'number' ? (Number.isInteger(val) ? val : val.toFixed(2)) : val;
      if (title) c.title = title;
      if (onclick) { c.style.cursor = 'pointer'; c.addEventListener('click', onclick); }
      return c;
    }

    function render(vocab, counts, df, N, tokenized) {
      detail.classList.add('hide');
      if (!vocab.length) { panel.innerHTML = '<p class="muted" style="padding:20px 0">请在上面的文档框里至少输入一个词，矩阵会自动出现。</p>'; return; }
      if (view === 'onehot') {
        // 展示词表中每个词的 one-hot 行向量
        panel.innerHTML = '<p class="muted" style="font-size:.86rem;margin-bottom:12px">'+
          '<b>One-Hot</b>：词表里有 ' + vocab.length + ' 个词，每个词就是一个长度 ' + vocab.length + ' 的向量——只有它自己那一位是 1，其余全是 0。'+
          '词越多，向量越长越稀疏，而且任意两个词都"正交"（毫无相似度）。</p>';
        const wrap = U.el('div'); wrap.style.display = 'flex'; wrap.style.flexDirection = 'column'; wrap.style.gap = '6px';
        vocab.forEach(function (w, i) {
          const row = U.el('div'); row.style.display = 'flex'; row.style.alignItems = 'center'; row.style.gap = '10px';
          const lab = U.el('span'); lab.style.minWidth = '70px'; lab.style.fontWeight = '650'; lab.textContent = w;
          row.appendChild(lab);
          const vb = U.el('div', 'vecbox onehot');
          vocab.forEach(function (_, j) { const c = U.el('div', 'cell' + (i === j ? ' on' : '')); c.textContent = i === j ? '1' : '0'; vb.appendChild(c); });
          row.appendChild(vb); wrap.appendChild(row);
        });
        panel.appendChild(wrap);
        return;
      }
      // BoW / TF-IDF: 文档 × 词 矩阵热力图
      const isTfidf = view === 'tfidf';
      // 计算 tf-idf
      const idf = {}; vocab.forEach(function (v) { idf[v] = Math.log10(N / df[v]); }); // log10(N/df)
      const matrix = counts.map(function (c) {
        return vocab.map(function (v) {
          const tf = c[v] || 0;
          return isTfidf ? tf * idf[v] : tf;
        });
      });
      let maxV = 0; matrix.forEach(function (r) { r.forEach(function (x) { if (x > maxV) maxV = x; }); });
      maxV = maxV || 1;

      panel.innerHTML = isTfidf
        ? '<p class="muted" style="font-size:.86rem;margin-bottom:6px"><b>TF-IDF</b> = 词频 TF × 逆文档频率 IDF。'+
          '在很多文档都出现的词（如"喜欢"）IDF 低、被压低；只在个别文档出现的词 IDF 高、被突出——这就抓住了"什么词最能代表这篇文档"。<b>点任意格子看它怎么算出来的。</b></p>'+
          '<div class="formula" style="margin:10px 0;padding:14px"><div class="expr">tf-idf = tf &times; log<sub>10</sub><span class="frac"><span class="num">N</span><span class="den">df</span></span></div>'+
          '<div class="read"><b>N</b>=文档总数，<b>df</b>=包含该词的文档数。某词到处都有 → df 大 → 分数 →1 → log→0 → 该词不重要。</div></div>'
        : '<p class="muted" style="font-size:.86rem;margin-bottom:10px"><b>词袋 Bag-of-Words</b>：把每篇文档表示成"各个词出现了几次"，<b>完全不管词序</b>。"猫吃鱼"和"鱼吃猫"在词袋里一模一样——这正是它的硬伤。</p>';

      const tableWrap = U.el('div'); tableWrap.style.overflowX = 'auto';
      const grid = U.el('div'); grid.style.display = 'inline-grid';
      grid.style.gridTemplateColumns = 'auto repeat(' + vocab.length + ', minmax(38px,46px))';
      grid.style.gap = '4px'; grid.style.alignItems = 'center';
      grid.appendChild(U.el('div'));
      vocab.forEach(function (v) { const h = U.el('div'); h.style.fontSize = '.74rem'; h.style.fontWeight = '600'; h.style.textAlign = 'center'; h.style.color = 'var(--c-text-3)'; h.style.transform = 'rotate(0deg)'; h.textContent = v; grid.appendChild(h); });
      matrix.forEach(function (rowv, di) {
        const rl = U.el('div'); rl.style.fontSize = '.78rem'; rl.style.fontWeight = '650'; rl.style.paddingRight = '8px'; rl.textContent = '文档' + (di + 1);
        grid.appendChild(rl);
        rowv.forEach(function (val, vi) {
          const w = vocab[vi]; const tf = counts[di][w] || 0;
          const c = cell(val, val / maxV, w, isTfidf ? function () {
            detail.classList.remove('hide');
            detail.innerHTML = '<span class="lbl">「' + w + '」在文档' + (di + 1) + '的 TF-IDF</span>' +
              'TF（词频）= 该词在本文档出现 <b>' + tf + '</b> 次<br>' +
              'DF（文档频率）= 共 <b>' + df[w] + '</b>/' + N + ' 篇文档含此词<br>' +
              'IDF = log<sub>10</sub>(' + N + '/' + df[w] + ') = <b>' + idf[w].toFixed(3) + '</b><br>' +
              'TF-IDF = ' + tf + ' × ' + idf[w].toFixed(3) + ' = <b>' + (tf * idf[w]).toFixed(3) + '</b>' +
              (df[w] === N ? '<br><span class="muted">（每篇都有 → IDF=0 → 分数为 0，被当作"无区分度"的词。）</span>' : '');
          } : null);
          grid.appendChild(c);
        });
      });
      tableWrap.appendChild(grid); panel.appendChild(tableWrap);
    }

    root.querySelectorAll('[data-view] button').forEach(function (b) {
      b.addEventListener('click', function () {
        root.querySelectorAll('[data-view] button').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active'); view = b.dataset.v; compute();
      });
    });
    compute();
  });

  /* ============================ 4. 余弦相似度 (拖拽) ============================ */
  VIZ.register('cosine', function (root) {
    const W = 420, H = 320, cx = 90, cy = H - 60, scale = 42;
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:12px">'+
      '衡量两个向量"方向"有多接近，用<b>夹角的余弦值</b>：方向一致=1，垂直=0，相反=-1。'+
      '长度不影响——这正适合比较语义。<b>拖动两个箭头的端点试试。</b></p>'+
      '<div style="display:flex;gap:24px;flex-wrap:wrap;align-items:center">' +
        '<div class="scatter-wrap" style="flex:1;min-width:300px"></div>' +
        '<div data-readout style="min-width:200px"></div>' +
      '</div>';
    const wrap = root.querySelector('.scatter-wrap');
    const readout = root.querySelector('[data-readout]');
    const s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'scatter-svg' });
    wrap.appendChild(s);
    // 坐标轴
    s.appendChild(svg('line', { x1: cx, y1: 20, x2: cx, y2: H - 20, stroke: 'var(--c-border-strong)', 'stroke-width': 1 }));
    s.appendChild(svg('line', { x1: 30, y1: cy, x2: W - 20, y2: cy, stroke: 'var(--c-border-strong)', 'stroke-width': 1 }));
    let a = { x: 2.6, y: 1.4 }, b = { x: 1.2, y: 2.4 };
    const defs = svg('defs');
    ['var(--role-query)', 'var(--role-value)'].forEach(function (col, i) {
      const m = svg('marker', { id: 'arr' + i, markerWidth: 9, markerHeight: 9, refX: 7, refY: 4, orient: 'auto' });
      const p = svg('path', { d: 'M0,0 L8,4 L0,8 Z', fill: col }); m.appendChild(p); defs.appendChild(m);
    });
    s.appendChild(defs);
    const arc = svg('path', { fill: 'rgba(255,159,10,0.18)', stroke: 'none' }); s.appendChild(arc);
    function mkVec(col, i) {
      const line = svg('line', { stroke: col, 'stroke-width': 3, 'marker-end': 'url(#arr' + i + ')' });
      const dot = svg('circle', { r: 9, fill: col, class: 'scatter-dot', style: 'cursor:grab' });
      s.appendChild(line); s.appendChild(dot); return { line: line, dot: dot };
    }
    const va = mkVec('var(--role-query)', 0), vb = mkVec('var(--role-value)', 1);
    function px(v) { return { x: cx + v.x * scale, y: cy - v.y * scale }; }
    function draw() {
      [[va, a], [vb, b]].forEach(function (pair) {
        const p = px(pair[1]);
        pair[0].line.setAttribute('x1', cx); pair[0].line.setAttribute('y1', cy);
        pair[0].line.setAttribute('x2', p.x); pair[0].line.setAttribute('y2', p.y);
        pair[0].dot.setAttribute('cx', p.x); pair[0].dot.setAttribute('cy', p.y);
      });
      // 夹角弧
      const angA = Math.atan2(a.y, a.x), angB = Math.atan2(b.y, b.x);
      const r = 36;
      const x1 = cx + r * Math.cos(angA), y1 = cy - r * Math.sin(angA);
      const x2 = cx + r * Math.cos(angB), y2 = cy - r * Math.sin(angB);
      const large = Math.abs(angA - angB) > Math.PI ? 1 : 0;
      const sweep = angA > angB ? 1 : 0;
      arc.setAttribute('d', 'M' + cx + ',' + cy + ' L' + x1 + ',' + y1 + ' A' + r + ',' + r + ' 0 ' + large + ' ' + sweep + ' ' + x2 + ',' + y2 + ' Z');
      const cos = U.cosine([a.x, a.y], [b.x, b.y]);
      const deg = Math.acos(U.clamp(cos, -1, 1)) * 180 / Math.PI;
      const dot = U.dot([a.x, a.y], [b.x, b.y]);
      const barW = Math.round(((cos + 1) / 2) * 100);
      readout.innerHTML =
        '<div class="kpi" style="gap:0;flex-direction:column;align-items:flex-start">' +
          '<div style="font-size:.8rem;color:var(--c-text-3)">余弦相似度 cos θ</div>' +
          '<div style="font-size:2.4rem;font-weight:800;font-family:var(--font-mono);color:' + (cos > 0.3 ? 'var(--role-value)' : cos < -0.3 ? 'var(--role-logit)' : 'var(--c-text-2)') + '">' + cos.toFixed(3) + '</div>' +
        '</div>' +
        '<div class="bar-track" style="margin:10px 0"><div class="bar-fill" style="width:' + barW + '%;background:var(--role-attn)"></div></div>' +
        '<table style="font-size:.85rem;width:100%"><tr><td class="muted">夹角 θ</td><td class="num">' + deg.toFixed(1) + '°</td></tr>' +
        '<tr><td class="muted">点积 a·b</td><td class="num">' + dot.toFixed(2) + '</td></tr>' +
        '<tr><td class="muted">|a|, |b|</td><td class="num">' + U.norm([a.x, a.y]).toFixed(2) + ', ' + U.norm([b.x, b.y]).toFixed(2) + '</td></tr></table>' +
        '<p class="muted" style="font-size:.8rem;margin-top:10px">' + (cos > 0.9 ? '方向几乎相同 → 语义非常相似' : cos > 0.3 ? '方向接近 → 有些相似' : cos > -0.3 ? '接近垂直 → 几乎无关' : '方向相反 → 含义对立') + '</p>';
    }
    function drag(target, ref) {
      function move(ev) {
        const rect = s.getBoundingClientRect();
        const sx = (ev.touches ? ev.touches[0].clientX : ev.clientX) - rect.left;
        const sy = (ev.touches ? ev.touches[0].clientY : ev.clientY) - rect.top;
        const vx = (sx / rect.width * W - cx) / scale;
        const vy = (cy - sy / rect.height * H) / scale;
        ref.x = U.clamp(vx, -1, 7.5); ref.y = U.clamp(vy, -1, 6.5); draw();
      }
      function up(e) {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        try { target.releasePointerCapture(e.pointerId); } catch (err) {}
      }
      target.addEventListener('pointerdown', function (e) {
        try { target.setPointerCapture(e.pointerId); } catch (err) {}
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
      });
    }
    drag(va.dot, a); drag(vb.dot, b); draw();
  });

  /* ============================ 5. 2D 词向量地图 ============================ */
  VIZ.register('embedmap', function (root) {
    // 真实 GloVe 词向量 (50d) — 现场 PCA 压到 2D; 悬停看全词表真实最近邻
    const curated = [
      { en: 'king', zh: '国王', g: 0 }, { en: 'queen', zh: '女王', g: 0 }, { en: 'man', zh: '男人', g: 0 }, { en: 'woman', zh: '女人', g: 0 }, { en: 'prince', zh: '王子', g: 0 }, { en: 'princess', zh: '公主', g: 0 }, { en: 'boy', zh: '男孩', g: 0 }, { en: 'girl', zh: '女孩', g: 0 },
      { en: 'cat', zh: '猫', g: 1 }, { en: 'dog', zh: '狗', g: 1 }, { en: 'lion', zh: '狮子', g: 1 }, { en: 'tiger', zh: '老虎', g: 1 }, { en: 'horse', zh: '马', g: 1 }, { en: 'wolf', zh: '狼', g: 1 },
      { en: 'france', zh: '法国', g: 2 }, { en: 'paris', zh: '巴黎', g: 2 }, { en: 'italy', zh: '意大利', g: 2 }, { en: 'rome', zh: '罗马', g: 2 }, { en: 'japan', zh: '日本', g: 2 }, { en: 'tokyo', zh: '东京', g: 2 }, { en: 'china', zh: '中国', g: 2 }, { en: 'germany', zh: '德国', g: 2 }, { en: 'berlin', zh: '柏林', g: 2 },
      { en: 'apple', zh: '苹果', g: 3 }, { en: 'banana', zh: '香蕉', g: 3 }, { en: 'bread', zh: '面包', g: 3 }, { en: 'coffee', zh: '咖啡', g: 3 }, { en: 'water', zh: '水', g: 3 },
      { en: 'run', zh: '跑', g: 4 }, { en: 'walk', zh: '走', g: 4 }, { en: 'jump', zh: '跳', g: 4 }, { en: 'swim', zh: '游泳', g: 4 },
      { en: 'red', zh: '红', g: 5 }, { en: 'blue', zh: '蓝', g: 5 }, { en: 'green', zh: '绿', g: 5 }, { en: 'happy', zh: '开心', g: 5 }, { en: 'sad', zh: '伤心', g: 5 }
    ];
    const groupColors = ['#bf5af2', '#30b85e', '#0a84ff', '#ff9f0a', '#ff375f', '#64d2ff'];
    const W = 620, H = 480, pad = 46;
    function esc(s){ return s.replace(/[&<>]/g, function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;'}[c];}); }
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:12px">这次是<b>真实的 GloVe 词向量</b>（50 维），用<b>现场 PCA</b> 压成 2 维。意思相近的词位置也相近——但这是真实数据，会有点“乱”，那才是真相。悬停任意词看它在<b>全部 3000 词</b>里的真实余弦最近邻；也可在下面搜任意英文词。</p>' +
      '<div class="demo-controls"><input class="text-input" data-q placeholder="搜一个英文词：music / love / money / water…" style="max-width:300px"><span class="chip" data-badge style="display:none"></span></div>' +
      '<div data-result style="font-size:.86rem;margin:8px 0;min-height:1.2em;color:var(--c-text-2)"></div>' +
      '<div class="scatter-wrap" data-wrap></div>' +
      '<div class="legend" data-legend style="margin-top:10px"></div>';
    const wrap = root.querySelector('[data-wrap]');
    const legendEl = root.querySelector('[data-legend]');
    const resultEl = root.querySelector('[data-result]');
    const qEl = root.querySelector('[data-q]');
    const badgeEl = root.querySelector('[data-badge]');
    wrap.innerHTML = '<p class="muted" style="padding:30px 0;text-align:center">正在加载真实词向量…（约 224KB，仅首次）</p>';
    function ex(en) { const o = {}; o[en] = 1; return o; }

    function build() {
      const present = curated.filter(function (d) { return RealEmbed.has(d.en); });
      if (!present.length) { wrap.innerHTML = '<p class="muted" style="padding:20px 0;text-align:center">词向量数据不含示例词。</p>'; return; }
      const pts = RealEmbed.pca2d(present.map(function (d) { return RealEmbed.idx(d.en); }));
      present.forEach(function (d, i) { d.x = pts[i].x; d.y = pts[i].y; });
      const xs = present.map(function (d) { return d.x; }), ys = present.map(function (d) { return d.y; });
      const minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs), minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
      function sx(x) { return pad + (x - minX) / ((maxX - minX) || 1) * (W - 2 * pad); }
      function sy(y) { return H - pad - (y - minY) / ((maxY - minY) || 1) * (H - 2 * pad); }
      wrap.innerHTML = '';
      const s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'scatter-svg' }); wrap.appendChild(s);
      const tip = U.el('div', 'scatter-tooltip'); wrap.appendChild(tip);
      const lineLayer = svg('g'); s.appendChild(lineLayer);
      const dotLayer = svg('g'); s.appendChild(dotLayer);
      const byEn = {};
      present.forEach(function (d) { d._px = sx(d.x); d._py = sy(d.y); byEn[d.en] = d; });
      present.forEach(function (d) {
        const g = svg('g'); g.style.cursor = 'pointer';
        const c = svg('circle', { cx: d._px, cy: d._py, r: 7, fill: groupColors[d.g], class: 'scatter-dot', opacity: 0.9 });
        const t = svg('text', { x: d._px + 11, y: d._py + 4, class: 'scatter-label' }); t.textContent = d.zh;
        g.appendChild(c); g.appendChild(t); dotLayer.appendChild(g); d._c = c;
        g.addEventListener('mouseenter', function () {
          const nn = RealEmbed.nearest(RealEmbed.vec(d.en), 6, ex(d.en));
          lineLayer.innerHTML = '';
          present.forEach(function (o) { o._c.setAttribute('opacity', 0.16); });
          c.setAttribute('opacity', 1); c.setAttribute('r', 9);
          nn.forEach(function (n) { const o = byEn[n.word]; if (o) { o._c.setAttribute('opacity', 1); lineLayer.appendChild(svg('line', { x1: d._px, y1: d._py, x2: o._px, y2: o._py, stroke: groupColors[d.g], 'stroke-width': 2, opacity: 0.5 })); } });
          tip.style.left = (d._px / W * 100) + '%'; tip.style.top = (d._py / H * 100) + '%'; tip.style.opacity = 1;
          tip.innerHTML = d.zh + ' ' + d.en + ' · 最近邻：' + nn.map(function (n) { return n.word + '(' + n.sim.toFixed(2) + ')'; }).join('、');
        });
        g.addEventListener('mouseleave', function () { tip.style.opacity = 0; lineLayer.innerHTML = ''; present.forEach(function (o) { o._c.setAttribute('opacity', 0.9); o._c.setAttribute('r', 7); }); });
      });
      const gn = ['👑 王室/性别', '🐾 动物', '🌍 国家/首都', '🍎 食物/饮品', '🏃 动作', '🎨 颜色/情绪'];
      legendEl.innerHTML = gn.map(function (t, i) { return '<span class="item"><span class="sw" style="background:' + groupColors[i] + '"></span>' + t + '</span>'; }).join('');
      badgeEl.style.display = ''; badgeEl.textContent = '✓ 真实 GloVe · 3022 词';
    }
    function search() {
      const w = (qEl.value || '').trim().toLowerCase();
      if (!w) { resultEl.textContent = ''; return; }
      if (!RealEmbed.isReady()) { resultEl.textContent = '词向量加载中…'; return; }
      if (!RealEmbed.has(w)) { resultEl.innerHTML = '词表里没有 “' + esc(w) + '”（只收录最常见的 3000 词）。试试 music / love / water / money…'; return; }
      const nn = RealEmbed.nearest(RealEmbed.vec(w), 8, ex(w));
      resultEl.innerHTML = '<b>' + esc(w) + '</b> 的真实最近邻：' + nn.map(function (n) { return n.word + ' <span style="color:var(--c-text-4)">' + n.sim.toFixed(2) + '</span>'; }).join(' · ');
    }
    qEl.addEventListener('input', search);
    if (window.RealEmbed) RealEmbed.load(function (ok) { if (ok) build(); else wrap.innerHTML = '<p class="muted" style="padding:20px 0;text-align:center">真实词向量加载失败。</p>'; });
    else wrap.innerHTML = '<p class="muted">词向量引擎未加载。</p>';
  });

  /* ============================ 6. 向量运算 (真实 GloVe 类比) ============================ */
  VIZ.register('vecarith', function (root) {
    const sets = {
      king: { a: 'king', b: 'man', c: 'woman', la: '国王', lb: '男人', lc: '女人' },
      capital: { a: 'paris', b: 'france', c: 'italy', la: '巴黎', lb: '法国', lc: '意大利' }
    };
    root.innerHTML =
      '<div class="demo-controls">' +
        '<div class="segmented" data-set>' +
          '<button data-s="king" class="active">国王−男人+女人</button>' +
          '<button data-s="capital">巴黎−法国+意大利</button>' +
        '</div>' +
        '<button class="btn btn-ghost btn-sm" data-replay aria-label="重播语义方向动画">重播方向 →</button>' +
      '</div>' +
      '<p class="muted" style="font-size:.86rem;margin:6px 0 12px">用<b>真实 GloVe 向量</b>算 a − b + c，再看结果离哪个词最近。下面坐标是真向量的现场 PCA，<b>“b→a”和“c→结果”严格平行</b>（因为 a−b 恰好等于 结果−c）——这就是“方向编码了关系”。</p>' +
      '<div class="scatter-wrap" data-wrap></div>' +
      '<div data-eq style="text-align:center;margin-top:10px;font-weight:650"></div>' +
      '<div data-nn style="font-size:.85rem;margin-top:8px;text-align:center;color:var(--c-text-3)"></div>';
    const wrap = root.querySelector('[data-wrap]'), eqEl = root.querySelector('[data-eq]'), nnEl = root.querySelector('[data-nn]');
    let currentKey = 'king';
    const W = 560, H = 420, pad = 56;
    wrap.innerHTML = '<p class="muted" style="padding:26px 0;text-align:center">正在加载真实词向量…</p>';
    function render(key) {
      currentKey = key;
      const cfg = sets[key];
      if (!RealEmbed.isReady()) return;
      const ana = RealEmbed.analogy(cfg.a, cfg.b, cfg.c, 5);
      if (!ana) { wrap.innerHTML = '<p class="muted">这组词不在词表里。</p>'; return; }
      const ans = ana.neighbors[0].word, d1 = (ana.neighbors[1] || {}).word, d2 = (ana.neighbors[2] || {}).word;
      const enList = [cfg.a, cfg.b, cfg.c, ans, d1, d2].filter(Boolean);
      const labels = [cfg.la, cfg.lb, cfg.lc];
      const vecs = enList.map(function (w) { return RealEmbed.vec(w); });
      vecs.push(RealEmbed.combine(cfg.a, cfg.b, cfg.c)); // 结果向量(末位)
      const pts = RealEmbed.pca2dVecs(vecs), iRes = pts.length - 1;
      const xs = pts.map(function (p) { return p.x; }), ys = pts.map(function (p) { return p.y; });
      const minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs), minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
      const mx = (maxX - minX) * 0.14 || 1, my = (maxY - minY) * 0.14 || 1;
      function px(x) { return pad + (x - minX + mx) / ((maxX - minX + 2 * mx) || 1) * (W - 2 * pad); }
      function py(y) { return H - pad - (y - minY + my) / ((maxY - minY + 2 * my) || 1) * (H - 2 * pad); }
      wrap.innerHTML = '';
      const s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'scatter-svg' }); wrap.appendChild(s);
      const defs = svg('defs');
      [['ga', 'var(--role-query)'], ['gb', 'var(--role-attn)']].forEach(function (m) {
        const mk = svg('marker', { id: m[0] + 'v', markerWidth: 10, markerHeight: 10, refX: 8, refY: 4, orient: 'auto' });
        mk.appendChild(svg('path', { d: 'M0,0 L8,4 L0,8 Z', fill: m[1] })); defs.appendChild(mk);
      });
      s.appendChild(defs);
      function arrow(i, j, color, mk) { const line = svg('line', { x1: px(pts[i].x), y1: py(pts[i].y), x2: px(pts[j].x), y2: py(pts[j].y), stroke: color, 'stroke-width': 2.5, 'marker-end': 'url(#' + mk + 'v)', opacity: 0.85, class: 'semantic-arrow' }); const len = Math.hypot(px(pts[j].x) - px(pts[i].x), py(pts[j].y) - py(pts[i].y)); line.style.setProperty('--arrow-length', len); return line; }
      s.appendChild(arrow(1, 0, 'var(--role-query)', 'ga')); // b -> a
      s.appendChild(arrow(2, iRes, 'var(--role-attn)', 'gb')); // c -> result
      s.appendChild(svg('line', { x1: px(pts[0].x), y1: py(pts[0].y), x2: px(pts[iRes].x), y2: py(pts[iRes].y), stroke: 'var(--c-text-4)', 'stroke-width': 1.5, 'stroke-dasharray': '4 4', opacity: 0.5 }));
      enList.forEach(function (w, i) {
        const isAns = (i === 3);
        s.appendChild(svg('circle', { cx: px(pts[i].x), cy: py(pts[i].y), r: isAns ? 9 : 6, fill: isAns ? 'var(--role-value)' : 'var(--c-text-3)', opacity: isAns ? 1 : 0.8 }));
        const lab = (i < 3 ? labels[i] + ' ' : '') + w;
        const t = svg('text', { x: px(pts[i].x) + 10, y: py(pts[i].y) + 4, class: 'scatter-label', style: isAns ? 'font-weight:700;fill:var(--role-value)' : '' });
        t.textContent = lab; s.appendChild(t);
      });
      const xm = svg('text', { x: px(pts[iRes].x), y: py(pts[iRes].y), 'text-anchor': 'middle', 'dominant-baseline': 'central', style: 'font-size:20px;font-weight:800;fill:var(--role-attn)' });
      xm.textContent = '✕'; s.appendChild(xm);
      eqEl.innerHTML = '<span class="tag-q">' + cfg.la + '</span> − ' + cfg.lb + ' + ' + cfg.lc + ' = ✕ ≈ <span style="color:var(--role-value)">' + ans + '</span>';
      nnEl.innerHTML = '真实结果最近邻：' + ana.neighbors.map(function (n, i) { return (i === 0 ? '<b>' : '') + n.word + ' ' + n.sim.toFixed(2) + (i === 0 ? '</b>' : ''); }).join(' · ') + '　（是 <b>≈</b> 不是 =，最近邻不等于精确相等——这才是真实数据）';
    }
    root.querySelector('[data-replay]').addEventListener('click', function () { render(currentKey); });
    root.querySelectorAll('[data-set] button').forEach(function (b) {
      b.addEventListener('click', function () {
        root.querySelectorAll('[data-set] button').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active'); render(b.dataset.s);
      });
    });
    if (window.RealEmbed) RealEmbed.load(function (ok) { if (ok) render('king'); else wrap.innerHTML = '<p class="muted">真实词向量加载失败。</p>'; });
  });

})();
