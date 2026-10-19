/* =============================================================================
   viz-models.js — GPT / DeepSeek / Claude 篇交互可视化
   1. sampling      温度 + Top-k + Top-p 采样实验台
   2. autoreg       自回归逐 token 生成动画 (含 KV 缓存示意)
   3. scaling       GPT 家族规模演进 (参数/上下文)
   4. moe           MoE 路由: token→top-k 专家, 总参数 vs 激活参数
   5. mla           MLA: 标准 MHA vs 潜在向量 KV 缓存压缩
   6. pipeline      端到端流水线 (点击每阶段展开 + 自回归循环播放)
   7. alignment     对齐时间轴 (RLHF vs Constitutional AI 切换)
   8. family        Transformer→GPT/DeepSeek/Claude 家族树
   ========================================================================== */
(function () {
  'use strict';
  const U = window.U, VIZ = window.VIZ;
  const SVGNS = 'http://www.w3.org/2000/svg';
  function svg(t, a) { const e = document.createElementNS(SVGNS, t); if (a) for (const k in a) e.setAttribute(k, a[k]); return e; }

  /* ============================ 1. 采样实验台 ============================ */
  VIZ.register('sampling', function (root) {
    const words = ['海边', '公园', '爬山', '图书馆', '医院'];
    const logits = [5.2, 4.0, 3.5, 2.0, 1.0];
    let T = 1.0, topk = 5, topp = 1.0, tally = [0, 0, 0, 0, 0], recent = [];
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:6px">上文「周末 我们 去 ___」。一组固定的候选词 logit，三个旋钮控制如何从中挑选。看温度如何让分布变尖/变平，top-k / top-p 如何动态截断候选池。<span style="opacity:.8">（本演示先按 top-k 截断、再在保留项里做 top-p 累计。）</span></p>' +
      '<div class="demo-controls">' +
        '<div class="slider-row"><label>温度 T <span class="val" data-vt>1.0</span></label><input type="range" min="0.2" max="2" step="0.1" value="1" data-t></div>' +
        '<div class="slider-row"><label>Top-k <span class="val" data-vk>5</span></label><input type="range" min="1" max="5" step="1" value="5" data-k></div>' +
        '<div class="slider-row"><label>Top-p <span class="val" data-vp>1.00</span></label><input type="range" min="0.2" max="1" step="0.01" value="1" data-p></div>' +
      '</div>' +
      '<div class="bars" data-bars></div>' +
      '<div class="demo-controls" style="margin-top:18px;align-items:center">' +
        '<button class="btn btn-primary btn-sm" data-roll>🎲 采样一次</button>' +
        '<button class="btn btn-ghost btn-sm" data-roll100>采样 100 次</button>' +
        '<button class="btn btn-ghost btn-sm" data-reset>清空统计</button>' +
        '<span class="chip" data-last></span>' +
      '</div>' +
      '<div data-tally style="margin-top:10px;font-size:.84rem;color:var(--c-text-3)"></div>';
    const barsEl = root.querySelector('[data-bars]');
    const tallyEl = root.querySelector('[data-tally]');
    const lastEl = root.querySelector('[data-last]');

    function dist() {
      let p = U.softmax(logits, T);
      const idx = p.map(function (v, i) { return i; }).sort(function (a, b) { return p[b] - p[a]; });
      const keep = new Set();
      // top-k
      idx.slice(0, topk).forEach(function (i) { keep.add(i); });
      // top-p over the topk-kept, by descending
      let cum = 0; const pool = new Set();
      for (const i of idx) { if (!keep.has(i)) continue; pool.add(i); cum += p[i]; if (cum >= topp) break; }
      // renormalize over pool
      let s = 0; pool.forEach(function (i) { s += p[i]; });
      const final = p.map(function (v, i) { return pool.has(i) ? v / s : 0; });
      return { p: p, pool: pool, final: final };
    }
    function render() {
      const d = dist();
      barsEl.innerHTML = '';
      words.forEach(function (w, i) {
        const inPool = d.pool.has(i);
        const row = U.el('div', 'bar-row' + (inPool ? ' in-pool' : ''));
        row.innerHTML = '<div class="blabel"' + (inPool ? '' : ' style="opacity:.4"') + '>' + w + '</div>' +
          '<div class="bar-track"><div class="bar-fill ' + (inPool ? 'prob' : 'dim') + '" style="width:' + (d.p[i] * 100).toFixed(1) + '%"></div></div>' +
          '<div class="bval">' + (d.p[i] * 100).toFixed(1) + '%</div>';
        barsEl.appendChild(row);
      });
      const poolNames = words.filter(function (_, i) { return d.pool.has(i); });
      tallyEl.innerHTML = '候选池（可被采到）：<b>' + poolNames.join('、') + '</b>（其余被 top-k/top-p 排除）' +
        (recent.length ? '<br>采样统计（共 ' + recent.length + ' 次）：' + words.map(function (w, i) { return w + ' ' + tally[i]; }).join(' · ') : '');
    }
    function sampleOnce() {
      const d = dist(); const r = Math.random(); let cum = 0;
      let pick = d.final.indexOf(Math.max.apply(null, d.final)); // 浮点兜底: 默认落在池内最高概率项
      for (let i = 0; i < words.length; i++) { cum += d.final[i]; if (r <= cum) { pick = i; break; } }
      tally[pick]++; recent.push(pick); lastEl.textContent = '抽中：' + words[pick];
      return pick;
    }
    root.querySelector('[data-t]').addEventListener('input', function (e) { T = +e.target.value; root.querySelector('[data-vt]').textContent = T.toFixed(1); render(); });
    root.querySelector('[data-k]').addEventListener('input', function (e) { topk = +e.target.value; root.querySelector('[data-vk]').textContent = topk; render(); });
    root.querySelector('[data-p]').addEventListener('input', function (e) { topp = +e.target.value; root.querySelector('[data-vp]').textContent = topp.toFixed(2); render(); });
    root.querySelector('[data-roll]').addEventListener('click', function () { sampleOnce(); render(); });
    root.querySelector('[data-roll100]').addEventListener('click', function () { for (let i = 0; i < 100; i++) sampleOnce(); render(); });
    root.querySelector('[data-reset]').addEventListener('click', function () { tally = [0, 0, 0, 0, 0]; recent = []; lastEl.textContent = ''; render(); });
    render();
  });

  /* ============================ 2. 自回归生成 ============================ */
  VIZ.register('autoreg', function (root) {
    const prompt = ['今天', '天气', '真'];
    // 预设的"下一步分布表" (token -> prob)
    const table = [
      { '好': 0.64, '不错': 0.20, '热': 0.12, '桌子': 0.04 },
      { '，': 0.45, '适合': 0.35, '呀': 0.20 },
      { '适合': 0.55, '出门': 0.30, '散步': 0.15 },
      { '出门': 0.50, '散步': 0.50 },
      { '<结束>': 1.0 }
    ];
    let seq = prompt.slice(), step = 0, greedy = false, T = 1;
    root.innerHTML =
      '<div class="demo-controls">' +
        '<button class="btn btn-primary btn-sm" data-next>生成下一个 token ›</button>' +
        '<button class="btn btn-ghost btn-sm" data-reset>重置</button>' +
        '<label class="chip" style="cursor:pointer;gap:6px"><input type="checkbox" data-greedy> 贪心（总选最高）</label>' +
      '</div>' +
      '<div style="margin:18px 0"><div style="font-size:.78rem;color:var(--c-text-3);margin-bottom:6px">当前序列：</div><div class="tok-stream" data-seq></div></div>' +
      '<div data-cands></div>' +
      '<div style="margin-top:18px"><div style="font-size:.78rem;color:var(--c-text-3);margin-bottom:6px">KV 缓存（绿=本步新增，灰=历史已缓存、无需重算）：</div><div class="tok-stream" data-kv></div></div>';
    const seqEl = root.querySelector('[data-seq]');
    const candsEl = root.querySelector('[data-cands]');
    const kvEl = root.querySelector('[data-kv]');

    function renderSeq(flashIdx) {
      seqEl.innerHTML = '';
      seq.forEach(function (t, i) { const c = U.el('div', 'tok'); c.style.padding = '8px 12px'; if (i === flashIdx) { c.style.background = 'var(--role-prob)'; c.style.color = '#fff'; } c.innerHTML = '<span class="txt">' + t + '</span>'; seqEl.appendChild(c); });
      kvEl.innerHTML = '';
      seq.forEach(function (t, i) {
        const c = U.el('div', 'tok'); c.style.padding = '6px 9px'; c.style.fontSize = '.72rem';
        if (i === flashIdx) { c.style.background = 'rgba(48,184,94,.2)'; c.style.borderColor = 'var(--role-value)'; }
        else { c.style.opacity = '0.5'; }
        c.innerHTML = '<span class="txt">📝' + t + '</span>'; kvEl.appendChild(c);
      });
    }
    function renderCands() {
      if (step >= table.length) { candsEl.innerHTML = '<div class="callout tip"><span class="lbl">生成结束</span>模型输出了 &lt;结束&gt; 信号，自回归循环停止。每一个 token 都是这样一步步"长"出来的。</div>'; return; }
      const distObj = table[step];
      const keys = Object.keys(distObj);
      // 温度此处简单处理: 用原始概率
      candsEl.innerHTML = '<div style="font-size:.82rem;color:var(--c-text-3);margin-bottom:8px">第 ' + (step + 1) + ' 步：模型对「下一个 token」的概率分布</div><div class="bars" data-b></div>';
      const b = candsEl.querySelector('[data-b]');
      keys.forEach(function (k) {
        const row = U.el('div', 'bar-row'); row.innerHTML = '<div class="blabel">' + k + '</div><div class="bar-track"><div class="bar-fill prob" style="width:' + (distObj[k] * 100) + '%"></div></div><div class="bval">' + (distObj[k] * 100).toFixed(0) + '%</div>';
        b.appendChild(row);
      });
    }
    function next() {
      if (step >= table.length) return;
      const distObj = table[step]; const keys = Object.keys(distObj); const ps = keys.map(function (k) { return distObj[k]; });
      let pick;
      if (greedy) { pick = ps.indexOf(Math.max.apply(null, ps)); }
      else { const r = Math.random(); let cum = 0; pick = 0; for (let i = 0; i < ps.length; i++) { cum += ps[i]; if (r <= cum) { pick = i; break; } } }
      const tok = keys[pick];
      if (tok === '<结束>') { step++; renderCands(); return; }
      seq.push(tok); step++; renderSeq(seq.length - 1); renderCands();
    }
    root.querySelector('[data-next]').addEventListener('click', next);
    root.querySelector('[data-reset]').addEventListener('click', function () { seq = prompt.slice(); step = 0; renderSeq(-1); renderCands(); });
    root.querySelector('[data-greedy]').addEventListener('change', function (e) { greedy = e.target.checked; });
    renderSeq(-1); renderCands();
  });

  /* ============================ 3. 规模演进 ============================ */
  VIZ.register('scaling', function (root) {
    const models = [
      { n: 'GPT-1', y: '2018', p: 0.117, ctx: '512', acc: '#5e6b7d', note: '验证"预训练+微调"范式' },
      { n: 'GPT-2', y: '2019', p: 1.5, ctx: '1K', acc: '#0a84ff', note: '零样本能力，词表 50257' },
      { n: 'GPT-3', y: '2020', p: 175, ctx: '2K', acc: '#bf5af2', note: '96 层 96 头 d=12288，上下文学习' },
      { n: 'GPT-3.5', y: '2022', p: 175, approx: true, ctx: '4K', acc: '#30b85e', note: '指令微调 + RLHF → ChatGPT（确切规模未官宣）' },
      { n: 'GPT-4', y: '2023', p: null, ctx: '8K–128K', acc: '#ff9f0a', note: '多模态；参数未公开（不臆测）' }
    ];
    const maxLog = Math.log10(175);
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:14px">同一种解码器架构，不断放大参数、数据与上下文。注意纵轴是<b>对数刻度</b>——GPT-3 的参数是 GPT-1 的约 1500 倍。</p>' +
      '<div class="grid grid-3" data-cards style="gap:14px"></div>' +
      '<div class="callout" style="margin-top:18px"><span class="lbl">Chinchilla 缩放法则</span>固定算力下，参数量与训练 token 应同比例增长，约 <b>20 token / 参数</b>。70B 参数配 1.4 万亿 token 的 Chinchilla，反而胜过参数更多（280B）却"吃不饱"的模型。训练算力的经验估算：<span class="mono">C ≈ 6 × 参数量 × 训练token数</span>。</div>';
    const cards = root.querySelector('[data-cards]');
    models.forEach(function (m) {
      const card = U.el('div', 'model-card reveal'); card.style.setProperty('--accent', m.acc);
      const pstr = m.p == null ? '未公开' : (m.approx ? '≈' : '') + (m.p < 1 ? (m.p * 1000) + 'M' : m.p + 'B');
      const barH = m.p == null ? 30 : Math.max(8, (Math.log10(m.p * 1000) / Math.log10(175000)) * 100);
      card.innerHTML = '<h4>' + m.n + '<span class="year">' + m.y + '</span></h4>' +
        '<div style="display:flex;align-items:flex-end;gap:10px;margin:12px 0;height:90px">' +
          '<div style="width:30px;background:' + m.acc + ';height:' + barH + '%;border-radius:6px 6px 0 0;transition:height .8s"></div>' +
          '<div><div style="font-size:1.5rem;font-weight:800;font-family:var(--font-mono);color:' + m.acc + '">' + pstr + '</div><div style="font-size:.75rem;color:var(--c-text-4)">参数量</div></div>' +
        '</div>' +
        '<div class="specs"><span class="spec">上下文 ' + m.ctx + '</span></div>' +
        '<p style="font-size:.82rem;color:var(--c-text-3);margin-top:10px">' + m.note + '</p>';
      cards.appendChild(card);
    });
  });

  /* ============================ 4. MoE 路由 ============================ */
  VIZ.register('moe', function (root) {
    let N = 8, k = 2, token = '猫';
    const E = 2; // 每专家 2 (亿/B 示意)
    root.innerHTML =
      '<div class="demo-controls">' +
        '<input class="text-input" data-tok value="猫" style="width:120px" maxlength="6">' +
        '<div class="slider-row"><label>专家数 N <span class="val" data-vn>8</span></label><input type="range" min="4" max="256" step="4" value="8" data-n></div>' +
        '<div class="slider-row"><label>激活 top-k <span class="val" data-vk>2</span></label><input type="range" min="1" max="8" step="1" value="2" data-k></div>' +
        '<button class="btn btn-ghost btn-sm" data-v3>DeepSeek-V3 真实档位</button>' +
      '</div>' +
      '<div style="display:flex;gap:24px;flex-wrap:wrap;align-items:flex-start;margin-top:10px">' +
        '<div style="flex:1.4;min-width:300px">' +
          '<div style="text-align:center;font-size:.8rem;color:var(--c-text-3);margin-bottom:8px">token「<b data-t2>猫</b>」→ 路由器打分 → 点亮 top-k 个专家（+1 共享专家始终参与）</div>' +
          '<div class="expert-grid" data-experts></div></div>' +
        '<div style="flex:1;min-width:220px"><div class="kpi" style="flex-direction:column;align-items:flex-start;gap:16px" data-kpi></div>' +
          '<div class="bar-track" style="margin-top:14px;height:30px"><div class="bar-fill" data-actbar style="background:var(--role-expert)"></div></div>' +
          '<div class="muted" style="font-size:.78rem;margin-top:6px">橙色 = 每个 token 实际激活的算力占比</div></div>' +
      '</div>' +
      '<div class="callout" style="margin-top:16px" data-note></div>';
    const expEl = root.querySelector('[data-experts]');
    const kpiEl = root.querySelector('[data-kpi]');
    function hashScores() { // 由 token 字符决定可复现伪分数
      let seed = 0; for (let i = 0; i < token.length; i++) seed = (seed * 31 + token.charCodeAt(i)) >>> 0;
      const sc = [];
      for (let i = 0; i < N; i++) { seed = (seed * 1103515245 + 12345) >>> 0; sc.push((seed % 1000) / 1000); }
      return sc;
    }
    function render() {
      const sc = hashScores();
      const order = sc.map(function (v, i) { return i; }).sort(function (a, b) { return sc[b] - sc[a]; });
      const chosen = new Set(order.slice(0, k));
      expEl.innerHTML = '';
      const shared = U.el('div', 'expert shared'); shared.innerHTML = '<span class="ei">共享</span>S'; shared.title = '共享专家：每个 token 必经'; expEl.appendChild(shared);
      for (let i = 0; i < N; i++) {
        const e = U.el('div', 'expert' + (chosen.has(i) ? ' active' : '')); e.innerHTML = '<span class="ei">' + i + '</span>' + (chosen.has(i) ? '✓' : '');
        e.title = '专家 ' + i + ' 分数 ' + sc[i].toFixed(2); expEl.appendChild(e);
      }
      const total = (N + 1) * E, act = (k + 1) * E, rate = act / total * 100;
      const isV3 = (N === 256 && k === 8);
      kpiEl.innerHTML = '<div class="item" style="text-align:left"><div class="big" style="font-size:1.8rem">' + (isV3 ? '671B' : total + (E === 2 ? 'B' : '')) + '</div><div class="cap">总参数（模型的知识容量）</div></div>' +
        '<div class="item" style="text-align:left"><div class="big" style="font-size:1.8rem;background:linear-gradient(90deg,var(--role-expert),#d97706);-webkit-background-clip:text;background-clip:text">' + (isV3 ? '37B' : act + (E === 2 ? 'B' : '')) + '</div><div class="cap">每 token 激活参数（实际算力）</div></div>';
      root.querySelector('[data-actbar]').style.width = (isV3 ? 5.5 : rate) + '%';
      root.querySelector('[data-note]').innerHTML = '<span class="lbl">规模与算力"解耦"</span>模型养着 ' + (isV3 ? '256' : N) + ' 个专家（知识全面），但每个 token 只叫来最相关的 ' + (isV3 ? '8' : k) + ' 个 + 1 个共享专家会诊。激活率仅 <b>' + (isV3 ? '5.5' : rate.toFixed(1)) + '%</b>——这就是 DeepSeek 能"大而省"的核心。';
    }
    root.querySelector('[data-tok]').addEventListener('input', function (e) { token = e.target.value || '猫'; root.querySelector('[data-t2]').textContent = token; render(); });
    root.querySelector('[data-n]').addEventListener('input', function (e) { N = +e.target.value; root.querySelector('[data-vn]').textContent = N; if (k > 8) k = 8; render(); });
    root.querySelector('[data-k]').addEventListener('input', function (e) { k = +e.target.value; root.querySelector('[data-vk]').textContent = k; render(); });
    root.querySelector('[data-v3]').addEventListener('click', function () {
      N = 256; k = 8; root.querySelector('[data-n]').value = 256; root.querySelector('[data-k]').value = 8;
      root.querySelector('[data-vn]').textContent = 256; root.querySelector('[data-vk]').textContent = 8; render();
    });
    render();
  });

  /* ============================ 5. MLA KV 缓存压缩 ============================ */
  VIZ.register('mla', function (root) {
    let L = 16; const perMHA = 2 * 128 * 128, perMLA = 512 + 64;
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:12px">自回归生成要缓存历史每个 token 的 Key/Value。标准 MHA 缓存随长度线性飙升；MLA 只缓存一个被压缩的"潜在向量"，需要时再还原。拖动序列长度感受差距。</p>' +
      '<div class="demo-controls"><div class="slider-row" style="min-width:260px"><label>序列长度 L <span class="val" data-vl>16</span> token</label><input type="range" min="1" max="128" value="16" data-l></div>' +
      '<button class="btn btn-ghost btn-sm" data-max>跳到 128K 上下文 →</button></div>' +
      '<div style="display:flex;gap:20px;flex-wrap:wrap;margin-top:10px">' +
        '<div style="flex:1;min-width:200px;text-align:center"><div style="font-weight:650;margin-bottom:8px">标准 MHA</div><div data-mha style="display:flex;flex-direction:column-reverse;gap:2px;align-items:center;min-height:200px;justify-content:flex-start"></div></div>' +
        '<div style="flex:1;min-width:200px;text-align:center"><div style="font-weight:650;margin-bottom:8px">MLA（潜在向量）</div><div data-mlacol style="display:flex;flex-direction:column-reverse;gap:2px;align-items:center;min-height:200px"></div></div>' +
      '</div>' +
      '<div class="callout key" style="margin-top:16px" data-stat></div>';
    function render() {
      const mha = root.querySelector('[data-mha]'); const mlacol = root.querySelector('[data-mlacol]');
      mha.innerHTML = ''; mlacol.innerHTML = '';
      const show = Math.min(L, 40);
      const mlaW = Math.max(4, 120 * (perMLA / perMHA)); // ≈2px 太细, 给个可见下限
      for (let i = 0; i < show; i++) {
        const a = U.el('div'); a.style.width = '120px'; a.style.height = '5px'; a.style.background = 'var(--role-key)'; a.style.borderRadius = '2px'; a.style.opacity = 0.5 + 0.5 * (i / show); mha.appendChild(a);
        const b = U.el('div'); b.style.width = mlaW + 'px'; b.style.height = '5px'; b.style.background = 'var(--role-query)'; b.style.borderRadius = '2px'; b.style.opacity = 0.5 + 0.5 * (i / show); mlacol.appendChild(b);
      }
      if (L > 40) {
        const more1 = U.el('div', 'muted'); more1.style.fontSize = '.7rem'; more1.textContent = '…+' + (L - 40) + ' 行'; mha.appendChild(more1);
        const more2 = U.el('div', 'muted'); more2.style.fontSize = '.7rem'; more2.textContent = '…+' + (L - 40) + ' 行'; mlacol.appendChild(more2);
      }
      const totMHA = perMHA * L, totMLA = perMLA * L, save = (1 - totMLA / totMHA) * 100;
      root.querySelector('[data-stat]').innerHTML = '<span class="lbl">L = ' + L.toLocaleString() + ' 个 token 时的 KV 缓存</span>' +
        '标准 MHA：每 token ' + perMHA.toLocaleString() + ' 个数 × ' + L.toLocaleString() + ' = <b>' + totMHA.toLocaleString() + '</b><br>' +
        'MLA：每 token 仅 ' + perMLA + ' 个数（潜在 512 + 解耦 RoPE 64）× ' + L.toLocaleString() + ' = <b>' + totMLA.toLocaleString() + '</b><br>' +
        '<b style="color:var(--role-value)">节省约 ' + save.toFixed(1) + '%</b>（这是按 V3 维度算的<b>玩具示意值</b>，与 V2 论文实测的整体约 93.3% 口径不同、不能直接比较）。序列越长，节省越关键。';
    }
    root.querySelector('[data-l]').addEventListener('input', function (e) { L = +e.target.value; root.querySelector('[data-vl]').textContent = L; render(); });
    root.querySelector('[data-max]').addEventListener('click', function () { L = 128000; root.querySelector('[data-l]').value = 128; root.querySelector('[data-vl]').textContent = '128,000'; render(); });
    render();
  });

  /* ============================ 6. 端到端流水线 ============================ */
  VIZ.register('pipeline', function (root) {
    const stages = [
      { i: '📝', t: '原始文本', e: 'Raw text', d: '用户输入一串字符，如「2+2=」。对模型而言这只是一串符号，还不是数字。' },
      { i: '✂️', t: '分词', e: 'Tokenization', d: '分词器把文本切成 token（子词），映射成整数 ID。如 [2,+,2,=] → [17,10,17,28]。' },
      { i: '🔢', t: '嵌入 + 位置编码', e: 'Embedding + Positional', d: '每个 ID 查表得到一个 d 维向量，再叠加位置信息，得到输入矩阵。' },
      { i: '🧱', t: 'N 个 Transformer 块', e: 'N Blocks', d: '依次穿过 N 层（注意力 + 前馈），每个 token 看左侧所有 token 并融合信息——理解与推理在此发生。' },
      { i: '⚖️', t: '最终层归一化', e: 'Final LayerNorm', d: '对最后一层输出做归一化，稳定数值。' },
      { i: '🔄', t: '反嵌入', e: 'Unembedding', d: '用线性层把最后位置的 d 维向量投影回"词表大小"维。' },
      { i: '📊', t: 'Logits', e: 'Logits', d: '得到词表里每个候选 token 的原始分数。如「4」=12.0、「5」=3.0。' },
      { i: '🎲', t: 'Softmax / 采样', e: 'Softmax / Sampling', d: 'softmax 把分数变概率，再按策略选一个。P(「4」)≈0.9999。' },
      { i: '✨', t: '下一个 token', e: 'Next token', d: '产生一个新 token，如「4」。' },
      { i: '↩️', t: '循环', e: 'Repeat', d: '把新 token 接回输入末尾，回到第 4 步，自回归地一个个生成。' },
      { i: '🔤', t: '反分词', e: 'Detokenize', d: '把生成的 token 序列拼回人类可读文本。' },
      { i: '💬', t: '答案', e: 'Answer', d: '返回给用户。模型之所以"听话、安全"，是对齐早已烤进了权重。' }
    ];
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:14px">把全部零件串起来：一个 prompt 如何变成答案。<b>点击任意阶段</b>展开细节；第 4→10 步之间的回环就是<b>自回归循环</b>。</p>' +
      '<div class="pipeline" data-stages></div>';
    const cont = root.querySelector('[data-stages]');
    stages.forEach(function (s, idx) {
      const el = U.el('div', 'pipe-stage');
      el.innerHTML = '<div class="pnum">' + s.i + '</div><div><div class="ptitle">' + (idx + 1) + '. ' + s.t + ' <span class="en">' + s.e + '</span></div>' +
        '<div class="pdesc">点击展开</div><div class="pdetail">' + s.d + (idx === 3 ? '<br><span style="color:var(--role-attn)">↑ 若开启扩展思考，模型会先在这里生成一段内部"思考" token。</span>' : '') + '</div></div>';
      el.addEventListener('click', function () {
        const wasActive = el.classList.contains('active');
        cont.querySelectorAll('.pipe-stage').forEach(function (x) { x.classList.remove('active'); });
        if (!wasActive) el.classList.add('active');
      });
      cont.appendChild(el);
      if (idx < stages.length - 1) { const conn = U.el('div', 'pipe-connector'); cont.appendChild(conn); }
    });
  });

  /* ============================ 7. 对齐时间轴 ============================ */
  VIZ.register('alignment', function (root) {
    let cai = false;
    function stages() {
      return [
        { t: '① 预训练', e: 'Pretraining', d: '在海量文本上"预测下一个 token"，学到语言与世界知识，但还不"听话"。', who: '自监督（无需标注）' },
        { t: '② 监督微调 SFT', e: 'Instruction Tuning', d: cai ? '让模型对照"宪法"自我批判 + 自我修订，用修订后的回答做监督微调。' : '用人类编写的"指令→理想回答"示范数据微调，学会对话风格。', who: cai ? 'AI 依据宪法自我修订' : '人类编写示范', changed: cai },
        { t: '③ 奖励建模', e: 'Reward Model', d: cai ? '让一个读过"宪法"的 AI 评委判断"哪个回答更好"，用这些 AI 偏好训练奖励模型。' : '人类对多个回答排序，训练一个"打分器"预测人类偏好。', who: cai ? 'AI 反馈（RLAIF）' : '人类排序', changed: cai },
        { t: '④ 强化学习', e: cai ? 'RL (RLAIF)' : 'RLHF (PPO)', d: '用 RL 优化模型让奖励更高，同时加 KL 惩罚防止跑偏。目标 ≈ reward − β·KL。', who: '奖励模型自动打分' }
      ];
    }
    root.innerHTML =
      '<div class="demo-controls"><div class="segmented" data-mode><button data-m="rlhf" class="active">经典 RLHF（人类反馈）</button><button data-m="cai">Constitutional AI（AI 反馈）</button></div></div>' +
      '<div class="timeline" data-tl style="margin-top:18px"></div>' +
      '<div class="callout" style="margin-top:8px" data-note></div>';
    const tl = root.querySelector('[data-tl]');
    function render() {
      tl.innerHTML = '';
      stages().forEach(function (s) {
        const it = U.el('div', 'tl-item');
        it.innerHTML = '<div class="tl-dot" style="' + (s.changed ? 'border-color:var(--role-key)' : '') + '"></div>' +
          '<div class="tl-title">' + s.t + ' <span class="en">' + s.e + '</span>' + (s.changed ? ' <span class="chip" style="background:rgba(191,90,242,.15);color:var(--role-key)">已替换</span>' : '') + '</div>' +
          '<div class="tl-body">' + s.d + '<br><b style="color:var(--c-text-2)">监督来源：</b>' + s.who + '</div>';
        tl.appendChild(it);
      });
      root.querySelector('[data-note]').innerHTML = cai
        ? '<span class="lbl">Constitutional AI（Anthropic）</span>把"无害性"标注从人类换成 AI 反馈——人类只需写好一份约 16 条原则的"宪法"。目标是"无害但不回避"：正面回应并解释为何反对，而不是冷冰冰拒答。Claude 系列正建立于此。'
        : '<span class="lbl">经典三步对齐（InstructGPT）</span>人类不写标准答案，只表达"偏好/排序"。惊人的是：1.3B 的对齐模型在人类评估中胜过 175B 的未对齐 GPT-3——对齐质量常比参数规模更重要。';
    }
    root.querySelectorAll('[data-mode] button').forEach(function (b) {
      b.addEventListener('click', function () { root.querySelectorAll('[data-mode] button').forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active'); cai = b.dataset.m === 'cai'; render(); });
    });
    render();
  });

  /* ============================ 8. 家族树 ============================ */
  VIZ.register('family', function (root) {
    root.innerHTML =
      '<p class="muted" style="font-size:.86rem;margin-bottom:14px">同一段"DNA"，不同的后代。共同树干是 2017 年的 Transformer；现代生成式大模型都用其<b>仅解码器（decoder-only）</b>变体，分叉只在于规模、数据、对齐方法与效率技巧。</p>' +
      '<div class="scatter-wrap" data-svg></div>';
    const wrap = root.querySelector('[data-svg]');
    const W = 720, H = 420;
    const s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'scatter-svg' }); wrap.appendChild(s);
    const nodes = [
      { id: 'tf', x: 360, y: 50, t: 'Transformer', sub: '2017 · 自注意力内核', c: '#ff375f', big: true },
      { id: 'dec', x: 360, y: 140, t: '仅解码器 / 自回归', sub: 'GPT/DeepSeek/Claude 共用', c: '#bf5af2' },
      { id: 'gpt', x: 150, y: 270, t: 'GPT (OpenAI)', sub: '预训练+SFT+RLHF；GPT-4 多模态', c: '#0a84ff' },
      { id: 'ds', x: 360, y: 270, t: 'DeepSeek', sub: 'MoE 671B/37B · MLA · GRPO（公开）', c: '#30b85e' },
      { id: 'cl', x: 575, y: 270, t: 'Claude / Opus', sub: 'SFT+宪法AI · 1M 上下文', c: '#ff9f0a' },
      { id: 'op', x: 575, y: 370, t: 'Opus 4.8', sub: '内部结构未公开（不臆测）', c: '#ff9f0a', dim: true }
    ];
    const edges = [['tf', 'dec'], ['dec', 'gpt'], ['dec', 'ds'], ['dec', 'cl'], ['cl', 'op']];
    const byId = {}; nodes.forEach(function (n) { byId[n.id] = n; });
    edges.forEach(function (e) {
      const a = byId[e[0]], b = byId[e[1]];
      s.appendChild(svg('path', { d: 'M' + a.x + ',' + (a.y + 18) + ' C' + a.x + ',' + (a.y + 70) + ' ' + b.x + ',' + (b.y - 70) + ' ' + b.x + ',' + (b.y - 18), stroke: 'var(--c-border-strong)', 'stroke-width': 2, fill: 'none' }));
    });
    nodes.forEach(function (n) {
      const g = svg('g'); g.style.opacity = n.dim ? 0.7 : 1;
      const w = n.big ? 200 : 184, h = 50;
      const r = svg('rect', { x: n.x - w / 2, y: n.y - h / 2, width: w, height: h, rx: 12, fill: 'var(--c-bg-elev)', stroke: n.c, 'stroke-width': n.big ? 3 : 2 });
      g.appendChild(r);
      const t1 = svg('text', { x: n.x, y: n.y - 3, 'text-anchor': 'middle', style: 'font-weight:700;font-size:14px;fill:var(--c-text)' }); t1.textContent = n.t; g.appendChild(t1);
      const t2 = svg('text', { x: n.x, y: n.y + 14, 'text-anchor': 'middle', style: 'font-size:10px;fill:var(--c-text-3)' }); t2.textContent = n.sub; g.appendChild(t2);
      s.appendChild(g);
    });
  });

})();
